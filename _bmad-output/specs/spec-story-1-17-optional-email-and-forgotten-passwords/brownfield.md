# Story 1.17: brownfield

What exists at `2c4c7e0`, read from the code on 2026-12-17, and what this story does with it: **extends**, **generalises** (the same part now serves a second use) or **leaves alone**. Paths are under `site-studio/`. Line numbers are a guide.

## 1. Settings groups and secrets (story 1.15)

- `server/installation/settingsStore.ts`: three groups, each with its own version column in `installation_settings`. A save checks the version, then the rules, then whether anything changed, then writes, raises the version and appends one entry per change. **Extends**: a fourth group, Email, whose row is in the new `email_settings` (D-19), so `installation_settings` does not change shape. `SettingsStore.read()` (165) answers it; the save lives in `EmailStore` and follows the same order.
- `settings_secrets`: ciphertext, last 4 characters, when and by whom. `saveMapKey` (307) and `removeMapKey` (337) name `google_maps_key` inside. **Generalises**: their insert, delete and entry take the secret's name; the maps functions keep their behaviour.
- Encryption: the operation's `prepare` runs `keyAttempt(() => keyGuard.encrypt(...))` beside the gate's identity check, so a key refusal surfaces only after the gate and the version (`Installation.ts`, `settingsMaps`, 915–937). `commit()` stores the deployment key's fingerprint. **Extends** by the same pattern.
- Decryption: `KeyGuard.decrypt` exists and is used by two-step verification. Nothing decrypts a settings secret yet. **Extends**: this story is the first.
- `shared/settings.ts`: `SETTING_NAMES`, `SECRET_SETTING_NAMES`, `SETTING_LABELS`, `settingValueWords`, `settingChangeReply`, `secretAssociatedData`. **Extends** with `email_service`, `email_sender`, `email_service_key`.
- Tests that pin these shapes: `server-tests/settings-store.test.ts`, `settings-activity.test.ts`, `settings-maps.test.ts`, `tests/settings-rules.test.mjs`, `tests/settings-client.test.mjs`, `tests/activity-describe.test.mjs`.

## 2. The deployment key

- The Worker reads `env.DEPLOYMENT_KEY` and passes it in an operation's input (`handlers.ts`, `deploymentKeyInput`, 208). Story 1.5's D-22: the object never reads it from its own `env`. **Changed for the job alone** (D-4, Flag). `KeyGuard`'s fingerprint check is **left alone** and is what makes a stale key harmless.

## 3. Reset links (story 1.11), from issue to use

| Step | Where | This story |
|---|---|---|
| Secret | `resetLinkStore.ts` `prepareResetLink`: 32 random bytes, SHA-256, a separate link id | Leaves alone; the job calls it |
| Issue | `accountAdminStore.ts` 455 `issueResetLink` → `ResetLinkStore.issue` (188): cancels live links, inserts, 24 hours, entry `reset_link_issued` | Extends: a second way in for the job (1 hour, no issuer, cancels nothing yet); the administrator's issue also writes the notice's waiting row |
| Table | `password_resets`: `issuer_id` and `issuer_name` are `NOT NULL` | Changes shape (D-19) |
| Cancel | `cancelForAccount` (247): called by an issue, a deactivation, an email change, a promotion, the person's own password change and story 1.13's recovery. `cancelIssuedBy` (256): by the issuer's demotion or deactivation | Extends the first: it also drops the account's waiting requests (D-26). An emailed link has no issuer, so the second never cancels it |
| Lists | `liveLinks` (265), `liveLinkOf` (287): Users' "Unused links" and the user's detail, `issuedBy` a string | Extends: `issuedBy` may be null |
| Read | `decided` (304), `info` (336); `handlers.ts` `resetLinkRead` (731): issuer, installation, email, name | Extends: the issuer may be null |
| Use | `use` (349): one step sets the password, writes the notice, marks used, cancels the account's other links, ends every session, clears the email's count, sets the marker floor, logs `password_reset` with the issuer, prunes | Extends: for an emailed link, the notice's two columns are not written, and the entry's detail has no issuer |

The notice is `users.reset_notice_by` and `reset_notice_at`. Only three places write them: a link's use, `takeNotices` (`signInStore.ts` 1203), which answers the notice and clears it at a completed sign-in, and story 1.13's recovery (`adminRecoveryStore.ts` 359), which clears it. **Leaves the last two alone.**

## 4. Invitations (story 1.4)

- `invitationStore.ts`: the secret is made in `createInvitation` and answered once. Only its hash is stored, so the server cannot rebuild a link. `liveInvitation` (260) finds the row by hash and refuses in a fixed order. **Extends**: the emailing operation reuses it. The secret now also arrives in one administrator's request.
- `src/admin/InvitePanel.jsx` `InviteResult` (251): the heading, the link, Copy link, the expiry, "Invite another person". The link lives only in the panel's state. **Extends**: "Email it" beside Copy link.

## 5. The sign-in page (S-26)

