import { describe, expect, it } from 'vitest';
import { causesOf, slips, withCauses, type Moved, type Slowed } from '../../src/levels/org/causes';
import { DIRECTOR_TUNING } from '../../src/levels/director/tuning';
import { VP_TUNING } from '../../src/levels/vp/tuning';
import { directorLevel } from '../../src/levels/director';
import { vpLevel } from '../../src/levels/vp';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { senior } from './senior-manager/fixtures';
import type { CareerLevel } from '../../src/loop/types';
import type { ChangeLogEntry, SimState } from '../../src/sim';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

type Fake = { moved?: Moved; slowed?: Slowed; lateBefore?: string[]; units: string[] };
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
  it('names the leader’s running of a unit with the leader’s name, and marks it as the leader’s', () => {
    const words = { a: 'the cuts', drift: 'how its director runs it' };
    const led = {
      teams: { g1: { id: 'g1', name: 'Onboarding', leader: { kind: 'person', id: 'p1' } }, g2: { id: 'g2', name: 'Mobile', leader: null } },
      people: { p1: { id: 'p1', name: 'Ilya Castellano', status: 'active' } },
    } as unknown as SimState;
    const drift = (id: string, before: number, after: number): ChangeLogEntry => ({ cause: { kind: 'rule', ruleId: 'drift' }, target: { kind: 'team', id }, field: 'motivation', before, after });
    const run = (log: ChangeLogEntry[], unit = 'g1') => {
      const inner = fakeLevel([], log, 'motivation');
      const e = withCauses(inner, { units: (l) => l.units, words, leader: 'drift' }).endWeek({ units: ['g1', 'g2'] }, led);
      if (!e.ok) throw new Error(e.error);
      const changes = (e.recap as { changes: { lossesAhead: { because?: string[]; leader?: string }[]; pushedBy: Record<string, { motivation: string[]; leader?: string }> } }).changes;
      return { ahead: { ...changes.lossesAhead[0]!, id: undefined }, pushed: changes.pushedBy[unit] };
    };
    // only the leader's running: named, and marked
    const only = run([drift('g1', 60, 52)]);
    expect(only.ahead).toMatchObject({ because: ['how Ilya Castellano runs it'], leader: 'how Ilya Castellano runs it' });
    expect(only.pushed).toMatchObject({ motivation: ['how Ilya Castellano runs it'], leader: 'how Ilya Castellano runs it' });
    // one cause among others: still named, still marked, in the list
    const among = run([entry('g1', 'motivation', 60, 50, 'a'), drift('g1', 50, 46)]);
    expect(among.ahead).toMatchObject({ because: ['the cuts', 'how Ilya Castellano runs it'], leader: 'how Ilya Castellano runs it' });
    // not among the causes: no mark
    expect(run([entry('g1', 'motivation', 60, 50, 'a')]).ahead.leader).toBeUndefined();
    // a unit with no leader keeps the level's own words
    expect(run([drift('g2', 60, 52)], 'g2').pushed).toMatchObject({ motivation: ['how its director runs it'], leader: 'how its director runs it' });
  });

  // @spec DIR-RECAP-009, VP-RECAP-007, SENIOR-RECAP-011
  it('names the leader’s running of a unit at the senior manager, director and VP levels', () => {
    const check = <L extends { moved?: Moved }>(lvl: CareerLevel<L>, start: { level: L; sim: SimState }, unit: string, ruleId: string) => {
      const leader = start.sim.teams[unit]!.leader!;
      const name = start.sim.people[(leader as { id: string }).id]!.name;
      const l = lvl.afterAdvance(lvl.beginWeek(start.level, start.sim), start.sim, [{ cause: { kind: 'rule', ruleId }, target: { kind: 'team', id: unit }, field: 'motivation', before: 60, after: 50 }]).level;
      const e = lvl.endWeek(l, start.sim);
      if (!e.ok) throw new Error(e.error);
      expect((e.recap as { changes: { pushedBy: Record<string, unknown> } }).changes.pushedBy[unit]).toMatchObject({ motivation: [`how ${name} runs it`], leader: `how ${name} runs it` });
    };
    const s = senior(3);
    check(seniorManagerLevel, s, s.level.teamIds[0]!, 'senior.drift');
    const d = director(3);
    check(directorLevel, d, d.level.groupIds[0]!, 'director.drift');
    const v = vp(3);
    check(vpLevel, v, v.level.divisionIds[0]!, 'vp.drift');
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

/** A simulation at week 40 holding the given projects, each on a team the test names. */
function withProjects(projects: { id: string; teamId: string; progress: number; deadlineWeek?: number }[]): SimState {
  return {
    week: 40,
    teams: { g1: { id: 'g1', name: 'Platform' }, g2: { id: 'g2', name: 'Growth' } },
    projects: Object.fromEntries(projects.map((p) => [p.id, { id: p.id, name: `Project ${p.id}`, teamId: p.teamId, status: 'active', scope: 100, progress: p.progress, startWeek: 0, deadlineWeek: p.deadlineWeek ?? 80, risk: 0, techDebt: 0 }])),
  } as unknown as SimState;
}
const work = (id: string, before: number, after: number, cause: ChangeLogEntry['cause']): ChangeLogEntry => ({ cause, target: { kind: 'project', id }, field: 'progress', before, after });
const slipped = (recap: unknown) => (recap as { changes: { slipped?: unknown } }).changes.slipped;

describe('why a project slipped', () => {
  // @spec DIR-RECAP-019, VP-RECAP-013
  it('names, once the turn has played, each project late now that became late or lost ground or people since the last recap, and what slowed it most', () => {
    const words = { lend: 'people lent to a peer', plan: 'annual planning' };
    // p1 is behind and lost ground to a loan and a setback; p2 is behind and was last time, with nothing new; p3 is on schedule
    const sim = withProjects([
      { id: 'p1', teamId: 'g1', progress: 20 },
      { id: 'p2', teamId: 'g2', progress: 30 },
      { id: 'p3', teamId: 'g2', progress: 90 },
      { id: 'p4', teamId: 'g2', progress: 45, deadlineWeek: 30 },
    ]);
    const inner = fakeLevel([work('p1', 30, 24, { kind: 'action', actionId: 'lend' })], [], 'motivation');
    const level = withCauses(inner, { units: (l) => l.units, words, slips: true });
    let l: Fake = { units: ['g1', 'g2'], lateBefore: ['p2', 'p4'] };
    l = (level.choose(l, sim, 'm', 'x') as { level: Fake }).level;
    const e = level.endWeek(l, sim);
    if (!e.ok) throw new Error(e.error);
    // what slipped waits for the turn to be played
    expect(slipped(e.recap)).toBeUndefined();
    const played = level.afterAdvance(
      e.level,
      sim,
      [
        work('p1', 24, 34, { kind: 'rule', ruleId: 'rule.projectWork' }),
        work('p1', 34, 20, { kind: 'rule', ruleId: 'rule.setbacks' }),
        { cause: { kind: 'rule', ruleId: 'rule.departure' }, target: { kind: 'team', id: 'g2' }, field: 'headcount', before: 12, after: 10 },
      ],
      e.recap,
    );
    expect(slipped(played.recap)).toEqual([
      // the setback cost 14, the loan 6; the week's own work is not a cause
      { projectId: 'p1', name: 'Project p1', unitId: 'g1', unit: 'Platform', overdue: false, because: ['setbacks', 'people lent to a peer'] },
      // late before, and its group lost people since: it is named again, with that
      { projectId: 'p2', name: 'Project p2', unitId: 'g2', unit: 'Growth', overdue: false, because: ['2 people leaving'] },
      { projectId: 'p4', name: 'Project p4', unitId: 'g2', unit: 'Growth', overdue: true, because: ['2 people leaving'] },
    ]);
    // what is remembered starts again, and what is late now is what was late at this recap
    expect(played.level.slowed).toEqual({ progress: {}, heads: {} });
    expect(played.level.lateBefore).toEqual(['p1', 'p2', 'p4']);
    // a project late before with nothing new is not named again
    const turn = (from: Fake, at: SimState) => {
      const ended = level.endWeek(from, at);
      if (!ended.ok) throw new Error(ended.error);
      return level.afterAdvance(ended.level, at, [], ended.recap);
    };
    expect(slipped(turn(played.level, sim).recap)).toEqual([]);
    // a project on schedule as the turn ends and late once it has played is named in that turn's recap
    const fresh = turn({ units: ['g1', 'g2'], lateBefore: [] }, withProjects([{ id: 'p5', teamId: 'g1', progress: 10 }]));
    expect(slipped(fresh.recap)).toEqual([{ projectId: 'p5', name: 'Project p5', unitId: 'g1', unit: 'Platform', overdue: false, because: [] }]);
  });

  // @spec DIR-RECAP-019, VP-RECAP-013
  it('names a project still late with nothing new every recap while it is on pace to land far past its date, with how far', () => {
    // at week 40, p1 has done 30 of 100 since week 0, so it lands at week 134, 54 past its week-80 deadline; p2 lands 9 past it
    const sim = withProjects([{ id: 'p1', teamId: 'g1', progress: 30 }, { id: 'p2', teamId: 'g2', progress: 45 }]);
    const slow = slips(undefined, ['p1', 'p2'], ['g1', 'g2'], sim, {}, 26);
    expect(slow.slipped).toEqual([{ projectId: 'p1', name: 'Project p1', unitId: 'g1', unit: 'Platform', overdue: false, lateBy: 54, because: [] }]);
    // with no such weeks, a project late before with nothing new is not named again
    expect(slips(undefined, ['p1', 'p2'], ['g1', 'g2'], sim, {}).slipped).toEqual([]);
    // the director names it past its re-plan weeks, and the VP past its own
    expect(DIRECTOR_TUNING.trouble.replanWeeks).toBe(26);
    expect(VP_TUNING.farLateWeeks).toBe(26);
  });

  // @spec DIR-RECAP-019, VP-RECAP-013
  it('is reported by the director and VP levels, and not by the senior manager, whose recap has its own slipped list', () => {
    const late = (lvl: CareerLevel<{ moved?: Moved }>, start: { level: { moved?: Moved }; sim: SimState }) => {
      const e = lvl.endWeek(lvl.beginWeek(start.level, start.sim), start.sim);
      if (!e.ok) throw new Error(e.error);
      return slipped(lvl.afterAdvance(e.level, e.sim, [], e.recap).recap);
    };
    expect(Array.isArray(late(directorLevel as never, director(3) as never))).toBe(true);
    expect(Array.isArray(late(vpLevel as never, vp(3) as never))).toBe(true);
    const s = senior(3);
    const e = seniorManagerLevel.endWeek(seniorManagerLevel.beginWeek(s.level, s.sim), s.sim);
    if (!e.ok) throw new Error(e.error);
    expect((e.level as { lateBefore?: string[] }).lateBefore).toBeUndefined();
  });
});
