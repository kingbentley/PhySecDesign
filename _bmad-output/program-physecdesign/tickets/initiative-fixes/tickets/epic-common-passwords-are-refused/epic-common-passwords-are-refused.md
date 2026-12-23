---
tracker_id: "SCRUM-413"
type: epic
title: "Story 12.2: Common passwords are refused"
parent: "initiative-fixes"
covers: ["R1", "R3"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 12.2: Common passwords are refused

## Description

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

## Outcome

A person cannot protect an account with one of them.

## Source criteria

As an administrator, I want passwords that attackers try first to be refused, so that a person cannot protect an account with one of them.

Covers: FR-67, NFR-5 (accounts).

**Core behaviour**
- A new password found in a list of common passwords is refused at set-up, when accepting an invitation, when changing a password, when using a reset link and in administrator recovery.
- The refusal reads "This password is too easy to guess. Choose another."
- A password made of one repeated character, or of a simple run such as 123456789012, is refused in the same way.
- The comparison ignores the difference between capital and small letters.
- The check runs on the server with a list held in the build, and nothing about the password is sent to another service.

**Refusals and edge cases**
- A password already in use keeps working until it is changed.
- A refused password is not repeated in the reply and is not logged.

**Limits and values**
- The list holds at least 10,000 common passwords of 12 characters or more. (CH-03 · value)
- The shortest password allowed stays 12 characters, whether or not two-step verification is on. (CH-04 · value)

**Evidence to record**
- The source and licence of the list, and the size it adds to the server build.

Notes: Found by the [app review of 2026-12-23](../../../../app-review-2026-12-23/app-review-2026-12-23.md): the finished screens accept passwordpassword and 123456789012.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-fixes/initiative-fixes.md, section Requirements, R1, R3
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 12.2: Common passwords are refused"
