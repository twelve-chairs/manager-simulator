---
id: senior-calm-intern
title: An intern for the summer
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "An intern place nobody claims goes to another group, and so does the hire it might have become."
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
        - { value: team.stress, below: 45 }
choices:
  - id: engineer-mentors
    label: "Take the intern on {team}, mentored by one of its engineers"
    outcomes:
      - id: mentored
        effects:
          - { type: value, target: team, field: motivation, amount: 2 }
          - { type: value, target: team, field: stress, amount: 4 }
          - { type: value, target: manager, field: skill, amount: 1, historyNote: Hosted an intern on their team }
        aftermath: "The engineer who mentors the intern grows into it visibly. By August the intern has shipped a small feature and asked to come back."
        debrief: "An intern mentored by an engineer grows the mentor as much as the intern; a calm team is where it can be afforded."
  - id: manager-mentors
    label: "Take the intern, with {manager} mentoring them directly"
    outcomes:
      - id: manager-mentored
        effects:
          - { type: value, target: manager, field: stress, amount: 4, historyNote: Mentored an intern themselves }
          - { type: value, target: manager, field: motivation, amount: 2 }
          - { type: value, target: team, field: motivation, amount: 1 }
        aftermath: "The intern learns a lot from {manager}, who spends the summer a little more stretched than usual."
        debrief: "A manager who mentors an intern themselves does it well, and spends time the team could have used to grow one of its own."
  - id: decline
    label: "Decline: the team should stay focused on delivery"
    outcomes:
      - id: declined
        effects:
          - { type: value, target: team, field: motivation, amount: -1 }
          - { type: value, target: manager, field: motivation, amount: 0, historyNote: Had an intern place for their team turned down }
        aftermath: "Another group takes the place. {team} ships on schedule, as it would have anyway."
        debrief: "Turning down a growth chance a calm team could afford keeps it focused and keeps its engineers from learning to teach."
---

Recruiting has one summer intern place left and offers it to your group. {team}, led by {manager}, is calm and on schedule.
