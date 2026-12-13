import { describe, expect, it } from 'vitest';
import { LINE_TUNING, setHabit } from '../../../src/levels/line-manager';
import { beginWeek } from '../../../src/levels/line-manager';
import { approverOf, breatherOf } from '../../../src/levels/line-manager/habits';
import { onCallEngineer } from '../../../src/levels/line-manager/moments';
import { begin, end, engineers, expectRefused, habit, nextWeek, patch, projects, quietRun, run, withItem } from './fixtures';

const actionCauses = (log: { cause: { kind: string; actionId?: string } }[]) =>
  new Set(log.filter((x) => x.cause.kind === 'action').map((x) => x.cause.actionId));

describe('habits', () => {
  // @spec LINE-HABIT-001
  it('starts every run with the default habits', () => {
    expect(run(1).level.habits).toEqual({ nightPages: 'rotation', oneOnOnes: 'fortnightly', approvals: 'me', ceremonies: 'full', growth: 'nobody', breather: 'nobody', stretchWork: 'decide' });
  });

  // @spec LINE-HABIT-002
  it('applies a change to this week’s habit effects and later weeks’ moments, not moments already made', () => {
    let { level, sim } = quietRun(1);
    const [a] = engineers(sim) as [string];
    level = withItem(level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 90, lastWeek: 0 }).level;
    level = begin(level, sim);
    const onCall = level.moments.find((m) => m.kind === 'onCall');
    expect(onCall).toBeDefined();
    level = habit(level, sim, 'nightPages', 'me');
    expect(level.moments.find((m) => m.kind === 'onCall')).toEqual(onCall);
    level = habit(level, sim, 'growth', a);
    const ended = end(level, sim);
    expect(ended.sim.people[a]!.skill).toBeGreaterThan(sim.people[a]!.skill);
  });

  // @spec LINE-HABIT-003
  it('rejects unknown habits, unknown options and engineers not on the team', () => {
    const { level, sim } = run(1);
    const before = structuredClone(level);
    for (const [id, value] of [['coffee', 'yes'], ['nightPages', 'never'], ['growth', 'nobody-here'], ['approvals', 'e999']] as const) {
      const result = setHabit(level, sim, id as never, value);
      expectRefused(result, level, sim, before, sim);
    }
    const gone = patch(sim, (s) => (s.people[engineers(sim)[0]!]!.status = 'departed'));
    expect(setHabit(level, gone, 'growth', engineers(sim)[0]!).ok).toBe(false);
  });

  // @spec LINE-HABIT-004
  it('falls back when a habit’s engineer leaves, and says so in the recap', () => {
    let { level, sim } = quietRun(1);
    const [a, b] = engineers(sim) as [string, string];
    level = habit(habit(level, sim, 'approvals', a), sim, 'growth', b);
    const gone = patch(sim, (s) => {
      s.people[a]!.status = 'departed';
      s.people[b]!.status = 'departed';
    });
    const ended = end(level, gone);
    expect(ended.level.habits.approvals).toBe('me');
    expect(ended.level.habits.growth).toBe('nobody');
    expect(ended.recap.habitChanges).toHaveLength(2);
  });

  // @spec LINE-HABIT-004
  it('falls back as soon as a week begins, and reports it once', () => {
    let { level, sim } = run(1);
    const [a] = engineers(sim) as [string];
    level = habit(level, sim, 'approvals', a);
    const gone = patch(sim, (s) => (s.people[a]!.status = 'departed'));
    const begun = beginWeek(level, gone);
    expect(begun.habits.approvals).toBe('me');
    const ended = end(begun, gone);
    expect(ended.recap.habitChanges).toHaveLength(1);
    expect(end(ended.level, gone).recap.habitChanges).toEqual([]);
  });

  // @spec LINE-HABIT-005
  it('applies the week’s habit effects as one batch caused by each habit', () => {
    let { level, sim } = quietRun(1);
    level = habit(level, sim, 'growth', engineers(sim)[0]!);
    const ended = end(level, sim);
    const causes = actionCauses(ended.log);
    expect(causes.has('line-manager.habit.ceremonies')).toBe(true);
    expect(causes.has('line-manager.habit.growth')).toBe(true);
    expect(causes.has('line-manager.habit.one-on-ones')).toBe(true);
  });
});

