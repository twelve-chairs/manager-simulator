import type { ChangeLogEntry, SimState } from '../sim';

/** What one habit moved in a turn: for each field and way, who or what it moved, by name ("you" for the player). */
export interface HabitDid {
  habit: string;
  moved: { field: 'trust' | 'motivation' | 'skill' | 'stress' | 'risk' | 'reputation'; up: boolean; names: string[] }[];
}

const FIELDS = ['trust', 'motivation', 'skill', 'stress', 'risk', 'reputation'] as const;
type Field = (typeof FIELDS)[number];

/** What one answer moved: a field of someone or something, by name ("you" for the player), and by how much on balance. */
export interface Moved {
  field: Field;
  name: string;
  by: number;
}

/** The name a change log entry's target goes by in the recap, or undefined for one it does not speak of. */
function nameOf(e: ChangeLogEntry, sim: SimState): string | undefined {
  if (!FIELDS.includes(e.field as Field) || typeof e.before !== 'number' || typeof e.after !== 'number' || e.after === e.before) return undefined;
  const t = e.target;
  return t.kind === 'player' ? 'you' : t.kind === 'person' ? sim.people[t.id]?.name : t.kind === 'team' ? sim.teams[t.id]?.name : t.kind === 'project' ? sim.projects[t.id]?.name : undefined;
}

/**
 * What an answer moved, from its change log, added to what earlier steps of the same moment moved: each field and name
 * by its sum, in the order first moved, leaving out what came back to where it was.
 */
// @spec LOOP-WEEK-015
export function answerMoved(log: readonly ChangeLogEntry[], sim: SimState, earlier: readonly Moved[] = []): Moved[] {
  const sums = new Map<string, Moved>(earlier.map((m) => [`${m.field}\u0000${m.name}`, { ...m }]));
  for (const e of log) {
    const name = nameOf(e, sim);
    if (!name) continue;
    const key = `${e.field}\u0000${name}`;
    const at = sums.get(key) ?? { field: e.field as Field, name, by: 0 };
    at.by += (e.after as number) - (e.before as number);
    sums.set(key, at);
  }
  return [...sums.values()].filter((m) => m.by !== 0);
}

/** What an answer moved, said as a habit's moves are: for each field and way, who or what it moved. */
export function movedAsDid(title: string, moved: readonly Moved[]): HabitDid {
  const out: HabitDid['moved'] = [];
  for (const field of FIELDS) {
    for (const up of [true, false]) {
      const names = moved.filter((m) => m.field === field && (up ? m.by > 0 : m.by < 0)).map((m) => m.name);
      if (names.length) out.push({ field, up, names });
    }
  }
  return { habit: title, moved: out };
}

/**
 * What each of the level's habits moved in the turn just ended, from the turn's change log: the people, teams and projects
 * whose trust, motivation, skill, stress or risk its effects raised or lowered on balance, and the player's energy and
 * standing; in the order the level names its habits, leaving out a habit that moved nothing.
 */
// @spec LOOP-WEEK-013
export function habitsDid(log: readonly ChangeLogEntry[], habitNames: Readonly<Record<string, string>> | undefined, sim: SimState): HabitDid[] {
  if (!habitNames) return [];
  const sums = new Map<string, Map<string, number>>();
  for (const e of log) {
    if (e.cause.kind !== 'action' || !Object.hasOwn(habitNames, e.cause.actionId)) continue;
    const name = nameOf(e, sim);
    if (!name) continue;
    const habit = habitNames[e.cause.actionId]!;
    const byKey = sums.get(habit) ?? new Map<string, number>();
    const key = `${e.field}\u0000${name}`;
    byKey.set(key, (byKey.get(key) ?? 0) + ((e.after as number) - (e.before as number)));
    sums.set(habit, byKey);
  }
  const out: HabitDid[] = [];
  for (const habit of new Set(Object.values(habitNames))) {
    const byKey = sums.get(habit);
    if (!byKey) continue;
    const moved: HabitDid['moved'] = [];
    for (const field of FIELDS) {
      for (const up of [true, false]) {
        const names = [...byKey].filter(([k, v]) => k.startsWith(`${field}\u0000`) && (up ? v > 0 : v < 0)).map(([k]) => k.slice(field.length + 1));
        if (names.length) moved.push({ field, up, names });
      }
    }
    if (moved.length) out.push({ habit, moved });
  }
  return out;
}
