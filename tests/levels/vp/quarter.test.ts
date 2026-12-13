import { waitMoments } from '../../../src/levels/vp/moments';
import { priorityFit } from '../../../src/levels/vp/leads';
import { describe, expect, it } from 'vitest';
import { band, LINE_TUNING, lineManagerLevel } from '../../../src/levels/line-manager';
import { seniorManagerLevel } from '../../../src/levels/senior-manager';
import { directorLevel } from '../../../src/levels/director';
import { knownRatings, leaderOf, sustained } from '../../../src/levels/org';
import {
  VP_LEVEL,
  VP_TUNING as T,
  afterAdvanceVp,
  headsLostLastQuarter,
  assessVp,
  beginQuarter,
  chooseVp,
  endQuarter,
  goalStatus,
  makeCut,
  plannedHeads,
  quitLastQuarter,
  reviewDue,
  spreadYear,
  vpLevel,
  vpScorecard,
  vpView,
  type VpMoment,
  type VpRecap,
  type VpState,
} from '../../../src/levels/vp';
import { apply as applyCommand, newRun, type Dependencies, type Run } from '../../../src/loop';
import { conductReview } from '../../../src/review';
import { TUNING as SIM, applyEffects, attritionRiskOf, type ChangeLogEntry, type SimState } from '../../../src/sim';
import { CONTENT } from '../../loop/fixtures';
import { realContent } from '../../balance/harness';
import { vp } from './fixtures';

const RULE = { kind: 'rule', ruleId: 'test' } as const;
const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const at = (sim: SimState, week: number): SimState => ({ ...structuredClone(sim), week });
const set = (sim: SimState, effects: Parameters<typeof applyEffects>[1]) => {
  const r = applyEffects(sim, effects);
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};
const divisions = (level: VpState, sim: SimState) => level.divisionIds.map((g) => sim.teams[g]!.aggregate!);
const leads = (level: VpState, sim: SimState) => level.divisionIds.map((g) => leaderOf(sim, g)!);
/** A level with one open moment of a kind, offering the given choices. */
const withMoment = (level: VpState, m: Partial<VpMoment> & Pick<VpMoment, 'kind'>, choices: string[]): VpState => ({
  ...level,
  moments: [{ id: 'm1', week: 1, day: 0, time: 'morning', title: m.kind, text: '', status: 'open', choices: choices.map((id) => ({ id, label: id })), ...m }],
});

/** A division's projects complete in the quarter just played, for the first n divisions (VP-HANDS-005). */
const shippedBy = (level: VpState, sim: SimState, n: number): VpState => {
  const completions: Record<string, number> = {};
  for (const g of level.divisionIds.slice(0, n)) completions[Object.values(sim.projects).find((p) => p.teamId === g)!.id] = sim.week - T.weeksPerQuarter;
  return { ...level, completions };
};
/** A begun quarter that holds an all-hands: every division shipped, so whose work to name is a question (VP-HANDS-008). */
const begunHeld = (seed: number) => {
  const { level, sim } = vp(seed);
  return { level: beginQuarter(shippedBy(level, sim, 9), sim), sim };
};

describe('a quarter’s moments', () => {
  // @spec VP-MOMENT-001, VP-MOMENT-002
  it('opens the first quarter with annual planning and the company priority, and closes with the all-hands when it holds one', () => {
    const { level, sim } = vp(3);
    const begun = begunHeld(3).level;
    const kinds = begun.moments.map((m) => m.kind);
    expect(kinds[0]).toBe('planning');
    expect(kinds).toContain('priority');
    expect(kinds.at(-1)).toBe('allHands');
    expect(begun.moments.length).toBeLessThanOrEqual(T.momentCap);
    expect(begun.moments[0]).toMatchObject({ week: 0 });
    expect(begun.moments.at(-1)).toMatchObject({ week: 12, day: 4 });
    const slots = begun.moments.map((m) => m.week * 15 + m.day * 3 + (m.time === 'afternoon' ? 1 : 0));
    expect([...slots].sort((a, b) => a - b)).toEqual(slots);
    // The second quarter opens neither a year nor a half.
    const second = beginQuarter(level, at(sim, sim.week + 13)).moments.map((m) => m.kind);
    expect(second).not.toContain('planning');
    expect(second).not.toContain('priority');
  });

  // @spec VP-MOMENT-003
  it('applies a choice at once and closes the moment, and refuses a closed moment or an unoffered choice', () => {
    const { level: begun, sim } = begunHeld(3);
    const hands = begun.moments.at(-1)!;
    const r = ok(chooseVp(begun, sim, hands.id, 'short'));
    expect(r.level.moments.at(-1)!.status).toBe('answered');
    expect(chooseVp(r.level, r.sim, hands.id, 'short').ok).toBe(false);
    expect(chooseVp(begun, sim, hands.id, 'shout').ok).toBe(false);
    expect(chooseVp(begun, sim, 'nope', 'short').ok).toBe(false);
  });

  // @spec VP-MOMENT-004
  it('answers moments left waiting as waiting means: the plan asked for, the priority spread, the cut across, the all-hands short', () => {
    const { level, sim } = vp(3);
    const begun = beginQuarter(level, sim);
    const r = ok(endQuarter(begun, sim));
    expect(r.level.moments.every((m) => m.status === 'waited')).toBe(true);
    expect(r.level.year).toMatchObject({ given: plannedHeads(begun, sim) + T.planning.functionFirst, askedMore: false });
    expect(r.level.priority).toMatchObject({ spreadSlow: expect.any(Number) });
    expect(r.level.priority!.spreadSlow).toBeGreaterThan(0);
    expect(r.level.told).toBeNull();
  });
});

describe('VP situations', () => {
  // @spec VP-MOMENT-008
  it('brings each VP situation back no sooner than three years on', () => {
    for (const s of realContent().filter((x) => x.levels.includes('vp'))) expect(s.once === true || (s.cooldownWeeks ?? 0) >= 156, s.id).toBe(true);
  });

  // @spec VP-MOMENT-005
  it('has VP situations, and none that lowers a division’s headcount', () => {
    const situations = realContent().filter((x) => x.levels.includes('vp'));
    expect(situations.length).toBeGreaterThan(0);
    for (const s of situations) {
      for (const c of s.choices) for (const o of c.outcomes) for (const e of o.effects as { type: string; field?: string; amount?: number }[]) expect(e.type === 'value' && e.field === 'headcount' && (e.amount ?? 0) < 0, s.id).toBe(false);
    }
  });
});

