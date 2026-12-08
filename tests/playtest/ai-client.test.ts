import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const constructed: unknown[] = [];
const parse = vi.fn();
/** The message as streamed so far, which a reply that fails to parse leaves behind. */
let partial: unknown;
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error {
    status?: number;
    constructor(message: string, status?: number) {
      super(message);
      if (status !== undefined) this.status = status;
    }
  }
  class APIConnectionError extends APIError {}
  return {
    default: class {
      static APIError = APIError;
      static APIConnectionError = APIConnectionError;
      // the client streams each request and reads the final message, which the tests answer through `parse`
      beta = { messages: { stream: (body: unknown) => ({ finalMessage: () => parse(body), get currentMessage() { return partial; } }) } };
      constructor(options: unknown) {
        constructed.push(options);
      }
    },
  };
});

describe('the AI playtester’s client', () => {
  // @spec PLAY-AI-009
  it('retries a failed request up to six times', async () => {
    const { anthropicClient } = await import('../../playtest/ai/client');
    anthropicClient();
    expect(constructed.at(-1)).toEqual({ maxRetries: 6 });
  });

  // @spec PLAY-AI-009
  it('treats a reply it cannot parse as invalid, and lets an API error through', async () => {
    const { anthropicClient } = await import('../../playtest/ai/client');
    const Anthropic = (await import('@anthropic-ai/sdk')).default as unknown as { APIError: new (m: string) => Error };
    const client = anthropicClient();
    parse.mockRejectedValueOnce(new Error('Failed to parse structured output: SyntaxError: Unterminated string in JSON'));
    await expect(client.ask('sys', 'user', z.object({}), 'medium', 'm')).resolves.toBeNull();
    expect(client.lastFailure).toBe('not in the reply format');
    // @spec PLAY-AI-011
    // an error outside the API's own, such as a sign-in that could not be refreshed, failed before any reply
    parse.mockRejectedValueOnce(new Error('User OAuth refresh failed (HTTP 400): {"error":"invalid_grant"}'));
    await expect(client.ask('sys', 'user', z.object({}), 'medium', 'm')).resolves.toBeNull();
    expect(client.lastFailure).toBe('failed before any reply');
    expect(client.lastError).toBe('User OAuth refresh failed (HTTP 400): {"error":"invalid_grant"}');
    parse.mockRejectedValueOnce(new Anthropic.APIError('400 credit balance is too low'));
    await expect(client.ask('sys', 'user', z.object({}), 'medium', 'm')).rejects.toThrow('credit balance');
  });

  // @spec PLAY-AI-020
  it('reads a reply refused partway through as refused, with why, though its unfinished JSON failed to parse', async () => {
    const { anthropicClient } = await import('../../playtest/ai/client');
    const client = anthropicClient();
    partial = { stop_reason: 'refusal', stop_details: { category: 'reasoning_extraction', explanation: 'A policy reason.' } };
    parse.mockRejectedValueOnce(new Error('Failed to parse structured output: SyntaxError: Unterminated string in JSON'));
    await expect(client.ask('sys', 'user', z.object({}), 'high', 'm')).resolves.toBeNull();
    expect(client.lastFailure).toBe('refused');
    expect(client.lastError).toBe('reasoning_extraction: A policy reason.');
    partial = undefined;
  });

  // @spec PLAY-AI-009, PLAY-AI-011
  it('streams every request, the interview asked again with its larger allowance included', async () => {
    parse.mockReset();
    const { anthropicClient } = await import('../../playtest/ai/client');
    const { AI_TUNING } = await import('../../playtest/ai/core');
    parse.mockResolvedValueOnce({ usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', parsed_output: { ok: true } });
    const client = anthropicClient();
    await expect(client.ask('sys', 'user', z.object({ ok: z.boolean() }), 'high', 'm', AI_TUNING.interviewRetryTokens)).resolves.toEqual({ ok: true });
    expect(parse.mock.calls[0]![0]).toMatchObject({ max_tokens: AI_TUNING.interviewRetryTokens });
  });

  type ErrorClass = new (message: string, status?: number) => Error;
  const errors = async () => (await import('@anthropic-ai/sdk')).default as unknown as { APIError: ErrorClass; APIConnectionError: ErrorClass };
  const reply = { usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', parsed_output: { ok: true } };
  const setUp = async () => {
    parse.mockReset();
    const { anthropicClient } = await import('../../playtest/ai/client');
    const waits: number[] = [];
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const client = anthropicClient(async (ms) => {
      waits.push(ms);
    });
    const ask = () => client.ask('sys', 'user', z.object({ ok: z.boolean() }), 'medium', 'm');
    return { ask, waits, client };
  };

  // @spec PLAY-AI-017
  it('waits out a failed connection or a server error, and makes the same request again', async () => {
    const { APIError, APIConnectionError } = await errors();
    const { ask, waits, client } = await setUp();
    parse.mockRejectedValueOnce(new APIConnectionError('Connection error.'));
    parse.mockRejectedValueOnce(new APIError('529 Overloaded', 529));
    parse.mockResolvedValueOnce(reply);
    await expect(ask()).resolves.toEqual({ ok: true });
    expect(waits).toEqual([60_000, 60_000]);
    const sent = parse.mock.calls.map(([body]) => JSON.stringify(body));
    expect(new Set(sent).size).toBe(1);
    expect(client.usage.requests).toBe(1);
    expect(console.log).toHaveBeenCalledTimes(2);
  });

  // @spec PLAY-AI-017
  it('gives an outage up after thirty waits, counted afresh for each request', async () => {
    const { APIConnectionError } = await errors();
    const { ask, waits } = await setUp();
    parse.mockRejectedValueOnce(new APIConnectionError('Connection error.')).mockResolvedValueOnce(reply);
    await ask();
    parse.mockRejectedValue(new APIConnectionError('Request timed out.'));
    await expect(ask()).rejects.toThrow('Request timed out.');
    expect(waits).toHaveLength(31);
    expect(parse).toHaveBeenCalledTimes(2 + 31);
  });

  // @spec PLAY-AI-017
  it('never waits for an error that waiting cannot mend', async () => {
    const { APIError } = await errors();
    const { ask, waits } = await setUp();
    for (const status of [400, 401, 429]) {
      parse.mockRejectedValueOnce(new APIError(`${status} refused`, status));
      await expect(ask()).rejects.toThrow('refused');
    }
    expect(waits).toEqual([]);
  });
});
