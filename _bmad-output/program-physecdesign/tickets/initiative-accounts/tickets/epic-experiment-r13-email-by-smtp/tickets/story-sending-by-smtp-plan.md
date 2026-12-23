---
ticket: 3
title: 'Story 1.18, spec 3: Sending by SMTP'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
---

> **Touches secrets and security: build with an Opus implementer. Owns criteria 9 and 18.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Saved SMTP details send nothing.

**Approach:** Every message of story 1.17 goes through the saved server, with its failures named, stored and, where safe, tried again. Builds to D-9, D-10, D-11, D-25.

## Boundaries & Constraints

**Always:**
- `EmailDetails` is one of two shapes. `readDetails` reads `email_settings`, `email_smtp` and the secret together and decrypts with the stored row's associated data. `deliver` chooses `sendBySmtp` or the HTTP `send`.
- One result type for both: the outcome, whether anything may have gone (`accepted`, `unconfirmed`) or certainly nothing did, and `later`. The HTTP sender sets `later` for 429 and 503 only. `emailJob.ts` uses these two facts and no longer looks at numbers; an SMTP 503 is not tried again.
- Everything that certainly sent nothing follows `refused`'s path in the job: the link withdrawn, the row tried again or dropped, an owner's notice logged when it ends.
- `emailFailure` gains the new outcomes, with the step for `timed_out` and whether a refusal was the sign-in. The stored text holds no words.
- The test's and the invitation's replies gain the new outcomes (one list in `shared/email.ts`); the test's also the step and the cleaned words. The invitation's reply names the outcome and number only.
- Cleaning (D-9): `cleanedWords` takes the secrets to hide and their word. For SMTP: the password, its base64, and the base64 of the two sign-in forms; every run of 8 or more of their characters becomes "[password]". For SMTP the lines are joined and their numbers removed first, and white space is ignored in the search, so that a wrapped echo is found. The HTTP services' result does not change.
- D-25: a 5xx at the sign-in clears `verified_at` in `recordOutcome`, at the version it was sent with, and drops the waiting resets; the HTTP services never do. It does so only if that send started after the mark was made, since a test does not raise the version. While there is no mark, an accepted message other than a test leaves the last failure as it is, so that the reason stays on the page. The stored failure says that it was a 5xx at the sign-in, which selects the page's line.
- The invite panel does not know the new outcomes before build 7 and says "not known" for them; nothing is merged before then.
- The log line of a send that was not accepted: the event, `smtp`, the outcome, the step, the number. Never the host, the words or an address.
- The head of `emailStore.ts` says what a 50-second send does to the waiting rows (D-10). Wait times on the page are builds 6 and 7.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Send inside a storage step.
- Change a message's text, the limits, or the HTTP path's results.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each kind (18) | test, reset, invitation, notice; both forms | each arrives whole, from the sender, to the stored address; the reset link's secret works |
| Working | a test accepted by SMTP | email is working; a change of any detail ends it |
| Refused at each step, with its reply (9) | 535, 550, 552 | the test shows number and words; the invitation only the number; Settings the reason |
| The reply echoes secrets | the password, its base64, 8 of its characters, the password wrapped over two reply lines | "[password]"; nothing in any log or table |
| Later and never (18) | 421, 451, nothing listening, silent before the message; then 503, 550, a bad certificate | three tries with new secrets; then one |
| The sign-in refused later (D-25) | working email; the server now answers 535 to a "Forgot password"; then 454 | one attempt; email not working, its failure shown, the signed-out read says so; a test accepted restores it. 454: still working, tried again |
| Two results crossing (D-25) | a 535 and an acceptance in one run, in both orders; a late 535 from before a successful test | not working, the 535 still shown; still working |
| Cut off after the message (18) | the connection reset after the closing dot; the object stopped during a send | not confirmed, never repeated, the link still valid |
| Nothing sent | each such outcome for a reset | the link withdrawn, an administrator's earlier link still valid |
| Counting | each outcome | one of the hour's 100, whatever came of it |
| Saved meanwhile | the details changed during a slow send | the result marks nothing; waiting resets dropped |
| Five at once, one slow | six waiting rows | five sent together, the sixth after the slow one; other requests answered meanwhile |
| Password unreadable | another deployment key | 1.17's D-12, `not_prepared` |

