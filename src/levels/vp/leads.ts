import { band } from '../line-manager';
import { askBias, championVoice, claimed, drawAsks, fitOf, nextLine, promisesSettled, roomOf, settlePromises, standing, type Ask, type AskState, type BetFit } from '../director';
import type { Personality } from '../../personalities';
import { leaderOf, nextId, pick } from '../org';
import type { Effect, SimState } from '../../sim';
import { VP_TUNING as T } from './tuning';
import type { VpMoment, VpState } from './types';

/** What asking for heads needs of the VP's state: its divisions, in the shape the director's groups ask in. */
export function askState(s: VpState): AskState {
  return {
    rngState: s.rngState,
    groupIds: s.divisionIds,
    headsLost: s.headsLost.map((x) => ({ ...x, groupId: x.divisionId })),
    asking: (s.asking ??= {}),
    linesSaid: (s.linesSaid ??= {}),
    refused: (s.refused ??= {}),
    promises: (s.promises ??= []),
    askScale: T.ask.scale,
    askEvery: T.quartersPerYear,
    askRoom: T.ask.roomBelow,
    askShare: T.ask.workShare,
  };
}

/** Runs something that draws on the level's generator through its ask state, keeping where the generator got to. */
function drawing<X>(s: VpState, run: (a: AskState) => X): X {
  const a = askState(s);
  const out = run(a);
  s.rngState = a.rngState;
  return out;
}

/** A division's mood as last surveyed, or as it is before any survey. */
export const seen = (s: VpState, sim: SimState, g: string) => s.survey.divisions[g] ?? sim.teams[g]!.aggregate!;
const value = (kind: 'person' | 'team' | 'project', id: string, field: string, amount: number, actionId: string, historyNote?: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: { kind: 'action', actionId }, ...(historyNote && { historyNote }) });

// ---- Asks for heads ----

/** What each director asks of the year's heads. */
// @spec VP-ASK-001
export const yearAsks = (s: VpState, sim: SimState): Ask[] => drawing(s, (a) => drawAsks(a, sim, T.planning.max));

/** Settles the promises made at the last annual planning, once a year has gone by. */
// @spec VP-ASK-005
export const settleYear = (s: VpState, sim: SimState): void => settlePromises(askState(s), sim);

/** Promises for heads that came due with the planning and the CEO has not heard of yet, in words. */
// @spec VP-ASK-005
export const vpPromisesSettled = (s: VpState, sim: SimState) => promisesSettled(askState(s), sim);

/** The asks of a planning whose director still leads the division. */
export const yearStanding = (sim: SimState, m: VpMoment): Ask[] => standing(sim, m.asks);

/** Backs some of the year's asks and refuses the rest: the heads arrive over the year, and the promises are made now. */
// @spec VP-ASK-003, VP-ASK-004
export function backYear(s: VpState, sim: SimState, asks: Ask[], backed: Ask[], routine = false): Effect[] {
  const k = T.ask;
  const effects: Effect[] = [];
  for (const a of backed) {
    let projectId = a.projectId;
    if (a.kind === 'more') {
      projectId = nextId(s, 'project', 'pj', sim.projects);
      effects.push({ type: 'startProject', project: { id: projectId, name: a.project!, teamId: a.groupId, scope: a.scope!, risk: 30, techDebt: 20, deadlineWeek: sim.week + k.workWeeks }, cause: { kind: 'action', actionId: 'vp.planning' } });
    }
    effects.push(value('person', a.leadId, 'trust', k.backedTrust, 'vp.planning', `Was backed for ${a.size} ${a.size === 1 ? 'head' : 'heads'}`));
    // Heads a division had no use for cost it: a late project stops to bring them up to speed, or people sit idle.
    const unneeded = Math.max(0, a.size - a.need);
    const project = a.projectId ? sim.projects[a.projectId] : undefined;
    if (unneeded && a.kind === 'deliver' && project) effects.push(value('project', project.id, 'progress', -Math.min(Math.floor(project.progress), unneeded * k.overSlow), 'vp.planning'));
    else if (unneeded && a.kind !== 'more') effects.push(value('team', a.groupId, 'motivation', -unneeded * k.overMotivation, 'vp.planning'));
    s.promises = [...(s.promises ?? []), { week: sim.week, groupId: a.groupId, leadId: a.leadId, count: a.size, needed: Math.min(a.size, a.need), kind: a.kind, ...(projectId && { projectId }), ...(a.project && { project: a.project }), ...(a.most && { most: a.most }), outcome: 'open', ...(routine && { routine: true as const }) }];
  }
  for (const a of asks.filter((x) => !backed.includes(x))) {
    s.refused = { ...s.refused, [a.leadId]: { week: sim.week, count: a.size } };
    effects.push(value('person', a.leadId, 'trust', -k.refusedTrust, 'vp.planning', `Asked for ${a.size} ${a.size === 1 ? 'head' : 'heads'} and was told no`));
  }
  if (s.year) s.year.to = Object.fromEntries(backed.map((a) => [a.groupId, a.size]));
  return effects;
}