describe('night pages', () => {
  const page = (level: ReturnType<typeof quietRun>['level'], sim: ReturnType<typeof quietRun>['sim']) =>
    withItem(level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 30, lastWeek: sim.week }).level;

  // @spec LINE-HABIT-010
  it('has the player take every page themselves, at a stress cost, with no moment', () => {
    const { level, sim } = quietRun(1);
    const mine = habit(level, sim, 'nightPages', 'me');
    const paged = begin(page(mine, sim), sim);
    expect(paged.moments.filter((m) => m.kind === 'onCall')).toEqual([]);
    const withPage = end(paged, sim);
    const withoutPage = end(begin(mine, sim), sim);
    expect(withPage.sim.player.stress).toBeGreaterThan(withoutPage.sim.player.stress);
    expect(withPage.recap.expired).toEqual([]);
  });

  // @spec LINE-HABIT-010
  it('has the player take any page that had no moment, whatever the habit is by the week’s end', () => {
    const { level, sim } = quietRun(1);
    // arrived while the player was taking pages, then the habit changed
    const paged = begin(page(habit(level, sim, 'nightPages', 'me'), sim), sim);
    const switched = end(habit(paged, sim, 'nightPages', 'rotation'), sim);
    const unpaged = end(habit(begin(habit(level, sim, 'nightPages', 'me'), sim), sim, 'nightPages', 'rotation'), sim);
    expect(switched.recap.expired).toEqual([]);
    expect(switched.sim.player.stress).toBeGreaterThan(unpaged.sim.player.stress);
    // nobody to put on call
    const empty = patch(sim, (s) => engineers(sim).forEach((id) => (s.people[id]!.status = 'departed')));
    const alone = end(begin(page(level, empty), empty), empty);
    expect(alone.recap.expired).toEqual([]);
    expect(alone.sim.player.stress).toBeGreaterThan(end(begin(level, empty), empty).sim.player.stress);
  });

  // @spec LINE-HABIT-011
  it('rotates pages beyond the engineer on call through the team by week, or gives them to the most skilled', () => {
    const q = quietRun(1);
    const level = q.level;
    // Everyone below the page's difficulty, so every page is a moment.
    const sim = patch(q.sim, (s) => engineers(q.sim).forEach((id) => (s.people[id]!.skill = 30)));
    const page = (l: typeof level, s: typeof sim) =>
      withItem(l, { kind: 'onCall', subject: { kind: 'project', id: projects(s)[0]! }, size: 8, difficulty: 90, lastWeek: s.week }).level;
    const people = engineers(sim);
    const onCallIn = (week: number) => {
      const s = patch(sim, (st) => (st.week = week));
      const l = begin(page(level, s), s);
      return l.moments.filter((m) => m.kind === 'onCall').map((m) => m.personId);
    };
    expect(onCallIn(0)).toEqual([people[0]]);
    expect(onCallIn(1)).toEqual([people[1]]);
    expect(onCallIn(people.length)).toEqual([people[0]]);
    // two pages in one week both go to that week's engineer
    const two = begin(page(page(level, sim), sim), sim);
    expect(two.moments.filter((m) => m.kind === 'onCall').map((m) => m.personId)).toEqual([people[0], people[0]]);

    const skilled = patch(sim, (s) => (s.people[people[3]!]!.skill = 70));
    const seniors = begin(page(habit(level, skilled, 'nightPages', 'seniors'), skilled), skilled);
    expect(seniors.moments.filter((m) => m.kind === 'onCall').map((m) => m.personId)).toEqual([people[3]]);
  });

  // @spec LINE-HABIT-011, LINE-HABIT-017
  it('lets the engineer on call handle a page their skill reaches, with no moment, as if left to them', () => {
    const q = quietRun(1);
    const [first] = engineers(q.sim);
    const sim = patch(q.sim, (s) => (s.people[first!]!.skill = 70));
    const routine = withItem(q.level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 65, lastWeek: sim.week }).level;
    const begun = begin(routine, sim);
    expect(begun.moments.filter((m) => m.kind === 'onCall')).toEqual([]);
    const ended = end(begun, sim);
    const quiet = end(begin(q.level, sim), sim);
    const who = ended.sim.people[first!]!;
    expect(who.stress - quiet.sim.people[first!]!.stress).toBe(LINE_TUNING.work.delegateStress);
    expect(who.history.filter((h) => h.week === sim.week).map((h) => h.note)).toContain('Handled a night page alone');
    expect(ended.sim.player.stress).toBe(quiet.sim.player.stress);
    expect(ended.sim.player.reputation).toBe(quiet.sim.player.reputation);
    expect(ended.recap.expired).toEqual([]);
    expect(ended.level.items.filter((i) => i.kind === 'onCall')).toEqual([]);
    expect(ended.recap.habits).toContain(`${who.name} handled 1 night page on their own.`);
  });

  // @spec LINE-HABIT-011
  it('under a backup, rotates who is on call and brings the player only the pages beyond both', () => {
    const q = quietRun(1);
    const people = engineers(q.sim);
    // The first engineer is on call in week 0; the fourth is the strongest of the others.
    const sim = patch(q.sim, (s) => people.forEach((id, i) => (s.people[id]!.skill = i === 3 ? 70 : 30)));
    const level = habit(q.level, sim, 'nightPages', 'backup');
    const page = (l: typeof level, difficulty: number) => withItem(l, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty, lastWeek: sim.week }).level;
    // within the backup's reach: no moment
    expect(begin(page(level, 65), sim).moments.filter((m) => m.kind === 'onCall')).toEqual([]);
    // beyond both: a moment for the engineer on call
    expect(begin(page(level, 90), sim).moments.filter((m) => m.kind === 'onCall').map((m) => m.personId)).toEqual([people[0]]);
    // the week the strongest is on call, the next strongest backs them up
    const strongWeek = patch(sim, (s) => {
      s.week = 3;
      s.people[people[1]!]!.skill = 50;
    });
    const l3 = begin(withItem(level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 90, lastWeek: 3 }).level, strongWeek);
    expect(l3.moments.filter((m) => m.kind === 'onCall').map((m) => m.personId)).toEqual([people[3]]);
    // a team of one has no backup
    const alone = patch(sim, (s) => people.slice(1).forEach((id) => Object.assign(s.people[id]!, { status: 'departed', departure: { week: 0, reason: 'quit' } })));
    expect(begin(page(level, 65), alone).moments.filter((m) => m.kind === 'onCall').map((m) => m.personId)).toEqual([people[0]]);
  });

  // @spec LINE-HABIT-018
  it('resolves a page beyond the engineer on call but within the backup’s reach as handled by the two, at a cost to both', () => {
    const q = quietRun(1);
    const people = engineers(q.sim);
    const [onCall, , , backup] = people;
    const sim = patch(q.sim, (s) => people.forEach((id, i) => (s.people[id]!.skill = i === 3 ? 70 : 30)));
    const level = habit(q.level, sim, 'nightPages', 'backup');
    const paged = withItem(level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 65, lastWeek: sim.week }).level;
    const ended = end(begin(paged, sim), sim);
    const quiet = end(begin(level, sim), sim);
    const now = (id: string) => ended.sim.people[id]!;
    expect(now(onCall!).stress - quiet.sim.people[onCall!]!.stress).toBe(LINE_TUNING.work.delegateStress);
    expect(now(backup!).stress - quiet.sim.people[backup!]!.stress).toBe(LINE_TUNING.work.backUpStress);
    expect(now(onCall!).history.filter((h) => h.week === sim.week).map((h) => h.note)).toContain('Handled a night page with a backup');
    expect(now(backup!).history.filter((h) => h.week === sim.week).map((h) => h.note)).toContain('Backed up a night page');
    expect(ended.sim.player.stress).toBe(quiet.sim.player.stress);
    expect(ended.sim.player.reputation).toBe(quiet.sim.player.reputation);
    expect(ended.recap.expired).toEqual([]);
    expect(ended.recap.habits).toContain(`${now(onCall!).name} and ${now(backup!).name} handled 1 night page together.`);
  });

  // @spec LINE-HABIT-025
  it('gives the player the pages an engineer was on call for when night pages is set to you during the week', () => {
    const q = quietRun(1);
    const people = engineers(q.sim);
    const sim = patch(q.sim, (s) => people.forEach((id) => (s.people[id]!.skill = 80)));
    const paged = withItem(q.level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 30, lastWeek: sim.week }).level;
    const begun = begin(paged, sim);
    const changed = habit(begun, sim, 'nightPages', 'me');
    const ended = end(changed, sim);
    const quiet = end(habit(begin(q.level, sim), sim, 'nightPages', 'me'), sim);
    expect(people.flatMap((id) => ended.sim.people[id]!.history.filter((h) => h.week === sim.week).map((h) => h.note))).not.toContain('Handled a night page alone');
    expect(ended.sim.player.stress).toBeGreaterThan(quiet.sim.player.stress);
    expect(ended.recap.habits).toContain('You took 1 night page yourself.');
  });

  // @spec LINE-HABIT-017
  it('under a backup, remembers a page the engineer on call handled themselves as handled with a backup, not alone', () => {
    const q = quietRun(1);
    const people = engineers(q.sim);
    const [onCall, , , backup] = people;
    const sim = patch(q.sim, (s) => people.forEach((id, i) => (s.people[id]!.skill = i === 0 ? 70 : i === 3 ? 80 : 30)));
    const level = habit(q.level, sim, 'nightPages', 'backup');
    const paged = withItem(level, { kind: 'onCall', subject: { kind: 'project', id: projects(sim)[0]! }, size: 8, difficulty: 65, lastWeek: sim.week }).level;
    const ended = end(begin(paged, sim), sim);
    const quiet = end(begin(level, sim), sim);
    const who = ended.sim.people[onCall!]!;
    expect(who.stress - quiet.sim.people[onCall!]!.stress).toBe(LINE_TUNING.work.delegateStress);
    const notes = who.history.filter((h) => h.week === sim.week).map((h) => h.note);
    expect(notes).toContain('Handled a night page with a backup');
    expect(notes).not.toContain('Handled a night page alone');
    // the backup was not woken
    expect(ended.sim.people[backup!]!.stress).toBe(quiet.sim.people[backup!]!.stress);
    expect(ended.recap.habits).toContain(`${who.name} handled 1 night page, with ${ended.sim.people[backup!]!.name} as backup.`);
  });
});

