import { describe, expect, it } from 'vitest';
import { LINE_TUNING, lineManagerLevel as L, view, type LineState } from '../../../src/levels/line-manager';
import type { SimState } from '../../../src/sim';
import { begin, choose, end, engineers, patch, projects, quietRun, withItem } from './fixtures';

const C = () => LINE_TUNING.checkIn;

/** A quiet run whose first project is at high risk, so it is due a check-in. */
function risky(week = 0) {
  const q = quietRun(1);
  const p = projects(q.sim)[0]!;
  const sim = patch(q.sim, (s) => {
    s.week = week;
    s.projects[p]!.risk = 90;
  });
  return { level: q.level, sim, p };
}
const checkIns = (moments: { kind: string; ref: string }[]) => moments.filter((m) => m.kind === 'checkIn').map((m) => m.ref);

describe('project check-ins', () => {
  // @spec LINE-CHECK-001
  it('brings a check-in for a project at high risk, behind or overdue, once per cooldown', () => {
    const { level, sim, p } = risky();
    expect(checkIns(begin(level, sim).moments)).toEqual([p]);
    // a calm project on schedule brings none
    const q = quietRun(1);
    expect(checkIns(begin(q.level, q.sim).moments)).toEqual([]);
    // behind schedule: no progress at week 10 of a project due at week 20
    const behind = patch(q.sim, (s) => {
      s.week = 10;
      Object.assign(s.projects[p]!, { progress: 0, deadlineWeek: 20 });
    });
    expect(checkIns(begin(q.level, behind).moments)).toContain(p);
    const overdue = patch(behind, (s) => (s.projects[p]!.deadlineWeek = 8));
    expect(checkIns(begin(q.level, overdue).moments)).toContain(p);
    // not again until the cooldown has passed
    const first = begin(level, sim);
    const at = (week: number) => patch(sim, (s) => (s.week = week));
    // (by then the other project, with no progress, is behind and due one of its own)
    const forP = (week: number) => checkIns(begin(first, at(week)).moments).filter((x) => x === p);
    expect(forP(C().cooldownWeeks - 1)).toEqual([]);
    expect(forP(C().cooldownWeeks)).toEqual([p]);
  });

  // @spec LINE-CHECK-002
  it('records the check-in and offers re-plan, cut scope, move the deadline and push on', () => {
    const { level, sim, p } = risky(3);
    const begun = begin(level, sim);
    const m = begun.moments.find((x) => x.kind === 'checkIn')!;
    expect(m.choices.map((c) => c.id)).toEqual(['replan', 'cutScope', 'moveDeadline', 'pushOn']);
    expect(m.choices.map((c) => c.label)).toEqual(['Re-plan it with the team: lower risk, no time back', 'Cut scope', 'Move the deadline', 'Push on']);
    expect(begun.checkIns[p]).toBe(3);
    // waiting does not reset the cooldown
    const waited = end(begun, sim).level;
    expect(checkIns(begin(waited, patch(sim, (s) => (s.week = 4))).moments)).toEqual([]);
  });

  // @spec LINE-CHECK-008
  it('comes back less often while a project stays in trouble, and starts again once it has stayed out a whole cooldown', () => {
    let { level, sim, p } = risky(0);
    const step = (week: number) => {
      const at = patch(sim, (s) => (s.week = week));
      const begun = begin(level, at);
      const made = checkIns(begun.moments).includes(p);
      if (made) level = end(begun, at).level;
      return made;
    };
    const c = C().cooldownWeeks;
    // c weeks after the first, then 2c after the second, then 3c, and 3c again.
    expect([0, c - 1, c].map(step)).toEqual([true, false, true]);
    expect([3 * c - 1, 3 * c].map(step)).toEqual([false, true]);
    expect([6 * c - 1, 6 * c].map(step)).toEqual([false, true]);
    expect([9 * c - 1, 9 * c].map(step)).toEqual([false, true]);
    // One week out of trouble (on schedule, low risk), as after a re-plan, does not start the count again: still 3c.
    const calm = (from: number, weeks: number) => {
      const out = patch(sim, (s) => Object.assign(s.projects[p]!, { risk: 10, startWeek: 0, deadlineWeek: 400, progress: s.projects[p]!.scope - 1 }));
      for (let w = from; w < from + weeks; w++) level = end(begin(level, patch(out, (s) => (s.week = w))), patch(out, (s) => (s.week = w))).level;
    };
    calm(9 * c + 1, 1);
    expect([12 * c - 1, 12 * c].map(step)).toEqual([false, true]);
    // A whole cooldown of weeks out of trouble in a row starts it again: c weeks, then 2c.
    calm(12 * c + 1, c);
    const back = 14 * c;
    expect([back, back + c - 1, back + c].map(step)).toEqual([true, false, true]);
    expect([back + 3 * c - 1, back + 3 * c].map(step)).toEqual([false, true]);
    // Out of trouble for fewer weeks in a row than that, broken by a week back in it, does not.
    calm(back + 3 * c + 1, c - 1);
    expect([back + 6 * c - 1, back + 6 * c].map(step)).toEqual([false, true]);
  });

  /** Answers the check-in for the risky project. */
  function answer(choiceId: string, setup: (s: SimState) => void = () => {}) {
    const r = risky();
    const sim = patch(r.sim, setup);
    const begun = begin(r.level, sim);
    const m = begun.moments.find((x) => x.kind === 'checkIn')!;
    return { before: sim, after: choose(begun, sim, m.id, choiceId), p: r.p };
  }

  // @spec LINE-CHECK-003
  it('re-plans: the player’s stress rises and the project’s risk falls', () => {
    const { before, after, p } = answer('replan');
    expect(after.sim.player.stress).toBe(before.player.stress + C().replanStress);
    expect(after.sim.projects[p]!.risk).toBe(before.projects[p]!.risk - C().replanRisk);
    expect(after.reaction.length).toBeGreaterThan(0);
  });

  // @spec LINE-CHECK-009, LINE-CHECK-010
  it('makes a second re-plan in a row cost more and lower risk less, and any other answer makes the next one a first', () => {
    const r = risky();
    const begun = begin(r.level, r.sim);
    const first = begun.moments.find((x) => x.kind === 'checkIn')!;
    expect(first.choices.find((c) => c.id === 'replan')!.label).toBe('Re-plan it with the team: lower risk, no time back');
    const once = choose(begun, r.sim, first.id, 'replan');
    // the project's next check-in, after the cooldown
    const again = (level: LineState, sim: SimState) => {
      const later = patch(sim, (s) => (s.week += C().cooldownWeeks * 3));
      const b = begin(level, later);
      return { b, later, m: b.moments.find((x) => x.kind === 'checkIn' && x.ref === r.p)! };
    };
    const next = again(once.level, once.sim);
    expect(next.m.choices.find((c) => c.id === 'replan')!.label).toBe('Re-plan it again: costs you more, lowers risk less');
    const twice = choose(next.b, next.later, next.m.id, 'replan');
    expect(twice.sim.player.stress).toBe(Math.min(100, next.later.player.stress + 2 * C().replanStress));
    expect(twice.sim.projects[r.p]!.risk).toBe(Math.max(0, next.later.projects[r.p]!.risk - Math.floor(C().replanRisk / 2)));
    expect(twice.reaction).toContain(`${r.sim.projects[r.p]!.name} was re-planned last time too. The team plans again with less conviction, and it takes more out of you.`);
    // pushing on in between makes the next re-plan a first one
    const pushed = choose(next.b, next.later, next.m.id, 'pushOn');
    const after = again(pushed.level, pushed.sim);
    expect(after.m.choices.find((c) => c.id === 'replan')!.label).toBe('Re-plan it with the team: lower risk, no time back');
  });

  // @spec LINE-CHECK-004
  it('cuts scope by a share of the remaining work, at least 1 and never below progress, for a little reputation', () => {
    const { before, after, p } = answer('cutScope', (s) => Object.assign(s.projects[projects(s)[0]!]!, { scope: 100, progress: 40 }));
    expect(after.sim.projects[p]!.scope).toBe(100 - Math.max(1, Math.round(C().scopeShare * 60)));
    expect(after.sim.player.reputation).toBe(before.player.reputation + C().scopeReputation);
    // scope is kept in whole points: with one point left, cutting scope cuts that point and no more
    const nearly = answer('cutScope', (s) => Object.assign(s.projects[projects(s)[0]!]!, { scope: 100, progress: 99 }));
    expect(nearly.after.sim.projects[p]!.scope).toBe(99);
  });

  // @spec LINE-CHECK-005
  it('moves the deadline out, for more reputation than cutting scope', () => {
    const { before, after, p } = answer('moveDeadline');
    expect(after.sim.projects[p]!.deadlineWeek).toBe(before.projects[p]!.deadlineWeek + C().deadlineWeeks);
    const cut = answer('cutScope').after.sim.player.reputation;
    expect(after.sim.player.reputation).toBeLessThan(cut);
  });

  // @spec LINE-CHECK-006
  it('changes nothing when the player pushes on', () => {
    const { before, after } = answer('pushOn');
    expect(after.sim).toEqual(before);
  });
});

