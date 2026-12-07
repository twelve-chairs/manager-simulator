import { LINE_TUNING, band } from '../line-manager';
import { promiseHolds } from './wants';
import { leaderOf, memoryOf } from '../org';
import { behindScheduleProjects, byId, overdueProjects, percentDone, scheduleOf, type Rating, type Schedule, type SimState } from '../../sim';
import { askViewsOf, backChoices, promisesSettled, type AskView, type BetFit, type BetLeadView, type ChampionView } from '../director';
import { accountOf } from './peers';
import { askState, cutVoices, priorityChampion, priorityFit, seen, yearStanding } from './leads';
import { VP_TUNING as T } from './tuning';
import type { VpMoment, VpState } from './types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Whether the quarter so far holds hard news: a cut, a priority that failed as the last quarter ended, or a strained division. */
export function hardNews(s: VpState, sim: SimState, since: number): boolean {
  return s.cutHeads.some((c) => c.week >= since) || s.priorityResults.some((r) => r.week >= since - T.weeksPerQuarter && !r.landed) || strained(s, sim).length > 0;
}

const strained = (s: VpState, sim: SimState) => s.divisionIds.filter((g) => sim.teams[g] && band(sim.teams[g].aggregate!.stress) >= 3);

/** The divisions strained as a quarter ends, whose strain the function has heard about. */
export const strainedDivisions = strained;

const quarterStartWeek = (s: VpState, sim: SimState) => sim.week - ((sim.week - s.startWeek) % T.weeksPerQuarter);

/** Hard news the function has not been told, in words; null when there is none. */
// @spec VP-HANDS-001, VP-HANDS-008
export function untoldNews(s: VpState, sim: SimState, cutsAsked = s.moments.some((m) => m.kind === 'cuts')): string | null {
  const since = quarterStartWeek(s, sim);
  if (cutsAsked || s.cutHeads.some((c) => c.week >= since)) return 'the cuts came';
  // A priority is settled once its quarter has played, after its all-hands, so the one before this quarter's is still untold.
  const failed = s.priorityResults.find((r) => r.week >= since - T.weeksPerQuarter && !r.landed);
  if (failed) return `${sim.projects[failed.projectId]?.name ?? 'the company priority'} failed`;
  const known = new Set(s.strainKnown ?? []);
  const g = strained(s, sim).find((x) => !known.has(x));
  return g ? `${sim.teams[g]!.name} came under strain` : null;
}

/** The hard news of the quarter, in words: what `hardNews` finds. */
export function newsWords(s: VpState, sim: SimState, since: number): string {
  if (s.cutHeads.some((c) => c.week >= since)) return 'the cuts came';
  const failed = s.priorityResults.find((r) => r.week >= since - T.weeksPerQuarter && !r.landed);
  if (failed) return `${sim.projects[failed.projectId]?.name ?? 'the company priority'} failed`;
  const g = strained(s, sim)[0];
  return `${g ? sim.teams[g]!.name : 'a division'} was strained`;
}

/**
 * The divisions that shipped in the quarter just played, with what. The all-hands comes before this quarter's own
 * work, and a completion is stamped with the start of the quarter it shipped in, so what a division shipped since the
 * last all-hands is stamped with the quarter before this one.
 */
export function shippedLastQuarter(s: VpState, sim: SimState): { divisionId: string; projectId: string }[] {
  const since = quarterStartWeek(s, sim);
  return s.divisionIds.filter((g) => sim.teams[g]).flatMap((g) => {
    const done = Object.entries(s.completions).find(([id, week]) => week >= since - T.weeksPerQuarter && week < since && sim.projects[id]?.teamId === g);
    return done ? [{ divisionId: g, projectId: done[0] }] : [];
  });
}

/** The all-hands' choices in a quarter that holds hard news. */
export const ALL_HANDS_CHOICES = [{ id: 'truth', label: 'Tell them what is hard, and the plan' }, { id: 'celebrate', label: 'Celebrate the wins' }, { id: 'short', label: 'Keep it short' }];

/** Thanking the function as a whole, the honest answer when no division shipped anything worth naming. */
// @spec VP-HANDS-007
export const THANK_ALL = { id: 'plain', label: 'Thank the whole function for the quarter, naming no division: nobody is passed over' };

/**
 * The all-hands' choices as the quarter stands now: with no hard news to tell, putting one division's work in front of
 * the function takes the place of telling them what is hard, for a division that shipped something in the quarter
 * just played; offered for every division every quarter, the spotlight became a rotation of names.
 */
