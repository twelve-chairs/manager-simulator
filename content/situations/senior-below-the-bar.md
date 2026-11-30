---
id: senior-below-the-bar
title: Below the bar
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "A hiring decision left with a stretched manager gets made by how tired they are, not by the bar."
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
        - { value: team.stress, atLeast: 45 }
choices:
  - id: hold-bar
    label: Hold the bar and keep looking
    outcomes:
      - id: held
        effects:
          - { type: value, target: team, field: stress, amount: 5 }
          - { type: value, target: manager, field: trust, amount: -3, historyNote: Was told to keep looking for a hire their team needed now }
        aftermath: "{manager} reopens the search. {team} carries the gap a few weeks longer."
        debrief: Holding the hiring bar protects the team you will have in a year, at the cost of the one you have this month.
  - id: hire-anyway
    label: Let them make the offer
    outcomes:
      - id: strong-team-absorbs
        when: { value: team.skill, atLeast: 55 }
        effects:
          - { type: value, target: team, field: headcount, amount: 1 }
          - { type: value, target: team, field: stress, amount: -6 }
          - { type: value, target: manager, field: trust, amount: 3 }
        aftermath: "The new hire starts on Monday. {team} is strong enough to bring them up to speed."
        debrief: A strong team can absorb a hire below its bar and raise them; a weak one can't.
      - id: weak-team-sinks
        effects:
          - { type: value, target: team, field: headcount, amount: 1 }
          - { type: value, target: team, field: skill, amount: -4 }
          - { type: value, target: team, field: stress, amount: -2 }
          - { type: value, target: manager, field: trust, amount: 3 }
        aftermath: "The new hire starts on Monday, and spends most of the first month asking the people who were already stretched."
        debrief: Hiring below the bar into a team that is already struggling adds a person and takes away time.
  - id: second-look
    label: Meet the candidate yourself before deciding
    outcomes:
      - id: good-read
        when: { value: manager.skill, atLeast: 40 }
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: team, field: headcount, amount: 1 }
          - { type: value, target: team, field: stress, amount: -4 }
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Talked a borderline hire through with you }
        aftermath: "You and {manager} agree the gaps are teachable. The offer goes out with a plan for the first three months."
        debrief: A second look from you, with a manager who can judge people, turns a borderline hire into a deliberate one.
      - id: overruled
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: manager, field: trust, amount: -4, historyNote: Had a hiring call taken out of their hands }
        aftermath: "You see what {manager} missed, and say no. {manager} hears that you don't trust their judgement yet."
        debrief: With a manager still learning to read candidates, a second look ends in your call, not theirs.
---

{manager} wants to make an offer to a candidate who fell short of the bar in two interviews. {team} is stretched, and it has been three months since the role opened.
