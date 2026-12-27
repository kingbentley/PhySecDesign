---
tracker_id: "SCRUM-25"
type: epic
title: "Story 2.1: Open a project as a member and work in it together"
parent: "initiative-shared-project"
covers: ["R2", "R22", "R26", "R27"]
sources: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4"]
refined: true
risk: high
status: done
---

# Story 2.1: Open a project as a member and work in it together

## Description

As a designer (an Editor), I want to open a project I belong to and have its records held on the server, so that my colleagues and I work on one copy.

## Outcome

My colleagues and I work on one copy.

## Invariants

- **INV-1 — One gate:** The server shall decide every project request at the access gate and take the actor from it, never from the request.
- **INV-2 — One store per project:** Each project's records shall live in that project's own store, reached only for the project the gate decided on.
- **INV-3 — Whole or nothing:** Each operation shall apply all of its changes and its log entry in one step, or none of them.
- **INV-4 — Own origin:** Every changing request made with a session shall be refused unless it comes from the app's own origin with the app's header.

## Requirements

- **E01-REQ-01 — Scope asked at creation (parent R22):** WHEN a person opens the Create project form, the form shall ask for the name of the project's first work scope, filled in with "Initial design".
- **E01-REQ-02 — Scope created with the project (parent R22):** WHEN a project is created, the server shall create the named scope with it, in the state In progress, as the project's active scope.
- **E01-REQ-03 — Who started the scope (parent R22):** WHEN the first scope is created, the server shall record on it the creating account, that account's name at the time, and the time.
- **E01-REQ-04 — Scope name refused (parent R22):** IF the scope name is not 1 to 80 characters after trimming, THEN the server shall refuse the request naming the scope-name field, create no project, and the form shall show the reason.
- **E01-REQ-05 — Projects list (parent R26):** The projects list shall show for each project its active scope's name, that scope's state, and the time of the project's last activity.
- **E01-REQ-06 — Administration table (parent R26):** The Projects table in Administration shall show the same scope name, scope state and last activity for every project.
- **E01-REQ-07 — Last activity before a change (parent R26):** WHILE a project has no saved change, its last activity shall be its creation time.
- **E01-REQ-08 — Long lists (parent R26):** IF a person may open more than 2,000 projects, THEN the projects list shall show the first 2,000 in name order with a line saying that more exist.
- **E01-REQ-09 — Open from the project's store (parent R2):** WHEN a member opens a project, the app shall show the buildings, floors and scope read from that project's own store.
- **E01-REQ-10 — What a new project holds (parent R2):** WHEN a project's store receives its first admitted request of any kind, it shall fill itself once with the first scope, a building "Building A" and its floor "Ground floor", with no change-log entry.
- **E01-REQ-11 — Non-member (parent R26):** IF a signed-in standard user who is not a member requests a project, its address typed included, THEN the server shall answer that the project was not found.
- **E01-REQ-12 — Administrator (parent R26):** WHEN an administrator opens a project they were never added to, the server shall let them read and change it as an Editor.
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
- **E01-REQ-24 — Unsaved kinds are named (parent R2):** WHILE only buildings and floors are saved, an open project shall state that other changes are not saved and are lost when the page closes.
- **E01-REQ-25 — No whole-project replacement (parent R2):** The app shall say that named revisions, review and opening a project file are not available yet in a shared project.
- **E01-REQ-26 — Browser draft (parent R2):** The app shall not show the project data an earlier build kept in the browser in a shared project.
- **E01-REQ-27 — View only (parent R26):** WHILE a Viewer has a project open, the app shall show "View only" in the header with every editing control removed.
- **E01-REQ-28 — Restore (parent R22):** WHEN a revision is restored, the project's work scopes shall stay unchanged.
- **E01-REQ-29 — Add a building or floor (parent R2):** WHEN an Editor adds a building with its ground floor, or a floor, the project's store shall save the addition as one operation with identifiers made by the caller.
- **E01-REQ-30 — Name or place refused (parent R2):** IF a building or floor name is not 1 to 80 characters after trimming, repeats a sibling's name ignoring letter case, or names a building that does not exist, THEN the project's store shall refuse the operation naming the field.
- **E01-REQ-31 — Undo leaves saved items (parent R2):** WHEN a person uses undo or redo, the app shall leave saved buildings and floors as the server holds them.
- **E01-REQ-32 — Where a name came from (parent R27):** The project's store shall answer each building and floor name with its source, agent when a token wrote it and member when a member last changed it.
- **E01-REQ-33 — Controls not offered (parent R2):** The app shall not offer deleting a floor or renaming the project in a shared project.
- **E01-REQ-34 — Another account signed in (parent R26):** IF a change comes from a page showing another account than the session's, THEN the server shall refuse it and save nothing.
- **E01-REQ-35 — Wrong clock on the computer (parent R2):** WHEN the computer's clock is wrong, an Editor's change shall be saved as with a right one.
- **E01-REQ-36 — Activity not recorded (parent R26):** IF the last activity cannot be recorded after a change is saved, THEN the server shall still answer that the change was saved.

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | A project starts with a named work scope, and both lists show it | E01-REQ-01 to 08 | INV-1, INV-4 |
| 2 | Members open one shared copy | E01-REQ-09 to 12, 24 to 26, 28, 33 | INV-1, INV-2 |
| 3 | Editors save buildings and floors for everyone | E01-REQ-13 to 23, 29 to 32, 34 to 36 | INV-1 to INV-4 |
| 4 | A Viewer sees the project with nothing to edit | E01-REQ-27 | INV-1 |

