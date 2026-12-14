import type { ChangeLogEntry, Effect, SimState } from '../../sim';
import { WANT_WORDS, band, playerEffect, personEffect, projectEffect, random, randomInt, rule, subjectValid, teamEngineers, teamProjects, weeksWithout, workServes } from './core';
import { ACCEPT_INTAKE, DELEGATE, HABIT_CAUSE, INTERVIEW, LINE_TUNING, ON_CALL, PAY_DOWN, ROLL_BACK, WORK_KINDS } from './tuning';
import { countStress } from './stress';
import type { LevelProgressCause, LineState, MomentChoice, OwnAnswer, StressCause, WorkItem, WorkKind } from './types';

const EXPIRED_RULE = 'line-manager.work-expired';
const FELL_SHORT_RULE = 'line-manager.work-fell-short';
export const EXPIRED = rule(EXPIRED_RULE);
export const FELL_SHORT = rule(FELL_SHORT_RULE);

/** The level's causes of a change to a project's progress, by what the simulation recorded as the cause. */
function progressCause(cause: ChangeLogEntry['cause']): LevelProgressCause | null {
  if (cause.kind === 'action') {
    if (cause.actionId === PAY_DOWN) return 'payDown';
    return cause.actionId === ROLL_BACK ? 'rollBack' : null;
  }
  if (cause.kind === 'rule') return cause.ruleId === EXPIRED_RULE || cause.ruleId === FELL_SHORT_RULE ? 'approvals' : null;
  return null;
}

/** The level's causes of an engineer's stress, by the action that caused it. */
const STRESS_CAUSES: Record<string, StressCause> = {
  [HABIT_CAUSE.approvals]: 'approvals',
  [HABIT_CAUSE.nightPages]: 'nightPages',
  [HABIT_CAUSE.growth]: 'coaching',
  [DELEGATE]: 'work',
  [ACCEPT_INTAKE]: 'newWork',
  [ROLL_BACK]: 'rollBack',
  // A night page answered as a moment is a night page as much as the rota's, and an interview is work asked of them.
  [ON_CALL]: 'nightPages',
  [INTERVIEW]: 'interviewing',
};

/**
 * Adds what the level's own choices and work did to each project's progress, and to each engineer's stress, to the
 * week's count, for the recap.
 */
// @spec LINE-RECAP-002, LINE-RECAP-005
export function tallyProgress(s: LineState, log: ChangeLogEntry[], weekEnd = false): void {
  for (const e of log) {
    // @spec LINE-RECAP-002
    // A situation's choice raised it: said in the week's recap, though it is not one of the level's own sources.
    if (e.target.kind === 'person' && e.field === 'stress' && e.cause.kind === 'situation') {
      const rise = Number(e.after) - Number(e.before);
      if (rise > 0) {
        const counts = (s.weekStart.stress[e.target.id] ??= {});
        counts.answered = (counts.answered ?? 0) + rise;
      }
      continue;
    }
    if (e.target.kind === 'person' && e.field === 'stress' && e.cause.kind === 'action') {
      // At a week's end nobody is handed anything: the hand-offs there are routine work the team took on by itself.
      const cause = weekEnd && e.cause.actionId === DELEGATE ? 'routine' : STRESS_CAUSES[e.cause.actionId];
      const rise = Number(e.after) - Number(e.before);
      if (cause && rise > 0) {
        const counts = (s.weekStart.stress[e.target.id] ??= {});
        counts[cause] = (counts[cause] ?? 0) + rise;
        countStress(s, cause, rise);
      }
      continue;
    }
    if (e.target.kind !== 'project' || e.field !== 'progress') continue;
    const cause = progressCause(e.cause);
    if (!cause) continue;
    const counts = (s.weekStart.causes[e.target.id] ??= {});
    counts[cause] = (counts[cause] ?? 0) + (Number(e.after) - Number(e.before));
  }
}

/** What each kind of work is called in moments and the recap. */
export const WORK_LABELS: Record<WorkKind, string> = {
  approval: 'release approval',
  expense: 'expense approval',
  designReview: 'design review',
  customerRequest: 'customer request',
  onCall: 'night page',
  workIntake: 'work intake',
};

