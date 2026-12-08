# Success-Metric Playtests — Specs

Design: [playtest-design.md](playtest-design.md)

## Playing runs

- [x] **PLAY-RUN-001**: When the success-metric playtests run, they shall play the first-timer and the sound player each on the same eight fixed seeds, every run from a new run until it ends, at whichever level it ends.
- [x] **PLAY-RUN-002**: The success-metric playtests shall act only through the page's controls and measure only what the page shows, reading no save or game state after seeding a run.
- [x] **PLAY-RUN-003**: When a first-timer meets a moment, it shall let the moment wait one time in ten, pick a random offered choice two times in ten, and otherwise make the sound player's choice, keeping the sound player's habits, drawing from its own generator seeded with the run's seed.
- [x] **PLAY-RUN-005**: When a scripted player reaches the handover, it shall choose the engineer who trusts the player most among those whose want it knows to be growth, if that engineer's trust is shown as *trusting* or better, and otherwise an outside hire.
- [x] **PLAY-RUN-006**: When the sound player plays the senior manager, it shall keep coaching oversight of every manager and fortnightly 1:1s, and choose: each situation's better choice from the balance harness's better-choice table, or its first offered choice when that one is not offered; coach on an escalation or a surfaced problem; move a head on a staffing request; agree on a dispute; give new work to the team with room; ask for the evidence on an approval; promote from the team when replacing a manager or adding a team; let a manager go at a final evaluation; and settle calibration by moving every head to what its team delivered.
- [x] **PLAY-RUN-009**: When a scripted player reaches the director's handover, it shall choose as at the senior manager's, among the player's managers; and when the sound player plays the director, it shall keep the default habits and choose: each situation's better choice from the better-choice table, or its first offered choice when that one is not offered; back the first set of asks for heads offered; fund the first bet on offer on the group with the lowest stress; re-plan work far past its date on a group in trouble when offered, and otherwise coach on a group in trouble or a surfaced problem; promote a new senior manager; let a senior manager go at a final evaluation; negotiate with a peer whose trust shows as *trusting* or better, and agree otherwise; split a large group promoting from it, and merge a small one; and tell the quarterly review straight.
- [x] **PLAY-RUN-010**: When a scripted player reaches the VP's handover, it shall choose as at the director's, among the player's senior managers; and when the sound player plays the VP, it shall put the leadership team first, set direction for its directors, and choose: each situation's better choice from the better-choice table, or its first offered choice when that one is not offered; ask for what the plan needs; put the division calmest as last surveyed on the company priority; broker a trade with a peer whose card shows *trusting* or better when one is offered, and settle a dispute for the company otherwise; have directors at odds settle it together; cut once; tell the all-hands what is hard; promote a new director; and let a director on a failed plan go.
- [x] **PLAY-RUN-011**: The playtest that plays the sound player up to the VP and beyond shall play it 390 pixels wide, and fail when any screen at any level is wider than that.
- [x] **PLAY-RUN-007**: When the sound player plays the line manager, it shall keep the default habits but the growth focus and the breather, set both as the balance design's sound practice does, and choose on each moment as the balance design's sound practice does, taking each situation's better choice from the balance harness's better-choice table and reading the page's band words where the balance harness reads the view's bands.
- [x] **PLAY-RUN-008**: When the sound player plays one of the success-metric playtests' seeds through the line manager, it shall receive the same review ratings as the balance harness's sound practice playing that seed.
- [x] **PLAY-RUN-004**: When the success-metric playtests play the same player and seed against the same build, they shall produce the same scorecard.

## The session clock

The worse half of a person's bands is struggling or flat for motivation, and strained or overwhelmed for stress.


- [x] **PLAY-CLOCK-001**: When a scene, review or ended screen is shown for the first time, the session clock shall add the time to read its words at 230 words a minute, and shall count no words from the team panel, the header, the habits panel, the habit controls shown Before Monday, or a closed disclosure other than its summary.
- [x] **PLAY-CLOCK-002**: When a scripted player answers a moment or lets it wait, the session clock shall add 4 seconds.
- [x] **PLAY-CLOCK-003**: When a scripted player makes any other click, the session clock shall add 1 second.

## A promotion in the first session

