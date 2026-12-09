import { TUNING as SIM_TUNING, behindScheduleProjects, overdueProjects, scheduleOf, type SimState } from '../../sim';
import { firstTeamLine, type Recalled } from '../org';
import type { PushedBy } from '../org/causes';
import { leadOf } from './core';
import { EVERYDAY_ISSUES } from './moments';
import { SENIOR_TUNING as T } from './tuning';
import type { MonthStart, SeniorState } from './types';
import { seniorView } from './view';

const schedules = (level: SeniorState, sim: SimState) => {
  const overdue = new Set(overdueProjects(sim).map((p) => p.id));
  const behind = new Set(behindScheduleProjects(sim).map((p) => p.id));
  return Object.fromEntries(
    Object.values(sim.projects)
      .filter((p) => level.teamIds.includes(p.teamId) && p.status === 'active')
      .map((p) => [p.id, scheduleOf(p.id, overdue, behind)]),
  );
};

/** What the player can see as a month begins: the managers' and teams' bands as shown, and each project's schedule. */
export function snapshotMonth(level: SeniorState, sim: SimState): MonthStart {
  const view = seniorView(level, sim);
  return {
    week: sim.week,
    managers: Object.fromEntries(view.managers.map((m) => [m.id, { motivation: m.motivation, stress: m.stress, skill: m.skill }])),
    teams: Object.fromEntries(view.teams.map((t) => [t.id, { motivation: t.motivation, stress: t.stress, attritionRisk: t.attritionRisk, headcount: t.headcount }])),
    projects: schedules(level, sim),
  };
}

export interface SeniorRecap {
  changes: {
    managers: { id: string; name: string; changes: string[]; notes: string[] }[];
    teams: { id: string; name: string; changes: string[] }[];
    heads: { teamId: string; name: string; change: number }[];
    slipped: string[];
    /** New projects the player's manager gave to teams with room, and whether by the player's rule. */
    assigned: { teamId: string; name: string; project: string; byRule?: boolean }[];
    /** Frictions the month's skip-level raised that never became moments, and whether the manager had them in hand. */
    heard?: { teamId: string; team: string; manager: string | null; text: string; inHand: boolean }[];
    /** What has become of someone from the player's first team. */
    firstTeam?: string;
    /** What came of last month's approvals. */
    followUps: string[];
    /** Projects behind or overdue when the month began that are on schedule again, with their team. */
    recovered: { name: string; team: string }[];
    /** When the standing habits took more energy than a quiet month gives back: the habits' energy line. */
    energy?: string;
    /** Frictions a skip-level raised lately that the player's answer left unsettled. */
    stillOpen?: { teamId: string; team: string; text: string; month: number; above: string | null }[];
    /** Frictions a skip-level raised that the player's answer this month settled, and who settled them: 'you', 'above' for the player's own manager, or the team manager's name (SENIOR-RECAP-014). */
    settled?: { teamId: string; team: string; text: string; by: string }[];
    /** One memory of the player's answer to a written situation that someone brought up (SENIOR-RECAP-015). */
    recalled?: Recalled;
    /** What lowered each team's motivation and raised its stress most during the month (SENIOR-RECAP-011). */
    pushedBy?: PushedBy;
  };
  routine: { habits: string[] };
}

const moved = (was: number, now: number, up: string, down: string): string[] => {
  if (now > was) return [up];
  return now < was ? [down] : [];
};

/** The energy the standing habits take in a month, by habit: oversight, 1:1s and skip-level listening. */
export function habitEnergy(s: SeniorState, sim: SimState): { habit: 'oversight' | 'oneOnOnes' | 'skipLevel'; energy: number }[] {
  const managers = s.teamIds.map((t) => leadOf(s, sim, t)).filter((id): id is string => id !== null);
  const oversight = managers.reduce((n, id) => n + ({ coaching: T.coachingEnergy, close: T.closeEnergy, handsOff: 0 } as const)[s.habits.oversight[id] ?? 'coaching'], 0);
  const oneOnOnes = managers.length * T.oneOnOnesAMonth[s.habits.oneOnOnes] * T.oneOnOneEnergy;
  const skipLevel = s.habits.skipLevel === 'monthly' && s.teamIds.length ? T.skipLevelEnergy : 0;
  return [
    { habit: 'oversight' as const, energy: oversight },
    { habit: 'oneOnOnes' as const, energy: oneOnOnes },
    { habit: 'skipLevel' as const, energy: skipLevel },
  ].filter((x) => x.energy > 0).sort((a, b) => b.energy - a.energy);
}

