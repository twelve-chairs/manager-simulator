import { describe, expect, it } from 'vitest';
import {
  DIRECTOR_TUNING as T,
  afterAdvanceDirector,
  beginQuarter,
  chooseDirector,
  directorScorecard,
  directorView,
  reviewChoices as reviewChoicesFor,
  endQuarter,
  DIRECTOR_ISSUES,
  headcountGiven,
  leaderOf,
  quarterRecap,
  troubledProjects,
  type DirectorMoment,
  type DirectorState,
} from '../../../src/levels/director';
import { applyEffects, PERFORMANCE_LEVELS, percentDone, type Effect, type SimState } from '../../../src/sim';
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
/** The groups' projects all but done, so each has room to carry a bet. */
const roomy = (sim: SimState): SimState => {
  const s = structuredClone(sim);
  for (const p of Object.values(s.projects)) if (p.status === 'active') p.progress = p.scope - 1;
  return s;
};
/** A begun quarter that holds strategy bets. */
const betting = (seed = 2) => {
  const d = director(seed);
  const sim = roomy(d.sim);
  return { level: beginQuarter(d.level, sim), sim };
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

/** The same, with room in every group for a bet. */
const bettingHeld = (seed = 2) => {
  const d = director(seed);
  const sim = roomy(d.sim);
  return { level: beginQuarter(earnedAll(d.level, sim), sim), sim };
};

describe('a quarter’s moments', () => {
  // @spec DIR-MOMENT-001, DIR-MOMENT-002
  it('offers bets in a period’s first quarter, closes with the quarterly review, in order through the quarter', () => {
    const { level } = bettingHeld();
    const kinds = level.moments.map((m) => m.kind);
    expect(kinds).toContain('bets');
    expect(kinds.at(-1)).toBe('review');
    expect(level.moments.length).toBeLessThanOrEqual(T.momentCap);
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
    expect(level.moments.slice(0, 2).map((m) => m.kind)).toEqual(['finalEvaluation', 'newSenior']);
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
  const toured = (week: number, skill = 30, lost = 3) => {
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
    const headsLost = lost ? [{ week: sim.week - T.weeksPerQuarter, groupId: g, count: lost, regretted: 0, cause: 'motivation' as const }] : [];
    const first = beginQuarter({ ...d.level, headsLost, surfaced: [{ groupId: g, week }] }, sim);
    // A first telling goes to the recap (DIR-MOMENT-015); left unsettled, it comes back as the moment.
    const told = first.moments.find((m) => m.kind === 'surfaced')?.text ?? `told you ${first.heard![0]!.text}`;
    const level = first.moments.some((m) => m.kind === 'surfaced') ? first : beginQuarter({ ...first, moments: [], surfaced: [{ groupId: g, week }] }, sim);
    return { g, lead, sim, level, first, told, moment: level.moments.find((m) => m.kind === 'surfaced')! };
  };

  // @spec DIR-MOMENT-010
  it('names what the toured group raised: its most pressing trouble, else an everyday friction, some beyond its senior manager', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    // people looking around, short of the trouble its senior manager would bring (DIR-MOMENT-024)
    const a0 = d.sim.teams[g]!.aggregate!;
    const strained = fx(d.sim, [
      { type: 'value', target: { kind: 'team', id: g }, field: 'attritionRisk', amount: 45 - a0.attritionRisk },
      { type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 10 - a0.stress },
    ]);
    for (const x of Object.values(strained.projects)) if (x.teamId === g) x.progress = x.scope - 1;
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
  it('does not have a group that was just given heads say nobody has done anything about its shortage, nor speak of a promise or a request', () => {
    for (const i of DIRECTOR_ISSUES) expect(i.text).not.toMatch(/promise|request|asked for/);
    const quarters = DIRECTOR_ISSUES.map((_, q) => q * T.weeksPerQuarter);
    const week = quarters.find((w) => toured(w).told.includes('the group has been short of people'))!;
    const { g, sim, first } = toured(week);
    const raised = (l: DirectorState) => l.moments.find((m) => m.kind === 'surfaced')?.text ?? l.heard?.[0]?.text ?? '';
    const fresh = { ...first, moments: [], issues: {} };
    const given = beginQuarter({ ...fresh, headsPlaced: { [g]: sim.week - T.weeksPerQuarter }, surfaced: [{ groupId: g, week: sim.week }] }, sim);
    expect(raised(given)).not.toContain('the group has been short of people');
    // long enough ago, it can come up again
    const long = beginQuarter({ ...fresh, headsPlaced: { [g]: sim.week - T.headcountIssueRestWeeks - 1 }, surfaced: [{ groupId: g, week: sim.week }] }, sim);
    expect(raised(long)).toContain('the group has been short of people');
    // a group with nothing on that has lost nobody wants work, not people: it never says so, nor brings it back
    for (const w of quarters) expect(toured(w, 30, 0).told).not.toContain('the group has been short of people');
    const key = Object.keys(first.issues![g]!)[0]!;
    const again = (headsLost: DirectorState['headsLost']) => raised(beginQuarter({ ...first, moments: [], heard: [], headsLost, surfaced: [{ groupId: g, week: sim.week }] }, sim));
    expect(first.issues![g]![key]!.settled).toBe(false);
    expect(again(first.headsLost)).toMatch(/told you the group has been short of people.*\. They first raised it in quarter \d+\./);
    expect(again([])).not.toContain('the group has been short of people');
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
    expect(developing.moment.title).toMatch(/told you$/);
    expect(developing.moment.text).toMatch(new RegExp(`They first raised it in quarter \\d+\\. ${developing.sim.people[developing.lead]!.name} has had it since, and it isn't settled\\.$`));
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

  // @spec DIR-MOMENT-017
  it('names what is wrong in a group in trouble and fixes that: slipping work, strain, or people looking around', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const lead = leaderOf(d.sim, g)!;
    const capable = { type: 'value' as const, target: { kind: 'person' as const, id: lead }, field: 'skill', amount: 60 - d.sim.people[lead]!.skill };
    const a = d.sim.teams[g]!.aggregate!;
    const set = (field: string, now: number, to: number) => ({ type: 'value' as const, target: { kind: 'team' as const, id: g }, field, amount: to - now });
    const calm = fx(d.sim, [capable, set('stress', a.stress, 20), set('attritionRisk', a.attritionRisk, 10), set('motivation', a.motivation, 60)] as never);
    for (const p of Object.values(calm.projects)) if (p.teamId === g && p.status === 'active') p.progress = p.scope - 1;
    const trouble = (sim: typeof calm) => {
      const level = beginQuarter(d.level, sim);
      const m = level.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
      return { level, m };
    };
    const behind = structuredClone(calm);
    const p = Object.values(behind.projects).find((x) => x.teamId === g && x.status === 'active')!;
    Object.assign(p, { progress: 0, startWeek: behind.week - 10, deadlineWeek: behind.week + 4 });
    const b = trouble(behind);
    expect(b.m.text).toContain(`falling behind on ${p.name}`);
    const coached = ok(chooseDirector(b.level, behind, b.m.id, 'coach'));
    expect(coached.sim.projects[p.id]!.progress).toBe(Math.round(p.scope * T.trouble.coachFix * T.trouble.paceShare));
    expect(coached.sim.teams[g]!.aggregate!.stress).toBe(20);
    expect(coached.reaction).toContain(`${p.name} gains ground.`);
    const nearly = structuredClone(behind);
    nearly.projects[p.id]!.progress = p.scope - 2;
    const n = ok(chooseDirector(b.level, { ...nearly, projects: { ...nearly.projects, [p.id]: { ...nearly.projects[p.id]!, deadlineWeek: nearly.week - 1 } } }, b.m.id, 'decide'));
    expect(n.sim.projects[p.id]!.progress).toBe(p.scope - 1);
    const leaving = structuredClone(calm);
    leaving.teams[g]!.aggregate!.attritionRisk = 80;
    const l = trouble(leaving);
    expect(l.m.text).toContain('started looking around');
    const settled = ok(chooseDirector(l.level, leaving, l.m.id, 'decide'));
    expect(settled.sim.teams[g]!.aggregate).toMatchObject({ attritionRisk: 80 - T.trouble.decideFix, motivation: 60 + Math.round(T.trouble.decideFix / 2), stress: 20 });
  });

  // @spec DIR-MOMENT-018
  it('rests a trouble the player answered for a quarter, then says what was tried', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const sim = fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }]);
    for (const x of Object.values(sim.projects)) if (x.teamId === g) x.progress = x.scope - 1;
    const first = beginQuarter(d.level, sim);
    const m = first.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(m.title).not.toContain('again');
    const answered = ok(chooseDirector(first, sim, m.id, 'coach')).level;
    const next = (quarters: number, level = answered) => {
      const later = structuredClone(at(sim, sim.week + 13 * quarters));
      for (const x of Object.values(later.projects)) if (x.teamId === g) Object.assign(x, { deadlineWeek: later.week + 50, startWeek: later.week });
      return beginQuarter({ ...level, moments: [] }, later).moments.find((x) => x.kind === 'trouble' && x.groupId === g);
    };
    expect(next(1)).toBeUndefined();
    expect(next(1, first)).toBeDefined();
    expect(next(2)!.title).toMatch(/ is in trouble again$/);
    expect(next(2)!.text).toContain("Last time, in quarter 1, you coached them through it, and it wasn't enough.");
  });

  // @spec DIR-MOMENT-024
  it('has the tour raise something else of a group whose senior manager brings its trouble, or whose trouble is resting', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const p = Object.values(d.sim.projects).find((x) => x.teamId === g && x.status === 'active')!;
    // the group's one project slipping, and its people also strained
    const behind = (week: number) => {
      const s = structuredClone(at(d.sim, week));
      for (const x of Object.values(s.projects)) if (x.teamId === g && x.id !== p.id) x.status = 'completed';
      Object.assign(s.projects[p.id]!, { startWeek: s.week - 10, deadlineWeek: s.week + 10, progress: Math.round(p.scope * 0.3) });
      return fx(s, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }]);
    };
    const sim = behind(d.sim.week);
    const surfaced = (l: DirectorState) => l.moments.find((m) => m.kind === 'surfaced' && m.groupId === g);
    // brought as a trouble the same quarter, the slipping project is not the tour's to raise as well
    const both = beginQuarter({ ...d.level, surfaced: [{ groupId: g, week: sim.week }] }, sim);
    const trouble = both.moments.find((m) => m.kind === 'trouble' && m.groupId === g)!;
    expect(trouble.trouble).toBe('behind');
    // one moment about the group, not two: the tour's word, the group's next most pressing trouble, goes to the recap
    expect(surfaced(both)).toBeUndefined();
    expect(both.heard!.map((h) => h.text)).toEqual(['the group is stretched across more work than it can carry']);
    // answered, it rests a quarter, and the tour does not bring it back meanwhile
    const answered = ok(chooseDirector(both, sim, trouble.id, 'coach')).level;
    const next = behind(sim.week + T.weeksPerQuarter);
    const resting = beginQuarter({ ...answered, moments: [], surfaced: [{ groupId: g, week: next.week }] }, next);
    expect(resting.moments.some((m) => m.kind === 'trouble' && m.groupId === g)).toBe(false);
    // resting, the trouble is passed over and the tour raises the group's next most pressing trouble as a moment
    expect(surfaced(resting)!.text).toContain('stretched across more work than it can carry');
    expect(surfaced(resting)!.text).not.toContain(p.name);
  });

  // @spec DIR-MOMENT-021
  it('says, when a group falls behind again, how far each late project has moved since the last answer', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const p = Object.values(d.sim.projects).find((x) => x.teamId === g && x.status === 'active')!;
    const behind = (sim: SimState, share: number) => {
      const s = structuredClone(sim);
      for (const x of Object.values(s.projects)) if (x.teamId === g && x.id !== p.id) x.status = 'completed';
      Object.assign(s.projects[p.id]!, { startWeek: s.week - 10, deadlineWeek: s.week + 10, progress: Math.round(p.scope * share) });
      return s;
    };
    const sim = behind(d.sim, 0.4);
    const first = beginQuarter(d.level, sim);
    const m = first.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(m.trouble).toBe('behind');
    const answered = ok(chooseDirector(first, sim, m.id, 'coach')).level;
    const later = behind(at(sim, sim.week + 26), 0.45);
    const again = beginQuarter({ ...answered, moments: [] }, later).moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    const was = percentDone(sim.projects[p.id]!);
    const now = percentDone(later.projects[p.id]!);
    expect(again.text.endsWith(`${p.name} has gone from ${was}% to ${now}% done since.`)).toBe(true);
    // the first time, there is nothing to compare
    expect(m.text).not.toContain('done since');
  });

  // @spec DIR-MOMENT-023
  it('passes a trouble about work falling behind once none of the group’s work is behind', async () => {
    const { directorLevel } = await import('../../../src/levels/director');
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const p = Object.values(d.sim.projects).find((x) => x.teamId === g && x.status === 'active')!;
    const s = structuredClone(d.sim);
    for (const x of Object.values(s.projects)) if (x.teamId === g && x.id !== p.id) x.status = 'completed';
    Object.assign(s.projects[p.id]!, { startWeek: s.week - 10, deadlineWeek: s.week + 10, progress: Math.round(p.scope * 0.4) });
    const level = beginQuarter(d.level, s);
    const m = level.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(m.trouble).toBe('behind');
    const open = (at: SimState) => directorLevel.moments(level, at).find((x) => x.id === m.id)!.open;
    expect(open(s)).toBe(true);
    // a choice earlier in the quarter brings the work back on schedule: the trouble passes
    const caughtUp = structuredClone(s);
    caughtUp.projects[p.id]!.progress = Math.round(p.scope * 0.6);
    expect(open(caughtUp)).toBe(false);
  });

  // @spec DIR-MOMENT-022
  it('asks to re-plan or stop a project far past its date, in place of coaching, and does what each says', () => {
    const d = director(4);
    const g = d.level.groupIds[1]!;
    const p = Object.values(d.sim.projects).find((x) => x.teamId === g && x.status === 'active')!;
    const late = (start: number, share: number) => {
      const s = structuredClone(d.sim);
      for (const x of Object.values(s.projects)) if (x.teamId === g && x.id !== p.id) x.status = 'completed';
      Object.assign(s.projects[p.id]!, { startWeek: s.week - start, deadlineWeek: s.week + 10, progress: Math.round(p.scope * share) });
      return s;
    };
    // under the ceiling: lands 5 weeks late, coaching as before
    const near = late(10, 0.4);
    const nearM = beginQuarter(d.level, near).moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(nearM.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
    // far over it: at a tenth done in 40 weeks, it lands 350 weeks late
    const sim = late(40, 0.1);
    const level = beginQuarter(d.level, sim);
    const m = level.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(m.choices.map((c) => c.id)).toEqual(['replan', 'stop', 'decide', 'replace']);
    expect(m.choices[0]!.label).toContain(p.name);
    const t = T.trouble;
    const q = sim.projects[p.id]!;
    const replanned = ok(chooseDirector(level, sim, m.id, 'replan'));
    const r = replanned.sim.projects[p.id]!;
    expect(r.scope).toBe(q.progress + Math.max(1, Math.round((q.progress / 40) * t.replanTo)));
    expect(r.deadlineWeek).toBe(q.deadlineWeek);
    expect(replanned.level.replanned).toContain(p.id);
    expect(r.status).toBe('active');
    expect(replanned.sim.player.reputation).toBe(sim.player.reputation - t.replanReputation);
    expect(replanned.level.troubles?.[g]).toMatchObject({ kind: 'behind', answer: 'replan' });
    expect(replanned.reaction).toContain(p.name);
    const stopped = ok(chooseDirector(level, sim, m.id, 'stop'));
    expect(stopped.sim.projects[p.id]!.status).toBe('cancelled');
    expect(stopped.sim.player.reputation).toBe(sim.player.reputation - t.stopReputation);
    expect(stopped.sim.teams[g]!.aggregate!.stress).toBe(Math.max(0, sim.teams[g]!.aggregate!.stress - t.decideFix));
    expect(stopped.reaction).toContain(p.name);
    // a re-plan's return says so
    const later = structuredClone(at(sim, sim.week + 26));
    Object.assign(later.projects[p.id]!, { startWeek: later.week - 10, deadlineWeek: later.week + 10, progress: Math.round(p.scope * 0.4) });
    const again = beginQuarter({ ...replanned.level, moments: [] }, later).moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    expect(again.text).toContain('you re-planned it, and it wasn’t enough'.replace('’', "'"));
  });

  // @spec DIR-MOMENT-020
  it('offers to pair a senior manager with a capable peer, in place of coaching, when coaching did not take', () => {
    const d = director(4);
    const [g0, g, g2] = [d.level.groupIds[0]!, d.level.groupIds[1]!, d.level.groupIds[2]!];
    const [peer, lead, other] = [leaderOf(d.sim, g0)!, leaderOf(d.sim, g)!, leaderOf(d.sim, g2)!];
    const skilled = (sim: typeof d.sim, skills: [string, number][]) => fx(sim, skills.map(([id, to]) => ({ type: 'value' as const, target: { kind: 'person' as const, id }, field: 'skill' as const, amount: to - sim.people[id]!.skill })));
    const sim = skilled(fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100 }]), [[lead, 10], [peer, 75], [other, 50]]);
    for (const x of Object.values(sim.projects)) if (x.teamId === g) x.progress = x.scope - 1;
    const first = beginQuarter(d.level, sim);
    const m = first.moments.find((x) => x.kind === 'trouble' && x.groupId === g)!;
    const again = (answer: string, base = sim) => {
      const answered = ok(chooseDirector(first, base, m.id, answer)).level;
      const later = structuredClone(at(base, base.week + 26));
      for (const x of Object.values(later.projects)) if (x.teamId === g) Object.assign(x, { deadlineWeek: later.week + 50, startWeek: later.week });
      const level = beginQuarter({ ...answered, moments: [] }, later);
      return { level, later, m: level.moments.find((x) => x.kind === 'trouble' && x.groupId === g)! };
    };
    const coached = again('coach');
    expect(coached.m.choices.map((c) => c.id)).toEqual(['pair', 'decide', 'replace']);
    expect(coached.m.mentorId).toBe(peer);
    expect(coached.m.choices[0]!.label).toContain(coached.later.people[peer]!.name);
    const paired = ok(chooseDirector(coached.level, coached.later, coached.m.id, 'pair'));
    // worked through as a capable senior manager would, though theirs is struggling, and they learn more than from coaching
    expect(paired.sim.teams[g]!.aggregate!.stress).toBe(coached.later.teams[g]!.aggregate!.stress - T.trouble.coachFix);
    expect(paired.sim.people[lead]!.skill).toBe(coached.later.people[lead]!.skill + T.trouble.pairGrowth);
    expect(paired.sim.teams[g0]!.aggregate!.stress).toBe(coached.later.teams[g0]!.aggregate!.stress + T.trouble.pairStress);
    expect(paired.reaction).toContain(`${coached.later.people[peer]!.name} sits with ${coached.later.people[lead]!.name}`);
    // after deciding, with no capable peer, or under a capable senior manager whom coaching does fix, coaching is offered as before
    expect(again('decide').m.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
    expect(again('coach', skilled(sim, [[peer, 10], [other, 10]])).m.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
    expect(again('coach', skilled(sim, [[lead, 50]])).m.choices.map((c) => c.id)).toEqual(['coach', 'decide', 'replace']);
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

  // @spec DIR-MOMENT-004, DIR-RECAP-002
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

  // @spec DIR-MOMENT-006
  it('lets an unanswered quarter wait: no bet funded, and nothing left open', () => {
    const { level, sim } = begunHeld();
    const r = ok(endQuarter(level, sim));
    expect(r.level.moments.every((m) => m.status !== 'open')).toBe(true);
    expect(r.level.bets).toEqual([]);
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
  });

});

