import { NAMES, band } from '../line-manager';
import { STRESS_WORDS } from '../line-manager/goals';
import { RATINGS, addTeam, applyEffects, compareCodeUnits, behindScheduleProjects, percentDone, type ChangeLogEntry, type Effect, type SimState } from '../../sim';
import { generateManager, leadOf, monthNumber, nextId, randomInt, rule, unusedName } from './core';
import { restlessLeaders, stayAnswer, stayDraft } from '../org';
import { withCases } from './cases';
import { acceptRemaining, arguedLine, calibrationEntries, curveOf, overCurveLine, settleCurve, settledLine } from './calibration';
import { snapshotMonth } from './recap';
import { assessSenior, calibrationNextMonth, monthOf, periodEndsThisMonth, remember } from './review';
import { verdictOf } from '../../review';
import { SENIOR_TUNING } from './tuning';
import type { CalibrationEntry, SeniorMoment, SeniorMomentKind, SeniorState } from './types';

const T = SENIOR_TUNING;
type Result<X> = ({ ok: true } & X) | { ok: false; error: string };
/** A moment before it is placed in the month, with what making it records, applied only if the month keeps it. */
type Draft = Omit<SeniorMoment, 'id' | 'week' | 'day' | 'time' | 'status'> & { commit?: () => void };

/** The everyday kinds a month holds only a few of; the rest (decisions about people, calibration, escalations) always come. */
// @spec SENIOR-MOMENT-022
// A skip-level's problem is not among them: it comes because the player chose to listen, and taking the month's one slot
// would leave a player who listens monthly with no new work or approvals at all.
const EVERYDAY_KINDS: ReadonlySet<SeniorMomentKind> = new Set(['staffing', 'dispute', 'approval', 'newWork']);

const CHOICES: Record<Exclude<SeniorMomentKind, 'stay'>, { id: string; label: string }[]> = {
  finalEvaluation: [
    { id: 'letGo', label: 'Let them go' },
    { id: 'oneMorePeriod', label: 'Give them one more period' },
  ],
  replaceManager: [
    { id: 'promoteFromTeam', label: 'Promote someone from the team' },
    { id: 'hire', label: 'Hire a manager from outside' },
  ],
  calibration: [{ id: 'acceptAll', label: 'Accept every proposal' }],
  calibrationPrep: [
    { id: 'prepare', label: 'Meet them first: rate on what each team delivered (costs you energy)' },
    { id: 'leave', label: 'Leave it to them, and settle it at calibration' },
  ],
  surfaced: [
    { id: 'coach', label: 'Raise it with the manager and coach them through it' },
    { id: 'stepIn', label: 'Fix it yourself' },
    { id: 'letThem', label: 'Leave it with the manager' },
  ],
  escalation: [
    { id: 'coach', label: 'Coach them through it' },
    { id: 'stepIn', label: 'Step in and fix it yourself' },
    { id: 'letThem', label: 'Let them handle it' },
  ],
  staffing: [
    { id: 'move', label: 'Move someone across' },
    { id: 'hire', label: 'Backfill with a hire' },
    { id: 'decline', label: 'Decline' },
  ],
  dispute: [
    { id: 'agree', label: 'Get the two managers to agree a plan' },
    { id: 'decide', label: 'Decide it yourself' },
    { id: 'letRun', label: 'Let it run' },
  ],
  approval: [
    { id: 'approve', label: 'Approve it' },
    { id: 'evidence', label: 'Ask for the evidence first: a case that is there goes ahead, one that is not does not, and either way they know you asked' },
    { id: 'refuse', label: 'Refuse' },
  ],
  newWork: [
    { id: 'give', label: 'Give it to a team with room' },
    { id: 'decline', label: 'Decline it' },
    { id: 'spread', label: 'Take it, and spread it across every team' },
  ],
  restructuring: [
    { id: 'promoteFromTeam', label: 'Promote its manager from one of your teams' },
    { id: 'hire', label: 'Hire its manager from outside' },
  ],
};

const name = (sim: SimState, teamId: string) => sim.teams[teamId]?.name ?? teamId;
const managerName = (level: SeniorState, sim: SimState, teamId: string) => {
  const m = leadOf(level, sim, teamId);
  return m ? sim.people[m]!.name : `${name(sim, teamId)}'s team`;
};
const activeProjects = (sim: SimState, teamId: string) =>
  Object.values(sim.projects)
    .filter((p) => p.teamId === teamId && p.status === 'active')
    .sort((a, b) => b.risk - a.risk || (a.id < b.id ? -1 : 1));

/**
 * What a team's engineers raise at a skip-level, from the team as it really is: the most pressing of its troubles, else
 * an everyday friction: one raised before and left unsettled, else the first in turn not settled lately; none when every
 * friction has been settled lately.
 */
// @spec SENIOR-HABIT-008
function surfacedIssue(level: SeniorState, sim: SimState, teamId: string, behind: ReadonlySet<string>): { key: string; text: string } | undefined {
  const slipping = activeProjects(sim, teamId).find((p) => behind.has(p.id));
  if (slipping) return { key: `slipping:${slipping.id}`, text: `${slipping.name} has been slipping for weeks, and nobody upstream seems to know` };
  const a = sim.teams[teamId]!.aggregate!;
  if (band(a.stress) >= T.strainedBand) return { key: 'stress', text: 'on-call and late nights are wearing everyone down' };
  if (band(a.attritionRisk) >= 2) return { key: 'attrition', text: 'a couple of people have started looking around' };
  if (band(a.motivation) <= 1) return { key: 'motivation', text: 'nobody can say any more why the work matters' };
  const record = level.issues[teamId] ?? {};
  const keys = EVERYDAY_ISSUES.map((_, i) => `everyday:${i}`);
  const unsettled = keys.find((k) => record[k]?.settled === false);
  const start = (Math.floor(sim.week / T.weeksPerMonth) + Number(teamId.replace(/\D/g, '') || 0)) % EVERYDAY_ISSUES.length;
  const inTurn = keys.map((_, i) => keys[(start + i) % keys.length]!).filter((k) => {
    const r = record[k];
    return !(r?.settled && sim.week - r.week < T.issueSettledWeeks);
  });
  // A friction any of the group's teams raised lately rests, so the skip-levels don't all bring the same one.
  const raisedLately = (k: string) => Object.values(level.issues).some((rec) => rec[k] !== undefined && sim.week - rec[k].week < T.issueRestWeeks);
  const fresh = inTurn.find((k) => !raisedLately(k));
  const key = unsettled ?? fresh;
  return key === undefined ? undefined : { key, text: EVERYDAY_ISSUES[Number(key.slice('everyday:'.length))]!.text };
}

/** What giving and declining each kind of new work gains or costs, as its choices say it. */
// @spec SENIOR-MOMENT-015
/** How many projects a team has on, in words. */
function projectsOn(n: number): string {
  if (n === 0) return 'nothing on';
  if (n === 1) return 'one project on';
  return `${n} projects on`;
}

/** What an approval recalls of the last time the player asked this manager for evidence. */
function evidenceRecall(who: string, held: boolean | undefined): string {
  if (held === undefined) return '';
  return held ? ` Last time you asked ${who} for the evidence, they had the case ready, and took being asked as doubt.` : ` Last time you asked ${who} for the evidence, the case wasn't there.`;
}

