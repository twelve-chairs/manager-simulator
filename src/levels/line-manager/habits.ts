import { TUNING, compareCodeUnits, shown, troubles, type Effect, type SimState } from '../../sim';
import { action, band, isEngineer, listOf, nameOf, personEffect, playerEffect, projectEffect, teamEngineers, teamProjects } from './core';
import { STRESS_WORDS } from './goals';
import { HABIT_CAUSE, LINE_TUNING } from './tuning';
import { STRESS_CAUSE_WORDS } from './stress';
import type { HabitId, Habits, LevelResult, LineState, StressCause } from './types';

const OPTIONS: Record<HabitId, readonly string[] | 'engineer'> = {
  nightPages: ['rotation', 'me', 'seniors', 'backup'],
  oneOnOnes: ['fortnightly', 'weekly', 'whenNeeded'],
  approvals: 'engineer',
  ceremonies: ['full', 'light'],
  growth: 'engineer',
  breather: 'engineer',
  stretchWork: ['decide', 'waiting'],
};
/** The setting of a habit that names an engineer when it names nobody. */
/** The breather's setting that follows whoever is most stressed, each until rested. */
export const MOST_STRESSED = 'mostStressed';
/** Routine approvals' setting that hands them to each engineer in turn, a week each. */
export const IN_TURN = 'rotation';
const NOBODY = { approvals: 'me', growth: 'nobody', breather: 'nobody' } as const;

export const DEFAULT_HABITS: Habits = { nightPages: 'rotation', oneOnOnes: 'fortnightly', approvals: 'me', ceremonies: 'full', growth: 'nobody', breather: 'nobody', stretchWork: 'decide' };

/** Changes one habit; moments already produced keep the choices they were made with. */
// @spec LINE-HABIT-002, LINE-HABIT-003
export function setHabit(level: LineState, sim: SimState, habit: HabitId, value: string): LevelResult<{ level: LineState }> {
  // Commands can come back from a saved run, so the habit and value are checked rather than trusted.
  if (typeof habit !== 'string' || !Object.hasOwn(OPTIONS, habit)) return { ok: false, error: `unknown habit ${shown(habit)}` };
  if (typeof value !== 'string') return { ok: false, error: `${habit}: a habit setting must be a string` };
  const options = OPTIONS[habit];
  if (options === 'engineer') {
    const follows = (habit === 'breather' && value === MOST_STRESSED) || (habit === 'approvals' && value === IN_TURN);
    if (!follows && value !== NOBODY[habit as keyof typeof NOBODY] && !isEngineer(level, sim, value)) return { ok: false, error: `${habit}: ${value} is not an active engineer on the team` };
  } else if (!options.includes(value)) return { ok: false, error: `${habit}: unknown option ${value}` };
  const s = structuredClone(level);
  // @spec LINE-HABIT-023
  if (habit === 'breather') s.autoBreather = value === MOST_STRESSED ? breatherOf(s, sim) : undefined;
  (s.habits as unknown as Record<string, string>)[habit] = value;
  return { ok: true, level: s };
}

/**
 * Who signs routine approvals this week: nobody but the player, the engineer the habit names, or in turn each engineer
 * not on a breather, a week each, one after the night pages rotation's so the two loads fall on different people.
 */
// @spec LINE-HABIT-014, LINE-HABIT-026
export function approverOf(level: LineState, sim: SimState): string | undefined {
  const setting = level.habits.approvals;
  if (setting === NOBODY.approvals) return undefined;
  if (setting !== IN_TURN) return setting;
  const resting = breatherOf(level, sim);
  const people = teamEngineers(level, sim).filter((id) => id !== resting);
  return people.length ? people[(sim.week + 1) % people.length] : undefined;
}

/** Sets a habit back to nobody when the engineer it names has left. Mutates `s`; returns what changed, for the recap. */
// @spec LINE-HABIT-004
export function fallBack(s: LineState, sim: SimState): string[] {
  const changes: string[] = [];
  if (s.habits.approvals !== NOBODY.approvals && s.habits.approvals !== IN_TURN && !isEngineer(s, sim, s.habits.approvals)) {
    changes.push(`${nameOf(sim, s.habits.approvals)} has left, so routine approvals come back to you.`);
    s.habits.approvals = NOBODY.approvals;
  }
  if (s.habits.growth !== NOBODY.growth && !isEngineer(s, sim, s.habits.growth)) {
    changes.push(`${nameOf(sim, s.habits.growth)} has left, so nobody is your growth focus now.`);
    s.habits.growth = NOBODY.growth;
  }
  if (s.habits.breather !== NOBODY.breather && s.habits.breather !== MOST_STRESSED && !isEngineer(s, sim, s.habits.breather)) {
    changes.push(`${nameOf(sim, s.habits.breather)} has left, so nobody has a breather now.`);
    s.habits.breather = NOBODY.breather;
  }
  return changes;
}

