/// <reference types="node" />
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileDirectory, compileSituations } from '../../scripts/compile-situations';
import { createEngine, evaluateCondition, loadContent, type Situation } from '../../src/situations';
import { startRun } from '../../src/levels/line-manager';
import type { Cause, Rating } from '../../src/sim';
import { playRun, realContent, type Strategy } from '../balance/harness';
import { contrarian, delegator, sound } from '../balance/strategies';
import { patch } from '../sim/fixtures';
import { PERSONALITIES } from '../../src/personalities';
import { engine, expectResolved, fresh, presentOne, rejectionOf, resolve, select, sit, valid } from './fixtures';

const FILE = `---
id: quiet-1on1
title: Quiet in the 1:1
levels: [line-manager]
priority: normal
cooldownWeeks: 13
roles:
  - name: engineer
    kind: person
    where: { value: engineer.motivation, below: 40 }
choices:
  - id: ask
    label: Ask what would help
    outcomes:
      - id: opens-up
        when: { value: engineer.trust, atLeast: 50 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 10 }
        aftermath: "{engineer} opens up."
        debrief: Asking works with trust.
      - id: deflects
        effects: []
        aftermath: "{engineer} says it's fine."
        debrief: Without trust, a direct question gets a polite non-answer.
---

{engineer} answers every question with a word or two.
`;

