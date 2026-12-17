import { apply, movedAsDid, newRun, weeksToReview, type AnyLevel, type Command, type Dependencies, type HabitDid, type Run, type WeekMoment } from '../loop';
import { promisesAt } from '../levels/promises';
import { holdsNow } from './org';
import { MAX_SAVE_BYTES, contentFingerprint, parseSave, restore, toSave } from '../save';
import type { ContentError, Situation } from '../situations';
import { REVIEW_TUNING, ratingFor, verdictOf, type Measure, type Standing, type TowardPromotion, type Verdict } from '../review';
import { RATING_TONES, bandWord } from './bands';
import { h, type Child } from './dom';
import { RATINGS, compareCodeUnits } from '../sim';
import { closeOnPressOutside, popover } from './popover';
import { aimGauge, battery, icon, type IconName } from './icons';
import { face, reactFaces, type FaceMemory } from './faces';
import { crew, hero, turnTiles } from './start-art';
import { handoverPicture, skillPips } from './handover-art';
import { pictureRecaps } from './recap-art';
import { pictureScene } from './scene-art';
import { lineManagerRenderer } from './line-manager';
import { seniorManagerRenderer } from './senior-manager';
import { directorRenderer } from './director';
import { vpRenderer } from './vp';
import { band } from '../levels/line-manager';
import { emphasis } from './text';

export interface AppOptions {
  content: Situation[];
  contentErrors: ContentError[];
  /** True in the development build, so authors see content errors and players do not. */
  showContentErrors: boolean;
  deps: Dependencies;
  newSeed: () => number;
  /** The version the build stamped, shown on the start screen. */
  version: string;
  /** Start on an existing run instead of the start screen. */
  run?: Run;
  /** Where the run is saved (the browser's localStorage in the game). Without it, the game plays without saving. */
  storage?: SaveStorage;
  /** Calls back with the key when another tab changes storage (null when it cleared everything); the browser's storage event in the game. */
  watchStorage?: (listener: (key: string | null) => void) => void;
}

/** The part of the browser's Storage the app uses. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const SAVE_KEY = 'manager-simulator.save';

/** The start screen's pitch: the whole climb, not only the level that can be played today. */
const PITCH =
  'Start with a team of five engineers and a pager. Earn your way to managing managers, then a whole organization, and learn a new job at every step.';

/** A rung of the start screen's career ladder, and the level modules it stands for (none listed: any other level). */
interface Rung {
  level: string;
  manages: string;
  turn: string;
  levels?: string[];
}

/** The career ladder, from where a run starts upward (the HLD's career levels). */
const LADDER: Rung[] = [
  { level: 'Line manager', manages: 'a team of five engineers', turn: 'a week', levels: ['line-manager'] },
  { level: 'Senior manager', manages: 'several teams, through their managers', turn: 'a month', levels: ['senior-manager'] },
  // Director and above may span several levels (director, VP): any level module the lower rungs don't name.
  { level: 'Director and above', manages: 'an organization', turn: 'a quarter' },
];
const LOWER_RUNG_LEVELS = new Set(LADDER.flatMap((r) => r.levels ?? []));

/** The game is not open source: the year is that of first publication. */
const COPYRIGHT = '© 2026 Twelve Chairs Software. All rights reserved.';

/** What the start screen says the game is not (the HLD's non-goals, on the page). */
export const DISCLAIMER =
  "Manager Simulator is a game. Its people, companies and situations are fictional, and its outcomes are simplified for play. It is not management, career, legal or HR advice; don't use it to make real decisions about real people.";

export type AppState = { screen: 'start'; seed: number } | { screen: 'run'; run: Run };

/** How a send is followed up: whether focus stays on the control, and what to do once the command applies. */
export interface SendOptions {
  /** Keep focus on the control that sent it, rather than moving it to the scene (a habit change). */
  keepFocus?: boolean;
  onApplied?: () => void;
}

/** What a screen needs from the app: the run, a way to send a command, and the error for a control. */
export interface ScreenContext {
  run: Run;
  deps: Dependencies;
  /** The active level's view of the run, computed once per redraw. */
  view: unknown;
  /** Sends a command; `control` names where to show an error if the loop refuses it. */
  send: (command: Command, control: string, options?: SendOptions) => void;
  /** The error message for a control, if its last command was refused. */
  errorFor: (control: string) => Child;
  /** Page state that survives a redraw, by key. */
  drafts: Map<string, Record<string, string>>;
  /** Redraws the page, for a control that changes only page state (a calibration move). */
  refresh: () => void;
}

/** A change chip: what moved, said in words, and whether it is good or bad for the player. */
export interface Chip {
  key: string;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}

/** A level's moment as the scene shows it. */
export interface MomentDetails {
  title: string;
  text: string;
  /** Anything the level shows under the text, such as the work's difficulty. */
  detail?: Exclude<Child, undefined>;
  choices: { id: string; label: string; note?: string }[];
}

/** What a career level contributes to the week screen. */
/** Which way a choice moved a project's risk, tech debt or progress in the simulation: 1 up, -1 down, 0 not at all. */
/** Which way a choice moved a person's value in the simulation: 1 up, -1 down, 0 not at all. */
export type PersonShift = (personId: string, field: 'stress' | 'motivation' | 'trust') => number;
export type ProjectShift = (projectId: string, field: 'risk' | 'techDebt' | 'progress') => number;

export interface LevelRenderer {
  panels(ctx: ScreenContext): Child;
  /** The habit controls for Before Monday, each with a line on what it does. */
  habits(ctx: ScreenContext): Child;
  moment(ctx: ScreenContext, momentId: string): MomentDetails | undefined;
  /** Chips for a choice's effects, from the level's view before and after; `moved` says which way a person's value moved under the bands. */
  chips(before: unknown, after: unknown, moved?: PersonShift, shift?: ProjectShift): Chip[];
  /** The level's part of the recap: what changed, shown at once, and the routine, folded into The whole week. */
  /** also: what the turn recorded that asks nothing of the player, shown first in The whole turn (UI-WEEK-054). */
  recap(run: Run, recap: unknown): { changes: Child; routine: Child; also?: Child };
  /** The turn just ended's most telling change with its cause, in one line, for the next turn's first moment; none when nothing has a cause. */
  lastTurn?(recap: unknown): string | null;
  status(view: unknown): { energy: number; reputation: number; goals: { id: string; text: string; progress: string }[]; edge?: { at: boolean; weeks: number; limit: number } };
  /** A measure's name on the review screen, when the level names it (a goal by its text). */
  measureName(view: unknown, id: string): string | undefined;
  /** A measure's value in words on the review screen, when the level knows the measure. */
  measureValue(view: unknown, id: string, value: number): string | undefined;
  /** What keeps a kind of promise at this level (a stay conversation's, by the want it serves), for the recap's promise line. */
  promiseKeeps?(kindId: string): string | undefined;
  /** For a stay promise that does not hold now: what would make it hold, by the habit and setting that serve it (UI-PROMISE-008). */
  promiseFix?(kindId: string, name: string): string | undefined;
  /** What moves one of the level's measures, for the review to say beside a measure that held the rating back. */
  measureLever(id: string, view?: unknown): string | undefined;
  /** The level's lines of the career summary at the end of a run. */
  career(view: unknown): Child;
  /** The level's turn: a week, a month or a quarter. */
  turn: Turn;
  /** For a level reached by promotion: the handover's question and how it describes the outside hire. */
  handover?: { question: (team: string) => string; hire: string; trade: string };
  /** The level's How to play topics. */
  help: readonly { id: string; title: string; text: string }[];
  /** The scene before the level's first turn: where it is set, its heading and its line. */
  firstTurn: { where: string; heading: string; intro: string };
  /** The review's outcome and the run's ending for staying at the level. */
  stayed: { outcome: string; ending: string };
}

export type Turn = 'week' | 'month' | 'quarter';
/** Weeks in each kind of turn. */
const STEP: Record<Turn, number> = { week: 1, month: 4, quarter: 13 };

const RENDERERS: Record<string, LevelRenderer> = { 'line-manager': lineManagerRenderer, 'senior-manager': seniorManagerRenderer, director: directorRenderer, vp: vpRenderer };

/** What the handover screen calls the level a promotion leads to. */
const LEVEL_NAMES: Record<string, string> = { 'line-manager': 'line manager', 'senior-manager': 'senior manager', director: 'director', vp: 'VP' };
/** The run's current level by name. */
const levelName = (run: Run) => LEVEL_NAMES[run.levelId] ?? run.levelId;

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
/** Where in the turn a moment falls: its day and time, and in a month or a quarter its week (UI-WEEK-016). */
const when = (m: { day: number; time: string }, turn: Turn = 'week') =>
  turn !== 'week' ? `Week ${Math.floor(m.day / 5) + 1}, ${DAYS[m.day % 5] ?? ''} ${m.time}` : `${DAYS[m.day] ?? ''} ${m.time}`;
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/**
 * What an answered situation goes back to: the earlier moment's title, how long ago in the level's turns, and what the
 * player chose there, so a choice that comes back is seen to.
 */
// @spec UI-WEEK-042
export function cameFromWords(from: NonNullable<WeekMoment['cameFrom']>, week: number, turn: keyof typeof TURN_LENGTH): string {
  const n = Math.round((week - from.week) / TURN_LENGTH[turn]);
  const ago = n < 1 ? `earlier this ${turn}` : n === 1 ? `last ${turn}` : `${timeWords(week - from.week, turn)} ago`;
  return `${from.title}, ${ago}, where you chose “${from.choice}”`;
}

/** What an open situation goes back to, said before it is answered, as its reaction will say it. */
function situationCameFrom(run: Run, momentId: string, turn: keyof typeof TURN_LENGTH): Child {
  const from = run.presented.find((x) => x.id === momentId)?.cameFrom;
  return from ? h('p', { 'data-part': 'came-from', class: 'came-from' }, `This goes back to ${cameFromWords(from, run.sim.week, turn)}.`) : null;
}

/** Weeks in the level's turns, rounded: "13 weeks", "6 months", "2 quarters". */
const TURN_LENGTH = { week: 1, month: 4, quarter: 13 } as const;
export function timeWords(weeks: number, turn: keyof typeof TURN_LENGTH): string {
  const n = Math.round(weeks / TURN_LENGTH[turn]);
  return `${n} ${turn}${n === 1 ? '' : 's'}`;
}

/** Each career line's icon, by the field it shows: the weeks, the reviews, projects shipped, who joined, who left. */
// @spec UI-END-006
function careerIcon(field: string): IconName {
  if (field === 'weeks') return 'calendar';
  if (field === 'ratings') return 'review';
  if (field === 'shipped') return 'check';
  if (field === 'months' || field === 'quarters') return 'hourglass';
  if (field === 'joined' || field.endsWith('-joined')) return 'plus';
  if (field === 'left' || field.endsWith('-let-go')) return 'door';
  return 'dot';
}

/**
 * Starts each line of a career list with its icon, and marks the lines with nothing to say ("nobody") and the time at a
 * level, which the level's heading and the ladder already say, so the screen can leave them out of sight.
 */
// @spec UI-END-008
function withCareerIcons(list: HTMLElement): HTMLElement {
  for (const li of list.querySelectorAll<HTMLElement>(':scope > li')) {
    const value = li.querySelector<HTMLElement>('[data-field]');
    const field = value?.dataset.field ?? '';
    li.prepend(icon(careerIcon(field)));
    li.classList.add('with-icon');
    if (value?.textContent === 'nobody') li.dataset.quiet = 'empty';
    if (field === 'months' || field === 'quarters') li.dataset.quiet = 'repeat';
  }
  return list;
}
const NUMBER_WORDS: Record<number, string> = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };

