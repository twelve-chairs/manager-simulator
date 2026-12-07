import { LINE_TUNING, band } from '../line-manager';
import { promiseHolds } from './wants';
import { behindScheduleProjects, byId, outputFactor, overdueProjects, percentDone, scheduleOf, TUNING as SIM, type Rating, type Schedule, type SimState, type AttritionDriver } from '../../sim';
import { memoryOf } from '../org';
import { leaderOf, quarterOf } from './core';
import { goalStatus } from './goals';
import { DIRECTOR_TUNING as T } from './tuning';
import { askVoice, coverable, joinedLately, lastPromise, leaverVoice, lostLately, namedLeavers, promiseWords, promisesSettled, openingOf, openingVoice, standing, wordOf } from './asks';
import { betsLed, betsLedBy, championVoice, claimed } from './champions';
import type { Ask, AskKind, AskState, BetFit, BetOffer, DirectorMoment, DirectorState } from './types';

export type { BetFit } from './types';


export interface SeniorManagerView {
  id: string;
  name: string;
  personality: string | null;
  groupId: string;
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

export interface GroupView {
  id: string;
  name: string;
  seniorManagerId: string | null;
  headcount: number;
  motivation: number;
  stress: number;
  attritionRisk: number;
  /** Where the mood comes from: the last engagement survey, or the listening tour this quarter. */
  seen: 'survey' | 'tour';
  /** The quarter of the level it was measured in. */
  quarter: number;
  projects: { id: string; name: string; progress: number; scope: number; deadlineWeek: number; schedule: Schedule }[];
}

export interface OutsiderView {
  id: string;
  name: string;
  personality: string | null;
  role: 'executive' | 'peer';
  trust: number;
  want: string;
  memory: string[];
}

export interface BetView {
  projectId: string;
  name: string;
  groupId: string;
  progress: number;
  scope: number;
  deadlineWeek: number;
  schedule: Schedule;
  landing: number;
  failing: number;
  /** Who leads it: the group's senior manager now. */
  lead?: string;
  /** Its project is complete: the bet lands when the quarter ends. */
  done: boolean;
}


/**
 * What each led group can do over some weeks beside its own work: its output at its headcount, skill and mood as last
 * seen and an average project's debt, less what its projects need in those weeks; work done early frees the rest.
 */
// @spec DIR-VIS-008
export const roomFor = (level: DirectorState, sim: SimState, weeks: number): Record<string, number> => roomOf(sim, level.groupIds, (g) => seenMood(level, sim, g).mood, weeks);

/** The same at any level, with a unit's mood as the player sees it. */
export function roomOf(sim: SimState, unitIds: readonly string[], moodOf: (unit: string) => { motivation: number; stress: number }, weeks: number): Record<string, number> {
  const room: Record<string, number> = {};
  for (const g of unitIds) {
    const team = sim.teams[g]?.aggregate;
    // A bet is led by someone: a group with no senior manager carries none.
    if (!team || !leaderOf(sim, g)) continue;
    const mood = moodOf(g);
    const capacity = team.headcount * SIM.workPerPersonPerWeek * outputFactor(team.skill, mood.motivation, mood.stress) * 0.9;
    // Every project gets a unit's whole output, so what else it carries takes nothing from this.
    room[g] = capacity * weeks;
  }
  return room;
}

/** How work of a size fits the room there is for it over some weeks. */
export function fitOf(scope: number, room: number, weeks: number): BetFit {
  const share = scope / Math.max(room, 0.1 * weeks);
  return share <= 0.5 ? 'easily' : share <= 1 ? 'within reach' : share <= 1.5 ? 'a stretch' : 'too much';
}

/** How each group could carry each offer by its deadline, beside the work it already has. */
// @spec DIR-VIS-008
export function betFit(level: DirectorState, sim: SimState, offers: readonly BetOffer[]): Record<string, Record<string, BetFit>> {
  return Object.fromEntries(offers.map((o) => {
    const weeks = Math.max(1, o.deadlineWeeks);
    return [o.id, Object.fromEntries(Object.entries(roomFor(level, sim, weeks)).map(([g, room]) => [g, fitOf(o.scope, room, weeks)]))];
  }));
}

/** Each offer's size as quarters of a group's work: its scope against an average group's output a quarter, to the nearest half. */
// @spec DIR-VIS-009
export function betQuarters(level: DirectorState, sim: SimState, offers: readonly BetOffer[]): Record<string, number> {
  const outputs = level.groupIds.flatMap((g) => {
    const team = sim.teams[g]?.aggregate;
    if (!team) return [];
    const { mood } = seenMood(level, sim, g);
    return [team.headcount * SIM.workPerPersonPerWeek * outputFactor(team.skill, mood.motivation, mood.stress) * 0.85 * 13];
  });
  const quarter = outputs.length ? outputs.reduce((a, b) => a + b, 0) / outputs.length : 0;
  return Object.fromEntries(offers.map((o) => [o.id, quarter > 0 ? Math.max(0.5, Math.round((o.scope / quarter) * 2) / 2) : 0.5]));
}

/** A senior manager's ask for heads, as the player sees it. */
export interface AskView {
  groupId: string;
  group: string;
  leadId: string;
  lead: string;
  size: number;
  kind: AskKind;
  /** Their own words. */
  voice: string;
  /** Whether this is what they came back with when asked for the case. */
  cased: boolean;
  /** The group's mood as last seen, its projects as they are, and who it lost in the last half-year. */
  stress: number;
  motivation: number;
  seen: 'survey' | 'tour';
  projects: number;
  behind: number;
  lost: number;
  /** Heads that joined it at the last planning. */
  joined: number;
  lostTo?: AttritionDriver;
  /** Their last promise for heads, in words, and whether it held; or that they were last refused. */
  last?: { promised: string; held: boolean; kept: number; made: number };
  refused?: number;
}

export interface DirectorMomentView {
  id: string;
  kind: DirectorMoment['kind'];
  title: string;
  text: string;
  choices: { id: string; label: string }[];
  groupId?: string;
  personId?: string;
  heads?: number;
  /** For headcount: the senior managers' asks. */
  asks?: AskView[];
  /** For headcount: promises that came due from senior managers who ask for nothing now. */
  settled?: string[];
  offers?: BetOffer[];
  /** For strategy bets: how each group could carry each offer. */
  fit?: Record<string, Record<string, BetFit>>;
  /** For strategy bets: each offer's size, in quarters of a group's work. */
  quarters?: Record<string, number>;
  /** For strategy bets: who wants each, in their words, and who could lead each. */
  champions?: Record<string, ChampionView>;
  leads?: BetLeadView[];
}

/** Who wants a bet: what they say, how well they say their group could carry it, and how the bets they led came out. */
export interface ChampionView {
  id: string;
  name: string;
  peer: boolean;
  group?: string;
  voice: string;
  claims?: BetFit;
  led: { landed: number; of: number; last?: { name: string; landed: boolean; late?: true }; now: string[] };
}

/** A senior manager who could lead a bet, and those they lead already. */
export interface BetLeadView {
  groupId: string;
  id: string;
  name: string;
  group: string;
  leading: string[];
}

export interface DirectorView {
  seniorManagers: SeniorManagerView[];
  /** For each leader the player oversees, whether the habits as they stand serve each want: what keeps a stay promise, now. */
  promiseHolds: Record<string, Record<string, boolean>>;
  groups: GroupView[];
  upward: OutsiderView[];
  bets: BetView[];
  habits: DirectorState['habits'];
  moments: DirectorMomentView[];
  goals: { id: string; text: string; progress: string }[];
  player: { energy: number; reputation: number; edge: { at: boolean; quarters: number; limit: number } };
  career: { quarters: number; joined: string[]; letGo: string[] };
}


/** The player's view: senior managers as people, groups as last surveyed, and the room above. */
// @spec DIR-VIS-001, DIR-VIS-002, DIR-VIS-003, DIR-VIS-004, DIR-VIS-006, DIR-VIS-007, DIR-ORG-003
/** A group's mood as the player sees it: as it is now in a quarter the listening tour visited it, else as last surveyed. */
export function seenMood(level: DirectorState, sim: SimState, g: string) {
  const team = sim.teams[g]!.aggregate!;
  const toured = level.visited?.groupId === g && level.visited.quarter === quarterOf(level, sim);
  return { toured, mood: toured ? team : (level.survey.groups[g] ?? team) };
}

/** The quarterly review's choices when something is in trouble. */
// @spec DIR-QBR-005
export const REVIEW_CHOICES = [
  { id: 'straight', label: 'Tell it straight and stand by the dates: your executive trusts you more, each thing in trouble costs a little standing, and each one still in trouble next quarter costs more trust than you earned' },
  { id: 'wins', label: 'Lead with the wins: your standing rises now, and anything in trouble you leave out costs far more if it is still in trouble next quarter' },
  { id: 'promise', label: 'Promise more next quarter: a little standing now, every funded bet’s stakes rise, and what’s in trouble goes unsaid, as with the wins' },
];

/** The quarterly review's choices when nothing is in trouble: whose quarter it was. */
// @spec DIR-QBR-006
export const QUIET_REVIEW_CHOICES = [
  // The honest answer when no group earned credit by name: without it, a quiet quarter offered only temptations.
  { id: 'plain', label: 'Present it as the organization’s work, naming nobody: your standing rises a little, and nobody is passed over' },
  { id: 'claim', label: 'Present the quarter as your own: your standing rises, and each of your senior managers hears it and is less motivated' },
  { id: 'promise', label: 'Promise more next quarter: a little standing now, and every funded bet’s stakes rise' },
];

/** The organization's active projects and bets in trouble, as they stand now. */
export function troubledProjects(level: DirectorState, sim: SimState): string[] {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  return Object.values(sim.projects).filter((p) => p.status === 'active' && level.groupIds.includes(p.teamId) && troubled.has(p.id)).map((p) => p.id);
}

/** The project in trouble that more time could be asked for: the one furthest behind its dates, of those not given any yet. */
// @spec DIR-QBR-013
export function moreTimeFor(level: DirectorState, sim: SimState) {
  const behind = (p: SimState['projects'][string]) => Math.min(1, (sim.week - p.startWeek) / Math.max(1, p.deadlineWeek - p.startWeek)) - p.progress / p.scope;
  const given = new Set(level.moreTime ?? []);
  return troubledProjects(level, sim).filter((id) => !given.has(id)).map((id) => sim.projects[id]!).sort((a, b) => behind(b) - behind(a) || (a.id < b.id ? -1 : 1))[0];
}

/** How many of a group's active projects are behind schedule or overdue. */
function behindIn(sim: SimState, g: string): number {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  return Object.values(sim.projects).filter((p) => p.status === 'active' && p.teamId === g && troubled.has(p.id)).length;
}

/** Who wants each bet on offer, while they are still here to want it. */
// @spec DIR-VIS-010
function championViews(level: DirectorState, sim: SimState, offers: readonly BetOffer[]): Record<string, ChampionView> {
  const fit = betFit(level, sim, offers);
  return Object.fromEntries(offers.flatMap((o): [string, ChampionView][] => {
    const p = o.championId ? sim.people[o.championId] : undefined;
    if (p?.status !== 'active') return [];
    const led = betsLed(level, p.id);
    const last = led.at(-1);
    const groupId = level.groupIds.find((g) => sim.teams[g] && leaderOf(sim, g) === p.id);
    const could = groupId ? fit[o.id]?.[groupId] : undefined;
    return [[o.id, {
      id: p.id,
      name: p.name,
      peer: p.role === 'peer',
      ...(groupId && { group: sim.teams[groupId]!.name }),
      voice: championVoice(sim, o),
      ...(could && { claims: claimed(level, p.id, could) }),
      led: { landed: led.filter((r) => r.landed).length, of: led.length, ...(last && { last: { name: sim.projects[last.projectId]?.name ?? 'a bet', landed: last.landed, ...(last.late && { late: true as const }) } }), now: level.bets.filter((b) => b.groupId === groupId).flatMap((b) => (sim.projects[b.projectId] ? [sim.projects[b.projectId]!.name] : [])) },
    }]];
  }));
}

/** Who could lead a bet, and the bets each leads already. */
// @spec DIR-VIS-010
function betLeads(level: DirectorState, sim: SimState): BetLeadView[] {
  return level.groupIds.flatMap((g) => {
    const id = sim.teams[g] ? leaderOf(sim, g) : null;
    return id ? [{ groupId: g, id, name: sim.people[id]!.name, group: sim.teams[g]!.name, leading: betsLedBy(level, sim, id).map((b) => sim.projects[b.projectId]!.name) }] : [];
  });
}

/** Promises that came due with this planning from senior managers who ask for nothing at it. */
// @spec DIR-HEAD-018
function settledBesides(level: DirectorState, sim: SimState, asks: Ask[]): { settled?: string[] } {
  const asking = new Set(standing(sim, asks).map((a) => a.leadId));
  const settled = promisesSettled(level, sim).filter((p) => !asking.has(p.leadId)).map((p) => p.text);
  return settled.length ? { settled } : {};
}

/** Headcount planning's asks, with what the player can see beside each. */
// @spec DIR-HEAD-010
const askViews = (level: DirectorState, sim: SimState, asks: Ask[]): AskView[] => askViewsOf(level, sim, asks, (g) => seenMood(level, sim, g));

/** Asks for heads at any level that has them, with a unit's mood as the player sees it. */
// @spec DIR-HEAD-010, VP-ASK-002
export function askViewsOf(level: AskState, sim: SimState, asks: Ask[], seen: (unit: string) => { toured: boolean; mood: { stress: number; motivation: number } }): AskView[] {
  return standing(sim, asks).map((a) => {
    const lead = sim.people[a.leadId]!;
    const { toured, mood } = seen(a.groupId);
    const lost = lostLately(level, sim, a.groupId);
    const last = lastPromise(level, a.leadId);
    const no = level.refused?.[a.leadId];
    const refusedSince = no && (!last || no.week > last.week) ? no : undefined;
    const first = openingOf(level, a.leadId);
    const opening = first ? `${openingVoice(a, first, lead.personality)} ` : '';
    return {
      groupId: a.groupId,
      group: sim.teams[a.groupId]!.name,
      leadId: a.leadId,
      lead: lead.name,
      size: a.size,
      kind: a.kind,
      voice: a.cased ? `"It comes to ${a.size}. For that I’d promise ${promiseWords(a)}."` : `${opening}${askVoice(a, lead.personality)}${a.kind === 'keep' ? leaverVoice(namedLeavers(sim, a.groupId, sim.week - 2 * T.weeksPerQuarter), lead.personality) : ''}`,
      cased: a.cased === true,
      stress: band(mood.stress),
      motivation: band(mood.motivation),
      seen: toured ? ('tour' as const) : ('survey' as const),
      projects: Object.values(sim.projects).filter((p) => p.teamId === a.groupId && p.status === 'active').length,
      behind: behindIn(sim, a.groupId),
      lost: lost.count,
      joined: joinedLately(level, sim, a.groupId),
      ...(lost.count && { lostTo: lost.cause }),
      ...(last && !refusedSince && { last: { promised: promiseWords(last), held: last.outcome === 'kept', ...wordOf(level, a.leadId) } }),
      ...(refusedSince && { refused: refusedSince.count }),
    };
  });
}

/** Headcount's choices: each set of asks the heads can cover, the case behind an ask the player has reason to doubt, or none. */
// @spec DIR-HEAD-011, DIR-HEAD-016
/** A choice to back each set of asks the heads can cover. */
// @spec DIR-HEAD-011, VP-ASK-003
export function backChoices(sim: SimState, asks: Ask[], heads: number): { id: string; label: string }[] {
  return coverable(asks, heads).map((set) => {
    const names = set.map((a) => sim.people[a.leadId]?.name ?? 'them');
    return { id: `back:${set.map((a) => a.groupId).join('+')}`, label: `Back ${names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`} (${set.reduce((n, a) => n + a.size, 0)} of ${heads} heads)` };
  });
}

export function headcountChoices(level: DirectorState, sim: SimState, m: DirectorMoment): { id: string; label: string }[] {
  const asks = standing(sim, m.asks);
  const who = (id: string) => sim.people[id]?.name ?? 'them';
  const heads = m.heads ?? 0;
  const back = backChoices(sim, asks, heads);
  const doubted = asks.filter((a) => !a.cased && lastPromise(level, a.leadId)?.outcome === 'broken').map((a) => ({ id: `case:${a.groupId}`, label: `Ask ${who(a.leadId)} for the case first: they come back with what they need, and it costs some of their trust, more if they asked for no more than that` }));
  return [...back, ...doubted, { id: 'hold', label: 'Hold the heads back: your executive notices, and everyone who asked hears no' }];
}

/** The senior managers whose group earned credit in the quarter just played, and why. */
// @spec DIR-QBR-009
export function creditsEarned(level: DirectorState, sim: SimState): { leadId: string; why: string }[] {
  // Credit follows the work. The review comes before this quarter's work, and a completion is stamped with the start of
  // the quarter it shipped in, so what a group shipped since the last review is stamped with the quarter before this
  // one. A bet is settled only at the turn's end, after the review, so a shipped project that is still a bet, finished
  // by its deadline, is a bet landed.
  const since = sim.week - (sim.week - level.startWeek) % T.weeksPerQuarter;
  const earned = (g: string): string | null => {
    const shipped = Object.entries(level.completions).find(([id, week]) => week >= since - T.weeksPerQuarter && week < since && sim.projects[id]?.teamId === g);
    if (shipped) {
      const [id, week] = shipped;
      const bet = level.bets.some((b) => b.projectId === id);
      const inTime = week <= sim.projects[id]!.deadlineWeek;
      return `for ${bet && inTime ? 'landing' : 'shipping'} ${sim.projects[id]!.name}${bet && !inTime ? ', too late for the bet to land' : ''}`;
    }
    const a = sim.teams[g]?.aggregate;
    return a && band(a.stress) >= 3 ? 'for holding up under strain' : null;
  };
  return level.groupIds.flatMap((g) => {
    const leadId = leaderOf(sim, g);
    const why = leadId ? earned(g) : null;
    return leadId && why ? [{ leadId, why }] : [];
  });
}

/** Whether the quarter holds a review the player answers: something in trouble, or a choice of whose quarter it was. */
// @spec DIR-QBR-011, DIR-QBR-015
export function holdsReview(level: DirectorState, sim: SimState): boolean {
  if (creditsEarned(level, sim).length >= 2) return true;
  const troubled = troubledProjects(level, sim);
  if (!troubled.length) return false;
  // The same trouble is not asked about two quarters running: only something new, or the same again two quarters on.
  const last = level.reviewed;
  return !last || last.week >= sim.week || troubled.some((id) => !last.troubled.includes(id)) || sim.week - last.week >= T.review.repeatQuarters * T.weeksPerQuarter;
}

/** The quarterly review's choices as the quarter stands now: with nothing in trouble, there is nothing to tell straight or leave out. */
// @spec DIR-QBR-006
export function reviewChoices(level: DirectorState, sim: SimState): { id: string; label: string }[] {
  if (troubledProjects(level, sim).length) {
    const p = moreTimeFor(level, sim);
    if (!p) return REVIEW_CHOICES;
    const bet = level.bets.some((b) => b.projectId === p.id) ? ', and lands for half as much' : '';
    return [REVIEW_CHOICES[0]!, { id: `time:${p.id}`, label: `Tell it straight and ask for more time on ${p.name}: it gets another quarter, but no longer counts as on time${bet}; it costs you a little trust, and more standing than standing by the dates` }, ...REVIEW_CHOICES.slice(1)];
  }
  const credits = creditsEarned(level, sim).map(({ leadId: lead, why }) => {
    // @spec DIR-QBR-008
    const last = sim.people[lead]!.history.findLast((x) => x.note === 'Was credited by name at the quarterly review' && x.week >= level.startWeek);
    const when = last ? ` (last credited in quarter ${quarterOf(level, { ...sim, week: last.week })})` : ' (not credited yet)';
    return { id: `credit:${lead}`, label: `Credit ${sim.people[lead]!.name}’s group by name ${why}${when}: ${sim.people[lead]!.name} is much more motivated and their group a little more, the other senior managers feel passed over a little, and your own standing rises a little` };
  });
  return [...credits, ...QUIET_REVIEW_CHOICES];
}

/** What the quarterly review presents: the organization's projects and bets on schedule and in trouble, as they stand now. */
// @spec DIR-QBR-001
export function reviewText(level: DirectorState, sim: SimState): string {
  const troubled = new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
  const active = Object.values(sim.projects).filter((p) => p.status === 'active' && level.groupIds.includes(p.teamId));
  const inTrouble = active.filter((p) => troubled.has(p.id)).length;
  const onSchedule = active.length - inTrouble;
  const projects = onSchedule === 1 ? 'one project' : `${onSchedule} projects`;
  // @spec DIR-QBR-014
  const slipping = active.filter((p) => troubled.has(p.id)).sort((a, b) => a.deadlineWeek - b.deadlineWeek || (a.id < b.id ? -1 : 1)).map((p) => {
    const given = level.moreTime?.includes(p.id) ? ', given more time already' : '';
    return `${p.name} (${sim.teams[p.teamId]!.name}): ${percentDone(p)}% done, ${p.deadlineWeek <= sim.week ? 'overdue' : `due quarter ${quarterOf(level, { ...sim, week: p.deadlineWeek - 1 })}`}${given}`;
  });
  return `You present the quarter to your executive: ${projects} on schedule and ${inTrouble} in trouble.${slipping.length ? ` ${slipping.join('; ')}.` : ''}`;
}

export function directorView(level: DirectorState, sim: SimState): DirectorView {
  const overdue = new Set(overdueProjects(sim).map((p) => p.id));
  const behind = new Set(behindScheduleProjects(sim).map((p) => p.id));
  const schedule = (id: string): Schedule => scheduleOf(id, overdue, behind);
  const want = (id: string) => (level.learnedWants[id] ? sim.people[id]!.want : 'unknown');
  const quarter = quarterOf(level, sim);
  const seniorManagers: SeniorManagerView[] = [];
  const groups: GroupView[] = [];
  for (const g of level.groupIds) {
    const team = sim.teams[g];
    if (!team?.aggregate) continue;
    const lead = leaderOf(sim, g);
    if (lead) {
      const p = sim.people[lead]!;
      seniorManagers.push({ id: p.id, name: p.name, personality: p.personality ?? null, groupId: g, restless: p.restlessSince !== null, performance: p.performance, motivation: band(p.motivation), stress: band(p.stress), skill: band(p.skill), want: want(p.id), memory: memoryOf(p.history) });
    }
    const { toured, mood } = seenMood(level, sim, g);
    groups.push({
      id: g,
      name: team.name,
      seniorManagerId: lead,
      headcount: team.aggregate.headcount,
      motivation: band(mood.motivation),
      stress: band(mood.stress),
      attritionRisk: band(mood.attritionRisk),
      seen: toured ? 'tour' : 'survey',
      quarter: toured ? quarter : level.survey.quarter,
      projects: Object.values(sim.projects)
        .filter((p) => p.teamId === g && p.status === 'active')
        .sort(byId)
        .map((p) => ({ id: p.id, name: p.name, progress: p.progress, scope: p.scope, deadlineWeek: p.deadlineWeek, schedule: schedule(p.id) })),
    });
  }
  const upward = [level.executiveId, ...level.peerIds]
    .map((id) => sim.people[id])
    .filter((p) => p?.status === 'active')
    .map((p) => ({ id: p!.id, name: p!.name, personality: p!.personality ?? null, role: p!.role as 'executive' | 'peer', trust: band(p!.trust), want: want(p!.id), memory: memoryOf(p!.history) }));
  const bets = level.bets.flatMap((b): BetView[] => {
    const p = sim.projects[b.projectId];
    return p ? [{ projectId: p.id, name: p.name, groupId: b.groupId, progress: p.progress, scope: p.scope, deadlineWeek: p.deadlineWeek, schedule: schedule(p.id), landing: b.landing, failing: b.failing, ...(leaderOf(sim, b.groupId) && { lead: sim.people[leaderOf(sim, b.groupId)!]!.name }), done: p.status === 'completed' }] : [];
  });
  // @spec DIR-VIS-005
  const moments: DirectorMomentView[] = level.moments.map((m) => ({
    id: m.id,
    kind: m.kind,
    title: m.title,
    // The review comes at the quarter's end: what it presents is the quarter as it stands then.
    text: m.kind === 'review' ? reviewText(level, sim) : m.text,
    choices: m.kind === 'review' ? reviewChoices(level, sim) : m.kind === 'headcount' ? headcountChoices(level, sim, m) : m.choices,
    ...(m.groupId && { groupId: m.groupId }),
    ...(m.personId && { personId: m.personId }),
    ...(m.heads !== undefined && { heads: m.heads }),
    ...(m.asks && { asks: askViews(level, sim, m.asks), ...settledBesides(level, sim, m.asks) }),
    ...(m.offers && { offers: m.offers, fit: betFit(level, sim, m.offers), quarters: betQuarters(level, sim, m.offers), champions: championViews(level, sim, m.offers), leads: betLeads(level, sim) }),
  }));
  const named = (ids: string[]) => ids.map((id) => sim.people[id]?.name ?? id);
  return {
    promiseHolds: promiseHolds(level, sim),
    seniorManagers,
    groups,
    upward,
    bets,
    habits: level.habits,
    moments,
    goals: level.goals.map((g) => {
      const { text, progress } = goalStatus(g, level, sim);
      return { id: g.id, text, progress };
    }),
    player: {
      energy: band(100 - sim.player.stress),
      reputation: band(sim.player.reputation),
      edge: { at: sim.player.stress >= LINE_TUNING.burnoutThreshold, quarters: level.burnoutQuarters, limit: T.burnoutQuarters },
    },
    career: { quarters: (sim.week - level.startWeek) / T.weeksPerQuarter, joined: named(level.joined), letGo: named(level.letGo) },
  };
}
