/**
 * A person's face, drawn as an inline SVG from shapes in code. Who it is comes from a hash of the person's id and name;
 * how they are comes from the bands their card already shows in words. Colours are attributes, never inline styles, and
 * nothing is loaded, so the Content-Security-Policy holds.
 */

const SVG = 'http://www.w3.org/2000/svg';

function el(tag: string, attrs: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  for (const child of children) node.appendChild(child);
  return node;
}

const SKIN = ['#f6d7bd', '#eec19b', '#d9a06f', '#b97c4b', '#8d5a34', '#5e3b22'];
const HAIR_COLOUR = ['#1f1a17', '#3b2a20', '#6b4426', '#a8662d', '#d8b46a', '#8a8f98', '#7a2f2a'];
const TOP = ['#2f6fb0', '#1f8a5b', '#c2413a', '#7a4fb3', '#d98e04', '#2a8a96', '#5d6878', '#b3487a'];
const HAIR_STYLES = ['short', 'long', 'bun', 'curly', 'buzz', 'bald', 'side'] as const;
type HairStyle = (typeof HAIR_STYLES)[number];

/** FNV-1a over the string: stable, quick, and spread well enough to tell a team apart. */
function hash(s: string): number {
  let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x;
}

interface Traits {
  skin: number;
  hair: HairStyle;
  hairColour: number;
  top: number;
  glasses: boolean;
}

function traitsOf(who: { id: string; name: string }): Traits {
  const key = `${who.id}|${who.name}`;
  const pick = (trait: string, n: number) => hash(`${key}|${trait}`) % n;
  return { skin: pick('skin', SKIN.length), hair: HAIR_STYLES[pick('hair', HAIR_STYLES.length)]!, hairColour: pick('colour', HAIR_COLOUR.length), top: pick('top', TOP.length), glasses: pick('glasses', 4) === 0 };
}

/** The hair behind the head (long hair falls past it) and over it. */
function hair(style: HairStyle, fill: string): { back: SVGElement[]; front: SVGElement[] } {
  switch (style) {
    case 'long':
      return { back: [el('path', { d: 'M13 25c0-11 7-17 19-17s19 6 19 17v20h-7V30H20v15h-7z', fill })], front: [el('path', { d: 'M17 26c1-9 7-14 15-14s14 5 15 14c-6-4-12-6-15-9-3 3-9 5-15 9z', fill })] };
    case 'bun':
      return { back: [el('circle', { cx: 32, cy: 9, r: 6, fill })], front: [el('path', { d: 'M17 27c0-10 6-15 15-15s15 5 15 15c-4-5-9-7-15-7s-11 2-15 7z', fill })] };
    case 'curly':
      return { back: [], front: [el('path', { d: 'M15 28c-3-6 0-12 5-13 1-5 7-7 11-5 4-3 10-1 12 3 5 1 7 7 5 13-3-3-5-6-8-6-3 2-7 2-9 0-3 2-7 2-9 0-3 0-5 3-7 8z', fill })] };
    case 'buzz':
      return { back: [], front: [el('path', { d: 'M18 25c1-8 7-12 14-12s13 4 14 12c-4-3-9-4-14-4s-10 1-14 4z', fill, opacity: 0.85 })] };
    case 'bald':
      return { back: [], front: [el('path', { d: 'M17 29c0-3 1-5 2-6v7zM47 29c0-3-1-5-2-6v7z', fill })] };
    case 'side':
      return { back: [], front: [el('path', { d: 'M17 28c0-11 7-16 15-16 9 0 15 5 15 13-7 0-15-2-20-7-2 4-6 7-10 10z', fill })] };
    default:
      return { back: [], front: [el('path', { d: 'M17 27c0-10 6-15 15-15s15 5 15 15c-3-4-6-5-9-5-2-2-4-3-6-3-4 0-11 3-15 8z', fill })] };
  }
}

/** The mouth for a band: a frown, a flat line, then a smile wider at each band above. */
function mouthFor(band: number): { kind: 'frown' | 'flat' | 'smile'; d: string; width: number } {
  if (band <= 0) return { kind: 'frown', d: 'M27 40q5-4 10 0', width: 10 };
  if (band === 1) return { kind: 'flat', d: 'M27.5 38.5h9', width: 9 };
  const half = band === 2 ? 4 : band === 3 ? 5 : 6.5;
  const depth = band === 2 ? 2.5 : band === 3 ? 4 : 5.5;
  return { kind: 'smile', d: `M${32 - half} 37q${half} ${depth} ${half * 2} 0`, width: half * 2 };
}

/**
 * A face for `who`, with the mouth by `mouth` (motivation, or trust for someone above or beside the player) and the
 * brows by `stress` when the card shows it; ringed in the warning colour when restless.
 */
