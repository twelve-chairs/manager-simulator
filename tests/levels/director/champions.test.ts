import { describe, expect, it } from 'vitest';
import { DIRECTOR_TUNING as T, beginQuarter, betsBehind, chooseDirector, directorView, endQuarter, headsLostLastQuarter, leaderOf, type BetOffer, type DirectorState } from '../../../src/levels/director';
import { carryable, championVoice, claimed, drawChampions, leadership } from '../../../src/levels/director/champions';
import { leaverVoice, namedLeavers } from '../../../src/levels/director/asks';
import { PERSONALITIES } from '../../../src/personalities';
import type { SimState } from '../../../src/sim';
import { director } from './fixtures';

const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const offer = (over: Partial<BetOffer> = {}): BetOffer => ({ id: 'bo1', name: 'Atlas', scope: 800, deadlineWeeks: 30, landing: 8, failing: 10, peerId: null, ...over });
const everyone = (level: DirectorState, f: 'easily' | 'within reach' | 'a stretch' | 'too much') => Object.fromEntries(level.groupIds.map((g) => [g, f]));
const bias = (level: DirectorState, sim: SimState, n: number) => Object.fromEntries(level.groupIds.map((g) => [leaderOf(sim, g)!, n]));
/** A quarter holding one bet, wanted by the first group's senior manager unless told otherwise. */
function card(over: Partial<BetOffer> = {}, n = 0) {
  const d = director(3);
  const leads = d.level.groupIds.map((g) => leaderOf(d.sim, g)!);
  const o = offer({ championId: leads[0]!, voice: 0, ...over });
  const level: DirectorState = { ...d.level, asking: bias(d.level, d.sim, n), moments: [{ id: 'm', kind: 'bets', title: 'Strategy bets', text: '', offers: [o], choices: [{ id: 'none', label: '' }], week: 0, day: 0, time: 'morning', status: 'open' }] };
  return { level, sim: d.sim, leads, o };
}
const answer = (c: ReturnType<typeof card>, group: number | null) => ok(chooseDirector(c.level, c.sim, 'm', group === null ? 'none' : `fund:${JSON.stringify({ [c.o.id]: c.level.groupIds[group] })}`));
const note = (sim: SimState, id: string) => sim.people[id]!.history.at(-1)?.note;

