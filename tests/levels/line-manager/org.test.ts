import { describe, expect, it } from 'vitest';
import { LEVEL, LINE_TUNING, NAMES, afterAdvance, beginWeek, scorecard, view, type LineState } from '../../../src/levels/line-manager';
import { generateProject } from '../../../src/levels/line-manager/core';
import { DELEGATE } from '../../../src/levels/line-manager/tuning';
import { tallyProgress } from '../../../src/levels/line-manager/work';
import { PERSONALITIES } from '../../../src/personalities';
import { behindScheduleProjects, outputFactor, overdueProjects, teamSummary, TUNING as SIM, type ChangeLogEntry } from '../../../src/sim';
import { PLAYER_ACTION_IDS } from '../../../src/actions';
import { choose, end, engineers, habit, nextWeek, projects, run, seeds, teamOf } from './fixtures';


describe('starting organization', () => {
  // @spec LINE-ORG-001, LINE-ORG-004
  it('generates one player-led team of five engineers and two projects, one at risk', () => {
    for (const seed of seeds(10)) {
      const { sim } = run(seed);
      const teams = Object.values(sim.teams);
      expect(teams).toHaveLength(1);
      expect(teams[0]!.leader).toEqual({ kind: 'player' });
      expect(teams[0]!.form).toBe('detailed');
      const people = engineers(sim).map((id) => sim.people[id]!);
      expect(people).toHaveLength(5);
      expect(people.every((p) => p.role === 'engineer')).toBe(true);
      for (const field of ['skill', 'motivation', 'stress'] as const) expect(new Set(people.map((p) => p[field])).size).toBeGreaterThan(1);
      expect(new Set(people.map((p) => p.want)).size).toBeGreaterThan(1);
      expect(new Set(people.map((p) => p.personality)).size).toBeGreaterThanOrEqual(3);
      for (const p of people) expect(PERSONALITIES).toContain(p.personality);
      const team = projects(sim).map((id) => sim.projects[id]!);
      expect(team).toHaveLength(2);
      expect(new Set(team.map((p) => p.risk)).size).toBe(2);
      expect(Math.max(...team.map((p) => p.risk))).toBeGreaterThanOrEqual(LINE_TUNING.atRiskProjectRisk);
      expect(Math.min(...team.map((p) => p.risk))).toBeLessThan(LINE_TUNING.atRiskProjectRisk);
      expect([...overdueProjects(sim), ...behindScheduleProjects(sim)]).toEqual([]);
    }
  });

  // @spec LINE-ORG-002
  it('names people and projects from the fictional list, with no two people alike', () => {
    for (const seed of seeds(10)) {
      const { sim } = run(seed);
      const names = Object.values(sim.people).map((p) => p.name);
      for (const name of names) expect(NAMES.people).toContain(name);
      for (const p of Object.values(sim.projects)) expect(NAMES.projects).toContain(p.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  // @spec LINE-ORG-002
  it('numbers a repeated name from 2 once every listed name is taken', () => {
    const { level } = run(1);
    const l = structuredClone(level);
    const taken: string[] = [...NAMES.projects];
    for (let i = 0; i < NAMES.projects.length; i++) taken.push(generateProject(l, taken, 't1', 0, 10).name);
    // the first repeat of each name is its second, never a running count
    expect(taken.slice(NAMES.projects.length).sort()).toEqual(NAMES.projects.map((n) => `${n} 2`).sort());
    expect(generateProject(l, taken, 't1', 0, 10).name).toMatch(/ 3$/);
    expect(new Set(taken).size).toBe(taken.length);
  });

  // @spec LINE-ORG-006
  it('starts every project with a scope of 80 to 140 and a deadline 14 to 22 weeks out, both bounds reached', () => {
    const l = structuredClone(run(1).level);
    const scopes = new Set<number>();
    const weeks = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const p = generateProject(l, [], 't1', 30, 10);
      scopes.add(p.scope);
      weeks.add(p.deadlineWeek - 30);
    }
    expect([Math.min(...scopes), Math.max(...scopes)]).toEqual([80, 140]);
    expect([Math.min(...weeks), Math.max(...weeks)]).toEqual([14, 22]);
    for (const seed of [1, 2, 3]) for (const p of Object.values(run(seed).sim.projects)) expect(p.deadlineWeek - p.startWeek).toBeGreaterThanOrEqual(14);
  });

  // @spec LINE-ORG-007
  it('sizes a later project’s deadline to the team’s pace that week, plus two to six weeks’ slack', () => {
    const { level, sim } = run(1);
    const l = structuredClone(level);
    const t = teamSummary(sim, l.teamId);
    const slack = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const debt = i % 2 ? undefined : 60;
      const p = generateProject(l, [], l.teamId, 30, 10, { sim, ...(debt !== undefined && { techDebt: debt }) });
      if (debt !== undefined) expect(p.techDebt).toBe(60);
      const pace = t.headcount * SIM.workPerPersonPerWeek * outputFactor(t.skill, t.motivation, t.stress) * (1 - p.techDebt / 200);
      const weeks = p.deadlineWeek - 30;
      expect(weeks).toBeGreaterThanOrEqual(LINE_TUNING.pacedDeadline.weeks[0]);
      expect(weeks).toBeLessThanOrEqual(LINE_TUNING.pacedDeadline.weeks[1]);
      slack.add(weeks - Math.ceil(p.scope / pace));
    }
    expect([Math.min(...slack), Math.max(...slack)]).toEqual([2, 6]);
    // A team twice as large covers the same scope in about half the weeks.
    const bigger = structuredClone(sim);
    for (const id of engineers(sim)) bigger.people[`${id}b`] = { ...structuredClone(sim.people[id]!), id: `${id}b` };
    const small = generateProject(structuredClone(l), [], l.teamId, 30, 10, { sim });
    const big = generateProject(structuredClone(l), [], l.teamId, 30, 10, { sim: bigger });
    expect(big.scope).toBe(small.scope);
    expect(big.deadlineWeek).toBeLessThan(small.deadlineWeek);
  });

  // @spec LINE-ORG-003
  it('generates identical states from the same seed', () => {
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });
});

describe('level parameters', () => {
  // @spec LINE-WEEK-001
  it('declares its id, time step, situation limit and review cadence', () => {
    expect(LEVEL).toMatchObject({ id: 'line-manager', weeksPerStep: 1, reviewEveryWeeks: 13 });
    expect(LEVEL.situationLimit).toBeGreaterThan(0);
  });
});

describe('causes', () => {
  // @spec LINE-STATE-004
  it('uses only action ids from the player action catalogue', () => {
    const used = new Set<string>();
    for (const seed of seeds(6)) {
      let { level, sim } = run(seed);
      level = habit(habit(level, sim, 'approvals', engineers(sim)[0]!), sim, 'growth', engineers(sim)[1]!);
      for (let week = 0; week < 8; week++) {
        level = beginWeek({ ...level, vacancies: week === 0 ? [{ id: 'v-test', interviews: 0 }] : level.vacancies }, sim);
        level = { ...level, habits: { ...level.habits, nightPages: week % 3 === 0 ? 'me' : 'rotation' } };
        for (const m of level.moments.filter((x) => x.status === 'open')) {
          const r = choose(level, sim, m.id, m.choices[(seed + week) % m.choices.length]!.id);
          r.log.forEach((x) => x.cause.kind === 'action' && used.add(x.cause.actionId));
          ({ level, sim } = r);
        }
        const ended = end(level, sim);
        ended.log.forEach((x) => x.cause.kind === 'action' && used.add(x.cause.actionId));
        ({ level, sim } = nextWeek(level, sim));
      }
    }
    expect(used.size).toBeGreaterThan(5);
    for (const id of used) expect(PLAYER_ACTION_IDS).toContain(id);
  });
});

describe('purity and determinism', () => {
  // @spec LINE-STATE-001
  it('keeps a state that survives JSON unchanged', () => {
    let { level, sim } = run(3);
    level = beginWeek(level, sim);
    const open = level.moments.find((m) => m.status === 'open');
    if (open) ({ level, sim } = choose(level, sim, open.id, open.choices[0]!.id));
    ({ level, sim } = nextWeek(level, sim));
    expect(JSON.parse(JSON.stringify(level))).toEqual(level);
  });

  // @spec LINE-STATE-002
  it('leaves its inputs unchanged', () => {
    const { level, sim } = run(3);
    const before = structuredClone({ level, sim });
    const arrived = beginWeek(level, sim);
    view(arrived, sim);
    scorecard(arrived, sim);
    end(arrived, sim);
    nextWeek(arrived, sim);
    const open = arrived.moments.find((m) => m.status === 'open');
    if (open) choose(arrived, sim, open.id, open.choices[0]!.id);
    expect({ level, sim }).toEqual(before);
    expect(arrived).not.toBe(level);
  });

  // @spec LINE-STATE-003
  it('produces identical results from the same seed and inputs', () => {
    const play = () => {
      let { level, sim } = run(5);
      const trace: unknown[] = [];
      for (let week = 0; week < 6; week++) {
        level = beginWeek(level, sim);
        for (const m of level.moments.filter((x) => x.status === 'open')) ({ level, sim } = choose(level, sim, m.id, m.choices[0]!.id));
        const next = nextWeek(level, sim);
        trace.push(next.recap);
        ({ level, sim } = next);
      }
      return { level, sim, trace, team: teamOf(sim) };
    };
    expect(play()).toEqual(play());
  });

  // @spec LINE-ORG-005
  it('names no project or programme after a team, group or division', () => {
    for (const project of [...NAMES.projects, ...NAMES.programmes]) for (const unit of [...NAMES.teams, ...NAMES.units]) expect(project.toLowerCase(), project).not.toContain(unit.toLowerCase());
  });

  // @spec LINE-GOAL-005
  it('tells the stress goal in the band words the team panel uses', async () => {
    const { BAND_WORDS } = await import('../../../src/ui/bands');
    const { STRESS_WORDS } = await import('../../../src/levels/line-manager/goals');
    expect([...STRESS_WORDS]).toEqual([...BAND_WORDS.stress]);
    const { level, sim } = run(3);
    const goal = { id: 'g-stress', kind: 'lowerStress' as const, periodStart: 0, target: LINE_TUNING.goals.teamStress };
    const at = (stress: number) => {
      const s = structuredClone(sim);
      for (const p of Object.values(s.people)) if (p.teamId === level.teamId && p.role === 'engineer') p.stress = stress;
      return view({ ...level, goals: [goal] }, s).goals[0]!;
    };
    expect(at(65)).toMatchObject({ text: 'Bring the team’s stress down', progress: 'Not yet: the team is strained, and this needs it steady' });
    expect(at(LINE_TUNING.goals.teamStress).progress).toBe('Not yet: the team is busy, and this needs it steady');
    expect(at(30).progress).toBe('Done: the team is steady');
    // once something has raised it, what most of it came from
    const s = structuredClone(sim);
    for (const p of Object.values(s.people)) if (p.teamId === level.teamId && p.role === 'engineer') p.stress = 65;
    expect(view({ ...level, goals: [goal], periodStress: { nightPages: 4, work: 9 } }, s).goals[0]!.progress).toBe('Not yet: the team is strained, and this needs it steady. Most of it this quarter: work you gave them');
    // on the review's own line, at or below it counts
    const line = LINE_TUNING.review.stress.target + LINE_TUNING.review.stress.tolerance;
    const onLine = (stress: number) => {
      const s2 = structuredClone(sim);
      for (const p of Object.values(s2.people)) if (p.teamId === level.teamId && p.role === 'engineer') p.stress = stress;
      return view({ ...level, goals: [{ ...goal, target: line }] }, s2).goals[0]!;
    };
    expect(onLine(line + 1)).toMatchObject({ progress: 'Not yet: the team is busy, and this needs it steady, or the calm end of busy' });
    expect(onLine(line)).toMatchObject({ progress: 'Done: the team is busy' });
    // on a band's edge, below it, in the band beneath
    const strained = (stress: number) => {
      const s2 = structuredClone(sim);
      for (const p of Object.values(s2.people)) if (p.teamId === level.teamId && p.role === 'engineer') p.stress = stress;
      return view({ ...level, goals: [{ ...goal, target: 60 }] }, s2).goals[0]!;
    };
    expect(strained(62)).toMatchObject({ progress: 'Not yet: the team is strained, and this needs it busy' });
    expect(strained(58)).toMatchObject({ progress: 'Done: the team is busy' });
  });

  // @spec LINE-GOAL-006
  it('sets the stress goal on the review’s line, or a band lower for a strained team', () => {
    const { level, sim } = run(3);
    const set = (stress: number) => {
      const s2 = structuredClone(sim);
      for (const p of Object.values(s2.people)) if (p.teamId === level.teamId && p.role === 'engineer') p.stress = stress;
      for (let seed = 0; seed < 40; seed++) {
        const goals = beginWeek({ ...level, goals: [], goalsPeriod: -1, rngState: seed + 1 }, s2).goals;
        const g = goals.find((x) => x.kind === 'lowerStress');
        if (g) return g;
      }
      throw new Error('no stress goal set');
    };
    const line = LINE_TUNING.review.stress.target + LINE_TUNING.review.stress.tolerance;
    expect(set(50)).toMatchObject({ target: line, startValue: 50 });
    expect(set(65)).toMatchObject({ target: 60, startValue: 65 });
    expect(set(85)).toMatchObject({ target: 80, startValue: 85 });
  });

  // @spec LINE-STRESS-001, LINE-STRESS-002
  it('counts what raised the team’s stress over a review period, afresh in each, and reports the largest', () => {
    const { level, sim } = run(3);
    const ids = Object.values(sim.people).filter((p) => p.teamId === level.teamId && p.role === 'engineer').map((p) => p.id);
    const entry = (id: string, ruleId: string, before: number, after: number): ChangeLogEntry => ({ cause: { kind: 'rule', ruleId }, target: { kind: 'person', id }, field: 'stress', before, after });
    const log = [entry(ids[0]!, 'rule.setbacks', 20, 26), entry(ids[1]!, 'rule.stress', 20, 23), entry(ids[2]!, 'rule.stress', 20, 19), entry('someone-else', 'rule.setbacks', 0, 50)];
    const counted = afterAdvance({ ...level, periodStress: { work: 2 } }, { ...sim, week: sim.week + 1 }, log).level;
    expect(counted.periodStress).toEqual({ work: 2, setbacks: 6, trouble: 3 });
    expect(view(counted, sim).stressSources).toEqual(['setbacks', 'trouble']);
    const sources = (periodStress: LineState['periodStress']) => view({ ...level, periodStress }, sim).stressSources;
    expect([sources({}), sources(undefined), sources({ work: 9, nightPages: 1 }), sources({ work: 4, nightPages: 4 })]).toEqual([[], [], ['work'], ['nightPages', 'work']]);
    // what the level's own work does is counted as it happens, and not within a period's reset
    const given = { ...structuredClone(level), periodStress: {} } as LineState;
    tallyProgress(given, [{ cause: { kind: 'action', actionId: DELEGATE }, target: { kind: 'person', id: ids[0]! }, field: 'stress', before: 10, after: 16 }]);
    expect(given.periodStress).toEqual({ work: 6 });
    // the same at a week's end is work the team took on by itself
    const took = { ...structuredClone(level), periodStress: {} } as LineState;
    tallyProgress(took, [{ cause: { kind: 'action', actionId: DELEGATE }, target: { kind: 'person', id: ids[0]! }, field: 'stress', before: 10, after: 16 }], true);
    expect([took.periodStress, took.weekStart.stress[ids[0]!]]).toEqual([{ routine: 6 }, { routine: 6 }]);
    // @spec LINE-RECAP-002
    // a situation's choice is named in the week's recap, though not counted among the period's sources
    const chose = { ...structuredClone(level), periodStress: {} } as LineState;
    tallyProgress(chose, [{ cause: { kind: 'situation', situationId: 's', choiceId: 'c' }, target: { kind: 'person', id: ids[1]! }, field: 'stress', before: 10, after: 14 }]);
    expect([chose.periodStress, chose.weekStart.stress[ids[1]!]]).toEqual([{}, { answered: 4 }]);
    expect(beginWeek({ ...given, goalsPeriod: 0 }, { ...sim, week: 5 }).periodStress).toEqual({ work: 6 });
    // and a new period starts from nothing
    const next = beginWeek({ ...level, periodStress: { work: 9 } }, { ...sim, week: LINE_TUNING.reviewEveryWeeks });
    expect(next.periodStress).toEqual({});
  });
});
