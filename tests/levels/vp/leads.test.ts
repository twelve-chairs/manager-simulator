import { describe, expect, it } from 'vitest';
import { takeOver as directorTakeOver } from '../../../src/levels/director';
import { VP_TUNING as T, afterAdvanceVp, priorityBehind, priorityLastQuarter, beginQuarter, chooseVp, endQuarter, makeCut, takeOver, vpPromisesSettled, vpView, type VpMoment, type VpState } from '../../../src/levels/vp';
import { arrivals, backYear, cutVoices, drawLead, givenUp, priorityFit, priorityPace } from '../../../src/levels/vp/leads';
import type { Ask, HeadPromise } from '../../../src/levels/director';
import { leaderOf } from '../../../src/levels/org';
import { PERSONALITIES } from '../../../src/personalities';
import type { SimState } from '../../../src/sim';
import { promotedSenior } from '../director/fixtures';
import { vp } from './fixtures';

const ok = <X>(r: ({ ok: true } & X) | { ok: false; error: string }) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const at = (sim: SimState, weeks: number): SimState => ({ ...structuredClone(sim), week: sim.week + weeks });
const leads = (d: { level: VpState; sim: SimState }) => d.level.divisionIds.map((g) => leaderOf(d.sim, g)!);
const ask = (d: { level: VpState; sim: SimState }, i: number, over: Partial<Ask> = {}): Ask => ({ groupId: d.level.divisionIds[i]!, leadId: leads(d)[i]!, kind: 'keep', need: 6, size: 6, voice: 0, ...over });
const moment = (over: Partial<VpMoment> & Pick<VpMoment, 'kind'>): VpMoment => ({ id: 'm', week: 0, day: 0, time: 'morning', title: 'x', text: '', status: 'open', choices: [], ...over });
const planning = (d: ReturnType<typeof vp>, asks: Ask[]): VpState => ({ ...d.level, year: null, moments: [moment({ kind: 'planning', planned: 8, asks, choices: ['plan', 'more', 'give'].map((id) => ({ id, label: id })) })] });
const note = (sim: SimState, id: string, text: string) => sim.people[id]!.history.some((h) => h.note === text);

