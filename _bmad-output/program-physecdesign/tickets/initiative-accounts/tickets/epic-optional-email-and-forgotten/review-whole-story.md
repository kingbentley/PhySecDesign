# Story 1.17: whole-story review and its fix round

Review of 2026-12-18 over `2c4c7e0..9f9f37a` (`bmad-code-review`, six reviewers on `opus`, medium effort requested). 27 findings kept, none high; 22 rejected. Findings 1 to 8 were put to the product owner, who ruled on each the same day as the report recommended. This file is the report's finding table with each finding's final state after the fix round. Paths are under `site-studio/`; `S` is `server-tests/`, `U` is `tests/`, `B` is `browser-tests/`.

Where a test is named, it failed on the old code, or with the guarded line broken on purpose, before it passed; the rows say which.

## Findings

| # | Sev. | Finding | Final state |
|---|---|---|---|
| 1 | Medium, security | The cap of 200 waiting requests can reveal whether an email has an account | **Ruled (a), patched** (D-29). It counts the requests admitted in the last 2 seconds. The ruling's words, counting the reset rows of those seconds, were built first; the second test below still failed on them, so the requests are counted, not the rows. `S email-forgot.test.ts`: "The cap tells nothing of an email (16): with X's message being sent and 199 more requests…" (the review's run), "…an accepted message that answers 199 newer requests for X frees no place…", "201st in 2 seconds…", "201st after the clock was set back…": all four failed on the old code |
| 2 | Medium, wording | Activity never shows which account three of the new entries are about | **Ruled (a), patched** (D-30). `U activity-describe.test.mjs`; `S email-job.test.ts`, `S email-invitation-and-notice.test.ts`; `B email.spec.mjs` "Unused links and Activity…". The unit and server lines failed on the old code |
| 3 | Low, security | "Forgot password" does not notice a saved service key that no longer decrypts | **Ruled (a), patched** (D-31). `S email-forgot.test.ts` "Refused when not working (13)…", the case of a damaged key; failed on the old code. The first refusal is recorded, so Settings says that the key could not be read |
| 4 | Low, wording | "Email it" can answer "Not saved: …" | **Ruled, patched** (D-32). `U invitation-client.test.mjs`; `B email.spec.mjs` "Answered by the test (criterion 20)…" and "Session and role, answered by the test…" |
| 5 | Low, wording | An emailed link cancels an administrator's link and Activity does not say so | **Ruled (a), patched** (D-33). `S email-job.test.ts` "Earlier administrator's link, the service…" (three tests; the accepting one failed on the old code) and "No administrator's unused link cancelled…"; `B email.spec.mjs` "Unused links and Activity…" |
| 6 | Low, visible flow | Turning email off deletes the key and the sender without asking | **Ruled: ask first, patched** (D-34); its text was approved by the product owner on 2026-12-18. `B email.spec.mjs` "Turn email on and off (criterion 1)…"; `U settings-client.test.mjs` |
| 7 | Low, wording | Test-message lines built from "Not sent: " and a refusal's text are not in `wording.md` | **Ruled: kept as built**; the row is in `wording.md`. No code |
| 8 | Low, security, unverified | A signed-out person polling the session read might notice the job's later writes for a known email | **Ruled: accepted**, limit 14 widened. No code, not measured |
| 9 | Medium, security | A typed service key survives a change of service | **Patched.** `B email.spec.mjs` "A typed key goes with its service (D-13)…"; failed with the new lines taken out |
| 10 | Medium, test only | The server tests' set-up does not check that the test message was accepted | **Patched**: `testMessageAccepted` (`S email-helpers.ts`) in every set-up the report lists, and one more try in the test's own `control`. Nothing the product sends is repeated |
| 11 | Medium, record | The hand-over of accepted limits stops at 17 | **Patched**: `deferred-intake.md` line 9 and `evidence.md`, with limit 27 added |
| 12 | Medium, test only | Nothing tests that "Forgot password" does nothing while a sign-in is in flight | **Patched.** `B signin.spec.mjs` "While a sign-in is in flight, Forgot password does nothing…"; failed with the guard taken out |
| 13 | Medium, test only | Nothing tests that a lost session or a demotion answered after the invite panel closed still reads the session | **Patched.** `B email.spec.mjs` "Session and role, the panel closed before the reply…"; failed for each of the two guarded lines, broken one at a time |
| 14 | Medium, test only | "Never retried after a bare reset" is not tested for "Forgot password" | **Patched.** `S email-forgot.test.ts` "Not repeated: a bare reset after the request was stored…"; failed with the call marked repeatable |
| 15 | Low, test only | Nothing tests that an accepted notice whose result cannot be stored writes no "not sent" entry | **Patched.** `S email-invitation-and-notice.test.ts` "An accepted notice whose result cannot be stored writes no entry…"; failed with the condition taken out |
| 16 | Low | Comments that later builds made untrue (eight places) | **Patched**, all eight |
| 17 | Low | The README and `config.capnp`'s header name only two-step verification as lost without the deployment key; the README's `server/` row omits `email/` | **Patched** |
| 18 | Low | The step that claims a message, logs the limit and refuses is written twice | **Patched**: `claimOrRefusal` in `Installation.ts`, with `actingAccount` for the account's lookup. `settingsStore.ts` keeps its own. Shown by the earlier tests of the limit |
| 19 | Low | The new status rules in `invitation.css` repeat the Copy line's; `.invite-email-it` has no rule | **Patched**: one set of rules for both lines, the class removed |
| 20 | Low | `mailbox()` leaves `( ) ! ' * ~` in a domain | **Patched.** `S email-send.test.ts` "An address with a comma, quotes or angle brackets stays one mailbox…"; failed on the old code |
| 21 | Medium, not observed | A browser may offer to save the service key or the map key in its password manager | **Deferred**, story 1.18 |
| 22 | Medium | Self-hosted sending has no standing check | **Deferred**, story 1.18, then story 2.24; limit 27 |
| 23 | Low | With the clock set back, waiting rows dated ahead go out late and miss the 15-minute rule | **Deferred**, story 2.26 |
| 24 | Low | A service name left by a later build makes the whole settings read fail | **Deferred**, story 1.18 (build 1's line) |
| 25 | Low, unverified | "Email it"'s status line is hidden with `display:none` while empty | **Deferred**, story 3.4 |
| 26 | Low | The service key's rule and sentence repeat the map key's | **Deferred**, story 1.18 |
| 27 | Low | The invite panel keeps its own list of outcomes and its own 25-second value | **Deferred**, story 1.18 |

## Rejected

| Finding | Why |
|---|---|
| A failed wake-up loses an issued link's secret | Needs the object's own storage to fail just after a commit; issuing again gives a new link |
| The 200 cap drops requests with no log | Accepted: limit 5 says "without a word" |
| A failed reset message leaves no entry | Ruled by D-15 |
| Five messages go out at once | Not known whether a service would refuse them; D-4 sets five and tries again after 429. Worth watching in D-23's optional run |
| `Retry-After` is ignored | D-4 fixes the waits |
| No idempotency key for Resend | D-4 never repeats an unconfirmed send |
| "Email it" says `email_off` when the group changed and was tested again during the press | Needs both inside one key read; pressing again works |
| The detail page does not say a waiting link was emailed | D-28 rules that Unused links lists both |
| Limits and the 1 hour repeated as text | Approved wording, pinned by tests on each side |
| `addNotice`'s answer is ignored | Accepted in build 6; no wrong result |
| "Check the connection" for an update | `wording.md` gives one line for every other failure |
| A link cancelled during its send, then accepted, drops the account's next request | Needs a second request and an administrator's cancel within one send |
| An older settings read can replace a test's result | Needs the session dialog to close during a test; reading again corrects it |
| Two state reads can finish out of order | As above |
| Cancelling one link does not drop waiting requests | Intended: D-26 lists the events |
| A typed key stays in memory after a demotion | Older pattern; not shown, and replaced by the next read |
| The "[key]" filter compares exact case | Not known to happen; the reply goes to an administrator only |
| A malformed invitation secret is refused before the gate | Ruled by build spec 6; nothing is disclosed, counted or sent |
| A missing key row gives three different answers; `detailsAt` has one caller | Only a direct storage fault reaches it. The comment is in finding 16 |
| Link addresses are built in four places | Each is pinned by a test |
| `email_waiting.link_id` is never read by the product | Harmless; removing it changes a table |
| `UserDetail.jsx` keeps a link without `issuedBy` | Only server replies are asked for it, and a read follows |

## Review of the fix round

`bmad-code-review` on the fix round's own diff against `9f9f37a`, 2026-12-18. Five reviewers, each its own subagent, requested on `opus` at medium effort (the tool takes both settings and does not report what ran): blind, edge case, verification gap, acceptance, and one reading only for disclosure. Findings 1 and 9 were named as the places to try hardest to break; nobody found a way through either fix.

| # | Finding | Raised by | Route |
|---|---|---|---|
| F1 | The 100 messages an hour can tell whether an email has an account, to someone with an account who knows about 33 other emails | Blind, Edge case, Disclosure | **Accepted by the product owner, 2026-12-18**: limit 5 widened. Medium; older than the round |
| F2 | Limit 14 understates it: the number of one's own messages (one or two) can tell, not only their delay | Disclosure | **Accepted by the product owner, 2026-12-18**: limit 14 widened. Low to medium; older than the round; not measured |
| F3 | With D-31 a damaged service key was no longer shown in Settings, since no request reached the job | Blind, Edge case, Disclosure | Patched: the first refusal records it; tested |
| F4 | Nothing showed that Off saved while email is off asks nothing | Verification gap | Patched: browser test |
| F5 | The version check after the key's decryption was untested | Verification gap | Patched: "Group saved and tested again while the request reads the key…"; failed with the check taken out |
| F6 | The question before turning email off could outlive the groups behind it, or confirm after they changed | Edge case | Patched: it closes when they go, and its button sends only a save that turns email off. Read in code; not shown by a test |
| F7 | The cap counted every recent request under a flood | Blind | Patched: it stops at 201 |
| F8 | D-29's storage sentence said more than the code does, also with the clock set back | Acceptance, Edge case | Patched in `decisions.md` and the comment |
| F9 | SPEC's states table said the sign-in page knows of an unreadable key | Acceptance | Patched: a row of its own |
| F10 | The new `wording.md` row and a line in `deferred-work.md` were incomplete or too wide | Acceptance | Patched |
| F11 | A comment said "writes nothing" of a read that can write the key guard's log line; `access_changed` after Close was untested | Blind | Patched, both |

Rejected:

| Finding | Why |
|---|---|
| Count only the requests that wrote a row, so a flood still stores 200 in any 2 seconds | An option, not a defect: the product owner kept D-29 as built, 2026-12-18 |
| The cap drops requests with no entry for an administrator | Accepted: limit 5, "without a word" |
| `email_waiting` has no index | Low: normal runs hold at most some hundreds of rows |
| Choosing another service and coming back drops a typed replacement key without saying so | Low: the field is seen empty; emptying is the ruled fix |
| A late key refusal can show under another service chosen meanwhile | Low: the page checks the same rule before sending |
| Off chosen again leaves a hidden typed sender, so the group counts as entered | Low, older than the round; Reload answers it |
| The question's text does not name waiting messages, "Email it" or owners' notices | For the approval of the text; one short sentence was asked for |
| The key is decrypted before the address limit | Ruled (D-31); one small decryption with a key held in memory |
| This file was missing | It was not yet written when the reviewers read |

The patches of this table were read again by the session and tested, not by a second round of reviewers.
## Orchestrator's verdicts on the fix round (2026-12-18; Claude, accepted on Kevin's instruction)

The fix round's commit `cb6cba6` was merged into `story/1.17` as `fc84adc`; the merged tree equals the tree the session tested, so its checks were not run again. Read by the orchestrator: the session's report and the whole diff of code and tests; the changes to findings 1, 3, 6 and 9 were read line by line.

- The text of the question before email is turned off (D-34): awaits the product owner's approval. Visible wording is the product owner's.
- D-29 built on the admitted requests of the last 2 seconds, not on the waiting rows as ruling 1 said: awaits the product owner's confirmation. The orchestrator's reading agrees with the session: a count of waiting rows depends on which emails have an account, a count of requests does not. Its cost, stated for the confirmation: up to 90,000 waiting rows for 15 minutes under a flood (it was 200), and a flood of over 200 requests every 2 seconds stores none.
- The hour's 100 messages can tell whether an email has an account (the session's decision 3): awaits the product owner's ruling; a security matter.
- Limit 14 worded too mildly (the session's decision 4): awaits the product owner's ruling.
- Patches made after the session's own review were tested and not reviewed again: accepted. The pull request's reviewers read the whole diff.
- One run of the server suite failed 1 of 1,750 (`invitation-page-text.test.ts`, a 5-second timeout, while five reviewers were reading): no change. It passed alone and in both final runs; a repeat in continuous integration reopens it.
- The self-hosted run was not repeated on this tree: accepted. The round changed no host-specific code.
- The rest of the browser suite was not run: continuous integration runs it on the pull request, as criterion 14a requires.
- Later the same day the product owner approved the question's text, confirmed D-29 as built, and accepted the two disclosures as limits 5 and 14 ("Yes, all four" to the orchestrator; the session's commits `65fa017`, `b4f0174` and `37a85d2` record them, documents only, merged here). The four lines above that say "awaits" are settled.

