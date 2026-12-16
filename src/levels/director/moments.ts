import { band, NAMES } from '../line-manager';
import {
  addTeam,
  applyEffects,
  behindScheduleProjects,
  closeTeam,
  moveHeads,
  overdueProjects,
  PERFORMANCE_LEVELS,
  percentDone,
  shown,
  type ChangeLogEntry,
  type Effect,
  type SimState,
} from '../../sim';
import { generateSeniorManager, leaderOf, nextId, pick, quarterOf, randomInt, unusedName } from './core';
import { farPastDate, finalEvaluation, newLeader, placeMoments, replanEffects, restlessLeaders, stayAnswer, stayDraft } from '../org';
import { quartersPlayed, remember } from './review';
import { setGoals } from './goals';
import { snapshotQuarter } from './recap';
import { askBias, contested, coverable, drawAsks, promiseWords, shortOfPeople, standing } from './asks';
import { betFit, roomFor, REVIEW_CHOICES, creditsEarned, headcountChoices, holdsReview, reviewChoices, reviewText, troubledProjects } from './view';
import { DIRECTOR_TUNING as T } from './tuning';
import { betPeople, carryable, drawChampions } from './champions';
import type { Ask, Bet, BetOffer, DirectorMoment, DirectorState, TroubleKind } from './types';

type Result<X> = ({ ok: true } & X) | { ok: false; error: string };
type Choose = Result<{ level: DirectorState; sim: SimState; log: ChangeLogEntry[]; reaction: string }>;

const CHOICES: Record<Exclude<DirectorMoment['kind'], 'stay'> | 'orgSplit', { id: string; label: string }[]> = {
  finalEvaluation: [{ id: 'letGo', label: 'Let them go' }, { id: 'oneMore', label: 'Give them one more period' }],
  newSenior: [{ id: 'promote', label: 'Promote one of the group’s managers' }, { id: 'hire', label: 'Hire from outside' }],
  headcount: [],
  bets: [{ id: 'none', label: 'Fund none of them' }],
  surfaced: [{ id: 'coach', label: 'Coach them through it' }, { id: 'decide', label: 'Take it on yourself, up to your executive if it sits above them: it gets settled, at a cost in your energy and some of their trust' }, { id: 'replace', label: 'Replace them' }],
  trouble: [{ id: 'coach', label: 'Coach them through it' }, { id: 'decide', label: 'Take the decision yourself' }, { id: 'replace', label: 'Replace them' }],
  peerAsk: [{ id: 'agree', label: 'Agree: one of your groups gets busier, and it earns more of their trust than a trade' }, { id: 'negotiate', label: 'Negotiate a trade: the group takes on part of it, and it works only with a peer who trusts you' }, { id: 'refuse', label: 'Refuse: it costs their trust' }],
  orgDesign: [{ id: 'merge', label: 'Merge it into another group' }, { id: 'leave', label: 'Leave it as it is' }],
  orgSplit: [{ id: 'splitPromote', label: 'Split it, promoting one of its managers to lead the new group' }, { id: 'splitHire', label: 'Split it, hiring a senior manager for the new group' }, { id: 'leave', label: 'Leave it as it is' }],
  review: REVIEW_CHOICES,
};

const name = (sim: SimState, id: string) => sim.people[id]?.name ?? 'Someone';
const groupName = (sim: SimState, id: string) => sim.teams[id]?.name ?? 'A group';
const inTrouble = (sim: SimState) => new Set([...overdueProjects(sim), ...behindScheduleProjects(sim)].map((p) => p.id));

/** The heads the executive gives this quarter: more with their trust and the player's reputation. */
// @spec DIR-HEAD-001
export function headcountGiven(level: DirectorState, sim: SimState): number {
  const h = T.head;
  const trust = sim.people[level.executiveId]?.trust ?? 50;
  return Math.max(0, Math.min(h.max, Math.round(h.base + (trust - 50) * h.perTrust + (sim.player.reputation - 50) * h.perReputation)));
}

/** The groups' active projects in the player's organization, and how many are in trouble. */
function quarterHeld(level: DirectorState, sim: SimState) {
  const troubled = inTrouble(sim);
  const active = Object.values(sim.projects).filter((p) => p.status === 'active' && level.groupIds.includes(p.teamId));
  return { active, troubled: active.filter((p) => troubled.has(p.id)) };
}

function betOffers(level: DirectorState, sim: SimState, asks: readonly Ask[]): BetOffer[] {
  const b = T.bets;
  // Work a senior manager offers to take on at headcount planning is no bet's name either.
  const names = [...Object.values(sim.projects).map((p) => p.name), ...asks.flatMap((a) => (a.project ? [a.project] : []))];
  let targets: string[] = [];
  let peers: string[] = [];
  // @spec DIR-BET-001
  const newName = () => {
    const name = unusedName(level, NAMES.programmes, names);
    names.push(name);
    return name;
  };
  const nextPeer = () => {
    if (!peers.length) peers = [...level.peerIds];
    const id = pick(level, peers);
    peers = peers.filter((x) => x !== id);
    return id;
  };
  return Array.from({ length: randomInt(level, b.offers) }, () => ({
    id: `bo${++level.counters.bet}`,
    // @spec DIR-NAME-001
    name: newName(),
    ...(() => {
      const deadlineWeeks = randomInt(level, b.deadline);
      const full = deadlineWeeks * randomInt(level, b.scopePerWeek);
      // Sized for one group after another, so more than the largest could carry something.
      const room = roomFor(level, sim, deadlineWeeks);
      if (!targets.length) targets = Object.keys(room);
      const target = targets.length ? pick(level, targets) : '';
      targets = targets.filter((g) => g !== target);
      const sized = Math.round(((room[target] ?? 0) * randomInt(level, b.roomShare)) / 100);
      return { deadlineWeeks, scope: Math.min(full, Math.max(sized, deadlineWeeks * b.leastPerWeek)) };
    })(),
    landing: randomInt(level, b.landing),
    failing: randomInt(level, b.failing),
    peerId: level.peerIds.length ? nextPeer() : null,
  }));
}

type Draft = Omit<DirectorMoment, 'id' | 'week' | 'day' | 'time' | 'status'>;

/** Final evaluations, groups with no senior manager and none on the way, and the quarter's headcount: the quarter's first week. */
function firstDrafts(s: DirectorState, sim: SimState): Draft[] {
  const first: Draft[] = [];
  for (const id of s.heldEvaluations) {
    if (sim.people[id]?.status !== 'active') continue;
    first.push({ kind: 'finalEvaluation', personId: id, groupId: sim.people[id]?.teamId ?? undefined, title: `Final evaluation: ${name(sim, id)}`, text: `${name(sim, id)} is on an improvement plan, and their group is still struggling under them. A third low rating ends the plan. It's your call.`, choices: CHOICES.finalEvaluation });
  }
  for (const g of s.groupIds) {
    if (sim.teams[g] && leaderOf(sim, g) === null && s.arriving[g] === undefined) first.push({ kind: 'newSenior', groupId: g, title: `${groupName(sim, g)} needs a senior manager`, text: `${groupName(sim, g)} has no senior manager. Who leads it now?`, choices: CHOICES.newSenior });
  }
  // @spec DIR-MOMENT-008
  for (const id of restlessLeaders(sim, s.groupIds.map((g) => (sim.teams[g] ? leaderOf(sim, g) : null)))) {
    s.learnedWants[id] = true;
    first.push({ kind: 'stay', personId: id, groupId: sim.people[id]!.teamId ?? undefined, ...stayDraft(sim, id) });
  }
  // @spec DIR-HEAD-007
  // Twice a year, in the first quarter of each review period beside the bets, so heads can go behind a bet as it is
  // funded: two quarters' heads at once.
  if (Math.floor(quartersPlayed(s, sim)) % T.reviewEveryQuarters !== 0) return first;
  // @spec DIR-HEAD-009, DIR-HEAD-012
  const heads = headcountGiven(s, sim) * T.headcountEveryQuarters;
  const asks = drawAsks(s, sim, heads);
  if (!contested(asks, heads)) {
    if (asks.length) s.routineAsks = asks;
    return first;
  }
  const total = asks.reduce((n, x) => n + x.size, 0);
  first.push({ kind: 'headcount', heads, asks, title: 'Headcount for the half-year', text: `Your executive has ${heads} new ${heads === 1 ? 'head' : 'heads'} for your organization, for this quarter and the next. Your senior managers ask for ${total}. Those you back trust you more for it; those you don’t trust you a little less.`, choices: [] });
  return first;
}

