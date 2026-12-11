import type { CareerLevel } from '../../loop/types';
import { behindScheduleProjects, compareCodeUnits, overdueProjects, type Cause, type ChangeLogEntry, type SimState } from '../../sim';
import { leaderOf } from './core';
import { farPastDate } from './moments';

/** For each unit, how much each cause moved its motivation and stress since the last recap. */
export type Moved = Record<string, Record<string, { motivation: number; stress: number }>>;

/** For each unit, the causes that lowered its motivation most and those that raised its stress most, in words. */
export type PushedBy = Record<string, { motivation: string[]; stress: string[]; leader?: string }>;

/** Since the last recap, by cause: progress each unit's projects lost, and heads each unit lost. */
export type Slowed = { progress: Record<string, Record<string, number>>; heads: Record<string, Record<string, number>> };

/** A project late at the recap, with what slowed it most since the last one, in words. */
export interface Slip {
  projectId: string;
  name: string;
  unitId: string;
  unit: string;
  overdue: boolean;
  /** Weeks past its deadline it is on pace to land, when that is far enough to name it every recap. */
  lateBy?: number;
  because: string[];
}

/** The words for causes no level names: the simulation's own setbacks. */
const SLOW_WORDS: Record<string, string> = { 'rule.setbacks': 'setbacks' };

/** A unit the recap expects to lose people, as the levels report it. */
type Ahead = { id: string; cause: 'motivation' | 'stress'; because?: string[]; leader?: string };

/** The words a level gives the causes of its units' changes, by action or rule id. */
export interface CauseWords<L> {
  units(level: L): string[];
  words: Record<string, string>;
  /** Whether the recap says why each late project slipped (DIR-RECAP-019, VP-RECAP-013). */
  slips?: boolean;
  /** Weeks past its deadline beyond which a late project is named every recap, with those weeks. */
  farLateWeeks?: number;
  /** The cause that is a unit's leader's own running of it: named with the leader's name, and marked as the leader's. */
  leader?: string;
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

/** Adds a change log's progress lost by the units' projects, and heads lost by the units, to what is remembered by cause. */
function recordSlowing(slowed: Slowed | undefined, units: readonly string[], log: readonly ChangeLogEntry[], sim: SimState): Slowed {
  const out: Slowed = structuredClone(slowed ?? { progress: {}, heads: {} });
  for (const e of log) {
    if (typeof e.before !== 'number' || typeof e.after !== 'number' || e.after >= e.before) continue;
    const key = keyOf(e.cause);
    // A week's own work only adds; a project's progress falls only for a cause worth naming.
    if (e.target.kind === 'project' && e.field === 'progress' && units.includes(sim.projects?.[e.target.id]?.teamId ?? '')) {
      const p = (out.progress[e.target.id] ??= {});
      p[key] = (p[key] ?? 0) + e.after - e.before;
    } else if (e.target.kind === 'team' && e.field === 'headcount' && units.includes(e.target.id)) {
      const h = (out.heads[e.target.id] ??= {});
      h[key] = (h[key] ?? 0) + e.after - e.before;
    }
  }
  return out;
}

/** What a cause is called where it slowed a project, or cost a unit heads. */
const slowWord = (key: string, words: Record<string, string>) => words[key] ?? SLOW_WORDS[key] ?? (key === 'situation' ? 'something you answered' : 'the quarter’s work');
const headsWord = (key: string, n: number, words: Record<string, string>) => (key === 'rule.departure' ? `${n} ${n === 1 ? 'person' : 'people'} leaving` : `${slowWord(key, words)} (${n} fewer ${n === 1 ? 'person' : 'people'})`);

/**
 * Each of the units' projects late now that became late since the last recap, or lost ground or people since it, or is
 * on pace to land more than `farLateWeeks` past its deadline, with what slowed it most: the causes that cost it progress,
 * the most first, then those that cost its unit heads, at most three; and, when that far, by how many weeks.
 */
// @spec DIR-RECAP-019, VP-RECAP-013
export function slips(slowed: Slowed | undefined, lateBefore: readonly string[] | undefined, units: readonly string[], sim: SimState, words: Record<string, string>, farLateWeeks = Infinity): { slipped: Slip[]; late: string[] } {
  const overdue = new Set(overdueProjects(sim).map((p) => p.id));
  const late = [...overdueProjects(sim), ...behindScheduleProjects(sim)].filter((p) => units.includes(p.teamId)).map((p) => p.id).sort(compareCodeUnits);
  const slipped = late.flatMap((id) => {
    const p = sim.projects[id]!;
    const lost = Object.entries(slowed?.progress[id] ?? {}).filter(([, n]) => n <= -1).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([k]) => slowWord(k, words));
    const heads = Object.entries(slowed?.heads[p.teamId] ?? {}).filter(([, n]) => n <= -1).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([k, n]) => headsWord(k, -n, words));
    const because = [...new Set([...lost, ...heads])].slice(0, 3);
    const far = farPastDate([p], sim.week, farLateWeeks);
    if (lateBefore?.includes(id) && !because.length && !far) return [];
    return [{ projectId: id, name: p.name, unitId: p.teamId, unit: sim.teams[p.teamId]?.name ?? p.teamId, overdue: overdue.has(id), ...(far && { lateBy: far.late }), because }];
  });
  return { slipped, late };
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

