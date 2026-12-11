import {
  PERFORMANCE_LEVELS,
  type Cause,
  type ChangeLogEntry,
  type HistoryEntry,
  type PerformanceLevel,
  type Person,
  type Plan,
  type Project,
  type Rating,
  type SimState,
  type Team,
  type TeamAggregate,
  type ValueTarget,
  type WantTags,
} from './types.ts';
import { TUNING } from './tuning.ts';

/** A working copy of the state plus the change log for the operation in progress. */
export interface Ctx {
  s: SimState;
  log: ChangeLogEntry[];
}

/**
 * Orders strings by their UTF-16 code units: the same order on every machine and in every locale. Ids are sorted this
 * way wherever order matters, because a locale-aware comparison could order them differently for different players and
 * so break the rule that a run is reproducible from its seed.
 */
export function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/**
 * Words a value that came from outside the game, such as part of a command in a save, for an error message. Never
 * throws: `String()` does on an object from JSON whose `toString` is not a function, so only primitives are written out.
 */
export function shown(value: unknown): string {
  switch (typeof value) {
    case 'string':
    case 'number':
    case 'boolean':
    case 'bigint':
    case 'undefined':
      return String(value);
    case 'object':
      if (value === null) return 'null';
      return Array.isArray(value) ? 'a list' : 'an object';
    default:
      return `a ${typeof value}`;
  }
}

/** Orders records by id, in code-unit order. */
export const byId = (x: { id: string }, y: { id: string }) => compareCodeUnits(x.id, y.id);

/** Where a project stands against its schedule, given the ids of the overdue and the behind-schedule projects. */
export type Schedule = 'onSchedule' | 'behind' | 'overdue';
export function scheduleOf(id: string, overdue: ReadonlySet<string>, behind: ReadonlySet<string>): Schedule {
  if (overdue.has(id)) return 'overdue';
  return behind.has(id) ? 'behind' : 'onSchedule';
}

export const sortedIds = (record: Record<string, unknown>) => Object.keys(record).sort(compareCodeUnits);

const copyEach = <T>(record: Record<string, T>, copy: (x: T) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(record).map(([id, x]) => [id, copy(x)]));

/**
 * A copy of the state for one operation to change. History and rating entries are only ever appended or replaced
 * whole, never edited, so the lists are copied and their entries shared; everything else is copied in full. Deep-copying
 * every entry on every operation was most of a long run's time.
 */
// @spec SIM-STATE-002
export function cloneState(s: SimState): SimState {
  return {
    week: s.week,
    rngState: s.rngState,
    player: { ...s.player, ratingHistory: [...s.player.ratingHistory] },
    people: copyEach(s.people, (p) => ({ ...p, history: [...p.history], ...(p.departure && { departure: { ...p.departure } }) })),
    teams: structuredClone(s.teams),
    projects: copyEach(s.projects, (p) => ({ ...p })),
  };
}

export const clamp100 = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** mulberry32: a small, fast, seedable generator whose whole state is one 32-bit integer, advanced in place. */
export function nextRandom(holder: { rngState: number }): number {
  const a = (holder.rngState + 0x6d2b79f5) >>> 0;
  holder.rngState = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const random = (ctx: Ctx): number => nextRandom(ctx.s);

/** Chance of at least one event over `weeks`, given a weekly chance. */
export const chanceOver = (weekly: number, weeks: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, weekly)), weeks);

export function record(ctx: Ctx, cause: Cause, target: ChangeLogEntry['target'], field: string, before: unknown, after: unknown) {
  if (before !== after) ctx.log.push({ cause, target, field, before, after });
}

/** Active members of a detailed team; a team's leader is not one of its members. */
export function members(s: SimState, teamId: string): Person[] {
  const team = s.teams[teamId];
  const leaderId = team?.leader?.kind === 'person' ? team.leader.id : undefined;
  return sortedIds(s.people)
    .map((id) => s.people[id]!)
    .filter((p) => p.teamId === teamId && p.status === 'active' && p.id !== leaderId);
}

/** A project's progress as the whole percentage of its scope done, rounded down, so only finished work reads 100. */
// @spec UI-WEEK-021
export function percentDone(p: { progress: number; scope: number }): number {
  return p.scope > 0 ? Math.min(100, Math.max(0, Math.floor((100 * p.progress) / p.scope))) : 0;
}

/** The projects already complete as a level takes a run over, marked as before its time, so it never counts them as shipped in it. */
// @spec SENIOR-HAND-008, DIR-HAND-008, VP-HAND-009
export const pastCompletions = (s: SimState): Record<string, number> => Object.fromEntries(Object.values(s.projects).filter((p) => p.status === 'completed').map((p) => [p.id, -1000]));

export function attritionRiskOf(motivation: number, stress: number) {
  return clamp100((100 - motivation) / 2 + stress / 4);
}

export type AttritionDriver = 'motivation' | 'stress';