/** How many items arrive at an expected rate: the whole part always, plus one more with the fractional part's chance. */
const count = (s: LineState, rate: number) => Math.floor(rate) + (random(s) < rate - Math.floor(rate) ? 1 : 0);

function addItem(level: LineState, sim: SimState, kind: WorkKind, subject: WorkItem['subject']) {
  level.counters.item += 1;
  const [low, high] = LINE_TUNING.difficultyRange;
  level.items.push({
    id: `w${level.counters.item}`,
    kind,
    subject,
    size: WORK_KINDS[kind].size,
    difficulty: randomInt(level, low, high),
    arrivedWeek: sim.week,
    lastWeek: sim.week + WORK_KINDS[kind].expiryWeeks,
    ...(kind === 'workIntake' && { offer: offerFor(level, sim, level.counters.item) }),
  });
}

/** An offer's kind, in turn by its number: a launch, a handover, or a rewrite for whoever has wanted growth or autonomy longest. */
// @spec LINE-INBOX-015
function offerFor(level: LineState, sim: SimState, n: number): NonNullable<WorkItem['offer']> {
  if (n % 3 === 1) return { kind: 'launch' };
  if (n % 3 === 2) return { kind: 'handover' };
  const wanting = teamEngineers(level, sim)
    .filter((id) => sim.people[id]!.want === 'growth' || sim.people[id]!.want === 'autonomy')
    .sort((a, b) => sim.people[a]!.wantServedWeek - sim.people[b]!.wantServedWeek || (a < b ? -1 : 1));
  return wanting[0] ? { kind: 'rewrite', engineerId: wanting[0] } : { kind: 'launch' };
}

/** Whether anyone on the team is strained or more stressed, so new work is a real ask rather than routine. */
export const teamStretched = (s: LineState, sim: SimState) =>
  band(sim.player.stress) >= LINE_TUNING.strainedBand || teamEngineers(s, sim).some((id) => band(sim.people[id]!.stress) >= LINE_TUNING.strainedBand);

/** Whether work intake was declined or let expire recently enough that no more is offered or assigned yet. */
export const intakeWaiting = (s: LineState, week: number) => s.intakeDeclinedWeek !== null && week - s.intakeDeclinedWeek <= LINE_TUNING.intakeWaitWeeks;

/** Drops items whose subject is gone, then adds the week's arrivals. Mutates `s`. */
// @spec LINE-INBOX-001, LINE-INBOX-002, LINE-INBOX-003, LINE-INBOX-010
export function arriveWork(s: LineState, sim: SimState) {
  s.items = s.items.filter((d) => subjectValid(s, sim, d));
  const projects = teamProjects(s, sim);
  // New work is the player's call only while someone is strained; with room, the player's manager assigns it at the
  // week's end (LINE-INBOX-014). After a no, the next offer waits, so declining is not met with the same scene every week.
  if (projects.length < 2 && teamStretched(s, sim) && !intakeWaiting(s, sim.week) && !s.items.some((d) => d.kind === 'workIntake')) {
    addItem(s, sim, 'workIntake', { kind: 'team', id: s.teamId });
  }

  const rate = LINE_TUNING.arrivals;
  for (const id of projects) {
    const p = sim.projects[id]!;
    const subject = { kind: 'project' as const, id };
    const arrive = (kind: WorkKind, r: number) => {
      for (let i = count(s, r); i > 0; i--) addItem(s, sim, kind, subject);
    };
    arrive('approval', rate.approval);
    arrive('designReview', rate.designReview);
    arrive('customerRequest', rate.customerRequest);
    arrive('onCall', rate.onCallBase + (rate.onCallFromTrouble * (p.risk + p.techDebt)) / 200);
  }
  for (const id of teamEngineers(s, sim)) {
    if (random(s) < rate.expense) addItem(s, sim, 'expense', { kind: 'person', id });
  }
}

