import type { Moved, RatingCounts, Slowed, SurveyEntry, UsualState } from '../org';
import type { AttritionDriver } from '../../sim';
import type { Ask, HeadPromise } from '../director';

export type { RatingCounts, SurveyEntry };

/** Which team the VP puts first: their own function, or the leadership team they sit on. */
export type FirstTeam = 'function' | 'leadership';
/** How closely the VP directs their directors. */
export type DirectorStyle = 'stepBack' | 'review';

export interface VpHabits {
  firstTeam: FirstTeam;
  directors: DirectorStyle;
}

export interface VpSurvey {
  /** The quarter of the level it was taken in, from 1. */
  quarter: number;
  divisions: Record<string, SurveyEntry>;
}

export type VpMomentKind = 'finalEvaluation' | 'newDirector' | 'planning' | 'priority' | 'cuts' | 'dispute' | 'peerAsk' | 'odds' | 'allHands' | 'stay' | 'leaving';

/** What a peer may owe the player for people lent: backing at planning, people for a late priority, or part of a cut. */
export type DealKind = 'heads' | 'help' | 'cut';

/** People lent to a peer, and what they owe for it. */
export interface PeerDeal {
  peerId: string;
  week: number;
  what: DealKind;
  divisionId: string;
  outcome: 'open' | 'kept' | 'broken';
}

export interface VpMoment {
  id: string;
  kind: VpMomentKind;
  /** Week of the quarter, 0 to 12, and day of that week, 0 (Monday) to 4. */
  week: number;
  day: number;
  time: 'morning' | 'afternoon';
  title: string;
  text: string;
  status: 'open' | 'answered' | 'waited';
  choices: { id: string; label: string }[];
  divisionId?: string;
  /** The director, peer or other person the moment is about. */
  personId?: string;
  /** Directors at odds: the other director. */
  otherId?: string;
  /** Annual planning: the planned headcount for the year. */
  planned?: number;
  /** Cuts: the heads the company asks the function to lose. */
  heads?: number;
  /** The company priority: what the CEO names, drawn as the moment is made, so its card can say what it is. */
  priority?: { name: string; weeks: number; scope: number; stake: number; championId?: string; voice?: number; why?: number };
  /** A peer's ask: how many people, and whether the division lent some already this year. */
  lend?: { count: number; tired: boolean };
  /** Annual planning: what each director asks of the year's heads. Its `heads` are set once the player has argued for them. */
  asks?: Ask[];
}

/** The year's headcount: how many heads the leadership team gave the function, and how many arrive each quarter. */
export interface YearPlan {
  /** The quarter of the level the year began, from 1. */
  quarter: number;
  given: number;
  arrived: number;
  /** Heads still to arrive, one entry per quarter left in the year, earliest first. */
  due: number[];
  /** Whether the player asked for more than the plan needed. */
  askedMore: boolean;
  /** Per division backed at planning: heads of the year's still owed to it. */
  to?: Record<string, number>;
}

/** The half's company priority: a project the function carries, with its stake. */
export interface Priority {
  projectId: string;
  divisionId: string;
  stake: number;
  /** The game week it was set. */
  week: number;
  /** Progress taken off each quarter's end when it is spread across the divisions; 0 when one division carries it. */
  spreadSlow: number;
  /** Whether one director leads it, and the one who wanted to. */
  led?: true;
  championId?: string;
}

export type VpGoalKind = 'landPriority' | 'fewRegretted' | 'peerTrust' | 'unstrainDivision';

export interface VpGoal {
  id: string;
  kind: VpGoalKind;
  /** The game week the goal was set. */
  week: number;
  divisionId?: string;
  personId?: string;
}

/** What the player could see as a quarter began, for the recap. */
export interface VpQuarterStart {
  week: number;
  directors: Record<string, { motivation: number; stress: number; skill: number }>;
  headcount: Record<string, number>;
  trust: Record<string, number>;
  surveyQuarter: number;
}

