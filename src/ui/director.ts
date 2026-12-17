import { percentDone } from '../sim';
import { draftObject } from './drafts';
import { type AskView, DIRECTOR_TUNING, betsBehind, headsLostLastQuarter, lossTrendLastQuarter, promisesSettled, quitLastQuarter, type DirectorRecap, type DirectorState, type BetFit, type DirectorView } from '../levels/director';
import type { Run } from '../loop';
import { band } from '../levels/line-manager';
import { bandWord } from './bands';
import { h, type Child } from './dom';
import { askFacts, askHistory, headsChangeLine, headsLostLine, heldBy, lossesAheadLine, lossTrendLine, quitLine, shareWord, slipLine, watchAhead, withYear, leaderName } from './text';
import { SCHEDULE_WORDS, careerLines, dueWords, forecastAfter, habitControls as habitControlsOf, habitsPanel, promisesOnHabit, headcountChips, leaderCard, leaderChips, leaderLine, outsiderChip, peopleStrip, personChip, playerChips, plural, recapPart, sharedMeasureValue, stayChoices, timelinesFor, trustChips, trustLines, turnWords, unitCard, orgLastTurn, panelHead } from './org';
import type { Chip, LevelRenderer, MomentDetails, PersonShift, ScreenContext } from './app';


/** What crediting a group at the review did: its senior manager took it back, and how motivated the group is now. */
// @spec UI-DIR-020
export const creditLine = (c: { name: string; lead: string; motivation: number }) => `${c.lead} took your credit back to ${c.name}. Its people heard their work named at the review, and the group is ${bandWord('motivation', c.motivation)} now.`;
/** The director's How to play topics. */
// @spec UI-DIR-014
export const DIRECTOR_HELP_TOPICS = [
  { id: 'how-to-play', title: 'How to play', text: 'Each quarter is a run of moments. Your senior managers run the groups; you decide whose ask for heads to back, place the bets and answer to your executive. Pick what you do, or let it wait. A recap ends the quarter.' },
  { id: 'room-above', title: 'The room above', text: 'Your executive and your peers each trust you more or less. Time with them earns headcount and backing; time away from your organization costs it.' },
  { id: 'survey', title: 'The survey', text: 'You see your groups’ mood as the last engagement survey measured it, twice a year. A listening tour shows one group as it is now.' },
  { id: 'bets-review', title: 'Bets and the review', text: 'Fund bets someone can lead: whoever wants one drives it, and one who claims more than their group can do tends to fall short. When something is in trouble, or more than one group earned the credit, you tell your executive how the quarter went; what you leave out tends to come back.' },
  { id: 'energy', title: 'Energy', text: 'Your energy falls with what you take on yourself. Two quarters in a row at the edge and you burn out.' },
  { id: 'reviews', title: 'Reviews', text: 'Every two quarters your executive reviews you: the bets, delivery, retention, your groups’ health and their confidence in you. From your third review on, two of your reviews in a row rated exceeds or better get you promoted. After three years without one, the run ends.' },
  { id: 'usual', title: 'Usual answers', text: 'Give the quarterly review the same answer twice running, and it offers to make that answer your usual one. A usual answer is given for you at the quarter’s end and listed in the recap, until it costs you something you can see; then the card comes back to you. Your habits lists your usual answers, and you can drop any of them there.' },
] as const;

const PANEL_HELP = {
  groups: 'Each group’s mood is from the last survey, unless your listening tour saw it this quarter. A group’s risk of losing people rises as its motivation falls and its stress climbs.',
  upward: 'How much your executive and peers trust you shapes your headcount and your bets.',
  bets: 'A bet lands if its project ships by its deadline.',
  habits: 'Changes apply from this quarter’s end, and to moments from next quarter.',
};

