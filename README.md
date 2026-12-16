<div align="center">

# Manager Simulator

**You just got promoted. Now five engineers, two projects and a pager are yours.**

A game about the career of a software engineering manager, where the people remember what you did and good management actually wins.

[![Play now](https://img.shields.io/badge/%E2%96%B6%20play%20now-in%20your%20browser-d98e04?style=for-the-badge)](https://www.manager-simulator.io/)

[![LID](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/twelve-chairs/manager-simulator/main/docs/lid-badge.json)](docs/intent/)
[![Deploy to AWS](https://github.com/twelve-chairs/manager-simulator/actions/workflows/deploy.yml/badge.svg)](https://github.com/twelve-chairs/manager-simulator/actions/workflows/deploy.yml)
[![CodeQL](https://github.com/twelve-chairs/manager-simulator/actions/workflows/codeql.yml/badge.svg)](https://github.com/twelve-chairs/manager-simulator/actions/workflows/codeql.yml)
[![Dependabot](https://github.com/twelve-chairs/manager-simulator/actions/workflows/dependabot/dependabot-updates/badge.svg)](https://github.com/twelve-chairs/manager-simulator/actions/workflows/dependabot/dependabot-updates)

[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=twelve-chairs_manager-simulator&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=twelve-chairs_manager-simulator)
[![Security rating](https://sonarcloud.io/api/project_badges/measure?project=twelve-chairs_manager-simulator&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=twelve-chairs_manager-simulator)
[![Reliability rating](https://sonarcloud.io/api/project_badges/measure?project=twelve-chairs_manager-simulator&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=twelve-chairs_manager-simulator)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=twelve-chairs_manager-simulator&metric=coverage)](https://sonarcloud.io/component_measures?id=twelve-chairs_manager-simulator&metric=coverage)

</div>

---

<p align="center">
  <a href="https://www.manager-simulator.io/"><img src="docs/images/week.png" alt="A line manager's week: two projects with their progress, forecast and an open burndown chart; a moment where an engineer pitches a risky idea, with four ways to answer; the team below, each with a face and a mood" width="900"></a>
</p>

## A week in the job

Monday morning, the project check-in: *Billing migration is behind. Re-plan it with the team, cut scope, move the deadline, or push on?*

Tuesday, a design review lands on your desk. You could do it yourself, but you're tired. Give it to Dario, who's strong and calm? Or to Lena, who'd be stretched by it and wants to grow?

> Dario shrugs. "Fine. But that's the third thing this week."

Wednesday night, the pager goes off and Ada is on call. Back her up, take over, or trust her with it?

Friday, the recap tells you who's more stressed, who learned something, what each of your choices and habits moved, and what slipped while you were busy, and when something is about to go wrong, what to watch next week. Next week, they remember.

## What makes it different

- **People, not spreadsheets.** Every engineer has a personality and a memory of what happened between you. The same choice lands differently on a quiet engineer and a blunt one.
- **Habits do the routine, so the week can be about the moments.** Decide who takes night pages, how often you hold 1:1s, who signs routine approvals, how much ceremony the team runs, whose growth you focus on and who gets a breather, then change them as the team changes.
- **Your energy is the budget.** Everything you take on yourself costs you. Push it to the edge for four weeks in a row and you burn out.
- **Consequences you can trace.** Push back on a design review and it comes back as tech debt. Ignore what someone wants and they start looking around. The quarterly review connects the outcome to the choices that caused it.
- **Good management actually wins.** On every build, a balance harness plays over a hundred seeded runs with scripted strategies, and the build fails unless sound practice clearly outscores always saying yes, always delegating, doing everything yourself and doing nothing.

## See it

<table>
  <tr>
    <td width="50%"><img src="docs/images/start.png" alt="The start screen: the career ladder from line manager to director and above"></td>
    <td width="50%"><img src="docs/images/handover.png" alt="The promotion handover: a picture of the team before and after, and the people who could lead it"></td>
  </tr>
  <tr>
    <td><b>Every promotion is a new job.</b> Start with five engineers and climb to running a whole organization.</td>
    <td><b>Promoted.</b> Now pick who leads the team you're leaving, and live with what that costs them.</td>
  </tr>
  <tr>
    <td><img src="docs/images/calibration.png" alt="Senior manager calibration: dots for the top ratings against the curve, and each team's case"></td>
    <td><img src="docs/images/director.png" alt="A director's quarter: groups with their projects and quit risk, a moment about a conference keynote, and the people above and beside you"></td>
  </tr>
  <tr>
    <td><b>Calibration.</b> Your teams hold five more top ratings than the curve allows. Whose do you hold back?</td>
    <td><b>Director.</b> Groups, strategy bets, peers who want things, and marketing wants a keynote.</td>
  </tr>
  <tr>
    <td><img src="docs/images/review.png" alt="The quarterly review: a rating on a five-step scale and every measure against its target"></td>
    <td><img src="docs/images/week-dark.png" alt="The week screen in dark mode"></td>
  </tr>
  <tr>
    <td><b>The review.</b> Every measure against its target, and how close you came to the next rating.</td>
    <td><b>Dark mode,</b> for the night pages.</td>
  </tr>
</table>

## Status

**Early development, and playable from start to finish.** Four career levels run in the browser, the whole ladder from line manager to VP.

**Line manager**, from your first day to promotion, burnout, being managed out, or two years in without the promotion:

- a week of short scenes: design reviews, customer requests, night pages, interviews, project check-ins, and authored story situations, including ones about growth and recognition that fill a well-run team's quieter weeks;
- six standing habits, quarterly goals from your manager and a review every 13 weeks;
- a guided first three weeks, and How to play on hand throughout.

**Senior manager**, once promoted: you choose who leads your old team, then run three teams through their managers, a month at a time:

- managers as people you coach, oversee, put on a plan or replace, and teams you see as their managers tell it, unless you look for yourself;
- escalations, staffing, disputes between teams, approvals and a fourth team to take on;
- written situations about managers: one who wants to go back to engineering, two up for one promotion, a public clash, a rumoured reorg, a hire below the bar, a manager who asks what it takes to step up, feedback that you hover, a manager who never takes leave, a transfer request, a dashboard that looks too good, two teams wanting one candidate, and, for a group that runs well, a practice across teams, a quarter on another team, next year's plan, a summer intern;
- calibration before each six-monthly review, and three years to earn the next promotion.

**Director**, promoted again: you choose who leads your old group, then run three groups through their senior managers, a quarter at a time:

- senior managers as people, and groups whose mood you see through a twice-yearly survey, or a listening tour;
- your executive and two peer directors, whose trust shapes your headcount and your bets;
- senior managers who each ask for heads, and promise something for them, twice a year beside the strategy bets you give someone to lead, groups in trouble to coach, take over, or, once their work is half a year past its date, re-plan or stop, groups to split or merge, and a quarterly review where you choose how honestly to tell a hard quarter, or who gets the credit for a good one;
- written situations about running an organization: a peer taking credit, the executive's pet project, a specialty group asking for time, a leak from your staff meeting, the cloud bill, naming a deputy, the promotion committee, a vendor outage.

**VP**, at the top: you choose who leads your old organization, then run three divisions through their directors, a quarter at a time, from a seat on the leadership team:

- directors as people, and divisions you see through the twice-yearly survey;
- your CEO and two peer VPs, and a habit that asks which team you put first, your function or the leadership team;
- annual planning against your peers for one company budget, whose heads your directors each ask for, a company priority each half for one of them to lead, peers who borrow your people and owe you for it, disputes at the leadership table, and one round of cuts to make well or badly;
- an all-hands when there is news, where you tell the whole function how things stand, or put one division's work in front of everyone;
- written situations about running a function: a demo for the board, the CEO going around you, a peer recruiting from your division, a reorg rumour, a director ready for more, a conference keynote, a security breach, the leadership offsite, an acquired team, an exception to a hiring freeze.

A promotion at the VP completes the run.

On a laptop or desktop screen the whole week fits the window: your work beside the moment (projects; teams, groups or divisions with their projects; bets; the year's plan) and the people as a strip of faces below, each opening that person's card, with the people above you beside them from director up. Your habits and How to play are a click away in the header. Projects sit on a timeline at every level, from the line manager's projects to the VP's company priority, each forecast to when it lands at its pace so far; press one's timeline for its burndown. Everyone you manage, and everyone above you, has a drawn face whose expression follows their mood and stress.

Your run saves in the browser after every move, and can be exported to a file and imported again.

**Next up:** a round of human playtests through all three promotions.

## Fiction, not advice

Manager Simulator is a game. Its people, companies and situations are fictional, and its outcomes are simplified for play. It is not management, career, legal or HR advice; don't use it to make real decisions about real people.

## Private by design

The game runs entirely in your browser. There are no accounts, no servers, no analytics and no network requests, and the page's Content-Security-Policy makes the browser enforce that. Your saved run stays on your machine. Found a security problem? See [SECURITY.md](SECURITY.md) for how to report it privately.

## How it's built

Plain TypeScript and the DOM: no framework and no runtime dependencies.

- **A deterministic simulation** of people, teams, projects and your standing. A run is fully reproducible from its seed and your choices, which is also how saves work.
- **Authored situations** written as Markdown files, compiled to data at build time and validated against a schema. Their outcomes are chosen by the state of the team, never by dice.
- **A version on every deploy**, shown on the start screen as `v<major>.<minor>.<commits since the last major or minor> (<commit>)`, so a report can be traced to the exact build.
- **[Linked-intent development](AGENTS.md):** every change flows from the design docs, through requirements and tests, to code. Start with the [high-level design](docs/high-level-design.md).

## Development

Requires Node.js.

```bash
npm ci              # install dependencies
npm run dev         # play locally at the address Vite prints
npm run build       # build the static game into dist/
npm run preview     # serve the built game
npm test            # run the unit tests once
npm run test:e2e    # build the game and play it in Chromium (first run: npm run playwright:install)
npm run playtest    # scripted players play whole runs, checking every screen and scoring the success metrics; PLAYTEST_URL=<site> to play a deployed copy
npm run playtest:ai # a model (Amazon Ergo on Bedrock) plays as a newcomer and answers the human script; needs AWS credentials and costs money (AI_PERSONA, AI_SEED, AI_UNTIL, AI_MAX_DECISIONS; AI_SEEDS=137-142 plays several seeds, AI_WORKERS at once, interviews each at the end (AI_INTERVIEW) and writes a batch summary; AI_MODEL=opus or sonnet plays on Claude instead, with Anthropic credentials)
npm run test:watch  # run the tests on every change
npm run typecheck   # check types
npm run lint        # lint with oxlint, including type-aware rules
npm run balance     # play 200 seeded runs per scripted strategy and print the balance table
```

Every push to `main` is typechecked, linted, unit- and end-to-end tested, built and published to [www.manager-simulator.io](https://www.manager-simulator.io/) (S3 and CloudFront, defined in `infra/site.yml`); the old address on GitHub Pages sends visitors there. Pull requests get the same checks. CodeQL scans the code on every push, and Dependabot keeps the dev tools and pinned actions up to date.

## Layout

| Path | Contents |
|---|---|
| `src/sim/` | Simulation core |
| `src/situations/` | Situation engine |
| `src/levels/line-manager/` | Line manager career level |
| `src/levels/senior-manager/` | Senior manager career level: the handover from a promoted line manager, managers and teams, habits, the month's moments, calibration, managers' plans, goals, recaps and reviews |
| `src/levels/director/` | Director career level: the handover from a promoted senior manager, groups and senior managers, the executive and peers, headcount, strategy bets, the quarterly review, goals, recaps and reviews |
| `src/levels/vp/` | VP career level, the top of the ladder: the handover from a promoted director, divisions and directors, the CEO and peer VPs, annual planning, the company priority, leadership disputes, cuts, the all-hands, goals, recaps and reviews |
| `src/levels/promises.ts` | The promises the player can make people, named by the history notes that make, keep and break them, for the recap's Your promises list |
| `src/levels/org/` | Mechanics shared by the levels that run an organization of aggregate units: generating leaders and outsiders, folding units at a handover, the engagement survey, drift, calibration, rating leaders, regretted attrition and usual answers to recurring cards |
| `src/loop/` | Turn loop |
| `src/review/` | Performance review |
| `src/save/` | Save / load: a run saved as its seed and commands, rebuilt by replaying them |
| `src/ui/` | Browser UI, with a renderer per career level; `index.html` at the root loads it |
| `src/actions.ts` | Player action catalogue: every career level's action ids, which situation content is checked against |
| `src/personalities.ts` | Personality catalogue: the traits career levels give people, which situation content is checked against |
| `content/situations/` | Authored situations: Markdown with YAML front matter, one per file |
| `tests/` | Tests for each component, beside the folders above (`tests/sim/`, `tests/levels/`, and so on) |
| `e2e/` | End-to-end tests: the production build played in Chromium with Playwright, and an automated accessibility check (axe-core) on its screens |
| `playtest/` | Playtests: scripted players of different styles play whole runs from fixed seeds, with every screen checked, and a scorecard of proxies for the HLD's success metrics |
| `playtest/HUMAN.md` | The script for a human playtest session, under the same success-metric headings as the scorecard |
| `playtest/ai/` | The AI playtester: a model (Amazon Ergo on Bedrock, or Claude) plays the real page as a newcomer, decision by decision, and writes a report to `playtest-results/` |
| `.mcp.json` | A Playwright MCP server for AI-assisted exploratory testing in a real browser |
| `tests/balance/` | Balance harness: scripted strategies play seeded runs at each career level to check that sound management outperforms naive habits |
| `scripts/` | Build-time tools: the situation content compiler and the version stamp |
| `.github/workflows/deploy.yml` | Typechecks, tests and builds every push and pull request, and publishes the game to www.manager-simulator.io from `main`, with a page at the old GitHub Pages address sending visitors there |
| `public/` | Files copied to the site's root as they are: the icons, the link preview image, the web app manifest, `robots.txt` and the sitemap |
| `art/` | SVG sources of the icon and the link preview; `scripts/render-art.sh` renders them into `public/` |
| `redirect/` | The page the old GitHub Pages address serves, sending visitors to www.manager-simulator.io |
| `infra/site.yml` | The hosting stack: the S3 bucket, CloudFront distribution and security headers, the bare-domain redirect, certificate, DNS records and the deploy's role |
| `.github/workflows/codeql.yml` | CodeQL code scanning |
| `.github/dependabot.yml` | Weekly dependency and action updates |
| `vite.config.ts` | Build configuration, including the plugin that compiles situations into the page |
| `docs/images/` | Screenshots of the game, for this README |
| `docs/lid-badge.json` | The LID badge's numbers, written by `npm run lid:badge` and checked by the tests |
| `docs/high-level-design.md` | Project-level design |
| `docs/intent/` | Component designs and their requirements (EARS specs) |
| `docs/decisions/` | Project-level decision records |
| `docs/references/` | Source material the design draws on |

---

© 2026 Twelve Chairs Software. All rights reserved.
