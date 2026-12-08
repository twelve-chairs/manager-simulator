import { leaderOf, pick, random } from '../org';
import type { Personality } from '../../personalities';
import { behindScheduleProjects, overdueProjects, type Effect, type SimState } from '../../sim';
import { VP_TUNING as T } from './tuning';
import type { DealKind, PeerDeal, VpMoment, VpState } from './types';

type Draft = Omit<VpMoment, 'id' | 'week' | 'day' | 'time' | 'status'>;

const ACTION = 'vp.peerAsk';
const value = (kind: 'person' | 'team' | 'project', id: string, field: string, amount: number, historyNote?: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: { kind: 'action', actionId: ACTION }, ...(historyNote && { historyNote }) });
const nameOf = (sim: SimState, id: string) => sim.people[id]?.name ?? 'They';

/** How a peer says they would repay, by whether they do so squarely or only where it suits them, worded so that no ask repeats the one before, or that peer's own last. */
const VOICES: Record<'square' | 'sharp', Record<Personality, readonly string[]>> = {
  square: {
    ambitious: ['“I pay what I owe. Ask anyone I’ve owed.”', '“I settle up before anyone has to ask.”', '“You’ll see it back, and people will hear you helped.”'],
    quiet: ['“I’ll remember it.”', '“I won’t forget. I never have.”', '“You’ll have it back.”'],
    eager: ['“I’d owe you one, and I mean it. Write it down!”', '“Tell me what it’s worth to you and it goes in my plan today!”', '“Help me now and I’ll be first in line when you need it!”'],
    steady: ['“Name what you’d want for it, and I’ll stand by it.”', '“When you need it back, come to me, and it’s done.”', '“I keep a list of what I owe, and I clear it.”'],
    blunt: ['“Fair’s fair. Tell me what you want back.”', '“I don’t like owing, so I’ll pay.”', '“Help me and I’ll help you. That’s the deal.”'],
    anxious: ['“I’d make it right. I hate owing people.”', '“I’d keep a note of it until it was paid back.”', '“I won’t sleep until I’ve paid you back.”'],
  },
  sharp: {
    ambitious: ['“Do this and we both look good. We can talk about the rest later.”', '“It puts us both in a strong position. Let’s not get into terms yet.”', '“Think of how this looks upstairs. The rest will follow.”'],
    quiet: ['“We’ll see, after.”', '“Let’s see how things go.”', '“Maybe. Ask me then.”'],
    eager: ['“You’re the best! We’ll sort out the details some other time!”', '“You’d be saving me! I’m sure we’ll work something out!”', '“Amazing, I knew I could count on you! Details later!”'],
    steady: ['“I can’t say what the year will bring, but I’d try.”', '“Things move around a lot here, so I’d rather not put a date on anything.”', '“I’ll do what I can, when I know what that is.”'],
    blunt: ['“I need them. What I can do for you, we’ll see.”', '“Don’t ask me to promise much.”', '“I’m short now. Later is later.”'],
    anxious: ['“I’d promise, but everything changes so fast.”', '“I want to say yes to something back, but who knows where I’ll be by then?”', '“I’d want to help back, if nothing else comes up, and something always does.”'],
  },
};

/** The words of a peer who repays only where it suits them, for a reader of them. */
export const SHARP_VOICES: readonly string[] = Object.values(VOICES.sharp).flat();

/** What a peer needs people for, in turn. */
const NEEDS = ['a launch that is slipping', 'a migration nobody left understands', 'an audit that has come early', 'a gap three leavers made', 'a customer about to walk'] as const;

const WHAT: Record<DealKind, { ask: string; owes: string; kept: string; broken: string }> = {
  heads: { ask: 'their backing for your heads at the next annual planning', owes: 'backing for your heads at annual planning', kept: 'backed your heads at annual planning, as agreed', broken: 'said nothing for your heads at annual planning, though they owed it' },
  help: { ask: 'people for your company priority, if it runs late', owes: 'people for your company priority, if it runs late', kept: 'lent people to your company priority, as agreed', broken: 'kept their people when your company priority ran late, though they owed some' },
  cut: { ask: 'their taking part of your cut, if the company asks for one', owes: 'a part of your cut, if the company asks for one', kept: 'took part of your cut, as agreed', broken: 'left your cut to you, though they owed a part of it' },
};

/** Whether a peer repays squarely, or only where it suits them; theirs for good, drawn once and never shown. */
// @spec VP-PEER-002
function mannerOf(s: VpState, id: string): 'square' | 'sharp' {
  s.manners ??= {};
  s.manners[id] ??= random(s) < T.peerAsk.square ? 'square' : 'sharp';
  return s.manners[id];
}

/** What a peer owes the player, still open. */
export const owedBy = (s: VpState, id: string): PeerDeal[] => (s.deals ?? []).filter((d) => d.peerId === id && d.outcome === 'open');