describe('who wants a bet', () => {
  // @spec DIR-BET-006
  it('is a senior manager, none wanting two, whose group could carry it and who leads none; one who overstates wants more than that', () => {
    const d = director(3);
    const draw = (f: 'a stretch' | 'too much', n: number, offers = [offer(), offer({ id: 'bo2' })], over: Partial<DirectorState> = {}) => {
      const level = { ...structuredClone(d.level), asking: bias(d.level, d.sim, n), ...over };
      drawChampions(level, d.sim, offers, Object.fromEntries(offers.map((o) => [o.id, everyone(level, f)])));
      return { level, offers };
    };
    const { level, offers } = draw('a stretch', 0);
    const ids = offers.map((o) => o.championId);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) expect(level.groupIds.map((g) => leaderOf(d.sim, g))).toContain(id);
    // they say what they want of the job, so the player knows it now
    for (const id of ids) expect(level.learnedWants[id!]).toBe(true);
    expect(draw('too much', 0).offers.map((o) => o.championId)).toEqual([undefined, undefined]);
    expect(draw('too much', 2).offers.every((o) => o.championId)).toBe(true);
    // someone whose group could carry it speaks before someone whose couldn't
    const mixed = { ...structuredClone(d.level), asking: bias(d.level, d.sim, 2) };
    const one = [offer()];
    drawChampions(mixed, d.sim, one, { bo1: { ...everyone(d.level, 'too much'), [d.level.groupIds[2]!]: 'a stretch' } });
    expect(one[0]!.championId).toBe(leaderOf(d.sim, d.level.groupIds[2]!));
    // a peer it touches wants it done when nobody wants to lead it
    const peer = d.level.peerIds[0]!;
    expect(draw('too much', 0, [offer({ peerId: peer })]).offers[0]!.championId).toBe(peer);
    // leading one already, only those who overstate want another
    const project = (g: string) => Object.values(d.sim.projects).find((p) => p.teamId === g && p.status === 'active')!.id;
    const bets = d.level.groupIds.map((g) => ({ projectId: project(g), groupId: g, landing: 1, failing: 1, peerId: null }));
    expect(draw('a stretch', 0, [offer()], { bets }).offers[0]!.championId).toBeUndefined();
    expect(draw('a stretch', 1, [offer()], { bets }).offers[0]!.championId).toBeTruthy();
  });

  // @spec DIR-BET-006, DIR-VIS-010
  it('says so in lines of their own, and claims more than their group could do when they overstate, never showing the bias', () => {
    const c = card();
    const shown = (n: number, over: Partial<DirectorState> = {}) => directorView({ ...c.level, asking: bias(c.level, c.sim, n), ...over }, c.sim).moments[0]!;
    const fit = shown(0).fit![c.o.id]![c.level.groupIds[0]!]!;
    expect(shown(0).champions![c.o.id]).toMatchObject({ id: c.leads[0], peer: false, claims: fit, led: { landed: 0, of: 0 }, group: c.sim.teams[c.level.groupIds[0]!]!.name });
    expect([claimed({ ...c.level, asking: { x: 2 } }, 'x', 'a stretch'), claimed({ ...c.level, asking: { x: -1 } }, 'x', 'a stretch'), claimed({ ...c.level, asking: { x: 1 } }, 'x', 'easily')]).toEqual(['within reach', 'too much', 'easily']);
    expect(JSON.stringify(shown(2))).not.toMatch(/"asking"|"bias"/);
    const results = [{ week: 0, projectId: 'p', landed: true, leadId: c.leads[0]! }, { week: 1, projectId: 'q', landed: false, leadId: c.leads[0]! }];
    expect(shown(0, { betResults: results }).champions![c.o.id]!.led).toMatchObject({ landed: 1, of: 2, last: { landed: false } });
    // who could lead it, and what each leads already
    expect(shown(0).leads!.map((l) => l.id)).toEqual(c.leads);
    // a champion who has left wants nothing any more
    const gone = structuredClone(c.sim);
    gone.people[c.leads[0]!]!.status = 'departed';
    expect(directorView(c.level, gone).moments[0]!.champions).toEqual({});
    for (const p of PERSONALITIES) {
      const s = structuredClone(c.sim);
      s.people[c.leads[0]!]!.personality = p;
      s.people['x'] = { ...s.people[c.level.peerIds[0]!]!, id: 'x', personality: p };
      for (const championId of [c.leads[0]!, 'x']) {
        const lines = [0, 1, 2].map((voice) => championVoice(s, offer({ championId, voice })));
        expect(new Set(lines).size).toBe(3);
        for (const l of lines) expect(l).toMatch(/^"[^{}]+"$/);
      }
    }
  });

  // @spec DIR-BET-011
  it('is asked of nobody when no group could carry any of them', () => {
    expect(carryable({ a: { g: 'too much' }, b: { g: 'too much' } })).toBe(false);
    expect(carryable({ a: { g: 'too much' }, b: { g: 'a stretch' } })).toBe(true);
    const d = director(2);
    const full = structuredClone(d.sim);
    for (const g of d.level.groupIds) full.teams[g]!.aggregate!.headcount = 0;
    expect(beginQuarter(d.level, full).moments.some((m) => m.kind === 'bets')).toBe(false);
  });
});

