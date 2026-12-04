/**
 * Projects on a timeline: each a bar from its start to its deadline on an axis the panel's projects share, filled to the
 * share done, a line at the current week, and a forecast of the week it lands at its pace so far, with the weeks past the
 * deadline drawn in the warning colour. Inline SVG, hidden from assistive technology: the card's words say the same.
 */

const SVG = 'http://www.w3.org/2000/svg';

export interface TimelineProject {
  progress: number;
  scope: number;
  startWeek: number;
  deadlineWeek: number;
}

/**
 * The game week a project lands in at its average pace so far: its start plus the weeks that pace needs to cover its scope,
 * never before the current week. Null before it has a pace (no week worked, or nothing done). It runs past the deadline
 * exactly when the project is behind schedule, since both compare the pace with the one the deadline asks.
 */
// @spec UI-LINE-020
export function forecastWeek(p: TimelineProject, week: number): number | null {
  const elapsed = week - p.startWeek;
  if (p.progress >= p.scope) return week;
  if (elapsed <= 0 || p.progress <= 0) return null;
  const pace = p.progress / elapsed;
  return Math.max(week, p.startWeek + Math.ceil(p.scope / pace - 1e-9));
}

/** The weeks the panel's timelines share: from the earliest start to past the latest deadline, forecast or current week. */
export function timelineRange(projects: readonly TimelineProject[], week: number): { from: number; to: number } {
  const from = Math.min(week, ...projects.map((p) => p.startWeek));
  const to = Math.max(week + 1, ...projects.map((p) => Math.max(p.deadlineWeek + 1, (forecastWeek(p, week) ?? 0) + 1)));
  return { from, to };
}

function el(tag: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/** One project's bar on the shared axis; a week takes ten units, and week w spans [w, w + 1). */
// @spec UI-LINE-020
export function projectTimeline(p: TimelineProject, week: number, range: { from: number; to: number }): SVGSVGElement {
  const U = 10;
  const x = (w: number) => (w - range.from) * U;
  const W = (range.to - range.from) * U;
  const land = forecastWeek(p, week);
  const late = land !== null && land > p.deadlineWeek;
  const svg = el('svg', {
    viewBox: `0 0 ${W} 16`, width: W, height: 16, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false',
    class: 'timeline', 'data-part': 'timeline', 'data-from': range.from, 'data-to': range.to,
    ...(land === null ? {} : { 'data-land': land }), 'data-late': String(late),
  }) as SVGSVGElement;
  const planEnd = x(p.deadlineWeek + 1);
  svg.appendChild(el('rect', { x: 0, y: 7, width: W, height: 2, 'data-part': 'track' }));
  svg.appendChild(el('rect', { x: x(p.startWeek), y: 3, width: planEnd - x(p.startWeek), height: 10, rx: 2, 'data-part': 'plan' }));
  const done = Math.min(1, p.progress / p.scope) * (planEnd - x(p.startWeek));
  svg.appendChild(el('rect', { x: x(p.startWeek), y: 3, width: done, height: 10, rx: 2, 'data-part': 'done' }));
  if (late) svg.appendChild(el('rect', { x: planEnd, y: 5, width: x(land + 1) - planEnd, height: 6, rx: 1, 'data-part': 'late' }));
  if (land !== null) svg.appendChild(el('rect', { x: x(land + 1) - 1.5, y: 1, width: 3, height: 14, rx: 1, 'data-part': 'forecast', 'data-week': land }));
  svg.appendChild(el('rect', { x: x(week) - 0.75, y: 0, width: 1.5, height: 16, 'data-part': 'today', 'data-week': week }));
  return svg;
}

/** The forecast in words, in the weeks players count from 1: "on pace for week 12", or "on pace for week 15, 2 weeks late". */
// @spec UI-LINE-020
export function forecastWords(p: TimelineProject, week: number): string | null {
  const land = forecastWeek(p, week);
  if (land === null) return null;
  const late = land - p.deadlineWeek;
  return `on pace for week ${land + 1}${late > 0 ? `, ${late} week${late === 1 ? '' : 's'} late` : ''}`;
}

/** The level's turn, for words: its name, its length in weeks, and the week the level began, from which turns count. */
export interface TurnWords {
  name: 'month' | 'quarter';
  weeks: number;
  levelStartWeek: number;
}

/**
 * The forecast in the level's turns, counted from 1 at the level's start as deadlines are: "on pace for month 7", or
 * "on pace for month 7, 5 weeks late", the lateness in weeks since a turn is too coarse to say it.
 */
// @spec UI-SENIOR-023, UI-DIR-023
export function forecastTurnWords(p: TimelineProject, week: number, turn: TurnWords): string | null {
  const land = forecastWeek(p, week);
  if (land === null) return null;
  const late = land - p.deadlineWeek;
  const n = Math.floor((land - turn.levelStartWeek) / turn.weeks) + 1;
  return `on pace for ${turn.name} ${n}${late > 0 ? `, ${late} week${late === 1 ? '' : 's'} late` : ''}`;
}

/**
 * Timelines for a panel's projects on one shared axis: given each project's id, its share and deadline as the panel shows
 * them, and the week each began in the simulation, a function from a project to its timeline and its forecast in words.
 */
export function panelTimelines(
  projects: readonly { id: string; progress: number; scope: number; deadlineWeek: number }[],
  startOf: (id: string) => number | undefined,
  week: number,
  turn?: TurnWords,
): (p: { id: string }) => [SVGSVGElement, string | null] {
  const timed = new Map(projects.map((p) => [p.id, { progress: p.progress, scope: p.scope, deadlineWeek: p.deadlineWeek, startWeek: startOf(p.id) ?? week }]));
  const range = timelineRange([...timed.values()], week);
  return (p) => {
    const t = timed.get(p.id)!;
    return [projectTimeline(t, week, range), turn ? forecastTurnWords(t, week, turn) : forecastWords(t, week)];
  };
}
