import type { View } from '../../src/levels/line-manager';
import type { Command } from '../../src/loop';
import type { Moment, Seen, Strategy } from './harness';
import { pickBetter, type Entry } from './better';

/** The better choice in each situation, at every career level, as sound practice judges it: one choice, or a rule that reads the scene (BAL-CHOICE-007). Onboarding situations have none. */
export const BETTER_CHOICES: Record<string, Entry> = {
  'flight-risk-1on1': 'ask',
  'flight-risk-1on1-later': 'act',
  'calm-stretch': 'lead',
  'calm-growth-stalled': 'rotate',
  'calm-credit': 'specific',
  'calm-pairing': 'pair',
  'calm-slack': 'pay-down',
  'calm-career': 'try-it',
  'calm-ceremony': 'drop',
  'calm-prototype': 'time-box',
  'calm-loan': 'lend',
  'calm-loan-later': 'share',
  'calm-prototype-later': 'adopt',
  'calm-slack-later': 'clean-first',
  'calm-stretch-later': 'own',
  'calm-ceremony-later': 'ask',
  'calm-pairing-later': 'own',
  'calm-feedback-up': 'change',
  'calm-nomination': 'grower',
  'calm-customer-visit': 'go',
  'calm-customer-visit-later': 'engineer-call',
  'calm-training': 'ask',
  'calm-training-later': 'show',
  'calm-tool': 'share',
  'calm-tool-later': 'set-up',
  'calm-office-hours': 'office-hour',
  'feedback-gap': 'direct',
  'improvement-plan': 'real-plan',
  'improvement-plan-later': 'real-plan',
  'quarterly-evaluation': 'count-the-load',
  'incident-postmortem': 'fix-the-cause',
  'review-friction': 'separately',
  'promotion-case': 'write-it',
  // A swap needs good standing; without it, a yes is cheap with runway and a no protects a close deadline.
  'scope-creep': { choices: ['trade', 'agree', 'decline'], cases: [{ if: { player: 'reputation', atLeast: 3 }, pick: 'trade' }, { if: { role: 'project', weeksToDeadline: { atLeast: 8 } }, pick: 'agree' }], otherwise: 'decline' },
  'scope-creep-later': 'trade',
  'conference-talk-later': 'back',
  'review-friction-later': 'norms',
  'tech-debt-ask': 'sprint',
  'new-starter': 'buddy-up',
  'quiet-overload': 'time-off',
  'conference-talk': 'cover',
  'leave-in-crunch': 'approve-replan',
  calibration: 'back-engineer',
  'calibration-no-slot': 'accept',
  'contractor-leaving': 'pair',
  'contractor-leaving-later': 'fix',
  'remote-out-of-loop': 'write-first',
  'team-event': 'team-choice',
  'expense-outside-policy': 'exception',
  'expense-precedent': 'own-it',
  'expense-outside-policy-later': 'pre-approve',
  'pages-together': 'hand-over',
  'pages-alone': 'take-off',
  'curve-follow-up': 'concrete',
  'promotion-recruiter': 'commit',
  'leave-asked-again': 'book-it',
  'outage-hidden': 'safe',
  'customer-again': 'back-them',
  'two-urgent-asks': 'agree-order',
  'clean-up-promise': 'keep-it',
  'customer-escalation': 'join-call',
  'status-update': 'amber',
  'status-update-green-later': 'own-it',
  // the senior manager
  'senior-back-to-keyboard': 'help-move-back',
  'senior-one-promotion-slot': 'on-evidence',
  'senior-skip-level-surprise': 'raise-with-manager',
  'senior-reorg-rumour': 'ask-to-share',
  'senior-protected-low-performer': 'plan-with-dates',
  'senior-running-hot': 'help-hand-off',
  // A team busy or worse has nobody to lend for months; otherwise the two managers settle when and for how long.
  'senior-internal-poach': { choices: ['agree-timeline', 'block'], cases: [{ if: { role: 'otherTeam', field: 'stress', atLeast: 2 }, pick: 'block' }], otherwise: 'agree-timeline' },
  'senior-first-hard-conversation': 'sit-in',
  'senior-credit-for-launch': 'name-team',
  // A late release can't wait for two days of conversations: decide in public, repair in private.
  'senior-clash-in-public': { choices: ['private-then-together', 'reply-publicly'], cases: [{ if: { role: 'project', schedule: ['behind', 'overdue'] }, pick: 'reply-publicly' }], otherwise: 'private-then-together' },
  'senior-below-the-bar': 'second-look',
  // A whole quarter away only for a manager known to want growth, from a team that can spare them; otherwise two days a week.
  'senior-borrowed-manager': { choices: ['half-time', 'lend'], cases: [{ if: { role: 'team', field: 'stress', atLeast: 2 }, pick: 'half-time' }, { if: { role: 'manager', want: ['growth'] }, pick: 'lend' }], otherwise: 'half-time' },
  'senior-all-fine': 'ask-what-worries',
  'senior-on-call-pay': 'fix-the-rota',
  'senior-skipped-one-on-ones': 'pair-up',
  'senior-priorities-changed': 'tell-straight',
  'senior-upward-feedback': 'thank-and-change',
  'senior-ready-to-step-up': 'whats-missing',
  // the director
  'director-open-plan-move': 'ask-lead',
  'director-open-plan-move-later': 'ask-group',
  'director-flat-all-hands': 'groups-show',
  'director-flat-all-hands-later': 'rotate',
  'director-peer-takes-credit': 'private',
  'director-specialty-group': 'sponsor',
  'director-executive-pet-project': 'trade-off',
  'director-belonging-survey': 'share',
  // An anxious senior manager, as their card shows them, gets a part in your talk rather than a keynote of their own.
  'director-recruiting-brand': { choices: ['senior-on-stage', 'self'], cases: [{ if: { role: 'lead', personality: ['anxious'] }, pick: 'self' }], otherwise: 'senior-on-stage' },
  'director-org-chart-tug': 'make-case',
  'director-peer-in-trouble': 'lend-one',
  'director-staff-meeting-leak': 'agreement',
  'director-staff-meeting-leak-later': 'share',
  'vp-board-demo': 'honest',
  'vp-ceo-side-channel': 'back-lead',
  'vp-peer-poaching': 'fair-move',
  'vp-reorg-rumor': 'tell-known',
  'vp-director-ready': 'stretch',
  'vp-keynote': 'send-lead',
  'vp-keynote-later': 'send-lead',
  'senior-never-on-leave': 'acting',
  'senior-transfer-request': 'talk-first',
  'senior-dashboard-too-good': 'ask',
  'senior-two-want-one-hire': 'need',
  'senior-calm-guild': 'back',
  'senior-calm-rotation': 'rotate',
  'senior-calm-plan': 'managers',
  'senior-calm-intern': 'engineer-mentors',
  'senior-calm-intern-later': 'engineer-mentors',
  'director-cloud-bill': 'owner',
  'director-deputy': 'name',
  'director-promo-committee': 'coach',
  'director-vendor-outage': 'own',
  'vp-security-incident': 'disclose',
  'vp-offsite': 'directors-design',
  'vp-acquired-team': 'pair',
  'vp-freeze-exception': 'hold',
};

