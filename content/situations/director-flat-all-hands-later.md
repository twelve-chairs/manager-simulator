---
id: director-flat-all-hands-later
title: The next all-hands
levels: [director]
priority: normal
once: true
waitDebrief: "An all-hands nobody plans happens the way the last one did, or doesn't happen, and the organization reads either as your answer."
# A quarter or more after the last one was settled, not the quarter after.
when: { presented: director-flat-all-hands, withinWeeks: 13, is: 0 }
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
        - { history: lead, situation: director-flat-all-hands, atLeast: 1 }
choices:
  - id: rotate
    label: "Give the floor to a different group each time"
    outcomes:
      - id: rotation
        when: { history: lead, situation: director-flat-all-hands, choice: groups-show, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: motivation, amount: 3, wantTags: { serves: [recognition] }, historyNote: Helped set up a rotation of groups at the all-hands }
          - { type: value, target: lead, field: stress, amount: -2 }
          - { type: value, target: player, field: reputation, amount: 2 }
        aftermath: "After {lead}'s demo, two other groups asked for a turn. A rotation means nobody has to spend two evenings getting everyone ready."
        debrief: "A format that worked once becomes a habit when others ask for it; a rotation spreads the work and the credit."
      - id: late-start
        when: { history: lead, situation: director-flat-all-hands, choice: keep, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: motivation, amount: 3, historyNote: Got a turn at the all-hands at last }
          - { type: value, target: lead, field: stress, amount: 3 }
        aftermath: "{lead}'s group goes first. Half the organization has stopped turning up, and it takes two more before they come back."
        debrief: "Changing the format after keeping it costs the audience you lost in between."
      - id: restart
        effects:
          - { type: value, target: lead, field: motivation, amount: 2, historyNote: Helped restart the all-hands }
          - { type: value, target: lead, field: stress, amount: 3 }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "Restarting a meeting you cancelled takes an announcement, and an answer to the rumour about why it stopped."
        debrief: "Bringing something back is harder than keeping it; the gap it left has been filled with stories."
  - id: questions
    label: "Make it questions only: no slides, you answer whatever comes"
    outcomes:
      - id: after-rumour
        when: { history: lead, situation: director-flat-all-hands, choice: cancel, atLeast: 1 }
        effects:
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: player, field: reputation, amount: 3 }
          - { type: value, target: lead, field: trust, amount: 3, historyNote: Watched you answer the rumour in the open }
        aftermath: "The first question is about the rumour that filled the gap. You answer it straight, and the room relaxes."
        debrief: "Questions in the open are the fastest way to end a rumour, and the most tiring hour of your quarter."
      - id: open-floor
        effects:
          - { type: value, target: player, field: stress, amount: 3 }
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: lead, field: motivation, amount: -1, historyNote: Sat in an all-hands of questions }
        aftermath: "The questions are good, and every one is for you. The groups watch."
        debrief: "An all-hands of questions puts you at the centre of it; the groups still don't see each other."
  - id: as-is
    label: "Leave it as it is now"
    outcomes:
      - id: stays-good
        when: { history: lead, situation: director-flat-all-hands, choice: groups-show, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: stress, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: -1, historyNote: Kept carrying the all-hands demos }
        aftermath: "The all-hands keeps its demos, and {lead} keeps getting every group ready, every time."
        debrief: "A good format left alone falls on whoever made it work the first time."
      - id: stays-flat
        when: { history: lead, situation: director-flat-all-hands, choice: keep, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: motivation, amount: -3, historyNote: Sat through another all-hands of slides }
          - { type: value, target: player, field: reputation, amount: -1 }
        aftermath: "Forty minutes of slides again. Fewer cameras come on than last time."
        debrief: "A meeting the organization has tuned out keeps teaching it to tune out."
      - id: stays-gone
        effects:
          - { type: value, target: lead, field: motivation, amount: -2, historyNote: Heard the all-hands is not coming back }
          - { type: value, target: player, field: reputation, amount: -2 }
        aftermath: "There is still no all-hands. The organization's news now travels by rumour, and arrives late."
        debrief: "Leaving the one shared meeting cancelled leaves rumour to do its job, quarter after quarter."
---

It's time to plan the next all-hands. {lead} asks how you want it run, after the last one.
