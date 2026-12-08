import { SOURCE_WORDS, stressSources } from './stress';
import { behindScheduleProjects, overdueProjects, percentDone, type SimState } from '../../sim';
import { band, isEngineer, nameOf, pick, random, teamEngineers, teamProjects } from './core';
import { LINE_TUNING } from './tuning';
import type { Goal, GoalKind, LineState } from './types';

/** The stress bands' words, as the UI shows them (UI-BAND-001), so a goal says the team's stress as its panel does. */
export const STRESS_WORDS = ['calm', 'steady', 'busy', 'strained', 'overwhelmed'] as const;

const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The first week of the review period a week falls in. */
export const periodOf = (week: number) => Math.floor(week / LINE_TUNING.reviewEveryWeeks) * LINE_TUNING.reviewEveryWeeks;

/** Sets the goals for the review period the week falls in, once per period. Mutates `s`. */
// @spec LINE-GOAL-001
export function setGoals(s: LineState, sim: SimState) {
  const start = periodOf(sim.week);
  if (s.goalsPeriod === start) return;
  const end = start + LINE_TUNING.reviewEveryWeeks;
  const goal = (g: Omit<Goal, 'id' | 'periodStart'>): Goal => {
    s.counters.goal += 1;
    return { id: `g${s.counters.goal}`, periodStart: start, ...g };
  };

  const projects = teamProjects(s, sim);
  const engineers = teamEngineers(s, sim);
  const atRisk = projects.filter((id) => {
    const p = sim.projects[id]!;
    return p.risk >= LINE_TUNING.atRiskProjectRisk && p.deadlineWeek >= sim.week && p.deadlineWeek < end;
  });

  const candidates: Omit<Goal, 'id' | 'periodStart'>[] = [{ kind: 'keepEveryone' }];
  if (engineers.length) {
    const id = pick(s, engineers);
    candidates.push({ kind: 'growSomeone', personId: id, startValue: sim.people[id]!.skill, target: LINE_TUNING.goals.growSkill });
  }
  if (projects.length) candidates.push({ kind: 'onSchedule' });
  const stress = average(engineers.map((id) => sim.people[id]!.stress));
  if (stress > LINE_TUNING.goals.teamStress) candidates.push({ kind: 'lowerStress', startValue: stress, target: stressLine(stress) });

  // Shuffle with the level's generator, then put a project in danger first: it is the period's most pressing goal.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  if (atRisk.length) {
    const projectId = pick(s, atRisk);
    // The deadline as it stands now: moving it later does not meet the goal.
    candidates.unshift({ kind: 'shipOnTime', projectId, startValue: sim.projects[projectId]!.deadlineWeek });
  }
  const count = random(s) < 0.5 ? 2 : 3;
  s.goals = candidates.slice(0, count).map(goal);
  s.goalsPeriod = start;
  // @spec LINE-STRESS-001
  s.periodStress = {};
}

export interface GoalStatus {
  text: string;
  progress: string;
  achieved: boolean;
  /** A goal about an engineer who has left no longer counts. */
  dropped: boolean;
}

type StatusOf = (goal: Goal, level: LineState, sim: SimState) => GoalStatus;

function shipOnTime(goal: Goal, level: LineState, sim: SimState): GoalStatus {
  const p = sim.projects[goal.projectId!];
  const name = p?.name ?? goal.projectId!;
  const done = level.completions[goal.projectId!];
  const deadline = goal.startValue ?? p?.deadlineWeek ?? 0;
  const achieved = p !== undefined && done !== undefined && done <= deadline;
  let progress = 'Gone';
  if (achieved) progress = 'Shipped on time';
  else if (p) progress = `${percentDone(p)}% done, due week ${deadline + 1}`;
  return { text: `Ship ${name} by its deadline`, progress, achieved, dropped: false };
}

