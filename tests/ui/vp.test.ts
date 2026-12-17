// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { directorLevel } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel } from '../../src/levels/senior-manager';
import { VP_TUNING as T, vpLevel, vpView, type VpState } from '../../src/levels/vp';
import { PROMISES } from '../../src/levels/promises';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import { BAND_WORDS } from '../../src/ui/bands';
import { VP_HELP_TOPICS, vpRenderer } from '../../src/ui/vp';
import { stayChoices } from '../../src/ui/org';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, $$, CONTENT, click, makeApp, select, text } from './fixtures';

const all = (outcome: 'promote' | 'continue' | 'stayed' = 'promote'): Dependencies => ({ levels: [lineManagerLevel, seniorManagerLevel, directorLevel, vpLevel], review: stubReview(outcome).review });
/** A run promoted at its first review at each of the three lower levels: in the VP's handover. */
function promotedThrice(seed = 1): Run {
  let r = step(endWeeks(newRun(seed, CONTENT, all()), 13, all()), { kind: 'acknowledge' }, all());
  r = step(r, { kind: 'handover', choice: 'hire' }, all());
  r = step(endWeeks(r, 6, all()), { kind: 'acknowledge' }, all());
  r = step(r, { kind: 'handover', choice: 'hire' }, all());
  return step(endWeeks(r, 2, all()), { kind: 'acknowledge' }, all());
}
/** The thrice-promoted run handed over to an outside hire, its later reviews answered with `outcome`. */
const vp = (seed = 1, outcome: 'promote' | 'continue' | 'stayed' = 'continue'): Run => step(promotedThrice(seed), { kind: 'handover', choice: 'hire' }, all(outcome));
const scene = (root: ParentNode) => $(root, '[data-scene]').dataset.scene;
const lvl = (run: Run) => run.level as VpState;
const playTo = (root: ParentNode, title: RegExp) => {
  click(root, '[data-action=start-week]');
  for (let i = 0; i < 20 && scene(root) === 'moment' && !title.test(text(root, '[data-scene] [data-part=heading]')); i++) click(root, '[data-action=wait]');
};

describe('the VP’s handover', () => {
  // @spec UI-VP-012
  it('says the player is promoted to VP and asks who leads their organization, offering each senior manager and an outside hire', () => {
    const run = promotedThrice(2);
    expect(run.phase).toBe('handover');
    const { root } = makeApp({ run, deps: all() });
    expect(text(root, '[data-part=heading]')).toMatch(/promoted to VP/);
    expect(text(root, '[data-part=question]')).toMatch(/who leads your organization now\?/i);
    expect($$(root, '[data-handover]').map((b) => b.dataset.handover)).toEqual(run.handoverChoices!.map((c) => c.id));
    expect(text(root, '[data-handover=hire]')).toMatch(/capable director you don.t know yet/i);
    // @spec UI-HAND-003
    // a senior manager's want shows when the director learned it, and only then
    const dir = run.level as { learnedWants: Record<string, boolean> };
    const [first, second] = run.handoverChoices!.filter((c) => c.id !== 'hire');
    const learned = structuredClone(run);
    (learned.level as typeof dir).learnedWants = { [first!.id]: true };
    if (second) delete (learned.level as typeof dir).learnedWants[second.id];
    const seen = makeApp({ run: learned, deps: all() }).root;
    expect(text(seen, `[data-handover=${first!.id}] [data-field=want]`)).toBe(learned.sim.people[first!.id]!.want);
    if (second) expect(seen.querySelector(`[data-handover=${second.id}] [data-field=want]`)).toBeNull();
    expect(text(root, '[data-part=trade]')).toMatch(/^Your groups become one division under whoever you choose\. Your other senior managers stay in it, and from now on you see them, and their people, in the division’s numbers\. Two more divisions join you, each led by a director you haven’t met\. Your division keeps the name of the group its lead ran, or of your own group under an outside hire\..*trust they.ve built.*unsettles the division/i);
  });
});

