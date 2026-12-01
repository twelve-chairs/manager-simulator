import { band } from '../line-manager';
import { applyEffects, behindScheduleProjects, overdueProjects, type ChangeLogEntry, type Effect, type SimState } from '../../sim';
import { arrivals, attritionEffects, calibrateUnits, driftEffects as groupDrift, rateLeaders, recallUpper, setHabit, type Lead } from '../org';
import { generateSeniorManager, leaderOf, quarterOf, randomInt, rule } from './core';
import { periodEndsThisQuarter, quartersPlayed, remember } from './review';
import { quarterRecap, snapshotQuarter, type DirectorRecap } from './recap';
import { takeSurvey } from './survey';
import { hearPromises, standing } from './asks';
import { betOutcome, betPeople, leadership } from './champions';
import { backAsks, refuseAsks, routineReview, standByDates } from './moments';
import { DIRECTOR_TUNING as T } from './tuning';
import type { DirectorHabits, DirectorState } from './types';

type Result<X> = ({ ok: true } & X) | { ok: false; error: string };

const OPTIONS: { [K in keyof DirectorHabits]: readonly DirectorHabits[K][] } = {
  time: ['organization', 'balanced', 'upward'],
  staffMeeting: ['weekly', 'fortnightly'],
  listeningTour: ['none', 'quarterly'],
};

/** Changes a standing habit; it applies from this quarter's end. */
// @spec DIR-HABIT-002, DIR-HABIT-003
export const setDirectorHabit = (level: DirectorState, _sim: SimState, command: unknown): Result<{ level: DirectorState }> => setHabit(level, OPTIONS, command);

const energyless = (field: 'reputation', amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'player' }, field, amount, cause: rule(ruleId) });
const value = (kind: 'person' | 'team' | 'project', id: string, field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: rule(ruleId) });
const energy = (amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'player' }, field: 'stress', amount, cause: rule(ruleId) });

function apply(sim: SimState, effects: Effect[], log: ChangeLogEntry[]): SimState {
  if (!effects.length) return sim;
  const r = applyEffects(sim, effects);
  if (!r.ok) throw new Error(`end of quarter: ${r.error.message}`);
  log.push(...r.log);
  return r.state;
}

/** Whether a quarter with these habits gives a senior manager what they want from the job. */
function served(want: string, habits: DirectorHabits, groupStress: number): boolean {
  switch (want) {
    case 'growth':
      return habits.time !== 'upward';
    case 'autonomy':
      return habits.time !== 'organization';
    case 'recognition':
      return habits.staffMeeting === 'weekly';
    default:
      return band(groupStress) < 3;
  }
}

/** Moments left waiting: heads held back, no bet funded, the review told straight, one more period for a plan. */
function waitedMoments(s: DirectorState, sim: SimState): Effect[] {
  const effects: Effect[] = [];
  for (const m of s.moments) {
    if (m.status !== 'open') continue;
    if (m.kind === 'headcount' && m.heads) effects.push(value('person', s.executiveId, 'trust', -m.heads * T.head.heldTrust, 'director.headcount'), ...refuseAsks(s, sim, standing(sim, m.asks)));
    if (m.kind === 'bets') effects.push(...betPeople(s, sim, m.offers ?? [], {}));
    if (m.kind === 'finalEvaluation') s.heldEvaluations = s.heldEvaluations.filter((id) => id !== m.personId);
    // A quiet quarter's review left waiting says nothing: there was nothing to tell straight.
    if (m.kind === 'review' && troubledIds(s, sim).length) {
      effects.push(...standByDates(s, sim, troubledIds(s, sim)));
    }
    m.status = 'waited';
  }
  return effects;
}

/** Asks the executive's heads cover in full, granted with no card to answer. */
// @spec DIR-HEAD-012
const routineHeads = (s: DirectorState, sim: SimState): Effect[] => (s.routineAsks ? backAsks(s, sim, standing(sim, s.routineAsks), true) : []);

