---
tracker_id: "SCRUM-192"
type: epic
title: "Story 5.28: Lost connection and conflicts on a phone"
parent: "initiative-field-work"
covers: ["R3", "R17", "R30", "R31"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 5.28: Lost connection and conflicts on a phone

## Description

As a technician, I want my entries kept when the signal drops and shown clearly when they clash with someone else's, so that I do not lose work or overwrite a colleague's.

## Outcome

I do not lose work or overwrite a colleague's.

## Source criteria

As a technician, I want my entries kept when the signal drops and shown clearly when they clash with someone else's, so that I do not lose work or overwrite a colleague's.

Covers: FR-21, FR-42, NFR-2, NFR-3. Screens: S-F7.

**Core behaviour**
- With no connection, a persistent banner reads "Not connected. Your entries are kept on this page until you are back online. Keep this page open."
- Each unsaved mark, outcome, note and photo shows Unsaved.
- A photo taken with no connection stays on the page as Unsaved and uploads when the connection returns.
- An Installed mark set with no connection while nothing is issued is kept and saved on reconnection like any other mark, with no prompt.
- On reconnection the app reads the current state before retrying.
- An entry that had already been saved is not sent again, and no duplicate attempt, note, photo or mark appears.
- A conflict on a device opens a per-field comparison: the saved value, who saved it and when, beside the pending value.
- For each field the technician keeps the saved value or reapplies their own, and the version is checked again on save.
- A change saved by someone else to a device whose form is open is not applied to the form. A notice names who updated it and offers to review.
- If the session ends while a device sheet is open, the sheet asks the technician to sign in again and keeps what was entered on the page.
- After the same account signs in again, the entries kept on the page are saved, and an interrupted photo upload continues under the rules of story 2.17.

**Refusals and edge cases**
- A pending entry refused because the technician's access was removed, reduced or deactivated stays visible as "not saved: access changed", can be copied, and is not retried.
- A mark or attempt sent from a stale or reconnecting page onto a device that was cancelled or corrected meanwhile is refused and kept for review as "not saved: device cancelled or corrected". The device is unchanged. (CD-36 · value)

**Limits and values**
- The per-field comparison shows without sideways scrolling on a screen 360 px wide. (CD-37 · value)

**Evidence to record**
- After a reload on a real iPhone and a real Android phone, every entry that showed Saved is still present.

Notes: Left to later stories: refusing a stale save onto a removed device (story 6.11) and into an archived project (story 6.16), both using the comparison built here. A stale save into a closed scope is story 5.25.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-field-work/initiative-field-work.md, section Requirements, R3, R17, R30, R31
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 5.28: Lost connection and conflicts on a phone"
