---
ticket: 3
title: "Story 1.9, spec 3: Sign-in, memberships and names after deactivation"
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

> Builds to D-7, D-8 and D-9 as ruled on 2026-12-02. Needs spec 2. Owns criteria 2, 5 and 7. Takes deferred rows A4, B3 (the tests) and C1.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing shows that sign-in respects deactivation end to end, the membership functions treat a deactivated account like any other, and nothing shows that records keep a deactivated person's name.

**Approach:** Route tests for sign-in; `account_deactivated` on the membership add and `active` in the members read; record tests. Covers CAP-2 (sign-in), CAP-3 (same password) and CAP-5.

## Boundaries & Constraints

**Always:**
- No sign-in code change (D-9): `attempt`, `complete` and `secondStep` already refuse an inactive account or a removed pending row; tests show it through the routes.
- `MembershipStore.addMember`: an inactive account `account_deactivated`, nothing written, after `account_not_found` and before `member_exists`; role change and removal unchanged for an inactive member.
- Members read: each member gains `active` (boolean) in `shared/projects.ts`'s reply schema; the members-read tests that pin the shape change, named in the build record.
- Membership rows untouched by deactivation and reactivation (D-7).
- New refusal `account_deactivated` with `wording.md`'s text.

**Ask First:** any change to sign-in code; hiding deactivated members from the read.

**Never:** cancelling invitations (spec 2 does it under D-8); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Sign-in while deactivated | right password | no session | `signin_failed` |
| Deactivated mid sign-in | password step done, then deactivated, then completion | no session | `signin_failed` |
| Deactivated at second step | two-step on: password step done, deactivated (the pending row removed), second step with a right code | no session; any other answer is stop-and-raise | `second_step_expired` |
| Reactivated | right original password | session; two-step asked if it was on | N/A |
| Add deactivated | administrator adds inactive E | nothing written | `account_deactivated` |
| Existing member deactivated | E was Viewer of P, deactivated | row kept; members read shows E `active: false`; reactivated, E reads P | N/A |
| Change inactive member | role change or removal of E with version | succeeds | N/A |
| Names kept | administrator C invited, created P, added a member; C deactivated | the invitation row keeps `inviter_name` (cancelled, D-8); `created_by_name`, `added_by_name` are C's | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/membershipStore.ts`, `signInStore.ts` (`attempt`, `complete`, `secondStep`; read only), `invitationStore.ts` (read only), `shared/projects.ts`, `shared/refusal.ts`, `server-tests/signin-routes.test.ts`, `second-step-routes.test.ts`, `membership-store.test.ts`, `membership-routes.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: additions to `signin-routes.test.ts`, `second-step-routes.test.ts`, `membership-store.test.ts`, `membership-routes.test.ts`; new `account-deactivation-records.test.ts`.
- [x] `membershipStore.ts`, `shared/projects.ts`, `shared/refusal.ts`.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 2: a deactivated account cannot sign in, also in mid-flight. → Test: `signin-routes.test.ts` "refuses a deactivated account's right password with the one signin_failed reply, …" and "refuses a sign-in whose account is deactivated between the password step and the completion signin_failed, …"; `second-step-routes.test.ts` "refuses the second step with a right code, and with a recovery code, 401 second_step_expired once the account was deactivated after the password step, …"
- Criterion 5: a reactivated user signs in with the same password. → Test: `signin-routes.test.ts` "signs a reactivated account in with its original password; with two-step verification on, the second step is still asked and then signs in (criterion 5)"
- Criterion 7: records keep a deactivated person's name. → Test: `account-deactivation-records.test.ts` "keep C's name: the cancelled invitation's inviter_name, the project's created_by_name and the membership's added_by_name, through deactivation and reactivation"
- Deferred rows A4, B3 (tests), C1. → Test: A4: `membership-store.test.ts` "refuses adding an inactive account account_deactivated, after account_not_found and before member_exists, …", `membership-routes.test.ts` "refuses adding a deactivated account 409 account_deactivated …", "keeps an existing member's row through deactivation and reactivation; …", "changes the role of an inactive member and removes one, …"; B3: the mid-flight sign-in test and the second-step test above; C1: the first sign-in test above

