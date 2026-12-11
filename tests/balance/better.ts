import type { Situation } from '../../src/situations';

/** A situation as its scene shows it to a strategy: its choices, its text, and the people and teams it names. */
export interface SituationScene {
  situationId: string;
  text: string;
  choices: { id: string; label: string }[];
  /** Each bound role, and the id of the person or team bound to it. */
  bound: Record<string, string>;
}

/** A test a rule's case makes, on what the screen shows: band numbers 0 to 4, `atLeast` inclusive and `below` exclusive. */
export type Test =
  | { role: string; field: 'stress' | 'motivation' | 'skill'; atLeast?: number; below?: number }
  | { role: string; want: string[] }
  | { role: string; personality: string[] }
  | { player: 'reputation' | 'energy'; atLeast?: number; below?: number }
  | { role: string; schedule: ('onSchedule' | 'behind' | 'overdue')[] }
  | { role: string; weeksToDeadline: { atLeast?: number; below?: number } };

/**
 * A better choice that depends on context, written as data so the harness and the browser playtest play the same one:
 * the choices it can pick, its cases in order, each a test and the choice it picks, and the choice when none holds.
 */
export interface Rule {
  choices: string[];
  cases: { if: Test; pick: string }[];
  otherwise: string;
}

/** What a rule's tests read: from the level's view in the harness, from the page in the playtest. */
export interface Reader {
  band(role: string, field: 'stress' | 'motivation' | 'skill'): number | undefined;
  /** A person's want as the screen shows it: 'unknown' until the player has learned it. */
  want(role: string): string | undefined;
  personality(role: string): string | undefined;
  player(field: 'reputation' | 'energy'): number | undefined;
  schedule(role: string): string | undefined;
  weeksToDeadline(role: string): number | undefined;
}

const within = (n: number | undefined, r: { atLeast?: number; below?: number }) => n !== undefined && (r.atLeast === undefined || n >= r.atLeast) && (r.below === undefined || n < r.below);
function holds(t: Test, read: Reader): boolean {
  if ('player' in t) return within(read.player(t.player), t);
  if ('field' in t) return within(read.band(t.role, t.field), t);
  if ('want' in t) return t.want.includes(read.want(t.role) ?? '');
  if ('personality' in t) return t.personality.includes(read.personality(t.role) ?? '');
  if ('schedule' in t) return t.schedule.includes(read.schedule(t.role) as never);
  return within(read.weeksToDeadline(t.role), t.weeksToDeadline);
}

/** The choice of a rule's first case whose test holds, or its default. */
export function chooseByRule(rule: Rule, read: Reader): string {
  return rule.cases.find((c) => holds(c.if, read))?.pick ?? rule.otherwise;
}

/** Finds the object with the given id anywhere in a level's view: a person, team, group, division or project. */
function findById(view: unknown, id: string): Record<string, unknown> | undefined {
  if (!view || typeof view !== 'object') return undefined;
  if (Array.isArray(view)) {
    for (const x of view) {
      const found = findById(x, id);
      if (found) return found;
    }
    return undefined;
  }
  const o = view as Record<string, unknown>;
  if (o.id === id) return o;
  for (const v of Object.values(o)) {
    const found = findById(v, id);
    if (found) return found;
  }
  return undefined;
}

/** A reader over the level's view, for the scene's bound roles, as the view shows them. */
export function viewReader(scene: SituationScene, view: unknown, week?: number): Reader {
  const of = (role: string) => (scene.bound[role] === undefined ? undefined : findById(view, scene.bound[role]));
  const num = (x: unknown) => (typeof x === 'number' ? x : undefined);
  const str = (x: unknown) => (typeof x === 'string' ? x : undefined);
  return {
    want: (role) => str(of(role)?.want),
    personality: (role) => str(of(role)?.personality),
    band: (role, field) => num(of(role)?.[field]),
    player: (field) => num(((view as { player?: Record<string, unknown> } | undefined)?.player ?? {})[field]),
    schedule: (role) => (typeof of(role)?.schedule === 'string' ? (of(role)!.schedule as string) : undefined),
    weeksToDeadline: (role) => {
      const due = num(of(role)?.deadlineWeek);
      return due === undefined || week === undefined ? undefined : due - week;
    },
  };
}

/** A situation's better choice: one choice for every context, or a rule. */
export type Entry = string | Rule;

export const isRule = (e: Entry | undefined): e is Rule => typeof e === 'object';
/** The choices an entry can pick. */
const picks = (e: Entry) => (isRule(e) ? e.choices : [e]);
/** The choices a rule's cases and default pick. */
const picked = (r: Rule) => [...r.cases.map((c) => c.pick), r.otherwise];
/** The situations that have a better choice: all but onboarding. */
const graded = (content: readonly Situation[]) => content.filter((s) => !s.id.startsWith('onboarding-'));

