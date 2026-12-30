---
title: "The page hears of a changed access or session within seconds"
ticket: 1
status: in-review
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "c2111cc"
---

# The page hears of a changed access or session within seconds: result

Paths are under `site-studio/`. An open shared project now asks every 3 seconds what has changed, and shows a changed role, a removal or an ended session by itself. The changed items are not yet shown (story 2). **The separate review this story asks for has not been made** (see Review), so it is not done.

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
| E04-REQ-11 | met, but see ruling 2 | browser: signed out by an administrator; deactivated with an edit unsaved |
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

## Review

Requested: a separate `bmad-code-review` by a fresh agent on `opus` (the ticket's Notes; `AGENTS.md`). **Not made:** the builder ran without a tool to start another agent. The builder's own reading does not count. The orchestrator has to have it made, and its findings fixed, before the story is done; fixes that change how the page keeps state are reviewed again.

## Not verified

- WebKit; the whole browser suite; `style-capture` and the administration files, which open no project's workspace.
- Self-hosted and Cloudflare runs; rows and cost of a check (story 4).
- A walk through the app by hand; a screen reader.
