import { percentDone } from '../sim';
import { headcountWords, moverInto, nudgeChips } from './chips';
import { bandWord } from './bands';
import { h, type Child } from './dom';
import type { Chip, PersonShift, ScreenContext } from './app';
import { promisesAt } from '../levels/promises';
import { face } from './faces';
import { icon } from './icons';
import { popover } from './popover';
import { panelTimelines, type TurnWords } from './timeline';
import { burndownFold } from './burndown';
import type { UsualView } from '../levels/org/usual';

/**
 * Pieces the renderers of the levels that run an organization of aggregate units share: the director's groups and the
 * VP's divisions, each led by a person, and the people above and beside the player.
 */

export const SCHEDULE_WORDS = { onSchedule: 'on schedule', behind: 'behind', overdue: 'overdue' } as const;
export type ScheduleWord = keyof typeof SCHEDULE_WORDS;
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type HabitDefs = Record<string, { label: string; options: Record<string, string>; what: string }>;

/**
 * Under a habit control, each open stay promise that rests on it: those whose want is one the habit serves, and, for a
 * habit set per person, made to that person.
 */
// @spec UI-PROMISE-008
export function promisesOnHabit(ctx: ScreenContext, keeps: Record<string, string>, key: string, wants: readonly string[], personId?: string): Child {
  const open = promisesAt(ctx.run.sim, ctx.run.sim.week).open.filter((x) => wants.some((w) => x.kindId === `stay:${w}`) && keeps[x.kindId] && (personId === undefined || x.personId === personId));
  return open.map((x) => h('p', { class: 'help resting', 'data-habit-for': key, 'data-person': x.personId }, `Your promise to ${x.name} rests on this: ${x.promise}, while ${keeps[x.kindId]}.`));
}

/** The habit controls, sending a habit change at once, each with a line on what it does when asked, and the promises resting on it. */
export function habitControls(ctx: ScreenContext, defs: HabitDefs, values: Record<string, string>, withHelp: boolean, resting: (id: string) => Child = () => null): Child {
  return Object.keys(defs).map((id) =>
    h(
      'div',
      { class: 'habit' },
      h('label', {}, h('span', { class: 'habit-name' }, defs[id]!.label), ' ',
        h(
          'select',
          { 'data-habit': id, value: values[id], onChange: (e: Event) => ctx.send({ kind: 'plan', command: { kind: 'habit', habit: id, value: (e.target as HTMLSelectElement).value } }, `habit:${id}`, { keepFocus: true }) },
          Object.entries(defs[id]!.options).map(([value, text]) => h('option', { value }, text)),
        ),
        ctx.errorFor(`habit:${id}`)),
      withHelp ? h('p', { class: 'help' }, defs[id]!.what) : null,
      resting(id),
    ),
  );
}

/** The habits panel, folded, its open state kept in the drafts. */
/** The player's usual answers, each with a button to answer that kind of card each time again; none when there are none. */
// @spec UI-USUAL-001
export function usualAnswers(ctx: ScreenContext): Child {
  const usual = (ctx.view as { usual?: UsualView[] }).usual ?? [];
  if (!usual.length) return null;
  return h('div', { 'data-part': 'usual' },
    h('h3', {}, 'Your usual answers'),
    h('ul', {}, usual.map((u) => h('li', { 'data-usual': u.kind },
      `${u.card}: ${u.answer}. `,
      h('button', { 'data-action': 'ask-each-time', onClick: () => ctx.send({ kind: 'plan', command: { kind: 'askEachTime', card: u.kind } }, `usual:${u.kind}`, { keepFocus: false }) }, 'Ask me each time'),
      ctx.errorFor(`usual:${u.kind}`)))));
}

