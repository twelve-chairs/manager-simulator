import { percentDone } from '../sim';
import { headsLostLastQuarter, lossTrendLastQuarter, priorityBehind, priorityLastQuarter, quitLastQuarter, vpPromisesSettled, type VpRecap, type VpState, type VpView } from '../levels/vp';
import type { Run } from '../loop';
import { bandWord } from './bands';
import { h, type Child } from './dom';
import { SCHEDULE_WORDS, careerLines, dueWords, forecastAfter, habitControls as habitControlsOf, habitsPanel, promisesOnHabit, headcountChips, leaderCard, leaderChips, leaderLine, outsiderChip, peopleStrip, personChip, playerChips, plural, recapPart, sharedMeasureValue, stayChoices, timelinesFor, trustChips, trustLines, turnWords, unitCard, orgLastTurn, type Timelined, panelHead } from './org';
import { championCard, fitLines, headcount } from './director';
import { headsChangeLine, headsLostLine, heldBy, lossesAheadLine, lossTrendLine, quitLine, shareWord, slipLine, watchAhead, withYear, leaderName } from './text';
import type { Chip, LevelRenderer, MomentDetails, PersonShift, ScreenContext } from './app';

/** The VP's How to play topics. */
// @spec UI-VP-011
export const VP_HELP_TOPICS = [
  { id: 'how-to-play', title: 'How to play', text: 'Each quarter is a run of moments. Your directors run the divisions; you share a budget with the leadership team, carry the company’s priorities and speak to the whole function. Pick what you do, or let it wait. A recap ends the quarter.' },
  { id: 'first-team', title: 'Your first team', text: 'You sit on a leadership team with your CEO and two peer VPs. Putting them first earns their trust; putting your function first earns your directors’.' },
  { id: 'survey', title: 'The survey', text: 'You see your divisions’ mood as the last engagement survey measured it, twice a year.' },
  { id: 'planning', title: 'Planning and priorities', text: 'Each year the leadership team divides one budget; each half your CEO names what the company needs from your function. What you ask for, and whether you carry it, is remembered.' },
  { id: 'peers', title: 'What peers owe', text: 'A peer may ask to borrow people. Lend them for something and it is owed to you until you need it; some peers repay whatever happens, others only while they trust you. Their cards say what they owe and how they have kept their word.' },
  { id: 'energy', title: 'Energy', text: 'Your energy falls with what you take on yourself. Two quarters in a row at the edge and you burn out.' },
  { id: 'reviews', title: 'Reviews', text: 'Every two quarters your CEO reviews you: the company’s priorities, delivery, retention, your divisions’ health and the leadership team’s confidence in you. From your third review on, two of your reviews in a row rated exceeds or better get you promoted. After three years without one, the run ends.' },
  { id: 'usual', title: 'Usual answers', text: 'Give a leadership dispute or the all-hands the same answer twice running, and it offers to make that answer your usual one. A usual answer is given for you at the quarter’s end and listed in the recap, until it costs you something you can see; then the card comes back to you. Your habits lists your usual answers, and you can drop any of them there.' },
] as const;

const PANEL_HELP = {
  divisions: 'Each division’s mood is from the last survey.',
  leadership: 'How much your CEO and peers trust you shapes the budget and how disputes settle.',
  plan: 'The year’s heads arrive over its four quarters, to the directors you backed, and any left over to the division under most strain.',
  habits: 'Changes apply from this quarter’s end, and to moments from next quarter.',
};

const HABITS = {
  firstTeam: { label: 'Your first team', options: { function: 'Your function', leadership: 'The leadership team' }, what: 'Putting the leadership team first earns your CEO’s and peers’ trust; putting your function first earns your directors’, and a little more of the budget.' },
  directors: { label: 'How you lead your directors', options: { stepBack: 'Set direction and step back', review: 'Review their plans closely' }, what: 'Stepping back lets capable directors grow; reviewing closely speeds the company priority and steadies a struggling division, at a cost in your energy and their trust.' },
} as const;

const viewOf = (ctx: ScreenContext) => ctx.view as VpView;
/** A stake in words, not numbers. */
const stakeWords = (stake: number) => `stake: ${stake >= 11 ? 'a big win or a hard knock' : 'a win or a knock'}`;

