---
id: 1
tracker_id: "SCRUM-414"
type: story
title: "A project starts with a named work scope"
parent: "epic-open-a-project-as-a-member"
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03", "E01-REQ-04", "E01-REQ-05", "E01-REQ-06", "E01-REQ-07", "E01-REQ-08"]
invariants: ["INV-1", "INV-4"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: medium
---

# A project starts with a named work scope

## Description

Creating a project also names its first work scope, and people can see at a glance what stage each project is at.

**The form.** Create project, used by the projects list and by Administration, gains one field for the scope, already filled in.

**The lists.** Each project's row in both places shows the scope's name, its state and the last activity. The projects list is capped as Administration's table already is.

**The record.** The project and its scope are made in one step in the installation's records. No project store is made yet.

## Requirements

- **E01-REQ-01 — Scope asked at creation (parent R22):** WHEN a person opens the Create project form, the form shall ask for the name of the project's first work scope, filled in with "Initial design".
- **E01-REQ-02 — Scope created with the project (parent R22):** WHEN a project is created, the server shall create the named scope with it, in the state In progress, as the project's active scope.
- **E01-REQ-03 — Who started the scope (parent R22):** WHEN the first scope is created, the server shall record on it the creating account, that account's name at the time, and the time.
- **E01-REQ-04 — Scope name refused (parent R22):** IF the scope name is not 1 to 80 characters after trimming, THEN the server shall refuse the request naming the scope-name field, create no project, and the form shall show the reason.
- **E01-REQ-05 — Projects list (parent R26):** The projects list shall show for each project its active scope's name, that scope's state, and the time of the project's last activity.
- **E01-REQ-06 — Administration table (parent R26):** The Projects table in Administration shall show the same scope name, scope state and last activity for every project.
- **E01-REQ-07 — Last activity before a change (parent R26):** WHILE a project has no saved change, its last activity shall be its creation time.
- **E01-REQ-08 — Long lists (parent R26):** IF a person may open more than 2,000 projects, THEN the projects list shall show the first 2,000 in name order with a line saying that more exist.

## Invariants & Boundaries

- Binding invariants: INV-1, INV-4, as the epic states them.
- Must not change: Who may create a project, the project-name rule, and what happens after a create with no answer.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01, 02, 03 | A create with the default name, as an administrator and as an allowed standard user | One project; scope In progress and active, with the creator's id, name and time | Server test; browser test on both forms |
| E01-REQ-03 | The creator is renamed afterwards | The scope keeps the earlier name | Server test |
| E01-REQ-04 | Names of 0, 1, 80 and 81 characters, spaces only, and a character outside the basic plane | 1 and 80 accepted; the rest refused with the field named; project count unchanged | Server test; browser test for empty and 81 |
| E01-REQ-05, 06, 07 | Two projects with different scopes | Same three values in both lists; last activity equals creation | Server test; browser test |
| E01-REQ-08 | 2,001 projects | 2,000 rows in name order and the line | Server test; browser test with a mocked reply |

Verify: Create a project with the default scope name: the projects list and Administration both show "Initial design", In progress and the creation time.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-open-a-project-as-a-member/epic-open-a-project-as-a-member.md, sections Requirements and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in; section 17.4 Administration; section 17.6 Confirmed design decisions (D12)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-2, AD-5, AD-7, AD-12, AD-22)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. Shown on the first screen after signing in; a fault is visible and easily corrected.
