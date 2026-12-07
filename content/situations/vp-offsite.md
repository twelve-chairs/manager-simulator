---
id: vp-offsite
title: The leadership offsite
levels: [vp]
priority: normal
cooldownWeeks: 156
waitDebrief: "A leadership team that never steps back from the quarter keeps solving the quarter's problems."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: strategy
    label: "Run two days on next year's strategy, with an outside facilitator"
    outcomes:
      - id: ran
        effects:
          - { type: value, target: lead, field: motivation, amount: 3 }
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "Two days, three decisions, one argument everyone needed to have. The CEO asks for the notes."
        debrief: "Time away to decide the year is expensive, and it's where a function's direction gets set on purpose."
  - id: skip
    label: "Skip it this year: everyone's needed on delivery"
    outcomes:
      - id: skipped
        effects:
          - { type: value, target: lead, field: motivation, amount: -2 }
          - { type: value, target: player, field: stress, amount: -1 }
        aftermath: "Nobody complains out loud. Next year's plan gets written in the gaps between this quarter's meetings."
        debrief: "Skipping the time to think saves two days and makes the year's plan a sum of quarters."
  - id: directors-design
    label: "Ask {lead} to design the agenda with the other directors"
    outcomes:
      - id: designed
        when: { value: lead.skill, atLeast: 50 }
        effects:
          - { type: value, target: lead, field: skill, amount: 2 }
          - { type: value, target: lead, field: motivation, amount: 4, wantTags: { serves: [autonomy, growth] }, historyNote: Designed the leadership offsite }
          - { type: value, target: player, field: stress, amount: 1 }
        aftermath: "The directors put the two hardest topics first, ones you'd have softened. It's the best offsite in years."
        debrief: "An agenda the directors built is one they turn up for, and they know where the hard conversations are."
      - id: thin
        effects:
          - { type: value, target: lead, field: stress, amount: 3, historyNote: Designed the leadership offsite }
          - { type: value, target: lead, field: motivation, amount: 1 }
        aftermath: "The agenda is safe and full of updates. Two days pass pleasantly and decide little."
        debrief: "Handing the agenda to someone who hasn't run one yet makes for a comfortable offsite and not much more."
---

It's time to plan the yearly leadership offsite for your directors. Last year's was mostly status updates.
