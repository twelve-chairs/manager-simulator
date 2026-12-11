import { SHARP_VOICES } from '../../src/levels/vp';
import type { Command } from '../../src/loop';
import { BETTER_CHOICES } from './strategies';
import { pickBetter } from './better';
import type { VpMomentSeen, VpSeen, VpStrategy } from './vp';

const has = (m: VpMomentSeen, id: string) => m.choices.some((c) => c.id === id);
const first = (m: VpMomentSeen) => m.choices[0]?.id ?? 'wait';
const last = (m: VpMomentSeen) => m.choices.at(-1)?.id ?? 'wait';
const prefer = (m: VpMomentSeen, order: string[]) => order.find((id) => has(m, id)) ?? first(m);
const better = (seen: { view?: unknown } | undefined, m: VpMomentSeen) => pickBetter(BETTER_CHOICES, { situationId: m.situationId ?? '', text: m.text, choices: m.choices, bound: m.bound ?? {} }, seen?.view);

/** Plan commands that set the VP's habits, where they differ from what the view shows. */
function habits(seen: VpSeen, want: Partial<Record<'firstTeam' | 'directors', string>>): Command[] {
  return Object.entries(want).flatMap(([habit, value]) => ((seen.view.habits as unknown as Record<string, string>)[habit] === value ? [] : [{ kind: 'plan' as const, command: { kind: 'habit', habit, value } }]));
}

/** Putting a named division on the company priority: the first offered, or the calmest as last surveyed. */
const firstDivision = (m: VpMomentSeen) => m.choices.find((c) => c.id.startsWith('one:'))?.id ?? 'spread';
function calmestDivision(seen: VpSeen, m: VpMomentSeen): string {
  const offered = new Set(m.choices.filter((c) => c.id.startsWith('one:')).map((c) => c.id.slice('one:'.length)));
  const calm = [...seen.view.divisions].filter((d) => offered.has(d.id)).sort((a, b) => a.stress - b.stress || (a.id < b.id ? -1 : 1))[0];
  return calm ? `one:${calm.id}` : 'spread';
}

type Ask = NonNullable<VpMomentSeen['asks']>[number];
/** The set of asks on offer whose members add up to the most by a score. */
function backBest(m: VpMomentSeen, score: (a: Ask) => number): string {
  const sets = m.choices.filter((c) => c.id.startsWith('back:')).map((c) => ({ id: c.id, total: c.id.slice('back:'.length).split('+').reduce((n, g) => n + score(m.asks!.find((a) => a.groupId === g)!), 0) }));
  return sets.sort((x, y) => y.total - x.total || (x.id < y.id ? -1 : 1))[0]?.id ?? 'strain';
}
/** Ways of giving the year's heads without reading who asks. */
// @spec BAL-VP-007
export const vpLoudest = (m: VpMomentSeen) => backBest(m, (a) => a.size ** 3);
export const vpNeediest = (m: VpMomentSeen) => backBest(m, (a) => 10 ** a.stress);
export const vpSafest = (m: VpMomentSeen) => backBest(m, (a) => 10 ** (4 - a.stress));
/** Sound practice: what the division's work and people call for, against whether this director's word held. */
// @spec BAL-VP-007
export function vpSoundAsk(m: VpMomentSeen): string {
  const calls = (a: Ask) => ({ deliver: Math.min(5, 2 + a.behind), ease: 3, keep: Math.min(4, a.lost / 3), more: a.projects ? 2 : 3 })[a.kind] * 3;
  const word = (a: Ask) => (a.last ? (2 * (a.last.kept + 1)) / (a.last.made + 2) - 1 : 0);
  // Bringing work back is the surest; heads don't stop people leaving over motivation; new work runs late when it was sized to a mood that won't last, or for more people than it needs.
  const worth = (a: Ask) => ({ deliver: 3, ease: 2, keep: 0.6, more: 2.4 - 0.7 * Math.max(0, a.motivation - 2) })[a.kind];
  return backBest(m, (a) => Math.max(0.05, worth(a) + 0.5 * word(a) - 0.35 * Math.max(0, a.size - calls(a))));
}