// @spec UI-VP-005
/** The wants each habit serves, so the promises resting on it are shown beneath it. */
const HABIT_WANTS: Record<string, readonly string[]> = { directors: ['growth', 'autonomy'], firstTeam: ['recognition'] };
// @spec UI-PROMISE-008
const habitControls = (ctx: ScreenContext, withHelp: boolean): Child =>
  habitControlsOf(ctx, HABITS, viewOf(ctx).habits as unknown as Record<string, string>, withHelp, (id) => promisesOnHabit(ctx, PROMISE_KEEPS, id, HABIT_WANTS[id] ?? []));

/** The year's heads and the company priority. */
// @spec UI-VP-004
function plan(v: VpView, due: (deadlineWeek: number) => string, timelined: Timelined | null): Child {
  const p = v.plan;
  const division = new Map(v.divisions.map((d) => [d.id, d.name]));
  const heads = p.given === null ? 'The year is not planned yet.' : `${p.arrived} of ${p.given} new heads have arrived${p.arrived < p.given ? `; the other ${p.given - p.arrived} arrive by the year’s end` : ''}.`;
  const pr = p.priority;
  const { fold, forecast } = pr && timelined ? timelined({ id: pr.projectId }) : { fold: null, forecast: null };
  return h(
    'section',
    { 'data-panel': 'plan', 'data-place': 'lead', class: 'projects' },
    panelHead('The year’s plan', PANEL_HELP.plan),
    h('p', { 'data-field': 'heads' }, heads),
    pr
      ? h('article', { 'data-priority': pr.projectId, class: 'project' },
          h('p', { 'data-field': 'priority' }, h('strong', {}, pr.name), ` · ${division.get(pr.divisionId) ?? 'a division'}${pr.lead ? `, led by ${pr.lead}` : ''} · ${percentDone(pr)}% done, ${due(pr.deadlineWeek)} · ${SCHEDULE_WORDS[pr.schedule]}`, ...forecastAfter(forecast)),
          fold,
          h('p', {}, h('small', { 'data-field': 'stake' }, stakeWords(pr.stake))))
      : h('p', { 'data-field': 'priority', class: 'quiet' }, 'No company priority is set.'),
  );
}

/** The year's plan and the divisions, which lead the screen; the directors and the leadership team as strips; the habits. */
// @spec UI-VP-002, UI-VP-003, UI-VP-004, UI-VP-005
function panels(ctx: ScreenContext): Child {
  const v = viewOf(ctx);
  const due = (deadlineWeek: number) => dueWords(ctx.run.levelStartWeek, 'quarter', deadlineWeek);
  const leads = new Map(v.directors.map((m) => [m.id, m]));
  // @spec UI-VP-020: the divisions' projects on one timeline, the company priority on its own, forecast in quarters
  const quarters = turnWords('quarter', ctx.run.levelStartWeek);
  const pr = v.plan.priority;
  const priorityLine = pr ? timelinesFor(ctx, [{ ...pr, id: pr.projectId }], quarters) : null;
  const divisionLines = timelinesFor(ctx, v.divisions.flatMap((d) => d.projects), quarters);
  const division = (d: VpView['divisions'][number]) => unitCard({ ...d, leaderId: d.directorId }, 'division', 'No director yet', `at the survey in quarter ${d.quarter}`, due, d.directorId ? leads.get(d.directorId)?.name : undefined, divisionLines);
  const led = v.divisions.flatMap((d) => (d.directorId && leads.has(d.directorId) ? [leads.get(d.directorId)!] : []));
  return [
    plan(v, due, priorityLine),
    // @spec UI-VP-019
    h('section', { 'data-panel': 'divisions', 'data-place': 'lead', class: 'projects' },
      panelHead('Your divisions', PANEL_HELP.divisions),
      v.divisions.map(division)),
    peopleStrip('directors', 'Your directors', null, led.map((m) => personChip(ctx, m, leaderCard(m, 'data-director', 'director')))),
    // @spec UI-VP-018
    peopleStrip('leadership', 'The leadership team', PANEL_HELP.leadership, v.leadership.map((u) => outsiderChip(ctx, u, { executive: 'your CEO', peer: 'a peer VP' }, u.account, VP_WIN_BACK))),
    habitsPanel(ctx, PANEL_HELP.habits, habitControls(ctx, false), PROMISE_KEEPS),
  ];
}

