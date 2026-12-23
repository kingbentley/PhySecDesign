---
tracker_id: "SCRUM-412"
type: epic
title: "Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others"
parent: "initiative-fixes"
covers: ["R2", "R4"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others

## Description

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

## Outcome

An update or a fault never leaves duplicates or silent gaps.

## Source criteria

As an administrator, I want a change made while the software updates to happen once and be reported truthfully, and background work to carry on when one job fails, so that an update or a fault never leaves duplicates or silent gaps.

Covers: NFR-2 (a save is acknowledged truthfully), NFR-8, AD-5, AD-20.

**Core behaviour**
- A change to an account, an invitation, a project or its members that was saved just before its object stopped for an update is not made a second time.
- When the server cannot tell whether such a change was saved, the person is told that it may have been, and the page shows the current state from the server. (CH-01 · reading)
- "Updating, try again shortly" is shown only when nothing was saved.
- A sign-in interrupted this way asks the person to sign in again and does not say that the email or password is wrong.
- Accepting an invitation interrupted this way says that the account may already exist and offers sign-in, and does not say that the link no longer works.
- When a background job fails, every other job due in the same object still runs at its time.
- A failed job is tried again later without anyone doing anything.
- An object that starts with jobs recorded and no alarm set sets its alarm again.

**Refusals and edge cases**
- A read interrupted by an update is repeated once, as today.
- An email message is still never sent twice, as story 1.17 requires.
- Each failure of a job is recorded in the runtime log with the kind of job and no personal data.

**Limits and values**
- A failed job is tried again after 1 minute, and the wait doubles after each failure up to 1 hour. (CH-02 · value)

**Evidence to record**
- Two releases call one installation so that an update interrupts each of these at least 20 times: creating a project, inviting a person, adding a member, changing a role, resetting a password, signing in and accepting an invitation. For each, some runs are interrupted before the change is saved and some after it is saved but before its reply. A run with no interruption does not count, and the test sends each request once and repeats nothing itself.
- Whatever the reply, every change is found made at most once, and exactly once when it was saved before the interruption.
- Every reply is one of three, and is true: success, when the change was made; "Updating, try again shortly", when it was not; or, when the server cannot tell, that it may have been saved, with the current state shown.
- For signing in and accepting an invitation, the third reply is the one given for each under Core behaviour.
- Under the self-hosted runtime, a job that always fails and a job due just after it are scheduled together, and the second runs on time.

Notes: Found by the [app review of 2026-12-23](../../../../app-review-2026-12-23/app-review-2026-12-23.md). It corrects the reasoning of decision D-11 of story 1.2, which accepted this area as safe on the ground that a stop always comes before anything is written. Saves of project items are not affected, because each carries an operation identifier (AD-5, story 2.2).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/initiative-fixes.md, section Requirements, R2, R4
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 12.1: Changes made during an update are kept once, and one failing job does not stop the others"