describe('the VP’s week screen', () => {
  // @spec UI-VP-001
  it('opens the first quarter on a scene with the two habits and How to play, closed by Start quarter 1', () => {
    const { root } = makeApp({ run: vp(3), deps: all() });
    expect(scene(root)).toBe('before-monday');
    expect($$(root, '[data-scene] [data-habit]')).toHaveLength(2);
    expect(text(root, '[data-action=start-week]')).toBe('Start quarter 1');
  });

  // @spec UI-QUIT-002
  it('shows the restless line on a restless person’s card, and on no other', () => {
    const r = structuredClone(vp(3));
    const first = $$(makeApp({ run: r, deps: all() }).root, '[data-panel=directors] [data-director]')[0]!.dataset.director!;
    r.sim.people[first]!.restlessSince = r.sim.week;
    const cards = $$(makeApp({ run: r, deps: all() }).root, '[data-panel=directors] [data-director]');
    expect(cards.map((c) => c.querySelector('[data-field=restless]')?.textContent ?? null)).toEqual(cards.map((c) => (c.dataset.director === first ? 'Restless: may leave within weeks unless they get what they want.' : null)));
  });

  // @spec UI-VP-002
  it('shows a card per director with their division, its mood labelled by the survey', () => {
    const { root } = makeApp({ run: vp(3), deps: all() });
    const cards = $$(root, '[data-panel=directors] [data-director]');
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(text(card, '[data-field=skill]')).toMatch(new RegExp(BAND_WORDS.skill.join('|')));
      expect(card.querySelector('[data-division]')).toBeNull();
    }
    const divisions = $$(root, '[data-panel=divisions] [data-division]');
    expect(divisions).toHaveLength(3);
    for (const d of divisions) {
      expect(text(d, '[data-field=source]')).toBe('at the survey in quarter 1');
      expect(text(d, '[data-field=headcount]')).toMatch(/\d+ people/);
      expect(text(d, '[data-field=lead]')).toMatch(/^Led by /);
    }
  });

  // @spec UI-VP-003, UI-VP-004, UI-VP-005
  it('shows the leadership team, the year’s plan, and the two VP habits', () => {
    const { root, app } = makeApp({ run: vp(3), deps: all() });
    const team = $$(root, '[data-panel=leadership] [data-outsider]');
    expect(team).toHaveLength(3);
    expect(text(team[0]!, '[data-field=role]')).toBe('your CEO');
    expect(text(team[1]!, '[data-field=role]')).toBe('a peer VP');
    expect(text(root, '[data-panel=plan] [data-field=heads]')).toMatch(/not planned yet/);
    expect(text(root, '[data-panel=plan] [data-field=priority]')).toMatch(/no company priority/i);
    expect($$(root, '[data-panel=habits] [data-habit]').map((s) => s.dataset.habit)).toEqual(['firstTeam', 'directors']);
    select(root, '[data-panel=habits] [data-habit=firstTeam]', 'leadership');
    const s = app.state();
    expect(s.screen === 'run' && lvl(s.run).habits.firstTeam).toBe('leadership');
  });

  // @spec UI-VP-004
  it('shows the year’s heads arrived and the company priority once set', () => {
    const { root } = makeApp({ run: vp(3), deps: all() });
    playTo(root, /Annual planning/);
    click(root, '[data-choice=plan]');
    if (scene(root) === 'reaction') click(root, '[data-action=continue]');
    for (let i = 0; i < 10 && !/company priority/i.test(text(root, '[data-scene] [data-part=heading]')); i++) click(root, '[data-action=wait]');
    click(root, '[data-choice^="one:"]');
    const heads = text(root, '[data-panel=plan] [data-field=heads]');
    const given = Number(/^0 of (\d+)/.exec(heads)?.[1]);
    expect(heads).toBe(`0 of ${given} new heads have arrived; the other ${given} arrive by the year’s end.`);
    // @spec UI-WEEK-016
    expect(text(root, '[data-panel=plan] [data-field=priority]')).toMatch(/done, due quarter \d+ · /);
    expect(text(root, '[data-panel=plan] [data-field=stake]')).toMatch(/stake/);
  });

  // @spec UI-VP-014, UI-VP-015, UI-VP-016
  it('shows the directors’ asks, who wants the priority, and what each would give up in a cut', () => {
    const run = structuredClone(vp(4));
    for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.deadlineWeek = run.sim.week - 1;
    const begun = vpLevel.beginWeek({ ...lvl(run), moments: [] }, run.sim);
    const show = (level: VpState, id: string) => makeApp({ run: { ...run, level, week: [{ source: 'level' as const, id, day: 0, time: 'morning' as const, title: 'x', status: 'open' as const }] }, deps: all() });
    const enter = (root: HTMLElement) => { if (scene(root) !== 'moment') click(root, '[data-action=start-week]'); return root; };
    const planning = begun.moments.find((m) => m.kind === 'planning')!;
    const asked = show(begun, planning.id);
    enter(asked.root);
    expect($$(asked.root, '[data-detail=asks] [data-ask]')).toHaveLength(3);
    // @spec UI-DIR-025: what the plan needs and what is asked for, side by side; what there is to place once given
    const sums = () => $$(asked.root, '[data-detail=plan-sums] > div').map((d) => text(d, 'dt'));
    expect(sums()).toEqual(['The plan needs', 'Asked for in all']);
    expect(text(asked.root, '[data-detail=plan-sums] > div:first-child dd')).toBe(String(planning.planned));
    click(asked.root, '[data-choice=plan]');
    if (scene(asked.root) === 'reaction') click(asked.root, '[data-action=continue]');
    expect(sums()).toEqual(['The plan needs', 'Asked for in all', 'Yours to place']);
    expect(text(asked.root, '[data-scene]')).toMatch(/The leadership team gave you \d+ new heads for the year/);
    // the second step names itself, so it reads as the same decision going on
    expect(text(asked.root, '[data-scene] [data-part=heading]')).toBe('Annual planning: placing the heads');
    expect(asked.root.querySelector('[data-choice=strain]')).not.toBeNull();
    const priority = begun.moments.find((m) => m.kind === 'priority')!;
    const led = enter(show(begun, priority.id).root);
    expect($$(led, '[data-detail=priority] [data-field=fit] li')).toHaveLength(3);
    const claim = led.querySelector('[data-field=claim]');
    if (claim) expect(claim.textContent).toContain('They haven’t led a company priority for you.');
    const cut = { ...begun, moments: [{ ...priority, id: 'c', kind: 'cuts' as const, heads: 9, choices: [{ id: 'across', label: 'Across' }] }] };
    const cuts = enter(show(cut, 'c').root);
    expect($$(cuts, '[data-detail=cuts] [data-voice]')).toHaveLength(3);
    expect(text(cuts, '[data-detail=cuts] .facts')).toMatch(/\d+ people, .+ and .+ at the survey\.$/);
  });

  // @spec UI-DIR-029, UI-VP-024
  it('carries each ask’s facts at annual planning, and each possible lead’s for the company priority, in data-facts attributes', () => {
    const run = structuredClone(vp(4));
    for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.deadlineWeek = run.sim.week - 1;
    const begun = vpLevel.beginWeek({ ...lvl(run), moments: [] }, run.sim);
    const show = (level: VpState, id: string) => makeApp({ run: { ...run, level, week: [{ source: 'level' as const, id, day: 0, time: 'morning' as const, title: 'x', status: 'open' as const }] }, deps: all() });
    const enter = (root: HTMLElement) => { if (scene(root) !== 'moment') click(root, '[data-action=start-week]'); return root; };
    const view = vpView(begun, run.sim);
    const facts = (el: HTMLElement) => JSON.parse(el.dataset.facts ?? 'null') as Record<string, unknown>;
    const planning = view.moments.find((m) => m.kind === 'planning')!;
    const asked = enter(show(begun, planning.id).root);
    const rows = $$(asked, '[data-detail=asks] [data-ask]');
    expect(rows.map((r) => r.dataset.ask)).toEqual(planning.asks!.map((a) => a.groupId));
    rows.forEach((r, i) => {
      const a = planning.asks![i]!;
      expect(facts(r)).toEqual({ kind: a.kind, size: a.size, stress: a.stress, motivation: a.motivation, projects: a.projects, behind: a.behind, lost: a.lost, joined: a.joined, ...(a.last && { last: { held: a.last.held, kept: a.last.kept, made: a.last.made } }), ...(a.refused !== undefined && { refused: a.refused }) });
    });
    const priority = view.moments.find((m) => m.kind === 'priority')!;
    const led = enter(show(begun, priority.id).root);
    const leads = $$(led, '[data-detail=priority] [data-field=fit] li');
    const fitted = (priority.leads ?? []).filter((l) => priority.fit![l.groupId]);
    expect(leads).toHaveLength(fitted.length);
    leads.forEach((li, i) => {
      const l = fitted[i]!;
      const wants = priority.champion?.id === l.id;
      expect(facts(li)).toEqual({
        groupId: l.groupId,
        id: l.id,
        fit: priority.fit![l.groupId],
        wants,
        ...(wants && priority.champion?.claims && { claims: priority.champion.claims }),
        ledLast: priority.choices.find((c) => c.id === `one:${l.groupId}`)?.label.includes('second running') ?? false,
      });
    });
    expect(text(led, '[data-scene]')).not.toContain('"fit"');
  });

  // @spec UI-VP-017
  it('lists promises made for heads in the recap, settled and heard of', () => {
    const run = structuredClone(vp(4));
    const l = lvl(run);
    const g = l.divisionIds[0]!;
    const leader = run.sim.teams[g]!.leader as { id: string };
    const level = { ...l, promises: [{ week: run.sim.week - 52, groupId: g, leadId: leader.id, count: 6, needed: 6, kind: 'ease' as const, outcome: 'kept' as const }] };
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [], promises: ['Your CEO heard that Rosa’s promise held, and trusts you more for it.'] };
    const box = document.createElement('div');
    for (const c of [vpRenderer.recap({ ...run, level }, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect($$(box, '[data-part=recap-promises] li').map((x) => x.textContent)).toEqual([`${run.sim.people[leader.id]!.name} promised their people out of the strain for 6 heads. It held.`, changes.promises[0]]);
    expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
  });

  // @spec UI-VP-018
  it('shows what peers owe on their cards, beside an ask, and in the recap', () => {
    const run = structuredClone(vp(4));
    const l = lvl(run);
    const peer = l.peerIds[0]!;
    const g = l.divisionIds[0]!;
    l.deals = [{ peerId: peer, week: 0, what: 'help', divisionId: g, outcome: 'open' }, { peerId: peer, week: 0, what: 'heads', divisionId: g, outcome: 'kept' }];
    const { root } = makeApp({ run, deps: all() });
    expect($$(root, `[data-outsider="${peer}"] [data-field=account] li`).map((x) => x.textContent)).toEqual(['Owes you people for your company priority, if it runs late', 'Has made good on 1 of 1']);
    l.moments = [{ id: 'vmx', kind: 'peerAsk', personId: peer, divisionId: g, lend: { count: 3, tired: false }, week: 0, day: 0, time: 'morning', title: 'X asks for help', text: 't', status: 'open', choices: [{ id: 'refuse', label: 'Refuse' }] }];
    const ctx = { run, view: vpLevel.view(l, run.sim), drafts: new Map(), refresh: () => {}, send: () => {} };
    const shown = vpRenderer.moment(ctx as never, 'vmx')!;
    const box = document.createElement('div');
    for (const c of [shown.detail].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-detail=peer-ask]')).toContain(`${run.sim.teams[g]!.name}, under `);
    expect(text(box, '[data-detail=peer-ask]')).toContain('owes you people for your company priority');
    expect(shown.choices[0]!.note).toBeUndefined();
    const idle = structuredClone(run);
    for (const p of Object.values(idle.sim.projects)) if (p.teamId === g) p.status = 'completed';
    const none = document.createElement('div');
    for (const c of [vpRenderer.moment({ ...ctx, run: idle, view: vpLevel.view(l, idle.sim) } as never, 'vmx')!.detail].flat(3)) if (c instanceof Node) none.append(c);
    expect(text(none, '[data-detail=peer-ask]')).toContain('at the survey; no projects.');
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [], peers: ['Omar backed your heads at annual planning, as agreed.'] };
    const recap = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) recap.append(c);
    expect($$(recap, '[data-part=recap-peers] li').map((x) => x.textContent)).toEqual(changes.peers);
  });

  // @spec UI-QUIT-008
  it('ends the recap with the division to watch and the VP’s lever for what drives it', () => {
    const run = vp(4);
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [{ id: 'g1', name: 'Search', count: 2, cause: 'motivation' as const }] };
    const box = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-watch-text]')).toBe('Search is the one to watch: about 2 may go next quarter, mostly from low motivation. Naming its work at the all-hands lifts it, and a stronger director, or reviewing a struggling one closely, keeps it there.');
  });

  // @spec UI-VP-021
  it('says what keeps a division strained while its work runs far past its date, and what eases it', () => {
    const run = vp(4);
    const slipped = [
      { projectId: 'p1', name: 'Localization', unitId: 'g1', unit: 'Search', overdue: true, lateBy: 70, because: [] },
      { projectId: 'p2', name: 'Ledger', unitId: 'g2', unit: 'Storage', overdue: false, because: ['setbacks'] },
    ];
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [], slipped };
    const box = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    const lines = $$(box, '[data-part=recap-slipped] li').map((x) => x.textContent);
    expect(lines[0]).toMatch(/on pace to land 70 weeks past its date.* While it runs this late it keeps Search under strain; more heads at planning, keeping its people rather than lending them, and leaving it out of the company priority ease that\.$/);
    expect(lines[1]).not.toContain('While it runs this late');
  });

  // @spec UI-VP-022
  it('says once per role what wins back the trust of someone on the leadership team who trusts you less', () => {
    const run = vp(4);
    const l = lvl(run);
    const [p1, p2] = l.peerIds as [string, string];
    const leadership = [{ id: l.ceoId, name: 'Ceo', change: 'trusts you less' }, { id: p1, name: 'One', change: 'trusts you less' }, { id: p2, name: 'Two', change: 'trusts you less' }];
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership, lossesAhead: [] };
    const box = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect($$(box, '[data-part=recap-leadership] li').map((x) => x.textContent)).toEqual([
      'Ceo trusts you less. Delivering what you promised at planning, landing the company priority and settling disputes on company need win it back.',
      'One trusts you less. Putting the leadership team first, or lending them people, wins it back.',
      'Two trusts you less.',
    ]);
    const more = { ...changes, leadership: [{ id: p1, name: 'One', change: 'trusts you more' }] };
    const up = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes: more, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) up.append(c);
    expect(text(up, '[data-part=recap-leadership] li')).toBe('One trusts you more.');
  });

  // @spec UI-VP-025
  it('says on the card of someone above or beside the player who is less than trusting what wins them back', () => {
    const lever = (trust: number) => {
      const run = structuredClone(vp(4));
      const peer = lvl(run).peerIds[0]!;
      run.sim.people[peer]!.trust = trust;
      const { root } = makeApp({ run, deps: all() });
      return root.querySelector(`[data-panel=leadership] [data-outsider="${peer}"] [data-field=win-back]`)?.textContent;
    };
    expect(lever(45)).toBe('Putting the leadership team first, or lending them people, wins it back.');
    expect(lever(70)).toBeUndefined();
  });

  // @spec UI-VP-023
  it('says what moved the leadership team’s trust most, before what wins it back', () => {
    const run = vp(4);
    const l = lvl(run);
    const [p1] = l.peerIds as [string];
    const leadership = [
      { id: l.ceoId, name: 'Ceo', change: 'trusts you less', because: ['the company priority'] },
      { id: p1, name: 'One', change: 'trusts you more', because: ['annual planning', 'a leadership dispute'] },
    ];
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership, lossesAhead: [] };
    const box = document.createElement('div');
    for (const c of [vpRenderer.recap(run, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect($$(box, '[data-part=recap-leadership] li').map((x) => x.textContent)).toEqual([
      'Ceo trusts you less, mostly from the company priority. Delivering what you promised at planning, landing the company priority and settling disputes on company need win it back.',
      'One trusts you more, mostly from annual planning and a leadership dispute.',
    ]);
  });

  // @spec UI-WEEK-003, UI-WEEK-007
  it('ends a quarter, not a week', () => {
    const { root } = makeApp({ run: vp(4), deps: all() });
    click(root, '[data-action=start-week]');
    expect(text(root, '[data-action=end-week]')).toBe('End the quarter');
    for (let i = 0; i < 30 && scene(root) !== 'done'; i++) click(root, scene(root) === 'reaction' ? '[data-action=continue]' : '[data-action=wait]');
    expect(text(root, '[data-scene]')).toContain("That's the quarter");
    expect(text(root, '[data-scene]')).toContain('Nothing else needs you this quarter.');
    expect(text(root, '[data-action=finish-week]')).toBe('End the quarter');
  });

  // @spec UI-PROMISE-006
  it('lists beside the habits the promises that rest on them', () => {
    const run = structuredClone(vp(4));
    expect(makeApp({ run, deps: all() }).root.querySelector('[data-panel=habits] [data-part=resting]')).toBeNull();
    const id = lvl(run).divisionIds.map((g) => run.sim.teams[g]!.leader as { id: string })[0]!.id;
    const kind = PROMISES.find((p) => p.id === 'stay:recognition')!;
    run.sim.people[id]!.history.push({ week: run.sim.week, note: kind.made, cause: { kind: 'action', actionId: 'x' } } as never);
    const { root } = makeApp({ run, deps: all() });
    expect($$(root, '[data-panel=habits] [data-part=resting] li').map((x) => x.textContent)).toEqual([`${run.sim.people[id]!.name}: ${kind.promise}, while your function comes first, or your all-hands speaks to its work.`]);
  });

  // @spec UI-PROMISE-007, UI-PROMISE-008
  it('says when what keeps a promise does not hold right now, in the habits panel and the recap', () => {
    const at = (firstTeam: VpState['habits']['firstTeam']) => {
      const run = structuredClone(vp(4));
      lvl(run).habits.firstTeam = firstTeam;
      lvl(run).told = null;
      const id = lvl(run).divisionIds.map((g) => run.sim.teams[g]!.leader as { id: string })[0]!.id;
      const kind = PROMISES.find((p) => p.id === 'stay:recognition')!;
      run.sim.people[id]!.history.push({ week: run.sim.week - 13, note: kind.made, cause: { kind: 'action', actionId: 'x' } } as never);
      // a quarter ended, so the recap is there to read
      const ended = step(run, { kind: 'endWeek' }, all());
      lvl(ended).habits.firstTeam = firstTeam;
      lvl(ended).told = null;
      return { root: makeApp({ run: ended, deps: all() }).root, who: run.sim.people[id]!.name, promise: kind.promise };
    };
    const off = at('leadership');
    expect(text(off.root, '[data-panel=habits] [data-part=resting] li')).toBe(`${off.who}: ${off.promise}, while your function comes first, or your all-hands speaks to its work; right now it doesn't.`);
    expect(text(off.root, '[data-part=recap-promises] [data-promise=open]')).toMatch(/It holds while your function comes first, or your all-hands speaks to its work\. Right now it doesn't: to make it hold, set Your first team to “Your function” under Your habits, or name their division at the all-hands\.$/);
    const on = at('function');
    expect(text(on.root, '[data-panel=habits] [data-part=resting] li')).toBe(`${on.who}: ${on.promise}, while your function comes first, or your all-hands speaks to its work.`);
    expect(text(on.root, '[data-part=recap-promises] [data-promise=open]')).not.toContain('Right now');
    // and under a stay conversation's choice to keep them, before the promise is made
    const ctx = (holds: boolean) => ({ run: { sim: { people: { d1: { want: 'autonomy' } } } }, view: { promiseHolds: { d1: { autonomy: holds } } } });
    const keeps = () => 'your time is not all with your organization';
    const choices = [{ id: 'keep', label: 'Keep them' }];
    expect(stayChoices(ctx(false), 'd1', choices, keeps)[0]!.note).toBe("it holds while your time is not all with your organization, which it doesn't right now");
    expect(stayChoices(ctx(true), 'd1', choices, keeps)[0]!.note).toBe('it holds while your time is not all with your organization');
  });

  // @spec UI-VP-011
  it('holds the VP’s How to play topics and panel help', () => {
    const { root } = makeApp({ run: vp(3), deps: all() });
    expect($$(root, '[data-panel=help] [data-topic]').map((t) => t.dataset.topic)).toEqual(VP_HELP_TOPICS.map((t) => t.id));
    for (const panel of ['divisions', 'leadership', 'plan', 'habits']) expect(text(root, `[data-panel=${panel}] [data-part=help]`).length).toBeGreaterThan(10);
  });
});

describe('the VP’s moments', () => {
  // @spec UI-VP-006
  it('shows a director’s skill beside choices that depend on them', () => {
    const run = vp(5);
    const l = lvl(run);
    const lead = Object.keys(l.leniency)[0]!;
    const odds = { ...l, moments: [{ id: 'vmx', kind: 'odds' as const, week: 0, day: 0, time: 'morning' as const, title: 'Two directors at odds', text: 'They are.', status: 'open' as const, choices: [{ id: 'together', label: 'Together' }], personId: lead, otherId: Object.keys(l.leniency)[1]! }] };
    const r = { ...run, level: odds, week: [{ source: 'level' as const, id: 'vmx', day: 0, time: 'morning' as const, title: 'Two directors at odds', status: 'open' as const }] };
    const { root } = makeApp({ run: r, deps: all() });
    click(root, '[data-action=start-week]');
    expect(text(root, '[data-choice=together] [data-part=who]')).toMatch(/^leads: /);
  });

  // @spec UI-VP-007, UI-VP-008
  it('shows chips after a choice, and a recap with heads cut and the routine folded into The whole quarter', () => {
    const { root } = makeApp({ run: vp(6), deps: all() });
    playTo(root, /company priority/i);
    click(root, '[data-choice^="one:"]');
    expect(scene(root)).toBe('reaction');
    // A chip for each band that moved, a division's headcount, a trust, the priority's schedule and the player's standing.
    const priority = { projectId: 'pp1', name: 'Atlas', divisionId: 'dv1', progress: 0, scope: 10, deadlineWeek: 9, schedule: 'onSchedule' as const, stake: 9 };
    const before = { directors: [{ id: 'dr1', name: 'Kofi', motivation: 2, stress: 2, skill: 2 }], divisions: [{ id: 'dv1', name: 'Core', headcount: 40 }], leadership: [{ id: 'x1', name: 'Ana', trust: 2 }], plan: { priority }, player: { energy: 3, reputation: 3 } };
    const after = { directors: [{ id: 'dr1', name: 'Kofi', motivation: 3, stress: 2, skill: 2 }], divisions: [{ id: 'dv1', name: 'Core', headcount: 37 }], leadership: [{ id: 'x1', name: 'Ana', trust: 3 }], plan: { priority: { ...priority, schedule: 'behind' as const } }, player: { energy: 2, reputation: 3 } };
    expect(vpRenderer.chips(before, after).map((c) => c.key)).toEqual(['dr:dr1:motivation', 'division:dv1:headcount', 'outsider:x1:trust', 'priority:pp1:schedule', 'player:energy']);
    for (let i = 0; i < 30 && scene(root) !== 'recap'; i++) {
      const s = scene(root);
      if (s === 'reaction') click(root, '[data-action=continue]');
      else if (s === 'moment') click(root, '[data-action=wait]');
      else if (s === 'done') click(root, '[data-action=finish-week]');
    }
    expect(scene(root)).toBe('recap');
    expect(text(root, '[data-part=recap-whole-week] summary')).toBe('The whole quarter');
    const r = vp(6);
    const changes = { directors: [], survey: null, heads: [], cut: 7, leadership: [] };
    const shown = vpRenderer.recap(r, { changes, routine: { habits: [], goals: [] } });
    const box = document.createElement('div');
    for (const c of [shown.changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-cut] li')).toBe('7 heads cut.');
    // the priority's result is the quarter just played's, asked after the advance (VP-RECAP-009, VP-RECAP-017)
    const settled = structuredClone(r);
    const pid = Object.keys(settled.sim.projects)[0]!;
    (settled.level as VpState).priorityResults = [{ week: settled.sim.week - T.weeksPerQuarter, projectId: pid, landed: true }];
    const told = document.createElement('div');
    for (const c of [vpRenderer.recap(settled, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) told.append(c);
    expect($$(told, '[data-part=recap-priority] li').map((x) => x.textContent)).toEqual([`${settled.sim.projects[pid]!.name} landed: your standing and your CEO’s trust rise.`]);
    // a division that lost people, by name, with how many you'd have kept
    const d = (r.level as VpState).divisionIds[0]!;
    (r.level as VpState).headsLost = [{ week: r.sim.week - T.weeksPerQuarter, divisionId: d, count: 1, regretted: 1, cause: 'stress' }];
    const lost = document.createElement('div');
    for (const c of [vpRenderer.recap(r, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) lost.append(c);
    expect(text(lost, '[data-part=recap-left] li')).toBe(`${r.sim.teams[d]!.name} lost 1 engineer, one you'd have kept. Mostly it was the strain.`);
  });

  // @spec UI-RECALL-001
  it('shows what someone brought up, in the VP’s recap', () => {
    const box = document.createElement('div');
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [], recalled: { personId: 'x', text: 'Kofi brings it up.' } };
    for (const c of [vpRenderer.recap(vp(6), { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-recalled] li')).toBe('Kofi brings it up.');
    expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
  });

  // @spec UI-VP-008, UI-WEEK-054
  it('puts the directors, a new survey and heads that joined or left under Also this quarter, not among what changed', () => {
    const r = vp(6);
    const changes = { directors: [{ id: 'dr1', name: 'Kofi', changes: ['more motivated'], notes: [] }], survey: { quarter: 2, divisions: [{ id: 'dv1', name: 'Core', motivation: 60, stress: 30 }] }, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [] };
    const shown = vpRenderer.recap(r, { changes, routine: { habits: [], goals: [] } });
    const box = (x: unknown) => { const b = document.createElement('div'); for (const c of [x].flat(3)) if (c instanceof Node) b.append(c); return b; };
    const also = box(shown.also);
    expect(text(also, '[data-part=recap-directors] li')).toMatch(/^Kofi: more motivated/);
    expect(text(also, '[data-part=recap-survey] li')).toMatch(/^Core: /);
    const changed = box(shown.changes);
    expect(changed.querySelector('[data-part=recap-directors] li, [data-part=recap-survey] li')).toBeNull();
    expect(changed.querySelector('[data-part=recap-quiet]')).not.toBeNull();
  });

  // @spec UI-VP-008
  it('says what came of what was said at the all-hands', () => {
    const r = vp(6);
    const render = (hands: object) => {
      const box = document.createElement('div');
      for (const c of [vpRenderer.recap(r, { changes: { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [], hands }, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
      expect(box.querySelector('[data-part=recap-quiet]')).toBeNull();
      return text(box, '[data-part=recap-hands] li');
    };
    expect(render({ named: { divisionId: 'd', name: 'Core', motivation: 3 } })).toMatch(/^Core heard its work named in front of everyone, and is .+ now\.$/);
    expect(render({ cameBack: { how: 'misled', quarter: 2, news: 'Atlas failed' } })).toBe('You celebrated in quarter 2, then Atlas failed. The function feels misled, and every division is less motivated.');
    expect(render({ cameBack: { how: 'braced', quarter: 2, news: 'the cuts came' } })).toBe('You told the function what was hard in quarter 2, so it was braced when the cuts came.');
  });

  // @spec UI-VP-008, UI-QUIT-003
  it('names the divisions that may lose people under Who may leave, counting as a change', () => {
    const r = vp(6);
    const ahead = document.createElement('div');
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [{ id: 'dv1', name: 'Core', count: 9 }] };
    for (const c of [vpRenderer.recap(r, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) ahead.append(c);
    expect(text(ahead, '[data-part=recap-ahead] li')).toBe('Core: people are talking about leaving. At this rate, about 9 go next quarter.');
    expect(ahead.querySelector('[data-part=recap-quiet]')).toBeNull();
  });

  // @spec UI-QUIT-007
  it('names the director a division’s motivation sits with, and the habit that grows them', () => {
    const r = vp(6);
    const division = lvl(r).divisionIds[0]!;
    const director = r.sim.people[(r.sim.teams[division]!.leader as { id: string }).id]!.name;
    const by = `how ${director} runs it`;
    const box = document.createElement('div');
    const changes = { directors: [], survey: null, heads: [], cut: 0, priority: [], leadership: [], lossesAhead: [{ id: division, name: 'Core', count: 3, cause: 'motivation' as const, because: [by], leader: by }] };
    for (const c of [vpRenderer.recap(r, { changes, routine: { habits: [], goals: [] } }).changes].flat(3)) if (c instanceof Node) box.append(c);
    expect(text(box, '[data-part=recap-ahead] li')).toBe(`Core: people are talking about leaving. At this rate, about 3 go next quarter. Mostly it’s motivation, not workload. Nothing else lately pushed it down: it sits where ${director} holds it. Growing them, with the Set direction and step back habit once they are capable, or a stronger director, lifts it.`);
  });
});

describe('the VP’s review and end', () => {
  // @spec UI-VP-009, UI-VP-010
  it('names the VP’s measures at review, and ends a stayed run with the VP’s part of the career', () => {
    let run = vp(7, 'stayed');
    run = endWeeks(run, 2, all('stayed'));
    expect(run.phase).toBe('review');
    const { root } = makeApp({ run, deps: all('stayed') });
    const names = $$(root, '[data-measure] [data-field=name]').map((n) => n.textContent);
    for (const n of ['Projects shipped on time', "People you'd have kept who left", "Your CEO's confidence", "Your peers' confidence"]) expect(names).toContain(n);
    click(root, '[data-action=acknowledge]');
    expect(text(root, '[data-field=ending]')).toBe('You stayed a VP. Three years went by without the promotion.');
    expect(text(root, '[data-field=quarters]')).toBe('2');
    expect(text(root, '[data-field=directors-joined]')).toBe('nobody');
    expect(T.weeksPerQuarter).toBe(13);
  });
});
