import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { startSeeded } from '../harness';
import { playtestClient } from './client';
import { NO_CREDENTIALS, hasCredentials, modelProvider, renderReport, runOptions, type Provider } from './core';
import { batchRefusal, markBatchRefused } from './batch';
import { playAi } from './run';

/**
 * The AI playtester (docs/intent/playtest, The AI Playtester): a model, Amazon Ergo on Bedrock unless AI_MODEL names Claude, plays the real page as a newcomer, decision by
 * decision, and answers the human script's questions. Run with `npm run playtest:ai`; options come from AI_PERSONA,
 * AI_SEED or AI_SEEDS (several seeds, such as 137-140,150), AI_WORKERS (runs at once), AI_UNTIL (promotion, director
 * or end), AI_INTERVIEW (each or end), AI_MAX_DECISIONS, AI_MODEL (ergo, opus or sonnet, for the decisions; ergo by default) and AI_INTERVIEW_MODEL (for the interview; the decisions' model if unset).
 */
const options = runOptions(process.env);
/** Where each provider's SDK finds signed-in credentials on disk. */
const credentialFiles: Record<Provider, string[]> = {
  bedrock: [join(homedir(), '.aws', 'credentials'), join(homedir(), '.aws', 'config')],
  anthropic: [join(homedir(), '.config', 'anthropic')],
};

for (const seed of options.seeds) {
  // @spec PLAY-AI-001, PLAY-AI-007, PLAY-AI-008, PLAY-AI-010, PLAY-AI-013, PLAY-AI-022
  test(`an AI playtester plays seed ${seed} as a newcomer and answers the human script`, async ({ page }) => {
    for (const provider of new Set([options.decisionModel, options.interviewModel].map(modelProvider))) {
      if (!hasCredentials(provider, process.env, credentialFiles[provider].some((f) => existsSync(f)))) throw new Error(NO_CREDENTIALS[provider]);
    }
    const dir = join(process.cwd(), 'playtest-results', 'ai');
    const batch = process.env.AI_BATCH;
    const refusedBatch = () => (batch ? batchRefusal(dir, batch) : undefined);
    // A batch another run stopped on refusals starts nothing more: this run would be refused too.
    const before = refusedBatch();
    test.skip(!!before, `Not started: another run of this batch was refused throughout: ${before ?? ''}`);
    test.setTimeout(6 * 60 * 60_000);
    const client = playtestClient();
    await page.goto('./');
    const version = ((await page.locator('[data-field=version]').textContent()) ?? '').replace(/^Version /, '');
    await startSeeded(page, seed);

    const run = await playAi(page, client, { ...options, batchRefused: refusedBatch });
    if (run.refused && batch) markBatchRefused(dir, batch, run.refused);

    const info = { version, persona: options.persona, seed, model: options.decisionModel === options.interviewModel ? options.decisionModel : `${options.decisionModel} for decisions, ${options.interviewModel} for the interview`, reached: run.reached, requests: client.usage.requests, tokens: client.usage.tokens, ...(process.env.AI_BATCH && { batch: process.env.AI_BATCH }) };
    mkdirSync(dir, { recursive: true });
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${options.persona}-${seed}`;
    writeFileSync(join(dir, `${name}.md`), renderReport(info, run.interviews, run.steps));
    writeFileSync(join(dir, `${name}.json`), JSON.stringify({ info, ...run }, null, 2));
    console.log(`AI playtest report: playtest-results/ai/${name}.md (${info.requests} requests, ${info.tokens.input + info.tokens.cacheRead + info.tokens.cacheWrite} input and ${info.tokens.output} output tokens)`);
    if (run.error) throw new Error(`The run stopped on an error after ${run.steps.length} decisions; the report keeps what was played. ${run.error}`);
  });
}