describe('annual planning', () => {
  const planning = (seed: number) => {
    const { level, sim } = vp(seed);
    const begun = beginQuarter(level, sim);
    return { level: begun, sim, m: begun.moments.find((m) => m.kind === 'planning')! };
  };

  // @spec VP-BUDGET-001, VP-BUDGET-002
  it('shows the planned heads, more with the CEO’s trust and reputation, and asking for them gives that, more with the function first', () => {
    const { level, sim, m } = planning(4);
    expect(m.planned).toBe(plannedHeads(level, sim));
    expect(m.choices.map((c) => c.id)).toEqual(['plan', 'more', 'give']);
    const trusted = set(sim, [{ type: 'value', target: { kind: 'person', id: level.ceoId }, field: 'trust', amount: 30, cause: RULE }]);
    expect(plannedHeads(level, trusted)).toBeGreaterThan(plannedHeads(level, sim));
    expect(ok(chooseVp(level, sim, m.id, 'plan')).level.year!.given).toBe(m.planned! + T.planning.functionFirst);
    const company = { ...level, habits: { ...level.habits, firstTeam: 'leadership' as const } };
    expect(ok(chooseVp(company, sim, m.id, 'plan')).level.year!.given).toBe(m.planned);
  });

  // @spec VP-BUDGET-006
  it('opens a later year’s card with what the last planning gave, and whether the player asked for more', () => {
    const { level, sim } = vp(4);
    expect(planning(4).m.text).toMatch(/^The leadership team divides/);
    const year = { quarter: 1, given: 12, arrived: 12, due: [], askedMore: false };
    const plain = beginQuarter({ ...level, year }, sim).moments.find((m) => m.kind === 'planning')!;
    expect(plain.text).toMatch(/^Last year's planning gave the function 12 heads\. The leadership team divides/);
    const more = beginQuarter({ ...level, year: { ...year, given: 1, askedMore: true } }, sim).moments.find((m) => m.kind === 'planning')!;
    expect(more.text).toMatch(/^Last year's planning gave the function 1 head, after you asked for more than the plan needed\. The leadership/);
  });

  // @spec VP-BUDGET-003
  it('gives more heads for asking more only when the CEO trusts the player, costs every peer’s trust, and remembers the ask', () => {
    const { level, sim, m } = planning(4);
    const low = set(sim, [{ type: 'value', target: { kind: 'person', id: level.ceoId }, field: 'trust', amount: -100, cause: RULE }]);
    const high = set(sim, [{ type: 'value', target: { kind: 'person', id: level.ceoId }, field: 'trust', amount: 100, cause: RULE }]);
    const withLow = { ...level, moments: level.moments.map((x) => (x.id === m.id ? { ...x, planned: 8 } : x)) };
    expect(ok(chooseVp(withLow, low, m.id, 'more')).level.year!.given).toBe(8);
    const r = ok(chooseVp(withLow, high, m.id, 'more'));
    expect(r.level.year).toMatchObject({ given: 8 + T.planning.more, askedMore: true });
    for (const peer of level.peerIds) expect(r.sim.people[peer]!.trust).toBe(Math.max(0, high.people[peer]!.trust - T.planning.morePeerTrust));
  });

  // @spec VP-BUDGET-003
  it('costs the CEO’s trust and reputation at the year’s end when the player asked for more and a priority that year failed', () => {
    const { level, sim } = vp(4);
    const year = { quarter: 1, given: 10, arrived: 10, due: [], askedMore: true };
    const failed = { ...level, year, priorityResults: [{ week: sim.week + 13, projectId: 'pp1', landed: false }] };
    const end = at(sim, sim.week + 4 * 13);
    const r = afterAdvanceVp(failed, end);
    const ceo = r.sim.people[level.ceoId]!;
    expect(ceo.history.at(-1)?.note).toBe('Remembered you asked for more than you delivered');
    expect(afterAdvanceVp(failed, at(sim, sim.week + 3 * 13)).sim.people[level.ceoId]!.history.some((h) => h.note === 'Remembered you asked for more than you delivered')).toBe(false);
    const fine = afterAdvanceVp({ ...failed, priorityResults: [{ week: sim.week + 13, projectId: 'pp1', landed: true }] }, end);
    expect(fine.sim.people[level.ceoId]!.history.some((h) => h.note === 'Remembered you asked for more than you delivered')).toBe(false);
    expect(r.sim.player.reputation).toBeLessThan(fine.sim.player.reputation);
  });

  // @spec VP-BUDGET-004
  it('gives fewer heads for giving to a peer, and earns that peer’s and the CEO’s trust', () => {
    const { level, sim, m } = planning(4);
    const r = ok(chooseVp(level, sim, m.id, 'give'));
    expect(r.level.year!.given).toBe(Math.max(0, m.planned! - T.planning.give));
    expect(r.sim.people[m.personId!]!.trust).toBeGreaterThan(sim.people[m.personId!]!.trust);
    expect(r.sim.people[level.ceoId]!.trust).toBeGreaterThanOrEqual(sim.people[level.ceoId]!.trust);
  });

  // @spec VP-BUDGET-005, VP-DRIFT-005
  it('spreads the year’s heads over four quarters, earliest first, and adds each quarter’s to the most stressed division', () => {
    expect(spreadYear(10)).toEqual([3, 3, 2, 2]);
    expect(spreadYear(3)).toEqual([1, 1, 1, 0]);
    const { level, sim } = vp(4);
    const stressed = level.divisionIds[2]!;
    const hot = set(sim, [{ type: 'value', target: { kind: 'team', id: stressed }, field: 'stress', amount: 100, cause: RULE }]);
    const planned = { ...level, year: { quarter: 1, given: 10, arrived: 0, due: spreadYear(10), askedMore: false } };
    const r = ok(endQuarter(planned, hot));
    expect(r.level.year).toMatchObject({ arrived: 3, due: [3, 2, 2] });
    expect(r.sim.teams[stressed]!.aggregate!.headcount).toBe(hot.teams[stressed]!.aggregate!.headcount + 3);
  });
});

describe('the company priority', () => {
  const priority = (seed: number) => {
    const { level, sim } = vp(seed);
    const begun = beginQuarter(level, sim);
    return { level: begun, sim, m: begun.moments.find((x) => x.kind === 'priority')! };
  };

  // @spec VP-PRIO-001, VP-PRIO-002
  it('offers one division by name, spreading it, or pushing back; one division takes the stress, spreading slows it', () => {
    const { level, sim, m } = priority(5);
    expect(m.choices.map((c) => c.id)).toEqual([...level.divisionIds.map((g) => `one:${g}`), 'spread', 'push']);
    const g = level.divisionIds[1]!;
    const one = ok(chooseVp(level, sim, m.id, `one:${g}`));
    const p = one.sim.projects[one.level.priority!.projectId]!;
    expect(p).toMatchObject({ teamId: g, status: 'active' });
    expect(p.deadlineWeek - sim.week).toBeLessThanOrEqual(T.quartersPerHalf * T.weeksPerQuarter);
    expect(one.level.priority).toMatchObject({ divisionId: g, spreadSlow: 0 });
    expect(one.sim.teams[g]!.aggregate!.stress).toBe(Math.min(100, sim.teams[g]!.aggregate!.stress + T.priority.oneStress));
    const spread = ok(chooseVp(level, sim, m.id, 'spread'));
    expect(spread.level.priority!.spreadSlow).toBeGreaterThan(0);
  });

  // @spec VP-PRIO-001
  it('names the priority and when it is due on its card, and starts that same project when placed', () => {
    const { level, sim, m } = priority(5);
    expect(m.priority).toBeDefined();
    expect(m.text).toContain(`: ${m.priority!.name}, due by the end of quarter `);
    expect(m.text).toMatch(/Landing it on time raises your standing and your CEO's trust; missing it costs both\.$/);
    const one = ok(chooseVp(level, sim, m.id, `one:${level.divisionIds[0]}`));
    const p = one.sim.projects[one.level.priority!.projectId]!;
    expect(p).toMatchObject({ name: m.priority!.name, scope: m.priority!.scope, deadlineWeek: sim.week + m.priority!.weeks });
    expect(one.level.priority!.stake).toBe(m.priority!.stake);
  });

  // @spec VP-PRIO-012
  it('is sized so at least two divisions could carry it within reach, however unevenly the room falls', () => {
    const near = (f: string) => f === 'easily' || f === 'within reach';
    for (let seed = 1; seed <= 20; seed++) {
      const { level, sim } = vp(seed);
      for (const skew of [1, 0.2, 0.05]) {
        const s = structuredClone(sim);
        // One division keeps its size; the others shrink, so only the first would have room for a priority drawn at full size.
        level.divisionIds.slice(1).forEach((g) => { s.teams[g]!.aggregate!.headcount = Math.max(1, Math.round(s.teams[g]!.aggregate!.headcount * skew)); });
        const begun = beginQuarter(level, s);
        const p = begun.moments.find((x) => x.kind === 'priority')!.priority!;
        const fits = Object.values(priorityFit(begun, s, p));
        expect(fits.filter(near).length, `seed ${seed}, skew ${skew}: ${fits.join('/')}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  // @spec VP-PRIO-011
  it('opens the next priority’s card with how the last one went, and who led it', () => {
    const { level, sim } = vp(5);
    const projectId = Object.keys(sim.projects)[0]!;
    const project = sim.projects[projectId]!.name;
    const lead = leads(level, sim)[0]!;
    const card = (results: VpState['priorityResults']) => beginQuarter({ ...level, priorityResults: results }, sim).moments.find((x) => x.kind === 'priority')!.text;
    expect(card([])).toMatch(/^Your CEO names/);
    expect(card([{ week: 1, projectId, landed: true, leadId: lead }])).toMatch(new RegExp(`^The last company priority, ${project}, landed under ${sim.people[lead]!.name}\\. Your CEO names`));
    expect(card([{ week: 1, projectId, landed: false, late: true }])).toMatch(new RegExp(`^The last company priority, ${project}, shipped too late to land\\. Your CEO`));
    expect(card([{ week: 1, projectId: 'gone', landed: true }, { week: 2, projectId, landed: false }])).toMatch(new RegExp(`^The last company priority, ${project}, failed\\. `));
  });

  // @spec VP-PRIO-002
  it('spreads the priority onto the calmest division even when no division has a director', () => {
    const { level, sim, m } = priority(5);
    const leaderless = set(sim, leads(level, sim).map((id) => ({ type: 'remove' as const, personId: id, reason: 'quit' as const, cause: RULE })));
    const r = ok(chooseVp(level, leaderless, m.id, 'spread'));
    const calm = [...level.divisionIds].sort((x, y) => leaderless.teams[x]!.aggregate!.stress - leaderless.teams[y]!.aggregate!.stress)[0];
    expect(r.sim.projects[r.level.priority!.projectId]!.teamId).toBe(calm);
  });

  // @spec VP-PRIO-003
  it('lets the player push back at no cost while a division is strained, and at a cost to the CEO’s trust otherwise', () => {
    const { level, sim, m } = priority(5);
    const calm = set(sim, level.divisionIds.map((g) => ({ type: 'value' as const, target: { kind: 'team' as const, id: g }, field: 'stress', amount: -100, cause: RULE })));
    const pushed = ok(chooseVp(level, calm, m.id, 'push'));
    expect(pushed.level.priority).toBeNull();
    expect(pushed.sim.people[level.ceoId]!.trust).toBe(Math.max(0, calm.people[level.ceoId]!.trust - T.priority.pushTrust));
    const strained = set(calm, [{ type: 'value', target: { kind: 'team', id: level.divisionIds[0]! }, field: 'stress', amount: 90, cause: RULE }]);
    expect(ok(chooseVp(level, strained, m.id, 'push')).sim.people[level.ceoId]!.trust).toBe(strained.people[level.ceoId]!.trust);
  });

  // @spec VP-PRIO-004
  it('lands a priority completed by its deadline and fails one overdue, moving reputation and the CEO’s trust by its stake', () => {
    const { level, sim, m } = priority(5);
    const started = ok(chooseVp(level, sim, m.id, `one:${level.divisionIds[0]}`));
    const pid = started.level.priority!.projectId;
    const stake = started.level.priority!.stake;
    // Completed as the simulation's advance completes it: progress at scope, the status set.
    const done = structuredClone(started.sim);
    done.projects[pid] = { ...done.projects[pid]!, progress: done.projects[pid]!.scope, status: 'completed' };
    const played = at(done, sim.week + 13);
    const landed = afterAdvanceVp({ ...started.level, completions: { [pid]: sim.week + 5 } }, played);
    expect(landed.level.priorityResults).toEqual([{ week: sim.week, projectId: pid, landed: true, leadId: leaderOf(sim, level.divisionIds[0]!) }]);
    expect(landed.level.priority).toBeNull();
    const late = at(started.sim, started.sim.projects[pid]!.deadlineWeek + 1);
    const failed = afterAdvanceVp(started.level, late);
    expect(failed.level.priorityResults.at(-1)).toMatchObject({ projectId: pid, landed: false });
    expect(failed.sim.projects[pid]!.status).toBe('cancelled');
    expect(failed.sim.people[level.ceoId]!.trust).toBeLessThan(landed.sim.people[level.ceoId]!.trust);
    expect(stake).toBeGreaterThanOrEqual(T.priority.stake[0]);
  });

  // @spec VP-PRIO-010, VP-PRIO-004, VP-GOAL-002
  it('counts a priority done in the half’s last quarter for that half’s review and goal, and names another for the next half', () => {
    const { level, sim, m } = priority(5);
    const started = ok(chooseVp(level, sim, m.id, `one:${level.divisionIds[0]}`));
    const pid = started.level.priority!.projectId;
    const done = structuredClone(at(started.sim, sim.week + 26));
    done.projects[pid] = { ...done.projects[pid]!, progress: done.projects[pid]!.scope, status: 'completed' };
    const after = afterAdvanceVp({ ...started.level, goals: [{ id: 'g', kind: 'landPriority', week: sim.week }] }, done);
    expect(after.level.priorityResults).toMatchObject([{ week: sim.week + 13, projectId: pid, landed: true }]);
    expect(vpScorecard(after.level, after.sim).business.prioritiesLanded).toBe(1);
    expect((vpLevel.view(after.level, after.sim) as { goals: { progress: string }[] }).goals[0]!.progress).toBe('Landed');
    expect(beginQuarter(after.level, after.sim).moments.some((x) => x.kind === 'priority')).toBe(true);
    expect(started.level.priority!.week + T.priority.deadline[1]).toBeLessThan(sim.week + 26);
  });
});

describe('the leadership team and the directors', () => {
  // @spec VP-LT-004
  it('names another peer than last time’s and moves the dispute’s subject on each time', () => {
    const { level, sim } = vp(6);
    const texts = new Set<string>();
    let l = level;
    let last: string | undefined;
    let found = 0;
    for (let q = 0; q < 40 && found < 4; q++) {
      const at = { ...structuredClone(sim), week: sim.week + q * T.weeksPerQuarter };
      l = beginQuarter({ ...l, moments: [] }, at);
      const d = l.moments.find((m) => m.kind === 'dispute');
      if (!d) continue;
      found++;
      if (last) expect(d.personId).not.toBe(last);
      last = d.personId;
      texts.add(d.text.replace(/^At the leadership meeting, \S+ \S+ and you want different things /, ''));
    }
    expect(found).toBeGreaterThanOrEqual(3);
    expect(texts.size).toBe(found);
    // @spec VP-LT-001
    // and never in two quarters running
    for (let q = 0; q < 12; q++) {
      const at = { ...structuredClone(sim), week: sim.week + q * T.weeksPerQuarter };
      expect(beginQuarter({ ...level, moments: [], lastDispute: at.week - T.weeksPerQuarter, rngState: q + 1 }, at).moments.some((m) => m.kind === 'dispute')).toBe(false);
    }
  });

  // @spec VP-LT-001, VP-LT-002
  it('settles a dispute for the company, the function, or by a trade that works with a trusting peer', () => {
    const { level, sim } = vp(6);
    const peer = level.peerIds[0]!;
    const l = withMoment(level, { kind: 'dispute', personId: peer }, ['company', 'function', 'trade']);
    const company = ok(chooseVp(l, sim, 'm1', 'company'));
    expect(company.sim.people[level.ceoId]!.trust).toBeGreaterThan(sim.people[level.ceoId]!.trust);
    expect(company.sim.people[peer]!.trust).toBeLessThanOrEqual(sim.people[peer]!.trust);
    const fn = ok(chooseVp(l, sim, 'm1', 'function'));
    for (const d of leads(level, sim)) expect(fn.sim.people[d]!.trust).toBeGreaterThanOrEqual(sim.people[d]!.trust);
    for (const p of level.peerIds) expect(fn.sim.people[p]!.trust).toBeLessThanOrEqual(sim.people[p]!.trust);
    const trusting = set(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100, cause: RULE }]);
    const wary = set(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: -100, cause: RULE }]);
    expect(ok(chooseVp(l, wary, 'm1', 'trade')).sim.people[peer]!.trust).toBe(0);
    expect(ok(chooseVp(l, trusting, 'm1', 'trade')).sim.people[peer]!.trust).toBe(100);
    expect(ok(chooseVp(l, sim, 'm1', 'trade')).sim.player.stress).toBeGreaterThan(sim.player.stress);
  });

  // @spec VP-LT-002
  it('needs less of a peer’s trust for a trade with the leadership team first', () => {
    const { level, sim } = vp(6);
    const peer = level.peerIds[0]!;
    const neutral = structuredClone(sim);
    neutral.people[peer]!.trust = 50;
    const l = withMoment(level, { kind: 'dispute', personId: peer }, ['trade']);
    const trade = (firstTeam: 'function' | 'leadership') => ok(chooseVp({ ...l, habits: { ...l.habits, firstTeam } }, neutral, 'm1', 'trade')).sim.people[peer]!.trust;
    expect(trade('leadership')).toBeGreaterThan(50);
    expect(trade('function')).toBeLessThan(50);
    neutral.people[peer]!.trust = 30;
    expect(trade('leadership')).toBeLessThan(30);
  });

  // @spec VP-MOMENT-004
  it('costs the CEO’s and the peer’s trust when a dispute is left to wait', () => {
    const { level, sim } = vp(6);
    const peer = level.peerIds[0]!;
    const start = structuredClone(sim);
    start.people[peer]!.trust = 50;
    start.people[level.ceoId]!.trust = 50;
    const after = waitMoments(structuredClone(withMoment(level, { kind: 'dispute', personId: peer }, ['company'])), start, []);
    expect([after.people[peer]!.trust, after.people[level.ceoId]!.trust]).toEqual([50 - T.dispute.waitTrust, 50 - T.dispute.waitCeo]);
  });

  // @spec VP-LT-003
  it('says who each answer to a dispute wins over and costs, and whose trust it cost', () => {
    const { level, sim } = vp(6);
    const peer = level.peerIds[0]!;
    const who = sim.people[peer]!.name;
    const drafted = (() => {
      for (let seed = 0; seed < 60; seed++) {
        const begun = beginQuarter({ ...level, rngState: seed + 1, lastDispute: null }, sim);
        const d = begun.moments.find((m) => m.kind === 'dispute');
        if (d) return d;
      }
      throw new Error('no dispute drawn');
    })();
    const named = sim.people[drafted.personId!]!.name;
    const calmest = drafted.divisionId!;
    for (const g of level.divisionIds) expect(sim.teams[calmest]!.aggregate!.stress).toBeLessThanOrEqual(sim.teams[g]!.aggregate!.stress);
    expect(drafted.choices.find((c) => c.id === 'company')!.label).toContain(`${named} loses the point`);
    // @spec VP-LT-005
    expect(drafted.choices.find((c) => c.id === 'trade')!.label).toBe(`Broker a trade with ${named}: ${sim.teams[calmest]!.name} takes on part of their work, gets busier, and its projects slow`);
    const worked = ok(chooseVp(withMoment(level, { kind: 'dispute', personId: peer, divisionId: calmest }, ['trade']), set(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100, cause: RULE }]), 'm1', 'trade'));
    expect(worked.sim.teams[calmest]!.aggregate!.stress).toBe(Math.min(100, sim.teams[calmest]!.aggregate!.stress + T.dispute.tradeStress));
    expect(worked.reaction).toContain(`${sim.teams[calmest]!.name} picks up its part`);
    // the division that pays loses ground on its own work, and doesn't pay again within the year
    const mine = Object.values(sim.projects).filter((p) => p.status === 'active' && p.teamId === calmest);
    const advanced = set(sim, [...mine.map((p) => ({ type: 'value' as const, target: { kind: 'project' as const, id: p.id }, field: 'progress' as const, amount: 200, cause: RULE })), { type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: 100, cause: RULE }]);
    const paid = ok(chooseVp(withMoment(level, { kind: 'dispute', personId: peer, divisionId: calmest }, ['trade']), advanced, 'm1', 'trade'));
    expect(mine.length).toBeGreaterThan(0);
    for (const p of mine) expect(paid.sim.projects[p.id]!.progress).toBe(Math.max(0, advanced.projects[p.id]!.progress - Math.min(advanced.projects[p.id]!.progress, Math.round(p.scope * T.dispute.tradeSlow))));
    expect(paid.level.tradePaid).toEqual({ [calmest]: sim.week });
    for (let q = 1; q <= 60; q++) {
      const at = (paid2: Record<string, number>) => beginQuarter({ ...level, moments: [], rngState: q, tradePaid: paid2 }, sim).moments.find((m) => m.kind === 'dispute');
      const d = at({ [calmest]: sim.week });
      if (!d) continue;
      expect(d.divisionId).not.toBe(calmest);
      expect(d.text).toContain('Left alone, your CEO settles it without you: both of them trust you less for it.');
      const none = at(Object.fromEntries(level.divisionIds.map((g) => [g, sim.week])));
      expect(none?.choices.map((c) => c.id)).toEqual(['company', 'function']);
      break;
    }
    const l = withMoment(level, { kind: 'dispute', personId: peer }, ['company', 'function', 'trade']);
    expect(ok(chooseVp(l, sim, 'm1', 'company')).reaction).toContain(`${who} loses the point, and trusts you a little less`);
    expect(ok(chooseVp(l, sim, 'm1', 'function')).reaction).toMatch(/peers hear it too, and trust you less/);
    const wary = set(sim, [{ type: 'value', target: { kind: 'person', id: peer }, field: 'trust', amount: -100, cause: RULE }]);
    expect(ok(chooseVp(l, wary, 'm1', 'trade')).reaction).toBe(`${who} doesn't trust you enough to trade, and hears it as a no.`);
  });

  // @spec VP-ODDS-001
  it('grows both directors when they settle it together, costs the loser’s trust when decided, and slows both when left', () => {
    const { level, sim } = vp(6);
    const [a, b] = leads(level, sim);
    const capable = set(sim, [a!, b!].map((id) => ({ type: 'value' as const, target: { kind: 'person' as const, id }, field: 'skill', amount: 60 - sim.people[id]!.skill, cause: RULE })));
    const l = withMoment(level, { kind: 'odds', personId: a!, otherId: b! }, ['together', 'decide', 'leave']);
    const together = ok(chooseVp(l, capable, 'm1', 'together'));
    expect(together.sim.people[a!]!.skill).toBe(60 + T.odds.growth);
    expect(ok(chooseVp(l, capable, 'm1', 'decide')).sim.people[b!]!.trust).toBeLessThan(capable.people[b!]!.trust);
    const advanced = set(capable, Object.values(capable.projects).filter((p) => p.status === 'active').map((p) => ({ type: 'value' as const, target: { kind: 'project' as const, id: p.id }, field: 'progress', amount: 200, cause: RULE })));
    const left = ok(chooseVp(l, advanced, 'm1', 'leave'));
    const theirs = Object.values(advanced.projects).filter((p) => p.status === 'active' && [level.divisionIds[0], level.divisionIds[1]].includes(p.teamId));
    for (const p of theirs) expect(left.sim.projects[p.id]!.progress).toBeLessThan(p.progress);
  });

  // @spec VP-ODDS-001
  it('puts directors at odds neither two quarters running nor always the same two', () => {
    let seen = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { level, sim } = vp(seed);
      const first = beginQuarter(level, sim);
      const card = first.moments.find((m) => m.kind === 'odds');
      if (!card) continue;
      seen++;
      expect(beginQuarter(first, at(sim, sim.week + 13)).moments.some((m) => m.kind === 'odds')).toBe(false);
      for (let q = 2; q <= 6; q++) {
        const next = beginQuarter({ ...first, rngState: first.rngState + q }, at(sim, sim.week + 13 * q)).moments.find((m) => m.kind === 'odds');
        if (next) expect([next.personId, next.otherId]).not.toEqual([card.personId, card.otherId]);
      }
      // with only those two busy there is no card rather than the same one
      const busy = { ...sim, projects: Object.fromEntries(Object.entries(sim.projects).filter(([, p]) => p.teamId === sim.people[card.personId!]!.teamId || p.teamId === sim.people[card.otherId!]!.teamId)) };
      for (let q = 2; q <= 6; q++) expect(beginQuarter({ ...first, rngState: first.rngState + q }, at(busy, sim.week + 13 * q)).moments.some((m) => m.kind === 'odds')).toBe(false);
    }
    expect(seen).toBeGreaterThan(3);
  });

  // @spec VP-VIS-001, VP-VIS-003
  it('reveals the want of each person a moment was about once it is answered', () => {
    const { level, sim } = vp(6);
    const [a, b] = leads(level, sim);
    const r = ok(chooseVp(withMoment(level, { kind: 'odds', personId: a!, otherId: b! }, ['leave']), sim, 'm1', 'leave'));
    expect(r.level.learnedWants).toMatchObject({ [a!]: true, [b!]: true });
  });
});

describe('a division losing people', () => {
  /** A level that saw every division at the given risk at the end of the last two quarters, the sim's divisions set to it. */
  const atRisk = (seed: number, risk: (g: string, i: number) => number, motivation = 30, stress = 40) => {
    const { level, sim } = vp(seed);
    const sims = set(sim, level.divisionIds.flatMap((g, i) => {
      const a = sim.teams[g]!.aggregate!;
      return [
        { type: 'value' as const, target: { kind: 'team' as const, id: g }, field: 'attritionRisk', amount: risk(g, i) - a.attritionRisk, cause: RULE },
        { type: 'value' as const, target: { kind: 'team' as const, id: g }, field: 'motivation', amount: motivation - a.motivation, cause: RULE },
        { type: 'value' as const, target: { kind: 'team' as const, id: g }, field: 'stress', amount: stress - a.stress, cause: RULE },
      ];
    }));
    const riskSeen = Object.fromEntries(level.divisionIds.map((g, i) => [g, [risk(g, i), risk(g, i)]]));
    return { level: { ...level, riskSeen }, sim: sims };
  };
  const card = (l: VpState) => l.moments.find((m) => m.kind === 'leaving');

  // @spec VP-LEAVE-001
  it('brings the division most at risk for two quarters, from its director, saying what drives it', () => {
    const { level, sim } = atRisk(6, (_g, i) => 45 + i * 5);
    const first = beginQuarter(level, sim);
    const m = card(first)!;
    const most = level.divisionIds.at(-1)!;
    expect(m.divisionId).toBe(most);
    expect(m.personId).toBe(leaderOf(sim, most));
    expect(m.title).toBe(`People in ${sim.teams[most]!.name} are looking around`);
    expect(m.text).toContain('two quarters');
    expect(m.text).toContain('Mostly it’s motivation, not workload.');
    expect(m.choices.map((c) => c.id)).toEqual(['listen', 'ease', 'leave']);
    expect(first.moments.filter((x) => x.kind === 'leaving')).toHaveLength(1);
    // strain says so
    expect(card(beginQuarter(atRisk(6, () => 60, 80, 95).level, atRisk(6, () => 60, 80, 95).sim))!.text).toContain('Mostly it’s the strain.');
    // not the same division in the quarter after it was raised: the next most at risk instead, then that one again
    const next = beginQuarter({ ...first, riskSeen: level.riskSeen }, at(sim, sim.week + 13));
    expect(card(next)?.divisionId).toBe(level.divisionIds.at(-2));
    expect(card(beginQuarter({ ...next, riskSeen: level.riskSeen }, at(sim, sim.week + 26)))?.divisionId).toBe(most);
    // and not when the risk held for only one quarter, or stayed low
    expect(card(beginQuarter({ ...level, riskSeen: Object.fromEntries(level.divisionIds.map((g) => [g, [10, 60]])) }, sim))).toBeUndefined();
    expect(card(beginQuarter(atRisk(6, () => 10).level, atRisk(6, () => 10).sim))).toBeUndefined();
  });

  // @spec VP-LEAVE-002
  it('lifts motivation and trust for energy, eases strain by slowing the work, or changes nothing', () => {
    const { level, sim } = atRisk(6, () => 50);
    const g = level.divisionIds[0]!;
    const lead = leaderOf(sim, g)!;
    const l = withMoment(level, { kind: 'leaving', divisionId: g, personId: lead }, ['listen', 'ease', 'leave']);
    const advanced = set(sim, Object.values(sim.projects).filter((p) => p.status === 'active').map((p) => ({ type: 'value' as const, target: { kind: 'project' as const, id: p.id }, field: 'progress', amount: 200, cause: RULE })));
    const listen = ok(chooseVp(l, advanced, 'm1', 'listen')).sim;
    expect(listen.teams[g]!.aggregate!.motivation).toBe(advanced.teams[g]!.aggregate!.motivation + T.leaving.motivation);
    expect(listen.people[lead]!.trust).toBeGreaterThan(advanced.people[lead]!.trust);
    expect(listen.player.stress).toBe(advanced.player.stress + T.leaving.energy);
    const ease = ok(chooseVp(l, advanced, 'm1', 'ease')).sim;
    expect(ease.teams[g]!.aggregate!.stress).toBe(advanced.teams[g]!.aggregate!.stress - T.leaving.stress);
    const theirs = Object.values(advanced.projects).filter((p) => p.status === 'active' && p.teamId === g);
    for (const p of theirs) expect(ease.projects[p.id]!.progress).toBeLessThan(p.progress);
    const leave = ok(chooseVp(l, advanced, 'm1', 'leave')).sim;
    expect(leave.teams[g]!.aggregate).toEqual(advanced.teams[g]!.aggregate);
    expect(leave.player).toEqual(advanced.player);
  });
});

describe('cuts', () => {
  const total = (level: VpState, sim: SimState) => divisions(level, sim).reduce((n, a) => n + a.headcount, 0);

  // @spec VP-CUT-001
  it('asks for one cut at most, only from the second year, naming a share of the function’s heads', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { level, sim } = vp(seed);
      expect(beginQuarter(level, sim).moments.some((m) => m.kind === 'cuts')).toBe(false);
      let l: VpState = level;
      let asked = 0;
      for (let q = 4; q < 12; q++) {
        const begun = beginQuarter(l, at(sim, sim.week + q * 13));
        const cut = begun.moments.find((m) => m.kind === 'cuts');
        if (cut) {
          asked++;
          expect(cut.heads).toBeGreaterThanOrEqual(Math.round(total(level, sim) * T.cuts.share[0]) - 1);
          expect(cut.heads).toBeLessThanOrEqual(Math.round(total(level, sim) * T.cuts.share[1]) + 1);
        }
        l = { ...begun, moments: [] };
      }
      expect(asked).toBeLessThanOrEqual(1);
    }
  });

  // @spec VP-CUT-002, VP-CUT-005
  it('cuts once from a division, cancelling its projects furthest from done, and does not count the heads as attrition', () => {
    const { level, sim } = vp(7);
    const s = structuredClone(level);
    const largest = [...level.divisionIds].sort((x, y) => sim.teams[y]!.aggregate!.headcount - sim.teams[x]!.aggregate!.headcount)[0]!;
    const after = makeCut(s, sim, 6, `once:${largest}`, []);
    expect(after.teams[largest]!.aggregate!.headcount).toBe(sim.teams[largest]!.aggregate!.headcount - 6);
    expect(Object.values(after.projects).some((p) => p.teamId === largest && p.status === 'cancelled')).toBe(true);
    for (const a of divisions(level, after)) expect(a.motivation).toBeLessThan(100);
    expect(s.cutHeads).toEqual([{ week: sim.week, count: 6, divisions: { [largest]: 6 } }]);
    expect(afterAdvanceVp(s, after).level.regretted).toEqual([]);
  });

  // @spec VP-CUT-003
  it('cuts across every division by share, lowering every division’s motivation more and slowing every project', () => {
    const { level, sim } = vp(7);
    const s = structuredClone(level);
    const advanced = set(sim, Object.values(sim.projects).filter((p) => p.status === 'active').map((p) => ({ type: 'value' as const, target: { kind: 'project' as const, id: p.id }, field: 'progress', amount: 300, cause: RULE })));
    const after = makeCut(s, advanced, 9, 'across', []);
    expect(total(level, advanced) - total(level, after)).toBe(9);
    for (const g of level.divisionIds) expect(after.teams[g]!.aggregate!.motivation).toBe(Math.max(0, advanced.teams[g]!.aggregate!.motivation - T.cuts.acrossMotivation));
    for (const p of Object.values(advanced.projects).filter((x) => x.status === 'active' && level.divisionIds.includes(x.teamId))) expect(after.projects[p.id]!.progress).toBeLessThan(p.progress);
  });

  // @spec VP-CUT-004
  it('cuts in waves: a third now, the rest in two waves at the next two quarter ends', () => {
    const { level, sim } = vp(7);
    const s = structuredClone(level);
    const after = makeCut(s, sim, 9, 'waves', []);
    expect(total(level, sim) - total(level, after)).toBe(3);
    expect(s.cut.waves).toEqual([3, 3]);
    const r = ok(endQuarter(s, after));
    expect(r.level.cut.waves).toEqual([3]);
    expect(total(level, after) - total(level, r.sim)).toBe(3);
  });
});

describe('the all-hands', () => {
  const hands = (seed: number) => {
    const { level, sim } = begunHeld(seed);
    return { level, sim, m: level.moments.at(-1)! };
  };

  // @spec VP-HANDS-001, VP-HANDS-002, VP-HANDS-004
  it('steadies the function when the truth is told in a hard quarter, does nothing when kept short', () => {
    const { level, sim, m } = hands(8);
    expect(m.choices.map((c) => c.id)).toEqual(['truth', 'celebrate', 'short']);
    const g = level.divisionIds[0]!;
    const hard = set(sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100, cause: RULE }]);
    const truth = ok(chooseVp(level, hard, m.id, 'truth'));
    expect(truth.sim.teams[level.divisionIds[1]!]!.aggregate!.motivation).toBe(Math.min(100, hard.teams[level.divisionIds[1]!]!.aggregate!.motivation + T.allHands.truthMotivation));
    expect(truth.level.told).toEqual({ what: 'truth', quarter: 1 });
    const short = ok(chooseVp(level, hard, m.id, 'short'));
    expect(divisions(level, short.sim)).toEqual(divisions(level, hard));
  });

  // @spec VP-HANDS-003
  it('lifts the function with a celebration, and costs more when hard news lands later that year', () => {
    const { level, sim, m } = hands(8);
    const celebrated = ok(chooseVp(level, sim, m.id, 'celebrate'));
    expect(celebrated.level.told).toEqual({ what: 'celebration', quarter: 1 });
    const next = at(celebrated.sim, sim.week + 13);
    const g = level.divisionIds[0]!;
    const hard = set(next, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100, cause: RULE }]);
    const quiet = ok(endQuarter({ ...celebrated.level, moments: [], quarterStart: null }, next));
    const found = ok(endQuarter({ ...celebrated.level, moments: [], quarterStart: null }, hard));
    expect(found.level.told).toEqual({ what: 'truth', quarter: 2 });
    expect(quiet.level.told).toEqual({ what: 'celebration', quarter: 1 });
    const other = level.divisionIds[1]!;
    expect(found.sim.teams[other]!.aggregate!.motivation).toBeLessThan(quiet.sim.teams[other]!.aggregate!.motivation);
  });
});

