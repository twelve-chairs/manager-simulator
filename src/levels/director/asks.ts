import { NAMES, band } from '../line-manager';
import { behindScheduleProjects, outputFactor, overdueProjects, TUNING as SIM, type SimState } from '../../sim';
import type { Personality } from '../../personalities';
import { leaderOf, randomInt, unusedName } from './core';
import { DIRECTOR_TUNING as T } from './tuning';
import type { Ask, AskKind, DirectorState, HeadPromise } from './types';

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const late = (sim: SimState) => new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));
const active = (sim: SimState, g: string) => Object.values(sim.projects).filter((p) => p.teamId === g && p.status === 'active').sort((a, b) => (a.id < b.id ? -1 : 1));

/** How far above or below what they need a senior manager asks; theirs for good, drawn once and never shown as a number. */
// @spec DIR-HEAD-010
export function askBias(s: DirectorState, leadId: string): number {
  s.asking ??= {};
  s.asking[leadId] ??= randomInt(s, T.ask.bias);
  return s.asking[leadId];
}

/** Heads a group lost in the two quarters before now, and what drove most of them. */
export function lostLately(level: DirectorState, sim: SimState, g: string) {
  const left = level.headsLost.filter((x) => x.groupId === g && x.week >= sim.week - 2 * T.weeksPerQuarter);
  const over = (cause: string) => left.filter((x) => x.cause === cause).reduce((n, x) => n + x.count, 0);
  return { count: left.reduce((n, x) => n + x.count, 0), cause: over('motivation') >= over('stress') ? ('motivation' as const) : ('stress' as const) };
}

/** The heads that joined a group at the last planning. */
export const joinedLately = (s: DirectorState, sim: SimState, g: string) => (s.promises ?? []).filter((p) => p.groupId === g && sim.week - p.week <= T.headcountEveryQuarters * T.weeksPerQuarter).reduce((n, p) => n + p.count, 0);

/** What a group really needs heads for now, and how many: the work, the strain, the people lost, or room for more. */
// @spec DIR-HEAD-009
function needOf(s: DirectorState, sim: SimState, g: string): { kind: AskKind; need: number; projectId?: string } | null {
  const a = sim.teams[g]!.aggregate!;
  const projects = active(sim, g);
  const behind = late(sim);
  const slipping = projects.filter((p) => behind.has(p.id));
  if (slipping[0]) return { kind: 'deliver', need: clamp(2 + slipping.length, 2, 5), projectId: slipping[0].id };
  if (band(a.stress) >= 3) return { kind: 'ease', need: 3 };
  // Heads that joined at the last planning are people they already have for this.
  const joined = joinedLately(s, sim, g);
  const after = (kind: AskKind, need: number) => (need > joined ? { kind, need: need - joined } : null);
  const lost = lostLately(s, sim, g).count;
  if (lost >= T.ask.lostFrom) return after('keep', clamp(lost, 2, 4));
  return projects.length < T.ask.roomBelow ? after('more', projects.length ? 2 : 3) : null;
}

/** Whether a group is short of people: it needs heads for what it has, not to take on more. */
export function shortOfPeople(s: DirectorState, sim: SimState, g: string): boolean {
  const n = needOf(s, sim, g);
  return n !== null && n.kind !== 'more';
}

/** The work a senior manager offers to take on: more than their group can carry, the more they overstate. */
function offeredWork(s: DirectorState, sim: SimState, g: string, size: number, bias: number, taken: string[]): { project: string; scope: number } {
  const a = sim.teams[g]!.aggregate!;
  const perWeek = (a.headcount + size) * SIM.workPerPersonPerWeek * outputFactor(a.skill, a.motivation, a.stress);
  const share = Math.max(0.2, T.ask.workShare + T.ask.workPerBias * bias);
  const project = unusedName(s, NAMES.programmes, taken);
  taken.push(project);
  return { project, scope: Math.max(50, Math.round(perWeek * T.ask.workWeeks * share)) };
}

