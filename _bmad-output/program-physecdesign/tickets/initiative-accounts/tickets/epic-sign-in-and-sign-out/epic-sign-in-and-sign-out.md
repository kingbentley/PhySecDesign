---
tracker_id: "SCRUM-16"
type: epic
title: "Story 1.3: Sign in and sign out"
parent: "initiative-accounts"
covers: ["R2", "R12"]
sources: ["_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md"]
companions: ["_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/.memlog.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/acceptance-trace.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/brownfield.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/code-review.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-adversarial.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-edge-cases.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-verification-gaps.md", "_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md", "_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md", "_bmad-output/program-physecdesign/archive-v6/epic-1-context.md", "_bmad-output/program-physecdesign/deferred-work.md", "site-studio/AGENTS.md"]
after: []
status: done
---

# Story 1.3: Sign in and sign out

## Description

As an administrator, I want to sign in with my email and password and sign out again, so that only I can act as my account.

A mandate and a foundation. FR-67 and NFR-5 require that only an account's owner can act as it, that a wrong password reveals nothing about which emails have accounts, and that repeated failures are slowed. Story 1.2 left an installation with one administrator who cannot sign in: after set-up the prototype opens to anyone. Every later Epic 1 story (invitations, two-step verification, My account, the access gate) acts on a signed-in account, so sessions, the sign-in page and sign-out come next.

## Outcome

Only I can act as my account.

## Requirements

- R1 (CAP-1): Once an administrator exists, anyone not signed in meets the sign-in page (S-26), which names the installation. Success: - Opening an installation that has an administrator, without a session, shows the sign-in page headed "Sign in to ‹installation name›", with no prototype. The visual source is the S-26 screen on the design canvas (`design-canvas.md`).
  - The fields "Email" and "Password" are labelled, use 16 px text and are filled by a password manager (`autocomplete` `username` and `current-password`). The button reads "Sign in". There is no "Forgot password" link (D-8).
  - While set-up is open, the set-up page shows as before, and the public session read answers `{ signedIn: false, installationName: null }` (E-11).
  - At `/setup` after set-up, a signed-out visitor sees "Set-up is already complete" with its link to `/`, which shows the sign-in page (A-25).
  - The prototype opens only where there is no server, as in the Sites package. Any other failure of the session read (network failure, no answer within 5 seconds, a 5xx or `updating` reply) shows a "Sign-in cannot be checked" page with Try again (D-7 amended, A-3, E-5).
  - Only a well-formed reviewer link skips sign-in, including one opened by a hash change on the sign-in page; a malformed `#review=` link shows the sign-in page (D-14, A-23, E-21).
  - The same rule applies to the set-up state read: the prototype opens only where there is no server, and any other failure to read the set-up state (network failure, no answer within 5 seconds, a 5xx or `updating` reply) shows story 1.2's "Set-up cannot be checked" page with Try again, at every address (D-7 amended again).
- R2 (CAP-2): An account holder signs in with email and password, and a failure reveals nothing about which emails have accounts. Success: - The administrator from story 1.2 signs in. The email is compared exactly after trimming and lower-casing (`normaliseEmail`), with no Unicode normalisation (D-15); the password is checked after `normalisePassword` against the stored scrypt hash with its stored parameters (story 1.2's D-9). Sign-in succeeds with the email typed in another letter case or with surrounding spaces, and with the password in another Unicode form (V-9).
  - The sign-in input accepts an email of at most 254 code points after `normaliseEmail` and a password of at most 1,024 UTF-16 units before normalisation, so every password set-up accepted can sign in. A 128-emoji password and an NFKC-shrinking (decomposed Hangul) password set at set-up both sign in (A-10, E-10).
  - A wrong email, a wrong password, the right password for an inactive account, or any fault of the sign-in ticket gets one refusal, "That email and password do not match.", with the same code, status and body in every case (V-9, D-5 amended).
- R3 (CAP-3): A signed-in browser holds a session that scripts cannot read, whose cookie name carries this installation's identifier, and that the server cannot leak. Success: - The session cookie is `__Host-<prefix>-<installation id>=…; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`, with no `Domain`. The identifier is random, created once by the installation object (D-1), survives an object restart and a change of the recorded public address (V-11), and is not cached in a Worker isolate (A-18, E-12).
  - Two installations on one host name are not isolated from each other's cookies: a browser sends every cookie for a host to every port. Isolation needs separate host names (D-12, E-3).
  - A reply can carry several cookies, appended one by one; a test reads them with `getSetCookie()` after the HSTS copy and finds each (A-9, E-14).
  - Storage holds only a hash of the token; a test reads the sessions table and finds no token. Two sign-ins issue two different tokens (CA-47). Signing in while carrying session X issues a new token Y, and X then reads as plain "not signed in" (V-8).
  - The server records each session's sign-in time and last use, which is set at sign-in only in this story (D-4 amended), and refuses a session 30 days after its sign-in (D-4); tests just under and just over 30 days use an injected time (V-18). The session read writes nothing. Expired sessions are pruned during sign-in attempts and completions; a session row that no cookie names expires the same way (E-17).
  - A cookie under this installation's own name that the server has ended, does not know (an unknown token, including another installation's token presented under this name), or finds expired or malformed is answered by the session read as `{ signedIn: false, … }` and cleared with the full clearing attributes (D-7 amended, A-2, E-5, V-5). Only a cookie under this installation's own name is ever cleared. A cookie named with another installation's identifier is ignored and never cleared, so signing in to or out of one installation on a host never signs the person out of another (criterion 17, CAP-10).
  - Neither the sign-in reply nor the session read contains the token; the sign-in reply equals its declared shape (V-10).
