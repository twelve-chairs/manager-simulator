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
  /** The turn: a calendar. */
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v5', 'M16 3v5'],
  /** The review: a clipboard with a tick. */
  review: ['M7 5H5v16h14V5h-2', 'M9 3h6v4H9z', 'M9 14l2 2 4-4'],
  /** Goals: a target. */
  goals: ['M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z', 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 1 0 0-9z', 'M12 11.5v1'],
  /** Promotion: an arrow climbing. */
  promotion: ['M4 18l6-6 4 4 6-7', 'M15 9h5v5'],
  /** Habits: sliders. */
  habits: ['M4 7h10', 'M18 7h2', 'M16 5v4', 'M4 17h4', 'M12 17h8', 'M10 15v4'],
  /** Continuing: a tick. */
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  /** Staying at the level: a flag. */
  flag: ['M6 21V4', 'M6 4h11l-2.5 4 2.5 4H6'],
  /** Managed out: an open door. */
  door: ['M4 21h16', 'M6 21V3h9v18', 'M15 4l4 2v15', 'M12 12h.01'],
  /** Completing the climb: a trophy. */
  trophy: ['M8 4h8v5a4 4 0 0 1-8 0z', 'M8 6H5a3 3 0 0 0 3 4', 'M16 6h3a3 3 0 0 1-3 4', 'M12 13v4', 'M8 20h8', 'M10 17h4v3h-4z'],
  /** Burning out: an empty battery. */
  'battery-empty': ['M3 8h15v8H3z', 'M21 11v2', 'M7 10.5l4 3', 'M11 10.5l-4 3'],
  /** A verdict above target. */
  up: ['M12 19V5', 'M6 11l6-6 6 6'],
  /** A verdict below target. */
  down: ['M12 5v14', 'M6 13l6 6 6-6'],
  /** A verdict on target. */
  dot: ['M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
  /** People. */
  people: ['M9 11a3 3 0 1 0 0-6 3 3 0 1 0 0 6z', 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6', 'M16 11a2.5 2.5 0 1 0 0-5', 'M17.5 14c2 .6 3.5 2.8 3.5 6'],
  /** A warning. */
  alert: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  /** Time running out. */
  hourglass: ['M7 3h10', 'M7 21h10', 'M8 3c0 5 8 5 8 9s-8 4-8 9', 'M16 3c0 5-8 5-8 9s8 4 8 9'],
  /** Ground lost. */
  'trend-down': ['M4 7l6 6 4-4 6 7', 'M15 16h5v-5'],
  /** Waiting. */
  inbox: ['M4 13l2-8h12l2 8', 'M4 13v6h16v-6', 'M4 13h5l1 2h4l1-2h5'],
  /** Something new. */
  plus: ['M12 5v14', 'M5 12h14'],
  /** A promise kept in mind. */
  bookmark: ['M7 3h10v18l-5-4-5 4z'],
  /** Something said. */
  chat: ['M4 5h16v11H9l-5 4z'],
  /** Energy. */
  bolt: ['M13 3L5 14h6l-1 7 8-11h-6z'],
  /** Watching. */
  eye: ['M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
  /** Morning. */
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
  /** Afternoon: a sun low over the horizon. */
  sunset: ['M7 17a5 5 0 0 1 10 0', 'M3 17h18', 'M12 6v3', 'M5.6 10.6l1.4 1.4', 'M18.4 10.6L17 12', 'M6 21h12'],
  /** Night. */
  moon: ['M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'],
  /** About this: an i in a circle. */
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z', 'M12 11v6', 'M12 7.5h.01'],
  /** Projects: a bar chart. */
  bars: ['M4 20h16', 'M7 16v-5', 'M12 16V7', 'M17 16v-8'],
  burndown: ['M4 4v16h16', 'M7 7l4 5 3-2 5 6'],
  /** From one thing to the next: an arrow right. */
  arrow: ['M4 12h16', 'M14 6l6 6-6 6'],
  /** Starting a game: a play triangle. */
  play: ['M7 4.5v15l12-7.5z'],
  /** Settling calibration: a balance. */
  scale: ['M12 4v16', 'M8 20h8', 'M5 7h14', 'M5 7l-3 6h6z', 'M19 7l-3 6h6z'],
  /** Motivation: a heart. */
  heart: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
  /** Stress: a gauge near its red line. */
  gauge: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4-5', 'M12 17h.01'],
  /** Reputation: a star. */
  star: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z'],
} as const;

export type IconName = keyof typeof PATHS;

function el(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' };

export function icon(name: IconName): SVGSVGElement {
  const svg = el('svg', { viewBox: '0 0 24 24', width: 18, height: 18, ...LINE, class: 'icon', 'data-icon': name }) as SVGSVGElement;
  for (const d of PATHS[name]) svg.appendChild(el('path', { d }));
  return svg;
}

/**
 * A count against a limit as a row of dots, one per slot up to the larger of the two: filled for each the count holds
 * within the limit ("in"), filled in the warning colour for each over it ("over"), and hollow for each the limit allows
 * that the count leaves empty ("short"). Calibration draws a team's top ratings against what it earned, and the group's
 * against the curve, this way.
 */
// @spec UI-SENIOR-020, UI-SENIOR-021
export function pips(have: number, limit: number): SVGSVGElement {
  const n = Math.max(have, limit, 0);
  const w = Math.max(n * 14 - 4, 1);
  const svg = el('svg', { viewBox: `0 0 ${w} 10`, width: w, height: 10, 'aria-hidden': 'true', focusable: 'false', class: 'pips', 'data-pips': `${have}/${limit}` }) as SVGSVGElement;
  for (let i = 0; i < n; i++) {
    const state = i < Math.min(have, limit) ? 'in' : i < have ? 'over' : 'short';
    svg.appendChild(el('circle', { cx: i * 14 + 5, cy: 5, r: 4, 'stroke-width': 1.5, 'data-pip': state }));
  }
  return svg;
}

/**
 * Where a measure landed against its aim, on a short track whose right end is always better: the aim (target ± tolerance)
 * a shaded band in the middle, the value a mark on it, clamped to the track. The range spans three tolerances either
 * side of the target, or further when the value lies beyond that.
 */
// @spec UI-REVIEW-011
export function aimGauge(m: { value: number; target: number; tolerance: number; better: 'higher' | 'lower'; verdict: string }): SVGSVGElement {
  const W = 120;
  const span = Math.max(3 * m.tolerance, Math.abs(m.value - m.target) * 1.15, 1e-9);
  const at = (v: number) => {
    const share = (v - (m.target - span)) / (2 * span);
    return W * (m.better === 'higher' ? share : 1 - share);
  };
  const lo = Math.min(at(m.target - m.tolerance), at(m.target + m.tolerance));
  const hi = Math.max(at(m.target - m.tolerance), at(m.target + m.tolerance));
  const x = Math.min(Math.max(at(m.value), 1.5), W - 1.5);
  const svg = el('svg', { viewBox: `0 0 ${W} 12`, width: W, height: 12, 'aria-hidden': 'true', focusable: 'false', class: 'aim-gauge', 'data-verdict': m.verdict }) as SVGSVGElement;
  svg.appendChild(el('rect', { x: 0, y: 5, width: W, height: 2, rx: 1, 'data-part': 'track' }));
  svg.appendChild(el('rect', { x: lo, y: 3, width: Math.max(hi - lo, 2), height: 6, rx: 2, 'data-part': 'aim' }));
  svg.appendChild(el('rect', { x: x - 1.5, y: 0, width: 3, height: 12, rx: 1.5, 'data-part': 'value', 'data-x': x.toFixed(1) }));
  return svg;
}

/**
 * The energy meter as a battery: four cells, as many filled as the energy band, red when empty, amber when low and
 * green above; the stylesheet colours them by the battery's tone.
 */
// @spec UI-WEEK-024
export function battery(band: number): SVGSVGElement {
  const tone = band <= 0 ? 'empty' : band === 1 ? 'low' : 'ok';
  const svg = el('svg', { viewBox: '0 0 30 16', width: 30, height: 16, ...LINE, 'stroke-width': 1.6, class: 'icon battery', 'data-battery': '', 'data-level': band, 'data-tone': tone }) as SVGSVGElement;
  svg.appendChild(el('rect', { x: 1, y: 1.5, width: 25, height: 13, rx: 2.5 }));
  svg.appendChild(el('path', { d: 'M28.5 6v4' }));
  for (let i = 0; i < 4; i++) svg.appendChild(el('rect', { x: 3.5 + i * 5.5, y: 4, width: 4.5, height: 8, rx: 1, stroke: 'none', class: 'cell', 'data-cell': i < band ? 'on' : 'off' }));
  return svg;
}
