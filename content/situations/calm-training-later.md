---
id: calm-training-later
title: Next year's training budget
levels: [line-manager]
priority: normal
once: true
quietWeek: true
waitDebrief: "Finance sets next year's training budget with or without your answer, from whatever the spreadsheet says last quarter's bought."
roles:
  - name: team
    kind: team
    where:
      all:
        - { value: team.id, is: { value: player.team } }
        - { value: team.stress, below: 60 }
        - { value: team.troubled, is: false }
  - name: engineer
    kind: person
    where:
      all:
        - { value: engineer.team, is: { value: player.team } }
        - { value: engineer.stress, below: 60 }
        - { history: engineer, situation: calm-training, atLeast: 1 }
        # A season on, not the week after.
        - { history: engineer, situation: calm-training, withinWeeks: 13, is: 0 }
choices:
  - id: write
    label: "Write it up for finance yourself"
    outcomes:
      - id: written-up
        when: { history: engineer, situation: calm-training, choice: return, atMost: 0 }
        effects:
          - { type: value, target: player, field: stress, amount: 2 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "Your two paragraphs do the job. Finance keeps the team's line as it was. {engineer} never hears it was asked."
        debrief: "A write-up keeps the budget. Letting the person who learned something say it would have kept it and grown them too."
      - id: nothing-to-write
        effects:
          - { type: value, target: player, field: stress, amount: 2 }
          - { type: value, target: player, field: reputation, amount: -1 }
        aftermath: "There's nothing to write: you handed it back. Finance halves next year's line, and thanks you again."
        debrief: "Thrift looks good once. The second time, finance takes you at your word that the team needs less."
  - id: show
    label: "Ask {engineer} to tell finance what last quarter's budget bought"
    outcomes:
      - id: shown
        when: { history: engineer, situation: calm-training, choice: ask, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 4, wantTags: { serves: [recognition, growth] }, historyNote: Told finance what the course they chose had taught them }
          - { type: value, target: player, field: reputation, amount: 2 }
        aftermath: "{engineer} talks for five minutes about the course they picked and what they've built with it since. Finance doubles the team's line."
        debrief: "Training someone chose for themselves leaves something to show for it, and they are the best one to show it."
      - id: thin
        when: { history: engineer, situation: calm-training, choice: subscription, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: -1 }
        aftermath: "{engineer} admits they opened the course library twice. Finance keeps the budget as it was, and asks for usage numbers next time."
        debrief: "A course library everyone got and nobody chose is hard to account for, and the person you ask to account for it knows that."
      - id: nothing
        effects:
          - { type: value, target: engineer, field: motivation, amount: -3, wantTags: { against: [growth] }, historyNote: Had to tell finance the training budget went back }
          - { type: value, target: player, field: reputation, amount: -1 }
        aftermath: "{engineer} has nothing to tell them: the budget went back. Finance halves next year's line."
        debrief: "Budget handed back is budget you don't get again, and the person it was meant for is the one left to say so."
  - id: more
    label: "Ask for more next year, for {engineer} to choose what it buys"
    outcomes:
      - id: granted
        when: { history: engineer, situation: calm-training, choice: ask, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 3, wantTags: { serves: [growth] } }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "Finance agrees: last time the money went on something that worked."
        debrief: "A budget spent well is the best argument for the next one."
      - id: questioned
        when: { history: engineer, situation: calm-training, choice: subscription, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 2, wantTags: { serves: [growth] } }
          - { type: value, target: player, field: reputation, amount: -1 }
        aftermath: "Finance agrees to a smaller line, and asks what became of the course library."
        debrief: "Asking for more after spending on something nobody used costs you some of the argument."
      - id: refused
        effects:
          - { type: value, target: engineer, field: motivation, amount: -1 }
          - { type: value, target: player, field: reputation, amount: -3 }
        aftermath: "Finance points out that you handed last quarter's back."
        debrief: "Asking for more of what you returned undoes the thrift and doesn't buy the training."
---

Finance is setting next year's training budgets and asks every manager what last quarter's bought. {engineer} was the one it was meant for.