describe('1:1s', () => {
  // @spec LINE-HABIT-012, LINE-VIS-003
  it('holds 1:1s by cadence, building trust, learning wants and costing the player', () => {
    const { level, sim } = quietRun(1);
    const people = engineers(sim);
    const held = (cadence: string, week: number) => {
      const s = patch(sim, (st) => (st.week = week));
      const l = habit(level, s, 'oneOnOnes', cadence);
      const ended = end(l, s);
      const met = people.filter((id) => ended.sim.people[id]!.trust > s.people[id]!.trust);
      return { met, ended, stress: ended.sim.player.stress };
    };
    expect(held('weekly', 0).met).toEqual(people);
    expect(held('fortnightly', 0).met).toEqual(people.filter((_, i) => i % 2 === 0));
    expect(held('fortnightly', 1).met).toEqual(people.filter((_, i) => i % 2 === 1));
    expect(held('whenNeeded', 0).met).toEqual([]);
    expect(held('weekly', 0).stress).toBeGreaterThan(held('fortnightly', 0).stress);
    expect(held('fortnightly', 0).stress).toBeGreaterThan(held('whenNeeded', 0).stress);
    const weekly = held('weekly', 0).ended;
    expect(weekly.level.learnedWants[people[0]!]).toEqual({ want: sim.people[people[0]!]!.want, week: 0 });
    expect(weekly.sim.people[people[0]!]!.history.some((h) => h.cause.kind === 'action' && h.cause.actionId === 'line-manager.habit.one-on-ones')).toBe(true);
  });
});

