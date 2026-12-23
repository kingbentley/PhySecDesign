---
tracker_id: "SCRUM-114"
type: epic
title: "Story 9.10: When a self-hosted update fails"
parent: "initiative-updates"
covers: ["R4", "R5", "R8"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: ["epic-signed-public-releases", "epic-the-update-record-and-one", "epic-data-conversions-the-health", "epic-experiment-r14-a-new-runtime", "epic-installed-version-and-update"]
refined: false
---

# Story 9.10: When a self-hosted update fails

## Description

As an administrator of a self-hosted installation, I want a failed update to put back the earlier version and its data and tell me so, so that a bad release never leaves us without a working system.

## Outcome

A bad release never leaves us without a working system.

## Source criteria

As an administrator of a self-hosted installation, I want a failed update to put back the earlier version and its data and tell me so, so that a bad release never leaves us without a working system.

Covers: FR-72 (return), NFR-8, FR-71, AD-20, AD-21. Screens: S-35.

**Core behaviour**
- If installing, converting or the health check fails, or the time limit passes, the updater asks the installation to return, presenting the attempt identifier and the update secret. Once the installation confirms that the record is returning, the updater stops the new container and starts the earlier image by its recorded digest. The updater restores nothing itself.
- If the installation answers, by the record or by the attempt's recorded outcome, that the update has succeeded, the updater ends without starting the earlier image.
- If no container answers the request to return within 60 seconds, the updater stops the new container if it is still running, then starts the earlier image by its recorded digest and repeats the request, which the version before accepts while the record is installing; if that version finds the attempt recorded as succeeded, the updater stops the earlier container, waits for it to exit, and starts the new image again. (CF-47 · value)
- The earlier version restores what was converted, as in story 9.4, and reports that the data is back. The updater waits for that report.
- The updater then reports the outcome: S-35 shows which step failed and a plain statement that the earlier version and its data are running again.
- A conversion failure for any one project fails the update and returns the whole installation; no project is left at the new version.
- After a return, every save acknowledged before the update is present, and changes are accepted again.
- After a return, the activity log holds the update's step entries and the failed attempt.
- The published update instructions describe going back by hand after an update that passed its checks and was found broken later: install the earlier version and restore the pre-update backup from the command line, with the statement that changes made since the update are lost. (CF-30 · reading)

**Refusals and edge cases**
- If the return itself fails, S-35 and the sign-in page show a prominent warning that never reads as success.
- That warning states what condition the installation is in and shows the command-line steps to recover by hand.
- The updater records each step durably before starting it.
- After the server loses power or the updater is killed while the record is stopping, the backup resumes on restart; while the record is prepared, the updater asks on restart for the record to be withdrawn, changes are accepted again, and the attempt is logged as interrupted. (CF-31 · reading)
- After the server loses power or the updater is killed once the record is installing or returning, the updater decides on restart from its step log and the record: with the record returning, it stops the new container if it is still running and starts the earlier image; with the record installing and the new image started, it uses the new container if that is still running and otherwise starts the new image, and the update continues, returning only on failure, a refused start counting as one; with the new image never started, it starts the earlier image by its recorded digest, so that the earlier version is running when the passed arrival deadline returns the installation. (CF-31 · reading)
- If the updater stops after its yes and never swaps the image, the arrival deadline sets the record to returning and, with its data unchanged, the installation removes the record and accepts changes again.
- The installation is never left refusing changes with no update running.

**Evidence to record**
- The procedure for going back by hand is run once on a test server and works.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-updates/initiative-updates.md, section Requirements, R4, R5, R8
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 9.10: When a self-hosted update fails"

## Notes

- Waits on epic-signed-public-releases because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-the-update-record-and-one because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-data-conversions-the-health because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-experiment-r14-a-new-runtime because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
- Waits on epic-installed-version-and-update because: it needs named by the epic's dependencies: an update takes a backup first and restores it on failure.