/** What drives an attrition risk most, by the weights `attritionRiskOf` gives them: low motivation or high stress. */
// @spec DIR-RECAP-005, DIR-RECAP-004
export function attritionDriver(motivation: number, stress: number): AttritionDriver {
  return (100 - motivation) / 2 >= stress / 4 ? 'motivation' : 'stress';
}

export function summarize(s: SimState, team: Team): TeamAggregate {
  if (team.form === 'aggregate' && team.aggregate) return { ...team.aggregate };
  const ms = members(s, team.id);
  const mean = (f: (p: Person) => number) => (ms.length ? Math.round(ms.reduce((a, p) => a + f(p), 0) / ms.length) : 0);
  const motivation = mean((p) => p.motivation);
  const stress = mean((p) => p.stress);
  const ratings = emptyRatings();
  for (const p of ms) ratings[p.performance] += 1;
  return { headcount: ms.length, skill: mean((p) => p.skill), motivation, stress, attritionRisk: attritionRiskOf(motivation, stress), ratings };
}

export const emptyRatings = (): Record<PerformanceLevel, number> =>
  Object.fromEntries(PERFORMANCE_LEVELS.map((l) => [l, 0])) as Record<PerformanceLevel, number>;

/** Output factor shared by project work and contribution: 1 for an average, unstressed engineer. */
export const outputFactor = (skill: number, motivation: number, stress: number) =>
  (skill / 50) * (0.5 + motivation / 100) * (1 - stress / 200);

/** A team's named heads at a rating: its engineers marked `aggregated` who hold it, in id order. */
export const namedAt = (s: SimState, teamId: string, level: PerformanceLevel): Person[] =>
  Object.values(s.people)
    .filter((p) => p.status === 'aggregated' && p.role === 'engineer' && p.teamId === teamId && p.performance === level)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** Picks one of a team's named heads at a rating by the week, the team and the rating: no draw from the generator. */
// @spec SIM-TEAM-015
export function pickNamed(s: SimState, teamId: string, level: PerformanceLevel): Person | undefined {
  const named = namedAt(s, teamId, level);
  if (!named.length) return undefined;
  let h = s.week + PERFORMANCE_LEVELS.indexOf(level) * 31;
  for (const ch of teamId) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return named[h % named.length];
}

/** A named head leaves: they depart at the current week with the reason given. */
function departNamed(ctx: Ctx, p: Person, reason: 'quit' | 'transferred', cause: Cause) {
  record(ctx, cause, { kind: 'person', id: p.id }, 'status', p.status, 'departed');
  p.status = 'departed';
  p.departure = { week: ctx.s.week, reason };
}

/** Named heads beyond a rating's count depart as transferred: a team never names more people at a rating than it holds. */
// @spec SIM-TEAM-015
export function settleNamed(ctx: Ctx, team: Team, cause: Cause) {
  const agg = team.aggregate;
  if (!agg) return;
  for (const level of PERFORMANCE_LEVELS) {
    while (namedAt(ctx.s, team.id, level).length > agg.ratings[level]) departNamed(ctx, pickNamed(ctx.s, team.id, level)!, 'transferred', cause);
  }
}

/**
 * Removes `n` heads from an aggregate team, each from a performance level drawn at random,
 * weighted by its count and by how likely people at that level are to leave. Lost to attrition, a head at a rating where
 * the team has named heads takes one of them with it.
 */
export function loseHeads(ctx: Ctx, team: Team, n: number, cause: Cause, attrition = false) {
  const agg = team.aggregate!;
  const headcountBefore = agg.headcount;
  const ratingsBefore = { ...agg.ratings };
  for (let i = 0; i < n && agg.headcount > 0; i++) {
    const weights = PERFORMANCE_LEVELS.map((l) => agg.ratings[l] * TUNING.lossWeightByLevel[l]);
    let pick = random(ctx) * weights.reduce((a, b) => a + b, 0);
    let level: PerformanceLevel = 'unrated';
    for (const [j, l] of PERFORMANCE_LEVELS.entries()) {
      if (weights[j] === 0) continue;
      level = l;
      pick -= weights[j]!;
      if (pick < 0) break;
    }
    agg.ratings[level] -= 1;
    agg.headcount -= 1;
    // @spec SIM-TEAM-015
    const named = attrition ? pickNamed(ctx.s, team.id, level) : undefined;
    if (named) departNamed(ctx, named, 'quit', cause);
  }
  settleNamed(ctx, team, cause);
  record(ctx, cause, { kind: 'team', id: team.id }, 'headcount', headcountBefore, agg.headcount);
  if (headcountBefore !== agg.headcount) {
    ctx.log.push({ cause, target: { kind: 'team', id: team.id }, field: 'ratings', before: ratingsBefore, after: { ...agg.ratings } });
  }
}

