---
tracker_id: "SCRUM-87"
type: epic
title: "Story 8.7: Recover a whole installation"
parent: "initiative-backups"
covers: ["R1", "R6", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 8.7: Recover a whole installation

## Description

As an organisation's administrator, I want a written procedure that rebuilds the whole installation from its backups, so that we can recover after losing the server or the account's storage.

## Outcome

We can recover after losing the server or the account's storage.

## Source criteria

As an organisation's administrator, I want a written procedure that rebuilds the whole installation from its backups, so that we can recover after losing the server or the account's storage.

Covers: FR-34, FR-71, NFR-5, AD-13.

**Core behaviour**
- A procedure written in the repository, run from outside the interface, rebuilds an installation in an empty destination from the backup area: the installation's own data and every project.
- The procedure states that the deployment key is kept outside the backups, was shown once when it was created, and is needed for recovery.
- The operator supplies the kept deployment key to the destination, as a deployment secret on Cloudflare or as the key file self-hosted, and the destination uses it and generates none. (CF-10 · reading)
- After recovery, accounts, roles, memberships and settings are as they were at the recovery point.
- After recovery a user signs in with the password and two-step verification they had at the recovery point.
- After recovery every session that existed before is refused.
- After recovery every reviewer link is refused.
- After recovery every invitation and password-reset link issued before it is refused. (CF-11 · reading)
- Administrators see a notice naming the recovery point, stating that passwords, roles, memberships and deactivations are as they were then, and asking them to review users and members changed since.
- Each project shows its own recovery point and possible loss window, as in story 8.5.
- Each restored project passes the checks of story 8.4 before it can be opened.
- The recovery and its recovery point appear in the recovered installation's activity log.
- The activity log's entries up to the recovery point are intact after recovery.

**Limits and values**
- The notice stays until an administrator dismisses it. (CF-12 · value)

Notes: Left to later stories: recovery without the key and with backups that do not match (story 8.8); the timed full-size run (story 8.9); the Cloudflare update token as a stored secret (story 9.13).

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-backups/initiative-backups.md, section Requirements, R1, R6, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 8.7: Recover a whole installation"
