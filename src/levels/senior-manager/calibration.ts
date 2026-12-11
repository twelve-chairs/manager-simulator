import { PERFORMANCE_LEVELS, RATINGS, applyEffects, shown, type ChangeLogEntry, type Effect, type Rating, type SimState } from '../../sim';
import { caseEffects, casesLine, gaveWay, rememberCases } from './cases';
import { leadOf } from './core';
import { remember } from './review';
import { SENIOR_TUNING } from './tuning';
import type { CalibrationEntry, RatingCounts, SeniorMoment, SeniorState } from './types';

const T = SENIOR_TUNING;
type Result<X> = ({ ok: true } & X) | { ok: false; error: string };

const empty = (): RatingCounts => ({ unrated: 0, below: 0, partial: 0, meets: 0, exceeds: 0, outstanding: 0 });
const heads = (c: RatingCounts) => RATINGS.reduce((n, r) => n + c[r], 0);
/** The average rating, in steps from below (0) to outstanding (4). */
export const meanStep = (c: RatingCounts) => {
  const n = heads(c);
  return n ? RATINGS.reduce((sum, r, i) => sum + i * c[r], 0) / n : 0;
};

/**
 * The ratings a team's delivery corresponds to: its health and skill earn it a place between two ratings, and its heads
 * split between them by how far it has climbed from the lower toward the higher, with some a rating either side, so a
 * team's top ratings grow steadily as it gets better rather than all at once.
 */
// @spec SENIOR-CAL-001, SENIOR-CAL-013
export function deliveredRatings(sim: SimState, teamId: string): RatingCounts {
  const a = sim.teams[teamId]!.aggregate!;
  const score = a.skill * 0.5 + a.motivation * 0.3 + (100 - a.stress) * 0.2;
  const t = T.deliveryThresholds;
  const base = t.filter((x) => score >= x).length;
  const lower = base === 0 ? 0 : t[base - 1]!;
  const upper = base === t.length ? 100 : t[base]!;
  const climbed = base === t.length ? 0 : Math.max(0, Math.min(1, (score - lower) / (upper - lower)));
  const spread = Math.floor(a.headcount * T.deliverySpread);
  const middle = a.headcount - 2 * spread;
  const up = Math.round(middle * climbed);
  const counts = empty();
  counts[RATINGS[Math.max(0, base - 1)]!] += spread;
  counts[RATINGS[Math.min(4, base + 1)]!] += spread + up;
  counts[RATINGS[base]!] += middle - up;
  return counts;
}

/** A manager's proposal: their team's delivery, every head raised by their leniency. */
function propose(delivered: RatingCounts, leniency: number): RatingCounts {
  const counts = empty();
  RATINGS.forEach((r, i) => (counts[RATINGS[Math.min(4, i + leniency)]!] += delivered[r]));
  return counts;
}

/** The calibration moment's entries, one per team in the group. */
export function calibrationEntries(level: SeniorState, sim: SimState): CalibrationEntry[] {
  return level.teamIds.map((teamId) => {
    const managerId = leadOf(level, sim, teamId);
    const delivered = deliveredRatings(sim, teamId);
    // @spec SENIOR-CAL-010
    // Expectations set the month before take a step off every manager's leniency for this calibration.
    const prepared = level.calibrationPrepared !== undefined && sim.week - level.calibrationPrepared <= SENIOR_TUNING.weeksPerMonth;
    const leniency = Math.max(0, (managerId ? (level.leniency[managerId] ?? 0) : 0) - (prepared ? SENIOR_TUNING.prepLeniency : 0));
    return { teamId, managerId, delivered, proposed: propose(delivered, leniency), final: null };
  });
}

