import { h } from './dom';
import { face } from './faces';
import { icon } from './icons';
import { YOU } from './start-art';

/**
 * The handover pictured: what the promotion changes, as two small org charts. Before, the player over the people they
 * lead now; after, the player over three units: the one they leave, its lead's seat empty and marked "?", the seat this
 * choice fills, with the rest of its people under it; and the two units that join, each under a lead the player has not
 * met. Decoration only, hidden from assistive technology: the screen's words say the same.
 */

interface Person {
  id: string;
  name: string;
  trust?: number;
}

/** A unit the player meets at the new level: a lead they have not met, over a row of dots for its people. */
const joining = () =>
  h('span', { class: 'ho-unit', 'data-unit': 'joining' },
    h('span', { class: 'ho-seat ho-seat-new' }),
    h('span', { class: 'ho-dots' }, Array.from({ length: 4 }, () => h('span', { class: 'ho-dot' }))),
    h('span', { class: 'ho-caption' }, 'New to you'));

// @spec UI-HAND-006
export function handoverPicture(people: readonly Person[], mood: (p: Person) => number): HTMLElement {
  const faceOf = (p: Person) => face(p, { mouth: mood(p) });
  return h('div', { 'data-part': 'handover-picture', class: 'ho-picture', 'aria-hidden': 'true' },
    h('div', { class: 'ho-org', 'data-part': 'before' },
      h('span', { class: 'ho-you' }, face(YOU, { mouth: 3, stress: 1 })),
      h('span', { class: 'ho-row' }, people.map(faceOf)),
      h('span', { class: 'ho-caption' }, 'Now')),
    h('span', { class: 'ho-arrow' }, icon('arrow')),
    h('div', { class: 'ho-org', 'data-part': 'after' },
      h('span', { class: 'ho-you' }, face(YOU, { mouth: 3, stress: 1 })),
      h('span', { class: 'ho-units' },
        h('span', { class: 'ho-unit', 'data-unit': 'yours' },
          h('span', { class: 'ho-seat ho-seat-open', 'data-part': 'open-seat' }, '?'),
          h('span', { class: 'ho-row ho-small' }, people.map(faceOf)),
          h('span', { class: 'ho-caption' }, 'Who leads them?')),
        joining(),
        joining()),
      h('span', { class: 'ho-caption' }, 'After')));
}

/** A skill band as a row of five pips, as many filled as the band and one. */
// @spec UI-HAND-007
export function skillPips(band: number): HTMLElement {
  return h('span', { 'data-part': 'skill-pips', class: 'skill-pips', 'data-band': band, 'aria-hidden': 'true' },
    Array.from({ length: 5 }, (_, i) => h('span', { 'data-on': String(i <= band) })));
}
