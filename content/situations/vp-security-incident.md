---
id: vp-security-incident
title: A breach in the night
levels: [vp]
priority: urgent
cooldownWeeks: 156
waitDebrief: "A security incident nobody at the top owns gets owned by whoever talks to the press first."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: disclose
    label: "Tell affected customers today, with what you know and what you don't"
    outcomes:
      - id: disclosed
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: lead, field: stress, amount: 3 }
        aftermath: "The first day is hard. By the end of the week customers are thanking you for hearing it from you first."
        debrief: "Telling customers early, with the gaps admitted, is harder on the day and keeps their trust through the rest."
  - id: wait
    label: "Wait until the investigation is complete, then tell them everything"
    outcomes:
      - id: waited
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
          - { type: value, target: lead, field: stress, amount: 2 }
        aftermath: "The full picture takes nine days. On day six a customer finds out from a security researcher's post."
        debrief: "Waiting for certainty makes the eventual message accurate and lets someone else tell it first."
  - id: lead-it
    label: "Let {lead} run the response, with you fronting it to the CEO and customers"
    outcomes:
      - id: led
        when: { value: lead.skill, atLeast: 55 }
        effects:
          - { type: value, target: lead, field: skill, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: 4, wantTags: { serves: [growth, autonomy] }, historyNote: Ran the response to the breach with you fronting it }
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "{lead} runs the room calmly; you take the hard calls with customers. The CEO asks who was running it."
        debrief: "A strong director running the response while you front it splits the load the way the crisis needs."
      - id: overwhelmed
        effects:
          - { type: value, target: lead, field: stress, amount: 6, historyNote: Ran the response to the breach with you fronting it }
          - { type: value, target: player, field: reputation, amount: -1 }
          - { type: value, target: player, field: stress, amount: 3 }
        aftermath: "{lead} is out of their depth by the second day, and you end up running it anyway, a day late."
        debrief: "A crisis is a hard first stretch; given to someone not ready for it, it costs them and the response a day."
---

Security wakes you at 2am: customer data in {lead}'s division may have been exposed through a misconfigured storage bucket. It's closed now. Nobody knows yet how much was read.
