import { describe, expect, it } from 'vitest';
import { causesOf, withCauses, type Moved } from '../../src/levels/org/causes';
import { directorLevel } from '../../src/levels/director';
import { vpLevel } from '../../src/levels/vp';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { senior } from './senior-manager/fixtures';
import type { CareerLevel } from '../../src/loop/types';
import type { ChangeLogEntry, SimState } from '../../src/sim';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

type Fake = { moved?: Moved; units: string[] };
const entry = (id: string, field: string, before: number, after: number, actionId: string): ChangeLogEntry => ({ cause: { kind: 'action', actionId }, target: { kind: 'team', id }, field, before, after });

/** A level whose choices and turn's end log what the test hands them, and whose recap expects g1 to lose people. */
function fakeLevel(choiceLog: ChangeLogEntry[], endLog: ChangeLogEntry[], cause: 'motivation' | 'stress'): CareerLevel<Fake> {
  return {
    params: { id: 'fake', weeksPerStep: 13, situationLimit: 0, reviewEveryWeeks: 26 },
    start: () => {
      throw new Error('not used');
    },
    beginWeek: (l) => l,
    moments: () => [],
    plan: () => ({ ok: false, error: 'none' }),
    choose: (l, sim) => ({ ok: true, level: l, sim, log: choiceLog, reaction: 'Done.' }),
    endWeek: (l, sim) => ({ ok: true, level: l, sim, log: endLog, recap: { changes: { lossesAhead: [{ id: 'g1', name: 'Group', count: 2, cause }] } } }),
    afterAdvance: (l) => ({ level: l, burnedOut: false }),
    scorecard: () => null,
    assess: () => ({ measures: [] }) as never,
    view: () => ({}),
  };
}
const sim = {} as SimState;
const ahead = (recap: unknown) => (recap as { changes: { lossesAhead: { because?: string[] }[] } }).changes.lossesAhead[0]!;

describe('what pushed a unit toward losing people', () => {
  // @spec DIR-RECAP-009
  it('names the one or two causes that lowered its motivation most since the last recap, from choices, the turn’s end and the advance', () => {
    const words = { a: 'the cuts', b: 'the all-hands', c: 'calibration' };
    const inner = fakeLevel([entry('g1', 'motivation', 60, 52, 'a'), entry('g2', 'motivation', 60, 40, 'c')], [entry('g1', 'motivation', 52, 47, 'b'), entry('g1', 'stress', 30, 50, 'c')], 'motivation');
    const level = withCauses(inner, { units: (l) => l.units, words });
    let l: Fake = { units: ['g1', 'g2'] };
    l = (level.choose(l, sim, 'm', 'x') as { level: Fake }).level;
    // the advance's own changes count too
    l = level.afterAdvance(l, sim, [entry('g1', 'motivation', 47, 46.5, 'c'), entry('g1', 'motivation', 70, 72, 'c')]).level;
    const e = level.endWeek(l, sim);
    if (!e.ok) throw new Error(e.error);
    // the cuts lowered it 8, the all-hands 5; calibration moved it up on balance, and other units don't count
    expect(ahead(e.recap).because).toEqual(['the cuts', 'the all-hands']);
    // and what is remembered starts again after the recap
    expect(e.level.moved).toEqual({});
  });

  // @spec DIR-RECAP-009
  it('names what raised its stress when strain drives the risk, and nothing below a point', () => {
    const moved: Moved = { g1: { a: { motivation: -9, stress: 0.5 }, b: { motivation: 0, stress: 6 }, c: { motivation: 0, stress: 2 }, d: { motivation: 0, stress: 1 } } };
    expect(causesOf(moved, { id: 'g1', cause: 'stress' }, { b: 'the bets it carries', c: 'new heads settling in' })).toEqual(['the bets it carries', 'new heads settling in']);
    expect(causesOf(moved, { id: 'g1', cause: 'motivation' }, { a: 'the cuts' })).toEqual(['the cuts']);
    expect(causesOf({ g1: { situation: { motivation: -3, stress: 0 } } }, { id: 'g1', cause: 'motivation' }, {})).toEqual(['something you answered']);
    expect(causesOf({}, { id: 'g1', cause: 'stress' }, {})).toEqual([]);
  });

  // @spec DIR-RECAP-017, VP-RECAP-011, SENIOR-RECAP-011
  it('gives the recap every unit’s causes, for falling motivation and for rising strain, so a loss can be traced', () => {
    const words = { a: 'the cuts', b: 'the all-hands', c: 'calibration' };
    const inner = fakeLevel([], [entry('g1', 'motivation', 60, 52, 'a'), entry('g1', 'stress', 30, 36, 'c'), entry('g2', 'motivation', 50, 49.5, 'b'), entry('g3', 'stress', 30, 34, 'b')], 'motivation');
    const e = withCauses(inner, { units: (l) => l.units, words }).endWeek({ units: ['g1', 'g2', 'g3'] }, sim);
    if (!e.ok) throw new Error(e.error);
    // g2 moved less than a point, so it has nothing to name
    expect((e.recap as { changes: { pushedBy?: unknown } }).changes.pushedBy).toEqual({
      g1: { motivation: ['the cuts'], stress: ['calibration'] },
      g3: { motivation: [], stress: ['the all-hands'] },
    });
  });

  // @spec DIR-RECAP-009, VP-RECAP-007, SENIOR-RECAP-011
  it('is part of the director and VP levels, starting empty and remembering their units', () => {
    const check = <L extends { moved?: Moved }>(lvl: CareerLevel<L>, start: { level: L; sim: SimState }, unit: string) => {
      const e = lvl.endWeek(lvl.beginWeek(start.level, start.sim), start.sim);
      if (!e.ok) throw new Error(e.error);
      expect(e.level.moved).toEqual({});
      expect(lvl.afterAdvance(e.level, e.sim, [entry(unit, 'motivation', 60, 50, 'x')]).level.moved).toEqual({ [unit]: { x: { motivation: -10, stress: 0 } } });
    };
    const d = director(3);
    check(directorLevel, d, d.level.groupIds[0]!);
    const v = vp(3);
    check(vpLevel, v, v.level.divisionIds[0]!);
    const s = senior(3);
    check(seniorManagerLevel, s, s.level.teamIds[0]!);
  });
});
