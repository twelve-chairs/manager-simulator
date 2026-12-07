---
id: senior-transfer-request
title: A transfer request
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "An engineer who asks to move and hears nothing usually moves anyway, out of the company."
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
  - id: approve
    label: "Approve the move to {otherTeam} now"
    outcomes:
      - id: moved
        effects:
          - { type: value, target: team, field: stress, amount: 4 }
          - { type: value, target: otherTeam, field: motivation, amount: 3 }
          - { type: value, target: manager, field: trust, amount: -4, historyNote: Lost an engineer to another team without being asked }
        aftermath: "The engineer starts on {otherTeam} on Monday. {manager} hears about it from the announcement."
        debrief: "Saying yes quickly keeps the engineer. Going around their manager to do it costs you that manager's trust."
  - id: talk-first
    label: "Ask {manager} and the engineer to talk it through first, then decide with them"
    outcomes:
      - id: talked-stays
        when: { value: manager.skill, atLeast: 50 }
        effects:
          - { type: value, target: team, field: motivation, amount: 3 }
          - { type: value, target: manager, field: trust, amount: 3 }
          - { type: value, target: manager, field: skill, amount: 2, historyNote: Talked an engineer's transfer through with them }
        aftermath: "It turns out the engineer wanted different work, not a different manager. {manager} finds it for them on {team}."
        debrief: "A transfer request is often a request for something else. A manager given the chance to hear it can sometimes answer it."
      - id: talked-moves
        effects:
          - { type: value, target: team, field: stress, amount: 3 }
          - { type: value, target: otherTeam, field: motivation, amount: 3 }
          - { type: value, target: manager, field: trust, amount: 2 }
        aftermath: "The conversation is awkward and honest. The engineer moves to {otherTeam} a month later, and {manager} plans for it."
        debrief: "When the move is right, having the manager in the room turns a loss into a handover."
  - id: hold
    label: "Hold the move until {team}'s project ships"
    outcomes:
      - id: held
        effects:
          - { type: value, target: team, field: motivation, amount: -4 }
          - { type: value, target: manager, field: trust, amount: 1 }
        aftermath: "The engineer stays, and does what's asked. {team} notices they've stopped offering ideas."
        debrief: "Holding someone in place protects the project's next months and teaches the team that asking to move gets you nowhere."
---

An engineer on {team} has asked you, not {manager}, to move to {otherTeam}, led by {other}.
