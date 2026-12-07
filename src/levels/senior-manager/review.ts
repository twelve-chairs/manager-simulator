import { goalsAhead } from '../org/goals-ahead';
import { LINE_TUNING, band, quitsIn, type Quit } from '../line-manager';
import { attritionDriver, behindScheduleProjects, compareCodeUnits, overdueProjects, type AttritionDriver, type ChangeLogEntry, type SimState } from '../../sim';
import { scheduleNews, type SeniorRecap } from './recap';
import type { Assessment, Measure } from '../../review';
import { managerOf } from './core';
import { goalStatus } from './goals';
import { SENIOR_TUNING } from './tuning';
import type { RatingCounts, SeniorState } from './types';

const T = SENIOR_TUNING;
const WEEKS = T.weeksPerMonth;
const PERIOD = T.reviewEveryMonths * WEEKS;

/** Level parameters the turn loop reads. */
// @spec SENIOR-END-001
export const SENIOR_LEVEL = { id: 'senior-manager', weeksPerStep: WEEKS, situationLimit: 2, reviewEveryWeeks: PERIOD } as const;

/** Months since the level began. */
export const monthOf = (level: SeniorState, sim: SimState) => (sim.week - level.startWeek) / WEEKS;

/** Whether a review is due now: every six months, counted from the level's start. */
// @spec SENIOR-END-002
export function reviewDue(level: SeniorState, sim: SimState): boolean {
  const weeks = sim.week - level.startWeek;
  return weeks > 0 && weeks % PERIOD === 0;
}

/** Whether the month beginning now is the one before a review period's last, when calibration comes. */
export function calibrationNextMonth(level: SeniorState, sim: SimState): boolean {
  return (sim.week - level.startWeek + 2 * WEEKS) % PERIOD === 0;
}

/** Whether the month beginning now is the last of a review period. */
export function periodEndsThisMonth(level: SeniorState, sim: SimState): boolean {
  return (sim.week - level.startWeek + WEEKS) % PERIOD === 0;
}

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const REGRETTED: (keyof RatingCounts)[] = ['meets', 'exceeds', 'outstanding'];

/** The managers leading the group's teams now. */
const managersOf = (level: SeniorState, sim: SimState) => level.teamIds.flatMap((t) => managerOf(sim, t) ?? []);

/** Each manager's skill and each team's health bands, as a review period starts. */
export function periodSnapshot(level: SeniorState, sim: SimState): SeniorState['periodStart'] {
  return {
    week: sim.week,
    skills: Object.fromEntries(managersOf(level, sim).map((m) => [m, sim.people[m]!.skill])),
    health: Object.fromEntries(level.teamIds.map((t) => [t, { motivation: band(sim.teams[t]!.aggregate!.motivation), stress: band(sim.teams[t]!.aggregate!.stress) }])),
  };
}

/** Records each team's headcount and rating counts as they are now, so later losses can be noticed and counted. */
export function remember(level: SeniorState, sim: SimState) {
  for (const t of level.teamIds) {
    const a = sim.teams[t]!.aggregate!;
    level.knownHeadcount[t] = a.headcount;
    level.knownRatings[t] = { ...a.ratings };
  }
}

/** The managers of the player's teams who quit in the month just played, with what led to it and their last memory. */
// @spec SENIOR-RECAP-003
export function quitLastMonth(level: SeniorState, sim: SimState): Quit[] {
  return quitsIn(sim, sim.week - WEEKS, (p) => p.role === 'manager' && p.teamId !== null && level.teamIds.includes(p.teamId), (h) => h.filter((e) => e.note));
}

/** The player's teams that lost heads while the simulation advanced the month just played: how many, and how many they would have kept. */
// @spec SENIOR-RECAP-004
export function headsLostLastMonth(level: SeniorState, sim: SimState): { teamId: string; name: string; count: number; regretted: number; cause: AttritionDriver }[] {
  const played = sim.week - WEEKS;
  return level.headsLost
    .filter((x) => x.week === played)
    .map((x) => ({ teamId: x.teamId, name: sim.teams[x.teamId]?.name ?? x.teamId, count: x.count, regretted: x.regretted, cause: x.cause }));
}

