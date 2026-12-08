import { describe, expect, it } from 'vitest';
import { SHARP_VOICES, VP_TUNING as T, afterAdvanceVp, beginQuarter, chooseVp, endQuarter, vpLevel, vpView, type VpMoment, type VpState } from '../../../src/levels/vp';
import { accountOf, callIn, drawPeerAsk, priorityHelp } from '../../../src/levels/vp/peers';
import { waitMoments } from '../../../src/levels/vp/moments';
import { leaderOf } from '../../../src/levels/org';
import type { SimState } from '../../../src/sim';
import { vp } from './fixtures';

const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const P = T.peerAsk;
const edit = (sim: SimState, change: (s: SimState) => void) => {
  const copy = structuredClone(sim);
  change(copy);
  return copy;
};
/** A peer's ask drawn at the start of a VP run, with both peers' manner as given. */
function asked(manner: 'square' | 'sharp' = 'square', more: Partial<VpState> = {}) {
  const { level, sim } = vp(4);
  const s: VpState = { ...structuredClone(level), ...more, manners: Object.fromEntries(level.peerIds.map((id) => [id, manner])) };
  let draft = null;
  while (!draft) draft = drawPeerAsk(s, sim);
  const m: VpMoment = { ...draft, id: 'm', week: 2, day: 0, time: 'morning', status: 'open' };
  return { s: { ...s, moments: [m] }, sim, m, peer: m.personId!, g: m.divisionId! };
}
const ids = (m: { choices: { id: string }[] }) => m.choices.map((c) => c.id);
const trust = (sim: SimState, id: string) => sim.people[id]!.trust;
const notes = (sim: SimState, id: string) => sim.people[id]!.history.map((h) => h.note);
const deal = (s: VpState, what: 'heads' | 'help' | 'cut', over: object = {}) => ({ peerId: s.peerIds[0]!, week: 0, what, divisionId: s.divisionIds[0]!, outcome: 'open' as const, ...over });

