---
id: senior-calm-rotation
title: A quarter on another team
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A manager's request to stretch, left unanswered while things are calm, comes back when they aren't, as a resignation."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.skill, atLeast: 45 }
  - name: team
    kind: team
    form: aggregate
    where:
      all:
        - { value: team.leader, is: { value: manager.id } }
        - { value: team.stress, below: 50 }
choices:
  - id: rotate
    label: "Let {manager} spend a quarter leading another team, with someone from {team} acting in their place"
    outcomes:
      - id: rotated
        effects:
          - { type: value, target: manager, field: skill, amount: 2 }
          - { type: value, target: manager, field: motivation, amount: 3, wantTags: { serves: [growth] }, historyNote: Spent a quarter leading another team }
          - { type: value, target: team, field: stress, amount: 5 }
          - { type: value, target: team, field: motivation, amount: -2 }
        aftermath: "{manager} comes back with three ideas from the other team and a deputy in {team} who has found their feet."
        debrief: "A rotation in a calm quarter grows two people at once, the manager who goes and the one who stands in, for a few weeks of wobble."
  - id: shadow
    label: "Have {manager} shadow another team's planning instead, a day a week"
    outcomes:
      - id: shadowed
        effects:
          - { type: value, target: manager, field: skill, amount: 1 }
          - { type: value, target: manager, field: motivation, amount: 1, wantTags: { serves: [growth] } }
        aftermath: "{manager} sees how another team plans, and borrows one thing from it. {team} hardly notices they were gone."
        debrief: "Shadowing grows a manager a little without moving anything, which suits a team that can't spare them but less a manager who wants more."
  - id: stay
    label: "Keep {manager} where they are: {team} works because of them"
    outcomes:
      - id: stayed
        effects:
          - { type: value, target: manager, field: motivation, amount: -3, historyNote: Was kept where they were when they asked to stretch }
          - { type: value, target: team, field: stress, amount: -1 }
        aftermath: "{manager} keeps {team} running smoothly, and stops mentioning what else they'd like to try."
        debrief: "Keeping a good manager in place protects the team and tells the manager that doing well is how you stay put."
---

{team} is running well, and {manager} asks whether they could spend a quarter leading a different team, to learn how other teams work.
