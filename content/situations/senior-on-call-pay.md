---
id: senior-on-call-pay
title: Paid for the pager
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A question about pay that nobody answers gets answered by the engineers themselves, usually by leaving."
roles:
  - name: manager
    kind: person
    where: { value: manager.role, is: manager }
  - name: team
    kind: team
    form: aggregate
    where:
      all:
        - { value: team.leader, is: { value: manager.id } }
        - { value: team.stress, atLeast: 35 }
choices:
  - id: take-it-up
    label: Take it to your own manager and argue for an allowance
    outcomes:
      - id: won
        when: { value: player.reputation, atLeast: 60 }
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: team, field: motivation, amount: 8 }
          - { type: value, target: manager, field: trust, amount: 4, historyNote: Saw you win an on-call allowance for their team }
        aftermath: Your manager agrees to a pilot. {team} hears about it before you've finished telling {manager}.
        debrief: Arguing upward for your people's pay spends standing, and lands when you have it to spend.
      - id: lost
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
          - { type: value, target: manager, field: trust, amount: 2 }
        aftermath: Your manager says not this year. {manager} thanks you for trying.
        debrief: Without the standing to carry it, an argument for pay costs you and changes little but how your people see you.
  - id: fix-the-rota
    label: Help {manager} spread the rota more fairly
    outcomes:
      - id: spread
        effects:
          - { type: value, target: team, field: stress, amount: -5 }
          - { type: value, target: team, field: motivation, amount: 2 }
          - { type: value, target: manager, field: stress, amount: 3 }
        aftermath: The pager stops landing on the same three people. The question about pay doesn't go away.
        debrief: A fairer rota eases the load without answering whether the load is paid for.
  - id: no-budget
    label: Tell {manager} there's no budget this year
    outcomes:
      - id: no
        effects:
          - { type: value, target: team, field: motivation, amount: -5 }
          - { type: value, target: manager, field: trust, amount: -2 }
        aftermath: "{manager} takes the answer back to {team}, and doesn't pretend to agree with it."
        debrief: A straight no is honest, and leaves the people carrying the pager carrying it for nothing.
---

{manager} brings you a question from {team}: other organizations pay an allowance for being on call, and theirs doesn't. Three engineers have been carrying most of the pages.