const HABITS = {
  time: { label: 'Where your time goes', options: { organization: 'Your organization', balanced: 'Balanced', upward: 'The room above' }, what: 'Time upward earns your executive’s and peers’ trust; time with your organization keeps your groups and senior managers with you.' },
  staffMeeting: { label: 'Staff meeting', options: { weekly: 'Weekly', fortnightly: 'Fortnightly' }, what: 'Your senior managers together: it builds their trust and tells you what each wants. Weekly costs more of your energy.' },
  listeningTour: { label: 'Listening tour', options: { none: 'None', quarterly: 'Quarterly' }, what: 'Each quarter you spend time inside one group: you see how it really is, and hear what its senior manager hasn’t said.' },
} as const;

const viewOf = (ctx: ScreenContext) => ctx.view as DirectorView;
/** A bet's stakes in words, not numbers. */
/** What landing and failing a bet do, in words: reputation and the executive's trust, a lot or some. */
const stakes = (landing: number, failing: number) => `If it lands, your reputation and your executive's trust rise ${landing >= 10 ? 'a lot' : 'some'}; if it fails, both fall ${failing >= 12 ? 'a lot' : 'some'}.`;
/** The trust band at which a peer speeds a bet that touches their organization. */
const PEER_HELPS_BAND = band(DIRECTOR_TUNING.bets.peerTrust);

/** The habit controls, sending a habit change at once. */
// @spec UI-DIR-006
/** The wants each habit serves, so the promises resting on it are shown beneath it. */
const HABIT_WANTS: Record<string, readonly string[]> = { time: ['growth', 'autonomy'], staffMeeting: ['recognition'] };
// @spec UI-PROMISE-008
const habitControls = (ctx: ScreenContext, withHelp: boolean): Child =>
  habitControlsOf(ctx, HABITS, viewOf(ctx).habits as unknown as Record<string, string>, withHelp, (id) => promisesOnHabit(ctx, PROMISE_KEEPS, id, HABIT_WANTS[id] ?? []));

/** The bets and the groups, which lead the screen; the senior managers and the room above as strips; the habits. */
// @spec UI-DIR-002, UI-DIR-003, UI-DIR-004, UI-DIR-005, UI-DIR-006
function panels(ctx: ScreenContext): Child {
  const v = viewOf(ctx);
  const due = (deadlineWeek: number) => dueWords(ctx.run.levelStartWeek, 'quarter', deadlineWeek);
  const leads = new Map(v.seniorManagers.map((m) => [m.id, m]));
  const groupNames = new Map(v.groups.map((g) => [g.id, g.name]));
  // @spec UI-DIR-023: the bets on one timeline, the groups' projects on another, forecast in quarters
  const quarters = turnWords('quarter', ctx.run.levelStartWeek);
  const betLine = timelinesFor(ctx, v.bets.map((b) => ({ ...b, id: b.projectId })), quarters);
  const groupLines = timelinesFor(ctx, v.groups.flatMap((g) => g.projects), quarters);
  const group = (g: DirectorView['groups'][number]) => unitCard({ ...g, leaderId: g.seniorManagerId }, 'group', 'No senior manager yet', g.seen === 'tour' ? 'as you saw it' : `at the survey in quarter ${g.quarter}`, due, g.seniorManagerId ? leads.get(g.seniorManagerId)?.name : undefined, groupLines);
  const led = v.groups.flatMap((g) => (g.seniorManagerId && leads.has(g.seniorManagerId) ? [leads.get(g.seniorManagerId)!] : []));
  return [
    h(
      'section',
      { 'data-panel': 'bets', 'data-place': 'lead', class: 'projects' },
      panelHead('Your bets', PANEL_HELP.bets),
      v.bets.length
        ? v.bets.map((b) => {
            const { fold, forecast } = betLine({ id: b.projectId });
            return h('article', { 'data-bet': b.projectId, class: 'project' },
              h('strong', { 'data-field': 'name' }, b.name),
              fold,
              // @spec UI-DIR-018
              b.done
                ? h('p', {}, h('span', { 'data-field': 'group' }, groupNames.get(b.groupId) ?? 'a group'), b.lead ? h('span', { 'data-field': 'lead' }, `, led by ${b.lead}`) : null, ' · ', h('span', { 'data-field': 'schedule' }, 'Done ahead of its deadline: it lands when the quarter ends.'))
                : h('p', {}, h('span', { 'data-field': 'group' }, groupNames.get(b.groupId) ?? 'a group'), b.lead ? h('span', { 'data-field': 'lead' }, `, led by ${b.lead}`) : null, ' · ', h('span', { 'data-field': 'progress' }, `${percentDone(b)}% done`), ', ', h('span', { 'data-field': 'deadline' }, due(b.deadlineWeek)),
                  ' · ', h('span', { 'data-field': 'schedule' }, SCHEDULE_WORDS[b.schedule]), ...forecastAfter(forecast)),
              h('p', {}, h('small', { 'data-field': 'stakes' }, stakes(b.landing, b.failing))));
          })
        : h('p', { class: 'quiet' }, 'No bet is funded.'),
    ),
    // @spec UI-DIR-024
    h('section', { 'data-panel': 'groups', 'data-place': 'lead', class: 'projects' },
      panelHead('Your groups', PANEL_HELP.groups),
      v.groups.map(group)),
    peopleStrip('senior-managers', 'Your senior managers', null, led.map((m) => personChip(ctx, m, leaderCard(m, 'data-senior-manager', 'senior manager')))),
    peopleStrip('upward', 'Above and beside you', PANEL_HELP.upward, v.upward.map((u) => outsiderChip(ctx, u, { executive: 'your executive', peer: 'a peer director' }, undefined, DIRECTOR_WIN_BACK))),
    habitsPanel(ctx, PANEL_HELP.habits, habitControls(ctx, false), PROMISE_KEEPS),
  ];
}

