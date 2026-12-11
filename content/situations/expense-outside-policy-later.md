---
id: expense-outside-policy-later
title: The next trip
levels: [line-manager]
priority: normal
once: true
waitDebrief: "Left to sort out the hotel alone a second time, the engineer books what they can and keeps the receipt to themselves."
roles:
  - name: engineer
    kind: person
    where:
      all:
        - { value: engineer.team, is: { value: player.team } }
        # Approving it quietly has its own follow-up: the precedent it sets.
        - any:
            - { history: engineer, situation: expense-outside-policy, choice: exception, atLeast: 1 }
            - { history: engineer, situation: expense-outside-policy, choice: explain, atLeast: 1 }
            - { history: engineer, situation: expense-outside-policy, choice: reject, atLeast: 1 }
        # A season on, not the week after.
        - { history: engineer, situation: expense-outside-policy, withinWeeks: 13, is: 0 }
choices:
  - id: policy
    label: "Tell them to book inside the policy, even if it's further out"
    outcomes:
      - id: remembered
        when: { history: engineer, situation: expense-outside-policy, choice: explain, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: trust, amount: 2 }
        aftermath: "{engineer} had booked it already: inside the limit, two stops out. \"I remembered what you said.\""
        debrief: "Explaining a rule once saves explaining it every time after."
      - id: twice
        when: { history: engineer, situation: expense-outside-policy, choice: reject, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: -4 }
          - { type: value, target: engineer, field: trust, amount: -3, historyNote: Was held to the travel limit a second time }
        aftermath: "{engineer} asks whether someone else could go to the customer this time."
        debrief: "A rule enforced flatly twice tells a person the trips cost them, not the company."
      - id: arbitrary
        effects:
          - { type: value, target: engineer, field: motivation, amount: -3 }
          - { type: value, target: engineer, field: trust, amount: -2 }
        aftermath: "{engineer} points out that the last trip was an exception, and nothing about the hotels has changed."
        debrief: "Holding the line after making an exception, with nothing different, reads as arbitrary."
  - id: pre-approve
    label: "Write the exception before they book, citing the last one"
    outcomes:
      - id: routine
        when: { history: engineer, situation: expense-outside-policy, choice: exception, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: trust, amount: 2 }
          - { type: value, target: engineer, field: motivation, amount: 2 }
        aftermath: "Finance replies within the hour: the last exception said why, so this one needs no new argument."
        debrief: "A documented exception makes the second one easy: the reasoning is already written down."
      - id: repaired
        when: { history: engineer, situation: expense-outside-policy, choice: reject, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: trust, amount: 3, historyNote: Had the exception written up this time }
          - { type: value, target: engineer, field: motivation, amount: 3 }
        aftermath: "{engineer} reads your note twice. \"Last time I paid for it myself,\" they say, not quite letting it go."
        debrief: "Doing right by someone the second time repairs some of the first, not all of it."
      - id: unused
        effects:
          - { type: value, target: engineer, field: motivation, amount: 2 }
          - { type: value, target: player, field: stress, amount: 1 }
        aftermath: "{engineer} had already found a hotel inside the policy, two stops out. The exception goes unused."
        debrief: "Someone who was told the rule clearly often solves the next case before you do."
  - id: leave
    label: "Leave it to them to sort out"
    outcomes:
      - id: own-cost
        when: { history: engineer, situation: expense-outside-policy, choice: reject, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: -3 }
        aftermath: "{engineer} books the cheapest room there is, an hour out, and doesn't claim the taxi."
        debrief: "Someone who paid last time assumes they'll pay again, and stops asking."
      - id: left
        effects:
          - { type: value, target: engineer, field: motivation, amount: -1 }
        aftermath: "{engineer} books what they can find and hopes finance doesn't ask."
        debrief: "Leaving the same problem with the same person twice is a choice too."
---

{engineer} is off to see the same customer again next month. Last time it was the hotel over the travel limit; the ones near the office are over it again.
