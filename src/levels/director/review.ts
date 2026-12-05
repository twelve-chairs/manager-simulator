import { goalsAhead } from '../org/goals-ahead';
import { LINE_TUNING, quitsIn, type Quit } from '../line-manager';
import type { AttritionDriver, SimState } from '../../sim';
import type { Assessment, Measure } from '../../review';
import { goalStatus, regrettedTarget } from './goals';
import { namedLeavers, settlePromises } from './asks';
import { DIRECTOR_TUNING as T } from './tuning';
import { headsLostSince, knownRatings, lossTrend, regrettedSince, rememberRisk } from '../org';
import type { DirectorState } from './types';

const WEEKS = T.weeksPerQuarter;
const PERIOD = T.reviewEveryQuarters * WEEKS;

/** Level parameters the turn loop reads. */
// @spec DIR-END-001
export const DIRECTOR_LEVEL = { id: 'director', weeksPerStep: WEEKS, situationLimit: 3, reviewEveryWeeks: PERIOD } as const;

/** Quarters played since the level began. */
export const quartersPlayed = (level: DirectorState, sim: SimState) => (sim.week - level.startWeek) / WEEKS;

/** Whether a review is due now: every two quarters, counted from the level's start. */
// @spec DIR-END-002
export function reviewDue(level: DirectorState, sim: SimState): boolean {
  const weeks = sim.week - level.startWeek;
  return weeks > 0 && weeks % PERIOD === 0;
}

/** Whether the quarter beginning now is the last of a review period. */
export function periodEndsThisQuarter(level: DirectorState, sim: SimState): boolean {
  return (sim.week - level.startWeek + WEEKS) % PERIOD === 0;
}

/** Tracks burnout after the simulation advances a quarter. */
// @spec DIR-END-006, DIR-BET-003
export function afterAdvanceDirector(level: DirectorState, sim: SimState): { level: DirectorState; burnedOut: boolean } {
  const s = structuredClone(level);
  s.burnoutQuarters = sim.player.stress >= LINE_TUNING.burnoutThreshold ? s.burnoutQuarters + 1 : 0;
  // Projects completed this quarter, by when, so on-time work and bets landed by their deadline count.
  for (const p of Object.values(sim.projects)) if (p.status === 'completed' && s.groupIds.includes(p.teamId) && s.completions[p.id] === undefined) s.completions[p.id] = sim.week - WEEKS;
  // Only attrition changes rating counts while the simulation advances, so a fall at meets or above is regretted.
  const regretted = regrettedSince(s.knownRatings, s.groupIds, sim);
  if (regretted > 0) s.regretted.push({ week: sim.week - WEEKS, count: regretted });
  recordHeadsLost(s, sim);
  s.riskSeen = rememberRisk(s.riskSeen, s.groupIds, sim);
  remember(s, sim);
  // @spec DIR-HEAD-013
  // Here rather than as the quarter begins: a planning quarter follows a review, whose screen carries the recap.
  settlePromises(s, sim);
  // @spec DIR-RECAP-016
  s.goalsTold = s.goals.map((g) => goalStatus(g, s, sim)).map(({ text, progress }) => ({ text, progress }));
  // @spec DIR-RECAP-018
  s.goalsAhead = goalsAhead(s.goals.map((g) => goalStatus(g, s, sim)), s.startWeek, sim, DIRECTOR_LEVEL);
  return { level: s, burnedOut: s.burnoutQuarters >= T.burnoutQuarters };
}

/** Records each group's heads lost while the simulation advanced, from the counts the level last saw, and how many it would have kept. */
function recordHeadsLost(s: DirectorState, sim: SimState) {
  for (const x of headsLostSince(s.knownRatings, s.groupIds, sim)) s.headsLost.push({ week: sim.week - WEEKS, groupId: x.unitId, count: x.count, regretted: x.regretted, cause: x.cause });
}

/** The player's groups that lost heads while the simulation advanced the quarter just played: how many, and how many they would have kept. */
// @spec DIR-RECAP-004
export function headsLostLastQuarter(level: DirectorState, sim: SimState): { groupId: string; name: string; count: number; regretted: number; cause: AttritionDriver; named?: string[] }[] {
  const played = sim.week - WEEKS;
  return level.headsLost
    .filter((x) => x.week === played)
    .map((x) => {
      const named = namedLeavers(sim, x.groupId, played).slice(0, x.count);
      return { groupId: x.groupId, name: sim.teams[x.groupId]?.name ?? x.groupId, count: x.count, regretted: x.regretted, cause: x.cause, ...(named.length && { named }) };
    });
}

