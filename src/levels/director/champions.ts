import type { Effect, SimState } from '../../sim';
import type { Personality } from '../../personalities';
import { askBias, nextLine } from './asks';
import { leaderOf, pick } from './core';
import { DIRECTOR_TUNING as T } from './tuning';
import type { Bet, BetFit, BetOffer, DirectorState } from './types';

const FITS: readonly BetFit[] = ['easily', 'within reach', 'a stretch', 'too much'];

/** The live bets a senior manager leads: those on the groups they lead now. */
export const betsLedBy = (s: DirectorState, sim: SimState, leadId: string): Bet[] => s.bets.filter((b) => leaderOf(sim, b.groupId) === leadId && sim.projects[b.projectId]?.status === 'active');

/** How the bets a senior manager led came out, oldest first. */
export const betsLed = (s: DirectorState, leadId: string) => s.betResults.filter((r) => r.leadId === leadId);

/** Whether any group could carry any of the bets, at a stretch. */
// @spec DIR-BET-011
export const carryable = (fit: Record<string, Record<string, BetFit>>): boolean => Object.values(fit).some((groups) => Object.values(groups).some((f) => f !== 'too much'));

/**
 * Who wants each bet: a senior manager who wants to lead it, no one wanting two, or else the peer whose organization it
 * touches. Someone who asks for more than they need also wants what their group can't carry, and a second bet.
 */
// @spec DIR-BET-006
export function drawChampions(s: DirectorState, sim: SimState, offers: BetOffer[], fit: Record<string, Record<string, BetFit>>): void {
  const taken = new Set<string>();
  for (const o of offers) {
    const wanting = s.groupIds.flatMap((g) => {
      const leadId = leaderOf(sim, g);
      const could = fit[o.id]?.[g];
      if (!leadId || !could || taken.has(leadId)) return [];
      const keen = askBias(s, leadId) > 0;
      return keen || (could !== 'too much' && betsLedBy(s, sim, leadId).length === 0) ? [{ leadId, could }] : [];
    });
    // Whoever's group could carry it speaks up first; one who couldn't is heard when nobody else wants it.
    const able = wanting.filter((w) => w.could !== 'too much');
    if (wanting.length) {
      o.championId = pick(s, able.length ? able : wanting).leadId;
      taken.add(o.championId);
      s.learnedWants[o.championId] = true;
    } else if (o.peerId) o.championId = o.peerId;
    if (o.championId) o.why = nextLine(s, `why:${sim.people[o.championId]!.want}`);
    if (o.championId) o.voice = nextLine(s, `champion:${sim.people[o.championId]!.role === 'peer' ? 'peer:' : ''}${sim.people[o.championId]!.personality ?? 'steady'}`);
  }
}

/** How well their group could carry a bet, as its champion tells it: better than it is, from one who asks for more than they need. */
// @spec DIR-BET-006
export function claimed(s: Pick<DirectorState, 'asking'>, leadId: string, could: BetFit): BetFit {
  const bias = s.asking?.[leadId] ?? 0;
  return FITS[Math.max(0, Math.min(FITS.length - 1, FITS.indexOf(could) - Math.sign(bias)))]!;
}

const person = (id: string, field: 'trust' | 'motivation' | 'skill', amount: number, historyNote?: string): Effect => ({ type: 'value', target: { kind: 'person', id }, field, amount, cause: { kind: 'action', actionId: 'director.bets' }, ...(historyNote && { historyNote }) });

/** What funding does to people: whoever is given a bet, whoever wanted one that went to someone else, or that nobody got. */
// @spec DIR-BET-007, DIR-BET-008
export function betPeople(s: DirectorState, sim: SimState, offers: readonly BetOffer[], plan: Record<string, string>): Effect[] {
  const c = T.champion;
  return offers.flatMap((o): Effect[] => {
    const group = plan[o.id];
    const leadId = group ? leaderOf(sim, group) : null;
    const champion = o.championId && sim.people[o.championId]?.status === 'active' ? o.championId : undefined;
    const peer = champion !== undefined && sim.people[champion]!.role === 'peer';
    const given: Effect[] = leadId ? [person(leadId, 'trust', leadId === champion ? c.givenTrust : 0, `Was given ${o.name} to lead`), ...(leadId === champion ? [person(leadId, 'motivation', c.givenMotivation)] : [])] : [];
    if (!champion || champion === leadId) return given;
    if (peer) return [...given, leadId ? person(champion, 'trust', c.peerFunded, `Wanted ${o.name} done, and you funded it`) : person(champion, 'trust', -c.peerUnfunded, `Wanted ${o.name} done, and you didn't fund it`)];
    return [...given, leadId ? person(champion, 'trust', -c.passedTrust, `Wanted to lead ${o.name}, and saw it go to ${sim.people[leadId]!.name}`) : person(champion, 'trust', -c.unfundedTrust, `Wanted to lead ${o.name}, and it wasn't funded`)];
  });
}