/** The open stay promises, with what keeps each, beside the habits that may be what keeps them. */
// @spec UI-PROMISE-006
export function restingPromises(ctx: ScreenContext, keeps: Record<string, string>): Child {
  const open = promisesAt(ctx.run.sim, ctx.run.sim.week).open.filter((x) => keeps[x.kindId]);
  if (!open.length) return null;
  // @spec UI-PROMISE-007
  const now = (x: { personId: string; kindId: string }) => (holdsNow(ctx.view, x.personId, x.kindId) === false ? "; right now it doesn't" : '');
  return h('div', { 'data-part': 'resting' }, h('h3', {}, 'Promises resting on this'), h('ul', { class: 'account' }, open.map((x) => h('li', { 'data-person': x.personId }, `${x.name}: ${x.promise}, while ${keeps[x.kindId]}${now(x)}.`))));
}

/** Whether what keeps a stay conversation's promise to someone holds now, as the level's view says; unknown for other promises or levels. */
// @spec UI-PROMISE-007
export function holdsNow(view: unknown, personId: string, kindId: string): boolean | undefined {
  const want = kindId.startsWith('stay:') ? kindId.slice('stay:'.length) : undefined;
  return want ? (view as { promiseHolds?: Record<string, Record<string, boolean>> } | null)?.promiseHolds?.[personId]?.[want] : undefined;
}

export function habitsPanel(ctx: ScreenContext, help: string, controls: Child, keeps: Record<string, string>): Child {
  return h(
    'details',
    { 'data-panel': 'habits', class: 'habits', open: ctx.drafts.get('habits')?.open === 'true', onToggle: (e: Event) => ctx.drafts.set('habits', { open: String((e.target as HTMLDetailsElement).open) }) },
    h('summary', {}, 'Your habits'),
    h('p', { 'data-part': 'help', class: 'help' }, help),
    controls,
    restingPromises(ctx, keeps),
    usualAnswers(ctx),
  );
}

export type ProjectLine = { id: string; name: string; progress: number; scope: number; deadlineWeek: number; schedule: ScheduleWord };

/** Weeks in each of the upper levels' turns. */
const TURN_WEEKS = { month: 4, quarter: 13 } as const;

/** The level's turn as the timeline's forecast words count it. */
export const turnWords = (turn: keyof typeof TURN_WEEKS, levelStartWeek: number): TurnWords => ({ name: turn, weeks: TURN_WEEKS[turn], levelStartWeek });

/** A project's timeline and its forecast in words, from the panel's shared timelines. */
export type Timelined = (p: { id: string }) => { fold: HTMLDetailsElement; forecast: string | null };

/**
 * A panel's projects on one timeline, each as the fold whose button is its timeline and whose body is its burndown, with
 * its forecast in words; turns given, the forecast is said in them.
 */
// @spec UI-WEEK-033
export function timelinesFor(ctx: ScreenContext, projects: readonly { id: string; name: string; progress: number; scope: number; deadlineWeek: number }[], turn?: TurnWords): Timelined {
  const timed = panelTimelines(projects, ctx.run, turn);
  return (p) => {
    const t = timed(p);
    return { fold: burndownFold(ctx, p.id, t), forecast: t.forecast };
  };
}

/** The forecast after a project's schedule, when it has one. */
export const forecastAfter = (words: string | null): Child[] => (words ? [' · ', h('span', { 'data-field': 'forecast' }, words)] : []);

/** A deadline as the turn its week falls in, counted from 1 at the level's start as the header counts turns. */
// @spec UI-WEEK-016
export function dueWords(levelStartWeek: number, turn: keyof typeof TURN_WEEKS, deadlineWeek: number): string {
  const n = Math.floor((deadlineWeek - levelStartWeek) / TURN_WEEKS[turn]) + 1;
  return n >= 1 ? `due ${turn} ${n}` : 'due before this job began';
}

