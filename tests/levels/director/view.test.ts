import { describe, expect, it } from 'vitest';
import { band } from '../../../src/levels/line-manager';
import { betFit, betQuarters, directorView, leaderOf, quarterOf } from '../../../src/levels/director';
import { applyEffects } from '../../../src/sim';
import { director } from './fixtures';

const RULE = { kind: 'rule', ruleId: 'test' } as const;

describe('what a director sees', () => {
  // @spec DIR-VIS-007
  it('marks the senior manager who is restless, and no one else', () => {
    const { level, sim } = director(2);
    const id = directorView(level, sim).seniorManagers[0]!.id;
    const marked = structuredClone(sim);
    marked.people[id]!.restlessSince = sim.week;
    const v = directorView(level, marked);
    expect(v.seniorManagers.map((p) => p.restless)).toEqual(v.seniorManagers.map((p) => p.id === id));
  });

  // @spec DIR-VIS-001, DIR-ORG-003
  it('shows each senior manager as a person, their want only once learned, and no card for a leaderless group', () => {
    const { level, sim } = director(2);
    const v = directorView(level, sim);
    expect(v.seniorManagers).toHaveLength(3);
    for (const m of v.seniorManagers) {
      const p = sim.people[m.id]!;
      expect(m).toMatchObject({ name: p.name, groupId: expect.any(String), motivation: band(p.motivation), stress: band(p.stress), skill: band(p.skill), want: 'unknown' });
    }
    const known = { ...level, learnedWants: { [v.seniorManagers[0]!.id]: true as const } };
    expect(directorView(known, sim).seniorManagers[0]!.want).toBe(sim.people[v.seniorManagers[0]!.id]!.want);
    const gone = applyEffects(sim, [{ type: 'remove', personId: v.seniorManagers[1]!.id, reason: 'quit', cause: RULE }]);
    if (!gone.ok) throw new Error(gone.error.message);
    const after = directorView(level, gone.state);
    expect(after.seniorManagers).toHaveLength(2);
    expect(after.groups.find((g) => g.id === v.seniorManagers[1]!.groupId)!.seniorManagerId).toBeNull();
  });

  // @spec DIR-VIS-002, DIR-DRIFT-003
  it('shows each group’s mood as last surveyed, and as it is now in a quarter the listening tour visited it', () => {
    const { level, sim } = director(2);
    expect(level.survey.quarter).toBe(1);
    const g = level.groupIds[1]!;
    const was = sim.teams[g]!.aggregate!;
    const worse = applyEffects(sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 60, cause: RULE }, { type: 'value', target: { kind: 'team', id: g }, field: 'headcount', amount: 2, cause: RULE }]);
    if (!worse.ok) throw new Error(worse.error.message);
    const seen = directorView(level, worse.state).groups.find((x) => x.id === g)!;
    expect(seen).toMatchObject({ headcount: was.headcount + 2, stress: band(was.stress), motivation: band(was.motivation), seen: 'survey', quarter: 1 });
    const toured = { ...level, visited: { groupId: g, quarter: quarterOf(level, worse.state) } };
    const now = directorView(toured, worse.state).groups.find((x) => x.id === g)!;
    expect(now).toMatchObject({ stress: band(worse.state.teams[g]!.aggregate!.stress), seen: 'tour' });
    expect(now.projects).toHaveLength(2);
  });

  // @spec DIR-VIS-003
  it('shows the executive and both peers with their trust in the player as a band', () => {
    const { level, sim } = director(2);
    const v = directorView(level, sim);
    expect(v.upward.map((u) => u.role)).toEqual(['executive', 'peer', 'peer']);
    for (const u of v.upward) expect(u).toMatchObject({ trust: band(sim.people[u.id]!.trust), want: 'unknown', name: sim.people[u.id]!.name });
  });

  // @spec DIR-VIS-004
  it('shows each funded bet with its group, schedule and stakes', () => {
    const { level, sim } = director(2);
    const project = Object.values(sim.projects).find((p) => p.teamId === level.groupIds[2] && p.status === 'active')!;
    const withBet = { ...level, bets: [{ projectId: project.id, groupId: level.groupIds[2]!, landing: 6, failing: 9, peerId: level.peerIds[0]! }] };
    expect(directorView(withBet, sim).bets).toEqual([
      { projectId: project.id, name: project.name, groupId: level.groupIds[2], progress: project.progress, scope: project.scope, deadlineWeek: project.deadlineWeek, schedule: expect.any(String), landing: 6, failing: 9, lead: sim.people[leaderOf(sim, level.groupIds[2]!)!]!.name, done: false },
    ]);
  });

  // @spec DIR-VIS-006
  it('never shows leniency, nor any team or line manager inside a group', () => {
    const { level, sim } = director(6);
    const text = JSON.stringify(directorView(level, sim));
    expect(text).not.toMatch(/leniency/i);
    for (const p of Object.values(sim.people).filter((x) => x.status === 'aggregated')) expect(text).not.toContain(p.name);
  });
});

describe('how a group could carry a bet', () => {
  // @spec DIR-VIS-008
  it('reads each offer against each group’s spare capacity, from easily to too much', () => {
    const { level, sim } = director(4);
    const g = level.groupIds[0]!;
    const offer = (scope: number, deadlineWeeks: number) => ({ id: 'o', name: 'X', scope, deadlineWeeks, landing: 1, failing: 1, peerId: null });
    const fit = (scope: number) => betFit(level, sim, [offer(scope, 26)]).o![g];
    expect(fit(1)).toBe('easily');
    expect(fit(1_000_000)).toBe('too much');
    // more work a week moves the read the same way or worse, never better
    const order = ['easily', 'within reach', 'a stretch', 'too much'];
    let last = 0;
    for (const scope of [10, 100, 300, 600, 1000, 2000, 4000]) {
      const at = order.indexOf(fit(scope)!);
      expect(at).toBeGreaterThanOrEqual(last);
      last = at;
    }
    // work that ends inside the bet's weeks leaves the rest of them free
    const ending = structuredClone(sim);
    for (const p of Object.values(ending.projects)) if (p.teamId === g && p.status === 'active') Object.assign(p, { deadlineWeek: ending.week + 1, progress: 0, scope: 40 });
    expect(betFit(level, ending, [offer(300, 52)]).o![g]).not.toBe('too much');
    expect(Object.keys(betFit(level, sim, [offer(10, 26)]).o!)).toEqual(level.groupIds.filter((x) => sim.teams[x]));
  });

  // @spec DIR-VIS-009
  it('sizes each offer in quarters of a group’s work, to the nearest half and at least a half', () => {
    const { level, sim } = director(4);
    const offer = (id: string, scope: number) => ({ id, name: id, scope, deadlineWeeks: 26, landing: 1, failing: 1, peerId: null });
    const q = betQuarters(level, sim, [offer('tiny', 1), offer('mid', 1000), offer('big', 4000)]);
    expect(q.tiny).toBe(0.5);
    for (const v of Object.values(q)) expect(v * 2).toBe(Math.round(v * 2));
    expect(q.big).toBeGreaterThan(q.mid!);
    expect(q.mid).toBeGreaterThan(q.tiny!);
    // the view reports it beside the fit
    const bets = directorView(level, sim).moments.find((m) => m.offers);
    if (bets) expect(Object.keys(bets.quarters!)).toEqual(bets.offers!.map((o) => o.id));
  });
});