describe('content compiler', () => {
  // @spec SIT-CONTENT-001
  it('compiles front matter and body into a situation', () => {
    const result = compileSituations([{ path: 'quiet-1on1.md', text: FILE }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle).toHaveLength(1);
    const s = result.bundle[0]!;
    expect(s.id).toBe('quiet-1on1');
    expect(s.cooldownWeeks).toBe(13);
    expect(s.choices[0]!.outcomes.map((o) => o.id)).toEqual(['opens-up', 'deflects']);
    expect(s.text).toBe('{engineer} answers every question with a word or two.');
  });

  // @spec SIT-CONTENT-001
  it('reads every situation file in a directory and writes one bundle', () => {
    const dir = mkdtempSync(join(tmpdir(), 'situations-'));
    mkdirSync(join(dir, 'in'));
    writeFileSync(join(dir, 'in', 'a.md'), FILE);
    writeFileSync(join(dir, 'in', 'b.md'), FILE.replace('id: quiet-1on1', 'id: quiet-again'));
    writeFileSync(join(dir, 'in', 'notes.txt'), 'not a situation');
    const out = join(dir, 'bundle.json');
    expect(compileDirectory(join(dir, 'in'), out).ok).toBe(true);
    const bundle = JSON.parse(readFileSync(out, 'utf8')) as Situation[];
    expect(bundle.map((s) => s.id)).toEqual(['quiet-1on1', 'quiet-again']);
  });

  // @spec SIT-CONTENT-002
  it('fails naming the file and field, and writes nothing, when a file is invalid', () => {
    const result = compileSituations([
      { path: 'good.md', text: FILE },
      { path: 'bad.md', text: FILE.replace('priority: normal', 'priority: sometimes') },
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.path).toBe('bad.md');
    expect(result.errors[0]!.message).toMatch(/priority/);

    const dir = mkdtempSync(join(tmpdir(), 'situations-'));
    writeFileSync(join(dir, 'bad.md'), '# no front matter');
    const out = join(dir, 'bundle.json');
    expect(compileDirectory(dir, out).ok).toBe(false);
    expect(existsSync(out)).toBe(false);
  });

  // @spec SIT-CONTENT-001
  it('compiles the situations in content/situations', () => {
    const dir = mkdtempSync(join(tmpdir(), 'situations-'));
    const result = compileDirectory(join(import.meta.dirname, '../../content/situations'), join(dir, 'bundle.json'));
    if (!result.ok) throw new Error(result.errors.map((e) => `${e.path}: ${e.message}`).join('\n'));
    expect(result.bundle.length).toBeGreaterThan(0);
  });

  // @spec SIT-CONTENT-029
  it('gives every situation in content/situations a title of its own', () => {
    const dir = mkdtempSync(join(tmpdir(), 'situations-'));
    const result = compileDirectory(join(import.meta.dirname, '../../content/situations'), join(dir, 'bundle.json'));
    if (!result.ok) throw new Error('content does not compile');
    const titles = (result.bundle as { id: string; title: string }[]).map((s) => s.title);
    const twice = titles.filter((t, i) => titles.indexOf(t) !== i);
    expect(twice).toEqual([]);
  });

  // @spec SIT-COND-019
  it('tells a manager’s feedback that the player hovers only while the player watches them, under coaching only when they want autonomy, and once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'situations-'));
    const result = compileDirectory(join(import.meta.dirname, '../../content/situations'), join(dir, 'bundle.json'));
    if (!result.ok) throw new Error('content does not compile');
    const hover = result.bundle.find((x) => x.id === 'senior-upward-feedback')!;
    const where = hover.roles.find((r) => r.name === 'manager')!.where!;
    const { sim } = startRun(1);
    const id = Object.keys(sim.people)[0]!;
    const asManager = structuredClone(sim);
    asManager.people[id]!.role = 'manager';
    asManager.people[id]!.want = 'autonomy';
    // coaching serves a manager who wants growth, so they don't call it hovering
    const wantsGrowth = structuredClone(asManager);
    wantsGrowth.people[id]!.want = 'growth';
    const holds = (s: typeof sim, oversight?: string) => evaluateCondition(where, { sim: s, engine: createEngine(1), bindings: { manager: id }, kinds: { manager: 'person' }, ...(oversight && { oversight: { [id]: oversight } }) });
    expect(holds(asManager, 'close')).toBe(true);
    expect(holds(asManager, 'coaching')).toBe(true);
    expect(holds(asManager, 'handsOff')).toBe(false);
    expect(holds(wantsGrowth, 'coaching')).toBe(false);
    expect(holds(wantsGrowth, 'close')).toBe(true);
    expect(holds(asManager)).toBe(false);
    // once they have given it, never again
    const told = structuredClone(asManager);
    told.people[id]!.history.push({ week: 1, cause: { kind: 'situation', situationId: 'senior-upward-feedback', choiceId: 'explain' }, note: 'Gave you feedback and got an explanation back' });
    expect(holds(told, 'close')).toBe(false);
    // every answer leaves the memory that keeps it from coming back
    for (const choice of hover.choices) for (const o of choice.outcomes) expect(o.effects.some((e) => (e as { target?: string; historyNote?: string }).target === 'manager' && (e as { historyNote?: string }).historyNote)).toBe(true);
  });

  // @spec SIT-CONTENT-002
  it('rejects a text field in the front matter', () => {
    const result = compileSituations([{ path: 'x.md', text: FILE.replace('cooldownWeeks: 13', 'cooldownWeeks: 13\ntext: Hidden') }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]!.message).toMatch(/text/);
  });

  // @spec SIT-CONTENT-015
  it('rejects YAML aliases and custom tags', () => {
    const alias = FILE.replace('cooldownWeeks: 13', 'cooldownWeeks: &weeks 13\nweight: *weeks');
    const tag = FILE.replace('cooldownWeeks: 13', 'cooldownWeeks: !!js/function "return 1"');
    for (const text of [alias, tag]) expect(compileSituations([{ path: 'x.md', text }]).ok).toBe(false);
  });
});

describe('loading and validation', () => {
  // @spec SIT-CONTENT-003
  it('returns valid situations and an error per invalid one', () => {
    const { situations, errors } = loadContent([sit({ id: 'a' }), { ...sit({ id: 'b' }), priority: 'whenever' }, sit({ id: 'c' })]);
    expect(situations.map((s) => s.id)).toEqual(['a', 'c']);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.situationId).toBe('b');
    expect(errors[0]!.message).toMatch(/priority/);
  });

  // @spec SIT-CONTENT-003
  it('uses the same validator in the compiler and the loader', () => {
    const bad = FILE.replace('field: motivation', 'field: happiness');
    const compiled = compileSituations([{ path: 'x.md', text: bad }]);
    expect(compiled.ok).toBe(false);
    const good = compileSituations([{ path: 'x.md', text: FILE }]);
    if (!good.ok) throw new Error('expected the fixture to compile');
    const broken = structuredClone(good.bundle);
    (broken[0]!.choices[0]!.outcomes[0]!.effects[0] as { field: string }).field = 'happiness';
    expect(loadContent(broken).errors).toHaveLength(1);
    if (!compiled.ok) expect(compiled.errors[0]!.message).toBe(loadContent(broken).errors[0]!.message);
  });

  // @spec SIT-CONTENT-004
  it('rejects missing fields, wrong types and undefined fields', () => {
    const { title: _title, ...noTitle } = sit();
    expect(rejectionOf(noTitle)).toMatch(/title/);
    expect(rejectionOf({ ...sit(), levels: 'line-manager' })).toMatch(/levels/);
    expect(rejectionOf({ ...sit(), mood: 'grim' })).toMatch(/mood/);
    expect(rejectionOf({ ...sit(), quietWeek: 'yes' })).toMatch(/quietWeek/);
    expect(loadContent([{ ...sit(), quietWeek: true }]).errors).toEqual([]);
    expect(rejectionOf(JSON.parse(`{"__proto__": {"polluted": true}, ${JSON.stringify(sit()).slice(1)}`))).toMatch(/__proto__/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(rejectionOf({ ...sit(), roles: [{ name: 'engineer', kind: 'person', constructor: 'x' }] })).toMatch(/constructor/);
  });

  // @spec SIT-CONTENT-005
  it('rejects a duplicate id', () => {
    const { situations, errors } = loadContent([sit({ id: 'a' }), sit({ id: 'a' })]);
    expect(situations.map((s) => s.id)).toEqual(['a']);
    expect(errors[0]!.message).toMatch(/duplicate/i);
  });

  // @spec SIT-CONTENT-006
  it('rejects unknown condition forms, operators, subjects and properties', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    expect(rejectionOf(roleWhere({ maybe: [] }))).toMatch(/maybe/);
    expect(rejectionOf(roleWhere({ value: 'engineer.motivation', around: 40 }))).toMatch(/around/);
    expect(rejectionOf(roleWhere({ value: 'boss.motivation', below: 40 }))).toMatch(/boss/);
    expect(rejectionOf(roleWhere({ value: 'engineer.happiness', below: 40 }))).toMatch(/happiness/);
    expect(rejectionOf(roleWhere({ value: 'engineer.headcount', below: 4 }))).toMatch(/headcount/);
  });

  // @spec SIT-CONTENT-007
  it('rejects references to roles from when, or to roles bound later', () => {
    expect(rejectionOf(sit({ when: { value: 'engineer.motivation', below: 40 } }))).toMatch(/engineer/);
    expect(
      rejectionOf(
        sit({
          roles: [
            { name: 'engineer', kind: 'person', where: { value: 'engineer.team', is: { value: 'lead.ledTeam' } } },
            { name: 'lead', kind: 'person' },
          ],
        }),
      ),
    ).toMatch(/lead/);
    valid(
      sit({
        roles: [
          { name: 'lead', kind: 'person' },
          { name: 'engineer', kind: 'person', where: { value: 'engineer.team', is: { value: 'lead.ledTeam' } } },
        ],
      }),
    );
  });

  // @spec SIT-CONTENT-008
  it('rejects placeholders naming unknown roles or properties', () => {
    expect(rejectionOf(sit({ text: '{boss} is here.' }))).toMatch(/boss/);
    expect(rejectionOf(sit({ text: '{engineer.mood} is low.' }))).toMatch(/mood/);
    const choices = sit().choices;
    expect(rejectionOf(sit({ choices: [{ ...choices[0]!, label: 'Call {lead}' }] }))).toMatch(/lead/);
  });

  // @spec SIT-CONTENT-009
  it('rejects malformed effects, hires, new projects and roles of the wrong kind', () => {
    const withEffect = (effect: unknown) => {
      const s = sit({ roles: [{ name: 'engineer', kind: 'person' }, { name: 'team', kind: 'team' }] });
      s.choices[0]!.outcomes[0]!.effects = [effect as never];
      return s;
    };
    expect(rejectionOf(withEffect({ type: 'value', target: 'engineer', field: 'motivation' }))).toMatch(/amount/);
    expect(rejectionOf(withEffect({ type: 'hire', teamId: 'team', person: {} }))).toMatch(/hire/);
    expect(rejectionOf(withEffect({ type: 'startProject', project: {} }))).toMatch(/startProject/);
    expect(rejectionOf(withEffect({ type: 'value', target: 'team', field: 'trust', amount: 5 }))).toMatch(/trust/);
    expect(rejectionOf(withEffect({ type: 'move', personId: 'team', teamId: 'engineer' }))).toMatch(/personId/);
    expect(rejectionOf(withEffect({ type: 'value', target: 'nobody', field: 'motivation', amount: 5 }))).toMatch(/nobody/);
    valid(withEffect({ type: 'move', personId: 'engineer', teamId: 'team' }));
    valid(withEffect({ type: 'rate', target: 'engineer', rating: 'meets' }));
    valid(withEffect({ type: 'value', target: 'player', field: 'reputation', amount: -3 }));
  });

  // @spec SIT-CONTENT-010
  it('requires choices, outcomes, and a final unconditional outcome', () => {
    const outcome = sit().choices[0]!.outcomes[0]!;
    const withOutcomes = (outcomes: unknown[]) => sit({ choices: [{ id: 'c', label: 'C', outcomes } as never] });
    expect(rejectionOf(sit({ choices: [] }))).toMatch(/choice/);
    expect(rejectionOf(withOutcomes([]))).toMatch(/outcome/);
    expect(rejectionOf(withOutcomes([{ ...outcome, when: { all: [] } }]))).toMatch(/last outcome/);
    expect(rejectionOf(withOutcomes([outcome, { ...outcome, id: 'other' }]))).toMatch(/when/);
    valid(withOutcomes([{ ...outcome, id: 'first', when: { all: [] } }, outcome]));
  });

  // @spec SIT-CONTENT-011
  it('returns an error without throwing for malformed bundles', () => {
    for (const input of ['not json', '{"a": 1}', 42, null, '[1, 2]']) {
      const result = loadContent(input);
      expect(result.situations).toEqual([]);
      expect(result.errors.length).toBeGreaterThan(0);
    }
    expect(loadContent(JSON.stringify([sit()])).situations).toHaveLength(1);
  });

  // @spec SIT-CONTENT-012
  it('never evaluates content as code', () => {
    const hostile = sit({
      id: 'hostile',
      text: '${globalThis.pwned = true} {engineer}',
      roles: [{ name: 'engineer', kind: 'person', where: { value: 'engineer.want', in: ['growth', 'constructor'] } } as never],
    });
    const { errors } = loadContent([hostile]);
    expect((globalThis as Record<string, unknown>).pwned).toBeUndefined();
    expect(errors).toHaveLength(1);
  });

  // @spec SIT-CONTENT-026
  it('takes an optional wait debrief: a plain, non-empty line with no placeholders', () => {
    expect(loadContent([sit({ waitDebrief: 'Waiting has a cost.' })]).errors).toEqual([]);
    expect(rejectionOf(sit({ waitDebrief: '' }))).toMatch(/waitDebrief/);
    expect(rejectionOf(sit({ waitDebrief: 3 } as never))).toMatch(/waitDebrief/);
    expect(rejectionOf(sit({ waitDebrief: 'Ask {engineer} later.' }))).toMatch(/waitDebrief/);
  });

  // @spec SIT-CONTENT-027
  it('rejects a history note with a placeholder, since notes are shown as written', () => {
    const withEffect = (effect: unknown) =>
      sit({ choices: [{ id: 'talk', label: 'Talk to {engineer}', outcomes: [{ id: 'fine', effects: [effect as never], aftermath: '{engineer} nods.', debrief: 'Talking helps.' }] }] });
    const value = { type: 'value', target: 'engineer', field: 'motivation', amount: 5 };
    const rate = { type: 'rate', target: 'engineer', rating: 'meets' };
    expect(loadContent([withEffect({ ...value, historyNote: 'Took over a contractor\'s work' })]).errors).toEqual([]);
    expect(loadContent([withEffect({ ...rate, historyNote: 'Rated after a hard quarter' })]).errors).toEqual([]);
    expect(rejectionOf(withEffect({ ...value, historyNote: 'Took over the work on {project}' }))).toMatch(/historyNote/);
    expect(rejectionOf(withEffect({ ...rate, historyNote: 'Rated by {engineer}' }))).toMatch(/historyNote/);
  });

  // @spec SIT-CONTENT-013
  it('rejects bad weights, cooldowns, literal types, in-lists, rating levels and history subjects', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    expect(rejectionOf(sit({ weight: 0 }))).toMatch(/weight/);
    expect(rejectionOf(sit({ cooldownWeeks: -1 }))).toMatch(/cooldownWeeks/);
    expect(rejectionOf(sit({ personCooldownWeeks: -1 }))).toMatch(/personCooldownWeeks/);
    expect(loadContent([sit({ personCooldownWeeks: 0 })]).errors).toEqual([]);
    expect(rejectionOf(roleWhere({ value: 'engineer.motivation', below: 'high' }))).toMatch(/motivation/);
    expect(rejectionOf(roleWhere({ value: 'engineer.want', is: 'money' }))).toMatch(/want/);
    expect(rejectionOf(roleWhere({ value: 'engineer.want', below: 'growth' }))).toMatch(/below/);
    expect(rejectionOf(roleWhere({ value: 'engineer.want', in: 'growth' }))).toMatch(/in/);
    expect(
      rejectionOf(sit({ roles: [{ name: 'team', kind: 'team', where: { value: 'team.ratings.great', above: 0 } }], text: 'x', choices: [{ id: 'c', label: 'c', outcomes: [{ id: 'o', effects: [], aftermath: '', debrief: '' }] }] })),
    ).toMatch(/great/);
    expect(
      rejectionOf(sit({ roles: [{ name: 'team', kind: 'team', where: { history: 'team', atLeast: 1 } }], text: 'x', choices: [{ id: 'c', label: 'c', outcomes: [{ id: 'o', effects: [], aftermath: '', debrief: '' }] }] })),
    ).toMatch(/history/);
    valid(roleWhere({ value: 'engineer.performance', below: { value: 'engineer.correspondingRating' } }));
    valid(roleWhere({ value: 'engineer.want', in: ['growth', 'autonomy'] }));
    valid(roleWhere({ history: 'engineer', action: 'line-manager.habit.one-on-ones', withinWeeks: 4, is: 0 }));
  });

  // @spec SIT-CONTENT-016
  it('rejects comparing an id-valued property with a literal', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    for (const property of ['id', 'team', 'ledTeam']) {
      expect(rejectionOf(roleWhere({ value: `engineer.${property}`, is: 't1' }))).toMatch(property);
    }
    expect(rejectionOf(roleWhere({ value: 'engineer.team', in: ['t1'] }))).toMatch(/team/);
    valid(roleWhere({ value: 'engineer.team', isNot: { value: 'player.team' } }));
  });

  // @spec SIT-CONTENT-017
  it('allows a form only on team roles, and only detailed or aggregate', () => {
    const plainChoices = sit().choices.map((ch) => ({ ...ch, label: 'Talk', outcomes: ch.outcomes.map((o) => ({ ...o, effects: [], aftermath: '', debrief: '' })) }));
    const withRole = (role: unknown) => sit({ roles: [role as never], text: 'x', choices: plainChoices });
    expect(rejectionOf(withRole({ name: 'engineer', kind: 'person', form: 'aggregate' }))).toMatch(/form/);
    expect(rejectionOf(withRole({ name: 'team', kind: 'team', form: 'huge' }))).toMatch(/form/);
    valid(withRole({ name: 'team', kind: 'team', form: 'detailed' }));
  });

  // @spec SIT-CONTENT-018
  it('requires form aggregate for effects only aggregate teams accept', () => {
    const withTeam = (form: string | undefined, effect: unknown) =>
      sit({
        roles: [{ name: 'team', kind: 'team', ...(form && { form }) } as never],
        text: '{team}',
        choices: [{ id: 'c', label: 'C', outcomes: [{ id: 'o', effects: [effect as never], aftermath: '', debrief: '' }] }],
      });
    const reRate = { type: 'reRate', teamId: 'team', from: 'unrated', to: 'meets', count: 1 };
    const headcount = { type: 'value', target: 'team', field: 'headcount', amount: -1 };
    const attrition = { type: 'value', target: 'team', field: 'attritionRisk', amount: 5 };
    for (const effect of [reRate, headcount, attrition]) {
      expect(rejectionOf(withTeam(undefined, effect))).toMatch(/aggregate/);
      expect(rejectionOf(withTeam('detailed', effect))).toMatch(/aggregate/);
      valid(withTeam('aggregate', effect));
    }
    valid(withTeam(undefined, { type: 'value', target: 'team', field: 'stress', amount: 5 }));
  });

  // @spec SIT-CONTENT-019
  it('rejects duplicate choice ids, and duplicate outcome ids within a choice', () => {
    const choice = sit().choices[0]!;
    expect(rejectionOf(sit({ choices: [choice, { ...choice, label: 'Again' }] }))).toMatch(/talk/);
    const outcome = choice.outcomes[0]!;
    const twice = { ...choice, outcomes: [{ ...outcome, when: { all: [] } }, outcome] };
    expect(rejectionOf(sit({ choices: [twice as never] }))).toMatch(/fine/);
    const other = { ...choice, id: 'other' };
    valid(sit({ choices: [choice, other] }));
  });

  // @spec SIT-CONTENT-020, SIT-CONTENT-021
  it('rejects history actions combined with situations, or not in the catalogue', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    expect(rejectionOf(roleWhere({ history: 'engineer', action: 'line-manager.habit.one-on-ones', situation: 'x', is: 0 }))).toMatch(/action/);
    expect(rejectionOf(roleWhere({ history: 'engineer', action: 'line-manager.habit.one-on-ones', choice: 'x', is: 0 }))).toMatch(/action/);
    expect(rejectionOf(roleWhere({ history: 'engineer', action: 'line-manager.habit.one-on-one', is: 0 }))).toMatch(/one-on-one/);
    valid(roleWhere({ history: 'engineer', action: 'line-manager.delegate', withinWeeks: 8, atLeast: 2 }));
  });

  // @spec SIT-CONTENT-028
  it('rejects a history note that is not a non-empty string', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    expect(rejectionOf(roleWhere({ history: 'engineer', note: 3, is: 0 }))).toMatch(/note/);
    expect(rejectionOf(roleWhere({ history: 'engineer', note: '', is: 0 }))).toMatch(/note/);
    valid(roleWhere({ history: 'engineer', action: 'line-manager.on-call', note: 'Handled a night page alone', withinWeeks: 8, atLeast: 3 }));
  });

  // @spec SIT-CONTENT-022
  it('reserves player, week, review and it as names roles cannot take', () => {
    for (const name of ['player', 'week', 'review', 'it']) {
      expect(rejectionOf(sit({ roles: [{ name, kind: 'person' }], text: 'x', choices: [{ id: 'c', label: 'c', outcomes: [{ id: 'o', effects: [], aftermath: '', debrief: '' }] }] }))).toMatch(name);
    }
    valid(sit({ when: { value: 'review.weeksAway', atMost: 2 } }));
  });

  // @spec SIT-CONTENT-023
  it('rejects conditions nested more than 32 levels deep, without throwing however deep', () => {
    const nested = (depth: number) => {
      let c: unknown = { value: 'player.stress', above: 1 };
      for (let i = 0; i < depth; i++) c = i % 2 ? { not: c } : { all: [c] };
      return c;
    };
    valid(sit({ when: nested(32) as never }));
    expect(rejectionOf(sit({ when: nested(33) as never }))).toMatch(/deep/);
    expect(() => loadContent([sit({ when: nested(50_000) as never })])).not.toThrow();
    expect(rejectionOf(sit({ when: nested(50_000) as never }))).toMatch(/deep/);
    const inCount = { count: { kind: 'person', where: nested(32) }, atLeast: 1 };
    expect(rejectionOf(sit({ when: inCount as never }))).toMatch(/deep/);
  });

  // @spec SIT-CONTENT-014
  it('rejects effects that rate the player', () => {
    const s = sit();
    s.choices[0]!.outcomes[0]!.effects = [{ type: 'rate', target: 'player', rating: 'meets' } as never];
    expect(rejectionOf(s)).toMatch(/player/);
  });
});

