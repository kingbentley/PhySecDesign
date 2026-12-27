---
tracker_id: "SCRUM-8"
type: initiative
title: "Epic 10: Acceptance"
parent: "program-physecdesign"
covers: ["R34", "R66", "R72", "R81", "R82", "R85", "R87", "R88", "R89", "R90", "R91", "R92"]
after: ["initiative-accounts", "initiative-shared-project", "initiative-workspace", "initiative-design-and-issue", "initiative-field-work", "initiative-existing-sites", "initiative-modelling", "initiative-backups", "initiative-updates"]
---

# Epic 10: Acceptance

## Description

**Depends on.** Epics 1 to 9 complete. Nothing later.

**Why here.** SM-7, agents doing real work, is shown in Epic 11 and is not part of this acceptance (PRD amendment 1.3). The PRD's success measures SM-1 to SM-6 can only be shown by one run across everything built, so this verification milestone comes last; it has no story for fixing what it finds, and a miss goes back to the story that owns the behaviour.

## Outcome

The proof of concept is measured against the PRD's acceptance profile on Cloudflare, and then on a self-hosted installation. Passing story 10.2 to story 10.7 is enough to accept the proof of concept on Cloudflare; a self-hosted installation is not described as supported until story 10.8 and story 10.9 pass.

## Requirements

