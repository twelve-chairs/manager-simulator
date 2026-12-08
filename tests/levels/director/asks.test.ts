import { describe, expect, it } from 'vitest';
import { DIRECTOR_TUNING as T, afterAdvanceDirector, beginQuarter, chooseDirector, directorLevel, directorView, endQuarter, headcountGiven, leaderOf, type Ask, type DirectorMoment, type DirectorState, type HeadPromise } from '../../../src/levels/director';
import { askVoice, coverable, drawAsks, promisesSettled, settlePromises } from '../../../src/levels/director/asks';
import { PERSONALITIES } from '../../../src/personalities';
import { applyEffects, type Effect, type SimState } from '../../../src/sim';
import { director } from './fixtures';

const RULE = { kind: 'rule', ruleId: 'test' } as const;
const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const fx = (sim: SimState, effects: Record<string, unknown>[]) => {
  const r = applyEffects(sim, effects.map((e) => ({ ...e, cause: RULE })) as Effect[]);
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};
const at = (sim: SimState, weeks: number): SimState => ({ ...structuredClone(sim), week: sim.week + weeks });
const behind = (sim: SimState, g: string, n = 1) => {
  const s = structuredClone(sim);
  Object.values(s.projects).filter((p) => p.teamId === g && p.status === 'active').slice(0, n).forEach((p) => (p.deadlineWeek = s.week - 1));
  return s;
};
const everyBehind = (d: { level: DirectorState; sim: SimState }) => d.level.groupIds.reduce((sim, g) => behind(sim, g, 2), d.sim);
/** A begun quarter in which every group is behind and asks, so headcount is a card. */
function asking(seed = 2, over: Partial<DirectorState> = {}) {
  const d = director(seed);
  // an executive who trusts the player, so there are heads enough for an ask to run past its need
  const sim = fx(everyBehind(d), [{ type: 'value', target: { kind: 'person', id: d.level.executiveId }, field: 'trust', amount: 100 }, { type: 'value', target: { kind: 'player' }, field: 'reputation', amount: 100 }]);
  const level = beginQuarter({ ...d.level, ...over }, sim);
  const m = level.moments.find((x) => x.kind === 'headcount')!;
  return { level, sim, m, asks: m.asks! };
}
const bias = (level: DirectorState, sim: SimState, n: number) => Object.fromEntries(level.groupIds.map((g) => [leaderOf(sim, g)!, n]));
const trust = (sim: SimState, id: string) => sim.people[id]!.trust;
const ask = (over: Partial<Ask> = {}): Ask => ({ groupId: 'g', leadId: 'p', kind: 'deliver', need: 3, size: 3, voice: 0, ...over });

