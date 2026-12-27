---
ticket: 4
title: "Story 1.9, spec 4: The page after deactivation or a role change"
type: 'feature'
created: '2026-12-02'
status: 'done'
route: 'dispatch'
baseline_revision: '3e7614b'
story_key: '1-9-installation-roles-deactivation-and-the-last-administrator'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/brownfield.md'
---

> Builds to D-10 as ruled on 2026-12-02 (and shows D-6's page). Uses specs 1 and 2's routes; built after spec 3 by order. Owns no criterion; supports criterion 3. Takes deferred rows A1 and A5.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A deactivated person's open page shows a generic refusal instead of the session-ended dialog, a demoted administrator's page keeps administrator controls until a re-read, and the invite panel is left in a broken state when the role drops (story 1.4's deferred entry, with story 1.7's addition).

**Approach:** Map `access_changed` like `not_signed_in` in the five clients; bring a session read on `administrator_only` from the invite and the project create; make the menu, the invite panel and "Create project" follow the role; browser tests. Covers CAP-6.

## Boundaries & Constraints

**Always:**
- In `src/sessionUse.js`, `src/account/accountClient.js`, `src/account/twoStepClient.js`, `src/admin/invitationClient.js`, and `src/projects/projectsClient.js` (the list read, the create, and `recordOutcome` for the project read): `access_changed` (403) maps to the signed-out kind, so `readAfterRefusal` decides. A comment beside `recordOutcome` says a project-change client must not copy this mapping (there `access_changed` means a Viewer refused; standing rule 11).
- `src/main.jsx` `readAfterRefusal`: when the session read cannot be checked, the form shows the original refusal's own message (`access_changed`'s for a deactivation), not `not_signed_in`'s. Nothing else in it changes.
- `administrator_only` from the invite or the project create brings the same session read, so the role is re-read at once.
- `src/AccountMenu.jsx`: when `isAdministrator` turns false with the invite panel open, the panel closes, focus returns to the account menu button and its state is dropped, unless it shows a just-made link, which stays until the person closes it; a reply arriving after the panel closed is ignored; when it turns true, "Invite a person" appears without a reload. The projects list's "Create project" control follows the role the same way.
- No new text (`wording.md`). Browser tests in Chromium and WebKit iPhone; axe on any dialog shown; real accounts only on `signInServers(project)[1]`; deactivation and role changes made through the routes from the test, as an administrator.

**Ask First:** any new text; any other change to `readAfterRefusal`.

