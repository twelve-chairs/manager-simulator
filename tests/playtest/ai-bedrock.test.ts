import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const constructed: unknown[] = [];
/** Each request the client sends, and what the tests answer it with: a list of stream events, or an error to throw. */
const send = vi.fn();
vi.mock('@aws-sdk/client-bedrock-runtime', () => ({
  BedrockRuntimeClient: class {
    constructor(options: unknown) {
      constructed.push(options);
    }
    async send(command: { input: unknown }) {
      const answer = await send(command.input);
      return {
        stream: (async function* () {
          for (const event of answer as unknown[]) {
            if (event instanceof Error) throw event;
            yield event;
          }
        })(),
      };
    }
  },
  ConverseStreamCommand: class {
    constructor(public input: unknown) {}
  },
}));
const anthropicAsk = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    static APIError = class extends Error {};
    static APIConnectionError = class extends Error {};
    beta = { messages: { stream: (body: unknown) => ({ finalMessage: () => anthropicAsk(body), currentMessage: undefined }) } };
  },
}));

/** A streamed reply: its text in two pieces, how it stopped, and what it used. */
const streamed = (text: string, stopReason = 'end_turn') => [
  { messageStart: { role: 'assistant' } },
  { contentBlockDelta: { delta: { text: text.slice(0, 5) }, contentBlockIndex: 0 } },
  { contentBlockDelta: { delta: { text: text.slice(5) }, contentBlockIndex: 0 } },
  { contentBlockStop: { contentBlockIndex: 0 } },
  { messageStop: { stopReason } },
  { metadata: { usage: { inputTokens: 4, outputTokens: 200, totalTokens: 1717, cacheReadInputTokens: 1500, cacheWriteInputTokens: 13 } } },
];
const awsError = (name: string, status: number) => Object.assign(new Error(`${name} happened`), { name, $fault: status >= 500 ? 'server' : 'client', $metadata: { httpStatusCode: status } });
const schema = z.object({ ok: z.boolean() });

const setUp = async () => {
  send.mockReset();
  const { bedrockClient } = await import('../../playtest/ai/client');
  const waits: number[] = [];
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const client = bedrockClient(async (ms) => {
    waits.push(ms);
  });
  const ask = (maxTokens?: number) => client.ask('sys', 'user', schema, 'medium', 'global.amazon.ergo-1.0', maxTokens);
  return { client, ask, waits };
};

