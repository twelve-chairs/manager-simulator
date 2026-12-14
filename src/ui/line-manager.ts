import { percentDone } from '../sim';
import { LINE_TUNING, RATING_WORDS, SOURCE_WORDS, WANT_LEVERS, WORK_LABELS, band, movedLastWeek, quitLastWeek, shippedLastWeek, watchLastWeek, type Habits, type HabitId, type LineState, type Recap, type StressSource, type View } from '../levels/line-manager';
import type { Run } from '../loop';
import { bandWord } from './bands';
import { h, type Child } from './dom';
import { HELP_TOPICS, PANEL_HELP } from './help';
import { forecastAfter, peopleStrip, personChip, restlessSign, timelinesFor, panelHead } from './org';
import { moveBar } from './recap-art';
import { face } from './faces';
import { lateness, moveLine, quitLine, shareWord } from './text';
import type { Chip, LevelRenderer, MomentDetails, PersonShift, ProjectShift, ScreenContext } from './app';
import { nudgeChips } from './chips';

/** Each habit's name, what it does, and its settings' labels; engineer-naming habits list the team after the first. */
const HABITS: Record<HabitId, { label: string; what: string; options: Record<string, string> }> = {
  nightPages: {
    label: 'Night pages',
    what: 'Who answers when a service goes down overnight. Whoever is on call handles the pages they can on their own; a backup takes on with them the pages beyond them that the backup can handle, at a cost to the backup’s sleep; a page beyond them comes to you. A backup means nobody is alone, and doesn’t lower the team’s stress; taking them yourself does, and costs your energy.',
    // Named by who is alone on call: "a rotation" reads as shared, and being alone is what the team comes to resent.
    // @spec UI-LINE-012
    options: {
      rotation: 'Each engineer in turn, a week on their own',
      backup: 'Each engineer in turn, with the strongest of the others as backup',
      seniors: 'The most skilled engineer, on their own every week',
      me: 'You, every night',
    },
  },
  oneOnOnes: {
    label: '1:1s',
    what: 'How often you sit down with each engineer. They build trust and tell you what people want.',
    options: { fortnightly: 'Every other week', weekly: 'Every week', whenNeeded: 'Only when needed' },
  },
  // @spec UI-LINE-022
  approvals: {
    label: 'Routine approvals',
    what: 'Who signs off releases, access and expenses. Those beyond them come to you. Each one costs you a little energy; an engineer feels each one more, though it gives them room to work their own way. In turn, the load moves on every week, so nobody carries it for long.',
    options: { me: 'You', rotation: 'Each engineer in turn, a week each' },
  },
  ceremonies: {
    label: 'Ceremonies',
    what: 'Stand-ups, planning and retros: in full they give a steady week to those who want one; light gives you time back, and raises every project’s risk each week, which brings setbacks that stress the team.',
    options: { full: 'Full', light: 'Light' },
  },
  growth: { label: 'Growth focus', what: 'One engineer you coach each week.', options: { nobody: 'Nobody' } },
  stretchWork: {
    label: 'Work someone waited for',
    what: 'A customer request, or a design review with no debt to pay down, that would give an engineer what they’ve gone weeks without. Given by the habit, it goes to whoever has waited longest, as a stretch when it’s beyond them.',
    options: { decide: 'Ask me each time', waiting: 'Give it to whoever has waited longest' },
  },
  breather: { label: 'Breather', what: 'One engineer off routine work and night pages, recovering each week until they’re rested, when it frees itself or moves on. The others cover for them, and projects move a little slower.', options: { nobody: 'Nobody', mostStressed: 'Whoever is most stressed' } },
};
const HABIT_IDS = Object.keys(HABITS) as HabitId[];
const NAMES_ENGINEERS = new Set<HabitId>(['approvals', 'growth', 'breather']);

const viewOf = (ctx: ScreenContext) => ctx.view as View;

/** A project's schedule status in words. */
const SCHEDULE_WORDS: Record<View['projects'][number]['schedule'], string> = { onSchedule: 'on schedule', behind: 'behind', overdue: 'overdue' };

