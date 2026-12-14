import type { SimState } from '../../sim';
import { firstTeamLine, lossesAhead, moved, type Recalled } from '../org';
import type { PushedBy, Slip } from '../org/causes';
import type { DirectorState, QuarterStart } from './types';
import { directorView } from './view';
import { DIRECTOR_TUNING as T } from './tuning';

/** What the player can see as a quarter begins. */
export function snapshotQuarter(level: DirectorState, sim: SimState): QuarterStart {
  const view = directorView(level, sim);
  return {
    week: sim.week,
    seniorManagers: Object.fromEntries(view.seniorManagers.map((m) => [m.id, { motivation: m.motivation, stress: m.stress, skill: m.skill }])),
    headcount: Object.fromEntries(view.groups.map((g) => [g.id, g.headcount])),
    trust: Object.fromEntries(view.upward.map((u) => [u.id, u.trust])),
    surveyQuarter: level.survey.quarter,
    moved: [],
  };
}

export interface DirectorRecap {
  changes: {
    seniorManagers: { id: string; name: string; changes: string[]; notes: string[] }[];
    survey: { quarter: number; groups: { id: string; name: string; motivation: number; stress: number }[] } | null;
    heads: { groupId: string; name: string; change: number }[];
    /** Heads a split or merge moved between groups, by name. */
    moved: { from: string; to: string; count: number; kind: 'split' | 'merge' }[];
    bets: string[];
    upward: { id: string; name: string; change: string }[];
    /** Groups expected to lose people next quarter if their risk stays where it is. */
    lossesAhead: { id: string; name: string; count: number; cause: 'motivation' | 'stress'; because?: string[] }[];
    /** What lowered each group's motivation and raised its stress most during the quarter (DIR-RECAP-017). */
    pushedBy?: PushedBy;
    /** Each late project, and what slowed it most since the last recap (DIR-RECAP-019, VP-RECAP-013). */
    slipped?: Slip[];
    /** What came of promises made for heads. */
    promises?: string[];
    /** Frictions the quarter's listening tour raised that never became moments, and whether the senior manager had them in hand. */
    heard?: { groupId: string; group: string; lead: string; text: string; inHand: boolean }[];
    /** The group credited by name at the quarter's review, its senior manager, and the group's motivation now. */
    credited?: { groupId: string; name: string; lead: string; motivation: number };
    /** A memory someone brought up. */
    recalled?: Recalled;
    /** What has become of someone from the player's first team. */
    firstTeam?: string;
  };
  routine: { habits: string[] };
}

const TIME = { organization: 'Your time went to your organization.', balanced: 'Your time was split between your organization and the room above.', upward: 'Your time went to your executive and peers.' } as const;

/** The quarter's recap: what changed since it began, then the routine. */
// @spec DIR-RECAP-001, DIR-RECAP-005
export function quarterRecap(level: DirectorState, sim: SimState, start: QuarterStart): DirectorRecap {
  const view = directorView(level, sim);
  const seniorManagers = view.seniorManagers.flatMap((m) => {
    const was = start.seniorManagers[m.id];
    const changes = was ? [...moved(was.motivation, m.motivation, 'more motivated', 'less motivated'), ...moved(was.stress, m.stress, 'more stressed', 'less stressed'), ...moved(was.skill, m.skill, 'a better leader', 'a weaker leader')] : ['started leading their group'];
    const notes = sim.people[m.id]!.history.filter((h) => h.note && h.week >= start.week).map((h) => h.note!);
    return changes.length || notes.length ? [{ id: m.id, name: m.name, changes, notes }] : [];
  });
  const survey = level.survey.quarter !== start.surveyQuarter ? { quarter: level.survey.quarter, groups: view.groups.map((g) => ({ id: g.id, name: g.name, motivation: g.motivation, stress: g.stress })) } : null;
  // Heads moved by a split or merge are reported as moved, not as leaving one group and joining another.
  // @spec DIR-RECAP-002
  const moves = start.moved ?? [];
  const net = (g: string) => moves.reduce((n, m) => n + (m.to === g ? m.count : 0) - (m.from === g ? m.count : 0), 0);
  const heads = view.groups.flatMap((g) => {
    const was = start.headcount[g.id];
    const change = was === undefined ? 0 : g.headcount - was - net(g.id);
    return change !== 0 ? [{ groupId: g.id, name: g.name, change }] : [];
  });
  const reorganized = moves.map((m) => ({ from: m.fromName, to: m.toName, count: m.count, kind: m.kind }));
  // What is behind is asked after the quarter has played (DIR-RECAP-021).
  const bets = level.betResults.filter((r) => r.week >= start.week).map((r) => `${sim.projects[r.projectId]?.name ?? 'A bet'} ${r.landed ? 'landed' : r.late ? 'shipped too late to land' : 'failed'}${r.leadId && sim.people[r.leadId] ? ` under ${sim.people[r.leadId]!.name}` : ''}`);
  const upward = view.upward.flatMap((u) => {
    const was = start.trust[u.id];
    if (was === undefined || was === u.trust) return [];
    return [{ id: u.id, name: u.name, change: u.trust > was ? 'trusts you more' : 'trusts you less' }];
  });
  const h = level.habits;
  const habits = [
    TIME[h.time],
    `Staff meetings: ${h.staffMeeting}.`,
    ...(level.visited ? [`Your listening tour visited ${sim.teams[level.visited.groupId]?.name ?? 'a group'}.`] : []),
    ...(level.routineSaid ? [level.routineSaid] : []),
    // @spec DIR-HEAD-012
    ...(level.routineAsks?.length ? [`Every ask for heads was covered: ${level.routineAsks.map((a) => `${sim.people[a.leadId]?.name ?? 'a senior manager'} ${a.size}`).join(', ')}.`] : []),
  ];
  // @spec DIR-RECAP-008
  const quarter = Math.round((sim.week - level.startWeek) / T.weeksPerQuarter);
  const first = quarter % T.formerEveryQuarters === 0 ? firstTeamLine(sim, level.firstTeam, quarter / T.formerEveryQuarters, sim.week - T.formerEveryQuarters * T.weeksPerQuarter) : undefined;
  // @spec DIR-RECAP-010
  const g = level.credited && view.groups.find((x) => x.id === level.credited!.groupId);
  const credited = g && { groupId: g.id, name: g.name, lead: sim.people[level.credited!.leadId]?.name ?? 'Its senior manager', motivation: g.motivation };
  return { changes: { seniorManagers, survey, heads, moved: reorganized, bets, upward, ...(first && { firstTeam: first.line }), ...(credited && { credited }), lossesAhead: lossesAhead(sim, level.groupIds, T.weeksPerQuarter), ...(level.promisesTold?.length && { promises: level.promisesTold }), ...(level.heard?.length && { heard: level.heard }) }, routine: { habits } };
}

/**
 * The bets behind or overdue as the quarter's advance left them, asked after it: told as the quarter ended, before it
 * was played, a bet that caught up or finished read as behind beside its own card.
 */
// @spec DIR-RECAP-021
export function betsBehind(level: DirectorState, sim: SimState): string[] {
  return directorView(level, sim)
    .bets.filter((b) => !b.done && b.schedule !== 'onSchedule')
    .map((b) => `${b.name}${b.lead ? `, which ${b.lead} leads,` : ''} is ${b.schedule === 'overdue' ? 'overdue' : 'behind'}`);
}
