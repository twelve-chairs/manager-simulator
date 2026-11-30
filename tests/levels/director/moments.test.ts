import { describe, expect, it } from 'vitest';
import {
  DIRECTOR_TUNING as T,
  afterAdvanceDirector,
  beginQuarter,
  chooseDirector,
  directorView,
  lastPlaced,
  reviewChoices as reviewChoicesFor,
  endQuarter,
  DIRECTOR_ISSUES,
  headcountGiven,
  leaderOf,
  quarterRecap,
  type DirectorMoment,
  type DirectorState,
} from '../../../src/levels/director';
import { TUNING as SIM, applyEffects, PERFORMANCE_LEVELS, type Effect, type SimState } from '../../../src/sim';
import { realContent } from '../../balance/harness';
import { director } from './fixtures';

const RULE = { kind: 'rule', ruleId: 'test' } as const;
type R<X> = ({ ok: true } & X) | { ok: false; error: string };
const ok = <X>(r: R<X>) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
type NoCause = Effect extends infer E ? (E extends unknown ? Omit<E, 'cause'> : never) : never;
const fx = (sim: SimState, effects: NoCause[]) => {
  const r = applyEffects(sim, effects.map((e): Effect => ({ ...e, cause: RULE })));
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};
const at = (sim: SimState, week: number): SimState => ({ ...structuredClone(sim), week });
const begun = (seed = 2) => {
  const d = director(seed);
  return { level: beginQuarter(d.level, d.sim), sim: d.sim };
};
const find = (level: DirectorState, kind: DirectorMoment['kind']) => level.moments.find((m) => m.kind === kind)!;
const choose = (level: DirectorState, sim: SimState, kind: DirectorMoment['kind'], choice: string) => ok(chooseDirector(level, sim, find(level, kind).id, choice));
const trust = (sim: SimState, id: string) => sim.people[id]!.trust;
/**
 * Every group shipped a project in the quarter just played, so each senior manager can be credited (DIR-QBR-009): a
 * completion is stamped, as the level stamps it after the simulation advances, with the start of that quarter.
 */
const earnedAll = (level: DirectorState, sim: SimState): DirectorState => {
  const completions = { ...level.completions };
  for (const g of level.groupIds) {
    const p = Object.values(sim.projects).find((x) => x.teamId === g);
    if (p) completions[p.id] = sim.week - T.weeksPerQuarter;
  }
  return { ...level, completions };
};

/** A begun quarter that holds a review: every group earned credit, so whose quarter it was is a question (DIR-QBR-011). */
const begunHeld = (seed = 2) => {
  const d = director(seed);
  return { level: beginQuarter(earnedAll(d.level, d.sim), d.sim), sim: d.sim };
};