/** Promises made for heads that came due: by the quarter's end the executive has heard whether each held. */
// @spec DIR-HEAD-013, DIR-RECAP-013
function promisesHeard(s: DirectorState, sim: SimState): Effect[] {
  const { told, lines } = hearPromises(s, sim, 'Your executive');
  s.promisesTold = lines;
  return told.flatMap((p) => (p.outcome === 'kept' ? [value('person', s.executiveId, 'trust', T.ask.keptTrust, 'director.headcount')] : [value('person', s.executiveId, 'trust', -T.ask.brokenTrust, 'director.headcount'), energyless('reputation', -T.ask.brokenReputation, 'director.headcount')]));
}

/** Heads a strained group really needed take some of its strain off, once they have had a quarter to settle in. */
// @spec DIR-HEAD-014
function headsSettled(s: DirectorState, sim: SimState): Effect[] {
  return (s.promises ?? [])
    .filter((p) => p.kind === 'ease' && sim.teams[p.groupId] && sim.week - p.week === T.weeksPerQuarter)
    .map((p) => value('team', p.groupId, 'stress', -p.needed * T.ask.easeStress, 'director.headcount'));
}

/** Senior managers hired from outside arrive. */
const seniorArrivals = (s: DirectorState, sim: SimState) => arrivals(s, sim, (now) => generateSeniorManager(s, now, { skill: randomInt(s, [40, 59]), trust: 50 }), 'director.newSenior');

/** Bets slowed by a strained group and sped by a trusting peer. */
function betProgress(s: DirectorState, sim: SimState): Effect[] {
  const b = T.bets;
  const effects: Effect[] = [];
  for (const bet of s.bets) {
    const p = sim.projects[bet.projectId];
    const a = sim.teams[bet.groupId]?.aggregate;
    if (p?.status !== 'active' || !a) continue;
    const led = Math.round(p.scope * leadership(s, sim, bet));
    if (led) effects.push(value('project', p.id, 'progress', led, 'director.bets'));
    if (band(a.stress) >= 3) effects.push(value('project', p.id, 'progress', -b.strainedSlow, 'director.bets'));
    if (bet.peerId && (sim.people[bet.peerId]?.trust ?? 0) >= b.peerTrust) effects.push(value('project', p.id, 'progress', b.peerSpeed, 'director.bets'));
  }
  return effects;
}

/** Bets that landed or failed are settled and dropped; the rest stay on. */
function settleBets(s: DirectorState, sim: SimState): Effect[] {
  const b = T.bets;
  const effects: Effect[] = [];
  const kept = [];
  for (const bet of s.bets) {
    const p = sim.projects[bet.projectId];
    const landed = p?.status === 'completed' && (s.completions[bet.projectId] ?? sim.week) <= p.deadlineWeek;
    const failed =
      !p || p.status === 'cancelled' || (p.status === 'completed' && !landed) || (p.status === 'active' && sim.week > p.deadlineWeek + b.grace) || !sim.teams[bet.groupId] || (s.leaderlessEnds[bet.groupId] ?? 0) >= 2;
    if (landed || failed) {
      const out = betOutcome(sim, bet, landed);
      s.betResults.push({ week: sim.week, projectId: bet.projectId, landed, ...(out.leadId && { leadId: out.leadId }), ...(!landed && p?.status === 'completed' && { late: true as const }) });
      effects.push(...out.effects);
    }
    if (landed) effects.push(energyless('reputation', bet.landing, 'director.bets'), value('person', s.executiveId, 'trust', bet.landing, 'director.bets'));
    else if (failed) {
      effects.push(energyless('reputation', -bet.failing, 'director.bets'), value('person', s.executiveId, 'trust', -bet.failing, 'director.bets'));
      if (p?.status === 'active') effects.push({ type: 'cancelProject', projectId: p.id, cause: rule('director.bets') });
    } else kept.push(bet);
  }
  s.bets = kept;
  return effects;
}

