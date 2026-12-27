# Story 1.19: evidence (build spec 14)

Shows, for each criterion of `acceptance-trace.md`, the test as named in its file today, the command that runs it and where it stands. Written on 2026-12-22 against the working tree of build 14 before its commit. That build makes one commit at its end, called "this build's commit" here; its parent is `5726ac8` (builds 1 to 13 merged on the story branch). Paths are relative to `site-studio/`: `S` is `server-tests/`, `U` is `tests/`, `B` is `browser-tests/`. Test names are copied from the files and cut, with "…", at a colon or a long clause. No token, password, code, key or cookie value is written here.

Corrected later on 2026-12-22, with the whole-story review's fixes (`review-fixes.md`, which has that commit's own runs): row 24, the `email.spec.mjs` run under "Runs that failed", entries (a), (b) and (d), two points of "What is not shown", the paragraph on the README's texts, and in I7 the pointer to row 24. The results of C1 to C13 and I1 to I8 are those of build 14 and stand as they were.

The tree: C1 to C6 first ran before the fixes of this build's review. Under `site-studio/` those fixes changed three files: `README.md`, `deploy/selfhost/smoke.mjs` and `tests/selfhost-smoke.test.mjs`. No file of the app, the server or a server or browser test changed. The checks that cover them were run again on the fixed tree (C9), with the same results. C3, C7, C8 and C10 to C13 read none of the three.

Who read what: the implementer read the body of every test cited below, or, for tests made in a loop, the body of the one test and the list it runs over. It read the run record, the decisions and every build's record in this folder. For this part it ran nothing: the building session ran the commands and wrote their logs, and the results below are read from those logs. The implementer's own runs, made in the first part of this build, are listed apart (I1 to I8).

The rule for results: `Passed` means that every named test passed in every listed command. "both" means the projects `chromium` and `webkit-iphone`.

## Commands

All from `site-studio/`, on the Windows workstation, on 2026-12-22, on the working tree described above.

| # | Command | Result | Time |
|---|---|---|---|
| C1 | `npm run typecheck` | clean, exit 0 | not in the log |
| C2 | `npm test` (U) | 1,694 passed, 0 failed, 0 skipped, exit 0 | 21 s |
| C3 | `npm run test:server` (S) | 113 files: 110 passed, 3 failed; 2,441 tests: 2,432 passed, 3 failed, 6 skipped; exit 1. The three failures are email tests that no row below cites (see "Runs that failed") | 344 s |
| C4 | `npm run build` | passed, exit 0 | 11 s for the bundle |
| C5 | `npm run smoke:selfhost` | passed, exit 0, with the line "first start: agent access turned on, the projects listed with a read-only access token and no cookie, the token not in workerd's output" | not in the log |
| C6 | `npm run smoke:selfhost-address` | passed, exit 0: 8 lines `ok`, the last "the output of 4 processes holds none of 58 secret values"; on `win32 x64`, workerd 1.20261117.1 | not in the log |
| C7 | Playwright, both projects, one worker, 784 tests: `activity`, `activity-agents`, `access-tokens`, `account`, `session-in-place`, `settings`, `settings-agent-access`, `email`, `administration`, `user-detail`, `user-detail-security`, `project-members`, `reset-page`, `recover`, `user-tokens` | 763 passed, 2 failed, 3 skipped, 16 did not run; exit 1. Both failures are in `webkit-iphone`, in `email` and `recover`, and no row below cites them or a test that did not run (see "Runs that failed"). The 3 skipped are tests for `chromium` alone. Each cited browser test was looked up in the log by its name and its project | 2.4 h |
| C8 | The three files that failed in C3, run again: `email-job.test.ts`, `email-invitation-and-notice.test.ts`, `email-forgot.test.ts` | 3 files, 117 tests, all passed, exit 0 | 80 s |
| C9 | After the review's fixes: C1, C2, C4, C5 and C6 again | all exit 0: clean; 1,694 passed, 0 failed, 0 skipped; built; passed, with the line quoted in C5; passed, 8 lines `ok` | not noted |
| C10 | `email-smtp.spec.mjs`, both, which takes a really emailed link through the changed reset page ("Forgot password by SMTP (chromium)…", which is skipped in `webkit-iphone`) | 39 passed, 1 skipped (that one), exit 0 | 10.8 min |
| C11 | `recover.spec.mjs`, both, alone, after C7 | 32 passed, exit 0: the test that failed in C7 and the 15 that did not run after it among them | 3.4 min |
| C12 | `email.spec.mjs`, `webkit-iphone`, alone, after C7 | 24 passed, exit 0: the test that failed in C7 and the one that did not run after it among them | 5.7 min |
| C13 | The `email.spec.mjs` test that failed in C7, ten times, `webkit-iphone` | 10 passed, exit 0 | 4.2 min |
| R1 | The run on Cloudflare (build 13), not repeated: `deploy/acceptance/runs/tokens-2026-12-22.md` | PASS, on commit `d490f80`, not on this build's | 14 min |

What C3's log proves. Its reporter names only the files with a failure, and gives totals. So a cited server test is shown as passed by this: its file is not among the three named, and all other 110 passed. The count of 113 is of 112 files, `token-routes.test.ts` being run twice: in the project `server`, and in `production-routes`, whose build has no test routes. The 6 skipped tests are, by the code and by build 6's record, the three gate-table tests of that file for each kind of token, which need the test routes; they run in the project `server`. The log itself does not name them.

The implementer's runs in the first part of this build, on the same working tree:

| # | Command | Result |
|---|---|---|
| I1 | `npm run typecheck`, `npm test`, `npm run build` | clean; 1,694 passed; passed |
| I2 | The seven server test files this build changed | 117 passed, 0 failed |
| I3 | `npm run smoke:selfhost`, twice | passed both times |
| I4 | `reset-page.spec.mjs`, both | 42 passed, 0 failed |
| I5 | workerd with and without the line `TRUSTED_PROXIES` | without it, `trusted_proxies_missing` was logged once over five requests; with it, not at all |
| I6 | `style-capture.spec.mjs`, `chromium`, five runs | not one whole pass: see "The style capture" |
| I7 | A request with a bearer header to a self-hosted installation not yet set up | answered 500; fixed since: row 24 |
| I8 | After the review's fixes: `selfhost-smoke.test.mjs` and `outgoing-requests.test.mjs`; `npm run smoke:selfhost` | 21 passed, 0 failed; passed. With the token's random part planted in the searched output, the smoke test failed on it, as it should; the planting was undone |

