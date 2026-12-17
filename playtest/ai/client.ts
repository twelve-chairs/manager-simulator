import Anthropic from '@anthropic-ai/sdk';
import { BedrockRuntimeClient, ConverseStreamCommand, type ConverseStreamCommandInput } from '@aws-sdk/client-bedrock-runtime';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { AI_TUNING, modelProvider, refusalReason, type AiClient } from './core';

/** What a run's requests used, for the report. */
export interface Usage {
  requests: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Whether an Anthropic error is the connection's or the server's, which waiting can mend, rather than the request's. */
function isOutage(error: unknown): boolean {
  return error instanceof Anthropic.APIConnectionError || (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500);
}

/** The errors of a connection that failed or timed out, by name or Node's code. */
const CONNECTION_ERRORS = new Set(['TimeoutError', 'NetworkingError', 'RequestTimeout', 'ECONNRESET', 'ECONNREFUSED', 'ECONNABORTED', 'ETIMEDOUT', 'EPIPE', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH']);

/**
 * Whether a Bedrock error is the connection's or the server's. AWS's own errors carry the response's status; of the
 * rest, only a dropped or timed-out connection is one waiting can mend, not a sign-in that has expired.
 */
function isBedrockOutage(error: unknown): boolean {
  const e = error as { name?: string; code?: string; $fault?: string; $metadata?: { httpStatusCode?: number } };
  if (e?.$metadata === undefined) return CONNECTION_ERRORS.has(e?.name ?? '') || CONNECTION_ERRORS.has(e?.code ?? '');
  return e.$fault === 'server' || (e.$metadata.httpStatusCode ?? 0) >= 500;
}

/** Makes a request, waiting out an outage its retries did not outlast; any other error is thrown at once. */
// @spec PLAY-AI-017
async function throughOutages<T>(request: () => Promise<T>, wait: (ms: number) => Promise<void>, outage: (error: unknown) => boolean = isOutage): Promise<T> {
  for (let waited = 0; ; waited++) {
    try {
      return await request();
    } catch (error) {
      if (!outage(error) || waited >= AI_TUNING.outageWaits) throw error;
      console.log(`AI playtester: ${(error as Error).message} Waiting ${AI_TUNING.outageWaitSeconds} seconds (${waited + 1} of ${AI_TUNING.outageWaits}).`);
      await wait(AI_TUNING.outageWaitSeconds * 1000);
    }
  }
}

/**
 * The AI playtester's client, streaming each request: the model each request names (Opus 5.5, or Sonnet 5.5 for decisions) with adaptive thinking, a structured reply validated against a Zod
 * schema, the system prompt cached across the run, and refusal fallbacks. A refused or unparseable reply is null.
 * Credentials come from the environment (an API key, a token or a signed-in profile), as the SDK resolves them.
 */
// @spec PLAY-AI-009
export function anthropicClient(wait: (ms: number) => Promise<void> = sleep): AiClient & { usage: Usage } {
  const client = new Anthropic({ maxRetries: AI_TUNING.requestRetries });
  const usage: Usage = { requests: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const self: AiClient & { usage: Usage } = {
    usage,
    async ask<T>(system: string, user: string, schema: z.ZodType<T>, effort: 'medium' | 'high', model: string, maxTokens: number = AI_TUNING.replyTokens): Promise<T | null> {
      usage.requests += 1;
      delete self.lastError;
      let response;
      let stream: { readonly currentMessage?: { stop_reason?: string | null; stop_details?: { category?: string | null; explanation?: string | null } | null } } | undefined;
      try {
        // Streamed, then read whole: the API refuses an unstreamed request whose allowance could take over ten minutes,
        // as an interview asked again with its larger allowance does.
        const request = () => (stream = client.beta.messages.stream({
          model,
          max_tokens: maxTokens,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive' },
          output_config: { effort, format: betaZodOutputFormat(schema) },
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: user }],
        })).finalMessage();
        response = await throughOutages(request, wait);
      } catch (error) {
        // A reply the SDK cannot parse as the schema is an invalid reply, sent back once like any other; an error from
        // the API itself (credits, an outage that outlasts its waits) still ends the run.
        if (error instanceof Anthropic.APIError) throw error;
        // @spec PLAY-AI-020
        // A reply refused partway through leaves unfinished JSON that fails to parse before its stop reason is read.
        const partial = stream?.currentMessage;
        if (partial?.stop_reason === 'refusal') {
          self.lastFailure = 'refused';
          const why = refusalReason(partial.stop_details);
          if (why) self.lastError = why;
          return null;
        }
        // @spec PLAY-AI-011
        // An error that is neither the API's nor the parser's (a sign-in that could not be refreshed) came before any reply.
        self.lastFailure = /pars|JSON|schema|validat/i.test(String(error instanceof Error ? error.message : error)) ? 'not in the reply format' : 'failed before any reply';
        // What the parser said, so an unreadable interview can be told apart from one cut off mid-reply.
        self.lastError = String(error instanceof Error ? error.message : error).split('\n')[0]!.slice(0, 200);
        return null;
      }
      const u = response.usage;
      usage.tokens.input += u.input_tokens;
      usage.tokens.output += u.output_tokens;
      usage.tokens.cacheRead += u.cache_read_input_tokens ?? 0;
      usage.tokens.cacheWrite += u.cache_creation_input_tokens ?? 0;
      // A whole chain that declined, or a reply cut off, is treated as an invalid reply.
      // @spec PLAY-AI-011
      if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') {
        self.lastFailure = response.stop_reason === 'refusal' ? 'refused' : 'cut off';
        // @spec PLAY-AI-020
        const why = response.stop_reason === 'refusal' ? refusalReason((response as { stop_details?: { category?: string | null; explanation?: string | null } | null }).stop_details) : undefined;
        if (why) self.lastError = why;
        return null;
      }
      if (response.parsed_output == null) self.lastFailure = 'not in the reply format';
      return response.parsed_output ?? null;
    },
  };
  return self;
}

/** The first line of an error's message, short enough for a note. */
const firstLine = (error: unknown): string => String(error instanceof Error ? error.message : error).split('\n')[0]!.slice(0, 200);

/** Stop reasons by which Bedrock says it withheld a reply, read as refusals. */
const BEDROCK_REFUSALS = new Set(['content_filtered', 'guardrail_intervened']);

/**
 * The AI playtester's client for Amazon Bedrock (Amazon Ergo): each request streamed through Converse, the reply held to
 * the schema's JSON form and checked against the schema again here, the system prompt followed by a cache point.
 * Credentials come from the AWS SDK's usual chain (environment, profile, `aws login`). A reply that cannot be read is null.
 */
// @spec PLAY-AI-028
export function bedrockClient(wait: (ms: number) => Promise<void> = sleep): AiClient & { usage: Usage } {
  const client = new BedrockRuntimeClient({ maxAttempts: AI_TUNING.requestRetries + 1 });
  const usage: Usage = { requests: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const self: AiClient & { usage: Usage } = {
    usage,
    async ask<T>(system: string, user: string, schema: z.ZodType<T>, effort: 'medium' | 'high', model: string, maxTokens: number = AI_TUNING.replyTokens): Promise<T | null> {
      usage.requests += 1;
      delete self.lastError;
      delete self.lastFailure;
      const input: ConverseStreamCommandInput = {
        modelId: model,
        system: [{ text: system }, { cachePoint: { type: 'default' } }],
        messages: [{ role: 'user', content: [{ text: user }] }],
        inferenceConfig: { maxTokens },
        outputConfig: { effort, textFormat: { type: 'json_schema', structure: { jsonSchema: { name: 'reply', schema: JSON.stringify(z.toJSONSchema(schema)) } } } },
      };
      // The whole stream is read inside the request, so a connection dropped partway through is waited out and asked again.
      const request = async () => {
        const out = await client.send(new ConverseStreamCommand(input));
        let text = '';
        let stopReason: string | undefined;
        let used: { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheWriteInputTokens?: number } | undefined;
        for await (const event of out.stream ?? []) {
          if (event.contentBlockDelta?.delta?.text) text += event.contentBlockDelta.delta.text;
          if (event.messageStop) stopReason = event.messageStop.stopReason;
          if (event.metadata?.usage) used = event.metadata.usage;
        }
        return { text, stopReason, used };
      };
      const { text, stopReason, used } = await throughOutages(request, wait, isBedrockOutage);
      usage.tokens.input += used?.inputTokens ?? 0;
      usage.tokens.output += used?.outputTokens ?? 0;
      usage.tokens.cacheRead += used?.cacheReadInputTokens ?? 0;
      usage.tokens.cacheWrite += used?.cacheWriteInputTokens ?? 0;
      if (stopReason === 'max_tokens') {
        self.lastFailure = 'cut off';
        return null;
      }
      if (stopReason && BEDROCK_REFUSALS.has(stopReason)) {
        self.lastFailure = 'refused';
        self.lastError = stopReason;
        return null;
      }
      try {
        const parsed = schema.safeParse(JSON.parse(text));
        if (parsed.success) return parsed.data;
        self.lastError = firstLine(z.prettifyError(parsed.error));
      } catch (error) {
        self.lastError = firstLine(error);
      }
      self.lastFailure = 'not in the reply format';
      return null;
    },
  };
  return self;
}

/**
 * The client a run plays with: each request goes to the provider its model belongs to, Bedrock or Anthropic, each made
 * when first asked for, so a run on one never needs the other's credentials; the requests and tokens are counted together.
 */
// @spec PLAY-AI-009
export function playtestClient(): AiClient & { usage: Usage } {
  const made: Partial<Record<'anthropic' | 'bedrock', AiClient & { usage: Usage }>> = {};
  const usage: Usage = { requests: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const self: AiClient & { usage: Usage } = {
    usage,
    async ask<T>(system: string, user: string, schema: z.ZodType<T>, effort: 'medium' | 'high', model: string, maxTokens?: number): Promise<T | null> {
      const provider = modelProvider(model);
      const client = (made[provider] ??= provider === 'bedrock' ? bedrockClient() : anthropicClient());
      const before = structuredClone(client.usage);
      try {
        const reply = await client.ask(system, user, schema, effort, model, maxTokens);
        delete self.lastFailure;
        delete self.lastError;
        if (reply === null) {
          if (client.lastFailure) self.lastFailure = client.lastFailure;
          if (client.lastError) self.lastError = client.lastError;
        }
        return reply;
      } finally {
        usage.requests += client.usage.requests - before.requests;
        for (const k of ['input', 'output', 'cacheRead', 'cacheWrite'] as const) usage.tokens[k] += client.usage.tokens[k] - before.tokens[k];
      }
    },
  };
  return self;
}
