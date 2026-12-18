# Story 1.17: evidence (build spec 10)

Shows, for each criterion of `acceptance-trace.md`, the test as named in its file today, the command that runs it and where it stands. Written on 2026-12-18 against `1cb21ef` (builds 1 to 9 merged on the story branch). Paths are relative to `site-studio/`: `S` is `server-tests/`, `U` is `tests/`, `B` is `browser-tests/`. Test names are copied from the files and cut at a colon or a long clause. No key, link, secret, password or email address is written here.

Who read what: the build 10 session read the names of the cited tests and the bodies of about a dozen; a separate reviewer then read the body of every cited test, and the rows below follow that reading. The session filled in the results from its own logs.

**Updated 2026-12-18 by the whole-story review's fix round** (`review-whole-story.md`, D-29 to D-34): rows 1, 11, 13, 14, 15, 16, 19a, 20 and 25, commands C8 to C13, and the parts that name the fix round. Those rows' Result cells stand on C8 to C13; every other row stands on C1 to C7 and its tests passed again in C9, C10, C12 or C13, whichever runs them. C7 was not run again: it ran the tree before the fix round.

The rule for results: a criterion's result is that of its named tests in the commands its row lists, and every one passed unless "Runs that failed" names it. A group of tests is marked "(group)"; a title cut to match several tests carries their number.

## Commands

All from `site-studio/`. The browser files are those builds 3, 7, 8 and 9 name: `reset-page`, `email`, `settings`, `signin`, `session-in-place`, `users-invite`, `users-links`.

| # | Command | Date | Result | Time |
|---|---|---|---|---|
| C1 | `npm run typecheck` | 2026-12-18 | clean, exit 0 | 13 s |
| C2 | `npm test` (U) | 2026-12-18 | 1,324 passed, 0 failed, 0 skipped | 20 s |
| C3 | `npm run test:server` (S) | 2026-12-18 | first run: 2 failed of 1,744 (see "Runs that failed"); second and third runs: 97 files, 1,744 passed, 0 failed, each | 196 s, 162 s, 168 s |
| C4 | `npm run build` | 2026-12-18 | passed | 32 s |
| C5 | `npx playwright test --config browser-tests/playwright.config.mjs --project=chromium` with the seven files above | 2026-12-18 | 171 passed, 0 failed, 0 skipped, no retry | 21.0 min |
| C6 | the same with `--project=webkit-iphone` | 2026-12-18 | 171 passed, 0 failed, 0 skipped, no retry | 17.2 min |
| C7 | the self-hosted run (below), a script outside the repository, run three times | 2026-12-18 | third run: 56 checks passed, 0 failed (the first: 23, 0; the second: 53, 0) | 28 s (third run) |
| C8 | `npm run typecheck`, the fix round's tree, as every row below | 2026-12-18 | clean, exit 0 | 11 s |
| C9 | `npm test` (U) | 2026-12-18 | 1,325 passed, 0 failed, 0 skipped | 18 s |
| C10 | `npm run test:server` (S), twice | 2026-12-18 | 97 files, 1,751 passed, 0 failed, each | 183 s, 176 s |
| C11 | `npm run build`, before C12 and C13 | 2026-12-18 | passed | 21 s |
| C12 | C5 again | 2026-12-18 | 174 passed, 0 failed, 0 skipped, no retry | 18.2 min |
| C13 | C6 again | 2026-12-18 | 174 passed, 0 failed, 0 skipped, no retry | 16.0 min |

"Both" in the table means C5 and C6. C5 and C6 run seven files; the rest of the browser suite was not run here, CI runs it. The browser servers serve `dist`, so C4 comes before C5 and C6. `email.spec.mjs` causes about 22 messages a run (21 before the fix round) for each project; keep it under 100 an hour.

## Criteria

"Shows less" says where the test is weaker than the criterion. Server tests (S) run in the Workers test pool with a stand-in service and an injected clock where a row says so; they do not run on a deployed Cloudflare Worker or under the self-hosted runtime (C7 does the second). The Result cells follow the rule above.

