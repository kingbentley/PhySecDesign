---
tracker_id: "SCRUM-311"
type: initiative
title: "Epic 12: Known limits and fixes"
parent: "program-physecdesign"
covers: ["R67", "R80", "R83", "R86"]
after: ["initiative-accounts"]
---

# Epic 12: Known limits and fixes

## Description

**Depends on.** Epic 1 complete. Each story names anything else it needs.

**Why here.** This is the Epic 12 that Jira already holds (SCRUM-311) for limits accepted until after the proof of concept. On 2026-12-23 the product owner decided that fixes to finished work go in it too. The accepted limits stay in Jira and in `accepted-limits.md`, and only the fixes are stories here. They are not built last: story 12.1 is built before story 2.1, and story 12.2 alongside Epic 2. A problem in a screen that a planned story rebuilds is not listed here; it is written into that story instead, so that nothing is fixed twice. Later findings in finished work are added here through a sprint change proposal.

## Outcome

Faults found in finished work are fixed, and limits accepted for now are kept in one visible place, so that an epic can close and the next can start without losing track of either.

## Requirements

- R1 (parent R67): FR-67, Accounts and sign-in. Give each person an account identified by an email address, with a name and a password. Accounts are created by invitation from an administrator; there is no open registration. An invitation is a single-use link that expires after a period the administrator can set; the invited person sets their own password. Let a user turn on two-step verification with an authenticator app, with single-use recovery codes, and let an administrator require it for everyone; a user who has not set it up when it becomes required must do so at their next sign-in before doing anything else. Let a user change their password, see where they are signed in, and sign out everywhere. End a session after a period without use that the administrator sets. When a session ends while a page is open, the user signs in again without losing the pending input on that page (FR-21). Where the installation can send email, a user can reset a forgotten password by email; otherwise an administrator issues a single-use reset link. Sending email is optional, and every invitation or reset link can be copied and passed on by hand. Deactivating an account ends its sessions and prevents sign-in; it never removes the account’s name from the records it made.
- R2 (parent R80): NFR-2, Shared-save clarity. Saved means acknowledged, durably persisted shared records and associated attachments that survive browser closure and an ordinary service restart. Conflicts and failed saves remain visible; pending input survives while the page is open. Never silently overwrite another participant’s work or declare an incomplete upload saved. Distinguish pending local changes from server-saved state. Browser-close recovery of unsaved input and durable offline capture are not promised. Original/preview durability and the separately bounded catastrophic recovery path follow FR-34.
- R3 (parent R83): NFR-5, Access boundary (amended by 1.2, 1.3 and 1.4). Enforce accounts, roles, project membership and reviewer-link scope on the server for records, drawings/photos and other files. Reject ended sessions, deactivated accounts, revoked links and access outside a membership or a link’s revision. Anyone holding a reviewer link can exercise its permissions until it is revoked. Store passwords only as salted hashes, never in a recoverable form, using a method that current published guidance recommends and that architecture names; limit repeated failed sign-ins without revealing whether an email address has an account; and keep passwords, session tokens, recovery codes and link tokens out of records, notes, exports, logs and portable backups. As in PRD 1.0, keep live credentials for the site’s own systems, such as camera or recorder passwords and access codes, out of notes and exports. Each organisation that hosts an installation is responsible for the data it stores there. The software carries no security certification, and an independent security review is required before it is recommended for confidential client data. The hosting choice is the organisation’s under FR-66. Under amendment 1.3, access tokens are checked like sessions, stored only as hashes, limited in request rate per token, and kept out of records, exports, logs and portable backups. Under amendment 1.4, an external ticket's link is stored as given and may carry a tracker's own access, so the form warns of it, and a link with a user name or password is refused.
- R4 (parent R86): NFR-8, Safe updates (1.2). An update never loses acknowledged data. A complete backup is taken first; a failed or interrupted update leaves the installation on its earlier version with its earlier data, or restores them, and says which happened. If neither can be completed, the installation says so plainly and never reports success. An installation never runs a version older than the data it holds.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- A change made while an update runs is kept exactly once, and one failing background job does not stop the others.
- Set-up, invitations, resets and password changes refuse common passwords and say why.
- Every limit accepted until after the proof of concept is listed in `accepted-limits.md` with its place in Jira, and none is recorded as fixed.
- No fault found in finished work is left without a story here, a planned story that takes it, or an accepted limit.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 12: Known limits and fixes"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Decision: 2026-12-23, story 12.1 is built before story 2.1, and story 12.2 alongside Epic 2.
