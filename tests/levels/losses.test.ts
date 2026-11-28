import { describe, expect, it } from 'vitest';
import { DIRECTOR_TUNING, endQuarter as endDirectorQuarter } from '../../src/levels/director';
import { LOSSES_AHEAD_SHARE, lossesAhead } from '../../src/levels/org';
import { beginQuarter as beginVpQuarter, endQuarter as endVpQuarter } from '../../src/levels/vp';
import { attritionRiskOf, chanceOver, TUNING as SIM, type SimState } from '../../src/sim';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

/** The simulation with this unit as unhappy as it gets: no motivation, the most stress, and the risk that follows. */
function unhappy(sim: SimState, id: string): SimState {
  const copy = structuredClone(sim);
  const a = copy.teams[id]!.aggregate!;
  a.motivation = 0;
  a.stress = 100;
  a.attritionRisk = attritionRiskOf(0, 100);
  return copy;
}

describe('losses ahead', () => {
  // @spec DIR-RECAP-005, VP-RECAP-004
  it('names each unit that would lose 4% or more of its heads next quarter at its risk now, with about how many', () => {
    const { level, sim: s0 } = director(2);
    const [g, other] = level.groupIds as [string, string];
    const sim = unhappy(s0, g);
    const a = sim.teams[g]!.aggregate!;
    const share = chanceOver((a.attritionRisk / 100) * SIM.aggregateAttritionPerWeek, 13);
    const expected = Math.round(a.headcount * share);
    expect(share).toBeGreaterThanOrEqual(LOSSES_AHEAD_SHARE);
    expect(expected).toBeGreaterThanOrEqual(1);
    const ahead = lossesAhead(sim, level.groupIds, 13);
    expect(ahead.find((x) => x.id === g)).toEqual({ id: g, name: sim.teams[g]!.name, count: expected });
    // A calm unit is not named.
    const calm = structuredClone(sim);
    Object.assign(calm.teams[other]!.aggregate!, { motivation: 80, stress: 20, attritionRisk: attritionRiskOf(80, 20) });
    expect(lossesAhead(calm, [other], 13)).toEqual([]);
  });

  // @spec DIR-RECAP-005
  it('reports the director’s groups that may lose people in the quarter’s recap', () => {
    const { level, sim } = director(2);
    const g = level.groupIds[0]!;
    const r = endDirectorQuarter(level, unhappy(sim, g));
    if (!r.ok) throw new Error(r.error);
    expect(r.recap.changes.lossesAhead.map((x) => x.id)).toContain(g);
    expect(DIRECTOR_TUNING.weeksPerQuarter).toBe(13);
  });

  // @spec VP-RECAP-004
  it('reports the VP’s divisions that may lose people in the quarter’s recap', () => {
    const { level, sim } = vp(2);
    const g = level.divisionIds[0]!;
    const r = endVpQuarter(beginVpQuarter(level, sim), unhappy(sim, g));
    if (!r.ok) throw new Error(r.error);
    expect(r.recap.changes.lossesAhead.map((x) => x.id)).toContain(g);
  });
});