/** Headcount planning: each senior manager's ask in their words, with what the player can see beside it. */
// @spec UI-DIR-007
/** The numbers an ask for heads weighs, side by side, each under its label: needed, asked for, and to place. */
// @spec UI-DIR-025
function planSums(m: { asks?: AskView[]; planned?: number; heads?: number }): Child {
  const sums: [string, number | undefined][] = [
    ['The plan needs', m.planned],
    ['Asked for in all', m.asks?.length ? m.asks.reduce((n, a) => n + a.size, 0) : undefined],
    ['Yours to place', m.heads],
  ];
  const shown = sums.filter((s): s is [string, number] => s[1] !== undefined);
  return shown.length ? h('dl', { 'data-detail': 'plan-sums', class: 'plan-sums' }, shown.map(([label, n]) => h('div', {}, h('dt', {}, label), h('dd', {}, String(n))))) : null;
}

/**
 * What an ask's words state, as data for tooling that no one is shown: what it is for (its voice says so), its size,
 * the group's mood bands as last seen, its projects and how many are behind, heads lost and gained, and how the
 * leader's promises have held.
 */
// @spec UI-DIR-029
export function askData(a: AskView): string {
  return JSON.stringify({
    kind: a.kind, size: a.size, stress: a.stress, motivation: a.motivation, projects: a.projects, behind: a.behind, lost: a.lost, joined: a.joined,
    ...(a.last && { last: { held: a.last.held, kept: a.last.kept, made: a.last.made } }),
    ...(a.refused !== undefined && { refused: a.refused }),
  });
}

export function headcount(m: { settled?: string[]; asks?: AskView[]; planned?: number; heads?: number }): Child {
  const settled = m.settled?.length ? h('div', { 'data-detail': 'settled' }, h('h3', {}, 'Since the last planning'), h('ul', {}, m.settled.map((line) => h('li', {}, line)))) : null;
  return h('div', {}, settled, planSums(m), h('ul', { 'data-detail': 'asks', class: 'asks' }, (m.asks ?? []).map((a) =>
    h('li', { 'data-ask': a.groupId, 'data-facts': askData(a) },
      h('strong', {}, `${a.lead}, ${a.group}: asks for ${a.size}`), ' ',
      h('span', { 'data-field': 'voice' }, a.voice),
      h('p', { 'data-field': 'facts', class: 'facts' }, askFacts(a)),
      askHistory(a) ? h('p', { 'data-field': 'history', class: 'facts' }, askHistory(a)) : null))));
}