/** Where a quarter's heads go: to the divisions backed at planning, the most still owed first, then to the most stressed. */
// @spec VP-ASK-004, VP-DRIFT-005
export function arrivals(s: VpState, sim: SimState, heads: number): Record<string, number> {
  const owed = { ...s.year?.to };
  const out: Record<string, number> = {};
  const here = s.divisionIds.filter((g) => sim.teams[g]);
  const strained = [...here].sort((x, y) => sim.teams[y]!.aggregate!.stress - sim.teams[x]!.aggregate!.stress || (x < y ? -1 : 1))[0];
  for (let i = 0; i < heads; i++) {
    const g = here.filter((x) => (owed[x] ?? 0) > 0).sort((x, y) => owed[y]! - owed[x]! || (x < y ? -1 : 1))[0] ?? strained;
    if (!g) break;
    if (owed[g]) owed[g] -= 1;
    out[g] = (out[g] ?? 0) + 1;
  }
  if (s.year?.to) s.year.to = owed;
  return out;
}

// ---- The company priority ----

/** How each director's division could carry the company priority by its deadline, beside the work it has. */
// @spec VP-PRIO-005
export function priorityFit(s: VpState, sim: SimState, p: { weeks: number; scope: number }): Record<string, BetFit> {
  return Object.fromEntries(Object.entries(roomOf(sim, s.divisionIds, (g) => seen(s, sim, g), p.weeks)).map(([g, room]) => [g, fitOf(p.scope, room, p.weeks)]));
}

/** The company priority's scope, held to the room of the division with the second most room, so two divisions could carry it within reach. */
// @spec VP-PRIO-012
export function prioritySize(s: VpState, sim: SimState, weeks: number, drawn: number): number {
  const rooms = Object.values(roomOf(sim, s.divisionIds, (g) => seen(s, sim, g), weeks)).sort((a, b) => b - a);
  return rooms.length >= 2 ? Math.max(1, Math.min(drawn, Math.floor(rooms[1]!))) : drawn;
}

/** Which director wants to lead the company priority: one whose division could carry it, or who overstates; none who has just led one. */
// @spec VP-PRIO-006
export function drawLead(s: VpState, sim: SimState, fit: Record<string, BetFit>): { championId?: string; voice?: number; why?: number } {
  return drawing(s, (a) => {
    const wanting = Object.entries(fit).flatMap(([g, could]) => {
      const leadId = leaderOf(sim, g)!;
      return askBias(a, leadId) > 0 || (could !== 'too much' && s.lastPriorityLead !== leadId) ? [{ leadId, could }] : [];
    });
    if (!wanting.length) return {};
    const able = wanting.filter((w) => w.could !== 'too much');
    const { leadId } = pick(a, able.length ? able : wanting);
    s.learnedWants[leadId] = true;
    const p = sim.people[leadId]!;
    return { championId: leadId, voice: nextLine(a, `champion:${p.personality ?? 'steady'}`), why: nextLine(a, `why:${p.want}`) };
  });
}

/** The director who wants the company priority, while they still lead a division, in their words, and what they claim. */
// @spec VP-PRIO-006
export function priorityChampion(s: VpState, sim: SimState, m: VpMoment) {
  const p = m.priority;
  const g = p?.championId ? s.divisionIds.find((x) => sim.teams[x] && leaderOf(sim, x) === p.championId) : undefined;
  if (!p?.championId || !g) return undefined;
  const could = priorityFit(s, sim, p)[g];
  const led = s.priorityResults.filter((r) => r.leadId === p.championId);
  const last = led.at(-1);
  return {
    id: p.championId,
    name: sim.people[p.championId]!.name,
    peer: false,
    group: sim.teams[g]!.name,
    voice: championVoice(sim, p),
    ...(could && { claims: claimed(s, p.championId, could) }),
    led: { landed: led.filter((r) => r.landed).length, of: led.length, ...(last && { last: { name: sim.projects[last.projectId]?.name ?? 'a priority', landed: last.landed, ...(last.late && { late: true as const }) } }), now: [] },
  };
}

/** What placing the company priority does to the directors: whoever is given it, and whoever wanted it and wasn't. */
// @spec VP-PRIO-007
export function priorityPeople(sim: SimState, p: NonNullable<VpMoment['priority']>, leadId: string | null): Effect[] {
  const c = T.lead;
  const champion = p.championId && sim.people[p.championId]?.status === 'active' ? p.championId : undefined;
  const given = leadId ? [value('person', leadId, 'trust', leadId === champion ? c.givenTrust : 0, 'vp.priority', `Was given ${p.name} to lead`), ...(leadId === champion ? [value('person', leadId, 'motivation', c.givenMotivation, 'vp.priority')] : [])] : [];
  if (!champion || champion === leadId) return given;
  return [...given, leadId ? value('person', champion, 'trust', -c.passedTrust, 'vp.priority', `Wanted to lead ${p.name}, and saw it go to ${sim.people[leadId]!.name}`) : value('person', champion, 'trust', -c.nobodyTrust, 'vp.priority', `Wanted to lead ${p.name}, and nobody was given it`)];
}