/** A project in a line: its share done, deadline, schedule and forecast, with its timeline from the panel's under the words. */
export const projectLine = (p: ProjectLine, due: (deadlineWeek: number) => string, timelined: Timelined) => {
  const { fold, forecast } = timelined(p);
  return h('div', { 'data-project': p.id, class: 'project-line' },
    h('p', { class: 'project-words' },
      h('span', { 'data-field': 'name' }, p.name), ': ',
      h('span', { 'data-field': 'progress' }, `${percentDone(p)}% done`), ', ', h('span', { 'data-field': 'deadline' }, due(p.deadlineWeek)),
      ' · ', h('span', { 'data-field': 'schedule' }, SCHEDULE_WORDS[p.schedule]),
      ...forecastAfter(forecast)),
    fold);
};

export interface UnitCard {
  id: string;
  name: string;
  leaderId: string | null;
  headcount: number;
  motivation: number;
  stress: number;
  attritionRisk: number;
  projects: ProjectLine[];
}

/** A unit as its card shows it: name, who leads it, headcount, mood in words with where it comes from, and its projects. */
// @spec UI-DIR-003, UI-VP-002
export function unitCard(u: UnitCard, kind: 'group' | 'division', leaderless: string, source: string, due: (deadlineWeek: number) => string, leader: string | undefined, timelined: Timelined): Child {
  return h(
    'article',
    { [`data-${kind}`]: u.id, ...(u.leaderId ? {} : { 'data-leaderless': true }), class: 'team-card project' },
    // @spec UI-LAYOUT-016: who leads it on the name's line
    h('div', { class: 'card-head' },
      h('strong', { 'data-field': `${kind}-name` }, u.name),
      u.leaderId && leader ? h('span', { 'data-field': 'lead', class: 'role' }, `Led by ${leader}`) : u.leaderId ? null : h('span', { class: 'leaderless' }, leaderless)),
    h('p', { class: 'facts' },
      h('span', { 'data-field': 'headcount' }, plural(u.headcount, 'person', 'people')),
      ' · seem ', h('strong', { 'data-field': 'motivation' }, bandWord('motivation', u.motivation)),
      ' and ', h('strong', { 'data-field': 'stress' }, bandWord('stress', u.stress)),
      ' · risk of losing people ', h('span', { 'data-field': 'attrition' }, bandWord('risk', u.attritionRisk))),
    h('p', { class: 'source' }, h('small', { 'data-field': 'source' }, source)),
    u.projects.map((p) => projectLine(p, due, timelined)),
  );
}

export interface LeaderCard {
  id: string;
  name: string;
  personality: string | null;
  performance: string;
  motivation: number;
  stress: number;
  skill: number;
  want: string;
  memory: string[];
  restless: boolean;
  /** How they rate their people, when the level shows it. */
  rates?: 'generously' | 'carefully';
}

/**
 * A person's chip in a strip of the people the player manages: their face, name and mood in words, opening their
 * card over the screen.
 */
// @spec UI-LINE-016, UI-LINE-017, UI-LINE-018, UI-LINE-019, UI-SENIOR-017, UI-SENIOR-018, UI-DIR-024, UI-DIR-021, UI-VP-019
export function personChip(ctx: ScreenContext, p: { id: string; name: string; motivation: number; stress: number; restless: boolean }, card: Child): HTMLDetailsElement {
  return chipOf(ctx, p, { mouth: p.motivation, stress: p.stress, restless: p.restless }, `${bandWord('motivation', p.motivation)} · ${bandWord('stress', p.stress)}`, card);
}

/** The chip of someone above or beside the player: their face by trust, their role and their trust in words. */
// @spec UI-DIR-004, UI-DIR-021, UI-VP-003
export function outsiderChip(ctx: ScreenContext, u: OutsiderCard, roles: { executive: string; peer: string }, account?: string[], winBack?: Record<string, string>): HTMLDetailsElement {
  return chipOf(ctx, u, { mouth: u.trust }, `${roles[u.role]} · ${bandWord('trust', u.trust)}`, outsiderCard(u, roles, account, winBack));
}

