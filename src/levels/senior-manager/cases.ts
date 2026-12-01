import { NAMES, band } from '../line-manager';
import type { Personality } from '../../personalities';
import type { Effect, SimState } from '../../sim';
import { leadOf, unusedName } from './core';
import { SENIOR_TUNING as T } from './tuning';
import type { CalibrationEntry, CaseGround, RatingCase, SeniorState } from './types';

const CAUSE = { kind: 'action' as const, actionId: 'senior.calibration' };

/** A manager's word for whoever their team's last top rating is, by what stands behind it. */
const VOICES: Record<Personality, Record<CaseGround, string>> = {
  ambitious: {
    again: '“{name} gave theirs up last time. I told them it was once.”',
    leaving: '“Lose this one and I lose {name}. They’ve had the call already.”',
    unseen: '“{name} held the thing up while others shipped on top of it. I want that seen.”',
    waits: '“{name} earned it. They’d also get it next time, and they know that.”',
  },
  quiet: {
    again: '“It was {name} last time too.”',
    leaving: '“{name} has gone quiet. I don’t think they’re staying for much less.”',
    unseen: '“Most of what {name} did won’t be in the numbers.”',
    waits: '“{name} would understand, I think.”',
  },
  eager: {
    again: '“{name} took it so well last time! I can’t ask them twice.”',
    leaving: '“Please, not {name}! They’ve been talking to another company.”',
    unseen: '“You should have seen {name} on those nights! Nobody did.”',
    waits: '“{name} would be thrilled, and they’d be fine without it!”',
  },
  steady: {
    again: '“{name} went without last time. Twice running would be hard to explain.”',
    leaving: '“{name} has another offer. This would settle it one way or the other.”',
    unseen: '“{name} did the work under the work. It deserves the rating.”',
    waits: '“{name} got there this half for the first time. It would keep.”',
  },
  blunt: {
    again: '“{name}. Same as last time. Pick somebody else.”',
    leaving: '“Cut {name} and you’ll be hiring.”',
    unseen: '“{name} cleaned up everyone’s mess. It shows nowhere. I’m telling you.”',
    waits: '“{name} earned it, just. If one has to go, it’s that one.”',
  },
  anxious: {
    again: '“I promised {name} it wouldn’t be them again. I shouldn’t have.”',
    leaving: '“I’m worried about {name}. I think they’re already half gone.”',
    unseen: '“I should have said more about {name}’s work. It kept us standing.”',
    waits: '“{name} might not mind. I’d still rather not be the one to say it.”',
  },
};

const topOf = (c: CalibrationEntry['delivered']) => c.exceeds + c.outstanding;

/** What stands behind a team's last top rating, from the team as it is now. */
function groundOf(s: SeniorState, sim: SimState, teamId: string): CaseGround {
  const a = sim.teams[teamId]!.aggregate!;
  const held = s.heldBack?.[teamId];
  if (held && sim.week - held.week <= T.calCaseWeeks) return 'again';
  if (band(a.attritionRisk) >= 2) return 'leaving';
  return band(a.motivation) >= 3 ? 'waits' : 'unseen';
}

/** Whose a team's last top rating is: whoever gave one up last time, one of the player's first team while they are in it, or someone new. */
function nameOf(s: SeniorState, sim: SimState, teamId: string, ground: CaseGround, taken: string[]): string {
  if (ground === 'again') return s.heldBack![teamId]!.name;
  const last = s.heldBack?.[teamId]?.name;
  const known = (s.firstTeam ?? []).map((id) => sim.people[id]).filter((p) => p?.status === 'active' && p.teamId === teamId && p.id !== leadOf(s, sim, teamId) && p.name !== last && !taken.includes(p.name));
  const p = known.length ? known[Math.floor(sim.week / T.weeksPerMonth) % known.length] : undefined;
  return p?.name ?? unusedName(s, NAMES.people, [...Object.values(sim.people).map((x) => x.name), ...taken, ...(last ? [last] : [])]);
}

/** The person behind each team's last top rating, for the teams that earned any. */
// @spec SENIOR-CAL-016
export function withCases(s: SeniorState, sim: SimState, entries: CalibrationEntry[]): CalibrationEntry[] {
  const taken: string[] = [];
  return entries.map((e) => {
    if (topOf(e.delivered) === 0) return e;
    const ground = groundOf(s, sim, e.teamId);
    const name = nameOf(s, sim, e.teamId, ground, taken);
    taken.push(name);
    const who = e.managerId ? sim.people[e.managerId] : undefined;
    const voice = who ? (VOICES[(who.personality ?? 'steady') as Personality] ?? VOICES.steady)[ground].replace('{name}', name) : '';
    return { ...e, case: { name, ground, voice } satisfies RatingCase };
  });
}

/** Whether a team's ratings hold fewer top ratings than it earned: its last one gave way. */
export const gaveWay = (e: Pick<CalibrationEntry, 'delivered'>, counts: CalibrationEntry['delivered']) => topOf(counts) < topOf(e.delivered);

/** What a team's last top rating giving way costs, by whose it is, and more when the room took it; or what keeping it is worth to someone held back last time. */
// @spec SENIOR-CAL-017
export function caseEffects(sim: SimState, e: CalibrationEntry, gave: boolean, room: boolean): Effect[] {
  if (!e.case) return [];
  const team = (field: 'motivation' | 'attritionRisk', amount: number): Effect => ({ type: 'value', target: { kind: 'team', id: e.teamId }, field, amount, cause: CAUSE });
  if (!gave) return e.case.ground === 'again' ? [team('motivation', T.calCaseKept)] : [];
  const c = T.calCase[e.case.ground];
  const motivation = c.motivation + (room ? T.calRoomMotivation : 0);
  const trust = c.trust + (room ? T.calRoomTrust : 0);
  const m = e.managerId;
  return [
    ...(motivation ? [team('motivation', -motivation)] : []),
    ...(c.risk ? [team('attritionRisk', c.risk)] : []),
    ...(trust && m && sim.people[m]?.status === 'active' ? [{ type: 'value' as const, target: { kind: 'person' as const, id: m }, field: 'trust', amount: -trust, cause: CAUSE }] : []),
  ];
}

/** Remembers who gave a top rating up, and forgets one who kept theirs. */
export function rememberCases(s: SeniorState, entries: readonly CalibrationEntry[], week: number) {
  const heldBack = { ...s.heldBack };
  for (const e of entries) {
    if (e.case && e.final && gaveWay(e, e.final)) heldBack[e.teamId] = { week, name: e.case.name };
    else if (e.case?.ground === 'again') delete heldBack[e.teamId];
  }
  s.heldBack = heldBack;
}

/** What became of the people behind the last top ratings, in words. */
// @spec SENIOR-CAL-018
export function casesLine(entries: readonly CalibrationEntry[]): string {
  const gave = entries.filter((e) => e.case && e.final && gaveWay(e, e.final)).map((e) => e.case!);
  const kept = entries.filter((e) => e.case?.ground === 'again' && e.final && !gaveWay(e, e.final)).map((e) => e.case!.name);
  const how: Record<CaseGround, string> = { again: 'goes without for the second time running', leaving: 'goes without, and may not stay', unseen: 'goes without, and the work nobody saw stays unseen', waits: 'goes without, and takes it well' };
  return [...gave.map((c) => ` ${c.name} ${how[c.ground]}.`), ...kept.map((name) => ` ${name}, who went without last time, keeps theirs.`)].join('');
}