describe('a peer’s ask', () => {
  // @spec VP-PEER-001, VP-PEER-002, VP-PEER-003
  it('asks for people of a division in the peer’s own manner, for things they could owe back', () => {
    const { s, sim, m, peer, g } = asked('square');
    expect(m.title).toBe(`${sim.people[peer]!.name} asks for help`);
    expect(m.text).toContain(`asks for ${m.lend!.count} of ${sim.teams[g]!.name}’s people for half a year. “`);
    expect(m.lend!.count).toBe(Math.max(2, Math.round(sim.teams[g]!.aggregate!.headcount * P.share)));
    expect(ids(m)).toEqual(['for:heads', 'for:help', 'for:cut', 'give', 'refuse']);
    expect(SHARP_VOICES.some((v) => m.text.includes(v))).toBe(false);
    const sharp = asked('sharp');
    expect(SHARP_VOICES.some((v) => sharp.m.text.includes(v))).toBe(true);
    // not what that peer owes already, nor a cut the company has asked for
    const owing = asked('square', { deals: s.peerIds.map((peerId) => deal(s, 'heads', { peerId })), cut: { asked: true, waves: [] } });
    expect(ids(owing.m)).toEqual(['for:help', 'give', 'refuse']);
    // the next asks in turn, and how each repays is never shown
    expect(s.lastPeerAsk).toBe(peer);
    const next = structuredClone(s);
    let again = null;
    while (!again) again = drawPeerAsk(next, sim);
    expect(again.personId).not.toBe(peer);
    expect(JSON.stringify(vpView(s, sim))).not.toMatch(/square|sharp|manner/);
  });

  // @spec VP-PEER-010
  it('says on an ask how the peer repaid what came due, once anything has', () => {
    const record = (outcomes: ('kept' | 'broken' | 'open')[]) => {
      const { level } = vp(4);
      const peers = level.peerIds;
      return asked('square', { deals: peers.flatMap((peerId) => outcomes.map((outcome) => ({ peerId, week: 0, what: 'heads' as const, divisionId: level.divisionIds[0]!, outcome }))) }).m.text;
    };
    expect(record([])).not.toMatch(/made good/);
    expect(record(['open'])).not.toMatch(/made good/);
    expect(record(['kept'])).toContain(' They made good on the one thing they owed you. Left to wait');
    expect(record(['broken'])).toContain(' They did not make good on the one thing they owed you.');
    expect(record(['kept', 'broken', 'broken'])).toContain(' They have made good on 1 of the 3 things they owed you.');
    expect(record(['broken', 'broken'])).toContain(' They have made good on none of the 2 things they owed you.');
  });

  // @spec VP-PEER-001
  it('never words an ask’s line as the ask before it did, or that peer’s last, even from peers alike in manner and personality', () => {
    for (const manner of ['square', 'sharp'] as const) {
      const { s, sim, m } = asked(manner);
      const alike = edit(sim, (x) => s.peerIds.forEach((id) => (x.people[id]!.personality = 'eager')));
      const line = (text: string) => /“.*”/.exec(text)![0];
      let last = line(m.text);
      const own: Record<string, string> = { [m.personId!]: last };
      const level = structuredClone(s);
      for (let i = 0; i < 12; i++) {
        let next = null;
        while (!next) next = drawPeerAsk(level, alike);
        expect(line(next.text)).not.toBe(last);
        // nor as the same peer's own last ask: two peers asking by turns must not each settle on a line
        expect(line(next.text)).not.toBe(own[next.personId!]);
        last = own[next.personId!] = line(next.text);
        expect(next.text).toContain('Left to wait, it reads as a no.');
      }
    }
  });

  // @spec VP-PEER-009
  it('offers what it can once what the peer owed is settled in the same quarter', () => {
    const { s, sim, peer } = asked('sharp', { deals: [] });
    const open = { ...s, deals: [deal(s, 'heads', { peerId: peer })] };
    const before = structuredClone(open);
    before.moments = [{ ...before.moments[0]!, choices: before.moments[0]!.choices.filter((c) => c.id !== 'for:heads') }];
    callIn(before, edit(sim, (x) => (x.people[peer]!.trust = P.sharpAt - 1)), 'heads');
    expect(before.deals[0]!.outcome).toBe('broken');
    expect(ids(before.moments[0]!)).toEqual(['for:heads', 'for:help', 'for:cut', 'give', 'owed']);
    // an ask already answered keeps its choices
    const answered = structuredClone(open);
    answered.moments = [{ ...answered.moments[0]!, status: 'answered' }];
    const was = ids(answered.moments[0]!);
    callIn(answered, sim, 'heads');
    expect(ids(answered.moments[0]!)).toEqual(was);
  });

  // @spec VP-PEER-003
  it('says what lending costs whatever the division comes to run, and reads as a sentence whatever is owed', () => {
    const { m, sim, g } = asked();
    const label = (id: string) => m.choices.find((c) => c.id === id)!.label;
    expect(label('for:cut')).toMatch(/^Lend them, for their taking part of your cut, if the company asks for one\./);
    for (const id of ['for:heads', 'for:help', 'for:cut', 'give']) expect(label(id)).toContain(`${sim.teams[g]!.name} gets busier and any project it runs slows`);
  });

  // @spec VP-PEER-003, VP-PEER-004
  it('costs the division and its director when people are lent, twice over within the year, and earns the peer’s trust', () => {
    const { s, sim: s0, m, peer, g } = asked();
    const sim = edit(s0, (x) => {
      x.people[peer]!.trust = 50;
      x.teams[g]!.aggregate!.stress = 20;
      for (const p of Object.values(x.projects)) if (p.teamId === g) p.progress = Math.floor(p.scope / 2);
    });
    const lead = leaderOf(sim, g)!;
    const r = ok(chooseVp(s, sim, 'm', 'for:heads'));
    expect(r.level.deals).toMatchObject([{ peerId: peer, what: 'heads', divisionId: g, outcome: 'open' }]);
    expect(r.sim.teams[g]!.aggregate!.stress).toBe(20 + P.stress);
    expect([trust(r.sim, peer), trust(r.sim, lead)]).toEqual([50 + P.dealTrust, trust(sim, lead) - P.leadTrust]);
    for (const p of Object.values(sim.projects)) if (p.teamId === g && p.status === 'active') expect(r.sim.projects[p.id]!.progress).toBe(p.progress - Math.min(Math.floor(p.progress), Math.round(p.scope * P.slow)));
    expect(notes(r.sim, lead).at(-1)).toBe(`Lent ${m.lend!.count} people to ${sim.people[peer]!.name}`);
    expect(notes(r.sim, peer).at(-1)).toContain('owes you backing for your heads');
    expect(r.reaction).toMatch(/you are owed backing for your heads at annual planning\.$/);
    const given = ok(chooseVp(s, sim, 'm', 'give'));
    expect([given.level.deals ?? [], trust(given.sim, peer)]).toEqual([[], 50 + P.giveTrust]);
    const no = ok(chooseVp(s, sim, 'm', 'refuse'));
    expect([trust(no.sim, peer), no.sim.teams[g]!.aggregate!.stress]).toEqual([50 - P.refuseTrust, 20]);
    // left to wait, it is refused
    expect(trust(waitMoments(structuredClone(s), sim, []), peer)).toBe(50 - P.refuseTrust);
    const tired = asked('square', { lent: Object.fromEntries(s.divisionIds.map((d) => [d, sim.week - 1])) });
    expect(tired.m.lend!.tired).toBe(true);
    expect(tired.m.choices.find((c) => c.id === 'give')!.label).toContain('twice as much');
    const twice = ok(chooseVp(tired.s, edit(tired.sim, (x) => (x.teams[tired.g]!.aggregate!.stress = 20)), 'm', 'give'));
    expect(twice.sim.teams[tired.g]!.aggregate!.stress).toBe(20 + 2 * P.stress);
  });

  // @spec VP-PEER-003
  it('can be refused at no cost by one who did not make good on what they owed', () => {
    const { level } = vp(4);
    const broken = level.peerIds.map((peerId) => deal(level, 'heads', { peerId, outcome: 'broken' }));
    const { s, sim, m, peer } = asked('sharp', { deals: broken });
    expect(ids(m)).toContain('owed');
    expect(ids(m)).not.toContain('refuse');
    expect(trust(ok(chooseVp(s, sim, 'm', 'owed')).sim, peer)).toBe(trust(sim, peer));
  });
});

