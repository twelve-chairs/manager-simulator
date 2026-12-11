import { band, NAMES } from '../line-manager';
import { applyLogged, finalEvaluation, knownRatings, leaderOf, newLeader, nextId, pick, placeMoments, projectNames, random, randomInt, restlessLeaders, stayAnswer, stayDraft, unusedName } from '../org';
import { answerPeerAsk, callIn, drawPeerAsk } from './peers';
import { backYear, drawLead, givenUp, priorityFit, priorityPeople, prioritySize, yearAsks, yearStanding } from './leads';
import { ALL_HANDS_CHOICES, allHandsChoices, allHandsText, cutChoices, planningChoices, priorityChoices, shippedLastQuarter, untoldNews } from './view';
import type { Ask } from '../director';
import { attritionDriver, type Cause, type ChangeLogEntry, type Effect, type SimState } from '../../sim';
import { generateDirector, quarterOf, yearOf } from './core';
import { setGoals } from './goals';
import { snapshotQuarter } from './recap';
import { VP_TUNING as T } from './tuning';
import type { VpMoment, VpState } from './types';

type Result<X> = ({ ok: true } & X) | { ok: false; error: string };
export type Choose = Result<{ level: VpState; sim: SimState; log: ChangeLogEntry[]; reaction: string }>;
type Draft = Omit<VpMoment, 'id' | 'week' | 'day' | 'time' | 'status'>;

const CHOICES: Record<Exclude<VpMoment['kind'], 'stay' | 'peerAsk' | 'leaving'>, { id: string; label: string }[]> = {
  finalEvaluation: [{ id: 'letGo', label: 'Let them go' }, { id: 'oneMore', label: 'Give them one more period' }],
  newDirector: [{ id: 'promote', label: 'Promote one of the division’s senior managers' }, { id: 'hire', label: 'Hire from outside' }],
  planning: [{ id: 'plan', label: 'Ask for what the plan needs' }, { id: 'more', label: 'Ask for more than it needs' }, { id: 'give', label: 'Give part of your share to a peer’s priority' }],
  priority: [{ id: 'spread', label: 'Spread it across the divisions' }, { id: 'push', label: 'Push back: the function’s commitments come first' }],
  cuts: [{ id: 'across', label: 'Cut across every division: each loses its share, every project slows, and every division loses far more heart than from a single cut' }, { id: 'waves', label: 'Cut in waves, a few each quarter: every division loses heart at each one, and more people think of leaving' }],
  dispute: [{ id: 'company', label: 'Settle it on what the company needs' }, { id: 'function', label: 'Side with your function' }, { id: 'trade', label: 'Broker a trade' }],
  odds: [{ id: 'together', label: 'Have them settle it together' }, { id: 'decide', label: 'Decide it yourself' }, { id: 'leave', label: 'Leave it' }],
  allHands: ALL_HANDS_CHOICES,
};

const name = (sim: SimState, id: string) => sim.people[id]?.name ?? 'Someone';

/** What a leadership dispute is about, in turn. */
const DISPUTE_SUBJECTS = [
  'from a dependency your function owns',
  'for the next hiring round, which can’t fill both of your asks',
  'for the shared on-call rota, which neither function wants to carry',
  'on whose launch gets the release slot this quarter',
  'from the platform roadmap both functions build on',
];
const divisionName = (sim: SimState, id: string) => sim.teams[id]?.name ?? 'A division';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const led = (s: VpState, sim: SimState) => s.divisionIds.filter((g) => sim.teams[g] && leaderOf(sim, g));

/** The planned headcount for the year: more with the CEO's trust in the player and the player's reputation. */
// @spec VP-BUDGET-001
export function plannedHeads(level: VpState, sim: SimState): number {
  const p = T.planning;
  const trust = sim.people[level.ceoId]?.trust ?? 50;
  return Math.max(0, Math.min(p.max, Math.round(p.base + (trust - 50) * p.perTrust + (sim.player.reputation - 50) * p.perReputation)));
}

/** Whether the quarter beginning now opens a year, or a half, of the level. */
const opensYear = (s: VpState, sim: SimState) => (quarterOf(s, sim) - 1) % T.quartersPerYear === 0;
const opensHalf = (s: VpState, sim: SimState) => (quarterOf(s, sim) - 1) % T.quartersPerHalf === 0;

/** Final evaluations, divisions with no director and none on the way, and annual planning: the quarter's first week. */
function firstDrafts(s: VpState, sim: SimState): Draft[] {
  const first: Draft[] = [];
  for (const id of s.heldEvaluations) {
    if (sim.people[id]?.status !== 'active') continue;
    first.push({ kind: 'finalEvaluation', personId: id, divisionId: sim.people[id]?.teamId ?? undefined, title: `Final evaluation: ${name(sim, id)}`, text: `${name(sim, id)} is on an improvement plan, and their division is still struggling under them. A third low rating ends the plan. It's your call.`, choices: CHOICES.finalEvaluation });
  }
  for (const g of s.divisionIds) {
    if (sim.teams[g] && leaderOf(sim, g) === null && s.arriving[g] === undefined) first.push({ kind: 'newDirector', divisionId: g, title: `${divisionName(sim, g)} needs a director`, text: `${divisionName(sim, g)} has no director. Who leads it now?`, choices: CHOICES.newDirector });
  }
  // @spec VP-MOMENT-006
  for (const id of restlessLeaders(sim, s.divisionIds.map((g) => (sim.teams[g] ? leaderOf(sim, g) : null)))) {
    s.learnedWants[id] = true;
    first.push({ kind: 'stay', personId: id, divisionId: sim.people[id]!.teamId ?? undefined, ...stayDraft(sim, id) });
  }
  if (opensYear(s, sim)) {
    const planned = plannedHeads(s, sim);
    const peer = s.peerIds.find((id) => sim.people[id]?.status === 'active');
    const theirs = peer ? `, and ${name(sim, peer)} has a priority that needs people too` : '';
    // @spec VP-ASK-001
    const asks = yearAsks(s, sim);
    const total = asks.reduce((n, a) => n + a.size, 0);
    const asked = total ? ` Your directors ask for ${total} between them.` : '';
    // @spec VP-BUDGET-006
    // The year that is ending is still on the level: what the last planning won is where this one starts.
    const last = s.year ? `Last year's planning gave the function ${plural(s.year.given, 'head', 'heads')}${s.year.askedMore ? ', after you asked for more than the plan needed' : ''}. ` : '';
    first.push({ kind: 'planning', planned, asks, ...(peer && { personId: peer }), title: 'Annual planning', text: `${last}The leadership team divides next year's budget. Your plan needs ${plural(planned, 'new head', 'new heads')}${theirs}.${asked}`, choices: CHOICES.planning });
  }
  return first;
}