/** The reaction to the player's last choice, waiting to be read; only the page remembers it. */
interface Reaction {
  momentId: string;
  chips: Chip[];
  passed: WeekMoment[];
}

const OUTCOMES = {
  continue: 'You are continuing in your role.',
  promote: 'You are being promoted.',
  managedOut: 'You are being managed out.',
} as const;

const VERDICTS = { above: 'above target', at: 'on target', below: 'below target' } as const;
const VERDICT_ICONS = { above: 'up', at: 'dot', below: 'down' } as const;
/** Each review outcome's icon. */
const OUTCOME_ICONS = { promote: 'promotion', continue: 'check', stayed: 'flag', managedOut: 'door' } as const;
/** Each review measure's icon, across the levels; a goal is a target, and a measure not named here a dot. */
// @spec UI-REVIEW-010
const MEASURE_ICONS: Record<string, IconName> = {
  completedOnTime: 'check', projectsOnTime: 'check', onScheduleShare: 'hourglass',
  regrettedQuits: 'door', regrettedAttrition: 'door',
  motivation: 'heart', stress: 'gauge', oneOnOneShare: 'chat',
  managerGrowth: 'promotion', healthHeld: 'people', calibrationQuality: 'scale',
  betsLanded: 'goals', prioritiesLanded: 'flag',
  executiveConfidence: 'eye', ceoConfidence: 'eye', peerConfidence: 'people',
  reputation: 'star',
};
const measureIcon = (id: string): IconName => MEASURE_ICONS[id] ?? (id.startsWith('goal:') ? 'goals' : 'dot');
/** Each debrief's icon: dealt with, let wait, passed. */
// @spec UI-REVIEW-012
const DEBRIEF_ICONS = { resolved: 'check', ignored: 'inbox', expired: 'hourglass' } as const;
/** How the period's moments went, counted in the folded list's summary. */
const DEBRIEF_COUNT_WORDS = { resolved: 'dealt with', ignored: 'let wait', expired: 'passed' } as const;

/** A paragraph's sentences, each with its full stop, for a list that reads a line a sentence. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[A-Z])/).filter((s) => s.length > 0);
}

/** The review period in words, from its length in weeks: "the quarter", "these six months", "the year". */
// @spec UI-REVIEW-013
export function periodWords(weeks: number | undefined): string {
  const months = Math.round(((weeks ?? 13) / 13) * 3);
  if (months === 3) return 'the quarter';
  if (months === 12) return 'the year';
  return `these ${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'][months] ?? months} months`;
}
/** Each ending's icon. */
const ENDING_ICONS: Record<string, IconName> = { burnout: 'battery-empty', managedOut: 'door', stayed: 'flag', completed: 'trophy' };

/** The five ratings from below to outstanding, each named, the one reached marked in its colour. */
// @spec UI-REVIEW-008
function ratingScale(reached: string): HTMLElement {
  return h('div', { 'data-part': 'rating-scale', class: 'rating-scale', 'aria-hidden': 'true' },
    RATINGS.map((r) => h('span', { 'data-rating': r, 'data-tone': RATING_TONES[r]!, ...(r === reached ? { 'data-reached': true } : {}) }, r)));
}

/** Where the player stands toward promotion, in words; nothing once the review promotes or ends the run. */
const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const TOWARD_PROMOTION: Record<'oneMore' | 'twoInARow' | 'outOfTime', (reviewsLeft: number) => string> = {
  oneMore: (left) => `One more review rated exceeds or better and you'll be promoted.${left === 1 ? " It's your last review at this level." : ''}`,
  twoInARow: (left) => `Promotion takes two reviews in a row rated exceeds or better, and ${COUNTS[left] ?? left} are left at this level.`,
  outOfTime: () => "There aren't enough reviews left at this level for a promotion. Your reviews still count: ratings of partial or below put you on a plan and can end the run, and the end of the run tells who you kept and who you lost.",
};
/**
 * Where the player stands toward promotion, in a phrase the header keeps in view: "Promotion" in muted text, then the
 * rest. `opensIn` is the time until promotion opens.
 */
// @spec UI-WEEK-025
function promotionStatus(p: TowardPromotion | null | undefined, opensIn: string): HTMLElement {
  const rest = !p || p.kind === 'notOpenYet' ? `opens in ${opensIn}` : p.kind === 'oneMore' ? 'after 1 more strong review' : p.kind === 'twoInARow' ? 'after 2 strong reviews in a row' : null;
  return rest
    ? h('span', { 'data-part': 'promotion-status' }, h('span', { class: 'stat-label' }, 'Promotion '), h('span', { 'data-field': 'promotion-short' }, rest))
    : h('span', { 'data-part': 'promotion-status' }, h('span', { 'data-field': 'promotion-short' }, 'Too few reviews left for promotion'));
}

/** A level's panel opened from the header by an icon: the summary's words become its tooltip and hidden text. */
// @spec UI-LAYOUT-007
function asIconMenu(panel: HTMLDetailsElement, name: IconName, label: string): HTMLDetailsElement {
  const summary = panel.querySelector(':scope > summary');
  summary?.replaceChildren(icon(name), h('span', { class: 'visually-hidden' }, label));
  summary?.setAttribute('title', label);
  return panel;
}

/** What a habit did to who it moved, as the rest of a sentence, for one or several of them. */
const HABIT_PREDICATES: Record<HabitDid['moved'][number]['field'], (many: boolean, up: boolean) => string> = {
  trust: (many, up) => `${many ? 'trust' : 'trusts'} you ${up ? 'more' : 'less'}`,
  motivation: (many, up) => `${many ? 'are' : 'is'} ${up ? 'more' : 'less'} motivated`,
  skill: (_many, up) => (up ? 'grew' : 'lost ground'),
  stress: (many, up) => `${many ? 'are' : 'is'} ${up ? 'more' : 'less'} stressed`,
  risk: (many, up) => `${many ? 'are' : 'is'} ${up ? 'riskier' : 'steadier'}`,
  reputation: (many, up) => `${many ? 'are' : 'is'} ${up ? 'better' : 'less well'} regarded`,
};

