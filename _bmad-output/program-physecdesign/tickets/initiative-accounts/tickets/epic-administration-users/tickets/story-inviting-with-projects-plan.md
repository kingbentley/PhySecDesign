---
ticket: 3
title: "Story 1.10, spec 3: Inviting with projects"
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

> Builds to D-6, D-7, D-9 and D-21 (`invitation_projects`) as ruled on 2026-12-03. Needs spec 2 (by order: shared files). Owns criteria 4 and 9; supports 8. Takes deferred rows B3, B5, B6. **Built on Kevin's ruling of 2026-12-03 (option (a)) D-7** (who is recorded as adding the memberships; rows marked ‡).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** An invitation cannot name projects, `invite` lacks the page binding, and a deactivated account's email is refused with the same words as an active one.

**Approach:** `invite` gains `accountId` and optional `projects`; a new `invitation_projects` table; memberships inserted in the accepting step; a new refusal. Covers CAP-3's server part.

## Boundaries & Constraints

**Always:**
- `inviteInput` (`shared/invitation.ts` 85) = `{ accountId, email, name, role, projects? }`; `projects` at most `INVITE_PROJECTS_LIMIT` (200) `{ projectId, role: "editor" | "viewer" }`, each project once (schema: `invalid_input`, field `projects`); `[]` means none. `invite` gains `bindsAccount: true`; its summary as `wording.md`.
- `createInvitation`, in its step after the gate: an inactive account's email → `invitation_account_deactivated` (field `email`); an active one → `invitation_email_taken`; an unknown project → `project_not_found` (field `projects`); nothing written on any refusal. Then the earlier row for the email and its project rows are deleted, the invitation written, and one `invitation_projects` row per project.
- `invitation_projects(invitation_hash, project_id, role CHECK editor/viewer, PRIMARY KEY (invitation_hash, project_id))`, created beside `invitations` under data format 1; deleted with the invitation on replace, accept and prune; kept with a cancelled one.
- `acceptInvitation`, in its step after inserting the account: one membership per row whose project still exists (`INSERT … SELECT … WHERE EXISTS`), version 1, `added_at` the deciding time, and ‡ `added_by` the invitation's `inviter_id`, `added_by_name` its `inviter_name`, `added_via` its `inviter_via` (D-7 (a)); then the rows deleted. Acceptance refusals unchanged.
- The live-invitations list of spec 1 counts each invitation's projects.
- Every caller of `invite` in `brownfield.md` sends `accountId` (server tests through `gateInputFor("invite", …)` given an account, unit tests, browser helpers and files, `deploy/acceptance/two-step.mjs` and its unit test). `src/admin/invitationClient.js` and `InvitePanel.jsx` send it; nothing else on the page changes. Each change is named in the build record; the deploy script is not run (no Cloudflare call) and the record says so.

**Ask First:** a different attribution than D-7 rules.

**Never:** the invitation page (`invitationRead`) or its text; story 1.11's cancelling.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| With projects | P1 Editor, P2 Viewer; accepted | two memberships with those roles; ‡ attributed to the inviter by the stored name | N/A |
| Inviter renamed | inviter renamed between invite and accept | ‡ the name stored at invite time | N/A |
| Without projects | none, or `[]` | no membership; as story 1.4 | N/A |
| Administrator role | role administrator with P1 | the membership is written | N/A |
| Replaced | re-invite the same email with P3 only | accept gives P3 only | N/A |
| Repeated / too many | P1 twice; 201 projects | nothing written | `invalid_input` (projects) |
| Unknown project | an id that does not exist | nothing written | `project_not_found` (projects) |
| Project gone at accept | a project row removed before accepting (test route or direct write) | no membership for it; acceptance succeeds | N/A |
| Deactivated email | a deactivated account's email | nothing written | `invitation_account_deactivated` (email) |
| Active email | an active account's email | nothing written | `invitation_email_taken` (email) |
| Cancelled | sender demoted, link opened | no membership | `invitation_unusable` |
| Binding | another page's `accountId`; none | refused | `account_changed`; `invalid_input` |
| Standard user | invite with projects | nothing written | `administrator_only` |

</frozen-after-approval>

## Code Map

- `shared/invitation.ts` (85), `shared/routes.ts` `invite` (509), `shared/refusal.ts`.
- `server/installation/invitationStore.ts`: `createInvitation` (202–239), `emailHasAccount` (168), `acceptInvitation` (273–299), `cancelSentBy` (246), prune (161).
- `server/installation/membershipStore.ts` (a synchronous insert), `Installation.ts` wiring.
- Tests: new `server-tests/invitation-projects.test.ts`; the callers in `brownfield.md`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first: `invitation-projects.test.ts`, run failing.
- [x] Input, refusal, table, create, accept, count; then every caller.

