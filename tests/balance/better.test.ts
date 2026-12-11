/// <reference types="node" />
import { afterEach, describe, expect, it } from 'vitest';
import type { Situation } from '../../src/situations';
import { clearRuleAsks, fixedRules, freeBetter, lopsided, orderSpread, pickBetter, ruleAsks, ruleShare, tableProblems, type Entry, type Rule, type SituationScene } from './better';
import { playRun, realContent, type Moment } from './harness';
import { BETTER_CHOICES, sound } from './strategies';
import { playSeniorRun, type SeniorMoment } from './senior';
import { seniorSound } from './senior-strategies';
import { playDirectorRun, type DirectorMomentSeen } from './director';
import { directorSound } from './director-strategies';
import { playVpRun, type VpMomentSeen } from './vp';
import { vpSound } from './vp-strategies';

const CONTENT = realContent();

type Effect = { type: 'value'; target: string; field: string; amount: number };
const cost: Effect = { type: 'value', target: 'engineer', field: 'motivation', amount: -3 };
const gain: Effect = { type: 'value', target: 'engineer', field: 'motivation', amount: 3 };
/** A situation with the given choices, each with one outcome of the given effects, or several outcomes. */
function situation(id: string, levels: string[], choices: Record<string, Effect[] | Effect[][]>): Situation {
  return {
    id,
    title: id,
    levels,
    priority: 'normal',
    roles: [],
    text: id,
    waitDebrief: 'A lesson.',
    choices: Object.entries(choices).map(([cid, effects]) => ({
      id: cid,
      label: cid,
      outcomes: (Array.isArray(effects[0]) ? (effects as Effect[][]) : [effects as Effect[]]).map((e, i) => ({ id: `${cid}-${i}`, effects: e, aftermath: '', debrief: '' })),
    })),
  } as unknown as Situation;
}
/** A rule over the given choices that picks the second when the scene names an `other` and the first otherwise. */
const rule = (choices: string[]): Rule => ({ choices, pick: (scene) => (scene.bound.other ? choices[1]! : choices[0]!) });

