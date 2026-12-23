# Story 1.13: brownfield (code as built at `b86911a`, read 2026-12-07)

What exists that this story uses or changes. Paths under `site-studio/`. Line numbers as read; builders re-read before editing.

## Server

| Area | Where | What it gives this story |
|---|---|---|
| Worker bindings | `server/env.ts` 8–27 | `SETUP_CODE?` and `DEPLOYMENT_KEY?` are Worker secrets, read only by the Worker. `ADMIN_RECOVERY?: string` is added beside them (spec 3) |
| Set-up code compare | `server/auth/setupCode.ts` | `setupCodeFingerprint` (SHA-256 hex), `setupCodesMatch` (normalised, hashed, `bytesEqual`); the object gets the CONFIGURED code's fingerprint, never the entered one's. Recovery copies the pattern with the secret's `codeHash` |
| Set-up counting | `server/installation/setupStore.ts` 47–80, 296–390 | Tables `setup_failures_by_address`, `setup_failures`, `setup_tickets`; `addressWaitMs`, `addressClearsAt`, `INSTALLATION_CAP` 100, `CAP_WINDOW_MS`; `acceptFingerprint` (D-7: replaced list, new fingerprint clears counts and tickets), `attempt` (refuses `setup_closed` once a user exists, so recovery needs its own entry to the same counting), `clearCounts` 318, `issueTicket` 337. Spec 2 extracts the counting and ticket steps into functions both call, set-up's behaviour unchanged |
| Set-up handler | `server/api/handlers.ts` 347–394 | The order recovery copies: configured value, hash-queue room, fingerprint, counted attempt, constant-time compare, password hash, one object step |
| Reset-link use | `server/api/handlers.ts` 649–672; `server/installation/resetLinkStore.ts` 300–352 | The read-then-use pattern, `passwordRules` with the account's email, `hashPassword` with `HashQueueBusy`, the object's one step after the email key: password columns, `cancelForAccount` 211, `endAllSessions`, `clearEmailCount`, `setMarkerFloor`, `two_step_offer` |
| Sign-in store | `server/installation/signInStore.ts` | `emailKey` 686, `endAllSessions` 1416 (sessions, pending, tickets, account checks, set-ups), `clearEmailCount` 1440, `setMarkerFloor` 1543 |
| Two-step reset | `server/installation/twoStepStore.ts` 447 | `resetForAccount`: two-step row, set-ups, two-step recovery codes, account checks, pending second steps |
| Users table | `server/installation/setupStore.ts` 94–115 | `role`, `active`, `email` (normalised by `shared/setup.ts` `emailField` 88), password columns, `two_step_offer`, `two_step_required`, `reset_notice_*` |
| Object registration | `server/installation/Installation.ts` 334 (`setupAttempt`), 344, 694 (`resetLinkInfo`), 701 (`useResetLink`) | Where the new operations register |
| Referrer policy | `server/index.ts` 21–45 | Link pages' paths answered `Referrer-Policy: no-referrer`; `/recover` added (spec 3) |
| Routes | `shared/routes.ts` 462+ (`ROUTES`), 603–624 (`resetLinkRead`, `resetLinkUse`), `appOriginOnly` 114–160 | Public, app-origin-only declarations to copy |
| Refusals | `shared/refusal.ts` 24–37 (set-up: `setup_code_wrong` 403, `setup_wait` 429, `setup_code_replaced` 409), 69–77 (reset links) | Statuses copied for the new codes |

## The deploy command

`scripts/deploy-cloudflare.mjs` (785 lines): header 1–56; `SETUP_CODE_ALPHABET`, `SETUP_CODE_LENGTH` 24 (65–67); `childEnvironment` 266; `generateSetupCode` 275; `wranglerSpawn` 679 (node on `node_modules/wrangler/bin/wrangler.js`, safe with spaces on Windows); `runWrangler` 693 (value only on standard input); `createWranglerActions` 725 (`secret put <NAME> --name <worker>`, 738); `parseDeployArgs` 650 (`--url`, `--name`). Tests: `tests/deploy-cloudflare.test.mjs` with Wrangler stand-ins. Shown on Cloudflare with Wrangler 4.164.0 by story 1.5 spec 9 (secret put, list, delete). `package.json` 19: `deploy:cloudflare`. README 21–27 (local `.dev.vars`), 62–64, 74–93 ("The deployment key on Cloudflare"). No operator script other than the deploy command.

## Client

