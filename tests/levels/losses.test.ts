import { describe, expect, it } from 'vitest';
import { DIRECTOR_TUNING, afterAdvanceDirector, beginQuarter as beginDirectorQuarter, chooseDirector, endQuarter as endDirectorQuarter, lossTrendLastQuarter } from '../../src/levels/director';
import { NAMES } from '../../src/levels/line-manager';
import { LOSSES_AHEAD_SHARE, RISK_TREND_STEP, lossTrend, lossesAhead, rememberRisk } from '../../src/levels/org';
import { afterAdvanceVp, beginQuarter as beginVpQuarter, endQuarter as endVpQuarter, lossTrendLastQuarter as vpLossTrend } from '../../src/levels/vp';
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
    // with no motivation, it is motivation, not strain, that drives the risk
    expect(ahead.find((x) => x.id === g)).toEqual({ id: g, name: sim.teams[g]!.name, count: expected, cause: 'motivation' });
    const strained = structuredClone(sim);
    Object.assign(strained.teams[g]!.aggregate!, { motivation: 70, stress: 100, attritionRisk: attritionRiskOf(70, 100) });
    expect(lossesAhead(strained, [g], 13)[0]?.cause).toBe('stress');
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

describe('organization-scale project names', () => {
  // @spec DIR-NAME-001, VP-NAME-001
  it('names the groups’ and divisions’ projects from their own list, apart from the first team’s, with no team name in it', () => {
    const { level, sim } = director(2);
    const groupProjects = Object.values(sim.projects).filter((p) => p.status === 'active' && level.groupIds.slice(1).includes(p.teamId));
    expect(groupProjects.length).toBeGreaterThan(0);
    for (const p of groupProjects) expect(NAMES.programmes.some((n) => p.name === n || p.name.startsWith(`${n} `))).toBe(true);
    for (const n of NAMES.programmes) {
      expect(NAMES.projects).not.toContain(n);
      for (const t of NAMES.teams) expect(n.toLowerCase()).not.toContain(t.toLowerCase());
    }
    const offers = beginDirectorQuarter(level, sim).moments.find((m) => m.kind === 'bets')?.offers ?? [];
    for (const o of offers) expect(NAMES.programmes.some((n) => o.name === n || o.name.startsWith(`${n} `))).toBe(true);
    const v = vp(2);
    const divisionProjects = Object.values(v.sim.projects).filter((p) => p.status === 'active' && v.level.divisionIds.slice(1).includes(p.teamId));
    for (const p of divisionProjects) expect(NAMES.programmes.some((n) => p.name === n || p.name.startsWith(`${n} `))).toBe(true);
  });
});

describe('where the heads went', () => {
  // @spec DIR-RECAP-006
  it('reports each group given heads this quarter, with how its projects stand', () => {
    const { level, sim } = director(2);
    const begun = beginDirectorQuarter(level, sim);
    const m = begun.moments.find((x) => x.kind === 'headcount')!;
    const g = level.groupIds[1]!;
    const placed = chooseDirector(begun, sim, m.id, `place:${JSON.stringify({ [g]: 2 })}`);
    if (!placed.ok) throw new Error(placed.error);
    const r = endDirectorQuarter(placed.level, placed.sim);
    if (!r.ok) throw new Error(r.error);
    const line = r.recap.changes.placed!.find((x) => x.groupId === g)!;
    expect(line).toMatchObject({ name: sim.teams[g]!.name, count: 2 });
    expect(line.projects).toBe(Object.values(r.sim.projects).filter((p) => p.teamId === g && p.status === 'active').length);
    expect(r.recap.changes.placed!.map((x) => x.groupId)).toEqual([g]);
  });
});

describe('losses over the year', () => {
  // @spec DIR-RECAP-007, VP-RECAP-005
  it('names each unit that lost two or more over the last four quarters, quarter by quarter, with where its risk went', () => {
    const { level, sim } = director(2);
    const [a, b, c] = level.groupIds as [string, string, string];
    const played = sim.week;
    const lost = [
      { week: played - 39, unitId: a, count: 1 },
      { week: played - 13, unitId: a, count: 2 },
      { week: played, unitId: a, count: 1 },
      { week: played - 52, unitId: b, count: 5 },
      { week: played, unitId: b, count: 1 },
      { week: played, unitId: c, count: 2 },
    ];
    const risk = { [a]: [30, 30 + RISK_TREND_STEP], [c]: [40, 40 - RISK_TREND_STEP] };
    const r = lossTrend(lost, level.groupIds, sim, played, 13, risk);
    expect(r).toEqual([
      { id: a, name: sim.teams[a]!.name, byQuarter: [1, 0, 2, 1], total: 4, risk: 'rising' },
      { id: c, name: sim.teams[c]!.name, byQuarter: [0, 0, 0, 2], total: 2, risk: 'falling' },
    ]);
    // b lost five a year and more ago: outside the window, one inside it is too few
    // the risk kept is the last two quarters'
    expect(rememberRisk({ [a]: [1, 2] }, [a], sim)[a]).toEqual([2, sim.teams[a]!.aggregate!.attritionRisk]);
  });

  // @spec DIR-RECAP-007, VP-RECAP-005
  it('reads the levels’ own records of heads lost after the advance, and keeps the risk each quarter', () => {
    const { level, sim } = director(2);
    const g = level.groupIds[0]!;
    const after = { ...sim, week: sim.week + 13 };
    const l: typeof level = { ...level, headsLost: [{ week: sim.week, groupId: g, count: 3, regretted: 2, cause: 'motivation' }] };
    expect(lossTrendLastQuarter(l, after).map((x) => x.id)).toEqual([g]);
    expect(afterAdvanceDirector(level, after).level.riskSeen![g]).toEqual([after.teams[g]!.aggregate!.attritionRisk]);
    const v = vp(2);
    const d = v.level.divisionIds[0]!;
    const vAfter = { ...v.sim, week: v.sim.week + 13 };
    expect(vpLossTrend({ ...v.level, headsLost: [{ week: v.sim.week, divisionId: d, count: 2, regretted: 0, cause: 'motivation' }] }, vAfter).map((x) => x.id)).toEqual([d]);
    expect(afterAdvanceVp(v.level, vAfter).level.riskSeen![d]).toHaveLength(1);
  });
});