// @spec VP-HANDS-005
export function allHandsChoices(s: VpState, sim: SimState): { id: string; label: string }[] {
  if (untoldNews(s, sim)) return ALL_HANDS_CHOICES;
  const shipped = shippedLastQuarter(s, sim);
  const spotlights = shipped.map(({ divisionId: g, projectId }) => {
    const lead = leaderOf(sim, g);
    const others = shipped.flatMap((x) => (x.divisionId !== g ? [leaderOf(sim, x.divisionId)] : [])).flatMap((id) => (id ? [sim.people[id]!.name] : []));
    const gains = `its people are more motivated${lead ? `, and ${sim.people[lead]!.name} trusts you more` : ''}`;
    const notice = others.length ? `; ${others.join(' and ')} shipped too, and ${others.length === 1 ? 'notices' : 'notice'}` : '';
    return { id: `spotlight:${g}`, label: `Put ${sim.teams[g]!.name}'s work in front of everyone, for shipping ${sim.projects[projectId]!.name}: ${gains}${notice}` };
  });
  return [...spotlights, THANK_ALL, { id: 'celebrate', label: 'Celebrate the wins: every division is more motivated now, and it falls further if hard news comes later this year' }, { id: 'short', label: 'Keep it short' }];
}

/** What the all-hands tells the function: the company priority's progress and the cuts still to come, as they stand now. */
// @spec VP-HANDS-001
export function allHandsText(s: VpState, sim: SimState): string {
  const pr = s.priority ? sim.projects[s.priority.projectId] : undefined;
  const priority = pr ? ` The company priority, ${pr.name}, is ${percentDone(pr)}% done.` : '';
  const cuts = s.cut.waves.length ? ` ${plural(s.cut.waves.reduce((a, b) => a + b, 0), 'more head goes', 'more heads go')} in the cuts still to come.` : '';
  return `The whole function gathers for the end of the quarter.${priority}${cuts}${lastTime(s, sim)}`;
}

/** What the player told the function last time, so each all-hands remembers the one before. */
// @spec VP-HANDS-010
function lastTime(s: VpState, sim: SimState): string {
  const l = s.lastHands;
  if (!l) return '';
  const said: Record<string, string> = { truth: 'told them what was hard', celebrate: 'celebrated the wins', plain: 'thanked everyone', short: 'kept it short' };
  const what = l.divisionId ? `put ${sim.teams[l.divisionId]?.name ?? 'one division'}'s work in front of everyone` : said[l.choice];
  return what ? ` Last time, in quarter ${l.quarter}, you ${what}.` : '';
}

export interface DirectorCard {
  id: string;
  name: string;
  personality: string | null;
  divisionId: string;
  performance: Rating | 'unrated';
  /** Whether they are restless: a quit is coming unless their want is served. */
  restless: boolean;
  motivation: number;
  stress: number;
  /** Management skill, as a band. */
  skill: number;
  want: string;
  memory: string[];
}

export interface DivisionView {
  id: string;
  name: string;
  directorId: string | null;
  headcount: number;
  /** As the last engagement survey measured them. */
  motivation: number;
  stress: number;
  attritionRisk: number;
  /** The quarter of the level the survey was taken in. */
  quarter: number;
  projects: { id: string; name: string; progress: number; scope: number; deadlineWeek: number; schedule: Schedule }[];
}

export interface LeaderView {
  id: string;
  name: string;
  personality: string | null;
  role: 'executive' | 'peer';
  trust: number;
  want: string;
  memory: string[];
  /** A peer's account with the player: what they owe, and how they have kept their word. */
  account?: string[];
}

export interface PlanView {
  /** The year's headcount, once annual planning has set it, and how much of it has arrived. */
  given: number | null;
  arrived: number;
  priority: { projectId: string; name: string; divisionId: string; progress: number; scope: number; deadlineWeek: number; schedule: Schedule; stake: number; lead?: string } | null;
}

export interface VpMomentView {
  id: string;
  kind: VpMoment['kind'];
  title: string;
  text: string;
  choices: { id: string; label: string }[];
  divisionId?: string;
  personId?: string;
  otherId?: string;
  planned?: number;
  heads?: number;
  /** Annual planning: the directors' asks, and promises that came due from those who ask for nothing now. */
  asks?: AskView[];
  settled?: string[];
  /** The company priority: who wants it, how each could carry it, and who leads each division. */
  champion?: ChampionView;
  fit?: Record<string, BetFit>;
  leads?: BetLeadView[];
  /** A peer's ask: how many people, and whether the division lent some already this year. */
  lend?: VpMoment['lend'];
  /** Cuts: what each director says they would give up. */
  voices?: ReturnType<typeof cutVoices>;
}

