---
ticket: 9
title: 'Story 1.19, spec 9: Activity shows agents'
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

> **Touches no secret or access rule; the log's reader and a screen. Build with an Opus implementer (D-1). Owns criteria 23; supports 19, 22.**
> **Frozen 2026-12-19 on the rulings (all option (a)); ready for `bmad-build`.** After: build 8.

## Intent

**Problem:** The log keeps how an actor acted and shows it nowhere; the export would show raw JSON.

**Approach:** The read answers the token's name, the shared words use it, and the read and the page gain one filter. Builds to D-18 and D-19.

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
- `activityActor.via` becomes null or `{ tokenId, tokenName }`, read from the stored text. Text this version cannot read is answered as null and the entry is still shown.
- `describeEntry`'s Who adds " via agent ‹name›"; the page draws the robot icon (`aria-hidden`) beside it. The export's Who has the words and its Via column the token's name, made safe against spreadsheet formulas as the other cells are.
- The four kinds of D-18 and the actor kind `installation` are worded as `wording.md` says. Build 3 and 4 have their details; this build checks all words together.
- The read takes `agents=true`; with it only entries with a `via`. Combined with the other filters, the cursor and the export. A partial index on those entries, made if absent.
- The page: a checkbox with the shared field classes after Kind, in the form's state, Apply and Clear as the others.
- Browser tests: entries made by a token cannot come from a real route in Epic 1, so the read's reply is given by the test for those, and the server test stores real ones through `ActivityLog.append`. The token's own entries (created, revoked) are made for real.

**Ask First:** anything `SPEC.md` lists under Ask First, and:
- Any change to an entry already stored.

**Never:**
- Filter in the page what the server did not.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Entries by a person and by a token; filter on, off | the read | only the token's; all |
| The filter with a person, a kind, dates, a second page, an export | each | both hold |
| A token's name with `=`, a quote, a comma, right-to-left text | the export and the page | safe in the file; as typed on the page |
| A stored `via` this version cannot read | one entry | shown without it |
| Each new kind | every reason and actor | `wording.md`'s words |
| The page (23) | checkbox by mouse and keyboard; Clear; a phone | filtered; reset; nothing wider than the screen |

## Files in scope

`shared/activity.ts`, `server/installation/activityLog.ts`, `server/api/handlers.ts`; `src/admin/ActivityPage.jsx`, `activityClient.js`, `activityRules.js`, `activityExport.js`, `activity.css`; new `server-tests/activity-agents.test.ts`, new `browser-tests/activity-agents.spec.mjs`; `tests/activity-describe.test.mjs`, `activity-export.test.mjs`, `activity-page-rules.test.mjs`.

## Tasks & Acceptance

- [x] Tests first, from the matrix, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and `browser-tests/activity.spec.mjs` and the new file in both projects.

**Done:** every row passes; axe and `expectSharedClasses` on the page. Each change to an earlier test is listed in the build record with its reason.

## Added by rulings during the builds (2026-12-21)

These come from build 8's questions (`decisions.md`, "Rulings made during the builds") and are part of this build, each with tests first.

- **A token in an operation identifier.** The shared `operationIdField` (`shared/accessTokens.ts`) refuses an identifier whose part after the dot contains `ssat_`: `invalid_input` with the field `operationId`, nothing stored, no new text. Tests: the shared field; the route (`server-tests/token-operations.test.ts`); and in `server-tests/token-secrets.test.ts` a time followed by a whole token, which is refused and stands in no table and no log. The two comments that call the case open (`server/objects/tokenOperations.ts`, `server-tests/activity-secrets.test.ts`) are corrected.
- **The sentence of `operation_expired`** (`shared/refusal.ts`) becomes "Operation identifier expired: the time in operationId is more than 24 hours old. This request changed nothing, but an earlier one with the same operationId may have been applied." as `wording.md` now has it. The tests that pin the sentence change with it.
- **Files added to the scope for these two:** `shared/accessTokens.ts`, `shared/refusal.ts`, `server/objects/tokenOperations.ts`, `server-tests/token-operations.test.ts`, `server-tests/token-secrets.test.ts`, `server-tests/activity-secrets.test.ts`.
- **Models.** The implementer and the review subagents run on Opus 5.6 at extra high effort (the product owner, 2026-12-21). This replaces the line on models above.
- **The server tests.** Run the whole of `npm run test:server` at the default number of workers first. If it does not pass, say which tests failed, run them on their own, then run the whole with `--maxWorkers=6`, and report each result.