- [x] **PLAY-PROMO-001**: When a review promotes the player, the scorecard shall record the run's estimated session time at that review, if it is the run's first promotion.
- [x] **PLAY-PROMO-002**: When a run ends without a promotion, the scorecard shall record it as not promoted.
- [x] **PLAY-PROMO-003**: The scorecard shall report the share of first-timer runs promoted within 60 estimated minutes beside the target share of one half, and shall fail no check on it.

## Bad outcomes can be traced

- [x] **PLAY-TRACE-001**: When the ended screen's career summary lists someone as quit, the scorecard shall record whether their card, an engineer's on the team panel or a manager's, senior manager's or director's beside the scene at the levels above, showed in one of the last four weeks it was on screen the restless sign, or their motivation or stress in the worse half of its bands.
- [x] **PLAY-TRACE-002**: When a review is rated partial or below, the scorecard shall record whether, in the four weeks before it (or the weeks the run has had, when fewer), a project was shown as behind or overdue, or an engineer's motivation or stress in the worse half of its bands.
- [x] **PLAY-TRACE-003**: When a project is first shown as overdue, the scorecard shall record whether, in the four weeks before (or the weeks the run has had, when fewer), it was shown as behind or with its risk elevated, high or severe.
- [x] **PLAY-TRACE-004**: When the burnout warning is first shown in a run, the scorecard shall record whether, in the four weeks before (or the weeks the run has had, when fewer), the player's energy was shown as tired or running on fumes.
- [x] **PLAY-TRACE-005**: The scorecard shall report, for quits, low ratings, overdue projects and burnout warnings each, the share of events that had a warning sign, and shall fail no check on them.
- [x] **PLAY-TRACE-006**: When a run's ended screen lists someone as quit whose card showed no warning sign as PLAY-TRACE-001 defines it, the success-metric playtests shall fail, naming the seed and the person.

## Choices feel consequential

- [x] **PLAY-CHOICE-001**: When a scripted player answers a moment, the success-metric playtests shall fail unless the next scene is that moment's reaction with text that is not empty.
- [x] **PLAY-CHOICE-002**: The scorecard shall report the share of answered moments whose reaction showed at least one chip.
- [x] **PLAY-CHOICE-003**: The scorecard shall report the share of memory notes added by a choice that are still on the person's card two weeks later.

## The shape of a session

- [x] **PLAY-SHAPE-001**: The scorecard shall report, per run, the mean number of decisions per week, the fewest and the most in any week, and the share of weeks with none.
- [x] **PLAY-SHAPE-002**: The scorecard shall report, per run, the longest run of consecutive moments of the same kind, where a line manager moment is of the kind its title names before the colon, a senior manager or director moment of the kind its title's fixed wording names, and each situation is a kind of its own.
- [x] **PLAY-SHAPE-003**: The scorecard shall report, per run, how many times a situation was shown again within 13 weeks of last being shown.
- [x] **PLAY-SHAPE-004**: The scorecard shall report, per run, the share of its reaction texts that are distinct.

## Promotion changes the job

- [x] **PLAY-JOB-001**: For each promotion a run reaches, the scorecard shall record, for the level left and the level reached, the panels the page showed by their headings, the habits it offered by their labels with any person's name left out, and the kinds of the career level's own moments, and list, in each part, those the level left showed and the level reached did not and those the level reached showed and the level left did not.
- [x] **PLAY-JOB-002**: The scorecard shall report, for each promotion across a player's runs, each panel, habit and kind of moment that stopped or started appearing at it, with the number of runs in which it did, and shall fail no check on it.

## Skill can be learned

- [x] **PLAY-SKILL-001**: The scorecard shall report the average review rating of the first-timer's runs and of the sound player's runs.

## The scorecard

- [x] **PLAY-CARD-001**: When a player's runs finish, the success-metric playtests shall attach that player's scorecard to the playtest report as JSON and print it as a table, with one row per run giving its seed and ending, the measures under each success metric's heading, and each hard check marked passed or failed.
- [x] **PLAY-CARD-002**: When a run finishes, the success-metric playtests shall attach the run's own summary to the playtest report.

## The human script

