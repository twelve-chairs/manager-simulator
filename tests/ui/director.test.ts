// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { leaderOf, DIRECTOR_TUNING as T, directorLevel, directorView, type DirectorState } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import { BAND_WORDS, bandWord } from '../../src/ui/bands';
import { championLine, fitLines, DIRECTOR_HELP_TOPICS, creditLine, directorRenderer } from '../../src/ui/director';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, $$, CONTENT, click, makeApp, select, text } from './fixtures';
import { askFacts, askHistory, lossTrendLine } from '../../src/ui/text';

describe('director promises', () => {
  // @spec UI-PROMISE-008
  it('says what would make a stay promise hold, by the habit and setting that serve it', () => {
    expect(directorRenderer.promiseFix?.('stay:growth', 'Kofi')).toBe('set Where your time goes to “Your organization” or “Balanced” under Your habits');
    expect(directorRenderer.promiseFix?.('stay:autonomy', 'Kofi')).toBe('set Where your time goes to “Balanced” or “The room above” under Your habits');
    expect(directorRenderer.promiseFix?.('stay:recognition', 'Kofi')).toBe('set Staff meeting to “Weekly” under Your habits');
    expect(directorRenderer.promiseFix?.('stay:stability', 'Kofi')).toBe('coach their group through its trouble, or take the decision yourself');
  });
});

describe('director chips', () => {
  // @spec UI-WEEK-019
  it('shows a senior manager a choice added stress to, without moving their band, as a heavier week', () => {
    const view = { seniorManagers: [{ id: 'sm1', name: 'Kofi Mensah', motivation: 2, stress: 2, skill: 2 }], groups: [], upward: [], bets: [], player: { energy: 3, reputation: 3 } };
    const chips = directorRenderer.chips(view, view, (id, field) => (id === 'sm1' && field === 'stress' ? 1 : 0));
    expect(chips).toContainEqual({ key: 'sm:sm1:heavier', text: 'Kofi Mensah: a heavier week', tone: 'bad' });
  });

  // @spec UI-WEEK-050, UI-WEEK-051, UI-WEEK-052
  it('shows a senior manager a choice eased, motivated or won over, without moving their bands', () => {
    const view = { seniorManagers: [{ id: 'sm1', name: 'Kofi Mensah', motivation: 2, stress: 2, skill: 2 }], groups: [], upward: [], bets: [], player: { energy: 3, reputation: 3 } };
    const chips = directorRenderer.chips(view, view, (id, field) => (id !== 'sm1' ? 0 : field === 'stress' ? -1 : 1));
    expect(chips).toContainEqual({ key: 'sm:sm1:lighter', text: 'Kofi Mensah: a lighter week', tone: 'good' });
    expect(chips).toContainEqual({ key: 'sm:sm1:motivation-moved', text: 'Kofi Mensah: a little more motivated', tone: 'good' });
    expect(chips).toContainEqual({ key: 'sm:sm1:trust', text: 'Kofi Mensah: trusts you more', tone: 'good' });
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
const showing = (root: ParentNode, kind: string) => root.querySelector(`[data-scene] [data-detail=${kind}]`) !== null;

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
    expect(text(root, '.week-number')).toBe('Quarter 1');
    expect(text(root, '[data-part=review]')).toBe('Review in 2 quarters');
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
      expect(card.querySelector('[data-group]')).toBeNull();
    }
    const groups = $$(root, '[data-panel=groups] [data-group]');
    expect(groups).toHaveLength(3);
    for (const g of groups) {
      expect(text(g, '[data-field=source]')).toBe('at the survey in quarter 1');
      expect(text(g, '[data-field=headcount]')).toMatch(/\d+ people/);
      expect(text(g, '[data-field=lead]')).toMatch(/^Led by /);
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
    for (const panel of ['groups', 'upward', 'bets', 'habits']) expect(text(root, `[data-panel=${panel}] [data-part=help]`).length).toBeGreaterThan(10);
    // what drives a group's risk of losing people
    expect(text(root, '[data-panel=groups] [data-part=help]')).toMatch(/risk of losing people rises as its motivation falls and its stress climbs/);
  });
});