describe('the year’s heads', () => {
  // @spec VP-ASK-001, VP-ASK-002
  it('are asked for by each director in their own words, scaled to a division, beside what the player can see', () => {
    const { level, sim } = vp(4);
    for (const p of Object.values(sim.projects)) if (level.divisionIds.includes(p.teamId) && p.status === 'active') p.deadlineWeek = sim.week - 1;
    const begun = beginQuarter(level, sim);
    const m = begun.moments.find((x) => x.kind === 'planning')!;
    expect(m.asks).toHaveLength(3);
    expect(m.text).toContain(`Your directors ask for ${m.asks!.reduce((n, a) => n + a.size, 0)} between them.`);
    for (const a of m.asks!) expect([a.kind, a.need % T.ask.scale, a.need >= 3 * T.ask.scale]).toEqual(['deliver', 0, true]);
    const shown = vpView(begun, sim).moments.find((x) => x.kind === 'planning')!;
    expect(shown.asks!.map((a) => a.leadId)).toEqual(m.asks!.map((a) => a.leadId));
    expect(shown.choices.map((c) => c.id)).toEqual(['plan', 'more', 'give']);
    for (const a of shown.asks!) expect(a.voice).toMatch(/^".+"$/);
    expect(JSON.stringify(vpView(begun, sim))).not.toMatch(/"asking"|"need"/);
    // with their work on schedule and room for more, they ask in the first year too
    const fresh = vp(4);
    expect(beginQuarter(fresh.level, fresh.sim).moments.find((x) => x.kind === 'planning')!.asks!.map((a) => a.kind)).toContain('more');
    // the priority is never named like work a director offers to take on
    const priority = begun.moments.find((x) => x.kind === 'priority')!.priority!;
    expect(m.asks!.map((a) => a.project)).not.toContain(priority.name);
  });

  // @spec VP-ASK-003, VP-ASK-004
  it('once argued for, go to the directors backed whole; the rest hear no, and lose only trust', () => {
    const d = vp(4);
    const asks = [ask(d, 0, { size: 6 }), ask(d, 1, { size: 7 }), ask(d, 2, { size: 20 })];
    const argued = ok(chooseVp(planning(d, asks), d.sim, 'm', 'plan'));
    expect(argued.level.moments[0]).toMatchObject({ status: 'open', heads: argued.level.year!.given });
    expect(argued.reaction).toContain('your directors asked for more');
    const offered = vpView(argued.level, argued.sim).moments[0]!.choices;
    expect(offered.at(-1)!.id).toBe('strain');
    expect(offered.some((c) => c.id.startsWith('back:'))).toBe(true);
    expect(chooseVp(argued.level, argued.sim, 'm', 'plan').ok).toBe(false);
    const [first, second, third] = leads(d) as [string, string, string];
    const backed = ok(chooseVp(argued.level, argued.sim, 'm', `back:${d.level.divisionIds[0]}`));
    expect(backed.level.moments[0]!.status).toBe('answered');
    expect(backed.level.promises).toMatchObject([{ leadId: first, count: 6, outcome: 'open' }]);
    expect(backed.sim.people[first]!.trust - argued.sim.people[first]!.trust).toBe(T.ask.backedTrust);
    for (const id of [second, third]) {
      expect(backed.sim.people[id]!.trust - argued.sim.people[id]!.trust).toBe(-T.ask.refusedTrust);
      expect(backed.sim.people[id]!.motivation).toBe(argued.sim.people[id]!.motivation);
    }
    expect(note(backed.sim, second, 'Asked for 7 heads and was told no')).toBe(true);
    expect(backed.reaction).toMatch(/can plan on it\..+ hear no\.$/);
    // promised to nobody, everyone hears no
    const none = ok(chooseVp(argued.level, argued.sim, 'm', 'strain'));
    expect(Object.keys(none.level.refused!)).toHaveLength(3);
    // left half done, the same; left altogether, the plan is asked for and the rest follows
    for (const level of [argued.level, planning(d, asks)]) expect(Object.keys(ok(endQuarter(level, d.sim)).level.refused!)).toHaveLength(3);
    // enough for everyone, or nobody asking, leaves nothing to choose
    const enough = ok(chooseVp(planning(d, [ask(d, 0, { size: 2 })]), d.sim, 'm', 'plan'));
    expect(enough.level.moments[0]!.status).toBe('answered');
    expect(enough.level.promises).toMatchObject([{ routine: true, count: 2 }]);
    expect(ok(chooseVp(planning(d, []), d.sim, 'm', 'plan')).level.moments[0]!.status).toBe('answered');
  });

  // @spec VP-ASK-004, VP-DRIFT-005
  it('arrive over the year at the divisions backed, then wherever the strain is highest, and cost what was not needed', () => {
    const d = vp(4);
    const [a, b, c] = d.level.divisionIds as [string, string, string];
    const sim = structuredClone(d.sim);
    sim.teams[c]!.aggregate!.stress = 99;
    const s: VpState = { ...structuredClone(d.level), year: { quarter: 1, given: 12, arrived: 0, due: [3, 3, 3, 3], askedMore: false, to: { [a]: 4, [b]: 1 } } };
    expect(arrivals(s, sim, 3)).toEqual({ [a]: 3 });
    expect(arrivals(s, sim, 3)).toEqual({ [a]: 1, [b]: 1, [c]: 1 });
    expect(arrivals(s, sim, 2)).toEqual({ [c]: 2 });
    const project = Object.values(sim.projects).find((p) => p.teamId === a && p.status === 'active')!;
    project.progress = 500;
    const slow = backYear(structuredClone(d.level), sim, [], [ask(d, 0, { kind: 'deliver', projectId: project.id, need: 4, size: 6 })]);
    expect(slow.find((e) => e.type === 'value' && e.field === 'progress')).toMatchObject({ amount: -2 * T.ask.overSlow });
    expect(backYear(structuredClone(d.level), sim, [], [ask(d, 0, { need: 4, size: 6 })]).find((e) => e.type === 'value' && e.target.kind === 'team')).toMatchObject({ amount: -2 * T.ask.overMotivation });
    expect(backYear(structuredClone(d.level), sim, [], [ask(d, 0, { kind: 'more', project: 'Atlas', scope: 900 })])[0]).toMatchObject({ type: 'startProject' });
  });

  // @spec VP-ASK-005, VP-ASK-006
  it('come with promises, settled a year on, told then, and heard by the CEO by the quarter’s end', () => {
    const d = vp(4);
    const [lead] = leads(d) as [string];
    const promise: HeadPromise = { week: d.sim.week, groupId: d.level.divisionIds[0]!, leadId: lead, count: 6, needed: 6, kind: 'keep', most: 6, outcome: 'open' };
    const settled = (weeks: number, lost = 0) => {
      const level = { ...d.level, promises: [promise], headsLost: [{ week: d.sim.week + 1, divisionId: promise.groupId, count: lost, regretted: 0, cause: 'stress' as const }] };
      const later = at(d.sim, weeks);
      return { level: afterAdvanceVp(level, later).level, later };
    };
    expect(settled(39).level.promises![0]!.outcome).toBe('open');
    expect(settled(52, 7).level.promises![0]!.outcome).toBe('broken');
    const { level, later } = settled(52, 6);
    expect(level.promises![0]!.outcome).toBe('kept');
    expect(vpPromisesSettled(level, later).map((p) => p.text)).toEqual([`${d.sim.people[lead]!.name} promised no more than 6 more people leaving for 6 heads. It held.`]);
    // on the planning card too, for someone who asks for nothing now
    const card = { ...level, moments: [moment({ kind: 'planning', planned: 8, asks: [ask(d, 1)] })] };
    expect(vpView(card, later).moments[0]!.settled).toHaveLength(1);
    const ended = ok(endQuarter(level, later));
    expect(ended.recap.changes.promises).toEqual([`Your CEO heard that ${d.sim.people[lead]!.name}’s promise of no more than 6 more people leaving held, and trusts you more for it.`]);
    const broken = settled(52, 7);
    expect(ok(endQuarter(broken.level, broken.later)).log.some((e) => e.target.kind === 'player' && e.field === 'reputation' && Number(e.after) < Number(e.before))).toBe(true);
    expect(vpPromisesSettled(ended.level, later)).toEqual([]);
  });

  // @spec VP-HAND-010
  it('are asked for by the chosen director as they asked as a senior manager', () => {
    const s = promotedSenior(3);
    const dir = ok(directorTakeOver(s.level, s.sim, 'hire'));
    const lead = leaderOf(dir.sim, dir.level.groupIds[1]!)!;
    expect(ok(takeOver({ ...dir.level, asking: { [lead]: 2 } }, dir.sim, lead)).level.asking).toEqual({ [lead]: 2 });
  });
});

