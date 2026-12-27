---
tracker_id: "SCRUM-105"
type: epic
title: "Story 10.9: Show both hosts are one product"
parent: "initiative-acceptance"
covers: ["R6", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 10.9: Show both hosts are one product

## Description

As the product owner, I want the two hosts shown to behave as one product, so that an organisation can choose either and move between them.

## Outcome

An organisation can choose either and move between them.

## Source criteria

As Kevin, the product owner, I want the two hosts shown to behave as one product, so that an organisation can choose either and move between them.

Covers: NFR-7, SM-6.

**Core behaviour**
- On each host, the person who followed the instructions creates an administrator, an Editor and a Viewer.
- On each host a non-member cannot open the project, and a Viewer's save is refused by the server.
- On each host an update to a newer published release is installed from the interface with data intact (on Cloudflare with one-step deployment set up).
- On each host a deliberately broken update returns to the earlier version.
- A project backed up on each host is restored on the other and passes the checks of story 8.11.
- Every item on the comparison list gives the same result on both hosts.
- Each difference that hosting makes unavoidable is stated in the interface and in the instructions: how an update is triggered, when the signature is verified, where the set-up code and the deployment key appear, and where backups are kept.
- Deployment packaging, meaning how HTTPS is provided and how the application is started, is an expected, documented difference between the hosts and is listed in the instructions of story 9.1.
- On each host an administrator reviews the activity log and confirms that backups are succeeding.

**Refusals and edge cases**
- Self-hosting is not described as supported in the repository or the instructions until story 10.8 and this story pass.

**Limits and values**
- The comparison list is: every area of the project frame and every Administration screen opens; and each of these is refused: a Viewer's save, a non-member opening a project, a request on an ended session, a sign-in by a deactivated account, a revoked reviewer link, an expired reviewer link, an upload over its size limit, a portable backup from a newer version, and Update by a standard user. (CF-38 · reading)

Notes: SM-6 needs both hosts and is complete only when this story passes.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-acceptance/initiative-acceptance.md, section Requirements, R6, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 10.9: Show both hosts are one product"
