import { describe, expect, it } from 'vitest';
import { afterAdvanceSenior, assessSenior, beginMonth, chooseSenior, endMonth, seniorView, takeOver, type SeniorState } from '../../../src/levels/senior-manager';
import type { SimState } from '../../../src/sim';
import { EVERYDAY_ISSUES } from '../../../src/levels/senior-manager/moments';
import { goalRegrettedMost } from '../../../src/levels/senior-manager/goals';
import { promotedLine, senior } from './fixtures';

const edit = (sim: SimState, change: (s: SimState) => void) => {
  const copy = structuredClone(sim);
  change(copy);
  return copy;
};
const KINDS = ['growManager', 'zeroRegretted', 'shipProject', 'unstrainTeam'];

describe('the period’s goals', () => {
  // @spec SENIOR-GOAL-001
  it('sets two or three goals from the group’s state as the period begins, and new ones each period', () => {
    const { level } = senior(1);
    expect(level.goals.length).toBeGreaterThanOrEqual(2);
    expect(level.goals.length).toBeLessThanOrEqual(3);
    for (const g of level.goals) expect(KINDS).toContain(g.kind);
    expect(level.goals.map((g) => g.kind)).toContain('zeroRegretted');
    // a strained team at the start of a period gets a goal to bring it out of the strained band
    const line = promotedLine(2);
    const r = takeOver(line.level, line.sim, 'hire');
    if (!r.ok) throw new Error(r.error);
    const strained = r.level.teamIds[1]!;
    const next = edit(r.sim, (s) => {
      s.week = r.level.startWeek + 24;
      s.teams[strained]!.aggregate!.stress = 80;
    });
    const later = endMonth(r.level, next);
    if (!later.ok) throw new Error(later.error);
    expect(later.level.goals.some((g) => g.kind === 'unstrainTeam' && g.teamId === strained)).toBe(true);
    expect(later.level.goals.map((g) => g.id)).not.toEqual(r.level.goals.map((g) => g.id));
  });

  // @spec SENIOR-GOAL-002
  it('shows each goal with its progress', () => {
    const { level, sim } = senior(3);
    const view = seniorView(level, sim);
    expect(view.goals.map((g) => g.id)).toEqual(level.goals.map((g) => g.id));
    for (const g of view.goals) {
      expect(g.text.length).toBeGreaterThan(0);
      expect(g.progress.length).toBeGreaterThan(0);
    }
    // the keep-people goal counts this period, so it reads beside a review of the last one
    for (const g of view.goals.filter((x) => x.text.includes("would want to keep"))) expect(g.progress).toMatch(/this period$/);
    // a goal to ship names its deadline as the month it falls in, as the header counts months
    const ship = { ...level, goals: [{ id: 'g-ship', kind: 'shipProject', projectId: Object.values(sim.projects).find((p) => p.status === 'active')!.id, deadlineWeek: level.startWeek + 9, week: level.startWeek }] } satisfies typeof level;
    expect(seniorView(ship, sim).goals[0]!.text).toMatch(/ by month 3$/);
  });

  // @spec SENIOR-GOAL-003
  it('scores each goal at the review as achieved or missed', () => {
    const { level, sim } = senior(4);
    const at = edit(sim, (s) => (s.week = level.startWeek + 24));
    const goals = assessSenior(level, at).measures.filter((m) => m.id.startsWith('goal:'));
    expect(goals.map((m) => m.id)).toEqual(level.goals.map((g) => `goal:${g.id}`));
    for (const m of goals) expect([0, 1]).toContain(m.value);
    // @spec SENIOR-GOAL-001: the keep-people goal allows what the retention measure holds on target, and no more
    const keep = { ...level, goals: [{ id: 'gk', kind: 'zeroRegretted' as const, week: level.startWeek }] };
    const lost = (n: number) => ({ ...keep, regretted: n ? [{ week: level.startWeek + 4, count: n }] : [] });
    const scored = (n: number) => assessSenior(lost(n) as SeniorState, at).measures.find((m) => m.id === 'goal:gk')!.value;
    expect([0, goalRegrettedMost(), goalRegrettedMost() + 1].map(scored)).toEqual([1, 1, 0]);
    expect(seniorView(lost(0) as SeniorState, at).goals[0]!.text).toBe('Lose no more than one of the people you would want to keep');
  });
});

