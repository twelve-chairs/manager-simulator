// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { directorLevel } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { vpLevel } from '../../src/levels/vp';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import { face } from '../../src/ui/faces';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, $$, CONTENT, click, makeApp, run } from './fixtures';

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

  // @spec UI-LAYOUT-001, UI-LAYOUT-002, UI-LAYOUT-004
  it('puts the people panel, the scene and the other panels in their own columns', () => {
    const { root } = makeApp({ run: playing() });
    const columns = $$(root, '[data-screen=week] [data-column]').map((c) => c.dataset.column);
    expect(columns).toEqual(['people', 'scene', 'side']);
    expect($(root, '[data-column=people] [data-panel=team]')).toBeTruthy();
    expect($(root, '[data-column=scene] [data-scene]')).toBeTruthy();
    expect($(root, '[data-column=scene] [data-action=end-week]')).toBeTruthy();
    expect($(root, '[data-column=side] [data-panel=projects]')).toBeTruthy();
  });

  // @spec UI-LAYOUT-001
  it('puts the director’s senior managers on the left and the people above on the right', () => {
    const { root } = makeApp({ run: promoted(2), deps: steady });
    expect($(root, '[data-column=people] [data-panel=senior-managers]')).toBeTruthy();
    expect($(root, '[data-column=side] [data-panel=upward]')).toBeTruthy();
    expect($(root, '[data-column=side] [data-panel=bets]')).toBeTruthy();
  });

  // @spec UI-LAYOUT-009
  it('lets the people and side columns take keyboard focus', () => {
    const { root } = makeApp({ run: playing() });
    expect($(root, '[data-column=people]').getAttribute('tabindex')).toBe('0');
    expect($(root, '[data-column=side]').getAttribute('tabindex')).toBe('0');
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
      expect($(habits, 'summary').textContent).toContain('Your habits');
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

  // @spec UI-LAYOUT-008
  it('shows each goal in the header as a pill with its text and progress', () => {
    const { root } = makeApp({ run: playing() });
    const goals = $$(root, 'header [data-panel=goals] [data-goal]');
    expect(goals.length).toBeGreaterThan(0);
    for (const g of goals) {
      expect(g.classList.contains('pill')).toBe(true);
      expect($(g, '[data-field=text]').textContent).not.toBe('');
      expect($(g, '[data-field=progress]').textContent).not.toBe('');
    }
  });

  // @spec UI-WEEK-022
  it('shows a progress bar of the same share beside each project’s percentage', () => {
    const r = endWeeks(playing(), 3);
    const { root } = makeApp({ run: r });
    const cards = $$(root, '[data-panel=projects] [data-project]');
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      const pct = Number(/(\d+)% done/.exec($(card, '[data-field=progress]').textContent ?? '')![1]);
      const bar = $(card, 'progress[data-field=progress-bar]') as HTMLProgressElement;
      expect(Number(bar.getAttribute('max'))).toBe(100);
      expect(Number(bar.getAttribute('value'))).toBe(pct);
    }
  });

  // @spec UI-WEEK-022
  it('shows progress bars on the senior manager’s team projects and the director’s bets', () => {
    const senior = makeApp({ run: promoted(1), deps: steady }).root;
    expect(senior.querySelectorAll('[data-panel=managers] [data-project] progress[data-field=progress-bar]').length).toBeGreaterThan(0);
    const director = makeApp({ run: promoted(2), deps: steady }).root;
    expect(director.querySelectorAll('[data-panel=senior-managers] [data-project] progress[data-field=progress-bar]').length).toBeGreaterThan(0);
  });

  // @spec UI-LAYOUT-006
  it('keeps each column’s scroll position across a redraw', () => {
    const { root } = makeApp({ run: playing(), attach: true });
    $(root, '[data-column=side]').scrollTop = 120;
    $(root, '[data-column=people]').scrollTop = 40;
    const habit = $(root, '[data-habit=ceremonies]') as unknown as HTMLSelectElement;
    habit.value = 'light';
    habit.dispatchEvent(new Event('change', { bubbles: true }));
    expect($(root, '[data-column=side]').scrollTop).toBe(120);
    expect($(root, '[data-column=people]').scrollTop).toBe(40);
  });
});