/** The player's teams' projects completed in the month just played, with their team and how many weeks after their deadlines. */
// @spec SENIOR-RECAP-002
// @spec SENIOR-RECAP-008
export function shippedLastMonth(level: SeniorState, sim: SimState): { projectId: string; name: string; team: string; weeksLate: number; byRule: boolean }[] {
  const played = sim.week - WEEKS;
  return Object.entries(level.completions)
    .filter(([id, when]) => when === played && sim.projects[id])
    .map(([id, when]) => {
      const p = sim.projects[id]!;
      return { projectId: id, name: p.name, team: sim.teams[p.teamId]?.name ?? p.teamId, weeksLate: Math.max(0, when - p.deadlineWeek), byRule: level.byRule?.includes(id) ?? false };
    })
    .sort((a, b) => compareCodeUnits(a.projectId, b.projectId));
}

/**
 * Records a team's heads lost this month and returns how many of them were regretted.
 * Only attrition changes rating counts while the simulation advances, so a fall in the counts at meets or above is regretted.
 */
function recordHeadsLost(s: SeniorState, sim: SimState, t: string, played: number): number {
  const was = s.knownRatings[t];
  const a = sim.teams[t]?.aggregate;
  const now = a?.ratings;
  let kept = 0;
  if (was && now) for (const r of REGRETTED) kept += Math.max(0, was[r] - now[r]);
  const lost = (s.knownHeadcount[t] ?? 0) - (a?.headcount ?? 0);
  if (a && lost > 0 && s.knownHeadcount[t] !== undefined) s.headsLost.push({ week: played, teamId: t, count: lost, regretted: Math.min(kept, lost), cause: attritionDriver(a.motivation, a.stress) });
  return kept;
}

/** Opens a backfill for each head a team lost, and remembers its headcount and ratings as they are now. */
function noticeTeam(s: SeniorState, sim: SimState, t: string) {
  const a = sim.teams[t]?.aggregate;
  if (!a) return;
  for (let lost = (s.knownHeadcount[t] ?? a.headcount) - a.headcount; lost > 0; lost--) s.backfills.push({ teamId: t, since: sim.week, months: 0 });
  s.knownHeadcount[t] = a.headcount;
  s.knownRatings[t] = { ...a.ratings };
}

/** Records completions and heads lost to attrition, and tracks burnout, after the simulation advances a month. */
// @spec SENIOR-END-006
export function afterAdvanceSenior(level: SeniorState, sim: SimState, _log: ChangeLogEntry[] = [], recap?: unknown): { level: SeniorState; burnedOut: boolean; recap?: unknown } {
  const s = structuredClone(level);
  const played = sim.week - WEEKS;
  for (const p of Object.values(sim.projects)) {
    if (s.teamIds.includes(p.teamId) && p.status === 'completed' && !Object.hasOwn(s.completions, p.id)) s.completions[p.id] = played;
  }
  let regretted = 0;
  for (const t of s.teamIds) regretted += recordHeadsLost(s, sim, t, played);
  if (regretted > 0) s.regretted.push({ week: played, count: regretted });
  // Heads lost to attrition are noticed now, before any of the month's choices remembers the teams as they are.
  for (const t of s.teamIds) noticeTeam(s, sim, t);
  // @spec SENIOR-RECAP-010
  s.goalsTold = s.goals.map((g) => goalStatus(g, s, sim)).map(({ text, progress }) => ({ text, progress }));
  // @spec SENIOR-RECAP-012
  s.goalsAhead = goalsAhead(s.goals.map((g) => goalStatus(g, s, sim)), s.startWeek, sim, SENIOR_LEVEL);
  s.burnoutMonths = sim.player.stress >= LINE_TUNING.burnoutThreshold ? s.burnoutMonths + 1 : 0;
  const burnedOut = s.burnoutMonths >= LINE_TUNING.burnoutWeeks;
  // @spec SENIOR-RECAP-001
  // What slipped is told once the month has played, so a project that slid during it is in this month's recap.
  const told = recap as SeniorRecap | undefined;
  const before = s.schedulesBefore;
  if (!told?.changes || !before) return { level: s, burnedOut };
  delete s.schedulesBefore;
  return { level: s, burnedOut, recap: { ...told, changes: { ...told.changes, ...scheduleNews(s, sim, before) } } };
}

const inPeriod = (when: number, week: number) => when >= week - PERIOD && when < week;

/** The highest management skill there is: a manager there has no room left to grow. */
const SKILL_CEILING = 100;