describe('a quarter’s moments', () => {
  // @spec DIR-MOMENT-001, DIR-MOMENT-002
  it('opens with headcount, offers bets in a period’s first quarter, closes with the quarterly review, in order through the quarter', () => {
    const { level } = begunHeld();
    const kinds = level.moments.map((m) => m.kind);
    expect(kinds[0]).toBe('headcount');
    expect(kinds).toContain('bets');
    expect(kinds.at(-1)).toBe('review');
    expect(level.moments.length).toBeLessThanOrEqual(T.momentCap);
    expect(level.moments[0]!.week).toBe(0);
    expect(level.moments.at(-1)!.week).toBe(12);
    const slots = level.moments.map((m) => m.week * 5 + m.day);
    expect([...slots].sort((a, b) => a - b)).toEqual(slots);
    // no bets in a period's second quarter
    const d = director(2);
    expect(beginQuarter(d.level, at(d.sim, d.sim.week + 13)).moments.map((m) => m.kind)).not.toContain('bets');
  });

  // @spec DIR-MOMENT-001, DIR-PLAN-003
  it('puts final evaluations first, then a new senior manager for a group that has none', () => {
    const d = director(2);
    const [held, gone] = [leaderOf(d.sim, d.level.groupIds[1]!)!, leaderOf(d.sim, d.level.groupIds[2]!)!];
    const sim = fx(d.sim, [{ type: 'remove', personId: gone, reason: 'quit' }]);
    const level = beginQuarter({ ...d.level, heldEvaluations: [held] }, sim);
    expect(level.moments.slice(0, 3).map((m) => m.kind)).toEqual(['finalEvaluation', 'newSenior', 'headcount']);
  });

  // @spec DIR-MOMENT-003
  it('brings a group in trouble: coaching grows a developing senior manager, deciding fixes more at a cost, replacing leaves it leaderless', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const lead = leaderOf(d.sim, g)!;
    const sim = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }, { type: 'value', target: { kind: 'person', id: lead }, field: 'skill', amount: 30 - d.sim.people[lead]!.skill }]);
    const level = beginQuarter(d.level, sim);
    const trouble = level.moments.find((m) => m.kind === 'trouble' && m.groupId === g)!;
    expect(trouble.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
    const coached = ok(chooseDirector(level, sim, trouble.id, 'coach')).sim;
    // a developing senior manager fixes half of it (DIR-MOMENT-014)
    expect(coached.teams[g]!.aggregate!.stress).toBe(100 - Math.round(T.trouble.coachFix / 2));
    expect(coached.people[lead]!.skill).toBe(30 + T.trouble.coachGrowth);
    const decided = ok(chooseDirector(level, sim, trouble.id, 'decide')).sim;
    expect(decided.teams[g]!.aggregate!.stress).toBe(100 - T.trouble.decideFix);
    expect(decided.people[lead]!.skill).toBe(30);
    expect(decided.people[lead]!.trust).toBe(sim.people[lead]!.trust - T.trouble.decideTrust);
    expect(decided.player.stress).toBe(sim.player.stress + T.trouble.decideEnergy);
    const replaced = ok(chooseDirector(level, sim, trouble.id, 'replace')).sim;
    expect(replaced.people[lead]!.status).toBe('departed');
    expect(leaderOf(replaced, g)).toBeNull();
  });

  /** A group the tour visited, healthy and with no projects, so its people raise an everyday friction; its lead at the skill given. */
  const toured = (week: number, skill = 30) => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const lead = leaderOf(d.sim, g)!;
    const a = d.sim.teams[g]!.aggregate!;
    let sim = fx(at(d.sim, week), [
      { type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 10 - a.stress },
      { type: 'value', target: { kind: 'team', id: g }, field: 'motivation', amount: 80 - a.motivation },
      { type: 'value', target: { kind: 'team', id: g }, field: 'attritionRisk', amount: -a.attritionRisk },
      { type: 'value', target: { kind: 'person', id: lead }, field: 'skill', amount: skill - d.sim.people[lead]!.skill },
    ]);
    sim = structuredClone(sim);
    for (const p of Object.values(sim.projects)) if (p.teamId === g) delete sim.projects[p.id];
    const first = beginQuarter({ ...d.level, surfaced: [{ groupId: g, week }] }, sim);
    // A first telling goes to the recap (DIR-MOMENT-015); left unsettled, it comes back as the moment.
    const told = first.moments.find((m) => m.kind === 'surfaced')?.text ?? `told you ${first.heard![0]!.text}`;
    const level = first.moments.some((m) => m.kind === 'surfaced') ? first : beginQuarter({ ...first, moments: [], surfaced: [{ groupId: g, week }] }, sim);
    return { g, lead, sim, level, first, told, moment: level.moments.find((m) => m.kind === 'surfaced')! };
  };

  // @spec DIR-MOMENT-010
  it('names what the toured group raised: its most pressing trouble, else an everyday friction, some beyond its senior manager', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const strained = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }]);
    const lead = leaderOf(strained, g)!;
    const tense = beginQuarter({ ...d.level, surfaced: [{ groupId: g, week: strained.week }] }, strained).moments.find((m) => m.kind === 'surfaced')!;
    expect(tense.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
    expect(tense.text).toMatch(/^On your listening tour, people in .+ told you /);
    expect(tense.text).toContain(strained.people[lead]!.name);
    expect(tense.text).not.toMatch(/raised something/);

    const seen = new Set<string>();
    let above = 0;
    for (let q = 0; q < DIRECTOR_ISSUES.length; q++) {
      const { told, moment } = toured(q * T.weeksPerQuarter);
      const issue = DIRECTOR_ISSUES.find((i) => told.includes(i.text))!;
      expect(issue, told).toBeDefined();
      seen.add(issue.text);
      // whose it is, the player judges from the friction itself, even when it comes back after only being heard
      expect(moment.text).not.toMatch(/can settle alone/);
      if (issue.above) above++;
    }
    expect(seen.size).toBe(DIRECTOR_ISSUES.length);
    expect(above).toBe(4);
  });

  // @spec DIR-MOMENT-013
  it('does not have a group that was just given heads say its headcount never arrived', () => {
    const quarters = DIRECTOR_ISSUES.map((_, q) => q * T.weeksPerQuarter);
    const week = quarters.find((w) => toured(w).told.includes('headcount the group was promised'))!;
    const { g, sim, first } = toured(week);
    const raised = (l: DirectorState) => l.moments.find((m) => m.kind === 'surfaced')?.text ?? l.heard?.[0]?.text ?? '';
    const fresh = { ...first, moments: [], issues: {} };
    const given = beginQuarter({ ...fresh, headsPlaced: { [g]: sim.week - T.weeksPerQuarter }, surfaced: [{ groupId: g, week: sim.week }] }, sim);
    expect(raised(given)).not.toContain('headcount the group was promised');
    // long enough ago, it can come up again
    const long = beginQuarter({ ...fresh, headsPlaced: { [g]: sim.week - T.headcountIssueRestWeeks - 1 }, surfaced: [{ groupId: g, week: sim.week }] }, sim);
    expect(raised(long)).toContain('headcount the group was promised');
  });

  // @spec DIR-MOMENT-015, DIR-MOMENT-016
  it('tells an everyday friction the first time in the recap, and brings one left unsettled back saying how it was answered', () => {
    const quarters = DIRECTOR_ISSUES.map((_, q) => q * T.weeksPerQuarter);
    // a capable senior manager has a friction of their own in hand: no moment, settled
    const ownWeek = quarters.find((w) => DIRECTOR_ISSUES.some((x) => !x.above && toured(w).told.includes(x.text)))!;
    const capable = toured(ownWeek, 50);
    expect(capable.first.moments.some((m) => m.kind === 'surfaced')).toBe(false);
    expect(capable.first.heard).toEqual([expect.objectContaining({ groupId: capable.g, inHand: true })]);
    expect(Object.values(capable.first.issues![capable.g]!)).toEqual([expect.objectContaining({ settled: true, answer: 'heard' })]);
    const ended = ok(endQuarter(capable.first, capable.sim));
    expect((ended.recap as { changes: { heard?: unknown[] } }).changes.heard).toEqual(capable.first.heard);
    // a developing one does not: it comes back as a moment that says so
    const developing = toured(ownWeek, 30);
    expect(developing.first.heard![0]!.inHand).toBe(false);
    expect(developing.moment.title).toMatch(/told you again$/);
    expect(developing.moment.text).toContain(`Last time you heard it on the tour and left it with ${developing.sim.people[developing.lead]!.name}, and it didn't hold.`);
    // answered, it is settled or not by what the answer did
    const decided = ok(chooseDirector(developing.level, developing.sim, developing.moment.id, 'decide'));
    expect(decided.level.issues![developing.g]![developing.moment.issue!]).toMatchObject({ settled: true, answer: 'decide' });
    const coached = ok(chooseDirector(developing.level, developing.sim, developing.moment.id, 'coach'));
    expect(coached.level.issues![developing.g]![developing.moment.issue!]).toMatchObject({ settled: false, answer: 'coach' });
    // coached and still open, it comes back saying it was coached, and when it sits above them, that too
    const aboveWeek = quarters.find((w) => DIRECTOR_ISSUES.some((x) => x.above && toured(w).told.includes(x.text)))!;
    const high = toured(aboveWeek, 50);
    const coachedHigh = ok(chooseDirector(high.level, high.sim, high.moment.id, 'coach'));
    const back = beginQuarter({ ...coachedHigh.level, moments: [], surfaced: [{ groupId: high.g, week: high.sim.week }] }, coachedHigh.sim).moments.find((m) => m.kind === 'surfaced')!;
    expect(back.text).toContain(`Last time you coached ${high.sim.people[high.lead]!.name} through it`);
    expect(back.text).toContain(`It isn't something ${high.sim.people[high.lead]!.name} can settle alone.`);
  });

  // @spec DIR-MOMENT-011
  it('settles a friction beyond the senior manager only when the player takes the decision', () => {
    const quarters = DIRECTOR_ISSUES.map((_, q) => toured(q * T.weeksPerQuarter));
    const isAbove = (m: DirectorMoment) => DIRECTOR_ISSUES.some((x) => x.above && m.text.includes(x.text));
    const high = quarters.find((x) => isAbove(x.moment))!;
    const coached = ok(chooseDirector(high.level, high.sim, high.moment.id, 'coach'));
    expect(coached.sim.teams[high.g]!.aggregate!.stress).toBe(high.sim.teams[high.g]!.aggregate!.stress);
    expect(coached.sim.people[high.lead]!.skill).toBe(30 + T.trouble.coachGrowth);
    expect(coached.reaction).toMatch(/isn't theirs to fix/);
    const decided = ok(chooseDirector(high.level, high.sim, high.moment.id, 'decide'));
    expect(decided.sim.teams[high.g]!.aggregate!.stress).toBe(Math.max(0, 10 - T.trouble.decideFix));
    const own = quarters.find((x) => !isAbove(x.moment))!;
    const fixed = ok(chooseDirector(own.level, own.sim, own.moment.id, 'coach'));
    expect(fixed.sim.teams[own.g]!.aggregate!.stress).toBe(10 - Math.round(T.trouble.coachFix / 2));
    expect(fixed.reaction).not.toMatch(/isn't theirs/);
  });

  // @spec DIR-MOMENT-014
  it('lets coaching fix a group in trouble fully under a capable senior manager, half under a developing one, and not at all under a struggling one', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const lead = leaderOf(d.sim, g)!;
    const coach = (skill: number) => {
      const sim = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }, { type: 'value', target: { kind: 'person', id: lead }, field: 'skill', amount: skill - d.sim.people[lead]!.skill }]);
      const level = beginQuarter(d.level, sim);
      const trouble = level.moments.find((m) => m.kind === 'trouble' && m.groupId === g)!;
      const r = ok(chooseDirector(level, sim, trouble.id, 'coach'));
      return { stress: r.sim.teams[g]!.aggregate!.stress, reaction: r.reaction };
    };
    expect(coach(50).stress).toBe(100 - T.trouble.coachFix);
    expect(coach(50).reaction).toMatch(/owns the plan/);
    expect(coach(30).stress).toBe(100 - Math.round(T.trouble.coachFix / 2));
    expect(coach(30).reaction).toMatch(/still struggling/);
    expect(coach(10).stress).toBe(100);
    expect(coach(10).reaction).toMatch(/can't act on it yet/);
  });

  // @spec DIR-MOMENT-004
  it('offers to merge a group too small for a senior manager into the smallest other group, closing it', () => {
    const d = director(4);
    const small = d.level.groupIds[2]!;
    const a = d.sim.teams[small]!.aggregate!;
    const sim = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: small }, field: 'headcount', amount: T.org.min - 1 - a.headcount }]);
    const level = beginQuarter(d.level, sim);
    const org = level.moments.find((m) => m.kind === 'orgDesign')!;
    expect(org.groupId).toBe(small);
    expect(org.choices.map((c) => c.id)).toContain('merge');
    const into = d.level.groupIds.filter((g) => g !== small).sort((x, y) => sim.teams[x]!.aggregate!.headcount - sim.teams[y]!.aggregate!.headcount)[0]!;
    const before = sim.teams[into]!.aggregate!.headcount;
    const r = ok(chooseDirector(level, sim, org.id, 'merge'));
    expect(r.sim.teams[small]).toBeUndefined();
    expect(r.level.groupIds).not.toContain(small);
    expect(r.sim.teams[into]!.aggregate!.headcount).toBe(before + sim.teams[small]!.aggregate!.headcount + 1);
    for (const p of Object.values(sim.projects).filter((x) => x.teamId === small && x.status === 'active')) expect(r.sim.projects[p.id]!.teamId).toBe(into);
  });

  // @spec DIR-MOMENT-004
  it('offers to split a group too large for one senior manager, promoting or hiring for the new group, half its heads and projects moving', () => {
    const d = director(4);
    const big = d.level.groupIds[1]!;
    const a = d.sim.teams[big]!.aggregate!;
    const sim = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: big }, field: 'headcount', amount: T.org.max + 2 - a.headcount }]);
    const level = beginQuarter(d.level, sim);
    const org = level.moments.find((m) => m.kind === 'orgDesign' && m.groupId === big)!;
    expect(org.choices.map((c) => c.id)).toEqual(['splitPromote', 'splitHire', 'leave']);
    const heads = sim.teams[big]!.aggregate!.headcount;
    const promoted = ok(chooseDirector(level, sim, org.id, 'splitPromote'));
    const added = promoted.level.groupIds.find((g) => !level.groupIds.includes(g))!;
    expect(promoted.level.groupIds).toHaveLength(level.groupIds.length + 1);
    const [left, right] = [promoted.sim.teams[big]!.aggregate!, promoted.sim.teams[added]!.aggregate!];
    expect(left.headcount + right.headcount).toBe(heads);
    expect(Math.abs(left.headcount - right.headcount)).toBeLessThanOrEqual(PERFORMANCE_LEVELS.length);
    expect(leaderOf(promoted.sim, added)).not.toBeNull();
    const projects = (sim2: SimState, g: string) => Object.values(sim2.projects).filter((p) => p.teamId === g && p.status === 'active').length;
    expect(projects(promoted.sim, big) + projects(promoted.sim, added)).toBe(projects(sim, big));
    // the quarter's recap reports the split as heads moving, not leaving (DIR-RECAP-002)
    const ended = ok(endQuarter(promoted.level, promoted.sim));
    const name = (g: string) => promoted.sim.teams[g]!.name;
    expect(ended.recap.changes.moved).toEqual([{ from: name(big), to: name(added), count: right.headcount, kind: 'split' }]);
    expect(ended.recap.changes.heads.some((h) => h.groupId === big && h.change <= -right.headcount)).toBe(false);
    const hired = ok(chooseDirector(level, sim, org.id, 'splitHire'));
    const hiredGroup = hired.level.groupIds.find((g) => !level.groupIds.includes(g))!;
    expect(leaderOf(hired.sim, hiredGroup)).toBeNull();
    expect(leaderOf(ok(endQuarter(hired.level, hired.sim)).sim, hiredGroup)).not.toBeNull();
  });

  // @spec DIR-MOMENT-005
  it('rejects a moment that is not open or a choice it does not offer, changing nothing', () => {
    const { level, sim } = begunHeld();
    const id = find(level, 'review').id;
    expect(chooseDirector(level, sim, 'nope', 'claim').ok).toBe(false);
    expect(chooseDirector(level, sim, id, 'shrug').ok).toBe(false);
    const done = ok(chooseDirector(level, sim, id, 'claim'));
    expect(chooseDirector(done.level, done.sim, id, 'claim').ok).toBe(false);
  });

  // @spec DIR-MOMENT-006, DIR-HEAD-003
  it('lets an unanswered quarter wait: headcount held back, no bet funded, the review told straight', () => {
    const { level, sim } = begunHeld();
    const given = find(level, 'headcount').heads!;
    const r = ok(endQuarter(level, sim));
    expect(r.level.moments.every((m) => m.status !== 'open')).toBe(true);
    expect(r.level.bets).toEqual([]);
    const spread = ok(chooseDirector(level, sim, find(level, 'headcount').id, 'spread'));
    // With nothing in trouble, a review left waiting changes nothing, and crediting the senior managers leaves the executive's trust alone.
    const told = ok(chooseDirector(spread.level, spread.sim, find(level, 'review').id, `credit:${leaderOf(sim, level.groupIds[0]!)}`));
    const answered = ok(endQuarter(told.level, told.sim));
    expect(trust(answered.sim, level.executiveId) - trust(r.sim, level.executiveId)).toBe(given * T.head.heldTrust);
  });

  // @spec DIR-HEAD-008
  it('reports at the next headcount what the last placement did, for each group that took heads', () => {
    const { level, sim } = begun();
    const [g1, g2] = level.groupIds as [string, string];
    const placed = choose(level, sim, 'headcount', `place:${JSON.stringify({ [g1]: 2 })}`);
    expect(placed.level.lastPlacement).toMatchObject({ week: sim.week, groups: [{ groupId: g1, count: 2 }] });
    // nothing to report in the quarter it was placed
    expect(lastPlaced(placed.level, placed.sim)).toEqual([]);
    const p = Object.values(sim.projects).find((x) => x.teamId === g1)!;
    const later = at(placed.sim, sim.week + 26);
    const l: DirectorState = { ...placed.level, completions: { [p.id]: sim.week + 13 }, headsLost: [{ week: sim.week, groupId: g1, count: 1, regretted: 0, cause: 'stress' }, { week: sim.week, groupId: g2, count: 4, regretted: 0, cause: 'stress' }] };
    const before = Object.values(placed.sim.projects).filter((x) => x.teamId === g1 && x.status === 'active').length;
    const r = lastPlaced(l, later);
    expect(r).toMatchObject([{ groupId: g1, name: sim.teams[g1]!.name, count: 2, shipped: [p.name], lost: 1, cause: 'stress' }]);
    expect(r[0]!.behindNow).toBeLessThanOrEqual(before);
    // a placement held back entirely leaves the last one standing; a group gone from the organization is left out
    expect(choose(level, sim, 'headcount', 'hold').level.lastPlacement).toBeUndefined();
    expect(lastPlaced({ ...l, groupIds: [g2] }, later)).toEqual([]);
  });

  // @spec DIR-MOMENT-012
  it('brings each director situation back no sooner than three years on', () => {
    for (const s of realContent().filter((x) => x.levels.includes('director'))) expect(s.once === true || (s.cooldownWeeks ?? 0) >= 156, s.id).toBe(true);
  });

  // @spec DIR-MOMENT-007
  it('has no director situation that lowers a group’s headcount', () => {
    for (const s of realContent().filter((x) => x.levels.includes('director'))) {
      for (const c of s.choices) for (const o of c.outcomes) for (const e of o.effects as { type: string; field?: string; amount?: number }[]) expect(e.type === 'value' && e.field === 'headcount' && (e.amount ?? 0) < 0, s.id).toBe(false);
    }
  });
});

