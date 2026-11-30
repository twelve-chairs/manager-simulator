---
id: senior-ready-to-step-up
title: Ready to step up?
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A manager who asks what it takes to grow and hears nothing assumes the answer is no."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.want, is: growth }
choices:
  - id: whats-missing
    label: Tell {manager} what's missing, with examples
    outcomes:
      - id: plan
        when: { value: manager.trust, atLeast: 45 }
        effects:
          - { type: value, target: manager, field: skill, amount: 3, historyNote: Was told what it would take to step up }
          - { type: value, target: manager, field: motivation, amount: 4, wantTags: { serves: [growth] } }
        aftermath: "{manager} writes down the two things you named and asks to check in on them each month."
        debrief: Telling someone exactly what's missing, to someone who trusts you, is the fastest way they get there.
      - id: hears-no
        effects:
          - { type: value, target: manager, field: motivation, amount: -3 }
          - { type: value, target: manager, field: trust, amount: -2 }
        aftermath: '"So, not this year," says {manager}, and the conversation is over.'
        debrief: The same honest gaps, from someone they don't trust yet, sound like a verdict rather than a plan.
  - id: put-forward
    label: Put {manager} forward for the next promotion round
    outcomes:
      - id: ready
        when: { value: manager.skill, atLeast: 60 }
        effects:
          - { type: value, target: manager, field: motivation, amount: 10, wantTags: { serves: [growth] }, historyNote: Was put forward for promotion by you }
          - { type: value, target: player, field: reputation, amount: 2 }
        aftermath: The committee agrees. {manager} finds out from you first.
        debrief: Putting forward someone who is ready is one of the best things a manager of managers gets to do.
      - id: not-ready
        effects:
          - { type: value, target: manager, field: motivation, amount: -4, historyNote: Was put forward for promotion and turned down }
          - { type: value, target: player, field: reputation, amount: -3 }
        aftermath: The committee says not yet, and asks you, gently, what you saw that they didn't.
        debrief: Putting someone forward before they are ready spends your standing and hands them a rejection.
  - id: not-yet
    label: Say it's not the time, and leave it there
    outcomes:
      - id: parked
        effects:
          - { type: value, target: manager, field: motivation, amount: -5 }
        aftermath: "{manager} says they understand. They start taking calls from recruiters."
        debrief: '"Not yet" with nothing after it is heard as "never" by someone who wants to grow.'
---

{manager} asks you directly what it would take to be promoted to senior manager, and whether you think they're close.
