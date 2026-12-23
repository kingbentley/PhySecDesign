---
tracker_id: "SCRUM-26"
type: epic
title: "Story 9.2: Signed public releases"
parent: "initiative-updates"
covers: ["R2", "R5"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-published-installation"]
refined: false
---

# Story 9.2: Signed public releases

## Description

As the product owner, I want a release produced the same way every time, so that installations can trust what they install.

## Outcome

Installations can trust what they install.

## Source criteria

As Kevin, I want a release produced the same way every time, so that installations can trust what they install.

Covers: FR-72 (publication), FR-66 (instructions name the release), AD-19.

**Core behaviour**
- Pushing a version tag starts a workflow that runs the test suite and builds the one Worker bundle and, from that bundle and the pinned runtime, the Docker image for x64 and arm64.
- The workflow runs the self-hosted smoke suite of story 2.24 against the image it built.
- The workflow signs the bundle and the image and publishes a release with its version number and notes.
- The image is published to GitHub's container registry under the same version.
- Verifying a published bundle or image against this repository's release workflow succeeds.
- Each release states the data-format version it needs, the runtime version it pins, and whether it changes a Durable Object class.
- The installation instructions of story 9.1 name the published image and release.
- The workflow can also publish to a test channel, marked by a tag prefix and signed by the same workflow; an installation offers and installs test-channel releases only when configured for that channel.

- Each release keeps the route declarations of every route a token may call; a build whose declarations remove or rename a field, narrow a type or add a required input under `/api/v1/` compared with the previous release fails, as does one that removes, renames or changes the inputs of an MCP tool generated from them. (CG-08 · reading)
**Refusals and edge cases**
- If the tests or the smoke suite fail, nothing is signed or published.
- The same verification fails on a build made any other way, and on a published file altered by one byte.

**Evidence to record**
- A fresh self-hosted install from the published image reaches the sign-in page.
- The test channel holds fixture releases N, N+1 and N+2, each adding a data conversion, and deliberately broken variants for the failure tests, all signed by the release workflow.
- Before the repository is made public for the first release (K15), its history is searched for secrets and private files and the result is recorded.

Notes: Signing is keyless (K14).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R2, R5
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.2: Signed public releases"

## Notes

- Waits on epic-published-installation because: it needs the published instructions.