/** How the most recent company priority with a result went, as the next one's card opens; empty before there is one. */
// @spec VP-PRIO-011
function lastPriority(s: VpState, sim: SimState): string {
  const r = s.priorityResults.at(-1);
  if (!r) return '';
  const what = r.landed ? 'landed' : r.late ? 'shipped too late to land' : 'failed';
  const lead = r.leadId ? sim.people[r.leadId] : undefined;
  const project = sim.projects[r.projectId]?.name;
  return `The last company priority${project ? `, ${project},` : ''} ${what}${lead ? ` under ${lead.name}` : ''}. `;
}

/** The half's company priority, the company's cuts, a leadership dispute or else a peer's ask, and directors at odds, in that order. */
function laterDrafts(s: VpState, sim: SimState, asks: readonly Ask[]): Draft[] {
  const drafts: Draft[] = [];
  if (opensHalf(s, sim) && !s.priority) {
    const choices = [...led(s, sim).map((g) => ({ id: `one:${g}`, label: `Give it to ${name(sim, leaderOf(sim, g)!)}, ${divisionName(sim, g)}` })), ...CHOICES.priority];
    // @spec VP-PRIO-001
    // Named as the moment is made, so the card says what the CEO asks for and by when before the player places it.
    const t = T.priority;
    const weeks = randomInt(s, t.deadline);
    // Work a director offers to take on at annual planning is not the priority's name either.
    const offered = asks.flatMap((a) => (a.project ? [a.project] : []));
    const named = { name: unusedName(s, NAMES.programmes, [...projectNames(sim), ...offered]), weeks, scope: prioritySize(s, sim, weeks, weeks * randomInt(s, t.scopePerWeek)), stake: randomInt(s, t.stake) };
    const priority = { ...named, ...drawLead(s, sim, priorityFit(s, sim, named)) };
    const due = quarterOf(s, { ...sim, week: sim.week + weeks });
    drafts.push({ kind: 'priority', priority, title: 'The company priority', text: `${lastPriority(s, sim)}Your CEO names what the company needs from your function this half: ${priority.name}, due by the end of quarter ${due}. Landing it on time raises your standing and your CEO's trust; missing it costs both.`, choices });
  }
  // @spec VP-CUT-001
  if (!s.cut.asked && quarterOf(s, sim) >= T.cuts.fromQuarter && random(s) < T.cuts.chance) {
    s.cut.asked = true;
    const total = s.divisionIds.reduce((n, g) => n + (sim.teams[g]?.aggregate?.headcount ?? 0), 0);
    const share = T.cuts.share[0] + random(s) * (T.cuts.share[1] - T.cuts.share[0]);
    const asked = Math.max(1, Math.round(total * share));
    // @spec VP-PEER-006
    const { kept, broken } = callIn(s, sim, 'cut');
    const heads = Math.max(1, asked - Math.round(asked * T.peerAsk.cutShare * Math.min(2, kept.length)));
    const taken = kept.length ? ` ${kept.join(' and ')} ${kept.length === 1 ? 'takes' : 'take'} ${asked - heads} of them, as agreed: ${heads} ${heads === 1 ? 'is' : 'are'} left.` : '';
    const not = broken.length ? ` ${broken.join(' and ')} owed you a part of it, and ${broken.length === 1 ? 'looks' : 'look'} away.` : '';
    drafts.push({ kind: 'cuts', heads, title: 'The company asks for cuts', text: `The budget has turned. Your CEO needs the function to lose ${plural(asked, 'head', 'heads')} this quarter.${taken}${not}`, choices: CHOICES.cuts });
  }
  // @spec VP-LT-001
  const peers = s.peerIds.filter((id) => sim.people[id]?.status === 'active');
  if (peers.length && (s.lastDispute === null || sim.week - s.lastDispute > T.weeksPerQuarter) && random(s) < T.dispute.chance) {
    // @spec VP-LT-004
    // Not the same peer twice running while another is there to disagree, and the subject moves on each time.
    const others = peers.filter((id) => id !== s.lastDisputePeer);
    const peer = pick(s, others.length ? others : peers);
    s.lastDispute = sim.week;
    s.lastDisputePeer = peer;
    const subject = DISPUTE_SUBJECTS[(s.disputes = (s.disputes ?? 0) + 1) % DISPUTE_SUBJECTS.length]!;
    // @spec VP-LT-003
    const who = name(sim, peer);
    // @spec VP-LT-005
    const payer = s.divisionIds.filter((g) => sim.teams[g]?.aggregate && sim.week - (s.tradePaid?.[g] ?? -T.dispute.tradeEvery) >= T.dispute.tradeEvery).sort((x, y) => sim.teams[x]!.aggregate!.stress - sim.teams[y]!.aggregate!.stress || (x < y ? -1 : 1))[0];
    const choices = [
      { id: 'company', label: `Settle it on what the company needs: your CEO backs you, and ${who} loses the point` },
      { id: 'function', label: 'Side with your function: your directors back you, and your peers notice' },
      // The player met a trade that rests on trust at the director; here the label leaves the condition to them (VP-LT-005).
      ...(payer ? [{ id: 'trade', label: `Broker a trade with ${who}: ${divisionName(sim, payer)} takes on part of their work, gets busier, and its projects slow` }] : []),
    ];
    drafts.push({ kind: 'dispute', personId: peer, ...(payer && { divisionId: payer }), title: `${who} disagrees`, text: `At the leadership meeting, ${who} and you want different things ${subject}. Left alone, your CEO settles it without you: both of them trust you less for it.`, choices });
  }
  // @spec VP-PEER-001
  const lend = drafts.some((d) => d.kind === 'dispute') ? null : drawPeerAsk(s, sim);
  if (lend) drafts.push(lend);
  const leaving = leavingDraft(s, sim);
  if (leaving) drafts.push(leaving);
  // @spec VP-ODDS-001
  const busy = led(s, sim).filter((g) => Object.values(sim.projects).some((p) => p.teamId === g && p.status === 'active'));
  if (busy.length >= 2 && (!s.lastOdds || sim.week - s.lastOdds.week > T.weeksPerQuarter) && random(s) < T.odds.chance) {
    const pairs = busy.flatMap((x, i) => busy.slice(i + 1).map((y) => [x, y] as const));
    // The same two with the same words is one argument on repeat: no card rather than that.
    const next = pairs.find((p) => p.join('+') !== s.lastOdds?.pair);
    if (next) {
      const [a, b] = next;
      s.lastOdds = { week: sim.week, pair: `${a}+${b}` };
      drafts.push({ kind: 'odds', divisionId: a, personId: leaderOf(sim, a)!, otherId: leaderOf(sim, b)!, title: 'Two directors at odds', text: `${name(sim, leaderOf(sim, a)!)} and ${name(sim, leaderOf(sim, b)!)} both say the shared work is the other's to carry.`, choices: CHOICES.odds });
    }
  }
  return drafts;
}