/**
 * The recap's line for a breather: a week's recovery rarely moves a band, so it says it takes a few weeks to show, and
 * later how many weeks it has run and how the engineer's stress has moved since it began. What a breather does is said
 * the first time a run's recap names one, and not again: it otherwise came back almost every week. Mutates `s`.
 */
// @spec LINE-HABIT-021, LINE-HABIT-027
function breatherLine(s: LineState, sim: SimState, id: string): string {
  const stress = sim.people[id]!.stress;
  if (s.breatherFrom?.id !== id) s.breatherFrom = { id, week: sim.week, stress };
  const from = s.breatherFrom;
  const name = nameOf(sim, id);
  const head = `${name} had a breather`;
  const explain = !s.breatherTold;
  s.breatherTold = true;
  const body = 'no routine work or night pages, and time to recover. The projects moved a little slower for it.';
  if (from.week === sim.week) {
    // Most engineers given a breather are only just busy, and one week rests them; only further in does it take weeks.
    const slow = band(stress - LINE_TUNING.habits.breatherRecovery) >= BUSY ? ' It takes a few weeks to show.' : '';
    return explain ? `${head}: ${body}${slow}` : `${head}.${slow}`;
  }
  const was = STRESS_WORDS[band(from.stress)]!;
  const now = STRESS_WORDS[band(stress)]!;
  let moved = `Their stress is still ${now}, as it was when it began.`;
  if (band(stress) < band(from.stress)) moved = `Their stress has eased from ${was} to ${now}.`;
  else if (band(stress) > band(from.stress)) moved = `Their stress has risen from ${was} to ${now} even so.`;
  const weeks = `${head}, ${sim.week - from.week + 1} weeks running`;
  return `${explain ? `${weeks}: ${body}` : `${weeks}.`} ${moved}${breatherPace(s, sim, id, from)}`;
}

/** How long a breather has to go at its pace so far, or that something adds as much as it takes off, and what. */
// @spec LINE-HABIT-021
function breatherPace(s: LineState, sim: SimState, id: string, from: { week: number; stress: number }): string {
  const stress = sim.people[id]!.stress;
  const perWeek = (from.stress - stress) / (sim.week - from.week);
  if (perWeek > 0) {
    const left = Math.max(1, Math.ceil((stress - LINE_TUNING.bandEdges[1]! + 1) / perWeek));
    return ` At this pace, about ${left} more ${left === 1 ? 'week' : 'weeks'} until they’re rested.`;
  }
  const totals: Partial<Record<StressCause | 'trouble', number>> = {};
  for (const w of s.recentWeeks) if (w.week >= from.week) for (const [c, n] of Object.entries(w.stress[id] ?? {})) totals[c as StressCause] = (totals[c as StressCause] ?? 0) + n;
  const words: Record<string, string> = { ...STRESS_CAUSE_WORDS };
  // A project behind or overdue adds to the whole team's stress every week, which no habit causes and the counts above miss.
  const team = sim.teams[s.teamId];
  if (team && troubles(sim, team) > 0) {
    totals.trouble = TUNING.troubleStressPerWeek * (sim.week - from.week);
    words.trouble = 'projects running behind or overdue';
  }
  const [top] = Object.entries(totals).filter(([, n]) => n > 0).sort(([a, x], [b, y]) => y - x || compareCodeUnits(a, b));
  return ` Other things are adding as much as the breather takes off${top ? `, mostly ${words[top[0]]}` : ''}.`;
}

/** The stress band from which the breather's *most stressed* setting rests someone: busy, the first that is not rested. */
const BUSY = 2;

/** The most stressed engineer who is busy or worse. */
function mostStressed(level: LineState, sim: SimState): string | undefined {
  const stress = (id: string) => sim.people[id]!.stress;
  return teamEngineers(level, sim)
    .filter((id) => band(stress(id)) >= BUSY)
    .sort((x, y) => stress(y) - stress(x) || compareCodeUnits(x, y))[0];
}

/** The engineer the breather habit rests, named or followed, while they are on the team. */
// @spec LINE-HABIT-020, LINE-HABIT-023
export function breatherOf(level: LineState, sim: SimState): string | undefined {
  const { breather } = level.habits;
  if (breather === NOBODY.breather) return undefined;
  if (breather !== MOST_STRESSED) return isEngineer(level, sim, breather) ? breather : undefined;
  return level.autoBreather !== undefined && isEngineer(level, sim, level.autoBreather) ? level.autoBreather : mostStressed(level, sim);
}

/**
 * Frees the breather from an engineer who is rested, so it lasts until it has done its work and no longer: a named one
 * back to nobody, whoever is most stressed on to the next. Mutates `s`; returns the recap's line, a habit that changed.
 */