| Area | Where | What it gives this story |
|---|---|---|
| Page choice | `src/main.jsx` ~476, ~1523–1538; lazy imports ~95–112; `CHUNK_PATTERNS` ~45–52 | No router: link pages (`/invite`, `/reset`) are drawn before the session read. `/recover` is added beside `isResetPath`, to `isLinkPath` (uses at 732, 831, 958, 1248–1268, 1465, 1482) and to the chunk list |
| Address helpers | `src/admin/invitationAddress.js` (`isInvitePath`, `isResetPath`, `history.replaceState` ~28–33) | `isRecoverPath` added; `/recover` carries no secret, so nothing is stripped |
| Reset page | `src/admin/ResetPasswordPage.jsx` (296 lines), `resetLinkClient.js` (read 10 s, use 30 s; outcome mappers ~53–93; `RESET_MESSAGES` ~23–34), `invitation.css` | The password form, rules (`invitationRules.js` ~14–37, `passwordRules`), Done view 98–107, refused view. Spec 4 extracts the password form for both pages or reuses it unchanged |
| Posting | `src/admin/postJson.js` ~58–93 | One deadline, abort to `NO_ANSWER`, the app header (`x-site-survey-design`) |
| Waits | `src/admin/waitWording.js` | ‹time› of `admin_recovery_wait` |
| Sign-in | `src/admin/SignInPage.jsx` (641 lines) | "Use a recovery code" means a two-step code (D-10); no link to `/recover` is added; the `offerTwoStep` flag after sign-in is reused |

## Tests

- Server: `server-tests/vitest.config.mjs` (one global binding `DEPLOYMENT_KEY`); per-test env as `{ ...env, INSTALLATION: scoped, SETUP_CODE: … }` (`setup-routes.test.ts` 33–49, `signin-helpers.ts` ~51–65), so `ADMIN_RECOVERY` is set per test the same way. Existing: `setup-store.test.ts`, `setup-routes.test.ts`, `reset-link-use.test.ts`, `two-step-admin.test.ts`, `route-classes.test.ts`, `signin-declarations.test.ts`.
- Unit: `tests/deploy-cloudflare.test.mjs`, `reset-link-client.test.mjs`, `browser-serve.test.mjs`, `invitation-address.test.mjs`, `access-checks.test.mjs` (imports `shared/` from Node tests).
- Browser: `playwright.config.mjs` (two projects, ports 8791–8796; `SETUP_CODE_FOR_TESTS_<ID>`, `DEPLOYMENT_KEY_FOR_TESTS_<ID>` generated at load, 50–74; `webServer.env` 115–118; `signInServers` 79); `serve.mjs` (vars file line ~90, mode 600, `--env-file`, removed on exit; strip regex in `wranglerEnvironment` 48–60); `test-addresses.mjs` `FILES` 22–33; `two-step-helpers.mjs` (`SIGN_IN_ADMIN` 122, `accountThroughApi` 161, `signInWithPassword`, `expectAccessible`); `reset-page.spec.mjs` (mocking patterns, `issueResetLink` ~70).

## Older tests at risk (spec 2)

- `server-tests/account-store.test.ts` 1190–1258: pins the sorted list of installation operations and is the standing-rule-9 restore test; it gains `adminRecoveryAttempt`, `adminRecoveryInfo`, `adminRecoveryUse` and the three tables (review S5).
- `setup-store.test.ts`, `setup-routes.test.ts`, `call-retry.test.ts` (62, 79 exercise `setupAttempt`): must pass unchanged after the counting is extracted.

## Older tests at risk (spec 4)

- `tests/invitation-address.test.mjs` 60–96 (pins `isResetPath`): gains `isRecoverPath` rows.
- The eleven files that use the second sign-in server (server b), which then holds one more active administrator with a known email: `account-state`, `administration`, `admin-projects`, `project-data`, `project-members`, `two-step-required`, `user-detail`, `user-detail-security`, `users-invite`, `users-links`, and `project-test-helpers.mjs`; several assert rows or administrator rules (review E6). `recover.spec.mjs` sorts before most of them, so they run after it.

- `reset-page.spec.mjs`, `invitation.spec.mjs`: share the link-page branch in `main.jsx` and, if the password form is extracted, its component.
- `signin.spec.mjs`, `second-step.spec.mjs`: share the second sign-in server whose vars file gains `ADMIN_RECOVERY`; the fixture administrator must stay untouched.
- `browser-serve.test.mjs`: pins `serve.mjs`'s helpers, including the strip regex.
- `setup.spec.mjs`: the first sign-in server's vars file is unchanged; checked to still pass.
