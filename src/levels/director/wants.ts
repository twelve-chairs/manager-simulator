import { band } from '../line-manager';
import type { SimState } from '../../sim';
import { leaderOf } from './core';
import type { DirectorHabits, DirectorState } from './types';

/** Whether a quarter with these habits gives a senior manager what they want from the job. */
export function served(want: string, habits: DirectorHabits, groupStress: number): boolean {
  switch (want) {
    case 'growth':
      return habits.time !== 'upward';
    case 'autonomy':
      return habits.time !== 'organization';
    case 'recognition':
      return habits.staffMeeting === 'weekly';
    default:
      return band(groupStress) < 3;
  }
}

/** For each group's senior manager, whether the habits as they stand serve each want: what keeps a stay promise, now. */
// @spec UI-PROMISE-007
export function promiseHolds(level: DirectorState, sim: SimState): Record<string, Record<string, boolean>> {
  const out: Record<string, Record<string, boolean>> = {};
  for (const g of level.groupIds) {
    const lead = leaderOf(sim, g);
    const stress = sim.teams[g]?.aggregate?.stress;
    if (!lead || stress === undefined) continue;
    out[lead] = Object.fromEntries(['growth', 'autonomy', 'recognition', 'stability'].map((w) => [w, served(w, level.habits, stress)]));
  }
  return out;
}
