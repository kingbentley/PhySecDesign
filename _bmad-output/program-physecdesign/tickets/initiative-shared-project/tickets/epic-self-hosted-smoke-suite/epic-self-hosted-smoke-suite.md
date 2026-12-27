---
tracker_id: "SCRUM-196"
type: epic
title: "Story 2.24: Self-hosted smoke suite for accounts and the shared project"
parent: "initiative-shared-project"
covers: ["R32"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.24: Self-hosted smoke suite for accounts and the shared project

## Description

As an organisation's administrator, I want the self-hosted image put through the same automated cases on every build, so that what works on Cloudflare is shown to work on my server.

## Outcome

What works on Cloudflare is shown to work on my server.

## Source criteria

As an organisation's administrator, I want the self-hosted image put through the same automated cases on every build, so that what works on Cloudflare is shown to work on my server.

Covers: NFR-7, AD-16.

**Core behaviour**
- The self-hosted smoke suite from story 1.1 runs against the image in continuous integration and passes.
- Its cases are a named list, each naming the story it stands for. (CB-31 · value)
- Case: set-up with the printed code creates the first administrator.
- Case: an invited user signs in with a password and a two-step code, and again after a restart.
- Case: a Settings secret saved before a restart is still usable after it.
- Case: an Editor's saved edit is read back after a restart.
- Case: a change saved in one session is seen in a second session within 5 seconds.
- Case: two saves to the same item return a conflict to the second.
- Case: a prototype project file is imported and the project opens.
- Case: the sign-in and the project's creation appear in the activity log.
**Refusals and edge cases**
- Case: a signed-in user who is not a member is refused the project, and a Viewer's change is refused.
- Case: a plain HTTP request is redirected or refused.

Notes: Left to later stories: the file cases (story 2.25). Each later area adds its own cases under standing rule 7.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R32
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.24: Self-hosted smoke suite for accounts and the shared project"