const FIT_WORDS: Record<BetFit, string> = { easily: 'could carry it easily', 'within reach': 'could carry it', 'a stretch': 'could carry it only as a stretch, and may run late', 'too much': 'couldn’t carry it by its deadline' };

type BetLead = NonNullable<DirectorView['moments'][number]['leads']>[number];

/** Who could lead an offer, in words: "Rosa Tanaka (Search) could carry it easily, but leads Atlas: a second slows both". */
// @spec UI-DIR-008
export function fitLines(leads: readonly BetLead[], fit: Record<string, BetFit>): string[] {
  return leads.filter((l) => fit[l.groupId]).map((l) => `${l.name} (${l.group}) ${FIT_WORDS[fit[l.groupId]!]}${l.leading.length ? `; they lead ${l.leading.join(' and ')} already, and a second slows both` : ''}.`);
}

const CLAIM_WORDS: Record<BetFit, string> = { easily: 'They say they could carry it easily.', 'within reach': 'They say they could carry it.', 'a stretch': 'They say it would be a stretch.', 'too much': 'They say it may be too much.' };

type Champion = NonNullable<DirectorView['moments'][number]['champions']>[string];

/** What a bet's champion says they could carry, and how the bets they led came out. */
// @spec UI-DIR-008
export function championLine(c: Champion, work = 'bet'): string {
  const claim = c.claims ? CLAIM_WORDS[c.claims] : '';
  const last = c.led.last ? `The last ${work} they led, ${c.led.last.name}, ${c.led.last.landed ? 'landed' : c.led.last.late ? 'shipped too late' : 'failed'}.${c.led.of > 1 ? ` ${c.led.landed} of the ${c.led.of} they led landed.` : ''}` : c.peer ? '' : `They haven’t led a ${work} for you.`;
  const now = c.led.now.length ? `They lead ${c.led.now.join(' and ')} now.` : '';
  return [claim, c.led.now.length && !c.led.last ? '' : last, now].filter(Boolean).join(' ');
}

/** A bet's deadline in quarters, the unit its size is in, with the weeks beside it. */
// @spec UI-DIR-008
function dueLine(weeks: number): string {
  const q = Math.max(0.5, Math.round((weeks / 13) * 2) / 2);
  const quarters = q === 0.5 ? 'half a quarter' : `${q} ${q === 1 ? 'quarter' : 'quarters'}`;
  return `Due in ${quarters} (${weeks} weeks)`;
}

/** A bet's size as quarters of a group's work. */
// @spec UI-DIR-008
function quartersLine(q: number | undefined): string {
  if (q === undefined) return '';
  if (q <= 0.5) return "About half a quarter of a group's work";
  return `About ${q} ${q === 1 ? 'quarter' : 'quarters'} of a group's work`;
}

/** A bet's champion: who wants it, in their words, and what they claim beside how their last one went. */
export function championCard(c: Champion | undefined, work = 'bet'): Child {
  if (!c) return null;
  return h('div', { 'data-field': 'champion' },
    h('p', {}, h('strong', {}, c.peer ? `${c.name} wants it done` : `${c.name}${c.group ? `, ${c.group},` : ''} wants to lead it`), ' ', h('span', { 'data-field': 'voice' }, c.voice)),
    championLine(c, work) ? h('p', { 'data-field': 'claim', class: 'facts' }, championLine(c, work)) : null);
}

/**
 * What a bet's scene states, as data for tooling that no one is shown: its deadline and its size in quarters, who wants
 * it and what they claim, and for each group how well it could carry it and what its senior manager leads already.
 */
// @spec UI-DIR-030
function betData(m: DirectorView['moments'][number], o: NonNullable<DirectorView['moments'][number]['offers']>[number]): string {
  const c = m.champions?.[o.id];
  return JSON.stringify({
    deadlineWeeks: o.deadlineWeeks,
    quarters: m.quarters?.[o.id],
    champion: c ? { id: c.id, peer: c.peer, ...(c.claims && { claims: c.claims }) } : null,
    fit: m.fit?.[o.id] ?? {},
    leads: (m.leads ?? []).map((l) => ({ groupId: l.groupId, id: l.id, leading: l.leading })),
  });
}