/** What the directors say beside a card: their asks, who wants the priority, or what each would give up. */
// @spec UI-VP-014, UI-VP-015, UI-VP-016
function momentDetail(v: VpView, m: VpView['moments'][number]): Child {
  if (m.asks?.length) return headcount(m);
  if (m.fit) {
    const fit = m.fit;
    const leads = (m.leads ?? []).filter((l) => fit[l.groupId]);
    const lines = fitLines(leads, fit);
    // @spec UI-VP-024: what each possible lead's line states, as data for tooling that no one is shown
    const data = (l: (typeof leads)[number]) => {
      const wants = m.champion?.id === l.id;
      return JSON.stringify({
        groupId: l.groupId,
        id: l.id,
        fit: fit[l.groupId],
        wants,
        ...(wants && m.champion?.claims && { claims: m.champion.claims }),
        // the choice to give it to them says so
        ledLast: m.choices.find((c) => c.id === `one:${l.groupId}`)?.label.includes('second running') ?? false,
      });
    };
    return h('div', { 'data-detail': 'priority' }, championCard(m.champion, 'company priority'), h('ul', { 'data-field': 'fit', class: 'facts' }, leads.map((l, i) => h('li', { 'data-lead': l.groupId, 'data-facts': data(l) }, lines[i]))));
  }
  // @spec UI-VP-018
  const asked = m.kind === 'peerAsk' ? v.divisions.find((d) => d.id === m.divisionId) : undefined;
  if (asked) {
    const lead = v.directors.find((d) => d.id === asked.directorId);
    const behind = asked.projects.filter((p) => p.schedule !== 'onSchedule').length;
    const peer = v.leadership.find((u) => u.id === m.personId);
    return h('ul', { 'data-detail': 'peer-ask', class: 'facts' },
      h('li', {}, `${asked.name}${lead ? `, under ${lead.name}` : ''}: ${bandWord('motivation', asked.motivation)} and ${bandWord('stress', asked.stress)} at the survey; ${asked.projects.length ? `${plural(asked.projects.length, 'project', 'projects')}, ${behind || 'none'} behind` : 'no projects'}.`),
      ...(peer?.account ?? []).map((line) => h('li', {}, `${peer!.name}: ${line.charAt(0).toLowerCase()}${line.slice(1)}.`)));
  }
  if (m.voices?.length) return h('ul', { 'data-detail': 'cuts', class: 'asks' }, m.voices.map((v) =>
    h('li', { 'data-voice': v.divisionId }, h('strong', {}, `${v.lead}, ${v.division}`), ' ', h('span', { 'data-field': 'voice' }, v.voice),
      h('p', { class: 'facts' }, `${v.division}: ${v.headcount} people, ${bandWord('motivation', v.motivation)} and ${bandWord('stress', v.stress)} at the survey.`))));
  return null;
}

/** A VP moment for the scene, with a director's skill beside choices that depend on them. */
// @spec UI-VP-006
function moment(ctx: ScreenContext, momentId: string): MomentDetails | undefined {
  const v = viewOf(ctx);
  const m = v.moments.find((x) => x.id === momentId);
  if (!m) return undefined;
  const skillOf = (id?: string) => {
    const d = id ? v.directors.find((x) => x.id === id) : undefined;
    return d ? `leads: ${bandWord('skill', d.skill)}` : undefined;
  };
  const leaderOfDivision = (id: string) => v.divisions.find((d) => d.id === id)?.directorId ?? undefined;
  // @spec UI-PROMISE-005
  if (m.kind === 'stay') return { title: m.title, text: m.text, choices: stayChoices(ctx, m.personId, m.choices, (k) => PROMISE_KEEPS[k]) };
  const detail = momentDetail(v, m);
  const placing = m.kind === 'planning' && m.heads !== undefined;
  return {
    title: placing ? `${m.title}: placing the heads` : m.title,
    text: placing ? `The leadership team gave you ${m.heads} new heads for the year. Your directors asked for more than that between them.` : m.text,
    ...(detail && { detail }),
    choices: m.choices.map((c) => ({ ...c, note: m.kind === 'peerAsk' ? undefined : /^(one|once):/.test(c.id) ? skillOf(leaderOfDivision(c.id.slice(c.id.indexOf(':') + 1))) : skillOf(m.personId) })),
  };
}

