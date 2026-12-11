import { describe, expect, it } from 'vitest';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { beginMonth, seniorManagerLevel } from '../../src/levels/senior-manager';
import { chooseDirector, directorLevel, leaderOf, type DirectorState } from '../../src/levels/director';
import { vpLevel } from '../../src/levels/vp';
import { apply, newRun, type Command } from '../../src/loop';
import { shown } from '../../src/sim';
import { CONTENT, current, deps, step } from '../loop/fixtures';
import { promotedLine, senior } from './senior-manager/fixtures';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

/**
 * Values a crafted save can carry that `String()` cannot turn into text: JSON gives an object an own `toString` that is
 * not a function. Every refusal has to word its error without them.
 */
const HOSTILE: unknown[] = [JSON.parse('{"toString": 1}'), JSON.parse('{"toString": 1, "valueOf": 1}'), Object.create(null)];

/** Expects a refusal with an error, not an exception. */
function refused(attempt: () => { ok: boolean }, what: string) {
  let result: { ok: boolean } | undefined;
  expect(() => (result = attempt()), what).not.toThrow();
  expect(result?.ok, what).toBe(false);
}

describe('a crafted command from a save', () => {
  // @spec LINE-HABIT-003, SENIOR-HABIT-003, DIR-HABIT-003, VP-HABIT-003, LOOP-CMD-002
  it('is refused with an error by every level’s planning, however its kind, habit, setting or manager is written', () => {
    const line = promotedLine(1);
    const s = senior(1);
    const d = director(1);
    const v = vp(1);
    const levels = [
      { name: 'line manager', plan: (c: unknown) => lineManagerLevel.plan(line.level, line.sim, c), habit: 'ceremonies' },
      { name: 'senior manager', plan: (c: unknown) => seniorManagerLevel.plan(s.level, s.sim, c), habit: 'oneOnOnes' },
      { name: 'director', plan: (c: unknown) => directorLevel.plan(d.level, d.sim, c), habit: 'staffMeeting' },
      { name: 'VP', plan: (c: unknown) => vpLevel.plan(v.level, v.sim, c), habit: 'directors' },
    ];
    for (const { name, plan, habit } of levels) {
      for (const [i, bad] of HOSTILE.entries()) {
        refused(() => plan({ kind: bad }), `${name}: kind ${i}`);
        refused(() => plan({ kind: 'habit', habit: bad, value: 'weekly' }), `${name}: habit ${i}`);
        refused(() => plan({ kind: 'habit', habit, value: bad }), `${name}: setting ${i}`);
      }
    }
    for (const [i, bad] of HOSTILE.entries()) {
      refused(() => seniorManagerLevel.plan(s.level, s.sim, { kind: 'habit', habit: 'oversight', managerId: bad, value: 'close' }), `oversight manager ${i}`);
    }
  });

  // @spec SENIOR-CAL-003
  it('is refused with an error at calibration, however a move’s ratings or count are written', () => {
    const { level, sim } = senior(2);
    const month = structuredClone(sim);
    month.week = level.startWeek + 20;
    const cal = beginMonth(level, month);
    const moment = cal.moments.find((m) => m.kind === 'calibration')!;
    const entry = moment.calibration![0]!;
    const top = (['outstanding', 'exceeds', 'meets', 'partial'] as const).find((r) => entry.proposed[r] > 0)!;
    const lower = { outstanding: 'exceeds', exceeds: 'meets', meets: 'partial', partial: 'below' }[top];
    const settle = (move: unknown) => `settle:${JSON.stringify({ [entry.teamId]: [move] })}`;
    for (const choice of [
      settle({ from: top, to: { toString: 1 }, count: 1 }),
      settle({ from: top, to: lower, count: { toString: 1 } }),
      settle({ from: top, to: lower, count: { toString: 1, valueOf: 1 } }),
    ]) {
      refused(() => seniorManagerLevel.choose(cal, month, moment.id, choice), choice);
    }
  });

  // @spec DIR-BET-005
  it('is refused with an error when funding a bet, however its group is written', () => {
    const d = director(3);
    const lead = leaderOf(d.sim, d.level.groupIds[0]!)!;
    const offer = { id: 'bo1', name: 'Atlas', scope: 800, deadlineWeeks: 30, landing: 8, failing: 10, peerId: null, championId: lead, voice: 0 };
    const level: DirectorState = { ...d.level, moments: [{ id: 'm', kind: 'bets', title: 'Strategy bets', text: '', offers: [offer], choices: [{ id: 'none', label: '' }], week: 0, day: 0, time: 'morning', status: 'open' }] };
    for (const group of [{ toString: 1 }, { toString: 1, valueOf: 1 }, ['g1']]) {
      refused(() => chooseDirector(level, d.sim, 'm', `fund:${JSON.stringify({ bo1: group })}`), JSON.stringify(group));
    }
  });

  it('is named in the error only as far as it can be written out', () => {
    expect(['x', 3, true, 4n, undefined, null].map(shown)).toEqual(['x', '3', 'true', '4', 'undefined', 'null']);
    expect([...HOSTILE, [1], Symbol('s'), () => 1].map(shown)).toEqual(['an object', 'an object', 'an object', 'a list', 'a symbol', 'a function']);
  });

  // @spec LOOP-CMD-002
  it('is refused with an error by the turn loop, however its kind or moment is written', () => {
    const d = deps();
    let run = newRun(5, CONTENT, d);
    for (let week = 0; week < 20 && !current(run); week++) run = step(run, { kind: 'endWeek' }, d);
    expect(current(run)).toBeDefined();
    for (const [i, bad] of HOSTILE.entries()) {
      refused(() => apply(run, { kind: bad } as unknown as Command, CONTENT, d), `kind ${i}`);
      refused(() => apply(run, { kind: 'answer', momentId: bad, choiceId: 'x' } as unknown as Command, CONTENT, d), `moment ${i}`);
    }
  });
});