/** Strategy bets: each offer, with someone to lead it or none. */
// @spec UI-DIR-008
function bets(ctx: ScreenContext, m: DirectorView['moments'][number]): Child {
  const v = viewOf(ctx);
  const key = `bets:${m.id}`;
  const picks = draftObject<string>(ctx.drafts.get(key)?.picks);
  const peers = new Map(v.upward.map((u) => [u.id, u]));
  // @spec UI-DIR-008
  const touches = (peerId: string) => {
    const p = peers.get(peerId);
    const who = p?.name ?? 'a peer';
    return ` · touches ${who}'s organization: ${who} ${p && p.trust >= PEER_HELPS_BAND ? 'trusts you enough to speed it' : "doesn't trust you enough yet to speed it"}`;
  };
  return h(
    'div',
    { 'data-detail': 'bets', class: 'bets' },
    h('p', { 'data-part': 'bet-capacity', class: 'help' }, 'Whoever wanted a bet drives it; whoever didn’t ask leads it slower, and so does anyone leading two. A strained group carries a bet slowly; a peer who trusts you speeds the work that touches their organization.'),
    (m.offers ?? []).map((o) =>
      h('div', { 'data-offer': o.id, 'data-facts': betData(m, o), class: 'offer' },
        h('strong', { 'data-field': 'name' }, o.name),
        h('p', { 'data-field': 'due' }, dueLine(o.deadlineWeeks), o.peerId ? touches(o.peerId) : ''),
        // @spec UI-DIR-008
        championCard(m.champions?.[o.id]),
        m.fit?.[o.id] ? h('ul', { 'data-field': 'fit', class: 'facts' }, fitLines(m.leads ?? [], m.fit[o.id]!).map((line) => h('li', {}, line))) : null,
        h('p', {}, h('small', { 'data-field': 'size' }, quartersLine(m.quarters?.[o.id]))),
        h('p', {}, h('small', { 'data-field': 'stakes' }, stakes(o.landing, o.failing))),
        h('label', {}, 'Led by ',
          h('select', {
            value: picks[o.id] ?? '',
            onChange: (e: Event) => {
              const value = (e.target as HTMLSelectElement).value;
              if (value) picks[o.id] = value;
              else delete picks[o.id];
              ctx.drafts.set(key, { picks: JSON.stringify(picks) });
            },
          }, h('option', { value: '' }, 'Not funded'), (m.leads ?? []).map((l) => {
            const g = v.groups.find((x) => x.id === l.groupId)!;
            return h('option', { value: l.groupId }, `${l.name}, ${l.group}: ${bandWord('stress', g.stress)}, ${plural(g.projects.length, 'project', 'projects')}`);
          }))))),
    h('button', { 'data-action': 'fund-bets', class: 'primary', onClick: () => ctx.send({ kind: 'answer', momentId: m.id, choiceId: `fund:${JSON.stringify(picks)}` }, `moment:${m.id}`) }, 'Fund these bets'),
  );
}

/** A director moment for the scene: headcount's and bets' own scenes, and a senior manager's skill beside choices that depend on them. */
// @spec UI-DIR-007, UI-DIR-008, UI-DIR-009
function moment(ctx: ScreenContext, momentId: string): MomentDetails | undefined {
  const v = viewOf(ctx);
  const m = v.moments.find((x) => x.id === momentId);
  if (!m) return undefined;
  // @spec UI-DIR-027
  if (m.kind === 'headcount') return { title: m.asks?.some((a) => a.cased) ? `${m.title}: the case is back` : m.title, text: m.text, detail: headcount(m), choices: m.choices };
  if (m.kind === 'bets') return { title: m.title, text: m.text, detail: bets(ctx, m), choices: m.choices };
  const lead = m.personId ? v.seniorManagers.find((x) => x.id === m.personId) : undefined;
  // @spec UI-PROMISE-005
  if (m.kind === 'stay') return { title: m.title, text: m.text, choices: stayChoices(ctx, m.personId, m.choices, (k) => PROMISE_KEEPS[k]) };
  return { title: m.title, text: m.text, choices: m.choices.map((c) => ({ ...c, note: lead ? `leads: ${bandWord('skill', lead.skill)}` : undefined })) };
}

