import { NAMES, band } from '../line-manager';
import { behindScheduleProjects, outputFactor, overdueProjects, TUNING as SIM, type SimState } from '../../sim';
import type { Personality } from '../../personalities';
import { leaderOf, randomInt, unusedName } from './core';
import { DIRECTOR_TUNING as T } from './tuning';
import type { Ask, AskKind, AskState, HeadPromise } from './types';

const every = (s: AskState) => (s.askEvery ?? T.headcountEveryQuarters) * T.weeksPerQuarter;
/** How many times a group's heads a unit at this level asks for. */
const scale = (s: AskState) => s.askScale ?? 1;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const late = (sim: SimState) => new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
const active = (sim: SimState, g: string) => Object.values(sim.projects).filter((p) => p.teamId === g && p.status === 'active').sort((a, b) => (a.id < b.id ? -1 : 1));

/** How far above or below what they need a senior manager asks; theirs for good, drawn once and never shown as a number. */
// @spec DIR-HEAD-010
export function askBias(s: AskState, leadId: string): number {
  s.asking ??= {};
  s.asking[leadId] ??= randomInt(s, T.ask.bias);
  return s.asking[leadId];
}

/** Heads a group lost in the two quarters before now, and what drove most of them. */
export function lostLately(level: AskState, sim: SimState, g: string) {
  const left = level.headsLost.filter((x) => x.groupId === g && x.week >= sim.week - 2 * T.weeksPerQuarter);
  const over = (cause: string) => left.filter((x) => x.cause === cause).reduce((n, x) => n + x.count, 0);
  return { count: left.reduce((n, x) => n + x.count, 0), cause: over('motivation') >= over('stress') ? ('motivation' as const) : ('stress' as const) };
}

/** The people with names a group lost since a week, as engineers who quit, in the order they left. */
// @spec DIR-RECAP-015
export const namedLeavers = (sim: SimState, g: string, since: number): string[] => Object.values(sim.people)
  .filter((p) => p.teamId === g && p.role === 'engineer' && p.status === 'departed' && p.departure?.reason === 'quit' && p.departure.week >= since)
  .sort((a, b) => a.departure!.week - b.departure!.week || (a.id < b.id ? -1 : 1))
  .map((p) => p.name);

/** The heads that joined a group at the last planning. */
export const joinedLately = (s: AskState, sim: SimState, g: string) => (s.promises ?? []).filter((p) => p.groupId === g && sim.week - p.week <= every(s)).reduce((n, p) => n + p.count, 0);

/** What a group really needs heads for now, and how many: the work, the strain, the people lost, or room for more. */
// @spec DIR-HEAD-009
function needOf(s: AskState, sim: SimState, g: string): { kind: AskKind; need: number; projectId?: string } | null {
  const a = sim.teams[g]!.aggregate!;
  const projects = active(sim, g);
  const behind = late(sim);
  const slipping = projects.filter((p) => behind.has(p.id));
  if (slipping[0]) return { kind: 'deliver', need: clamp(2 + slipping.length, 2, 5) * scale(s), projectId: slipping[0].id };
  if (band(a.stress) >= 3) return { kind: 'ease', need: 3 * scale(s) };
  // Heads that joined at the last planning are people they already have for this.
  const joined = joinedLately(s, sim, g);
  const after = (kind: AskKind, need: number) => (need > joined ? { kind, need: need - joined } : null);
  const lost = lostLately(s, sim, g).count;
  if (lost >= T.ask.lostFrom * scale(s)) return after('keep', clamp(lost, 2 * scale(s), 4 * scale(s)));
  return projects.length < (s.askRoom ?? T.ask.roomBelow) ? after('more', (projects.length ? 2 : 3) * scale(s)) : null;
}

/** Whether a group is short of people: it needs heads for what it has, not to take on more. */
export function shortOfPeople(s: AskState, sim: SimState, g: string): boolean {
  const n = needOf(s, sim, g);
  return n !== null && n.kind !== 'more';
}

