import { draftObject } from './drafts';
import { dueWords, peopleStrip, personChip, projectLine, promisesOnHabit, restingPromises, restlessSign, stayChoices, timelinesFor, turnWords, usualAnswers, panelHead } from './org';
import { face } from './faces';
import { icon, pips } from './icons';
import { headcountWords, moverInto, nudgeChips } from './chips';
import { SENIOR_TUNING, headsLostLastMonth, quitLastMonth, shippedLastMonth, type CalibrationEntry, type ManagerView, type SeniorRecap, type SeniorState, type SeniorView } from '../levels/senior-manager';
import type { Run } from '../loop';
import { RATINGS, type Rating } from '../sim';
import { RATING_TONES, bandWord } from './bands';
import { h, type Child } from './dom';
import { headsChangeLine, headsLostLine, heldBy, lateness, quitLine, shareWord, leaderName } from './text';

/** Whose account of a team the card shows: the player's own look, its manager's report, or what the player hears. */
function sourceOf(t: SeniorView['teams'][number], managers: ReadonlyMap<string, { name: string }>): string {
  if (t.truth) return 'as you saw it';
  return t.managerId ? `as ${managers.get(t.managerId)?.name ?? 'their manager'} tells it` : 'as you hear it';
}
import type { Chip, LevelRenderer, MomentDetails, PersonShift, ScreenContext } from './app';

/** The senior manager's How to play topics. */
// @spec UI-HELP-001
/** For a friction beyond the team's manager: who it sits above. */
const sitsAbove = (manager: string | null) => (manager ? ` It sits above ${manager}.` : '');

export const SENIOR_HELP_TOPICS = [
  { id: 'how-to-play', title: 'How to play', text: 'Each month is a handful of moments. Your managers run the teams; you run your managers. Pick what you do, or let it wait. A recap ends the month.' },
  { id: 'managers', title: 'Managers', text: 'Your managers act for you. Coaching grows them, and fixes a problem once they are developing, but takes time to show in a project’s schedule. Stepping in fixes it now, costs your energy, and teaches them nothing. Leaving it with them costs nothing, and works for a capable manager.' },
  { id: 'told', title: "What you're told", text: "Each team is shown as its manager tells it. A manager who struggles or doesn't trust you makes it sound better than it is. Close oversight and skip-levels show you the truth." },
  { id: 'calibration', title: 'Calibration', text: 'Before each review your managers propose their teams’ ratings. Compare them with what each team delivered, and move heads up or down. The group shares a curve with fewer top ratings than a strong group earns: decide whose people give one up, or argue for an exception, which the room hears when every top rating is one its team delivered.' },
  { id: 'energy', title: 'Energy', text: 'Your energy falls with what you take on yourself and recovers in quieter months. Four months in a row at the edge and you burn out.' },
  { id: 'reviews', title: 'Reviews', text: 'Every six months your own manager reviews you: delivery, retention, your teams’ health, how your managers grew, calibration and the period’s goals. From your third review on, two of your reviews in a row rated exceeds or better get you promoted to director. After three years without one, the run ends.' },
  { id: 'usual', title: 'Usual answers', text: 'Give an approval request or ratings being drafted the same answer twice running, and it offers to make that answer your usual one. A usual answer is given for you at the month’s end and listed in the recap, until it costs you something you can see; then the card comes back to you. Your habits lists your usual answers, and you can drop any of them there.' },
] as const;

const PANEL_HELP = {
  teams: 'Each team is shown as its manager tells it, unless you saw for yourself.',
  habits: 'Changes apply from this month’s end, and to moments from next month.',
};

