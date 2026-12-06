import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { batchRefusal, clearBatchRefusal } from './batch';
import { renderBatchSummary, type BatchRun } from './core';

/**
 * After a batch of AI playtest runs (Playwright's global teardown), writes one summary of every seed the batch played
 * beside their reports. A single run writes none: its report is the summary.
 */
// @spec PLAY-AI-015, PLAY-AI-022
export default function writeBatchSummary(): void {
  const batch = process.env.AI_BATCH;
  const dir = join(process.cwd(), 'playtest-results', 'ai');
  if (!batch || !existsSync(dir)) return;
  const runs: BatchRun[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('batch-'))) {
    try {
      const run = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Omit<BatchRun, 'report'> & { info: { batch?: string } };
      if (run.info?.batch === batch) runs.push({ ...run, report: file.replace(/\.json$/, '.md') });
    } catch {
      // A transcript that cannot be read is left out of the summary, not the reason it fails.
    }
  }
  const refused = batchRefusal(dir, batch);
  clearBatchRefusal(dir, batch);
  if (runs.length < 2 && !refused) return;
  const out = join(dir, `batch-${batch}.md`);
  writeFileSync(out, renderBatchSummary(batch, runs, refused));
  console.log(`AI playtest batch summary: playtest-results/ai/batch-${batch}.md (${runs.length} seeds)`);
}