/** The work a senior manager offers to take on: more than their group can carry, the more they overstate. */
function offeredWork(s: AskState, sim: SimState, g: string, size: number, bias: number, taken: string[]): { project: string; scope: number } {
  const a = sim.teams[g]!.aggregate!;
  const perWeek = (a.headcount + size) * SIM.workPerPersonPerWeek * outputFactor(a.skill, a.motivation, a.stress);
  const share = Math.max(0.2, (s.askShare ?? T.ask.workShare) + T.ask.workPerBias * bias);
  const project = unusedName(s, NAMES.programmes, taken);
  taken.push(project);
  return { project, scope: Math.max(50, Math.round(perWeek * T.ask.workWeeks * share)) };
}

/** The next of the lines said one way for one thing: how many times it has been said. */
export function nextLine(s: AskState, key: string): number {
  const said = (s.linesSaid ??= {});
  const n = said[key] ?? 0;
  said[key] = n + 1;
  return n;
}

/** What someone asking has to say first: that they were refused since their last promise, or how one just due came out. */
export function openingOf(s: AskState, leadId: string): 'refused' | 'kept' | 'broken' | undefined {
  const last = lastPromise(s, leadId);
  const no = s.refused?.[leadId];
  if (no && (!last || no.week > last.week)) return 'refused';
  return last && last.outcome !== 'open' && !last.heard ? last.outcome : undefined;
}

/** Each senior manager's ask for heads, one at most, shaded by how they ask. */
// @spec DIR-HEAD-009, DIR-HEAD-010
export function drawAsks(s: AskState, sim: SimState, heads: number): Ask[] {
  const taken = Object.values(sim.projects).map((p) => p.name);
  return s.groupIds.flatMap((g): Ask[] => {
    const leadId = sim.teams[g]?.aggregate ? leaderOf(sim, g) : null;
    if (!leadId) return [];
    const bias = askBias(s, leadId);
    const n = needOf(s, sim, g);
    if (!n) return [];
    const size = clamp(n.need + bias * scale(s), 1, Math.max(1, Math.min(T.ask.most * scale(s), heads)));
    const personality = sim.people[leadId]!.personality ?? 'steady';
    // Counted by what is said and how, not by who says it: two senior managers of one personality share their lines.
    const voice = nextLine(s, `${n.kind}:${personality}`);
    const opening = openingOf(s, leadId);
    const opens = opening ? nextLine(s, `${opening}:${personality}`) : 0;
    const work = n.kind === 'more' ? offeredWork(s, sim, g, size, bias, taken) : {};
    return [{ groupId: g, leadId, kind: n.kind, need: n.need, size, voice, opens, ...(s.askScale && n.kind === 'keep' && { most: T.ask.keepMost * 2 * s.askScale }), ...(n.projectId && { projectId: n.projectId, project: sim.projects[n.projectId]!.name }), ...work }];
  });
}

/** A senior manager's latest promise made for heads, once the planning after it has come. */
export const lastPromise = (s: AskState, leadId: string): HeadPromise | undefined => s.promises?.filter((p) => p.leadId === leadId && p.outcome !== 'open').at(-1);

/** How many of a senior manager's settled promises held, of how many. */
export function wordOf(s: AskState, leadId: string): { kept: number; made: number } {
  const settled = (s.promises ?? []).filter((p) => p.leadId === leadId && p.outcome !== 'open');
  return { kept: settled.filter((p) => p.outcome === 'kept').length, made: settled.length };
}

/** Whether a promise made for heads held, as the next planning comes. */
// @spec DIR-HEAD-013
function held(s: AskState, sim: SimState, p: HeadPromise): boolean {
  const g = sim.teams[p.groupId]?.aggregate;
  if (!g) return false;
  if (p.kind === 'ease') return band(g.stress) < 3;
  if (p.kind === 'keep') return s.headsLost.filter((x) => x.groupId === p.groupId && x.week >= p.week).reduce((n, x) => n + x.count, 0) <= (p.most ?? T.ask.keepMost);
  const project = p.projectId ? sim.projects[p.projectId] : undefined;
  // Cut to what could land, the work promised was not delivered.
  if (project && s.replanned?.includes(project.id)) return false;
  return project?.status === 'completed' || (project?.status === 'active' && !late(sim).has(project.id));
}

/** Settles the promises made two quarters ago or more: each has held by now, or not. */
// @spec DIR-HEAD-013
export function settlePromises(s: AskState, sim: SimState): void {
  for (const p of s.promises ?? []) {
    if (p.outcome === 'open' && sim.week - p.week >= every(s)) p.outcome = held(s, sim, p) ? 'kept' : 'broken';
  }
}

