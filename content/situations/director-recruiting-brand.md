---
id: director-recruiting-brand
title: The recruiting brand
levels: [director]
priority: normal
cooldownWeeks: 156
waitDebrief: "An invitation to show the organization, left to lapse, goes to an organization that answered."
roles:
  - name: lead
    kind: person
    where: { value: lead.role, is: manager }
choices:
  - id: self
    label: Give the talk yourself
    outcomes:
      # An anxious senior manager, as their card shows them: the keynote is the wrong first stage.
      - id: spared
        when: { value: lead.personality, is: anxious }
        effects:
          - { type: value, target: player, field: reputation, amount: 3 }
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: lead, field: motivation, amount: 1, historyNote: Ran the demo in your keynote }
        aftermath: "You give the talk; {lead} runs the demo in the middle of it, and comes off stage wanting to do more."
        debrief: A keynote is a hard first stage for someone who dreads them. A part in yours builds them up to one of their own.
      - id: you
        effects:
          - { type: value, target: player, field: reputation, amount: 3 }
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: lead, field: motivation, amount: -2 }
        aftermath: The talk goes well. It took three evenings you didn't have.
        debrief: Giving every talk yourself builds your name instead of your organization's.
  - id: senior-on-stage
    label: Put {lead} on stage
    outcomes:
      - id: anxious-speaker
        when: { value: lead.personality, is: anxious }
        effects:
          - { type: value, target: lead, field: stress, amount: 8 }
          - { type: value, target: lead, field: motivation, amount: 1, historyNote: Got through a conference keynote }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "{lead} is sick with nerves for a week and gets through it. The talk is fine. They won't be doing another."
        debrief: Growth by ordeal costs more than it builds. Someone who dreads the stage needs a smaller one first.
      - id: speaker
        effects:
          - { type: value, target: lead, field: motivation, amount: 6, wantTags: { serves: [recognition, growth] }, historyNote: Gave the conference keynote }
          - { type: value, target: player, field: reputation, amount: 3 }
        aftermath: "{lead} gives the talk of the day. Three good candidates mention it in interviews."
        debrief: Putting a senior manager on stage grows them, and shows candidates the people they would work for.
  - id: decline
    label: Decline; it's a distraction
    outcomes:
      - id: declined
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
        aftermath: Another director's organization gives the keynote. Their recruiting has a good quarter.
        debrief: Declining every chance to show the organization leaves candidates to find someone else's.
---

Marketing wants your organization in a conference keynote next quarter, about what it builds and how. {lead} would be the obvious one to send.
