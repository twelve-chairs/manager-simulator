/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { fixedRules, ruleAsks } from './better';
import { realContent, summarize, table, type Summary } from './harness';
import type { DirectorState } from '../../src/levels/director';
import { DIRECTOR_BALANCE_TUNING, playDirectorRun, type DirectorMomentSeen, type DirectorSeen, type DirectorStrategy } from './director';
import { DIRECTOR_STRATEGIES, askerBets, blindAt, blindBets, blindReview, directorContrarian, directorHero, directorIdle, directorSound, easiestBets, loudestAsk, neediestAsk, safestAsk, sameHandsBets, turnAsk } from './director-strategies';

const CONTENT = realContent();
const SEEDS = Array.from({ length: Number(process.env.BALANCE_SEEDS ?? 40) }, (_, i) => i + 1);
const T = DIRECTOR_BALANCE_TUNING;

let summaries: Summary[] | undefined;
/** Every director strategy over every seed, played once and shared by the checks. */
function measure(): Summary[] {
  summaries ??= DIRECTOR_STRATEGIES.map((s) => summarize(s as never, SEEDS.map((seed) => playDirectorRun(s, seed, CONTENT))));
  return summaries;
}
const of = (name: string) => measure().find((s) => s.strategy === name)!;
const naive = () => measure().filter((s) => s.naive);

describe('playing director runs', () => {
  // @spec BAL-DIR-001
  it('starts the director from outside hires at both promotions and plays up to 12 quarters, acknowledging reviews', () => {
    const r = playDirectorRun(directorIdle, 1, CONTENT);
    expect(r.quarters).toBeGreaterThan(0);
    expect(r.quarters).toBeLessThanOrEqual(T.quarters);
    expect(r.ratings.length).toBeLessThanOrEqual(6);
    if (r.ending === null) expect(r.quarters).toBe(T.quarters);
  });

  // @spec BAL-DIR-002
  it('shows a strategy only the view and the quarter’s moments, and fails with strategy, seed and quarter on a refused command', () => {
    const seen: DirectorSeen[] = [];
    const spy: DirectorStrategy = { name: 'spy', naive: true, habits: (s) => (seen.push(s), []), choose: () => 'wait' };
    playDirectorRun(spy, 2, CONTENT);
    expect(Object.keys(seen[0]!).sort()).toEqual(['quarter', 'reviews', 'view']);
    expect(seen[0]!.view.seniorManagers).toHaveLength(3);
    const bad: DirectorStrategy = { name: 'bad', naive: true, choose: () => 'nonsense' };
    expect(() => playDirectorRun(bad, 3, CONTENT)).toThrow(/bad, seed 3, quarter \d+/);
  });

  // @spec BAL-DIR-003
  it('records ratings and endings and summarizes them as for the line manager', () => {
    const r = playDirectorRun(directorSound, 4, CONTENT);
    expect(['promoted', 'burnout', 'managedOut', null]).toContain(r.ending);
    const s = summarize(directorSound as never, [r]);
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(4);
  });

  // @spec BAL-DIR-004
  it('plays the strategies by the design’s table', () => {
    const view = { groups: [{ id: 'g2', stress: 1 }, { id: 'g1', stress: 1 }, { id: 'g3', stress: 0 }], habits: { time: 'balanced', staffMeeting: 'weekly', listeningTour: 'none' } };
    const seen = { quarter: 1, view, reviews: [] } as unknown as DirectorSeen;
    const bets = { id: 'm', source: 'level' as const, title: 't', text: 't', kind: 'bets' as const, choices: [{ id: 'none', label: '' }], offers: [{ id: 'bo1', name: 'x', scope: 30, deadlineWeeks: 1, landing: 1, failing: 1, peerId: null }, { id: 'bo2', name: 'y', scope: 20, deadlineWeeks: 1, landing: 1, failing: 1, peerId: null }] };
    // sound practice gives the bet with the least work per week to the calmest hands, and another to someone else
    expect(directorSound.choose(seen, bets)).toBe(`fund:${JSON.stringify({ bo2: 'g3', bo1: 'g1' })}`);
    // it takes a stretch from someone who wants it and claims no more than the card shows, over an easier one nobody asked for
    const leads = ['g1', 'g2', 'g3'].map((groupId) => ({ groupId, id: `p${groupId}`, name: groupId, group: groupId, leading: [] as string[] }));
    const fit = Object.fromEntries(['bo1', 'bo2'].map((o) => [o, { g1: 'a stretch', g2: 'too much', g3: 'within reach' }]));
    const champion = (claims: string) => ({ bo1: { id: 'pg1', name: 'x', peer: false, voice: '', claims, led: { landed: 0, of: 0 } } });
    const wanted = { ...bets, fit, leads, champions: champion('a stretch') } as unknown as DirectorMomentSeen;
    expect(directorSound.choose(seen, wanted)).toContain('"bo1":"g1"');
    expect(directorSound.choose(seen, { ...wanted, champions: champion('within reach') } as unknown as DirectorMomentSeen)).not.toContain('"bo1":"g1"');
    expect(directorSound.choose(seen, { ...wanted, leads: leads.map((l) => ({ ...l, leading: ['Atlas'] })) })).toBe('none');
    expect(directorHero.choose(seen, bets)).toBe(`fund:${JSON.stringify({ bo1: 'g2', bo2: 'g1' })}`);
    const review = { id: 'r', source: 'level' as const, title: 't', text: 't', kind: 'review' as const, choices: ['straight', 'wins', 'promise'].map((id) => ({ id, label: '' })) };
    expect([directorSound, directorHero, directorContrarian].map((s) => s.choose(seen, review))).toEqual(['straight', 'promise', 'wins']);
    expect(directorIdle.choose(seen, review)).toBe('wait');
    // more time for work that can't make its dates, the dates stood by otherwise
    const asking = { ...review, choices: [{ id: 'straight', label: '' }, { id: 'time:p9', label: '' }] };
    const at = (progress: number, schedule: string) => ({ ...seen, view: { ...seen.view, groups: [{ id: 'g1', projects: [{ id: 'p9', progress, scope: 100, schedule }] }] } }) as unknown as DirectorSeen;
    expect([at(90, 'behind'), at(40, 'behind'), at(90, 'overdue'), at(97, 'overdue')].map((x) => directorSound.choose(x, asking))).toEqual(['straight', 'time:p9', 'time:p9', 'straight']);
  });
});

