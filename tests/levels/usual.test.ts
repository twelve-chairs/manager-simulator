import { describe, expect, it } from 'vitest';
import { FROM_NOW_ON, FROM_NOW_ON_DOES, withUsualAnswers, type UsualState } from '../../src/levels/org/usual';
import type { CareerLevel } from '../../src/loop/types';
import type { ChangeLogEntry, SimState } from '../../src/sim';
import { seniorManagerLevel, type SeniorMoment } from '../../src/levels/senior-manager';
import { directorLevel, reviewChoices, type DirectorMoment } from '../../src/levels/director';
import { vpLevel, type VpMoment } from '../../src/levels/vp';
import { senior } from './senior-manager/fixtures';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

type Card = { id: string; kind: string; status: 'open' | 'answered' | 'waited'; title: string; text: string; choices: { id: string; label: string }[] };
type Fake = { usual?: UsualState; moments: Card[]; n: number; reputation: number; offer: string[] };

const CHOICES = [
  { id: 'yes', label: 'Say yes: it costs nothing' },
  { id: 'no', label: 'Say no' },
];

/** A level with one recurring card a turn, an ask; saying no costs reputation, saying yes nothing. */
const fake: CareerLevel<Fake> = {
  params: { id: 'fake', weeksPerStep: 4, situationLimit: 0, reviewEveryWeeks: 24 },
  start: () => {
    throw new Error('not used');
  },
  beginWeek: (l) => ({ ...l, n: l.n + 1, moments: [{ id: `m${l.n}`, kind: 'ask', status: 'open', title: 'An ask', text: 'They ask.', choices: CHOICES.filter((c) => l.offer.includes(c.id)) }] }),
  moments: (l) => l.moments.map((m) => ({ id: m.id, day: 0, time: 'morning', open: m.status === 'open', title: m.title })),
  plan: () => ({ ok: false, error: 'no habits' }),
  choose(l, sim, id, choiceId) {
    if (!CHOICES.some((c) => c.id === choiceId)) return { ok: false, error: `unknown choice ${choiceId}` };
    const drop = choiceId === 'no' ? 10 : 0;
    const log: ChangeLogEntry[] = drop ? [{ cause: { kind: 'action', actionId: 'fake' }, target: { kind: 'player' }, field: 'reputation', before: l.reputation, after: l.reputation - drop }] : [];
    return { ok: true, level: { ...l, reputation: l.reputation - drop, moments: l.moments.map((m) => (m.id === id ? { ...m, status: 'answered' } : m)) }, sim, log, reaction: choiceId === 'yes' ? 'You say yes.' : 'You say no.' };
  },
  endWeek: (l, sim) => ({ ok: true, level: { ...l, moments: l.moments.map((m) => (m.status === 'open' ? { ...m, status: 'waited' } : m)) }, sim, log: [], recap: { quiet: true } }),
  afterAdvance: (l) => ({ level: l, burnedOut: false }),
  scorecard: () => null,
  assess: () => ({ measures: [] }) as never,
  view: (l) => ({ moments: l.moments.map((m) => ({ id: m.id, choices: m.choices, text: m.text })) }),
};