- `src/admin/SignInPage.jsx`: two views, the password form and the second step, on the page and in the session-ended dialog (`variant="dialog"`). Line 18 says the link waits for this story, and `browser-tests/signin.spec.mjs` 163 asserts that no "forgot" text exists. **Extends**: a third view. That assertion changes.
- It learns the installation's name from the session read, which `readSession` in `src/admin/setupState.js` rebuilds field by field, through `main.jsx`. After a deliberate sign-out `main.jsx` (1299) makes the signed-out state itself. A signed-out reply is `{ signedIn: false, installationName }` (`shared/routes.ts`, 291). **Extends**: one boolean.

## 6. Sign-in waits and markers (stories 1.3, 1.5, 1.6, 1.16)

`clearEmailCount` (1613), `setMarkerFloor` (1725), `endAllSessions` (1589) and `dropMarkersUnderWay` (1741) in `signInStore.ts`. A reset's use calls the first three. **Leaves alone.** "Forgot password" neither raises nor clears a sign-in count, so it can neither lock an account nor unlock one.

## 7. Alarms and jobs

- `server/objects/alarmSchedule.ts` and `ObjectBase.runDueWork`: one alarm, a table of due times by kind, a handler per kind. A kind leaves the table after its handler only if its due time was not moved meanwhile. So a request that arrives during a run must move the time: one that kept the old, past time would lose its row (build 4's `wake`). A kind with no handler waits a minute and is tried again, which covers a rollback. No product code registers a handler yet (`server-tests/alarm.test.ts` alone does). **Leaves alone**; this story registers the first.
- `schedule()` overwrites the kind's due time, then sets the alarm after an await. The waiting row and the due time are written with no await between them. If the alarm itself were lost, the next request sets it again.

## 8. The network address key

`server/api/clientAddress.ts` `clientAddressKey`: IPv4 whole, IPv6 by /64, otherwise `unknown`. Story 1.3's D-11: no limit applies to `unknown`. **Leaves alone** and reuses.

## 9. The password hash queue

`hashQueue` in `handlers.ts` `resetLinkUse`: refuses `signin_busy` when full, then hashes. **Leaves alone.** An emailed link's use goes through it unchanged. "Forgot password" hashes nothing.

## 10. The activity log (story 1.14)

- `shared/activity.ts`: 33 kinds in 8 groups, each with a strict detail. `activityLog.ts` `append` (253) accepts an account, the host, a link holder or a code holder as the actor; a network address acts only in failure entries. **Extends**: two kinds, the issuer-free `password_reset`, and a network address as an `append` actor.
- The log is append-only for the life of the installation, so anything a stranger can cause must be bounded (D-6).
- `server-tests/activity-secrets.test.ts` classifies every table and searches both log tables for every secret. **Extends**: five tables, the service key, an emailed link and a typed email.

## 11. Calling the object, and outgoing requests

`server/objects/call.ts` runs an operation a second time when the object stopped for another release, because that stop has always come before any write. A send lasting seconds breaks that. **Extends** with an option (build 2).

Outgoing requests: none today. The only `fetch` calls under `server/` go to the app's own assets and to the object itself. This story adds the first. `deploy/selfhost/config.capnp` defines no network service, so the runtime's default applies: public addresses only, with the usual certificate authorities. **Leaves alone.**

## 12. Guards that must stay green

`tests/access-checks.test.mjs` (no access check outside the gate; one copy of the two-step rule), `tests/ui-boundary.test.mjs`, `tests/shared-class-pairs.test.mjs`, `tests/style-tokens.test.mjs`, `tests/activity-append-only-sweep.test.mjs`, `server-tests/host-config.test.ts`.

## 13. Earlier tests that change, and why

| Test | Change |
|---|---|
| `browser-tests/signin.spec.mjs` 163 | asserts the control's "without email" text instead of its absence |
| `server-tests/reset-links.test.ts`, `reset-link-use.test.ts`, `link-cancel.test.ts`, `account-users-read.test.ts` | the table's new columns; a null issuer |
| `server-tests/settings-store.test.ts`, `settings-maps.test.ts`, `tests/settings-client.test.mjs` | the read's fourth group |
| `server-tests/signin-routes.test.ts` and others that pin the signed-out session reply | one boolean more |
| `tests/activity-describe.test.mjs` (588 pins 33 kinds), `server-tests/activity-secrets.test.ts` (any unclassified table fails) | new kinds and tables, in builds 1, 2, 4, 5 and 6 |
| `tests/settings-rules.test.mjs` 56–57 | both lists of setting names |
| `server-tests/account-deactivation.test.ts` 300, 341; `second-step-routes.test.ts` 156 | the exact signed-out reply |
| `server-tests/route-classes.test.ts` (from 33, and near 228); `signin-declarations.test.ts` 67–116 | exact lists that every new route joins |
| `server-tests/signin-declarations.test.ts` 188, 229; `invitation-routes.test.ts` 653, 823; `invitation-store.test.ts` 872; `account-store.test.ts` 1281; `setup-store.test.ts` 657; `signin-store.test.ts` 885, 1018; `two-step-everyone.test.ts` 381; `two-step-routes.test.ts` 782; `two-step-store.test.ts` 1202 | sweeps that name `settingsMaps` and probably need each new route or operation too (found by a reviewer's reading; not run) |

Any other change to an earlier test is listed in its build record with the reason.
