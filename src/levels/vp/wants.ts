import { band } from '../line-manager';
import { leaderOf } from '../org';
import type { SimState } from '../../sim';
import { quarterOf } from './core';
import type { VpState } from './types';

/** Whether a quarter with these habits gives a director what they want from the job. */
export function served(want: string, s: VpState, unitStress: number, quarter: number): boolean {
  switch (want) {
    case 'growth':
    case 'autonomy':
      return s.habits.directors === 'stepBack';
    case 'recognition':
      // An all-hands that speaks about the function's work recognizes it, whichever team the player puts first.
      return s.habits.firstTeam === 'function' || (s.told !== null && s.told.what !== 'short' && s.told.quarter === quarter);
    default:
      return band(unitStress) < 3;
  }
}

/** For each division's director, whether the habits as they stand serve each want: what keeps a stay promise, now. */
// @spec UI-PROMISE-007
export function promiseHolds(level: VpState, sim: SimState): Record<string, Record<string, boolean>> {
  const out: Record<string, Record<string, boolean>> = {};
  const quarter = quarterOf(level, sim);
  for (const g of level.divisionIds) {
    const lead = leaderOf(sim, g);
    const stress = sim.teams[g]?.aggregate?.stress;
    if (!lead || stress === undefined) continue;
    out[lead] = Object.fromEntries(['growth', 'autonomy', 'recognition', 'stability'].map((w) => [w, served(w, level, stress, quarter)]));
  }
  return out;
}
