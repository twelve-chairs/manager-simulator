---
id: status-update-green-later
title: The green comes out
levels: [line-manager]
priority: normal
cooldownWeeks: 13
waitDebrief: "Left unanswered, the question answers itself: leadership decides the status was wrong, and who to ask next time."
roles:
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: player.team } }
        - { value: project.status, is: active }
        - { value: project.behind, is: true }
  - name: engineer
    kind: person
    where:
      all:
        - { value: engineer.team, is: { value: player.team } }
        - { history: engineer, situation: status-update, choice: report-green, withinWeeks: 26, atLeast: 1 }
        - { history: engineer, situation: status-update-green-later, withinWeeks: 26, is: 0 }
choices:
  - id: blame
    label: "Say the team's numbers were off"
    outcomes:
      - id: blamed
        effects:
          - { type: value, target: player, field: reputation, amount: -1 }
          - { type: value, target: engineer, field: trust, amount: -6, historyNote: Heard you blame the team for your status }
          - { type: value, target: engineer, field: motivation, amount: -4 }
        aftermath: "Leadership moves on. {engineer} hears what you said about the team's numbers by the end of the day."
        debrief: "Blaming the team for a status you gave saves a little standing and spends the trust of the people who heard it."
  - id: own-it
    label: "Own it: say it was never green, and show the real plan"
    outcomes:
      - id: owned
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: project, field: risk, amount: -5 }
          - { type: value, target: engineer, field: trust, amount: 4, historyNote: "Saw you own a status that wasn't green" }
        aftermath: "Leadership is cooler with you for a while, but the real plan gets help, and {engineer} heard you take it on yourself."
        debrief: "Owning a status that wasn't true costs standing once. Hiding it again costs it every time it comes out."
  - id: hold
    label: "Call it a blip, and keep it green"
    outcomes:
      - id: held
        effects:
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: project, field: risk, amount: 8 }
          - { type: value, target: engineer, field: stress, amount: 5, historyNote: Was asked to keep a green status true }
        aftermath: "Leadership takes your word for it, again. {engineer} works late to make it so."
        debrief: "A green held a second time is a bigger bet on the same team, and they are the ones paying for it."
---

Someone in leadership has looked closely at {project}: it's still behind, weeks after you called it green. They ask you what happened.
