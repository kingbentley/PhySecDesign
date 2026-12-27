---
ticket: 14
title: 'Story 1.19, spec 14: Evidence'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
baseline_revision: '2eb16e5'
story_key: '1-19-personal-access-tokens-for-agents'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-19-personal-access-tokens-for-agents/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-personal-access-tokens/wording.md'
---

> **Touches no product code, secret or access rule. Build with an Opus implementer (D-1). Owns criteria 52, 56.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: all.

## Intent

**Problem:** The story's proof is spread over fourteen builds.

**Approach:** `evidence.md` in this folder, as story 1.18's, and the documents. Reads and runs; changes no code.

## Boundaries & Constraints

**Rules of the story (every build):**
- No token, token secret, password, key or cookie value in any file, log, test name, failure output, commit or message. Tests generate their values and compare them with `includes`, never with a matcher that prints them.
- A token is stored only as its SHA-256 hash, never in clear, and never sent to the installation object.
- Any screen: theme tokens and shared classes and components (standing rules 16 and 17, `site-studio/AGENTS.md`). Shared components carry generic mechanics only and hold no business state; the page owns content, values, errors, busy and focus.
- No Wrangler or Cloudflare call without the product owner's go-ahead.
- Targeted local checks only, never the whole browser suite.
- An `opus` implementer; review subagents on `opus` at medium effort (the product owner's explicit instruction, D-1). The report says which model and effort each review ran on.
- Commit hooks are never skipped. In repository files write "the product owner", never a name.

**Always:**
- One row for each of the 57 criteria: the test as it is named today, the command, the result; criteria 40 and 49 say why they have none here. What is not shown is said.
- Each row marked Taken in `deferred-intake.md`, with its test. Each "dated line", as it was written to `deferred-work.md` at the freeze, checked against what was built.
- The README's section (`wording.md`).
- The proposed text for `accepted-limits.md`, in `evidence.md`, for the orchestrator.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- A missing test: it goes back to its build's owner, not into this one.

**Never:**
- Mark a criterion shown by a test that was not run on this commit or the one named.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Each criterion | its test or record | named, run, result |
| Criterion 52 | the object's operations | none is on a restore path, as 1.15's D-16 |

## Files in scope

New `evidence.md` here; `acceptance-trace.md` (a Result column); `site-studio/README.md`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, and the browser files of builds 9 to 12 in both projects. The whole browser suite's result is CI's.

**Done:** 57 rows with results; nothing unexplained. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-19)

From build 1, see decisions.md, "Rulings made during the builds". In scope for this build:

- The README's `TRUSTED_PROXIES` text warns against listing whole networks (D-11).
- Correct the out-of-date comments on the client's address in `deploy/selfhost/smoke.mjs` and `server-tests/account-routes.test.ts`.

## Added by rulings during the builds (2026-12-20)

From build 4, see `decisions.md`, "Rulings made during the builds". In scope for this build:

- The summaries in `shared/routes.ts` of the routes for deactivation, the use of a reset link, the use of a recovery code and removal from a project say what happens to access tokens. Ask First: the four texts are proposed in the report and written only after the product owner approves them.
- From build 4b, the same for the summaries of `accounts` (each account's number of active tokens) and `accountDetail` (the person's tokens and whether agent access is on): six texts in all, proposed together.
- From build 5: `deploy/selfhost/smoke.mjs` sends one request with an access token it made itself to the self-hosted server and checks the answer; the token is never printed.
- From build 7: the README's text on `TRUSTED_PROXIES` says what the log line `trusted_proxies_missing` means and what to add to the configuration.
- From build 9: the summary of the `activity` route in `shared/routes.ts` becomes "filtered by person, kind, agent actions and time" where it now says "filtered by person, kind and time", approved by the product owner on 2026-12-21, with the test that pins it. A seventh text, already approved.

## Added after build 11 (2026-12-22)

- `site-studio/AGENTS.md`, "Known exceptions": the Settings confirmation dialog is named there only for removing the key and turning email off. It now also asks before turning agent access off and before shortening the longest lifetime. Correct the line.

## Added by the ruling on the route summaries (2026-12-22)

- The six texts are approved and stand in `wording.md`, "Route summaries", with the seventh (`activity`). They replace "proposed in the report" above: write them, with the tests that pin them. They were drafted from the spec, so check each against what its route does first; one that is not true is raised in the report, not reworded.

