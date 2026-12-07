---
id: vp-freeze-exception
title: An exception to the freeze
levels: [vp]
priority: normal
cooldownWeeks: 156
waitDebrief: "An exception asked for and not answered is an answer: the director stops asking, and starts planning without you."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
  - name: other
    kind: person
    where:
      all:
        - { value: other.role, is: manager }
        - { value: other.id, isNot: { value: lead.id } }
choices:
  - id: argue
    label: "Argue for the exception with your CEO"
    outcomes:
      - id: granted
        when: { value: player.reputation, atLeast: 60 }
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: lead, field: motivation, amount: 4 }
          - { type: value, target: lead, field: trust, amount: 3, historyNote: Saw you win an exception to the freeze }
        aftermath: "Your CEO grants one role, and notes that it's the only one this quarter. {lead} has their hire."
        debrief: "Spending standing on an exception gets the hire and makes the next one harder to ask for."
      - id: denied
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
          - { type: value, target: lead, field: trust, amount: 1 }
        aftermath: "Your CEO says no, and asks whether you understand what the freeze is for."
        debrief: "Arguing for an exception without the standing to win it costs standing, and the freeze holds."
  - id: reallocate
    label: "Move an open role from {other}'s division to {lead}'s"
    outcomes:
      - id: moved
        effects:
          - { type: value, target: lead, field: motivation, amount: 3 }
          - { type: value, target: other, field: motivation, amount: -4, historyNote: Lost an open role to another division in the freeze }
          - { type: value, target: other, field: trust, amount: -2 }
        aftermath: "{lead} gets the role. {other} had been saving it for the second half, and says so."
        debrief: "Moving a role keeps the freeze and gives where it's needed; the director it came from pays for the decision."
  - id: hold
    label: "Hold the freeze, and help {lead} cut scope to fit the team they have"
    outcomes:
      - id: held
        effects:
          - { type: value, target: lead, field: stress, amount: 2 }
          - { type: value, target: lead, field: skill, amount: 2, historyNote: Cut scope with you to live within the freeze }
          - { type: value, target: player, field: stress, amount: 2 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "You spend an afternoon with {lead} cutting the plan. It's smaller, and it's honest."
        debrief: "Holding the freeze and helping a director fit the plan to the team is the slow answer, and the one the CEO can trust."
---

The company has frozen hiring. {lead} asks for an exception: their division's biggest project can't land on time without one more senior engineer.