/** One habit's line: what it moved, a clause for each set of names, the player's energy and standing last, in their own words. */
export function habitDidLine(d: HabitDid, named = ''): string {
  const bySubject = new Map<string, { names: string[]; predicates: string[] }>();
  const yours: string[] = [];
  for (const m of d.moved) {
    if (m.names.length === 1 && m.names[0] === 'you') {
      if (m.field === 'stress') yours.push(m.up ? 'it cost you energy' : 'it gave you energy back');
      if (m.field === 'reputation') yours.push(m.up ? 'your standing rose' : 'your standing fell');
      continue;
    }
    const names = m.names.filter((n) => n !== 'you');
    if (!names.length) continue;
    const key = names.join('\u0000');
    const s = bySubject.get(key) ?? { names, predicates: [] };
    // @spec UI-WEEK-046: one person the line's title already names is "they"
    s.predicates.push(HABIT_PREDICATES[m.field](names.length > 1 || (names.length === 1 && named.includes(names[0]!)), m.up));
    bySubject.set(key, s);
  }
  const clauses = [...bySubject.values()].map(({ names, predicates }) => {
    const shown = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} ${names.length - 3 === 1 ? 'other' : 'others'}`] : names;
    return `${names.length === 1 && named.includes(names[0]!) ? 'they' : listed(shown)} ${listed(predicates)}`;
  });
  const all = [...clauses, ...yours];
  return all.length ? `${d.habit}: ${all.join('; ')}.` : '';
}

/** The period's goals not yet met, in the turns left before the review, at any level. */
// @spec UI-LINE-021
function goalsAheadPart(run: Run, renderer: LevelRenderer): HTMLElement | null {
  const ahead = (run.level as { goalsAhead?: { weeks: number; goals: { text: string; progress: string }[] } }).goalsAhead;
  if (!ahead?.goals.length) return null;
  const turns = Math.max(1, Math.round(ahead.weeks / STEP[renderer.turn]));
  return h('div', { 'data-part': 'recap-goals-ahead' }, h('h3', {}, `Before your review in ${turns} ${renderer.turn}${turns === 1 ? '' : 's'}`), h('ul', {}, ahead.goals.map((g) => h('li', {}, `${g.text}: ${g.progress}.`))));
}

/**
 * The goals a review just set, first of what changed: they replace the last period's without notice otherwise, and a
 * player who learned last period's goals keeps playing to them.
 */
// @spec UI-WEEK-043
function newGoalsPart(run: Run, view: unknown): HTMLElement | null {
  const last = run.sim.player.ratingHistory.at(-1);
  const reviewed = last !== undefined && last.cause.kind === 'rule' && last.cause.ruleId === 'review.quarterly' && last.week === run.sim.week;
  const goals = (view as { goals?: { text: string; progress?: string }[] } | null)?.goals ?? [];
  if (!reviewed || !goals.length) return null;
  return h('div', { 'data-part': 'recap-new-goals' }, h('h3', {}, 'Your goals have changed'),
    h('p', {}, 'The review set new goals for the period ahead. Until your next review:'),
    h('ul', {}, goals.map((g) => h('li', {}, g.progress ? `${g.text}: ${g.progress}.` : `${g.text}.`))));
}

/** What the turn recorded that asks nothing of the player, under its own heading, or nothing when every part is empty. */
// @spec UI-WEEK-054
function alsoPart(also: Child, turn: string): HTMLElement | null {
  const parts = [also].flat(3).filter((c): c is HTMLElement => c instanceof HTMLElement && c.childElementCount > 0);
  return parts.length ? h('div', { 'data-part': 'recap-also', class: 'recap-also' }, h('h3', {}, `Also this ${turn}`), parts) : null;
}

/** What each moment answered in the turn just ended moved, in the habits' words, as something that changed. */
// @spec UI-WEEK-046
function choicesDidPart(moments: readonly WeekMoment[]): HTMLElement | null {
  const lines = moments.filter((m) => m.status === 'answered' && m.moved?.length).map((m) => habitDidLine(movedAsDid(m.title, m.moved!), m.title)).filter(Boolean);
  return lines.length ? h('div', { 'data-part': 'recap-choices-did' }, h('h3', {}, 'What your choices did'), h('ul', {}, lines.map((l) => h('li', {}, l)))) : null;
}

/** What a habit moved, as a shape: each field and way, and whether it was you or others, leaving out who the others were. */
const habitShape = (d: HabitDid) => d.moved.map((m) => `${m.field}:${m.up}:${m.names.includes('you')}:${m.names.some((n) => n !== 'you')}`).sort(compareCodeUnits).join(',');
/** Whether a habit moved the same things the same ways as the habit of that name in the turn before. */
const asBefore = (d: HabitDid, before: HabitDid[] | undefined) => {
  const b = before?.find((x) => x.habit === d.habit);
  return b !== undefined && habitShape(b) === habitShape(d);
};

/**
 * What the level's habits did in the turn just ended: among what changed, the line of each habit that did something new,
 * and nothing for those that did as the turn before; when any did, every line in the whole turn.
 */
// @spec UI-WEEK-039, UI-WEEK-048
function habitsDidParts(did: HabitDid[], before: HabitDid[] | undefined): { shown: HTMLElement | null; folded: HTMLElement | null } {
  const said = did.map((d) => ({ d, line: habitDidLine(d) })).filter((x) => x.line);
  if (!said.length) return { shown: null, folded: null };
  const part = (items: string[]) => h('div', { 'data-part': 'recap-habits-did' }, h('h3', {}, 'What your habits did'), h('ul', {}, items.map((l) => h('li', {}, l))));
  const same = said.filter((x) => asBefore(x.d, before));
  if (!same.length) return { shown: part(said.map((x) => x.line)), folded: null };
  const fresh = said.filter((x) => !same.includes(x)).map((x) => x.line);
  return { shown: fresh.length ? part(fresh) : null, folded: part(said.map((x) => x.line)) };
}

const VERDICT_WORDS: Record<Verdict, string> = { above: 'better than its target', at: 'on target', below: 'worse than its target' };

/**
 * What the next review counts, from the level's measures as it would assess them now: each measure but the goals, where
 * it stands, and how many more measures better than worse each top rating takes, so the score has a rubric before it comes.
 */
// @spec UI-WEEK-040
function reviewCounts(level: AnyLevel | undefined, run: Run, renderer: LevelRenderer, view: unknown, part = 'review-counts'): HTMLElement | null {
  if (!level) return null;
  const { reputation, thresholds } = REVIEW_TUNING;
  const own: Measure = { id: 'reputation', value: run.sim.player.reputation, target: reputation.target, tolerance: reputation.tolerance, better: 'higher' };
  const measures = [...level.assess(run.level, run.sim).measures, own];
  const n = measures.length;
  const takes = (share: number) => Math.ceil(share * n - 1e-9);
  return h('div', { 'data-part': part, class: 'review-counts' },
    h('h3', {}, 'What your review counts'),
    h('ul', {}, measures.filter((m) => !m.id.startsWith('goal:')).map((m) => {
      const verdict = verdictOf(m);
      return h('li', { 'data-measure': m.id }, `${renderer.measureName(view, m.id) ?? m.id}: `, h('span', { 'data-verdict': verdict }, VERDICT_WORDS[verdict]), '.');
    })),
    h('p', { 'data-field': 'rubric' }, `Your review scores these and your goals, ${n} in all: each counts +1 when it is better than its target or the goal is met, 0 on target, and −1 when it is worse or the goal is not met yet. Exceeds takes ${takes(thresholds.exceeds)} more better than worse; outstanding, ${takes(thresholds.outstanding)}.`),
    h('p', { 'data-field': 'tally' }, tallyWords(measures)));
}

/**
 * What the review counts, short, for the recap of the turn before a review: what is worse than its target and the count,
 * the whole of it being under the header's goals.
 */
// @spec UI-WEEK-041
function reviewCountsShort(level: AnyLevel, run: Run, renderer: LevelRenderer, view: unknown): HTMLElement {
  const { reputation } = REVIEW_TUNING;
  const own: Measure = { id: 'reputation', value: run.sim.player.reputation, target: reputation.target, tolerance: reputation.tolerance, better: 'higher' };
  const measures = [...level.assess(run.level, run.sim).measures, own];
  const worse = measures.filter((m) => !m.id.startsWith('goal:') && verdictOf(m) === 'below');
  return h('div', { 'data-part': 'recap-review-counts', class: 'review-counts' },
    h('h3', {}, 'What your review counts'),
    worse.length
      ? h('ul', {}, worse.map((m) => h('li', { 'data-measure': m.id }, `${renderer.measureName(view, m.id) ?? m.id}: `, h('span', { 'data-verdict': 'below' }, VERDICT_WORDS.below), '.')))
      : h('p', { 'data-field': 'none-worse' }, 'Nothing is worse than its target.'),
    h('p', { 'data-field': 'tally' }, tallyWords(measures)),
    h('p', { 'data-field': 'where' }, 'Every measure and how the score is counted are under Your goals, in the header.'));
}

/** The count as things stand: how many better and worse, the score and the rating it reaches on the count alone. */
// @spec UI-WEEK-040
function tallyWords(measures: Measure[]): string {
  const better = measures.filter((m) => verdictOf(m) === 'above').length;
  const worse = measures.filter((m) => verdictOf(m) === 'below').length;
  const score = better - worse;
  const signed = `${score > 0 ? '+' : score < 0 ? '−' : ''}${Math.abs(score)}`;
  return `As things stand: ${better} better, ${worse} worse, a score of ${signed}, which on the count alone is ${ratingFor(score / measures.length)}.`;
}

/** The reviews at the active level, in order: each rating in words and as a mark in its tone. */
// @spec UI-WEEK-038
function reviewsHere(run: Run): HTMLElement | null {
  const ratings = run.sim.player.ratingHistory.filter((r) => r.week >= run.levelStartWeek && r.cause.kind === 'rule' && r.cause.ruleId === 'review.quarterly').map((r) => r.rating);
  if (!ratings.length) return null;
  return h('p', { class: 'reviews-here', 'data-field': 'reviews-here' }, 'Your reviews here: ', h('span', { 'data-field': 'ratings-here' }, ratings.join(', ')),
    h('span', { class: 'rating-marks', 'aria-hidden': 'true' }, ratings.map((r) => h('span', { 'data-rating': r, 'data-tone': RATING_TONES[r] ?? 'mid', title: r }))));
}

/** Where the player stands toward promotion, as the review screen and the header say it. */
function towardPromotionLine(p: TowardPromotion): string | null {
  if (p.kind === 'notOpenYet') return `Promotion opens in ${p.reviews} reviews, then takes two in a row rated exceeds or better.`;
  if (p.kind === 'promoted' || p.kind === 'ended') return null;
  return TOWARD_PROMOTION[p.kind]('reviewsLeft' in p ? p.reviewsLeft : 0);
}

/** What each kind of handover choice costs the team the player leaves as a line manager. */
const HANDOVER_TRADE =
  'Someone from the team leaves it an engineer short, and starts out managing at learning, or at developing if they trust you and want to grow. An outside hire keeps every engineer, but a stranger in charge unsettles the team at first.';

const PLAN_NEXT = {
  coaching: 'One more review rated partial or below puts you on an improvement plan.',
  pip: "One more review rated partial or below and you'll be managed out.",
} as const;

/** Names joined as a sentence lists them: "a", "a and b", "a, b and c". */
const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** What kept a rating from exceeds, or that nothing was below target. */
function heldBackLine(ids: string[], name: (id: string) => string): string {
  if (ids.length === 0) return 'Every measure was on target or better; exceeds takes more of them above target.';
  return `What kept this from exceeds: ${listed(ids.map(name))}.`;
}

/** The standing's words: margins, the way to promotion, what held the rating back and what moves it, and the plan's next step. */
// @spec UI-REVIEW-002, UI-REVIEW-003
function standingLines(s: Standing, name: (id: string) => string, lever: (id: string) => string | undefined, before: TowardPromotion | null = null): Child[] {
  const p = s.promotion;
  // @spec UI-REVIEW-015: a streak that broke says so, rather than the same goal read again
  const broke = before?.kind === 'oneMore' && p.kind !== 'promoted' ? "Your last review was exceeds or better and this one wasn't, so the count starts again." : null;
  const line = towardPromotionLine(p);
  const toward = broke ? [broke, line].filter(Boolean).join(' ') : line;
  const held = s.heldBack ? heldBackLine(s.heldBack, name) : null;
  const levers = (s.heldBack ?? []).flatMap((id) => {
    const what = lever(id);
    return what ? [h('li', { 'data-lever': id }, `${name(id)}: ${what}.`)] : [];
  });
  return [
    s.marginUp ? h('p', { class: 'margin', 'data-field': 'margin' }, `One measure a step better would have made it ${s.marginUp}${s.nearestUp?.length ? `; the nearest were ${listed(s.nearestUp.map(name))}` : ''}.`) : null,
    s.marginDown ? h('p', { class: 'margin', 'data-field': 'margin' }, `One measure a step worse would have made it ${s.marginDown}.`) : null,
    toward ? h('p', { class: 'standing', 'data-field': 'promotion' }, toward) : null,
    held ? h('p', { class: 'standing', 'data-field': 'held-back' }, held) : null,
    levers.length ? h('ul', { class: 'standing', 'data-field': 'levers' }, levers) : null,
    s.plan ? h('p', { class: 'standing plan', 'data-field': 'plan' }, PLAN_NEXT[s.plan]) : null,
  ];
}

/** People the player would have kept who left, said plainly when they were within what the review allows: they counted. */
// @spec UI-REVIEW-005
function lossesLine(measures: readonly { id: string; value: number; verdict: 'below' | 'at' | 'above' }[]): Child {
  const m = measures.find((x) => x.id === 'regrettedAttrition' || x.id === 'regrettedQuits');
  if (!m || m.value <= 0 || m.verdict === 'below') return null;
  const n = Math.round(m.value);
  return h('p', { class: 'standing', 'data-field': 'losses' }, `${n} ${n === 1 ? 'person' : 'people'} you'd have kept left this period. That counted, but it is within what the review allows, so it didn't hold the rating down.`);
}

/** What happened to a situation, in the words the recap uses. */
const DEBRIEF_STATUS = { resolved: 'You dealt with it', ignored: 'You let it wait', expired: 'It passed before you got to it' } as const;

/** What happened to a moment that was not answered, as the recap says it. */
const MOMENT_OUTCOMES: Partial<Record<WeekMoment['status'], string>> = { waited: 'You let it wait.', expired: 'It passed.' };

/** A debrief's lesson: the situation's own when it was dealt with, its lesson for waiting when it was let wait and has one. */
function debriefLesson(d: { status: string; situationId: string; debrief?: string }, waitDebriefs: ReadonlyMap<string, string>): Child {
  if (d.status === 'resolved') return h('p', { 'data-field': 'text' }, d.debrief ?? '');
  return d.status === 'ignored' && waitDebriefs.has(d.situationId) ? h('p', { 'data-field': 'text' }, waitDebriefs.get(d.situationId)) : null;
}

const ENDINGS = {
  managedOut: 'You were managed out after failing your improvement plan.',
  completed: 'You were promoted past the top of the ladder. You won.',
} as const;

/** How the run ended, in a sentence: staying at the level, burning out after so many turns at the edge, or the other endings. */
function endingLine(run: Run, renderer: LevelRenderer, view: unknown): string {
  if (run.ending === 'stayed') return renderer.stayed.ending;
  if (run.ending === 'burnout') return `You burned out. ${capital(NUMBER_WORDS[renderer.status(view).edge?.limit ?? 4] ?? 'Too many')} ${renderer.turn}s at the edge was too long.`;
  return run.ending ? ENDINGS[run.ending] : '';
}

/** Where the rating's band of scores runs, so a score reads against the line it cleared. */
// @spec UI-REVIEW-004
function bandOf(rating: string): string {
  const t = REVIEW_TUNING.thresholds;
  const from: Record<string, number | undefined> = { outstanding: t.outstanding, exceeds: t.exceeds, meets: t.meets, partial: t.partial };
  const to: Record<string, number | undefined> = { exceeds: t.outstanding, meets: t.exceeds, partial: t.meets, below: t.partial };
  const f = from[rating], u = to[rating];
  if (f === undefined && u === undefined) return '';
  const n = (x: number) => x.toFixed(2).replace('-', '−');
  if (u === undefined) return `; ${rating} is ${n(f!)} and up`;
  if (f === undefined) return `; ${rating} is below ${n(u)}`;
  return `; ${rating} runs from ${n(f)} to ${n(u)}`;
}

/** For an open promise: what keeps it, at this level. */
const holdsWhile = (keeps: string | undefined) => (keeps ? ` It holds while ${keeps}.` : '');

/** What the player has promised people and not yet kept, and what was kept or broken in the turn just played. */
// @spec UI-PROMISE-001, UI-PROMISE-002
function promisesPart(run: Run, renderer: LevelRenderer, view?: unknown): { part: Child; answered: boolean } {
  const p = promisesAt(run.sim, run.sim.week - STEP[renderer.turn]);
  const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;
  const items = [
    ...p.kept.map((x) => h('li', { 'data-promise': 'kept', 'data-person': x.personId }, `Kept: ${x.promise}, to ${x.name}.`)),
    // A stay promise broken by their turning restless says what kept it, so the player can trace what changed.
    ...p.broken.map((x) => {
      const keeps = x.restless ? renderer.promiseKeeps?.(x.kindId) : undefined;
      return h('li', { 'data-promise': 'broken', 'data-person': x.personId }, `Broken: ${x.promise}, to ${x.name}${x.restless ? ', who is restless again' : ''}.${keeps ? ` It held only while ${keeps}.` : ''}`);
    }),
    // @spec UI-PROMISE-004
    ...p.open.map((x) => {
      const keeps = renderer.promiseKeeps?.(x.kindId);
      // @spec UI-PROMISE-007
      // @spec UI-PROMISE-008
      const fix = renderer.promiseFix?.(x.kindId, x.name);
      const not = keeps && holdsNow(view, x.personId, x.kindId) === false ? ` Right now it doesn't${fix ? `: to make it hold, ${fix}` : ''}.` : '';
      return h('li', { 'data-promise': 'open', 'data-person': x.personId }, `${x.name}: ${x.promise}, promised ${weeks(x.weeksAgo)} ago.${holdsWhile(keeps)}${not}`);
    }),
  ];
  return { part: items.length ? h('div', { 'data-part': 'recap-promises' }, h('h3', {}, 'Your promises'), h('ul', {}, items)) : null, answered: p.kept.length + p.broken.length > 0 };
}

