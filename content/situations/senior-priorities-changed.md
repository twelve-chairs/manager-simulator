---
id: senior-priorities-changed
title: Priorities changed
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A change of plan that reaches a team through rumour arrives with the worst explanation attached."
roles:
  - name: manager
    kind: person
    where: { value: manager.role, is: manager }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: team.id } }
        - { value: project.status, is: active }
        - { value: project.progressShare, atLeast: 30 }
choices:
  - id: push-back
    label: Push back on your own manager to keep {project}
    outcomes:
      - id: kept
        when: { value: player.reputation, atLeast: 65 }
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: team, field: motivation, amount: 5 }
          - { type: value, target: manager, field: trust, amount: 4, historyNote: Saw you fight to keep their team's project }
        aftermath: Your manager gives {project} until the end of the quarter. {team} hears that you went to bat for it.
        debrief: Pushing back up keeps a team's work when you have the standing to carry it, and costs some of it.
      - id: overruled
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
          - { type: value, target: project, field: risk, amount: 8 }
          - { type: value, target: team, field: motivation, amount: -2 }
        aftermath: Your manager holds the line. {project} is paused anyway, a week later than it would have been.
        debrief: Without the standing to win, pushing back delays the change and costs you for it.
  - id: tell-straight
    label: Tell {manager} why, so they can tell {team} the same
    outcomes:
      - id: explained
        effects:
          - { type: value, target: team, field: motivation, amount: -3 }
          - { type: value, target: manager, field: trust, amount: 3 }
          - { type: value, target: project, field: risk, amount: 4 }
        aftermath: "{manager} walks {team} through the reason. People are disappointed, and they understand it."
        debrief: A change explained with its reason costs a team its project, not its trust in why.
  - id: soften
    label: Tell {manager} it's only a pause
    outcomes:
      - id: found-out
        effects:
          - { type: value, target: team, field: motivation, amount: -6 }
          - { type: value, target: manager, field: trust, amount: -5, historyNote: Learned the "pause" you described was a cancellation }
        aftermath: Two months later, {project}'s budget is gone for good. {manager} has to tell {team} the second half of the story.
        debrief: Softening a cancellation into a pause saves one hard conversation and costs a harder one later.
---

Your own manager tells you the company is moving its focus, and {team} should stop {project}, which is part way done.