/**
 * The division most at risk of losing people, when its risk has held at moderate or worse for the last two quarters
 * and was not raised the quarter before, brought by its director.
 */
// @spec VP-LEAVE-001
function leavingDraft(s: VpState, sim: SimState): Draft | null {
  const held = led(s, sim).filter((g) => {
    const seen = s.riskSeen?.[g] ?? [];
    const raised = s.leavingRaised?.[g];
    return seen.length >= 2 && seen.every((r) => band(r) >= 2) && band(sim.teams[g]!.aggregate!.attritionRisk) >= 2 && (raised === undefined || sim.week - raised > T.weeksPerQuarter);
  });
  const g = held.sort((a, b) => sim.teams[b]!.aggregate!.attritionRisk - sim.teams[a]!.aggregate!.attritionRisk || (a < b ? -1 : 1))[0];
  if (!g) return null;
  (s.leavingRaised ??= {})[g] = sim.week;
  const a = sim.teams[g]!.aggregate!;
  const lead = leaderOf(sim, g)!;
  const division = divisionName(sim, g);
  const why = attritionDriver(a.motivation, a.stress) === 'stress' ? 'Mostly it’s the strain.' : 'Mostly it’s motivation, not workload.';
  return {
    kind: 'leaving',
    divisionId: g,
    personId: lead,
    title: `People in ${division} are looking around`,
    text: `${name(sim, lead)} comes to you: people in ${division} have been looking around for two quarters now, and some will go if nothing changes. ${why}`,
    choices: [
      { id: 'listen', label: `Sit down with ${name(sim, lead)} and ${division}’s people about what would keep them` },
      { id: 'ease', label: `Take work off ${division}: its people get room, and its projects slow` },
      { id: 'leave', label: `Leave it with ${name(sim, lead)}` },
    ],
  };
}

/** What each answer to a division losing people does: lift its heart, ease its load, or nothing. */
// @spec VP-LEAVE-002
function chooseLeaving({ sim0, m, choiceId, log }: Ctx): Handled {
  const t = T.leaving;
  const g = m.divisionId!;
  const lead = m.personId!;
  if (choiceId === 'listen') {
    return { ok: true, sim: apply(sim0, [value('team', g, 'motivation', t.motivation, 'vp.leaving'), value('person', lead, 'trust', t.trust, 'vp.leaving'), player('stress', t.energy, 'vp.leaving')], log), reaction: `You sit down with ${name(sim0, lead)} and their people, and hear what would keep them. It takes your evenings.` };
  }
  if (choiceId === 'ease') {
    const slowed = Object.values(sim0.projects).filter((p) => p.status === 'active' && p.teamId === g).map((p) => value('project', p.id, 'progress', -Math.min(p.progress, Math.round(p.scope * t.slow)), 'vp.leaving'));
    return { ok: true, sim: apply(sim0, [value('team', g, 'stress', -t.stress, 'vp.leaving'), ...slowed], log), reaction: `You take work off ${divisionName(sim0, g)}. Its people get room to breathe, and its dates move.` };
  }
  return { ok: true, sim: sim0, reaction: `${name(sim0, lead)} says they'll handle it.` };
}