/** Adds heads to an aggregate team at the given performance level. */
export function gainHeads(ctx: Ctx, team: Team, n: number, level: PerformanceLevel, cause: Cause) {
  const agg = team.aggregate!;
  const before = { ...agg.ratings };
  record(ctx, cause, { kind: 'team', id: team.id }, 'headcount', agg.headcount, agg.headcount + n);
  agg.headcount += n;
  agg.ratings[level] += n;
  ctx.log.push({ cause, target: { kind: 'team', id: team.id }, field: 'ratings', before, after: { ...agg.ratings } });
}

const isLow = (r: Rating) => r === 'below' || r === 'partial';

/** The plan someone is on, from their ratings, oldest first. */
export function planFrom(ratings: Rating[]): Plan {
  let run = 0;
  for (let i = ratings.length - 1; i >= 0 && isLow(ratings[i]!); i--) run++;
  const PLANS: Plan[] = ['none', 'coaching', 'pip'];
  return PLANS[run] ?? 'failedPip';
}

export const personRatings = (p: Person): Rating[] => p.history.flatMap((h) => (h.rating ? [h.rating] : []));

export const isOverdue = (s: SimState, p: Project) => p.status === 'active' && s.week > p.deadlineWeek;

export function isBehind(s: SimState, p: Project) {
  if (p.status !== 'active' || isOverdue(s, p)) return false;
  const span = p.deadlineWeek - p.startWeek;
  const timeShare = span > 0 ? (s.week - p.startWeek) / span : 1;
  return p.progress / p.scope < timeShare;
}

/** Number of troubles a team has: one for any overdue or behind-schedule project, one for having no leader. */
export function troubles(s: SimState, team: Team): number {
  const projectTrouble = sortedIds(s.projects).some((id) => {
    const p = s.projects[id]!;
    return p.teamId === team.id && (isOverdue(s, p) || isBehind(s, p));
  });
  return (projectTrouble ? 1 : 0) + (team.leader === null ? 1 : 0);
}

export function leadsTeam(s: SimState, personId: string): Team | undefined {
  return sortedIds(s.teams)
    .map((id) => s.teams[id]!)
    .find((t) => t.leader?.kind === 'person' && t.leader.id === personId);
}

/** Changes a person's value, applying want-tag and trust scaling to motivation, and recording want service and history. */
export function changePerson(
  ctx: Ctx,
  person: Person,
  field: 'skill' | 'motivation' | 'stress' | 'trust',
  amount: number,
  cause: Cause,
  wantTags?: WantTags,
  historyNote?: string,
) {
  const target: ValueTarget = { kind: 'person', id: person.id };
  let delta = amount;
  if (field === 'motivation') {
    if (delta > 0 && wantTags?.serves?.includes(person.want)) delta *= TUNING.wantTagMultiplier;
    if (delta < 0 && wantTags?.against?.includes(person.want)) delta *= TUNING.wantTagMultiplier;
    if (delta > 0 && (cause.kind === 'action' || cause.kind === 'situation')) delta *= 0.5 + person.trust / 200;
  }
  const before = person[field];
  person[field] = clamp100(before + delta);
  record(ctx, cause, target, field, before, person[field]);

  if (wantTags?.serves?.includes(person.want)) {
    const was = person.wantServedWeek;
    person.wantServedWeek = ctx.s.week;
    record(ctx, cause, target, 'wantServedWeek', was, person.wantServedWeek);
    // Serving a restless person's want settles them (SIM-EFFECT-025).
    if (person.restlessSince !== null && (cause.kind === 'action' || cause.kind === 'situation')) {
      record(ctx, cause, target, 'restlessSince', person.restlessSince, null);
      person.restlessSince = null;
      person.settledWeek = ctx.s.week;
    }
  }
  if (historyNote !== undefined) {
    const entry: HistoryEntry = { week: ctx.s.week, cause, note: historyNote };
    person.history.push(entry);
    record(ctx, cause, target, 'history', undefined, entry);
  }
}

/** Changes a team's skill, motivation or stress: on each active member if detailed, on the summary if aggregate. */
export function changeTeam(ctx: Ctx, team: Team, field: 'skill' | 'motivation' | 'stress', amount: number, cause: Cause, wantTags?: WantTags) {
  if (team.form === 'aggregate' && team.aggregate) {
    const before = team.aggregate[field];
    team.aggregate[field] = clamp100(before + amount);
    record(ctx, cause, { kind: 'team', id: team.id }, field, before, team.aggregate[field]);
    return;
  }
  for (const p of members(ctx.s, team.id)) changePerson(ctx, p, field, amount, cause, wantTags);
}

/** Marks a person departed, leaving any team they lead leaderless. */
export function depart(ctx: Ctx, person: Person, reason: 'quit' | 'fired' | 'transferred', cause: Cause) {
  const target: ValueTarget = { kind: 'person', id: person.id };
  const led = leadsTeam(ctx.s, person.id);
  record(ctx, cause, target, 'status', person.status, 'departed');
  person.status = 'departed';
  person.departure = { week: ctx.s.week, reason };
  if (led) {
    record(ctx, cause, { kind: 'team', id: led.id }, 'leader', led.leader, null);
    led.leader = null;
  }
}