function chipOf(ctx: ScreenContext, p: { id: string; name: string }, look: { mouth: number; stress?: number; restless?: boolean }, words: string, card: Child): HTMLDetailsElement {
  const details = h(
    'details',
    { 'data-chip': p.id, class: 'chip-card' },
    h('summary', {},
      face(p, look),
      h('span', { class: 'chip-text' },
        h('strong', { 'data-part': 'chip-name' }, p.name),
        h('small', {}, h('span', { 'data-part': 'chip-mood' }, words),
          look.restless ? [' · ', h('span', { 'data-part': 'chip-restless', class: 'restless' }, 'restless')] : null))),
    card,
  ) as HTMLDetailsElement;
  return popover(ctx, details, `card:${p.id}`);
}

/** A strip of the people the player manages, under the columns: its heading, an optional help line, and their chips. */
export const peopleStrip = (panel: string, title: string, help: string | null, chips: Child): HTMLElement =>
  h('section', { 'data-panel': panel, 'data-place': 'strip', class: 'team' },
    h('div', { class: 'strip-head' }, panelHead(title, help)),
    h('div', { class: 'chips-row' }, chips));

/**
 * A panel's heading with its help a press away: an info button beside the heading that opens the help line under it,
 * closed at first. The help is reference, read once; shown open, it crowded every panel of the work column.
 */
// @spec UI-HELP-002
export function panelHead(title: string, help: string | null): HTMLElement {
  return h('div', { class: 'panel-head' },
    h('h2', {}, title),
    help
      ? h('details', { 'data-part': 'help-toggle', class: 'panel-help' },
          h('summary', { title: `About ${title}`, 'aria-label': `About ${title}` }, icon('info')),
          h('p', { 'data-part': 'help', class: 'help' }, help))
      : null);
}

/** The line under a restless person's mood: a quit is coming, and what answers it. */
// @spec UI-QUIT-002
export const restlessSign = (restless: boolean): Child =>
  restless ? h('p', { 'data-field': 'restless', class: 'restless' }, 'Restless: may leave within weeks unless they get what they want.') : null;

/** A unit's leader as a person, with their unit under them. */
export function leaderCard(m: LeaderCard, attribute: string, role: string, unit: Child = null): Child {
  return h(
    'article',
    { [attribute]: m.id, class: 'person' },
    face(m, { mouth: m.motivation, stress: m.stress, restless: m.restless }),
    h('div', { class: 'who' }, h('strong', { 'data-field': 'name' }, m.name), h('span', { class: 'role' }, `${role} · `, h('span', { 'data-field': 'personality' }, m.personality ?? ''))),
    h('p', { class: 'mood' }, 'Seems ', h('strong', { 'data-field': 'motivation' }, bandWord('motivation', m.motivation)), ' and ', h('strong', { 'data-field': 'stress' }, bandWord('stress', m.stress)), '.'),
    restlessSign(m.restless),
    h('p', { class: 'facts' }, 'Leads: ', h('span', { 'data-field': 'skill' }, bandWord('skill', m.skill)), ' · wants ', h('span', { 'data-field': 'want' }, m.want), ' · ', h('span', { 'data-field': 'performance' }, m.performance),
      // @spec UI-SENIOR-014
      m.rates ? [' · ', h('span', { 'data-field': 'rates' }, `rates ${m.rates}`)] : null),
    m.memory.length ? h('ul', { 'data-part': 'memory', class: 'memory' }, m.memory.map((note) => h('li', {}, note))) : null,
    unit,
  );
}

export interface OutsiderCard {
  id: string;
  name: string;
  personality: string | null;
  role: 'executive' | 'peer';
  trust: number;
  want: string;
  memory: string[];
}

/** Someone above or beside the player: their role in words, how much they trust the player, their want and memory. */
/** The trust band from which someone above or beside the player is trusting, below which their card says what wins them back. */
const TRUSTING = 3;

