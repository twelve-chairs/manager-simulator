import { face } from './faces';
import { icon } from './icons';
import type { Run } from '../loop';

/**
 * The moment pictured: its time of day, the people a situation is about, the person a choice hands the work to, and
 * the person each change chip is about. Faces are copies of the strip's, so a level that shows no engineers never
 * draws one here. Applied to the drawn screen after a redraw, like the recap's pictures.
 */

const TIME_ICONS = { morning: 'sun', afternoon: 'sunset', night: 'moon' } as const;

/** A copy of the face the strip shows for `id`, or null when the strip does not show them. */
function stripFace(root: ParentNode, id: string): SVGSVGElement | null {
  const f = root.querySelector<SVGSVGElement>(`[data-chip="${CSS.escape(id)}"] > summary svg[data-face]`);
  if (!f) return null;
  const copy = f.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute('data-react');
  return copy;
}

// @spec UI-WEEK-029, UI-WEEK-030, UI-WEEK-031, UI-WEEK-032, UI-SENIOR-020
export function pictureScene(root: ParentNode, run: Run): void {
  const scene = root.querySelector<HTMLElement>('[data-scene=moment], [data-scene=reaction]');
  if (!scene) return;
  const m = run.week.find((x) => x.id === scene.dataset.moment);

  // The time of day.
  const where = scene.querySelector('.where');
  if (m && where && !where.querySelector('svg')) where.prepend(icon(TIME_ICONS[m.time]));

  // The people a situation is about, as the strip shows them.
  const p = m?.source === 'situation' ? run.presented.find((x) => x.id === m.id) : undefined;
  const heading = scene.querySelector('[data-part=heading]');
  if (scene.dataset.scene === 'moment' && p && heading && !scene.querySelector('[data-part=involved]')) {
    const faces = [...new Set(Object.values(p.bindings))].map((id) => stripFace(root, id)).filter((f): f is SVGSVGElement => f !== null);
    if (faces.length) {
      const row = document.createElement('div');
      row.dataset.part = 'involved';
      row.className = 'involved';
      row.setAttribute('aria-hidden', 'true');
      row.append(...faces);
      heading.after(row);
    }
  }

  // The person a choice gives the work to, or asks.
  for (const choice of scene.querySelectorAll<HTMLElement>('[data-choice*=":"]')) {
    if (choice.querySelector(':scope > svg[data-face]')) continue;
    const f = stripFace(root, choice.dataset.choice!.split(':').at(-1)!);
    if (!f) continue;
    choice.prepend(f);
    choice.classList.add('with-face');
  }

  // Each calibrated team's manager, before the team's name.
  for (const team of scene.querySelectorAll<HTMLElement>('[data-calibration][data-manager]')) {
    const h3 = team.querySelector(':scope > h3');
    if (!h3 || h3.querySelector('svg[data-face]')) continue;
    const f = stripFace(root, team.dataset.manager!);
    if (!f) continue;
    h3.prepend(f);
    h3.classList.add('with-face');
  }

  // The person each change chip is about; someone who has left is drawn faded.
  for (const chip of scene.querySelectorAll<HTMLElement>('.chips li[data-chip]')) {
    if (chip.querySelector('svg[data-face]')) continue;
    const id = chip.dataset.chip!.split(':').find((s) => run.sim.people[s]);
    if (!id) continue;
    let f = stripFace(root, id);
    if (!f) {
      f = face({ id, name: run.sim.people[id]!.name }, { mouth: 1 });
      f.classList.add('face-gone');
    }
    chip.prepend(f);
  }
}