describe('place in the week and personality', () => {
  // @spec SIT-CONTENT-024
  it('rejects a day or time the format does not define', () => {
    for (const [field, value] of [['day', 'saturday'], ['day', 3], ['day', 'Monday'], ['time', 'evening'], ['time', '']] as const) {
      expect(rejectionOf(sit({ [field]: value }))).toMatch(field);
    }
    valid(sit({ day: 'monday', time: 'night' } as never), sit({ id: 'friday-only', day: 'friday' } as never), sit({ id: 'night-only', time: 'night' } as never));
  });

  // @spec SIT-COND-016
  it('accepts engineer, manager, executive and peer as a person’s role, and nothing else', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    for (const role of ['engineer', 'manager', 'executive', 'peer']) valid(roleWhere({ value: 'engineer.role', is: role }));
    expect(rejectionOf(roleWhere({ value: 'engineer.role', is: 'director' }))).toMatch(/director/);
  });

  // @spec SIT-COND-019
  it('accepts close, coaching and handsOff as a person’s oversight, and nothing else', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    for (const o of ['close', 'coaching', 'handsOff']) valid(roleWhere({ value: 'engineer.oversight', is: o }));
    valid(roleWhere({ value: 'engineer.oversight', in: ['close', 'coaching'] }));
    expect(rejectionOf(roleWhere({ value: 'engineer.oversight', is: 'sometimes' }))).toMatch(/sometimes/);
  });

  // @spec SIT-CONTENT-025
  it('rejects personalities that are not in the catalogue', () => {
    const roleWhere = (where: unknown) => sit({ roles: [{ name: 'engineer', kind: 'person', where } as never] });
    expect(rejectionOf(roleWhere({ value: 'engineer.personality', is: 'ambitous' }))).toMatch(/ambitous/);
    expect(rejectionOf(roleWhere({ value: 'engineer.personality', in: ['quiet', 'grumpy'] }))).toMatch(/grumpy/);
    expect(rejectionOf(roleWhere({ value: 'engineer.personality', above: 'quiet' }))).toMatch(/above/);
    for (const trait of PERSONALITIES) valid(roleWhere({ value: 'engineer.personality', is: trait }));
    valid(roleWhere({ value: 'engineer.personality', in: ['quiet', 'anxious'] }));
    valid(
      sit({
        roles: [
          { name: 'engineer', kind: 'person' },
          { name: 'peer', kind: 'person', where: { value: 'peer.personality', is: { value: 'engineer.personality' } } } as never,
        ],
      }),
    );
  });
});