describe('better choices that depend on context', () => {
  afterEach(() => clearRuleAsks());

  // @spec BAL-CHOICE-001
  it('accepts a choice id or a rule over two or more of the situation’s choices, and names every other entry', () => {
    const content = [situation('a', ['line-manager'], { x: [gain], y: [cost] }), situation('b', ['line-manager'], { x: [gain], y: [cost] }), situation('onboarding-c', ['line-manager'], { x: [] })];
    expect(tableProblems(content, { a: 'x', b: rule(['x', 'y']) })).toEqual([]);
    // a missing entry, a choice the situation lacks, a rule over one choice, a rule naming a choice it lacks
    expect(tableProblems(content, { b: 'z' })).toEqual(['a', 'b']);
    expect(tableProblems(content, { a: 'x', b: rule(['x']) })).toEqual(['b']);
    expect(tableProblems(content, { a: 'x', b: rule(['x', 'z']) })).toEqual(['b']);
  });

  // @spec BAL-CHOICE-002
  it('counts a situation whose entry is a rule toward neither the first nor the last position', () => {
    const content = [situation('a', ['vp'], { x: [gain], y: [cost] }), situation('b', ['vp'], { x: [gain], y: [cost] }), situation('c', ['vp'], { x: [gain], y: [cost] })];
    expect(orderSpread(content, { a: 'x', b: rule(['x', 'y']), c: rule(['y', 'x']) })).toEqual({ vp: { first: 1, last: 0, of: 1 } });
    expect(orderSpread(content, { a: 'x', b: 'x', c: 'y' })).toEqual({ vp: { first: 2, last: 1, of: 3 } });
  });

  // @spec BAL-CHOICE-004
  it('holds every choice a rule can pick to a cost or an outcome that depends on context', () => {
    const content = [situation('a', ['line-manager'], { x: [cost], y: [[gain], [cost]], z: [gain] })];
    expect(freeBetter(content, { a: rule(['x', 'y']) })).toEqual([]);
    expect(freeBetter(content, { a: rule(['x', 'z']) })).toEqual(['a']);
    expect(freeBetter(content, { a: 'z' })).toEqual(['a']);
  });

  // @spec BAL-CHOICE-005
  it('asks another choice to have something in its favour only of a fixed entry', () => {
    const content = [situation('a', ['line-manager'], { x: [gain, cost], y: [cost] })];
    expect(lopsided(content, { a: 'x' })).toEqual(['a']);
    expect(lopsided(content, { a: rule(['x', 'y']) })).toEqual([]);
  });

  // @spec BAL-CHOICE-007
  it('picks by the rule from the scene and the view, falling back to the first offered choice', () => {
    const table: Record<string, Entry> = { a: rule(['x', 'y']), b: 'y' };
    const scene = (situationId: string, bound: Record<string, string>, offered = ['x', 'y']): SituationScene => ({ situationId, text: '', choices: offered.map((id) => ({ id, label: id })), bound });
    expect(pickBetter(table, scene('a', {}), {})).toBe('x');
    expect(pickBetter(table, scene('a', { other: 'e2' }), {})).toBe('y');
    expect(pickBetter(table, scene('a', { other: 'e2' }, ['z', 'x']), {})).toBe('z');
    expect(pickBetter(table, scene('b', {}), {})).toBe('y');
    expect(pickBetter(table, scene('none', {}, ['z']), {})).toBe('z');
    // the view reaches the rule too
    const byView: Record<string, Entry> = { a: { choices: ['x', 'y'], pick: (_s, view) => ((view as { calm: boolean }).calm ? 'y' : 'x') } };
    expect(pickBetter(byView, scene('a', {}), { calm: true })).toBe('y');
  });

  // @spec BAL-CHOICE-008
  it('fails a rule asked ten times or more that picks the same choice every time', () => {
    const table: Record<string, Entry> = { a: rule(['x', 'y']), b: rule(['x', 'y']), c: rule(['x', 'y']) };
    const ask = (id: string, bound: Record<string, string>) => pickBetter(table, { situationId: id, text: '', choices: [{ id: 'x', label: 'x' }, { id: 'y', label: 'y' }], bound }, {});
    for (let i = 0; i < 10; i++) ask('a', {});
    for (let i = 0; i < 9; i++) ask('b', {});
    ask('b', { other: 'e2' });
    for (let i = 0; i < 9; i++) ask('c', {});
    expect(ruleAsks()).toEqual({ a: { x: 10 }, b: { x: 9, y: 1 }, c: { x: 9 } });
    // b decided something; c was asked too rarely to judge
    expect(fixedRules(ruleAsks())).toEqual(['a']);
  });

  // @spec BAL-CHOICE-009
  it('counts, for each level, the situations whose entry is a rule', () => {
    const content = [situation('a', ['line-manager'], { x: [gain], y: [cost] }), situation('b', ['line-manager', 'vp'], { x: [gain], y: [cost] }), situation('onboarding-c', ['line-manager'], { x: [] })];
    expect(ruleShare(content, { a: 'x', b: rule(['x', 'y']) })).toEqual({ 'line-manager': { rules: 1, of: 2 }, vp: { rules: 1, of: 1 } });
  });
});

