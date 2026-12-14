import type { SeniorState } from '../senior-manager';
import type { CareerLevel } from '../../loop/types';
import { shown, type SimState } from '../../sim';
import { standing } from './asks';
import { leaderOf } from './core';
import { handoverChoices, takeOver } from './handover';
import { beginQuarter, chooseDirector, stillSlipping } from './moments';
import { endQuarter, setDirectorHabit } from './quarter';
import { DIRECTOR_LEVEL, afterAdvanceDirector, assessDirector, directorScorecard } from './review';
import type { DirectorMoment, DirectorState } from './types';
import { directorView, reviewChoices } from './view';
import { withUsualAnswers } from '../org/usual';
import { withCauses } from '../org/causes';
import { DIRECTOR_TUNING } from './tuning';

/** Whether a moment can still be answered: what it is about is still there for its choices to act on. */
function answerable(level: DirectorState, sim: SimState, m: DirectorMoment): boolean {
  if (m.status !== 'open') return false;
  const person = m.personId ? sim.people[m.personId] : undefined;
  const group = m.groupId ? sim.teams[m.groupId] : undefined;
  switch (m.kind) {
    case 'finalEvaluation':
    case 'peerAsk':
      return person?.status === 'active' && (m.kind !== 'peerAsk' || group !== undefined);
    case 'surfaced':
      return person?.status === 'active' && group !== undefined && leaderOf(sim, m.groupId!) === m.personId;
    // @spec DIR-MOMENT-023
    case 'trouble':
      return person?.status === 'active' && group !== undefined && leaderOf(sim, m.groupId!) === m.personId && (m.trouble !== 'behind' || stillSlipping(sim, m.groupId!));
    // @spec DIR-HEAD-017
    case 'headcount':
      return standing(sim, m.asks).length > 0;
    case 'newSenior':
      return group !== undefined && leaderOf(sim, m.groupId!) === null && level.arriving[m.groupId!] === undefined;
    case 'orgDesign':
      return group !== undefined && level.groupIds.includes(m.groupId!);
    default:
      return true;
  }
}

/** The director level as the turn loop sees it. */
// @spec DIR-CONTRACT-001, DIR-STATE-001
const directorQuarters: CareerLevel<DirectorState> = {
  params: DIRECTOR_LEVEL,
  habitNames: { 'director.time': 'Where your time goes', 'director.staffMeeting': 'Staff meeting', 'director.listeningTour': 'Listening tour' },
  start() {
    throw new Error('the director level is reached by promotion, not started');
  },
  beginWeek: beginQuarter,
  moments: (level, sim) => level.moments.map((m) => ({ id: m.id, day: m.week * 5 + m.day, time: m.time, open: answerable(level, sim, m), title: m.title })),
  plan(level, sim, command) {
    if (typeof command !== 'object' || command === null || Array.isArray(command)) return { ok: false, error: 'a planning command must be an object' };
    const { kind, ...habit } = command as { kind?: unknown };
    if (kind !== 'habit') return { ok: false, error: `unknown planning command ${shown(kind)}` };
    return setDirectorHabit(level, sim, habit);
  },
  choose: chooseDirector,
  endWeek: endQuarter,
  afterAdvance: afterAdvanceDirector,
  scorecard: directorScorecard,
  assess: assessDirector,
  view: directorView,
  handoverChoices: (previous, sim) => handoverChoices(previous as SeniorState, sim),
  takeOver: (previous, sim, choice) => takeOver(previous as SeniorState, sim, choice),
};

/** The director level with a usual answer for the quarterly review, offered only while the review offers it. */
// @spec DIR-USUAL-001
/** What the recap names as pushing a group toward losing people, by the action or rule that moved it. */
const DIRECTOR_CAUSES: Record<string, string> = {
  'director.drift': 'how its senior manager runs it',
  'director.calibration': 'how calibration went',
  'director.headcount': 'new heads settling in',
  'director.bets': 'the bets it carries',
  'director.trouble': 'how you answered its trouble',
  'director.peer': 'what you agreed with peers',
  'director.time': 'where your time went',
  'director.review': 'how you presented the quarter',
  'director.orgDesign': 'the reorganization',
  'director.newSenior': 'a new senior manager',
  'director.staffMeeting': 'your staff meetings',
  'director.listeningTour': 'your listening tour',
  'director.seniorRating': 'its senior manager’s rating',
  'director.stay': 'a stay conversation',
  'director.finalEvaluation': 'a final evaluation',
};

export const directorLevel: CareerLevel<DirectorState> = withUsualAnswers(withCauses(directorQuarters, { units: (l) => l.groupIds, words: DIRECTOR_CAUSES, leader: 'director.drift', slips: true, farLateWeeks: DIRECTOR_TUNING.trouble.replanWeeks }), {
  cards: {
    review: { name: 'The quarterly review' },
    // @spec DIR-USUAL-002
    surfaced: { name: 'What a listening tour told you', answers: { coach: 'Coach them through it', decide: 'Take it on yourself' } },
  },
  // A friction that came back after the player's own answer did not hold is theirs again, and replacing someone is never done by rule.
  offered(level, sim, m) {
    if (m.kind === 'review') return reviewChoices(level, sim);
    if (m.kind !== 'surfaced') return m.choices;
    return level.moments.find((x) => x.id === m.id)?.cameBack ? [] : m.choices.filter((c) => c.id !== 'replace');
  },
});
