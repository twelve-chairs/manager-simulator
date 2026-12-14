/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { startRun } from '../../src/levels/line-manager';
import type { SimState } from '../../src/sim';
import { createEngine, resolveChoice, selectSituations, type Situation } from '../../src/situations';
import { realContent } from '../balance/harness';
import { director } from '../levels/director/fixtures';
import { engineers, projects } from '../levels/line-manager/fixtures';
import { senior } from '../levels/senior-manager/fixtures';
import { vp } from '../levels/vp/fixtures';

/** A calm line manager's team at week 30, every project on track with time to spare. */
function calmTeam(): SimState {
  const sim = structuredClone(startRun(1).sim);
  sim.week = 30;
  Object.assign(sim.player, { stress: 30, reputation: 60 });
  for (const id of engineers(sim)) Object.assign(sim.people[id]!, { stress: 25, motivation: 65, trust: 70 });
  for (const id of projects(sim)) Object.assign(sim.projects[id]!, { risk: 20, techDebt: 30, startWeek: 20, deadlineWeek: 50, progress: Math.ceil(sim.projects[id]!.scope * 0.6) });
  return sim;
}

/** The same simulation some weeks on, its projects' plans moved with the clock. */
function weeksOn(sim: SimState, weeks: number): SimState {
  const next = structuredClone(sim);
  next.week += weeks;
  for (const p of Object.values(next.projects)) {
    p.startWeek += weeks;
    p.deadlineWeek += weeks;
  }
  return next;
}

const CASES: { level: string; first: string; sim: () => SimState; skip?: string[] }[] = [
  { level: 'line-manager', first: 'calm-training', sim: calmTeam },
  // Approving it quietly is followed by the precedent it set instead.
  { level: 'line-manager', first: 'expense-outside-policy', sim: calmTeam, skip: ['approve-quietly'] },
  { level: 'line-manager', first: 'calm-tool', sim: calmTeam },
  { level: 'line-manager', first: 'calm-customer-visit', sim: calmTeam },
  { level: 'senior-manager', first: 'senior-calm-intern', sim: () => ({ ...structuredClone(senior(2).sim), week: 30 }) },
  { level: 'director', first: 'director-flat-all-hands', sim: () => ({ ...structuredClone(director(2).sim), week: 30 }) },
  { level: 'director', first: 'director-open-plan-move', sim: () => ({ ...structuredClone(director(2).sim), week: 30 }) },
  { level: 'director', first: 'director-staff-meeting-leak', sim: () => ({ ...structuredClone(director(2).sim), week: 30 }) },
  { level: 'vp', first: 'vp-keynote', sim: () => ({ ...structuredClone(vp(1).sim), week: 30 }) },
];

const people = (s: Situation, bindings: Record<string, string>, first: Situation) =>
  s.roles.filter((r) => r.kind === 'person' && first.roles.some((f) => f.name === r.name && f.kind === 'person')).map((r) => [r.name, bindings[r.name]]);