let asks: Record<string, Record<string, number>> = {};
/** How often each rule was asked, and what it picked, since the last clear. */
export const ruleAsks = () => structuredClone(asks);
export const clearRuleAsks = () => {
  asks = {};
};

/**
 * The better choice for a presented situation: the table's choice, picked by its rule where the entry is one, or the
 * first offered choice when that one is not offered. Each rule's pick is counted, so a rule that decides nothing shows.
 */
// @spec BAL-CHOICE-007
export function pickBetter(table: Readonly<Record<string, Entry>>, scene: SituationScene, view: unknown, week?: number): string {
  const entry = table[scene.situationId];
  let id: string | undefined;
  if (!isRule(entry)) id = entry;
  else {
    id = chooseByRule(entry, viewReader(scene, view, week));
    const counts = (asks[scene.situationId] ??= {});
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return id && scene.choices.some((c) => c.id === id) ? id : (scene.choices[0]?.id ?? 'wait');
}

/** The graded situations with no entry, an entry naming a choice they lack, or a rule over fewer than two choices. */
// @spec BAL-CHOICE-001
export function tableProblems(content: readonly Situation[], table: Readonly<Record<string, Entry>>): string[] {
  return graded(content)
    .filter((s) => {
      const e = table[s.id];
      if (e === undefined) return true;
      if (isRule(e) && (new Set(e.choices).size < 2 || !picked(e).every((id) => e.choices.includes(id)))) return true;
      return !picks(e).every((id) => s.choices.some((c) => c.id === id));
    })
    .map((s) => s.id);
}

/** For each level, how many of its fixed entries list their better choice first, and last, of how many fixed entries. */
// @spec BAL-CHOICE-002
export function orderSpread(content: readonly Situation[], table: Readonly<Record<string, Entry>>): Record<string, { first: number; last: number; of: number }> {
  const out: Record<string, { first: number; last: number; of: number }> = {};
  for (const s of content) {
    const e = table[s.id];
    if (e === undefined || isRule(e)) continue;
    for (const level of s.levels) {
      const n = (out[level] ??= { first: 0, last: 0, of: 0 });
      n.of += 1;
      if (s.choices[0]?.id === e) n.first += 1;
      if (s.choices.at(-1)?.id === e) n.last += 1;
    }
  }
  return out;
}

type Effect = { type: string; field?: string; amount?: number };
/** Which way an effect moves things for the people in it: -1 a cost, 1 a benefit, 0 neither. */
function sign(e: Effect): number {
  if (e.type !== 'value' || !e.amount) return 0;
  if (['motivation', 'trust', 'skill', 'progress', 'reputation'].includes(e.field!)) return Math.sign(e.amount);
  if (['stress', 'attritionRisk', 'risk', 'techDebt'].includes(e.field!)) return -Math.sign(e.amount);
  return 0;
}
const effects = (c: Situation['choices'][number]) => c.outcomes.flatMap((o) => o.effects as Effect[]);

/** The situations with a choice their entry can pick that is free: one outcome, and no cost in it. */
// @spec BAL-CHOICE-004
export function freeBetter(content: readonly Situation[], table: Readonly<Record<string, Entry>>): string[] {
  return content
    .filter((s) => Object.hasOwn(table, s.id))
    .filter((s) => picks(table[s.id]!).some((id) => {
      const c = s.choices.find((x) => x.id === id);
      return c !== undefined && c.outcomes.length === 1 && !effects(c).some((e) => sign(e) < 0);
    }))
    .map((s) => s.id);
}

/** The situations with a fixed entry whose other choices have nothing in their favour. */
// @spec BAL-CHOICE-005
export function lopsided(content: readonly Situation[], table: Readonly<Record<string, Entry>>): string[] {
  return content
    .filter((s) => typeof table[s.id] === 'string')
    .filter((s) => !s.choices.some((c) => c.id !== table[s.id] && effects(c).some((e) => sign(e) > 0)))
    .map((s) => s.id);
}

/** The rules asked at least `atLeast` times that picked the same choice every time. */
// @spec BAL-CHOICE-008
export function fixedRules(counts: Readonly<Record<string, Record<string, number>>>, atLeast = 10): string[] {
  return Object.entries(counts)
    .filter(([, picked]) => {
      const n = Object.values(picked);
      return n.length === 1 && n[0]! >= atLeast;
    })
    .map(([id]) => id)
    .sort();
}

/** For each level, how many of its graded situations have a rule as their entry, of how many. */
// @spec BAL-CHOICE-009
export function ruleShare(content: readonly Situation[], table: Readonly<Record<string, Entry>>): Record<string, { rules: number; of: number }> {
  const out: Record<string, { rules: number; of: number }> = {};
  for (const s of graded(content)) {
    if (!Object.hasOwn(table, s.id)) continue;
    for (const level of s.levels) {
      const n = (out[level] ??= { rules: 0, of: 0 });
      n.of += 1;
      if (isRule(table[s.id])) n.rules += 1;
    }
  }
  return out;
}
