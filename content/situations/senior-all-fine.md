---
id: senior-all-fine
title: All fine
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "When a manager says everything is fine three months running, the question is whether they would tell you if it weren't."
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
        - { value: team.attritionRisk, atLeast: 30 }
choices:
  - id: ask-what-worries
    label: Ask {manager} what they would worry about if they were you
    outcomes:
      - id: opens-up
        when: { value: manager.trust, atLeast: 55 }
        effects:
          - { type: value, target: manager, field: trust, amount: 3, historyNote: Told you what was really going on in their team }
          - { type: value, target: team, field: stress, amount: -5 }
        aftermath: "{manager} pauses, then tells you two of their engineers have been interviewing. You make a plan together."
        debrief: A manager who trusts you will tell you what's wrong if you ask the question that lets them.
      - id: stays-shut
        effects:
          - { type: value, target: manager, field: trust, amount: -1 }
        aftermath: '"Honestly, nothing," says {manager}. You both know that isn''t quite true.'
        debrief: The right question doesn't help with a manager who doesn't trust you yet; the trust has to come first.
  - id: ask-the-team
    label: Ask a few of {team}'s engineers yourself
    outcomes:
      - id: found-out
        effects:
          - { type: value, target: team, field: stress, amount: -4 }
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: manager, field: trust, amount: -5, historyNote: Heard you went round them to their team }
        aftermath: "The engineers tell you what {manager} didn't. {manager} hears you asked."
        debrief: Going round a manager gets you the truth this once, and teaches them to tell you even less.
  - id: take-it-at-face
    label: Take {manager} at their word
    outcomes:
      - id: trusted
        when: { value: manager.skill, atLeast: 55 }
        effects:
          - { type: value, target: manager, field: trust, amount: 2 }
        aftermath: "{manager} handles it. Next month the risk is down without you having done anything."
        debrief: With a strong manager, "it's fine" usually means they have it in hand.
      - id: missed-it
        effects:
          - { type: value, target: team, field: motivation, amount: -4 }
        aftermath: Nothing changes, and nothing is said about it again.
        debrief: With a manager still finding their feet, "it's fine" can mean they don't see it yet.
---

Every 1:1 with {manager} this quarter has ended with "all fine". {team}'s numbers say people are thinking about leaving.
