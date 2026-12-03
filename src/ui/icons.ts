/**
 * Small line icons, drawn as inline SVG through the DOM in the text colour, hidden from assistive technology: the
 * button that holds one carries its name.
 */

const SVG = 'http://www.w3.org/2000/svg';

/** Each icon's paths on a 24 by 24 grid. */
const PATHS = {
  /** Export: an arrow down into a tray. */
  download: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 19h14'],
  /** Load: an arrow up out of a tray. */
  upload: ['M12 15V4', 'M7 9l5-5 5 5', 'M5 19h14'],
  /** Discard: a bin. */
  bin: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '18', height: '18', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'icon' })) svg.setAttribute(k, v);
  for (const d of PATHS[name]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}