describe('asks for heads', () => {
  // @spec DIR-HEAD-009, DIR-HEAD-010
  it('come one from each senior manager, for what their group needs, shaded by how they ask', () => {
    const d = director(2);
    const [g1, g2, g3] = d.level.groupIds as [string, string, string];
    const draw = (sim: SimState, over: Partial<DirectorState> = {}) => drawAsks({ ...structuredClone(d.level), asking: bias(d.level, d.sim, 0), ...over }, sim, 50);
    // two projects late: two heads and one for each
    const late = draw(behind(d.sim, g1, 2)).find((a) => a.groupId === g1)!;
    expect(late).toMatchObject({ kind: 'deliver', need: 4, size: 4, leadId: leaderOf(d.sim, g1) });
    expect(late.project).toBeTruthy();
    expect(draw(fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g2 }, field: 'stress', amount: 100 }])).find((a) => a.groupId === g2)).toMatchObject({ kind: 'ease', need: 3 });
    const lost = (count: number, week = d.sim.week) => [{ week, groupId: g3, count, regretted: 0, cause: 'motivation' as const }];
    expect(draw(d.sim, { headsLost: lost(3) }).find((a) => a.groupId === g3)).toMatchObject({ kind: 'keep', need: 3 });
    expect(draw(at(d.sim, 40), { headsLost: lost(3) }).find((a) => a.groupId === g3)?.kind).not.toBe('keep');
    const idle = structuredClone(d.sim);
    for (const p of Object.values(idle.projects)) if (p.teamId === g1) p.status = 'cancelled';
    expect(draw(idle).find((a) => a.groupId === g1)).toMatchObject({ kind: 'more', need: 3, project: expect.any(String) });
    // heads that joined at the last planning are people they already have
    const had = (count: number, week = d.sim.week - 26): Partial<DirectorState> => ({ promises: [{ week, groupId: g1, leadId: leaderOf(d.sim, g1)!, count, needed: count, kind: 'more', outcome: 'kept' }] });
    const asksFor = (over: Partial<DirectorState>) => draw(idle, over).find((a) => a.groupId === g1)?.need;
    expect([asksFor(had(1)), asksFor(had(3)), asksFor(had(3, d.sim.week - 52))]).toEqual([2, undefined, 3]);
    // the same need asked for more and for less, within the limits
    const size = (n: number) => draw(behind(d.sim, g1, 2), { asking: bias(d.level, d.sim, n) }).find((a) => a.groupId === g1)!.size;
    expect([size(-1), size(1), size(2)]).toEqual([3, 5, T.ask.most]);
    // and over-asking offers bigger work
    const scope = (n: number) => draw(idle, { asking: bias(d.level, d.sim, n) }).find((a) => a.groupId === g1)!.scope!;
    expect(scope(2)).toBeGreaterThan(scope(0));
    // how someone asks is theirs for good
    const kept = beginQuarter(d.level, everyBehind(d));
    const again = beginQuarter({ ...kept, moments: [] }, at(everyBehind(d), 26));
    expect(again.asking).toEqual(kept.asking);
    for (const n of Object.values(kept.asking!)) expect(n >= T.ask.bias[0] && n <= T.ask.bias[1]).toBe(true);
  });

  // @spec DIR-HEAD-010
  it('are shown in their own words, beside what the player can see, and never with the need or how they ask', () => {
    const { level, sim, asks } = asking();
    const views = directorView(level, sim).moments.find((x) => x.kind === 'headcount')!.asks!;
    expect(views.map((v) => v.groupId)).toEqual(asks.map((a) => a.groupId));
    for (const v of views) {
      expect(v).toMatchObject({ lead: sim.people[v.leadId]!.name, group: sim.teams[v.groupId]!.name, seen: 'survey' });
      expect(v.voice).toContain(String(v.size));
      expect(v.behind).toBeGreaterThan(0);
      expect(Object.keys(v)).not.toContain('need');
    }
    expect(JSON.stringify(directorView(level, sim))).not.toMatch(/"asking"|"need"/);
    for (const kind of ['deliver', 'ease', 'keep', 'more'] as const) {
      const lines = PERSONALITIES.flatMap((p) => Array.from({ length: kind === 'ease' ? 2 : 3 }, (_, voice) => askVoice(ask({ kind, voice, size: 4, project: 'Atlas' }), p)));
      expect(new Set(lines).size, kind).toBe(kind === 'ease' ? 12 : 18);
      for (const l of lines) expect(l).not.toMatch(/[{}]/);
    }
    expect(askVoice(ask({ size: 1, project: 'Atlas' }), 'steady')).toContain('1 person');
    for (const kind of ['deliver', 'ease', 'keep', 'more'] as const) for (const p of PERSONALITIES) for (const voice of [0, 1, 2]) expect(askVoice(ask({ kind, voice, size: 1, project: 'Atlas' }), p)).not.toMatch(/1 (more )?people/);
    expect(askVoice(ask({ project: 'Atlas' }), undefined)).toBe(askVoice(ask({ project: 'Atlas' }), 'steady'));
  });

  // @spec DIR-HEAD-010
  it('take their lines in turn across everyone of a personality, so two of one kind never say the same thing in a row', () => {
    const base = asking();
    const same = structuredClone(base.sim);
    for (const a of base.asks) same.people[a.leadId]!.personality = 'blunt';
    const drawn = drawAsks({ ...structuredClone(base.level), linesSaid: {} }, same, 50).filter((a) => a.kind === 'deliver');
    expect(drawn.length).toBeGreaterThan(1);
    expect(drawn.map((a) => a.voice)).toEqual(drawn.map((_, i) => i));
    const refused = Object.fromEntries(base.asks.map((a) => [a.leadId, { week: -30, count: 2 }]));
    const opens = drawAsks({ ...structuredClone(base.level), linesSaid: {}, refused }, same, 50).map((a) => a.opens);
    expect(opens).toEqual(opens.map((_, i) => i));
  });

  // @spec DIR-HEAD-010
  it('carry what became of the last promise, or a refusal since', () => {
    const base = asking();
    const { leadId, groupId } = base.asks[0]!;
    const promise = (outcome: 'kept' | 'broken', week: number): HeadPromise => ({ week, groupId, leadId, count: 2, needed: 2, kind: 'deliver', project: 'Atlas', outcome });
    const seen = (over: Partial<DirectorState>) => directorView({ ...base.level, ...over }, base.sim).moments.find((x) => x.kind === 'headcount')!.asks![0]!;
    expect(seen({}).last).toBeUndefined();
    expect(seen({ promises: [promise('kept', -60), promise('broken', -30)] }).last).toEqual({ promised: 'Atlas back on schedule', held: false, kept: 1, made: 2 });
    const refused = seen({ promises: [promise('kept', -60)], refused: { [leadId]: { week: -30, count: 4 } } });
    expect([refused.refused, refused.last]).toEqual([4, undefined]);
    // and they open by saying so
    expect(refused.voice.endsWith(seen({}).voice)).toBe(true);
    expect(refused.voice.length).toBeGreaterThan(seen({}).voice.length);
    // one settled for this planning: they open with how it came out; one the executive heard of at an earlier planning they don't
    const opens = (p: HeadPromise) => seen({ promises: [p] }).voice;
    const plain = seen({}).voice;
    expect(opens(promise('kept', -30))).not.toBe(plain);
    expect(opens(promise('kept', -30)).endsWith(plain)).toBe(true);
    expect(opens(promise('broken', -30)).endsWith(plain)).toBe(true);
    expect(opens(promise('broken', -30))).not.toBe(opens(promise('kept', -30)));
    expect(opens({ ...promise('kept', -60), heard: true })).toBe(plain);
    expect(seen({ promises: [promise('kept', -10)], refused: { [leadId]: { week: -30, count: 4 } } }).refused).toBeUndefined();
  });

  // @spec DIR-HEAD-011
  it('can be backed whole in each set the heads cover that leaves out only what no longer fits', () => {
    const three = [ask({ groupId: 'a', size: 5 }), ask({ groupId: 'b', size: 3 }), ask({ groupId: 'c', size: 2 })];
    const sets = (heads: number) => coverable(three, heads).map((s) => s.map((a) => a.groupId).join('+'));
    expect(sets(5)).toEqual(['a', 'b+c']);
    expect(sets(7)).toEqual(['a+c', 'b+c']);
    expect(sets(1)).toEqual([]);
    const { level, sim, m, asks } = asking();
    const ids = directorView(level, sim).moments.find((x) => x.kind === 'headcount')!.choices.map((c) => c.id);
    expect(ids).toEqual([...coverable(asks, m.heads!).map((s) => `back:${s.map((a) => a.groupId).join('+')}`), 'hold']);
    for (const bad of [`back:${asks.map((a) => a.groupId).join('+')}`, 'back:nope', 'back:', 'place:{}', `case:${asks[0]!.groupId}`]) expect(chooseDirector(level, sim, m.id, bad).ok, bad).toBe(false);
  });

  // @spec DIR-HEAD-012
  it('need no card when the heads cover them all, or when nobody asks', () => {
    const d = director(2);
    const sim = behind(d.sim, d.level.groupIds[0]!);
    const level = beginQuarter({ ...d.level, asking: bias(d.level, d.sim, -1) }, sim);
    expect(level.moments.some((m) => m.kind === 'headcount')).toBe(false);
    const a = level.routineAsks![0]!;
    const r = ok(endQuarter(level, sim));
    expect(r.sim.teams[a.groupId]!.aggregate!.headcount).toBe(sim.teams[a.groupId]!.aggregate!.headcount + a.size);
    expect(r.recap.routine.habits).toContain(`Every ask for heads was covered: ${sim.people[a.leadId]!.name} ${a.size}.`);
    const quiet = beginQuarter(d.level, d.sim);
    expect(quiet.moments.some((m) => m.kind === 'headcount')).toBe(false);
    expect(ok(endQuarter(quiet, d.sim)).recap.routine.habits.join(' ')).not.toContain('ask for heads');
  });

  // @spec DIR-HEAD-014, DIR-HEAD-015
  it('backed, bring the heads, settling in and a promise; refused, cost only the asker’s trust', () => {
    const { level, sim, m, asks } = asking(2, { asking: bias(director(2).level, director(2).sim, 1) });
    const set = coverable(asks, m.heads!)[0]!;
    const r = ok(chooseDirector(level, sim, m.id, `back:${set.map((a) => a.groupId).join('+')}`));
    for (const a of asks) {
      const was = sim.teams[a.groupId]!.aggregate!;
      const now = r.sim.teams[a.groupId]!.aggregate!;
      if (set.includes(a)) {
        expect(now.headcount).toBe(was.headcount + a.size);
        expect(now.ratings.unrated).toBe(was.ratings.unrated + a.size);
        expect(now.stress).toBe(Math.min(100, was.stress + a.size * T.head.onboardingStress));
        expect(trust(r.sim, a.leadId)).toBe(Math.min(100, trust(sim, a.leadId) + T.ask.backedTrust));
        // asked for one more than they needed: the late project stops to bring them up to speed
        expect(a.size - a.need).toBe(1);
        expect(r.sim.projects[a.projectId!]!.progress).toBe(Math.max(0, sim.projects[a.projectId!]!.progress - Math.min(Math.floor(sim.projects[a.projectId!]!.progress), T.ask.overSlow)));
      } else {
        expect(now).toEqual(was);
        expect(trust(r.sim, a.leadId)).toBe(trust(sim, a.leadId) - T.ask.refusedTrust);
        expect(r.sim.people[a.leadId]!.motivation).toBe(sim.people[a.leadId]!.motivation);
        expect(r.level.refused![a.leadId]).toEqual({ week: sim.week, count: a.size });
      }
    }
    expect(r.level.promises).toEqual(set.map((a) => expect.objectContaining({ leadId: a.leadId, count: a.size, needed: a.need, outcome: 'open' })));
    expect(r.reaction).toContain(`${sim.people[set[0]!.leadId]!.name} promises ${set[0]!.project} back on schedule by the next planning.`);
    expect(r.level.moments.find((x) => x.id === m.id)!.status).toBe('answered');
    expect(r.level.headsPlaced![set[0]!.groupId]).toBe(sim.week);
  });

  // @spec DIR-HEAD-014
  it('for new work start it; for strain, take some off a quarter later; beyond the need, cost a group its heart', () => {
    const d = director(2);
    const [g1] = d.level.groupIds as [string];
    const leadId = leaderOf(d.sim, g1)!;
    const back = (a: Partial<Ask>) => ok(endQuarter({ ...beginQuarter(d.level, d.sim), moments: [], routineAsks: [ask({ groupId: g1, leadId, ...a })] }, d.sim));
    const more = back({ kind: 'more', project: 'Atlas', scope: 500 });
    expect(Object.values(more.sim.projects).find((p) => p.name === 'Atlas')).toMatchObject({ teamId: g1, scope: 500, status: 'active', deadlineWeek: d.sim.week + T.ask.workWeeks });
    const moved = (r: { log: { target: { kind: string; id?: string }; field: string; before: unknown; after: unknown; cause: { kind: string; actionId?: string; ruleId?: string } }[] }, field: string) => r.log.filter((e) => e.target.id === g1 && e.field === field && (e.cause.actionId ?? e.cause.ruleId) === 'director.headcount' && !(field === 'stress' && Number(e.after) > Number(e.before))).map((e) => Number(e.after) - Number(e.before));
    expect(moved(back({ kind: 'keep', need: 2, size: 4 }), 'motivation')).toEqual([-2 * T.ask.overMotivation]);
    expect(moved(back({ kind: 'keep', need: 4, size: 4 }), 'motivation')).toEqual([]);
    const eased = { ...d.level, promises: [{ week: d.sim.week, groupId: g1, leadId, count: 4, needed: 3, kind: 'ease' as const, outcome: 'open' as const }] };
    const strained = at(fx(d.sim, [{ type: 'value', target: { kind: 'team', id: g1 }, field: 'stress', amount: 60 }]), T.weeksPerQuarter);
    expect(moved(ok(endQuarter(eased, strained)), 'stress')).toEqual([-3 * T.ask.easeStress]);
    expect(moved(ok(endQuarter(eased, at(strained, T.weeksPerQuarter))), 'stress')).toEqual([]);
  });

  // @spec DIR-HEAD-003
  it('held back or left waiting, cost the executive’s trust and everyone’s who asked', () => {
    const { level, sim, m, asks } = asking();
    const held = ok(chooseDirector(level, sim, m.id, 'hold')).sim;
    expect(trust(held, level.executiveId)).toBe(Math.max(0, trust(sim, level.executiveId) - m.heads! * T.head.heldTrust));
    for (const a of asks) expect(trust(held, a.leadId)).toBe(trust(sim, a.leadId) - T.ask.refusedTrust);
    const waited = ok(endQuarter(level, sim));
    expect(Object.keys(waited.level.refused!).sort()).toEqual(asks.map((a) => a.leadId).sort());
    expect(waited.log.some((e) => e.target.kind === 'person' && e.target.id === level.executiveId && Number(e.after) - Number(e.before) === -m.heads! * T.head.heldTrust)).toBe(true);
  });

  // @spec DIR-HEAD-016
  it('can be asked for the case once the last promise broke: more than the need comes down, an honest ask hears doubt', () => {
    const base = director(2);
    const lead = leaderOf(base.sim, base.level.groupIds[0]!)!;
    const promises: HeadPromise[] = [{ week: -30, groupId: base.level.groupIds[0]!, leadId: lead, count: 2, needed: 2, kind: 'keep', outcome: 'broken', heard: true }];
    const run = (n: number) => {
      const a = asking(2, { promises, asking: bias(base.level, base.sim, n) });
      const id = `case:${base.level.groupIds[0]}`;
      const offered = directorView(a.level, a.sim).moments.find((x) => x.kind === 'headcount')!.choices;
      expect(offered.filter((c) => c.id.startsWith('case:')).map((c) => c.id)).toEqual([id]);
      return { ...a, r: ok(chooseDirector(a.level, a.sim, a.m.id, id)) };
    };
    const over = run(1);
    const after = over.r.level.moments.find((x) => x.kind === 'headcount')!;
    expect(after.status).toBe('open');
    expect(after.asks![0]).toMatchObject({ size: over.asks[0]!.need, cased: true });
    expect(trust(over.r.sim, lead)).toBe(trust(over.sim, lead) - T.ask.caseTrust);
    expect(over.r.reaction).toContain(`comes back with ${over.asks[0]!.need}, not ${over.asks[0]!.size}`);
    // only once, and the planning is still to answer
    const choices = directorView(over.r.level, over.r.sim).moments.find((x) => x.kind === 'headcount')!.choices.map((c) => c.id);
    expect(choices.some((c) => c.startsWith('case:'))).toBe(false);
    expect(ok(chooseDirector(over.r.level, over.r.sim, over.m.id, choices[0]!)).level.moments.find((x) => x.kind === 'headcount')!.status).toBe('answered');
    const honest = run(0);
    expect(honest.r.level.moments.find((x) => x.kind === 'headcount')!.asks![0]).toMatchObject({ size: honest.asks[0]!.size, cased: true });
    expect(trust(honest.r.sim, lead)).toBe(trust(honest.sim, lead) - T.ask.doubtedTrust);
  });

  // @spec DIR-HEAD-016
  it('asked for the case, brings offered work down to what the group can carry', () => {
    const d = director(2);
    const [g1] = d.level.groupIds as [string];
    const leadId = leaderOf(d.sim, g1)!;
    const m: DirectorMoment = { id: 'h', kind: 'headcount', week: 0, day: 0, time: 'morning', title: 't', text: '', status: 'open', choices: [], heads: 4, asks: [ask({ groupId: g1, leadId, kind: 'more', need: 2, size: 4, project: 'Atlas', scope: 1000 })] };
    const level: DirectorState = { ...d.level, moments: [m], asking: { [leadId]: 2 }, promises: [{ week: -30, groupId: g1, leadId, count: 2, needed: 2, kind: 'keep', outcome: 'broken' }] };
    const r = ok(chooseDirector(level, d.sim, 'h', `case:${g1}`)).level.moments[0]!.asks![0]!;
    expect(r.size).toBe(2);
    expect(r.scope).toBe(Math.round((1000 * T.ask.workShare) / (T.ask.workShare + 2 * T.ask.workPerBias)));
  });

  // @spec DIR-HEAD-017
  it('count only while their senior manager still leads the group', () => {
    const { level, sim, m, asks } = asking();
    const left = fx(sim, [{ type: 'remove', personId: asks[0]!.leadId, reason: 'quit' }]);
    const view = directorView(level, left).moments.find((x) => x.kind === 'headcount')!;
    expect(view.asks!.map((a) => a.groupId)).toEqual(asks.slice(1).map((a) => a.groupId));
    expect(view.choices.some((c) => c.id.includes(asks[0]!.groupId))).toBe(false);
    expect(ok(chooseDirector(level, left, m.id, 'hold')).ok).toBe(true);
    const none = asks.reduce((s, a) => fx(s, [{ type: 'remove', personId: a.leadId, reason: 'quit' }]), sim);
    expect(directorLevel.moments(level, none).find((x) => x.id === m.id)!.open).toBe(false);
    expect(directorLevel.moments(level, sim).find((x) => x.id === m.id)!.open).toBe(true);
    ok(endQuarter(level, none));
  });
});