const HABITS = {
  oneOnOnes: { label: '1:1s with your managers', options: { weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly' }, what: '1:1s build trust and reveal what each manager wants. More of them cost more of your energy.' },
  backfill: { label: 'When someone leaves', options: { fast: 'Backfill fast', holdTheBar: 'Hold the bar' }, what: 'Fast fills a gap in a month with a weaker hire; holding the bar takes two months and keeps the team strong.' },
  newWork: { label: 'New work for an idle team', options: { ask: 'Decide each time', assign: 'Give it to a team with room' }, what: 'Deciding each time, a launch, a handover or a team’s own project comes to you about once a quarter, and while you take them your manager sends ordinary work between. Giving it to a team with room saves the decision; you still decide when the idle team is strained.' },
  skipLevel: { label: 'Skip-level listening', options: { none: 'None', monthly: 'Monthly' }, what: 'Each month you listen to one team directly: you see how it really is, and hear what its manager hasn’t said.' },
} as const;
const OVERSIGHT = { handsOff: 'Hands-off', coaching: 'Coaching', close: 'Close' } as const;

const viewOf = (ctx: ScreenContext) => ctx.view as SeniorView;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The habit controls, sending a habit change at once. */
// @spec UI-SENIOR-004
function habitControls(ctx: ScreenContext, withHelp: boolean): Child {
  const v = viewOf(ctx);
  const control = (key: string, label: string, value: string, options: Record<string, string>, command: Record<string, string>, what?: string, resting: Child = null) =>
    h(
      'div',
      { class: 'habit' },
      h('label', {}, h('span', { class: 'habit-name' }, label), ' ',
        h(
          'select',
          { 'data-habit': key, value, onChange: (e: Event) => ctx.send({ kind: 'plan', command: { kind: 'habit', ...command, value: (e.target as HTMLSelectElement).value } }, `habit:${key}`, { keepFocus: true }) },
          Object.entries(options).map(([id, text]) => h('option', { value: id }, text)),
        ),
        ctx.errorFor(`habit:${key}`)),
      withHelp && what ? h('p', { class: 'help' }, what) : null,
      resting,
    );
  // @spec UI-PROMISE-008
  return [
    ...v.managers.map((m) => control(`oversight:${m.id}`, `Oversight of ${m.name}`, v.habits.oversight[m.id] ?? 'coaching', OVERSIGHT, { habit: 'oversight', managerId: m.id },
      'Hands-off is cheap and lets a strong manager grow; close shows you the truth and catches problems, at a cost to your energy and their trust.', promisesOnHabit(ctx, PROMISE_KEEPS, `oversight:${m.id}`, ['growth', 'autonomy'], m.id))),
    ...(['oneOnOnes', 'backfill', 'skipLevel', 'newWork'] as const).map((id) => control(id, HABITS[id].label, v.habits[id], HABITS[id].options, { habit: id }, HABITS[id].what, id === 'oneOnOnes' ? promisesOnHabit(ctx, PROMISE_KEEPS, id, ['recognition']) : null)),
  ];
}

/** Each team with its projects, as its manager tells it or as the player saw it, leading the screen; the managers as a strip; the habits. */
// @spec UI-SENIOR-002, UI-SENIOR-003, UI-SENIOR-004, UI-SENIOR-019
function panels(ctx: ScreenContext): Child {
  const v = viewOf(ctx);
  const managers = new Map(v.managers.map((m) => [m.id, m]));
  // @spec UI-SENIOR-023: every team's projects on one timeline, forecast in months
  const timelined = timelinesFor(ctx, v.teams.flatMap((t) => t.projects), turnWords('month', ctx.run.levelStartWeek));
  const team = (t: SeniorView['teams'][number]) => {
    const m = t.managerId ? managers.get(t.managerId) : undefined;
    return h(
      'article',
      { 'data-team': t.id, ...(t.managerId ? {} : { 'data-leaderless': true }), class: 'team-card project' },
      // @spec UI-LAYOUT-016: who leads it on the name's line
      h('div', { class: 'card-head' },
        h('strong', { 'data-field': 'team-name' }, t.name),
        m ? h('span', { 'data-field': 'lead', class: 'role' }, `Led by ${m.name}`) : h('span', { class: 'leaderless' }, 'No manager yet')),
      h('p', { class: 'facts' },
        h('span', { 'data-field': 'headcount' }, plural(t.headcount, 'person', 'people')),
        ' · seem ', h('strong', { 'data-field': 'motivation' }, bandWord('motivation', t.motivation)),
        ' and ', h('strong', { 'data-field': 'stress' }, bandWord('stress', t.stress)),
        ' · risk of losing people ', h('span', { 'data-field': 'attrition' }, bandWord('risk', t.attritionRisk))),
      h('p', { class: 'source' }, h('small', { 'data-field': 'source' }, sourceOf(t, managers))),
      t.projects.map((p) => projectLine(p, (d) => dueWords(ctx.run.levelStartWeek, 'month', d), timelined)),
    );
  };
  const card = (m: SeniorView['managers'][number]) =>
    h(
      'article',
      { 'data-manager': m.id, class: 'person' },
      face(m, { mouth: m.motivation, stress: m.stress, restless: m.restless }),
      h('div', { class: 'who' }, h('strong', { 'data-field': 'name' }, m.name), h('span', { class: 'role' }, 'manager · ', h('span', { 'data-field': 'personality' }, m.personality ?? ''))),
      h('p', { class: 'mood' }, 'Seems ', h('strong', { 'data-field': 'motivation' }, bandWord('motivation', m.motivation)), ' and ', h('strong', { 'data-field': 'stress' }, bandWord('stress', m.stress)), '.'),
      restlessSign(m.restless),
      h('p', { class: 'facts' }, 'Manages: ', h('span', { 'data-field': 'skill' }, bandWord('skill', m.skill)), ' · wants ', h('span', { 'data-field': 'want' }, m.want), ' · ', h('span', { 'data-field': 'performance' }, m.performance)),
      m.memory.length ? h('ul', { 'data-part': 'memory', class: 'memory' }, m.memory.map((note) => h('li', {}, note))) : null,
    );
  const led = v.teams.flatMap((t) => (t.managerId && managers.has(t.managerId) ? [managers.get(t.managerId)!] : []));
  return [
    h(
      'section',
      { 'data-panel': 'teams', 'data-place': 'lead', class: 'projects' },
      panelHead('Your teams', PANEL_HELP.teams),
      v.teams.map(team),
    ),
    peopleStrip('managers', 'Your managers', null, led.map((m) => personChip(ctx, m, card(m)))),
    h(
      'details',
      { 'data-panel': 'habits', class: 'habits', open: ctx.drafts.get('habits')?.open === 'true', onToggle: (e: Event) => ctx.drafts.set('habits', { open: String((e.target as HTMLDetailsElement).open) }) },
      h('summary', {}, 'Your habits'),
      h('p', { 'data-part': 'help', class: 'help' }, PANEL_HELP.habits),
      habitControls(ctx, false),
      restingPromises(ctx, PROMISE_KEEPS),
      usualAnswers(ctx),
    ),
  ];
}

/**
 * The moves, one rating at a time, that take a team's proposal to what it delivered: heads above where they belong come
 * down first, from the top, then heads below come up.
 */
function movesToDelivered(proposed: Record<Rating, number>, delivered: Record<Rating, number>): { from: Rating; to: Rating; count: number }[] {
  const now = { ...proposed };
  const moves: { from: Rating; to: Rating; count: number }[] = [];
  for (let i = RATINGS.length - 1; i > 0; i--) {
    const extra = now[RATINGS[i]!] - delivered[RATINGS[i]!];
    if (extra > 0) {
      moves.push({ from: RATINGS[i]!, to: RATINGS[i - 1]!, count: extra });
      now[RATINGS[i]!] -= extra;
      now[RATINGS[i - 1]!] += extra;
    }
  }
  for (let i = 0; i < RATINGS.length - 1; i++) {
    const extra = now[RATINGS[i]!] - delivered[RATINGS[i]!];
    if (extra > 0) {
      moves.push({ from: RATINGS[i]!, to: RATINGS[i + 1]!, count: extra });
      now[RATINGS[i]!] -= extra;
      now[RATINGS[i + 1]!] += extra;
    }
  }
  return moves;
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number) => NUMBER_WORDS[n] ?? String(n);

/** Top ratings held against the curve, in words: "three more top ratings than the curve allows". */
// @spec UI-SENIOR-013
export function curveGap(held: number, room: number, again = false): string {
  if (held === room) return again ? 'exactly as many as it allows' : 'exactly as many top ratings as the curve allows';
  const n = Math.abs(held - room);
  const more = held > room ? 'more' : 'fewer';
  return again ? `${inWords(n)} ${more} than it allows` : `${inWords(n)} ${more} top rating${n === 1 ? '' : 's'} than the curve allows`;
}

/** A team's calibration in a sentence: whose proposal it is, and how its top ratings stand against what the team earned. */
// @spec UI-SENIOR-005
export function proposesLine(manager: string | undefined, team: string, proposed: number, earned: number, held: number): string {
  const tops = `${inWords(proposed)} top rating${proposed === 1 ? '' : 's'}`;
  return `${manager ? `${manager} proposes ${tops}` : `The proposal is ${tops}`}; ${team} earned ${earned === proposed ? 'that many' : earned === 0 ? 'none' : inWords(earned)}.${held === proposed ? '' : ` As the moves stand, it holds ${held === 0 ? 'none' : inWords(held)}.`}`;
}

/** The moves, a rating at a time, that take one head out of the top ratings to meets: from exceeds first. */
// @spec UI-SENIOR-005
export function holdBack(shown: Pick<Record<Rating, number>, 'exceeds' | 'outstanding'>): { from: Rating; to: Rating; count: number }[] {
  const down = [{ from: 'outstanding', to: 'exceeds', count: 1 }, { from: 'exceeds', to: 'meets', count: 1 }] as const;
  if (shown.exceeds > 0) return down.slice(1);
  return shown.outstanding > 0 ? [...down] : [];
}

/** A count of heads at a rating as that many squares in the rating's colour, hidden from assistive technology. */
// @spec UI-SENIOR-024
export function heads(n: number, rating: Rating): HTMLElement {
  return h('span', { class: 'heads', 'data-part': 'heads', 'data-count': n, 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('span', { 'data-tone': RATING_TONES[rating] ?? 'mid' })));
}

/** Calibration: each team's proposal, with the player's moves so far, beside what it delivered, and the group's curve. */
// @spec UI-SENIOR-005, UI-SENIOR-011
function calibration(ctx: ScreenContext, moment: SeniorView['moments'][number]): Child {
  const v = viewOf(ctx);
  // Settled over the curve: what is left is the room's question, asked by the moment's own choices.
  if (moment.overCurve) {
    return h('p', { 'data-part': 'over-curve' }, pips(moment.overCurve.held, moment.overCurve.room), `Your teams hold ${curveGap(moment.overCurve.held, moment.overCurve.room)}. ${moment.choices.some((c) => c.id === 'argue') ? 'Argue for an exception, or let' : 'Let'} the room trim to the curve.`, ' ', h('small', {}, `(${moment.overCurve.held} top ratings, exceeds and outstanding, against ${moment.overCurve.room})`));
  }
  const key = `calibration:${moment.id}`;
  const moves = draftObject<{ from: Rating; to: Rating; count: number }[]>(ctx.drafts.get(key)?.moves);
  const save = () => {
    ctx.drafts.set(key, { moves: JSON.stringify(moves) });
    ctx.refresh();
  };
  // A fold keeps what the player opened across the redraw each move makes.
  const fold = (id: string, summary: string, body: Child) =>
    h('details', { 'data-fold': id, class: 'fold', open: ctx.drafts.get(`fold:${moment.id}:${id}`)?.open === 'true', onToggle: (e: Event) => ctx.drafts.set(`fold:${moment.id}:${id}`, { open: String((e.target as HTMLDetailsElement).open) }) }, h('summary', {}, summary), body);
  const names = new Map(v.teams.map((t) => [t.id, t.name]));
  const teamOf = new Map(v.teams.map((t) => [t.id, t]));
  const shownOf = (entry: CalibrationEntry) => {
    const shown = { ...entry.proposed };
    for (const m of moves[entry.teamId] ?? []) {
      shown[m.from] -= m.count;
      shown[m.to] += m.count;
    }
    return shown;
  };
  const held = moment.calibration!.reduce((n, entry) => {
    const shown = shownOf(entry);
    return n + shown.exceeds + shown.outstanding;
  }, 0);
  const deliveredTop = moment.calibration!.reduce((n, entry) => n + entry.delivered.exceeds + entry.delivered.outstanding, 0);
  const overNext = moment.curveChoices?.some((c) => c.id === 'argue') ? OVER_CURVE_NEXT : OVER_CURVE_TRIM;
  const setAllDelivered = () => {
    for (const entry of moment.calibration!) moves[entry.teamId] = movesToDelivered(entry.proposed, entry.delivered);
    save();
  };
  return [
    moment.curve !== undefined
      ? h(
          'p',
          { 'data-part': 'curve', class: held > moment.curve ? 'over' : undefined },
          // @spec UI-SENIOR-021: the group's top ratings against the curve, in dots
          pips(held, moment.curve),
          // @spec UI-SENIOR-027: where the teams stand against the curve first; the rest of the words quieter after it
          h('span', { 'data-field': 'curve-words' },
            h('span', { class: 'curve-lead' }, `As the moves stand, your teams hold ${curveGap(held, moment.curve)}.`), ' ',
            h('span', { class: 'curve-more' }, `Set to what they delivered, they would hold ${curveGap(deliveredTop, moment.curve, true)}.${held > moment.curve ? overNext : ''}`)),
        )
      : null,
    // @spec UI-SENIOR-027: the group's moves and its references on one row, the references opening over the scene
    h('div', { class: 'calib-tools' },
    h('button', { 'data-action': 'set-all-delivered', class: 'with-icon calib-button', onClick: setAllDelivered }, icon('check'), 'Set every team to what it delivered'),
    moment.curve !== undefined
      ? fold('counts', 'The counts', h('p', { 'data-part': 'counts' },
          'Top ratings, exceeds and outstanding: ',
          h('strong', { 'data-curve-held': '' }, String(held)),
          ' as the moves stand, of ',
          h('strong', { 'data-curve-room': '' }, String(moment.curve)),
          ' the curve allows; ',
          h('strong', { 'data-curve-delivered': '' }, String(deliveredTop)),
          ' set to what they delivered.'))
      : null,
    // @spec UI-SENIOR-026: what a cut costs, a line away rather than a paragraph in the way
    h('details', { class: 'fold cut-cost-fold' }, h('summary', {}, 'What holding a rating back costs'), h('p', { 'data-part': 'cut-cost', class: 'help' }, 'A head rated below what it delivered costs its team motivation, more on a small team, and its manager trust. Whose it is matters: someone who can wait costs little, and someone who went without last time, or may leave, costs more. Whoever goes without is asked about again next time.')),
    ),
    // @spec UI-SENIOR-026: the ways to settle ahead of the teams, in view without scrolling and covering nothing
    h('div', { 'data-part': 'settle-bar', class: 'settle-bar' }, settleButtons(ctx, moment, moves, moment.curve !== undefined && held > moment.curve)),
    moment.calibration!.map((entry) => {
      const shown = shownOf(entry);
      const move = (from: Rating, to: Rating) => () => {
        const teamMoves = moves[entry.teamId] ?? [];
        teamMoves.push({ from, to, count: 1 });
        moves[entry.teamId] = teamMoves;
        save();
      };
      const team = teamOf.get(entry.teamId);
      const manager = v.managers.find((x) => x.id === entry.managerId);
      const back = holdBack(shown);
      const hold = () => {
        moves[entry.teamId] = [...(moves[entry.teamId] ?? []), ...back];
        save();
      };
      return h(
        'div',
        // The manager's face is added after the redraw, copied from the strip (UI-SENIOR-020).
        { 'data-calibration': entry.teamId, 'data-manager': entry.managerId ?? undefined, class: 'calibration' },
        h('h3', {}, names.get(entry.teamId) ?? entry.teamId),
        // Whose proposal it is, against what the team earned, before any count.
        // @spec UI-SENIOR-020: the team's top ratings as the moves stand against what it earned, in dots
        pips(shown.exceeds + shown.outstanding, entry.delivered.exceeds + entry.delivered.outstanding),
        h('p', { 'data-field': 'proposes' }, proposesLine(manager?.name, names.get(entry.teamId) ?? entry.teamId, entry.proposed.exceeds + entry.proposed.outstanding, entry.delivered.exceeds + entry.delivered.outstanding, shown.exceeds + shown.outstanding)),
        // Who can bear a cut: the team's size and its risk of losing people, as its panel shows it.
        team
          ? h('p', { 'data-field': 'bears' }, `${team.headcount} people · risk of losing people ${bandWord('risk', team.attritionRisk)}`)
          : null,
        // Whose the last one is, and their manager's word for them.
        // @spec UI-SENIOR-016
        // @spec UI-SENIOR-028: what the manager's words say the case rests on, as data for tooling; without their words, the scene doesn't say
        entry.case ? h('p', { 'data-field': 'case', ...(entry.case.voice && { 'data-facts': JSON.stringify({ ground: entry.case.ground }) }) }, `The last top rating it earned is ${entry.case.name}’s.${entry.case.voice ? ` ${manager?.name ?? 'Their manager'}: ${entry.case.voice}` : ''}`) : null,
        // The team's two moves, beside what they act on.
        h('div', { class: 'calib-actions' },
        // The cut itself, in one move: one earned top rating fewer here.
        back.length ? h('button', { 'data-hold-back': entry.teamId, class: 'with-icon calib-button', onClick: hold }, icon('down'), entry.case && shown.exceeds + shown.outstanding === entry.delivered.exceeds + entry.delivered.outstanding ? `Hold ${entry.case.name}’s back` : 'Hold one top rating back') : null,
        // One move undoes the manager's inflation, at the same cost as moving each head.
        h('button', { 'data-set-delivered': entry.teamId, class: 'with-icon calib-button', onClick: () => { moves[entry.teamId] = movesToDelivered(entry.proposed, entry.delivered); save(); } }, icon('check'), 'Set to what it delivered')),
        fold(`ratings:${entry.teamId}`, 'Every rating, head by head', h(
          'table',
          {},
          h('tr', {}, h('th', {}, 'Rating'), h('th', {}, 'Proposed'), h('th', {}, 'Delivered'), h('th', {}, 'Move a head')),
          RATINGS.map((r, i) =>
            h(
              'tr',
              {},
              h('td', {}, r),
              // @spec UI-SENIOR-024: each count beside its heads, as squares in the rating's colour
              h('td', { 'data-proposed': r }, shown[r], heads(shown[r], r)),
              h('td', { 'data-delivered': r }, entry.delivered[r], heads(entry.delivered[r], r)),
              h('td', {},
                shown[r] > 0 && i > 0 ? h('button', { 'data-move': `${entry.teamId}:${r}:${RATINGS[i - 1]}`, class: 'calib-button', onClick: move(r, RATINGS[i - 1]!) }, `Down to ${RATINGS[i - 1]}`) : null,
                shown[r] > 0 && i < RATINGS.length - 1 ? h('button', { 'data-move': `${entry.teamId}:${r}:${RATINGS[i + 1]}`, class: 'calib-button', onClick: move(r, RATINGS[i + 1]!) }, `Up to ${RATINGS[i + 1]}`) : null),
            ),
          ),
        )),
      );
    }),
  ];
}

/**
 * Settling: one button within the curve; over it, the room's question asked with the settlement, since a healthy group
 * is over at nearly every calibration and a second screen made each one the same two clicks.
 */
// @spec UI-SENIOR-005
function settleButtons(ctx: ScreenContext, moment: SeniorView['moments'][number], moves: Record<string, unknown>, over: boolean): Child {
  const send = (prefix: string) => () => ctx.send({ kind: 'answer', momentId: moment.id, choiceId: `${prefix}${JSON.stringify(moves)}` }, `moment:${moment.id}`);
  if (!over || !moment.curveChoices?.length) return h('button', { 'data-action': 'settle', class: 'primary with-icon', onClick: send('settle:') }, icon('scale'), 'Settle calibration');
  // @spec UI-SENIOR-025: settling over the curve is the decision, so each way of settling is drawn as a choice
  return moment.curveChoices.map((c) => {
    const label = `Settle, and ${c.label.charAt(0).toLowerCase()}${c.label.slice(1)}`;
    // The move in bold, what it costs under it: the same words, laid out to keep the pinned bar short.
    const cut = label.indexOf(': ');
    const words = cut < 0 ? [label] : [h('strong', {}, label.slice(0, cut + 1)), ' ', h('small', {}, label.slice(cut + 2))];
    return h('button', { 'data-action': 'settle', 'data-then': c.id, class: 'with-icon choice settle-choice', onClick: send(`settle+${c.id}:`) }, icon('scale'), h('span', {}, words));
  });
}

/** A senior manager moment for the scene: the manager's skill beside choices that depend on them, and calibration's own scene. */
// @spec UI-SENIOR-005, UI-SENIOR-006
function moment(ctx: ScreenContext, momentId: string): MomentDetails | undefined {
  const v = viewOf(ctx);
  const m = v.moments.find((x) => x.id === momentId);
  if (!m) return undefined;
  if (m.kind === 'calibration') return { title: m.title, text: m.text, detail: calibration(ctx, m), choices: m.choices };
  const manager = m.managerIds.length === 1 ? v.managers.find((x) => x.id === m.managerIds[0]) : undefined;
  // @spec UI-PROMISE-005
  if (m.kind === 'stay') return { title: m.title, text: m.text, choices: stayChoices(ctx, m.managerIds[0], m.choices, (k) => PROMISE_KEEPS[k]) };
  const note = (x: ManagerView | undefined) => (x ? `${x.name} manages at ${bandWord('skill', x.skill)}` : undefined);
  // New work names a team in each choice that gives it: the skill beside it is that team's manager's, and none beside the rest.
  if (m.kind === 'newWork') {
    const of = (teamId: string | undefined) => v.managers.find((x) => x.teamId === teamId);
    const target = (id: string): string | undefined => {
      if (id === 'give' || id === 'giveAlways') return m.teamId;
      return id.startsWith('giveTo:') ? id.slice('giveTo:'.length) : undefined;
    };
    return { title: m.title, text: m.text, choices: m.choices.map((c) => ({ ...c, note: note(of(target(c.id))) })) };
  }
  return { title: m.title, text: m.text, choices: m.choices.map((c) => ({ ...c, note: note(manager) })) };
}

function managerChips(a: SeniorView, b: SeniorView, moved: PersonShift, out: Chip[]) {
  const move = moverInto(out);
  const managers = new Map(b.managers.map((m) => [m.id, m]));
  for (const m of a.managers) {
    const n = managers.get(m.id);
    if (!n) continue;
    move(`manager:${m.id}:motivation`, m.name, m.motivation, n.motivation, true, 'more motivated', 'less motivated');
    move(`manager:${m.id}:stress`, m.name, m.stress, n.stress, false, 'more stressed', 'less stressed');
    nudgeChips('manager', m, { stress: m.stress !== n.stress, motivation: m.motivation !== n.motivation }, moved, out);
    move(`manager:${m.id}:skill`, m.name, m.skill, n.skill, true, 'a better manager', 'a weaker manager');
  }
}

function teamChips(a: SeniorView, b: SeniorView, out: Chip[]) {
  const move = moverInto(out);
  const teams = new Map(b.teams.map((t) => [t.id, t]));
  for (const t of a.teams) {
    const n = teams.get(t.id);
    if (!n) continue;
    move(`team:${t.id}:motivation`, t.name, t.motivation, n.motivation, true, 'more motivated', 'less motivated');
    move(`team:${t.id}:stress`, t.name, t.stress, n.stress, false, 'more stressed', 'less stressed');
    const d = n.headcount - t.headcount;
    if (d !== 0) out.push({ key: `team:${t.id}:headcount`, text: `${t.name}: ${headcountWords(d)}`, tone: d > 0 ? 'good' : 'bad' });
  }
}

/** A chip per band that moved for a manager, a team as shown, or the player, and per change in a team's headcount. */
// @spec UI-SENIOR-007
function chips(before: unknown, after: unknown, moved: PersonShift = () => 0): Chip[] {
  const a = before as SeniorView;
  const b = after as SeniorView;
  const out: Chip[] = [];
  managerChips(a, b, moved, out);
  teamChips(a, b, out);
  const move = moverInto(out);
  move('player:energy', 'You', a.player.energy, b.player.energy, true, 'more energy', 'less energy');
  move('player:reputation', 'Your reputation', a.player.reputation, b.player.reputation, true, 'up', 'down');
  return out;
}

/** The senior manager's part of the recap: what changed, or a quiet month, and the routine folded away. */
// @spec UI-SENIOR-008, UI-QUIT-001, UI-QUIT-006
function recap(run: Run, value: unknown): { changes: Child; routine: Child } {
  // @spec UI-QUIT-007
  const held = heldBy('manager');
  const r = value as SeniorRecap;
  const part = (name: string, title: string, items: Child[]) => (items.length ? h('div', { 'data-part': name }, h('h3', {}, title), h('ul', {}, items)) : h('div', { 'data-part': name }));
  const c = r.changes;
  const shipped = shippedLastMonth(run.level as SeniorState, run.sim);
  const quits = quitLastMonth(run.level as SeniorState, run.sim);
  const lost = headsLostLastMonth(run.level as SeniorState, run.sim);
  const followUps = c.followUps ?? [];
  const recovered = c.recovered ?? [];
  const heard = c.heard ?? [];
  const settled = c.settled ?? [];
  const quiet = !(c.firstTeam || c.recalled || c.managers.length || c.teams.length || c.heads.length || c.slipped.length || recovered.length || !!c.energy || c.assigned.length || followUps.length || shipped.length || quits.length || lost.length || heard.length || settled.length);
  return {
    changes: [
      quiet ? h('p', { 'data-part': 'recap-quiet', class: 'quiet' }, 'A quiet month.') : null,
      part('recap-shipped', 'Shipped', shipped.map((p) => h('li', {}, `${p.name} shipped ${lateness(p.weeksLate)} (${p.team})${p.byRule ? ', given by your rule' : ''}.`))),
      part('recap-left', 'Who left', [...quits.map((q) => h('li', { 'data-manager': q.personId }, quitLine(q))), ...lost.map((x) => h('li', { 'data-team': x.teamId }, headsLostLine({ ...x, because: c.pushedBy?.[x.teamId]?.[x.cause], leader: c.pushedBy?.[x.teamId]?.leader, leaderName: leaderName(run, x.teamId), held })))]),
      part('recap-managers', 'Your managers', c.managers.map((m) => h('li', { 'data-manager': m.id }, h('strong', {}, m.changes.length ? `${m.name}: ${m.changes.join(' and ')}.` : `${m.name}.`), m.notes.length ? ` ${m.notes.join('. ')}.` : ''))),
      // @spec SENIOR-RECAP-013: a team more stressed says what raised it
      part('recap-teams', 'Your teams', c.teams.map((t) => h('li', { 'data-team': t.id }, `${t.name}: ${t.changes.map((x) => (x === 'more stressed' && c.pushedBy?.[t.id]?.stress.length ? `more stressed (${c.pushedBy[t.id]!.stress.join(', ')})` : x)).join(' and ')}.`))),
      // @spec UI-FIRST-001
      // @spec UI-RECALL-001
      part('recap-recalled', 'Brought up', c.recalled ? [h('li', { 'data-recalled': c.recalled.personId }, c.recalled.text)] : []),
      part('recap-first', 'Your first team', c.firstTeam ? [h('li', {}, c.firstTeam)] : []),
      part('recap-heard', 'At the skip-level', heard.map((x) => h('li', { 'data-team': x.teamId }, heardLine(x)))),
      part('recap-followups', 'What came of it', followUps.map((line) => h('li', {}, line))),
      // @spec UI-SENIOR-008
      part('recap-settled', 'Settled', settled.map((x) => h('li', { 'data-team': x.teamId }, `${x.team}: ${x.text}; ${x.by === 'you' ? 'you' : x.by === 'above' ? 'your manager' : x.by} settled it.`))),
      part('recap-open', 'Still open', (c.stillOpen ?? []).map((x) => h('li', { 'data-team': x.teamId }, `${x.team}: ${x.text}, raised in month ${x.month}.${sitsAbove(x.above)}`))),
      part('recap-energy', 'Your energy', c.energy ? [h('li', {}, c.energy)] : []),
      part('recap-heads', 'People', c.heads.map((x) => h('li', {}, headsChangeLine(x)))),
      part('recap-slipped', 'What slipped', c.slipped.map((line) => h('li', {}, `${line}.`))),
      part('recap-recovered', 'Back on schedule', recovered.map((p) => h('li', {}, `${p.name} is back on schedule (${p.team}).`))),
      part('recap-assigned', 'New work', c.assigned.map((x) => h('li', { 'data-team': x.teamId }, `Your manager gave ${x.project} to ${x.name}${x.byRule ? ', by your rule' : ''}.`))),
    ],
    routine: [part('recap-habits', 'Your habits', r.routine.habits.map((line) => h('li', {}, line))), part('recap-goals', 'Goals', ((run.level as SeniorState).goalsTold ?? []).map((g) => h('li', {}, `${g.text}: ${g.progress}`)))],
  };
}

/** What a skip-level raised that never became a moment, and whether the team's manager had it in hand. */
// @spec SENIOR-HABIT-015, UI-SENIOR-015
function heardLine(x: { team: string; manager: string | null; text: string; inHand: boolean }): string {
  const said = `${x.team}'s engineers told you ${x.text}.`;
  if (!x.manager) return `${said} With no manager there yet, nobody has picked it up.`;
  return x.inHand ? `${said} ${x.manager} had it in hand.` : `${said} It's with ${x.manager} for now; you'll hear if it comes back.`;
}

/** The senior manager's review measures by name. */
// @spec UI-SENIOR-009
const MEASURE_NAMES: Record<string, string> = {
  completedOnTime: 'Projects shipped on time',
  onScheduleShare: 'Projects on schedule',
  regrettedAttrition: "People you'd have kept who left",
  motivation: 'Team motivation',
  stress: 'Team stress',
  managerGrowth: 'How much your managers grew',
  healthHeld: 'Teams that held up',
  calibrationQuality: 'Calibration quality',
  reputation: 'Your reputation',
};

/** What moves each of the level's review measures, said beside one that held the rating back. */
// @spec UI-REVIEW-003
/** What keeps a stay conversation's promise at this level: the habit or state that serves the want it promised. */
// @spec UI-PROMISE-004
const PROMISE_KEEPS: Record<string, string> = {
  "stay:growth": "you coach them in oversight",
  "stay:autonomy": "you leave them hands-off in oversight",
  "stay:recognition": "your 1:1s with your managers are at least fortnightly",
  "stay:stability": "their team stays below strained",
};

/** What would make a stay promise hold, by the habit and setting the habits panel names. */
const PROMISE_FIX: Record<string, (name: string) => string> = {
  'stay:growth': (name) => `set Oversight of ${name} to “Coaching” under Your habits`,
  'stay:autonomy': (name) => `set Oversight of ${name} to “Hands-off” under Your habits`,
  'stay:recognition': () => 'set 1:1s with your managers to “Weekly” or “Fortnightly” under Your habits',
  'stay:stability': (name) => `coach ${name} through their team's trouble, or step in`,
};

/** Said while the moves stand over the curve, so the player knows the exception is chosen with the settlement. */
export const OVER_CURVE_NEXT = ' Settle over it, and choose here whether to argue for an exception or let the room trim to the curve.';
/** The same when the room would not hold an exception. */
export const OVER_CURVE_TRIM = ' Settle over it, and the room trims to the curve.';

/** The panel shows teams as their managers tell it; the review reads them as they are, and a player held back by it should know why. */
const AS_IT_IS = "; the review reads each team as it is, which a manager who struggles or doesn't trust you tells you is better: close oversight and skip-levels show you how it really is";

const MEASURE_LEVERS: Record<string, string> = {
  completedOnTime: "teams deliver what they can carry: give new work to a team with room, and answer a manager who escalates a slipping project",
  onScheduleShare: "teams deliver what they can carry: give new work to a team with room, and answer a manager who escalates a slipping project",
  regrettedAttrition: "teams lose people as their stress and motivation slide; a stay conversation keeps a restless manager",
  // @spec UI-REVIEW-016
  motivation: `each team drifts toward what its manager sustains, so a stronger manager keeps a more motivated team${AS_IT_IS}`,
  stress: `each team drifts toward what its manager sustains, and stepping in on an escalation eases it at once${AS_IT_IS}`,
  managerGrowth: "coaching them, in oversight, through escalations and by getting two of them to agree a plan, raises their skill; stepping in doesn't",
  healthHeld: "a team holds up when its manager can sustain it: grow the weaker managers, and keep extra work off a strained team",
  calibrationQuality: "settle each team's ratings on what it delivered; a lenient manager's proposal sits above it",
  reputation: "projects on track raise it each week, and projects in trouble lower it",
};

function measureValue(_view: unknown, id: string, value: number): string | undefined {
  const share = (all: string) => shareWord(value, all);
  if (id.startsWith('goal:')) return value >= 1 ? 'met' : 'missed';
  switch (id) {
    case 'completedOnTime':
    case 'regrettedAttrition':
      return value === 0 ? 'none' : String(value);
    case 'onScheduleShare':
    case 'healthHeld':
      return share('all');
    case 'calibrationQuality':
      if (value >= 0.95) return 'fair';
      return value >= 0.7 ? 'mostly fair' : 'lenient';
    // Said against the target, so a little growth well short of it doesn't read as enough.
    case 'managerGrowth':
      if (value >= SENIOR_TUNING.review.managerGrowth.target - SENIOR_TUNING.review.managerGrowth.tolerance) return 'they grew';
      return value > 0 ? 'they grew a little' : 'no growth';
    case 'motivation':
    case 'stress':
    case 'reputation':
      return bandWord(id, Math.max(0, Math.min(4, Math.floor(value / 20))));
    default:
      return undefined;
  }
}

/** The senior manager's part of the career summary: months at the level, and the managers who joined and were let go. */
// @spec UI-SENIOR-010
function career(view: unknown): Child {
  const c = (view as SeniorView).career;
  const names = (xs: string[]) => (xs.length ? xs.join(', ') : 'nobody');
  return [
    h('li', {}, 'Months as a senior manager: ', h('span', { 'data-field': 'months' }, c.months)),
    h('li', {}, 'Managers who joined: ', h('span', { 'data-field': 'managers-joined' }, names(c.joined))),
    h('li', {}, 'Managers you let go: ', h('span', { 'data-field': 'managers-let-go' }, names(c.letGo))),
  ];
}

export const seniorManagerRenderer: LevelRenderer = {
  turn: 'month',
  help: SENIOR_HELP_TOPICS,
  firstTurn: { where: 'Before the month', heading: 'How you run your managers', intro: 'Your teams now run through their managers. Decide how closely you work with each, and how you staff and listen, before the month begins.' },
  stayed: {
    outcome: 'This was your last review as a senior manager. Three years in, the promotion never came.',
    ending: 'You stayed a senior manager. Three years went by without the promotion.',
  },
  panels,
  habits: (ctx) => habitControls(ctx, true),
  moment,
  chips,
  recap,
  status: (view) => {
    const v = view as SeniorView;
    return { energy: v.player.energy, reputation: v.player.reputation, goals: v.goals, edge: { at: v.player.edge.at, weeks: v.player.edge.months, limit: v.player.edge.limit } };
  },
  measureName: (view, id) => MEASURE_NAMES[id] ?? (view as SeniorView).goals.find((g) => `goal:${g.id}` === id)?.text,
  measureValue,
  measureLever: (id) => MEASURE_LEVERS[id],
  promiseKeeps: (kindId) => PROMISE_KEEPS[kindId],
  promiseFix: (kindId, name) => PROMISE_FIX[kindId]?.(name),
  career,
};
