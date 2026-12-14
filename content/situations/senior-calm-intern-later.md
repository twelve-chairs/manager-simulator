---
id: senior-calm-intern-later
title: Next summer's interns
levels: [senior-manager]
priority: normal
once: true
waitDebrief: "Recruiting fills next summer's places with whoever answered, and the team hears about it in the autumn."
# A quarter or more after the first place was settled, not the month after.
when: { presented: senior-calm-intern, withinWeeks: 13, is: 0 }
roles:
  - name: manager
    kind: person
    where:
      all:
        - { value: manager.role, is: manager }
        - { history: manager, situation: senior-calm-intern, atLeast: 1 }
  - name: team
    kind: team
    form: aggregate
    where: { value: team.leader, is: { value: manager.id } }
choices:
  - id: engineer-mentors
    label: "Take an intern on {team} again, mentored by one of its engineers"
    outcomes:
      - id: comes-back
        when: { history: manager, situation: senior-calm-intern, choice: engineer-mentors, atLeast: 1 }
        effects:
          - { type: value, target: team, field: motivation, amount: 3 }
          - { type: value, target: team, field: stress, amount: 2 }
          - { type: value, target: manager, field: skill, amount: 1, historyNote: Saw last summer's intern come back }
        aftermath: "Last summer's intern accepts a full-time offer and asks to join {team}. The engineer who mentored them takes on this year's, and needs half the help."
        debrief: "An intern who comes back is a hire you didn't have to find, and a mentor who has done it once does it cheaper."
      - id: engineer-learns
        when: { history: manager, situation: senior-calm-intern, choice: manager-mentors, atLeast: 1 }
        effects:
          - { type: value, target: team, field: motivation, amount: 3 }
          - { type: value, target: team, field: stress, amount: 3 }
          - { type: value, target: manager, field: stress, amount: -2, historyNote: Handed intern mentoring to an engineer }
        aftermath: "{manager} hands the mentoring to an engineer this time, with last summer's notes. They are glad of the summer back."
        debrief: "A manager who did it once can teach an engineer to do it, which is how the team learns to grow its own."
      - id: first-time
        effects:
          - { type: value, target: team, field: motivation, amount: 2 }
          - { type: value, target: team, field: stress, amount: 4 }
          - { type: value, target: manager, field: motivation, amount: 1, historyNote: Took an intern after turning one down }
        aftermath: "{team} takes its first intern. Nobody has mentored one before, and it shows in the first month."
        debrief: "A team that has never hosted anyone starts from scratch; the place turned down last year would have taught it."
  - id: manager-mentors
    label: "Take an intern, with {manager} mentoring them directly"
    outcomes:
      - id: again-yourself
        when: { history: manager, situation: senior-calm-intern, choice: manager-mentors, atLeast: 1 }
        effects:
          - { type: value, target: manager, field: stress, amount: 6, historyNote: Mentored an intern themselves again }
          - { type: value, target: manager, field: motivation, amount: -2 }
        aftermath: "{manager} mentors another intern. By July they are answering intern questions at ten at night."
        debrief: "Doing it yourself twice keeps the team from ever learning to do it."
      - id: manager-mentors-now
        effects:
          - { type: value, target: manager, field: stress, amount: 4, historyNote: Mentored an intern themselves }
          - { type: value, target: team, field: motivation, amount: 1 }
        aftermath: "{manager} mentors the intern, and spends the summer a little more stretched than usual."
        debrief: "A manager who mentors an intern themselves does it well, and spends time the team could have used to grow one of its own."
  - id: decline
    label: "Decline: the team should stay focused on delivery"
    outcomes:
      - id: lost-hire
        when: { history: manager, situation: senior-calm-intern, choice: engineer-mentors, atLeast: 1 }
        effects:
          - { type: value, target: team, field: motivation, amount: -3 }
          - { type: value, target: manager, field: trust, amount: -2, historyNote: Lost the intern place their team had made work }
        aftermath: "Last summer's intern joins another group. The engineer who mentored them asks {manager} why."
        debrief: "Turning down what worked last year tells the team it was a favour, not something it earned."
      - id: declined-again
        effects:
          - { type: value, target: team, field: motivation, amount: -1 }
          - { type: value, target: manager, field: motivation, amount: 0, historyNote: Had an intern place turned down again }
        aftermath: "Another group takes the place. {team} ships on schedule."
        debrief: "Turning down a growth chance a calm team could afford keeps it focused and keeps its engineers from learning to teach."
---

Recruiting is planning next summer's interns and asks whether {team}, led by {manager}, wants a place again.
