import { applyLogged, rule } from '../org';
import type { Effect, SimState } from '../../sim';
import { quarterOf } from './core';
import { priorityOutcome } from './leads';
import { VP_TUNING as T } from './tuning';
import type { VpState } from './types';
import { vpView } from './view';

const value = (kind: 'person', id: string, field: string, amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind, id }, field, amount, cause: rule(ruleId) });
const reputation = (amount: number, ruleId: string): Effect => ({ type: 'value', target: { kind: 'player' }, field: 'reputation', amount, cause: rule(ruleId) });

/** The company priority lands by its deadline, or fails when overdue, cancelled or leaderless two quarter ends running. */
// @spec VP-PRIO-004
function priorityEffects(s: VpState, sim: SimState, played: number): Effect[] {
  const pr = s.priority;
  if (!pr) return [];
  const p = sim.projects[pr.projectId];
  const landed = p?.status === 'completed' && (s.completions[pr.projectId] ?? sim.week) <= p.deadlineWeek;
  const failed = !p || p.status === 'cancelled' || (p.status === 'completed' && !landed) || (p.status === 'active' && sim.week > p.deadlineWeek) || (s.leaderlessEnds[pr.divisionId] ?? 0) >= 2;
  if (!landed && !failed) return [];
  const out = priorityOutcome(s, sim, landed);
  s.priorityResults.push({ week: played, projectId: pr.projectId, landed, ...(out.leadId && { leadId: out.leadId }), ...(!landed && p?.status === 'completed' && { late: true as const }) });
  s.priority = null;
  const sign = landed ? 1 : -1;
  const effects = [...out.effects, reputation(sign * pr.stake, 'vp.priority'), value('person', s.ceoId, 'trust', sign * pr.stake, 'vp.priority')];
  if (failed && p?.status === 'active') effects.push({ type: 'cancelProject', projectId: p.id, cause: rule('vp.priority') });
  return effects;
}

/** Once the year's last quarter has played, asking for more than the plan needed costs if a priority of that year failed. */
// @spec VP-BUDGET-003
function askedMoreFound(s: VpState, sim: SimState, played: number): Effect[] {
  const q = quarterOf(s, { ...sim, week: played });
  if (!s.year?.askedMore || q % T.quartersPerYear !== 0) return [];
  const from = s.startWeek + (s.year.quarter - 1) * T.weeksPerQuarter;
  if (!s.priorityResults.some((r) => r.week >= from && !r.landed)) return [];
  const p = T.planning;
  return [
    { type: 'value', target: { kind: 'person', id: s.ceoId }, field: 'trust', amount: -p.missedTrust, cause: rule('vp.planning'), historyNote: 'Remembered you asked for more than you delivered' },
    reputation(-p.missedReputation, 'vp.planning'),
  ];
}

/**
 * Settles the company priority as the quarter just played left it, before a review reads it and before the next half
 * names another: a quarter later, the review it was for would not count it, and the half after would have none.
 */
// @spec VP-PRIO-004, VP-BUDGET-003
export function settlePriority(s: VpState, sim: SimState): SimState {
  const played = sim.week - T.weeksPerQuarter;
  const settled = applyLogged(sim, priorityEffects(s, sim, played), [], 'after the quarter');
  return applyLogged(settled, askedMoreFound(s, settled, played), [], 'after the quarter');
}

/** The company priority's result in the quarter just played, in words. */
// @spec VP-RECAP-009
export function priorityLastQuarter(s: VpState, sim: SimState): string[] {
  return s.priorityResults
    .filter((r) => r.week === sim.week - T.weeksPerQuarter)
    .map((r) => {
      const what = r.landed ? 'landed' : r.late ? 'shipped too late to land' : 'failed';
      const lead = r.leadId ? sim.people[r.leadId] : undefined;
      return `${sim.projects[r.projectId]?.name ?? 'The company priority'} ${what}${lead ? ` under ${lead.name}` : ''}: your standing and your CEO’s trust ${r.landed ? 'rise' : 'fall'}`;
    });
}

/**
 * The company priority behind or overdue as the quarter's advance left it, unless it came out this quarter: told as the
 * quarter ended, before it was played, a priority that caught up or finished read as behind beside its own card.
 */
// @spec VP-RECAP-017
export function priorityBehind(s: VpState, sim: SimState): string[] {
  if (priorityLastQuarter(s, sim).length) return [];
  const p = vpView(s, sim).plan.priority;
  if (!p || p.schedule === 'onSchedule' || sim.projects[p.projectId]?.status === 'completed') return [];
  return [`${p.name}${p.lead ? `, which ${p.lead} leads,` : ''} is ${p.schedule === 'overdue' ? 'overdue' : 'behind'}`];
}
