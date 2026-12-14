import { compareCodeUnits, type SimState } from '../../sim';

/** How many weeks back a memory can be brought up: a year. */
export const RECALL_WEEKS = 52;

/** A memory someone brought up in a recap, as the line the player reads. */
export interface Recalled {
  personId: string;
  text: string;
}

/**
 * What a person says, or how they act, when a senior manager's, a director's or a VP's recap brings up a memory of the player's answer to
 * a written situation, keyed by the memory's note.
 */
export const UPPER_CALLBACKS: Readonly<Record<string, string>> = {
  "Mentored an intern themselves": "{name} mentions the intern they mentored has started answering other people's questions.",
  "Had an intern place for their team turned down": "{name} mentions another group's intern shipped something good.",
  "Saw last summer's intern come back": "\"Our intern from last summer reviewed my code today,\" says {name}. \"Carefully.\"",
  "Handed intern mentoring to an engineer": "{name} says the engineer who mentored the intern has started mentoring the new hires too.",
  "Took an intern after turning one down": "{name} says the team got the hang of hosting an intern by August.",
  "Mentored an intern themselves again": "{name} mentions, tiredly, that the interns still come to them first.",
  "Lost the intern place their team had made work": "{name} mentions their old intern is doing well, in another group.",
  "Had an intern place turned down again": "{name} no longer mentions interns when recruiting asks.",
  "Sat through another all-hands of slides": "{name} says their group calls the all-hands \"the slides\".",
  "Saw the all-hands cancelled": "{name} mentions a rumour their group heard. It started where the all-hands used to be.",
  "Helped set up a rotation of groups at the all-hands": "\"Every group wants its turn at the all-hands now,\" says {name}.",
  "Got a turn at the all-hands at last": "{name} says their group still talks about the demo they gave.",
  "Helped restart the all-hands": "{name} says the all-hands is filling up again, slowly.",
  "Watched you answer the rumour in the open": "{name} says their group stopped repeating the rumour after you answered it.",
  "Sat in an all-hands of questions": "{name} mentions their group would rather show its work than watch you answer questions.",
  "Kept carrying the all-hands demos": "{name} asks whether someone else could get the groups ready for the next all-hands.",
  "Heard the all-hands is not coming back": "{name} mentions their group hears the organization's news last.",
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
  'Ran the demo in your keynote': '"Next time I want a talk of my own," says {name}. "A short one."',
  'Got through a conference keynote': '{name} still mentions the keynote, and the week before it.',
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
  'Told you what was really going on in their team': '{name} tells you how their team is doing before you ask. They have since the month they first did.',
  'Heard you went round them to their team': '{name} asks, a little stiffly, whether you have been talking to their engineers again.',
  'Agreed to give managing another year': '"Still here, still managing," says {name}. "Ask me again at the end of the year."',
  'Was talked out of going back to engineering': '{name} reviews code late in the evening. You know what they would rather be doing.',
  'Was told missing engineering is a phase': "{name} hasn't mentioned engineering since you called it a phase. Their team says they talk about little else.",
  'Was told to keep looking for a hire their team needed now': '{name} is still interviewing for the role you told them to hold out for.',
  'Talked a borderline hire through with you': '"The hire we talked through is doing well," says {name}. "The plan for the first months helped."',
  'Had a hiring call taken out of their hands': '{name} sends you every hiring decision now, even the easy ones.',
  "Was lent to another organization's launch": "{name} still uses something they learned on the other organization's launch.",
  "Spent two days a week on another organization's launch": '{name} mentions the launch they only half joined. "Tuesdays were never the day that mattered."',
  'Started a practice across your teams with your backing': '"The practice is still running," says {name}. "Two teams stopped duplicating work because of it."',
  'Hosted an intern on their team': '{name} mentions their old intern has applied for a full-time role.',
  "Drafted next year's plan with the other managers": '{name} quotes the plan they drafted with the other managers back at you, accurately.',
  'Spent a quarter leading another team': '{name} still borrows ideas from the team they led for a quarter.',
  'Was kept where they were when they asked to stretch': '{name} runs their team smoothly. They have stopped asking what else they could take on.',
  'Was overruled by you in a public channel': '{name} posts less in the public channels since you overruled them there.',
  'Was overruled in public on a release that was running late': '"You were right to call it in the channel," says {name}. "I still didn\'t enjoy it."',
  'Talked through a public argument with another manager': '{name} takes their next disagreement to a direct message first.',
  'Was named for the launch at the all-hands': '"People still mention that all-hands," says {name}. "My team does, anyway."',
  "Watched you take the thanks for their team's project": "{name} still brings up how you took the thanks for their team's launch.",
  'Was asked how their team doubled its pace': '{name} walks another manager through how their team works. You were the first to ask.',
  "Found out you had their team's work checked": '{name} sends their numbers with the working attached now. Every time.',
  'Led their first hard rating conversation with you in the room': '"I did the last hard conversation on my own," says {name}. "It went fine."',
  'Lost a strong engineer to another team on loan without a say': '{name} asks, pointedly, when their engineer on loan is coming back.',
  'Agreed a loan with another manager': '"The loan worked out," says {name}. "We\'d do it again."',
  'Had their stretched team spared a loan': '"Thanks for keeping my people where they were needed," says {name}. "We made the release."',
  'Agreed to a loan their stretched team could not afford': '{name} mentions the loan their team could not spare. "I said yes because you asked."',
  'Was sent on leave while you covered': '{name} came back from leave rested, and a little unsettled by how much you learned about their team.',
  'Took leave while someone in their team stood in': '{name} mentions their deputy is asking to stand in again.',
  'Saw you win an on-call allowance for their team': '"My team still talks about the on-call allowance," says {name}.',
  'Was put forward for promotion': '{name} still thanks you for putting them forward when it comes up.',
  'Lost a promotion slot to whoever asked first': '{name} asks first for everything now. They learned that from you.',
  "Was put forward for promotion on their team's results": '{name} points at their team\'s results when promotion comes up. "That\'s what got me the slot."',
  'Was told plainly what would earn the next slot': '{name} brings you the two things the next slot needs, both under way.',
  "Saw you fight to keep their team's project": '"My team knows you went to bat for the project," says {name}.',
  'Learned the "pause" you described was a cancellation': '{name} asks whether paused means paused this time.',
  'Wrote a performance plan with dates for someone they had been protecting': '{name} mentions the engineer on the plan is meeting its dates. Mostly.',
  'Wrote their first performance plan': '{name} reuses their first performance plan as a template, and asks you to check it.',
  'Had you talk to one of their people over their head': '{name} tells their people to come to them first. You know why.',
  'Was told what it would take to step up': '{name} checks in on the two things you named, as they said they would.',
  'Was put forward for promotion by you': '"Still getting used to the new title," says {name}.',
  'Was put forward for promotion and turned down': '{name} asks what the committee wants to see next time, and asks you to be specific.',
  'Was shown the reorg plans before they were announced': '{name} asks to see the next plans early too. You remember where the last ones ended up.',
  "Was told there were reorg plans you couldn't share yet": '{name} mentions that half their team updated their CVs after the reorg news.',
  'Was told plainly what you knew about a reorg': '"You told me straight about the reorg," says {name}. "I told my team the same way."',
  'Handed parts of their job to their team with your help': '{name} leaves on time now. Their senior engineer runs release planning.',
  'Made a plan for the on-call load after you raised it': '{name} shows you how the on-call rota has gone since their plan. Better.',
  'Felt checked up on after a skip-level': '{name} asks what came up at the last skip-level before you can mention it.',
  'Had their on-call rota rewritten over their head': "{name} mentions the rota you rewrote. Their team liked it. They didn't.",
  'Was told 1:1s come first': "{name} hasn't cancelled a 1:1 since you said they come first.",
  'Spent a month learning from another manager': '{name} still guards their 1:1 time the way their mentor showed them.',
  'Lost an engineer to another team without being asked': '{name} mentions the engineer who moved teams without anyone asking them.',
  "Talked an engineer's transfer through with them": '"The engineer who nearly transferred is happy where they are," says {name}.',
  'Was told plainly why the hire went elsewhere': '{name} brings up the hire that went elsewhere, without heat. They knew why.',
  'Gave you feedback and saw you act on it': '{name} gives you more feedback now. You acted on the last.',
  'Gave you feedback and heard why you stay close': '{name} mentions the feedback you answered with why you stay close. They are working on it.',
  'Gave you feedback and got an explanation back': "{name} hasn't given you feedback since you explained the last.",
  'Gave you feedback that you took to the whole group': '{name} sees the fortnightly feedback hour on the calendar. "That started with me."',
  'Owned the plan to bring the cloud bill down': '{name} forwards the latest cloud bill. It is still falling.',
  'Was named your deputy': '{name} handles something while you are away and tells you after, the way a deputy should.',
  'Saw another senior manager named your deputy': "{name} asks, carefully, whether the deputy's role ever rotates.",
  'Was asked about the floor after the move': '"Facilities used my list for the next floor," says {name}.',
  'Was asked to help plan the next floor': '{name} sends facilities a note before they ask. They learned they would be listened to.',
  'Had a second facilities question brought to them': '{name} asks whether facilities questions are going to keep reaching them.',
  "Saw you take their group's move upstairs": '{name} mentions the move that went over their head. Their group still talks about it.',
  'Saw their candidate held to the bar in committee': '{name} brings a stronger case to the next committee, the evidence first.',
  'Rebuilt a promotion case with you after committee': '"The case we rebuilt goes back to committee next round," says {name}. "It\'s ready."',
  'Was kept out of a reorganization after you agreed what the staff meeting shares': "{name} asks what the staff meeting's agreement was for, if it kept them out.",
  'Saw the staff meeting keep what it agreed': '{name} tells their group news on the day it is shared, and not before.',
  'Saw a leak from your staff meeting go unaddressed': '{name} hears about the next big decision in a corridor, not from you.',
  'Saw you take the outage on yourself': '"You took the vendor outage on yourself," says {name}. "My group noticed."',
  'Ran the review of the vendor outage': '{name} closes the last of the gaps their outage review found.',
  'Brought an acquired team in alongside their founder': "{name} mentions the acquired team's founder now runs one of their teams.",
  'Saw you win an exception to the freeze': '"The hire you won in the freeze is already shipping," says {name}.',
  'Lost an open role to another division in the freeze': '{name} brings up the role they lost in the freeze. They had been saving it.',
  'Cut scope with you to live within the freeze': '{name} brings the plan you cut together to the next review. It held.',
  'Watched you give the keynote a second time': '{name} asks who is giving the next keynote, and looks at you as they ask.',
  "Gave the function's second keynote": "Recruiters say candidates now quote {name}'s keynote.",
  'Gave a keynote after you had given the last': '{name} has a candidate who applied because of their keynote.',
  'Gave a keynote the function had turned down once': '"The conference asked us back again," says {name}.',
  'Designed the leadership offsite': '{name} is asked to design the next offsite. By the CEO.',
  'Ran the response to the breach with you fronting it': '{name} runs the incident drills now. Your CEO still asks who ran the room.',
};

/** The level state a recall reads and records into. */
type Recalls = { startWeek: number; calledBack?: string[] };

/** The one memory a recap brings up, recorded in the level as called back; null when there is none. */
// @spec SENIOR-RECAP-015, DIR-RECAP-011, VP-RECAP-008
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
