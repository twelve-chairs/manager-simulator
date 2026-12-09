import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RECALL_WEEKS, UPPER_CALLBACKS, recallUpper } from '../../src/levels/org';
import { endQuarter as endDirector } from '../../src/levels/director/quarter';
import { endQuarter as endVp } from '../../src/levels/vp';
import { CALLBACKS } from '../../src/levels/line-manager';
import { endMonth } from '../../src/levels/senior-manager';
import { realContent } from '../balance/harness';
import { senior } from './senior-manager/fixtures';
import type { SimState } from '../../src/sim';
import { director } from './director/fixtures';
import { vp } from './vp/fixtures';

const NOTE = 'Gave the conference keynote';
const remember = (sim: SimState, id: string, week: number, note = NOTE): SimState => {
  const s = structuredClone(sim);
  s.people[id]!.history.push({ week, cause: { kind: 'rule', ruleId: 'test' }, note });
  return s;
};
const at = (sim: SimState, week: number) => ({ ...sim, week });

describe('a memory brought up in a director’s or a VP’s recap', () => {
  // @spec DIR-RECAP-011
  it('is the most recent the table holds, from before the quarter and within a year, once each, from someone still here', () => {
    const { level, sim } = director(2);
    const [a, b] = level.groupIds.map((g) => { const l = sim.teams[g]!.leader; return l?.kind === 'person' ? l.id : ''; }) as [string, string];
    const start = level.startWeek;
    const now = at(remember(remember(sim, a, start), b, start + 13, 'Sponsored the accessibility guild'), start + 26);
    const state = { startWeek: start, calledBack: [] as string[] };
    expect(recallUpper(state, now)).toEqual({ personId: b, text: UPPER_CALLBACKS['Sponsored the accessibility guild']!.replaceAll('{name}', sim.people[b]!.name) });
    expect(recallUpper(state, now)?.personId).toBe(a);
    expect(recallUpper(state, now)).toBeNull();
    const fresh = () => ({ startWeek: start });
    expect(recallUpper(fresh(), at(remember(sim, a, start + 26), start + 26)), 'this quarter’s own').toBeNull();
    expect(recallUpper(fresh(), at(remember(sim, a, start), start + RECALL_WEEKS + 1)), 'too long ago').toBeNull();
    expect(recallUpper(fresh(), at(remember(sim, a, start - 1), start + 13)), 'before the level').toBeNull();
    expect(recallUpper(fresh(), at(remember(sim, a, start, 'Took on a design review'), start + 13)), 'not in the table').toBeNull();
    const gone = at(remember(sim, a, start), start + 13);
    gone.people[a]!.status = 'departed';
    expect(recallUpper(fresh(), gone)).toBeNull();
  });

  // @spec DIR-RECAP-011, VP-RECAP-008
  it('is reported by each level’s recap and not again', () => {
    const d = director(2);
    const lead = d.sim.teams[d.level.groupIds[0]!]!.leader;
    if (lead?.kind !== 'person') throw new Error('a led group');
    const now = at(remember(d.sim, lead.id, d.level.startWeek), d.level.startWeek + 13);
    const ended = endDirector({ ...d.level, quarterStart: null }, now);
    if (!ended.ok) throw new Error(ended.error);
    expect(ended.recap.changes.recalled?.personId).toBe(lead.id);
    const again = endDirector({ ...ended.level, quarterStart: null }, at(ended.sim, now.week + 13));
    expect(again.ok && again.recap.changes.recalled).toBeUndefined();
    const v = vp(3);
    const ceo = at(remember(v.sim, v.level.ceoId, v.level.startWeek, 'Had no demo from your function for the board'), v.level.startWeek + 13);
    const e = endVp({ ...v.level, quarterStart: null }, ceo);
    expect(e.ok && e.recap.changes.recalled?.text).toContain('nothing to show');
  });

  // @spec DIR-RECAP-011
  it('holds lines only for memories its situations record, each naming the person', () => {
    const dir = new URL('../../content/situations/', import.meta.url);
    const content = readdirSync(dir).filter((f) => /^(senior|director|vp)-/.test(f)).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
    for (const [note, text] of Object.entries(UPPER_CALLBACKS)) {
      expect(text, note).toContain('{name}');
      expect(['\n', ' }'].some((end) => content.includes(`historyNote: ${note}${end}`)) || content.includes(`historyNote: "${note}"`), note).toBe(true);
    }
  });

  // @spec SENIOR-RECAP-015
  it('is reported by the senior manager’s recap, from before the month, and not again', () => {
    const { level, sim } = senior(2);
    const manager = Object.values(sim.people).find((p) => p.role === 'manager' && p.status === 'active')!;
    const note = 'Watched you take the thanks for their team\'s project';
    const now = at(remember(sim, manager.id, level.startWeek, note), level.startWeek + 4);
    const ended = endMonth({ ...level, moments: [] }, now);
    if (!ended.ok) throw new Error(ended.error);
    const recap = ended.recap as { changes: { recalled?: { personId: string; text: string } } };
    expect(recap.changes.recalled).toEqual({ personId: manager.id, text: UPPER_CALLBACKS[note]!.replaceAll('{name}', manager.name) });
    const again = endMonth({ ...ended.level, moments: [] }, at(ended.sim, now.week + 4));
    expect(again.ok && (again.recap as typeof recap).changes.recalled).toBeUndefined();
    const fresh = endMonth({ ...level, moments: [] }, at(remember(sim, manager.id, level.startWeek - 1, note), level.startWeek + 4));
    expect(fresh.ok && (fresh.recap as typeof recap).changes.recalled, 'before the level').toBeUndefined();
  });
});

describe('the callback tables', () => {
  const notesOf = (level: string) => new Set(realContent().filter((s) => s.levels.includes(level)).flatMap((s) => s.choices.flatMap((c) => c.outcomes.flatMap((o) => o.effects.flatMap((e) => ('historyNote' in e && e.historyNote ? [e.historyNote] : []))))));
  const missing = (table: Readonly<Record<string, string>>, level: string) => [...notesOf(level)].filter((n) => !Object.hasOwn(table, n));

  // @spec LINE-WORK-022
  it('hold a line for every memory the line manager’s written situations record, each naming the person', () => {
    expect(missing(CALLBACKS, 'line-manager')).toEqual([]);
    for (const [note, text] of Object.entries(CALLBACKS)) expect(text, note).toContain('{name}');
  });

  // @spec SENIOR-RECAP-016
  it('hold a line for every memory the senior manager’s written situations record', () => {
    expect(missing(UPPER_CALLBACKS, 'senior-manager')).toEqual([]);
  });

  // @spec DIR-RECAP-020
  it('hold a line for every memory the director’s written situations record', () => {
    expect(missing(UPPER_CALLBACKS, 'director')).toEqual([]);
  });

  // @spec VP-RECAP-014
  it('hold a line for every memory the VP’s written situations record', () => {
    expect(missing(UPPER_CALLBACKS, 'vp')).toEqual([]);
  });
});
