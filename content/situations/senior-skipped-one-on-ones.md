---
id: senior-skipped-one-on-ones
title: Skipped 1:1s
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A new manager who stops meeting their people one to one is often too busy doing the job they used to have."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.skill, below: 45 }
  - name: mentor
    kind: person
    where:
      all:
        - { value: mentor.role, is: manager }
        - { value: mentor.id, isNot: { value: manager.id } }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
choices:
  - id: say-it
    label: Tell {manager} straight that 1:1s come first
    outcomes:
      - id: lands
        when: { value: manager.trust, atLeast: 50 }
        effects:
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Was told 1:1s come first }
          - { type: value, target: team, field: motivation, amount: 3 }
        aftermath: "{manager} puts the 1:1s back in the calendar, and keeps them."
        debrief: Said plainly to a manager who trusts you, a rule like this sticks.
      - id: bristles
        effects:
          - { type: value, target: manager, field: trust, amount: -3 }
          - { type: value, target: manager, field: stress, amount: 3 }
        aftermath: "{manager} says they'll fix it, in the voice people use when they feel told off."
        debrief: The same words from someone a new manager doesn't trust yet land as a reprimand, not advice.
  - id: pair-up
    label: Pair {manager} with {mentor} for a month
    outcomes:
      - id: mentor-strong
        when: { value: mentor.skill, atLeast: 55 }
        effects:
          - { type: value, target: manager, field: skill, amount: 4, historyNote: Spent a month learning from another manager }
          - { type: value, target: mentor, field: stress, amount: 4 }
          - { type: value, target: mentor, field: motivation, amount: 3, wantTags: { serves: [recognition] } }
        aftermath: "{mentor} shows {manager} how they protect their 1:1 time. By the end of the month {manager} does the same."
        debrief: A strong manager teaching a new one passes on habits faster than any rule from you.
      - id: mentor-weak
        effects:
          - { type: value, target: manager, field: skill, amount: 1 }
          - { type: value, target: mentor, field: stress, amount: 5 }
        aftermath: "{mentor} does their best, but is still working out the same things."
        debrief: Pairing two managers who are both still learning shares the load more than it shares the skill.
  - id: let-it-be
    label: Leave it; they'll find their rhythm
    outcomes:
      - id: drift
        effects:
          - { type: value, target: team, field: motivation, amount: -4 }
          - { type: value, target: team, field: stress, amount: 3 }
        aftermath: The 1:1s keep slipping. {team} starts bringing problems to each other instead.
        debrief: A new manager rarely finds the rhythm of 1:1s alone while the work keeps pulling them back in.
---

You notice from {team}'s calendars that {manager} has cancelled most of their 1:1s this month to keep up with reviews and incidents.
