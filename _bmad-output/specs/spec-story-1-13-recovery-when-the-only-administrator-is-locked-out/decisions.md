# Story 1.13: decisions (draft, awaiting rulings)

**Draft, 2026-12-07. Nothing here is ruled.** Each D-n gives options with pros and cons and marks the recommendation **Recommended**; the orchestrator takes the rulings, and Kevin's where marked. "Whose" says who should rule: **Kevin** where the item touches a ruling Kevin made himself, **Security** where it sets or changes security behaviour (the orchestrator is asked to take these to Kevin too), Claude otherwise. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `b86911a` (`develop`, story 1.12 closed), as read on 2026-12-07 (`brownfield.md`). Placeholders only: no code, hash, secret or password value appears in this folder.

Two names are kept apart throughout, because "recovery code" already means one of a person's ten two-step recovery codes (story 1.5's D-9; `shared/twoStep.ts`, the sign-in page's "Use a recovery code"): this story's code is the **administrator recovery code**, its Worker secret `ADMIN_RECOVERY`, its routes and refusals prefixed `admin_recovery` / `adminRecovery` (D-10).

## All decisions at a glance

| D | Question | Recommended (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | The command | `npm run recover:cloudflare -- --email <address> [--name <worker>] [--url <address>]`: generates the code on the operator's machine, puts the secret with Wrangler on standard input, prints the code only after the put succeeded | **Security** | CA-51; story 1.2's deploy command |
| D-2 | The code's form | 24 symbols from the set-up code's 32-symbol alphabet (120 bits), printed in six groups of four; entry ignores case, spaces and dashes | Claude | CA-55, standing rule 14 |
| D-3 | The secret's content and the clock | `ADMIN_RECOVERY` holds JSON `{ v: 1, email, codeHash, expiresAt }` only; a secret whose expiry is more than 70 minutes ahead of the server's clock is refused as issued on a wrong clock | **Security** | CA-51, CA-30 |
| D-4 | Which code is current while Worker copies disagree | The later expiry wins; an earlier one is refused as replaced, uncounted, changing nothing | **Kevin** (extends his story 1.2 D-7), **Security** | story 1.2's D-7 |
| D-5 | Counting wrong codes | Set-up's own tables and rules (5 per address, then waits; 100 per hour per installation); every checked attempt counted before the check; a new code resets the counts when first seen; a successful use clears them | **Security** | CA-51, CA-43, CA-45 |
| D-6 | What a use does | New password; two-step reset as an administrator's reset does it; every session, pending second step and ticket ended; email count cleared and marker floor set; the account's reset links cancelled; set-up offered at next sign-in; the code recorded used. Signs nobody in; no "reset by" notice | **Kevin** (story 1.11's D-6 notice), **Security** | CA-29, CA-44; story 1.11's D-5, D-6, D-14 |
| D-7 | Which accounts a code can recover | Only the active administrator the secret names; any other case refused after a correct code with its own reason | **Security** | criterion 1 |
| D-8 | How refusals differ | A wrong code is one reason; only after a correct code are expired, used and account-unusable told apart | **Security** | AD-22 (no disclosure) |
| D-9 | Where the person uses the code | A page at `/recover`: code first (the account's name and email shown back), then the new password with story 1.11's rules; ends on "Sign in"; no link from the sign-in page; the command prints the address | Claude | UX S-26, S-27 |
| D-10 | Names | "Administrator recovery code" everywhere; routes `adminRecoveryRead` / `adminRecoveryUse` under `/api/v1/admin-recovery/` | Claude | story 1.5's D-9 |
| D-11 | The routes | Two public, app-origin-only POST routes; both count an attempt, so neither is retried after a bare reset; `/recover` served with `Referrer-Policy: no-referrer` | Claude | standing rules 13, 14 |
| D-12 | "No page or request issues a code" | Shown by a route sweep and a source sweep; the generator lives only in `scripts/` | Claude | criterion 11 |
| D-13 | Browser tests | A per-run secret naming a per-run email, given to the second sign-in server of each browser project by `serve.mjs`; the test creates that administrator, uses the code once; every refusal mocked | Claude | standing rule 15; `serve.mjs` |
| D-14 | The deployed evidence | A last build spec run from Kevin's workstation with his approval, on a throwaway Worker: the code used within 60 seconds of the command finishing, three runs | **Kevin** (Cloudflare use) | criterion 14 |
| D-15 | Documentation | A README section "When the only administrator is locked out" and the command's header; the published instructions stay story 9.1's | Claude | criterion 1 |
| D-16 | Restore statement | The used codes and the current and replaced fingerprints are installation records; a revision restore leaves them unchanged | Claude | standing rule 9 |
| D-17 | Hand-offs | Dated lines for stories 1.14 (log), 1.19 (tokens), 2.23 (self-hosted), 9.1 (instructions) and Epic 8 (an installation restore within the code's hour) | Claude | |
| D-18 | Deferred entry 978 (an administrator locked out of two-step while still signed in) | Taken: the recovery works for any active administrator, signed in or not | Claude | story 1.11's D-28 |

## Decisions

1. **D-1 The command** (Security; CA-51).
   - (a) **Recommended.** A new script `scripts/recover-administrator.mjs`, run as `npm run recover:cloudflare -- --email <address> [--name <worker>] [--url <https address>]`. It reuses the deploy command's Wrangler plumbing (`wranglerSpawn`, `runWrangler`, `childEnvironment`, the value only on standard input; `scripts/deploy-cloudflare.mjs` 266, 679, 693) by importing it, and builds nothing (no `npm run build` first: nothing is deployed but the secret). In order: it checks `--email` against the same light rules as `shared/setup.ts` `emailField` and normalises it the same way (the copy pinned equal by a unit test); generates the code (D-2) with `crypto.randomBytes`; computes the code's SHA-256 over its normalised form; sets the expiry to the current time plus 1 hour (CA-30); runs `wrangler secret put ADMIN_RECOVERY [--name <worker>]` with the JSON (D-3) on standard input; and only when that exits 0 prints, in this order: the account it names, the code, its expiry in the operator's local time and in UTC, where to use it (`<url>/recover` with `--url`, otherwise "your installation's address followed by /recover"), and that it may take about a minute before the installation accepts it. A failed put prints no code and says nothing was changed, or that the secret may or may not have been stored (as the deploy command's put lines), and exits 1. Without `--name` Wrangler uses the configuration's Worker, as `wrangler secret put` does from `deploy/cloudflare/`. The code exists only in the process's memory and its own output: never in a file, an argument, an environment variable or a log. Running it again replaces the secret, so the earlier code stops working (D-4). It never deletes the secret.
     - Pros: only control of the Cloudflare account is needed, as CA-51 intends; the code is never on screen unless it is usable; one shared Wrangler path, already shown on Cloudflare (story 1.5 spec 9).
     - Cons: the operator must give the right email (a typo is told only when the code is used, D-7); a new `package.json` script.
   - (b) Print the code before the put, as the deploy command prints the deployment key. Pros: none here: unlike the key, a code whose put failed is useless. Cons: a printed code that never works.
   - (c) Name the account by its identifier. Cons: the operator does not know it; nothing outside Administration shows it.

2. **D-2 The code's form** (Claude; CA-55: at least 20 random characters).
   - (a) **Recommended.** 24 symbols from `SETUP_CODE_ALPHABET` (32 symbols, no 0/O or 1/I; `byte & 31` has no bias; `scripts/deploy-cloudflare.mjs` 65, 275), 120 bits, printed as six groups of four joined by dashes. Entry is normalised as a set-up code is (`normaliseSetupCode`: spaces and dashes removed, upper case), and the hash is taken over the normalised form, so a pasted or retyped code with or without dashes matches.
     - Pros: one alphabet and one normaliser already tested; well above 20 characters and beyond guessing under D-5's limits.
     - Cons: looks like a set-up code; the page's label and hint tell them apart (D-10).
   - (b) 20 symbols, the minimum. Cons: no saving worth having.

3. **D-3 The secret's content and the clock** (Security; CA-51: "only the code's hash, the account named and the expiry time").
   - (a) **Recommended.** `ADMIN_RECOVERY` is one JSON object `{ "v": 1, "email": <normalised email>, "codeHash": <64 lower-case hex>, "expiresAt": <UTC milliseconds> }` and nothing else; `shared/adminRecovery.ts` parses it with a strict schema (unknown keys refused). The Worker reads it from `env` on each request; a missing, empty or unparseable value is "not issued" (D-8). The installation object never reads `env`: it receives the hash, email and expiry in each operation's input, as it receives the set-up fingerprint (CA-51). Clock: the expiry was set by the operator's clock; the server refuses, as issued on a wrong clock, a secret whose `expiresAt` is more than 70 minutes after the server's own time (1 hour plus 10 minutes' tolerance), and treats `expiresAt <= now` as expired.
     - Pros: exactly the three items CA-51 names; a mistyped or edited secret fails closed; a skewed clock is named rather than silently giving a code of the wrong life.
     - Cons: an operator clock more than 10 minutes fast makes every code unusable until it is corrected; one behind shortens the code's life by that much (limit 2).
   - (b) No clock check. Cons: a secret with a far-future expiry, by a wrong clock or a hand-edited secret, works for as long as it says.
   - (c) Carry the issue time instead and compute the expiry on the server. Cons: CA-51 names the expiry; the skew is the same.

4. **D-4 Which code is current while Worker copies disagree** (Kevin: it extends his story 1.2 D-7 of 2026-11-20; Security).
   - Background: `wrangler secret put` deploys a new version at once, but for up to a minute some Worker copies still hold the earlier secret (experiment R11; story 1.2's D-7 observed 2–10 s of it on Cloudflare). Set-up's answer (D-7) remembers each replaced fingerprint and refuses it; a fingerprint never seen before always replaces the current one. For recovery that rule has a fault: if a first code was never tried, an old copy presenting it after the new one was seen would count as new, replace the newer code and make it refused for good.
   - (a) **Recommended.** The fingerprint is the secret's `codeHash`. The object keeps the current one with its `expiresAt`, and every replaced one. A presented fingerprint that is current goes on. One already replaced is refused `admin_recovery_replaced` ("still taking up a new code", D-8). One never seen with a **later** `expiresAt` than the current replaces it (the current one recorded as replaced) and resets the counts (D-5); one never seen with an **earlier or equal** expiry is recorded as replaced and refused the same way. A refused presentation writes nothing else and counts nothing.
     - Pros: the newest code always wins, whatever order copies answer in; old copies can neither reset the counts nor revive an older code.
     - Cons: ordering rests on the operator's clock between runs (two runs from machines whose clocks differ by more than the gap between the runs could order wrongly; running again fixes it); after a Cloudflare rollback restores an older secret, recovery is refused until the command runs again (limit 3, the same cost as D-7's).
   - (b) Set-up's D-7 rule unchanged. Cons: the fault above.
   - (c) Accept every fingerprint the Worker presents. Cons: alternating copies reset the counts at will (story 1.2's DW 58).

5. **D-5 Counting wrong codes** (Security; CA-51 "count toward the limit and wait of wrong set-up codes in story 1.2, kept in the installation object"; "running the command resets the counts").
   - (a) **Recommended.** Recovery attempts use set-up's tables and rules unchanged (`setupStore.ts` 47–56): per address, 5 attempts then a wait of 1 minute doubling to 15, cleared 15 minutes after the wait ends; installation-wide, 100 counted attempts in a rolling hour. As at set-up, every request that checks a code is counted **before** the check (correct or not), a refused or waiting request is not, and a counted attempt returns a one-time ticket that the use consumes. Both routes check the code (D-11), so the read and the use each count. A waiting request is refused `admin_recovery_wait` with the seconds. Counts are reset when the object first sees a new code (D-4), which is the first request after the command; a successful use clears them and every ticket. `SetupStore` gains the counting step and the clearing as functions that set-up and recovery both call, so the rules exist once; set-up's own behaviour does not change.
     - Pros: CA-51 as written; one set of rules, already tested; no extra request is needed to reset the counts.
     - Cons: "running the command resets the counts" is met at the first request after the command, not at the command itself (limit 1); a person who reads then uses spends two of the five free attempts.
   - (b) Count only wrong codes. Cons: departs from set-up's rule that every attempt counts, which keeps a guess from being free when the check is slow.
   - (c) A separate count for recovery. Cons: CA-51 says shared.

6. **D-6 What a use does** (Kevin: departs from his story 1.11 D-6 notice for this one path; Security; CA-29, CA-44).
   - (a) **Recommended.** In one synchronous step of the installation object, after its only await (the email key), reading the clock again: the ticket consumed; the code current, not used, not expired; the account named active and an administrator; then it writes the new password hash; resets two-step verification exactly as an administrator's reset does (`TwoStepStore.resetForAccount`: the authenticator secret, set-ups, two-step recovery codes, account checks and pending second steps; `twoStepStore.ts` 447); ends every session, pending sign-in and ticket (`SignInStore.endAllSessions`, 1416); clears the email's failure count and sets the marker floor (`clearEmailCount` 1440, `setMarkerFloor` 1543, as story 1.11's D-5); cancels the account's live reset links (`ResetLinkStore.cancelForAccount`, 211); sets `two_step_offer` unless two-step is required (as story 1.11's D-14 after a two-step reset); records the code used (hash, account, time); clears the counts and tickets (D-5). It answers nothing and starts no session. The installation's other administrators, the account's role, memberships, version, `two_step_required` and address counts are untouched. No "Your password was reset by …" notice is stored: the person who used the code chose the password, and the offer at the next sign-in tells them two-step is off.
     - Pros: CA-29 and CA-44 in full, built from story 1.11's tested parts; no session from a code that travelled through a terminal.
     - Cons: the person signs in once more; a second person signing in later learns nothing of the recovery until story 1.14's log (limit 7).
   - (b) As (a), and store a notice "Your password and two-step verification were reset with the recovery command on ‹date›." shown at the next sign-in (story 1.11's D-6 mechanism). Pros: a recovery done by someone else is noticed if the real administrator still gets in. Cons: they cannot: the password changed; the person who did it is told twice.
   - (c) Sign the person in on use. Cons: unlike the reset link (story 1.11's spec 2 "Ask First: creating a session on use"); a session cookie from a request authorised by a pasted code.

7. **D-7 Which accounts a code can recover** (Security; criterion 1 "names an administrator account").
   - (a) **Recommended.** Only the account whose stored email equals the secret's, active and with the installation role administrator, at the moment of use. Any other case after a correct, current, unexpired, unused code (no such account, deactivated, a standard user) is refused `admin_recovery_account_unusable`, changing nothing but the count; since a code names one email, the operator runs the command again with the right one. Before any account exists (set-up open) the same refusal applies. "The only administrator" in the title is not enforced: any active administrator can be recovered, since whoever runs the command controls the installation anyway.
     - Pros: a code can never raise a standard user to administrator or revive a deactivated account; the operator learns the email was wrong instead of guessing.
     - Cons: a code for a demoted administrator is refused; that is intended.
   - (b) Only when the named account is the sole active administrator. Cons: two administrators who are both locked out (or the other unreachable) cannot use it; no source asks for the restriction.
   - (c) Any active account. Cons: the story names an administrator; a code would then serve as a back door to any account.

8. **D-8 How refusals differ** (Security; AD-22: a refusal discloses nothing it need not).
   - (a) **Recommended.** In the order checked: no secret, or one that does not parse → `admin_recovery_not_issued`; issued on a wrong clock → `admin_recovery_clock` (D-3); a replaced fingerprint → `admin_recovery_replaced` (D-4); a wait → `admin_recovery_wait` with seconds; a wrong code → `admin_recovery_code_wrong`. Only after the entered code matches: used → `admin_recovery_used`; expired → `admin_recovery_expired`; account → `admin_recovery_account_unusable` (D-7). The first three are about the installation, not the code, and tell a guesser nothing about any code; the last three tell only someone who already holds the code. Statuses as `wording.md` lists them, wait with `Retry-After` as `setup_wait`.
     - Pros: the operator always knows the next step ("run the command again", "wait a minute"); nothing helps a guesser.
     - Cons: seven new codes.
   - (b) One refusal for every failure. Cons: a person with the right code cannot tell an expiry from a typo.

9. **D-9 Where the person uses the code** (Claude; no UX screen exists; the closest are S-26 sign-in and S-27 reset).
   - (a) **Recommended.** A page at `/recover`, drawn before the session read as the reset page is (`main.jsx` branch beside `isResetPath`, added to `isLinkPath`), whatever the session. Step one: heading "Recover administrator access", one field "Administrator recovery code", Continue → the read (D-11). Step two, on success: "This code resets the password and two-step verification of ‹name› (‹email›) on ‹installation›. It works until ‹time›." then story 1.11's password form from `ResetPasswordPage.jsx` (New password, Repeat, the rules with the account's email, "Set password"), extracted into a shared component or reused as is. Done: "Your password was changed, two-step verification was turned off and every session of this account has ended. Sign in with your new password." with a "Sign in" link to `/`. The code stays in the page's memory between the two steps and is sent again with the password; it is never put in the address. The sign-in page gains no link (its people do not hold the command's code); the command prints the address (D-1). Refusals show on the code field in step one; in step two a code refusal returns to step one with the line, a password refusal stays on the field.
     - Pros: the person sees whose account they are about to change before choosing a password; the reset page's tested pieces.
     - Cons: a new page and address; two requests and two counted attempts (D-5).
   - (b) One form: code, new password, repeat. Pros: one request. Cons: the "not your email" rule cannot show until the server answers; the person never sees which account the code names.
   - (c) A link "Locked out as an administrator?" on the sign-in page leading to it. Cons: offers every visitor a page only the operator can use.

10. **D-10 Names** (Claude).
    - (a) **Recommended.** In text: "administrator recovery code" (the page, the command's output, the README). In code: `ADMIN_RECOVERY`, `shared/adminRecovery.ts`, `server/installation/adminRecoveryStore.ts`, routes `adminRecoveryRead` and `adminRecoveryUse`, refusals `admin_recovery_*`, tables `admin_recovery_current`, `admin_recovery_replaced`, `admin_recovery_used`, client `src/admin/adminRecoveryClient.js`, page `src/admin/RecoverPage.jsx`, address helper `isRecoverPath`.
      - Pros: never confused with two-step recovery codes (`recovery_codes` table, `second_step_recovery_code_wrong`).
      - Cons: longer names.
    - (b) "Recovery code". Cons: the clash above, in text a person reads at the worst moment.

11. **D-11 The routes** (Claude; standing rules 13 and 14).
    - (a) **Recommended.** `adminRecoveryRead` POST `/api/v1/admin-recovery/read` `{ code }` → `{ name, email, installationName, expiresAt }`; `adminRecoveryUse` POST `/api/v1/admin-recovery/use` `{ code, password }` → `{}`. Both class `public`, `appOriginOnly`, no session cookie read, `countsAsUse` absent, in `route-classes.test.ts` and `signin-declarations.test.ts`. The code field: a string of at most 256 characters (as `setupCodeField`), normalised on the server. Each counts an attempt (D-5), so neither is retried after a bare reset (`callObject` without `idempotent`). The read writes the count and nothing else. The use: hash queue room (`signin_busy`); the secret; the count (ticket); the code compared in constant time; the read's checks; `passwordRules` with the account's email (`invalid_input`, field `password`); `hashPassword` through the queue; the object's use. `server/index.ts` adds `/recover` and `/recover/` to the paths answered `Referrer-Policy: no-referrer`.
      - Pros: the reset link's tested shape; the code only in a request body.
      - Cons: the read is a counted attempt.
    - (b) A GET read. Cons: a code in a query string reaches logs (AD-22's rule for tokens applies in spirit).

12. **D-12 "No page or request in the app issues a recovery code"** (Claude; criterion 11).
    - (a) **Recommended.** Three checks: a server test sweeps `ROUTES` and finds that no route other than the two of D-11 mentions administrator recovery in its id, path or summary, and that neither of their replies has a field named `code`, `codeHash` or a 24-symbol value; a unit test (`tests/`) sweeps `server/`, `shared/` and `src/` and finds no import of `scripts/recover-administrator.mjs` or `SETUP_CODE_ALPHABET` and no write of `ADMIN_RECOVERY`; and the README states that only the command issues a code.
      - Pros: the absence is tested, not only asserted.
      - Cons: sweeps are coarse.
    - (b) Rely on review. Cons: nothing stops a later route.

13. **D-13 Browser tests** (Claude; standing rule 15; changes test infrastructure earlier specs left alone).
    - (a) **Recommended.** `playwright.config.mjs` generates, per run and per browser project, an administrator email (`recover-admin-<run id>-<project>@…`, a test address) and a code, and passes the code and its hash through `webServer.env` like `SETUP_CODE_FOR_TESTS`; `serve.mjs` writes `ADMIN_RECOVERY=<json>` into the per-run vars file of the **second** sign-in server of each project only, and strips the new variable names from Wrangler's environment. The expiry is the run's start plus 1 hour. `recover.spec.mjs` (numbered in `test-addresses.mjs` `FILES`) invites that email as an administrator through the API and accepts, turns two-step on, then uses the code through the page once: step one shows the name, step two sets a password, Done; then signs in with the new password alone and is offered two-step set-up; the old cookie is refused. Every refusal, the no-answer case and `updating` are mocked with `page.route`; origin, counts and expiry are server tests (rule 15: rules stay server-side). Axe on each step.
      - Pros: one real end-to-end use per browser, on servers already started; the fixture administrator is untouched.
      - Cons: the code works once per run, so the file cannot be repeated within one run (`--repeat-each`), and a run longer than an hour finds the code expired (limit 9); `serve.mjs`, its test and the config change.
    - (b) Two more `wrangler dev` servers just for recovery. Cons: slower start, more ports, same once-per-run limit.
    - (c) Mocked replies only. Cons: no proof the page and server agree.

14. **D-14 The deployed evidence** (Kevin: uses a Cloudflare account; criterion 14).
    - (a) **Recommended.** A last build spec, run only with Kevin's approval from his workstation (Wrangler signed in to the test account), against a throwaway Worker deployed with `npm run deploy:cloudflare -- --name <test worker>` and set up with a throwaway administrator. A small script in `deploy/acceptance/` runs the recovery command, notes the time its process exits, then posts the use with the printed code once a second until it succeeds or 60 seconds pass; three runs. Passes when every run succeeds within 60 seconds. It also records whether any reply in the window was `admin_recovery_replaced` or `admin_recovery_not_issued`, checks the code is refused a second time while the secret remains, and deletes the Worker at the end. The code is read from the command's output in memory only and never stored.
      - Pros: the criterion as written; the pattern of story 1.5's spec 9.
      - Cons: needs Kevin's time and approval; Cloudflare's behaviour may change.
    - (b) Defer the evidence to story 10.6's acceptance run. Cons: the story would close without its evidence; a slow take-up would be found late.

15. **D-15 Documentation** (Claude; criterion 1 "documented in the repository").
    - (a) **Recommended.** `site-studio/README.md` gains "When the only administrator is locked out": who can run it (anyone signed in to Wrangler for the Cloudflare account), the command line, what it prints, where to use the code, the hour, that running it again replaces the code, that the installation accepts it within about a minute, what the use resets, that the secret may stay (or be removed with `wrangler secret delete ADMIN_RECOVERY --name <worker>`), and that self-hosted installations get their own form in story 2.23. The script's header comment says the same for maintainers.
      - Pros: next to the deploy command's own section.
      - Cons: none.
    - (b) A separate `deploy/RECOVERY.md`. Cons: one more place to keep in step until story 9.1.

16. **D-16 Restore statement** (Claude; standing rule 9).
    - (a) **Recommended.** The used codes and the current and replaced fingerprints are installation records in the installation object; a revision restore leaves them unchanged. No revision restore exists yet; the story that builds one tests it.

17. **D-17 Hand-offs** (Claude). Dated lines, written when the spec is frozen:
    - story 1.14: the entries for issuing (recorded "from the host", with the account named, when the object first sees a new code) and for using the code, as its criteria say;
    - story 1.19: whether a use revokes the account's access tokens and refresh grants (AD-22: "Recovery also ends refresh grants"), and a test that the two routes ignore a bearer token as every public route does;
    - story 2.23: the self-hosted form of the command (without the secret, every request answers `admin_recovery_not_issued`);
    - story 9.1: the command in the published instructions;
    - Epic 8 (story 8.7's recovery procedure): an installation restore taken before a code was used, restored within that code's hour while the secret remains, would make it usable again; the restore must keep or invalidate the record.

18. **D-18 Deferred entry 978** (Claude; story 1.11's D-28, limit 13).
    - (a) **Recommended.** Taken: D-7 recovers any active administrator, signed in or not, so the only administrator who has lost the authenticator and its recovery codes while still signed in runs the command; spec 3 tests a use while the account holds a live session. Closes the entry.

## Limits recorded

| # | Limit | Decision | Fixed by |
|---|---|---|---|
| 1 | The counts reset at the first request after the command, not when it runs | D-5 | Nothing later: post-proof-of-concept limit (equivalent for the person) |
| 2 | The expiry comes from the operator's clock: a clock more than 10 minutes fast makes codes unusable; one slow shortens them | D-3 | Nothing later: post-proof-of-concept limit (the refusal names the clock) |
| 3 | After a Cloudflare rollback restores an older secret, recovery is refused until the command runs again | D-4 | Nothing later: post-proof-of-concept limit (as story 1.2's D-7 cost) |
| 4 | A used code's secret stays in the Worker until the next run or a manual delete | D-1 | Nothing later: post-proof-of-concept limit (it holds only a used hash) |
| 5 | An account for which two-step verification is required, on an installation whose deployment key is lost, is confined after recovery as before | D-6 | Nothing later: post-proof-of-concept limit (story 1.11's limit 10) |
| 6 | A use leaves the account's access tokens | D-17 | Story 1.19 |
| 7 | Issuing and using a code leave no log entry | D-17 | Story 1.14 |
| 8 | A self-hosted installation has no recovery | D-17 | Story 2.23 |
| 9 | The browser test uses its code once per run and within an hour | D-13 | Nothing later: test limit |
| 10 | Anyone who controls the Cloudflare account can take over any administrator account, leaving no trace in the app until story 1.14 | D-7 | Story 1.14 for the trace; the power itself is by design (CA-51) |
| 11 | An installation restore within a code's hour could revive it | D-17 | Epic 8 (story 8.7) |
| 12 | CI traces of the browser test may hold that run's administrator recovery code (a throwaway local server's, expiring within the hour) | D-13 | Nothing later: test limit (as accepted limit 1.2 row 16 for the set-up code) |