describe('the all-hands with no hard news', () => {
  // @spec VP-HANDS-005
  it('offers to put in front of everyone the work of each division that shipped in the quarter just played, as the quarter stands when shown', () => {
    const { level: held, sim } = begunHeld(8);
    const begun = { ...held, completions: {} };
    const m = begun.moments.at(-1)!;
    // nothing shipped: no division to name, and thanking the function as a whole in its place (VP-HANDS-007)
    expect(vpView(begun, sim).moments.find((x) => x.kind === 'allHands')!.choices.map((c) => c.id)).toEqual(['plain', 'celebrate', 'short']);
    const g = begun.divisionIds[0]!;
    const project = Object.values(sim.projects).find((p) => p.teamId === g)!;
    const level = { ...begun, completions: { [project.id]: sim.week - T.weeksPerQuarter } };
    const shown = vpView(level, sim).moments.find((x) => x.kind === 'allHands')!;
    expect(shown.choices.map((c) => c.id)).toEqual([`spotlight:${g}`, 'plain', 'celebrate', 'short']);
    expect(shown.choices[0]!.label).toContain(`for shipping ${project.name}`);
    // a project shipped before the quarter just played earns nothing now
    expect(vpView({ ...begun, completions: { [project.id]: sim.week - 2 * T.weeksPerQuarter } }, sim).moments.find((x) => x.kind === 'allHands')!.choices.map((c) => c.id)).toEqual(['plain', 'celebrate', 'short']);
    expect(shown.choices[0]!.label).toContain(sim.teams[g]!.name);
    expect(shown.choices[0]!.label).toContain(`${sim.people[leaderOf(sim, g)!]!.name} trusts you more`);
    expect(shown.choices.find((c) => c.id === 'celebrate')!.label).toMatch(/falls further if hard news comes later/);
    expect(chooseVp(level, sim, m.id, 'truth').ok).toBe(false);
    // Hard news brings the truth back.
    const hard = set(sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100, cause: RULE }]);
    expect(vpView(level, hard).moments.find((x) => x.kind === 'allHands')!.choices.map((c) => c.id)).toEqual(['truth', 'celebrate', 'short']);
  });

  // @spec VP-HANDS-006
  it('lifts the named division and its director’s trust, leaves the others, and records the function as told', () => {
    const { level, sim } = begunHeld(8);
    const m = level.moments.at(-1)!;
    const [g, other] = level.divisionIds as [string, string];
    const lead = leaderOf(sim, g)!;
    const project = Object.values(sim.projects).find((p) => p.teamId === g)!;
    const r = ok(chooseVp({ ...level, completions: { [project.id]: sim.week - T.weeksPerQuarter } }, sim, m.id, `spotlight:${g}`));
    expect(r.sim.teams[g]!.aggregate!.motivation).toBe(Math.min(100, sim.teams[g]!.aggregate!.motivation + T.allHands.spotlightMotivation));
    expect(r.sim.teams[other]!.aggregate!.motivation).toBe(sim.teams[other]!.aggregate!.motivation);
    // nobody else shipped, so no director is passed over; when others did, their directors notice, and the choice says so
    const otherLead = leaderOf(sim, other)!;
    expect(r.sim.people[otherLead]!.motivation).toBe(sim.people[otherLead]!.motivation);
    const contested = shippedBy(level, sim, 2);
    expect(vpView(contested, sim).moments.at(-1)!.choices[0]!.label).toContain(`${sim.people[otherLead]!.name} shipped too, and notices`);
    const passed = ok(chooseVp(contested, sim, m.id, `spotlight:${g}`));
    expect(passed.sim.people[otherLead]!.motivation).toBe(sim.people[otherLead]!.motivation - T.allHands.spotlightOthers);
    expect(passed.sim.people[otherLead]!.history.at(-1)!.note).toBe('Shipped too, and heard only another division named');
    // @spec VP-HANDS-012
    const recap = ok(endQuarter(passed.level, passed.sim)).recap;
    expect(recap.changes.hands?.named).toMatchObject({ divisionId: g, name: sim.teams[g]!.name });
    expect(r.sim.people[lead]!.trust).toBe(Math.min(100, sim.people[lead]!.trust + T.allHands.spotlightTrust));
    expect(r.sim.people[lead]!.history.at(-1)!.note).toBe('Saw their division’s work put in front of the whole function');
    expect(r.level.told).toEqual({ what: 'truth', quarter: 1 });
  });

  // @spec VP-HANDS-007
  it('thanks the whole function without moving anyone, and records it as told', () => {
    const { level, sim } = begunHeld(8);
    const m = level.moments.at(-1)!;
    const r = ok(chooseVp(level, sim, m.id, 'plain'));
    for (const g of level.divisionIds) expect(r.sim.teams[g]!.aggregate!.motivation).toBe(sim.teams[g]!.aggregate!.motivation);
    expect(r.level.told).toEqual({ what: 'truth', quarter: 1 });
  });
});

