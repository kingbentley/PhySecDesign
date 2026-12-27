---
ticket: 4
title: "Story 1.8, spec 4: Projects and invitations on the gate"
type: 'refactor'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
baseline_revision: 'f2817ccb55f1130192d8ee547862b6d18c14c4b0'
story_key: '1-8-project-membership-and-the-access-gate'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-8-project-membership-and-the-access-gate/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/deferred-intake.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-project-membership/brownfield.md'
---

> Builds to D-2, D-3, D-8, D-9 and D-11 (server side) once ruled. Needs spec 3. Takes deferred-intake rows 21, 25, 52, 62, 71 and 72 for the project and invitation routes (`deferred-intake.md` routing table).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The project routes and the invite still decide access in their stores with story 1.4's and 1.7's stop-gaps; a standard member sees nothing; an invitation shows its sender's current name.

**Approach:** `listProjects`, `createProject`, `projectRecord` and `createInvitation` take the gate input, register the routes they accept, call `gate.decide` in their deciding step and work for the actor; the stop-gaps and the store's binding check go; the list is scoped by `seesAllProjects` and membership; invitations store the sender's name at the time. Covers CAP-2 (part), CAP-4 (server), CAP-5.

## Boundaries & Constraints

**Always:**
- Handlers `projects`, `projectCreate`, `project`, `invite` pass `context.gate` (never `cookies`); operation inputs replace `cookies` with `gate`.
- `projectStore.ts`: every "stop-gap until story 1.8's gate" check and the `accountId` comparison removed (the gate refuses `not_signed_in`, `account_changed`, `administrator_only`, `project_not_found`). `listProjects`: with `admitted.seesAllProjects` every project and `canCreate: true`; otherwise the projects whose membership row has a role, `canCreate: false`; each item computed with its role (`editor` when `seesAllProjects`, the row's role otherwise), but the handler keeps today's reply shape (spec 7 adds `role`). No test of the role string in the store. `projectRecord`: the gate decides; the store reads the row. `createProject`: creator from `admitted.actor`.
- `invitationStore.ts`: `createInvitation` decides through the gate; `inviter_name` TEXT NOT NULL and `inviter_via` TEXT added to `invitations` and written from the actor; `invitationInfo` answers `inviter_name` (D-8, overriding story 1.4's D-10; the file's header comment updated).
- Before the first release a changed table shape re-creates development and test installations (standing rule 8); no conversion and no runtime shape check. The build record tells the developer to clear the local Worker state (`.wrangler`) once.
- Existing tests changed only as `brownfield.md` lists, rebuilt with `gateInputFor`, each change named with its reason in the build record.

**Ask First:** keeping story 1.4's D-10 if the orchestrator rules D-8 (b).

**Never:** the reply shape of `projects` (spec 7); account or two-step routes (specs 5, 6); `src/`, `browser-tests/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Standard member's list | Viewer of P, Editor of Q, removed from R, nothing in S | P and Q only, sorted; `canCreate: false` | N/A |
| Administrator's list | | every project | N/A |
| Non-member's record | standard, not of S (or removed from R) | | `project_not_found` |
| Member's record | Viewer of P | `{ id, name }` | N/A |
| Create | administrator, page's account | created, creator from the actor | N/A |
| Create, standard | | nothing written | `administrator_only` |
| Create, other page | another `accountId` | | `account_changed` |
| Invite, standard | | | `administrator_only` |
| Sender renamed | invite, then the sender renames via `accountName`, then the invitation read | the earlier name | N/A |
| Signed out | each route | | `not_signed_in` |
| Refused create still counts | standard user's create | the use recorded (story 1.6's D-1) | `administrator_only` |

</frozen-after-approval>

## Code Map

- `site-studio/server/installation/projectStore.ts`, `invitationStore.ts`, `gate.ts`, `membershipStore.ts`, `Installation.ts`, `server/api/handlers.ts`, `server-tests/project-*.test.ts`, `invitation-*.test.ts`, `deciding-clock.test.ts`, the sweeps, `signin-helpers.ts`.
- As read at `d146dc9` (spec 3 merged): `Gate.identify` is the gate's only await and `Gate.decide(caller, decideAt, accepts)` answers `Admitted` (`actor`, `seesAllProjects`); spec 3's membership operations fix their routes in `Installation.ts` (`MEMBERSHIP_ROUTES`) and keep their operation inputs there. The project operations follow that: `PROJECT_ROUTES` and the three operation inputs move to `Installation.ts`, because `gate.ts` imports `PROJECTS_TABLE` from `projectStore.ts`, and a value import of `gateField` back into `projectStore.ts` would be a load-order cycle. `invitationStore.ts` imports `gateField` (nothing it imports reaches it back); `INVITATION_ROUTES` sits in `Installation.ts`.
- The store methods keep their request time and deciding clock (`now`, `decidingClock`), so the store tests keep their fixed times; each takes the gate input and the routes it accepts. `ProjectStore` and `InvitationStore` take the `Gate` in their constructors (both are built after it).
- The record's project and the create's page binding come from the gate input only; the operation inputs no longer carry `id` or `accountId`, so they cannot disagree with what the gate decided.
- `deciding-clock.test.ts` calls none of these operations and is unchanged. `session-store.test.ts` and `session-list-store.test.ts` call `createInvitation` directly and change with the rest.

## Tasks & Acceptance

**Execution:**
- [x] Tests first for the changed rules (member's list, non-member's record, sender's name at the time).
- [x] Stores, `Installation.ts`, handlers; tests' operation inputs rebuilt with `gateInputFor`.

**Acceptance Criteria** (proving test titles after the arrow):
- Criterion 7: creator and sender recorded from the gate's actor with the name at the time. → Test: `project-store.test.ts` "stores a random lower-case id, the trimmed name, the creator's id and name at the time, no via and the deciding time, and answers the id and name"; `invitation-store.test.ts` "for a signed-in administrator stores the secret's hash, email, name, role, inviter (the gate's actor, with the name at the time and no via), issue and expiry, and answers the secret once"; `invitation-routes.test.ts` "answers the sender's name when the invitation was sent after the sender renames through the account route, and records the sender from the session (story 1.8: criteria 7, 9; D-8)"
- Criterion 9: after a rename, the project's creator and the invitation's sender show the earlier name. → Test: `project-store.test.ts` "keeps the creator's name at the time when the creator is renamed later (supporting 2)"; `invitation-store.test.ts` "answers the inviter's earlier name after a rename, and a later invitation the new name (story 1.8: criterion 9, D-8, superseding story 1.4's D-10)"; `invitation-routes.test.ts` as for criterion 7
- Criterion 15: a non-member's record read refused; a member's answered. → Test: `project-store.test.ts` "reads a member's project, Viewer or Editor, and refuses project_not_found a project the account is no member of or was removed from"; `project-routes.test.ts` "lists a member's projects only, sorted, in story 1.7's reply shape with no create, and reads each; a project the member is not in, or was removed from, is project_not_found"
- Supporting 4: the list by membership. → Test: `project-store.test.ts` "lists only the projects whose membership has a role, sorted, with no create: Viewer of P and Editor of Q, not R after a removal, not S", "a member's list and record write nothing, the membership table included"; `project-routes.test.ts` as for criterion 15
- Supporting 2: no stop-gap left in `projectStore.ts` or `invitationStore.ts` (the existing refusal tests pass through the gate). → Test: `project-store.test.ts` "the gate's refusals and the page binding" (three tests, unchanged but for inputs); `project-routes.test.ts` "refuses a standard account administrator_only, writing nothing (criterion 9)", "refuses with no session, and with an ended one, not_signed_in, writing nothing; the list and the record read too"; `invitation-store.test.ts` "for an active standard account's live session is refused administrator_only…", "for an inactive administrator's session is refused not_signed_in…", "with no live session is refused not_signed_in…"; `invitation-routes.test.ts` "for a standard user's session is refused 403 administrator_only, and with no session 401 not_signed_in (D-6)". No "stop-gap until story 1.8's gate" text is left under `server/` or `shared/` (searched); spec 6's source sweep (D-13) proves the absence
- Supporting (D-2, the routes each operation accepts): `project-store.test.ts` "listProjects, createProject, projectRecord and createInvitation each accept only their own route, and refuse another route's gate input, none, or the old cookies input, writing nothing" (added by the review).
- Deferred rows: 21 (no project or invitation route answers without a live session), 25 (`countsAsUse` unchanged; a refused create still counts), 52, 62 and 71 (the create's binding decided by the gate), 72 (the three stop-gaps removed). → Test: 21 `project-routes.test.ts` "refuses with no session, and with an ended one, not_signed_in…", `invitation-routes.test.ts` "for a standard user's session is refused 403 administrator_only, and with no session 401 not_signed_in (D-6)"; 25 `project-routes.test.ts` "records a use for a create, and none for the list or the record read", "records a use for a create the object refuses account_changed or administrator_only"; 52, 62, 71 `project-routes.test.ts` "refuses a create from a page showing another account account_changed, writing nothing (D-14)", `project-store.test.ts` "refuses a create whose page shows another account account_changed, before the role check, writing nothing"; 72 the supporting 2 tests

**Deliberate breakages:** membership filter removed (a standard user sees all); `inviter_name` read from `users`; the binding dropped from `projectCreate`'s declaration.

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`. No browser file is changed; the reply shapes the page reads are unchanged. The whole browser suite is not run locally: it runs in CI on the story's pull request, and the build record says so.

## Done looks like

Criteria 7, 9, 15 proven; no "stop-gap until story 1.8's gate" comment left in the code; the build record names every changed existing test.

## Build Record

Built 2026-12-01 on the worktree branch `claude/story-1-8-spec-4-176b20`, cut from `story/1.8` at `d146dc9` (specs 1 to 3 merged). The frontmatter's `baseline_commit` is kept as written (`f2817cc`, the story's code baseline); the review diff was taken from `d146dc9`, so the reviewers read this spec's changes only. The frozen spec was taken as approved (the orchestrator froze it with the rulings), so step 2's checkpoint was not held; as in specs 2 and 3, the code and the review fixes were made directly in the `bmad-build` session, not in an implementation subagent.

