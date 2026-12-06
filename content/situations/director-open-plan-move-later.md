---
id: director-open-plan-move-later
title: The next round of moves
levels: [director]
priority: normal
once: true
waitDebrief: "Facilities plans the next round with whatever it heard last time, and the group lives with it."
# A quarter or more after the move was settled, not the quarter after.
when:
  all:
    - any:
        - { presented: director-open-plan-move, choice: accept, atLeast: 1 }
        - { presented: director-open-plan-move, choice: ask-lead, atLeast: 1 }
        - { presented: director-open-plan-move, choice: fight, atLeast: 1 }
    - { presented: director-open-plan-move, withinWeeks: 13, is: 0 }
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
        - { history: lead, situation: director-open-plan-move, atLeast: 1 }
  - name: group
    kind: team
    form: aggregate
    where: { value: group.leader, is: { value: lead.id } }
  - name: executive
    kind: person
    where: { value: executive.role, is: executive }
choices:
  - id: let-them
    label: Let facilities plan the next round as they see fit
    outcomes:
      - id: done-to-them
        when: { presented: director-open-plan-move, choice: accept, atLeast: 1 }
        effects:
          - { type: value, target: group, field: motivation, amount: -4 }
          - { type: value, target: group, field: stress, amount: 2 }
          - { type: value, target: lead, field: trust, amount: -2 }
        aftermath: "The next move comes as a calendar invite too. Nobody in {group} is surprised."
        debrief: Accepting twice turns a one-off into how things are done to the group.
      - id: unasked
        effects:
          - { type: value, target: group, field: motivation, amount: -2 }
        aftermath: "Facilities plans without asking. {lead} hears about it from their own people."
        debrief: What the group earned in the last move doesn't carry over unless someone asks for it.
  - id: ask-group
    label: Ask {lead} to answer for {group}, and back what they say
    outcomes:
      - id: after-the-fact
        when: { presented: director-open-plan-move, choice: accept, atLeast: 1 }
        effects:
          - { type: value, target: group, field: motivation, amount: 2 }
          - { type: value, target: lead, field: trust, amount: 2, historyNote: Was asked about the floor after the move }
        aftermath: "{lead} sends facilities a list: quiet rooms, the desks by the windows, fewer meeting rooms. It is what {group} would have said before the move."
        debrief: Asking after the fact still helps, and shows the group what it cost not to ask first.
      - id: shaped-again
        when: { presented: director-open-plan-move, choice: ask-lead, atLeast: 1 }
        effects:
          - { type: value, target: group, field: motivation, amount: 3 }
          - { type: value, target: lead, field: trust, amount: 2, historyNote: Was asked to help plan the next floor }
        aftermath: "{lead} answers in a paragraph: the two changes facilities made are the two things {group} uses most. Facilities asks them to help plan the next floor."
        debrief: A move the group shaped is one it will help shape again.
      - id: back-on-the-plan
        effects:
          - { type: value, target: group, field: motivation, amount: 1 }
          - { type: value, target: lead, field: trust, amount: 1 }
        aftermath: "The move you delayed is back on the plan. {lead} asks whether this time {group} gets a say instead of a fight."
        debrief: Delaying a decision without shaping it leaves the same question for later.
  - id: escalate
    label: Take it to {executive} before facilities decides
    outcomes:
      - id: again-upstairs
        when: { presented: director-open-plan-move, choice: fight, atLeast: 1 }
        effects:
          - { type: value, target: executive, field: trust, amount: -4, historyNote: Had a second facilities question brought to them }
        aftermath: "{executive} reminds you, briefly, that this reached them once already."
        debrief: Escalating the same kind of decision twice spends trust you will want for something bigger.
      - id: upstairs
        effects:
          - { type: value, target: executive, field: trust, amount: -2 }
          - { type: value, target: group, field: motivation, amount: 1 }
        aftermath: "{executive} asks why facilities isn't something your senior managers settle."
        debrief: A space decision taken upstairs is one the group could have shaped itself.
---

Facilities is planning the next round of moves and asks how {group}'s floor has worked out since the last one.