describe('giving a bet to someone', () => {
  // @spec DIR-BET-007
  it('pleases whoever wanted it, and is remembered by whoever leads it', () => {
    const c = card();
    const r = answer(c, 0);
    const [me] = c.leads as [string];
    expect(r.sim.people[me]!.trust - c.sim.people[me]!.trust).toBe(T.champion.givenTrust);
    expect(r.sim.people[me]!.motivation).toBeGreaterThan(c.sim.people[me]!.motivation);
    expect(r.sim.people[me]!.history.some((h) => h.note === 'Was given Atlas to lead')).toBe(true);
    expect(r.reaction).toContain(`${c.sim.people[me]!.name} takes Atlas, glad of it.`);
    expect(r.level.bets[0]!.championId).toBe(me);
  });

  // @spec DIR-BET-008
  it('costs only the trust of whoever wanted it and saw it go to someone else, or to nobody', () => {
    const c = card();
    const [me, other] = c.leads as [string, string];
    const passed = answer(c, 1);
    expect(passed.sim.people[me]!.trust - c.sim.people[me]!.trust).toBe(-T.champion.passedTrust);
    expect(passed.sim.people[me]!.motivation).toBe(c.sim.people[me]!.motivation);
    expect(note(passed.sim, me)).toBe(`Wanted to lead Atlas, and saw it go to ${c.sim.people[other]!.name}`);
    expect(passed.reaction).toContain(`${c.sim.people[me]!.name}, who wanted it, hears who got it.`);
    expect(passed.sim.people[other]!.motivation).toBe(c.sim.people[other]!.motivation);
    const none = answer(c, null);
    expect(none.sim.people[me]!.trust - c.sim.people[me]!.trust).toBe(-T.champion.unfundedTrust);
    // and left waiting, the same
    expect(ok(endQuarter(c.level, c.sim)).sim.people[me]!.history.some((h) => h.note === "Wanted to lead Atlas, and it wasn't funded")).toBe(true);
    // a peer is pleased by whoever does it, and not by nobody
    const p = card({ championId: 'peer' });
    const peer = p.level.peerIds[0]!;
    p.level.moments[0]!.offers![0]!.championId = peer;
    expect(answer(p, 1).sim.people[peer]!.trust - p.sim.people[peer]!.trust).toBe(T.champion.peerFunded);
    expect(answer(p, null).sim.people[peer]!.trust - p.sim.people[peer]!.trust).toBe(-T.champion.peerUnfunded);
  });

  // @spec DIR-BET-005
  it('is refused for a group with no senior manager, which the card offers nobody to lead for', () => {
    const c = card();
    const bare = structuredClone(c.sim);
    const g = c.level.groupIds[1]!;
    bare.teams[g]!.leader = null;
    expect(chooseDirector(c.level, bare, 'm', `fund:${JSON.stringify({ bo1: g })}`).ok).toBe(false);
    const m = directorView(c.level, bare).moments[0]!;
    expect([m.leads!.some((l) => l.groupId === g), g in m.fit!.bo1!]).toEqual([false, false]);
  });

  // @spec DIR-BET-009
  it('goes as they lead it: driven by one who wanted it and meant it, slower by one who oversold it, didn’t ask, or leads two', () => {
    const c = card();
    const [me] = c.leads as [string];
    const g = c.level.groupIds[0]!;
    const projects = Object.values(c.sim.projects).filter((p) => p.teamId === g && p.status === 'active').map((p) => p.id);
    const bet = (projectId: string, championId?: string) => ({ projectId, groupId: g, landing: 1, failing: 1, peerId: null, ...(championId && { championId }) });
    const speed = (championId: string | undefined, n: number, bets = 1) => leadership({ ...c.level, asking: { [me]: n }, bets: projects.slice(0, bets).map((p) => bet(p, championId)) }, c.sim, bet(projects[0]!, championId));
    const t = T.champion;
    expect([speed(me, 0), speed(me, 1), speed(undefined, 0), speed('someone', 0)]).toEqual([t.wantedSpeed, -t.keenSlow, -t.unaskedSlow, -t.unaskedSlow]);
    expect(speed(me, 0, 2)).toBeCloseTo(t.wantedSpeed - t.secondSlow);
    // and the quarter's work moves by that share of its scope
    const level = { ...c.level, moments: [], asking: { [me]: 0 }, bets: [bet(projects[0]!, me)] };
    const calm = structuredClone(c.sim);
    calm.teams[g]!.aggregate!.stress = 0;
    const p = calm.projects[projects[0]!]!;
    expect(ok(endQuarter(level, calm)).sim.projects[p.id]!.progress - p.progress).toBe(Math.round(p.scope * t.wantedSpeed));
  });

  // @spec DIR-BET-010, DIR-RECAP-014
  it('lands or fails on whoever leads it, by name', () => {
    const c = card();
    const [me] = c.leads as [string];
    const funded = answer(c, 0);
    const id = funded.level.bets[0]!.projectId;
    const done = structuredClone(funded.sim);
    done.projects[id]!.status = 'completed';
    const end = (sim: SimState) => ok(endQuarter({ ...funded.level, moments: [], completions: { ...funded.level.completions, ...(sim.projects[id]!.status === 'completed' && { [id]: sim.week }) } }, sim));
    const landed = end(done);
    expect(landed.level.betResults.at(-1)).toMatchObject({ landed: true, leadId: me });
    expect(landed.sim.people[me]!.history.some((h) => h.note === 'Landed Atlas')).toBe(true);
    expect(landed.recap.changes.bets).toContain(`Atlas landed under ${c.sim.people[me]!.name}`);
    const late = { ...structuredClone(funded.sim), week: funded.sim.projects[id]!.deadlineWeek + T.bets.grace + 1 };
    const failed = end(late);
    expect(failed.sim.people[me]!.history.some((h) => h.note === 'Led Atlas, and it failed')).toBe(true);
    expect(failed.recap.changes.bets).toContain(`Atlas failed under ${c.sim.people[me]!.name}`);
    expect(failed.level.betResults.at(-1)).toMatchObject({ landed: false, leadId: me });
    expect(failed.level.betResults.at(-1)).not.toHaveProperty('late');
    // shipped, but after its deadline: not called a failure where the review credits shipping it
    const after = { ...structuredClone(done), week: done.projects[id]!.deadlineWeek + 2 };
    const tardy = end(after);
    expect(tardy.level.betResults.at(-1)).toMatchObject({ landed: false, late: true });
    expect(tardy.sim.people[me]!.history.some((h) => h.note === 'Led Atlas, and it shipped too late')).toBe(true);
    expect(tardy.recap.changes.bets).toContain(`Atlas shipped too late to land under ${c.sim.people[me]!.name}`);
  });

  // @spec DIR-RECAP-021
  it('says a bet is behind as the quarter left it, never one done and waiting to land, and not at the quarter’s end', () => {
    const funded = answer(card(), 0);
    const id = funded.level.bets[0]!.projectId;
    const late = structuredClone(funded.sim);
    late.week = late.projects[id]!.deadlineWeek - 1;
    late.projects[id]!.progress = 0;
    const lead = directorView(funded.level, late).bets[0]!.lead;
    expect(betsBehind(funded.level, late)).toEqual([`Atlas${lead ? `, which ${lead} leads,` : ''} is behind`]);
    const done = structuredClone(late);
    done.projects[id]!.status = 'completed';
    expect(betsBehind(funded.level, done)).toEqual([]);
    const ended = ok(endQuarter({ ...funded.level, moments: [] }, late));
    expect(ended.recap.changes.bets.some((b) => b.includes('is behind') || b.includes('is overdue'))).toBe(false);
  });
});