const SKILL_WORDS = ['a weak team', 'a developing team', 'a capable team', 'a strong team', 'an expert team'] as const;
const OFFER_LABELS = {
  launch: { give: (team: string) => `Give the launch to ${team}: your standing rises, and ${team} carries it`, decline: () => 'Decline the launch: your manager will notice, and your standing drops' },
  handover: { give: (team: string) => `Give the handover to ${team}: they inherit old code and its tech debt`, decline: () => 'Decline the handover: it costs you a little standing' },
  own: { give: (team: string) => `Give ${team} their own project: their motivation lifts`, decline: (team: string) => `Decline it: ${team} hears no to the project they asked for` },
} as const;

/** What a choice about new work did, by the kind of offer. */
function newWorkReaction(offer: 'launch' | 'handover' | 'own', choiceId: string, team: string, manager: string): string {
  if (choiceId === 'decline') {
    if (offer === 'launch') return 'Your manager takes the launch elsewhere, and remembers you passed on it.';
    if (offer === 'handover') return 'The other group finds someone else for its old system, a little put out.';
    return `${manager} takes the no back to ${team}. It lands badly.`;
  }
  if (choiceId === 'spread') return 'Everyone takes a slice. Everyone is a little busier.';
  const taken = { launch: `${team} takes on the launch, and your manager notices.`, handover: `${team} inherits the old system, debt and all.`, own: `${team} gets the project they asked for. ${manager} is delighted.` }[offer];
  return choiceId === 'giveAlways' ? `${taken} From now on, new work goes to a team with room unless one is strained.` : taken;
}

/** How the player answered a problem last time, as the engineers' second telling puts it. */
const LAST_TIME: Record<'coach' | 'stepIn' | 'letThem' | 'escalate' | 'heard', (manager: string) => string> = {
  // @spec SENIOR-HABIT-015
  heard: (manager) => `heard it, and ${manager} had it`,
  coach: (manager) => `coached ${manager} through it`,
  stepIn: () => 'fixed it yourself',
  letThem: (manager) => `left it with ${manager}`,
  escalate: () => 'took it to your own manager',
};

/** For a problem above the manager: taking it upward, which settles it at a cost in standing rather than energy. */
// @spec SENIOR-HABIT-013
const ESCALATE = { id: 'escalate', label: 'Take it to your own manager: it gets settled, at a cost in your standing rather than your energy, more if it was the manager’s to fix' };

/**
 * What engineers raise at a skip-level when nothing is badly wrong, and whose it is to settle: the team's manager's, or
 * above them, where only the player can move it.
 */
// @spec SENIOR-HABIT-008, SENIOR-HABIT-012
export const EVERYDAY_ISSUES: readonly { text: string; above: boolean }[] = [
  { text: "the team's priorities keep changing with no explanation from above", above: true },
  { text: 'the build has got slow enough that people batch their changes to avoid it', above: false },
  { text: 'there are too many meetings to get a run of focused work in', above: false },
  { text: 'nobody is sure who decides on the shared service the team depends on', above: true },
  { text: 'on-call handovers keep dropping things between shifts', above: false },
  { text: 'reviews wait days for the one person who knows the old code', above: false },
  { text: 'another group keeps landing urgent requests on them without going through anyone', above: true },
  { text: 'the newest engineers say nobody has time to answer their questions', above: false },
  { text: 'retrospectives keep naming the same problems, and nothing changes', above: false },
  { text: 'a promotion promised last year has gone quiet somewhere above their manager', above: true },
  { text: 'tests fail at random often enough that people rerun them until they pass', above: false },
  { text: 'two engineers have barely spoken since a design argument a month ago', above: false },
  { text: 'nobody knows how on-call pay works since the policy changed upstairs', above: true },
  { text: 'a hiring freeze above the team has left its open role empty for months', above: true },
  { text: 'estimates get made before anyone has looked at the code, and planning keeps missing', above: false },
  { text: 'a dashboard the whole company uses is theirs, and nobody has time to keep it working', above: false },
];

/** Whether a surfaced problem sits above the team's manager, out of their reach to settle. */
const aboveManager = (issue: string | undefined) => !!issue?.startsWith('everyday:') && EVERYDAY_ISSUES[Number(issue.slice('everyday:'.length))]!.above;

/** Begins a month: makes its moments from the group's state, up to the cap, in order, and sets them through the month. */
// @spec SENIOR-MOMENT-001, SENIOR-MOMENT-002, SENIOR-MOMENT-003, SENIOR-MOMENT-005, SENIOR-MOMENT-006, SENIOR-MOMENT-007, SENIOR-MOMENT-008, SENIOR-MOMENT-009, SENIOR-PLAN-002, SENIOR-CAL-001
/** Managers on a plan whose third low rating is due. */
function finalEvaluationDrafts(s: SeniorState, sim: SimState): Draft[] {
  const drafts: Draft[] = [];
  for (const managerId of s.heldEvaluations) {
    const teamId = s.teamIds.find((t) => leadOf(s, sim, t) === managerId);
    if (!teamId || sim.people[managerId]?.status !== 'active') continue;
    const who = sim.people[managerId].name;
    drafts.push({ kind: 'finalEvaluation', teamId, managerId, title: `Final evaluation: ${who}`, text: `${who} is on an improvement plan, and ${name(sim, teamId)} is still struggling under them. A third low rating ends the plan. It's your call.`, choices: CHOICES.finalEvaluation });
  }
  return drafts;
}

const tops = (c: Record<string, number>) => (c.exceeds ?? 0) + (c.outstanding ?? 0);
/** A calibration with nothing to correct, no one to cut and no case for the room: it settles itself. */
// @spec SENIOR-CAL-020
function nothingToDecide(entries: readonly CalibrationEntry[], curve: number, cases: number): boolean {
  return cases === 0 && entries.every((e) => RATINGS.every((r) => e.proposed[r] === e.delivered[r])) && entries.reduce((n, e) => n + tops(e.delivered), 0) <= curve;
}

/**
 * The curve, with one more top rating when the group shipped on time ahead of its review target and delivered more top
 * ratings than the curve holds: a group that earned its ratings is not trimmed of them for nothing.
 */
// @spec SENIOR-CAL-021
function earnedRoom(s: SeniorState, sim: SimState, entries: readonly CalibrationEntry[], curve: number): { curve: number; earned: boolean } {
  const onTime = assessSenior(s, sim).measures.find((m) => m.id === 'completedOnTime');
  const delivered = entries.reduce((n, e) => n + e.delivered.exceeds + e.delivered.outstanding, 0);
  return onTime && verdictOf(onTime) === 'above' && delivered > curve ? { curve: curve + 1, earned: true } : { curve, earned: false };
}

