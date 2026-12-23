# Story 1.15: brownfield (code as built at `15bd21a`, read 2026-12-10)

What exists that this story uses or changes. Paths under `site-studio/`. Line numbers as read; builders re-read before editing. No Settings section, settings route or settings secret exists. Two settings exist as stored values (name, public address); three are constants (idle period, invitation life, who creates projects).

## Settings today

| Setting | Where it is stored or fixed | Where it is read | What this story changes |
|---|---|---|---|
| Installation name | `settings.installation_name` (`server/installation/setupStore.ts` 124–129: the one-row table `settings`, `id = 1`, with `public_address` and `set_up_at`); written once by `createFirstAdministrator` 453 (an `INSERT … ON CONFLICT DO UPDATE`). Bound: `shared/setup.ts` `INSTALLATION_NAME_MAX = 80`, `installationNameField` (CA-04) | Live on every read: `signInStore.ts` `sessionInfo` 1736 (the session read, so the sign-in page's "Sign in to ‹name›", `src/admin/SignInPage.jsx` 627, and the session-ended dialog), `invitationStore.ts` 277 and 467 (the invitation page), `resetLinkStore.ts` 337, `twoStepStore.ts` 464 (the authenticator entry name and the recovery codes file), `adminRecoveryStore.ts` 327 | Changed from Settings (D-3). Every reader already reads the row on each request, so a change shows on the next read with no further code |
| Public address | `settings.public_address`; recorded at set-up from `context.url.origin` (`server/api/handlers.ts` 471). Rule: `setupStore.ts` `publicAddressField` 170 (an origin, `http:` or `https:`, at most 2,048 characters) | `invitationStore.ts` 378 and `resetLinkStore.ts` 205 answer it; the handlers build the copied link from it (`handlers.ts` 659, 1223) | Changed from Settings (D-3, D-4). Links already copied keep the address they were built with |
| Session idle period | `shared/signin.ts` `IDLE_LIMIT_MS = 24 h` (story 1.6's D-2, CA-18) | `signInStore.ts` `liveSessionBindings(now)` 635 (the one live-session condition, used by `liveSessionAccount`, the session list 1476, sign-out-others 1602, `sessionInfo` 1713, the gate's session read, `gate.ts` 203, and `accountAdminStore.ts` `liveSessions` 510–513, story 1.14's count of sessions ended), the prune 761, `endSessionsForDeactivation` 1504–1525 (the kept `until`); `deleteSessions` 1409 is private | Read from the stored setting in the same step (D-5). `IDLE_LIMIT_MS` stays as the default |
| Invitation life | `shared/invitation.ts` `INVITATION_TTL_MS = 7 days` (CA-09) | `invitationStore.ts` 323 (`expiresAt = decideAt + INVITATION_TTL_MS`, stored on the row) | Read from the stored setting at issue (D-6). Issued invitations keep their stored `expires_at`, so CA-34's "issued afterwards" holds by construction |
| Who may create projects | Route class: `shared/routes.ts` 776 `projectCreate` is `administratorOnly`, `bindsAccount`, with the comment "Administrator only until story 1.15 makes it person only with its setting (story 1.8, D-3)". `projectStore.ts` 124 `canCreate: admitted.seesAllProjects` ("story 1.15 changes it", 103) | `src/projects/ProjectsPage.jsx` shows Create project when `canCreate` (272); `src/admin/ProjectsAdmin.jsx` has its own Create project (story 1.12, D-4) | Class to `personOnly`, the gate deciding the setting (D-7); `canCreate` from the setting; a standard creator's Editor row (D-8) |
| Map keys | None stored. The prototype asks for a Google key per browser session (`src/App.jsx` 100, 538, 829, `MapCanvas.jsx` 678) | — | Stored encrypted; shown by its last 4 characters (D-9, D-10). Delivery to browsers and removing the dialog stay story 2.7's |

## The installation object

| Area | Where | What it gives this story |
|---|---|---|
| Stores and order | `Installation.ts` 326–366 (constructor) | A `SettingsStore` built right after the set-up store and before the sign-in store; the sign-in store, gate, invitation store and project store receive it (D-2) |
| One await, then one step | `Installation.ts` 978–998 `gatedWithoutProject(gate, accepts, work, prepare?)`: `prepare` runs beside `identify` (for a refused caller too: "must write nothing and cost little"), then one `transactionSync` decides and works | The settings saves: the map key's encryption is `prepare` (as `issueResetLink` 697–701 and `requireAccountTwoStep` 736–745 do), its `commit()` and the write in `work` (D-9) |
| Deployment key | `server/installation/keyGuard.ts`: `encrypt(deploymentKey, plaintext, associatedData)` answers `{ value, commit() }`; `decrypt`; `keyStatus`; refusals `deployment_key_missing` and `deployment_key_mismatch`; the Worker passes `deploymentKeyInput(env)` (`handlers.ts` 207). `server/auth/deploymentKey.ts`: AES-256-GCM, `v1.<IV>.<ciphertext>` | The map key is encrypted with it (criterion 9) with associated data naming the setting (D-9) |
| Gate | `server/installation/gate.ts` `decide` 147–190: the class rules; a `personOnly` route with no project admits any active account; `administrator_only` for a standard account on an `administratorOnly` route | D-7 adds one rule for `projectCreate`, read in the deciding step |
| Projects | `projectStore.ts` `createProject` 172–219: one `transactionSync`, the gate's actor, the `project_created` entry marked `viaAdministration` when the admitted route's class is `administratorOnly` (its comment foresees this story) | Becomes person only: the mark follows the actor's role (D-8, D-11); a standard creator gets an Editor row through `membershipStore` |
| Membership | `membershipStore.ts` 50–60 (`project_members`: role, version, `added_by`, `added_by_name`, `added_via`, `added_at`), inserts 154, 183; add, role change and removal are administrator-only routes (`routes.ts` 818–870) | The creator's Editor row (D-8); "cannot add members" holds because those routes stay administrator only |
| Activity log | `server/installation/activityLog.ts` `append(entry, at)` 253, `read` 462; `shared/activity.ts`: `ACTIVITY_KINDS` (31), `ACTIVITY_GROUPS` (7, the Kind filter), `ACTIVITY_DETAILS` (strict schemas), `describeEntry` 611, `marksOf`; `group_name` stored per entry | Two new kinds and an eighth group (D-11); the entry written in the save's step (story 1.14's D-1) |
| Refusals | `shared/refusal.ts` | One new refusal for a save over a changed group (D-12); `invalid_input` names the field for a value out of bounds (D-13) |

## Routes and the Worker

| Area | Where | What it gives this story |
|---|---|---|
| Declarations | `shared/routes.ts` `ROUTES`: `accounts` 877 (administrator-only GET), `accountRole` 902 (administrator-only POST, `bindsAccount`, `countsAsUse`, versioned), `activity` 1054 | The settings read and three saves copy these (D-2) |
| Handlers | `server/api/handlers.ts` `setup` 471 (public address from the request), `invite` 644–659, `accountResetLink` 1216–1223, `activity`, `deploymentKeyInput` 207 | The settings handlers; the maps save passes `deploymentKeyInput(env)` |
| Origin rule | `server/api/router.ts` 43, 104–111: the request's own `url.origin`, not the stored public address | Changing the public address does not change which page may call the API |

## Client

| Area | Where | What it gives this story |
|---|---|---|
| Administration | `src/admin/AdministrationPage.jsx` (435 lines; left-hand list 350–361: Users, Projects, Activity; views 363+), `administrationAddress.js` (`USERS_PATH`, `PROJECTS_PATH`, `ACTIVITY_PATH`, `administrationView`) | `/administration/settings` and the list item (D-14); `tests/administration-address.test.mjs` gains its cases |
| A section that reads itself | `src/admin/ActivityPage.jsx`, `ProjectsAdmin.jsx` and their clients (`activityClient.js`, `projectsAdminClient.js`): loading, failure and Try again, `onSessionLost`, `onAccountChanged`, the standard user's text | The Settings section follows them |
| Saves with a version | `src/admin/UserDetail.jsx`, `usersClient.js` (role and name changes with the version read; story 1.10's "not saved:" lines) | The pattern for a group's save and its refusals |
| Projects list | `src/projects/ProjectsPage.jsx` (`canCreate` 45, 272), `projectsClient.js` 72–81, `CreateProjectForm.jsx` | A standard user sees Create project when the setting allows (D-8) |
| Sign-in page | `src/admin/SignInPage.jsx` 67–72 (`Frame` shows the name), 627 (`Sign in to ‹name›`), name from the session read | A changed name shows without client change; a browser test proves it (criterion 3) |

## Tests

| Area | Where | What it gives this story |
|---|---|---|
| Server tests | `server-tests/` (Vitest in Cloudflare's runtime), `helpers.ts`, `signin-helpers.ts`; `deployment-key.test.ts` (key states); `activity-secrets.test.ts` (searches both log tables for every secret, its stored forms and secret-bearing values) | Settings store and route tests; the secrets search gains the map key, its ciphertext and the settings save (D-15) |
| Unit tests | `tests/` (`node --test`) | The shared bounds and unit conversion; the page's rules; `describeEntry` for the new kinds |
| Browser tests | `browser-tests/` (`administration.spec.mjs`, `admin-projects.spec.mjs`, `activity.spec.mjs`, `projects.spec.mjs`, `membership.spec.mjs`, `signin.spec.mjs`); `playwright.config.mjs` 30–39: every ordinary file of a project shares one server, one worker | Spec 4's and 6's files; a setting a test changes must be put back (D-19) |

## Older tests at risk

- Server tests that import `IDLE_LIMIT_MS` or `INVITATION_TTL_MS` (`account-deactivation`, `account-store`, `activity-signin`, `gate`, `invitation-routes`, `invitation-rules`, `invitation-store`, `session-list-store`, `session-store`, `signin-store`): the constants stay as the defaults, and an installation with no saved setting behaves exactly as before, so they pass unchanged; spec 3 runs them.
- `server-tests/route-classes.test.ts` and `signin-declarations.test.ts` (class tables, administrator-only list): four routes are added (specs 1, 2, 3, 5) and `projectCreate` moves to the person-only list (spec 4); `account-store.test.ts`' operations list gains each operation in the same specs.
- `server-tests/project-routes.test.ts`, `project-store.test.ts`, `activity-administration.test.ts`: a standard user's create was `administrator_only` by class; it stays refused, now by the gate's setting rule with the same code; `project_created`'s mark now follows the role (spec 4).
- `shared/activity.ts` tests that count 31 kinds or 7 groups (`tests/activity-describe.test.mjs`, the page's Kind filter in `activity.spec.mjs`): the counts become 33 and 8: spec 1 changes them and updates `browser-tests/activity.spec.mjs`' Kind list (38–41) and runs it.
- `browser-tests/administration.spec.mjs`, `admin-projects.spec.mjs`, `project-members.spec.mjs`, `activity.spec.mjs`: the left-hand list gains a fourth item; locators that count or name items must still find theirs (spec 6 runs them).
- `browser-tests/projects.spec.mjs` 734 ("no Create project" for a standard user) and `membership.spec.mjs`: pass only while the setting is off, so spec 4's and 6's files put it back after each test (D-19).