/** How to play, behind a ? in the header: closed until the player opens it, their choice holding across redraws. */
// @spec UI-HELP-001
function help(ctx: ScreenContext, renderer: LevelRenderer) {
  return headerMenu(ctx, h(
    'details',
    { 'data-panel': 'help', class: 'help' },
    h('summary', { 'aria-label': 'How to play', title: 'How to play' }, h('span', { 'aria-hidden': 'true' }, '?')),
    h('h2', {}, 'How to play'),
    renderer.help.map((t) => h('p', { 'data-topic': t.id }, h('strong', {}, `${t.title}. `), t.text)),
  ) as HTMLDetailsElement);
}

/** A panel that opens from the header over the columns, keyed by its panel name. */
// @spec UI-LAYOUT-007, UI-LAYOUT-010, UI-LAYOUT-011, UI-LAYOUT-012
const headerMenu = (ctx: ScreenContext, panel: HTMLDetailsElement) => popover(ctx, panel, panel.dataset.panel!);

/** Mounts the game in `root` and redraws it from the run after every command. */
// @spec UI-SHELL-001, UI-SHELL-002, UI-SHELL-003, UI-SHELL-004, UI-CONTENT-001
export function createApp(root: HTMLElement, options: AppOptions) {
  // The start screen's seed is drawn only once it is known no saved run will be resumed.
  let state: AppState = options.run ? { screen: 'run', run: options.run } : { screen: 'start', seed: 0 };
  let error: { control: string; message: string } | null = null;
  /** A message about saving or loading, shown until the player's next command. */
  let notice: string | null = null;
  let warnedStorage = false;
  /** Another tab has written or removed the save since this tab last did: this tab's run is no longer the saved one. */
  let otherTab = false;
  const drafts = new Map<string, Record<string, string>>();
  closeOnPressOutside(root, drafts);
  /** Each face's last drawn expression, kept only on the page (UI-FACE-013). */
  const faceMemory: FaceMemory = new Map();
  // Where the player is looking, kept only on the page (UI-WEEK-009): a reload never shows a reaction again.
  let reaction: Reaction | null = null;
  /** The level start week of the first turn the player has started from its opening scene. */
  let startedFirstTurn: number | null = null;
  let closedRecapWeek: number | null = null;
  /** Whether the player last left the recap's The whole week open; unset until they open or close it. Page state, never saved. */
  let wholeWeekOpen: boolean | undefined;
  let focusScene = false;
  /** Forgets where the player was looking, for a run that has just begun or been loaded. */
  const resetPage = () => {
    faceMemory.clear();
    reaction = null;
    startedFirstTurn = null;
    closedRecapWeek = null;
    drafts.clear();
  };
  const titles = new Map(options.content.map((s) => [s.id, s.title]));
  const waitDebriefs = new Map(options.content.flatMap((s) => (s.waitDebrief ? [[s.id, s.waitDebrief] as const] : [])));
  const fingerprint = contentFingerprint(options.content);

  /** Writes the run's save; a storage failure is reported once, and the game plays on unsaved. */
  // @spec UI-SAVE-002, UI-SAVE-005
  function save(run: Run) {
    if (!options.storage || otherTab) return;
    try {
      options.storage.setItem(SAVE_KEY, JSON.stringify(toSave(run, fingerprint)));
    } catch {
      // An older save left in place would be resumed on reload as if nothing had happened since.
      try {
        options.storage.removeItem(SAVE_KEY);
      } catch {
        // storage is entirely unavailable; there is nothing to remove
      }
      if (!warnedStorage) notice = 'Your progress cannot be saved in this browser, so this run will not be saved.';
      warnedStorage = true;
    }
  }

  /** Restores a save's text as the current run, or explains why not, leaving the current run as it was. */
  // @spec UI-SAVE-001, UI-SAVE-003, UI-SAVE-004, UI-SAVE-007
  function load(text: string, from: 'storage' | 'file'): boolean {
    const parsed = parseSave(text);
    if (!parsed.ok) {
      notice = from === 'storage' ? `Your saved run could not be loaded: ${parsed.error}.` : `That file could not be loaded: ${parsed.error}.`;
      return false;
    }
    // Restoring never throws by design (SAVE-RESTORE-004); this backstop keeps an unforeseen error from leaving the
    // page blank at startup or an imported file failing with no message.
    let restored: ReturnType<typeof restore>;
    try {
      restored = restore(parsed.save, options.content, options.deps, fingerprint);
    } catch {
      notice = from === 'storage' ? 'Your saved run could not be loaded: it could not be replayed.' : 'That file could not be loaded: it could not be replayed.';
      return false;
    }
    state = { screen: 'run', run: restored.run };
    error = null;
    resetPage();
    notice = restored.rebuilt
      ? `This run was rebuilt with the current version of the game: ${restored.applied} of ${restored.total} of its commands still applied.`
      : null;
    return true;
  }

  if (!options.run && options.storage) {
    let stored: string | null = null;
    try {
      stored = options.storage.getItem(SAVE_KEY);
    } catch {
      stored = null; // reported when the game first tries to save
    }
    if (stored !== null) load(stored, 'storage');
  }
  if (state.screen === 'start') state = { screen: 'start', seed: options.newSeed() };

  // Another tab saved over this one's run: stop here, so this tab neither overwrites the newer run nor plays on unsaved.
  // @spec UI-SAVE-010
  options.watchStorage?.((key) => {
    if (key !== null && key !== SAVE_KEY) return;
    otherTab = true;
    render();
  });

  /** Picks up the run as the other tab left it, or the start screen when it removed the save. */
  // @spec UI-SAVE-010
  function continueHere() {
    otherTab = false;
    notice = null;
    let stored: string | null = null;
    try {
      stored = options.storage?.getItem(SAVE_KEY) ?? null;
    } catch {
      stored = null;
    }
    if (stored === null || !load(stored, 'storage')) {
      state = { screen: 'start', seed: options.newSeed() };
      resetPage();
    }
    focusScene = true;
    render();
  }

  // @spec UI-SAVE-010
  const otherTabScreen = (): Child =>
    h(
      'section',
      { 'data-part': 'other-tab', 'data-screen': 'other-tab', class: 'start' },
      h('h1', { 'data-part': 'heading', tabindex: '-1' }, 'Playing in another tab'),
      h('p', { role: 'status' }, 'This run was played on in another tab, so this tab stopped saving to keep from overwriting it.'),
      h('button', { 'data-action': 'continue-here', class: 'primary', onClick: continueHere }, 'Continue here'),
    );

  // @spec UI-SAVE-006
  function exportSave(run: Run) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(toSave(run, fingerprint), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `manager-simulator-${run.seed}-week-${weekOnScreen(run)}.json`;
    // Some browsers start the download only once the link is in the document, and after click() returns, so the
    // URL is revoked on the next task rather than straight away.
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  /** Counts imports, so a file that finishes reading after a later choice does not replace it. */
  let importCount = 0;
  /** A file chosen over a run in progress, waiting for the player to confirm replacing the run. */
  let pendingImport: Pick<File, 'size' | 'text'> | null = null;
  let confirmingDiscard = false;

  /** Load a saved game: a button that opens the picker of a file input hidden behind it, the same on every screen. */
  // @spec UI-SAVE-009
  function loadControl(className?: string, asIcon = false, withIcon = false): Child {
    const input = h('input', {
      type: 'file',
      accept: '.json,application/json',
      hidden: true,
      'data-input': 'import',
      onChange: (e: Event) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        if (state.screen === 'run') {
          pendingImport = file;
          confirmingDiscard = false;
          render();
        } else startImport(file);
      },
    });
    const onClick = () => input.click();
    // @spec UI-SHELL-017: on the start screen, the upload arrow the header's load button uses, beside its words
    return [asIcon ? iconButton('load', 'upload', 'Load a saved game', onClick) : h('button', { 'data-action': 'load', class: className, onClick }, withIcon ? icon('upload') : null, 'Load a saved game'), input];
  }

  function startImport(file: Pick<File, 'size' | 'text'>) {
    const thisImport = ++importCount;
    if (file.size > MAX_SAVE_BYTES) {
      notice = 'That file could not be loaded: it is too large to be a save.';
      render();
      return;
    }
    file.text().then(
      (text) => {
        if (thisImport !== importCount) return;
        if (load(text, 'file') && state.screen === 'run') save(state.run);
        render();
      },
      () => {
        if (thisImport !== importCount) return;
        notice = 'That file could not be read.';
        render();
      },
    );
  }

  // @spec UI-SAVE-008
  function saveArea(run: Run): Child {
    const discard = () => {
      try {
        options.storage?.removeItem(SAVE_KEY);
      } catch {
        // nothing stored to remove
      }
      state = { screen: 'start', seed: options.newSeed() };
      error = null;
      notice = null;
      confirmingDiscard = false;
      pendingImport = null;
      resetPage();
      render();
    };
    // Discarding and importing over a run each destroy its only saved copy, so both ask first.
    const confirmation = (): Child => {
      if (pendingImport) return h(
          'p',
          { class: 'confirm' },
          'Replace your current run with the imported file? ',
          h('button', { 'data-action': 'confirm-import', onClick: () => {
            const file = pendingImport!;
            pendingImport = null;
            startImport(file);
            render();
          } }, 'Yes, replace it'),
          h('button', { 'data-action': 'cancel-import', onClick: () => {
            pendingImport = null;
            render();
          } }, 'Cancel'),
        );
      if (!confirmingDiscard) return null;
      return h(
        'p',
        { class: 'confirm' },
        'Discard this run? It cannot be recovered unless you exported it. ',
        h('button', { 'data-action': 'confirm-discard', onClick: discard }, 'Yes, discard it'),
        h('button', { 'data-action': 'cancel-discard', onClick: () => {
          confirmingDiscard = false;
          render();
        } }, 'Cancel'),
      );
    };
    return h(
      'section',
      { 'data-panel': 'save', class: 'save', 'aria-label': 'Your save' },
      iconButton('export', 'download', 'Export save', () => exportSave(run)),
      loadControl(undefined, true),
      iconButton('discard', 'bin', 'Discard and start over', () => {
        confirmingDiscard = true;
        pendingImport = null;
        render();
      }),
      // @spec UI-SAVE-011
      confirmation(),
    );
  }

  /** The level and its renderer for the current run, if the game has them. */
  const levelOf = (run: Run) => {
    const level: AnyLevel | undefined = options.deps.levels.find((l) => l.params.id === run.levelId);
    const renderer = RENDERERS[run.levelId];
    return level && renderer ? { level, renderer } : undefined;
  };

  // @spec UI-WEEK-006, UI-WEEK-008
  function send(command: Command, control: string, sendOptions: SendOptions = {}) {
    if (state.screen !== 'run') return;
    const before = state.run;
    const result = apply(before, command, options.content, options.deps);
    if (result.ok) {
      state = { screen: 'run', run: result.run };
      error = null;
      notice = null;
      const found = levelOf(result.run);
      if (command.kind === 'answer' && found) {
        const after = result.run;
        const passed = after.week.filter((m) => m.status === 'expired' && m.id !== command.momentId && before.week.find((x) => x.id === m.id)?.status === 'open');
        // @spec UI-WEEK-019, UI-WEEK-050, UI-WEEK-051, UI-WEEK-052
        const moved: PersonShift = (id, field) => {
          const [was, now] = [before.sim.people[id]?.[field], after.sim.people[id]?.[field]];
          return was === undefined || now === undefined ? 0 : Math.sign(now - was);
        };
        // @spec UI-WEEK-045
        const shift: ProjectShift = (id, field) => Math.sign((after.sim.projects[id]?.[field] ?? 0) - (before.sim.projects[id]?.[field] ?? 0));
        const chips = found.renderer.chips(found.level.view(before.level, before.sim), found.level.view(after.level, after.sim), moved, shift);
        // @spec UI-WEEK-018
        // One choice rarely moves a band of energy; without this, doing it yourself would look free, at every level and in situations.
        if (after.sim.player.stress > before.sim.player.stress && !chips.some((c) => c.key === 'player:energy')) chips.push({ key: 'player:energy-spent', text: 'You: energy spent', tone: 'bad' });
        // @spec UI-WEEK-044
        // A cost in standing the choice names would otherwise never be seen to land, as with energy.
        const [was, now] = [before.sim.player.reputation, after.sim.player.reputation];
        if (now !== was && bandWord('reputation', now) === bandWord('reputation', was) && !chips.some((c) => c.key === 'player:reputation')) {
          chips.push({ key: 'player:reputation-moved', text: `Your reputation: a little ${now < was ? 'down' : 'up'}, still ${bandWord('reputation', now)}`, tone: now < was ? 'bad' : 'good' });
        }
        reaction = { momentId: command.momentId, chips, passed };
      } else if (command.kind !== 'plan') reaction = null;
      focusScene = !sendOptions.keepFocus;
      sendOptions.onApplied?.();
      save(result.run);
    } else {
      error = { control, message: result.error };
    }
    render();
  }

  /** Moves on without a command (Continue, Start the week, closing the recap), focusing the next scene. */
  function moveOn(change: () => void) {
    change();
    error = null;
    focusScene = true;
    render();
  }

  const errorFor = (control: string): Child =>
    error?.control === control ? h('p', { 'data-error': true, role: 'alert', class: 'error' }, error.message) : null;

  function contentErrors(): Child {
    // Checked at build time too, so the production bundle drops the panel rather than only switching it off.
    if (!import.meta.env.DEV || !options.showContentErrors || options.contentErrors.length === 0) return null;
    return h(
      'section',
      { 'data-panel': 'content-errors', class: 'content-errors' },
      h('h2', {}, 'Content errors'),
      h('ul', {}, options.contentErrors.map((e) => h('li', {}, `${e.situationId ?? '#' + String(e.index ?? '?')}: ${e.message}`))),
    );
  }

  /** The start screen. The seed is drawn here but never shown: it means nothing to a player, and travels in the save. */
  // @spec UI-SHELL-006, UI-SHELL-007, UI-SHELL-008, UI-SHELL-009, UI-SHELL-010, UI-SHELL-011, UI-SHELL-012
  function startScreen(seed: number) {
    const has = new Set(options.deps.levels.map((l) => l.params.id));
    const playable = (rung: Rung) => (rung.levels ? rung.levels.some((id) => has.has(id)) : [...has].some((id) => !LOWER_RUNG_LEVELS.has(id)));
    return h(
      'section',
      { 'data-screen': 'start', class: 'start' },
      h(
        'div',
        { class: 'start-pitch' },
        hero(),
        h('h1', {}, 'Manager Simulator'),
        h('p', { 'data-part': 'tagline', class: 'tagline' }, 'Every promotion is a new job.'),
        h('p', { 'data-part': 'pitch', class: 'pitch' }, PITCH),
        h('div', { class: 'start-actions' }, startButton(seed), loadControl('secondary', false, true)),
      ),
      h(
        'ol',
        { 'data-part': 'ladder', class: 'ladder', 'aria-label': 'The career ladder' },
        LADDER.map((rung, i) => {
          const open = playable(rung);
          return h(
            'li',
            { 'data-state': open ? 'playable' : 'coming' },
            h('span', { class: 'rung-node', 'aria-hidden': 'true' }),
            h(
              'div',
              { class: 'rung' },
              h('h2', { 'data-field': 'level' }, rung.level),
              h('p', { 'data-part': 'rung-text' }, `You manage ${rung.manages}. Each turn is ${rung.turn}.`),
              crew(i),
              // @spec UI-SHELL-011: a playable rung needs no label; one not built yet says so
              open ? null : h('p', { 'data-field': 'status', class: 'status-tag' }, 'Coming later'),
            ),
          );
        }),
      ),
      // @spec UI-SHELL-016: what a turn holds, one row across the screen under the pitch and the ladder
      turnTiles(),
      h(
        'footer',
        { class: 'start-print' },
        h('p', { 'data-part': 'disclaimer', class: 'disclaimer' }, DISCLAIMER),
        h('p', { 'data-field': 'version', class: 'version' }, `Version ${options.version}`),
        h('p', { 'data-part': 'copyright', class: 'version' }, COPYRIGHT),
      ),
    );
  }

  function startButton(seed: number) {
    return h('button', { 'data-action': 'begin', class: 'primary', onClick: () => {
        state = { screen: 'run', run: newRun(seed, options.content, options.deps) };
        error = null;
        notice = null;
        resetPage();
        save(state.run);
        render();
        // @spec UI-SHELL-017
      } }, icon('play'), 'Start a new game');
  }

  /** The day the strip marks as now: the moment's or the reaction's day, past Friday once the turn is done, before Monday otherwise. */
  function stripDay(run: Run, kind: ReturnType<typeof sceneKind>, turn: LevelRenderer['turn']): number {
    if (kind === 'done') return 5;
    let day = -1;
    if (kind === 'moment') day = currentMoment(run)!.day;
    else if (kind === 'reaction') day = run.week.find((m) => m.id === reaction!.momentId)?.day ?? -1;
    // A month's or a quarter's strip shows the current week's five days.
    return turn !== 'week' && day >= 0 ? day % 5 : day;
  }

  /** The header: the week, the review, the days, energy, reputation and goals. */
  // @spec UI-WEEK-001, UI-WEEK-003, UI-WEEK-011, UI-WEEK-012, UI-WEEK-013, UI-WEEK-014
  function weekScreen(ctx: ScreenContext, renderer: LevelRenderer) {
    const { run } = ctx;
    const status = renderer.status(ctx.view);
    const kind = sceneKind(run);
    const step = STEP[renderer.turn];
    // While the recap shows, the header is about the turn it recaps, the one before the run's.
    const turnNumber = turnOf(run, renderer, kind === 'recap' ? run.sim.week - step : run.sim.week);
    const now = stripDay(run, kind, renderer.turn);
    const toReview = weeksToReview(run, options.deps);
    const turns = toReview === undefined ? undefined : toReview / step;
    // The turns until the review at which promotion opens: the third before the level's first review, else the one named.
    const cadence = options.deps.levels.find((l) => l.params.id === run.levelId)?.params.reviewEveryWeeks;
    const reviewsAhead = !run.towardPromotion ? 3 : run.towardPromotion.kind === 'notOpenYet' ? run.towardPromotion.reviews : undefined;
    const opensWeeks = toReview === undefined || cadence === undefined || reviewsAhead === undefined ? undefined : toReview + (reviewsAhead - 1) * cadence;
    const opensIn = opensWeeks === undefined ? 'later' : `${opensWeeks / step} ${renderer.turn}${opensWeeks / step === 1 ? '' : 's'}`;
    const reviewWords = `${turns ?? '?'} ${renderer.turn}${turns === 1 ? '' : 's'}`;
    const energyWord = status.edge?.at ? 'at the edge' : bandWord('energy', status.energy);
    const promotion = run.towardPromotion ? towardPromotionLine(run.towardPromotion) : 'Promotion opens at your third review, then takes two reviews in a row rated exceeds or better.';
    // The habits are the player's own, so they open from the header beside energy; the other panels go in the columns.
    const panels = elementsOf(renderer.panels(ctx));
    const habits = panels.find((p): p is HTMLDetailsElement => p.dataset.panel === 'habits' && p instanceof HTMLDetailsElement);
    return h(
      'section',
      { 'data-screen': 'week', class: 'week' },
      // @spec UI-A11Y-001: the header shows the level and turn visually; the screen's top heading says them for screen readers
      h('h1', { class: 'visually-hidden' }, `${capital(levelName(ctx.run))}, ${renderer.turn} ${turnNumber}`),
      h(
        'header',
        { class: 'status' },
        // @spec UI-LAYOUT-015: the header in groups: when, the career, the player, then the tools; one header panel open at a time across them
        h('div', { class: 'status-row', 'data-menus': '' },
        h('div', { class: 'status-group', 'data-group': 'when', role: 'group', 'aria-label': 'When' },
          // @spec UI-WEEK-023: each stat an icon beside its value, its name as hidden text and in its tooltip
          h('div', { class: 'week-number' }, icon('calendar'), `${capital(renderer.turn)} `, h('strong', { 'data-field': 'week' }, turnNumber)),
          // @spec UI-WEEK-026: the days as dots, each named by its tooltip and hidden text
          h('ol', { 'data-panel': 'days', class: 'days', 'aria-label': 'Days' }, DAYS.map((d, i) => h('li', { 'data-day': i, 'data-state': dayState(i, now), title: d, ...(i === now ? { 'aria-current': 'date' } : {}) }, h('span', { class: 'visually-hidden' }, d)))),
        ),
        h('div', { class: 'status-group', 'data-group': 'career', role: 'group', 'aria-label': 'Your career' },
          h('div', { class: 'stat', 'data-part': 'review', title: `Review in ${reviewWords}` }, icon('review'), h('span', { 'data-part': 'review-label', class: 'stat-label' }, 'Review in '),
            h('strong', { 'data-field': 'weeks-to-review' }, toReview === undefined ? '?' : toReview / step), reviewWords.slice(reviewWords.indexOf(' '))),
          // @spec UI-WEEK-017, UI-WEEK-025: where the player stands toward promotion stays in view in short, the full line a press away
          promotion ? headerMenu(ctx, h('details', { 'data-panel': 'promotion' },
            h('summary', { title: promotion }, icon('promotion'), promotionStatus(run.towardPromotion, opensIn)),
            h('h2', {}, 'Your promotion'),
            h('p', { class: 'promotion', 'data-field': 'promotion' }, promotion),
            reviewsHere(run),
            // @spec UI-WEEK-047: what the review counts beside what promotion takes, so the rule reads in one place
            reviewCounts(levelOf(run)?.level, run, renderer, ctx.view, 'promotion-review-counts')) as HTMLDetailsElement) : null,
        ),
        h('div', { class: 'status-group', 'data-group': 'you', role: 'group', 'aria-label': 'You' },
          h('div', { class: 'stat energy', 'data-part': 'energy', title: `Energy: ${energyWord}` }, battery(status.energy), h('span', { class: 'visually-hidden' }, 'Energy '), h('strong', { 'data-field': 'energy' }, energyWord)),
          h('div', { class: 'stat', 'data-part': 'reputation', title: `Reputation: ${bandWord('reputation', status.reputation)}` }, icon('star'), h('span', { class: 'visually-hidden' }, 'Reputation '), h('strong', { 'data-field': 'reputation' }, bandWord('reputation', status.reputation))),
          // @spec UI-LAYOUT-008
          headerMenu(ctx, h('details', { 'data-panel': 'goals' },
            h('summary', { title: 'Your goals' }, icon('goals'), h('span', { class: 'visually-hidden' }, 'Your goals')),
            h('h2', {}, 'Your goals'),
            h('ul', { class: 'goals' }, status.goals.map((g) => h('li', { 'data-goal': g.id }, h('span', { 'data-field': 'text' }, g.text), ': ', h('span', { 'data-field': 'progress' }, g.progress)))),
            reviewCounts(levelOf(run)?.level, run, renderer, ctx.view)) as HTMLDetailsElement),
          habits ? headerMenu(ctx, asIconMenu(habits, 'habits', 'Your habits')) : null,
        ),
        h('div', { class: 'status-group', 'data-group': 'tools', role: 'group', 'aria-label': 'Help and saving' },
          help(ctx, renderer),
          // @spec UI-SAVE-009: on the week screen the save tools sit in the header
          saveArea(run),
        ),
        ),
        edgeWarning(status, renderer.turn),
      ),
      columns(ctx, renderer, kind, panels.filter((p) => p !== habits)),
    );
  }

  /**
   * The level's work and the scene, each a column that may scroll on its own, and the strip of the level's people under
   * them (UI design, The Week Screen's Layout). A panel says where it goes with `data-place`: `strip`, or the work column.
   */
  // @spec UI-LAYOUT-013, UI-LAYOUT-014
  function columns(ctx: ScreenContext, renderer: LevelRenderer, kind: ReturnType<typeof sceneKind>, panels: HTMLElement[]) {
    const strip = panels.filter((p) => p.dataset.place === 'strip');
    return h(
      'div',
      { class: 'layout' },
      // @spec UI-LAYOUT-009: the work column holds no control, so it takes focus itself to be scrolled from the keyboard
      h('section', { 'data-column': 'lead', class: 'column lead', 'aria-label': 'Your work', tabindex: 0 }, panels.filter((p) => !strip.includes(p))),
      h('div', { 'data-column': 'scene', class: 'column stage' },
        scene(ctx, renderer, kind),
        kind === 'moment' || kind === 'reaction'
          ? h('div', { class: 'end-week' }, h('button', { 'data-action': 'end-week', onClick: () => ctx.send({ kind: 'endWeek' }, 'end-week') }, `End the ${renderer.turn}`), errorFor('end-week'))
          : null),
      strip.length ? h('div', { 'data-column': 'strip', class: 'strip' }, strip) : null,
    );
  }

  /** Which scene the week screen shows, read from the run where it can be (UI-WEEK-004, UI-WEEK-005). */
  function sceneKind(run: Run): 'before-monday' | 'recap' | 'reaction' | 'moment' | 'done' {
    const played = run.week.some((m) => m.status !== 'open');
    if (reaction && run.week.some((m) => m.id === reaction!.momentId)) return 'reaction';
    // A level's first turn opens on its own scene; the recap that follows is of a turn played at this level.
    if (run.sim.week === run.levelStartWeek && !played && startedFirstTurn !== run.levelStartWeek) return 'before-monday';
    if (run.lastWeek && run.sim.week > run.levelStartWeek && !played && closedRecapWeek !== run.sim.week) return 'recap';
    return currentMoment(run) ? 'moment' : 'done';
  }

  const currentMoment = (run: Run) => run.week.find((m) => m.status === 'open');

  /**
   * Above a turn's first moment, before any of the turn is played: the turn just ended's most telling change and its
   * cause, where the player is looking, since the recap is read once and passed by.
   */
  // @spec UI-WEEK-020
  function lastTurnLine(run: Run, renderer: LevelRenderer): Child {
    if (!run.lastWeek || run.sim.week <= run.levelStartWeek || run.week.some((m) => m.status !== 'open')) return null;
    const line = renderer.lastTurn?.(run.lastWeek.recap);
    return line ? h('p', { 'data-part': 'last-turn', class: 'help' }, `Last ${renderer.turn}: ${line}`) : null;
  }

  /** The week the screen shows: the header's week, or the week a recap, review or ended screen is about. */
  const weekOnScreen = (run: Run) => shownWeek(run.phase === 'week' && sceneKind(run) !== 'recap' ? run.sim.week : run.sim.week - 1);

  /** A game week as the player counts it, from 1. */
  // @spec UI-WEEK-011
  const shownWeek = (gameWeek: number) => gameWeek + 1;

  /** The turn a game week falls in, as the player counts it from 1: a week of the run, or a month of the level. */
  // @spec UI-WEEK-011, UI-WEEK-016
  const turnOf = (run: Run, renderer: LevelRenderer, gameWeek: number) => (renderer.turn === 'week' ? shownWeek(gameWeek) : Math.floor((gameWeek - run.levelStartWeek) / STEP[renderer.turn]) + 1);

  const heading = (text: Child) => h('h2', { 'data-part': 'heading', tabindex: -1 }, text);

  // @spec UI-WEEK-002, UI-WEEK-004, UI-WEEK-005, UI-WEEK-006, UI-WEEK-007, UI-WEEK-009
  function scene(ctx: ScreenContext, renderer: LevelRenderer, kind: ReturnType<typeof sceneKind>): Child {
    const { run } = ctx;
    switch (kind) {
      case 'before-monday':
        return h(
          'section',
          { 'data-scene': 'before-monday', class: 'scene' },
          h('p', { class: 'where' }, renderer.firstTurn.where),
          heading(renderer.firstTurn.heading),
          h('p', {}, renderer.firstTurn.intro),
          renderer.habits(ctx),
          // @spec UI-WEEK-005
          h('p', { 'data-part': 'help-pointer', class: 'help' }, 'How to play is behind the question mark at the top, whenever you want it.'),
          h('button', { 'data-action': 'start-week', class: 'primary', onClick: () => moveOn(() => (startedFirstTurn = run.levelStartWeek)) }, renderer.turn === 'week' ? 'Start the week' : `Start ${renderer.turn} 1`),
        );
      case 'recap':
        return h(
          'section',
          { 'data-scene': 'recap', class: 'scene recap' },
          // @spec UI-WEEK-037: the one thing to do beside the heading, in view however long the recap runs
          h('div', { 'data-part': 'recap-head', class: 'recap-head' },
            h('div', {},
              h('p', { class: 'where' }, 'The weekend'),
              heading(`How ${renderer.turn} ${turnOf(run, renderer, run.sim.week - STEP[renderer.turn])} went`)),
            h('button', { 'data-action': 'close-recap', class: 'primary', onClick: () => moveOn(() => (closedRecapWeek = run.sim.week)) }, `Start ${renderer.turn} ${turnOf(run, renderer, run.sim.week)}`)),
          recapView(run, renderer, wholeWeekOpen ?? false),
        );
      case 'reaction': {
        const m = run.week.find((x) => x.id === reaction!.momentId)!;
        return h(
          'section',
          { 'data-scene': 'reaction', 'data-moment': m.id, class: 'scene' },
          h('p', { class: 'where' }, when(m, renderer.turn)),
          heading(m.title),
          h('p', { 'data-part': 'reaction', class: 'reaction' }, m.status === 'expired' ? 'This passed: something changed before you got to it.' : emphasis(m.text ?? '')),
          // @spec UI-WEEK-042
          m.status === 'answered' && m.cameFrom ? h('p', { 'data-part': 'came-from', class: 'came-from' }, `This goes back to ${cameFromWords(m.cameFrom, run.sim.week, renderer.turn)}.`) : null,
          reaction!.chips.length ? h('ul', { class: 'chips' }, reaction!.chips.map((c) => h('li', { 'data-chip': c.key, 'data-tone': c.tone, class: `chip ${c.tone}` }, c.text))) : null,
          reaction!.passed.length ? h('ul', { 'data-part': 'passed', class: 'passed' }, reaction!.passed.map((p) => h('li', { 'data-moment': p.id }, `${when(p, renderer.turn)}: ${p.title} has passed.`))) : null,
          h('button', { 'data-action': 'continue', class: 'primary', onClick: () => moveOn(() => (reaction = null)) }, 'Continue'),
        );
      }
      case 'moment': {
        const m = currentMoment(run)!;
        const control = `moment:${m.id}`;
        const details: MomentDetails | undefined =
          m.source === 'level'
            ? renderer.moment(ctx, m.id)
            : (() => {
                const p = run.presented.find((x) => x.id === m.id)!;
                return { title: m.title, text: p.text, choices: p.choices };
              })();
        // @spec UI-WEEK-049: who fills each of a situation's roles, for the browser playtest's sound player
        const bound = m.source === 'situation' ? run.presented.find((x) => x.id === m.id)?.bindings : undefined;
        return h(
          'section',
          { 'data-scene': 'moment', 'data-moment': m.id, ...(bound && { 'data-bound': Object.entries(bound).map(([role, id]) => `${role}:${id}`).join(' ') }), class: 'scene' },
          h('p', { class: 'where', 'data-field': 'when' }, when(m, renderer.turn)),
          heading(details?.title ?? m.title),
          lastTurnLine(run, renderer),
          h('p', { 'data-part': 'text' }, emphasis(details?.text ?? '')),
          // @spec UI-WEEK-053
          situationCameFrom(run, m.id, renderer.turn),
          details?.detail ?? null,
          h(
            'div',
            { class: 'choices' },
            (details?.choices ?? []).map((c) =>
              h('button', { 'data-choice': c.id, class: 'choice', onClick: () => ctx.send({ kind: 'answer', momentId: m.id, choiceId: c.id }, control) },
                c.label, c.note ? h('small', { 'data-part': 'who' }, c.note) : null),
            ),
            ctx.errorFor(control),
          ),
          h('button', { 'data-action': 'wait', class: 'quiet', onClick: () => ctx.send({ kind: 'wait' }, control) }, 'Let it wait'),
        );
      }
      case 'done':
        return h(
          'section',
          { 'data-scene': 'done', class: 'scene' },
          h('p', { class: 'where' }, 'The weekend'),
          heading(`That's the ${renderer.turn}`),
          h('p', {}, `Nothing else needs you this ${renderer.turn}.`),
          h('button', { 'data-action': 'finish-week', class: 'primary', onClick: () => ctx.send({ kind: 'endWeek' }, 'finish-week') }, `End the ${renderer.turn}`),
          errorFor('finish-week'),
        );
    }
  }

  /**
   * The recap of the week just ended: what changed first, then The whole week, a disclosure holding every moment in
   * order and the level's routine part, which the player has mostly seen already.
   */
  // @spec UI-WEEK-004, UI-WEEK-015
  function recapView(run: Run, renderer: LevelRenderer, open: boolean): Child {
    if (!run.lastWeek) return null;
    // @spec UI-WEEK-041
    // What the review counts, where it is read: after the level's first turn, and in the turn before every review, so a
    // player who met their goals still sees what the review will score.
    const found = levelOf(run);
    const firstTurn = run.sim.week === run.levelStartWeek + STEP[renderer.turn];
    const toReview = weeksToReview(run, options.deps);
    const reviewNext = toReview !== undefined && toReview <= STEP[renderer.turn];
    const view = found?.level.view(run.level, run.sim);
    const countsPart = !found ? null : firstTurn ? reviewCounts(found.level, run, renderer, view, 'recap-review-counts') : reviewNext ? reviewCountsShort(found.level, run, renderer, view) : null;
    const outcome = (m: WeekMoment) => (m.status === 'answered' ? (m.text ?? '') : (MOMENT_OUTCOMES[m.status] ?? ''));
    const part = renderer.recap(run, run.lastWeek.recap);
    const promises = promisesPart(run, renderer, found ? found.level.view(run.level, run.sim) : undefined);
    // @spec UI-USUAL-002
    // Cards answered as usual are what the player's habit did, so they are something that changed too.
    const usual = (run.lastWeek.recap as { usual?: string[] } | null)?.usual ?? [];
    const usualPart = usual.length ? h('div', { 'data-part': 'recap-usual' }, h('h3', {}, 'Done as usual'), h('ul', {}, usual.map((line) => h('li', {}, line)))) : null;
    // @spec UI-WEEK-042
    // Choices that came back this turn, first of what changed: the moments players remember, tied to what started them.
    const turnWeek = run.sim.week - STEP[renderer.turn];
    const cameBack = run.lastWeek.moments.filter((m) => m.status === 'answered' && m.cameFrom);
    const cameBackPart = cameBack.length
      ? h('div', { 'data-part': 'recap-came-back' }, h('h3', {}, 'What came back'), h('ul', {}, cameBack.map((m) => h('li', { 'data-moment': m.id }, `${m.title}: back to ${cameFromWords(m.cameFrom!, turnWeek, renderer.turn)}.`))))
      : null;
    // A promise kept or broken is something that changed, so the turn is not quiet.
    const changes = promises.answered || usual.length || cameBack.length ? [part.changes].flat(3).filter((c) => !(c instanceof HTMLElement && c.dataset.part === 'recap-quiet')) : part.changes;
    // The watch line, the one look ahead, stays last of what changed, after everything this view adds to it.
    const isWatch = (c: unknown) => c instanceof HTMLElement && c.dataset.part === 'recap-watch';
    const flat = [changes].flat(3);
    const watchPart = flat.find(isWatch) ?? null;
    const habits = habitsDidParts(run.lastWeek.habitsDid ?? [], run.lastWeek.habitsDidBefore);
    const changesBeforeWatch = flat.filter((c) => !isWatch(c));
    return h(
      'div',
      { 'data-part': 'recap', class: 'recap' },
      h('div', { 'data-part': 'recap-changes' }, found ? newGoalsPart(run, found.level.view(run.level, run.sim)) : null, goalsAheadPart(run, renderer), countsPart, cameBackPart, changesBeforeWatch, usualPart, choicesDidPart(run.lastWeek.moments), habits.shown, promises.part, watchPart),
      h(
        'details',
        {
          'data-part': 'recap-whole-week',
          class: 'whole-week',
          open,
          onToggle: (e: Event) => {
            // The ended screen always opens it; only the week screen's recap remembers the player's choice.
            if (run.phase !== 'ended') wholeWeekOpen = (e.target as HTMLDetailsElement).open;
          },
        },
        h('summary', {}, `The whole ${renderer.turn}`),
        // @spec UI-WEEK-037: its parts side by side on a wide scene
        h('div', { class: 'whole-week-body' },
          alsoPart(part.also, renderer.turn),
          h('div', { class: 'recap-week' },
            h('h3', {}, 'The week'),
            h('ul', { 'data-part': 'recap-moments' }, run.lastWeek.moments.map((m) => h('li', { 'data-moment': m.id, 'data-status': m.status }, h('strong', {}, `${when(m, renderer.turn)} · ${m.title}: `), outcome(m))))),
          part.routine,
          habits.folded),
      ),
    );
  }

  // @spec UI-REVIEW-001
  // @spec UI-REVIEW-014
  function reviewScreen(ctx: ScreenContext, renderer: LevelRenderer) {
    const review = ctx.run.review!;
    const count = (status: string) => review.debriefs.filter((d) => d.status === status).length;
    return h(
      'section',
      { 'data-screen': 'review', class: 'review' },
      // The one thing to do here, beside the heading, so it is in view however long the verdict runs.
      h('div', { 'data-part': 'review-head', class: 'review-head' },
        h('h1', { 'data-part': 'heading', tabindex: -1 }, `${capital(renderer.turn)} ${turnOf(ctx.run, renderer, ctx.run.sim.week - STEP[renderer.turn])} review`),
        h('div', { class: 'review-ack' }, h('button', { 'data-action': 'acknowledge', class: 'primary', onClick: () => ctx.send({ kind: 'acknowledge' }, 'acknowledge') }, 'Acknowledge'), ctx.errorFor('acknowledge'))),
      h('div', { class: 'review-grid' },
      // The verdict and what it means, with the one thing to do about it; the measures beside it.
      h('div', { 'data-part': 'verdict', class: 'review-verdict' },
      // @spec UI-REVIEW-007
      h('p', { class: 'outcome', 'data-outcome': review.outcome }, icon(OUTCOME_ICONS[review.outcome]), h('strong', { 'data-field': 'outcome' }, review.outcome === 'stayed' ? renderer.stayed.outcome : OUTCOMES[review.outcome])),
      h('p', {}, 'Rating: ', h('strong', { 'data-field': 'rating' }, review.rating), ' ', h('small', { class: 'numbers', 'data-field': 'score' }, `score ${review.score.toFixed(2)}, from −1 to 1${bandOf(review.rating)}`)),
      ratingScale(review.rating),
      review.ceilingReason ? h('p', { class: 'ceiling', 'data-field': 'ceiling' }, review.ceilingReason) : null,
      standingLines(review.standing, (id) => renderer.measureName(ctx.view, id) ?? id, (id) => renderer.measureLever(id, ctx.view), ctx.run.towardPromotion),
      lossesLine(review.measures),
      ),
      h('div', { 'data-part': 'measures-panel', class: 'review-measures' },
      h(
        'table',
        { class: 'measures' },
        h('tr', {}, h('th', {}, 'Measure'), h('th', {}, 'Result'), h('th', { 'aria-hidden': 'true' }), h('th', {}, 'Verdict')),
        review.measures.map((m) =>
          h(
            'tr',
            { 'data-measure': m.id },
            h('td', { 'data-field': 'name' }, h('span', { class: 'measure-name' }, icon(measureIcon(m.id)), renderer.measureName(ctx.view, m.id) ?? m.id)),
            h('td', { class: 'result' },
              h('span', { 'data-field': 'value' }, renderer.measureValue(ctx.view, m.id, m.value) ?? round(m.value)),
              h('small', { 'data-field': 'numbers', class: 'numbers' }, `${round(m.value)}; aim ${round(m.target)} ± ${round(m.tolerance)}, ${m.better} is better`)),
            // @spec UI-REVIEW-011: where it landed, beside the result
            h('td', { class: 'gauge' }, aimGauge(m)),
            // @spec UI-REVIEW-009
            h('td', { class: 'verdict' }, h('span', { 'data-part': 'verdict-icon', 'data-verdict': m.verdict, 'aria-hidden': 'true' }, icon(VERDICT_ICONS[m.verdict])), h('span', { 'data-field': 'verdict' }, VERDICTS[m.verdict])),
          ),
        ),
      ),
      // The exact numbers are there for a player who wants them, not in the way of one who does not.
      h('details', { 'data-part': 'numbers-toggle', class: 'numbers-toggle' }, h('summary', {}, 'Show the numbers')),
      ),
      ),
      // What shaped the period, folded under a count of how it went; it is the long part, read when wanted.
      h('details', { 'data-part': 'debriefs', class: 'debrief-fold' },
      h('summary', {},
        h('h2', {}, `What shaped ${periodWords(options.deps.levels.find((l) => l.params.id === ctx.run.levelId)?.params.reviewEveryWeeks)}`),
        h('span', { 'data-part': 'debrief-counts', class: 'debrief-counts' },
          (['resolved', 'ignored', 'expired'] as const).map((s) => h('span', { 'data-count': s }, icon(DEBRIEF_ICONS[s]), `${count(s)} ${DEBRIEF_COUNT_WORDS[s]}`)))),
      h(
        'ul',
        { class: 'debriefs' },
        review.debriefs.map((d) =>
          h(
            'li',
            { 'data-debrief': true, 'data-status': d.status },
            icon(DEBRIEF_ICONS[d.status]),
            h('strong', { 'data-field': 'title' }, titles.get(d.situationId) ?? d.situationId),
            ' — ',
            h('span', { 'data-field': 'status' }, DEBRIEF_STATUS[d.status]),
            debriefLesson(d, waitDebriefs),
          ),
        ),
      ),
      ),
    );
  }

  /** The run's story at its end: weeks played, each review's rating, and the level's part. */
  // @spec UI-END-002
  // @spec UI-END-002, UI-END-005, UI-END-006
  function careerSummary(run: Run, view: unknown, renderer: LevelRenderer): { ladder: HTMLElement; career: HTMLElement } {
    const ratings = run.sim.player.ratingHistory.filter((r) => r.cause.kind === 'rule' && r.cause.ruleId === 'review.quarterly').map((r) => r.rating);
    // Each level the run reached, with the weeks it spent there: those it left by promotion, then the one it ended at.
    const stints = [
      ...run.earlierLevels.map((e, i) => ({ levelId: e.levelId, from: i === 0 ? 0 : run.earlierLevels[i - 1]!.endWeek, to: e.endWeek, lines: (() => {
        const lvl = options.deps.levels.find((l) => l.params.id === e.levelId);
        const r = RENDERERS[e.levelId];
        // As that level saw the run when it left it, before the next level reshaped the organization.
        return lvl && r ? r.career(lvl.view(e.level, e.sim)) : null;
      })() })),
      { levelId: run.levelId, from: run.levelStartWeek, to: run.sim.week, lines: renderer.career(view) },
    ];
    const spent = (s: (typeof stints)[number]) => timeWords(s.to - s.from, RENDERERS[s.levelId]?.turn ?? 'week');
    // @spec UI-END-005: the levels the run climbed, as steps, the last marked with the ending
    const ladder = h('ol', { 'data-part': 'career-ladder', class: 'career-ladder', 'aria-hidden': 'true' },
      stints.map((s, i) => h('li', { 'data-level': s.levelId, 'data-step': i, ...(i === stints.length - 1 ? { 'data-current': '', 'data-ending': run.ending ?? '' } : {}) },
        i === stints.length - 1 ? icon(ENDING_ICONS[run.ending ?? 'stayed'] ?? 'flag') : icon('promotion'),
        h('strong', {}, capital(LEVEL_NAMES[s.levelId] ?? s.levelId)),
        h('span', {}, spent(s)))));
    const career = h(
      'div',
      { 'data-part': 'career', class: 'career' },
      h('h2', {}, 'Your career'),
      withCareerIcons(h('ul', {},
        h('li', {}, 'Weeks played: ', h('span', { 'data-field': 'weeks' }, shownWeek(run.sim.week - 1))),
        h('li', {}, 'Reviews: ', h('span', { 'data-field': 'ratings' }, ratings.length ? ratings.join(', ') : 'none yet'),
          // @spec UI-END-004
          ratings.length ? h('span', { 'data-part': 'rating-marks', class: 'rating-marks', 'aria-hidden': 'true' }, ratings.map((r) => h('span', { 'data-rating': r, 'data-tone': RATING_TONES[r] ?? 'mid', title: r }))) : null))),
      // @spec UI-END-006: each level's part under a heading naming the level and the time spent at it
      stints.map((s) => h('section', { 'data-career-level': s.levelId, class: 'career-level' },
        h('h3', {}, `${capital(LEVEL_NAMES[s.levelId] ?? s.levelId)} · ${spent(s)}`),
        withCareerIcons(h('ul', {}, s.lines)))),
    );
    return { ladder, career };
  }

  // @spec UI-END-001, UI-END-007
  function endedScreen(run: Run, renderer: LevelRenderer, view: unknown) {
    const { ladder, career } = careerSummary(run, view, renderer);
    return h(
      'section',
      { 'data-screen': 'ended', class: 'ended' },
      h('div', { class: 'ended-grid' },
        // How the run ended, the climb, and the one thing to do next; the career's lines beside them.
        h('div', { 'data-part': 'ending', class: 'ended-main' },
          // @spec UI-END-003
          h('div', { class: 'ending-head', 'data-ending': run.ending ?? '' },
            h('span', { 'data-part': 'ending-icon', class: 'ending-icon', 'aria-hidden': 'true' }, icon(ENDING_ICONS[run.ending ?? 'stayed'] ?? 'flag')),
            h('div', {},
              h('h1', { 'data-part': 'heading', tabindex: -1 }, 'The end'),
              h('p', { 'data-field': 'ending' }, endingLine(run, renderer, view)))),
          ladder,
          h('button', { 'data-action': 'new-run', class: 'primary', onClick: () => {
            state = { screen: 'start', seed: options.newSeed() };
            error = null;
            resetPage();
            render();
          } }, 'Start a new run')),
        career),
      // The final week's moments explain the ending, so The whole week is open inside; the recap itself waits under one
      // line, since the ending's sentence already says why. A run that ended before its level played a turn has only the
      // level below's recap, which this level's renderer cannot tell.
      // @spec UI-END-001, UI-END-008
      run.sim.week > run.levelStartWeek
        ? h('details', { 'data-part': 'last-turn', class: 'last-turn' }, h('summary', {}, `How the last ${renderer.turn} went`), recapView(run, renderer, true))
        : null,
    );
  }

  /** The promotion, and the one call the player makes as they leave their team: who leads it now. */
  // @spec UI-HAND-001, UI-HAND-002
  function handoverScreen(ctx: ScreenContext) {
    const { run } = ctx;
    const next = options.deps.levels[options.deps.levels.findIndex((l) => l.params.id === run.levelId) + 1];
    const name = next ? (LEVEL_NAMES[next.params.id] ?? next.params.id) : 'the next level';
    const team = Object.values(run.sim.teams).find((t) => t.leader?.kind === 'player');
    const words = next ? RENDERERS[next.params.id]?.handover : undefined;
    // What the player knows of each person's want, from the level they are leaving: its engineers, its managers or its
    // senior managers, as each level's view names them.
    // @spec UI-HAND-003
    const view = ctx.view as { people?: { id: string; want: string }[]; managers?: { id: string; want: string }[]; seniorManagers?: { id: string; want: string }[] };
    const known = new Map((view.people ?? view.managers ?? view.seniorManagers ?? []).map((p) => [p.id, p.want]));
    return h(
      'section',
      { 'data-screen': 'handover', class: 'handover' },
      // @spec UI-HAND-004
      h('div', { class: 'ending-head handover-head' },
        h('span', { 'data-part': 'handover-icon', class: 'ending-icon', 'aria-hidden': 'true' }, icon('promotion')),
        h('h1', { 'data-part': 'heading', tabindex: -1 }, `You've been promoted to ${name}`)),
      // @spec UI-HAND-009: the question as the screen's subheading; what changes pictured beside what it costs, a line a sentence
      h('p', { 'data-part': 'question', class: 'handover-question' }, words ? words.question(team?.name ?? 'your team') : `Who leads ${team?.name ?? 'your team'} now?`),
      h('div', { class: 'handover-brief' },
        // @spec UI-HAND-006: what the promotion changes, before and after, the seat this choice fills marked
        handoverPicture((run.handoverChoices ?? []).filter((c) => c.id !== 'hire'), (c) => band(c.trust ?? 0)),
        h('ul', { 'data-part': 'trade', class: 'handover-trade' }, sentences(words?.trade ?? HANDOVER_TRADE).flatMap((s, i) => (i ? [' ', h('li', {}, s)] : [h('li', {}, s)])))),
      h(
        'div',
        { class: 'choices' },
        (run.handoverChoices ?? []).map((c) => {
          const want = known.get(c.id);
          return h(
            'button',
            { 'data-handover': c.id, class: 'choice', onClick: () => ctx.send({ kind: 'handover', choice: c.id }, 'handover') },
            // @spec UI-HAND-005: the people the player knows by their faces, the hire as a stranger
            c.id === 'hire'
              ? [h('span', { 'data-part': 'stranger', class: 'stranger', 'aria-hidden': 'true' }, '?'), h('span', {}, words?.hire ?? 'An outside hire: a capable manager you don\'t know yet')]
              : [
                  face(c, { mouth: band(c.trust ?? 0) }),
                  h('strong', {}, c.name),
                  // @spec UI-HAND-007: the skill as pips beside its word, so candidates compare at a glance
                  h('small', {}, 'Skill ', h('span', { 'data-field': 'skill' }, bandWord('skill', band(c.skill ?? 0))), skillPips(band(c.skill ?? 0)), ' · ', h('span', { 'data-field': 'trust' }, bandWord('trust', band(c.trust ?? 0))),
                    want && want !== 'unknown' ? [' · wants ', h('span', { 'data-field': 'want' }, want)] : null),
                ],
          );
        }),
        ctx.errorFor('handover'),
      ),
    );
  }

  function unavailableScreen(run: Run) {
    return h(
      'section',
      { 'data-screen': 'unavailable' },
      h('p', {}, `This run is at a career level the game does not have: ${run.levelId}.`),
      h('button', { 'data-action': 'new-run', onClick: () => {
        state = { screen: 'start', seed: options.newSeed() };
        render();
      } }, 'Start a new run'),
    );
  }

  /** The screen for a run's phase, or the unavailable screen for a level the game does not have. */
  function runScreen(run: Run): HTMLElement {
    const found = levelOf(run);
    if (!found) return unavailableScreen(run);
    const ctx: ScreenContext = { run, deps: options.deps, view: found.level.view(run.level, run.sim), send, errorFor, drafts, refresh: render };
    switch (run.phase) {
      case 'week':
        return weekScreen(ctx, found.renderer);
      case 'review':
        return reviewScreen(ctx, found.renderer);
      case 'handover':
        return handoverScreen(ctx);
      default:
        return endedScreen(run, found.renderer, ctx.view);
    }
  }

  function render() {
    // @spec UI-LAYOUT-006: a column that scrolls on its own keeps its place across the redraw
    const scrolled = new Map([...root.querySelectorAll<HTMLElement>('[data-column]')].map((c) => [c.dataset.column!, c.scrollTop]));
    if (otherTab) {
      root.replaceChildren(otherTabScreen() as Node);
      return;
    }
    const focus = focusKey(root);
    const screen = state.screen === 'start' ? startScreen(state.seed) : runScreen(state.run);
    root.replaceChildren();
    const errors = contentErrors();
    if (errors) root.append(errors as Node);
    if (notice) root.append(h('p', { 'data-notice': true, role: 'status', class: 'notice' }, notice));
    root.append(screen);
    // The week screen holds the save tools in its header; the other run screens have them below.
    if (state.screen === 'run' && screen.dataset.screen !== 'week') root.append(saveArea(state.run) as Node);
    for (const c of root.querySelectorAll<HTMLElement>('[data-column]')) c.scrollTop = scrolled.get(c.dataset.column!) ?? 0;
    // @spec UI-WEEK-027, UI-WEEK-028: the recap pictured, its faces copied from the strip before they react
    if (state.screen === 'run') pictureRecaps(root, state.run.sim.people);
    // @spec UI-WEEK-029, UI-WEEK-030, UI-WEEK-031, UI-WEEK-032: the moment pictured
    if (state.screen === 'run') pictureScene(root, state.run);
    // @spec UI-FACE-008: faces whose bands changed since the last redraw react
    reactFaces(root, faceMemory);
    // @spec UI-SHELL-005
    if (focusScene) root.querySelector<HTMLElement>('[data-scene] [data-part=heading], [data-screen] > [data-part=heading]')?.focus();
    else restoreFocus(root, focus);
    focusScene = false;
  }

  render();
  return { state: (): AppState => structuredClone(state) };
}

