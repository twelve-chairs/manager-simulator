/**
 * The sound player above the line manager, reading only the page (PLAY-RUN-006, PLAY-RUN-009, PLAY-RUN-010): it
 * builds, from the cards, the scene and the facts a scene carries for tooling, what the balance harness's strategies
 * read from the level's view, and asks the balance harness's own sound practice for each level what to do. The
 * playtests bundle this module and load it into the page, so the page plays the balance design's rules themselves,
 * not a copy of them.
 *
 * Where the page shows a figure only in words, it is read as the words give it: bands as band numbers, a project's
 * progress as its percentage done, and a bet's scope only as its size in quarters of a group's work.
 */
import type { Command } from '../src/loop';
import { BAND_WORDS } from '../src/ui/bands';
import { SCHEDULE_WORDS } from '../src/ui/org';
import { seniorSound } from '../tests/balance/senior-strategies';
import { directorSound } from '../tests/balance/director-strategies';
import { vpSound } from '../tests/balance/vp-strategies';
import { DIRECTOR_TITLES, SENIOR_TITLES, VP_TITLES } from './metrics';

export type UpperLevel = 'senior' | 'director' | 'vp';
/** A habit to set, keyed as the page's habit controls are (`oversight:<manager>` for a manager's oversight). */
export interface HabitSetting {
  key: string;
  value: string;
}
export interface PageSoundAnswer {
  habits: HabitSetting[];
  /** The balance strategy's answer to the open level moment, as its command's choice; null when none is open. */
  choice: string | null;
}

/** The level's own moments the strategies tell apart, by the name the playtests give each title. */
const KINDS: Record<UpperLevel, Record<string, string>> = {
  senior: { Escalation: 'escalation', Approval: 'approval', Calibration: 'calibration', 'Skip-level problem': 'surfaced', 'Staffing request': 'staffing', Dispute: 'dispute', 'New work': 'newWork', 'A fourth team': 'fourthTeam', 'Replacing a manager': 'replace', 'Calibration preparation': 'calibrationPrep', 'Final evaluation': 'finalEvaluation', 'Stay conversation': 'stay' },
  director: { Headcount: 'headcount', 'Strategy bets': 'bets', 'Listening-tour problem': 'surfaced', 'Group in trouble': 'trouble', 'Peer ask': 'peerAsk', 'Quarterly review': 'review', 'Final evaluation': 'finalEvaluation', 'New senior manager': 'newSenior', 'Org design': 'orgDesign', 'Stay conversation': 'stay' },
  vp: { 'Annual planning': 'planning', 'Company priority': 'priority', Cuts: 'cuts', 'Leadership dispute': 'dispute', 'Peer’s ask': 'peerAsk', 'Division losing people': 'leaving', 'All-hands': 'allHands', 'Directors at odds': 'odds', 'Final evaluation': 'finalEvaluation', 'New director': 'newDirector', 'Stay conversation': 'stay' },
};
const TITLES = { senior: SENIOR_TITLES, director: DIRECTOR_TITLES, vp: VP_TITLES };

/** A bet's scope from its size in quarters of a group's work: the page gives no closer figure. */
const SCOPE_PER_QUARTER = 600;

type Band = keyof typeof BAND_WORDS;
const all = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
const field = (el: ParentNode, name: string) => el.querySelector(`[data-field="${name}"]`)?.textContent?.trim() ?? '';
const band = (kind: Band, word: string) => {
  const i = (BAND_WORDS[kind] as readonly string[]).indexOf(word);
  return i < 0 ? 2 : i;
};
const facts = <T>(el: Element | null | undefined): T | undefined => {
  const raw = (el as HTMLElement | null | undefined)?.dataset.facts;
  return raw ? (JSON.parse(raw) as T) : undefined;
};
const SCHEDULE = Object.fromEntries(Object.entries(SCHEDULE_WORDS).map(([k, v]) => [v, k])) as Record<string, string>;

/** The projects on a unit's card, as the page shows them. */
const projectsOn = (card: ParentNode) =>
  all(card, '[data-project]').map((p) => ({ id: p.dataset.project!, progress: Number(/(\d+)%/.exec(field(p, 'progress'))?.[1] ?? 0), scope: 100, schedule: SCHEDULE[field(p, 'schedule')] ?? 'onSchedule' }));

/** The habit controls' values, keyed as the controls are. */
const habitsOn = (root: ParentNode) => Object.fromEntries(all(root, '[data-panel=habits] [data-habit]').map((s) => [s.dataset.habit!, (s as HTMLSelectElement).value]));
const goalsOn = (root: ParentNode) => all(root, '[data-panel=goals] [data-goal]').map((g) => ({ id: g.dataset.goal!, text: field(g, 'text'), progress: field(g, 'progress') }));

/** The first of `named` whose name the words mention, earliest in the words first. */
function mentioned<T extends { name: string }>(words: string, named: T[]): T | undefined {
  return named.map((x) => ({ x, at: x.name ? words.indexOf(x.name) : -1 })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at || b.x.name.length - a.x.name.length)[0]?.x;
}