/** A chip per band that moved, per change in a division's headcount, and for the company priority's schedule. */
// @spec UI-VP-007
function chips(before: unknown, after: unknown, moved: PersonShift = () => 0): Chip[] {
  const a = before as VpView;
  const b = after as VpView;
  const out: Chip[] = [];
  leaderChips(a.directors, b.directors, 'dr', moved, out);
  headcountChips(a.divisions, b.divisions, 'division', out);
  trustChips(a.leadership, b.leadership, out);
  const was = a.plan.priority;
  const now = b.plan.priority;
  if (was && now?.projectId === was.projectId && was.schedule !== now.schedule) out.push({ key: `priority:${now.projectId}:schedule`, text: `${now.name}: ${SCHEDULE_WORDS[now.schedule]}`, tone: now.schedule === 'onSchedule' ? 'good' : 'bad' });
  playerChips(a.player, b.player, out);
  return out;
}

/** What came of what was said at an all-hands, this quarter's or an earlier one. */
function handsLines(hands: VpRecap['changes']['hands']): string[] {
  const { named, cameBack } = hands ?? {};
  const back = cameBack && (cameBack.how === 'misled'
    ? `You celebrated in quarter ${cameBack.quarter}, then ${cameBack.news}. The function feels misled, and every division is less motivated.`
    : `You told the function what was hard in quarter ${cameBack.quarter}, so it was braced when ${cameBack.news}.`);
  return [...(named ? [`${named.name} heard its work named in front of everyone, and is ${bandWord('motivation', named.motivation)} now.`] : []), ...(back ? [back] : [])];
}

/** The VP's part of the recap: what changed, or a quiet quarter, and the routine folded away. */
/** What keeps a division strained while its work runs far past its date, and what eases it: the VP cannot cut or stop the work. */
// @spec UI-VP-021
export const farLateHelp = (division: string) => `While it runs this late it keeps ${division} under strain; more heads at planning, keeping its people rather than lending them, and leaving it out of the company priority ease that.`;

/** What wins back the trust of the CEO and of a peer, from the VP's own levers. */
const VP_WIN_BACK: Record<string, string> = {
  executive: 'Delivering what you promised at planning, landing the company priority and settling disputes on company need win it back.',
  peer: 'Putting the leadership team first, or lending them people, wins it back.',
};