describe('when the all-hands is held, and what comes back', () => {
  const strain = (sim: SimState, g: string) => set(sim, [{ type: 'value', target: { kind: 'team', id: g }, field: 'stress', amount: 100, cause: RULE }]);
  const holds = (level: VpState, sim: SimState) => beginQuarter(level, sim).moments.some((m) => m.kind === 'allHands');

  // @spec VP-HANDS-008
  it('is held for hard news not yet told or a choice of whose work to name, and not otherwise', () => {
    const { level, sim } = vp(8);
    const g = level.divisionIds[0]!;
    expect(holds(level, sim)).toBe(false);
    expect(holds(shippedBy(level, sim, 1), sim)).toBe(false);
    expect(holds(shippedBy(level, sim, 2), sim)).toBe(true);
    // a division newly strained is news; one strained when the last quarter ended is not
    const hard = strain(sim, g);
    expect(holds(level, hard)).toBe(true);
    expect(holds({ ...level, strainKnown: [g] }, hard)).toBe(false);
    expect(ok(endQuarter(level, hard)).level.strainKnown).toEqual([g]);
    // a priority that failed as the last quarter ended, after its all-hands; an older failure is old news
    const failed = (ago: number) => ({ ...level, priorityResults: [{ week: sim.week - ago * T.weeksPerQuarter, projectId: 'p', landed: false }] });
    expect(holds(failed(1), sim)).toBe(true);
    expect(holds(failed(2), sim)).toBe(false);
    const told = beginQuarter(failed(1), sim);
    expect(vpView(told, sim).moments.at(-1)!.choices.map((c) => c.id)).toEqual(['truth', 'celebrate', 'short']);
    // cuts asked for this quarter
    const begun = begunHeld(8);
    const cuts = { ...begun.level, moments: [{ ...begun.level.moments.at(-1)!, id: 'c', kind: 'cuts' as const }, ...begun.level.moments] };
    expect(vpView(cuts, begun.sim).moments.at(-1)!.choices.map((c) => c.id)).toEqual(['truth', 'celebrate', 'short']);
  });

  // @spec VP-HANDS-009
  it('names the one division that shipped in a quarter that holds none, passing nobody over, and says so in the recap', () => {
    const { level, sim } = vp(8);
    const g = level.divisionIds[0]!;
    const one = beginQuarter(shippedBy(level, sim, 1), sim);
    const project = sim.projects[Object.keys(one.completions)[0]!]!;
    const r = ok(endQuarter(one, sim));
    expect(r.recap.routine.habits).toContain(`The all-hands was routine: you named ${sim.teams[g]!.name}'s work, for shipping ${project.name}.`);
    expect(r.level.told).toEqual({ what: 'truth', quarter: 1 });
    const lift = r.log.find((e) => e.target.kind === 'team' && e.target.id === g && e.cause.kind === 'rule' && e.cause.ruleId === 'vp.allHands')!;
    expect(Number(lift.after) - Number(lift.before)).toBe(T.allHands.routineMotivation);
    expect(T.allHands.routineMotivation).toBeLessThan(T.allHands.spotlightMotivation);
    const none = ok(endQuarter(beginQuarter(level, sim), sim));
    expect(none.recap.routine.habits).toContain('The all-hands was routine.');
    expect(none.level.told).toBeNull();
  });

  // @spec VP-HANDS-010
  it('says what the player told the function last time', () => {
    const { level, sim } = begunHeld(8);
    const text = (l: VpState) => vpView(l, sim).moments.at(-1)!.text;
    expect(text(level)).not.toContain('Last time');
    const says = (choice: string) => {
      const r = ok(chooseVp(level, sim, level.moments.at(-1)!.id, choice));
      return text(r.level);
    };
    const g = level.divisionIds[0]!;
    expect(says('celebrate')).toMatch(/ Last time, in quarter 1, you celebrated the wins\.$/);
    expect(says('plain')).toMatch(/you thanked everyone\.$/);
    expect(says('short')).toMatch(/you kept it short\.$/);
    expect(says(`spotlight:${g}`)).toContain(`you put ${sim.teams[g]!.name}'s work in front of everyone.`);
    expect(text({ ...level, lastHands: { choice: 'truth', quarter: 2 } })).toContain('in quarter 2, you told them what was hard.');
  });

  // @spec VP-HANDS-011, VP-HANDS-012
  it('lands later hard news that year more softly on a function told what was hard, once, and reports it', () => {
    const { level, sim } = vp(8);
    const [g, other] = level.divisionIds as [string, string];
    const hard = strain(sim, g);
    const begun = beginQuarter(level, hard);
    const told = ok(chooseVp(begun, hard, begun.moments.at(-1)!.id, 'truth'));
    expect(told.level.warned).toEqual({ quarter: 1 });
    const next = at(told.sim, sim.week + 13);
    const quiet = { ...told.level, moments: [], quarterStart: null, strainKnown: [g] };
    // the strain they were told about is not news again
    expect(ok(endQuarter(quiet, next)).level.warned).toEqual({ quarter: 1 });
    const news = strain(next, other);
    const braced = ok(endQuarter(quiet, news));
    expect(braced.recap.changes.hands?.cameBack).toEqual({ how: 'braced', quarter: 1, news: `${sim.teams[other]!.name} came under strain` });
    expect(braced.level.warned).toBeUndefined();
    const lift = braced.log.filter((e) => e.cause.kind === 'rule' && e.cause.ruleId === 'vp.allHands');
    expect(lift.map((e) => Number(e.after) - Number(e.before))).toEqual(level.divisionIds.map(() => T.allHands.warnedMotivation));
    expect(T.allHands.warnedMotivation).toBeLessThan(T.allHands.caughtMotivation);
    // a later year is too late, and celebrating since takes it back
    const late = at(news, sim.week + 4 * 13);
    expect(ok(endQuarter(quiet, late)).level.warned).toEqual({ quarter: 1 });
    const c = begunHeld(8);
    expect(ok(chooseVp({ ...c.level, warned: { quarter: 1 } }, c.sim, c.level.moments.at(-1)!.id, 'celebrate')).level.warned).toBeUndefined();
  });

  // @spec VP-HANDS-012
  it('reports a celebration found out, with when and by what', () => {
    const { level, sim } = vp(8);
    const g = level.divisionIds[0]!;
    const next = strain(at(sim, sim.week + 13), g);
    const r = ok(endQuarter({ ...level, told: { what: 'celebration', quarter: 1 }, moments: [], quarterStart: null }, next));
    expect(r.recap.changes.hands?.cameBack).toEqual({ how: 'misled', quarter: 1, news: `${sim.teams[g]!.name} was strained` });
  });
});