## Code Map

`server/email/sender.ts`, `smtp.ts` (types only), `messages.ts` (the sender's bare address); `server/installation/emailStore.ts`, `emailJob.ts`, `Installation.ts`; `server/api/handlers.ts` (replies); `shared/email.ts`, `shared/settings.ts`, `shared/invitation.ts`; new `server-tests/email-smtp-send.test.ts`; `activity-secrets.test.ts`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`.

**Done:** every row passes; story 1.17's email tests pass, each change to one listed with its reason. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 14 findings), Edge Case Hunter (E, 6), Verification Gap (V, 5 gaps, each shown by changing a copy, and 3 others, O). None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | A server that refuses a sign-in by hanging up or staying silent never ends "working" | medium | True. D-25 as ruled names a 5xx only, and a lost connection at that point proves nothing about the password | rejected here (the fix is in a ruling); question 1 of the build record |
| B2 | One run can make up to five refused sign-ins, not one | low | True: five sends start together. Bounded at five | rejected; limit in the build record |
| B3, O1 | A comment says nothing of the run is tried again after the stop; an owner's notice is | low | `overtaken` is about resets alone. The behaviour is 1.17's | patch: comment, with a test |
| B4, E2, O3 | A late 535 that leaves email working is still stored as the last failure | low | True, and a fact about the last answer, as 1.17 stores it. Only the comment misled | patch: comment and assertions; note for build 6 |
| B5, E1 | With the clock standing still three accepted tests can give the first mark again | low | True by arithmetic | patch |
| B6 | `mark` defaults to null, which turns D-25 off for a caller that forgets it | medium | V1 showed a forgotten one passing every test | patch |
| B7 | A password of two letters and many spaces is searched for as two letters, so ordinary words lose them | low | True. Shown to administrators only; hiding too much was chosen over too little | rejected; limit in the build record |
| B8 | What is sent and what is hidden are encoded by two functions | low | True | patch |
| B9 | No test of silence at the sign-in through the job | medium | `smtp.test.ts` has the conversation alone | patch |
| B10 | No test of silence after the message through the job | medium | The same | patch |
| B11 | The build record lacks the earlier tests changed, the time limits looked at and the checks | low | It was written after the review | rejected; now written |
| B12, E3, E4, E5, O2 | Until builds 6 and 7 the page words the new outcomes wrongly | low | True; the spec leaves the page alone. Reachable only through the API, and nothing is merged before then | rejected; note for builds 6 and 7 |
| B13 | A password equal to the sender address, or to the user name in other letters, is accepted | low | True; the ruling names the user name, and the rule compares exactly | rejected; noted in the build record |
| B14 | Comments with overlong lines | low | True | patch |
| E6 | The page gives up after 25 seconds, a send may take 50 | medium | True; D-10's 65 seconds are builds 6 and 7, as the spec says | rejected; note for builds 6 and 7 |
| V1 | "Email it" refused at the sign-in was not shown to stop email | medium | The mark left out: all passed | patch |
| V2 | The job's mark was not shown to be the one from the start of its sends | medium | The mark read late: all passed | patch |
| V3 | A failed test after the stop was not shown to replace the reason | medium | The condition removed: all passed | patch |
| V4 | Owners' notices were not shown to outlive the stop | medium | Every waiting row dropped: all passed | patch |
| V5 | `email_off` for an HTTP service without its key row was untested | low | Put back as before: all passed | patch |

## Build Record

Building on branch `claude/story-1-18-build-3-3e8253`, from `story/1.18` at `10c67b7` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

### Rulings carried into this build

Work of this build too, each with tests:

- **R1. A password equal to its user name is refused.** The product owner, 2026-12-19. `invalid_input`, field `password`, compared after trimming. The approved line, now in `wording.md`: "The password cannot be the same as the user name." Build 6 shows it. It is a rule of `shared/email.ts`, used by `settingsEmailInput` and by the operation's own input. With a saved password kept, the user name cannot change (D-8: the save is refused, field `password`), so nothing needs decrypting to know it; show that with a test.
- **R2. A user name holding invisible characters is refused**, as the password's rule does (control, format, surrogate, line- and paragraph-separator characters), field `user`. Claude, accepted on the product owner's instruction, 2026-12-19. The text is "User name not valid" as it is.
- **R3. The two route summaries** (`settings`, `settingsEmail`) say that a key is answered with its last 4 characters, and a password with who saved it and when and none of its characters. The same standing and date. Bring the comments beside them up to date.
- **R4. A reply that is a number alone** (`250` and CR LF) is a whole reply, with an empty text, also as the last line of several (RFC 5321, section 4.2). The orchestrator's verdict on build 1b. A CR not followed by LF stays no reply, and is judged as soon as it is here. Only `replyIn` changes in `smtp.ts`, beside types.

### Notes for the implementer

How this session reads the points the spec leaves open:

- **Reading.** `readSmtpDetails` and `SmtpSendDetails` go: `readDetails` serves both kinds in one path, each secret with its own name and associated data made from the stored row. `EmailDetails` is told apart by `service`. `detailsAt` refuses `email_off` for off and `unknown`, accepts `smtp`, and also refuses `email_off` when the stored service's details cannot be read at all (`readDetails` null), since `settings_changed` would then be answered for ever. An earlier test that pins another answer for a real race is kept, not changed.
- **Shared names.** The outcomes (`EMAIL_SEND_OUTCOMES`), the refusal's steps (`SMTP_STEPS`) and the limits (`connect`, `secure`, `reply`, `whole`) are lists of `shared/email.ts`; `smtp.ts` imports them. A refused STARTTLS is `no_secure`.
- **One result type**, for both senders. "Certainly nothing was sent" is every outcome but `accepted` and `unconfirmed`, asked through one function, used by `record` and by the catch path of the job's `deliver`. `later` is on every result; the numbers 429 and 503 are named in `sender.ts` only.
- **`emailFailure`.** A refusal gains an optional mark, present only for a refusal at the sign-in, so that failures stored before this build still read; `timed_out` has its step. Every other new outcome stands alone. The page's line for D-25 needs the mark and a number of 500 or more, both stored.
- **The test's reply** gains `step` (a refusal's step or the limit; null otherwise and for the HTTP services), in `server/api/handlers.ts` and its `stopped` answer too. `words` is null for a refusal before encryption.
- **Cleaning.** Secrets for SMTP: the password; its base64; the base64 of `\0user\0password`; the base64 of the user name (D-9: "as sent"). The search ignores all white space in the words **and** in the secrets. A secret with fewer than 8 characters left without its spaces is searched for whole. A server may repeat an enhanced status code (`5.7.8 `) at the start of each line: a wrapped echo must be found across it too, and also when the password itself holds such text, so search with those codes and without them and hide what either finds. What lies between the first and last character of a run is hidden with it, so a wrapped echo shows one "[password]". The cut to 200 characters comes last. For the HTTP services the function's result is the same as before for every input.
- **D-25, "started after the mark was made".** No comparison of times: the clock can be set back, and the gate's clock is not the store's. The step that starts a send takes the mark (`verified_at`) as it is then; a 5xx at the sign-in clears the mark only if it is still that one. Only then are the waiting resets dropped. Both are one step.
- **The reason stays.** While there is no mark, a message other than a test neither clears nor replaces a stored 5xx at the sign-in: not by an acceptance (the spec) nor by another failure of the same run (this session's reading of "so that the reason stays on the page"). An acceptance still sets `accepted_at`.
- **The log line** of `smtp`: `email_not_accepted`, `object`, `service`, `outcome`, `step`, `status`, null where there is none. The HTTP services' line does not change.
- **Time.** Check that nothing between the route and the object gives up before 50 seconds, and say what was looked at.
- **The page** is not changed. Until builds 6 and 7, what it says for the new outcomes is recorded here, not fixed.
- **Comments** at the heads of the files touched are brought up to date, D-10's effect on the waiting rows among them.

Rules for this build: user names, passwords, keys and recipients are made up at run time; nothing made so is printed, also not by a failing check (compare booleans). Every send in a test goes to the stand-ins on this machine. Hosts in tests are `localhost`, `127.0.0.x` or names ending `.invalid` or `.test`; addresses end `.test` or `.invalid`. No Wrangler or Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Add no visible text. Start no subagent. Run the new tests and see them fail before writing the code, and report how they failed. Cover every row of the matrix, in both forms of encryption where the row or the form could matter, through the real routes and the real job where there are such. Run the affected test files, `npm run typecheck` and `npm test` while working, and `npm run test:server` once at the end. The building session runs every check again, the browser files included. The Git Bash shell is slow on this machine: use PowerShell.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4). Implementation and review fixes by one subagent on `opus`, with no effort named; the three reviewers were asked for on `opus` at medium effort. All four reported Opus 5.5, and none could see its effort level. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (as the implementer reported): the 40 tests of `email-smtp-send.test.ts` failed before the code, nearly all because the set-up's test message was refused `email_off`; both R4 tests failed with `not_smtp`. The tests of R1 to R3, the shared lists and the additions to `activity-secrets.test.ts` were not run before the code. Of the review's new tests, the one of the marks failed first; for each of the others the implementer broke the line it guards, saw it fail and put it back.
- **Checks** in `site-studio/`, run by the building session on the final code: `npm run typecheck` clean; `npm test` 1,354 passed; `npm run test:server` 101 files, 2,039 passed; `npm run build` and `npm run smoke:selfhost` passed; `email.spec.mjs`, `settings.spec.mjs` and `invitation.spec.mjs`, 74 passed in each browser project.
- **No secret shown:** every test of `email-smtp-send.test.ts` fails on a console line holding a password, a user name or one of the forms they are sent in. It searches every table and the reply for them after each echo, and `activity-secrets.test.ts` does the same for both logs. A search of the checks' logs found none.
- **The HTTP cleaning is unchanged:** the implementer compared the old and new `cleanedWords` on 200,000 random inputs and found no difference. That comparison is not kept.
- **Time limits looked at:** `server/` and `deploy/` searched, `server/objects/call.ts` and the router read (by the implementer): nothing between the route and the object gives up before 50 seconds.
- **Earlier tests changed:** `email-send` (`cleanedWords`' new form, `later`, `step`, the mark); `email-smtp-settings` (the test "refused `email_off` until build 3" removed, since SMTP now sends; `readDetails` in place of `readSmtpDetails`); `settings-store` and `email-rules` (the summaries, R2); `smtp` (a number alone is now a reply, R4; its control helpers moved to the new `smtp-helpers.ts`); `activity-secrets` (the flow now sends); `email.spec.mjs` (`step: null` in three made-up replies, which the strict reply needs); `forgot-helpers.ts` and `smtp-stand-in.mjs` (a reader of log lines; a control that changes a listener's rules).
- **Also changed:** an HTTP service whose saved key row is missing answers `email_off` to a test, not `settings_changed` for ever.
- **A password saved before this build and equal to its user name** is not found: that would need decrypting it. Only test installations could hold one.
- **A user name saved before this build with an invisible character** now reads as no details, and needs a new save with the password. Again test installations only.