**Never:** server files; `browser-tests/playwright.config.mjs`, `serve.mjs`; the whole browser suite locally.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Deactivated, acts | E's page open; administrator deactivates E; E opens My account or saves a name | session-ended dialog | N/A |
| Deactivated, signs in again | from the dialog, right password | sign-in page shows `signin_failed`'s message | N/A |
| Self-deactivated | administrator A (B active) deactivates A from a test call; A acts on the page | session-ended dialog; sign-in shows `signin_failed`'s message | N/A |
| Unchecked read | deactivated E acts while the session read fails | the form shows `access_changed`'s message | N/A |
| Demoted, re-read | administrator B's page open; demoted; tab hidden and shown | "Invite a person" and "Create project" gone, no reload | N/A |
| Demoted, acts first | B demoted; B sends an invite from the open panel | refused; session read; panel closes, focus on the menu button | N/A |
| Demoted with link shown | B's panel shows a just-made link; demoted; re-read | panel stays until B closes it; then no "Invite a person" | N/A |
| Promoted | standard S's page; promoted; re-read | "Invite a person" and "Create project" shown | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/main.jsx` `readAfterRefusal` (around 740) and `sessionLost` (around 783): the unchecked path returns `REFUSALS.not_signed_in.message` twice. Change only that: it answers a sentinel, and `sessionLost(message)` gives each caller its own refusal's message in its place (`not_signed_in`'s when none is given), so refusals sharing one read each keep their own. `accountChanged` (around 711) is the plain session read that applies a changed role; it is what `administrator_only` brings (as the create's `account_changed` already does, E11).
- The five clients, `signedOut` outcome gains `message` (the refusal's own, as the client words other refusals: `REFUSALS[code].message`, or `refusalMessage(error)` in the projects client), for `not_signed_in` and `access_changed` alike: `src/sessionUse.js` `useOutcome` (43; 403 `access_changed` → `'signedOut'`), `src/account/accountClient.js` `accountOutcome` (159), `changeRefusal` (177), `src/account/twoStepClient.js` `stateOutcome` (129), `refusalOutcome` (151), `src/admin/invitationClient.js` `inviteOutcome` (67; plus `administrator_only` → `{ kind: 'adminOnly', message }`), `src/projects/projectsClient.js` `listOutcome` (71), `createOutcome` (93; plus `administrator_only` → `adminOnly`), `recordOutcome` (206, with standing rule 11's comment).
- Callers passing `result.message` to `onSessionLost`: `src/account/MyAccount.jsx` (the five forms, the load at 761 with the first signed-out reply's message, and its `sessionLost` wrapper at 701 forwarding the argument), `src/account/TwoStepSetup.jsx` (254), `src/admin/InvitePanel.jsx` (63), `src/projects/ProjectsPage.jsx` (`CreateForm` 73, the list read 212, the wrapper 158), `src/projects/ProjectPage.jsx` (the record read).
- `src/AccountMenu.jsx`: `isAdministrator` (113) and the panel's render (273). The panel tells the menu whether it shows a just-made link (`onLinkShown`); the menu keeps it mounted while `isAdministrator || linkShown`, and otherwise drops it, focusing the trigger. `InvitePanel` gets `onAccountChanged` for `adminOnly`, and ignores a reply after it unmounted.
- `src/projects/ProjectsPage.jsx`: `canCreate` comes from the list read. On a change of `account.role` it is set from the role at once and the list is read again (an administrator's list differs from a standard user's); an open Create project form closes when it goes false.
- Tests: `tests/session-use.test.mjs`, `tests/invitation-client.test.mjs`, `tests/projects-client.test.mjs`, `tests/project-page-client.test.mjs` (`recordOutcome`'s tests live there); the account clients are tested in `server-tests/account-page-text.test.ts` and `server-tests/two-step-page-text.test.ts` (test files only). Browser: new `browser-tests/account-state.spec.mjs` on `signInServers(project)[1]` with `SECOND` (`project-test-helpers.mjs`); visibility read and session-ended dialog patterns from `session-in-place.spec.mjs`.
- Do not change: server files, `shared/`, `playwright.config.mjs`, `serve.mjs`, the project-change clients (standing rule 11).

## Design Notes

Builder's choices, not product questions (no text the person reads changes):
- With the Create project form open when the role drops, the form closes, its typed name is dropped and focus goes to the page heading (the Create project button it would return to is gone).
- A panel kept for its link whose "Invite another person" is pressed after the role dropped closes then, focus to the menu button (no link is shown any more).
- The refused invite or create shows `administrator_only`'s message as any refusal does; the session read then removes the control.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `browser-tests/account-state.spec.mjs`; unit tests of the mappings beside the clients' existing tests (`tests/session-use.test.mjs`, `tests/projects-client.test.mjs`, `tests/invitation-client.test.mjs` and the account clients' tests where they exist).
- [x] The five clients, `main.jsx` (the unchecked path's message), `AccountMenu.jsx`, the list's control.

**Acceptance Criteria** (proving test titles after the arrow):
- Supporting 3: a deactivated person's next action shows the session-ended dialog. → Test: `account-state.spec.mjs` "Deactivated, acts: … opening My account …", "Deactivated, acts: … saving a name …", "Self-deactivated: …", "Unchecked read: …"
- Deferred rows A1 and A5: the menu and "Create project" follow a role change on a re-read; the panel closes with focus returned. → Test: `account-state.spec.mjs` "Demoted, re-read: …", "Demoted, re-read, with the Create project form open: …", "Demoted, acts first: …" (invite and create), "Demoted with link shown: …", "Demoted with link shown, then Invite another person: …", "Promoted: …"

**Deliberate breakages:** one client's mapping removed; the focus return removed; the unchecked path showing `not_signed_in`'s message.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`; in both projects (`chromium`, `webkit-iphone`) `account-state.spec.mjs`, `account.spec.mjs`, `invitation.spec.mjs`, `projects.spec.mjs`, run alone on the machine. The whole suite runs in CI on the pull request; the build record says so.

## Done looks like

The deactivated and demoted flows proven in both browsers; deferred rows A1 and A5 closed.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-9-spec-4-9b716d`, cut from `story/1.9` at `e25ab99f341e41b08dc4f5e11ed8a811ed3d0a5f` (specs 1 to 3 merged, with the orchestrator's notes). The `baseline_commit` in the frontmatter is left as written (`3e7614b`, the story's code baseline); the review diff was taken from `e25ab99`. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held; the Code Map and Design Notes were filled in at step 2. As in specs 1 to 3, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (on the orchestrator's instruction).

- **What was built.**
  - The five clients map `access_changed` like `not_signed_in`, and their `signedOut` outcome now carries `message`, the refusal's own (`REFUSALS.<code>.message`; in the projects client the reply's message, else the code's, as it words every refusal): `sessionUse.js` `useOutcome` (403 `access_changed`), `accountClient.js` `accountOutcome` and `changeRefusal`, `twoStepClient.js` `stateOutcome` and `refusalOutcome`, `invitationClient.js` `inviteOutcome`, `projectsClient.js` `listOutcome`, `createOutcome` and `recordOutcome`, with standing rule 11's comment beside `recordOutcome`. `inviteOutcome` and `createOutcome` map `administrator_only` to a new kind `adminOnly` (shown, then the session is read).
  - `main.jsx`: `readAfterRefusal`'s unchecked path answers a private sentinel instead of `not_signed_in`'s message; `sessionLost(message)` replaces it with each caller's own refusal message (`not_signed_in`'s when none is given), so refusals sharing one read each keep theirs. Nothing else in `readAfterRefusal` changed.
  - Callers pass the outcome's message: My account's five forms and its load, two-step set-up, the invite panel, Create project, the projects list read, the project read.
  - `InvitePanel.jsx`: `adminOnly` shows the refusal and calls `onAccountChanged` (the session read that applies a changed role); it tells the menu whether a just-made link is shown (`onLinkShown`, a layout effect); after the panel closed, a reply changes nothing in it, but a `signedOut` reply still brings the page's session read (review finding B8).
  - `AccountMenu.jsx`: the panel is drawn while `isAdministrator || inviteLinkShown`; when the role drops otherwise, a layout effect closes it, drops its state and focuses the menu button. "Invite a person" follows `isAdministrator` as before.
  - `ProjectsPage.jsx`: on a change of `account.role` (a layout effect) `canCreate` follows the role at once and the list is read again; an open Create project form closes when `canCreate` goes false, dropping its name, with focus to the heading when focus was left on nothing; `adminOnly` from the create reads the session.
  - `twoStepClient.js` `turnOffOutcome` gained a JSDoc return type: the typecheck inferred a union without `message` once `refusalOutcome`'s bare `{ kind: 'signedOut' }` was gone.
- **Tests added or changed.**
  - Unit: `tests/session-use.test.mjs`, `tests/invitation-client.test.mjs`, `tests/projects-client.test.mjs`, `tests/project-page-client.test.mjs` (where `recordOutcome` is tested); vitest `server-tests/account-page-text.test.ts`, `server-tests/two-step-page-text.test.ts` (the account clients' tests; test files only). Existing `not_signed_in` expectations gain `message`. One existing expectation changed by D-10: `createOutcome(403, administrator_only)` was `refused`, now `adminOnly` (that line now checks `project_not_found` as a refused example).
  - `browser-tests/account-state.spec.mjs` (new, 11 tests) on `signInServers(project)[1]`, accounts made through SECOND's invitations, changes through the routes as an administrator: the matrix's eight rows, plus the create-form re-read with the list's rows (V1, B3) and "Invite another person" after a demotion (B2). axe on the session-ended dialog (three tests) and on the kept panel. `test-addresses.mjs` gains the file (number 8), for its refused sign-ins.
  - `browser-tests/projects.spec.mjs` "Create, refused": it pinned story 1.7's "no session read after `administrator_only`"; D-10 changes that, so it now expects a read for both codes (title updated).
- **Tests first.** Unit and vitest tests were written and run before any code change: 8 node tests and 4 vitest tests failed (the mappings and messages absent). The browser file was run against a build of the unchanged code: 8 of the 9 tests then written failed; "Deactivated, acts: … opening My account" passed, as My account's own session read already finds the cookie signed out (D-1). The self-deactivation and unchecked-read tests were sharpened after that run (the act became a create; the read is counted) and run again against the unchanged build: both failed.
- **Deliberate breakages** (each alone, built, `account-state.spec.mjs` run in chromium, the file restored from a copy and checked byte for byte):

| Breakage | Seen failing |
|---|---|
| `changeRefusal`'s `access_changed` mapping removed | 2: "saving a name", "Unchecked read" |
| The focus return removed (the role-drop effect only unmounts the panel) | 3: "Demoted, re-read", "Demoted, acts first" (invite), "… then Invite another person" |
| The unchecked path showing `not_signed_in`'s message | 1: "Unchecked read" |

- **Checks after the review fixes**, each run alone:
  - `npm run typecheck`: clean.
  - `npm test`: 495 passed, 0 failed (baseline 492: three tests added; the source sweep `tests/access-checks.test.mjs` unchanged, as it reads only `server/`).
  - `npm run test:server`: 59 files, 985 tests passed (as the baseline: the two page-text files gained assertions inside existing tests).
  - `npm run build`: passed.
  - Browser, chromium, alone on the machine: `account-state.spec.mjs` (11), `projects.spec.mjs` and `signin.spec.mjs` together, after the last change: 57 passed. `account.spec.mjs`, `invitation.spec.mjs` and `session-in-place.spec.mjs` passed in a six-file run before the last test-only changes (138 passed there, 2 failed: the `projects.spec.mjs` expectation above, and `signin.spec.mjs`'s long-name test, below).
- **A cross-file finding.** `signin.spec.mjs`'s "an 80-character name is cut short in the header …" signs SECOND in at `/`; when exactly one project exists on the second server, the landing opens that project (story 1.7's D-5) and the test fails on a blank page. The first version of the new create-form test left exactly one project there (reproduced: the new file then that test failed). It now makes two; the new file followed by `projects.spec.mjs` and `signin.spec.mjs` passes. Tests that sign SECOND in at `/` depend on that count not being one.
- **Not run:**
  - WebKit iPhone: the spec's Verification names both projects; only chromium was run here (the orchestrator's brief asked for chromium). CI runs both.
  - The whole browser suite (CI runs it on the pull request), `npm run smoke:selfhost`, `npm run test:sites`.
  - `two-step.spec.mjs` and `membership.spec.mjs` (touched only through the one-argument caller change and the second server's extra projects).
  - No Wrangler, Cloudflare, Codacy, GitHub or Jira call was made. `npm ci --ignore-scripts` installed the worktree's dependencies; none changed.
- **Leftover notes for the orchestrator:**
  1. Builder's choices recorded in Design Notes: with the Create project form open when the role drops, focus goes to the page heading; "Invite another person" in a panel kept for its link closes it.
  2. The `administrator_only` message is set and then goes with the panel or form when the session read closes it (review B1). As the frozen matrix rules ("refused; session read; panel closes"), and no text may be added. A product question if Kevin wants the person told why.
  3. An invite (or create) the server accepted whose reply arrives after a re-read closed the panel (or form) is ignored: the invitation is live without its link shown (review B7, E1, E2; D-10's E13 as ruled). The list re-read makes a created project appear.
  4. `deferred-work.md`: story 1.4's invite-panel entry and story 1.7's row-35 entry are closed; V2 (the other callers' unchecked-read message untested in a browser) is added, deferred.
  5. `projects.spec.mjs` was changed beyond the spec's file list (one expectation D-10 overturns); `twoStepClient.js`'s JSDoc type is a typecheck consequence.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at **medium** effort (Kevin's instruction), over the diff from `e25ab99f341e41b08dc4f5e11ed8a811ed3d0a5f` (site-studio only, the new browser file included; 68 kB):

- Blind Hunter: 14 findings (B1 to B14; B13 has three parts).
- Edge Case Hunter: 2 findings (E1 the same as B7).
- Verification Gap: 2 gaps (V1 patch, V2 defer).

One round. The accepted patches were applied in this session and the checks in the Build Record were run after them. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| V1 | verification | The list read after a role change is untested: removing `read()` leaves every test passing while a demoted administrator keeps seeing every project | medium | Patch: new test "Demoted, re-read, with the Create project form open": SECOND makes a project; listed while administrator, gone after the demotion and re-read, back after promotion |
| B3 | blind | The Create project form open during a re-read demotion is untested (form closes, name dropped, heading focused) | low | Patch: the same new test checks the form closes, focus on the heading, and the field is empty after promotion |
| B2 | blind | "Invite another person" after a demotion (panel kept for its link) is untested | low | Patch: new test; the panel closes with focus on the menu button |
| B4 | blind | `ProjectsPage` follows the role in a passive `useEffect`: Create project drawn one frame after the role drops | low | Patch: a layout effect, as the account menu's |
| B8 | blind | The early return in `InviteForm` skips the page's session read for a `signedOut` reply arriving after the panel closed (a regression from story 1.6's E1 when the person closes the panel mid-send) | medium | Patch: the session read runs whatever the panel's state; only the panel's own updates are skipped after it closed |
| B13a | blind | "Unchecked read" repeats a negative assertion after an exact one | low | Patch: removed |
| B13b | blind | "Demoted, acts first" counts session reads from too early | false | The listener is attached right before the click, after the API change; no visibility change happens in between |
| B13c | blind | `session-use.test.mjs` hard-codes `access_changed`'s message | low | Patch: uses `REFUSALS.access_changed.message` |
| B1 | blind | The `administrator_only` message is set and then lost as the panel or form closes on the session read | low | Rejected as ruled: the frozen matrix's "Demoted, acts first" is "refused; session read; panel closes, focus on the menu button"; no text may be added (`wording.md`). Leftover note 2 |
| B7, E1 | blind, edge | An invite the server accepted whose reply arrives after a re-read closed the panel loses its one-time link | low | Rejected as ruled (D-10, review finding E13: "a reply arriving after the panel closed is ignored"); the comment now names the limit. Leftover note 3 |
| E2 | edge | A create in flight when a re-read drops the role: the form unmounts, a success is not announced or focused, a no-answer skips its list read | low | Rejected: unlikely (a demotion landing during a create's few hundred milliseconds), and the role change itself reads the list again, so a made project is listed. Leftover note 3 |
| B5 | blind | A role change while the session-ended dialog is up reads the list twice (the dialog-closed effect and the role effect) | low | Rejected: rare, harmless (the generation rule keeps one answer); a fix adds coordination between two effects |
| B6 | blind | My account's load passes `not_signed_in`'s message when its two reads disagree | low | Rejected: both reads are gated alike, so a deactivated session answers `access_changed` to both; preferring one adds a branch for a case not seen |
| B9 | blind | `signedOutOutcome` is written in three clients | low | Rejected: each follows its client's wording convention (the projects client uses the reply's message), as the spec's Always list names each client; a shared helper adds a module for six lines |
| B10 | blind | `useOutcome` checks the status, the other clients only the code | false | Each follows its own existing check (`useOutcome` already required 401 for `not_signed_in`); the gate answers `access_changed` with 403 only |
| B11 | blind | No unit test of `sessionLost`'s sentinel handling in `main.jsx` | low | Rejected: `main.jsx`'s `Start` is not unit-testable without a component harness the project does not have; the browser test "Unchecked read" and the breakage below cover it |
| B12 | blind | `readAfterRefusal` answers a Symbol that a future consumer could render | false | Its only consumers are `sessionLost` (which replaces it) and `checkSession`, which awaits `lostRead.current` for timing only (`main.jsx` around 1174) |
| B14 | blind | No test of a deactivated session's passive visibility re-read | false | Not changed by this spec: the session read is public and answers signed out for the deactivated cookie (D-1), handled by story 1.6's visibility read, tested in `session-in-place.spec.mjs` |
| V2 | verification | Only the Profile save is shown passing its refusal's message; the other callers' one-argument changes are untested | low | Deferred as filed (`deferred-work.md`): a browser test per form for a fallback wording; the mechanism is proven through Save name |
