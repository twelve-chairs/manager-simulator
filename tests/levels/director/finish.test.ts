import { describe, expect, it } from 'vitest';
import { band } from '../../../src/levels/line-manager';
import {
  DIRECTOR_TUNING as T,
  afterAdvanceDirector,
  assessDirector,
  beginQuarter,
  chooseDirector,
  directorLevel,
  directorScorecard,
  directorView,
  goalStatus,
  headsLostLastQuarter,
  leaderOf,
  quitLastQuarter,
  reviewDue,
  reviewChoices,
  type DirectorRecap,
} from '../../../src/levels/director';
import { advance, applyEffects, type SimState } from '../../../src/sim';
import { knownRatings } from '../../../src/levels/org';
import { director, promotedSenior } from './fixtures';

const RULE = { kind: 'rule', ruleId: 'test' } as const;
const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};

/** Plays quarters through the level's contract: each moment's first choice, then the quarter's end and the advance. */
function play(seed: number, quarters: number, pick: (kind: string, choices: string[]) => string | null = (_, c) => c[0] ?? null) {
  let { level, sim } = director(seed);
  const recaps: DirectorRecap[] = [];
  for (let q = 0; q < quarters; q++) {
    level = directorLevel.beginWeek(level, sim);
    for (const ref of directorLevel.moments(level, sim)) {
      if (!ref.open) continue;
      const m = level.moments.find((x) => x.id === ref.id)!;
      const choice = pick(m.kind, (m.kind === 'review' ? reviewChoices(level, sim) : m.choices).map((c) => c.id));
      if (!choice) continue;
      const r = ok(directorLevel.choose(level, sim, m.id, choice));
      level = r.level;
      sim = r.sim;
    }
    const end = ok(directorLevel.endWeek(level, sim));
    level = end.level;
    recaps.push(end.recap as DirectorRecap);
    const advanced = advance(end.sim, directorLevel.params.weeksPerStep);
    sim = advanced.state;
    const after = directorLevel.afterAdvance(level, sim, advanced.log);
    level = after.level;
    if (after.burnedOut) break;
    if (reviewDue(level, sim)) expect(directorLevel.assess(level, sim).measures.length).toBeGreaterThan(0);
  }
  return { level, sim, recaps };
}

