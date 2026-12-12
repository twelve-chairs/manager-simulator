// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { directorLevel, directorView, type DirectorState } from '../../src/levels/director';
import { lineManagerLevel } from '../../src/levels/line-manager';
import { seniorManagerLevel, seniorView, type SeniorState } from '../../src/levels/senior-manager';
import { vpLevel, vpView, type VpState } from '../../src/levels/vp';
import { newRun, type Command, type Dependencies, type Run } from '../../src/loop';
import { pageSound } from '../../playtest/page-sound';
import { seniorSound } from '../balance/senior-strategies';
import { directorSound } from '../balance/director-strategies';
import { vpSound } from '../balance/vp-strategies';
import { endWeeks, step, stubReview } from '../loop/fixtures';
import { $, CONTENT, click, makeApp } from '../ui/fixtures';

const deps = (levels: Dependencies['levels']): Dependencies => ({ levels, review: stubReview('continue').review });
const SENIOR = deps([lineManagerLevel, seniorManagerLevel]);
const DIRECTOR = deps([lineManagerLevel, seniorManagerLevel, directorLevel]);
const VP = deps([lineManagerLevel, seniorManagerLevel, directorLevel, vpLevel]);
const promote = (d: Dependencies) => ({ ...d, review: stubReview('promote').review });

/** A run handed over to outside hires up to the level of `d`'s last level, as the UI tests build them. */
function startAt(seed: number, d: Dependencies): Run {
  const up = promote(d);
  let r = step(endWeeks(newRun(seed, CONTENT, up), 13, up), { kind: 'acknowledge' }, up);
  const levels = d.levels.length;
  r = step(r, { kind: 'handover', choice: 'hire' }, levels > 2 ? up : d);
  if (levels > 2) {
    r = step(step(endWeeks(r, 6, up), { kind: 'acknowledge' }, up), { kind: 'handover', choice: 'hire' }, levels > 3 ? up : d);
  }
  if (levels > 3) r = step(step(endWeeks(r, 2, up), { kind: 'acknowledge' }, up), { kind: 'handover', choice: 'hire' }, d);
  return r;
}

/** The page showing one of the level's own moments open, past the opening scene. */
function shown(run: Run, level: object, id: string, d: Dependencies): ParentNode {
  const r = { ...run, level, week: [{ source: 'level' as const, id, day: 0, time: 'morning' as const, title: 'x', status: 'open' as const }] };
  const { root } = makeApp({ run: r, deps: d });
  const scene = () => $(root, '[data-scene]').dataset.scene;
  if (scene() === 'recap') click(root, '[data-action=close-recap]');
  if (scene() !== 'moment') click(root, '[data-action=start-week]');
  return root;
}

/** The habit changes a strategy's plan commands make, keyed as the page's habit controls are. */
const habitKeys = (commands: Command[]) => commands.flatMap((c) => {
  if (c.kind !== 'plan') return [];
  const h = c.command as { habit: string; value: string; managerId?: string };
  return [{ key: h.managerId ? `${h.habit}:${h.managerId}` : h.habit, value: h.value }];
});

type Shown = { id: string; title: string; text: string; choices: { id: string; label: string }[]; kind?: string } & Record<string, unknown>;
/** The moment as the balance harness hands it to a strategy (its momentOf), from the level's own view. */
const asSeen = (m: Shown, fields: string[]) => structuredClone({ id: m.id, source: 'level' as const, title: m.title, text: m.text, choices: m.choices, kind: m.kind, ...Object.fromEntries(fields.filter((f) => m[f] !== undefined).map((f) => [f, m[f]])) });