## Source criteria

As a designer (an Editor), I want to open a project I belong to and have its records held on the server, so that my colleagues and I work on one copy.

Covers: FR-2, FR-45 (first work scope), FR-68 (project list), FR-69, AD-2, AD-5. Screens: S-28, S-31.

**Core behaviour**
- A member who opens a project sees it loaded from that project's own store.
- Creating a project asks for the name of its first work scope, with "Initial design" filled in as the default.
- The project is created with that scope, in the state In progress, as its active scope.
- The first scope records the account that created it and the time.
- The project list shows, for each project, its active scope's name and state and the time of its last activity.
- The Projects table in Administration (story 1.12) shows the same scope name, scope state and last activity for every project.
- A Viewer opens and reads the project with editing controls removed and a "View only" mark in the header.
- An administrator opens a project they were never added to and can edit it.
**Refusals and edge cases**
- A signed-in standard user who is not a member cannot open the project, including by typing its address.
- Two projects share no records: a change saved in one never appears in the other.
- A change request sent to the project as a Viewer is refused by the server.
- A scope name that is empty or too long is refused with the reason, and no project is created.
**Limits and values**
- A scope name has 1 to 80 characters. (CB-01 · value)
- For a project with no saved change yet, the last activity is its creation.
**Access and restore**
- A revision restore leaves the project's work scopes unchanged.

Notes: Left to later stories: scope categories (story 6.10); later scopes and reopening (story 6.15); the attention count on the project list (story 5.18); the "View only" mark in the project frame (story 3.1); refusal of a non-member's request for a project file (story 2.9).

## Done when

- Two browsers signed in as different members open one project and each shows the building the other added, after a reload.
- A second project shows none of it, and a non-member gets "Project not found" at its address.
- A Viewer opens the project with "View only" and no editing control, and a change sent as that Viewer is refused by the server.
- Create project makes a project whose scope, state and last activity read the same in the projects list and in Administration, and a refused scope name makes none.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds.

## Boundaries