describe('what peers owe', () => {
  // @spec VP-PEER-005
  it('is made good by a square peer unless they have stopped trusting the player, and by a sharp one only while they trust them a great deal', () => {
    const settles = (manner: 'square' | 'sharp', t: number) => {
      const { level, sim } = vp(4);
      const s: VpState = { ...structuredClone(level), manners: { [level.peerIds[0]!]: manner }, deals: [deal(level, 'heads')] };
      callIn(s, edit(sim, (x) => (x.people[level.peerIds[0]!]!.trust = t)), 'heads');
      return s.deals![0]!.outcome;
    };
    expect([settles('square', P.squareAt), settles('square', P.squareAt - 1), settles('sharp', P.sharpAt), settles('sharp', P.sharpAt - 1)]).toEqual(['kept', 'broken', 'kept', 'broken']);
  });

  // @spec VP-PEER-006, VP-PEER-007, VP-PEER-008
  it('brings heads at annual planning, named in the reaction, on the card and in the recap', () => {
    const { level, sim } = vp(4);
    const plan: VpMoment = { id: 'm', kind: 'planning', planned: 8, asks: [], week: 0, day: 0, time: 'morning', title: 'x', text: '', status: 'open', choices: ['plan', 'more', 'give'].map((id) => ({ id, label: id })) };
    const [a, b] = level.peerIds as [string, string];
    const s: VpState = { ...level, habits: { ...level.habits, firstTeam: 'leadership' }, moments: [plan], manners: { [a]: 'square', [b]: 'sharp' }, deals: [deal(level, 'heads', { peerId: a }), deal(level, 'heads', { peerId: b })] };
    expect(accountOf(s, a)).toEqual(['Owes you backing for your heads at annual planning']);
    const low = edit(sim, (x) => { x.people[a]!.trust = 60; x.people[b]!.trust = 60; });
    const r = ok(chooseVp(s, low, 'm', 'plan'));
    expect(r.level.year!.given).toBe(8 + P.heads);
    expect(r.reaction).toContain(`${sim.people[a]!.name} backs you, as agreed: ${P.heads} more heads. ${sim.people[b]!.name} owed you their backing, and says nothing.`);
    expect([accountOf(r.level, a), accountOf(r.level, b)]).toEqual([['Has made good on 1 of 1'], ['Has made good on 0 of 1']]);
    expect(vpView(r.level, r.sim).leadership.find((u) => u.id === a)!.account).toEqual(['Has made good on 1 of 1']);
    expect(notes(r.sim, a).at(-1)).toBe('Backed your heads at annual planning, as agreed');
    const told = ok(endQuarter(r.level, r.sim)).recap.changes.peers!;
    expect(told).toEqual([`${sim.people[a]!.name} backed your heads at annual planning, as agreed.`, `${sim.people[b]!.name} said nothing for your heads at annual planning, though they owed it.`]);
    // told once
    expect(beginQuarter(r.level, r.sim).peersTold).toBeUndefined();
  });

  // @spec VP-PEER-006
  it('brings people to a company priority in the quarter it comes due, when it would not make it alone', () => {
    const { level, sim } = vp(4);
    const pid = Object.values(sim.projects).find((p) => p.teamId === level.divisionIds[0] && p.status === 'active')!.id;
    const with_ = (done: number, left: number) => {
      const s: VpState = { ...structuredClone(level), manners: { [level.peerIds[0]!]: 'square' }, deals: [deal(level, 'help')], priority: { projectId: pid, divisionId: level.divisionIds[0]!, stake: 10, week: sim.week, spreadSlow: 0 } };
      const at = edit(sim, (x) => { Object.assign(x.projects[pid]!, { scope: 1000, progress: 1000 * done, startWeek: x.week - 20, deadlineWeek: x.week + left }); x.people[level.peerIds[0]!]!.trust = 60; });
      return { effects: priorityHelp(s, at), s };
    };
    const helped = with_(0.4, 10);
    expect(helped.effects).toContainEqual(expect.objectContaining({ field: 'progress', amount: Math.round(1000 * P.helpShare) }));
    expect(helped.s.deals![0]!.outcome).toBe('kept');
    // not before it comes due, nor when it will make it
    expect(with_(0.4, 30).s.deals![0]!.outcome).toBe('open');
    expect(with_(0.99, 10).s.deals![0]!.outcome).toBe('open');
  });

  // @spec VP-PEER-006
  it('takes part of a cut, said as the company asks for it', () => {
    let checked = 0;
    for (let seed = 1; seed <= 60 && !checked; seed++) {
      const { level, sim: s0 } = vp(seed);
      const sim = edit(s0, (x) => { x.week += T.cuts.fromQuarter * T.weeksPerQuarter; for (const id of level.peerIds) x.people[id]!.trust = 60; });
      const [a, b] = level.peerIds as [string, string];
      const base: VpState = { ...level, rngState: seed, manners: { [a]: 'square', [b]: 'sharp' } };
      const alone = beginQuarter(base, sim).moments.find((m) => m.kind === 'cuts');
      if (!alone) continue;
      checked++;
      const s = beginQuarter({ ...base, deals: [deal(level, 'cut', { peerId: a }), deal(level, 'cut', { peerId: b })] }, sim);
      const m = s.moments.find((x) => x.kind === 'cuts')!;
      expect(m.heads).toBe(alone.heads! - Math.round(alone.heads! * P.cutShare));
      expect(m.text).toContain(`${sim.people[a]!.name} takes ${alone.heads! - m.heads!} of them, as agreed: ${m.heads} are left. ${sim.people[b]!.name} owed you a part of it, and looks away.`);
      expect(s.peersTold).toHaveLength(2);
    }
    expect(checked).toBe(1);
  });

  // @spec VP-PEER-004
  it('is not answerable once the peer has gone, and survives the quarter as plain data', () => {
    const { s, sim, peer } = asked();
    expect(vpLevel.moments(s, sim)[0]!.open).toBe(true);
    expect(vpLevel.moments(s, edit(sim, (x) => (x.people[peer]!.status = 'departed')))[0]!.open).toBe(false);
    const r = ok(chooseVp(s, sim, 'm', 'for:cut'));
    expect(JSON.parse(JSON.stringify(afterAdvanceVp(r.level, { ...r.sim, week: r.sim.week + 13 }).level)).deals).toEqual(r.level.deals);
  });
});
