import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { AI_TUNING, refusalReason, type AiClient } from './core';

/** What a run's requests used, for the report. */
export interface Usage {
  requests: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Whether an error is the connection's or the server's, which waiting can mend, rather than the request's. */
function isOutage(error: unknown): boolean {
  return error instanceof Anthropic.APIConnectionError || (error instanceof Anthropic.APIError && (error.status ?? 0) >= 500);
}

/** Makes a request, waiting out an outage its retries did not outlast; any other error is thrown at once. */
// @spec PLAY-AI-017
async function throughOutages<T>(request: () => Promise<T>, wait: (ms: number) => Promise<void>): Promise<T> {
  for (let waited = 0; ; waited++) {
    try {
      return await request();
    } catch (error) {
      if (!isOutage(error) || waited >= AI_TUNING.outageWaits) throw error;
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
