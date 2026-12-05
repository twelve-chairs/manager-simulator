import { h } from './dom';
import type { ScreenContext } from './app';

/**
 * Makes a details element a pop-over: its contents in a body the stylesheet lays over the screen, closed until the
 * player opens it, one open at a time among the pop-overs of the nearest element marked `data-menus` (else its siblings), and Escape closing it back to its button. Whether it
 * is open is page state kept in the drafts under `key`, so it survives redraws and never reaches the save.
 */
/**
 * Closes the pop-overs open in `root` when a pointer is pressed outside them: the header panels and the people's cards,
 * whose open state is kept in the drafts, and the panels' help. It listens on the press, before any click handler redraws
 * the screen, so what was pressed is still in the page it was pressed in.
 */
// @spec UI-LAYOUT-017
export function closeOnPressOutside(root: HTMLElement, drafts: ScreenContext['drafts']): void {
  root.ownerDocument.addEventListener('pointerdown', (e) => {
    const target = e.target instanceof Node ? e.target : null;
    for (const open of root.querySelectorAll<HTMLDetailsElement>('details.menu[open], details.panel-help[open]')) {
      if (target && open.contains(target)) continue;
      open.open = false;
      if (open.dataset.key) drafts.set(open.dataset.key, { open: 'false' });
    }
  }, true);
}

export function popover(ctx: ScreenContext, panel: HTMLDetailsElement, key: string): HTMLDetailsElement {
  const summary = panel.querySelector<HTMLElement>(':scope > summary')!;
  const body = h('div', { 'data-part': 'menu-body', class: 'menu-body' }, [...panel.childNodes].filter((n) => n !== summary));
  panel.replaceChildren(summary, body);
  panel.classList.add('menu');
  panel.dataset.key = key;
  panel.open = ctx.drafts.get(key)?.open === 'true';
  const set = (menu: HTMLDetailsElement, open: boolean) => {
    menu.open = open;
    ctx.drafts.set(menu.dataset.key!, { open: String(open) });
  };
  // The state is set on the click itself, not on the toggle event, which comes later: a control changed straight after
  // opening redraws the screen before it would arrive.
  summary.addEventListener('click', (e) => {
    e.preventDefault();
    const opening = !panel.open;
    const scope = panel.parentElement?.closest<HTMLElement>('[data-menus]');
    const others = scope ? scope.querySelectorAll<HTMLDetailsElement>('details.menu') : (panel.parentElement?.querySelectorAll<HTMLDetailsElement>(':scope > details.menu') ?? []);
    for (const other of others) if (other !== panel && other.open) set(other, false);
    set(panel, opening);
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !panel.open) return;
    set(panel, false);
    summary.focus();
  });
  return panel;
}
