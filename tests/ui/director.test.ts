// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { DIRECTOR_TUNING as T, directorLevel, type DirectorState } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import { BAND_WORDS, bandWord } from '../../src/ui/bands';
import { DIRECTOR_HELP_TOPICS, creditLine, directorRenderer } from '../../src/ui/director';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, $$, CONTENT, click, makeApp, select, text } from './fixtures';
import { lastPlacedLine, lossTrendLine, placedLine } from '../../src/ui/text';

describe('director chips', () => {
  // @spec UI-WEEK-019
  it('shows a senior manager a choice added stress to, without moving their band, as a heavier week', () => {
    const view = { seniorManagers: [{ id: 'sm1', name: 'Kofi Mensah', motivation: 2, stress: 2, skill: 2 }], groups: [], upward: [], bets: [], player: { energy: 3, reputation: 3 } };
    const chips = directorRenderer.chips(view, view, (id) => id === 'sm1');
    expect(chips).toContainEqual({ key: 'sm:sm1:heavier', text: 'Kofi Mensah: a heavier week', tone: 'bad' });
  });
});

const all = (outcome: 'promote' | 'continue' | 'stayed' = 'promote'): Dependencies => ({ levels: [lineManagerLevel, seniorManagerLevel, directorLevel], review: stubReview(outcome).review });
/** A run promoted from line manager, then from senior manager at its first review: in the director's handover. */
function promotedTwice(seed = 1): Run {
  let r = step(endWeeks(newRun(seed, CONTENT, all()), 13, all()), { kind: 'acknowledge' }, all());
  r = step(r, { kind: 'handover', choice: 'hire' }, all());
  r = endWeeks(r, 6, all());
  return step(r, { kind: 'acknowledge' }, all());
}
/** The twice-promoted run handed over to an outside hire, its later reviews answered with `outcome`. */
const director = (seed = 1, outcome: 'promote' | 'continue' | 'stayed' = 'continue'): Run => step(promotedTwice(seed), { kind: 'handover', choice: 'hire' }, all(outcome));
const scene = (root: ParentNode) => $(root, '[data-scene]').dataset.scene;
const lvl = (run: Run) => run.level as DirectorState;
/** Plays on from the first quarter's opening scene to its first moment of the given kind. */
const showing = (root: ParentNode, kind: string) => root.querySelector(`[data-scene] [data-detail=${kind}]`) !== null;
function toMoment(root: ParentNode, kind: string) {
  click(root, '[data-action=start-week]');
  for (let i = 0; i < 20 && scene(root) === 'moment' && !showing(root, kind); i++) click(root, '[data-action=wait]');
}

describe('the director’s handover', () => {
  // @spec UI-DIR-015
  it('says the player is promoted to director and asks who leads their group, offering each manager and an outside hire', () => {
    const run = promotedTwice(2);
    expect(run.phase).toBe('handover');
    const { root } = makeApp({ run, deps: all() });
    expect(text(root, '[data-part=heading]')).toMatch(/promoted to director/i);
    expect(text(root, '[data-part=question]')).toMatch(/who leads your group now\?/i);
    expect($$(root, '[data-handover]').map((b) => b.dataset.handover)).toEqual(run.handoverChoices!.map((c) => c.id));
    const first = run.handoverChoices![0]!;
    expect(text($(root, `[data-handover="${first.id}"]`), '[data-field=skill]')).toBe(BAND_WORDS.skill[Math.min(4, Math.floor(first.skill! / 20))]);
    expect(text(root, '[data-handover=hire]')).toMatch(/capable senior manager you don.t know yet/i);
    expect(text(root, '[data-part=trade]')).toMatch(/^Your teams become one group under whoever you choose\. Your other managers stay in it, and from now on you see them, and their engineers, in the group’s numbers\. Two more groups join you, each led by a senior manager you haven’t met\. Your group keeps the name of the team its lead ran, or of your first team under an outside hire\..*trust they.ve built.*unsettles the group/i);
  });
});