function betChips(a: DirectorView, b: DirectorView, out: Chip[]) {
  const betsNow = new Map(b.bets.map((x) => [x.projectId, x]));
  for (const x of a.bets) {
    const n = betsNow.get(x.projectId);
    if (n && n.schedule !== x.schedule) out.push({ key: `bet:${x.projectId}:schedule`, text: `${x.name}: ${SCHEDULE_WORDS[n.schedule]}`, tone: n.schedule === 'onSchedule' ? 'good' : 'bad' });
  }
}

/** A chip per band that moved, per change in a group's headcount, and per bet whose schedule changed. */
// @spec UI-DIR-010
function chips(before: unknown, after: unknown, moved: PersonShift = () => 0): Chip[] {
  const a = before as DirectorView;
  const b = after as DirectorView;
  const out: Chip[] = [];
  leaderChips(a.seniorManagers, b.seniorManagers, 'sm', moved, out);
  headcountChips(a.groups, b.groups, 'group', out);
  trustChips(a.upward, b.upward, out);
  betChips(a, b, out);
  playerChips(a.player, b.player, out);
  return out;
}

/** The director's part of the recap: what changed, or a quiet quarter, and the routine folded away. */
/** What wins back the trust of the executive and of a peer, from the director's own levers. */
const DIRECTOR_WIN_BACK: Record<string, string> = {
  executive: 'Straight quarterly reviews, kept promises for heads and bets that land win it back.',
  peer: 'Agreeing to what a peer asks, or funding a bet they want done, wins it back.',
};

