---
id: vp-acquired-team
title: An acquired team
levels: [vp]
priority: normal
cooldownWeeks: 156
waitDebrief: "An acquired team left to find its own place usually finds the exit, with the knowledge the company paid for."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: intact
    label: "Keep them intact, under their founder, reporting to you"
    outcomes:
      - id: kept
        effects:
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: -1 }
        aftermath: "The founder's team keeps shipping at startup speed, on its own stack, and stays mostly apart from everyone else."
        debrief: "Keeping an acquired team whole keeps its people, and puts off the integration you bought it for."
  - id: fold
    label: "Fold them into {lead}'s division straight away"
    outcomes:
      - id: folded
        effects:
          - { type: value, target: lead, field: stress, amount: 5 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "The integration is fast on paper. Three of the acquired engineers resign within the quarter, including the one who built the core."
        debrief: "Folding a team in fast integrates the org chart and loses the people the company paid for."
  - id: pair
    label: "Pair their founder with {lead} for two quarters, then decide together where they sit"
    outcomes:
      - id: paired
        when: { value: lead.skill, atLeast: 50 }
        effects:
          - { type: value, target: lead, field: skill, amount: 2 }
          - { type: value, target: lead, field: motivation, amount: 3, wantTags: { serves: [growth] }, historyNote: Brought an acquired team in alongside their founder }
          - { type: value, target: player, field: stress, amount: 1 }
        aftermath: "{lead} and the founder spend two quarters working side by side, and the team joins {lead}'s division with almost no one leaving."
        debrief: "Pairing a capable director with an acquired founder lets the team join at the pace trust allows."
      - id: clash
        effects:
          - { type: value, target: lead, field: stress, amount: 4, historyNote: Brought an acquired team in alongside their founder }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "{lead} and the founder spend two quarters disagreeing politely. You end up deciding where the team sits anyway."
        debrief: "A pairing needs a director with the room and skill to make it work; without them it delays the same decision."
---

The company has acquired a twelve-person startup, and its team is joining your function on Monday. Its founder has never worked anywhere larger than their own company.