/** Everyday frictions of running a group of teams; those marked above sit beyond what its senior manager can settle alone. */
export const DIRECTOR_ISSUES: readonly { text: string; above: boolean }[] = [
  { text: 'every team in the group runs planning its own way, so their work never lines up', above: false },
  { text: 'the group has been short of people for two quarters, and nobody above has done anything about it', above: true },
  { text: 'the on-call rota leans on the same few people week after week', above: false },
  { text: 'the group’s goals pull against another organization’s, and nobody has settled which comes first', above: true },
  { text: 'decisions made in the managers’ meeting never reach the engineers', above: false },
  { text: 'a reorganization keeps being rumoured, and nobody will confirm or deny it', above: true },
  { text: 'new managers in the group were promoted with nobody to show them the job', above: false },
  { text: 'promotions stall at the organization’s calibration with no feedback on why', above: true },
];

const ISSUE = 'everyday:';
/** The friction about a lasting shortage of people. */
const HEADCOUNT_ISSUE = DIRECTOR_ISSUES.findIndex((x) => x.text.startsWith('the group has been short of people'));
/** Whether a surfaced problem sits above the group's senior manager, out of their reach to settle. */
const aboveSenior = (issue: string | undefined) => !!issue?.startsWith(ISSUE) && DIRECTOR_ISSUES[Number(issue.slice(ISSUE.length))]!.above;

/** What a toured group's people raise, from the group as it is now: its most pressing trouble, else an everyday friction. */
// @spec DIR-MOMENT-010, DIR-MOMENT-024
// A trouble the group's senior manager brings this quarter, or brought last quarter and is resting, is passed over (`covered`).
function surfacedIssue(s: DirectorState, sim: SimState, g: string, troubled: ReadonlySet<string>, covered: ReadonlySet<TroubleKind> = new Set()): { key: string; text: string } {
  const slipping = Object.values(sim.projects)
    .filter((p) => p.teamId === g && p.status === 'active' && troubled.has(p.id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))[0];
  if (slipping && !covered.has('behind')) return { key: `slipping:${slipping.id}`, text: `${slipping.name} has been slipping for weeks, and nobody upstream seems to know` };
  const a = sim.teams[g]!.aggregate!;
  if (band(a.stress) >= 3 && !covered.has('stretched')) return { key: 'stress', text: 'the group is stretched across more work than it can carry' };
  if (band(a.attritionRisk) >= 2 && !covered.has('leaving')) return { key: 'attrition', text: 'people across the group have started looking around' };
  if (band(a.motivation) <= 1) return { key: 'motivation', text: 'nobody can say any more where the group is headed' };
  // @spec DIR-MOMENT-013
  // A shortage is only raised where there is one, and not by a group just given heads.
  const given = s.headsPlaced?.[g];
  const untrue = (k: number) => k === HEADCOUNT_ISSUE && ((given !== undefined && sim.week - given <= T.headcountIssueRestWeeks) || !shortOfPeople(s, sim, g));
  // One raised before and left unsettled comes back as itself.
  const record = s.issues?.[g] ?? {};
  const unsettled = Object.entries(record).find(([k, r]) => k.startsWith(ISSUE) && !r.settled && !untrue(Number(k.slice(ISSUE.length))))?.[0];
  if (unsettled) return { key: unsettled, text: DIRECTOR_ISSUES[Number(unsettled.slice(ISSUE.length))]!.text };
  let i = (Math.floor(sim.week / T.weeksPerQuarter) + Math.max(0, s.groupIds.indexOf(g))) % DIRECTOR_ISSUES.length;
  // A friction the group had settled lately rests too.
  const rests = (k: number) => untrue(k) || (record[`${ISSUE}${k}`]?.settled === true && sim.week - record[`${ISSUE}${k}`]!.week < T.tourSettledWeeks);
  for (let n = 0; n < DIRECTOR_ISSUES.length && rests(i); n++) i = (i + 1) % DIRECTOR_ISSUES.length;
  return { key: `${ISSUE}${i}`, text: DIRECTOR_ISSUES[i]!.text };
}

/** How the player answered a listening-tour friction last time, as its return says it. */
const TOUR_LAST_TIME: Record<'heard' | 'coach' | 'decide' | 'replace', (lead: string) => string> = {
  heard: (lead) => `heard it, and ${lead} had it`,
  coach: (lead) => `coached ${lead} through it`,
  decide: () => 'took the decision yourself',
  replace: () => 'replaced the senior manager',
};

/** Whether any of a group's active projects is behind or overdue: a trouble about falling behind holds only while one is. */
// @spec DIR-MOMENT-023
export const stillSlipping = (sim: SimState, g: string): boolean => slippingProjects(sim, g, inTrouble(sim)).length > 0;

const slippingProjects = (sim: SimState, g: string, troubled: ReadonlySet<string>) => Object.values(sim.projects).filter((p) => p.teamId === g && p.status === 'active' && troubled.has(p.id)).sort((x, y) => (x.id < y.id ? -1 : 1));

