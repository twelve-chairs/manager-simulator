import { defineConfig, devices } from '@playwright/test';
import { AI_TUNING, aiWorkers } from './playtest/ai/core';

/**
 * The AI playtester: Claude plays the game as a newcomer (docs/intent/playtest, The AI Playtester). It calls the
 * Claude API and costs money, so it runs only on request (`npm run playtest:ai`), never in CI or the playtest suite.
 * Against the local production build by default; set PLAYTEST_URL to play a deployed copy instead. Several seeds
 * (AI_SEEDS) play AI_WORKERS at once, and a summary of the batch is written when they finish.
 */
const PORT = 4320;
const remote = process.env.PLAYTEST_URL;
// One name for the runs of this invocation, so the summary gathers them; the workers inherit it from the runner.
process.env.AI_BATCH ??= new Date().toISOString().replace(/[:.]/g, '-');

export default defineConfig({
  testDir: 'playtest/ai',
  testMatch: '**/*.aiplay.ts',
  // Several seeds play at once, against the one build the web server serves.
  fullyParallel: true,
  workers: aiWorkers(process.env),
  globalTeardown: './playtest/ai/summary.ts',
  reporter: [['list']],
  // A click the page never lets happen fails the step in seconds, so the run still writes what it played (PLAY-AI-018).
  use: { baseURL: remote ?? `http://localhost:${PORT}/`, actionTimeout: AI_TUNING.actionTimeoutSeconds * 1000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  ...(remote
    ? {}
    : {
        webServer: {
          command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
          url: `http://localhost:${PORT}`,
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }),
});
