// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { band, lineManagerLevel } from '../../src/levels/line-manager';
import { CURVE_CHOICES, SENIOR_TUNING, beginMonth, endMonth, seniorManagerLevel, seniorView, type SeniorState } from '../../src/levels/senior-manager';
import { newRun, type Dependencies, type Run } from '../../src/loop';
import { BAND_WORDS } from '../../src/ui/bands';
import { SENIOR_HELP_TOPICS, seniorManagerRenderer } from '../../src/ui/senior-manager';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { OVER_CURVE_NEXT, curveGap, holdBack, proposesLine } from '../../src/ui/senior-manager';
import { dueWords, leaderCard, stayChoices } from '../../src/ui/org';
import { PROMISES } from '../../src/levels/promises';
import { $, $$, CONTENT, click, makeApp, select, text } from './fixtures';
import { sentences } from '../../src/ui/app';

const both = (outcome: 'promote' | 'continue' | 'stayed' = 'promote'): Dependencies => ({ levels: [lineManagerLevel, seniorManagerLevel], review: stubReview(outcome).review });
/** A line manager run promoted at its first review: in the handover phase. */
const promoted = (seed = 1): Run => step(endWeeks(newRun(seed, CONTENT, both()), 13, both()), { kind: 'acknowledge' }, both());
/** The promoted run handed over to an outside hire, its later reviews answered with `outcome`. */
const senior = (seed = 1, outcome: 'promote' | 'continue' | 'stayed' = 'continue'): Run => step(promoted(seed), { kind: 'handover', choice: 'hire' }, both(outcome));
const level = (run: Run) => run.level as SeniorState;
const scene = (root: ParentNode) => $(root, '[data-scene]').dataset.scene;

describe('the handover screen', () => {
  // @spec UI-SHELL-002, UI-HAND-001
  it('says the player is promoted and asks who leads their team, offering each engineer and an outside hire', () => {
    const run = promoted(2);
    const { root } = makeApp({ run, deps: both() });
    expect($(root, '[data-screen]').dataset.screen).toBe('handover');
    expect(text(root, '[data-part=heading]')).toMatch(/promoted to senior manager/i);
    expect(text(root, '[data-part=question]')).toMatch(/who leads .+ now\?/i);
    const offered = $$(root, '[data-handover]').map((b) => b.dataset.handover);
    expect(offered).toEqual(run.handoverChoices!.map((c) => c.id));
    for (const choice of run.handoverChoices!.slice(0, -1)) {
      const button = $(root, `[data-handover="${choice.id}"]`);
      expect(text(button, '[data-field=skill]')).toBe(BAND_WORDS.skill[Math.min(4, Math.floor(choice.skill! / 20))]);
      expect(text(button, '[data-field=trust]')).toBe(BAND_WORDS.trust[Math.min(4, Math.floor(choice.trust! / 20))]);
      expect(button.querySelector('[data-field=want]')?.textContent ?? 'unknown').toMatch(/^(unknown|growth|recognition|stability|autonomy)$/);
    }
    expect(text(root, '[data-handover=hire]')).toMatch(/capable manager you don.t know yet/i);
    expect(text(root, '[data-part=trade]')).toMatch(/an engineer short.*outside hire keeps every engineer.*unsettles the team/i);
    // the skill a lead from the team starts at, in the words the managers panel then shows
    expect(text(root, '[data-part=trade]')).toMatch(new RegExp(`managing at ${BAND_WORDS.skill[0]}, or at ${BAND_WORDS.skill[1]} if they trust you and want to grow`));
  });

  // @spec UI-HAND-002
  it('hands the run over with the player’s choice', () => {
    const { root, app } = makeApp({ run: promoted(3), deps: both() });
    click(root, '[data-handover=hire]');
    const state = app.state();
    expect(state.screen === 'run' && state.run.levelId).toBe('senior-manager');
    expect($(root, '[data-screen]').dataset.screen).toBe('week');
  });
});

