import type { LineState } from '../line-manager';
import type { CareerLevel } from '../../loop/types';
import { shown, type SimState } from '../../sim';
import { RATINGS } from '../../sim';
import { casesLine } from './cases';
import { acceptRemaining, calibrateTeam, overCurveLine, settleCurve, type CalibrationMove } from './calibration';
import { handoverChoices, takeOver } from './handover';
import { setSeniorHabit, endMonth } from './month';
import { beginMonth, chooseSenior } from './moments';
import { SENIOR_LEVEL, afterAdvanceSenior, assessSenior, seniorScorecard } from './review';
import type { SeniorState } from './types';
import { seniorView } from './view';
import { withUsualAnswers } from '../org/usual';
import { band } from '../line-manager';
import { SENIOR_TUNING } from './tuning';
import { withCauses } from '../org/causes';

type Choose = ReturnType<CareerLevel<SeniorState>['choose']>;

/** Whether a moment can still be answered: what it is about is still there for its choices to act on. */
function answerable(level: SeniorState, sim: SimState, m: SeniorState['moments'][number]): boolean {
  if (m.status !== 'open') return false;
  const team = m.teamId ? sim.teams[m.teamId] : undefined;
  // @spec SENIOR-MOMENT-028
  // A request a team's manager raised lapses when the team no longer has one: nobody is left to ask.
  const led = (id: string | undefined) => id !== undefined && sim.teams[id]?.leader != null;
  if ((m.kind === 'approval' || m.kind === 'staffing' || m.kind === 'escalation') && !led(m.teamId)) return false;
  if (m.kind === 'dispute' && !(led(m.teamId) && led(m.otherTeamId))) return false;
  switch (m.kind) {
    case 'approval': {
      const r = team?.aggregate?.ratings;
      return m.detail === 'promote' ? (r?.exceeds ?? 0) > 0 : (team?.aggregate?.headcount ?? 0) > 1;
    }
    case 'dispute':
      return [m.projectId, m.otherProjectId].every((id) => sim.projects[id!]?.status === 'active');
    case 'finalEvaluation':
      return sim.people[m.managerId!]?.status === 'active';
    case 'replaceManager':
      return team?.leader === null;
    case 'staffing':
      return (sim.teams[m.otherTeamId!]?.aggregate?.headcount ?? 0) > 1;
    default:
      return true;
  }
}

/**
 * Settles a calibration moment as a whole: each team's moves from `settle:{…}`, any team it leaves out as proposed; with
 * `settle+argue:` or `settle+trim:`, the room's question answered too, should the settlement stand over the curve.
 */
// @spec SENIOR-CAL-012
function settle(level: SeniorState, sim: SimState, momentId: string, json: string, then?: 'argue' | 'trim'): Choose {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'calibration moves must be JSON' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false, error: 'calibration moves must name teams' };
  const moment = level.moments.find((m) => m.id === momentId && m.kind === 'calibration');
  if (!moment) return { ok: false, error: `moment ${momentId} is not a calibration` };
  const teams = new Set(moment.calibration!.map((c) => c.teamId));
  let l = level;
  let s = sim;
  const log = [];
  for (const [teamId, moves] of Object.entries(parsed as Record<string, unknown>)) {
    if (!teams.has(teamId)) return { ok: false, error: `${teamId} is not in the calibration` };
    if (!Array.isArray(moves) || !moves.every((m) => typeof m === 'object' && m !== null && RATINGS.includes((m as CalibrationMove).from))) return { ok: false, error: `the moves for ${teamId} are not a list of moves` };
    const r = calibrateTeam(l, s, momentId, teamId, moves as CalibrationMove[]);
    if (!r.ok) return r;
    l = r.level;
    s = r.sim;
    log.push(...r.log);
  }
  const rest = acceptRemaining(l, s, momentId);
  if (!rest.ok) return rest;
  const over = overCurveLine(rest.level, momentId);
  if (over && then) {
    const room = settleCurve(rest.level, rest.sim, momentId, then);
    if (!room.ok) return room;
    return { ok: true, level: room.level, sim: room.sim, log: [...log, ...rest.log, ...room.log], reaction: `Each team is settled.${over} ${room.reaction}` };
  }
  return { ok: true, level: rest.level, sim: rest.sim, log: [...log, ...rest.log], reaction: over ? `Each team is settled.${over}` : `Calibration is done. Each manager takes the ratings back to their team.${casesLine(rest.level.moments.find((x) => x.id === momentId)!.calibration!)}` };
}