/** What a quarterly review left out, still in trouble a quarter on, costs more than the truth would have. */
function caughtLeftOut(s: DirectorState, sim: SimState): Effect[] {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  const effects: Effect[] = [];
  const stillOut = [];
  for (const x of s.leftOut) {
    if (x.week >= sim.week) {
      stillOut.push(x);
      continue;
    }
    const p = sim.projects[x.id];
    if (!p || p.status === 'cancelled' || troubled.has(x.id)) effects.push(value('person', s.executiveId, 'trust', -T.review.caughtTrust, 'director.review'), energyless('reputation', -T.review.caughtReputation, 'director.review'));
  }
  s.leftOut = stillOut;
  return effects;
}

/** Dates stood by at a quarterly review, for work still in trouble a quarter on: the executive remembers. */
// @spec DIR-QBR-002
function datesMissed(s: DirectorState, sim: SimState): Effect[] {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  const due = (s.stoodBy ?? []).filter((x) => x.week < sim.week);
  s.stoodBy = (s.stoodBy ?? []).filter((x) => x.week >= sim.week);
  return due.flatMap((x): Effect[] => {
    const p = sim.projects[x.id];
    if (p && p.status !== 'cancelled' && !troubled.has(x.id)) return [];
    return [{ type: 'value', target: { kind: 'person', id: s.executiveId }, field: 'trust', amount: -T.review.stoodTrust, cause: rule('director.review'), historyNote: `Was told ${p?.name ?? 'a project'} would be back on its dates, and it wasn’t` }];
  });
}

/** A peer who distrusts the player takes it to the executive, once a period. */
function peerEscalations(s: DirectorState, sim: SimState): Effect[] {
  const period = Math.floor(quartersPlayed(s, sim) / T.reviewEveryQuarters);
  const effects: Effect[] = [];
  for (const peer of s.peerIds) {
    const p = sim.people[peer];
    if (p?.status !== 'active' || p.trust >= T.peer.escalateBelow || s.escalated[peer] === period) continue;
    s.escalated[peer] = period;
    effects.push(
      { type: 'value', target: { kind: 'person', id: s.executiveId }, field: 'trust', amount: -T.peer.escalateTrust, cause: rule('director.peer'), historyNote: 'Heard a peer’s complaint about you' },
      { type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 0, cause: rule('director.peer'), historyNote: 'Took a complaint about you to the executive' },
    );
  }
  return effects;
}

/**
 * What the quarter's end settles before the habits act: moments left waiting, senior managers arriving, bets moving,
 * landing or failing, what a quarterly review left out coming to light, and peers going to the executive.
 */
// @spec DIR-MOMENT-006, DIR-BET-003, DIR-BET-004, DIR-QBR-003, DIR-PEER-002, DIR-PLAN-003
function settleQuarter(s: DirectorState, sim0: SimState, log: ChangeLogEntry[]): SimState {
  // In this order, applied in these batches: arrivals draw on the level's generator, and each batch sees the one before.
  let sim = apply(sim0, [...waitedMoments(s, sim0), ...routineReview(s, sim0), ...routineHeads(s, sim0), ...promisesHeard(s, sim0), ...headsSettled(s, sim0), ...seniorArrivals(s, sim0)], log);
  sim = apply(sim, betProgress(s, sim), log);
  for (const g of s.groupIds) s.leaderlessEnds[g] = sim.teams[g] && !leaderOf(sim, g) ? (s.leaderlessEnds[g] ?? 0) + 1 : 0;
  return apply(sim, [...settleBets(s, sim), ...caughtLeftOut(s, sim), ...datesMissed(s, sim), ...peerEscalations(s, sim)], log);
}

function troubledIds(s: DirectorState, sim: SimState): string[] {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  return Object.values(sim.projects).filter((p) => p.status === 'active' && s.groupIds.includes(p.teamId) && troubled.has(p.id)).map((p) => p.id);
}


/** Where the time goes: upward wins those above and costs the groups; toward the organization, the reverse. */
function timeEffects(s: DirectorState, sim: SimState, leads: Lead[]): Effect[] {
  if (s.habits.time === 'balanced') return [];
  const t = T.time;
  const up = s.habits.time === 'upward' ? 1 : -1;
  const above = [s.executiveId, ...s.peerIds].filter((id) => sim.people[id]?.status === 'active');
  const effects: Effect[] = [...above.map((id) => value('person', id, 'trust', up * t.aboveTrust, 'director.time')), ...s.groupIds.map((g) => value('team', g, 'motivation', -up * t.groupMotivation, 'director.time'))];
  if (up < 0) for (const { id } of leads) if (id) effects.push(value('person', id, 'trust', t.seniorTrust, 'director.time'));
  return effects;
}