describe('headcount', () => {
  // @spec DIR-HEAD-001
  it('gives more heads with more of the executive’s trust and a better reputation', () => {
    const { level, sim } = director(2);
    const low = fx(sim, [{ type: 'value', target: { kind: 'person', id: level.executiveId }, field: 'trust', amount: -100 }, { type: 'value', target: { kind: 'player' }, field: 'reputation', amount: -100 }]);
    const high = fx(sim, [{ type: 'value', target: { kind: 'person', id: level.executiveId }, field: 'trust', amount: 100 }, { type: 'value', target: { kind: 'player' }, field: 'reputation', amount: 100 }]);
    expect(headcountGiven(level, high)).toBeGreaterThan(headcountGiven(level, low));
    // @spec DIR-HEAD-007
    // twice a year, two quarters' heads at once, beside the bets; none in a period's second quarter
    expect(find(beginQuarter(level, sim), 'headcount').heads).toBe(headcountGiven(level, sim) * T.headcountEveryQuarters);
    expect(beginQuarter(level, at(sim, sim.week + T.weeksPerQuarter)).moments.map((m) => m.kind)).not.toContain('headcount');
  });

  // @spec DIR-HEAD-002
  it('adds heads placed in a group as unrated, with onboarding stress, speeds a bet, and holds back the rest', () => {
    const { level: l0, sim: s0 } = begun();
    const sim = fx(s0, [{ type: 'value', target: { kind: 'person', id: l0.executiveId }, field: 'trust', amount: 100 }]);
    const level = beginQuarter({ ...l0, moments: [] }, sim);
    const heads = find(level, 'headcount').heads!;
    expect(heads).toBeGreaterThanOrEqual(3);
    const funded = choose(level, sim, 'bets', `fund:${JSON.stringify({ [find(level, 'bets').offers![0]!.id]: level.groupIds[1] })}`);
    const bet = funded.level.bets[0]!;
    const g = level.groupIds[0]!;
    const before = funded.sim.teams[g]!.aggregate!;
    const r = ok(chooseDirector(funded.level, funded.sim, find(level, 'headcount').id, `place:${JSON.stringify({ [g]: 2, [`bet:${bet.projectId}`]: 1 })}`));
    const after = r.sim.teams[g]!.aggregate!;
    expect(after.headcount).toBe(before.headcount + 2);
    expect(after.ratings.unrated).toBe(before.ratings.unrated + 2);
    expect(after.stress).toBe(Math.min(100, before.stress + 2 * T.head.onboardingStress));
    expect(r.sim.projects[bet.projectId]!.progress).toBe(funded.sim.projects[bet.projectId]!.progress + T.head.betSpeed);
    expect(r.sim.teams[bet.groupId]!.aggregate!.headcount).toBe(funded.sim.teams[bet.groupId]!.aggregate!.headcount + 1);
    expect(trust(r.sim, level.executiveId)).toBe(trust(funded.sim, level.executiveId) - (heads - 3) * T.head.heldTrust);
  });

  // @spec DIR-HEAD-005
  it('names the most stretched group as the player last saw it, and gives it every head', () => {
    const { level: l0, sim: s0 } = begun();
    const [g0, g1] = l0.groupIds as [string, string];
    // truly, g0 is the most stressed; the survey the player saw says g1
    const sim = fx(s0, [{ type: 'value', target: { kind: 'team', id: g0 }, field: 'stress', amount: 100 }]);
    const survey = structuredClone(l0.survey);
    for (const g of l0.groupIds) survey.groups[g] = { ...sim.teams[g]!.aggregate!, stress: g === g1 ? 90 : 10 };
    const level = beginQuarter({ ...l0, moments: [], survey, visited: null }, sim);
    const hc = find(level, 'headcount');
    const label = hc.choices.find((c) => c.id === 'neediest')!.label;
    expect(label).toContain(sim.teams[g1]!.name);
    expect(label).not.toContain(sim.teams[g0]!.name);
    const before = sim.teams[g1]!.aggregate!.headcount;
    const r = ok(chooseDirector(level, sim, hc.id, 'neediest'));
    expect(r.sim.teams[g1]!.aggregate!.headcount).toBe(before + hc.heads!);
    expect(r.sim.teams[g0]!.aggregate!.headcount).toBe(sim.teams[g0]!.aggregate!.headcount);
  });

  // @spec DIR-HEAD-006
  it('says what placed heads will do: work a quarter for a group, a jump for a bet, and the executive noticing any held back', () => {
    const { level: l0, sim: s0 } = begun();
    const sim = fx(s0, [{ type: 'value', target: { kind: 'person', id: l0.executiveId }, field: 'trust', amount: 100 }]);
    const level = beginQuarter({ ...l0, moments: [] }, sim);
    const funded = choose(level, sim, 'bets', `fund:${JSON.stringify({ [find(level, 'bets').offers![0]!.id]: level.groupIds[1] })}`);
    const bet = funded.level.bets[0]!;
    const g = level.groupIds[0]!;
    const r = ok(chooseDirector(funded.level, funded.sim, find(level, 'headcount').id, `place:${JSON.stringify({ [g]: 2, [`bet:${bet.projectId}`]: 1 })}`));
    expect(r.reaction).toContain(`${sim.teams[g]!.name} gets 2 more people: up to ${2 * SIM.workPerPersonPerWeek * T.weeksPerQuarter} more units of work a quarter on its projects, and more stress while they settle in.`);
    expect(r.reaction).toContain(`${funded.sim.projects[bet.projectId]!.name} gets one more person, and jumps ${T.head.betSpeed} units ahead.`);
    expect(r.reaction).toMatch(/You hold the rest back\. Your executive notices\.$/);
    expect(ok(chooseDirector(level, sim, find(level, 'headcount').id, 'hold')).reaction).toBe('You hold the heads back. Your executive notices.');
  });

  // @spec DIR-HEAD-004
  it('rejects placing more heads than given, unknown groups or bets, or negative counts', () => {
    const { level, sim } = begun();
    const m = find(level, 'headcount');
    for (const bad of [{ [level.groupIds[0]!]: m.heads! + 1 }, { nope: 1 }, { 'bet:nope': 1 }, { [level.groupIds[0]!]: -1 }, { [level.groupIds[0]!]: 1.5 }]) {
      expect(chooseDirector(level, sim, m.id, `place:${JSON.stringify(bad)}`).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(chooseDirector(level, sim, m.id, 'place:{not json').ok).toBe(false);
  });
});

describe('strategy bets', () => {
  // @spec DIR-BET-001
  it('never offers two bets with the same name, nor the same peer’s twice running', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { level } = begun(seed);
      const offers = find(level, 'bets').offers!;
      expect(new Set(offers.map((o) => o.name)).size).toBe(offers.length);
      expect(new Set(offers.map((o) => o.peerId)).size).toBe(Math.min(offers.length, level.peerIds.length));
    }
  });

  // @spec DIR-BET-001
  it('offers two or three bets, each with scope, deadline, stakes and the peer it touches', () => {
    const offers = find(begun().level, 'bets').offers!;
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.length).toBeLessThanOrEqual(3);
    for (const o of offers) expect(o).toMatchObject({ id: expect.any(String), name: expect.any(String), scope: expect.any(Number), deadlineWeeks: expect.any(Number), landing: expect.any(Number), failing: expect.any(Number) });
  });

  // @spec DIR-BET-002, DIR-BET-005
  it('funds up to two bets on named groups, or none, and rejects more, unknown bets or groups', () => {
    const { level, sim } = begun();
    const m = find(level, 'bets');
    const [a, b, c] = m.offers!;
    const two = ok(chooseDirector(level, sim, m.id, `fund:${JSON.stringify({ [a!.id]: level.groupIds[0], [b!.id]: level.groupIds[1] })}`));
    expect(two.level.bets).toHaveLength(2);
    for (const bet of two.level.bets) expect(two.sim.projects[bet.projectId]).toMatchObject({ teamId: bet.groupId, status: 'active' });
    expect(ok(chooseDirector(level, sim, m.id, 'none')).level.bets).toEqual([]);
    const bad = [{ nope: level.groupIds[0] }, { [a!.id]: 'nope' }, ...(c ? [{ [a!.id]: level.groupIds[0], [b!.id]: level.groupIds[0], [c.id]: level.groupIds[0] }] : [])];
    for (const x of bad) expect(chooseDirector(level, sim, m.id, `fund:${JSON.stringify(x)}`).ok, JSON.stringify(x)).toBe(false);
  });

  const funded = () => {
    const { level, sim } = begun(6);
    const m = find(level, 'bets');
    return ok(chooseDirector(level, sim, m.id, `fund:${JSON.stringify({ [m.offers![0]!.id]: level.groupIds[1] })}`));
  };

  // @spec DIR-BET-003
  it('lands a bet completed by its deadline, and fails one overdue past the grace, cancelling it', () => {
    const raw = funded();
    // nothing else open, so only the bet moves reputation
    const f = { ...raw, level: { ...raw.level, moments: [] } };
    const bet = f.level.bets[0]!;
    const p = f.sim.projects[bet.projectId]!;
    const done = fx(f.sim, [{ type: 'value', target: { kind: 'project', id: p.id }, field: 'progress', amount: p.scope }]);
    const completed = { ...structuredClone(done), projects: { ...done.projects, [p.id]: { ...done.projects[p.id]!, status: 'completed' as const } } };
    const landed = ok(endQuarter(afterAdvanceDirector(f.level, completed).level, completed));
    // the quarter's routine review adds its own standing (DIR-QBR-012)
    expect(landed.sim.player.reputation).toBe(Math.min(100, T.review.plainReputation + f.sim.player.reputation + bet.landing));
    expect(landed.level.bets).toEqual([]);
    const late = at(f.sim, p.deadlineWeek + T.bets.grace + 1);
    const failed = ok(endQuarter(f.level, late));
    expect(failed.sim.projects[p.id]!.status).toBe('cancelled');
    expect(failed.sim.player.reputation).toBeLessThan(late.player.reputation);
    expect(failed.level.bets).toEqual([]);
  });

  // @spec DIR-BET-004
  it('slows a bet carried by a strained group, and speeds one a trusting peer backs', () => {
    const f = funded();
    const bet = f.level.bets[0]!;
    const progress = (sim: SimState) => ok(endQuarter(f.level, sim)).sim.projects[bet.projectId]!.progress;
    const plain = progress(fx(f.sim, [{ type: 'value', target: { kind: 'team', id: bet.groupId }, field: 'stress', amount: -100 }, ...(bet.peerId ? [{ type: 'value' as const, target: { kind: 'person' as const, id: bet.peerId }, field: 'trust', amount: -100 }] : [])]));
    const strained = fx(f.sim, [{ type: 'value', target: { kind: 'team', id: bet.groupId }, field: 'stress', amount: 100 }, ...(bet.peerId ? [{ type: 'value' as const, target: { kind: 'person' as const, id: bet.peerId }, field: 'trust', amount: -100 }] : [])]);
    expect(progress(strained)).toBeLessThan(plain + 1);
    if (bet.peerId) {
      const backed = fx(f.sim, [{ type: 'value', target: { kind: 'team', id: bet.groupId }, field: 'stress', amount: -100 }, { type: 'value', target: { kind: 'person', id: bet.peerId }, field: 'trust', amount: 100 }]);
      expect(progress(backed)).toBe(plain + T.bets.peerSpeed);
    }
  });
});