/** A button that shows only an icon, its name its tooltip and, in hidden text, what assistive technology reads. */
function iconButton(action: string, name: IconName, label: string, onClick: () => void): HTMLElement {
  return h('button', { 'data-action': action, class: 'icon-button', title: label, onClick }, icon(name), h('span', { class: 'visually-hidden' }, label));
}

/** The elements in a child, however deeply its arrays nest. */
const elementsOf = (child: Child): HTMLElement[] => (Array.isArray(child) ? child.flatMap(elementsOf) : child instanceof HTMLElement ? [child] : []);

const dayState = (i: number, now: number) => {
  if (i < now) return 'past';
  return i === now ? 'now' : 'ahead';
};

/** The burnout warning: how many turns the player has ended at the edge, or that they are close to it. */
function edgeWarning(status: ReturnType<LevelRenderer['status']>, turn: LevelRenderer['turn']): HTMLElement | null {
  const edge = status.edge;
  if (edge && edge.weeks > 0) return h('p', { class: 'burnout', 'data-field': 'burnout' }, `You've ended ${edge.weeks} ${edge.weeks === 1 ? turn : turn + 's'} at the edge. ${edge.limit} in a row and you burn out.`);
  if (edge && status.energy === 0) return h('p', { class: 'burnout', 'data-field': 'burnout' }, "You're close to the edge. Take something off your plate.");
  return null;
}