- R1 (parent R34): FR-34, Fixed packages, backups and recovery (amended by 1.2). Generate from a consistent saved named revision or fixed closeout, resolving the initiating editor’s relevant pending/conflicting edits first. Retain the exact issued-design and closeout PDFs and their source/edition/content manifests with the property for historical download, project archival and backup/recovery. Redownload returns the retained file; regeneration or later decision information creates a new dated edition with the same fixed source and an explicit decision-history cutoff. Never overwrite the earlier package or substitute later installation edits into it.
- R2 (parent R66): FR-66, Host it yourself or on Cloudflare. Let an organisation run its own installation in either of two ways: on a server it controls, whether a virtual machine or a physical machine, or on its own Cloudflare account. One installation serves one organisation and holds that organisation’s users, projects, files, settings and backups. Both ways are served over HTTPS and behave the same under NFR-7. Publish installation instructions for each. On first start, an installation with no users offers a one-time set-up step that creates the first administrator account and names the installation; that step is protected so that only the person who installed the software can complete it, and it is unavailable once an administrator exists. The published instructions state which kinds of server are supported.
- R3 (parent R72): FR-72, Versions and updates from the interface. Show administrators the installed version. Publish each release publicly with its version number, release notes and a signature. Let the installation check the public release list for a newer version, at least once every 24 hours while it is running and on request; the check sends no project or user data and can be turned off. When a newer version exists, show its version and release notes and an Update control that only an administrator can use. Never install an update without that action.
- R4 (parent R81): NFR-3, Browser, field usability and accessibility acceptance (amended by 1.2). Demonstrate the complete desktop workflow on a Windows laptop in Chrome and Edge. On real iPhone/iPad Safari and Android phone Chrome, demonstrate equipment lookup, current-plan/issued-reference and checklist inspection, verification/placement of imported devices, notes/photos/results, save/conflict handling and permitted review actions. Record representative hardware, OS/browser versions and test conditions; online operation is sufficient, and full desktop drafting density is not required on phones. Required tasks must be completable with durable saved state after reload and visible errors/conflicts. Check labeled inputs/errors, keyboard navigation and visible focus where applicable, readable forms at 200% zoom, usable touch controls and alternatives to essential drag-only actions, and status distinctions beyond color. Apply this matrix to both functional and larger-site fixtures; focused checks do not establish universal device support or full accessibility conformance. Under amendment 1.2 the matrix also covers signing in, two-step verification, accepting an invitation and changing a password on each environment, and the administrator screens on the desktop environment.
- R5 (parent R82): NFR-4, Honest analysis and responsiveness. Use bounded analysis, disclose unsupported inputs, sampling and effective resolution, and keep controls usable during import/analysis/export. Use the confirmed [acceptance profile](../../prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md#acceptance-profile), declare its workload manifest, and meet the performance targets below. Validate supported optical/FoV/DORI reference calculations within 1% and zone qualifying-area references within 2 percentage points, using effective sampling no coarser than 1 m and finer where needed. Neither spacing nor the reference tolerance guarantees correct arbitrary live-zone threshold classification: refine or flag uncertain near-target results, preserve full-precision decisions and never silently reduce fidelity to meet timing. Verify counts, units, rounding and allowance arithmetic independently. File/export/backup/recovery limits are confirmed in the acceptance tables and FR-34. Supported scale may expand through deliberate engineering and validation; no untested scale promise is implied.
- R6 (parent R85): NFR-7, Same product on either host (1.2). A self-hosted installation and a Cloudflare installation of the same version offer the same features, enforce the same rules and read the same portable backup. A project backed up on one can be restored on the other. A backup made by a newer version than the installation receiving it is refused with an explanation. Differences that hosting makes unavoidable, such as how an update is triggered, are stated in the interface and the documentation.
- R7 (parent R87): SM-1, Complete workflow. UJ-1 through UJ-4 can be completed, including the solo-user/no-handoff path, in the shared project without file exchange as the primary collaboration method.
- R8 (parent R88): SM-2, Preserved history. No silent historical mutation across representative field moves, checklist edits, retests, replacement, archives, restore, and reopening. Stable identities and fixed records remain inspectable.
- R9 (parent R89): SM-3, Honest outcomes. Bypass, not installed, Fail, Not tested, Not applicable, explicit outstanding-item closeout, and reopening produce distinct correct status and export evidence.
- R10 (parent R90): SM-4, Cross-device field use. Complete NFR-3’s required tasks and usability checks on the declared real devices/browsers in both fixtures. Saved changes appear on another supported device; separate-item edits and evidence additions coexist, same-item conflicts preserve pending input, and guarded undo does not erase others’ work. A technician can locate equipment and record evidence; save failure is visible while pending input remains available in the open page.
- R11 (parent R91): SM-5, Representative scale. Exercise property-wide open/save/schedules/cost/capacity, busiest-plan coverage, and complete exports/recovery across the larger acceptance profile and retained history. Include its one-user operation and two-user editing/review conflicts. Preserve physical-camera versus view/stream distinctions, declared fidelity and data integrity; small-fixture success alone does not pass this scale test. Meet the performance/fidelity and file/export/recovery criteria below.
- R12 (parent R92): SM-6, Hosted by others (1.2). A person following only the published instructions installs Site Survey Design on a fresh self-hosted server and on a fresh Cloudflare account, creates accounts with each role, and sees role and membership limits enforced. On each, an update to a newer published version is installed from the interface with data intact (on Cloudflare, with one-step deployment set up), and a deliberately broken update returns to the earlier version. A project backed up on each host is restored on the other. On each, an administrator reviews the activity log and confirms that backups are succeeding, as in UJ-5.

## Constraints

All eighteen constraints of the parent bind this initiative: _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints.

## Done when

- The acceptance fixtures and the workload manifest are confirmed by the product owner before anything is measured.
- On Cloudflare, at least 19 of 20 trials of each timed operation meet their target, and each long job meets its bound three times.
- Accuracy and arithmetic agree with the independent reference values within the PRD's tolerances.
- The journeys and the required field tasks are completed on the declared devices and browsers, with SM-1 to SM-4 shown by recorded evidence.
- The same run passes on a self-hosted installation, and a project moves between the hosts in both directions, before self-hosting is described as supported.

## Boundaries

- A requirement line that other initiatives also cover is met here only as far as the epics below take it; the parent's `tickets.toml` shows who shares it.

## References

- parent — _bmad-output/program-physecdesign/program-physecdesign.md, section Requirements
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Epic 10: Acceptance"

## Notes

- Decision: 2026-12-23, the product owner confirmed the `Done when` list, which was proposed from the requirement lines during the migration from BMAD version 6.
- Waits on initiative-accounts because: it needs all of Epic 1.
- Waits on initiative-shared-project because: it needs all of Epic 2.
- Waits on initiative-workspace because: it needs all of Epic 3.
- Waits on initiative-design-and-issue because: it needs all of Epic 4.
- Waits on initiative-field-work because: it needs all of Epic 5.
- Waits on initiative-existing-sites because: it needs all of Epic 6.
- Waits on initiative-modelling because: it needs all of Epic 7.
- Waits on initiative-backups because: it needs all of Epic 8.
- Waits on initiative-updates because: it needs all of Epic 9.
