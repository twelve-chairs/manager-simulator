import { describe, expect, it } from 'vitest';
import { addTeam, advance, aggregateTeam, applyEffects, moveHeads, type SimState } from '../../src/sim';
import { ACTION, RULE, SITUATION, entriesFor, expectOk, fresh, patch, person, rated } from './fixtures';

describe('change log and history', () => {
  // @spec SIM-LOG-001
  it('returns a log entry per change with cause, target and before/after values', () => {
    const r = expectOk(
      applyEffects(fresh(), [{ type: 'value', target: { kind: 'person', id: 'e1' }, field: 'stress', amount: 10, cause: SITUATION }]),
    );
    expect(entriesFor(r.log, 'e1', 'stress')).toEqual([
      { cause: SITUATION, target: { kind: 'person', id: 'e1' }, field: 'stress', before: 30, after: 40 },
    ]);
  });

  // @spec SIM-LOG-002
  it('attributes every change made during an advance to a rule', () => {
    const { log } = advance(fresh(), 4);
    expect(log.length).toBeGreaterThan(0);
    for (const entry of log) expect(entry.cause.kind).toBe('rule');
  });

  // @spec SIM-LOG-003
  it('does not store change logs in the state', () => {
    const { state } = advance(fresh(), 4);
    expect(Object.keys(state).sort()).toEqual(['people', 'player', 'projects', 'rngState', 'teams', 'week']);
  });

  // @spec SIM-LOG-004
  it('appends a history entry for an effect with a history note', () => {
    const s = patch(fresh(), (st) => {
      st.week = 7;
    });
    const r = expectOk(
      applyEffects(s, [
        { type: 'value', target: { kind: 'person', id: 'e3' }, field: 'motivation', amount: -15, cause: SITUATION, historyNote: 'Passed over for promotion' },
      ]),
    );
    expect(person(r.state, 'e3').history).toEqual([{ week: 7, cause: SITUATION, note: 'Passed over for promotion' }]);
  });
});