- [x] **PLAY-HUMAN-001**: The human playtest script shall have a section for setup, and a heading for each of the HLD's success metrics, each with what to watch for and questions to ask afterwards.
- [x] **PLAY-HUMAN-002**: The human playtest script shall have a record sheet with a space for the version shown on the start screen and one for each success metric's heading.
- [x] **PLAY-HUMAN-003**: The human playtest script shall ask, of each level the player was promoted to, about a time they decided who got something and what came of it, naming neither headcount nor anyone, and its record sheet shall have a space for the answer at each.

## The AI playtester

- [x] **PLAY-AI-001**: When `npm run playtest:ai` runs without Anthropic credentials in the environment, the AI playtester shall stop with a message saying how to provide them, and make no request.
- [x] **PLAY-AI-002**: When the AI playtester reaches a screen that asks for a decision, it shall send Claude only the screen's text, leaving out what the screen hides from assistive technology (header, panels, scene, and each choice, habit, habit setting, calibration move, placement target, bet and group with a neutral handle numbered on that screen, never the game's id: choices `1`, `2`, …; a habit's settings `1`, `2`, …; habits `H1`, …; calibration moves `M1`, …, the first setting every team to what it delivered; placement targets `T1`, …; bets `B1`, …; groups `G1`, …, with a line saying that heads are placed and bets funded by the place and fund actions, the listed choices placing them all one way or declining every bet), with the screen's heading once, every reaction, recap and review the player read since its last decision, in the order read, the playtester's notebook and its persona prompt, and nothing of the game's state or code.
- [x] **PLAY-AI-003**: When Claude replies to a decision, the AI playtester shall accept only an action the screen offers, named by the screen's handles and mapped back to the game's ids (a choice by its handle, letting the moment wait, habit changes to offered options, or a placement, funding or set of calibration moves the scene accepts); it shall send an invalid reply back once with the reason, naming what the screen offers by its handles, and let the moment wait if the second reply is invalid too, recording in the transcript's note for that decision why each reply was refused (the reason it was sent back with, or why the client could not read it).
- [x] **PLAY-AI-004**: When a decision's reply is accepted, the AI playtester shall replace its notebook with the reply's notebook, kept to a tuned length, and record the screen as sent, what the player read since its last decision, the think-aloud and the action, by the game's ids, in the run's transcript.
- [x] **PLAY-AI-005**: The AI playtester shall make the screens' other clicks itself (Continue, Start, Finish, closing a recap, acknowledging a review) without a request.
- [x] **PLAY-AI-006**: When a run has played the tuned number of turns at a level it was promoted to, and when it ends or reaches its limit before then, the AI playtester shall ask Claude the human script's questions for the metrics the run has reached, under the script's headings, from the notebook, the think-aloud so far and the text of each promotion screen reached.
- [x] **PLAY-AI-011**: If Claude's reply to an interview cannot be read, then the AI playtester shall ask once more, allowing a reply of up to `interviewRetryTokens` tokens, and record the interview as unreadable only when that reply cannot be read either, saying why the client gave for each reply (refused, cut off at its allowance, or not in the reply format, with the first line of the error the reply could not be parsed with, when there was one).
- [x] **PLAY-AI-012**: When the AI playtester passes a promotion screen, it shall record how far the run got as promoted to the level that screen's title names ("You've been promoted to VP" is promoted to VP), whatever the level.
- [x] **PLAY-AI-007**: When a run ends or reaches its limit, the AI playtester shall write a Markdown report and the transcript to `playtest-results/`, the report opening with the version, persona, seed, model, how far the run got, the requests made and the tokens they used, and a note that the player was a model, then the interview, then the moments where the think-aloud showed confusion or surprise or the action went against the better choice.
- [x] **PLAY-AI-010**: If a request to Claude or a step in the page fails during a run, then the AI playtester shall write the report and the transcript of the run so far, with how far it got saying that an error stopped it and the error's message, hold no interview, and then fail the run.
- [x] **PLAY-AI-008**: The AI playtester shall play as one persona (a newly promoted manager, a seasoned engineer managing for the first time, or a sceptic), stop after its interview following the first promotion unless told to go on to the director (stopping after the interview following the second) or to the end, and stop after a maximum number of decisions, each set by an option.
- [x] **PLAY-AI-009**: The AI playtester shall call Claude Opus 5.5, or Claude Sonnet 5.5 for its decisions when the run's options ask for it (`AI_MODEL`), and for the interview the model the run's options name for it (`AI_INTERVIEW_MODEL`), or else the decisions' model, with adaptive thinking, a structured reply format, a cached system prompt and refusal fallbacks, every request streamed so that no reply allowance is refused as too long to wait for, retry a request that fails on the network or a server error up to six times with backoff, and treat a refused reply, or one it cannot parse as the reply format, as an invalid one.
- [x] **PLAY-AI-017**: If a request to Claude, decision or interview, still fails on its connection (a time-out included) or with a server error (status 500 or above) once its retries are spent, then the AI playtester shall wait `outageWaitSeconds` (60) and make the same request again, up to `outageWaits` (30) times for that request, logging each wait, before the failure counts as the request failing (PLAY-AI-010); any other error from the API shall count as the request failing at once.
- [x] **PLAY-AI-013**: When the run's options name several seeds (`AI_SEEDS`, a list of seeds and ranges such as `137-140,150`), the AI playtester shall play each seed as a run of its own, with its own report and transcript, against one build of the game, up to `AI_WORKERS` runs at once (three by default), and refuse options that name seeds both ways or name no whole seeds.
- [x] **PLAY-AI-014**: When the run's options ask for the interview at the end only (`AI_INTERVIEW=end`, the default for several seeds; `each` otherwise), the AI playtester shall hold no interview after a promotion, stop where `until` says as it otherwise would, and hold the one interview when the run stops, however it stops short of an error.
- [x] **PLAY-AI-015**: When the AI playtester has played several seeds, it shall write a batch summary to `playtest-results/` with a row per seed (seed, how far it got, decisions, requests, tokens, notable moments, and the file name of its report), the batch's total requests and tokens, and then each interview question with every seed's answer to it beneath, so an answer that recurs across seeds reads as one.
- [x] **PLAY-AI-016**: When a calibration screen offers ways to settle that answer the room, the AI playtester shall list them among the screen's choices, numbered on from them (after choices `1` to `3`, `4`, `5`, …), and require a calibrate reply to name one in its choice, refusing it otherwise, and take a choose reply naming one as settling that way with no moves; and, settling, shall press the way named if the page offers it after the moves, else the one settle button there, else the room's trim.
- [x] **PLAY-AI-018**: When a reply changes habits, the AI playtester shall open the header's habits menu if it is closed, set each habit there as a player does, and close the menu again before acting; and it shall treat a step in the page that has not finished within `actionTimeoutSeconds` (30) as a failed step (PLAY-AI-010).
- [x] **PLAY-AI-019**: If both of Claude's replies to an interview cannot be read, then the AI playtester shall ask each of the interview's headings on its own, once, with the same notebook, think-aloud and promotion screens, and record each heading's answers, or that heading as unreadable with the reason the client gave.
- [x] **PLAY-AI-020**: When Claude's reply is refused, a streamed reply refused partway through included, and the API says why, the AI playtester's client shall give as the reason the refusal's category and explanation, joined by a colon, or whichever of them the API gave.
- [x] **PLAY-AI-021**: If `refusalsToStop` (5) of a run's decision requests in a row are refused, then the AI playtester shall stop the run as one an error stopped (PLAY-AI-010), the error saying how many requests in a row were refused and the last refusal's reason.
- [x] **PLAY-AI-022**: When a run of a batch stops on refusals, the AI playtester shall stop each of the batch's other runs before its next decision as one an error stopped, saying that another run of the batch was refused throughout and why, start none of the batch's runs not yet begun, and say in the batch summary that the batch stopped on refusals and why.
- [x] **PLAY-AI-023**: When the AI playtester writes a batch summary, it shall give each seed's row how many of its decisions at each level it reached had no valid reply ("line manager 3/46, senior manager 67/71"), counting a promotion screen's decision at the level it promotes to, and shall then list each level of a seed at which more than `unjudgedShare` (half) of the decisions had no valid reply, as "**Not judged:** seed {seed} at {level}: Claude gave no valid reply to {n} of {m} decisions there, so it was played on fallbacks. Read that seed's answers about {level} as a player who never answered."
- [x] **PLAY-AI-024**: When the AI playtester writes a batch summary and any of its decisions had no valid reply, it shall list each such decision under the table, by seed, number, turn and title, with the reasons its note gives.