describe('goals', () => {
  // @spec DIR-GOAL-001
  it('sets two or three goals at the start of each review period from the organization’s state', () => {
    const { level } = director(3);
    expect(level.goals.length).toBeGreaterThanOrEqual(2);
    expect(level.goals.length).toBeLessThanOrEqual(3);
    for (const g of level.goals) expect(['landBet', 'zeroRegretted', 'unstrainGroup', 'peerTrust']).toContain(g.kind);
    // the second period begins with the third quarter
    const later = play(3, 3).level;
    expect(later.goals[0]!.id).not.toBe(level.goals[0]!.id);
  });

  // @spec DIR-GOAL-002, DIR-GOAL-003
  it('shows each goal with its progress, and adds each as an achieved-or-missed measure at the review', () => {
    const { level, sim } = director(3);
    const v = directorView(level, sim);
    expect(v.goals.map((g) => g.id)).toEqual(level.goals.map((g) => g.id));
    for (const g of v.goals) expect(g.progress).toBeTruthy();
    for (const g of v.goals.filter((x) => x.text.includes("would want to keep"))) expect(g.progress).toMatch(/this period$/);
    const goals = assessDirector(level, { ...sim, week: sim.week + 26 }).measures.filter((m) => m.id.startsWith('goal:'));
    expect(goals).toHaveLength(level.goals.length);
    for (const m of goals) expect([0, 1]).toContain(m.value);
  });

  // @spec DIR-GOAL-002
  it('says a bet done before its quarter ends lands then, not that it has not landed', () => {
    const { level, sim } = director(3);
    const p = Object.values(sim.projects).find((x) => x.status === 'active' && level.groupIds.includes(x.teamId))!;
    const goal = { id: 'b', kind: 'landBet' as const, week: sim.week, projectId: p.id };
    const at = (status: 'active' | 'completed' | 'cancelled') => ({ ...sim, projects: { ...sim.projects, [p.id]: { ...p, status } } });
    expect(goalStatus(goal, level, at('active')).progress).toBe(`${Math.floor((100 * p.progress) / p.scope)}% done`);
    expect(goalStatus(goal, level, at('completed'))).toMatchObject({ progress: 'Done: it lands when the quarter ends', achieved: false });
    expect(goalStatus({ ...goal }, { ...level, betResults: [{ projectId: p.id, landed: true, week: sim.week }] }, at('completed'))).toMatchObject({ progress: 'Landed', achieved: true });
    expect(goalStatus(goal, { ...level, betResults: [{ projectId: p.id, landed: false, week: sim.week }] }, at('completed')).progress).toBe('Not landed');
    expect(goalStatus(goal, level, at('cancelled')).progress).toBe('Not landed');
  });

  // @spec DIR-GOAL-001
  it('keeps a peer’s trust goal by their trust band', () => {
    const { level, sim } = director(3);
    const goal = { id: 'x', kind: 'peerTrust' as const, week: sim.week, personId: level.peerIds[0]! };
    const warm = applyEffects(sim, [{ type: 'value', target: { kind: 'person', id: level.peerIds[0]! }, field: 'trust', amount: 100, cause: RULE }]);
    if (!warm.ok) throw new Error(warm.error.message);
    expect(goalStatus(goal, level, warm.state).achieved).toBe(true);
    expect(goalStatus(goal, level, { ...sim, people: { ...sim.people, [level.peerIds[0]!]: { ...sim.people[level.peerIds[0]!]!, trust: 10 } } }).achieved).toBe(false);
  });

  // @spec DIR-GOAL-005
  it('asks to keep a trusting peer on side, and to win a band more from a peer who isn’t trusting yet', () => {
    const { level, sim } = director(3);
    const id = level.peerIds[0]!;
    const at = (trust: number) => ({ ...sim, people: { ...sim.people, [id]: { ...sim.people[id]!, trust } } });
    const keep = { id: 'k', kind: 'peerTrust' as const, week: sim.week, personId: id, startBand: 3 };
    expect(goalStatus(keep, level, at(65))).toMatchObject({ text: `Keep ${sim.people[id]!.name} on side`, achieved: true });
    expect(goalStatus(keep, level, at(55)).achieved).toBe(false);
    const win = { ...keep, startBand: 1 };
    expect(goalStatus(win, level, at(30))).toMatchObject({ text: `Win more of ${sim.people[id]!.name}'s trust`, progress: 'No warmer yet', achieved: false });
    expect(goalStatus(win, level, at(45))).toMatchObject({ progress: 'Trusts you more', achieved: true });
    expect(goalStatus(win, level, at(10)).progress).toBe('Trusts you less');
    // set from the peer's band as the period begins
    const begun = level.goals.find((g) => g.kind === 'peerTrust');
    if (begun) expect(begun.startBand).toBe(Math.min(4, Math.floor(sim.people[begun.personId!]!.trust / 20)));
  });
});

describe('the recap', () => {
  // @spec DIR-RECAP-001
  it('tells what changed and the routine at each quarter’s end', () => {
    const { recaps } = play(4, 4);
    expect(recaps).toHaveLength(4);
    for (const r of recaps) {
      expect(r.routine.habits.length).toBeGreaterThan(0);
      expect(Array.isArray(r.changes.seniorManagers)).toBe(true);
      expect(Array.isArray(r.changes.bets)).toBe(true);
      expect(Array.isArray(r.changes.upward)).toBe(true);
    }
    // the survey reports in the quarter it is taken: the second, before the first review
    expect(recaps[1]!.changes.survey).not.toBeNull();
    expect(recaps[0]!.changes.survey).toBeNull();
  });
});

