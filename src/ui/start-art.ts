import { h } from './dom';
import { face } from './faces';

/**
 * The start screen's pictures, drawn with the game's own faces: the job as an org chart, and who each rung of the
 * career ladder manages. Decoration only, hidden from assistive technology; the words beside them say the same.
 */

/** Faces for the pictures: fixed people, so the page looks the same every time. Moods are bands, as in the game. */
const YOU = { id: 'start-you', name: 'You' };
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
// @spec UI-SHELL-012
export function hero(): HTMLElement {
  return h('div', { 'data-part': 'hero', class: 'hero', 'aria-hidden': 'true' },
    h('div', { 'data-part': 'hero-you', class: 'hero-you' }, face(YOU, { mouth: 3, stress: 1 })),
    h('div', { 'data-part': 'hero-team', class: 'hero-team' }, TEAM.map((p) => h('span', { class: 'hero-member' }, face(p, { mouth: p.mouth, stress: p.stress })))));
}

/** Who a rung manages, in faces: engineers; managers with their teams; leaders over their organizations. */
// @spec UI-SHELL-013
export function crew(rung: number): HTMLElement {
  const dots = (n: number) => Array.from({ length: n }, () => h('span', { class: 'crew-dot' }));
  const body =
    rung === 0
      ? TEAM.map((p) => face(p, { mouth: p.mouth, stress: p.stress }))
      : LEADS.map((p) => h('span', { class: `crew-unit${rung === 1 ? '' : ' crew-org'}` }, face(p, { mouth: p.mouth, stress: p.stress }), h('span', { class: 'crew-dots' }, dots(rung === 1 ? 4 : 8))));
  return h('div', { 'data-part': 'crew', class: `crew crew-${rung}`, 'aria-hidden': 'true' }, body);
}
