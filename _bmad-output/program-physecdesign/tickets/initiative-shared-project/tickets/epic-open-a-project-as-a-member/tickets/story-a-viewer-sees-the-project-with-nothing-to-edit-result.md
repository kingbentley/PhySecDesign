---
title: "A Viewer sees the project with nothing to edit"
ticket: 4
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "887c8605f3264dc4b9589847dddf45485f2833bf"
---

# A Viewer sees the project with nothing to edit: result

Paths are under `site-studio/`. Nothing on the server changed.

The server holds only buildings and floors so far, so a Viewer who opens a project sees floors with nothing on them. A design is on a Viewer's page only when the person drew it as an Editor and became a Viewer with the page open. The tests come to one that way, with a real change of role.

## Verification & AC Proof

`view` is `browser-tests/view-only.spec.mjs`, run on a desktop (chromium, 1280 px) and a phone (webkit-iphone). `controls` is `browser-tests/editing-controls.mjs`.

| ID | Implementation (file:line) | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-27: each tab, panel, inspector and dialog | `src/App.jsx:104` (`mayEdit`, the one place that decides), `:772` (the mark), and `mayEdit` in each panel and inspector; `src/ItemValues.jsx` (values as text) | `view:463` (a populated design, 30 views, axe on each), `:501` (a project just opened) | Pass |
| E01-REQ-27: keys, drags, a dropped image | `src/projectStorage.js:341`, `src/projectHistory.js:15` (the guard at the store); `src/MapCanvas.jsx`, both map engines | `view:584`, `:856` (Google Maps, by a stand-in for its script); `tests/project-history.test.mjs` | Pass. The project file exported before and after is the same, and no request was sent |
| E01-REQ-27: an Editor in the same project | Every `mayEdit` is true but for a Viewer of a shared project | `view:463`, `:584` (an Editor again), `:889` (no server); the existing browser files below | Pass |
| E01-REQ-27: the list of controls against those an Editor is shown | `controls` | `view:463`: a control in neither list, in both, or an entry nothing matches fails. The test also puts an unlisted button on the page and checks that the comparison names it | Pass |
| The role follows later reads and refused saves, in both directions (epic Notes) | `src/App.jsx:104`, `src/projects/projectChanges.js:141`, `:193`, `src/projects/ProjectPage.jsx:83` | `view:711` (eleven things half done), `:756`, `:783`; `server-tests/project-changes-client.test.ts:267` | Pass |
| E01-REQ-23 with E01-REQ-27: a refused name stays when its form goes | `src/FloorManager.jsx:146` | `view:756`, `:783` | Pass |
| INV-1 | Not touched. The server refuses a Viewer's change whatever the page shows (story 3) | `view:783` (403 to a Viewer's save) | Pass |

