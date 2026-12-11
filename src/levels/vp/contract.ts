import type { DirectorState } from '../director';
import type { CareerLevel } from '../../loop/types';
import { leaderOf } from '../org';
import { shown, type SimState } from '../../sim';
import { setVpHabit } from './core';
import { VP_TUNING } from './tuning';
import { goalViews } from './goals';
import { handoverChoices, takeOver } from './handover';
import { beginQuarter, chooseVp, offeredNow } from './moments';
import { endQuarter } from './quarter';
import { VP_LEVEL, afterAdvanceVp, assessVp, vpScorecard } from './review';
import type { VpMoment, VpState } from './types';
import { vpView } from './view';
import { withUsualAnswers } from '../org/usual';
import { withCauses } from '../org/causes';
import { withTrustCauses } from './trust';

/** Whether a moment can still be answered: what it is about is still there for its choices to act on. */
function answerable(level: VpState, sim: SimState, m: VpMoment): boolean {
  if (m.status !== 'open') return false;
  const active = (id?: string) => id !== undefined && sim.people[id]?.status === 'active';
  switch (m.kind) {
    case 'finalEvaluation':
    case 'dispute':
    case 'peerAsk':
      return active(m.personId);
    case 'leaving':
      return active(m.personId) && sim.teams[m.divisionId!] !== undefined && sim.people[m.personId!]!.teamId === m.divisionId;
    case 'odds':
      return active(m.personId) && active(m.otherId) && sim.people[m.personId!]!.teamId !== null && sim.people[m.otherId!]!.teamId !== null;
    case 'newDirector':
      return sim.teams[m.divisionId!] !== undefined && leaderOf(sim, m.divisionId!) === null && level.arriving[m.divisionId!] === undefined;
    default:
      return true;
  }
}

/** The VP level as the turn loop sees it. */
// @spec VP-CONTRACT-001, VP-STATE-001, VP-VIS-005, VP-GOAL-002
const vpQuarters: CareerLevel<VpState> = {
  params: VP_LEVEL,
  habitNames: { 'vp.firstTeam': 'Your first team', 'vp.directors': 'How you lead your directors' },
  start() {
    throw new Error('the VP level is reached by promotion, not started');
  },
  beginWeek: beginQuarter,
  moments: (level, sim) => level.moments.map((m) => ({ id: m.id, day: m.week * 5 + m.day, time: m.time, open: answerable(level, sim, m), title: m.title })),
  plan(level, sim, command) {
    if (typeof command !== 'object' || command === null || Array.isArray(command)) return { ok: false, error: 'a planning command must be an object' };
    const { kind, ...habit } = command as { kind?: unknown };
    if (kind !== 'habit') return { ok: false, error: `unknown planning command ${shown(kind)}` };
    return setVpHabit(level, sim, habit);
  },
  choose: chooseVp,
  endWeek: endQuarter,
  afterAdvance: afterAdvanceVp,
  scorecard: vpScorecard,
  assess: assessVp,
  view: (level, sim) => vpView(level, sim, goalViews(level, sim)),
  handoverChoices: (previous, sim) => handoverChoices(previous as DirectorState, sim),
  takeOver: (previous, sim, choice) => takeOver(previous as DirectorState, sim, choice),
};

/** The VP level with a usual answer for leadership disputes, whichever peer they are with. */
// @spec VP-USUAL-001
/** What the recap names as pushing a division toward losing people, by the action or rule that moved it. */
const VP_CAUSES: Record<string, string> = {
  'vp.drift': 'how its director runs it',
  'vp.calibration': 'how calibration went',
  'vp.headcount': 'new heads settling in',
  // How the player cut decides how far motivation falls, so the recap names the choice, not the company's ask.
  'vp.cuts': 'how the cuts were made',
  'vp.priority': 'carrying the company priority',
  'vp.allHands': 'the all-hands',
  'vp.planning': 'annual planning',
  'vp.directors': 'how closely you review its director',
  'vp.firstTeam': 'which team you put first',
  'vp.dispute': 'leadership disputes',
  'vp.odds': 'directors at odds',
  'vp.leaving': 'what you did about its people leaving',
  'vp.peerAsk': 'people lent to a peer',
  'vp.newDirector': 'a new director',
  'vp.directorRating': 'its director’s rating',
  'vp.stay': 'a stay conversation',
  'vp.finalEvaluation': 'a final evaluation',
};

export const vpLevel: CareerLevel<VpState> = withUsualAnswers(withCauses(withTrustCauses(vpQuarters), { units: (l) => l.divisionIds, words: VP_CAUSES, leader: 'vp.drift', slips: true, farLateWeeks: VP_TUNING.farLateWeeks }), {
  cards: {
    dispute: { name: 'Leadership disputes', answers: { company: 'Settle it on what the company needs', function: 'Side with your function', trade: 'Broker a trade' } },
    // @spec VP-USUAL-002
    allHands: { name: 'The all-hands', answers: { plain: 'Thank the whole function', truth: 'Tell them what is hard', celebrate: 'Celebrate the wins', short: 'Keep it short' } },
  },
  // The all-hands offers what the quarter holds: a usual answer for a quiet quarter is not among a hard quarter's choices.
  offered: (level, sim, moment) => offeredNow(level, sim, moment as VpMoment),
});
