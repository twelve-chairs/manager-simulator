---
node: high-level-design
---

# Decision: People in the director's and VP's levers

## Context

Builds on [director-shape.md](director-shape.md) and [vp-shape.md](vp-shape.md), which make senior managers and directors the player's people, and leave the groups under them as numbers.

The director's two main levers are headcount and strategy bets. Both are decided on a screen of groups, each shown as a stress word and a count of projects. Nobody on that screen wants anything. The VP's annual planning, company priority and cuts have the same shape. The [director decision](director-shape.md) rejected a portfolio board because it leads with numbers and brings back the planning screen; these two levers are that board in small.

What scripted and AI play shows, over the twelve AI runs (seeds 155 to 175) that reached the director:

- **There is often nothing to decide.** Of 49 headcount cards, 19 showed every group with no projects at all, and 7 (which may be among them) showed every group reading exactly the same.
- **One group carries everything.** Several players gave the bets or the priority to the calm, expert group each time, as the safe choice. The card gives them no reason not to.
- **The result does not come back through anyone.** A placement's outcome is a line of counts. Players called it "spreading numbers around with no feedback" and "arithmetic".
- **The people thin out.** Asked what changed on promotion, players say the people they can name get fewer and the numbers get bigger. Most call VP a smaller step than director. The HLD's falsification signal for promotion ("the same thing with more people") is close.

These are language models, not people, and few of them. The counts of identical cards need no player to be believed.

At stake: the upper half of the career. Most players call the first team the best part, and describe the upper levels' choices as guesses.

## Decision Elements

**Gates**

- **No acting on engineers.** The director never acts on an individual engineer, nor the VP on an engineer or line manager (inherited from the two shape decisions). A name may be heard; it may not be managed.
- **A few scenes a turn.** The quarter's cap on moments holds. An option that needs more scenes to carry its people fails.

**Weighted criteria**

- **People first** (major; tenet *Show it through people over through numbers*): whose want, word or face the choice turns on.
- **A real choice** (major; tenet *Learnable over ambiguous*): the answer depends on the state, no one answer fits every time, and a skilled player does better.
- **A fresh role** (major; tenet *A fresh role over a continuous system*): still a director's and a VP's job, not a senior manager's with more teams.
- **Traceable** (moderate): the outcome returns by name to the choice that made it.
- **Screens to read** (moderate; tenet *Fun over authenticity*): less to parse per choice than today.
- **Reuse** (minor): how far it runs on characters, memories and folded people the simulation already holds.

## Options in the Domain

### Named asks

Heads and bets arrive as what people ask for. At headcount planning each senior manager brings one ask: a number of heads, what they would do, and what happens if the answer is no, in their own voice and shaded by who they are (a rosy one over-asks; an anxious one under-asks; one who was refused last time says so). The executive's allotment covers some of the asks and never all. The player backs asks whole; there are no steppers. A backed ask is a promise the senior manager made, checked by the next planning card; a refused one is remembered and comes back.

A bet arrives with a champion: a senior manager or a peer who wants it, for a reason that is theirs. Giving it to a group is giving it to that group's senior manager to lead, so the choice is who gets the chance and who watches. It lands or fails on them by name. A senior manager carrying one bet already says what a second would cost.

At the VP, the directors bring the asks at annual planning, the company priority goes to a director rather than to a division, and cuts name what each director would give up.

*Demonstration*

> **Headcount for the half-year.** Your executive has 8 heads. The asks come to 14.
>
> **Rosa Tanaka, Developer tools: 5.** "Four people have left and nobody is backfilled. If it's no, the migration slips, and I'd rather you heard that now." *Rosa asked for 3 in quarter 3 and got none.*
>
> **Dario Novak, Payments: 6.** "We could take the second bet on." *Payments shipped both its projects on time. Dario has overstated an ask before.*
>
> **Ilya Castellano, Platform: 3.** "We'll manage either way." *Platform is strained, by the last survey.*
>
> Back Rosa and Ilya · Back Dario · Back Rosa, and ask Dario for the case · Hold them back

- *No acting on engineers*: **passes**. The people are the senior managers and peers.
- *A few scenes a turn*: **passes**. It replaces two cards with two cards.
- *People first*: **strong**. Every option on the card is someone's, and reading the person is the skill.
- *A real choice*: **strong**. What a group says it needs and what it needs come apart by personality, trust and history, as managers' ratings already do at calibration.
- *A fresh role*: **strong**. Deciding between cases made by people who all want the same heads is a director's work, and no earlier level has it.
- *Traceable*: **strong**. Each ask carries a promise that the next card checks.
- *Screens to read*: **strong**. Three sentences and a handful of choices replace a stepper per group.
- *Reuse*: **partial**. Characters, memories and leniency carry over; asks, champions and their writing are new.

*Summary:* turns both levers into judgments about people, at the cost of writing each ask's voice.

### Named people inside each group

Two or three named people stand in each group: first those from the player's earlier teams, then engineers the group is known for. The recap tells their news, a loss names who left, and a senior manager mentions them. The levers stay as they are.

The simulation already does part of this. A person folded into a group keeps their name and rating, and when a group loses a head at that rating it can be them who quits or moves.