describe('routine approvals', () => {
  // @spec LINE-HABIT-013, LINE-WORK-001
  it('has the player sign routine items, a little stress each, with no moments', () => {
    let { level, sim } = quietRun(1);
    const p = { kind: 'project' as const, id: projects(sim)[0]! };
    level = withItem(withItem(level, { kind: 'approval', subject: p, lastWeek: 1 }).level, { kind: 'expense', subject: { kind: 'person', id: engineers(sim)[0]! }, lastWeek: 1 }).level;
    level = begin(level, sim);
    expect(level.moments.filter((m) => m.kind === 'work')).toEqual([]);
    const ended = end(level, sim);
    expect(ended.level.items).toEqual([]);
    const without = end(begin(quietRun(1).level, sim), sim);
    expect(ended.sim.player.stress).toBeGreaterThan(without.sim.player.stress);
  });

  // @spec LINE-HABIT-013, LINE-HABIT-014
  it('costs the player as much per approval as it costs an engineer who signs it', () => {
    const { level, sim } = quietRun(1);
    const [a] = engineers(sim) as [string];
    // Stressed enough that the week's rest and 1:1s cannot take anyone to zero, so the difference is the approvals alone.
    const s = patch(sim, (st) => { st.player.stress = 50; st.people[a]!.stress = 50; Object.assign(st.people[a]!, { skill: 90 }); });
    const p = { kind: 'project' as const, id: projects(sim)[0]! };
    const items = (l: typeof level) => withItem(withItem(l, { kind: 'approval', subject: p, difficulty: 10, lastWeek: 0, id: 'x1' }).level, { kind: 'approval', subject: p, difficulty: 10, lastWeek: 0, id: 'x2' }).level;
    const none = end(begin(level, s), s);
    const mine = end(begin(items(level), s), s);
    const theirs = end(begin(items(habit(level, s, 'approvals', a)), s), s);
    const noneTheirs = end(begin(habit(level, s, 'approvals', a), s), s);
    const playerCost = mine.sim.player.stress - none.sim.player.stress;
    expect(playerCost).toBe(2 * LINE_TUNING.habits.approvalStress);
    expect(theirs.sim.people[a]!.stress - noneTheirs.sim.people[a]!.stress).toBe(playerCost);
  });

  // @spec LINE-HABIT-014
  it('has a named engineer sign what their skill band reaches, serving autonomy, and brings the rest to you', () => {
    let { level, sim } = quietRun(1);
    const [a] = engineers(sim) as [string];
    // Capable (40-59): a 55 is within their band though above their number; a 90 is beyond them.
    const s = patch(sim, (st) => Object.assign(st.people[a]!, { want: 'autonomy', skill: 50 }));
    const p = { kind: 'project' as const, id: projects(sim)[0]! };
    level = habit(level, s, 'approvals', a);
    level = withItem(level, { kind: 'approval', subject: p, difficulty: 55, lastWeek: 0, id: 'within' }).level;
    for (const id of ['b1', 'b2', 'b3', 'b4']) level = withItem(level, { kind: 'approval', subject: p, difficulty: 90, lastWeek: 0, id }).level;
    const ended = end(begin(level, s), s);
    const alone = end(begin(withItem(habit(quietRun(1).level, s, 'approvals', a), { kind: 'approval', subject: p, difficulty: 55, lastWeek: 0, id: 'within' }).level, s), s);
    expect(ended.sim.people[a]!.stress).toBeGreaterThan(s.people[a]!.stress);
    expect(ended.sim.people[a]!.wantServedWeek).toBe(s.week);
    expect(ended.recap.expired).toEqual([]);
    expect(ended.level.items).toEqual([]);
    expect(ended.sim.player.stress).toBeGreaterThan(alone.sim.player.stress);
    const name = s.people[a]!.name;
    expect(ended.recap.habits).toContain(`${name} signed 1 routine approval. 4 were beyond them, so you signed them.`);
    expect(alone.recap.habits).toContain(`${name} signed 1 routine approval.`);
  });

  // @spec LINE-HABIT-026
  it('passes routine approvals to each engineer in turn, a week each, never the one on a breather or on call', () => {
    const { level: start, sim } = quietRun(1);
    const people = engineers(sim);
    const skilled = patch(sim, (st) => people.forEach((id) => (st.people[id]!.skill = 80)));
    const level = habit(start, skilled, 'approvals', 'rotation');
    const signers = [0, 1, 2, 3].map((w) => approverOf(level, patch(skilled, (st) => (st.week = w))));
    expect(signers).toEqual([0, 1, 2, 3].map((w) => people[(w + 1) % people.length]));
    expect(signers.every((id, w) => id !== onCallEngineer(level, patch(skilled, (st) => (st.week = w))))).toBe(true);
    const resting = habit(level, skilled, 'breather', signers[0]!);
    expect(approverOf(resting, skilled)).not.toBe(signers[0]);
    // signed as a named engineer signs them
    const signer = signers[0]!;
    const ended = end(begin(withItem(level, { kind: 'approval', subject: { kind: 'project', id: projects(sim)[0]! }, difficulty: 30, lastWeek: 0, id: 'a' }).level, skilled), skilled);
    expect(ended.recap.habits).toContain(`${skilled.people[signer]!.name} signed 1 routine approval.`);
    expect(ended.sim.people[signer]!.stress).toBeGreaterThan(skilled.people[signer]!.stress);
    // and it stays set when someone leaves
    expect(habit(level, skilled, 'approvals', 'rotation').habits.approvals).toBe('rotation');
  });

  // @spec LINE-HABIT-014
  it('never lets the signer approve their own expense: it comes to the player', () => {
    let { level, sim } = quietRun(1);
    const [a] = engineers(sim) as [string];
    level = habit(level, sim, 'approvals', a);
    level = withItem(level, { kind: 'expense', subject: { kind: 'person', id: a }, difficulty: 10, lastWeek: 0, id: 'own' }).level;
    const ended = end(begin(level, sim), sim);
    const without = end(begin(habit(quietRun(1).level, sim, 'approvals', a), sim), sim);
    expect(ended.level.items).toEqual([]);
    expect(ended.recap.expired).toEqual([]);
    expect(ended.sim.people[a]!.stress).toBe(without.sim.people[a]!.stress);
  });
});

