/** The director level's tunable values, set by the balance harness and playtesting. */
export const DIRECTOR_TUNING = {
  /** Weeks in a quarter: one turn. */
  weeksPerQuarter: 13,
  /** Stress an outside hire adds to the group while it adjusts. */
  hireStress: 10,
  /** A generated group's headcount and health. */
  groupSize: [12, 20] as const,
  groupSkill: [35, 75] as const,
  groupMotivation: [40, 75] as const,
  groupStress: [20, 55] as const,
  /** A generated group's project: weeks to its deadline, and its scope per week of that, so a healthy group lands it near the deadline. */
  groupProjectDeadline: [39, 65] as const,
  groupProjectScopePerWeek: [14, 22] as const,
  /** A generated senior manager's management skill. */
  seniorSkill: [30, 75] as const,
  /** The executive's and peers' trust in the player, motivation and stress when the level begins. */
  outsiderTrust: [40, 70] as const,
  outsiderMotivation: [40, 80] as const,
  outsiderStress: [15, 50] as const,
  /** Quarters between reviews, the quarter promotion is possible from, and the quarter of the last review. */
  reviewEveryQuarters: 2,
  promotionFromQuarter: 6,
  lastReviewQuarter: 12,
  /** Quarters in a row at the edge that burn the player out. */
  burnoutQuarters: 2,
  /** Where the time goes: the trust the room above gains or loses, and the groups' motivation and senior managers' trust. */
  time: { aboveTrust: 4, groupMotivation: 9, seniorTrust: 3 },
  /** Staff meetings in a quarter: each senior manager's trust gained, and the player's energy spent. */
  staffMeeting: { weekly: { trust: 6, energy: 6 }, fortnightly: { trust: 3, energy: 3 } },
  /** The listening tour's energy. */
  tourEnergy: 4,
  /** Drift: the share of the way a group moves in a quarter toward what its senior manager sustains. */
  driftShare: 0.5,
  sustains: { motivationBase: 30, motivationPerSkill: 0.6, stressBase: 55, stressPerSkill: 0.5 },
  /** The motivation a group loses for each rating step its calibrated ratings sit above what it delivered. */
  calibrationMotivation: 6,
  /** The management skill a leaderless group is treated as having. */
  leaderlessSkill: 15,
  /** A senior manager's motivation when the quarter serves their want or doesn't, and the share their stress moves toward their group's. */
  wantServed: 6,
  wantUnserved: -4,
  seniorStressShare: 0.4,
  /** The most moments a quarter holds. */
  momentCap: 8,
  /** Weeks after a group receives heads during which its people don't raise headcount that never arrived: two quarters. */
  headcountIssueRestWeeks: 26,
  /** A stay conversation: the energy giving a restless leader what they want costs, and the motivation and trust it gives them. */
  stay: { energy: 4, motivation: 8, trust: 4 },
  /** Headcount: heads given a quarter at neutral standing, per point of the executive's trust and of reputation above 50, the most given, onboarding stress per head, and the executive's trust lost per head held back. */
  /** Headcount comes every this many quarters, that many quarters' heads at once. */
  headcountEveryQuarters: 2,
  /** Quarters between recap lines on what became of someone from the player's first team. */
  formerEveryQuarters: 2,
  /** Weeks a listening-tour friction a group had settled stays settled before the tour can raise it again. */
  tourSettledWeeks: 52,
  head: { base: 1.75, perTrust: 0.02, perReputation: 0.015, max: 2.5, onboardingStress: 2, heldTrust: 2 },
  /**
   * Asks for heads: how far above or below their need a senior manager asks, the most one asks for, the losses in half a
   * year and the projects below which they ask to backfill or for more; for new work, the share of what the group could
   * do in its weeks that they offer, and how much each step of overstating adds; the losses a promise to stop the
   * leaving allows; the stress a needed head takes off a strained group; the trust a backed ask earns and a refused
   * one, or being asked for the case, costs; and what a promise kept or broken moves the executive's trust, and a broken one the player's reputation; and for each head beyond what the group needed, the progress a slipping project loses to bringing them up to speed, and otherwise the motivation a group loses to people with too little to do.
   */
  ask: { bias: [-1, 2] as const, most: 5, lostFrom: 2, roomBelow: 2, workWeeks: 39, workShare: 0.55, workPerBias: 0.2, keepMost: 1, easeStress: 4, backedTrust: 3, refusedTrust: 4, caseTrust: 3, doubtedTrust: 6, keptTrust: 3, brokenTrust: 6, brokenReputation: 3, overSlow: 45, overMotivation: 4 },
  /** Bets: how many are offered, their scope per week to their deadline at most, that scope as a percentage of one group's room and at least a week, weeks to deadline and stakes, weeks overdue before one fails, progress lost under a strained group, progress a trusting peer adds and the trust that takes, and how far promising more raises stakes. */
  bets: { offers: [2, 3] as const, scopePerWeek: [40, 80] as const, roomShare: [60, 140] as const, leastPerWeek: 15, deadline: [26, 52] as const, landing: [6, 12] as const, failing: [8, 14] as const, grace: 13, strainedSlow: 20, peerSpeed: 15, peerTrust: 60, promiseFactor: 1.25 },
  /** Engineers a group is known for, at the handover. */
  knownFor: 3,
  /**
   * Who leads a bet: what being given one they wanted earns, what seeing it go to someone else or unfunded costs, a peer's
   * trust when one they wanted is funded or not, its work a quarter as a share of its scope when its lead wanted it, when
   * one who overstates did, when they didn't ask and when they lead a second, and what landing or failing does to them.
   */
  champion: { givenTrust: 3, givenMotivation: 5, passedTrust: 4, unfundedTrust: 2, peerFunded: 4, peerUnfunded: 3, wantedSpeed: 0.03, keenSlow: 0.2, unaskedSlow: 0.1, secondSlow: 0.15, landedMotivation: 6, landedSkill: 3, failedMotivation: 6 },
  /**
   * The quarterly review: trust telling it straight and standing by the dates earns, and what each thing still in trouble
   * a quarter on costs of it; the trust and reputation asking for more time costs, the weeks it gives and what a
   * bet's landing is then worth; reputation per thing in trouble, reputation leading with wins
   * earns, what being found out costs, and what promising more earns; in a quarter with nothing in trouble, the motivation
   * crediting one senior manager earns them and, a little, their group, and costs each of the others, the reputation it earns, and each one's motivation
   * taking the credit costs.
   */
  review: { repeatQuarters: 2, straightTrust: 4, stoodTrust: 5, timeTrust: 2, timeReputation: 4, timeWeeks: 13, timeStakes: 0.5, troubleReputation: 2, winsReputation: 4, caughtTrust: 10, caughtReputation: 8, promiseReputation: 3, creditMotivation: 9, creditGroupMotivation: 4, creditOthers: 2, creditReputation: 1, claimMotivation: 3, plainReputation: 1 },
  /** Peers: the stress agreeing costs a group, and a trade, trust agreeing earns, trust at which negotiating works and what it moves, trust refusing costs, and the trust below which a peer goes to the executive and what that costs. */
  // A peer asks at most every third quarter, so each ask moves trust enough to matter on its own.
  peerAskRestQuarters: 2,
  peer: { askStress: 6, tradeStress: 3, agreeTrust: 14, negotiateAt: 50, negotiateTrust: 10, refuseTrust: 14, escalateBelow: 30, escalateTrust: 6 },
  /**
   * A group in trouble: what coaching fixes and grows, the share of a slipping project's scope each point of fixing
   * brings back, what deciding fixes and costs, and what pairing with a capable peer grows and costs the peer's group;
   * and the lateness ceiling: past it, a re-plan to what lands in a quarter, or stopping the work, each at a cost in standing.
   */
  trouble: { coachFix: 8, paceShare: 0.01, coachGrowth: 3, decideFix: 15, decideEnergy: 6, decideTrust: 5, pairGrowth: 6, pairStress: 4, replanWeeks: 26, replanTo: 13, replanReputation: 3, stopReputation: 6 },
  /** Org design: group sizes above which a split is offered and below which a merge is. */
  org: { max: 32, min: 6 },
  /** A senior manager promoted from the group: management skill, trust, and the group's skill lost. */
  // A line manager promoted to lead their group already manages: they start capable, and know the group and the player.
  newSenior: { promotedSkill: [35, 55] as const, promotedTrust: 65, promoteSkill: 2 },
  /**
   * Regretted losses a review period may hold and still be on target, per head in the organization as the period
   * begins, and never fewer than the floor: an organization that grows each quarter loses more people at the same health.
   */
  // A healthy organization loses about an eighth of its people a year (the simulation core's aggregate attrition rate), about one in sixteen a review period, most of them people you would have kept. The target, one in twenty, sits below that, and the tolerance covers the rest of a healthy period's losses.
  regretted: { perHead: 0.05, floor: 3 },
  /** The review's targets. */
  review_targets: {
    betsLanded: { target: 0.5, tolerance: 0.3 },
    projectsOnTime: { target: 1, tolerance: 1 },
    // The target is the period's own (regrettedTarget); on target up to the regretted-attrition goal's limit, so the measure and the goal agree.
    regrettedAttrition: { target: 3, tolerance: 1 },
    motivation: { target: 60, tolerance: 10 },
    stress: { target: 45, tolerance: 10 },
    executiveConfidence: { target: 60, tolerance: 10 },
    goal: { target: 0.5, tolerance: 0.4 },
  },
};