describe('strategy bets', () => {
  // @spec DIR-BET-001
  it('never offers two bets with the same name, nor the same peer’s twice running', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { level } = betting(seed);
      const offers = find(level, 'bets').offers!;
      expect(new Set(offers.map((o) => o.name)).size).toBe(offers.length);
      expect(new Set(offers.map((o) => o.peerId)).size).toBe(Math.min(offers.length, level.peerIds.length));
    }
  });

  // @spec DIR-BET-001
  it('sizes bets for one group after another, and names none after work offered at headcount planning', () => {
    let spread = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const d = director(seed);
      const sim = roomy(d.sim);
      // room to spare, so senior managers offer to take on work
      for (const p of Object.values(sim.projects)) if (p.teamId === d.level.groupIds[0]) p.status = 'cancelled';
      const level = beginQuarter(d.level, sim);
      const offers = find(level, 'bets').offers!;
      const asked = [...level.moments.flatMap((m) => m.asks ?? []), ...(level.routineAsks ?? [])].flatMap((a) => (a.project ? [a.project] : []));
      expect(asked.length).toBeGreaterThan(0);
      for (const o of offers) {
        expect(asked).not.toContain(o.name);
        expect(o.scope).toBeLessThanOrEqual(o.deadlineWeeks * T.bets.scopePerWeek[1]);
        expect(o.scope).toBeGreaterThanOrEqual(o.deadlineWeeks * T.bets.leastPerWeek);
      }
      const paces = offers.map((o) => o.scope / o.deadlineWeeks);
      if (Math.max(...paces) > 1.3 * Math.min(...paces)) spread++;
    }
    expect(spread).toBeGreaterThan(5);
  });

  // @spec DIR-BET-001
  it('offers two or three bets, each with scope, deadline, stakes and the peer it touches', () => {
    const offers = find(betting().level, 'bets').offers!;
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.length).toBeLessThanOrEqual(3);
    for (const o of offers) expect(o).toMatchObject({ id: expect.any(String), name: expect.any(String), scope: expect.any(Number), deadlineWeeks: expect.any(Number), landing: expect.any(Number), failing: expect.any(Number) });
  });

  // @spec DIR-BET-002, DIR-BET-005
  it('funds up to two bets on named groups, or none, and rejects more, unknown bets or groups', () => {
    const { level, sim } = betting();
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
    const { level, sim } = betting(6);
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
    const { level, sim, project } = troubled();
    const m = find(beginQuarter({ ...level, moments: [] }, sim), 'review');
    expect(m.choices.map((c) => c.id)).toEqual(['straight', 'wins', 'promise']);
    expect(m.text).toMatch(/in trouble/);
    expect(reviewChoicesFor(level, sim).map((c) => c.id)).toEqual(['straight', `time:${project}`, 'wins', 'promise']);
  });

  // @spec DIR-QBR-001
  it('presents the quarter as it stands when the review is shown, counting a bet funded during it', () => {
    const { level, sim } = bettingHeld();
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

  // @spec DIR-QBR-002
  it('costs the executive’s trust when work whose dates were stood by is still in trouble a quarter on, once, and nothing when it came back', () => {
    const { level, sim, project } = troubled();
    const stood = choose(level, sim, 'review', 'straight');
    const first = ok(endQuarter(stood.level, stood.sim));
    expect(first.level.stoodBy).toEqual([{ id: project, week: sim.week }]);
    const later = at(first.sim, first.sim.week + 13);
    const missed = ok(endQuarter(first.level, later));
    const back = structuredClone(later);
    Object.assign(back.projects[project]!, { status: 'completed', progress: back.projects[project]!.scope });
    const kept = ok(endQuarter(first.level, back));
    const note = `Was told ${sim.projects[project]!.name} would be back on its dates, and it wasn’t`;
    const told = (r: { sim: typeof sim }) => r.sim.people[level.executiveId]!.history.filter((h) => h.note === note).length;
    expect([told(first), told(missed), told(kept)]).toEqual([0, 1, 0]);
    expect(trust(missed.sim, level.executiveId)).toBeLessThan(trust(kept.sim, level.executiveId));
    expect(missed.level.stoodBy).toEqual([]);
    // left waiting, it is told straight and the dates are stood by too
    expect(ok(endQuarter(level, sim)).level.stoodBy).toEqual([{ id: project, week: sim.week }]);
  });

  // @spec DIR-QBR-013
  it('gives the project furthest behind another quarter, once, at a cost in trust and standing, and no longer counts it as on time', () => {
    const { level, sim, project } = troubled();
    const r = choose(level, sim, 'review', `time:${project}`);
    expect(r.sim.projects[project]!.deadlineWeek).toBe(sim.projects[project]!.deadlineWeek + T.review.timeWeeks);
    expect(trust(r.sim, level.executiveId)).toBe(trust(sim, level.executiveId) - T.review.timeTrust);
    expect(r.sim.player.reputation).toBe(sim.player.reputation - T.review.timeReputation - T.review.troubleReputation);
    expect(r.level.moreTime).toEqual([project]);
    const asked = { ...level, moreTime: [project] };
    expect(reviewChoicesFor(asked, sim).map((c) => c.id)).toEqual(['straight', 'wins', 'promise']);
    const w = sim.week - 1;
    const done = { ...sim, projects: { ...sim.projects, [project]: { ...sim.projects[project]!, status: 'completed' as const, deadlineWeek: w + 5 } } };
    const onTime = (l: typeof level) => directorScorecard({ ...l, completions: { [project]: w } }, done).strategic.projectsOnTime;
    expect([onTime(level), onTime(asked)]).toEqual([1, 0]);
    const bet = { projectId: project, groupId: level.groupIds[1]!, landing: 10, failing: 8 } as never;
    const withBet = { ...level, bets: [bet] };
    expect(reviewChoicesFor(withBet, sim)[1]!.label).toContain('and lands for half as much');
    expect(choose(withBet, sim, 'review', `time:${project}`).level.bets[0]!.landing).toBe(5);
  });

  // @spec DIR-QBR-004
  it('leaves the trouble out when promising more', () => {
    const { level, sim, project } = troubled();
    expect(choose(level, sim, 'review', 'promise').level.leftOut.map((x) => x.id)).toContain(project);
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
    const { level: tl, sim: ts, project } = troubled();
    const shown = directorView(beginQuarter({ ...tl, moments: [] }, ts), ts).moments.find((x) => x.kind === 'review')!;
    expect(shown.choices.map((c) => c.id)).toEqual(['straight', `time:${project}`, 'wins', 'promise']);
    // @spec DIR-QBR-014
    const p = ts.projects[project]!;
    expect(shown.text).toContain(` ${p.name} (${ts.teams[p.teamId]!.name}): ${percentDone(p)}% done, overdue`);
  });

  // @spec DIR-QBR-008
  // @spec DIR-QBR-009
  it('credits at the next review what a group shipped, or the bet it landed, in the quarter the simulation just played', () => {
    const { level: l6, sim: s6 } = betting(6);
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
    const overdue = structuredClone(next);
    overdue.projects[bet.projectId]!.deadlineWeek = advanced.completions[bet.projectId]! - 1;
    expect(reviewChoicesFor(shown, overdue).find((c) => c.id === `credit:${leaderOf(overdue, bet.groupId)}`)?.label).toContain(`for shipping ${next.projects[bet.projectId]!.name}, too late for the bet to land`);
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

  // @spec DIR-QBR-015
  it('does not ask about the same trouble two quarters running: it holds the review again when something new is in trouble, or two quarters on', () => {
    const { level, sim, project } = troubled();
    expect(level.moments.some((m) => m.kind === 'review')).toBe(true);
    expect(level.reviewed).toEqual({ week: sim.week, troubled: troubledProjects(level, sim) });
    const held = (l: DirectorState, x: SimState) => beginQuarter({ ...l, moments: [] }, x).moments.some((m) => m.kind === 'review');
    // a quarter on, every project's plan moved with the clock, so nothing else falls behind on its own
    const on = (weeks: number) => {
      const x = { ...structuredClone(sim), week: sim.week + weeks };
      for (const q of Object.values(x.projects)) Object.assign(q, { startWeek: q.startWeek + weeks, deadlineWeek: q.deadlineWeek + weeks });
      return x;
    };
    const next = on(T.weeksPerQuarter);
    // the same project still in trouble a quarter on: no review
    expect(troubledProjects(level, next)).toContain(project);
    expect(held(level, next), 'the same trouble, a quarter on').toBe(false);
    // something newly in trouble: a review
    const other = Object.values(next.projects).find((x) => x.status === 'active' && level.groupIds.includes(x.teamId) && !troubledProjects(level, next).includes(x.id))!;
    const worse = fx(next, [{ type: 'value', target: { kind: 'project', id: other.id }, field: 'deadlineWeek', amount: next.week - other.deadlineWeek - 1 }]);
    expect(held(level, worse), 'something new in trouble').toBe(true);
    // the same trouble two quarters on: a review
    expect(held(level, on(T.review.repeatQuarters * T.weeksPerQuarter)), 'two quarters on').toBe(true);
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
    const { level, sim } = bettingHeld();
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
    // nor the quarter after: an ask rests `peerAskRestQuarters` quarters
    const after = beginQuarter({ ...level, moments: [] }, { ...structuredClone(sim), week: sim.week + T.weeksPerQuarter * T.peerAskRestQuarters });
    expect(after.moments.some((x) => x.kind === 'peerAsk')).toBe(false);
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

  // @spec DIR-PEER-005
  it('earns no trust for a second trade running with the same peer, and says so before and after', () => {
    const { level, sim, m } = asked();
    const peer = m.personId!;
    const warm = fx(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100 }]);
    const first = ok(chooseDirector(level, warm, m.id, 'negotiate'));
    expect(first.level.tradedLast).toEqual({ [peer]: true });
    // their next ask: the choice says so, and the trade earns nothing
    const next = { ...first.level, moments: first.level.moments.map((x) => (x.id === m.id ? { ...x, status: 'open' as const } : x)) };
    let nextDraft: (typeof m) | undefined;
    for (let q = 1; q < 30 && !nextDraft; q++) {
      const later = beginQuarter({ ...first.level, moments: [], peerIds: [peer], lastPeerAsk: undefined }, { ...structuredClone(warm), week: warm.week + q * T.weeksPerQuarter });
      nextDraft = later.moments.find((x) => x.kind === 'peerAsk');
    }
    expect(nextDraft!.choices.find((c) => c.id === 'negotiate')!.label).toMatch(/you traded last time they asked, and a second trade running earns none of their trust$/);
    const second = ok(chooseDirector(next, warm, m.id, 'negotiate'));
    expect(second.sim.people[peer]!.trust).toBe(warm.people[peer]!.trust);
    expect(second.reaction).toMatch(/wanted a plain yes this time\.$/);
    // agreeing in between resets it
    const agreed = ok(chooseDirector(next, warm, m.id, 'agree'));
    expect(agreed.level.tradedLast).toEqual({ [peer]: false });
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
