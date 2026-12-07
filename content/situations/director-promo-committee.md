---
id: director-promo-committee
title: The promotion committee
levels: [director]
priority: normal
cooldownWeeks: 156
waitDebrief: "A committee seat left empty means the cases from your organization are argued by people who don't know them."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: bar
    label: "Hold every case to the same bar, your organization's included"
    outcomes:
      - id: held
        effects:
          - { type: value, target: player, field: reputation, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: -3, historyNote: Saw their candidate held to the bar in committee }
        aftermath: "Your organization's weaker case doesn't go through. The committee starts asking for your read on the hard ones."
        debrief: "Holding your own cases to the bar costs one of your leaders a promotion this round and makes your word count in the room."
  - id: trade
    label: "Back a peer's weak case in return for support for yours"
    outcomes:
      - id: traded
        effects:
          - { type: value, target: lead, field: motivation, amount: 4, wantTags: { serves: [recognition] } }
          - { type: value, target: player, field: reputation, amount: -3 }
        aftermath: "Both cases go through. A month later, someone asks in the room why the two were waved through together."
        debrief: "Trading votes gets your candidate promoted and teaches the committee that your support can be bought."
  - id: coach
    label: "Hold the bar, and sit with {lead} to make next round's case stronger"
    outcomes:
      - id: coached
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: lead, field: skill, amount: 2, historyNote: Rebuilt a promotion case with you after committee }
          - { type: value, target: lead, field: motivation, amount: -1 }
        aftermath: "The case doesn't go through this round. {lead} leaves your session knowing exactly what the next one needs."
        debrief: "Holding the bar and then helping close the gap is slower, and it's the version both the committee and your leader trust."
---

You sit on this quarter's promotion committee. One of the cases from {lead}'s group is weaker than the others in the room, and a peer director has quietly suggested you support each other's candidates.
