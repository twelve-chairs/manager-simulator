import { h } from './dom';
import { face } from './faces';
import { icon } from './icons';
import { projectTimeline } from './timeline';

/**
 * The start screen's pictures, drawn with the game's own faces: the job as an org chart, and who each rung of the
 * career ladder manages. Decoration only, hidden from assistive technology; the words beside them say the same.
 */

/** Faces for the pictures: fixed people, so the page looks the same every time. Moods are bands, as in the game. */
export const YOU = { id: 'start-you', name: 'You' };
const TEAM = [
  { id: 'start-e1', name: 'Ada', mouth: 3, stress: 1 },
  { id: 'start-e2', name: 'Ben', mouth: 2, stress: 2 },
  { id: 'start-e3', name: 'Carmen', mouth: 1, stress: 3 },
  { id: 'start-e4', name: 'Dario', mouth: 4, stress: 0 },
  { id: 'start-e5', name: 'Eun-ji', mouth: 2, stress: 1 },
];
const LEADS = [
  { id: 'start-l1', name: 'Farah', mouth: 3, stress: 1 },
  { id: 'start-l2', name: 'Gus', mouth: 2, stress: 2 },
  { id: 'start-l3', name: 'Hana', mouth: 3, stress: 0 },
];

/** The job at a glance: the player at the top of an org chart, joined to five engineers. */
// @spec UI-SHELL-014
export function hero(): HTMLElement {
  return h('div', { 'data-part': 'hero', class: 'hero', 'aria-hidden': 'true' },
    h('div', { 'data-part': 'hero-you', class: 'hero-you' }, face(YOU, { mouth: 3, stress: 1 })),
    h('div', { 'data-part': 'hero-team', class: 'hero-team' }, TEAM.map((p) => h('span', { class: 'hero-member' }, face(p, { mouth: p.mouth, stress: p.stress })))));
}

/** What a turn holds, each with its picture: the moments, the projects, the people and the reviews. */
const TILES = [
  { id: 'moments', icon: 'chat', title: 'Moments', text: 'Each week brings a few: a page at night, a request, someone at your door. You choose.' },
  { id: 'projects', icon: null, title: 'Projects', text: 'Land them by their deadlines, while risk and tech debt push back.' },
  { id: 'people', icon: null, title: 'People', text: 'Keep the ones you would want to keep: their mood and stress are yours to watch.' },
  { id: 'reviews', icon: 'review', title: 'Reviews', text: 'Your own manager rates you. Strong reviews in a row, and you climb.' },
] as const;

/** A project as the game draws it, one on schedule and one running late, on one timeline. */
function sampleTimelines(): HTMLElement {
  const range = { from: 0, to: 14 };
  return h('span', { class: 'tile-art tile-timelines' },
    projectTimeline({ progress: 55, scope: 100, startWeek: 0, deadlineWeek: 12 }, 5, range),
    projectTimeline({ progress: 25, scope: 100, startWeek: 0, deadlineWeek: 9 }, 5, range));
}

/** The four things a turn holds, as tiles with their pictures; the pictures hidden from assistive technology. */
// @spec UI-SHELL-016
export function turnTiles(): HTMLElement {
  return h('ul', { 'data-part': 'tiles', class: 'start-tiles' },
    TILES.map((t) => h('li', { 'data-tile': t.id },
      h('span', { class: 'tile-pic', 'aria-hidden': 'true' }, tilePicture(t)),
      h('strong', {}, t.title),
      h('span', {}, t.text))));
}

/** A tile's picture: the projects as timelines, the people as faces, the others as their icon. */
function tilePicture(t: (typeof TILES)[number]): Element {
  if (t.id === 'projects') return sampleTimelines();
  if (t.id === 'people') return h('span', { class: 'tile-art tile-faces' }, TEAM.slice(1, 4).map((p) => face(p, { mouth: p.mouth, stress: p.stress })));
  return icon(t.icon ?? 'dot');
}

/** Who a rung manages, in faces: engineers; managers with their teams; leaders over their organizations. */
// @spec UI-SHELL-015
export function crew(rung: number): HTMLElement {
  const dots = (n: number) => Array.from({ length: n }, () => h('span', { class: 'crew-dot' }));
  const body =
    rung === 0
      ? TEAM.map((p) => face(p, { mouth: p.mouth, stress: p.stress }))
      : LEADS.map((p) => h('span', { class: `crew-unit${rung === 1 ? '' : ' crew-org'}` }, face(p, { mouth: p.mouth, stress: p.stress }), h('span', { class: 'crew-dots' }, dots(rung === 1 ? 4 : 8))));
  return h('div', { 'data-part': 'crew', class: `crew crew-${rung}`, 'aria-hidden': 'true' }, body);
}
