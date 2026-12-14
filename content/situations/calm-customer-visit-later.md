---
id: calm-customer-visit-later
title: The customer calls back
levels: [line-manager]
priority: normal
once: true
quietWeek: true
waitDebrief: "A customer who calls and hears nothing back calls sales instead, and the story reaches the team as a complaint."
roles:
  - name: team
    kind: team
    where:
      all:
        - { value: team.id, is: { value: player.team } }
        - { value: team.stress, below: 60 }
        - { value: team.troubled, is: false }
  - name: engineer
    kind: person
    where:
      all:
        - { value: engineer.team, is: { value: player.team } }
        - { value: engineer.stress, below: 60 }
        - { history: engineer, situation: calm-customer-visit, atLeast: 1 }
        - { history: engineer, situation: calm-customer-visit, withinWeeks: 13, is: 0 }
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: player.team } }
        - { value: project.status, is: active }
choices:
  - id: engineer-call
    label: "Put {engineer} on a call with the customer"
    outcomes:
      - id: knows-them
        when: { history: engineer, situation: calm-customer-visit, choice: go, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 4, wantTags: { serves: [growth, recognition] }, historyNote: Was the customer's first call after their visit }
          - { type: value, target: engineer, field: skill, amount: 1 }
          - { type: value, target: project, field: risk, amount: -3 }
        aftermath: "The customer asks for {engineer} by name. Twenty minutes in, they have found the bug behind the sticky note from the visit."
        debrief: "An engineer who has sat with a customer can talk to them as a person. The visit is paying for itself."
      - id: cold-call
        effects:
          - { type: value, target: engineer, field: stress, amount: 3 }
          - { type: value, target: engineer, field: motivation, amount: 1, historyNote: Took a customer call cold }
          - { type: value, target: project, field: progress, amount: -1 }
        aftermath: "{engineer} spends the first half of the call learning what the customer does all day. The second half is useful."
        debrief: "A call with someone you've never met starts from nothing. The visit would have started it halfway."
  - id: ticket
    label: "Have it filed as a ticket for {project}"
    outcomes:
      - id: lost-context
        when:
          any:
            - { history: engineer, situation: calm-customer-visit, choice: recording, atLeast: 1 }
            - { history: engineer, situation: calm-customer-visit, choice: yourself, atLeast: 1 }
        effects:
          - { type: value, target: project, field: risk, amount: 2 }
          - { type: value, target: engineer, field: motivation, amount: -1, historyNote: Got a customer's problem as a ticket }
        aftermath: "The ticket says the screen is slow. Nobody on the team has seen the screen used, so nobody can say which part."
        debrief: "A ticket carries what the customer said, not what they meant. Nobody on the team was in the room to translate."
      - id: filed
        effects:
          - { type: value, target: engineer, field: motivation, amount: -2, historyNote: Saw a customer they met turned into a ticket }
        aftermath: "{engineer} recognises the problem from the visit, and adds three lines to the ticket nobody asked for."
        debrief: "Turning a customer the engineer has met back into a ticket wastes what the visit bought."
  - id: you-call
    label: "Take the call yourself"
    outcomes:
      - id: you-know-them
        when: { history: engineer, situation: calm-customer-visit, choice: yourself, atLeast: 1 }
        effects:
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: engineer, field: motivation, amount: -2, historyNote: Heard about the customer second-hand again }
        aftermath: "The customer remembers you from the visit and the call goes well. {engineer} reads your notes afterwards, again."
        debrief: "Being the one who knows the customer makes you the one they call. The team still hasn't met them."
      - id: you-catch-up
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: engineer, field: motivation, amount: -1, historyNote: Watched you take a customer call they could have taken }
        aftermath: "You take the call and spend it catching up on what {engineer} already knows."
        debrief: "Stepping in where someone on the team has the context costs your time and their chance."
---

The customer from the sales visit calls about {project}: something on the screen they use all day is slower since the last release.