/** The senior manager level as the turn loop sees it. */
// @spec SENIOR-CONTRACT-001
const seniorMonths: CareerLevel<SeniorState> = {
  params: SENIOR_LEVEL,
  habitNames: { 'senior.oversight': 'Oversight', 'senior.oneOnOnes': '1:1s with your managers', 'senior.skipLevel': 'Skip-level listening' },
  start() {
    throw new Error('the senior manager level is reached by promotion, not started');
  },
  beginWeek: beginMonth,
  // @spec SENIOR-CAL-020
  moments: (level, sim) => level.moments.filter((m) => !m.quiet).map((m) => ({ id: m.id, day: m.week * 5 + m.day, time: m.time, open: answerable(level, sim, m), title: m.title })),
  plan(level, sim, command) {
    if (typeof command !== 'object' || command === null || Array.isArray(command)) return { ok: false, error: 'a planning command must be an object' };
    const { kind, ...habit } = command as { kind?: unknown };
    if (kind !== 'habit') return { ok: false, error: `unknown planning command ${shown(kind)}` };
    return setSeniorHabit(level, sim, habit);
  },
  choose(level, sim, momentId, choiceId) {
    if (typeof choiceId === 'string' && choiceId.startsWith('settle:')) return settle(level, sim, momentId, choiceId.slice('settle:'.length));
    for (const then of ['argue', 'trim'] as const) {
      const prefix = `settle+${then}:`;
      if (typeof choiceId === 'string' && choiceId.startsWith(prefix)) return settle(level, sim, momentId, choiceId.slice(prefix.length), then);
    }
    return chooseSenior(level, sim, momentId, choiceId);
  },
  endWeek: endMonth,
  afterAdvance: afterAdvanceSenior,
  scorecard: seniorScorecard,
  assess: assessSenior,
  view: seniorView,
  // @spec SENIOR-CONTRACT-002
  situationFacts: (level) => ({ oversight: { ...level.habits.oversight } }),
  handoverChoices: (previous, sim) => handoverChoices(previous as LineState, sim),
  takeOver: (previous, sim, choice) => takeOver(previous as LineState, sim, choice),
};

/** What the recap names as moving a team toward losing people, by the action or rule that moved it. */
const SENIOR_CAUSES: Record<string, string> = {
  'senior.drift': 'how its manager runs it',
  'senior.dispute': 'how you settled a dispute',
  'senior.coach': 'how you coached its manager',
  'senior.newWork': 'the new work it took on',
  'senior.assigned': 'the new work it was given',
  'senior.approval': 'how its approvals went',
  'senior.stepIn': 'your stepping in',
  'senior.letThem': 'leaving its manager to it',
  'senior.escalate': 'what you escalated',
  'senior.staffing': 'its staffing',
  'senior.backfill': 'a backfill',
  'senior.oversight': 'how closely you oversee its manager',
  'senior.oneOnOnes': 'your 1:1s with its manager',
  'senior.skipLevel': 'your skip-levels',
  'senior.replaceManager': 'a new manager',
  'senior.restructuring': 'the restructuring',
  'senior.calibration': 'how calibration went',
  'senior.calibrationPrep': 'how its ratings were drafted',
  'senior.managerRating': 'its manager’s rating',
  'senior.handover': 'the handover',
  'senior.stay': 'a stay conversation',
  'senior.finalEvaluation': 'a final evaluation',
};

/** The senior manager level with usual answers for its recurring cards. */
// @spec SENIOR-USUAL-001, SENIOR-USUAL-002, SENIOR-USUAL-006, SENIOR-USUAL-007
export const seniorManagerLevel: CareerLevel<SeniorState> = withUsualAnswers(withCauses(seniorMonths, { units: (l) => l.teamIds, words: SENIOR_CAUSES, leader: 'senior.drift' }), {
  cards: {
    approval: { name: 'Approval requests' },
    calibrationPrep: { name: 'Ratings being drafted' },
    newWork: { name: 'New work for the group', answers: { give: 'Give it to the team with nothing on' } },
    surfaced: { name: 'What a skip-level told you', answers: { coach: 'Raise it with the manager and coach them', stepIn: 'Fix it yourself', letThem: 'Leave it with the manager' } },
  },
  // Whether a strained team takes on more is the decision new work exists for: giving it to that team is never usual.
  offered(level, sim, moment) {
    // A friction that came back after the player's own answer did not hold is the decision that card exists for.
    if (level.moments.find((m) => m.id === moment.id)?.cameBack) return [];
    const teamId = level.moments.find((m) => m.id === moment.id)?.teamId;
    const stress = teamId ? sim.teams[teamId]?.aggregate?.stress : undefined;
    const strained = moment.kind === 'newWork' && stress !== undefined && band(stress) >= SENIOR_TUNING.strainedBand;
    return strained ? moment.choices.filter((c) => c.id !== 'give') : moment.choices;
  },
});