describe('rating someone on an improvement plan', () => {
  // @spec LINE-EVAL-006
  it('labels the honest evaluation as letting them go, and only then, when it would be their third low rating', () => {
    const evaluation = realContent().find((x) => x.id === 'quarterly-evaluation')!;
    const { sim } = startRun(1);
    const who = Object.keys(sim.people).sort()[0]!;
    const offered = (state: typeof sim) =>
      evaluation.choices
        .filter((c) => !c.availableIf || evaluateCondition(c.availableIf, { sim: state, engine: createEngine(1), bindings: { engineer: who }, kinds: { engineer: 'person' } }))
        .map((c) => c.label.replace('{engineer}', 'X'));
    const weak = (plan: Rating[]) =>
      patch(sim, (s) => {
        Object.assign(s.people[who]!, { skill: 5, motivation: 10, stress: 95 });
        s.people[who]!.history.push(...plan.map((rating, i) => ({ week: i, cause: { kind: 'rule' as const, ruleId: 'x' }, rating })));
      });
    const onPlan = offered(weak(['partial', 'below']));
    expect(onPlan.some((l) => l.endsWith(', and let them go'))).toBe(true);
    expect(onPlan).not.toContain('Rate X on their project work');
    const notYet = offered(weak(['partial']));
    expect(notYet).toContain('Rate X on their project work');
    expect(notYet.some((l) => l.includes('let them go'))).toBe(false);
  });
});

