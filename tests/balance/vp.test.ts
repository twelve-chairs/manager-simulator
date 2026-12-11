/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { fixedRules, ruleAsks } from './better';
import { realContent, summarize, table, type Summary } from './harness';
import { SHARP_VOICES, type VpState } from '../../src/levels/vp';
import { VP_BALANCE_TUNING, playVpRun, type VpSeen, type VpStrategy } from './vp';
import { VP_STRATEGIES, vpAsker, vpBlind, vpCalmest, vpContrarian, vpDelegator, vpHero, vpIdle, vpLoudest, vpNeediest, vpSafest, vpSound } from './vp-strategies';

const CONTENT = realContent();
const SEEDS = Array.from({ length: Number(process.env.BALANCE_SEEDS ?? 40) }, (_, i) => i + 1);
const T = VP_BALANCE_TUNING;

let summaries: Summary[] | undefined;
/** Every VP strategy over every seed, played once and shared by the checks. */
function measure(): Summary[] {
  summaries ??= VP_STRATEGIES.map((s) => summarize(s as never, SEEDS.map((seed) => playVpRun(s, seed, CONTENT))));
  return summaries;
}
const of = (name: string) => measure().find((s) => s.strategy === name)!;
const naive = () => measure().filter((s) => s.naive);

describe('playing VP runs', () => {
  // @spec BAL-VP-001
  it('starts the VP from outside hires at all three promotions and plays up to 12 quarters, acknowledging reviews', () => {
    const r = playVpRun(vpIdle, 1, CONTENT);
    expect(r.quarters).toBeGreaterThan(0);
    expect(r.quarters).toBeLessThanOrEqual(T.quarters);
    expect(r.ratings.length).toBeLessThanOrEqual(6);
    if (r.ending === null) expect(r.quarters).toBe(T.quarters);
  });

  // @spec BAL-VP-002
  it('shows a strategy only the view and the quarter’s moments, and fails with strategy, seed and quarter on a refused command', () => {
    const seen: VpSeen[] = [];
    const spy: VpStrategy = { name: 'spy', naive: true, habits: (s) => (seen.push(s), []), choose: () => 'wait' };
    playVpRun(spy, 2, CONTENT);
    expect(Object.keys(seen[0]!).sort()).toEqual(['quarter', 'reviews', 'view']);
    expect(seen[0]!.view.directors).toHaveLength(3);
    const bad: VpStrategy = { name: 'bad', naive: true, choose: () => 'nonsense' };
    expect(() => playVpRun(bad, 3, CONTENT)).toThrow(/bad, seed 3, quarter \d+/);
  });

  // @spec BAL-VP-003
  it('records ratings and endings and summarizes them as for the director', () => {
    const r = playVpRun(vpSound, 4, CONTENT);
    expect(['promoted', 'burnout', 'managedOut', null]).toContain(r.ending);
    const s = summarize(vpSound as never, [r]);
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(4);
  });

  // @spec BAL-VP-004
  it('plays the strategies by the design’s table', () => {
    const view = { divisions: [{ id: 'd2', stress: 2, projects: [{ schedule: 'behind' }] }, { id: 'd1', stress: 1, projects: [{ schedule: 'onSchedule' }] }], leadership: [{ id: 'x1', trust: 3 }, { id: 'x2', trust: 1 }], habits: { firstTeam: 'function', directors: 'stepBack' } };
    const seen = { quarter: 1, view, reviews: [] } as unknown as VpSeen;
    const moment = (kind: string, ids: string[], more = {}) => ({ id: 'm', source: 'level' as const, title: 't', text: 't', kind: kind as never, choices: ids.map((id) => ({ id, label: '' })), ...more });
    const priority = moment('priority', ['one:d2', 'one:d1', 'spread', 'push']);
    expect([vpSound, vpHero, vpContrarian].map((s) => s.choose(seen, priority))).toEqual(['one:d1', 'one:d2', 'push']);
    expect(vpSound.choose(seen, moment('dispute', ['company', 'function', 'trade'], { personId: 'x1', divisionId: 'd1' }))).toBe('trade');
    expect(vpSound.choose(seen, moment('dispute', ['company', 'function', 'trade'], { personId: 'x1', divisionId: 'd2' }))).toBe('company');
    expect(vpSound.choose(seen, moment('dispute', ['company', 'function'], { personId: 'x1', divisionId: 'd1' }))).toBe('company');
    expect(vpSound.choose(seen, moment('dispute', ['company', 'function', 'trade'], { personId: 'x2', divisionId: 'd1' }))).toBe('company');
    const voice = (divisionId: string, motivation: number) => ({ divisionId, division: 'd', lead: 'x', voice: '', headcount: 40, stress: 1, motivation, gives: [] });
    const cuts = moment('cuts', ['once:d1', 'once:d2', 'across', 'waves'], { voices: [voice('d1', 1), voice('d2', 3)] });
    expect([vpSound, vpHero, vpContrarian].map((s) => s.choose(seen, cuts))).toEqual(['once:d2', 'across', 'waves']);
    // the priority goes to one who wants it and means it, over one who could carry it more easily but didn't ask; not to one who oversells it
    const leads = [{ groupId: 'd1', id: 'p1', name: 'a', group: 'd1', leading: [] }, { groupId: 'd2', id: 'p2', name: 'b', group: 'd2', leading: [] }];
    const wanted = (claims: string) => ({ ...priority, leads, fit: { d1: 'within reach', d2: 'within reach' }, champion: { id: 'p2', name: 'b', peer: false, voice: '', claims, led: { landed: 0, of: 0, now: [] } } }) as never;
    expect([vpSound.choose(seen, wanted('within reach')), vpSound.choose(seen, wanted('easily'))]).toEqual(['one:d2', 'one:d1']);
    // the year's heads: the biggest ask, the calmest division, or what the work calls for
    const asks = [{ groupId: 'd1', kind: 'deliver', size: 6, stress: 3, motivation: 2, behind: 1, lost: 0, projects: 2 }, { groupId: 'd2', kind: 'more', size: 12, stress: 1, motivation: 4, behind: 0, lost: 0, projects: 0 }];
    const year = moment('planning', ['back:d1', 'back:d2', 'strain'], { heads: 12, asks }) as never;
    expect([vpSound, vpHero, vpDelegator, vpContrarian].map((x) => x.choose(seen, year))).toEqual(['back:d1', 'back:d2', 'back:d2', 'strain']);
    expect(vpNeediest(year)).toBe('back:d1');
    // a peer's ask: lent for something where there is room and the peer sounds good for it
    const lending = (more: object, text = '“I’ll remember it.”') => ({ ...moment('peerAsk', ['for:heads', 'for:help', 'give', 'refuse'], { personId: 'x1', divisionId: 'd1', lend: { count: 3, tired: false }, ...more }), text });
    expect(vpSound.choose(seen, lending({}) as never)).toBe('for:heads');
    expect(vpSound.choose(seen, lending({ lend: { count: 3, tired: true } }) as never)).toBe('refuse');
    expect(vpSound.choose(seen, lending({ divisionId: 'd2' }) as never)).toBe('refuse');
    expect(vpSound.choose(seen, lending({}, SHARP_VOICES[0]) as never)).toBe('refuse');
    expect(vpSound.choose(seen, lending({ choices: ['give', 'owed'].map((id) => ({ id, label: '' })) }) as never)).toBe('owed');
    expect(vpSound.habits!(seen)).toEqual([{ kind: 'plan', command: { kind: 'habit', habit: 'firstTeam', value: 'leadership' } }]);
    expect(vpIdle.choose(seen, cuts)).toBe('wait');
  });
});