/** A control per habit, sending a habit change at once. */
// @spec UI-LINE-006
function habitControls(ctx: ScreenContext, withHelp: boolean): Child {
  const v = viewOf(ctx);
  return HABIT_IDS.map((id) => {
    const habit = HABITS[id];
    const options = Object.entries(habit.options);
    if (NAMES_ENGINEERS.has(id)) options.push(...v.people.map((p): [string, string] => [p.id, p.name]));
    const control = `habit:${id}`;
    return h(
      'div',
      { class: 'habit' },
      h('label', {}, h('span', { class: 'habit-name' }, habit.label), ' ',
        h(
          'select',
          {
            'data-habit': id,
            value: v.habits[id as keyof Habits],
            onChange: (e: Event) => ctx.send({ kind: 'plan', command: { kind: 'habit', habit: id, value: (e.target as HTMLSelectElement).value } }, control, { keepFocus: true }),
          },
          options.map(([value, label]) => h('option', { value }, label)),
        ),
        ctx.errorFor(control)),
      withHelp ? h('p', { class: 'help' }, habit.what) : null,
    );
  });
}

/** The projects and open roles, which lead the screen, and the team as a strip of chips under it. */
// @spec UI-LINE-001, UI-LINE-002, UI-LINE-005, UI-LINE-006, UI-HELP-002
function panels(ctx: ScreenContext): Child {
  const v = viewOf(ctx);
  // The projects on one shared axis of weeks, each forecast at its pace so far (UI-LINE-020), its burndown under it.
  const timelined = timelinesFor(ctx, v.projects);
  return [
    peopleStrip('team', 'Your team', PANEL_HELP.team, v.people.map((p) => personChip(ctx, p,
        h(
          'article',
          { 'data-person': p.id, class: 'person' },
          face(p, { mouth: p.motivation, stress: p.stress, restless: p.restless }),
          h('div', { class: 'who' },
            h('strong', { 'data-field': 'name' }, p.name),
            h('span', { class: 'role' }, h('span', { 'data-field': 'role' }, p.role), ' · ', h('span', { 'data-field': 'personality' }, p.personality ?? ''))),
          h('p', { class: 'mood' },
            'Seems ', h('strong', { 'data-field': 'motivation' }, bandWord('motivation', p.motivation)),
            ' and ', h('strong', { 'data-field': 'stress' }, bandWord('stress', p.stress)), '.'),
          restlessSign(p.restless),
          h('p', { class: 'facts' },
            'Skill ', h('span', { 'data-field': 'skill' }, bandWord('skill', p.skill)),
            ' · wants ', h('span', { 'data-field': 'want' }, p.want), p.wantWeeks ? h('span', { 'data-field': 'want-weeks' }, `, ${p.wantWeeks} weeks without it`) : null,
            ' · ', h('span', { 'data-field': 'performance' }, p.performance),
            ' · ', h('span', { 'data-field': 'tenure' }, `${p.tenureWeeks} ${p.tenureWeeks === 1 ? 'week' : 'weeks'} here`)),
          p.wantWeeks && p.want !== 'unknown' ? h('p', { 'data-field': 'want-lever', class: 'facts' }, WANT_LEVERS[p.want]) : null,
          p.memory.length ? h('ul', { 'data-part': 'memory', class: 'memory' }, p.memory.map((note) => h('li', {}, note))) : null,
        )))),
    h(
      'section',
      { 'data-panel': 'projects', 'data-place': 'lead', class: 'projects' },
      panelHead('Projects', PANEL_HELP.projects),
      v.projects.map((p) => {
        const { fold, forecast } = timelined(p);
        return h(
          'article',
          { 'data-project': p.id, class: 'project' },
          h('strong', { 'data-field': 'name' }, p.name),
          // @spec UI-LINE-020: the project on the shared timeline, its forecast in words beside its schedule
          fold,
          h('p', {},
            h('span', { 'data-field': 'progress' }, `${percentDone(p)}% done`), ', due week ', h('span', { 'data-field': 'deadline' }, p.deadlineWeek + 1),
            ' · ', h('span', { 'data-field': 'schedule' }, SCHEDULE_WORDS[p.schedule]),
            ...forecastAfter(forecast)),
          h('p', {}, 'Setback risk ', h('span', { 'data-field': 'risk' }, bandWord('risk', p.risk)), ' · tech debt ', h('span', { 'data-field': 'tech-debt' }, bandWord('risk', p.techDebt))),
        );
      }),
    ),
    v.vacancies.length
      ? h(
          'section',
          { 'data-panel': 'vacancies', 'data-place': 'lead' },
          h('h3', {}, 'Open roles'),
          h('ul', {}, v.vacancies.map((x) => h('li', { 'data-vacancy': x.id }, 'One open role: ', h('span', { 'data-field': 'interviews' }, `${x.interviews} ${x.interviews === 1 ? 'interview' : 'interviews'} so far`)))),
        )
      : null,
    h(
      'details',
      { 'data-panel': 'habits', class: 'habits', open: ctx.drafts.get('habits')?.open === 'true', onToggle: (e: Event) => ctx.drafts.set('habits', { open: String((e.target as HTMLDetailsElement).open) }) },
      h('summary', {}, 'Your habits'),
      h('p', { 'data-part': 'help', class: 'help' }, PANEL_HELP.habits),
      habitControls(ctx, false),
    ),
  ];
}