describe('the director’s week screen', () => {
  // @spec UI-DIR-001, UI-WEEK-016
  it('opens the first quarter on a scene with the habits and How to play, closed by Start quarter 1', () => {
    const { root } = makeApp({ run: director(3), deps: all() });
    expect(scene(root)).toBe('before-monday');
    expect(text(root, '[data-scene] .where')).toBe('Before the quarter');
    expect($$(root, '[data-scene] [data-habit]')).toHaveLength(3);
    expect(text(root, '[data-action=start-week]')).toBe('Start quarter 1');
    expect(text(root, '.week-number')).toMatch(/^Quarter 1 · review in 2 quarters/);
    // deadlines in quarters, the level's turns
    expect(text(root, '[data-group] [data-field=deadline]')).toMatch(/^due (quarter \d+|before this job began)$/);
  });

  // @spec UI-QUIT-002
  it('shows the restless line on a restless person’s card, and on no other', () => {
    const r = structuredClone(director(3));
    const first = $$(makeApp({ run: r, deps: all() }).root, '[data-panel=senior-managers] [data-senior-manager]')[0]!.dataset.seniorManager!;
    r.sim.people[first]!.restlessSince = r.sim.week;
    const cards = $$(makeApp({ run: r, deps: all() }).root, '[data-panel=senior-managers] [data-senior-manager]');
    expect(cards.map((c) => c.querySelector('[data-field=restless]')?.textContent ?? null)).toEqual(cards.map((c) => (c.dataset.seniorManager === first ? 'Restless: may leave within weeks unless they get what they want.' : null)));
  });

  // @spec UI-DIR-002, UI-DIR-003
  it('shows a card per senior manager with their group, its mood labelled by the survey', () => {
    const run = director(3);
    const { root } = makeApp({ run, deps: all() });
    const cards = $$(root, '[data-panel=senior-managers] [data-senior-manager]');
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(text(card, '[data-field=skill]')).toMatch(new RegExp(BAND_WORDS.skill.join('|')));
      expect(card.querySelector('[data-group]')).not.toBeNull();
      expect(text(card, '[data-group] [data-field=source]')).toBe('at the survey in quarter 1');
      expect(text(card, '[data-group] [data-field=headcount]')).toMatch(/\d+ people/);
    }
  });

  // @spec UI-DIR-004, UI-DIR-005, UI-DIR-006
  it('shows the room above, the bets, and the three director habits', () => {
    const { root, app } = makeApp({ run: director(3), deps: all() });
    const above = $$(root, '[data-panel=upward] [data-outsider]');
    expect(above).toHaveLength(3);
    expect(text(above[0]!, '[data-field=role]')).toBe('your executive');
    expect(text(above[1]!, '[data-field=role]')).toBe('a peer director');
    expect(text(above[0]!, '[data-field=trust]')).toMatch(new RegExp(BAND_WORDS.trust.join('|')));
    expect(text(root, '[data-panel=bets]')).toMatch(/no bet/i);
    expect($$(root, '[data-panel=habits] [data-habit]').map((s) => s.dataset.habit)).toEqual(['time', 'staffMeeting', 'listeningTour']);
    select(root, '[data-panel=habits] [data-habit=time]', 'upward');
    const s = app.state();
    expect(s.screen === 'run' && lvl(s.run).habits.time).toBe('upward');
  });

  // @spec UI-DIR-014
  it('holds the director’s How to play topics and panel help', () => {
    const { root } = makeApp({ run: director(3), deps: all() });
    expect($$(root, '[data-panel=help] [data-topic]').map((t) => t.dataset.topic)).toEqual(DIRECTOR_HELP_TOPICS.map((t) => t.id));
    for (const panel of ['senior-managers', 'upward', 'bets', 'habits']) expect(text(root, `[data-panel=${panel}] [data-part=help]`).length).toBeGreaterThan(10);
    // what drives a group's risk of losing people
    expect(text(root, '[data-panel=senior-managers] [data-part=help]')).toMatch(/risk of losing people rises as its motivation falls and its stress climbs/);
  });
});