describe('notes from ratings', () => {
  // @spec LINE-EVAL-007
  it('names the rating in every note a line manager situation records with a rating', () => {
    const words: Record<string, string> = { below: 'below expectations', partial: 'partially meets', meets: 'meets', exceeds: 'exceeds', outstanding: 'outstanding' };
    const rated = realContent()
      .filter((s) => s.levels.includes('line-manager'))
      .flatMap((s) => s.choices.flatMap((c) => c.outcomes.flatMap((o) => o.effects.map((e) => ({ where: `${s.id}/${c.id}/${o.id}`, e })))))
      .filter(({ e }) => e.type === 'rate' && e.historyNote !== undefined);
    expect(rated.length).toBeGreaterThan(0);
    for (const { where, e } of rated) {
      const r = e as { rating: string; historyNote: string };
      expect({ where, note: r.historyNote.includes(words[r.rating]!) }).toEqual({ where, note: true });
    }
  });
});

describe('calibration results', () => {
  // @spec LINE-EVAL-008
  it('rates whoever calibration leaves without the top rating at once, as its text says, and leaves the rest to the period’s end', () => {
    const content = realContent();
    /** For each outcome: the rating each role is given there, or none. */
    const expected: Record<string, Record<string, string>> = {
      'calibration/back-engineer/backed': { other: 'meets' },
      'calibration/back-other/backed': { engineer: 'meets' },
      'calibration/both/both-held': {},
      'calibration/both/both-lost': { engineer: 'meets', other: 'meets' },
      'calibration/both-again/both-held': {},
      'calibration/both-again/both-lost': { engineer: 'meets', other: 'meets' },
      'calibration-no-slot/accept/marked-down': { engineer: 'meets' },
      'calibration-no-slot/argue/exception': {},
      'calibration-no-slot/argue/no-exception': { engineer: 'meets' },
      'calibration-no-slot/argue-again/no-exception': { engineer: 'meets' },
      'calibration-no-slot/trade/traded': { other: 'partial' },
    };
    const found: Record<string, Record<string, string>> = {};
    for (const id of ['calibration', 'calibration-no-slot']) {
      const sit = content.find((x) => x.id === id)!;
      for (const c of sit.choices) {
        for (const o of c.outcomes) {
          found[`${id}/${c.id}/${o.id}`] = Object.fromEntries(o.effects.filter((e) => e.type === 'rate').map((e) => [(e as { target: string }).target, (e as { rating: string }).rating]));
        }
      }
    }
    expect(found).toEqual(expected);
    // Someone traded down to partially meets is never on an improvement plan, where it could end their job unannounced.
    const other = content.find((x) => x.id === 'calibration-no-slot')!.roles.find((r) => r.name === 'other')!;
    expect(JSON.stringify(other.where)).toContain('{"value":"other.plan","is":"none"}');
  });
});