- R4 (CAP-4): The signed-in user can see who they are and sign out from the existing header. Success: The app header shows an account menu with the user's name and Sign out, on desktop and on the iPhone viewport. The trigger and Sign out are at least 44 px on the iPhone viewport and 32 px on desktop (A-24). An 80-character name is truncated in the header, with its full text in the menu and no sideways scroll, also at 200% zoom (E-19). When the tab becomes visible again it re-reads the session: signed out shows the sign-in page, another account reloads the app as that account (D-16, E-16).
- R5 (CAP-5): Sign out ends the session for good. Success: - After Sign out, the session ends on the server, the session cookie is cleared with its full attributes (`Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`), the browser's cookie store holds no session cookie in either browser, and the sign-in page shows (E-15). The marker stays: the sign-out reply sends no marker `Set-Cookie` (D-3, V-1).
  - Sign-out with an already-ended, unknown or absent session succeeds and clears the cookie (D-13, A-15, E-6). Ending a session is safe to repeat and is retried once after a bare reset (E-6).
  - Replaying the exact old cookie after sign-out, on the session read and on sign-out, gets "not signed in" and a clearing cookie, and the sessions table no longer holds the row (V-5).
  - If the server cannot confirm the sign-out, the page stays and says "You are still signed in. Try again." (E-6).
- R6 (CAP-6): The time a refusal takes does not reveal whether an email has an account. Success: - For an email with no account, or an inactive account, the password is checked against a stand-in hash: a random 16-byte salt and a random 32-byte value with the current parameters, made from no password and never the D-6 fixture, through the same hash queue as a real check (D-5, A-1, E-4).
  - A stand-in check that verifies is still a failure: the ticket marks it, and completion refuses success on it with the one message (A-1, E-4).
  - A test interleaves known-email and unknown-email refusals after a warm-up, 20 of each, and finds the medians within 100 ms of each other (CA-58), each median at least 150 ms. Shown once and recorded in spec 2: the test fails when the stand-in check is skipped (A-21, V-2).
- R7 (CAP-7): Repeated failed sign-ins are slowed, for every email and every known address alike, and the limit holds under attempts sent at once. Success: - After 5 failures in a row for one email, further attempts wait 1 minute × 2^(n−5), at most 15 minutes, after the last failure. An email's count clears 15 minutes after its wait ends, or, below 5 failures, 24 hours after its last failure (D-2 amended, CA-07, E-8).
  - At 20 failures from one known address within 15 minutes, attempts from it wait 1 minute × 2^(n−20), at most 15 minutes, after the last failure; once a wait has started, the address's failures stay counted until 15 minutes after the wait ends (D-2 amended, CA-07).
  - No address limit applies when the address is unknown (no `CF-Connecting-IP`): the email and marker counts hold alone. Twenty or more failures from the unknown address, spread over different emails, impose no wait, and a marker holder then signs in (D-11, A-7, E-2).
  - Attempts during a wait are refused and not counted (D-2).
  - The server's refusal reads "Too many attempts. Wait before trying again." with the wait in seconds; the page says "Too many attempts. Wait ‹duration› before trying again." The wait and its wording are the same for an email with no account (D-8, A-19).
  - A successful sign-in clears that email's count and the marker's count, and removes its own attempt from the address count; the rest of the address count stays (D-2).
  - Counts by entered email, by known network address and by marker are kept in the installation object's storage, never read from a log, and so apply equally to an email with no account (CA-43). An email's key is an HMAC-SHA-256 of the normalised email under a random key kept in the installation object (A-13).
  - Every count row has an indexed clearing time and is pruned in bounded steps; 1,000 distinct email rows leave the work of one attempt unchanged (A-14).
  - An attempt is counted before its password is checked and the count is lowered only when the password proves correct, so of attempts sent at once no more than the limit are checked (CA-43). Attempts sent at once in tests carry no cookies (A-6).
  - Under the self-hosted runtime the counts hold across a restart: one failure for an email before, four after, then the wait (V-17).
