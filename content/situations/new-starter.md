---
id: new-starter
title: A new starter
levels: [line-manager]
priority: normal
when:
  value: week
  atLeast: 5
waitDebrief: "A new starter left to find their own way loses weeks, and often decides early whether the team has room for them."
roles:
  - name: newcomer
    kind: person
    where:
      all:
        - value: newcomer.tenureWeeks
          atMost: 4
        # Once onboarded, either way, a newcomer is no longer new.
        - history: newcomer
          situation: new-starter
          is: 0
  - name: buddy
    kind: person
    where:
      value: buddy.tenureWeeks
      atLeast: 5
choices:
  - id: docs
    label: Point them at the wiki
    outcomes:
      - id: lost
        effects:
          - { type: value, target: newcomer, field: skill, amount: 1 }
          - type: value
            target: newcomer
            field: motivation
            amount: -4
            historyNote: Pointed at the wiki on arrival
          - type: value
            target: newcomer
            field: stress
            amount: 4
        aftermath: "{newcomer} reads the wiki. Half of it is out of date. They learn what the wiki covers, and nobody else loses a week to it."
        debrief: "Documentation helps, but a new person needs someone to ask; left alone, they take months longer to be effective."
  - id: buddy-up
    label: "Pair {newcomer} with {buddy} for their first month"
    outcomes:
      - id: settles-in
        effects:
          - type: value
            target: newcomer
            field: skill
            amount: 3
            historyNote: Onboarded with a buddy
          - type: value
            target: newcomer
            field: motivation
            amount: 4
          - type: value
            target: buddy
            field: stress
            amount: 3
          - type: value
            target: buddy
            field: motivation
            amount: 2
            wantTags:
              serves: [recognition]
        aftermath: "{newcomer} ships a small fix in their second week."
        debrief: "A named buddy is the cheapest onboarding there is; it costs the buddy a little time and pays back for months."
---

{newcomer} joined the team this month. Their laptop works; their calendar is still empty.