const habitSettings = (commands: Command[]): HabitSetting[] =>
  commands.flatMap((c) => {
    if (c.kind !== 'plan') return [];
    const h = c.command as { habit: string; value: string; managerId?: string };
    return [{ key: h.managerId ? `${h.habit}:${h.managerId}` : h.habit, value: h.value }];
  });

/** The open scene's level moment, as every level's strategy sees it: its words, choices and kind. */
function sceneMoment(level: UpperLevel, root: ParentNode) {
  const scene = root.querySelector<HTMLElement>('[data-scene=moment]');
  if (!scene) return undefined;
  const title = scene.querySelector('[data-part=heading]')?.textContent?.trim() ?? '';
  const name = TITLES[level].find(([, re]) => re.test(title))?.[0];
  if (!name) return undefined;
  const text = scene.querySelector('[data-part=text]')?.textContent?.trim() ?? '';
  const choices = all(scene, '[data-choice]').map((c) => ({ id: c.dataset.choice!, label: c.textContent?.trim() ?? '' }));
  return { scene, moment: { id: scene.dataset.moment ?? '', source: 'level' as const, title, text, choices, kind: KINDS[level][name] } };
}

// @spec PLAY-RUN-006
function senior(root: ParentNode): PageSoundAnswer {
  const controls = habitsOn(root);
  const oversight = Object.fromEntries(Object.entries(controls).filter(([k]) => k.startsWith('oversight:')).map(([k, v]) => [k.slice('oversight:'.length), v]));
  const managers = all(root, '[data-panel=managers] [data-manager]').map((c) => ({
    id: c.dataset.manager!, teamId: c.dataset.manager!, name: field(c, 'name'), skill: band('skill', field(c, 'skill')),
    rates: (/rates (generously|carefully)/.exec(field(c, 'rates'))?.[1] as 'generously' | 'carefully' | undefined),
  }));
  const teams = all(root, '[data-panel=teams] [data-team]').map((t) => ({ name: field(t, 'team-name'), lead: field(t, 'lead').replace(/^Led by /, '') }));
  const seen = { month: 0, reviews: [], view: { managers, habits: { ...controls, oversight } } };
  const habits = habitSettings(seniorSound.habits!(seen as never));
  const open = sceneMoment('senior', root);
  if (!open) return { habits, choice: null };
  const { scene, moment } = open;
  // Who a moment is about: a manager it names, or the manager of a team it names.
  const words = `${moment.title} ${moment.text}`;
  const team = mentioned(words, teams);
  const who = mentioned(words, managers) ?? (team ? managers.find((m) => m.name === team.lead) : undefined);
  const tables = all(scene, '[data-calibration]');
  const counts = (t: HTMLElement, attr: string) => Object.fromEntries(['below', 'partial', 'meets', 'exceeds', 'outstanding'].map((r) => [r, Number(t.querySelector(`[${attr}=${r}]`)?.textContent?.trim() ?? 0)]));
  const calibration = tables.length
    ? tables.map((t) => {
        const ground = facts<{ ground: string }>(t.querySelector('[data-field=case]'))?.ground;
        return { teamId: t.dataset.calibration!, proposed: counts(t, 'data-proposed'), delivered: counts(t, 'data-delivered'), ...(ground && { case: { ground } }) };
      })
    : undefined;
  const room = scene.querySelector('[data-curve-room]')?.textContent?.trim();
  const m = { ...moment, ...(calibration && { calibration }), ...(room !== undefined && { curve: Number(room) }), ...(who && { teamId: who.teamId }) };
  return { habits, choice: seniorSound.choose(seen as never, m as never) };
}

