// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { timeWords } from '../../src/ui/app';
import { forecastTurnWords, forecastWeek, forecastWords, timelineRange } from '../../src/ui/timeline';
import { burndown, burndownPoints } from '../../src/ui/burndown';
import { behindScheduleProjects, overdueProjects } from '../../src/sim';
import { directorLevel, type DirectorState } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { vpLevel, type VpState } from '../../src/levels/vp';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import type { LineState } from '../../src/levels/line-manager';
import { BAND_WORDS } from '../../src/ui/bands';
import { face, reactFaces, type FaceMemory } from '../../src/ui/faces';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, $$, CONTENT, click, makeApp, run, text } from './fixtures';

const all: Dependencies = { levels: [lineManagerLevel, seniorManagerLevel, directorLevel, vpLevel], review: stubReview('promote').review };
const steady: Dependencies = { levels: all.levels, review: stubReview('continue').review };

/** A run promoted `times` times, handed to an outside hire each time, playing the level reached. */
function promoted(times: number, seed = 1): Run {
  let r = newRun(seed, CONTENT, all);
  for (let i = 0; i < times; i++) {
    r = endWeeks(r, 200, all);
    r = step(r, { kind: 'acknowledge' }, all);
    r = step(r, { kind: 'handover', choice: 'hire' }, i === times - 1 ? steady : all);
  }
  return r;
}

const mouth = (svg: Element) => svg.getAttribute('data-mouth');
const mouthShape = (svg: Element) => svg.querySelector('[data-part=mouth]')!.getAttribute('d');

describe('faces', () => {
  // @spec UI-FACE-001, UI-FACE-007
  it('is an inline SVG built through the DOM, hidden from assistive technology, with no image, data URL or inline style', () => {
    const svg = face({ id: 'p1', name: 'Ada Okafor' }, { mouth: 2, stress: 1 });
    expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelector('image, foreignObject')).toBeNull();
    expect(svg.outerHTML).not.toMatch(/data:|style=|href=/);
  });

  // @spec UI-FACE-002
  it('is the same for the same person and chosen from their id and name only', () => {
    const a = face({ id: 'p1', name: 'Ada Okafor' }, { mouth: 2, stress: 1 });
    const again = face({ id: 'p1', name: 'Ada Okafor' }, { mouth: 4, stress: 4, restless: true });
    expect(again.getAttribute('data-traits')).toBe(a.getAttribute('data-traits'));
    const traits = new Set(['Ada Okafor', 'Ben Ito', 'Carmen Liu', 'Dario Rossi', 'Eun-ji Park', 'Farah Lindqvist', 'Gus Hale', 'Hana Novak'].map((name, i) => face({ id: `p${i}`, name }, { mouth: 2 }).getAttribute('data-traits')));
    expect(traits.size).toBeGreaterThan(5);
  });

  // @spec UI-FACE-003, UI-FACE-005
  it('draws the mouth by the band: a frown, a flat line, then a smile wider at each band', () => {
    const at = (band: number) => face({ id: 'p1', name: 'Ada' }, { mouth: band });
    expect(mouth(at(0))).toBe('frown');
    expect(mouth(at(1))).toBe('flat');
    expect([2, 3, 4].map((b) => mouth(at(b)))).toEqual(['smile', 'smile', 'smile']);
    const widths = [2, 3, 4].map((b) => Number(at(b).querySelector('[data-part=mouth]')!.getAttribute('data-width')));
    expect(widths[0]!).toBeLessThan(widths[1]!);
    expect(widths[1]!).toBeLessThan(widths[2]!);
    expect(new Set([0, 1, 2, 3, 4].map((b) => mouthShape(at(b)))).size).toBe(5);
  });

  // @spec UI-FACE-004, UI-FACE-005
  it('draws relaxed brows up to busy, worried at strained, and a drop of sweat at overwhelmed', () => {
    const at = (stress?: number) => face({ id: 'p1', name: 'Ada' }, { mouth: 2, ...(stress !== undefined && { stress }) });
    expect([0, 1, 2].map((s) => at(s).getAttribute('data-brows'))).toEqual(['relaxed', 'relaxed', 'relaxed']);
    expect(at(3).getAttribute('data-brows')).toBe('worried');
    expect(at(3).querySelector('[data-part=sweat]')).toBeNull();
    expect(at(4).getAttribute('data-brows')).toBe('worried');
    expect(at(4).querySelector('[data-part=sweat]')).not.toBeNull();
    expect(at().getAttribute('data-brows')).toBe('relaxed');
  });

  // @spec UI-FACE-006
  it('rings a restless person’s face', () => {
    expect(face({ id: 'p1', name: 'Ada' }, { mouth: 1, restless: true }).querySelector('[data-part=ring]')).not.toBeNull();
    expect(face({ id: 'p1', name: 'Ada' }, { mouth: 1 }).querySelector('[data-part=ring]')).toBeNull();
  });
});

describe('faces on cards', () => {
  /** Each card's face sits before its name. */
  const faceBeforeName = (card: HTMLElement) => {
    const svg = card.querySelector('svg[data-face]');
    const name = card.querySelector('[data-field=name]');
    return !!svg && !!name && (svg.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  };

  // @spec UI-FACE-001, UI-FACE-003, UI-FACE-004
  it('shows each engineer’s face before their name, with the mouth and brows of their bands', () => {
    const r = step(run(5), { kind: 'wait' });
    const { root } = makeApp({ run: r });
    const cards = $$(root, '[data-panel=team] [data-person]');
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      expect(faceBeforeName(card)).toBe(true);
      const svg = $(card, 'svg[data-face]');
      expect(svg.getAttribute('data-face')).toBe(card.dataset.person);
      const word = $(card, '[data-field=stress]').textContent;
      expect(svg.getAttribute('data-brows')).toBe(word === 'strained' || word === 'overwhelmed' ? 'worried' : 'relaxed');
    }
  });

  // @spec UI-FACE-001
  it('shows a face on every manager’s card at the senior manager level', () => {
    const { root } = makeApp({ run: promoted(1), deps: steady });
    const cards = $$(root, '[data-panel=managers] [data-manager]');
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) expect(faceBeforeName(card)).toBe(true);
  });

  // @spec UI-FACE-001, UI-FACE-005
  it('shows a face on every senior manager’s card and on the executive’s and peers’, at the director level', () => {
    const { root } = makeApp({ run: promoted(2), deps: steady });
    const cards = [...$$(root, '[data-panel=senior-managers] [data-senior-manager]'), ...$$(root, '[data-panel=upward] [data-outsider]')];
    expect(cards.length).toBeGreaterThan(2);
    for (const card of cards) expect(faceBeforeName(card)).toBe(true);
    for (const card of $$(root, '[data-panel=upward] [data-outsider]')) expect($(card, 'svg[data-face]').getAttribute('data-brows')).toBe('relaxed');
  });

  // @spec UI-FACE-001
  it('shows a face on every director’s card and on the CEO’s and peers’, at the VP level', () => {
    const { root } = makeApp({ run: promoted(3), deps: steady });
    const cards = [...$$(root, '[data-panel=directors] [data-director]'), ...$$(root, '[data-panel=leadership] [data-outsider]')];
    expect(cards.length).toBeGreaterThan(2);
    for (const card of cards) expect(faceBeforeName(card)).toBe(true);
  });
});

