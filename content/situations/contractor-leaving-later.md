---
id: contractor-leaving-later
title: The contractor's code
levels: [line-manager]
priority: normal
once: true
# Two months or more after the handover, so what it left behind has had time to matter.
when:
  all:
    - { presented: contractor-leaving, atLeast: 1 }
    - { presented: contractor-leaving, withinWeeks: 8, is: 0 }
waitDebrief: "Code nobody on the team understands doesn't fix itself. It waits for the next change to break it again."
roles:
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: player.team } }
        - { value: project.status, is: active }
  # The engineer who paired with the contractor, when someone did; otherwise anyone on the team.
  - name: engineer
    kind: person
    where:
      all:
        - { value: engineer.team, is: { value: player.team } }
        - { value: engineer.stress, below: 70 }
        - any:
            - { history: engineer, situation: contractor-leaving, atLeast: 1 }
            - { presented: contractor-leaving, choice: pair, is: 0 }
choices:
  - id: fix
    label: "Let {engineer} fix it"
    outcomes:
      - id: knew-it
        when: { presented: contractor-leaving, choice: pair, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 4, wantTags: { serves: [growth, autonomy] }, historyNote: Fixed the contractor's code on their own }
          - { type: value, target: project, field: techDebt, amount: -3 }
        aftermath: "{engineer} has it fixed before lunch, and knows which other corner to check while they're in there."
        debrief: "The week of pairing paid for itself here: the knowledge was in the team on the day it was needed."
      - id: from-the-notes
        when: { presented: contractor-leaving, choice: write-it-down, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: stress, amount: 8, historyNote: Fought the contractor's code with only their notes }
          - { type: value, target: project, field: progress, amount: -3 }
        aftermath: "The forty pages don't mention this part. {engineer} spends two days reading code nobody on the team wrote."
        debrief: "Documents capture what someone thought to write down. What breaks is usually what they didn't."
      - id: cold
        effects:
          - { type: value, target: engineer, field: stress, amount: 6, historyNote: Untangled the contractor's code alone }
          - { type: value, target: project, field: progress, amount: -2 }
        aftermath: "{engineer} untangles it in two days. The contractor would have needed ten minutes."
        debrief: "An extra month put the handover off; it didn't do it. The knowledge left when the contract did."
  - id: call
    label: "Pay the contractor for a day to fix it"
    outcomes:
      - id: called-back
        effects:
          - { type: value, target: player, field: reputation, amount: -2 }
          - { type: value, target: project, field: risk, amount: -3 }
        aftermath: "The contractor fixes it in an hour and bills a day. Finance asks why the handover didn't cover it."
        debrief: "Calling the expert back fixes today's problem quickly, and leaves the next one theirs too."
  - id: rewrite
    label: "Take a week off {project} to rewrite the brittle part properly"
    outcomes:
      - id: rewritten
        effects:
          - { type: value, target: project, field: progress, amount: -4 }
          - { type: value, target: project, field: techDebt, amount: -8 }
          - { type: value, target: engineer, field: stress, amount: 3 }
          - { type: value, target: engineer, field: skill, amount: 2, historyNote: Rewrote the contractor's code }
        aftermath: "A week later the integration is code the team wrote, and {engineer} can explain every line of it."
        debrief: "Rewriting what nobody understands costs a week now and stops the same alert coming back."
---

A change to {project} has broken the integration the contractor wrote before they left. The alert is on {engineer}'s screen, and nobody on the team has touched that code since.