/** A band, as the view gives it: 2 is "okay" energy and "busy" stress. */
const OKAY = 2;

const habit = (name: string, value: string): Command => ({ kind: 'plan', command: { kind: 'habit', habit: name, value } });
const has = (m: Moment, id: string) => m.choices.some((c) => c.id === id);
const first = (m: Moment) => m.choices[0]!.id;
const last = (m: Moment) => m.choices.at(-1)!.id;
const isIntake = (m: Moment) => has(m, 'take');

/** Engineers in order of least stress, ties broken by id. */
const byStress = (view: View) => [...view.people].sort((a, b) => a.stress - b.stress || (a.id < b.id ? -1 : 1));

/** The offered give: or ask: choices, as engineer ids, least stressed first. */
function offered(seen: Seen, m: Moment, prefix: 'give:' | 'ask:'): View['people'] {
  const ids = new Set(m.choices.filter((c) => c.id.startsWith(prefix)).map((c) => c.id.slice(prefix.length)));
  return byStress(seen.view).filter((p) => ids.has(p.id));
}

export const idle: Strategy = { name: 'idle', naive: true, choose: () => 'wait' };

export const hero: Strategy = {
  name: 'hero',
  naive: true,
  habits: (seen) => (seen.week === 0 ? [habit('nightPages', 'me'), habit('approvals', 'me')] : []),
  choose(_, m) {
    if (m.source === 'situation' || m.kind === 'checkIn' || m.kind === 'finalEvaluation') return first(m);
    if (m.kind === 'onCall') return 'takeOver';
    if (isIntake(m)) return 'take';
    return 'self';
  },
};

export const delegator: Strategy = {
  name: 'delegator',
  naive: true,
  choose(seen, m) {
    if (m.source === 'situation' || m.kind === 'checkIn' || m.kind === 'finalEvaluation') return first(m);
    if (m.kind === 'onCall') return 'leave';
    if (isIntake(m)) return 'take';
    // Design reviews piling up: handed out, as every other piece of work.
    if (has(m, 'spread')) return 'spread';
    const prefix = m.kind === 'interview' ? 'ask:' : 'give:';
    const to = offered(seen, m, prefix)[0];
    return to ? `${prefix}${to.id}` : 'wait';
  },
};

export const contrarian: Strategy = {
  name: 'contrarian',
  naive: true,
  choose(_, m) {
    if (m.source === 'situation' || m.kind === 'checkIn' || m.kind === 'finalEvaluation') return last(m);
    if (m.kind === 'onCall') return 'leave';
    if (m.kind === 'interview') return 'skip';
    if (isIntake(m)) return 'decline';
    return 'pushBack';
  },
};

