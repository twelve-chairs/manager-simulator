/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { fixedRules, ruleAsks } from './better';
import { realContent, summarize, table, type Summary } from './harness';
import { SENIOR_BALANCE_TUNING, playSeniorRun, type SeniorSeen, type SeniorStrategy } from './senior';
import { SENIOR_STRATEGIES, blindCalibration, settleByCase, settleOnEvidence, seniorContrarian, seniorDelegator, seniorHero, seniorIdle, seniorSound, seniorSoundSkip } from './senior-strategies';
import { BETTER_CHOICES } from './strategies';
import type { SeniorMoment } from './senior';
import type { SeniorState } from '../../src/levels/senior-manager';

const CONTENT = realContent();
const SEEDS = Array.from({ length: Number(process.env.BALANCE_SEEDS ?? 40) }, (_, i) => i + 1);
const T = SENIOR_BALANCE_TUNING;

let summaries: Summary[] | undefined;
/** Every senior strategy over every seed, played once and shared by the checks. */
function measure(): Summary[] {
  summaries ??= SENIOR_STRATEGIES.map((s) => summarize(s as never, SEEDS.map((seed) => playSeniorRun(s, seed, CONTENT))));
  return summaries;
}
const of = (name: string) => measure().find((s) => s.strategy === name)!;
const naive = () => measure().filter((s) => s.naive);

describe('playing senior manager runs', () => {
  // @spec BAL-SENIOR-008
  it('answers situations: idle waits, hero and delegator take the first choice, the contrarian the last, sound the better one', () => {
    const [id, better] = Object.entries(BETTER_CHOICES).find(([, e]) => typeof e === 'string') as [string, string];
    const seen = {} as SeniorSeen;
    // level-moment choice ids around the better one, so a strategy's own preferences would show if it used them
    const situation = (ids: string[]): SeniorMoment => ({ id: 'p1', source: 'situation', situationId: id, title: 't', text: 't', choices: ids.map((c) => ({ id: c, label: c })) });
    for (const ids of [['coach', better, 'decide'], ['decide', 'letThem', better, 'coach']]) {
      const m = situation(ids);
      expect(seniorIdle.choose(seen, m)).toBe('wait');
      expect(seniorHero.choose(seen, m)).toBe(ids[0]);
      expect(seniorDelegator.choose(seen, m)).toBe(ids[0]);
      expect(seniorContrarian.choose(seen, m)).toBe(ids.at(-1));
      expect(seniorSound.choose(seen, m)).toBe(better);
      expect(seniorSoundSkip.choose(seen, m)).toBe(better);
    }
    // the better choice not offered: the first offered one
    expect(seniorSound.choose(seen, situation(['decide', 'coach']))).toBe('decide');
  });

  // @spec BAL-SENIOR-001
  it('starts the senior manager from an outside hire and plays up to 36 months, acknowledging reviews', () => {
    const r = playSeniorRun(seniorIdle, 1, CONTENT);
    expect(r.months).toBeGreaterThan(0);
    expect(r.months).toBeLessThanOrEqual(T.months);
    expect(r.ratings.length).toBeLessThanOrEqual(6);
    if (r.ending === null) expect(r.months).toBe(T.months);
  });

  // @spec BAL-SENIOR-002
  it('shows a strategy only the view and the month’s moments, and fails with strategy, seed and month on a refused command', () => {
    const seen: SeniorSeen[] = [];
    const spy: SeniorStrategy = { name: 'spy', naive: true, habits: (s) => (seen.push(s), []), choose: () => 'wait' };
    playSeniorRun(spy, 2, CONTENT);
    expect(seen.length).toBeGreaterThan(0);
    expect(Object.keys(seen[0]!).sort()).toEqual(['month', 'reviews', 'view']);
    expect(seen[0]!.view.managers).toHaveLength(3);
    const bad: SeniorStrategy = { name: 'bad', naive: true, choose: () => 'nonsense' };
    expect(() => playSeniorRun(bad, 3, CONTENT)).toThrow(/bad, seed 3, month \d+/);
  });

  // @spec BAL-SENIOR-003
  it('records ratings and endings and summarizes them as for the line manager', () => {
    const r = playSeniorRun(seniorSound, 4, CONTENT);
    expect(['promoted', 'burnout', 'managedOut', null]).toContain(r.ending);
    const s = summarize(seniorSound as never, [r]);
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(4);
  });
});