/** The consequence of an item left to expire, at full strength or scaled down for help that fell short. */
// @spec LINE-INBOX-009
export function consequence(item: WorkItem, scale: number, cause = EXPIRED): Effect[] {
  const x = LINE_TUNING.expiry;
  const n = (amount: number) => Math.round(amount * scale);
  const id = item.subject.id;
  switch (item.kind) {
    case 'approval':
      return [projectEffect(id, 'progress', n(x.approvalProgress), cause)];
    case 'designReview':
      return [projectEffect(id, 'techDebt', n(x.designReviewTechDebt), cause)];
    case 'customerRequest':
      return [playerEffect('reputation', n(x.customerRequestReputation), cause)];
    case 'onCall':
      return [playerEffect('reputation', n(x.onCallReputation), cause), projectEffect(id, 'risk', n(x.onCallRisk), cause)];
    case 'expense':
      return [personEffect(id, 'motivation', n(x.expenseMotivation), cause)];
    case 'workIntake':
      return [playerEffect('reputation', n(x.workIntakeReputation), cause)];
  }
}

/** The least stressed of the given engineers, ties broken by id. */
function leastStressed(sim: SimState, ids: string[]): string | undefined {
  return [...ids].sort((a, b) => sim.people[a]!.stress - sim.people[b]!.stress || (a < b ? -1 : 1))[0];
}

/** The trade a kind of work allows, which who takes it does not settle: paying down debt, or a smaller change. */
// @spec LINE-WORK-008, LINE-WORK-010
function trade(level: LineState, sim: SimState, item: WorkItem): MomentChoice[] {
  if (item.kind === 'designReview' && item.subject.kind === 'project' && band(sim.projects[item.subject.id]?.techDebt ?? 0) >= LINE_TUNING.payDown.band) {
    return [{ id: 'payDown', label: 'Fix the debt it touches first' }];
  }
  if (item.kind === 'customerRequest') return [{ id: 'smaller', label: ownLabel(level, sim, 'smaller', 'Offer a smaller change') }];
  return [];
}