/** A line manager moment for the scene: its words beside the choices that name an engineer. */
// @spec UI-LINE-007
function moment(ctx: ScreenContext, momentId: string): MomentDetails | undefined {
  const v = viewOf(ctx);
  const m = v.moments.find((x) => x.id === momentId);
  if (!m) return undefined;
  const people = new Map(v.people.map((p) => [p.id, p]));
  return {
    title: m.title,
    text: m.text,
    detail: m.difficulty === undefined ? null : h('p', { class: 'difficulty' }, 'Difficulty: ', h('strong', { 'data-field': 'difficulty' }, bandWord('skill', m.difficulty))),
    choices: m.choices.map((c) => {
      const id = engineerOf(c.id);
      const p = id ? people.get(id) : undefined;
      return { id: c.id, label: c.label, note: p ? `${bandWord('skill', p.skill)}, ${bandWord('stress', p.stress)}` : undefined };
    }),
  };
}

/** A chip per band that moved between two views, per person who left or joined, and per new memory note on someone with no band chip. */
// @spec UI-WEEK-008, UI-WEEK-010
function chips(before: unknown, after: unknown, moved: PersonShift = () => 0, shift: ProjectShift = () => 0): Chip[] {
  const a = before as View;
  const b = after as View;
  const out: Chip[] = [];
  const move = (key: string, who: string, was: number, now: number, upIsGood: boolean, up: string, down: string) => {
    if (was !== now) out.push({ key, text: `${who}: ${now > was ? up : down}`, tone: now > was === upIsGood ? 'good' : 'bad' });
  };
  const afterPeople = new Map(b.people.map((p) => [p.id, p]));
  for (const p of a.people) {
    const q = afterPeople.get(p.id);
    if (!q) {
      out.push({ key: `person:${p.id}:left`, text: `${p.name}: left the team`, tone: 'bad' });
      continue;
    }
    move(`person:${p.id}:motivation`, p.name, p.motivation, q.motivation, true, 'more motivated', 'less motivated');
    move(`person:${p.id}:stress`, p.name, p.stress, q.stress, false, 'more stressed', 'less stressed');
    // A change too small to move a band is still a change, as the player's own energy spent is.
    nudgeChips('person', p, { stress: p.stress !== q.stress, motivation: p.motivation !== q.motivation }, moved, out);
    const banded = p.motivation !== q.motivation || p.stress !== q.stress;
    if (!banded && q.notes > p.notes && q.lastNote) out.push({ key: `person:${p.id}:note`, text: `${p.name}: ${q.lastNote}`, tone: 'neutral' });
  }
  const was = new Set(a.people.map((p) => p.id));
  for (const q of b.people) if (!was.has(q.id)) out.push({ key: `person:${q.id}:joined`, text: `${q.name}: joined the team`, tone: 'good' });
  move('player:energy', 'You', a.player.energy, b.player.energy, true, 'more energy', 'less energy');
  move('player:reputation', 'Your reputation', a.player.reputation, b.player.reputation, true, 'up', 'down');
  const afterProjects = new Map(b.projects.map((p) => [p.id, p]));
  for (const p of a.projects) {
    const q = afterProjects.get(p.id);
    if (!q) continue;
    move(`project:${p.id}:risk`, p.name, p.risk, q.risk, false, 'riskier', 'less risky');
    move(`project:${p.id}:techDebt`, p.name, p.techDebt, q.techDebt, false, 'more tech debt', 'less tech debt');
    // @spec UI-WEEK-045
    // A change too small to move a band, or to progress, which no band shows, still changed the project.
    const nudge = (field: 'risk' | 'techDebt', up: string, down: string) => {
      const way = shift(p.id, field);
      if (way !== 0 && p[field] === q[field]) out.push({ key: `project:${p.id}:${field}-moved`, text: `${p.name}: a little ${way > 0 ? up : down}`, tone: way > 0 ? 'bad' : 'good' });
    };
    nudge('risk', 'riskier', 'less risky');
    nudge('techDebt', 'more tech debt', 'less tech debt');
    const ground = shift(p.id, 'progress');
    if (ground !== 0) out.push({ key: `project:${p.id}:progress`, text: `${p.name}: ${ground > 0 ? 'gained' : 'lost'} a little ground`, tone: ground > 0 ? 'good' : 'bad' });
  }
  return out;
}

