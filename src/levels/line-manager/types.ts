import type { ChangeLogEntry, DepartureReason, PerformanceLevel, Rating, Role, SimState, Want } from '../../sim';

export type WorkKind = 'approval' | 'expense' | 'designReview' | 'customerRequest' | 'onCall' | 'workIntake';

/** Hands-on work for the team: routine items go to a habit, the rest become moments. */
export interface WorkItem {
  id: string;
  kind: WorkKind;
  subject: { kind: 'project' | 'person' | 'team'; id: string };
  /** How much work it is: what doing it yourself costs, and how hard its consequence lands. */
  size: number;
  /** 0–100, on the same scale as skill. */
  difficulty: number;
  arrivedWeek: number;
  /** The last week it can be dealt with; still open through it, it expires. */
  lastWeek: number;
  /** For work intake: what kind of offer it is, and for a rewrite the engineer who wants it; a launch when absent. */
  offer?: { kind: 'launch' | 'handover' | 'rewrite'; engineerId?: string };
}

export type HabitId = 'nightPages' | 'oneOnOnes' | 'approvals' | 'ceremonies' | 'growth' | 'breather' | 'stretchWork';

export interface Habits {
  nightPages: 'rotation' | 'me' | 'seniors' | 'backup';
  oneOnOnes: 'fortnightly' | 'weekly' | 'whenNeeded';
  /** `me`, or the id of the engineer who signs routine approvals. */
  approvals: string;
  ceremonies: 'full' | 'light';
  /** `nobody`, or the id of the engineer being coached. */
  growth: string;
  /** `nobody`, `mostStressed`, or the id of the engineer given a breather: no routine work or night pages, and time to recover. */
  breather: string;
  /** Work someone waited for: asked each time, or given to whoever has waited longest (LINE-HABIT-024). */
  stretchWork: 'decide' | 'waiting';
}

export interface MomentChoice {
  id: string;
  label: string;
}

/** A scene the level contributes to the week: work to decide, an interview, a project check-in, or a night page for the engineer on call. */
export interface LevelMoment {
  id: string;
  kind: 'work' | 'interview' | 'checkIn' | 'onCall' | 'finalEvaluation';
  /** The work item, vacancy or project the moment is about. */
  ref: string;
  /** For design reviews piling up: every review the moment is about, `ref` being the first. */
  refs?: string[];
  /** The engineer on call, for an on-call moment. */
  personId?: string;
  /** For an on-call moment: the engineer a backup on the rota would have been, when the moment says so (LINE-MOMENT-017). */
  backupId?: string;
  week: number;
  /** 0 is Monday, 4 is Friday. */
  day: number;
  time: 'morning' | 'afternoon' | 'night';
  choices: MomentChoice[];
  status: 'open' | 'answered' | 'waited';
  /** What happened, once answered or let wait. */
  outcome?: string;
  /** The player's answers this moment counted as leaned on when it was made, so the cost follows what its label said. */
  repeated?: OwnAnswer[];
}

/** The player's own answers to work moments the level counts: a smaller change, or work done yourself. */
export type OwnAnswer = 'smaller' | 'self';

export type GoalKind = 'shipOnTime' | 'onSchedule' | 'keepEveryone' | 'growSomeone' | 'lowerStress';

export interface Goal {
  id: string;
  kind: GoalKind;
  periodStart: number;
  projectId?: string;
  personId?: string;
  /** The value at the start of the period, for goals measured as a change; for a ship-by-deadline goal, the deadline when it was set. */
  startValue?: number;
  target?: number;
}

export interface Vacancy {
  id: string;
  interviews: number;
}

/** The level's own choices and work that change a project's progress. */
/** The level's own causes of an engineer's stress, named in the recap. */
export type StressCause = 'answered' | 'approvals' | 'nightPages' | 'work' | 'routine' | 'newWork' | 'rollBack' | 'coaching' | 'interviewing';

/** What raised the team's stress over a review period: the level's own causes, setbacks on projects, and projects in trouble. */
export type StressSource = StressCause | 'setbacks' | 'trouble';

export type LevelProgressCause = 'payDown' | 'rollBack' | 'approvals';
/** What moves a project's progress in a week: the level's choices, the week's situations, a setback and the team's work. */
export type ProgressCause = LevelProgressCause | 'situations' | 'setback' | 'work';

/** How a project moved in a week, from its progress when the week began to after the advance, and what moved it. */
export interface ProjectMove {
  projectId: string;
  name: string;
  start: number;
  end: number;
  scope: number;
  causes: { cause: ProgressCause; amount: number }[];
}

