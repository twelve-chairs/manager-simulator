---
id: senior-two-want-one-hire
title: Two teams, one candidate
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A strong candidate left waiting while two managers argue takes the other offer they had."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
  - name: other
    kind: person
    where:
      all:
        - { value: other.role, is: manager }
        - { value: other.id, isNot: { value: manager.id } }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
  - name: otherTeam
    kind: team
    form: aggregate
    where: { value: otherTeam.leader, is: { value: other.id } }
choices:
  - id: need
    label: "Give the hire to whichever team needs them more, and tell the other manager why"
    outcomes:
      - id: to-need
        effects:
          - { type: value, target: team, field: stress, amount: -3 }
          - { type: value, target: other, field: motivation, amount: -2 }
          - { type: value, target: other, field: trust, amount: 2, historyNote: Was told plainly why the hire went elsewhere }
        aftermath: "{team} gets the hire. {other} isn't pleased, but knows the reason, and that it wasn't a coin toss."
        debrief: "Deciding on need, and saying so, costs one manager the hire and keeps their trust in how you decide."
  - id: candidate
    label: "Let the candidate meet both teams and choose"
    outcomes:
      - id: chose
        effects:
          - { type: value, target: otherTeam, field: motivation, amount: 3 }
          - { type: value, target: team, field: stress, amount: 2 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "The candidate picks {otherTeam}, whose project they found more interesting. {team}, which needed them more, goes on short."
        debrief: "A hire who chose their team starts motivated. The team that needed them most may not be the one they choose."
  - id: second-role
    label: "Ask your manager for a second role so both teams get one"
    outcomes:
      - id: granted
        when: { value: player.reputation, atLeast: 60 }
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: team, field: stress, amount: -2 }
          - { type: value, target: otherTeam, field: stress, amount: -2 }
        aftermath: "Your manager agrees, and reminds you the budget is not elastic. Both teams get someone by next quarter."
        debrief: "Asking for more spends standing you have. It works when the need is real and the ask is rare."
      - id: refused
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: other, field: motivation, amount: -2 }
        aftermath: "Your manager says no, and asks why you couldn't decide. The candidate goes to {team} in the end, a week later."
        debrief: "Asking upward to avoid a choice, without the standing to win it, costs standing and the choice still comes back."
---

{manager} and {other} both interviewed the same strong candidate, and both want them for their own team. There's one role.