describe('ceremonies and growth focus', () => {
  // @spec LINE-HABIT-015
  it('keeps risk steady and serves stability when full, lets risk creep when light', () => {
    const { level, sim } = quietRun(1);
    const stable = patch(sim, (s) => engineers(sim).forEach((id) => (s.people[id]!.want = 'stability')));
    const full = end(level, stable);
    const light = end(habit(level, stable, 'ceremonies', 'light'), stable);
    for (const id of engineers(sim)) {
      expect(full.sim.people[id]!.motivation).toBeGreaterThan(light.sim.people[id]!.motivation);
      expect(full.sim.people[id]!.wantServedWeek).toBe(sim.week);
    }
    for (const id of projects(sim)) expect(light.sim.projects[id]!.risk).toBeGreaterThan(full.sim.projects[id]!.risk);
    expect(full.sim.player.stress).toBeGreaterThan(light.sim.player.stress);
  });

  // @spec LINE-HABIT-016
  it('coaches the growth focus each week, serving growth and costing the player', () => {
    const { level, sim } = quietRun(1);
    const [a] = engineers(sim) as [string];
    const s = patch(sim, (st) => (st.people[a]!.want = 'growth'));
    const focused = end(habit(level, s, 'growth', a), s);
    const plain = end(level, s);
    expect(focused.sim.people[a]!.skill).toBeGreaterThan(plain.sim.people[a]!.skill);
    expect(focused.sim.people[a]!.wantServedWeek).toBe(s.week);
    expect(focused.sim.player.stress).toBeGreaterThan(plain.sim.player.stress);
    expect(focused.sim.people[a]!.history.some((h) => h.cause.kind === 'action' && h.cause.actionId === 'line-manager.habit.growth')).toBe(true);
    expect(nextWeek(habit(level, s, 'growth', a), s).recap.habits.length).toBeGreaterThan(0);
  });

  // @spec LINE-HABIT-020
  it('gives the breather engineer time to recover, off the rota and routine work, at a cost to the projects', () => {
    const { level, sim } = quietRun(1);
    const people = engineers(sim);
    const a = people[sim.week % people.length]!;
    const s = patch(sim, (st) => {
      st.people[a]!.stress = 60;
      for (const id of projects(st)) st.projects[id]!.progress = 50;
    });
    const rested = end(habit(level, s, 'breather', a), s);
    const plain = end(level, s);
    expect(rested.sim.people[a]!.stress).toBeLessThanOrEqual(plain.sim.people[a]!.stress - LINE_TUNING.habits.breatherRecovery);
    for (const id of projects(s)) expect(rested.sim.projects[id]!.progress).toBeLessThan(plain.sim.projects[id]!.progress);
    expect(rested.sim.people[a]!.history.some((h) => h.cause.kind === 'action' && h.cause.actionId === 'line-manager.habit.breather')).toBe(true);
    expect(nextWeek(habit(level, s, 'breather', a), s).recap.breather).toMatch(/had a breather/);
    // off the night pages rota, and passed over for routine work
        expect(onCallEngineer(level, s)).toBe(a);
    expect(onCallEngineer(habit(level, s, 'breather', a), s)).not.toBe(a);
  });

  // @spec LINE-HABIT-023
  it('rests whoever is most stressed until they are rested, then the next, with the habit left set', () => {
    const { level, sim } = quietRun(1);
    const [a, b, c] = engineers(sim) as [string, string, string];
    const s = patch(sim, (st) => {
      for (const id of engineers(st)) st.people[id]!.stress = 20;
      st.people[a]!.stress = 50;
      st.people[b]!.stress = 60;
    });
    const auto = habit(level, s, 'breather', 'mostStressed');
    expect(breatherOf(auto, s)).toBe(b);
    // sticks with them though another passes them
    const begun = beginWeek(auto, s);
    const passed = patch(s, (st) => (st.people[a]!.stress = 75));
    expect(breatherOf(begun, passed)).toBe(b);
    // set over someone already resting, it keeps them
    expect(breatherOf(habit(habit(level, s, 'breather', a), s, 'breather', 'mostStressed'), s)).toBe(a);
    const calm = patch(passed, (st) => (st.people[b]!.stress = 30));
    const next = beginWeek(begun, calm);
    expect(breatherOf(next, calm)).toBe(a);
    const ended = end(next, calm);
    expect(ended.level.habits.breather).toBe('mostStressed');
    expect(ended.recap.habitChanges.filter((l) => l.endsWith('is rested, their stress steady, so the breather goes next to whoever is most stressed.'))).toHaveLength(1);
    expect(ended.recap.breather).toMatch(new RegExp(`^${calm.people[a]!.name} had a breather`));
    expect(breatherOf(ended.level, calm)).toBe(a);
    // nobody while nobody is busy, and no one who has left
    const steady = patch(s, (st) => engineers(st).forEach((id) => (st.people[id]!.stress = 39)));
    expect(breatherOf(auto, steady)).toBeUndefined();
    const gone = patch(passed, (st) => Object.assign(st.people[b]!, { status: 'departed', departure: { week: 0, reason: 'quit' } }));
    expect(breatherOf(beginWeek(begun, gone), gone)).toBe(a);
    expect(beginWeek(begun, gone).habits.breather).toBe('mostStressed');
    // naming someone afterwards forgets it
    expect(breatherOf(habit(begun, s, 'breather', c), s)).toBe(c);
    expect(breatherOf(habit(habit(begun, s, 'breather', 'nobody'), s, 'breather', 'mostStressed'), passed)).toBe(a);
  });

  // @spec LINE-HABIT-022
  it('frees the breather once its engineer is rested, saying so, and gives them no breather that week', () => {
    const { level, sim } = quietRun(1);
    const a = engineers(sim)[0]!;
    const s = patch(sim, (st) => (st.people[a]!.stress = 30));
    const ended = end(habit(level, s, 'breather', a), s);
    expect(ended.level.habits.breather).toBe('nobody');
    expect(ended.recap.habitChanges.some((l) => /is rested, their stress steady, so the breather is free for someone else\./.test(l))).toBe(true);
    expect(ended.recap.breather).toBeUndefined();
    expect(ended.sim.people[a]!.history.some((h) => h.note === 'A breather')).toBe(false);
    // still busy, it stays
    const busy = patch(sim, (st) => (st.people[a]!.stress = 50));
    expect(end(habit(level, busy, 'breather', a), busy).level.habits.breather).toBe(a);
  });

  // @spec LINE-HABIT-028
  it('says, the first time a named breather frees itself, that whoever is most stressed moves it on by itself', () => {
    const { level, sim } = quietRun(1);
    const a = engineers(sim)[0]!;
    const rested = patch(sim, (st) => (st.people[a]!.stress = 30));
    const tip = 'Set it to whoever is most stressed and it moves on by itself.';
    const first = end(beginWeek(habit(level, sim, 'breather', a), rested), rested);
    expect(first.recap.habitChanges.find((l) => l.includes('is rested'))).toMatch(new RegExp(`is free for someone else\\. ${tip}$`));
    const second = end(beginWeek(habit(first.level, sim, 'breather', a), rested), rested);
    expect(second.recap.habitChanges.find((l) => l.includes('is rested'))).toMatch(/is free for someone else\.$/);
    // following the most stressed, it already moves on by itself
    const auto = patch(sim, (st) => (st.people[a]!.stress = 50));
    const followed = beginWeek(habit(level, auto, 'breather', 'mostStressed'), auto);
    const freed = end(beginWeek(followed, rested), rested);
    expect(freed.recap.habitChanges.join(' ')).not.toContain(tip);
  });

  // @spec LINE-HABIT-022
  it('frees a rested engineer’s breather as the week begins, before the rota is drawn', () => {
    const { level, sim } = quietRun(1);
    const people = engineers(sim);
    const a = people[sim.week % people.length]!;
    const named = habit(level, sim, 'breather', a);
    const rested = patch(sim, (st) => (st.people[a]!.stress = 30));
    const begun = beginWeek(named, rested);
    expect(begun.habits.breather).toBe('nobody');
    expect(breatherOf(begun, rested)).toBeUndefined();
    // back on the rota that same week
    expect(onCallEngineer(begun, rested)).toBe(a);
    const ended = end(begun, rested);
    expect(ended.recap.habitChanges.filter((l) => /is rested, their stress steady, so the breather is free for someone else\./.test(l))).toHaveLength(1);
    expect(ended.recap.breather).toBeUndefined();
    // still busy as the week begins, it stays
    const busy = patch(sim, (st) => (st.people[a]!.stress = 50));
    expect(beginWeek(named, busy).habits.breather).toBe(a);
  });

  // @spec LINE-HABIT-021
  it('says in the recap how a breather is going: a few weeks to show, then the weeks running and how their stress moved', () => {
    const { level, sim } = quietRun(1);
    const a = engineers(sim)[0]!;
    const line = (r: { recap: { breather?: string } }) => r.recap.breather!;
    // Projects well inside their deadlines, so nothing but the breather moves their stress until a case below adds a cause.
    let s = patch(sim, (st) => {
      st.people[a]!.stress = 70;
      for (const p of Object.values(st.projects)) p.deadlineWeek += 26;
    });
    let l = habit(level, s, 'breather', a);
    let w = nextWeek(l, s);
    expect(line(w)).toMatch(/takes a few weeks to show/);
    // the next week, still strained as it was
    l = w.level;
    s = patch(w.sim, (st) => (st.people[a]!.stress = 70));
    w = nextWeek(l, s);
    expect(line(w)).toMatch(/2 weeks running/);
    expect(line(w)).toMatch(/still strained/);
    expect(line(w)).toMatch(/Other things are adding as much as the breather takes off\.$/);
    // with one of the level's own causes behind it, named
    const paged = nextWeek({ ...l, recentWeeks: [{ ...l.recentWeeks.at(-1)!, week: s.week - 1, stress: { [a]: { nightPages: 6, coaching: 2 } } }] }, s);
    expect(line(paged)).toMatch(/takes off, mostly night pages\.$/);
    // a project in trouble adds to the whole team's stress every week, more than a little coaching: named
    const late = patch(s, (st) => {
      const p = Object.values(st.projects).find((x) => x.teamId === l.teamId && x.status === 'active')!;
      p.deadlineWeek = st.week - 1;
    });
    const behind = nextWeek({ ...l, recentWeeks: [{ ...l.recentWeeks.at(-1)!, week: s.week - 1, stress: { [a]: { coaching: 2 } } }] }, late);
    expect(line(behind)).toMatch(/takes off, mostly projects running behind or overdue\.$/);
    // a week later, eased into busy
    l = w.level;
    s = patch(w.sim, (st) => (st.people[a]!.stress = 50));
    w = nextWeek(l, s);
    expect(line(w)).toMatch(/3 weeks running/);
    expect(line(w)).toMatch(/eased from strained to busy/);
    // twenty points in two weeks: eleven more to steady
    expect(line(w)).toMatch(/At this pace, about 2 more weeks until they’re rested\.$/);
    // moved to someone else, it starts over
    const b = engineers(sim)[1]!;
    const strainedB = patch(w.sim, (st) => (st.people[b]!.stress = 70));
    const moved = nextWeek(habit(w.level, strainedB, 'breather', b), strainedB);
    expect(moved.recap.breather).toMatch(/takes a few weeks to show/);
  });

  // @spec LINE-HABIT-021
  it('says a breather takes a few weeks only when one week’s recovery will not rest them', () => {
    const { level, sim } = quietRun(1);
    const a = engineers(sim)[0]!;
    const name = sim.people[a]!.name;
    const at = (stress: number) => {
      const s = patch(sim, (st) => {
        st.people[a]!.stress = stress;
        for (const p of Object.values(st.projects)) p.deadlineWeek += 26;
      });
      return nextWeek(habit({ ...level, breatherTold: true }, s, 'breather', a), s).recap.breather;
    };
    const edge = LINE_TUNING.bandEdges[1]!;
    const r = LINE_TUNING.habits.breatherRecovery;
    // just inside busy: a week rests them
    expect(at(edge + r - 1)).toBe(`${name} had a breather.`);
    // further in: a week leaves them busy
    expect(at(edge + r)).toBe(`${name} had a breather. It takes a few weeks to show.`);
    // the first time in a run, the explanation without the timing
    const s = patch(sim, (st) => (st.people[a]!.stress = edge + 1));
    expect(nextWeek(habit(level, s, 'breather', a), s).recap.breather).toBe(
      `${name} had a breather: no routine work or night pages, and time to recover. The projects moved a little slower for it.`,
    );
  });

  // @spec LINE-HABIT-027
  it('says what a breather does only the first time a run’s recap names one', () => {
    const { level, sim } = quietRun(1);
    const [a, b] = engineers(sim) as [string, string];
    const does = 'no routine work or night pages, and time to recover. The projects moved a little slower for it.';
    const s = patch(sim, (st) => {
      st.people[a]!.stress = 70;
      st.people[b]!.stress = 70;
      for (const p of Object.values(st.projects)) p.deadlineWeek += 26;
    });
    const first = nextWeek(habit(level, s, 'breather', a), s);
    expect(first.recap.breather).toBe(`${s.people[a]!.name} had a breather: ${does} It takes a few weeks to show.`);
    // the same breather a week on: its progress, without the explanation
    const again = nextWeek(first.level, patch(first.sim, (st) => (st.people[a]!.stress = 70)));
    expect(again.recap.breather).toMatch(new RegExp(`^${s.people[a]!.name} had a breather, 2 weeks running\\. Their stress is still strained`));
    expect(again.recap.breather).not.toContain('no routine work');
    // a breather for someone else: who had it, and that it takes a few weeks, without the explanation
    const moved = nextWeek(habit(again.level, again.sim, 'breather', b), again.sim);
    expect(moved.recap.breather).toBe(`${s.people[b]!.name} had a breather. It takes a few weeks to show.`);
  });
});
