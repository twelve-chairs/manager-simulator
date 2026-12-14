import { compareCodeUnits, type Effect, type SimState } from '../../sim';
import { LINE_TUNING } from './tuning';
import type { LineState } from './types';

/**
 * What a person says, or how they act, when a moment brings up a memory of the player, keyed by the memory's note.
 * Only memories a person would bring up are here: routine notes, such as a design review taken or a 1:1, are not.
 */
export const CALLBACKS: Readonly<Record<string, string>> = {
  'Handled a night page with you': '"Thanks again for sitting in on that page," says {name}.',
  'Handled a night page alone': '{name} brings up the night page they handled alone. "Am I always on my own for those?"',
  'You backed them on a call with an angry customer': '"You had my back with that customer," says {name}. "I haven\'t forgotten."',
  'Faced an angry customer alone': '{name} hasn\'t forgotten facing that angry customer on their own. You can hear it in how they say "sure".',
  'Was asked to explain the outage alone': '{name} has been careful around you since the postmortem where they stood up alone.',
  'Walked the team through their outage': '"That postmortem was easier than I expected," says {name}. "Thanks for keeping it about the system."',
  'Lost the top rating in calibration': '{name} still hasn\'t mentioned calibration. You can tell they haven\'t forgotten.',
  'Was rated down to make room for a colleague': '{name} is polite with you, and careful. They know whose rating paid for whose.',
  'You argued for them in calibration': '"I heard you stood up for me in calibration," says {name}.',
  'You wrote their promotion case': '"Whatever happens with the promotion, thanks for writing it up," says {name}.',
  'Their promotion case was put off': '"Any news on my promotion case?" asks {name}, not quite lightly.',
  'Took two weeks off': '{name} looks rested. "Those two weeks off were exactly what I needed."',
  'You asked them to put off their leave': '{name} mentions, in passing, the leave they still haven\'t taken.',
  'Was told what their promotion needs': '{name} shows you progress on one of the two things the next level needs.',
  'Took their leave once the project shipped': '{name} is back from the leave they took after the ship. "Good timing, in the end."',
  'You insisted they take time off': '"I didn\'t want the time off," says {name}. "I\'m glad you made me."',
  'You backed their conference talk': '"The talk went better than I feared," says {name}. "Thanks for clearing the time."',
  'Prepared a talk on top of a full week': '{name} mentions the weekend they spent on that talk. Not bitterly. Not quite.',
  'Got straight feedback on their work': '"I\'ve been working on what you said," says {name}.',
  'Got specific feedback on their work': '"That feedback was useful," says {name}. "Specific. Thanks."',
  'You asked how they were finding things': '"Thanks for asking how I was doing, the other week," says {name}. "Nobody had."',
  'Talked about what they want from the job': '{name} brings up your talk about what would make the job worth staying for. They\'re waiting to see what changes.',
  'You signed off their hotel as an exception': '"Finance never even asked about that hotel," says {name}. "Thanks for writing it up."',
  'You explained the expense policy': '{name} mentions they booked early this time, inside the policy. "Lesson learned."',
  'Had an over-limit expense approved quietly': 'Finance has been asking {name} about that hotel. "I told them you\'d signed it," they say.',
  'Paid for the over-limit hotel themselves': '{name} books the cheapest room there is now, two stops out. They mention it once.',
  "Chose a course with the team's training budget": '{name} shows the team something from the course they picked. Two people ask for the link.',
  'Got a login to a course library': '"I keep meaning to open that course library," says {name}.',
  'Saw the training budget handed back': '{name} asks, not quite joking, whether there\'s any training budget to hand back this year.',
  'Got a meeting dropped by asking': '"I got a whole afternoon back from that meeting," says {name}.',
  'Got a meeting turned into a written update': '{name} reads the written update in four minutes. The meeting took thirty.',
  'Had an idea sent to the hack day list': '{name} checks whether the hack day has a date yet. It doesn\'t.',
  'Went to see a customer use the product': '"The customer I visited would never find that button," says {name}, and moves it.',
  'Heard about a customer visit second-hand': '{name} asks what the customer actually said. You only have the summary.',
  "Took over a contractor's work": '{name} is still the one everyone asks about the contractor\'s old code. They don\'t complain about it, much.',
  'Went to the team event the team picked': '"People are still talking about that team event," says {name}. "Good call letting us choose."',
  'Gave up a Friday evening for a team dinner': '{name} mentions the Friday dinner. Politely. They had other plans that night.',
  'Given one more quarter': '{name} knows this quarter is their last chance. It shows in how carefully they answer.',
  'Rated meets in calibration, without the top rating': '{name} mentions calibration once, evenly. "You told me before the letter did. That helped."',
  'Rated meets in calibration, after you argued for an exception': '"I know you argued for me in that room," says {name}. "Next time, maybe."',
  'Rated partially meets in calibration, traded down to make room for someone else': '{name} has worked out whose rating paid for whose. They are polite with you, and no more.',
  'You put them forward in calibration': '"Thanks for putting me forward in calibration," says {name}. "I won\'t waste it."',
  'Rated meets in calibration, after you argued for both': '"You went in for both of us," says {name}. "It didn\'t work, but we both heard."',
  'Asked about their future and was told it was early': "{name} hasn't asked about their future again since you said it was early.",
  'Ran planning for a month to try out leading': '"I miss running planning, a bit," says {name}. "Can I have another go?"',
  'Talked through their career paths with you': '{name} has been reading about the paths you talked through, and brings you a question about one.',
  'Asked twice about how the team works and was waved off': '{name} sits through the retro with nothing to add. They used to have something.',
  'Was asked how the team should work': "{name} tweaks the team's tracker view again, and shows you before anyone else.",
  'Asked to drop a meeting and was told no': '{name} still brings a laptop to the meeting you kept.',
  'Was named as the reason a project was on time': '{name} has your note pinned above their desk. The rest of the team has noticed.',
  'Saw a teammate credited alone for shared work': '{name} mentions the update that credited one person for the whole launch. Lightly, and twice.',
  'Had their part in a launch written up by name': '"People still ask me about the part you wrote up," says {name}.',
  'Was sent a recording of a customer visit': '{name} admits they never got past the introductions of that customer recording.',
  'Gave you feedback and got an explanation': "{name} glances at the clock when planning runs long. They don't say anything this time.",
  'Gave you feedback and saw it acted on': '"Planning\'s much better since I said something," says {name}. "Thanks for listening."',
  'Had their feedback to you aired at the retro': "{name} hasn't given you feedback since the retro.",
  "Was moved onto something new when they'd started coasting": '{name} is still asking sharp questions about the new code. "Best thing you did for me this year."',
  'Was told to wait for the review': '{name} is waiting for the review, as you said. It shows in how little they ask.',
  'Was asked for by name by another team': '{name} mentions that another team keeps asking for them by name. They are pleased, and trying not to show it.',
  'Was lent to another team to help them out': '"The other team still sends me their deploy questions," says {name}.',
  'Was asked for by another team, and kept': "{name} heard another team asked for them and you said no. They aren't sure how they feel about it.",
  'Was offered to another team for an hour of advice': '{name} still gets the odd thank-you from the team they gave an hour of advice to.',
  'Watched the visible seat go to the obvious pick': '{name} notices who gets sent to the cross-team group. It is never them.',
  'Was put forward for a cross-team group': '"The cross-team group took up my proposal," says {name}. "You put me in that room."',
  'Saw you take the cross-team seat yourself': '{name} asks how the cross-team meeting went. They would have liked to be in it.',
  "Kept answering another team's questions between their own work": "{name} answers another team's question in the middle of your conversation. Then another.",
  'Ran an office hour other teams came to': '"Thursday\'s office hour was packed again," says {name}, not hiding that they like it.',
  'Had their help to another team stopped': '{name} passes the team next door in the corridor. Nobody asks them anything now.',
  'Had the hard part handed to someone else': '{name} takes the easy half without asking. They have stopped expecting the other.',
  'Owned a bigger piece of work': '"I want the next big piece too," says {name}. "I know I can do it now."',
  'Was pointed at the docs to learn from': '{name} is still reading the docs, and still not sure which parts matter.',
  'Was paired with someone stronger to learn from': "{name} has picked up their pair's habits. You can see it in their code reviews.",
  'Was asked to mentor while already busy': '{name} mentions the mentoring afternoons they keep cutting short. They feel bad about it.',
  'Was asked to mentor a newer engineer': '"My mentee fixed one of the bugs I sent them," says {name}, as proud as if they had fixed it themselves.',
  'Was left to find their feet': '{name} mentions the day they lost finding their feet. "One question would have done it."',
  'Had the same idea parked twice': "{name} has stopped sharing ideas in planning. You notice when they don't.",
  'Had their own idea put on the plan': "{name} talks about their idea's milestone as if it were a launch. It sort of is.",
  'Had an idea parked until after a project shipped': '{name} mentions the idea in the folder called someday. "After the launch, you said."',
  'Was given two days to prototype their own idea': '"Those two days on the prototype were the best of the quarter," says {name}.',
  'Cleaned up before building on it': '{name} points out how cleanly the feature went in. "That\'s the clean-up paying off."',
  'Spent a quiet week cleaning up the code': '"The tests still run in under ten minutes," says {name}. "I check every morning."',
  'Started the next feature in a quiet week': '{name} grumbles at one of the old shortcuts the new feature sits on.',
  'Had a quiet week off the hook': '{name} looks rested. "That quiet week did me good."',
  "Was told twice they weren't ready for more": '{name} takes long lunches these days. Their profile on a jobs site has a new photo.',
  'Was made technical lead': '"Still getting used to being the tech lead," says {name}. "I like it."',
  'Was promised it would be raised at their next review': "{name} mentions the date of the next review. It's in their notebook.",
  'Asked for more and was kept where they were': '{name} does the work they could do in their sleep, does it well, and says nothing.',
  'Was given the design of the next part to lead': '"I rewrote the design twice after your comments," says {name}. "It\'s better for it."',
  'Shadowed you on planning': '{name} asks why you made the call you did in planning. They were watching closely.',
  'Was given time to polish a tool they built': '{name} mentions their tool has had its first contribution from outside the team.',
  'Had a tool they built shared with their name on it': '"Someone in another office thanked me for the tool," says {name}. "By name."',
  'Was asked to keep to the roadmap after building a tool': "{name} uses their tool every day. They don't mention building another.",
  "Set up their tool for another team": "\"The other team filed their first bug against my tool,\" says {name}. They sound pleased about it.",
  "Got to dust off the tool they were asked to shelve": "{name} has started on the next tool. This time they show you the first sketch.",
  "Saw another team pick up their tool": "{name} mentions, in passing, how many teams run their tool now.",
  "Watched another team struggle with their tool": "{name} still winces when someone mentions the other team and the tool.",
  "Saw their tool turned down a second time": "{name} hasn't built anything outside the roadmap since the tool. They say so when asked.",
  "Heard their tool was kept to the team": "{name} notices the other team's version of the tool, and says nothing.",
  "Was the customer's first call after their visit": "\"The customer sent me a photo of the screen without the sticky note,\" says {name}.",
  "Took a customer call cold": "{name} asks whether they can go along next time sales visits a customer.",
  "Got a customer's problem as a ticket": "{name} closes another vague ticket and wonders aloud what the customer meant.",
  "Saw a customer they met turned into a ticket": "{name} mentions the customer from the visit. They never heard how the ticket ended.",
  "Heard about the customer second-hand again": "{name} reads your customer notes, as they always do now, and asks no questions.",
  "Watched you take a customer call they could have taken": "{name} mentions they knew that customer. You took the call anyway.",
  'Told finance what the course they chose had taught them': '{name} shows a newer engineer something from the course they picked.',
  'Had to tell finance the training budget went back': '{name} brings up the training budget that went back. "Half of it next year, finance said."',
  'Led a clean-up of the code': '"The code is easier to work in since the clean-up," says {name}. "Worth the slip."',
  'Heard the clean-up was put off again': "{name} works around the old code without a word. They've stopped asking.",
  'Prepared for a conference on their own time twice': "{name} mentions the weekends the workshop took. They haven't forwarded the next invitation.",
  'Was backed to run a conference workshop': '"Two of the people from my workshop applied here," says {name}.',
  'Had a conference invitation turned down twice': "{name} mentions, in passing, a conference they're speaking at. They didn't ask this time.",
  'Had their conference talk turned down': '{name} mentions the talk they withdrew. Once.',
  "Fixed the contractor's code on their own": "{name} knows the contractor's old code better than anyone now, and says so with some pride.",
  "Fought the contractor's code with only their notes": '{name} still has the contractor\'s forty pages of notes open. "None of it covers the part that broke."',
  "Untangled the contractor's code alone": "{name} brings up the two days they spent untangling the contractor's code on their own.",
  "Rewrote the contractor's code": '"Nobody calls it the contractor\'s code any more," says {name}. "It\'s ours."',
  'You gave them a path to exceeds': '{name} ticks off the second step on the path to exceeds you gave them.',
  'Took the customer call themselves': '"The customer asks for me by name now," says {name}.',
  'Was held to the travel limit a second time': '{name} asks whether the next customer trip could go to someone else.',
  'Had the exception written up this time': '{name} mentions the hotel exception you wrote. "Better than last time."',
  'Heard you own a mistake about expenses': '"You owned that expenses mix-up," says {name}. "People noticed."',
  'Had a claim rejected that someone else got through': "{name} brings up the hotel claim that got through for someone else when theirs didn't.",
  'Was kept to project status in a quiet 1:1 again': '{name} has their camera off again. Your 1:1s are all project status now.',
  'Saw you act on what they had told you': '"Things have been better since you went through my list," says {name}.',
  'Had something taken off their plate when they went quiet': "{name} thanks you again for the work you took off their plate, and still doesn't say what's wrong.",
  'Was asked again what would make the job worth staying for': '{name} says everything is fine, the way they said it last time.',
  'Was kept to project status in a quiet 1:1': '{name} keeps their camera off. Your last 1:1 was all project status.',
  'Was asked what would make the job worth staying for': '{name} brings up your question about what would make the job worth staying for. "Still thinking about it."',
  'Received a second improvement plan for the file': "{name} takes a recruiter's call at lunch, not quite out of earshot.",
  'Agreed a second concrete improvement plan': '{name} brings their improvement plan to the check-in with the first item done.',
  'You named the load you had put on them in their plan': '"You put the load in the plan," says {name}. "First time anyone admitted it."',
  'Agreed a concrete improvement plan': '{name} brings their improvement plan to the check-in, with notes.',
  'Signed an improvement plan': "{name} mentions the improvement plan they signed. They still don't sound as if they believe it.",
  'Received an improvement plan': "{name} has been careful with you since HR's document. Very careful.",
  'Was asked to put off their leave again': '{name} mentions the leave they have now put off twice.',
  'Got the leave they had put off': '"I finally took that leave," says {name}. "I\'d forgotten what weekends were for."',
  'Pointed at the wiki on arrival': '{name} has found three more wrong pages on the wiki. They fix one, and mention the other two.',
  'Onboarded with a buddy': '"My buddy is still the first person I ask," says {name}.',
  'You made it safe to report a mistake': '{name} flags another near-miss in standup without being asked.',
  'Was asked to stay on the rota alone': '{name} mentions, flatly, that they are still on the rota alone.',
  'Taken off the rota to recover': '"Coming off the rota got me back," says {name}. "I\'m sleeping again."',
  'Took the hardest on-call shifts': '{name} has rewritten the runbook for the hard shifts again. Nobody else touches it.',
  'You put a date on their promotion case': "{name} has the date for their promotion case in their calendar. The recruiter's emails go unanswered.",
  'Rated partially meets on what they delivered': '{name} mentions their rating. "Partially meets. I know what I delivered."',
  'Rated below expectations on what they delivered': '{name} has been quiet around you since the rating.',
  'Rated meets for the load they carried': '"You counted what I picked up," says {name}. "Nobody had before."',
  'You changed how the team decides things': '{name} comments on another decision in the shared doc before the meeting even starts.',
  'Told to speak up more': '{name} says less in meetings than before you told them to speak up.',
  'Helped the team agree how it reviews code': '{name} points a new starter at the review norms the team agreed. "We wrote those."',
  'Worked through a conflict with a colleague': '{name} reviews the code of the colleague they clashed with, and it goes fine.',
  'Sat through a mediation with a colleague that went nowhere': '{name} still avoids the colleague from the mediation.',
  'Was heard out about a conflict with a colleague': '"Thanks for hearing me out about the review thing," says {name}.',
  'Was left to sort out a conflict with a colleague': "{name}'s review comments are still sharp. Nobody sorted it out.",
  "Built a stakeholder's extra scope twice": "{name} builds the stakeholder's next extra request without a word. They know the answer by now.",
  'Saw requests start coming with a swap': "{name} notices the stakeholder's new request came with something to drop. They smile.",
  'Built extra scope a stakeholder asked for': "{name} mentions the evenings the stakeholder's extra feature took.",
  "Saw a stakeholder's ask traded for something smaller": '"That trade with the stakeholder was fair," says {name}. "Everyone got most of it."',
  "Saw a stakeholder's ask turned down": "{name} heard the stakeholder went to your manager after your no. They're watching how it lands.",
  'Was promised a clean-up after the deadline': '"Is it after the deadline yet?" asks {name}. They mean the clean-up.',
  'Was asked to make a green status true': '{name} is still chasing the green you reported. "We\'ll get there," they say, not sounding sure.',
  "Got leadership's help with a blocker": '{name} says the blocker leadership helped with is gone. "That amber was worth saying."',
  "Saw you own a status that wasn't green": '"You owned that status in front of leadership," says {name}. "I noticed."',
  'Heard you blame the team for your status': "{name} hasn't forgotten whose numbers you said were off.",
  'Was asked to keep a green status true': '{name} has been working late again to keep the green true.',
};

