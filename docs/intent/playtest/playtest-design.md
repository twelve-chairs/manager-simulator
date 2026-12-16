---
parent: high-level-design
prefix: PLAY
---

# Success-Metric Playtests

## Context and Design Philosophy

The HLD's success metrics are about playtesters: whether they reach a promotion in their first session, whether they can trace a bad outcome to an earlier decision, whether a session feels like playing a game. Only people can answer those questions, so the project runs **human playtest sessions** from a written script (`playtest/HUMAN.md`). Human sessions are slow and happen rarely, so **scripted browser players** also measure a proxy for each metric on every playtest run: something visible on screen that has to be true for the metric to be met. A proxy that holds does not prove a metric is met; a proxy that fails shows that it cannot be met. Between human rounds the scripted players catch regressions, and in each round they tell the facilitator what to watch for.

This is test tooling: nothing in it ships in the game. It extends the existing playtests (see the UI design's *Build*): the same harness, the same fixed seeds, the same `npm run playtest`, and it can be pointed at the live site in the same way.

Four principles shape it:

- **The player's view only.** A scripted player acts only through the page's own controls and measures only what the page shows. Like the existing playtests, it seeds a run by writing a save with no commands, but it never reads the save or any game state after that. A proxy the player could not see would measure the game's internals, not the player's experience.
- **One heading per metric.** The automated scorecard and the human script use the same headings, one per HLD success metric, so a round of human sessions can be set beside the scorecard for the same version.
- **Hard checks only where the proxy is solid.** A proxy fails the playtest only when it follows directly from the metric and the game as designed always meets it. The softer proxies are reported, with no threshold, until human sessions show what their values should be.
- **Estimated time, not wall-clock time.** Scripted players click instantly, so session length is estimated from what a person would have to read and decide. The estimate is a model, and its constants are kept in one place.

## The Players

- **First-timer.** Plays the way a new player does: mostly sound choices, sometimes a random choice, sometimes letting a moment wait. It is the existing playtests' *mixed* player: on each moment it lets the moment wait one time in ten, picks a random offered choice two times in ten, and otherwise plays as the sound player does, with the same habits. Its randomness comes from its own seeded generator, so a run can be replayed.
- **Sound.** Plays the balance design's sound practice (`docs/intent/balance/balance-design.md`) on every moment, reading only the page: the default habits, with the growth focus on the engineer a *Help someone grow* goal names, or else one whose shown want is growth, or else the least skilled; work, interviews, work intake, check-ins, night pages and final evaluations by the balance design's rules, reading skill, stress, energy and reputation as the page's band words; and each situation's better choice from the balance harness's better-choice table, which the playtest passes to the page, or its first offered choice when that one is not offered. Where the table's entry is a rule, the page player evaluates it from the page as the harness does from the view: it finds who fills each role from the scene, which carries them for tooling, and reads each test from the cards and header, the band words of a person's or team's stress or motivation and of a person's skill, a person's want and personality, the player's reputation and energy, a project's schedule, and a project's deadline week against the current one. At the senior manager, the director and the VP it plays that level's sound practice from the balance design in the same way, as the sections below describe. It is reported beside the first-timer as a reference, and nothing is checked against it. Because it plays the strategy the balance harness measures, and sees what the harness's strategies see (the line manager shows them only bands), it receives the same review ratings at the line manager as the harness's sound practice on the same seed; a playtest checks this on the same seeds, so the two cannot drift apart unnoticed. Above the line manager no such check runs: the page player leads the organization its own career built, where the harness starts each level from outside hires, so the same seed plays a different level. The scorecard's sound player is still the balance design's: a stall the scorecard reports at a level is one the strategy the harness measures meets there.

Each player plays a fixed set of **twenty-four seeds**, from a new run until the run ends, at whichever level it ends. With fewer, one seed is a large share of every rate the scorecard reports, and a seed sitting at a threshold decides whether a change looks like it helped or hurt.

### At the senior manager

A run promoted from the line manager goes on at the senior manager, and every scripted player plays it too:

- **The handover.** The player picks the engineer who trusts them most among those who want growth, if one trusts them at least *trusting*; otherwise an outside hire. That is the choice sound practice makes: someone likely to grow into the role, or a manager who already has it.
- **Sound practice** plays the balance design's senior manager sound practice through the page: its habits, each situation's better choice as at the first level, and its rule for each of the level's own moments. It reads what that rule reads where the page shows it: a manager's skill band word and how they rate on their card, an escalation's weeks left and a surfaced problem's words in the scene, and calibration's proposed and delivered heads, the curve and each team's case in the calibration scene.
- **The first-timer** plays sound practice with its random choices and waits, as at the first level.
- **The naive players** keep their character: the hero steps in on every escalation and decides every dispute; the delegator lets managers handle everything and accepts every proposal; the decliner declines and refuses where it can; the waiter lets half the situations wait.

The playtests check the senior manager's screens as they check the line manager's: the month wording, the managers panel, the calibration scene, the recap, the review and the career summary.

### At the director

A run promoted from the senior manager goes on at the director, and every scripted player plays it too:

- **The handover** follows the senior manager's rule, among the player's managers: the one who trusts them most among those who want growth, if one trusts them at least *trusting*; otherwise an outside hire.
- **Sound practice** plays the balance design's director sound practice through the page: its habits, each situation's better choice, and its rule for each of the level's own moments, reading who asks for heads and whether their word has held, and who wants each bet and how well each group could carry it. It reads the senior managers', groups' and peers' band words on their cards, the goals' progress, a surfaced problem's words in the scene, and each ask's and bet's facts from the attributes headcount planning and strategy bets carry for tooling (UI design), which state what their words state.
- **The first-timer** plays sound practice with its random choices and waits.
- **The naive players** keep their character: the hero takes every decision itself and gives all the heads to the most stretched group; the delegator agrees to every ask and leads with the wins; the decliner refuses, holds heads back and funds no bet; the waiter lets half the situations wait.

The playtests check the director's screens as they check the senior manager's, with the quarter's wording: thirteen weeks a turn, a moment's place as its week of the quarter and day.

### At the VP

A run promoted from the director goes on at the VP, and every scripted player plays it too:

- **The handover** follows the same rule, among the player's senior managers.
- **Sound practice** plays the balance design's VP sound practice through the page: its habits, each situation's better choice, and its rule for each of the level's own moments, reading whose asks the plan's work calls for and whether their word has held, and who could carry the company priority and wants it. It reads the directors', divisions' and leadership team's band words and a division's project schedules on their cards, a moment's words in the scene, and each ask's and each possible lead's facts from the attributes annual planning and the company priority carry for tooling (UI design).
- **The first-timer** plays sound practice with its random choices and waits.
- **The naive players** keep their character: the hero asks for more, puts the first division on the priority, sides with the function, decides for directors at odds, cuts across and celebrates; the delegator asks for the plan, spreads the priority and keeps the all-hands short; the decliner pushes back on the priority and keeps the all-hands short; the waiter lets half the situations wait.

The playtests check the VP's screens as they check the director's.

## The Session Clock

The **estimated session time** at any point of a run is the sum of:

- **Reading.** The words of each scene, review and ended screen the first time it is shown, at **230 words a minute**. The team panel, the header and the habits panel are not counted, nor are the habit controls Before Monday shows: a player glances at them rather than reading them each time. Nor is anything inside a closed disclosure but its summary, since the scripted players never open one.
- **Deciding.** **4 seconds** for each moment answered or let wait.
- **Moving on.** **1 second** for every other click (Continue, Start week, Finish the week, acknowledging a review).

The three constants live together in the playtest code.

## Metrics and Proxies

### A promotion in the first session

The HLD sets a session at 20 to 60 minutes. For each run, the scorecard records the estimated session time at the first review that promotes the player, and records "not promoted" for a run that ends without one. It reports the share of first-timer runs promoted within 60 estimated minutes, the **target share**, which is half: the HLD's metric speaks of playtesters as a group, and some first sessions go badly in any game. The target share is kept with the clock's constants.

This is reported rather than checked. A promotion needs two strong reviews in a row from the third review on, so the earliest promotion is at week 39, and the share a first-timer reaches within an hour depends on pacing the scorecard is there to measure. It becomes a hard check once measured runs show the pacing meets the target share.

### Bad outcomes can be traced to earlier decisions

The **bad events** a player sees are: someone the player leads quitting (their card leaves its panel beside the scene, and the ended screen's career summary lists them as quit rather than let go or moved): an engineer on the line manager's team, or a manager, senior manager or director at the levels above, a review rated *partial* or *below*, a project shown as overdue, and the burnout warning. The **worse half** of a person's bands is *struggling* or *flat* for motivation and *strained* or *overwhelmed* for stress; the middle band is in neither half. For each bad event, the scorecard records whether a **warning sign** showed on screen in its **warning window**: the four weeks before it, or the weeks the run has had when it is younger than that, and always the last turn shown before it. Above the line manager a turn is a month or a quarter, and the page is looked at once a turn, so four weeks alone would hold no look before a quarterly review or a project first shown overdue at a quarter's start; the turn before is the last screen the player saw. At the line manager the turn before falls inside the four weeks, so the window there is unchanged.

- A quit: in the last four weeks the person's card was on screen, it showed them restless, or their motivation or stress in the worse half of its bands. A memory note does not count: almost everyone has one, so it would warn of nothing.
- A low rating: a project shown as behind or overdue, or the motivation or stress of someone the player leads, on their card, in the worse half of its bands: an engineer at the line manager, a manager, senior manager or director at the levels above. The scorecard's measures show only on the review itself, and goals show progress rather than a verdict, so neither can warn beforehand.
- An overdue project: the project shown as behind, or with its risk *elevated*, *high* or *severe*.
- The burnout warning: the player's energy shown as *tired* or *running on fumes*.

All four kinds are reported as the share of events that had a warning sign. Quits are also a hard check: the simulation makes every person restless for at least one step before they quit, and every card shows it (the simulation core's *Departure*, the UI design's *Restlessness*), so a quit with no sign on the person's card is a regression. The other three stay reported, because whether the signs before them are the ones a player reads is a question for human sessions.

### Choices feel consequential

**Hard check:** every answered moment is followed at once by its reaction, whose text is not empty. This is the HLD's "every choice gets a reaction at once", stated directly.

Reported: the share of answered moments that show at least one chip (a band that moved, a person who left or joined, or a new memory note), and the share of memory notes that a choice added and that are still on the person's card two weeks later, which is how the game lets people bring past choices up.

Small choices are texture. A quiet week's situations (an expense, a meeting's format, an intern, a tool someone built) are there so the job reads as a manager's week, and each moves a person a little, says so in a chip and the recap, and often comes back as a follow-up that names the earlier choice. Players, and AI players most of all, still say such choices did not matter, because no number they watch moved. That answer is expected, and is not by itself a reason to change the game; a human session that finds the same is.

### It feels like a game, not a test

No proxy can tell a game from a test, so nothing here is checked. Reported, as the shape a session has:

- Decisions per week: the mean, and the fewest and most in any week.
- The share of weeks with no decision at all.
- The longest run of consecutive moments of the same kind. A career level's moment is of its kind: at the line manager, the kind its title names before the colon ("Check-in: Ada" is a check-in); at the senior manager and the director, the kind its title's fixed wording names, around the names it carries ("… needs help" is an escalation, "… disagree" a dispute, "… is in trouble" a group in trouble). Each situation is a kind of its own.
- How often a situation comes back within 13 weeks of last being shown.
- The share of reaction texts that are distinct, across all the run's reactions.

### Promotion changes the job

The HLD asks whether a promoted player can name one thing they no longer do and one new thing they have to learn. The proxy is what the page offers on either side of the handover, in three parts a player could name:

- **Panels**: the panels a week shows beside the scene, by their headings ("Your team", "Your managers").
- **Habits**: the habits the habits panel offers, by their labels. A habit set per person counts once, with the person's name left out (oversight of each manager counts as "Oversight").
- **Kinds of moment**: the career level's own moments, by their kind as *The shape of a session* defines it. Situations are left out: every level has them, and their titles are each situation's own.

For each promotion a run reaches, the scorecard lists, in each part, what the level left showed and the level reached never did (what the player no longer does) and what the level reached showed and the level left never did (what they now have to learn). Across a player's runs it reports, for each promotion (line manager to senior manager, senior manager to director), each item with the number of runs it appeared in.

This is reported rather than checked. The two levels as designed differ in every part, so a check would only catch the handover breaking, which the senior manager playtest already catches; the proxy's use is to set what the page offered beside what human playtesters name when asked what changed.

### Skill can be learned

The balance harness checks this across hundreds of runs of the turn loop. The scorecard only reports the average review rating of the first-timer and the sound player as played in the browser, as a cross-check that the page does not change what the balance harness measures.

## The Scorecard

Each player's runs produce one scorecard, attached to the playtest's HTML report as JSON and printed as a table: one row per run with its seed and ending, then the measures under the headings above, with the hard checks marked passed or failed. A run's own summary is attached as well, so a failed check can be replayed from its seed.

## The Human Script

`playtest/HUMAN.md` is for a facilitator running a session with one player. It covers:

- **Setup:** the live site in a fresh browser profile, the version from the start screen written down, 30 to 60 minutes, the player thinking aloud, and no coaching.
- **Later sessions** for a player who wants to go on to a promotion they didn't reach: the same run, carried over by the browser's save or an exported one, played to the next promotion and a little beyond, a session for each. It records *Promotion changes the job*; *A promotion in the first session* is recorded from the first session alone.
- **What to watch for and note**, under each metric's heading: when the first promotion comes, moments where the player connects an outcome to an earlier choice or is surprised by one, choices they make without reading, and any time they say it feels like a quiz.
- **Questions to ask afterwards**, under each metric's heading, worded so that they don't lead the player. One asks, for each level they were promoted to, about a time they decided who got something: whether an upper level's choices are about people shows in whether they name someone, so the question names no one and no lever.
- **A record sheet** with the version and one space per heading, so a round of sessions can be compared with the scorecard for the same version.

## The AI Playtester

Between rounds of human sessions, an **AI playtester** plays the game as a newcomer would and answers the human script's questions afterwards. It is a third kind of evidence, between the scripted players, which know the game's rules and measure proxies, and people, whose experience is the thing measured: it reads only what the page shows, so it can show whether a newcomer can work out what to do from the words on screen, where the wording confuses, and what a player names when asked what changed at a promotion. It does not replace human sessions: it reads every word, never tires, and already knows a good deal about management, so it overrates clarity and underrates tedium, and its report says so.

**How it plays.** A Playwright run plays the real page from a new run, as the scripted players do. At each screen that asks for a decision (a moment, the scene before a turn, a handover, bets), the harness sends the model the screen as text, as assistive technology reads it: pictures the game hides from screen readers as decoration are left out, since the screen's words already say what they show, and a picture's captions read alone, without the picture, are noise a player never meets. The text is the header, the panels, the scene and its choices, each with a neutral handle numbered on the screen (`1`, `2`, `3`, and a habit's settings the same way; habits, calibration moves, placement targets, bets and groups numbered with a letter for their kind, `H1`, `M1`, `T1`, `B1`, `G1`, so a reply that changes a habit and calibrates at once cannot mix them up; the ways to settle a calibration over the curve are buttons on the screen like its choices, so they are listed among them, numbered on, and choosing one settles that way, where a handle of their own had players writing down how to settle as a rule of the harness rather than a decision) rather than its id in the game, since the game's ids name what a choice does in its own terms (`backUp`, `takeOver`) and a player reading them sees an answer key the page never shows; and everything the player read since its last decision, in order: the reaction to each choice, where people answer and bring up what happened before, and every recap and review, since a reaction, a review and a recap can all fall between two decisions. The model replies, in a fixed structured form the harness checks, with a short think-aloud and an action, naming what it picks by its handle, which the harness maps back to the game's id: a choice the screen offers, letting the moment wait, habit changes before a turn, set in the header's habits menu, which the harness opens and closes as a player would, or a placement of heads or bets. A reply that names something the screen does not offer is sent back once with the reason, and a second bad reply lets the moment wait. The harness makes the other clicks itself (Continue, Start, Finish, closing a recap, acknowledging a review), so the playtester spends its turns on decisions. A click or selection that has not finished within 30 seconds is a failed step, like a failed request: a control the page hides would otherwise hold the run until the test's own limit of hours, with nothing written.

**What it remembers.** Each reply carries the playtester's own notebook, a few hundred words it rewrites as it goes: what it has learned, what it suspects, what it would do differently. The notebook and the current screen are all it sees; it never sees the game's state, its code or this design. Each decision is a separate request, so a run's cost grows with its decisions, not with its length squared.

**Personas.** A run plays as one persona: a newly promoted manager, a seasoned engineer managing for the first time, or a sceptic who tries the edges. The persona and the game's framing (fiction, simplified, played from the screen) form a fixed system prompt, cached across the run's requests.

**The interview.** The playtester answers the human script's questions for the metrics it has reached, from its notebook, its think-aloud, the text of each promotion screen it has reached and the last weekend recap it read, under the same headings, so its report can be set beside human record sheets and the scorecard. A player sometimes writes its own heading, the script's with a summary of the questions after it; the answer is filed under the script's heading, or the batch summary would list it apart from every other seed's answer to the same questions. After a promotion it first plays the new level's first three turns, then is interviewed: the script's questions about how promotion changes the job can only be answered by someone who has done some of the new job. It is also interviewed when the run ends or reaches its limit before that. A recap is read between decisions and leaves the playtester's memory once it decides, unless its notebook kept something, so without the last one the script's question about the weekend recap is answered by players who say they never saw one. An interview whose reply cannot be read is asked once more, and if that fails too, each heading is asked on its own: a long run's transcript holds a great deal, and one passage can be enough to refuse the whole or break a long reply, which would otherwise lose every answer of a run that cost as much as the others. A refusal's reason is recorded from what the API says of it, its category and explanation, so a refused interview can be understood rather than only counted; a reply refused partway through its stream counts as refused, though the half-written reply it leaves cannot be parsed.

**The report.** A run writes a Markdown report and the run's transcript (every screen sent, every reply, every action taken) to a folder git ignores. The report opens with the version, persona, seed, model, how far the run got, the number of requests and the tokens they used, and the caveat that this is a model, not a person; then the interview, then each level's notable moments: the think-aloud where the playtester was confused, surprised, or chose against the better choice.

A run that an error stops, such as a request the API refuses for want of credit, writes its report and transcript of everything played so far before it fails, saying in how far it got that an error stopped it and what the error said. The requests it made were paid for; a report written only at the end would lose them. It holds no interview, since that would be one more request to a service that just failed.

A run the API refuses throughout is stopped the same way. When `refusalsToStop` (5) of its requests in a row come back refused, it stops as an error would, saying how many were refused and the last refusal's reason, and holds no interview. A refused decision otherwise falls back to waiting or the first choice, so a run refused at every request would play to its end on fallbacks alone, paying for every request and reporting a career no player chose. A refusal of that kind is rarely about one run: when one run of a batch stops on refusals, it leaves a mark beside the reports, every other run of the batch stops before its next decision, runs not yet begun do not start, and the batch summary says the batch stopped on refusals and why. A refusal can also come and go within a run, so that whole levels are played on fallbacks among real answers, which no run of refusals in a row catches. The batch summary therefore counts, for each seed and each level it reached, the decisions with no valid reply, and names each level where more than half had none as not judged: its outcomes and its answers about that level describe a player who never answered, not the game.

**Running it.** It runs only when asked, with `npm run playtest:ai`, never in `npm test`, the playtest suite or CI, so it spends nothing unless someone runs it. It reads the credentials the run's models need from the environment, AWS credentials for Amazon Bedrock and Anthropic credentials for Claude, and stops with a message, before any request, if they are missing; no key is ever written to the repository. A run is bounded: by default it plays to the first promotion and the new level's first three turns, and options take it further (to the director, or to the end), choose the persona and seed, and cap the number of decisions. It plays on Amazon Ergo 1.0 through Amazon Bedrock by default, at its global inference profile: a few times cheaper than Claude Sonnet 5.5 and billed to the AWS account. Bedrock's Converse API streams the reply, holds it to the reply's JSON schema, and caches the system prompt. Ergo reasons at one fixed effort whatever a request asks, and its reasoning is billed as output. An option plays on Claude instead, Opus 5.5 or Sonnet 5.5 through the Anthropic API with refusal fallbacks enabled, the interview included, and another names the interview's model on its own, so a batch can be played on Ergo and interviewed on Claude. The interview follows the decisions' model by default because a model the API refuses can lose a whole batch's interviews while its decisions played on the other: Opus once refused every heading of a batch Sonnet played in full. It retries a request that fails on the network or a server error up to six times with backoff, since one dropped connection would otherwise end a run that has already cost a few dollars. Those retries span seconds, and an outage lasts minutes: when they run out on a failed connection or a server error, the playtester waits a minute and asks again, up to thirty times, with the page where it was. Any other error, such as want of credit, would fail again however long it waited, so it ends the run at once.

**Many seeds.** One seed is one player's run, and a finding that holds across players is worth more than one that holds for one. A batch names several seeds and plays them as runs of their own, a few at once against one build, so a batch takes the time of its slowest few runs rather than all of them in turn. A batch interviews each player once, at the end of its run, by default: the end-of-run interview already asks about every promotion reached, and the interviews after each promotion are most of a run's cost on Opus beyond its decisions. A single run keeps them, and an option chooses either way. When a batch finishes it writes one summary beside the reports: a row per seed with how far it got and what it cost, then each of the script's questions with every seed's answer beneath it, so a complaint four players make reads as four answers under one question rather than four reports to compare. The header's promotion and goals panels are closed on the page, so a player reads them only by opening them; the playtester reads them as opened at each level's first decision and after each review, the moments a player looks, since read only while open they never reached it and its players said the promotion rule was stated nowhere. Each decision that had no valid reply is listed under the table with why each of its two replies was refused, as the transcript's note keeps it: a screen two players both fail to answer usually means its choices did not offer what they tried, and the reason says what that was without a rerun.

**What leaves the machine.** Only the text of the game's own screens and the persona prompt are sent, to Amazon Bedrock or the Anthropic API, whichever plays the run. The game itself still makes no network requests; this is test tooling, like the build, and its dependencies, the AWS SDK's Bedrock runtime client and the Anthropic SDK, are development dependencies the game never loads.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| How many seeds each player plays | Twenty-four | Eight | With eight, one seed was 12.5 points of the share promoted within an hour, and one sat a minute under it, so nearly any change that made the first level slightly harder moved that share from 63% to 50%: the scorecard measured one seed, not the change. Twenty-four make each seed about 4 points, for a few more minutes of local play. |
| Home | Its own leaf, beside the balance harness | A section of the UI design | It is a measuring instrument with its own measures and thresholds, as the balance harness is; the UI design already describes how the playtests run. |
| Checks | Hard checks on the solid proxies, the rest reported | A threshold on every proxy; report only | The soft proxies' right values are unknown until human sessions; failing on them would fail for reasons players may not care about. Reporting only would let a clear regression through, such as a choice with no reaction. |
| Quits with a warning sign | Reported as a share, and a hard check that every quit had a sign | Reported only; a hard check on a minimum share | Every quit is preceded by the restless sign by design, so one without it is a regression the check should catch; a minimum share would let some through. |
| Promotion within a session | Reported against a target share of half the first-timer runs | A hard check now | The level's pacing may not reach a promotion within an hour; a check that fails until the pacing changes would hide every other failure of the weekly playtest. |
| Session length | Estimated from words read and decisions made | Wall-clock time of the scripted run; a fixed number of weeks | Scripted players click instantly, so wall-clock time measures the machine. A fixed number of weeks ignores how much each week asks the player to read. |
| First-timer | The existing *mixed* player | A new strategy; the sound player | It already plays as a new player might, mostly well with some mistakes and waiting. The sound player would overstate how quickly a first session gets anywhere. |
| The sound player's rules | The balance design's sound practice, read from the page, with the harness's better-choice table passed to the page | The playtests' own sound player, with weekly 1:1s and its own list of better choices | The scorecard sets the page's results beside the balance harness's, which holds only if both play the same strategy. Weekly 1:1s cost enough energy that the harness promotes sound practice with them in far fewer runs, and a second list of better choices drifts from the table as situations are added. A rule in the table is data, so the page plays the same one; a rule the page could not evaluate would have the page play a different strategy from the harness's in exactly the situations reworked to depend on context. |
| The sound player above the line manager | Each level's balance sound practice, read from the page, with the facts a scene states in words also carried as attributes for tooling | Fixed rules per level (the first asks, the calmest group, the first bet); parsing the scene's sentences | Fixed rules ignore what each upper level teaches the player to read (who asks, whose word held, who wants a bet), so they play a weaker strategy than the harness measures, and the scorecard reports stalls sound practice does not meet. Sentences change with the writing; attributes holding the same facts let the page player read what a person reads without a parser per sentence. |
| A per-seed check above the line manager | None; the scorecard reports the upper levels | The page started at each level from outside hires, as the harness starts it, and checked seed by seed | The page player leads what its own career built, so its runs are not the harness's runs. Starting the page partway through a career would need a seeded save holding the earlier levels' handovers, a second way into the game for a check the scorecard and the balance harness already cover between them. |
| What the players read | Only the page | The save or the run state | The metrics are about what a player experiences; a proxy read from the game's state could hold while the screen hides it. |
| Human script | A Markdown file beside the playtests | In this design; a document outside the repo | A facilitator should not need to read a design doc to run a session, and the script should change with the game it tests. |
| Reaching a promotion with people | Later sessions on the same run, one for each promotion a player goes on to | A starting point at the senior manager for playtesters; asking only players promoted in one session | The metric is about the change itself, so the player has to have done the first job; a run started at the second level has nothing to compare. Most first runs end their first hour unpromoted, so asking only those promoted would leave the metric with few answers. |
| An AI playtester | A model plays the real page from its text, decision by decision, keeps its own notebook, and answers the human script's questions | A model reviewing transcripts of the scripted players' runs; a person-free replacement for human sessions | Only a player that chooses can show whether a newcomer finds the better choices from the words on screen; a reviewer of another player's choices cannot. A model is not a person, so it complements human sessions rather than replacing them. |
| How the AI playtester names what it can pick | A neutral handle per item, numbered on each screen, mapped back by the harness | The game's own ids; the choice's label as its name | The game's ids name what a choice does in the game's own terms and read as an answer key: a playtester listed ids it had not tried yet, and said the game felt like a test, which a human, who sees only the labels, would not. A label as the name is long and must match exactly, so replies would fail on small differences in wording. |
| An outage during a run | Wait a minute and ask again, up to thirty times | Resume a stopped run from its transcript; more SDK retries | The game's page holds still while the playtester waits, so nothing needs saving or replaying; resuming would need the notebook, the promotions and the page's save restored together, and starting the same run again. The SDK's backoff is capped at seconds, so covering half an hour with it would take hundreds of requests. |
| Requests refused throughout | Stop the run after five refusals in a row, and the rest of its batch with it | Play on with fallbacks; stop only the refused run; reword the prompt and retry | A run of fallbacks plays nothing worth reading and still pays for every request; one run refused throughout means the others will be too; a refusal is the API's decision, not a prompt to work around |
| When the AI playtester runs | Only on request, with credentials from the environment | In CI or the weekly playtest run | Each run costs money and gives different answers each time; it is a tool to reach for, not a check to keep green. |
| Which model plays the AI playtester | Amazon Ergo 1.0 on Amazon Bedrock by default; Claude Opus 5.5 or Sonnet 5.5 by option | Claude Opus 5.5 or Sonnet 5.5 by default; Claude Haiku 5.5; Amazon Nova Lite | Batches to the end on Claude ran out of API credit twice at about $11 each. Ergo costs $1 in and $3 out per million tokens against Sonnet's $2 and $10, and bills to the AWS account. Haiku 5.5 and Nova Lite cost less still but play as weaker models. Claude stays an option so a batch can be compared, or interviewed, on it. |
| Many seeds | Several runs at once against one build, an interview at the end of each by default, and one summary grouping every seed's answers by question | One seed at a time; every run's interviews after each promotion; reading each report on its own | Runs one at a time took most of an hour for a handful of seeds. The interviews after each promotion repeat what the end-of-run interview asks of every promotion reached. Reading reports one by one hides which complaints recur, which is what a batch is for. |
| How it remembers | A notebook it rewrites each decision, sent with the screen | The whole run's history in one growing conversation | A run is hundreds of decisions; a notebook keeps every request small and its cost flat, and makes what it learned readable in the report. |
| What counts as the job changing | Panels, habits and the level's own kinds of moment, each compared across the handover | Every heading on the page; moment kinds read from a mark the page adds for the playtests | They are what a player would name. Every heading would bury them under names of people and projects; a mark added for the playtests would be read by no player, and the title wording is what a player sees. |

## Open Questions & Future Decisions

### Deferred
1. Making *A promotion in the first session* a hard check, once the line manager level's pacing can meet it.
2. Thresholds for the reported proxies, set from the first rounds of human sessions.
3. Calibrating the session clock's constants against timed human sessions.

## References

- HLD: *Success Metrics*
- UI design: *Build* (the playtests)
- Balance design: the strategies the scripted players follow