describe('who leads the company priority', () => {
  const card = (n = 0) => {
    const d = vp(5);
    const asking = Object.fromEntries(leads(d).map((id) => [id, n]));
    const priority = { name: 'Atlas', weeks: 24, scope: 1200, stake: 10, championId: leads(d)[0]!, voice: 0, why: 0 };
    const level: VpState = { ...d.level, asking, moments: [moment({ kind: 'priority', priority, choices: [...d.level.divisionIds.map((g) => ({ id: `one:${g}`, label: g })), { id: 'spread', label: 's' }, { id: 'push', label: 'p' }] })] };
    return { level, sim: d.sim, leads: leads(d), level0: d.level };
  };

  // @spec VP-PRIO-005, VP-PRIO-006
  it('is shown with who wants it, what they claim, and how each director could carry it', () => {
    const c = card();
    const m = vpView(c.level, c.sim).moments[0]!;
    expect(m.champion).toMatchObject({ id: c.leads[0], claims: m.fit![c.level.divisionIds[0]!], led: { of: 0 } });
    expect(m.leads!.map((l) => l.id)).toEqual(c.leads);
    expect(m.choices[0]!.label).toBe(`Give it to ${c.sim.people[c.leads[0]!]!.name}, ${c.sim.teams[c.level.divisionIds[0]!]!.name}`);
    expect(vpView({ ...c.level, lastPriorityLead: c.leads[0]! }, c.sim).moments[0]!.choices[0]!.label).toContain('their second running');
    const gone = structuredClone(c.sim);
    gone.teams[c.level.divisionIds[0]!]!.leader = null;
    expect(vpView(c.level, gone).moments[0]).not.toHaveProperty('champion');
    expect(vpView(c.level, gone).moments[0]!.choices[0]!.label).toBe(c.level.divisionIds[0]);
    // what else a division carries takes nothing from it, as the simulation has it
    const busy = structuredClone(c.sim);
    for (const p of Object.values(busy.projects)) p.scope *= 10;
    expect(priorityFit(c.level, busy, { weeks: 24, scope: 1200 })).toEqual(priorityFit(c.level, c.sim, { weeks: 24, scope: 1200 }));
  });

  // @spec VP-PRIO-006
  it('is wanted by one whose division could carry it and who did not lead the last, or by one who overstates', () => {
    const c = card();
    const draw = (f: 'a stretch' | 'too much', n: number, last?: string) => drawLead({ ...structuredClone(c.level), asking: Object.fromEntries(c.leads.map((id) => [id, n])), ...(last && { lastPriorityLead: last }) }, c.sim, Object.fromEntries(c.level.divisionIds.map((g) => [g, f]))).championId;
    expect(c.leads).toContain(draw('a stretch', 0));
    expect(draw('too much', 0)).toBeUndefined();
    expect(c.leads).toContain(draw('too much', 1));
    expect(draw('a stretch', 0, c.leads[0])).not.toBe(c.leads[0]);
  });

  // @spec VP-PRIO-007
  it('pleases whoever wanted it and got it, and costs only the trust of one who saw it go elsewhere or to nobody', () => {
    const c = card();
    const [me, other] = c.leads as [string, string];
    const choose = (id: string) => ok(chooseVp(c.level, c.sim, 'm', id));
    const trust = (r: { sim: SimState }) => r.sim.people[me]!.trust - c.sim.people[me]!.trust;
    const given = choose(`one:${c.level.divisionIds[0]}`);
    expect([trust(given), note(given.sim, me, 'Was given Atlas to lead')]).toEqual([T.lead.givenTrust, true]);
    expect(given.reaction).toContain('takes Atlas, glad of it');
    expect(given.level.priority).toMatchObject({ led: true, championId: me });
    const passed = choose(`one:${c.level.divisionIds[1]}`);
    expect([trust(passed), note(passed.sim, me, `Wanted to lead Atlas, and saw it go to ${c.sim.people[other]!.name}`)]).toEqual([-T.lead.passedTrust, true]);
    expect(passed.sim.people[me]!.motivation).toBe(c.sim.people[me]!.motivation);
    expect(passed.reaction).toContain('who wanted it, hears who got it');
    for (const id of ['spread', 'push']) expect(trust(choose(id)), id).toBe(-T.lead.nobodyTrust);
    expect(choose('spread').level.priority).not.toHaveProperty('led');
    // a second running strains their division more
    const stress = (level: VpState) => ok(chooseVp(level, c.sim, 'm', `one:${c.level.divisionIds[0]}`)).sim.teams[c.level.divisionIds[0]!]!.aggregate!.stress;
    expect(stress({ ...c.level, lastPriorityLead: me }) - stress(c.level)).toBe(T.lead.againStress);
  });

  // @spec VP-PRIO-008
  it('goes as they lead it: at pace by one who wanted it and meant it, slower by one who oversold it or did not ask', () => {
    const pace = (n: number, i: number) => {
      const c = card(n);
      return priorityPace(ok(chooseVp(c.level, c.sim, 'm', `one:${c.level.divisionIds[i]}`)).level, c.sim);
    };
    expect([pace(0, 0), pace(1, 0), pace(0, 1)]).toEqual([T.lead.wantedSpeed, -T.lead.keenSlow, -T.lead.unaskedSlow]);
    const c = card();
    expect(priorityPace(ok(chooseVp(c.level, c.sim, 'm', 'spread')).level, c.sim)).toBe(0);
  });

  // @spec VP-PRIO-009, VP-RECAP-009
  it('lands, ships too late or fails on them by name', () => {
    const c = card();
    const [me] = c.leads as [string];
    const r = ok(chooseVp(c.level, c.sim, 'm', `one:${c.level.divisionIds[0]}`));
    const id = r.level.priority!.projectId;
    const end = (status: 'completed' | 'active', week: number) => {
      const sim = { ...structuredClone(r.sim), week };
      sim.projects[id]!.status = status;
      const after = afterAdvanceVp({ ...r.level, moments: [], completions: status === 'completed' ? { [id]: week } : {} }, sim);
      return { ...after, told: priorityLastQuarter(after.level, after.sim).join(' ') };
    };
    const due = r.sim.projects[id]!.deadlineWeek;
    const who = c.sim.people[me]!.name;
    const landed = end('completed', due - 1);
    expect(landed.told).toBe(`Atlas landed under ${who}: your standing and your CEO’s trust rise`);
    expect(note(landed.sim, me, 'Landed Atlas')).toBe(true);
    expect(end('completed', due + 1).told).toBe(`Atlas shipped too late to land under ${who}: your standing and your CEO’s trust fall`);
    const failed = end('active', due + 1);
    expect(failed.told).toBe(`Atlas failed under ${who}: your standing and your CEO’s trust fall`);
    expect(failed.level.priorityResults.at(-1)).toMatchObject({ landed: false, leadId: me });
    const shown = vpView({ ...c.level, priorityResults: failed.level.priorityResults }, failed.sim).moments[0]!.champion!;
    expect(shown.led).toMatchObject({ landed: 0, of: 1, last: { name: 'Atlas', landed: false } });
    expect(vpView(r.level, r.sim).plan.priority!.lead).toBe(who);
  });

  // @spec VP-RECAP-017
  it('says the priority is behind as the quarter left it, unless it is done or came out this quarter, and not at the quarter’s end', () => {
    const c = card();
    const [me] = c.leads as [string];
    const r = ok(chooseVp(c.level, c.sim, 'm', `one:${c.level.divisionIds[0]}`));
    const id = r.level.priority!.projectId;
    const late = structuredClone(r.sim);
    late.week = late.projects[id]!.deadlineWeek - 1;
    late.projects[id]!.progress = 0;
    expect(priorityBehind(r.level, late)).toEqual([`Atlas, which ${c.sim.people[me]!.name} leads, is behind`]);
    const done = structuredClone(late);
    done.projects[id]!.status = 'completed';
    expect(priorityBehind(r.level, done)).toEqual([]);
    const settled = { ...r.level, priorityResults: [{ week: late.week - T.weeksPerQuarter, projectId: id, landed: false }] };
    expect(priorityBehind(settled, late)).toEqual([]);
    const ended = ok(endQuarter({ ...r.level, moments: [] }, late));
    expect(JSON.stringify(ended.recap)).not.toMatch(/is behind|is overdue/);
  });
});