/** A director run whose every project is late, so every senior manager asks for heads, with only headcount open. */
function askingRun(seed: number): Run {
  const run = structuredClone(director(seed));
  for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.deadlineWeek = run.sim.week - 1;
  run.level = directorLevel.beginWeek({ ...(run.level as DirectorState), moments: [] }, run.sim);
  const m = (run.level as DirectorState).moments.find((x) => x.kind === 'headcount')!;
  run.week = [{ source: 'level', id: m.id, day: 0, time: 'morning', title: m.title, status: 'open' }];
  return run;
}

describe('the director’s scenes', () => {
  // @spec UI-DIR-018
  it('shows a bet already done as landing at the quarter’s end', () => {
    const run = structuredClone(director(4));
    const level = run.level as DirectorState;
    const p = Object.values(run.sim.projects).find((x) => level.groupIds.includes(x.teamId) && x.status === 'active')!;
    const g = p.teamId;
    Object.assign(run.sim.projects[p.id]!, { status: 'completed', progress: p.scope });
    level.bets = [{ projectId: p.id, groupId: g, landing: 6, failing: 9, peerId: level.peerIds[0]! }];
    const { root } = makeApp({ run, deps: all() });
    expect(text(root, `[data-panel=bets] [data-bet="${p.id}"] [data-field=schedule]`)).toBe('Done ahead of its deadline: it lands when the quarter ends.');
    expect(root.querySelector(`[data-panel=bets] [data-bet="${p.id}"] [data-field=progress]`)).toBeNull();
  });

  // @spec UI-DIR-007
  it('lists each ask in its senior manager’s words with what can be seen beside it, and a button per choice', () => {
    const run = askingRun(4);
    const m = (run.level as DirectorState).moments.find((x) => x.kind === 'headcount')!;
    const { root, app } = makeApp({ run, deps: all() });
    if (scene(root) !== 'moment') click(root, '[data-action=start-week]');
    const rows = $$(root, '[data-detail=asks] [data-ask]');
    expect(rows).toHaveLength(m.asks!.length);
    const a = m.asks![0]!;
    expect(rows[0]!.textContent).toContain(`${run.sim.people[a.leadId]!.name}, ${run.sim.teams[a.groupId]!.name}: asks for ${a.size}`);
    // @spec UI-DIR-025: the numbers side by side, each under its label
    const sums = $$(root, '[data-detail=plan-sums] > div').map((d) => [text(d, 'dt'), text(d, 'dd')]);
    expect(sums).toEqual([['Asked for in all', String(m.asks!.reduce((n, x) => n + x.size, 0))], ['Yours to place', String(m.heads)]]);
    expect(text(rows[0]!, '[data-field=voice]')).toMatch(/^".+"$/);
    expect(text(rows[0]!, '[data-field=facts]')).toMatch(/ at the survey; (nothing on|\d+ projects?, \d+ behind)/);
    expect(rows[0]!.querySelector('[data-field=history]')).toBeNull();
    click(root, '[data-choice^="back:"]');
    const state = app.state();
    expect(state.screen === 'run' && (state.run.level as DirectorState).promises!.length).toBeGreaterThan(0);
    const facts = { group: 'Core', stress: 3, motivation: 1, seen: 'tour' as const, projects: 0, behind: 0, lost: 0, joined: 0 };
    expect(askFacts(facts)).toBe('Core: flat and strained as you saw it; nothing on.');
    expect(askFacts({ ...facts, projects: 1, lost: 3, lostTo: 'stress' })).toBe('Core: flat and strained as you saw it; 1 project, none behind; 3 left in the last half-year, mostly over the strain.');
    expect(askFacts({ ...facts, joined: 2 })).toBe('Core: flat and strained as you saw it; nothing on; 2 joined at the last planning.');
    expect(askHistory({ last: { promised: 'Atlas back on schedule', held: true, kept: 1, made: 1 } })).toBe('Last time they promised Atlas back on schedule. It held.');
    expect(askHistory({ last: { promised: 'x', held: false, kept: 1, made: 3 } })).toBe('Last time they promised x. It didn’t hold. So far 1 of their 3 promises has held.');
    expect(askHistory({ refused: 4 })).toBe('Asked for 4 last time, and was told no.');
    expect(askHistory({})).toBe('');
  });

  // @spec UI-DIR-027
  it('titles headcount planning shown again after a case came back as that step', () => {
    const run = askingRun(4);
    const m = (run.level as DirectorState).moments.find((x) => x.kind === 'headcount')!;
    const heading = () => { const { root } = makeApp({ run, deps: all() }); if (scene(root) !== 'moment') click(root, '[data-action=start-week]'); return text(root, '[data-scene] [data-part=heading]'); };
    expect(heading()).toBe('Headcount for the half-year');
    m.asks![0]!.cased = true;
    expect(heading()).toBe('Headcount for the half-year: the case is back');
  });

  // @spec UI-DIR-008
  it('says in words what a champion claims, how their bets came out, and that a second slows both', () => {
    const c = { id: 'p', name: 'Rosa Tanaka', peer: false, group: 'Search', voice: '"x"', claims: 'a stretch' as const, led: { landed: 1, of: 2, last: { name: 'Atlas', landed: false }, now: [] as string[] } };
    expect(championLine(c)).toBe('They say it would be a stretch. The last bet they led, Atlas, failed. 1 of the 2 they led landed.');
    expect(championLine({ ...c, led: { landed: 0, of: 0, now: [] as string[] } })).toBe('They say it would be a stretch. They haven’t led a bet for you.');
    expect(championLine({ ...c, led: { landed: 0, of: 1, last: { name: 'Atlas', landed: false, late: true as const }, now: [] as string[] } })).toBe('They say it would be a stretch. The last bet they led, Atlas, shipped too late.');
    expect(championLine({ ...c, led: { landed: 0, of: 0, now: ['Nimbus'] } })).toBe('They say it would be a stretch. They lead Nimbus now.');
    expect(championLine({ id: 'k', name: 'Kofi', peer: true, voice: '"x"', led: { landed: 0, of: 0, now: [] as string[] } })).toBe('');
    const lead = { groupId: 'g1', id: 'p', name: 'Rosa Tanaka', group: 'Search', leading: ['Atlas'] };
    expect(fitLines([lead], { g1: 'easily' })).toEqual(['Rosa Tanaka (Search) could carry it easily; they lead Atlas already, and a second slows both.']);
  });

  // @spec UI-DIR-005
  it('names who leads a funded bet', () => {
    const run = structuredClone(director(4));
    const level = run.level as DirectorState;
    const p = Object.values(run.sim.projects).find((x) => level.groupIds.includes(x.teamId) && x.status === 'active')!;
    level.bets = [{ projectId: p.id, groupId: p.teamId, landing: 6, failing: 9, peerId: level.peerIds[0]! }];
    const { root } = makeApp({ run, deps: all() });
    expect(text(root, `[data-panel=bets] [data-bet="${p.id}"] [data-field=lead]`)).toBe(`, led by ${run.sim.people[leaderOf(run.sim, p.teamId)!]!.name}`);
  });

  // @spec UI-DIR-008
  it('funds bets with a group chosen for each, at most two', () => {
    const run = structuredClone(director(4));
    for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.progress = p.scope - 1;
    run.level = directorLevel.beginWeek({ ...(run.level as DirectorState), moments: [] }, run.sim);
    const card = (run.level as DirectorState).moments.find((x) => x.kind === 'bets')!;
    run.week = [{ source: 'level', id: card.id, day: 0, time: 'morning', title: card.title, status: 'open' }];
    const { root, app } = makeApp({ run, deps: all() });
    if (scene(root) !== 'moment') click(root, '[data-action=start-week]');
    expect(showing(root, 'bets')).toBe(true);
    const offers = $$(root, '[data-offer]');
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(text(offers[0]!, '[data-field=stakes]')).toMatch(/^If it lands, your reputation and your executive's trust rise (a lot|some); if it fails, both fall (a lot|some)\.$/);
    // a bet that touches a peer says whether that peer trusts you enough to speed it
    const touching = offers.map((o) => o.textContent ?? '').filter((t) => t.includes('touches '));
    for (const t of touching) expect(t).toMatch(/touches (.+)'s organization: \1 (trusts you enough to speed it|doesn't trust you enough yet to speed it)/);
    // what a group can carry: its stress as last seen and its projects, and what speeds or slows a bet
    expect(text(root, '[data-part=bet-capacity]')).toMatch(/Whoever wanted a bet drives it.*anyone leading two.*strained group carries a bet slowly/);
    // how each group could carry it, in words, and its size only in small print
    const fits = $$(offers[0]!, '[data-field=fit] li').map((x) => x.textContent ?? '');
    expect(fits).toHaveLength(3);
    for (const f of fits) expect(f).toMatch(/^.+ \(.+\) could(n’t)? carry it( easily| only as a stretch, and may run late| by its deadline)?\.$/);
    // who wants it, in their words, and what they claim
    for (const o of offers) {
      expect(text(o, '[data-field=champion] strong')).toMatch(/ wants (to lead it|it done)$/);
      expect(text(o, '[data-field=voice]')).toMatch(/^".+"$/);
    }
    expect(text(offers[0]!, '[data-field=due]')).toMatch(/^Due in (half a quarter|\d+(\.5)? quarters?) \(\d+ weeks\)/);
    expect(text(offers[0]!, '[data-field=size]')).toMatch(/^About (half a quarter|\d+(\.5)? quarters?) of a group's work$/);
    const option = (($$(root, '[data-offer] select')[0] as unknown as HTMLSelectElement).options[1]!.textContent ?? '');
    expect(option).toMatch(/^.+, .+: (calm|steady|busy|strained|overwhelmed), \d+ projects?$/);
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
    const { root } = makeApp({ run: askingRun(6), deps: all() });
    if (scene(root) !== 'moment') click(root, '[data-action=start-week]');
    click(root, '[data-choice^="back:"]');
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
    // @spec UI-WEEK-054
    // a reorganization asks nothing of the player: it is under Also this quarter, not among what changed
    expect(box.querySelector('[data-part=recap-moved] li')).toBeNull();
    const also = document.createElement('div');
    for (const c of [shown.also].flat(3)) if (c instanceof Node) also.append(c);
    expect(text(also, '[data-part=recap-moved] li')).toBe('Platform split: 14 moved to Search.');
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
    // @spec UI-QUIT-007
    const who = leaderOf(r.sim, g);
    const holder = who ? r.sim.people[who]!.name : 'its senior manager';
    const line = $$(lost, '[data-part=recap-left] li').map((li) => li.textContent ?? '').find((t) => t.startsWith(r.sim.teams[g]!.name))!;
    expect(line.startsWith(`${r.sim.teams[g]!.name} lost 3 engineers, 2 of them ones you'd have kept. Mostly it was motivation, not workload. Nothing lately pushed it down: it sits where ${holder} holds it. Growing them, by coaching them through trouble or pairing them with a capable peer, or a stronger senior manager, lifts it.`)).toBe(true);
    // @spec UI-QUIT-004
    // the year's losses of a group that lost people this quarter end its line, rather than a second line under Over the last year
    expect(line).toMatch(/ Over the last year, it has lost 3 \(0, 0, 0, 3, oldest first\), and its risk of losing people is /);
    const lostAlso = document.createElement('div');
    for (const c of [directorRenderer.recap(r, { changes, routine: { habits: [], goals: [] } }).also].flat(3)) if (c instanceof Node) lostAlso.append(c);
    expect(lostAlso.querySelector(`[data-part=recap-trend] [data-group="${g}"]`)).toBeNull();
  });

  // @spec UI-QUIT-004
  it('says how a group has lost people over the year and where its risk is heading', () => {
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 2, 1], total: 4, risk: 'rising' })).toBe('Search has lost 4 over the last four quarters (1, 0, 2, 1, oldest first), and its risk of losing people is rising.');
    expect(lossTrendLine({ name: 'Search', byQuarter: [0, 0, 1, 1], total: 2, risk: 'steady' })).toMatch(/is holding\.$/);
    // a risk that holds high must not read as settled
    expect(lossTrendLine({ name: 'Search', byQuarter: [0, 0, 1, 1], total: 2, risk: 'steady', band: 3 })).toMatch(/is holding at high\.$/);
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 2, 1], total: 4, risk: 'rising', band: 2 })).toMatch(/is rising, now elevated\.$/);
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 2, 1], total: 4, risk: 'falling', band: 1 })).toMatch(/is falling, now moderate\.$/);
    // what the risk alone takes in a year, so a year's losses read against it
    expect(lossTrendLine({ name: 'Search', byQuarter: [3, 4, 1, 1], total: 9, risk: 'steady', band: 0, perYear: 3 })).toBe('Search has lost 9 over the last four quarters (3, 4, 1, 1, oldest first), and its risk of losing people is holding at low, about 3 a year at its size.');
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 0, 1], total: 2, risk: 'falling', band: 0, perYear: 0 })).toMatch(/is falling, now low, fewer than one a year at its size\.$/);
    // said at the end of the group's line under Who left
    expect(lossTrendLine({ name: 'Search', byQuarter: [1, 0, 2, 1], total: 4, risk: 'rising', band: 2 }, true)).toBe('Over the last year, it has lost 4 (1, 0, 2, 1, oldest first), and its risk of losing people is rising, now elevated.');
  });

  // @spec UI-DIR-022
  it('lists in the recap what came of promises made for heads', () => {
    const box = document.createElement('div');
    const changes = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward: [], lossesAhead: [], promises: ['Your executive heard that Rosa’s promise held, and trusts you more for it.'] };
    for (const c of [directorRenderer.recap(director(6), { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-promises] li')).toContain('promise held');
    expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
    // and those settled as the quarter ended, before the executive hears of them
    const run = structuredClone(director(6));
    const level = run.level as DirectorState;
    const g = level.groupIds[0]!;
    const lead = leaderOf(run.sim, g)!;
    level.promises = [{ week: run.sim.week - 26, groupId: g, leadId: lead, count: 2, needed: 2, kind: 'keep', outcome: 'kept' }];
    const now = document.createElement('div');
    for (const c of [directorRenderer.recap(run, { changes: { ...changes, promises: undefined }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) now.append(c);
    expect(text(now, '[data-part=recap-promises] li')).toBe(`${run.sim.people[lead]!.name} promised no more than one more person leaving for 2 heads. It held.`);
    expect(now.querySelector('[data-part=recap-quiet]')).toBeNull();
  });

  // @spec UI-DIR-007
  it('lists above the asks the promises that came due from people who ask for nothing', () => {
    const run = askingRun(4);
    const level = run.level as DirectorState;
    const m = level.moments.find((x) => x.kind === 'headcount')!;
    const gone = m.asks!.at(-1)!;
    level.promises = [{ week: run.sim.week - 26, groupId: gone.groupId, leadId: gone.leadId, count: 2, needed: 2, kind: 'keep', outcome: 'broken' }];
    const shown = () => { const { root } = makeApp({ run, deps: all() }); if (scene(root) !== 'moment') click(root, '[data-action=start-week]'); return root; };
    expect(shown().querySelector('[data-detail=settled]')).toBeNull();
    m.asks = m.asks!.slice(0, -1);
    expect(text(shown(), '[data-detail=settled] li')).toMatch(/It didn’t hold\.$/);
  });

  // @spec UI-WEEK-054
  it('opens The whole quarter with what asks nothing of the player, under Also this quarter, and leaves it out of what changed', () => {
    const r = endWeeks(director(6), 1, all());
    expect(r.lastWeek).toBeTruthy();
    const recap = r.lastWeek!.recap as { changes: Record<string, unknown> };
    recap.changes = { ...recap.changes, survey: { quarter: 2, groups: [{ id: 'g1', name: 'Search', motivation: 60, stress: 30 }] }, lossesAhead: [], slipped: [], bets: [], upward: [], promises: [] };
    const { root } = makeApp({ run: r, deps: all() });
    expect(scene(root)).toBe('recap');
    const also = $(root, '[data-part=recap-whole-week] .whole-week-body > [data-part=recap-also]');
    expect(also.previousElementSibling, 'first in The whole quarter').toBeNull();
    expect(text(also, ':scope > h3')).toBe('Also this quarter');
    expect(text(also, '[data-part=recap-survey] li')).toMatch(/^Search: /);
    expect(root.querySelector('[data-part=recap-changes] [data-part=recap-survey]')).toBeNull();
  });

  // @spec UI-DIR-020
  it('says under Credit that the senior manager took the credit back to the group, and how motivated it is now', () => {
    const r = director(6);
    const empty = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward: [], lossesAhead: [] };
    const box = document.createElement('div');
    const credited = { groupId: 'g1', name: 'Search', lead: 'Lena', motivation: 70 };
    const shown = directorRenderer.recap(r, { changes: { ...empty, credited }, routine: { habits: [], goals: [] } });
    for (const c of [shown.also].flat(3)) if (c instanceof Node) box.append(c);
    expect([shown.changes].flat(3).some((c) => c instanceof HTMLElement && c.dataset.part === 'recap-credit')).toBe(false);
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
    const shown = directorRenderer.recap(r, { changes: { ...empty, heard }, routine: { habits: [], goals: [] } });
    for (const c of [shown.also].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-heard] h3')).toBe('On the listening tour');
    expect([...box.querySelectorAll('[data-part=recap-heard] li')].map((li) => li.textContent)).toEqual([
      "Search's people told you the on-call rota leans on the same few people week after week. Lena had it in hand.",
      "Checkout's people told you the on-call rota leans on the same few people week after week. It's with Gideon for now; you'll hear if it comes back.",
    ]);
    // @spec UI-WEEK-054: what it heard asks nothing of the player, so a quarter with only that is quiet
    const changed = document.createElement('div');
    for (const c of [shown.changes].flat(3)) if (c instanceof Node) changed.append(c);
    expect(changed.querySelector('[data-part=recap-quiet]')).not.toBeNull();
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
    // @spec UI-QUIT-007: named by the group's senior manager
    const lead = leaderOf(r.sim, 'g1');
    const holder = lead ? r.sim.people[lead]!.name : 'its senior manager';
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'motivation' }]), '[data-part=recap-ahead] li')).toBe(`Payments: people are talking about leaving. At this rate, about 3 go next quarter. Mostly it’s motivation, not workload. Nothing lately pushed it down: it sits where ${holder} holds it. Growing them, by coaching them through trouble or pairing them with a capable peer, or a stronger senior manager, lifts it.`);
    // what the level names as having caused it
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'stress', because: ['the bets it carries', 'new heads settling in'] }]), '[data-part=recap-ahead] li')).toBe('Payments: people are talking about leaving. At this rate, about 3 go next quarter. Mostly it’s the strain. Most of it came from the bets it carries and new heads settling in.');
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'motivation', because: ['how calibration went'] }]), '[data-part=recap-ahead] li')).toMatch(/ Most of it came from how calibration went\.$/);
    expect(text(render([{ id: 'g1', name: 'Payments', count: 3, cause: 'stress' }]), '[data-part=recap-ahead] li')).toMatch(/Mostly it’s the strain\.$/);
    expect(warned.querySelector('[data-part=recap-quiet]')).toBeNull();
    // @spec UI-QUIT-008: and ends with the one to watch, with the director's lever for what drives it
    const two = render([{ id: 'g1', name: 'Payments', count: 1, cause: 'motivation' }, { id: 'g2', name: 'Ledger', count: 3, cause: 'stress' }]);
    expect(text(two, '[data-part=recap-watch-text]')).toBe('Ledger is the one to watch: about 3 may go next quarter, mostly from strain. Coaching or taking the decision on a group in trouble eases its strain, and new heads add to it for a quarter.');
    expect(render([]).querySelector('[data-part=recap-watch]')).toBeNull();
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
    expect(rungs.at(-1)!.dataset.state).toBe('playable');
    expect(rungs.at(-1)!.textContent).not.toMatch(/Coming later/);
  });
});

