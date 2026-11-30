---
id: senior-credit-for-launch
title: Credit at the all-hands
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "Saying nothing when you're thanked for someone else's work is the same as accepting it."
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
  # The project itself, named: "launch" is also a kind of new work, and a player who gave one elsewhere would read it as that.
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: team.id } }
        - { value: project.status, is: active }
        - { value: project.progressShare, atLeast: 80 }
        # "going well": not behind or overdue, or the thanks would be for work in trouble
        - { value: project.behind, is: false }
        - { value: project.overdue, is: false }
choices:
  - id: name-team
    label: Name {manager} and {team}
    outcomes:
      - id: named
        effects:
          - { type: value, target: manager, field: motivation, amount: 6, wantTags: { serves: [recognition] }, historyNote: Was named for the launch at the all-hands }
          - { type: value, target: manager, field: trust, amount: 3 }
          - { type: value, target: team, field: motivation, amount: 4 }
          - { type: value, target: player, field: reputation, amount: -2 }
        aftermath: "Heads turn towards {team}. {manager} goes a little red. Afterwards your own manager asks, half joking, what you did on it."
        debrief: Passing credit down gives away a moment of your own visibility, at a level where visibility is part of the job. It's remembered by the people who did the work.
  - id: accept-thanks
    label: Accept the thanks
    outcomes:
      - id: kept-it
        when: { value: manager.want, is: recognition }
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: manager, field: motivation, amount: -8 }
          - { type: value, target: manager, field: trust, amount: -6, historyNote: Watched you take the thanks for their team's project }
        aftermath: "{manager} claps along, and doesn't look at you for the rest of the meeting."
        debrief: Taking credit from a manager who wants recognition takes the one thing they were working for.
      - id: accepted
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: manager, field: motivation, amount: -4 }
          - { type: value, target: manager, field: trust, amount: -3, historyNote: Watched you take the thanks for their team's project }
        aftermath: You say thank you. {team} watches the stream in silence.
        debrief: Credit you keep for a team's work is a small gain for you and a real loss to them.
---

At the all-hands, your own manager thanks you by name for {project}, {team}'s project, which is nearly done and going well. It's the kind of moment your own manager remembers at review time.
