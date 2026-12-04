import { face } from './faces';
import { icon, type IconName } from './icons';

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
  'recap-shipped': 'check', 'recap-recovered': 'check', 'recap-usual': 'check',
  'recap-evaluations': 'review', 'recap-halfway': 'review',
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
    for (const h3 of recap.querySelectorAll('h3')) {
      if (h3.querySelector(':scope > svg')) continue;
      const part = h3.closest<HTMLElement>('[data-part^=recap-]')?.dataset.part ?? '';
      h3.prepend(icon(PART_ICONS[part] ?? 'dot'));
    }
  }
}
