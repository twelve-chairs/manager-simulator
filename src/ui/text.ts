import type { ProgressCause, ProjectMove } from '../levels/line-manager';
import { leaderOf } from '../levels/org';
import type { Run } from '../loop';
import type { AttritionDriver } from '../sim';
import { bandWord } from './bands';
/**
 * Emphasis: `*text*`, or `_text_` standing as its own word, with no space just inside the markers. Underscores inside
 * a word (deploy_job_runner) and doubled markers (**strong**) are not emphasis. Fixed patterns; never built from content.
 */
const STAR = /(?<!\*)\*(?![\s*])([^*\n]+?)(?<!\s)\*(?!\*)/g;
const UNDERSCORE = /(?<!\w)_(?![\s_])([^_\n]+?)(?<!\s)_(?!\w)/g;

/** The first emphasis at or after `from`: the earlier of the two markers' matches, `*` first when both start at once. */
function nextEmphasis(text: string, from: number): RegExpExecArray | null {
  STAR.lastIndex = from;
  const star = STAR.exec(text);
  UNDERSCORE.lastIndex = from;
  const underscore = UNDERSCORE.exec(text);
  if (!star) return underscore;
  return !underscore || star.index <= underscore.index ? star : underscore;
}

/**
 * Situation text with Markdown emphasis shown as `em` elements. Text is set as text, so nothing else in the string
 * has any meaning; an unmatched marker shows as written.
 */
// @spec UI-TEXT-002
export function emphasis(text: string): Node[] {
  const nodes: Node[] = [];
  let last = 0;
  for (let match = nextEmphasis(text, 0); match; match = nextEmphasis(text, last)) {
    nodes.push(document.createTextNode(text.slice(last, match.index)));
    const em = document.createElement('em');
    em.textContent = match[1]!;
    nodes.push(em);
    last = match.index + match[0].length;
  }
  nodes.push(document.createTextNode(text.slice(last)));
  return nodes.filter((n) => n.nodeType !== Node.TEXT_NODE || n.textContent !== '');
}

/** How a project shipped against its deadline: "on time", "1 week late", "3 weeks late". */
export function lateness(weeks: number): string {
  if (weeks <= 0) return 'on time';
  return weeks === 1 ? '1 week late' : `${weeks} weeks late`;
}

/** A share in words: the word for all, "none", or a percentage that never rounds to 100% or 0% short of either. */
export function shareWord(value: number, all: string): string {
  if (value >= 1) return all;
  if (value <= 0) return 'none';
  return `${Math.min(99, Math.max(1, Math.round(value * 100)))}%`;
}

/** A team's change in heads over the turn: "Atlas: 2 joined." or "Atlas: 1 left." */
export function headsChangeLine(x: { name: string; change: number }): string {
  const change = x.change > 0 ? `${x.change} joined` : `${-x.change} left`;
  return `${x.name}: ${change}.`;
}

/** A unit's losses over the last four quarters, where its risk is heading, and what that risk alone takes in a year. */
// @spec UI-QUIT-004
export function lossTrendLine(x: { name: string; byQuarter: number[]; total: number; risk: 'rising' | 'falling' | 'steady'; band?: number; perYear?: number }, afterLost = false): string {
  const perYear = x.perYear === undefined ? '' : x.perYear < 1 ? ', fewer than one a year at its size' : `, about ${x.perYear} a year at its size`;
  const level = x.band === undefined ? '' : (x.risk === 'steady' ? ` at ${bandWord('risk', x.band)}` : `, now ${bandWord('risk', x.band)}`) + perYear;
  const risk = `its risk of losing people is ${{ rising: 'rising', falling: 'falling', steady: 'holding' }[x.risk]}${level}`;
  // At the end of the unit's line under Who left, the unit is already named.
  if (afterLost) return `Over the last year, it has lost ${x.total} (${x.byQuarter.join(', ')}, oldest first), and ${risk}.`;
  return `${x.name} has lost ${x.total} over the last four quarters (${x.byQuarter.join(', ')}, oldest first), and ${risk}.`;
}

/** A unit's heads-lost line, with its year of losses at the end when the level reports one. */
// @spec UI-QUIT-004
export const withYear = (line: string, year?: Parameters<typeof lossTrendLine>[0]): string => (year ? `${line} ${lossTrendLine(year, true)}` : line);

