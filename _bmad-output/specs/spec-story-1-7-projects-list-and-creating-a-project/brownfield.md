# Brownfield notes: the code story 1.7 builds on

What stories 1.1 to 1.6 left in `site-studio/`, read on 2026-11-30 at `80788a6` (branch `story/1.7`, cut from `develop`). Paths are under `site-studio/`; line numbers as read that day. Nothing here is built for story 1.7.

## Where the plan meets the code

| Plan says | Code has | Consequence |
|---|---|---|
| A project catalogue in the installation object (AD-17, D-1) | `server/installation/Installation.ts` composes stores (`SetupStore`, `SignInStore`, `InvitationStore`, `KeyGuard`, `TwoStepStore`, `AccountStore`) and registers 26 operations with `this.ops.set`. Accounts get `crypto.randomUUID()` ids (`setupStore.ts` 203). No project table. `server/project-room/ProjectRoom.ts` is an empty `ObjectBase` (9 lines) | A new `server/installation/projectStore.ts` built after the sign-in store (it reads the live session), three operations `listProjects`, `createProject`, `projectRecord` |
| Access decided in the store until story 1.8 (D-3) | `InvitationStore.createInvitation` finds the inviter from the presented session and throws `OperationRefusal("not_signed_in")` or `("administrator_only")` in its write step (`invitationStore.ts` 188–189); `SignInStore.liveSessionAccount(tokenHash, now)` (1387) applies both limits; the stop-gap refusals in `shared/refusal.ts` carry the comment "a stop-gap that story 1.8's route classes replace" | The project store uses the same lookup and refusals; each check commented as a stop-gap |
| Routes declared once (AD-22) | `shared/routes.ts`: `declareRoute` with exact paths (23, "no path parameters yet"), `UseFlag` requiring `countsAsUse` on non-GET cookie routes; `server/api/router.ts` checks origin, input, records use, runs `HANDLERS[route.id]`; GET input from the query string (`readInput`) | Three declarations (D-2); `accountIdField` (226) reused for D-14; handlers in `server/api/handlers.ts` call the object through `installation(env)` and `callObject` |
| The page after signing in (D-5, D-6) | `src/main.jsx` `Start`: set-up state first (`/setup`), `/invite` (1149), then `Signed` (304), which shows `RevisionReviewPage` for a `#review=` hash, else `<App key="account:‹accountId›" …>` at every path, with the session-ended dialog over it; signed out, the sign-in page at every path. `signedInFromPage` re-reads the session after a sign-in; `applySession` paths reload for another account (567, 604, 660, 865, 1081, 1098) | `Signed` chooses the page by path: the list (new) or the project page (new, which mounts `<App>`); the redirect after the list read (D-5); the claim (D-4) before the project page; all of story 1.6's props reach whichever page shows |
| The account menu link (criterion 8) | `src/AccountMenu.jsx` 248–266: My account, Invite a person (administrators), Sign out; rendered inside `App.jsx`'s header (660) with `PendingNotice` (662) | A "Projects" link; the list page renders `AccountMenu` and `PendingNotice` with the same props |
| Browser-held project data (D-4, CA-49) | `src/projectStorage.js`: IndexedDB `physec-site-studio` v1, store `drafts`, key `current`; `createProjectPersistence` serialises writes; `useProjectStore()` called with no argument in `App.jsx` 68. `src/reviewClient.js` writes `physec-review-owner:‹project›:‹revision›` in `localStorage`. Story 1.6's `src/account/pendingInput.js` uses `site-survey-design:pending:` | The adapter gains the owner key, `claimProjectData` and the checked write/read; `useProjectStore` takes the account id (`App` passes `account?.accountId`, null in the Sites package: no check) |
| Two installations (D-10) | `server-tests/signin-helpers.ts` `installationFor(name)` scopes the installation object per test; `browser-tests/playwright.config.mjs` `signInServers(project)` gives two servers per project (ports 8793/8794, 8795/8796), the second used only by `signin.spec.mjs`'s two-port test | Server tests with two `installationFor`; browser tests on both sign-in servers; real projects only on the second (D-11) |

## Tests that pin today's behaviour and change

| Test | Pins | Changes in |
|---|---|---|
| The operation sweeps: `server-tests/setup-store.test.ts` 606–636, `signin-store.test.ts`, `invitation-store.test.ts`, `two-step-store.test.ts`, `account-store.test.ts`, `session-store.test.ts` (each lists the installation object's operations) | the exact operation list, none on the restore path | spec 1: `createProject`, `listProjects`, `projectRecord` added to each list; the store tests snapshot `projects` |
| `server-tests/signin-declarations.test.ts` | the `readsSessionCookie` routes, their `appOriginOnly` and `countsAsUse` | spec 1 (the three routes) |
| Browser tests that sign in at `/` and then use the prototype: at least `pending-input.spec.mjs` 757–763 (reads `.app-header`); any test asserting the prototype, the page under the session-ended dialog, or the URL after a sign-in | the prototype at `/` | spec 3: on the first sign-in server an administrator now lands on the empty list (no project there, D-11), which carries the account menu and pending notice. Tests that only use the menu are expected to pass unchanged; a test that needs the prototype opens a project address made through the API. Spec 3 runs the whole suite and lists every changed test with its reason; titles do not change |
| `tests/project-storage.test.mjs` (existing) | the adapter and persistence with injected adapters | spec 2: kept passing; new cases for the owner |

## Shared files and their order

- Server (`shared/routes.ts`, `shared/refusal.ts`, `shared/projects.ts` new, `server/installation/*`, `server/api/handlers.ts`, server tests): spec 1 only.
- `src/projectStorage.js`, `src/App.jsx` (the one `useProjectStore` argument): spec 2 only.
- `src/main.jsx`, `src/AccountMenu.jsx`, `src/projects/*` (new), existing browser tests: spec 3, then spec 4.
- Order: 1 → 3 → 4, with 2 any time before 4 (2 touches no file of 1 or 3, and runs no browser test). Specs 3 and 4 run browser tests and are built alone on the machine (fixed ports 8791–8796). Spec 5 only after 4, with Kevin's go-ahead.
