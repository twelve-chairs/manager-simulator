---
parent: high-level-design
prefix: UI
---

# Presentation / UI

## Context and Design Philosophy

The UI is the browser page the player plays on. It shows the run (the week's moments one at a time, the team as people, the habits and goals, a review when one is due) and turns the player's clicks into turn loop commands. It holds no game rules: every rule lives in the simulation core, the situation engine, the career level, the turn loop or the performance review.

Four principles shape it:

- **A view over the run.** The run is one value. After every command the UI redraws the screen from the new run; it keeps no copy of game state that could drift from it. The only state it holds is where the player is looking: whether they have read the reaction to their last choice, and whether they have closed last week's recap.
- **People first, numbers second.** A choice's result leads with what the person said or did, the reaction or aftermath line; what changed follows as short secondary chips ("Carmen: more stressed"). This is the HLD's tenet *show it through people over through numbers*.
- **Text, never HTML.** Every string from content, the simulation or the player reaches the page through `textContent` or an attribute set as text. The UI never parses HTML from a string, so a situation file or a name cannot inject markup or script.
- **No runtime dependencies.** The page is built from plain DOM calls through a small helper. A framework would add the project's first runtime dependency for screens that are mostly lists, buttons and selects.

## The Start Screen

The start screen sells the game's core idea, that every promotion is a new job, by showing the climb itself. In order, it shows:

1. A small picture of the job: the player's face at the top of an org chart, joined to five engineers below, each with their own mood, one of them strained. It is drawn with the game's faces, so the first thing a player sees is the people they will manage.
1. The game's name, and the line **Every promotion is a new job.**
2. The pitch: "Start with a team of five engineers and a pager. Earn your way to managing managers, then a whole organization, and learn a new job at every step."
3. Two buttons: **Start a new game**, the primary button, with a play triangle, which begins a run; and **Load a saved game**, a secondary button with the upload arrow the header's load button uses, that opens the browser's file picker for an exported save and loads it as the start screen's import does (see *Saving*). The file input itself is hidden behind that button; a bare "Choose File" control reads as a form, not a game.
3. What a turn holds, as four tiles under the buttons, so a newcomer sees what playing is before they press start: **Moments** ("Each week brings a few: a page at night, a request, someone at your door. You choose."), with a speech bubble; **Projects** ("Land them by their deadlines, while risk and tech debt push back."), with two timelines drawn as the week screen draws them, one on schedule and one running late; **People** ("Keep the ones you would want to keep: their mood and stress are yours to watch."), with three of the picture's engineers; and **Reviews** ("Your own manager rates you. Strong reviews in a row, and you climb."), with a clipboard. The pictures are hidden from assistive technology, since the titles and sentences say the same.
4. The **career ladder**: one rung per career level, drawn bottom to top so the player sees the climb from where they start. Each rung names the level, who the player manages there and how long a turn lasts, and is drawn in the accent colour when the game has that level's module, or muted and marked **Coming later** when it does not; a playable rung needs no label, since playing is what the page is for. The playable rung is drawn in the accent colour; the others are muted.
5. In small print, the disclaimer, the version and the copyright notice: **© 2026 Twelve Chairs Software. All rights reserved.** The year is the year the game was first published; the game is not open source, and the repository has no license that grants reuse.

| Rung | You manage | Each turn is |
|---|---|---|
| Line manager | a team of five engineers | a week |
| Senior manager | several teams, through their managers | a month |
| Director and above | an organization | a quarter |

A rung reads as two sentences under its name: "You manage a team of five engineers. Each turn is a week." Beside the sentences, each rung shows who that is, in faces: five engineers at the line manager; three managers, each with a row of dots for their team, at the senior manager; and three leaders over larger blocks of dots at director and above, so the climb reads as the same people seen from further away. 

The rungs follow the HLD's table of career levels. Which rungs are playable is read from the levels the game was started with, not written into the text, so a level lights up when its module ships. Each rung names the level modules it stands for: line manager is `line-manager`, senior manager is `senior-manager`, and director and above is `director` and any other level module, since that rung may span several levels (such as director and VP); a rung is playable when the game has any of its modules. The ladder is an ordered list from line manager upward; only the drawing runs bottom to top, so a screen reader reads the climb in order.

On a wide screen the pitch and buttons sit on the left and the ladder on the right, on an opaque panel so the background pattern stays behind it; at phone width they stack, ladder below the buttons. The ladder stays the one strong element: the picture above the name is small and the rungs' faces smaller still. The faces blink as they do in the game, and are still when the system asks for reduced motion. The pictures are decoration: hidden from assistive technology, since the words say the same.

## The Disclaimer

The start screen carries this text, in small print below the career ladder, readable in both themes and at phone width:

> Manager Simulator is a game. Its people, companies and situations are fictional, and its outcomes are simplified for play. It is not management, career, legal or HR advice; don't use it to make real decisions about real people.

It says on the page what the HLD's non-goals say in the design: the game teaches through play and makes no claim that its outcomes predict real ones. It sits on the start screen because every run begins there and a returning player passes it again whenever a run ends.

## Versions

Every build is stamped with a version, so a player's report or a screenshot can be traced to the code that produced it. The version is `v<major>.<minor>.<count> (<commit>)`: the major and minor numbers come from `package.json`'s `version` field and are raised by hand when the game changes in a way worth naming; `<count>` is the number of commits since the one that set the current major and minor, counting that one, so every push to `main` deploys a higher number than the last and a new major or minor starts again from 1; `<commit>` is the short hash of that commit. The start screen shows it as "Version v0.2.5 (93face2)".

The build reads the count and hash from git. A build without the whole history (no git, or a shallow clone, which would count too few commits) is stamped `unversioned` rather than given a wrong number, and the development server shows `development`. The deploy and playtest workflows check out the whole history so that what they build carries a real version.

## Emphasis in Situation Text

Situation text may use Markdown emphasis, `*like this*` or `_like this_`, and nothing else. The UI shows emphasis as italic by splitting the string and wrapping each emphasized span in an `em` element whose text is set with `textContent`. This is not HTML parsing: no other markup has any meaning, and an unmatched marker shows as written.

## Screens

The screen follows the run's phase:

- **Start**: the page a new player lands on, which has to make them want to play: the whole career climb, which levels can be played, **Start a new game** and **Load a saved game**, and in small print the disclaimer and the version (see *The Start Screen*). The seed is not shown.
- **Week** (week phase): a header and a team panel around a **scene**, the one place the player's attention goes. The scene shows, in order:
  1. **Before Monday**, in the first week only, until the player starts the week: the habits with a line on what each does, so the player sets how they run the team before anything arrives, and a line saying How to play is behind the **?** at the top.
  2. **Last week's recap**, set at the weekend, after a week has ended, until the player closes it with **Start week N** (see *The Recap*).
  3. The **current moment** (the turn loop's first open moment): where and when it happens ("Tuesday morning", "Wednesday night"), its title and text, and a button per choice. A line manager moment shows its difficulty as a word where it has one, and a choice that gives work or an interview to an engineer shows that engineer's skill and stress words beside it, so the player can choose without leaving the scene. A **Let it wait** button sends the wait command.
  4. After the player answers, the **reaction**: the moment's reaction or aftermath line, the change chips, a line for each later moment the answer made impossible ("Thursday night's night page has passed"), and **Continue**, which moves on to the next moment. An expired moment says the moment passed because something changed.
  5. When no moment is open: "That's the week", set at the weekend, since a Friday night page can come before it, with **End the week**; above the line manager, the words name the month or the quarter.

  The moment is pictured too. Its time of day has an icon before it: a sun for morning, a low sun for afternoon, a moon for night. A situation that is about people the strip shows lists them under its title by their faces, so the player sees who is in the moment before reading it. A choice that gives the work to someone, or asks someone, has that person's face before it. In the reaction, each change chip about a person starts with their face, faded for someone who has left. Every face is a copy of the one the strip shows, so a level that shows no engineers never draws one here; all are hidden from assistive technology.

  While a moment or its reaction is showing, an **End the week** button is also available beside the scene; ending early lets the rest of the week wait. The other scenes leave it out: Before Monday and the recap each lead into the week with their own button, and "That's the week" has its own End the week.

  Which of these the scene shows is read from the run where it can be: Before Monday and the recap show only until a moment of their week has been answered or let wait, so a reload returns the player to where they were, and a reaction, which only the page remembers, is never shown twice. Whenever the scene changes, keyboard focus moves to the scene's heading (a habit change keeps focus on its control), so a player on the keyboard or a screen reader follows the week from scene to scene.
- **Header**, on every week screen: the week number and the weeks until the next review, for the week the scene is about (while the recap shows, the week it recaps, so the weeks to review count from the end of that week); a strip of the five days, marking the current moment's day and the days already past; the player's energy as a meter and a word, and reputation as a word; at the burnout threshold the word is **at the edge** rather than a band word, and once the player has ended a week there, a warning under it counts the weeks toward burnout ("You've ended 2 weeks at the edge. 4 in a row and you burn out."); and while energy is running on fumes, before any week has ended at the edge, an earlier warning says "You're close to the edge. Take something off your plate.", while there is still time to ease off; where the player stands toward their own promotion, in the review screen's words ("One more review rated exceeds or better and you'll be promoted."), from the level's last review, or "Promotion opens at your third review, then takes two reviews in a row rated exceeds or better." before its first, since a rule seen once a quarter on the review screen is easy to lose, and the ratings the player gives engineers use the same words as their own; and the review period's goals, each with its progress.
- **Team panel**, on every week screen, as a strip across the bottom (see *The Week Screen's Layout*): a chip per engineer with their face, name and mood, each opening a card with their face (see *Faces*), their name, role and personality; their motivation and stress as words ("seems strained"); skill as a word; their want once a 1:1 has revealed it; and their memory, the latest notes of what happened between you, newest first. A card gives tenure as "1 week here" or "N weeks here". Below the cards, open vacancies with their interview counts ("1 interview so far"), and the team's projects with progress against scope as words and a bar, deadline, schedule status as words (on schedule, behind, overdue), and risk and tech debt as words.
- **Habits panel**, on every week screen, behind **Your habits** in the header (see *The Week Screen's Layout*): each habit with a control to change it, sending a plan command at once. A habit that names an engineer offers the team's engineers by name.
- **Review** (review phase): the outcome in plain words (continuing, promoted, staying a line manager after the last review, or being managed out), so the player knows what acknowledging will do; the rating, and the ceiling's reason when one held it down; how near it came to the ratings either side ("One measure a step better would have made it outstanding."); where the player stands toward promotion ("One more review rated exceeds or better and you'll be promoted.", "Promotion takes two reviews in a row rated exceeds or better, and three are left at this level.", with "It's your last review at this level." after one more when it is, so the player sees the window narrowing before it closes, "Promotion opens in 2 reviews, then takes two in a row rated exceeds or better.", "There aren't enough reviews left at this level for a promotion."); the plan's next step when the player is on one ("One more review rated partial or below puts you on an improvement plan.", "One more review rated partial or below and you'll be managed out."); each measure by a plain name, its value in words and its verdict in words ("above target"), with the number and target in small print beside it for players who want them (a goal is named by its text, and its value is met or missed); the score in small print beside the rating, from −1 to 1, for players who want it; the quarter's debriefs (each situation's title, or its id when the loaded content no longer has it, with what happened in the words the recap uses: "You dealt with it" with its debrief text, "You let it wait" with the situation's lesson for waiting when it has one, or "It passed before you got to it"), and an **Acknowledge** button.
- **Handover** (handover phase): the promotion in plain words, and the one call the player makes as they leave their team: who leads it now (see *The Senior Manager's Screens*).
- **Ended**: why the run ended (burnout, managed out, stayed at the level, completed); a short **career summary** (how many weeks the run lasted, each review's rating in order, and the level's part: for the line manager, the projects shipped on time, who joined and who left and why), so a long run ends with its story rather than only its last week; the final week's recap with *The whole week* open, since that week's moments are what explain a burnout, and a button to start a new run. The seed is not shown here either.

**The handover in pictures.** The handover asks one question, who leads the unit the player leaves, and its words explain a trade that is easier seen than read. So before the words, two small org charts show what the promotion changes: before, the player (with the face the start screen gives them) over the people they lead now; after, the player over three units, the one they leave with its lead's seat empty and marked "?", the seat this choice fills, over those same people, and the two units that join, each under a lead the player has not met. Each person offered shows their face, and after their skill in words a row of five pips filled to their skill, so the candidates compare at a glance. The pictures are hidden from assistive technology, since the words say the same.

**The review and the ended screen in pictures.** Both are read once and weighed, so each leads with a picture of its verdict before the words that explain it, drawn as inline SVG icons in the page's colours and hidden from assistive technology, since the words beside them say the same:

- The review's outcome has an icon before it: an arrow climbing when the player is promoted, a tick when they continue, a flag when they stay at the level for good, and an open door when they are managed out.
- Under the rating, a scale of the five ratings from below to outstanding, each step named in small print, with the rating reached filled in its colour: red for below and partial, amber for meets, green for exceeds and outstanding.
- Each measure's verdict has an arrow before it: up and green above target, a dot on target, down and red below.
- The career summary opens with the career as a ladder: a step for each level the run reached, each higher than the one before, with the level's name and how long the player spent there in its own turns ("13 weeks", "6 months", "2 quarters"); the levels left by promotion carry a climbing arrow, and the last carries the ending's icon, red for burning out or being managed out and green for completing the run. Below it, each level's part of the summary sits under a heading naming the level and the time spent there, and each line starts with an icon for what it counts: a calendar for the weeks played, a clipboard for the reviews, a tick for projects shipped, an hourglass for the time at a level, a plus for who joined and an open door for who left or was let go. A whole career reads at a glance as how far the player climbed and how long each rung took.
- Each measure's name has an icon for what it measures, at every level: a tick for projects shipped, an hourglass for projects on schedule, an open door for people who left, a heart for motivation, a gauge for stress, a speech bubble for 1:1s, a climbing arrow for how managers grew, people for teams that held up or peers' confidence, a balance for calibration, a target for bets and goals, a flag for priorities, an eye for an executive's or the CEO's confidence and a star for reputation.
- Under each result, a short track shows where it landed against its aim, with better always to the right whichever way the measure runs: the aim (target ± tolerance) a shaded band, the result a mark, green above, red below, plain on target. A player sees at a glance how far off a measure was, not only that it was.
- Each line of what shaped the period has an icon for how it went: a tick for dealt with, a tray for let wait, an hourglass for passed.

The list's heading names the review period by its length: "What shaped the quarter" at the line manager, "What shaped these six months" from the senior manager up, whose reviews come twice a year.
- The ended screen opens with the ending's icon, large: an empty battery for burning out, an open door for being managed out, a flag for staying, and a trophy for completing the climb.
- The career summary's reviews are a row of marks, one per review in order, each in its rating's colour and named by its tooltip, beside the ratings in words.
- The handover screen opens with a large climbing arrow beside the promotion, in the accent colour, and each person the player could hand their team to shows their face, the one their chip showed, with the mouth by their trust in the player, since trust is what the choice weighs; the outside hire is a blank figure with a question mark, someone the player does not know yet.

The level's renderer names its review measures and puts their values into words ("Team stress: strained", "Projects on schedule: all"), since only the level knows what each measure is.

The scene, header and recap are a shell shared by every level; the team panel, habits panel, the words beside a moment's choices and the level's part of the recap come from a renderer per career level, working from the level's view.

## The Week Screen's Layout

The week screen is the game's dashboard: the player decides in the scene while reading the people, the projects and their own energy around it. Each of those has to be in view when a choice is made, so on a screen big enough to hold them the week screen fits the window and never makes the player scroll the page to compare a choice with the people it lands on.

- **Header**: one compact band across the top, and everything in it is about the player. Its first row is in four groups, divided by thin rules, so what belongs together is read together: **when** (the turn and its day strip), **the career** (the weeks to the review and the promotion, since the review is what the promotion waits on), **you** (energy, reputation, the goals and the habits, all the player's own state and plan) and, at the far end, **the tools** (How to play and saving). At phone width the groups wrap whole and lose their rules. Each stat is an icon beside its value (a calendar before the turn, a clipboard and the words "Review in" before the weeks to review, since a bare count of weeks does not say what it counts down to, a battery filled to the energy band, green when there is plenty, amber when low and red when empty, and a star before reputation); the day strip is five dots, the days gone by filled, the current moment's day larger in the accent colour, the days ahead hollow, each named by its tooltip and hidden text, since the scene already names the day ("Tuesday morning"); **Your habits** is a sliders icon, How to play a **?** button, and the save tools are icons too (see *Saving*). The goals are a target icon that opens a panel listing each goal with its progress. The promotion is an up-arrow icon with a short status beside it that stays in view and reads as a phrase on its own ("Promotion opens in 39 weeks", "Promotion after 1 more strong review", "Promotion after 2 strong reviews in a row", "No promotion at this level"), the time until promotion opens counted in the level's turns to the review where it opens, since a review number says nothing without knowing which review comes next; "strong" stands for rated exceeds or better, which the full line says, since a rule seen once a quarter on the review screen is easy to lose; pressing it opens a panel with the full line in the review screen's words, which is also its tooltip. Warnings about the edge sit under the row, the only line the header adds, since they need the player's attention now.
- The stats keep their words beside the icons, since the game shows the player's state in words rather than numbers; the battery's and the star's names ("Energy", "Reputation") are their tooltips and hidden text a screen reader reads with the value, and the review's tooltip repeats its line, and the icons themselves are hidden from assistive technology. The battery stands for the energy meter: it is the one icon that carries a value.
- **Your habits**, **How to play**, the goals and the promotion open from the header as panels laid over the top of the columns, below the header, and close again from the same button or with Escape, which returns focus to the button. Only one is open at a time. All start closed, at every turn and level: habits are how the player runs things, set once and revisited, and How to play is reference the player asks for, so neither takes space beside the scene. Each keeps whether the player left it open across redraws, as page state. The habits panel holds what it always has at each level (the habit controls, the promises resting on them, the usual answers); its controls send a plan command at once, and the panel stays open while they do. The **?** button's name for a screen reader is "How to play".
- **The work leads, at every level.** Most of a turn is work: the moments are work to place, reviews to get done, pages to answer, bets to fund, priorities to carry, and people come into them as those the work goes to. So on a screen at least 760 wide and 600 tall, below the header are two columns, the level's work on the left and the scene beside it with **End the week** (or month, or quarter) under it, and under both, across the full width, a strip of the people. The week screen fills the window's height; each column scrolls on its own when its content is taller than the window, and the page itself does not scroll.
- **The work, by level.** The line manager's projects, with any open roles. The senior manager's teams, each with its projects. The director's bets, then the groups, each with its projects. The VP's year's plan (the heads and the company priority), then the divisions, each with its projects. A team, group or division names who leads it ("Led by Ada Okafor") and shows its headcount, mood and risk of losing people as the player knows them (as its manager tells it, at the survey, or as the player saw it), so its projects' trouble is read against its people; it is shown once, here, beside its work, and not again inside its leader's card.
- **The people, as chips.** The strip holds the people the player manages (the engineers, the managers, the senior managers or the directors) and, from the director up, in a box of its own beside them, the people above and beside the player (the executive or CEO and the peers). A chip shows the person's face, name and mood in words, marked when restless; for someone above or beside the player, their role and how much they trust the player in words. The face and those words are what a player checks before a choice lands on someone; the rest of the person (skill, want, performance, tenure, memory, and for a peer what they owe) is one press away, on their card, which opens over the screen above the strip. One card is open at a time; pressing its chip again or Escape closes it, and focus returns to the chip. The card stays open across redraws, so the player can keep it beside the moment while choosing.
- **Narrow or short** (under 760 wide, or under 600 tall): one column in which the page scrolls: the header, the scene, the work, then the strip. A phone reads the scene first.

The work column holds no control of its own, so it can take keyboard focus, which lets a player on the keyboard scroll it; the scene holds its choices. A column that scrolls keeps its place when the screen is redrawn, so a choice or a habit change does not jump a column the player scrolled back to the top; when the scene changes, focus moves to the scene's heading, which brings it into view.

A person's card is dense, to open over the screen without hiding the moment: the face beside the name, role and personality on one line, mood on the next, the facts on a third, and the memory's few notes in small type.

## Look

The page sits on a faint circuit-board pattern: traces, pads, vias and a chip, tiled across the background. It is drawn as a mask over a theme colour, so one image follows light and dark mode, and it stays faint behind the scene and the cards, which are opaque, so text keeps its contrast. The pattern ships as its own image file: the build never inlines an image into the stylesheet as a `data:` URL, which the page's Content-Security-Policy (`img-src 'self'`) would block.

## Faces

Every person card shows the person's face: an engineer, a manager, a senior manager, a director, and the people above and beside the player. The face is the HLD's *show it through people* made visible: the player reads a team as people at a glance, and sees a mood change before reading a word.

- **Who it is.** A face is drawn from a few traits (skin tone, hair style and colour, the colour of their top, and sometimes glasses), chosen by hashing the person's id and name, so the same person has the same face on every screen, after a reload and in a loaded save, and two people rarely share one. The traits say nothing about the person's personality, skill or anything else the game models; they only tell people apart.
- **How they are.** The expression follows the bands the card already shows in words. The mouth follows motivation, from a frown at *struggling* through a flat line at *flat* to a broad smile at *energized*. The brows follow stress: relaxed up to *busy*, drawn up and worried at *strained*, and at *overwhelmed* worried with a drop of sweat. For someone above or beside the player, whose card shows trust rather than mood, the mouth follows trust and the brows stay relaxed. A restless person's face is ringed in the warning colour, beside the restless line.
- **Built, not loaded.** Each face is an inline SVG built from shapes in code through the DOM, with colours set as attributes: no image file, no `data:` URL and no inline style, so the Content-Security-Policy holds. It is hidden from assistive technology, since the words beside it say the same.

The faces are flat and simple, in the game's palette, sized to sit beside a name: 36 pixels on a chip in the strip, and 72 on the card a chip opens, twice the chip's, so opening someone shows them up close. They read the same in light and dark mode: the face's own colours are fixed, and its background disc follows the theme.

**Faces move a little.** A choice's result is shown through people, and a face that reacts as the choice lands is the quickest way to see who it landed on. So when the screen is redrawn and a face's mouth band or stress band differs from the last time this page drew that person, the face reacts: it lifts for a change for the better, and shakes for a change for the worse, judged by the mouth's change less the stress's change, and where the browser can animate a path, the mouth moves from its old shape to the new. The page remembers each face's last expression only while it is open, so nothing reacts when a page is loaded, and nothing is saved. Between reactions, each face blinks now and then, each person at their own pace so a team never blinks in step, and a restless person's ring turns slowly. All of it is CSS animation on the face's own shapes, so the Content-Security-Policy is unchanged, and none of it plays when the player's system asks for reduced motion. The motion adds nothing the words do not say.

## Accessibility

The game sits in the page's one main landmark, and every screen has one level-one heading, so a screen reader can jump to the game and to the screen's top. The week screen's header shows the level and turn visually, so its heading, which names them ("Line manager, week 3"), is for screen readers only. Beyond semantic HTML, labels and keyboard-operable controls, an automated WCAG 2.2 AA check (axe-core, with its best practices) runs in the end-to-end tests on the start screen, a turn's opening scene, a moment and the recap, in light and dark mode, and fails on any violation.

## Turns and Their Numbers

A turn is a week at the line manager, a month at the senior manager and a quarter at the director, and the shell names it in the level's word: the header, the recap's heading ("How month 3 went"), its button ("Start month 4"), the review's heading ("Month 6 review") and the ended screen. Months count from 1 from the start of the senior manager level, and quarters from the start of the director level, as weeks count from 1 from the start of the run. Within a month or a quarter, a moment says which week of it and which day it falls on ("Week 2, Tuesday morning"), and the header's strip shows that week's five days. The weeks to the next review are shown in the level's turns ("3 months to your review").

## Week Numbers

Every week number the UI shows (the header, the recap's heading and its Start week button, a project's deadline, the review's heading, the ended screen) counts from 1, per the HLD's *Players count weeks from 1*: game week *w* shows as week *w* + 1. A heading about a week that has ended names that week, so the recap after game week 0 reads "How week 1 went" and the review held after game week 12 reads "Week 13 review". The exported save's file name is read by the player too, so it names the week the screen shows (the header's week, or the week the recap, review or ended screen is about); the save's contents keep game weeks.

Every project's progress the UI shows (a project's card, a bet, the company priority, a goal, an escalation about a slipping project) is the share of its scope done, "40% done", rounded down so that only finished work reads 100%. Scope is kept in points the player never plans with, and a raw "0 / 858 done" reads as a sum to work out rather than a state to judge. The line manager's recap of how a project moved keeps its points, since it accounts for what each cause added or cost.

**Projects on a timeline.** At every level the projects read as a project tracker. The line manager's projects panel: each project's card has a timeline in place of a progress bar, and all the cards share one axis of weeks, from the earliest start to past the latest deadline or forecast, so the bars line up and the player sees at a glance which project is slipping. Each bar runs from the project's start to the end of its deadline week and is filled to the share of its scope done; a line marks the current week; and once the project has a pace, a mark shows the week it lands in at its average pace so far, with the weeks it runs past its deadline drawn in red. The card says the same in words after its schedule: "on pace for week 12", or "on pace for week 15, 2 weeks late". The forecast is the project's start plus the weeks its average pace needs for its scope, never earlier than the current week; it runs late exactly when the game calls the project behind, since both compare its pace with the one its deadline asks, so the mark and the schedule word never disagree, and "behind" becomes how far behind. A project with no week worked or nothing done yet has no pace and shows no forecast. The timeline is hidden from assistive technology, since the words say the same.

The senior manager's teams panel puts every team's projects on one timeline, under each project's line in its team's card, so projects in different teams line up against each other; the director's bets panel has one for the bets, and the groups panel one for the groups' projects; the VP's divisions panel has one for the divisions' projects, and the company priority one of its own. At these levels the forecast is said in the level's turns, counted from 1 at the level's start as deadlines are ("on pace for month 7", "on pace for quarter 3"), with any lateness still in weeks ("on pace for month 7, 5 weeks late"), since a month or a quarter is too coarse to say how late. A bet already done shows its full bar and no forecast. No project is drawn as a bare progress bar any more: the timeline's fill says the share done, and the rest of the bar says when.

**A project's burndown.** Pressing a project's timeline, at any level, opens its burndown under it: the scope left over the weeks, from the project's start to past its deadline or forecast. A dashed line is the plan, from all of its scope at its start to none at the end of its deadline week; a solid line is what happened, through the progress the turn loop recorded as each turn began (see the [turn loop](../turn-loop/turn-loop-design.md)) and ending at the project as it stands; and, once it has a pace, a dotted line runs on from there to none at the end of the week it lands in, red when that is after its deadline. Thin lines mark the current week and the deadline. A line under the chart says what the lines are and the weeks it spans, in the level's turns. The timeline answers *when*; the burndown answers *how it got here*: a project that stalled for a month and one that has crawled all along both read "behind", and only the burndown tells them apart. It opens on request, since one chart per project would crowd the work column, and keeps whether the player left it open across redraws, as page state. The chart is named for assistive technology by one sentence: how much of the scope is left now, when the plan reaches none, and the forecast.

## Change Chips

After a choice applies, the UI compares the level's view before and after the command and shows a chip for each band that moved: a person's motivation or stress ("Dario: less motivated"), the player's energy and reputation, and a project's risk or tech debt; and a chip for each person who left the team or joined it. A person with no band chip who gained a memory note from the choice gets a chip with that note ("Ada: struggled through an incident"), so a cost too small to move a band still shows that the choice landed on someone; a note is neither good nor bad, so its chip is marked neither. The player gets the same: any choice that raised the player's own stress without moving the energy band, a level's moment or a situation, at every career level, gets a chip saying so ("You: energy spent"), marked bad. One choice rarely moves a band of energy, and without the chip doing it yourself would look free. The people get the same weight: a choice that adds to the stress of someone the level shows (an engineer, a manager, a senior manager) without moving their band gets a chip saying so ("Nadia: a heavier week"), marked bad, beside any memory chip. Otherwise handing work on would look free beside doing it yourself, and the player would weigh their own energy against nothing. A rise that is good for the player reads as good and a fall as bad, whatever the number did: less stress is good news. The comparison reads bands the view already shows, and for energy spent only whether the player's stress rose, which the energy band shows over time, so it adds no rule and reveals nothing the player could not see by comparing the panels.

## The Recap

The recap tells the story of the week just ended, from the run's last week. It shows first what changed, which the player needs before the next week, and folds away what they have already seen or can see elsewhere, so the weekend is a glance rather than a page to read.

What changed, shown at once:

- **Your people**: each engineer the level reports for the week (for the line manager, whose motivation or stress changed band, or who gained a memory note from a moment or situation), with what was recorded for them that week;
- **Evaluations**: for the line manager, the engineers rated at the end of a review period;
- **Habits that changed**: any habit that fell back because its engineer left;
- **What slipped**: work that expired, by its kind and what it was about;
- **Projects that lost ground**: for the line manager, each project that went backwards or had a setback, with what moved it;
- **Waiting for you**: for the line manager, each final evaluation held for Monday;
- **New work**: a project the player's manager assigned to an idle team.

When none of these has anything to show, the recap says "A quiet week." in their place.

The recap is pictured as the rest of the game is. Each line about a person (an engineer, a manager, a senior manager or a director, at any level) starts with that person's face: the one their chip in the strip shows, with the turn's expression, so the line and the chip are visibly the same person. Someone not in the strip, because they left or because the screen has no strip, is drawn from their id and name with a flat mouth, faded when they have left. Each part's heading starts with an icon for its kind: people for the parts about people, an open door for who left, a warning sign for who may leave, an hourglass for what slipped, a falling line for projects that lost ground, a tick for what shipped or recovered, a clipboard for evaluations and the halfway note, a tray for what waits, a plus for new work, a bookmark for promises, a speech bubble for what was said or brought up, a target for goals and bets, sliders for the habits, a battery for energy, a calendar for the week, and an eye for the watch line. Faces and icons are hidden from assistive technology, since the words say the same.

At every level, after the level's own part, **Your promises** lists what the player has promised someone and not yet kept: a clean-up after the deadline, that a manager will hear first about a reorg, what a stay conversation offered a restless leader. Each line names the person, the promise and how long ago it was made, and the turn a promise is kept or broken the line says so instead, once. A promise is a note in the person's history that the game's table of promises names, with the notes that keep or break it and the weeks after which, unanswered, it drops off the list; a stay conversation's promise breaks when that leader turns restless again, and its line says what keeps it at the level the player is at, the habit or state that serves that want, since a promise of autonomy kept under close oversight breaks without the player seeing why. Playtesters kept their own lists of promises they had made, and wanted the game to remind them; a promise the player forgets is a consequence they cannot trace back. Promises already answered and people who have left are not listed, and a turn with only open promises still counts as quiet.

The line manager's part ends with its **watch line**, when the level reports one: the one thing most likely to go wrong next, under the label "Watch", set apart from the lines above it so that it reads as a look ahead rather than one more thing that happened. It comes after "A quiet week." when the week was otherwise quiet, since a quiet week can still be heading somewhere.

Below them, a disclosure, **The whole week**, closed until the player opens it, holds:

- **The week**: each moment in order, its day and time, its title, and what happened (the reaction or aftermath line, "You let it wait", or "It passed"). The player read each reaction as it came;
- **Habits**: what each habit did, which is the same routine most weeks;
- **Projects**: for the line manager, how each project moved and why, which most weeks is the team's work alone;
- **Goals**: each goal's progress, which the header also shows.

On the ended screen the disclosure is open: the final week's moments are what explain how the run ended. On the week screen, once the player opens or closes the disclosure, that choice holds for later recaps until the page is reloaded, the same way the How to play section keeps its state. It is page state, never saved.

## Saving

The UI wires the save component (see [Save / load](../save/save-design.md)) to the page:

- When the page starts, it loads the saved run from storage, if there is one, and shows it, so a reload resumes where the player was. With no save, or one that fails to load, it shows the start screen, with a message when a save failed.
- After every command that applies, and when a run begins, it saves.
- A notice under the header says when a loaded run was rebuilt (how many of its commands still applied) or when saving is not possible; it stays until the next command.
- Every run screen has three save tools, **Export save**, **Load a saved game** and **Discard and start over**, as icon buttons (a download arrow, an upload arrow, a bin) whose names are their tooltips and what a screen reader reads. On the week screen they sit in the header's first row after the **?**, since saving is the player's own business, like the habits; the review, handover and ended screens have no header, so there they sit below the screen. The start screen has **Load a saved game** too, as a full button. Loading is the same action everywhere, under the same name: a button that opens the browser's file picker, with the file input hidden behind it. Discarding, and importing over the current run, each show a confirmation (**Yes** and **Cancel** buttons beside the tools, laid under the header on the week screen) before anything is replaced or removed.
- If writing a save fails, the UI also removes the stored save if it can, so a reload does not resume a run from before the failure.

- When another tab writes or removes the save, the run screen gives way to a notice, "This run was played on in another tab, so this tab stopped saving to keep from overwriting it.", with a **Continue here** button that loads the save as it now stands, or shows the start screen when there is none.

Storage is passed to the app rather than reached for directly, and so is the browser's notice that another tab changed it, so tests can supply their own and the app works when the browser's storage is missing.

## Help Text

Each level has its own How to play topics and panel help lines; the senior manager's are in *The Senior Manager's Screens*. The How to play section and the panel help lines teach the game's controls, not management (see the HLD's non-goals); the first weeks' onboarding situations, written as content, do the same in the story.

| Topic | Text |
|---|---|
| How to play | Each week is a handful of moments, Monday to Friday. Pick what you do in each one, or let it wait. Your habits handle the routine, and a recap ends the week. |
| Moments | Choices take effect at once. Doing something yourself costs energy; giving it to someone costs them, and goes well if it's within their skill. A card names up to two people: the least stressed who can do it, and the least stressed it would stretch; and one more who has waited long for what it would give them. What you let wait may come back, or cause trouble. |
| Habits | Habits are how you run the team every week: who takes night pages, how often you hold 1:1s, who signs routine approvals, how much ceremony there is, and whose growth you focus on. Change them any time. |
| Your people | Everyone has a personality and remembers what happened between you. 1:1s build trust and reveal what each person wants; people whose wants go unserved lose motivation, and unhappy people leave. |
| Energy | Your energy falls with the work you take on and recovers in quiet weeks, fastest in a week you take nothing on yourself. Push it to the edge for four weeks in a row and you burn out. |
| Reviews | Every 13 weeks your own manager reviews you: delivery, retention, team health and the quarter's goals. From your third review on, two of your reviews in a row rated exceeds or better get you promoted to senior manager; three in a row rated partial or below and you're managed out. After two years without a promotion, the run ends. |

| Panel | Help line |
|---|---|
| Team | Words are your read on each person. Wants appear after a 1:1. |
| Projects | Projects move on their own. Risk and tech debt make setbacks more likely. |
| Habits | Changes apply from this week's end, and to moments from next week. |

## The Senior Manager's Screens

The senior manager level keeps the shell (header, scene, recap, review, ended) and brings its own renderer.

**The handover.** After the review that promotes a line manager is acknowledged, the screen says so ("You've been promoted to senior manager") and asks the one question the player answers as they leave their team: who leads it now. Each of the team's engineers is a choice, showing their name, skill in words, how much they trust the player in words (*wary*, *guarded*, *neutral*, *trusting*, *loyal*, the bands of trust) and their want if a 1:1 revealed it; the last choice is an outside hire, "a capable manager you don't know yet". A line under the question says what each kind of choice costs ("Someone from the team leaves it an engineer short, and starts out managing at learning, or at developing if they trust you and want to grow. An outside hire keeps every engineer, but a stranger in charge unsettles the team at first."), so the outside hire is not a blind pick. Choosing sends the hand over command, and the first month begins.

**The first month** opens, like the first week, on a scene before anything arrives: the senior manager's habits with a line on what each does, and the line pointing to How to play, closed by **Start month 1**.

**The teams panel**, in the left column, and **the managers strip**, in place of the team strip (see *The Week Screen's Layout*). A card per manager, opened from their chip, with their name, personality, motivation and stress in words, their management skill in words ("manages: developing"), their want once a 1:1 has revealed it, and their memory. In the teams panel, each team: its name, who leads it ("Led by Ada Okafor"), headcount ("6 people"), motivation and stress in words, how likely it is to lose people (attrition risk in words), and its projects as the line manager's projects panel shows them. A team's numbers are labelled by where they come from: "as Ada tells it", or "as you saw it" when close oversight or a skip-level showed the truth. A team without a manager says so ("No manager yet"). No engineer is ever shown.

**The habits panel** has the four senior habits: oversight per manager (hands-off, coaching, close), 1:1s with managers, backfill and skip-level listening.

**Calibration** is a scene of its own, and leads with whose people are at stake: for each team, how many top ratings its manager proposes and how many the team earned, who can bear a cut (its size, its risk of losing people), **Hold one top rating back** to make the cut there, and **Set to what it delivered**, which undoes its manager's inflation in one move, at the same cost to their trust as moving each head would. Correcting inflation is a decision a player makes once per team; moving the heads one at a time was arithmetic, and it buried the real choice of which earned top ratings to cut. The counts at each rating, proposed beside delivered, with a control to move a head down or up each one, are folded under *Every rating, head by head* for a player who wants them: shown open, the tables made the scene read as a sum to check. **Accept every proposal** sends the calibration as proposed; **Settle calibration** sends every team's moves at once. Above the teams, the group's **curve** shows the most top ratings it may hold beside how many the teams would hold as the moves stand, updated with each move, so the player sees where they are over before settling. While the moves stand over the curve, **Settle calibration** gives way to two buttons that settle and answer the room in one: settle and argue for an exception, which spends reputation and holds only with a good or excellent one, or settle and let the room trim. A healthy group is over the curve at nearly every calibration, and asking that question on a second screen after settling made every calibration the same two clicks. Letting it wait lets the proposals stand, and the room trims what is over.

Calibration is pictured too. Each team's name starts with its manager's face, copied from the managers strip, so the player sees whose proposal it is before reading it. Under the name, the team's top ratings as the moves stand are a row of dots against what it earned: a filled dot for each earned top rating it holds, a red dot for each it holds beyond what it earned (the manager's inflation), and a hollow dot for each earned one held back. The curve has the same row for the whole group, filled up to what the curve allows, red past it and hollow for room left, and so does the line that follows settling over the curve. Holding one back has a down arrow, setting to what was delivered a tick, and settling a balance. Under *Every rating, head by head*, each count, proposed and delivered, has its heads beside it as small squares in its rating's colour (red for below and partial, amber for meets, green for exceeds and outstanding), so a manager's inflation reads as green squares proposed where the team delivered amber ones. The controls that move heads are drawn as the game's small buttons, and each way to settle over the curve as a choice, as the scene draws its choices, since settling is the decision the screen exists for. The dots and icons are hidden from assistive technology, since the words beside them say the same.

**The last turn, where the player looks.** The recap is read once and passed by on the way to the next moment, and playtesters remembered the labels on the panels, not the recap. So the first moment of each turn after the level's first carries one line under its heading, "Last week:" (or month, or quarter), naming the turn just ended's most telling change with its cause, as the recap gives it: at the line manager, an engineer who got more stressed and from what; at the director and the VP, a unit expected to lose people and what pushed it there. A turn with nothing the level can give a cause for shows no line, rather than a change without a reason. The senior manager's recap names no causes, so its moments show none.

**Other moments** read as the line manager's do: where and when, the title and text, a button per choice. A choice that depends on a manager shows that manager's skill in words beside it, as a work moment shows an engineer's, with the manager's name ("Quinn Abara manages at developing"): a choice of new work already calls the team strong or developing, and a bare skill word under it read as a second, contradictory word for the team.

**Change chips** compare the senior view before and after a choice: a manager's motivation, stress or management skill, a team's motivation or stress as shown, a team's headcount, and the player's energy and reputation.

**The recap** shows what changed (managers, teams as shown, heads that left or joined, who left: managers who quit and each team that lost heads, with how many of them you'd have kept and whether motivation or strain drove it, projects that slipped, what the month's skip-level raised that never became a moment and whether the manager had it in hand, and which projects came by the player's rule for new work) and folds the routine (the habits' lines and the goals' progress) into *The whole month*, as the line manager's folds *The whole week*.

Under what kept a rating from exceeds, the review says for each of those measures what moves it, in a line of the level's own words ("How much your managers grew: coaching them, in oversight, through escalations and by getting two of them to agree a plan, raises their skill; stepping in doesn't."), since a measure named alone tells the player where they fell short but not which of their habits and answers to change. For people lost, the line names what lowers a unit's risk of losing them, not only that it rose: that risk follows the unit's motivation, twice as much as its stress, and a player who sees the risk climb for quarters needs to know which lever reaches it. The director's groups panel says the same in its help line.

**The review** names the senior measures: projects shipped on time, projects on schedule, people you'd have kept who left, the teams' motivation and stress, how much your managers grew, the teams that held up, calibration quality and your reputation; goals by their text.

**The ended screen** says why the run ended at the level it ended at: "You stayed a senior manager. Three years went by without the promotion.", or burned out, managed out, or completed, as at the line manager. The career summary covers the whole run: the weeks played, each review's rating, the line manager's part, and the senior manager's part (the months played, the managers who joined and who were let go).

| Topic | Text |
|---|---|
| How to play | Each month is a handful of moments. Your managers run the teams; you run your managers. Pick what you do, or let it wait. A recap ends the month. |
| Managers | Your managers act for you. Coach them and they grow; step in and you fix it yourself, at a cost, and they learn nothing. |
| What you're told | Each team is shown as its manager tells it. A manager who struggles or doesn't trust you makes it sound better than it is. Close oversight and skip-levels show you the truth. |
| Calibration | Before each review your managers propose their teams' ratings. Compare them with what each team delivered, and move heads up or down. The group shares a curve with fewer top ratings than a strong group earns: decide whose people give one up, or argue for an exception with your reputation. |
| Energy | Your energy falls with what you take on yourself and recovers in quieter months. Four months in a row at the edge and you burn out. |
| Reviews | Every six months your own manager reviews you: delivery, retention, your teams' health, how your managers grew, calibration and the period's goals. From your third review on, two of your reviews in a row rated exceeds or better get you promoted to director. After three years without one, the run ends. |

| Panel | Help line |
|---|---|
| Teams | Each team is shown as its manager tells it, unless you saw for yourself. |
| Habits | Changes apply from this month's end, and to moments from next month. |

## The Director's Screens

The director level keeps the shell (header, scene, recap, review, ended) and brings its own renderer, as the senior manager does.

**The handover.** After the review that promotes a senior manager is acknowledged, the screen says so ("You've been promoted to director") and asks who leads the player's group now. Each of their managers is a choice, showing their name, management skill in words, how much they trust the player in words and their want if known; the last choice is an outside hire, "a capable senior manager you don't know yet". A line under the question says what each costs ("One of your managers brings the trust they've built with you. An outside hire is capable, but a stranger in charge unsettles the group at first."). Choosing sends the hand over command, and the first quarter begins.

**The first quarter** opens on a scene before anything arrives: the director's habits with a line on what each does, and the line pointing to How to play, closed by **Start quarter 1**.

**The groups panel**, in the left column after the bets, and **the senior managers strip** (see *The Week Screen's Layout*). A card per senior manager, opened from their chip, with their name, personality, motivation and stress in words, management skill in words ("leads: capable"), their want once known, and their memory. In the groups panel, each group: its name, who leads it, headcount ("18 people"), its projects as the projects panel shows them, and its motivation, stress and attrition risk in words, labelled by where they come from: "at the survey in quarter 2", or "as you saw it" in a quarter the listening tour visited it. A group without a senior manager says so. No team or line manager inside a group is ever shown.

**Above and beside you**, a box in the strip: the executive and the two peers, each as a chip with their face, name, role and trust, opening a card with their name, role ("your executive", "a peer director"), personality, how much they trust you in words, their want once known, and their memory.

**The bets panel**: each funded bet with the group carrying it, its progress and deadline as a project shows them, and its stakes in words ("lands: a big win; fails: a hard knock"). With no bet funded, it says so.

**The habits panel** has the three director habits: where your time goes, the staff meeting and the listening tour.

**Headcount planning** is a scene of its own, and reads as people asking: each ask in its senior manager's words, with the group's mood as last seen, its work and who it lost beside it, and what became of their last promise. Promises that came due from people who ask for nothing this time are listed above the asks. A button backs each set of asks the heads can cover; others ask a senior manager for the case when their last promise broke, or hold the heads back. Letting it wait holds them back.

**Strategy bets** are a scene of their own: each bet on offer with its name, size, deadline, stakes and the peer it touches, and for each a choice of the group to carry it, or none. **Fund these bets** sends at most two; **Fund none** declines them all.

**The quarterly review** reads as other moments do, with what the quarter held in its text and a button per way of telling it.

**Other moments** read as at the earlier levels. A choice that depends on a senior manager shows their skill in words beside it.

**Change chips** compare the director view before and after a choice: a senior manager's motivation, stress or management skill, a group's headcount, the executive's or a peer's trust, a bet's schedule, and the player's energy and reputation.

**The recap** shows what changed (senior managers, something someone brought up, a new survey's results, heads that left or joined, who left: senior managers who quit and each group that lost heads, with how many of them you'd have kept and whether motivation or strain drove it, so a loss the review counts against you has a group's name on it; bets that landed, failed or slipped, and who above trusts you more or less) and folds the routine into *The whole quarter*.

**The review** names the director measures: bets landed, projects shipped on time, people you'd have kept who left, the groups' motivation and stress at the survey, your executive's confidence and your reputation; goals by their text.

**The ended screen** says why the run ended at the director level ("You stayed a director. Three years went by without the promotion.", or burned out, managed out, or completed), and the career summary adds the director's part: the quarters played, and the senior managers who joined and who were let go.

| Topic | Text |
|---|---|
| How to play | Each quarter is a run of moments. Your senior managers run the groups; you decide whose ask for heads to back, place the bets and answer to your executive. Pick what you do, or let it wait. A recap ends the quarter. |
| The room above | Your executive and your peers each trust you more or less. Time with them earns headcount and backing; time away from your organization costs it. |
| The survey | You see your groups' mood as the last engagement survey measured it, twice a year. A listening tour shows one group as it is now. |
| Bets and the review | Fund bets your groups can carry. When something is in trouble, or more than one group earned the credit, you tell your executive how the quarter went; what you leave out tends to come back. |
| Energy | Your energy falls with what you take on yourself. Two quarters in a row at the edge and you burn out. |
| Reviews | Every two quarters your executive reviews you: the bets, delivery, retention, your groups' health and their confidence in you. From your third review on, two of your reviews in a row rated exceeds or better get you promoted. After three years without one, the run ends. |

| Panel | Help line |
|---|---|
| Groups | Each group's mood is from the last survey, unless your listening tour saw it this quarter. |
| Upward | How much your executive and peers trust you shapes your headcount and your bets. |
| Bets | A bet lands if its project ships by its deadline. |
| Habits | Changes apply from this quarter's end, and to moments from next quarter. |

## The VP's Screens

The VP level keeps the shell (header, scene, recap, review, ended) and brings its own renderer, as the director does.

**The handover.** After the review that promotes a director is acknowledged, the screen says so ("You've been promoted to VP") and asks who leads the player's organization now. Each of their senior managers is a choice, showing their name, management skill in words, how much they trust the player in words and their want if known; the last choice is an outside hire, "a capable director you don't know yet". A line under the question says what each costs ("One of your senior managers brings the trust they've built with you. An outside hire is capable, but a stranger in charge unsettles the division at first.").

**The first quarter** opens on a scene before anything arrives: the VP's habits with a line on what each does, and the line pointing to How to play, closed by **Start quarter 1**.

**The divisions panel**, in the left column after the year's plan, and **the directors strip**: a card per director, opened from their chip, as the director level's senior manager cards are; in the divisions panel, each division: its name, who leads it, headcount, projects as the projects panel shows them, and its motivation, stress and attrition risk in words, "at the survey in quarter 2". A division without a director says so. No group, team or person inside a division is ever shown.

**The leadership team**, a box in the strip: the CEO and the two peer VPs, each as a chip with their face, name, role and trust, opening a card with their name, role ("your CEO", "a peer VP"), personality, how much they trust you in words, their want once known, and their memory.

**The year's plan panel**: the heads the function was given for the year and how many have arrived ("6 of 9 new heads have arrived"), or that the year is not planned yet; and the company priority, with the division carrying it, its progress, deadline and schedule as a project shows them, and its stake in words, or that none is set.

**The habits panel** has the two VP habits: your first team, and how you lead your directors.

**Moments** read as at the earlier levels, with a button per choice; annual planning's text names the planned heads, and cuts' the heads to lose. A choice that depends on a director shows their skill in words beside it.

**Change chips** compare the VP view before and after a choice: a director's motivation, stress or management skill, a division's headcount, the CEO's or a peer's trust, the company priority's schedule, and the player's energy and reputation.

**The recap** shows what changed (directors, a new survey's results, heads that left or joined, heads cut, who left: directors who quit and each division that lost heads, with how many of them you'd have kept and whether motivation or strain drove it, the company priority landing, failing or slipping, what came of what was said at the all-hands, something someone brought up, and who on the leadership team trusts you more or less) and folds the routine into *The whole quarter*.

**The review** names the VP measures: company priorities landed, projects shipped on time, people you'd have kept who left, the divisions' motivation and stress at the survey, your CEO's confidence, your peers' confidence and your reputation; goals by their text.

**The ended screen** says why the run ended at the VP level ("You stayed a VP. Three years went by without the promotion.", or burned out, managed out, or completed), and the career summary adds the VP's part: the quarters played, and the directors who joined and who were let go.

| Topic | Text |
|---|---|
| How to play | Each quarter is a run of moments. Your directors run the divisions; you share a budget with the leadership team, carry the company's priorities and speak to the whole function. Pick what you do, or let it wait. A recap ends the quarter. |
| Your first team | You sit on a leadership team with your CEO and two peer VPs. Putting them first earns their trust; putting your function first earns your directors'. |
| The survey | You see your divisions' mood as the last engagement survey measured it, twice a year. |
| Planning and priorities | Each year the leadership team divides one budget; each half your CEO names what the company needs from your function. What you ask for, and whether you carry it, is remembered. |
| Energy | Your energy falls with what you take on yourself. Two quarters in a row at the edge and you burn out. |
| Reviews | Every two quarters your CEO reviews you: the company's priorities, delivery, retention, your divisions' health and the leadership team's confidence in you. From your third review on, two of your reviews in a row rated exceeds or better get you promoted. After three years without one, the run ends. |

| Panel | Help line |
|---|---|
| Divisions | Each division's mood is from the last survey. |
| Leadership team | How much your CEO and peers trust you shapes the budget and how disputes settle. |
| The year's plan | The year's heads arrive over its four quarters, to the division that needs them most. |
| Habits | Changes apply from this quarter's end, and to moments from next quarter. |

## Restlessness

Every person card, at every level, shows a restless person with a line under their mood: "Restless: may leave within weeks unless they get what they want." A quit is always preceded by it (the simulation core's *Departure*), and the card already names the person's want once it is known, so the line says both what is coming and what answers it.

## Bands as Words

The career level shows values as bands, 0 for the lowest. The UI names each band per kind of value:

| Value | Bands 0 to 4 |
|---|---|
| Motivation | struggling, flat, fine, good, energized |
| Stress | calm, steady, busy, strained, overwhelmed |
| Energy | running on fumes, tired, okay, good, fresh |
| Skill and work difficulty | learning, developing, capable, strong, expert |
| Risk and tech debt | low, moderate, elevated, high, severe |
| Reputation | poor, mixed, fair, good, excellent |
| Trust | wary, guarded, neutral, trusting, loyal |

The words are UI text; the bands come from the level. A manager's management skill uses the skill words, and a team's attrition risk the risk words. Skill and difficulty share words so the player can compare a piece of work with the person they might give it to.

## Commands and Errors

Every control sends one turn loop command. If the loop returns an error (a habit the level rejects, a choice that no longer applies), the UI shows the error next to the control that caused it and redraws nothing else; the run is unchanged.

## Content and Seeds

Situation content is compiled from `content/situations/` into a JSON bundle at build time and imported by the page. At start the page loads it through the situation engine, which drops invalid situations; in the development build their errors are listed on the page, and in the production build they are dropped silently.

A new run's seed is drawn from the browser's cryptographic random source. The page never shows it: to a player it is a meaningless number. It travels in the save, and in an exported save's file name, which keeps exports from different runs from overwriting each other, so a run can still be reproduced from the save a player sends. The seed only chooses where the run starts; everything after is deterministic from it, so the page needs no other randomness and no clock.

## Build

Vite builds the page (a development dependency). The build compiles the situation content, bundles the TypeScript, and emits static files with no inline script, so the page can be served with a Content-Security-Policy that forbids inline script and `eval`. The production build also carries that policy itself, in a `<meta>` tag, so it applies on hosts that cannot send headers: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`. `connect-src 'none'` makes the no-network promise something the browser enforces. The development server injects styles inline for live reloading, so the tag is added only to the production build. Render functions are tested under Vitest in `happy-dom`, a development dependency that provides a DOM without a browser. End-to-end tests in Playwright (a development dependency) play the production build in Chromium, served as it is deployed: they cover what `happy-dom` cannot, such as the Content-Security-Policy, assets actually loading, focus and the browser's storage. **Playtests** go further: scripted players of different styles play whole runs from fixed seeds through the page's own controls, across every level a run reaches, and every screen is checked as it goes (text quality, time order, the header against the scene, the team cards, the review and the career summary, nothing wider than the viewport), along with scenarios for features a run reaches only sometimes, saves, phone width, dark mode and the keyboard. They are slower, so they run on request and weekly in CI rather than on every commit, and the same suite can be pointed at a deployed copy, such as the live site. The success-metric playtests in the same suite measure a proxy for each of the HLD's success metrics (see the [playtest design](../playtest/playtest-design.md)). The game ships as one script, about 530 kB and 120 kB as served compressed, cached for a year by its hashed name; splitting it would add requests and complexity for no gain to players, so the build warns only above 700 kB, a budget that flags growth of about a third. Vite loads its own configuration, and the code that configuration imports (the situation compiler, and through it the situation engine and the simulation core), by Node's own module loading rather than a bundler, so every relative import in that part of the code names its file, `./core.ts` or `../sim/index.ts`, as Node requires; a test walks those imports so that one added without an extension fails the suite instead of a later Vite. The code is linted with oxlint (a development dependency), whose correctness rules and two type-aware rules (no floating promises, no unnecessary type assertions) must pass with no warnings in every commit and CI run.

## Hosting

Following [the hosting decision](../../decisions/hosting.md), the game is served at `https://www.manager-simulator.io` by one CloudFront distribution from a private S3 bucket, defined by the CloudFormation template `infra/site.yml`. The distribution sends the security headers on every response: the Content-Security-Policy above with `frame-ancestors 'none'` added, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Transport-Security` and `Referrer-Policy: no-referrer`. A CloudFront function answers the bare domain with a permanent redirect to the same path on `www`. Every push to `main` builds the game for the domain's root, uploads it to the bucket with the page itself never cached and the hashed assets cached for a year, and invalidates the page. The upload runs as a role the workflow assumes through GitHub's OpenID Connect provider, allowed only to write that bucket and invalidate that distribution. The domain sends no mail and says so in DNS, and only Amazon may issue its certificates. Google Search Console's verification value, when the stack is given one, is published as a TXT record on the bare domain beside the SPF record. The game's old address on GitHub Pages serves only a static page, with no script, that sends visitors to the domain from any path.

## Sharing and Search

The page tells link previews and search engines what the game is, in its static head: a description ("You just got promoted. Now five engineers, two projects and a pager are yours. A game about the career of a software engineering manager, where the people remember what you did and good management actually wins."), a canonical link to `https://www.manager-simulator.io/`, Open Graph tags (title, description, type `website`, URL, and a 1200×630 preview image with its size and alt text), a large-image Twitter card, and a theme colour. The preview image shows the game's name and that line over its circuit pattern, in the game's ink and amber. The icon is an amber org chart, one person above three, on the game's ink: an SVG favicon, a PNG for older browsers, a 180×180 touch icon, and 192 and 512 pixel icons named by a web app manifest. The icons and preview image are drawn as SVG in `art/` and rendered to PNG by `scripts/render-art.sh`. `robots.txt` allows every crawler and names the sitemap, which lists the game's one address. None of this runs script: the page stays within its Content-Security-Policy.

## Decisions & Alternatives

| Decision | Chosen | Alternatives Considered | Rationale |
|---|---|---|---|
| Rendering | Plain DOM through a small helper that sets text with `textContent`; redraw the screen after each command | Preact or another small framework; web components (Lit) | Zero runtime dependencies, safe-by-construction text that is easy to audit, and a redraw fits the one-value run. A framework's escape hatch for HTML would need policing; its ergonomics are not needed for screens of lists and forms. |
| Level-specific screens | A renderer per career level for its panels, inside a shared shell | One generic renderer for every level | Each level is a different game with different panels; a shared shell keeps the scene, recap, reviews and endings consistent. |
| The week on screen | One scene at a time, with the team and header around it | Every moment of the week listed at once | A list of the week's moments reads as a form to fill in; one scene at a time, with its reaction before the next, is what made the mockup feel like a game. |
| Reactions | Shown after each choice until the player presses Continue | Shown above the next moment | Reading the reaction is the payoff of the choice; moving on at once buries it. |
| The recap | What changed shown at once; the moments, routine habit lines and goals in a closed disclosure | Everything shown at once; a shorter recap with the folded parts removed | Shown at once, the recap was a third of each week's reading, and most of it repeated reactions the player had just read or goals the header shows. Removing those parts would lose the week's full story, which a player looking back still wants. |
| What changed | Chips from comparing the view's bands before and after a choice, after the reaction, plus a chip for a new memory note when no band moved | Numbers changed; no chips; band chips only; a chip for every value change | The tenet puts people first, but a player learning the game needs to see that a choice landed; bands are what the view already shows. Band chips alone hid real costs, such as an engineer struggling through a night page without changing band; a chip per value change would be noise every week, and the note is the person's own account of what happened, which the tenet favours. |
| Habits | Set before Monday in the first week, then in a panel at any time | Only in a panel | Habits are the player's main lever; meeting them first makes clear the routine is handled before the first moment arrives. |
| Seed choice | Drawn from the browser's cryptographic random source | A fixed seed; the clock | A random seed gives a fresh run each time; the clock and `Math.random` are kept out of the game. |
| Seed on screen | Not shown; carried in the save and the exported file's name | Shown on the start and ended screens | A number with no meaning to the player makes the game read like a debug build. A run is reproduced from its save, which holds the seed and every command, so showing the seed alone adds nothing for a bug report. |
| Version scheme | `v<major>.<minor>.<commit count> (<short hash>)`, stamped by the build from git | Semantic version bumped by hand; the CI run number; the date; a git tag or release per deploy | A hand bump is forgotten, and two deploys then share a number. The CI run number also counts pull-request runs and restarts with a renamed workflow. A date is not unique within a day. A tag or release per deploy needs the workflow to write to the repository, which the deploy otherwise does not. The commit count rises with every push to `main` and starts again at each major or minor, as version numbers usually do; the hash points to the exact commit. A count over the whole history would never reset, which reads oddly after a bump. |
| Where the version shows | In small print on the start screen | A footer on every screen; only in the page's source | The start screen is where every run begins and ends up again; a footer on every screen competes with the scene. Hidden in the source, a player could not quote it. |
| Start screen | A career ladder of every level, marked playable or coming later, beside the pitch and two named buttons | A promotion email from the player's new boss; an org chart that grows on load | The ladder shows the game's core idea, a new job at every level, rather than telling it, and grows as levels ship. The email is atmospheric but only tells the climb; an animated org chart is the most eye-catching and the hardest to keep legible at phone width. |
| Rungs not yet built | Shown, marked **Coming later** | Hidden until playable | The climb is the promise of the game; hiding the upper levels makes it read as a line-manager game. Marking them keeps the page honest about what can be played today. |
| Disclaimer placement | On the start screen, always | A dismissable banner; a separate about page | A banner is dismissed unread and an about page is never opened; small print on the screen every run starts from is seen without getting in the way. |
| Background | A circuit-board pattern as a CSS mask over a theme colour, served as a file | A coloured image per theme; a CSS-only pattern of gradients; a photo | One small image serves both themes. Gradients can draw a grid but not traces and chips, and a photo is heavy and fights the text. Serving it as a file keeps the strict CSP: an inlined `data:` image would be blocked. |
| End-to-end tests | Playwright against the production build, in Chromium | Only unit tests in `happy-dom`; Vitest's browser mode | `happy-dom` has no Content-Security-Policy and no real asset loading, so a blocked background or script would pass every unit test. Playwright serves the real build; Vitest's browser mode tests modules, not the deployed page. |
| Playtests | Whole runs played by scripted players in the browser, on request and weekly, against the local build or a deployed copy | Playing runs by hand; folding them into the end-to-end suite | Hand-played runs found most of the game's playability problems but are slow and easy to skip; in the end-to-end suite they would slow every commit. Fixed seeds keep every failure replayable. |
| Linter | oxlint with its type-aware companion, oxlint-tsgolint | ESLint with typescript-eslint; Biome | typescript-eslint supports only TypeScript before 6.1, and the project builds with TypeScript 7; ESLint would need a second, older TypeScript and so lint against a different compiler. oxlint runs ESLint's core rules and ports of typescript-eslint's without TypeScript's JavaScript API, and its type-aware rules are built on TypeScript 7. Biome has no type-aware rules. |
| A month on screen | Named in months from the level's start, with each moment's week of the month and day | Weeks throughout; a calendar of the month | Months are the senior manager's turn; weeks would make a six-month review read as 24 weeks. A calendar would show twenty days for a handful of moments. |
| Trust at the handover | In words, the bands of trust | Hidden, as at the line manager; as a number | Choosing who leads your team is a judgement about people the player knows; trust is what makes a promoted engineer a developing manager, so hiding it would make the choice a guess. |
| Projects | A timeline per project on a shared axis of weeks, with a forecast at the pace so far | A Kanban board; a burndown chart per project | The game tracks a project's scope, progress, start and deadline, not tasks or who works on which project, so a board would show invented tickets and suggest moving work through stages the player does not move; a burndown per project shown at once is cramped. A shared timeline lines the projects up against each other and turns "behind" into a week it lands; each project's burndown opens from its timeline, from the turn loop's record of its progress. |
| Calibration controls | Top ratings in a sentence per team, with one control to hold one back; counts per rating beside the delivery, with a control per rating to move a head, folded | Dragging heads between columns; one slider per team | The choice is whose people give a top rating up, so the team and its manager come first and the counts are there when wanted; per-rating controls work on a keyboard and at phone width. |
| The week screen on a big screen | Fit the window, header across the top and the columns each scrolling on their own | One long page, as before; tabs for team, projects and habits; a fixed sidebar beside a scrolling scene | A choice is weighed against the people it lands on; on one long page the team, the projects and the habits sat beside and below the scene, a scroll away from the choice. Tabs hide the people while choosing. A fixed sidebar fits only one side panel. Columns that scroll on their own keep every panel's top in view, and on a phone, where nothing fits, the page scrolls as before. |
| The week screen at every level | The work in a column beside the scene (projects; teams, groups or divisions with their projects; bets; the year's plan); the people as a strip of chips, each opening their card | Every person's card in a column beside the scene, with a third column for projects and the people above; engineers grouped under the projects they staff | Every engineer's card in a column beside the scene; engineers grouped under the projects they staff | A column of full cards made the team the screen's largest element, though the week is mostly work and a choice needs only the face and mood of the person it lands on. Grouping engineers by project would need the game to assign engineers to projects, which it does not: a project is the team's, and work reaches a person through a moment. A senior manager's team stays beside its projects, not inside its manager's card, since the team's mood and risk are what its projects' trouble is read against. |
| Goals and promotion in the header | Icon buttons opening panels; the promotion keeps a short status in view | A second header row with the promotion sentence and a pill per goal | The second row took a band of the window for text that changes once a quarter. The goals are read when planning, not at every choice, so a press away is enough; the promotion's state is what a player loses track of, so its short form stays on screen. |
| Header stats | An icon beside each value, the label as tooltip and hidden text; energy as a battery filled to its band | Labels in words before each value; a meter bar for energy | The labels were the header's longest words and said what the icons say at a glance; a battery reads as energy without a label and shows the band as well as the meter did. The values stay words, which is how the game tells the player's state. |
| Save tools | Icon buttons named by tooltip, in the header on the week screen | Text buttons in a row under the screen | Under the screen they took a row of the window's height for actions used once a session; as icons beside How to play they take a few centimetres of the header, and their names stay one hover or one screen-reader read away. |
| Habits and How to play | Panels opened from the header, laid over the columns, closed by default | Habits as a side panel and How to play under the scene or in the side column; How to play open in a level's first turns | Habits are the player's own settings, so they belong with the energy and reputation they shape, in the band about the player; as a side panel they shared a column with the projects. How to play is reference text a player reads once and returns to when stuck; shown in a column, open or folded, it took space beside every choice. A **?** in the header is where players look for help, and the Before Monday line points new players to it. |
| Face animation | A reaction when a face's bands change, a blink, a turning ring; CSS only, off under reduced motion | No motion; an animated expression for every chip | Without motion, a changed face looks the same as an unchanged one until compared; animating every chip would be noise. A reaction ties the change to the face it happened to, and the blink keeps the strip alive without drawing the eye. |
| Faces | Drawn in code as inline SVG from traits hashed from the person, with the expression from the bands shown | Initials in a coloured disc; image files of portraits; emoji | Initials tell people apart but show no mood. Portrait files cost art for every combination and cannot change expression with the bands. Emoji look different on every system. Shapes in code are small, follow the bands exactly, and need no image the Content-Security-Policy would have to allow. |
| Invalid content | Dropped; listed on the page only in the development build | Always listed; failing to start | Players should not see authoring errors; authors should. The build already fails on invalid content, so this only matters for a bundle edited by hand. |
| Where promises are remembered | Notes already in people's history, named by a table of promises | A promise field the simulation keeps; promises declared in each situation's content | The notes already record each promise where it was made, and the follow-up situations already read them; a table that names them adds no state and no content schema. A test checks that every note the table names is one the content or a level writes. |

## Open Questions & Future Decisions

### Deferred
1. Undo within a week.
2. Animation beyond the faces: chips arriving, a reaction scene easing in.
3. Accessibility beyond what semantic HTML and the automated check find: a walkthrough with a screen reader.

## References

- [High-level design](../../high-level-design.md)
- [Turn loop](../turn-loop/turn-loop-design.md)
- [Line manager level](../line-manager/line-manager-design.md)
- [Situation engine](../situation-engine/situation-engine-design.md)
- [Performance review](../performance-review/performance-review-design.md)
- [Security rule](../../../.claude/rules/security-and-privacy.md)