export interface LineState {
  rngState: number;
  teamId: string;
  targetHeadcount: number;
  habits: Habits;
  items: WorkItem[];
  moments: LevelMoment[];
  vacancies: Vacancy[];
  /** Whom the breather rests while it follows whoever is most stressed. */
  autoBreather?: string | undefined;
  /** What of the team the review would score below target, told once halfway to it. */
  halfway?: ('motivation' | 'stress')[] | undefined;
  /** The engineer whose breather is running, the week it began and their stress then, so the recap can say how it is going. */
  breatherFrom?: { id: string; week: number; stress: number } | null;
  /** Whether a recap has said what a breather does, which it says only the first time it names one. */
  breatherTold?: boolean;
  /** Whether an on-call moment has named the backup who would have covered it, which one says only once a run. */
  backupTold?: boolean;
  /** Whether a recap has said the breather can follow whoever is most stressed, which it says only once a run. */
  mostStressedTold?: boolean;
  /** Person id to the want the player learned at a 1:1, and the week. */
  learnedWants: Record<string, { want: Want; week: number }>;
  /** Project id to the week it completed. */
  completions: Record<string, number>;
  /** The memories a reaction has brought up, as person, week and note, so each is called back once. */
  calledBack: string[];
  /** This week's night pages the engineer on call handles without a moment: item id to that engineer. */
  routinePages: Record<string, string>;
  /** Of those, the pages a backup handles with them: item id to the backup. */
  backedPages: Record<string, string>;
  /** This week's design reviews and customer requests the team takes with no moment: item id to the engineer taking it. */
  routineWork: Record<string, string>;
  /** Work the habit gave to whoever had waited longest for it this week, by item, to resolve at the week's end. */
  waitedWork?: Record<string, string>;
  /** A project's design reviews or customer requests the player said they would take on themselves until someone has room. */
  takenOn?: { projectId: string; kind: 'designReview' | 'customerRequest' }[];
  /** This week's items the player takes on with no moment, under a take-on, to resolve at the week's end. */
  takenWork?: string[];
  /** Project id to the week the player last answered a design review on it, and its tech debt band then. */
  reviewAnswered?: Record<string, { week: number; band: number }>;
  /** The week the player last answered a customer request other than by pushing back. */
  requestAnswered?: number;
  /** The weeks the player offered a smaller change, and did a design review or customer request themselves. */
  ownAnswers?: Record<OwnAnswer, number[]>;
  /** Project id to the week of its last check-in moment. */
  checkIns: Record<string, number>;
  /** For each project in trouble, the check-ins it has had in a row since it was last out of trouble. */
  checkInRuns?: Record<string, number>;
  /** The week each project with check-ins in a row was first begun out of trouble, in the weeks since it last was in it. */
  checkInClear?: Record<string, number>;
  /** Project id to how the player answered its last check-in, so a second re-plan in a row is known as one. */
  lastCheckIn?: Record<string, string>;
  /** Consecutive weeks the player's stress has been at or above the burnout threshold. */
  burnoutWeeks: number;
  /** Weeks of the current review period the team ended overwhelmed. */
  overwhelmedWeeks: number;
  /** Weeks of the current review period the team ended with no active project. */
  idleWeeks: number;
  /** Consecutive weeks the team has ended with no active project. */
  idleStreak: number;
  /** The last week work intake was declined or expired, if ever. */
  intakeDeclinedWeek: number | null;
  /** Third low ratings held back at a period's end, for the player to decide in a final evaluation. */
  heldEvaluations: { personId: string; rating: Rating }[];
  /** How many of this week's choices in the level's moments raised the player's stress; a week with none is quiet. */
  energySpent: number;
  goals: Goal[];
  /** The period's goals as the last advance left them, for the recap. */
  goalsTold?: { text: string; progress: string }[];
  /** In the weeks just before a review: the period's goals not yet met, and the weeks left, for the recap. */
  goalsAhead?: { weeks: number; goals: { text: string; progress: string }[] };
  /** How much each source has raised the engineers' stress since the review period began. */
  periodStress?: Partial<Record<StressSource, number>>;
  /** The first week of the review period the goals belong to; -1 before any are set. */
  goalsPeriod: number;
  /** Habit fall-backs made when the week began, for that week's recap. */
  habitNotes: string[];
  /**
   * Each engineer's motivation, stress and skill and each project's progress when the week began, so the recap can say who
   * changed and how projects moved, and what the level's own choices have cost or added to each project since; week -1
   * before any week has begun.
   */
  weekStart: {
    week: number;
    people: Record<string, { motivation: number; stress: number; skill: number }>;
    projects: Record<string, number>;
    causes: Record<string, Partial<Record<LevelProgressCause, number>>>;
    /** What the level's own choices and habits added to each engineer's stress this week, by cause. */
    stress: Record<string, Partial<Record<StressCause, number>>>;
  };
  /** How the team's projects moved in the week that began at `week`, reported after the advance. */
  projectMoves: { week: number; moves: ProjectMove[] };
  /** The last `watchWeeks` played weeks as they began: the level's own stress causes that week, each project's progress, and each engineer's stress and motivation. */
  recentWeeks: {
    week: number;
    stress: Record<string, Partial<Record<StressCause, number>>>;
    projects: Record<string, number>;
    people: Record<string, { stress: number; motivation: number }>;
  }[];
  /** The watch line for the week that began at `week`, reported after the advance; none when nothing was close. */
  watch: { week: number; line?: Watch };
  /** The watch lines reported lately, by kind and subject, so the same one is not repeated week after week. */
  watched: { week: number; kind: WatchKind; subject: string }[];
  /** Counters for generated ids. */
  counters: { item: number; vacancy: number; person: number; project: number; moment: number; goal: number };
}