/** What heads were promised for, in words: "Atlas back on schedule". */
export function promiseWords(x: { kind: AskKind; project?: string; most?: number }): string {
  if (x.kind === 'deliver') return `${x.project ?? 'their project'} back on schedule`;
  if (x.kind === 'ease') return 'their people out of the strain';
  if (x.kind === 'keep') return x.most ? `no more than ${x.most} more people leaving` : 'no more than one more person leaving';
  return `${x.project ?? 'the new work'} running to schedule`;
}

/** Promises made for heads that came due with the planning and the executive has not heard of yet, in words. */
// @spec DIR-RECAP-012
export function promisesSettled(level: AskState, sim: SimState): { leadId: string; text: string }[] {
  return (level.promises ?? [])
    .filter((p) => p.outcome !== 'open' && !p.heard)
    .map((p) => ({ leadId: p.leadId, text: `${sim.people[p.leadId]?.name ?? 'Their senior manager'} promised ${promiseWords(p)} for ${p.count} ${p.count === 1 ? 'head' : 'heads'}. ${p.outcome === 'kept' ? 'It held.' : 'It didn’t hold.'}` }));
}

/** The promises that came due and whoever the player answers to now hears of, marked heard, with what they make of each. */
// @spec DIR-HEAD-013, VP-ASK-006
export function hearPromises(s: AskState, sim: SimState, who: string): { told: HeadPromise[]; lines: string[] } {
  const told = (s.promises ?? []).filter((p) => p.outcome !== 'open' && !p.heard);
  const lines = told.map((p) => {
    p.heard = true;
    const whose = sim.people[p.leadId] ? `${sim.people[p.leadId]!.name}’s` : 'a leader’s';
    // Named, so a cost that lands a quarter after the promise can be traced to which one.
    const promise = `${whose} promise of ${promiseWords(p)}`;
    return p.outcome === 'kept' ? `${who} heard that ${promise} held, and trusts you more for it.` : `${who} heard that ${promise} didn’t hold. They trust you less for it, and it cost you some standing.`;
  });
  return { told, lines };
}