## Added after build 12 (2026-12-22)

- `tests/outgoing-requests.test.mjs` reads every file under `browser-tests/`, `.local/` included, while `tests/browser-serve.test.mjs` makes and removes `browser-tests/.local/chromium/.dev.vars`; `npm test` can stop with ENOENT (seen once by build 12 on the untouched tree). Leave `.local/` out of the reading, with a test.
- Run `browser-tests/style-capture.spec.mjs` once: build 12 changed a sentence it waits for and did not run it.

## Added after build 12b (2026-12-22)

- The README's recovery section and the header comment of `scripts/recover-administrator.mjs` do not say that using a recovery code revokes the account's access tokens. Correct the comment; propose the README's sentence in the report (Ask First: the product owner approves it before it is written).

## Added by the ruling on build 12b's question (2026-12-22)

- The reset page (the page a reset link opens, `src/admin/resetLinkClient.js` and the page that draws it) says, after its introduction and before the link is used: "Using it revokes the account's access tokens." Approved by the product owner on 2026-12-22. Tests first: `tests/reset-link-client.test.mjs` and `browser-tests/reset-page.spec.mjs` in both projects; add the line to `wording.md`. This is the one change to product code in this build; nothing else on that page changes.

## Build notes (2026-12-22, written before the implementation)

Written by the building session after reading the code at `5726ac8`, from which this build is cut; the review's diff is taken from there (`baseline_commit` above is the spec's). Where the lines at the top say Opus at medium effort for reviews, the ruling of 2026-12-21 holds: implementer and reviewers on Opus 5.6 at high effort.

**Two parts, one implementer.** Part A: everything but the evidence, then stop and report. The building session then runs the whole checks on that code and writes their logs. Part B: `evidence.md` and the Result column, from the tests' own text and those logs.

**Part A**

