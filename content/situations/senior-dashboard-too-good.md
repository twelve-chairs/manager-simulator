---
id: senior-dashboard-too-good
title: A dashboard that looks too good
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A number that looks too good, left unasked about, becomes the number everyone else is compared with."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
choices:
  - id: ask
    label: "Ask {manager} how {team} did it"
    outcomes:
      - id: real
        when: { value: manager.skill, atLeast: 50 }
        effects:
          - { type: value, target: manager, field: motivation, amount: 4, wantTags: { serves: [recognition] }, historyNote: Was asked how their team doubled its pace }
          - { type: value, target: player, field: stress, amount: 1 }
        aftermath: "{manager} walks you through it: they split the work smaller and stopped context switching. It's real."
        debrief: "Asking how before deciding what a number means lets good work be recognised for the right reason."
      - id: gamed
        effects:
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Was asked how their team doubled its pace }
          - { type: value, target: team, field: stress, amount: -2 }
        aftermath: "{manager} admits the team has been splitting tickets to keep the chart up. Relieved, they drop the target."
        debrief: "A team counting to please a dashboard is working for the chart. Asking, without blame, lets a manager say so."
  - id: showcase
    label: "Hold {team} up to the other teams as the example"
    outcomes:
      - id: showcased
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: team, field: stress, amount: 4 }
          - { type: value, target: manager, field: motivation, amount: 3, wantTags: { serves: [recognition] } }
        aftermath: "The other managers are asked to match it. Within a month every team's chart looks better, and nothing ships sooner."
        debrief: "Holding up a number before you understand it makes it the number everyone games."
  - id: audit
    label: "Quietly have someone check {team}'s tickets"
    outcomes:
      - id: audited
        effects:
          - { type: value, target: manager, field: trust, amount: -5, historyNote: Found out you had their team's work checked }
        aftermath: "The check finds some padding and some real gains. {manager} finds out about the check before you tell them."
        debrief: "Checking behind a manager's back gets you the facts and costs you the manager who could have told you."
---

{team}'s dashboard shows tickets closed per week doubling this month. No other team is close, and nothing has shipped sooner.