type Voices = Record<Personality, readonly string[]>;
/** How each kind of senior manager asks for heads, in turn across everyone of that kind; `{n}` is the number and `{project}` the work it is about. */
const VOICES: Record<AskKind, Voices> = {
  deliver: {
    ambitious: ['"Give me {n} and {project} is back on schedule by the next planning. I’ll put my name on that."', '"{project} is winnable. {n} people wins it."', '"{project} is recoverable. Not with who I have: {n} more."'],
    quiet: ['"{project} is slipping. {n} would help. I should have said so earlier."', '"I’ve gone through it twice. It’s {n} people, for {project}."', '"I can’t see {project} coming back without {n}."'],
    eager: ['"We can turn {project} around! {n} people and we’re back on it."', '"The team wants {project} to land as much as you do. {n}, and it does."', '"Give {project} one good push with us! {n} would be the push."'],
    steady: ['"{project} is behind, and it isn’t effort. {n} people would put it back on schedule."', '"Same plan, {n} more people to carry it. {project} comes back on schedule."', '"The dates for {project} were fair. The staffing wasn’t. {n}."'],
    blunt: ['"{project} slips without {n} people. I’d rather you heard that now."', '"Either {project} lands when we said or you keep the heads."', '"{project} is late. {n} fixes it. Nothing cheaper does."'],
    anxious: ['"I keep looking at {project} and it doesn’t add up. I think {n}. Maybe I should ask for more."', '"Please don’t think we’ve been slow. {project} needs {n} people, I’m fairly sure."', '"I’ve moved everyone I can onto {project}. I’d still need {n}."'],
  },
  ease: {
    ambitious: ['"My people are carrying two teams’ work. {n} more and they’re carrying one."', '"We’re strained because we’re good. {n}, and we stay good."'],
    quiet: ['"They’re tired. {n} would take the edge off."', '"Nobody is complaining any more. That’s what worries me. {n}, if you can."'],
    eager: ['"They’d run through walls, and they are. {n} more and they won’t have to!"', '"I’ve been telling them help is coming. Could it be {n}?"'],
    steady: ['"The load is the problem, not the people. {n} would bring it back to something they can hold."', '"We’ve been strained long enough for it to be the plan. {n} changes that."'],
    blunt: ['"We’re overloaded. {n} people fixes it. A talk about wellbeing doesn’t."', '"It’s {n} people, or it’s something we stop doing. Pick one."'],
    anxious: ['"I’m worried about two of them in particular. {n} would let me take things off them."', '"I don’t sleep much over this. {n} people would help me too, honestly."'],
  },
  keep: {
    ambitious: ['"We lost good people and nobody backfilled them. {n}, and the leaving stops."', '"I can’t grow a group that’s leaking. {n} to plug it."', '"I’m rebuilding what walked out. {n}, and I’ll stop having to."'],
    quiet: ['"The ones who left were the ones the others asked. {n} would fill some of that."', '"It’s quieter than it was. I’d like {n} people back."', '"There are desks nobody sits at. {n} of them, if I could choose."'],
    eager: ['"Let’s show the rest we’re building again! {n} and they’ll stay."', '"New faces would lift everyone. {n}?"', '"Let’s say hello to someone for a change! Could it be {n}?"'],
    steady: ['"Those who stayed picked up what the others left. {n} would give it back."', '"We’re down people and no work went with them. {n} to make it even."', '"The group is smaller than its work. {n} closes the gap."'],
    blunt: ['"People left and you didn’t replace them. {n}, or I lose more."', '"I’ve stopped telling them backfills are coming. Make it true: {n}."', '"We’re losing people faster than you’re hiring. {n} evens it out."'],
    anxious: ['"I think someone else is about to go. {n} might hold it."', '"Every resignation makes the next one easier. {n}, before there’s another."', '"They ask me who’s next. {n}, so I can say nobody."'],
  },
  more: {
    ambitious: ['"We’ve got room, and {project} is sitting there. {n} and it’s ours."', '"Put {project} with us. {n} people, and you’ll be presenting it."', '"{project} needs an owner, and I want it. {n} with it."'],
    quiet: ['"We could take {project}. With {n}, I’d be comfortable."', '"The group is ready for something. {project}, perhaps, with {n} more."', '"If {project} is still open, we’d take it. {n} would do."'],
    eager: ['"Let us have {project}! {n} people and we start Monday."', '"They’re asking me what’s next. Can it be {project}, and {n} to do it with?"', '"Ooh, {project}. Please! {n} and we’ll make you proud."'],
    steady: ['"We have capacity. {project} fits it with {n} more."', '"{project} is the sensible next thing for us. {n} people covers it."', '"There’s slack here, and {project} would use it. {n} on top."'],
    blunt: ['"My people are under-used. Give us {project} and {n} heads, or lend them out."', '"{project}. {n}. We’d deliver it."', '"You have {project} and nobody on it. I have a group. {n}."'],
    anxious: ['"I’m afraid they’ll drift if we stay this quiet. {project} would do it, with {n}, I think."', '"We could manage {project}. I’d want {n}, to be safe."', '"If {project} goes elsewhere I think we’ll lose heart. {n} would let us try."'],
  },
};

/** How someone refused last time opens, before asking again. */
const REFUSED: Voices = {
  ambitious: ['"You passed on us last time. I’d like you to see what you’re passing on."', '"Second time of asking. I don’t usually need one."', '"We’re still here, and so is the ask."'],
  quiet: ['"I asked before. It’s still true."', '"Nothing has changed since the last one, I’m afraid."', '"I’ll ask once more, then I’ll stop."'],
  eager: ['"We made do last time! I’d rather not again."', '"Trying again, because they keep asking me!"', '"Not giving up on this one!"'],
  steady: ['"Same ask as before, for the same reason."', '"We carried on without them. It cost what I said it would."', '"You turned this down before. I’d make the same case."'],
  blunt: ['"You said no. This is what no looks like."', '"I told you last time. I’m telling you again."', '"We’ve been here. You passed."'],
  anxious: ['"I know you said no before. I didn’t want to ask twice."', '"I wasn’t sure whether to bring this back to you."', '"I nearly didn’t come back with this."'],
};