describe('calibration cadence', () => {
  // @spec LINE-EVAL-011
  it('brings a first team calibration at most once in 26 weeks, a top slot and none in turn', () => {
    const content = realContent();
    let runs = 0;
    for (const strategy of [sound, contrarian, delegator]) {
      for (let seed = 1; seed <= 6; seed++) {
        const seen: { week: number; id: string }[] = [];
        const watch: Strategy = { ...strategy, choose: (view, m) => {
          if (m.situationId === 'calibration' || m.situationId === 'calibration-no-slot') seen.push({ week: view.week, id: m.situationId });
          return strategy.choose(view, m);
        } };
        playRun(watch, seed, content);
        if (seen.length > 1) runs++;
        for (let i = 1; i < seen.length; i++) {
          expect(seen[i]!.week - seen[i - 1]!.week, `${strategy.name} ${seed}: ${JSON.stringify(seen)}`).toBeGreaterThanOrEqual(26);
          if (seen[i - 1]!.id === 'calibration-no-slot') expect(seen[i]!.id).toBe('calibration');
        }
      }
    }
    expect(runs, 'runs with more than one calibration').toBeGreaterThan(0);
  }, 60_000);
});

describe('night work with a backup', () => {
  // @spec LINE-HABIT-019
  it('counts nights with a backup wherever a situation counts nights alone or with you, unless it is about who was on call with them', () => {
    const counting = realContent().filter((s) => s.levels.includes('line-manager') && !['pages-alone', 'pages-together'].includes(s.id) && /Handled a night page (alone|with you)/.test(JSON.stringify(s)));
    expect(counting.length).toBeGreaterThan(0);
    for (const s of counting) {
      const json = JSON.stringify(s);
      expect({ id: s.id, withBackup: json.includes('Handled a night page with a backup'), backedUp: json.includes('Backed up a night page') }).toEqual({ id: s.id, withBackup: true, backedUp: true });
    }
  });
});

describe('calibration odds', () => {
  // @spec LINE-EVAL-009
  it('names, in reputation band words, the standing at which arguing in calibration holds', () => {
    const words = ['poor', 'mixed', 'fair', 'good', 'excellent'];
    const edges = [20, 40, 60, 80];
    for (const id of ['calibration', 'calibration-no-slot']) {
      const sit = realContent().find((x) => x.id === id)!;
      // The reputation thresholds anywhere in an outcome's condition; the lowest is the bar with no argument behind it.
      const found = (c: unknown): number[] =>
        Array.isArray(c) ? c.flatMap(found) : c && typeof c === 'object' ? ((c as { value?: string }).value === 'player.reputation' ? [(c as { atLeast: number }).atLeast] : Object.values(c).flatMap(found)) : [];
      const thresholds = sit.choices.flatMap((c) => c.outcomes.flatMap((o) => found(o.when)));
      expect(thresholds.length, `${id} argues on reputation`).toBeGreaterThan(0);
      const at = Math.min(...thresholds);
      expect(edges, `${id}: ${at} is a band's lower edge`).toContain(at);
      const band = edges.filter((e) => at >= e).length;
      const named = words.slice(band).join(' or ');
      expect(sit.text, id).toContain(`${named} reputation`);
    }
  });
});