describe('the quarterly review', () => {
  /** A begun quarter with one of the groups' projects overdue. */
  const troubled = () => {
    const { level, sim } = begun(8);
    const p = Object.values(sim.projects).find((x) => x.teamId === level.groupIds[1] && x.status === 'active')!;
    const late = fx(sim, [{ type: 'value', target: { kind: 'project', id: p.id }, field: 'deadlineWeek', amount: sim.week - p.deadlineWeek - 1 }]);
    return { level: beginQuarter({ ...level, moments: [] }, late), sim: late, project: p.id };
  };

  // @spec DIR-QBR-001
  it('offers to tell it straight, lead with the wins or promise more, and says what the quarter held', () => {
    const { level, sim } = troubled();
    const m = find(beginQuarter({ ...level, moments: [] }, sim), 'review');
    expect(m.choices.map((c) => c.id)).toEqual(['straight', 'wins', 'promise']);
    expect(m.text).toMatch(/in trouble/);
  });

  // @spec DIR-QBR-001
  it('presents the quarter as it stands when the review is shown, counting a bet funded during it', () => {
    const { level, sim } = begunHeld();
    const before = directorView(level, sim).moments.find((x) => x.kind === 'review')!.text;
    const funded = choose(level, sim, 'bets', `fund:${JSON.stringify({ [find(level, 'bets').offers![0]!.id]: level.groupIds[0] })}`);
    const after = directorView(funded.level, funded.sim).moments.find((x) => x.kind === 'review')!.text;
    const count = (t: string) => Number(/(\d+|one) projects? on schedule/.exec(t)![1]!.replace('one', '1'));
    expect(count(after)).toBe(count(before) + 1);
  });

  // @spec DIR-QBR-005
  it('says what each way of telling the quarter does', () => {
    const { level, sim } = troubled();
    const m = find(beginQuarter({ ...level, moments: [] }, sim), 'review');
    const label = (id: string) => m.choices.find((c) => c.id === id)!.label;
    expect(label('straight')).toMatch(/trusts you more.*costs a little standing/);
    expect(label('wins')).toMatch(/standing rises now.*costs far more if it is still in trouble/);
    expect(label('promise')).toMatch(/stakes rise/);
  });

  // @spec DIR-QBR-002
  it('builds the executive’s trust when told straight, at a cost in reputation for each thing in trouble', () => {
    const { level, sim } = troubled();
    const r = choose(level, sim, 'review', 'straight');
    expect(trust(r.sim, level.executiveId)).toBe(trust(sim, level.executiveId) + T.review.straightTrust);
    expect(r.sim.player.reputation).toBeLessThan(sim.player.reputation);
  });

  // @spec DIR-QBR-003
  it('earns reputation for leading with the wins, and costs more than the truth when what was left out is still in trouble', () => {
    const { level, sim, project } = troubled();
    const spun = choose(level, sim, 'review', 'wins');
    expect(spun.sim.player.reputation).toBe(Math.min(100, sim.player.reputation + T.review.winsReputation));
    expect(spun.level.leftOut.map((x) => x.id)).toContain(project);
    const first = ok(endQuarter(spun.level, spun.sim));
    expect(first.level.leftOut.map((x) => x.id)).toContain(project);
    const caught = ok(endQuarter(first.level, at(first.sim, first.sim.week + 13)));
    const honest = ok(endQuarter(ok(endQuarter(choose(level, sim, 'review', 'straight').level, sim)).level, at(sim, sim.week + 13)));
    expect(caught.level.leftOut).toEqual([]);
    expect(trust(caught.sim, level.executiveId)).toBeLessThan(trust(honest.sim, level.executiveId));
  });

  // @spec DIR-QBR-006
  it('asks whose quarter it was when nothing is in trouble, as the quarter stands when the review is shown', () => {
    const { level: l0, sim } = begun();
    // @spec DIR-QBR-009
    // nobody earned it: no credit to give
    expect(reviewChoicesFor(l0, sim).map((c) => c.id)).toEqual(['plain', 'claim', 'promise']);
    const { level } = begunHeld();
    const quiet = directorView(level, sim).moments.find((x) => x.kind === 'review')!;
    const leads = level.groupIds.map((g) => leaderOf(sim, g)!);
    expect(quiet.choices.map((c) => c.id)).toEqual([...leads.map((id) => `credit:${id}`), 'plain', 'claim', 'promise']);
    expect(quiet.choices[0]!.label).toMatch(new RegExp(`^Credit ${sim.people[leads[0]!]!.name}’s group by name for shipping .+ \\(not credited yet\\): .*much more motivated and their group a little more, the other senior managers feel passed over a little, and your own standing rises a little$`));
    // holding up under strain earns it too
    const strained = fx(sim, [{ type: 'value', target: { kind: 'team', id: l0.groupIds[1]! }, field: 'stress', amount: 100 }]);
    expect(reviewChoicesFor(l0, strained).map((c) => c.id)).toEqual([`credit:${leaderOf(sim, l0.groupIds[1]!)}`, 'plain', 'claim', 'promise']);
    expect(reviewChoicesFor(l0, strained)[0]!.label).toContain('for holding up under strain');
    expect(quiet.choices.find((c) => c.id === 'claim')!.label).toMatch(/standing rises.*less motivated/);
    expect(chooseDirector(level, sim, quiet.id, 'straight').ok).toBe(false);
    // Once something is in trouble, the same review offers telling it straight.
    const { level: tl, sim: ts } = troubled();
    const shown = directorView(beginQuarter({ ...tl, moments: [] }, ts), ts).moments.find((x) => x.kind === 'review')!;
    expect(shown.choices.map((c) => c.id)).toEqual(['straight', 'wins', 'promise']);
  });

  // @spec DIR-QBR-008
  // @spec DIR-QBR-009
  it('credits at the next review what a group shipped, or the bet it landed, in the quarter the simulation just played', () => {
    const { level: l6, sim: s6 } = begun(6);
    const offer = find(l6, 'bets');
    const raw = ok(chooseDirector(l6, s6, offer.id, `fund:${JSON.stringify({ [offer.offers![0]!.id]: l6.groupIds[1] })}`));
    const f = { ...raw, level: { ...raw.level, moments: [] } };
    const bet = f.level.bets[0]!;
    const plain = Object.values(f.sim.projects).find((x) => x.status === 'active' && x.teamId === f.level.groupIds[0] && x.id !== bet.projectId)!;
    // the turn ends, the simulation plays the quarter: the bet's project and one other ship, and the rest stay on schedule
    const ended = ok(endQuarter(f.level, f.sim));
    const next = structuredClone(at(ended.sim, ended.sim.week + T.weeksPerQuarter));
    for (const q of Object.values(next.projects)) if (q.status === 'active') q.progress = Math.max(q.progress, q.scope - 1);
    for (const id of [bet.projectId, plain.id]) next.projects[id] = { ...next.projects[id]!, progress: next.projects[id]!.scope, status: 'completed' };
    const advanced = afterAdvanceDirector(ended.level, next).level;
    const shown = beginQuarter(advanced, next);
    const choices = reviewChoicesFor(shown, next);
    const credit = (g: string) => choices.find((c) => c.id === `credit:${leaderOf(next, g)}`)?.label;
    expect(credit(f.level.groupIds[0]!)).toContain(`for shipping ${plain.name}`);
    expect(credit(bet.groupId)).toContain(`for landing ${next.projects[bet.projectId]!.name}`);
    // and a quarter later, with nothing new shipped, the credit for that work has passed
    const later = afterAdvanceDirector(ok(endQuarter(shown, next)).level, at(next, next.week + T.weeksPerQuarter)).level;
    expect(reviewChoicesFor(later, at(next, next.week + T.weeksPerQuarter)).filter((c) => c.id.startsWith('credit:') && /shipping|landing/.test(c.label))).toEqual([]);
  });

  it('says on each credit choice when that senior manager was last credited', () => {
    const { level, sim } = begunHeld();
    const first = leaderOf(sim, level.groupIds[0]!)!;
    const credited = choose(level, sim, 'review', `credit:${first}`);
    const label = reviewChoicesFor(credited.level, credited.sim).find((c) => c.id === `credit:${first}`)!.label;
    expect(label).toContain('(last credited in quarter 1)');
    const other = leaderOf(sim, level.groupIds[1]!)!;
    expect(reviewChoicesFor(credited.level, credited.sim).find((c) => c.id === `credit:${other}`)!.label).toContain('(not credited yet)');
  });

  // @spec DIR-RECAP-010
  it('says in the quarter’s recap which group was credited, by whom, and how motivated it is; and nothing the quarter after', () => {
    const { level, sim } = begunHeld();
    const first = leaderOf(sim, level.groupIds[0]!)!;
    const credited = choose(level, sim, 'review', `credit:${first}`);
    const start = { week: level.startWeek, seniorManagers: {}, headcount: {}, trust: {}, surveyQuarter: level.survey.quarter, moved: [] };
    const recap = quarterRecap(credited.level, credited.sim, start);
    const g = directorView(credited.level, credited.sim).groups.find((x) => x.id === level.groupIds[0])!;
    expect(recap.changes.credited).toEqual({ groupId: g.id, name: g.name, lead: sim.people[first]!.name, motivation: g.motivation });
    expect(quarterRecap(choose(level, sim, 'review', 'plain').level, sim, start).changes.credited).toBeUndefined();
    expect(beginQuarter(credited.level, credited.sim).credited).toBeUndefined();
  });

  // @spec DIR-QBR-007, DIR-MOMENT-006
  it('motivates the senior manager credited and passes over the others, costs every one’s motivation when claimed, and changes nothing when a quiet review waits', () => {
    const { level, sim } = begunHeld();
    const leads = level.groupIds.map((g) => leaderOf(sim, g)!);
    const motivation = (x: SimState, id: string) => x.people[id]!.motivation;
    const [first, ...rest] = leads as [string, ...string[]];
    const credited = choose(level, sim, 'review', `credit:${first}`);
    // A lift from the player scales with their trust (SIM-EFFECT-010).
    expect(motivation(credited.sim, first)).toBeGreaterThan(motivation(sim, first));
    expect(motivation(credited.sim, first)).toBeLessThanOrEqual(motivation(sim, first) + T.review.creditMotivation);
    expect(credited.sim.people[first]!.history.at(-1)!.note).toBe('Was credited by name at the quarterly review');
    for (const id of rest) {
      expect(motivation(credited.sim, id)).toBe(Math.max(0, motivation(sim, id) - T.review.creditOthers));
      expect(credited.sim.people[id]!.history.at(-1)!.note).toBe('Heard another group credited at the quarterly review');
    }
    expect(credited.sim.player.reputation).toBe(Math.min(100, sim.player.reputation + T.review.creditReputation));
    expect(credited.reaction).toContain(sim.people[first]!.name);
    // the credited group hears it too, a little
    const group = level.groupIds[0]!;
    const groupMotivation = (x: SimState) => x.teams[group]!.aggregate!.motivation;
    expect(groupMotivation(credited.sim)).toBeGreaterThan(groupMotivation(sim));
    expect(credited.level.credited).toEqual({ groupId: group, leadId: first });
    // @spec DIR-QBR-010
    const plain = choose(level, sim, 'review', 'plain');
    for (const id of leads) expect(motivation(plain.sim, id)).toBe(motivation(sim, id));
    expect(plain.sim.player.reputation).toBe(Math.min(100, sim.player.reputation + T.review.plainReputation));
    const claimed = choose(level, sim, 'review', 'claim');
    for (const id of leads) expect(motivation(claimed.sim, id)).toBe(Math.max(0, motivation(sim, id) - T.review.claimMotivation));
    expect(claimed.sim.player.reputation).toBe(Math.min(100, sim.player.reputation + T.review.winsReputation));
    expect(claimed.level.leftOut).toEqual([]);
    expect(trust(credited.sim, level.executiveId)).toBe(trust(sim, level.executiveId));
    // Waiting: only the heads held back move the executive's trust, and nobody's motivation moves for the review.
    const others = level.moments.filter((m) => m.kind !== 'review').map((m) => ({ ...m, status: 'answered' as const }));
    const reviewOnly = { ...level, moments: [...others, ...level.moments.filter((m) => m.kind === 'review')] };
    const waited = ok(endQuarter(reviewOnly, sim));
    expect(waited.log.some((e) => e.cause.kind === 'rule' && e.cause.ruleId === 'director.review')).toBe(false);
  });

  // @spec DIR-QBR-011
  it('holds a review only with something in trouble or a choice of whose quarter it was', () => {
    const d = director(2);
    const held = (level: DirectorState, sim: SimState) => beginQuarter(level, sim).moments.some((m) => m.kind === 'review');
    expect(held(d.level, d.sim)).toBe(false);
    const all = earnedAll(d.level, d.sim).completions;
    const ids = Object.keys(all);
    expect(held({ ...d.level, completions: { [ids[0]!]: all[ids[0]!]! } }, d.sim)).toBe(false);
    expect(held({ ...d.level, completions: { [ids[0]!]: all[ids[0]!]!, [ids[1]!]: all[ids[1]!]! } }, d.sim)).toBe(true);
    expect(find(troubled().level, 'review')).toBeDefined();
  });

  // @spec DIR-QBR-012
  it('presents any other quarter as routine, crediting the one group that earned it and passing nobody over', () => {
    const d = director(2);
    const quiet = beginQuarter(d.level, d.sim);
    const plain = ok(endQuarter(quiet, d.sim));
    expect(plain.recap.routine.habits.at(-1)).toBe('The quarterly review was routine.');
    const moved = (r: typeof plain) => r.log.filter((e) => (e.cause.kind === 'action' ? e.cause.actionId : '') === 'director.review').map((e) => [e.target.kind, e.field]);
    expect(moved(plain)).toEqual([['player', 'reputation']]);
    const g = d.level.groupIds[0]!;
    const lead = leaderOf(d.sim, g)!;
    const p = Object.values(d.sim.projects).find((x) => x.teamId === g)!;
    const one = beginQuarter({ ...d.level, completions: { [p.id]: d.sim.week - T.weeksPerQuarter } }, d.sim);
    const credited = ok(endQuarter(one, d.sim));
    expect(credited.recap.routine.habits.at(-1)).toBe(`The quarterly review was routine: you credited ${d.sim.people[lead]!.name}’s group for shipping ${p.name}.`);
    expect(credited.recap.changes.credited?.groupId).toBe(g);
    for (const id of d.level.groupIds.map((x) => leaderOf(d.sim, x)!)) {
      const notes = credited.sim.people[id]!.history.filter((h) => h.week >= d.sim.week).map((h) => h.note);
      expect(notes.includes('Was credited by name at the quarterly review')).toBe(id === lead);
      expect(notes).not.toContain('Heard another group credited at the quarterly review');
    }
  });

  // @spec DIR-QBR-004
  it('raises every funded bet’s stakes when promising more', () => {
    const { level, sim } = begunHeld();
    const m = find(level, 'bets');
    const f = ok(chooseDirector(level, sim, m.id, `fund:${JSON.stringify({ [m.offers![0]!.id]: level.groupIds[0] })}`));
    const promised = choose(f.level, f.sim, 'review', 'promise');
    expect(promised.level.bets[0]!.landing).toBe(Math.round(f.level.bets[0]!.landing * T.bets.promiseFactor));
    expect(promised.sim.player.reputation).toBe(Math.min(100, f.sim.player.reputation + T.review.promiseReputation));
  });
});

