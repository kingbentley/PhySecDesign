---
tracker_id: "SCRUM-11"
type: initiative
title: "Epic 8: Backups and recovery"
parent: "program-physecdesign"
covers: ["R34", "R51", "R63", "R68", "R70", "R71", "R79", "R83", "R85"]
after: ["initiative-accounts", "initiative-shared-project", "initiative-workspace", "initiative-design-and-issue", "initiative-field-work", "initiative-existing-sites", "initiative-modelling"]
---

# Epic 8: Backups and recovery

## Description

**Depends on.** Epics 1 to 7. The backup and restore checks name records from all of them: revisions, reviewer links and packages (Epic 4), evidence and issues (Epic 5), removed devices and archive state (Epic 6), connections (Epic 7). The Administration area and its Projects table come from story 1.10 and story 1.12, the activity log from story 1.14, the Records timeline from story 4.1, the deployment key from story 1.5 and story 2.23, the Settings screen and the project-creation setting from story 1.15, and the acceptance-size project and its script from story 2.11. The self-hosted parts need story 2.21, story 2.25 and story 2.26. Nothing later.

**Why here.** A backup is only complete once every kind of record exists, and updates in Epic 9 cannot be built until a backup can be taken and restored.

## Outcome

Projects and the installation's own data are backed up daily, a project or a whole installation can be recovered, and a project can be moved as a portable backup.

## Requirements

- R1 (parent R34): FR-34, Fixed packages, backups and recovery (amended by 1.2). Generate from a consistent saved named revision or fixed closeout, resolving the initiating editor’s relevant pending/conflicting edits first. Retain the exact issued-design and closeout PDFs and their source/edition/content manifests with the property for historical download, project archival and backup/recovery. Redownload returns the retained file; regeneration or later decision information creates a new dated edition with the same fixed source and an explicit decision-history cutoff. Never overwrite the earlier package or substitute later installation edits into it.
- R2 (parent R51): FR-51, Closet and port schedules. Create named network/security equipment locations with stable ID, building/floor/map location, notes and survey references. Group individually identified cabinets, switches, controllers, recorders and power supplies; keep physical containment distinct from remote devices served. A closet adds no implicit hardware cost/load, and a group/name change does not move installed devices or redraw routes.
- R3 (parent R63): FR-63, Pan/tilt/zoom cameras: resting view, stored positions and reach. Represent a pan/tilt/zoom camera as one physical asset with one view and its configured streams; it is not a multi-view camera under FR-48. Its model template under FR-47 adds the pan range, the tilt range and the zoom range, given as the widest and narrowest field of view or the equivalent focal-length range. Each placed camera can carry its own pan and tilt limits within the model’s range. Unknown ranges and limits stay unknown.
- R4 (parent R68): FR-68, Roles and project membership. Give each account one installation role: Administrator or standard user. Give a standard user access to a project only by adding them to it as Editor or Viewer. An Editor can perform every action in FR-1–65 that changes the project, including issuing and designating a design, recording or bypassing an approval, closing out, importing, restoring a revision, bulk cleanup, archiving and un-archiving, managing its reviewer links and downloading its complete portable backup. A Viewer can open and search the project, download the packages and files that already exist, and export schedules and estimates as files for their own use. A Viewer can change nothing, add no evidence, create no retained package edition and download no portable backup, with one exception: a Viewer who is an approval assignee under FR-23 can comment on the fixed revision they are assigned and record a decision on it. An administrator can open every project as an Editor and performs the controls in FR-70. Only administrators add or remove a project’s members and set their roles. Administrators create projects; an administrator can also allow standard users to create projects, in which case the creator becomes its Editor and asks an administrator to add others. Importing a portable backup creates a project and follows the same rule; replacing a live project from a backup is an administrator action under FR-70. Design and Installation remain views that grant nothing. The last administrator cannot be demoted or deactivated.
- R5 (parent R70): FR-70, Administrator controls. Give administrators one place to manage the installation.
- R6 (parent R71): FR-71, Activity log. Keep a log of security and administrative events for the installation: sign-ins and failed sign-ins, sign-outs, password and two-step changes, invitations, role and membership changes, deactivations, reviewer-link creation and revocation, project creation and archiving, settings changes, backups and restores, software updates, and every other control in FR-70. Each entry records the time, the account or the unverified link name, and what changed, and never a password, token or code. Administrators can filter and export the log. The log is kept for the life of the installation; no retention period is set. It is separate from each project’s change history, is included in the installation’s backups under FR-34, and is not shortened by backup rotation.
- R7 (parent R79): NFR-1, Record integrity. Stable device/view/stream IDs and revision associations must survive save/reload, restore, export/import, archive, replacement, and reopening. Fixed issued/closeout records and prior evidence remain unchanged by later edits.
- R8 (parent R83): NFR-5, Access boundary (amended by 1.2, 1.3 and 1.4). Enforce accounts, roles, project membership and reviewer-link scope on the server for records, drawings/photos and other files. Reject ended sessions, deactivated accounts, revoked links and access outside a membership or a link’s revision. Anyone holding a reviewer link can exercise its permissions until it is revoked. Store passwords only as salted hashes, never in a recoverable form, using a method that current published guidance recommends and that architecture names; limit repeated failed sign-ins without revealing whether an email address has an account; and keep passwords, session tokens, recovery codes and link tokens out of records, notes, exports, logs and portable backups. As in PRD 1.0, keep live credentials for the site’s own systems, such as camera or recorder passwords and access codes, out of notes and exports. Each organisation that hosts an installation is responsible for the data it stores there. The software carries no security certification, and an independent security review is required before it is recommended for confidential client data. The hosting choice is the organisation’s under FR-66. Under amendment 1.3, access tokens are checked like sessions, stored only as hashes, limited in request rate per token, and kept out of records, exports, logs and portable backups. Under amendment 1.4, an external ticket's link is stored as given and may carry a tracker's own access, so the form warns of it, and a link with a user name or password is refused.
- R9 (parent R85): NFR-7, Same product on either host (1.2). A self-hosted installation and a Cloudflare installation of the same version offer the same features, enforce the same rules and read the same portable backup. A project backed up on one can be restored on the other. A backup made by a newer version than the installation receiving it is refused with an explanation. Differences that hosting makes unavoidable, such as how an update is triggered, are stated in the interface and the documentation.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- Every project and the installation's own data are backed up daily, old generations rotate as stated, and a failed or late backup is shown to administrators.
- A project restored into a separate copy is checked before it can become current, and the project it replaces is kept.
- A whole installation is recovered on each host within 60 minutes in the prepared recovery environment, and recovery without the key says what is lost.
- A portable backup of the full 8 GiB project is made within 10 minutes and restored within 15, on the same host and on the other.
- A backup that is damaged, does not match or comes from a newer version is refused with an explanation and changes nothing.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 8: Backups and recovery"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Waits on initiative-shared-project because: it needs all of Epic 2.
- Waits on initiative-workspace because: it needs all of Epic 3.
- Waits on initiative-design-and-issue because: it needs all of Epic 4.
- Waits on initiative-field-work because: it needs all of Epic 5.
- Waits on initiative-existing-sites because: it needs all of Epic 6.
- Waits on initiative-modelling because: it needs all of Epic 7.