- R8 (CAP-8): Someone who knows an email cannot lock its owner out of a browser the owner has signed in from, and the marker gives no one unlimited guesses. Success: - After a successful sign-in the browser holds a marker: `__Host-<prefix>-m-<installation id>=…; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000`, no `Domain`, holding the account's identifier, a random marker identifier and an expiry, signed with HMAC-SHA-256 under a random key kept in the installation object. It lasts 1 year, is renewed at each sign-in, is kept on sign-out, and a browser holds one per installation, for the account last signed in there (D-3, A-5, E-13, V-6).
  - A valid marker skips the email's wait but not its count. Attempts carrying it have their own count with the email's rules (5 free, then 1 minute doubling to 15); while that count waits, the marker is treated as absent (D-2 amended, A-17, E-1).
  - Route tests parse the marker's `Set-Cookie`, find a later expiry after a second sign-in and none in the sign-out reply; an expired marker counts as no marker (V-1). A store test shows a marker attempt raising the email count, and after 5 marker failures the email's wait applying to it (E-1).
  - A test locks an email from one address, then signs in with the correct password from a browser holding the marker (CA-44); a Playwright test shows this in a real browser's cookie store (V-1).
- R9 (CAP-9): Another site cannot sign a person in to an account of its choosing, or sign them out. Success: The sign-in request, the sign-out request and any other request that changes anything with a session cookie are refused (`origin_refused`) unless their `Origin` equals the app's origin and they carry the app's header (standing rule 13). The session read changes nothing (D-4 amended). A declaration sweep test requires every non-GET route that reads the session cookie to be `appOriginOnly` (V-12).
- R10 (CAP-10): Installations share no sign-in. Success: Of two test installations deployed from one build, with different administrator emails, an account of one cannot sign in to the other, a session cookie from one is refused by the other, and one's token sent under the other's cookie name is refused (V-4). Two installations on one host name with different ports keep separate sessions and separate markers, so signing in to one does not sign the person out of the other; they are not isolated from each other's cookies (D-12, A-5).
- R11 (CAP-11): Sessions are outside project revisions. Success: A revision restore leaves sessions unchanged. Sessions live only in the installation object. A server test over the installation object's registered operations finds that only sign-in completion, ending a session and the bounded pruning touch the sessions table (A-4, V-13). A Playwright test signs in, saves a named revision, restores it and finds the account menu still showing the name (V-13).
- R12 (CAP-12): Sign-in works and holds its limits on real Cloudflare. Success: On a deployed Cloudflare test installation: the scrypt hash is accepted without a platform error (R9); sign-in completes in under 1 second at the median of 20 sign-ins (CA-08); of 25 wrong sign-ins for one email with no failures, sent at once with no cookies over 25 separate connections, exactly 5 are checked against the password and 20 receive the wait (CA-43, A-6, V-19). The same 25 carrying a valid marker are limited by the marker's count: exactly 5 checked (A-6, D-2 amended).
- R13 (CAP-13): A password hash made on one host verifies on the other. Success: A known-answer fixture, made once under the self-hosted runtime by the probe in `deploy/probe/` with the production parameters and committed with its origin recorded, verifies through `verifyPassword` in the server tests, under workerd through the probe run by the smoke test, and on Cloudflare through the same probe deployed to the test account and deleted afterwards. The probe imports `server/auth/password.ts`, uses the app's compatibility date and flags, and is built by Wrangler (`wrangler deploy --dry-run --outdir`). A wrong password fails on each host (D-6, A-22, V-3).
- R14 (CAP-14): The sign-in page and the account menu get repeatable browser tests. Success: - Playwright tests in `site-studio/browser-tests/`, in desktop Chromium and WebKit with an iPhone viewport, sign in and find the account menu with the name, sign out and find the sign-in page, and show a wrong password refused with the one message and a wait stated. axe finds no serious or critical violation on the sign-in page, on the "Sign-in cannot be checked" page, or with the account menu open (standing rule 15).
  - The wait test uses an email with no account and its own `CF-Connecting-IP`; tests that produce failures stay under 20 per known address (V-15).
  - The set-up done page's next step reads "Sign in with the email and password you just chose.", and a plain link "Sign in" to `/` replaces "Open Site Survey Design" (D-9, A-8, E-21). `signin.spec.mjs` asserts the link with mocked replies (V-20).
  - Three deliberate breakages each fail the suite: the `autocomplete` attributes removed, "No account with that email" shown, the account menu left out of the header; the failing tests' names are recorded in the spec 3 file (V-22).