/** The all-hands, which closes the quarter, with what the quarter held. */
// @spec VP-HANDS-001
function allHandsDraft(s: VpState, sim: SimState): Draft {
  return { kind: 'allHands', title: 'The all-hands', text: allHandsText(s, sim), choices: CHOICES.allHands };
}

/** Whether the quarter beginning holds an all-hands: hard news not yet told, cuts, or a choice of whose work to name. */
// @spec VP-HANDS-008
const holdsAllHands = (s: VpState, sim: SimState, drafts: Draft[]) => untoldNews(s, sim, drafts.some((d) => d.kind === 'cuts')) !== null || shippedLastQuarter(s, sim).length >= 2;

/** Makes the quarter's moments, in the order they play. */
// @spec VP-MOMENT-001, VP-MOMENT-002, VP-PLAN-003, VP-PRIO-001, VP-GOAL-001
export function beginQuarter(level: VpState, sim: SimState): VpState {
  const s = structuredClone(level);
  // A review period begins with this quarter: its goals.
  if ((sim.week - s.startWeek) % (T.reviewEveryQuarters * T.weeksPerQuarter) === 0) setGoals(s, sim);
  delete s.peersTold;
  // In this order: the level's generator is drawn on along the way, so the order is part of the run.
  const first = firstDrafts(s, sim);
  const later = laterDrafts(s, sim, first.flatMap((d) => d.asks ?? []));
  delete s.named;
  delete s.cameBack;
  delete s.routineHands;
  const rest = later.slice(0, Math.max(0, T.momentCap - first.length - 1));
  s.handsHeld = holdsAllHands(s, sim, [...first, ...rest]);
  s.moments = placeMoments(first, rest, s.handsHeld ? allHandsDraft(s, sim) : null).map((d) => ({ ...d, id: `vm${++s.counters.moment}`, status: 'open' }));
  s.quarterStart = snapshotQuarter(s, sim);
  return s;
}

const value = (kind: 'person' | 'team' | 'project', id: string, field: string, amount: number, actionId: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: { kind: 'action', actionId } });
const player = (field: 'stress' | 'reputation', amount: number, actionId: string): Effect => ({ type: 'value', target: { kind: 'player' }, field, amount, cause: { kind: 'action', actionId } });
const apply = (sim: SimState, effects: Effect[], log: ChangeLogEntry[]) => applyLogged(sim, effects, log, 'VP moment');

/** Spreads the year's heads over its four quarters, as evenly as whole heads allow, earliest quarters first. */
// @spec VP-BUDGET-005
export function spreadYear(heads: number): number[] {
  const n = T.quartersPerYear;
  return Array.from({ length: n }, (_, i) => Math.floor(heads / n) + (i < heads % n ? 1 : 0));
}

type Ctx = { s: VpState; sim0: SimState; m: VpMoment; choiceId: string; log: ChangeLogEntry[] };
/** `further` when the moment has a second part still to answer. */
type Handled = Result<{ sim: SimState; reaction: string; further?: true }>;

