---
id: senior-never-on-leave
title: Never on leave
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A manager who never takes leave is usually the only thing holding their team together, and that's a risk to the team as much as to them."
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { value: manager.stress, atLeast: 40 }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
choices:
  - id: cover
    label: "Insist {manager} takes two weeks, and cover {team} yourself"
    outcomes:
      - id: covered
        effects:
          - { type: value, target: manager, field: stress, amount: -10, historyNote: Was sent on leave while you covered }
          - { type: value, target: manager, field: trust, amount: 3 }
          - { type: value, target: player, field: stress, amount: 6 }
        aftermath: "{manager} goes, reluctantly. You spend two weeks in {team}'s standups and learn more than you expected."
        debrief: "Covering a team yourself makes the leave real and shows you the team up close, and it costs you two weeks of your own."
  - id: acting
    label: "Insist {manager} takes two weeks, with someone from {team} acting as manager"
    outcomes:
      - id: acting-holds
        when: { value: manager.skill, atLeast: 45 }
        effects:
          - { type: value, target: manager, field: stress, amount: -8, historyNote: Took leave while someone in their team stood in }
          - { type: value, target: team, field: motivation, amount: 3 }
          - { type: value, target: team, field: stress, amount: 2 }
        aftermath: "{manager} had been quietly growing a deputy. The two weeks go fine, and the deputy wants more of it."
        debrief: "A team that can run for two weeks without its manager is one its manager has been building; the leave shows it."
      - id: acting-wobbles
        effects:
          - { type: value, target: manager, field: stress, amount: -5, historyNote: Took leave while someone in their team stood in }
          - { type: value, target: team, field: stress, amount: 5 }
        aftermath: "The stand-in does their best, and calls {manager} twice. Some decisions wait for them to come back."
        debrief: "With no one ready to stand in, leave becomes two weeks of holding on. It still does the manager some good."
  - id: their-call
    label: "Leave it to {manager}: they know their own limits"
    outcomes:
      - id: kept-going
        effects:
          - { type: value, target: manager, field: stress, amount: 4 }
          - { type: value, target: manager, field: motivation, amount: 1, wantTags: { serves: [autonomy] } }
        aftermath: "{manager} thanks you for trusting them, and books the leave for \"after the next release\"."
        debrief: "Trusting a manager's judgement about their own limits is respect, and someone running on empty is often the last to see it."
---

{manager} hasn't taken a day of leave in over a year. {team} jokes that the pager is surgically attached.
