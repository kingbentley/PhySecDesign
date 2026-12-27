---
tracker_id: "SCRUM-7"
type: initiative
title: "Epic 9: Install from published instructions and update from the interface"
parent: "program-physecdesign"
covers: ["R21", "R66", "R70", "R71", "R72", "R80", "R85", "R86", "R92"]
after: ["initiative-accounts", "initiative-shared-project", "initiative-design-and-issue", "initiative-backups"]
---

# Epic 9: Install from published instructions and update from the interface

## Description

**Depends on.** The version rule that every update relies on is in story 1.1, so that the first release already obeys it. Story 9.1 needs story 1.2, story 1.5, story 1.13, story 2.21, story 2.22, story 2.23, story 2.25, story 2.26, story 8.2 and story 8.7. Story 9.2 needs story 1.1, story 2.21, story 2.24 and story 9.1. Story 9.3 needs story 1.1, story 1.14 and all of Epic 8, because the update record follows the pre-update backup; story 9.4 needs story 9.3, all of Epic 8 and story 4.10; story 9.5 needs story 9.2, story 9.3 and story 9.4. Story 9.6 needs story 1.10, story 1.14 and story 9.2. Story 9.7 to story 9.15 need all of Epic 8 and story 9.2 to story 9.6, because an update takes a backup first and restores it on failure; story 9.12 and story 9.13 also need the failure warning of story 9.10; story 9.13 also needs the settings secrets of story 1.15. The first release published for organisations is cut only after story 9.10 self-hosted and story 9.13 on Cloudflare, because it must act as the version before in their first update. Nothing later.

**Why here.** Updating safely needs the backup and restore of Epic 8, and the instructions can only be written and followed once both hosts and their backups exist.

## Outcome

Anyone can install Site Survey Design on either host from published instructions, and an administrator can install a new signed release with one action and get the earlier version back if it fails.

## Requirements

- R1 (parent R21): FR-21, Save and recover edits. Automatically save completed working edits and display Saving, Saved, Unsaved and Conflict status without hiding pending items. On connection failure, retain pending input while the page stays open and recheck current state before retrying. Support portable backup recovery and undo/redo of the current session’s own recent working edits. Record a reversal as new history and check the affected items: if later edits or dependencies make reversal unsafe, explain the conflict and require review. Do not erase another person’s work, protected evidence, or fixed historical records. Durable offline capture remains outside scope. Complete backups and catastrophic recovery follow FR-34; their recovery-point allowance does not weaken ordinary acknowledged-save durability.
- R2 (parent R66): FR-66, Host it yourself or on Cloudflare. Let an organisation run its own installation in either of two ways: on a server it controls, whether a virtual machine or a physical machine, or on its own Cloudflare account. One installation serves one organisation and holds that organisation’s users, projects, files, settings and backups. Both ways are served over HTTPS and behave the same under NFR-7. Publish installation instructions for each. On first start, an installation with no users offers a one-time set-up step that creates the first administrator account and names the installation; that step is protected so that only the person who installed the software can complete it, and it is unavailable once an administrator exists. The published instructions state which kinds of server are supported.
- R3 (parent R70): FR-70, Administrator controls. Give administrators one place to manage the installation.
- R4 (parent R71): FR-71, Activity log. Keep a log of security and administrative events for the installation: sign-ins and failed sign-ins, sign-outs, password and two-step changes, invitations, role and membership changes, deactivations, reviewer-link creation and revocation, project creation and archiving, settings changes, backups and restores, software updates, and every other control in FR-70. Each entry records the time, the account or the unverified link name, and what changed, and never a password, token or code. Administrators can filter and export the log. The log is kept for the life of the installation; no retention period is set. It is separate from each project’s change history, is included in the installation’s backups under FR-34, and is not shortened by backup rotation.
- R5 (parent R72): FR-72, Versions and updates from the interface. Show administrators the installed version. Publish each release publicly with its version number, release notes and a signature. Let the installation check the public release list for a newer version, at least once every 24 hours while it is running and on request; the check sends no project or user data and can be turned off. When a newer version exists, show its version and release notes and an Update control that only an administrator can use. Never install an update without that action.
- R6 (parent R80): NFR-2, Shared-save clarity. Saved means acknowledged, durably persisted shared records and associated attachments that survive browser closure and an ordinary service restart. Conflicts and failed saves remain visible; pending input survives while the page is open. Never silently overwrite another participant’s work or declare an incomplete upload saved. Distinguish pending local changes from server-saved state. Browser-close recovery of unsaved input and durable offline capture are not promised. Original/preview durability and the separately bounded catastrophic recovery path follow FR-34.
- R7 (parent R85): NFR-7, Same product on either host (1.2). A self-hosted installation and a Cloudflare installation of the same version offer the same features, enforce the same rules and read the same portable backup. A project backed up on one can be restored on the other. A backup made by a newer version than the installation receiving it is refused with an explanation. Differences that hosting makes unavoidable, such as how an update is triggered, are stated in the interface and the documentation.
- R8 (parent R86): NFR-8, Safe updates (1.2). An update never loses acknowledged data. A complete backup is taken first; a failed or interrupted update leaves the installation on its earlier version with its earlier data, or restores them, and says which happened. If neither can be completed, the installation says so plainly and never reports success. An installation never runs a version older than the data it holds.
- R9 (parent R92): SM-6, Hosted by others (1.2). A person following only the published instructions installs Site Survey Design on a fresh self-hosted server and on a fresh Cloudflare account, creates accounts with each role, and sees role and membership limits enforced. On each, an update to a newer published version is installed from the interface with data intact (on Cloudflare, with one-step deployment set up), and a deliberately broken update returns to the earlier version. A project backed up on each host is restored on the other. On each, an administrator reviews the activity log and confirms that backups are succeeding, as in UJ-5.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- A person following only the published instructions installs a release on a fresh self-hosted server and on a fresh Cloudflare account.
- Only a release with a valid signature and a newer version can be installed, and an administrator sees when one is available.
- An administrator updates each kind of installation with one action, and people see what is happening while it runs.
- An update broken at any step ends on the earlier version with the earlier data, or says plainly that it could not, and never reports success.
- A complete backup is taken before every update, and no acknowledged change is lost.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 9: Install from published instructions and update from the interface"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs stories 1.1, 1.2, 1.5, 1.10, 1.13, 1.14 and 1.15.
- Waits on initiative-shared-project because: it needs stories 2.21 to 2.26.
- Waits on initiative-design-and-issue because: it needs story 4.10.
- Waits on initiative-backups because: it needs all of Epic 8, because an update takes a backup first and restores it on failure.