describe('peers', () => {
  const asked = (seed = 3) => {
    for (let s = seed; s < seed + 40; s++) {
      const { level, sim } = begun(s);
      const m = level.moments.find((x) => x.kind === 'peerAsk');
      if (m) return { level, sim, m };
    }
    throw new Error('no peer ask in 40 seeds');
  };

  // @spec DIR-PEER-001
  it('lets the player agree, negotiate or refuse a peer’s ask', () => {
    const { level, sim, m } = asked();
    const peer = m.personId!;
    expect(m.choices.map((c) => c.id)).toEqual(['agree', 'negotiate', 'refuse']);
    // not again the next quarter
    const next = beginQuarter({ ...level, moments: [] }, { ...structuredClone(sim), week: sim.week + T.weeksPerQuarter });
    expect(next.moments.some((x) => x.kind === 'peerAsk')).toBe(false);
    const agreed = ok(chooseDirector(level, sim, m.id, 'agree')).sim;
    expect(trust(agreed, peer)).toBe(Math.min(100, trust(sim, peer) + T.peer.agreeTrust));
    expect(agreed.teams[m.groupId!]!.aggregate!.stress).toBe(Math.min(100, sim.teams[m.groupId!]!.aggregate!.stress + T.peer.askStress));
    expect(trust(ok(chooseDirector(level, sim, m.id, 'refuse')).sim, peer)).toBe(Math.max(0, trust(sim, peer) - T.peer.refuseTrust));
    const warm = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100 }]);
    const cold = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: -100 }]);
    const traded = ok(chooseDirector(level, warm, m.id, 'negotiate')).sim;
    expect(trust(traded, peer)).toBe(100);
    expect(traded.teams[m.groupId!]!.aggregate!.stress).toBe(Math.min(100, sim.teams[m.groupId!]!.aggregate!.stress + T.peer.tradeStress));
    expect(T.peer.tradeStress).toBeLessThan(T.peer.askStress);
    expect(ok(chooseDirector(level, cold, m.id, 'negotiate')).sim.teams[m.groupId!]!.aggregate!.stress).toBe(sim.teams[m.groupId!]!.aggregate!.stress);
    expect(trust(ok(chooseDirector(level, cold, m.id, 'negotiate')).sim, peer)).toBe(0);
  });

  // @spec DIR-PEER-004
  it('asks from another peer, of another group, about another thing each time', () => {
    const d = director(3);
    let level = d.level;
    let last: { peer?: string; group?: string } = {};
    const subjects = new Set<string>();
    let asks = 0;
    for (let q = 0; q < 30 && asks < 5; q++) {
      const now = { ...structuredClone(d.sim), week: d.sim.week + q * T.weeksPerQuarter };
      level = beginQuarter({ ...level, moments: [] }, now);
      const m = level.moments.find((x) => x.kind === 'peerAsk');
      if (!m) continue;
      asks++;
      if (asks > 1) expect([m.personId === last.peer, m.groupId === last.group]).toEqual([false, false]);
      last = { peer: m.personId!, group: m.groupId! };
      subjects.add(m.text.split(d.sim.teams[m.groupId!]!.name)[1]!);
    }
    expect(asks).toBe(5);
    expect(subjects.size).toBe(5);
  });

  // @spec DIR-PEER-003
  it('says a trade needs the peer’s trust, and when it falls through for lack of it', () => {
    const { level, sim, m } = asked();
    const peer = m.personId!;
    expect(m.choices.find((c) => c.id === 'negotiate')!.label).toMatch(/takes on part of it, and it works only with a peer who trusts you/);
    expect(m.choices.find((c) => c.id === 'agree')!.label).toMatch(/gets busier.*more of their trust than a trade/);
    expect(m.choices.find((c) => c.id === 'refuse')!.label).toMatch(/costs their trust/);
    const warm = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100 }]);
    const cold = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: -100 }]);
    expect(ok(chooseDirector(level, warm, m.id, 'negotiate')).reaction).toBe(`You trade what each of you can give. ${sim.teams[m.groupId!]!.name} takes on part of it.`);
    expect(ok(chooseDirector(level, cold, m.id, 'negotiate')).reaction).toBe(`${sim.people[peer]!.name} doesn't trust you enough to trade, and hears it as a no.`);
  });

  // @spec DIR-PEER-002
  it('has a distrustful peer raise it with the executive, once a period', () => {
    const { level, sim } = director(3);
    const peer = level.peerIds[0]!;
    const cold = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: -100 }]);
    const once = ok(endQuarter(level, cold));
    const plain = ok(endQuarter(level, sim));
    expect(trust(once.sim, level.executiveId)).toBe(trust(plain.sim, level.executiveId) - T.peer.escalateTrust);
    expect(once.sim.people[level.executiveId]!.history.length).toBeGreaterThan(sim.people[level.executiveId]!.history.length);
    // the same period again: no second escalation
    const twice = ok(endQuarter(once.level, once.sim));
    expect(trust(twice.sim, level.executiveId)).toBe(trust(once.sim, level.executiveId));
  });
});