const LEFT_WORDS: Record<string, string> = { quit: 'quit', fired: 'let go', transferred: 'moved' };

/** The line manager's part of the career summary: projects shipped on time, who joined, who left and why. */
// @spec UI-LINE-010
function career(view: unknown): Child {
  const c = (view as View).career;
  const names = (xs: string[]) => (xs.length ? xs.join(', ') : 'nobody');
  return [
    h('li', {}, 'Projects shipped on time: ', h('span', { 'data-field': 'shipped' }, c.shippedOnTime)),
    h('li', {}, 'Joined: ', h('span', { 'data-field': 'joined' }, names(c.joined.map((p) => p.name)))),
    h('li', {}, 'Left: ', h('span', { 'data-field': 'left' }, names(c.left.map((p) => `${p.name} (${LEFT_WORDS[p.reason] ?? p.reason})`)))),
  ];
}

/** The line manager's review measures by name. */
// @spec UI-LINE-009
const MEASURE_NAMES: Record<string, string> = {
  completedOnTime: 'Projects shipped on time',
  onScheduleShare: 'Projects on schedule',
  regrettedQuits: 'People who quit',
  motivation: 'Team motivation',
  stress: 'Team stress',
  oneOnOneShare: '1:1s held',
  reputation: 'Your reputation',
};

/** What moves each of the level's review measures, said beside one that held the rating back. */
// @spec UI-REVIEW-003
const MEASURE_LEVERS: Record<string, string> = {
  completedOnTime: "projects move with the engineers working on them, and slip when risk and tech debt bring setbacks; the projects panel shows each deadline",
  onScheduleShare: "projects move with the engineers working on them, and slip when risk and tech debt bring setbacks; the projects panel shows each deadline",
  regrettedQuits: "people turn restless after long spells of low motivation or high stress, and giving a restless engineer what they want keeps them; the watch line warns first",
  motivation: "serving what each engineer wants lifts it, and you learn their wants at 1:1s",
  stress: "work you give them and routine work they take on, setbacks on projects, night pages and approvals an engineer signs raise it; a breather brings one engineer down at a time, and taking work, pages or approvals yourself spares the team at the cost of your energy",
  oneOnOneShare: "the 1:1s habit sets how many are held",
  reputation: "projects on track raise it each week, and projects in trouble lower it",
};

/** What the player can do about each source of the team's stress. */
const SOURCE_LEVERS: Record<StressSource, string> = {
  answered: 'For what you answered: the recap’s What your choices did says which choices moved it.',
  work: 'For work you gave them: take some yourself while your energy allows, offer a smaller change, push back, or give it to whoever is calmest.',
  routine: 'For reviews and requests the team took on: they come with every active project, so decline new work while anyone is strained, and a breather takes one engineer off them.',
  nightPages: 'For night pages: taking them yourself takes most of them off the team, at the cost of your energy, and a breather takes one engineer off them; a backup doesn’t lower them. Fewer come when projects’ risk and tech debt are low.',
  setbacks: 'For setbacks: they come with a project’s risk and tech debt. Light ceremonies raise the risk every week and full ones don’t, re-planning at a check-in lowers it, and fixing the debt first in a design review lowers the rest.',
  trouble: 'For projects in trouble: they wear on the team every week until they are back on schedule, so cut scope or move the deadline at a check-in.',
  approvals: 'For signing approvals: sign them yourself, give them to someone calm, or pass them round each engineer in turn.',
  newWork: 'For new work: decline it while anyone is strained.',
  rollBack: 'For rollbacks: they fall on whoever was on call.',
  coaching: 'For coaching: rest the growth focus for a while.',
  interviewing: 'For interviewing: sit in on interviews yourself.',
};