describe('what a check-in and a night page say', () => {
  const textOf = (level: LineState, sim: SimState, kind: string) => view(level, sim).moments.find((m) => m.kind === kind)!.text;

  // @spec LINE-CHECK-007
  it('names the one reason a project is due a check-in: overdue, then behind, then high risk', () => {
    const { level, sim, p } = risky();
    expect(textOf(begin(level, sim), sim, 'checkIn')).toContain('high risk');
    const behind = patch(sim, (s) => {
      s.week = 10;
      Object.assign(s.projects[p]!, { progress: 0, deadlineWeek: 20 });
    });
    expect(textOf(begin(level, behind), behind, 'checkIn')).toContain('behind schedule');
    const overdue = patch(behind, (s) => (s.projects[p]!.deadlineWeek = 8));
    const text = textOf(begin(level, overdue), overdue, 'checkIn');
    expect(text).toContain('overdue');
    expect(text).not.toContain('behind');
    expect(text).not.toContain('or at risk');
  });

  // @spec LINE-MOMENT-017
  it('names, the first time in a run, the backup who would have kept a page from reaching the player', () => {
    const q = quietRun(1);
    const p = projects(q.sim)[0]!;
    const people = engineers(q.sim);
    const onCall = people[q.sim.week % people.length]!;
    const strong = people.find((id) => id !== onCall)!;
    const sim = patch(q.sim, (st) => (st.people[strong]!.skill = 85));
    const page = (l: LineState, n: number) => withItem(l, { id: `page-${n}`, kind: 'onCall', subject: { kind: 'project', id: p }, size: 8, difficulty: 90, lastWeek: sim.week }).level;
    const hint = `With a backup on the night pages rota, ${sim.people[strong]!.name} would have been on this page with them, and it wouldn't have reached you.`;
    const first = begin(page(q.level, 0), sim);
    expect(textOf(first, sim, 'onCall').endsWith(` ${hint}`)).toBe(true);
    expect(first.backupTold).toBe(true);
    // once a run
    const again = begin(page({ ...first, moments: [], items: [] }, 1), sim);
    expect(textOf(again, sim, 'onCall')).not.toContain('With a backup');
    // nobody else reaches it: no hint, and nothing told
    const weak = begin(page(q.level, 2), q.sim);
    expect(textOf(weak, q.sim, 'onCall')).not.toContain('With a backup');
    expect(weak.backupTold).toBeFalsy();
  });

  // @spec LINE-MOMENT-005
  it('says a change from the project took production down, and who is on call, in a phrasing picked by the item', () => {
    const q = quietRun(1);
    const p = projects(q.sim)[0]!;
    const name = q.sim.projects[p]!.name;
    const texts = new Set<string>();
    for (const n of [0, 1, 2, 3]) {
      const l = withItem(q.level, { id: `page-${n}`, kind: 'onCall', subject: { kind: 'project', id: p }, size: 8, difficulty: 90, lastWeek: q.sim.week }).level;
      const begun = begin(l, q.sim);
      const m = begun.moments.find((x) => x.kind === 'onCall')!;
      const text = textOf(begun, q.sim, 'onCall');
      expect(text.toLowerCase()).toContain(`a change from ${name.toLowerCase()}`);
      expect(text).toMatch(/taken production down|Production went down/);
      expect(text).toContain(q.sim.people[m.personId!]!.name);
      expect(text).not.toContain(`${name} is down`);
      if (n === 3) expect(text).toBe([...texts][0]);
      texts.add(text);
    }
    expect(texts.size).toBe(3);
  });
});

