import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { AI_TUNING, type AiClient } from './core';

/** What a run's requests used, for the report. */
export interface Usage {
  requests: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

/**
 * The AI playtester's client: the model each request names (Opus 5.5, or Sonnet 5.5 for decisions) with adaptive thinking, a structured reply validated against a Zod
 * schema, the system prompt cached across the run, and refusal fallbacks. A refused or unparseable reply is null.
 * Credentials come from the environment (an API key, a token or a signed-in profile), as the SDK resolves them.
 */
// @spec PLAY-AI-009
export function anthropicClient(): AiClient & { usage: Usage } {
  const client = new Anthropic({ maxRetries: AI_TUNING.requestRetries });
  const usage: Usage = { requests: 0, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  const self: AiClient & { usage: Usage } = {
    usage,
    async ask<T>(system: string, user: string, schema: z.ZodType<T>, effort: 'medium' | 'high', model: string, maxTokens: number = AI_TUNING.replyTokens): Promise<T | null> {
      usage.requests += 1;
      delete self.lastError;
      let response;
      try {
        response = await client.beta.messages.parse({
          model,
          max_tokens: maxTokens,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive' },
          output_config: { effort, format: betaZodOutputFormat(schema) },
          system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: user }],
        });
      } catch (error) {
        // A reply the SDK cannot parse as the schema is an invalid reply, sent back once like any other; an error from
        // the API itself (credits, a failed connection after its retries) still ends the run.
        if (error instanceof Anthropic.APIError) throw error;
        self.lastFailure = 'not in the reply format';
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
        return null;
      }
      if (response.parsed_output == null) self.lastFailure = 'not in the reply format';
      return response.parsed_output ?? null;
    },
  };
  return self;
}