## Pull request 34, round 1 (2026-12-18)

CodeRabbit's ten open threads and Codacy's 19 issues on `f258166`, each checked against the code. All ten held and were fixed in one commit; none was rejected. The story file is `stories/11-pull-request-34-round-1.md`.

| # | Finding | What was done |
|---|---|---|
| 1 | README: the note to create an older installation again was only under "Run locally" | Added for Cloudflare and for self-hosting, with the stored data to remove. The Cloudflare step was not tried |
| 2 | Settings: a read begun before a later test was answered could overwrite its state | Such a read is discarded, in `read` and in `readEmailState`. Two browser tests; each failed without the fix |
| 3 | A preset stand-in port that is not plain digits could let test messages reach a real service | Set-up fails, in the configuration and in the stand-in. Unit test, and a run with such a port stopped |
| 4 | The stand-in's second listener stayed open when the first could not start | Closed before the error goes on. Unit test; failed without the fix |
| 5 | The reset secret was not noted before the send threw | Noted in the injected send. With the message logged on failure the new test failed and the old one passed |
| 6 | The Settings read could be a refusal and pass | 200 and the declared reply are required. Without a session the new test failed and the old one passed |
| 7 | "Go to sign in" was clicked on one refused page only | Clicked on both, each reaching the sign-in page |
| 8 | The late reply could be unread when checked: the flag was set before the reply was sent | The test waits until the page has read it |
| 9 | The two uses ran one after the other | They can overlap: the store waits once, for the email key, and decides again after it. Both are held there. With the second decision removed the new test failed and the old one passed |
| 10 | The email job's matrix had one row for two restarts | Split at the started marker's commit |