/** How a quarter's work on a bet goes by who leads it, as a share of its scope: wanting it, not having asked, and a second one. */
// @spec DIR-BET-009
export function leadership(s: DirectorState, sim: SimState, bet: Bet): number {
  const c = T.champion;
  const leadId = leaderOf(sim, bet.groupId);
  const own = leadId !== null && leadId === bet.championId;
  const keen = own && (s.asking?.[leadId] ?? 0) > 0;
  const second = leadId !== null && betsLedBy(s, sim, leadId).length > 1;
  return (own ? (keen ? -c.keenSlow : c.wantedSpeed) : -c.unaskedSlow) - (second ? c.secondSlow : 0);
}

/** What a bet that landed or failed does to whoever leads it. */
// @spec DIR-BET-010
export function betOutcome(sim: SimState, bet: Bet, landed: boolean): { leadId?: string; effects: Effect[] } {
  const c = T.champion;
  const leadId = leaderOf(sim, bet.groupId);
  if (!leadId) return { effects: [] };
  const name = sim.projects[bet.projectId]?.name ?? 'a bet';
  return { leadId, effects: landed ? [person(leadId, 'motivation', c.landedMotivation, `Landed ${name}`), person(leadId, 'skill', c.landedSkill)] : [person(leadId, 'motivation', -c.failedMotivation, `Led ${name}, and it ${sim.projects[bet.projectId]?.status === 'completed' ? 'shipped too late' : 'failed'}`)] };
}

type Lines = Record<Personality, readonly string[]>;
/** How each kind of senior manager asks to lead a bet; `{bet}` is its name. */
const WANTS_IT: Lines = {
  ambitious: ['"{bet} is the one people will remember. I want it."', '"Put my name on {bet}."', '"I’ve already sketched {bet}. Say the word."'],
  quiet: ['"I’d like {bet}, if nobody minds."', '"I’ve been reading about {bet}. I could see us doing it."', '"{bet} would suit us, I think."'],
  eager: ['"Ooh, {bet}! Can it be us?"', '"We’d have so much fun with {bet}."', '"Pick us for {bet}! Please?"'],
  steady: ['"{bet} fits what my people are good at."', '"There’s room here for {bet}, and the rest keeps moving."', '"I’d put {bet} with us, and I’d say that if it weren’t mine."'],
  blunt: ['"Give me {bet}. You’ll get it."', '"{bet}. Mine. I’d rather ask than hope."', '"I want {bet}, and I’ll tell you early if it slips."'],
  anxious: ['"I know it’s a lot, but I’d like to try {bet}."', '"I’d worry about {bet} either way. I’d rather it was ours."', '"If you think we’re ready for {bet}, I’d like it."'],
};
/** Why, from what they want of the job. */
const BECAUSE: Record<string, readonly string[]> = {
  growth: ['"I’d learn more from it than from what’s on my plate."', '"It’s bigger than what I have, which is the point."', '"I want to find out if I can."'],
  recognition: ['"It would be good to be seen doing it."', '"My people could use something others notice."', '"It’s the kind of work that gets talked about."'],
  stability: ['"I’d sooner it came to us than landed on us later."', '"We know that ground. Fewer surprises."', '"It would settle what we’re doing for the year."'],
  autonomy: ['"Let me run it my way and I’ll answer for it."', '"I’d want room to decide how."', '"You wouldn’t need to check on it every week."'],
};
/** How a peer asks for a bet that touches them to be done at all. */
const NEEDS_IT: Lines = {
  ambitious: ['"My plans lean on {bet}. I need it to exist."', '"{bet} helps us both look good."', '"I’ve told my people {bet} is coming."'],
  quiet: ['"We’d be glad of {bet}, whoever does it."', '"{bet} would save my people some trouble."', '"I hope you’ll find room for {bet}."'],
  eager: ['"My people keep asking about {bet}!"', '"{bet} would make our year."', '"Say yes to {bet}, go on."'],
  steady: ['"{bet} would take a weight off my organization."', '"We’ve planned around {bet} either way."', '"I’d like to see {bet} done properly."'],
  blunt: ['"I need {bet}. I don’t care who does it."', '"No {bet}, no deal on our side either."', '"Fund {bet} and we stop bothering you."'],
  anxious: ['"I’m nervous what happens to us without {bet}."', '"I don’t like to push, but {bet} matters here."', '"We’re a bit exposed until {bet} lands."'],
};

/** A bet's champion in their own words. */
// @spec DIR-BET-006
export function championVoice(sim: SimState, o: Pick<BetOffer, 'name' | 'championId' | 'voice' | 'why'>): string {
  const p = sim.people[o.championId!]!;
  const personality = (p.personality ?? 'steady') as Personality;
  const at = (lines: readonly string[], n = 0) => lines[n % lines.length]!;
  if (p.role === 'peer') return at(NEEDS_IT[personality] ?? NEEDS_IT.steady, o.voice).replaceAll('{bet}', o.name);
  return `${at(WANTS_IT[personality] ?? WANTS_IT.steady, o.voice).replaceAll('{bet}', o.name)} ${at(BECAUSE[p.want] ?? BECAUSE.growth!, o.why)}`;
}