const RANK = { easily: 0, 'within reach': 1, 'a stretch': 2, 'too much': 3 } as const;
/** Sound practice: what the division could carry, whether its director wants it and means it, and whether they led the last. */
// @spec BAL-VP-008
export function vpSoundLead(seen: VpSeen, m: VpMomentSeen): string {
  const scored = (m.leads ?? []).map((l) => {
    const fit = RANK[m.fit?.[l.groupId] ?? 'within reach'];
    const wants = m.champion?.id === l.id;
    const oversells = wants && m.champion?.claims && RANK[m.champion.claims] < fit;
    const again = m.choices.find((c) => c.id === `one:${l.groupId}`)?.label.includes('second running');
    const calm = seen.view.divisions.find((d) => d.id === l.groupId)?.stress ?? 2;
    return { g: l.groupId, score: [2, 1.2, 0.2, -1.5][fit]! + (wants ? (oversells ? -1.2 : 1) : -0.4) - (again ? 0.5 : 0) - 0.3 * calm };
  });
  const best = scored.sort((a, b) => b.score - a.score || (a.g < b.g ? -1 : 1))[0];
  return best ? `one:${best.g}` : calmestDivision(seen, m);
}
/** Ways of placing the priority without reading who leads it: whoever asks, the calmest hands. */
// @spec BAL-VP-008
export const vpAsker = (seen: VpSeen, m: VpMomentSeen) => { const l = m.leads?.find((x) => x.id === m.champion?.id); return l ? `one:${l.groupId}` : calmestDivision(seen, m); };
export const vpCalmest = (seen: VpSeen, m: VpMomentSeen) => calmestDivision(seen, m);

/** A single cut from the division that can best bear it: the most motivated, then the largest. */
const cutFrom = (m: VpMomentSeen) => {
  const v = [...(m.voices ?? [])].sort((a, b) => b.motivation - a.motivation || a.stress - b.stress || b.headcount - a.headcount)[0];
  return v ? `once:${v.divisionId}` : 'across';
};

export const vpIdle: VpStrategy = { name: 'idle', naive: true, choose: () => 'wait' };

export const vpHero: VpStrategy = {
  name: 'hero',
  naive: true,
  habits: (seen) => habits(seen, { firstTeam: 'function', directors: 'review' }),
  choose: (_seen, m) => {
    if (m.source === 'situation') return first(m);
    if (m.kind === 'planning' && m.heads !== undefined) return vpLoudest(m);
    return m.kind === 'priority' ? firstDivision(m) : prefer(m, ['more', 'function', 'decide', 'ease', 'across', 'celebrate', 'hire', 'oneMore', 'keep']);
  },
};

export const vpDelegator: VpStrategy = {
  name: 'delegator',
  naive: true,
  choose: (_seen, m) => (m.source === 'situation' ? first(m) : m.kind === 'planning' && m.heads !== undefined ? vpSafest(m) : prefer(m, ['plan', 'spread', 'company', 'give', 'together', 'leave', 'across', 'short', 'promote', 'oneMore', 'release'])),
};

export const vpContrarian: VpStrategy = {
  name: 'contrarian',
  naive: true,
  habits: (seen) => habits(seen, { firstTeam: 'function' }),
  choose: (_seen, m) => (m.source === 'situation' ? last(m) : prefer(m, ['strain', 'more', 'push', 'function', 'refuse', 'leave', 'waves', 'celebrate', 'hire', 'letGo', 'release'])),
};

/** A trade works with a peer who is at least neutral, and suits a division with no project behind; otherwise settle it on what the company needs. */
function vpDispute(seen: VpSeen, m: VpMomentSeen): string {
  const trust = seen.view.leadership.find((u) => u.id === m.personId)?.trust ?? 0;
  const behind = seen.view.divisions.find((d) => d.id === m.divisionId)?.projects.some((p) => p.schedule !== 'onSchedule') ?? true;
  return trust >= 2 && !behind && m.choices.some((c) => c.id === 'trade') ? 'trade' : 'company';
}

