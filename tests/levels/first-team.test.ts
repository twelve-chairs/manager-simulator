// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { firstTeamLine } from '../../src/levels/org';
import { SENIOR_TUNING, beginMonth, monthRecap } from '../../src/levels/senior-manager';
import { DIRECTOR_TUNING, quarterRecap as directorRecap } from '../../src/levels/director';
import { VP_TUNING, quarterRecap as vpRecap } from '../../src/levels/vp';
import { seniorManagerRenderer } from '../../src/ui/senior-manager';
import type { SimState } from '../../src/sim';
import { promotedLine, senior } from './senior-manager/fixtures';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

const edit = (sim: SimState, change: (s: SimState) => void) => {
  const copy = structuredClone(sim);
  change(copy);
  return copy;
};

describe('the player’s first team', () => {
  // @spec SENIOR-HAND-007
  it('remembers the engineers the player led, other than the one who took the team over, through every promotion', () => {
    const line = promotedLine(3);
    const engineers = Object.values(line.sim.people).filter((p) => p.teamId === line.level.teamId && p.status === 'active' && p.role === 'engineer').map((p) => p.id);
    expect(senior(3).level.firstTeam!.sort()).toEqual([...engineers].sort());
    const chosen = engineers[0]!;
    expect(senior(3, chosen).level.firstTeam).not.toContain(chosen);
    expect(senior(3, chosen).level.firstTeam).toHaveLength(engineers.length - 1);
    expect(director(3).level.firstTeam).toEqual(senior(3).level.firstTeam);
    expect(vp(3).level.firstTeam).toEqual(senior(3).level.firstTeam);
  });

  // @spec SENIOR-RECAP-009, DIR-RECAP-008, VP-RECAP-006
  it('says what became of one of them: who left first, else the next still there, at their rating or promoted', () => {
    const { level, sim } = senior(3);
    const [a, b] = level.firstTeam as [string, string];
    // still there: named with the unit that holds them and their rating
    const still = firstTeamLine(sim, level.firstTeam, 0, sim.week)!;
    expect(still.line).toMatch(/, from your first team, is still in .+, (rated \w+|not yet rated)\.$/);
    // turns take each in turn
    expect(firstTeamLine(sim, level.firstTeam, 1, sim.week)!.personId).not.toBe(still.personId);
    // one who left since the last line comes first
    const left = edit(sim, (s) => Object.assign(s.people[b]!, { status: 'departed', departure: { week: s.week, reason: 'quit' } }));
    expect(firstTeamLine(left, level.firstTeam, 0, sim.week)).toEqual({ personId: b, line: `${sim.people[b]!.name}, from your first team, has left the company.` });
    const moved = edit(sim, (s) => Object.assign(s.people[b]!, { status: 'departed', departure: { week: s.week, reason: 'transferred' } }));
    expect(firstTeamLine(moved, level.firstTeam, 0, sim.week)!.line).toMatch(/has moved on to another part of the company\.$/);
    // promoted, from their history
    const promoted = edit(sim, (s) => {
      for (const id of level.firstTeam!) if (id !== a) Object.assign(s.people[id]!, { status: 'departed', departure: { week: s.week - 100, reason: 'quit' } });
      s.people[a]!.history.push({ week: s.week, cause: { kind: 'rule', ruleId: 'test' }, note: 'Was promoted' });
    });
    expect(firstTeamLine(promoted, level.firstTeam, 0, sim.week)!.line).toMatch(/, from your first team, was promoted, and is in .+\.$/);
    // nobody left to tell: nothing
    const none = edit(sim, (s) => {
      for (const id of level.firstTeam!) Object.assign(s.people[id]!, { status: 'departed', departure: { week: s.week - 100, reason: 'quit' } });
    });
    expect(firstTeamLine(none, level.firstTeam, 0, sim.week)).toBeUndefined();
    // each level's recap carries it every few turns
    const atMonth = (m: number) => edit(sim, (s) => (s.week = level.startWeek + m * SENIOR_TUNING.weeksPerMonth));
    const recapAt = (m: number) => monthRecap(level, atMonth(m), beginMonth(level, atMonth(m)).monthStart!).changes.firstTeam;
    expect(recapAt(SENIOR_TUNING.formerEveryMonths)).toMatch(/from your first team/);
    expect(recapAt(SENIOR_TUNING.formerEveryMonths + 1)).toBeUndefined();
    const d = director(3);
    const dq = edit(d.sim, (s) => (s.week = d.level.startWeek + DIRECTOR_TUNING.formerEveryQuarters * DIRECTOR_TUNING.weeksPerQuarter));
    expect(directorRecap(d.level, dq, { week: dq.week, seniorManagers: {}, headcount: {}, trust: {}, surveyQuarter: d.level.survey.quarter, moved: [] }).changes.firstTeam).toMatch(/from your first team/);
    const v = vp(3);
    const vq = edit(v.sim, (s) => (s.week = v.level.startWeek + VP_TUNING.formerEveryQuarters * VP_TUNING.weeksPerQuarter));
    const vStart = { week: vq.week, directors: {}, headcount: {}, trust: {}, surveyQuarter: null, cut: 0 } as unknown as Parameters<typeof vpRecap>[2];
    expect(vpRecap(v.level, vq, vStart).changes.firstTeam).toMatch(/from your first team/);
  });

  // @spec UI-FIRST-001
  it('shows the line under Your first team, and the recap is not quiet', () => {
    const { level, sim } = senior(3);
    const run = { level, sim } as unknown as Parameters<typeof seniorManagerRenderer.recap>[0];
    const box = document.createElement('div');
    const r = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], firstTeam: 'Ada Brennan, from your first team, is still in Checkout, rated meets.' }, routine: { habits: [], goals: [] } });
    for (const c of [r.changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(box.querySelector('[data-part=recap-first] h3')?.textContent).toBe('Your first team');
    expect(box.querySelector('[data-part=recap-first] li')?.textContent).toBe('Ada Brennan, from your first team, is still in Checkout, rated meets.');
    expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
  });
});
