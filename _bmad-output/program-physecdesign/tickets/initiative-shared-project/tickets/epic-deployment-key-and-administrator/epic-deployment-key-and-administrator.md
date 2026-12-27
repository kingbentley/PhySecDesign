---
tracker_id: "SCRUM-195"
type: epic
title: "Story 2.23: Deployment key and administrator recovery on your own server"
parent: "initiative-shared-project"
covers: ["R25", "R28", "R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.23: Deployment key and administrator recovery on your own server

## Description

As an organisation's administrator, I want the key that protects stored secrets kept in a file I can copy, and a way back in if I am locked out, so that a restart or a lost password does not cost us the installation.

## Outcome

A restart or a lost password does not cost us the installation.

## Source criteria

As an organisation's administrator, I want the key that protects stored secrets kept in a file I can copy, and a way back in if I am locked out, so that a restart or a lost password does not cost us the installation.

Covers: FR-66 (self-hosted), FR-70 (administrator recovery, self-hosted), NFR-7, AD-17.

**Core behaviour**
- On first start the server generates the deployment key that story 1.5 and story 1.15 encrypt with, and writes it to a key file in a folder set in the Compose file, separate from the records and files folders. (CB-29 · reading)
- On that first start the server output says where the key file is and that a copy must be kept off the server.
- After a restart, two-step verification secrets and Settings secrets saved earlier still work.
- After the containers are removed and recreated, or a newer image is started, the key file is unchanged and those secrets still work.
- When a key file is already in that folder, including one the operator placed there before the first start, the server uses it and generates no key.
- When the only administrator cannot sign in, a documented command run on the server prints a one-time recovery code.
- A named administrator account uses the code to set a new password and have its two-step verification reset, and the code works once and expires, as in story 1.13.
- The issue of the code and its use each appear in the activity log.
**Refusals and edge cases**
- With records present and the key file missing, the server refuses to start, names the missing file and generates no new key. (CB-30 · reading)

Notes: Left to later stories: recovery of a whole installation with the key (story 8.7) or without it (story 8.8); the instruction to keep the key off the server, in the published instructions (story 9.1).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R25, R28, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.23: Deployment key and administrator recovery on your own server"
