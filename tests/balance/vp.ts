import { directorLevel } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { vpLevel, type VpState, type VpView } from '../../src/levels/vp';
import type { Dependencies, Run } from '../../src/loop';
import type { CareerLevel } from '../../src/loop/types';
import { conductReview } from '../../src/review';
import type { Situation } from '../../src/situations';
import { playQuarterRun, type QuarterLevelPlay, type QuarterRunResult, type QuarterSeen, type QuarterStrategy } from './upper';

/** The VP's harness tuning: the whole level, six reviews, and the checks' thresholds. */
export const VP_BALANCE_TUNING = {
  quarters: 12,
  scoreMargin: 0.3,
  minSoundPromotionShare: 0.3,
  /** Fewest seeds the checks on one lever play; and how much larger a share of promises and priorities sound practice keeps and lands. */
  askSeeds: 400,
  askMargin: 0.06,
  leadMargin: 0.04,
  /** How far sound practice's score exceeds letting every leadership dispute wait, or siding with the function in each. */
  disputeMargin: 0.1,
  /** How far sound practice's score exceeds one answer to every peer's ask, and how much larger a share of what it is owed is made good. */
  peerMargin: 0.015,
  peerKeptMargin: 0.1,
  maxNaivePromotionShare: 0.2,
  maxSoundBurnoutShare: 0.1,
  maxSoundManagedOutShare: 0.1,
} as const;

export const VP_DEPS: Dependencies = { levels: [lineManagerLevel, seniorManagerLevel, directorLevel, vpLevel], review: conductReview };

export type VpSeen = QuarterSeen<VpView>;

/** The current moment as the scene shows it: the level's own, from its view, or a presented situation. */
type Shown = VpView['moments'][number];

export interface VpMomentSeen {
  id: string;
  source: 'level' | 'situation';
  situationId?: string;
  /** For a situation: the people and teams its scene names, by role (BAL-CHOICE-006). */
  bound?: Record<string, string>;
  title: string;
  text: string;
  choices: { id: string; label: string }[];
  kind?: VpView['moments'][number]['kind'];
  divisionId?: string;
  personId?: string;
  otherId?: string;
  heads?: number;
  asks?: Shown['asks'];
  champion?: Shown['champion'];
  fit?: Shown['fit'];
  leads?: Shown['leads'];
  voices?: Shown['voices'];
  lend?: Shown['lend'];
}

export type VpStrategy = QuarterStrategy<VpView, VpMomentSeen>;

function momentOf(run: Run, view: VpView, id: string): VpMomentSeen {
  const entry = run.week.find((m) => m.id === id)!;
  if (entry.source === 'situation') {
    const p = run.presented.find((x) => x.id === id)!;
    // @spec BAL-CHOICE-006
    return structuredClone({ id, source: 'situation', situationId: p.situationId, title: entry.title, text: p.text, choices: p.choices, bound: p.bindings });
  }
  const m = view.moments.find((x) => x.id === id)!;
  return structuredClone({ id, source: 'level', title: m.title, text: m.text, choices: m.choices, kind: m.kind, ...(m.divisionId && { divisionId: m.divisionId }), ...(m.personId && { personId: m.personId }), ...(m.otherId && { otherId: m.otherId }), ...(m.heads !== undefined && { heads: m.heads }), ...(m.asks && { asks: m.asks }), ...(m.champion && { champion: m.champion }), ...(m.fit && { fit: m.fit }), ...(m.leads && { leads: m.leads }), ...(m.voices && { voices: m.voices }), ...(m.lend && { lend: m.lend }) });
}

const VP_PLAY: QuarterLevelPlay<VpView, VpMomentSeen> = {
  deps: VP_DEPS,
  handovers: [seniorManagerLevel, directorLevel, vpLevel] as CareerLevel<unknown>[],
  quarters: VP_BALANCE_TUNING.quarters,
  view: (run) => vpLevel.view(run.level as VpState, run.sim) as VpView,
  momentOf,
  regretted: (run) => (run.level as VpState).regretted.reduce((n, r) => n + r.count, 0),
};

/** Plays the VP level from a seed: a line manager run handed straight up three times to outside hires, then up to 12 quarters. */
// @spec BAL-VP-001, BAL-VP-002, BAL-VP-003
export const playVpRun = (strategy: VpStrategy, seed: number, content: Situation[]): QuarterRunResult => playQuarterRun(VP_PLAY, strategy, seed, content);
