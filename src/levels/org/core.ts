import { NAMES, band } from '../line-manager';
import { PERSONALITIES } from '../../personalities';
import { attritionDriver, chanceOver, nextRandom, shown, TUNING as SIM, type Cause, type HistoryEntry, type NewPerson, type SimState, type Want } from '../../sim';

/**
 * Mechanics the levels that run an organization of aggregate units share: the director's groups and the VP's
 * divisions. Each unit is one aggregate team in the simulation core, led by a person with the role `manager`.
 */

export const WANTS: readonly Want[] = ['growth', 'recognition', 'stability', 'autonomy'];

/** A level's own generator, apart from the simulation's and the situation engine's. */
export type Rng = { rngState: number };
export const random = (s: Rng): number => nextRandom(s);
export const randomInt = (s: Rng, [min, max]: readonly [number, number]) => min + Math.floor(random(s) * (max - min + 1));
export const pick = <T>(s: Rng, items: readonly T[]): T => items[Math.floor(random(s) * items.length)]!;

export const rule = (ruleId: string): Cause => ({ kind: 'rule', ruleId });

/** The quarter of a level a week falls in, from 1. */
export const quarterOf = (startWeek: number, sim: SimState, weeksPerQuarter: number) => Math.floor((sim.week - startWeek) / weeksPerQuarter) + 1;

/** The id of the person leading a unit, if an active person does. */
export function leaderOf(sim: SimState, teamId: string): string | null {
  const leader = sim.teams[teamId]?.leader;
  return leader?.kind === 'person' && sim.people[leader.id]?.status === 'active' ? leader.id : null;
}

/** An unused name from the list; once all are taken, a listed name with the lowest number from 2 that makes it unused. */
export function unusedName(level: Rng, list: readonly string[], taken: readonly string[]): string {
  for (let n = 1; ; n++) {
    const free = list.map((name) => (n === 1 ? name : `${name} ${n}`)).filter((name) => !taken.includes(name));
    if (free.length > 0) return pick(level, free);
  }
}

/** The next id with the prefix that nothing in `used` has. */
export function nextId<K extends string>(level: { counters: Record<K, number> }, key: K, prefix: string, used: Record<string, unknown>): string {
  do level.counters[key] += 1;
  while (used[`${prefix}${level.counters[key]}`]);
  return `${prefix}${level.counters[key]}`;
}

export const takenNames = (sim: SimState) => Object.values(sim.people).map((p) => p.name);
export const teamNames = (sim: SimState) => Object.values(sim.teams).map((t) => t.name);
export const projectNames = (sim: SimState) => Object.values(sim.projects).map((p) => p.name);

type Ids = Rng & { counters: { person: number } };
export type NewPersonOverrides = Partial<NewPerson>;

/** A new leader for a unit, whose name nobody in the simulation has, with management skill drawn from `skill`. */
export function generateLeader(level: Ids, sim: SimState, prefix: string, skill: readonly [number, number], overrides: NewPersonOverrides = {}): NewPerson {
  return {
    id: nextId(level, 'person', prefix, sim.people),
    name: unusedName(level, NAMES.people, takenNames(sim)),
    role: 'manager',
    skill: randomInt(level, skill),
    motivation: randomInt(level, [40, 80]),
    stress: randomInt(level, [15, 50]),
    trust: randomInt(level, [40, 70]),
    want: pick(level, WANTS),
    personality: pick(level, PERSONALITIES),
    ...overrides,
  };
}

export interface OutsiderRanges {
  trust: readonly [number, number];
  motivation: readonly [number, number];
  stress: readonly [number, number];
}

/** A person outside the organization: the level's executive, or one of its peers. */
export function generateOutsider(level: Ids, sim: SimState, role: 'executive' | 'peer', ranges: OutsiderRanges) {
  return {
    id: nextId(level, 'person', 'x', sim.people),
    name: unusedName(level, NAMES.people, takenNames(sim)),
    role,
    personality: pick(level, PERSONALITIES),
    want: pick(level, WANTS),
    trust: randomInt(level, ranges.trust),
    motivation: randomInt(level, ranges.motivation),
    stress: randomInt(level, ranges.stress),
  };
}

/** What someone remembers: their latest notes, newest first. */
export const memoryOf = (history: HistoryEntry[]) =>
  history
    .filter((h) => h.note)
    .map((h) => h.note!)
    .reverse()
    .slice(0, 3);

/** A change in words, or none when it did not move. */
export const moved = (was: number, now: number, up: string, down: string): string[] => {
  if (now > was) return [up];
  return now < was ? [down] : [];
};

type HabitResult<L> = { ok: true; level: L } | { ok: false; error: string };

/** Changes one of a level's standing habits to one of its options; anything else is refused and changes nothing. */
export function setHabit<L extends { habits: object }>(level: L, options: Record<string, readonly unknown[]>, command: unknown): HabitResult<L> {
  if (typeof command !== 'object' || command === null) return { ok: false, error: 'a habit change must be an object' };
  const c = command as { habit?: unknown; value?: unknown };
  if (typeof c.habit !== 'string' || !Object.hasOwn(options, c.habit)) return { ok: false, error: `unknown habit ${shown(c.habit)}` };
  if (!options[c.habit]!.includes(c.value)) return { ok: false, error: `unknown option ${shown(c.value)} for ${c.habit}` };
  const s = structuredClone(level);
  (s.habits as Record<string, unknown>)[c.habit] = c.value;
  return { ok: true, level: s };
}