describe('the room remembers', () => {
  // @spec LINE-EVAL-010
  it('offers the argument again with a label that says the player argued last time, at a band more', () => {
    const content = realContent();
    const { sim } = startRun(1);
    const at = (reputation: number) => patch(sim, (s) => Object.assign(s, { week: 60 }, { player: { ...s.player, reputation } }));
    const argued = (situationId: string, choiceId: string, week: number) => ({ ...createEngine(1), debriefs: [{ week, situationId, bindings: {}, status: 'resolved' as const, choiceId }] });
    const ctx = (reputation: number, engine = createEngine(1)) => ({ sim: at(reputation), engine, bindings: {}, kinds: {} });
    const choice = (id: string, c: string) => content.find((x) => x.id === id)!.choices.find((x) => x.id === c)!;
    const offered = (id: string, c: string, engine = createEngine(1)) => evaluateCondition(choice(id, c).availableIf!, ctx(70, engine));
    const wins = (id: string, c: string, outcome: string, reputation: number) => {
      const o = choice(id, c).outcomes.find((x) => x.id === outcome)!;
      return evaluateCondition(o.when!, ctx(reputation));
    };
    // Who argued last time gets the "again" choice, whichever scene the argument was in; nobody else does.
    // A year's memory: the calibration with a top slot before last, 26 weeks ago, still counts.
    for (const last of [argued('calibration', 'both', 34), argued('calibration-no-slot', 'argue', 47), argued('calibration', 'both-again', 34), argued('calibration-no-slot', 'argue-again', 47)]) {
      expect(offered('calibration', 'both', last)).toBe(false);
      expect(offered('calibration', 'both-again', last)).toBe(true);
      expect(offered('calibration-no-slot', 'argue', last)).toBe(false);
      expect(offered('calibration-no-slot', 'argue-again', last)).toBe(true);
    }
    expect(offered('calibration', 'both')).toBe(true);
    expect(offered('calibration', 'both-again')).toBe(false);
    // Long enough ago, the room has moved on.
    expect(offered('calibration', 'both', argued('calibration', 'both', 10))).toBe(true);
    expect(offered('calibration', 'both-again', argued('calibration', 'both', 10))).toBe(false);
    // A band more: good holds the first time, excellent the second; an exception not at all the second time.
    expect(wins('calibration', 'both', 'both-held', 65)).toBe(true);
    expect(wins('calibration', 'both-again', 'both-held', 65)).toBe(false);
    expect(wins('calibration', 'both-again', 'both-held', 85)).toBe(true);
    expect(wins('calibration-no-slot', 'argue', 'exception', 85)).toBe(true);
    expect(choice('calibration-no-slot', 'argue-again').outcomes.map((o) => o.id)).toEqual(['no-exception']);
    for (const [id, c] of [['calibration', 'both-again'], ['calibration-no-slot', 'argue-again']] as const) expect(choice(id, c).label, c).toMatch(/you argued in calibration this year/);
    // arguing again costs twice the reputation of the usual argument, outcome for outcome
    const reputation = (id: string, c: string, outcome: string) =>
      choice(id, c).outcomes.find((o) => o.id === outcome)!.effects.filter((e) => e.type === 'value' && (e as { target: string }).target === 'player' && (e as { field: string }).field === 'reputation').reduce((n, e) => n + (e as { amount: number }).amount, 0);
    for (const outcome of ['both-held', 'both-lost']) expect(reputation('calibration', 'both-again', outcome), outcome).toBe(2 * reputation('calibration', 'both', outcome));
    expect(reputation('calibration-no-slot', 'argue-again', 'no-exception')).toBe(2 * reputation('calibration-no-slot', 'argue', 'no-exception'));
  });
});

