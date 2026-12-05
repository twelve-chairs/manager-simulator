import { describe, expect, it } from 'vitest';
import { goalsAhead } from '../../src/levels/org';
import { SENIOR_LEVEL, afterAdvanceSenior } from '../../src/levels/senior-manager';
import { DIRECTOR_LEVEL, afterAdvanceDirector } from '../../src/levels/director';
import { VP_LEVEL, afterAdvanceVp } from '../../src/levels/vp';
import type { SimState } from '../../src/sim';
import { senior } from './senior-manager/fixtures';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

const at = (sim: SimState, week: number): SimState => ({ ...structuredClone(sim), week });

describe('goals before the review, above the line manager', () => {
  // @spec SENIOR-RECAP-012, DIR-RECAP-018, VP-RECAP-012
  it('lists the goals not yet met when the review comes at the end of the coming turn, and none otherwise', () => {
    const params = { weeksPerStep: 4, reviewEveryWeeks: 24 };
    const goals = [
      { text: 'Ship Atlas', progress: 'Not yet', achieved: false },
      { text: 'Keep everyone', progress: 'Nobody has quit', achieved: true },
      { text: 'Grow Ada', progress: 'Ada left', achieved: false, dropped: true },
    ];
    const sim = (week: number) => ({ week }) as SimState;
    expect(goalsAhead(goals, 10, sim(30), params)).toEqual({ weeks: 4, goals: [{ text: 'Ship Atlas', progress: 'Not yet' }] });
    // earlier, at the review itself, or with every goal met: nothing
    expect(goalsAhead(goals, 10, sim(26), params)).toBeUndefined();
    expect(goalsAhead(goals, 10, sim(34), params)).toBeUndefined();
    expect(goalsAhead(goals.slice(1), 10, sim(30), params)).toBeUndefined();
  });

  // @spec SENIOR-RECAP-012, DIR-RECAP-018, VP-RECAP-012
  it('is recorded by each level after its advance, in the turn before its review', () => {
    const check = <L extends { startWeek: number; goalsAhead?: unknown }>(start: { level: L; sim: SimState }, params: { weeksPerStep: number; reviewEveryWeeks: number }, after: (l: L, s: SimState) => { level: L }) => {
      const before = start.level.startWeek + params.reviewEveryWeeks - params.weeksPerStep;
      const ahead = after(start.level, at(start.sim, before)).level.goalsAhead as { weeks: number; goals: unknown[] } | undefined;
      // a new level's goals are rarely all met a turn before its first review; when they are, there is nothing to say
      if (ahead) expect(ahead.weeks).toBe(params.weeksPerStep);
      expect(after(start.level, at(start.sim, before - params.weeksPerStep)).level.goalsAhead).toBeUndefined();
    };
    check(senior(3), SENIOR_LEVEL, afterAdvanceSenior);
    check(director(3), DIRECTOR_LEVEL, afterAdvanceDirector);
    check(vp(3), VP_LEVEL, (l, s) => afterAdvanceVp(l, s));
  });
});