**For a ruling:**
1. **A server that refuses a sign-in without a number** (B1), by closing the connection or staying silent. D-25 names only a 5xx, so email stays "working", and each "Forgot password" signs in again with the same password, up to 100 times an hour. Each such message is tried once. Recommended: keep the rule and record the limit, since a lost connection does not show that the password is wrong.

**Limits found:**
- One run can make up to five refused sign-ins before email stops, as five messages start together (B2).
- A password with fewer than 8 characters besides its spaces is searched for whole, so a very short one hides ordinary letters of the server's reply (B7).
- A password equal to the sender address, or to the user name in other letters, is accepted (B13).

**For later builds:**
- Build 6: `emailFailureLine` says "the service key could not be read" for every new outcome, and `emailTestLine` "not known whether the message was sent". The line "Email has stopped" needs all three: not working, a refusal with `signIn`, and 500 or more; a late refusal is stored also while email works.
- Build 6: `smtpPasswordIsUser` is the rule for "The password cannot be the same as the user name."; the server's refusal names only the field `password`.
- Builds 6 and 7: the page still waits 25 seconds for a test and for "Email it"; D-10 says 65. The invite panel says "not known" for the new outcomes.

**Not shown:** anything on Cloudflare, on Linux or with a real mail server. The implementer noted that a test file which loads one of the stores before `server/index` can get a 500 from the invite route; whether that was so before this build was not checked.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Checked by reading the report and the whole diff of `305cd72` under `server/` and `shared/` line by line; the tests were read by their list only. The session's checks were not run again (the merged tree equals the tested tree).