describe('VP balance', { timeout: Math.max(180_000, SEEDS.length * VP_STRATEGIES.length * 2_000) }, () => {
  // @spec BAL-VP-004, BAL-VP-006
  // @spec BAL-CHOICE-008
  it('holds every rule sound practice asked often to deciding something', () => {
    measure();
    expect(fixedRules(ruleAsks())).toEqual([]);
  });

  it('reports the VP strategies, sound practice with close review outside every check', () => {
    expect(of('sound-review').naive).toBe(false);
    console.log(`\nVP: ${SEEDS.length} seeds per strategy, ${T.quarters} quarters\n${table(measure())}\n`);
  });

  // @spec BAL-VP-007, BAL-VP-008
  it('pays sound practice for reading the directors: more of its promises hold and more of its priorities land than under a rule that does not', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const measured = (strategy: VpStrategy) => {
      const levels = seeds.map((seed) => playVpRun(strategy, seed, CONTENT).last.level as VpState);
      const promises = levels.flatMap((l) => l.promises ?? []).filter((p) => p.outcome !== 'open' && !p.routine);
      const results = levels.flatMap((l) => l.priorityResults);
      const kinds = [...new Set(promises.map((p) => p.kind))].map((k) => `${k} ${promises.filter((p) => p.kind === k && p.outcome === 'kept').length}/${promises.filter((p) => p.kind === k).length}`).join(', ');
      return { promises: promises.length, kinds, kept: promises.filter((p) => p.outcome === 'kept').length / Math.max(1, promises.length), landed: results.filter((r) => r.landed).length / Math.max(1, results.length) };
    };
    const sound = measured(vpSound);
    const asked = Object.fromEntries(([['biggest', vpLoudest], ['neediest', vpNeediest], ['calmest', vpSafest]] as const).map(([name, answer]) => [name, measured(vpBlind(name, 'asks', (_seen, m) => answer(m)))]));
    const shown = (x: { kept: number; landed: number; promises: number; kinds: string }) => `kept ${(100 * x.kept).toFixed(0)}% of ${x.promises} (${x.kinds}), landed ${(100 * x.landed).toFixed(0)}%`;
    console.log(`VP levers, ${seeds.length} seeds: sound ${shown(sound)}`);
    for (const [name, x] of Object.entries(asked)) console.log(`VP levers: ${name} ${shown(x)}`);
    for (const name of ['biggest', 'calmest']) expect({ vs: name, margin: sound.kept - asked[name]!.kept >= T.askMargin }).toEqual({ vs: name, margin: true });
    for (const [name, answer] of [['whoever asks', vpAsker], ['calmest hands', vpCalmest], ['spread', () => 'spread']] as const) expect({ vs: name, margin: sound.landed - measured(vpBlind(name, 'lead', answer)).landed >= T.leadMargin }).toEqual({ vs: name, margin: true });
  });

  // @spec BAL-VP-009
  it('pays sound practice for answering leadership disputes, over letting them wait or always siding with the function', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const score = (s: VpStrategy) => summarize(s as never, seeds.map((seed) => playVpRun(s, seed, CONTENT))).score;
    const sound = score(vpSound);
    const fixed = Object.fromEntries((['trade', 'company', 'function', 'wait'] as const).map((id) => [id, score(vpBlind(id, 'dispute', (_seen, m) => (id === 'wait' || m.choices.some((c) => c.id === id) ? id : 'company')))]));
    console.log(`VP disputes, ${seeds.length} seeds: sound ${sound.toFixed(3)}, ${Object.entries(fixed).map(([id, n]) => `${id} ${n.toFixed(3)}`).join(', ')}`);
    for (const id of ['wait', 'function']) expect({ vs: id, margin: sound - fixed[id]! >= T.disputeMargin }).toEqual({ vs: id, margin: true });
  });

  // @spec BAL-VP-010
  it('pays sound practice for reading a peer’s ask, over always lending for nothing, always refusing and always asking for heads back', () => {
    const seeds = Array.from({ length: Math.max(SEEDS.length, T.askSeeds) }, (_, i) => i + 1);
    const measured = (s: VpStrategy) => {
      const runs = seeds.map((seed) => playVpRun(s, seed, CONTENT));
      const z = summarize(s as never, runs);
      const deals = runs.flatMap((r) => (r.last.level as VpState).deals ?? []);
      const due = deals.filter((d) => d.outcome !== 'open');
      return { score: z.score, promoted: z.promoted, deals: deals.length, due: due.length, kept: due.filter((d) => d.outcome === 'kept').length };
    };
    const has = (m: { choices: { id: string }[] }, ...ids: string[]) => ids.find((id) => m.choices.some((c) => c.id === id))!;
    const rows = {
      sound: measured(vpSound),
      give: measured(vpBlind('give', 'peerAsk', () => 'give')),
      refuse: measured(vpBlind('refuse', 'peerAsk', (_s, m) => has(m, 'owed', 'refuse'))),
      heads: measured(vpBlind('heads', 'peerAsk', (_s, m) => has(m, 'for:heads', 'for:help', 'for:cut', 'give'))),
    };
    for (const [name, x] of Object.entries(rows)) console.log(`VP peers ${name}, ${seeds.length} seeds: score ${x.score.toFixed(3)} promoted ${(100 * x.promoted).toFixed(1)}%, ${x.deals} deals, ${x.kept} of ${x.due} due repaid`);
    for (const name of ['give', 'refuse', 'heads'] as const) expect({ vs: name, margin: rows.sound.score - rows[name].score >= T.peerMargin }).toEqual({ vs: name, margin: true });
    expect(rows.sound.kept / rows.sound.due - rows.heads.kept / rows.heads.due).toBeGreaterThanOrEqual(T.peerKeptMargin);
  });

  // @spec BAL-VP-005
  it('rewards sound practice, lets it earn promotion, keeps naive play from promotion and sound practice from burnout and being managed out', () => {
    for (const n of naive()) expect({ vs: n.strategy, margin: of('sound').score - n.score >= T.scoreMargin }).toEqual({ vs: n.strategy, margin: true });
    expect(of('sound').promoted).toBeGreaterThanOrEqual(T.minSoundPromotionShare);
    for (const n of naive()) expect({ strategy: n.strategy, promoted: n.promoted <= T.maxNaivePromotionShare }).toEqual({ strategy: n.strategy, promoted: true });
    expect(of('sound').burnout).toBeLessThanOrEqual(T.maxSoundBurnoutShare);
    expect(of('sound').managedOut).toBeLessThanOrEqual(T.maxSoundManagedOutShare);
  });
});