| # | Test (file) | Command | Shows less | Result |
|---|---|---|---|---|
| 1 | "Turn email on and off (criterion 1)…" (B `email.spec.mjs`), both | C5, C6 | Saves Resend only. It sends no message. Turning off asks first (D-34). "A typed key goes with its service (D-13)…" (B `email.spec.mjs`), both, saves Postmark and shows that a key typed for Resend is neither saved nor sent for it. | Passed |
| 2 | "First save: the key encrypted, last 4 only, in no reply; version 2 and three entries" (S `email-settings.test.ts`); the same B test as row 1 | C3, C5, C6 | The page keeps no part of the key beyond its last 4. | Passed |
| 3 | "Accepted, resend" and "Accepted, postmark" (S `email-send.test.ts`, two tests); "Status: 400, 401, 403, 422, 429 and 503 are refused, 500, 502 and 504 unconfirmed…" (S, same file); "Test accepted", "Test refused", "Not confirmed" (B `email.spec.mjs`), both | C3, C5, C6 | The request's shape is as the services' documents read on 2026-12-17; only a real account confirms it (D-23). | Passed |
| 4 | "Email an invitation (criterion 4)…" (B `email.spec.mjs`), both; "Email off (story 1.17, spec 9)…" (B `users-invite.spec.mjs`), both: no "Email it" when email is off or not working; "Accepted: one message to its email…" (S `email-invitation-and-notice.test.ts`) | C3, C5, C6 | Stand-in only. | Passed |
| 5 | "A message to an active account: one, to the stored email…" (S `email-job.test.ts`); "Forgot password to a new password (criteria 5, 9, 17; D-22)…" (B `email.spec.mjs`), both | C3, C5, C6 | The message reaches the stand-in, not a mailbox. | Passed |
| 6 | "Median times (6): 20 known and 20 unknown… medians within 100 ms, and the stand-in has received nothing when each reply arrives" (S `email-forgot.test.ts`); "No read of the accounts…" (same file); C7 case 1 | C3, C7 | The pool test's clock puts the job two hours away, so it shows that the request itself sends nothing. C7 case 1 shows the order with the real alarm, for one request: no message when the reply came, one after. The median test shares story 1.3's timing risk (deferred row 1470, not taken). There is no test named "Reply before the job". | Passed |
| 7 | "Public address: the link starts with the stored address…" (S `email-job.test.ts`); "Forged host…" (S `email-forgot.test.ts`; S `email-invitation-and-notice.test.ts`); C7 case 1 | C3, C7 | C7 case 1 sends "Forgot password" with a forged `Host`, a matching `Origin` and a forged `X-Forwarded-Host`, one request, and the link still starts with the stored address. | Passed |
| 8 | "Secret: 43 characters, only its hash in password_resets, and in no table during the send or after it" (S `email-job.test.ts`); "Secrets and Not empty…" (S `activity-secrets.test.ts`); the console check after every test in `email-job.test.ts` (no line may hold a link's secret); "Open, Query (criterion 2)…" (B `reset-page.spec.mjs`: no hash or query in the address bar, `Referrer-Policy: no-referrer`); C7 (the held output holds none of the reset secrets met) | C3, C5, C6, C7 | That the 32 bytes are random is read from the code (`prepareResetLink` in `resetLinkStore.ts`), not tested; the test shows 43 base64url characters. "Open, Query" uses a real administrator's link, not an emailed one; both open the same page. | Passed |
| 9 | "Use: with two-step on, the new password works, both sessions end, the wait is gone, the old marker skips no new wait, the sign-in still asks for a code and no cookie is set", "Set-up owed…", "Earlier unread notice…" (2 tests) (S `emailed-reset-links.test.ts`); "Forgot password to a new password…" (B `email.spec.mjs`) | C3, C5, C6 | None. | Passed |
| 10 | "Notice (10): the owner's message names the administrator and holds no link…", "Notice not sent: one entry naming the account on each path…" (S `email-invitation-and-notice.test.ts`); "Unused links and Activity…" (B `email.spec.mjs`), both: a notice reaches the stand-in and Activity shows "Reset notice not sent" | C3, C5, C6 | No browser test reads the notice's text. | Passed |
| 11 | "Cancels on acceptance…", "Cancels on acceptance, not before…", "Two emailed links accepted in either order…" (S `emailed-reset-links.test.ts`); "Earlier administrator's link, the service accepts…" (S `email-job.test.ts`, one of 3 tests); "No administrator's unused link cancelled…" (same file: the entry names a cancelled link only when there was one, D-33) | C3 | The `emailed-reset-links` tests call the store's acceptance directly; that the link is cancelled only when the service accepts (D-7) is shown by the `email-job` test. | Passed |
| 11a | "Earlier administrator's link, the service…" (3 tests), "An administrator issues during the send…", "Two rows for one account…" (S `email-job.test.ts`) | C3 | None. | Passed |
| 11b | One test for each cancelling event, "Overtaken: …" (S `email-overtaken.test.ts`, seven tests); "Link cancelled during the send…" (3 tests, S `email-job.test.ts`) | C3 | None. | Passed |
| 12 | "Sent to the mailbox only (12)…" (S `email-forgot.test.ts`) | C3 | The stand-in is the mailbox. | Passed |
| 13 | "Forgot password without email (criterion 13)…" (B `signin.spec.mjs`), both; "Refused when not working (13)…" (S `email-forgot.test.ts`, a saved key that no longer decrypts included, D-31); C7 case 0 (refused 409 `password_reset_email_off`, the signed-out read says false) | C3, C5, C6, C7 | A real change of the email setting while the sign-in page is open is not shown (build 8 note); the page's own re-read is ("A re-read that finds email turned on…"). | Passed |
| 14a | "Email off (14a): … write no waiting row and send no request…" (S `email-invitation-and-notice.test.ts`); "Off or not tested: nothing sent, email_off…" (same file); "Email off (story 1.17, spec 9)…" (B `users-invite.spec.mjs`), both; C7 case 0; the earlier suites (C2, C3, C5, C6) | C2, C3, C5, C6, C7 | The pool test counts the object's own fetch calls and the stand-in's messages. C7 case 0 saves nothing, signs in, invites, accepts and issues a reset link, and the stand-in has received nothing after 4 s. C5 and C6 run seven files; the rest of the browser suite was not run here, CI runs it. | Passed |
| 14 | "First save: …version 2 and three entries" (S `email-settings.test.ts`); "A message to an active account: …one entry" and "400; 502: …" (S `email-job.test.ts`, the not-confirmed entry); "Secrets and Not empty…" (S `activity-secrets.test.ts`); "Unused links and Activity…" (B `email.spec.mjs`: each entry names its account, D-30); "reset_link_emailed…" (U `activity-describe.test.mjs`, three tests) | C2, C3, C5, C6 | None. | Passed |
| 15 | "Refused, not confirmed, cancelled meanwhile (criterion 15)…" (B `email.spec.mjs`), both; "Session and role, the panel closed before the reply…" (same file), both | C5, C6 | Stand-in only. | Passed |
| 16 | "Same status, headers, body and row (16)…" (S `email-forgot.test.ts`); "The cap tells nothing of an email (16)…" (S `email-forgot.test.ts`, two tests, D-29); "An email with no account (criterion 16)…" (B `email.spec.mjs`), both | C3, C5, C6 | The hour's 100 messages and the count of one's own messages can still tell (`review-whole-story.md`, F1 and F2), for the product owner to rule. | Passed |
| 17 | "Once: of two uses at once one succeeds and one is refused, with one entry…" (S `emailed-reset-links.test.ts`); "Forgot password to a new password…" (B `email.spec.mjs`: the used link then refuses), both | C3, C5, C6 | None. | Passed |
| 18 | "Origin and header: the use and the read from another origin, or without the app's header, are refused…" (S `emailed-reset-links.test.ts`); "Origin, header, a malformed email, a long one…" (S `email-forgot.test.ts`) | C3 | None. | Passed |
| 19 | "One hour: an emailed link works 1 ms before its hour and is refused at the hour…", "One hour, as the message says…" (S `emailed-reset-links.test.ts`) | C3 | Injected clock. | Passed |
| 19a | "Fourth in an hour: 3 messages and one entry naming the account…" (S `email-job.test.ts`) | C3 | Injected clock. | Passed |
| 19b | "Eleventh from one address (19b)…", "Unknown address: 15 requests with none are none refused by address, and the account's 3 holds" (S `email-forgot.test.ts`) | C3 | The client address is given by the test; self-hosted it can be chosen by the visitor (limit 6). | Passed |
| 20 | "Hundred and first (criterion 20)" (group, 3 tests, S `email-send.test.ts`); "Every kind counts (20)…", "Over the limit (20)…" (S `email-invitation-and-notice.test.ts`); "Answered by the test (criterion 20)…" (B `email.spec.mjs`), both; "Refusals answered by the test…" (B `email.spec.mjs`), both: the test message's over-limit line | C3, C5, C6 | The hundred are rows put in by the test, not messages sent. The browser cases have the reply answered by the test. | Passed |
| 21 | "Many addresses (21)…", "Eleventh from one address (19b)…" (S `email-forgot.test.ts`); "Hundred in the hour: a due row is dropped, nothing is sent, and one entry says so…" and "Fourth in an hour…" (the account limit's entry) (S `email-job.test.ts`); "Hundred and first…" (S `email-send.test.ts`) | C3 | Narrower than the story's line (D-15): one entry an hour for each key, at most 20 addresses an hour and one further entry. | Passed |
| 22 | "Stale, with any fault besides: settings_changed, nothing written", "No key sent to another service (criterion 22), or on a first save…", "Off: the key's row and the sender gone…" (S `email-settings.test.ts`) | C3 | None. | Passed |
| 23 | "Address: each service's fixed host and path exactly, never redirected…", "Redirect…", "Slow and hung…", "Key echoed back (D-3): [key] in its place… nothing of it in the log" (S `email-send.test.ts`); "Refused, unconfirmed…" (S `email-invitation-and-notice.test.ts`); the console check after every test in `email-job.test.ts` and `forgot-helpers.ts`; "the one outside fetch (D-2)", "the fixed addresses (D-1)" and "EMAIL_STAND_IN (D-18)" (groups, 5 tests, U `outgoing-requests.test.mjs`); C7 (case 3 network, and the search of the held output) | C2, C3, C7 | The sweep reads source text, so a fetch reached through another name is not seen. There is no test named "Runtime log". C7 case 3 shows that under the default network the stand-in is not reached; C7's search shows the held output holds none of the keys, passwords, secrets or emails. | Passed |
| 24 | "the object stops (criterion 24)" (group, S `email-job.test.ts`: "Restart before a send…", "Restart during a send…"); "Service key unreadable (…)" (4 tests, a reason in brackets), "Group changed, or email off, while waiting…", "Fifteen minutes…" (same file); "Another release calls during the send" (group, S `email-send.test.ts`: "The object stops itself…"); C7 case 2 | C3, C7 | A deployment is simulated by a call from another release; no real one was made. C7 case 2 stops a real `workerd` process between the reply and the send, on disk storage. | Passed |
| 25 | This file; the rows of `deferred-intake.md` below | C1 to C7 | See below and "What is not shown". CAP-9 also asks for the dated lines of stories 1.18 and 1.19: `deferred-work.md`, "Deferred from: story 1.17 spec (2026-12-17)", holds lines 1 to 8 and 10 of `deferred-intake.md`'s ten (1375, 1260, stories 1.18, 1.19, 2.23, 2.21 and 2.22, 4.2, Epic 8, Epic 9). Line 9 (limits 1 to 5, 7 to 9 and 11 to 26, and limit 27, into `accepted-limits.md`) waits until the story is done. | Passed |

## Runs that failed

The first run of C3 (14:58) failed two tests of `server-tests/email-job.test.ts`. Neither is cited in a row above.

- "Email change or deactivation during the send: the sent link is refused": `Network connection lost`, thrown by the test's own control request to the stand-in (`email-helpers.ts`, `control`), before any assertion.
- "a send that throws is unconfirmed: not repeated, its link kept, and one log line says so": expected one emailed link and one entry, found none, with the last failure `unconfirmed`. The test's set-up sends the test message and checks only that the route answered 200. Had that message lost its connection, email would not be working, and the job would drop the row (D-11): no link, no entry, and that last failure, exactly what was found. This cause is inferred from the code and the output; the log does not show the lost message itself.

Both fit one cause, a connection to the local stand-in lost under the full run. Why it was lost was not found. No code or test was changed then; the fix round made every such set-up expect its test message to be accepted, and the test's own control call is tried once more when its connection is lost. Afterwards the file passed alone three times (69 of 69 each) and the full C3 twice.

In the fix round, a full server run made before its review (while five reviewers read on the same machine) failed 1 of 1,750: `invitation-page-text.test.ts`, "sends the secret only in a JSON body…", timed out at the default 5 seconds. The round changes neither that file nor the client it loads for that request; the file then passed alone (14 of 14) and in both runs of C10. Taken as load on the machine, which is not proven.

## Deferred items taken (`deferred-intake.md`)

| Row | Met by |
|---|---|
| DW 1260 (the Email group, its key row, links from the stored address) | rows 1, 2, 7 and 22 above |
| DW 171–177 (a use clears the wait and ends the markers) | "Use: … the old marker skips no new wait…" (S `emailed-reset-links.test.ts`) |
| DW 181–186 and AL 147 (unknown address: no address limit, the other counts hold) | "Unknown address: 15 requests with none…" (S `email-forgot.test.ts`) shows the account's 3 holds; "Hundred in the hour…" (S `email-job.test.ts`) and "201st in 2 seconds…" (S `email-forgot.test.ts`) show the others with a known address |
| DW 217–224 (one hash queue, its busy refusal) | "Busy hash queue: the use is refused signin_busy, uncounted… the link still works" (S `emailed-reset-links.test.ts`) |
| DW 238–245 (b) (emails compared after trimming and lower-casing) | "Sent to the mailbox only (12)…" (S `email-forgot.test.ts`) |
| Story 1.11 limits 4 and 8 | "Notice (10)…" (S `email-invitation-and-notice.test.ts`) meets limit 8 in part (the owner is told, with email); limit 4 (a link cannot be copied again) stays |
| 1495, in part (`includes` with a fixed message) | the new tests use `expect(….includes(…), "message").toBe(false)`, e.g. `email-forgot.test.ts` "Sent to the mailbox only (12)…"; the shared `refusalOf` is unchanged |
| 1375, for `InvitePanel.jsx` only | "Copy result order (deferred row 1375, story 1.17 spec 9)…" (B `users-invite.spec.mjs`), both; `ResetLinkPanel.jsx` keeps its entry |
| AL 155, AL 65 | kept, not tests |

## The self-hosted run (C7)

Run three times on 2026-12-18 on the Windows workstation, from the `dist/` the session built at 15:01 (C4 passed), with workerd 1.20261117.1 and the Worker bundle copied unchanged (SHA-256 of `dist/worker/index.js`: `5e9a03cef3917d41388dcd9f29087604bfe86683a905cdfe0784e71b92007252`). The script is a one-off outside the repository (`scratchpad/selfhost-run/run.mjs`; not kept in it). It copied `dist/worker/index.js` and `deploy/selfhost/config.capnp` into a temporary folder of the same shape, added the set-up code and `EMAIL_STAND_IN` (the script's own stand-in on 127.0.0.1, counting every request) as text bindings, started `workerd` as `smoke.mjs` does (the deployment key only in the child's environment, output held in memory), and removed the folder afterwards. Every secret was generated at run time and printed nowhere. One storage and one port served all the cases.

The first run (23 checks) had cases 1 to 3 below without case 0, without the forged `Host` and without the output search; the second (53) had all of them; the third adds one control to each search. **This table is the third run: 56 checks passed, none failed, 28 s.** All three agree wherever they check the same thing. The script printed case 0's lines after the heading of case 1; the order of the lines is the order below.

The network: cases 0 to 2 used a service named `internet` that allows `local` addresses only (`allow = ["local"]`), so no public address is reachable. Case 3 used the same configuration without that service, so the default (public addresses only) applied.

| Case | What was run | What happened |
|---|---|---|
| 0 | After set-up and sign-in, with nothing saved (email off): the signed-out session read; "Forgot password"; a second account invited and accepted; an administrator's reset link issued for it | The signed-out read said `passwordResetByEmail` false. "Forgot password" was refused 409 `password_reset_email_off`. The reset link was issued (200). After 4 s the stand-in had received nothing at all. |
| 1 | Saved the public address `https://stored.example.test`; saved the Email group (Resend); sent the test message; one "Forgot password" for the administrator, sent with `node:http`'s request with a forged `Host`, an `Origin` matching it and a forged `X-Forwarded-Host` | The test message was accepted and email was working. "Forgot password" answered 200 `{}`, with no message at the stand-in when the reply came. Exactly one reset message arrived, and still one after 4 more seconds. Its link starts with the stored public address and the message holds no part of the forged host. The reset read accepted the link (200). |
| 2 | A second "Forgot password" (a plain request); the process killed in the same step as the reply was read (37 ms between the kill call and the process ending); then restarted on the same storage; the script only checked that the socket accepts a connection (no HTTP request) | The stand-in had 0 new messages at the kill, 0 when the process had ended and 0 after 4 more seconds stopped. **The message came by itself**, within the first 0.2 s after the socket was open and before any request: the object's alarm was still stored and workerd ran it at start-up. After the first request (GET status) and 5 more seconds there were exactly two reset messages in all, so none was repeated. The second link was accepted by the reset read and starts with the stored address. |
| 3 | The process stopped and started again on the same storage with the network unchanged and `EMAIL_STAND_IN` still named; signed in; test message; "Forgot password" | The test message answered `unconfirmed` (no status), with nothing at the stand-in. "Forgot password" answered 200 `{}` as usual. After the job ran, Settings showed a newer last failure (`unconfirmed`), and after 4 more seconds the stand-in still had nothing new. Control: a request from the script itself reached the stand-in (its count rose by one). |

Reset messages counted for the administrator: three in the hour (cases 1 and 2 sent; case 3's was counted and failed), the limit, so none was refused for it.

After each of the three stops (case 2's kill, the end of case 2, the end of case 3) the script checked that workerd's held output holds none of: the service key, the deployment key, the set-up code, either password, the administrator's email (also the typed email), the second account's email, and any of the reset secrets met so far (the invitation's, the administrator-issued link's, and each emailed one). Each was "no"; only yes or no was printed and the output was never printed. The control: the output held exactly the sender's log lines expected, none while every message was accepted and two in case 3, so the search reads what `workerd` logs.

What this shows beyond the pool tests: the bundle's email job, its alarm and its storage under the self-hosted runtime on disk; that an alarm left by a stopped process runs at the next start without a request; that with the runtime's default network a loopback email service address is unreachable (D-18's variable alone opens nothing); and the off case and the forged `Host` on a real listener. It shows less: the stand-in is not a real service, one process and one platform were used, and the forged `Host` was one request.

## What is not shown

- A real service's acceptance of our request as it is today (Resend, Postmark).
- Arrival in a mailbox, and spam handling.
- A link that arrives unchanged after a real service has carried it.
- The job across a real Cloudflare deployment (the alarm after a deployment, an old object running old code for minutes, D-4).
- A forged `Host` on a real network path beyond the one request of C7 case 1.
- The rest of the browser suite (C5 and C6 run seven files; CI runs the whole suite).
- That the self-hosted runtime's default network reaches a public `https:` address: C7 shows only that it blocks a loopback one.
- `smoke.mjs` is unchanged and checks nothing about sending: `tests/outgoing-requests.test.mjs` fails if a file under `deploy/` names `EMAIL_STAND_IN` (D-18), and without it a smoke run with email on would call a real service. The self-hosted evidence is therefore the one-off run above, not a standing check (limit 27; story 1.18, then story 2.24).

## Optional run with a real service (D-23): steps for the product owner to approve. Not run.

Needs the product owner's own service account, a sender address the service has verified, a mailbox, and, for step 6, a Cloudflare account. Each step needs approval at the time.

1. Choose a throwaway installation (not one in use). Set it up with an administrator whose email is the mailbox's own. Check that the public address in Settings is the https address the installation is opened at (plain http is refused) and that a deployment key is set.
2. Settings, Email: pick Resend, enter the verified sender and the service's key, save. Press "Send a test message". Expect "accepted"; confirm the message arrives in the administrator's mailbox, and note whether it landed in the inbox or spam.
3. Sign out. At most 3 reset messages an hour go to one account; after that the reply is the same and nothing is sent. On the sign-in page press "Forgot password", enter the administrator's email. Expect the one reply; confirm one message arrives and its link opens the reset page with the address unchanged (compare it with the public address in Settings).
4. Use the link to set a new password; confirm the link then refuses and the sign-in works.
5. Repeat steps 2 to 4 with Postmark (mind the 3 an hour).
6. On Cloudflare only: do steps 1 and 2 on that installation. Then deploy a new version and, as soon as the deployment is reported done, press "Forgot password": expect one message. Then press it repeatedly, no more than the limit allows, while a second deployment goes live: expect at most one message for each request. A send cut off is recorded as not confirmed, so a failure shown in Settings is a correct result too (D-4).
7. Turn email off, delete the throwaway installation, and revoke the key at the service.

Record each step's result as a dated line under this heading, with no key, link or address.
