import { compareCodeUnits, type ChangeLogEntry } from '../../sim';
import type { LineState, StressCause, StressSource } from './types';

/** How the level names what raises an engineer's stress, in the recap, the watch line, a goal and the review. */
export const STRESS_CAUSE_WORDS: Record<StressCause, string> = {
  answered: 'something you answered',
  approvals: 'signing approvals',
  nightPages: 'night pages',
  work: 'work you gave them',
  routine: 'reviews and requests the team took on',
  newWork: 'new work',
  rollBack: 'a rollback',
  coaching: 'coaching',
  interviewing: 'interviewing',
};
export const SOURCE_WORDS: Record<StressSource, string> = { ...STRESS_CAUSE_WORDS, setbacks: 'setbacks on projects', trouble: 'projects in trouble' };

/** The simulation's own rules that raise a team's stress. */
const RULE_SOURCES: Record<string, StressSource> = { 'rule.setbacks': 'setbacks', 'rule.stress': 'trouble' };

/** Adds one source's rise in an engineer's stress to the review period's count. */
// @spec LINE-STRESS-001
export function countStress(s: LineState, source: StressSource, rise: number): void {
  const counts = (s.periodStress ??= {});
  counts[source] = (counts[source] ?? 0) + rise;
}

/** Counts what the simulation's advance did to the team's stress. */
// @spec LINE-STRESS-001
export function tallyAdvance(s: LineState, engineers: readonly string[], log: readonly ChangeLogEntry[]): void {
  const team = new Set(engineers);
  for (const e of log) {
    if (e.target.kind !== 'person' || e.field !== 'stress' || e.cause.kind !== 'rule' || !team.has(e.target.id)) continue;
    const source = RULE_SOURCES[e.cause.ruleId];
    const rise = Number(e.after) - Number(e.before);
    if (source && rise > 0) countStress(s, source, rise);
  }
}

/** What raised the team's stress most this review period: up to two, the second only with at least a fifth of it. */
// @spec LINE-STRESS-002
export function stressSources(s: Pick<LineState, 'periodStress'>): StressSource[] {
  const all = Object.entries(s.periodStress ?? {}).sort(([a, x], [b, y]) => y - x || compareCodeUnits(a, b)) as [StressSource, number][];
  const total = all.reduce((n, [, x]) => n + x, 0);
  return all.filter(([, x], i) => x > 0 && (i === 0 || x >= total / 5)).slice(0, 2).map(([source]) => source);
}