describe('the sound player reading the director’s page', () => {
  // @spec PLAY-RUN-009
  it('makes each choice, and sets each habit, as the balance harness’s director sound practice does from the game', () => {
    let checked = 0;
    for (const seed of [3, 4, 5]) {
      for (const late of [false, true]) {
        const run = structuredClone(startAt(seed, DIRECTOR));
        // late work brings asks for heads and groups in trouble; nearly finished work brings bets
        for (const p of Object.values(run.sim.projects)) {
          if (p.status !== 'active') continue;
          if (late) p.deadlineWeek = run.sim.week - 1;
          else p.progress = p.scope - 1;
        }
        const begun = directorLevel.beginWeek({ ...(run.level as DirectorState), moments: [] }, run.sim);
        const view = directorView(begun, run.sim);
        const seen = { quarter: 1, view, reviews: [] };
        for (const m of view.moments) {
          const root = shown(run, begun, m.id, DIRECTOR);
          const fromPage = pageSound('director', root);
          const moment = asSeen(m as unknown as Shown, ['offers', 'fit', 'champions', 'leads', 'asks', 'personId']);
          expect(fromPage.choice, `seed ${seed}, ${m.title}`).toBe(directorSound.choose(seen as never, moment as never));
          expect(fromPage.habits, `seed ${seed}, habits`).toEqual(habitKeys(directorSound.habits!(seen as never)));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('the sound player reading the VP’s page', () => {
  // @spec PLAY-RUN-010
  it('makes each choice, and sets each habit, as the balance harness’s VP sound practice does from the game', () => {
    let checked = 0;
    for (const seed of [4, 5, 6]) {
      for (const late of [false, true]) {
        const run = structuredClone(startAt(seed, VP));
        if (late) for (const p of Object.values(run.sim.projects)) if (p.status === 'active') p.deadlineWeek = run.sim.week - 1;
        const begun = vpLevel.beginWeek({ ...(run.level as VpState), moments: [] }, run.sim);
        const view = vpView(begun, run.sim);
        const seen = { quarter: 1, view, reviews: [] };
        for (const m of view.moments) {
          const root = shown(run, begun, m.id, VP);
          const fromPage = pageSound('vp', root);
          const moment = asSeen(m as unknown as Shown, ['divisionId', 'personId', 'otherId', 'heads', 'asks', 'champion', 'fit', 'leads', 'voices', 'lend']);
          expect(fromPage.choice, `seed ${seed}, ${m.title}`).toBe(vpSound.choose(seen as never, moment as never));
          expect(fromPage.habits, `seed ${seed}, habits`).toEqual(habitKeys(vpSound.habits!(seen as never)));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('the sound player reading the senior manager’s page', () => {
  // @spec PLAY-RUN-006
  it('makes each choice, calibration included, as the balance harness’s senior manager sound practice does from the game', () => {
    let checked = 0;
    let calibrations = 0;
    for (const seed of [6, 7, 8]) {
      for (const busy of [false, true]) {
        const run = structuredClone(startAt(seed, SENIOR));
        const l = run.level as SeniorState;
        if (busy) for (const t of l.teamIds) run.sim.teams[t]!.aggregate!.stress = 80;
        const begun = seniorManagerLevel.beginWeek({ ...l, moments: [] }, run.sim);
        const view = seniorView(begun, run.sim);
        const seen = { month: 1, view, reviews: [] };
        for (const m of view.moments) {
          const root = shown(run, begun, m.id, SENIOR);
          const fromPage = pageSound('senior', root);
          const moment = asSeen(m as unknown as Shown, ['calibration', 'curve', 'teamId']);
          expect(fromPage.choice, `seed ${seed}, ${m.title}`).toBe(seniorSound.choose(seen as never, moment as never));
          expect(fromPage.habits).toEqual(habitKeys(seniorSound.habits!(seen as never)));
          checked++;
        }
      }
      // calibration, which comes at the level's sixth month
      let run = startAt(seed, SENIOR);
      run = endWeeks(run, 5, SENIOR);
      const cal = (run.level as SeniorState).moments.find((m) => m.kind === 'calibration');
      if (!cal) continue;
      for (let open = run.week.find((m) => m.status === 'open'); open && open.id !== cal.id; open = run.week.find((m) => m.status === 'open')) run = step(run, { kind: 'wait' }, SENIOR);
      if (run.week.find((m) => m.status === 'open')?.id !== cal.id) continue;
      const level = run.level as SeniorState;
      const m = seniorView(level, run.sim).moments.find((x) => x.id === cal.id)!;
      const root = shown(run, level, cal.id, SENIOR);
      const moment = asSeen(m as unknown as Shown, ['calibration', 'curve', 'teamId']);
      // a case the manager's words don't explain is one the page can't order, so only voiced cases are compared
      const voiced = ((moment as { calibration?: { case?: { voice: string } }[] }).calibration ?? []).every((c) => !c.case || c.case.voice);
      if (!voiced) continue;
      expect(pageSound('senior', root).choice, `seed ${seed}, calibration`).toBe(seniorSound.choose({ month: 6, view: seniorView(level, run.sim), reviews: [] }, moment as never));
      calibrations++;
    }
    expect(checked).toBeGreaterThan(5);
    expect(calibrations, 'calibration compared on at least one seed').toBeGreaterThan(0);
  });
});