## Criteria

"Shows less" says where the tests are weaker than the criterion. Three things hold for every row and are not repeated:

- The server tests run in the Workers test pool on this machine, not on a deployed Worker. Only R1 ran on Cloudflare, and only C5 and C6 under the self-hosted runtime.
- No production route is a draft change before story 2.1. Whatever is said of draft changes is shown on the gate's test route (`testProjectChange`), which exists only in the test build.
- Several browser tests are answered by the test in place of the server (a "stand-in" reply). The row says so where it matters.

| # | Test (file) | Command | Shows less | Result |
|---|---|---|---|---|
| 1 | "New installation: off, 365 days, version 1, the API address and no MCP address, with no row written" (S `agent-access-settings.test.ts`); "A new installation (criterion 1)…", "Turn on (criterion 1)…", "0, 366, -5, spaces only, ten, 1.5 and empty days…" (B `settings-agent-access.spec.mjs`, both) | C3, C7 | Nothing | Passed |
| 2 | "Rows 'Create, read only, all projects' and 'The token used for real' (criteria 2, 3, 20, 57)…", "Row 'Chosen projects; none chosen; an administrator' (criterion 2)…", "Row 'Chosen projects', a member of none, a name that is not valid, and one that holds a token's prefix…" (B `access-tokens.spec.mjs`, both); "Settings, then My account (criteria 1 and 20)…" (B `settings-agent-access.spec.mjs`, both); "Each kind and reach: the token once with its entry, the row with the hash only, one Activity entry, and the counts cleared" (S `access-tokens-store.test.ts`) | C3, C7 | On the page only a read-only token for all projects is made for real. Chosen projects are sent to a stand-in; that each kind and reach is really made is the server test's | Passed |
| 3 | "Rows 'Create, read only, all projects' and 'The token used for real' (criteria 2, 3, 20, 57)…", "Row 'Close before copying; after copying' (criterion 3)…", "Row 'Copy refused by the browser'…", "Row 'The MCP address' (D-20)…" (B `access-tokens.spec.mjs`, both) | C7 | The MCP address comes from a stand-in, there being no `/mcp`. What was copied is read back from the clipboard in `chromium` alone; in WebKit the clipboard is a stand-in and the keyboard's copy is an event the test sends | Passed |
| 4 | "Each kind and reach: the token once with its entry, the row with the hash only…", "The hash is the SHA-256 of the whole text, prefix included", "A hash is there exactly until the end and is unique", "Two hashes are equal only when every character is", "The object never receives the token or the password…" (S `access-tokens-store.test.ts`); "The object gets the token's hash, the route and the address key…" (S `token-gate.test.ts`) | C3 | Constant time is read in the code, not measured: `foundToken` (`server/installation/gate.ts`) compares the row it found by the hash with `accessTokenHashesEqual`, which ends in `crypto.subtle.timingSafeEqual`. The test shows only that the comparison is right | Passed |
| 5 | "Other ways: in a cookie, a body, another scheme: signed out…", "A value or a name that starts with ssat_, also percent-encoded, on a gated, a public and an unknown address…" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 6 | The 12 tests of "Kind x owner x class", named "${owner}, ${kind}: read ${read}, draft change ${change}…", "What the gate answers for a token…", "Reach: all; chosen with and without the project; chosen with nothing left…" (S `token-gate.test.ts`) | C3 | Nothing beyond the general points | Passed |
| 7 | "Joined later; left; Editor to Viewer; demoted; deactivated: decided by the new state on the next request" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 8 | "The list: all; chosen; an administrator: only the reachable projects with their stored roles, canCreate false", "Administrator added as a member, then removed…" (S `token-gate.test.ts`); "What a read names is what the owner's own session names, with the same role…" (S `token-routes.test.ts`); "An administrator who is no member of a project: not offered it and refused project_not_found; as a member, accepted" (S `access-tokens-store.test.ts`) | C3 | Nothing | Passed |
| 9 | "Administrator added as a member, then removed: reached, then not found, on the next request" (S `token-gate.test.ts`), added through the route `projectMemberAdd` | C3 | Nothing | Passed |
| 10 | "Kind x owner x class", as row 6 (S `token-gate.test.ts`); "${kind}, ${owner}: each route as its class says…" (S `token-routes.test.ts`) | C3 | The draft change is the test route | Passed |
| 11 | "Kind x owner x class", as row 6, whose owners are an Editor, a Viewer and administrators among others (S `token-gate.test.ts`); "${kind}, an Editor of P limited to Q, of which they are no member…" (S `token-routes.test.ts`) | C3 | The draft change is the test route | Passed |
| 12 | "${kind}: the page binding: a person-only route needs a person, whichever account the page names; the owner signed in is accepted, for their own account", "Every person-only and administrator-only route: the same sample from a signed-in administrator gets past the gate…" (S `token-routes.test.ts`) | C3 | Nothing | Passed |
| 13 | "${kind}, ${owner}: each route as its class says; a person-only or administrator-only one never runs and writes nothing", "${kind}, an administrator's on the administrator's own account…" (S `token-routes.test.ts`); "refuses an access token of either kind needs_a_person…" (S `activity-seed.test.ts`) | C3 | Nothing: the walk goes through the route list itself, and a route without a sample fails it | Passed |
| 14 | "${route.id}: succeeds with the same answer with and without a token, valid or not…", one test for each public route, and "${kind}, ${owner}: each route as its class says…" for the two closed classes (S `token-routes.test.ts`) | C3 | Reviewer-link and update-secret routes refuse a token because the router refuses every request to them today (`not_available`, `not_found`), not for its being a token. The first real route of each class must refuse one itself and test it (dated line 3) | Passed |
| 15 | "The same request twice; ten times at once: one change, equal replies", "The first reply lost, the object restarted, then again: one change", "A retry at exactly 24 h; one millisecond later…" (S `token-operations.test.ts`) | C3 | The draft change is the test route | Passed |
| 16 | "5 minutes ahead, and a second more; 24 hours old, and a second more, at the step's clock…" (S `token-operations.test.ts`) | C3 | As row 15 | Passed |
| 17 | "A row is kept until 24 hours after its identifier's time, and deleted only when the deciding time is later…", "An identifier dated 4 minutes ahead: its row kept until 24 hours after that time" (S `token-operations.test.ts`) | C3 | As row 15 | Passed |
| 18 | "The same identifier with another body: operation_reused; with another token of the same owner: a new operation" (S `token-operations.test.ts`) | C3 | As row 15. "Within one project" (D-14) cannot be shown: there is one store only, the installation's. It is a rule for the project stores of story 2.1 | Passed |
| 19 | "Actor (19): a draft change records the owner's name then, via the token; after a rename, the new name on the next" (S `token-gate.test.ts`); "is written by a store as the same text, in its own row and in the log, beside the owner's name, and read from the log as it was" (S `gate-input-and-via.test.ts`) | C3 | The first is the test route; in the second the test itself calls the store. No route an agent can use writes an Activity entry yet | Passed |
| 20 | "Rows 'Create, read only, all projects' and 'The token used for real' (criteria 2, 3, 20, 57)…", "Row 'Expiring in 8 and 6 days; expired; revoked by each reason' (criterion 20)…", "Row 'Off' (criterion 20)…" (B `access-tokens.spec.mjs`, both); "Settings, then My account (criteria 1 and 20)…" (B `settings-agent-access.spec.mjs`, both); "With agent access turned off: the tokens, and off" (S `access-tokens-store.test.ts`) | C3, C7 | The states and "Off" are stand-in replies; the first test's token is real | Passed |
| 21 | "Rows 'A person with 2 active and 1 expired' and 'Revoke, then Keep it; then yes' (criterion 21)…", "Row 'Agent access off'…" (B `user-tokens.spec.mjs`, both); "A user's and the administrator's own: ended now, the hash gone, one entry each…", "Agent access ${enabled ? "on" : "off"}: two active of four in both reads…" (S `access-tokens-administration.test.ts`) | C3, C7 | The expired row is an entry the test adds to the reply; the two active tokens are real | Passed |
| 22 | "Before, at and after an expiry, two at the same time, the object restarted between: one entry for each token, once", "The object's own alarm, on the real clock, records an expiry and is set for the deletion", "By an administrator, one token: revoked with that reason and marked…" (S `access-tokens-ending.test.ts`); "Each kind and reach…", "One's own: ended now by its owner, the hash gone, one entry…" (S `access-tokens-store.test.ts`); on the page, "A token's own entries, made for real…" (B `activity-agents.spec.mjs`, both) | C3, C7 | The job runs on the test's clock but for the one test with the real alarm. No alarm of a token was seen on Cloudflare | Passed |
| 23 | "Entries by a person and by a token; filter on, off: only the token's; all", "The filter with a person, a kind, dates, a second page, an export: both hold" (S `activity-agents.test.ts`); "The page (23), by mouse…", "The page (23), by keyboard…", "The page (23), a phone and a desktop…" (B `activity-agents.spec.mjs`, both), "The page (23), a desktop…" (the same file, `chromium` alone) | C3, C7 | No route an agent can use writes an entry yet: in S the entries are put in through the log's own class, on the page they are stand-in replies | Passed |
| 24 | "Agent access off, on: 403 for a valid, an unknown and a malformed token alike; then the valid one works", "Never saved: agent access is off" (S `token-gate.test.ts`), both in C3; "Before set-up: agent_access_off for a well-formed and a malformed token…" (the same file), added with the whole-story review's fixes and run there (`review-fixes.md`) | C3 | Before set-up it was not asked under the self-hosted runtime | Passed |
| 25 | "Agent access off, on…", as row 24 (S `token-gate.test.ts`); supporting: "Turn off: it asks first…" (B `settings-agent-access.spec.mjs`, both), with a real token | C3, C7 | Nothing | Passed |
| 26 | "Expiry: works one millisecond before, refused at the time, by both decisions", "Malformed, unknown, expired, revoked and an owner not active: the same reply…" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 27 | "Reach: all; chosen with and without the project…", "Joined later; left…", "revoked, expired, dropped from the list, removed, made a Viewer, turned off, owner inactive or owing set-up: refused by the second decision; nothing written" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 28 | "Joined later; left; Editor to Viewer; demoted; deactivated: decided by the new state on the next request", "revoked, expired, dropped from the list…", as row 27 (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 29 | "Three live and one ended: three entries after its own, oldest token first, by the administrator and marked; a reactivation brings none back", "An inactive account gets no live token (deferred row 903 (d))…" (S `access-tokens-ending.test.ts`) | C3 | Nothing | Passed |
| 30 | "Takes it out of the person's chosen lists, ended ones too, for good…" (S `access-tokens-ending.test.ts`) | C3 | Nothing | Passed |
| 31 | "Malformed, unknown, expired, revoked and an owner not active: the same reply, byte for byte, with WWW-Authenticate: Bearer" (S `token-gate.test.ts`) | C3 | The replies are compared, not the time they take | Passed |
| 32 | "A value or a name that starts with ssat_, also percent-encoded, on a gated, a public and an unknown address…", "A value or a name that starts as a token after white space, or after Bearer in any letter case and white space (build 7)…" (S `token-gate.test.ts`); "Cloudflare: its log is on and leaves query strings out, where a token may have been sent (story 1.19, D-12)" (S `host-config.test.ts`); R1: a made-up value in an address answered 400 `token_in_address`, and Cloudflare's log, read by the product owner and the orchestrator, showed it hidden | C3, R1 | "?x=my-ssat_, another letter case, a value encoded twice: not one…" (S `token-gate.test.ts`) says what is not recognised. What a web server in front of a self-hosted installation writes to its own log is not covered | Passed; R1's part on `d490f80` |
| 33 | "Origin: a token request with another Origin and no app header works; a session request the same is origin_refused" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 34 | "A session cookie and a token of ours: live, dead, another installation's refused; a marker or pending cookie alone, the token works" (S `token-gate.test.ts`) | C3 | Gated routes only, as D-8 rules; a public route reads no token (row 14) | Passed |
| 35 | "projectCreate with each kind, of an administrator and of a standard user who may create: needs_a_person, no project; the owner signed in creates one" (S `token-routes.test.ts`) | C3 | Nothing | Passed |
| 36 | "${kind}, ${owner}: each route as its class says; a person-only or administrator-only one never runs and writes nothing" (S `token-routes.test.ts`); that each of these routes has such a class: "give every production declaration exactly one of the seven, pinned per route as D-3 rules" (S `route-classes.test.ts`) | C3 | Nothing. There is no rename (D-5) | Passed |
| 37 | "The days: 0, 1.5, -1, the maximum plus 1 and a huge number are refused with the maximum stated; 1 and the maximum are accepted", "Both operations answer wrong days as a value with the maximum", "The refusals are wording.md's; the expiry's message states the maximum…" (S `access-tokens-store.test.ts`) | C3 | Nothing. The expiry is given in days, so "not later than now" is 0 days or fewer | Passed |
| 38 | "365 to 30 days: longer ones shortened or ended, counted from creation, oldest first after the setting's entry; shorter ones unchanged; both counted", "A token made 100 days ago: expired now, with its reason…", "A new expiry exactly now ends the token…" (S `access-tokens-ending.test.ts`); supporting: "365 to 30 with tokens (supporting 38)…" (B `settings-agent-access.spec.mjs`, both) | C3, C7 | Nothing | Passed |
| 39 | "Row 'The maximum at 30' (criterion 39)…", "A longest lifetime of 1 day: the hint reads At most 1 day." (B `access-tokens.spec.mjs`, both); "A new installation: off, the maximum, the default days, the addresses, no project and no token; the default follows a lower maximum" (S `access-tokens-store.test.ts`) | C3, C7 | The page's maximum is a stand-in reply; that the server gives it is the server test's | Passed |
| 40 | None here. The criterion is story 8.7's (D-22): nothing recovers a whole installation yet. The function that ends an account's tokens (`TokenStore.end`) is there, but has no form for all accounts (dated line 4) | none | All of it | None here: story 8.7 |
| 41 | "made, used on both read routes and the draft change, refused in each way, sent in an address, ended: only a live token's hash is stored…", "A token, or its hash, planted in a column, a blob, the key-value storage…" (S `token-secrets.test.ts`); "Secrets and Not empty: after every secret-bearing flow…", "Columns (story 1.19, build 6)…" (S `activity-secrets.test.ts`); "No console line holds a token, its random part, its hash or a password…" (S `access-tokens-store.test.ts`); C5: workerd's output on the first start does not hold the token | C3, C5 | C5 searches that output for the token, not for its hash. The log of a deployed installation was read for a made-up value only (row 32) | Passed |
| 42 | "The days: 0, 1.5, -1, the maximum plus 1…", "A new installation: off, the maximum, the default days…" (S `access-tokens-store.test.ts`); "are 1 to 365 days, and off with 365 days where nothing is saved" (S `agent-access-settings.test.ts`) | C3 | Nothing | Passed |
| 43 | "ssat_ and 32 random bytes as base64url: 48 characters, another each time" (S `access-tokens-store.test.ts`) | C3 | The test shows the length, and that two differ; not how random the bytes are | Passed |
| 44 | "300 in a minute, then one: 200s, then 429 with Retry-After…", "150 in the last second of one minute and 151 in the first of the next: the last is refused" (S `token-rates.test.ts`) | C3 | Most of the 300 are given to the gate's first decision at a set time; the deciding ones go through the router. Through the network: row 54. Calls inside an MCP tool call are Epic 11's | Passed |
| 45 | "600 over three tokens, then one on each: 429 for each; another person's token works", "Revoke a busy token and go on with another: its requests still count for the person" (S `token-rates.test.ts`) | C3 | As row 44, and not run on Cloudflare | Passed |
| 46 | "Two at once with nine active: one is made, the other refused token_limit", "Ten are counted for each person; ended and expired ones do not count", "Ten active by the time of the write: token_limit" (S `access-tokens-store.test.ts`); on the page: "Row 'A wrong password; 10 active; turned off meanwhile'…" (B `access-tokens.spec.mjs`, both) | C3, C7 | On the page a stand-in reply | Passed |
| 47 | "20 not accepted from one address, of every kind; the 21st; a valid token from there; one not accepted from elsewhere: 401; 429; works; 401", "Two addresses of one IPv6 /64…", "The address not known: one shared count; valid tokens work", "Agent access off, 25 not accepted: 403 each; none counted" (S `token-rates.test.ts`) | C3 | As row 44; the address is one the test gives. Not run on Cloudflare or self-hosted: C6 shows the address there, with sign-in's limit | Passed |
| 48 | "The object restarts: the counts start again; nothing was stored" (S `token-rates.test.ts`); "Last use: three requests within a minute, one after: written twice", "Last use: written by a request through the router…" (S `token-gate.test.ts`) | C3 | Nothing | Passed |
| 49 | None. The criterion allows a check in the Worker's memory and does not ask for it; it was not built (D-10) | none | Nothing to show | None: allowed, not built |
| 50 | "is the connection's with an empty list, null or a value that is no text, whatever the headers say", "behind a listed proxy, is read from its end up to the first that is not a listed proxy", "through a proxy that is not listed, is not read", "with only listed proxies, with an entry that is no address, or absent, leaves the connection's address" (S `client-address.test.ts`); C6, seven rows of `S/selfhost-address.mjs`: as delivered, directly; through a proxy that is not listed; over IPv6; through a listed proxy; directly, with the same list; and two on the sign-in limit | C3, C6 | The proxy is a small one of the script, on this machine: no real web server, no Docker network, no Unix socket | Passed |
| 51 | "30 days after the end less a second the token is there; at 30 days it is gone with its projects…", "A token made 100 days ago: expired now, with its reason; still listed 29 days later; gone 31 days later, and its row with it" (S `access-tokens-ending.test.ts`); "Ended and expired ones for 30 days, with their state and reason…" (S `access-tokens-store.test.ts`); greyed: "Row 'Expiring in 8 and 6 days; expired; revoked by each reason' (criterion 20)…" (B `access-tokens.spec.mjs`, both) | C3, C7 | The greyed rows are a stand-in reply | Passed |
| 52 | No test: shown by reading. Tokens and the setting are tables of the installation object, and no operation of that object is on a restore path (`server/installation/tokenStore.ts`, its header, "Restore (standing rule 9)"; as story 1.15's D-16 for the settings). Nothing restores a revision yet; story 4.2 builds it and tests this | none | Nothing was restored | By structure only |
| 53 | "${kind}: an unknown project, a removed member, and a change of role, membership or account between two requests, an administrator's too", "${kind}: the page binding…", "${kind}: the actor is the owner by their name at the time, via the token…", "${kind}, ${owner}: each route as its class says…" (S `token-routes.test.ts`) | C3 | The first three run on the test routes, so in the project `server` alone; the last runs in both | Passed |
| 54 | R1: 360 requests over 12 connections with one token on a deployed installation, 300 answered 200 and 60 answered 429, each with `Retry-After` 59 s, none without an answer; the last request started 1.6 s after the first. The Worker was deleted afterwards and confirmed gone. The script's own tests: U `acceptance-tokens.test.mjs` | R1; C2 for the script | On commit `d490f80`, not on this build's. One run, one location, one token. A 429 is judged by its status and `Retry-After`, not by its code | Passed on `d490f80` (recorded 2026-12-22) |
| 55 | "by ${source}: two_step_setup_required on any route; works after set-up", for the account's flag and for the setting (S `token-gate.test.ts`) | C3 | Routes of five kinds and the set-up routes, not every route of the list; the rule stands before the route's class in the one function that both decisions share | Passed |
| 56 | This file: 57 rows, and "Deferred items taken" | none | No test here by ruling: 40, 49. No test, shown by reading: 52. One deferred row is met in part (DW 181) | Complete, with the exceptions named here |
| 57 | "A wrong password: account_password_wrong, counted, no token; the right one then clears the count", "Another kind, no password, an unknown key: invalid_input", "A ticket is used once, for its own account and session, and only of this purpose" (S `access-tokens-store.test.ts`); "Rows 'Create, read only, all projects' and 'The token used for real' (criteria 2, 3, 20, 57)…", "Row 'A wrong password; 10 active; turned off meanwhile'…" (B `access-tokens.spec.mjs`, both) | C3, C7 | Nothing: the wrong and the right password of the first browser test go to the real server | Passed |

### Names and files that differ from the trace

The trace's names were proposals. By row:

- 1: "A new installation is off, 365 days" is now "New installation: off, 365 days, version 1…".
- 2, 3, 20: "Create", "Shown once", "List" and "Off" are now the tests that begin "Rows 'Create, read only, all projects'…", "Row 'Close before copying; after copying'…", "Row 'Expiring in 8 and 6 days…" and "Row 'Off'…".
- 7: "Joined later, left" is now "Joined later; left; Editor to Viewer; demoted; deactivated…".
- 8: "Administrator" is now "The list: all; chosen; an administrator…" and "Administrator added as a member, then removed…".
- 19: "Actor" is now "Actor (19)…".
- 48: the half on last use is in `token-gate.test.ts`, not in `token-rates.test.ts`.
- 50: `selfhost-address.mjs` is a script with its own command (C6), not a test of `npm run test:server`.

In rows 2, 8, 10, 11, 13, 20, 21, 22, 25, 36, 38, 39, 41, 42, 46, 51 and 54 a test of a file that the trace does not name for the row stands beside the proposed one; it adds to it and replaces nothing.

## Runs that failed

**C3, three tests in three email files:** "stopped after step 3, before the request left: counted as not confirmed and never sent" (S `email-job.test.ts`), "Notice not sent: one entry naming the account on each path…" (S `email-invitation-and-notice.test.ts`) and "201st in 2 seconds: the reply is the same and the request is counted for its address, with no waiting row" (S `email-forgot.test.ts`). Each stopped in its set-up, at the same check: "the service accepted the set-up's test message", expected true and was false (`testMessageAccepted`, `email-helpers.ts`). None is a test of this story or cited above, and this build changed none of the three files. Builds 8, 9, 11 and 12 saw failures of email or second-step tests in a whole run that passed when run alone; the cause was taken to be the load on the machine and is not proven. This time too the three files passed when run alone (C8: 117 passed).

**C7, two tests in `webkit-iphone`.** Neither is cited above, and every test that failed or did not run passed later (C11, C12).

- `recover.spec.mjs`, "Recovery: an administrator with two-step verification on is recovered through /recover…": the test stopped itself with "code expired: run longer than its life". The run makes its one recovery code at the start, and the run took 2.4 hours. The other 15 tests of the file did not run after it.
- `email.spec.mjs`, "Session and role, the panel closed before the reply…": **not explained.** On the fourth of the test's four invitations the invite panel's Email field was empty when Create invitation was pressed, though the test had just filled it, so the panel asked for an address and no invitation was sent. The Name field, filled after it, kept its text. By Playwright's trace, read again in the whole-story review, no snapshot shows the text in Email: the field was already empty 6 ms after the filling ended, where the other three invitations show it. So the text never arrived, or was gone within 6 ms. The test then passed 11 times of 11 (C12, C13). This build changed neither the panel nor the test, and no build of this story changed `InvitePanel.jsx`. The page is not shown to be at fault, and reading it finds no way for it to happen. The likely cause, not proved, is the test's side: Playwright's `fill` does not check that the text arrived. The test now checks the field after filling it and again after filling Name: entry (d) below.

### The style capture

`browser-tests/style-capture.spec.mjs` runs on request only and is in no check. Build 12 changed a sentence it waits for and did not run it, so this build ran it, in `chromium`, on the working tree:

1. The whole file: 18 passed, 1 failed, 23 did not run. State 21 ("21 settings, 23 activity and 22 remove key dialog") failed: `.settings-key-state` is found twice since story 1.17 added the Email group.
2. Without that test: 34 passed, 1 failed, 6 did not run. State 41 ("41 settings field errors and status line") failed: `app-address` was replaced twice where once was expected. The likely cause is the address field that build 11 added; not proved.
3. States 42 to 47 alone: state 42 failed and 5 did not run. The cause was not read.
4. Without 21 and 41: 34 passed, 1 failed, 5 did not run. State 42 ("42 activity date error") failed: `time` was replaced 54 times where 66 was expected. The two tests left out add Activity entries, which would explain it. That is not proved.
5. "24 invitation page" and states 43 to 47: 6 passed, "47 reset-password done", with the sentence build 12 changed, among them.

So build 12's sentence is right in the file, and states 21, 41 and 42 have to be looked at before the file can be used again. Nothing in it was changed here.

## Deferred items taken (`deferred-intake.md`)

The row numbers are `deferred-work.md`'s (DW) and `accepted-limits.md`'s (AL), as the intake gives them; the files have grown since. The tests named are S and in C3, unless said otherwise.

| Row | Met by |
|---|---|
| DW 849; AL 411 (the shape of `via`, a non-null one written through a store) | **Met**, build 5: "is written by a store as the same text, in its own row and in the log, beside the owner's name…", "is null or the token's id and name, and nothing else", "answers a non-null via's JSON text, as story 1.19's token via will be written" (`gate-input-and-via.test.ts`). Row 19 |
| DW 862–869; AL 406 (gated handlers receive raw cookies) | **Met**, build 5: "is there for a token request alone, whose cookies are none; a public route has no gate input" (`gate-input-and-via.test.ts`); "The object gets the token's hash, the route and the address key, then a gate input with the hash and no cookies…", "A gate input with both a token and cookies, of any name…" (`token-gate.test.ts`). For a session the cookies still go where its use is recorded, as the intake says |
| DW 903 (d); AL 437 | **Nothing to take**, and tested: "An inactive account gets no live token (deferred row 903 (d))…" (`access-tokens-ending.test.ts`). (a) and (c) were not taken: Epic 8 |
| DW 932, 935; AL 463 (the routes of stories 1.10 and 1.11 with tokens) | **Met**, build 6: "${kind}, an administrator's on the administrator's own account: every route that takes a person, those of stories 1.10 and 1.11 among them", "${kind}, ${owner}: each route as its class says…" (`token-routes.test.ts`). Row 13 |
| DW 1005 (the same, and an account owing two-step set-up) | **Met**, builds 5 and 6: as above, and "by ${source}: two_step_setup_required on any route; works after set-up" (`token-gate.test.ts`). Row 55 |
| DW 1075 (`allProjects`, the members page's line, the starting role) | **Met**, builds 6 and 12: the walk of `token-routes.test.ts`; the line on the page: "Open, Empty, Add Editor; add Viewer…" (B `project-members.spec.mjs`, both: C7, passed). The starting role stays Viewer (D-21) |
| DW 1116 (an administrator recovery code; the public recovery routes) | **Met**, builds 4 and 6: "A recovery code used: both live tokens ended by its holder, after its own entry, not marked; a wrong code ends none" (`access-tokens-ending.test.ts`); "${route.id}: succeeds with the same answer with and without a token…" (`token-routes.test.ts`) |
| DW 1166 (`activity` refuses a token; "via agent"; the filter) | **Met**, builds 6 and 9: the walk of `token-routes.test.ts`; row 23 |
| DW 1205 (columns, not only tables) | **Met**, build 6: "Columns (story 1.19, build 6): a table or column that is new, gone or classified twice, a generated column too, each fails the check, by name" (`activity-secrets.test.ts`) |
| DW 1234 (the settings routes and `projectCreate`) | **Met**, build 6: the walk, and "projectCreate with each kind…" (`token-routes.test.ts`). Rows 35, 36 |
| DW 1451, 1473 (an account owing set-up, by either source) | **Met** for every gated route, build 5: "by ${source}…" (`token-gate.test.ts`), with what row 55 says it shows less. The MCP endpoint is Epic 11's (dated line 2) |
| DW 1522; AL 498, story 1.17's limit 10 (the email routes) | **Met**, build 6: the walk holds `settingsEmail`, `settingsEmailTest` and `invitationEmail`; `passwordForgot` is among "Public routes" (`token-routes.test.ts`) |
| DW 1587 (the agent's mark on emailed notices) | **Nothing to take** (D-23): `accountResetLink` is administrator only, and the walk shows that it refuses every token. To be closed |
| DW 1701 (`settingsEmail` with an SMTP password) | **Met**, build 6: "settingsEmail's sample holds no password and no key, the two secrets that route takes" and the walk (`token-routes.test.ts`) |
| DW 181–186; AL 151 (the client's address self-hosted) | **Met in part**, build 1: row 50. The list is empty as delivered; stories 2.21 and 2.22 fill it |

### Closing lines for the taken rows

For the orchestrator to paste under each row of `deferred-work.md`, each dated 2026-12-22 and written as `update (2026-12-22; Claude, accepted on the product owner's instruction): …`. Status words are the orchestrator's.

- DW 849: `via is null or the token's id and name (viaText); one written through a store is tested (story 1.19, build 5; evidence.md row 19).`
- DW 862: `a token request carries no cookies past the Worker, and a gate input with both is refused; a session's cookies go only where its use is recorded (story 1.19, build 5).`
- DW 903: `(d) an inactive account gets no live token, tested (story 1.19, build 4). (a) and (c) stay with Epic 8.`
- DW 932, 935 and 1005: `every administrator-only route is walked with both kinds of token, an administrator's on their own account included; an account that owes two-step set-up is refused by either source (story 1.19, builds 5 and 6; evidence.md rows 13, 55).`
- DW 1075: `allProjects refuses every token; the members page says what an administrator's role decides for their tokens; the starting role stays Viewer (story 1.19, D-21, builds 6 and 12).`
- DW 1116: `using an administrator recovery code revokes the account's tokens; the two public recovery routes ignore one (story 1.19, builds 4 and 6).`
- DW 1166: `activity refuses every token; entries show "via agent" and there is a filter for agent actions (story 1.19, builds 6 and 9; evidence.md row 23).`
- DW 1205: `activity-secrets.test.ts classifies every column of every table (story 1.19, build 6).`
- DW 1234: `the settings routes and projectCreate refuse every token (story 1.19, build 6; evidence.md rows 35, 36).`
- DW 1451 and 1473: `refused by either source, before the route's class is looked at (story 1.19, build 5; evidence.md row 55). The MCP endpoint stays with Epic 11.`
- DW 1522: `the three email routes refuse every token and passwordForgot ignores one (story 1.19, build 6).`
- DW 1587: `nothing to do: no token can issue a reset link (story 1.19, D-23).`
- DW 1701: `settingsEmail refuses every token; the test sends no password (story 1.19, build 6).`
- DW 181: `self-hosted, the address comes from the connection, or from X-Forwarded-For behind a proxy listed in TRUSTED_PROXIES (story 1.19, D-11, build 1). The list is empty as delivered: stories 2.21 and 2.22.`

### The dated lines of `deferred-intake.md`

Lines 1 to 7 and 9 as they stand in `deferred-work.md`, "Deferred from: story 1.19 spec (2026-12-19)", against what was built. This file does not edit that one. Lines 4 and 5 do not match what was built; 1, 2 and 6 match and gain a note.

1. **Story 2.1: matches.** `TokenOperations` is in `server/objects/tokenOperations.ts`, and a session that sends `operationId` is refused `invalid_input`. To add (build 8, note 1): `a project's store has no tokens' job, so its last results stay until the next change made with a token; a release that changes the input or the reply of a draft route may break a repeat across the update; inputs and results must be values that JSON carries; a result has no size limit.`
2. **Epic 11: matches.** The addresses come from the served routes (`agentAddresses`), and CORS is not built. To add (build 2, note 2): `the story that declares /mcp also checks its address through GET /api/v1/settings in agent-access-settings.test.ts, whose tests that expect none will then fail.`
3. **Stories 4.10, 4.11 and 9.3: matches.** `server/api/gate.ts` refuses every reviewer-link request `not_available` and every update-secret request `not_found`. Row 14.
4. **Story 8.7: does not match as written.** The function that ends tokens (`TokenStore.end`) takes one token or one account; it has no form for all of them. To replace: `Recovering the whole installation ends every token with story 1.19's TokenStore.end, to which story 8.7 adds a form for all tokens and a reason of its own; they stay listed as revoked. That story also decides what an older release shows after a rollback for a reason, or a via, that it does not know: today the whole list of tokens would fail for the reason, and the via reads as none.`
5. **Epic 8: one table is missing.** Build 8 made a fourth table in the installation object, `access_token_operations`. To replace: `access_tokens, access_token_projects and agent_access are part of the installation's backup; they hold hashes only, never a token. access_token_operations holds the operation identifiers and stored replies of about the last day; Epic 8 rules whether it is backed up. A token written into an identifier without its prefix would stand there in clear (limit 18 of story 1.19).`
6. **Stories 2.21 and 2.22: matches.** `TRUSTED_PROXIES` is in `deploy/selfhost/config.capnp`, empty. To add: `without the line the server believes CF-Connecting-IP, and logs trusted_proxies_missing once.`
7. **The story that deletes projects for good: matches.** Whether a token reaches all projects or chosen ones is a column of its own, so an empty list of chosen projects means none.
8. `accepted-limits.md`: the proposal is "Accepted limits" below.
9. **Architecture: still open.** AD-22 of version 3.4 does not say what ends a person's tokens (D-3) or that a result is kept with the change within one project (D-14), and still has both lines on a check in the Worker's memory, one "may" and one "runs" (D-10). No build edited it, as ruled.

The verdicts of the builds send these to `deferred-work.md` as well; none is a limit:

- The helpers repeated between `selfhost-address.mjs` and `selfhost-email.mjs` (build 1), the two private copies of the account identifier's field (build 4b) and the copy button's logic written three times (build 11): story 2.24.
- Project names in Activity that hold a comma or a direction control (build 3): story 1.7's rule on names, with story 1.14.
- The rule "never set again the time that fired" stands in two jobs (build 4): the story that adds a third.
- No test that "Turn off email?" closes when the settings give way (build 11).
- The line numbers for Settings in `style-capture.spec.mjs` (build 11): with (b) below.

This build left four more, (a) closed since, the others each with a proposed entry for the orchestrator to paste, in that file's form (source: this file):

(a) **Closed**, not to be pasted: before set-up, a request with a bearer header to a gated route answered 500. Fixed with the whole-story review's fixes; row 24.

(b) `summary: browser-tests/style-capture.spec.mjs, run on request only, stops at three states: 21 (.settings-key-state is found twice since story 1.17's Email group), 41 (app-address is replaced twice where once is expected; the likely cause is build 11's address field, not proved) and 42 (time is replaced 54 times where 66 is expected, in a run without 21 and 41, whose Activity entries were missing; not proved). The line numbers it names are those of 8edcf38 (story 1.21), so most of them, those for SettingsPage.jsx and UserDetail.jsx among them, no longer point at the code; the selectors beside them do the work. owner: the next story that uses that file.`

(c) `summary: tests/outgoing-requests.test.mjs lists deploy/ and then reads each file, while the self-hosted scripts make and remove deploy/selfhost/.smoke-*.capnp as they run, so npm test beside one of them can stop with ENOENT. Not seen. Build 14 of story 1.19 cured the same for browser-tests/.local/. owner: story 2.24, which gathers the self-hosted checks.`

(d) `summary: In one of twelve runs of email.spec.mjs's test "Session and role, the panel closed before the reply…" in webkit-iphone, the invite panel's Email field was empty when the test pressed Create invitation. By the trace it never held the text in any snapshot and was empty 6 ms after the test's fill ended; Name kept its text. Not explained; nothing shows the page at fault. inviteInPanel now expects the text after filling Email, and again after filling Name: a failure at the first says that it never arrived or went at once, at the second that the page lost it as Name was filled. owner: whoever sees it again in CI.`

## What is not shown

- Before set-up under the self-hosted runtime: that a request with a bearer header is answered `agent_access_off` is shown in the Workers test pool (row 24). The self-hosted server, where build 14 saw a 500 (I7), was not asked again.
- Linux and CI: the branch was not pushed when this was written, so no check of this story has run on Linux or in CI. `npm run smoke:selfhost-email` was not run on this tree.
- The whole browser suite: C7 and C10 are sixteen files; the rest is CI's. C7 as one run did not end clean: its two failures passed only when their files were run alone.
- On Cloudflare: anything but R1's one burst and the made-up value in an address. So not the alarm that records an expiry, the limits for a person and for an address, a restart of the object in use, or the pages.
- Self-hosted: C5 sends one request with a token, on the first start, and its project list is empty. The token is not used again after the restart, so that a token and the setting outlast a restart is not shown under the self-hosted runtime. The limits, an expiry and the pages were not run there.
- A real draft-change route (rows 10, 11, 15 to 19), and an Activity entry made by an agent through a route (rows 19, 23): the first such route comes with story 2.1.
- A reviewer-link or update-secret route with its own check, refusing a token (row 14).
- The MCP address in a real reply.
- A real web server as the proxy, Docker's network and a Unix socket (row 50).
- Safari: `webkit-iphone` is Playwright's WebKit engine with a phone's size. The real keyboard and clipboard in WebKit. A real phone. A real screen reader.
- By measurement: that the hashes are compared in constant time (row 4), and that refusals take the same time (row 31).
- The fixes made after each build's review were read by the building session, not by a reviewer.
- The line beside the Name column (build 12b), looked at by a person.

The README's new texts (the section "Access tokens", the text on `TRUSTED_PROXIES`, and the command lines of the self-hosted checks) were approved as written by the product owner on 2026-12-22, after this build's first commit. Three more, on what the recovery code ends, on making a token and on what ends one, were approved the same day and written with the whole-story review's fixes.

## Accepted limits

The proposed text for `accepted-limits.md`, for the orchestrator. One list: those of `decisions.md`, "Limits accepted" (1 to 19, to be copied as they stand there and not repeated here), and the others the verdicts of the builds send there, each with its source. Findings rejected as false, or as a matter of code style, are not listed. Whoever writes `accepted-limits.md` gives the numbers.

Build 1 (the client's address):
- Behind a proxy that is not listed in `TRUSTED_PROXIES`, everyone has the proxy's address, so the limits for an address count them as one (D-11).
- `npm run smoke:selfhost-address` needs 127.0.0.2 and 127.0.0.3, which macOS does not have.

Build 2 (the setting), and build 3 as to Activity:
- A Settings or Activity page left open across an update can say that it could not load until it is reloaded. So it was with stories 1.17 and 1.18.

Build 10 (My account):
- If the dialog that allows two-step set-up only opens while a token is on the screen or being made, both panels close, the token is never seen again, and it must be revoked.
- After a failed read the list stays as last read, under its line and Try again.
- A row stays Active when its time passes while the dialog stays open and nothing is drawn again; the server refuses the token in any case (E3).
- A longest lifetime raised after the list was read is not known to the open panel until My account is opened again (E4).

Build 11 (Settings):
- When another administrator changes the public address between two overlapping reads on one page, the older read can win until the next one (B4, E3).

Build 12 (Administration):
- Reactivate pressed during the read that follows Deactivate is dropped; it must be pressed again (V5).
- A token whose time passed since the last read can show as revoked by the deactivation until the next read (E1).
- At 1280 pixels the Users table scrolls sideways to its last column; by the widths it did so before this story, which was not run.
- A token that its owner revoked shows Revoked and no reason.

Build 12b (wording):
- Two tokens of one name made in the same minute have the same Created line in the question that Revoke asks (B5).

Not proposed: build 13's two points on its script (a 429 from Cloudflare itself would count as one of the 60; an object that restarts during the burst fails a good run). The verdict sends them to the run's record if either is seen, and neither was. The cut edge beside the Name column (build 12) was answered with a line in build 12b.

The four older rows (line 8 of the dated lines), ready to paste, each dated 2026-12-22:

- AL 151: `update (story 1.19, D-11): reworded. "When the client's address is unknown there is no per-address limit at sign-in." Self-hosted, the address now comes from the connection, or from X-Forwarded-For behind a proxy listed in TRUSTED_PROXIES, and the limit holds (npm run smoke:selfhost-address). It stays unknown where the connection has none, such as a Unix socket. Tokens that are not accepted share one count there. Stories 2.21 and 2.22 fill the list.`
- AL 406: `closed by story 1.19, build 5: a token request carries no cookies, and a session's go only where its use is recorded.`
- AL 411: `closed by story 1.19, D-15, build 5: via is null or the token's id and name.`
- AL 463: `closed by story 1.19, build 6: every administrator-only route is walked with both kinds of token and refuses them.`

With them: AL 437 loses "or story 1.19" as its owner (DW 903, above), and Epic 8 stays.

## CI

`.github/workflows/test.yml` runs the unit, server and browser tests and the steps for `smoke:selfhost`, `smoke:selfhost-email` and `smoke:selfhost-address`. None has run on this story's branch. The whole browser suite's result, and Linux, are CI's to show when the pull request is opened.
