import { describe, expect, it } from 'vitest';
import { afterAdvanceDirector, takeOver as toDirector } from '../../src/levels/director';
import { afterAdvanceSenior, shippedLastMonth, takeOver as toSenior } from '../../src/levels/senior-manager';
import { afterAdvanceVp, takeOver as toVp } from '../../src/levels/vp';
import type { SimState } from '../../src/sim';
import { director } from './director/fixtures';
import { run } from './line-manager/fixtures';
import { senior } from './senior-manager/fixtures';

/** The run with one of its projects already complete as the next level takes it over, and that project's id. */
const withShipped = (sim: SimState) => {
  const s = structuredClone(sim);
  const p = Object.values(s.projects).find((x) => x.status === 'active')!;
  Object.assign(p, { status: 'completed', progress: p.scope });
  return { sim: s, id: p.id };
};
const weeksOn = (sim: SimState, n: number) => ({ ...sim, week: sim.week + n });
const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('work shipped before a level began', () => {
  // @spec SENIOR-HAND-008
  it('is not shipped in the senior manager’s first month', () => {
    const line = run(1);
    const past = withShipped(line.sim);
    const t = ok(toSenior(line.level, past.sim, 'hire'));
    const after = weeksOn(t.sim, 4);
    expect(shippedLastMonth(afterAdvanceSenior(t.level, after).level, after).map((x) => x.projectId)).not.toContain(past.id);
  });

  // @spec DIR-HAND-008
  it('is not shipped in the director’s first quarter', () => {
    const s = senior(1);
    const past = withShipped(s.sim);
    const t = ok(toDirector(s.level, past.sim, 'hire'));
    expect(afterAdvanceDirector(t.level, weeksOn(t.sim, 13)).level.completions[past.id]).toBeLessThan(t.level.startWeek - 13);
  });

  // @spec VP-HAND-009
  it('is not shipped in the VP’s first quarter', () => {
    const d = director(1);
    const past = withShipped(d.sim);
    const t = ok(toVp(d.level, past.sim, 'hire'));
    expect(afterAdvanceVp(t.level, weeksOn(t.sim, 13)).level.completions[past.id]).toBeLessThan(t.level.startWeek - 13);
  });
});
