/**
 * Projects on a timeline: each a bar from its start to its deadline on an axis the panel's projects share, filled to the
 * share done, a line at the current week, and a forecast of the week it lands at its pace so far, with the weeks past the
 * deadline drawn in the warning colour. Inline SVG, hidden from assistive technology: the card's words say the same.
 */

import type { ProgressPoint } from '../loop';
import { burndown, type Burndown } from './burndown';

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

/** How far a forecast lands from its deadline: ", 2 weeks late", ", 3 weeks to spare", or nothing in the deadline week itself. */
function slackWords(land: number, deadlineWeek: number): string {
  const off = land - deadlineWeek;
  if (off === 0) return '';
  const n = Math.abs(off);
  return `, ${n} week${n === 1 ? '' : 's'} ${off > 0 ? 'late' : 'to spare'}`;
}

/** The forecast in words, in the weeks players count from 1: "on pace for week 12, 3 weeks to spare", or "on pace for week 15, 2 weeks late". */
// @spec UI-LINE-020
export function forecastWords(p: TimelineProject, week: number): string | null {
  const land = forecastWeek(p, week);
  if (land === null) return null;
  return `on pace for week ${land + 1}${slackWords(land, p.deadlineWeek)}`;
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
// @spec UI-SENIOR-023, UI-DIR-023, UI-VP-020
export function forecastTurnWords(p: TimelineProject, week: number, turn: TurnWords): string | null {
  const land = forecastWeek(p, week);
  if (land === null) return null;
  const n = Math.floor((land - turn.levelStartWeek) / turn.weeks) + 1;
  return `on pace for ${turn.name} ${n}${slackWords(land, p.deadlineWeek)}`;
}

/** A week as the level counts it, from 1: "week 12" at the line manager, else the turn it falls in ("month 3"). */
export function weekLabel(week: number, turn?: TurnWords): string {
  if (!turn) return `week ${week + 1}`;
  const n = Math.floor((week - turn.levelStartWeek) / turn.weeks) + 1;
  return n >= 1 ? `${turn.name} ${n}` : 'before this job began';
}

/** A project as its panel draws it: its timeline, its forecast in words, and its burndown with the words that read it. */
export interface Timed {
  name: string;
  timeline: SVGSVGElement;
  forecast: string | null;
  burndown: Burndown;
}

/** What the panel's timelines read from the run: the simulation's start weeks and the loop's record of progress. */
export interface TimelineSource {
  sim: { week: number; projects: Readonly<Record<string, { startWeek: number }>> };
  progressLog: Readonly<Record<string, readonly ProgressPoint[]>>;
}

/**
 * Timelines for a panel's projects on one shared axis: given each project's id, name, share and deadline as the panel shows
 * them, a function from a project to its timeline, its forecast in words and its burndown.
 */
export function panelTimelines(
  projects: readonly { id: string; name: string; progress: number; scope: number; deadlineWeek: number }[],
  source: TimelineSource,
  turn?: TurnWords,
): (p: { id: string }) => Timed {
  const week = source.sim.week;
  const timed = new Map(projects.map((p) => [p.id, { name: p.name, progress: p.progress, scope: p.scope, deadlineWeek: p.deadlineWeek, startWeek: source.sim.projects[p.id]?.startWeek ?? week }]));
  const range = timelineRange([...timed.values()], week);
  return (p) => {
    const t = timed.get(p.id)!;
    const forecast = turn ? forecastTurnWords(t, week, turn) : forecastWords(t, week);
    return { name: t.name, timeline: projectTimeline(t, week, range), forecast, burndown: burndown(t, source.progressLog[p.id] ?? [], week, forecastWeek(t, week), forecast, (w) => weekLabel(w, turn)) };
  };
}
