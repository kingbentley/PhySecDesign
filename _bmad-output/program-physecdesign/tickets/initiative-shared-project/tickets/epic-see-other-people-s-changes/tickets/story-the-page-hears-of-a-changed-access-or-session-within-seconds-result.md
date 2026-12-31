---
title: "The page hears of a changed access or session within seconds"
ticket: 1
status: done
interactive: false
review: "high"
review_model: "opus"
baseline_revision: "c2111cc"
---

# The page hears of a changed access or session within seconds: result

Paths are under `site-studio/`. An open shared project now asks every 3 seconds what has changed, and shows a changed role, a removal or an ended session by itself. The changed items are not yet shown (story 2). The separate review was made and its findings are fixed (see "Separate review"). Those fixes change how the page keeps state, so they are to be reviewed again (`AGENTS.md`); another reviewer does that while story 2 is built.

## What is where

- `server`: route `projectNews`, `GET /api/v1/project/news?id=…&since=…` (`shared/routes.ts`, `shared/projectItems.ts`); `ChangeLog.after` and `latest`; `ProjectItems.news`; `readNews` in `ProjectRoom.ts`. The reading answers `accountId` and `sequence`. A deactivation's `access_changed` names its account (`gate.ts`, `refusal.ts`).
- `src/projects/newsChecks.js`: when a check is sent and what its answer counts for, without React, with the table of its states at its head.
- `src/projects/projectsClient.js`: `readNews`, `newsOutcome`; `readProjectFor` is one request, and reads the session only after "not found".
- `src/projects/ProjectPage.jsx`: makes the checks, has one shared reading, and holds the role. `record.project` is the opening's reading and is never replaced.
- `src/App.jsx`: the queue is resumed as the person is back (`backTimes`), at no reading or check; a check has it look again for marked edits (`onChecked`); the one line of being kept up to date (`keptUpToDateLine`).
- `src/sync/connection.js`: `noteCheckAnswered`.
- `browser-tests/another-account.spec.mjs`: `lateSignOut` returns only once the request has reached its wait (left from the pull request of story 2.3; c2111cc).

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E04-REQ-01 to 03 | met | `tests/news-checks.test.mjs`, "when a check is sent"; random runs |
| E04-REQ-04 | met | `server-tests/project-news.test.ts`, "what a check answers": order, maker, agent, deletion with its version, 100 changes, refusals, no store written |
| E04-REQ-05 | met | unit: each silence, one out, late; browser: hidden, ended, sign-out under way |
| E04-REQ-06 | met | server: 250 operations in three parts, one larger than 1 MB alone, entries added between parts |
| E04-REQ-07 | met | server: 50 checks leave `last_used_at`; `not_signed_in` at exactly the idle limit after sign-in, by a moved clock |
| E04-REQ-08 | met | server: reading, check, save and use of a deactivated account name it; browser: no tab channel, another account; one request for a reading |
| E04-REQ-09 | met | `project-news.spec.mjs`, 1280 and 375 wide |
| E04-REQ-10 | met | browser with a moved clock; unit |
| E04-REQ-11 | met, but see ruling 2 | browser: signed out by an administrator; deactivated with an edit unsaved; a deactivation heard and then not so |
| E04-REQ-12 | met | unit: the waits and the 10 seconds; `connection.spec.mjs`, Editor and Viewer |
| E04-REQ-13 | met | browser: a refused edit, ten checks, no other request; `access-lost.spec.mjs` |
| E04-REQ-14 | met | unit and browser |

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-30)

1. The check moves its number on to what each answer it takes reached. The ticket says that the page keeps the number of its opening; with that, "ask for the next at once" (E04-REQ-06) would ask for the same part without end. Story 2 takes the operations in at that step (`deferred-work.md`). Cost if wrong: small.
2. A page on which nothing was done goes to the sign-in page, not to the session-ended dialog, when a check finds the session ended. This is story 1.6's ruling 3, which "the dialog of an ended session" keeps.
3. An answered check is a connection, but the line of no connection stays while a request that the page repeats is still unanswered. Without this the line came and went every 3 seconds while saves alone failed (found by `connection.spec.mjs`).
4. A check without an answer ends a row of answers that cannot be read; "no such project" takes that line away, as it is a readable answer. A deactivation and news that name no account count as another account's; an `access_changed` naming nobody is an ended session, without the list.
5. One line at a time, in this order: no connection (Editor, or with entries), no access, no connection (Viewer), cannot be loaded.
6. An operation's `changed` is `{ buildings, floors, items }`, as a change's reply has them.
7. A check that is out as the page is covered, or signs out, is abandoned and asked anew: its answer may be of before a sign-in. So is one out as a save is refused for access.
8. After "session ended", "deactivated" or "another account", no check is made until the page has read its session.
9. A save refused `access_changed` that names another account is taken as `account_changed`.

Commits end with `Co-Authored-By: Claude Sonnet 5.6`, the model that wrote them, where the orchestrator's brief named another.

## Older tests changed, each for behaviour that the ticket changes

