# Brownfield notes: the code story 1.11 changes

What stories 1.1 to 1.10 left in `site-studio/`, read on 2026-12-04 at `ab71555` (`develop`, story 1.10 merged by pull request 21). Paths are under `site-studio/`; line numbers as read that day, by a read-only survey subagent and checked by hand at the anchors marked ✓. Nothing here is built for story 1.11. **None of these exists yet:** a reset link, a two-step requirement, a notice shown once at sign-in, a route that cancels one invitation, server-side revision restore.

## Invitations (the pattern a reset link follows)

- **Table** (`server/installation/invitationStore.ts` SCHEMA 79–99): `invitations(secret_hash PK, email UNIQUE, name, role, inviter_id, inviter_name, inviter_via, issued_at, expires_at indexed, cancelled_at)`; `invitation_projects(invitation_hash, project_id, role)`. `INVITATION_PRUNE_BATCH = 20`; expired rows pruned only by a successful create or accept (`prune`, 188).
- **Secret** (standing rule 14): `SECRET_BYTES = 32` (77), `newInvitationSecret` (160, base64url, 43 characters), `invitationSecretHash` (155) = `sha256Hex` from `server/auth/session.ts`; `secretHashField` (102). The Worker hashes the secret; the object sees it only when it makes it. `shared/invitation.ts`: `INVITATION_TTL_MS` (33), `INVITATION_SECRET_LENGTH`, `isWellFormedInvitationSecret` (45: malformed answered without the object), `acceptInput { secret, name, password }` (85), `passwordRules(password, email)` (108).
- **Lookup**: `liveInvitation` (219): `secret_hash = ? AND expires_at > ? AND cancelled_at IS NULL`; every other case is `invitation_unusable` (410), one code (comment 64–65: "story 1.11 gives cancelled links their own wording").
- **Store**: `createInvitation` (252; deletes any earlier row for the email, 279–280, a cancelled one included), `cancelSentBy(inviterId, now)` (312 ✓; called by `deactivate` and by a demotion in `changeRole`), `liveInvitations` (324–345, the Users read, no id: the page keys rows by email), `invitationInfo` (348 ✓), `acceptInvitation` (372: insert user, `memberships.addFromInvitation`, delete invitation, `signIn.writeSession`, prune, one `transactionSync`). No route cancels one invitation; no read or accept checks the sender's state.
- **Routes** (`shared/routes.ts`): `invite` (521), `invitationRead` POST `/api/v1/invitations/read` (535, public, `appOriginOnly`), `acceptInvite` POST `/api/v1/invitations/accept` (545, public, `appOriginOnly`, `readsSessionCookie`, `countsAsUse: false`). Handlers (`server/api/handlers.ts`): `invite` (518; link `${publicAddress}/invite#${secret}`, 531), `invitationRead` (537), `acceptInvite` (554: queue room check → shape → `invitationInfo` → `passwordEqualsEmail` → `hashPassword` → `acceptInvitation`). Operations: `Installation.ts` 607–629.
- **Origin rule**: `server/api/router.ts` 42 refuses `origin_refused` when `isOriginChecked(route)` (`routes.ts` 146: `appOriginOnly` or any gated non-GET) and not `isFromAppOrigin` (104: `Origin` equal to the URL's and header `x-site-survey-design: 1`, `APP_HEADER` 121).
- **Page**: `src/admin/invitationAddress.js` (imported first in `main.jsx` 4) keeps `location.hash` in memory at `/invite`, calls `history.replaceState` (17–21) and reloads on `hashchange` (25–29); `isInvitePath` (11). `server/index.ts` `INVITE_PAGE_PATHS` (21) and `withInvitePagePolicy` (38–44) add `referrer-policy: no-referrer`. `src/admin/InvitationPage.jsx`: views `reopen` (60), `unusable` (70: the message split into heading and detail), `unknown`/`updating` (`CannotCheck`, 80), `form` (`AcceptForm` 159: name, password, again, hidden username), `offer` (`Offer` 116, "Protect your account", lazy `src/account/TwoStepSetup.jsx`, "Skip for now" → `location.replace('/')`); `accepted()` (315) reads two-step state first. `src/admin/invitationRules.js`: `ruleItems` (32), `checkAcceptFields` (63), `ACCEPT_FIELD_MESSAGES` (17), `expiryWording` (80), `expirySentence` (89). `src/admin/invitationClient.js`: `readOutcome` (128), `acceptOutcome` (152), `readInvitation` (190), `submitAccept` (197); timeouts 10 s and 30 s. `main.jsx` 1338–1340 renders the page at `/invite` before the session read; lazy import 94; several reload guards skip `/invite` (663, 736, 858, 1270, 1287).

## Two-step (`server/installation/twoStepStore.ts`)

- **Tables** (SCHEMA 92–135): `two_step(account_id PK, secret_ciphertext, last_step, turned_on_at)` (a row means On), `two_step_setups(account_id PK, setup_id, secret_ciphertext, expires_at)` (10 minutes), `recovery_codes(code_hash PK, account_id, made_at)` (16 Crockford characters, `sha256Hex`, `recoveryCodeHash` 280, used by `DELETE … RETURNING` in `useRecoveryCode` 402), `account_check_tickets` (purpose `turn_on|turn_off|fresh_codes`), `account_password_tickets`.
- **Functions**: `twoStepState` (513), `accountCheck` (555; refuses `two_step_already_on` / `two_step_off` before counting the password; purpose `turn_off` branch near 592), `startTwoStep` (650), `confirmTwoStep` (708), `turnOffTwoStep` (765; deletes `two_step`, set-ups and codes, 781–783), `renewRecoveryCodes` (797); helpers `deleteSetups` (397), `deleteAccountChecks` (391), `storeRecoveryCodes` (432). `ACCOUNT_CHECK_ROUTE_OF_PURPOSE` (170).
- **Routes** (personOnly, no page binding): `twoStepState` GET `/api/v1/account/two-step`; `twoStepStart`, `twoStepConfirm`, `twoStepTurnOff`, `twoStepRecoveryCodes` POST under it, each `countsAsUse`. Operations `TWO_STEP_ROUTES` (`Installation.ts` 193), `ACCOUNT_ROUTES.accountCheck` (185). Reply `twoStepStateReply { enabled, recoveryCodesRemaining, availability, email }` (`routes.ts` 290).
- **Second step**: `signInStore.complete` (950; the two-step branch at 985) writes a pending row when `twoStep.secretRow(user.id)` exists; `secondStep` (1068) answers `second_step_expired` once the `two_step` row is gone, so a two-step reset fails a step under way without new code (D-13 still deletes `signin_pending`).
- **Requests**: writes go through `src/admin/postJson.js` `postJson` (44), except `src/projects/projectsClient.js` `createProject` (161). Reads have no shared helper: `usersClient.js` has its own `getJson` (152) for `readUsers` and `readDetail`; `projectsClient.js` `readProjects` (128) and `readProject` (227), `accountClient.js` `readAccount` (249), `twoStepClient.js` (an internal read near 240), `setupState.js` `readSession` (117) and `sessionUse.js` `sendUse` (51) each call their `fetcher` directly.
- **Page**: My account is a dialog (`src/account/MyAccount.jsx`): two-step section 965, `Overview` 606, `StateChip` 45, `TurnOffForm` 540, `FreshCodesForm` 466. `TwoStepSetup.jsx` (default export 211, `RecoveryCodes` 169). `src/account/twoStepClient.js` (URLs 18–22).
- **No "required" concept** exists in `server/`, `shared/` or `src/`.

## Sign-in, waits and sessions (`server/installation/signInStore.ts`)

- **Waits** (SCHEMA 236–257): `signin_email_failures(email_key PK, failures, last_failure_at, clears_at)`, `signin_marker_failures(marker_id PK, …)` ✓ (keyed by a random marker id; no account column), `signin_address_failures`. `emailKey(email)` (668, an HMAC of the normalised email), `countingInputs` (768), `countAttempt` (783), `clearCounts` (851), `clearEmailCount(emailKey)` (1383 ✓, used by the email change). Markers: `marker_floors(account_id PK, not_before)` (222 ✓), `setMarkerFloor` (1486 ✓), `markerAboveFloor` (1476); the password change sets the floor (`accountStore.ts` 214).
- **Sessions**: `writeSession` (1211 ✓; tombstones the presented session, writes `users.last_signed_in_at`), `endSessionsForDeactivation` (1330 ✓; keeps hashes in `sessions_deactivated`, then calls `endAllSessions`), `endAllSessions(accountId)` (1368 ✓; sessions with details, pending second steps, sign-in tickets, account checks and password tickets, set-ups; no hash kept), `endOthersAndRotate` (1298).
- **Replies**: `SignInCompleted { kind, identifier, sessionToken, marker, account { id, name }, signedInAt }` / `SignInPending` (381–401). Page replies `signInReply` = `{ name } | { secondStep: true }` (`routes.ts` 284), `secondStepReply` = `{ name }`; handlers `signIn` (399), `secondStep` (454). **No notice shown once** exists.
- **Session read**: `session` GET `/api/v1/session` (`routes.ts` 454), `sessionReply` (264) `.strict()`: `{ signedIn: false, installationName } | { signedIn: true, name, accountId, role, installationName }`; any new field goes into the schema. Server `sessionInfo` (1543), handler `session` (362).
- **Password change**: `accountStore.ts` `changePassword` takes a ticket whose `hash_identity` is stored but not compared (deferred row R3); `checkedAccount` compares it and refuses `account_password_wrong`.

## The gate and declarations

- **Object half** (`server/installation/gate.ts`): `identify` (113) is the only await; `decide(caller, decideAt, accepts)` (123 ✓): wiring fault `internal_error`; live session (`sessionAccount` 168) or `access_changed` (`endedByDeactivation` 187) / `not_signed_in`; page binding `account_changed`; `administrator_only`; project rules. `Admitted` (79). D-16's check goes after the live-session check. Ungated functions (`sessionInfo`, `recordUse`, `endSession`) and public routes are outside it.
- **Worker half** (`server/api/gate.ts`): `classRefusal` (19), `gateFor` (36).
- **Wrappers** (`Installation.ts`): `gatedWithoutProject` (711: identify plus optional `prepare` → `decideAt` → `transactionSync(decide + work)`), `gated` (733). `ACCOUNT_ADMIN_ROUTES` (144), `INVITATION_ROUTES` (207). Stores are built in order at 242–271.
- **Declarations** (`shared/routes.ts`): `ROUTE_CLASSES` (54), `GATED_CLASSES` (59), `declareRoute` (195), `checkDeclaration` (210): `bindsAccount` only on personOnly or administratorOnly with `accountId`; `appOriginOnly` and `readsSessionCookie` only on public; `countsAsUse` required on non-GET routes that get the cookie.
- **Source sweep** (`tests/access-checks.test.mjs`): `RULES` (42–52, the gate-code pattern), `GATE_FILES` (40), `ALLOWED` (59–126, exact counts, e.g. `twoStepStore.ts` accountCheck 1, earlyAdmitted 2, confirmTwoStep 1; `signInStore.ts` liveSessionAccount 1, sessionInfo 1, recordUse 1). A new gate code is added to the pattern (D-16).
- **Route tests**: `server-tests/route-classes.test.ts` `EXPECTED_CLASSES` (37), the public list (161–165), the `projectField` and sorted `bindsAccount` lists (167–197), `ACTOR_KEYS` (82: `actor`, `createdBy`, `addedBy`, `inviterId`, `via` forbidden in inputs); `server-tests/signin-declarations.test.ts` (origin 41, public flags 54, `countsAsUse` 171, request context 218+).

## Account administration (story 1.10)

- `server/installation/accountAdminStore.ts` (no table of its own): `accounts(now)` (128; `USERS_READ_LIMIT + 1`, `NAME_ORDER`, `liveInvitations`, active-administrator count; two-step from `EXISTS two_step`, 99), `detail` (161), `changeRole` (181), `deactivate` (222 ✓: `checked` → last administrator → `active = 0, version + 1` → `endSessionsForDeactivation` → `cancelSentBy`), `reactivate` (249), `rename` (263), `changeEmail` (277 ✓: `clearEmailCount`, `endAllSessions` when active; checks `cancelled_at` for `account_email_invited`, 283), `signOut` (297), `checked` (305).
- `shared/accounts.ts`: `accountEntry` (35), `USERS_READ_LIMIT = 2000` (40), `usersReadEntry` (47: `twoStep`, `lastSignedInAt`, `projectCount`), `usersReadInvitation` (56: `email, name, role, expiresAt, invitedBy, projectCount`, no id), `accountsReply` (75), `accountDetailReply` (92), `accountStateInput` (103), `accountSignOutInput` (119). Handlers around `handlers.ts` 835 and 881 (`usersReadEntryReply` 158, `usersReadInvitationReply` 163).
- **Page**: `src/admin/AdministrationPage.jsx` (latch 63–65; Users section with "Invite a person" and lazy `InvitePanel` 112–135; `UserDetail` 244; `UsersTable` 261; panel 284). `src/admin/UsersTable.jsx`: `StateChip` (18), `RoleChip` (27), account rows (56–70: two-step is plain text `twoStepText`, `usersClient.js` 45, not a chip), Invited rows (71–81, no action column). `src/admin/UserDetail.jsx`: `Line` (54), `Step` (65), `Memberships` (81), `confirm` state (110: `null|'role'|'deactivate'|'email'|'signOut'`), `STEP_SECTIONS` (47), `NO_LINES` (44), header (525–535, no two-step shown), status line (537), sections Name (539), Email (552), Installation role (571), Sessions (587, active only), Account (601). `src/admin/usersClient.js`: `USERS_MESSAGES.columns` (27), `readUsers` (179), `ACCOUNT_CHANGE_URLS` (195), `accountChangeInput` (208), `notSaved` (228), section names (238), `DETAIL_MESSAGES.status` (248), `readDetail` (317), `changeOutcome` (337), `sendAccountChange` (375), `mergeEntry` (392). `src/admin/InvitePanel.jsx` `InviteResult` (256–297: read-only link field selecting on focus, "Copy link" with `navigator.clipboard.writeText`, `COPY_FAILED` 20) is the link panel D-19 reuses.
- **Session-ended pattern**: `main.jsx` `Signed` (390–455) picks review link, `ProjectPage`, `AdministrationPage`, else `ProjectsPage`; `SignInPage.jsx` calls `onSignedIn({ name })` (272, 522) and handles `secondStep` (280); `main.jsx` `signedInFromPage` (1106, 1354) reads the session again. D-6's notice and D-14's offer arrive through these.

## Schema and data format

- `shared/release.ts` 23 `DATA_FORMAT_VERSION = 1`. Each store creates its tables in its constructor with `CREATE TABLE IF NOT EXISTS`; no `ALTER TABLE` exists. New columns on `users` (`setupStore.ts` 82–98) and `invitations` reach only re-created installations (precedent: `last_signed_in_at`, `version`, `cancelled_at`).

## Tests to know

- Server: `invitation-store`, `invitation-routes`, `invitation-rules`, `invitation-page-text`, `account-demotion-invitations`, `two-step-store`, `two-step-routes`, `second-step-store`, `signin-store`, `signin-routes`, `session-store`, `account-admin-store`, `account-admin-routes`, `account-admin-changes`, `account-deactivation`, `account-users-read`, `users-client-routes`, `account-store`, `gate`, `gate-routes`, `route-classes`, `signin-declarations`; helpers `server-tests/signin-helpers.ts`, `two-step-fixtures.ts`, `totp-codes.ts`.
- Unit: `tests/invitation-client`, `invitation-address`, `administration-address`, `users-client`, `signin-client`, `access-checks`.
- Browser: `administration.spec.mjs`, `user-detail.spec.mjs`, `users-invite.spec.mjs`, `invitation.spec.mjs`, `two-step.spec.mjs`, `second-step.spec.mjs`, `signin.spec.mjs`, `account*.spec.mjs`; helpers `invite-helpers.mjs`, `two-step-helpers.mjs` (`turnOnThroughApi`, `currentCode`, `signInWithPassword`, `expectAccessible`, `watchFocusOnAppear`), `test-addresses.mjs` `FILES` (22–31; a new file making refused sign-ins needs a number).

## Earlier tests this story may change

| Test | Spec | Why |
|---|---|---|
| `account-users-read.test.ts`, `account-admin-routes.test.ts`, `users-client-routes.test.ts`, `tests/users-client.test.mjs` | 1, 3 | the Users read's and detail's new fields |
| `account-admin-changes.test.ts` | 1 | `account_email_invited`'s new text; an email change cancelling reset links |
| `account-deactivation.test.ts` (303–311), `invitation-projects.test.ts` (234–247), `account-demotion-invitations.test.ts` | 1 | a cancelled sender's invitation answers `invitation_cancelled`; deactivation and demotion cancel reset links (issued and own) |
| `invitation-store.test.ts`, `invitation-routes.test.ts`, `invitation-page-text.test.ts`, `tests/invitation-client.test.mjs` | 1 | cancelled rows answer `invitation_cancelled`; `link_id` |
| `browser-tests/account-state.spec.mjs` "Demoted with link shown" (467) | 1 | the link now shows `invitation_cancelled`'s text |
| `browser-tests/user-detail.spec.mjs` (46) | 1 | `account_email_invited`'s new text |
| `route-classes.test.ts`, `signin-declarations.test.ts` | 1, 2, 3 | the new routes |
| `signin-routes.test.ts`, `second-step-routes.test.ts`, `session-store.test.ts`, `tests/signin-client.test.mjs` | 2, 3 | the replies' optional notice and offer; `sessionReply`'s new field |
| `account-store.test.ts` | 2 | `hash_identity` compared; own password change cancels reset links |
| `two-step-store.test.ts`, `two-step-routes.test.ts`, `gate.test.ts`, `tests/access-checks.test.mjs` | 3 | the requirement, the new gate refusal, the sweep's pattern |
| `tests/invitation-address.test.mjs` | 4 | `/reset`, query strings |
| `browser-tests/user-detail.spec.mjs` (R12–R14 tests only) | 5 | story 1.10's leftovers |
| `browser-tests/invitation.spec.mjs` (run, unchanged) | 7 | the offer extracted from `InvitationPage.jsx` |

## What each spec changes

| File | Spec | Change |
|---|---|---|
| new `shared/resetLink.ts` | 1, 2 | TTL, secret and link-id shapes, inputs and replies |
| `shared/accounts.ts` | 1, 3 | reset links and link ids in the Users read and detail (1); `twoStepRequired`, require input (3) |
| `shared/invitation.ts` | 1 | the cancel input |
| `shared/routes.ts` | 1, 2, 3 | `accountResetLink`, `accountResetLinkCancel`, `invitationCancel` (1); `resetLinkRead`, `resetLinkUse`, the replies' notice and offer (2); `accountTwoStepReset`, `accountTwoStepRequire`, `sessionReply`, `twoStepStateReply` (3) |
| `shared/refusal.ts` | 1, 2, 3 | `reset_link_cancelled`, `invitation_cancelled`, `link_gone`, `account_is_yours`, `account_email_invited` text (1); `reset_link_unusable` (2); `two_step_setup_required`, `two_step_required`, `two_step_self_required` (3) |
| new `server/installation/resetLinkStore.ts` | 1, 2 | table, issue, cancel, cancel by account and by issuer, live list, prune (1); read and use (2) |
| `server/installation/invitationStore.ts` | 1 | `link_id`, cancel one, cancelled refusal, refusal order |
| `server/installation/accountAdminStore.ts` | 1, 3 | read fields, deactivation, demotion and email change cancel (1); two-step reset and requirement (3) |
| `server/installation/setupStore.ts` | 2, 3 | `users` notice columns and `two_step_offer` (2); `two_step_required` (3) |
| `server/installation/signInStore.ts` | 2, 3 | completion answers and clears the notice and the offer (2); `sessionInfo` field (3) |
| `server/installation/accountStore.ts` | 2 | `hash_identity` compared; own password change cancels reset links |
| `server/installation/twoStepStore.ts` | 3 | reset helper, turn-off refused, offer cleared on turn-on, `required` in the state |
| `server/installation/gate.ts`, `tests/access-checks.test.mjs` | 3 | the set-up-only refusal and its pattern |
| `server/index.ts` | 2 | `/reset` in the referrer-policy paths |
| `server/installation/Installation.ts`, `server/api/handlers.ts` | 1, 2, 3 | operations and handlers |
| `server-tests/route-classes.test.ts`, `signin-declarations.test.ts` | 1, 2, 3 | the new routes |
| new server tests: `reset-links.test.ts`, `link-cancel.test.ts` (1); `reset-link-use.test.ts` (2); `two-step-admin.test.ts` (3) | 1, 2, 3 | each spec's tests first |
| `src/admin/invitationClient.js`, `tests/invitation-client.test.mjs` | 1 | `invitation_cancelled` mapped |
| `src/admin/signInClient.js`, `tests/signin-client.test.mjs` | 2, 4, 7 | parsers accept the new fields (2); the notice returned (4); the offer returned (7) |
| `src/admin/invitationAddress.js`, `tests/invitation-address.test.mjs`, new `ResetPasswordPage.jsx`, `resetLinkClient.js`, `tests/reset-link-client.test.mjs`, `browser-tests/reset-page.spec.mjs` | 4 | the reset page |
| `src/main.jsx`, `src/admin/SignInPage.jsx` | 4, 7 | `/reset` and the notice (4); the dialog, the offer and their order (7) |
| `src/admin/UserDetail.jsx`, `UsersTable.jsx`, new `browser-tests/user-detail-security.spec.mjs` | 5 | Password and Two-step sections, the chip; deferred rows R12–R14 |
| `src/admin/usersClient.js`, `tests/users-client.test.mjs` | 5, 6, 7 | the detail's changes (5); the links list (6); one call in `getJson` (7) |
| `administration.css` | 5, 6 | the detail's sections (5); the links list (6) |
| `src/admin/AdministrationPage.jsx`, new `src/admin/UnusedLinks.jsx`, new `browser-tests/users-links.spec.mjs` | 6 | the Unused links list |
| new `src/twoStepRequired.js`, `src/admin/postJson.js`, `src/projects/projectsClient.js`, `src/account/accountClient.js` (one call each), new `src/account/TwoStepRequiredDialog.jsx`, new `src/account/TwoStepOffer.jsx`, `src/admin/InvitationPage.jsx` (the offer's import), `src/account/MyAccount.jsx`, `twoStepClient.js`, new `browser-tests/two-step-required.spec.mjs` | 7 | set-up-only sessions, the offer, My account's required state |
| `browser-tests/test-addresses.mjs` | 4–7 | a number for each new file that makes refused sign-ins |