/** Losses ahead: the share of a unit's heads expected to leave over the coming weeks at which its leader warns the player. */
export const LOSSES_AHEAD_SHARE = 0.04;

/**
 * Each of these units expected to lose at least `LOSSES_AHEAD_SHARE` of its heads, and at least one head, over the coming
 * weeks if its attrition risk stays where it is now, with that number rounded: what its leader would tell the player of
 * people talking about leaving.
 */
// @spec DIR-RECAP-005, VP-RECAP-004
export function lossesAhead(sim: SimState, unitIds: string[], weeks: number): { id: string; name: string; count: number; cause: 'motivation' | 'stress' }[] {
  return unitIds.flatMap((id) => {
    const a = sim.teams[id]?.aggregate;
    if (!a) return [];
    const share = chanceOver((a.attritionRisk / 100) * SIM.aggregateAttritionPerWeek, weeks);
    const count = Math.round(a.headcount * share);
    const cause = attritionDriver(a.motivation, a.stress);
    return share >= LOSSES_AHEAD_SHARE && count >= 1 ? [{ id, name: sim.teams[id]!.name, count, cause }] : [];
  });
}

/** How far a unit's attrition risk must move in a quarter to count as rising or falling. */
export const RISK_TREND_STEP = 3;

/**
 * Each unit that lost at least two heads over the last four quarters, ending with the quarter just played: what it lost in
 * each of them, oldest first, whether its attrition risk rose, fell or held over that quarter, that risk's band as it ended, and
 * how many heads a year that risk loses at the unit's size, by the simulation's own per-head rule for aggregate teams.
 */
// @spec DIR-RECAP-007, VP-RECAP-005
export function lossTrend(
  lost: readonly { week: number; unitId: string; count: number }[],
  unitIds: readonly string[],
  sim: SimState,
  played: number,
  weeksPerQuarter: number,
  risk: Readonly<Record<string, readonly number[]>>,
): { id: string; name: string; byQuarter: number[]; total: number; risk: 'rising' | 'falling' | 'steady'; band?: number; perYear?: number }[] {
  return unitIds.flatMap((id) => {
    const team = sim.teams[id];
    if (!team) return [];
    const byQuarter = [3, 2, 1, 0].map((back) => lost.filter((x) => x.unitId === id && x.week === played - back * weeksPerQuarter).reduce((n, x) => n + x.count, 0));
    const total = byQuarter.reduce((a, b) => a + b, 0);
    if (total < 2) return [];
    const [before, now] = (risk[id] ?? []).slice(-2);
    const trend = before === undefined || now === undefined ? 'steady' : now - before >= RISK_TREND_STEP ? 'rising' : before - now >= RISK_TREND_STEP ? 'falling' : 'steady';
    const heads = team.aggregate?.headcount ?? 0;
    const perYear = (r: number) => Math.round(heads * chanceOver((r / 100) * SIM.aggregateAttritionPerWeek, 52));
    return [{ id, name: team.name, byQuarter, total, risk: trend, ...(now === undefined ? {} : { band: band(now), perYear: perYear(now) }) }];
  });
}

/** Keeps each unit's attrition risk as each quarter ends, the last two. */
export function rememberRisk(risk: Record<string, number[]> | undefined, unitIds: readonly string[], sim: SimState): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const id of unitIds) {
    const a = sim.teams[id]?.aggregate;
    if (a) out[id] = [...(risk?.[id] ?? []), a.attritionRisk].slice(-2);
  }
  return out;
}

/**
 * What has become of one engineer of the player's first team, from the simulation: one who departed since `since` first,
 * else the next in turn of those still in the organization; none when nobody is left to tell.
 */
// @spec SENIOR-RECAP-009, DIR-RECAP-008, VP-RECAP-006
export function firstTeamLine(sim: SimState, ids: readonly string[] | undefined, turn: number, since: number): { personId: string; line: string } | undefined {
  const people = (ids ?? []).map((id) => sim.people[id]).filter((p): p is NonNullable<typeof p> => p !== undefined);
  const gone = people.find((p) => p.status === 'departed' && p.departure && p.departure.week >= since);
  if (gone) return { personId: gone.id, line: gone.departure!.reason === 'transferred' ? `${gone.name}, from your first team, has moved on to another part of the company.` : `${gone.name}, from your first team, has left the company.` };
  const still = people.filter((p) => p.status === 'aggregated');
  if (!still.length) return undefined;
  const p = still[turn % still.length]!;
  const unit = (p.teamId && sim.teams[p.teamId]?.name) || 'the organization';
  const rated = p.performance === 'unrated' ? 'not yet rated' : `rated ${p.performance}`;
  const promoted = p.history.some((h) => h.note === 'Was promoted');
  return { personId: p.id, line: promoted ? `${p.name}, from your first team, was promoted, and is in ${unit}, ${rated}.` : `${p.name}, from your first team, is still in ${unit}, ${rated}.` };
}
