---
tracker_id: "SCRUM-51"
type: epic
title: "Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session"
parent: "initiative-shared-project"
covers: ["R18", "R26", "R29"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
refined: false
---

# Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session

## Description

As a designer, I want edits that could not be saved kept in front of me with the reason, so that nothing I typed disappears without my knowing.

## Outcome

Nothing I typed disappears without my knowing.

## Source criteria

As a designer, I want edits that could not be saved kept in front of me with the reason, so that nothing I typed disappears without my knowing.

Covers: FR-21, FR-68 (access changes), NFR-2. Screens: S-01.

**Core behaviour**
- With the connection lost, an edit shows Unsaved and stays on the page.
- The header status counts the unsaved items.
- When the connection returns, unsaved edits are sent again without the user doing anything and become Saved.
- Closing or reloading the page with unsaved items first shows the browser's leave-page warning.
- When the session ends while project edits are unsaved, they stay on the page and are saved after the same account signs in again.
**Refusals and edge cases**
- If the user's role is changed to Viewer, their membership is removed or their account is deactivated while they hold unsaved edits, the next save is refused.
- Those edits stay on the page marked "not saved: access changed", their values can be copied, and they are not sent again.
- Each refused item in the save-status list shows its own reason, and items refused for different reasons are listed together.
- If a different account signs in on that page, the earlier account's unsaved edits are not shown to it and are not sent.
- Those edits stay bound to the earlier account and are offered again only when that account signs in again in the same browser.

Notes: Left to later stories, each adding its own refusal reason to the list: "not saved: no active scope — reopen first" (story 5.25); "not saved: project archived" (story 6.16); "not saved: project was restored" (story 8.5). An edit that clashes on reconnection becomes a conflict in story 2.5.

## Done when

- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- What belongs to later stories is named in the notes under Source criteria. The stories of this epic are not sliced yet; that is done when it is refined.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R18, R26, R29
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.3: Keep unsaved edits through a lost connection, lost access or an ended session"