// @spec PLAY-RUN-009
function director(root: ParentNode): PageSoundAnswer {
  const seniorManagers = all(root, '[data-panel=senior-managers] [data-senior-manager]').map((c) => ({ id: c.dataset.seniorManager!, name: field(c, 'name'), skill: band('skill', field(c, 'skill')), motivation: band('motivation', field(c, 'motivation')), stress: band('stress', field(c, 'stress')) }));
  const groups = all(root, '[data-panel=groups] [data-group]').map((g) => ({ id: g.dataset.group!, name: field(g, 'group-name'), lead: field(g, 'lead').replace(/^Led by /, ''), stress: band('stress', field(g, 'stress')), motivation: band('motivation', field(g, 'motivation')), projects: projectsOn(g) }));
  const upward = all(root, '[data-outsider]').map((u) => ({ id: u.dataset.outsider!, name: field(u, 'name'), trust: band('trust', field(u, 'trust')) }));
  const seen = { quarter: 0, reviews: [], view: { seniorManagers, groups, upward, goals: goalsOn(root), habits: habitsOn(root) } };
  const habits = habitSettings(directorSound.habits!(seen as never));
  const open = sceneMoment('director', root);
  if (!open) return { habits, choice: null };
  const { scene, moment } = open;
  const asks = all(scene, '[data-detail=asks] [data-ask]').map((a) => ({ groupId: a.dataset.ask!, ...facts<object>(a) }));
  type BetFacts = { deadlineWeeks: number; quarters?: number; champion: { id: string; peer: boolean; claims?: string } | null; fit: Record<string, string>; leads: { groupId: string; id: string; leading: string[] }[] };
  const offers = all(scene, '[data-offer]').map((o) => ({ id: o.dataset.offer!, data: facts<BetFacts>(o)! }));
  // Who a level moment is about: a peer, or a senior manager, it names, or the lead of a group it names.
  const words = `${moment.title} ${moment.text}`;
  const group = mentioned(words, groups);
  const person = moment.kind === 'peerAsk' ? mentioned(moment.title, upward) : (mentioned(words, seniorManagers) ?? (group ? seniorManagers.find((s) => s.name === group.lead) : undefined));
  const m = {
    ...moment,
    ...(person && { personId: person.id }),
    ...(asks.length && { asks }),
    ...(offers.length && {
      offers: offers.map((o) => ({ id: o.id, scope: (o.data.quarters ?? 0.5) * SCOPE_PER_QUARTER, deadlineWeeks: o.data.deadlineWeeks })),
      fit: Object.fromEntries(offers.map((o) => [o.id, o.data.fit])),
      champions: Object.fromEntries(offers.flatMap((o) => (o.data.champion ? [[o.id, o.data.champion]] : []))),
      leads: offers[0]!.data.leads,
    }),
  };
  return { habits, choice: directorSound.choose(seen as never, m as never) };
}

// @spec PLAY-RUN-010
function vp(root: ParentNode): PageSoundAnswer {
  const divisions = all(root, '[data-panel=divisions] [data-division]').map((d) => ({ id: d.dataset.division!, name: field(d, 'division-name'), stress: band('stress', field(d, 'stress')), motivation: band('motivation', field(d, 'motivation')), headcount: Number(/\d+/.exec(field(d, 'headcount'))?.[0] ?? 0), projects: projectsOn(d) }));
  const leadership = all(root, '[data-panel=leadership] [data-outsider]').map((u) => ({ id: u.dataset.outsider!, name: field(u, 'name'), trust: band('trust', field(u, 'trust')) }));
  const seen = { quarter: 0, reviews: [], view: { divisions, leadership, goals: goalsOn(root), habits: habitsOn(root) } };
  const habits = habitSettings(vpSound.habits!(seen as never));
  const open = sceneMoment('vp', root);
  if (!open) return { habits, choice: null };
  const { scene, moment } = open;
  const asks = all(scene, '[data-detail=asks] [data-ask]').map((a) => ({ groupId: a.dataset.ask!, ...facts<object>(a) }));
  const place = all(scene, '[data-detail=plan-sums] > div').find((d) => d.querySelector('dt')?.textContent === 'Yours to place');
  type LeadFacts = { groupId: string; id: string; fit: string; wants: boolean; claims?: string };
  const leads = all(scene, '[data-detail=priority] [data-lead]').map((l) => facts<LeadFacts>(l)!);
  const wanted = leads.find((l) => l.wants);
  const voices = all(scene, '[data-detail=cuts] [data-voice]').flatMap((v) => {
    const d = divisions.find((x) => x.id === v.dataset.voice);
    return d ? [{ divisionId: d.id, motivation: d.motivation, stress: d.stress, headcount: d.headcount }] : [];
  });
  const words = `${moment.title} ${moment.text}`;
  const person = mentioned(moment.title, leadership) ?? mentioned(words, leadership);
  const asked = scene.querySelector('[data-detail=peer-ask] li')?.textContent ?? '';
  const division = moment.kind === 'peerAsk' ? divisions.find((d) => asked.startsWith(d.name)) : mentioned(words, divisions);
  const m = {
    ...moment,
    ...(person && { personId: person.id }),
    ...(division && { divisionId: division.id }),
    ...(asks.length && { asks }),
    ...(place && { heads: Number(place.querySelector('dd')?.textContent ?? 0) }),
    ...(leads.length && { leads: leads.map((l) => ({ groupId: l.groupId, id: l.id })), fit: Object.fromEntries(leads.map((l) => [l.groupId, l.fit])), ...(wanted && { champion: { id: wanted.id, ...(wanted.claims && { claims: wanted.claims }) } }) }),
    ...(voices.length && { voices }),
    ...(moment.kind === 'peerAsk' && { lend: { count: 0, tired: moment.choices.some((c) => c.label.includes('lent people already this year')) } }),
  };
  return { habits, choice: vpSound.choose(seen as never, m as never) };
}

/** What the balance harness's sound practice does at the level on screen: the habits it sets and its answer. */
export function pageSound(level: UpperLevel, root: ParentNode = document): PageSoundAnswer {
  return level === 'senior' ? senior(root) : level === 'director' ? director(root) : vp(root);
}