describe('new senior managers', () => {
  // @spec DIR-PLAN-003
  it('lets a senior manager go at a final evaluation, then offers to promote from the group or hire, who arrives a quarter later', () => {
    const d = director(2);
    const g = d.level.groupIds[1]!;
    const held = leaderOf(d.sim, g)!;
    const level = beginQuarter({ ...d.level, heldEvaluations: [held] }, d.sim);
    const gone = choose(level, d.sim, 'finalEvaluation', 'letGo');
    expect(gone.sim.people[held]!.status).toBe('departed');
    expect(gone.level.heldEvaluations).toEqual([]);
    const next = ok(endQuarter(gone.level, gone.sim));
    const later = beginQuarter(next.level, at(next.sim, next.sim.week + 13));
    const m = find(later, 'newSenior');
    expect(m.groupId).toBe(g);
    const promoted = ok(chooseDirector(later, next.sim, m.id, 'promote'));
    expect(leaderOf(promoted.sim, g)).not.toBeNull();
    expect(promoted.sim.teams[g]!.aggregate!.skill).toBe(Math.max(0, next.sim.teams[g]!.aggregate!.skill - T.newSenior.promoteSkill));
    const hired = ok(chooseDirector(later, next.sim, m.id, 'hire'));
    expect(leaderOf(hired.sim, g)).toBeNull();
    expect(beginQuarter(hired.level, hired.sim).moments.some((x) => x.kind === 'newSenior')).toBe(false);
    expect(leaderOf(ok(endQuarter(hired.level, hired.sim)).sim, g)).not.toBeNull();
  });
});