/** Memories a person holds for the player: bringing one up raises their trust. */
const HELD_FOR: ReadonlySet<string> = new Set([
  "Set up their tool for another team",
  "Got to dust off the tool they were asked to shelve",
  "Was the customer's first call after their visit",
  'Handled a night page with you',
  'You backed them on a call with an angry customer',
  'Walked the team through their outage',
  'You argued for them in calibration',
  'You wrote their promotion case',
  'Took two weeks off',
  'Was told what their promotion needs',
  'You insisted they take time off',
  'You backed their conference talk',
  'Got straight feedback on their work',
  'Got specific feedback on their work',
  'You asked how they were finding things',
  'You signed off their hotel as an exception',
  'You explained the expense policy',
  "Chose a course with the team's training budget",
  'Got a meeting dropped by asking',
  'Got a meeting turned into a written update',
  'Went to see a customer use the product',
  'Went to the team event the team picked',
  'Rated meets in calibration, after you argued for an exception',
  'You put them forward in calibration',
  'Rated meets in calibration, after you argued for both',
  'Ran planning for a month to try out leading',
  'Talked through their career paths with you',
  'Was asked how the team should work',
  'Was named as the reason a project was on time',
  'Had their part in a launch written up by name',
  'Gave you feedback and saw it acted on',
  "Was moved onto something new when they'd started coasting",
  'Was asked for by name by another team',
  'Was lent to another team to help them out',
  'Was offered to another team for an hour of advice',
  'Was put forward for a cross-team group',
  'Ran an office hour other teams came to',
  'Owned a bigger piece of work',
  'Was paired with someone stronger to learn from',
  'Was asked to mentor a newer engineer',
  'Had their own idea put on the plan',
  'Was given two days to prototype their own idea',
  'Cleaned up before building on it',
  'Spent a quiet week cleaning up the code',
  'Had a quiet week off the hook',
  'Was made technical lead',
  'Was given the design of the next part to lead',
  'Was given time to polish a tool they built',
  'Had a tool they built shared with their name on it',
  'Told finance what the course they chose had taught them',
  'Led a clean-up of the code',
  'Was backed to run a conference workshop',
  "Fixed the contractor's code on their own",
  "Rewrote the contractor's code",
  'You gave them a path to exceeds',
  'Took the customer call themselves',
  'Had the exception written up this time',
  'Heard you own a mistake about expenses',
  'Saw you act on what they had told you',
  'Had something taken off their plate when they went quiet',
  'Agreed a second concrete improvement plan',
  'You named the load you had put on them in their plan',
  'Agreed a concrete improvement plan',
  'Got the leave they had put off',
  'Onboarded with a buddy',
  'You made it safe to report a mistake',
  'Taken off the rota to recover',
  'You put a date on their promotion case',
  'Rated meets for the load they carried',
  'You changed how the team decides things',
  'Helped the team agree how it reviews code',
  'Worked through a conflict with a colleague',
  'Was heard out about a conflict with a colleague',
  'Saw requests start coming with a swap',
  "Saw a stakeholder's ask traded for something smaller",
  "Got leadership's help with a blocker",
  "Saw you own a status that wasn't green",
]);

