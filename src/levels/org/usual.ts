import type { CareerLevel } from '../../loop/types';
import type { ChangeLogEntry, SimState } from '../../sim';
import { band } from '../line-manager';

/** The suffix of a choice that gives an answer and makes it the player's usual answer for that kind of card. */
export const FROM_NOW_ON = ':usual';

/** What an offer to make an answer usual says it does, after the answer and its cost. */
export const FROM_NOW_ON_DOES = 'It is answered for you after that, and comes back to you if it costs you something you can see; drop it any time under your habits.';

/** What a level remembers about the player's answers to its recurring cards. */
export interface UsualState {
  /** For each kind of card, the answer the player gave it last and how many times running. */
  /** Declined: the player was offered to make it usual and gave it without, so this run of answers offers no more. */
  streak: Record<string, { choiceId: string; count: number; declined?: boolean }>;
  /** For each kind of card with a usual answer: the answer, in words for the habits panel and the recap. */
  usual: Record<string, { choiceId: string; words: string }>;
  /** For each kind of card whose usual answer went badly: what to say the next time it comes. */
  cost: Record<string, string>;
}

/** A usual answer as the player's view lists it. */
export interface UsualView {
  kind: string;
  card: string;
  answer: string;
}

/** The plan command that drops a usual answer, so the card comes to the player again. */
export interface AskEachTime {
  kind: 'askEachTime';
  card: string;
}

type Choice = { id: string; label: string };
type Card = { id: string; kind: string; status: string; title: string; text: string; choices: Choice[] };

/** The recurring cards a level lets the player answer as usual. */
export interface UsualCards<L> {
  /** For each kind of card: what the habits panel calls it, and the words for an answer whose label names a person. */
  cards: Record<string, { name: string; answers?: Record<string, string> }>;
  /** The choices a card offers now, where the level works them out as it shows them. */
  offered?(level: L, sim: SimState, moment: Card): Choice[];
}

const empty = (): UsualState => ({ streak: {}, usual: {}, cost: {} });

/** An answer in words: the label up to its first colon, where the label goes on to say what it costs. */
const wordsOf = (label: string) => label.split(':')[0]!.trim();

/** The first band the player sees that a usual answer lowered, in words; none when nothing fell. */
function whatFell(log: ChangeLogEntry[], sim: SimState): string | undefined {
  for (const e of log) {
    if (typeof e.before !== 'number' || typeof e.after !== 'number') continue;
    const fell = band(e.after) < band(e.before);
    const rose = band(e.after) > band(e.before);
    const t = e.target;
    if (t.kind === 'player' && e.field === 'reputation' && fell) return 'cost you standing';
    if (t.kind === 'player' && e.field === 'stress' && rose) return 'cost you energy';
    if (t.kind === 'person' && fell && (e.field === 'trust' || e.field === 'motivation')) {
      const who = sim.people[t.id]?.name ?? 'someone';
      return e.field === 'trust' ? `cost you ${who}'s trust` : `left ${who} less motivated`;
    }
    if (t.kind === 'team' && e.field === 'motivation' && fell) return `left ${sim.teams[t.id]?.name ?? 'a team'} less motivated`;
  }
  return undefined;
}

/**
 * Lets the player make an answer they gave a recurring card twice running their usual answer: the card is then
 * answered for them at the turn's end, until the answer lowers a band they see or they ask to answer it each time.
 */