/** How someone whose promise came due with this planning opens, when it held and when it didn't. */
const SETTLED: Record<'kept' | 'broken', Voices> = {
  kept: {
    ambitious: ['"I said we’d do it, and we did."', '"You backed us last time. You got what I put my name on."'],
    quiet: ['"It worked out, what you gave us."', '"We did what I said we would."'],
    eager: ['"It worked! They’re still talking about it."', '"Remember what I promised? Done!"'],
    steady: ['"The last heads did what I said they would."', '"You’ve had what I promised for the last ones."'],
    blunt: ['"I kept my word."', '"You gave, I delivered."'],
    anxious: ['"I was relieved it held, last time."', '"I checked twice. What I promised you held."'],
  },
  broken: {
    ambitious: ['"Last time fell short, and that’s on me. This won’t."', '"I owe you one from last time. I mean to pay it."'],
    quiet: ['"It didn’t hold, last time. I know."', '"I was wrong about the last ones."'],
    eager: ['"Last time didn’t come off. We’ve learned a lot!"', '"I know, I know, I promised. This is different."'],
    steady: ['"The last heads didn’t do what I said they would."', '"I missed on the last one. You should weigh that."'],
    blunt: ['"I didn’t deliver last time. I’m asking anyway."', '"I broke my word. You can hold that against me."'],
    anxious: ['"I’m sorry about last time. I’ve been dreading this."', '"I know what I promised, and I know it didn’t happen."'],
  },
};

/** What someone asking says first: that they were refused since their last promise, or how one that just came due came out. */
// @spec DIR-HEAD-010
export function openingVoice(ask: Ask, opening: 'refused' | 'kept' | 'broken', personality: string | undefined): string {
  const voices = opening === 'refused' ? REFUSED : SETTLED[opening];
  const lines = voices[(personality ?? 'steady') as Personality] ?? voices.steady;
  return lines[(ask.opens ?? 0) % lines.length]!;
}

/** How each kind of senior manager names someone who left, asking for heads to stop the leaving. */
const ONE_OF_THEM: Record<Personality, string> = {
  ambitious: '"{name} was going to be my next lead."',
  quiet: '"{name} was one of them."',
  eager: '"We all miss {name}!"',
  steady: '"{name} carried more than the numbers show."',
  blunt: '"{name} went. You’ll have noticed."',
  anxious: '"I keep thinking about {name}."',
};

/** An ask to stop the leaving, naming someone who left when the group knows one. */
// @spec DIR-HEAD-019
export const leaverVoice = (names: readonly string[], personality: string | undefined): string => (names.length ? ` ${(ONE_OF_THEM[(personality ?? 'steady') as Personality] ?? ONE_OF_THEM.steady).replace('{name}', names.at(-1)!)}` : '');

/** An ask in its senior manager's own words. */
// @spec DIR-HEAD-010
export function askVoice(ask: Ask, personality: string | undefined): string {
  const lines = VOICES[ask.kind][(personality ?? 'steady') as Personality] ?? VOICES[ask.kind].steady;
  return lines[ask.voice % lines.length]!.replaceAll(/\{n\} (more )?people/g, (_, more?: string) => `${ask.size} ${more ?? ''}${ask.size === 1 ? 'person' : 'people'}`).replaceAll('{n}', String(ask.size)).replaceAll('{project}', ask.project ?? 'it');
}

/** The sets of asks the heads can cover, each whole, that leave out only asks that no longer fit. */
// @spec DIR-HEAD-011
export function coverable(asks: Ask[], heads: number): Ask[][] {
  const sets: Ask[][] = [];
  for (let mask = 1; mask < 2 ** asks.length; mask++) {
    const set = asks.filter((_, i) => mask & (2 ** i));
    const left = heads - set.reduce((n, a) => n + a.size, 0);
    if (left >= 0 && asks.every((a) => set.includes(a) || a.size > left)) sets.push(set);
  }
  return sets;
}

/** The asks still standing: their senior manager still leads the group. */
// @spec DIR-HEAD-017
export const standing = (sim: SimState, asks: Ask[] | undefined): Ask[] => (asks ?? []).filter((a) => sim.teams[a.groupId] && leaderOf(sim, a.groupId) === a.leadId);

/** Whether the asks need the player: more was asked for than the executive gave. */
export const contested = (asks: Ask[], heads: number) => asks.reduce((n, a) => n + a.size, 0) > heads;