/** Each senior manager's ask for heads, one at most, shaded by how they ask. */
// @spec DIR-HEAD-009, DIR-HEAD-010
export function drawAsks(s: DirectorState, sim: SimState, heads: number): Ask[] {
  const taken = Object.values(sim.projects).map((p) => p.name);
  return s.groupIds.flatMap((g): Ask[] => {
    const leadId = sim.teams[g]?.aggregate ? leaderOf(sim, g) : null;
    if (!leadId) return [];
    const bias = askBias(s, leadId);
    const n = needOf(s, sim, g);
    if (!n) return [];
    const size = clamp(n.need + bias, 1, Math.max(1, Math.min(T.ask.most, heads)));
    const made = (s.asksMade ??= {});
    const voice = made[leadId] ?? 0;
    made[leadId] = voice + 1;
    const work = n.kind === 'more' ? offeredWork(s, sim, g, size, bias, taken) : {};
    return [{ groupId: g, leadId, kind: n.kind, need: n.need, size, voice, ...(n.projectId && { projectId: n.projectId, project: sim.projects[n.projectId]!.name }), ...work }];
  });
}

/** A senior manager's latest promise made for heads, once the planning after it has come. */
export const lastPromise = (s: DirectorState, leadId: string): HeadPromise | undefined => s.promises?.filter((p) => p.leadId === leadId && p.outcome !== 'open').at(-1);

/** How many of a senior manager's settled promises held, of how many. */
export function wordOf(s: DirectorState, leadId: string): { kept: number; made: number } {
  const settled = (s.promises ?? []).filter((p) => p.leadId === leadId && p.outcome !== 'open');
  return { kept: settled.filter((p) => p.outcome === 'kept').length, made: settled.length };
}

/** Whether a promise made for heads held, as the next planning comes. */
// @spec DIR-HEAD-013
function held(s: DirectorState, sim: SimState, p: HeadPromise): boolean {
  const g = sim.teams[p.groupId]?.aggregate;
  if (!g) return false;
  if (p.kind === 'ease') return band(g.stress) < 3;
  if (p.kind === 'keep') return s.headsLost.filter((x) => x.groupId === p.groupId && x.week >= p.week).reduce((n, x) => n + x.count, 0) <= T.ask.keepMost;
  const project = p.projectId ? sim.projects[p.projectId] : undefined;
  return project?.status === 'completed' || (project?.status === 'active' && !late(sim).has(project.id));
}

/** Settles the promises made two quarters ago or more: each has held by now, or not. */
// @spec DIR-HEAD-013
export function settlePromises(s: DirectorState, sim: SimState): void {
  for (const p of s.promises ?? []) {
    if (p.outcome === 'open' && sim.week - p.week >= T.headcountEveryQuarters * T.weeksPerQuarter) p.outcome = held(s, sim, p) ? 'kept' : 'broken';
  }
}

/** What heads were promised for, in words: "Atlas back on schedule". */
export function promiseWords(x: { kind: AskKind; project?: string }): string {
  if (x.kind === 'deliver') return `${x.project ?? 'their project'} back on schedule`;
  if (x.kind === 'ease') return 'their people out of the strain';
  if (x.kind === 'keep') return 'no more than one more person leaving';
  return `${x.project ?? 'the new work'} running to schedule`;
}

/** Promises made for heads that came due with the planning and the executive has not heard of yet, in words. */
// @spec DIR-RECAP-012
export function promisesSettled(level: DirectorState, sim: SimState): { leadId: string; text: string }[] {
  return (level.promises ?? [])
    .filter((p) => p.outcome !== 'open' && !p.heard)
    .map((p) => ({ leadId: p.leadId, text: `${sim.people[p.leadId]?.name ?? 'Their senior manager'} promised ${promiseWords(p)} for ${p.count} ${p.count === 1 ? 'head' : 'heads'}. ${p.outcome === 'kept' ? 'It held.' : 'It didn’t hold.'}` }));
}

