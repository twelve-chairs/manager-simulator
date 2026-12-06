import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The mark a batch stopped on refusals leaves beside its reports (docs/intent/playtest, The AI Playtester), so that its
 * other runs, each in a worker of its own, stop before their next decision and runs not yet begun do not start.
 */
const refusalMark = (dir: string, batch: string) => join(dir, `.refused-${batch}`);

/** Marks a batch as stopped on refusals, with the reason. */
// @spec PLAY-AI-022
export function markBatchRefused(dir: string, batch: string, reason: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(refusalMark(dir, batch), reason);
}

/** Why a batch stopped on refusals, or undefined while it has not. */
// @spec PLAY-AI-022
export function batchRefusal(dir: string, batch: string): string | undefined {
  const mark = refusalMark(dir, batch);
  return existsSync(mark) ? readFileSync(mark, 'utf8') : undefined;
}

/** Forgets a batch's mark once its summary is written. */
export function clearBatchRefusal(dir: string, batch: string): void {
  rmSync(refusalMark(dir, batch), { force: true });
}
