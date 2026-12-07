---
id: director-deputy
title: Who covers for you
levels: [director]
priority: normal
cooldownWeeks: 156
waitDebrief: "A director with no one named to cover them finds out who it is the week they are ill."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
        - { value: lead.skill, atLeast: 45 }
  - name: other
    kind: person
    where:
      all:
        - { value: other.role, is: manager }
        - { value: other.id, isNot: { value: lead.id } }
choices:
  - id: name
    label: "Name {lead} as your deputy"
    outcomes:
      - id: named
        effects:
          - { type: value, target: lead, field: skill, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: 5, wantTags: { serves: [growth, recognition] }, historyNote: Was named your deputy }
          - { type: value, target: other, field: motivation, amount: -3, historyNote: Saw another senior manager named your deputy }
          - { type: value, target: player, field: stress, amount: -2 }
        aftermath: "{lead} covers your next week away and handles it well. {other} asks you, carefully, what they'd need to do to be considered."
        debrief: "Naming one deputy grows them fast and tells everyone else who is next, which some of them will hear as who isn't."
  - id: rotate
    label: "Rotate the cover between your senior managers"
    outcomes:
      - id: rotated
        effects:
          - { type: value, target: lead, field: skill, amount: 1 }
          - { type: value, target: other, field: skill, amount: 1 }
          - { type: value, target: player, field: stress, amount: 1 }
        aftermath: "Each of them covers a week in turn. Nobody grows much, and nobody feels passed over."
        debrief: "Rotating cover is fair and shows you each of them, and it grows no one as much as owning it would."
  - id: nobody
    label: "Keep it with you; you can be reached"
    outcomes:
      - id: reachable
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: lead, field: motivation, amount: -2 }
        aftermath: "You take your laptop on holiday. Two decisions wait for you anyway."
        debrief: "Being the only one who can decide keeps the organization waiting on you, on holiday and off it."
---

Your executive asks who covers for you when you're away. Nobody has been named, and {lead} has been stepping in unasked.