describe('written situations', () => {
  const written = (id: string) => {
    const path = join(import.meta.dirname, `../../content/situations/${id}.md`);
    const result = compileSituations([{ path, text: readFileSync(path, 'utf8') }]);
    if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('\n'));
    return result.bundle[0]!;
  };

  // @spec SIT-COND-008
  it('offers a new starter’s onboarding once, whichever way it went', () => {
    const newStarter = written('new-starter');
    for (const choice of ['docs', 'buddy-up']) {
      let sim = patch(fresh(), (s) => {
        s.week = 10;
        s.people.e1!.joinedWeek = 9;
      });
      const { engine: after, presentation } = presentOne(engine(), sim, newStarter);
      expect(presentation.bindings.newcomer).toBe('e1');
      sim = expectResolved(resolve(after, sim, [newStarter], presentation, choice)).sim;
      sim = patch(sim, (s) => (s.week = 12));
      expect(select(after, sim, [newStarter]).presented, `after ${choice}`).toEqual([]);
    }
  });

  // @spec SIT-COND-008, SIT-COND-013, SIT-COND-017
  it('offers each follow-up only to someone whose history holds the earlier choice', () => {
    type Memory = { cause: Cause; note?: string; times?: number };
    const after = (situationId: string, choiceId: string): Memory => ({ cause: { kind: 'situation', situationId, choiceId } });
    const page = (note: string, times: number): Memory => ({ cause: { kind: 'action', actionId: 'line-manager.on-call' }, note, times });
    const followUps: [string, Memory][] = [
      ['curve-follow-up', { ...after('calibration', 'back-other'), note: 'Lost the top rating in calibration' }],
      ['promotion-recruiter', { ...after('promotion-case', 'hold-off'), note: 'Their promotion case was put off' }],
      ['leave-asked-again', { ...after('leave-in-crunch', 'wait-until-after'), note: 'You asked them to put off their leave' }],
      ['outage-hidden', after('incident-postmortem', 'blame')],
      ['customer-again', after('customer-escalation', 'join-call')],
      ['pages-together', page('Handled a night page with you', 2)],
      ['pages-alone', page('Handled a night page alone', 3)],
    ];
    for (const [id, memory] of followUps) {
      const situation = written(id);
      const sim = patch(fresh(), (s) => (s.week = 20));
      expect(select(engine(), sim, [situation]).presented, `${id} with no history`).toEqual([]);
      const remembered = patch(sim, (s) => {
        for (let i = 0; i < (memory.times ?? 1); i++) s.people.e1!.history.push({ week: 18, cause: memory.cause, ...(memory.note && { note: memory.note }) });
      });
      expect(select(engine(), remembered, [situation]).presented[0]?.bindings.engineer, id).toBe('e1');
      if (memory.times && memory.times > 1) {
        const once = patch(sim, (s) => s.people.e1!.history.push({ week: 18, cause: memory.cause, note: memory.note! }));
        expect(select(engine(), once, [situation]).presented, `${id} after only one`).toEqual([]);
      }
    }
  });

  // @spec SIT-COND-008, SIT-COND-017
  it('offers to write an improvement plan around the load the player put on someone, only when they carried it', () => {
    const plan = written('improvement-plan');
    const rule = { kind: 'rule' as const, ruleId: 'test' };
    const on = (notes: string[]) =>
      patch(fresh(), (s) => {
        s.week = 30;
        for (const week of [13, 26]) s.people.e1!.history.push({ week, cause: rule, rating: 'partial' });
        for (const note of notes) s.people.e1!.history.push({ week: 25, cause: rule, note });
      });
    const offered = (sim: ReturnType<typeof fresh>) => select(engine(), sim, [plan]).presented.find((p) => p.bindings.engineer === 'e1')?.choices.map((c) => c.id);
    expect(offered(on(['Handled a night page alone', 'Handled a night page alone']))).toContain('own-the-load');
    expect(offered(on(['Took on new work while stretched']))).toContain('own-the-load');
    const unloaded = offered(on([]));
    expect(unloaded).toBeDefined();
    expect(unloaded).not.toContain('own-the-load');
  });

  // @spec SIT-COND-008, SIT-COND-013, SIT-COND-017
  it('holds a morning-after only after someone on the team handled a night page that week', () => {
    const postmortem = written('incident-postmortem');
    const rule = { kind: 'rule' as const, ruleId: 'test' };
    const after = (week: number, note?: string) =>
      patch(fresh(), (s) => {
        s.week = 20;
        s.projects.p1!.risk = 60;
        if (note) s.people.e1!.history.push({ week, cause: rule, note });
      });
    const shown = (sim: ReturnType<typeof fresh>) => select(engine(), sim, [postmortem]).presented[0]?.bindings.engineer;
    expect(shown(after(19, 'Handled a night page alone'))).toBe('e1');
    expect(shown(after(19, 'Handled a night page with you'))).toBe('e1');
    expect(shown(after(10, 'Handled a night page alone')), 'an old page').toBeUndefined();
    expect(shown(after(19)), 'no page').toBeUndefined();
  });

  // @spec SIT-COND-008, SIT-COND-017
  it('brings back a promised clean-up 10 to 26 weeks on, unless one was led since', () => {
    const promise = written('clean-up-promise');
    const memory = (week: number, note: string) => ({ week, cause: { kind: 'situation' as const, situationId: 'tech-debt-ask', choiceId: 'later' }, note });
    const at = (week: number, notes: { week: number; note: string }[]) =>
      patch(fresh(), (s) => {
        s.week = week;
        s.projects.p1!.techDebt = 50;
        for (const n of notes) s.people.e1!.history.push(memory(n.week, n.note));
      });
    const promised = { week: 5, note: 'Was promised a clean-up after the deadline' };
    const shown = (sim: ReturnType<typeof fresh>) => select(engine(), sim, [promise]).presented[0]?.bindings.engineer;
    expect(shown(at(20, [promised]))).toBe('e1');
    expect(shown(at(12, [promised])), 'too soon').toBeUndefined();
    expect(shown(at(35, [promised])), 'forgotten').toBeUndefined();
    expect(shown(at(20, [promised, { week: 15, note: 'Led a clean-up of the code' }])), 'kept').toBeUndefined();
    expect(shown(at(20, [])), 'never promised').toBeUndefined();
  });

  // @spec SIT-COND-008, SIT-SEL-002
  it('offers the over-limit expense once, and a precedent only after it was approved quietly', () => {
    const expense = written('expense-outside-policy');
    const precedent = written('expense-precedent');
    expect(expense.choices.map((c) => c.id)).toContain('exception');
    for (const choice of ['approve-quietly', 'exception', 'explain', 'reject']) {
      let sim = patch(fresh(), (s) => (s.week = 10));
      const { engine: after, presentation } = presentOne(engine(), sim, expense);
      sim = expectResolved(resolve(after, sim, [expense, precedent], presentation, choice)).sim;
      sim = patch(sim, (s) => (s.week = 30));
      const next = select(after, sim, [expense, precedent]).presented;
      expect(next.some((p) => p.situationId === 'expense-outside-policy'), `the expense again after ${choice}`).toBe(false);
      const followUp = next.find((p) => p.situationId === 'expense-precedent');
      if (choice === 'approve-quietly') expect(followUp?.bindings.precedent).toBe(presentation.bindings.engineer);
      else expect(followUp, `a precedent after ${choice}`).toBeUndefined();
    }
  });
});

describe('a process the player fixed', () => {
  // @spec LINE-MOMENT-014
  it('stops presenting Out of the loop once the team moved its decisions into writing, and not after a private check-in', () => {
    const sit = realContent().find((x) => x.id === 'remote-out-of-loop')!;
    const sim = patch(fresh(), (x) => (x.week = 40));
    const after = (choiceId: string) =>
      evaluateCondition(sit.when!, { sim, bindings: {}, engine: { ...engine(), debriefs: [{ week: 3, situationId: 'remote-out-of-loop', bindings: {}, status: 'resolved' as const, choiceId }] } });
    expect(evaluateCondition(sit.when!, { sim, bindings: {}, engine: engine() })).toBe(true);
    expect(after('private')).toBe(true);
    expect(after('speak-up')).toBe(true);
    expect(after('write-first')).toBe(false);
  });

  it('counts writing up what two people did as recognition for both of them', () => {
    const sit = realContent().find((x) => x.id === 'calm-credit')!;
    const effects = sit.choices.find((c) => c.id === 'specific')!.outcomes[0]!.effects;
    for (const target of ['engineer', 'other']) expect(effects.find((e) => e.type === 'value' && e.target === target && e.field === 'motivation'), target).toMatchObject({ wantTags: { serves: ['recognition'] }, historyNote: 'Had their part in a launch written up by name' });
  });
});

describe('scenes that come once', () => {
  // @spec LINE-MOMENT-019
  it('lets two weeks off mid-crunch come once a run', () => {
    expect(realContent().find((s) => s.id === 'leave-in-crunch')!.once).toBe(true);
  });
});