/**
 * How much the managers grew over the period: each manager who led a team at its start and still does, by how much
 * their skill rose, with the part of the review's target the ceiling left them no room for counted as grown, so growing
 * a manager to the top is not later marked down; averaged, and 0 when no manager led a team throughout.
 */
function managerGrowth(level: SeniorState, sim: SimState): number {
  const target = T.review.managerGrowth.target;
  const grown = managersOf(level, sim).flatMap((m) => {
    const start = level.periodStart.skills[m];
    if (start === undefined) return [];
    return [sim.people[m]!.skill - start + Math.max(0, target - (SKILL_CEILING - start))];
  });
  return average(grown);
}

export interface SeniorScorecard {
  delivery: { completedOnTime: number; onScheduleShare: number | null };
  retention: { regretted: number };
  health: { motivation: number; stress: number };
  growth: { skillChange: number; healthHeld: number };
  /** How closely the period's ratings matched what each team delivered, from 0 to 1; null when there was no calibration. */
  calibration: number | null;
}

/** The measures the review reads, over the review period before the current week. */
// @spec SENIOR-END-003
export function seniorScorecard(level: SeniorState, sim: SimState): SeniorScorecard {
  const week = sim.week;
  const completedOnTime = Object.entries(level.completions).filter(([id, when]) => inPeriod(when, week) && when <= (sim.projects[id]?.deadlineWeek ?? -1)).length;
  const active = Object.values(sim.projects).filter((p) => level.teamIds.includes(p.teamId) && p.status === 'active');
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  const teams = level.teamIds.map((t) => sim.teams[t]!.aggregate!);
  const held = level.teamIds.filter((t) => {
    const start = level.periodStart.health[t];
    const a = sim.teams[t]!.aggregate!;
    return !start || (band(a.motivation) >= start.motivation && band(a.stress) <= start.stress);
  }).length;
  return {
    delivery: { completedOnTime, onScheduleShare: active.length ? active.filter((p) => !troubled.has(p.id)).length / active.length : null },
    retention: { regretted: level.regretted.filter((r) => inPeriod(r.week, week)).reduce((n, r) => n + r.count, 0) },
    health: { motivation: average(teams.map((a) => a.motivation)), stress: average(teams.map((a) => a.stress)) },
    growth: {
      skillChange: managerGrowth(level, sim),
      healthHeld: level.teamIds.length ? held / level.teamIds.length : 1,
    },
    calibration: (() => {
      const last = level.calibrations.findLast((c) => inPeriod(c.week, week));
      return last ? Math.max(0, 1 - last.gap) : null;
    })(),
  };
}

/** The measures a review scores, whether promotion is possible yet, and whether this is the level's last review. */
// @spec SENIOR-END-003, SENIOR-END-004, SENIOR-END-005
export function assessSenior(level: SeniorState, sim: SimState): Assessment {
  const card = seniorScorecard(level, sim);
  const t = T.review;
  const measure = (id: Exclude<keyof typeof t, 'goal'>, value: number, better: Measure['better']): Measure => ({ id, value, ...t[id], better });
  const month = monthOf(level, sim);
  return {
    measures: [
      measure('completedOnTime', card.delivery.completedOnTime, 'higher'),
      ...(card.delivery.onScheduleShare !== null ? [measure('onScheduleShare', card.delivery.onScheduleShare, 'higher')] : []),
      measure('regrettedAttrition', card.retention.regretted, 'lower'),
      measure('motivation', card.health.motivation, 'higher'),
      measure('stress', card.health.stress, 'lower'),
      measure('managerGrowth', card.growth.skillChange, 'higher'),
      measure('healthHeld', card.growth.healthHeld, 'higher'),
      ...(card.calibration !== null ? [measure('calibrationQuality', card.calibration, 'higher')] : []),
      // @spec SENIOR-GOAL-003
      ...level.goals.map((g): Measure => ({ id: `goal:${g.id}`, value: goalStatus(g, level, sim).achieved ? 1 : 0, ...t.goal, better: 'higher' })),
    ],
    promotionPossible: month >= T.promotionFromMonth,
    lastReview: month >= T.lastReviewMonth,
    // @spec SENIOR-END-004
    reviewsUntilPromotion: Math.max(0, Math.ceil((T.promotionFromMonth - month) / T.reviewEveryMonths)),
    reviewsLeft: Math.max(0, Math.ceil((T.lastReviewMonth - month) / T.reviewEveryMonths)),
  };
}