/** A quarter's work on a priority one director leads, as a share of its scope, by whether they wanted it and meant it. */
// @spec VP-PRIO-008
export function priorityPace(s: VpState, sim: SimState): number {
  const pr = s.priority;
  if (!pr?.led) return 0;
  const leadId = leaderOf(sim, pr.divisionId);
  if (leadId === null || leadId !== pr.championId) return -T.lead.unaskedSlow;
  return (s.asking?.[leadId] ?? 0) > 0 ? -T.lead.keenSlow : T.lead.wantedSpeed;
}

/** What a priority that landed or failed does to the director leading it. */
// @spec VP-PRIO-009
export function priorityOutcome(s: VpState, sim: SimState, landed: boolean): { leadId?: string; effects: Effect[] } {
  const pr = s.priority;
  const leadId = pr?.led ? leaderOf(sim, pr.divisionId) : null;
  if (!pr || !leadId) return { effects: [] };
  const p = sim.projects[pr.projectId];
  const name = p?.name ?? 'the company priority';
  const c = T.lead;
  const how = p?.status === 'completed' ? 'shipped too late' : 'failed';
  return { leadId, effects: landed ? [value('person', leadId, 'motivation', c.landedMotivation, 'vp.priority', `Landed ${name}`), value('person', leadId, 'skill', c.landedSkill, 'vp.priority')] : [value('person', leadId, 'motivation', -c.failedMotivation, 'vp.priority', `Led ${name}, and it ${how}`)] };
}

// ---- Cuts ----

/** The projects a division would give up to lose some heads: furthest from done first, never the company priority. */
// @spec VP-CUT-002
export function givenUp(s: VpState, sim: SimState, g: string, heads: number): { id: string; name: string }[] {
  const a = sim.teams[g]!.aggregate!;
  const projects = Object.values(sim.projects).filter((p) => p.teamId === g && p.status === 'active' && p.id !== s.priority?.projectId);
  const perProject = projects.length ? a.headcount / (projects.length + 1) : 0;
  const out: { id: string; name: string }[] = [];
  let covered = 0;
  for (const p of [...projects].sort((x, y) => x.progress / x.scope - y.progress / y.scope || (x.id < y.id ? -1 : 1))) {
    if (covered >= heads) break;
    out.push({ id: p.id, name: p.name });
    covered += perProject;
  }
  return out;
}

/** How each kind of director answers being asked what they would give up; `{what}` is the work, or nobody's in particular. */
const GIVES: Record<Personality, readonly [string, string]> = {
  ambitious: ['"I’d rather it wasn’t us. If it is, {what} goes."', '"Take {what} and I’ll rebuild. Not twice."'],
  quiet: ['"It would be {what}. They’d take it quietly."', '"If it has to be someone, {what} could stop."'],
  eager: ['"Oh no. {what}, I suppose. They loved that."', '"We’d lose {what}. I’d hate it, but we’d manage."'],
  steady: ['"{what} is the least of what we have."', '"I’d stop {what}, and tell them why myself."'],
  blunt: ['"{what}. Don’t dress it up."', '"Cut {what} and be done. Then leave us alone."'],
  anxious: ['"I’ve been dreading this. {what}, if you must."', '"If we give up {what}, who goes next?"'],
};

/** The same when their division has no work of its own to stop. */
const NOTHING: Record<Personality, string> = {
  ambitious: '"There’s no project to take. You’d be taking my people."',
  quiet: '"We’ve nothing to stop. It would just be people."',
  eager: '"We’d only just made room for something new!"',
  steady: '"There’s no work to stop, so it would be the people themselves."',
  blunt: '"Nothing to cancel. Just names. Pick somewhere else first."',
  anxious: '"We’ve nothing to give but people. They’ll ask why them."',
};

/** Each director's word on what their division would give up. */
// @spec VP-CUT-007
export function cutVoices(s: VpState, sim: SimState, m: VpMoment): { divisionId: string; division: string; lead: string; voice: string; headcount: number; stress: number; motivation: number; gives: string[] }[] {
  return s.divisionIds.flatMap((g) => {
    const leadId = sim.teams[g] ? leaderOf(sim, g) : null;
    if (!leadId) return [];
    const p = sim.people[leadId]!;
    const gives = givenUp(s, sim, g, m.heads ?? 0).map((x) => x.name);
    const personality = (p.personality ?? 'steady') as Personality;
    const lines = GIVES[personality] ?? GIVES.steady;
    const mood = seen(s, sim, g);
    const voice = gives[0] ? lines[s.divisionIds.indexOf(g) % 2]!.replace('{what}', gives[0]) : (NOTHING[personality] ?? NOTHING.steady);
    return [{ divisionId: g, division: sim.teams[g]!.name, lead: p.name, voice, headcount: sim.teams[g]!.aggregate!.headcount, stress: band(mood.stress), motivation: band(mood.motivation), gives }];
  });
}