describe('the quarter’s end', () => {
  // @spec VP-HABIT-004
  it('with the function first, raises directors’ trust and lowers the peers’; with the leadership team first, the reverse', () => {
    const { level, sim } = vp(9);
    const fn = ok(endQuarter(level, sim));
    for (const p of level.peerIds) expect(fn.sim.people[p]!.trust).toBe(Math.max(0, sim.people[p]!.trust - T.firstTeam.functionPeerTrust));
    const lt = ok(endQuarter({ ...level, habits: { ...level.habits, firstTeam: 'leadership' } }, sim));
    for (const p of [level.ceoId, ...level.peerIds]) expect(lt.sim.people[p]!.trust).toBe(Math.min(100, sim.people[p]!.trust + T.firstTeam.leadershipTrust));
  });

  // @spec VP-HABIT-005
  it('grows capable directors when given room, and with close review costs their trust and the player’s energy', () => {
    const { level, sim } = vp(9);
    const d = leads(level, sim);
    const capable = set(sim, d.map((id) => ({ type: 'value' as const, target: { kind: 'person' as const, id }, field: 'skill', amount: 60 - sim.people[id]!.skill, cause: RULE })));
    const room = ok(endQuarter(level, capable));
    for (const id of d) expect(room.sim.people[id]!.skill).toBe(60 + T.directors.growth);
    const review = ok(endQuarter({ ...level, habits: { ...level.habits, directors: 'review' } }, capable));
    expect(review.sim.player.stress).toBeGreaterThan(room.sim.player.stress);
    for (const id of d) expect(review.sim.people[id]!.skill).toBe(60);
  });

  // @spec VP-DRIFT-001, VP-DRIFT-002
  it('moves each division a share of the way toward what its director sustains, sets its attrition risk, and moves each director toward their division', () => {
    const { level, sim } = vp(9);
    const r = ok(endQuarter(level, sim));
    const clamp = (x: number) => Math.max(0, Math.min(100, x));
    for (const g of level.divisionIds) {
      const was = sim.teams[g]!.aggregate!;
      const target = sustained(sim.people[leaderOf(sim, g)!]!.skill, T.drift);
      const now = r.sim.teams[g]!.aggregate!;
      expect(now.motivation).toBe(clamp(was.motivation + Math.round((target.motivation - was.motivation) * T.drift.driftShare)));
      expect(now.stress).toBe(clamp(was.stress + Math.round((target.stress - was.stress) * T.drift.driftShare)));
      expect(now.attritionRisk).toBe(attritionRiskOf(now.motivation, now.stress));
      const lead = leaderOf(sim, g)!;
      const m = sim.people[lead]!;
      expect(r.sim.people[lead]!.stress).toBe(clamp(m.stress + Math.round((was.stress - m.stress) * T.drift.leaderStressShare)));
    }
  });

  // @spec VP-DRIFT-002
  it('serves a director who wants recognition with the function first, or with an all-hands that spoke about the work', () => {
    const { level, sim } = vp(9);
    const lead = leads(level, sim)[0]!;
    const wants = structuredClone(sim);
    wants.people[lead]!.want = 'recognition';
    const company = { ...level, habits: { ...level.habits, firstTeam: 'leadership' as const } };
    const motivation = (l: VpState) => ok(endQuarter(l, wants)).sim.people[lead]!.motivation;
    const was = wants.people[lead]!.motivation;
    // A served want's lift is multiplied by the simulation's want-tag multiplier.
    const served = Math.min(100, Math.round(was + T.drift.wantServed * SIM.wantTagMultiplier));
    expect(motivation(company)).toBe(Math.max(0, was + T.drift.wantUnserved));
    expect(motivation({ ...company, told: { what: 'truth', quarter: 1 } })).toBe(served);
    expect(motivation({ ...company, told: { what: 'short', quarter: 1 } })).toBe(Math.max(0, was + T.drift.wantUnserved));
    expect(motivation(level)).toBe(served);
  });

  // @spec VP-DRIFT-003, VP-DRIFT-004, VP-PLAN-001
  it('at the end of a review period, calibrates the divisions, rates the directors and takes the survey', () => {
    const { level, sim } = vp(9);
    const second = at(sim, sim.week + 13);
    const r = ok(endQuarter(level, second));
    expect(r.level.calibrations).toHaveLength(1);
    expect(r.level.survey.quarter).toBe(2);
    for (const id of leads(level, sim)) expect(r.sim.people[id]!.performance).not.toBe('unrated');
    expect(ok(endQuarter(level, sim)).level.calibrations).toHaveLength(0);
  });

  // @spec VP-PLAN-002, VP-PLAN-003
  it('holds a director on a plan for a final evaluation, and offers a new director for a leaderless division', () => {
    const { level, sim } = vp(9);
    const lead = leads(level, sim)[1]!;
    const held = { ...level, heldEvaluations: [lead] };
    const m = beginQuarter(held, sim).moments[0]!;
    expect(m).toMatchObject({ kind: 'finalEvaluation', personId: lead });
    const letGo = ok(chooseVp(beginQuarter(held, sim), sim, m.id, 'letGo'));
    expect(letGo.sim.people[lead]!.status).not.toBe('active');
    expect(letGo.level.letGo).toEqual([lead]);
    const next = beginQuarter(letGo.level, at(letGo.sim, sim.week + 13));
    const replace = next.moments.find((x) => x.kind === 'newDirector')!;
    expect(replace.divisionId).toBe(level.divisionIds[1]);
    const promoted = ok(chooseVp(next, at(letGo.sim, sim.week + 13), replace.id, 'promote'));
    expect(leaderOf(promoted.sim, level.divisionIds[1]!)).not.toBeNull();
  });
});