- The build: accepted. One read path serves both kinds of service; a result says itself whether nothing was sent and whether to try again; a permanent refusal at the sign-in ends "working" only under the mark the send started with; the server's words reach the test message's reply alone, cleaned, and no table or log line.
- The question (a sign-in refused by hanging up or by silence, with no number): put to the product owner, with the recommendation to keep D-25 as ruled and record the limit. D-25 is his ruling, so this is not ruled here.
- The three readings of open points (marks compared, not times; a later failure of the same run does not replace the reason email stopped; `email_off` when the stored details cannot be read): accepted.
- The three rejected findings recorded as limits (up to five refused sign-ins in one run; a password with fewer than 8 characters besides its spaces hides ordinary letters of a reply; a password equal to the sender address, or to the user name in another letter case, is accepted): accepted as limits, to be entered with the story's accepted limits. The ruling named the user name and an exact comparison follows it.
- The tests of items 5 to 7 were not seen failing first: accepted; the rules are one line each and were read in the diff.
- The review's fixes had no second review: accepted, they were read here.
- Leftover notes 2 to 5: to the briefs of builds 6 and 7. Note 6 (a user name saved earlier with an invisible character reads as no details): to the whole-story review; test installations only. Note 7 (a test file that loads a store before `server/index`): to the whole-story review as a question, not investigated.
- Not verified: Cloudflare, Linux and CI; no real mail server (build 4); the 50-second limit only with shortened timers.

