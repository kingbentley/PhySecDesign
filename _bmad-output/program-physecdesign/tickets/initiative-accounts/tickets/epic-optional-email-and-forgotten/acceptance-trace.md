# Story 1.17: acceptance trace (frozen 2026-12-17)

Update (2026-12-18, build 10): `evidence.md` has the tests as built, with their files and names; where a name here differs from the file, the file's name is the one cited there.

Criteria 1–21 are the story's lines in order; 22–25 follow from the standing rules and this spec's decisions. One build owns each. "both" means `chromium` and `webkit-iphone`. Server tests are in `server-tests/`, browser tests in `browser-tests/`; 11a, 11b, 14a, 19a and 19b keep the story's own numbering whole; test names are proposals a build may shorten.

| # | Criterion | Source | Owner | Supports | Test that shows it |
|---|---|---|---|---|---|
| 1 | Settings gains an Email group: off, or an HTTP email service | core 1; FR-70; S-33 | 7 | 1 | `email.spec.mjs` "Turn email on and off" (both) |
| 2 | The service's key is stored and shown as story 1.15 states | core 1; CA-35 | 1 | 7 | `email-settings.test.ts` "Key encrypted, last 4 only, in no reply" |
| 3 | "Send a test message" reports success or the service's error | core 2 | 2 | 7 | `email-send.test.ts` "Test message outcomes"; `email.spec.mjs` "Test message accepted and refused" (both) |
| 4 | With email working, the invite panel offers "Email it" beside the link | core 3; S-30 | 9 | 6 | `email.spec.mjs` "Email an invitation" (both) |
| 5 | "Forgot password" sends a reset link | core 4; FR-67 | 4 | 5, 8 | `email-job.test.ts` "A message to an active account"; `email.spec.mjs` "Forgot password to a new password" (both) |
| 6 | It replies before any message is sent; the same time for every email | core 5; CA-58 | 5 | 4 | `email-forgot.test.ts` "Reply before the job", "Median times within 100 ms" (20 known, 20 unknown, as story 1.3's test) |
| 7 | Links use the stored public address, never a request header | core 6; CA-57 | 4 | 5, 6 | `email-job.test.ts` "Public address"; `email-forgot.test.ts` "Forged host": the request sent with a forged `Host` and `X-Forwarded-Host`, the message's link unchanged; `email-invitation-and-notice.test.ts` "Forged host" |
| 8 | The emailed link's secret follows standing rule 14 | core 7; CA-55 | 4 | 3, 8 | `email-job.test.ts` "32 random bytes, only the hash stored, nothing waiting holds it"; the reset page's existing address-bar and referrer tests |
| 9 | Using it: new password, sessions ended, wait cleared, two-step left on | core 10; CA-44 | 3 | 8 | `emailed-reset-links.test.ts` "Use" (with two-step on; with set-up owed under story 1.16; an earlier marker no longer skips the wait), "An earlier unread notice is still shown" |
| 10 | An administrator's reset link also tells the owner, without the link | core 8; CA-54 | 6 | 4 | `email-invitation-and-notice.test.ts` "Notice without the link", "Notice not sent: one entry" |
| 11 | An emailed link cancels earlier unused links, an administrator's included | core 9; CA-54 | 3 | 4 | `emailed-reset-links.test.ts` "Cancels on acceptance", "In either order" |
| 11a | Whatever the order of sends, refusals and an administrator's issue, the person keeps a working link | CA-54; D-7 | 4 | 3 | `email-job.test.ts` "Two rows for one account", "An administrator issues during the send", "A failed send cancels nothing" |
| 11b | A waiting request is dropped by whatever cancels the account's links: an administrator's issue, an email change, a deactivation, a promotion, the person's own password change, a link's use, story 1.13's recovery | CA-54 as extended; D-26 | 5 | 4 | `email-overtaken.test.ts`, one test for each; `email-job.test.ts` "Link cancelled during the send" |
| 12 | Only the mailbox's holder can use it | core 9 | 5 | 4 | `email-forgot.test.ts` "Sent to the stored email; the reply holds nothing" |
| 13 | Without email, "Forgot password" says "Ask an administrator for a reset link" | core 11; S-26 | 8 | 5 | `signin.spec.mjs` "Forgot password without email" (both); `email-forgot.test.ts` "Refused when not working" |
| 14a | Without email, everything else works and nothing is sent | core 12; AD-18 | 6 | 1–5 | `email-invitation-and-notice.test.ts` "Email off: no request leaves"; the earlier suites |
| 14 | Changes to the group and each reset link sent are logged, without the link | core 13; FR-71 | 4 | 1, 9 | `email-settings.test.ts` "Entries"; `email-job.test.ts` "Entry for a link sent, confirmed or not"; `activity-secrets.test.ts` |
| 15 | A failed invitation send is reported, the link still offered | refusal 1 | 9 | 6 | `email.spec.mjs` "Invitation refused by the service" (both) |
| 16 | The same reply for every email; nothing sent for an unknown or deactivated account | refusal 2; CA-39 | 5 | 8 | `email-forgot.test.ts` "Same status, headers, body and row"; `email.spec.mjs` "An email with no account" (both) |
| 17 | An emailed link works once | refusal 3 | 3 | — | `emailed-reset-links.test.ts` "Once, also for two uses at once" |
| 18 | Its use from another origin or without the header is refused | refusal 4; rule 13 | 3 | 5 | `emailed-reset-links.test.ts` "Origin and header"; `email-forgot.test.ts` the same for the request |
| 19 | It expires after 1 hour | limit 1; CA-38 | 3 | — | `emailed-reset-links.test.ts` "One hour" (works 1 ms before, refused at the hour) |
| 19a | At most 3 reset messages to one account in an hour | limit 2; CA-39 | 4 | — | `email-job.test.ts` "Fourth in an hour" |
| 19b | 10 requests an hour from one address; over either limit the usual reply, nothing sent | limits 3, 5; CA-53 | 5 | — | `email-forgot.test.ts` "Eleventh from one address", "Unknown address: no address limit, the other two hold" |
| 20 | 100 messages an hour in all; an administrator is told, the link still offered | limits 4, 6; CA-53 | 2 | 4, 6, 9 | `email-send.test.ts` "Hundred and first"; `email-invitation-and-notice.test.ts` "Every kind counts", "Over the limit"; `email.spec.mjs` "Invitation over the limit" (chromium; the reply is answered by the test) |
| 21 | The log records each time a limit is reached | limit 7; CA-53 | 5 | 2, 4 | `email-forgot.test.ts` "One entry an hour for each address, bounded"; `email-job.test.ts` and `email-send.test.ts` for the other two. It narrows the story's line (D-15) |
| 22 | The group's save is versioned; a service change needs a new key; off removes key and sender | rules 1, 11; D-13 | 1 | 7 | `email-settings.test.ts` "Order of checks", "No key sent to another service" |
| 23 | The server calls only the fixed addresses; no redirect, 10 seconds; nothing of the key or message in any error or log | D-2, D-3, D-18 | 2 | 10 | `email-send.test.ts` "Address", "Redirect", "Slow and hung", "Key echoed back", "Runtime log"; `tests/outgoing-requests.test.mjs` sweep |
| 24 | Restart, deployment, key and settings changes while messages wait behave as D-4, D-12, D-13 | CAP-4; AD-17 | 4 | 1, 2 | `email-job.test.ts` "Restart before and during a send", "Key unreadable", "Group changed while waiting", "Fifteen minutes"; `email-send.test.ts` "Another release calls during the send" |
| 25 | Deferred items taken are met; every criterion has its evidence | CAP-9 | 10 | 1–9 | `evidence.md` |

Standing rules 16 and 17 apply to builds 7, 8 and 9 (and to build 3's one line on the reset page): the three style and class tests green, `expectSharedClasses` and axe on each changed screen.