describe('small choices that come back', () => {
  // @spec LINE-MOMENT-015, SENIOR-MOMENT-043, DIR-MOMENT-019, VP-MOMENT-009
  it('follows each with a scene a quarter on, once, about the same people, whose every choice turns on what was chosen the first time', () => {
    const content = realContent();
    for (const c of CASES) {
      const first = content.find((s) => s.id === c.first)!;
      const later = content.find((s) => s.id === `${c.first}-later`);
      expect(later, `${c.first} has a follow-up`).toBeDefined();
      expect(later!.once, `${c.first}-later is once a run`).toBe(true);
      expect(later!.levels).toEqual(first.levels);
      // For each choice of the follow-up, the outcome it gave after each first choice.
      const outcomes: Record<string, Set<string>> = Object.fromEntries(later!.choices.map((x) => [x.id, new Set<string>()]));
      for (const choice of first.choices) {
        const sim = c.sim();
        const shown = selectSituations(createEngine(1), sim, [first], c.level, 1, {}, 0);
        const p = shown.presented[0]!;
        expect(p, `${c.first} is shown`).toBeDefined();
        const resolved = resolveChoice(shown.engine, sim, content, p.id, choice.id);
        if (resolved.kind !== 'resolved') throw new Error(`${c.first}: ${choice.id} did not resolve`);
        const offer = (weeks: number) => selectSituations(resolved.engine, weeksOn(resolved.sim, weeks), [later!], c.level, 1, {}, 0);
        expect(offer(12).presented, `${c.first}-later 12 weeks on, after ${choice.id}`).toEqual([]);
        const back = offer(13);
        if (c.skip?.includes(choice.id)) {
          expect(back.presented, `${c.first}-later after ${choice.id}`).toEqual([]);
          continue;
        }
        expect(back.presented, `${c.first}-later a quarter on, after ${choice.id}`).toHaveLength(1);
        const q = back.presented[0]!;
        // The people both scenes name are the same people.
        for (const [role, id] of people(later!, q.bindings, first)) expect(id, `${c.first}-later's ${role}, after ${choice.id}`).toBe(p.bindings[role!]);
        for (const x of later!.choices) {
          const r = resolveChoice(back.engine, weeksOn(resolved.sim, 13), content, q.id, x.id);
          if (r.kind !== 'resolved') throw new Error(`${c.first}-later: ${x.id} after ${choice.id} did not resolve`);
          outcomes[x.id]!.add(r.debrief.outcomeId!);
        }
      }
      for (const [x, seen] of Object.entries(outcomes)) expect(seen.size, `${c.first}-later: ${x} turns on the first choice`).toBeGreaterThan(1);
      // Where the first was never shown, there is no follow-up.
      expect(selectSituations(createEngine(1), weeksOn(c.sim(), 13), [later!], c.level, 1, {}, 0).presented, `${c.first}-later without ${c.first}`).toEqual([]);
    }
  });
});

describe('a status reported green', () => {
  /** The team with its projects behind: little done, most of the time gone. */
  function behind(): SimState {
    const sim = calmTeam();
    for (const id of projects(sim)) Object.assign(sim.projects[id]!, { startWeek: sim.week - 20, deadlineWeek: sim.week + 4, progress: 1 });
    return sim;
  }
  const content = realContent();
  const first = content.find((s) => s.id === 'status-update')!;
  const later = content.find((s) => s.id === 'status-update-green-later')!;
  const answer = (sim: SimState, choice: string) => {
    const shown = selectSituations(createEngine(1), sim, [first], 'line-manager', 1, {}, 0);
    const p = shown.presented[0]!;
    const r = resolveChoice(shown.engine, sim, content, p.id, choice);
    if (r.kind !== 'resolved') throw new Error(`${choice} did not resolve`);
    return { engineer: p.bindings.engineer!, engine: r.engine, sim: r.sim };
  };

  // @spec LINE-MOMENT-016
  it('comes out while the team is still behind, about the engineer asked to make it true, and not for an amber', () => {
    const green = answer(behind(), 'report-green');
    expect(green.sim.people[green.engineer]!.history.at(-1)!.note).toBe('Was asked to make a green status true');
    const back = selectSituations(green.engine, weeksOn(green.sim, 13), [later], 'line-manager', 1, {}, 0);
    expect(back.presented).toHaveLength(1);
    expect(back.presented[0]!.bindings.engineer).toBe(green.engineer);
    // Caught up, the bet paid off: nothing comes out.
    const caughtUp = weeksOn(green.sim, 13);
    for (const id of projects(caughtUp)) caughtUp.projects[id]!.progress = caughtUp.projects[id]!.scope - 1;
    expect(selectSituations(green.engine, caughtUp, [later], 'line-manager', 1, {}, 0).presented).toEqual([]);
    // Half a year on, the green is forgotten.
    expect(selectSituations(green.engine, weeksOn(green.sim, 27), [later], 'line-manager', 1, {}, 0).presented).toEqual([]);
    // Once it has come out, not again for that engineer within half a year.
    const q = back.presented[0]!;
    const owned = resolveChoice(back.engine, weeksOn(green.sim, 13), content, q.id, 'own-it');
    if (owned.kind !== 'resolved') throw new Error('own-it did not resolve');
    expect(selectSituations(owned.engine, weeksOn(owned.sim, 13), [later], 'line-manager', 1, {}, 0).presented.filter((x) => x.bindings.engineer === green.engineer)).toEqual([]);
    const amber = answer(behind(), 'amber');
    expect(amber.sim.people[amber.engineer]!.history.at(-1)!.note).toBe("Got leadership's help with a blocker");
    expect(selectSituations(amber.engine, weeksOn(amber.sim, 13), [later], 'line-manager', 1, {}, 0).presented).toEqual([]);
  });
});