/** Everyday frictions a skip-level raised lately and the player's answer left unsettled, most recent first. */
// @spec SENIOR-RECAP-007
function stillOpen(level: SeniorState, sim: SimState): NonNullable<SeniorRecap['changes']['stillOpen']> {
  const out: NonNullable<SeniorRecap['changes']['stillOpen']> = [];
  for (const [teamId, records] of Object.entries(level.issues)) {
    if (!level.teamIds.includes(teamId) || !sim.teams[teamId]) continue;
    for (const [key, r] of Object.entries(records)) {
      if (r.settled || !key.startsWith('everyday:') || sim.week - r.week >= T.issueRestWeeks) continue;
      const issue = EVERYDAY_ISSUES[Number(key.slice('everyday:'.length))];
      if (!issue) continue;
      const manager = leadOf(level, sim, teamId);
      out.push({ teamId, team: sim.teams[teamId].name, text: issue.text, month: Math.floor((r.week - level.startWeek) / T.weeksPerMonth) + 1, above: issue.above && manager ? sim.people[manager]!.name : null });
    }
  }
  return out.sort((a, b) => b.month - a.month || (a.teamId < b.teamId ? -1 : 1));
}

/** Everyday frictions the player's answer settled since the month began, and who settled each: 'you', 'above', or the manager's name. */
// @spec SENIOR-RECAP-014
function settledThisMonth(level: SeniorState, sim: SimState, since: number): NonNullable<SeniorRecap['changes']['settled']> {
  const out: NonNullable<SeniorRecap['changes']['settled']> = [];
  for (const [teamId, records] of Object.entries(level.issues)) {
    if (!level.teamIds.includes(teamId) || !sim.teams[teamId]) continue;
    for (const [key, r] of Object.entries(records)) {
      if (!r.settled || r.answer === 'heard' || r.week < since || !key.startsWith('everyday:')) continue;
      const issue = EVERYDAY_ISSUES[Number(key.slice('everyday:'.length))];
      if (!issue) continue;
      const manager = leadOf(level, sim, teamId);
      const by = r.answer === 'stepIn' ? 'you' : r.answer === 'escalate' ? 'above' : manager ? sim.people[manager]!.name : 'you';
      out.push({ teamId, team: sim.teams[teamId].name, text: issue.text, by });
    }
  }
  return out.sort((a, b) => (a.teamId < b.teamId ? -1 : 1));
}

const HABIT_WORDS = { oversight: 'oversight', oneOnOnes: '1:1s', skipLevel: 'skip-levels' } as const;
const listed = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** What the standing habits took in energy this month, against what a month with no team in trouble gives back. */
function habitEnergyLine(level: SeniorState, sim: SimState): { line: string; over: boolean } | null {
  const costs = habitEnergy(level, sim);
  if (!costs.length) return null;
  const total = costs.reduce((n, c) => n + c.energy, 0);
  const back = SIM_TUNING.playerStressRecoveryPerWeek * T.weeksPerMonth;
  const margin = T.habitEnergyMargin;
  let compare = 'about as much energy as a quiet month gives back';
  if (total > back + margin) compare = 'more energy than a quiet month gives back';
  else if (total < back - margin) compare = 'less energy than a quiet month gives back';
  const line = `Your standing habits took ${compare}: ${listed(costs.map((c) => HABIT_WORDS[c.habit]))}${costs.length > 1 ? ', the most first' : ''}.`;
  return { line, over: total > back + margin };
}

