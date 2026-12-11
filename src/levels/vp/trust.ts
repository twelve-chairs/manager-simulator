import type { CareerLevel } from '../../loop/types';
import type { Cause, ChangeLogEntry } from '../../sim';
import type { VpRecap } from './recap';
import type { VpState } from './types';

/** What the recap calls each cause of a leadership team member's trust moving, by action or rule id and direction. */
const TRUST_WORDS: Record<string, { up: string; down: string }> = {
  'vp.planning': { up: 'annual planning', down: 'annual planning' },
  'vp.dispute': { up: 'a leadership dispute', down: 'a leadership dispute' },
  // The habit raises the leadership team's trust when they come first, and lowers it when the function does.
  'vp.firstTeam': { up: 'putting the leadership team first', down: 'putting your function first' },
  'vp.priority': { up: 'the company priority', down: 'the company priority' },
  'vp.peerAsk': { up: 'a peer’s ask', down: 'a peer’s ask' },
  situation: { up: 'something you answered', down: 'something you answered' },
};

const keyOf = (c: Cause) => (c.kind === 'action' ? c.actionId : c.kind === 'rule' ? c.ruleId : 'situation');
const members = (l: VpState) => [l.ceoId, ...l.peerIds];

/** Adds a change log's moves of the leadership team's trust to what is remembered since the last recap, by cause. */
function record(level: VpState, log: readonly ChangeLogEntry[]): VpState {
  const ids = members(level);
  const out = structuredClone(level.trustMoved ?? {});
  for (const e of log) {
    if (e.target.kind !== 'person' || e.field !== 'trust' || !ids.includes(e.target.id)) continue;
    if (typeof e.before !== 'number' || typeof e.after !== 'number') continue;
    const sums = (out[e.target.id] ??= {});
    const key = keyOf(e.cause);
    sums[key] = (sums[key] ?? 0) + e.after - e.before;
  }
  return { ...level, trustMoved: out };
}

/** The one or two named causes that moved a member's trust most in the direction it moved, each by at least a point. */
function causes(moved: Record<string, number> | undefined, up: boolean): string[] {
  return Object.entries(moved ?? {})
    .map(([key, n]) => ({ key, push: up ? n : -n }))
    .filter((x) => x.push >= 1 && TRUST_WORDS[x.key])
    .sort((a, b) => b.push - a.push || a.key.localeCompare(b.key))
    .slice(0, 2)
    .map((x) => TRUST_WORDS[x.key]![up ? 'up' : 'down']);
}

/**
 * Remembers what moved the leadership team's trust between recaps, from choices, the quarter's end and the advance, so
 * the recap can say why each member's trust moved.
 */
// @spec VP-RECAP-016
export function withTrustCauses(inner: CareerLevel<VpState>): CareerLevel<VpState> {
  return {
    ...inner,
    choose(level, sim, momentId, choiceId) {
      const r = inner.choose(level, sim, momentId, choiceId);
      return r.ok ? { ...r, level: record(r.level, r.log) } : r;
    },
    afterAdvance(level, sim, log, given) {
      const r = inner.afterAdvance(level, sim, log, given);
      return { ...r, level: record(r.level, log) };
    },
    endWeek(level, sim) {
      const e = inner.endWeek(level, sim);
      if (!e.ok) return e;
      const moved = record(level, e.log).trustMoved ?? {};
      const recap = e.recap as VpRecap;
      const leadership = recap.changes.leadership.map((u) => {
        const because = causes(moved[u.id], u.change === 'trusts you more');
        return because.length ? { ...u, because } : u;
      });
      return { ...e, level: { ...e.level, trustMoved: {} }, recap: { ...recap, changes: { ...recap.changes, leadership } } };
    },
  };
}