/** Memories a person holds against the player: bringing one up lowers their trust. */
const HELD_AGAINST: ReadonlySet<string> = new Set([
  "Saw their tool turned down a second time",
  "Saw a customer they met turned into a ticket",
  "Heard about the customer second-hand again",
  "Watched you take a customer call they could have taken",
  "Heard their tool was kept to the team",
  'Faced an angry customer alone',
  'Was asked to explain the outage alone',
  'Was rated down to make room for a colleague',
  'Their promotion case was put off',
  'You asked them to put off their leave',
  'Prepared a talk on top of a full week',
  'Had an over-limit expense approved quietly',
  'Paid for the over-limit hotel themselves',
  'Saw the training budget handed back',
  'Heard about a customer visit second-hand',
  'Gave up a Friday evening for a team dinner',
  'Rated partially meets in calibration, traded down to make room for someone else',
  'Asked about their future and was told it was early',
  'Asked twice about how the team works and was waved off',
  'Asked to drop a meeting and was told no',
  'Saw a teammate credited alone for shared work',
  'Had their feedback to you aired at the retro',
  'Watched the visible seat go to the obvious pick',
  'Saw you take the cross-team seat yourself',
  "Kept answering another team's questions between their own work",
  'Had their help to another team stopped',
  'Had the hard part handed to someone else',
  'Was pointed at the docs to learn from',
  'Was asked to mentor while already busy',
  'Was left to find their feet',
  'Had the same idea parked twice',
  'Started the next feature in a quiet week',
  "Was told twice they weren't ready for more",
  'Asked for more and was kept where they were',
  'Was asked to keep to the roadmap after building a tool',
  'Had to tell finance the training budget went back',
  'Heard the clean-up was put off again',
  'Prepared for a conference on their own time twice',
  'Had a conference invitation turned down twice',
  'Had their conference talk turned down',
  "Fought the contractor's code with only their notes",
  "Untangled the contractor's code alone",
  'Was held to the travel limit a second time',
  'Had a claim rejected that someone else got through',
  'Was kept to project status in a quiet 1:1 again',
  'Was asked again what would make the job worth staying for',
  'Was kept to project status in a quiet 1:1',
  'Received a second improvement plan for the file',
  'Signed an improvement plan',
  'Received an improvement plan',
  'Was asked to put off their leave again',
  'Was asked to stay on the rota alone',
  'Told to speak up more',
  'Sat through a mediation with a colleague that went nowhere',
  'Was left to sort out a conflict with a colleague',
  "Built a stakeholder's extra scope twice",
  'Built extra scope a stakeholder asked for',
  'Was promised a clean-up after the deadline',
  'Was asked to make a green status true',
  'Heard you blame the team for your status',
  'Was asked to keep a green status true',
]);

