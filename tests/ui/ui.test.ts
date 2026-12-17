// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { WANT_LEVERS, band, lineManagerLevel, type LineState, type View } from '../../src/levels/line-manager';
import { apply, newRun, type AnyLevel, type Command, type Dependencies, type Run } from '../../src/loop';
import { REVIEW_TUNING, verdictOf } from '../../src/review';
import { BAND_WORDS, bandWord } from '../../src/ui/bands';
import { emphasis } from '../../src/ui/text';
import { aimGauge, battery as batteryOf } from '../../src/ui/icons';
import { cameFromWords, periodWords } from '../../src/ui/app';
import { face } from '../../src/ui/faces';
import { moveBar } from '../../src/ui/recap-art';
import { lineManagerRenderer } from '../../src/ui/line-manager';
import { seniorManagerRenderer } from '../../src/ui/senior-manager';
import { directorRenderer } from '../../src/ui/director';
import { vpRenderer } from '../../src/ui/vp';
import { current, waitUntil } from '../loop/fixtures';
import { $, $$, CONTENT, DEPS, click, endWeeks, level, makeApp, run, select, step, text } from './fixtures';
import { sit } from '../situations/fixtures';

const L = lineManagerLevel;
const word = (kind: keyof typeof BAND_WORDS, value: number) => BAND_WORDS[kind][band(value)];
const scene = (root: ParentNode) => $(root, '[data-scene]').dataset.scene;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/** A run in week 0 past Before Monday: a moment has been let wait, so the page opens on the current moment. */
const playing = (seed = 5) => step(run(seed), { kind: 'wait' });

/** A run whose current moment is a line manager work moment offering to give the work to someone. */
function atWorkMoment(): Run {
  for (let seed = 1; seed < 40; seed++) {
    let r = playing(seed);
    while (current(r)) {
      const m = current(r)!;
      const lm = m.source === 'level' ? level(r).moments.find((x) => x.id === m.id)! : undefined;
      if (lm?.kind === 'work' && lm.choices.some((c) => c.id.startsWith('give:'))) return r;
      r = step(r, { kind: 'wait' });
    }
  }
  throw new Error('no seed has a work moment to give away');
}