describe('the handover in pictures', () => {
  // @spec UI-HAND-004, UI-HAND-005
  it('shows a climbing arrow beside the promotion, each person’s face by their trust, and a blank figure for the hire', () => {
    const run = promoted(2);
    const { root } = makeApp({ run, deps: both() });
    const arrow = $(root, '[data-screen=handover] [data-part=handover-icon]');
    expect(arrow.getAttribute('aria-hidden')).toBe('true');
    expect(arrow.querySelector('svg[data-icon=promotion]')).not.toBeNull();
    for (const choice of run.handoverChoices!) {
      const button = $(root, `[data-handover="${choice.id}"]`);
      if (choice.id === 'hire') {
        expect(button.querySelector('svg[data-face]')).toBeNull();
        expect($(button, '[data-part=stranger]').getAttribute('aria-hidden')).toBe('true');
        continue;
      }
      const f = $(button, 'svg[data-face]');
      expect(f.getAttribute('data-face')).toBe(choice.id);
      expect(f.getAttribute('data-mood')).toBe(String(band(choice.trust ?? 0)));
      expect(f.getAttribute('data-brows')).toBe('relaxed');
      expect(f.compareDocumentPosition($(button, 'strong')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe('what the handover changes, in pictures', () => {
  // @spec UI-HAND-006
  it('shows the people led now becoming one of three units, the seat to fill marked', () => {
    const run = promoted(2);
    const { root } = makeApp({ run, deps: both() });
    const pic = $(root, '[data-screen=handover] [data-part=handover-picture]');
    expect(pic.getAttribute('aria-hidden')).toBe('true');
    expect(pic.compareDocumentPosition($(root, '[data-part=trade]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const people = run.handoverChoices!.filter((c) => c.id !== 'hire').map((c) => c.id);
    expect($$(pic, '[data-part=before] .ho-row svg[data-face]').map((f) => f.getAttribute('data-face'))).toEqual(people);
    expect($$(pic, '.ho-you svg[data-face]').map((f) => f.getAttribute('data-face'))).toEqual(['start-you', 'start-you']);
    const units = $$(pic, '[data-part=after] .ho-unit');
    expect(units.map((u) => u.dataset.unit)).toEqual(['yours', 'joining', 'joining']);
    expect(text(units[0]!, '[data-part=open-seat]')).toBe('?');
    // captioned, so the marks read on their own
    expect(text(pic, '[data-part=before] > .ho-caption')).toBe('Now');
    expect(text(pic, '[data-part=after] > .ho-caption')).toBe('After');
    expect(units.map((u) => text(u, '.ho-caption'))).toEqual(['Who leads them?', 'New to you', 'New to you']);
    expect($$(units[0]!, 'svg[data-face]').map((f) => f.getAttribute('data-face'))).toEqual(people);
  });

  // @spec UI-HAND-008
  it('lays the choices out as a grid of cards', () => {
    const { root } = makeApp({ run: promoted(2), deps: both() });
    const grid = $(root, '[data-screen=handover] .choices');
    expect($$(grid, ':scope > [data-handover]').length).toBeGreaterThan(1);
    expect($(root, '[data-screen=handover]').classList.contains('handover')).toBe(true);
  });

  // @spec UI-HAND-009
  it('asks its question large and lays out what each choice costs a line a sentence, beside the picture', () => {
    const { root } = makeApp({ run: promoted(2), deps: both() });
    expect($(root, '[data-part=question]').classList.contains('handover-question')).toBe(true);
    const brief = $(root, '[data-screen=handover] .handover-brief');
    expect($(brief, '[data-part=handover-picture]')).toBeTruthy();
    const lines = $$(brief, '[data-part=trade] > li').map((li) => li.textContent);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line).toMatch(/^[A-Z].*[.!?]$/);
    // the words read on as one passage, sentences apart
    expect(text(root, '[data-part=trade]')).toBe(lines.join(' '));
    expect(sentences('One thing. Two things. Then three.')).toEqual(['One thing.', 'Two things.', 'Then three.']);
  });

  // @spec UI-HAND-007
  it('shows each person’s skill as pips filled to its band', () => {
    const run = promoted(2);
    const { root } = makeApp({ run, deps: both() });
    for (const c of run.handoverChoices!.filter((x) => x.id !== 'hire')) {
      const pips = $(root, `[data-handover="${c.id}"] [data-part=skill-pips]`);
      expect(pips.getAttribute('aria-hidden')).toBe('true');
      expect($$(pips, 'span').map((s) => s.dataset.on)).toEqual([0, 1, 2, 3, 4].map((i) => String(i <= band(c.skill ?? 0))));
    }
    expect(root.querySelector('[data-handover=hire] [data-part=skill-pips]')).toBeNull();
  });
});

describe('the senior manager’s week screen', () => {
  // @spec UI-SENIOR-001
  it('opens the first month on a scene with the habits and a pointer to How to play, until the player starts it', () => {
    const { root } = makeApp({ run: senior(4), deps: both() });
    expect(scene(root)).toBe('before-monday');
    expect(text(root, '[data-scene] .where')).toBe('Before the month');
    expect($$(root, '[data-scene] [data-habit]').length).toBeGreaterThan(3);
    expect(text(root, '[data-scene] [data-part=help-pointer]')).toBe('How to play is behind the question mark at the top, whenever you want it.');
    expect(text(root, '[data-action=start-week]')).toBe('Start month 1');
    click(root, '[data-action=start-week]');
    expect(['moment', 'done']).toContain(scene(root));
  });

  // @spec UI-QUIT-002
  it('shows the restless line on a restless person’s card, and on no other', () => {
    const r = structuredClone(senior(5));
    const first = $$(makeApp({ run: r, deps: both() }).root, '[data-panel=managers] [data-manager]')[0]!.dataset.manager!;
    r.sim.people[first]!.restlessSince = r.sim.week;
    const cards = $$(makeApp({ run: r, deps: both() }).root, '[data-panel=managers] [data-manager]');
    expect(cards.map((c) => c.querySelector('[data-field=restless]')?.textContent ?? null)).toEqual(cards.map((c) => (c.dataset.manager === first ? 'Restless: may leave within weeks unless they get what they want.' : null)));
  });

  // @spec UI-SENIOR-002, UI-SENIOR-003, UI-SENIOR-019
  it('shows a card per manager, and each team in the teams panel, labelled by where its numbers come from', () => {
    const run = senior(5);
    const { root } = makeApp({ run, deps: both() });
    const view = seniorView(level(run), run.sim);
    expect($$(root, '[data-panel=managers] [data-manager]').map((c) => c.dataset.manager)).toEqual(view.managers.map((m) => m.id));
    for (const m of view.managers) {
      const card = $(root, `[data-manager="${m.id}"]`);
      expect(text(card, '[data-field=name]')).toBe(m.name);
      expect(text(card, '[data-field=motivation]')).toBe(BAND_WORDS.motivation[m.motivation]);
      expect(text(card, '[data-field=stress]')).toBe(BAND_WORDS.stress[m.stress]);
      expect(text(card, '[data-field=skill]')).toBe(BAND_WORDS.skill[m.skill]);
      expect(text(card, '[data-field=want]')).toBe(m.want);
      expect(card.querySelector('[data-team]')).toBeNull();
      const t = view.teams.find((x) => x.id === m.teamId)!;
      const team = $(root, `[data-panel=teams] [data-team="${t.id}"]`);
      expect(text(team, '[data-field=lead]')).toBe(`Led by ${m.name}`);
      expect(text(team, '[data-field=headcount]')).toBe(`${t.headcount} ${t.headcount === 1 ? 'person' : 'people'}`);
      expect(text(team, '[data-field=attrition]')).toBe(BAND_WORDS.risk[t.attritionRisk]);
      expect(text(team, '[data-field=source]')).toBe(t.truth ? 'as you saw it' : `as ${m.name} tells it`);
      expect($$(team, '[data-project]').map((p) => p.dataset.project)).toEqual(t.projects.map((p) => p.id));
    }
    // a team without a manager says so
    const leaderless = structuredClone(run);
    const teamId = level(run).teamIds[1]!;
    leaderless.sim.teams[teamId]!.leader = null;
    const leaderlessTeam = $(makeApp({ run: leaderless, deps: both() }).root, `[data-panel=teams] [data-team="${teamId}"]`);
    expect(text(leaderlessTeam, '.leaderless')).toBe('No manager yet');
    expect(leaderlessTeam.querySelector('[data-field=lead]')).toBeNull();
    expect($$(root, '[data-panel=teams] [data-team]').map((x) => x.dataset.team)).toEqual(view.teams.map((x) => x.id));
  });

  // @spec UI-SENIOR-004
  it('has the senior habits, each sending a plan command, with the panels’ help lines', () => {
    const run = senior(6);
    const { root, app } = makeApp({ run, deps: both() });
    const m = seniorView(level(run), run.sim).managers[0]!.id;
    const habits = $(root, '[data-panel=habits]');
    expect($$(habits, '[data-habit]').map((s) => s.dataset.habit)).toEqual([...level(run).teamIds.map((t) => `oversight:${(run.sim.teams[t]!.leader as { id: string }).id}`), 'oneOnOnes', 'backfill', 'skipLevel', 'newWork']);
    select(root, '[data-panel=habits] [data-habit=oneOnOnes]', 'weekly');
    select(root, `[data-panel=habits] [data-habit="oversight:${m}"]`, 'close');
    const state = app.state();
    const l = state.screen === 'run' ? level(state.run) : null;
    expect(l?.habits.oneOnOnes).toBe('weekly');
    expect(l?.habits.oversight[m]).toBe('close');
    expect(text(root, '[data-panel=teams] [data-part=help]')).toBe('Each team is shown as its manager tells it, unless you saw for yourself.');
    expect(text(root, '[data-panel=habits] [data-part=help]').length).toBeGreaterThan(0);
  });

  // @spec UI-SENIOR-005
  it('shows calibration as each team’s proposal beside its delivery, with moves, accept-all and settle', () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    // let any moment ahead of calibration wait, so calibration is the scene
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const { root, app } = makeApp({ run, deps: both('continue') });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'opening') click(root, '[data-action=start-week]');
    expect(text(root, '[data-scene] [data-part=heading]')).toBe('Calibration');
    const teams = $$(root, '[data-calibration]').map((t) => t.dataset.calibration);
    expect(teams).toEqual(level(run).teamIds);
    const first = $(root, `[data-calibration="${teams[0]}"]`);
    const entry = level(run).moments.find((m) => m.kind === 'calibration')!.calibration![0]!;
    for (const r of ['below', 'partial', 'meets', 'exceeds', 'outstanding'] as const) {
      expect(text(first, `[data-proposed=${r}]`)).toBe(String(entry.proposed[r]));
      expect(text(first, `[data-delivered=${r}]`)).toBe(String(entry.delivered[r]));
    }
    expect(root.querySelector('[data-choice=acceptAll]')).not.toBeNull();
    // the group's curve, beside the top ratings the teams would hold as the moves stand
    const moment = level(run).moments.find((m) => m.kind === 'calibration')!;
    const topOf = (c: { exceeds: number; outstanding: number }) => c.exceeds + c.outstanding;
    const proposedTop = moment.calibration!.reduce((n, c) => n + topOf(c.proposed), 0);
    expect(text(root, '[data-part=counts] [data-curve-room]')).toBe(String(moment.curve));
    expect(text(root, '[data-part=counts] [data-curve-held]')).toBe(String(proposedTop));
    // @spec UI-SENIOR-013: the gap in words first, the counts in small print
    expect(text(root, '[data-part=curve]')).toMatch(/^As the moves stand, your teams hold (\w+ (more|fewer) top ratings? than the curve allows|exactly as many top ratings as the curve allows)\. Set to what they delivered, they would hold .+ (than it allows|as it allows)\.( Settle over it, and choose here whether to argue for an exception or let the room trim to the curve\.)?$/);
    expect(text(root, '[data-fold=counts] summary')).toBe('The counts');
    expect(text(root, '[data-part=counts]')).toMatch(/^Top ratings, exceeds and outstanding: /);
    // where the exception is chosen, said only while the moves stand over the curve
    const withCurve = (curve: number) => {
      const r = structuredClone(run);
      level(r).moments.find((m) => m.id === calibrationId)!.curve = curve;
      const shown = makeApp({ run: r, deps: both('continue') }).root;
      if (scene(shown) === 'recap') click(shown, '[data-action=close-recap]');
      if (scene(shown) === 'opening') click(shown, '[data-action=start-week]');
      return text(shown, '[data-part=curve]');
    };
    expect(withCurve(proposedTop - 1)).toContain(OVER_CURVE_NEXT.trim());
    expect(withCurve(proposedTop)).not.toContain('Settle over it');
    // who can bear a cut: each team's size and risk of losing people, and what a cut costs
    for (const t of level(run).teamIds) {
      const tv = seniorView(level(run), run.sim).teams.find((x) => x.id === t)!;
      expect(text(root, `[data-calibration="${t}"] [data-field=bears]`)).toBe(`${tv.headcount} people · risk of losing people ${BAND_WORDS.risk[tv.attritionRisk]}`);
    }
    expect(text(root, '[data-part=cut-cost]')).toMatch(/more on a small team/);
    // and beside what the teams would hold set to what they delivered
    const deliveredTop = moment.calibration!.reduce((n, c) => n + topOf(c.delivered), 0);
    expect(text(root, '[data-part=counts] [data-curve-delivered]')).toBe(String(deliveredTop));
    // whose proposal it is comes first, against what the team earned, with the counts folded and one control for the cut
    const manager = seniorView(level(run), run.sim).managers.find((x) => x.id === entry.managerId)!;
    const teamName = run.sim.teams[teams[0]!]!.name;
    expect(text(first, '[data-field=proposes]')).toBe(proposesLine(manager.name, teamName, topOf(entry.proposed), topOf(entry.delivered), topOf(entry.proposed)));
    const ratings = () => $(root, `[data-calibration="${teams[0]}"] details`) as HTMLDetailsElement;
    expect(ratings().open).toBe(false);
    // @spec UI-SENIOR-016
    // whose the last top rating is, in their manager's words
    for (const c of moment.calibration!.filter((x) => x.case)) expect(text(root, `[data-calibration="${c.teamId}"] [data-field=case]`)).toContain(`The last top rating it earned is ${c.case!.name}’s.`);
    const level0 = moment.calibration!.find((c) => c.case && topOf(c.proposed) === topOf(c.delivered));
    if (level0) expect(text(root, `[data-hold-back="${level0.teamId}"]`)).toBe(`Hold ${level0.case!.name}’s back`);
    const holds = moment.calibration!.find((c) => topOf(c.proposed) > 0)!;
    const heldApp = makeApp({ run, deps: both('continue') });
    if (scene(heldApp.root) === 'recap') click(heldApp.root, '[data-action=close-recap]');
    if (scene(heldApp.root) === 'opening') click(heldApp.root, '[data-action=start-week]');
    const open = $(heldApp.root, `[data-calibration="${holds.teamId}"] details`) as HTMLDetailsElement;
    open.open = true;
    open.dispatchEvent(new Event('toggle'));
    click(heldApp.root, `[data-hold-back="${holds.teamId}"]`);
    expect(text(heldApp.root, `[data-calibration="${holds.teamId}"] [data-proposed=meets]`)).toBe(String(holds.proposed.meets + 1));
    expect(text(heldApp.root, `[data-calibration="${holds.teamId}"] [data-field=proposes]`)).toContain('As the moves stand, it holds ');
    expect(($(heldApp.root, `[data-calibration="${holds.teamId}"] details`) as HTMLDetailsElement).open).toBe(true);
    click(heldApp.root, '[data-action=settle]');
    const heldState = heldApp.app.state();
    expect(heldState.screen === 'run' && (heldState.run.level as SeniorState).moments.find((m) => m.id === calibrationId)!.calibration!.find((c) => c.teamId === holds.teamId)).toBeTruthy();
    expect(heldState.screen === 'run' && heldState.run.commands.length).toBe(run.commands.length + 1);
    const top = (['outstanding', 'exceeds', 'meets', 'partial'] as const).find((r) => entry.proposed[r] > 0)!;
    const lower = { outstanding: 'exceeds', exceeds: 'meets', meets: 'partial', partial: 'below' }[top];
    // no move is offered out of an empty rating
    expect(root.querySelector(`[data-move="${teams[0]}:below:partial"]`) === null).toBe(entry.proposed.below === 0);
    click(root, `[data-move="${teams[0]}:${top}:${lower}"]`);
    // the move redraws the page, so the team's table is found again
    expect(text(root, `[data-calibration="${teams[0]}"] [data-proposed=${lower}]`)).toBe(String(entry.proposed[lower as 'meets'] + 1));
    // a head moved out of the top ratings shows in the curve at once
    expect(text(root, '[data-part=counts] [data-curve-held]')).toBe(String(proposedTop - (top === 'exceeds' ? 1 : 0)));
    // one move per team undoes its manager's inflation: the proposal set to what the team delivered
    click(root, `[data-set-delivered="${teams[1]}"]`);
    const second = moment.calibration![1]!;
    for (const r of ['below', 'partial', 'meets', 'exceeds', 'outstanding'] as const) expect(text(root, `[data-calibration="${teams[1]}"] [data-proposed=${r}]`)).toBe(String(second.delivered[r]));
    click(root, '[data-action=settle]');
    const state = app.state();
    if (state.screen !== 'run') throw new Error('expected a run');
    // the settle command carries the move; the room may then trim a proposal above what its team delivered (SENIOR-CAL-007)
    const sent = JSON.stringify(state.run.commands.at(-1));
    expect(sent).toContain(`\\"${teams[0]}\\":[{\\"from\\":\\"${top}\\",\\"to\\":\\"${lower}\\",\\"count\\":1}]`);
    expect({ ...state.run.sim.teams[teams[1]!]!.aggregate!.ratings, unrated: 0 }).toEqual({ ...second.delivered, unrated: 0 });
    // one control sets every team to what it delivered
    const again = makeApp({ run, deps: both('continue') }).root;
    if (scene(again) === 'recap') click(again, '[data-action=close-recap]');
    if (scene(again) === 'opening') click(again, '[data-action=start-week]');
    click(again, '[data-action=set-all-delivered]');
    expect(text(again, '[data-part=counts] [data-curve-held]')).toBe(String(deliveredTop));
    for (const c of moment.calibration!) for (const r of ['below', 'partial', 'meets', 'exceeds', 'outstanding'] as const) expect(text(again, `[data-calibration="${c.teamId}"] [data-proposed=${r}]`)).toBe(String(c.delivered[r]));
  });
});

describe('a stay conversation', () => {
  // @spec UI-PROMISE-008
  it('shows under the habit a promise rests on, at the moment of changing it, the promise it carries', () => {
    const run = structuredClone(senior(6));
    const m = seniorView(level(run), run.sim).managers[0]!.id;
    const kind = PROMISES.find((p) => p.id === 'stay:autonomy')!;
    run.sim.people[m]!.history.push({ week: run.sim.week, note: kind.made, cause: { kind: 'action', actionId: 'x' } } as never);
    const { root } = makeApp({ run, deps: both() });
    const under = (habit: string) => $$(root, `[data-panel=habits] [data-habit-for="${habit}"]`).map((x) => x.textContent);
    expect(under(`oversight:${m}`)).toEqual([`Your promise to ${run.sim.people[m]!.name} rests on this: ${kind.promise}, while you leave them hands-off in oversight.`]);
    // nothing under the other habits, or under another manager's oversight
    expect(under('oneOnOnes')).toEqual([]);
    const other = seniorView(level(run), run.sim).managers[1]!.id;
    expect(under(`oversight:${other}`)).toEqual([]);
  });

  // @spec UI-PROMISE-005
  it('says under the offer to keep them what keeps that promise at this level', () => {
    const ctx = { run: { sim: { people: { m1: { want: 'autonomy' } } } } };
    const choices = [{ id: 'keep', label: 'Give them a call of their own' }, { id: 'release', label: 'Wish them well' }];
    const shown = stayChoices(ctx, 'm1', choices, (k) => (k === 'stay:autonomy' ? 'you leave them hands-off' : undefined));
    expect(shown[0]).toEqual({ id: 'keep', label: 'Give them a call of their own', note: 'it holds while you leave them hands-off' });
    expect(shown[1]).toEqual(choices[1]);
    expect(stayChoices(ctx, 'm1', choices, () => undefined)).toEqual(choices);
  });
});

describe('how a manager rates', () => {
  // @spec UI-SENIOR-014
  it('shows how a manager rates on their card when the level reports it', () => {
    const card = leaderCard({ id: 'm1', name: 'Ada', personality: null, restless: false, motivation: 2, stress: 2, skill: 2, want: 'growth', performance: 'meets', memory: [], rates: 'generously' }, 'data-manager', 'manager', null) as HTMLElement;
    expect(card.querySelector('[data-field=rates]')!.textContent).toBe('rates generously');
    const plain = leaderCard({ id: 'm1', name: 'Ada', personality: null, restless: false, motivation: 2, stress: 2, skill: 2, want: 'growth', performance: 'meets', memory: [] }, 'data-manager', 'manager', null) as HTMLElement;
    expect(plain.querySelector('[data-field=rates]')).toBeNull();
  });
});

describe('calibration’s facts for tooling', () => {
  // @spec UI-SENIOR-028
  it('carries what a case rests on in a data-facts attribute when its manager’s words say it, and none without them', () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const moment = level(run).moments.find((m) => m.id === calibrationId)!;
    // one case with its manager's words and one without, whatever the seed drew
    const shaped = structuredClone(run);
    const entries = level(shaped).moments.find((m) => m.id === calibrationId)!.calibration!;
    entries[0]!.case = { name: 'Ada', ground: 'leaving', voice: '“I’m worried about Ada.”' };
    entries[1]!.case = { name: 'Ben', ground: 'waits', voice: '' };
    const { root } = makeApp({ run: shaped, deps: both('continue') });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'opening') click(root, '[data-action=start-week]');
    const caseOf = (teamId: string) => $(root, `[data-calibration="${teamId}"] [data-field=case]`);
    expect(JSON.parse(caseOf(entries[0]!.teamId).dataset.facts ?? 'null')).toEqual({ ground: 'leaving' });
    expect(caseOf(entries[1]!.teamId).dataset.facts).toBeUndefined();
    expect(text(root, '[data-scene]')).not.toContain('"ground"');
    expect(moment.calibration!.length).toBeGreaterThan(1);
  });
});

describe('the curve in words', () => {
  // @spec UI-SENIOR-013
  it('says the gap to the curve in words, counts up to ten spelled out', () => {
    expect(curveGap(14, 11)).toBe('three more top ratings than the curve allows');
    expect(curveGap(10, 11)).toBe('one fewer top rating than the curve allows');
    expect(curveGap(11, 11)).toBe('exactly as many top ratings as the curve allows');
    expect(curveGap(30, 11)).toBe('19 more top ratings than the curve allows');
    expect(curveGap(12, 11, true)).toBe('one more than it allows');
    expect(curveGap(11, 11, true)).toBe('exactly as many as it allows');
  });
});

describe('a team’s calibration in a sentence', () => {
  // @spec UI-SENIOR-005
  it('says whose proposal it is against what the team earned, and what it holds once moved', () => {
    expect(proposesLine('Nadia', 'Platform', 5, 3, 5)).toBe('Nadia proposes five top ratings; Platform earned three.');
    expect(proposesLine('Nadia', 'Platform', 1, 1, 0)).toBe('Nadia proposes one top rating; Platform earned that many. As the moves stand, it holds none.');
    expect(proposesLine(undefined, 'Search', 12, 0, 12)).toBe('The proposal is 12 top ratings; Search earned none.');
  });
});

describe('holding one top rating back', () => {
  // @spec UI-SENIOR-005
  it('takes one head to meets a rating at a time, as calibration accepts moves, from exceeds first', () => {
    const cut = { from: 'exceeds', to: 'meets', count: 1 };
    expect(holdBack({ exceeds: 2, outstanding: 1 })).toEqual([cut]);
    expect(holdBack({ exceeds: 0, outstanding: 1 })).toEqual([{ from: 'outstanding', to: 'exceeds', count: 1 }, cut]);
    expect(holdBack({ exceeds: 0, outstanding: 0 })).toEqual([]);
  });
});

describe('calibration over the curve, played', () => {
  // @spec UI-SENIOR-011, LOOP-CMD-003
  it('asks the room’s question straight after a settlement over the curve, through the real loop', () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const moment = level(run).moments.find((m) => m.id === calibrationId)!;
    const proposedTop = moment.calibration!.reduce((n, c) => n + c.proposed.exceeds + c.proposed.outstanding, 0);
    expect(proposedTop, 'the proposals go over the curve').toBeGreaterThan(moment.curve!);
    const { root } = makeApp({ run, deps: both('continue') });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'opening') click(root, '[data-action=start-week]');
    click(root, '[data-scene] [data-choice=acceptAll]');
    // the reaction, then the same moment again with the room's question
    if (root.querySelector('[data-action=continue]')) click(root, '[data-action=continue]');
    expect(text(root, '[data-part=over-curve]')).toMatch(/^Your teams hold \w+ more top ratings? than the curve allows\./);
    expect(text(root, '[data-part=over-curve]')).toContain(`against ${moment.curve})`);
    expect(root.querySelector('[data-scene] [data-choice=argue]')).not.toBeNull();
    expect(root.querySelector('[data-scene] [data-choice=trim]')).not.toBeNull();
  });
});

describe('settling over the curve on the calibration screen itself', () => {
  // @spec UI-SENIOR-005, UI-SENIOR-013, SENIOR-CAL-012
  it('offers to settle and argue, or settle and let the room trim, and one click closes calibration', () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const moment = level(run).moments.find((m) => m.id === calibrationId)!;
    const proposedTop = moment.calibration!.reduce((n, c) => n + c.proposed.exceeds + c.proposed.outstanding, 0);
    expect(proposedTop, 'the proposals go over the curve').toBeGreaterThan(moment.curve!);
    const { root, app } = makeApp({ run, deps: both('continue') });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'opening') click(root, '[data-action=start-week]');
    expect(text(root, '[data-part=curve]')).toContain(OVER_CURVE_NEXT.trim());
    expect(root.querySelector('[data-action=settle]:not([data-then])')).toBeNull();
    expect(text(root, '[data-action=settle][data-then=argue]')).toMatch(/^Settle, and argue for an exception/);
    expect(text(root, '[data-action=settle][data-then=trim]')).toMatch(/^Settle, and let the room trim to the curve/);
    click(root, '[data-action=settle][data-then=trim]');
    const state = app.state();
    if (state.screen !== 'run') throw new Error('expected a run');
    expect((state.run.level as SeniorState).moments.find((m) => m.id === calibrationId)!.status).toBe('answered');
    const held = moment.calibration!.reduce((n, c) => n + state.run.sim.teams[c.teamId]!.aggregate!.ratings.exceeds + state.run.sim.teams[c.teamId]!.aggregate!.ratings.outstanding, 0);
    expect(held).toBe(moment.curve);
  });
});

describe('calibration over the curve', () => {
  // @spec UI-SENIOR-011
  it('says how far over the curve the settled ratings are, and offers to argue or let the room trim', () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const over = structuredClone(run);
    const m = (over.level as SeniorState).moments.find((x) => x.id === calibrationId)!;
    m.overCurve = { held: 9, room: 6 };
    m.choices = CURVE_CHOICES;
    const { root } = makeApp({ run: over, deps: both('continue') });
    if (scene(root) === 'recap') click(root, '[data-action=close-recap]');
    if (scene(root) === 'opening') click(root, '[data-action=start-week]');
    expect(text(root, '[data-part=over-curve]')).toContain('9 top ratings');
    expect(text(root, '[data-part=over-curve]')).toContain('6');
    // @spec UI-SENIOR-021: nine held against six allowed, the three over in the warning colour
    expect([...$(root, '[data-part=over-curve] > svg.pips').querySelectorAll('circle')].map((c) => c.getAttribute('data-pip'))).toEqual([...Array(6).fill('in'), ...Array(3).fill('over')]);
    expect(text(root, '[data-choice=argue]')).toMatch(/if every top rating is one its team delivered, the room listens, for a little of your reputation; if any is more than its team delivered, the room sees it/i);
    // the reputation the room holds for was met at the line manager's calibration (SENIOR-CAL-009)
    expect(text(root, '[data-choice=argue]')).not.toMatch(/good or excellent reputation/i);
    expect(root.querySelector('[data-choice=trim]')).not.toBeNull();
    // the settled teams are not offered for moving again
    expect(root.querySelector('[data-action=settle]')).toBeNull();
  });
});