Commands, run in `site-studio/` on `6a683fd`, before the separate review's fixes (theirs are under "Separate review"):

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test` | 1702 pass, 0 fail |
| `npm run test:sites` | 4 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs project-changes` (the page's saver, and the route it uses; no server code changed) | 49 passed, 0 failed, in 2 files |
| Playwright, chromium: `view-only`, `shared-project`, `project-changes`, `project-page`, `project-data`, `window-messages`, `pending-input`, `session-in-place` | 131 passed, 0 failed |
| Playwright, webkit-iphone: the same files | 131 passed, 0 failed |
| Playwright, chromium: `projects`, `project-members`, `admin-projects`, `projects-standard-create`, `membership`, `account-state` | 116 passed, 1 failed. `account-state.spec.mjs:444` stopped as it opened the projects page: the trace shows that the computer refused the connection for one script (`net::ERR_NO_BUFFER_SPACE`), so the page said it could not be loaded. That file run again by itself: 14 passed |

`view-only` takes about five minutes in each browser.

NOT VERIFIED: the rest of the browser suite (it runs in CI); the style capture (a manual tool that CI never runs); the server tests but for the files above; the real Google Maps script; a real phone; a screen reader; Docker and a deployed installation.

### Tests shown able to fail

Each fault was put in the source, the app was built, the tests were run in chromium, and the file was put back.

| Deliberate fault | Result |
| --- | --- |
| A new button in the sidebar that is in neither list | "Every control" failed, naming it |
| "Draw zone" left for a Viewer | "Every control" failed, naming it |
| Devices can be dragged by a Viewer | "Every control", "Nothing changes" and "On Google Maps too" failed |
| The guard at the store lets everything through | "Nothing changes" failed (a control kept from before removed a device) |
| Drawings half done are not ended when the role changes | "Role changed" failed, naming the wall's buttons |
| The focus is not moved from a field that is gone | "Refused save" failed |
| A refused save does not make the page view-only | "Refused save" failed |
| A camera's mounting height left out of its values | "Nothing changes" failed |
| The empty floor's import button left for a Viewer | "New Viewer" and "Role read by a save" failed |
| Every member treated as an Editor | "Every control", "New Viewer", "Nothing changes" and "On Google Maps too" failed |
| Not deliberate: the mark pushed the account menu off a phone's screen | "New Viewer" failed on the phone; the header was fixed |

### Existing assertions changed

`browser-tests/project-changes.spec.mjs`, "Refused by the server": after a save refused to a person removed from the project, the name typed was expected in its open form. It is now expected as text with the same reason, and the form is gone, since the page becomes view-only (epic ruling: "at the next read or refused save").

Added to: `server-tests/project-changes-client.test.ts` has three tests more and its stand-in answers a role; `tests/project-history.test.mjs` has one more.

## Rulings

- Ruling: `mayEdit` in `App.jsx` decides, and every part takes it as a property that is true unless given - a part used where there is no server needs no change - none known.
- Ruling: the guard is in the store's one way to change the design and lets only a floor chosen and the server's answers through. It reads the role at the moment of the call - a control pressed a moment before, or kept by a late reply, is stopped too - none known.
- Ruling: the list of controls has two parts, those that edit and those that stay, and is kept with the browser tests - only so can a control that nobody listed be told from one that may stay, and the page has no use for the list - each new control in the workspace must be added to it.
- Ruling: a Viewer hides and shows the site drawing for themselves, by floor - hiding it is layer visibility, which stays, but for an Editor it changes the project - forgotten when the page closes.
- Ruling: "Open saved project", "Open project" and the import go, and the equipment catalog too - they are only there to change the project. Revisions and Review stay and say "Not available yet in a shared project." - they are for reading later.
- Ruling: a section with nothing in it is left out of a Viewer's sidebar - its only content was the control to add - a Viewer does not see that a floor has no zones.
- Ruling: the "Testing only" notice stays for a Viewer in other words - E01-REQ-24 asks it of every open project and it explains the empty floors, but "other changes" speaks to someone who makes them - wording for the product owner to change.
- Ruling: `saver` is still made for a Viewer, and sends nothing - it holds the versions the page first showed. Made later, from a later read, it could write over a name the person has not seen - a small object that is not used.
- Ruling: a save refused with `access_changed` makes the page view-only at once (the epic: "at the next read or refused save"). The refused name and "not saved: access changed" stay in the list of floors as text until the page is loaded again or the person may edit again - E01-REQ-23. The gate gives a person removed from the project the same answer, so their page becomes view-only too, and the short message is true of both - version 6 story 2.3 has the rest of live changes of access.
- Ruling: something half done ends as Escape ends it, with one short message. A value typed in a field that lost the focus while the person was still an Editor is kept, as any edit - it was made in time - none known.
- Ruling: the focus of a control that is gone goes to the open window, else to "View only" - it says why - none known.
- Ruling: a Viewer's coverage warnings say what is wrong and leave out what to change - the reader cannot do it - none known.
- Ruling: where a Viewer's values scroll and hold nothing to press, that part takes the focus - without it the arrow keys cannot scroll it (axe) - one more stop for the Tab key.
- Ruling: on a phone a Viewer's header shows the logo without its word and two buttons without their icons - the mark and the account menu both have to fit - looks only.

New words people see: "View only"; "You can no longer edit this project."; "This build saves only buildings and floors. Nothing else is kept when a page closes. Do not use it for real project data."; "No drawing or devices on this floor yet."; "Not set"; "This zone has no DORI target."; "No cameras yet."; "No switches yet."; "Review equipment across the property."; "Generic rectilinear lens model. Fisheye and lens distortion are not modeled."; the buttons "Equipment schedule", "Zone details", "Analysis details", "Camera details" and "Close" (Overview); the labels "Retention", "Position", "Not locked", "Yes" and "No".

## Review

Level medium: two fresh reviewers, one for the page's state, store and map, one for the panels and tests. Each was asked for on `opus` at medium effort. Both reported Opus 5.6 and that they could not tell their effort. Neither ran Playwright. No high finding.

| Finding | Severity | Outcome |
| --- | --- | --- |
| After a save refused to a Viewer, the page stayed fully editable | Medium | Fixed: `projectChanges.js`, `finished`. Tests in `view:783` and the client's |
| A save that found out by its own read that the person is a Viewer took the typed name and its reason away | Medium | Fixed: `FloorManager.jsx`, `refused` |
| No test checked the values a Viewer reads, or that the controls for reading stay | Medium | Fixed: `view:584` compares the values; every entry of `READING` must be found |
| The report's preview was never reached, so its controls were in no list | Medium | Fixed: the preview is made and listed |
| Coverage warnings told a Viewer to edit | Medium | Fixed: `coverage.js`, `withoutAdvice` |
| Capacity values were rounded for a Viewer | Medium | Fixed: shown as entered |
| An item found by that read was thrown away | Low | Fixed: taken in first |
| The saver could send after the page had become view-only | Low | Fixed: it asks `mayEdit` before each sending |
| Loose patterns in the lists; the drag of the drawing's corner could be left out unseen; axe not on every view | Low | Fixed |
| Statements of what the model assumes were lost with the fields | Low | Fixed |
| An empty container above a camera's values | Low | Fixed |
| Two doc comments in a row | Nit | Fixed |
| An entry of the list with several names passes when one of them is found | Low | Rejected: a name that no control has any more hides nothing |
| The new file does not call `expectSharedClasses` | Low | Rejected: that check is for converted screens, and the workspace is not one. The mark uses `ui-chip` and `ui-focus-target` |

The orchestrator then ran a separate review of the whole commit, below.

### Separate review of `6a683fd`

Run by the orchestrator. Seven findings, no high one. Each held up against the code and all are fixed in the commit after `6a683fd`; none is rejected. The orchestrator read the source changes of this round and asked for no change.

| Finding | Severity | Outcome |
| --- | --- | --- |
| 1a: a save whose reply was lost, sent again by a person who had become a Viewer, was called "not saved" without looking whether the first sending was saved | Medium | Fixed in `src/projects/projectChanges.js`, `save`: the project is read once. Found, it is taken in and counts as saved; when it cannot be told, the words say that it may have been saved. Three tests in the client's file, and `view`, "Lost reply, then a Viewer" |
| 1b: after Cancel, the same name typed again was found in the project and still called "not saved" | Medium | Fixed: it counts as saved, and the page is told of the role. A client test |
| 2: the addresses found and "Hide plan points" were never visited and were in no list | Medium | Fixed: both are visited, the addresses as an Editor and as a Viewer, from an answer made in the test. See below for what else the walk does not open |
| 3: a read that finds no such project left the page editable | Low | Fixed in the saver and in `src/projects/ProjectPage.jsx`, which keeps the open page and makes it view-only. A client test, and `view`, "Removed" |
| 4: "Save again to check" stayed where there was no form | Low | Fixed: `NotSaved` carries the words that stay. A client test, and `view`, "Lost reply, then a Viewer" |
| 5: a paragraph new in this story had too little contrast, and the test's exclusions hid it | Low | Fixed: its own class, `.view-only-note`. The refused name is no longer among the exclusions either. No other text new in this story is hidden by one |
| 6: two sentences of advice were outside `ADVICE` | Low | Fixed, and a third, "Remove crossing or overlapping edges." |
| 7: no test covered `withoutAdvice` | Low | Fixed: `tests/coverage-advice.test.mjs`. Every sentence after the first of a message in `coverage.js` must be in `ADVICE` or a listed statement. The warning about the analysis budget is checked by its text alone: no input was found that brings it about |

Controls the walk does not open, now in the lists by name: the report's "Preparing PDF…" and "Cancel" while it is made, the capacity tab when switches are over their limits, and the Google Maps entry once a key is given. A PDF's password, its error and its further pages are covered by the entry for the whole import window. The notice of input kept through a sign-in is left out, as the account menu is.

Added on the way: the map's card said "Check analysis settings" to a Viewer, and now "No analysis available"; a save that lands as the person loses the right to edit says both.

Deliberate faults, put in and taken out again:

| Fault | Result |
| --- | --- |
| 1a: the first sending is not looked for | client: 3 failed; `view`, "Lost reply, then a Viewer" failed |
| 1a: "access changed" where it cannot be told | client: 1 failed |
| 1b: refused before the found name is compared | client: 2 failed |
| 2: a new button among the addresses found | `view`, "Every control" failed, naming it |
| 2: "Hide plan points" taken from the list | `view`, "Every control" failed, naming it |
| 3: the saver does not tell the page | client: 1 failed |
| 3: the project page does not follow "not found" | `view`, "Removed" failed |

Commands on the final code of this round:

| Command | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` | exit 0 each |
| `npm test`; `npm run test:sites` | 1704 pass, 0 fail; 4 pass, 0 fail |
| `npx vitest run --config server-tests/vitest.config.mjs project-changes` | 55 passed, 0 failed, in 2 files |
| Playwright, chromium: `view-only`, `project-changes`, `shared-project`, `project-page`, `session-in-place`, `pending-input` | 117 passed, 0 failed |
| Playwright, webkit-iphone: the same files | 117 passed, 0 failed |

The first run of `view-only` with the addresses found failed in both on their credit line's contrast, which is older than this story and is now among the exclusions.

The orchestrator's own runs on `6a683fd`, before these fixes: webkit-iphone `projects`, `project-members`, `admin-projects`, `projects-standard-create`, `membership`, `account-state`, `test-routes`, `shared-classes`: 124 passed, 14 skipped, 0 failed. Chromium `test-routes`, `shared-classes`: 21 passed.

NOT VERIFIED on the final code: those files, the rest of the browser suite (CI), and what the story's own list above names.

New words of this round: "not saved: the server did not answer, so this may have been saved. Reload the page to check."; "No analysis available"; "‹name› added. You can no longer edit this project."

## Leftover notes

- axe finds faults in the prototype's own parts, the same for an Editor. All that the test passes over now are older than this story; on `6a683fd` one was not (separate review, finding 5). They are: contrast in the sidebar, map cards, address search, properties and header (not only in the floor list), names of `.floor-select` and `.map-source` that differ from their text, `aria-label` on the map's drawn lines, and the list of estimate subtotals. The test passes over exactly those elements, rule by rule (`OLDER_FAULTS` in `view`).
- When one shared script of a page fails to load, the page's own second try does not help: it asks again for the page's script and not for the shared one (`src/main.jsx:175`; seen in the trace of the failure above). The page then says it could not be loaded, though the connection is back. It is older than this story, and it may be the unknown cause of "Stale role" in `deferred-work.md`, which showed the same message; that trace was not kept, so this is not shown.
- On a phone the map's scale lies over the tools at the lower left. It does so for an Editor too.
- A role changed while nothing is read or saved shows only at the next read or refused save, as the epic rules (version 6 story 2.3).
- Story 2.2, when it brings devices and drawings to a Viewer, gets their read-only views from here; each new control goes into `controls`.

## Orchestrator's check and verdicts (2026-12-24)

Both commits' application code was read in full, the lists of controls and the second commit's tests in full, and the first commit's browser test through the separate review. The separate review's seven findings are fixed; the fixes were read by the orchestrator and had no further independent review. Story done; the whole browser suite runs in CI on the pull request.

| Leftover note | Verdict |
| --- | --- |
| Older axe faults in the workspace, wider than the floor list | Deferred: the floor list's entry in `deferred-work.md` is widened to them |
| A page's second try does not ask again for a shared script that failed to load | Deferred: entry in `deferred-work.md`, named as a possible cause of "Stale role" |
| On a phone the map's scale lies over the tools | Deferred: added to the scale bar's entry in `deferred-work.md` |
| A role changed while nothing is read or saved shows at the next read or refused save | Accepted: the epic's Notes; version 6 story 2.3 |
| Each new control in the workspace goes into `browser-tests/editing-controls.mjs` | In the epic's Notes, for version 6 story 2.2 and later |
| The walk does not open the PDF being prepared, the capacity tab over its limit, or Google Maps with a key | Accepted: they are listed by name, and none of them changes the project |
| The analysis-budget warning is checked by its text alone | Accepted: no input was found that brings it about |
| An unfinished drawing, survey note or typed name ends when the person becomes a Viewer | Accepted: it ends as Escape ends it |
| `view-only` adds about five minutes in each browser to CI | Accepted: it is the evidence for E01-REQ-27 |
| Real Google Maps script, a real phone, a screen reader, Docker, deployed Cloudflare, style capture | Not verified |
