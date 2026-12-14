import { readFileSync } from 'node:fs';
import { realContent } from '../../balance/harness';
import { describe, expect, it } from 'vitest';
import { PERSONALITIES } from '../../../src/personalities';
import { CALLBACKS, LINE_TUNING, NAMES, WORK_KINDS, beginWeek, chooseMoment, setHabit, view, type LineState, type WorkItem } from '../../../src/levels/line-manager';
import { recall } from '../../../src/levels/line-manager/callbacks';
import { workChoices } from '../../../src/levels/line-manager/work';
import type { Person, SimState } from '../../../src/sim';
import { begin, choose, end, engineers, expectRefused, habit, momentFor, patch, projects, quietRun, run, seeds, teamOf, withItem } from './fixtures';

/** Average number of work items of a kind arriving in one week, over many seeds, for a state shaped by `shape`. */
function arrivals(kind: WorkItem['kind'], shape: (s: SimState) => void, n = 60): number {
  let total = 0;
  for (const seed of seeds(n)) {
    const { level, sim } = run(seed);
    const shaped = patch(sim, shape);
    total += beginWeek({ ...level, items: [] }, shaped).items.filter((d) => d.kind === kind).length;
  }
  return total / n;
}

const project = (sim: SimState) => ({ kind: 'project' as const, id: projects(sim)[0]! });

/** A quiet run with one design review open and presented as a work moment. */
function oneReview(difficulty = 50, setup: (s: SimState) => void = () => {}) {
  const q = quietRun(1);
  const sim = patch(q.sim, setup);
  const { level, id } = withItem(q.level, { kind: 'designReview', subject: project(sim), size: 5, difficulty, lastWeek: sim.week + 2 });
  return { level: begin(level, sim), sim, id };
}