function onSchedule(_goal: Goal, level: LineState, sim: SimState): GoalStatus {
  const active = teamProjects(level, sim);
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  const fine = active.filter((id) => !troubled.has(id)).length;
  // @spec LINE-GOAL-004
  // With nothing running, the goal holds only if the team was not idle for most of the quarter.
  const achieved = active.length ? fine === active.length : level.idleWeeks <= LINE_TUNING.idleQuarterWeeks;
  return { text: 'Keep every project on schedule', progress: active.length ? `${fine} of ${active.length} on schedule` : 'No projects running', achieved, dropped: false };
}

function keepEveryone(goal: Goal, level: LineState, sim: SimState): GoalStatus {
  const quits = Object.values(sim.people).filter((p) => p.teamId === level.teamId && p.departure?.reason === 'quit' && p.departure.week >= goal.periodStart);
  const progress = quits.length ? `${quits.map((p) => p.name).join(', ')} quit` : 'Nobody has quit';
  return { text: 'Keep everyone on the team', progress, achieved: quits.length === 0, dropped: false };
}

/** Skill shows only as a band, so growth is told in words rather than points. */
function growthWords(gained: number, target: number): string {
  if (gained >= target) return 'There';
  if (gained >= target / 2) return 'Halfway there';
  return gained > 0 ? 'Started' : 'Not yet';
}

function growSomeone(goal: Goal, level: LineState, sim: SimState): GoalStatus {
  const id = goal.personId!;
  const name = nameOf(sim, id);
  if (!isEngineer(level, sim, id)) return { text: `Help ${name} grow`, progress: `${name} left, so this goal no longer counts`, achieved: false, dropped: true };
  const gained = sim.people[id]!.skill - goal.startValue!;
  return { text: `Help ${name} grow`, progress: growthWords(gained, goal.target!), achieved: gained >= goal.target!, dropped: false };
}

/** What most of the period's stress came from, as the rest of a sentence. */
function mostly(level: LineState): string {
  const [top] = stressSources(level);
  return top ? `. Most of it this quarter: ${SOURCE_WORDS[top]}` : '';
}

/** The review's on-target line for team stress: at or below it the measure is on target. */
const reviewStressLine = () => LINE_TUNING.review.stress.target + LINE_TUNING.review.stress.tolerance;

/** The stress goal's line: the review's own, or, for a team strained or worse, the bottom of the band it is in. */
// @spec LINE-GOAL-006
function stressLine(stress: number): number {
  const strained = STRESS_WORDS.indexOf('strained');
  return band(stress) >= strained ? LINE_TUNING.bandEdges[band(stress) - 1]! : reviewStressLine();
}

/** Stress shows only as a band, so the goal says the team's stress in the band's word, and the band it needs. */
// @spec LINE-GOAL-005
function lowerStress(goal: Goal, level: LineState, sim: SimState): GoalStatus {
  const stress = average(teamEngineers(level, sim).map((id) => sim.people[id]!.stress));
  // Below the line, so the team is in the band the goal names when it is met.
  // The review's line counts at or below it, as the review does; a band's edge counts below it, in the band beneath.
  const onReviewLine = goal.target === reviewStressLine();
  const achieved = onReviewLine ? stress <= goal.target! : stress < goal.target!;
  const now = STRESS_WORDS[band(stress)]!;
  const needs = onReviewLine ? 'steady, or the calm end of busy' : STRESS_WORDS[band(goal.target!) - 1]!;
  return { text: 'Bring the team’s stress down', progress: achieved ? `Done: the team is ${now}` : `Not yet: the team is ${now}, and this needs it ${needs}${mostly(level)}`, achieved, dropped: false };
}

const STATUS_OF: Record<GoalKind, StatusOf> = { shipOnTime, onSchedule, keepEveryone, growSomeone, lowerStress };

/** What a goal asks for, how it is going, and whether it is met as of now. */
// @spec LINE-GOAL-002
export function goalStatus(goal: Goal, level: LineState, sim: SimState): GoalStatus {
  return STATUS_OF[goal.kind](goal, level, sim);
}