**Deliberate breakages:** the add's active check removed; `active` dropped from the read; the completion's active re-check removed (in a scratch run only, to show the test fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file.

## Done looks like

Criteria 2, 5, 7 proven; the members read shape change recorded.

## Build Record

Built 2026-12-02 on the worktree branch `claude/story-1-9-spec-3-246ce3`, cut from `story/1.9` at `c66314a9f395485f58a65d203f79aac981c1c825` (specs 1 and 2 merged, with the orchestrator's notes). The `baseline_commit` in the frontmatter is left as written (`3e7614b`, the story's code baseline); the review diff was taken from `c66314a`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in specs 1 and 2, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it, on the orchestrator's instruction).

- **What was built.**
  - `shared/refusal.ts`: `account_deactivated` (409), with `wording.md`'s text: "This account is deactivated. Reactivate it first. Nothing was changed."
  - `shared/projects.ts`: `projectMembersItem` gains `active` (boolean). The change replies (`projectMember`, for the add and the role change) are unchanged: D-7 names only the read.
  - `server/installation/membershipStore.ts`: `members()` reads `u.active` and answers `active: row.active === 1`; `addMember` refuses an inactive account `account_deactivated` after `account_not_found` and before `member_exists`, whether or not the account has a row (with a role, removed, or none), writing nothing; `account()` also reads `active`. Role change and removal are unchanged, so they work for an inactive member. The header and doc comments name the new refusal and D-7.
  - `server/api/handlers.ts`: the members read's reply mapping copies `active` field by field (it builds each member explicitly, so without it the router's strict reply check would refuse the reply). Not in the spec's file list; a one-line consequence of the schema change.
  - `shared/routes.ts`: the `projectMembers` summary now names "whether the account is active", and the `projectMemberAdd` summary ends "refuses a deactivated account" (review finding B2/E2; see leftover note 1).
  - No sign-in code changed (D-9).