function chooseFinalEvaluation({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const lead = m.personId!;
  return finalEvaluation(s, sim0, lead, choiceId, { oneMore: `${name(sim0, lead)} has one more period to turn it around.`, letGo: `${name(sim0, lead)} leaves. Their division needs a new director.` }, 'vp.finalEvaluation', log);
}

function chooseNewDirector({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const g = m.divisionId!;
  const promote = (now: SimState) => generateDirector(s, now, { skill: randomInt(s, T.newDirector.promotedSkill), trust: T.newDirector.promotedTrust });
  const r = newLeader(s, sim0, g, choiceId, { promote, promoteSkill: T.newDirector.promoteSkill, actionId: 'vp.newDirector' }, log);
  const reaction = r.promoted ? `${r.promoted.name}, one of ${divisionName(r.sim, g)}'s senior managers, steps up to lead it.` : `You start a search. ${divisionName(sim0, g)} waits a quarter for its new director.`;
  return { ok: true, sim: r.sim, reaction };
}

/** Sets the year's headcount by how the player argued for it. */
// @spec VP-BUDGET-002, VP-BUDGET-003, VP-BUDGET-004
function choosePlanning(ctx: Ctx): Handled {
  const { s, sim0, m, choiceId, log } = ctx;
  if (m.heads !== undefined) return chooseYear(ctx);
  const p = T.planning;
  const planned = m.planned ?? plannedHeads(s, sim0);
  const effects: Effect[] = [];
  let given = planned;
  let reaction = 'The plan holds. The heads arrive over the year.';
  if (choiceId === 'plan' && s.habits.firstTeam === 'function') given += p.functionFirst;
  if (choiceId === 'more') {
    if ((sim0.people[s.ceoId]?.trust ?? 0) >= p.moreAt) given += p.more;
    for (const peer of s.peerIds) if (sim0.people[peer]?.status === 'active') effects.push(value('person', peer, 'trust', -p.morePeerTrust, 'vp.planning'));
    reaction = 'You argue for more. The peers notice what it leaves them.';
  }
  if (choiceId === 'give' && m.personId) {
    given = Math.max(0, given - p.give);
    effects.push(value('person', m.personId, 'trust', p.givePeerTrust, 'vp.planning'), value('person', s.ceoId, 'trust', p.giveCeoTrust, 'vp.planning'));
    reaction = `${name(sim0, m.personId)} gets the people their priority needs. Your CEO saw who offered.`;
  }
  // @spec VP-PEER-006
  const backing = callIn(s, sim0, 'heads');
  given += T.peerAsk.heads * backing.kept.length;
  effects.push(...backing.effects);
  if (backing.kept.length) reaction += ` ${backing.kept.join(' and ')} ${backing.kept.length === 1 ? 'backs' : 'back'} you, as agreed: ${T.peerAsk.heads * backing.kept.length} more heads.`;
  if (backing.broken.length) reaction += ` ${backing.broken.join(' and ')} owed you their backing, and ${backing.broken.length === 1 ? 'says' : 'say'} nothing.`;
  s.year = { quarter: quarterOf(s, sim0), given, arrived: 0, due: spreadYear(given), askedMore: choiceId === 'more' };
  const asks = yearStanding(sim0, m);
  if (!asks.length) return { ok: true, sim: apply(sim0, effects, log), reaction };
  // Heads enough for every ask leave nothing to choose.
  if (asks.reduce((n, a) => n + a.size, 0) <= given) return { ok: true, sim: apply(sim0, [...effects, ...backYear(s, sim0, asks, asks, true)], log), reaction: `${reaction} There are enough for every director who asked.` };
  m.heads = given;
  return { ok: true, sim: apply(sim0, effects, log), reaction: `${reaction} It comes to ${given}, and your directors asked for more.`, further: true };
}

/** Who the year's heads go to: the directors backed, or whichever division is most strained as they come. */
// @spec VP-ASK-003, VP-ASK-004
function chooseYear({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const asks = yearStanding(sim0, m);
  const picked = choiceId.startsWith('back:') ? new Set(choiceId.slice('back:'.length).split('+')) : new Set<string>();
  const backed = asks.filter((a) => picked.has(a.groupId));
  const sim = apply(sim0, backYear(s, sim0, asks, backed), log);
  const who = backed.map((a) => name(sim0, a.leadId)).join(' and ');
  const refused = asks.filter((a) => !backed.includes(a)).map((a) => name(sim0, a.leadId)).join(' and ');
  return { ok: true, sim, reaction: backed.length ? `${who} can plan on it.${refused ? ` ${refused} ${asks.length - backed.length > 1 ? 'hear' : 'hears'} no.` : ''}` : 'The heads will go wherever the strain is highest. Everyone who asked hears no.' };
}

/** Starts the half's company priority on one division or spread across them, or pushes back. */
// @spec VP-PRIO-002, VP-PRIO-003
function choosePriority({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const t = T.priority;
  if (choiceId === 'push') {
    const strained = s.divisionIds.some((g) => sim0.teams[g] && band(sim0.teams[g].aggregate!.stress) >= 3);
    const sim = strained ? sim0 : apply(sim0, [value('person', s.ceoId, 'trust', -t.pushTrust, 'vp.priority')], log);
    const passed = m.priority ? apply(sim, priorityPeople(sim, m.priority, null), log) : sim;
    return { ok: true, sim: passed, reaction: strained ? 'Your CEO looks at how stretched the function is, and agrees.' : 'Your CEO hears you out, and is not pleased.' };
  }
  const one = choiceId.startsWith('one:') ? choiceId.slice('one:'.length) : null;
  // A division without a director can still carry the work; only naming one asks a director to own it.
  const divisions = s.divisionIds.filter((x) => sim0.teams[x]);
  const g = one ?? [...divisions].sort((x, y) => sim0.teams[x]!.aggregate!.stress - sim0.teams[y]!.aggregate!.stress)[0];
  if (!g || !divisions.includes(g)) return { ok: false, error: `${String(g)} is not one of your divisions` };
  // A moment made before the priority was named on its card draws it now, as it always did.
  const named: NonNullable<VpMoment['priority']> = m.priority ?? (() => {
    const weeks = randomInt(s, t.deadline);
    return { name: unusedName(s, NAMES.programmes, projectNames(sim0)), weeks, scope: weeks * randomInt(s, t.scopePerWeek), stake: randomInt(s, t.stake) };
  })();
  const { weeks, scope, stake } = named;
  const projectId = nextId(s, 'project', 'pp', sim0.projects);
  const effects: Effect[] = [{ type: 'startProject', project: { id: projectId, name: named.name, teamId: g, scope, risk: 30, techDebt: 20, deadlineWeek: sim0.week + weeks }, cause: { kind: 'action', actionId: 'vp.priority' } }];
  const leadId = one ? leaderOf(sim0, g) : null;
  const again = leadId !== null && leadId === s.lastPriorityLead;
  if (one) effects.push(value('team', g, 'stress', t.oneStress + (again ? T.lead.againStress : 0), 'vp.priority'));
  effects.push(...priorityPeople(sim0, named, leadId));
  const sim = apply(sim0, effects, log);
  s.priority = { projectId, divisionId: g, stake, week: sim0.week, spreadSlow: one ? 0 : Math.round((scope / weeks) * T.weeksPerQuarter * t.spreadShare), ...(leadId && { led: true as const }), ...(named.championId && { championId: named.championId }) };
  if (leadId) s.lastPriorityLead = leadId;
  else delete s.lastPriorityLead;
  if (!leadId) return { ok: true, sim, reaction: 'Every division takes a piece of it.' };
  const wanted = named.championId && named.championId !== leadId && sim0.people[named.championId]?.status === 'active' ? ` ${name(sim0, named.championId)}, who wanted it, hears who got it.` : '';
  return { ok: true, sim, reaction: `${name(sim0, leadId)} takes ${named.name}${named.championId === leadId ? ', glad of it' : ''}, and ${divisionName(sim, g)} feels the weight.${wanted}` };
}

/** Each division's share of the heads cut, by headcount, the largest remainders taking what is left. */
function shares(s: VpState, sim: SimState, heads: number): Record<string, number> {
  const ds = s.divisionIds.filter((g) => sim.teams[g]);
  const total = ds.reduce((n, g) => n + sim.teams[g]!.aggregate!.headcount, 0) || 1;
  const exact = ds.map((g) => ({ g, x: (heads * sim.teams[g]!.aggregate!.headcount) / total }));
  const out: Record<string, number> = Object.fromEntries(exact.map(({ g, x }) => [g, Math.floor(x)]));
  let left = heads - Object.values(out).reduce((a, b) => a + b, 0);
  for (const { g } of [...exact].sort((a, b) => b.x - Math.floor(b.x) - (a.x - Math.floor(a.x)) || (a.g < b.g ? -1 : 1))) if (left-- > 0) out[g]! += 1;
  return out;
}

/** The effects of losing heads from divisions by share, each wave lowering motivation and raising attrition risk. */
export function cutEffects(s: VpState, sim: SimState, heads: number, motivation: number, risk: number): Effect[] {
  const effects: Effect[] = [];
  for (const [g, n] of Object.entries(shares(s, sim, heads))) {
    const a = sim.teams[g]!.aggregate!;
    if (n > 0) effects.push(value('team', g, 'headcount', -Math.min(n, a.headcount), 'vp.cuts'));
    if (motivation) effects.push(value('team', g, 'motivation', -motivation, 'vp.cuts'));
    if (risk) effects.push(value('team', g, 'attritionRisk', risk, 'vp.cuts'));
  }
  return effects;
}

/** A single cut: whole projects of one division, furthest from done first, until its heads are covered, and its director's trust. */
function cutOnce(s: VpState, sim: SimState, heads: number, g: string): Effect[] {
  const a = sim.teams[g]!.aggregate!;
  const leadId = leaderOf(sim, g);
  const effects: Effect[] = givenUp(s, sim, g, heads).map((p) => ({ type: 'cancelProject', projectId: p.id, cause: { kind: 'action', actionId: 'vp.cuts' } }));
  effects.push(value('team', g, 'headcount', -Math.min(heads, a.headcount), 'vp.cuts'));
  if (leadId) effects.push({ type: 'value', target: { kind: 'person', id: leadId }, field: 'trust', amount: -T.cuts.givenTrust, cause: { kind: 'action', actionId: 'vp.cuts' }, historyNote: `Gave up ${plural(heads, 'person', 'people')} in the cut, so the others didn't have to` });
  for (const d of s.divisionIds) if (sim.teams[d]) effects.push(value('team', d, 'motivation', -T.cuts.onceMotivation, 'vp.cuts'));
  return effects;
}

/** Makes the company's cut: once, across every division, or the first of three waves. */
// @spec VP-CUT-002, VP-CUT-003, VP-CUT-004, VP-CUT-005
export function makeCut(s: VpState, sim0: SimState, heads: number, how: string, log: ChangeLogEntry[]): SimState {
  const c = T.cuts;
  let effects: Effect[];
  let now = heads;
  const from = how.startsWith('once:') ? how.slice('once:'.length) : null;
  if (from && sim0.teams[from]) effects = cutOnce(s, sim0, heads, from);
  else if (how === 'waves') {
    now = Math.round(heads / 3);
    const later = heads - now;
    s.cut.waves = [Math.ceil(later / 2), Math.floor(later / 2)];
    effects = cutEffects(s, sim0, now, c.waveMotivation, c.waveRisk);
  } else {
    effects = cutEffects(s, sim0, heads, c.acrossMotivation, 0);
    for (const p of Object.values(sim0.projects)) if (p.status === 'active' && s.divisionIds.includes(p.teamId)) effects.push(value('project', p.id, 'progress', -Math.min(p.progress, Math.round(p.scope * c.acrossSlow)), 'vp.cuts'));
  }
  const sim = apply(sim0, effects, log);
  const divisions: Record<string, number> = {};
  for (const e of effects) if (e.type === 'value' && e.target.kind === 'team' && e.field === 'headcount') divisions[e.target.id] = (divisions[e.target.id] ?? 0) - e.amount;
  s.cutHeads.push({ week: sim0.week, count: now, divisions });
  // Heads cut are not attrition: remember the divisions as they are now.
  s.knownRatings = knownRatings(s.divisionIds, sim);
  return sim;
}

function chooseCuts({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const sim = makeCut(s, sim0, m.heads ?? 0, choiceId, log);
  if (choiceId.startsWith('once:')) {
    const g = choiceId.slice('once:'.length);
    const leadId = leaderOf(sim0, g);
    return { ok: true, sim, reaction: `You cut once, and say why.${leadId ? ` ${name(sim0, leadId)} tells ${divisionName(sim0, g)} themselves.` : ''} It hurts, and then it is over.` };
  }
  const reaction = { across: 'Every division loses people. Every project slows.', waves: 'The first wave goes. Everyone wonders who is next.' }[choiceId] ?? '';
  return { ok: true, sim, reaction };
}

/** Settles a leadership dispute on the company's needs, for the function, or by a trade. */
// @spec VP-LT-002
function chooseDispute({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const d = T.dispute;
  const peer = m.personId!;
  if (choiceId === 'company') return { ok: true, sim: apply(sim0, [value('person', s.ceoId, 'trust', d.ceoTrust, 'vp.dispute'), value('person', peer, 'trust', -d.loserTrust, 'vp.dispute')], log), reaction: `You settle it on what the company needs. Your CEO nods; ${name(sim0, peer)} loses the point, and trusts you a little less for it.` };
  if (choiceId === 'function') {
    const leads = led(s, sim0).map((g) => leaderOf(sim0, g)!);
    const effects = [...leads.map((id) => value('person', id, 'trust', d.functionTrust, 'vp.dispute')), ...s.peerIds.filter((id) => sim0.people[id]?.status === 'active').map((id) => value('person', id, 'trust', -d.peersTrust, 'vp.dispute'))];
    return { ok: true, sim: apply(sim0, effects, log), reaction: 'Your directors hear you fought for them. Your peers hear it too, and trust you less for it.' };
  }
  if (choiceId === 'waited') return { ok: true, sim: apply(sim0, [value('person', s.ceoId, 'trust', -d.waitCeo, 'vp.dispute'), value('person', peer, 'trust', -d.waitTrust, 'vp.dispute')], log), reaction: '' };
  const works = (sim0.people[peer]?.trust ?? 0) >= (s.habits.firstTeam === 'leadership' ? d.tradeAtFirst : d.tradeAt);
  const payer = works && m.divisionId && sim0.teams[m.divisionId] ? m.divisionId : undefined;
  const effects = [value('person', peer, 'trust', works ? d.tradeTrust : -d.tradeTrust, 'vp.dispute'), player('stress', d.tradeEnergy, 'vp.dispute')];
  if (payer) {
    s.tradePaid = { ...s.tradePaid, [payer]: sim0.week };
    effects.push(value('team', payer, 'stress', d.tradeStress, 'vp.dispute'));
    for (const p of Object.values(sim0.projects)) if (p.status === 'active' && p.teamId === payer) effects.push(value('project', p.id, 'progress', -Math.min(p.progress, Math.round(p.scope * d.tradeSlow)), 'vp.dispute'));
  }
  return { ok: true, sim: apply(sim0, effects, log), reaction: works ? `You and ${name(sim0, peer)} find a trade.${payer ? ` ${divisionName(sim0, payer)} picks up its part of it, and its own work waits.` : ''}` : `${name(sim0, peer)} doesn't trust you enough to trade, and hears it as a no.` };
}

/** A peer's ask: people lent for something or nothing, or refused. */
// @spec VP-PEER-004
function choosePeerAsk({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const r = answerPeerAsk(s, sim0, m, choiceId);
  return { ok: true, sim: apply(sim0, r.effects, log), reaction: r.reaction };
}

/** Two directors at odds: settled together, decided by the player, or left. */
// @spec VP-ODDS-001
function chooseOdds({ sim0, m, choiceId, log }: Ctx): Handled {
  const o = T.odds;
  const [a, b] = [m.personId!, m.otherId!];
  if (choiceId === 'together') {
    const grow = [a, b].every((id) => band(sim0.people[id]?.skill ?? 0) >= 1);
    return { ok: true, sim: apply(sim0, grow ? [value('person', a, 'skill', o.growth, 'vp.odds'), value('person', b, 'skill', o.growth, 'vp.odds')] : [], log), reaction: grow ? 'They work it out between them, and both come out sharper.' : 'They try. It takes longer than it should.' };
  }
  if (choiceId === 'decide') return { ok: true, sim: apply(sim0, [value('person', b, 'trust', -o.trust, 'vp.odds')], log), reaction: `You decide. ${name(sim0, b)} takes it badly.` };
  const both = new Set([sim0.people[a]?.teamId, sim0.people[b]?.teamId]);
  const effects = Object.values(sim0.projects).filter((p) => p.status === 'active' && both.has(p.teamId)).map((p) => value('project', p.id, 'progress', -Math.min(p.progress, Math.round(p.scope * o.slow)), 'vp.odds'));
  return { ok: true, sim: apply(sim0, effects, log), reaction: 'Nobody carries the shared work, and both divisions slow.' };
}

/** What naming a division's work in front of everyone gives it and its director. */
// @spec VP-HANDS-006
function spotlightEffects(sim: SimState, g: string, cause: Cause): Effect[] {
  const lead = leaderOf(sim, g);
  const effects: Effect[] = [{ type: 'value', target: { kind: 'team', id: g }, field: 'motivation', amount: T.allHands.spotlightMotivation, cause }];
  if (lead) effects.push({ type: 'value', target: { kind: 'person', id: lead }, field: 'trust', amount: T.allHands.spotlightTrust, cause, historyNote: 'Saw their division’s work put in front of the whole function' });
  return effects;
}

/** The all-hands: the truth, a celebration, or a short one. */
// @spec VP-HANDS-002, VP-HANDS-003, VP-HANDS-004
function chooseAllHands({ s, sim0, choiceId, log }: Ctx): Handled {
  const h = T.allHands;
  const quarter = quarterOf(s, sim0);
  const divisions = s.divisionIds.filter((g) => sim0.teams[g]);
  if (choiceId === 'short') return { ok: true, sim: sim0, reaction: 'You keep it short. People go back to work.' };
  // @spec VP-HANDS-007
  if (choiceId === 'plain') {
    s.told = { what: 'truth', quarter };
    return { ok: true, sim: sim0, reaction: 'You thank the function for the quarter. Nobody is singled out, and nobody is passed over.' };
  }
  // @spec VP-HANDS-006
  if (choiceId.startsWith('spotlight:')) {
    const g = choiceId.slice('spotlight:'.length);
    s.told = { what: 'truth', quarter };
    s.named = g;
    const cause = { kind: 'action', actionId: 'vp.allHands' } as const;
    const effects = spotlightEffects(sim0, g, cause);
    for (const x of shippedLastQuarter(s, sim0)) {
      const other = x.divisionId === g ? null : leaderOf(sim0, x.divisionId);
      if (other) effects.push({ type: 'value', target: { kind: 'person', id: other }, field: 'motivation', amount: -h.spotlightOthers, cause, historyNote: 'Shipped too, and heard only another division named' });
    }
    return { ok: true, sim: apply(sim0, effects, log), reaction: `${divisionName(sim0, g)} hears its work named in front of everyone.` };
  }
  if (choiceId === 'celebrate') {
    s.told = { what: 'celebration', quarter };
    delete s.warned;
    return { ok: true, sim: apply(sim0, divisions.map((g) => value('team', g, 'motivation', h.celebrateMotivation, 'vp.allHands')), log), reaction: 'The room cheers the wins.' };
  }
  const hard = untoldNews(s, sim0) !== null;
  s.told = { what: 'truth', quarter };
  // One telling waits to be borne out; a later one in the same year does not replace it.
  if (!s.warned || yearOf(s.warned.quarter) !== yearOf(quarter)) s.warned = { quarter };
  return { ok: true, sim: apply(sim0, hard ? divisions.map((g) => value('team', g, 'motivation', h.truthMotivation, 'vp.allHands')) : [], log), reaction: hard ? 'You tell them what is hard. They trust the plan more for it.' : 'You tell them how things stand. No surprises.' };
}

/** A stay conversation: keep the director by giving them what they want, or wish them well. */
// @spec VP-MOMENT-007
function chooseStay({ sim0, m, choiceId, log }: Ctx): Handled {
  const r = stayAnswer(sim0, m.personId!, choiceId, T.stay, 'vp.stay');
  return { ok: true, sim: apply(sim0, r.effects, log), reaction: r.reaction };
}

const HANDLERS: Record<VpMoment['kind'], (ctx: Ctx) => Handled> = {
  finalEvaluation: chooseFinalEvaluation,
  newDirector: chooseNewDirector,
  planning: choosePlanning,
  priority: choosePriority,
  cuts: chooseCuts,
  dispute: chooseDispute,
  odds: chooseOdds,
  leaving: chooseLeaving,
  peerAsk: choosePeerAsk,
  allHands: chooseAllHands,
  stay: chooseStay,
};

/** What a moment offers as things stand now. */
export function offeredNow(s: VpState, sim: SimState, m: VpMoment): { id: string; label: string }[] {
  switch (m.kind) {
    case 'allHands':
      return allHandsChoices(s, sim);
    case 'cuts':
      return cutChoices(s, sim, m);
    case 'planning':
      return planningChoices(sim, m);
    case 'priority':
      return priorityChoices(s, sim, m);
    default:
      return m.choices;
  }
}

/** Applies the player's choice for one of the quarter's open moments, and reveals the wants of the people in it. */
// @spec VP-MOMENT-003, VP-VIS-001, VP-VIS-003, VP-PLAN-003
export function chooseVp(level: VpState, sim0: SimState, momentId: string, choiceId: string): Choose {
  const s = structuredClone(level);
  const m = s.moments.find((x) => x.id === momentId);
  if (m?.status !== 'open') return { ok: false, error: `moment ${momentId} is not open` };
  const offered = offeredNow(s, sim0, m);
  if (!offered.some((c) => c.id === choiceId)) return { ok: false, error: `${choiceId} is not a choice in ${m.title}` };
  const log: ChangeLogEntry[] = [];
  const handled = HANDLERS[m.kind]({ s, sim0, m, choiceId, log });
  if (!handled.ok) return handled;
  // Arguing for the year's heads leaves who they go to still to answer.
  if (!handled.further) m.status = 'answered';
  // @spec VP-HANDS-010
  if (m.kind === 'allHands') s.lastHands = { choice: choiceId, quarter: quarterOf(s, sim0), ...(choiceId.startsWith('spotlight:') && { divisionId: choiceId.slice('spotlight:'.length) }) };
  for (const id of [m.personId, m.otherId]) if (id) s.learnedWants[id] = true;
  // Heads moved or added by a choice are not lost to attrition: remember the divisions as they are now.
  s.knownRatings = knownRatings(s.divisionIds, handled.sim);
  return { ok: true, level: s, sim: handled.sim, log, reaction: handled.reaction };
}

/** What letting each kind of moment wait means: the choice it is answered with, if any. */
const WAITED: Partial<Record<VpMoment['kind'], string>> = { finalEvaluation: 'oneMore', planning: 'plan', priority: 'spread', cuts: 'across', allHands: 'short', dispute: 'waited', peerAsk: 'refuse' };

/** Closes the quarter's unanswered moments as waited, answering each kind that has one with what waiting means. */
// @spec VP-MOMENT-004
export function waitMoments(s: VpState, sim0: SimState, log: ChangeLogEntry[]): SimState {
  let sim = sim0;
  for (const m of s.moments) {
    if (m.status !== 'open') continue;
    const choiceId = WAITED[m.kind];
    if (choiceId) {
      // Heads argued for but given to nobody go to whoever is most strained, as they come.
      let handled = HANDLERS[m.kind]({ s, sim0: sim, m, choiceId: m.heads !== undefined && m.kind === 'planning' ? 'strain' : choiceId, log });
      if (handled.ok && handled.further) {
        sim = handled.sim;
        handled = HANDLERS[m.kind]({ s, sim0: sim, m, choiceId: 'strain', log });
      }
      if (handled.ok) sim = handled.sim;
    }
    m.status = 'waited';
  }
  return sim;
}