describe('the AI playtester’s Bedrock client', () => {
  // @spec PLAY-AI-028
  it('streams a Converse request held to the reply’s schema, with the system prompt cached, and counts what it used', async () => {
    const { client, ask } = await setUp();
    send.mockResolvedValueOnce(streamed('{"ok": true}'));
    await expect(ask(32000)).resolves.toEqual({ ok: true });
    expect(constructed.at(-1)).toMatchObject({ maxAttempts: 7 });
    const body = send.mock.calls[0]![0];
    expect(body).toMatchObject({
      modelId: 'global.amazon.ergo-1.0',
      system: [{ text: 'sys' }, { cachePoint: { type: 'default' } }],
      messages: [{ role: 'user', content: [{ text: 'user' }] }],
      inferenceConfig: { maxTokens: 32000 },
      outputConfig: { effort: 'medium', textFormat: { type: 'json_schema' } },
    });
    expect(JSON.parse(body.outputConfig.textFormat.structure.jsonSchema.schema)).toMatchObject({ type: 'object', properties: { ok: { type: 'boolean' } } });
    expect(client.usage).toEqual({ requests: 1, tokens: { input: 4, output: 200, cacheRead: 1500, cacheWrite: 13 } });
  });

  // @spec PLAY-AI-028
  it('treats a reply that is not JSON matching the schema as not in the reply format, with the error’s first line', async () => {
    const { client, ask } = await setUp();
    send.mockResolvedValueOnce(streamed('{"ok": "yes"}'));
    await expect(ask()).resolves.toBeNull();
    expect(client.lastFailure).toBe('not in the reply format');
    expect(client.lastError).toBeTruthy();
    send.mockResolvedValueOnce(streamed('not json at all'));
    await expect(ask()).resolves.toBeNull();
    expect(client.lastFailure).toBe('not in the reply format');
    expect(client.lastError).not.toContain('\n');
  });

  // @spec PLAY-AI-028
  it('reads a reply stopped at its allowance as cut off, and one filtered as refused with the stop reason', async () => {
    const { client, ask } = await setUp();
    send.mockResolvedValueOnce(streamed('{"ok": tr', 'max_tokens'));
    await expect(ask()).resolves.toBeNull();
    expect(client.lastFailure).toBe('cut off');
    for (const reason of ['content_filtered', 'guardrail_intervened']) {
      send.mockResolvedValueOnce(streamed('{"ok": true}', reason));
      await expect(ask()).resolves.toBeNull();
      expect(client.lastFailure).toBe('refused');
      expect(client.lastError).toBe(reason);
    }
    // a good reply afterwards leaves no failure behind
    send.mockResolvedValueOnce(streamed('{"ok": false}'));
    await expect(ask()).resolves.toEqual({ ok: false });
    expect(client.lastError).toBeUndefined();
  });

  // @spec PLAY-AI-017
  it('waits out a failed connection or a server error, mid-stream included, and makes the same request again', async () => {
    const { client, ask, waits } = await setUp();
    send.mockRejectedValueOnce(Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }));
    send.mockRejectedValueOnce(awsError('ServiceUnavailableException', 503));
    send.mockResolvedValueOnce([{ messageStart: { role: 'assistant' } }, awsError('ModelStreamErrorException', 500)]);
    send.mockResolvedValueOnce(streamed('{"ok": true}'));
    await expect(ask()).resolves.toEqual({ ok: true });
    expect(waits).toEqual([60_000, 60_000, 60_000]);
    expect(new Set(send.mock.calls.map(([b]) => JSON.stringify(b))).size).toBe(1);
    expect(client.usage.requests).toBe(1);
  });

  // @spec PLAY-AI-017
  it('never waits for an error that waiting cannot mend, and lets it end the run', async () => {
    const { ask, waits } = await setUp();
    for (const [name, status] of [['AccessDeniedException', 403], ['ValidationException', 400], ['ThrottlingException', 429]] as const) {
      send.mockRejectedValueOnce(awsError(name, status));
      await expect(ask()).rejects.toThrow(name);
    }
    // a sign-in that has expired never reaches AWS, but no wait renews it
    send.mockRejectedValueOnce(Object.assign(new Error('Your session has expired. Please reauthenticate.'), { name: 'CredentialsProviderError', tryNextLink: false }));
    await expect(ask()).rejects.toThrow('Your session has expired');
    expect(waits).toEqual([]);
  });
});

describe('the AI playtester’s client', () => {
  // @spec PLAY-AI-009
  it('sends each request to the provider its model belongs to, and counts them together', async () => {
    send.mockReset();
    const { playtestClient } = await import('../../playtest/ai/client');
    const client = playtestClient();
    send.mockResolvedValueOnce(streamed('{"ok": true}'));
    anthropicAsk.mockResolvedValueOnce({ usage: { input_tokens: 10, output_tokens: 20 }, stop_reason: 'end_turn', parsed_output: { ok: false } });
    await expect(client.ask('sys', 'user', schema, 'medium', 'global.amazon.ergo-1.0')).resolves.toEqual({ ok: true });
    await expect(client.ask('sys', 'user', schema, 'high', 'claude-sonnet-5-5')).resolves.toEqual({ ok: false });
    expect(send).toHaveBeenCalledTimes(1);
    expect(anthropicAsk).toHaveBeenCalledTimes(1);
    expect(client.usage).toEqual({ requests: 2, tokens: { input: 14, output: 220, cacheRead: 1500, cacheWrite: 13 } });
    // why the last request failed is the last request's, whichever provider answered it
    send.mockResolvedValueOnce(streamed('{"ok": true}', 'max_tokens'));
    await expect(client.ask('sys', 'user', schema, 'medium', 'global.amazon.ergo-1.0')).resolves.toBeNull();
    expect(client.lastFailure).toBe('cut off');
    anthropicAsk.mockResolvedValueOnce({ usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', parsed_output: { ok: true } });
    await client.ask('sys', 'user', schema, 'high', 'claude-sonnet-5-5');
    expect(client.lastFailure).toBeUndefined();
  });
});