export interface VpView {
  directors: DirectorCard[];
  /** For each leader the player oversees, whether the habits as they stand serve each want: what keeps a stay promise, now. */
  promiseHolds: Record<string, Record<string, boolean>>;
  divisions: DivisionView[];
  leadership: LeaderView[];
  plan: PlanView;
  habits: VpState['habits'];
  moments: VpMomentView[];
  goals: { id: string; text: string; progress: string }[];
  player: { energy: number; reputation: number; edge: { at: boolean; quarters: number; limit: number } };
  career: { quarters: number; joined: string[]; letGo: string[] };
}

const momentChoices = (level: VpState, sim: SimState, m: VpMoment) => (m.kind === 'allHands' ? allHandsChoices(level, sim) : m.kind === 'cuts' ? cutChoices(level, sim, m) : m.kind === 'planning' ? planningChoices(sim, m) : m.kind === 'priority' ? priorityChoices(level, sim, m) : m.choices);

/** What the directors say beside a card: their asks, who wants the priority and who could lead it, or what each would give up. */
// @spec VP-ASK-002, VP-PRIO-005, VP-PRIO-006, VP-CUT-007
function momentDetail(level: VpState, sim: SimState, m: VpMoment): Partial<VpMomentView> {
  if (m.kind === 'planning' && m.asks?.length) {
    const state = askState(level);
    const asking = new Set(yearStanding(sim, m).map((a) => a.leadId));
    const settled = promisesSettled(state, sim).filter((p) => !asking.has(p.leadId)).map((p) => p.text);
    return { asks: askViewsOf(state, sim, m.asks, (g) => ({ toured: false, mood: seen(level, sim, g) })), ...(settled.length && { settled }) };
  }
  if (m.kind === 'priority' && m.priority) {
    const champion = priorityChampion(level, sim, m);
    const fit = priorityFit(level, sim, m.priority);
    const leads = Object.keys(fit).map((g) => ({ groupId: g, id: leaderOf(sim, g)!, name: sim.people[leaderOf(sim, g)!]!.name, group: sim.teams[g]!.name, leading: [] }));
    return { ...(champion && { champion }), fit, leads };
  }
  return m.kind === 'cuts' ? { voices: cutVoices(level, sim, m) } : {};
}