/** Against the projects' schedules as the month began: what slipped, and what is on schedule again, once the month has played. */
// @spec SENIOR-RECAP-001, SENIOR-RECAP-008
export function scheduleNews(level: SeniorState, sim: SimState, before: Record<string, string>): { slipped: string[]; recovered: { name: string; team: string }[] } {
  const now = schedules(level, sim);
  const slipped = Object.entries(now)
    .filter(([id, schedule]) => schedule !== 'onSchedule' && before[id] !== schedule && before[id] !== 'overdue')
    .map(([id, schedule]) => `${sim.projects[id]!.name}${level.byRule?.includes(id) ? ', given by your rule,' : ''} is ${schedule === 'overdue' ? 'overdue' : 'behind'}`);
  const recovered = Object.entries(now)
    .filter(([id, schedule]) => schedule === 'onSchedule' && before[id] !== undefined && before[id] !== 'onSchedule')
    .map(([id]) => ({ name: sim.projects[id]!.name, team: sim.teams[sim.projects[id]!.teamId]?.name ?? '' }));
  return { slipped, recovered };
}

/** The month's recap: what changed since it began, then the routine. */
// @spec SENIOR-RECAP-001
export function monthRecap(level: SeniorState, sim: SimState, start: MonthStart): SeniorRecap {
  const view = seniorView(level, sim);
  const managers = view.managers.flatMap((m) => {
    const was = start.managers[m.id];
    const changes = was ? [...moved(was.motivation, m.motivation, 'more motivated', 'less motivated'), ...moved(was.stress, m.stress, 'more stressed', 'less stressed'), ...moved(was.skill, m.skill, 'a better manager', 'a weaker manager')] : ['started leading their team'];
    const notes = sim.people[m.id]!.history.filter((h) => h.note && h.week >= start.week).map((h) => h.note!);
    return changes.length || notes.length ? [{ id: m.id, name: m.name, changes, notes }] : [];
  });
  const teams = view.teams.flatMap((t) => {
    const was = start.teams[t.id];
    if (!was) return [{ id: t.id, name: t.name, changes: ['joined your group'] }];
    const changes = [...moved(was.motivation, t.motivation, 'more motivated', 'less motivated'), ...moved(was.stress, t.stress, 'more stressed', 'less stressed'), ...moved(was.attritionRisk, t.attritionRisk, 'more likely to lose people', 'less likely to lose people')];
    return changes.length ? [{ id: t.id, name: t.name, changes }] : [];
  });
  const heads = view.teams.flatMap((t) => {
    const was = start.teams[t.id]?.headcount;
    return was !== undefined && was !== t.headcount ? [{ teamId: t.id, name: t.name, change: t.headcount - was }] : [];
  });
  // What slipped and what recovered are told once the month has played (scheduleNews).
  const slipped: string[] = [];
  const recovered: { name: string; team: string }[] = [];
  const h = level.habits;
  const oversight = Object.values(h.oversight);
  const count = (o: string) => oversight.filter((x) => x === o).length;
  // @spec SENIOR-RECAP-006
  const energy = habitEnergyLine(level, sim);
  const habits = [
    `You coached ${count('coaching')}, kept ${count('close')} close and left ${count('handsOff')} hands-off.`,
    ...(energy ? [energy.line] : []),
    `1:1s with your managers: ${h.oneOnOnes}.`,
    ...(level.listenedTo.length ? [`You held a skip-level with ${level.listenedTo.map((t) => sim.teams[t]!.name).join(', ')}.`] : []),
    ...(level.backfills.length ? [`${level.backfills.length} ${level.backfills.length === 1 ? 'role is' : 'roles are'} waiting to be filled.`] : []),
  ];
  const followUps = (level.followUps ?? []).filter((f) => f.week === start.week).map((f) => f.text);
  // @spec SENIOR-HABIT-015
  const heard = level.heard ?? [];
  // @spec SENIOR-RECAP-009
  const month = Math.round((sim.week - level.startWeek) / T.weeksPerMonth);
  const first = month % T.formerEveryMonths === 0 ? firstTeamLine(sim, level.firstTeam, month / T.formerEveryMonths, sim.week - T.formerEveryMonths * T.weeksPerMonth) : undefined;
  return { changes: { managers, teams, heads, slipped, assigned: [], followUps, recovered, stillOpen: stillOpen(level, sim), settled: settledThisMonth(level, sim, start.week), ...(heard.length && { heard }), ...(first && { firstTeam: first.line }), ...(energy?.over && { energy: energy.line }) }, routine: { habits } };
}