/** Re-rate effects that turn a team's ratings now into the settled ones. */
function reRates(sim: SimState, teamId: string, target: RatingCounts): Effect[] {
  const now = { ...sim.teams[teamId]!.aggregate!.ratings };
  const effects: Effect[] = [];
  for (const from of PERFORMANCE_LEVELS) {
    for (const to of RATINGS) {
      if (from === to) continue;
      const surplus = now[from] - (from === 'unrated' ? 0 : target[from]);
      const deficit = target[to] - now[to];
      const count = Math.min(surplus, deficit);
      if (count <= 0) continue;
      effects.push({ type: 'reRate', teamId, from, to, count, cause: { kind: 'action', actionId: 'senior.calibration' } });
      now[from] -= count;
      now[to] += count;
    }
  }
  return effects;
}

const TOP: Rating[] = ['exceeds', 'outstanding'];
const topOf = (c: RatingCounts) => TOP.reduce((n, r) => n + c[r], 0);

/**
 * The most top ratings the group may hold: its curve's share of the heads across its teams, rounded down; for an
 * exceptionally strong group, stretched to `shortfall` short of the top ratings its teams delivered: the room's cut, which
 * varies from one calibration to the next.
 */
// @spec SENIOR-CAL-001
export function curveOf(level: SeniorState, sim: SimState, shortfall: number = T.curveMaxShortfall): number {
  const teams = level.teamIds.filter((id) => sim.teams[id]?.aggregate);
  const heads = teams.reduce((n, id) => n + sim.teams[id]!.aggregate!.headcount, 0);
  const delivered = teams.reduce((n, id) => n + topOf(deliveredRatings(sim, id)), 0);
  return Math.max(Math.floor(T.curveShare * heads), delivered - shortfall);
}

/** What letting the room trim costs, and what it doesn't. */
// @spec SENIOR-CAL-014
const TRIM_LABEL = 'Let the room trim to the curve: it picks whose go without asking, and those teams lose more motivation, and their managers more trust, than if you had chosen';

/** The choices once calibration is settled over the curve. */
export const CURVE_CHOICES = [
  // The player met when the room holds an exception at the line manager's calibration; here the label leaves it to them.
  { id: 'argue', label: 'Argue for an exception: if every top rating is one its team delivered, the room listens, for a little of your reputation; if any is more than its team delivered, the room sees it' },
  { id: 'trim', label: TRIM_LABEL },
];

/** The same, after an argument at the last calibration: the room doesn't hold one twice running. */
// @spec SENIOR-CAL-009
export const CURVE_CHOICES_AGAIN = [{ id: 'trim', label: TRIM_LABEL }];

/** What calibration says when the room would not hold an exception. */
// @spec SENIOR-CAL-009
export const arguedLine = (level: SeniorState, week: number) => (arguedRecently(level, week) ? ' You argued for an exception last time, and the room won’t hold one twice running: what goes over the curve, someone gives up.' : '');

/** Whether the player argued for an exception recently enough that the room remembers it. */
function arguedRecently(level: SeniorState, week: number) {
  return week - level.lastArgued < T.curveMemoryWeeks;
}

/** The choices the room would offer if calibration were settled over the curve now. */
// @spec SENIOR-CAL-009, SENIOR-CAL-012
export const curveChoicesFor = (level: SeniorState, week: number) => (arguedRecently(level, week) ? CURVE_CHOICES_AGAIN : CURVE_CHOICES);

/**
 * The order the room trims in, applied to `entries`' counts as `pick` reads them: one top-rated head at a time to meets,
 * an exceeds before an outstanding, from the team furthest above what it delivered, then the one with the most top
 * ratings, ties broken by team id. Returns the rating steps it took.
 */
function trimTo(entries: { teamId: string; delivered: RatingCounts; counts: RatingCounts }[], room: number): number {
  let steps = 0;
  while (entries.reduce((n, e) => n + topOf(e.counts), 0) > room) {
    const e = entries
      .filter((x) => topOf(x.counts) > 0)
      .sort((a, b) => meanStep(b.counts) - meanStep(b.delivered) - (meanStep(a.counts) - meanStep(a.delivered)) || topOf(b.counts) - topOf(a.counts) || (a.teamId < b.teamId ? -1 : 1))[0]!;
    const from: Rating = e.counts.exceeds > 0 ? 'exceeds' : 'outstanding';
    e.counts[from] -= 1;
    e.counts.meets += 1;
    steps += RATINGS.indexOf(from) - RATINGS.indexOf('meets');
  }
  return steps;
}