export interface VpState {
  /** What moved each unit's motivation and stress since the last recap, by cause. */
  moved?: Moved;
  /** What moved each leadership team member's trust since the last recap, by cause (VP-RECAP-016). */
  trustMoved?: Record<string, Record<string, number>>;
  /** Since the last recap, what slowed each project and cost each unit heads, by cause (DIR-RECAP-019, VP-RECAP-013). */
  slowed?: Slowed;
  /** The projects late at the last recap. */
  lateBefore?: string[];
  /** The player's usual answers to the level's recurring cards. */
  usual?: UsualState;
  /** The engineers the player led as a line manager, carried over from the director level. */
  firstTeam?: string[];
  /** The level's own generator, apart from the simulation's and the situation engine's. */
  rngState: number;
  /** The game week the level began; its quarters, years and reviews count from here. */
  startWeek: number;
  /** The function's divisions, the player's old organization first. */
  divisionIds: string[];
  /** The player's manager, outside the function. */
  ceoId: string;
  /** The peer VPs, outside the function. */
  peerIds: string[];
  /** Per director id: how many rating steps their calibration runs above what their division delivered. Never shown. */
  leniency: Record<string, number>;
  habits: VpHabits;
  /** People whose want a moment has revealed. */
  learnedWants: Record<string, true>;
  /** The names of the units the player led at earlier levels, which a unit added later never takes. */
  pastNames?: string[];
  /** The last engagement survey. */
  survey: VpSurvey;
  /** The year's headcount, once annual planning has set it. */
  year: YearPlan | null;
  /** The half's company priority, while it runs. */
  priority: Priority | null;
  /** Company priorities and how they ended, by week. */
  priorityResults: { week: number; projectId: string; landed: boolean; leadId?: string; late?: true }[];
  /** The director who led the last company priority. */
  lastPriorityLead?: string;
  /** Per director: how far above or below their need they ask; how often each line has been said; and when they were last refused. */
  asking?: Record<string, number>;
  linesSaid?: Record<string, number>;
  refused?: Record<string, { week: number; count: number }>;
  /** Promises made for heads, oldest first, and what the CEO made of those heard of this quarter. */
  promises?: HeadPromise[];
  promisesTold?: string[];
  /** Whether the company has asked for its cut, and the heads of each wave still due, earliest first. */
  cut: { asked: boolean; waves: number[] };
  /** Heads lost to cuts, by week; not attrition. */
  cutHeads: { week: number; count: number; divisions: Record<string, number> }[];
  /** What the function was last told at an all-hands, and the quarter of the level it was told. */
  told: { what: 'truth' | 'celebration' | 'short'; quarter: number } | null;
  /** What the player last answered at an all-hands, in which quarter, for the next one to say. */
  lastHands?: { choice: string; quarter: number; divisionId?: string };
  /** The quarter the player told the function what was hard, until hard news lands on a function braced for it. */
  warned?: { quarter: number };
  /** Whether the quarter holds an all-hands; one that does not has a routine one. */
  handsHeld?: boolean;
  /** What the routine all-hands did, for the recap. */
  routineHands?: string;
  /** The division named at this quarter's all-hands, and what was said earlier that came back this quarter, for the recap. */
  named?: string;
  cameBack?: { how: 'misled' | 'braced'; quarter: number; news: string };
  /** The divisions strained when the last quarter ended, whose strain is no longer news. */
  strainKnown?: string[];
  /** The week a leadership dispute was last produced, so there is at most one a quarter. */
  lastDispute: number | null;
  /** When two directors were last at odds, and whose divisions, so it is neither every quarter nor always the same two. */
  lastOdds?: { week: number; pair: string };
  /** The week each division's people leaving was last raised, so it is not raised in the quarter after. */
  leavingRaised?: Record<string, number>;
  /** The peer the last dispute named, and how many disputes there have been. */
  lastDisputePeer?: string;
  disputes?: number;
  /** The week each division last paid for a trade, so one division doesn't pay for every one. */
  tradePaid?: Record<string, number>;
  /** What peers owe the player, oldest first; how each repays, never shown; when each division last lent people; who asked last, and how many asks there have been. */
  deals?: PeerDeal[];
  manners?: Record<string, 'square' | 'sharp'>;
  lent?: Record<string, number>;
  lastPeerAsk?: string;
  peerAsks?: number;
  /** The line the last ask carried, and each peer's own last, so neither is said again next. */
  peerSaid?: { last?: string; own: Record<string, string> };
  /** What peers did about what they owed this quarter, for the recap. */
  peersTold?: string[];
  /** Directors on a plan whose third low rating is held for a final evaluation. */
  heldEvaluations: string[];
  /** Each period's calibration: the average gap, in rating steps, between the divisions' ratings and their delivery. */
  calibrations: { week: number; gap: number }[];
  /** Quarters in a row the player has ended at the edge. */
  burnoutQuarters: number;
  /** The quarter's moments, in the order they play. */
  moments: VpMoment[];
  /** Per division: the week a director hired from outside arrives to lead it. */
  arriving: Record<string, number>;
  /** Per project id: the week it was completed. */
  completions: Record<string, number>;
  /** Per division: quarter ends in a row it has had no director. */
  leaderlessEnds: Record<string, number>;
  /** The review period's goals, and the week the period began. */
  goals: VpGoal[];
  /** The period's goals as the last advance left them, for the recap. */
  goalsTold?: { text: string; progress: string }[];
  /** When the review comes at the end of the coming turn: the period's goals not yet met, and the weeks left, for the recap. */
  goalsAhead?: { weeks: number; goals: { text: string; progress: string }[] };
  periodStart: number;
  /** The function's heads as the review period began, which its regretted-attrition target is a share of. */
  periodHeads: number;
  /** Each division's rating counts as the level last saw them, so heads lost from them can be counted. */
  knownRatings: Record<string, RatingCounts>;
  /** Heads rated meets or better that left, by the week they left. */
  regretted: { week: number; count: number }[];
  /** Per division: heads lost while the simulation advanced a quarter, by the week the quarter began, and how many were rated meets or better, and what drove the losses. */
  headsLost: { week: number; divisionId: string; count: number; regretted: number; cause: AttritionDriver }[];
  /** Each division's attrition risk as the last two quarters ended. */
  riskSeen?: Record<string, number[]>;
  /** What the player could see as the quarter began. */
  quarterStart: VpQuarterStart | null;
  /** Directors who joined after the handover, and those the player let go, for the career summary. */
  joined: string[];
  letGo: string[];
  /** The memories a recap has brought up, so each is called back once. */
  calledBack?: string[];
  counters: { person: number; team: number; project: number; moment: number; goal: number };
}