**Re-create your local development installation once.** The `invitations` table gains two columns (`inviter_name` TEXT NOT NULL, `inviter_via` TEXT). `CREATE TABLE IF NOT EXISTS` does not add columns to a table that already exists, and no conversion is written (standing rule 8, D-8). A local installation made before this change fails every invite and invitation read with an SQL error until its Worker state is cleared: stop `wrangler dev` and delete `site-studio/.wrangler/` (the local Durable Object storage), then set the installation up again. Server tests and browser-test servers start from empty storage and need nothing.

- **What was built.**
  - `server/installation/projectStore.ts`: every stop-gap and the store's own `accountId` comparison removed. `listProjects`, `createProject` and `projectRecord` take the gate input and the routes they accept; each calls `gate.identify` (the only await), reads the deciding clock once, and calls `gate.decide` in the same synchronous step as its read, or inside the create's `transactionSync`. The list: with `seesAllProjects` every project, each `editor`, `canCreate: true`; otherwise the projects whose membership row has a role, each with that role, `canCreate: false`; sorted as before. The creator is the gate's actor (id, name at the time, via). The record reads the gate input's project. The store takes the `Gate` instead of the sign-in store.
  - `server/installation/invitationStore.ts`: `createInvitation` decides through the gate for its accepted routes inside its `transactionSync`; `inviter_name` and `inviter_via` added and written from the actor; `invitationInfo` answers `inviter_name` (D-8, superseding story 1.4's D-10); the header comment updated. The input carries `gate` instead of `cookies`.
  - `server/installation/Installation.ts`: `PROJECT_ROUTES` (`listProjects: ["projects"]`, `createProject: ["projectCreate"]`, `projectRecord: ["project"]`), `INVITATION_ROUTES` (`createInvitation: ["invite"]`) and the three project operation inputs (`{ gate }`, `{ gate, name }`, `{ gate }`); stores built after the gate with it.
  - `server/api/handlers.ts`: `projects`, `projectCreate`, `project` and `invite` pass `context.gate`; the list handler keeps story 1.7's reply shape (spec 7 adds `role`).
  - Comments only: `shared/routes.ts` (the projects comment, the invitation read reply), `shared/refusal.ts` (`project_not_found`).
- **Choices the spec left to the build.** The project operation inputs and route lists sit in `Installation.ts`, as spec 3's membership ones do: `gate.ts` imports `PROJECTS_TABLE` from `projectStore.ts`, so a value import of `gateField` back would be a load-order cycle. The record's operation input no longer carries `id` and the create's no longer carries `accountId`: both come only from the gate input, so they cannot disagree with what the gate decided. `projectStore.ts` imports `PROJECT_MEMBERS_TABLE` from `membershipStore.ts`, which imports its collator; each value is read only inside functions, so the cycle is safe, and a comment says so.
- **Beyond the spec's file list.** `shared/routes.ts` and `shared/refusal.ts` (comments only). `session-store.test.ts` and `session-list-store.test.ts`, which call `createInvitation` directly, are not in `brownfield.md`'s list; they changed only their inputs.
- **Where the frozen spec did not fit the code.**
  - The deliberate breakage "the binding dropped from `projectCreate`'s declaration" cannot reach any route test: spec 1's `declareRoute` throws at module load for a route whose input carries `accountId` without declaring the binding, so the Worker does not start and every test fails with "Route projectCreate takes accountId without declaring the page binding." Also run: the gate skipping the binding for `projectCreate` only, which the create's binding tests catch.
  - The Code Map names `deciding-clock.test.ts`; it calls none of these operations and is unchanged.
- **Existing tests changed, with reasons.**
  - `project-store.test.ts`: helpers rebuilt with `gateInputFor` and the routes each operation accepts; `listAt` leaves each project's `role` out (the spec: no test of the role string in the store); the describe "the stop-gap access checks…" renamed "the gate's refusals…" (same three tests); "gives a standard account no project…" renamed "…a standard account with no membership…" (same assertions). New: three member tests and the accepted-routes test.
  - `project-routes.test.ts`: a new member test; the header comment.
  - `invitation-store.test.ts`: `createAt` and the object call rebuilt with `gateInputFor`; the stored row gains `inviter_name` and `inviter_via`; "answers the inviter's current name … (D-10)" renamed to name at the time (D-8), same assertions; "answers the inviter's changed name after a rename (D-10, review finding 16)" reversed to the earlier name (D-8), and the rename now goes through `changeName`; the pruning fixture's direct insert gains `inviter_name`; the operation sweep's fixtures as below.
  - `invitation-routes.test.ts`: a new sender-renamed test.
  - Operation sweeps `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`: the `createInvitation`, `listProjects`, `createProject` and `projectRecord` fixtures (and the fixtures that make projects for other operations) pass `gate` instead of `cookies` (and `accountId`, `id`).
  - `session-store.test.ts`, `session-list-store.test.ts`: `createInvitation` calls pass `gate` and the accepted routes.
- **Deliberate breakages.** Each made alone, run against the named files and restored from a copy (checked byte for byte):

| Breakage | Seen failing |
|---|---|
| Membership filter removed (every project for everyone) | 4 tests in `project-store` and `project-routes`, among them "lists only the projects whose membership has a role…" and "lists a member's projects only…" |
| `inviterName` read from `users` | "answers the inviter's earlier name after a rename…" (`invitation-store`), "answers the sender's name at sending time…" (`invitation-routes`) |
| Binding dropped from `projectCreate`'s declaration | the Worker does not load (spec 1's module-load throw); no test runs |
| Gate skips the binding for `projectCreate` | "refuses a create whose page shows another account account_changed…", "refuses a create from a page showing another account account_changed… (D-14)", "records a use for a create the object refuses account_changed or administrator_only" |
| `INVITATION_ROUTES.createInvitation` widened with `projects` (after the review) | "listProjects, createProject, projectRecord and createInvitation each accept only their own route…" |