describe('the senior manager renderer', () => {
  // @spec UI-PROMISE-008
  it('says what would make a stay promise hold, by the habit and setting that serve it', () => {
    expect(seniorManagerRenderer.promiseFix?.('stay:growth', 'Ada')).toBe('set Oversight of Ada to “Coaching” under Your habits');
    expect(seniorManagerRenderer.promiseFix?.('stay:autonomy', 'Ada')).toBe('set Oversight of Ada to “Hands-off” under Your habits');
    expect(seniorManagerRenderer.promiseFix?.('stay:recognition', 'Ada')).toBe('set 1:1s with your managers to “Weekly” or “Fortnightly” under Your habits');
    expect(seniorManagerRenderer.promiseFix?.('stay:stability', 'Ada')).toBe("coach Ada through their team's trouble, or step in");
  });

  // @spec UI-WEEK-019
  it('shows a manager a choice added stress to, without moving their band, as a heavier week', () => {
    const run = senior(8);
    const view = seniorView(level(run), run.sim);
    const m = view.managers[0]!;
    const chips = seniorManagerRenderer.chips(view, view, (id, field) => (id === m.id && field === 'stress' ? 1 : 0));
    expect(chips).toContainEqual({ key: `manager:${m.id}:heavier`, text: `${m.name}: a heavier week`, tone: 'bad' });
    expect(seniorManagerRenderer.chips(view, view, () => 0).some((c) => c.key.endsWith(':heavier'))).toBe(false);
  });

  // @spec UI-WEEK-050, UI-WEEK-051, UI-WEEK-052
  it('shows a manager a choice eased, motivated or won over, without moving their bands', () => {
    const run = senior(8);
    const view = seniorView(level(run), run.sim);
    const m = view.managers[0]!;
    const up = seniorManagerRenderer.chips(view, view, (id, field) => (id !== m.id ? 0 : field === 'stress' ? -1 : 1));
    expect(up).toContainEqual({ key: `manager:${m.id}:lighter`, text: `${m.name}: a lighter week`, tone: 'good' });
    expect(up).toContainEqual({ key: `manager:${m.id}:motivation-moved`, text: `${m.name}: a little more motivated`, tone: 'good' });
    expect(up).toContainEqual({ key: `manager:${m.id}:trust`, text: `${m.name}: trusts you more`, tone: 'good' });
    const down = seniorManagerRenderer.chips(view, view, (id, field) => (id === m.id && field !== 'stress' ? -1 : 0));
    expect(down).toContainEqual({ key: `manager:${m.id}:motivation-moved`, text: `${m.name}: a little less motivated`, tone: 'bad' });
    expect(down).toContainEqual({ key: `manager:${m.id}:trust`, text: `${m.name}: trusts you less`, tone: 'bad' });
  });

  // @spec UI-SENIOR-006
  it('shows the manager’s skill beside a choice that depends on them', () => {
    const run = senior(8);
    const l = level(run);
    const busy = structuredClone(run.sim);
    for (const t of l.teamIds) busy.teams[t]!.aggregate!.stress = 80;
    const begun = beginMonth(l, busy);
    const view = seniorView(begun, busy);
    const e = view.moments.find((m) => m.kind === 'escalation')!;
    const details = seniorManagerRenderer.moment({ view } as never, e.id)!;
    const m = view.managers.find((x) => x.id === e.managerIds[0])!;
    for (const c of details.choices) expect(c.note).toBe(`${m.name} manages at ${BAND_WORDS.skill[m.skill]}`);
  });

  // @spec UI-SENIOR-006
  it('shows beside each choice of new work the skill of the manager whose team it goes to, and none beside the rest', () => {
    const run = senior(8);
    const l = level(run);
    const quiet = structuredClone(run.sim);
    // a team with no project, and no other team with room, so no staffing request takes the month's everyday moment
    const idle = l.teamIds[2]!;
    for (const p of Object.values(quiet.projects)) if (p.teamId === idle) p.status = 'cancelled';
    for (const t of l.teamIds) quiet.teams[t]!.aggregate!.stress = t === idle ? 30 : 45;
    const begun = beginMonth(l, quiet);
    const view = seniorView(begun, quiet);
    const w = view.moments.find((m) => m.kind === 'newWork');
    expect(w).toBeDefined();
    const details = seniorManagerRenderer.moment({ view } as never, w!.id)!;
    const skillOf = (teamId: string) => {
      const x = view.managers.find((y) => y.teamId === teamId)!;
      return `${x.name} manages at ${BAND_WORDS.skill[x.skill]}`;
    };
    for (const c of details.choices) {
      if (c.id === 'give' || c.id === 'giveAlways') expect(c.note).toBe(skillOf(w!.teamId!));
      else if (c.id.startsWith('giveTo:')) expect(c.note).toBe(skillOf(c.id.slice('giveTo:'.length)));
      else expect(c.note).toBeUndefined();
    }
  });

  // @spec UI-SENIOR-007
  it('chips each band that moved for managers, teams and the player, and each headcount change', () => {
    const run = senior(9);
    const before = seniorView(level(run), run.sim);
    const after = structuredClone(before);
    after.managers[0]!.stress = Math.min(4, before.managers[0]!.stress + 1);
    after.teams[1]!.motivation = Math.max(0, before.teams[1]!.motivation - 1);
    after.teams[2]!.headcount = before.teams[2]!.headcount + 1;
    after.player.energy = Math.max(0, before.player.energy - 1);
    const chips = seniorManagerRenderer.chips(before, after).map((c) => c.text);
    expect(chips).toEqual(
      expect.arrayContaining([
        `${before.managers[0]!.name}: more stressed`,
        `${before.teams[1]!.name}: less motivated`,
        `${before.teams[2]!.name}: one more person`,
        'You: less energy',
      ]),
    );
  });

  // @spec SENIOR-RECAP-013
  it('says what raised a team’s stress beside its more stressed', () => {
    const run = senior(10);
    const recap = (pushed: object) => {
      const part = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [{ id: 't1', name: 'Messaging', changes: ['more stressed', 'less motivated'] }], heads: [], slipped: [], assigned: [], pushedBy: pushed }, routine: { habits: [], goals: [] } });
      const holder = document.createElement('div');
      for (const c of [part.changes].flat(3)) if (c instanceof Node) holder.append(c);
      return holder.querySelector('[data-part=recap-teams] li')!.textContent;
    };
    expect(recap({ t1: { motivation: [], stress: ['new work', 'how you settled a dispute'] } })).toBe('Messaging: more stressed (new work, how you settled a dispute) and less motivated.');
    expect(recap({})).toBe('Messaging: more stressed and less motivated.');
  });

  // @spec UI-SENIOR-008
  it('recaps what changed, or a quiet month, and folds the habits and goals into The whole month', () => {
    const run = senior(10);
    const ended = endMonth(level(run), run.sim);
    if (!ended.ok) throw new Error(ended.error);
    const goalsTold = [{ text: 'Keep people', progress: 'One left' }];
    const part = seniorManagerRenderer.recap({ ...run, level: { ...level(run), goalsTold } }, ended.recap);
    const holder = document.createElement('div');
    const append = (c: unknown) => (Array.isArray(c) ? c.forEach(append) : c instanceof Node ? holder.append(c) : null);
    append(part.changes);
    const routine = document.createElement('div');
    for (const c of [part.routine].flat(3)) if (c instanceof Node) routine.append(c);
    expect(routine.querySelector('[data-part=recap-habits] li')).not.toBeNull();
    expect($$(routine, '[data-part=recap-goals] li').map((x) => x.textContent)).toEqual(['Keep people: One left']);
    const quiet = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [] }, routine: { habits: [], goals: [] } });
    const q = document.createElement('div');
    for (const c of [quiet.changes].flat(3)) if (c instanceof Node) q.append(c);
    expect(text(q, '[data-part=recap-quiet]')).toBe('A quiet month.');
    // a project that shipped in the month just played, with its team
    const shipped = structuredClone(run);
    const p = Object.values(shipped.sim.projects).find((x) => level(shipped).teamIds.includes(x.teamId) && x.status === 'active')!;
    Object.assign(p, { status: 'completed', deadlineWeek: shipped.sim.week - 4 });
    level(shipped).completions[p.id] = shipped.sim.week - 4;
    const withShipped = seniorManagerRenderer.recap(shipped, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [] }, routine: { habits: [], goals: [] } });
    const s = document.createElement('div');
    for (const c of [withShipped.changes].flat(3)) if (c instanceof Node) s.append(c);
    expect(text(s, '[data-part=recap-shipped] li')).toBe(`${p.name} shipped on time (${shipped.sim.teams[p.teamId]!.name}).`);
    expect(s.querySelector('[data-part=recap-quiet]')).toBeNull();
    // new work the player's manager gave a team with room
    const withWork = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [{ teamId: 't9', name: 'Search', project: 'Ledger sync' }] }, routine: { habits: [], goals: [] } });
    const w = document.createElement('div');
    for (const c of [withWork.changes].flat(3)) if (c instanceof Node) w.append(c);
    expect(text(w, '[data-part=recap-assigned] li')).toBe('Your manager gave Ledger sync to Search.');
    expect(w.querySelector('[data-part=recap-quiet]')).toBeNull();
    // a project back on schedule, and what came of last month's approvals
    const withNews = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], recovered: [{ name: 'Rate limiter', team: 'Onboarding' }], followUps: ["Farah hasn't raised the promotion again, and trusts you a little less for the no."] }, routine: { habits: [], goals: [] } });
    const n = document.createElement('div');
    for (const c of [withNews.changes].flat(3)) if (c instanceof Node) n.append(c);
    expect(text(n, '[data-part=recap-recovered] li')).toBe('Rate limiter is back on schedule (Onboarding).');
    const drained = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], energy: 'Your standing habits took more energy than a quiet month gives back: oversight, 1:1s and skip-levels, the most first.' }, routine: { habits: [], goals: [] } });
    const e = document.createElement('div');
    for (const c of [drained.changes].flat(3)) if (c instanceof Node) e.append(c);
    expect(text(e, '[data-part=recap-energy] li')).toMatch(/^Your standing habits took more energy/);
    const open = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], stillOpen: [{ teamId: 't1', team: 'Platform', text: 'a hiring freeze above the team has left its open role empty for months', month: 3, above: 'Samir' }] }, routine: { habits: [], goals: [] } });
    const o = document.createElement('div');
    for (const c of [open.changes].flat(3)) if (c instanceof Node) o.append(c);
    expect(text(o, '[data-part=recap-open] li')).toBe('Platform: a hiring freeze above the team has left its open role empty for months, raised in month 3. It sits above Samir.');
    // @spec UI-SENIOR-008
    const done = seniorManagerRenderer.recap(run, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], settled: [{ teamId: 't1', team: 'Platform', text: 'nobody knows how on-call pay works', by: 'above' }, { teamId: 't2', team: 'Payments', text: 'the build is slow', by: 'Omar' }] }, routine: { habits: [], goals: [] } });
    const d = document.createElement('div');
    for (const c of [done.changes].flat(3)) if (c instanceof Node) d.append(c);
    expect([...d.querySelectorAll('[data-part=recap-settled] li')].map((x) => x.textContent)).toEqual(['Platform: nobody knows how on-call pay works; your manager settled it.', 'Payments: the build is slow; Omar settled it.']);
    expect(d.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(e.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(text(n, '[data-part=recap-followups] li')).toBe("Farah hasn't raised the promotion again, and trusts you a little less for the no.");
    expect(n.querySelector('[data-part=recap-quiet]')).toBeNull();
    // and the shell titles the disclosure for a month
    const later = endWeeks(run, 1, both('continue'));
    const { root } = makeApp({ run: later, deps: both('continue') });
    expect(text(root, '[data-part=recap-whole-week] summary')).toBe('The whole month');
  });

  // @spec UI-PROMISE-002
  it('says what a broken stay promise held on, so the player can trace what broke it', () => {
    const later = structuredClone(endWeeks(senior(10), 1, both('continue')));
    const m = Object.values(later.sim.people).find((p) => p.status === 'active' && p.role === 'manager' && p.teamId)!;
    m.history.push({ week: later.sim.week - 12, cause: { kind: 'rule', ruleId: 't' }, note: 'Was promised a call of their own to make' });
    m.restlessSince = later.sim.week - 2;
    const { root } = makeApp({ run: later, deps: both('continue') });
    expect(text(root, '[data-promise=broken]')).toBe(`Broken: a call of their own to make, to ${m.name}, who is restless again. It held only while you leave them hands-off in oversight.`);
  });

  // @spec UI-SENIOR-015
  it('recaps what a skip-level raised that never became a moment, and marks what the rule for new work gave', () => {
    const run = senior(10);
    const render = (r: { changes: unknown }) => {
      const d = document.createElement('div');
      for (const c of [r.changes].flat(3)) if (c instanceof Node) d.append(c);
      return d;
    };
    const recapOf = (at: typeof run, changes: object) => render(seniorManagerRenderer.recap(at, { changes: { managers: [], teams: [], heads: [], slipped: [], assigned: [], ...changes }, routine: { habits: [], goals: [] } }));
    const friction = 'too many meetings to get a run of focused work in';
    const heard = recapOf(run, {
      heard: [
        { teamId: 't1', team: 'Platform', manager: 'Samir', text: friction, inHand: true },
        { teamId: 't2', team: 'Payments', manager: 'Bastian', text: friction, inHand: false },
        { teamId: 't3', team: 'Search', manager: null, text: friction, inHand: false },
      ],
    });
    expect([...heard.querySelectorAll('[data-part=recap-heard] li')].map((li) => li.textContent)).toEqual([
      `Platform's engineers told you ${friction}. Samir had it in hand.`,
      `Payments's engineers told you ${friction}. It's with Bastian for now; you'll hear if it comes back.`,
      `Search's engineers told you ${friction}. With no manager there yet, nobody has picked it up.`,
    ]);
    expect(text(heard, '[data-part=recap-heard] h3')).toBe('At the skip-level');
    // @spec UI-RECALL-001
    const recalled = recapOf(run, { recalled: { personId: 'x', text: 'Kofi brings it up.' } });
    expect(text(recalled, '[data-part=recap-recalled] li')).toBe('Kofi brings it up.');
    expect(text(recalled, '[data-part=recap-recalled] h3')).toBe('Brought up');
    expect(recalled.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(heard.querySelector('[data-part=recap-quiet]')).toBeNull();
    expect(text(recapOf(run, { assigned: [{ teamId: 't9', name: 'Search', project: 'Ledger sync', byRule: true }] }), '[data-part=recap-assigned] li')).toBe('Your manager gave Ledger sync to Search, by your rule.');
    // a project the rule gave that shipped says so
    const shipped = structuredClone(run);
    const p = Object.values(shipped.sim.projects).find((x) => level(shipped).teamIds.includes(x.teamId) && x.status === 'active')!;
    Object.assign(p, { status: 'completed', deadlineWeek: shipped.sim.week - 4 });
    level(shipped).completions[p.id] = shipped.sim.week - 4;
    level(shipped).byRule = [p.id];
    expect(text(recapOf(shipped, {}), '[data-part=recap-shipped] li')).toBe(`${p.name} shipped on time (${shipped.sim.teams[p.teamId]!.name}), given by your rule.`);
  });

  // @spec UI-SENIOR-009
  it('names the senior measures, and ends a stayed run as a senior manager', () => {
    const run = senior(11);
    const view = seniorView(level(run), run.sim);
    const names = ['completedOnTime', 'onScheduleShare', 'regrettedAttrition', 'motivation', 'stress', 'managerGrowth', 'healthHeld', 'calibrationQuality', 'reputation'].map((id) => seniorManagerRenderer.measureName(view, id));
    expect(names).toEqual(['Projects shipped on time', 'Projects on schedule', "People you'd have kept who left", 'Team motivation', 'Team stress', 'How much your managers grew', 'Teams that held up', 'Calibration quality', 'Your reputation']);
    // growth in words, against its target's range
    const { target, tolerance } = SENIOR_TUNING.review.managerGrowth;
    expect([target - tolerance, target - tolerance - 0.5, 0].map((v) => seniorManagerRenderer.measureValue(view, 'managerGrowth', v))).toEqual(['they grew', 'they grew a little', 'no growth']);
    const stayed: Run = { ...run, phase: 'ended', ending: 'stayed' };
    expect(text(makeApp({ run: stayed, deps: both() }).root, '[data-field=ending]')).toBe('You stayed a senior manager. Three years went by without the promotion.');
  });

  // @spec UI-SENIOR-010, UI-END-002
  it('tells the whole career at the end: the line manager’s part, then the senior manager’s', () => {
    const run = endWeeks(senior(12), 2, both('continue'));
    const ended: Run = { ...run, phase: 'ended', ending: 'burnout' };
    const { root } = makeApp({ run: ended, deps: both() });
    expect(root.querySelector('[data-part=career] [data-field=shipped]')).not.toBeNull();
    expect(text(root, '[data-part=career] [data-field=months]')).toBe('2');
    expect(root.querySelector('[data-part=career] [data-field=managers-joined]')).not.toBeNull();
    expect(root.querySelector('[data-part=career] [data-field=managers-let-go]')).not.toBeNull();
  });
});