/** Bets, in the first quarter of each review period; then what listening tours surfaced; then groups in trouble. */
function betsListeningAndTrouble(s: DirectorState, sim: SimState, asks: readonly Ask[]): Draft[] {
  const drafts: Draft[] = [];
  if (Math.floor(quartersPlayed(s, sim)) % T.reviewEveryQuarters === 0) {
    const offers = betOffers(s, sim, asks);
    const fit = betFit(s, sim, offers);
    // @spec DIR-BET-011
    if (carryable(fit)) {
      drawChampions(s, sim, offers, fit);
      drafts.push({ kind: 'bets', offers, title: 'Strategy bets', text: `Your executive has ${offers.length} bets on the table, and room to fund two. Each needs someone to lead it.`, choices: CHOICES.bets });
    }
  }
  const troubled = inTrouble(sim);
  // The groups' troubles are drafted first, so the tour can pass over what their senior managers are bringing, or resting.
  const troubles = troubleDrafts(s, sim, troubled);
  const covered = (g: string): Set<TroubleKind> => {
    const kinds = new Set<TroubleKind>(troubles.filter((d) => d.groupId === g).map((d) => d.trouble!));
    const last = s.troubles?.[g];
    if (last && sim.week - last.week <= T.weeksPerQuarter) kinds.add(last.kind);
    return kinds;
  };
  for (const x of s.surfaced) {
    const lead = leaderOf(sim, x.groupId);
    if (!lead || !sim.teams[x.groupId]) continue;
    const issue = surfacedIssue(s, sim, x.groupId, troubled, covered(x.groupId));
    const before = s.issues?.[x.groupId]?.[issue.key];
    const again = before !== undefined && !before.settled;
    const group = groupName(sim, x.groupId);
    // @spec DIR-MOMENT-024
    // A group whose senior manager brings its trouble this quarter is one moment, not two: the tour's word goes to the recap.
    const bringing = troubles.some((d) => d.groupId === x.groupId);
    // @spec DIR-MOMENT-015
    // A first telling goes to the recap and to the senior manager: only what they could not settle reaches the player.
    if (bringing || (!again && issue.key.startsWith(ISSUE))) {
      const inHand = !aboveSenior(issue.key) && issue.key.startsWith(ISSUE) && band(sim.people[lead]!.skill) >= 2;
      if (!again && issue.key.startsWith(ISSUE)) s.issues = { ...s.issues, [x.groupId]: { ...s.issues?.[x.groupId], [issue.key]: { week: sim.week, settled: inHand, answer: 'heard' } } };
      s.heard = [...(s.heard ?? []), { groupId: x.groupId, group, lead: name(sim, lead), text: issue.text, inHand }];
      continue;
    }
    const reach = again && before.answer !== 'heard' && aboveSenior(issue.key) ? ` It isn't something ${name(sim, lead)} can settle alone.` : '';
    drafts.push({
      kind: 'surfaced',
      groupId: x.groupId,
      personId: lead,
      issue: issue.key,
      ...(again && before.answer !== 'heard' && { cameBack: true }),
      title: again && before.answer !== 'heard' ? `What ${group} told you again` : `What ${group} told you`,
      text: again && before.answer === 'heard'
        ? `On your listening tour, people in ${group} told you ${issue.text}. They first raised it in quarter ${quarterOf(s, { ...sim, week: before.week })}. ${name(sim, lead)} has had it since, and it isn't settled.`
        : again
        ? `On your listening tour, people in ${group} told you again that ${issue.text}. Last time you ${TOUR_LAST_TIME[before.answer](name(sim, lead))}, and it didn't hold.${reach}`
        : `On your listening tour, people in ${group} told you ${issue.text}. ${name(sim, lead)} hasn't brought it to you.`,
      choices: CHOICES.surfaced,
    });
  }
  return [...drafts, ...troubles];
}

/** Each group in trouble, as its senior manager brings it, unless the same trouble was answered last quarter. */
function troubleDrafts(s: DirectorState, sim: SimState, troubled: ReadonlySet<string>): Draft[] {
  const drafts: Draft[] = [];
  for (const g of s.groupIds) {
    const a = sim.teams[g]?.aggregate;
    const lead = leaderOf(sim, g);
    if (!a || !lead) continue;
    const behind = slippingProjects(sim, g, troubled);
    const trouble = behind.length ? 'behind' : band(a.stress) >= 3 ? 'stretched' : band(a.attritionRisk) >= 3 ? 'leaving' : null;
    const last = s.troubles?.[g];
    const again = last?.kind === trouble;
    // @spec DIR-MOMENT-018
    // Answered last quarter, the same trouble is given a quarter to show what the answer did.
    if (!trouble || (again && sim.week - last.week <= T.weeksPerQuarter)) continue;
    const what = { behind: `${groupName(sim, g)} is falling behind on ${listed(behind.map((p) => p.name))}`, stretched: `${groupName(sim, g)} is stretched thin`, leaving: `people in ${groupName(sim, g)} have started looking around` }[trouble];
    const tried = { coach: 'coached them through it', decide: 'took the decision', pair: 'paired them with a peer', replan: 're-planned it' }[last?.answer ?? 'coach'];
    // @spec DIR-MOMENT-021
    const moved = again && last.done ? behind.filter((p) => last.done![p.id] !== undefined).map((p) => ` ${p.name} has gone from ${last.done![p.id]}% to ${percentDone(p)}% done since.`).join('') : '';
    const before = again ? ` Last time, in quarter ${quarterOf(s, { ...sim, week: last.week })}, you ${tried}, and it wasn't enough.${moved}` : '';
    // @spec DIR-MOMENT-020
    // Coaching a senior manager not yet capable doesn't fix it, so it isn't offered again as if it might: a capable peer
    // can sit with them instead.
    const mentor = again && last.answer === 'coach' && band(sim.people[lead]!.skill) < 2 ? mentorFor(s, sim, g) : null;
    // @spec DIR-MOMENT-022
    // Work far past its date is the director's to re-plan or stop: coaching and pairing claw back only a little a quarter.
    const gone = trouble === 'behind' ? (farPastDate(behind, sim.week, T.trouble.replanWeeks)?.project ?? null) : null;
    const choices = gone
      ? [
          { id: 'replan', label: `Re-plan ${gone.name} with ${name(sim, lead)}: cut it to what can land in a quarter: it ships late and smaller, and telling your executive costs you some standing` },
          { id: 'stop', label: `Stop ${gone.name}: its people go back to the group’s other work, and your standing takes the loss` },
          ...CHOICES.trouble.filter((c) => c.id !== 'coach'),
        ]
      : mentor
        ? [{ id: 'pair', label: `Pair them with ${name(sim, mentor)} for a quarter: it gets worked through as a capable senior manager would, ${name(sim, lead)} learns more than from you, and ${name(sim, mentor)}’s own group carries some strain` }, ...CHOICES.trouble.filter((c) => c.id !== 'coach')]
        : CHOICES.trouble;
    drafts.push({ kind: 'trouble', groupId: g, personId: lead, trouble, ...(gone ? { projectId: gone.id } : mentor && { mentorId: mentor }), title: `${groupName(sim, g)} is in trouble${again ? ' again' : ''}`, text: `${name(sim, lead)} comes to you: ${what}.${before}`, choices });
  }
  return drafts;
}

/** The most skilled other senior manager of the organization who is at least capable, to pair with a group's own; ties by group order. */
function mentorFor(s: DirectorState, sim: SimState, g: string): string | null {
  const leads = s.groupIds.filter((x) => x !== g && sim.teams[x]).map((x) => leaderOf(sim, x)).filter((id): id is string => id !== null && band(sim.people[id]!.skill) >= 2);
  return leads.reduce<string | null>((best, id) => (best === null || sim.people[id]!.skill > sim.people[best]!.skill ? id : best), null);
}

/** What a peer asks of a group, in turn. */
const PEER_ASKS = [
  'to move a dependency up its list',
  'to lend its on-call people for a launch weekend',
  'to keep an old interface running two quarters longer than planned',
  'to take over a service nobody on their side understands any more',
  'to review every change their new team makes for a quarter',
  'to move its release out of the week their biggest customer goes live',
];