/** What moves team stress: what raised it this quarter and what the player can do about each, or the usual sources. */
// @spec UI-REVIEW-006
function stressLever(view: unknown): string {
  const sources = (view as View | null)?.stressSources ?? [];
  if (!sources.length) return MEASURE_LEVERS.stress!;
  const { target, tolerance } = LINE_TUNING.review.stress;
  return `this quarter most of it came from ${sources.map((s) => SOURCE_WORDS[s]).join(' and ')}. ${sources.map((s) => SOURCE_LEVERS[s]).join(' ')} It counts as it stands at the review, and ${target + tolerance} or less is on target`;
}

/** The engineer a hand-off or interview choice names, if it names one. */
function engineerOf(choiceId: string): string | undefined {
  for (const prefix of ['give:', 'ask:']) if (choiceId.startsWith(prefix)) return choiceId.slice(prefix.length);
  return undefined;
}

/** The recap's people: each one's changes and notes, then the memory a choice brought back; empty when there are neither. */
function recapPeople(r: Recap): HTMLElement {
  if (!r.people.length && !r.recalled) return h('div', { 'data-part': 'recap-people' });
  const line = (p: Recap['people'][number]) => {
    const head = p.changes.length ? `${p.name}: ${p.changes.join(' and ')}.` : `${p.name}.`;
    return h('li', { 'data-person': p.personId }, h('strong', {}, head), p.notes.length ? ` ${p.notes.join('. ')}.` : '');
  };
  return h(
    'div',
    { 'data-part': 'recap-people' },
    h('h3', {}, 'Your people'),
    r.people.length ? h('ul', {}, r.people.map(line)) : null,
    r.recalled ? h('p', { 'data-recalled': r.recalled.personId, class: 'recalled' }, r.recalled.text) : null,
  );
}

/** A line manager review measure's value in words: counts, shares, bands, and a goal met or missed. */
// @spec UI-LINE-009
function measureValue(_view: unknown, id: string, value: number): string | undefined {
  // A share short of all, or above none, never rounds to 100% or 0%.
  const share = (all: string) => shareWord(value, all);
  if (id.startsWith('goal:')) return value >= 1 ? 'met' : 'missed';
  switch (id) {
    case 'completedOnTime':
    case 'regrettedQuits':
      return value === 0 ? 'none' : String(value);
    case 'onScheduleShare':
      return share('all');
    case 'oneOnOneShare':
      return share('everyone');
    case 'motivation':
    case 'stress':
    case 'reputation':
      return bandWord(id, band(value));
    default:
      return undefined;
  }
}

