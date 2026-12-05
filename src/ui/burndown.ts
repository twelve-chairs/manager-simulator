import type { ProgressPoint } from '../loop';
import { h } from './dom';
import { icon } from './icons';
import type { ScreenContext } from './app';

/**
 * A project's burndown: the scope left over the weeks, from its start to past its deadline or forecast. The plan is a
 * dashed line from all of its scope at its start to none at the end of its deadline week; what happened is a solid line
 * through the progress the turn loop recorded as each turn began, ending at the project as it stands; and, once it has a
 * pace, a dotted line from there to none at the end of the week it lands in, red when that is after the deadline. Lines
 * mark the current week and the deadline. Inline SVG, named for assistive technology by one sentence that says the same.
 */

const SVG = 'http://www.w3.org/2000/svg';
const W = 300;
const H = 110;
const PAD = 6;

export interface Burndown {
  chart: SVGSVGElement;
  /** What the lines are, and the weeks the chart spans. */
  caption: string;
}

interface Project {
  name: string;
  progress: number;
  scope: number;
  startWeek: number;
  deadlineWeek: number;
}

function el(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** The points of what happened: each turn's record up to now, then the project as it stands, one point a week. */
export function burndownPoints(p: Project, log: readonly ProgressPoint[], week: number): { week: number; left: number }[] {
  const points = log.filter((x) => x.week < week).map((x) => ({ week: x.week, left: Math.max(0, x.scope - x.progress) }));
  return [...points, { week, left: Math.max(0, p.scope - p.progress) }];
}

// @spec UI-WEEK-033
export function burndown(p: Project, log: readonly ProgressPoint[], week: number, land: number | null, forecast: string | null, label: (week: number) => string): Burndown {
  const points = burndownPoints(p, log, week);
  const from = Math.min(p.startWeek, points[0]!.week);
  const to = Math.max(p.deadlineWeek + 1, week + 1, land === null ? 0 : land + 1);
  const top = Math.max(1, p.scope, ...log.map((x) => x.scope));
  const x = (w: number) => PAD + ((w - from) / (to - from)) * (W - 2 * PAD);
  const y = (left: number) => PAD + (1 - left / top) * (H - 2 * PAD);
  const at = (w: number, left: number) => `${x(w).toFixed(1)},${y(left).toFixed(1)}`;
  const leftPct = 100 - Math.floor((Math.min(p.progress, p.scope) / p.scope) * 100);
  const late = land !== null && land > p.deadlineWeek;

  const chart = el('svg', {
    viewBox: `0 0 ${W} ${H}`, width: W, height: H, preserveAspectRatio: 'none', role: 'img', focusable: 'false', class: 'burndown', 'data-part': 'burndown',
    'aria-label': `Burndown of ${p.name}: ${leftPct}% of its scope left in ${label(week)}; the plan reaches none by the end of ${label(p.deadlineWeek)}${forecast ? '; ' + forecast : ''}.`,
  }) as SVGSVGElement;
  chart.appendChild(el('line', { x1: PAD, y1: y(0), x2: W - PAD, y2: y(0), 'data-part': 'axis' }));
  chart.appendChild(el('line', { x1: x(p.deadlineWeek + 1), y1: PAD, x2: x(p.deadlineWeek + 1), y2: y(0), 'data-part': 'deadline' }));
  chart.appendChild(el('line', { x1: x(week), y1: PAD, x2: x(week), y2: y(0), 'data-part': 'today' }));
  const planScope = log[0]?.scope ?? p.scope;
  chart.appendChild(el('polyline', { points: `${at(p.startWeek, Math.min(planScope, top))} ${at(p.deadlineWeek + 1, 0)}`, 'data-part': 'plan' }));
  chart.appendChild(el('polyline', { points: points.map((pt) => at(pt.week, pt.left)).join(' '), 'data-part': 'actual', 'data-points': points.length }));
  if (land !== null && points.at(-1)!.left > 0) {
    chart.appendChild(el('polyline', { points: `${at(week, points.at(-1)!.left)} ${at(land + 1, 0)}`, 'data-part': 'forecast', 'data-late': String(late) }));
  }
  const caption = `Scope left, ${label(from)} to ${label(to - 1)}. Dashed: the plan. Solid: so far.${land === null ? '' : ' Dotted: at this pace.'}`;
  return { chart, caption };
}

/**
 * The project's timeline as the button that opens its burndown under it; closed at first, and kept as the player left it
 * across redraws, as page state.
 */
// @spec UI-WEEK-033
export function burndownFold(ctx: ScreenContext, id: string, t: { name: string; timeline: SVGSVGElement; burndown: Burndown }): HTMLDetailsElement {
  const key = `burndown:${id}`;
  return h(
    'details',
    { 'data-burndown': id, class: 'burndown-fold', open: ctx.drafts.get(key)?.open === 'true', onToggle: (e: Event) => ctx.drafts.set(key, { open: String((e.target as HTMLDetailsElement).open) }) },
    h('summary', { title: `Burndown of ${t.name}` }, t.timeline, h('span', { class: 'visually-hidden' }, `Burndown of ${t.name}`),
      // What the timeline opens, in sight: a bar that looks like a picture does not look like a button.
      h('span', { class: 'burndown-cue', 'data-part': 'burndown-cue', 'aria-hidden': 'true' }, icon('burndown'), 'Burndown')),
    h('div', { class: 'burndown-body' }, t.burndown.chart, h('p', { class: 'burndown-caption', 'data-field': 'burndown-caption' }, t.burndown.caption)),
  ) as HTMLDetailsElement;
}