describe('senior managers who quit', () => {
  // @spec DIR-RECAP-003
  it('reports each senior manager who quit in the quarter just played, with what led to it and the last thing between you', () => {
    const { level, sim } = director(3);
    const lead = leaderOf(sim, level.groupIds[0]!)!;
    const end = sim.week + T.weeksPerQuarter;
    const after = { ...structuredClone(sim), week: end };
    Object.assign(after.people[lead]!, { status: 'departed', departure: { week: sim.week, reason: 'quit' }, lowMotivationWeeks: 6, highStressWeeks: 0, trust: 70 });
    after.people[lead]!.history.push({ week: sim.week - 2, cause: { kind: 'rule', ruleId: 'x' }, note: 'Missed engineering' });
    expect(quitLastQuarter(level, after)).toEqual([{ personId: lead, name: sim.people[lead]!.name, lowMotivationWeeks: 6, highStressWeeks: 0, lowTrust: false, lastMemory: 'Missed engineering' }]);
    expect(quitLastQuarter(level, { ...after, week: end + T.weeksPerQuarter })).toEqual([]);
  });

  // @spec DIR-RECAP-004
  it('reports each group that lost heads in the quarter just played, and how many were rated meets or better', () => {
    const { level: l0, sim } = director(3);
    const level = structuredClone(l0);
    level.knownRatings = knownRatings(level.groupIds, sim);
    const [g1, g2] = level.groupIds as [string, string];
    const after = structuredClone(sim);
    after.week += T.weeksPerQuarter;
    const a = after.teams[g1]!.aggregate!;
    const keep = a.ratings.meets > 0 ? 'meets' : a.ratings.exceeds > 0 ? 'exceeds' : 'outstanding';
    const other = a.ratings.unrated > 0 ? 'unrated' : a.ratings.partial > 0 ? 'partial' : 'below';
    a.headcount = a.headcount - 2;
    a.ratings[keep] = a.ratings[keep] - 1;
    a.ratings[other] = a.ratings[other] - 1;
    a.motivation = 30;
    a.stress = 20;
    const advanced = afterAdvanceDirector(level, after).level;
    // @spec DIR-RECAP-016
    // The recap's goals count the same people, though they left as the simulation advanced.
    const counting = { ...level, goals: [{ id: 'kept', kind: 'zeroRegretted' as const, week: level.startWeek }] };
    expect(afterAdvanceDirector(counting, after).level.goalsTold).toEqual([{ text: expect.stringContaining('people you would want to keep'), progress: "1 person you'd have kept left this period" }]);
    expect(headsLostLastQuarter(advanced, after)).toEqual([{ groupId: g1, name: sim.teams[g1]!.name, count: 2, regretted: 1, cause: 'motivation' }]);
    expect(headsLostLastQuarter(advanced, after).some((x) => x.groupId === g2)).toBe(false);
    expect(headsLostLastQuarter(advanced, { ...after, week: after.week + T.weeksPerQuarter })).toEqual([]);
  });
});

