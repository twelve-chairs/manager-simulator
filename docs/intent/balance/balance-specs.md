# Balance Harness — Specs

Design: [balance-design.md](balance-design.md)

## Playing runs

- [x] **BAL-PLAY-001**: When the balance harness plays a run, it shall start a new run from the seed with the compiled situation content, the real career levels and the real performance review, and play up to 78 weeks or until the run ends.
- [x] **BAL-PLAY-002**: When the balance harness plays a week, it shall let the strategy change habits through plan commands at the start of the week, then for each current moment give the strategy only the level's view, that moment (its day, time, title, text and offered choices), the week and the run's review results, apply the choice or wait it returns, and end the week once no moment is open.
- [x] **BAL-PLAY-003**: When a review is waiting, the balance harness shall acknowledge it.
- [x] **BAL-PLAY-004**: If the turn loop refuses a command a strategy returns, then the balance harness shall fail with the strategy, seed, week and error.
- [x] **BAL-PLAY-005**: When the balance harness plays the same strategy and seed with the same content, it shall produce the same results.

## Better choices

- [x] **BAL-CHOICE-001**: The balance harness shall fail if a situation in the content, at any career level, other than one whose id starts with `onboarding-`, has no entry in the better-choice table, or its entry names a choice the situation does not have, or its entry is a rule that lists fewer than two choices, lists a choice the situation does not have, or has a case or default that picks a choice it does not list.
- [x] **BAL-CHOICE-002**: The balance harness shall fail if, for any career level, more than half of that level's situations in the better-choice table list their better choice first among their choices in the situation file, or more than half list it last, a situation whose entry is a rule counting toward neither.
- [x] **BAL-CHOICE-004**: The balance harness shall fail if a situation in the better-choice table has a better choice, or for a rule any choice the rule lists, with a single outcome whose effects include no cost: no lowering of a person's or team's motivation, trust or skill, of a project's progress or of the player's reputation, and no raising of anyone's stress, a team's attrition risk, or a project's risk or tech debt.
- [x] **BAL-CHOICE-005**: The balance harness shall fail if a situation whose entry in the better-choice table is a choice id has no choice other than its better choice with an outcome whose effects include a benefit: a raising of a person's or team's motivation, trust or skill, of a project's progress or of the player's reputation, or a lowering of anyone's stress, a team's attrition risk, or a project's risk or tech debt.
- [x] **BAL-CHOICE-003**: The balance harness shall fail if a situation in the content, at any career level, other than one whose id starts with `onboarding-`, has no wait debrief.
- [x] **BAL-CHOICE-006**: When a strategy meets a presented situation at any career level, the balance harness shall give it, with the moment, the people and teams the situation's scene names, as each bound role and the id of the person or team bound to it.
- [x] **BAL-CHOICE-007**: When sound practice, at any career level, meets a presented situation whose entry in the better-choice table is a rule, it shall pick the choice of the rule's first case whose test holds, or the rule's default when none does, a test reading only the band of a bound person's or team's stress or motivation as the level's view shows it, the band of the player's reputation or energy, a bound project's schedule, or a bound project's weeks to its deadline; or the first offered choice when that one is not offered.
- [x] **BAL-CHOICE-008**: The balance harness shall fail if, across the test suite's sound practice runs at every career level, a rule in the better-choice table is asked at least ten times and picks the same choice every time.
- [x] **BAL-CHOICE-009**: When the balance report runs, it shall print, for each career level, how many of the level's situations in the better-choice table have a rule as their entry, out of how many.

## Measures

- [x] **BAL-MEASURE-001**: When a run ends or reaches 78 weeks, the balance harness shall record, reading the run itself rather than the player's view, the run's review ratings, whether it ended promoted, burned out or managed out, and how many engineers rated meets or above quit.
- [x] **BAL-MEASURE-002**: When the balance harness compares strategies, it shall report for each the average review score, scoring every run over its six review slots (ratings counted `below` 0 to `outstanding` 4, a slot missed after burning out or being managed out counted 0, and a slot missed after a promotion counted as the last rating), the promotion, burnout and managed-out shares, and the average regretted quits over its runs.
- [x] **BAL-MEASURE-003**: When the balance harness compares strategies, it shall report sound practice with other habits (1:1s every week and light ceremonies) beside the others, and shall include it in no check.
- [x] **BAL-MEASURE-004**: When the balance harness compares strategies, it shall report for each the quiet-week share: of the line manager weeks its runs played, the share in which, after the strategy's habit changes, the week had no moment, neither a level moment nor a situation.