describe('the page', () => {
  // @spec UI-SHELL-014
  it('opens on an org chart of faces above the game’s name: the player over five engineers, one strained', () => {
    const { root } = makeApp();
    const hero = $(root, '[data-screen=start] [data-part=hero]');
    expect(hero.getAttribute('aria-hidden')).toBe('true');
    expect(hero.compareDocumentPosition($(root, '[data-screen=start] h1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect($$(hero, '[data-part=hero-you] svg[data-face]')).toHaveLength(1);
    const team = $$(hero, '[data-part=hero-team] svg[data-face]');
    expect(team).toHaveLength(5);
    expect(new Set(team.map((f) => f.getAttribute('data-traits'))).size).toBe(5);
    expect(new Set(team.map((f) => f.getAttribute('data-mood'))).size).toBeGreaterThan(1);
    expect(team.filter((f) => f.getAttribute('data-brows') === 'worried')).toHaveLength(1);
  });

  // @spec UI-SHELL-016
  it('shows what a turn holds in four tiles after the buttons, each with its picture', () => {
    const { root } = makeApp();
    const tiles = $(root, '[data-screen=start] [data-part=tiles]');
    expect($(root, '[data-screen=start] .start-actions').compareDocumentPosition(tiles) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const items = $$(tiles, ':scope > li');
    expect(items.map((li) => li.dataset.tile)).toEqual(['moments', 'projects', 'people', 'reviews']);
    expect(items.map((li) => text(li, 'strong'))).toEqual(['Moments', 'Projects', 'People', 'Reviews']);
    for (const li of items) {
      expect($(li, '.tile-pic').getAttribute('aria-hidden')).toBe('true');
      expect(text(li, 'strong + span').length).toBeGreaterThan(20);
    }
    expect($(items[0]!, 'svg').getAttribute('data-icon')).toBe('chat');
    const lines = $$(items[1]!, 'svg[data-part=timeline]');
    expect(lines.map((l) => l.getAttribute('data-late'))).toEqual(['false', 'true']);
    expect($$(items[2]!, 'svg[data-face]')).toHaveLength(3);
    expect($(items[3]!, 'svg').getAttribute('data-icon')).toBe('review');
  });

  // @spec UI-SHELL-017
  it('marks the start buttons with a play triangle and an upload arrow', () => {
    const { root } = makeApp();
    const iconOf = (sel: string) => $(root, `[data-screen=start] ${sel} > svg`);
    expect(iconOf('[data-action=begin]').getAttribute('data-icon')).toBe('play');
    expect(iconOf('[data-action=load]').getAttribute('data-icon')).toBe('upload');
    for (const sel of ['[data-action=begin]', '[data-action=load]']) expect(iconOf(sel).getAttribute('aria-hidden')).toBe('true');
    expect(text(root, '[data-screen=start] [data-action=begin]')).toBe('Start a new game');
    expect(text(root, '[data-screen=start] [data-action=load]')).toBe('Load a saved game');
  });

  // @spec UI-SHELL-015
  it('shows who each rung manages in faces: engineers, managers with their teams, leaders over their organizations', () => {
    const { root } = makeApp();
    const rungs = $$(root, '[data-part=ladder] li');
    const crew = (i: number) => $(rungs[i]!, '[data-part=crew]');
    for (let i = 0; i < 3; i++) expect(crew(i).getAttribute('aria-hidden')).toBe('true');
    expect($$(crew(0), 'svg[data-face]')).toHaveLength(5);
    expect($$(crew(0), '.crew-dot')).toHaveLength(0);
    expect($$(crew(1), 'svg[data-face]')).toHaveLength(3);
    expect($$(crew(1), '.crew-unit').map((u) => u.querySelectorAll('.crew-dot').length)).toEqual([4, 4, 4]);
    expect($$(crew(2), 'svg[data-face]')).toHaveLength(3);
    expect($$(crew(2), '.crew-unit').map((u) => u.querySelectorAll('.crew-dot').length)).toEqual([8, 8, 8]);
  });

  // @spec UI-SHELL-001
  it('starts on the start screen with a new seed, and begins a run from it', () => {
    const { root, app } = makeApp();
    expect($(root, '[data-screen]').dataset.screen).toBe('start');
    click(root, '[data-action=begin]');
    expect($(root, '[data-screen]').dataset.screen).toBe('week');
    const state = app.state();
    expect(state.screen === 'run' && state.run.seed).toBe(42);
  });

  // @spec UI-SHELL-006
  it('shows the disclaimer on the start screen', () => {
    const { root } = makeApp();
    expect(text(root, '[data-part=disclaimer]')).toBe(
      "Manager Simulator is a game. Its people, companies and situations are fictional, and its outcomes are simplified for play. It is not management, career, legal or HR advice; don't use it to make real decisions about real people.",
    );
  });

  // @spec UI-SHELL-007
  it('shows the version the build stamped on the start screen', () => {
    const { root } = makeApp({ version: 'v0.1.142 (93face2)' });
    expect(text(root, '[data-field=version]')).toBe('Version v0.1.142 (93face2)');
  });

  // @spec UI-SHELL-012
  it('shows the copyright notice on the start screen', () => {
    expect(text(makeApp().root, '[data-part=copyright]')).toBe('© 2026 Twelve Chairs Software. All rights reserved.');
  });

  // @spec UI-SHELL-008
  it('shows the seed on no screen', () => {
    const seed = 3141592653;
    const start = makeApp({ seeds: [seed] }).root;
    expect($(start, '[data-screen]').dataset.screen).toBe('start');
    const week = playing(seed);
    const review = endWeeks(run(seed), 13);
    expect(review.phase).toBe('review');
    const ended = { ...review, phase: 'ended' as const, ending: 'burnout' as const, review: null };
    for (const root of [start, makeApp({ run: week }).root, makeApp({ run: review }).root, makeApp({ run: ended }).root]) {
      expect(root.textContent).not.toContain(String(seed));
      expect(root.querySelector('[data-field=seed]')).toBeNull();
    }
  });

  // @spec UI-SHELL-009
  it('pitches the climb on the start screen, with buttons to start a new game and load a saved one', () => {
    const { root, app } = makeApp();
    expect(text(root, '[data-part=tagline]')).toBe('Every promotion is a new job.');
    expect(text(root, '[data-part=pitch]')).toBe(
      'Start with a team of five engineers and a pager. Earn your way to managing managers, then a whole organization, and learn a new job at every step.',
    );
    expect(text(root, '[data-action=load]')).toBe('Load a saved game');
    // the file input is hidden behind the button, which opens its picker
    const input = $(root, '[data-input=import]') as HTMLInputElement;
    expect(input.hidden).toBe(true);
    let opened = 0;
    input.click = () => {
      opened++;
    };
    click(root, '[data-action=load]');
    expect(opened).toBe(1);
    expect(text(root, '[data-action=begin]')).toBe('Start a new game');
    click(root, '[data-action=begin]');
    expect(app.state().screen).toBe('run');
  });

  // @spec UI-SHELL-010
  it('shows the career ladder from line manager up', () => {
    const rungs = $$(makeApp().root, 'ol[data-part=ladder] > li').map((li) => [text(li, '[data-field=level]'), text(li, '[data-part=rung-text]')]);
    expect(rungs).toEqual([
      ['Line manager', 'You manage a team of five engineers. Each turn is a week.'],
      ['Senior manager', 'You manage several teams, through their managers. Each turn is a month.'],
      ['Director and above', 'You manage an organization. Each turn is a quarter.'],
    ]);
  });

  // @spec UI-SHELL-011
  it('draws the rungs the game has a level for as playable, unlabelled, and marks the rest coming later', () => {
    const statuses = (deps: Dependencies) =>
      $$(makeApp({ deps }).root, '[data-part=ladder] li').map((li) => [li.dataset.state, li.querySelector('[data-field=status]')?.textContent ?? null]);
    const playable = ['playable', null];
    const coming = ['coming', 'Coming later'];
    expect(statuses(DEPS)).toEqual([playable, coming, coming]);
    const as = (id: string) => ({ ...lineManagerLevel, params: { ...lineManagerLevel.params, id } }) as unknown as AnyLevel;
    expect(statuses({ ...DEPS, levels: [lineManagerLevel, as('senior-manager')] })).toEqual([playable, playable, coming]);
    // director and above may span several levels: any of them lights the rung
    expect(statuses({ ...DEPS, levels: [lineManagerLevel, as('vp')] })).toEqual([playable, coming, playable]);
  });

  // @spec UI-SHELL-002
  it('shows the screen for the run’s phase', () => {
    expect($(makeApp({ run: run() }).root, '[data-screen]').dataset.screen).toBe('week');
    const review = endWeeks(run(), 13);
    expect(review.phase).toBe('review');
    expect($(makeApp({ run: review }).root, '[data-screen]').dataset.screen).toBe('review');
    const ended = { ...review, phase: 'ended' as const, ending: 'burnout' as const, review: null };
    expect($(makeApp({ run: ended }).root, '[data-screen]').dataset.screen).toBe('ended');
  });

  // @spec UI-SHELL-002
  it('says so rather than crashing when a run’s level is not available', () => {
    const { root } = makeApp({ run: { ...run(), levelId: 'director' } });
    expect($(root, '[data-screen]').dataset.screen).toBe('unavailable');
  });

  // @spec UI-SHELL-003, UI-WEEK-003
  it('redraws from the new run after a command', () => {
    const { root, app } = makeApp({ run: playing() });
    expect(scene(root)).toBe('moment');
    click(root, '[data-action=end-week]');
    expect(scene(root)).toBe('recap');
    const state = app.state();
    expect(state.screen === 'run' && state.run.commands).toEqual([{ kind: 'wait' }, { kind: 'endWeek' }]);
  });

  // @spec UI-SHELL-004
  it('shows a refused command’s error next to its control and changes nothing else', () => {
    const refusing: AnyLevel = { ...L, choose: () => ({ ok: false, error: 'refused for the test' }), plan: () => ({ ok: false, error: 'habit refused' }) };
    const deps = { ...DEPS, levels: [refusing] };
    const r = waitUntil(playing(), 'level', deps);
    const { root, app } = makeApp({ run: r, deps });
    const choice = $(root, '[data-scene] [data-choice]');
    choice.click();
    expect(text($(root, '[data-scene] [data-choice]').parentElement!, '[data-error]')).toBe('refused for the test');
    let state = app.state();
    expect(state.screen === 'run' && state.run).toEqual(r);
    select(root, '[data-panel=habits] [data-habit=ceremonies]', 'light');
    expect(text($(root, '[data-panel=habits] [data-habit=ceremonies]').parentElement!, '[data-error]')).toBe('habit refused');
    state = app.state();
    expect(state.screen === 'run' && state.run).toEqual(r);
  });

  // @spec UI-SHELL-005
  it('moves focus to the scene heading when the scene changes, and keeps it on a habit control', () => {
    const { root } = makeApp({ run: playing(), attach: true });
    click(root, '[data-scene] [data-action=wait]');
    expect(document.activeElement).toBe($(root, '[data-scene] [data-part=heading]'));
    $(root, '[data-scene] [data-choice]').click();
    expect(scene(root)).toBe('reaction');
    expect(document.activeElement).toBe($(root, '[data-scene] [data-part=heading]'));
    $(root, '[data-panel=habits] [data-habit=ceremonies]').focus();
    select(root, '[data-panel=habits] [data-habit=ceremonies]', 'light');
    expect(document.activeElement).toBe($(root, '[data-panel=habits] [data-habit=ceremonies]'));
    click(root, '[data-action=end-week]');
    expect(document.activeElement).toBe($(root, '[data-scene] [data-part=heading]'));
  });

  // @spec UI-TEXT-001
  it('puts names and content on the page as text, never as markup', () => {
    const r = structuredClone(playing());
    const e = Object.keys(r.sim.people).sort()[0]!;
    r.sim.people[e]!.name = '<img src=x onerror="alert(1)">Ana';
    const { root } = makeApp({ run: r });
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror="alert(1)">Ana');
  });

  // @spec UI-TEXT-002
  it('shows emphasis as emphasized text and leaves unmatched markers alone', () => {
    const wrap = (nodes: Node[]) => {
      const div = document.createElement('div');
      div.append(...nodes);
      return div;
    };
    const a = wrap(emphasis('a *quiet* week and _really_ late'));
    expect([...a.querySelectorAll('em')].map((x) => x.textContent)).toEqual(['quiet', 'really']);
    expect(a.textContent).toBe('a quiet week and really late');
    expect(wrap(emphasis('5 * 3 is 15')).querySelector('em')).toBeNull();
    const later = wrap(emphasis('Pick *one*, budget 5 * 3, then *two*'));
    expect([...later.querySelectorAll('em')].map((x) => x.textContent)).toEqual(['one', 'two']);
    expect(wrap(emphasis('the deploy_job_runner failed')).querySelector('em')).toBeNull();
    expect(wrap(emphasis('**urgent**')).textContent).toBe('**urgent**');
    const tricky = wrap(emphasis('*<b>bold</b>*'));
    expect(tricky.querySelector('b')).toBeNull();
    expect(tricky.querySelector('em')!.textContent).toBe('<b>bold</b>');
    // Mixed markers: the earliest emphasis wins, and a marker inside it is plain text.
    const ems = (text: string) => [...wrap(emphasis(text)).querySelectorAll('em')].map((x) => x.textContent);
    expect(ems('_a *b_ *c*')).toEqual(['a *b', 'c']);
    expect(ems('*a _b* c_')).toEqual(['a _b']);
    expect(ems('_one_ and *two* and _three_')).toEqual(['one', 'two', 'three']);
    expect(ems('*x*_y_')).toEqual(['x', 'y']);
  });
});

describe('the header', () => {
  // @spec UI-WEEK-023
  it('shows each stat with its icon, its name as hidden text and a tooltip with its value', () => {
    const r = waitUntil(playing(), 'level');
    const { root } = makeApp({ run: r });
    const v = L.view(level(r), r.sim) as View;
    const row = $(root, 'header .status-row');
    expect($(row, '.week-number svg[data-icon=calendar]')).toBeTruthy();
    expect(text(row, '.week-number')).toBe('Week 1');
    const review = $(row, '[data-part=review]');
    expect($(review, 'svg[data-icon=review]')).toBeTruthy();
    expect(review.querySelector('.visually-hidden')).toBeNull();
    expect(text(review, '[data-part=review-label]')).toBe('Review in ');
    expect(review.getAttribute('title')).toBe('Review in 13 weeks');
    const energy = $(row, '[data-part=energy]');
    expect(text(energy, '.visually-hidden')).toBe('Energy ');
    expect(energy.getAttribute('title')).toBe(`Energy: ${BAND_WORDS.energy[v.player.energy]}`);
    const reputation = $(row, '[data-part=reputation]');
    expect($(reputation, 'svg[data-icon=star]')).toBeTruthy();
    expect(text(reputation, '.visually-hidden')).toBe('Reputation ');
    expect(reputation.getAttribute('title')).toBe(`Reputation: ${word('reputation', r.sim.player.reputation)}`);
    for (const svg of $$(row, '.week-number svg, [data-part] svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(row.querySelector('meter')).toBeNull();
  });

  // @spec UI-WEEK-026
  it('shows the days as dots named by tooltip and hidden text, the current day marked', () => {
    const r = waitUntil(playing(), 'level');
    const { root } = makeApp({ run: r });
    const dots = $$(root, 'header [data-panel=days] [data-day]');
    expect(dots.map((d) => d.getAttribute('title'))).toEqual(DAY_NAMES);
    expect(dots.map((d) => d.textContent)).toEqual(DAY_NAMES);
    expect(dots.every((d) => d.querySelector('.visually-hidden') !== null)).toBe(true);
    const day = current(r)!.day;
    expect(dots.map((d) => d.getAttribute('aria-current'))).toEqual(DAY_NAMES.map((_, i) => (i === day ? 'date' : null)));
  });

  // @spec UI-WEEK-024
  it('fills the energy battery to the band, red when empty, amber when low, green above', () => {
    for (const band of [0, 1, 2, 3, 4]) {
      const svg = batteryOf(band);
      expect(svg.querySelectorAll('[data-cell=on]')).toHaveLength(band);
      expect(svg.querySelectorAll('[data-cell]')).toHaveLength(4);
      expect(svg.getAttribute('data-tone')).toBe(band === 0 ? 'empty' : band === 1 ? 'low' : 'ok');
    }
  });

  // @spec UI-WEEK-001
  it('shows the week, weeks to review, the days, energy, reputation and goals', () => {
    const r = waitUntil(playing(), 'level');
    const { root } = makeApp({ run: r });
    const v = L.view(level(r), r.sim) as View;
    expect(text(root, '[data-field=week]')).toBe('1');
    expect(text(root, '[data-field=weeks-to-review]')).toBe('13');
    expect(text(root, '[data-part=review]')).toBe('Review in 13 weeks');
    const { root: last } = makeApp({ run: { ...r, sim: { ...r.sim, week: 12 } } });
    expect(text(last, '[data-part=review]')).toBe('Review in 1 week');
    const day = current(r)!.day;
    expect($$(root, '[data-panel=days] [data-day]').map((d) => d.dataset.state)).toEqual([0, 1, 2, 3, 4].map((i) => (i < day ? 'past' : i === day ? 'now' : 'ahead')));
    expect(text(root, '[data-field=energy]')).toBe(BAND_WORDS.energy[v.player.energy]);
    expect($(root, 'svg[data-battery]').getAttribute('data-level')).toBe(String(v.player.energy));
    expect(text(root, '[data-field=reputation]')).toBe(word('reputation', r.sim.player.reputation));
    expect($$(root, '[data-panel=goals] [data-goal]').map((g) => [text(g, '[data-field=text]'), text(g, '[data-field=progress]')])).toEqual(v.goals.map((g) => [g.text, g.progress]));
  });
});

describe('the header at the edge of burnout', () => {
  // @spec UI-WEEK-012, UI-WEEK-013
  it('says the player is at the edge, and counts the weeks they ended there toward burnout', () => {
    const r = structuredClone(playing());
    r.sim.player.stress = 85;
    let root = makeApp({ run: r }).root;
    expect(text(root, '[data-field=energy]')).toBe('running on fumes');
    // before a week has ended at the edge, the earlier warning shows (UI-WEEK-014), not the count
    expect(text(root, '[data-field=burnout]')).toBe("You're close to the edge. Take something off your plate.");
    r.sim.player.stress = 92;
    root = makeApp({ run: r }).root;
    expect(text(root, '[data-field=energy]')).toBe('at the edge');
    expect(text(root, '[data-field=burnout]')).not.toMatch(/You've ended/);
    level(r).burnoutWeeks = 1;
    expect(text(makeApp({ run: r }).root, '[data-field=burnout]')).toBe("You've ended 1 week at the edge. 4 in a row and you burn out.");
    level(r).burnoutWeeks = 3;
    r.sim.player.stress = 70;
    expect(text(makeApp({ run: r }).root, '[data-field=burnout]')).toBe("You've ended 3 weeks at the edge. 4 in a row and you burn out.");
  });
});

describe('the header close to the edge', () => {
  // @spec UI-WEEK-014
  it('warns while energy is running on fumes, before any week has ended at the edge', () => {
    const r = structuredClone(playing());
    const warningAt = (stress: number, weeks = 0) => {
      r.sim.player.stress = stress;
      level(r).burnoutWeeks = weeks;
      return makeApp({ run: r }).root.querySelector('[data-field=burnout]')?.textContent ?? null;
    };
    expect(warningAt(70)).toBeNull();
    expect(warningAt(85)).toBe("You're close to the edge. Take something off your plate.");
    expect(warningAt(92)).toBe("You're close to the edge. Take something off your plate.");
    expect(warningAt(92, 1)).toBe("You've ended 1 week at the edge. 4 in a row and you burn out.");
  });
});

describe('the header while the recap shows', () => {
  // @spec UI-WEEK-017
  it('shows in the header where the player stands toward their own promotion', () => {
    const r = waitUntil(playing(), 'level');
    const promotion = (toward: Run['towardPromotion']) => makeApp({ run: { ...r, towardPromotion: toward } }).root.querySelector<HTMLElement>('header.status [data-field=promotion]')?.textContent ?? null;
    expect(promotion(null)).toBe('Promotion opens at your third review, then takes two reviews in a row rated exceeds or better.');
    expect(promotion({ kind: 'notOpenYet', reviews: 2 })).toBe('Promotion opens in 2 reviews, then takes two in a row rated exceeds or better.');
    expect(promotion({ kind: 'oneMore', reviewsLeft: 3 })).toBe("One more review rated exceeds or better and you'll be promoted.");
    expect(promotion({ kind: 'oneMore', reviewsLeft: 1 })).toBe("One more review rated exceeds or better and you'll be promoted. It's your last review at this level.");
    expect(promotion({ kind: 'twoInARow', reviewsLeft: 3 })).toBe('Promotion takes two reviews in a row rated exceeds or better, and three are left at this level.');
    expect(promotion({ kind: 'outOfTime' })).toBe("There aren't enough reviews left at this level for a promotion. Your reviews still count: ratings of partial or below put you on a plan and can end the run, and the end of the run tells who you kept and who you lost.");
    expect(promotion({ kind: 'ended' })).toBeNull();
  });

  // @spec UI-WEEK-047
  it('shows in the promotion panel what the review counts, so the whole rule reads in one place', () => {
    const r = waitUntil(playing(), 'level');
    const panel = makeApp({ run: r }).root.querySelector<HTMLElement>('header.status [data-panel=promotion]')!;
    const counts = panel.querySelector<HTMLElement>('[data-part=promotion-review-counts]')!;
    expect(text(counts, 'h3')).toBe('What your review counts');
    expect(counts.querySelector('[data-field=rubric]')!.textContent).toMatch(/^Your review scores these and your goals, \d+ in all/);
    expect(counts.querySelector('[data-field=tally]')).not.toBeNull();
  });

  // @spec UI-WEEK-038
  it('shows the reviews at this level under where the player stands, in words and marks', () => {
    const r = structuredClone(waitUntil(playing(), 'level'));
    const shown = (run: Run) => makeApp({ run: { ...run, towardPromotion: { kind: 'twoInARow', reviewsLeft: 3 } } }).root.querySelector('header.status [data-field=reviews-here]');
    expect(shown(r)).toBeNull();
    const review = (week: number, rating: 'exceeds' | 'meets') => ({ week, cause: { kind: 'rule' as const, ruleId: 'review.quarterly' }, rating });
    r.sim.player.ratingHistory.push(review(r.levelStartWeek + 13, 'exceeds'), review(r.levelStartWeek + 26, 'meets'));
    // and a rating from before this level does not count
    r.sim.player.ratingHistory.unshift(review(r.levelStartWeek - 1, 'meets'));
    const here = shown(r)!;
    expect(text(here, '[data-field=ratings-here]')).toBe('exceeds, meets');
    expect($$(here, '.rating-marks span').map((s) => s.dataset.rating)).toEqual(['exceeds', 'meets']);
  });

  // @spec UI-WEEK-040
  it('says in the goals panel, from the first week, what the review counts, where each measure stands and what exceeds takes', () => {
    const r = playing();
    const { root } = makeApp({ run: r });
    const counts = $(root, 'header.status details[data-panel=goals] [data-part=review-counts]');
    expect(text(counts, 'h3')).toBe('What your review counts');
    const measures = [...L.assess(r.level as LineState, r.sim).measures, { id: 'reputation', value: r.sim.player.reputation, target: REVIEW_TUNING.reputation.target, tolerance: REVIEW_TUNING.reputation.tolerance, better: 'higher' as const }];
    const others = measures.filter((m) => !m.id.startsWith('goal:'));
    const words = { above: 'better than its target', at: 'on target', below: 'worse than its target' } as const;
    expect($$(counts, 'li').map((li) => li.textContent)).toEqual(others.map((m) => `${lineManagerRenderer.measureName(undefined, m.id)}: ${words[verdictOf(m)]}.`));
    const n = measures.length;
    expect(text(counts, '[data-field=rubric]')).toBe(
      `Your review scores these and your goals, ${n} in all: each counts +1 when it is better than its target or the goal is met, 0 on target, and −1 when it is worse or the goal is not met yet. Exceeds takes ${Math.ceil(REVIEW_TUNING.thresholds.exceeds * n - 1e-9)} more better than worse; outstanding, ${Math.ceil(REVIEW_TUNING.thresholds.outstanding * n - 1e-9)}.`,
    );
    // and the count as things stand, goals included, so the player need not do the sum
    const better = measures.filter((m) => verdictOf(m) === 'above').length;
    const worse = measures.filter((m) => verdictOf(m) === 'below').length;
    const score = better - worse;
    const t = REVIEW_TUNING.thresholds;
    const share = score / n;
    const rating = share >= t.outstanding ? 'outstanding' : share >= t.exceeds ? 'exceeds' : share >= t.meets ? 'meets' : share >= t.partial ? 'partial' : 'below';
    expect(text(counts, '[data-field=tally]')).toBe(`As things stand: ${better} better, ${worse} worse, a score of ${score > 0 ? '+' : score < 0 ? '−' : ''}${Math.abs(score)}, which on the count alone is ${rating}.`);
  });

  // @spec UI-WEEK-041
  it('puts what the review counts in the recap after the level’s first turn, short in the turn before a review, and not otherwise', () => {
    const first = answerAndEnd(playing());
    const counts = (run: Run) => makeApp({ run }).root.querySelector('[data-part=recap-changes] [data-part=recap-review-counts]');
    expect(scene(makeApp({ run: first }).root)).toBe('recap');
    const shown = counts(first)!;
    expect(shown, 'after the first turn').not.toBeNull();
    expect(text(shown, 'h3')).toBe('What your review counts');
    expect(text(shown, '[data-field=rubric]')).toMatch(/^Your review scores these and your goals, \d+ in all/);
    // the same recap later in the level, with nothing open before the review
    const later = structuredClone(first);
    later.levelStartWeek = first.levelStartWeek - 5;
    (later.level as LineState).goalsAhead = undefined;
    expect(counts(later), 'a turn mid-period').toBeNull();
    // Goals still open a few turns before the review no longer bring it: the turn before the review does, goals met or not.
    (later.level as LineState).goalsAhead = { weeks: 3, goals: [{ text: 'Keep everyone on the team', progress: 'Nobody has quit' }] };
    expect(counts(later), 'three turns before the review').toBeNull();
    (later.level as LineState).goalsAhead = undefined;
    // The week whose recap is the last before the review: the header counts one week to it.
    const at = (week: number) => Object.assign(structuredClone(later), { sim: { ...structuredClone(later.sim), week } });
    const weeks = Array.from({ length: 13 }, (_, i) => later.sim.week + i);
    const before = at(weeks.find((w) => text(makeApp({ run: at(w) }).root, '[data-field=weeks-to-review]') === '1')!);
    const short = counts(before)!;
    expect(short, 'the turn before the review').not.toBeNull();
    // short there: what is worse than its target and the count, the rest left to the header's goals panel
    expect(text(short, 'h3')).toBe('What your review counts');
    expect(short.querySelector('[data-field=rubric]')).toBeNull();
    expect(text(short, '[data-field=tally]')).toMatch(/^As things stand: \d+ better, \d+ worse, a score of /);
    expect(text(short, '[data-field=where]')).toBe('Every measure and how the score is counted are under Your goals, in the header.');
    const listed = $$(short, 'li').map((li) => li.textContent ?? '');
    expect(listed.length ? listed.every((t) => t.endsWith('worse than its target.')) : text(short, '[data-field=none-worse]') === 'Nothing is worse than its target.').toBe(true);
    expect(shown.querySelectorAll('li').length).toBeGreaterThanOrEqual(listed.length);
  });

  // @spec UI-WEEK-001, UI-WEEK-011
  it('shows the week the recap is about, then the new week once it is closed', () => {
    const r = answerAndEnd(playing());
    const { root } = makeApp({ run: r });
    expect(scene(root)).toBe('recap');
    expect(text(root, '[data-field=week]')).toBe('1');
    expect(text(root, '[data-field=weeks-to-review]')).toBe('12');
    expect(text(root, '[data-scene] [data-part=heading]')).toBe('How week 1 went');
    expect(text(root, '[data-action=close-recap]')).toBe('Start week 2');
    click(root, '[data-action=close-recap]');
    expect(text(root, '[data-field=week]')).toBe('2');
    expect(text(root, '[data-field=weeks-to-review]')).toBe('12');
  });
});

describe('the End the week button beside the scene', () => {
  // @spec UI-WEEK-003
  it('shows beside a moment or reaction, and not beside Before Monday, the recap or the week-done scene', () => {
    const beside = (root: ParentNode) => root.querySelector('[data-action=end-week]') !== null;
    expect(beside(makeApp({ run: run() }).root)).toBe(false);
    const { root } = makeApp({ run: waitUntil(playing(), 'level') });
    expect(beside(root)).toBe(true);
    $(root, '[data-scene] [data-choice]').click();
    expect(scene(root)).toBe('reaction');
    expect(beside(root)).toBe(true);
    let done = playing();
    while (current(done)) done = step(done, { kind: 'wait' });
    expect(beside(makeApp({ run: done }).root)).toBe(false);
    expect(beside(makeApp({ run: answerAndEnd(playing()) }).root)).toBe(false);
  });
});

describe('the scene', () => {
  // @spec UI-WEEK-005, UI-LINE-006
  it('opens week 0 Before Monday, with the habits and a pointer to How to play, until the week starts', () => {
    const r = run();
    const { root, app } = makeApp({ run: r });
    expect(scene(root)).toBe('before-monday');
    expect($$(root, '[data-scene] [data-habit]').map((h) => h.dataset.habit)).toEqual(['nightPages', 'oneOnOnes', 'approvals', 'ceremonies', 'growth', 'stretchWork', 'breather']);
    expect(root.querySelector('[data-scene] [data-panel=help]')).toBeNull();
    expect(text(root, '[data-scene] [data-part=help-pointer]')).toBe('How to play is behind the question mark at the top, whenever you want it.');
    select(root, '[data-scene] [data-habit=oneOnOnes]', 'weekly');
    let state = app.state();
    expect(state.screen === 'run' && level(state.run).habits.oneOnOnes).toBe('weekly');
    expect(scene(root)).toBe('before-monday');
    click(root, '[data-action=start-week]');
    expect(scene(root)).toBe('moment');
    state = app.state();
    expect(state.screen === 'run' && state.run.commands).toEqual([{ kind: 'plan', command: { kind: 'habit', habit: 'oneOnOnes', value: 'weekly' } }]);
  });

  // @spec UI-WEEK-002
  it('shows the current moment with its day and time, choices that answer it, and Let it wait', () => {
    const r = waitUntil(playing(), 'situation');
    const { root, app } = makeApp({ run: r });
    const m = current(r)!;
    const p = r.presented.find((x) => x.id === m.id)!;
    expect($(root, '[data-scene]').dataset.moment).toBe(m.id);
    expect(text(root, '[data-scene] [data-field=when]')).toBe(`${DAY_NAMES[m.day]} ${m.time}`);
    expect(text(root, '[data-scene] [data-part=text]')).toBe(p.text);
    expect($$(root, '[data-scene] [data-choice]').map((b) => b.dataset.choice)).toEqual(p.choices.map((c) => c.id));
    // @spec UI-WEEK-049: who fills each role, for tooling, shown to no one
    expect($(root, '[data-scene]').dataset.bound).toBe(Object.entries(p.bindings).map(([role, id]) => `${role}:${id}`).join(' '));
    expect(text(root, '[data-scene]')).not.toContain(Object.values(p.bindings)[0]!);
    click(root, '[data-scene] [data-action=wait]');
    const state = app.state();
    expect(state.screen === 'run' && state.run.commands.at(-1)).toEqual({ kind: 'wait' });
  });

  // @spec UI-WEEK-006
  it('shows the reaction after a choice until Continue', () => {
    const r = waitUntil(playing(), 'level');
    const { root, app } = makeApp({ run: r });
    const m = current(r)!;
    $(root, '[data-scene] [data-choice]').click();
    const state = app.state();
    const answered = state.screen === 'run' ? state.run.week.find((x) => x.id === m.id)! : undefined;
    expect(scene(root)).toBe('reaction');
    expect(text(root, '[data-scene] [data-part=reaction]')).toBe(answered!.text);
    click(root, '[data-scene] [data-action=continue]');
    expect(scene(root)).not.toBe('reaction');
  });

  // @spec UI-WEEK-043
  it('says in the recap after a review that the goals changed, and what they are now', () => {
    let r = endWeeks(run(5), 20);
    expect(r.phase).toBe('review');
    r = step(r, { kind: 'acknowledge' });
    const goals = (lineManagerLevel.view(level(r), r.sim) as View).goals;
    const root = makeApp({ run: r }).root;
    expect(text(root, '[data-part=recap-new-goals] h3')).toBe('Your goals have changed');
    expect($$(root, '[data-part=recap-new-goals] li').map((li) => li.textContent)).toEqual(goals.map((g) => `${g.text}: ${g.progress}.`));
    // a turn with no review before it says nothing of goals
    expect(makeApp({ run: endWeeks(r, 1) }).root.querySelector('[data-part=recap-new-goals]')).toBeNull();
  });

  // @spec UI-WEEK-042, UI-WEEK-053
  it('says what an answered situation goes back to, in the reaction and under What came back in the recap', () => {
    const content = [sit({ id: 'first', title: 'First' }), sit({ id: 'later', title: 'Later', roles: [{ name: 'engineer', kind: 'person', where: { presented: 'first', choice: 'talk', atLeast: 1 } }] })];
    const go = (r: Run, command: Command) => { const x = apply(r, command, content, DEPS); if (!x.ok) throw new Error(x.error); return x.run; };
    let r = newRun(3, content, DEPS);
    const isLater = (x: Run) => current(x)?.source === 'situation' && x.presented.find((p) => p.id === current(x)!.id)?.situationId === 'later';
    for (let w = 0; w < 40 && !isLater(r); w++) {
      while (current(r) && !isLater(r)) r = current(r)!.source === 'situation' ? go(r, { kind: 'answer', momentId: current(r)!.id, choiceId: 'talk' }) : go(r, { kind: 'wait' });
      if (!isLater(r)) r = go(r, { kind: 'endWeek' });
    }
    expect(isLater(r), 'the later situation came up').toBe(true);
    const { root, app } = makeApp({ run: r, content });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'before-monday') click(root, '[data-action=start-week]');
    expect($(root, '[data-scene]').dataset.moment).toBe(current(r)!.id);
    // @spec UI-WEEK-053: said before it is answered too, under the scene's text
    const before = r.presented.find((p) => p.id === current(r)!.id)!.cameFrom!;
    expect(text(root, '[data-scene] [data-part=came-from]')).toBe(`This goes back to ${cameFromWords(before, r.sim.week, 'week')}.`);
    click(root, '[data-scene] [data-choice]');
    const state = app.state();
    const answered = state.screen === 'run' ? state.run.week.find((x) => x.cameFrom)! : undefined;
    expect(answered?.cameFrom?.title).toBe('First');
    expect(text(root, '[data-scene] [data-part=came-from]')).toBe(`This goes back to ${cameFromWords(answered!.cameFrom!, state.screen === 'run' ? state.run.sim.week : 0, 'week')}.`);
    const ended = go(state.screen === 'run' ? state.run : r, { kind: 'endWeek' });
    const recap = makeApp({ run: ended, content }).root;
    expect(text(recap, '[data-part=recap-came-back] h3')).toBe('What came back');
    expect(text(recap, '[data-part=recap-came-back] li')).toMatch(/^Later: back to First, (earlier this week|last week|\d+ weeks ago), where you chose “Talk to .+”\.$/);
    expect(recap.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(cameFromWords({ title: 'Training budget', week: 4, choice: 'Let them choose' }, 30, 'month')).toBe('Training budget, 7 months ago, where you chose “Let them choose”');
    expect(cameFromWords({ title: 'A', week: 4, choice: 'B' }, 5, 'week')).toBe('A, last week, where you chose “B”');
    expect(cameFromWords({ title: 'A', week: 12, choice: 'B' }, 13, 'quarter')).toBe('A, earlier this quarter, where you chose “B”');
  });

  // @spec UI-WEEK-006
  it('names later moments the answer left expired', () => {
    const closed = new Set<string>();
    const closing: AnyLevel = { ...L, moments: (l: LineState, s) => L.moments(l, s).map((m) => (closed.has(m.id) ? { ...m, open: false } : m)) };
    const deps = { ...DEPS, levels: [closing] };
    const r = waitUntil(playing(), 'level', deps);
    const target = r.week.find((x) => x.source === 'level' && x.status === 'open' && x.id !== current(r)!.id)!;
    closed.add(target.id);
    const { root } = makeApp({ run: r, deps });
    $(root, '[data-scene] [data-choice]').click();
    expect($$(root, '[data-scene] [data-part=passed] li').map((li) => li.dataset.moment)).toEqual([target.id]);
    expect(text(root, '[data-scene] [data-part=passed]')).toContain(DAY_NAMES[target.day]!);
  });

  // @spec UI-WEEK-007
  it('shows the week as done once nothing is left, with End the week', () => {
    let r = playing();
    while (current(r)) r = step(r, { kind: 'wait' });
    const { root, app } = makeApp({ run: r });
    expect(scene(root)).toBe('done');
    expect(text(root, '[data-scene] .where')).toBe('The weekend');
    click(root, '[data-scene] [data-action=finish-week]');
    const state = app.state();
    expect(state.screen === 'run' && state.run.sim.week).toBe(1);
  });

  // @spec UI-WEEK-008
  it('shows a chip for each band that moved, marked good or bad for the player', () => {
    const r = structuredClone(atWorkMoment());
    const m = level(r).moments.find((x) => x.id === current(r)!.id)!;
    const give = m.choices.find((c) => c.id.startsWith('give:'))!;
    const who = give.id.slice('give:'.length);
    r.sim.people[who]!.stress = 39; // the next point of stress crosses into the next band
    const { root } = makeApp({ run: r });
    click(root, `[data-scene] [data-choice="${give.id}"]`);
    const chips = $$(root, '[data-scene] [data-chip]');
    const chip = chips.find((c) => c.dataset.chip === `person:${who}:stress`)!;
    expect(chip.textContent).toContain(r.sim.people[who]!.name);
    expect(chip.dataset.tone).toBe('bad');
    // a band chip already shows the choice landed on them, so no note chip
    expect(chips.some((c) => c.dataset.chip === `person:${who}:note`)).toBe(false);
  });

  // @spec UI-WEEK-010
  it('shows a person’s new memory note as a chip, marked neither good nor bad, when no band moved', () => {
    const r = structuredClone(atWorkMoment());
    const m = level(r).moments.find((x) => x.id === current(r)!.id)!;
    const give = m.choices.find((c) => c.id.startsWith('give:'))!;
    const who = give.id.slice('give:'.length);
    r.sim.people[who]!.stress = 50; // stays in its band
    const { root, app } = makeApp({ run: r });
    click(root, `[data-scene] [data-choice="${give.id}"]`);
    const state = app.state();
    const note = state.screen === 'run' ? state.run.sim.people[who]!.history.at(-1)!.note! : '';
    expect(note).not.toBe('');
    const chips = $$(root, '[data-scene] [data-chip]');
    expect(chips.some((c) => c.dataset.chip === `person:${who}:stress`)).toBe(false);
    const chip = chips.find((c) => c.dataset.chip === `person:${who}:note`)!;
    expect(chip.textContent).toBe(`${r.sim.people[who]!.name}: ${note}`);
    expect(chip.dataset.tone).toBe('neutral');
    // the same note again: the chip shows the note itself, not the card's count
    const again = structuredClone(r);
    again.sim.people[who]!.history.push({ week: 0, cause: { kind: 'rule', ruleId: 'x' }, note });
    const second = makeApp({ run: again }).root;
    click(second, `[data-scene] [data-choice="${give.id}"]`);
    expect(text(second, `[data-scene] [data-chip="person:${who}:note"]`)).toBe(`${r.sim.people[who]!.name}: ${note}`);
  });

  // @spec UI-WEEK-018
  it('shows the player’s energy spent, marked bad, when doing it yourself moves no band', () => {
    const r = structuredClone(atWorkMoment());
    r.sim.player.stress = 0; // a piece of work stays inside the freshest band
    const { root } = makeApp({ run: r });
    click(root, '[data-scene] [data-choice="self"]');
    const chips = $$(root, '[data-scene] [data-chip]');
    const chip = chips.find((c) => c.dataset.chip === 'player:energy-spent')!;
    expect(chip.textContent).toBe('You: energy spent');
    expect(chip.dataset.tone).toBe('bad');
    expect(chips.some((c) => c.dataset.chip === 'player:energy')).toBe(false);
    // When the band moves, the band chip says it, and once.
    const edge = structuredClone(atWorkMoment());
    edge.sim.player.stress = 19;
    const second = makeApp({ run: edge }).root;
    click(second, '[data-scene] [data-choice="self"]');
    const moved = $$(second, '[data-scene] [data-chip]');
    expect(moved.some((c) => c.dataset.chip === 'player:energy')).toBe(true);
    expect(moved.some((c) => c.dataset.chip === 'player:energy-spent')).toBe(false);
  });

  // @spec UI-WEEK-019
  it('shows the cost to an engineer a choice adds to, marked bad, when it moves no band', () => {
    const r = structuredClone(atWorkMoment());
    for (const p of Object.values(r.sim.people)) p.stress = 41; // a little more stays inside the band
    const { root } = makeApp({ run: r });
    const give = $$(root, '[data-scene] [data-choice]').find((b) => b.dataset.choice?.startsWith('give:'))!;
    const who = give.dataset.choice!.slice('give:'.length);
    give.click();
    const chip = $(root, `[data-scene] [data-chip="person:${who}:heavier"]`);
    expect(chip.textContent).toBe(`${r.sim.people[who]!.name}: a heavier week`);
    expect(chip.dataset.tone).toBe('bad');
    // When the band moves, the band chip says it, and once.
    const edge = structuredClone(atWorkMoment());
    for (const p of Object.values(edge.sim.people)) p.stress = 59;
    const second = makeApp({ run: edge }).root;
    $$(second, '[data-scene] [data-choice]').find((b) => b.dataset.choice === `give:${who}`)!.click();
    expect(second.querySelector(`[data-chip="person:${who}:stress"]`)).not.toBeNull();
    expect(second.querySelector(`[data-chip="person:${who}:heavier"]`)).toBeNull();
  });

  // @spec UI-WEEK-050, UI-WEEK-051, UI-WEEK-052
  it('shows a person a choice eased, motivated or won over, or the reverse, without moving their bands', () => {
    const effects = (sign: number) => (['stress', 'motivation', 'trust'] as const).map((field) => ({ type: 'value' as const, target: 'engineer', field, amount: (field === 'stress' ? -sign : sign) * 3 }));
    const kindness = sit({
      id: 'kindness',
      priority: 'urgent',
      choices: [
        { id: 'kind', label: 'Back {engineer}', outcomes: [{ id: 'backed', effects: effects(1), aftermath: 'You back them.', debrief: 'Backing helps.' }] },
        { id: 'harsh', label: 'Overrule {engineer}', outcomes: [{ id: 'overruled', effects: effects(-1), aftermath: 'You overrule them.', debrief: 'Overruling costs.' }] },
      ],
    });
    const content = [kindness];
    const at = (value: number, choice: string) => {
      const r = structuredClone(waitUntil(newRun(1, content, DEPS), 'situation', DEPS, content));
      for (const p of Object.values(r.sim.people)) Object.assign(p, { stress: value, motivation: value, trust: value });
      const { root, app } = makeApp({ run: r, content });
      click(root, `[data-scene] [data-choice="${choice}"]`);
      const state = app.state();
      const after = state.screen === 'run' ? state.run.sim.people : {};
      const who = Object.keys(after).find((id) => after[id]!.trust !== value)!;
      return { root, who, name: r.sim.people[who]!.name };
    };
    const chip = (root: ParentNode, key: string) => root.querySelector<HTMLElement>(`[data-scene] [data-chip="${key}"]`);
    const kind = at(50, 'kind');
    expect(chip(kind.root, `person:${kind.who}:lighter`)?.textContent).toBe(`${kind.name}: a lighter week`);
    expect(chip(kind.root, `person:${kind.who}:lighter`)?.dataset.tone).toBe('good');
    expect(chip(kind.root, `person:${kind.who}:motivation-moved`)?.textContent).toBe(`${kind.name}: a little more motivated`);
    expect(chip(kind.root, `person:${kind.who}:motivation-moved`)?.dataset.tone).toBe('good');
    expect(chip(kind.root, `person:${kind.who}:trust`)?.textContent).toBe(`${kind.name}: trusts you more`);
    expect(chip(kind.root, `person:${kind.who}:trust`)?.dataset.tone).toBe('good');
    const harsh = at(50, 'harsh');
    expect(chip(harsh.root, `person:${harsh.who}:heavier`)?.textContent).toBe(`${harsh.name}: a heavier week`);
    expect(chip(harsh.root, `person:${harsh.who}:motivation-moved`)?.textContent).toBe(`${harsh.name}: a little less motivated`);
    expect(chip(harsh.root, `person:${harsh.who}:motivation-moved`)?.dataset.tone).toBe('bad');
    expect(chip(harsh.root, `person:${harsh.who}:trust`)?.textContent).toBe(`${harsh.name}: trusts you less`);
    expect(chip(harsh.root, `person:${harsh.who}:trust`)?.dataset.tone).toBe('bad');
    // a band that moves says so in its own chip, and only there
    const edge = at(41, 'kind');
    expect(chip(edge.root, `person:${edge.who}:stress`)).not.toBeNull();
    expect(chip(edge.root, `person:${edge.who}:lighter`)).toBeNull();
    const top = at(59, 'kind');
    expect(chip(top.root, `person:${top.who}:motivation`)).not.toBeNull();
    expect(chip(top.root, `person:${top.who}:motivation-moved`)).toBeNull();
  });

  // @spec UI-WEEK-044
  it('shows standing spent or gained, with the band it is still in, when a choice moves no reputation band', () => {
    const costly = sit({
      id: 'costly',
      priority: 'urgent',
      choices: [
        { id: 'argue', label: 'Argue for {engineer}', outcomes: [{ id: 'argued', effects: [{ type: 'value', target: 'player', field: 'reputation', amount: -4 }], aftermath: 'You argue.', debrief: 'Arguing costs.' }] },
        { id: 'credit', label: 'Credit {engineer}', outcomes: [{ id: 'credited', effects: [{ type: 'value', target: 'player', field: 'reputation', amount: 3 }], aftermath: 'You credit them.', debrief: 'Credit helps.' }] },
      ],
    });
    const content = [costly];
    const at = (reputation: number) => {
      const r = structuredClone(waitUntil(newRun(1, content, DEPS), 'situation', DEPS, content));
      r.sim.player.reputation = reputation;
      return makeApp({ run: r, content }).root;
    };
    const down = at(70);
    click(down, '[data-scene] [data-choice="argue"]');
    const chip = $(down, '[data-scene] [data-chip="player:reputation-moved"]');
    expect(chip.textContent).toBe(`Your reputation: a little down, still ${bandWord('reputation', 66)}`);
    expect(chip.dataset.tone).toBe('bad');
    const up = at(70);
    click(up, '[data-scene] [data-choice="credit"]');
    expect(text(up, '[data-scene] [data-chip="player:reputation-moved"]')).toBe(`Your reputation: a little up, still ${bandWord('reputation', 73)}`);
    expect($(up, '[data-scene] [data-chip="player:reputation-moved"]').dataset.tone).toBe('good');
    // a band that moves says so in its own chip, and only there
    const edge = at(61);
    click(edge, '[data-scene] [data-choice="argue"]');
    expect(edge.querySelector('[data-scene] [data-chip="player:reputation"]')).not.toBeNull();
    expect(edge.querySelector('[data-scene] [data-chip="player:reputation-moved"]')).toBeNull();
  });

  // @spec UI-WEEK-045
  it('shows a project a choice changed, without moving its bands, as a little riskier, less tech debt or ground lost', () => {
    const tending = sit({
      id: 'tending',
      priority: 'urgent',
      roles: [{ name: 'engineer', kind: 'person' }, { name: 'project', kind: 'project', where: { value: 'project.status', is: 'active' } }],
      choices: [
        {
          id: 'polish',
          label: 'Polish {project}',
          outcomes: [{ id: 'polished', effects: [{ type: 'value', target: 'project', field: 'techDebt', amount: -4 }, { type: 'value', target: 'project', field: 'risk', amount: 3 }, { type: 'value', target: 'project', field: 'progress', amount: -2 }], aftermath: 'You polish.', debrief: 'Polish costs.' }],
        },
        {
          id: 'push',
          label: 'Push {project}',
          outcomes: [{ id: 'pushed', effects: [{ type: 'value', target: 'project', field: 'techDebt', amount: 4 }, { type: 'value', target: 'project', field: 'risk', amount: -3 }, { type: 'value', target: 'project', field: 'progress', amount: 2 }], aftermath: 'You push.', debrief: 'Pushing helps.' }],
        },
      ],
    });
    const content = [tending];
    const at = (value: number) => {
      const r = structuredClone(waitUntil(newRun(1, content, DEPS), 'situation', DEPS, content));
      for (const p of Object.values(r.sim.projects)) Object.assign(p, { techDebt: value, risk: value, progress: 30 });
      const root = makeApp({ run: r, content }).root;
      const id = r.engine.open[0]!.bindings.project!;
      return { root, id, name: r.sim.projects[id]!.name };
    };
    const chip = (root: HTMLElement, key: string) => root.querySelector<HTMLElement>(`[data-scene] [data-chip="${key}"]`);
    const one = at(50);
    click(one.root, '[data-scene] [data-choice="polish"]');
    expect(chip(one.root, `project:${one.id}:techDebt-moved`)?.textContent).toBe(`${one.name}: a little less tech debt`);
    expect(chip(one.root, `project:${one.id}:techDebt-moved`)?.dataset.tone).toBe('good');
    expect(chip(one.root, `project:${one.id}:risk-moved`)?.textContent).toBe(`${one.name}: a little riskier`);
    expect(chip(one.root, `project:${one.id}:risk-moved`)?.dataset.tone).toBe('bad');
    expect(chip(one.root, `project:${one.id}:progress`)?.textContent).toBe(`${one.name}: lost a little ground`);
    expect(chip(one.root, `project:${one.id}:progress`)?.dataset.tone).toBe('bad');
    const two = at(50);
    click(two.root, '[data-scene] [data-choice="push"]');
    expect(chip(two.root, `project:${two.id}:techDebt-moved`)?.textContent).toBe(`${two.name}: a little more tech debt`);
    expect(chip(two.root, `project:${two.id}:risk-moved`)?.textContent).toBe(`${two.name}: a little less risky`);
    expect(chip(two.root, `project:${two.id}:progress`)?.textContent).toBe(`${two.name}: gained a little ground`);
    expect(chip(two.root, `project:${two.id}:progress`)?.dataset.tone).toBe('good');
    // a band that moves says so in its own chip, and only there
    const edge = at(41);
    click(edge.root, '[data-scene] [data-choice="polish"]');
    expect(chip(edge.root, `project:${edge.id}:techDebt`)).not.toBeNull();
    expect(chip(edge.root, `project:${edge.id}:techDebt-moved`)).toBeNull();
  });

  // @spec UI-WEEK-018
  it('shows the player’s energy spent for a situation’s choice too', () => {
    const tiring = sit({
      id: 'tiring',
      priority: 'urgent',
      choices: [{ id: 'stay-late', label: 'Stay late with {engineer}', outcomes: [{ id: 'late', effects: [{ type: 'value', target: 'player', field: 'stress', amount: 2 }], aftermath: 'You stay late.', debrief: 'Late nights add up.' }] }],
    });
    const content = [tiring];
    const r = structuredClone(waitUntil(newRun(1, content, DEPS), 'situation', DEPS, content));
    r.sim.player.stress = 0;
    const { root } = makeApp({ run: r, content });
    click(root, '[data-scene] [data-choice="stay-late"]');
    expect(text(root, '[data-scene] [data-chip="player:energy-spent"]')).toBe('You: energy spent');
  });

  // @spec UI-WEEK-018
  it('shows the player’s energy spent for any level’s choice, read from the player’s own stress', () => {
    // A level whose every choice costs the player a little energy, whatever its view counts.
    const draining: AnyLevel = {
      ...L,
      choose(l, s, momentId, choiceId) {
        const result = L.choose(l, s, momentId, choiceId);
        if (!result.ok) return result;
        const sim = structuredClone(result.sim);
        sim.player.stress += 1;
        return { ...result, sim };
      },
    };
    const deps = { ...DEPS, levels: [draining] };
    const r = structuredClone(waitUntil(playing(), 'level', deps));
    r.sim.player.stress = 0;
    const { root } = makeApp({ run: r, deps });
    const choice = $$(root, '[data-scene] [data-choice]').find((b) => b.dataset.choice === 'pushBack' || b.dataset.choice === 'wait') ?? $(root, '[data-scene] [data-choice]');
    choice.click();
    expect(root.querySelector('[data-scene] [data-chip="player:energy-spent"]')).not.toBeNull();
  });

  // @spec UI-WEEK-008
  it('shows chips for people who leave or join the team', () => {
    const shuffle: AnyLevel = {
      ...L,
      choose(l, s, momentId, choiceId) {
        const result = L.choose(l, s, momentId, choiceId);
        if (!result.ok) return result;
        const sim = structuredClone(result.sim);
        const [first] = Object.keys(sim.people).sort();
        sim.people[first!]!.status = 'departed';
        sim.people.newcomer = { ...structuredClone(sim.people[first!]!), id: 'newcomer', name: 'Newcomer', status: 'active' };
        return { ...result, sim };
      },
    };
    const deps = { ...DEPS, levels: [shuffle] };
    const r = waitUntil(playing(), 'level', deps);
    const first = Object.keys(r.sim.people).sort()[0]!;
    const { root } = makeApp({ run: r, deps });
    $(root, '[data-scene] [data-choice]').click();
    expect($(root, `[data-chip="person:${first}:left"]`).dataset.tone).toBe('bad');
    expect(text(root, `[data-chip="person:${first}:left"]`)).toContain(r.sim.people[first]!.name);
    expect(text(root, '[data-chip="person:newcomer:joined"]')).toContain('Newcomer');
  });

  // @spec UI-WEEK-004, UI-WEEK-009, UI-PROMISE-001, UI-PROMISE-002, UI-PROMISE-004
  it('opens a new week on last week’s recap, read from the run, until a moment is played', () => {
    expect(scene(makeApp({ run: playing() }).root)).toBe('moment');
    let r = answerAndEnd(playing());
    const { root } = makeApp({ run: r });
    expect(scene(root)).toBe('recap');
    expect(text(root, '[data-scene] .where')).toBe('The weekend');
    // Start week beside the heading, then what changed, then the whole week folded away (UI-WEEK-037).
    const whole = $(root, '[data-part=recap-whole-week]') as HTMLDetailsElement;
    expect(whole.tagName).toBe('DETAILS');
    expect(whole.open).toBe(false);
    expect(text(whole, 'summary')).toBe('The whole week');
    const order = $$(root, '[data-part=recap-changes], [data-part=recap-whole-week], [data-action=close-recap]').map((el) => el.dataset.part ?? el.dataset.action);
    expect(order).toEqual(['close-recap', 'recap-changes', 'recap-whole-week']);
    expect($$(whole, '[data-part=recap-moments] li').map((li) => li.dataset.moment)).toEqual(r.lastWeek!.moments.map((m) => m.id));
    const answered = r.lastWeek!.moments.find((m) => m.status === 'answered')!;
    expect(text(whole, `[data-part=recap-moments] [data-moment="${answered.id}"]`)).toContain(answered.text!);
    expect(text(root, '[data-action=close-recap]')).toBe('Start week 2');
    click(root, '[data-action=close-recap]');
    expect(scene(root)).toBe('moment');
    // what the player promised and hasn't kept, and a promise kept this turn, which makes the week not quiet
    const promised = structuredClone(r);
    const [a, b] = Object.values(promised.sim.people).filter((p) => p.status === 'active' && p.role === 'engineer');
    a!.history.push({ week: promised.sim.week - 3, cause: { kind: 'rule', ruleId: 't' }, note: 'Was promised a clean-up after the deadline' });
    b!.history.push({ week: promised.sim.week - 5, cause: { kind: 'rule', ruleId: 't' }, note: 'Was promised a clean-up after the deadline' }, { week: promised.sim.week - 1, cause: { kind: 'rule', ruleId: 't' }, note: 'Led a clean-up of the code' });
    const shown = makeApp({ run: promised }).root;
    expect(text(shown, '[data-part=recap-promises] h3')).toBe('Your promises');
    expect(text(shown, '[data-promise=open]')).toBe(`${a!.name}: a clean-up after the deadline, promised 3 weeks ago.`);
    expect(text(shown, '[data-promise=kept]')).toBe(`Kept: a clean-up after the deadline, to ${b!.name}.`);
    expect(shown.querySelector('[data-part=recap-quiet]')).toBeNull();
    // a stay promise says what keeps it at the level: at the senior manager, autonomy holds under hands-off oversight
    expect(seniorManagerRenderer.promiseKeeps!('stay:autonomy')).toBe('you leave them hands-off in oversight');
    for (const r of [seniorManagerRenderer, directorRenderer, vpRenderer]) for (const want of ['growth', 'autonomy', 'recognition', 'stability']) expect(r.promiseKeeps!(`stay:${want}`)).toBeTruthy();
    // a reload after a moment of the new week has been played does not bring the recap back
    r = step(r, { kind: 'wait' });
    expect(scene(makeApp({ run: r }).root)).toBe('moment');
  });

  // @spec UI-WEEK-015
  it('keeps the whole week open in later recaps once the player opens it, until the page reloads', () => {
    const r = answerAndEnd(playing());
    const { root } = makeApp({ run: r });
    const whole = () => $(root, '[data-part=recap-whole-week]') as HTMLDetailsElement;
    whole().open = true;
    whole().dispatchEvent(new Event('toggle'));
    click(root, '[data-action=close-recap]');
    click(root, '[data-action=end-week]');
    if (root.querySelector('[data-action=finish-week]')) click(root, '[data-action=finish-week]');
    expect(scene(root)).toBe('recap');
    expect(whole().open).toBe(true);
    // closing it holds too
    whole().open = false;
    whole().dispatchEvent(new Event('toggle'));
    click(root, '[data-action=close-recap]');
    click(root, '[data-action=end-week]');
    if (root.querySelector('[data-action=finish-week]')) click(root, '[data-action=finish-week]');
    expect(whole().open).toBe(false);
    // a page load starts closed again: the choice is page state, not part of the run
    const reopened = makeApp({ run: answerAndEnd(playing()) }).root;
    expect(($(reopened, '[data-part=recap-whole-week]') as HTMLDetailsElement).open).toBe(false);
  });

  // @spec UI-WEEK-009
  it('keeps what the player has read only on the page, never in the run', () => {
    const r = waitUntil(playing(), 'level');
    const { root, app } = makeApp({ run: r });
    $(root, '[data-scene] [data-choice]').click();
    expect(scene(root)).toBe('reaction');
    const state = app.state();
    const after = state.screen === 'run' ? state.run : r;
    expect(JSON.stringify(after)).not.toMatch(/reaction|recapClosed|started/i);
    // a reload never shows the reaction again
    expect(scene(makeApp({ run: after }).root)).not.toBe('reaction');
  });
});

/** Answers the current moment, lets the rest wait, and ends the week. */
function answerAndEnd(r: Run): Run {
  const m = current(r)!;
  const choices = m.source === 'level' ? level(r).moments.find((x) => x.id === m.id)!.choices : r.presented.find((p) => p.id === m.id)!.choices;
  return step(step(r, { kind: 'answer', momentId: m.id, choiceId: choices[0]!.id }), { kind: 'endWeek' });
}

describe('line manager panels', () => {
  // @spec UI-QUIT-002
  it('shows the restless line on a restless person’s card, and on no other', () => {
    const r = structuredClone(playing());
    const first = $$(makeApp({ run: r }).root, '[data-panel=team] [data-person]')[0]!.dataset.person!;
    r.sim.people[first]!.restlessSince = r.sim.week;
    const cards = $$(makeApp({ run: r }).root, '[data-panel=team] [data-person]');
    expect(cards.map((c) => c.querySelector('[data-field=restless]')?.textContent ?? null)).toEqual(cards.map((c) => (c.dataset.person === first ? 'Restless: may leave within weeks unless they get what they want.' : null)));
  });

  // @spec UI-A11Y-001
  it('gives the week screen one level-one heading, for screen readers, naming the level and the turn', () => {
    const { root } = makeApp({ run: playing() });
    const headings = $$(root, 'h1');
    expect(headings.map((x) => x.textContent)).toEqual([`Line manager, week ${text(root, '[data-field=week]')}`]);
    expect(headings[0]!.classList.contains('visually-hidden')).toBe(true);
  });

  // @spec UI-LINE-001, UI-BAND-001
  it('shows each engineer as a card with band words, personality, want and memory', () => {
    const r = structuredClone(playing());
    const ids = Object.keys(r.sim.people).sort();
    r.sim.people[ids[0]!]!.history.push({ week: 0, cause: { kind: 'rule', ruleId: 'x' }, note: 'Fixed the build' });
    const { root } = makeApp({ run: r });
    expect($$(root, '[data-panel=team] [data-person]').map((row) => row.dataset.person)).toEqual(ids);
    const p = r.sim.people[ids[0]!]!;
    const card = $(root, `[data-person="${ids[0]}"]`);
    expect(text(card, '[data-field=name]')).toBe(p.name);
    expect(text(card, '[data-field=role]')).toBe(p.role);
    expect(text(card, '[data-field=personality]')).toBe(p.personality);
    expect(text(card, '[data-field=tenure]')).toBe('0 weeks here');
    const later = endWeeks(r, 1);
    expect(text($(makeApp({ run: later }).root, `[data-panel=team] [data-person="${ids[0]}"]`), '[data-field=tenure]')).toBe('1 week here');
    expect(text(card, '[data-field=performance]')).toBe(p.performance);
    expect(text(card, '[data-field=motivation]')).toBe(word('motivation', p.motivation));
    expect(text(card, '[data-field=stress]')).toBe(word('stress', p.stress));
    expect(text(card, '[data-field=skill]')).toBe(word('skill', p.skill));
    expect(text(card, '[data-field=want]')).toBe('unknown');
    expect(card.querySelector('[data-field=want-weeks]')).toBeNull();
    const known = structuredClone(r);
    known.sim.week = known.sim.people[ids[0]!]!.wantServedWeek + 12;
    (known.level as LineState).learnedWants = { [ids[0]!]: { want: p.want, week: 0 } };
    const waiting = $(makeApp({ run: known }).root, `[data-panel=team] [data-person="${ids[0]}"]`);
    expect(text(waiting, '[data-field=want-weeks]')).toBe(', 12 weeks without it');
    expect(text(waiting, '[data-field=want-lever]')).toBe(WANT_LEVERS[p.want]);
    expect(card.querySelector('[data-field=want-lever]')).toBeNull();
    expect($$(card, '[data-part=memory] li').map((li) => li.textContent)).toEqual(['Fixed the build']);
  });

  // @spec UI-LINE-002
  it('lists projects with progress, deadline, schedule and band words', () => {
    const r = playing();
    const { root } = makeApp({ run: r });
    for (const id of Object.keys(r.sim.projects)) {
      const p = r.sim.projects[id]!;
      const row = $(root, `[data-project="${id}"]`);
      expect(text(row, '[data-field=name]')).toBe(p.name);
      // @spec UI-WEEK-021
      expect(text(row, '[data-field=progress]')).toBe(`${Math.floor((100 * p.progress) / p.scope)}% done`);
      expect(text(row, '[data-field=deadline]')).toBe(String(p.deadlineWeek + 1));
      expect(text(row, '[data-field=schedule]')).toBe('on schedule');
      expect(text(row, '[data-field=risk]')).toBe(word('risk', p.risk));
      // named for what it is: the chance of a setback, not of missing the deadline
      expect(row.querySelector('[data-field=risk]')!.parentElement!.textContent).toMatch(/^Setback risk /);
      expect(text(row, '[data-field=tech-debt]')).toBe(word('risk', p.techDebt));
    }
    // behind and overdue in words
    const late = structuredClone(r);
    const [a, b] = Object.keys(late.sim.projects).sort() as [string, string];
    late.sim.week = 10;
    Object.assign(late.sim.projects[a]!, { progress: 0, deadlineWeek: 30 });
    Object.assign(late.sim.projects[b]!, { deadlineWeek: 5 });
    const lateRoot = makeApp({ run: late }).root;
    expect(text($(lateRoot, `[data-project="${a}"]`), '[data-field=schedule]')).toBe('behind');
    expect(text($(lateRoot, `[data-project="${b}"]`), '[data-field=schedule]')).toBe('overdue');
  });

  // @spec UI-LINE-005
  it('shows open vacancies with their interview counts', () => {
    const r = structuredClone(playing());
    level(r).vacancies = [{ id: 'v1', interviews: 2 }];
    const { root } = makeApp({ run: r });
    expect(text(root, '[data-panel=vacancies] [data-vacancy=v1] [data-field=interviews]')).toBe('2 interviews so far');
    level(r).vacancies = [{ id: 'v1', interviews: 1 }];
    expect(text(makeApp({ run: r }).root, '[data-panel=vacancies] [data-vacancy=v1] [data-field=interviews]')).toBe('1 interview so far');
  });

  // @spec UI-LINE-022
  it('offers routine approvals to you, in turn, or to an engineer, and says what each costs', () => {
    const r = run();
    const root = makeApp({ run: r }).root;
    const options = $$(root, '[data-scene] [data-habit=approvals] option').map((o) => [(o as HTMLOptionElement).value, o.textContent]);
    const people = (lineManagerLevel.view(level(r), r.sim) as View).people;
    expect(options).toEqual([['me', 'You'], ['rotation', 'Each engineer in turn, a week each'], ...people.map((p) => [p.id, p.name])]);
    const help = $$(root, '[data-scene] .help').map((p) => p.textContent ?? '').find((t) => t.startsWith('Who signs off releases'))!;
    expect(help).toMatch(/costs you a little energy; an engineer feels each one more/);
    expect(help).toMatch(/In turn, the load moves on every week/);
  });

  // @spec UI-LINE-012
  it('names the night pages settings by who is on call and whether they are on their own', () => {
    const NAMES = [
      ['rotation', 'Each engineer in turn, a week on their own'],
      ['backup', 'Each engineer in turn, with the strongest of the others as backup'],
      ['seniors', 'The most skilled engineer, on their own every week'],
      ['me', 'You, every night'],
    ];
    const before = makeApp({ run: run() }).root;
    const named = (root: HTMLElement, where: string) => $$(root, `${where} [data-habit=nightPages] option`).map((o) => [(o as HTMLOptionElement).value, o.textContent]);
    expect(named(before, '[data-scene]')).toEqual(NAMES);
    expect(named(makeApp({ run: playing() }).root, '[data-panel=habits]')).toEqual(NAMES);
    const help = $$(before, '[data-scene] .help').map((p) => p.textContent ?? '').find((t) => t.startsWith('Who answers when a service goes down overnight.'))!;
    expect(help).toMatch(/on call handles the pages they can on their own/);
    expect(help).toMatch(/a page beyond them comes to you/);
    expect(help).toMatch(/a backup takes on with them the pages beyond them that the backup can handle/);
    expect(help).toMatch(/sleep/);
  });

  // @spec UI-LINE-006, UI-LAYOUT-007
  it('changes habits from a panel in the header, closed by default, offering engineers by name', () => {
    const r = playing();
    const { root, app } = makeApp({ run: r });
    expect(($(root, 'header [data-panel=habits]') as HTMLDetailsElement).open).toBe(false);
    const habitsPanel = $(root, '[data-panel=habits]') as HTMLDetailsElement;
    (habitsPanel.querySelector(':scope > summary') as HTMLElement).click();
    const people = Object.keys(r.sim.people).sort();
    const options = $$(root, '[data-panel=habits] [data-habit=growth] option').map((o) => [(o as HTMLOptionElement).value, o.textContent]);
    expect(options).toEqual([['nobody', 'Nobody'], ...people.map((id) => [id, r.sim.people[id]!.name])]);
    select(root, '[data-panel=habits] [data-habit=growth]', people[2]!);
    const state = app.state();
    expect(state.screen === 'run' && state.run.commands.at(-1)).toEqual({ kind: 'plan', command: { kind: 'habit', habit: 'growth', value: people[2] } });
    expect(($(root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(true);
    // A new page starts with it closed, in week 0 and after.
    expect(($(makeApp({ run: r }).root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(false);
    expect(($(makeApp({ run: endWeeks(r, 1) }).root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(false);
  });

  // @spec UI-LINE-007
  it('shows a work moment’s difficulty and the skill and stress of whoever a choice names', () => {
    const r = atWorkMoment();
    const m = level(r).moments.find((x) => x.id === current(r)!.id)!;
    const item = level(r).items.find((i) => i.id === m.ref)!;
    const { root } = makeApp({ run: r });
    expect(text(root, '[data-scene] [data-field=difficulty]')).toBe(word('skill', item.difficulty));
    const give = m.choices.find((c) => c.id.startsWith('give:'))!;
    const who = r.sim.people[give.id.slice('give:'.length)]!;
    const note = text($(root, `[data-scene] [data-choice="${give.id}"]`), '[data-part=who]');
    expect(note).toContain(word('skill', who.skill));
    expect(note).toContain(word('stress', who.stress));
  });

  // @spec UI-QUIT-001
  it('says in the recap who quit in the week, and what led to it', () => {
    // An engineer whose restless notice has run, content and trusting, so nothing but their own reasons explains it.
    const start = structuredClone(playing());
    const id = Object.keys(start.sim.people).sort().find((k) => start.sim.people[k]!.role !== 'manager' && start.sim.people[k]!.teamId !== null)!;
    Object.assign(start.sim.people[id]!, { restlessSince: start.sim.week - 4, trust: 70 });
    const r = answerAndEnd(start);
    const quit = Object.values(r.sim.people).find((p) => p.departure?.reason === 'quit' && p.departure.week === r.sim.week - 1);
    expect(quit?.id).toBe(id);
    const { root } = makeApp({ run: r });
    expect(text(root, '[data-part=recap-changes] [data-part=recap-left]')).toContain(`${quit!.name} quit, for reasons of their own.`);
  });

  // @spec UI-LINE-015
  it('says halfway to the review what would hold it back, with the review’s own lever, as something that changed', () => {
    const r = structuredClone(answerAndEnd(playing()));
    (r.level as LineState).halfway = ['stress'];
    const part = $(makeApp({ run: r }).root, '[data-part=recap-changes]').querySelector('[data-part=recap-halfway]')!;
    expect(part.textContent).toMatch(/^Halfway to your review.*Your manager says that as it stands the team’s stress would hold your review back: work you give them.*\.$/);
    expect($(makeApp({ run: answerAndEnd(playing()) }).root, '[data-part=recap-changes]').querySelector('[data-part=recap-halfway] li')).toBeNull();
  });

  // @spec UI-WEEK-039
  it('says what each habit did among what changed, in words, the same names said once', () => {
    const r = structuredClone(answerAndEnd(playing()));
    r.lastWeek!.habitsDid = [
      { habit: '1:1s', moved: [{ field: 'trust', up: true, names: ['Ada', 'Wen'] }, { field: 'motivation', up: true, names: ['Ada', 'Wen'] }, { field: 'stress', up: true, names: ['you'] }] },
      { habit: 'Ceremonies', moved: [{ field: 'motivation', up: true, names: ['A', 'B', 'C', 'D', 'E'] }, { field: 'risk', up: false, names: ['Atlas'] }] },
      { habit: 'Night pages', moved: [{ field: 'stress', up: true, names: ['Rosa'] }, { field: 'reputation', up: false, names: ['you'] }] },
    ];
    const part = $(makeApp({ run: r }).root, '[data-part=recap-changes] [data-part=recap-habits-did]');
    expect(text(part, 'h3')).toBe('What your habits did');
    expect($$(part, 'li').map((li) => li.textContent)).toEqual([
      '1:1s: Ada and Wen trust you more and are more motivated; it cost you energy.',
      'Ceremonies: A, B, C and 2 others are more motivated; Atlas is steadier.',
      'Night pages: Rosa is more stressed; your standing fell.',
    ]);
    r.lastWeek!.habitsDid = [];
    expect($(makeApp({ run: r }).root, '[data-part=recap-changes]').querySelector('[data-part=recap-habits-did]')).toBeNull();
  });

  // @spec UI-WEEK-048
  it('shows among what changed only the habits that did something new, and every habit’s line in the whole week', () => {
    const r = structuredClone(answerAndEnd(playing()));
    const did = (names: string[]) => [
      { habit: '1:1s', moved: [{ field: 'trust' as const, up: true, names }, { field: 'stress' as const, up: true, names: ['you'] }] },
      { habit: 'Ceremonies', moved: [{ field: 'motivation' as const, up: true, names: ['A', 'B'] }] },
    ];
    r.lastWeek!.habitsDid = did(['Ada']);
    r.lastWeek!.habitsDidBefore = did(['Wen', 'Rosa']);
    const root = makeApp({ run: r }).root;
    // every habit did as last week: nothing among what changed, not even the heading
    expect(root.querySelector('[data-part=recap-changes] [data-part=recap-habits-did]')).toBeNull();
    const folded = $(root, '[data-part=recap-whole-week] [data-part=recap-habits-did]');
    expect(text(folded, 'h3')).toBe('What your habits did');
    expect($$(folded, 'li').map((li) => li.textContent)).toEqual(['1:1s: Ada trusts you more; it cost you energy.', 'Ceremonies: A and B are more motivated.']);
    // something new, a way reversed, a habit stopped or started, or no turn before: the lines where they are read
    const changed = [
      [{ ...did(['Ada'])[0]!, moved: [...did(['Ada'])[0]!.moved, { field: 'skill' as const, up: true, names: ['Ada'] }] }, did([])[1]!],
      [{ habit: '1:1s', moved: [{ field: 'trust' as const, up: false, names: ['Ada'] }, { field: 'stress' as const, up: true, names: ['you'] }] }, did([])[1]!],
      [did(['Ada'])[0]!],
    ];
    // Each habit that did something new is shown in full, nothing names the ones that did as last week, and every line is in the whole week.
    const shownWith = (before: (typeof changed)[number] | undefined) => {
      const x = structuredClone(r);
      x.lastWeek!.habitsDidBefore = before;
      const app = makeApp({ run: x }).root;
      const folded = app.querySelector<HTMLElement>('[data-part=recap-whole-week] [data-part=recap-habits-did]');
      return { shown: $$($(app, '[data-part=recap-changes] [data-part=recap-habits-did]'), 'li').map((li) => li.textContent), folded: folded ? $$(folded, 'li').length : 0 };
    };
    expect(shownWith(changed[0])).toEqual({ shown: ['1:1s: Ada trusts you more; it cost you energy.'], folded: 2 });
    expect(shownWith(changed[1])).toEqual({ shown: ['1:1s: Ada trusts you more; it cost you energy.'], folded: 2 });
    expect(shownWith(changed[2])).toEqual({ shown: ['Ceremonies: A and B are more motivated.'], folded: 2 });
    expect(shownWith(undefined)).toEqual({ shown: ['1:1s: Ada trusts you more; it cost you energy.', 'Ceremonies: A and B are more motivated.'], folded: 0 });
  });

  // @spec UI-WEEK-046
  it('says what each answered moment moved among what changed, before the habits, in the habits’ words', () => {
    const r = structuredClone(answerAndEnd(playing()));
    r.lastWeek!.habitsDid = [{ habit: '1:1s', moved: [{ field: 'trust', up: true, names: ['Ada'] }] }];
    r.lastWeek!.moments = [
      { source: 'situation', id: 'm1', day: 1, time: 'morning', title: 'An expense that doesn’t fit', status: 'answered', text: 'x', moved: [{ field: 'trust', name: 'Rosa', by: 3 }, { field: 'motivation', name: 'Rosa', by: 2 }, { field: 'reputation', name: 'you', by: -3 }] },
      { source: 'situation', id: 'm2', day: 2, time: 'morning', title: 'Quiet one', status: 'answered', text: 'y' },
      { source: 'level', id: 'm3', day: 3, time: 'night', title: 'Night page', status: 'answered', text: 'z', moved: [{ field: 'stress', name: 'Wen', by: 4 }] },
      { source: 'level', id: 'm4', day: 4, time: 'morning', title: 'Rosa Tanaka asks for help', status: 'answered', text: 'w', moved: [{ field: 'trust', name: 'Rosa Tanaka', by: 3 }, { field: 'motivation', name: 'Rosa Tanaka', by: 2 }, { field: 'trust', name: 'Kofi Delgado', by: -2 }] },
    ];
    const changes = $(makeApp({ run: r }).root, '[data-part=recap-changes]');
    const part = $(changes, '[data-part=recap-choices-did]');
    expect(text(part, 'h3')).toBe('What your choices did');
    expect($$(part, 'li').map((li) => li.textContent)).toEqual([
      'An expense that doesn’t fit: Rosa trusts you more and is more motivated; your standing fell.',
      'Night page: Wen is more stressed.',
      'Rosa Tanaka asks for help: they trust you more and are more motivated; Kofi Delgado trusts you less.',
    ]);
    const parts = [...changes.querySelectorAll('[data-part]')].map((x) => (x as HTMLElement).dataset.part);
    expect(parts.indexOf('recap-choices-did')).toBeLessThan(parts.indexOf('recap-habits-did'));
    for (const m of r.lastWeek!.moments) delete m.moved;
    expect($(makeApp({ run: r }).root, '[data-part=recap-changes]').querySelector('[data-part=recap-choices-did]')).toBeNull();
  });

  // @spec UI-LINE-021
  it('lists the goals not yet met before the review as something that changed', () => {
    const r = structuredClone(answerAndEnd(playing()));
    (r.level as LineState).goalsAhead = { weeks: 3, goals: [{ text: 'Help Wen Albrecht grow', progress: 'Not yet' }] };
    const part = $(makeApp({ run: r }).root, '[data-part=recap-changes] [data-part=recap-goals-ahead]');
    expect(text(part, 'h3')).toBe('Before your review in 3 weeks');
    expect($$(part, 'li').map((li) => li.textContent)).toEqual(['Help Wen Albrecht grow: Not yet.']);
    (r.level as LineState).goalsAhead = { weeks: 1, goals: [{ text: 'Keep everyone on the team', progress: 'Ada Brennan quit' }] };
    expect(text($(makeApp({ run: r }).root, '[data-part=recap-goals-ahead]'), 'h3')).toBe('Before your review in 1 week');
    delete (r.level as LineState).goalsAhead;
    expect($(makeApp({ run: r }).root, '[data-part=recap-changes]').querySelector('[data-part=recap-goals-ahead] li')).toBeNull();
  });

  // @spec UI-LINE-006
  it('offers the breather to whoever is most stressed', () => {
    const { root } = makeApp({ run: playing() });
    expect([...root.querySelectorAll('[data-habit=breather] option')].map((o) => o.textContent)).toContain('Whoever is most stressed');
  });

  // @spec UI-LINE-008
  it('adds the level’s part to the recap: what changed at once, habits and goals in the whole week', () => {
    const r = answerAndEnd(playing());
    const recap = r.lastWeek!.recap as { habits: string[]; people: { personId: string }[]; expired: { itemId: string }[] };
    const { root } = makeApp({ run: r });
    const changes = $(root, '[data-part=recap-changes]');
    const whole = $(root, '[data-part=recap-whole-week]');
    for (const part of ['recap-people', 'recap-evaluations', 'recap-habit-changes', 'recap-slipped', 'recap-held', 'recap-assigned']) expect(changes.querySelector(`[data-part=${part}]`), part).not.toBeNull();
    for (const part of ['recap-habits', 'recap-goals']) expect(whole.querySelector(`[data-part=${part}]`), part).not.toBeNull();
    expect($$(changes, '[data-part=recap-people] li').map((li) => li.dataset.person)).toEqual(recap.people.map((p) => p.personId));
    expect($$(whole, '[data-part=recap-habits] li').map((li) => li.textContent)).toEqual(recap.habits);
    expect($$(changes, '[data-part=recap-slipped] li')).toHaveLength(recap.expired.length);
    expect($$(whole, '[data-part=recap-goals] li').map((li) => li.textContent)).toEqual((r.level as LineState).goalsTold!.map((g) => `${g.text}: ${g.progress}.`));
    expect($$(whole, '[data-part=recap-goals] li').length).toBeGreaterThan(0);
    // A week where nothing changed says so, in place of the empty parts.
    const quiet = structuredClone(r);
    Object.assign(quiet.lastWeek!.recap as object, { people: [], evaluations: [], habitChanges: [], expired: [], held: [], assigned: [] });
    // and nobody quit in it: a quit happens in the simulation's advance, so it is read from the people, not the recap
    for (const p of Object.values(quiet.sim.people)) if (p.departure) p.departure.week = -1;
    expect(text(makeApp({ run: quiet }).root, '[data-part=recap-changes] [data-part=recap-quiet]')).toBe('A quiet week.');
    if (recap.people.length) expect(root.querySelector('[data-part=recap-quiet]')).toBeNull();
    // a memory someone brought up, under Your people
    const recalled = structuredClone(r);
    (recalled.lastWeek!.recap as { recalled?: { personId: string; text: string } }).recalled = { personId: 'e1', text: '"People are still talking about that team event," says Wen.' };
    expect(text(makeApp({ run: recalled }).root, '[data-part=recap-people] [data-recalled]')).toBe('"People are still talking about that team event," says Wen.');
    // how the breather is going, at once rather than in the whole week, so a player can see whether it works
    const resting = structuredClone(r);
    (resting.lastWeek!.recap as { breather?: string }).breather = 'Wen Albrecht had a breather, 3 weeks running: no routine work or night pages, and time to recover. The projects moved a little slower for it. Their stress has eased from strained to busy.';
    const restingRoot = makeApp({ run: resting }).root;
    expect(text($(restingRoot, '[data-part=recap-changes]'), '[data-part=recap-breather] li')).toMatch(/^Wen Albrecht had a breather, 3 weeks running.*eased from strained to busy\.$/);
    expect(text($(restingRoot, '[data-part=recap-changes]'), '[data-part=recap-breather] h3')).toBe('Breather');
    expect($(restingRoot, '[data-part=recap-whole-week]').textContent).not.toContain('had a breather');
    // a project the player's manager assigned to an idle team
    const assigned = structuredClone(r);
    (assigned.lastWeek!.recap as { assigned: { projectId: string; name: string }[] }).assigned = [{ projectId: 'p9', name: 'Ledger sync' }];
    expect(text(makeApp({ run: assigned }).root, '[data-part=recap-assigned] li')).toBe('Your manager assigned Ledger sync to the team.');
    const held = structuredClone(r);
    (held.lastWeek!.recap as { held: { personId: string; name: string }[] }).held = [{ personId: 'e1', name: 'Wen Albrecht' }];
    expect(text(makeApp({ run: held }).root, '[data-part=recap-held] li')).toBe("Wen Albrecht's final evaluation waits for you on Monday.");
    // projects that shipped in the week just played, from the level after the advance
    const shipped = structuredClone(quiet);
    const lineLevel = shipped.level as { completions: Record<string, number> };
    const [p, q] = Object.values(shipped.sim.projects).filter((x) => x.status === 'active');
    for (const [project, deadline] of [[p!, shipped.sim.week - 1], [q!, shipped.sim.week - 4]] as const) {
      project.status = 'completed';
      project.deadlineWeek = deadline;
      lineLevel.completions[project.id] = shipped.sim.week - 1;
    }
    const shippedRoot = makeApp({ run: shipped }).root;
    expect($$(shippedRoot, '[data-part=recap-shipped] li').map((li) => li.textContent).sort()).toEqual([`${p!.name} shipped on time.`, `${q!.name} shipped 3 weeks late.`].sort());
    expect(shippedRoot.querySelector('[data-part=recap-quiet]')).toBeNull();
    q!.deadlineWeek = shipped.sim.week - 2;
    expect($$(makeApp({ run: shipped }).root, '[data-part=recap-shipped] li').map((li) => li.textContent)).toContain(`${q!.name} shipped 1 week late.`);
  });

  // @spec UI-LINE-011
  it('shows a project that lost ground or had a setback among what changed, and the rest in the routine part', () => {
    const moved = answerAndEnd(playing());
    const [m, n] = Object.values(moved.sim.projects).filter((x) => x.status === 'active');
    (moved.level as { projectMoves: unknown }).projectMoves = {
      week: moved.sim.week - 1,
      moves: [
        { projectId: m!.id, name: m!.name, start: 9, end: 4, scope: 60, causes: [{ cause: 'setback', amount: -6 }, { cause: 'work', amount: 1 }] },
        { projectId: n!.id, name: n!.name, start: 9, end: 16, scope: 60, causes: [{ cause: 'work', amount: 7 }] },
      ],
    };
    const root = makeApp({ run: moved }).root;
    expect(text(root, '[data-part=recap-lost-ground] li')).toBe(`${m!.name} went from 9 to 4 of 60: a setback cost 6, and the team’s work added 1.`);
    expect(text(root, '[data-part=recap-projects] li')).toBe(`${n!.name} went from 9 to 16 of 60: the team’s work added 7.`);
    expect($(root, '[data-part=recap-whole-week]').querySelector('[data-part=recap-projects]')).not.toBeNull();
    expect($(root, '[data-part=recap-changes]').querySelector('[data-part=recap-lost-ground]')).not.toBeNull();
  });

  // @spec UI-LINE-013
  it('ends what changed with the watch line, under Watch, after "A quiet week." when the week was otherwise quiet', () => {
    const r = answerAndEnd(playing());
    const line = 'Wen looks worn through: 2 weeks over the line, mostly from night pages.';
    (r.level as { watch: unknown }).watch = { week: r.sim.week - 1, line: { kind: 'over', subject: 'e1', line: 'stress', weeks: 2, text: line } };
    const changes = $(makeApp({ run: r }).root, '[data-part=recap-changes]');
    const watch = $(changes, '[data-part=recap-watch]');
    expect(text(watch, '[data-part=recap-watch-label]')).toBe('Watch');
    expect(text(watch, '[data-part=recap-watch-text]')).toBe(line);
    expect(changes.lastElementChild).toBe(watch);
    // a quiet week can still be heading somewhere
    const quiet = structuredClone(r);
    Object.assign(quiet.lastWeek!.recap as object, { people: [], evaluations: [], habitChanges: [], expired: [], held: [], assigned: [] });
    for (const p of Object.values(quiet.sim.people)) if (p.departure) p.departure.week = -1;
    (quiet.level as { projectMoves: unknown }).projectMoves = { week: -1, moves: [] };
    const quietChanges = $(makeApp({ run: quiet }).root, '[data-part=recap-changes]');
    expect(text(quietChanges, '[data-part=recap-quiet]')).toBe('A quiet week.');
    expect(quietChanges.lastElementChild).toBe($(quietChanges, '[data-part=recap-watch]'));
    // none from an earlier week, and none reported
    const stale = structuredClone(r);
    (stale.level as { watch: unknown }).watch = { week: r.sim.week - 2, line: { kind: 'over', subject: 'e1', text: line } };
    expect(makeApp({ run: stale }).root.querySelector('[data-part=recap-watch]')).toBeNull();
    const none = structuredClone(r);
    (none.level as { watch: unknown }).watch = { week: r.sim.week - 1 };
    expect(makeApp({ run: none }).root.querySelector('[data-part=recap-watch]')).toBeNull();
  });
});

describe('band words', () => {
  // @spec UI-BAND-001
  it('names bands 0 to 4 for each kind of value', () => {
    expect(BAND_WORDS).toEqual({
      motivation: ['struggling', 'flat', 'fine', 'good', 'energized'],
      stress: ['calm', 'steady', 'busy', 'strained', 'overwhelmed'],
      energy: ['running on fumes', 'tired', 'okay', 'good', 'fresh'],
      skill: ['learning', 'developing', 'capable', 'strong', 'expert'],
      risk: ['low', 'moderate', 'elevated', 'high', 'severe'],
      reputation: ['poor', 'mixed', 'fair', 'good', 'excellent'],
      trust: ['wary', 'guarded', 'neutral', 'trusting', 'loyal'],
    });
  });
});

describe('review and end', () => {
  // @spec UI-REVIEW-001
  it('shows the rating, scored measures with goals by name, the quarter’s debriefs, and acknowledges', () => {
    let r = endWeeks(run(), 13);
    r = structuredClone(r);
    r.review!.debriefs.push({ week: 5, situationId: 'retired-situation', bindings: {}, status: 'ignored' });
    const { root, app } = makeApp({ run: r });
    // @spec UI-WEEK-011: the review after the thirteenth week
    expect(text(root, '[data-part=heading]')).toBe('Week 13 review');
    expect(text(root, '[data-field=rating]')).toBe(r.review!.rating);
    expect(text(root, '[data-field=outcome]')).toMatch(/continu/i);
    expect(text(makeApp({ run: { ...r, review: { ...r.review!, outcome: 'managedOut' } } }).root, '[data-field=outcome]')).toMatch(/managed out/i);
    expect(text(makeApp({ run: { ...r, review: { ...r.review!, outcome: 'promote' } } }).root, '[data-field=outcome]')).toMatch(/promot/i);
    expect($$(root, '[data-measure]').map((m) => m.dataset.measure)).toEqual(r.review!.measures.map((m) => m.id));
    const goal = r.review!.measures.find((m) => m.id.startsWith('goal:'))!;
    const goalText = (L.view(level(r), r.sim) as View).goals.find((g) => `goal:${g.id}` === goal.id)!.text;
    expect(text(root, `[data-measure="${goal.id}"] [data-field=name]`)).toBe(goalText);
    const debriefs = $$(root, '[data-debrief]');
    expect(debriefs).toHaveLength(r.review!.debriefs.length);
    expect(text(debriefs.at(-1)!, '[data-field=title]')).toBe('retired-situation');
    expect(text(debriefs.at(-1)!, '[data-field=status]')).toBe('You let it wait');
    click(root, '[data-action=acknowledge]');
    const state = app.state();
    expect(state.screen === 'run' && state.run.phase).toBe('week');
  });

  // @spec UI-REVIEW-001, UI-LINE-009
  it('names each measure and gives its value and verdict in words, with the numbers secondary', () => {
    const r = structuredClone(endWeeks(run(), 13));
    const review = r.review!;
    review.measures = [
      { id: 'completedOnTime', value: 2, target: 0, tolerance: 0, better: 'higher', verdict: 'above' },
      { id: 'onScheduleShare', value: 1, target: 0.75, tolerance: 0.15, better: 'higher', verdict: 'above' },
      { id: 'regrettedQuits', value: 0, target: 0, tolerance: 0, better: 'lower', verdict: 'at' },
      { id: 'motivation', value: 77.2, target: 65, tolerance: 10, better: 'higher', verdict: 'above' },
      { id: 'stress', value: 62, target: 35, tolerance: 10, better: 'lower', verdict: 'below' },
      { id: 'oneOnOneShare', value: 0.8, target: 0.9, tolerance: 0.08, better: 'higher', verdict: 'below' },
      { id: 'reputation', value: 88, target: 55, tolerance: 10, better: 'higher', verdict: 'above' },
      ...review.measures.filter((m) => m.id.startsWith('goal:')).map((m) => ({ ...m, value: 1, verdict: 'above' as const })),
    ];
    const { root } = makeApp({ run: r });
    const row = (id: string) => $(root, `[data-measure="${id}"]`);
    const shown = (id: string) => [text(row(id), '[data-field=name]'), text(row(id), '[data-field=value]'), text(row(id), '[data-field=verdict]')];
    expect(shown('completedOnTime')).toEqual(['Projects shipped on time', '2', 'above target']);
    expect(shown('onScheduleShare')).toEqual(['Projects on schedule', 'all', 'above target']);
    expect(shown('regrettedQuits')).toEqual(['People who quit', 'none', 'on target']);
    expect(shown('motivation')).toEqual(['Team motivation', word('motivation', 77.2), 'above target']);
    expect(shown('stress')).toEqual(['Team stress', word('stress', 62), 'below target']);
    expect(shown('oneOnOneShare')).toEqual(['1:1s held', '80%', 'below target']);
    expect(shown('reputation')).toEqual(['Your reputation', word('reputation', 88), 'above target']);
    const goal = review.measures.find((m) => m.id.startsWith('goal:'));
    if (goal) expect(text(row(goal.id), '[data-field=value]')).toBe('met');
    expect(text(row('motivation'), '[data-field=numbers]')).toBe('77.2; aim 65 ± 10, higher is better');
    // a share short of all, or above none, never rounds to 100% or 0%
    review.measures = review.measures.map((m) => (m.id === 'oneOnOneShare' ? { ...m, value: 0.996 } : m.id === 'onScheduleShare' ? { ...m, value: 0.004 } : m));
    const nearly = makeApp({ run: r }).root;
    expect(text($(nearly, '[data-measure=oneOnOneShare]'), '[data-field=value]')).toBe('99%');
    expect(text($(nearly, '[data-measure=onScheduleShare]'), '[data-field=value]')).toBe('1%');
    expect($$(root, '[data-measure] [data-field=target]')).toHaveLength(0);
  });

  // @spec UI-REVIEW-015
  it('says when a streak toward promotion broke, and the count starts again', () => {
    const r = structuredClone(endWeeks(run(), 13));
    const promotionLine = (before: Run['towardPromotion'], now: NonNullable<typeof r.review>['standing']['promotion']) =>
      makeApp({ run: { ...r, towardPromotion: before, review: { ...r.review!, standing: { ...r.review!.standing, promotion: now } } } }).root.querySelector('[data-screen=review] [data-field=promotion]')?.textContent ?? null;
    expect(promotionLine({ kind: 'oneMore', reviewsLeft: 4 }, { kind: 'twoInARow', reviewsLeft: 3 })).toBe("Your last review was exceeds or better and this one wasn't, so the count starts again. Promotion takes two reviews in a row rated exceeds or better, and three are left at this level.");
    expect(promotionLine({ kind: 'oneMore', reviewsLeft: 2 }, { kind: 'outOfTime' })).toMatch(/^Your last review was exceeds or better and this one wasn't, so the count starts again\. There aren't enough reviews left/);
    // not when the streak goes on, or there was none
    expect(promotionLine({ kind: 'twoInARow', reviewsLeft: 4 }, { kind: 'oneMore', reviewsLeft: 3 })).toBe("One more review rated exceeds or better and you'll be promoted.");
    expect(promotionLine(null, { kind: 'twoInARow', reviewsLeft: 3 })).toBe('Promotion takes two reviews in a row rated exceeds or better, and three are left at this level.');
  });

  // @spec UI-REVIEW-001, UI-REVIEW-002, UI-REVIEW-003, UI-REVIEW-004, REVIEW-STAND-005
  it('says in words where the player stands, with the score and its rating band in small print', () => {
    const r = structuredClone(endWeeks(run(), 13));
    const shown = (standing: NonNullable<typeof r.review>['standing']) => {
      const root = makeApp({ run: { ...r, review: { ...r.review!, rating: 'exceeds', score: 0.5, standing } } }).root;
      const field = (f: string) => root.querySelector(`[data-field=${f}]`)?.textContent ?? null;
      return { margins: $$(root, '[data-field=margin]').map((m) => m.textContent), promotion: field('promotion'), plan: field('plan'), score: field('score') };
    };
    expect(shown({ marginUp: 'outstanding', marginDown: 'meets', promotion: { kind: 'oneMore', reviewsLeft: 2 } })).toEqual({
      margins: ['One measure a step better would have made it outstanding.', 'One measure a step worse would have made it meets.'],
      promotion: "One more review rated exceeds or better and you'll be promoted.",
      plan: null,
      score: 'score 0.50, from −1 to 1; exceeds runs from 0.45 to 0.65',
    });
    // the measures nearest a step better, by name
    expect(shown({ marginUp: 'outstanding', nearestUp: ['reputation'], promotion: { kind: 'oneMore', reviewsLeft: 2 } }).margins[0]).toMatch(/^One measure a step better would have made it outstanding; the nearest were .+\.$/);
    expect(shown({ promotion: { kind: 'twoInARow', reviewsLeft: 2 } }).promotion).toBe('Promotion takes two reviews in a row rated exceeds or better, and two are left at this level.');
    expect(shown({ promotion: { kind: 'oneMore', reviewsLeft: 1 } }).promotion).toBe("One more review rated exceeds or better and you'll be promoted. It's your last review at this level.");
    expect(shown({ promotion: { kind: 'notOpenYet', reviews: 2 } }).promotion).toBe('Promotion opens in 2 reviews, then takes two in a row rated exceeds or better.');
    expect(shown({ promotion: { kind: 'outOfTime' } }).promotion).toBe("There aren't enough reviews left at this level for a promotion. Your reviews still count: ratings of partial or below put you on a plan and can end the run, and the end of the run tells who you kept and who you lost.");
    expect(shown({ promotion: { kind: 'promoted' } }).promotion).toBeNull();
    expect(shown({ promotion: { kind: 'ended' } }).promotion).toBeNull();
    expect(shown({ promotion: { kind: 'twoInARow', reviewsLeft: 2 }, plan: 'coaching' }).plan).toBe('One more review rated partial or below puts you on an improvement plan.');
    expect(shown({ promotion: { kind: 'twoInARow', reviewsLeft: 2 }, plan: 'pip' }).plan).toBe("One more review rated partial or below and you'll be managed out.");
    expect(shown({ promotion: { kind: 'twoInARow', reviewsLeft: 2 } }).margins).toEqual([]);
    // what held it back, named as the measures table names them
    const heldBack = (ids: string[]) => makeApp({ run: { ...r, review: { ...r.review!, rating: 'meets', standing: { promotion: { kind: 'twoInARow', reviewsLeft: 2 }, heldBack: ids } } } }).root.querySelector('[data-field=held-back]')?.textContent ?? null;
    expect(heldBack(['stress'])).toBe('What kept this from exceeds: Team stress.');
    expect(heldBack(['stress', 'regrettedQuits', 'oneOnOneShare'])).toBe('What kept this from exceeds: Team stress, People who quit and 1:1s held.');
    expect(heldBack([])).toBe('Every measure was on target or better; exceeds takes more of them above target.');
    // each measure that held it back, with what moves it; a goal has none
    const levers = (ids: string[]) => $$(makeApp({ run: { ...r, review: { ...r.review!, rating: 'meets', standing: { promotion: { kind: 'twoInARow', reviewsLeft: 2 }, heldBack: ids } } } }).root, '[data-field=levers] li').map((li) => li.textContent);
    expect(levers(['stress', 'oneOnOneShare'])).toEqual([`Team stress: ${lineManagerRenderer.measureLever('stress', lineManagerLevel.view(r.level as LineState, r.sim))}.`, `1:1s held: ${lineManagerRenderer.measureLever('oneOnOneShare')}.`]);
    expect(levers(['goal:g1'])).toEqual([]);
    // @spec UI-REVIEW-005
    // people the player would have kept who left within what the review allows: said, so they don't read as ignored
    const losses = (value: number, verdict: 'below' | 'at' | 'above') => {
      const measures = r.review!.measures.map((m) => (m.id === 'regrettedQuits' ? { ...m, value, verdict } : m));
      return makeApp({ run: { ...r, review: { ...r.review!, measures } } }).root.querySelector('[data-field=losses]')?.textContent ?? null;
    };
    expect(losses(2, 'at')).toBe("2 people you'd have kept left this period. That counted, but it is within what the review allows, so it didn't hold the rating down.");
    expect(losses(1, 'above')).toMatch(/^1 person you'd have kept left this period\./);
    expect(losses(0, 'at')).toBeNull();
    expect(losses(3, 'below')).toBeNull();
    // team stress names what raises it and what brings it down, not only the breather
    expect(lineManagerRenderer.measureLever('stress')).toMatch(/work you give them.*routine work.*setbacks.*night pages.*approvals an engineer signs.*a breather.*taking work, pages or approvals yourself/);
    // @spec UI-REVIEW-006
    // and once the level has counted what raised it, says that, and what to do about each
    const said = lineManagerRenderer.measureLever('stress', { stressSources: ['work', 'setbacks'] })!;
    expect(said).toMatch(/^this quarter most of it came from work you gave them and setbacks on projects\. For work you gave them: .+ For setbacks: .+Light ceremonies raise the risk.+ It counts as it stands at the review, and 45 or less is on target$/);
    for (const source of ['approvals', 'nightPages', 'work', 'routine', 'newWork', 'rollBack', 'coaching', 'interviewing', 'setbacks', 'trouble']) expect(lineManagerRenderer.measureLever('stress', { stressSources: [source] })).toContain('For ');
    expect(lineManagerRenderer.measureLever('stress', { stressSources: [] })).toBe(lineManagerRenderer.measureLever('stress'));
    // every level names what moves each of its own measures, and reputation
    const MEASURES = {
      line: [lineManagerRenderer, ['completedOnTime', 'onScheduleShare', 'regrettedQuits', 'motivation', 'stress', 'oneOnOneShare', 'reputation']],
      senior: [seniorManagerRenderer, ['completedOnTime', 'onScheduleShare', 'regrettedAttrition', 'motivation', 'stress', 'managerGrowth', 'healthHeld', 'calibrationQuality', 'reputation']],
      director: [directorRenderer, ['betsLanded', 'projectsOnTime', 'regrettedAttrition', 'motivation', 'stress', 'executiveConfidence', 'reputation']],
      vp: [vpRenderer, ['prioritiesLanded', 'projectsOnTime', 'regrettedAttrition', 'motivation', 'stress', 'ceoConfidence', 'peerConfidence', 'reputation']],
    } as const;
    for (const [lvl, [renderer, ids]] of Object.entries(MEASURES)) for (const id of ids) expect(renderer.measureLever(id), `${lvl}: ${id}`).toBeTruthy();
    // people lost: what lowers the risk, not only that it rose
    expect(directorRenderer.measureLever('regrettedAttrition')).toMatch(/time with your organization lifts motivation/);
    expect(vpRenderer.measureLever('regrettedAttrition')).toMatch(/stronger director/);
    expect(shown({ promotion: { kind: 'twoInARow', reviewsLeft: 2 } }).promotion).not.toBeNull();
    expect(makeApp({ run: { ...r, review: { ...r.review!, standing: { promotion: { kind: 'twoInARow', reviewsLeft: 2 } } } } }).root.querySelector('[data-field=held-back]')).toBeNull();
  });

  // @spec UI-REVIEW-001
  it('says when a ceiling held the rating down, and what staying a line manager means', () => {
    const r = structuredClone(endWeeks(run(), 13));
    r.review!.ceilingReason = "Your manager won't call it a strong quarter with the team this stretched.";
    expect(text(makeApp({ run: r }).root, '[data-field=ceiling]')).toBe(r.review!.ceilingReason);
    expect(makeApp({ run: endWeeks(run(), 13) }).root.querySelector('[data-field=ceiling]')).toBeNull();
    r.review!.outcome = 'stayed';
    expect(text(makeApp({ run: r }).root, '[data-field=outcome]')).toMatch(/line manager/i);
  });

  // @spec UI-REVIEW-001
  it('says what happened to each situation in words, with the lesson for letting it wait', () => {
    const r = structuredClone(endWeeks(run(), 13));
    const content = [...CONTENT, sit({ id: 'waited-on', title: 'Waited on', waitDebrief: 'Waiting has a cost.' })];
    r.review!.debriefs = [
      { week: 3, situationId: 'about-someone', bindings: {}, status: 'resolved', debrief: 'Talking helps.' },
      { week: 4, situationId: 'waited-on', bindings: {}, status: 'ignored' },
      { week: 5, situationId: 'about-someone', bindings: {}, status: 'ignored' },
      { week: 6, situationId: 'about-someone', bindings: {}, status: 'expired' },
    ];
    const items = $$(makeApp({ run: r, content }).root, '[data-debrief]');
    expect(items.map((d) => text(d, '[data-field=status]'))).toEqual(['You dealt with it', 'You let it wait', 'You let it wait', 'It passed before you got to it']);
    expect(text(items[0]!, '[data-field=text]')).toBe('Talking helps.');
    expect(text(items[1]!, '[data-field=text]')).toBe('Waiting has a cost.');
    expect(items[2]!.querySelector('[data-field=text]')).toBeNull();
  });

  // @spec UI-END-002, UI-LINE-010
  it('sums up the career before the final week: weeks, review ratings, projects, who joined and who left', () => {
    const last = structuredClone(answerAndEnd(playing()));
    const ids = Object.keys(last.sim.people).sort();
    last.sim.player.ratingHistory = [
      { week: 13, cause: { kind: 'rule', ruleId: 'review.quarterly' }, rating: 'meets' },
      { week: 26, cause: { kind: 'rule', ruleId: 'review.quarterly' }, rating: 'partial' },
    ];
    last.sim.people[ids[0]!]!.joinedWeek = 1;
    Object.assign(last.sim.people[ids[1]!]!, { status: 'departed', departure: { week: 1, reason: 'quit' } });
    const ended = { ...last, phase: 'ended' as const, ending: 'stayed' as const };
    const { root } = makeApp({ run: ended });
    const career = $(root, '[data-part=career]');
    expect(text(career, '[data-field=weeks]')).toBe(String(last.sim.week));
    expect(text(career, '[data-field=ratings]')).toBe('meets, partial');
    expect(text(career, '[data-field=shipped]')).toMatch(/^\d+$/);
    expect(text(career, '[data-field=joined]')).toContain(last.sim.people[ids[0]!]!.name);
    expect(text(career, '[data-field=left]')).toContain(`${last.sim.people[ids[1]!]!.name} (quit)`);
    // it comes before the final week's recap
    const all = [...root.querySelectorAll('[data-part=career], [data-part=recap]')].map((e) => (e as HTMLElement).dataset.part);
    expect(all).toEqual(['career', 'recap']);
  });

  // @spec UI-END-001
  it('says the run ended with the player staying a line manager', () => {
    const last = answerAndEnd(playing());
    const { root } = makeApp({ run: { ...last, phase: 'ended' as const, ending: 'stayed' as const } });
    expect(text(root, '[data-field=ending]')).toMatch(/line manager/i);
  });

  // @spec UI-END-001, UI-END-008
  it('says why the run ended, shows the final week’s recap, and starts over with a new seed', () => {
    const last = answerAndEnd(playing());
    const ended = { ...last, phase: 'ended' as const, ending: 'burnout' as const };
    const { root, app } = makeApp({ run: ended, seeds: [7] });
    expect(text(root, '[data-field=ending]')).toMatch(/burn/i);
    // the recap waits under one line, closed; inside it the whole week is open, since its moments explain the ending
    const lastTurn = $(root, '[data-screen=ended] [data-part=last-turn]') as HTMLDetailsElement;
    expect(lastTurn.open).toBe(false);
    expect(text(lastTurn, ':scope > summary')).toBe('How the last week went');
    expect(($(lastTurn, '[data-part=recap-whole-week]') as HTMLDetailsElement).open).toBe(true);
    expect($$(root, '[data-part=recap-moments] li')).toHaveLength(last.lastWeek!.moments.length);
    click(root, '[data-action=new-run]');
    expect($(root, '[data-screen]').dataset.screen).toBe('start');
    click(root, '[data-action=begin]');
    const state = app.state();
    expect(state.screen === 'run' && state.run.seed).toBe(7);
  });
});

describe('content', () => {
  // @spec UI-CONTENT-001
  it('lists content errors only when asked to', () => {
    const errors = [{ situationId: 'broken', message: 'priority: sometimes is not a priority' }];
    const shown = makeApp({ contentErrors: errors, showContentErrors: true }).root;
    expect($$(shown, '[data-panel=content-errors] li').map((li) => li.textContent)).toEqual(['broken: priority: sometimes is not a priority']);
    expect(makeApp({ contentErrors: errors, showContentErrors: false }).root.querySelector('[data-panel=content-errors]')).toBeNull();
  });
});

describe('help', () => {
  // @spec UI-HELP-001
  it('shows How to play behind a ? in the header, closed by default, keeping the player’s choice', () => {
    const { root } = makeApp({ run: playing() });
    const help = () => $(root, 'header [data-panel=help]') as HTMLDetailsElement;
    expect(help().tagName).toBe('DETAILS');
    expect(help().open).toBe(false);
    const button = $(help(), 'summary');
    expect(button.textContent).toContain('?');
    expect(button.getAttribute('aria-label')).toBe('How to play');
    (help().querySelector(':scope > summary') as HTMLElement).click();
    click(root, '[data-scene] [data-action=wait]');
    expect(help().open).toBe(true);
    expect($$(help(), '[data-topic]').map((t) => t.dataset.topic)).toEqual(['how-to-play', 'moments', 'habits', 'people', 'energy', 'reviews']);
    expect(text(help(), '[data-topic=energy]')).toContain('burn out');

    // the player's choice survives a redraw
    (help().querySelector(':scope > summary') as HTMLElement).click();
    click(root, '[data-scene] [data-action=wait]');
    expect(help().open).toBe(false);

    // Closed by default in the first week too, before and after Monday.
    expect(($(makeApp({ run: run() }).root, '[data-panel=help]') as HTMLDetailsElement).open).toBe(false);
  });

  // @spec UI-HELP-002
  it('shows a help line under each line manager panel heading', () => {
    const { root } = makeApp({ run: playing() });
    const line = (panel: string) => text(root, `[data-panel=${panel}] [data-part=help]`);
    expect(line('team')).toBe('Words are your read on each person. Wants appear after a 1:1.');
    expect(line('projects')).toBe('Projects move on their own. Setback risk and tech debt make a setback more likely; the forecast says whether a project lands on time.');
    expect(line('habits')).toBe("Changes apply from this week's end, and to moments from next week.");
  });
});

describe('the last turn, where the player looks', () => {
  const recapWith = (people: { personId: string; name: string; changes: string[]; notes: string[] }[]) => ({ habits: [], habitChanges: [], moments: [], expired: [], goals: [], people, evaluations: [], assigned: [], held: [] });

  // @spec UI-LINE-014
  it('names the first engineer who got more stressed for a reason, else the first less motivated, else nothing', () => {
    expect(lineManagerRenderer.lastTurn!(recapWith([{ personId: 'a', name: 'Ada', changes: ['more stressed'], notes: [] }, { personId: 'b', name: 'Ben', changes: ['more stressed (night pages, new work)'], notes: [] }]))).toBe('Ben got more stressed, from night pages, new work.');
    expect(lineManagerRenderer.lastTurn!(recapWith([{ personId: 'a', name: 'Ada', changes: ['less motivated'], notes: [] }]))).toBe('Ada got less motivated.');
    expect(lineManagerRenderer.lastTurn!(recapWith([{ personId: 'a', name: 'Ada', changes: ['more motivated'], notes: [] }]))).toBeNull();
  });

  // @spec UI-QUIT-005
  it('names, for the director and the VP, the first unit expected to lose people with a cause', () => {
    const recap = (lossesAhead: unknown[]) => ({ changes: { lossesAhead } });
    expect(directorRenderer.lastTurn!(recap([{ name: 'Search', count: 2 }, { name: 'Checkout', count: 1, because: ['how calibration went', 'the quarter’s work'] }]))).toBe('Checkout may lose about 1 next quarter, mostly from how calibration went and the quarter’s work.');
    expect(vpRenderer.lastTurn!(recap([{ name: 'Search', count: 2 }]))).toBeNull();
    expect('lastTurn' in seniorManagerRenderer).toBe(false);
  });

  // @spec UI-WEEK-020
  it('shows the line above the turn’s first moment until something of the turn is played, and never on the level’s first turn', () => {
    const r = answerAndEnd(playing());
    const withLine = { ...r, lastWeek: { ...r.lastWeek!, recap: recapWith([{ personId: 'b', name: 'Ben', changes: ['more stressed (night pages)'], notes: [] }]) } };
    const { root } = makeApp({ run: withLine });
    click(root, '[data-action=close-recap]');
    expect(scene(root)).toBe('moment');
    expect(text(root, '[data-scene] [data-part=last-turn]')).toBe('Last week: Ben got more stressed, from night pages.');
    click(root, '[data-scene] [data-action=wait]');
    if (root.querySelector('[data-action=continue]')) click(root, '[data-action=continue]');
    expect(root.querySelector('[data-scene] [data-part=last-turn]')).toBeNull();
    // the level's first turn has no turn before it at this level
    const first = makeApp({ run: playing() }).root;
    expect(first.querySelector('[data-part=last-turn]')).toBeNull();
  });
});

describe('the review and ended screens in pictures', () => {
  const atReview = () => {
    let r = run(2);
    while (r.phase === 'week') r = endWeeks(r, 1);
    return r;
  };

  // @spec UI-REVIEW-007, UI-REVIEW-008, UI-REVIEW-009
  it('pictures the outcome, the rating on its scale, and each verdict', () => {
    const r = atReview();
    const outcomeIcon = (outcome: string) => {
      const root = makeApp({ run: { ...r, review: { ...r.review!, outcome } as typeof r.review } }).root;
      const svg = $(root, '[data-screen=review] .outcome svg');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      return svg.getAttribute('data-icon');
    };
    expect(outcomeIcon('promote')).toBe('promotion');
    expect(outcomeIcon('continue')).toBe('check');
    expect(outcomeIcon('stayed')).toBe('flag');
    expect(outcomeIcon('managedOut')).toBe('door');

    const { root } = makeApp({ run: { ...r, review: { ...r.review!, rating: 'exceeds' } } });
    const scale = $(root, '[data-part=rating-scale]');
    expect(scale.getAttribute('aria-hidden')).toBe('true');
    const steps = $$(scale, '[data-rating]');
    expect(steps.map((s) => s.dataset.rating)).toEqual(['below', 'partial', 'meets', 'exceeds', 'outstanding']);
    expect(steps.map((s) => s.textContent)).toEqual(['below', 'partial', 'meets', 'exceeds', 'outstanding']);
    expect(steps.filter((s) => s.hasAttribute('data-reached')).map((s) => s.dataset.rating)).toEqual(['exceeds']);
    expect(steps.map((s) => s.dataset.tone)).toEqual(['low', 'low', 'mid', 'high', 'high']);

    for (const row of $$(root, '[data-measure]')) {
      const verdict = $(row, '[data-field=verdict]');
      const icon = $(row, '[data-part=verdict-icon]');
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.dataset.verdict).toBe(verdict.textContent === 'above target' ? 'above' : verdict.textContent === 'on target' ? 'at' : 'below');
    }
  });

  // @spec UI-REVIEW-010, UI-REVIEW-012
  it('marks each measure with an icon for what it measures, and each debrief with how it went', () => {
    const r = atReview();
    const { root } = makeApp({ run: r });
    const rows = $$(root, '[data-measure]');
    expect(rows.length).toBeGreaterThan(0);
    const iconOf = (id: string) => root.querySelector(`[data-measure="${CSS.escape(id)}"] [data-field=name] svg`)?.getAttribute('data-icon');
    for (const row of rows) {
      const svg = $(row, '[data-field=name] svg');
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      if (row.dataset.measure!.startsWith('goal:')) expect(svg.getAttribute('data-icon')).toBe('goals');
    }
    if (root.querySelector('[data-measure=reputation]')) expect(iconOf('reputation')).toBe('star');
    if (root.querySelector('[data-measure=motivation]')) expect(iconOf('motivation')).toBe('heart');
    if (root.querySelector('[data-measure=stress]')) expect(iconOf('stress')).toBe('gauge');
    const ICONS = { resolved: 'check', ignored: 'inbox', expired: 'hourglass' } as Record<string, string>;
    const debriefs = $$(root, '[data-debrief]');
    expect(debriefs.length).toBeGreaterThan(0);
    for (const li of debriefs) {
      const svg = $(li, ':scope > svg');
      expect(svg.getAttribute('data-icon')).toBe(ICONS[li.dataset.status!]);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    }
    // @spec UI-REVIEW-013: the line manager's period is a quarter
    expect($$(root, '[data-screen=review] h2').map((x) => x.textContent)).toContain('What shaped the quarter');
  });

  // @spec UI-REVIEW-014
  it('leads with the verdict and Acknowledge, the measures beside it, the numbers and what shaped the period folded', () => {
    const r = atReview();
    const { root } = makeApp({ run: r });
    const verdict = $(root, '[data-screen=review] [data-part=verdict]');
    const ack = $(root, '[data-screen=review] [data-part=review-head] [data-action=acknowledge]');
    expect(ack.compareDocumentPosition(verdict) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ack.classList.contains('primary')).toBe(true);
    expect(ack.compareDocumentPosition($(root, '[data-part=measures-panel]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect($(verdict, '[data-field=outcome]')).toBeTruthy();
    expect($(verdict, '[data-part=rating-scale]')).toBeTruthy();
    expect(($(root, '[data-part=numbers-toggle]') as HTMLDetailsElement).open).toBe(false);
    expect(text(root, '[data-part=numbers-toggle] > summary')).toBe('Show the numbers');
    const fold = $(root, '[data-screen=review] [data-part=debriefs]') as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect($(fold, ':scope > summary h2').textContent).toMatch(/^What shaped /);
    const n = (s: string) => r.review!.debriefs.filter((d) => d.status === s).length;
    expect($$(fold, '[data-part=debrief-counts] > span').map((x) => [x.dataset.count, x.textContent, $(x, 'svg').getAttribute('data-icon')])).toEqual([
      ['resolved', `${n('resolved')} dealt with`, 'check'],
      ['ignored', `${n('ignored')} let wait`, 'inbox'],
      ['expired', `${n('expired')} passed`, 'hourglass'],
    ]);
    expect($$(fold, '[data-debrief]')).toHaveLength(r.review!.debriefs.length);
  });

  // @spec UI-REVIEW-011
  it('draws where each measure landed against its aim, better always to the right', () => {
    const { root } = makeApp({ run: atReview() });
    for (const row of $$(root, '[data-measure]')) {
      const g = $(row, 'svg.aim-gauge');
      expect(g.getAttribute('aria-hidden')).toBe('true');
      expect(g.dataset.verdict).toBe(row.querySelector('[data-part=verdict-icon]')!.getAttribute('data-verdict'));
    }
    const at = (m: Parameters<typeof aimGauge>[0]) => {
      const g = aimGauge(m);
      const aim = g.querySelector('[data-part=aim]')!;
      const lo = Number(aim.getAttribute('x'));
      return { x: Number(g.querySelector('[data-part=value]')!.getAttribute('data-x')), lo, hi: lo + Number(aim.getAttribute('width')) };
    };
    // higher is better: above the aim lies right of the band, below it left
    const above = at({ value: 80, target: 55, tolerance: 10, better: 'higher', verdict: 'above' });
    expect(above.x).toBeGreaterThan(above.hi);
    const below = at({ value: 40, target: 55, tolerance: 10, better: 'higher', verdict: 'below' });
    expect(below.x).toBeLessThan(below.lo);
    // lower is better: a low value is the good one, so it lies right
    const calm = at({ value: 2, target: 15, tolerance: 8, better: 'lower', verdict: 'above' });
    expect(calm.x).toBeGreaterThan(calm.hi);
    // on target sits inside the band; far off is clamped to the track
    const on = at({ value: 55, target: 55, tolerance: 10, better: 'higher', verdict: 'at' });
    expect(on.x).toBeGreaterThanOrEqual(on.lo);
    expect(on.x).toBeLessThanOrEqual(on.hi);
    expect(at({ value: 1e6, target: 1, tolerance: 1, better: 'higher', verdict: 'above' }).x).toBeLessThanOrEqual(120);
    expect(at({ value: 0, target: 0, tolerance: 0, better: 'lower', verdict: 'at' }).x).toBeGreaterThanOrEqual(0);
  });

  // @spec UI-REVIEW-013
  it('names the review period by its length', () => {
    expect(periodWords(13)).toBe('the quarter');
    expect(periodWords(26)).toBe('these six months');
    expect(periodWords(52)).toBe('the year');
  });

  // @spec UI-END-003, UI-END-004
  it('pictures the ending, and the career’s reviews as a row of marks', () => {
    let r = run(2);
    while (r.phase !== 'ended') r = r.phase === 'review' ? step(r, { kind: 'acknowledge' }) : endWeeks(r, 13);
    const icon = (ending: Run['ending']) => {
      const svg = $(makeApp({ run: { ...r, ending } }).root, '[data-screen=ended] [data-part=ending-icon] svg');
      return svg.getAttribute('data-icon');
    };
    expect(icon('burnout')).toBe('battery-empty');
    expect(icon('managedOut')).toBe('door');
    expect(icon('stayed')).toBe('flag');
    expect(icon('completed')).toBe('trophy');
    const { root } = makeApp({ run: r });
    expect($(root, '[data-part=ending-icon]').getAttribute('aria-hidden')).toBe('true');
    const ratings = text(root, '[data-field=ratings]').split(', ');
    const marks = $$(root, '[data-part=rating-marks] [data-rating]');
    expect(marks.map((m) => m.dataset.rating)).toEqual(ratings);
    expect(marks.map((m) => m.getAttribute('title'))).toEqual(ratings);
    expect($(root, '[data-part=rating-marks]').getAttribute('aria-hidden')).toBe('true');
  });
});

describe('the recap in pictures', () => {
  /** A run at the recap of a week in which someone's stress or motivation moved, so Your people has lines. */
  const atRecap = () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = endWeeks(step(run(seed), { kind: 'wait' }), 1);
      const { root } = makeApp({ run: r });
      if (scene(root) === 'recap' && root.querySelector('[data-part=recap-people] li[data-person]')) return r;
    }
    throw new Error('no seed has a recap with people');
  };

  // @spec UI-WEEK-027
  it('starts each line about a person with the face their chip shows', () => {
    const { root } = makeApp({ run: atRecap() });
    const lines = $$(root, '[data-scene=recap] li[data-person]');
    expect(lines.length).toBeGreaterThan(0);
    for (const li of lines) {
      const f = $(li, ':scope > svg[data-face]');
      expect(f.getAttribute('aria-hidden')).toBe('true');
      const chip = $(root, `[data-chip="${li.dataset.person}"] > summary svg[data-face]`);
      expect([f.getAttribute('data-traits'), f.getAttribute('data-mood'), f.getAttribute('data-stress')]).toEqual([chip.getAttribute('data-traits'), chip.getAttribute('data-mood'), chip.getAttribute('data-stress')]);
      expect(f.classList.contains('face-gone')).toBe(false);
    }
  });

  // @spec UI-WEEK-027
  it('draws someone the strip does not show from their id and name, faded when they have left', () => {
    const r = structuredClone(atRecap());
    const id = $$(makeApp({ run: r }).root, '[data-scene=recap] li[data-person]')[0]!.dataset.person!;
    r.sim.people[id]!.status = 'departed';
    const { root } = makeApp({ run: r });
    const li = root.querySelector<HTMLElement>(`[data-scene=recap] li[data-person="${id}"]`);
    if (!li) return;
    const f = $(li, ':scope > svg[data-face]');
    expect(f.getAttribute('data-traits')).toBe(face({ id, name: r.sim.people[id]!.name }, { mouth: 1 }).getAttribute('data-traits'));
    expect(f.getAttribute('data-mouth')).toBe('flat');
    expect(f.classList.contains('face-gone')).toBe(true);
  });

  // @spec UI-WEEK-028
  it('starts each part’s heading with an icon for its kind', () => {
    const { root } = makeApp({ run: atRecap() });
    const heading = $(root, '[data-part=recap-people] h3');
    const icon = $(heading, 'svg');
    expect(icon.getAttribute('data-icon')).toBe('people');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect($(root, '[data-part=recap-whole-week] h3 svg').getAttribute('data-icon')).toBe('calendar');
    // one icon each; the watch's heading may also hold a face (UI-WEEK-036)
    for (const h3 of $$(root, '[data-scene=recap] [data-part^=recap-] h3')) expect(h3.querySelectorAll('svg:not([data-face])')).toHaveLength(1);
  });
});

describe('the recap, calm', () => {
  // @spec UI-WEEK-037
  it('puts Start beside the heading, before the parts, and the whole week’s parts in a body that lays them side by side', () => {
    const r = endWeeks(step(run(4), { kind: 'wait' }), 2);
    const { root } = makeApp({ run: r });
    const head = $(root, '[data-scene=recap] [data-part=recap-head]');
    const start = $(head, '[data-action=close-recap]');
    expect(start.textContent).toBe('Start week 3');
    expect(head.compareDocumentPosition($(root, '[data-scene=recap] [data-part=recap]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect($(head, '[data-part=heading]').textContent).toBe('How week 2 went');
    const body = $(root, '[data-part=recap-whole-week] > .whole-week-body');
    expect($(body, '.recap-week [data-part=recap-moments]')).toBeTruthy();
    expect(body.querySelector('[data-part=recap-habits]')).not.toBeNull();
  });
});

describe('the recap’s moves, moments and watch in pictures', () => {
  // @spec UI-WEEK-034
  it('draws each project’s move as a bar of its scope, the gain in green or the loss in red', () => {
    let checked = 0;
    for (let seed = 1; seed < 12 && checked < 3; seed++) {
      const r = endWeeks(step(run(seed), { kind: 'wait' }), 2);
      const { root } = makeApp({ run: r });
      for (const li of $$(root, '[data-part=recap-projects] li[data-project], [data-part=recap-lost-ground] li[data-project]')) {
        const [, start, end, scope] = /went from (\d+) to (\d+) of (\d+)/.exec(li.textContent ?? '')!.map(Number);
        const bar = $(li, '[data-part=move-bar]');
        expect(bar.getAttribute('aria-hidden')).toBe('true');
        expect(bar.dataset.direction).toBe(end! > start! ? 'up' : end! < start! ? 'down' : 'flat');
        const move = $(bar, end! >= start! ? '.move-gain' : '.move-loss');
        expect(Number(move.dataset.from)).toBeCloseTo((Math.min(start!, end!) / scope!) * 100, 0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
    // the bar on its own: a setback shows red from where it fell to where it was
    const down = moveBar(50, 30, 100);
    expect(down.dataset.direction).toBe('down');
    expect([$(down, '.move-loss').dataset.from, $(down, '.move-loss').dataset.width]).toEqual(['30.0', '20.0']);
  });

  // @spec UI-WEEK-035
  it('starts each of the week’s moments with what happened to it', () => {
    const r = endWeeks(step(run(4), { kind: 'wait' }), 1);
    const { root } = makeApp({ run: r });
    const ICONS = { answered: 'check', waited: 'hourglass', expired: 'alert' } as Record<string, string>;
    const items = $$(root, '[data-part=recap-moments] > li');
    expect(items.length).toBeGreaterThan(0);
    for (const li of items) {
      const svg = $(li, ':scope > svg');
      expect(svg.getAttribute('data-icon')).toBe(ICONS[li.dataset.status!]);
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    }
  });

  // @spec UI-WEEK-036
  it('shows whom the watch is about by their face, or the player’s own', () => {
    let seen = 0;
    for (let seed = 1; seed < 30 && seen < 2; seed++) {
      const r = endWeeks(step(run(seed), { kind: 'wait' }), 3);
      const { root } = makeApp({ run: r });
      const watch = root.querySelector<HTMLElement>('[data-part=recap-watch][data-subject]');
      if (!watch) continue;
      const id = watch.dataset.subject!;
      const f = watch.querySelector('h3 svg[data-face]');
      if (id === 'player') expect(f?.getAttribute('data-face')).toBe('start-you');
      else if (root.querySelector(`[data-chip="${id}"]`)) expect(f?.getAttribute('data-face')).toBe(id);
      else expect(f).toBeNull();
      if (f) expect(f.getAttribute('aria-hidden')).toBe('true');
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('the moment in pictures', () => {
  // @spec UI-WEEK-029
  it('marks the moment’s time of day with a sun, a low sun or a moon', () => {
    const ICONS = { morning: 'sun', afternoon: 'sunset', night: 'moon' } as const;
    let seen = 0;
    for (let seed = 1; seed < 8; seed++) {
      let r = step(run(seed), { kind: 'wait' });
      while (current(r)) {
        const m = current(r)!;
        const root = makeApp({ run: r }).root;
        const svg = $(root, '[data-scene=moment] [data-field=when] svg');
        expect(svg.getAttribute('data-icon')).toBe(ICONS[m.time]);
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        seen++;
        r = step(r, { kind: 'wait' });
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  // @spec UI-WEEK-031
  it('puts the person’s face before a choice that gives them the work', () => {
    const r = atWorkMoment();
    const { root } = makeApp({ run: r });
    const choices = $$(root, '[data-scene] [data-choice^="give:"]');
    expect(choices.length).toBeGreaterThan(0);
    for (const c of choices) {
      const id = c.dataset.choice!.split(':').at(-1)!;
      const f = $(c, ':scope > svg[data-face]');
      expect(f.getAttribute('data-face')).toBe(id);
      expect(f.getAttribute('data-traits')).toBe($(root, `[data-chip="${id}"] > summary svg[data-face]`).getAttribute('data-traits'));
    }
    expect(root.querySelector('[data-scene] [data-choice]:not([data-choice*=":"]) svg[data-face]')).toBeNull();
  });

  // @spec UI-WEEK-030
  it('shows the faces of the people a situation is about, as the strip shows them', () => {
    for (let seed = 1; seed < 40; seed++) {
      let r = step(run(seed), { kind: 'wait' });
      while (current(r) && current(r)!.source !== 'situation') r = step(r, { kind: 'wait' });
      const m = current(r);
      if (!m) continue;
      const p = r.presented.find((x) => x.id === m.id)!;
      const { root } = makeApp({ run: r });
      const shown = [...new Set(Object.values(p.bindings))].filter((id) => root.querySelector(`[data-chip="${id}"]`));
      if (!shown.length) continue;
      const row = $(root, '[data-scene=moment] [data-part=involved]');
      expect(row.getAttribute('aria-hidden')).toBe('true');
      expect($$(row, 'svg[data-face]').map((f) => f.getAttribute('data-face'))).toEqual(shown);
      return;
    }
    throw new Error('no seed has a situation about someone the strip shows');
  });

  // @spec UI-WEEK-032
  it('starts each change chip about a person with their face', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = step(run(seed), { kind: 'wait' });
      const { root } = makeApp({ run: r });
      const choice = root.querySelector<HTMLElement>('[data-scene] [data-choice]');
      if (!choice) continue;
      choice.click();
      const chips = $$(root, '[data-scene=reaction] .chips li').filter((li) => /^(person|eng|e):/.test(li.dataset.chip ?? '') || li.dataset.chip?.split(':').some((s) => root.querySelector(`[data-chip="${s}"] > summary`)));
      if (!chips.length) continue;
      for (const li of chips) {
        const id = li.dataset.chip!.split(':').find((s) => r.sim.people[s])!;
        const f = $(li, ':scope > svg[data-face]');
        expect(f.getAttribute('data-face')).toBe(id);
        expect(f.getAttribute('aria-hidden')).toBe('true');
      }
      return;
    }
    throw new Error('no seed has a choice with a chip about a person');
  });
});
