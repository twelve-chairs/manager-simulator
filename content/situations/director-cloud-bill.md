---
id: director-cloud-bill
title: The cloud bill
levels: [director]
priority: normal
cooldownWeeks: 156
waitDebrief: "A cost nobody owns keeps growing until finance owns it for you."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: freeze
    label: "Freeze new infrastructure spend across the organization until it's understood"
    outcomes:
      - id: frozen
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: lead, field: motivation, amount: -3 }
          - { type: value, target: lead, field: stress, amount: 3 }
        aftermath: "Finance is pleased. Every group's plans wait a month, including the ones that had nothing to do with the bill."
        debrief: "A freeze stops the bleeding quickly and charges every group for one group's problem."
  - id: owner
    label: "Ask {lead} to own a plan to bring it down, with a date"
    outcomes:
      - id: owned
        when: { value: lead.skill, atLeast: 50 }
        effects:
          - { type: value, target: lead, field: skill, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: 3, wantTags: { serves: [autonomy, growth] }, historyNote: Owned the plan to bring the cloud bill down }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "{lead} finds the forgotten test clusters in a week and has the bill falling by the next one."
        debrief: "Giving a capable leader a cost to own, with a date, fixes it and grows them; finance sees an owner, not a freeze."
      - id: struggled
        effects:
          - { type: value, target: lead, field: stress, amount: 5, historyNote: Owned the plan to bring the cloud bill down }
          - { type: value, target: player, field: reputation, amount: -1 }
        aftermath: "{lead} works at it for a month. The bill stops growing, but finance wanted it falling by now."
        debrief: "Handing a cost to someone who can't yet see where it comes from leaves them owning the worry and not the fix."
  - id: absorb
    label: "Take it to your executive yourself: explain it and absorb it this quarter"
    outcomes:
      - id: absorbed
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: player, field: stress, amount: 3 }
        aftermath: "Your executive accepts the explanation and asks what will be different next quarter. You don't have an answer yet."
        debrief: "Shielding your groups from a cost keeps them building, and leaves the cause where it was."
---

Finance flags that your organization's cloud bill has doubled in two months. Most of the growth sits in the groups {lead} oversees.
