---
id: senior-upward-feedback
title: You hover
levels: [senior-manager]
priority: normal
cooldownWeeks: 156
waitDebrief: "Feedback a manager gave you that you never answered tells them not to give it again."
roles:
  - name: manager
    kind: person
    # Only from a manager the player watches, and once: hearing it again, or while leaving them alone, reads as the game forgetting.
    # Under coaching, only from one who wants autonomy: coaching serves a manager who wants growth, so they don't call it hovering.
    where:
      all:
        - { value: manager.role, is: manager }
        - any:
            - { value: manager.oversight, is: close }
            - all:
                - { value: manager.oversight, is: coaching }
                - { value: manager.want, is: autonomy }
        - { history: manager, situation: senior-upward-feedback, is: 0 }
choices:
  - id: thank-and-change
    label: Thank {manager}, and say what you'll do differently
    outcomes:
      - id: autonomy-heard
        when: { value: manager.want, is: autonomy }
        effects:
          - { type: value, target: manager, field: trust, amount: 7, historyNote: Gave you feedback and saw you act on it }
          - { type: value, target: manager, field: motivation, amount: 5, wantTags: { serves: [autonomy] } }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "{manager} says they didn't expect you to take it so well. The next week, you leave a decision with them that you'd have made yourself."
        debrief: Acting on feedback that you hover gives a manager who wants room the room, and the trust to say more next time.
      - id: heard
        effects:
          - { type: value, target: manager, field: trust, amount: 5, historyNote: Gave you feedback and saw you act on it }
          - { type: value, target: player, field: stress, amount: 2 }
        aftermath: "{manager} relaxes. You make a note to check in less often."
        debrief: Taking feedback well is a small cost to your pride and a large gain in what you'll hear next time.
  - id: explain
    label: Explain why you check in as often as you do
    outcomes:
      - id: reasons
        when: { value: manager.skill, below: 35 }
        effects:
          - { type: value, target: manager, field: trust, amount: -1, historyNote: Gave you feedback and heard why you stay close }
          - { type: value, target: manager, field: skill, amount: 2 }
        aftermath: "{manager} hears that you're worried about their team, and why. It stings, and it's fair."
        debrief: With a manager still learning, explaining why you stay close can be the more useful answer, if it's true.
      - id: defensive
        effects:
          - { type: value, target: manager, field: trust, amount: -4, historyNote: Gave you feedback and got an explanation back }
        aftermath: "{manager} nods and says they understand. They don't bring it up again."
        debrief: Explaining yourself to a capable manager who asked for room sounds like a no.
  - id: ask-others
    label: Ask your other managers whether they see it too
    outcomes:
      - id: checked
        effects:
          - { type: value, target: manager, field: trust, amount: 2, historyNote: Gave you feedback that you took to the whole group }
          - { type: value, target: player, field: stress, amount: 4 }
          - { type: value, target: player, field: reputation, amount: 1 }
        aftermath: Two of them say yes, more politely. You start a fortnightly hour where they can say it to you directly.
        debrief: Checking feedback with the rest of the group costs time and turns one person's courage into a habit for all of them.
---

At the end of your 1:1, {manager} says, carefully, that you check in on their team so often it feels like you don't trust them to run it.