## Addendum 2026-12-19: a connection dropped while securing

Asked for by the orchestrator after the real run (build 4, part 2), with the product owner's approval. Built with `bmad-build` on branch `claude/story-1-18-build-4-fix-28e7dd`, from `4d5e6ba` (the diff starts there). The parts above stay as they are, and so does the status. `{project-root}` means this worktree's root; commands run in `site-studio/`. The script's half is in the addendum of `4-the-real-run.md`.

**Problem:** On Cloudflare a server whose certificate names another host ended as `connection_lost` with no step, so nobody could tell whether a sign-in had been sent.

**Change** (`server/email/smtp.ts`, `server/email/sender.ts`, comments of `shared/`):
- A connection lost after encryption was started (from the start, or after STARTTLS) and before one whole reply was read on the secured connection is still `connection_lost`, now with `step: "secure"`. Every other `connection_lost` has no `step` at all.
- `later` is as before: true here, so a brief drop is tried again. Not `secure_failed`: a server that hangs up for another reason looks the same.
- The step travels through `factsOf` to the log line `email_not_accepted` and the test message's reply, whose schema already allows `secure`. The invitation's reply names the outcome and number only, as before.
- The stored failure does not change: `emailFailure` is strict and gives `connection_lost` no step, so carrying it would change the stored shape.
- No visible wording, no new outcome, nothing in `wording.md`.

**Invariant:** `connection_lost` with step `secure` means that no sign-in was sent, since the code writes `AUTH` only after a whole reply read on the secured connection (the greeting and the `EHLO` reply on 465, the `EHLO` reply on 587).

| Scenario, both forms unless named | Expected |
|---|---|
| Encryption completes, the server closes at once, or resets, or closes on the first `EHLO` (587) before any reply | `connection_lost`, `secure`, `later` true; no `AUTH` among the bytes received |
| It closes in the middle of the first secured reply | the same |
| It closes after the first whole secured reply, or at any later step before the closing dot | `connection_lost`, no `step`, `later` as before |
| 587: it closes before encryption (greeting, first `EHLO`, `STARTTLS`) | `connection_lost`, no `step` |
| Encryption itself fails | `secure_failed`, as before |
| Through the routes: a test message so dropped | the reply and the log line carry `secure`; Settings' last failure is `{ outcome: "connection_lost" }`; a waiting reset is tried again as before |