// @spec UI-DIR-011
function recap(run: Run, value: unknown): { changes: Child; routine: Child; also: Child } {
  // @spec UI-QUIT-007
  const held = heldBy('senior manager');
  const r = value as DirectorRecap;
  const part = recapPart;
  const c = r.changes;
  const moved = c.moved ?? [];
  const quits = quitLastQuarter(run.level as DirectorState, run.sim);
  const lost = headsLostLastQuarter(run.level as DirectorState, run.sim);
  const ahead = c.lossesAhead ?? [];
  // @spec UI-QUIT-008: the one line ahead, which the shell puts last
  const watch = watchAhead(ahead, { motivation: "Time with your organization lifts a group's motivation, and a stronger senior manager keeps it there.", stress: 'Coaching or taking the decision on a group in trouble eases its strain, and new heads add to it for a quarter.' });
  const trend = lossTrendLastQuarter(run.level as DirectorState, run.sim);
  // @spec DIR-RECAP-021
  const bets = [...c.bets, ...betsBehind(run.level as DirectorState, run.sim)];
  const heard = c.heard ?? [];
  const promises = [...promisesSettled(run.level as DirectorState, run.sim).map((p) => p.text), ...(c.promises ?? [])];
  const slipped = c.slipped ?? [];
  // @spec UI-WEEK-054: what asks nothing of the player is under Also this quarter, and does not make the quarter eventful
  const quiet = !(c.firstTeam || c.recalled || quits.length || lost.length || bets.length || c.upward.length || ahead.length || promises.length || slipped.length);
  return {
    changes: [
      quiet ? h('p', { 'data-part': 'recap-quiet', class: 'quiet' }, 'A quiet quarter.') : null,
      // @spec UI-QUIT-004: a group that lost people this quarter has its year at the end of its line, not a second line
      part('recap-left', 'Who left', [...quits.map((q) => h('li', { 'data-senior-manager': q.personId }, quitLine(q))), ...lost.map((x) => h('li', { 'data-group': x.groupId }, withYear(headsLostLine({ ...x, because: c.pushedBy?.[x.groupId]?.[x.cause], leader: c.pushedBy?.[x.groupId]?.leader, leaderName: leaderName(run, x.groupId), held }), trend.find((t) => t.id === x.groupId))))]),
      part('recap-ahead', 'Who may leave', ahead.map((x) => h('li', { 'data-group': x.id }, lossesAheadLine({ ...x, leaderName: leaderName(run, x.id), held })))),
      watch ? h('div', { 'data-part': 'recap-watch', class: 'watch', 'data-group': watch.id }, h('h3', { 'data-part': 'recap-watch-label' }, 'Watch'), h('p', { 'data-part': 'recap-watch-text' }, watch.text)) : null,
      // @spec UI-FIRST-001
      part('recap-first', 'Your first team', c.firstTeam ? [h('li', {}, c.firstTeam)] : []),
      // @spec UI-RECALL-001
      part('recap-recalled', 'Brought up', c.recalled ? [h('li', { 'data-recalled': c.recalled.personId }, c.recalled.text)] : []),
      // @spec UI-DIR-022
      part('recap-promises', 'Promises made for heads', promises.map((line) => h('li', {}, line))),
      part('recap-bets', 'Bets', bets.map((line) => h('li', {}, `${line}.`))),
      // @spec UI-DIR-026
      part('recap-slipped', 'What slipped', slipped.map((x) => h('li', { 'data-group': x.unitId, 'data-project': x.projectId }, slipLine(x)))),
      // @spec UI-DIR-028
      part('recap-upward', 'Above and beside you', trustLines(c.upward, (id) => run.sim.people[id]?.role, DIRECTOR_WIN_BACK).map((line, i) => h('li', { 'data-outsider': c.upward[i]!.id }, line))),
    ],
    // @spec UI-WEEK-054, UI-DIR-019, UI-DIR-020
    also: [
      part('recap-trend', 'Over the last year', trend.filter((x) => !lost.some((l) => l.groupId === x.id)).map((x) => h('li', { 'data-group': x.id }, lossTrendLine(x)))),
      part('recap-credit', 'Credit', c.credited ? [h('li', { 'data-group': c.credited.groupId }, creditLine(c.credited))] : []),
      part('recap-heard', 'On the listening tour', heard.map((x) => h('li', { 'data-group': x.groupId }, `${x.group}'s people told you ${x.text}. ${x.inHand ? `${x.lead} had it in hand.` : `It's with ${x.lead} for now; you'll hear if it comes back.`}`))),
      part('recap-senior-managers', 'Your senior managers', c.seniorManagers.map((m) => h('li', { 'data-senior-manager': m.id }, leaderLine(m)))),
      part('recap-survey', c.survey ? `The survey, quarter ${c.survey.quarter}` : 'The survey', (c.survey?.groups ?? []).map((g) => h('li', { 'data-group': g.id }, `${g.name}: ${bandWord('motivation', g.motivation)} and ${bandWord('stress', g.stress)}.`))),
      part('recap-heads', 'People', c.heads.map((x) => h('li', {}, headsChangeLine(x)))),
      part('recap-moved', 'Reorganized', moved.map((m) => h('li', {}, m.kind === 'split' ? `${m.from} split: ${m.count} moved to ${m.to}.` : `${m.from} merged into ${m.to}: ${m.count} moved.`))),
    ],
    routine: [part('recap-habits', 'Your habits', r.routine.habits.map((line) => h('li', {}, line))), part('recap-goals', 'Goals', ((run.level as DirectorState).goalsTold ?? []).map((g) => h('li', {}, `${g.text}: ${g.progress}`)))],
  };
}

/** The director's review measures by name. */
// @spec UI-DIR-012
const MEASURE_NAMES: Record<string, string> = {
  betsLanded: 'Bets landed',
  projectsOnTime: 'Projects shipped on time',
  regrettedAttrition: "People you'd have kept who left",
  motivation: 'Group motivation at the survey',
  stress: 'Group stress at the survey',
  executiveConfidence: "Your executive's confidence",
  reputation: 'Your reputation',
};

/** What moves each of the level's review measures, said beside one that held the rating back. */
// @spec UI-REVIEW-003
/** What keeps a stay conversation's promise at this level: the habit or state that serves the want it promised. */
// @spec UI-PROMISE-004
const PROMISE_KEEPS: Record<string, string> = {
  "stay:growth": "your time is not spent upward",
  "stay:autonomy": "your time is not all with your organization",
  "stay:recognition": "your staff meeting is weekly",
  "stay:stability": "their group stays below strained",
};

