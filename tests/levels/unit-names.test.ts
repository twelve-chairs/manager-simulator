import { describe, expect, it } from 'vitest';
import { NAMES } from '../../src/levels/line-manager/names';
import { vp } from './vp/fixtures';

describe('the names of the units the upper levels add', () => {
  // @spec SENIOR-ORG-003
  it('come from the list of unit names, never repeat in a run, and need no number on the way to VP', () => {
    expect(new Set(NAMES.units).size).toBe(NAMES.units.length);
    for (const t of NAMES.teams) expect(NAMES.units).toContain(t);
    for (let seed = 1; seed <= 12; seed++) {
      const { sim } = vp(seed);
      const names = Object.values(sim.teams).map((t) => t.name);
      expect(new Set(names).size, `seed ${seed}`).toBe(names.length);
      for (const n of names) expect(NAMES.units, `seed ${seed}: ${n}`).toContain(n);
    }
  });
});