/** The number in a work item's id, which picks its phrasing and customer so a replay reads the same. */
export function itemNumber(item: WorkItem): number {
  let start = item.id.length;
  while (start > 0 && item.id[start - 1]! >= '0' && item.id[start - 1]! <= '9') start--;
  return Number(item.id.slice(start));
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/**
 * How many design reviews or customer requests, as this item is, an engineer took in the last `repeat.weeks` weeks, when
 * that is enough that one more wears on them; zero otherwise.
 */
// @spec LINE-WORK-018
export function repeatAsks(sim: SimState, id: string, item: WorkItem): number {
  const R = LINE_TUNING.repeat;
  if (item.kind !== 'designReview' && item.kind !== 'customerRequest') return 0;
  const note = `Took on a ${WORK_LABELS[item.kind]}`;
  const n = (sim.people[id]?.history ?? []).filter((h) => h.note === note && sim.week - h.week < R.weeks).length;
  return n >= R.count ? n : 0;
}

/** How many times the player gave this answer in the last `repeat.weeks` weeks. */
export function ownAnswersLately(level: LineState, sim: SimState, answer: OwnAnswer): number {
  return (level.ownAnswers?.[answer] ?? []).filter((w) => sim.week - w < LINE_TUNING.repeat.weeks).length;
}

/** How many times the player gave this answer lately, when that is enough that one more counts as leaning on it; zero otherwise. */
// @spec LINE-WORK-025, LINE-WORK-028
export function ownRepeats(level: LineState, sim: SimState, answer: OwnAnswer): number {
  const n = ownAnswersLately(level, sim, answer);
  return n >= LINE_TUNING.repeat.count ? n : 0;
}

/** A choice's label with how often the player gave that answer lately, once it counts as leaning on it. */
export function ownLabel(level: LineState, sim: SimState, answer: OwnAnswer, label: string): string {
  const n = ownRepeats(level, sim, answer);
  if (!n) return label;
  const tail = answer === 'smaller' ? ', and customers have noticed' : '';
  return `${label}: your ${ORDINALS[n] ?? `${n + 1}th`} in ${LINE_TUNING.repeat.weeks} weeks${tail}`;
}

/** The player's answers a moment made now counts as leaned on. */
export function repeatedAnswers(level: LineState, sim: SimState, choices: readonly MomentChoice[]): OwnAnswer[] {
  return (['smaller', 'self'] as const).filter((a) => choices.some((c) => c.id === a) && ownRepeats(level, sim, a) > 0);
}

/** Weeks an engineer has waited for what this work would give them, when it would: work that wears on them gives nothing. */
// @spec LINE-WORK-021
function waitedFor(level: LineState, sim: SimState, id: string, item: WorkItem): number | undefined {
  return workServes(item.kind).includes(sim.people[id]!.want) && !repeatAsks(sim, id, item) ? weeksWithout(level, sim, id) : undefined;
}

/** Of those who could be given an item, the one below strained who has waited longest for what it would give them. */
// @spec LINE-HABIT-024
export function longestWaiting(level: LineState, sim: SimState, item: WorkItem, exclude: readonly (string | undefined)[]): string | undefined {
  return teamEngineers(level, sim)
    .filter((id) => !exclude.includes(id) && band(sim.people[id]!.stress) < 3 && waitedFor(level, sim, id, item) !== undefined)
    .sort((a, b) => waitedFor(level, sim, b, item)! - waitedFor(level, sim, a, item)! || (a < b ? -1 : 1))[0];
}

/** The label of a choice giving work to an engineer: with how often they were asked lately, when it wears on them, or how long they have waited for what it gives. */
function giveLabel(level: LineState, sim: SimState, id: string, item: WorkItem): string {
  const name = sim.people[id]!.name;
  const n = repeatAsks(sim, id, item);
  const waited = waitedFor(level, sim, id, item);
  if (!n) return waited ? `Give it to ${name}: ${WANT_WORDS[sim.people[id]!.want]}, after ${waited} weeks without` : `Give it to ${name}`;
  return `Give it to ${name}: their ${ORDINALS[n] ?? `${n + 1}th`} ${WORK_LABELS[item.kind]} in ${LINE_TUNING.repeat.weeks} weeks, and it wears on them more than it grows them`;
}

/** Whether everyone on the team whose skill reaches an item is strained, with at least one such engineer. */
export function onlyStrainedCanTake(level: LineState, sim: SimState, item: WorkItem): boolean {
  const able = teamEngineers(level, sim).filter((id) => band(sim.people[id]!.skill) >= band(item.difficulty));
  return able.length > 0 && able.every((id) => band(sim.people[id]!.stress) >= LINE_TUNING.strainedBand);
}

/** Taking a project's reviews or requests on yourself, offered when they reach the player only because the team is stretched. */
// @spec LINE-WORK-030
function takeOnChoice(level: LineState, sim: SimState, item: WorkItem): MomentChoice[] {
  if ((item.kind !== 'designReview' && item.kind !== 'customerRequest') || item.subject.kind !== 'project') return [];
  const project = sim.projects[item.subject.id];
  if (!project || !onlyStrainedCanTake(level, sim, item)) return [];
  return [{ id: 'takeOn', label: `Take ${project.name}'s ${WORK_LABELS[item.kind]}s yourself until someone has room` }];
}

/** The choices a work moment offers: do it, a safe pair of hands, a stretch, or push back; take or decline for work intake. */
// @spec LINE-WORK-002, LINE-WORK-021
export function workChoices(level: LineState, sim: SimState, item: WorkItem): MomentChoice[] {
  if (item.kind === 'workIntake') return [{ id: 'take', label: 'Take it on' }, { id: 'decline', label: 'Decline' }];
  const needed = band(item.difficulty);
  const requester = item.subject.kind === 'person' ? item.subject.id : undefined;
  const candidates = teamEngineers(level, sim).filter((id) => id !== requester);
  const safe = leastStressed(sim, candidates.filter((id) => band(sim.people[id]!.skill) >= needed));
  const stretch = leastStressed(sim, candidates.filter((id) => band(sim.people[id]!.skill) < needed));
  // Someone else who has waited longest for what this would give them, if they aren't strained: the lever their card names.
  const waiting = candidates
    .filter((id) => id !== safe && id !== stretch && band(sim.people[id]!.stress) < 3 && waitedFor(level, sim, id, item) !== undefined)
    .sort((a, b) => waitedFor(level, sim, b, item)! - waitedFor(level, sim, a, item)! || (a < b ? -1 : 1))[0];
  return [
    { id: 'self', label: ownLabel(level, sim, 'self', 'Do it yourself') },
    ...[safe, stretch, waiting].filter((id): id is string => id !== undefined).map((id) => ({ id: `give:${id}`, label: giveLabel(level, sim, id, item) })),
    ...takeOnChoice(level, sim, item),
    ...trade(level, sim, item),
    { id: 'pushBack', label: 'Push back' },
  ];
}
