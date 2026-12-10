---
parent: high-level-design
prefix: LOOP
---

# Turn Loop

## Context and Design Philosophy

The turn loop runs a career from its first week to its end. It holds the whole run as one value, accepts the player's inputs as commands, and calls the other components in the right order: the career level to begin and end each week and to apply choices in its moments, the situation engine to present and resolve situations, the simulation core to advance time, and the performance review when one is due. It decides nothing about management itself; every rule it applies belongs to another component.

A week plays as one **sequence of moments**: the career level's moments (a design review, a night page, an interview) and the week's story situations, together, in order through the week. The loop owns that sequence. It merges what the level and the situation engine produce, sorts it by day and time, and plays it one moment at a time.

Four principles shape it:

- **One run, one value.** The run state holds everything a run needs to continue: the simulation, situation engine and level states, the current phase, and the commands applied so far. It is plain data, so saving a run is writing it and loading is reading it back.
- **Every input is a command.** The player changes the run only by commands, applied one at a time by one function that returns the new run or an error. Because every component is deterministic, a run is reproducible from its seed, its content and its list of commands, which makes bugs reproducible and replays possible.
- **The phase decides what is allowed.** Each command is valid only in certain phases. A command the phase does not allow is an error, and the run is unchanged; the UI cannot put the run into an inconsistent state.
- **The week is played in order.** Only the current moment can be answered or let wait. A later moment, a callback to Monday on Thursday, then always follows what the player did earlier in the week, and the week reads as a story rather than a form filled in any order.

## The Run

| Part | Meaning |
|---|---|
| seed | The seed the run started from |
| level id | The active career level |
| level start week | The game week the active level began: 0 for the first level, the week of the handover for a level reached by promotion |
| earlier levels | Each level the run has left by promotion, with its final state and the simulation as it left it, so the end of the run can tell the whole career as each level saw it |
| simulation state | The simulation core's state |
| engine state | The situation engine's state |
| level state | The active career level's state |
| phase | `week`, `review`, `handover` or `ended` |
| week | The week's moments in the order they play: for each, whether it is the level's or a situation, its id, its day and time, its title (kept so the recap can name it after the level has moved on), and what happened to it: open, answered (with its reaction or aftermath line and, for a situation that goes back to an earlier choice, that situation's title, its week and the choice's label), waited, or expired |
| presented | The situations presented this week |
| last week | The recap of the week just ended: the level's recap, what happened to each of the week's moments, and what each of the level's habits moved that week, read from the week's change log by the action ids the level names for its habits, with what they moved the turn before, and on each answered moment what its answer moved, read from that answer's change log; empty until the first week ends |
| review | In the `review` phase, the review's result waiting to be acknowledged: rating, outcome, each measure with its verdict, the score, and the quarter's debrief records |
| toward promotion | What the active level's last acknowledged review said the next reviews can do toward promotion; none before the level's first review |
| ending | In the `ended` phase, why the run ended: `burnout`, `managedOut`, `stayed` or `completed` |
| commands | Every command applied successfully, in order; a command that failed changed nothing and is not recorded |
| progress log | For each project, its progress and scope as each turn began (the game week, the progress, the scope, and whether it had finished or been cancelled), so the UI can draw its burndown. Each turn's beginning records every active project, and a project that finished or was cancelled since its last record once more, so its line ends where it ended; a second record in one week replaces the first. Like the rest of the run it is rebuilt by replaying the commands, so a save does not carry it |

## Phases and Commands

**Week.** The week is open. The level has begun it (for the line manager, work has arrived and its moments are made) and the situation engine has presented this week's situations. The **current moment** is the first in the week's sequence that is still open. The player may:

- **plan**: a level-specific command that applies at once to the level (for the line manager, a habit change), passed to the level; allowed at any point in the week;
- **answer**: pick a choice for the current moment. A level moment's choice goes to the level, a situation's to the situation engine, and either applies at once against the current state. Answering any other moment is an error;
- **let it wait**: move past the current moment without answering it;
- **end week**: close the week (see *A Week*), allowed at any point. Moments not yet reached are let wait.

An earlier moment can leave a later level moment impossible to answer (the engineer on call for Thursday's page left on Tuesday). After every answer, the loop records as **expired** each level moment the level no longer reports open, as the situation engine expires a situation whose people are gone.

A level's moment can have a further step: when the level still reports it open after a choice (the senior manager's calibration settled over the curve, which then asks whether to argue or let the room trim), the loop keeps it open, with the first choice's reaction, so the next step comes straight after that reaction instead of being lost behind the week's later moments. A moment let wait is not an error. The level closes its own unanswered moments at the week's end, and the situation engine closes unanswered situations as ignored at its next selection.

**Review.** A review has been conducted; its result waits for the player. The only command is **acknowledge**, which applies the result: continue with the next week, promote, or end the run as managed out.

