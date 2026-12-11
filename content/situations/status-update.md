---
id: status-update
title: Status update to leadership
levels: [line-manager]
priority: normal
cooldownWeeks: 13
waitDebrief: "A missed status update doesn't stop leadership forming a view of the project; it just forms without you."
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
    where: { value: engineer.team, is: { value: player.team } }
choices:
  - id: report-green
    label: "Say {project} is green and catch up quietly"
    outcomes:
      - id: green-with-time
        when: { value: project.weeksToDeadline, atLeast: 8 }
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: project, field: risk, amount: 4 }
          - { type: value, target: engineer, field: stress, amount: 3, historyNote: Was asked to make a green status true }
        aftermath: "Nobody asks a follow-up question. With two months to go, {engineer} and the team have time to make the green true."
        debrief: "Green with months in hand is a bet the team can catch up before anyone looks. If it's still behind when someone does, it comes out."
      - id: green
        effects:
          - type: value
            target: player
            field: reputation
            amount: 2
          - type: value
            target: project
            field: risk
            amount: 8
          - { type: value, target: engineer, field: stress, amount: 3, historyNote: Was asked to make a green status true }
        aftermath: "Nobody asks a follow-up question. {engineer} and the team now have to make the green true."
        debrief: "Reporting green when it isn't buys a quiet week and spends your credibility on the day it comes out."
  - id: amber
    label: "Say {project} is amber, with a recovery plan"
    outcomes:
      - id: amber-long
        when:
          all:
            - { value: player.reputation, atLeast: 40 }
            - { value: project.weeksToDeadline, atLeast: 8 }
        effects:
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: player, field: stress, amount: 7 }
          - { type: value, target: project, field: risk, amount: -5 }
          - { type: value, target: engineer, field: stress, amount: -3, historyNote: "Got leadership's help with a blocker" }
        aftermath: "Leadership offers help with {engineer}'s blocker, and asks for a weekly update until it's green: two months of them."
        debrief: "Amber with months to go buys help, and a weekly spotlight for all of them. Close to the date, the same amber is cheap."
      - id: amber-plan
        when:
          value: player.reputation
          atLeast: 40
        effects:
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: project, field: risk, amount: -5 }
          - { type: value, target: engineer, field: stress, amount: -3, historyNote: "Got leadership's help with a blocker" }
        aftermath: "Leadership asks two hard questions, offers help with {engineer}'s blocker, and asks for a weekly update until it's green."
        debrief: "Bad news early, with a plan, keeps your credibility and often gets you help. It also gets you watched until it's fixed."
      - id: amber-doubted
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: project, field: risk, amount: -5 }
          - { type: value, target: engineer, field: stress, amount: -3, historyNote: "Got leadership's help with a blocker" }
        aftermath: "Leadership offers help with {engineer}'s blocker, then asks, not quite lightly, whether you have the team under control. A weekly update is now on your calendar."
        debrief: "Honest amber still gets help. When your standing is already thin, it also confirms the doubts, and that's the price of not hiding it."
  - id: send-notes
    label: Skip the meeting and send notes
    outcomes:
      - id: notes
        effects:
          - type: value
            target: player
            field: reputation
            amount: -3
        aftermath: "The notes are read after the meeting, by which time the meeting has formed its own view."
        debrief: "Status meetings are where impressions form. Absent, you've left the story to others."
---

It's your turn to give leadership a status update on {project}, which is behind schedule. Amber brings help and a weekly spotlight; green buys quiet, if the team can catch up before anyone looks.