1. **The reset page.** `RESET_MESSAGES` gains the sentence "Using it revokes the account's access tokens." `ResetForm` in `src/admin/ResetPasswordPage.jsx` draws it as a paragraph of its own, directly after the introduction (`data-testid="reset-lead"`, whose text stays exactly as it is), for a link with an issuer and an emailed one alike, with the class the introduction has and a test id of its own. It is on no other view of the page (reopen, reading, refused, could not check, done). Tests first, seen failing: `tests/reset-link-client.test.mjs` (the text) and `browser-tests/reset-page.spec.mjs` (after the introduction and before the form's fields, both kinds of link, absent on a refused link and after the reset). `wording.md`, Administration table: one row before "Reset page, after a reset".
2. **Route summaries.** The seven of `wording.md`, "Route summaries", build 14, in `shared/routes.ts`. For `accounts`: "…last sign-in, number of projects and number of active access tokens; each invitation's…". For `accountDetail`, "the account's unused password reset link, and its access tokens (…) with whether agent access is on." Read each route's handler and store first and say, clause by clause, whether the summary is true; one that is not is left as it is now in the code and raised, never reworded. Tests that pin the old words change first (`account-users-read`, `account-demotion-invitations`, `admin-recovery-routes`, `activity-routes`, and any other a search finds); a changed summary that no test pins gets one beside its route's tests.
3. **`tests/outgoing-requests.test.mjs`.** Every file is read before `.local/` is filtered out, so the filter does not help. The folder must not be entered at all: not listed and not read, since it may vanish between the two. A test shows it with a folder made in the system's temporary folder, never in `browser-tests/.local/`, and fails on the old way of reading. The two filters that become useless go. Do not change `tests/browser-serve.test.mjs`.
4. **The smoke test.** `deploy/selfhost/smoke.mjs`, on the first start, signed in as the administrator: turns agent access on through its route, creates one read-only token through its route, and sends one request with it (`GET /api/v1/projects`, no cookie) that must be answered 200 with the reply the route declares. It then turns agent access off again only if a later check of the file needs it. The token is held in memory, is in no message of a failure, and the output workerd wrote on that start is searched for it with `includes` (a failure says only that it was found). The file's header gains its paragraph. `tests/selfhost-smoke.test.mjs` if it pins anything.
5. **Comments.** The out-of-date lines on the client's address in `deploy/selfhost/smoke.mjs` (header, "these requests carry no address") and `server-tests/account-routes.test.ts` (header): self-hosted, the address comes from the connection; check how sign-in's wait then counts (by email and by address) before writing it. The header of `scripts/recover-administrator.mjs`: using the code also revokes the account's access tokens.
6. **`site-studio/AGENTS.md`**, "Known exceptions": the Settings confirmation dialog also asks before turning agent access off and before shortening the longest lifetime.
7. **README.** (a) A section "Access tokens" with exactly the content `wording.md`, "README (build 14)", lists, in the README's plain style; every number, code, header and form checked against the code, not against this folder. (b) In "Server build and hosts", at the self-hosted run: `TRUSTED_PROXIES`: what it is, that it stays also when empty, that it names proxies only and never a whole network and why, what the log line `trusted_proxies_missing` means, and the line to add to `config.capnp`. If (a) needs it, it points there; the rule is written once. As story 1.18's README section, the sentences are written now and listed in the report for the product owner's approval as written.
   **Not written, only proposed in the report:** the sentence in "When the only administrator is locked out" on access tokens.

The implementer's checks for part A: `npm run typecheck`, `npm test`, the server test files changed (`npx vitest run --config server-tests/vitest.config.mjs <files>`), `npm run build`, `npm run smoke:selfhost`, and `browser-tests/reset-page.spec.mjs` in both projects, output folder outside the repository.

**Part B**

- `evidence.md` in the form of story 1.18's (`../../spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/evidence.md`): the commands with their results, one row for each of the 57 criteria (test as named today, file, command, what it shows less, result), runs that failed, deferred rows taken, dated lines against what was built, what is not shown, and the proposed text for `accepted-limits.md`.
- The body of every cited test is read before it is cited. A criterion with no test, or with one weaker than the criterion, says so; no test is written for it here.
- `acceptance-trace.md` gains a last column, Result; no other cell changes. A test whose name or file differs from the proposal is named in `evidence.md`.
- The proposed limits: the 19 of `decisions.md`, those the verdicts of builds 1 to 13 send there, and rows 151, 406, 411 and 463 of `accepted-limits.md` (line 8 of the dated lines).

**Always, in every part:** no token, password, code, key or cookie value in any file, log, test name, failure output or message. No Wrangler or Cloudflare call beyond the local server the browser tests start. No change to `sprint-status.yaml`, `deferred-work.md` or Jira. "The product owner", never a name.

## Build record (2026-12-22)

Built on branch `claude/story-1-19-build-14-2a18ce`, from `story/1.19` at `5726ac8`. The lines at the top that say "touches no product code" and "changes no code" are the freeze's; the dated sections after them added the route summaries, the test and script changes and one sentence of the reset page.

### What was built

- **`evidence.md`**: 57 rows, the deferred rows taken, the dated lines against what was built, what is not shown, and the proposed text for `accepted-limits.md`. **`acceptance-trace.md`**: the last column, Result.
- **The reset page**: "Using it revokes the account's access tokens.", a paragraph of its own under the introduction, for both kinds of link, on the form alone. `wording.md` has the row. Looked at in `chromium` at 1000 and 390 pixels with stand-in replies: it stands on its own line in both.
- **The seven route summaries** of `wording.md`, in `shared/routes.ts`. Each clause was checked against its handler and store by the implementer and again by the building session; all are true, so none is raised.
- **`tests/outgoing-requests.test.mjs`** does not enter `browser-tests/.local/`.
- **The smoke test** turns agent access on, makes a read-only token, lists the projects with it and no cookie, and searches workerd's output for the token's random part.
- **Comments and documents**: the client's address in `smoke.mjs` and `account-routes.test.ts`; the header of `recover-administrator.mjs`; `site-studio/AGENTS.md`, "Known exceptions"; the README's section "Access tokens", its text on `TRUSTED_PROXIES` and two command lines. The product owner approved the README's texts as written on 2026-12-22, after the build's first commit.

### Seen failing first

The reset page's text (unit) and its line (browser; the serial file stopped there, so its later changed tests were not seen failing); the six changed summary pins and the new one; the reading of `.local/`, with the old way of reading; `tokenReadProblem`, on its import. The smoke test failed, as it should, without the `Authorization` header, with a worker altered to log it, and with the token's random part planted in the output. All alterations are undone. The rewording of the smoke test's fixed text after the review was not seen failing.

### Earlier tests changed

| Test | Change | Reason |
|---|---|---|
| `server-tests/account-demotion-invitations.test.ts`, `account-users-read.test.ts`, `activity-routes.test.ts`, `admin-recovery-routes.test.ts`, `reset-link-use.test.ts` | the summaries they pin; the first one's title | the seven approved texts |
| `server-tests/membership-routes.test.ts` | a new test for the summary of `projectMemberRemove` | no test pinned it |
| `server-tests/account-routes.test.ts` | the header comment only | added after build 1 |
| `tests/outgoing-requests.test.mjs` | the reading leaves out `.local/`; a new test; two filters that did nothing are gone | added after build 12 |
| `tests/reset-link-client.test.mjs`, `browser-tests/reset-page.spec.mjs` | the new sentence: where it stands, and that it is on no other view | the ruling on build 12b's question |
| `browser-tests/reset-page.spec.mjs`, "Emailed link" | the stand-in reply is held back until the page was seen reading | so that the sentence is shown absent while the link is read |
| `tests/selfhost-smoke.test.mjs` | two new tests | the token check of the smoke test |

### Files the spec does not name

`tests/selfhost-smoke.test.mjs` (the new check's own test), `server-tests/reset-link-use.test.ts` and `membership-routes.test.ts` (pins of the summaries). In `smoke.mjs` two more comment lines were corrected (workerd does give a `request.cf`), and `refusalOf` now prints only what is in the form of a code (review, E5).

### Models

From the session's own records of each subagent: the implementer, the Blind Hunter, the Edge Case Hunter and the Verification Gap Reviewer each ran on `claude-opus-5-6` at effort `high`. The building session itself ran on `claude-opus-5-6`.

No commit hook is installed in this checkout, so none ran on the commit; none was skipped.

### Checks

All on 2026-12-22, in `site-studio/`; the numbers C and I are `evidence.md`'s.

| Check | Result |
|---|---|
| `npm run typecheck` | clean, before and after the review's fixes (C1, C9) |
| `npm test` | 1,694 passed, 0 failed, 0 skipped, before and after (C2, C9) |
| `npm run build` | passed, before and after (C4, C9) |
| `npm run test:server` | exit 1: 2,432 passed, 3 failed, 6 skipped. The three failed in the set-up of three email files that this build did not change; the files run alone passed, 117 of 117 (C3, C8) |
| `npm run smoke:selfhost`, `npm run smoke:selfhost-address` | passed, before and after (C5, C6, C9) |
| Fifteen browser files, both projects | exit 1: 763 passed, 2 failed, 3 skipped, 16 did not run (C7). Run alone, `recover` passed in both projects (32) and `email` in `webkit-iphone` (24) (C11, C12). The first failure was the run's recovery code outliving its time; the second, an Email field found empty, is not explained and passed ten repeats (C13) |
| `email-smtp.spec.mjs`, both projects | 39 passed, 1 skipped, which is for `chromium` alone (C10) |
| `style-capture.spec.mjs`, `chromium` | not one whole pass: states 21, 41 and 42 stop it (I6) |

Not run: the whole browser suite, `npm run smoke:selfhost-email`, `npm run test:sites`, anything on Cloudflare, Linux.

## Review Triage Log

Round 1, 2026-12-22, on the diff from `5726ac8`. B: Blind Hunter; E: Edge Case Hunter; the Verification Gap Reviewer found no gap. Nothing was sent back to the spec or the intent. The fixes were read by the building session, not by a reviewer.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| B1 | The README does not say how a person makes a token, nor name the two kinds | medium | question in the report | Real. The content list in `wording.md` is approved and leaves it out, so the text is proposed, not written. |
| B2 | The README does not say what ends a token and what does not (D-3) | medium | question in the report | Real, as B1. |
| B3, E2 | The table of refusals reads as complete and lacks `https_required`, `updating` and others | medium | patch | Real: `server/httpsRedirect.ts` answers before the token is read. The two rows are added, and the sentence before the table says that general refusals exist too. |
| B4, E1 | The log line `trusted_proxy_unreadable` is not explained, and the missing-line notice comes with the first request that needs an address, not at the start | medium | patch | Real: `clientAddress.ts`, `trustedProxies` and `clientAddress`. |
| B5 | A sign-in proxy's own bearer also counts as a token not accepted | low | rejected | True, but the advice is the same: the proxy must not send one. |
| B6 | The README's command list: the smoke test's line is out of date and `smoke:selfhost-address` is missing | low | patch | Real. |
| B7 | The reset page's new sentence is not set apart from the introduction by space | low | rejected | Looked at: it stands on its own line, as the heading and the introduction do without a gap. The ruling says that nothing else on the page changes. |
| B8 | The smoke test does not use the token after the restart, and its list is empty | low | patch (evidence) | Real; the spec asks for one request. Said under "What is not shown". |
| B9 | The search of workerd's output misses the random part alone and the hash | low | patch | It now searches for the random part; the hash is said in row 41. |
| B10, E5 | "Known" codes are not compared with the list, and `refusalOf` printed any text | low | patch | One helper for both, which prints only what is in the form of a code; the words say so. |
| B11, E6 | The list of rows with an extra test file misses 46 and 54 | low | patch | Real. |
| B12 | `email-smtp.spec.mjs` takes a really emailed link through the changed page and was not run | medium | patch (run) | Real: run in both projects, row C10. |
| B13 | The 500 before set-up and the style capture's three states have no owner, and row 24 says a plain "Passed" | medium | patch (evidence); deferred | Row 24 carries the exception; `evidence.md` has entries (a) and (b) for the orchestrator. The fault itself is not this build's to fix: it is older, and in `server/`. |
| B14 | The results are of a tree that the fixes then changed | medium | patch | The head of `evidence.md` names the files changed since, and C9 repeats the checks that cover them. |
| B15 | This file had no build record and no ticks | false | none | The review ran before they were due. |
| B16 | `evidence.md` does not say that the README's texts await approval | low | patch | Real. |
| E3 | An IPv6 address is counted by its /64 | low | patch | Real: `addressKey`. |
| E4 | `outgoing-requests` can meet the same vanishing file under `deploy/selfhost/` while a smoke test runs beside it | low | deferred | Real by reading, not seen; the item named `.local/` only. Entry (c) in `evidence.md`. |
| E7 | The Intent's "changes no code" is not true of the diff | false | none | The later dated sections add the code; the build record says so. |

## The orchestrator's verdicts (2026-12-22)

Checked: the report, the whole diff of `5a91ad1` in `site-studio/` outside the test files, and the second commit `973a5bc`; no string in the form of a token or a hash in the diff. Merged into `story/1.19` as `bb0e919`, the tree the same as the build's. No check was run again on the merged tree, which is the tree the session tested but for two documents.

- **The second commit, `973a5bc`.** The product owner typed "Approve the texts" in the building session, read in its transcript; the session took it to cover question 1 only, the README's texts already written. Accepted so. Questions 2 to 4 stay open with the product owner.
- **The seven route summaries.** Read against the texts of `wording.md`; the session reports each checked against its handler and store twice. Accepted.
- **The smoke test, `outgoing-requests`, the reset page's sentence, the comments.** Read; accepted. The helper `refusalCode` and the two tests outside the spec's list are in keeping with it.
- **The server run (exit 1) and the browser run (exit 1).** Accepted as evidence with what the report says: the three email files passed alone (117 of 117); `recover` failed by its code's age in a 2.4-hour run and passed alone; every test that did not run was run afterwards. CI decides for the whole suite.
- **The emptied Email field of the invite panel (entry d).** Not explained, passed 11 of 11 afterwards. To `deferred-work.md` as proposed, and named to the whole-story review to look at `InvitePanel.jsx`.
- **Question 5, the 500 before set-up.** Ruled (Claude, accepted on the product owner's instruction, 2026-12-22): fixed with the whole-story review's fixes, with one server test; row 24 of `evidence.md` then loses its exception.
- **Question 6, the style capture's states 21, 41 and 42.** Ruled the same way: left to the next story that uses that file; entry (b) to `deferred-work.md`.
- **Entries (a) to (d), the closing lines, the replacements for dated lines 4 and 5, and the text for `accepted-limits.md`.** Taken as written in `evidence.md`; entered when the story's records are written at its end. Dated line 9 (the architecture's text) goes to `bmad-correct-course` with the other planning corrections.
- **E4** (`outgoing-requests` beside a smoke test): deferred as entry (c). **B5, B7** rejected and **B15, E7** false: agreed.
- **The review's fixes were read by the building session only.** The whole-story review reads them.
- **Not run or not shown**, as the report lists: the whole browser suite, `smoke:selfhost-email`, `test:sites`, Linux and CI, real Safari, a phone, a screen reader.
