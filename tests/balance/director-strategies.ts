import type { Command } from '../../src/loop';
import type { DirectorMomentSeen, DirectorSeen, DirectorStrategy } from './director';
import { BETTER_CHOICES } from './strategies';
import { pickBetter } from './better';
import { DIRECTOR_ISSUES } from '../../src/levels/director/moments';

const has = (m: DirectorMomentSeen, id: string) => m.choices.some((c) => c.id === id);
const first = (m: DirectorMomentSeen) => m.choices[0]?.id ?? 'wait';
const last = (m: DirectorMomentSeen) => m.choices.at(-1)?.id ?? 'wait';
const prefer = (m: DirectorMomentSeen, order: string[]) => order.find((id) => has(m, id)) ?? first(m);
/** A situation's better choice from the table, or its first choice when that one is not offered. */
const better = (seen: { view?: unknown } | undefined, m: DirectorMomentSeen) => pickBetter(BETTER_CHOICES, { situationId: m.situationId ?? '', text: m.text, choices: m.choices, bound: m.bound ?? {} }, seen?.view);

/** Plan commands that set the director's habits, where they differ from what the view shows. */
function habits(seen: DirectorSeen, want: Partial<Record<'time' | 'staffMeeting' | 'listeningTour', string>>): Command[] {
  return Object.entries(want).flatMap(([habit, value]) => ((seen.view.habits as unknown as Record<string, string>)[habit] === value ? [] : [{ kind: 'plan' as const, command: { kind: 'habit', habit, value } }]));
}

type AskSeen = NonNullable<DirectorMomentSeen['asks']>[number];

/** The set of asks on offer whose members add up to the most by a score. */
function backBest(m: DirectorMomentSeen, score: (a: AskSeen) => number): string {
  const sets = m.choices.filter((c) => c.id.startsWith('back:')).map((c) => ({ id: c.id, total: c.id.slice('back:'.length).split('+').reduce((n, g) => n + score(m.asks!.find((a) => a.groupId === g)!), 0) }));
  return sets.sort((x, y) => y.total - x.total || (x.id < y.id ? -1 : 1))[0]?.id ?? 'hold';
}

/** Ways of answering headcount without reading who asks: the biggest ask, the most stressed group, the calmest. */
// @spec BAL-DIR-008
export const loudestAsk = (m: DirectorMomentSeen) => backBest(m, (a) => a.size ** 3);
export const neediestAsk = (m: DirectorMomentSeen) => backBest(m, (a) => 10 ** a.stress);
/** Taking turns: whoever was told no last time. */
export const turnAsk = (m: DirectorMomentSeen) => backBest(m, (a) => (a.refused === undefined ? 1 : 100));
export const safestAsk = (m: DirectorMomentSeen) => backBest(m, (a) => 10 ** (4 - a.stress));

/** Sound practice: what the group's work and people show, against whether this person's word held. */
// @spec BAL-DIR-008
export function soundAsk(m: DirectorMomentSeen): string {
  const doubted = m.asks!.find((a) => m.choices.some((c) => c.id === `case:${a.groupId}`));
  if (doubted) return `case:${doubted.groupId}`;
  // What the group's work and people call for, as the screen shows them; asking for more than that is a warning.
  const calls = (a: AskSeen) => ({ deliver: Math.min(5, 2 + a.behind), ease: 3, keep: Math.min(4, a.lost) - a.joined, more: (a.projects ? 2 : 3) - a.joined })[a.kind];
  const over = (a: AskSeen) => Math.max(0, a.size - calls(a));
  // Heads carry work: they do little for a group whose people have lost heart, or whose work is all late at once.
  const heart = (a: AskSeen) => Math.min(0, a.motivation - 2);
  const worth = (a: AskSeen) => ({ deliver: 3 + 0.8 * (a.motivation - 2) - (a.behind - 1), ease: 3, keep: 2.6 - 0.8 * a.stress + heart(a), more: 2.8 + heart(a) })[a.kind];
  const word = (a: AskSeen) => (a.last ? (2 * (a.last.kept + 1)) / (a.last.made + 2) - 1 : 0);
  return backBest(m, (a) => Math.max(0.1, worth(a) + word(a) - 1.2 * over(a)));
}

/** The groups in order of their stress as last surveyed, calmest first, ties by id. */
const calmest = (seen: DirectorSeen) => [...seen.view.groups].sort((a, b) => a.stress - b.stress || (a.id < b.id ? -1 : 1)).map((g) => g.id);

export const directorIdle: DirectorStrategy = { name: 'idle', naive: true, choose: () => 'wait' };

