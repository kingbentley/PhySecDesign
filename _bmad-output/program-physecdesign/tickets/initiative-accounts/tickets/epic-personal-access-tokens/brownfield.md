# Story 1.19: brownfield

What exists at `2eb16e5`, read from the code on 2026-12-19, and what this story does with it: **extends**, **generalises** or **leaves alone**. Paths are under `site-studio/`. Line numbers are a guide.

## 1. Routes and the router

- `shared/routes.ts`: every route declares one of seven classes; `declareRoute` checks the declaration when the module loads. **Extends**: a draft-change route must have `operationId` in its input (D-13); five new routes.
- **In production only `projects` and `project` are read routes, and no route is a draft change.** The test build has `testProjectRead`, `testProjectChange` and `testPersonOnly` (`shared/testRoutes.ts`), and one each for reviewer link and update secret, which the router refuses whatever is sent.
- `server/api/router.ts` `handleApi`: finds the route, checks its class, the origin rule (`isOriginChecked`), the input, records use (`countsAsUse`), builds the gate input from cookies, runs the handler, checks the reply. **Generalises**: a token request on a gated route leaves this path after the class check for `admitToken`, skips the origin rule and the use, and gets a gate input with a token's hash and no cookies. A reply's schema is checked after the work is committed, so every bound in it must fit what the store may answer.
- `server/index.ts` logs `request_failed` with the path only. It logs no query string. **Leaves alone.**
- `server/http.ts` `refusalBodyResponse` sets `Retry-After` from the body. **Extends**: `WWW-Authenticate: Bearer` on `token_not_accepted`.
- `OperationRefusal` carries a code, a field and a wait, no text. A message with the installation's maximum (`token_expiry`) is made in the handler from a value the operation answers.
- Some comments in `routes.ts` still say that the gate does not enforce classes yet. They are out of date; build 5 corrects those it touches.

## 2. The gate (`server/installation/gate.ts`)