/** Teams with no manager and none on the way, whether theirs was let go or quit; then calibration, in the last month before a review. */
function leadershipDrafts(s: SeniorState, sim: SimState): Draft[] {
  const drafts: Draft[] = s.teamIds
    .filter((teamId) => !sim.teams[teamId]?.leader && s.arriving[teamId] === undefined)
    .map((teamId) => ({ kind: 'replaceManager', teamId, title: `${name(sim, teamId)} needs a manager`, text: `${name(sim, teamId)} has no manager. Who leads it now?`, choices: CHOICES.replaceManager }));
  if (periodEndsThisMonth(s, sim)) {
    // @spec SENIOR-MOMENT-029
    const cases = s.weakCases ?? [];
    const asked = cases.map((c) => ` The room asks about the ${c.what} you signed for ${c.who} in month ${c.month} without the evidence.`).join('');
    const calibration = withCases(s, sim, calibrationEntries(s, sim));
    const { curve, earned } = earnedRoom(s, sim, calibration, curveOf(s, sim, randomInt(s, T.curveShortfall[0], T.curveShortfall[1])));
    drafts.push({
      kind: 'calibration',
      title: 'Calibration',
      text: `Your managers bring their proposed ratings for the period. Set each team’s beside what it delivered.${earned ? ' Your group shipped on time ahead of what was asked this period, so the room makes space for one more top rating.' : ''}${asked}${arguedLine(s, sim.week)}`,
      calibration,
      curve,
      ...(nothingToDecide(calibration, curve, cases.length) && { quiet: true as const }),
      choices: CHOICES.calibration,
      commit: () => {
        s.casesAsked = cases;
        s.weakCases = [];
      },
    });
  }
  // @spec SENIOR-CAL-010
  // Only while someone rates generously: with careful raters there is nothing to set straight.
  const generous = s.teamIds.map((t) => leadOf(s, sim, t)).filter((m): m is string => m !== null && (s.leniency[m] ?? 0) > 0);
  // @spec SENIOR-CAL-015
  const prep = calibrationNextMonth(s, sim) && generous.length > 0;
  s.prepDue = prep && s.prepStands === true && band(sim.player.stress) < T.strainedBand;
  if (prep && !s.prepDue) {
    const names = generous.map((m) => sim.people[m]!.name);
    const who = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`;
    const last = s.calibrations.length ? ` Last time ${who} proposed more top ratings than their teams delivered.` : '';
    drafts.push({ kind: 'calibrationPrep', title: 'Ratings are being drafted', text: `Calibration is next month, and your managers are starting on their proposed ratings.${last}`, choices: CHOICES.calibrationPrep });
  }
  return drafts;
}

/** A stay conversation with each restless manager, who says what would keep them: the player now knows their want. */
// @spec SENIOR-MOMENT-018
function stayDrafts(s: SeniorState, sim: SimState): Draft[] {
  return restlessLeaders(sim, s.teamIds.map((t) => leadOf(s, sim, t))).map((id) => {
    s.learnedWants[id] = true;
    return { kind: 'stay', teamId: sim.people[id]!.teamId!, managerId: id, ...stayDraft(sim, id) };
  });
}

/** Problems skip-level listening surfaced last month, told again with how the player answered when they come back unsettled. */
function surfacedDrafts(s: SeniorState, sim: SimState, surfaced: ReadonlySet<string>, behind: ReadonlySet<string>): Draft[] {
  const drafts: Draft[] = [];
  for (const t of surfaced) {
    const issue = surfacedIssue(s, sim, t, behind);
    // A healthy team whose frictions are all settled has nothing new to raise.
    if (!issue) continue;
    // @spec SENIOR-HABIT-011
    const before = s.issues[t]?.[issue.key];
    const again = before !== undefined && !before.settled;
    const everyday = issue.key.startsWith('everyday:');
    // @spec SENIOR-HABIT-015
    // An everyday friction's first telling goes to the recap and to the manager: only what they could not settle reaches the player.
    if (!again && everyday) {
      hearIssue(s, sim, t, issue);
      continue;
    }
    // An unsettled friction comes back in its turn, by age, below; meanwhile the team raises nothing new.
    if (everyday) continue;
    drafts.push(troubleDraft(s, sim, t, issue, before, true));
  }
  // @spec SENIOR-HABIT-016
  // One friction every half year at most, the one left unsettled longest, whichever team the month's skip-level heard:
  // by the rotation alone, a friction could wait under Still open until it lapsed.
  const rested = s.frictionAgain === undefined || sim.week - s.frictionAgain >= T.frictionRestWeeks;
  const oldest = surfaced.size && rested ? oldestUnsettled(s, sim) : undefined;
  if (oldest) {
    s.frictionAgain = sim.week;
    const text = EVERYDAY_ISSUES[Number(oldest.key.slice('everyday:'.length))]!.text;
    drafts.push(troubleDraft(s, sim, oldest.teamId, { key: oldest.key, text }, s.issues[oldest.teamId]![oldest.key], surfaced.has(oldest.teamId)));
  }
  return drafts;
}

/** The everyday friction of the group's teams recorded as unsettled earliest, within the weeks one stays open. */
function oldestUnsettled(s: SeniorState, sim: SimState): { teamId: string; key: string } | undefined {
  let best: { teamId: string; key: string; week: number } | undefined;
  for (const teamId of [...s.teamIds].sort(compareCodeUnits)) {
    if (!sim.teams[teamId]) continue;
    for (const [key, r] of Object.entries(s.issues[teamId] ?? {})) {
      if (r.settled || !key.startsWith('everyday:') || sim.week - r.week >= T.issueRestWeeks) continue;
      if (!best || r.week < best.week) best = { teamId, key, week: r.week };
    }
  }
  return best;
}

/** A problem a skip-level brought to the player: told as heard last month, or, for a friction from another team, in the month it was raised. */
function troubleDraft(s: SeniorState, sim: SimState, t: string, issue: { key: string; text: string }, before: SeniorState['issues'][string][string] | undefined, listened: boolean): Draft {
  const manager = managerName(s, sim, t);
  const again = before !== undefined && !before.settled;
  // @spec SENIOR-HABIT-008
  // Whose problem it is is the player's to judge; said only when one they answered comes back unsettled.
  const reach = again && before.answer !== 'heard' && aboveManager(issue.key) ? ` It isn't something ${manager} can settle alone.` : '';
  const raised = before ? Math.max(1, Math.floor(monthOf(s, { ...sim, week: before.week })) + 1) : 0;
  // @spec SENIOR-HABIT-017
  const when = listened || !before ? "At last month's skip-level" : `At a skip-level in month ${raised}`;
  return {
    kind: 'surfaced',
    teamId: t,
    issue: issue.key,
    ...(again && before.answer !== 'heard' && { cameBack: true }),
    title: again && before.answer !== 'heard' ? `What ${name(sim, t)} told you again` : `What ${name(sim, t)} told you`,
    text: again && before.answer === 'heard'
      ? `${when}, ${name(sim, t)}'s engineers told you ${issue.text}.${listened ? ` They first raised it in month ${raised}.` : ''} ${manager} has had it since, and it isn't settled.`
      : again
      ? `${when}, ${name(sim, t)}'s engineers told you again that ${issue.text.replace(/^that /, '')}. Last time you ${LAST_TIME[before.answer](manager)}, and it didn't hold.${reach}`
      : `${when}, ${name(sim, t)}'s engineers told you ${issue.text}. ${manager} hasn't mentioned it to you.${reach}`,
    choices: issue.key.startsWith('everyday:') ? [...CHOICES.surfaced, ESCALATE] : CHOICES.surfaced,
  };
}

/** A friction heard for the first time: recorded for the team, settled when it is a capable manager's to settle, and told in the recap. */
// @spec SENIOR-HABIT-015
function hearIssue(s: SeniorState, sim: SimState, t: string, issue: { key: string; text: string }) {
  const m = leadOf(s, sim, t);
  const inHand = m !== null && !aboveManager(issue.key) && band(sim.people[m]!.skill) >= 2;
  s.issues[t] = { ...s.issues[t], [issue.key]: { week: sim.week, settled: inHand, answer: 'heard' } };
  s.heard = [...(s.heard ?? []), { teamId: t, team: name(sim, t), manager: m ? sim.people[m]!.name : null, text: issue.text, inHand }];
}

/** Why a team's manager escalates: strain, people about to leave, or a project slipping; none when nothing is wrong. */
function escalationReason(s: SeniorState, sim: SimState, t: string, behind: ReadonlySet<string>): { why: string; about: string; projectId?: string } | undefined {
  const a = sim.teams[t]!.aggregate!;
  if (band(a.stress) >= 3) return { why: 'their team is stretched thin', about: 'stretched' };
  if (band(a.attritionRisk) >= 3) return { why: 'they think people are about to leave', about: 'leaving' };
  const slipping = activeProjects(sim, t).find((p) => behind.has(p.id));
  if (!slipping) return undefined;
  const due = monthNumber(s, slipping.deadlineWeek);
  return { why: `${slipping.name} is slipping: ${percentDone(slipping)}% done, due month ${due}, ${monthsLeft(due - monthNumber(s, sim.week))}`, about: slipping.id, projectId: slipping.id };
}

/** How long until a deadline, in months, the level's turns. */
function monthsLeft(n: number): string {
  if (n <= 0) return 'this month';
  return n === 1 ? 'next month' : `in ${n} months`;
}

/** Escalations from teams under strain, at risk of losing people, or with a project behind; then a staffing request from the most strained team while another is calm. */
function escalationDrafts(s: SeniorState, sim: SimState, surfaced: ReadonlySet<string>, behind: ReadonlySet<string>): Draft[] {
  const drafts: Draft[] = [];
  // @spec SENIOR-MOMENT-028
  // Only a team with a manager can ask: a leaderless team's strain comes to the player as the manager it needs.
  for (const t of s.teamIds.filter((x) => !surfaced.has(x) && leadOf(s, sim, x))) {
    const reason = escalationReason(s, sim, t, behind);
    if (!reason) continue;
    // @spec SENIOR-MOMENT-044
    // An answered escalation gets the rest of a quarter to show what the answer did; a slip whose coaching failed comes back at once, while stepping in can still help.
    const answered = s.escalated?.[t]?.[reason.about];
    const failedCoaching = reason.projectId !== undefined && (s.coachedSlips?.[reason.projectId] ?? 0) > 0;
    if (answered !== undefined && !failedCoaching && monthNumber(s, sim.week) - monthNumber(s, answered) <= T.escalationRestMonths) continue;
    // @spec SENIOR-MOMENT-042
    const coached = reason.projectId ? (s.coachedSlips?.[reason.projectId] ?? 0) : 0;
    const who = managerName(s, sim, t);
    const what = reason.projectId ? sim.projects[reason.projectId]!.name : '';
    const failed = coached === 0 ? '' : coached === 1 ? ` You coached ${who} on ${what} last time, and it kept slipping.` : ` You've coached ${who} on ${what} ${coached} times, and it kept slipping.`;
    drafts.push({ kind: 'escalation', teamId: t, about: reason.about, ...(reason.projectId && { projectId: reason.projectId }), title: `${who} needs help`, text: `${who} comes to you: ${reason.why}.${failed}`, choices: CHOICES.escalation });
  }
  const health = (t: string) => sim.teams[t]!.aggregate!;
  const byStress = [...s.teamIds].sort((x, y) => health(y).stress - health(x).stress);
  const strained = byStress.find((t) => band(health(t).stress) >= 3 && leadOf(s, sim, t));
  const roomy = [...byStress].reverse().find((t) => band(health(t).stress) <= 1);
  if (strained && roomy && strained !== roomy) {
    drafts.push({ kind: 'staffing', teamId: strained, otherTeamId: roomy, title: 'A staffing request', text: `${managerName(s, sim, strained)} asks for another pair of hands. ${name(sim, roomy)} has some room.`, choices: CHOICES.staffing });
  }
  return drafts;
}

/** A dispute between the two teams whose projects are most at risk, skipping pairs whose dispute is settled. */
// @spec SENIOR-MOMENT-014
function disputeDrafts(s: SeniorState, sim: SimState): Draft[] {
  s.settledDisputes = s.settledDisputes.filter((d) => sim.week - d.week < T.disputeSettledWeeks);
  const settled = (x: string, y: string) => s.settledDisputes.some((d) => d.teams.includes(x) && d.teams.includes(y));
  const risk = (t: string) => activeProjects(sim, t)[0]?.risk;
  const atRisk = s.teamIds.filter((t) => (risk(t) ?? -1) >= T.atRiskProject).sort((x, y) => risk(y)! - risk(x)!);
  const disputing = atRisk.flatMap((x, i) => atRisk.slice(i + 1).map((y) => [x, y] as const)).find(([x, y]) => !settled(x, y));
  if (!disputing) return [];
  const [a, b] = disputing;
  return [
    {
      kind: 'dispute',
      teamId: a,
      otherTeamId: b,
      projectId: activeProjects(sim, a)[0]!.id,
      otherProjectId: activeProjects(sim, b)[0]!.id,
      title: `${name(sim, a)} and ${name(sim, b)} disagree`,
      text: `${managerName(s, sim, a)} and ${managerName(s, sim, b)} both need the same shared work done first, and both projects are at risk.`,
      choices: CHOICES.dispute,
    },
  ];
}

/** Approvals, from the teams' own ratings, at most once every three months a team. */
function approvalDrafts(s: SeniorState, sim: SimState): Draft[] {
  const drafts: Draft[] = [];
  // @spec SENIOR-MOMENT-025
  const lastAny = Math.max(-Infinity, ...Object.values(s.lastApproval));
  if (sim.week - lastAny < T.approvalGroupWeeks) return drafts;
  for (const t of s.teamIds) {
    const m = leadOf(s, sim, t);
    const last = s.lastApproval[t];
    if (!m || (last !== undefined && sim.week - last < T.approvalCooldownWeeks)) continue;
    const r = sim.teams[t]!.aggregate!.ratings;
    if (r.exceeds <= 0 && r.below <= 0) continue;
    const detail = r.exceeds > 0 ? ('promote' as const) : ('letGo' as const);
    const what = detail === 'promote' ? 'promote one of their engineers' : 'let one of their engineers go';
    // @spec SENIOR-MOMENT-020
    const who = managerName(s, sim, t);
    const held = s.evidenceHeld?.[m];
    // @spec SENIOR-MOMENT-032
    const lastTime = evidenceRecall(who, held) + (s.bringsCase?.[m] ? ` This time they bring the case with them: ${evidenceFor(detail)}.` : '');
    drafts.push({ kind: 'approval', teamId: t, detail, title: `${who} asks for an approval`, text: `${who} wants to ${what}, and needs your sign-off.${lastTime}`, choices: CHOICES.approval, commit: () => (s.lastApproval[t] = sim.week) });
    // @spec SENIOR-MOMENT-021
    // One a month across the group: the other teams' requests wait for a later month.
    break;
  }
  return drafts;
}

/**
 * New work, while a team has none, of a different kind month to month. Under the habit of giving work to teams with room,
 * only a strained team makes it the player's call; one with room is given it at the month's end (SENIOR-MOMENT-013).
 */
// @spec SENIOR-MOMENT-015
function newWorkDrafts(s: SeniorState, sim: SimState): Draft[] {
  const idle = s.teamIds.find((t) => activeProjects(sim, t).length === 0 && (s.habits.newWork === 'ask' || band(sim.teams[t]!.aggregate!.stress) >= T.strainedBand));
  if (!idle) return [];
  // @spec SENIOR-MOMENT-017
  // Deciding each offer, a team with room gets one a quarter; a strained team's is always the player's call.
  const strained = band(sim.teams[idle]!.aggregate!.stress) >= T.strainedBand;
  if (!strained && sim.week - s.lastNewWorkOffer < T.newWorkOfferWeeks) return [];
  const team = name(sim, idle);
  // Offers take turns by count: they come a set number of weeks apart, so turns by month could land on one kind every time.
  const offer = (['launch', 'handover', 'own'] as const)[(s.newWorkOffers ?? 0) % 3]!;
  // @spec SENIOR-MOMENT-023
  // A launch or a handover could go to any team: the others are offered too, least loaded first, each with its load.
  const others = offer === 'own' ? [] : s.teamIds.filter((x) => x !== idle).sort((x, y) => activeProjects(sim, x).length - activeProjects(sim, y).length || sim.teams[x]!.aggregate!.stress - sim.teams[y]!.aggregate!.stress).slice(0, T.newWorkOtherTeams);
  const load = (t: string) => {
    const n = activeProjects(sim, t).length;
    // The manager's load too: an idle team under a stretched new manager has less room than "nothing on" says.
    const m = leadOf(s, sim, t);
    const manager = m ? `; ${sim.people[m]!.name} is ${STRESS_WORDS[band(sim.people[m]!.stress)]}` : '';
    return `${projectsOn(n)}, ${STRESS_WORDS[band(sim.teams[t]!.aggregate!.stress)]}, ${SKILL_WORDS[band(sim.teams[t]!.aggregate!.skill)]}${manager}`;
  };
  const OFFER_TEXT = {
    launch: { title: 'New work for the group: a launch', text: `Your manager has a launch for the group, one the whole company will see. ${team} has nothing on. Taking it lifts your standing; turning it down will be noticed.` },
    handover: { title: 'New work for the group: a handover', text: `Another group wants to hand yours a system it can no longer keep up, old code and heavy tech debt. ${team} has nothing on. Nobody will mind much if you say no.` },
    own: { title: `New work for the group: ${team}'s own project`, text: `${managerName(s, sim, idle)} has been pushing for a project of ${team}'s own, and your manager has finally offered it. ${team} has nothing on. Saying no is saying no to them.` },
  } as const;
  return [
    {
      kind: 'newWork',
      teamId: idle,
      offer,
      title: OFFER_TEXT[offer].title,
      text: OFFER_TEXT[offer].text,
      commit: () => {
        s.lastNewWorkOffer = sim.week;
        s.newWorkOffers = (s.newWorkOffers ?? 0) + 1;
      },
      choices: [
        { id: 'give', label: offer === 'own' ? OFFER_LABELS[offer].give(team) : `${OFFER_LABELS[offer].give(team)} (${load(idle)})` },
        ...others.map((o) => ({ id: `giveTo:${o}`, label: `${OFFER_LABELS[offer].give(name(sim, o))} (${load(o)})` })),
        // @spec SENIOR-MOMENT-030
        { id: 'giveAlways', label: `Give it to ${team}, and from now on let your manager give new work straight to a team with room: you decide less, and work given that way carries no launch's standing (you still decide when that team is strained)` },
        { id: 'decline', label: OFFER_LABELS[offer].decline(team) },
        ...CHOICES.newWork.filter((c) => c.id !== 'give' && c.id !== 'decline'),
      ],
    },
  ];
}

export function beginMonth(level: SeniorState, sim: SimState): SeniorState {
  const s = structuredClone(level);
  s.heard = [];
  for (const [t, week] of Object.entries(s.arriving)) if (week <= sim.week) delete s.arriving[t];
  const behind = new Set(behindScheduleProjects(sim).map((p) => p.id));
  const surfaced = new Set(s.surfaced.map((x) => x.teamId));
  const drafts: Draft[] = [
    ...finalEvaluationDrafts(s, sim),
    ...leadershipDrafts(s, sim),
    ...stayDrafts(s, sim),
    ...surfacedDrafts(s, sim, surfaced, behind),
    ...escalationDrafts(s, sim, surfaced, behind),
    ...disputeDrafts(s, sim),
    ...approvalDrafts(s, sim),
    ...newWorkDrafts(s, sim),
  ];
  // The fourth team, once the group has run a year.
  if (!s.restructured && s.teamIds.length === 3 && monthOf(s, sim) >= T.restructureMonth) {
    // @spec SENIOR-MOMENT-041
    const last = (s.restructureWaited ?? 0) === T.restructureWaits - 1 ? " This is the last time they'll ask: if it waits again, the team goes to another group." : '';
    drafts.push({ kind: 'restructuring', title: 'A fourth team', text: `Your manager wants your group to take on a fourth team. It needs a manager.${last}`, choices: CHOICES.restructuring });
  }
  // @spec SENIOR-MOMENT-022
  // A month holds only a few everyday moments; the rest wait, their state untouched, to come again when it holds room.
  // New work, the group's delivery, has first claim on the month's everyday slot; the others follow in order.
  const claim = [...drafts.filter((d) => d.kind === 'newWork'), ...drafts.filter((d) => EVERYDAY_KINDS.has(d.kind) && d.kind !== 'newWork')].slice(0, T.everydayCap);
  // A calibration that settles itself is never shown, so it takes no place among the month's moments (SENIOR-CAL-020).
  const kept = [...drafts.filter((d) => !d.quiet && (!EVERYDAY_KINDS.has(d.kind) || claim.includes(d))).slice(0, T.momentCap), ...drafts.filter((d) => d.quiet)];
  for (const d of kept) d.commit?.();
  s.moments = kept.map((d, i) => {
    // Spread through the month's twenty working days, in order.
    // One that settles itself sits on the month's last day, apart from those shown.
    const shown = kept.filter((x) => !x.quiet).length;
    const slot = d.quiet ? 19 : Math.floor((i * 20) / shown);
    s.counters.moment += 1;
    const { commit: _commit, ...moment } = d;
    return { ...moment, id: `sm${s.counters.moment}`, week: Math.floor(slot / 5), day: slot % 5, time: i % 2 ? 'afternoon' : 'morning', status: 'open' };
  });
  s.monthStart = snapshotMonth(s, sim);
  return s;
}

const person = (id: string, field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'person', id }, field, amount, cause: { kind: 'action', actionId: ruleId } });
const team = (id: string, field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'team', id }, field, amount, cause: { kind: 'action', actionId: ruleId } });
const project = (id: string, field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'project', id }, field, amount, cause: { kind: 'action', actionId: ruleId } });
const player = (field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'player' }, field, amount, cause: { kind: 'action', actionId: ruleId } });