/** Each group that lost two or more heads over the last four quarters, with each quarter's losses and its risk's direction. */
// @spec DIR-RECAP-007
export function lossTrendLastQuarter(level: DirectorState, sim: SimState) {
  return lossTrend(level.headsLost.map((x) => ({ week: x.week, unitId: x.groupId, count: x.count })), level.groupIds, sim, sim.week - WEEKS, WEEKS, level.riskSeen ?? {});
}

/** The senior managers of the player's groups who quit in the quarter just played, with what led to it and their last memory. */
// @spec DIR-RECAP-003
export function quitLastQuarter(level: DirectorState, sim: SimState): Quit[] {
  return quitsIn(sim, sim.week - WEEKS, (p) => p.role === 'manager' && p.teamId !== null && level.groupIds.includes(p.teamId), (h) => h.filter((e) => e.note));
}

/** Records each group's rating counts as they are now, so later losses can be counted. */
export function remember(level: DirectorState, sim: SimState) {
  level.knownRatings = knownRatings(level.groupIds, sim);
}

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const inPeriod = (when: number, week: number) => when >= week - PERIOD && when < week;

export interface DirectorScorecard {
  strategic: { betsLanded: number | null; projectsOnTime: number };
  retention: { regretted: number };
  health: { motivation: number; stress: number };
  /** The executive's trust in the player. */
  confidence: number;
}

/** The measures the review reads, over the review period before the current week. */
// @spec DIR-END-003
export function directorScorecard(level: DirectorState, sim: SimState): DirectorScorecard {
  const week = sim.week;
  // Only bets whose results came in this period: one still running counts for nothing yet, and one finished by its
  // deadline counts for the period it finished in, though it lands as the next quarter ends (DIR-BET-003).
  const finished = (id: string) => (level.completions[id] ?? Infinity) <= (sim.projects[id]?.deadlineWeek ?? -1) ? level.completions[id]! : undefined;
  const done = level.bets.filter((b) => finished(b.projectId) !== undefined).map((b) => ({ week: finished(b.projectId)!, landed: true }));
  const resolved = [...level.betResults.map((r) => ({ week: (r.landed ? finished(r.projectId) : undefined) ?? r.week, landed: r.landed })), ...done].filter((r) => inPeriod(r.week, week));
  const landed = resolved.filter((r) => r.landed).length;
  // Work given more time at a review is done by its new date, not on time.
  const onTime = Object.entries(level.completions).filter(([id, when]) => inPeriod(when, week) && !level.moreTime?.includes(id) && when <= (sim.projects[id]?.deadlineWeek ?? -1)).length;
  const surveyed = Object.values(level.survey.groups);
  return {
    strategic: { betsLanded: resolved.length ? landed / resolved.length : null, projectsOnTime: onTime },
    retention: { regretted: level.regretted.filter((r) => inPeriod(r.week, week)).reduce((n, r) => n + r.count, 0) },
    health: { motivation: average(surveyed.map((g) => g.motivation)), stress: average(surveyed.map((g) => g.stress)) },
    confidence: sim.people[level.executiveId]?.trust ?? 0,
  };
}

/** The measures a review scores, whether promotion is possible yet, and whether this is the level's last review. */
// @spec DIR-END-003, DIR-END-004, DIR-END-005, DIR-GOAL-003
export function assessDirector(level: DirectorState, sim: SimState): Assessment {
  const card = directorScorecard(level, sim);
  const t = T.review_targets;
  const measure = (id: Exclude<keyof typeof t, 'goal'>, value: number, better: Measure['better']): Measure => ({ id, value, ...t[id], better });
  const quarter = quartersPlayed(level, sim);
  return {
    measures: [
      ...(card.strategic.betsLanded !== null ? [measure('betsLanded', card.strategic.betsLanded, 'higher')] : []),
      measure('projectsOnTime', card.strategic.projectsOnTime, 'higher'),
      { ...measure('regrettedAttrition', card.retention.regretted, 'lower'), target: regrettedTarget(level) },
      measure('motivation', card.health.motivation, 'higher'),
      measure('stress', card.health.stress, 'lower'),
      measure('executiveConfidence', card.confidence, 'higher'),
      ...level.goals.map((g): Measure => ({ id: `goal:${g.id}`, value: goalStatus(g, level, sim).achieved ? 1 : 0, ...t.goal, better: 'higher' })),
    ],
    promotionPossible: quarter >= T.promotionFromQuarter,
    lastReview: quarter >= T.lastReviewQuarter,
    // @spec DIR-END-004
    reviewsUntilPromotion: Math.max(0, Math.ceil((T.promotionFromQuarter - quarter) / T.reviewEveryQuarters)),
    reviewsLeft: Math.max(0, Math.ceil((T.lastReviewQuarter - quarter) / T.reviewEveryQuarters)),
  };
}