const level = withUsualAnswers(fake, { cards: { ask: { name: 'Asks' } } });
const sim = { people: {}, teams: {} } as unknown as SimState;
type View = { moments: { id: string; choices: { id: string; label: string }[]; text: string }[]; usual: { kind: string; card: string; answer: string }[] };
const view = (l: Fake) => level.view(l, sim) as View;
const ok = <T>(r: { ok: true } & T | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

/** Begins a turn and answers its card, then ends the turn. */
function turn(l: Fake, choiceId?: string): { level: Fake; recap: unknown } {
  let b = level.beginWeek(l, sim);
  if (choiceId) b = ok(level.choose(b, sim, b.moments[0]!.id, choiceId)).level;
  const e = ok(level.endWeek(b, sim));
  return { level: e.level, recap: e.recap };
}

const start: Fake = { moments: [], n: 0, reputation: 70, offer: ['yes', 'no'] };

describe('usual answers', () => {
  // @spec SENIOR-USUAL-001
  it('offers an answer given the last two times "and the same from now on", beside it, and makes it usual', () => {
    const twice = turn(turn(start, 'yes').level, 'yes').level;
    const b = level.beginWeek(twice, sim);
    expect(view(b).moments[0]!.choices.map((c) => c.id)).toEqual(['yes', `yes${FROM_NOW_ON}`, 'no']);
    expect(view(b).moments[0]!.choices[1]!.label).toBe(`Say yes, and the same from now on: it costs nothing. ${FROM_NOW_ON_DOES}`);
    // an answer that says no cost reads the same, with nothing after it
    const noes = level.beginWeek(turn(turn(start, 'no').level, 'no').level, sim);
    expect(view(noes).moments[0]!.choices.at(-1)!.label).toBe(`Say no, and the same from now on. ${FROM_NOW_ON_DOES}`);
    // not after one, nor after two different answers
    expect(view(level.beginWeek(turn(start, 'yes').level, sim)).moments[0]!.choices).toHaveLength(2);
    expect(view(level.beginWeek(turn(turn(start, 'yes').level, 'no').level, sim)).moments[0]!.choices).toHaveLength(2);
    // turned down, by giving the answer without it, it is not offered again until a new run of answers
    const declined = turn(twice, 'yes').level;
    expect(view(level.beginWeek(declined, sim)).moments[0]!.choices).toHaveLength(2);
    expect(view(level.beginWeek(turn(declined, 'yes').level, sim)).moments[0]!.choices).toHaveLength(2);
    const anew = turn(turn(turn(declined, 'no').level, 'yes').level, 'yes').level;
    expect(view(level.beginWeek(anew, sim)).moments[0]!.choices.map((c) => c.id)).toContain(`yes${FROM_NOW_ON}`);
    // nor an answer that was not offered
    expect(level.choose(b, sim, b.moments[0]!.id, `no${FROM_NOW_ON}`)).toMatchObject({ ok: false });
    const made = ok(level.choose(b, sim, b.moments[0]!.id, `yes${FROM_NOW_ON}`));
    expect(made.reaction).toBe('You say yes.');
    // @spec SENIOR-USUAL-005
    expect(view(made.level).usual).toEqual([{ kind: 'ask', card: 'Asks', answer: 'Say yes' }]);
  });

  // @spec SENIOR-USUAL-002
  it('hides a card with a usual answer, and answers it at the turn’s end with its reaction in the recap', () => {
    let l = turn(turn(start, 'yes').level, 'yes').level;
    const b = level.beginWeek(l, sim);
    l = ok(level.endWeek(ok(level.choose(b, sim, b.moments[0]!.id, `yes${FROM_NOW_ON}`)).level, sim)).level;
    const next = level.beginWeek(l, sim);
    expect(level.moments(next, sim)).toEqual([]);
    const e = ok(level.endWeek(next, sim));
    expect(e.level.moments[0]!.status).toBe('answered');
    expect(e.recap).toEqual({ quiet: true, usual: ['An ask: You say yes.'] });
    // a card that comes without the usual answer on offer is the player's to answer
    const without = level.beginWeek({ ...e.level, offer: ['no'] }, sim);
    expect(level.moments(without, sim)).toHaveLength(1);
    expect(ok(level.endWeek(without, sim)).recap).toEqual({ quiet: true });
  });

  // @spec SENIOR-USUAL-003
  it('drops a usual answer that lowers a band the player sees, and says so when the card comes again', () => {
    let l = turn(turn(start, 'no').level, 'no').level;
    const b = level.beginWeek(l, sim);
    l = ok(level.endWeek(ok(level.choose(b, sim, b.moments[0]!.id, `no${FROM_NOW_ON}`)).level, sim)).level;
    const e = ok(level.endWeek(level.beginWeek({ ...l, reputation: 45 }, sim), sim));
    // 45 to 35 lowers the player's reputation a band
    expect(e.recap).toMatchObject({ usual: ['An ask: You say no.'] });
    expect(view(e.level).usual).toEqual([]);
    const again = level.beginWeek(e.level, sim);
    expect(level.moments(again, sim)).toHaveLength(1);
    expect(view(again).moments[0]!.text).toBe("They ask. Last time your usual answer, say no, cost you standing. It's your call again.");
    // and only until the player answers it
    expect(view(ok(level.choose(again, sim, again.moments[0]!.id, 'yes')).level).moments[0]!.text).toBe('They ask.');
    // 70 to 60 lowers no band, and the usual answer holds
    const held = ok(level.endWeek(level.beginWeek({ ...l, reputation: 70 }, sim), sim));
    expect(view(held.level).usual).toHaveLength(1);
  });

  // @spec SENIOR-USUAL-004
  it('drops a usual answer when the player asks to answer that card each time, and rejects one it does not have', () => {
    let l = turn(turn(start, 'yes').level, 'yes').level;
    const b = level.beginWeek(l, sim);
    l = ok(level.choose(b, sim, b.moments[0]!.id, `yes${FROM_NOW_ON}`)).level;
    const asked = ok(level.plan(l, sim, { kind: 'askEachTime', card: 'ask' })).level;
    expect(view(asked).usual).toEqual([]);
    expect(level.moments(level.beginWeek(asked, sim), sim)).toHaveLength(1);
    expect(level.plan(asked, sim, { kind: 'askEachTime', card: 'ask' })).toMatchObject({ ok: false });
    expect(level.plan(l, sim, { kind: 'askEachTime', card: 'nothing' })).toMatchObject({ ok: false });
    // from a tampered save: names every object has, and a card that is not text
    for (const card of ['__proto__', 'toString', 'constructor']) expect(level.plan(l, sim, { kind: 'askEachTime', card })).toMatchObject({ ok: false });
    expect(level.plan(l, sim, JSON.parse('{"kind":"askEachTime","card":{"toString":1}}'))).toMatchObject({ ok: false });
    expect(level.plan(l, sim, { kind: 'askEachTime' })).toMatchObject({ ok: false });
    // other commands are the level's own
    expect(level.plan(l, sim, { kind: 'habit' })).toEqual({ ok: false, error: 'no habits' });
  });
});

const SENIOR_CHOICES = {
  approval: [{ id: 'approve', label: 'Approve it' }, { id: 'evidence', label: 'Ask for the evidence first: a case that is there goes ahead, one that is not does not, and either way they know you asked' }, { id: 'refuse', label: 'Refuse' }],
  calibrationPrep: [{ id: 'prepare', label: 'Meet them first: rate on what each team delivered (costs you energy)' }, { id: 'leave', label: 'Leave it to them' }],
};
const twiceRunning = (kind: string, choiceId: string): UsualState => ({ streak: { [kind]: { choiceId, count: 2 } }, usual: {}, cost: {} });
const offeredIds = (v: unknown, id: string) => (v as View).moments.find((m) => m.id === id)!.choices.map((c) => c.id);

describe('the levels’ usual answers', () => {
  // @spec SENIOR-USUAL-001, SENIOR-USUAL-002
  it('the senior manager offers them for approval requests and ratings being drafted', () => {
    const { level: l, sim: s } = senior(3);
    const card = (kind: 'approval' | 'calibrationPrep', id: string): SeniorMoment => ({ id, kind, week: 0, day: 0, time: 'morning', status: 'open', title: 'A card', text: 'It comes.', choices: SENIOR_CHOICES[kind], teamId: l.teamIds[0], detail: 'promote' });
    const withCards = { ...l, moments: [card('approval', 'a1'), card('calibrationPrep', 'c1')] };
    expect(offeredIds(seniorManagerLevel.view({ ...withCards, usual: twiceRunning('approval', 'evidence') }, s), 'a1')).toContain(`evidence${FROM_NOW_ON}`);
    expect(offeredIds(seniorManagerLevel.view({ ...withCards, usual: twiceRunning('calibrationPrep', 'prepare') }, s), 'c1')).toContain(`prepare${FROM_NOW_ON}`);
    const usual: UsualState = { streak: {}, usual: { calibrationPrep: { choiceId: 'prepare', words: 'Meet them first' } }, cost: {} };
    expect(seniorManagerLevel.moments({ ...withCards, usual }, s).map((m) => m.id)).not.toContain('c1');
    expect((seniorManagerLevel.view({ ...withCards, usual }, s) as View).usual).toEqual([{ kind: 'calibrationPrep', card: 'Ratings being drafted', answer: 'Meet them first' }]);
  });

  // @spec SENIOR-USUAL-001, SENIOR-USUAL-002, SENIOR-USUAL-006
  it('the senior manager offers one for new work, except while the team it is for is strained', () => {
    const { level: l, sim: s } = senior(3);
    const team = l.teamIds[0]!;
    const card: SeniorMoment = { id: 'n1', kind: 'newWork', week: 0, day: 0, time: 'morning', status: 'open', title: 'New work for the group: a launch', text: 'It comes.', choices: [{ id: 'give', label: 'Give the launch to them: your standing rises' }, { id: 'decline', label: 'Decline the launch' }], teamId: team };
    const withCard = { ...l, moments: [card] };
    const strainedSim = structuredClone(s);
    strainedSim.teams[team]!.aggregate!.stress = 90;
    const calmSim = structuredClone(s);
    calmSim.teams[team]!.aggregate!.stress = 10;
    expect(offeredIds(seniorManagerLevel.view({ ...withCard, usual: twiceRunning('newWork', 'give') }, calmSim), 'n1')).toContain(`give${FROM_NOW_ON}`);
    expect(offeredIds(seniorManagerLevel.view({ ...withCard, usual: twiceRunning('newWork', 'give') }, strainedSim), 'n1')).not.toContain(`give${FROM_NOW_ON}`);
    const usual: UsualState = { streak: {}, usual: { newWork: { choiceId: 'give', words: 'Give it to the team with nothing on' } }, cost: {} };
    expect(seniorManagerLevel.moments({ ...withCard, usual }, calmSim).map((m) => m.id)).not.toContain('n1');
    expect(seniorManagerLevel.moments({ ...withCard, usual }, strainedSim).map((m) => m.id)).toContain('n1');
    const made = seniorManagerLevel.choose({ ...withCard, usual: twiceRunning('newWork', 'give') }, calmSim, 'n1', `give${FROM_NOW_ON}`);
    expect(made.ok).toBe(true);
    if (made.ok) expect((seniorManagerLevel.view(made.level, made.sim) as View).usual).toEqual([{ kind: 'newWork', card: 'New work for the group', answer: 'Give it to the team with nothing on' }]);
  });

  // @spec DIR-USUAL-001
  it('the director offers one for the quarterly review only while the review offers that answer', () => {
    const { level: l, sim: s } = director(3);
    const review = { id: 'r1', kind: 'review', week: 12, day: 4, time: 'afternoon', status: 'open', title: 'The quarterly review', text: 'You present the quarter.', choices: [] } as unknown as DirectorMoment;
    const withReview = { ...l, moments: [review] };
    const on = reviewChoices(l, s).map((c) => c.id);
    const off = ['plain', 'straight'].find((id) => !on.includes(id))!;
    expect(offeredIds(directorLevel.view({ ...withReview, usual: twiceRunning('review', on.at(-1)!) }, s), 'r1')).toContain(`${on.at(-1)}${FROM_NOW_ON}`);
    expect(offeredIds(directorLevel.view({ ...withReview, usual: twiceRunning('review', off) }, s), 'r1').some((id) => id.endsWith(FROM_NOW_ON))).toBe(false);
  });

  // @spec SENIOR-USUAL-007, DIR-USUAL-002
  it('the senior manager and the director offer one for a friction they are told, never for one that came back after their answer', () => {
    const choices = [{ id: 'coach', label: 'Raise it with the manager and coach them through it' }, { id: 'stepIn', label: 'Fix it yourself' }, { id: 'letThem', label: 'Leave it with the manager' }];
    const card = (cameBack: boolean) => ({ id: 't1', kind: 'surfaced', week: 0, day: 0, time: 'morning', status: 'open', title: 'What Search told you', text: 'Your engineers told you something.', choices, ...(cameBack && { cameBack: true }) });
    const usual: UsualState = { streak: {}, usual: { surfaced: { choiceId: 'coach', words: 'Raise it with the manager and coach them through it' } }, cost: {} };
    const sm = senior(3);
    const dr = director(3);
    for (const [lvl, l, s] of [[seniorManagerLevel, sm.level, sm.sim], [directorLevel, dr.level, dr.sim]] as const) {
      const at = (cameBack: boolean, u: UsualState) => ({ ...l, moments: [card(cameBack)], usual: u }) as never;
      // told for the first time: offered, and once usual, answered for the player
      expect(offeredIds((lvl as CareerLevel<never>).view(at(false, twiceRunning('surfaced', 'coach')), s), 't1')).toContain(`coach${FROM_NOW_ON}`);
      expect((lvl as CareerLevel<never>).moments(at(false, usual), s).map((m) => m.id)).not.toContain('t1');
      // came back after the player's own answer: theirs again, and never offered as usual
      expect(offeredIds((lvl as CareerLevel<never>).view(at(true, twiceRunning('surfaced', 'coach')), s), 't1').some((id) => id.endsWith(FROM_NOW_ON))).toBe(false);
      expect((lvl as CareerLevel<never>).moments(at(true, usual), s).map((m) => m.id)).toContain('t1');
    }
    // the director never makes replacing a senior manager usual
    const replace = { ...card(false), choices: [...choices, { id: 'replace', label: 'Replace them' }] };
    expect(offeredIds(directorLevel.view({ ...dr.level, moments: [replace], usual: twiceRunning('surfaced', 'replace') } as never, dr.sim), 't1').some((id) => id.endsWith(FROM_NOW_ON))).toBe(false);
  });

  // @spec SENIOR-USUAL-007, DIR-USUAL-002
  it('lets a card that can never be usual neither count toward the run of answers nor break it', () => {
    // A card offering nothing as usual, as a friction that came back does.
    const never = withUsualAnswers(fake, { cards: { ask: { name: 'Asks' } }, offered: (l, _s, m) => (m.title === 'Came back' ? [] : m.choices) });
    let l: Fake = start;
    const answer = (title: string, choiceId: string) => {
      const b = never.beginWeek(l, sim);
      const card = { ...b, moments: b.moments.map((m) => ({ ...m, title })) };
      l = ok(never.endWeek(ok(never.choose(card, sim, card.moments[0]!.id, choiceId)).level, sim)).level;
    };
    answer('An ask', 'yes');
    answer('Came back', 'no');
    answer('An ask', 'yes');
    const b = never.beginWeek(l, sim);
    expect((never.view(b, sim) as View).moments[0]!.choices.map((c) => c.id)).toContain(`yes${FROM_NOW_ON}`);
  });

  // @spec VP-USUAL-002
  it('the VP offers one for the all-hands, and never gives it where the card does not offer that answer', () => {
    const { level: l, sim: s } = vp(3);
    const hands = (choices: { id: string; label: string }[]) => ({ id: 'h1', kind: 'allHands', week: 12, day: 4, time: 'afternoon', status: 'open', title: 'The all-hands', text: 'You speak to the function.', choices } as unknown as VpMoment);
    const quiet = [{ id: 'plain', label: 'Thank the whole function for the quarter, naming no division: nobody is passed over' }, { id: 'short', label: 'Keep it short' }];
    const view = (choices: typeof quiet, usual: UsualState) => vpLevel.view({ ...l, moments: [hands(choices)], usual }, s) as View;
    expect(view(quiet, twiceRunning('allHands', 'plain')).moments[0]!.choices.map((c) => c.id)).toContain(`plain${FROM_NOW_ON}`);
    const usual: UsualState = { streak: {}, usual: { allHands: { choiceId: 'plain', words: 'Thank the whole function' } }, cost: {} };
    expect(vpLevel.moments({ ...l, moments: [hands(quiet)], usual }, s).map((m) => m.id)).not.toContain('h1');
    expect(view(quiet, usual).usual).toEqual([{ kind: 'allHands', card: 'The all-hands', answer: 'Thank the whole function' }]);
    // A quarter with hard news (here, cuts asked for) offers other choices: the usual answer is not among them, so the card comes to the player.
    const cuts = { ...hands(quiet), id: 'c1', kind: 'cuts', status: 'answered' } as unknown as VpMoment;
    expect(vpLevel.moments({ ...l, moments: [cuts, hands(quiet)], usual }, s).map((m) => m.id)).toContain('h1');
  });

  // @spec VP-USUAL-001
  it('the VP offers one for leadership disputes, named without the peer', () => {
    const { level: l, sim: s } = vp(3);
    const peer = l.peerIds[0]!;
    const dispute = { id: 'd1', kind: 'dispute', week: 0, day: 0, time: 'morning', status: 'open', personId: peer, title: 'A peer disagrees', text: 'You want different things.', choices: [{ id: 'company', label: 'Settle it' }, { id: 'function', label: 'Side with your function' }, { id: 'trade', label: `Broker a trade with ${s.people[peer]!.name}` }] } as unknown as VpMoment;
    const withDispute = { ...l, moments: [dispute], usual: twiceRunning('dispute', 'trade') };
    expect(offeredIds(vpLevel.view(withDispute, s), 'd1')).toEqual(['company', 'function', 'trade', `trade${FROM_NOW_ON}`]);
    const made = vpLevel.choose(withDispute, s, 'd1', `trade${FROM_NOW_ON}`);
    expect(made.ok).toBe(true);
    if (made.ok) expect((vpLevel.view(made.level, made.sim) as View).usual).toEqual([{ kind: 'dispute', card: 'Leadership disputes', answer: 'Broker a trade' }]);
  });
});