/** A peer's ask, at most every third quarter so it stays a moment rather than a fixture. */
// @spec DIR-PEER-001
function peerAskDrafts(s: DirectorState, sim: SimState): Draft[] {
  const peers = s.peerIds.filter((id) => sim.people[id]?.status === 'active');
  const askedLately = s.lastPeerAsk !== undefined && sim.week - s.lastPeerAsk <= T.weeksPerQuarter * T.peerAskRestQuarters;
  if (!peers.length || askedLately) return [];
  // @spec DIR-PEER-004
  const others = peers.filter((id) => id !== s.lastAsk?.peerId);
  const peer = pick(s, others.length ? others : peers);
  const groups = s.groupIds.filter((x) => sim.teams[x]).sort((x, y) => sim.teams[x]!.aggregate!.stress - sim.teams[y]!.aggregate!.stress || (x < y ? -1 : 1));
  const g = groups.find((x) => x !== s.lastAsk?.groupId) ?? groups[0];
  if (!g) return [];
  const subject = PEER_ASKS[(s.peerAsks ?? 0) % PEER_ASKS.length]!;
  // @spec DIR-PEER-005
  const choices = s.tradedLast?.[peer] ? CHOICES.peerAsk.map((c) => (c.id === 'negotiate' ? { ...c, label: `${c.label}; you traded last time they asked, and a second trade running earns none of their trust` } : c)) : CHOICES.peerAsk;
  return [{ kind: 'peerAsk', personId: peer, groupId: g, title: `${name(sim, peer)} needs something`, text: `${name(sim, peer)} needs ${groupName(sim, g)} ${subject}.`, choices }];
}

/** Groups grown too large for one senior manager, or shrunk too small to carry one. */
function orgDesignDrafts(s: DirectorState, sim: SimState): Draft[] {
  const drafts: Draft[] = [];
  for (const g of s.groupIds) {
    const a = sim.teams[g]?.aggregate;
    if (a && a.headcount > T.org.max) drafts.push({ kind: 'orgDesign', groupId: g, title: `${groupName(sim, g)} has grown large`, text: `${groupName(sim, g)} is ${a.headcount} people now, more than one senior manager can lead well.`, choices: CHOICES.orgSplit });
    else if (a && a.headcount < T.org.min && s.groupIds.length > 1) drafts.push({ kind: 'orgDesign', groupId: g, title: `${groupName(sim, g)} is small`, text: `${groupName(sim, g)} is down to ${a.headcount} people, small to carry a senior manager.`, choices: CHOICES.orgDesign });
  }
  return drafts;
}

/** The quarterly review with the executive, which closes the quarter. */
function reviewDraft(s: DirectorState, sim: SimState): Draft {
  return { kind: 'review', title: 'The quarterly review', text: reviewText(s, sim), choices: CHOICES.review };
}

/** Makes the quarter's moments, in the order they play. */
// @spec DIR-MOMENT-001, DIR-MOMENT-002, DIR-MOMENT-003, DIR-MOMENT-004, DIR-PLAN-003, DIR-BET-001, DIR-QBR-001, DIR-PEER-001
export function beginQuarter(level: DirectorState, sim: SimState): DirectorState {
  const s = structuredClone(level);
  s.heard = [];
  delete s.credited;
  delete s.routineReview;
  delete s.routineSaid;
  delete s.routineAsks;
  delete s.promisesTold;
  // A new review period begins with this quarter: its goals.
  if (sim.week > s.periodStart && (sim.week - s.startWeek) % (T.reviewEveryQuarters * T.weeksPerQuarter) === 0) setGoals(s, sim);
  // In this order: the level's generator is drawn on along the way, so the order is part of the run.
  const first = firstDrafts(s, sim);
  const asks = [...first.flatMap((m) => m.asks ?? []), ...(s.routineAsks ?? [])];
  const optional = [...betsListeningAndTrouble(s, sim, asks), ...peerAskDrafts(s, sim), ...orgDesignDrafts(s, sim)];
  const review = holdsReview(s, sim) ? reviewDraft(s, sim) : null;
  // @spec DIR-QBR-015
  if (review) s.reviewed = { week: sim.week, troubled: troubledProjects(s, sim) };
  // @spec DIR-QBR-012
  if (!review) {
    const [credit] = creditsEarned(s, sim);
    s.routineReview = credit ? { credit } : {};
  }
  const room = Math.max(0, T.momentCap - first.length - 1);
  const rest = optional.slice(0, room);
  // Only an ask the player is shown counts toward the next one's wait.
  const ask = rest.find((d) => d.kind === 'peerAsk');
  if (ask) {
    s.lastPeerAsk = sim.week;
    s.lastAsk = { peerId: ask.personId!, groupId: ask.groupId! };
    s.peerAsks = (s.peerAsks ?? 0) + 1;
  }
  // Final evaluations, new senior managers and headcount fill the quarter's first week; the rest spread through it.
  s.moments = placeMoments(first, rest, review).map((d) => ({ ...d, id: `dm${++s.counters.moment}`, status: 'open' }));
  s.quarterStart = snapshotQuarter(s, sim);
  return s;
}

const value = (kind: 'person' | 'team' | 'project', id: string, field: string, amount: number, ruleId: string, historyNote?: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: { kind: 'action', actionId: ruleId }, ...(historyNote && { historyNote }) });
const player = (field: 'stress' | 'reputation', amount: number, id: string): Effect => ({ type: 'value', target: { kind: 'player' }, field, amount, cause: { kind: 'action', actionId: id } });

function apply(sim: SimState, effects: Effect[], log: ChangeLogEntry[]): SimState {
  if (!effects.length) return sim;
  const r = applyEffects(sim, effects);
  if (!r.ok) throw new Error(`director moment: ${r.error.message}`);
  log.push(...r.log);
  return r.state;
}