- *No acting on engineers*: **passes**. They are heard of, not managed.
- *A few scenes a turn*: **passes**. They live in the recap and in lines on existing cards.
- *People first*: **partial**. The numbers gain faces; the choices still turn on numbers.
- *A real choice*: **weak**. The same cards have the same answers.
- *A fresh role*: **partial**. It softens the loss of the first team without adding to the job.
- *Traceable*: **strong**. "Payments lost 3, Viktor among them" ties a loss to someone.
- *Screens to read*: **partial**. Adds lines to a recap already long.
- *Reuse*: **strong**. Folded people and the first-team line exist.

*Summary:* cheap warmth that makes losses land, and leaves the dry choices dry.

### The talent table

Headcount and bets go. Each half the director holds a talent review: who is ready, who is stuck, who could lead the new work. The player moves leaders between groups, puts one up for a role, pairs two. Heads are granted by rule and bets follow the leader chosen.

- *No acting on engineers*: **passes**.
- *A few scenes a turn*: **passes**.
- *People first*: **strong**. The whole lever is people.
- *A real choice*: **strong**. Fit between a leader and a group depends on both.
- *A fresh role*: **weak**. Judging and growing leaders is the senior manager's job one level up, which the director decision guards against.
- *Traceable*: **partial**. A move's effect is slow and shared with everything else.
- *Screens to read*: **strong**.
- *Reuse*: **weak**. Budget, bets, stakes and their reviews are rebuilt.

*Summary:* the warmest option, and the one most like the level below it.

### Ask less often

The levers keep their form and come up only when contested, as the all-hands and the quarterly review do: heads go by a standing rule unless two groups need the same ones, and bets are offered only when some group could carry one and more than one could.

- *No acting on engineers*: **passes**.
- *A few scenes a turn*: **passes**.
- *People first*: **weak**. The card that remains is the same card.
- *A real choice*: **partial**. Removes the cards with nothing to decide; the rest still go to the safest group.
- *A fresh role*: **weak**. A director who rarely staffs or bets has less of a job.
- *Traceable*: **weak**. Unchanged.
- *Screens to read*: **strong**. Fewer cards.
- *Reuse*: **strong**.

*Summary:* an afternoon's work that removes the emptiest cards and adds nothing in their place.

## Selection

**Named asks, with named people in the recap.** Named asks is the only option strong on all three major criteria. It is taken on *Show it through people over through numbers*: the choice itself moves from a number to a person, where named people alone only decorates the number. The talent table is as warm, and loses on *A fresh role*: it is the senior manager's growing of managers again.

Named people inside each group is added as the second, smaller part, for the thing asks cannot do: giving a loss a face, and keeping the first team in the story. It is limited to the recap's losses and to a senior manager's lines, so it adds no card.

From *ask less often* one rule is kept: no headcount card when no one has an ask, and no bets when no group could carry one.

The skill a player learns is reading who is asking. Three things decide whether an ask is sound, all of them visible: what the group's work and survey show, whether this person's last ask delivered what it promised, and whether they tend to ask for more or less than they need. Backing the loudest ask, the neediest group or the safest pair of hands every time each loses to reading the three together.

Committing obligates:

- an **ask** in each upper level's state: who, how many, the promise, whether it was backed, and how it turned out;
- a refusal that costs the asker's trust and not their motivation, which already moves with their want: a fixed cost for every no would make refusal the thing to avoid;
- an offer to ask for the case only where the player has reason to doubt, since offered on every ask it would be the safe answer every time;
- a trait for how a leader asks, drawn like leniency, which shows in what they ask and is never shown as a number;
- a **champion** for each bet, and bets and the company priority led by a person rather than carried by a unit;
- the level's headcount and bet specs, their screens and their balance strategies rewritten, with a naive strategy for each way of not reading the person (back the loudest, the neediest, the safest, or whoever was refused last);
- lines for each ask by personality, need and history, enough that a run repeats none;
- the retirement of the steppers, the placement recap and the headcount card's list of what the last heads did, whose job the promise takes over.

Peers stay out of it: they ask for work rather than heads, and their ask is an event of its own.

It forecloses placing heads by count, and funding a bet without giving it to someone.

Saves hold commands, so a run saved at an upper level before this replays with the new rules and may come out differently, as for any change to a level's rules.

### Built in three parts, each judged before the next

1. **Headcount asks at the director.** The smallest part that tests the idea.
2. **Champions for bets, and named people in the recap.**
3. **The VP's planning, priority and cuts**, only if the first two hold up.

At the VP, backing the most stressed divisions every time keeps nearly as many promises as reading who asks: a division's strain rarely tells them apart, so the rule becomes backing as many small asks as fit. The other rules are told apart by a clear margin.

**What would show it has failed**, measured after the first part:

- *Free, from scripted play*: over the balance harness's seeds, sound practice does not keep a clearly larger share of its promises than one that backs the biggest ask, the most stressed group's, the calmest group's or the last refused's every time. A whole run's rating is too blunt a measure for one lever.
- *From players*, asked about a time they decided who got something: fewer than two in three can name someone an answer affected; or headcount is still called arithmetic, dry or a spreadsheet by more than one in three.

If the first part fails on players but passes on scripted play, the idea is right and the writing is not. If it fails on both, *ask less often* is the fallback.
