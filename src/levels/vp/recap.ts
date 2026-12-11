import { firstTeamLine, lossesAhead, moved, type Recalled } from '../org';
import type { PushedBy, Slip } from '../org/causes';
import { VP_TUNING as T } from './tuning';
import type { SimState } from '../../sim';
import { goalViews } from './goals';
import type { VpQuarterStart, VpState } from './types';
import { vpView } from './view';

/** What the player can see as a quarter begins. */
export function snapshotQuarter(level: VpState, sim: SimState): VpQuarterStart {
  const view = vpView(level, sim);
  return {
    week: sim.week,
    directors: Object.fromEntries(view.directors.map((m) => [m.id, { motivation: m.motivation, stress: m.stress, skill: m.skill }])),
    headcount: Object.fromEntries(view.divisions.map((g) => [g.id, g.headcount])),
    trust: Object.fromEntries(view.leadership.map((u) => [u.id, u.trust])),
    surveyQuarter: level.survey.quarter,
  };
}

export interface VpRecap {
  changes: {
    directors: { id: string; name: string; changes: string[]; notes: string[] }[];
    survey: { quarter: number; divisions: { id: string; name: string; motivation: number; stress: number }[] } | null;
    /** Heads who joined or left, apart from cuts. */
    heads: { divisionId: string; name: string; change: number }[];
    cut: number;
    priority: string[];
    /** What peers did about what they owed. */
    peers?: string[];
    /** What the CEO made of promises they heard of. */
    promises?: string[];
    leadership: { id: string; name: string; change: string; because?: string[] }[];
    /** What came of what was said at an all-hands: the division named this quarter, or an earlier one come back. */
    hands?: { named?: { divisionId: string; name: string; motivation: number }; cameBack?: NonNullable<VpState['cameBack']> };
    /** Divisions expected to lose people next quarter if their risk stays where it is. */
    lossesAhead: { id: string; name: string; count: number; cause: 'motivation' | 'stress'; because?: string[] }[];
    /** What lowered each division's motivation and raised its stress most during the quarter (VP-RECAP-011). */
    pushedBy?: PushedBy;
    /** Each late project, and what slowed it most since the last recap (DIR-RECAP-019, VP-RECAP-013). */
    slipped?: Slip[];
    /** A memory someone brought up. */
    recalled?: Recalled;
    /** What has become of someone from the player's first team. */
    firstTeam?: string;
  };
  routine: { habits: string[] };
}

const FIRST_TEAM = { function: 'You put your function first.', leadership: 'You put the leadership team first.' } as const;
const DIRECTORS = { stepBack: 'You set direction and gave your directors room.', review: 'You reviewed your directors’ plans closely.' } as const;

/** How many of the year's heads have arrived, and that the rest arrive by the year's end, since all of them do. */
// @spec VP-RECAP-015
const yearHeads = (y: { arrived: number; given: number }) => `${y.arrived} of the year's ${y.given} new heads have arrived${y.arrived < y.given ? `; the other ${y.given - y.arrived} arrive by the year's end` : ''}.`;

/** The quarter's recap: what changed since it began, then the routine. */
// @spec VP-RECAP-001, VP-CUT-005, VP-RECAP-004
export function quarterRecap(level: VpState, sim: SimState, start: VpQuarterStart): VpRecap {
  const view = vpView(level, sim, goalViews(level, sim));
  const directors = view.directors.flatMap((m) => {
    const was = start.directors[m.id];
    const changes = was ? [...moved(was.motivation, m.motivation, 'more motivated', 'less motivated'), ...moved(was.stress, m.stress, 'more stressed', 'less stressed'), ...moved(was.skill, m.skill, 'a better leader', 'a weaker leader')] : ['started leading their division'];
    const notes = sim.people[m.id]!.history.filter((h) => h.note && h.week >= start.week).map((h) => h.note!);
    return changes.length || notes.length ? [{ id: m.id, name: m.name, changes, notes }] : [];
  });
  const survey = level.survey.quarter !== start.surveyQuarter ? { quarter: level.survey.quarter, divisions: view.divisions.map((g) => ({ id: g.id, name: g.name, motivation: g.motivation, stress: g.stress })) } : null;
  const cutThisQuarter = level.cutHeads.filter((c) => c.week >= start.week);
  const cut = cutThisQuarter.reduce((n, c) => n + c.count, 0);
  const cutBy = (g: string) => cutThisQuarter.reduce((n, c) => n + (c.divisions[g] ?? 0), 0);
  const heads = view.divisions.flatMap((g) => {
    const was = start.headcount[g.id];
    const change = was === undefined ? 0 : g.headcount - was + cutBy(g.id);
    return change !== 0 ? [{ divisionId: g.id, name: g.name, change }] : [];
  });
  // What landed or failed is told once the quarter has played (VP-RECAP-009).
  const late = view.plan.priority?.schedule === 'onSchedule' ? null : view.plan.priority;
  const priority = late ? [`${late.name}${late.lead ? `, which ${late.lead} leads,` : ''} is ${late.schedule === 'overdue' ? 'overdue' : 'behind'}`] : [];
  const leadership = view.leadership.flatMap((u) => {
    const was = start.trust[u.id];
    if (was === undefined || was === u.trust) return [];
    return [{ id: u.id, name: u.name, change: u.trust > was ? 'trusts you more' : 'trusts you less' }];
  });
  const habits = [FIRST_TEAM[level.habits.firstTeam], DIRECTORS[level.habits.directors], ...(level.year ? [yearHeads(level.year)] : []), ...(level.routineHands ? [level.routineHands] : [])];
  // @spec VP-HANDS-012
  const n = view.divisions.find((g) => g.id === level.named);
  const hands = n || level.cameBack ? { ...(n && { named: { divisionId: n.id, name: n.name, motivation: n.motivation } }), ...(level.cameBack && { cameBack: level.cameBack }) } : undefined;
  // @spec VP-RECAP-006
  const quarter = Math.round((sim.week - level.startWeek) / T.weeksPerQuarter);
  const first = quarter % T.formerEveryQuarters === 0 ? firstTeamLine(sim, level.firstTeam, quarter / T.formerEveryQuarters, sim.week - T.formerEveryQuarters * T.weeksPerQuarter) : undefined;
  return { changes: { directors, survey, heads, cut, priority, leadership, lossesAhead: lossesAhead(sim, level.divisionIds, T.weeksPerQuarter), ...(hands && { hands }), ...(level.promisesTold?.length && { promises: level.promisesTold }), ...(level.peersTold?.length && { peers: level.peersTold }), ...(first && { firstTeam: first.line }) }, routine: { habits } };
}