function freeBreather(s: LineState, sim: SimState, id: string, stress: number): string {
  const follows = s.habits.breather === MOST_STRESSED;
  if (follows) delete s.autoBreather;
  else s.habits.breather = NOBODY.breather;
  // @spec LINE-HABIT-028
  // Players who named someone re-pointed it by hand each time it freed; the setting that does so is said once a run.
  const tip = !follows && !s.mostStressedTold ? ' Set it to whoever is most stressed and it moves on by itself.' : '';
  if (tip) s.mostStressedTold = true;
  return `${nameOf(sim, id)} is rested, their stress ${STRESS_WORDS[band(stress)]}, so the breather ${follows ? 'goes next to whoever is most stressed' : 'is free for someone else'}.${tip}`;
}

/**
 * As a week begins, frees the breather from an engineer already rested, before the week's night pages and routine work
 * are handed out, so a rested engineer is not held off the rota for a week while nobody else recovers. Mutates `s`.
 */
// @spec LINE-HABIT-022
export function freeRestedBreather(s: LineState, sim: SimState): string[] {
  const resting = breatherOf(s, sim);
  if (!resting || band(sim.people[resting]!.stress) > 1) return [];
  const line = freeBreather(s, sim, resting, sim.people[resting]!.stress);
  if (s.habits.breather === MOST_STRESSED) s.autoBreather = breatherOf(s, sim);
  return [line];
}

/** Engineers due a 1:1 this week under the cadence. */
export function dueOneOnOnes(level: LineState, sim: SimState): string[] {
  const people = teamEngineers(level, sim);
  switch (level.habits.oneOnOnes) {
    case 'weekly':
      return people;
    case 'fortnightly':
      return people.filter((_, i) => i % 2 === sim.week % 2);
    case 'whenNeeded':
      return [];
  }
}

/** The weekly effects of 1:1s, ceremonies and the growth focus, with what each did for the recap. Records learned wants on `s`. */
// @spec LINE-HABIT-005, LINE-HABIT-012, LINE-HABIT-015, LINE-HABIT-016
export function habitEffects(s: LineState, sim: SimState): { effects: Effect[]; recap: string[]; changes: string[]; breather?: string } {
  const t = LINE_TUNING.habits;
  const effects: Effect[] = [];
  const recap: string[] = [];
  const changes: string[] = [];

  const oneOnOne = action(HABIT_CAUSE.oneOnOnes);
  const met = dueOneOnOnes(s, sim);
  for (const id of met) {
    effects.push(
      personEffect(id, 'trust', t.oneOnOneTrust, oneOnOne, { note: '1:1' }),
      personEffect(id, 'motivation', t.oneOnOneMotivation, oneOnOne),
    );
    s.learnedWants[id] = { want: sim.people[id]!.want, week: sim.week };
  }
  if (met.length) effects.push(playerEffect('stress', met.length * t.oneOnOneStress, oneOnOne));
  recap.push(met.length ? `1:1s with ${listOf(met.map((id) => nameOf(sim, id)))}.` : 'No 1:1s this week.');

  const ceremonies = action(HABIT_CAUSE.ceremonies);
  if (s.habits.ceremonies === 'full') {
    for (const id of teamEngineers(s, sim)) effects.push(personEffect(id, 'motivation', t.ceremoniesMotivation, ceremonies, { serves: ['stability'] }));
    effects.push(playerEffect('stress', t.ceremoniesStress, ceremonies));
    recap.push('Stand-ups, planning and the retro ran in full.');
  } else {
    for (const id of teamProjects(s, sim)) effects.push(projectEffect(id, 'risk', t.lightCeremoniesRisk, ceremonies));
    recap.push('Ceremonies ran light: more time back, and less sense of where the projects stand.');
  }

  if (s.habits.growth !== 'nobody' && isEngineer(s, sim, s.habits.growth)) {
    const id = s.habits.growth;
    const growth = action(HABIT_CAUSE.growth);
    effects.push(personEffect(id, 'skill', t.coachingSkill, growth, { serves: ['growth'], note: 'Coaching' }), playerEffect('stress', t.coachingStress, growth));
    recap.push(`You coached ${nameOf(sim, id)}.`);
  }

  // @spec LINE-HABIT-020, LINE-HABIT-022
  let resting = breatherOf(s, sim);
  // Named partway through a week to someone rested as it began: no breather for them this week.
  const began = resting ? (s.weekStart.week === sim.week ? s.weekStart.people[resting]?.stress : undefined) ?? sim.people[resting]!.stress : undefined;
  if (resting && began !== undefined && band(began) <= 1) {
    changes.push(freeBreather(s, sim, resting, began));
    resting = undefined;
  }
  if (resting) {
    const breather = action(HABIT_CAUSE.breather);
    effects.push(personEffect(resting, 'stress', -t.breatherRecovery, breather, { note: 'A breather' }));
    for (const id of teamProjects(s, sim)) effects.push(projectEffect(id, 'progress', -t.breatherProgress, breather));
    return { effects, recap, changes, breather: breatherLine(s, sim, resting) };
  }
  s.breatherFrom = null;
  return { effects, recap, changes };
}