**Handover.** A promotion has been acknowledged below the highest level, and the next level is taking the run over. The next level offers its handover choices (for the senior manager, who leads the player's old team). The only command is **hand over**, with one of the choices: the next level takes the run over from the level below, the run's level becomes the next level and its level start week the current week, the player's stress falls a little (a new job's first weeks are a small fresh start, so a player who arrives exhausted is not exhausted for the whole level, while energy spent still carries over), and its first turn begins. A choice the next level rejects is an error, and the run is unchanged.

**Ended.** No command is allowed.

## A Week

A run begins with week 0 in the week phase. **Beginning a week**:

1. The level begins the week and supplies its moments, each with an id, a day and a time.
2. The situation engine selects situations for the level, up to its limit, each with a day and a time. The loop tells it how many moments the level has open this week, so a situation written for a week with nothing else in it comes only then.
3. The loop orders them into the week's sequence: by day, then by time (morning, afternoon, night). Within one day and time, urgent situations come first, then the level's moments, in the order the level gave them, and then the other situations; situations keep the order the engine selected them in. An urgent situation is one its author marked as needing the player before anything else, such as the first morning's onboarding, so it leads its slot rather than queuing behind routine work.

**End week** then does, in order:

1. Every moment still open in the sequence is marked let wait.
2. The level ends the week, returning the new simulation and level states and its recap. If the level returns an error, the command is an error and the run is unchanged.
3. The simulation advances by the level's time step.
4. The level's after-advance step runs, given the advance's change log and the recap the level returned in step 2, so the level can report what the simulation's own rules did that turn, such as a project's setback. A recap is made as the week ends, before the turn's weeks are played, so what those weeks did to the schedule would otherwise reach the player a turn late: a project that slides during a quarter would show late on its card at once and in the recap's list of what slipped only the quarter after. The step may return the recap completed with what the turn played, and that is the turn's recap. If it reports burnout, the run ends with `burnout`.
5. If the advance reached or passed a multiple of the level's review cadence, counted from the level start week, the loop asks the performance review for a result and enters the review phase. A level's time step need not divide its cadence: a monthly level reviewed every 13 weeks is reviewed after the advance that crosses week 13, 26 and so on, so no review is skipped.
6. Otherwise the next week begins.

A turn is one time step of the active level: a week at the line manager, a month of four weeks at the senior manager. The loop calls each turn a week in its commands (begin week, end week). A level moment's day counts from the turn's first Monday, so a month's moments run over twenty working days. The situation engine places a situation on a day of the week, Monday to Friday; at a longer step the loop spreads it over the turn, day *d* becoming day *d* × the weeks per step, so a month's situations do not all fall in its first week.

Whenever the loop selects or resolves situations, it tells the situation engine how many weeks remain until the next review is held: the weeks to the end of the step that reaches the next multiple of the cadence. With a one-week step, that is the cadence less the weeks since the last review. Content can then time evaluations to the review cycle. A level that oversees people says how closely, and the loop passes that along too, so a situation about how the player oversees someone can come only when it is true.

**Acknowledge** applies the review's result: `continue` begins the next week; `managedOut` ends the run; `stayed` ends the run, the player having reached the level's last review unpromoted; `promote` puts the run in the handover phase for the next career level, or ends it as `completed` when the player is at the highest level the game has. Acknowledging also keeps the review's standing toward promotion on the run, so the week screen can show the player where they stand between reviews, not only on the review screen they leave; a hand over clears it, since a new level's promotion starts over.

## Career Level Contract

Every career level provides the same operations, so the loop runs any level and a promotion can swap one for another:

| Operation | Purpose |
|---|---|
| parameters | Level id, time step in weeks, situations per week, review cadence |
| start | Create the simulation and level states for a new run from a seed |
| begin week | Prepare the turn and make the level's moments for it |
| moments | The week's level moments, each with its id, day, time, title and whether it is still open |
| plan | Apply a level-specific command at once to the level, or reject it |
| choose | Apply a choice for one of the level's open moments at once, returning new states, the change log and a reaction; or an error |
| end week | Apply the week's end, returning new states, the change log and the level's recap; or an error |
| after advance | Run the level's checks after the simulation advances, reporting burnout |
| scorecard | The level's raw measures |
| assess | The measures the performance review scores, each with its target, tolerance and direction, whether promotion is possible yet, how many reviews until it is, and how many reviews the level has left |
| view | What the player can see |
| situation facts | Optional: what the level knows about people that situations may read, which is the player's oversight of each person |
| handover choices | For a level reached by promotion: who or what the player chooses as the level takes the run over from the level below |
| take over | For a level reached by promotion: convert the run's simulation and the level below's state into this level's, given the handover choice, or reject the choice |

