import { describe, expect, it } from 'vitest';
import { SENIOR_LEVEL, beginMonth, handoverChoices, seniorManagerLevel } from '../../../src/levels/senior-manager';
import type { SimState } from '../../../src/sim';
import { promotedLine, senior } from './fixtures';

const edit = (sim: SimState, change: (s: SimState) => void) => {
  const copy = structuredClone(sim);
  change(copy);
  return copy;
};

describe('the senior manager level as the turn loop sees it', () => {
  // @spec SENIOR-CONTRACT-001
  it('provides the contract: four-week steps, moments by day of the month, handover, and calibration answered whole', () => {
    expect(seniorManagerLevel.params).toEqual(SENIOR_LEVEL);
    const line = promotedLine(1);
    expect(seniorManagerLevel.handoverChoices!(line.level, line.sim)).toEqual(handoverChoices(line.level, line.sim));
    const taken = seniorManagerLevel.takeOver!(line.level, line.sim, 'hire');
    expect(taken.ok).toBe(true);
    expect(seniorManagerLevel.takeOver!(line.level, line.sim, 'nobody').ok).toBe(false);

    const { level, sim } = senior(2);
    const busy = edit(sim, (s) => {
      for (const t of level.teamIds) s.teams[t]!.aggregate!.stress = 80;
    });
    const begun = seniorManagerLevel.beginWeek(level, busy);
    const refs = seniorManagerLevel.moments(begun, busy);
    expect(refs.map((r) => r.id)).toEqual(begun.moments.map((m) => m.id));
    for (const [i, r] of refs.entries()) {
      const m = begun.moments[i]!;
      expect(r).toMatchObject({ day: m.week * 5 + m.day, time: m.time, open: true, title: m.title });
    }

    // the calibration moment: accept every proposal, or settle each team's moves in one answer
    const month = edit(sim, (s) => (s.week = level.startWeek + 20));
    const cal = beginMonth(level, month);
    const moment = cal.moments.find((m) => m.kind === 'calibration')!;
    const entry = moment.calibration![0]!;
    const top = (['outstanding', 'exceeds', 'meets', 'partial'] as const).find((r) => entry.proposed[r] > 0)!;
    const lower = { outstanding: 'exceeds', exceeds: 'meets', meets: 'partial', partial: 'below' }[top];
    const settled = seniorManagerLevel.choose(cal, month, moment.id, `settle:${JSON.stringify({ [entry.teamId]: [{ from: top, to: lower, count: 1 }] })}`);
    if (!settled.ok) throw new Error(settled.error);
    expect(settled.sim.teams[entry.teamId]!.aggregate!.ratings[lower as 'meets']).toBe(entry.proposed[lower as 'meets'] + 1);
    for (const other of moment.calibration!.slice(1)) expect(settled.sim.teams[other.teamId]!.aggregate!.ratings).toEqual({ ...other.proposed, unrated: 0 });
    for (const bad of ['settle:{', 'settle:[1]', `settle:${JSON.stringify({ nope: [] })}`, 'settle:{"t1":"x"}']) {
      expect(seniorManagerLevel.choose(cal, month, moment.id, bad).ok, bad).toBe(false);
    }
  });
});

describe('settling calibration and answering the room in one', () => {
  // @spec SENIOR-CAL-012
  it('applies the room\'s choice at once when the settlement stands over the curve, and spends nothing within it', () => {
    const { level, sim } = senior();
    const month = edit(sim, (s) => (s.week = level.startWeek + 20));
    const cal = beginMonth(level, month);
    const moment = cal.moments.find((m) => m.kind === 'calibration')!;
    const top = (c: { exceeds: number; outstanding: number }) => c.exceeds + c.outstanding;
    const proposedTop = moment.calibration!.reduce((n, e) => n + top(e.proposed), 0);
    // over the curve: one answer settles and trims, and the moment closes
    const over = structuredClone(cal);
    over.moments.find((m) => m.id === moment.id)!.curve = proposedTop - 1;
    const trimmed = seniorManagerLevel.choose(over, month, moment.id, 'settle+trim:{}');
    if (!trimmed.ok) throw new Error(trimmed.error);
    expect(trimmed.level.moments.find((m) => m.id === moment.id)!.status).toBe('answered');
    expect(moment.calibration!.reduce((n, e) => n + top(trimmed.sim.teams[e.teamId]!.aggregate!.ratings), 0)).toBe(proposedTop - 1);
    expect(trimmed.reaction).toMatch(/^Each team is settled\. But the group now holds .* The room trims to the curve/);
    // arguing spends reputation and is remembered
    const argued = seniorManagerLevel.choose(over, month, moment.id, 'settle+argue:{}');
    if (!argued.ok) throw new Error(argued.error);
    expect(argued.sim.player.reputation).toBeLessThan(month.player.reputation);
    expect(argued.level.lastArgued).toBe(month.week);
    expect(argued.level.moments.find((m) => m.id === moment.id)!.status).toBe('answered');
    // within the curve: settled, and the choice to argue costs nothing
    const within = structuredClone(cal);
    within.moments.find((m) => m.id === moment.id)!.curve = proposedTop;
    const plain = seniorManagerLevel.choose(within, month, moment.id, 'settle+argue:{}');
    if (!plain.ok) throw new Error(plain.error);
    const bare = seniorManagerLevel.choose(within, month, moment.id, 'settle:{}');
    if (!bare.ok) throw new Error(bare.error);
    expect(plain.sim.player.reputation).toBe(bare.sim.player.reputation);
    expect(plain.level.lastArgued).toBe(within.lastArgued);
    expect(plain.reaction).toBe('Calibration is done. Each manager takes the ratings back to their team.');
  });
});

describe('moments an earlier choice made impossible', () => {
  // @spec SENIOR-CONTRACT-001
  it('reports a moment no longer open once nothing is left for it, so the loop records it as passed', () => {
    const { level, sim } = senior(3);
    const t = level.teamIds[1]!;
    const rated = edit(sim, (s) => {
      const r = s.teams[t]!.aggregate!.ratings;
      r.unrated -= 1;
      r.exceeds += 1;
      // no projects at risk, so no dispute takes the month's one everyday moment
      for (const p of Object.values(s.projects)) p.risk = 10;
    });
    const begun = seniorManagerLevel.beginWeek(level, rated);
    const approval = begun.moments.find((m) => m.kind === 'approval')!;
    expect(seniorManagerLevel.moments(begun, rated).find((r) => r.id === approval.id)!.open).toBe(true);
    // calibration moved the head the manager wanted to promote: there is no one left to approve
    const moved = edit(rated, (s) => {
      const r = s.teams[t]!.aggregate!.ratings;
      r.exceeds -= 1;
      r.meets += 1;
    });
    expect(seniorManagerLevel.moments(begun, moved).find((r) => r.id === approval.id)!.open).toBe(false);
  });
});

describe('situation facts', () => {
  // @spec SENIOR-CONTRACT-002
  it('gives the player’s oversight of each manager as the level’s situation facts', () => {
    const { level, sim } = senior(3);
    const [m0, m1] = Object.keys(level.habits.oversight) as [string, string];
    const l = { ...level, habits: { ...level.habits, oversight: { ...level.habits.oversight, [m0]: 'handsOff' as const, [m1]: 'close' as const } } };
    expect(seniorManagerLevel.situationFacts!(l, sim)).toEqual({ oversight: l.habits.oversight });
  });
});