// @spec SENIOR-USUAL-001, SENIOR-USUAL-002, SENIOR-USUAL-003, SENIOR-USUAL-004, SENIOR-USUAL-005, SENIOR-USUAL-007, DIR-USUAL-002
export function withUsualAnswers<L extends { usual?: UsualState; moments: Card[] }>(inner: CareerLevel<L>, config: UsualCards<L>): CareerLevel<L> {
  const stateOf = (level: L): UsualState => level.usual ?? empty();
  const offered = (level: L, sim: SimState, m: Card) => config.offered?.(level, sim, m) ?? m.choices;
  /** The usual answer a card is answered with now: it is open, of a kind with a usual answer, and offers it. */
  const usualFor = (level: L, sim: SimState, m: Card) => {
    const u = config.cards[m.kind] && m.status === 'open' ? stateOf(level).usual[m.kind] : undefined;
    return u && offered(level, sim, m).some((c) => c.id === u.choiceId) ? u.choiceId : undefined;
  };
  /** The answer a card offers to make usual: the one the player gave its kind the last two times, if it offers it. */
  const offerable = (level: L, sim: SimState, m: Card) => {
    const st = stateOf(level);
    const s = st.streak[m.kind];
    if (!config.cards[m.kind] || st.usual[m.kind] || !s || s.count < 2 || s.declined) return undefined;
    return offered(level, sim, m).find((c) => c.id === s.choiceId);
  };
  const withState = (level: L, st: UsualState): L => ({ ...level, usual: st });

  return {
    ...inner,
    moments: (level, sim) => inner.moments(level, sim).filter((ref) => {
      const m = level.moments.find((x) => x.id === ref.id);
      return !m || !usualFor(level, sim, m);
    }),
    plan(level, sim, command) {
      const c = command as Partial<AskEachTime> | null;
      if (typeof c !== 'object' || c === null || c.kind !== 'askEachTime') return inner.plan(level, sim, command);
      const st = structuredClone(stateOf(level));
      // The command comes from a save that may be tampered with: only the level's own usual answers count, never a
      // property every object has (`toString`, `__proto__`), and a card that is not text is not named in the error.
      if (typeof c.card !== 'string') return { ok: false, error: 'the card to ask about each time must be named' };
      if (!Object.hasOwn(st.usual, c.card)) return { ok: false, error: `no usual answer for ${c.card}` };
      delete st.usual[c.card];
      delete st.streak[c.card];
      return { ok: true, level: withState(level, st) };
    },
    choose(level, sim, momentId, choiceId) {
      const m = level.moments.find((x) => x.id === momentId);
      const usual = typeof choiceId === 'string' && choiceId.endsWith(FROM_NOW_ON);
      const base = usual ? choiceId.slice(0, -FROM_NOW_ON.length) : choiceId;
      const made = usual && m ? offerable(level, sim, m) : undefined;
      if (usual && made?.id !== base) return { ok: false, error: `${choiceId} is not on offer` };
      const r = inner.choose(level, sim, momentId, base);
      // A card that can never be answered as usual (a friction that came back) is a different question: its answer
      // neither counts toward the run that offers a usual answer nor breaks it.
      if (!r.ok || !m || !config.cards[m.kind] || offered(level, sim, m).length === 0) return r;
      // Whether the card offered to make this answer usual, before the answer is counted.
      const offeredUsual = offerable(level, sim, m);
      const st = structuredClone(stateOf(r.level));
      const last = st.streak[m.kind];
      const same = last?.choiceId === base;
      const declined = (same && last.declined) || (!usual && offeredUsual?.id === base);
      st.streak[m.kind] = { choiceId: base, count: same ? last.count + 1 : 1, ...(declined && { declined: true }) };
      delete st.cost[m.kind];
      if (made) st.usual[m.kind] = { choiceId: base, words: config.cards[m.kind]!.answers?.[base] ?? wordsOf(made.label) };
      return { ...r, level: withState(r.level, st) };
    },
    endWeek(level, sim0) {
      let l = level;
      let sim = sim0;
      const log: ChangeLogEntry[] = [];
      const done: string[] = [];
      const open = new Set(inner.moments(level, sim0).filter((x) => x.open).map((x) => x.id));
      for (const m of level.moments) {
        const choiceId = usualFor(l, sim, m);
        if (!choiceId || !open.has(m.id)) continue;
        const r = inner.choose(l, sim, m.id, choiceId);
        if (!r.ok) continue;
        const st = structuredClone(stateOf(r.level));
        const fell = whatFell(r.log, r.sim);
        if (fell) {
          st.cost[m.kind] = `Last time your usual answer, ${st.usual[m.kind]!.words.toLowerCase()}, ${fell}. It's your call again.`;
          delete st.usual[m.kind];
          delete st.streak[m.kind];
        }
        l = withState(r.level, st);
        sim = r.sim;
        log.push(...r.log);
        done.push(`${m.title}: ${r.reaction}`);
      }
      const e = inner.endWeek(l, sim);
      if (!e.ok) return e;
      return { ...e, log: [...log, ...e.log], recap: done.length ? { ...(e.recap as object), usual: done } : e.recap };
    },
    view(level, sim) {
      const v = inner.view(level, sim) as { moments?: Card[] };
      const st = stateOf(level);
      const moments = v.moments?.map((vm) => {
        const m = level.moments.find((x) => x.id === vm.id);
        if (!m || !config.cards[m.kind]) return vm;
        const made = offerable(level, sim, m);
        // The words first, then what it costs, so "from now on" reads with the answer rather than after its price; then
        // what "from now on" does, since an offer whose effect a player cannot see reads as a trap.
        const fromNowOn = (label: string) => {
          const at = label.indexOf(':');
          const offer = at < 0 ? `${label}, and the same from now on` : `${label.slice(0, at)}, and the same from now on${label.slice(at)}`;
          return `${offer}${/[.!?]$/.test(offer) ? '' : '.'} ${FROM_NOW_ON_DOES}`;
        };
        const choices = made ? vm.choices.flatMap((c) => (c.id === made.id ? [c, { id: c.id + FROM_NOW_ON, label: fromNowOn(c.label) }] : [c])) : vm.choices;
        const cost = st.cost[m.kind];
        return { ...vm, choices, text: cost ? `${vm.text} ${cost}` : vm.text };
      });
      const usual: UsualView[] = Object.entries(st.usual).map(([kind, u]) => ({ kind, card: config.cards[kind]?.name ?? kind, answer: u.words }));
      return { ...v, ...(moments && { moments }), usual };
    },
  };
}