- Non-goal: saving devices, routes, obstructions, zones, notes, plans, analysis settings or capacity inputs, and the Saving, Saved and Unsaved states (story 2.2).
- Non-goal: keeping edits through a lost connection or ended session (2.3), showing others' changes without a reload (2.4), resolving a conflict (2.5), deleting buildings or floors (2.6), plan files (2.9), undo of saved changes (2.18).
- Non-goal: scope categories (6.10), later scopes and reopening (6.15), the attention count (5.18), the project frame (3.1).
- Must not change: the package with no server (Sites) keeps its browser draft and every control.

## References


- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R2, R22, R26, R27
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.1: Open a project as a member and work in it together"
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in; section 17.4 Administration; section 17.1 What changes in the screens already designed
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-2, AD-5, AD-7, AD-12, AD-22
- deferred — _bmad-output/program-physecdesign/deferred-work.md, sections "Deferred from: story 1.12 spec", "Deferred from: story 1.12 whole-story review", "Deferred from: story 1.19 spec"

## Notes

- Decision: 2026-12-23, inception held on the settled path. PRD 1.4, UX 0.6 (S-28, S-31, D12) and architecture 3.5 (AD-2, AD-5, AD-7, AD-12) settle what users see, the rules and the refusals, so no epic PRD, epic UX or epic architecture was written (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, built before story 12.1 on the product owner's request for this story alone. The change proposal of 2026-12-23 put 12.1 first, and says project saves are not affected by the fault it fixes, so there is no prerequisite.
- Decision: 2026-12-23, four stories in one lane, one pull request. Opening is separate from saving because each can be verified alone, and the review of the first draft found them too large together (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, this story builds the whole operation path of AD-5 and carries buildings and floors through it. Every other kind of item is story 2.2's. Saving the project as one blob now was rejected as work 2.2 would throw away (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the installation holds each project's scope name, state and last activity for the lists, written with the project in one step, so a refused name leaves no project. The project's store holds the scope record itself, under the same identifier, and fills itself from the installation's on its first admitted request, whoever makes it. Filling does not change last activity. The lists never call each project's store (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, last activity is written to the installation after the change is saved, keeping the later of the two times. If that write fails the change stands, the failure is logged without personal data, and the next change or opening corrects it. So an opening, a Viewer's included, may write that one time (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the project's store trusts the gate's decision passed in the same request and does not ask again before writing, as AD-12 step 4 says. A removal takes effect on the next request (FR-68). The comment in the gate that asks for one synchronous step is corrected (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, `operationId` is required from sessions as it is from tokens (AD-5; story 2.2 retries with it). The page makes its time from the server's clock, learned when the project is read, because an identifier over 5 minutes ahead or 24 hours old is refused (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, if the server's clock steps back after a result was removed, a repeat is refused by its base version or its existing identifier, not applied twice. The person may then see "not saved" for a change that was saved; accepted as rare. Once deletion exists this no longer holds for an addition, so stories 2.2 and 2.6 must keep the identifiers of deleted items (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the "Testing only" notice stays, reworded, until story 2.2 saves everything, because data is no longer in the browser but most edits are not yet saved (CA-49 ended it at this story) (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, "not available yet" for named revisions and review moves here from story 2.2 (CB-03), with opening a project file, since each replaces the whole project and would make the page disagree with the server. Cost entry stays with story 2.2. E01-REQ-28 is therefore met by construction until story 4.2 builds restore (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, a building or floor change is not in the page's undo history until story 2.18, and undo of anything else leaves saved buildings and floors alone. Deleting a floor is not offered until story 2.6 guards it (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the project's name shown is the installation's; the prototype's rename control is not offered in a shared project (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, an earlier browser draft is left where it is and is still cleared when another account signs in; it is not imported. Story 2.20 imports a project file (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the server refuses two buildings of one name in a project, or two floors of one name in a building, as the prototype's form does, ignoring letter case (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, a change from a session names the account the page shows, and the gate refuses it when the session is another account's, as other pages' changes already do. Without it, a second tab signed in as someone else could put a save under the wrong name. A token's change names no account (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the log names a session by a random reference stored with the session, never by its token or a hash of it (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, an edit that is not a building or floor is lost on reload until story 2.2, where the prototype kept it in the browser. Accepted for a testing build: data only in one browser contradicts FR-21. Export project file stays for Editors, so work can be kept; story 2.20 imports it (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, a Viewer keeps the design report and the schedule and materials exports, and does not get the project file export, which UX 17.1 counts as a backup (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, story 4.2 must test that restoring a revision leaves work scopes unchanged; nothing can restore one yet (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, wording, for the product owner to change at will: field "First work scope", hint "1 to 80 characters. You can add later scopes when this one is closed."; errors "Enter a name for the first work scope." and "Use 80 characters or fewer."; row "Initial design · In progress" and "Last activity ‹date and time›"; notice "Testing only. This build saves only buildings and floors. Other changes are lost when you close the page. Do not use it for real project data."; stale change "not saved: someone else changed this. Reload the page to see the latest."; access lost "not saved: access changed" (story 2.3's words); other account "not saved: another account is signed in in this browser"; repeated name, the prototype's two sentences; "Not available yet in a shared project." (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, records are created under data format 1; development installations are re-created, with no conversion (standing rule 8) (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the reference beside a building's or floor's name is the account or token identifier it came from (AD-22), and everyone who can open the project can read it, Viewers and tokens included. It is a random identifier with no name or email. Hiding it would make the same field differ by role (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, version 6 story 4.2 also brings back the browser check that restoring a revision leaves the account menu showing the name (V-13); a shared project has no restore to test until then (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, Cancel never writes: a save that got no answer and was then cancelled is looked for in the project, never sent again (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-23, the open workspace takes the caller's role from every later read of the project the page already makes, in both directions, and leaves the design on the page as it is. The page makes no new reads for this; a role changed while nothing is read shows at the next read or refused save. Live changes of access are version 6 story 2.3's (Claude, accepted on the product owner's instruction, 2026-12-23).
- Decision: 2026-12-24, a person removed from a project they have open keeps what is on the page, which becomes view-only at its next read or refused save, as for a Viewer. The rest is version 6 story 2.3's (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, every control in the workspace is listed in `site-studio/browser-tests/editing-controls.mjs` as one that edits or one that stays for a Viewer. Version 6 story 2.2 and later stories add theirs there (Claude, accepted on the product owner's instruction, 2026-12-24).
- Decision: 2026-12-24, wording, for the product owner to change at will: mark "View only"; "You can no longer edit this project."; a Viewer's notice "This build saves only buildings and floors. Nothing else is kept when a page closes. Do not use it for real project data."; an unanswered save with no form left "not saved: the server did not answer, so this may have been saved. Reload the page to check." The rest is in story 4's result file (Claude, accepted on the product owner's instruction, 2026-12-24).
- Closure check: 2026-12-24, by the orchestrator as Sofia, against the result files and tests, not by a separate agent. All four stories are done, `tickets.py trace` is clean, and each of the 36 requirements, the four invariants and the lines of "Done when" has test evidence. E01-REQ-28 is met by construction: nothing can restore a revision yet. What was not verified is in the retrospective. The product owner confirmed the epic done on 2026-12-24, after pull request 43 was merged into `develop` (`0815044`).
- Decision: 2026-12-24, pull request 43, review round 1. CodeRabbit's six findings: four fixed (the self-hosted instructions, an ended session found while asking for the server's time, advice cut from an item's name, the shared alert for a refused name). Declined: the shared `Field` for the scope name, since it would move the hint and `ui-field` classes are already used; and an unavailable last activity on Administration's fallback row, since it is the approximation the creation date already has and the next read replaces it. Codacy's nine: one fixed, eight "object injection" reports read as false, as no unchecked key from a request is used (Claude, accepted on the product owner's instruction, 2026-12-24).
