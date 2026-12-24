---
title: "Editors save buildings and floors for everyone"
ticket: "SCRUM-416"
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "5f054af022f3a1952f999e3476affa09b9a98afc"
---

# Editors save buildings and floors for everyone: result

Paths are under `site-studio/`. The one change route is `POST /api/v1/project/change`, for a page and an agent. With this story the page's notice ("This build saves only buildings and floors") is true.

An installation made before this story must be created again (data format 1, no conversion, as the epic rules): the `sessions` table has a new column. The README says so.

## Verification & AC Proof

`changes` is `server-tests/project-changes.test.ts`, `log` is `server-tests/project-change-log.test.ts`, `client` is `server-tests/project-changes-client.test.ts`, `browser` is `browser-tests/project-changes.spec.mjs`.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-13 | `server/project-room/ProjectRoom.ts:58`, `server/project-room/projectItems.ts:159`, `src/projects/projectChanges.js:119` | `changes:46`, `:74`; `browser:104` | Pass |
| E01-REQ-14 | `server/api/handlers.ts:1235` (the room of the gate's project) | `changes:46`, `:245`, `:363`; `browser:104` | Pass |
| E01-REQ-15 | `server/installation/gate.ts`, `decide`; `ProjectRoom.ts:61` | `changes:104`, `:162`; `server-tests/project-room.test.ts` (no store made) | Pass |
| E01-REQ-16 | `projectItems.ts:172` | `changes:178`, `:195`, `:203`; `browser:178` | Pass |
| E01-REQ-17 | `server/objects/tokenOperations.ts`, `run` and `operationCaller` | `changes:224`, `:245`, `:261`, `:275`, `:292`; `browser:237` | Pass |
| E01-REQ-18 | `server/project-room/changeLog.ts`; the session's `ref` in `server/installation/signInStore.ts` | `log:44`, `:85`, `:116` | Pass |
| E01-REQ-19 | `changeLog.ts` (entries are only added) | `log:44` | Pass |
| E01-REQ-20 | `gate.ts:343`, `projectItems.ts:87` | `changes:104`; `log:99` | Pass |
| E01-REQ-21 | `gate.ts:375` | `changes:104` | Pass |
| E01-REQ-22 | `server/installation/projectStore.ts:310`, `handlers.ts:146` | `log:140`, `:160`, `:197` | Pass |
| E01-REQ-23 | `src/projects/projectChanges.js:70`, `src/FloorManager.jsx` | `client` (whole file); `browser:151`, `:178`, `:218`, `:237` | Pass |
| E01-REQ-29 | `shared/projectItems.ts` (`addBuilding` holds its floor) | `changes:46`, `:85`, `:318`; `browser:104` | Pass |
| E01-REQ-30 | `shared/projectItems.ts:24`, `:34`; `projectItems.ts:172`, `:265` | `changes:337`, `:348`, `:363`, `:398`; `browser:151` | Pass |
| E01-REQ-31 | `src/projectHistory.js:38` | `tests/project-history.test.mjs`; `browser:343` | Pass |
| E01-REQ-32 | `projectItems.ts:87` | `log:99` | Pass |
| E01-REQ-34 | `gate.ts:271`, `server/api/router.ts:66` | `changes:104`; `server-tests/token-operations.test.ts` ("The page's account"); `browser:178` | Pass |
| E01-REQ-35 | `src/projects/projectChanges.js:96`; `serverTime` in the project read | `client:401`, `:410`; `browser:386` (an hour fast, two days slow) | Pass |
| E01-REQ-36 | `handlers.ts:146` | `log:160` | Pass |
| INV-1 | `gate.ts`, `decide`; the input takes no actor or role | `changes:104` (a request that names its actor or role is refused) | Pass |
| INV-2 | `handlers.ts`, `projectRoom`; `ProjectRoom.ts`, `isRoomOf` | `server-tests/project-room.test.ts` | Pass |
| INV-3 | `ProjectRoom.ts:58` (one transaction) | `changes:203`, `:318` (the log entry, then the stored result, made to fail) | Pass |
| INV-4 | `server/api/router.ts`; the route's class | `changes:104` (another origin; no app header) | Pass |
| Extra check for high risk | The route against 22 refused and 5 admitted callers | `changes:104`: the store, the log and the projects' rows compared before and after each | Pass |
| No server unchanged | `FloorManager.jsx` (`OWN_NAME_RULES`), `App.jsx` (every branch on `shared`) | `npm run test:sites`; `browser-tests/shared-project.spec.mjs`, "No server" | Pass |

Commands, run in `site-studio/`:

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test` | 1701 pass, 0 fail |
| `npm run test:sites` | 4 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs`, after the review fixes | 2510 passed, 6 skipped, 9 failed. The 9 are all in five email files, waiting on the email stand-in, a fault already in `deferred-work.md`. Those files and `email-forgot.test.ts`, which failed the same way in an earlier full run, run by themselves: 212 passed, 0 failed |
| Playwright, chromium, before the review fixes: `shared-project`, `project-changes`, `project-page`, `project-data`, `project-members`, `projects`, `admin-projects`, `projects-standard-create`, `signin`, `session-in-place`, `pending-input`, `window-messages`, `test-routes` | 253 passed, 0 failed, in 13 files. An earlier form of this table also named `projects-overview`, which is a server test and not in `browser-tests/`: no browser test of that name was run |
| Playwright, chromium, after the review fixes: `project-changes`, `shared-project` | 16 passed |
| Playwright, webkit-iphone, after the review fixes: `shared-project`, `project-changes`, `project-page`, `project-data`, `projects`, `signin`, `session-in-place`, `pending-input`, `window-messages` | 176 passed, 1 failed, 3 did not run. The failure was a fault in the new test "Slow save", corrected; it and the 3 behind it passed in the final run |
| Playwright, chromium and webkit-iphone: `project-changes`, final for `56db66c` | 18 passed |

NOT VERIFIED: the whole browser suite (it runs in CI); on the build after the separate review, any browser file but `project-changes`, `shared-project` and, in chromium, `project-members`; the self-hosted smoke run in Docker; a deployed Cloudflare installation (a real reset between a save and its reply, and two objects whose clocks differ); a real phone, a computer that sleeps, a screen reader; the style capture.

### Tests shown able to fail

Each fault was put in, `project-change*`, `project-room` and `token-operations` were run, and the file was put back.

| Deliberate fault | Result |
| --- | --- |
| The gate lets a Viewer's or a non-member's draft change through | 4 failed |
| A token's change not checked for its owner's role | 3 failed |
| The page's account not compared with the session's | 2 failed |
| The version not compared | 3 failed |
| The operation not in one transaction | 3 failed |
| A repeated operation applied again | 13 failed |
| Another request's stored result answered | 4 failed |
| Identifiers held for the account alone, not the token | 4 failed |
| No log entry | 10 failed |
| The last activity set to an earlier time | 3 failed |
| A failed activity write fails the change | 1 failed |
| An opening does not correct the last activity | 1 failed |
| The session's reference made anew at a rotation | 1 failed |
| Names compared as typed | 3 failed |
| An identifier of the other kind accepted | 1 failed |
| Undo and redo states not given what the server holds | `tests/project-history.test.mjs`: 1 failed |
| The page forgets a save without an answer | `client`: 7 failed |
| A refusal by the gate counted as an answer to it | `client`: 1 failed |
| Identifiers dated by the computer's clock | `client`: 3 failed |
| A form closed between, and its item renamed all the same (before the third review) | `client`: 1 failed |

### Existing assertions changed

| File | Change and reason |
| --- | --- |
| `server-tests/token-operations.test.ts` | A session must now carry `operationId` (epic ruling), so "a session with it is refused" became "a session without it is refused", and a session's result is kept. The kept rows' column is `caller`, no longer `token_id`. Test added for the page's account |
| `gate`, `gate-routes`, `token-gate`, `membership-routes`, `account-deactivation`, `project-creation-setting` tests, `two-step-fixtures.ts` | A person's draft change names the page's account and an identifier. The case "a change with a binding is a fault" became "without its binding". The gate also answers the session's reference |
| `server-tests/route-classes.test.ts`, `signin-declarations.test.ts` | The new route; a draft change must now bind the page's account, where a binding was not allowed. The type checker's refusal of a route without it is tested |
| `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`, `membership-store`, `project-store` tests | The new operations, `recordProjectActivity` and `changeItems`, in the pinned lists. A session's row has `ref` |
| `server-tests/activity-secrets.test.ts` | The two columns are classified: neither holds a secret |
| `server-tests/project-room.test.ts` | The statement sweep allows one `UPDATE` of a project's row, pinned word for word (the last activity). "Nothing writes a building or floor yet" is gone. Readings are compared without the time |
| `server-tests/token-routes.test.ts`, `browser-tests/shared-project.spec.mjs` | Two readings of one project are compared without `serverTime` |
| `server-tests/objects.test.ts` | A type cast only |
| `tests/fixtures/draft-change-route.ts` | The page binding, so the missing identifier is again the one fault |

## Rulings

- Ruling: one route takes a list of 1 to 100 changes, and a new building carries its first floor inside it - later kinds of item join the list, and a building without a floor cannot be written - another shape would change the API.
- Ruling: every draft change, the test route's too, must carry `operationId` and bind the page's account; the declaration check and the type checker refuse one that does not - one rule is safer than a rule for each route - tests of the test route changed.
- Ruling: "the same caller" is the token for an agent and the account for a person, whichever session - a save repeated after signing in again must find its result - none known.
- Ruling: the server sends a change to the project's store again after a bare reset, unlike other writes - the identifier makes that safe - none known.
- Ruling: the operation's age is judged in the installation before the gate decides, and again in the project's store - it keeps story 1.19's order of refusals - one more check.
- Ruling: a stale change answers every stale item, in `error.current` - an operation can name several - a list where one item is usual.
- Ruling: names are cleaned as the prototype cleans them (a run of white space is one space), then as every name on the server is. Two names are equal when letter case, white space and characters that show nothing are left out. No locale is used - page and server must agree - two names that differ only in how an emoji is joined count as one (accepted limit).
- Ruling: a project holds at most 100 buildings and 250 floors - the workspace opens no more, so one more would lock everyone out - accepted limit.
- Ruling: a rename to another letter case, or to the same name by an agent, is a change with an entry; the page sends nothing when the name is the same - nothing is asked for - none known.
- Ruling: the page's own checks also say "not saved:" - the reader sees one form of words - wording only.
- Ruling: with no answer, or a 5xx, the page says "not saved: the server did not answer, so this may have been saved. Save again to check: it is not saved twice." - the server may have saved it, and the page must not claim otherwise - wording for the product owner to change.
- Ruling: after such a save, and while its form is open, the same form sends the same request first. If it was saved and the name was changed meanwhile, the new name is a rename of it - an item is never doubled - none known.
- Ruling (the orchestrator, 2026-12-24): Cancel never writes. What a closed form sent is not sent again. The next save from that form reads the project: an item found there is shown as the server holds it, one not found is forgotten, and when the project cannot be read the new save is not sent - a cancelled item must not appear for everyone - a request still on its way that lands after the read is an accepted limit.
- Ruling: a request whose identifier's time is out of bounds is looked for in the same way, since that refusal says nothing of the first sending. When the item was changed again by someone else, the page shows their name and refuses the save once, so that nobody writes over a name they have not seen - one more press of Save, rarely.
- Ruling: a closed form's item that has the very name typed next is taken as that save - the person asked for that item - none known.
- Ruling: the page dates its identifiers by the server's time at the opening and its own running time. When the computer's two clocks differ by over a minute it reads the server's time again - a computer may sleep or have its clock set - one more read, rarely.
- Ruling: a floor just added is shown, unless something else was begun while it was saved; then the page stays as it is and says the floor was added. An edit on the floor shown, a pointer held down, a field in use and the Measure tool count as begun - the page must not throw away work - none known.
- Ruling: a session's reference is a column of the session, kept when its token is replaced - it is the same session (story 1.6), and undo will ask for it (AD-7) - installations are created again.
- Ruling: the project's first floor name for a new building is "Ground floor", as in the prototype - none asked for - wording only.

## Review

Level medium: two fresh reviewers, one for the server and shared parts, one for the page. Each was asked for on `opus` at medium effort. Both reported Opus 5.6. The server's reviewer could not tell its effort. The page's reviewer reported low, "as far as I can tell", so its effort is not confirmed. Neither ran tests. No high finding, and none in access control, atomicity or the no-server build.

| Finding | Severity | Outcome |
| --- | --- | --- |
| A save without an answer was forgotten when asking again was refused by the gate (signed out, another account), so the next save could add a second item | Medium | Fixed in `src/projects/projectChanges.js`: kept until the project's store answers. Test in `client` |
| When the first addition proved saved and its rename was refused, the next name was a second addition | Low | Fixed. Test in `client` |
| After Cancel, the next addition from that form renamed the earlier one | Low | Fixed: `formClosed`. The third review found that the fix sent a cancelled request again: see F1 |
| A chosen tool or selection was dropped when an addition finished | Low | Fixed in `src/App.jsx`, `saveAdded`. Browser test "Slow save" |
| The field lost the focus on a refused save | Low | Fixed in `src/FloorManager.jsx`; `expectNotSaved` in the browser test asks for the focus |
| The README did not say that earlier installations must be created again | Low | Fixed |
| The README described `error.current` as one item; it is a list | Low | Fixed |
| Opening a project read its whole change log for the last time | Low | Fixed: an index in `changeLog.ts` |

No finding was rejected.

### Separate review of `56db66c`

Run by the orchestrator. Seven findings, all fixed in the commit after `56db66c`; none rejected. The orchestrator reads the fixes itself.

| Finding | Severity | Outcome |
| --- | --- | --- |
| F1: after a save without an answer and Cancel, the next save sent the cancelled request again, so a cancelled item could be made for everyone | Medium | Fixed in `src/projects/projectChanges.js`, `arrived` and `save`: the project is read instead. `client`, "a save without an answer, then Cancel" (7 tests); `browser`, "Cancel after a lost change" |
| F2: `operation_expired` was taken as proof that the first request was not saved | Low | Fixed: the same read, also for `operation_from_future`. `client`, "whose identifier is too old" (2 tests) |
| F3: work begun during a slow save on something already selected was not seen | Low | Fixed in `src/App.jsx`, `saveAdded`: the floor shown, the active zone, the measurement and the camera analysed are compared too, and a pointer held down or a field in use counts. `browser`, "Slow save, a drag finished" and "still under way" |
| F4: a control character in a name was answered "Enter a name to continue." | Low | Fixed: "Remove the hidden characters from this name." `client`, "a name in the form" |
| F5: no test that the added floor is shown, or of another floor chosen during a slow save | Low | Added to "For everyone", and "Slow save, another floor chosen meanwhile". The floor list is disabled while a save is asked for, so the test chooses the floor by locating a device on it |
| F6: the comments on `idempotent` said that such an operation changes nothing | Low | Corrected: `server/objects/call.ts` |
| F7: comments said that every refusal of a change names a field; `item_limit` names none | Low | Corrected: `shared/refusal.ts`, `server/project-room/projectItems.ts` |

The test "the form closed after it: the first is settled, and another name is an item of its own" expected the cancelled request to be sent again. It is replaced by the tests of F1.

Shown able to fail: on the `projectChanges.js` of `56db66c`, 9 of the 9 new tests of F1 and F2 failed, and the name test (F4). The clock test failed too, only because the function it passes in has another name now. In the browser, F3 with the old comparison: "a drag finished" failed. Without the check of a pointer held down: "still under way" failed. With nothing compared: "another floor chosen meanwhile" failed.

Commands for this round:

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test`; `npm run test:sites` | 1701 pass, 0 fail; 4 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs project-change project-room token-operations` | 104 passed, 0 failed, in 5 files. Server behaviour did not change, so the whole server suite was not run again |
| Playwright, chromium and webkit-iphone: `project-changes`, `shared-project` | 40 passed (20 in each) |
| Playwright, chromium: `project-members`; its "Stale role" five times more | 40 passed; 5 passed |

The orchestrator's own run on `56db66c`: webkit-iphone `project-members`, `admin-projects`, `projects-standard-create`, `test-routes`: 74 passed. Chromium `project-page`, `project-data`, `project-members`, `projects`, `projects-standard-create`, `admin-projects`, `session-in-place`, `pending-input`, `window-messages`, `test-routes`, `signin`: 237 passed, 1 failed. The failure, `project-members.spec.mjs:419` "Stale role", showed "The administration page could not be loaded" while it opened the page, before its own subject. It did not come back in the six runs above, so its cause is not known. That message is shown for any error while the page is drawn, not only for a file that did not load. The test and type checks of this round ran on the same machine during that run; whether they had a part in it was not shown.

## Leftover notes

- A Viewer still sees every editing control. A Viewer's save is refused as "not saved: access changed" (story 4).
- The page keeps the role it was opened with: `shared.role`. A later read of the same project can bring another role, which the workspace does not take in (story 4 to decide).
- A colleague's change needs a reload, also after "someone else changed this" (version 6 story 2.4).
- A change by a person removed between the gate's decision and the store's step is still saved (accepted limit, story 1.8 row 8, now with its ruling).
- After a lost reply and Cancel, the page does not show an item that may have been saved until the form is used again or the page reloaded; a request still on its way can be saved after that (accepted limit).
- When deletion exists, the identifiers of deleted items must be kept (epic Notes; version 6 stories 2.2 and 2.6): `uses` in `projectItems.ts` is the place.
- The table `access_token_operations` now also keeps people's operations. Its name was left.
- The project change log has no reader yet. Version 6 stories 2.4 and 2.18 read it.
- A pasted access token can be stored as a building's name, as it can as a project's name. Only token names and operation identifiers refuse one.
- Contrast faults that axe finds in the prototype's floor list are older than this story: the browser test checks the reason's line alone.
- Email server tests: see the commands.
- "1 floors" in the sidebar is older than this story and already deferred.

## Orchestrator's check and verdicts (2026-12-23)

Both commits' server, shared and page code was read in full, and the new tests in part. The separate review's seven findings are fixed; the fixes were read by the orchestrator and had no further independent review. Story done; the whole browser suite runs in CI on the pull request.

| Leftover note | Verdict |
| --- | --- |
| A Viewer still sees every editing control; the workspace keeps the role it was opened with | Story 4. The role ruling is in the epic's Notes |
| A colleague's change needs a reload | Accepted: version 6 story 2.4, as the epic's Boundaries say |
| A change by a person removed between the gate's decision and the store's step is saved | Already in `accepted-limits.md` (story 1.8 row 8) |
| After a lost reply and Cancel, an item that may have been saved is not shown at once | Already in `accepted-limits.md` (story 2.1) |
| Identifiers of deleted items must be kept once deletion exists | In the epic's Notes, for version 6 stories 2.2 and 2.6 |
| The table `access_token_operations` also keeps people's operations | Accepted: a name only, and its comment says what it holds |
| The change log has no reader yet | Version 6 stories 2.4 and 2.18 |
| A pasted access token can be stored as a building's or floor's name | Accepted, as for a project's name: a name is what a person types, and only members read it |
| Axe finds contrast faults in the prototype's floor list | Deferred: entry in `deferred-work.md` |
| Email server tests fail now and then in a full local run | Already in `deferred-work.md`; seen again here, nine tests in five files |
| "1 floors" in the sidebar | Already in `deferred-work.md` |
| `project-members.spec.mjs` "Stale role" failed once in chromium while the page opened, then passed six times | Deferred: entry in `deferred-work.md`. The cause is not known |
| Docker smoke run, deployed Cloudflare, a real phone, a sleeping computer, a screen reader, style capture | Not verified |