/** Adds the fourth team to the group, with its first project. */
function addFourthTeam(s: SeniorState, sim: SimState, manager: ReturnType<typeof generateManager>, startsWeek: number | null): SimState {
  const id = nextId(s, 'team', 't', sim.teams);
  const added = addTeam(
    sim,
    {
      team: {
        id,
        name: unusedName(s, NAMES.units, Object.values(sim.teams).map((t) => t.name)),
        aggregate: { headcount: randomInt(s, T.teamSize[0], T.teamSize[1]), skill: randomInt(s, 35, 70), motivation: randomInt(s, 45, 70), stress: randomInt(s, 25, 50) },
      },
      manager,
    },
    rule('senior.restructuring'),
  );
  if (!added.ok) throw new Error(`restructuring: ${added.error}`);
  s.teamIds.push(id);
  s.joinedManagers.push(manager.id);
  s.leniency[manager.id] = randomInt(s, 0, 2);
  s.habits.oversight[manager.id] = 'coaching';
  if (startsWeek !== null) s.arriving[id] = startsWeek;
  return added.state;
}

/** What a choice handler works on: the copied level, the simulation, the moment, its team and manager, and the effects it collects. */
interface Pick {
  s: SeniorState;
  sim: SimState;
  moment: SeniorMoment;
  choiceId: string;
  effects: Effect[];
  /** The moment's team. */
  t: string;
  /** The team's manager, if it has one. */
  m: string | null;
  /** How the reaction names that manager. */
  who: string;
}