/** Night pages' memories: a reaction to a night page never brings one up, since any line about the last page reads as an answer to this one. */
const NIGHT_PAGE_NOTES: ReadonlySet<string> = new Set(['Handled a night page with you', 'Handled a night page alone']);

/** The key a called-back memory is recorded by: the person, the week and the note. */
const keyOf = (personId: string, week: number, note: string) => `${personId}@${week}:${note}`;

/** A memory brought up: the line, ending with what it did to their trust, and the trust effect if it has one. */
export interface Recalled {
  text: string;
  effect: Effect | null;
}

/** Brings up a memory: the table's line, and for a memory held for or against the player, their trust moved and said so. */
// @spec LINE-WORK-023
export function recall(personId: string, name: string, note: string): Recalled {
  const line = CALLBACKS[note]!.replaceAll('{name}', name);
  const sign = HELD_FOR.has(note) ? 1 : HELD_AGAINST.has(note) ? -1 : 0;
  if (sign === 0) return { text: line, effect: null };
  const effect: Effect = { type: 'value', target: { kind: 'person', id: personId }, field: 'trust', amount: sign * LINE_TUNING.callbackTrust, cause: { kind: 'rule', ruleId: CALLBACK } };
  return { text: `${line} ${sign > 0 ? `${name} trusts you more.` : `${name} trusts you less.`}`, effect };
}