describe('the recap', () => {
  // @spec VP-RECAP-001, VP-CUT-005
  it('tells what changed, with heads cut apart from heads who left or joined, and the routine', () => {
    const { level, sim } = vp(12);
    const begun = beginQuarter(level, sim);
    const s = structuredClone(begun);
    const after = makeCut(s, sim, 6, 'across', []);
    const r = ok(endQuarter(s, after));
    expect(r.recap.changes.cut).toBe(6);
    // Heads cut are not reported as having left.
    expect(r.recap.changes.heads.every((h) => h.change >= 0)).toBe(true);
    expect(r.recap.routine.habits[0]).toBe('You put your function first.');
    expect(r.recap.changes.leadership.every((u) => ['trusts you more', 'trusts you less'].includes(u.change))).toBe(true);
  });

  // @spec VP-RECAP-016
  it('says what moved each leadership team member’s trust most during the quarter', () => {
    const { level: l0, sim: s0 } = vp(3);
    const [p1, p2] = l0.peerIds as [string, string];
    const sim = structuredClone(s0);
    // beside a band edge, so the quarter's moves cross it: the CEO just under, the peers just over
    sim.people[l0.ceoId]!.trust = 59.5;
    for (const id of [p1, p2]) sim.people[id]!.trust = 60.5;
    const leadershipFirst = { ...l0, habits: { ...l0.habits, firstTeam: 'leadership' as const } };
    const trust = (id: string, amount: number, cause: ChangeLogEntry['cause']): ChangeLogEntry => ({ cause, target: { kind: 'person', id }, field: 'trust', before: 0, after: amount });
    // what played since the last recap: p2's dispute went against them, and annual planning moved the CEO by less than a point
    const begun = vpLevel.beginWeek(leadershipFirst, sim);
    const advanced = vpLevel.afterAdvance(begun, sim, [trust(p2, -12, { kind: 'action', actionId: 'vp.dispute' }), trust(l0.ceoId, 0.5, { kind: 'rule', ruleId: 'vp.planning' })]).level;
    sim.people[p2]!.trust -= 12;
    const e = vpLevel.endWeek(advanced, sim);
    if (!e.ok) throw new Error(e.error);
    const said = Object.fromEntries((e.recap as VpRecap).changes.leadership.map((u) => [u.id, u]));
    // the habit raised the CEO by 3; planning, under a point, is not named
    expect(said[l0.ceoId]).toMatchObject({ change: 'trusts you more', because: ['putting the leadership team first'] });
    // p1's ask, left waiting, is refused as the quarter ends, which costs more than the habit gave: only what lowered it is named
    expect(said[p1]).toMatchObject({ change: 'trusts you less', because: ['a peer’s ask'] });
    // p2 fell on balance too, from the dispute
    expect(said[p2]).toMatchObject({ change: 'trusts you less', because: ['a leadership dispute'] });
    // and with the function first, the same habit is named for what it does
    const edge = structuredClone(s0);
    for (const id of [p1, p2]) edge.people[id]!.trust = 60.5;
    const functionFirst = vpLevel.endWeek(vpLevel.beginWeek(l0, edge), edge);
    if (!functionFirst.ok) throw new Error(functionFirst.error);
    const fell = (functionFirst.recap as VpRecap).changes.leadership.filter((u) => u.change === 'trusts you less');
    expect(fell.map((u) => u.id).sort()).toEqual([p1, p2].sort());
    for (const u of fell) expect(u.because).toContain('putting your function first');
  });

  // @spec VP-RECAP-015
  it('says how many of the year’s heads have arrived, and that the rest arrive by the year’s end', () => {
    const { level, sim } = vp(3);
    const planned = { ...structuredClone(level), year: { quarter: 1, given: 9, arrived: 0, due: [3, 2, 2, 2], askedMore: false } } as VpState;
    const first = ok(endQuarter(planned, sim));
    expect(first.recap.routine.habits).toContain("3 of the year's 9 new heads have arrived; the other 6 arrive by the year's end.");
    const all = { ...structuredClone(planned), year: { ...planned.year!, arrived: 7, due: [2] } } as VpState;
    expect(ok(endQuarter(all, sim)).recap.routine.habits).toContain("9 of the year's 9 new heads have arrived.");
  });
});