type Voices = Record<Personality, readonly [string, string]>;
/** How each kind of senior manager asks for heads, in turn; `{n}` is the number and `{project}` the work it is about. */
const VOICES: Record<AskKind, Voices> = {
  deliver: {
    ambitious: ['"Give me {n} and {project} is back on schedule by the next planning. I’ll put my name on that."', '"{project} is winnable. {n} people wins it."'],
    quiet: ['"{project} is slipping. {n} would help. I should have said so earlier."', '"I’ve gone through it twice. It’s {n} people, for {project}."'],
    eager: ['"We can turn {project} around! {n} people and we’re back on it."', '"The team wants {project} to land as much as you do. {n}, and it does."'],
    steady: ['"{project} is behind, and it isn’t effort. {n} people would put it back on schedule."', '"Same plan, {n} more people to carry it. {project} comes back on schedule."'],
    blunt: ['"{project} slips without {n} people. I’d rather you heard that now."', '"Either {project} lands when we said or you keep the heads."'],
    anxious: ['"I keep looking at {project} and it doesn’t add up. I think {n}. Maybe I should ask for more."', '"Please don’t think we’ve been slow. {project} needs {n} people, I’m fairly sure."'],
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
    ambitious: ['"We lost good people and nobody backfilled them. {n}, and the leaving stops."', '"I can’t grow a group that’s leaking. {n} to plug it."'],
    quiet: ['"The ones who left were the ones the others asked. {n} would fill some of that."', '"It’s quieter than it was. I’d like {n} people back."'],
    eager: ['"Let’s show the rest we’re building again! {n} and they’ll stay."', '"New faces would lift everyone. {n}?"'],
    steady: ['"Those who stayed picked up what the others left. {n} would give it back."', '"We’re down people and no work went with them. {n} to make it even."'],
    blunt: ['"People left and you didn’t replace them. {n}, or I lose more."', '"I’ve stopped telling them backfills are coming. Make it true: {n}."'],
    anxious: ['"I think someone else is about to go. {n} might hold it."', '"Every resignation makes the next one easier. {n}, before there’s another."'],
  },
  more: {
    ambitious: ['"We’ve got room, and {project} is sitting there. {n} and it’s ours."', '"Put {project} with us. {n} people, and you’ll be presenting it."'],
    quiet: ['"We could take {project}. With {n}, I’d be comfortable."', '"The group is ready for something. {project}, perhaps, with {n} more."'],
    eager: ['"Let us have {project}! {n} people and we start Monday."', '"They’re asking me what’s next. Can it be {project}, and {n} to do it with?"'],
    steady: ['"We have capacity. {project} fits it with {n} more."', '"{project} is the sensible next thing for us. {n} people covers it."'],
    blunt: ['"My people are under-used. Give us {project} and {n} heads, or lend them out."', '"{project}. {n}. We’d deliver it."'],
    anxious: ['"I’m afraid they’ll drift if we stay this quiet. {project} would do it, with {n}, I think."', '"We could manage {project}. I’d want {n}, to be safe."'],
  },
};

/** How someone refused last time opens, before asking again. */
const REFUSED: Voices = {
  ambitious: ['"You passed on us last time. I’d like you to see what you’re passing on."', '"Second time of asking. I don’t usually need one."'],
  quiet: ['"I asked before. It’s still true."', '"Nothing has changed since the last one, I’m afraid."'],
  eager: ['"We made do last time! I’d rather not again."', '"Trying again, because they keep asking me!"'],
  steady: ['"Same ask as before, for the same reason."', '"We carried on without them. It cost what I said it would."'],
  blunt: ['"You said no. This is what no looks like."', '"I told you last time. I’m telling you again."'],
  anxious: ['"I know you said no before. I didn’t want to ask twice."', '"I wasn’t sure whether to bring this back to you."'],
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

/** What someone whose promise just came due says before asking again. */
// @spec DIR-HEAD-010
export function settledVoice(ask: Ask, outcome: 'kept' | 'broken', personality: string | undefined): string {
  return (SETTLED[outcome][(personality ?? 'steady') as Personality] ?? SETTLED[outcome].steady)[ask.voice % 2]!;
}

/** What someone who was refused since their last promise says before asking again. */
// @spec DIR-HEAD-010
export function refusedVoice(ask: Ask, personality: string | undefined): string {
  return (REFUSED[(personality ?? 'steady') as Personality] ?? REFUSED.steady)[ask.voice % 2]!;
}

/** An ask in its senior manager's own words. */
// @spec DIR-HEAD-010
export function askVoice(ask: Ask, personality: string | undefined): string {
  const lines = VOICES[ask.kind][(personality ?? 'steady') as Personality] ?? VOICES[ask.kind].steady;
  return lines[ask.voice % 2]!.replaceAll(/\{n\} (more )?people/g, (_, more?: string) => `${ask.size} ${more ?? ''}${ask.size === 1 ? 'person' : 'people'}`).replaceAll('{n}', String(ask.size)).replaceAll('{project}', ask.project ?? 'it');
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