describe('people a group is known for', () => {
  // @spec DIR-ORG-004
  it('are named in each group that joins at the handover, counted among its heads', () => {
    const { level, sim } = director(3);
    for (const g of level.groupIds.slice(1)) {
      const known = Object.values(sim.people).filter((p) => p.teamId === g && p.status === 'aggregated' && p.role === 'engineer');
      expect(known).toHaveLength(T.knownFor);
      expect(known.every((p) => p.performance === 'unrated')).toBe(true);
    }
    const names = Object.values(sim.people).map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });

  // @spec DIR-RECAP-015, DIR-HEAD-019
  it('are named when they leave: in what the quarter lost, and by a senior manager asking to stop the leaving', () => {
    const { level, sim } = director(3);
    const g = level.groupIds[1]!;
    const left = structuredClone(sim);
    const who = Object.values(left.people).filter((p) => p.teamId === g && p.status === 'aggregated')[0]!;
    Object.assign(who, { status: 'departed', departure: { week: sim.week, reason: 'quit' } });
    const now = { ...left, week: sim.week + T.weeksPerQuarter };
    const lost = { ...level, headsLost: [{ week: sim.week, groupId: g, count: 2, regretted: 1, cause: 'motivation' as const }] };
    expect(headsLostLastQuarter(lost, now)[0]!.named).toEqual([who.name]);
    expect(headsLostLastQuarter(lost, { ...now, people: sim.people })[0]).not.toHaveProperty('named');
    expect(namedLeavers(now, g, sim.week + 1)).toEqual([]);
    for (const p of PERSONALITIES) expect(leaverVoice([who.name], p)).toContain(who.name);
    expect(leaverVoice([], 'steady')).toBe('');
    // a transfer is not someone leaving
    who.departure = { week: sim.week, reason: 'transferred' };
    expect(namedLeavers(now, g, sim.week)).toEqual([]);
  });
});