- **The members read's shape change (pinned tests).** No members-read test pinned the whole item before; the reply's strict schema did. Changed or added: `membership-routes.test.ts` "an administrator adds a user as Viewer and another as Editor, …" now compares the read's whole member with `toEqual`, `active: true` included; "keeps an existing member's row …", `membership-store.test.ts`' new test and `account-deactivation-records.test.ts` read `active`. "on projectMembers is retried once …" uses `toMatchObject` and was not changed.
- **Tests added.**
  - `signin-routes.test.ts`, describe "sign-in and deactivation (story 1.9, criteria 2 and 5; D-9)": the deactivated account's right password answers the one `signin_failed` reply, identical (status, body, headers but Date) to a wrong password's and an unknown email's, no session (C1); a deactivation between the password step and completion, once through the route (which also deletes the ticket) and once by a write of `active` alone that leaves the ticket, each `signin_failed` with no cookie and no session (B3); a reactivated account signs in with its original password, and with two-step verification on the second step is still asked and then signs in (criterion 5).
  - `second-step-routes.test.ts`, describe "the second step after a deactivation …": after the password step, the deactivation deletes the pending row; a right code and a recovery code are `second_step_expired` 401 with no session cookie and no session, also after reactivation; a fresh sign-in then completes with the same recovery code (it was not used). Then, by a write of `active` alone that keeps the pending row, a right code is `second_step_expired` (the second step's own re-check; review finding B1/E1).
  - `membership-store.test.ts`, describe "a deactivated account's membership …": the order `account_not_found`, `account_deactivated` (never a member, a member with a role, a removed member), nothing written; the read's `active: false`; a role change and a removal of the inactive member succeed.
  - `membership-routes.test.ts`, describe "a deactivated account …": 409 `account_deactivated` with its message for both roles, before `member_exists`, nothing written, addable after reactivation; an existing member's rows unchanged through deactivation and reactivation, the read showing `active` false then true, the old session `access_changed` and the sign-in refused while deactivated, and after reactivation a fresh sign-in reads the project as Viewer (and is refused a change); role change and removal of an inactive member with the version.
  - `account-deactivation-records.test.ts` (new): administrator Cora invites, creates P, adds Pat; Ann adds Cora to P; Cora renames herself; deactivated: the invitation row keeps `inviter_name` (cancelled), the project `created_by_name` and the membership `added_by_name` keep "Cora Creator", while the members read shows her current name with `active: false`; reactivation changes none of the records.
- **Tests first.** The tests were written and run before any code change (the five files): 4 failed, 77 passed. The failures were the four membership tests (`account_deactivated` and `active` absent). The sign-in, second-step and records tests passed before any change, as D-9 and D-8 predict: no sign-in code changes and the names were already kept; the breakages below show that each of them can fail.
- **Deliberate breakages.** A script made each breakage alone, ran the five spec files against it, then restored the file from a copy, checked byte for byte:

| Breakage | Seen failing |
|---|---|
| The add's active check removed | 2: the store's order test, the route's `account_deactivated` test |
| `active` dropped from the read (answered `true` always) | 3: the records test, the store's order test, the route's kept-rows test |
| The completion's active re-check removed | 1: the mid-flight sign-in test (the write that leaves the ticket) |
| The second step's active re-check removed (added after review) | 1: the second-step deactivation test (the write that keeps the pending row) |

- **Checks after the review fixes, each run alone:**
  - `npm run typecheck`: clean.
  - `npm test`: 492 passed, 0 failed (baseline 492; the source sweep `tests/access-checks.test.mjs` needed no change: `account_deactivated` is not a gate code and `active !== 1` is not a role test).
  - `npm run test:server`: 59 files, 985 tests passed (baseline 976 in 58: nine tests added).
  - `npm run build`: passed.
- **Not run:**
  - The browser suite: nothing under `src/` or `browser-tests/` changed (spec 4's).
  - `npm run smoke:selfhost` and `npm run test:sites`.
  - No Wrangler, Cloudflare, Codacy, GitHub or Jira call was made.
  - The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile; no dependency changed.
- **Local installations.** No table changes shape in this spec.
- **Leftover notes for the orchestrator:**
  1. The two route summaries changed after review (`projectMembers`, `projectMemberAdd`) are not in `wording.md`, which gives summaries only for the new account routes. The spec is silent on them; the change was taken as a direct correction (the published description otherwise omits a field the reply schema requires). Suggested verdict: accept, or re-word in `wording.md` for a later spec.
  2. The change replies (add, role change) carry no `active` (review finding B3). D-7 adds it to the read only; a page changing an inactive member's role learns the state from the read. Suggested verdict: accept for story 1.12, which builds the members page.
  3. `handlers.ts` was changed beyond the spec's file list (one mapping line, above).
  4. The deactivate and reactivate request helpers are written locally in each test file that uses them, as spec 2's tests do (review finding B5, rejected). A later spec could move them to `signin-helpers.ts`.

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at **medium** effort (Kevin's instruction):

- Blind Hunter: 10 findings.
- Edge Case Hunter: 2 findings (both the same as Blind Hunter's B1 and B2).
- Verification Gap: no gaps; 1 other finding (the same as B2).

There was one round. The accepted patches were applied in this session, and the checks above were run after them. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1, E1 | blind, edge | The second step's own active re-check (`signInStore.ts` `secondStep`) is not reached through the routes: deactivation deletes the pending row first | low | Patch: `second-step-routes.test.ts`' test adds a write of `active` alone that keeps the pending row, then a right code is `second_step_expired`; the store test `second-step-store.test.ts` "refuse second_step_expired when the account was made inactive …" already covered it. The breakage was run (table above) |
| B2, E2, V-other | blind, edge, verification | The `projectMembers` summary omits `active`; the `projectMemberAdd` summary omits the new refusal | low | Patch: both summaries extended. Leftover note 1 |
| B3 | blind | The add and role-change replies carry no `active` | false | D-7 adds `active` to the members read only; the change replies are as ruled. Leftover note 2 |
| B4 | blind | The build record, tests and tasks are blank in the spec | false | Written after the review, as in specs 1 and 2 |
| B5 | blind | The deactivate and reactivate helpers are repeated in five test files | low | Rejected: test-only, the same pattern as spec 2's tests; moving them touches a shared helper used by every route test. Leftover note 4 |
| B6 | blind | The second-step refusals are not checked for setting no session cookie | low | Patch: each refusal in the test checks that no session cookie is set |
| B7 | blind | "Reactivated, the person reads the project again" shows no refusal while deactivated | low | Patch: while deactivated, Ed's old session is `access_changed` on the project read and his sign-in is refused |
| B8 | blind | The direct write of `active` in the mid-flight test makes a state a real deactivation never leaves, without saying so | low | Patch: the comment says so, and that Fay is not used again |
| B9 | blind | The records test cannot tell a kept name from the current one: Cora is never renamed | low | Patch: Cora renames herself before the deactivation; the records keep "Cora Creator" and the read shows "Cora Later" |
| B10 | blind | The records test's read checks names, roles and `active` only, not account ids and versions | low | Patch: the read compares account id, name, role, version and `active` before, during and after |