/** A handler's result: the reaction, and the simulation the effects apply to when the handler already changed it. */
type Picked = { reaction: string; next?: SimState };

function pickFinalEvaluation({ s, sim, moment, choiceId, effects, t }: Pick): Picked {
  const id = moment.managerId!;
  s.heldEvaluations = s.heldEvaluations.filter((x) => x !== id);
  if (choiceId !== 'letGo') return { reaction: `${sim.people[id]!.name} gets one more period. They know what it means.` };
  // A third low rating ends the plan: the simulation lets them go, and the team waits for a new manager.
  effects.push({ type: 'rate', target: { kind: 'person', id }, rating: 'below', cause: { kind: 'action', actionId: 'senior.finalEvaluation' } });
  s.letGoManagers.push(id);
  return { reaction: `You let ${sim.people[id]!.name} go. ${name(sim, t)} is without a manager for now.` };
}

function pickReplaceManager({ s, sim, choiceId, effects, t }: Pick): Picked {
  const promote = choiceId === 'promoteFromTeam';
  const manager = generateManager(s, sim, promote ? { skill: randomInt(s, ...T.promotedSkill), trust: T.promotedTrust } : { skill: randomInt(s, 40, 59), trust: 50 });
  if (promote) effects.push(team(t, 'skill', -T.promoteSkill, 'senior.replaceManager'), team(t, 'headcount', -1, 'senior.replaceManager'));
  effects.push({ type: 'hire', teamId: t, person: manager, cause: { kind: 'action', actionId: 'senior.replaceManager' } });
  s.leniency[manager.id] = randomInt(s, 0, 2);
  s.habits.oversight[manager.id] = 'coaching';
  s.joinedManagers.push(manager.id);
  if (!promote) s.arriving[t] = sim.week + T.weeksPerMonth;
  return { reaction: promote ? `${manager.name} steps up from inside ${name(sim, t)}.` : `${manager.name} accepts, and starts next month.` };
}

