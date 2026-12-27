---
tracker_id: "SCRUM-416"
id: 3
type: story
title: "Editors save buildings and floors for everyone"
parent: "epic-open-a-project-as-a-member"
covers: ["E01-REQ-13", "E01-REQ-14", "E01-REQ-15", "E01-REQ-16", "E01-REQ-17", "E01-REQ-18", "E01-REQ-19", "E01-REQ-20", "E01-REQ-21", "E01-REQ-22", "E01-REQ-23", "E01-REQ-29", "E01-REQ-30", "E01-REQ-31", "E01-REQ-32", "E01-REQ-34", "E01-REQ-35", "E01-REQ-36"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: high
---

# Editors save buildings and floors for everyone

## Description

What an Editor does to buildings and floors is kept on the server for everyone.

**The path.** Adding or renaming goes through the operation path that every later kind of item will use: an identifier, a base version, one step, one log entry. People and agents use the same route.

**Refusals.** A Viewer, a stale version, a repeated name or another account's page saves nothing, and the typed value stays on the page with the reason.

**The lists.** Each change moves the project's last activity.

## Requirements

- **E01-REQ-13 — Rename (parent R2):** WHEN an Editor renames a building or a floor, the project's store shall save it as one operation naming the item and the version it was based on.
- **E01-REQ-14 — Projects share nothing (parent R2):** WHEN a change is saved in one project, every other project's records shall stay unchanged.
- **E01-REQ-15 — Viewer's change (parent R26):** IF a Viewer or a non-member sends a change to a project, THEN the server shall refuse it and save nothing.
- **E01-REQ-16 — Changed underneath (parent R2):** IF an operation names a version that is no longer the item's current one, THEN the project's store shall change nothing and answer that item's current version and value.
- **E01-REQ-17 — Sent twice (parent R2):** WHEN an operation identifier applied within the last 24 hours arrives again from the same caller with the same request, the project's store shall answer the first result and apply nothing.
- **E01-REQ-18 — Change log (parent R27):** WHEN an operation is applied, the project's store shall append one change-log entry with the actor's account, name at the time, session or token, the time, and the values before and after.
- **E01-REQ-19 — Removed member (parent R27):** WHEN a member is removed from a project, the entries they made in it shall stay with their name.
- **E01-REQ-20 — Agents (parent R27):** WHEN a read-and-draft access token whose owner is an Editor sends a building or floor change, the project's store shall save it and mark it as made with that token.
- **E01-REQ-21 — Read-only agents (parent R27):** IF a read-only access token sends a change, THEN the server shall refuse it.
- **E01-REQ-22 — Last activity after a change (parent R26):** WHEN an operation is applied and the installation can be reached, both project lists shall show its time as the project's last activity, never moving to an earlier time.
- **E01-REQ-23 — Refused save stays (parent R2):** IF a building or floor change is refused, THEN the app shall keep the typed value on the page labelled "not saved:" with the reason.
- **E01-REQ-29 — Add a building or floor (parent R2):** WHEN an Editor adds a building with its ground floor, or a floor, the project's store shall save the addition as one operation with identifiers made by the caller.
- **E01-REQ-30 — Name or place refused (parent R2):** IF a building or floor name is not 1 to 80 characters after trimming, repeats a sibling's name ignoring letter case, or names a building that does not exist, THEN the project's store shall refuse the operation naming the field.
- **E01-REQ-31 — Undo leaves saved items (parent R2):** WHEN a person uses undo or redo, the app shall leave saved buildings and floors as the server holds them.
- **E01-REQ-32 — Where a name came from (parent R27):** The project's store shall answer each building and floor name with its source, agent when a token wrote it and member when a member last changed it.
- **E01-REQ-34 — Another account signed in (parent R26):** IF a change comes from a page showing another account than the session's, THEN the server shall refuse it and save nothing.
- **E01-REQ-35 — Wrong clock on the computer (parent R2):** WHEN the computer's clock is wrong, an Editor's change shall be saved as with a right one.
- **E01-REQ-36 — Activity not recorded (parent R26):** IF the last activity cannot be recorded after a change is saved, THEN the server shall still answer that the change was saved.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-2, INV-3, INV-4, as the epic states them.
- Must not change: Undo of everything that is not a building or a floor; the rules for tokens from story 1.19.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-13, 14, 29 | Adds and renames in project A with project B present | A keeps them after a reload and an object restart; B's records are identical; a building arrives with its ground floor or not at all | Server test; browser test |
| E01-REQ-15, 34 | A Viewer, a non-member, a wrong origin, and a page of another account | Each refused; store and log unchanged | Server test |
| E01-REQ-16 | Two renames from one version, and one operation of two items with one stale | The later is refused with the current version and value; for the pair neither changes; no log entry | Server test |
| E01-REQ-17 | The same request twice, at once and in turn; the same identifier with another body | One change, one entry, equal replies; the other body refused | Server test |
| E01-REQ-18, 19 | A change; then the member is renamed, then removed | The entry keeps the account, earlier name, session reference and values; no token or hash in it | Server test |
| E01-REQ-20, 21, 32 | Tokens of an Editor, a Viewer and an administrator with no membership; then a member renames the agent's building | Only the Editor's read-and-draft token saves, logged with the token, source agent; after the rename, source member | Server test |
| E01-REQ-22, 36 | Changes finishing out of order; an activity write that fails | The later time stays; the saved reply still arrives; the next opening corrects the lists | Server test |
| E01-REQ-23, 30 | Empty, 81-character and repeated names; an unknown building; a stale rename; access removed while the form is open | Refused by the server too; the typed value stays with "not saved:" and the reason; nothing is sent again | Server test; browser test |
| E01-REQ-31 | Move a camera, rename a floor, undo, redo | The camera moves back and forth; the floor keeps its new name | Browser test |
| E01-REQ-35 | A browser clock 1 hour fast and one 2 days slow | The change is saved | Browser test |

Verify: Two members in two browsers: one adds a building, the other reloads and sees it; a second project does not show it.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, sections Requirements and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in; section 17.4 Administration; section 17.6 Confirmed design decisions (D12)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: high. Access rules and the first shared records; a fault shows one project's data in another or loses a change.
- Extra check for a high-risk story: the change route is run against every kind of caller (no session, non-member, Viewer, Editor, administrator, each kind of token) and the store compared before and after.