function parse(json: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(json);
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Backs asks for heads: the heads join with their settling in, the work offered starts, and each promise is recorded. */
// @spec DIR-HEAD-014
export function backAsks(s: DirectorState, sim: SimState, asks: Ask[], routine = false): Effect[] {
  const h = T.head;
  const effects: Effect[] = [];
  for (const a of asks) {
    let projectId = a.projectId;
    if (a.kind === 'more') {
      projectId = nextId(s, 'project', 'gp', sim.projects);
      effects.push({ type: 'startProject', project: { id: projectId, name: a.project!, teamId: a.groupId, scope: a.scope!, risk: 30, techDebt: 20, deadlineWeek: sim.week + T.ask.workWeeks }, cause: { kind: 'action', actionId: 'director.headcount' } });
    }
    effects.push(
      value('team', a.groupId, 'headcount', a.size, 'director.headcount'),
      value('team', a.groupId, 'stress', a.size * h.onboardingStress, 'director.headcount'),
      value('person', a.leadId, 'trust', T.ask.backedTrust, 'director.headcount', `Was backed for ${a.size} ${a.size === 1 ? 'head' : 'heads'}`),
    );
    // Heads a group had no use for cost it: a late project stops to bring them up to speed, or people sit idle.
    const unneeded = Math.max(0, a.size - a.need);
    const project = a.projectId ? sim.projects[a.projectId] : undefined;
    if (unneeded && a.kind === 'deliver' && project) effects.push(value('project', project.id, 'progress', -Math.min(Math.floor(project.progress), unneeded * T.ask.overSlow), 'director.headcount'));
    else if (unneeded && a.kind !== 'more') effects.push(value('team', a.groupId, 'motivation', -unneeded * T.ask.overMotivation, 'director.headcount'));
    s.headsPlaced = { ...s.headsPlaced, [a.groupId]: sim.week };
    s.promises = [...(s.promises ?? []), { week: sim.week, groupId: a.groupId, leadId: a.leadId, count: a.size, needed: Math.min(a.size, a.need), kind: a.kind, ...(projectId && { projectId }), ...(a.project && { project: a.project }), outcome: 'open', ...(routine && { routine: true as const }) }];
  }
  return effects;
}

/** Refuses asks for heads: only trust moves. */
// @spec DIR-HEAD-015
export function refuseAsks(s: DirectorState, sim: SimState, asks: Ask[]): Effect[] {
  return asks.map((a) => {
    s.refused = { ...s.refused, [a.leadId]: { week: sim.week, count: a.size } };
    return value('person', a.leadId, 'trust', -T.ask.refusedTrust, 'director.headcount', `Asked for ${a.size} ${a.size === 1 ? 'head' : 'heads'} and was told no`);
  });
}

/** Funds up to two bets, each on a named group. */
// @spec DIR-BET-002, DIR-BET-005
function fund(s: DirectorState, sim: SimState, m: DirectorMoment, plan: Record<string, unknown>, log: ChangeLogEntry[]): Result<{ sim: SimState }> {
  const entries = Object.entries(plan);
  if (entries.length > 2) return { ok: false, error: 'at most two bets can be funded' };
  const effects: Effect[] = [];
  const bets: Bet[] = [];
  for (const [offerId, groupId] of entries) {
    const offer = m.offers?.find((o) => o.id === offerId);
    if (!offer) return { ok: false, error: `${offerId} is not on offer` };
    if (typeof groupId !== 'string' || !s.groupIds.includes(groupId) || !sim.teams[groupId]) return { ok: false, error: `${shown(groupId)} is not one of your groups` };
    if (!leaderOf(sim, groupId)) return { ok: false, error: `${groupId} has no senior manager to lead a bet` };
    const projectId = nextId(s, 'project', 'bp', sim.projects);
    effects.push({ type: 'startProject', project: { id: projectId, name: offer.name, teamId: groupId, scope: offer.scope, risk: 30, techDebt: 20, deadlineWeek: sim.week + offer.deadlineWeeks }, cause: { kind: 'action', actionId: 'director.bets' } });
    bets.push({ projectId, groupId, landing: offer.landing, failing: offer.failing, peerId: offer.peerId, ...(offer.championId && { championId: offer.championId }) });
  }
  effects.push(...betPeople(s, sim, m.offers ?? [], plan as Record<string, string>));
  const next = apply(sim, effects, log);
  s.bets.push(...bets);
  s.funded.push(...bets.map((b) => ({ week: sim.week, projectId: b.projectId })));
  return { ok: true, sim: next };
}

/** Merges a small group into the smallest other group: heads, senior manager, projects, then closes it. */
// @spec DIR-MOMENT-004
function merge(s: DirectorState, sim0: SimState, groupId: string, log: ChangeLogEntry[]): SimState {
  const cause = { kind: 'action', actionId: 'director.orgDesign' } as const;
  const into = s.groupIds.filter((g) => g !== groupId && sim0.teams[g]).sort((x, y) => sim0.teams[x]!.aggregate!.headcount - sim0.teams[y]!.aggregate!.headcount || (x < y ? -1 : 1))[0]!;
  let sim = sim0;
  s.quarterStart?.moved.push({ from: groupId, fromName: sim0.teams[groupId]!.name, to: into, toName: sim0.teams[into]!.name, count: sim0.teams[groupId]!.aggregate!.headcount, kind: 'merge' });
  for (const l of PERFORMANCE_LEVELS) {
    const n = sim.teams[groupId]!.aggregate!.ratings[l];
    if (!n) continue;
    const r = moveHeads(sim, { from: groupId, to: into, level: l, count: n }, cause);
    if (!r.ok) throw new Error(`merge: ${r.error}`);
    log.push(...r.log);
    sim = r.state;
  }
  const lead = leaderOf(sim, groupId);
  const effects: Effect[] = [];
  if (lead) effects.push({ type: 'move', personId: lead, teamId: into, cause });
  for (const p of Object.values(sim.projects)) if (p.teamId === groupId && p.status === 'active') effects.push({ type: 'reassignProject', projectId: p.id, teamId: into, cause });
  sim = apply(sim, effects, log);
  const closed = closeTeam(sim, groupId, cause);
  if (!closed.ok) throw new Error(`merge: ${closed.error}`);
  log.push(...closed.log);
  s.groupIds = s.groupIds.filter((g) => g !== groupId);
  return closed.state;
}

/**
 * Splits a large group: a new, empty group is added, led by a manager promoted from the group or, with a hire, leaderless
 * until they arrive next quarter; half the heads at each rating and every other active project move into it.
 */
// @spec DIR-MOMENT-004
function split(s: DirectorState, sim0: SimState, groupId: string, promote: boolean, log: ChangeLogEntry[]): { sim: SimState; groupId: string } {
  const cause = { kind: 'action', actionId: 'director.orgDesign' } as const;
  const a = sim0.teams[groupId]!.aggregate!;
  const id = nextId(s, 'team', 'g', sim0.teams);
  const manager = promote ? generateSeniorManager(s, sim0, { skill: randomInt(s, T.newSenior.promotedSkill), trust: T.newSenior.promotedTrust }) : undefined;
  const added = addTeam(sim0, { team: { id, name: unusedName(s, NAMES.units, Object.values(sim0.teams).map((t) => t.name)), aggregate: { headcount: 0, skill: a.skill, motivation: a.motivation, stress: a.stress } }, ...(manager && { manager }) }, cause);
  if (!added.ok) throw new Error(`split: ${added.error}`);
  log.push(...added.log);
  let sim = added.state;
  for (const l of PERFORMANCE_LEVELS) {
    const n = Math.floor(sim.teams[groupId]!.aggregate!.ratings[l] / 2);
    if (!n) continue;
    const r = moveHeads(sim, { from: groupId, to: id, level: l, count: n }, cause);
    if (!r.ok) throw new Error(`split: ${r.error}`);
    log.push(...r.log);
    sim = r.state;
  }
  const projects = Object.values(sim.projects).filter((p) => p.teamId === groupId && p.status === 'active').sort((x, y) => (x.id < y.id ? -1 : 1));
  sim = apply(sim, projects.filter((_, i) => i % 2 === 1).map((p): Effect => ({ type: 'reassignProject', projectId: p.id, teamId: id, cause })), log);
  if (manager) {
    s.leniency[manager.id] = randomInt(s, [0, 2]);
    s.joined.push(manager.id);
    sim = apply(sim, [value('team', groupId, 'skill', -T.newSenior.promoteSkill, 'director.orgDesign')], log);
  } else s.arriving[id] = sim.week;
  s.groupIds.push(id);
  s.quarterStart?.moved.push({ from: groupId, fromName: sim.teams[groupId]!.name, to: id, toName: sim.teams[id]!.name, count: sim.teams[id]!.aggregate!.headcount, kind: 'split' });
  return { sim, groupId: id };
}

/** What a choice handler works on: the level's copy, the simulation before the choice, the moment, and the log to add to. */
type Ctx = { s: DirectorState; sim0: SimState; m: DirectorMoment; choiceId: string; log: ChangeLogEntry[] };
type Handled = Result<{ sim: SimState; reaction: string; further?: boolean }>;

function chooseFinalEvaluation({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const lead = m.personId!;
  return finalEvaluation(s, sim0, lead, choiceId, { oneMore: `${name(sim0, lead)} has one more period to turn it around.`, letGo: `${name(sim0, lead)} leaves. Their group needs a new senior manager.` }, 'director.finalEvaluation', log);
}

function chooseNewSenior({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const g = m.groupId!;
  const promote = (now: SimState) => generateSeniorManager(s, now, { skill: randomInt(s, T.newSenior.promotedSkill), trust: T.newSenior.promotedTrust });
  const r = newLeader(s, sim0, g, choiceId, { promote, promoteSkill: T.newSenior.promoteSkill, actionId: 'director.newSenior' }, log);
  const reaction = r.promoted ? `${r.promoted.name}, one of ${groupName(r.sim, g)}'s managers, steps up to lead it.` : `You start a search. ${groupName(sim0, g)} waits a quarter for its new senior manager.`;
  return { ok: true, sim: r.sim, reaction };
}

const listed = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Headcount: back a set of asks whole, ask one senior manager for their case first, or hold the heads back. */
// @spec DIR-HEAD-011, DIR-HEAD-014, DIR-HEAD-015, DIR-HEAD-016
function chooseHeadcount({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const asks = standing(sim0, m.asks);
  if (choiceId.startsWith('case:')) return askForCase(s, sim0, m, asks.find((a) => `case:${a.groupId}` === choiceId)!, log);
  if (choiceId === 'hold') {
    const effects = [value('person', s.executiveId, 'trust', -(m.heads ?? 0) * T.head.heldTrust, 'director.headcount'), ...refuseAsks(s, sim0, asks)];
    return { ok: true, sim: apply(sim0, effects, log), reaction: 'You hold the heads back. Your executive notices, and so does everyone who asked.' };
  }
  const backed = coverable(asks, m.heads ?? 0).find((set) => `back:${set.map((a) => a.groupId).join('+')}` === choiceId)!;
  const refused = asks.filter((a) => !backed.includes(a));
  const sim = apply(sim0, [...backAsks(s, sim0, backed), ...refuseAsks(s, sim0, refused)], log);
  const promised = backed.map((a) => `${name(sim0, a.leadId)} promises ${promiseWords(a)} by the next planning.`);
  const no = refused.length ? ` ${listed(refused.map((a) => name(sim0, a.leadId)))} ${refused.length === 1 ? 'takes' : 'take'} the no back to ${refused.length === 1 ? 'their group' : 'their groups'}.` : '';
  return { ok: true, sim, reaction: `${promised.join(' ')}${no}` };
}

/** Asked for the case, a senior manager comes back with what their group needs; one who asked for no more than that hears doubt. */
// @spec DIR-HEAD-016
function askForCase(s: DirectorState, sim0: SimState, m: DirectorMoment, ask: Ask, log: ChangeLogEntry[]): Handled {
  const over = ask.size > ask.need;
  const was = ask.size;
  ask.cased = true;
  if (over) {
    // The work they offered comes down to what the group can carry, too.
    if (ask.scope !== undefined) ask.scope = Math.round((ask.scope * T.ask.workShare) / Math.max(T.ask.workShare, T.ask.workShare + T.ask.workPerBias * askBias(s, ask.leadId)));
    ask.size = Math.min(was, ask.need);
  }
  const sim = apply(sim0, [value('person', ask.leadId, 'trust', -(over ? T.ask.caseTrust : T.ask.doubtedTrust), 'director.headcount', over ? 'Was asked for the case behind an ask for heads' : 'Had an ask for heads doubted')], log);
  const reaction = over ? `${name(sim0, ask.leadId)} works it through and comes back with ${ask.size}, not ${was}.` : `${name(sim0, ask.leadId)} had the case all along: it is ${ask.size}. They hear the question as doubt.`;
  return { ok: true, sim, reaction, further: true };
}

function chooseBets({ s, sim0, m, choiceId, log }: Ctx): Handled {
  if (choiceId === 'none') return { ok: true, sim: apply(sim0, betPeople(s, sim0, m.offers ?? [], {}), log), reaction: 'You fund none of them this time, and whoever wanted one hears it.' };
  const plan = parse(choiceId.slice('fund:'.length));
  if (!plan) return { ok: false, error: 'a funding must be JSON naming bets and groups' };
  const r = fund(s, sim0, m, plan, log);
  if (!r.ok) return r;
  const said = (m.offers ?? []).flatMap((o) => {
    const group = plan[o.id];
    const lead = typeof group === 'string' ? leaderOf(sim0, group) : null;
    if (!lead) return [];
    const wanted = o.championId && o.championId !== lead && sim0.people[o.championId]?.role !== 'peer' && sim0.people[o.championId]?.status === 'active' ? `, and ${name(sim0, o.championId)}, who wanted it, hears who got it` : '';
    return [`${name(sim0, lead)} takes ${o.name}${o.championId === lead ? ', glad of it' : ''}${wanted}.`];
  });
  return { ok: true, sim: r.sim, reaction: said.length ? `${said.join(' ')} Your executive will be watching.` : 'You fund none of them this time, and whoever wanted one hears it.' };
}

/** A problem the listening tour surfaced: a group in trouble's answers, but coaching can't settle what sits above the senior manager. */
// @spec DIR-MOMENT-011
function chooseSurfaced(c: Ctx): Handled {
  const { s, sim0, m, choiceId, log } = c;
  // @spec DIR-MOMENT-016
  if (m.issue?.startsWith(ISSUE) && m.groupId) {
    const settled = choiceId === 'decide' || choiceId === 'replace' || (choiceId === 'coach' && !aboveSenior(m.issue) && band(sim0.people[m.personId!]!.skill) >= 2);
    s.issues = { ...s.issues, [m.groupId]: { ...s.issues?.[m.groupId], [m.issue]: { week: sim0.week, settled, answer: choiceId as 'coach' | 'decide' | 'replace' } } };
  }
  if (choiceId !== 'coach' || !aboveSenior(m.issue)) return chooseTrouble(c);
  const lead = m.personId!;
  const grows = band(sim0.people[lead]!.skill) >= 1;
  const sim = apply(sim0, grows ? [value('person', lead, 'skill', T.trouble.coachGrowth, 'director.trouble')] : [], log);
  return { ok: true, sim, reaction: `You talk it through with ${name(sim0, lead)}. They see it, but it isn't theirs to fix, and it's still there.` };
}

/** Re-planning or stopping work far past its date: a cut to what its pace lands in a quarter, or cancelling it. */
// @spec DIR-MOMENT-022
function chooseFarLate({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const g = m.groupId!;
  const p = sim0.projects[m.projectId!];
  const t = T.trouble;
  if (!p || p.status !== 'active') return { ok: true, sim: sim0, reaction: 'That work has already wound up, so there is nothing left to decide about it.' };
  if (choiceId === 'replan') {
    s.troubles = { ...s.troubles, [g]: { week: sim0.week, kind: 'behind', answer: 'replan', done: { [p.id]: percentDone(p) } } };
    s.replanned = [...(s.replanned ?? []), p.id];
    const sim = apply(sim0, [...replanEffects(p, sim0.week, t.replanTo, { kind: 'action', actionId: 'director.trouble' }), player('reputation', -t.replanReputation, 'director.trouble')], log);
    return { ok: true, sim, reaction: `You and ${name(sim0, m.personId!)} cut ${p.name} to what can land in a quarter, and tell your executive. It will land late and smaller, but it will land.` };
  }
  const sim = apply(sim0, [{ type: 'cancelProject', projectId: p.id, cause: { kind: 'action', actionId: 'director.trouble' } }, value('team', g, 'stress', -t.decideFix, 'director.trouble'), player('reputation', -t.stopReputation, 'director.trouble')], log);
  return { ok: true, sim, reaction: `You stop ${p.name}. ${groupName(sim0, g)} goes back to the rest of its work, relieved, and your executive notes what it cost.` };
}

/** What an answer does about a group's trouble, for a fix of this size: work brought back, strain eased, or people settled; and what it moved, in words. */
// @spec DIR-MOMENT-017
function troubleFix(sim: SimState, g: string, kind: TroubleKind, fix: number): { effects: Effect[]; moved: string } {
  if (fix <= 0) return { effects: [], moved: '' };
  if (kind === 'behind') {
    const projects = slippingProjects(sim, g, inTrouble(sim));
    const effects = projects.map((p) => value('project', p.id, 'progress', Math.min(Math.max(0, p.scope - p.progress - 1), Math.round(p.scope * fix * T.trouble.paceShare)), 'director.trouble'));
    return { effects, moved: projects.length ? ` ${listed(projects.map((p) => p.name))} ${projects.length === 1 ? 'gains' : 'gain'} ground.` : '' };
  }
  if (kind === 'leaving') return { effects: [value('team', g, 'attritionRisk', -fix, 'director.trouble'), value('team', g, 'motivation', Math.round(fix / 2), 'director.trouble')], moved: ` Fewer people in ${groupName(sim, g)} are looking around.` };
  return { effects: [value('team', g, 'stress', -fix, 'director.trouble')], moved: ` The strain in ${groupName(sim, g)} eases.` };
}

function chooseTrouble(ctx: Ctx): Handled {
  const { s, sim0, m, choiceId, log } = ctx;
  if (m.projectId && (choiceId === 'replan' || choiceId === 'stop')) return chooseFarLate(ctx);
  const g = m.groupId!;
  const kind: TroubleKind = m.trouble ?? (m.issue?.startsWith('slipping:') ? 'behind' : m.issue === 'attrition' ? 'leaving' : 'stretched');
  // @spec DIR-MOMENT-021
  // How far done each late project was, so its return can say how much the answer moved it.
  const done = kind === 'behind' ? Object.fromEntries(slippingProjects(sim0, g, inTrouble(sim0)).map((p) => [p.id, percentDone(p)])) : undefined;
  if (m.trouble && (choiceId === 'coach' || choiceId === 'decide' || choiceId === 'pair')) s.troubles = { ...s.troubles, [g]: { week: sim0.week, kind, answer: choiceId, ...(done && { done }) } };
  const lead = m.personId!;
  const t = T.trouble;
  // @spec DIR-MOMENT-020
  if (choiceId === 'pair' && m.mentorId && sim0.people[m.mentorId]?.status === 'active') {
    const mentor = m.mentorId;
    const theirs = s.groupIds.find((x) => leaderOf(sim0, x) === mentor);
    const { effects, moved } = troubleFix(sim0, g, kind, t.coachFix);
    const sim = apply(sim0, [...effects, value('person', lead, 'skill', t.pairGrowth, 'director.trouble'), ...(theirs ? [value('team', theirs, 'stress', t.pairStress, 'director.trouble')] : [])], log);
    return { ok: true, sim, reaction: `${name(sim0, mentor)} sits with ${name(sim0, lead)} for the quarter, and they work it through together.${moved}${theirs ? ` ${groupName(sim0, theirs)} sees less of ${name(sim0, mentor)} meanwhile.` : ''}` };
  }
  // With the peer gone since, pairing falls back to coaching them yourself.
  if (choiceId === 'coach' || choiceId === 'pair') {
    const skill = band(sim0.people[lead]!.skill);
    const grows = skill >= 1;
    // @spec DIR-MOMENT-014
    // A capable senior manager can act on coaching; a developing one fixes half of it; a struggling one only learns.
    const fix = skill >= 2 ? t.coachFix : skill === 1 ? Math.round(t.coachFix / 2) : 0;
    const { effects, moved } = troubleFix(sim0, g, kind, fix);
    const sim = apply(sim0, [...effects, ...(grows ? [value('person', lead, 'skill', t.coachGrowth, 'director.trouble')] : [])], log);
    const reaction = skill >= 2 ? `${name(sim0, lead)} works it through with you, and owns the plan.${moved}` : skill === 1 ? `${name(sim0, lead)} works it through with you and takes some of it on, but the group is still struggling.${moved}` : `${name(sim0, lead)} listens, but can't act on it yet, and the group is still in trouble.`;
    return { ok: true, sim, reaction };
  }
  if (choiceId === 'decide') {
    const { effects, moved } = troubleFix(sim0, g, kind, t.decideFix);
    const sim = apply(sim0, [...effects, value('person', lead, 'trust', -t.decideTrust, 'director.trouble'), player('stress', t.decideEnergy, 'director.trouble')], log);
    return { ok: true, sim, reaction: `You make the call. It works, and ${name(sim0, lead)} learns nothing from it.${moved}` };
  }
  const sim = apply(sim0, [{ type: 'remove', personId: lead, reason: 'fired', cause: { kind: 'action', actionId: 'director.trouble' } }], log);
  s.letGo.push(lead);
  return { ok: true, sim, reaction: `${name(sim0, lead)} goes. ${groupName(sim, g)} has no senior manager for now.` };
}

function choosePeerAsk({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const peer = m.personId!;
  const p = T.peer;
  // @spec DIR-PEER-005
  const again = s.tradedLast?.[peer] === true;
  (s.tradedLast ??= {})[peer] = choiceId === 'negotiate';
  if (choiceId === 'agree') {
    const sim = apply(sim0, [value('team', m.groupId!, 'stress', p.askStress, 'director.peer'), value('person', peer, 'trust', p.agreeTrust, 'director.peer')], log);
    return { ok: true, sim, reaction: `${name(sim0, peer)} is grateful. ${groupName(sim, m.groupId!)} is busier.` };
  }
  // @spec DIR-PEER-003
  if (choiceId === 'negotiate') {
    const trusted = sim0.people[peer]!.trust >= p.negotiateAt;
    const part = trusted && m.groupId ? [value('team', m.groupId, 'stress', p.tradeStress, 'director.peer')] : [];
    const gain = !trusted ? -p.negotiateTrust : again ? 0 : p.negotiateTrust;
    const sim = apply(sim0, [...(gain ? [value('person', peer, 'trust', gain, 'director.peer')] : []), ...part], log);
    const traded = `You trade what each of you can give. ${groupName(sim0, m.groupId!)} takes on part of it.`;
    return { ok: true, sim, reaction: !trusted ? `${name(sim0, peer)} doesn't trust you enough to trade, and hears it as a no.` : again ? `${traded} ${name(sim0, peer)} goes along with it, but wanted a plain yes this time.` : traded };
  }
  const sim = apply(sim0, [value('person', peer, 'trust', -p.refuseTrust, 'director.peer')], log);
  return { ok: true, sim, reaction: choiceId === 'refuse' ? `${name(sim0, peer)} takes the no, and remembers it.` : `You trade what each of you can give.` };
}

function chooseOrgDesign({ s, sim0, m, choiceId, log }: Ctx): Handled {
  const g = m.groupId!;
  if (choiceId === 'splitPromote' || choiceId === 'splitHire') {
    const added = split(s, sim0, g, choiceId === 'splitPromote', log);
    return { ok: true, sim: added.sim, reaction: `${groupName(sim0, g)} becomes two groups: ${groupName(added.sim, added.groupId)} is the new one.` };
  }
  if (choiceId === 'merge') return { ok: true, sim: merge(s, sim0, g, log), reaction: `${groupName(sim0, g)} joins another group.` };
  return { ok: true, sim: sim0, reaction: `${groupName(sim0, g)} stays as it is.` };
}

/** Credits a senior manager and their group: what they gain, and the player's standing. */
// @spec DIR-QBR-007, DIR-QBR-012
function creditEffects(s: DirectorState, sim: SimState, leadId: string): Effect[] {
  const r = T.review;
  const group = s.groupIds.find((g) => leaderOf(sim, g) === leadId);
  if (group) s.credited = { groupId: group, leadId };
  return [
    value('person', leadId, 'motivation', r.creditMotivation, 'director.review', 'Was credited by name at the quarterly review'),
    ...(group ? [value('team', group, 'motivation', r.creditGroupMotivation, 'director.review')] : []),
    player('reputation', r.creditReputation, 'director.review'),
  ];
}

/** The routine review of a quarter that holds no other: the one group that earned it is credited, with nobody to pass over. */
// @spec DIR-QBR-012
export function routineReview(s: DirectorState, sim: SimState): Effect[] {
  if (!s.routineReview) return [];
  const { credit } = s.routineReview;
  if (credit && s.groupIds.some((g) => leaderOf(sim, g) === credit.leadId)) {
    s.routineSaid = `The quarterly review was routine: you credited ${name(sim, credit.leadId)}’s group ${credit.why}.`;
    return creditEffects(s, sim, credit.leadId);
  }
  s.routineSaid = 'The quarterly review was routine.';
  return [player('reputation', T.review.plainReputation, 'director.review')];
}

/** Telling a troubled quarter straight, with the dates stood by: what it earns and costs now, and what is remembered. */
// @spec DIR-QBR-002
export function standByDates(s: DirectorState, sim: SimState, troubled: readonly string[]): Effect[] {
  s.stoodBy = [...(s.stoodBy ?? []), ...troubled.map((id) => ({ id, week: sim.week }))];
  return [value('person', s.executiveId, 'trust', T.review.straightTrust, 'director.review'), player('reputation', -troubled.length * T.review.troubleReputation, 'director.review')];
}

// @spec DIR-QBR-007
function chooseReview({ s, sim0, choiceId, log }: Ctx): Handled {
  const r = T.review;
  const troubled = quarterHeld(s, sim0).troubled.map((p) => p.id);
  const leads = s.groupIds.map((g) => leaderOf(sim0, g)).filter((id): id is string => id !== null);
  if (choiceId.startsWith('credit:')) {
    const credited = choiceId.slice('credit:'.length);
    const others = leads.filter((id) => id !== credited);
    const sim = apply(sim0, [
      ...creditEffects(s, sim0, credited),
      ...others.map((id) => value('person', id, 'motivation', -r.creditOthers, 'director.review', 'Heard another group credited at the quarterly review')),
    ], log);
    return { ok: true, sim, reaction: `Your executive hears whose quarter it was. ${name(sim0, credited)} hears it too and takes it back to their group, and it lifts them; the others notice it wasn't them.` };
  }
  if (choiceId === 'plain') {
    const sim = apply(sim0, [player('reputation', r.plainReputation, 'director.review')], log);
    return { ok: true, sim, reaction: 'Your executive hears a quarter that went to plan. Nobody in the room is singled out.' };
  }
  if (choiceId === 'claim') {
    const sim = apply(sim0, [player('reputation', r.winsReputation, 'director.review'), ...leads.map((id) => value('person', id, 'motivation', -r.claimMotivation, 'director.review', 'Heard you present their quarter as your own'))], log);
    return { ok: true, sim, reaction: 'The room likes the quarter you describe. Word of how you told it gets back to your senior managers.' };
  }
  if (choiceId === 'straight') {
    return { ok: true, sim: apply(sim0, standByDates(s, sim0, troubled), log), reaction: `Your executive appreciates hearing it plainly, and writes the ${troubled.length === 1 ? 'date' : 'dates'} down.` };
  }
  // @spec DIR-QBR-013
  if (choiceId.startsWith('time:')) {
    const p = sim0.projects[choiceId.slice('time:'.length)]!;
    s.moreTime = [...(s.moreTime ?? []), p.id];
    const bet = s.bets.find((b) => b.projectId === p.id);
    if (bet) bet.landing = Math.round(bet.landing * r.timeStakes);
    const sim = apply(sim0, [
      value('project', p.id, 'deadlineWeek', r.timeWeeks, 'director.review'),
      value('person', s.executiveId, 'trust', -r.timeTrust, 'director.review'),
      player('reputation', -r.timeReputation - troubled.length * r.troubleReputation, 'director.review'),
    ], log);
    return { ok: true, sim, reaction: `Your executive isn't pleased, and would rather know now. ${p.name} gets another quarter.` };
  }
  if (choiceId === 'wins') {
    const sim = apply(sim0, [player('reputation', r.winsReputation, 'director.review')], log);
    s.leftOut.push(...troubled.map((id) => ({ id, week: sim.week })));
    return { ok: true, sim, reaction: 'The room likes the quarter you describe.' };
  }
  // @spec DIR-QBR-004
  // Promised over, the trouble is left out as it is with the wins.
  s.leftOut.push(...troubled.map((id) => ({ id, week: sim0.week })));
  const sim = apply(sim0, [player('reputation', r.promiseReputation, 'director.review')], log);
  for (const b of s.bets) {
    b.landing = Math.round(b.landing * T.bets.promiseFactor);
    b.failing = Math.round(b.failing * T.bets.promiseFactor);
  }
  return { ok: true, sim, reaction: 'Your executive writes the new numbers down.' };
}

/** A stay conversation: keep the senior manager by giving them what they want, or wish them well. */
// @spec DIR-MOMENT-009
function chooseStay({ sim0, m, choiceId, log }: Ctx): Handled {
  const r = stayAnswer(sim0, m.personId!, choiceId, T.stay, 'director.stay');
  return { ok: true, sim: apply(sim0, r.effects, log), reaction: r.reaction };
}

const HANDLERS: Record<DirectorMoment['kind'], (ctx: Ctx) => Handled> = {
  finalEvaluation: chooseFinalEvaluation,
  newSenior: chooseNewSenior,
  headcount: chooseHeadcount,
  bets: chooseBets,
  surfaced: chooseSurfaced,
  trouble: chooseTrouble,
  peerAsk: choosePeerAsk,
  orgDesign: chooseOrgDesign,
  review: chooseReview,
  stay: chooseStay,
};

/** Applies the player's choice for one of the quarter's open moments. */
// @spec DIR-MOMENT-005, DIR-MOMENT-003, DIR-PLAN-003, DIR-QBR-002, DIR-QBR-003, DIR-QBR-004, DIR-PEER-001
export function chooseDirector(level: DirectorState, sim0: SimState, momentId: string, choiceId: string): Choose {
  const s = structuredClone(level);
  const m = s.moments.find((x) => x.id === momentId);
  if (m?.status !== 'open') return { ok: false, error: `moment ${momentId} is not open` };
  const structured = m.kind === 'bets' && choiceId.startsWith('fund:');
  const offered = m.kind === 'review' ? reviewChoices(s, sim0) : m.kind === 'headcount' ? headcountChoices(s, sim0, m) : m.choices;
  if (!structured && !offered.some((c) => c.id === choiceId)) return { ok: false, error: `${choiceId} is not a choice in ${m.title}` };
  const log: ChangeLogEntry[] = [];
  const handled = HANDLERS[m.kind]({ s, sim0, m, choiceId, log });
  if (!handled.ok) return handled;
  const { sim, reaction } = handled;
  // Asking for a case leaves the planning itself still to answer.
  if (!handled.further) m.status = 'answered';
  // Heads moved or added by a choice are not lost to attrition: remember the groups as they are now.
  remember(s, sim);
  return { ok: true, level: s, sim, log, reaction };
}