/** How a peer's deals that came due came out. */
export function wordOf(s: VpState, id: string): { kept: number; of: number } {
  const due = (s.deals ?? []).filter((d) => d.peerId === id && d.outcome !== 'open');
  return { kept: due.filter((d) => d.outcome === 'kept').length, of: due.length };
}

/** Whether the last thing a peer owed came due and was not repaid. */
const letDown = (s: VpState, id: string) => (s.deals ?? []).filter((d) => d.peerId === id && d.outcome !== 'open').at(-1)?.outcome === 'broken';

const lentLately = (s: VpState, sim: SimState, g: string) => s.lent?.[g] !== undefined && sim.week - s.lent[g] < T.peerAsk.lentWeeks;

/** How a peer has repaid what came due, said on their ask; nothing before anything came due. */
// @spec VP-PEER-010
function recordLine(s: VpState, peer: string): string {
  const { kept, of } = wordOf(s, peer);
  if (!of) return '';
  if (of === 1) return kept ? ' They made good on the one thing they owed you.' : ' They did not make good on the one thing they owed you.';
  return ` They have made good on ${kept ? kept : 'none'} of the ${of} things they owed you.`;
}

/** A peer's ask to borrow people from a division, with what the player could ask for back. */
// @spec VP-PEER-001, VP-PEER-003
export function drawPeerAsk(s: VpState, sim: SimState): Draft | null {
  const peers = s.peerIds.filter((id) => sim.people[id]?.status === 'active');
  const divisions = s.divisionIds.filter((g) => sim.teams[g]?.aggregate && leaderOf(sim, g));
  if (!peers.length || !divisions.length || random(s) >= T.peerAsk.chance) return null;
  const others = peers.filter((id) => id !== s.lastPeerAsk);
  const peer = pick(s, others.length ? others : peers);
  const g = pick(s, divisions);
  s.lastPeerAsk = peer;
  const who = nameOf(sim, peer);
  const p = sim.people[peer]!;
  const manner = mannerOf(s, peer);
  const team = sim.teams[g]!;
  const count = Math.max(2, Math.round(team.aggregate!.headcount * T.peerAsk.share));
  const need = NEEDS[(s.peerAsks = (s.peerAsks ?? 0) + 1) % NEEDS.length]!;
  const voice = voiceOf(s, peer, manner, (p.personality ?? 'steady') as Personality);
  const tired = lentLately(s, sim, g);
  return {
    kind: 'peerAsk', personId: peer, divisionId: g, lend: { count, tired }, title: `${who} asks for help`,
    text: `${who} has ${need}, and asks for ${count} of ${team.name}’s people for half a year. ${voice}${recordLine(s, peer)} Left to wait, it reads as a no.`,
    choices: askChoices(s, sim, peer, g, tired),
  };
}

/** The line a peer's ask carries: the first in their manner and personality that neither the last ask nor their own last one used. */
// @spec VP-PEER-001, VP-PEER-002
function voiceOf(s: VpState, peer: string, manner: 'square' | 'sharp', personality: Personality): string {
  const lines = VOICES[manner][personality] ?? VOICES[manner].steady;
  const said = s.peerSaid ?? { own: {} };
  const line = lines.find((l) => l !== said.last && l !== said.own[peer]) ?? lines[0]!;
  s.peerSaid = { last: line, own: { ...said.own, [peer]: line } };
  return line;
}

/** What the player can answer an ask: lend for something the peer does not owe already, lend for nothing, or refuse. */
// @spec VP-PEER-003
function askChoices(s: VpState, sim: SimState, peer: string, g: string, tired: boolean): VpMoment['choices'] {
  const who = nameOf(sim, peer);
  const team = sim.teams[g]!;
  const owing = new Set(owedBy(s, peer).map((d) => d.what));
  const kinds = (['heads', 'help', 'cut'] as const).filter((k) => !owing.has(k) && (k !== 'cut' || !s.cut.asked));
  const cost = `${team.name} gets busier and any project it runs slows${tired ? ', twice as much: it lent people already this year' : ''}`;
  const refused = letDown(s, peer)
    ? { id: 'owed', label: `Not until ${who} makes good on what they owed: they can’t hold it against you` }
    : { id: 'refuse', label: `Refuse: ${who} trusts you less` };
  return [
    ...kinds.map((k) => ({ id: `for:${k}`, label: `Lend them, for ${WHAT[k].ask}. ${cost}` })),
    { id: 'give', label: `Lend them and ask for nothing: ${who} trusts you much more. ${cost}` },
    refused,
  ];
}