describe('check-ins among the week’s moments', () => {
  // @spec LINE-MOMENT-001, LINE-MOMENT-002
  it('comes after pages and before interviews and work, on Monday morning', () => {
    const { level, sim, p } = risky();
    let l = { ...level, vacancies: [{ id: 'v1', interviews: 0 }] };
    l = withItem(l, { kind: 'onCall', subject: { kind: 'project', id: p }, size: 8, difficulty: 90, lastWeek: sim.week }).level;
    for (let i = 0; i < 6; i++) l = withItem(l, { kind: 'designReview', subject: { kind: 'project', id: p }, lastWeek: sim.week + 2 + i, id: `w${i}` }).level;
    const moments = begin(l, sim).moments;
    expect(moments.map((m) => m.kind)).toEqual(['onCall', 'checkIn', 'interview', 'work', 'work'].slice(0, LINE_TUNING.levelMomentCap));
    expect(moments.find((m) => m.kind === 'checkIn')).toMatchObject({ day: 0, time: 'morning' });
  });

  // @spec LINE-MOMENT-004
  it('changes nothing when a check-in is left unanswered', () => {
    const { level, sim, p } = risky();
    const begun = begin(level, sim);
    const ended = end(begun, sim);
    const plain = end({ ...begun, moments: begun.moments.filter((m) => m.kind !== 'checkIn') }, sim);
    expect(ended.level.moments.find((m) => m.kind === 'checkIn')!.status).toBe('waited');
    expect(ended.sim.projects[p]).toEqual(plain.sim.projects[p]);
    expect(ended.sim.player).toEqual(plain.sim.player);
  });

  // @spec LINE-CONTRACT-005
  it('reports a check-in closed once its project is no longer active', () => {
    const { level, sim, p } = risky();
    const begun = begin(level, sim);
    const id = begun.moments.find((m) => m.kind === 'checkIn')!.id;
    expect(L.moments(begun, sim).find((m) => m.id === id)!.open).toBe(true);
    const done = patch(sim, (s) => (s.projects[p]!.status = 'completed'));
    expect(L.moments(begun, done).find((m) => m.id === id)!.open).toBe(false);
  });
});