// @spec UI-VP-025
export function outsiderCard(u: OutsiderCard, roles: { executive: string; peer: string }, account?: string[], winBack?: Record<string, string>): Child {
  const lever = winBack && u.trust < TRUSTING ? winBack[u.role] : undefined;
  return h(
    'article',
    { 'data-outsider': u.id, class: 'person' },
    face(u, { mouth: u.trust }),
    h('div', { class: 'who' }, h('strong', { 'data-field': 'name' }, u.name), h('span', { class: 'role' }, h('span', { 'data-field': 'role' }, roles[u.role]), ' · ', h('span', { 'data-field': 'personality' }, u.personality ?? ''))),
    h('p', { class: 'facts' }, 'Trusts you: ', h('span', { 'data-field': 'trust' }, bandWord('trust', u.trust)), ' · wants ', h('span', { 'data-field': 'want' }, u.want)),
    lever ? h('p', { 'data-field': 'win-back', class: 'facts' }, lever) : null,
    u.memory.length ? h('ul', { 'data-part': 'memory', class: 'memory' }, u.memory.map((note) => h('li', {}, note))) : null,
    account ? h('ul', { 'data-field': 'account', class: 'account' }, account.map((line) => h('li', {}, line))) : null,
  );
}

/**
 * The recap's lines for people above or beside the player whose trust moved: a fall ends, for the first of each role,
 * with what wins that role's trust back, so a line that only says someone trusts you less has a lever beside it.
 */
// @spec UI-VP-023
export function trustLines(items: { id: string; name: string; change: string; because?: string[] }[], roleOf: (id: string) => string | undefined, winBack: Record<string, string>): string[] {
  const told = new Set<string>();
  return items.map((u) => {
    const role = roleOf(u.id);
    const lever = u.change === 'trusts you less' && role && winBack[role] && !told.has(role) ? winBack[role] : undefined;
    if (lever) told.add(role!);
    const line = `${u.name} ${u.change}${u.because?.length ? `, mostly from ${u.because.join(' and ')}` : ''}.`;
    return lever ? `${line} ${lever}` : line;
  });
}

/** A recap part: its heading and list when it has items, an empty part otherwise. */
export const recapPart = (name: string, title: string, items: Child[]) => (items.length ? h('div', { 'data-part': name }, h('h3', {}, title), h('ul', {}, items)) : h('div', { 'data-part': name }));

/** A recap line for a leader: their changes, then their notes. */
export const leaderLine = (m: { name: string; changes: string[]; notes: string[] }) => [h('strong', {}, m.changes.length ? `${m.name}: ${m.changes.join(' and ')}.` : `${m.name}.`), m.notes.length ? ` ${m.notes.join('. ')}.` : ''];

/** Chips for each leader whose motivation, stress or management skill moved a band, and for what moved below the bands. */
export function leaderChips(a: LeaderCard[], b: LeaderCard[], prefix: string, moved: PersonShift, out: Chip[]) {
  const move = moverInto(out);
  const leads = new Map(b.map((m) => [m.id, m]));
  for (const m of a) {
    const n = leads.get(m.id);
    if (!n) continue;
    move(`${prefix}:${m.id}:motivation`, m.name, m.motivation, n.motivation, true, 'more motivated', 'less motivated');
    move(`${prefix}:${m.id}:stress`, m.name, m.stress, n.stress, false, 'more stressed', 'less stressed');
    nudgeChips(prefix, m, { stress: m.stress !== n.stress, motivation: m.motivation !== n.motivation }, moved, out);
    move(`${prefix}:${m.id}:skill`, m.name, m.skill, n.skill, true, 'a better leader', 'a weaker leader');
  }
}

/** Chips for each unit whose headcount changed. */
export function headcountChips(a: { id: string; name: string; headcount: number }[], b: { id: string; headcount: number }[], prefix: string, out: Chip[]) {
  const units = new Map(b.map((g) => [g.id, g]));
  for (const g of a) {
    const n = units.get(g.id);
    const d = n ? n.headcount - g.headcount : 0;
    if (d !== 0) out.push({ key: `${prefix}:${g.id}:headcount`, text: `${g.name}: ${headcountWords(d)}`, tone: d > 0 ? 'good' : 'bad' });
  }
}

