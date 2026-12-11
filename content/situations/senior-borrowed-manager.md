---
id: senior-borrowed-manager
title: A manager on loan
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A request to lend someone out that nobody answers is a no, and the other organization remembers it as one."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.skill, atLeast: 35 }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
choices:
  - id: lend
    label: Lend {manager} for the quarter
    outcomes:
      # Busy or worse, as the team's card shows it: a quarter without its manager lands on a team with nothing spare.
      - id: overstretched
        when: { value: team.stress, atLeast: 40 }
        effects:
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Was lent to another organization's launch }
          - { type: value, target: team, field: stress, amount: 12 }
          - { type: value, target: player, field: reputation, amount: 3 }
        aftermath: "The launch lands. {team}, already busy, spends the quarter without a manager and feels every week of it."
        debrief: Lending a manager grows them, but the quarter is paid for by their team. A team that is already busy has nothing to pay it with.
      - id: grows
        when: { value: manager.want, is: growth }
        effects:
          - { type: value, target: manager, field: motivation, amount: 8, wantTags: { serves: [growth] }, historyNote: Was lent to another organization's launch }
          - { type: value, target: manager, field: skill, amount: 3 }
          - { type: value, target: team, field: stress, amount: 8 }
          - { type: value, target: player, field: reputation, amount: 3 }
        aftermath: "{manager} comes back each Friday with something new to try. {team} runs without them, not easily."
        debrief: Lending a manager who wants to grow is a gift to them and a cost to their team; it is worth it when the team can carry it.
      - id: lent
        effects:
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Was lent to another organization's launch }
          - { type: value, target: team, field: stress, amount: 8 }
          - { type: value, target: player, field: reputation, amount: 3 }
        aftermath: "{manager} does what's asked, and is glad when the quarter is over."
        debrief: A loan someone didn't want is a quarter of their team going short for a little standing.
  - id: half-time
    label: Offer two days a week
    outcomes:
      - id: a-taste
        when:
          all:
            - { value: manager.want, is: growth }
            - { value: team.stress, below: 40 }
        effects:
          - { type: value, target: manager, field: skill, amount: 1, historyNote: Spent two days a week on another organization's launch }
          - { type: value, target: manager, field: motivation, amount: -3, wantTags: { against: [growth] } }
          - { type: value, target: manager, field: stress, amount: 5 }
          - { type: value, target: team, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "{manager} gets the launch's Tuesday meetings and misses the decisions made on the other days. They had hoped for the whole thing."
        debrief: "Two days a week is a safe offer for a team and a half measure for a manager who wants to grow: they get the meetings without the job."
      - id: split
        when: { value: team.stress, below: 40 }
        effects:
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Spent two days a week on another organization's launch }
          - { type: value, target: manager, field: stress, amount: 5 }
          - { type: value, target: team, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "{manager} splits the week, and {team} keeps its footing."
        debrief: Part of a manager, lent from a team in good shape, helps the other side without leaving yours short.
      - id: stretched
        effects:
          - { type: value, target: manager, field: stress, amount: 9 }
          - { type: value, target: team, field: stress, amount: 5 }
        aftermath: "{manager} tries to do both jobs in five days, and does neither well."
        debrief: Splitting a manager whose team is already stretched gives the other side little and costs yours a lot.
  - id: decline
    label: Say {team} can't spare them
    outcomes:
      - id: declined
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: manager, field: motivation, amount: -3 }
        aftermath: The other organization finds someone else. {manager} hears about it from them, not from you.
        debrief: Keeping your people home protects this quarter, and someone always tells them what they were offered.
---

A senior manager in another organization asks to borrow {manager} for a quarter, to steady a launch that has lost its own manager. It would mean {team} running without them.