describe('the month’s recap', () => {
  // @spec SENIOR-RECAP-007
  it('lists frictions raised lately and left unsettled, saying when one sits above the manager', () => {
    const { level, sim } = senior(5);
    const [t0, t1] = level.teamIds as [string, string];
    const aboveKey = `everyday:${EVERYDAY_ISSUES.findIndex((x) => x.above)}`;
    const ownKey = `everyday:${EVERYDAY_ISSUES.findIndex((x) => !x.above)}`;
    const issues = {
      [t0]: { [aboveKey]: { week: sim.week - 4, settled: false, answer: 'coach' as const } },
      [t1]: { [ownKey]: { week: sim.week - 8, settled: true, answer: 'stepIn' as const } },
    };
    const r = endMonth(beginMonth({ ...level, issues }, sim), sim);
    if (!r.ok) throw new Error(r.error);
    const open = (r.recap as { changes: { stillOpen: { teamId: string; text: string; above: string | null }[] } }).changes.stillOpen;
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ teamId: t0, text: EVERYDAY_ISSUES[Number(aboveKey.slice(9))]!.text });
    expect(open[0]!.above).toBeTruthy();
  });

  // @spec SENIOR-RECAP-014
  it('lists the frictions the month settled, and who settled each', () => {
    const { level, sim } = senior(5);
    const [t0, t1, t2] = level.teamIds as [string, string, string];
    const keys = EVERYDAY_ISSUES.flatMap((x, i) => (x.above ? [] : [`everyday:${i}`])).slice(0, 4);
    expect(keys).toHaveLength(4);
    const started = beginMonth(level, sim);
    const now = sim.week;
    const issues = {
      [t0]: { [keys[0]!]: { week: now, settled: true, answer: 'escalate' as const } },
      [t1]: { [keys[1]!]: { week: now, settled: true, answer: 'stepIn' as const }, [keys[2]!]: { week: now - 8, settled: true, answer: 'stepIn' as const } },
      [t2]: { [keys[3]!]: { week: now, settled: true, answer: 'coach' as const } },
    };
    const r = endMonth({ ...started, issues }, sim);
    if (!r.ok) throw new Error(r.error);
    const settled = (r.recap as { changes: { settled: { teamId: string; by: string }[] } }).changes.settled;
    // one settled two months ago is not this month's
    expect(settled.map((x) => [x.teamId, x.by])).toEqual([[t0, 'above'], [t1, 'you'], [t2, expect.any(String)]].sort((a, b) => ((a[0] as string) < (b[0] as string) ? -1 : 1)));
    expect(settled.find((x) => x.teamId === t2)!.by).not.toMatch(/^(you|above)$/);
  });

  // @spec SENIOR-RECAP-006
  it('says how the standing habits’ energy compares with what a quiet month gives back, and puts it among what changed when it is more', () => {
    const { level, sim } = senior(5);
    const recapOf = (l: SeniorState) => {
      const r = endMonth(beginMonth(l, sim), sim);
      if (!r.ok) throw new Error(r.error);
      return r.recap as { changes: { energy?: string }; routine: { habits: string[] } };
    };
    const light = recapOf({ ...level, habits: { ...level.habits, oneOnOnes: 'monthly', skipLevel: 'none', oversight: Object.fromEntries(Object.keys(level.habits.oversight).map((m) => [m, 'handsOff'])) } });
    expect(light.routine.habits.some((l) => /less energy than a quiet month gives back: 1:1s\./.test(l))).toBe(true);
    expect(light.changes.energy).toBeUndefined();
    const heavy = recapOf({ ...level, habits: { ...level.habits, oneOnOnes: 'weekly', skipLevel: 'monthly', oversight: Object.fromEntries(Object.keys(level.habits.oversight).map((m) => [m, 'close'])) } });
    const line = heavy.routine.habits.find((l) => /standing habits took/.test(l))!;
    expect(line).toMatch(/more energy than a quiet month gives back: (1:1s|oversight), (1:1s|oversight) and skip-levels, the most first\./);
    expect(heavy.changes.energy).toBe(line);
  });

  // @spec SENIOR-RECAP-001
  it('reports, once the month has played, a project behind when the month began that is on schedule again, and one that slipped', () => {
    const { level, sim } = senior(5);
    const t = level.teamIds[0]!;
    const p = Object.values(sim.projects).find((x) => x.teamId === t && x.status === 'active')!;
    // behind as the month begins: nothing done, well into its time
    const behind = edit(sim, (s) => {
      s.week = s.projects[p.id]!.startWeek + Math.floor((s.projects[p.id]!.deadlineWeek - s.projects[p.id]!.startWeek) / 2);
      s.projects[p.id]!.progress = 0;
    });
    const begun = beginMonth(level, behind);
    // caught up while the month is played
    const r = endMonth(begun, behind);
    if (!r.ok) throw new Error(r.error);
    const caught = edit(behind, (s) => (s.projects[p.id]!.progress = s.projects[p.id]!.scope - 1));
    const recap = afterAdvanceSenior(r.level, caught, [], r.recap).recap as { changes: { recovered: { name: string; team: string }[]; slipped: string[] } };
    expect(recap.changes.recovered).toContainEqual({ name: p.name, team: sim.teams[t]!.name });
    // a project on schedule all month is not reported
    const steady = endMonth(beginMonth(level, sim), sim);
    if (!steady.ok) throw new Error(steady.error);
    const calm = afterAdvanceSenior(steady.level, sim, [], steady.recap).recap as { changes: { recovered: { name: string }[]; slipped: string[] } };
    expect(calm.changes.recovered.some((x) => x.name === p.name)).toBe(false);
    // one on schedule as the month ends that falls behind as it is played is in that month's recap
    const fell = edit(sim, (s) => Object.assign(s.projects[p.id]!, { progress: 0, startWeek: s.week - 30, deadlineWeek: s.week + 2 }));
    expect((afterAdvanceSenior(steady.level, fell, [], steady.recap).recap as { changes: { slipped: string[] } }).changes.slipped).toContain(`${p.name} is behind`);
  });

  // @spec SENIOR-RECAP-001
  it('tells what changed with the managers and teams, and the routine of habits and goals', () => {
    const { level, sim } = senior(5);
    const t = level.teamIds[1]!;
    const s = edit(sim, (x) => {
      for (const id of level.teamIds) Object.assign(x.teams[id]!.aggregate!, { stress: 30, motivation: 60 });
      x.teams[t]!.aggregate!.stress = 75;
    });
    const l: SeniorState = beginMonth(level, s);
    const escalation = l.moments.find((m) => m.kind === 'escalation' && m.teamId === t)!;
    const answered = chooseSenior(l, s, escalation.id, 'stepIn');
    if (!answered.ok) throw new Error(answered.error);
    const r = endMonth(answered.level, answered.sim);
    if (!r.ok) throw new Error(r.error);
    const recap = r.recap as { changes: { teams: { id: string; changes: string[] }[]; managers: unknown[]; heads: unknown[]; slipped: unknown[] }; routine: { habits: string[] } };
    expect(recap.changes.teams.find((x) => x.id === t)!.changes.join(' ')).toMatch(/stress/i);
    expect(Array.isArray(recap.changes.managers)).toBe(true);
    expect(Array.isArray(recap.changes.heads)).toBe(true);
    expect(Array.isArray(recap.changes.slipped)).toBe(true);
    expect(recap.routine.habits.length).toBeGreaterThan(0);
  });
});