/** What would make a stay promise hold, by the habit and setting the habits panel names. */
const PROMISE_FIX: Record<string, string> = {
  'stay:growth': 'set Where your time goes to “Your organization” or “Balanced” under Your habits',
  'stay:autonomy': 'set Where your time goes to “Balanced” or “The room above” under Your habits',
  'stay:recognition': 'set Staff meeting to “Weekly” under Your habits',
  'stay:stability': 'coach their group through its trouble, or take the decision yourself',
};

const MEASURE_LEVERS: Record<string, string> = {
  betsLanded: "fund a bet on a group with room, and put heads behind it; a strained group carries one slowly, and a peer who trusts you speeds it",
  projectsOnTime: "groups deliver what they can carry; heads placed where the work is, and calm groups, speed it",
  regrettedAttrition: "a group's risk of losing people follows its mood, low motivation twice as much as high stress: time with your organization lifts motivation, a stronger senior manager steadies both, and coaching or taking the decision on a group in trouble eases its stress; the recap's Who left names the groups",
  motivation: "groups drift toward what their senior managers sustain, and time with your organization lifts them",
  stress: "groups drift toward what their senior managers sustain; new heads add onboarding stress for a quarter",
  executiveConfidence: "telling the quarterly review straight, landing bets and time with the room above build it; heads held back, a failed bet, dates stood by and missed, or spin found out cost it",
  reputation: "bets landing raise it and bets failing lower it; leading the quarterly review with the wins earns some now and costs more if a problem surfaces",
};

function measureValue(_view: unknown, id: string, value: number): string | undefined {
  return id === 'betsLanded' ? shareWord(value, 'all') : sharedMeasureValue(id, value, ['executiveConfidence']);
}

/** The director's part of the career summary: quarters at the level, and the senior managers who joined and were let go. */
// @spec UI-DIR-013
const career = (view: unknown): Child => careerLines((view as DirectorView).career, 'director', { label: 'Senior managers', field: 'senior-managers' });

export const directorRenderer: LevelRenderer = {
  turn: 'quarter',
  lastTurn: orgLastTurn,
  help: DIRECTOR_HELP_TOPICS,
  firstTurn: { where: 'Before the quarter', heading: 'How you run your organization', intro: 'Your groups now run through their senior managers, and your executive and peers are watching. Decide where your time goes, how you meet your senior managers and whether you listen inside the groups, before the quarter begins.' },
  // @spec UI-DIR-015
  handover: {
    question: () => 'Who leads your group now?',
    hire: 'An outside hire: a capable senior manager you don’t know yet',
    trade: 'Your teams become one group under whoever you choose. Your other managers stay in it, and from now on you see them, and their engineers, in the group’s numbers. Two more groups join you, each led by a senior manager you haven’t met. Your group keeps the name of the team its lead ran, or of your first team under an outside hire. One of your managers brings the trust they’ve built with you. An outside hire is capable, but a stranger in charge unsettles the group at first.',
  },
  stayed: {
    outcome: 'This was your last review as a director. Three years in, the promotion never came.',
    ending: 'You stayed a director. Three years went by without the promotion.',
  },
  panels,
  habits: (ctx) => habitControls(ctx, true),
  moment,
  chips,
  recap,
  status: (view) => {
    const v = view as DirectorView;
    return { energy: v.player.energy, reputation: v.player.reputation, goals: v.goals, edge: { at: v.player.edge.at, weeks: v.player.edge.quarters, limit: v.player.edge.limit } };
  },
  measureName: (view, id) => MEASURE_NAMES[id] ?? (view as DirectorView).goals.find((g) => `goal:${g.id}` === id)?.text,
  measureValue,
  measureLever: (id) => MEASURE_LEVERS[id],
  promiseKeeps: (kindId) => PROMISE_KEEPS[kindId],
  promiseFix: (kindId) => PROMISE_FIX[kindId],
  career,
};