/** What the player can see beside an ask for heads. */
// @spec UI-DIR-007
export function askFacts(a: { group: string; stress: number; motivation: number; seen: 'survey' | 'tour'; projects: number; behind: number; lost: number; joined: number; lostTo?: AttritionDriver }): string {
  const mood = `${bandWord('motivation', a.motivation)} and ${bandWord('stress', a.stress)} ${a.seen === 'tour' ? 'as you saw it' : 'at the survey'}`;
  const work = a.projects === 0 ? 'nothing on' : `${a.projects} ${a.projects === 1 ? 'project' : 'projects'}, ${a.behind || 'none'} behind`;
  const left = a.lost ? `; ${a.lost} left in the last half-year, mostly over ${a.lostTo === 'stress' ? 'the strain' : 'motivation'}` : '';
  const came = a.joined ? `; ${a.joined} joined at the last planning` : '';
  return `${a.group}: ${mood}; ${work}${left}${came}.`;
}

/** What became of the same senior manager's last ask, if anything. */
// @spec UI-DIR-007
export function askHistory(a: { last?: { promised: string; held: boolean; kept: number; made: number }; refused?: number }): string {
  if (a.refused !== undefined) return `Asked for ${a.refused} last time, and was told no.`;
  if (a.last) return `Last time they promised ${a.last.promised}. ${a.last.held ? 'It held.' : 'It didn’t hold.'}${a.last.made > 1 ? ` So far ${a.last.kept || 'none'} of their ${a.last.made} promises ${a.last.kept === 1 ? 'has' : 'have'} held.` : ''}`;
  return '';
}

/** How each level grows the leader of a unit, by what the leader is called. */
const GROWS: Record<string, string> = {
  manager: 'by coaching rather than stepping in',
  'senior manager': 'by coaching them through trouble or pairing them with a capable peer',
  director: 'with the Set direction and step back habit once they are capable',
};

/** The name of a unit's leader while it has one in post. */
export function leaderName(run: Run, unitId: string): string | undefined {
  const id = leaderOf(run.sim, unitId);
  return id ? run.sim.people[id]?.name : undefined;
}

/** Says where a unit's motivation sits: given the leader's name, if it has one, and whether their running of it was named. */
export type Held = (name: string | undefined, byLeader: boolean) => string;

/**
 * Motivation nothing but its leader pushed down lately sits where the leader holds it: the lever is the leader, so say
 * so, by name, rather than leave "motivation" with nothing to act on. How to grow them is said once a recap: the first
 * call gives it, later ones only where it sits.
 */
// @spec UI-QUIT-007
export function heldBy(leader: 'manager' | 'senior manager' | 'director'): Held {
  let told = false;
  return (name, byLeader) => {
    const where = ` Nothing${byLeader ? ' else' : ''} lately pushed it down: it sits where ${name ?? `its ${leader}`} holds it.`;
    if (told) return where;
    told = true;
    return `${where} Growing them, ${GROWS[leader]}, or a stronger ${leader}, lifts it.`;
  };
}

/** What a loss line says of a unit's leader: its name, the level's word for their running of it, and the held-by sentence. */
type Led = { cause?: string; because?: string[]; leader?: string; leaderName?: string; held?: Held };

/** Whether the only cause named is the leader's running of the unit. */
const byLeaderOnly = (x: Led) => x.because?.length === 1 && x.because[0] === x.leader;

/** The causes, unless they are only the leader's running of it, which the held-by sentence says instead. */
const fromLine = (x: Led, words: string) => (x.because?.length && !(x.held && x.cause === 'motivation' && byLeaderOnly(x)) ? ` ${words} ${x.because.join(' and ')}.` : '');

/** The held-by sentence, for a line motivation drives with no cause named, or only the leader's. */
const heldLine = (x: Led) => (x.cause === 'motivation' && x.held && (!x.because?.length || byLeaderOnly(x)) ? x.held(x.leaderName, byLeaderOnly(x)) : '');

/**
 * The recap's one line ahead at the director and the VP: the unit expected to lose the most people next quarter (the
 * first on a tie), what drives it, and the lever for that driver at the level.
 */
// @spec UI-QUIT-008
export function watchAhead(ahead: readonly { id: string; name: string; count: number; cause?: 'motivation' | 'stress' }[], levers: { motivation: string; stress: string }): { id: string; text: string } | undefined {
  const top = ahead.reduce<(typeof ahead)[number] | undefined>((best, x) => (!best || x.count > best.count ? x : best), undefined);
  if (!top) return undefined;
  const driver = top.cause === 'stress' ? ', mostly from strain' : top.cause === 'motivation' ? ', mostly from low motivation' : '';
  return { id: top.id, text: `${top.name} is the one to watch: about ${top.count} may go next quarter${driver}. ${top.cause === 'stress' ? levers.stress : levers.motivation}` };
}