// @spec UI-VP-008
function recap(run: Run, value: unknown): { changes: Child; routine: Child; also: Child } {
  // @spec UI-QUIT-007
  const held = heldBy('director');
  const r = value as VpRecap;
  const c = r.changes;
  const quits = quitLastQuarter(run.level as VpState, run.sim);
  const lost = headsLostLastQuarter(run.level as VpState, run.sim);
  const ahead = c.lossesAhead ?? [];
  // @spec UI-QUIT-008: the one line ahead, which the shell puts last
  const watch = watchAhead(ahead, { motivation: 'Naming its work at the all-hands lifts it, and a stronger director, or reviewing a struggling one closely, keeps it there.', stress: 'More heads at planning, keeping its people rather than lending them, and leaving it out of the company priority ease it.' });
  const trend = lossTrendLastQuarter(run.level as VpState, run.sim);
  const said = handsLines(c.hands);
  const results = priorityLastQuarter(run.level as VpState, run.sim);
  // @spec VP-RECAP-017: settled, it is no longer merely behind
  const priority = results.length ? results : priorityBehind(run.level as VpState, run.sim);
  const promises = [...vpPromisesSettled(run.level as VpState, run.sim).map((p) => p.text), ...(c.promises ?? [])];
  const slipped = c.slipped ?? [];
  // @spec UI-WEEK-054: what asks nothing of the player is under Also this quarter, and does not make the quarter eventful
  const quiet = !(c.firstTeam || c.recalled || said.length || c.cut || quits.length || lost.length || priority.length || c.leadership.length || ahead.length || promises.length || c.peers?.length || slipped.length);
  return {
    changes: [
      quiet ? h('p', { 'data-part': 'recap-quiet', class: 'quiet' }, 'A quiet quarter.') : null,
      // @spec UI-QUIT-004: a division that lost people this quarter has its year at the end of its line, not a second line
      recapPart('recap-left', 'Who left', [...quits.map((q) => h('li', { 'data-director': q.personId }, quitLine(q))), ...lost.map((x) => h('li', { 'data-division': x.divisionId }, withYear(headsLostLine({ ...x, because: c.pushedBy?.[x.divisionId]?.[x.cause], leader: c.pushedBy?.[x.divisionId]?.leader, leaderName: leaderName(run, x.divisionId), held }), trend.find((t) => t.id === x.divisionId))))]),
      recapPart('recap-ahead', 'Who may leave', ahead.map((x) => h('li', { 'data-division': x.id }, lossesAheadLine({ ...x, leaderName: leaderName(run, x.id), held })))),
      watch ? h('div', { 'data-part': 'recap-watch', class: 'watch', 'data-division': watch.id }, h('h3', { 'data-part': 'recap-watch-label' }, 'Watch'), h('p', { 'data-part': 'recap-watch-text' }, watch.text)) : null,
      // @spec UI-FIRST-001
      recapPart('recap-first', 'Your first team', c.firstTeam ? [h('li', {}, c.firstTeam)] : []),
      // @spec UI-RECALL-001
      recapPart('recap-recalled', 'Brought up', c.recalled ? [h('li', { 'data-recalled': c.recalled.personId }, c.recalled.text)] : []),
      recapPart('recap-cut', 'Cuts', c.cut ? [h('li', {}, `${c.cut} ${c.cut === 1 ? 'head' : 'heads'} cut.`)] : []),
      recapPart('recap-promises', 'Promises made for heads', promises.map((line) => h('li', {}, line))),
      recapPart('recap-priority', 'The company priority', priority.map((line) => h('li', {}, `${line}.`))),
      // @spec UI-VP-021
      recapPart('recap-slipped', 'What slipped', slipped.map((x) => h('li', { 'data-division': x.unitId, 'data-project': x.projectId }, x.lateBy ? `${slipLine(x)} ${farLateHelp(x.unit)}` : slipLine(x)))),
      recapPart('recap-hands', 'The all-hands', said.map((line) => h('li', {}, line))),
      // @spec UI-VP-018
      recapPart('recap-peers', 'Between you and your peers', (c.peers ?? []).map((line) => h('li', {}, line))),
      // @spec UI-VP-022
      recapPart('recap-leadership', 'The leadership team', trustLines(c.leadership, (id) => run.sim.people[id]?.role, VP_WIN_BACK).map((line, i) => h('li', { 'data-outsider': c.leadership[i]!.id }, line))),
    ],
    // @spec UI-WEEK-054
    also: [
      recapPart('recap-trend', 'Over the last year', trend.filter((x) => !lost.some((l) => l.divisionId === x.id)).map((x) => h('li', { 'data-division': x.id }, lossTrendLine(x)))),
      recapPart('recap-directors', 'Your directors', c.directors.map((m) => h('li', { 'data-director': m.id }, leaderLine(m)))),
      recapPart('recap-survey', c.survey ? `The survey, quarter ${c.survey.quarter}` : 'The survey', (c.survey?.divisions ?? []).map((g) => h('li', { 'data-division': g.id }, `${g.name}: ${bandWord('motivation', g.motivation)} and ${bandWord('stress', g.stress)}.`))),
      recapPart('recap-heads', 'People', c.heads.map((x) => h('li', {}, headsChangeLine(x)))),
    ],
    routine: [recapPart('recap-habits', 'Your habits', r.routine.habits.map((line) => h('li', {}, line))), recapPart('recap-goals', 'Goals', ((run.level as VpState).goalsTold ?? []).map((g) => h('li', {}, `${g.text}: ${g.progress}`)))],
  };
}

/** The VP's review measures by name. */
// @spec UI-VP-009
const MEASURE_NAMES: Record<string, string> = {
  prioritiesLanded: 'Company priorities landed',
  projectsOnTime: 'Projects shipped on time',
  regrettedAttrition: "People you'd have kept who left",
  motivation: 'Division motivation at the survey',
  stress: 'Division stress at the survey',
  ceoConfidence: "Your CEO's confidence",
  peerConfidence: "Your peers' confidence",
  reputation: 'Your reputation',
};