describe('directors who quit', () => {
  // @spec VP-RECAP-002
  it('reports each director who quit in the quarter just played, with what led to it and the last thing between you', () => {
    const { level, sim } = vp(3);
    const lead = leaderOf(sim, level.divisionIds[0]!)!;
    const end = sim.week + T.weeksPerQuarter;
    const after = { ...structuredClone(sim), week: end };
    Object.assign(after.people[lead]!, { status: 'departed', departure: { week: sim.week, reason: 'quit' }, lowMotivationWeeks: 6, highStressWeeks: 0, trust: 70 });
    after.people[lead]!.history.push({ week: sim.week - 2, cause: { kind: 'rule', ruleId: 'x' }, note: 'Wanted a bigger remit' });
    expect(quitLastQuarter(level, after)).toEqual([{ personId: lead, name: sim.people[lead]!.name, lowMotivationWeeks: 6, highStressWeeks: 0, lowTrust: false, lastMemory: 'Wanted a bigger remit' }]);
    expect(quitLastQuarter(level, { ...after, week: end + T.weeksPerQuarter })).toEqual([]);
  });

  // @spec VP-RECAP-003
  it('reports each division that lost heads in the quarter just played, and how many were rated meets or better', () => {
    const { level: l0, sim } = vp(3);
    const level = { ...structuredClone(l0), knownRatings: knownRatings(l0.divisionIds, sim) };
    const [d1, d2] = level.divisionIds as [string, string];
    const after = structuredClone(sim);
    after.week = after.week + T.weeksPerQuarter;
    const a = after.teams[d1]!.aggregate!;
    const keep = a.ratings.meets > 0 ? 'meets' : a.ratings.exceeds > 0 ? 'exceeds' : 'outstanding';
    const other = a.ratings.unrated > 0 ? 'unrated' : a.ratings.partial > 0 ? 'partial' : 'below';
    a.headcount = a.headcount - 2;
    a.ratings[keep] = a.ratings[keep] - 1;
    a.ratings[other] = a.ratings[other] - 1;
    a.motivation = 90;
    a.stress = 80;
    const advanced = afterAdvanceVp(level, after).level;
    // @spec VP-RECAP-010
    // The recap's goals count the same people, though they left as the simulation advanced.
    const counting = { ...level, goals: [{ id: 'kept', kind: 'fewRegretted' as const, week: level.startWeek }] };
    expect(afterAdvanceVp(counting, after).level.goalsTold).toEqual([{ text: expect.stringContaining('people you would want to keep'), progress: "1 person you'd have kept left this period" }]);
    expect(headsLostLastQuarter(advanced, after)).toEqual([{ divisionId: d1, name: sim.teams[d1]!.name, count: 2, regretted: 1, cause: 'stress' }]);
    expect(headsLostLastQuarter(advanced, after).some((x) => x.divisionId === d2)).toBe(false);
    expect(headsLostLastQuarter(advanced, { ...after, week: after.week + T.weeksPerQuarter })).toEqual([]);
  });
});

