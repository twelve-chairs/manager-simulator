---
id: vp-keynote-later
title: The conference asks again
levels: [vp]
priority: normal
once: true
waitDebrief: "An invitation left unanswered a second time goes to someone else's function, and stops coming."
# A quarter or more after the first invitation was settled, not the quarter after.
when:
  all:
    - any:
        - { presented: vp-keynote, choice: send-lead, atLeast: 1 }
        - { presented: vp-keynote, choice: give-it, atLeast: 1 }
        - { presented: vp-keynote, choice: decline, atLeast: 1 }
    - { presented: vp-keynote, withinWeeks: 13, is: 0 }
roles:
  - name: lead
    kind: person
    where: { value: lead.role, is: manager }
choices:
  - id: give-it
    label: Give it yourself
    outcomes:
      - id: your-stage
        when: { presented: vp-keynote, choice: give-it, atLeast: 1 }
        effects:
          - { type: value, target: player, field: reputation, amount: 2 }
          - { type: value, target: player, field: stress, amount: 5 }
          - { type: value, target: lead, field: motivation, amount: -2, historyNote: Watched you give the keynote a second time }
        aftermath: "Your second keynote. Candidates ask to work for you, not for the function."
        debrief: A stage that is always yours teaches the function it isn't theirs.
      - id: gave-this-time
        effects:
          - { type: value, target: player, field: reputation, amount: 3 }
          - { type: value, target: player, field: stress, amount: 5 }
        aftermath: "The talk goes well. It took three evenings you didn't have."
        debrief: Giving the keynote yourself raises your profile; the people who built the work stay off the stage.
  - id: send-lead
    label: Send {lead} this time, with your help on the talk
    outcomes:
      - id: a-habit
        when: { presented: vp-keynote, choice: send-lead, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: motivation, amount: 5, wantTags: { serves: [recognition, growth] }, historyNote: Gave the function's second keynote }
          - { type: value, target: player, field: reputation, amount: 2 }
        aftermath: "A second director on the stage. Recruiters say candidates now name the function's talks, not one person's."
        debrief: Sharing the stage twice makes it the function's habit, and candidates notice.
      - id: handed-over
        when: { presented: vp-keynote, choice: give-it, atLeast: 1 }
        effects:
          - { type: value, target: lead, field: motivation, amount: 6, wantTags: { serves: [recognition, growth] }, historyNote: Gave a keynote after you had given the last }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "{lead} gives the talk. Recruiters mention that until now candidates had only heard of you."
        debrief: Handing over the stage after taking it yourself is late, not wrong.
      - id: second-chance
        effects:
          - { type: value, target: lead, field: motivation, amount: 5, wantTags: { serves: [recognition, growth] }, historyNote: Gave a keynote the function had turned down once }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: "The organizers are glad to have the function this time. Recruiters say last year's applicants went to the company that took your slot."
        debrief: A second invitation is a second chance; the first one's candidates went elsewhere.
  - id: decline
    label: Decline; there's too much on
    outcomes:
      - id: stopped-asking
        when: { presented: vp-keynote, choice: decline, atLeast: 1 }
        effects:
          - { type: value, target: player, field: reputation, amount: -3 }
        aftermath: "The organizers thank you, and say they won't ask again for a while."
        debrief: Declining twice tells a conference, and the candidates in its audience, that the function has nothing to say.
      - id: declined-now
        effects:
          - { type: value, target: player, field: reputation, amount: -1 }
          - { type: value, target: lead, field: motivation, amount: -1 }
        aftermath: "The organizers ask a peer company instead. {lead} saw the invitation and hoped."
        debrief: Declining saves the time and gives up the chance the last keynote opened.
---

The conference that invited your function last year asks it back for another keynote, and the recruiters bring numbers.