/** Chips for each person above or beside the player whose trust moved a band. */
export function trustChips(a: { id: string; name: string; trust: number }[], b: { id: string; trust: number }[], out: Chip[]) {
  const move = moverInto(out);
  const above = new Map(b.map((u) => [u.id, u]));
  for (const u of a) {
    const n = above.get(u.id);
    if (n) move(`outsider:${u.id}:trust`, u.name, u.trust, n.trust, true, 'trusts you more', 'trusts you less');
  }
}

/** Chips for the player's energy and reputation. */
export function playerChips(a: { energy: number; reputation: number }, b: { energy: number; reputation: number }, out: Chip[]) {
  const move = moverInto(out);
  move('player:energy', 'You', a.energy, b.energy, true, 'more energy', 'less energy');
  move('player:reputation', 'Your reputation', a.reputation, b.reputation, true, 'up', 'down');
}

/** The level's part of the career summary: quarters at the level, and the leaders who joined and were let go. */
export function careerLines(c: { quarters: number; joined: string[]; letGo: string[] }, level: string, leaders: { label: string; field: string }): Child {
  const names = (xs: string[]) => (xs.length ? xs.join(', ') : 'nobody');
  return [
    h('li', {}, `Quarters as a ${level}: `, h('span', { 'data-field': 'quarters' }, c.quarters)),
    h('li', {}, `${leaders.label} who joined: `, h('span', { 'data-field': `${leaders.field}-joined` }, names(c.joined))),
    h('li', {}, `${leaders.label} you let go: `, h('span', { 'data-field': `${leaders.field}-let-go` }, names(c.letGo))),
  ];
}

/** A review measure's value in words for the measures the quarterly levels share; undefined for any other. */
export function sharedMeasureValue(id: string, value: number, confidence: string[]): string | undefined {
  if (id.startsWith('goal:')) return value >= 1 ? 'met' : 'missed';
  const band = Math.max(0, Math.min(4, Math.floor(value / 20)));
  if (confidence.includes(id)) return bandWord('trust', band);
  switch (id) {
    case 'projectsOnTime':
    case 'regrettedAttrition':
      return value === 0 ? 'none' : String(value);
    case 'motivation':
    case 'stress':
    case 'reputation':
      return bandWord(id, band);
    default:
      return undefined;
  }
}

/**
 * A stay conversation's choices, the offer to keep them with what keeps that promise at this level: said where the
 * promise is made, not only in the recap after, since a habit that works against it breaks it.
 */
// @spec UI-PROMISE-005
export function stayChoices(ctx: { run: { sim: { people: Record<string, { want: string } | undefined> } }; view?: unknown }, personId: string | undefined, choices: { id: string; label: string }[], keeps: (kindId: string) => string | undefined): { id: string; label: string; note?: string }[] {
  const want = personId ? ctx.run.sim.people[personId]?.want : undefined;
  const holds = want ? keeps(`stay:${want}`) : undefined;
  // @spec UI-PROMISE-007
  const not = personId && want && holdsNow(ctx.view, personId, `stay:${want}`) === false ? ", which it doesn't right now" : '';
  return choices.map((c) => (c.id === 'keep' && holds ? { ...c, note: `it holds while ${holds}${not}` } : c));
}

/**
 * The quarter just ended's most telling change for the director and the VP: the first unit expected to lose people
 * whose recap names what pushed it there; none otherwise.
 */
// @spec UI-QUIT-005
export function orgLastTurn(recap: unknown): string | null {
  const ahead = (recap as { changes?: { lossesAhead?: { name: string; count: number; because?: string[] }[] } } | null)?.changes?.lossesAhead ?? [];
  const x = ahead.find((a) => a.because?.length);
  return x ? `${x.name} may lose about ${x.count} next quarter, mostly from ${x.because!.join(' and ')}.` : null;
}