describe('teams', () => {
  // @spec SIM-TEAM-001
  it('summarizes a team’s active members when converting it to aggregate form', () => {
    const { state } = aggregateTeam(fresh(), 't1', ACTION);
    const t1 = state.teams.t1!;
    expect(t1.form).toBe('aggregate');
    expect(t1.aggregate).toMatchObject({ headcount: 3, skill: 50, motivation: 50, stress: 30 });
    expect(aggregateTeam(rated(), 't1', ACTION).state.teams.t1!.aggregate!.ratings).toEqual({
      unrated: 0, below: 0, partial: 0, meets: 1, exceeds: 1, outstanding: 1,
    });
    expect(t1.aggregate!.attritionRisk).toBeGreaterThanOrEqual(0);
  });

  // @spec SIM-TEAM-004
  it('marks members aggregated and keeps the leader active', () => {
    const { state } = aggregateTeam(fresh(), 't2', ACTION);
    expect(person(state, 'e4').status).toBe('aggregated');
    expect(person(state, 'e5').status).toBe('aggregated');
    expect(person(state, 'm1').status).toBe('active');
    expect(state.teams.t2!.aggregate!.headcount).toBe(2);
  });

  // @spec SIM-TEAM-015
  it('takes a named head with a head lost to attrition at their rating, picked without the generator', () => {
    // t1's people folded at their ratings: e1 exceeds, e2 meets, e3 outstanding
    const folded = aggregateTeam(rated(), 't1', ACTION).state;
    const leaving = patch(folded, (x) => (x.teams.t1!.aggregate!.attritionRisk = 100));
    let s = leaving;
    for (let i = 0; i < 26 && s.teams.t1!.aggregate!.headcount === 3; i++) s = advance(s, 1).state;
    const agg = s.teams.t1!.aggregate!;
    expect(agg.headcount).toBeLessThan(3);
    const gone = ['e1', 'e2', 'e3'].filter((id) => person(s, id).status === 'departed');
    expect(gone.length).toBeGreaterThan(0);
    for (const id of gone) expect(person(s, id).departure).toEqual({ week: expect.any(Number), reason: 'quit' });
    // never more named heads at a rating than the team holds there
    for (const id of ['e1', 'e2', 'e3'].filter((x) => person(s, x).status === 'aggregated')) expect(agg.ratings[person(s, id).performance]).toBeGreaterThan(0);
    // the numbers are the same as for a team with no named heads: tracking them draws nothing
    const anonymous = patch(leaving, (x) => {
      for (const id of ['e1', 'e2', 'e3']) delete x.people[id];
    });
    let a: SimState = anonymous;
    for (let i = 0; i < 26 && a.teams.t1!.aggregate!.headcount === 3; i++) a = advance(a, 1).state;
    expect(a.teams.t1!.aggregate).toEqual(agg);
    expect(a.rngState).toBe(s.rngState);
  });

  // @spec SIM-TEAM-015
  it('has the extra named heads depart as transferred when a team loses heads another way', () => {
    const folded = aggregateTeam(rated(), 't1', ACTION).state;
    const r = expectOk(applyEffects(folded, [{ type: 'value', target: { kind: 'team', id: 't1' }, field: 'headcount', amount: -3, cause: ACTION }]));
    for (const id of ['e1', 'e2', 'e3']) expect(person(r.state, id).departure?.reason).toBe('transferred');
  });

  // @spec SIM-TEAM-016
  it('moves named heads with heads moved between teams, and re-rates them with a re-rate, carrying its note', () => {
    const folded = aggregateTeam(rated(), 't1', ACTION).state;
    const added = addTeam(folded, { team: { id: 't9', name: 'Nine', aggregate: { headcount: 0, skill: 50, motivation: 50, stress: 30 } } }, ACTION);
    if (!added.ok) throw new Error(added.error);
    const moved = moveHeads(added.state, { from: 't1', to: 't9', level: 'exceeds', count: 1 }, ACTION);
    if (!moved.ok) throw new Error(moved.error);
    expect(person(moved.state, 'e1').teamId).toBe('t9');
    expect(person(moved.state, 'e2').teamId).toBe('t1');
    const promoted = expectOk(applyEffects(folded, [{ type: 'reRate', teamId: 't1', from: 'exceeds', to: 'outstanding', count: 1, cause: ACTION, historyNote: 'Was promoted' }]));
    expect(person(promoted.state, 'e1').performance).toBe('outstanding');
    expect(person(promoted.state, 'e1').history.at(-1)!.note).toBe('Was promoted');
    expect(person(promoted.state, 'e2').performance).toBe('meets');
  });

  // @spec SIM-TEAM-002
  it('never turns an aggregate team back into individuals', () => {
    let s = aggregateTeam(fresh(), 't1', ACTION).state;
    s = aggregateTeam(s, 't1', ACTION).state;
    s = advance(s, 13).state;
    expect(s.teams.t1!.form).toBe('aggregate');
    for (const id of ['e1', 'e2', 'e3']) expect(person(s, id).status).toBe('aggregated');
  });

  // @spec SIM-TEAM-003
  it('makes a team leaderless when its leader departs', () => {
    const r = expectOk(applyEffects(fresh(), [{ type: 'remove', personId: 'm1', reason: 'quit', cause: ACTION }]));
    expect(r.state.teams.t2!.leader).toBeNull();
  });

  // @spec SIM-TEAM-005
  it('applies a change to a detailed team to each of its active members', () => {
    const r = expectOk(
      applyEffects(fresh(), [{ type: 'value', target: { kind: 'team', id: 't1' }, field: 'stress', amount: 10, cause: RULE }]),
    );
    for (const id of ['e1', 'e2', 'e3']) {
      expect(person(r.state, id).stress).toBe(40);
      expect(entriesFor(r.log, id, 'stress')).toHaveLength(1);
    }
    expect(person(r.state, 'e4').stress).toBe(30);
  });
});
