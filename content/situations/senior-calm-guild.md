---
id: senior-calm-guild
title: A practice across teams
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "An idea two managers bring together and hear nothing back on rarely gets brought a second time."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.skill, atLeast: 50 }
  - name: team
    kind: team
    form: aggregate
    where:
      all:
        - { value: team.leader, is: { value: manager.id } }
        - { value: team.stress, below: 50 }
choices:
  - id: back
    label: "Back it: give it a morning a fortnight from every team's time"
    outcomes:
      - id: backed
        effects:
          - { type: value, target: manager, field: skill, amount: 2 }
          - { type: value, target: manager, field: motivation, amount: 2, wantTags: { serves: [growth, recognition] }, historyNote: Started a practice across your teams with your backing }
          - { type: value, target: team, field: stress, amount: 4 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "The first session draws people from every team. By the third, two teams have stopped solving the same problem twice."
        debrief: "A practice across teams costs every team some time now and saves them all from learning the same lesson separately."
  - id: own-time
    label: "Let {manager} run it, if it fits around the work"
    outcomes:
      - id: around
        effects:
          - { type: value, target: manager, field: motivation, amount: 1, wantTags: { serves: [autonomy] } }
          - { type: value, target: manager, field: stress, amount: 3 }
        aftermath: "It runs for a couple of months, well attended when things are quiet and empty when they aren't."
        debrief: "Allowing something without giving it time lets it live while the weeks are easy, and lets it lapse when they aren't."
  - id: not-now
    label: "Not now: the teams are delivering, and that's the priority"
    outcomes:
      - id: declined
        effects:
          - { type: value, target: manager, field: motivation, amount: -2 }
        aftermath: "{manager} says they understand. Each team goes on finding its own answers to the same problems."
        debrief: "Protecting delivery from a good idea keeps this quarter tidy and leaves every team to repeat the others' lessons."
---

{manager}, whose team {team} is in good shape, wants to start a monthly practice across your teams: reliability reviews, shared tooling, what each team has learned.