/** A peer's ask: refused while their division can't spare anyone, or they owe and won't pay; lent for something to a peer whose word is good. */
function vpPeerAsk(seen: VpSeen, m: VpMomentSeen): string {
  const offered = (id: string) => m.choices.some((c) => c.id === id);
  if (offered('owed')) return 'owed';
  const d = seen.view.divisions.find((x) => x.id === m.divisionId);
  const peer = seen.view.leadership.find((u) => u.id === m.personId);
  const spare = d && d.stress < 3 && !m.lend?.tired && !d.projects.some((p) => p.schedule !== 'onSchedule');
  if (!spare) return 'refuse';
  const sharp = SHARP_VOICES.some((v) => m.text.includes(v));
  if (sharp && (peer?.trust ?? 0) < 4) return 'refuse';
  return ['for:heads', 'for:cut', 'for:help'].find(offered) ?? 'refuse';
}

/** Sound practice at the VP: the rules in the balance design. */
// @spec BAL-VP-004
function soundChoice(seen: VpSeen, m: VpMomentSeen): string {
  if (m.source === 'situation') return better(seen, m);
  if (m.kind === 'priority') return vpSoundLead(seen, m);
  if (m.kind === 'planning' && m.heads !== undefined) return vpSoundAsk(m);
  if (m.kind === 'cuts') return cutFrom(m);
  if (m.kind === 'dispute') return vpDispute(seen, m);
  if (m.kind === 'peerAsk') return vpPeerAsk(seen, m);
  // A division losing people: lift its heart when low motivation drives it, ease its load when the strain does.
  if (m.kind === 'leaving') return m.text.includes('Mostly it’s the strain.') ? 'ease' : 'listen';
  // With no hard news to tell, name the division that most needs it: the least motivated as last surveyed.
  if (m.kind === 'allHands' && m.choices.some((c) => c.id.startsWith('spotlight:'))) {
    const offered = new Set(m.choices.filter((c) => c.id.startsWith('spotlight:')).map((c) => c.id.slice('spotlight:'.length)));
    const low = [...seen.view.divisions].filter((d) => offered.has(d.id)).sort((a, b) => a.motivation - b.motivation || (a.id < b.id ? -1 : 1))[0];
    if (low) return `spotlight:${low.id}`;
  }
  return prefer(m, ['plan', 'together', 'once', 'truth', 'plain', 'promote', 'letGo', 'keep']);
}

const SOUND_HABITS = { firstTeam: 'leadership', directors: 'stepBack' } as const;

export const vpSound: VpStrategy = { name: 'sound', naive: false, habits: (seen) => habits(seen, SOUND_HABITS), choose: soundChoice };

export const vpSoundReview: VpStrategy = { name: 'sound-review', naive: false, habits: (seen) => habits(seen, { ...SOUND_HABITS, directors: 'review' }), choose: soundChoice };

/** Sound practice in everything but one lever, answered by a rule that does not read who asks. */
// @spec BAL-VP-007, BAL-VP-008
export const vpBlind = (name: string, kind: 'asks' | 'lead' | 'dispute' | 'peerAsk', answer: (seen: VpSeen, m: VpMomentSeen) => string): VpStrategy => ({ ...vpSound, name, choose: (seen, m) => (m.source === 'level' && ((kind === 'asks' && m.kind === 'planning' && m.heads !== undefined) || (kind === 'lead' && m.kind === 'priority') || (kind === 'dispute' && m.kind === 'dispute') || (kind === 'peerAsk' && m.kind === 'peerAsk')) ? answer(seen, m) : soundChoice(seen, m)) });

export const VP_STRATEGIES: VpStrategy[] = [vpIdle, vpHero, vpDelegator, vpContrarian, vpSound, vpSoundReview];