/** What moves each of the level's review measures, said beside one that held the rating back. */
// @spec UI-REVIEW-003
/** What keeps a stay conversation's promise at this level: the habit or state that serves the want it promised. */
// @spec UI-PROMISE-004
const PROMISE_KEEPS: Record<string, string> = {
  "stay:growth": "you set direction and step back from your directors",
  "stay:autonomy": "you set direction and step back from your directors",
  "stay:recognition": "your function comes first, or your all-hands speaks to its work",
  "stay:stability": "their division stays below strained",
};

/** What would make a stay promise hold, by the habit and setting the habits panel names. */
const PROMISE_FIX: Record<string, string> = {
  'stay:growth': 'set How you lead your directors to “Set direction and step back” under Your habits',
  'stay:autonomy': 'set How you lead your directors to “Set direction and step back” under Your habits',
  'stay:recognition': 'set Your first team to “Your function” under Your habits, or name their division at the all-hands',
  'stay:stability': 'give their division more heads at planning, keep its people rather than lending them, or leave it out of the company priority',
};

const MEASURE_LEVERS: Record<string, string> = {
  prioritiesLanded: "carry the company priority: reviewing your directors' plans closely speeds it, and asking for more than you deliver is remembered",
  projectsOnTime: "divisions deliver what they can carry; a calm division carries more",
  regrettedAttrition: "a division's risk of losing people follows its mood, low motivation twice as much as high stress, and a division drifts toward what its director sustains, so a stronger director keeps more of its people; the recap's Who left names the divisions",
  motivation: "divisions drift toward what their directors sustain",
  stress: "divisions drift toward what their directors sustain, and cuts land on the divisions that take them",
  ceoConfidence: "landing the company priority, settling disputes on what the company needs and putting the leadership team first build it",
  peerConfidence: "putting the leadership team first and giving peers what they ask for at planning build it; asking for more yourself costs it",
  reputation: "the company priority landing or failing moves it most",
};

const measureValue = (_view: unknown, id: string, value: number): string | undefined => (id === 'prioritiesLanded' ? shareWord(value, 'all') : sharedMeasureValue(id, value, ['ceoConfidence', 'peerConfidence']));

// @spec UI-VP-010
const career = (view: unknown): Child => careerLines((view as VpView).career, 'VP', { label: 'Directors', field: 'directors' });

export const vpRenderer: LevelRenderer = {
  turn: 'quarter',
  lastTurn: orgLastTurn,
  help: VP_HELP_TOPICS,
  firstTurn: { where: 'Before the quarter', heading: 'How you run your function', intro: 'Your divisions now run through their directors, and you sit on the leadership team with your CEO and two peers. Decide which team you put first and how closely you lead your directors, before the quarter begins.' },
  // @spec UI-VP-012
  handover: {
    question: () => 'Who leads your organization now?',
    hire: 'An outside hire: a capable director you don’t know yet',
    trade: 'Your groups become one division under whoever you choose. Your other senior managers stay in it, and from now on you see them, and their people, in the division’s numbers. Two more divisions join you, each led by a director you haven’t met. Your division keeps the name of the group its lead ran, or of your own group under an outside hire. One of your senior managers brings the trust they’ve built with you. An outside hire is capable, but a stranger in charge unsettles the division at first.',
  },
  stayed: {
    outcome: 'This was your last review as a VP. Three years in, the promotion never came.',
    ending: 'You stayed a VP. Three years went by without the promotion.',
  },
  panels,
  habits: (ctx) => habitControls(ctx, true),
  moment,
  chips,
  recap,
  status: (view) => {
    const v = view as VpView;
    return { energy: v.player.energy, reputation: v.player.reputation, goals: v.goals, edge: { at: v.player.edge.at, weeks: v.player.edge.quarters, limit: v.player.edge.limit } };
  },
  measureName: (view, id) => MEASURE_NAMES[id] ?? (view as VpView).goals.find((g) => `goal:${g.id}` === id)?.text,
  measureValue,
  measureLever: (id) => MEASURE_LEVERS[id],
  promiseKeeps: (kindId) => PROMISE_KEEPS[kindId],
  promiseFix: (kindId) => PROMISE_FIX[kindId],
  career,
};