describe('the scorecard', () => {
  // @spec DIR-END-003
  it('reports strategic outcomes, retention and health and the executive’s confidence, each against a target', () => {
    const { level, sim } = play(5, 2);
    const card = directorScorecard(level, sim);
    expect(card).toMatchObject({ strategic: { projectsOnTime: expect.any(Number) }, retention: { regretted: expect.any(Number) }, health: { motivation: expect.any(Number), stress: expect.any(Number) }, confidence: sim.people[level.executiveId]!.trust });
    const ids = assessDirector(level, sim).measures.map((m) => m.id);
    for (const id of ['projectsOnTime', 'regrettedAttrition', 'motivation', 'stress', 'executiveConfidence']) expect(ids).toContain(id);
    // the senior managers' calibration is theirs, and not scored
    expect(ids).not.toContain('calibrationQuality');
    for (const m of assessDirector(level, sim).measures) expect(m.tolerance).toBeGreaterThanOrEqual(0);
  });

  // @spec DIR-END-003
  it('counts bets landed against the bets whose results came in, and nothing for bets still running', () => {
    const fund = (kind: string, choices: string[]) => (kind === 'bets' ? null : choices[0] ?? null);
    const none = play(5, 2, fund);
    expect(directorScorecard(none.level, none.sim).strategic.betsLanded).toBeNull();
    // funded this period, but no result yet: no score, not a miss
    const { level, sim } = play(5, 2);
    const w = sim.week - 1;
    const running = { ...level, funded: [{ week: w, projectId: 'pa' }, { week: w, projectId: 'pb' }], betResults: [] };
    expect(directorScorecard(running, sim).strategic.betsLanded).toBeNull();
    expect(assessDirector(running, sim).measures.map((m) => m.id)).not.toContain('betsLanded');
    // one landed and one failed of those whose results came in; a third still running counts for nothing
    const resolved = { ...running, funded: [...running.funded, { week: w, projectId: 'pc' }], betResults: [{ week: w, projectId: 'pa', landed: true }, { week: w, projectId: 'pb', landed: false }] };
    expect(directorScorecard(resolved, sim).strategic.betsLanded).toBe(0.5);
    // a bet finished by its deadline counts in the period it finished in, once, though it lands as the next quarter ends
    const p = Object.values(sim.projects)[0]!;
    const finished = { ...sim, projects: { ...sim.projects, [p.id]: { ...p, status: 'completed' as const, deadlineWeek: w + 5 } } };
    const bet = { projectId: p.id, groupId: p.teamId, landing: 5, failing: 5 } as never;
    const pending = { ...running, bets: [bet], completions: { ...running.completions, [p.id]: w } };
    expect(directorScorecard(pending, finished).strategic.betsLanded).toBe(1);
    const landed = { ...pending, bets: [], betResults: [{ week: w + 13, projectId: p.id, landed: true }] };
    expect(directorScorecard(landed, finished).strategic.betsLanded).toBe(1);
    expect(directorScorecard(landed, { ...finished, week: sim.week + 26 }).strategic.betsLanded).toBeNull();
    const goal = { id: 'g', kind: 'landBet' as const, week: 0, projectId: p.id } as never;
    expect(goalStatus(goal, pending, finished)).toMatchObject({ achieved: true });
  });

  // @spec DIR-END-003, DIR-GOAL-004
  it('sets the regretted-attrition target from the organization’s size as the period began, and agrees with the goal on how many is too many', () => {
    const { level, sim } = director(2);
    const heads = level.groupIds.reduce((n, g) => n + sim.teams[g]!.aggregate!.headcount, 0);
    expect(level.periodHeads).toBe(heads);
    const R = T.regretted;
    const tol = T.review_targets.regrettedAttrition.tolerance;
    for (const periodHeads of [20, 60, 90, 140]) {
      const l = { ...level, periodHeads };
      const target = Math.max(R.floor, Math.floor(periodHeads * R.perHead));
      const m = assessDirector(l, sim).measures.find((x) => x.id === 'regrettedAttrition')!;
      expect(m.target).toBe(target);
      // the measure is below target exactly when the goal is missed: more than the goal's limit
      const goal = l.goals.find((g) => g.kind === 'zeroRegretted')!;
      for (const lost of [target + tol, target + tol + 1]) {
        const lose = { ...l, regretted: [{ week: sim.week, count: lost }] };
        const below = assessDirector(lose, { ...sim, week: sim.week + 1 }).measures.find((x) => x.id === 'regrettedAttrition')!;
        const missed = !goalStatus(goal, lose, { ...sim, week: sim.week + 1 }).achieved;
        expect(missed).toBe(lost > target + tol);
        expect(below.value > below.target + below.tolerance).toBe(missed);
      }
      expect(goalStatus(goal, l, sim).text).toBe(`Lose no more than ${target + tol} of the people you would want to keep`);
    }
  });
});