describe('what strategies see of a situation', () => {
  /** The real situation's role names, which every bound role must be one of. */
  const roles = (id: string) => new Set(CONTENT.find((s) => s.id === id)!.roles.map((r) => r.name));
  const seenBound = (moments: { situationId?: string; bound?: Record<string, string> }[]) => {
    expect(moments.length).toBeGreaterThan(0);
    for (const m of moments) {
      expect(m.bound, m.situationId).toBeDefined();
      for (const role of Object.keys(m.bound!)) expect(roles(m.situationId!).has(role), `${m.situationId}: ${role}`).toBe(true);
    }
    expect(moments.some((m) => Object.keys(m.bound ?? {}).length > 0)).toBe(true);
  };

  // @spec BAL-CHOICE-006
  it('gives a strategy the people and teams each situation’s scene names, at every level', () => {
    const line: Moment[] = [];
    playRun({ name: 'spy', naive: true, choose: (_s, m) => (m.source === 'situation' && line.push(m), 'wait') }, 1, CONTENT);
    seenBound(line);
    const senior: SeniorMoment[] = [];
    playSeniorRun({ name: 'spy', naive: true, choose: (_s, m) => (m.source === 'situation' && senior.push(m), 'wait') }, 1, CONTENT);
    seenBound(senior);
    const director: DirectorMomentSeen[] = [];
    playDirectorRun({ name: 'spy', naive: true, choose: (_s, m) => (m.source === 'situation' && director.push(m), 'wait') }, 1, CONTENT);
    seenBound(director);
    const vp: VpMomentSeen[] = [];
    playVpRun({ name: 'spy', naive: true, choose: (_s, m) => (m.source === 'situation' && vp.push(m), 'wait') }, 1, CONTENT);
    seenBound(vp);
  }, 120_000);
});

describe('sound practice at every level', () => {
  /** Puts a rule in the real table for a situation of the level, for the length of one check. */
  function withRule<X>(level: string, check: (id: string) => X): X {
    const s = CONTENT.find((x) => x.levels.includes(level) && typeof BETTER_CHOICES[x.id] === 'string' && x.choices.length >= 2)!;
    const was = BETTER_CHOICES[s.id]!;
    BETTER_CHOICES[s.id] = rule([s.choices[1]!.id, s.choices[0]!.id]);
    try {
      return check(s.id);
    } finally {
      BETTER_CHOICES[s.id] = was;
    }
  }
  const offered = (id: string) => CONTENT.find((s) => s.id === id)!.choices.map((c) => ({ id: c.id, label: c.label }));

  // @spec BAL-CHOICE-007, BAL-SENIOR-008
  it('picks a situation’s better choice by its rule, from the scene’s people', () => {
    withRule('line-manager', (id) => {
      const m = (bound: Record<string, string>): Moment => ({ id: 'p', source: 'situation', day: 0, time: 'morning', title: id, text: '', choices: offered(id), situationId: id, bound });
      expect(sound.choose({ week: 0, view: {} as never, reviews: [] }, m({}))).toBe(offered(id)[1]!.id);
      expect(sound.choose({ week: 0, view: {} as never, reviews: [] }, m({ other: 'e2' }))).toBe(offered(id)[0]!.id);
    });
    withRule('senior-manager', (id) => {
      const m = (bound: Record<string, string>): SeniorMoment => ({ id: 'p', source: 'situation', situationId: id, title: id, text: '', choices: offered(id), bound });
      expect(seniorSound.choose({} as never, m({}))).toBe(offered(id)[1]!.id);
      expect(seniorSound.choose({} as never, m({ other: 'm2' }))).toBe(offered(id)[0]!.id);
    });
    withRule('director', (id) => {
      const m = (bound: Record<string, string>) => ({ id: 'p', source: 'situation', situationId: id, title: id, text: '', choices: offered(id), bound }) as DirectorMomentSeen;
      expect(directorSound.choose({} as never, m({}))).toBe(offered(id)[1]!.id);
      expect(directorSound.choose({} as never, m({ other: 's2' }))).toBe(offered(id)[0]!.id);
    });
    withRule('vp', (id) => {
      const m = (bound: Record<string, string>) => ({ id: 'p', source: 'situation', situationId: id, title: id, text: '', choices: offered(id), bound }) as VpMomentSeen;
      expect(vpSound.choose({} as never, m({}))).toBe(offered(id)[1]!.id);
      expect(vpSound.choose({} as never, m({ other: 'd2' }))).toBe(offered(id)[0]!.id);
    });
  });
});