/** A surfaced problem is settled when the answer fixed it, and remembered either way. */
// @spec SENIOR-HABIT-011
function rememberIssue({ s, sim, moment, choiceId, t }: Pick, skill: number) {
  if (moment.kind !== 'surfaced' || !moment.issue) return;
  const answer = choiceId as 'coach' | 'stepIn' | 'letThem' | 'escalate';
  const settled = answer === 'stepIn' || answer === 'escalate' || (!aboveManager(moment.issue) && ((answer === 'coach' && skill >= 1) || (answer === 'letThem' && skill >= 2)));
  const record = s.issues[t] ?? {};
  record[moment.issue] = { week: sim.week, settled, answer };
  s.issues[t] = record;
}

/** A surfaced problem or an escalation: step in, coach the manager, or leave it with them. */
function pickTrouble(c: Pick): Picked {
  const { sim, choiceId, effects, t, m, who } = c;
  const skill = m ? band(sim.people[m]!.skill) : 0;
  rememberIssue(c, skill);
  if (c.moment.kind === 'escalation' && c.moment.about) c.s.escalated = { ...c.s.escalated, [t]: { ...c.s.escalated?.[t], [c.moment.about]: sim.week } };
  // @spec SENIOR-MOMENT-024
  const slip = c.moment.kind === 'escalation' && c.moment.projectId ? slipRecovery(c, skill) : null;
  if (slip) return slip;
  if (choiceId === 'escalate') {
    // @spec SENIOR-HABIT-013
    // Taken upward when it was the manager's to settle, it costs more standing: your own manager asks why it reached them.
    const theirs = c.moment.kind === 'surfaced' && !aboveManager(c.moment.issue);
    effects.push(team(t, 'stress', -T.stepInFix, 'senior.escalate'), player('reputation', -(theirs ? T.escalateNeedless : T.escalateReputation), 'senior.escalate'));
    return { reaction: theirs ? `Your own manager settles it, and asks why it came to them: it was ${who}'s to fix. It cost you standing.` : `You take it to your own manager, who settles it. It cost you a little standing to ask.` };
  }
  if (choiceId === 'stepIn') {
    effects.push(team(t, 'stress', -T.stepInFix, 'senior.stepIn'), player('stress', T.stepInEnergy, 'senior.stepIn'));
    return { reaction: `You sort it out yourself. ${who} watches, and next time will come to you again.` };
  }
  // @spec SENIOR-HABIT-012
  const above = c.moment.kind === 'surfaced' && aboveManager(c.moment.issue);
  if (choiceId === 'coach') {
    effects.push(player('stress', T.coachEnergy, 'senior.coach'));
    // @spec SENIOR-HABIT-014
    // A strong manager coached on what they could settle alone learns nothing from it, and hears that you don't trust them to.
    if (m && skill >= 3 && !above && c.moment.kind === 'surfaced') {
      effects.push(person(m, 'trust', -T.overCoachTrust, 'senior.coach'), team(t, 'stress', -T.coachFix, 'senior.coach'));
      return { reaction: `You talk it through with ${who}, who had it in hand already. It holds, but they wonder why you didn't leave it with them.` };
    }
    if (m) effects.push(person(m, 'skill', T.coachGrowth, 'senior.coach'));
    if (above) return { reaction: `You talk it through with ${who}. They see it, but it isn't theirs to fix, and it's still there.` };
    if (skill < 1) return { reaction: `You talk it through with ${who}. They learn something, but the problem is still there.` };
    effects.push(team(t, 'stress', -T.coachFix, 'senior.coach'));
    return { reaction: `You talk it through with ${who}. They take it from there, and it holds.` };
  }
  if (above) return { reaction: `You leave it with ${who}. It isn't theirs to fix, and nothing changes.` };
  if (skill < 2) return { reaction: `You leave it with ${who}. Nothing much changes.` };
  effects.push(team(t, 'stress', -T.coachFix, 'senior.letThem'));
  // @spec SENIOR-HABIT-014
  if (m && c.moment.kind === 'surfaced') {
    effects.push(person(m, 'trust', T.leaveTrust, 'senior.letThem'));
    return { reaction: `${who} handles it without you, and notices you trusted them to.` };
  }
  return { reaction: `${who} handles it without you.` };
}

function pickStaffing({ s, sim, moment, choiceId, effects, t, who }: Pick): Picked {
  const giver = moment.otherTeamId!;
  if (choiceId === 'hire') {
    s.backfills.push({ teamId: t, since: sim.week, months: 0 });
    return { reaction: `You open a role on ${name(sim, t)}. Help is on the way, not here yet.` };
  }
  if (choiceId !== 'move') return { reaction: `${who} goes back to a team that's still stretched.` };
  effects.push(team(t, 'headcount', 1, 'senior.staffing'), team(giver, 'headcount', -1, 'senior.staffing'), team(t, 'stress', -T.moveRelief, 'senior.staffing'), team(giver, 'stress', T.moveStress, 'senior.staffing'));
  const giverManager = leadOf(s, sim, giver);
  const after = sim.teams[giver]!.aggregate!.stress + T.moveStress;
  if (giverManager && band(after) >= 2) effects.push(person(giverManager, 'trust', -T.moveTrust, 'senior.staffing'));
  return { reaction: `Someone from ${name(sim, giver)} moves across to ${name(sim, t)}.` };
}

