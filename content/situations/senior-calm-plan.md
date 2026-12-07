---
id: senior-calm-plan
title: Next year's plan
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A plan nobody writes is written by default: next year looks like this one, whether or not it should."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.skill, atLeast: 50 }
  - name: team
    kind: team
    form: aggregate
    where:
      all:
        - { value: team.leader, is: { value: manager.id } }
        - { value: team.stress, below: 50 }
choices:
  - id: yourself
    label: "Write the group's plan yourself and share it"
    outcomes:
      - id: wrote
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: manager, field: motivation, amount: -2 }
        aftermath: "Your plan is clear and well received upstairs. Your managers read it and start working out how to deliver it."
        debrief: "A plan you write alone is quick and coherent, and your managers own it only as far as they're asked to deliver it."
  - id: managers
    label: "Ask {manager} to draft it with the other managers, and you decide on their draft"
    outcomes:
      - id: drafted
        effects:
          - { type: value, target: manager, field: skill, amount: 2 }
          - { type: value, target: manager, field: motivation, amount: 2, wantTags: { serves: [autonomy, growth] }, historyNote: Drafted next year's plan with the other managers }
          - { type: value, target: manager, field: stress, amount: 3 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "The draft is bolder than yours would have been in one place and more careful in another. You change two things and sign it."
        debrief: "A plan your managers drafted is one they'll defend, and drafting it grows them; you still decide what goes in."
  - id: copy
    label: "Carry this year's plan forward: it's working"
    outcomes:
      - id: carried
        effects:
          - { type: value, target: player, field: stress, amount: -1 }
          - { type: value, target: manager, field: motivation, amount: -1 }
        aftermath: "Next year's plan is this year's with the dates changed. Nobody objects, and nobody is excited."
        debrief: "A plan that worked is a fair starting point and a poor finishing one: a calm year is when you can afford to change direction."
---

Your manager wants your group's plan for next year by the end of the month. Things are going well, and {manager}, who runs {team}, has ideas.
