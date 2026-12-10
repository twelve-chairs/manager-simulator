---
id: tech-debt-ask
title: Time to pay down debt
levels: [line-manager]
priority: normal
cooldownWeeks: 13
waitDebrief: "Debt that's acknowledged but never scheduled keeps growing, and the engineer who raised it stops raising things."
roles:
  - name: project
    kind: project
    where:
      value: project.techDebt
      atLeast: 50
  - name: engineer
    kind: person
choices:
  - id: later
    label: Promise it after the deadline
    outcomes:
      - id: deferred
        effects:
          - { type: value, target: project, field: progress, amount: 3 }
          - type: value
            target: engineer
            field: motivation
            amount: -4
            historyNote: Was promised a clean-up after the deadline
            wantTags:
              against: [autonomy]
          - type: value
            target: project
            field: risk
            amount: 3
        aftermath: "{engineer} has heard 'after the deadline' before. {project} stays on its feature work."
        debrief: "Debt deferred keeps compounding: every week on {project} gets a little slower and a little riskier."
  - id: sprint
    label: Give the team a sprint to pay it down
    outcomes:
      - id: paid-down
        effects:
          - type: value
            target: project
            field: techDebt
            amount: -15
          - type: value
            target: project
            field: progress
            amount: -5
          - type: value
            target: engineer
            field: motivation
            amount: 4
            historyNote: Led a clean-up of the code
            wantTags:
              serves: [autonomy]
        aftermath: "{engineer} leads the clean-up, and {project} slips a few days. The build gets faster."
        debrief: "Paying down debt costs a little progress now and buys back speed and safety for the rest of the project."
---

{engineer} asks for time to clean up {project}. "Every change takes twice as long as it should."