describe('senior manager balance', { timeout: Math.max(120_000, SEEDS.length * SENIOR_STRATEGIES.length * 1_000) }, () => {
  // @spec BAL-SENIOR-004, BAL-SENIOR-007
  // @spec BAL-CHOICE-008
  it('holds every rule sound practice asked often to deciding something', () => {
    measure();
    expect(fixedRules(ruleAsks())).toEqual([]);
  });

  it('reports the senior strategies, sound practice with skip-levels outside every check', () => {
    expect(measure().find((s) => s.strategy === 'sound-skip')!.naive).toBe(false);
    console.log(`\nSenior manager: ${SEEDS.length} seeds per strategy, ${T.months} months\n${table(measure())}\n`);
  });

  // @spec BAL-SENIOR-005
  it('rewards sound practice, lets it earn promotion, keeps naive play from promotion and sound practice from burnout', () => {
    for (const n of naive()) expect({ vs: n.strategy, margin: of('sound').score - n.score >= T.scoreMargin }).toEqual({ vs: n.strategy, margin: true });
    expect(of('sound').promoted).toBeGreaterThanOrEqual(T.minSoundPromotionShare);
    for (const n of naive()) expect({ strategy: n.strategy, promoted: n.promoted <= T.maxNaivePromotionShare }).toEqual({ strategy: n.strategy, promoted: true });
    expect(of('sound').burnout).toBeLessThanOrEqual(T.maxSoundBurnoutShare);
  });

  // @spec BAL-SENIOR-009
  it('pays sound practice for choosing whose rating gives way, over letting the room trim or taking it from whoever can least bear it', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.calibrationSeeds) }, (_, i) => i + 1);
    const measured = (s: SeniorStrategy) => {
      const runs = seeds.map((seed) => playSeniorRun(s, seed, CONTENT));
      const mean = (f: (r: (typeof runs)[number]) => number[]) => {
        const all = runs.flatMap(f);
        return all.reduce((n, x) => n + x, 0) / Math.max(1, all.length);
      };
      return {
        score: summarize(s as never, runs).score,
        motivation: mean((r) => Object.values(r.last.sim.teams).flatMap((t) => (t.aggregate ? [t.aggregate.motivation] : []))),
        trust: mean((r) => (r.last.level as SeniorState).teamIds.flatMap((t) => { const l = r.last.sim.teams[t]?.leader; return l?.kind === 'person' ? [r.last.sim.people[l.id]!.trust] : []; })),
      };
    };
    const rows = {
      sound: measured(seniorSound),
      trim: measured(blindCalibration('trim', settleOnEvidence)),
      argue: measured(blindCalibration('argue', settleOnEvidence, 'argue')),
      dearest: measured(blindCalibration('dearest', (m) => settleByCase(m, ['again', 'leaving', 'unseen', 'waits']))),
    };
    for (const [name, x] of Object.entries(rows)) console.log(`Calibration ${name}, ${seeds.length} seeds: score ${x.score.toFixed(3)}, motivation ${x.motivation.toFixed(1)}, manager trust ${x.trust.toFixed(1)}`);
    for (const name of ['trim', 'dearest'] as const) expect({ vs: name, margin: rows.sound.score - rows[name].score >= T.calibrationMargin, motivation: rows.sound.motivation > rows[name].motivation }).toEqual({ vs: name, margin: true, motivation: true });
  });

  // @spec BAL-SENIOR-006
  it('does not manage sound practice out often', () => {
    expect(of('sound').managedOut).toBeLessThanOrEqual(T.maxSoundManagedOutShare);
  });
});