- **Checks (after the review fixes), each run alone, in `site-studio/`:** `npm run typecheck` clean; `npm test` 481 passed, 0 failed; `npm run test:server` 53 files, 890 tests passed (884 after spec 3); `npm run build` passed.
- **Not run:** the browser suite (nothing under `src/` or `browser-tests/` changed and the reply shapes the page reads are unchanged; the whole suite runs in CI on the story's pull request), `npm run smoke:selfhost`, `npm run test:sites`. No Wrangler or Cloudflare call was made. `sprint-status.yaml` was not synced (spec builds do not change it). The worktree had no `node_modules`; `npm ci --ignore-scripts` installed them from the lockfile (no dependency changed).
- **Leftover notes for the orchestrator:**
  1. Spec 7: the list operation already answers each project's `role` (`ProjectsListed`); the handler drops it. Spec 7 adds it to the reply and pins the strings, an administrator's `editor` included.
  2. Spec 6: the source sweep (D-13) should find no access check in `projectStore.ts` or `invitationStore.ts`; none is left.
  3. Story 1.19: `created_via`, `added_via` and `inviter_via` are each written as `actor.via === null ? null : JSON.stringify(actor.via)` in three stores; when `via` widens, one helper would keep the JSON shape in one place.

## Review Triage Log

Three layers ran, each a fresh subagent on `opus` at medium effort (Kevin's instruction): Blind Hunter (12 findings), Edge Case Hunter (1) and Verification Gap (1 gap). There was one round; the accepted patches were applied in this session. No breakage was in place while they read.

| # | Layer | Finding | Verdict | Route / evidence |
|---|---|---|---|---|
| V1 | gap | No test that the four operations accept only their own route | medium | Patch: `project-store.test.ts` "…each accept only their own route…", pinning both lists and refusing every other route, none and the old cookies input; seen failing with a widened list |
| B1 | blind | The sender-renamed test's title says the opposite of what it checks | low | Patch: retitled |
| B2 | blind | The member-list sort checks cannot detect a wrong sort | false | Store: P (T0+3s) and Q (T0+1s) sort by creation time as Q, P, so a creation-time sort fails; routes: made S, R, Q, P, so creation order differs from name order in both lists |
| B3 | blind | The list's `role` is never tested | false | The frozen spec says "No test of the role string in the store"; spec 7 pins it. Leftover note 1 |
| B4 | blind | The route lists are untested | medium | Same as V1 |
| B5 | blind | `via` is untested and its JSON written in two places | low | Rejected: `via` is `z.null()` until story 1.19, so it cannot be non-null; the same expression is spec 3's. Leftover note 3 |
| B6 | blind | A development installation with the old `invitations` table fails with a 500 | false | D-8 rules re-creation with no runtime shape check (review finding E13 rejected there); the build record tells the developer to clear `.wrangler` |
| B7 | blind | The import cycle between `projectStore` and `membershipStore` is fragile | low | Rejected: both values are read only inside functions, and the comment says so; moving the table names is wider than this spec |
| B8 | blind | `projectRecord` reads the project from the caller object and keeps an unreachable throw | low | Rejected: spec 3's `gated` helper does the same; `Admitted` is spec 2's shape |
| B9 | blind | The route test writes a removed row directly | low | Rejected: `insertMembership` writes the shape `removeMember` stores (role null, version raised); the store test uses `removeMember` |
| B10 | blind | The spec file is not in the diff | false | Intended: the spec went to the edge-case layer as the claims file |
| B11 | blind | `InvitationRow` changed from an interface to a type for no reason | false | Needed: `sql.exec<T>` requires a type that satisfies `Record<string, SqlStorageValue>`; the interface failed the typecheck |
| B12 | blind | The decision references disagree between files | false | Each cites the decision it means: D-3 the class table and refusals, D-2 the gate, D-9 the binding, D-11 the list |
| E1 | edge | An existing `invitations` table without the new columns fails with no such column | false | As B6 |
