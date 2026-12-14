import type { Moved, RatingCounts, Slowed, SurveyEntry, UsualState } from '../org';
import type { AttritionDriver } from '../../sim';

export type { RatingCounts, SurveyEntry };

/** Where the director's time goes: their own organization, an even split, or the room above. */
export type TimeSplit = 'organization' | 'balanced' | 'upward';

export interface DirectorHabits {
  time: TimeSplit;
  staffMeeting: 'weekly' | 'fortnightly';
  listeningTour: 'none' | 'quarterly';
}

/** A funded strategy bet: a project a group carries, and what it stakes on landing and on failing. */
export interface Bet {
  projectId: string;
  groupId: string;
  landing: number;
  failing: number;
  /** The peer whose organization the bet's work touches. */
  peerId: string | null;
  /** The senior manager who wanted to lead it. */
  championId?: string;
}


export interface Survey {
  /** The quarter of the level it was taken in, from 1. */
  quarter: number;
  groups: Record<string, SurveyEntry>;
}

export type DirectorMomentKind = 'finalEvaluation' | 'newSenior' | 'headcount' | 'bets' | 'surfaced' | 'trouble' | 'peerAsk' | 'orgDesign' | 'review' | 'stay';

/** A strategy bet the executive offers: a project with a stake on landing and on failing. */
export interface BetOffer {
  id: string;
  name: string;
  scope: number;
  /** Weeks from funding to its deadline. */
  deadlineWeeks: number;
  landing: number;
  failing: number;
  peerId: string | null;
  /** Who wants it: a senior manager to lead it, or the peer it touches to have it done; and which of their lines they say. */
  championId?: string;
  voice?: number;
  why?: number;
}

/** How a group could carry a bet on offer by its deadline, beside the work it already has. */
export type BetFit = 'easily' | 'within reach' | 'a stretch' | 'too much';

/** What a senior manager asks for heads to do: bring slipping work back, ease a strained group, stop the leaving, or take on new work. */
export type AskKind = 'deliver' | 'ease' | 'keep' | 'more';

/** A senior manager's ask for heads at headcount planning. */
export interface Ask {
  groupId: string;
  leadId: string;
  kind: AskKind;
  /** The heads the group really needs; never shown until the player asks for the case. */
  need: number;
  /** The heads they ask for. */
  size: number;
  /** Which of their lines they ask in, so they do not repeat themselves. */
  voice: number;
  /** Which of their opening lines they ask in, when they open with a refusal or a promise that came due. */
  opens?: number;
  /** The work the ask is about: a slipping project, or one they offer to take on. */
  projectId?: string;
  project?: string;
  scope?: number;
  /** Asking to stop the leaving: the most who may still leave, where it is more than one. */
  most?: number;
  /** The player asked for the case, and this is what they came back with. */
  cased?: boolean;
}

/** What asking for heads needs of a level's state: its units, who they lost, and what has been asked and promised. */
export interface AskState {
  rngState: number;
  groupIds: string[];
  headsLost: { week: number; groupId: string; count: number; cause: AttritionDriver }[];
  asking?: Record<string, number>;
  linesSaid?: Record<string, number>;
  refused?: Record<string, { week: number; count: number }>;
  promises?: HeadPromise[];
  /** How many times a group's heads a unit asks for, and the quarters between plannings, where a level differs. */
  askScale?: number;
  askEvery?: number;
  /** The active projects below which a unit has room for more, where a level differs. */
  askRoom?: number;
  /** The share of a unit's work a piece of work offered with no bias is, where a level differs. */
  askShare?: number;
  /** Projects re-planned far past their date: cut to what lands, so a promise about them did not hold. */
  replanned?: string[];
}

/** What a senior manager promised for the heads they were backed for, and whether it held by the next planning. */
export interface HeadPromise {
  week: number;
  groupId: string;
  leadId: string;
  count: number;
  /** Of those, the heads the group really needed. */
  needed: number;
  kind: AskKind;
  projectId?: string;
  project?: string;
  most?: number;
  outcome: 'open' | 'kept' | 'broken';
  /** Granted without a card, the heads covering every ask. */
  routine?: true;
  /** Whether a quarter's recap has told it. */
  heard?: boolean;
}

/** What is wrong in a group in trouble. */
export type TroubleKind = 'behind' | 'stretched' | 'leaving';