describe('the week screen’s columns', () => {
  const playing = () => step(run(5), { kind: 'wait' });

  // @spec UI-LAYOUT-013, UI-LAYOUT-014
  it('leads the line manager’s week with the projects beside the scene, and the team as a strip below', () => {
    const r = structuredClone(playing());
    (r.level as LineState).vacancies = [{ id: 'v1', interviews: 1 }];
    const { root } = makeApp({ run: r });
    expect($$(root, '[data-screen=week] [data-column]').map((c) => c.dataset.column)).toEqual(['lead', 'scene', 'strip']);
    expect($$(root, '[data-column=lead] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['projects', 'vacancies']);
    expect($(root, '[data-column=scene] [data-scene]')).toBeTruthy();
    expect($(root, '[data-column=scene] [data-action=end-week]')).toBeTruthy();
    expect($(root, '[data-column=strip] [data-panel=team]')).toBeTruthy();
    expect(root.querySelector('[data-column=side]')).toBeNull();
  });

  // @spec UI-LAYOUT-013, UI-LAYOUT-014, UI-DIR-024, UI-DIR-004
  it('leads the director’s quarter with the bets and groups, and puts the senior managers and the room above in the strip', () => {
    const { root } = makeApp({ run: promoted(2), deps: steady });
    expect($$(root, '[data-screen=week] [data-column]').map((c) => c.dataset.column)).toEqual(['lead', 'scene', 'strip']);
    expect($$(root, '[data-column=lead] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['bets', 'groups']);
    expect(text(root, '[data-panel=groups] h2')).toBe('Your groups');
    expect($$(root, '[data-column=strip] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['senior-managers', 'upward']);
    expect(text(root, '[data-panel=senior-managers] h2')).toBe('Your senior managers');
    expect(text(root, '[data-panel=upward] h2')).toBe('Above and beside you');
  });

  // @spec UI-LAYOUT-013, UI-LAYOUT-014, UI-VP-019, UI-VP-003
  it('leads the VP’s quarter with the year’s plan and the divisions, and puts the directors and the leadership team in the strip', () => {
    const { root } = makeApp({ run: promoted(3), deps: steady });
    expect($$(root, '[data-screen=week] [data-column]').map((c) => c.dataset.column)).toEqual(['lead', 'scene', 'strip']);
    expect($$(root, '[data-column=lead] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['plan', 'divisions']);
    expect(text(root, '[data-panel=divisions] h2')).toBe('Your divisions');
    expect($$(root, '[data-column=strip] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['directors', 'leadership']);
    expect(text(root, '[data-panel=directors] h2')).toBe('Your directors');
    expect(text(root, '[data-panel=leadership] h2')).toBe('The leadership team');
  });

  // @spec UI-LAYOUT-009
  it('lets the work column take keyboard focus, at every level', () => {
    for (const { root } of [makeApp({ run: playing() }), makeApp({ run: promoted(1), deps: steady }), makeApp({ run: promoted(2), deps: steady }), makeApp({ run: promoted(3), deps: steady })]) {
      expect($(root, '[data-column=lead]').getAttribute('tabindex')).toBe('0');
      expect(root.querySelector('[data-column=side]')).toBeNull();
    }
  });

  // @spec UI-LAYOUT-007, UI-HELP-001
  it('puts Your habits and the ? for How to play in the header’s first row, after energy, and nowhere else', () => {
    for (const r of [run(5), playing(), endWeeks(playing(), 2)]) {
      const { root } = makeApp({ run: r });
      const row = $(root, 'header .status-row');
      const energy = $(row, '.energy');
      const habits = $(row, '[data-panel=habits]');
      const help = $(row, '[data-panel=help]');
      expect(energy.compareDocumentPosition(habits) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(habits.compareDocumentPosition(help) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect($(habits, 'summary').textContent).toBe('Your habits');
      expect($(habits, 'summary').getAttribute('title')).toBe('Your habits');
      expect($(habits, 'summary svg[data-icon=habits]').getAttribute('aria-hidden')).toBe('true');
      expect(text(habits, 'summary .visually-hidden')).toBe('Your habits');
      expect(root.querySelectorAll('[data-panel=help]').length).toBe(1);
      expect(root.querySelectorAll('[data-panel=habits]').length).toBe(1);
      expect(root.querySelector('[data-column] [data-panel=habits], [data-column] [data-panel=help]')).toBeNull();
    }
  });

  // @spec UI-LAYOUT-007
  it('keeps the habits panel open through a habit change', () => {
    const { root } = makeApp({ run: playing() });
    const habits = () => $(root, '[data-panel=habits]') as HTMLDetailsElement;
    (habits().querySelector(':scope > summary') as HTMLElement).click();
    const control = $(root, '[data-panel=habits] [data-habit=ceremonies]') as unknown as HTMLSelectElement;
    control.value = 'light';
    control.dispatchEvent(new Event('change', { bubbles: true }));
    expect(habits().open).toBe(true);
    expect(($(root, '[data-panel=habits] [data-habit=ceremonies]') as unknown as HTMLSelectElement).value).toBe('light');
  });

  // @spec UI-LAYOUT-011
  it('closes one header panel when the other opens', () => {
    const { root } = makeApp({ run: playing() });
    const panel = (name: string) => $(root, `[data-panel=${name}]`) as HTMLDetailsElement;
    (panel('habits').querySelector(':scope > summary') as HTMLElement).click();
    (panel('help').querySelector(':scope > summary') as HTMLElement).click();
    expect(panel('habits').open).toBe(false);
    expect(panel('help').open).toBe(true);
    click(root, '[data-scene] [data-action=wait]');
    expect(panel('habits').open).toBe(false);
    expect(panel('help').open).toBe(true);
  });

  // @spec UI-LAYOUT-012
  it('closes an open header panel on Escape and returns focus to its button', () => {
    const { root } = makeApp({ run: playing(), attach: true });
    for (const name of ['habits', 'help']) {
      const panel = $(root, `[data-panel=${name}]`) as HTMLDetailsElement;
      (panel.querySelector(':scope > summary') as HTMLElement).click();
      const inside = $(root, `[data-panel=${name}] [data-part=menu-body]`);
      inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const after = $(root, `[data-panel=${name}]`) as HTMLDetailsElement;
      expect(after.open).toBe(false);
      expect(document.activeElement).toBe($(after, 'summary'));
    }
  });

  // @spec UI-LAYOUT-017
  it('closes an open pop-over on a press outside it, and keeps it closed across redraws', () => {
    const { root } = makeApp({ run: playing(), attach: true });
    const press = (el: Element) => el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const summary = (sel: string) => $(root, `${sel} > summary`);
    // a header panel: a press inside keeps it open, a press outside closes it
    summary('[data-panel=habits]').click();
    press($(root, '[data-panel=habits] [data-part=menu-body]'));
    expect(($(root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(true);
    press($(root, '[data-scene]'));
    expect(($(root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(false);
    click(root, '[data-scene] [data-action=wait]');
    expect(($(root, '[data-panel=habits]') as HTMLDetailsElement).open).toBe(false);
    // a person's card
    summary('details.chip-card').click();
    expect(($(root, 'details.chip-card') as HTMLDetailsElement).open).toBe(true);
    press(document.body);
    expect(root.querySelector('details.chip-card[open]')).toBeNull();
    // a panel's help
    const help = $(root, 'details.panel-help') as HTMLDetailsElement;
    help.open = true;
    press($(root, 'header'));
    expect(help.open).toBe(false);
  });

  // @spec UI-LAYOUT-008
  it('puts the goals behind a target icon in the header’s first row, listing each with its text and progress', () => {
    const { root } = makeApp({ run: playing() });
    const panel = $(root, 'header .status-row details[data-panel=goals]') as HTMLDetailsElement;
    expect(panel.open).toBe(false);
    const button = $(panel, ':scope > summary');
    expect(button.querySelector('svg[data-icon=goals]')).not.toBeNull();
    expect(button.getAttribute('title')).toBe('Your goals');
    expect(text(button, '.visually-hidden')).toBe('Your goals');
    const energy = $(root, 'header [data-part=reputation]');
    expect(energy.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const goals = $$(panel, '[data-part=menu-body] [data-goal]');
    expect(goals.length).toBeGreaterThan(0);
    for (const g of goals) {
      expect($(g, '[data-field=text]').textContent).not.toBe('');
      expect($(g, '[data-field=progress]').textContent).not.toBe('');
    }
    button.click();
    expect(($(root, '[data-panel=goals]') as HTMLDetailsElement).open).toBe(true);
    click(root, '[data-scene] [data-action=wait]');
    expect(($(root, '[data-panel=goals]') as HTMLDetailsElement).open).toBe(true);
  });

  // @spec UI-WEEK-025
  it('counts the time until promotion opens in the level’s turns', () => {
    const { root } = makeApp({ run: promoted(1), deps: steady });
    // The senior manager's first month: its first review is six months off and reviews come every six months.
    expect(text(root, '[data-part=promotion-status]')).toBe('Promotion opens in 18 months');
  });

  // @spec UI-WEEK-017, UI-WEEK-025
  it('puts the promotion behind an up-arrow with a short status, the full line in its panel and tooltip', () => {
    const r = playing();
    const at = (toward: Run['towardPromotion']) => {
      const root = makeApp({ run: { ...r, towardPromotion: toward } }).root;
      const panel = root.querySelector<HTMLElement>('header .status-row details[data-panel=promotion]');
      if (!panel) return null;
      const button = $(panel, ':scope > summary');
      expect(button.querySelector('svg[data-icon=promotion]')).not.toBeNull();
      expect(button.getAttribute('title')).toBe(text(panel, '[data-field=promotion]'));
      return text(button, '[data-part=promotion-status]');
    };
    // Week 0 of the line manager: the first review is 13 weeks off and reviews come every 13 weeks.
    expect(at(null)).toBe('Promotion opens in 39 weeks');
    expect(at({ kind: 'notOpenYet', reviews: 2 })).toBe('Promotion opens in 26 weeks');
    expect(at({ kind: 'notOpenYet', reviews: 1 })).toBe('Promotion opens in 13 weeks');
    expect(at({ kind: 'oneMore', reviewsLeft: 2 })).toBe('Promotion after 1 more strong review');
    expect(at({ kind: 'twoInARow', reviewsLeft: 3 })).toBe('Promotion after 2 strong reviews in a row');
    expect(at({ kind: 'outOfTime' })).toBe('Too few reviews left for promotion');
    expect(at({ kind: 'ended' })).toBeNull();
    expect(at({ kind: 'promoted' })).toBeNull();
  });

  // @spec UI-LAYOUT-011
  it('keeps one header panel open at a time among habits, How to play, goals and promotion', () => {
    const { root } = makeApp({ run: playing() });
    const names = ['habits', 'help', 'goals', 'promotion'];
    for (const name of names) {
      $(root, `[data-panel=${name}] > summary`).click();
      expect(names.filter((n) => ($(root, `[data-panel=${n}]`) as HTMLDetailsElement).open)).toEqual([name]);
    }
  });

  // @spec UI-LINE-020
  it('puts the line manager’s projects on one timeline, each with its forecast', () => {
    const r = endWeeks(playing(), 3);
    const { root } = makeApp({ run: r });
    const cards = $$(root, '[data-panel=projects] [data-project]');
    expect(cards.length).toBeGreaterThan(0);
    const week = r.sim.week;
    const ranges = new Set<string>();
    for (const card of cards) {
      expect(card.querySelector('progress')).toBeNull();
      const t = $(card, 'svg[data-part=timeline]');
      expect(t.getAttribute('aria-hidden')).toBe('true');
      ranges.add(`${t.getAttribute('data-from')}-${t.getAttribute('data-to')}`);
      const p = r.sim.projects[card.dataset.project!]!;
      expect($(t, '[data-part=today]').getAttribute('data-week')).toBe(String(week));
      // the plan runs from the start to the end of the deadline week, ten units a week, filled to the share done
      const from = Number(t.getAttribute('data-from'));
      const plan = $(t, '[data-part=plan]');
      expect(Number(plan.getAttribute('x'))).toBe((p.startWeek - from) * 10);
      expect(Number(plan.getAttribute('width'))).toBe((p.deadlineWeek + 1 - p.startWeek) * 10);
      expect(Number($(t, '[data-part=done]').getAttribute('width'))).toBeCloseTo(Math.min(1, p.progress / p.scope) * (p.deadlineWeek + 1 - p.startWeek) * 10);
      const land = forecastWeek(p, week);
      expect(t.getAttribute('data-land')).toBe(land === null ? null : String(land));
      expect(card.querySelector('[data-field=forecast]')?.textContent ?? null).toBe(forecastWords(p, week));
      expect(t.querySelector('[data-part=late]') !== null).toBe(land !== null && land > p.deadlineWeek);
    }
    // one axis for every card
    expect(ranges.size).toBe(1);
  });

  // @spec UI-LINE-020
  it('forecasts a project late exactly when the game calls it behind or overdue', () => {
    // Against the game's own lists of projects behind schedule and overdue, without drawing the screen; the card's
    // schedule word comes from the same lists, and the timeline test checks the card shows this forecast.
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let r = step(run(seed), { kind: 'wait' });
      for (let w = 0; w < 12 && r.phase === 'week'; w++) {
        const troubled = new Set([...behindScheduleProjects(r.sim), ...overdueProjects(r.sim)].map((p) => p.id));
        for (const p of Object.values(r.sim.projects).filter((x) => x.status === 'active')) {
          const land = forecastWeek(p, r.sim.week);
          if (land === null) continue;
          expect(land > p.deadlineWeek, `${p.name} week ${r.sim.week}: lands ${land}, due ${p.deadlineWeek}`).toBe(troubled.has(p.id));
          checked++;
        }
        r = endWeeks(r, 1);
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  // @spec UI-LINE-020
  it('words the forecast in weeks counted from 1, and has none before a project has a pace', () => {
    const p = { progress: 30, scope: 100, startWeek: 0, deadlineWeek: 9 };
    // 30 in 3 weeks: 10 a week, 10 weeks for the scope, landing in game week 10, one past the deadline
    expect(forecastWeek(p, 3)).toBe(10);
    expect(forecastWords(p, 3)).toBe('on pace for week 11, 1 week late');
    expect(forecastWords({ ...p, progress: 60 }, 3)).toBe('on pace for week 6, 4 weeks to spare');
    // landing in the deadline week, neither late nor with any to spare
    expect(forecastWords({ ...p, progress: 100 / 3 }, 3)).toBe('on pace for week 10');
    expect(forecastWords({ ...p, progress: 100 * 3 / 8 }, 3)).toBe('on pace for week 9, 1 week to spare');
    expect(forecastWords({ ...p, progress: 15 }, 3)).toBe('on pace for week 21, 11 weeks late');
    expect(forecastWeek({ ...p, progress: 0 }, 3)).toBeNull();
    expect(forecastWeek(p, 0)).toBeNull();
    // never before the current week
    expect(forecastWeek({ ...p, progress: 99 }, 3)).toBe(4);
    expect(forecastWeek({ ...p, progress: 100 }, 3)).toBe(3);
    const range = timelineRange([p, { ...p, startWeek: 2, deadlineWeek: 12, progress: 1 }], 3);
    expect(range.from).toBe(0);
    expect(range.to).toBe(2 + Math.ceil(100 / 1) + 1);
  });

  // @spec UI-VP-020
  it('puts the VP’s divisions’ projects on one timeline and the company priority on its own, forecast in quarters', () => {
    const vp = promoted(3);
    let lines = 0;
    // turns, not weeks: a quarter each, inside the first review period
    for (const quarters of [0, 1]) {
      const r = endWeeks(vp, quarters, steady);
      expect(r.phase).toBe('week');
      lines += timelinesIn(r, makeApp({ run: r, deps: steady }).root, '[data-panel=divisions] [data-project]', (el) => el.dataset.project!, 'quarter');
    }
    expect(lines).toBeGreaterThan(0);
    // a priority set, as the planning moment would set it
    const r = structuredClone(vp);
    const level = r.level as VpState;
    const p = Object.values(r.sim.projects).find((x) => level.divisionIds.includes(x.teamId) && x.status === 'active')!;
    level.priority = { projectId: p.id, divisionId: p.teamId, stake: 2, week: r.sim.week, spreadSlow: 0 };
    const root = makeApp({ run: r, deps: steady }).root;
    expect(timelinesIn(r, root, '[data-panel=plan] [data-priority]', (el) => el.dataset.priority!, 'quarter')).toBe(1);
    // nothing draws a bare progress bar any more
    expect(root.querySelector('progress')).toBeNull();
  });

  /** Each project line or card in `selector` has a timeline on one axis, no progress bar, and its forecast in the turn's words. */
  const timelinesIn = (r: Run, root: ParentNode, selector: string, idOf: (el: HTMLElement) => string, turn: 'month' | 'quarter') => {
    const items = $$(root, selector);
    const ranges = new Set<string>();
    for (const item of items) {
      expect(item.querySelector('progress')).toBeNull();
      const t = $(item, ':scope > .burndown-fold > summary > svg[data-part=timeline]');
      expect(t.getAttribute('aria-hidden')).toBe('true');
      ranges.add(`${t.getAttribute('data-from')}-${t.getAttribute('data-to')}`);
      const p = r.sim.projects[idOf(item)]!;
      const shownPct = Number(/(\d+)% done/.exec(item.querySelector('[data-field=progress]')?.textContent ?? '')?.[1] ?? NaN);
      const land = t.getAttribute('data-land');
      const words = item.querySelector('[data-field=forecast]')?.textContent ?? null;
      if (land === null) expect(words).toBeNull();
      else if (!Number.isNaN(shownPct)) {
        const n = Math.floor((Number(land) - r.levelStartWeek) / (turn === 'month' ? 4 : 13)) + 1;
        expect(words).toMatch(new RegExp(`^on pace for ${turn} ${n}(, \\d+ weeks? (late|to spare))?$`));
        expect(words!.endsWith('late')).toBe(t.getAttribute('data-late') === 'true');
        expect(t.getAttribute('data-late') === 'true').toBe(text(item, '[data-field=schedule]') !== 'on schedule');
      }
      expect(Number($(t, '[data-part=plan]').getAttribute('width'))).toBe((p.deadlineWeek + 1 - p.startWeek) * 10);
    }
    if (items.length) expect(ranges.size, `${selector} share one axis`).toBe(1);
    return items.length;
  };

  // @spec UI-SENIOR-023
  it('puts every senior manager team’s projects on one timeline, forecast in months', () => {
    let seen = 0;
    // turns, not weeks: a month each, inside the first review period
    for (const months of [0, 1, 2, 3, 4]) {
      const r = endWeeks(promoted(1), months, steady);
      expect(r.phase).toBe('week');
      const { root } = makeApp({ run: r, deps: steady });
      seen += timelinesIn(r, root, '[data-panel=teams] [data-project]', (el) => el.dataset.project!, 'month');
    }
    expect(seen).toBeGreaterThan(3);
  });

  // @spec UI-DIR-023
  it('puts the director’s bets on one timeline and the groups’ projects on another, forecast in quarters', () => {
    let groups = 0;
    // turns, not weeks: a quarter each, inside the first review period
    for (const quarters of [0, 1]) {
      const r = endWeeks(promoted(2), quarters, steady);
      expect(r.phase).toBe('week');
      groups += timelinesIn(r, makeApp({ run: r, deps: steady }).root, '[data-panel=groups] [data-project]', (el) => el.dataset.project!, 'quarter');
    }
    expect(groups).toBeGreaterThan(0);
    // two funded bets, as the bets moment would fund them, on their own axis
    const r = structuredClone(endWeeks(promoted(2), 1, steady));
    const level = r.level as DirectorState;
    const active = Object.values(r.sim.projects).filter((x) => level.groupIds.includes(x.teamId) && x.status === 'active').slice(0, 2);
    expect(active.length).toBe(2);
    level.bets = active.map((p) => ({ projectId: p.id, groupId: p.teamId, landing: 6, failing: 9, peerId: level.peerIds[0]! }));
    expect(timelinesIn(r, makeApp({ run: r, deps: steady }).root, '[data-panel=bets] [data-bet]', (el) => el.dataset.bet!, 'quarter')).toBe(2);
  });

  // @spec UI-SENIOR-023, UI-DIR-023
  it('words a forecast in the level’s turns, the lateness in weeks', () => {
    const p = { progress: 30, scope: 100, startWeek: 20, deadlineWeek: 29 };
    expect(forecastTurnWords(p, 23, { name: 'month', weeks: 4, levelStartWeek: 16 })).toBe('on pace for month 4, 1 week late');
    expect(forecastTurnWords({ ...p, progress: 60 }, 23, { name: 'quarter', weeks: 13, levelStartWeek: 16 })).toBe('on pace for quarter 1, 4 weeks to spare');
    expect(forecastTurnWords({ ...p, progress: 0 }, 23, { name: 'month', weeks: 4, levelStartWeek: 16 })).toBeNull();
  });

  // @spec UI-LAYOUT-006
  it('keeps each column’s scroll position across a redraw', () => {
    const { root } = makeApp({ run: playing(), attach: true });
    $(root, '[data-column=scene]').scrollTop = 120;
    $(root, '[data-column=lead]').scrollTop = 40;
    const habit = $(root, '[data-habit=ceremonies]') as unknown as HTMLSelectElement;
    habit.value = 'light';
    habit.dispatchEvent(new Event('change', { bubbles: true }));
    expect($(root, '[data-column=scene]').scrollTop).toBe(120);
    expect($(root, '[data-column=lead]').scrollTop).toBe(40);
  });
});

describe('the line manager’s team strip', () => {
  const playing = () => step(run(5), { kind: 'wait' });
  const chip = (root: ParentNode, id: string) => $(root, `[data-chip="${id}"]`) as HTMLDetailsElement;
  const press = (root: ParentNode, id: string) => $(chip(root, id), ':scope > summary').click();

  // @spec UI-LINE-016, UI-HELP-002
  it('shows a chip per engineer with their face, name and mood in words, and restless when they are', () => {
    const r = structuredClone(playing());
    const ids = Object.keys(r.sim.people).sort();
    const { root } = makeApp({ run: r });
    const strip = $(root, '[data-panel=team]');
    expect(text(strip, 'h2')).toBe('Your team');
    expect(text(strip, '[data-part=help]')).toBe('Words are your read on each person. Wants appear after a 1:1.');
    expect($$(strip, '[data-chip]').map((c) => c.dataset.chip)).toEqual(ids);
    for (const id of ids) {
      const p = r.sim.people[id]!;
      const summary = $(chip(root, id), ':scope > summary');
      expect(summary.querySelector('svg[data-face]')).not.toBeNull();
      expect(text(summary, '[data-part=chip-name]')).toBe(p.name);
      const card = $(chip(root, id), '[data-person]');
      expect(text(summary, '[data-part=chip-mood]')).toBe(`${text(card, '[data-field=motivation]')} · ${text(card, '[data-field=stress]')}`);
      expect(summary.querySelector('[data-part=chip-restless]')).toBeNull();
    }
    expect(BAND_WORDS.motivation).toContain(text(chip(root, ids[0]!), '[data-field=motivation]'));
  });

  // @spec UI-LINE-016
  it('marks a restless engineer’s chip', () => {
    const r = structuredClone(playing());
    const id = Object.keys(r.sim.people).sort()[1]!;
    r.sim.people[id]!.restlessSince = r.sim.week;
    const { root } = makeApp({ run: r });
    expect(text(chip(root, id), '[data-part=chip-restless]')).toBe('restless');
    expect($$(root, '[data-part=chip-restless]').length).toBe(1);
  });

  // @spec UI-LINE-001, UI-LINE-017, UI-LINE-019
  it('opens an engineer’s card from their chip, one at a time, and keeps it open across a redraw', () => {
    const r = playing();
    const ids = Object.keys(r.sim.people).sort();
    const { root } = makeApp({ run: r });
    expect($$(root, '[data-chip]').every((c) => !(c as HTMLDetailsElement).open)).toBe(true);
    press(root, ids[0]!);
    expect(chip(root, ids[0]!).open).toBe(true);
    expect($(chip(root, ids[0]!), '[data-part=menu-body] [data-person]').dataset.person).toBe(ids[0]);
    press(root, ids[1]!);
    expect(chip(root, ids[0]!).open).toBe(false);
    expect(chip(root, ids[1]!).open).toBe(true);
    click(root, '[data-scene] [data-action=wait]');
    expect(chip(root, ids[1]!).open).toBe(true);
    press(root, ids[1]!);
    expect(chip(root, ids[1]!).open).toBe(false);
    // A new page opens with none.
    expect($$(makeApp({ run: r }).root, '[data-chip]').every((c) => !(c as HTMLDetailsElement).open)).toBe(true);
  });

  // @spec UI-LINE-018
  it('closes an open card on Escape and returns focus to its chip', () => {
    const r = playing();
    const id = Object.keys(r.sim.people).sort()[2]!;
    const { root } = makeApp({ run: r, attach: true });
    press(root, id);
    $(chip(root, id), '[data-part=menu-body]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(chip(root, id).open).toBe(false);
    expect(document.activeElement).toBe($(chip(root, id), ':scope > summary'));
  });
});

describe('the senior manager’s managers strip', () => {
  const chip = (root: ParentNode, id: string) => $(root, `[data-chip="${id}"]`) as HTMLDetailsElement;
  const press = (root: ParentNode, id: string) => $(chip(root, id), ':scope > summary').click();

  // @spec UI-LAYOUT-013, UI-LAYOUT-014, UI-SENIOR-019
  it('leads with the teams and their projects beside the scene, and the managers as a strip below', () => {
    const { root } = makeApp({ run: promoted(1), deps: steady });
    expect($$(root, '[data-screen=week] [data-column]').map((c) => c.dataset.column)).toEqual(['lead', 'scene', 'strip']);
    expect($$(root, '[data-column=lead] > [data-panel]').map((p) => p.dataset.panel)).toEqual(['teams']);
    expect(text(root, '[data-panel=teams] h2')).toBe('Your teams');
    expect($(root, '[data-column=strip] [data-panel=managers]')).toBeTruthy();
    expect(root.querySelector('[data-column=side]')).toBeNull();
  });

  // @spec UI-SENIOR-017
  it('shows a chip per manager with their face, name and mood in words, and restless when they are', () => {
    const r = structuredClone(promoted(1));
    const { root } = makeApp({ run: r, deps: steady });
    expect(text(root, '[data-panel=managers] h2')).toBe('Your managers');
    const ids = $$(root, '[data-panel=managers] [data-manager]').map((c) => c.dataset.manager!);
    expect($$(root, '[data-panel=managers] [data-chip]').map((c) => c.dataset.chip)).toEqual(ids);
    for (const id of ids) {
      const summary = $(chip(root, id), ':scope > summary');
      const card = $(chip(root, id), '[data-manager]');
      expect(summary.querySelector('svg[data-face]')).not.toBeNull();
      expect(text(summary, '[data-part=chip-name]')).toBe(text(card, '[data-field=name]'));
      expect(text(summary, '[data-part=chip-mood]')).toBe(`${text(card, '[data-field=motivation]')} · ${text(card, '[data-field=stress]')}`);
    }
    r.sim.people[ids[0]!]!.restlessSince = r.sim.week;
    expect(text(chip(makeApp({ run: r, deps: steady }).root, ids[0]!), '[data-part=chip-restless]')).toBe('restless');
  });

  // @spec UI-SENIOR-018
  it('opens a manager’s card from their chip, one at a time, kept across a redraw and closed on Escape', () => {
    const { root } = makeApp({ run: promoted(1), deps: steady, attach: true });
    const ids = $$(root, '[data-panel=managers] [data-chip]').map((c) => c.dataset.chip!);
    expect(ids.length).toBeGreaterThan(1);
    press(root, ids[0]!);
    press(root, ids[1]!);
    expect(chip(root, ids[0]!).open).toBe(false);
    expect(chip(root, ids[1]!).open).toBe(true);
    click(root, '[data-action=start-week]');
    expect(chip(root, ids[1]!).open).toBe(true);
    $(chip(root, ids[1]!), '[data-part=menu-body]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(chip(root, ids[1]!).open).toBe(false);
    expect(document.activeElement).toBe($(chip(root, ids[1]!), ':scope > summary'));
  });
});

describe('the director’s and VP’s strips', () => {
  const chip = (root: ParentNode, id: string) => $(root, `[data-chip="${id}"]`) as HTMLDetailsElement;
  const press = (root: ParentNode, id: string) => $(chip(root, id), ':scope > summary').click();

  // @spec UI-DIR-024, UI-VP-019
  it('shows a chip per leader with their face, name and mood, opening their card', () => {
    for (const [r, panel, attr] of [[promoted(2), 'senior-managers', 'seniorManager'], [promoted(3), 'directors', 'director']] as const) {
      const { root } = makeApp({ run: r, deps: steady });
      const cards = $$(root, `[data-panel=${panel}] [data-chip]`);
      expect(cards.length).toBeGreaterThan(1);
      for (const c of cards) {
        const card = $(c, '[data-part=menu-body] > article');
        expect(card.dataset[attr]).toBe(c.dataset.chip);
        expect(text(c, '[data-part=chip-name]')).toBe(text(card, '[data-field=name]'));
        expect(text(c, '[data-part=chip-mood]')).toBe(`${text(card, '[data-field=motivation]')} · ${text(card, '[data-field=stress]')}`);
        expect(c.querySelector(':scope > summary svg[data-face]')).not.toBeNull();
      }
    }
  });

  // @spec UI-DIR-004, UI-VP-003, UI-DIR-021
  it('shows a chip per person above or beside the player with their role and trust, opening their card one at a time', () => {
    for (const [r, panel] of [[promoted(2), 'upward'], [promoted(3), 'leadership']] as const) {
      const { root } = makeApp({ run: r, deps: steady, attach: true });
      const ids = $$(root, `[data-panel=${panel}] [data-chip]`).map((c) => c.dataset.chip!);
      expect(ids).toHaveLength(3);
      for (const id of ids) {
        const card = $(chip(root, id), '[data-outsider]');
        expect(text(chip(root, id), '[data-part=chip-mood]')).toBe(`${text(card, '[data-field=role]')} · ${text(card, '[data-field=trust]')}`);
        expect($(chip(root, id), ':scope > summary svg[data-face]').getAttribute('data-brows')).toBe('relaxed');
      }
      press(root, ids[0]!);
      press(root, ids[1]!);
      expect(chip(root, ids[0]!).open).toBe(false);
      expect(chip(root, ids[1]!).open).toBe(true);
      $(chip(root, ids[1]!), '[data-part=menu-body]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(chip(root, ids[1]!).open).toBe(false);
      expect(document.activeElement).toBe($(chip(root, ids[1]!), ':scope > summary'));
      // A new page opens with none.
      expect($$(makeApp({ run: r, deps: steady }).root, `[data-panel=${panel}] [data-chip]`).every((c) => !(c as HTMLDetailsElement).open)).toBe(true);
    }
  });
});

describe('faces that move', () => {
  const draw = (...faces: SVGSVGElement[]) => {
    const root = document.createElement('div');
    root.append(...faces);
    return root;
  };
  const ada = (mouth: number, stress: number) => face({ id: 'p1', name: 'Ada' }, { mouth, stress });
  const reaction = (root: ParentNode) => [...root.querySelectorAll('svg[data-face]')].map((f) => f.getAttribute('data-react'));

  // @spec UI-FACE-008
  it('marks a face reacting for the better or the worse by its mouth less its stress, and none on first drawing', () => {
    const memory: FaceMemory = new Map();
    const first = draw(ada(2, 1));
    reactFaces(first, memory);
    expect(reaction(first)).toEqual([null]);
    const same = draw(ada(2, 1));
    reactFaces(same, memory);
    expect(reaction(same)).toEqual([null]);
    const happier = draw(ada(3, 1));
    reactFaces(happier, memory);
    expect(reaction(happier)).toEqual(['better']);
    const strained = draw(ada(3, 3));
    reactFaces(strained, memory);
    expect(reaction(strained)).toEqual(['worse']);
    const evened = draw(ada(4, 4));
    reactFaces(evened, memory);
    expect(reaction(evened)).toEqual([null]);
  });

  // @spec UI-FACE-008
  it('marks every face of the same person on the screen, as a chip and a card show it twice', () => {
    const memory: FaceMemory = new Map();
    reactFaces(draw(ada(2, 1), ada(2, 1)), memory);
    const after = draw(ada(1, 1), ada(1, 1), face({ id: 'p2', name: 'Ben' }, { mouth: 2, stress: 2 }));
    reactFaces(after, memory);
    expect(reaction(after)).toEqual(['worse', 'worse', null]);
  });

  // @spec UI-FACE-009
  it('moves a reacting face’s mouth from its old shape to its new one where paths can be animated', () => {
    const memory: FaceMemory = new Map();
    reactFaces(draw(ada(2, 1)), memory);
    const old = ada(2, 1).querySelector('[data-part=mouth]')!.getAttribute('d')!;
    const shapes: string[] = [];
    const css = globalThis.CSS;
    const raf = globalThis.requestAnimationFrame;
    vi.stubGlobal('CSS', { ...css, supports: () => true });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      shapes.push(mouth.style.getPropertyValue('d'));
      cb(0);
      return 0;
    });
    const happier = draw(ada(4, 1));
    const mouth = happier.querySelector('[data-part=mouth]') as SVGElement;
    try {
      reactFaces(happier, memory);
    } finally {
      vi.stubGlobal('CSS', css);
      vi.stubGlobal('requestAnimationFrame', raf);
    }
    expect(shapes[0]).toBe(`path("${old}")`);
    expect(mouth.style.getPropertyValue('d')).toBe(`path("${mouth.getAttribute('d')}")`);
    // Where paths cannot be animated, nothing is set.
    vi.stubGlobal('CSS', { ...css, supports: () => false });
    const plain = draw(ada(1, 1));
    try {
      reactFaces(plain, memory);
    } finally {
      vi.stubGlobal('CSS', css);
    }
    expect((plain.querySelector('[data-part=mouth]') as SVGElement).style.getPropertyValue('d')).toBe('');
  });

  // @spec UI-FACE-010
  it('gives each face two eyes that blink, on one of five timings chosen from the person', () => {
    const f = face({ id: 'p1', name: 'Ada' }, { mouth: 2 });
    expect(f.querySelectorAll('.eye')).toHaveLength(2);
    const timing = f.getAttribute('data-blink');
    expect(['0', '1', '2', '3', '4']).toContain(timing);
    expect(face({ id: 'p1', name: 'Ada' }, { mouth: 0, stress: 4 }).getAttribute('data-blink')).toBe(timing);
    const timings = new Set(['Ada', 'Ben', 'Carmen', 'Dario', 'Eun-ji', 'Farah', 'Gus', 'Hana'].map((name, i) => face({ id: `p${i}`, name }, { mouth: 2 }).getAttribute('data-blink')));
    expect(timings.size).toBeGreaterThan(2);
  });

  // @spec UI-FACE-013
  it('remembers expressions only on the page: a new page draws every face without a reaction', () => {
    const r = step(run(5), { kind: 'wait' });
    const { root } = makeApp({ run: r });
    expect($$(root, 'svg[data-face][data-react]')).toHaveLength(0);
    const again = makeApp({ run: endWeeks(r, 3) }).root;
    expect($$(again, 'svg[data-face][data-react]')).toHaveLength(0);
  });

  // @spec UI-FACE-008
  it('reacts on the faces whose bands a choice moved, after the redraw', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = step(run(seed), { kind: 'wait' });
      const { root } = makeApp({ run: r });
      const before = new Map($$(root, '[data-panel=team] [data-chip] > summary svg[data-face]').map((f) => [f.getAttribute('data-face')!, `${f.getAttribute('data-mood')}/${f.getAttribute('data-stress')}`]));
      const choice = root.querySelector<HTMLElement>('[data-scene] [data-choice]');
      if (!choice) continue;
      choice.click();
      const after = $$(root, '[data-panel=team] [data-chip] > summary svg[data-face]');
      const moved = after.filter((f) => before.has(f.getAttribute('data-face')!) && before.get(f.getAttribute('data-face')!) !== `${f.getAttribute('data-mood')}/${f.getAttribute('data-stress')}`);
      if (!moved.length) continue;
      for (const f of after) expect(f.hasAttribute('data-react')).toBe(moved.includes(f));
      return;
    }
    throw new Error('no seed has a choice that moves a band');
  });
});

describe('the header in groups', () => {
  // @spec UI-LAYOUT-015
  it('groups the header: when, your career, you, then help and saving', () => {
    const { root } = makeApp({ run: step(run(5), { kind: 'wait' }) });
    const groups = $$(root, 'header .status-row > .status-group');
    expect(groups.map((g) => [g.dataset.group, g.getAttribute('role'), g.getAttribute('aria-label')])).toEqual([
      ['when', 'group', 'When'], ['career', 'group', 'Your career'], ['you', 'group', 'You'], ['tools', 'group', 'Help and saving'],
    ]);
    const inGroup = (g: string, sel: string) => expect($(root, `[data-group=${g}]`).querySelector(sel), `${sel} in ${g}`).not.toBeNull();
    inGroup('when', '.week-number');
    inGroup('when', '[data-panel=days]');
    inGroup('career', '[data-part=review]');
    inGroup('career', '[data-panel=promotion]');
    for (const sel of ['[data-part=energy]', '[data-part=reputation]', '[data-panel=goals]', '[data-panel=habits]']) inGroup('you', sel);
    inGroup('tools', '[data-panel=help]');
    inGroup('tools', '[data-panel=save]');
  });
});

describe('a project’s burndown', () => {
  const playing = (seed = 5) => endWeeks(step(run(seed), { kind: 'wait' }), 4);

  // @spec UI-WEEK-033
  it('opens from the project’s timeline, closed at first and kept open across redraws', () => {
    const r = playing();
    const { root } = makeApp({ run: r });
    const id = $$(root, '[data-panel=projects] [data-project]')[0]!.dataset.project!;
    const fold = $(root, `[data-burndown="${id}"]`) as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    const summary = $(fold, ':scope > summary');
    expect($(summary, 'svg[data-part=timeline]')).toBeTruthy();
    expect(text(summary, '.visually-hidden')).toBe(`Burndown of ${r.sim.projects[id]!.name}`);
    // a cue in sight that it opens, hidden from assistive technology, which hears the button's name
    const cue = $(summary, '[data-part=burndown-cue]');
    expect(cue.getAttribute('aria-hidden')).toBe('true');
    expect(cue.querySelector('svg[data-icon=burndown]')).not.toBeNull();
    expect(cue.textContent).toBe('Burndown');
    fold.open = true;
    fold.dispatchEvent(new Event('toggle'));
    // any redraw: closing the recap, or letting the moment wait
    click(root, root.querySelector('[data-action=close-recap]') ? '[data-action=close-recap]' : '[data-scene] [data-action=wait]');
    expect(($(root, `[data-burndown="${id}"]`) as HTMLDetailsElement).open).toBe(true);
  });

  // @spec UI-WEEK-033
  it('draws the plan, what happened from the loop’s record, and the forecast, named in one sentence', () => {
    const r = playing();
    const { root } = makeApp({ run: r });
    for (const card of $$(root, '[data-panel=projects] [data-project]')) {
      const id = card.dataset.project!;
      const p = r.sim.projects[id]!;
      const chart = $(card, 'svg[data-part=burndown]');
      expect(chart.getAttribute('role')).toBe('img');
      const done = Math.floor((Math.min(p.progress, p.scope) / p.scope) * 100);
      const forecast = forecastWords(p, r.sim.week);
      expect(chart.getAttribute('aria-label')).toBe(`Burndown of ${p.name}: ${100 - done}% of its scope left in week ${r.sim.week + 1}; the plan reaches none by the end of week ${p.deadlineWeek + 1}${forecast ? `; ${forecast}` : ''}.`);
      // one point for each turn recorded before now, then now
      const before = r.progressLog[id]!.filter((x) => x.week < r.sim.week).length;
      expect(Number($(chart, '[data-part=actual]').getAttribute('data-points'))).toBe(before + 1);
      expect(before).toBeGreaterThan(0);
      expect($(chart, '[data-part=plan]').getAttribute('points')!.split(' ')).toHaveLength(2);
      const land = forecastWeek(p, r.sim.week);
      const line = chart.querySelector('[data-part=forecast]');
      expect(line !== null).toBe(land !== null && p.progress < p.scope);
      if (line) expect(line.getAttribute('data-late')).toBe(String(land! > p.deadlineWeek));
      expect(text(card, '[data-field=burndown-caption]')).toMatch(/^Scope left, week \d+ to week \d+\. Dashed: the plan\. Solid: so far\.( Dotted: at this pace\.)?$/);
    }
  });

  // @spec UI-WEEK-033
  it('puts the line where the record says: the scope left at each turn, falling as work is done', () => {
    const p = { name: 'Atlas', progress: 60, scope: 100, startWeek: 0, deadlineWeek: 9 };
    const log = [
      { week: 0, progress: 0, scope: 100, done: false },
      { week: 1, progress: 20, scope: 100, done: false },
      { week: 2, progress: 30, scope: 100, done: false },
      { week: 3, progress: 50, scope: 100, done: false },
    ];
    expect(burndownPoints(p, log, 3)).toEqual([{ week: 0, left: 100 }, { week: 1, left: 80 }, { week: 2, left: 70 }, { week: 3, left: 40 }]);
    const { chart, caption } = burndown(p, log, 3, 4, 'on pace for week 5', (w) => `week ${w + 1}`);
    const ys = $(chart, '[data-part=actual]').getAttribute('points')!.split(' ').map((xy) => Number(xy.split(',')[1]));
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(caption).toBe('Scope left, week 1 to week 10. Dashed: the plan. Solid: so far. Dotted: at this pace.');
    // a finished project has nothing left to forecast
    expect(burndown({ ...p, progress: 100 }, log, 3, 3, 'on pace for week 4', (w) => `week ${w + 1}`).chart.querySelector('[data-part=forecast]')).toBeNull();
  });

  // @spec UI-WEEK-033
  it('opens a burndown from every level’s timelines', () => {
    for (const [times, selector] of [[1, '[data-panel=teams] [data-project]'], [2, '[data-panel=groups] [data-project]'], [3, '[data-panel=divisions] [data-project]']] as const) {
      const r = promoted(times);
      const { root } = makeApp({ run: r, deps: steady });
      const lines = $$(root, selector);
      expect(lines.length, selector).toBeGreaterThan(0);
      for (const line of lines) {
        const fold = $(line, ':scope > [data-burndown]');
        expect(fold.dataset.burndown).toBe(line.dataset.project);
        expect($(fold, 'svg[data-part=burndown]').getAttribute('aria-label')).toMatch(new RegExp(`^Burndown of .+ in (month|quarter) \\d+;`));
      }
    }
  });
});

describe('the career in pictures', () => {
  /** A run promoted twice, then managed out at the director level. */
  const managedOutAsDirector = () => {
    let r = promoted(2);
    const out: Dependencies = { levels: all.levels, review: stubReview('managedOut').review };
    r = endWeeks(r, 200, out);
    return step(r, { kind: 'acknowledge' }, out);
  };

  // @spec UI-END-005
  it('draws the levels climbed as steps, the last marked with the ending', () => {
    const r = managedOutAsDirector();
    expect(r.phase).toBe('ended');
    const { root } = makeApp({ run: r, deps: all });
    const ladder = $(root, '[data-part=career-ladder]');
    expect(ladder.getAttribute('aria-hidden')).toBe('true');
    const steps = $$(ladder, ':scope > li');
    expect(steps.map((s) => s.dataset.level)).toEqual(['line-manager', 'senior-manager', 'director']);
    expect(steps.map((s) => s.dataset.step)).toEqual(['0', '1', '2']);
    expect(steps.map((s) => $(s, 'svg').getAttribute('data-icon'))).toEqual(['promotion', 'promotion', 'door']);
    expect(steps.at(-1)!.dataset.ending).toBe('managedOut');
    expect(steps.filter((s) => s.hasAttribute('data-current'))).toHaveLength(1);
    const [lm, sm] = r.earlierLevels;
    expect(steps.map((s) => text(s, 'span'))).toEqual([
      timeWords(lm!.endWeek, 'week'),
      timeWords(sm!.endWeek - lm!.endWeek, 'month'),
      timeWords(r.sim.week - r.levelStartWeek, 'quarter'),
    ]);
  });

  // @spec UI-END-002, UI-END-006
  it('puts each level’s part under a heading with its time, each line with its icon', () => {
    const r = managedOutAsDirector();
    const { root } = makeApp({ run: r, deps: all });
    const career = $(root, '[data-part=career]');
    expect($$(career, '[data-career-level] > h3').map((x) => x.textContent)).toEqual($$(root, '[data-part=career-ladder] > li').map((s) => `${text(s, 'strong')} · ${text(s, 'span')}`));
    const iconOf = (field: string) => $(career, `li:has([data-field="${field}"]) > svg`).getAttribute('data-icon');
    expect(iconOf('weeks')).toBe('calendar');
    expect(iconOf('ratings')).toBe('review');
    expect(iconOf('shipped')).toBe('check');
    expect(iconOf('joined')).toBe('plus');
    expect(iconOf('left')).toBe('door');
    expect(iconOf('months')).toBe('hourglass');
    expect(iconOf('managers-joined')).toBe('plus');
    expect(iconOf('managers-let-go')).toBe('door');
    expect(iconOf('quarters')).toBe('hourglass');
    for (const li of $$(career, 'ul > li')) expect($(li, ':scope > svg').getAttribute('aria-hidden')).toBe('true');
  });

  // @spec UI-END-007
  it('leads with how it ended, the climb and Start a new run, the career beside them, the last week after', () => {
    const r = managedOutAsDirector();
    const { root } = makeApp({ run: r, deps: all });
    const main = $(root, '[data-screen=ended] [data-part=ending]');
    expect($(main, '[data-field=ending]')).toBeTruthy();
    expect($(main, '[data-part=career-ladder]')).toBeTruthy();
    const start = $(main, '[data-action=new-run]');
    expect(start.classList.contains('primary')).toBe(true);
    const career = $(root, '[data-screen=ended] [data-part=career]');
    expect(main.compareDocumentPosition(career) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const recap = root.querySelector('[data-screen=ended] [data-part=recap]');
    if (recap) expect(career.compareDocumentPosition(recap) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // @spec UI-END-008
  it('keeps the career’s empty lines and repeated times out of sight', () => {
    const r = managedOutAsDirector();
    const { root } = makeApp({ run: r, deps: all });
    const career = $(root, '[data-screen=ended] [data-part=career]');
    for (const li of $$(career, 'li')) {
      const value = li.querySelector<HTMLElement>('[data-field]');
      const field = value?.dataset.field ?? '';
      const quiet = value?.textContent === 'nobody' ? 'empty' : field === 'months' || field === 'quarters' ? 'repeat' : undefined;
      expect(li.dataset.quiet, `${field}: ${value?.textContent}`).toBe(quiet);
    }
    expect($$(career, 'li[data-quiet=repeat]')).toHaveLength(2);
  });

  // @spec UI-END-002
  it('says time at a level in its own turns', () => {
    expect(timeWords(13, 'week')).toBe('13 weeks');
    expect(timeWords(1, 'week')).toBe('1 week');
    expect(timeWords(24, 'month')).toBe('6 months');
    expect(timeWords(26, 'quarter')).toBe('2 quarters');
  });
});

describe('the week screen, calm', () => {
  // @spec UI-HELP-002
  it('puts each panel’s help behind an info button beside its heading, closed at first', () => {
    for (const [r, panels] of [
      [step(run(5), { kind: 'wait' }), ['projects', 'team']],
      [promoted(1), ['teams']],
      [promoted(2), ['bets', 'groups', 'upward']],
      [promoted(3), ['plan', 'divisions']],
    ] as const) {
      const { root } = makeApp({ run: r, deps: steady });
      for (const panel of panels) {
        const head = $(root, `[data-panel=${panel}] .panel-head`);
        const title = text(head, 'h2');
        const toggle = $(head, '[data-part=help-toggle]') as HTMLDetailsElement;
        expect(toggle.open, panel).toBe(false);
        expect($(toggle, 'summary').getAttribute('aria-label')).toBe(`About ${title}`);
        expect($(toggle, 'summary svg').getAttribute('data-icon')).toBe('info');
        expect(text(toggle, '[data-part=help]').length).toBeGreaterThan(10);
      }
    }
  });

  // @spec UI-LAYOUT-016
  it('names who leads a team, group or division on its name’s line', () => {
    for (const [n, sel] of [[1, '[data-panel=teams] [data-team]'], [2, '[data-panel=groups] [data-group]'], [3, '[data-panel=divisions] [data-division]']] as const) {
      const { root } = makeApp({ run: promoted(n), deps: steady });
      const cards = $$(root, sel);
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        const head = $(card, ':scope > .card-head');
        expect(head.querySelector('strong')).not.toBeNull();
        const lead = card.querySelector('[data-field=lead]');
        if (lead) expect(lead.parentElement).toBe(head);
      }
    }
  });
});