Codacy: five changed in `emailJob.ts`, behaviour as before (the returned void expressions, the always-truthy condition, the non-null assertion). The other 14 are false:

| Where (at `f258166`) | Why |
|---|---|
| `sender.ts:60` | The address is one of two constants, or the checked stand-in on this machine; no request sets it |
| `sender.ts:80` (two) | The key is the service, one of two values checked when saved |
| `sender.ts:164` | A number indexing a byte array |
| `emailJob.ts:206` | A number indexing the run's own links; the line changed with the assertion |
| `shared/email.ts:33` | The pattern is built from two constants |
| `SettingsPage.jsx:470`, `481`, `602`, `698`, `873` | Keys written in the page: the group, the field, the service choices |
| `invitationClient.js:252` | Inside the `case` for two fixed codes |
| `invitationClient.js:268` | The await is inside a `try` with a `catch` |
| `resetLinkClient.js:60` | Keys from a fixed list of three |

## Pull request 34, round 2 (2026-12-18)

CodeRabbit's one new thread and one failed browser test in CI on `b30aaa9`. The story file is `stories/12-pull-request-34-round-2.md`.

| # | Finding | What was done |
|---|---|---|
| 1 | Settings: a read begun before a test was refused for the limit, refused as stale, or not answered removed the test's line | Held. Every test answer is counted; such a read now gives the group only its state, which is the newer one, and the line stays. A newer version still replaces the group. CodeRabbit's suggested change (keep the whole group) was not taken as written: the state shown would be out of date, and a read after an earlier test would be thrown away. One browser test; it failed without the fix, and with the whole group kept |
| 2 | `invitation.spec.mjs` "a link opened at /invite/…" failed in Chromium | Flaky, and very likely a fault of the test set-up, not of the page: Chromium refuses the local certificate on each new connection, and now and then a request runs out of tries. Seen locally in the trace; for CI only the count of refused handshakes matches, as its trace was not read. Chromium now accepts the certificate as it connects. Counts in the story file |