export interface DirectorMoment {
  id: string;
  kind: DirectorMomentKind;
  /** Week of the quarter, 0 to 12, and day of that week, 0 (Monday) to 4. */
  week: number;
  day: number;
  time: 'morning' | 'afternoon';
  title: string;
  text: string;
  status: 'open' | 'answered' | 'waited';
  choices: { id: string; label: string }[];
  groupId?: string;
  /** The senior manager, peer or other person the moment is about. */
  personId?: string;
  /** Headcount planning: the heads given this quarter. */
  heads?: number;
  /** Headcount planning: the senior managers' asks. */
  asks?: Ask[];
  /** Strategy bets: what is on offer. */
  offers?: BetOffer[];
  /** A problem the listening tour surfaced: which one, so its answer knows whether it sits above the senior manager. */
  issue?: string;
  /** A surfaced problem the player answered before that came back unsettled, so it is never answered as usual. */
  cameBack?: boolean;
  /** A group in trouble: what is wrong, so its answers act on that. */
  trouble?: TroubleKind;
  /** A group in trouble again after coaching: the capable senior manager offered to pair with its own. */
  mentorId?: string;
  /** A group in trouble past the lateness ceiling: the project to re-plan or stop. */
  projectId?: string;
}

export type DirectorGoalKind = 'landBet' | 'zeroRegretted' | 'unstrainGroup' | 'peerTrust';

export interface DirectorGoal {
  id: string;
  kind: DirectorGoalKind;
  /** The game week the goal was set. */
  week: number;
  projectId?: string;
  groupId?: string;
  personId?: string;
  /** For a peer's trust: their trust band when the goal was set. */
  startBand?: number;
}


/** What the player could see as a quarter began, for the recap. */
export interface QuarterStart {
  week: number;
  seniorManagers: Record<string, { motivation: number; stress: number; skill: number }>;
  headcount: Record<string, number>;
  trust: Record<string, number>;
  surveyQuarter: number;
  /** Heads the player's own reorganizations moved between groups this quarter, by the groups' names when they moved. */
  moved: { from: string; fromName: string; to: string; toName: string; count: number; kind: 'split' | 'merge' }[];
}

