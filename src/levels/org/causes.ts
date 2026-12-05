import type { CareerLevel } from '../../loop/types';
import type { Cause, ChangeLogEntry } from '../../sim';

/** For each unit, how much each cause moved its motivation and stress since the last recap. */
export type Moved = Record<string, Record<string, { motivation: number; stress: number }>>;

/** For each unit, the causes that lowered its motivation most and those that raised its stress most, in words. */
export type PushedBy = Record<string, { motivation: string[]; stress: string[] }>;

/** A unit the recap expects to lose people, as the levels report it. */
type Ahead = { id: string; cause: 'motivation' | 'stress'; because?: string[] };

/** The words a level gives the causes of its units' changes, by action or rule id. */
export interface CauseWords<L> {
  units(level: L): string[];
  words: Record<string, string>;
}

const keyOf = (c: Cause) => (c.kind === 'action' ? c.actionId : c.kind === 'rule' ? c.ruleId : 'situation');

/** Adds a change log's moves of the units' motivation and stress to what is remembered since the last recap. */
function record(moved: Moved, units: readonly string[], log: readonly ChangeLogEntry[]): Moved {
  const out = structuredClone(moved);
  for (const e of log) {
    if (e.target.kind !== 'team' || !units.includes(e.target.id) || (e.field !== 'motivation' && e.field !== 'stress')) continue;
    if (typeof e.before !== 'number' || typeof e.after !== 'number') continue;
    const unit = (out[e.target.id] ??= {});
    const sums = (unit[keyOf(e.cause)] ??= { motivation: 0, stress: 0 });
    sums[e.field] += e.after - e.before;
  }
  return out;
}

/** The one or two causes that pushed a unit's risk the most by what drives it, each by at least a point, in words. */
export function causesOf(moved: Moved, ahead: Ahead, words: Record<string, string>): string[] {
  const sums = Object.entries(moved[ahead.id] ?? {}).map(([key, s]) => ({ key, push: ahead.cause === 'motivation' ? -s.motivation : s.stress }));
  return sums
    .filter((x) => x.push >= 1)
    .sort((a, b) => b.push - a.push || a.key.localeCompare(b.key))
    .slice(0, 2)
    .map((x) => words[x.key] ?? (x.key === 'situation' ? 'something you answered' : 'the quarter’s work'));
}

/** Every unit's causes for each driver of losing people, leaving out the units with none. */
// @spec DIR-RECAP-017, VP-RECAP-011, SENIOR-RECAP-011
export function pushedBy(moved: Moved, units: readonly string[], words: Record<string, string>): PushedBy {
  const out: PushedBy = {};
  for (const id of units) {
    const motivation = causesOf(moved, { id, cause: 'motivation' }, words);
    const stress = causesOf(moved, { id, cause: 'stress' }, words);
    if (motivation.length || stress.length) out[id] = { motivation, stress };
  }
  return out;
}

/**
 * Remembers what moved each unit's motivation and stress between recaps, so a recap can say what pushed a unit toward
 * losing people, and what drove the losses of one that lost them.
 */
// @spec DIR-RECAP-009, VP-RECAP-007, DIR-RECAP-017, VP-RECAP-011, SENIOR-RECAP-011
export function withCauses<L extends { moved?: Moved }>(inner: CareerLevel<L>, config: CauseWords<L>): CareerLevel<L> {
  const add = (level: L, log: readonly ChangeLogEntry[]): L => ({ ...level, moved: record(level.moved ?? {}, config.units(level), log) });
  return {
    ...inner,
    choose(level, sim, momentId, choiceId) {
      const r = inner.choose(level, sim, momentId, choiceId);
      return r.ok ? { ...r, level: add(r.level, r.log) } : r;
    },
    afterAdvance(level, sim, log) {
      const r = inner.afterAdvance(level, sim, log);
      return { ...r, level: add(r.level, log) };
    },
    endWeek(level, sim) {
      const e = inner.endWeek(level, sim);
      if (!e.ok) return e;
      const moved = record(level.moved ?? {}, config.units(level), e.log);
      const recap = e.recap as { changes?: { lossesAhead?: Ahead[] } };
      if (!recap.changes) return { ...e, level: { ...e.level, moved: {} } };
      const ahead = recap.changes.lossesAhead?.map((x) => {
        const because = causesOf(moved, x, config.words);
        return because.length ? { ...x, because } : x;
      });
      const changes = { ...recap.changes, ...(ahead && { lossesAhead: ahead }), pushedBy: pushedBy(moved, config.units(level), config.words) };
      return { ...e, level: { ...e.level, moved: {} }, recap: { ...recap, changes } };
    },
  };
}