describe('promises made for heads', () => {
  // @spec DIR-HEAD-013, DIR-HEAD-018
  it('settle as the simulation reaches the planning, before its review, and the card lists those of people who ask for nothing', () => {
    const base = asking();
    const [asker, quiet] = base.asks.map((a) => a.leadId) as [string, string];
    const p = (leadId: string, over: Partial<HeadPromise> = {}): HeadPromise => ({ week: base.sim.week, groupId: base.asks.find((a) => a.leadId === leadId)!.groupId, leadId, count: 2, needed: 2, kind: 'keep', outcome: 'open', ...over });
    const settledAt = (weeks: number) => afterAdvanceDirector({ ...base.level, promises: [p(asker)] }, at(base.sim, weeks)).level.promises![0]!.outcome;
    expect([settledAt(T.weeksPerQuarter), settledAt(2 * T.weeksPerQuarter)]).toEqual(['open', 'kept']);
    const card = (leads: string[]) => {
      const level = { ...base.level, promises: leads.map((id) => p(id, { outcome: 'kept' as const })), moments: base.level.moments.map((m) => (m.kind === 'headcount' ? { ...m, asks: m.asks!.filter((a) => a.leadId !== quiet) } : m)) };
      return directorView(level, base.sim).moments.find((m) => m.kind === 'headcount')!.settled;
    };
    expect(card([asker])).toBeUndefined();
    expect(card([asker, quiet])).toEqual([`${base.sim.people[quiet]!.name} promised no more than one more person leaving for 2 heads. It held.`]);
  });

  // @spec DIR-HEAD-013, DIR-RECAP-012, DIR-RECAP-013
  it('are settled as the next planning comes, told then, and heard by the executive by the quarter’s end', () => {
    const d = director(2);
    const [g1, g2, g3] = d.level.groupIds as [string, string, string];
    const p = (groupId: string, over: Partial<HeadPromise>): HeadPromise => ({ week: d.sim.week, groupId, leadId: leaderOf(d.sim, groupId)!, count: 2, needed: 2, kind: 'deliver', outcome: 'open', ...over });
    const project = Object.values(d.sim.projects).find((x) => x.teamId === g1 && x.status === 'active')!;
    const due = (sim: SimState, promise: HeadPromise, over: Partial<DirectorState> = {}) => {
      const s = { ...structuredClone(d.level), ...over, promises: [{ ...promise }] };
      settlePromises(s, sim);
      return s.promises[0]!.outcome;
    };
    const later = at(d.sim, 2 * T.weeksPerQuarter);
    const mine = p(g1, { projectId: project.id, project: project.name });
    expect(due(at(d.sim, T.weeksPerQuarter), mine)).toBe('open');
    const done = structuredClone(later);
    done.projects[project.id]!.status = 'completed';
    expect(due(done, mine)).toBe('kept');
    const late = structuredClone(later);
    late.projects[project.id]!.deadlineWeek = late.week - 1;
    expect(due(late, mine)).toBe('broken');
    expect(due(done, { ...mine, kind: 'more' })).toBe('kept');
    // a project re-planned far past its date was cut, so the work promised did not hold, though it completed
    expect(due(done, mine, { replanned: [project.id] })).toBe('broken');
    const stress = (n: number) => fx(later, [{ type: 'value', target: { kind: 'team', id: g2 }, field: 'stress', amount: n }]);
    expect([due(stress(-100), p(g2, { kind: 'ease' })), due(stress(100), p(g2, { kind: 'ease' }))]).toEqual(['kept', 'broken']);
    const lost = (count: number) => ({ headsLost: [{ week: d.sim.week, groupId: g3, count, regretted: 0, cause: 'stress' as const }] });
    expect([due(later, p(g3, { kind: 'keep' }), lost(T.ask.keepMost)), due(later, p(g3, { kind: 'keep' }), lost(T.ask.keepMost + 1))]).toEqual(['kept', 'broken']);
    const gone = structuredClone(later);
    delete gone.teams[g3];
    expect(due(gone, p(g3, { kind: 'ease' }))).toBe('broken');
    // heard at that quarter's end: the executive trusts the player more, or less, with some standing
    const heard = (outcome: 'kept' | 'broken') => ok(endQuarter({ ...d.level, promises: [p(g1, { kind: 'keep', outcome })] }, later));
    const exec = (r: ReturnType<typeof heard>) => r.log.filter((e) => e.target.kind === 'person' && e.target.id === d.level.executiveId && e.field === 'trust').map((e) => Number(e.after) - Number(e.before));
    expect(exec(heard('kept'))).toContain(T.ask.keptTrust);
    expect(exec(heard('broken'))).toContain(-T.ask.brokenTrust);
    expect(heard('broken').log.some((e) => e.target.kind === 'player' && e.field === 'reputation' && Number(e.after) - Number(e.before) === -T.ask.brokenReputation)).toBe(true);
    const who = d.sim.people[leaderOf(d.sim, g1)!]!.name;
    expect(promisesSettled({ ...d.level, promises: [p(g1, { kind: 'keep', outcome: 'kept' }), p(g2, { outcome: 'open' })] }, later)).toEqual([{ leadId: leaderOf(d.sim, g1), text: `${who} promised no more than one more person leaving for 2 heads. It held.` }]);
    expect(promisesSettled({ ...d.level, promises: [p(g1, { kind: 'keep', count: 1, outcome: 'broken' })] }, later)[0]!.text).toMatch(/for 1 head\. It didn’t hold\.$/);
    expect(promisesSettled(heard('kept').level, later)).toEqual([]);
    expect(heard('kept').recap.changes.promises).toEqual([`Your executive heard that ${who}’s promise of no more than one more person leaving held, and trusts you more for it.`]);
    expect(heard('broken').recap.changes.promises).toEqual([`Your executive heard that ${who}’s promise of no more than one more person leaving didn’t hold. They trust you less for it, and it cost you some standing.`]);
    const r = heard('kept');
    expect(ok(endQuarter(beginQuarter(r.level, at(later, 13)), at(later, 13))).recap.changes.promises).toBeUndefined();
  });

  // @spec DIR-HEAD-001, DIR-HEAD-007
  it('come due twice a year, from two quarters’ heads at once', () => {
    const { level, sim, m } = asking();
    expect(m.heads).toBe(headcountGiven(level, sim) * T.headcountEveryQuarters);
    expect(beginQuarter({ ...level, moments: [] }, at(sim, T.weeksPerQuarter)).moments.map((x) => x.kind)).not.toContain('headcount');
  });
});