## Constraints

- One server build for both hosts. Host-specific code only behind `server/files/` and `server/update/` (plus story 1.2's D-1/D-8 transport code), exactly two Durable Object classes, and no D1, Workflows, Queues, scheduled-trigger or KV bindings (AD-16, standing rule 7). The probe in `deploy/probe/` is a separate test Worker, never part of the app's build.
- Every new route is under `/api/v1/` and declared in `shared/routes.ts` with input and reply schemas. A refusal carries a reason code, may name a field or a wait in seconds, and never repeats an entered value (AD-22).
- Sign-in failure counts live in the installation object's SQLite storage and are raised before the password is checked. A count in a Worker's own memory is only an extra guard (CA-43).
- The password, its hash, the session token, the marker and the email of a failed attempt never appear in logs, replies or refusals; a test watching `console` over sign-in, failure, wait and sign-out finds none (V-10). Only hashes of session tokens are stored (NFR-5, AD-17).
- Passwords are checked as `normalisePassword(password)` and emails compared as `normaliseEmail(email)`, from `shared/setup.ts` (story 1.2's D-9, D-15).
- One scrypt hash runs at a time per Worker isolate: real checks, stand-in checks and set-up hashing share one queue (D-5). At most 20 wait behind the running hash; another request is refused as busy, the same for every email (D-5 amended). The queue's slot is released however its request ends. Server tests read the queue's active count and find its peak is 1 with set-up's hash waiting its turn (A-12, V-7), find the 21st waiting request refused as busy, and find a cancelled waiting request releasing its slot (E-9).
- `Secure` is always set on the session and marker cookies, on every host and in local runs (D-10).
- Rules the page and the server share are written once in `shared/`, in TypeScript, with tests (standing rule 6). The app stays JavaScript; `shared/` and `server/` stay TypeScript. Dependency versions are exact, with no new dependency. Tests that existed before story 1.2 are unchanged. Of story 1.2's browser tests, only these are updated: the two assertions D-9 changes, and the test "when the state cannot be read, the prototype opens and the set-up address offers to try again" (`setup.spec.mjs` lines 265–276), which D-7 amended again changes.
- `callObject` keeps story 1.2's D-2 as amended: reads may be retried once after any reset; writes only on the shown version-stop reason. Tests inject a bare reset on counting an attempt and on completing it and find no retry, and on the session read and on ending a session and find one (V-16, E-6).
- New screen parts meet UX section 10 (4.5:1 contrast, a visible 2 px focus ring, labelled 16 px fields, usable at 200% zoom, 44 px targets on the iPhone viewport and 32 px on desktop) in the white and teal direction with `BrandMark` (standing rule 5).
- Browser tests cover flows and on-screen refusals. Limits, timing, cookie attributes and the marker are tested in server tests in Cloudflare's runtime (standing rule 15).
- Criteria that name a deployed Cloudflare test installation are checked there, on the "PhySec Site Studio" test account (definition of done).

## Done when

- On a deployed Cloudflare test installation, the administrator opens the `https://` address, sees the sign-in page with the installation's name, signs in, finds their name in the account menu, signs out, and the old cookie then reads as not signed in. Wrong passwords show one message and then a wait.
- In local and CI runs, the server tests show the cookie attributes, the timing parity, the limits under simultaneous attempts and the marker; the Playwright suite shows sign-in and sign-out passing in Chromium and WebKit with axe clean.

## Boundaries

- Invitations (story 1.4).
- The second sign-in step and its pending token, CA-46 (story 1.5).
- My account, the session list, the idle limit CA-18, which requests count as use beyond sign-in (CA-19), sign out everywhere, the pending-input warning on sign-out CA-48, and whether a password change invalidates markers (story 1.6).
- The access gate and route classes (story 1.8); deactivation (story 1.9).
- The recovery code clearing the wait (story 1.13); activity-log entries for sign-in (story 1.14).
- "Forgot password" (story 1.17); access tokens (story 1.19).
- Refusing sign-in while an update record exists (story 9.3, AD-20).
- Self-hosted proxy address rules (story 2.22), on which self-hosted address limits depend (D-11).
- Moving project data to the server (Epic 2). Until then the browser's local project stays for whoever signs in next on that browser (D-7; story 1.7's CA-49 later clears it when a different account signs in).

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-accounts/initiative-accounts.md, section Requirements, R2, R12
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 1.3: Sign in and sign out"
- spec (version 6, with its decisions and code map where it had them) — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-3-sign-in-and-sign-out/SPEC.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/.memlog.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/acceptance-trace.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/brownfield.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/code-review.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-adversarial.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-edge-cases.md
- companion — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-sign-in-and-sign-out/review-verification-gaps.md
- source — _bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-2-set-up-a-new-installation/SPEC.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/cloudflare-limits.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md
- ux — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md
- source — _bmad-output/program-physecdesign/archive-v6/epic-1-context.md
- source — _bmad-output/program-physecdesign/deferred-work.md
- source — site-studio/AGENTS.md

## Notes

- Assumption: The Worker, not the installation object, runs scrypt, as at set-up. The object counts the attempt and answers the stored hash or a stand-in signal, the installation's identifier, and a one-time ticket lasting 5 minutes. The ticket records, inside the object, the account (or "stand-in"), the email key, the address key (or "unknown"), the marker identifier if a valid one was presented, the identity of the stored hash that was handed out, and the hash of any session the browser presented. The Worker verifies. A second object call passes only the ticket and the outcome; it treats a stand-in ticket as a failure, re-checks that the account is still active with the same stored hash, and on success lowers the counts, clears the email's and the marker's counts, ends the presented session and stores the new session's hash (A-1, E-4, E-22, D-5 amended).
- Assumption: The sign-in schema refuses only a missing or empty field, an email over 254 code points after `normaliseEmail`, or a password over 1,024 UTF-16 units before normalisation (`invalid_input`, not counted). Any other value takes the one-message path, so a password that breaks the set-up rules is simply wrong.
- Assumption: An email's count key is an HMAC-SHA-256 of the normalised email under the object's random key, so a copy of the count rows without that key does not reveal which addresses were tried by hashing a list of candidates. The key is kept in the same installation storage (the identity table), so a complete copy of that storage includes it and does not have this protection; protecting against a complete export would need the key kept elsewhere, which this story does not require.
- Assumption: Sessions, count rows and tickets each carry an indexed expiry or clearing time and are deleted in bounded steps during sign-in attempts and completions, never during the session read.
- Assumption: An infrastructure failure after an attempt is counted (scrypt failing, a reset before completion, a full queue met after counting) leaves the count raised; this is accepted (E-17).
- Assumption: An account with `active = 0` gets the one message. Deactivation itself is story 1.9.
- Assumption: The public session read reports whether the caller is signed in, the account's name if so, and the installation's name (`null` while set-up is open). The sign-in page shows that name to anyone, so this reveals nothing more.
- Assumption: The Worker passes the object every cookie whose name has the session prefix; the object uses the one named with its own identifier. No isolate keeps the identifier.
- Assumption: The network address is set-up's `clientAddressKey` (`CF-Connecting-IP`, IPv6 by /64); an absent address is "unknown", which D-11 exempts from the address limit.
- Assumption: New installation-object tables are created if absent under data format 1. Pre-release installations are re-created, not converted (standing rule 8).
- Assumption: The installation identifier (D-1) is created when the installation object is first created, before set-up, and never changes.
- Assumption: The wait's duration on the page is worded as at set-up ("2 minutes 30 seconds", `waitWording`) (D-8).
- Assumption: "Two installations on one host with different ports" is a browser cookie-jar behaviour, checked by a local browser test against two local servers in one browser context. `workers.dev` addresses cannot differ by port.
- Assumption: "A cookie from one installation is refused by the other" and "an account cannot sign in to the other" are checked on two deployed test Workers, as in story 1.2 spec 4, with a local server test that a cookie under a foreign installation identifier is ignored (not read, not cleared) and an unknown token under this installation's name reads as not signed in.
- Assumption: Sign-in is not yet refused during an update: the update record arrives with story 9.3.
