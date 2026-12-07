import { band } from '../line-manager';
import type { SimState } from '../../sim';
import { leadOf } from './core';
import type { Oversight, SeniorHabits, SeniorState } from './types';

/** Whether a month with these habits gives a manager what they want from the job. */
export function served(want: string, oversight: Oversight, habits: SeniorHabits, teamStress: number): boolean {
  switch (want) {
    case 'growth':
      return oversight === 'coaching';
    case 'autonomy':
      return oversight === 'handsOff';
    case 'recognition':
      return habits.oneOnOnes !== 'monthly';
    default:
      return band(teamStress) < 3;
  }
}

/** For each team's manager, whether the habits as they stand serve each want: what keeps a stay promise, now. */
// @spec UI-PROMISE-007
export function promiseHolds(level: SeniorState, sim: SimState): Record<string, Record<string, boolean>> {
  const out: Record<string, Record<string, boolean>> = {};
  for (const t of level.teamIds) {
    const m = leadOf(level, sim, t);
    const stress = sim.teams[t]?.aggregate?.stress;
    if (!m || stress === undefined) continue;
    const oversight = level.habits.oversight[m] ?? 'coaching';
    out[m] = Object.fromEntries(['growth', 'autonomy', 'recognition', 'stability'].map((w) => [w, served(w, oversight, level.habits, stress)]));
  }
  return out;
}
