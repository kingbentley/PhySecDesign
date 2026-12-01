# Story 1.8: decisions (draft 2026-12-01, awaiting the orchestrator)

**Every item below is Claude's recommendation, awaiting the orchestrator.** No session approves anything on Kevin's behalf; the orchestrator rules. Option (a) is the recommendation unless marked otherwise. Earlier stories' decisions are named "story 1.n's D-n"; a bare "D-n" is this story's. Story 1.8 cites no CA choice. Code references are to `site-studio/` at `f2817cc` (`develop`), line numbers as read on 2026-12-01.

## Items the orchestrator sees first

These touch a ruled value, a standing rule or another story's scope.

- **D-8 overrides story 1.4's D-10 (Kevin, 2026-11-21).** Story 1.4 ruled that the invitation page shows the inviter's *current* name. Story 1.8's criterion "after a user is renamed, records made earlier, such as … an invitation's sender, still show the earlier name" (and FR-69, "a later change to a user's name does not rewrite earlier records") says the opposite. Recommended: the invitation stores the sender's name at the time and the read answers it. This needs Kevin's or the orchestrator's explicit ruling because D-10 was Kevin's own.
- **D-3 classifies creating a project as administrator only, not person only.** Standing rule 2 and AD-22 list creating a project as person only (FR-75). Today only administrators create (story 1.7; story 1.15 adds standard users). Administrator only refuses tokens too, so nothing FR-75 requires is lost; story 1.15 changes the class to person only when it adds its setting.
- **D-3 reclassifies the second sign-in step as public.** `shared/routes.ts` 309 and 337 carry comments from stories 1.5 and 1.6 naming `secondStep` and `sessionUse` "person only". `secondStep` runs before any session exists, so a person-only gate would refuse every one; it is public (it creates a session, like sign-in). `sessionUse` stays person only.
- **D-4 replaces `appOriginOnly` and `readsSessionCookie` on every gated route** (story 1.3's applied correction 3, story 1.6's D-1). The guarantee of the declaration sweep is kept and widened: every non-GET request on a gated class is origin-checked; the explicit flags stay only on public routes. Pinned declaration tests change.
- **D-5 makes `npm run build` run the typecheck first.** The build gets slower by the typecheck's time (local and CI).
- **D-7 adds `access_changed` and keeps `not_signed_in`, `administrator_only`, `account_changed` and `project_not_found` as they are**, so no page client changes for the move. Story 1.9 extends `access_changed` to a deactivated account's request (its criterion "returns the access-changed reason of story 1.8"); D-7 leaves that to 1.9 and says where it hooks in.
- **D-10 adds a members read and versioned membership changes** (standing rule 1). The story names only add, change and remove; the read is what makes a base version usable and is what story 1.12's screen will call. Story 1.12 keeps the screens.
- **D-11: an administrator's list shows "Editor" on every row**, the role FR-68 gives administrators in every project, rather than no role.
- **D-6: the deployed proof that test routes answer not found is a browser test on the built Worker**, not a deployed Cloudflare run. No Cloudflare call is planned.

## Decisions

1. **D-1 Where membership is stored, and how the gate reads it without a held lookup** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** A `project_members` table in the installation object, beside `projects` (AD-17 names "the project catalogue and memberships" as its own): `project_id` TEXT, `account_id` TEXT, `role` TEXT CHECK IN (`editor`, `viewer`), `version` INTEGER (1 on add, +1 on each role change), `added_by` TEXT, `added_by_name` TEXT, `added_via` TEXT (null for a person), `added_at` INTEGER (UTC ms), PRIMARY KEY (`project_id`, `account_id`), plus an index on `account_id` for the list. Created if absent under data format 1 beside the other tables (standing rule 8; the Epic 9 fix for tables created before the format check moves it with them). Removal deletes the row. The gate reads the account, its role and the membership row with SQL inside the operation's deciding step on every request; nothing is held between requests, so a change made by one request is seen by the next (criterion 6). AD-17 permits a held lookup that is discarded on change; none is used, because one object already answers every request (R8: about 1,800 small operations a second).
     - Pros: one synchronous step reads the latest membership; no invalidation to get wrong; the store that changes membership is the store the gate reads.
     - Cons: one SQL read per gated request (negligible at the acceptance profile).
   - (b) The same table, with a per-isolate held lookup in the Worker invalidated on change. Cons: on Cloudflare each Worker copy has its own memory and cannot be told of a change made through another; violates criterion 6.
   - (c) Membership kept in each project's room (AD-2). Cons: no rooms exist until story 2.1; the list would ask every room; AD-17 places memberships in the installation object.