/** The kinds of watch line, most pressing first. */
export const WATCH_KINDS = ['edge', 'restless', 'over', 'nearing', 'approaching', 'project'] as const;
export type WatchKind = (typeof WATCH_KINDS)[number];

/** Why an engineer is over or nearing a line, when the level can name it. */
export type WatchCause = { kind: 'stress'; stress: StressCause } | { kind: 'want'; want: Want; weeks: number } | { kind: 'unknownWant' };

/** The recap's look ahead: the one thing most likely to go wrong next. */
export interface Watch {
  kind: WatchKind;
  /** `player`, an engineer's id or a project's id. */
  subject: string;
  /** For an engineer: the departure line they are over or nearing. */
  line?: 'stress' | 'motivation';
  /** Weeks over the line, or at the edge. */
  weeks?: number;
  /** For the player: weeks at the edge left before burnout; for a restless engineer: weeks left before their notice runs out. */
  weeksLeft?: number;
  cause?: WatchCause;
  text: string;
}

/** What the level reports at the end of a week. */
export interface Recap {
  habits: string[];
  /** How the breather is going, shown at once rather than with the routine; absent when nobody has one. */
  breather?: string;
  habitChanges: string[];
  moments: { momentId: string; ref: string; text: string }[];
  expired: { itemId: string; kind: WorkKind; subject: WorkItem['subject'] }[];
  people: { personId: string; name: string; changes: string[]; notes: string[] }[];
  /** Engineers the level rated at the end of a review period, on what they delivered. */
  evaluations: { personId: string; name: string; rating: Rating }[];
  /** Projects the player's manager assigned to an idle team. */
  assigned: { projectId: string; name: string }[];
  /** Engineers whose final evaluation waits for the player. */
  held: { personId: string; name: string }[];
  /** A memory an engineer brought up this week, unprompted; absent when none. */
  recalled?: { personId: string; text: string };
}

export type LevelResult<T> = ({ ok: true } & T) | { ok: false; error: string };

export interface ChoiceResult {
  level: LineState;
  sim: SimState;
  log: ChangeLogEntry[];
  reaction: string;
}

export interface WeekResult {
  level: LineState;
  sim: SimState;
  log: ChangeLogEntry[];
  recap: Recap;
}

export interface View {
  people: {
    id: string;
    name: string;
    role: Role;
    tenureWeeks: number;
    personality: string | undefined;
    performance: PerformanceLevel;
    motivation: number;
    stress: number;
    skill: number;
    want: Want | 'unknown';
    /** Weeks since it was last served, once there are enough to say. */
    wantWeeks?: number;
    /** Their three latest history notes, newest first. */
    memory: string[];
    /** How many history notes they have, so a new note shows even when it repeats an earlier one. */
    notes: number;
    /** Their newest remembered note, as recorded, without the count the memory adds to a repeat. */
    lastNote: string | null;
    /** Whether they are restless: a quit is coming unless their want is served. */
    restless: boolean;
  }[];
  projects: {
    id: string;
    name: string;
    progress: number;
    scope: number;
    deadlineWeek: number;
    schedule: 'onSchedule' | 'behind' | 'overdue';
    risk: number;
    techDebt: number;
  }[];
  player: {
    energy: number;
    reputation: number;
    /** Burnout: whether stress is at the threshold now, the weeks in a row ended there, and how many end the run. */
    edge: { at: boolean; weeks: number; limit: number };
  };
  habits: Habits;
  vacancies: Vacancy[];
  goals: { id: string; text: string; progress: string }[];
  /** What raised the team's stress most this review period, largest first. */
  stressSources: StressSource[];
  moments: (Omit<LevelMoment, 'week'> & { title: string; text: string; difficulty?: number })[];
  /** The run so far, for the end of the run. */
  career: {
    shippedOnTime: number;
    joined: { id: string; name: string }[];
    left: { id: string; name: string; reason: DepartureReason }[];
  };
}

export interface Scorecard {
  /** No on-schedule share when the team has no active projects. */
  delivery: { completedOnTime: number; onScheduleShare: number | null };
  retention: { quits: number; quitsRatedMeetsOrAbove: number };
  teamHealth: { motivation: number; stress: number; oneOnOneShare: number };
  promotionPossible: boolean;
}
