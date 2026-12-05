# The Arrow's Health

## Context

The project is built by linked-intent development: every behaviour has an EARS spec in `docs/intent/`, a test that cites it with `@spec`, and code that cites it too. Two things can quietly go wrong. Code or a test can cite a spec ID that no longer exists, and a spec can be marked implemented with no test holding it. Both are found today only by the commit skill's check, which a person reads and can miss. The repository is public, so its README is also where a visitor learns how the project is built; a badge showing the arrow's health says it in one glance.

## Design

A script, `scripts/lid-badge.ts` (`npm run lid:badge`), reads the arrow:

- **Specs**: every EARS line in a `*-specs.md` file under `docs/intent/`, by its marker: `[x]` implemented, `[ ]` an open gap, `[D]` deferred.
- **Citations**: every ID named on an `@spec` line in `src/`, `tests/`, `e2e/` and `playtest/`.
- **Tested**: an implemented spec cited by at least one test (`tests/`, `e2e/`, `playtest/`).
- **Dangling**: a cited ID with no spec.

It writes `docs/lid-badge.json` in the form shields.io's endpoint badge reads: the label `LID` and the message `{specs} specs · {percent}% tested`, the percent of implemented specs that are tested, rounded down so 100% means every one. The colour is green at 100%, yellow below, and red while any citation dangles, whatever the percent. The README shows the badge through shields.io, linking to `docs/intent/`. The game is untouched: the badge is an image the README's viewer loads, not anything the game requests.

A unit test reads the arrow the same way and fails when a citation dangles, when an implemented spec has no test, or when the committed `docs/lid-badge.json` is not what the script would write now. Its message names the fix, so a commit that adds a spec is reminded to regenerate the badge, and the badge cannot drift from the truth.

## Decisions & Alternatives

| Decision | Chosen | Alternatives | Why |
|---|---|---|---|
| Where the badge's numbers come from | A JSON file in the repository, read by shields.io's endpoint badge | A static badge; a file published by CI to the site | A static badge goes stale silently. Publishing from CI would put a non-game file on the game's site and need a write the deploy does not make today. A committed file, checked by a test, is always what the code says. |
| What counts as tested | Cited by a test, e2e test or playtest | Covered lines; passing tests per spec | Citation is what the arrow promises and what the commit skill already checks; coverage is reported separately by SonarQube Cloud. |
| Percent rounding | Down | To nearest | 99.95% must not read as 100%. |
