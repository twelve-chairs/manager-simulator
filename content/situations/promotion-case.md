---
id: promotion-case
title: A promotion case
levels: [line-manager]
priority: normal
cooldownWeeks: 26
waitDebrief: "Someone who asks about promotion and hears nothing draws their own conclusion. Even \"not yet, and here's what it takes\" beats silence."
roles:
  - name: engineer
    kind: person
    where:
      all:
        - value: engineer.performance
          atLeast: exceeds
        - value: engineer.tenureWeeks
          atLeast: 26
choices:
  - id: write-it
    label: "Write a detailed promotion case for {engineer}"
    outcomes:
      - id: strong-case
        when:
          value: engineer.performance
          is: outstanding
        effects:
          - type: value
            target: engineer
            field: motivation
            amount: 8
            wantTags:
              serves: [growth, recognition]
            historyNote: You wrote their promotion case
          - type: value
            target: engineer
            field: trust
            amount: 5
          - { type: value, target: player, field: stress, amount: 4 }
        aftermath: "The case is strong, and two evenings went into it. {engineer} hears you went to bat for them."
        debrief: "A case built on evidence is how a manager turns strong work into a career step."
      - id: not-yet
        effects:
          - type: value
            target: engineer
            field: motivation
            amount: -4
            historyNote: You wrote their promotion case
          - { type: value, target: engineer, field: trust, amount: 1 }
          - { type: value, target: player, field: stress, amount: 4 }
        aftermath: "Two evenings on the case, and the committee says not yet. {engineer} had let themselves hope."
        debrief: "A case written before the evidence is there raises hopes the committee then lowers. For someone exceeding but not yet outstanding, saying what's missing is often kinder than a case that fails."
  - id: hold-off
    label: "Tell them it isn't this round, and what the next level needs"
    outcomes:
      - id: told-what-it-takes
        when:
          value: engineer.performance
          isNot: outstanding
        effects:
          - { type: value, target: player, field: stress, amount: -2 }
          - { type: value, target: engineer, field: motivation, amount: -1 }
          - type: value
            target: engineer
            field: trust
            amount: 3
            wantTags:
              serves: [growth]
            historyNote: Was told what their promotion needs
        aftermath: "{engineer} is disappointed, then writes down the two things you named. No case this round."
        debrief: "Not yet, with what it takes, keeps the person growing toward a case that will pass. It only works when the gap is real."
      - id: deferred
        effects:
          - { type: value, target: player, field: stress, amount: -2 }
          - type: value
            target: engineer
            field: motivation
            amount: -6
            wantTags:
              against: [growth]
            historyNote: Their promotion case was put off
        aftermath: "{engineer} nods. They don't bring it up again. No case to write this round."
        debrief: "Putting off someone already outstanding tells them their growth isn't a priority. They notice, and some leave."
---

{engineer} asks, carefully, whether you think they're ready for the next level. A case takes evenings to write, and the promotion committee passes only engineers already rated outstanding.
