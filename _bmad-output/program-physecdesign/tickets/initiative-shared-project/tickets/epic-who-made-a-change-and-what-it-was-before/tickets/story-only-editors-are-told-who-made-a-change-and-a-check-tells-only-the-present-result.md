---
title: "Only Editors are told who made a change, and a check tells only the present"
ticket: 1
status: done
interactive: false
review: "medium"
baseline_revision: "6d8476423dd18fbc226e4bbf5f3ab8c0f2f1dd8e"
---

# Only Editors are told who made a change, and a check tells only the present: result

Paths are under `site-studio/`. The server names who made a change to a signed-in Editor, and to the person who made it; to a Viewer's page and to every access token it names nobody, also beside each entered text. A check answers only what is still so. The page says "someone else" and takes the parts of a long answer in together.

## What is where

- `server/project-room/asTold.ts`: what is withheld, for every reply of a room. `ProjectRoom.ts` (`admittedOp`) puts each operation's answer through it, and the items of an `item_changed` refusal. The store keeps everything.
- `server/project-room/projectItems.ts` (`news`): of each logged operation, what is still so, asked by version in the synchronous step that read the log. `ProjectRoom.ts` answers the number of the last operation looked at.
- `server/project-room/savedItems.ts` and `projectItems.ts` (`rename`): a text that a token sends just as stored keeps its source and reference.
- `shared/enteredText.ts`, `shared/projectItems.ts`: `ref` and `by` may be null. `shared/routes.ts`: the three summaries.
- `src/projects/newsChecks.js`: the parts are kept until the last has come, with a second table at the head of the module. `ProjectPage.jsx`: a part that more follow brings the role alone.
- `src/projects/projectChanges.js`: the maker of a change that is withheld. `src/sync/intake.js`: devices third (`latestOf`); the table of `judge` is as it was.

## Requirements

| ID | Verdict | Evidence |
| --- | --- | --- |
| E27-REQ-01, 07 | met | `project-news-told.test.ts`: an Editor, an administrator who is no member and one whose membership is Viewer |
| E27-REQ-02 to 06, INV-1 | met | the same file: the raw text of the reading, the projects list, a check from every number, a save, its repeat and an `item_changed` refusal, to a Viewer, a Viewer's and an Editor's read-only token and an Editor's read-and-draft token; the list of project routes is taken from the declarations |
| E27-REQ-08 | met | Editor, Viewer, Editor between checks |
| E27-REQ-09, 10, INV-4 | met | `project-news-told.spec.mjs`, 1280 and 375; `colleague-lines.test.mjs` |
| E27-REQ-11 | met | browser: a line with a name as the role goes, one with "someone else" as it comes back |
| E27-REQ-12 to 14, INV-2 | met | `project-news-present.test.ts`: every kind, each value written once, asked from every number; 40 rooms of random operations in parts |
| E27-REQ-15, 16 | met | 250 operations in three answers that reach 100, 200 and 250; an operation of over 1 MB of which nothing is left |
| E27-REQ-17, 18 | met | `news-checks.test.mjs`, each cell of the new table and the random runs; browser: three parts, one empty, nothing shown before the last |
| E27-REQ-19 | met | `intake.test.mjs`; the browser test of the parts |
| E27-REQ-20 | met | the log and the store are the same after checks from every number |
| E27-REQ-21 | met | every text of every kind sent back by a token; one changed; one with its source refused |
| E27-REQ-22 | met | `README.md` and the route summaries, read; no test of their words |
| E27-REQ-23 | met | manual chapters 5, 7 and 9, `COVERAGE.md`, the PDF rebuilt |
| INV-3 | met, but for the order of a list | the random runs of two pages and an agent, the parts taken in together; see ruling 4 |

The planning documents have the sentences the ticket names, dated 2026-12-31: PRD FR-68, 73, 74; UX 8.5, 17.1, 18.4; architecture AD-6, AD-7, "Checking access" and AD-22.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-31)

1. The parts read before a role goes are taken in with the names they were read with: they were told to an Editor. Cost if wrong: a name shown once to a person who has just become a Viewer.
2. A part that says there are more without reaching a higher number is taken as the last, so that it is not asked for without end. The server sends none.
3. Where taking in fails, the parts are kept and the last is asked for again, as the ticket's verification has it. A kept part that could never be taken in would bring the "cannot be loaded" line until a reload.
4. A list can be in another order on a page that caught up than at a new opening, as an item's addition is not told once it was changed since. Accepted limit 5 of story 2.27; the product owner should hear of it. Cost if wrong: the check has to send each item's place, a change of the reply.
5. An own addition without an answer that a colleague changed since is shown as the colleague left it and not listed, as before this story (`judge`); one deleted since is listed as saved and deleted. The ticket's case reads as if the first were listed too; the table of `judge` must not change.
6. In the random runs of two pages (`news-runs.ts`), a part is now held until the last, so what each half of the seeds meets shifted. "not known, in use: changed" is asked for 5 times per half in place of 20, and "edited: deleted -> wait" no longer of each half (one half meets it 12 times, the other not once). `intake.test.mjs` has that cell.

## Rows a part costs

