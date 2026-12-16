# manager-simulator

A game that simulates the career of a software engineering manager, from line manager to senior manager (managing managers) to director and above (overseeing whole organizations).

## LID
- Mode: Full
- Version: 1.4.6

## Linked-Intent Development (MANDATORY)

**Consult the `linked-intent-dev` skill for ALL code changes.** All changes flow through the arrow of intent in one direction:

```
HLD → LLDs → EARS → Tests → Code
```

- **All changes**: consult the `linked-intent-dev` skill if your harness provides it; otherwise read `docs/lid/workflow.md` before making changes, and if it is missing and `## LID` records no decline, offer the user once to add it from https://raw.githubusercontent.com/jszmajda/lid/v1.4.6/plugins/linked-intent-dev/skills/update-lid/references/workflow-doc.md (on decline, add `- Workflow doc: declined` to `## LID`). The workflow in one line: HLD check → LLD → EARS specs → edge audit → failing tests first → code — inspected at each phase.
- **Bug fixes**: walk the arrow like any other change — find where behavior diverged from intent and cascade from there. No short-circuit.

Each phase's output is inspected — by the user or an inspector they name — before the next begins; ambiguous spec readings go back to the user. **Docs carry current intent, written to be read cold** — write each doc as if authored fresh today, from current intent alone: no narration of how it changed, no meaning that needs the conversation that produced it, no rebuttals to questions only a past discussion raised. Rationale, considered alternatives, and constraints a fresh author would independently write stay; record rejected alternatives and why in the LLD's Decisions & Alternatives table, not as asides in body prose.

**Memory vs. intent.** Before saving durable project knowledge to agent or tool memory, test whether it is project *intent* — would a fresh agent, in any tool, next session, need it to build this system correctly? If yes, record it in the arrow (HLD / LLD / EARS / decision doc), which travels and cascades — not in private, per-tool memory, where intent escapes the arrow. Knowledge about the user or how they like to work stays in memory.

### Navigation

| What you need | Where to look |
|---|---|
| High-level design | `docs/high-level-design.md` |
| Design tree (sub-HLDs, LLDs, their specs) | `docs/intent/` — one folder per node |
| EARS specs | beside each design doc as `{node}-specs.md` in the node's folder under `docs/intent/` |
| Decision docs | `docs/decisions/` (project-level) and `docs/intent/<segment>/decisions/` |

### Terminology

- **HLD**: High-Level Design — single project-level doc at `docs/high-level-design.md`.
- **LLD**: Low-Level Design — detailed component design doc in `docs/intent/`. The design layer is a recursive tree: the root is the HLD, leaf LLDs own EARS, and a component deep enough to outgrow one doc becomes a sub-HLD (HLD-shaped, owns no EARS) with children beneath it. "HLD" and "LLD" are roles by position; depth-2 (one HLD over flat leaf LLDs) is the default.
- **EARS**: Easy Approach to Requirements Syntax — structured one-line requirements beside each design doc as `{node}-specs.md` in the node's folder under `docs/intent/`. IDs are path-concatenated — the root-to-leaf path of the owning segment plus a number — so a prefix grep gathers a subtree. Markers: `[x]` implemented, `[ ]` active gap, `[D]` deferred.
- **Arrow**: the unidirectional chain from vision to code (HLD → LLDs → EARS → Tests → Code). Strictly a DAG of intent.
- **Arrow segment**: the territory owned by one leaf LLD — the LLD itself plus the specs, tests, and code that cite its EARS IDs. The boundary is the leaf prefix. Within-segment cascade is free; across-segment cascade pauses.
- **Cascade**: propagating a change downstream through the arrow so adjacent levels stay coherent.

### Code annotations

Annotate code and tests with `@spec` comments citing EARS IDs:

```
// @spec AUTH-UI-001, AUTH-UI-002
```

Place the annotation at the *entry point of the behavior's implementation graph* — the topmost function or module owning the specified behavior, not every helper. When a behavior spans multiple subsystems (UI + API + database, for example), annotate at the entry point in each subsystem. Tests follow the same rule: annotate the test that directly exercises the spec, not every inner assertion.

## Workflow

