import { describe, expect, it } from 'vitest';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { directorLevel } from '../../src/levels/director';
import { vpLevel } from '../../src/levels/vp';
import { HABIT_CAUSE } from '../../src/levels/line-manager/tuning';
import { habitsDid, newRun } from '../../src/loop';
import type { ChangeLogEntry, SimState } from '../../src/sim';
import { CONTENT, deps, endWeeks } from './fixtures';

const action = (actionId: string) => ({ kind: 'action', actionId }) as const;
const entry = (actionId: string, target: ChangeLogEntry['target'], field: string, before: number, after: number): ChangeLogEntry => ({ cause: action(actionId), target, field, before, after });

describe('what the habits did', () => {
  const sim = {
    people: { a: { name: 'Ada' }, w: { name: 'Wen' } },
    teams: { t: { name: 'Payments' } },
    projects: { p: { name: 'Atlas' } },
  } as unknown as SimState;
  const names = { 'x.oneOnOnes': '1:1s', 'x.ceremonies': 'Ceremonies', 'x.quiet': 'Quiet habit' };

  // @spec LOOP-WEEK-013
  it('sums each habit’s moves by who and which way, in the order the level names them, leaving out what moved nothing', () => {
    const log = [
      entry('x.ceremonies', { kind: 'project', id: 'p' }, 'risk', 30, 32),
      entry('x.oneOnOnes', { kind: 'person', id: 'a' }, 'trust', 50, 52),
      entry('x.oneOnOnes', { kind: 'person', id: 'w' }, 'trust', 50, 51),
      entry('x.oneOnOnes', { kind: 'player' }, 'stress', 20, 22),
      // on balance nothing, so not said
      entry('x.oneOnOnes', { kind: 'team', id: 't' }, 'motivation', 50, 51),
      entry('x.oneOnOnes', { kind: 'team', id: 't' }, 'motivation', 51, 50),
      // not a field the recap speaks of, and not a habit
      entry('x.oneOnOnes', { kind: 'person', id: 'a' }, 'want', 0, 1),
      entry('x.other', { kind: 'person', id: 'a' }, 'trust', 50, 40),
    ];
    expect(habitsDid(log, names, sim)).toEqual([
      { habit: '1:1s', moved: [{ field: 'trust', up: true, names: ['Ada', 'Wen'] }, { field: 'stress', up: true, names: ['you'] }] },
      { habit: 'Ceremonies', moved: [{ field: 'risk', up: true, names: ['Atlas'] }] },
    ]);
    expect(habitsDid(log, undefined, sim)).toEqual([]);
  });

  // @spec LOOP-WEEK-013
  it('is recorded with the recap when a week ends, from the habits the level names', () => {
    const run = endWeeks(newRun(1, CONTENT, deps()), 2);
    const did = run.lastWeek!.habitsDid!;
    expect(did.length).toBeGreaterThan(0);
    expect(did.map((d) => d.habit).every((h) => Object.values(lineManagerLevel.habitNames!).includes(h))).toBe(true);
    // every level names its habits, each by a cause its habits carry
    expect(Object.keys(lineManagerLevel.habitNames!)).toContain(HABIT_CAUSE.oneOnOnes);
    for (const lvl of [seniorManagerLevel, directorLevel, vpLevel]) expect(Object.keys(lvl.habitNames ?? {}).length).toBeGreaterThan(1);
  });
});
