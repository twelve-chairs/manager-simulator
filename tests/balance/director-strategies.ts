import type { Command } from '../../src/loop';
import type { DirectorMomentSeen, DirectorSeen, DirectorStrategy } from './director';
import { BETTER_CHOICES } from './strategies';
import { DIRECTOR_ISSUES } from '../../src/levels/director/moments';

const has = (m: DirectorMomentSeen, id: string) => m.choices.some((c) => c.id === id);
const first = (m: DirectorMomentSeen) => m.choices[0]?.id ?? 'wait';
const last = (m: DirectorMomentSeen) => m.choices.at(-1)?.id ?? 'wait';
const prefer = (m: DirectorMomentSeen, order: string[]) => order.find((id) => has(m, id)) ?? first(m);
/** A situation's better choice from the table, or its first choice when that one is not offered. */
const better = (m: DirectorMomentSeen) => {
  const id = BETTER_CHOICES[m.situationId ?? ''];
  return id && has(m, id) ? id : first(m);
};

/** Plan commands that set the director's habits, where they differ from what the view shows. */
function habits(seen: DirectorSeen, want: Partial<Record<'time' | 'staffMeeting' | 'listeningTour', string>>): Command[] {
  return Object.entries(want).flatMap(([habit, value]) => ((seen.view.habits as unknown as Record<string, string>)[habit] === value ? [] : [{ kind: 'plan' as const, command: { kind: 'habit', habit, value } }]));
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
      const groups = seen.view.groups.map((g) => g.id);
      return `fund:${JSON.stringify(Object.fromEntries((m.offers ?? []).slice(0, 2).map((o, i) => [o.id, groups[i % groups.length]])))}`;
    }
    return prefer(m, ['neediest', 'decide', 'agree', 'promise', 'hire', 'oneMore', 'leave', 'keep']);
  },
};

export const directorDelegator: DirectorStrategy = {
  name: 'delegator',
  naive: true,
  habits: (seen) => habits(seen, { time: 'organization', staffMeeting: 'fortnightly' }),
  choose: (_seen, m) => (m.source === 'situation' ? first(m) : prefer(m, ['spread', 'none', 'coach', 'agree', 'wins', 'claim', 'promote', 'oneMore', 'leave', 'release'])),
};

export const directorContrarian: DirectorStrategy = {
  name: 'contrarian',
  naive: true,
  choose: (_seen, m) => (m.source === 'situation' ? last(m) : prefer(m, ['hold', 'none', 'replace', 'refuse', 'wins', 'claim', 'hire', 'letGo', 'leave', 'release'])),
};

/** Sound practice at the director: the rules in the balance design. */
// @spec BAL-DIR-004
function soundChoice(seen: DirectorSeen, m: DirectorMomentSeen): string {
  if (m.source === 'situation') return better(m);
  if (m.kind === 'bets') {
    // The bet a group can carry, as the screen says it: the offer and group it calls easiest, then the least work per week.
    const rank = { easily: 0, 'within reach': 1, 'a stretch': 2, 'too much': 3 } as const;
    const pairs = (m.offers ?? []).flatMap((o) => calmest(seen).map((g) => ({ o, g, fit: rank[m.fit?.[o.id]?.[g] ?? 'within reach'] })));
    const best = pairs.filter((x) => x.fit <= 1).sort((a, b) => a.fit - b.fit || a.o.scope / a.o.deadlineWeeks - b.o.scope / b.o.deadlineWeeks)[0];
    return best ? `fund:${JSON.stringify({ [best.o.id]: best.g })}` : 'none';
  }
  // Build a peer's trust before trading with them: negotiating with a peer who doesn't trust you costs more of it.
  if (m.kind === 'peerAsk') {
    const peer = seen.view.upward.find((u) => u.id === m.personId);
    return peer && peer.trust >= 3 ? 'negotiate' : 'agree';
  }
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
  return prefer(m, ['spread', 'coach', 'straight', 'plain', 'promote', 'letGo', 'splitPromote', 'merge', 'keep']);
}

/** Whether a goal about a peer's trust is not met yet, as the view shows its progress. */
const peerGoalOpen = (seen: DirectorSeen) => seen.view.goals.some((g) => ['Not trusting', 'No warmer yet', 'Trusts you less'].includes(g.progress));

/** Sound practice's time: balanced, and upward while the executive's goal about a peer's trust is not met. */
const soundTime = (seen: DirectorSeen) => ({ time: peerGoalOpen(seen) ? 'upward' : 'balanced' });

export const directorSound: DirectorStrategy = { name: 'sound', naive: false, habits: (seen) => habits(seen, soundTime(seen)), choose: soundChoice };

export const directorSoundTour: DirectorStrategy = { name: 'sound-tour', naive: false, habits: (seen) => habits(seen, { ...soundTime(seen), listeningTour: 'quarterly' }), choose: soundChoice };

export const DIRECTOR_STRATEGIES: DirectorStrategy[] = [directorIdle, directorHero, directorDelegator, directorContrarian, directorSound, directorSoundTour];