- A check now tells the page before the older way does: `withoutChecks` in `save-settles` (a role lost while a deletion has no answer), `save-state` and `unsaved-list` and `leaving` (made-up refusals), `project-data` (write-back).
- `access-lost`: a deactivation's dialog comes by itself; a return sends a check and no reading of the project.
- `connection`: a Viewer without a network reads a line. `another-account`: a reading names its account. `shared-project`, `project-test-helpers` (mocked reading and checks).
- Server: the route lists, the room's operations, the reading's two new fields, the refusal's account.

## Tests run (Chromium; type check clean)

- Unit: `npm test`, 2,173 passed. Random runs of the check's table: 2,000 runs, at least: news 800, late answers 500, barred 1,000, session reads 500, lines of four 20, gone 200.
- Server: `project-news` (7), the route sweeps of `TESTING.md`, `project-room`, `project-store`, `project-save-*`, `put-back`, `project-changes*`, `project-change-log`, `project-routes`, `project-kept-random`, `gate`, `account-deactivation`, `account-store`, `membership-store`, `setup-store`, `session-use-routes`, `invitation-routes`, `two-step-routes`, `call-retry`: all passed.
- Browser, a few files at a time, all passed but the two below: `project-news` (10), `access-lost`, `session-in-place`, `another-account`, `save-settles`, `connection`, `project-page`, `project-data`, `session-use`, `view-only`, `shared-project`, `signin`, `pending-input`, `projects`, `unsaved-list`, `save-state`, `leaving`, `dialog-keys`, `put-back`, `kept-offer`, `project-walls`, `project-devices`, `project-drawn`, `project-drawing`, `project-changes`, `project-capacity`, `project-members`, `projects-standard-create`, `copying`, `device-labels`, `may-have-been-saved`, `every-control`, `two-step-required`, `membership`, `account-state`. A file fixed after a failure was run again (whole, or its changed tests).
- Failing also on c2111cc, built and run: `pending-input` "Criterion 14, another tab…" and `two-step-required` "Dialogs not loaded (D-6)…" (`deferred-work.md`).

## Faults put in (each made a test fail)

- Table: a check sent while silent; no abandoning as barred; a late answer taken; another account's answer taken; the row of unusable answers not ended; no check after a long wait; a check sent while the session is read.
- Server: the check recording use.
- Browser: "Save again" run at each check; another account's deactivation taken for the page's.
- Not caught: removing `out ||` from `check`; no path reaches `check` with one out, so it is a second line of defence only.

## Separate review

Made by `bmad-code-review` at high depth on `opus` (c2111cc^..2091660): 1 decision, 6 patches, no high-severity finding. **Its method was incomplete:** the reviewer could not start subagents, so one agent did the six lenses, the triage and the gap sweep one after another. All seven findings are fixed. CodeRabbit's five findings on pull request 61 went into the same round.

| Finding | What became of it | Test that fails without it |
| --- | --- | --- |
| F1 "deactivated" never taken back | Fixed. One fact: what the server said last of this page's session (`heard` in `ProjectPage.jsx`). Any answer to a check or a reading for this account sets or takes it back, and the session-ended dialog asks once more as it opens. | `project-news.spec.mjs`, "A check said deactivated and the person is not", both |
| F2 a whole reading at every check | Fixed. `lookAgain` waits 2, 5, 15 and then 30 seconds since the last reading that failed; a return to the page (shown, focus, network) ends the wait. `save-settles` runs that case with checks on again: 11 readings over 10 checks without the fix, at most 4 with it. | `save-settles.spec.mjs`, "made a Viewer ... cannot be read"; `project-save-access.test.ts`, "asked for again by a check only after" |
| F3 an older reading or look replaces a newer role | Fixed, both ways round. A reading or a look that was sent before the role was said again says nothing of it. Counted apart from "deactivated", as a refused save says the role alone. | `project-news.spec.mjs`, "overtaken by a check that says Viewer" and "A stale reading that says Viewer" (with a drawing begun); `project-save-access.test.ts`, "heard the role past" |
| F4 a slow part asked for without end; size in characters | Fixed. 10 seconds until the reply begins, then 60 for the body; the page is connected while it arrives. The server counts bytes. Added to the table of `newsChecks.js` as "reply begins". | `news-checks.test.mjs`; `project-news.spec.mjs`, "takes longer than 10 seconds"; `project-news.test.ts`, "counted in bytes" |
| F5 "not found" for another account taken as own | Fixed by option (a): `project_not_found` names the account on the reading and the check, to a session only. The page then reads no session after it. | `project-news.test.ts`, "who may not read"; `project-page-client.test.mjs` |
| F6 two connections held by no browser test | Fixed: two tests. | `project-news.spec.mjs`, "Under the set-up dialog", "A check that is out as a save is refused" |
| F7 tests that depend on the machine's speed | Fixed: each waits for the check's answer with no time of its own. The 5 seconds are story 4's measurement. | none needed |
| CI, `two-step-everyone` "Exact set" | `projectNews` added to its hand list, and the file to the route sweeps of `TESTING.md`. | itself |

CodeRabbit:

| Finding | What became of it |
| --- | --- |
| `newsChecks.js` drops the deadline of a request still out | Valid. A check aborts its request as it ends. `news-checks.test.mjs`, "abandons it". |
| `ProjectPage.jsx`: a delayed reading replaces a newer role and clears a drawing | Valid, as F3. The test with a drawing begun was added. |
| E04-REQ-42 row: 5 seconds from typing cannot hold | Valid. The row of story 4's ticket now measures from the save's answer and records the time from typing beside it. |
| `accepted-limits.md`: Story 2.3 counts 27 | Valid: 25. |
| `minimalInputs` lacks `projectNews` (outside the diff) | Valid, the CI failure above. |

The two browser tests listed as failing before this story:

- `pending-input` "Criterion 14, another tab": the test read a reply's body after the page had reloaded. It now reads it before the page is given the reply. 21 of 21 pass.
- `two-step-required` "Dialogs not loaded (D-6)": passes with the unmodified headless shell that the cloud image also holds (`/opt/pw-browsers/headless_shell_as_downloaded`), and fails with the image's modified one, which asks for the chunk 4 times where the test expects 2. Which modification does it is not known. Nothing was changed; CI passed it on 334e065.

## Tests run for these fixes (Chromium; type check clean)

- Unit: `npm test`, 2,179 passed.
- Server: `project-news`, `two-step-everyone`, the route sweeps, `gate`, `token-gate`, `project-routes`, `project-store`, `project-room`, `account-deactivation`, `access-tokens-store` (412 passed, 6 skipped); the `project-save-*`, `project-changes-client` and `project-kept-random` files. Older tests changed for the new wait after a failed look: `project-save-access`, `-queue`, `-settles`.
- Browser: `project-news`, `connection` (34), `pending-input` (21); `access-lost` with `project-news` (54); `session-in-place`, `connection`, `another-account`, `project-page`, `project-data`, `put-back`, `kept-offer`, `save-state`, `unsaved-list`, `leaving`, `view-only`, `shared-project`, `session-use`, `save-settles` (339). All passed. The last two runs were made before the abort of CodeRabbit's first finding, which changes `newsChecks.js` alone; `project-news`, `connection` and the unit tests ran after it.
- Each fix of F1 to F4 was taken out and its test seen to fail; F5 and the byte count likewise on the server.

## Rulings of the fixes (Claude, accepted on the product owner's instruction, 2026-12-30)

10. "Deactivated" holds from the answer that says so until any answer for this account says otherwise; the dialog asks again as it opens, so that an old word is not shown as a new one.
11. A reading or a look is overtaken by any answer taken after it was sent, also one that says the same. The next check corrects a case where the older answer arrived later.
12. The 60 seconds of F4 count from when the reply begins, in all, and do not start again with each piece.
13. "Project not found" that names the account needs no reading of the session. The epic's note that one is made holds only for a refusal that names nobody.

## Not verified

- WebKit; the whole browser suite; `style-capture` and the administration files, which open no project's workspace.
- Self-hosted and Cloudflare runs; rows and cost of a check (story 4).
- A walk through the app by hand; a screen reader.

## Second review (of the fixes, ba3a1d3)

Made by `bmad-code-review` at low depth (2091660..ba3a1d3): 0 decision, 2 patches, 4 rejected. **Its method was incomplete:** one agent did both passes, with no separate reviewer, and ran no browser test. Both findings are fixed.

| Finding | What became of it | Test that fails without it |
| --- | --- | --- |
| G1 (medium), opened by F1's fix: a deactivated person's list of unsaved edits went for good after a sign-out in another tab | Not patched: the mechanism is made smaller. "Deactivated" belongs to the session-ended dialog alone (`src/projects/whyEnded.js`, with the table of its states). It is unknown as the dialog opens, set by a reading under it that names this account, kept until the dialog closes, and gone with it. A check's answer no longer feeds it; the second counter and the clearing in `ProjectPage.jsx` are gone. | `access-lost.spec.mjs`, "then another tab signs out" (a real sign-out request, the list shown first); `tests/why-ended.test.mjs` |
| G2 (low): the network back waited up to 60 seconds for a body that had stalled | Fixed: on "online" alone, a check whose reply has begun is dropped and asked anew. Added to the head of `newsChecks.js`. | `news-checks.test.mjs`, "the network back drops a check" |

Rulings (Claude, accepted on the product owner's instruction, 2026-12-30):

14. "Deactivated" belongs to the session-ended dialog, as in the table of `whyEnded.js`. This takes the place of ruling 10. With no unsaved edit the page does not ask, so the dialog does not say "deactivated", as before story 1. A check that says deactivated still takes the role: the page is view only under the dialog.

Tests run for these fixes (Chromium; type check clean): `npm test`, 2,182 passed; browser `access-lost` with `project-news` (55 passed). F1's tests (`project-news.spec.mjs`, "A check said deactivated and the person is not", both) pass. Each fix was taken out and its test seen to fail.

These fixes change how the page keeps state, so they are to be reviewed again (`AGENTS.md`).
