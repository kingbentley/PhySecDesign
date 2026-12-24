---
id: 2
tracker_id: "SCRUM-415"
type: story
title: "Members open one shared copy"
parent: "epic-open-a-project-as-a-member"
covers: ["E01-REQ-09", "E01-REQ-10", "E01-REQ-11", "E01-REQ-12", "E01-REQ-24", "E01-REQ-25", "E01-REQ-26", "E01-REQ-28", "E01-REQ-33"]
invariants: ["INV-1", "INV-2"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: high
---

# Members open one shared copy

## Description

A project stops being a copy in one person's browser and becomes one record on the server.

**Opening.** The project page reads the project from its own store, which fills itself on its first request with one building, one ground floor and the scope from story 1.

**Access.** Members and administrators open it. Anyone else is told it was not found.

**Honesty.** The page says what is not saved yet, does not show the old browser draft, and does not offer what would replace the whole project. Until story 3 is built on the same branch, building and floor changes are not saved either.

## Requirements

- **E01-REQ-09 — Open from the project's store (parent R2):** WHEN a member opens a project, the app shall show the buildings, floors and scope read from that project's own store.
- **E01-REQ-10 — What a new project holds (parent R2):** WHEN a project's store receives its first admitted request of any kind, it shall fill itself once with the first scope, a building "Building A" and its floor "Ground floor", with no change-log entry.
- **E01-REQ-11 — Non-member (parent R26):** IF a signed-in standard user who is not a member requests a project, its address typed included, THEN the server shall answer that the project was not found.
- **E01-REQ-12 — Administrator (parent R26):** WHEN an administrator opens a project they were never added to, the server shall let them read and change it as an Editor.
- **E01-REQ-24 — Unsaved kinds are named (parent R2):** WHILE only buildings and floors are saved, an open project shall state that other changes are not saved and are lost when the page closes.
- **E01-REQ-25 — No whole-project replacement (parent R2):** The app shall say that named revisions, review and opening a project file are not available yet in a shared project.
- **E01-REQ-26 — Browser draft (parent R2):** The app shall not show the project data an earlier build kept in the browser in a shared project.
- **E01-REQ-28 — Restore (parent R22):** WHEN a revision is restored, the project's work scopes shall stay unchanged.
- **E01-REQ-33 — Controls not offered (parent R2):** The app shall not offer deleting a floor or renaming the project in a shared project.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, as the epic states them.
- Must not change: The Sites package, sign-in and session handling, pending input, and the clearing of an earlier account's browser draft.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-09, 10 | First and second opening, and two first openings at once, by an Editor, a Viewer and a read-only token | One Building A, one Ground floor, one scope with story 1's identifier; no log entry; last activity unchanged | Server test; browser test |
| E01-REQ-11 | A non-member by page address and by direct request | Not found; no store is filled | Server test; browser test |
| E01-REQ-12 | An administrator with no membership | The project opens with Editor controls | Server test; browser test |
| E01-REQ-24, 26 | A browser holding an earlier draft | The notice shows and the draft's name and items do not | Browser test |
| E01-REQ-25, 33 | An Editor on every tab and in the floor list | Revisions, review and opening a file say not available yet; no delete-floor or rename-project control | Browser test |
| E01-REQ-28 | The list of operations on both kinds of object | None restores or replaces a scope | Server test |

Verify: Two members open one new project and both see Building A and its Ground floor; a non-member typing the address sees "Project not found".

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, sections Requirements and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in; section 17.4 Administration; section 17.6 Confirmed design decisions (D12)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Access rules and the first shared records; a fault shows one project's data in another or loses a change.
- Extra check for a high-risk story: every route that reaches a project's store is listed and shown refused for no session, a non-member and a token without access.