describe('arrivals', () => {
  // @spec LINE-INBOX-001
  it('brings more on-call pages to riskier projects, from the level’s own generator', () => {
    const calm = arrivals('onCall', (s) => Object.values(s.projects).forEach((p) => Object.assign(p, { risk: 5, techDebt: 5 })));
    const risky = arrivals('onCall', (s) => Object.values(s.projects).forEach((p) => Object.assign(p, { risk: 95, techDebt: 95 })));
    expect(risky).toBeGreaterThan(calm);
    const { level, sim } = run(4);
    const before = structuredClone(sim);
    const arrived = beginWeek(level, sim);
    expect(sim).toEqual(before);
    expect(arrived.rngState).not.toBe(level.rngState);
  });

  // @spec LINE-INBOX-002
  it('brings work intake while the team has fewer than two active projects and someone on it is strained', () => {
    const { level, sim } = run(1);
    const one = patch(sim, (s) => {
      s.projects[projects(sim)[0]!]!.status = 'completed';
      for (const id of engineers(sim)) s.people[id]!.stress = 10;
      s.people[engineers(sim)[0]!]!.stress = 70;
    });
    const intake = (state: SimState) => beginWeek({ ...level, items: [] }, state).items.filter((i) => i.kind === 'workIntake');
    expect(intake(one)).toHaveLength(1);
    // with room on the team, the player's manager assigns the work instead (LINE-INBOX-014)
    expect(intake(patch(one, (s) => (s.people[engineers(sim)[0]!]!.stress = 10)))).toHaveLength(0);
    expect(intake(patch(sim, (s) => (s.people[engineers(sim)[0]!]!.stress = 70)))).toHaveLength(0);
  });

  // @spec LINE-INBOX-014
  it('has the player’s manager assign new work at the week’s end while the team has room', () => {
    const q = quietRun(1);
    const calm = (s: SimState) => { for (const id of engineers(q.sim)) s.people[id]!.stress = 10; };
    const one = patch(q.sim, (s) => { s.projects[projects(q.sim)[0]!]!.status = 'completed'; calm(s); });
    const ended = end(q.level, one);
    const added = projects(ended.sim).filter((p) => !projects(one).includes(p));
    expect(added).toHaveLength(1);
    expect(ended.recap.assigned).toEqual([{ projectId: added[0], name: ended.sim.projects[added[0]!]!.name }]);
    expect(new Set(Object.values(ended.sim.projects).map((p) => p.name)).size).toBe(Object.keys(ended.sim.projects).length);
    // not with someone strained, an offer open, or soon after a no
    expect(end(q.level, patch(one, (s) => (s.people[engineers(q.sim)[0]!]!.stress = 70))).recap.assigned).toEqual([]);
    expect(end(withItem(q.level, { kind: 'workIntake', subject: { kind: 'team', id: teamOf(one) }, lastWeek: one.week + 2 }).level, one).recap.assigned).toEqual([]);
    expect(end({ ...q.level, intakeDeclinedWeek: one.week - 1 }, one).recap.assigned).toEqual([]);
    // two active projects are enough
    expect(end(q.level, patch(q.sim, calm)).recap.assigned).toEqual([]);
  });

  // @spec LINE-INBOX-002
  it('waits eight weeks after work intake is declined or let expire before offering more', () => {
    const q = quietRun(1);
    const one = patch(q.sim, (s) => { s.week = 4; s.projects[projects(q.sim)[0]!]!.status = 'completed'; s.people[engineers(q.sim)[0]!]!.stress = 70; });
    const { level, id } = withItem(q.level, { kind: 'workIntake', subject: { kind: 'team', id: teamOf(one) }, size: 2, lastWeek: 4 });
    const l = begin(level, one);
    const intake = (lv: typeof l, week: number) => beginWeek({ ...lv, items: [] }, patch(one, (s) => (s.week = week))).items.filter((i) => i.kind === 'workIntake');
    const declined = choose(l, one, momentFor(l, id).id, 'decline').level;
    for (const week of [5, 8, 12]) expect(intake(declined, week)).toHaveLength(0);
    expect(intake(declined, 13)).toHaveLength(1);
    // letting it expire counts the same
    const expired = end(l, one).level;
    expect(intake(expired, 12)).toHaveLength(0);
    expect(intake(expired, 13)).toHaveLength(1);
  });

  // @spec LINE-INBOX-013
  it('has the player’s manager assign a project after four weeks in a row with none', () => {
    const q = quietRun(1);
    // someone strained, so the player's manager waits for the player rather than assigning work at once (LINE-INBOX-014)
    const idle = patch(q.sim, (s) => { Object.values(s.projects).forEach((p) => (p.status = 'completed')); s.people[engineers(q.sim)[0]!]!.stress = 95; });
    let level = q.level;
    let sim = idle;
    for (let week = 1; week <= 3; week++) {
      const ended = end(level, patch(sim, (s) => (s.week = week)));
      expect(ended.recap.assigned).toEqual([]);
      level = ended.level;
      sim = ended.sim;
    }
    const fourth = end(level, patch(sim, (s) => (s.week = 4)));
    const added = projects(fourth.sim);
    expect(added).toHaveLength(1);
    expect(NAMES.projects).toContain(fourth.sim.projects[added[0]!]!.name);
    expect(fourth.recap.assigned).toEqual([{ projectId: added[0], name: fourth.sim.projects[added[0]!]!.name }]);
    // a week with a project breaks the run of idle weeks
    const busy = end({ ...level, idleStreak: 2 }, patch(q.sim, (s) => (s.week = 4)));
    expect(busy.recap.assigned).toEqual([]);
    expect(busy.level.idleStreak).toBe(0);
  });

  // @spec LINE-INBOX-003
  it('gives items unique ids, a kind, subject, size, difficulty and last week from their kind', () => {
    const ids: string[] = [];
    for (const seed of seeds(10)) {
      const { level, sim } = run(seed);
      const s = patch(sim, (st) => (st.week = 3));
      for (const item of beginWeek(beginWeek({ ...level, items: [] }, s), s).items) {
        expect(item).toMatchObject({ arrivedWeek: 3, size: WORK_KINDS[item.kind].size, lastWeek: 3 + WORK_KINDS[item.kind].expiryWeeks });
        ids.push(`${seed}:${item.id}`);
      }
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  // @spec LINE-INBOX-010
  it('drops items whose subject is gone, without consequence', () => {
    const { level, sim } = quietRun(1);
    const { level: l } = withItem(level, { kind: 'customerRequest', subject: project(sim), lastWeek: 0 });
    const gone = patch(sim, (s) => (s.projects[projects(sim)[0]!]!.status = 'cancelled'));
    const ended = end(begin(l, gone), gone);
    expect(ended.level.items).toEqual([]);
    expect(ended.sim.player.reputation).toBe(gone.player.reputation);
  });
});

describe('work moments', () => {
  // @spec LINE-WORK-001, LINE-WORK-002
  it('offers doing it yourself, a safe pair of hands, a stretch, and pushing back', () => {
    const { level, sim, id } = oneReview(50, (s) => {
      const [a, b, c, ...rest] = Object.keys(s.people).sort();
      for (const id of rest) Object.assign(s.people[id]!, { skill: 10, stress: 50 });
      // Both who could take it are strained, so it is a moment rather than the team's (LINE-WORK-013).
      Object.assign(s.people[a!]!, { skill: 80, stress: 70 });
      Object.assign(s.people[b!]!, { skill: 80, stress: 65 });
      Object.assign(s.people[c!]!, { skill: 20, stress: 10 });
      s.projects[project(s).id]!.techDebt = 0;
    });
    const [, b, c] = engineers(sim);
    // Everyone whose skill reaches it is strained, so taking the project's reviews on is offered too (LINE-WORK-030).
    expect(momentFor(level, id).choices.map((x) => x.id)).toEqual(['self', `give:${b}`, `give:${c}`, 'takeOn', 'pushBack']);

    const intake = withItem(quietRun(1).level, { kind: 'workIntake', subject: { kind: 'team', id: teamOf(sim) } });
    expect(momentFor(begin(intake.level, sim), intake.id).choices.map((x) => x.id)).toEqual(['take', 'decline']);
  });

  // @spec LINE-INBOX-004, LINE-WORK-004
  it('resolves work done yourself at a stress cost growing with size, with a reaction', () => {
    const small = oneReview();
    const r = choose(small.level, small.sim, momentFor(small.level, small.id).id, 'self');
    expect(r.level.items).toEqual([]);
    expect(r.sim.player.stress).toBeGreaterThan(small.sim.player.stress);
    expect(r.reaction.length).toBeGreaterThan(0);
    const q = quietRun(1);
    const big = withItem(q.level, { kind: 'designReview', subject: project(q.sim), size: 10, lastWeek: 3 });
    const bl = begin(big.level, q.sim);
    const rb = choose(bl, q.sim, momentFor(bl, big.id).id, 'self');
    expect(rb.sim.player.stress - q.sim.player.stress).toBeGreaterThan(r.sim.player.stress - small.sim.player.stress);
  });

  // @spec LINE-INBOX-005, LINE-INBOX-006
  it('gives work to an engineer: stress, wants served, history, and growth on a stretch', () => {
    const { level, sim, id } = oneReview(90);
    const m = momentFor(level, id);
    const give = m.choices.find((c) => c.id.startsWith('give:'))!;
    const who = give.id.slice('give:'.length);
    const s = patch(sim, (st) => (st.people[who]!.want = 'growth'));
    const r = choose(level, s, m.id, give.id);
    expect(r.sim.people[who]!.stress).toBeGreaterThan(s.people[who]!.stress);
    expect(r.sim.people[who]!.wantServedWeek).toBe(s.week);
    expect(r.sim.people[who]!.history.at(-1)!.note).toBeTruthy();
    // a stretch: difficulty 90 against skill 50
    expect(r.sim.people[who]!.skill).toBeGreaterThan(s.people[who]!.skill);
    expect(r.sim.projects[project(sim).id]!.techDebt).toBeGreaterThan(s.projects[project(sim).id]!.techDebt);
    expect(r.level.items).toEqual([]);
  });

  // @spec LINE-INBOX-007
  it('raises an engineer’s stress once for each item given to them', () => {
    const quiet = quietRun(1);
    // everyone strained, so neither item is the team's routine work (LINE-WORK-013, LINE-WORK-015)
    const q = { ...quiet, sim: patch(quiet.sim, (s) => engineers(quiet.sim).forEach((id) => (s.people[id]!.stress = 65))) };
    const a = withItem(q.level, { kind: 'designReview', subject: project(q.sim), difficulty: 20, lastWeek: 3 });
    const b = withItem(a.level, { kind: 'customerRequest', subject: project(q.sim), difficulty: 20, lastWeek: 3 });
    let level = begin(b.level, q.sim);
    const give = (l: typeof level, ref: string) => momentFor(l, ref).choices.find((c) => c.id.startsWith('give:'))!.id;
    const first = give(level, a.id);
    const r1 = choose(level, q.sim, momentFor(level, a.id).id, first);
    const who = first.slice('give:'.length);
    const once = r1.sim.people[who]!.stress - q.sim.people[who]!.stress;
    level = r1.level;
    const r2 = choose(level, r1.sim, momentFor(level, b.id).id, `give:${who}`);
    expect(r2.sim.people[who]!.stress - q.sim.people[who]!.stress).toBe(2 * once);
  });

  // @spec LINE-WORK-003, LINE-INBOX-009
  it('leaves pushed-back work open until it expires with its consequence', () => {
    const { level, sim, id } = oneReview();
    const pushed = choose(level, sim, momentFor(level, id).id, 'pushBack');
    expect(pushed.level.items.map((i) => i.id)).toEqual([id]);
    const atDeadline = patch(pushed.sim, (s) => (s.week = pushed.level.items[0]!.lastWeek));
    const ended = end(pushed.level, atDeadline);
    expect(ended.level.items).toEqual([]);
    expect(ended.recap.expired.map((e) => e.itemId)).toEqual([id]);
    expect(ended.log.some((x) => x.cause.kind === 'rule')).toBe(true);
    expect(ended.sim.projects[project(sim).id]!.techDebt).toBeGreaterThan(atDeadline.projects[project(sim).id]!.techDebt);
  });

  // @spec LINE-INBOX-011, LINE-INBOX-012
  it('starts a project when work intake is taken on, and costs a little reputation to decline', () => {
    const q = quietRun(1);
    const { level, id } = withItem(q.level, { kind: 'workIntake', subject: { kind: 'team', id: teamOf(q.sim) }, size: 2, lastWeek: 0 });
    const l = begin(level, q.sim);
    const taken = choose(l, q.sim, momentFor(l, id).id, 'take');
    const added = projects(taken.sim).filter((p) => !projects(q.sim).includes(p));
    expect(added).toHaveLength(1);
    expect(NAMES.projects).toContain(taken.sim.projects[added[0]!]!.name);
    expect(taken.sim.player.stress).toBeGreaterThan(q.sim.player.stress);
    for (const e of engineers(q.sim)) {
      expect(taken.sim.people[e]!.stress).toBeGreaterThan(q.sim.people[e]!.stress);
      expect(taken.sim.people[e]!.history.map((h) => h.note)).toContain('Took on new work while stretched');
    }
    const declined = choose(l, q.sim, momentFor(l, id).id, 'decline');
    const expired = end(l, q.sim);
    expect(declined.sim.player.reputation).toBeLessThan(q.sim.player.reputation);
    expect(declined.sim.player.reputation).toBeGreaterThan(expired.sim.player.reputation);
  });

  // @spec LINE-WORK-016
  it('says that work done yourself came out of your own energy', () => {
    const { level, sim, id } = oneReview(20);
    const m = momentFor(level, id);
    expect(choose(level, sim, m.id, 'self').reaction).toMatch(/your own energy/);
  });

  // @spec LINE-WORK-004
  it('words the reaction for the personality of the engineer involved', () => {
    const reactions = new Set<string>();
    for (const personality of PERSONALITIES) {
      const { level, sim, id } = oneReview(20);
      const m = momentFor(level, id);
      const give = m.choices.find((c) => c.id.startsWith('give:'))!;
      const s = patch(sim, (st) => (st.people[give.id.slice(5)]!.personality = personality));
      reactions.add(choose(level, s, m.id, give.id).reaction.replace(s.people[give.id.slice(5)]!.name, 'NAME'));
    }
    expect(reactions.size).toBeGreaterThan(1);
  });
});

/** A night page on call for the first engineer, whose skill is given, against a difficulty-60 page. */
function paged(skill: number) {
  const q = quietRun(1);
  const onCall = engineers(q.sim)[0]!;
  const sim = patch(q.sim, (s) => (s.people[onCall]!.skill = skill));
  const { level, id } = withItem(q.level, { kind: 'onCall', subject: project(sim), size: 8, difficulty: 60, lastWeek: sim.week });
  return { level: begin(level, sim), sim, id, onCall };
}

describe('on-call moments', () => {
  // @spec LINE-WORK-005
  it('offers rolling back, backing up, taking over, or leaving it to the engineer on call', () => {
    const p = project(quietRun(1).sim).id;
    const out = paged(30);
    const mo = momentFor(out.level, out.id);
    // With nobody backing the rota up, the standing answer is offered too (LINE-MOMENT-020).
    expect(mo.choices.map((c) => c.id)).toEqual(['rollBack', 'backUp', 'backUpRota', 'takeOver', 'leave']);
    expect(mo.personId).toBe(out.onCall);
    expect(paged(90).level.moments.filter((m) => m.kind === 'onCall')).toEqual([]);
    const leftOut = choose(out.level, out.sim, mo.id, 'leave');
    const backed = choose(out.level, out.sim, mo.id, 'backUp');
    const took = choose(out.level, out.sim, mo.id, 'takeOver');
    expect(leftOut.sim.projects[p]!.risk).toBeGreaterThan(backed.sim.projects[p]!.risk);
    expect(backed.sim.projects[p]!.risk).toBeGreaterThan(took.sim.projects[p]!.risk - 1);
    expect(backed.sim.people[out.onCall]!.skill).toBeGreaterThan(out.sim.people[out.onCall]!.skill);
    expect(took.sim.player.stress - out.sim.player.stress).toBeGreaterThan(backed.sim.player.stress - out.sim.player.stress);
    expect(backed.sim.player.stress).toBeGreaterThan(out.sim.player.stress);
    expect(leftOut.sim.player.stress).toBe(out.sim.player.stress);
    expect(leftOut.sim.people[out.onCall]!.stress).toBeGreaterThan(out.sim.people[out.onCall]!.stress);
  });

  // @spec LINE-MOMENT-020
  it('offers to back them up and put a backup on the rota from now on, which sets the habit and says so', () => {
    const out = paged(30);
    const mo = momentFor(out.level, out.id);
    expect(mo.choices.find((c) => c.id === 'backUpRota')?.label).toBe('Back them up, and put a backup on the rota from now on');
    const once = choose(out.level, out.sim, mo.id, 'backUp');
    const rota = choose(out.level, out.sim, mo.id, 'backUpRota');
    // the page itself goes as backing them up does
    expect(rota.sim).toEqual(once.sim);
    expect(rota.level.habits.nightPages).toBe('backup');
    expect(end(rota.level, rota.sim).recap.habitChanges).toContain('Night pages now have a backup on the rota.');
    // with a backup already on the rota, or the player taking pages, it is not offered
    for (const setting of ['backup', 'me']) {
      const q = quietRun(1);
      const l = habit(q.level, q.sim, 'nightPages', setting);
      const { level, id } = withItem(l, { kind: 'onCall', subject: project(q.sim), size: 8, difficulty: 99, lastWeek: q.sim.week });
      const made = begin(level, patch(q.sim, (s) => engineers(s).forEach((e) => (s.people[e]!.skill = 10))));
      for (const m of made.moments.filter((x) => x.ref === id)) expect(m.choices.some((c) => c.id === 'backUpRota'), setting).toBe(false);
    }
    // seniors on call alone get the offer too
    const q = quietRun(1);
    const seniors = habit(q.level, q.sim, 'nightPages', 'seniors');
    const weak = patch(q.sim, (s) => engineers(s).forEach((e) => (s.people[e]!.skill = 10)));
    const page = withItem(seniors, { kind: 'onCall', subject: project(q.sim), size: 8, difficulty: 99, lastWeek: q.sim.week });
    expect(momentFor(begin(page.level, weak), page.id).choices.some((c) => c.id === 'backUpRota')).toBe(true);
  });

  // @spec LINE-WORK-012
  it('ends the outage at once when the change is rolled back, at a cost in progress, teaching nobody', () => {
    const R = LINE_TUNING.rollBack;
    const out = paged(30);
    const p = project(out.sim).id;
    const start = patch(out.sim, (s) => (s.projects[p]!.progress = 20));
    const r = choose(out.level, start, momentFor(out.level, out.id).id, 'rollBack');
    expect(r.sim.projects[p]!.progress).toBe(20 - R.progress);
    expect(r.sim.projects[p]!.risk).toBe(start.projects[p]!.risk);
    expect(r.sim.player.reputation).toBe(start.player.reputation);
    expect(r.sim.people[out.onCall]!.stress).toBe(start.people[out.onCall]!.stress + R.stress);
    expect(r.sim.people[out.onCall]!.skill).toBe(start.people[out.onCall]!.skill);
    expect(r.level.items).toEqual([]);
    // says what it cost and what it did not give
    const name = start.people[out.onCall]!.name;
    const scope = start.projects[p]!.scope;
    const from = Math.floor((20 / scope) * 100);
    const to = Math.floor(((20 - R.progress) / scope) * 100);
    expect(r.reaction).toContain(from === to ? `${start.projects[p]!.name} loses a little of its progress.` : `${start.projects[p]!.name} goes back from ${from}% to ${to}% done.`);
    expect(r.reaction).toContain(`${name} learns nothing from it, so the next page like it comes to you too.`);
    const big = patch(out.sim, (s) => { s.projects[p]!.scope = 20; s.projects[p]!.progress = 10; });
    expect(choose(out.level, big, momentFor(out.level, out.id).id, 'rollBack').reaction).toContain(`${start.projects[p]!.name} goes back from 50% to ${Math.floor(((10 - R.progress) / 20) * 100)}% done.`);
    // never below zero
    const fresh = patch(out.sim, (s) => (s.projects[p]!.progress = 2));
    expect(choose(out.level, fresh, momentFor(out.level, out.id).id, 'rollBack').sim.projects[p]!.progress).toBe(0);
  });
});

/** A design review (or another kind) on the first project, with the project's tech debt and each engineer's skill and stress set. */
function review(debt: number, difficulty: number, people: Record<number, { skill: number; stress: number }>, kind: 'designReview' | 'customerRequest' = 'designReview') {
  const q = quietRun(1);
  const ids = engineers(q.sim);
  const sim = patch(q.sim, (s) => {
    s.projects[project(s).id]!.techDebt = debt;
    for (const id of ids) Object.assign(s.people[id]!, { skill: 10, stress: 10 });
    for (const [i, p] of Object.entries(people)) Object.assign(s.people[ids[Number(i)]!]!, p);
  });
  const made = withItem({ ...q.level, items: [] }, { kind, subject: project(sim), size: WORK_KINDS[kind].size, difficulty, lastWeek: sim.week + 2, id: 'r1' });
  return { level: begin(made.level, sim), sim, ids };
}
const hasMoment = (level: LineState, ref: string) => level.moments.some((m) => m.ref === ref && m.status === 'open');

describe('routine design reviews', () => {
  // @spec LINE-WORK-001, LINE-WORK-013
  it('hands a review someone can handle unstrained, on a project with no worse than moderate debt, to the least stressed of them, with no moment', () => {
    const r = review(10, 50, { 0: { skill: 70, stress: 30 }, 1: { skill: 55, stress: 20 }, 2: { skill: 30, stress: 0 } });
    expect(hasMoment(r.level, 'r1')).toBe(false);
    expect(r.level.routineWork).toEqual({ r1: r.ids[1] });
    // a debt worth paying down, a review beyond everyone, or only strained engineers who could take it: a moment
    expect(hasMoment(review(30, 50, { 0: { skill: 70, stress: 30 } }).level, 'r1'), 'moderate debt is still routine').toBe(false);
    expect(hasMoment(review(45, 50, { 0: { skill: 70, stress: 30 } }).level, 'r1')).toBe(true);
    expect(hasMoment(review(10, 90, { 0: { skill: 70, stress: 30 } }).level, 'r1')).toBe(true);
    const strained = review(10, 50, { 0: { skill: 70, stress: 65 } });
    expect(hasMoment(strained.level, 'r1')).toBe(true);
    expect(strained.level.routineWork).toEqual({});
  });

  // @spec LINE-WORK-013, LINE-WORK-020
  it('takes the player’s answer on an indebted project as standing for its next reviews, until its debt is worse or eight weeks pass', () => {
    const r = review(45, 50, { 0: { skill: 70, stress: 30 } });
    const answered = choose(r.level, r.sim, momentFor(r.level, 'r1').id, 'self');
    const next = (weeks: number, debt: number, level: LineState = answered.level) => {
      const sim = patch(answered.sim, (s) => {
        s.week = r.sim.week + weeks;
        s.projects[project(s).id]!.techDebt = debt;
      });
      const made = withItem({ ...level, items: [] }, { kind: 'designReview', subject: project(sim), size: WORK_KINDS.designReview.size, difficulty: 50, lastWeek: sim.week + 2, id: 'r2' });
      return hasMoment(begin(made.level, sim), 'r2');
    };
    expect(next(1, 45)).toBe(false);
    expect(next(LINE_TUNING.reviewSettledWeeks, 45)).toBe(false);
    expect(next(LINE_TUNING.reviewSettledWeeks + 1, 45), 'two months on it is a question again').toBe(true);
    expect(next(1, 65), 'a worse debt is a new question').toBe(true);
    expect(next(1, 45, r.level), 'never answered').toBe(true);
    // pushing back settles nothing
    expect(next(1, 45, choose(r.level, r.sim, momentFor(r.level, 'r1').id, 'pushBack').level)).toBe(true);
  });

  // @spec LINE-WORK-014
  it('has the engineer take it at the week’s end, as if given it, and says so in the recap', () => {
    const r = review(10, 50, { 0: { skill: 70, stress: 30 } });
    const who = r.ids[0]!;
    const done = end(r.level, r.sim);
    expect(done.level.items.some((i) => i.id === 'r1')).toBe(false);
    expect(done.sim.people[who]!.stress).toBe(30 + LINE_TUNING.work.delegateStress);
    expect(done.sim.people[who]!.history.filter((h) => h.week === r.sim.week).map((h) => h.note)).toContain('Took on a design review');
    expect(done.sim.projects[project(r.sim).id]!.techDebt).toBe(10);
    expect(done.recap.habits).toContain(`${r.sim.people[who]!.name} took 1 design review.`);
    expect(done.level.routineWork).toEqual({});
    // someone who left before the week's end leaves it open
    const gone = patch(r.sim, (s) => Object.assign(s.people[who]!, { status: 'departed', departure: { week: s.week, reason: 'quit' } }));
    expect(end(r.level, gone).level.items.some((i) => i.id === 'r1')).toBe(true);
  });
});

describe('routine customer requests', () => {
  // @spec LINE-WORK-001, LINE-WORK-015
  it('hands a request clearly within an unstrained engineer’s skill to the least stressed of them, with no moment, whatever the debt', () => {
    const r = review(90, 50, { 0: { skill: 70, stress: 30 }, 1: { skill: 65, stress: 20 }, 2: { skill: 55, stress: 0 } }, 'customerRequest');
    expect(hasMoment(r.level, 'r1')).toBe(false);
    expect(r.level.routineWork).toEqual({ r1: r.ids[1] });
    // beyond everyone, or only strained engineers who could take it: a moment, where a smaller change is the trade
    expect(hasMoment(review(10, 90, { 0: { skill: 70, stress: 30 } }, 'customerRequest').level, 'r1')).toBe(true);
    // only within reach, not clearly: still a moment, so the player decides who stretches for it
    expect(hasMoment(review(10, 50, { 0: { skill: 55, stress: 30 } }, 'customerRequest').level, 'r1')).toBe(true);
    expect(hasMoment(review(10, 50, { 0: { skill: 70, stress: 65 } }, 'customerRequest').level, 'r1')).toBe(true);
    // once the player has answered one, those within reach are routine for eight weeks
    const edge = review(10, 50, { 0: { skill: 55, stress: 30 } }, 'customerRequest');
    const answered = choose(edge.level, edge.sim, momentFor(edge.level, 'r1').id, 'smaller').level;
    const next = (weeks: number, level: LineState) => {
      const sim = patch(edge.sim, (s) => (s.week = edge.sim.week + weeks));
      const made = withItem({ ...level, items: [] }, { kind: 'customerRequest', subject: project(sim), size: WORK_KINDS.customerRequest.size, difficulty: 50, lastWeek: sim.week + 2, id: 'r2' });
      return hasMoment(begin(made.level, sim), 'r2');
    };
    expect(next(LINE_TUNING.requestSettledWeeks, answered)).toBe(false);
    expect(next(LINE_TUNING.requestSettledWeeks + 1, answered)).toBe(true);
    expect(next(1, choose(edge.level, edge.sim, momentFor(edge.level, 'r1').id, 'pushBack').level)).toBe(true);
  });

  // @spec LINE-WORK-014
  it('has the engineer take it at the week’s end, as if given it, and says so in the recap', () => {
    const r = review(10, 50, { 0: { skill: 70, stress: 30 } }, 'customerRequest');
    const who = r.ids[0]!;
    const done = end(r.level, r.sim);
    expect(done.level.items.some((i) => i.id === 'r1')).toBe(false);
    expect(done.sim.people[who]!.stress).toBe(30 + LINE_TUNING.work.delegateStress);
    expect(done.sim.people[who]!.history.filter((h) => h.week === r.sim.week).map((h) => h.note)).toContain('Took on a customer request');
    expect(done.sim.player.reputation).toBe(r.sim.player.reputation);
    expect(done.recap.habits).toContain(`${r.sim.people[who]!.name} took 1 customer request.`);
  });
});

describe('answering moments', () => {
  // @spec LINE-MOMENT-003
  it('refuses a closed moment or a choice it does not offer', () => {
    const { level, sim, id } = oneReview();
    const m = momentFor(level, id);
    for (const [momentId, choiceId] of [[m.id, 'shout'], ['no-such-moment', 'self']] as const) {
      const before = structuredClone({ level, sim });
      expectRefused(chooseMoment(level, sim, momentId, choiceId), level, sim, before.level, before.sim);
    }
    const answered = choose(level, sim, m.id, 'self');
    expect(chooseMoment(answered.level, answered.sim, m.id, 'self').ok).toBe(false);
  });
});

describe('callbacks', () => {
  /** A design review with one engineer offered, who remembers what the notes say, at the weeks before now given. */
  function remembering(memories: { note: string; weeksAgo: number }[]) {
    const { level, sim, id } = oneReview(20);
    const give = momentFor(level, id).choices.find((c) => c.id.startsWith('give:'))!;
    const who = give.id.slice('give:'.length);
    const withMemories = patch(sim, (s) => {
      s.week = 20;
      for (const m of memories) s.people[who]!.history.push({ week: 20 - m.weeksAgo, cause: { kind: 'action', actionId: 'test' }, note: m.note });
    });
    return { level, sim: withMemories, momentId: momentFor(level, id).id, choiceId: give.id, who };
  }
  const line = (note: string, name: string) => CALLBACKS[note]!.replaceAll('{name}', name);

  // @spec LINE-WORK-006
  it('ends the reaction with a line bringing up the most recent memory the table holds', () => {
    const r = remembering([
      { note: 'Handled a night page alone', weeksAgo: 5 },
      { note: 'You argued for them in calibration', weeksAgo: 2 },
      { note: 'Took on a design review', weeksAgo: 1 },
    ]);
    const name = r.sim.people[r.who]!.name;
    const out = choose(r.level, r.sim, r.momentId, r.choiceId);
    expect(out.reaction.endsWith(`${line('You argued for them in calibration', name)} ${name} trusts you more.`)).toBe(true);
    expect(out.reaction).not.toContain(line('Handled a night page alone', name));
  });

  // @spec LINE-WORK-023
  it('moves the trust of someone whose memory comes back, up or down by how they hold it, and says so', () => {
    const trustAfter = (note: string) => {
      const r = remembering([{ note, weeksAgo: 1 }]);
      const name = r.sim.people[r.who]!.name;
      const plain = remembering([{ note: 'Took on a design review', weeksAgo: 1 }]);
      const out = choose(r.level, r.sim, r.momentId, r.choiceId);
      const base = choose(plain.level, plain.sim, plain.momentId, plain.choiceId);
      return { name, reaction: out.reaction, delta: out.sim.people[r.who]!.trust - base.sim.people[r.who]!.trust };
    };
    const held = trustAfter('You signed off their hotel as an exception');
    expect(held.delta).toBe(LINE_TUNING.callbackTrust);
    expect(held.reaction.endsWith(`${held.name} trusts you more.`)).toBe(true);
    const against = trustAfter('Had the same idea parked twice');
    expect(against.delta).toBe(-LINE_TUNING.callbackTrust);
    expect(against.reaction.endsWith(`${against.name} trusts you less.`)).toBe(true);
    for (const note of ['Handled a night page alone', 'Rated partially meets on what they delivered', 'Talked about what they want from the job']) {
      const neither = trustAfter(note);
      expect(neither.delta, note).toBe(0);
      expect(neither.reaction.endsWith(line(note, neither.name)), note).toBe(true);
    }
  });

  // @spec LINE-WORK-023
  it('marks each memory in the table at most one way', () => {
    const marked = Object.keys(CALLBACKS).map((note) => { const e = recall('e1', 'Ada', note).effect; return e?.type === 'value' ? e.amount : 0; });
    expect(marked.every((a) => [0, LINE_TUNING.callbackTrust, -LINE_TUNING.callbackTrust].includes(a))).toBe(true);
    expect(marked.filter((a) => a > 0).length).toBeGreaterThan(50);
    expect(marked.filter((a) => a < 0).length).toBeGreaterThan(40);
  });

  // @spec LINE-WORK-006
  it('never brings up an earlier night page in the reaction to a night page', () => {
    const out = paged(30);
    const remember = (note: string) =>
      patch(out.sim, (s) => s.people[out.onCall]!.history.push({ week: s.week - 1, cause: { kind: 'action', actionId: 'line-manager.on-call' }, note }));
    const m = momentFor(out.level, out.id).id;
    for (const [note, choice] of [['Handled a night page with you', 'leave'], ['Handled a night page alone', 'backUp']] as const) {
      const r = choose(out.level, remember(note), m, choice);
      expect(r.reaction).not.toContain(CALLBACKS[note]!.replaceAll('{name}', out.sim.people[out.onCall]!.name));
      expect(r.level.calledBack).toEqual([]);
    }
    // a page memory still comes up elsewhere
    const review = remembering([{ note: 'Handled a night page with you', weeksAgo: 1 }]);
    expect(choose(review.level, review.sim, review.momentId, review.choiceId).reaction).toContain('sitting in on that page');
  });

  // @spec LINE-WORK-006, LINE-WORK-007
  it('calls back only memories from the last weeks that the table holds, each once', () => {
    const old = remembering([{ note: 'Handled a night page alone', weeksAgo: LINE_TUNING.callbackWeeks + 1 }]);
    const name = old.sim.people[old.who]!.name;
    expect(choose(old.level, old.sim, old.momentId, old.choiceId).reaction).not.toContain(line('Handled a night page alone', name));
    const routine = remembering([{ note: 'Took on a design review', weeksAgo: 1 }]);
    const plain = remembering([]);
    expect(choose(routine.level, routine.sim, routine.momentId, routine.choiceId).reaction).toBe(choose(plain.level, plain.sim, plain.momentId, plain.choiceId).reaction);
    // once called back, the same memory is not brought up again
    const once = remembering([{ note: 'Handled a night page alone', weeksAgo: 2 }]);
    const first = choose(once.level, once.sim, once.momentId, once.choiceId);
    expect(first.reaction).toContain(line('Handled a night page alone', name));
    const repeat = remembering([{ note: 'Handled a night page alone', weeksAgo: 2 }]);
    const again = choose({ ...repeat.level, calledBack: first.level.calledBack }, repeat.sim, repeat.momentId, repeat.choiceId);
    expect(again.reaction).not.toContain(line('Handled a night page alone', name));
  });

  // @spec LINE-WORK-007
  it('holds lines only for memories its situations and moments record, each naming the person', () => {
    expect(Object.keys(CALLBACKS).length).toBeGreaterThanOrEqual(15);
    // Notes from the compiled situations, so quoting in the files does not matter, and from the level's own moments.
    const written = new Set(realContent().flatMap((x) => x.choices.flatMap((c) => c.outcomes.flatMap((o) => o.effects.flatMap((e) => ('historyNote' in e && e.historyNote ? [e.historyNote] : []))))));
    const moments = readFileSync(new URL('../../../src/levels/line-manager/moments.ts', import.meta.url), 'utf8');
    for (const [note, text] of Object.entries(CALLBACKS)) {
      expect(text, note).toContain('{name}');
      expect(written.has(note) || moments.includes(`note: '${note}'`), `a memory recorded as "${note}"`).toBe(true);
    }
  });
});

/** A quiet run with one item of the kind open on the first project, whose tech debt is `debt`; a customer request is beyond everyone, so it is a moment. */
function oneOf(kind: 'designReview' | 'customerRequest', debt: number, id = 'w7', difficulty = kind === 'customerRequest' ? 95 : 50) {
  const q = quietRun(1);
  const sim = patch(q.sim, (s) => (s.projects[project(s).id]!.techDebt = debt));
  const made = withItem(q.level, { kind, subject: project(sim), size: WORK_KINDS[kind].size, difficulty, lastWeek: sim.week + 2, id });
  return { level: begin(made.level, sim), sim, id: made.id };
}
const edge = (b: number) => LINE_TUNING.bandEdges[b - 1]!;
const textOf = (level: LineState, sim: SimState, ref: string) => view(level, sim).moments.find((m) => m.id === momentFor(level, ref).id)!.text;

describe('the same engineer asked again', () => {
  /** A design review moment, with every engineer having taken `n` design reviews in the last few weeks. */
  const asked = (n: number) =>
    oneReview(50, (sim) => {
      for (const id of engineers(sim)) {
        sim.people[id]!.stress = 20;
        sim.people[id]!.want = 'growth';
        for (let i = 0; i < n; i++) sim.people[id]!.history.push({ week: sim.week - 1 - i, cause: { kind: 'rule', ruleId: 'test' }, note: 'Took on a design review' });
      }
    });
  const give = (level: LineState, ref: string) => momentFor(level, ref).choices.find((c) => c.id.startsWith('give:'))!;

  // @spec LINE-WORK-018
  it('says on the choice how many design reviews they took lately, once it is enough to wear on them', () => {
    const R = LINE_TUNING.repeat;
    const once = asked(R.count - 1);
    expect(give(once.level, once.id).label).toMatch(/^Give it to [^:]+$/);
    const again = asked(R.count);
    expect(give(again.level, again.id).label).toMatch(new RegExp(`^Give it to .+: their third design review in ${R.weeks} weeks, and it wears on them more than it grows them$`));
  });

  // @spec LINE-INBOX-005
  it('serves a want for recognition when the player gives someone a customer request, and not a design review', () => {
    for (const [kind, served] of [['customerRequest', true], ['designReview', false]] as const) {
      const one = oneOf(kind, 50, 'w7', 95);
      const c = give(one.level, one.id);
      const who = c.id.slice('give:'.length);
      const wants = patch(one.sim, (s) => Object.assign(s.people[who]!, { want: 'recognition', wantServedWeek: -5 }));
      expect(choose(one.level, wants, momentFor(one.level, one.id).id, c.id).sim.people[who]!.wantServedWeek === wants.week).toBe(served);
    }
  });

  // @spec LINE-WORK-019
  it('raises their stress more, and serves no want, when they are asked again', () => {
    const W = LINE_TUNING.work;
    const R = LINE_TUNING.repeat;
    const fresh = asked(0);
    const c0 = give(fresh.level, fresh.id);
    const p0 = c0.id.slice('give:'.length);
    const r0 = choose(fresh.level, fresh.sim, momentFor(fresh.level, fresh.id).id, c0.id);
    expect(r0.sim.people[p0]!.stress).toBe(20 + W.delegateStress);
    expect(r0.sim.people[p0]!.wantServedWeek).toBe(fresh.sim.week);
    const again = asked(R.count);
    const c1 = give(again.level, again.id);
    const p1 = c1.id.slice('give:'.length);
    const r1 = choose(again.level, again.sim, momentFor(again.level, again.id).id, c1.id);
    expect(r1.sim.people[p1]!.stress).toBe(20 + W.delegateStress + R.stress);
    expect(r1.sim.people[p1]!.wantServedWeek).toBe(again.sim.people[p1]!.wantServedWeek);
    expect(r1.sim.people[p1]!.history.at(-1)!.note).toBe('Took on a design review');
  });
});

describe('trades in routine work', () => {
  // @spec LINE-WORK-021
  it('also offers work to whoever has waited longest for what it would give them, and says so', () => {
    const { level, sim, id } = oneReview(50, (s) => {
      const [a, b, c, d, ...rest] = Object.keys(s.people).sort();
      for (const x of rest) Object.assign(s.people[x]!, { skill: 10, stress: 50 });
      for (const x of [a!, b!]) Object.assign(s.people[x]!, { skill: 80, stress: 70 });
      Object.assign(s.people[c!]!, { skill: 20, stress: 10 });
      Object.assign(s.people[d!]!, { skill: 20, stress: 20, want: 'growth' });
      s.projects[project(s).id]!.techDebt = 0;
    });
    const d = engineers(sim)[3]!;
    const item = level.items.find((w) => w.id === id)!;
    const week = sim.people[d]!.wantServedWeek + LINE_TUNING.wantShownWeeks;
    const known = { ...level, learnedWants: { [d]: { want: 'growth' as const, week: 0 } } };
    const labels = (l: LineState, s: SimState) => workChoices(l, s, item).filter((x) => x.id === `give:${d}`).map((x) => x.label);
    const later = { ...structuredClone(sim), week };
    expect(labels(known, later)).toEqual([`Give it to ${sim.people[d]!.name}: a chance to grow, after ${LINE_TUNING.wantShownWeeks} weeks without`]);
    expect(workChoices(known, later, item).filter((x) => x.id.startsWith('give:')).at(-1)!.id).toBe(`give:${d}`);
    // not before, nor when the player doesn't know, nor to someone strained, nor for a want it wouldn't serve
    expect(labels(known, { ...later, week: week - 1 })).toEqual([]);
    expect(labels({ ...known, learnedWants: {} }, later)).toEqual([]);
    const changed = (over: Partial<Person>) => { const s = structuredClone(later); Object.assign(s.people[d]!, over); return s; };
    expect(labels(known, changed({ stress: 70 }))).toEqual([]);
    expect(labels({ ...known, learnedWants: { [d]: { want: 'recognition', week: 0 } } }, changed({ want: 'recognition' }))).toEqual([]);
  });

  // @spec LINE-HABIT-024
  it('gives work someone waited for to whoever has waited longest, by the habit, as a stretch when it is one', () => {
    const q = quietRun(1);
    const setup = patch(q.sim, (s) => {
      const [a, b, c, d, ...rest] = Object.keys(s.people).sort();
      for (const x of rest) Object.assign(s.people[x]!, { skill: 10, stress: 50 });
      for (const x of [a!, b!]) Object.assign(s.people[x]!, { skill: 80, stress: 70 });
      Object.assign(s.people[c!]!, { skill: 20, stress: 10 });
      Object.assign(s.people[d!]!, { skill: 20, stress: 20, want: 'growth' });
      s.projects[project(s).id]!.techDebt = 0;
    });
    const d = engineers(setup)[3]!;
    const sim = { ...setup, week: setup.people[d]!.wantServedWeek + LINE_TUNING.wantShownWeeks };
    const known = { ...q.level, learnedWants: { [d]: { want: 'growth' as const, week: 0 } } };
    const made = (habitValue: string) => {
      const set = setHabit(known, sim, 'stretchWork', habitValue);
      if (!set.ok) throw new Error(set.error);
      const { level, id } = withItem(set.level, { kind: 'designReview', subject: project(sim), size: 5, difficulty: 50, lastWeek: sim.week + 2 });
      return { level: begin(level, sim), id };
    };
    // asked each time, it is a moment
    const asked = made('decide');
    expect(asked.level.moments.some((m) => m.ref === asked.id)).toBe(true);
    // by the habit, no moment, and it is theirs at the week's end: a stretch, so they grow and it falls short a little
    const given = made('waiting');
    expect(given.level.moments.some((m) => m.ref === given.id)).toBe(false);
    const after = end(given.level, sim);
    expect(after.sim.people[d]!.skill).toBe(sim.people[d]!.skill + LINE_TUNING.work.stretchSkill);
    expect(after.sim.people[d]!.stress).toBeGreaterThan(sim.people[d]!.stress);
    expect(after.sim.people[d]!.history.some((n) => n.note === 'Took on a design review')).toBe(true);
    expect(after.recap.habits).toContain(`${sim.people[d]!.name} took the design review they had waited for.`);
    expect(after.level.items.some((i) => i.id === given.id)).toBe(false);
    // and the habit's setting is checked like any other
    expect(setHabit(known, sim, 'stretchWork', 'sometimes').ok).toBe(false);
  });

  // @spec LINE-WORK-002, LINE-WORK-008
  it('offers fixing the debt a design review touches once the project’s tech debt reaches the band, before pushing back', () => {
    const P = LINE_TUNING.payDown;
    // Beyond everyone, so a moment though the debt is low (LINE-WORK-013).
    const below = oneOf('designReview', edge(P.band) - 1, 'w7', 95);
    expect(momentFor(below.level, below.id).choices.map((c) => c.id)).not.toContain('payDown');
    const at = oneOf('designReview', edge(P.band), 'w7', 95);
    const ids = momentFor(at.level, at.id).choices.map((c) => c.id);
    expect(ids.at(-2)).toBe('payDown');
    expect(ids.at(-1)).toBe('pushBack');
  });

  // @spec LINE-WORK-009
  it('slows the project, lowers its tech debt and costs a little stress to fix the debt first', () => {
    const P = LINE_TUNING.payDown;
    const { level, sim, id } = oneOf('designReview', 60);
    const p = project(sim).id;
    const before = patch(sim, (s) => (s.projects[p]!.progress = 30));
    const r = choose(level, before, momentFor(level, id).id, 'payDown');
    expect(r.sim.projects[p]!.progress).toBe(30 - P.progress);
    expect(r.sim.projects[p]!.techDebt).toBe(60 - P.techDebt);
    expect(r.sim.player.stress).toBe(Math.min(100, before.player.stress + P.stress));
    expect(r.level.items).toEqual([]);
    expect(r.reaction.length).toBeGreaterThan(0);
  });

  // @spec LINE-WORK-002, LINE-WORK-010
  it('offers a smaller change for a customer request, before pushing back', () => {
    const { level, id } = oneOf('customerRequest', 0);
    const ids = momentFor(level, id).choices.map((c) => c.id);
    expect(ids.at(-2)).toBe('smaller');
    expect(ids.at(-1)).toBe('pushBack');
  });

  // @spec LINE-WORK-011
  it('costs less reputation than letting the request expire, and nobody’s stress, to offer a smaller change', () => {
    const { level, sim, id } = oneOf('customerRequest', 0);
    const start = patch(sim, (s) => (s.player.reputation = 50));
    const r = choose(level, start, momentFor(level, id).id, 'smaller');
    expect(r.sim.player.reputation).toBe(50 - LINE_TUNING.smallerChange.reputation);
    expect(LINE_TUNING.smallerChange.reputation).toBeLessThan(-LINE_TUNING.expiry.customerRequestReputation);
    expect(r.sim.player.stress).toBe(start.player.stress);
    for (const pid of engineers(sim)) expect(r.sim.people[pid]!.stress).toBe(start.people[pid]!.stress);
    expect(r.level.items).toEqual([]);
  });

  // @spec LINE-MOMENT-006
  it('describes a design review with its project, its tech debt and what waiting costs, in phrasings picked by the item’s number', () => {
    const texts = ['w1', 'w2', 'w3', 'w4'].map((n) => {
      const r = oneOf('designReview', 60, n);
      return textOf(r.level, r.sim, r.id);
    });
    const { sim } = oneOf('designReview', 60);
    for (const t of texts) {
      expect(t).toContain(sim.projects[project(sim).id]!.name);
      expect(t).toMatch(/tech debt is high/);
      expect(t).toMatch(/the debt rises/);
    }
    expect(new Set(texts).size).toBeGreaterThan(1);
    const again = oneOf('designReview', 60, 'w2');
    expect(textOf(again.level, again.sim, again.id)).toBe(texts[1]);
  });

  // @spec LINE-MOMENT-007
  it('describes a customer request with a named customer, its project and what waiting costs', () => {
    const texts = ['w1', 'w2', 'w3', 'w4'].map((n) => {
      const r = oneOf('customerRequest', 0, n);
      return textOf(r.level, r.sim, r.id);
    });
    const { sim } = oneOf('customerRequest', 0);
    for (const t of texts) {
      expect(t).toContain(sim.projects[project(sim).id]!.name);
      expect(NAMES.customers.some((c) => t.includes(c))).toBe(true);
      expect(t).toMatch(/your reputation slips/);
    }
    expect(new Set(texts).size).toBeGreaterThan(1);
  });
});

describe('design reviews piling up', () => {
  /** A team where everyone who could take a routine design review is strained, with `n` such reviews open. */
  function piling(n: number) {
    const q = quietRun(1);
    const p = projects(q.sim)[0]!;
    const sim = patch(q.sim, (s) => {
      for (const id of engineers(s)) Object.assign(s.people[id]!, { stress: 70, skill: 70 });
      s.projects[p]!.techDebt = 20;
      s.player.stress = 10;
    });
    let level = q.level;
    for (let i = 0; i < n; i++) level = withItem(level, { kind: 'designReview', subject: { kind: 'project', id: p }, size: 5, difficulty: 50, lastWeek: sim.week + 2 }).level;
    return { level: begin(level, sim), sim };
  }
  const reviews = (l: LineState) => l.moments.filter((m) => m.kind === 'work');

  // @spec LINE-WORK-017
  it('gathers the routine reviews nobody unstrained can take into one moment, with three choices for all of them', () => {
    const { level, sim } = piling(3);
    const ms = reviews(level);
    expect(ms).toHaveLength(1);
    expect(ms[0]!.refs).toHaveLength(3);
    expect(ms[0]!.choices.map((c) => c.id)).toEqual(['self', 'spread', 'pushBack']);
    const shown = view(level, sim).moments.find((m) => m.id === ms[0]!.id)!;
    expect(shown.title).toBe('Design reviews piling up');
    expect(shown.text).toMatch(/3 design reviews/);
    // One such review is a moment of its own, as before.
    const one = piling(1);
    expect(reviews(one.level)).toHaveLength(1);
    expect(reviews(one.level)[0]!.refs).toBeUndefined();
  });

  // @spec LINE-WORK-017
  it('applies a choice to each review as its own moment would', () => {
    const single = piling(1);
    const oneSelf = choose(single.level, single.sim, reviews(single.level)[0]!.id, 'self');
    const perReview = oneSelf.sim.player.stress - single.sim.player.stress;
    const { level, sim } = piling(3);
    const id = reviews(level)[0]!.id;
    // all yourself: three times the cost of one
    const self = choose(level, sim, id, 'self');
    expect(self.sim.player.stress - sim.player.stress).toBe(3 * perReview);
    expect(self.level.items.filter((i) => i.kind === 'designReview')).toEqual([]);
    expect(self.level.moments.find((m) => m.id === id)!.status).toBe('answered');
    // handed out: each to whoever can take it, as giving it to them would
    const spread = choose(level, sim, id, 'spread');
    const notes = engineers(sim).flatMap((e) => spread.sim.people[e]!.history.filter((h) => h.week === sim.week && h.note === 'Took on a design review'));
    expect(notes).toHaveLength(3);
    expect(spread.sim.player.stress).toBe(sim.player.stress);
    // pushed back: all left open to expire
    const pushed = choose(level, sim, id, 'pushBack');
    expect(pushed.level.items.filter((i) => i.kind === 'designReview')).toHaveLength(3);
    expect(pushed.level.moments.find((m) => m.id === id)!.status).toBe('answered');
  });
});

describe('taking a stretched team’s work on yourself', () => {
  /** A team all strained, a project whose reviews are not routine, and one item of `kind` on it as a moment. */
  function stretched(kind: 'designReview' | 'customerRequest' = 'designReview', shape: (s: SimState) => void = () => {}) {
    const q = quietRun(1);
    const p = projects(q.sim)[0]!;
    const sim = patch(q.sim, (s) => {
      for (const id of engineers(s)) Object.assign(s.people[id]!, { stress: 70, skill: 70 });
      s.projects[p]!.techDebt = 70;
      s.player.stress = 10;
      shape(s);
    });
    const added = withItem(q.level, { kind, subject: { kind: 'project', id: p }, size: 5, difficulty: 50, lastWeek: sim.week + 2 });
    return { level: begin(added.level, sim), sim, id: added.id, p, name: sim.projects[p]!.name };
  }
  const cost = Math.round(5 * LINE_TUNING.work.selfStressPerSize);

  // @spec LINE-WORK-030
  it('offers to take the project’s reviews or requests on yourself, after the engineers, when everyone who could take it is strained', () => {
    const { level, id, name } = stretched();
    const ids = momentFor(level, id).choices.map((c) => c.id);
    const take = momentFor(level, id).choices.find((c) => c.id === 'takeOn');
    expect(take?.label).toBe(`Take ${name}'s design reviews yourself until someone has room`);
    expect(ids.indexOf('takeOn')).toBeGreaterThan(ids.findLastIndex((c) => c.startsWith('give:')));
    const request = stretched('customerRequest');
    expect(momentFor(request.level, request.id).choices.find((c) => c.id === 'takeOn')?.label).toBe(`Take ${request.name}'s customer requests yourself until someone has room`);
    // someone able to take it who isn't strained: no offer
    const roomy = stretched('designReview', (s) => (s.people[engineers(s)[0]!]!.stress = 30));
    expect(momentFor(roomy.level, roomy.id).choices.some((c) => c.id === 'takeOn')).toBe(false);
    // nobody whose skill reaches it: no offer either
    const short = stretched('designReview', (s) => engineers(s).forEach((e) => (s.people[e]!.skill = 10)));
    expect(momentFor(short.level, short.id).choices.some((c) => c.id === 'takeOn')).toBe(false);
  });

  // @spec LINE-WORK-031
  it('does this one as doing it yourself would, and records the project’s kind of work as yours', () => {
    const { level, sim, id, p } = stretched();
    const self = choose(level, sim, momentFor(level, id).id, 'self');
    const took = choose(level, sim, momentFor(level, id).id, 'takeOn');
    expect(took.sim.player.stress).toBe(self.sim.player.stress);
    expect(took.level.items.some((i) => i.id === id)).toBe(false);
    expect(took.level.ownAnswers?.self).toContain(sim.week);
    expect(took.level.takenOn).toEqual([{ projectId: p, kind: 'designReview' }]);
  });

  // @spec LINE-WORK-032
  it('does the project’s later reviews yourself at the week’s end, with no moment, and says so', () => {
    const { level, sim, id, p, name } = stretched();
    const took = choose(level, sim, momentFor(level, id).id, 'takeOn');
    const other = projects(sim)[1];
    let next = withItem({ ...took.level, moments: [] }, { kind: 'designReview', subject: { kind: 'project', id: p }, size: 5, difficulty: 50, lastWeek: sim.week + 2 });
    const later = next.id;
    if (other) next = withItem(next.level, { kind: 'designReview', subject: { kind: 'project', id: other }, size: 5, difficulty: 50, lastWeek: sim.week + 2 });
    const l = begin(next.level, took.sim);
    expect(l.moments.some((m) => m.ref === later)).toBe(false);
    if (other) expect(l.moments.some((m) => m.ref === next.id)).toBe(true);
    const fresh = { ...l, energySpent: 0, ownAnswers: { self: [], smaller: [] } };
    const ended = end(fresh, took.sim);
    // the same week without it, and with a choice that cost energy, so no rest either way
    const without = end({ ...fresh, energySpent: 1, items: fresh.items.filter((i) => i.id !== later), takenWork: [] }, took.sim);
    // what doing it costs, no more (no repeat stress) and no less (no rest that week)
    expect(ended.sim.player.stress - without.sim.player.stress).toBe(cost);
    expect(ended.level.ownAnswers?.self).toContain(took.sim.week);
    expect(ended.level.items.some((i) => i.id === later)).toBe(false);
    expect(ended.recap.habits).toContain(`You took 1 design review on ${name} yourself, until someone has room.`);
  });

  // @spec LINE-WORK-033
  it('hands the work back as a week begins with someone below strained, and drops it when the project ends', () => {
    const { level, sim, id, p, name } = stretched();
    const took = choose(level, sim, momentFor(level, id).id, 'takeOn');
    const eased = patch(took.sim, (s) => (s.people[engineers(s)[1]!]!.stress = 30));
    const begun = beginWeek({ ...took.level, moments: [] }, eased);
    expect(begun.takenOn ?? []).toEqual([]);
    expect(begun.habitNotes).toContain(`${eased.people[engineers(eased)[1]!]!.name} has room again, so ${name}'s design reviews go back to the team.`);
    // still strained, still yours
    const still = beginWeek({ ...took.level, moments: [] }, took.sim);
    expect(still.takenOn).toEqual([{ projectId: p, kind: 'designReview' }]);
    // the project done: dropped, with nothing said
    const done = patch(took.sim, (s) => (s.projects[p]!.status = 'completed'));
    const after = beginWeek({ ...took.level, moments: [] }, done);
    expect(after.takenOn ?? []).toEqual([]);
    expect(after.habitNotes.some((n) => n.includes('go back to the team'))).toBe(false);
  });
});

describe('offers that differ', () => {
  /** A team with one active project and someone strained, so new work arrives as an offer, numbered after `count` items. */
  function offered(count: number, shape: (s: SimState) => void = () => {}) {
    const { level, sim } = run(1);
    const one = patch(sim, (s) => {
      s.projects[projects(sim)[0]!]!.status = 'completed';
      for (const id of engineers(sim)) Object.assign(s.people[id]!, { stress: 10, want: 'stability', wantServedWeek: s.week });
      s.people[engineers(sim)[0]!]!.stress = 70;
      shape(s);
    });
    const l = beginWeek({ ...level, items: [], counters: { ...level.counters, item: count } }, one);
    return { level: l, sim: one, item: l.items.find((i) => i.kind === 'workIntake')! };
  }

  // @spec LINE-INBOX-015
  it('makes each offer a launch, a handover or a rewrite for someone who wants one, in turn', () => {
    expect(offered(0).item.offer).toEqual({ kind: 'launch' });
    expect(offered(1).item.offer).toEqual({ kind: 'handover' });
    // A rewrite for whoever has wanted growth or autonomy longest; a launch when nobody does.
    const [, b, c] = engineers(run(1).sim);
    const wanting = offered(2, (s) => {
      Object.assign(s.people[b!]!, { want: 'growth', wantServedWeek: 0 });
      Object.assign(s.people[c!]!, { want: 'autonomy', wantServedWeek: 1 });
    });
    expect(wanting.item.offer).toEqual({ kind: 'rewrite', engineerId: b });
    expect(offered(2).item.offer).toEqual({ kind: 'launch' });
  });

  // @spec LINE-INBOX-016
  it('takes each kind at its own cost and gain', () => {
    const take = (o: ReturnType<typeof offered>) => choose(o.level, o.sim, momentFor(o.level, o.item.id).id, 'take');
    const launch = offered(0);
    expect(take(launch).sim.player.reputation - launch.sim.player.reputation).toBe(LINE_TUNING.work.launchReputation);
    const handover = offered(1);
    const taken = take(handover);
    const started = projects(taken.sim).find((p) => !projects(handover.sim).includes(p))!;
    expect(taken.sim.projects[started]!.techDebt).toBe(LINE_TUNING.work.handoverTechDebt);
    const [, b] = engineers(run(1).sim);
    const rewrite = offered(2, (s) => Object.assign(s.people[b!]!, { want: 'growth', wantServedWeek: 0, motivation: 40 }));
    const got = take(rewrite).sim.people[b!]!;
    expect(got.motivation).toBeGreaterThan(rewrite.sim.people[b!]!.motivation);
    expect(got.history.map((h) => h.note)).toContain('Got the rewrite they wanted');
  });

  // @spec LINE-INBOX-017
  it('declines each kind at its own cost', () => {
    const decline = (o: ReturnType<typeof offered>) => choose(o.level, o.sim, momentFor(o.level, o.item.id).id, 'decline');
    const launch = offered(0);
    expect(decline(launch).sim.player.reputation - launch.sim.player.reputation).toBe(LINE_TUNING.work.launchDeclineReputation);
    const handover = offered(1);
    expect(decline(handover).sim.player.reputation - handover.sim.player.reputation).toBe(LINE_TUNING.work.handoverDeclineReputation);
    const [, b] = engineers(run(1).sim);
    const rewrite = offered(2, (s) => Object.assign(s.people[b!]!, { want: 'growth', wantServedWeek: 0, motivation: 50 }));
    const declined = decline(rewrite);
    expect(declined.sim.player.reputation - rewrite.sim.player.reputation).toBe(LINE_TUNING.work.declineIntakeReputation);
    expect(declined.sim.people[b!]!.motivation - rewrite.sim.people[b!]!.motivation).toBe(-LINE_TUNING.work.rewriteDeclineMotivation);
    expect(declined.sim.people[b!]!.history.map((h) => h.note)).toContain('Saw the rewrite they wanted turned down');
    // A launch costs more to decline than a handover; neither as much as letting it expire.
    expect(LINE_TUNING.work.launchDeclineReputation).toBeLessThan(LINE_TUNING.work.handoverDeclineReputation);
    expect(LINE_TUNING.work.launchDeclineReputation).toBeGreaterThan(LINE_TUNING.expiry.workIntakeReputation);
  });

  // @spec LINE-INBOX-018
  it('names the kind of offer, and for a rewrite the engineer who wants it', () => {
    const shown = (o: ReturnType<typeof offered>) => view(o.level, o.sim).moments.find((m) => m.ref === o.item.id)!;
    expect(shown(offered(0)).title).toBe('New work: a launch');
    expect(shown(offered(1)).title).toBe('New work: a handover');
    const [, b] = engineers(run(1).sim);
    const rewrite = offered(2, (s) => Object.assign(s.people[b!]!, { want: 'growth', wantServedWeek: 0 }));
    expect(shown(rewrite).title).toBe('New work: a rewrite');
    expect(shown(rewrite).text).toContain(rewrite.sim.people[b!]!.name);
  });
});

describe('the player leaning on the same answer', () => {
  const R = LINE_TUNING.repeat;
  type Answers = { smaller: number[]; self: number[] };
  /** A work moment of the kind, made with the player's earlier answers given as weeks before this one. */
  function after(kind: 'designReview' | 'customerRequest', ago: { smaller?: number[]; self?: number[] }) {
    const q = quietRun(1);
    const sim = patch(q.sim, (s) => {
      s.projects[project(s).id]!.techDebt = 0;
      s.player.reputation = 50;
      s.player.stress = 20;
    });
    const made = withItem(q.level, { kind, subject: project(sim), size: WORK_KINDS[kind].size, difficulty: 95, lastWeek: sim.week + 2 });
    const ownAnswers: Answers = { smaller: (ago.smaller ?? []).map((n) => sim.week - n), self: (ago.self ?? []).map((n) => sim.week - n) };
    const level = begin({ ...made.level, ownAnswers }, sim);
    return { level, sim, m: momentFor(level, made.id) };
  }
  const label = (m: { choices: { id: string; label: string }[] }, id: string) => m.choices.find((c) => c.id === id)!.label;
  const answers = (l: LineState) => l.ownAnswers;

  // @spec LINE-WORK-024
  it('records the week of a smaller change and of work done yourself, and nothing for pushing back or routine work', () => {
    const a = after('customerRequest', {});
    expect(answers(choose(a.level, a.sim, a.m.id, 'smaller').level)!.smaller).toEqual([a.sim.week]);
    const b = after('designReview', {});
    expect(answers(choose(b.level, b.sim, b.m.id, 'self').level)!.self).toEqual([b.sim.week]);
    const c = after('customerRequest', {});
    const pushed = answers(choose(c.level, c.sim, c.m.id, 'pushBack').level);
    expect(pushed?.smaller ?? []).toEqual([]);
    expect(pushed?.self ?? []).toEqual([]);
    // A routine review the team takes is not the player's answer.
    const r = oneReview(20, (s) => (s.projects[project(s).id]!.techDebt = 0));
    expect(Object.keys(r.level.routineWork)).toHaveLength(1);
    const ended = end(r.level, r.sim).level;
    expect(answers(ended)?.self ?? []).toEqual([]);
  });

  // @spec LINE-WORK-024
  it('records doing a pile of design reviews yourself as one answer', () => {
    const q = quietRun(1);
    const p = projects(q.sim)[0]!;
    const sim = patch(q.sim, (s) => {
      for (const id of engineers(s)) Object.assign(s.people[id]!, { stress: 70, skill: 70 });
      s.projects[p]!.techDebt = 20;
    });
    let level = q.level;
    for (let i = 0; i < 3; i++) level = withItem(level, { kind: 'designReview', subject: { kind: 'project', id: p }, size: 5, difficulty: 50, lastWeek: sim.week + 2 }).level;
    level = begin(level, sim);
    const pile = level.moments.find((m) => m.kind === 'work')!;
    expect(answers(choose(level, sim, pile.id, 'self').level)!.self).toEqual([sim.week]);
  });

  // @spec LINE-WORK-025
  it('names a third smaller change in the window on its label, and only then', () => {
    expect(label(after('customerRequest', { smaller: [1] }).m, 'smaller')).toBe('Offer a smaller change');
    expect(label(after('customerRequest', { smaller: [1, R.weeks + 1] }).m, 'smaller')).toBe('Offer a smaller change');
    expect(label(after('customerRequest', { smaller: [1, 3] }).m, 'smaller')).toBe(`Offer a smaller change: your third in ${R.weeks} weeks, and customers have noticed`);
    expect(label(after('customerRequest', { smaller: [1, 2, 3] }).m, 'smaller')).toBe(`Offer a smaller change: your fourth in ${R.weeks} weeks, and customers have noticed`);
  });

  // @spec LINE-WORK-026
  it('costs a repeated smaller change as much as letting the request expire, and the customer goes over your head', () => {
    const { level, sim, m } = after('customerRequest', { smaller: [1, 3] });
    const r = choose(level, sim, m.id, 'smaller');
    expect(r.sim.player.reputation).toBe(50 + LINE_TUNING.expiry.customerRequestReputation);
    expect(r.sim.player.stress).toBe(sim.player.stress);
    for (const pid of engineers(sim)) expect(r.sim.people[pid]!.stress).toBe(sim.people[pid]!.stress);
    expect(r.level.items).toEqual([]);
    expect(r.reaction).toMatch(/over your head/);
  });

  // @spec LINE-WORK-026, LINE-WORK-029
  it('charges what the label showed when the moment was made, not answers given since', () => {
    const c = after('customerRequest', { smaller: [1] });
    const later = { ...c.level, ownAnswers: { smaller: [c.sim.week - 1, c.sim.week], self: [] } } as LineState;
    expect(choose(later, c.sim, c.m.id, 'smaller').sim.player.reputation).toBe(50 - LINE_TUNING.smallerChange.reputation);
    const fresh = after('designReview', {});
    const base = choose(fresh.level, fresh.sim, fresh.m.id, 'self').sim.player.stress;
    const d = after('designReview', { self: [1] });
    const since = { ...d.level, ownAnswers: { smaller: [], self: [d.sim.week - 1, d.sim.week] } } as LineState;
    expect(choose(since, d.sim, d.m.id, 'self').sim.player.stress).toBe(base);
  });

  // @spec LINE-WORK-027
  it('has the customer mention a second smaller change', () => {
    const first = after('customerRequest', {});
    expect(choose(first.level, first.sim, first.m.id, 'smaller').reaction).not.toMatch(/second time/);
    const second = after('customerRequest', { smaller: [2] });
    const r = choose(second.level, second.sim, second.m.id, 'smaller');
    expect(r.reaction).toMatch(/second time they[’']ve had half/);
    expect(r.sim.player.reputation).toBe(50 - LINE_TUNING.smallerChange.reputation);
  });

  // @spec LINE-WORK-028
  it('names a third piece of work done yourself on its label, counting design reviews and customer requests together', () => {
    expect(label(after('designReview', { self: [1] }).m, 'self')).toBe('Do it yourself');
    expect(label(after('designReview', { self: [1, 2] }).m, 'self')).toBe(`Do it yourself: your third in ${R.weeks} weeks`);
    expect(label(after('customerRequest', { self: [1, 2] }).m, 'self')).toBe(`Do it yourself: your third in ${R.weeks} weeks`);
  });

  // @spec LINE-WORK-029
  it('raises your stress by the repeat stress on top of the work when you do it yourself again', () => {
    const fresh = after('designReview', {});
    const base = choose(fresh.level, fresh.sim, fresh.m.id, 'self').sim.player.stress;
    const again = after('designReview', { self: [1, 2] });
    expect(choose(again.level, again.sim, again.m.id, 'self').sim.player.stress).toBe(base + R.stress);
  });

  // @spec LINE-WORK-028, LINE-WORK-029
  it('names and charges a pile of design reviews done yourself again once', () => {
    const pile = (self: number[]) => {
      const q = quietRun(1);
      const p = projects(q.sim)[0]!;
      const sim = patch(q.sim, (s) => {
        for (const id of engineers(s)) Object.assign(s.people[id]!, { stress: 70, skill: 70 });
        s.projects[p]!.techDebt = 20;
        s.player.stress = 10;
      });
      let level = q.level;
      for (let i = 0; i < 3; i++) level = withItem(level, { kind: 'designReview', subject: { kind: 'project', id: p }, size: 5, difficulty: 50, lastWeek: sim.week + 2 }).level;
      level = begin({ ...level, ownAnswers: { smaller: [], self: self.map((n) => sim.week - n) } }, sim);
      return { level, sim, m: level.moments.find((m) => m.kind === 'work')! };
    };
    const fresh = pile([]);
    const again = pile([1, 2]);
    expect(label(again.m, 'self')).toBe(`Do them all yourself: your third in ${R.weeks} weeks`);
    const cost = (x: ReturnType<typeof pile>) => choose(x.level, x.sim, x.m.id, 'self').sim.player.stress - x.sim.player.stress;
    expect(cost(again)).toBe(cost(fresh) + R.stress);
  });
});