describe('director balance', { timeout: Math.max(180_000, SEEDS.length * DIRECTOR_STRATEGIES.length * 2_000) }, () => {
  // @spec BAL-DIR-004, BAL-DIR-007
  // @spec BAL-CHOICE-008
  it('holds every rule sound practice asked often to deciding something', () => {
    measure();
    expect(fixedRules(ruleAsks())).toEqual([]);
  });

  it('reports the director strategies, sound practice with a listening tour outside every check', () => {
    expect(measure().find((s) => s.strategy === 'sound-tour')!.naive).toBe(false);
    console.log(`\nDirector: ${SEEDS.length} seeds per strategy, ${T.quarters} quarters\n${table(measure())}\n`);
  });

  // @spec BAL-DIR-005
  it('rewards sound practice, lets it earn promotion, keeps naive play from promotion and sound practice from burnout', () => {
    for (const n of naive()) expect({ vs: n.strategy, margin: of('sound').score - n.score >= T.scoreMargin }).toEqual({ vs: n.strategy, margin: true });
    expect(of('sound').promoted).toBeGreaterThanOrEqual(T.minSoundPromotionShare);
    for (const n of naive()) expect({ strategy: n.strategy, promoted: n.promoted <= T.maxNaivePromotionShare }).toEqual({ strategy: n.strategy, promoted: true });
    expect(of('sound').burnout).toBeLessThanOrEqual(T.maxSoundBurnoutShare);
  });

  // @spec BAL-DIR-006
  it('does not manage sound practice out often', () => {
    expect(of('sound').managedOut).toBeLessThanOrEqual(T.maxSoundManagedOutShare);
  });

  // @spec BAL-DIR-010
  it('pays sound practice for what it brings to a troubled quarter’s review, over leading with the wins or promising more', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const score = (s: DirectorStrategy) => {
      const runs = seeds.map((seed) => playDirectorRun(s, seed, CONTENT));
      return { score: summarize(s as never, runs).score, trust: runs.reduce((n, r) => n + (r.last.sim.people[(r.last.level as DirectorState).executiveId]?.trust ?? 0), 0) / runs.length };
    };
    const sound = score(directorSound);
    const time = (m: DirectorMomentSeen) => m.choices.find((c) => c.id.startsWith('time:'))?.id ?? 'straight';
    const fixed = Object.fromEntries(([['stand', () => 'straight'], ['time', time], ['wins', () => 'wins'], ['promise', () => 'promise']] as const).map(([name, answer]) => [name, score(blindReview(name, answer))]));
    console.log(`Director reviews, ${seeds.length} seeds: sound ${sound.score.toFixed(3)} (${sound.trust.toFixed(1)}), ${Object.entries(fixed).map(([name, x]) => `${name} ${x.score.toFixed(3)} (${x.trust.toFixed(1)})`).join(', ')}`);
    for (const name of ['wins', 'promise']) expect({ vs: name, margin: sound.score - fixed[name]!.score >= T.reviewMargin }).toEqual({ vs: name, margin: true });
  });

  // @spec BAL-DIR-009
  it('pays sound practice for reading who leads a bet: more of its bets land, and more runs end promoted, than under any rule that does not', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const measure = (strategy: DirectorStrategy) => {
      const runs = seeds.map((seed) => playDirectorRun(strategy, seed, CONTENT));
      const results = runs.flatMap((r) => (r.last.level as DirectorState).betResults);
      return { landed: results.filter((r) => r.landed).length / Math.max(1, results.length), promoted: runs.filter((r) => r.ending === 'promoted').length };
    };
    const sound = measure(directorSound);
    for (const [name, answer] of [['whoever asks', askerBets], ['easiest fit', easiestBets], ['calmest hands', sameHandsBets]] as const) {
      const naive = measure(blindBets(name, answer));
      expect({ vs: name, margin: sound.landed - naive.landed >= T.betMargin, promoted: sound.promoted > naive.promoted }).toEqual({ vs: name, margin: true, promoted: true });
    }
  });

  // @spec BAL-DIR-008
  it('pays sound practice for reading who asks for heads: it keeps more of its promises than any rule that does not', () => {
    // A run holds two or three promises the player chose, so a share of them needs more runs than a rating does.
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const asked = seeds.filter((seed) => {
      let cards = 0;
      playDirectorRun({ ...directorSound, choose: (seen, m) => { if (m.kind === 'headcount') cards++; return directorSound.choose(seen, m); } }, seed, CONTENT);
      return cards > 0;
    });
    expect(asked.length / seeds.length).toBeGreaterThanOrEqual(T.askCardRuns);
    const kept = (strategy: DirectorStrategy) => {
      const settled = seeds.flatMap((seed) => ((playDirectorRun(strategy, seed, CONTENT).last.level as DirectorState).promises ?? []).filter((p) => p.outcome !== 'open' && !p.routine));
      return settled.filter((p) => p.outcome === 'kept').length / Math.max(1, settled.length);
    };
    const sound = kept(directorSound);
    for (const [name, answer] of [['biggest ask', loudestAsk], ['most stressed', neediestAsk], ['calmest', safestAsk], ['last refused', turnAsk]] as const) {
      expect({ vs: name, margin: sound - kept(blindAt(name, answer)) >= T.askMargin }).toEqual({ vs: name, margin: true });
    }
  });
});