const round = (n: number) => String(Math.round(n * 100) / 100);

/** The data attributes that identify a control and the row it sits in, so it can be found again after a redraw. */
const CONTROL_KEYS = ['data-input', 'data-action', 'data-choice', 'data-habit'];
const ROW_KEYS = ['data-scene', 'data-panel', 'data-person', 'data-project'];

function selectorFor(el: Element, keys: string[]): string | undefined {
  const key = keys.find((k) => el.hasAttribute(k));
  return key ? `[${key}="${CSS.escape(el.getAttribute(key)!)}"]` : undefined;
}

/** A selector for the focused control, if focus is inside the app. Redraws replace every element, so focus is kept by key. */
function focusKey(root: HTMLElement): string | undefined {
  const active = root.ownerDocument.activeElement;
  if (!active || !root.contains(active)) return undefined;
  const control = selectorFor(active, CONTROL_KEYS);
  if (!control) return undefined;
  const row = active.parentElement?.closest(ROW_KEYS.map((k) => `[${k}]`).join(','));
  const rowSelector = row ? selectorFor(row, ROW_KEYS) : undefined;
  return rowSelector ? `${rowSelector} ${control}` : control;
}

function restoreFocus(root: HTMLElement, key: string | undefined) {
  if (key) root.querySelector<HTMLElement>(key)?.focus();
}