/**
 * Records how far the settled ratings strayed from what the teams delivered, in rating steps per head of the group,
 * leaving out steps down no more than trimming the delivered ratings to the curve would take.
 */
// @spec SENIOR-END-003
function record(level: SeniorState, moment: SeniorMoment, week: number) {
  const entries = moment.calibration!;
  let over = 0;
  let under = 0;
  let heads = 0;
  for (const e of entries) {
    const n = RATINGS.reduce((k, r) => k + e.final![r], 0);
    // In whole rating steps, so a settlement on the evidence scores exactly.
    const d = RATINGS.reduce((k, r, i) => k + i * (e.final![r] - e.delivered[r]), 0);
    if (d > 0) over += d;
    else under -= d;
    heads += n;
  }
  const forced = trimTo(entries.map((e) => ({ teamId: e.teamId, delivered: e.delivered, counts: { ...e.delivered } })), moment.curve ?? Infinity);
  level.calibrations.push({ week, gap: heads ? (over + Math.max(0, under - forced)) / heads : 0 });
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Where a settled calibration landed: each team's top ratings against what it delivered, then the group's against the curve. */
// @spec SENIOR-CAL-019
function whereSettled(sim: SimState, moment: SeniorMoment): string {
  const entries = moment.calibration!;
  const teams = entries.map((e) => {
    const top = topOf(e.final!);
    const gap = top - topOf(e.delivered);
    const said = gap === 0 ? 'what it delivered' : `${Math.abs(gap)} ${gap > 0 ? 'more' : 'fewer'} than it delivered`;
    return `${sim.teams[e.teamId]?.name ?? e.teamId}: ${plural(top, 'top rating')}, ${said}`;
  });
  const held = entries.reduce((n, e) => n + topOf(e.final!), 0);
  const curve = moment.curve === undefined ? '' : `, and the curve allows ${moment.curve}`;
  return `${teams.join('; ')}. The group holds ${plural(held, 'top rating')}${curve}.`;
}

/** Records where calibration settled for the month's recap, under what came of it. */
function tellSettled(level: SeniorState, sim: SimState, moment: SeniorMoment) {
  const opening = moment.quiet ? 'Calibration settled itself: every manager proposed what their team delivered, and the curve had room.' : 'Calibration settled.';
  level.followUps = [...(level.followUps ?? []), { week: sim.week, text: `${opening} ${whereSettled(sim, moment)}` }];
}

/** What a reaction adds once calibration is answered: where it settled. */
export function settledLine(level: SeniorState, sim: SimState, momentId: string): string {
  const moment = level.moments.find((m) => m.id === momentId);
  return moment?.kind === 'calibration' && moment.status === 'answered' ? ` Where it settled: ${whereSettled(sim, moment)}` : '';
}

/** Once every team is calibrated: answered within the curve, or held open over it for the room. */
// @spec SENIOR-CAL-006
function finish(level: SeniorState, sim: SimState, moment: SeniorMoment, week: number) {
  const entries = moment.calibration!;
  if (entries.some((e) => !e.final)) return;
  const held = entries.reduce((n, e) => n + topOf(e.final!), 0);
  if (moment.curve !== undefined && held > moment.curve) {
    moment.overCurve = { held, room: moment.curve };
    moment.choices = curveChoicesFor(level, week);
    return;
  }
  moment.status = 'answered';
  rememberCases(level, entries, week);
  record(level, moment, week);
  tellSettled(level, sim, moment);
}

/** What the reaction adds when calibration is settled over the curve: how far over, and the question that remains. */
export function overCurveLine(level: SeniorState, momentId: string): string {
  const over = level.moments.find((m) => m.id === momentId)?.overCurve;
  return over ? ` But the group now holds ${over.held} top ratings, and the curve allows ${over.room}.` : '';
}

const CALIBRATION_CAUSE = { kind: 'action' as const, actionId: 'senior.calibration' };

const topRatings = (n: number) => (n === 1 ? 'a top rating' : `${n} top ratings`);

/**
 * The room's trim of a calibration over the curve: the effects of each trimmed team's new ratings, motivation and its
 * manager's trust, applied to the moment's entries, and the teams that lost top ratings, in words.
 */
function roomTrim(sim: SimState, moment: SeniorMoment): { effects: Effect[]; lost: string[] } {
  const effects: Effect[] = [];
  const lost: string[] = [];
  const entries = moment.calibration!.map((e) => ({ teamId: e.teamId, delivered: e.delivered, counts: { ...e.final! }, was: e }));
  trimTo(entries, moment.curve!);
  for (const e of entries) {
    const cut = topOf(e.was.final!) - topOf(e.counts);
    if (cut === 0) continue;
    const unfair = (c: RatingCounts) => Math.round(Math.abs(meanStep(c) - meanStep(e.delivered)) * T.calUnfairMotivation);
    const before = unfair(e.was.final!);
    const after = unfair(e.counts);
    effects.push(...reRates(sim, e.teamId, e.counts));
    if (after !== before) effects.push({ type: 'value', target: { kind: 'team', id: e.teamId }, field: 'motivation', amount: before - after, cause: CALIBRATION_CAUSE });
    const m = e.was.managerId;
    if (m && sim.people[m]?.status === 'active') effects.push({ type: 'value', target: { kind: 'person', id: m }, field: 'trust', amount: -cut * T.calTrustPerHead, cause: CALIBRATION_CAUSE });
    // @spec SENIOR-CAL-017
    // Whoever the team's last top rating is: when the player had not already held it back, the room just did.
    if (gaveWay(e, e.counts)) {
      const already = gaveWay(e, e.was.final!);
      effects.push(...caseEffects(sim, already ? { ...e.was, case: undefined } : e.was, true, true));
    }
    e.was.final = e.counts;
    lost.push(`${sim.teams[e.teamId]!.name} loses ${topRatings(cut)}`);
  }
  return { effects, lost };
}

/** Arguing for an exception, or letting the room trim, once calibration is settled over the curve. */
// @spec SENIOR-CAL-007, SENIOR-CAL-008
export function settleCurve(level: SeniorState, sim: SimState, momentId: string, choice: 'argue' | 'trim'): Result<{ level: SeniorState; sim: SimState; log: ChangeLogEntry[]; reaction: string }> {
  const found = level.moments.find((m) => m.id === momentId);
  if (found?.kind !== 'calibration' || found.status !== 'open' || !found.overCurve) return { ok: false, error: `moment ${momentId} is not calibration over the curve` };
  const s = structuredClone(level);
  const moment = s.moments.find((m) => m.id === momentId)!;
  const argued = choice === 'argue';
  const again = arguedRecently(level, sim.week);
  // The room judges the case on what the teams delivered, not on the player's standing alone.
  const inflated = moment.calibration!.filter((e) => e.final && topOf(e.final) > topOf(e.delivered));
  const earned = inflated.length === 0;
  const cost = earned ? Math.ceil(T.curveExceptionCost / 2) : T.curveExceptionCost;
  const effects: Effect[] = argued ? [{ type: 'value', target: { kind: 'player' }, field: 'reputation', amount: -cost, cause: CALIBRATION_CAUSE }] : [];
  const holds = argued && !again && earned && sim.player.reputation >= T.curveExceptionReputation;
  if (argued) s.lastArgued = sim.week;
  let reaction = 'It costs you in the room, but the exception holds: every top rating you settled on stands.';
  if (!holds) {
    const trimmed = roomTrim(sim, moment);
    effects.push(...trimmed.effects);
    const teamName = (e: (typeof inflated)[number]) => sim.teams[e.teamId]?.name ?? e.teamId;
    const seen = inflated.map(teamName);
    const heard = !argued ? '' : earned ? 'The room hears you out and holds the curve. ' : `The room sees that ${seen.length === 1 ? `${seen[0]}'s ratings are` : `${seen.slice(0, -1).join(', ')} and ${seen.at(-1)}'s ratings are`} more than ${seen.length === 1 ? 'it' : 'they'} delivered, and holds the curve. `;
    reaction = `${heard}The room trims to the curve: ${trimmed.lost.join(', ')}.`;
  }
  // Those held back last time who keep theirs are known only now.
  for (const e of moment.calibration!) if (!gaveWay(e, e.final!)) effects.push(...caseEffects(sim, e, false, false));
  const r = applyEffects(sim, effects);
  if (!r.ok) return { ok: false, error: r.error.message };
  moment.status = 'answered';
  delete moment.overCurve;
  rememberCases(s, moment.calibration!, sim.week);
  record(s, moment, sim.week);
  tellSettled(s, r.state, moment);
  remember(s, r.state);
  return { ok: true, level: s, sim: r.state, log: r.log, reaction: `${reaction}${casesLine(moment.calibration!)}${settledLine(s, r.state, momentId)}` };
}

export type CalibrationMove = { from: Rating; to: Rating; count: number };

/** Settles one team's ratings: its manager's proposal, with heads moved a rating up or down. */
// @spec SENIOR-CAL-002, SENIOR-CAL-003, SENIOR-CAL-004
export function calibrateTeam(level: SeniorState, sim: SimState, momentId: string, teamId: string, moves: CalibrationMove[]): Result<{ level: SeniorState; sim: SimState; log: ChangeLogEntry[]; reaction: string }> {
  const found = level.moments.find((m) => m.id === momentId);
  if (found?.kind !== 'calibration' || found.status !== 'open') return { ok: false, error: `moment ${momentId} is not an open calibration` };
  const entry = found.calibration!.find((e) => e.teamId === teamId);
  if (!entry || entry.final) return { ok: false, error: `team ${teamId} has no calibration waiting` };
  if (!Array.isArray(moves)) return { ok: false, error: 'moves must be a list' };
  const applied = applyMoves(entry.proposed, moves);
  if (!applied.ok) return applied;
  const { final, down } = applied;

  const s = structuredClone(level);
  const moment = s.moments.find((m) => m.id === momentId)!;
  const settled = moment.calibration!.find((e) => e.teamId === teamId)!;
  settled.final = final;
  // @spec SENIOR-CAL-011
  // A lenient manager corrected takes it on board for good while they trust the player; one who doesn't keeps inflating.
  const m = settled.managerId;
  const corrected = down > 0 && m !== null && (s.leniency[m] ?? 0) > 0 && sim.people[m]?.status === 'active';
  const learns = corrected && sim.people[m]!.trust >= T.correctionTrust;
  if (learns) s.leniency[m] = s.leniency[m]! - 1;
  const effects = [...reRates(sim, teamId, final), ...settlementEffects(sim, settled, final, moves.length, down, learns), ...(gaveWay(settled, final) ? caseEffects(sim, settled, true, false) : [])];
  const r = applyEffects(sim, effects);
  if (!r.ok) return { ok: false, error: r.error.message };
  finish(s, sim, moment, sim.week);
  const kept = moment.status === 'answered' ? moment.calibration!.filter((e) => !gaveWay(e, e.final!)).flatMap((e) => caseEffects(r.state, e, false, false)) : [];
  const done = applyEffects(r.state, kept);
  if (!done.ok) return { ok: false, error: done.error.message };
  remember(s, done.state);
  const who = settled.managerId ? r.state.people[settled.managerId]!.name : 'The team';
  return { ok: true, level: s, sim: done.state, log: [...r.log, ...done.log], reaction: `${settledReaction(who, moves.length, down, corrected ? learns : undefined)}${moment.status === 'answered' ? casesLine(moment.calibration!) : ''}${settledLine(s, done.state, momentId)}` };
}

/** A team's proposal with the player's moves applied, one rating at a time, and how many heads went down; or why a move is refused. */
function applyMoves(proposed: RatingCounts, moves: CalibrationMove[]): Result<{ final: RatingCounts; down: number }> {
  const final = { ...proposed };
  let down = 0;
  for (const move of moves) {
    const from = RATINGS.indexOf(move?.from);
    const to = RATINGS.indexOf(move?.to);
    if (from < 0 || to < 0) return { ok: false, error: `${shown(move?.from)} or ${shown(move?.to)} is not a rating` };
    if (Math.abs(from - to) !== 1) return { ok: false, error: 'heads move one rating at a time' };
    if (!Number.isInteger(move.count) || move.count < 1 || move.count > final[move.from]) return { ok: false, error: `there are not ${shown(move.count)} heads at ${move.from} to move` };
    final[move.from] -= move.count;
    final[move.to] += move.count;
    if (to < from) down += move.count;
  }
  return { ok: true, final, down };
}

/** What a team's settlement does beyond its ratings: its manager pleased or less trusting, the team's sense of fairness. */
function settlementEffects(sim: SimState, entry: CalibrationEntry, final: RatingCounts, moved: number, down: number, learns = false): Effect[] {
  const effects: Effect[] = [];
  const m = entry.managerId;
  if (m && sim.people[m]?.status === 'active') {
    if (moved === 0) effects.push({ type: 'value', target: { kind: 'person', id: m }, field: 'motivation', amount: T.calAcceptMotivation, cause: CALIBRATION_CAUSE });
    if (down > 0) effects.push({ type: 'value', target: { kind: 'person', id: m }, field: 'trust', amount: -down * T.calTrustPerHead, cause: CALIBRATION_CAUSE, ...(learns && { historyNote: 'Had their ratings set back to what the team delivered, and took it on board' }) });
  }
  const unfair = Math.round(Math.abs(meanStep(final) - meanStep(entry.delivered)) * T.calUnfairMotivation);
  if (unfair) effects.push({ type: 'value', target: { kind: 'team', id: entry.teamId }, field: 'motivation', amount: -unfair, cause: CALIBRATION_CAUSE });
  return effects;
}

/** How a team's manager takes its settlement. */
function settledReaction(who: string, moved: number, down: number, learns?: boolean): string {
  if (moved === 0) return `${who} is pleased the ratings stand.`;
  if (down === 0) return `${who} takes the higher ratings gladly.`;
  if (learns === undefined) return `${who} argues for their people, then accepts it.`;
  return learns ? `${who} argues for their people, then accepts it, and says they'll rate closer to the evidence next time.` : `${who} argues for their people, then accepts it. Nothing suggests they'll rate differently next time.`;
}

/** Settles every team still waiting: their managers' proposals stand. */
// @spec SENIOR-CAL-005
export function acceptRemaining(level: SeniorState, sim: SimState, momentId: string): Result<{ level: SeniorState; sim: SimState; log: ChangeLogEntry[] }> {
  let l = level;
  let s = sim;
  const log: ChangeLogEntry[] = [];
  const moment = level.moments.find((m) => m.id === momentId);
  for (const e of moment?.calibration ?? []) {
    if (e.final) continue;
    const r = calibrateTeam(l, s, momentId, e.teamId, []);
    if (!r.ok) return r;
    l = r.level;
    s = r.sim;
    log.push(...r.log);
  }
  return { ok: true, level: l, sim: s, log };
}