export const directorHero: DirectorStrategy = {
  name: 'hero',
  naive: true,
  habits: (seen) => habits(seen, { time: 'upward' }),
  choose(seen, m) {
    if (m.source === 'situation') return first(m);
    if (m.kind === 'bets') {
      const groups = seen.view.groups.map((g) => g.id).filter((g) => !m.leads || m.leads.some((l) => l.groupId === g));
      if (!groups.length) return 'none';
      return `fund:${JSON.stringify(Object.fromEntries((m.offers ?? []).slice(0, 2).map((o, i) => [o.id, groups[i % groups.length]])))}`;
    }
    if (m.kind === 'headcount') return loudestAsk(m);
    return prefer(m, ['decide', 'agree', 'promise', 'hire', 'oneMore', 'leave', 'keep']);
  },
};

export const directorDelegator: DirectorStrategy = {
  name: 'delegator',
  naive: true,
  habits: (seen) => habits(seen, { time: 'organization', staffMeeting: 'fortnightly' }),
  choose: (_seen, m) => (m.source === 'situation' ? first(m) : m.kind === 'headcount' ? safestAsk(m) : prefer(m, ['none', 'coach', 'agree', 'wins', 'claim', 'promote', 'oneMore', 'leave', 'release'])),
};

export const directorContrarian: DirectorStrategy = {
  name: 'contrarian',
  naive: true,
  choose: (_seen, m) => (m.source === 'situation' ? last(m) : prefer(m, ['hold', 'none', 'replace', 'refuse', 'wins', 'claim', 'hire', 'letGo', 'leave', 'release'])),
};

const RANK = { easily: 0, 'within reach': 1, 'a stretch': 2, 'too much': 3 } as const;
type Pair = { offer: NonNullable<DirectorMomentSeen['offers']>[number]; group: string };

/** Funds up to two bets, the best pairs of a bet and who leads it by a score above zero, no one leading two of them. */
function fundBest(seen: DirectorSeen, m: DirectorMomentSeen, score: (p: Pair) => number, most = 2): string {
  const pairs = (m.offers ?? []).flatMap((offer) => calmest(seen).filter((g) => !m.leads || m.leads.some((l) => l.groupId === g)).map((group) => ({ offer, group, score: score({ offer, group }) })));
  const plan: Record<string, string> = {};
  for (const p of pairs.filter((x) => x.score > 0).sort((a, b) => b.score - a.score)) {
    if (Object.keys(plan).length < most && !plan[p.offer.id] && !Object.values(plan).includes(p.group)) plan[p.offer.id] = p.group;
  }
  return Object.keys(plan).length ? `fund:${JSON.stringify(plan)}` : 'none';
}
const fitOf = (m: DirectorMomentSeen, p: Pair) => RANK[m.fit?.[p.offer.id]?.[p.group] ?? 'within reach'];
const leadOf = (m: DirectorMomentSeen, group: string) => m.leads?.find((l) => l.groupId === group);
const perWeek = (p: Pair) => p.offer.scope / p.offer.deadlineWeeks / 1000;

/** Sound practice: what the group could carry, whether its senior manager wants it, means it and leads one already. */
// @spec BAL-DIR-009
export function soundBets(seen: DirectorSeen, m: DirectorMomentSeen): string {
  return fundBest(seen, m, (p) => {
    const fit = fitOf(m, p);
    const lead = leadOf(m, p.group);
    const c = m.champions?.[p.offer.id];
    const wants = c && !c.peer && c.id === lead?.id;
    const oversells = wants && c.claims && RANK[c.claims] < fit;
    return [2, 1.2, 0.2, -1.5][fit]! + (wants ? (oversells ? -1.2 : 1) : -1) - 1.5 * (lead?.leading.length ?? 0) - perWeek(p);
  });
}
/** Ways of placing bets without reading who leads them: whoever asks, the easiest fit, the calmest hands. */
// @spec BAL-DIR-009
export const askerBets = (seen: DirectorSeen, m: DirectorMomentSeen) => fundBest(seen, m, (p) => { const c = m.champions?.[p.offer.id]; return c && !c.peer && c.id === leadOf(m, p.group)?.id ? 1 : 0; });
export const easiestBets = (seen: DirectorSeen, m: DirectorMomentSeen) => fundBest(seen, m, (p) => [3, 2, 0, 0][fitOf(m, p)]! - perWeek(p));
export const sameHandsBets = (seen: DirectorSeen, m: DirectorMomentSeen) => {
  const g = calmest(seen).find((x) => !m.leads || m.leads.some((l) => l.groupId === x));
  const offers = [...(m.offers ?? [])].filter((o) => g && RANK[m.fit?.[o.id]?.[g] ?? 'within reach'] <= 1).slice(0, 2);
  return g && offers.length ? `fund:${JSON.stringify(Object.fromEntries(offers.map((o) => [o.id, g])))}` : 'none';
};

