---
title: "Story 1.12, spec 4: Administrators' memberships in a user's detail"
type: 'feature'
created: '2026-12-06'
status: 'draft'
route: 'dispatch'
baseline_commit: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-12-administration-projects-and-members/deferred-intake.md'
---

> Builds to D-10 and D-18 (detail links) **as recommended; draft, awaiting rulings: do not build until the orchestrator marks it ready-for-dev.** Needs spec 3. Owns no criterion; supports CAP-6. Takes deferred rows I5 and I7. Kevin's decision built here: D-10; **if D-10 is ruled (b), build only the links (D-18) and the guard (I7), and drop the rows marked D-10.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A user's detail shows an administrator only "Projects: All projects", so their memberships, which decide their access after a demotion, are hidden, also on the demotion step (deferred entry 932); and the detail's focus effect can move focus behind an open dialog (deferred entry 1003).

**Approach:** The detail's memberships for an administrator and the demotion step's list (D-10), each membership a link to its project's members (D-18), and the open-modal guard in the detail's focus effect. Covers CAP-6's detail part.

## Boundaries & Constraints

**Always:**
- `UserDetail.jsx` `Memberships`: for an administrator, "Projects: All projects, as an administrator." then "Member of:" with each membership as story 1.10's item, or "Member of: no project."; for a standard user unchanged in text. Each project name a link to `projectAdminPath(id)` (D-18).
- The demotion step (`confirmRole` to standard): its existing text unchanged (`tests/users-client.test.mjs` 234 stays), then the D-10 sentence as its own paragraph, built from the detail's `projects` as read, at most ten named then "and ‹n› more".
- The focus layout effect returns without moving focus while `[aria-modal="true"]` is open, as `AdministrationPage.jsx` 227–238 does.
- `usersClient.js` `DETAIL_MESSAGES`: the new texts from `wording.md`, word for word.

**Ask First:** a change to the Users table's Projects cell (stays "All projects").

**Never:** server files; `ProjectMembers.jsx`; the Projects table.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Administrator with memberships (D-10) | an administrator added to two projects (Editor, Viewer) through the API | "Projects: All projects, as an administrator."; "Member of:" both, each a link to its members page | N/A |
| Administrator without (D-10) | an administrator with none | "Member of: no project." | N/A |
| Demotion step (D-10) | Change role to standard on each of the two | the step adds "They will keep: ‹a› (Editor), ‹b› (Viewer)." / "They are not a member of any project, so they will see none until added." | N/A |
| Standard user (D-18) | a member of one project | text unchanged; the project name is a link to its members page | N/A |
| Guard (I7) | a change's reply arrives while My account is open | focus stays in My account; it goes to the section's line once the dialog closes, or not at all, as the page's effect does | N/A |
| More than ten (unit) | `confirmRole`'s paragraph built from twelve memberships | ten named, then "and 2 more" | N/A |
| Users cell | the same administrator in the Users table | "All projects" (unchanged) | N/A |

</frozen-after-approval>

## Code Map

- `src/admin/UserDetail.jsx` `Memberships` 126–140, its focus layout effect, the role step's text; `src/admin/usersClient.js` `DETAIL_MESSAGES` 262–322 (`confirmRole` 287); `administrationAddress.js` `projectAdminPath` (import only).
- Tests: `tests/users-client.test.mjs` (the new texts; `confirmRole`'s existing assertion unchanged); `browser-tests/user-detail.spec.mjs` (the rows above; 286, which pins "Projects: All projects", changes to the new text). Administrators for these rows are fresh accounts made by the test, never the second server's own administrator.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first; then the texts, `Memberships`, the step, the guard.

**Acceptance Criteria:**
- D-10 (Kevin's): → the first three rows. D-18: → "Standard user", and the links in "Administrator with memberships". Deferred I5: → "Demotion step"; I7: → "Guard".

**Deliberate breakages:** the list built from the Users read instead of the detail read; the guard missing.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `user-detail.spec.mjs user-detail-security.spec.mjs administration.spec.mjs project-members.spec.mjs` in **one** invocation per browser project, alone on the machine. The guard is tested by opening My account and then releasing a held change reply under it (`page.route` with `route.fetch()` first, fulfilled after My account is open, inside the client's limit).

## Done looks like

The matrix passes in both projects with axe clean, and the four named files pass together.