/** Where the time goes, the staff meetings, and the listening tour. */
function habitEffects(s: DirectorState, sim: SimState, leads: Lead[]): Effect[] {
  const effects = timeEffects(s, sim, leads);
  const meeting = T.staffMeeting[s.habits.staffMeeting];
  effects.push(energy(meeting.energy, 'director.staffMeeting'));
  for (const { id } of leads) {
    if (!id) continue;
    effects.push(value('person', id, 'trust', meeting.trust, 'director.staffMeeting'));
    s.learnedWants[id] = true;
  }
  s.surfaced = [];
  if (s.habits.listeningTour === 'quarterly' && s.groupIds.length) {
    const g = s.groupIds[s.tourRotation % s.groupIds.length]!;
    s.tourRotation += 1;
    s.visited = { groupId: g, quarter: quarterOf(s, sim) + 1 };
    s.surfaced = [{ groupId: g, week: sim.week }];
    effects.push(energy(T.tourEnergy, 'director.listeningTour'));
  }
  return effects;
}

const DRIFT = { driftShare: T.driftShare, sustains: T.sustains, leaderlessSkill: T.leaderlessSkill, wantServed: T.wantServed, wantUnserved: T.wantUnserved, leaderStressShare: T.seniorStressShare };

/** Groups drift toward what their senior managers sustain; senior managers toward their wants and their groups. */
const driftEffects = (s: DirectorState, sim: SimState, leads: Lead[]) => groupDrift(sim, leads, DRIFT, (want, stress) => served(want, s.habits, stress), 'director.drift');

/** Each senior manager calibrates their group: its delivery, raised by their leniency; ratings above delivery cost motivation. */
function calibrateGroups(s: DirectorState, sim0: SimState, log: ChangeLogEntry[]): SimState {
  const { sim, gap } = calibrateUnits(sim0, s.groupIds, s.leniency, T.calibrationMotivation, 'director.calibration', log);
  s.calibrations.push({ week: sim.week, gap });
  return sim;
}

/**
 * Ends the quarter: the habits act, the listening tour visits, each group and senior manager drift, and at a period's
 * end the survey is taken, the groups are calibrated and the senior managers rated.
 */
// @spec DIR-RECAP-001, DIR-MOMENT-006, DIR-HABIT-004, DIR-HABIT-005, DIR-HABIT-006, DIR-DRIFT-001, DIR-DRIFT-002, DIR-DRIFT-003, DIR-DRIFT-004, DIR-PLAN-001, DIR-PLAN-002
export function endQuarter(level: DirectorState, sim0: SimState): Result<{ level: DirectorState; sim: SimState; log: ChangeLogEntry[]; recap: DirectorRecap }> {
  const s = structuredClone(level);
  const start = s.quarterStart ?? snapshotQuarter(s, sim0);
  const log: ChangeLogEntry[] = [];
  let sim = settleQuarter(s, sim0, log);
  const leads = s.groupIds.map((g) => ({ unitId: g, id: leaderOf(sim, g) }));
  sim = apply(sim, [...habitEffects(s, sim, leads), ...driftEffects(s, sim, leads)], log);
  sim = apply(sim, attritionEffects(sim, s.groupIds, 'director.drift'), log);
  if (periodEndsThisQuarter(s, sim)) {
    sim = calibrateGroups(s, sim, log);
    sim = apply(sim, rateLeaders(sim, s.groupIds, s.heldEvaluations, 'director.seniorRating'), log);
    // The engagement survey, in the last quarter before the review.
    s.survey = takeSurvey(s, sim);
  }
  remember(s, sim);
  const recap = quarterRecap(s, sim, start);
  const recalled = recallUpper(s, sim);
  if (recalled) recap.changes.recalled = recalled;
  s.quarterStart = null;
  return { ok: true, level: s, sim, log, recap };
}