/** Lends a division's people, for something or for nothing, or refuses. */
// @spec VP-PEER-004
export function answerPeerAsk(s: VpState, sim: SimState, m: VpMoment, choiceId: string): { effects: Effect[]; reaction: string } {
  const t = T.peerAsk;
  const peer = m.personId!;
  const g = m.divisionId!;
  const who = nameOf(sim, peer);
  const team = sim.teams[g];
  if (choiceId === 'owed') return { effects: [value('person', peer, 'trust', 0, 'Was refused until they made good')], reaction: `${who} has no answer to that. They know what they owe.` };
  if (choiceId === 'refuse' || !team?.aggregate) return { effects: [value('person', peer, 'trust', -t.refuseTrust, 'Asked you for people, and was told no')], reaction: `${who} takes the no, and remembers it.` };
  const times = m.lend?.tired ? 2 : 1;
  const count = m.lend?.count ?? 2;
  const lead = leaderOf(sim, g);
  const effects: Effect[] = [value('team', g, 'stress', t.stress * times)];
  for (const p of Object.values(sim.projects)) if (p.status === 'active' && p.teamId === g) effects.push(value('project', p.id, 'progress', -Math.min(Math.floor(p.progress), Math.round(p.scope * t.slow * times))));
  if (lead) effects.push(value('person', lead, 'trust', -t.leadTrust, `Lent ${count} people to ${who}`));
  s.lent = { ...s.lent, [g]: sim.week };
  if (choiceId === 'give') {
    effects.push(value('person', peer, 'trust', t.giveTrust, `Was lent ${count} of ${team.name}’s people, for nothing`));
    return { effects, reaction: `${who} hadn’t expected that, and won’t forget it. ${team.name} makes do without them.` };
  }
  const what = choiceId.slice('for:'.length) as DealKind;
  s.deals = [...(s.deals ?? []), { peerId: peer, week: sim.week, what, divisionId: g, outcome: 'open' }];
  effects.push(value('person', peer, 'trust', t.dealTrust, `Was lent ${count} of ${team.name}’s people, and owes you ${WHAT[what].owes}`));
  return { effects, reaction: `${who} shakes on it. ${team.name} makes do without them, and you are owed ${WHAT[what].owes}.` };
}

/** Whether a peer repays now: one who repays squarely unless they have stopped trusting the player, one who doesn't only while they trust them. */
// @spec VP-PEER-005
const repays = (s: VpState, sim: SimState, d: PeerDeal) => (sim.people[d.peerId]?.trust ?? 0) >= (mannerOf(s, d.peerId) === 'square' ? T.peerAsk.squareAt : T.peerAsk.sharpAt);

/** Settles what peers owe of a kind, now that it is called on: who repaid, and who didn't. */
// @spec VP-PEER-005, VP-PEER-006
export function callIn(s: VpState, sim: SimState, what: DealKind): { kept: string[]; broken: string[]; effects: Effect[] } {
  const out = { kept: [] as string[], broken: [] as string[], effects: [] as Effect[] };
  s.deals = (s.deals ?? []).map((d) => {
    if (d.what !== what || d.outcome !== 'open' || sim.people[d.peerId]?.status !== 'active') return d;
    const kept = repays(s, sim, d);
    const who = nameOf(sim, d.peerId);
    (kept ? out.kept : out.broken).push(who);
    const words = kept ? WHAT[what].kept : WHAT[what].broken;
    out.effects.push(value('person', d.peerId, 'trust', 0, words.charAt(0).toUpperCase() + words.slice(1)));
    s.peersTold = [...(s.peersTold ?? []), `${who} ${words}.`];
    return { ...d, outcome: kept ? 'kept' : 'broken' };
  });
  // @spec VP-PEER-009
  // An ask of theirs still open was drawn before this was settled: what they owe, and whether they let the player down, have changed.
  const settled = new Set(s.deals.filter((d) => d.what === what && d.outcome !== 'open').map((d) => d.peerId));
  for (const m of s.moments) if (m.kind === 'peerAsk' && m.status === 'open' && settled.has(m.personId!) && sim.teams[m.divisionId!]?.aggregate) m.choices = askChoices(s, sim, m.personId!, m.divisionId!, m.lend?.tired ?? false);
  return out;
}

/** The company priority's help from peers who owe it, in the quarter it comes due, when it won't make it alone. */
// @spec VP-PEER-006
export function priorityHelp(s: VpState, sim: SimState): Effect[] {
  const p = s.priority ? sim.projects[s.priority.projectId] : undefined;
  if (p?.status !== 'active' || p.deadlineWeek > sim.week + T.weeksPerQuarter) return [];
  const late = new Set([...behindScheduleProjects(sim), ...overdueProjects(sim)].map((x) => x.id));
  if (!late.has(p.id) && p.progress >= p.scope * T.peerAsk.helpBelow) return [];
  const { kept, effects } = callIn(s, sim, 'help');
  const left = Math.max(0, p.scope - p.progress - 1);
  const add = Math.min(left, Math.round(p.scope * T.peerAsk.helpShare * kept.length));
  return [...effects, ...(add > 0 ? [value('project', p.id, 'progress', add)] : [])];
}

/** A peer's account with the player, in words: what they owe, and how they have kept their word. */
// @spec VP-PEER-007
export function accountOf(s: VpState, id: string): string[] {
  const { kept, of } = wordOf(s, id);
  return [...owedBy(s, id).map((d) => `Owes you ${WHAT[d.what].owes}`), ...(of ? [`Has made good on ${kept} of ${of}`] : [])];
}