A level supplies these through an adapter over its own operations (for the line manager, see its design's *Turn Loop Contract*).

## Performance Review Interface

The loop calls the performance review with the level id, the simulation state, the level's assessment, and the situation engine's debrief records since the week of the player's previous rating (or since week 0, at the first review), together with a record marked ignored for each situation of the week just ended that is still open. The situation engine closes those only at its next selection, after the review, so without them the last week's unanswered situations would reach no review; their week keeps them out of the next review's window. The review returns a new simulation state (it rates the player), its rating, an outcome of `continue`, `promote` or `managedOut`, the player's standing, each measure with its verdict, the score, and the debrief records, all of which the run holds until the player acknowledges the review. How the rating and outcome are decided is the review's design. The review keeps no state of its own in the run: the simulation records every rating the player has had, so a rule that looks at earlier reviews (two strong reviews in a row, say) reads them there.

## Content

The loop is given the loaded situations with each command that needs them; they are not part of the run state. A run replayed with different content can therefore differ, which is expected: content decides which situations appear. A run saved with older content may hold an open situation the newer content no longer has; answering it is an error from the situation engine, and it closes as ignored when the next week begins.

## Dependencies

The loop is given the career levels it can run and the performance review as dependencies, rather than importing them. Tests can run the loop with a stand-in review, and the game can run before every level exists.

## Interface

| Operation | Input | Output |
|---|---|---|
| `newRun` | seed, content, dependencies | a run in week 0's week phase |
| `apply` | run, command, content, dependencies | the new run, or an error and the unchanged run |
| `replay` | seed, content, dependencies, commands | the run those commands produce from a new run |

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| How the UI drives a run | Commands applied by one function to one serializable run state | Separate step functions over a run object; the UI calling each component directly | One run value makes saving trivial; one list of commands makes runs replayable, which the HLD's determinism is for; phase rules live in one place. Step functions need their own logging for replay and spread phase checks around; the UI orchestrating components would put game rules in the presentation layer. |
| Shape of a week | One sequence of the level's moments and the situations, sorted by day and time, with urgent situations leading their slot, owned by the loop | The level and the situation engine each presenting their own list; situations after the level's moments; the level's moments always first within a slot | The HLD's week is a run of moments with story situations among them. Only the loop sees both sources, so only it can order them; a fixed source order would put Monday's situation after Friday's page. Within a slot, the level's moments first would put a routine check-in ahead of the first morning's onboarding; urgent content is written to come first. |
| Order of play | Only the current moment can be answered or let wait | Answer any open moment in any order | Callbacks and reactions assume what came earlier in the week has happened. Free order lets a Thursday scene resolve before the Monday one it refers to, and turns the week back into a form. |
| Choices and habits as commands | `answer` for every moment, level or situation; `plan` for level commands that change no moment, such as habits | Level moment choices as planning commands | The loop has to know which moment a choice answers to keep the order, so a choice is an answer whoever owns the moment. `plan` stays for what can happen at any point in the week. |
| Moments the player passes | Allowed, as letting it wait; closed by their owner (the level at the week's end, the situation engine at its next selection) | Require every moment to be answered | Letting things wait is a real management choice that the level and debriefs can name; forcing an answer removes it. |
| Recap | The level's recap and the outcome of every moment, held as the run's last week | The level's recap alone | The recap is where the week's consequences are explained; situations are part of the week. |
| Burnout before review | The burnout check runs before a due review | Review first | A burned-out player does not sit through a review; the run has already ended. |
| Promotion past the top level | Ends the run as `completed` | Keep playing the top level | The HLD ends a run on promotion past the top level; until more levels exist, the highest level the loop is given is the top. |
| Promotion below the top level | A handover phase with the next level's choices, then a hand over command | Hand over automatically; carry the choice in the acknowledge command | The handover is the player's first decision at the new level and deserves its own scene; a separate command keeps acknowledging a review the same at every outcome, and records the choice in the command list so a replayed run takes the same path. |
| Each project's progress over time | Recorded by the turn loop as each turn begins, on the run | Kept on each project in the simulation core; drawn from the change log; kept by the UI as the player plays | The simulation core moves projects and needs no history to do it; the change log holds one turn; the UI's own record would be lost on a reload. The loop sees every turn's beginning at every level, and the run is rebuilt from its commands, so the record costs the save nothing. |
| Review cadence at a later level | Counted from the week the level began | Counted from week 0 of the run | A level reached by promotion begins at whatever week the promotion came, which need not fall on its cadence; counting from its start gives it a full period before its first review. |

## Open Questions & Future Decisions

### Deferred
1. Undo within a week, which replaying the week's commands without the last one would make possible.
2. Whether the command list is trimmed for long runs, at the cost of full replay.

## References

- [High-level design](../../high-level-design.md)
- [Simulation core](../simulation-core/simulation-core-design.md)
- [Situation engine](../situation-engine/situation-engine-design.md)
- [Line manager level](../line-manager/line-manager-design.md)
