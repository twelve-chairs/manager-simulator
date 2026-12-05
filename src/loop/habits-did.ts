import type { ChangeLogEntry, SimState } from '../sim';

/** What one habit moved in a turn: for each field and way, who or what it moved, by name ("you" for the player). */
export interface HabitDid {
  habit: string;
  moved: { field: 'trust' | 'motivation' | 'skill' | 'stress' | 'risk' | 'reputation'; up: boolean; names: string[] }[];
}

const FIELDS = ['trust', 'motivation', 'skill', 'stress', 'risk', 'reputation'] as const;
type Field = (typeof FIELDS)[number];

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
    if (!FIELDS.includes(e.field as Field) || typeof e.before !== 'number' || typeof e.after !== 'number' || e.after === e.before) continue;
    const t = e.target;
    const name = t.kind === 'player' ? 'you' : t.kind === 'person' ? sim.people[t.id]?.name : t.kind === 'team' ? sim.teams[t.id]?.name : t.kind === 'project' ? sim.projects[t.id]?.name : undefined;
    if (!name) continue;
    const habit = habitNames[e.cause.actionId]!;
    const byKey = sums.get(habit) ?? new Map<string, number>();
    const key = `${e.field}\u0000${name}`;
    byKey.set(key, (byKey.get(key) ?? 0) + (e.after - e.before));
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