## Build record

Building on branch `claude/story-1-19-build-9-1f0fe4`, from `story/1.19` at `8a6945c` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run. Read first: the build record and the orchestrator's verdicts at the end of `8-operation-identifiers.md`; D-13, D-18, D-19 and "Rulings made during the builds" in `decisions.md`; "Activity (build 9)" and the `operation_expired` row of `wording.md`; both `AGENTS.md` files (the root's and `site-studio/`'s).

How the building session reads the points the spec leaves open:

- **The reply's `via`** (`shared/activity.ts`): null or a strict object `{ tokenId, tokenName }`, bounded (`tokenId` as the reply's other ids, `tokenName` at `ACCESS_TOKEN_NAME_BOUND`). `ACTIVITY_VIA_MAX` goes if nothing uses it. The log parses the stored text with that same schema, so whatever would fail the reply's check (not JSON, another shape, a field more, a name too long) is answered as null and the entry, with the rest of the page, is still shown. Nothing stored is changed. `viaText` stays the one writer; `append` is not changed.
- **Who:** " via agent ‹name›" is added in the shared words alone, for any entry whose `actor.via` is not null, an entry of an unknown kind included. The page draws the robot icon (`Robot` of `@phosphor-icons/react`, as the marks' icons are drawn, `aria-hidden`) in the Who cell for exactly those entries, and writes no words of its own. The cell's text is exactly `describeEntry`'s `who`.
- **The export:** its Who cell is the shared words; its Via cell `actor.via?.tokenName ?? ''`; both go through `csvCell` as today.
- **The read's filter:** the query's `agents` is the text `true` or absent; anything else (`false`, `1`, empty) is `invalid_input`, as the other filters' bad values are. (Corrected after the review: this line first said "given twice" too. The router keeps the last value of a repeated name, for every GET route, so it is judged by that value.) The handler hands it to the object, whose operation input takes `true` or nothing (`server/installation/Installation.ts`, outside the files in scope but needed: the filter must reach the log). The condition is `actor_via IS NOT NULL`, in the one function that builds the conditions, so it holds in all three scans of the person filter, with the cursor and with the dates. An entry with a stored `via` this version cannot read is still an agent's entry: the filter finds it, and it is shown without the agent.
- **The index:** partial, on `(at, id)` where `actor_via IS NOT NULL`, `CREATE INDEX IF NOT EXISTS` beside the others, so an installation that exists gets it at its next start. A test shows that the log made without it gets it, and, if the runtime allows `EXPLAIN QUERY PLAN`, that the filter alone uses it.
- **The page:** the checkbox "Agent actions only" stands after Kind and before From, in a `ui-field activity-field` wrapper, the input with `ui-choice ui-focus-ring` as in `SettingsPage.jsx`, its label a real `label`; the size, the touch target on a phone and the placement as `settings.css` has them for its checkboxes, in `activity.css` with theme tokens only. The form's state gains `agents: false`; `appliedFilters` answers `agents: true` only when it is ticked; `activityQuery` sends `agents=true`; Clear unticks it; it counts as a filter for the empty table's line; the export and Show older entries use the applied value, never the form's. The page filters nothing itself.
- **The words of the four kinds and of the actor `installation`** exist since builds 3 and 4: this build adds one table test of every reason and actor against `wording.md`, in `tests/activity-describe.test.mjs`, where it is not there yet, and changes a word only if it differs from `wording.md`.
- **The operation identifier:** `operationIdField` also refuses an identifier whose part after the dot contains `ACCESS_TOKEN_PREFIX`, anywhere in it, in that exact case. `operationIdTime` and `operationIdAge` stay readers of the time. No entered value is in the reply, nothing is stored, no log line is written. The comments on the form in `shared/accessTokens.ts` and the two named comments say it.
- **Browser tests:** `browser-tests/activity-agents.spec.mjs` is new and runs on the project's second sign-in server as `activity.spec.mjs` does. A token's own entries, created and revoked, are made for real through the routes (agent access turned on through the settings route, and put back as it was at the end, also after a failure); the reply that holds the token is read for the entry's id alone, and no expectation is given an object that holds it. Entries by an agent are given by `page.route`; the stand-in answers by the request's own query, so that the page is seen to ask and not to filter. Playwright keeps a trace of a failure, with replies in it: write its output only to the scratch folder and delete it afterwards.

Rules for this build: nothing made up as a password, code, key, token, hash or cookie is printed, also not by a failing check: compare with `includes` or a boolean, never with a matcher that prints the value, and never print a reply that may hold one. No Wrangler or Cloudflare call; no real email service. Commit and push nothing; in `_bmad-output/` change nothing; do not touch `site-studio/README.md`, `.claude/`, nor any file of the main checkout, `sprint-status.yaml` or `deferred-work.md`. Start no subagent. Stop only processes you started. Never two browser runs at once: both projects share their servers' ports. Nor a browser run beside a build. The other checks that do not depend on each other (`typecheck`, `npm test`, the server files concerned) are run at the same time, in one call, to save time; a failure seen only then is run again on its own before it is judged.

**Tests first, truly** (the product owner's explicit instruction): write the tests from the matrix, from the added rulings and from the readings above, and run them BEFORE writing any product code of this build. Where a file would not load or type-check, a stand-in with no finished rule may be used. Record, for each new or changed test, that it failed at the first run and why. A test that passed at the first run, or failed only for a missing function, is shown to test something: afterwards break the finished rule, one at a time, see the test fail for that reason, restore it, and record it. Each matrix row and each added ruling has a test that names it. Every change to an earlier test is reported with its reason. Correct every comment and file header the change makes untrue. A file outside "Files in scope" is changed only if it must be, minimally, and is reported with the reason. Report a contradiction or a gap instead of filling it; a question of security, access or visible wording that this file does not settle is not decided: build the rest and report the question. Keep the tests short and in the manner of the files beside them; comments in plain English, no names of real people.

**The implementer's checks**, with exact counts reported: `npm run typecheck`, `npm test`, `npm run build`, the server test files concerned (`npx vitest run --config server-tests/vitest.config.mjs <files>`), and the browser files `browser-tests/activity.spec.mjs` and `browser-tests/activity-agents.spec.mjs` in `chromium` and then `webkit-iphone` (`npx playwright test --config browser-tests/playwright.config.mjs --project=<name> <files with forward slashes> --output <a folder in the system's temp directory>`), after a build. The whole of `npm run test:server` is the building session's. Never the whole browser suite.

**Effort, corrected 2026-12-21:** the product owner changed "extra high" to "high" while this build ran. The implementer and every review subagent run on Opus 5.6 at high effort. A first implementer, started at extra high, was stopped before it had changed any file.

### Built 2026-12-21

- **Who wrote what**, as each subagent's transcript records it: one implementer (Opus 5.6, high effort) wrote the tests, the product code and the fixes after the review; an earlier one, at extra high, was stopped before it changed a file. The three reviewers (Blind Hunter, Edge Case Hunter, Verification Gap) each ran on Opus 5.6 at high effort. They read the code before the fixes; the building session read the fixes, wrote this record and the one change to `activity.spec.mjs`.
- **Tests first** (the implementer's record; no product code of this build was there). Unit: 12 failed: `via` refused as an object (6) or still taken as text (1); `agents` unknown, not applied or not sent (4); the Via cell without the token's name (1). Server: 11 failed: `via` answered as text (2); `agents` refused (3) or refused without naming it (1); no index (1); an identifier with a token taken (3); the old sentence (1). Browser, in Chromium: 4 of 4 failed, three because the page refused the object, one for want of the checkbox.
- **Passed at the first run:** the table of every kind, reason and actor against `wording.md`; its words and cases came with builds 3 and 4. Shown by a break: a revoked reason without a case.
- **Further breaks, each caught and restored.** Unit: an unknown kind without the agent; the token's id in Who; `via` not strict, or not bounded; `agents` as any text; no guard against formulas; an empty Via; `agents` not sent; an unticked box still a filter. Server: no condition; none in the person filter's third scan; the handler dropping `agents`; `via` not checked; no catch for a text that is not JSON; the operation taking `false`; unreadable entries left out; a whole index, or one not by time; `ssat_` refused only at the start, or in any case. Browser: Clear keeping the tick; Tab skipping the box; no size, no touch target; older entries or the export by the form's tick; a robot on every entry, or not hidden; `agents` not sent, or not counted as a filter; the page filtering its own rows.
- **From the review:** the phone's date fields failed at 40 pixels with their rule broken; the checkbox stood 46.6 pixels out of line beside Person's note before the fix, and is within 3 after it.
- **Not broken on purpose:** the two checks that the stored text of `via` stays as it was.
- **Matrix:** rows 1 to 4 have a test of their name in `server-tests/activity-agents.test.ts`, with the name's row also in `tests/activity-export.test.mjs` and the page's side in `browser-tests/activity-agents.spec.mjs`; row 5 in `tests/activity-describe.test.mjs`; row 6 in the browser file (four tests). The added rulings: `token-operations.test.ts` and `token-secrets.test.ts`.
- **Outside the files in scope:** `server/installation/Installation.ts` (the filter must reach the log); `server-tests/gate-input-and-via.test.ts` (it pinned `via` as text); `browser-tests/style-capture.spec.mjs` (five line numbers of the page, moved by the checkbox); `browser-tests/activity.spec.mjs` (one wait, below).
- **Earlier tests changed:** `gate-input-and-via`: the log's reply holds the object, and the stored text is checked beside it. `activity-export`: the fixture's `via` is an object, and its Who gains the agent. `token-operations`: the new sentence. `token-secrets`: a time followed by a whole token. `activity.spec.mjs`, "Refused date, nothing applied": it now waits until the page has moved focus to the table before it fills a date.
- **That last one, because it failed here:** on `webkit-iphone` the test failed 5 times in 39 on this build and not once in 30 on the starting commit. The cause is in the test, not in this build: after a read the page moves focus to the table, as designed, and a date that Playwright is filling at that moment gets the focus and loses it before its value is set. A probe made for this, and deleted, filled the field 150 times right after a read: one was lost on this build and one on the starting commit, with the same events (`focus`, `blur`, no `input`). With the wait, it passed 30 times in 30.
- **Choices to check:** the condition finds an entry whose `via` cannot be read, which is then shown without the agent; the checkbox's place uses the CSS unit `lh`, the app's first (an older browser would draw the box level with the labels); on a narrow desktop window where the checkbox takes a row of its own, an empty label's line stands above it; the new browser file keeps no trace, since one could hold the reply with the token.

**Checks** in `site-studio/`, run by the building session on the final code (Windows): `npm run typecheck` clean; `npm test` 1,514 passed; `npm run build` passed; `npm run test:server` whole, at the default number of workers: 113 files, 2,432 passed, 6 skipped (the gate-table tests in the production-routes project). `activity.spec.mjs` and `activity-agents.spec.mjs`: 44 passed in `chromium`; 41 passed and 3 skipped in `webkit-iphone` (tests written for Chromium alone); axe and `expectSharedClasses` pass on the page in both. After the server run only `activity.spec.mjs` changed. An earlier whole server run, before the review fixes and beside the three reviewers, had two failures, in `email-forgot` and `email-smtp-send`, both in the tests' email stand-in; the two files then passed on their own (72 tests).

**Not shown:** Linux and CI; Cloudflare; Tab reaching the checkbox in Safari, which passes over checkboxes unless a setting says otherwise; an entry made by an agent through a real route (none exists in Epic 1); an agent's filter on a large log. The fixes after the review had no second review.

## Review Triage Log

B: Blind Hunter (B1 to B9), E: Edge Case Hunter (E1 to E5), V: Verification Gap (V1, V2, and its other findings V3, V4), each in its own order. All 18 findings.

| Finding | Verdict | Route and evidence |
|---|---|---|
| B1: with a kind or a person, the filter uses that filter's index, not the new one, and may walk every entry of the kind or person | low | Rejected. True, but a person with a kind has the same cost today, and the walk ends at the log's own size. The spec asks for one partial index, for the filter alone; more indexes cost every entry written. Note 1 |
| B2, E1: a token written without `ssat_` passes the identifier's check and is stored, and two comments say it cannot be | medium | Patch, the comments. The rule is the ruling's own (`ssat_` in the part after the dot). Question 2 |
| B3: a token pasted as a token's name is accepted, kept in the log and now shown in Who and Via to every administrator | medium | Not patched: `accessTokenNameField` (build 3) takes it, 48 characters within 80. A rule of security the spec does not settle. Question 1 |
| B4: a `via` with one more field is answered as null though its name could be read, and its shape stands in two places | low | Rejected. No version writes another field, and a detail with a field more is treated as unknown in the same way (D-8). The writer's shape is without lengths, the reply's with, as for the actor's other fields |
| B5: an entry with an unreadable `via` looks like the person's own | low | Rejected: the spec says so in terms ("answered as null and the entry is still shown"), and the filter still finds it. No version writes such a text. Note 2 |
| B6: an account named "‹name› via agent ‹token›" reads as an agent's in Who; the robot icon is hidden from a screen reader | low | Not patched: the words and the hidden icon are the spec's. The filter and the export's Via column tell them apart. Question 3 |
| B7: the checkbox's sizes repeat the Settings page's | low | Rejected. Standing rule 17 leaves size, placement and layout to the screen's stylesheet; the look is `ui-choice` and `ui-focus-ring` |
| B8: the real-token browser test's clean-up can throw over the first error, and a token can stay if the reply's id cannot be read | low | Rejected. The token is on a test server made for the run, dies with it, and is refused once agent access is off again. The fix adds code for a failure of the failure path |
| B9: the keyboard test presses Tab once, and its title claims an order for both projects | low | Patch: one Tab more in Chromium, and the comment says what WebKit shows |
| E2: an unknown kind of actor with no name and a readable `via` reads " via agent X" | low | Rejected: no version writes it; an account always has a name. Other words would be new wording |
| E3: an empty token id or name in a stored `via` is taken as readable | low | Rejected: a name has 1 to 80 characters when it is made and an id is the server's own, so none is stored |
| E4: `append` takes a `via` longer than the reader does | low | Rejected: a name's 80 characters are at most 160 units, within 200, and ids are the server's own |
| E5: on a desktop, when Person shows a note, the checkbox drops level with the note | low | Patch: `activity.css`, with a check in Chromium. The note about a capped list is permanent on a large installation |
| V1: "given twice" is tested with a text the router never makes, and at the route the last value counts | low | Patch: the case is removed, and the build record's line corrected above. The same holds for every other filter; the spec itself does not speak of it |
| V2: the date fields' height on a phone is not checked after their CSS rule changed | medium | Patch: 44 pixels expected of From and To in the phone test |
| V3: the route's summary does not name the new filter, and a test pins it | low | Not patched: visible wording with no text in `wording.md`. Question 4 |
| V4: five line numbers in `style-capture.spec.mjs` point to moved lines of the page | low | Patch: the numbers. The file is outside the scope; this change made them untrue |

**Questions for the product owner:**

1. **Security.** A person can paste an access token into the Name box when making another: 48 characters of allowed letters. The name is kept in the log for good and, with this build, stands in Who and in the export for every administrator. Should a name that contains `ssat_` be refused, as the identifier now is? Recommended: yes, in build 10 with the Create panel, where the sentence for a refused name also needs to say it.
2. **Security.** An agent's token written into an operation identifier without its `ssat_` is not recognised and is stored for a day or longer. Recommended: accept it as a known limit. An agent copies the whole token, and the comments now say what the check does.
3. **Wording and accessibility.** A person can name their account "Dana via agent Claude", and Who then reads like an agent's entry; the robot icon is hidden from screen readers. Recommended: accept it. Only their own entries are affected, and the filter and the export's Via column tell the two apart.
4. **Wording.** The API's summary of the `activity` route says "filtered by person, kind and time". Recommended: "filtered by person, kind, agent actions and time", with the test that pins it.

**Notes for the orchestrator:**

1. The filter with a kind or a person uses that filter's own index, so on a very large log it walks that kind's or person's entries. One partial index is what the spec asks for.
2. A `via` with a field this version does not know is answered as null. If a later version adds one and the installation is rolled back, those entries read as the person's own until it is updated again.
3. Every GET route takes the last value of a query parameter given twice; the new filter does as the others.
4. Other tests of `activity.spec.mjs` that fill a date right after a read could meet the same race; only the one that failed was changed.
5. `sprint-status.yaml`, `deferred-work.md` and Jira were not touched.

## The orchestrator's verdicts (2026-12-21)

Merged into `story/1.19` from `2de1b0c`; the merged tree differs from the session's only in `decisions.md` (the correction of the effort to high, made after the session's worktree was cut). Read: the report, and the changes to the shared files, the server files, `ActivityPage.jsx`, the page's client, rules and export, and the one wait in `activity.spec.mjs`. The tests and the stylesheet were taken from the report, not read line by line. The session's checks were not rerun.

- **Models.** Opus 5.6 at high effort for the implementer and the three reviewers, as instructed. A first implementer at extra high was stopped before it changed a file. Accepted.
- **Tests first.** Kept, by the implementer's record. Accepted.
- **The server tests.** The whole suite passed at the default number of workers on the final code but for the one wait added afterwards to a browser test. An earlier run, beside the reviewers, had two failures in the email tests, which passed on their own: the machine's load again.
- **The wait in `activity.spec.mjs`.** Accepted: the race is in the test, shown on the starting commit too. Note 4 (other tests that fill a date right after a read) goes to `deferred-work.md` when the story is done.
- **Files outside the scope** (`Installation.ts`, `gate-input-and-via.test.ts`, `style-capture.spec.mjs`, `activity.spec.mjs`). Accepted, each for the reason given.
- **Choices to check.** Accepted: an unreadable `via` is found by the filter and shown without the agent; the CSS unit `lh`; the empty label's line above the checkbox on a narrow desktop window; no trace kept by the new browser file.
- **Questions 1 to 4.** Open with the product owner: 1 and 2 security, 3 and 4 wording.
- **Notes 1 to 3.** Accepted as they stand. Note 2 (a rolled-back version reads a later version's `via` as none) joins the story 8.7 notes for `deferred-work.md`.
- **Findings rejected (B1, B4, B5, B7, B8, E2, E3, E4).** Accepted as the session answered them.