/** A unit expected to lose people next quarter, as its leader would say it. */
// @spec UI-QUIT-003
export function lossesAheadLine(x: { name: string; count: number; cause?: 'motivation' | 'stress' } & Led): string {
  const why = x.cause === 'stress' ? ' Mostly it’s the strain.' : x.cause === 'motivation' ? ' Mostly it’s motivation, not workload.' : '';
  const from = fromLine(x, 'Most of it came from');
  return `${x.name}: people are talking about leaving. At this rate, about ${x.count} go next quarter.${why}${from}${heldLine(x)}`;
}

/** A project late at the recap, and what slowed it most since the last one, or that nothing one thing did. */
// @spec UI-DIR-026, UI-VP-021
export function slipLine(x: { name: string; unit: string; overdue: boolean; lateBy?: number; because: string[] }): string {
  const late = `${x.name} (${x.unit}) is ${x.overdue ? 'overdue' : 'behind'}${x.lateBy ? `, on pace to land ${x.lateBy} weeks past its date` : ''}`;
  if (!x.because.length) return `${late}: no one thing slowed it; its people's pace is short of what its deadline asks.`;
  const list = x.because.length < 2 ? x.because[0]! : `${x.because.slice(0, -1).join(', ')} and ${x.because.at(-1)}`;
  const setbacks = x.because.includes('setbacks') ? " Setbacks come with a project's own risk and tech debt; people to spare make the lost ground back sooner." : '';
  return `${late}. Slowed most by ${list}.${setbacks}`;
}

/** A unit that lost heads: how many, how many of them the player would have kept, and what drove its losses. */
// @spec UI-QUIT-006
export function headsLostLine(x: { name: string; count: number; regretted: number; cause: AttritionDriver; named?: string[] } & Led): string {
  const names = x.named ?? [];
  const who = !names.length ? '' : names.length === x.count ? `: ${names.join(' and ')}` : `, ${names.join(' and ')} among them`;
  const lost = `${x.name} lost ${x.count} engineer${x.count === 1 ? '' : 's'}${who}`;
  const why = (x.cause === 'stress' ? ' Mostly it was the strain.' : ' Mostly it was motivation, not workload.') + fromLine(x, 'Most of it came from') + heldLine(x);
  if (x.regretted === 0) return `${lost}.${why}`;
  if (x.count === 1) return `${lost}, one you'd have kept.${why}`;
  const kept = x.regretted === 1 ? '1 of them one' : `${x.regretted} of them ones`;
  return `${lost}, ${kept} you'd have kept.${why}`;
}

/** A line for someone who quit: what led to it, clause by clause, and the last thing between you. */
// @spec UI-QUIT-001

export function quitLine(q: { name: string; lowMotivationWeeks: number; highStressWeeks: number; lowTrust: boolean; lastMemory?: string }): string {
  const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;
  const spells = [
    ...(q.lowMotivationWeeks > 0 ? [`${weeks(q.lowMotivationWeeks)} of low motivation`] : []),
    ...(q.highStressWeeks > 0 ? [q.lowMotivationWeeks > 0 ? `${q.highStressWeeks} of high stress` : `${weeks(q.highStressWeeks)} of high stress`] : []),
  ];
  const clauses = [...(spells.length ? [`after ${spells.join(' and ')}`] : []), ...(q.lowTrust ? ['trusting you little'] : [])];
  const why = clauses.length ? `${q.name} quit, ${clauses.join(', ')}.` : `${q.name} quit, for reasons of their own.`;
  return q.lastMemory ? `${why} The last thing between you: ${q.lastMemory}.` : why;
}

const MOVE_CAUSES: Record<ProgressCause, string> = {
  payDown: 'fixing the debt first',
  rollBack: 'rolling the change back',
  approvals: 'approvals that slipped',
  situations: 'this week’s situations',
  setback: 'a setback',
  work: 'the team’s work',
};

/** A line for how a project moved in a week: where it went from and to, and each cause's amount, costs first. */
// @spec UI-LINE-011
export function moveLine(m: ProjectMove): string {
  const causes = [...m.causes].sort((a, b) => Number(a.amount > 0) - Number(b.amount > 0));
  const parts = causes.map((c) => `${MOVE_CAUSES[c.cause]} ${c.amount < 0 ? 'cost' : 'added'} ${Math.abs(Math.round(c.amount))}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : (parts[0] ?? '');
  return `${m.name} went from ${Math.round(m.start)} to ${Math.round(m.end)} of ${m.scope}: ${list}.`;
}