## Checks

- [x] **BAL-CHECK-001**: The balance harness shall fail unless sound practice's average review score exceeds every naive strategy's by at least the score margin its tuning sets.
- [x] **BAL-CHECK-002**: The balance harness shall fail unless sound practice's promotion share is at least the minimum its tuning sets.
- [x] **BAL-CHECK-003**: The balance harness shall fail if any naive strategy's promotion share exceeds the maximum its tuning sets.
- [x] **BAL-CHECK-004**: The balance harness shall fail if sound practice's burnout share exceeds the maximum its tuning sets.
- [x] **BAL-CHECK-005**: The balance harness shall fail if sound practice's quiet-week share exceeds the maximum its tuning sets.

## The senior manager

- [x] **BAL-SENIOR-001**: When the balance harness plays a senior manager run, it shall start a line manager run from the seed, hand it over to an outside hire, and play the senior manager level through the turn loop with the compiled situation content, the real career levels and the real performance review, for up to 36 months or until the run ends.
- [x] **BAL-SENIOR-002**: When the balance harness plays a senior manager month, it shall give the strategy only the level's view and the month's open moments with their choices, act only through plan and answer commands, and fail with the strategy, seed, month and error if the turn loop refuses a command.
- [x] **BAL-SENIOR-003**: When a senior manager run ends or reaches 36 months, the balance harness shall record its review ratings, whether it ended promoted, burned out or managed out, and its regretted attrition, and report for each senior strategy the average review score over six review slots and the promotion, burnout and managed-out shares, as it does for the line manager.
- [x] **BAL-SENIOR-004**: The balance harness shall report sound practice with skip-levels beside the other senior strategies, and shall include it in no check.
- [x] **BAL-SENIOR-005**: The balance harness shall fail unless, at the senior manager, sound practice's average review score exceeds every naive strategy's by at least the senior score margin, sound practice's promotion share is at least the senior minimum, no naive strategy's promotion share exceeds the senior maximum, and sound practice's burnout share is at most the senior maximum.
- [x] **BAL-SENIOR-006**: The balance harness shall fail if, at the senior manager, sound practice's managed-out share exceeds the maximum sound managed-out share.
- [x] **BAL-SENIOR-007**: When the balance report runs, it shall print the senior manager's table beside the line manager's.
- [x] **BAL-SENIOR-008**: When a senior manager strategy meets a presented situation, idle shall let it wait, hero and the delegator shall pick the first offered choice, the contrarian the last, and sound practice, with or without skip-levels, the situation's better choice from the better-choice table, by its rule when the entry is one (BAL-CHOICE-007), or the first offered choice when that one is not offered.
- [x] **BAL-SENIOR-009**: The balance harness shall check, over the suite's seeds and at least `calibrationSeeds`, that sound practice, which settles on the evidence and holds back those who can best bear it first, exceeds by at least `calibrationMargin` in average review score, and in its teams' final motivation, sound practice that lets the room trim at every calibration and sound practice that holds back those who can least bear it, and report it beside arguing whenever it can.

## The director

