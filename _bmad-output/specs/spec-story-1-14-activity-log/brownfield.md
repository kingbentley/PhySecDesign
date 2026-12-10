# Story 1.14: brownfield (code as built at `f51009d`, read 2026-12-09)

What exists that this story uses or changes. Paths under `site-studio/`. Line numbers as read; builders re-read before editing. No activity log exists: the only mention is the installation object's header comment (`server/installation/Installation.ts` 100).

## The installation object

| Area | Where | What it gives this story |
|---|---|---|
| Stores and their order | `server/installation/Installation.ts` 293–331 | Each store is built in the constructor; `activityLog` is built first (it reads no other table), and every store that writes an entry receives it (spec 1) |
| One await, then one step | `Installation.ts` 864–916 (`gatedWithoutProject`, `gated`) | The decision and the work run in one `transactionSync` after the only await; a refusal rolls back what `work` wrote. Most account-administration calls ignore `admitted` today (`_admitted`), and `rename`, `reactivate` and `signOut` take no time; spec 3b passes `admitted.actor` and `decideAt` |
| Operations list | `Installation.ts` 333–760 | Where `activityRead` registers (spec 1); `server-tests/account-store.test.ts`'s operations list gains it |
| Sign-in | `server/installation/signInStore.ts` `attempt` 886 (ticket insert in one `transactionSync`; `findUser` finds an inactive account but the ticket's `user_id` is null for it), `complete` 968 (ticket consumed in its own `transactionSync`, then `signin_failed` thrown outside it), `secondStep` 1114 (refusals returned from inside the `transactionSync`, so writes there commit), `endSession` 1707, `endOtherSessions` 1510 | Where spec 2's sign-in entries are written (D-3). `countAttempt` (801) throws `signin_wait` inside `attempt`'s `transactionSync`, so the wait failure is written in its own step after the rollback; `complete`'s failure needs a `transactionSync` of its own before the throw; `complete` returns early (`!row`) for an expired ticket |
| Counting keys | `server/api/clientAddress.ts` `addressKey`, `clientAddressKey`; `UNKNOWN_ADDRESS` | D-5's network address: the sign-in attempt and second step already pass `address` (the key) in their input |
| Set-up | `server/installation/setupStore.ts` `createFirstAdministrator` 435 | `setup_completed` (spec 2b; the handler adds the network address) |
| Invitations | `server/installation/invitationStore.ts` `createInvitation` 277, `cancelOne` 350, `cancelSentBy` 339, `acceptInvitation` 419 (no client address in its input today), `INVITATION_PROJECTS_TABLE` | Issue and cancel entries (spec 3b; `createInvitation` deletes any earlier invitation to the same email at 303); the acceptance entry with its projects and network address (spec 2b: the handler adds `address` to the input) |
| Own account | `server/installation/accountStore.ts` `changeName` 145, `changePassword` 189 | `name_changed` (own), `password_changed` (spec 3) |
| Two-step | `server/installation/twoStepStore.ts` `confirmTwoStep` 745, `turnOffTwoStep` 807, `renewRecoveryCodes` 843, `resetForAccount` 447 | Credential entries (spec 3); `resetForAccount` is also called by recovery's use, which logs its own entry |
| Account administration | `server/installation/accountAdminStore.ts` `changeRole` 227, `deactivate` 281, `reactivate` 312, `rename` 326, `changeEmail` 340, `signOut` 362, `issueResetLink` 377, `resetTwoStep` 391, `setTwoStepRequired` 409 | Each a synchronous step inside `gatedWithoutProject`; a no-op returns before writing (no entry), except `changeRole`, which relies on `WHERE role != ?` and gains an explicit same-role check (spec 3b). `changeRole` knows `demotesAny` and `promotes` for D-2's detail |
| Reset links | `server/installation/resetLinkStore.ts` `issue` 175, `cancel` 200, `use` 313 (the issuer's name is stored with the link) | `reset_link_issued`, `reset_link_cancelled` (spec 3b), `password_reset` (spec 3; the handler `resetLinkUse` adds the network address) |
| Projects and members | `server/installation/projectStore.ts` `createProject` 165 (decides in its own `transactionSync`); `membershipStore.ts` `addMember` 133, `changeRole` 187, `removeMember` 204, `addFromInvitation` 166 | Project and membership entries (spec 3b); `changeRole`'s and `removeMember`'s callers pass no actor today |
| Administrator recovery | `server/installation/adminRecoveryStore.ts` `attempt` 209 (the new-code `transactionSync` is the only writer of `admin_recovery_current`), `use` 272 | `admin_recovery_issued` in the new-code step, `admin_recovery_failed` through `recordFailure` for an unmatched counted attempt and for `admin_recovery_wait` (in its own step), `admin_recovery_used` in the use's step (spec 2b, D-12) |
| Actor | `shared/actor.ts` `actorSchema`, `viaText` | `actor_via` is stored with `viaText` (null today) |
| Gate | `server/installation/gate.ts` `decide`; route classes in `shared/routes.ts` 58–230 | `activity` is `administratorOnly`; a standard user's call answers `administrator_only` |

## Routes and the Worker

| Area | Where | What it gives this story |
|---|---|---|
| Routes | `shared/routes.ts` (`ROUTES` 462+; `accounts` 875 and `accountDetail` 889 are administrator-only GETs with query-string input) | `activity` copies their declaration (spec 1) |
| Handlers | `server/api/handlers.ts` `signIn` 519, `secondStep` 574, `signOut` 625, `acceptInvite` 674, `adminRecoveryRead` 758, `adminRecoveryUse` 774, `accounts` 1111 | The read's handler (spec 1); `signIn` adds `address` to `completeSignIn` (spec 2); `setup`, `acceptInvite` and `adminRecoveryUse` add `address: clientAddressKey(context.request)` to their object input (spec 2b); `resetLinkUse` (729) does (spec 3) |
| Object calls | `server/objects/call.ts` `callObject` (`idempotent` for reads) | The read is retried once after a bare reset |
| Test-only routes | `shared/testRoutes.ts` (`__SITE_STUDIO_TEST_ROUTES__`, dropped from the production build) | The pattern spec 6's `__SITE_STUDIO_ACTIVITY_SEED__` copies; `vite.config.mjs` and `server-tests/vitest.config.mjs` define the constants; `tests/route-class-build.test.mjs` checks the test routes' constant from sources and configuration, as spec 6's absence test will |

## Client

| Area | Where | What it gives this story |
|---|---|---|
| Administration | `src/admin/AdministrationPage.jsx` (418 lines; left-hand list 340–351, views by `administrationView`), `src/admin/administrationAddress.js` (`USERS_PATH`, `PROJECTS_PATH`, `administrationView`) | `/administration/activity` and the third list item (spec 4); `tests/administration-address.test.mjs` gains its cases |
| Users read | `src/admin/usersClient.js` `readUsers` | The Person filter's choices (spec 4) |
| Projects table | `src/admin/ProjectsAdmin.jsx`, `projectsAdminClient.js` | The pattern for a section that reads itself, its loading, failure and retry |
| Requests | `src/admin/postJson.js`, the admin clients | GET with a query string, outcome mapping |
| Shared in the browser | `src/account/*.js` import from `../../shared/` | `shared/activity.ts`'s `describeEntry` is imported by the page and the export |

## Tests

| Area | Where | What it gives this story |
|---|---|---|
| Server tests | `server-tests/` (Vitest in Cloudflare's runtime; `runInDurableObject`), `helpers.ts`, `signin-helpers.ts`, `two-step-fixtures.ts` | Flows for specs 1–3c; spec 1's dated entry written in the object |
| Unit tests | `tests/` (`node --test` via `scripts/run-unit-tests.mjs`) | Sweeps (D-14), `describeEntry`, the CSV builder |
| Browser tests | `browser-tests/` (`playwright.config.mjs`, `serve.mjs`); downloads already used in `account.spec.mjs`, `two-step.spec.mjs` | Spec 4's and 5's files |
| Deployed runs | `deploy/acceptance/` (`sessions.mjs` header: account check, throwaway Worker, `finally` delete, record of outcomes only) | Spec 6's script follows it |

## Older tests at risk

- `browser-tests/administration.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`: the left-hand list gains a third item; locators naming the list's items or counting them must still find theirs (spec 4 runs them).
- `server-tests/route-classes.test.ts` (class table, public and administrator lists), `signin-declarations.test.ts`: the new route is added (spec 1).
- `server-tests/account-store.test.ts`: its operations list gains `activityRead` (spec 1).
- Every server test that counts rows written per operation, or asserts "writes nothing" by table counts (for example the sign-in store's `lastWork`, `setup-store.test.ts`), may see one more row: specs 2 to 3b adjust them where an entry is now written, never loosening a "writes nothing" check for a refused call; the one refusal that now writes is a wait (D-3, D-12), whose tests change to expect its failure entry and nothing else.