- `identify(gate)` hashes the cookie (the one await); `decide(caller, decideAt, accepts)` is synchronous and runs inside the operation's own step. **Generalises**: a caller is a session or a token's hash.
- `decide` gives an administrator `membership: "editor"` and `seesAllProjects: true`. For a token both come from the stored membership row alone (CG-10).
- `Admitted.session` is used by `signInStore.ts` (1650, 1702), `twoStepStore.ts` (551, 644, 820) and `accountStore.ts` (228), on person-only routes. It becomes null for a token; one helper in the gate answers it or refuses, so that none of them assumes.
- `projectStore.ts` `listProjects` branches on `seesAllProjects` and answers `canCreate` from the role. **Extends**: filtered by the token's projects; `canCreate` is false for a token (CG-24).
- `twoStepRule.ts` exports `twoStepOwedSql` for exactly this story (1.16's D-7).
- `tests/access-checks.test.mjs` refuses access decisions outside the two gate files, with a list of allowed uses and their counts. `admitToken`'s decisions therefore belong in `gate.ts`.

## 3. The actor and the records

- `shared/actor.ts`: `via` is `z.null()`; `viaText` already writes a wider value. All stores write `via` through it (projects, members, invitations, reset links, settings, Activity). **Extends** the type to `{ tokenId, tokenName }`.
- `activityLog.ts` keeps `actor_via` as text of at most 1,000 characters; `shared/activity.ts` answers it as that text. `activityExport.js` (71) writes it raw into its Via column: it would show JSON. **Changes**: the read answers the token's name and id, the page and the export show the name.
- Kinds, details, groups, marks and words are in `shared/activity.ts`; an actor kind a version does not know is shown as unknown. **Extends** with four kinds, one group and the actor kind `installation`.
- `tests/activity-append-only-sweep.test.mjs` allows no delete or second writer of the log.

## 4. Accounts, projects and settings

- `accountAdminStore.ts` `deactivate` (331) ends sessions and cancels links in one step: the token store joins that step. An account that is not active cannot own a live token afterwards, since creating one needs a session.
- `membershipStore.ts` `removeMember` is the only way a membership ends.
- `resetLinkStore.ts` `use` (437) and `adminRecoveryStore.ts` `use` (339) each end sessions in one step through `endAllSessions`. `accountAdminStore.ts` `changeEmail` and `signOut` use the same function, so tokens must not be ended inside it (D-3).
- `twoStepStore.ts` `accountCheck` counts a password check for an action and answers a ticket. The ticket table's CHECK names its three purposes; story 1.6 added a table of its own for the password change (44–45), which `deleteAccountChecks` (355) and `prune` (427) name. D-2 does the same, in those two places too. The completion's checks are in `accountStore.ts` (231–240).
- `settingsStore.ts`: each group has a version, compares it first, and logs each change through `recordChanges`. `EmailStore` shows how a group has its own table. `SETTING_LABELS` and `settingValueWords` in `shared/settings.ts` word the changes.
- `ObjectBase`'s `AlarmSchedule` holds one due time for each kind of work; `emailJob.ts` is the model. A kind leaves the schedule only after its handler ended well, and only if its due time is still the one that fired: a job that sets that same time again loses it (`moveTo`, 111).
- `accountsReply` and `accountDetailReply` (`shared/accounts.ts`) are strict: a new field changes both sides and their tests.

## 5. The pages

- `src/account/MyAccount.jsx`: a `PanelDialog` with four sections; nothing closes while a request runs (`onBusy`); a same-account sign-in in place keeps chosen views (`KEPT_VIEWS`). **Extends** with a fifth section. The Create panel is a second `PanelDialog` above it; `modalLayer.js` gives keys to the top one only. That combination is not used today: build 10 tries it first.
- `src/admin/InvitePanel.jsx` `InviteResult`: the model for a value shown once with Copy.
- `src/admin/SettingsPage.jsx`: four groups with one save each; `ConfirmDialog` (1203) uses no shared dialog class, a listed exception. Build 11 uses it as it is.
- `src/admin/UsersTable.jsx`, `UserDetail.jsx`, `usersClient.js` (texts): seven columns and inline steps before a change. `membersClient.js` (47) holds the line of D-21.
- `src/admin/ActivityPage.jsx`, `activityRules.js` (`appliedFilters`), `activityClient.js`: the filters.

## 6. The client's address

- `server/api/clientAddress.ts` `clientAddressKey` and `handlers.ts` `requestPlace` read `CF-Connecting-IP`. Nine handlers use the first. **Generalises** (D-11): one function finds the address for both.
- The local test runtime gives the header, and tests set it (`browser-tests/test-addresses.mjs`).

## 7. Measured for this spec (2026-12-19)

With workerd 1.20261117.1 from the repository's own dependencies and a probe Worker in a temporary folder. No outside server was called.

| Request | What the Worker saw |
|---|---|
| plain | `request.cf` is `{ "clientIp": "127.0.0.1:58489" }`; no `CF-Connecting-IP`, no `X-Forwarded-For` |
| with made-up `CF-Connecting-IP` and `X-Forwarded-For` | both headers as sent; `cf.clientIp` still the connection's address and port |
| two `Authorization: Bearer` headers | one value, joined by a comma and a space |

So the notes in `clientAddress.ts`, `handlers.ts` (215) and `httpsRedirect.ts` that workerd supplies no `request.cf` are wrong. `httpsRedirect.ts` behaves correctly all the same, since it looks for `tlsVersion`.

Not measured: an IPv6 connection (build 1 looks at its form first); anything on Cloudflare; Docker's network; a connection over a Unix socket, which may have no address. From its source, the local test runtime replaces `request.cf` with its own and fills in `CF-Connecting-IP` only when it is missing, so the browser tests' addresses should keep working (read, not run).

## 8. Guards that must change, and only so far

- `server-tests/route-classes.test.ts` (the classes of all routes), `signin-declarations.test.ts`, `gate-input-and-via.test.ts`: the new routes, the token in the gate input, `via`.
- `server-tests/activity-secrets.test.ts`: the new tables, and columns classified (deferred row 1205).
- `server-tests/host-config.test.ts`: `TRUSTED_PROXIES`, `redact_query_string`.
- `browser-tests/activity.spec.mjs` (`KINDS`, 39): the Kind filter lists every group, so it gains "Access tokens" in build 3. `browser-tests/test-addresses.mjs`: each new file that fails a password.
- `tests/route-class-build.test.mjs` runs `tests/fixtures/`: build 8's type case.
- `server-tests/settings-*.test.ts`, `account-users-read.test.ts`, `tests/activity-describe.test.mjs`, `settings-rules`, `settings-client`, `users-client`, `members-client`: exact lists, reply shapes and texts.

Any other change to an earlier test is listed in its build record with the reason.