describe('the whole view', () => {
  // @spec DIR-VIS-005
  it('gives the habits, the quarter’s moments, the player’s energy and reputation, the goals and the career summary', () => {
    const { level, sim } = director(2);
    // room in every group, so the quarter holds bets
    for (const p of Object.values(sim.projects)) if (p.status === 'active') p.progress = p.scope - 1;
    const begun = beginQuarter(level, sim);
    const v = directorView(begun, sim);
    expect(v.moments.map((m) => m.id)).toEqual(begun.moments.map((m) => m.id));
    expect(v.moments.find((m) => m.kind === 'bets')!.offers!.length).toBeGreaterThanOrEqual(2);
    expect(v.player).toEqual({ energy: band(100 - sim.player.stress), reputation: band(sim.player.reputation), edge: { at: false, quarters: 0, limit: T.burnoutQuarters } });
    expect(v.career).toEqual({ quarters: 0, joined: [], letGo: [] });
    expect(v.goals).toHaveLength(level.goals.length);
  });

  // @spec DIR-VIS-005
  it('names in the career summary the senior managers who joined and who were let go', () => {
    const d = director(2);
    const g = d.level.groupIds[1]!;
    const held = leaderOf(d.sim, g)!;
    const level = beginQuarter({ ...d.level, heldEvaluations: [held] }, d.sim);
    const gone = ok(chooseDirector(level, d.sim, level.moments.find((m) => m.kind === 'finalEvaluation')!.id, 'letGo'));
    expect(directorView(gone.level, gone.sim).career.letGo).toEqual([d.sim.people[held]!.name]);
  });
});

describe('the turn loop contract', () => {
  // @spec DIR-CONTRACT-001
  it('steps thirteen weeks, counts moments’ days from the quarter’s first Monday, and takes over a senior manager run', () => {
    expect(directorLevel.params).toMatchObject({ id: 'director', weeksPerStep: 13 });
    expect(() => directorLevel.start(1)).toThrow();
    const s = promotedSenior(2);
    expect(directorLevel.handoverChoices!(s.level, s.sim).at(-1)!.id).toBe('hire');
    const taken = directorLevel.takeOver!(s.level, s.sim, 'hire');
    expect(taken.ok).toBe(true);
    if (!taken.ok) return;
    const level = directorLevel.beginWeek(taken.level, taken.sim);
    const refs = directorLevel.moments(level, taken.sim);
    for (const [i, r] of refs.entries()) {
      const m = level.moments[i]!;
      expect(r).toMatchObject({ id: m.id, day: m.week * 5 + m.day, time: m.time, title: m.title, open: true });
    }
    expect(directorLevel.plan(level, taken.sim, { kind: 'habit', habit: 'time', value: 'upward' }).ok).toBe(true);
    expect(directorLevel.plan(level, taken.sim, { kind: 'nope' }).ok).toBe(false);
  });

  // @spec DIR-CONTRACT-001, DIR-STATE-001
  it('plays twelve quarters on several seeds without error, the same every time, its state plain data', () => {
    for (const seed of [1, 2, 3, 7]) {
      const a = play(seed, 12);
      expect(JSON.parse(JSON.stringify(a.level))).toEqual(a.level);
      if (seed === 1) expect(play(seed, 12)).toEqual(a);
    }
  });

  // @spec DIR-STATE-001
  it('closes a moment that can no longer be answered', () => {
    const d = director(2);
    const level = beginQuarter(d.level, d.sim);
    const trouble = (s: SimState) => directorLevel.moments(level, s);
    const lead = leaderOf(d.sim, d.level.groupIds[1]!)!;
    const gone = applyEffects(d.sim, [{ type: 'remove', personId: lead, reason: 'quit', cause: RULE }]);
    if (!gone.ok) throw new Error(gone.error.message);
    const withThem = level.moments.filter((m) => m.personId === lead).map((m) => m.id);
    for (const ref of trouble(gone.state)) if (withThem.includes(ref.id)) expect(ref.open).toBe(false);
  });
});