/** The line manager's part of the recap: what changed (people, evaluations, what slipped...) and the routine (habits, goals). */
// @spec UI-LINE-008, UI-LINE-011, UI-LINE-013, UI-QUIT-001
function recap(run: Run, recapValue: unknown): { changes: Child; routine: Child } {
  const r = recapValue as Recap;
  const shipped = shippedLastWeek(run.level as LineState, run.sim);
  const quits = quitLastWeek(run.level as LineState, run.sim);
  // A project that went backwards or had a setback is news; the rest moved by the team's work, most weeks alone.
  const moves = movedLastWeek(run.level as LineState, run.sim);
  const lostGround = moves.filter((m) => m.end < m.start || m.causes.some((c) => c.cause === 'setback'));
  const moved = moves.filter((m) => !lostGround.includes(m));
  // The one look ahead, last, so it is what the player reads before the next week.
  const watch = watchLastWeek(run.level as LineState, run.sim);
  const subject = ({ kind, id }: { kind: string; id: string }) => {
    if (kind === 'person') return run.sim.people[id]?.name ?? id;
    return kind === 'project' ? (run.sim.projects[id]?.name ?? id) : (run.sim.teams[id]?.name ?? id);
  };
  const part = (name: string, title: string, items: Child[]) => (items.length ? h('div', { 'data-part': name }, h('h3', {}, title), h('ul', {}, items)) : h('div', { 'data-part': name }));
  const halfway = (run.level as LineState).halfway ?? [];
  const quiet = !(halfway.length || (run.level as LineState).goalsAhead || r.recalled || r.people.length || r.evaluations.length || r.habitChanges.length || r.expired.length || r.held.length || r.assigned.length || shipped.length || quits.length || lostGround.length);
  return {
    changes: [
      quiet ? h('p', { 'data-part': 'recap-quiet', class: 'quiet' }, 'A quiet week.') : null,
      // @spec UI-LINE-015
      part('recap-halfway', 'Halfway to your review', halfway.map((id) => h('li', {}, `Your manager says that as it stands the team’s ${id} would hold your review back: ${MEASURE_LEVERS[id]}.`))),
      part('recap-shipped', 'Shipped', shipped.map((p) => h('li', {}, `${p.name} shipped ${lateness(p.weeksLate)}.`))),
      part('recap-left', 'Who left', quits.map((q) => h('li', { 'data-person': q.personId }, quitLine(q)))),
      recapPeople(r),
      part('recap-evaluations', 'Evaluations', r.evaluations.map((e) => h('li', { 'data-person': e.personId }, `You rated ${e.name} ${RATING_WORDS[e.rating]} on what they delivered.`))),
      part('recap-habit-changes', 'Habits that changed', r.habitChanges.map((line) => h('li', {}, line))),
      part('recap-lost-ground', 'Projects that lost ground', lostGround.map((m) => h('li', { 'data-project': m.projectId }, moveLine(m), moveBar(m.start, m.end, m.scope)))),
      part('recap-slipped', 'What slipped', r.expired.map((e) => h('li', {}, `A ${WORK_LABELS[e.kind]} for ${subject(e.subject)}`))),
      part('recap-held', 'Waiting for you', r.held.map((p) => h('li', { 'data-person': p.personId }, `${p.name}'s final evaluation waits for you on Monday.`))),
      part('recap-assigned', 'New work', r.assigned.map((p) => h('li', {}, `Your manager assigned ${p.name} to the team.`))),
      // @spec UI-LINE-008
      part('recap-breather', 'Breather', r.breather ? [h('li', {}, r.breather)] : []),
      watch
        ? h('div', { 'data-part': 'recap-watch', class: 'watch', 'data-subject': watch.subject }, h('h3', { 'data-part': 'recap-watch-label' }, 'Watch'), h('p', { 'data-part': 'recap-watch-text' }, watch.text))
        : null,
    ],
    routine: [
      part('recap-habits', 'Your habits', r.habits.map((line) => h('li', {}, line))),
      part('recap-projects', 'Projects', moved.map((m) => h('li', { 'data-project': m.projectId }, moveLine(m), moveBar(m.start, m.end, m.scope)))),
      part('recap-goals', 'Goals', ((run.level as LineState).goalsTold ?? []).map((g) => h('li', {}, `${g.text}: ${g.progress}.`))),
    ],
  };
}

/**
 * The week just ended's most telling change, with its cause: the first engineer who got more stressed for a reason the
 * recap names, else the first who got less motivated; none otherwise.
 */
// @spec UI-LINE-014
export function lineLastTurn(recap: unknown): string | null {
  const people = (recap as Partial<Recap> | null)?.people ?? [];
  for (const p of people) {
    const c = p.changes.find((x) => x.startsWith('more stressed (') && x.endsWith(')'));
    if (c) return `${p.name} got more stressed, from ${c.slice('more stressed ('.length, -1)}.`;
  }
  const flat = people.find((p) => p.changes.includes('less motivated'));
  return flat ? `${flat.name} got less motivated.` : null;
}

export const lineManagerRenderer: LevelRenderer = {
  turn: 'week',
  lastTurn: lineLastTurn,
  help: HELP_TOPICS,
  firstTurn: { where: 'Before Monday', heading: 'How you run your team', intro: 'Your habits handle the routine, so the week can be about the moments that matter. You can change them any time.' },
  stayed: {
    outcome: 'This was your last review as a line manager. Two years in, the promotion never came.',
    ending: 'You stayed a line manager. Two years went by without the promotion.',
  },
  panels,
  habits: (ctx) => habitControls(ctx, true),
  moment,
  chips,
  recap,
  status: (view) => {
    const v = view as View;
    return { energy: v.player.energy, reputation: v.player.reputation, goals: v.goals, edge: v.player.edge };
  },
  measureName: (view, id) => MEASURE_NAMES[id] ?? (view as View).goals.find((g) => `goal:${g.id}` === id)?.text,
  measureValue,
  measureLever: (id, view) => (id === 'stress' ? stressLever(view) : MEASURE_LEVERS[id]),
  career,
};
