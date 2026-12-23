---
ticket: 6
title: "Story 1.10, spec 6: A user's detail"
type: 'feature'
created: '2026-12-03'
status: 'done'
route: 'dispatch'
baseline_revision: 'ad15532'
story_key: '1-10-administration-users'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/deferred-intake.md'
---

> Builds to D-1 (the detail address), D-5 (the detail's memberships), D-10, D-15, D-17 to D-20 as ruled on 2026-12-03. Needs spec 5. Owns criteria 7, 11, 12 and 13; supports 5. Takes deferred rows A2, A7, B1 (in part), B2. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-17** (rows marked ‡). Email change and sign out everywhere are spec 7's.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An administrator has no screen to act on one person.

**Approach:** A detail at `/administration/users/‹id›` with name, role and state controls, their confirmations, the last administrator's disabled controls, and "Not saved:" lines that keep the entry. Covers CAP-4 and CAP-6.

## Boundaries & Constraints

**Always:**
- The detail reads `accountDetail` (an id beyond the table's cap opens too): heading the name, "Back to Users", the memberships (D-5); an unknown id shows `account_not_found`'s message and "Back to Users"; a failed read `wording.md`'s line and Try again; `administrator_only` the standard-user text.
- Controls by state (D-20) in this spec: Name (Save name), Installation role (Change role), Account (Deactivate / Reactivate). Spec 7 adds Email and Sessions.
- Confirmations (D-15) for a role change and Deactivate, inline, with `wording.md`'s text and the self sentence when the person is the signed-in account; focus to the step's heading as it appears (layout effect); Cancel returns focus to its control by script (WebKit does not focus a clicked button). Rename and Reactivate act at once. After a success, focus moves by script to the status line.
- Each change sends the current `version` through `usersClient.js` (`postJson`); on success the detail updates from the reply and shows `wording.md`'s status; a success whose target is the signed-in account brings the session read.
- Last administrator (D-19): when the person is an active administrator and the Users read's `activeAdministrators` is 1 (the detail has the read's count; it reads the Users read if it has none), the role control and Deactivate are `aria-disabled` with the reason beside them (`aria-describedby`).
- Outcomes (D-18): ‡ `administrator_only` → "Not saved: access changed.", entry kept, nothing sent again, the session read; `user_changed` → "Not saved: " + its message and "Read again" (re-reads; the typed value stays); `last_administrator`, `account_not_found` → "Not saved: " + its message; `account_changed` → the session read; `not_signed_in`, `access_changed` → story 1.9's D-10; no answer → `wording.md`'s line and a re-read before another send; failure or `updating` → their line.
- axe on the detail, each confirmation and the disabled state.

**Ask First:** any text not in `wording.md`; a separate dialog instead of inline steps.

**Never:** server files, `shared/`; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | a row's name | the detail at its address; Back to Users returns | N/A |
| Rename | new name, Save name | "Name saved."; focus on the status; the table shows it | N/A |
| Role | Change role → confirm | role chip changes | N/A |
| Deactivate | confirm (records keep the name) | chip Deactivated; Reactivate shown; focus on the status | N/A |
| Reactivate | press | chip Active; status text | N/A |
| Self demotion | own detail, another administrator exists | the self sentence; after confirming, the menu loses Administration; the page stays | N/A |
| Last administrator | read intercepted with `activeAdministrators: 1` | role and Deactivate disabled with the reason; unintercepted, enabled | N/A |
| ‡ Demoted mid-edit | B types a name; demoted through the routes; Save name | "Not saved: access changed."; the name kept; exactly one rename request; no Administration item after | N/A |
| Stale | the person renamed themselves after the read; Save | "Not saved: …" with Read again; typed name kept | N/A |
| No answer | the rename answer intercepted to hang up | the no-answer line; the detail reads again before a second send | N/A |
| Unknown id | `/administration/users/nobody` | `account_not_found`'s message, Back to Users | N/A |
| Deactivated detail | a deactivated person | no Deactivate; Reactivate | N/A |

</frozen-after-approval>

## Code Map

- New `src/admin/UserDetail.jsx`; `AdministrationPage.jsx` (the detail address); `usersClient.js` (detail read, rename, role, deactivate, reactivate and their outcomes); `administration.css`; `src/admin/postJson.js` (reused).
- Tests: `tests/users-client.test.mjs`; new `browser-tests/user-detail.spec.mjs` on `signInServers(project)[1]` (accounts through `accountThroughApi`; changes "underneath" through the routes as SECOND; requests counted with `page.on('request')`; `watchFocusOnAppear` for confirmation headings); `test-addresses.mjs`. Never demote the second server's other administrators to reach the last-administrator state (D-19).

## Tasks & Acceptance

**Execution:**
- [x] Tests first: client outcomes and `user-detail.spec.mjs`, run failing.
- [x] Detail, controls, confirmations, disabled state, outcome lines.

**Acceptance Criteria:**
- Criterion 7: → "Deactivate". Criterion 11: → "Last administrator". Criteria 12, 13: → "Demoted mid-edit". Supporting 5: → "Rename", "Role", "Deactivate", "Reactivate". B1 (in part): → "Self demotion".

**Deliberate breakages:** the disabled state from the rows instead of the count; the entry cleared on `administrator_only`; a retry on refusal; no re-read after no answer.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine: `user-detail.spec.mjs`, `administration.spec.mjs`, `users-invite.spec.mjs`, `account-state.spec.mjs`.

## Done looks like

Name, role and state controls of a user's detail work in both browsers with their confirmations; a refused save keeps what was typed.

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-6-832822`, cut from `story/1.10` at `e2356b6` (specs 1 to 5). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `e2356b6`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved. As in specs 1 to 5, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it). BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `src/admin/UserDetail.jsx` (new): the detail at `/administration/users/<id>`, read with `accountDetail`: "Back to Users", the name as an h2, email, role and state chips (reused from the table), the memberships (D-5), a status line, and three sections (Name with Save name; Installation role with Change role; Account with Deactivate, or Reactivate when deactivated, D-20). Role and Deactivate confirm in an inline step (a group named by its question heading; the self sentence on one's own account; focus to the heading in a layout effect; Cancel returns focus to its control by script). Rename and Reactivate act at once. A success merges the bare entry (`mergeEntry`), shows its status and moves focus there; on the signed-in account it brings the session read; a role or state change reads Users again (the count). The last administrator (an active administrator, count 1): Change role and Deactivate `aria-disabled`, focusable, each described by the reason beside it. Outcomes as D-17 and D-18: "Not saved: …" beside the control, the entry kept, never sent again; `administrator_only` and `account_changed` bring the session read; `user_changed` adds Read again (reads, keeps the typed name); no answer reads the person at once, and until a read answers a press reads instead of sending. An unknown id shows `account_not_found`'s message and Back to Users; a failed read its line and Try again; `administrator_only` the standard-user text.
  - `src/admin/usersClient.js`: `readDetail`, `detailOutcome`, `sendAccountChange` (through `postJson`), `changeOutcome`, `mergeEntry`, `notSaved`, `DETAIL_MESSAGES` (`wording.md` word for word; a confirmation is split only between its question and the rest), `ACCOUNT_CHANGE_URLS`, `DETAIL_URL`; the GET under one deadline is shared with `readUsers`.
  - `src/admin/AdministrationPage.jsx`: a detail address draws `UserDetail` (keyed by the id) in place of the table; the Users read still runs there and gives `activeAdministrators`; closing the session-ended dialog as the same account reads the person again.
  - `src/admin/administration.css`: the detail's styles (44 px targets on a phone; a disabled control faded, with its reason in text).
- **Beyond the spec's file list.**
  - `src/admin/UsersTable.jsx`: `RoleChip` and `StateChip` exported for the detail; its comment updated.
  - `src/admin/administrationAddress.js`: a comment only ("until then the table shows there" no longer true).
  - `browser-tests/administration.spec.mjs`: "Odd address" expected the table at a detail address "until spec 6"; it now expects the detail heading and no table.
  - `test-addresses.mjs` unchanged: no test here makes a refused sign-in.
- **Tests first.** The new client tests failed against the old `usersClient.js` (missing exports) and passed after. `user-detail.spec.mjs` (then 12 tests) was run in chromium against a build of the old source: 12 failed; the source was then restored by hash.
- **Deliberate breakages** (each alone, chromium, rebuilt; the source restored by hash and rebuilt clean afterwards): the disabled state from the rows instead of the count → "Last administrator" failed (`aria-disabled` not "true"); the entry cleared on `administrator_only` → "Demoted mid-edit" failed (field empty); a refused change sent once more → "Demoted mid-edit" (two renames) and "Stale" (an extra rename) failed; no re-read after no answer → "No answer" failed (no detail read).
- **Checks** (final tree): `npm run typecheck` clean; `npm test` 549 passed; `npm run test:server` 1,058 passed in 63 files (run before the review patches, which touched only `src/admin/` and tests); `npm run build` passed; browser, alone on the machine, `user-detail.spec.mjs` (14 tests), `administration.spec.mjs`, `users-invite.spec.mjs`, `account-state.spec.mjs`: chromium 48 passed, webkit-iphone 48 passed. The whole browser suite runs in CI.
- **Matrix audit.** Open → "Open"; Rename → "Rename"; Role → "Role"; Deactivate → "Deactivate"; Reactivate and Deactivated detail → "Deactivated detail, Reactivate"; Self demotion → "Self demotion"; Last administrator → "Last administrator" (and "Last administrator, after a change"); Demoted mid-edit → "Demoted mid-edit"; Stale → "Stale"; No answer → "No answer" and "No answer, then the read fails"; Unknown id → "Unknown id". Each passed in both projects. axe runs on the detail, each confirmation and the disabled state.
- **Leftover notes.**
  1. While the Users read is loading, has failed or answered otherwise, the count is unknown and the last administrator's controls are enabled; the server's `last_administrator` refuses and its line shows. Built so (D-19 decides from the read's count); disabling on an unknown count would block every administrator whenever that read fails.
  2. At a detail the left-hand list's "Users" keeps `aria-current="page"` (the detail is part of Users).
  3. Not tested in the browser: the person read again after the session-ended dialog closes over a detail (built; the table's case is tested in `administration.spec.mjs`), and refusals or no answer on role, Deactivate and Reactivate (the same code path as rename's, which is tested).
  4. Rename sends whatever is typed; an empty name is refused by the server as `invalid_input` and shown "Not saved: " with its message. No client check (`wording.md` has no text for one).
  5. The review's one "defer" entry (V3) was not written to `deferred-work.md`, which is in the main checkout this build may not touch; it is note 3 here.
  6. Playwright will not click an `aria-disabled` control, so "Last administrator" presses the disabled controls from the keyboard (which also checks they stay focusable).

## Review Triage Log

Three review layers ran, each a fresh subagent on the model `opus` at **medium** effort (Kevin's instruction): Blind Hunter (14 findings), Edge Case Hunter (7), Verification Gap (3 gap findings, 2 others). One round; the patches were applied in this session.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 | Blind | The detail is not keyed by its id, so state could carry across addresses | false | `Signed` keys the page by address and links are full loads; `key={detailId}` added anyway (one attribute) |
| B2, E1 | Blind, Edge | Count unknown → the last administrator's controls enabled | low | rejected: D-19 decides from the read; the server guards and its line shows. Leftover note 1 |
| B3 | Blind | After no answer, the count and the session are not read again | low | patch: the no-answer branch reads Users (role or state change) and, on one's own account, the session |
| B4, E3 | Blind, Edge | A read after the session-ended dialog hides its failure | low | patch: that read shows its failure beside the name |
| B5, V-other | Blind, Verification | A read's failure worded "Not saved: …" for not found; `account_changed` worded as a load failure | low | patch: not found is `account_not_found`'s own message; `account_changed` "Not saved: " + its message |
| B6, E4 | Blind, Edge | A step confirmed while another change is in flight closes and sends nothing | low | patch: the step stays open while a change is in flight |
| B6 | Blind | Save name and Reactivate not marked disabled while sending | low | rejected: presses are ignored and the detail is `aria-busy`; a disabled button would lose focus |
| B6, B7 | Blind | On the read-first path the no-answer line stays after the read answers | low | patch: a read that answers on that path clears the section's line (the automatic read after no answer keeps it, by design) |
| B8 | Blind | `onSessionLost` rejecting escapes the click handler | false | main.jsx's `sessionLost` always resolves (`.then` over its read) |
| B9 | Blind | Rename has no client check for an empty name | low | rejected: the server refuses `invalid_input`, shown as `wording.md` words it. Leftover note 4 |
| B10 | Blind | Browser tests missing for several paths | gap | partly patched (V1, V2); the rest leftover note 3 |
| B11 | Blind | Project order relies on the server | false | D-2: the detail read answers memberships sorted by name; "Open" checks it |
| B12 | Blind | `aria-current` on Users at a detail; the detail not a labelled region | low | region: patch (`role="region"` named by the heading); `aria-current` rejected, leftover note 2 |
| B13 | Blind | Focused status and alert lines have no focus outline | low | patch: a `:focus-visible` outline |
| B14 | Blind | The spec file is not in the diff | false | left out on purpose: the workflow gives it to the edge-case layer alone |
| E2 | Edge | `onSessionLost` called twice when both reads find the session lost | false | main.jsx shares one session read among concurrent callers (`lostRead`) |
| E5 | Edge | The reply's rules import could stall after the reply with no deadline | low | rejected: the same module is loaded by the Users read before any change can be sent |
| E6 | Edge | Try again ending in the unknown person leaves a focus request pending | low | patch: a focus request whose element is absent is dropped |
| E7 | Edge | After no answer, a failed re-read replaces the no-answer line | medium | patch: that read keeps the no-answer line |
| V1 | Verification | The read-first rule after no answer has no test | gap | patch: "No answer, then the read fails" |
| V2 | Verification | Reading Users after a role or state change has no test | gap | patch: the Users read counted in "Role"; new "Last administrator, after a change" |
| V3 | Verification | The read after the session-ended dialog has no test | gap | defer: leftover notes 3 and 5 |
| V-other | Verification | The "Not saved: " prefix written as a literal in the component | low | patch: `notSaved` in `usersClient.js` |
