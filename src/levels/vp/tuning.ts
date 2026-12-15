/** The VP level's tunable values, set by the balance harness and playtesting. */
export const VP_TUNING = {
  /** Weeks past its deadline beyond which a late project is named in every recap, with those weeks (VP-RECAP-013). */
  farLateWeeks: 26,
  /** Quarters between recap lines on what became of someone from the player's first team. */
  formerEveryQuarters: 2,
  /** Weeks in a quarter: one turn. Quarters in a year, and in a half. */
  weeksPerQuarter: 13,
  quartersPerYear: 4,
  quartersPerHalf: 2,
  /** Stress an outside hire adds to the division while it adjusts. */
  hireStress: 10,
  /** A generated division's headcount and health, and its projects: weeks to their deadline, and scope per week of that. */
  division: {
    size: [36, 56] as const,
    skill: [35, 75] as const,
    motivation: [40, 75] as const,
    stress: [20, 55] as const,
    projectDeadline: [39, 65] as const,
    projectScopePerWeek: [40, 62] as const,
  },
  /** A generated director's management skill. */
  directorSkill: [35, 75] as const,
  /** The CEO's and peers' trust in the player, motivation and stress when the level begins. */
  outsiderTrust: [40, 70] as const,
  outsiderMotivation: [40, 80] as const,
  outsiderStress: [15, 50] as const,
  /** Quarters between reviews, the quarter promotion is possible from, and the quarter of the last review. */
  reviewEveryQuarters: 2,
  promotionFromQuarter: 6,
  lastReviewQuarter: 12,
  /** Quarters in a row at the edge that burn the player out. */
  burnoutQuarters: 2,
  /** The most moments a quarter holds. */
  momentCap: 8,
  /** A stay conversation: the energy giving a restless leader what they want costs, and the motivation and trust it gives them. */
  stay: { energy: 4, motivation: 8, trust: 4 },
  /** Drift, as at the director level: the share of the way a division moves in a quarter toward what its director sustains. */
  drift: {
    driftShare: 0.5,
    sustains: { motivationBase: 30, motivationPerSkill: 0.6, stressBase: 55, stressPerSkill: 0.5 },
    leaderlessSkill: 15,
    wantServed: 6,
    wantUnserved: -4,
    leaderStressShare: 0.4,
  },
  /** The motivation a division loses for each rating step its calibrated ratings sit above what it delivered. */
  calibrationMotivation: 6,
  /** Your first team: trust gained and lost each quarter with the function first, and with the leadership team first. */
  firstTeam: { functionDirectorTrust: 3, functionPeerTrust: 3, leadershipTrust: 3, leadershipDirectorTrust: 1 },
  /** How you lead your directors: growth from stepping back, and what close review speeds, steadies and costs. */
  directors: { growth: 2, prioritySpeed: 40, steadyShare: 0.25, trust: 3, energy: 4 },
  /** Annual planning: the planned heads at neutral standing, more per point of the CEO's trust and of reputation above 50, the most planned, and what asking for more and giving to a peer move. */
  planning: { base: 8, perTrust: 0.1, perReputation: 0.08, max: 16, functionFirst: 2, more: 5, moreAt: 55, morePeerTrust: 8, missedTrust: 10, missedReputation: 8, give: 3, givePeerTrust: 12, giveCeoTrust: 5, onboardingStress: 1 },
  /** The company priority: its scope per week to its deadline, weeks to its deadline within the half, its stake, the stress one division carrying it takes on, the share spreading it slows it by, and the CEO's trust pushing back costs. */
  priority: { scopePerWeek: [50, 100] as const, deadline: [20, 25] as const, stake: [8, 14] as const, oneStress: 8, spreadShare: 0.35, pushTrust: 8 },
  /** Asks for the year's heads: how many times a group's heads a division asks for, the active projects below which one has room for more, weeks to the deadline of work a director offers to take on and the share of their division's work it is with no bias, trust backing and refusing move, what heads beyond the need cost, and the CEO's trust and standing a promise kept or broken moves. */
  ask: { scale: 3, roomBelow: 3, workWeeks: 39, workShare: 0.75, backedTrust: 3, refusedTrust: 4, overSlow: 30, overMotivation: 2, keptTrust: 3, brokenTrust: 6, brokenReputation: 3 },
  /** Who leads the company priority, as for a director's bet: what being given it, seeing it go to someone else or to nobody moves; its pace a quarter as a share of its scope; the stress carrying a second running adds; and what landing or failing does to them. */
  lead: { givenTrust: 3, givenMotivation: 5, passedTrust: 4, nobodyTrust: 2, wantedSpeed: 0.03, keenSlow: 0.2, unaskedSlow: 0.1, againStress: 8, landedMotivation: 6, landedSkill: 3, failedMotivation: 6 },
  /** Leadership disputes: how often one comes, the trust each answer moves, the trust a trade needs (less with the leadership team first), the energy it costs, the stress and the share of each project's scope it costs the division that pays for it and the weeks before that one pays again, and the trust waiting costs. */
  dispute: { chance: 0.6, ceoTrust: 6, loserTrust: 5, functionTrust: 4, peersTrust: 6, tradeAt: 60, tradeAtFirst: 40, tradeTrust: 6, tradeEnergy: 3, tradeStress: 14, tradeSlow: 0.2, tradeEvery: 52, waitTrust: 8, waitCeo: 8 },
  /** A peer's ask: how often one comes in a quarter with no dispute, the share of peers who repay squarely and the trust at which each kind does, the share of a division asked for, what lending costs it and its director, the weeks it is tired of lending, what each answer does to the peer's trust, and what each repayment is worth: heads, the share of the priority's scope, done below which it needs it, and the share of a cut. */
  peerAsk: { chance: 0.8, square: 0.5, squareAt: 20, sharpAt: 80, share: 0.08, stress: 12, slow: 0.15, leadTrust: 3, lentWeeks: 52, giveTrust: 6, dealTrust: 3, refuseTrust: 6, heads: 3, helpBelow: 0.75, helpShare: 0.25, cutShare: 0.34 },
  /** Cuts: the quarter of the level from which the company may ask, the chance it does each quarter, the share of heads, and what each way of cutting costs. */
  cuts: { fromQuarter: 5, chance: 0.3, share: [0.08, 0.12] as const, onceMotivation: 6, acrossMotivation: 14, acrossSlow: 0.08, waveMotivation: 5, waveRisk: 6, givenTrust: 6 },
  /** A division losing people: what sitting down with its director and people gives the division's motivation and the director's trust and costs the player's energy, and what taking work off it eases its stress by and slows its projects by. */
  leaving: { motivation: 8, trust: 3, energy: 4, stress: 10, slow: 0.04 },
  /** Directors at odds: how often, the growth settling it together brings, the trust deciding costs, and how much leaving it slows. */
  odds: { chance: 0.4, growth: 3, trust: 6, slow: 0.04 },
  /** The all-hands: motivation telling the truth steadies in a hard quarter, a celebration lifts, a celebration found out costs, what putting one division's work in front of everyone gives it and its director and costs the directors of the others that shipped, what naming the one division that shipped at a routine all-hands gives it, and what hard news lands more softly by on a function told what was hard. */
  allHands: { truthMotivation: 4, celebrateMotivation: 4, caughtMotivation: 9, spotlightMotivation: 8, spotlightTrust: 5, spotlightOthers: 2, warnedMotivation: 3, routineMotivation: 2 },
  /** A director promoted from the division: management skill, trust, and the division's skill lost. */
  newDirector: { promotedSkill: [35, 55] as const, promotedTrust: 65, promoteSkill: 2 },
  /**
   * Regretted losses a review period may hold and still be on target, per head in the function as the period begins,
   * and never fewer than the floor: a function of about 140 heads loses six to eight people it would have kept a period.
   */
  regretted: { perHead: 0.045, floor: 5 },
  review_targets: {
    prioritiesLanded: { target: 0.5, tolerance: 0.3 },
    projectsOnTime: { target: 1, tolerance: 1 },
    // The target is the period's own (regrettedTarget); on target up to the regretted-attrition goal's limit, so the measure and the goal agree.
    regrettedAttrition: { target: 5, tolerance: 1 },
    motivation: { target: 60, tolerance: 10 },
    stress: { target: 45, tolerance: 10 },
    ceoConfidence: { target: 60, tolerance: 10 },
    peerConfidence: { target: 55, tolerance: 10 },
    goal: { target: 0.5, tolerance: 0.4 },
  },
};