**Acceptance Criteria:**
- Criterion 4: → "With projects", "Replaced", "Repeated / too many", "Unknown project".
- Criterion 9: → "Deactivated email", "Active email".
- Supporting 8: → "Standard user". B5: → "Binding".

**Deliberate breakages:** acceptance not inserting memberships; the deactivated check after the active one's; project rows left behind on replace.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; in both projects, alone on the machine, the browser files that post `invite` (`account.spec.mjs`, `account-state.spec.mjs`, `invitation.spec.mjs`, `membership.spec.mjs`, `projects.spec.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`). Re-create the local installation afterwards.

## Done looks like

An accepted invitation's account holds its chosen projects; the deactivated email has its own refusal; every caller sends the page binding.

## Build Record

Built 2026-12-03 on the worktree branch `claude/story-1-10-spec-3`, cut from `story/1.10` at `05fda011c1d34a1d5fd18397789f21a3467e202e` (specs 1 and 2 with their verdicts). The `baseline_commit` in the frontmatter is left as written (`ad15532`, the story's code baseline); the review diff was taken from `05fda01`, so the reviewers read only this spec's changes. The orchestrator froze the spec with the rulings, so it was taken as approved and step 2's checkpoint was not held. As in specs 1 and 2, the implementation and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent. `sprint-status.yaml` was not synced (spec builds do not change it). BMAD is not installed in the worktree, so `bmad-build` was rendered with the main checkout as its project root and every output was written in the worktree.

- **What was built.**
  - `shared/invitation.ts`: `INVITE_PROJECTS_LIMIT` (200), `invitedProject` `{ projectId, role: editor | viewer }`, `invitedProjectsField` (at most 200, each project once; both refusals name `projects`); `inviteInput` = `{ accountId, email, name, role, projects? }`, strict.
  - `shared/routes.ts`: `invite` gains `bindsAccount: true` and `wording.md`'s summary.
  - `shared/refusal.ts`: `invitation_account_deactivated` (409, `wording.md`'s text).
  - `server/installation/invitationStore.ts`: `invitation_projects` (`invitation_hash`, `project_id`, `role` CHECK editor/viewer, primary key both), created beside `invitations` under data format 1. `createInvitation`, after the gate: a deactivated holder of the email `invitation_account_deactivated`, an active one `invitation_email_taken` (both field `email`), then any unknown project `project_not_found` (field `projects`); then the earlier invitation for the email is deleted with its project rows, the invitation written and one row per project. `acceptInvitation`, after inserting the account: `MembershipStore.addFromInvitation` (D-7 (a): `added_by` `inviter_id`, `added_by_name` `inviter_name`, `added_via` `inviter_via`, `added_at` the accepting time, version 1), then the invitation and its rows deleted. Prune deletes each expired invitation with its rows; `cancelSentBy` keeps them. `liveInvitations` answers `projectCount`: rows whose project still exists (spec 1's note 2). The operation input omits `accountId` (it travels in the gate input).
  - `server/installation/membershipStore.ts`: `addFromInvitation`, one `INSERT … SELECT … WHERE EXISTS (projects)`, synchronous.
  - `server/installation/Installation.ts`: `InvitationStore` gets the membership store. `server/api/handlers.ts`: `invite` passes `projects` when sent.
  - `src/admin/InvitePanel.jsx` takes `accountId` and sends it with each invite; `src/admin/invitationClient.js` only its doc comment; nothing else on the page changed.
- **Beyond the spec's file list.**
  - `src/AccountMenu.jsx`: one prop, `accountId={accountId}` on `<InvitePanel>`. The panel is rendered there and has no other way to learn the page's account. Nothing else in the menu changed.
  - `server-tests/invitation-rules.test.ts`, `server-tests/route-classes.test.ts`, `server-tests/two-step-routes.test.ts`: callers or sweeps of `invite` that `brownfield.md` does not list (below).
- **Every changed caller of `invite`, with why.** Each now sends the page's account: server tests through `gateInputFor("invite", …, { account })` or `accountId` in the posted body.
  - Server tests: `account-admin-changes.test.ts`, `account-admin-routes.test.ts`, `account-admin-store.test.ts`, `account-deactivation.test.ts`, `account-deactivation-records.test.ts`, `account-demotion-invitations.test.ts`, `account-routes.test.ts`, `account-users-read.test.ts`, `gate.test.ts`, `invitation-retry.test.ts` (`adminFor` answers the account id), `invitation-routes.test.ts` (`invite()` adds the administrator's id; the route sweep prepares and sends it), `invitation-store.test.ts` (`createAt` binds to the cookies' session account unless told otherwise; the operation sweep's fixtures), `second-step-routes.test.ts` (a made-up id: the pending cookie is still `not_signed_in`), `session-list-store.test.ts`, `session-store.test.ts` (the seeded account's id), `session-use-routes.test.ts` (the gate-refused case sends the standard account's id; the origin and input cases a made-up id, refused before the gate), `signin-store.test.ts`, `two-step-store.test.ts`, `two-step-routes.test.ts` (reply sweep: the signed-in account, so the invite still succeeds and its reply is swept).
  - Existing expectations changed: `invitation-store.test.ts` "for an email with an account …" expected `invitation_email_taken` for a deactivated account's email; D-9 gives that email `invitation_account_deactivated`, so that half now expects it (title updated). `invitation-rules.test.ts`: the invite input's cases carry `accountId`; a missing or empty one names `accountId`; a new test covers `projects` (limit, repeat, empty). `route-classes.test.ts`: `invite` joins the `bindsAccount` list.
  - Listed in `brownfield.md` but needing no change: `invitation-page-text.test.ts` (asserts the page's request URL only), `project-store.test.ts`, `account-store.test.ts`, `setup-store.test.ts`, `signin-declarations.test.ts` (operation or route lists that name `invite` or `createInvitation` without posting it).
  - Unit tests: `tests/invitation-client.test.mjs` gains "sends the account the page shows with the panel's fields"; `tests/acceptance-two-step.test.mjs`'s fake server answers `accountId` from the session read and refuses an invite without the matching one `account_changed`.
  - Browser files: `account.spec.mjs`, `account-state.spec.mjs`, `invitation.spec.mjs`, `membership.spec.mjs` (its `administratorApi` already read the id), `projects.spec.mjs`, `project-test-helpers.mjs`, `session-in-place.spec.mjs`, `two-step.spec.mjs`, `two-step-helpers.mjs`: each API invite reads the administrator's `accountId` from the session read first and sends it. The page-driven invites go through the panel.
  - `deploy/acceptance/two-step.mjs`: the phone check reads the administrator page's `accountId` from the session read and sends it; signed out there, it signs in again as it did on a 401. **Changed, not run** (no Wrangler or Cloudflare call); its unit test runs it against the fake.
- **Tests first.** `invitation-projects.test.ts` (18 tests then) was run before any code change: 18 failed. After the code all 18 passed; the review added 2 (20).
- **Deliberate breakages.** A script made each alone in `invitationStore.ts`, ran `invitation-projects.test.ts`, and restored the file (checked by hash for the second and third; the first by its `finally` and the unchanged diff).

| Breakage | Seen failing |
|---|---|
| Acceptance not inserting memberships | 5 tests: With projects, Inviter renamed, Administrator role, Replaced, Project gone at accept |
| The deactivated check after the active one's | Deactivated email |
| Project rows left behind on replace (only the invitation row deleted) | Replaced |

- **Checks after the review fixes, each run alone (targeted local checks; the whole browser suite runs in CI on the story's pull request):**
  - `npm run typecheck`: clean.
  - `npm test`: 496 passed, 0 failed (baseline 495; +1 in `invitation-client.test.mjs`). The source sweep passes with no new `ALLOWED` entry (D-22).
  - `npm run test:server`: 63 files, 1,058 tests passed (baseline 1,037 in 62; +20 in the new file, +1 in `invitation-rules.test.ts`).
  - `npm run build`: passed.
  - Browser files posting `invite`, both projects, one run alone on the machine: 311 passed, 1 failed, 16 did not run (33.2 minutes). The failure, `projects.spec.mjs:324` in `chromium`, showed "The projects page could not be loaded" (the page's code did not load on the busy machine) and the 16 after it in that file were not run; `webkit-iphone` passed the file in the same run. The orchestrator re-ran `projects.spec.mjs` alone in `chromium`: 25 passed.
- **Not run:** `deploy/acceptance/two-step.mjs` against a deployment, `npm run smoke:selfhost`, `npm run test:sites`, the rest of the browser suite (`pending-input.spec.mjs` and `session-use.spec.mjs` open the panel through the menu and now send `accountId` through it; they run in CI). No Wrangler, Cloudflare, GitHub or Jira call was made. `npm ci --ignore-scripts` installed `node_modules` from the lockfile; no dependency changed.
- **For Kevin:** `invitation_projects` is a new table under data format 1 (D-21; standing rule 8): re-create every local installation (`site-studio/.wrangler/` deleted and set up again), as spec 1 already required. Nothing was deleted by this session.
- **Leftover notes for the orchestrator:**
  1. The panel does not yet map `account_changed` (now possible on `invite`) to a session read, and shows `invitation_account_deactivated` as a general line rather than on the Email field: both are `inviteOutcome`'s, which the frozen intent leaves unchanged here ("nothing else on the page changes") and spec 5 owns (D-18; `tests/invitation-client.test.mjs` "5 for `inviteOutcome`"). Carry into spec 5's brief.
  2. `invalid_input` naming `projects` (or a nested `projects.N.…` for a malformed entry) reaches the panel as the generic line; spec 5 sends projects and should word it.
  3. `invitationRules.js` `checkInviteFields` parses the panel's fields with `inviteInput`, which now requires `accountId`; the issue is ignored (it maps only email, name and role), so behaviour is unchanged. Spec 5 may parse with `inviteInput.omit({ accountId: true })` for clarity.
  4. `projectCount` and acceptance leave out a project removed since the invite; no route removes a project yet, so only direct writes reach it (tested).

## Review Triage Log

Three review layers ran, each a fresh subagent on `opus` at its default (**medium**) effort, Kevin's instruction: Blind Hunter (13 findings), Edge Case Hunter (6), Verification Gap (2 gap findings, 1 other). One round; the accepted patches were applied in this session. No breakage was in place while the reviewers read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| B1 / E1 / V1 | blind, edge, gap | The panel does not handle `account_changed` (no session read) | medium | Out of scope by the frozen intent ("nothing else on the page changes"); `inviteOutcome` is spec 5's (D-18). Leftover note 1 |
| B2 / E2 / V3 | blind, edge, gap | `invitation_account_deactivated` not shown on the Email field | medium | As B1: spec 5's mapping. Leftover note 1 |
| B3 / E3 | blind, edge | An invite could go with `accountId: null`, or `invalid_input` on `accountId` or `projects` shows a generic line | low | `null`: false, the menu's "Invite a person" exists only for a signed-in administrator, whose session read gives `accountId`. The `projects` wording: leftover note 2 |
| B4 / E6 | blind, edge | Acceptance still refuses a deactivated holder `invitation_email_taken` | false | D-9 as ruled: "acceptance keeps `invitation_email_taken` for any account" |
| B5 / E4 | blind, edge | The acceptance script records a made-up 401 when the session read finds it signed out (and treats a failed read as signed out) | low | Patch: no invite sent is recorded as status 0, refusal null; a failed read leading to one more sign-in is harmless and was kept |
| B6 / V2 | blind, gap | No test of `projectCount` with a removed project | medium | Patch: new test "the count leaves out a project removed since the invite" |
| B7 | blind | No test of a non-null `inviter_via` reaching `added_via` | medium | Patch: new test writes `inviter_via` directly (no token before story 1.19) and checks `added_via` |
| B8 | blind | New import cycle membershipStore and invitationStore undocumented | low | Patch: comment on the import |
| B9 | blind | One query per project in `createInvitation` | low | Rejected: at most 200 primary-key lookups inside one synchronous step; nobody meets it |
| B10 | blind | The new test writes table names by hand | low | Patch: imports `INVITATION_PROJECTS_TABLE` and `PROJECTS_TABLE` |
| B11 | blind | No test for an inviter deactivated before the accept | low | Rejected: deactivation cancels through the same `cancelSentBy` as demotion (tested here and in story 1.9's tests) |
| B12 | blind | Comments understate (`handlers.ts` omit of `accountId`; panel header; `submitInvite` doc) | low | Patch: the handler comment says the operation input omits `accountId`; the panel header still describes the page truthfully (no projects list yet) |
| B13 | blind | The restore claim names no story to test it | low | Patch: the header says the story that builds a restore tests it, as `membershipStore.ts` does |
| E5 | edge | Browser helpers do not check the session read's status before using `accountId` | low | Rejected: a failed read makes the invite's own status assertion fail at once (400 naming `accountId`); a guard in nine places adds code for a diagnosis-only gain |
