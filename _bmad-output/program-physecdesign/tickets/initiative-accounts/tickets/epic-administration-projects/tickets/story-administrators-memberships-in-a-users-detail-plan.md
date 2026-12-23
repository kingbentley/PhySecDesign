---
ticket: 4
title: "Story 1.12, spec 4: Administrators' memberships in a user's detail"
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'dispatch'
baseline_revision: '8ea67c1'
story_key: '1-12-administration-projects-and-members'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/deferred-intake.md'
---

> Builds to D-10 and D-18 (detail links) as ruled. **Frozen 2026-12-06 on the rulings (all option (a)); ready for `bmad-build`.** Needs spec 3b. Owns no criterion; supports CAP-6. Takes deferred rows I5 and I7. Kevin's decision built here: D-10 (Kevin, 2026-12-06, "Accept both"), built in full.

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
- [x] Tests first; then the texts, `Memberships`, the step, the guard.

**Acceptance Criteria:**
- D-10 (Kevin's): → the first three rows. D-18: → "Standard user", and the links in "Administrator with memberships". Deferred I5: → "Demotion step"; I7: → "Guard".

**Deliberate breakages:** the list built from the Users read instead of the detail read; the guard missing.

## Verification

`npm run typecheck`, `npm test`, `npm run build` (no server change, so no `npm run test:server`); then `user-detail.spec.mjs user-detail-security.spec.mjs administration.spec.mjs project-members.spec.mjs` in **one** invocation per browser project, alone on the machine. The guard is tested by opening My account and then releasing a held change reply under it (`page.route` with `route.fetch()` first, fulfilled after My account is open, inside the client's limit).

## Done looks like

The matrix passes in both projects with axe clean, and the four named files pass together.

## Review Triage Log

Review of 2026-12-07: three layers, each a subagent on Opus (`opus`) at medium effort (Kevin's explicit instruction): Blind Hunter (9 findings, floor 5 from a 21.4 kB diff), Edge Case Hunter (none), Verification Gap (1 gap). The diff was taken from `9766d8d` (the tip of `story/1.12` this worktree was cut from) over `site-studio/`, not from the frontmatter's `baseline_commit` `8ea67c1`, which predates spec 1 and was kept as the workflow requires. Every finding has one row. B = Blind Hunter, V = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| V1 | The Guard test does not show the request is dropped: after Escape nothing re-renders `UserDetail`, so a guard that skips but keeps the request would pass | medium | Gap, pre-verified: closing My account changes only `AccountMenu`'s state | patch: after Escape the test types in the Name field (a render) and checks focus stays there, not on the status line; confirmed by breakage A (Build Record) |
| B1 | `keptText` keeps its own copy of the role labels instead of `DETAIL_MESSAGES.memberRoles` | low | True: two sources for the same words; a direct correction | patch: it reads `DETAIL_MESSAGES.memberRoles` at call time |
| B2 | "Name saved." landing under an open dialog may not be announced, and focus does not go to it when the dialog closes | low | True, but the frozen Guard row allows "or not at all, as the page's effect does", and `AdministrationPage.jsx` 248–259 drops its request the same way; the line stays visible after the dialog closes | rejected (as the intent rules) |
| B3 | The Guard test checks focus straight after Escape with no wait, and names no expected target | medium | Same root cause as V1 | patch (as V1) |
| B4 | "and ‹n› more" is tested only in units; self-demotion with the kept paragraph is untested | low | The matrix places "More than ten" in units by design. Self-demotion: the step draws `kept` then `self`, each its own paragraph; no wrong outcome was shown, and the existing self-demotion tests passed with the new paragraph present | rejected (as specified; no defect named) |
| B5 | axe runs only in the first new test | low | True for the no-membership step and the standard user's links; a direct addition | patch: `expectAccessible` with the no-membership step open and on the standard user's detail |
| B6 | Comments cite "deferred entries 932, 1003" in one place and "rows I5, I7" in another | low | True; a direct correction | patch: both schemes written together |
| B7 | The "Open" test and the no-membership test select `.user-detail-projects p` (descendants) while the others use `:scope > p` | low | True; a direct correction | patch: `:scope > p` in both |
| B8 | `confirmRole` silently omits the kept paragraph when no array is passed | false | The only caller passes `person.projects`, which the detail read's schema always answers as an array; the optional third argument keeps `confirmRole`'s existing two-argument assertion (`tests/users-client.test.mjs` 234) unchanged, as the spec requires | rejected |
| B9 | The spec file's change is not in the reviewed diff | false | The diff was cut to `site-studio/` on purpose; the records are written after review | rejected |

No intent_gap, bad_spec or defer entry, so no loopback.

## Build Record

Built 2026-12-07 with `bmad-build` (story 1.12 build spec 4, the last of the story's five). The implementation was done by an Opus subagent from this spec, and the patch findings above were applied by the same subagent. Code commit `acf6796`; no server or `shared/` file, `administration.css` or `administrationAddress.js` changed.

- **Matrix:** "Administrator with memberships" (the two lines, both items, each link's address, following a link to the members page, the demotion paragraph with nothing sent, and "Users cell": the Users row still says "All projects"; axe on the detail and on the step), "Administrator without" and its "Demotion step" sentence (axe with the step open), "Standard user" (axe), and "Guard" are tests in `browser-tests/user-detail.spec.mjs`; "Open: …" (line 286) now expects the administrator's two lines. "More than ten" is a unit test in `tests/users-client.test.mjs`, with four more for the texts, two memberships, none, and no paragraph on a promotion. `confirmRole`'s existing assertion is unchanged.
- **Decision, Claude's:** the kept paragraph sits after the step's existing text and before the self-demotion sentence, when that is shown.
- **Decision, Claude's:** past ten the paragraph reads "…, ‹tenth› (‹role›) and ‹n› more." with no comma before "and", following `wording.md`'s "then \"and ‹n› more\"".
- **Decision, Claude's:** `confirmRole` takes the memberships as an optional third argument and adds `kept` only when given them, so its two-argument use and test stay as they were.
- **Decision, Claude's:** the membership links take the app's default link style; no `administration.css` rule was needed (axe clean in both browsers).
- **Checks on the final tree (in `site-studio/`, one at a time):** `npm run typecheck` clean; `npm test` 665 of 665 passed; `npm run build` succeeded (the existing chunk-size warning only). The four files (`user-detail`, `user-detail-security`, `administration`, `project-members`) in one invocation per browser project: WebKit iPhone 111 passed (11.7 min). Chromium's first run on the final tree had one failure, `user-detail-security.spec.mjs` "The panel goes with its link: …": its Issue a reset link got no answer from the local server ("Not saved: there was no answer from the server. …"), before any part this spec changed was used; the rerun of the four files passed 111 (14.2 min). The same file passed in the Chromium run before review (111 passed). It is reported as a possible flake, like `users-invite.spec.mjs` "Menu, Open, Escape" in spec 3b. Playwright output went to the session scratchpad, outside the repository.
- **Deliberate breakages, tried by hand (Chromium, each alone after a build, then restored):** A, the guard keeping its request (no `focusAfter.current = null`): "Guard" fails (the Name field loses focus to the status line after My account closes). B, the guard missing: "Guard" fails ("focus stays in My account"). C, the kept list from the Users read (`usersEntry?.projects`, which carries only a count): "Administrator with memberships" fails (no kept paragraph).
- **Deferred rows:** I5 (entry 932) and I7 (entry 1003, now for `UserDetail.jsx` too) are done; dated "built" lines are in `deferred-work.md`.
- **Not done here, by the orchestrator's brief:** `sprint-status.yaml` was not synced (the workflow's in-progress and review syncs were skipped). The Users table's Projects cell is unchanged (Ask First).