Written beside E04-REQ-42 in `cloudflare-limits.md`: with nothing new the room reads 5 rows as before; with one operation 5; a part of 67 operations that name 6,700 items reads 6,770 rows and writes none.

## Tests run (Chromium; type check clean)

- Unit tests (`npm test`): 2,252 passed. `npm run test:sites`: 4 passed.
- Server, 39 files (every `project-*`, both `put-back*`, `token-operations`, `token-routes`, and the route sweeps `route-classes`, `gate-routes`, `gate-input-and-via`, `signin-declarations`, `two-step-everyone`, since `shared/` changed): 784 passed, 6 skipped. The rest of the server suite is CI's.
- Browser, because they open a shared project and read its changes, its role or its unsaved edits: `project-news-told` (new, 5 passed); `project-news`, `project-news-changes`, `others-while-editing`, `access-lost` (104 passed); `put-back`, `unsaved-list`, `copying`, `project-changes`, `project-devices`, `project-drawing`, `project-drawn`, `shared-project`, `project-walls`, `save-state` (146 passed and 2 failed, then `copying` and `shared-project` 22 passed after the fix).
  - `shared-project` expected a Viewer's reading to hold the same references as an Editor's.
  - `copying` expected a colleague's name on a page that is by then a Viewer's, and left to timing whether the name came before the role went. It now waits for the name first.
- With `CHECK_EVERY_MS` at 150 (TESTING.md): `project-news-told`, `copying` and `shared-project` passed; the source was restored.

## Faults put in

| Fault | Seen by |
| --- | --- |
| the items of a refusal not withheld | `project-news-told` |
| a token told its owner's own changes | `project-news-told` |
| the version not asked | `project-news-present`, all 5 |
| the number of the last operation sent | `project-news-present`, 250 operations and the 1 MB operation |
| an unchanged text of a token rewritten | `project-news-told`, sent back |
| parts not joined | `news-checks` (11), browser |
| parts dropped when taking in fails | `news-checks` |
| devices not taken in third | `intake` |
| the withheld maker passed on as null, and parts not joined | all 5 browser tests |

## The ticket's extra check: ten minutes with an Editor, a Viewer and a token (2026-12-31)

A temporary browser test against the locally run build, not kept. The Viewer's page was open in a browser with a wall selected; the Editor changed, added, removed and renamed through the API about every 2 seconds; a read-and-draft token of a third person read the check, the reading and the projects list and saved walls.

- 281 turns in 10.1 minutes. 249 replies to the Viewer's browser, 187 of them checks with operations, and 393 to the token: none held the Editor's name or account ID. The line "someone else" stood in 246 turns, and the Editor's name never in the properties.
- Then the Viewer's page was hidden, the token made 150 changes, and the page was shown: it took two parts, and showed the same 48 walls with the same heights and the same floor name as the store and as a new opening. The order differed in one place: "Hidden 2" stood before "Hidden renamed" (ruling 4). No reply held the Editor's name or account ID.

## Review

The build's review step was made by the building agent itself, inline and not by fresh reviewers: it could start no subagent. It found no further fault.

The separate `bmad-code-review` of the whole story was made on 2026-12-31 by a fresh agent, at high depth, on `7ae9b2b..7d4fc9c`: no high or medium finding, three low ones.

- The ticket's first question, whether a Viewer or a token still finds who made a change: no reply found. 1,116 requests over every declared route but sign-out, as a Viewer, a Viewer's read token and an Editor's read-and-draft token, with valid, stale, repeated and malformed input: no hit in bodies, error texts or headers.
- The second, whether a page can lack an item or show an earlier state: no order of events found, but for a fault of the page while it draws (first finding). 1,000 seeds with the real `newsChecks.js` and parts of 3 operations ended as the store has it.
- Findings, both of the first in code from before this story: an item missing after such a fault, and an edit refused for room that does not go by itself (`deferred-work.md`, owner story 2.5; the comment in `newsChecks.js` corrected); accepted limit 5 now says where the order can be seen.
- The rulings above were found sound, and the changed thresholds of `news-runs.ts` no real loss of coverage.

## The orchestrator's walk (2026-12-31, Chromium, the locally run build)

Two browsers at one project and a read-and-draft token. The Editor read the colleague's name; as a Viewer, "someone else", and none of the replies captured held the name or account ID. The token was told no maker, and of a wall changed twice only its present state. A wall that the token saved came to the open Editor's page with the agent's name.

## CI

- `29bc26c`: 13 of 14 browser groups passed, WebKit's all. Chromium's second failed once, in `another-account.spec.mjs` "The second account signs out without a warning": the test opened the account menu in the header of the page that opens a project, and the project came, with a header of its own, before it pressed "Sign out". Older than this story and in code that it does not touch; seen again by holding the project's reading until the menu was open. The test, and one in `put-back.spec.mjs` with the same steps, now wait for the workspace.

## Not verified

- WebKit, the whole browser suite and the whole server suite: CI's.
- A page left open from the build before against this server (accepted limit 4): not tried.
- Nothing was deployed to Cloudflare or tried on a self-hosted server. No telephone was used.
- The rebuilt PDF was not looked through page by page (77 pages and the same fonts as before).
