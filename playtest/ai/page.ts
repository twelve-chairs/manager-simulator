import type { Page } from '@playwright/test';
import type { Action, Screen } from './core';

/** What is on the page now: the screen and scene, and for a decision, the screen as the playtester reads it. */
export interface PageState {
  screen: string;
  scene: string;
  /** For a reaction, a recap or a review: its text, which the playtester reads before its next decision. */
  reading: string;
  decision: Screen | null;
  /** The header's turn word and number, such as "Week 3" or "Quarter 2". */
  turn: string;
  /** The header's promotion and goals panels, as they read open, though they are closed: a player opens them to read them. */
  headerPanels: string;
}

/**
 * Reads the page as text, the way a player sees it; the game's state is never read. Pictures hidden from assistive
 * technology are hidden for the read too: their captions, read alone as text, say nothing the screen's words do not.
 */
// @spec PLAY-AI-002
export function readPage(page: Page): Promise<PageState> {
  return page.evaluate(() => {
    // Everything runs in the page, so the read is defined here rather than beside this function.
    const readNow = (): PageState => {
      const q = (s: string, r: ParentNode = document) => r.querySelector<HTMLElement>(s);
      const qa = (s: string, r: ParentNode = document) => [...r.querySelectorAll<HTMLElement>(s)];
      const words = (el: HTMLElement | null) => (el?.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();
      const screen = q('[data-screen]')?.dataset.screen ?? '';
      const sceneEl = q('[data-scene]');
      const scene = sceneEl?.dataset.scene ?? '';
      const turn = words(q('.week-number')).split(' · ')[0] ?? '';
      const headline = words(q('[data-part=heading]'));
      // What the player reads between decisions: a recap or a review whole, and a reaction's scene, where people answer
      // and bring up what happened before, without the panels around it or its Continue button.
      const reactionText = () => [...(sceneEl?.children ?? [])].filter((c) => c.tagName !== 'BUTTON').map((c) => words(c as HTMLElement)).filter(Boolean).join('\n');
      // @spec PLAY-AI-025
      // The header's promotion and goals panels, as they read open: their headings, lines and list items.
      const headerPanels = ['promotion', 'goals']
        .map((id) => q(`header.status [data-panel=${id}]`))
        .filter((p): p is HTMLElement => p !== null)
        .map((p) => qa('h2, h3, p, li', p).map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'))
        .filter(Boolean)
        .join('\n\n');
      let reading = '';
      if (scene === 'recap' || screen === 'review') reading = words(q('[data-screen]'));
      else if (scene === 'reaction') reading = `After your choice:\n${reactionText()}`;
      // The habits a player can set: each control once, with its options.
      const seen = new Set<string>();
      const habits = qa('select[data-habit]').flatMap((s) => {
        const id = s.dataset.habit!;
        if (seen.has(id)) return [];
        seen.add(id);
        const select = s as unknown as HTMLSelectElement;
        return [{ id, label: (s.closest('label')?.querySelector('.habit-name')?.textContent ?? id).trim(), value: select.value, options: [...select.options].map((o) => ({ value: o.value, label: o.textContent ?? o.value })) }];
      });
      const panels = qa('[data-panel]')
        // The header already holds the goals; the habits are read as controls; How to play is read while it is open, as
        // a newcomer sees it in their first turns, and is otherwise only a closed heading.
        .filter((p) => !['days', 'save', 'habits', 'goals'].includes(p.dataset.panel ?? ''))
        .filter((p) => p.dataset.panel !== 'help' || (p as HTMLDetailsElement).open)
        .map((p) => words(p))
        .filter(Boolean);
      const text = [words(q('header.status')), ...panels, words(sceneEl ?? q('[data-screen]'))].filter(Boolean).join('\n\n');
      if (screen === 'handover') {
        const choices = qa('[data-handover]').map((b) => ({ id: b.dataset.handover!, label: words(b) }));
        return { screen, scene, reading, turn, headerPanels, decision: { kind: 'handover' as const, turn: 'Promotion', title: headline, text: words(q('[data-screen]')), choices, habits: [], canWait: false } };
      }
      if (screen !== 'week' || (scene !== 'moment' && scene !== 'before-monday')) return { screen, scene, reading, turn, headerPanels, decision: null };
      if (scene === 'before-monday') {
        return { screen, scene, reading, turn, headerPanels, decision: { kind: 'before-monday' as const, turn, title: headline, text, choices: [{ id: 'start', label: words(q('[data-action=start-week]')) || 'Start' }], habits, canWait: false } };
      }
      const choices = qa('[data-scene] [data-choice]').map((b) => ({ id: b.dataset.choice!, label: words(b) }));
      const bets = q('[data-scene] [data-detail=bets]');
      const calibration = qa('[data-scene] [data-calibration]');
      const settles = qa('[data-scene] [data-action=settle][data-then]').map((b) => ({ id: b.dataset.then!, label: words(b) }));
      const firstPicker = bets ? (q('[data-offer] select', bets) as unknown as HTMLSelectElement | null) : null;
      return {
        screen,
        scene,
        reading,
        turn,
        headerPanels,
        decision: {
          kind: 'moment' as const,
          turn,
          title: headline,
          text,
          choices,
          habits,
          canWait: q('[data-action=wait]') !== null,
          // Every move between neighbouring ratings, not only the buttons showing now: moving a head into a row gives
          // that row its own buttons, as a player sees after their first click.
          ...(calibration.length > 0 && {
            calibration: {
              // One move sets every team to what it delivered, as the scene's own button does.
              moves: [{ id: 'all:delivered', label: 'Every team: set to what it delivered' }, ...calibration.flatMap((table) => {
                const id = table.dataset.calibration!;
                const team = (q('h3', table)?.textContent ?? id).trim();
                const ratings = ['below', 'partial', 'meets', 'exceeds', 'outstanding'];
                const hold = q('[data-hold-back]', table);
                // The scene's own control for the cut, which names whose the rating is.
                return [{ id: `${id}:delivered`, label: `${team}: set to what it delivered` }, ...(hold ? [{ id: `${id}:hold`, label: `${team}: ${words(hold)}` }] : []), ...ratings.flatMap((r, i) => [
                  ...(i > 0 ? [{ id: `${id}:${r}:${ratings[i - 1]}`, label: `${team}: ${r} down to ${ratings[i - 1]}` }] : []),
                  ...(i < ratings.length - 1 ? [{ id: `${id}:${r}:${ratings[i + 1]}`, label: `${team}: ${r} up to ${ratings[i + 1]}` }] : []),
                ])];
              })],
              ...(settles.length > 0 && { settles }),
            },
          }),
          ...(bets && {
            funding: {
              offers: qa('[data-offer]', bets).map((o) => ({ id: o.dataset.offer!, label: words(o).split('\n').filter((l) => !l.startsWith('Led by')).join(' · ') })),
              groups: firstPicker ? [...firstPicker.options].filter((o) => o.value).map((o) => ({ id: o.value, label: o.textContent ?? o.value })) : [],
            },
          }),
        },
      };
    };
    // Through the element's style, which the game's content security policy allows where a style sheet would not.
    const hidden = [...document.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].map((el) => [el, el.style.display] as const);
    for (const [el] of hidden) el.style.display = 'none';
    try {
      return readNow();
    } finally {
      for (const [el, display] of hidden) el.style.display = display;
    }
  });
}

/** Picks a choice: a handover's, the start of the week before Monday, or one in the scene. */
async function choose(page: Page, screen: Screen, choiceId: string) {
  if (screen.kind === 'handover') await page.locator(`[data-handover="${choiceId}"]`).click();
  else if (screen.kind === 'before-monday') await page.locator('[data-action=start-week]').click();
  else await page.locator(`[data-scene] [data-choice="${choiceId}"]`).click();
}

async function fund(page: Page, bets: Record<string, string>) {
  for (const [offer, group] of Object.entries(bets)) await page.locator(`[data-offer="${offer}"] select`).selectOption(group);
  await page.locator('[data-action=fund-bets]').click();
}

/** Clicks a move once per head, stopping when its row has emptied and the move disappears. */
async function moveHeads(page: Page, move: string, count: number) {
  for (let i = 0; i < count; i++) {
    const button = page.locator(move.endsWith(':hold') ? `[data-hold-back="${move.slice(0, -':hold'.length)}"]` : `[data-move="${move}"]`);
    if ((await button.count()) === 0) return;
    await button.first().click();
  }
}

/**
 * Setting a team to what it delivered replaces its moves, so those go first; then each move's clicks, then settling.
 */
async function calibrate(page: Page, moves: Record<string, number>, then?: string) {
  const delivered = (move: string) => move.endsWith(':delivered');
  // The counts are folded until a player opens them; a fold stays open across the redraw each move makes.
  // Each click takes a fold out of the closed ones, so the first closed one is always the next to open.
  const closed = page.locator('details[data-fold]:not([open]) > summary');
  for (let left = await closed.count(); left > 0; left--) await closed.first().click();
  if (moves['all:delivered']) await page.locator('[data-action=set-all-delivered]').click();
  for (const move of Object.keys(moves).filter((m) => delivered(m) && m !== 'all:delivered')) await page.locator(`[data-set-delivered="${move.slice(0, -':delivered'.length)}"]`).click();
  for (const [move, count] of Object.entries(moves)) if (!delivered(move)) await moveHeads(page, move, count);
  // The moves may have brought the group within the curve, or over it: the way of settling asked for, else the one there.
  const asked = then ? page.locator(`[data-action=settle][data-then="${then}"]`) : null;
  if (asked && (await asked.count()) > 0) await asked.click();
  else if ((await page.locator('[data-action=settle]:not([data-then])').count()) > 0) await page.locator('[data-action=settle]:not([data-then])').click();
  else await page.locator('[data-action=settle][data-then=trim]').click();
}

/** Sets habits in the header's habits menu, opening it if it is closed and closing it again, as a player does. */
// @spec PLAY-AI-018
async function setHabits(page: Page, habits: { habit: string; value: string }[]) {
  if (habits.length === 0) return;
  const menu = page.locator('details[data-panel=habits]');
  const opened = (await menu.count()) > 0 && !(await menu.evaluate((d) => (d as HTMLDetailsElement).open));
  if (opened) await menu.locator(':scope > summary').click();
  for (const h of habits) await page.locator(`select[data-habit="${h.habit}"]`).first().selectOption(h.value);
  if (opened) await menu.locator(':scope > summary').click();
}

/** Sets habits, then takes an action on the page, as the playtester asked. */
export async function act(page: Page, screen: Screen, action: Action, habits: { habit: string; value: string }[]): Promise<void> {
  await setHabits(page, habits);
  switch (action.kind) {
    case 'choose':
      return choose(page, screen, action.choiceId);
    case 'wait':
      return page.locator('[data-action=wait]').click();
    case 'fund':
      return fund(page, action.fund);
    case 'calibrate':
      return calibrate(page, action.calibrate, action.settle);
  }
}

/** The clicks that are not decisions: moving past a reaction, finishing a turn, closing a recap, acknowledging a review. */
// @spec PLAY-AI-005
export async function moveOn(page: Page, state: PageState): Promise<boolean> {
  const press = async (selector: string) => {
    const el = page.locator(selector);
    if ((await el.count()) === 0) return false;
    await el.first().click();
    return true;
  };
  if (state.screen === 'review') return press('[data-action=acknowledge]');
  if (state.scene === 'reaction') return press('[data-action=continue]');
  if (state.scene === 'done') return press('[data-action=finish-week]');
  if (state.scene === 'recap') return press('[data-action=close-recap]');
  return false;
}
