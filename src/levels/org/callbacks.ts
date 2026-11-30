import { compareCodeUnits, type SimState } from '../../sim';

/** How many weeks back a memory can be brought up: a year. */
export const RECALL_WEEKS = 52;

/** A memory someone brought up in a recap, as the line the player reads. */
export interface Recalled {
  personId: string;
  text: string;
}

/**
 * What a person says, or how they act, when a director's or a VP's recap brings up a memory of the player's answer to
 * a written situation, keyed by the memory's note.
 */
export const UPPER_CALLBACKS: Readonly<Record<string, string>> = {
  'Had you listen to their group around them': '{name} asks, carefully, whether you plan to talk to their group without them again.',
  'Shared a hard survey with their group and acted on it': '"They still bring up that we showed them the survey," says {name}. "And that something changed."',
  'Was shown the trade-off and chose': '{name} starts a request with what it would cost. They learned that from you.',
  'Was told no to a project of theirs': '{name} mentions the project you turned down, as if in passing.',
  'Had their group show its work at the all-hands': '"Someone from another group asked mine for help after the all-hands," says {name}. "They had seen the demo."',
  'Had a facilities decision escalated to them': '{name} forwards you a floor plan. "Before this one reaches me too."',
  'Was asked what their group needed from a move': '{name} still uses the move as the example of being asked first.',
  'Had their group moved without being asked': '{name} says the new floor is fine. Half of their group still works from home.',
  "Argued an org change from the groups' goals": '{name} lays out the next disagreement as goals, not boxes.',
  'Lost an org-chart argument to your decision': '{name} has stopped bringing you org charts. They bring them to each other.',
  'Was lent an engineer with a clear end date': '"Your engineer came back the day you said," says {name}. "Nobody does that."',
  'Was lent two engineers when they needed them': '{name} tells the room who helped when it was failing.',
  'Was refused help when their organization was failing': '{name} is busy when you ask for a favour. They remember asking you for one.',
  "Had their group's work named at the next review": '"My group heard you put their name back on it," says {name}.',
  'Was corrected by you in front of the executive': '{name} checks whose work it was now, out loud, before presenting. They look at you as they do.',
  "Watched their group's work presented as someone else's": '{name} signs every slide their group makes these days.',
  'Gave the conference keynote': 'Two candidates name {name}\'s keynote as why they applied.',
  'Sponsored the accessibility guild': '"The guild fixed the form that kept losing us customers," says {name}.',
  'Agreed with you what the staff meeting shares and with whom': '{name} ends the staff meeting with what leaves the room. It takes a minute.',
  'Was questioned about a leak from your staff meeting': '{name} says less at the staff meeting than they used to.',
  "Built a board demo of work that wasn't real yet": '"The board asks every quarter when that demo ships," says {name}.',
  'Had no demo from your function for the board': '{name} brings up the board meeting your function had nothing to show at.',
  "Presented their division's work to the board": '{name} still gets questions from the board member who watched the demo.',
  'Had a promise to the CEO overruled by you': '{name} checks with you before saying yes to anything, even lunch.',
  'Was backed by you after the CEO came to them directly': '"The CEO came to me again," says {name}. "I said I would ask you, and it was fine."',
  'Ran part of your job with you sponsoring them': '{name} handled something this quarter that used to land on your desk. You heard about it afterwards.',
  'Was promised a role nobody could promise': '{name} asks when the role you talked about opens. Again.',
  'Was told to stay where they are': '{name} has been taking calls in the car park.',
  'Gave a conference keynote for the function': 'A candidate quotes {name}\'s keynote back in the interview.',
  "Agreed a fair transfer to a peer's function": '"That transfer worked out for everyone," says {name}. "We should write down how we did it."',
  'Learned a peer was recruiting from their division with your silence': '{name} tells you which of their people got a call this month, before you can ask.',
  'Was told your people are off limits': '{name} asks, formally and in writing, whether they may talk to one of your engineers.',
  "Was told what you knew about the reorg, and what you didn't": '"When the next rumour came, they asked me first," says {name}. "I told them what I knew. I got that from you."',
  'Heard you deny a reorg that was being discussed': '{name} asks whether something is true, then asks someone else.',
};

/** The level state a recall reads and records into. */
type Recalls = { startWeek: number; calledBack?: string[] };

/** The one memory a recap brings up, recorded in the level as called back; null when there is none. */
// @spec DIR-RECAP-011, VP-RECAP-008
export function recallUpper(level: Recalls, sim: SimState): Recalled | null {
  const since = Math.max(level.startWeek, sim.week - RECALL_WEEKS);
  const called = new Set(level.calledBack ?? []);
  let best: { personId: string; week: number; note: string; key: string } | null = null;
  for (const personId of Object.keys(sim.people).sort(compareCodeUnits)) {
    const person = sim.people[personId]!;
    if (person.status !== 'active') continue;
    for (const { week, note } of person.history) {
      if (week < since || week >= sim.week || !note || !Object.hasOwn(UPPER_CALLBACKS, note)) continue;
      const key = `${personId}@${week}:${note}`;
      if (!called.has(key) && (!best || week > best.week)) best = { personId, week, note, key };
    }
  }
  if (!best) return null;
  level.calledBack = [...called, best.key];
  return { personId: best.personId, text: UPPER_CALLBACKS[best.note]!.replaceAll('{name}', sim.people[best.personId]!.name) };
}