describe('months on screen', () => {
  // @spec UI-WEEK-016
  it('names a monthly turn in months from the level’s start, and a moment by its week and day', () => {
    const run = senior(13);
    const { root } = makeApp({ run, deps: both('continue') });
    expect(text(root, '.week-number')).toBe('Month 1');
    expect(text(root, '[data-part=review]')).toBe('Review in 6 months');
    click(root, '[data-action=start-week]');
    if (scene(root) === 'moment') expect(text(root, '[data-field=when]')).toMatch(/^Week [1-4], (Monday|Tuesday|Wednesday|Thursday|Friday) (morning|afternoon|night)$/);
    const later = endWeeks(run, 1, both('continue'));
    const next = makeApp({ run: later, deps: both('continue') }).root;
    expect(text(next, '[data-scene] [data-part=heading]')).toBe('How month 1 went');
    expect(text(next, '[data-action=close-recap]')).toBe('Start month 2');
    const reviewed = endWeeks(later, 5, both('continue'));
    expect(reviewed.phase).toBe('review');
    expect(text(makeApp({ run: reviewed, deps: both('continue') }).root, '[data-part=heading]')).toBe('Month 6 review');
  });

  // @spec UI-WEEK-016
  it('gives a project’s deadline as the month or quarter it falls in, as the header counts turns', () => {
    expect(dueWords(40, 'month', 40)).toBe('due month 1');
    expect(dueWords(40, 'month', 43)).toBe('due month 1');
    expect(dueWords(40, 'month', 44)).toBe('due month 2');
    expect(dueWords(100, 'quarter', 125)).toBe('due quarter 2');
    expect(dueWords(100, 'quarter', 99)).toBe('due before this job began');
    const run = senior(13);
    const { root } = makeApp({ run, deps: both('continue') });
    const p = Object.values(run.sim.projects).find((x) => x.status === 'active')!;
    expect(text(root, `[data-project="${p.id}"] [data-field=deadline]`)).toBe(dueWords(run.levelStartWeek, 'month', p.deadlineWeek));
    expect(text(root, '[data-panel]')).not.toMatch(/due week/);
  });
});