- Commit with `/commit` (`.claude/skills/commit/`): it checks the arrow, runs `npm run typecheck`, `npm run lint`, `npm test` and, when the game itself changed, `npm run test:e2e`, scans for secrets, reviews the diff against `.claude/rules/security-and-privacy.md`, commits per `.claude/rules/commit-messages.md`, pushes, then waits for the pushed commit's Deploy run and its SonarQube Cloud check and treats a failure of either as a failing test. Judge every check by its exit code, not by filtered output.
- `npm test` also checks the arrow (`tests/infra/arrow.test.ts`, `docs/intent/arrow/`): it fails when an `@spec` line cites an ID with no spec, when a spec marked `[x]` has no test citing it, or when `docs/lid-badge.json`, which the README's LID badge reads, is stale. After adding, removing or marking specs, run `npm run lid:badge` and commit the file it writes.
- `npm test` includes the balance checks (`tests/balance/`): scripted strategies play seeded runs, and sound practice must beat every naive strategy. A change to tuning, rules or situation content can fail them. Fix the game's tuning or content first; loosening a balance threshold needs its own justification. A new situation needs an entry in the harness's better-choice table. `npm run balance` prints the full table.
- Every push to `main` runs the typecheck, the tests and the build in GitHub Actions and publishes the game to `https://www.manager-simulator.io` (S3 and CloudFront, `infra/site.yml`, deployed by a role the workflow assumes through OpenID Connect) and to GitHub Pages, the old address, a page that sends visitors there; a failing check stops the deploy. Pull requests to `main` run the same checks without publishing. Two rulesets guard `main`. Force-pushes and deleting it are refused for everyone. A pull request needs the `build` check to pass before it merges; repository admins bypass that check, so `/commit` still pushes straight to `main`. Actions in `.github/workflows/` are pinned to commit SHAs.
- Every build is stamped with a version, `v<major>.<minor>.<commit count> (<commit>)`, shown on the start screen (UI-BUILD-004). The count rises by itself with every push to `main` and starts again from 1 at the commit that raises major or minor; raise major or minor by hand in `package.json` (and `package-lock.json`) when the game changes in a way worth naming. CI checkouts that build the game need `fetch-depth: 0`, or the build is stamped `unversioned`.
- `npm run playtest` plays whole runs with scripted players and checks every screen, plus scenarios, saves, phone width, dark mode and the keyboard (`playtest/`, a few minutes locally; runs promoted to senior manager, then to director, and then to VP, play on for up to three more years at each). Run it after a change to rules, tuning, content or the UI; it also runs weekly in GitHub Actions, together with `npm run balance` at 200 seeds. `PLAYTEST_URL=https://www.manager-simulator.io/ npm run playtest` plays the live site instead of the local build. Each run attaches a summary to the HTML report (`npx playwright show-report`), and the success-metric playtests (`playtest/metrics.playtest.ts`) attach and print a scorecard of proxies for the HLD's success metrics; only the reaction check fails the run, the rest are reported. Read the scorecard after a change to pacing, content or tuning. Human sessions follow `playtest/HUMAN.md`.
- `npm run playtest:ai` has a model play the game as a newcomer (`playtest/ai/`) and answer the human script, writing a report to `playtest-results/` (git ignores it). It plays on Amazon Ergo 1.0 through Amazon Bedrock with the AWS credentials in the environment (`aws login`), and costs money, so run it only when the user asks, and say roughly what a run costs first: Ergo reasons at a fixed effort, about 2,000 output tokens a decision, so a decision costs about a cent. `AI_MODEL=opus` or `AI_MODEL=sonnet` plays on Claude through the Anthropic API instead, with Anthropic credentials, interview included; `AI_INTERVIEW_MODEL` names the interview's model on its own. A run stops three turns after its first promotion, a senior manager's third month, unless `AI_UNTIL=director` or `AI_UNTIL=end` says otherwise, so a batch meant to judge the upper levels needs `AI_UNTIL=end`. `AI_SEEDS=137-142` plays several seeds, three at once (`AI_WORKERS`), interviews each player only at the end of its run (`AI_INTERVIEW=each` keeps the interviews after each promotion), and writes `playtest-results/ai/batch-<time>.md`, a row per seed, how many of each level's decisions had no valid reply (a level played mostly on fallbacks is named as not judged), and every seed's answer under each question; read that first, and bring the batch's judgment calls to the user as one list with how many seeds raised each; it never runs in `npm test`, the playtest suite or CI. A run whose decision requests are refused five times in a row stops, and its batch with it, and the summary says why. `playtest/ai-dry.playtest.ts` checks its driver with a fake client at no cost.
- `.mcp.json` defines a Playwright MCP server for exploratory checks in a real browser: an in-memory profile, navigation only to the local dev and preview servers and the live site, and a pinned version. Use it to look at and play the game while changing the UI; the end-to-end suite in `e2e/` is what guards against regressions.
- CodeQL scans the TypeScript on pushes and pull requests to `main` and weekly, and reports on the repository's Security tab. Treat a new CodeQL finding like a failing test.
- SonarQube Cloud analyses `main` on every push, and pull requests from this repository, in GitHub Actions (`.github/workflows/sonar.yml`, project `twelve-chairs_manager-simulator`, scope in `sonar-project.properties`), with the unit tests' coverage of `src/` from `npm run test:coverage`. It authenticates secretlessly: the job trades its GitHub OpenID Connect token for a short-lived Sonar token, so no Sonar token is stored in the repository or GitHub; automatic analysis stays off in SonarQube Cloud, since the two cannot both run. It holds `main` to the Sonar way quality gate on new code: A ratings for reliability, security and maintainability, every hotspot reviewed, at most 3% duplication and at least 80% coverage. Under coverage, the save-replay timing test allows three times as long (`COVERAGE=1`). Treat a failing gate like a failing test; `/security-audit` reads the ratings, issues and gate through the `sonarqube` MCP tools.
- Dependabot opens weekly grouped pull requests for the npm dev tools and the pinned actions, a week after each release. Merge one only once its checks pass, and read the release notes of anything that runs in CI.
- Audit the whole repo with `/security-audit` (`.claude/skills/security-audit/`) before a release or deployment.
- The repository is public: no secrets, no real people's data, no employer-confidential material.