describe('goals, the scorecard and reviews', () => {
  // @spec VP-GOAL-001, VP-GOAL-002, VP-GOAL-003
  it('sets two or three goals each period, shows their progress, and scores each as a measure', () => {
    const { level, sim } = vp(10);
    const begun = beginQuarter(level, sim);
    expect(begun.goals.length).toBeGreaterThanOrEqual(2);
    expect(begun.goals.length).toBeLessThanOrEqual(3);
    expect(begun.goals.map((g) => g.kind)).toContain('fewRegretted');
    const view = vpLevel.view(begun, sim) as { goals: { text: string; progress: string }[] };
    expect(view.goals).toHaveLength(begun.goals.length);
    for (const g of view.goals.filter((x) => x.text.includes("would want to keep"))) expect(g.progress).toMatch(/this period$/);
    const measures = assessVp(begun, sim).measures.map((m) => m.id);
    for (const g of begun.goals) expect(measures).toContain(`goal:${g.id}`);
  });

  // @spec VP-GOAL-002
  it('says a company priority done by its deadline lands when the quarter ends, not that it is unset', () => {
    const { level, sim } = vp(10);
    const p = Object.values(sim.projects).find((x) => x.status === 'active')!;
    const set = { ...level, priority: { projectId: p.id, divisionId: p.teamId, stake: 5, week: sim.week, spreadSlow: 0 } };
    const goal = { id: 'g', kind: 'landPriority' as const, week: sim.week };
    const done = (week: number) => ({ ...sim, projects: { ...sim.projects, [p.id]: { ...p, status: 'completed' as const } } , week });
    expect(goalStatus(goal, { ...set, completions: { ...set.completions, [p.id]: p.deadlineWeek } }, done(p.deadlineWeek))).toMatchObject({ progress: 'Done: it lands when the quarter ends', achieved: false });
    // done after its deadline, it will not land
    expect(goalStatus(goal, { ...set, completions: { ...set.completions, [p.id]: p.deadlineWeek + 1 } }, done(p.deadlineWeek + 1)).progress).not.toMatch(/lands when/);
    expect(goalStatus(goal, set, sim).progress).toBe(`${Math.floor((100 * p.progress) / p.scope)}% done`);
  });

  // @spec VP-GOAL-004, VP-END-003, VP-GOAL-001
  it('sets the regretted-attrition target from the function’s size as the period began, and agrees with the goal on how many is too many', () => {
    const { level, sim } = vp(10);
    const begun = beginQuarter(level, sim);
    const heads = begun.divisionIds.reduce((n, d) => n + sim.teams[d]!.aggregate!.headcount, 0);
    expect(begun.periodHeads).toBe(heads);
    const R = T.regretted;
    const tol = T.review_targets.regrettedAttrition.tolerance;
    for (const periodHeads of [40, 100, 140, 200]) {
      const l = { ...begun, periodHeads };
      const target = Math.max(R.floor, Math.floor(periodHeads * R.perHead));
      expect(assessVp(l, sim).measures.find((x) => x.id === 'regrettedAttrition')!.target).toBe(target);
      // the measure is below target exactly when the goal is missed: more than the goal's limit
      const goal = l.goals.find((g) => g.kind === 'fewRegretted')!;
      for (const lost of [target + tol, target + tol + 1]) {
        const lose = { ...l, regretted: [{ week: sim.week, count: lost }] };
        const later = { ...sim, week: sim.week + 1 };
        const below = assessVp(lose, later).measures.find((x) => x.id === 'regrettedAttrition')!;
        const missed = !goalStatus(goal, lose, later).achieved;
        expect(missed).toBe(lost > target + tol);
        expect(below.value > below.target + below.tolerance).toBe(missed);
      }
      expect(goalStatus(goal, l, sim).text).toBe(`Lose no more than ${target + tol} of the people you would want to keep`);
    }
  });

  // @spec VP-END-001, VP-END-002, VP-END-003
  it('steps thirteen weeks, reviews every two quarters, and scores priorities, the function’s health and the leadership team’s confidence', () => {
    const { level, sim } = vp(10);
    expect(VP_LEVEL.weeksPerStep).toBe(13);
    expect(reviewDue(level, sim)).toBe(false);
    expect(reviewDue(level, at(sim, sim.week + 13))).toBe(false);
    expect(reviewDue(level, at(sim, sim.week + 26))).toBe(true);
    const card = vpScorecard(level, sim);
    expect(card.business.prioritiesLanded).toBeNull();
    expect(card.confidence.ceo).toBe(sim.people[level.ceoId]!.trust);
    const ids = assessVp(level, sim).measures.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining(['projectsOnTime', 'regrettedAttrition', 'motivation', 'stress', 'ceoConfidence', 'peerConfidence']));
    const landed = { ...level, priorityResults: [{ week: sim.week + 1, projectId: 'pp1', landed: true }] };
    expect(vpScorecard(landed, at(sim, sim.week + 26)).business.prioritiesLanded).toBe(1);
  });

  // @spec VP-END-004, VP-END-005
  it('opens promotion from the third review and has its last review at quarter twelve', () => {
    const { level, sim } = vp(10);
    const atQuarter = (q: number) => assessVp(level, at(sim, sim.week + q * 13));
    expect(atQuarter(4)).toMatchObject({ promotionPossible: false, lastReview: false, reviewsUntilPromotion: 1 });
    expect(atQuarter(6)).toMatchObject({ promotionPossible: true, lastReview: false, reviewsLeft: 3 });
    expect(atQuarter(12)).toMatchObject({ promotionPossible: true, lastReview: true, reviewsLeft: 0 });
  });

  // @spec VP-END-006
  it('reports burnout after two quarters in a row at the edge', () => {
    const { level, sim } = vp(10);
    const edge = set(sim, [{ type: 'value', target: { kind: 'player' }, field: 'stress', amount: LINE_TUNING.burnoutThreshold + 5 - sim.player.stress, cause: RULE }]);
    const once = afterAdvanceVp(level, edge);
    expect(once.burnedOut).toBe(false);
    expect(afterAdvanceVp(once.level, edge).burnedOut).toBe(true);
    expect(band(100 - edge.player.stress)).toBeLessThanOrEqual(1);
  });
});

describe('the turn loop contract', () => {
  const deps: Dependencies = { levels: [lineManagerLevel, seniorManagerLevel, directorLevel, vpLevel], review: conductReview };

  /** A run handed straight up three times to outside hires, at the start of the VP level. */
  function atVp(seed: number): Run {
    let run: Run = newRun(seed, CONTENT, deps);
    for (const level of [seniorManagerLevel, directorLevel, vpLevel]) {
      run = { ...run, phase: 'handover', handoverChoices: level.handoverChoices!(run.level, run.sim) };
      const r = applyCommand(run, { kind: 'handover', choice: 'hire' }, CONTENT, deps);
      if (!r.ok) throw new Error(r.error);
      run = r.run;
    }
    return run;
  }

  // @spec VP-CONTRACT-001, VP-END-007, VP-STATE-001
  it('takes over a director run, steps thirteen weeks, and plays twelve quarters without error, the same every time', () => {
    const play = (seed: number) => {
      let run = atVp(seed);
      expect(run.levelId).toBe('vp');
      for (let step = 0; step < 400 && run.phase !== 'ended'; step++) {
        const command = run.phase === 'review' ? { kind: 'acknowledge' as const } : run.week.find((m) => m.status === 'open') ? { kind: 'wait' as const } : { kind: 'endWeek' as const };
        const r = applyCommand(run, command, CONTENT, deps);
        if (!r.ok) throw new Error(`${command.kind}: ${r.error}`);
        run = r.run;
      }
      return run;
    };
    for (const seed of [1, 2, 3]) {
      const run = play(seed);
      expect(run.phase).toBe('ended');
      expect(['stayed', 'burnout', 'managedOut', 'completed']).toContain(run.ending);
      expect(JSON.parse(JSON.stringify(run.level))).toEqual(run.level);
      expect(play(seed)).toEqual(run);
    }
    const begun = atVp(4);
    const held = vpLevel.beginWeek(shippedBy(begun.level as VpState, begun.sim, 9), begun.sim);
    const days = vpLevel.moments(held, begun.sim).map((m) => m.day);
    expect(days.at(-1)).toBe(12 * 5 + 4);
  });

  // @spec VP-CONTRACT-001
  it('closes a moment that can no longer be answered', () => {
    const { level, sim } = vp(11);
    const [a, b] = leads(level, sim);
    const l = withMoment(level, { kind: 'odds', personId: a!, otherId: b! }, ['leave']);
    expect(vpLevel.moments(l, sim)[0]!.open).toBe(true);
    const gone = set(sim, [{ type: 'remove', personId: b!, reason: 'quit', cause: RULE }]);
    expect(vpLevel.moments(l, gone)[0]!.open).toBe(false);
  });
});