- [x] **BAL-DIR-001**: When the balance harness plays a director run, it shall start a line manager run from the seed, hand it over to an outside hire at the senior manager and at once to an outside hire at the director, and play the director level through the turn loop with the compiled situation content, the real career levels and the real performance review, for up to 12 quarters or until the run ends.
- [x] **BAL-DIR-002**: When the balance harness plays a director quarter, it shall give the strategy only the level's view and the quarter's open moments with their choices, act only through plan and answer commands, and fail with the strategy, seed, quarter and error if the turn loop refuses a command.
- [x] **BAL-DIR-003**: When a director run ends or reaches 12 quarters, the balance harness shall record its review ratings, whether it ended promoted, burned out or managed out, and its regretted attrition, and report for each director strategy the average review score over six review slots and the promotion, burnout and managed-out shares, as it does for the line manager.
- [x] **BAL-DIR-004**: The balance harness shall play the director strategies as the balance design's table states them, and report sound practice with a listening tour beside the others, including it in no check.
- [x] **BAL-DIR-005**: The balance harness shall fail unless, at the director, sound practice's average review score exceeds every naive strategy's by at least the director score margin, sound practice's promotion share is at least the director minimum, no naive strategy's promotion share exceeds the director maximum, and sound practice's burnout share is at most the director maximum.
- [x] **BAL-DIR-006**: The balance harness shall fail if, at the director, sound practice's managed-out share exceeds the maximum sound managed-out share.
- [x] **BAL-DIR-007**: When the balance report runs, it shall print the director's table beside the other levels'.
- [x] **BAL-DIR-009**: The balance harness shall check, over the suite's seeds and at least `askSeeds`, that sound practice at the director lands a share of the bets that came out at least `betMargin` above that of, and is promoted more often than, sound practice answering strategy bets by whoever asks, the easiest fit and the calmest senior manager every time.
- [x] **BAL-DIR-010**: The balance harness shall check, over the suite's seeds and at least `askSeeds`, that sound practice's average review score at the director exceeds by at least `reviewMargin` that of sound practice leading every troubled quarter's review with the wins and of sound practice promising more in each, and report it beside always standing by the dates and asking for time whenever it can.
- [x] **BAL-DIR-008**: The balance harness shall check, over the suite's seeds and at least `askSeeds`, that sound practice at the director keeps a share of the settled promises of asks it chose to back at least `askMargin` above that of sound practice answering headcount by the biggest ask, the most stressed group's ask, the calmest group's ask and whoever was refused last time; and that at least `askCardRuns` of sound practice's runs hold headcount planning with a choice.

## VP

- [x] **BAL-VP-001**: When the balance harness plays a VP run, it shall start a line manager run from the seed, hand it over to an outside hire at each of the three promotions, and play the VP level through the turn loop with the compiled situation content, the real career levels and the real performance review, for up to 12 quarters or until the run ends, acknowledging each review.
- [x] **BAL-VP-002**: When the balance harness plays a VP quarter, it shall give the strategy only the level's view and the quarter's open moments with their choices, act only through plan and answer commands, and fail with the strategy, seed, quarter and error if the turn loop refuses a command.
- [x] **BAL-VP-003**: When a VP run ends or reaches 12 quarters, the balance harness shall record its review ratings, whether it ended promoted, burned out or managed out, and its regretted attrition, and report for each VP strategy the same measures as for the director.
- [x] **BAL-VP-004**: The balance harness shall play the VP strategies as the balance design's table states them, and report sound practice with close review beside the others, including it in no check.
- [x] **BAL-VP-005**: The balance harness shall fail unless, at the VP, sound practice's average review score exceeds every naive strategy's by at least the VP score margin, sound practice's promotion share is at least the VP minimum, no naive strategy's promotion share exceeds the VP maximum, sound practice's burnout share is at most the VP maximum, and its managed-out share is at most the VP maximum.
- [x] **BAL-VP-007**: The balance harness shall check, over the suite's seeds and at least `askSeeds`, that sound practice at the VP keeps a share of the settled promises of asks it chose to back at least `askMargin` above that of sound practice answering them by the biggest ask and the calmest division's.
- [x] **BAL-VP-008**: The balance harness shall check, over the same seeds, that sound practice at the VP lands a share of its company priorities at least `leadMargin` above that of sound practice giving them to whoever asks, to the calmest division's director, or spreading them.
- [x] **BAL-VP-009**: The balance harness shall check, over the same seeds as BAL-VP-007, that sound practice's average review score at the VP exceeds by at least `disputeMargin` that of sound practice letting every leadership dispute wait and of sound practice siding with the function in every one, and report it beside always trading and always the company's needs.
- [x] **BAL-VP-010**: The balance harness shall check, over the same seeds as BAL-VP-007, that sound practice at the VP exceeds by at least `peerMargin` in average review score sound practice that lends for nothing at every peer's ask, that refuses every one, and that always asks for heads back, and that a share of what it is owed at least `peerKeptMargin` larger than the last's is made good.
- [x] **BAL-VP-006**: When the balance report runs, it shall print the VP's table beside the other levels'.