function pickDispute({ s, sim, moment, choiceId, effects, t, m, who }: Pick): Picked {
  const other = moment.otherTeamId!;
  const otherManager = leadOf(s, sim, other);
  if (choiceId === 'agree') {
    effects.push(player('stress', T.agreeEnergy, 'senior.dispute'));
    for (const x of [m, otherManager]) if (x) effects.push(person(x, 'skill', T.agreeGrowth, 'senior.dispute'));
    effects.push(project(moment.projectId!, 'risk', -T.agreeRelief, 'senior.dispute'), project(moment.otherProjectId!, 'risk', -T.agreeRelief, 'senior.dispute'));
    s.settledDisputes.push({ teams: [t, other], week: sim.week });
    return { reaction: `It takes an hour, but ${who} and ${managerName(s, sim, other)} leave with a plan they both own, and the shared work is no longer a race.` };
  }
  if (choiceId === 'decide') {
    effects.push(project(moment.projectId!, 'risk', -T.decideRelief, 'senior.dispute'));
    if (otherManager) effects.push(person(otherManager, 'trust', -T.decideTrust, 'senior.dispute'));
    s.settledDisputes.push({ teams: [t, other], week: sim.week });
    return { reaction: `You call it for ${name(sim, t)}. ${managerName(s, sim, other)} accepts it, without enthusiasm.` };
  }
  effects.push(project(moment.projectId!, 'risk', T.letRunRisk, 'senior.dispute'), project(moment.otherProjectId!, 'risk', T.letRunRisk, 'senior.dispute'));
  return { reaction: 'Both teams wait on each other, and both projects slip.' };
}

function pickApproval({ s, sim, moment, choiceId, effects, t, m, who }: Pick): Picked {
  const apply = () => {
    // @spec SENIOR-MOMENT-031
    if (moment.detail === 'promote') effects.push({ type: 'reRate', teamId: t, from: 'exceeds', to: 'outstanding', count: 1, cause: { kind: 'action', actionId: 'senior.approval' }, historyNote: 'Was promoted' });
    else effects.push(team(t, 'headcount', -1, 'senior.approval'));
  };
  // @spec SENIOR-MOMENT-032
  const lenient = m ? (s.leniency[m] ?? 0) > 0 && !s.bringsCase?.[m] : false;
  // @spec SENIOR-RECAP-005
  const later = (text: string) => (s.followUps = [...(s.followUps ?? []).filter((f) => f.week >= sim.week), { week: sim.week + T.weeksPerMonth, text }]);
  const what = moment.detail === 'promote' ? 'promotion' : 'exit';
  if (choiceId === 'approve') {
    apply();
    // @spec SENIOR-MOMENT-029
    if (lenient) s.weakCases = [...(s.weakCases ?? []), { teamId: t, who, what, month: Math.floor(monthOf(s, sim)) + 1 }];
    if (lenient) effects.push(team(t, 'motivation', -T.approvalDip, 'senior.approval'));
    else if (m) effects.push(person(m, 'trust', T.approveTrust, 'senior.approval'));
    later(lenient ? `${name(sim, t)} still wonders what the ${what} you signed for ${who} took.` : `The ${what} you signed for ${who} has settled in, ${name(sim, t)} took it well, and ${who} trusts you more for backing them.`);
    return { reaction: lenient ? `You sign it. Some of ${name(sim, t)} wonder what it took.` : `You sign it. ${who} notices you backed their judgement.` };
  }
  if (choiceId !== 'evidence') {
    if (m) effects.push(person(m, 'trust', -T.refuseTrust, 'senior.approval'));
    later(`${who} hasn't raised the ${what} again, and trusts you a little less for the no.`);
    return { reaction: `${who} takes the no back to their team.` };
  }
  return askForEvidence({ s, sim, moment, choiceId, effects, t, m, who }, { lenient, what, later, apply });
}

/** The case behind an approval that holds up. */
const evidenceFor = (detail: string | undefined) => (detail === 'promote' ? 'a half-year rated exceeds, and a design the team still builds on' : "two low ratings in a row, and a plan that was followed but didn't take");

/** Asking for the evidence: a strict manager has the case and it goes ahead; a lenient one's doesn't. */
function askForEvidence(
  { s, moment, effects, m, who }: Pick,
  { lenient, what, later, apply }: { lenient: boolean; what: string; later: (text: string) => void; apply: () => void },
): Picked {
  if (m) {
    // @spec SENIOR-MOMENT-008
    effects.push(person(m, 'trust', -(lenient ? T.evidenceTrust : T.carefulEvidenceTrust), 'senior.approval'));
    s.evidenceHeld = { ...s.evidenceHeld, [m]: !lenient };
    if (lenient) s.bringsCase = { ...s.bringsCase, [m]: true };
  }
  if (lenient) {
    later(`The ${what} ${who} asked for didn't go ahead: the case wasn't there yet.`);
    return { reaction: `${who} comes back with less than they thought they had: a good month, not a case. It doesn't go ahead.` };
  }
  later(`${who} had the case for the ${what} all along; being asked for it cost a little of their trust in you.`);
  apply();
  return { reaction: `${who} brings the evidence: ${evidenceFor(moment.detail)}. It holds up, and you sign it.` };
}

/**
 * An escalation about a slipping project: stepping in pulls it back at once; coaching, or leaving it with a capable
 * manager, does too when there is time before the deadline, and not when it is near.
 */
// @spec SENIOR-MOMENT-024
function slipRecovery({ s, sim, moment, choiceId, effects, t, m, who }: Pick, skill: number): Picked {
  const p = sim.projects[moment.projectId!]!;
  const urgent = p.deadlineWeek - sim.week <= T.urgentWeeks;
  // @spec SENIOR-MOMENT-042
  // Coaching that did not pull the project back is remembered, so the next escalation about it can say so; any other answer, or coaching that worked, forgets it.
  const slips = { ...s.coachedSlips };
  delete slips[p.id];
  if (choiceId === 'coach' && (urgent || skill < 1)) slips[p.id] = (s.coachedSlips?.[p.id] ?? 0) + 1;
  s.coachedSlips = slips;
  const recover = (share: number, ruleId: string) => effects.push(project(p.id, 'progress', Math.round(p.scope * share), ruleId));
  if (choiceId === 'stepIn') {
    recover(T.stepInRecovery, 'senior.stepIn');
    effects.push(team(t, 'stress', -T.stepInFix, 'senior.stepIn'), player('stress', T.stepInEnergy, 'senior.stepIn'));
    return { reaction: `You get into ${p.name} yourself, and it gains ground this month. ${who} watches, and learns nothing from it.` };
  }
  if (choiceId === 'coach') {
    effects.push(player('stress', T.coachEnergy, 'senior.coach'));
    if (m) effects.push(person(m, 'skill', T.coachGrowth, 'senior.coach'));
    if (urgent) return { reaction: `You coach ${who} through it, and they learn from it, but ${p.name} is due too soon for that to pull it back.` };
    if (skill < 1) return { reaction: `You talk it through with ${who}. They learn something, but ${p.name} keeps slipping.` };
    recover(T.coachRecovery, 'senior.coach');
    return { reaction: `You coach ${who} through it. There's time before the deadline, and ${p.name} starts to recover.` };
  }
  if (urgent || skill < 2) return { reaction: `You leave ${p.name} with ${who}. It keeps slipping.` };
  recover(T.coachRecovery, 'senior.letThem');
  return { reaction: `${who} replans ${p.name} without you, and it starts to recover.` };
}

