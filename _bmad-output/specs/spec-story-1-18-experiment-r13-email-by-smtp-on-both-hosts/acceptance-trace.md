# Story 1.18: acceptance trace (frozen 2026-12-18)

Criteria 1–15 are the story's lines in order; 16–19 follow from the standing rules and this spec's decisions. One build owns each. "both" means `chromium` and `webkit-iphone`. Server tests are in `server-tests/`, browser tests in `browser-tests/`; test names are proposals.

| # | Criterion | Source | Owner | Supports | What shows it |
|---|---|---|---|---|---|
| 1 | If R13 passed on both hosts, the Email group offers SMTP details; the password is stored and shown as story 1.15 states (D-7 amends "shown": no characters of it); the test message works through SMTP | core 1; CA-40 | 6 | 2, 3, 4 | `email.spec.mjs` "Set up an SMTP server and test it" (both); `email-smtp-settings.test.ts` "Password encrypted, in no reply" |
| 2 | If R13 did not pass on both, only the HTTP services are offered | core 2; CA-40 | 4 | 4b, 8 | The run's record and its ruling. Then either criterion 1 applies, or build 4b's `email-rules.test.mjs` "No SMTP choice" |
| 3 | A pass on a host is a message sent from it by SMTP, signed in, delivered to a real mailbox | core 3 | 4 | 3 | The run's record: the product owner's answer for each message |
| 4 | The self-hosted configuration has a documented setting for a private mail server and an own certificate authority | core 4 | 5 | — | `selfhost-email.mjs` uses the block read from `config.capnp`; the README section |
| 5 | Without it, a private address and an untrusted certificate are refused | refusal 1 | 5 | 1 | `selfhost-email.mjs` "As delivered" |
| 6 | On Cloudflare the group says a private server and port 25 cannot be reached, and names no setting | refusal 2 | 6 | 2 | `email.spec.mjs` "The note for each host" (both); the read's host answered by the test. Build 4 checks that a deployed installation answers `cloudflare`, build 5 that a self-hosted one answers `selfhost` |
| 7 | The password goes only over an encrypted connection; with neither form offered, the test says so | refusal 3 | 1b | 3, 6 | `smtp.test.ts` "No STARTTLS offered", "STARTTLS refused", "Bytes before encryption": the server saw no sign-in; `email.spec.mjs` shows the line |
| 8 | A failure while encryption was being set up is reported as that, with no guessed reason; the reason is in the server log | refusal 4 | 1b | 3, 5, 6 | `smtp.test.ts` "Wrong name", "Untrusted authority", "Plain server on an encrypted port", for both forms |
| 9 | A failure before the connection is "not reached"; a refusal gives the server's reply | refusal 5 | 3 | 1, 6 | `smtp.test.ts` "Nothing listening", "Unknown name"; `email-smtp-send.test.ts` "Refused at each step, with its reply" |
| 10 | Self-hosted, the group says a private server or authority needs the deployment setting | refusal 6 | 6 | 2 | `email.spec.mjs` "The note for each host" (both) |
| 11 | 10 seconds to connect, 30 for each reply; the test says which ran out | limit 1; CA-42 | 1b | 3, 6 | `smtp.test.ts` "Silent at each step", with an injected clock; one real 10-second wait |
| 12 | A recorded result from a deployed Cloudflare test installation | evidence 1 | 4 | — | `deploy/acceptance/runs/smtp-‹date›.md` |
| 13 | A recorded result for the same send under the self-hosted configuration | evidence 2 | 4 | — | the same record |
| 14 | A private test server with a test authority: refused without the setting, accepts with it | evidence 3 | 5 | — | `selfhost-email.mjs`; `evidence.md` |
| 15 | A certificate naming another host, and one of an untrusted authority: the page's message, and the reason in the runtime's log | evidence 4 | 5 | 1, 6 | `selfhost-email.mjs` "The log holds the reason" (the outcome and the log, both forms); `email.spec.mjs` "Each failure's line" (the outcome to the page's message) |
| 16 | The save is versioned and logged; a deployment key missing or different refuses it; off or another service removes every SMTP detail | rules 1, 11; 1.17's D-12, D-13 | 2 | 6 | `email-smtp-settings.test.ts` "Order of checks", "Entries", "Off"; `activity-secrets.test.ts` |
| 17 | The saved password goes only to the server and user it was entered for | D-8 | 2 | 3 | `email-smtp-settings.test.ts` "Another host, port or user needs the password", "Rows mixed up do not decrypt" |
| 18 | Every kind of message goes by SMTP, whole; story 1.17's limits hold; only what certainly sent nothing is tried again | CAP-3; D-11, D-25 | 3 | 1 | `email-smtp-send.test.ts` "Each kind arrives", "Later and never", "Cut off after the message"; `mime.test.ts` |
| 19 | Deferred items taken are met; every criterion has its evidence | CAP-7 | 8 | 2, 4, 5, 7 | `evidence.md` |

Standing rules 16 and 17 apply to builds 6 and 7: the style and class tests green, `expectSharedClasses` and axe on the changed screens.

If build 4's result is not a pass on both hosts, criteria 1, 4 to 11 and 16 to 18 fall away and 2, 3, 12, 13 and 19 remain. So do 14 and 15, which the story asks for without condition: build 4b makes those two checks once and records them before the code goes.
