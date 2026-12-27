---
ticket: 6
title: 'Story 1.18, spec 6: SMTP on the Settings page'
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

> **Touches a secret in the page (the password as it is typed): build with an Opus implementer. Owns criteria 1, 6 and 10.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build` once its condition below is met.**
> **Does not start before the product owner has ruled build 4's result a pass on both hosts.**

## Intent

**Problem:** An administrator cannot enter a mail server.

**Approach:** The fourth choice, its fields, notes and answers. Builds to D-4 (the form), D-7, D-8, D-9, D-14, D-15, D-19.

## Boundaries & Constraints

**Always:**
- First task: the browser tests' mail server and its certificate. `wrangler dev` gets `NODE_EXTRA_CA_CERTS` from `serve.mjs` for the second sign-in server only. If it does not trust the authority, stop and report.
- Fields in this order: service, server, encryption, port, user name, password, sender. Changing the service clears the typed secrets. Choosing SMTP starts with "From the start" and 465. Changing the encryption changes the port only when it is empty or the other form's usual one.
- The password field is emptied as a save is sent, like the key. "Leave this empty" shows only while host, port and user name are the saved ones; changing one asks for the password before anything is sent.
- Notes by host (D-15); both when not known. The private-network sentence joins "not reached" on a self-hosted installation.
- Every outcome has its line from `wording.md`, the words drawn as text. The HTTP services' lines do not change. The test waits 65 seconds (D-10).
- The unknown service's state (D-14): the list shows no choice as selected until one is made; Save is held until then.
- The question before Off, with its SMTP text.
- Standing rules 16 and 17. The field for the port is a text field for digits.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Show or keep the password after the save is sent.
- Put a rule only on the page.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Set up an SMTP server and test it (1) | both forms | saved, the note, the test accepted, "Email is working" |
| Each failure's line | two from the real test server (wrong password; nothing listening), the rest by an answered reply | the line of `wording.md` |
| The note for each host (6, 10) | the read answered with each host, and with none | the right note; on Cloudflare no word of a deployment setting |
| Another host with a saved password | save without it | "Enter the password for this server and user name.", nothing sent |
| SMTP, then Resend, then Off | each | only the chosen one's fields; the question before Off |
| Unknown service | an answered read | its state; choosing one works |
| Stale, no answer, signed out meanwhile | as 1.17's | the same behaviour |
| Forgot password by SMTP | from the sign-in page to a new password (chromium) | works |
| Style and axe | the group with every field and an error | no serious violation; `expectSharedClasses` |

## Code Map

`src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`; `browser-tests/email.spec.mjs` or a new `email-smtp.spec.mjs` (one file turns email on at a time on that server: follow 1.17's rule and say which), `serve.mjs`, `playwright.config.mjs`, a mail server for the browser tests that reuses build 1's; `tests/settings-client.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run build`, and the Settings and email browser files in both projects.

**Done:** every row passes in both projects; screenshots of the group at both sizes are in the hand-over. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Three reviewers on `opus` at medium effort, 2026-12-19: Blind Hunter (B, 16 findings), Edge Case Hunter (E, 2), Verification Gap (V, 3). None serious.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E2 | Changing only the encryption takes away "password needed" and "same as the user name" | low | True: both depend on the server, port and user name | patch |
| B2, E1 | The service switched away and back while a save is on its way leaves the earlier values, as if entered | low | True; it takes two changes of the list within one short save. A fix that compares with the earlier values would lose an edit typed back to them | rejected; limit |
| B3, V1 | No test of a refused field of a service no longer chosen | medium | True | patch: a test |
| V2 | No test of an HTTP key refused by the server, after the code that picks its line changed | medium | True | patch: a test |
| V3 | No test draws the page for a saved SMTP service whose details or password cannot be read | medium | True; without its guard Settings is not drawn | patch: a test |
| B4 | A sign-in refused with 530 or 534: the state says the sign-in was refused, the other two lines say the message was | low | As `wording.md` and D-9 have it: only 535 is said to be about the sign-in | rejected; wording question 1 |
| B5 | An invisible character in a password or user name gets the length line | low | True; for the user name it is a ruling, for the password there is no other line | rejected; wording question 2 |
| B6 | Spaces around a password are removed unsaid | low | D-7 rules it; already noted for the whole-story review | rejected |
| B7 | Port 25 can be saved on Cloudflare | low | D-3 allows every port; the note on the page says that it cannot work, and D-15 lets the host change texts only | rejected |
| B8 | A reply without a step or number would print "undefined" or "null" | low | The server's types always give a time limit its step and a refusal its number | rejected |
| B9 | The README does not say how to set SMTP up on the page | low | True; its text is approved as written | rejected; wording question 3 |
| B10 | The README does not say how to see "not allowed" again | low | It says "once after each start", as approved to be said | rejected; with question 3 |
| B11 | `settings.spec.mjs` keeps its own copy of two helpers | low | True before this build too | rejected |
| B12 | The look for a secret reads the names of caches, not their content | low | True before this build too | rejected |
| B13 | The page's rules have browser tests only | low | Each is the shared rule or one line, and the server checks the same | rejected |
| B14 | A developer's own `NODE_EXTRA_CA_CERTS` is replaced for two test servers | low | True; those servers call this machine only | rejected |
| B15 | After a choice, the unknown service cannot be chosen again | low | D-14: it cannot be chosen; nothing is stored until Save | rejected |
| B16 | With an unknown service the list is read out as empty, with no explanation | medium | True | patch: described by the state line |

Nothing was deferred to `deferred-work.md`. The fixes had no second review; the building session read them.
## Build Record

Building on branch `claude/story-1-18-build-6-8ee6f0`, from `story/1.18` at `33d2f05` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Build 4's gate was ruled a pass on 2026-12-19, so the condition above is met.

### Two additions allowed outside the Code Map

- **The stored step.** `emailFailure` (`shared/email.ts`) may hold an optional `step: "secure"` on `connection_lost` only, and `failureFrom` (`server/installation/emailStore.ts`) stores it when the result has it. A row stored before reads as before; no table changes. Tests for both, an older stored row among them; bring the comments up to date that say the step is not stored. If this turns out not to be a small addition, stop and report.
- **A comment** above `settingsEmailTest` in `server/installation/Installation.ts` names this step too. A comment only.

Any other fault found in server or shared code is reported, not changed.

### Notes for the implementer

How this session reads the points the spec leaves open:

- **`offeredEmailServices` goes**, with its test: the list is `EMAIL_SERVICE_CHOICES`.
- **Which service's words.** Each line depends on a service, passed in: the state, the last failure, the test's answer and the test's key refusal on the one **saved**; a save's key refusal on the one being **saved to**; hints, labels and notice on the one **chosen** in the list. Every line the HTTP services have today stays exactly as it is.
- **Fields.** `fieldsFrom` gives the mail server's fields from `smtp`, or, where there is none (another service saved, or details that cannot be read), an empty host and user name, "From the start" and 465. Changing the service puts these fields back to that and clears both typed secrets and the errors of the fields that go, so nothing hidden stays entered. Only the chosen service's fields count for "entered".
- **Port.** `type="text"`, `inputMode="numeric"`; spaces around it are allowed, then digits only, then `smtpPortField`. Changing the encryption changes the port only when it is empty or the other form's usual one, and then clears the port's error.
- **May the password be kept?** Only while the saved service is `smtp`, its details and password are there, and the normalised host, the port and the trimmed user name are the saved ones. Then "Leave this empty…" shows, and an empty field is sent as no password. Otherwise an empty field is "Enter the password for this server and user name.", and nothing is sent. "A password is saved, saved by …" shows while the saved service is `smtp` and a password is there, also while another server is being typed.
- **Password errors.** Empty and needed; equal to the user name (`smtpPasswordIsUser`, before the length rule's answer is shown); else the length line. The server's refusal names only `password`: work out the line from whether one was sent and whether it was the user name, remembered as a word, never as the password.
- **The password as typed** is held as the key is: only in the component's state, emptied as the save is sent, dropped from every variable once the request has taken it.
- **State.** "Email has stopped" needs all of: the service `smtp`, not working, and a last failure that is a refusal with `signIn` and 500 or more. An unknown service has its own state line, no last failure line and no test button; its list shows an empty, unchoosable first entry as selected, with no visible text, gone once a choice is made. Save is held (`aria-disabled`, sending nothing) until a choice is made, its description the state line. Choosing Off and saving is possible at once and asks no question. A test is not offered.
- **The connection closed while securing** (`connection_lost` with step `secure`): the ruled line of `wording.md`, on every host. In the last failure the same sentences follow "The last message failed on ‹date and time›: ", with "Not sent: " left out and one full stop at the end.
- **By host.** `host` of the read is kept by the page, and taken from every read it uses. "If it is on a private network, it needs a deployment setting." is added to "not reached" only for `selfhost`. "Look for the reason in the server log." is left out only for `cloudflare`. The note under the mail server's field: one for each host, both for null.
- **Refusals.** "(535)" at the sign-in has its own line, in the test (`step` is `sign_in`) and in the last failure (`signIn`); every other refusal is "refused (‹number›)". "The server said: " only with words, drawn as text.
- **Change sentences** for the server, the encryption and the user name use `settingValueWords` or the same words; the password's is "Password saved. / replaced. / removed.".
- **65 seconds** for the test, whichever service. The invite panel's own wait and wording are build 7's.
- **The user name field** is `autoComplete="off"`, the password `type="password"` and `autoComplete="new-password"`, as the key. D-18 is build 7's: change nothing for it, but report what the two browsers were seen to do.
- **`settingsClient.js` loads no shared rule at its start** (its head says why): names and rules are passed in.
- **Browser tests** in a new `browser-tests/email-smtp.spec.mjs`: `email.spec.mjs` is already the longest file, and CI shards whole files. Both turn email on at the same server, never at once, since a project's files run one after another with one worker; it follows the same rule: its own administrator, email off after every test and at the end, its own number in `test-addresses.mjs`. Move a helper out of `email.spec.mjs` only where both need it as it is, and change no assertion there. Correct the comments that call `email.spec.mjs` the only file that turns email on.
- **First task.** The run's certificates are made once, in Playwright's own process, by `test-certificates.mjs`, and its folder reaches the workers by the environment; it is deleted as the run ends, also after a failure. Loading the configuration only to read it from a unit test must not need `openssl`, if any test does so. Only the second sign-in server of each project gets `NODE_EXTRA_CA_CERTS`; `wranglerEnvironment` strips the folder's variable, and `serve.mjs` refuses a file that is not there. The mail server is `server-tests/smtp-stand-in.mjs`, started by the spec file. Show first that `wrangler dev` trusts the authority, with the two forms, and that a certificate for another name is refused; if it does not, stop and report.
- **Rows.** Cover every row of the matrix in both projects, "Forgot password" in chromium alone; every outcome of `wording.md` in the test's answer and in the last failure, the two real ones by the real server; both hosts and none; the old password leaves no part of itself in the page, storage or any request but the one save (a boolean check, as 1.17's). Unit tests in `tests/settings-client.test.mjs` hold every line word for word.
- **README**, under the table of "When the secure connection fails", as its own short paragraph, exactly: "If the page says that the mail server could not be reached, look in the same log for `not allowed`. It means that the installation may not connect to that address until the setting above is turned on. The log says it once after each start."

Rules for this build: visible wording comes only from `wording.md`; where a sentence is missing, use the nearest approved line and report the gap. Standing rules 16 and 17 (`site-studio/AGENTS.md`): tokens only, shared classes, shared components stateless and without business rules. User names, passwords, keys and codes are made up at run time; nothing made so is printed, also not by a failing check (compare booleans), and Playwright's output goes to a folder outside the repository (`--output`). Hosts in tests are `localhost`, `127.0.0.x` or names ending `.invalid`, `.test` or `.example`; no real address, server or service. `wrangler dev` runs locally as the browser tests use it; no other Wrangler command and no Cloudflare call. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Stop only processes you started, by their id. Run the new tests and see them fail before writing the code, and report how they failed. Run the affected test files, `npm run typecheck`, `npm test` and the Settings and email browser files in both projects while working; never the whole browser suite. Run `npx playwright test --config browser-tests/playwright.config.mjs --project=chromium browser-tests/email-smtp.spec.mjs --output <folder>` after `npm run build`. The building session runs every check again. The Git Bash shell hangs on this machine: use PowerShell. Report each change to an earlier test with its reason, every wording gap, and anything not covered.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4), rendered from the main checkout's `_bmad`. Implementation and review fixes by one subagent on `opus`, no effort named; the reviewers as above. Two reviewers reported Opus 5.5 and could not see their effort; the third reported Opus 5.5 and thought its effort looked low. The implementer did not say. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **First task:** `wrangler dev` trusts the run's authority through `NODE_EXTRA_CA_CERTS`: a message arrives, signed in, with both forms, and a certificate for another name is refused before anything is said.
- **A new file**, `email-smtp.spec.mjs`, for the reasons above; `mail-server.mjs` starts build 1's stand-in, `email-helpers.mjs` holds what both email files need.
- **Tests first** (as the implementer reported): `browser-serve` and `settings-client` failed on missing exports, the stored step's tests on their assertions, the browser file on the missing choice "SMTP server". Being serial, its other tests were not each seen failing. For each test added by the review, the line it guards was broken, seen to fail and put back.
- **Checks** in `site-studio/`, by the building session on the final code: `npm run typecheck` clean; `npm test` 1,455 passed, also after the browser runs; `npm run test:server` 102 files, 2,058 passed; `npm run build` and `npm run smoke:selfhost-email` passed; `settings`, `email`, `email-smtp` and `invitation` browser files: 91 passed in `chromium`, 90 passed and 1 skipped in `webkit-iphone` ("Forgot password by SMTP", chromium only by the matrix).
- **One failure on the way:** the first whole run of the server tests, on the code before the review, had one, in "Five at once, one slow" of `email-smtp-send.test.ts` (STARTTLS): 0 instead of 1 message for the slow recipient. It waits until the other four are recorded and then takes the slow message as arrived, which nothing in it waits for. From build 3; not changed here. The file then passed 4 of 4 runs alone, and the next whole run passed.
- **Earlier tests changed:** `email.spec.mjs` (the list gains "SMTP server"; helpers moved out; one test added); `settings-client` (the group's fields, 65 seconds, `step` in two replies); `email-rules` (the test of `offeredEmailServices` removed with it); `email-smtp-send` (the last failure holds the step; a row without it still reads); `outgoing-requests` (null is a kind of host; the git-ignored `browser-tests/.local/` is not read, or `npm test` fails after a browser run); `browser-serve` (additions only).
- **Beyond the Code Map:** `server-tests/test-certificates.mjs` deletes its folder only in the process that made it, since Playwright's workers share it; comments in `signin.spec.mjs`, `users-invite.spec.mjs` and `email-stand-in.mjs`; the README's line on `openssl` names `npm run test:browser`.
- **Secrets:** a search of the final checks' logs for the made-up passwords' form, the user names, sign-in commands and private keys found none. No certificate folder was left.

**For the product owner:** the README's paragraph on "not allowed", and three wording questions, in the hand-over.

**Not shown:** the page on a deployed or self-hosted installation (the notes by host and all but two failures are answered by the test); the 65 seconds as a wait; real browsers offering to keep the password (build 7); Linux and CI.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Merged into `story/1.18` from `claude/story-1-18-build-6-8ee6f0` at `8a2f75d`; the merged tree equals the branch's tree, so the session's checks were not rerun (typecheck clean, 1,455 unit, 2,058 server, build and `smoke:selfhost-email` passed; `settings`, `email`, `email-smtp` and `invitation` 91 passed in `chromium`, 90 passed and 1 skipped in `webkit-iphone`; on Windows).

**Checked by the orchestrator:** the report; the diff of `src/admin/SettingsPage.jsx`, `settingsClient.js`, `settings.css`, `shared/email.ts`, `server/installation/emailStore.ts`, `Installation.ts` (a comment), `server-tests/test-certificates.mjs` and `README.md`, read line by line; two of the four screenshots (desktop with a saved server, iPhone with every field in error: no password visible, the lines are those of `wording.md`). The browser and unit test files were not read line by line.

**Findings left open, accepted:** B2/E1 (switching the service away and back during a save leaves the earlier values in the fields; the save is right and a reload shows it: an accepted limit), B6, B7, B8, B11 to B15 as the build's report rules them.

**The change beyond the files in scope, accepted:** `test-certificates.mjs` deletes its folder only in the process that made it, since Playwright's workers share it.

**To the product owner (wording), not decided here:** the README paragraph on "not allowed"; a line for a sign-in refused with another number than 535 (Q1); the length line for a password with an invisible character (Q2); a short README paragraph on setting SMTP up on the page (Q3).

**Notes carried on:**
- Build 7: fix the race in "Five at once, one slow" (`server-tests/email-smtp-send.test.ts`, from build 3): wait until the first person's message has arrived before the count. It failed once in 2,058 here and can fail in CI.
- Build 7: D-18 is still unseen in a real browser; Playwright's two browsers showed the password field empty after a reload.
- Build 8 or the pull request: the browser tests now need `openssl` in CI; the browser jobs have not been seen with it. Q3's paragraph, if approved.
- Whole-story review: "Email has stopped" also shows when the very first test is refused at the sign-in, as D-25 is written.

**Not verified:** the page on a self-hosted or deployed installation (the self-hosted and unknown-host notes and most failure lines come from answered replies); the 65 seconds by waiting; Linux and CI.