2. **D-2 Where the gate runs, and how a decision stays in one synchronous step with the write it guards** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** One gate with two halves.
     - **The Worker half** (`server/api/gate.ts`, called by `server/api/router.ts`): after finding the declaration and the method, it refuses a declaration with no class (D-5, D-6); applies the origin rule by class (D-4); checks the input; and, for a gated class (read, draft change, person only, administrator only), builds the **gate input** `{ route: <route id>, cookies: <session-prefixed cookies>, project: <the declared project field's value, or null>, account: <the declared page-binding field's value, or null> }` and puts it in the handler's context. A handler passes `context.gate` to its object call unchanged; it never builds one, so a handler cannot name a weaker route. Reviewer-link and update-secret routes are refused here (D-3) until their stories add the checks.
     - **The object half** (`server/installation/gate.ts`, class `Gate`, built in `Installation`'s constructor after the sign-in store): `identify(gate)` is the only `await` (the session cookie's SHA-256, as `presentedSession` does today); `decide(caller, decideAt)` is synchronous: it finds the route's class from `ROUTES[gate.route]` (shared declarations, the same build, pinned by the release check of every object call), the live session's account (`liveSessionAccount`), the page binding (D-9), the project and the membership row, decides by D-3's table and answers an `Admitted` value: `{ actor: { accountId, name, via: null }, role, membership: "editor" | "viewer" | null, session: { tokenHash, identifier } }`, or throws an `OperationRefusal` (D-7). Every gated operation calls `decide` inside its own deciding step, in the same `transactionSync` as its read or write, with the step's one reading of the deciding clock (story 1.6's D-15); the store then works for `admitted.actor`. An operation that awaits cryptography before writing (the two-step completions, a password change) may also call `decide` before the await to fail early, but the decision that binds is the one in the deciding step.
     - Pros: the decision and the write cannot be separated by another request (story 1.4's D-6, story 1.7's D-3 kept); the Worker stays free of any held state; adding tokens (story 1.19) is a new caller kind in `identify` and a new column in D-3's table, not a new gate; adding a reviewer-link or update-secret check is a Worker-half function.
     - Cons: every gated operation's input changes from `cookies` to `gate` (specs 4 and 5 move them all); the object trusts the Worker to pass the right route id (one build; the router, not the handler, sets it; route tests per route prove each class).
     - **Project rooms later (story 2.1).** A route whose work is in a project room calls the installation object's gate operation (`admit`, built in spec 2 for the test routes) and passes `admitted` to the room in the same request (AD-12 step 4, "the project room trusts only this gate"). The gap between that decision and the room's write is one request's; story 2.1 decides whether the room re-asks before a write. Recorded here so story 2.1 does not rebuild the gate.
   - (b) The Worker asks the object for a decision, then makes the operation call. Cons: a check-then-write gap for work in the installation object, which story 1.4's D-6 and story 1.7's D-3 ruled out.
   - (c) The gate only in the Worker, with a held lookup. Cons: D-1 (b)'s problem; criterion 6 fails.

3. **D-3 The route classes, what each requires, and the class of every existing route** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** The seven classes of AD-22, spelled in code `public`, `reviewerLink`, `read`, `draftChange`, `personOnly`, `administratorOnly`, `updateSecret` (a TypeScript union in `shared/routes.ts`). For a session caller (the only caller kind until story 1.19), checked in this order:

     | Class | Session | Page binding (D-9) | Project (when the route declares a project field) | Role and membership |
     |---|---|---|---|---|
     | public | not consulted by the gate (the route's own function may read the cookie: the session read, sign-in, sign-out) | never declared | never declared | none |
     | read | live, else `not_signed_in` | never declared | unknown id: `project_not_found` | administrator: any; Editor or Viewer member: yes; otherwise `project_not_found` (a non-member learns nothing, criterion 15) |
     | draftChange | live | never declared | unknown: `project_not_found` | administrator: any; Editor: yes; Viewer or non-member: `access_changed` |
     | personOnly | live | allowed | unknown: `project_not_found` | without a project: any live account; with one, as draftChange (criterion 13) |
     | administratorOnly | live | allowed | unknown: `project_not_found` | administrator only, else `administrator_only` |
     | reviewerLink | refused by the Worker half with `not_available` (the existing review-link refusal) until stories 4.10 and 4.11 add link checks | never | — | — |
     | updateSecret | refused by the Worker half with `not_found` until Epic 9 (AD-20) adds the secret check | never | — | — |

     The order is: session, page binding, project existence, role and membership. Story 1.19 adds the token column: a token is refused on personOnly and administratorOnly with "needs a person", read-only tokens on draftChange, and a token's project list narrows read and draftChange; reviewerLink and updateSecret refuse tokens; public ignores them (AD-22 refinements). Nothing in this story's table changes for that.

     Every existing route's class (story 1.1–1.7):

     | Route | Class | Project field | Page binding |
     |---|---|---|---|
     | `status`, `setupState`, `setup`, `deploymentKeyState` | public | | |
     | `session`, `signIn`, `secondStep`, `signOut` | public (they make, read or end the session itself) | | |
     | `invitationRead`, `acceptInvite` | public (secret-carrying, before a session) | | |
     | `sessionUse` | personOnly | | |
     | `account`, `twoStepState` (GET) | personOnly | | |
     | `accountName`, `accountPassword`, `signOutOthers` | personOnly | | `accountId` |
     | `twoStepStart`, `twoStepConfirm`, `twoStepTurnOff`, `twoStepRecoveryCodes` | personOnly | | |
     | `invite` | administratorOnly | | |
     | `projects` (GET list) | read | | |
     | `project` (GET record) | read | `id` | |
     | `projectCreate` | administratorOnly (story 1.15 makes it personOnly with its setting) | | `accountId` |

     - Pros: one table for builders and reviewers; the non-member's read stays indistinguishable from an unknown id (story 1.7's wording "or you do not have access to it" already says so); classes that cannot be served yet fail closed.
     - Cons: a non-member's change on an existing project answers `access_changed`, which tells them the id exists. Project ids are random UUIDs, so only someone who once had the id learns anything; this is what lets a removed member's pending edit say "access changed" (story 2.3) rather than "not found".
   - (b) A non-member is `project_not_found` on every class, `access_changed` only for a Viewer. Pros: no existence signal. Cons: a removed member's pending edits (story 2.3) read "not found", not "access changed", against criterion 16's "no longer a member".
   - (c) `projectCreate` declared personOnly now, with the store keeping an administrator check until story 1.15. Cons: an access check left in a store, against criterion 2.

4. **D-4 The declaration's shape, and keeping the declaration sweep's guarantee** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** `RouteDeclaration` gains `class: RouteClass` (required), `projectField?: string` (the input key naming the project; only on read, draftChange, personOnly, administratorOnly) and `bindsAccount?: true` (the input carries `accountId`, D-9; only on personOnly and administratorOnly). For the four gated classes the router derives two rules from the class instead of flags: the session cookies are passed to the gate (today's `readsSessionCookie`), and every non-GET request is origin-checked (today's `appOriginOnly`, standing rule 13). `appOriginOnly` and `readsSessionCookie` remain only on public routes, where they are chosen per route as today (setup, sign-in, second step, sign-out, use, invite reading and accepting). `countsAsUse` keeps story 1.6's D-1 rule: required on every non-GET route that gets the session cookie (now: every non-GET gated route, and the public ones flagged `readsSessionCookie`), absent elsewhere. Sweeps (`server-tests/signin-declarations.test.ts`, renamed in place or joined by `route-classes.test.ts`):
     - every declaration has exactly one of the seven classes;
     - every non-GET route that gets the session cookie is origin-checked, whatever its class (story 1.3's guarantee, now covering read POSTs too);
     - `appOriginOnly` and `readsSessionCookie` appear only on public routes; `projectField` and `bindsAccount` only where (a) allows, and the named field exists in the input schema;
     - each sweep shown to catch a broken declaration, as today.
     - Pros: a gated route cannot forget the origin rule; story 1.3's correction 3 is met as written ("route classes replace `appOriginOnly`"); story 1.19 exempts token callers in one place.
     - Cons: the pinned lists in the declaration test change; the `UseFlag` type is rewritten.
   - (b) Keep all three flags on every route and add a sweep that they agree with the class. Pros: smallest change to tests. Cons: two sources of truth; a new gated route can still be declared without the origin flag and only a test notices.

5. **D-5 How the build fails when a route declares no class** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Three layers: `class` is a required property of `declareRoute`'s parameter type (a missing class is a type error); `declareRoute` throws at module load for a missing or unknown class (the Worker cannot start: server tests, `wrangler dev`, the self-hosted runtime and Cloudflare's upload validation all fail); and `npm run build` runs `npm run typecheck` before `vite build` (`package.json` `build`: `tsc -p tsconfig.json --noEmit && vite build && node scripts/prepare-sites-build.mjs`; `prebuild` unchanged), so "the build fails" holds for the command itself, locally and in CI, and for `deploy:cloudflare`, which runs it. A unit test runs `tsc` on a fixture declaration without a class and expects failure, or a server test shows `declareRoute` throwing; spec 1 names which.
     - Pros: the build command itself fails; a hand-built object without a class still cannot start.
     - Cons: every build (including each browser-test run, `test:browser` builds first) pays the typecheck's time.
   - (b) Type and module-load throw only; "the build" read as the CI job, whose typecheck step runs before its build step. Cons: `npm run build` locally succeeds with an unclassified route; the story says the build fails.
   - (c) A Vite plugin that parses `shared/routes.ts` at build time. Cons: fragile parsing; a second definition of a declaration.

6. **D-6 How the test-only routes exist in the test build and answer not found when deployed** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** A compile-time constant `__SITE_STUDIO_TEST_ROUTES__`, declared beside `__SITE_STUDIO_RELEASE__`: `true` in `server-tests/vitest.config.mjs`'s `define`, `false` in `vite.config.mjs`'s. Test routes live in their own modules (`shared/testRoutes.ts` for declarations, `server/api/testHandlers.ts` for handlers, the `admit` operation's test use in spec 2) and are merged into the route list and handler table only under the constant, so the production bundle's minifier drops them; the router finds no declaration and answers `not_found` (404), as for any unknown `/api/v1/` path. The test routes, under `/api/v1/test/`:
     - `testProjectRead` GET `?projectId=` — read, project field `projectId`; answers `{ actor, role, membership }` (criterion 5).
     - `testProjectChange` POST `{ projectId, actor? }` — draftChange; answers the actor the gate supplied; the optional `actor` field (`{ accountId, name }`) is accepted and ignored, so criterion 17 is tested with a body naming another account.
     - `testPersonOnly` POST `{ accountId, projectId }` — personOnly with a project and the page binding (criteria 13 and D-9).
     - `testUnclassified` POST `{}` — built as a plain object without a class, bypassing `declareRoute`; the router refuses it (criterion 10).
     - `testReviewerLink` GET and `testUpdateSecret` POST — refused for every caller, an administrator's session included (fail closed).
     None counts as use (`countsAsUse: false` where required). The proof that a deployed installation answers them not found is a browser-test file run against the built Worker served by Cloudflare's runtime (`browser-tests/test-routes.spec.mjs`, request only, no page): each test path answers 404 `not_found` (criterion 12; spec 6). A unit test also checks `vite.config.mjs` defines the constant `false`.
     - Pros: the deployed build has no code for the routes at all; the proof runs on the real production bundle in CI.
     - Cons: a second compile-time constant; the browser proof runs only in browser jobs.
   - (b) A runtime environment flag (`TEST_ROUTES=1` binding). Cons: the code ships to production; one wrong binding opens the routes.
   - (c) Test routes registered by the test files through an exported hook. Cons: the Worker under test is built from `server/index.ts` by the Cloudflare plugin; a hook is still shipped code.

7. **D-7 The refusals: the distinct "access changed" reason, the order, and how the page shows them** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.**
     - New `access_changed` (403): a live signed-in account refused a change on an existing project because of membership or role (D-3: Viewer or non-member on draftChange or project personOnly). Wording in `wording.md`. Distinct from `not_signed_in` (401) in code and status (criterion 16).
     - Kept with their codes, statuses and wording: `not_signed_in` (no live session, on every gated class; the stop-gap comment in `shared/refusal.ts` is replaced by "the gate's"), `administrator_only` (administratorOnly), `account_changed` (page binding), `project_not_found` (unknown project anywhere; non-member on read). Page clients branch on these codes today (`src/projects/projectsClient.js`, `src/account/*Client.js`, `src/admin/invitationClient.js`), so no page change is needed for the move.
     - A route without a class: `internal_error` (500) with one log line `{ event: "route_without_class", route }` (no person-facing text; the production build cannot contain one, D-5).
     - Order in the router: `not_found`, `method_not_allowed`, the class check, `origin_refused`, `invalid_input`, the recorded use (story 1.6's D-1, unchanged: a refused gated request still counts), then the object's gate in D-3's order, then the store's own rules (for example `invitation_email_taken`, `membership_changed`).
     - **How the page shows it.** Nothing in this story's production routes can answer `access_changed` to the page: no project change route exists until Epic 2. The page's existing refusal paths show a refusal's message where a reply's message is shown. The labels "not saved: access changed" belong to story 2.3 (project edits) and story 1.10 (Administration); story 1.12's members screen handles `membership_changed`. Story 1.9 hooks deactivation into `decide`: a session whose account is inactive answers `access_changed` instead of `not_signed_in` (its criterion); D-7 does not build that.
     - Pros: no existing test or client changes for the move; one new code.
     - Cons: `not_signed_in` stays at 401 for every class, including after a removal of the session by sign-out everywhere (correct: the session ended).
   - (b) Rename `not_signed_in` to a gate-wide `session_ended`. Cons: changes every page client and dozens of tests for no behaviour gain.

8. **D-8 The actor, its name at the time and `via`** (Claude's recommendation, awaiting the orchestrator; overrides story 1.4's D-10, see the list above).
   - (a) **Recommended.** The gate's `Admitted.actor` is `{ accountId, name, via }`: the live session's account id, its `users.name` read in the deciding step, and `via: null` for a signed-in person (a `z.null()` today; story 1.19 widens it to the token's id and name). It is a shared type (`shared/actor.ts`: the schema and type, so replies that show an actor use one shape). Every store that records who acted takes `admitted.actor` and never a body field (architecture section 10): `projects.created_by`, `created_by_name`, `created_via` (story 1.7 already stores them); `project_members.added_by`, `added_by_name`, `added_via` (D-1); and `invitations` gains `inviter_name` TEXT NOT NULL and `inviter_via` TEXT, written at creation from the actor, with the invitation read answering `inviter_name` instead of the inviter's current name (story 1.4's D-10 reversed; its page text "‹name› invited you…" is unchanged). Before the first release a changed table shape re-creates development and test installations (standing rule 8); `CREATE TABLE IF NOT EXISTS` does not add a column to an existing local table, so the build record says a local development installation must be re-created (its `.wrangler` state cleared) after spec 4, and no conversion is written.
     - Criterion 17: no production route's input has an actor field (a sweep checks no declared input has a key named `actor`, `createdBy`, `addedBy`, `inviterId` or `via`); the test change route's optional `actor` is ignored and its reply shows the session's account.
     - Pros: FR-69 and the story as written; one actor shape for agent access later.
     - Cons: reverses Kevin's story 1.4 ruling; a local development installation made before spec 4 must be re-created.
   - (b) Keep story 1.4's D-10 (current name) and read the story's "invitation's sender" as satisfied by the stored id. Cons: contradicts criterion 9 and FR-69 as written.

9. **D-9 The create route's `accountId` binding: in the store or in the gate** (Claude's recommendation, awaiting the orchestrator; takes the deferred entry "story 1.7 spec rulings").
   - (a) **Recommended.** Moved into the gate as a declared page binding. A declaration with `bindsAccount: true` has `accountId` (story 1.6's `accountIdField`) in its input; the Worker half puts it in the gate input; `decide` refuses `account_changed` when the live session's account differs, after the session check and before project and role (story 1.7's order kept). Declared on `accountName`, `accountPassword`, `signOutOthers`, `projectCreate` and the three membership changes (D-10). The stores' own comparisons go (`accountStore.ts` 122, 166; `signInStore.ts` 1332; `projectStore.ts` 119; `twoStepStore.ts` 518, whose `accountId` input is removed from `accountCheck`), and the handler's early comparison in `accountPassword` (`handlers.ts` 599) goes too, since its `accountProfile` call is now gated with the binding. Allowed only on personOnly and administratorOnly (a token never reaches them, so agents never need to send a page's account).
     - Pros: one rule, decided where every other access rule is; no check left in a store (criterion 2); still in the same step as the write.
     - Cons: the binding is now an access rule rather than a field rule; `invite` gets none (its input is unchanged until story 1.10 moves it).
   - (b) Keep the binding in each store. Cons: four copies; criterion 2's "no access check of its own" is arguable for a check that refuses access.

10. **D-10 The membership server functions** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** Four routes, all administratorOnly with project field `projectId` and page binding `accountId`; changes are writes never retried after a bare reset (deferred intake, the `callObject` rows); the read is retried once.
     - `projectMembers` GET `/api/v1/project/members?projectId=` → `{ members: [{ accountId, name, role, version, addedAt }] }`, sorted by name as projects are (D-2 of story 1.7's collator), `name` the account's current name (a list of people, not a record of an actor).
     - `projectMemberAdd` POST `/api/v1/project/members` `{ accountId, projectId, memberId, role }` → `{ member: { accountId, name, role, version } }`. Any existing account (administrators included: their membership matters to tokens later, AD-22). Refusals: `member_exists` (409) when a row exists; `account_not_found` (404) for an unknown `memberId`.
     - `projectMemberRole` POST `/api/v1/project/members/role` `{ accountId, projectId, memberId, role, version }` → `{ member }`. `version` is the base version (standing rule 1, AD-5): a different version or no row is `membership_changed` (409) and writes nothing; the same role as stored succeeds and keeps the version.
     - `projectMemberRemove` POST `/api/v1/project/members/remove` `{ accountId, projectId, memberId, version }` → `{ removed: true }`; a different version or no row is `membership_changed`.
     Deactivated accounts and the last administrator are story 1.9's; inviting with projects is story 1.10's. Every change counts as use. The input field for the person is `memberId` so it cannot be confused with the page binding.
     - Pros: standing rule 1 met for a shared record (deferred intake, the standing-rule-1 entry); story 1.12 builds its screen on these unchanged.
     - Cons: a read route the story does not name; a base version the page must carry.
   - (b) Add, change and remove only, last write wins. Cons: two administrators changing one member silently overwrite; standing rule 1.
   - (c) Expected role instead of a version (`from: "editor"`). Pros: no version to carry. Cons: an A→B→A sequence passes unnoticed; AD-5 uses versions.

11. **D-11 What a standard user's project list and project address now show** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** The list read (class read, no project field) answers the projects the caller may open: an administrator every project, each with `role: "editor"` (FR-68: an administrator opens every project as an Editor); a standard user only the projects with a membership row, each with that row's role; sorted as story 1.7's D-2. `canCreate` stays `true` for administrators only (story 1.15 changes it). The reply's item becomes `{ id, name, createdAt, role }` with `role` `"editor" | "viewer"` (shared schema, `shared/projects.ts`). The page shows the role after each project's name as text ("Editor" or "Viewer", `wording.md`), with no status shape (a role is not a status, standing rule 3). A standard user with no membership sees story 1.7's empty message (unchanged); one with exactly one project is taken straight to it (CA-22, story 1.7's D-5, unchanged code). The project address reads the record through the gate (class read, project field `id`): a member or an administrator gets it; a non-member gets `project_not_found` and the page's "Project not found" (story 1.7's D-10 page, unchanged). The reply shape change lands with the page change in spec 6; spec 4 filters by membership and keeps today's reply.
     - Pros: matches UX S-28 ("with … role") and the story; no new page state.
     - Cons: every mocked list reply in the existing browser tests gains a `role` (spec 6).
   - (b) Administrators' rows show no role. Pros: an administrator who is also a Viewer member is not shown "Editor". Cons: two shapes; FR-68 says they open as Editor.

12. **D-12 Restore** (Claude's recommendation, awaiting the orchestrator). Membership rows live only in the installation object; no operation there is on a revision-restore path (revisions belong to project rooms, story 2.1), so a restore leaves members and roles unchanged (criterion 18, standing rule 9). Proved as story 1.7 proved it for projects: the operation sweeps pin the new operations and a test shows no installation operation is a restore. Whole-installation recovery (FR-34, story 8.x) restores memberships as of the recovery point; that is not a revision restore and is not this story's.

13. **D-13 Proving "no access check of its own left in place"** (Claude's recommendation, awaiting the orchestrator).
   - (a) **Recommended.** A Node unit test (`tests/access-checks.test.mjs`, run by `npm test`) reads `server/installation/*.ts` and `server/api/*.ts` and fails if any file other than `server/installation/gate.ts` and `server/api/gate.ts` contains `OperationRefusal("not_signed_in"`, `"administrator_only"`, `"account_changed"` or `"access_changed"`, a `refused("not_signed_in"` / `refused("account_changed"` in a handler, a `role !== "administrator"` or `role === "administrator"` test, or a call to `liveSessionAccount(` outside `signInStore.ts`'s own session functions (`sessionInfo`, `recordUse`, `endSession`) and the gate. An allow-list names each remaining use with its reason. The test is shown to catch a planted check. Plus behaviour: every gated route's route test refuses no session `not_signed_in` (the existing tests, kept).
     - Pros: a cheap guard against a check creeping back; names what is left on purpose.
     - Cons: a source scan is textual; renamed helpers can evade it (the behaviour tests remain).
   - (b) Behaviour tests only. Cons: cannot show the absence of a second, redundant check.

## Limits recorded (accepted with the rulings)

- No held lookup: one SQL read of account and membership per gated request (D-1).
- A non-member's change on an existing project answers `access_changed`, revealing that the id exists to someone who already has it (D-3).
- Reviewer-link and update-secret routes are refused for everyone until their stories (D-3).
- A local development installation made before spec 4 must be re-created (D-8; standing rule 8).
