/** The senior manager level's tunable values, set by the balance harness and playtesting. */
export const SENIOR_TUNING = {
  /** Weeks in a month: one turn. */
  weeksPerMonth: 4,
  /** Months between reviews. */
  reviewEveryMonths: 6,
  /** The stress band from which a team is strained: calm, steady, busy, strained, overwhelmed. */
  strainedBand: 3,
  /** Stress an outside hire adds to the team while it adjusts. */
  hireStress: 10,
  /** Trust at or above which an engineer who wants growth starts as a developing manager. */
  growingManagerTrust: 60,
  /** Below this trust, a manager reports their team rosier than it is; below the capable band of skill too. */
  candidTrust: 40,
  /** The size of a team generated at the handover. */
  teamSize: [4, 7] as const,

  /** Oversight: energy each month per manager, and the skill coaching grows. */
  coachingEnergy: 1,
  /** 1:1s held a month at each setting. */
  oneOnOnesAMonth: { weekly: 4, fortnightly: 2, monthly: 1 },
  /** How far the standing habits' monthly energy may sit from what a quiet month gives back and still read as about as much. */
  habitEnergyMargin: 2,
  closeEnergy: 3,
  coachingGrowth: 2,
  /** Close oversight: motivation a manager who wants autonomy loses each month, and trust after this many months. */
  closeAutonomyMotivation: 4,
  closeTrustMonths: 3,
  closeTrust: 4,
  /** 1:1s: per 1:1, trust gained and energy spent. */
  oneOnOneTrust: 2,
  oneOnOneEnergy: 1,
  /** Backfill: months before a lost head is replaced, the skill a fast backfill costs, and the stress of each month without the head. */
  backfillMonths: { fast: 1, holdTheBar: 2 } as const,
  fastBackfillSkill: 5,
  backfillGapStress: 4,
  /** Skip-level listening: energy, and the trust it costs a manager who trusts the player less than this. */
  skipLevelEnergy: 3,
  skipLevelTrust: 4,
  skipLevelTrustBelow: 50,
  /** Weeks a surfaced problem the player settled stays settled for that team before it can be raised again. */
  issueSettledWeeks: 26,
  /** Weeks a friction one team raised rests before another team's skip-level raises it. */
  issueRestWeeks: 78,
  /** Drift: the share of the way a team moves each month toward what its manager sustains, and how much faster hands-off under a struggling one. */
  driftShare: 0.25,
  handsOffDrift: 1.6,
  sustains: { motivationBase: 30, motivationPerSkill: 0.6, stressBase: 55, stressPerSkill: 0.5 },
  /** The management skill a leaderless team is treated as having. */
  leaderlessSkill: 15,
  /** A manager's motivation when the month serves their want or doesn't, and the share their stress moves toward their team's. */
  wantServed: 3,
  wantUnserved: -2,
  managerStressShare: 0.25,
  /** Moments: the most a month holds, and the risk at or above which a project counts as at risk for a dispute. */
  momentCap: 5,
  /** The most everyday moments (skip-level problems, staffing, disputes, approvals, new work) a month holds; the rest wait. */
  // One a month: the rest of a month is written situations, so the level's own kinds don't repeat month after month.
  everydayCap: 1,
  /** A stay conversation: the energy giving a restless leader what they want costs, and the motivation and trust it gives them. */
  stay: { energy: 3, motivation: 8, trust: 4 },
  atRiskProject: 40,
  /** Escalations: how much stepping in and coaching fix a team's stress, what they cost, and the skill coaching grows. */
  stepInFix: 15,
  stepInEnergy: 6,
  /** A project an escalation names as slipping: how near its deadline coaching can no longer pull it back, and the share of its scope stepping in recovers, or coaching and leaving it with a capable manager recover when there is time. */
  urgentWeeks: 8,
  /** Months an answered escalation's problem waits before the same team brings it again: the rest of a quarter. */
  escalationRestMonths: 2,
  stepInRecovery: 0.15,
  coachRecovery: 0.1,
  /** Reputation it costs to take a problem above the manager to your own manager. */
  escalateReputation: 3,
  /** Reputation it costs instead when the problem was the manager's own to settle. */
  escalateNeedless: 6,
  coachFix: 8,
  /** Trust a strong manager loses when coached on a friction they could settle alone, and a capable one gains when it is left with them. */
  overCoachTrust: 3,
  leaveTrust: 3,
  coachEnergy: 1,
  coachGrowth: 3,
  /** Staffing: the stress a moved head relieves and adds, and the trust a now-busy giving manager loses. */
  moveRelief: 10,
  moveStress: 6,
  moveTrust: 5,
  /** Disputes: the skill agreeing grows, the relief and trust cost of deciding, and the risk letting it run adds. */
  agreeGrowth: 2,
  agreeEnergy: 1,
  agreeRelief: 5,
  /** Weeks a dispute the player agreed or decided stays settled between those two teams: a quarter. */
  disputeSettledWeeks: 13,
  decideRelief: 10,
  decideTrust: 5,
  letRunRisk: 8,
  /** New work: the stress spreading it adds to every team, and the reputation declining it costs. */
  spreadStress: 6,
  declineWork: 8,
  /** While the player decides each offer of new work, the weeks between offers for a team with room. */
  newWorkOfferWeeks: 24,
  /** The weeks between everyday frictions that come back as moments, across the group. */
  frictionRestWeeks: 24,
  /** Management skill gained in a period that meets the goal to grow a manager, short of a new band. */
  goalGrowth: 12,
  /** How many teams besides the idle one a launch or handover is offered to. */
  newWorkOtherTeams: 2,
  /** A launch's risk: the team skill at which it carries its drawn risk, and the risk each point of skill below that adds (above it, takes away). */
  launchSkillPivot: 50,
  launchSkillRisk: 0.5,
  /** New work that differs: a launch's reputation taken and declined; a handover's tech debt and decline; the idle team's own project's motivation, taken and declined. */
  launchReputation: 3,
  launchDecline: 10,
  handoverTechDebt: 60,
  handoverDecline: 3,
  ownProjectMotivation: 8,
  ownProjectDeclineMotivation: 5,
  /** Approvals: the motivation an unearned promotion costs the team, the trust asking for evidence and refusing cost, and the weeks between a team's proposals. */
  approvalDip: 5,
  evidenceTrust: 3,
  /** Trust a careful manager loses when asked for the evidence they had all along: they hear it as doubt. */
  carefulEvidenceTrust: 8,
  /** Trust a strict manager gains when the player approves their case without asking for the evidence. */
  approveTrust: 3,
  refuseTrust: 4,
  approvalCooldownWeeks: 26,
  /** Months between recap lines on what became of someone from the player's first team. */
  formerEveryMonths: 3,
  /** Reputation a generous rater's case, approved without the evidence, costs the player when the room asks about it at the next calibration. */
  weakCaseReputation: 3,
  /** The trust in the player a lenient manager needs to take a calibration correction on board and propose closer to the evidence for good. */
  correctionTrust: 50,
  /** The fewest weeks between two approvals across the whole group: about twice a year. */
  approvalGroupWeeks: 24,
  /** Setting expectations before calibration: the energy it costs, and how many rating steps it takes off each manager's leniency for that calibration. */
  prepEnergy: 4,
  prepLeniency: 1,
  /** Restructuring: the month it is offered from, and the skill a team loses when its strongest is promoted out. */
  restructureMonth: 12,
  restructureSkill: 5,
  /** Months the restructuring can be let wait before the fourth team goes to another group, and the standing that costs. */
  restructureWaits: 3,
  restructureLapseReputation: 3,
  /** Promoting a replacement from the team: the new manager's management skill, their trust (they know the team and the player), and the skill the team loses. */
  promotedSkill: [30, 39] as const,
  promotedTrust: 65,
  promoteSkill: 2,
  /** Calibration: a pleased manager's motivation, the trust each head marked below their proposal costs, and the motivation a team loses per rating step its ratings stray from its delivery. */
  calAcceptMotivation: 3,
  calTrustPerHead: 2,
  calUnfairMotivation: 6,
  /** What holding back a team's last top rating costs its motivation and its manager's trust, and adds to its risk of losing people, by whose it is; and the motivation a team gains when someone held back last time keeps theirs. */
  calCase: {
    again: { motivation: 7, trust: 5, risk: 4 },
    leaving: { motivation: 3, trust: 2, risk: 12 },
    unseen: { motivation: 3, trust: 2, risk: 0 },
    waits: { motivation: 0, trust: 0, risk: 0 },
  },
  calCaseKept: 3,
  /** How long a team remembers who gave one up: the next calibration. */
  calCaseWeeks: 32,
  /** What the room's trimming costs a team's motivation and its manager's trust beyond the player's own choice. */
  calRoomMotivation: 4,
  calRoomTrust: 4,
  /** The group's curve: the share of its heads that may hold a top rating, the reputation an exception needs to hold, and what arguing for one costs. */
  curveShare: 0.4,
  /** The most heads the room ever cuts from what an exceptionally strong group delivered: it stretches the curve to this far short of it. */
  curveMaxShortfall: 3,
  /** How far short of a strong group's delivered top ratings the room cuts at a calibration, drawn each time: the most and the fewest. */
  // A fixed cut left a well-run group exactly as far over the curve every calibration, which read as a formula.
  curveShortfall: [1, 4] as const,
  /** Where the fair reputation band begins: the standing at which the room hears an earned case, so the scene can name it. */
  curveExceptionReputation: 40,
  curveExceptionCost: 4,
  /** Weeks the room remembers an argument, and won't hold another: the next calibration. */
  curveMemoryWeeks: 26,
  /** Delivery: the score thresholds for partial, meets, exceeds and outstanding, between which a team's heads climb, and the share of heads a rating either side. Set so a well-run group delivers a few more top ratings than the curve holds. */
  deliveryThresholds: [20, 50, 82, 96] as const,
  deliverySpread: 0.2,
  /** Months before promotion is possible, and the month of the last review. */
  promotionFromMonth: 18,
  lastReviewMonth: 36,
  /** The review's targets. */
  review: {
    completedOnTime: { target: 4, tolerance: 1 },
    onScheduleShare: { target: 0.85, tolerance: 0.1 },
    regrettedAttrition: { target: 0, tolerance: 1, best: 0 },
    motivation: { target: 70, tolerance: 5 },
    stress: { target: 15, tolerance: 8 },
    managerGrowth: { target: 10, tolerance: 4 },
    healthHeld: { target: 0.67, tolerance: 0.2 },
    calibrationQuality: { target: 0.9, tolerance: 0.1, best: 1 },
    goal: { target: 0.5, tolerance: 0.4 },
  },
};
