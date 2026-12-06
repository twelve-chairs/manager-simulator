import { face } from './faces';
import { icon, type IconName } from './icons';
import { YOU } from './start-art';
import { h } from './dom';

/**
 * The recap pictured: a face before each line about a person, and an icon before each part's heading. Applied to the
 * drawn screen after a redraw, so every level's recap gets them without each renderer drawing them.
 */

/** Each recap part's icon, by the part's name; a part not named here gets a plain dot. */
const PART_ICONS: Record<string, IconName> = {
  'recap-people': 'people', 'recap-managers': 'people', 'recap-senior-managers': 'people', 'recap-directors': 'people', 'recap-teams': 'people',
  'recap-heads': 'people', 'recap-first': 'people', 'recap-upward': 'people', 'recap-leadership': 'people', 'recap-peers': 'people',
  'recap-moved': 'people', 'recap-cut': 'people',
  'recap-left': 'door',
  'recap-ahead': 'alert',
  'recap-slipped': 'hourglass', 'recap-open': 'hourglass',
  'recap-lost-ground': 'trend-down', 'recap-trend': 'trend-down',
  'recap-projects': 'bars',
  'recap-shipped': 'check', 'recap-recovered': 'check', 'recap-usual': 'check',
  'recap-evaluations': 'review', 'recap-halfway': 'review', 'recap-review-counts': 'review',
  'recap-held': 'inbox',
  'recap-assigned': 'plus',
  'recap-promises': 'bookmark',
  'recap-heard': 'chat', 'recap-recalled': 'chat', 'recap-followups': 'chat', 'recap-hands': 'chat',
  'recap-goals': 'goals', 'recap-bets': 'goals',
  'recap-priority': 'flag',
  'recap-credit': 'star',
  'recap-habits': 'habits', 'recap-habit-changes': 'habits', 'recap-breather': 'habits',
  'recap-energy': 'bolt',
  'recap-whole-week': 'calendar',
  'recap-watch': 'eye', 'recap-watch-label': 'eye',
};

/**
 * How a project moved in the turn, as a bar of its scope: filled to where it ended, or started if lower, and the turn's
 * gain drawn in green or the ground it lost in red. Hidden from assistive technology; the line's words say the same.
 */
// @spec UI-WEEK-034
export function moveBar(start: number, end: number, scope: number): HTMLElement {
  const pct = (x: number) => Math.max(0, Math.min(100, (x / Math.max(scope, 1)) * 100));
  const lo = pct(Math.min(start, end));
  const hi = pct(Math.max(start, end));
  let direction = 'flat';
  if (end > start) direction = 'up';
  else if (end < start) direction = 'down';
  const bar = h('span', { 'data-part': 'move-bar', class: 'move-bar', 'aria-hidden': 'true', 'data-direction': direction });
  const seg = (cls: string, from: number, width: number) => {
    const s = h('span', { class: cls, 'data-from': from.toFixed(1), 'data-width': width.toFixed(1) });
    // Widths go through the CSSOM, which the Content-Security-Policy allows, not a style attribute, which it does not.
    s.style.setProperty('left', `${from}%`);
    s.style.setProperty('width', `${width}%`);
    return s;
  };
  bar.append(seg('move-done', 0, lo), seg(end >= start ? 'move-gain' : 'move-loss', lo, hi - lo));
  return bar;
}

/** Each moment's outcome in the recap's week, as an icon: answered, let wait, or passed. */
const MOMENT_ICONS: Record<string, IconName> = { answered: 'check', waited: 'hourglass', expired: 'alert' };

/** The data attributes that mark a recap line as about a person, at each level. */
const PERSON_ATTRS = ['data-person', 'data-manager', 'data-senior-manager', 'data-director'];

/**
 * Pictures the recaps in `root`: a face before each line about a person (the face their chip shows, or one drawn from
 * `people` with a flat mouth, faded when they have left) and an icon before each part's heading.
 */
// @spec UI-WEEK-027, UI-WEEK-028
export function pictureRecaps(root: ParentNode, people: Readonly<Record<string, { name: string; status: string }>>): void {
  for (const recap of root.querySelectorAll('[data-part=recap]')) {
    for (const li of recap.querySelectorAll<HTMLElement>(PERSON_ATTRS.map((a) => `li[${a}]`).join(','))) {
      if (li.querySelector(':scope > svg[data-face]')) continue;
      const id = PERSON_ATTRS.map((a) => li.getAttribute(a)).find((v) => v)!;
      const chip = root.querySelector<SVGSVGElement>(`[data-chip="${CSS.escape(id)}"] > summary svg[data-face]`);
      const person = people[id];
      let f: SVGSVGElement | null = chip ? (chip.cloneNode(true) as SVGSVGElement) : null;
      if (!f && person) {
        f = face({ id, name: person.name }, { mouth: 1 });
        if (person.status === 'departed') f.classList.add('face-gone');
      }
      if (!f) continue;
      f.removeAttribute('data-react');
      f.classList.add('recap-face');
      // The line's own words stay together in one box beside the face.
      const words = document.createElement('span');
      words.className = 'recap-line';
      words.append(...li.childNodes);
      li.classList.add('with-face');
      li.append(f, words);
    }
    // @spec UI-WEEK-035: how each of the week's moments went
    for (const li of recap.querySelectorAll<HTMLElement>('[data-part=recap-moments] > li[data-status]')) {
      if (li.querySelector(':scope > svg')) continue;
      li.prepend(icon(MOMENT_ICONS[li.dataset.status!] ?? 'dot'));
      li.classList.add('with-status');
    }
    // @spec UI-WEEK-036: whom the watch is about, by their face, or the player's own
    for (const watch of recap.querySelectorAll<HTMLElement>('[data-part=recap-watch][data-subject]')) {
      const label = watch.querySelector('h3');
      if (!label || label.querySelector('svg[data-face]')) continue;
      const id = watch.dataset.subject!;
      const chip = root.querySelector<SVGSVGElement>(`[data-chip="${CSS.escape(id)}"] > summary svg[data-face]`);
      const f = id === 'player' ? face(YOU, { mouth: 2, stress: 3 }) : (chip?.cloneNode(true) as SVGSVGElement | undefined);
      if (!f) continue;
      f.removeAttribute('data-react');
      f.classList.add('watch-face');
      label.append(f);
    }
    for (const h3 of recap.querySelectorAll('h3')) {
      if (h3.querySelector(':scope > svg')) continue;
      const part = h3.closest<HTMLElement>('[data-part^=recap-]')?.dataset.part ?? '';
      h3.prepend(icon(PART_ICONS[part] ?? 'dot'));
    }
  }
}
