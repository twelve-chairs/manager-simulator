import type { HabitId, WorkKind } from './types';

/** Balancing constants for the line manager level. Values are provisional until the balance harness and playtesting set them. */
export const LINE_TUNING = {
  /** Player stress at or above which a week counts toward burnout. */
  burnoutThreshold: 90,
  burnoutWeeks: 4,
  interviewsPerHire: 3,
  /** Every project the level starts: its scope, and the weeks from its start to its deadline, inclusive (LINE-ORG-006). */
  projectScope: [80, 140] as const,
  projectDeadlineWeeks: [14, 22] as const,
  /** A project started later: weeks to spare at the team's pace when it starts, and the bounds on its weeks to the deadline (LINE-ORG-007). */
  pacedDeadline: { slack: [2, 6] as const, weeks: [8, 26] as const },
  /** A starting project at or above this risk is the one at risk. */
  atRiskProjectRisk: 60,
  /** Upper edges of every band but the top one; a value below the first is band 0. */
  bandEdges: [20, 40, 60, 80] as readonly number[],
  /** Window for the scorecard's 1:1 share. */
  recentOneOnOneWeeks: 4,
  /** Share of a work item's consequence applied when the person handling it falls short of it. */
  reducedConsequence: 0.9,
  /** Most level moments in one week, so a week stays a handful of scenes. */
  levelMomentCap: 5,
  reviewEveryWeeks: 13,
  /** Promotion is possible from the third review (week 39), so a first session can reach one. */
  promotionFromReview: 3,
  /** The level's last review is its eighth: two years at a review every 13 weeks. */
  lastReview: 8,
  /** The weeks before a review in which the recap lists the goals not yet met. */
  goalsAheadWeeks: 4,
  /** Average team stress band (overwhelmed) at or above which a review's rating is capped at meets. */
  stretchedTeamBand: 4,
  /** Overwhelmed weeks in a review period beyond which the rating is capped at partial: more than half of 13. */
  overloadedWeeks: 6,
  /** Idle weeks in a review period beyond which no projects counts against the player: more than half of 13. */
  idleQuarterWeeks: 6,
  /** Weeks after work intake is declined or expires before more is offered or assigned. */
  intakeWaitWeeks: 8,
  /** The stress band from which an engineer is strained: calm, steady, busy, strained, overwhelmed. */
  strainedBand: 3,
  /** Consecutive idle weeks after which the player's manager assigns the team a project. */
  assignAfterIdleWeeks: 4,
  /** Extra player stress recovered in a quiet week, one with no choice that raised the player's stress. */
  restRecovery: 6,

  habits: {
    /** Player stress per night page taken personally, per unit of the page's size. */
    pageStressPerSize: 2,
    oneOnOneTrust: 4,
    oneOnOneMotivation: 1,
    // A normal week's routine (1:1s, ceremonies, signing approvals) costs little; effort beyond it is what wears the player down.
    // The simulation keeps whole numbers, so these per-item costs are added up per habit before they apply.
    oneOnOneStress: 0.4,
    /** Stress per routine item signed, the player's or the engineer's who signs it: the same, so the habit trades one for the other. */
    approvalStress: 1,
    ceremoniesMotivation: 1,
    ceremoniesStress: 1,
    lightCeremoniesRisk: 3,
    coachingSkill: 2,
    coachingStress: 1,
    /** A breather: the stress the engineer recovers each week, and the progress each of the team's projects loses without them. */
    breatherRecovery: 4,
    breatherProgress: 1,
  },

  /** How many weeks back a memory can be brought up in a reaction. */
  callbackWeeks: 8,
  /** Trust a memory brought up moves, up for one held for the player and down for one held against them (LINE-WORK-023). */
  callbackTrust: 3,
  /** How far ahead the recap's watch line looks for a deadline, and how many weeks back it reads a cause or a project's pace. */
  watchWeeks: 4,
  /** Weeks a known want goes unserved before its engineer's card says so. */
  wantShownWeeks: 8,
  /** Points of stress below the band that holds the high stress line within which the watch line warns that someone is close to it. */
  approachStressPoints: 8,
  /** The same engineer asked again: how many weeks back their design reviews or customer requests count, how many before another wears on them, and the stress it adds. */
  repeat: { weeks: 8, count: 2, stress: 5 },
  work: {
    /** Player stress per unit of size for work done yourself. */
    selfStressPerSize: 1.4,
    delegateStress: 5,
    stretchSkill: 1,
    declineIntakeReputation: -2,
    /** Offers that differ: a launch's reputation taken and declined; a handover's tech debt, and its decline; a rewrite's motivation for its engineer, taken and declined. */
    launchReputation: 3,
    launchDeclineReputation: -4,
    handoverTechDebt: 60,
    handoverDeclineReputation: -3,
    rewriteMotivation: 8,
    rewriteDeclineMotivation: 4,
    /** Stress each engineer takes on when the player takes on new work while someone is strained. */
    intakeTeamStress: 4,
    interviewStress: 3,
    interviewerStress: 2,
    interviewerMotivation: 1,
    backUpStress: 2,
  },

  /** Expected weekly number of each kind per active project (or, for expenses, per engineer); above 1, several can arrive. */
  arrivals: {
    approval: 0.6,
    designReview: 0.2,
    customerRequest: 0.15,
    /** On-call expectation at zero risk and tech debt, and the extra at both 100. */
    onCallBase: 0.1,
    onCallFromTrouble: 0.5,
    expense: 0.12,
  },
  difficultyRange: [20, 90] as const,

  /** Review targets for the level's measures: at target within the tolerance, edges included. */
  review: {
    completedOnTime: { target: 0, tolerance: 0 },
    onScheduleShare: { target: 0.75, tolerance: 0.15 },
    regrettedQuits: { target: 0, tolerance: 0, best: 0 },
    motivation: { target: 65, tolerance: 10 },
    stress: { target: 35, tolerance: 10 },
    oneOnOneShare: { target: 0.9, tolerance: 0.08 },
    /** A goal is a measure of 1 when achieved and 0 when missed. */
    goal: { target: 0.5, tolerance: 0.4 },
  },

  /** Check-ins for projects in trouble: when they come, and what each choice does. */
  checkIn: {
    /** A project at or above this risk band is due a check-in. */
    band: 3,
    cooldownWeeks: 4,
    /** A project still in trouble waits the cooldown times the check-ins it has had in a row, up to this many times. */
    cooldownTimes: 3,
    replanStress: 3,
    replanRisk: 20,
    /** Share of the remaining work cutting scope removes. */
    scopeShare: 0.2,
    scopeReputation: -2,
    deadlineWeeks: 4,
    deadlineReputation: -4,
  },

  goals: {
    growSkill: 8,
    teamStress: 40,
  },

  /** Fixing the debt a design review touches: offered from this tech debt band; the project slows and its debt falls. */
  /** Weeks the player's answer to a project's design review stands for its next ones, unless its debt worsens. */
  reviewSettledWeeks: 8,
  /** Weeks after the player answers a customer request in which those within someone's reach are routine. */
  requestSettledWeeks: 8,
  payDown: { band: 1, progress: 6, techDebt: 15, stress: 2 },
  /** Rolling back the change behind a night page: progress lost, and the on-call engineer's stress. */
  rollBack: { progress: 5, stress: 3 },
  /** Offering a customer a smaller change: less reputation lost than letting the request expire. */
  smallerChange: { reputation: 1 },

  /** Consequences of an expired work item, at full strength. */
  expiry: {
    approvalProgress: -4,
    designReviewTechDebt: 8,
    customerRequestReputation: -3,
    onCallReputation: -5,
    onCallRisk: 6,
    expenseMotivation: -5,
    workIntakeReputation: -5,
  },
} as const;