describe('the director’s scenes', () => {
  // @spec UI-DIR-018
  it('shows a bet already done as landing at the quarter’s end, with no stepper behind it', () => {
    const run = structuredClone(director(4));
    const level = run.level as DirectorState;
    const p = Object.values(run.sim.projects).find((x) => level.groupIds.includes(x.teamId) && x.status === 'active')!;
    const g = p.teamId;
    Object.assign(run.sim.projects[p.id]!, { status: 'completed', progress: p.scope });
    level.bets = [{ projectId: p.id, groupId: g, landing: 6, failing: 9, peerId: level.peerIds[0]! }];
    const { root } = makeApp({ run, deps: all() });
    expect(text(root, `[data-panel=bets] [data-bet="${p.id}"] [data-field=schedule]`)).toBe('Done ahead of its deadline: it lands when the quarter ends.');
    expect(root.querySelector(`[data-panel=bets] [data-bet="${p.id}"] [data-field=progress]`)).toBeNull();
    toMoment(root, 'headcount');
    expect(root.querySelector(`[data-step-up="bet:${p.id}"]`)).toBeNull();
  });

  // @spec UI-DIR-007
  it('places headcount with a stepper per group and sends the placement', () => {
    const { root, app } = makeApp({ run: director(4), deps: all() });
    toMoment(root, 'headcount');
    expect(showing(root, 'headcount')).toBe(true);
    const given = Number(text(root, '[data-field=heads-given]'));
    const groups = $$(root, '[data-step-up^="group:"]');
    expect(groups).toHaveLength(3);
    // each group named with its stress as last seen and its projects
    for (const row of $$(root, '[data-detail=headcount] [data-target^="group:"] [data-field=group]')) expect(row.textContent).toMatch(/^.+: (calm|steady|busy|strained|overwhelmed), \d+ projects?$/);
    expect($$(root, '[data-detail=headcount] [data-field=group]')).toHaveLength(3);
    if (given > 0) {
      groups[0]!.click();
      expect(Number(text(root, '[data-field=heads-left]'))).toBe(given - 1);
    }
    const before = app.state();
    click(root, '[data-action=place-heads]');
    const after = app.state();
    expect(before.screen === 'run' && after.screen === 'run' && after.run.commands.length).toBe(before.screen === 'run' ? before.run.commands.length + 1 : -1);
    expect(['reaction', 'moment']).toContain(scene(root));
    const last = after.screen === 'run' ? after.run.commands.at(-1) : undefined;
    expect(last).toMatchObject({ kind: 'answer', choiceId: expect.stringMatching(/^place:/) });
  });

  // @spec UI-DIR-021
  it('says above the steppers what the last heads did, group by group', () => {
    const run = director(4);
    const l = run.level as DirectorState;
    const g = l.groupIds[0]!;
    l.lastPlacement = { week: run.sim.week - 26, groups: [{ groupId: g, count: 5, behind: 2 }] };
    l.headsLost = [{ week: run.sim.week - 13, groupId: g, count: 2, regretted: 1, cause: 'motivation' }];
    const { root } = makeApp({ run, deps: all() });
    toMoment(root, 'headcount');
    expect(text(root, '[data-part=last-placed] li')).toMatch(new RegExp(`^${run.sim.teams[g]!.name} took 5: 2 of its projects were behind then, .+ now\\. It has shipped .+\\. 2 people have left it since, mostly over motivation, which more heads don’t lift\\.$`));
    const at = { name: 'Core', count: 1, behindThen: 1, behindNow: 0, shipped: ['Atlas', 'Cart'], lost: 1 };
    expect(lastPlacedLine(at)).toBe('Core took 1: 1 of its projects was behind then, none now. It has shipped Atlas and Cart. 1 person has left it since.');
    expect(lastPlacedLine({ ...at, behindThen: 0, behindNow: 3, shipped: [], lost: 0 })).toBe('Core took 1: none of its projects were behind then, 3 now. It has shipped nothing since.');
    expect(lastPlacedLine({ ...at, cause: 'stress' })).toMatch(/1 person has left it since, mostly over the strain\.$/);
    expect(lastPlacedLine({ ...at, behindThen: 0, shipped: ['Atlas'], lost: 0 })).toBe('Core took 1: its projects were on schedule then, and are now. It has shipped Atlas.');
  });

  // @spec UI-DIR-008
  it('funds bets with a group chosen for each, at most two', () => {
    const { root, app } = makeApp({ run: director(4), deps: all() });
    toMoment(root, 'headcount');
    click(root, '[data-choice=spread]');
    if (scene(root) === 'reaction') click(root, '[data-action=continue]');
    for (let i = 0; i < 10 && !showing(root, 'bets'); i++) click(root, '[data-action=wait]');
    expect(showing(root, 'bets')).toBe(true);
    const offers = $$(root, '[data-offer]');
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(text(offers[0]!, '[data-field=stakes]')).toMatch(/^If it lands, your reputation and your executive's trust rise (a lot|some); if it fails, both fall (a lot|some)\.$/);
    // a bet that touches a peer says whether that peer trusts you enough to speed it
    const touching = offers.map((o) => o.textContent ?? '').filter((t) => t.includes('touches '));
    for (const t of touching) expect(t).toMatch(/touches (.+)'s organization: \1 (trusts you enough to speed it|doesn't trust you enough yet to speed it)/);
    // what a group can carry: its stress as last seen and its projects, and what speeds or slows a bet
    expect(text(root, '[data-part=bet-capacity]')).toMatch(/strained group carries a bet slowly/);
    // how each group could carry it, in words, and its size only in small print
    expect(text(offers[0]!, '[data-field=fit]')).toMatch(/^(.+ could(n’t)? carry it( easily| only as a stretch| by its deadline)?)(; .+ could(n’t)? carry it( easily| only as a stretch| by its deadline)?){2}\.$/);
    expect(text(offers[0]!, '[data-field=due]')).toMatch(/^Due in (half a quarter|\d+(\.5)? quarters?) \(\d+ weeks\)/);
    expect(text(offers[0]!, '[data-field=size]')).toMatch(/^About (half a quarter|\d+(\.5)? quarters?) of a group's work$/);
    const option = (($$(root, '[data-offer] select')[0] as unknown as HTMLSelectElement).options[1]!.textContent ?? '');
    expect(option).toMatch(/^.+: (calm|steady|busy|strained|overwhelmed), \d+ projects?$/);
    const pickers = $$(root, '[data-offer] select');
    const group = (pickers[0] as unknown as HTMLSelectElement).options[1]!.value;
    (pickers[0] as unknown as HTMLSelectElement).value = group;
    pickers[0]!.dispatchEvent(new Event('change', { bubbles: true }));
    click(root, '[data-action=fund-bets]');
    const s = app.state();
    const last = s.screen === 'run' ? s.run.commands.at(-1) : undefined;
    expect(last).toMatchObject({ kind: 'answer', choiceId: expect.stringMatching(/^fund:/) });
    expect(s.screen === 'run' && lvl(s.run).bets).toHaveLength(1);
  });

  // @spec UI-DIR-009
  it('shows a senior manager’s skill beside choices that depend on them', () => {
    const run = director(5);
    const l = lvl(run);
    const trouble = { ...l, moments: [{ id: 'dmx', kind: 'trouble' as const, week: 0, day: 0, time: 'morning' as const, title: 'A group is in trouble', text: 'It is.', status: 'open' as const, choices: [{ id: 'coach', label: 'Coach' }], groupId: l.groupIds[0]!, personId: Object.keys(l.leniency)[0]! }] };
    const r = { ...run, level: trouble, week: [{ source: 'level' as const, id: 'dmx', day: 0, time: 'morning' as const, title: 'A group is in trouble', status: 'open' as const }] };
    const { root } = makeApp({ run: r, deps: all() });
    click(root, '[data-action=start-week]');
    expect(text(root, '[data-choice=coach] [data-part=who]')).toMatch(/^leads: /);
  });
});

describe('the director’s recap, review and end', () => {
  // @spec UI-DIR-010, UI-DIR-011
  it('shows chips after a choice and a recap folded into The whole quarter', () => {
    const { root } = makeApp({ run: director(6), deps: all() });
    toMoment(root, 'headcount');
    click(root, '[data-choice=spread]');
    expect(scene(root)).toBe('reaction');
    expect($$(root, '[data-chip]').some((c) => /more people|one more person/.test(c.textContent ?? ''))).toBe(true);
    for (let i = 0; i < 30 && scene(root) !== 'recap'; i++) {
      const s = scene(root);
      if (s === 'reaction') click(root, '[data-action=continue]');
      else if (s === 'moment') click(root, '[data-action=wait]');
      else if (s === 'done') click(root, '[data-action=finish-week]');
    }
    expect(scene(root)).toBe('recap');
    expect(text(root, '[data-part=heading]')).toBe('How quarter 1 went');
    expect(text(root, '[data-part=recap-whole-week] summary')).toBe('The whole quarter');
    expect(text(root, '[data-action=close-recap]')).toBe('Start quarter 2');
    // a split reported as heads moving, and a senior manager who quit, by name and what led to it
    const r = director(6);
    const changes = { seniorManagers: [], survey: null, heads: [], moved: [{ from: 'Platform', to: 'Search', count: 14, kind: 'split' as const }], bets: [], upward: [] };
    const lead = Object.values(r.sim.people).find((p) => p.role === 'manager' && p.teamId !== null && (r.level as DirectorState).groupIds.includes(p.teamId))!;
    r.sim.week += T.weeksPerQuarter;
    Object.assign(r.sim.people[lead.id]!, { status: 'departed', departure: { week: r.sim.week - T.weeksPerQuarter, reason: 'quit' }, lowMotivationWeeks: 5, highStressWeeks: 0 });
    const shown = directorRenderer.recap(r, { changes, routine: { habits: [], goals: [] } });
    const box = document.createElement('div');
    for (const c of [shown.changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-moved] li')).toBe('Platform split: 14 moved to Search.');
    expect(text(box, '[data-part=recap-left] li')).toMatch(new RegExp(`^${lead.name} quit, after 5 weeks of low motivation`));
    // a group that lost people, by name, with how many you'd have kept
    const g = (r.level as DirectorState).groupIds[0]!;
    (r.level as DirectorState).headsLost = [{ week: r.sim.week - T.weeksPerQuarter, groupId: g, count: 3, regretted: 2, cause: 'motivation' }];
    const lost = document.createElement('div');
    for (const c of [directorRenderer.recap(r, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) lost.append(c);
    // @spec UI-RECALL-001
    const recalled = document.createElement('div');
    for (const c of [directorRenderer.recap(r, { changes: { ...changes, recalled: { personId: 'x', text: 'Kofi brings it up.' } }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) recalled.append(c);
    expect(text(recalled, '[data-part=recap-recalled] li')).toBe('Kofi brings it up.');
    expect($$(lost, '[data-part=recap-left] li').map((li) => li.textContent)).toContain(`${r.sim.teams[g]!.name} lost 3 engineers, 2 of them ones you'd have kept. Mostly it was motivation, not workload.`);
  });

  // @spec UI-QUIT-004
  it('says how a group has lost people over the year and where its risk is heading', () => {
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 2, 1], total: 4, risk: 'rising' })).toBe('Search has lost 4 over the last four quarters (1, 0, 2, 1, oldest first), and its risk of losing people is rising.');
    expect(lossTrendLine({ name: 'Search', byQuarter: [0, 0, 1, 1], total: 2, risk: 'steady' })).toMatch(/is holding\.$/);
  });

  // @spec UI-DIR-017
  it('says where the quarter’s heads went, what they cost a group at first and how its projects stand', () => {
    expect(placedLine({ name: 'Search', count: 2, behind: 0, projects: 2 })).toBe('Search took 2 new heads: settling in adds to its stress at first, and its projects move faster for them. Its projects are on schedule.');
    expect(placedLine({ name: 'Search', count: 1, behind: 1, projects: 3 })).toBe('Search took one new head: settling in adds to its stress at first, and its projects move faster for them. 1 of its 3 projects is still behind.');
    expect(placedLine({ name: 'Search', count: 1, behind: 0, projects: 0 })).toMatch(/It has no projects running\.$/);
  });

  // @spec UI-DIR-020
  it('says under Credit that the senior manager took the credit back to the group, and how motivated it is now', () => {
    const r = director(6);
    const empty = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward: [], lossesAhead: [] };
    const box = document.createElement('div');
    const credited = { groupId: 'g1', name: 'Search', lead: 'Lena', motivation: 70 };
    for (const c of [directorRenderer.recap(r, { changes: { ...empty, credited }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-credit] h3')).toBe('Credit');
    expect(text(box, '[data-part=recap-credit] li')).toBe(`Lena took your credit back to Search. Its people heard their work named at the review, and the group is ${bandWord('motivation', 70)} now.`);
    expect(creditLine(credited)).toBe(text(box, '[data-part=recap-credit] li'));
  });

  // @spec UI-DIR-019
  it('says what the listening tour raised that never became a moment, and whether the senior manager had it in hand', () => {
    const r = director(6);
    const empty = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward: [], lossesAhead: [] };
    const box = document.createElement('div');
    const heard = [
      { groupId: 'g1', group: 'Search', lead: 'Lena', text: 'the on-call rota leans on the same few people week after week', inHand: true },
      { groupId: 'g2', group: 'Checkout', lead: 'Gideon', text: 'the on-call rota leans on the same few people week after week', inHand: false },
    ];
    for (const c of [directorRenderer.recap(r, { changes: { ...empty, heard }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-heard] h3')).toBe('On the listening tour');
    expect([...box.querySelectorAll('[data-part=recap-heard] li')].map((li) => li.textContent)).toEqual([
      "Search's people told you the on-call rota leans on the same few people week after week. Lena had it in hand.",
      "Checkout's people told you the on-call rota leans on the same few people week after week. It's with Gideon for now; you'll hear if it comes back.",
    ]);
    expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
  });

  // @spec UI-DIR-011, UI-QUIT-003
  it('names the groups that may lose people under Who may leave, counting as a change', () => {
    const r = director(6);
    const empty = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward: [] };
    const render = (lossesAhead: { id: string; name: string; count: number; cause?: 'motivation' | 'stress'; because?: string[] }[]) => {
      const box = document.createElement('div');
      for (const c of [directorRenderer.recap(r, { changes: { ...empty, lossesAhead }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
      return box;
    };
    const warned = render([{ id: 'g1', name: 'Payments', count: 3 }]);
    expect(text(warned, '[data-part=recap-ahead] li')).toBe('Payments: people are talking about leaving. At this rate, about 3 go next quarter.');
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'motivation' }]), '[data-part=recap-ahead] li')).toBe('Payments: people are talking about leaving. At this rate, about 3 go next quarter. Mostly it’s motivation, not workload.');
    // what the level names as having caused it
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'stress', because: ['the bets it carries', 'new heads settling in'] }]), '[data-part=recap-ahead] li')).toBe('Payments: people are talking about leaving. At this rate, about 3 go next quarter. Mostly it’s the strain. Most of it came from the bets it carries and new heads settling in.');
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'motivation', because: ['how calibration went'] }]), '[data-part=recap-ahead] li')).toMatch(/ Most of it came from how calibration went\.$/);
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'stress' }]), '[data-part=recap-ahead] li')).toMatch(/Mostly it’s the strain\.$/);
    expect(warned.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(render([]).querySelector('[data-part=recap-ahead] li')).toBeNull();
  });

  // @spec UI-DIR-012, UI-DIR-013
  it('names the director’s measures at review, and ends a stayed run with the director’s part of the career', () => {
    let run = director(7, 'stayed');
    run = endWeeks(run, 2, all('stayed'));
    expect(run.phase).toBe('review');
    const { root } = makeApp({ run, deps: all('stayed') });
    expect(text(root, '[data-part=heading]')).toBe('Quarter 2 review');
    const names = $$(root, '[data-measure] [data-field=name]').map((n) => n.textContent);
    for (const n of ["Projects shipped on time", "People you'd have kept who left", "Your executive's confidence"]) expect(names).toContain(n);
    click(root, '[data-action=acknowledge]');
    expect(text(root, '[data-field=ending]')).toBe('You stayed a director. Three years went by without the promotion.');
    expect(text(root, '[data-field=quarters]')).toBe('2');
    expect(text(root, '[data-field=senior-managers-joined]')).toBe('nobody');
  });
});

describe('the game', () => {
  // @spec UI-DIR-016
  it('shows the director rung as playable when the game has the director level', () => {
    const { root } = makeApp({ deps: all() });
    const rungs = $$(root, '[data-part=ladder] li');
    expect(rungs.at(-1)!.textContent).toMatch(/Playable now/);
  });
});