/** The cause of the trust a memory brought up moves. */
export const CALLBACK = 'line-manager.callback';

/**
 * The line that brings up an engineer's most recent memory of the player, from the last weeks, that the table holds
 * and no reaction has called back; recorded in the level as called back. Read from the simulation before the choice,
 * so the choice's own memory is not brought up by it.
 */
// @spec LINE-WORK-006, LINE-WORK-007
export function callBack(level: LineState, sim: SimState, personId: string, onNightPage = false): Recalled | null {
  const person = sim.people[personId];
  if (!person) return null;
  const since = sim.week - LINE_TUNING.callbackWeeks;
  for (const entry of [...person.history].reverse()) {
    if (entry.week < since) break;
    if (!entry.note || !Object.hasOwn(CALLBACKS, entry.note)) continue;
    if (onNightPage && NIGHT_PAGE_NOTES.has(entry.note)) continue;
    const key = keyOf(personId, entry.week, entry.note);
    if (level.calledBack.includes(key)) continue;
    level.calledBack.push(key);
    return recall(personId, person.name, entry.note);
  }
  return null;
}

/**
 * The one memory a recap brings up, across the team, from entries before this week and within the callback window
 * whose note the table holds and nothing has called back: the oldest a situation caused, so a small call is brought up
 * before it ages out, or else the most recent of the rest (ties broken by engineer id); recorded in the level as
 * called back.
 */
// @spec LINE-RECAP-006
export function recallInRecap(level: LineState, sim: SimState, engineers: readonly string[]): (Recalled & { personId: string }) | null {
  const since = sim.week - LINE_TUNING.callbackWeeks;
  let situation: { personId: string; week: number; note: string } | null = null;
  let routine: { personId: string; week: number; note: string } | null = null;
  for (const personId of [...engineers].sort(compareCodeUnits)) {
    for (const entry of sim.people[personId]?.history ?? []) {
      if (entry.week < since || entry.week >= sim.week || !entry.note || !Object.hasOwn(CALLBACKS, entry.note)) continue;
      if (level.calledBack.includes(keyOf(personId, entry.week, entry.note))) continue;
      const found = { personId, week: entry.week, note: entry.note };
      if (entry.cause.kind === 'situation') {
        if (!situation || entry.week < situation.week) situation = found;
      } else if (!routine || entry.week > routine.week) routine = found;
    }
  }
  const best = situation ?? routine;
  if (!best) return null;
  level.calledBack.push(keyOf(best.personId, best.week, best.note));
  return { personId: best.personId, ...recall(best.personId, sim.people[best.personId]!.name, best.note) };
}
