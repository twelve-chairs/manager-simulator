---
id: calm-tool-later
title: Someone else wants the tool
levels: [line-manager]
priority: normal
once: true
quietWeek: true
waitDebrief: "A team that asks for a tool and hears nothing builds its own, and the engineer who built the first one hears about it second-hand."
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
        - { history: engineer, situation: calm-tool, atLeast: 1 }
        - { history: engineer, situation: calm-tool, withinWeeks: 13, is: 0 }
  - name: project
    kind: project
    where:
      all:
        - { value: project.team, is: { value: player.team } }
        - { value: project.status, is: active }
choices:
  - id: set-up
    label: "Let {engineer} set it up for them, on {project}'s time"
    outcomes:
      - id: ready
        when: { history: engineer, situation: calm-tool, choice: polish, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 4, wantTags: { serves: [recognition, growth] }, historyNote: Set up their tool for another team }
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: project, field: progress, amount: -1 }
        aftermath: "It takes {engineer} an hour: the README you gave them time to write does the rest. The other team's lead thanks you both by name."
        debrief: "Time spent polishing something pays out when someone else needs it. A tool with a README travels."
      - id: features
        when: { history: engineer, situation: calm-tool, choice: share, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 2, wantTags: { serves: [recognition] }, historyNote: Set up their tool for another team }
          - { type: value, target: engineer, field: stress, amount: 4 }
          - { type: value, target: project, field: progress, amount: -2 }
        aftermath: "They already have it, since you shared it. What they want is three new features, and {engineer} is now the person every team asks."
        debrief: "Sharing something widely makes its builder its support desk. The credit was real; so is the queue."
      - id: dusted-off
        when: { history: engineer, situation: calm-tool, choice: roadmap, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: 6, wantTags: { serves: [autonomy, recognition] }, historyNote: Got to dust off the tool they were asked to shelve }
          - { type: value, target: engineer, field: trust, amount: 3 }
          - { type: value, target: project, field: progress, amount: -3 }
        aftermath: "{engineer} has to dust it off: nobody touched it after you asked them to keep to the roadmap. They do it in two days, and mention the next idea they had."
        debrief: "Coming back to someone's initiative after shelving it tells them it was worth something after all, and costs more than backing it the first time."
      - id: set-up-default
        effects:
          - { type: value, target: engineer, field: motivation, amount: 3, historyNote: Set up their tool for another team }
          - { type: value, target: project, field: progress, amount: -2 }
        aftermath: "{engineer} spends a couple of days on it, and the other team uses it."
        debrief: "Helping another team with something your own built is cheap goodwill."
  - id: self-serve
    label: "Point them at it and let them run it themselves"
    outcomes:
      - id: travels
        when:
          any:
            - { history: engineer, situation: calm-tool, choice: polish, atLeast: 1 }
            - { history: engineer, situation: calm-tool, choice: share, atLeast: 1 }
        effects:
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: engineer, field: motivation, amount: 1, historyNote: Saw another team pick up their tool }
        aftermath: "They have it running by the afternoon. It has a README now, and that is enough."
        debrief: "Something finished properly can be handed over with a link."
      - id: stuck
        effects:
          - { type: value, target: player, field: reputation, amount: -1 }
          - { type: value, target: engineer, field: motivation, amount: -2, historyNote: Watched another team struggle with their tool }
        aftermath: "The other team gives up after a morning: it was never meant to run anywhere but {engineer}'s laptop."
        debrief: "Pointing people at something unfinished spends the builder's name on it without their say."
  - id: unsupported
    label: "Tell them it isn't something the team supports"
    outcomes:
      - id: twice-no
        when: { history: engineer, situation: calm-tool, choice: roadmap, atLeast: 1 }
        effects:
          - { type: value, target: engineer, field: motivation, amount: -5, wantTags: { against: [autonomy, recognition] } }
          - { type: value, target: engineer, field: trust, amount: -3, historyNote: Saw their tool turned down a second time }
        aftermath: "{engineer} hears it was asked for, and turned down again. They delete the repository."
        debrief: "Saying no to someone's initiative twice is how a team learns to stop having ideas."
      - id: kept-close
        effects:
          - { type: value, target: engineer, field: motivation, amount: -2, historyNote: Heard their tool was kept to the team }
        aftermath: "The other team builds a worse version of their own. {engineer} notices."
        debrief: "Keeping a good tool in one team protects its time, and wastes everyone else's."
---

Another team has heard about the test tool {engineer} built and asks whether they can use it too.