/**
 * The words for a unit's causes, the leader's running of it named with its leader's name while it has one; and that
 * word, so a recap can tell the leader's cause from the rest.
 */
function unitWords(words: Record<string, string>, leaderKey: string | undefined, sim: SimState, unitId: string): { words: Record<string, string>; leader?: string } {
  if (!leaderKey) return { words };
  const id = sim.teams ? leaderOf(sim, unitId) : null;
  const name = id ? sim.people[id]?.name : undefined;
  const leader = name ? `how ${name} runs it` : words[leaderKey];
  return leader ? { words: { ...words, [leaderKey]: leader }, leader } : { words };
}

/** The leader's word, when it is among the causes named. */
const marked = (named: readonly string[], leader: string | undefined) => (leader && named.includes(leader) ? { leader } : {});

/** Every unit's causes for each driver of losing people, leaving out the units with none. */
// @spec DIR-RECAP-017, VP-RECAP-011, SENIOR-RECAP-011
export function pushedBy(moved: Moved, units: readonly string[], words: Record<string, string>, sim?: SimState, leaderKey?: string): PushedBy {
  const out: PushedBy = {};
  for (const id of units) {
    const w = sim ? unitWords(words, leaderKey, sim, id) : { words };
    const motivation = causesOf(moved, { id, cause: 'motivation' }, w.words);
    const stress = causesOf(moved, { id, cause: 'stress' }, w.words);
    if (motivation.length || stress.length) out[id] = { motivation, stress, ...marked([...motivation, ...stress], w.leader) };
  }
  return out;
}

/**
 * Remembers what moved each unit's motivation and stress between recaps, so a recap can say what pushed a unit toward
 * losing people, and what drove the losses of one that lost them.
 */
// @spec DIR-RECAP-009, VP-RECAP-007, DIR-RECAP-017, VP-RECAP-011, SENIOR-RECAP-011
export function withCauses<L extends { moved?: Moved; slowed?: Slowed; lateBefore?: string[] }>(inner: CareerLevel<L>, config: CauseWords<L>): CareerLevel<L> {
  const add = (level: L, log: readonly ChangeLogEntry[], sim: SimState): L => ({
    ...level,
    moved: record(level.moved ?? {}, config.units(level), log),
    ...(config.slips && { slowed: recordSlowing(level.slowed, config.units(level), log, sim) }),
  });
  return {
    ...inner,
    choose(level, sim, momentId, choiceId) {
      const r = inner.choose(level, sim, momentId, choiceId);
      return r.ok ? { ...r, level: add(r.level, r.log, r.sim) } : r;
    },
    afterAdvance(level, sim, log, given) {
      const r = inner.afterAdvance(level, sim, log, given);
      const played = add(r.level, log, r.sim ?? sim);
      // @spec DIR-RECAP-019, VP-RECAP-013
      // What slipped is told once the turn's weeks have played, so a project that slid during them is in this recap.
      const recap = (r.recap ?? given) as { changes?: object } | undefined;
      if (!config.slips || !recap?.changes) return { ...r, level: played };
      const slow = slips(played.slowed, played.lateBefore, config.units(played), r.sim ?? sim, config.words, config.farLateWeeks);
      return { ...r, level: { ...played, slowed: { progress: {}, heads: {} }, lateBefore: slow.late }, recap: { ...recap, changes: { ...recap.changes, slipped: slow.slipped } } };
    },
    endWeek(level, sim) {
      const e = inner.endWeek(level, sim);
      if (!e.ok) return e;
      const moved = record(level.moved ?? {}, config.units(level), e.log);
      const recap = e.recap as { changes?: { lossesAhead?: Ahead[] } };
      if (!recap.changes) return { ...e, level: { ...e.level, moved: {} } };
      const ahead = recap.changes.lossesAhead?.map((x) => {
        const w = unitWords(config.words, config.leader, e.sim, x.id);
        const because = causesOf(moved, x, w.words);
        return because.length ? { ...x, because, ...marked(because, w.leader) } : x;
      });
      const units = config.units(level);
      const changes = { ...recap.changes, ...(ahead && { lossesAhead: ahead }), pushedBy: pushedBy(moved, units, config.words, e.sim, config.leader) };
      // What the week's end slowed is kept with the rest, for the recap to tell once the turn has played.
      return { ...e, level: { ...e.level, moved: {}, ...(config.slips && { slowed: recordSlowing(level.slowed, units, e.log, e.sim) }) }, recap: { ...recap, changes } };
    },
  };
}
