---
ticket: 4
title: "Story 1.15, spec 4: Projects created by standard users"
type: 'feature'
created: '2026-12-10'
status: 'done'
route: 'dispatch'
baseline_revision: '15bd21a'
story_key: '1-15-settings-installation-sign-in-and-maps'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-15-settings-installation-sign-in-and-maps/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/brownfield.md'
---

> Builds to D-7, D-8 (both Kevin's), D-11 (`project_created`). Needs spec 3. Owns criteria 8, 13. **Frozen 2026-12-10 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Only administrators can create projects, whatever the setting says.

**Approach:** `projectCreate` becomes person only with one gate rule reading the setting; a standard creator becomes Editor in the same step; the list's `canCreate` and the entry's mark follow.

## Boundaries & Constraints

**Always:**
- `shared/routes.ts`: `projectCreate` class `personOnly` (still `bindsAccount`, `countsAsUse: true`), summary from `wording.md`; the comment naming story 1.15 updated.
- `gate.ts`: one exported function `mayCreateProject(role, standardUsersCreate)`; in `decide`, for route `projectCreate` only, a standard account while `SettingsStore.standardUsersCreate()` is false → `administrator_only`, after the account-binding check (the gate holds the settings store since spec 3).
- `projectStore.ts`: `canCreate` from `mayCreateProject` in the list's step; in `createProject`'s step, for a standard creator, a `project_members` row through a new `MembershipStore.addCreator(projectId, actor, at)` (editor, version 1, added by the creator at the deciding time) that writes no activity entry and makes none of `addMember`'s checks; the `project_created` entry marked `viaAdministration` when the creator is an administrator, with `creatorMadeEditor: true` for a standard creator; `shared/activity.ts` gains that detail flag and its words.
- `src/projects/ProjectsPage.jsx`, `CreateProjectForm.jsx` and `projectsClient.js`: the lines of `wording.md`'s "Projects list"; Create project shown from `canCreate`; the empty-list text chosen by the account's role (154's role effect stops setting `canCreate` from the role and reads the list instead; 239 picks by role); after a create refused `administrator_only`, the session read runs as now, and when it still answers a standard user the form shows the new line and the list is read again (so `canCreate` is current), while a demoted administrator keeps story 1.9's D-10 behaviour.
- Tests first: `server-tests/project-creation-setting.test.ts`; `tests/activity-describe.test.mjs` (the `project_created` variant); `browser-tests/projects-standard-create.spec.mjs`, which turns the setting on through the API and puts it back in `afterEach` (D-19), ending with a check that it is off; `route-classes.test.ts`, `activity-administration.test.ts` and the older project tests updated only where `brownfield.md` says.

**Ask First:** a rate limit; a new refusal code.

**Never:** an access check for creation in the store; a membership row for an administrator's creation; a `member_added` entry for the creator; a change to member routes' classes; leaving the setting on after a browser test.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Off (default) | a standard user's list; a standard user's create | `canCreate: false`; create refused, nothing written, no entry | administrator_only |
| On (criterion 8) | the setting on; a standard user's list; their create | `canCreate: true`; project created; an Editor row for them; the list answers it with role `editor`; exactly one entry, "Project: ‹name›. The creator became its Editor.", without the Administrative change mark | N/A |
| Empty list | the setting on; a standard user with no project | "No projects yet. Create one, or ask an administrator to add you to a project." and Create project | N/A |
| Cannot add members (criterion 8) | that creator adds a member to their project | refused | administrator_only |
| Editor works | that creator reads their project | admitted as Editor | N/A |
| Administrator | an administrator creates, setting off or on | created; no membership row; entry marked Administrative change | N/A |
| Turned off (criterion 13) | the setting on; two projects created by standard users with members added by an administrator; the setting turned off | every project, Editor row and member unchanged; the creators still open their projects as Editor; a new create refused | administrator_only |
| Turned off meanwhile | the list read with the setting on; the setting turned off; the create sent | refused; the page's form shows "Not created: only an administrator can create projects on this installation now." | administrator_only |
| Demoted | an administrator demoted while the setting is on | can still create, as a standard user (Deferred I15) | N/A |
| Token | (story 1.19) | person only: tokens refused when 1.19 builds them | N/A |
| Browser (criterion 8) | an administrator turns the setting on through the API; a standard user opens the projects list | sees Create project, creates one, opens it; axe on the list unchanged; the setting put back afterwards | N/A |
| Browser, turned off meanwhile | the list shown with Create project; the setting turned off through the API; the user creates | the new line; Create project gone after the list's re-read | N/A |

</frozen-after-approval>

## Code Map

- `shared/routes.ts` 772–787; `gate.ts` 147–190; `projectStore.ts` 101–124, 172–219; `membershipStore.ts` 50–60, 145–174 (`addMember`, which writes `member_added`: not reused); `src/projects/ProjectsPage.jsx` 45, 150–156, 239, 272; `CreateProjectForm.jsx` 70–80; `projectsClient.js` 105–110; `server-tests/project-routes.test.ts`, `project-store.test.ts`, `activity-administration.test.ts`, `route-classes.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] The class; the gate rule; `canCreate`; the Editor row; the entry; the page lines.

**Acceptance Criteria:**
- Criterion 8: "On", "Cannot add members", "Editor works", "Browser". Criterion 13: "Turned off".
- Deferred I1, I12, I14, I15, I17.

**Deliberate breakages:** the rule checked in the store instead of the gate; no Editor row; the mark from the route's class.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; `npx playwright test --config browser-tests/playwright.config.mjs projects-standard-create projects membership admin-projects` in each project.

## Done looks like

The matrix passes, in Chromium and WebKit iPhone for the browser row; the route sweeps list `projectCreate` as person only.

## Review Triage Log

Review of 2026-12-11 against `420e2df` (the story branch where this build started; the frontmatter's `15bd21a` would include specs 1 to 3), the spec file left out of the diff. Three layers, each a subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (B, 12 findings), Edge Case Hunter (E, 5), Verification Gap (V, no gap, no other finding).

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 / E2 | "Not created: only an administrator can create projects on this installation now." is unmounted with the form as soon as the list re-read answers `canCreate: false` (the existing rule closes the form when Create project goes); the browser test holds the list read to see it | medium | real: `ProjectsPage.jsx`'s close-on-`canCreate`-false effect unmounts `CreateProjectForm` and its alert; the frozen block says both "the form shows the new line" and "the list is read again", and `wording.md` calls it "the form's status" while Create project goes. Keeping the line visible needs a choice of where it lives (the page's status, or the form kept open) that the frozen intent does not make; a demoted administrator's line behaves the same today | **intent_gap, raised, not decided**: built literally to the frozen text; left for Kevin or the orchestrator to rule (see the build report). Code not reverted: it meets the frozen text as written |
| B2 / E4 / E5 | After a demotion Create project (and the empty text's pairing) follows the role only once the list re-read answers; if that read fails the button stays | low | real but spec-directed: the frozen block says the role effect "stops setting `canCreate` from the role and reads the list instead"; a create then is refused by the gate as before | rejected: as the spec directs; the server refuses |
| B3 | The list's `canCreate` tests `admitted.role`, while `createProject` uses `seesAllProjects` and the gate's doc says stores scope by `seesAllProjects` | low | real inconsistency of style only: the frozen block names `mayCreateProject(role, standardUsersCreate)` for `canCreate`; the access-check sweep passes; `role` and `seesAllProjects` are set from the same row in the same step | rejected: spec-named signature, no caller diverges |
| B4 / E1 | A standard user's refusal whose session read answers nothing (unconfirmed or superseded) shows the generic `administrator_only` line and does not re-read the list | low | real, rare: `readConfirmed` answers null only when superseded or the page is gone; the generic line is still true and the next list read corrects the button | rejected: unlikely in everyday use and the fix adds a branch |
| B5 / E3 | `onAccountChanged`, now awaited inside `try`, could reject and skip the outcome handling | false | `readConfirmed` calls `readSession`, which maps every failure to `{ kind: 'unknown' }` (`src/admin/setupState.js` 120) and never throws; `accountChanged` has no other await | rejected |
| B6 | The gate's creation rule is keyed on the route id `projectCreate`; a later creating route could miss it | low | speculative: no other creating route exists; the frozen block says "for route `projectCreate` only" | rejected |
| B7 | "Off (default)" checks only that the gate refused, not with which code | low | real: `decided(...).ok` false would pass on any refusal | **patched**: asserts `{ ok: false, code: "administrator_only" }` |
| B8 | Missing coverage: the creator's row in the members read, client unit tests of the form's branches, role-change browser tests, Administration's form unchanged | low | V traced the role-change paths to `account-state.spec.mjs` 254, 327, 388, 471 and the empty texts to `projects.spec.mjs` 265, 734 and the new file; `admin-projects.spec.mjs` ran in both projects; the members read reads the same row the gate reads | rejected: covered elsewhere or no new behaviour |
| B9 | The browser file's `setCreation` takes a `values` parameter never passed | low | real: dead code | **patched**: parameter removed |
| B10 | `project_created`'s `{}` detail is still accepted though new code never writes it | low | true, harmless: older entries (story 1.14) were written with `{}` and must still read | rejected |
| B11 | The spec file is missing from the diff | false | left out on purpose (the review reads the code; the claims go to E alone) | rejected |
| B12 | The demotion test demotes by SQL, not the role route | low | the rule reads the role in the deciding step from the same row the route writes; the route's own effects are story 1.9's and tested there | rejected |

**Ruling on B1 / E2** (Claude, accepted on Kevin's instruction, 2026-12-11; Kevin may overrule): keep the frozen text and add option (a). The form still shows the line as now. When the list re-read answers `canCreate: false` and the form closes for that reason, the page's own status line (the `projects-status` live region that carries "Project created.") shows the same `creationOff` line, word for word, so it stays readable and is announced. No new wording, no dismiss control, and the line clears as the status line already clears. Focus goes where it goes today when Create project disappears with the form open. The demoted administrator's message (story 1.9's D-10) and Administration's Projects table are unchanged. **Applied** in a second commit (`ProjectsPage.jsx`; the browser test "Turned off meanwhile" now finds the line in the status line after the form has gone, without holding the list request).

## Build Record

Built 2026-12-11 by `bmad-build` on branch `claude/story-1-15-build-4-8e3691`, from `story/1.15` = `420e2df`. Code by the step-03 implementation subagent (Opus 5.5), which also applied the two review patches; the build session read the diff against this spec and its matrix and ran the final checks.
- Tests first: `server-tests/project-creation-setting.test.ts` (9 tests), 7 of 9 failing before the build; `browser-tests/projects-standard-create.spec.mjs` (3 tests); `tests/activity-describe.test.mjs` (the variant and the schema).
- Deliberate breakages (run by the subagent, each restored): the rule checked in the store instead of the gate (the "Off" test and 7 access-check sweep tests fail); no Editor row (4 fail); the mark from the route's class (3 fail).
- Outside the Code Map: `src/main.jsx`'s `accountChanged` now resolves to the signed-in session it applied, or null, so the form can tell whether the session read "still answers a standard user"; other callers ignore it. `Installation.ts` passes the membership and settings stores to the project store.
- Checks after the review patches: `npm run typecheck` clean; `npm test` 1,049 passed; `npm run test:server` 86 files, 1,441 passed; `npm run build` passed; browser `projects-standard-create`, `projects`, `membership`, `admin-projects`: Chromium 59 passed, WebKit iPhone 59 passed.
- Open (B1 / E2, raised, not decided): the "Not created: only an administrator …" line goes with the form as soon as the list re-read closes it.
- Second commit (the ruling on B1 / E2): `ProjectsPage.jsx` repeats the line in the page's status line when the list re-read closes the form; the flag is cleared by a read that answers `canCreate: true`, by opening and by cancelling the form (review: one subagent on `opus` at medium effort, no blocking finding; its stale-flag point patched that way). Checks: `npm run typecheck` clean; `npm test` 1,049 passed; `npm run build` passed; the four browser files, Chromium 59 passed, WebKit iPhone 59 passed. The server suite was not rerun (no server or shared file changed).
