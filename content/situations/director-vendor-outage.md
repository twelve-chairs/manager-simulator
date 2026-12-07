---
id: director-vendor-outage
title: The vendor went down
levels: [director]
priority: normal
cooldownWeeks: 156
waitDebrief: "An outage nobody reviews happens again, because the thing that made it possible is still there."
roles:
  - name: lead
    kind: person
    where:
      all:
        - { value: lead.role, is: manager }
choices:
  - id: own
    label: "Own it in the incident review: we built on one vendor with no fallback"
    outcomes:
      - id: owned
        effects:
          - { type: value, target: player, field: reputation, amount: -1 }
          - { type: value, target: lead, field: trust, amount: 4, historyNote: Saw you take the outage on yourself }
          - { type: value, target: lead, field: stress, amount: -2 }
        aftermath: "The review is short and uncomfortable. {lead}'s group gets the time to build a fallback."
        debrief: "Owning the design that made an outage possible costs a little standing and buys the time to fix it."
  - id: vendor
    label: "Put it down to the vendor: their outage, their fault"
    outcomes:
      - id: blamed
        effects:
          - { type: value, target: player, field: reputation, amount: 1 }
          - { type: value, target: lead, field: stress, amount: 3 }
        aftermath: "Nobody argues. Six weeks later the vendor goes down again, and so does checkout."
        debrief: "The vendor's outage was theirs; being down with them was yours. Blaming them leaves the risk in place."
  - id: lead-review
    label: "Ask {lead} to run the review and bring you the fix"
    outcomes:
      - id: led
        when: { value: lead.skill, atLeast: 50 }
        effects:
          - { type: value, target: lead, field: skill, amount: 3 }
          - { type: value, target: lead, field: motivation, amount: 3, wantTags: { serves: [autonomy, growth] }, historyNote: Ran the review of the vendor outage }
        aftermath: "{lead}'s review names the missing fallback and the two other places with the same gap."
        debrief: "Letting a capable leader run the review grows them, and they know the system better than you do."
      - id: shallow
        effects:
          - { type: value, target: lead, field: stress, amount: 4, historyNote: Ran the review of the vendor outage }
        aftermath: "{lead}'s review lists the timeline in detail and stops short of why it could happen."
        debrief: "A review needs someone who can see past the timeline; handed to someone not yet there, it describes instead of fixing."
---

A payments vendor was down for four hours yesterday, and so was checkout in {lead}'s group. Customers noticed; so did your executive.