export interface DirectorState {
  /** What moved each unit's motivation and stress since the last recap, by cause. */
  moved?: Moved;
  /** Since the last recap, what slowed each project and cost each unit heads, by cause (DIR-RECAP-019, VP-RECAP-013). */
  slowed?: Slowed;
  /** The projects late at the last recap. */
  lateBefore?: string[];
  /** When the last quarterly review was held, and what was in trouble then (DIR-QBR-015). */
  reviewed?: { week: number; troubled: string[] };
  /** The player's usual answers to the level's recurring cards. */
  usual?: UsualState;
  /** The level's own generator, apart from the simulation's and the situation engine's. */
  rngState: number;
  /** The game week the level began; its quarters and reviews count from here. */
  startWeek: number;
  /** The organization's groups, the player's old group first. */
  groupIds: string[];
  /** The player's own manager, outside the organization. */
  executiveId: string;
  /** The peer directors, outside the organization. */
  peerIds: string[];
  /** Per senior manager id: how many rating steps their calibration runs above what their group delivered. Never shown. */
  leniency: Record<string, number>;
  habits: DirectorHabits;
  /** People whose want a staff meeting or a moment has revealed. */
  learnedWants: Record<string, true>;
  /** The names of the units the player led at earlier levels, which a unit added later never takes, so an old name always means the old unit. */
  pastNames?: string[];
  /** The last engagement survey. */
  survey: Survey;
  /** The group the listening tour visited, and the quarter it shows that group as it is. */
  visited: { groupId: string; quarter: number } | null;
  bets: Bet[];
  /** The next group the listening tour visits, as an index into the groups. */
  tourRotation: number;
  /** Problems the listening tour surfaced, to become moments next quarter. */
  surfaced: { groupId: string; week: number }[];
  /** The engineers the player led as a line manager, carried over from the senior manager level. */
  firstTeam?: string[];
  /** Each group's listening-tour frictions: when last raised, how answered, and whether settled. */
  issues?: Record<string, Record<string, { week: number; settled: boolean; answer: 'heard' | 'coach' | 'decide' | 'replace' }>>;
  /** Frictions this quarter's tour raised that went to the recap, and whether the senior manager had them in hand. */
  heard?: { groupId: string; group: string; lead: string; text: string; inHand: boolean }[];
  /** The group credited by name at this quarter's review, and its senior manager, for the quarter's recap. */
  credited?: { groupId: string; leadId: string };
  /** When the quarter holds no review: the senior manager its routine one credits, if any, and why. */
  routineReview?: { credit?: { leadId: string; why: string } };
  /** What the routine review did, for the recap. */
  routineSaid?: string;
  /** Senior managers on a plan whose third low rating is held for a final evaluation. */
  heldEvaluations: string[];
  /** Each period's calibration: the average gap, in rating steps, between the groups' ratings and their delivery. */
  calibrations: { week: number; gap: number }[];
  /** Quarters in a row the player has ended at the edge. */
  burnoutQuarters: number;
  /** The quarter's moments, in the order they play. */
  moments: DirectorMoment[];
  /** Per group: the week a senior manager hired from outside arrives to lead it. */
  arriving: Record<string, number>;
  /** Projects and bets a quarterly review left out, and the week it was given. */
  leftOut: { id: string; week: number }[];
  /** Projects in trouble whose dates the player stood by at a quarterly review, and when. */
  stoodBy?: { id: string; week: number }[];
  /** Projects given more time at a quarterly review, each once. */
  moreTime?: string[];
  /** Per bet project id: the week it was completed. */
  completions: Record<string, number>;
  /** Per group: the trouble the player last answered, when and how, so it rests a quarter and says so when it returns. */
  /** Per group: the trouble last answered, when and how, and how far done each of its late projects was then. */
  /** Projects re-planned far past their date (DIR-MOMENT-022). */
  replanned?: string[];
  troubles?: Record<string, { week: number; kind: TroubleKind; answer: 'coach' | 'decide' | 'pair' | 'replan'; done?: Record<string, number> }>;
  /** Per group: quarter ends in a row it has had no senior manager. */
  leaderlessEnds: Record<string, number>;
  /** Per peer: the review period in which they last went to the executive about the player. */
  escalated: Record<string, number>;
  /** The review period's goals, and the week the period began. */
  goals: DirectorGoal[];
  /** The period's goals as the last advance left them, for the recap. */
  goalsTold?: { text: string; progress: string }[];
  /** When the review comes at the end of the coming turn: the period's goals not yet met, and the weeks left, for the recap. */
  goalsAhead?: { weeks: number; goals: { text: string; progress: string }[] };
  periodStart: number;
  /** The organization's headcount when the review period began, which sets how many regretted losses it can absorb. */
  periodHeads: number;
  /** Each group's rating counts as the level last saw them, so heads lost from them can be counted. */
  knownRatings: Record<string, RatingCounts>;
  /** Heads rated meets or better that left, by the week they left. */
  regretted: { week: number; count: number }[];
  /** Per group: heads lost while the simulation advanced a quarter, by the week the quarter began, and how many were rated meets or better, and what drove the losses. */
  headsLost: { week: number; groupId: string; count: number; regretted: number; cause: AttritionDriver }[];
  /** Each group's attrition risk as the last two quarters ended. */
  riskSeen?: Record<string, number[]>;
  /** Bets funded and how they ended, by week. */
  funded: { week: number; projectId: string }[];
  betResults: { week: number; projectId: string; landed: boolean; leadId?: string; late?: true }[];
  /** What the player could see as the quarter began. */
  quarterStart: QuarterStart | null;
  /** Senior managers who joined after the handover, and those the player let go, for the career summary. */
  joined: string[];
  /** The week a peer last asked for something, so asks come at most every other quarter. */
  lastPeerAsk?: number;
  /** The peer and group of the last ask, and how many asks there have been. */
  lastAsk?: { peerId: string; groupId: string };
  peerAsks?: number;
  /** Each peer whose last ask the player answered with a trade (DIR-PEER-005). */
  tradedLast?: Record<string, boolean>;
  /** The week each group last received heads, so its people don't say nobody has done anything about a shortage. */
  headsPlaced?: Record<string, number>;
  /** Per senior manager: how far above or below their need they ask, drawn once; how often each of their lines has been said; and when they were last refused. */
  asking?: Record<string, number>;
  linesSaid?: Record<string, number>;
  refused?: Record<string, { week: number; count: number }>;
  /** Promises made for heads, oldest first. */
  promises?: HeadPromise[];
  /** Asks the executive's heads cover in full, granted at the quarter's end without a card. */
  routineAsks?: Ask[];
  /** What the executive made of promises they heard of this quarter. */
  promisesTold?: string[];
  letGo: string[];
  /** The memories a recap has brought up, so each is called back once. */
  calledBack?: string[];
  counters: { person: number; team: number; project: number; moment: number; goal: number; bet: number };
}