describe('the day strip in a month', () => {
  // @spec UI-WEEK-016
  it('marks every day of the week past once the month is done', () => {
    let run = senior(16);
    const d = both('continue');
    while (run.week.some((m) => m.status === 'open')) run = step(run, { kind: 'wait' }, d);
    // every moment let wait: the opening scene has passed, and the month is done
    const { root } = makeApp({ run, deps: d });
    expect(scene(root)).toBe('done');
    expect($$(root, '[data-panel=days] [data-day]').map((x) => x.dataset.state)).toEqual(['past', 'past', 'past', 'past', 'past']);
  });
});

describe('usual answers on screen', () => {
  // @spec UI-USUAL-001
  it('lists the usual answers in the habits panel, each with a button to be asked each time again', () => {
    const run = structuredClone(endWeeks(senior(14), 1, both('continue')));
    (run.level as SeniorState).usual = { streak: {}, usual: { calibrationPrep: { choiceId: 'prepare', words: 'Meet them first' } }, cost: {} };
    const { root, app } = makeApp({ run, deps: both('continue') });
    expect(text(root, '[data-panel=habits] [data-part=usual] h3')).toBe('Your usual answers');
    expect(text(root, '[data-usual=calibrationPrep]')).toBe('Ratings being drafted: Meet them first. Ask me each time');
    click(root, '[data-usual=calibrationPrep] [data-action=ask-each-time]');
    const state = app.state();
    expect(state.screen === 'run' && (state.run.level as SeniorState).usual?.usual).toEqual({});
    expect(root.querySelector('[data-panel=habits] [data-part=usual]')).toBeNull();
  });

  // @spec UI-USUAL-002
  it('shows the cards answered as usual in the recap under Done as usual, and the recap is not quiet', () => {
    const run = structuredClone(endWeeks(senior(14), 1, both('continue')));
    run.lastWeek!.recap = { ...(run.lastWeek!.recap as object), usual: ['Ratings are being drafted: You sit down with each of them.'] };
    const { root } = makeApp({ run, deps: both('continue') });
    expect(text(root, '[data-part=recap-usual] h3')).toBe('Done as usual');
    expect(text(root, '[data-part=recap-usual] li')).toBe('Ratings are being drafted: You sit down with each of them.');
    expect(root.querySelector('[data-part=recap-quiet]')).toBeNull();
  });
});