/** Sound practice at the director: the rules in the balance design. */
// @spec BAL-DIR-004
function soundChoice(seen: DirectorSeen, m: DirectorMomentSeen): string {
  if (m.source === 'situation') return better(seen, m);
  if (m.kind === 'headcount') return soundAsk(m);
  if (m.kind === 'bets') {
    return soundBets(seen, m);
  }
  // Build a peer's trust before trading with them: negotiating with a peer who doesn't trust you costs more of it.
  if (m.kind === 'peerAsk') {
    const peer = seen.view.upward.find((u) => u.id === m.personId);
    return peer && peer.trust >= 3 ? 'negotiate' : 'agree';
  }
  // Work far past its date: re-plan it to what can land, rather than claw back a little a quarter.
  if (m.kind === 'trouble' && m.choices.some((c) => c.id === 'replan')) return 'replan';
  // A group in trouble under a senior manager not yet capable: coaching can't fix enough, so take the decision.
  if (m.kind === 'trouble') {
    const lead = seen.view.seniorManagers.find((x) => x.id === m.personId);
    if (lead && lead.skill < 2) return 'decide';
  }
  // A problem above the senior manager is the director's to take: coaching them through it changes nothing.
  if (m.kind === 'surfaced' && DIRECTOR_ISSUES.some((x) => x.above && m.text.includes(x.text))) return 'decide';
  // A quiet review: credit the senior manager who most needs to hear it.
  if (m.kind === 'review' && m.choices.some((c) => c.id.startsWith('credit:'))) {
    const offered = new Set(m.choices.filter((c) => c.id.startsWith('credit:')).map((c) => c.id.slice('credit:'.length)));
    const low = [...seen.view.seniorManagers].filter((x) => offered.has(x.id)).sort((a, b) => a.motivation - b.motivation || (a.id < b.id ? -1 : 1))[0];
    if (low) return `credit:${low.id}`;
  }
  if (m.kind === 'review' && m.choices.some((c) => c.id === 'straight')) return soundReview(seen, m);
  return prefer(m, ['coach', 'pair', 'straight', 'plain', 'promote', 'letGo', 'splitPromote', 'merge', 'keep']);
}

/** Whether a goal about a peer's trust is not met yet, as the view shows its progress. */
const peerGoalOpen = (seen: DirectorSeen) => seen.view.goals.some((g) => ['Not trusting', 'No warmer yet', 'Trusts you less'].includes(g.progress));

/** Sound practice's time: balanced, and upward while the executive's goal about a peer's trust is not met. */
const soundTime = (seen: DirectorSeen) => ({ time: peerGoalOpen(seen) ? 'upward' : 'balanced' });

export const directorSound: DirectorStrategy = { name: 'sound', naive: false, habits: (seen) => habits(seen, soundTime(seen)), choose: soundChoice };

export const directorSoundTour: DirectorStrategy = { name: 'sound-tour', naive: false, habits: (seen) => habits(seen, { ...soundTime(seen), listeningTour: 'quarterly' }), choose: soundChoice };

/** A troubled quarter's review: more time for work that can't make its dates, the dates stood by otherwise. */
function soundReview(seen: DirectorSeen, m: DirectorMomentSeen): string {
  const ask = m.choices.find((c) => c.id.startsWith('time:'));
  const p = ask && seen.view.groups.flatMap((g) => g.projects).find((x) => `time:${x.id}` === ask.id);
  if (!ask || !p) return 'straight';
  const share = p.progress / p.scope;
  return p.schedule === 'overdue' ? (share < 0.95 ? ask.id : 'straight') : share < 0.75 ? ask.id : 'straight';
}

/** Sound practice in everything but a troubled quarter's review, answered by one rule. */
// @spec BAL-DIR-010
export const blindReview = (name: string, answer: (m: DirectorMomentSeen) => string): DirectorStrategy => ({ ...directorSound, name, choose: (seen, m) => (m.source === 'level' && m.kind === 'review' && m.choices.some((c) => c.id === 'straight') ? answer(m) : soundChoice(seen, m)) });

/** Sound practice in everything but bets, placed by a rule that does not read who leads them. */
// @spec BAL-DIR-009
export const blindBets = (name: string, answer: (seen: DirectorSeen, m: DirectorMomentSeen) => string): DirectorStrategy => ({ ...directorSound, name, choose: (seen, m) => (m.source === 'level' && m.kind === 'bets' ? answer(seen, m) : soundChoice(seen, m)) });

/** Sound practice in everything but headcount, answered by a rule that does not read who asks. */
// @spec BAL-DIR-008
export const blindAt = (name: string, answer: (m: DirectorMomentSeen) => string): DirectorStrategy => ({ ...directorSound, name, choose: (seen, m) => (m.source === 'level' && m.kind === 'headcount' ? answer(m) : soundChoice(seen, m)) });

export const DIRECTOR_STRATEGIES: DirectorStrategy[] = [directorIdle, directorHero, directorDelegator, directorContrarian, directorSound, directorSoundTour];