/** Each kind of work: its size and how many weeks it waits before expiring. */
export const WORK_KINDS: Record<WorkKind, { size: number; expiryWeeks: number }> = {
  approval: { size: 2, expiryWeeks: 1 },
  expense: { size: 1, expiryWeeks: 2 },
  designReview: { size: 5, expiryWeeks: 2 },
  customerRequest: { size: 4, expiryWeeks: 2 },
  onCall: { size: 8, expiryWeeks: 0 },
  workIntake: { size: 2, expiryWeeks: 2 },
};

export const ROUTINE_KINDS: readonly WorkKind[] = ['approval', 'expense'];
export const MOMENT_KINDS: readonly WorkKind[] = ['designReview', 'customerRequest', 'workIntake'];


/** Cause ids for the level's habits and moment choices; all listed in the player action catalogue. */
export const HABIT_CAUSE: Record<HabitId, string> = {
  nightPages: 'line-manager.habit.night-pages',
  oneOnOnes: 'line-manager.habit.one-on-ones',
  approvals: 'line-manager.habit.approvals',
  ceremonies: 'line-manager.habit.ceremonies',
  growth: 'line-manager.habit.growth',
  breather: 'line-manager.habit.breather',
  stretchWork: 'line-manager.habit.stretch-work',
};
export const DO_IT_YOURSELF = 'line-manager.self';
export const DELEGATE = 'line-manager.delegate';
export const ACCEPT_INTAKE = 'line-manager.accept-intake';
export const DECLINE_INTAKE = 'line-manager.decline-intake';
export const PAY_DOWN = 'line-manager.pay-down';
export const ROLL_BACK = 'line-manager.roll-back';
export const SMALLER_CHANGE = 'line-manager.smaller-change';
export const FINAL_EVALUATION = 'line-manager.final-evaluation';
export const INTERVIEW = 'line-manager.interview';
export const ON_CALL = 'line-manager.on-call';
export const CHECK_IN = 'line-manager.check-in';