/** The player's view: directors as people, divisions as last surveyed, the leadership team, and the year's plan. */
// @spec VP-VIS-001, VP-VIS-002, VP-VIS-003, VP-VIS-004, VP-VIS-005, VP-VIS-006, VP-VIS-007, VP-ORG-003
export function vpView(level: VpState, sim: SimState, goals: VpView['goals'] = []): VpView {
  const overdue = new Set(overdueProjects(sim).map((p) => p.id));
  const behind = new Set(behindScheduleProjects(sim).map((p) => p.id));
  const schedule = (id: string): Schedule => scheduleOf(id, overdue, behind);
  const want = (id: string) => (level.learnedWants[id] ? sim.people[id]!.want : 'unknown');
  const directors: DirectorCard[] = [];
  const divisions: DivisionView[] = [];
  for (const g of level.divisionIds) {
    const team = sim.teams[g];
    if (!team?.aggregate) continue;
    const lead = leaderOf(sim, g);
    if (lead) {
      const p = sim.people[lead]!;
      directors.push({ id: p.id, name: p.name, personality: p.personality ?? null, divisionId: g, restless: p.restlessSince !== null, performance: p.performance, motivation: band(p.motivation), stress: band(p.stress), skill: band(p.skill), want: want(p.id), memory: memoryOf(p.history) });
    }
    const mood = level.survey.divisions[g] ?? team.aggregate;
    divisions.push({
      id: g,
      name: team.name,
      directorId: lead,
      headcount: team.aggregate.headcount,
      motivation: band(mood.motivation),
      stress: band(mood.stress),
      attritionRisk: band(mood.attritionRisk),
      quarter: level.survey.quarter,
      projects: Object.values(sim.projects)
        .filter((p) => p.teamId === g && p.status === 'active')
        .sort(byId)
        .map((p) => ({ id: p.id, name: p.name, progress: p.progress, scope: p.scope, deadlineWeek: p.deadlineWeek, schedule: schedule(p.id) })),
    });
  }
  const leadership = [level.ceoId, ...level.peerIds]
    .map((id) => sim.people[id])
    .filter((p) => p?.status === 'active')
    .map((p) => ({ id: p!.id, name: p!.name, personality: p!.personality ?? null, role: p!.role as 'executive' | 'peer', trust: band(p!.trust), want: want(p!.id), memory: memoryOf(p!.history), ...(accountOf(level, p!.id).length && { account: accountOf(level, p!.id) }) }));
  const pr = level.priority;
  const project = pr ? sim.projects[pr.projectId] : undefined;
  const priority = pr && project ? { projectId: project.id, name: project.name, divisionId: pr.divisionId, progress: project.progress, scope: project.scope, deadlineWeek: project.deadlineWeek, schedule: schedule(project.id), stake: pr.stake, ...(pr.led && leaderOf(sim, pr.divisionId) && { lead: sim.people[leaderOf(sim, pr.divisionId)!]!.name }) } : null;
  const moments: VpMomentView[] = level.moments.map((m) => ({
    id: m.id,
    kind: m.kind,
    title: m.title,
    // The all-hands closes the quarter: what it tells the function is the quarter as it stands then.
    text: m.kind === 'allHands' ? allHandsText(level, sim) : m.text,
    choices: momentChoices(level, sim, m),
    ...momentDetail(level, sim, m),
    ...(m.divisionId && { divisionId: m.divisionId }),
    ...(m.personId && { personId: m.personId }),
    ...(m.otherId && { otherId: m.otherId }),
    ...(m.planned !== undefined && { planned: m.planned }),
    ...(m.heads !== undefined && { heads: m.heads }),
    ...(m.lend && { lend: m.lend }),
  }));
  const named = (ids: string[]) => ids.map((id) => sim.people[id]?.name ?? id);
  return {
    promiseHolds: promiseHolds(level, sim),
    directors,
    divisions,
    leadership,
    plan: { given: level.year?.given ?? null, arrived: level.year?.arrived ?? 0, priority },
    habits: level.habits,
    moments,
    goals,
    player: {
      energy: band(100 - sim.player.stress),
      reputation: band(sim.player.reputation),
      edge: { at: sim.player.stress >= LINE_TUNING.burnoutThreshold, quarters: level.burnoutQuarters, limit: T.burnoutQuarters },
    },
    career: { quarters: (sim.week - level.startWeek) / T.weeksPerQuarter, joined: named(level.joined), letGo: named(level.letGo) },
  };
}

/** The company's cuts: whole from one director's division, saying what it would give up, or shared. */
// @spec VP-CUT-006
export function cutChoices(s: VpState, sim: SimState, m: VpMoment): { id: string; label: string }[] {
  const heads = m.heads ?? 0;
  const once = cutVoices(s, sim, m).map((v) => ({ id: `once:${v.divisionId}`, label: `Cut once, and say why: all ${heads} from ${v.division}${v.gives.length ? `, which gives up ${v.gives.join(' and ')}` : ''}. ${v.lead} trusts you less for it` }));
  return [...once, ...m.choices];
}

/** Annual planning's choices: how to argue for the year's heads, then whose ask they go to. */
// @spec VP-ASK-003
export function planningChoices(sim: SimState, m: VpMoment): { id: string; label: string }[] {
  if (m.heads === undefined) return m.choices;
  return [...backChoices(sim, yearStanding(sim, m), m.heads), { id: 'strain', label: 'Promise them to nobody: they go wherever the strain is highest as they come, and everyone who asked hears no' }];
}

/** The company priority's choices, as who leads which division stands now. */
// @spec VP-PRIO-001
export function priorityChoices(s: VpState, sim: SimState, m: VpMoment): { id: string; label: string }[] {
  return m.choices.flatMap((c) => {
    const g = c.id.startsWith('one:') ? c.id.slice('one:'.length) : null;
    if (!g) return [c];
    const leadId = sim.teams[g] ? leaderOf(sim, g) : null;
    if (!leadId) return [c];
    return [{ ...c, label: `Give it to ${sim.people[leadId]!.name}, ${sim.teams[g]!.name}${leadId === s.lastPriorityLead ? ': their second running, and their division strains under it' : ''}` }];
  });
}