// @spec UI-FACE-001, UI-FACE-002, UI-FACE-003, UI-FACE-004, UI-FACE-005, UI-FACE-006, UI-FACE-007
export function face(who: { id: string; name: string }, mood: { mouth: number; stress?: number; restless?: boolean }): SVGSVGElement {
  const t = traitsOf(who);
  const skin = SKIN[t.skin]!;
  const hairFill = HAIR_COLOUR[t.hairColour]!;
  const worried = (mood.stress ?? 0) >= 3;
  const m = mouthFor(mood.mouth);
  const h = hair(t.hair, hairFill);
  const ink = '#1b2330';
  const brows = worried
    ? [el('path', { d: 'M23 23.5l6-2', stroke: ink, 'stroke-width': 1.6, 'stroke-linecap': 'round', fill: 'none' }), el('path', { d: 'M35 21.5l6 2', stroke: ink, 'stroke-width': 1.6, 'stroke-linecap': 'round', fill: 'none' })]
    : [el('path', { d: 'M23 22.5q3-1.5 6 0', stroke: ink, 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' }), el('path', { d: 'M35 22.5q3-1.5 6 0', stroke: ink, 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' })];
  const parts: SVGElement[] = [
    el('circle', { class: 'face-disc', cx: 32, cy: 32, r: 31 }),
    ...h.back,
    // Shoulders and top, then the neck and head.
    el('path', { d: 'M10 64c1-10 9-15 22-15s21 5 22 15z', fill: TOP[t.top]! }),
    el('rect', { x: 28, y: 40, width: 8, height: 8, rx: 3, fill: skin }),
    el('ellipse', { cx: 32, cy: 29, rx: 13, ry: 15, fill: skin }),
    el('ellipse', { cx: 19, cy: 30, rx: 2.2, ry: 3, fill: skin }),
    el('ellipse', { cx: 45, cy: 30, rx: 2.2, ry: 3, fill: skin }),
    ...h.front,
    el('circle', { class: 'eye', cx: 26.5, cy: 28.5, r: 1.6, fill: ink }),
    el('circle', { class: 'eye', cx: 37.5, cy: 28.5, r: 1.6, fill: ink }),
    ...brows,
    el('path', { 'data-part': 'mouth', 'data-width': m.width, d: m.d, stroke: ink, 'stroke-width': 1.8, 'stroke-linecap': 'round', fill: 'none' }),
  ];
  if (t.glasses) {
    parts.push(el('g', { stroke: ink, 'stroke-width': 1.2, fill: 'none' }, el('circle', { cx: 26.5, cy: 28.5, r: 4 }), el('circle', { cx: 37.5, cy: 28.5, r: 4 }), el('path', { d: 'M30.5 28.5h3' })));
  }
  if ((mood.stress ?? 0) >= 4) parts.push(el('path', { 'data-part': 'sweat', d: 'M47 17q3 4 0 6q-3-2 0-6z', fill: '#5aa9e6', stroke: '#2f6fb0', 'stroke-width': 0.6 }));
  if (mood.restless) parts.push(el('circle', { 'data-part': 'ring', class: 'face-ring', cx: 32, cy: 32, r: 30.5, fill: 'none', 'stroke-width': 2.5, 'stroke-dasharray': '5 3' }));
  // The disc is round by the stylesheet's border radius, which also trims the shoulders to it.
  const svg = el('svg', {
    'data-face': who.id,
    'data-traits': `${t.skin}-${t.hair}-${t.hairColour}-${t.top}-${t.glasses ? 1 : 0}`,
    'data-mouth': m.kind,
    'data-brows': worried ? 'worried' : 'relaxed',
    // The bands the expression shows, for a redraw to compare with, and the person's blink timing.
    'data-mood': mood.mouth,
    'data-stress': mood.stress ?? 0,
    // @spec UI-FACE-010
    'data-blink': hash(`${who.id}|${who.name}|blink`) % 5,
    'aria-hidden': 'true',
    focusable: 'false',
    class: 'face',
    viewBox: '0 0 64 64',
    width: 44,
    height: 44,
  }, ...parts) as SVGSVGElement;
  return svg;
}

/** Each person's expression the last time the page drew them: the bands it showed and the mouth's shape. */
export type FaceMemory = Map<string, { mood: number; stress: number; mouth: string }>;

/**
 * Marks each face whose expression changed since the page last drew that person as reacting for the better or the
 * worse, moves its mouth from the old shape to the new where the browser can animate a path, and remembers what every
 * face shows now. A person drawn for the first time is remembered, not marked.
 */
// @spec UI-FACE-008, UI-FACE-009, UI-FACE-013
export function reactFaces(root: ParentNode, memory: FaceMemory): void {
  const seen = new Map<string, { mood: number; stress: number; mouth: string }>();
  for (const svg of root.querySelectorAll<SVGSVGElement>('svg[data-face]')) {
    const id = svg.getAttribute('data-face')!;
    const mouth = svg.querySelector('[data-part=mouth]');
    const now = { mood: Number(svg.getAttribute('data-mood')), stress: Number(svg.getAttribute('data-stress')), mouth: mouth?.getAttribute('d') ?? '' };
    seen.set(id, now);
    const was = memory.get(id);
    if (!was) continue;
    const change = now.mood - was.mood - (now.stress - was.stress);
    if (change === 0) continue;
    svg.setAttribute('data-react', change > 0 ? 'better' : 'worse');
    if (mouth instanceof SVGElement && was.mouth !== now.mouth) morph(mouth, was.mouth, now.mouth);
  }
  for (const [id, now] of seen) memory.set(id, now);
}

/** Moves a path from one shape to another through the stylesheet's transition on `d`, where the browser has one. */
function morph(path: SVGElement, from: string, to: string) {
  if (typeof CSS === 'undefined' || !CSS.supports?.('d', 'path("M0 0")') || typeof requestAnimationFrame === 'undefined') return;
  // Set through the CSS object model, which the Content-Security-Policy allows, unlike a style attribute.
  path.style.setProperty('d', `path("${from}")`);
  requestAnimationFrame(() => requestAnimationFrame(() => path.style.setProperty('d', `path("${to}")`)));
}