describe('help and words', () => {
  // @spec UI-HELP-001
  it('shows the senior manager’s How to play topics', () => {
    const { root } = makeApp({ run: senior(14), deps: both() });
    expect(SENIOR_HELP_TOPICS.map((t) => t.title)).toEqual(['How to play', 'Managers', "What you're told", 'Calibration', 'Energy', 'Reviews', 'Usual answers']);
    expect($$(root, 'header [data-panel=help] [data-topic]').map((t) => t.dataset.topic)).toEqual(SENIOR_HELP_TOPICS.map((t) => t.id));
  });

  // @spec UI-BAND-001
  it('names trust’s bands', () => {
    expect(BAND_WORDS.trust).toEqual(['wary', 'guarded', 'neutral', 'trusting', 'loyal']);
  });

  // @spec UI-REVIEW-001, UI-END-001
  it('says staying at the level in the level’s own words', () => {
    const run = endWeeks(senior(15, 'stayed'), 6, both('stayed'));
    expect(run.phase).toBe('review');
    expect(text(makeApp({ run, deps: both('stayed') }).root, '[data-field=outcome]')).toMatch(/last review as a senior manager/i);
  });
});

describe('calibration in pictures', () => {
  const atCalibration = () => {
    let run = senior(7);
    run = endWeeks(run, 5, both('continue'));
    const calibrationId = level(run).moments.find((m) => m.kind === 'calibration')!.id;
    while (run.week.find((m) => m.status === 'open')?.id !== calibrationId) run = step(run, { kind: 'wait' }, both('continue'));
    const made = makeApp({ run, deps: both('continue') });
    if (scene(made.root) === 'recap') click(made.root, '[data-action=close-recap]');
    if (scene(made.root) === 'opening') click(made.root, '[data-action=start-week]');
    return { run, ...made, moment: level(run).moments.find((m) => m.id === calibrationId)! };
  };
  const topOf = (c: { exceeds: number; outstanding: number }) => c.exceeds + c.outstanding;
  const states = (svg: Element) => [...svg.querySelectorAll('circle')].map((c) => c.getAttribute('data-pip'));

  // @spec UI-SENIOR-020
  it('starts each team with its manager’s face from the strip, and draws its top ratings against what it earned', () => {
    const { root, moment } = atCalibration();
    for (const entry of moment.calibration!) {
      const team = $(root, `[data-calibration="${entry.teamId}"]`);
      if (entry.managerId) {
        const f = $(team, ':scope > h3 > svg[data-face]');
        expect(f.getAttribute('data-face')).toBe(entry.managerId);
        expect(f.getAttribute('data-traits')).toBe($(root, `[data-chip="${entry.managerId}"] > summary svg[data-face]`).getAttribute('data-traits'));
      }
      const dots = $(team, ':scope > svg.pips');
      expect(dots.getAttribute('aria-hidden')).toBe('true');
      const p = topOf(entry.proposed);
      const d = topOf(entry.delivered);
      expect(states(dots)).toEqual(Array.from({ length: Math.max(p, d) }, (_, i) => (i < Math.min(p, d) ? 'in' : i < p ? 'over' : 'short')));
    }
    // holding one back empties a dot: one fewer held
    const holds = moment.calibration!.find((c) => topOf(c.proposed) > 0)!;
    click(root, `[data-hold-back="${holds.teamId}"]`);
    const after = $(root, `[data-calibration="${holds.teamId}"] > svg.pips`);
    expect(after.getAttribute('data-pips')).toBe(`${topOf(holds.proposed) - 1}/${topOf(holds.delivered)}`);
  });

  // @spec UI-SENIOR-021
  it('draws the group’s top ratings against the curve', () => {
    const { root, moment } = atCalibration();
    const held = moment.calibration!.reduce((n, c) => n + topOf(c.proposed), 0);
    const dots = $(root, '[data-part=curve] > svg.pips');
    expect(dots.getAttribute('aria-hidden')).toBe('true');
    expect(states(dots)).toEqual(Array.from({ length: Math.max(held, moment.curve!) }, (_, i) => (i < Math.min(held, moment.curve!) ? 'in' : i < held ? 'over' : 'short')));
  });

  // @spec UI-SENIOR-024
  it('draws each count of heads as squares in its rating’s colour', () => {
    const { root, moment } = atCalibration();
    const entry = moment.calibration![0]!;
    const team = $(root, `[data-calibration="${entry.teamId}"]`);
    const tones = { below: 'low', partial: 'low', meets: 'mid', exceeds: 'high', outstanding: 'high' } as const;
    for (const r of ['below', 'partial', 'meets', 'exceeds', 'outstanding'] as const) {
      for (const [attr, n] of [['data-proposed', entry.proposed[r]], ['data-delivered', entry.delivered[r]]] as const) {
        const cell = $(team, `[${attr}=${r}]`);
        expect(cell.textContent).toBe(String(n));
        const sq = $(cell, '[data-part=heads]');
        expect(sq.getAttribute('aria-hidden')).toBe('true');
        expect($$(sq, 'span').map((s) => s.dataset.tone)).toEqual(Array.from({ length: n }, () => tones[r]));
      }
    }
  });

  // @spec UI-SENIOR-025
  it('draws its controls as the game’s buttons, and each way to settle over the curve as a choice', () => {
    const { root } = atCalibration();
    for (const b of $$(root, '[data-move], [data-hold-back], [data-set-delivered], [data-action=set-all-delivered]')) expect(b.classList.contains('calib-button')).toBe(true);
    const settles = $$(root, '[data-action=settle][data-then]');
    for (const b of settles) expect(b.classList.contains('choice')).toBe(true);
  });

  // @spec UI-SENIOR-027
  it('leads with the curve’s verdict, quieter words after, and the group’s move and references on one row', () => {
    const { root } = atCalibration();
    const words = $(root, '[data-part=curve] [data-field=curve-words]');
    expect(text(words, '.curve-lead')).toMatch(/^As the moves stand, your teams hold .+\.$/);
    expect(text(words, '.curve-more')).toMatch(/^Set to what they delivered/);
    const tools = $(root, '[data-scene] .calib-tools');
    expect(tools.querySelector('[data-action=set-all-delivered]')).not.toBeNull();
    expect(tools.querySelector('[data-fold=counts]')).not.toBeNull();
    expect(tools.querySelector('.cut-cost-fold')).not.toBeNull();
    // the tools come before the first team
    expect(tools.compareDocumentPosition($(root, '[data-calibration]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // @spec UI-SENIOR-026
  it('puts each team’s moves beside it, folds what a cut costs, and settling ahead of the teams', () => {
    const { root, moment } = atCalibration();
    for (const entry of moment.calibration!) {
      const actions = $(root, `[data-calibration="${entry.teamId}"] > .calib-actions`);
      expect(actions.querySelector('[data-set-delivered]')).not.toBeNull();
    }
    const fold = $(root, '[data-scene] .cut-cost-fold') as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(text(fold, ':scope > summary')).toBe('What holding a rating back costs');
    expect($(fold, '[data-part=cut-cost]').textContent).toMatch(/more on a small team/);
    const bar = $(root, '[data-scene] [data-part=settle-bar]');
    expect($$(bar, '[data-action=settle]').length).toBeGreaterThan(0);
    // ahead of the teams, after the curve and the group's tools
    expect(bar.compareDocumentPosition($(root, '[data-calibration]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect($(root, '[data-scene] .calib-tools').compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // @spec UI-SENIOR-022
  it('marks the moves with icons: hold back, set to delivered, settle', () => {
    const { root } = atCalibration();
    for (const b of $$(root, '[data-hold-back]')) expect($(b, ':scope > svg').getAttribute('data-icon')).toBe('down');
    for (const b of $$(root, '[data-set-delivered], [data-action=set-all-delivered]')) expect($(b, ':scope > svg').getAttribute('data-icon')).toBe('check');
    for (const b of $$(root, '[data-action=settle]')) {
      expect($(b, ':scope > svg').getAttribute('data-icon')).toBe('scale');
      expect($(b, ':scope > svg').getAttribute('aria-hidden')).toBe('true');
    }
  });

  // @spec UI-REVIEW-016
  it('tells, under a team motivation or stress the review missed, that the review reads each team as it is, not as its manager tells it', () => {
    const told = '; the review reads each team as it is, which a manager who struggles or doesn\'t trust you tells you is better: close oversight and skip-levels show you how it really is';
    for (const id of ['motivation', 'stress']) expect(seniorManagerRenderer.measureLever(id)?.endsWith(told)).toBe(true);
    expect(seniorManagerRenderer.measureLever('managerGrowth')).not.toContain('as it is');
  });
});