describe('the director recap on trust', () => {
  // @spec UI-DIR-028
  it('says once per role what wins back the trust of someone above or beside you who trusts you less', () => {
    const run = director(6);
    const l = lvl(run);
    const [p1, p2] = l.peerIds as [string, string];
    const upward = [{ id: l.executiveId, name: 'Exec', change: 'trusts you less' }, { id: p1, name: 'One', change: 'trusts you less' }, { id: p2, name: 'Two', change: 'trusts you more' }];
    const changes = { seniorManagers: [], survey: null, heads: [], moved: [], bets: [], upward };
    const box = document.createElement('div');
    for (const c of [directorRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect($$(box, '[data-part=recap-upward] li').map((x) => x.textContent)).toEqual([
      'Exec trusts you less. Straight quarterly reviews, kept promises for heads and bets that land win it back.',
      'One trusts you less. Agreeing to what a peer asks, or funding a bet they want done, wins it back.',
      'Two trusts you more.',
    ]);
  });
});

/** What a scripted player reads from a `data-facts` attribute. */
const facts = (el: HTMLElement) => JSON.parse(el.dataset.facts ?? 'null') as Record<string, unknown>;
type AskShown = NonNullable<ReturnType<typeof directorView>['moments'][number]['asks']>[number];
/** An ask's facts as the view holds them, for comparing with what the scene carries. */
const askFactsOf = (a: AskShown) => ({
  kind: a.kind, size: a.size, stress: a.stress, motivation: a.motivation, projects: a.projects, behind: a.behind, lost: a.lost, joined: a.joined,
  ...(a.last && { last: { held: a.last.held, kept: a.last.kept, made: a.last.made } }),
  ...(a.refused !== undefined && { refused: a.refused }),
});

describe('the director’s facts for tooling', () => {
  // @spec UI-DIR-029
  it('carries each ask’s facts in a data-facts attribute, shown to no one', () => {
    const run = askingRun(4);
    const m = directorView(lvl(run), run.sim).moments.find((x) => x.kind === 'headcount')!;
    const { root } = makeApp({ run, deps: all() });
    if (scene(root) !== 'moment') click(root, '[data-action=start-week]');
    const rows = $$(root, '[data-detail=asks] [data-ask]');
    expect(rows.map((r) => r.dataset.ask)).toEqual(m.asks!.map((a) => a.groupId));
    rows.forEach((r, i) => expect(facts(r)).toEqual(askFactsOf(m.asks![i]!)));
    expect(text(root, '[data-scene]')).not.toContain('"kind"');
  });

  // @spec UI-DIR-030
  it('carries each bet’s facts in a data-facts attribute: its size and deadline, who wants it and what they claim, and who could lead it', () => {
    const run = structuredClone(director(4));
    for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.progress = p.scope - 1;
    run.level = directorLevel.beginWeek({ ...lvl(run), moments: [] }, run.sim);
    const card = lvl(run).moments.find((x) => x.kind === 'bets')!;
    run.week = [{ source: 'level', id: card.id, day: 0, time: 'morning', title: card.title, status: 'open' }];
    const m = directorView(lvl(run), run.sim).moments.find((x) => x.id === card.id)!;
    const { root } = makeApp({ run, deps: all() });
    if (scene(root) !== 'moment') click(root, '[data-action=start-week]');
    const offers = $$(root, '[data-offer]');
    expect(offers.map((o) => o.dataset.offer)).toEqual(m.offers!.map((o) => o.id));
    for (const o of offers) {
      const id = o.dataset.offer!;
      const offer = m.offers!.find((x) => x.id === id)!;
      const c = m.champions?.[id];
      expect(facts(o)).toEqual({
        deadlineWeeks: offer.deadlineWeeks,
        quarters: m.quarters?.[id],
        champion: c ? { id: c.id, peer: c.peer, ...(c.claims && { claims: c.claims }) } : null,
        fit: m.fit?.[id] ?? {},
        leads: (m.leads ?? []).map((l) => ({ groupId: l.groupId, id: l.id, leading: l.leading })),
      });
    }
  });
});

describe('above and beside you', () => {
  // @spec UI-VP-025
  it('says on the card of the executive, while less than trusting, what wins them back', () => {
    const at = (trust: number) => {
      const run = structuredClone(director(3));
      const exec = lvl(run).executiveId;
      run.sim.people[exec]!.trust = trust;
      return makeApp({ run, deps: all() }).root.querySelector(`[data-panel=upward] [data-outsider="${exec}"] [data-field=win-back]`)?.textContent;
    };
    expect(at(20)).toBe('Straight quarterly reviews, kept promises for heads and bets that land win it back.');
    expect(at(85)).toBeUndefined();
  });
});
