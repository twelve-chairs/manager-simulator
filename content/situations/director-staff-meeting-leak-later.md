---
id: director-staff-meeting-leak-later
title: Sensitive news, again
levels: [director]
priority: normal
once: true
waitDebrief: "Sensitive news left off the agenda reaches the organization anyway, the way the last leak did."
# A quarter or more after the leak was settled, not the quarter after.
when:
  all:
    - any:
        - { presented: director-staff-meeting-leak, choice: hunt, atLeast: 1 }
        - { presented: director-staff-meeting-leak, choice: ignore, atLeast: 1 }
        - { presented: director-staff-meeting-leak, choice: agreement, atLeast: 1 }
    - { presented: director-staff-meeting-leak, withinWeeks: 13, is: 0 }
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
        - { history: lead, situation: director-staff-meeting-leak, atLeast: 1 }
choices:
  - id: withhold
    label: Keep the reorganization out of the room
    outcomes:
      - id: broken
        when: { presented: director-staff-meeting-leak, choice: agreement, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: trust, amount: -3, historyNote: Was kept out of a reorganization after you agreed what the staff meeting shares }
        aftermath: "{lead} finds out from a peer's calendar, and asks what the agreement was for."
        debrief: Withholding after agreeing to share breaks the one thing that stopped the leaks.
      - id: rumours
        effects:
          - { type: value, target: lead, field: motivation, amount: -2 }
        aftermath: "The room talks about the budget and nothing else. Rumours of a reorganization arrive anyway."
        debrief: Keeping news out of the room keeps it out of your hands, not out of the organization.
  - id: share
    label: Share it in the room, and say what goes to the groups and when
    outcomes:
      - id: kept
        when: { presented: director-staff-meeting-leak, choice: agreement, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: trust, amount: 3, historyNote: Saw the staff meeting keep what it agreed }
          - { type: value, target: lead, field: motivation, amount: 2 }
        aftermath: "The room knows the rule and keeps it. {lead}'s group hears about the reorganization from {lead}, on the day you agreed."
        debrief: An agreement kept the second time is how it becomes trusted.
      - id: silent-room
        when: { presented: director-staff-meeting-leak, choice: hunt, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: trust, amount: 1 }
        aftermath: "The room listens and says almost nothing. {lead} takes notes and asks no questions."
        debrief: Hunting the last leaker still costs you the conversation this news needed.
      - id: leaked-again
        effects:
          - { type: value, target: lead, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: -2 }
        aftermath: "It reaches the engineers by Thursday, with the reorganization's names wrong."
        debrief: A leak nobody addressed is how the next one happens.
  - id: ask-room
    label: Ask the room how it wants to handle news like this
    outcomes:
      - id: thaw
        when: { presented: director-staff-meeting-leak, choice: hunt, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: trust, amount: 2 }
          - { type: value, target: lead, field: motivation, amount: 1 }
        aftermath: "After a long silence, {lead} speaks first. The room agrees what stays and what goes."
        debrief: Asking after hunting is slower, and it is how a room starts talking again.
      - id: agreed-slowly
        effects:
          - { type: value, target: lead, field: trust, amount: 1 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "The room agrees, roughly, what is for the room. It takes the whole meeting."
        debrief: Agreeing the rule in the room works; agreeing it before the news arrives works better.
---

Next year's budget is on your staff meeting's agenda again, and this time there's a reorganization in it.