describe('cuts', () => {
  // @spec VP-CUT-002, VP-CUT-006, VP-CUT-007
  it('can fall whole on one division, whose director says what it would give up and trusts the player less for it', () => {
    const { level, sim } = vp(7);
    const m = moment({ kind: 'cuts', heads: 9, choices: ['across', 'waves'].map((id) => ({ id, label: id })) });
    const shown = vpView({ ...level, moments: [m] }, sim).moments[0]!;
    expect(shown.choices.map((c) => c.id)).toEqual([...level.divisionIds.map((g) => `once:${g}`), 'across', 'waves']);
    expect(shown.voices).toHaveLength(3);
    const g = level.divisionIds[1]!;
    const gives = givenUp(level, sim, g, 9);
    expect(shown.choices[1]!.label).toBe(`Cut once, and say why: all 9 from ${sim.teams[g]!.name}, which gives up ${gives.map((p) => p.name).join(' and ')}. ${sim.people[leaderOf(sim, g)!]!.name} trusts you less for it`);
    const r = ok(chooseVp({ ...level, moments: [m] }, sim, 'm', `once:${g}`));
    expect(r.sim.teams[g]!.aggregate!.headcount).toBe(sim.teams[g]!.aggregate!.headcount - 9);
    for (const p of gives) expect(r.sim.projects[p.id]!.status).toBe('cancelled');
    const lead = leaderOf(sim, g)!;
    expect(r.sim.people[lead]!.trust - sim.people[lead]!.trust).toBe(-T.cuts.givenTrust);
    expect(note(r.sim, lead, "Gave up 9 people in the cut, so the others didn't have to")).toBe(true);
    expect(r.reaction).toContain('themselves');
    // the company priority is never given up
    const pr = { ...level, priority: { projectId: gives[0]!.id, divisionId: g, stake: 5, week: 0, spreadSlow: 0 } };
    expect(givenUp(pr, sim, g, 9).map((p) => p.id)).not.toContain(gives[0]!.id);
    // a division with nobody to ask is not offered
    const gone = structuredClone(sim);
    gone.teams[g]!.leader = null;
    expect(vpView({ ...level, moments: [m] }, gone).moments[0]!.choices.map((c) => c.id)).not.toContain(`once:${g}`);
    expect(makeCut(structuredClone(level), gone, 5, `once:${g}`, []).teams[g]!.aggregate!.headcount).toBe(sim.teams[g]!.aggregate!.headcount - 5);
    for (const p of PERSONALITIES) {
      const s = structuredClone(sim);
      for (const id of level.divisionIds) s.people[leaderOf(s, id)!]!.personality = p;
      for (const v of cutVoices(level, s, m)) expect(v.voice).toMatch(/^"[A-Z][^{}]+"$/);
      for (const x of Object.values(s.projects)) x.status = 'completed';
      for (const v of cutVoices(level, s, m)) expect([v.gives, /^"[A-Z][^{}]+"$/.test(v.voice)]).toEqual([[], true]);
    }
  });
});