/** Takes the new work on: starts the project, then the offer's and the choice's side effects. */
function startNewWork({ s, sim, choiceId, effects, t }: Pick, offer: 'launch' | 'handover' | 'own') {
  const skill = sim.teams[t]!.aggregate!.skill;
  const pr = nextId(s, 'project', 'pr', sim.projects);
  // Drawn even for a handover, whose debt is fixed, so every offer draws the same numbers in the same order.
  const techDebt = randomInt(s, 10, 40);
  effects.push({
    type: 'startProject',
    project: { id: pr, name: unusedName(s, NAMES.projects, Object.values(sim.projects).map((p) => p.name)), teamId: t, scope: randomInt(s, 80, 140), risk: Math.max(0, randomInt(s, 10, 40) + (offer === 'launch' ? Math.round((T.launchSkillPivot - skill) * T.launchSkillRisk) : 0)), techDebt: offer === 'handover' ? T.handoverTechDebt : techDebt, deadlineWeek: sim.week + randomInt(s, 20, 32) },
    cause: { kind: 'action', actionId: 'senior.newWork' },
  });
  if (offer === 'launch') effects.push(player('reputation', T.launchReputation, 'senior.newWork'));
  if (offer === 'own') effects.push(team(t, 'motivation', T.ownProjectMotivation, 'senior.newWork'));
  if (choiceId === 'spread') for (const id of s.teamIds) effects.push(team(id, 'stress', T.spreadStress, 'senior.newWork'));
  if (choiceId === 'giveAlways') s.habits.newWork = 'assign';
}

// @spec SENIOR-MOMENT-016
function pickNewWork(given: Pick): Picked {
  // @spec SENIOR-MOMENT-023
  const to = given.choiceId.startsWith('giveTo:') ? given.choiceId.slice('giveTo:'.length) : null;
  const c = to ? { ...given, t: to, choiceId: 'give', who: managerName(given.s, given.sim, to) } : given;
  const { sim, moment, choiceId, effects, t, who } = c;
  const offer = moment.offer ?? 'launch';
  // @spec SENIOR-MOMENT-026
  c.s.newWorkTaken = choiceId !== 'decline';
  if (choiceId === 'decline') {
    const declineCost = { launch: T.launchDecline, handover: T.handoverDecline, own: T.declineWork }[offer];
    effects.push(player('reputation', -declineCost, 'senior.newWork'));
    if (offer === 'own') effects.push(team(t, 'motivation', -T.ownProjectDeclineMotivation, 'senior.newWork'));
  } else startNewWork(c, offer);
  return { reaction: newWorkReaction(offer, choiceId, name(sim, t), who) };
}

function pickRestructuring({ s, sim, choiceId }: Pick): Picked {
  s.restructured = true;
  if (choiceId !== 'promoteFromTeam') {
    const next = addFourthTeam(s, sim, generateManager(s, sim, { skill: randomInt(s, 40, 59), trust: 50 }), sim.week + T.weeksPerMonth);
    return { next, reaction: 'You start looking. The new team waits a month for its manager.' };
  }
  const source = s.teamIds.slice(1).reduce((x, y) => (sim.teams[x]!.aggregate!.skill >= sim.teams[y]!.aggregate!.skill ? x : y), s.teamIds[0]!);
  const r = applyEffects(sim, [team(source, 'skill', -T.restructureSkill, 'senior.restructuring'), team(source, 'headcount', -1, 'senior.restructuring')]);
  if (!r.ok) throw new Error(r.error.message);
  const next = addFourthTeam(s, r.state, generateManager(s, r.state, { skill: randomInt(s, 20, 39) }), null);
  return { next, reaction: `One of ${name(sim, source)}'s strongest engineers steps up to lead the new team.` };
}

/** Before calibration: set expectations with the managers, or leave the proposals to them. */
// @spec SENIOR-CAL-010
function pickCalibrationPrep({ s, sim, choiceId, effects }: Pick): Picked {
  s.prepStands = choiceId === 'prepare';
  if (choiceId !== 'prepare') return { reaction: 'Your managers draft their proposals on their own.' };
  s.calibrationPrepared = sim.week;
  effects.push(player('stress', T.prepEnergy, 'senior.calibrationPrep'));
  return { reaction: 'You sit down with each of them: rate on what the team delivered, not on what it hoped for. Their proposals will come in closer to it.' };
}

/** A stay conversation: keep the manager by giving them what they want, or wish them well. */
// @spec SENIOR-MOMENT-019
function pickStay({ sim, moment, choiceId, effects }: Pick): Picked {
  const r = stayAnswer(sim, moment.managerId!, choiceId, T.stay, 'senior.stay');
  effects.push(...r.effects);
  return { reaction: r.reaction };
}

const PICKS: Record<Exclude<SeniorMomentKind, 'calibration'>, (c: Pick) => Picked> = {
  finalEvaluation: pickFinalEvaluation,
  replaceManager: pickReplaceManager,
  surfaced: pickTrouble,
  escalation: pickTrouble,
  staffing: pickStaffing,
  dispute: pickDispute,
  approval: pickApproval,
  newWork: pickNewWork,
  restructuring: pickRestructuring,
  calibrationPrep: pickCalibrationPrep,
  stay: pickStay,
};

type Chosen = Result<{ level: SeniorState; sim: SimState; log: ChangeLogEntry[]; reaction: string }>;

/** Calibration choices settle through the calibration module: argue or trim one proposal, or accept the rest. */
function chooseCalibration(level: SeniorState, sim: SimState, momentId: string, choiceId: string): Chosen {
  if (choiceId === 'argue' || choiceId === 'trim') return settleCurve(level, sim, momentId, choiceId);
  const r = acceptRemaining(level, sim, momentId);
  if (!r.ok) return r;
  const done = structuredClone(r.level);
  return { ok: true, level: done, sim: r.sim, log: r.log, reaction: `You accept every proposal. Your managers are pleased; the ratings say what they say.${overCurveLine(done, momentId)}${settledLine(done, r.sim, momentId)}` };
}

/** Applies the player's choice for one of the month's open moments, and closes it. */
// @spec SENIOR-MOMENT-004, SENIOR-MOMENT-005, SENIOR-MOMENT-006, SENIOR-MOMENT-007, SENIOR-MOMENT-008, SENIOR-MOMENT-009, SENIOR-MOMENT-010, SENIOR-MOMENT-014, SENIOR-PLAN-003
export function chooseSenior(level: SeniorState, sim: SimState, momentId: string, choiceId: string): Chosen {
  const found = level.moments.find((m) => m.id === momentId);
  if (found?.status !== 'open') return { ok: false, error: `moment ${momentId} is not open` };
  if (!found.choices.some((c) => c.id === choiceId)) return { ok: false, error: `moment ${momentId} does not offer ${choiceId}` };
  if (found.kind === 'calibration') return chooseCalibration(level, sim, momentId, choiceId);
  const s = structuredClone(level);
  const moment = s.moments.find((m) => m.id === momentId)!;
  const effects: Effect[] = [];
  const t = moment.teamId!;
  const m = moment.teamId ? leadOf(s, sim, t) : null;
  const who = moment.teamId ? managerName(s, sim, t) : '';
  const picked = PICKS[moment.kind as Exclude<SeniorMomentKind, 'calibration'>]({ s, sim, moment, choiceId, effects, t, m, who });

  let next = picked.next ?? sim;
  let log: ChangeLogEntry[] = [];
  if (effects.length) {
    const r = applyEffects(next, effects);
    if (!r.ok) return { ok: false, error: r.error.message };
    next = r.state;
    log = r.log;
  }
  // Heads moved or let go by a choice are not lost to attrition: remember the teams as they are now.
  remember(s, next);
  moment.status = 'answered';
  return { ok: true, level: s, sim: next, log, reaction: picked.reaction };
}
