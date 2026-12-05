import type { SimState } from '../../sim';

/** The goals not yet met, and the weeks left, when a level's next review comes at the end of the coming turn; none otherwise. */
// @spec SENIOR-RECAP-012, DIR-RECAP-018, VP-RECAP-012
export function goalsAhead(
  statuses: readonly { text: string; progress: string; achieved: boolean; dropped?: boolean }[],
  startWeek: number,
  sim: SimState,
  params: { weeksPerStep: number; reviewEveryWeeks: number },
): { weeks: number; goals: { text: string; progress: string }[] } | undefined {
  const into = (sim.week - startWeek) % params.reviewEveryWeeks;
  const weeks = params.reviewEveryWeeks - into;
  const open = statuses.filter((g) => !g.achieved && !g.dropped).map(({ text, progress }) => ({ text, progress }));
  return into !== 0 && weeks <= params.weeksPerStep && open.length ? { weeks, goals: open } : undefined;
}