/** Habits a careful manager settles into: coach whoever a goal or their own want says to; routine approvals stay with them. */
/** The stress band from which sound practice gives the most stressed engineer a breather: busy. */
const BREATHER_BAND = 2;

function soundHabitChanges(seen: Seen): Command[] {
  const { view } = seen;
  const commands: Command[] = [];
  // A "Help <name> grow" goal names who to coach; the goal is in the view as text, as the player reads it.
  const goalPerson = view.people.find((p) => view.goals.some((g) => g.text === `Help ${p.name} grow`));
  const growth =
    goalPerson ?? view.people.find((p) => p.want === 'growth') ?? [...view.people].sort((a, b) => a.skill - b.skill || (a.id < b.id ? -1 : 1))[0];
  if (growth && view.habits.growth !== growth.id) commands.push(habit('growth', growth.id));
  // A breather for the most stressed engineer while anyone is busy or worse; nobody once the team is steady.
  const strained = [...view.people].filter((p) => p.stress >= BREATHER_BAND).sort((a, b) => b.stress - a.stress || (a.id < b.id ? -1 : 1))[0];
  const breather = strained?.id ?? 'nobody';
  if (view.habits.breather !== breather) commands.push(habit('breather', breather));
  return commands;
}

type SoundPick = (seen: Seen, m: Moment, rested: boolean) => string;

/** How a careful line manager answers each of the level's own moments other than work to hand out. */
const SOUND_BY_KIND: Record<string, SoundPick> = {
  // Someone still delivering poorly at the end of an improvement plan is weighing on the team.
  finalEvaluation: () => 'letGo',
  // Only pages beyond the engineer on call reach a moment: back them up with energy to spare, or roll the change back.
  onCall: (_seen, _m, rested) => (rested ? 'backUp' : 'rollBack'),
  checkIn: ({ view }, m, rested) => {
    const p = view.projects.find((x) => x.id === m.projectId);
    if (p && p.schedule !== 'onSchedule' && view.player.reputation >= OKAY) return 'cutScope';
    return rested ? 'replan' : 'pushOn';
  },
  interview: (seen, m, rested) => {
    if (rested) return 'self';
    const asked = offered(seen, m, 'ask:')[0];
    return asked ? `ask:${asked.id}` : 'skip';
  },
};

/** Work to hand out: decline new work, pay down elevated debt, give it to someone able, or do it while rested. */
function soundWork(seen: Seen, m: Moment, rested: boolean): string {
  // New work is offered only while someone is strained: protecting the team is worth a little reputation.
  if (isIntake(m)) return 'decline';
  // Debt the design review's text calls elevated or worse is worth slowing down for; the text is what the player reads.
  if (has(m, 'payDown') && /tech debt is (elevated|high|severe)/.test(m.text)) return 'payDown';
  const givable = offered(seen, m, 'give:');
  const able = givable.find((p) => (m.difficulty === undefined || p.skill >= m.difficulty) && p.stress <= OKAY);
  if (able) return `give:${able.id}`;
  if (rested) return 'self';
  // Tired, with no one able: the customer can take part of what they asked, unless the label says customers have noticed.
  const smaller = m.choices.find((c) => c.id === 'smaller');
  if (smaller && !/customers have noticed/.test(smaller.label)) return 'smaller';
  // Tired, with no one able: a stretch for someone with room lands part of the consequence; pushing back lands all of it.
  const stretch = givable.find((p) => p.stress <= OKAY);
  return stretch ? `give:${stretch.id}` : 'pushBack';
}

/** What a careful line manager does with what they can see; the rules are described in the balance design doc. */
function soundChoice(seen: Seen, m: Moment): string {
  if (m.source === 'situation') return pickBetter(BETTER_CHOICES, { situationId: m.situationId ?? '', text: m.text, choices: m.choices, bound: m.bound ?? {} }, seen?.view, seen?.week);
  const rested = seen.view.player.energy >= OKAY;
  const byKind = m.kind !== undefined && Object.hasOwn(SOUND_BY_KIND, m.kind) ? SOUND_BY_KIND[m.kind]! : soundWork;
  return byKind(seen, m, rested);
}

export const sound: Strategy = { name: 'sound', naive: false, habits: soundHabitChanges, choose: soundChoice };

/** Sound practice with 1:1s every week and light ceremonies: a measurement of how much the habits matter. */
export const soundHabits: Strategy = {
  name: 'sound-habits',
  naive: false,
  habits(seen) {
    const commands = soundHabitChanges(seen);
    if (seen.view.habits.oneOnOnes !== 'weekly') commands.push(habit('oneOnOnes', 'weekly'));
    if (seen.view.habits.ceremonies !== 'light') commands.push(habit('ceremonies', 'light'));
    return commands;
  },
  choose: soundChoice,
};

export const STRATEGIES: Strategy[] = [idle, hero, delegator, contrarian, sound, soundHabits];
