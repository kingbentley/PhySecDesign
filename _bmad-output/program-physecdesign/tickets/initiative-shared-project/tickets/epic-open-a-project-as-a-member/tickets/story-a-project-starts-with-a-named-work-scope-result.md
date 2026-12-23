---
title: "A project starts with a named work scope"
ticket: "SCRUM-414"
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "5b7e3e0b9d70b40778ab8f372c3053426864a850"
---

# A project starts with a named work scope: result

Paths are under `site-studio/`. Development installations made before this change must be re-created: the `projects` table has new required columns and there is no conversion (epic Notes, data format 1).

## Verification & AC Proof

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01 | `src/projects/CreateProjectForm.jsx:155`, `src/projects/projectsClient.js:44` | `browser-tests/projects.spec.mjs:460`; `admin-projects.spec.mjs:372` (Administration's form); `projects-standard-create.spec.mjs:146` (allowed standard user) | Pass, chromium and webkit-iphone |
| E01-REQ-02 | `server/installation/projectStore.ts:233` (one insert) | `server-tests/project-store.test.ts:161`, `project-routes.test.ts:146` | Pass |
| E01-REQ-03 | `server/installation/projectStore.ts:233` | `server-tests/project-store.test.ts:161` and `:219` (creator renamed later), `project-creation-setting.test.ts:159` (standard user) | Pass |
| E01-REQ-04 | `shared/projects.ts:39`, `shared/routes.ts` `projectCreateInput`, `src/projects/CreateProjectForm.jsx:155` | `server-tests/project-routes.test.ts:153` (0, 1, 80, 81, spaces only, a character outside the basic plane; no project made); `browser-tests/projects.spec.mjs:460`; both other form tests above | Pass |
| E01-REQ-05 | `server/installation/projectStore.ts:154`, `src/projects/ProjectsPage.jsx:290` | `server-tests/projects-overview.test.ts:193`; `browser-tests/projects.spec.mjs:724` | Pass |
| E01-REQ-06 | `src/admin/ProjectsAdmin.jsx:309` | `server-tests/projects-overview.test.ts:193` (two projects, different scopes, the same values in both lists); `browser-tests/admin-projects.spec.mjs:408` | Pass |
| E01-REQ-07 | `server/installation/projectStore.ts:233` | `server-tests/projects-overview.test.ts:193`, `project-store.test.ts:161` | Pass |
| E01-REQ-08 | `server/installation/projectStore.ts:177`, `src/projects/ProjectsPage.jsx:296`, `src/admin/InvitePanel.jsx` | `server-tests/projects-overview.test.ts:193` (2,001 and 2,000, administrator and member) and `:262` (access tokens); `browser-tests/projects.spec.mjs:505` and `:546`; `users-invite.spec.mjs:229` | Pass |
| INV-1 | `server/installation/projectStore.ts:246` (gate decides in the same transaction; the scope's starter is the gate's actor) | `server-tests/project-store.test.ts:277`, `:285`, `:304`; `token-gate.test.ts`; `two-step-everyone.test.ts` | Pass |
| INV-4 | Unchanged router check | `server-tests/project-routes.test.ts` (own origin and app header) | Pass |

Commands, run in `site-studio/`:

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm test` | 1697 pass, 0 fail |
| `npm run build` | exit 0 |
| `npm run test:sites` | 4 pass, 0 fail (before the review fixes) |
| `npx vitest run --config server-tests/vitest.config.mjs` | 2455 passed, 6 skipped, 1 failed (a fixture in `two-step-everyone.test.ts` without `scopeName`); fixed, and that file rerun: 33 passed. No server or shared code changed afterwards |
| Playwright, chromium and webkit-iphone: `projects`, `admin-projects`, `projects-standard-create`, `project-page` | 138 passed (before the review fixes) |
| The same, after the review fixes: `users-invite`, `two-step-required`, `activity`, `membership`, `account-state` | 220 passed, 2 skipped (Chromium-only tests) |
| The same, `projects.spec.mjs` with `-g "Long list\|first work scope"` | 4 passed |
| Style capture, chromium | States 01 to 20 passed, then state 21 failed; states 12, 34 and 43 passed when run alone. State 45's masking counts matched when run alone, but that partial run ended in the file's own end-of-run check, which needs every state |

Not run by this build: `two-step-everyone.spec.mjs`, `project-members.spec.mjs` and `signin.spec.mjs`. The orchestrator ran all three on commit `6d583a46`, in chromium and webkit-iphone; 192 passed, none failed.

After review round 2:

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test` | 1697 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs projects-overview` | 15 passed |
| Playwright, chromium and webkit-iphone: `projects`, `admin-projects`, `administration`, `users-links`, `user-detail-security`, `settings` | 250 passed, 0 failed |

NOT VERIFIED: the whole browser suite (it runs in CI); the self-hosted smoke run in Docker (its reply check has unit tests); style-capture states 21 to 47 other than 34, 43 and 45. State 21 fails because `.settings-key-state` matches two elements in Settings; this story does not change that screen or that locator.

## Rulings

- Ruling: the API field is `scopeName` and is required on `POST /api/v1/projects` - a silent default would hide a caller that forgot it - callers written before this change get `invalid_input`.
- Ruling: a scope name follows the project-name rule for characters (no control characters, something visible), with 80 as its limit - one rule for both names - a name of only invisible characters is refused, which the story does not say.
- Ruling: the installation holds the active scope as columns of the `projects` row, with a random `scope_id` for the project's own store to reuse - one insert cannot leave a project without its scope - a later story that lists past scopes reads them from the project's store.
- Ruling: `scope_id` is stored and not answered by any route - no screen needs it yet - a later story adds it to a reply.
- Ruling: `in_progress` is the only state defined - the story that closes a scope adds the others - a small schema change then.
- Ruling: the 2,000 limit applies to everyone's list, tokens included, and the reply gains `projectsTruncated` - the same rule as Administration's table - a strict client must accept the new field.
- Ruling: a project created past the limit gets no row and focus goes to the status line - Administration's table does this already - none known.
- Ruling: the scope and its state are plain text, not a chip - the epic's wording is one line - a style change later.
- Ruling: the Administration columns are Name, Work scope, Members, Last activity, Created - the scope sits beside the name it belongs to - column order only.
- Ruling: the invite panel says "Only the first 2,000 projects, by name, can be chosen." when the list was cut - it reads the same list, and "can be chosen" is the members page's wording - wording only.

## Review

### Round 1

Level medium: one fresh reviewer, asked for on `opus` at medium effort. It reported Opus 5.6 as its model; the effort it ran at is not confirmed. Verdict: no blocking defect. Coverage gap: the reviewer ran no tests and did not open the architecture document.

| Finding | Severity | Outcome |
| --- | --- | --- |
| The invite panel reads the same list and dropped projects past 2,000 without saying so | Medium | Fixed: line added, with a browser test |
| `EXPECTED_MASKS` in the style capture did not count the new times | Low | Fixed: eleven states updated and each measured in a capture run |
| `tests/shared-class-pairs.test.mjs` said the `projects-status` line is drawn through `Line` | Low | Fixed: comment corrected and `projects-status` added to the checked status lines |

No finding was rejected.

### Round 2

A separate `bmad-code-review` of commit `6d583a46`, run by the orchestrator. All three findings were confirmed in the code and fixed.

| Finding | Severity | Outcome |
| --- | --- | --- |
| No test of the 2,000 limit with an access token | Medium | Test added (`server-tests/projects-overview.test.ts:262`). Seen failing with the cut moved before the token's filter: the token limited to one late-sorting project got an empty list. The code was already right and is unchanged |
| With the list over 2,000, a create whose list read was replaced by a newer read never moved focus to the status line | Low | Fixed in `src/projects/ProjectsPage.jsx`. Two browser tests, one for each order in which the two reads answer (`browser-tests/projects.spec.mjs:546`), each seen failing before the fix |
| `activityTime` repeated the date and time code of `src/admin/usersClient.js` | Low | Fixed: one implementation in `src/dateTimeText.js`, used by both |

- Ruling: the shared date code is in `src/dateTimeText.js`, not `src/ui/` - `tests/ui-boundary.test.mjs` refuses the module-level formatter cache there - a move later if that rule changes.
- Ruling: focus goes to the status line only when the create has been announced and a list has answered, in either order - the status line is not drawn while it is empty, so clearing the wait alone would lose the focus when the newer read answers first - none known.

## Orchestrator's check and verdicts (2026-12-23)

The diff of both commits was read in full for the server, shared and screen code, with the main server tests. No fault found beyond the review's. Story done; the whole browser suite runs in CI on the pull request.

| Leftover note | Verdict |
| --- | --- |
| Development installations made earlier must be re-created | Accepted: the epic's Notes rule it |
| The style capture stops at state 21 (`.settings-key-state` matches two elements); states 22 to 47 not all captured | Deferred: entry in `deferred-work.md`. Older than this story; the capture is a manual tool and not in CI |
| Administration's table can move focus to the status line although a newer read then shows the new row | Deferred: entry in `deferred-work.md`. Focus is not lost |
| Other date functions (`createdLine`, `membersClient.js`, `invitationRules.js`, `activityRules.js`) | No action: they write other formats and nothing is wrong on screen |
| `project_created` in the activity log does not name the scope | No action: no requirement asks for it |
| `scope_id` is answered by no route | Story 2 reads it inside the installation |
| The "Testing only" notice is unchanged | Story 2 (E01-REQ-24) |
| The self-hosted smoke run in Docker was not run | Accepted: its reply check has unit tests; not verified in Docker |