**Tasks:**
- [x] Tests first, each seen failing for its own reason: `server-tests/smtp.test.ts`, `server-tests/email-smtp-send.test.ts`; `smtp-stand-in.mjs` gains a step for closing straight after the secure handshake, before anything is read or written.
- [x] The code, and the comments that describe the results.
- [x] Each change to an earlier test listed with its reason.

**Built 2026-12-19.** Implementation and review fixes by one subagent on `opus`, no effort named; the three reviewers on `opus` at medium effort. All reported Opus 5.5; none could see its effort. The review covered both halves and its log is here.

- **Tests first** (as the implementer reported): in `smtp.test.ts` the six new or changed cases failed because `step: "secure"` was missing; in `email-smtp-send.test.ts` the new route test and "Counting" failed the same way, in both forms. Two passed before the code, since they guard what does not change: "after the first whole reply: no step" (seen failing afterwards with the line that clears the flag removed), and the new case under "Nothing sent".
- **Earlier tests changed:** `smtp.test.ts`, "Cut off … at each step" (the first secured reply now expects the step; compared strictly, so an undefined `step` fails too) and "in the middle of a reply" (compared strictly, the same value). The list of cases in `email-smtp-send.test.ts` gained one.
- **Checks** in `site-studio/`, by the building session on the final code: `npm run typecheck` clean; `npm test` 1,443 passed; `npm run test:server` 102 files, 2,050 passed; `npm run build` and `npm run smoke:selfhost` passed.
- **Browser tests not run:** no page, wording or schema changed, and no page reads the test reply's step.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E1, V1 | On port 465 `connection_lost` without a step now proves that a reply was read over encryption, so the wrong certificate was taken; the script says "not shown, look closer" | medium | True. Never a pass, and the exit code stays 1, but the record understates it. The task fixes what `judgeNumber` gains and says that nothing else in the script changes | not changed: question 1 |
| B2, E2 | A drop in the middle of the first secured reply reads as "dropped while securing", though bytes came over encryption | medium | True. "Before one whole reply" is the task's own line, and no sign-in was sent either way; but such a drop would not be a refused certificate | not changed: question 2 |
| B3 | A drop beside a form that did not deliver: the question on drops is not asked | low | `missing` names the drop; D-1's choices come first there | rejected |
| B4 | An incomplete run can say "pass only if …" without going back | low | `complete` is set straight after the last attempt, so with both forms judged it is true in a real run; a plain "pass" is built the same way | rejected |
| B5 | A drop on a form that did not deliver is in the table only | low | As for every attempt that is not "taken" | rejected |
| B6 | The stored failure has no step | low | True and asked for: it would change the stored shape | rejected; note for build 6 |
| B7 | The same wrong name is tried again on Cloudflare and not self-hosted; no comment says so | low | True; `later` is as asked | patch: comment |
| B8 | Silence in the same window (`timed_out`, `reply`) cannot be told from silence at the sign-in | low | True; outside the task, which is about lost connections | rejected; limit |
| B9 | `goesBackText` compares with a sentence | false | One constant is used on both sides, so rewording it changes both | rejected |
| B10 | The types allow a drop while securing without its step | low | True; `lost()` is the only place that makes one, and strict tests hold it | rejected |
| B11 | The comment could be read as proof that Cloudflare now gives the step | false | It says that those sends ended as a lost connection, which the record shows | rejected; stated below |
| B12 | Comments not wrapped | low | True | patch |

The Verification Gap layer (V) found no gap. Nothing was deferred to `deferred-work.md`.

**For a ruling, best before the third run:**
1. Should `connection_lost` without a step on port 465 count as "taken" (B1)? Recommended: yes. By build 4's own rule, an outcome possible only after encryption was up is "taken".
2. Does a drop in the middle of the first reply need telling apart (B2)? Recommended: no. The reply is one short line, so this is unlikely, and no sign-in was sent.

**For later builds:** build 6, if the page is to say something about a drop while securing for a stored failure, `emailFailure` must take the step. The comment above `settingsEmailTest` in `Installation.ts` names a refusal's step and a limit's, not this one.

**Not shown:** that Cloudflare's drop comes before the first whole reply, and so gets the step. Only the third run can show it. The step does not show that the certificate was the reason.
