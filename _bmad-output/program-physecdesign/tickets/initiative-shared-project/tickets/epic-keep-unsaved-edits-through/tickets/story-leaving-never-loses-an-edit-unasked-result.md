---
title: "Leaving never loses an edit unasked"
ticket: 1
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "6b9c32ca9d3f3e3ee2f93fc03bc8c8e751652b92"
---

# Leaving never loses an edit unasked: result

Paths are under `site-studio/`. A page that holds an unsaved edit or unfinished work is not left, signed out or replaced by the sign-in page without asking or staying. The one exception is a page that loads again for another account (until story 5). The package with no server has no warning.

## The one check of what would be lost

`src/sync/unsavedWork.js`:

- `wouldBeLost({ unsaved, drawing, noteChanged, typedName, formRows })` answers `{ edits, unfinished }`. `edits` is the number of rows of `notSaved`, Saving and Unsaved alike. `unfinished` is a shape, path, area or alignment under way, a note's form that differs from the note it began with, or a building's or floor's form with another name in it that no row of the forms already has.
- `createHeldWork(window)` holds the latest answer (`now`, `holds`, `report`, `subscribe`) and listens to `beforeunload` only while something would be lost. `letGo()` ends that for good, before the page loads again for another account.
- The workspace (`src/App.jsx`, `Workspace`) reports each change, nothing included, and nothing as it unmounts. `src/main.jsx` holds one instance, `heldWork`.

Stories 5 to 7: a new source of unsaved edits is one more list of rows given to `notSaved`; a new kind of unfinished work is one more argument of `wouldBeLost`. `heldWork.holds()` is the question to ask before the page is replaced.

## Every place that applies a session or loads the page (the ticket's extra check)

Lines are those of `src/main.jsx` as built. "Held" means that `heldWork` has something to lose.

| Line | Where | What happens to an unsaved edit |
| --- | --- | --- |
| 240 | `PageLoadBoundary`, the Reload button | The boundary has replaced the page by then: the workspace is unmounted, `heldWork` is empty and the edits are gone already, unasked. The workspace's one part loaded later, the PDF window, has its own boundary, so its failed load does not reach this one. An error while the workspace draws itself still would (`deferred-work.md`). |
| 776, 781 | `reloadAs`, and its `location.reload` | Lost without a question, as the other account must not get the page: `heldWork.letGo()` comes first. Story 5 keeps the edits before this. |
| 819 | `enterEnded` | Kept: the page stays under the session-ended dialog. |
| 842, 843 | `sessionEnded` (a left sign-in's session ended) | Held: no reload; the session is read, as for a `session-changed` message. Still signed in: the page stays as it is. Found ended: kept under the dialog. Another account: as 776. Nothing held: the page loads again, as before. |
| 859 | `accountChanged`, `reloadAs` | As 776: another account. |
| 867, 870 | `accountChanged` | 867 keeps it under the dialog. 870 applies a signed-in read of the same account (kept), or a signed-out one where nothing was done, so nothing is held. |
| 901 | `readAfterRefusal`, `reloadAs` | As 776. |
| 906 | `readAfterRefusal`, same account | Kept: the workspace is not remounted. |
| 917 | `readAfterRefusal`, another tab's sign-out waiting | Held: kept under the dialog. Nothing held: the sign-in page, as before. |
| 921, 922 | `readAfterRefusal`, signed out | 921 keeps it under the dialog. 922 runs only where nothing was done, so nothing is held. |
| 964 to 971 | `refusedOnLoad` | 964 as 776. 965 and 970 keep it. 971 only where nothing was done. |
| 1196 | `signedInAgain`, `reloadAs` | As 776: another account signs in under the dialog. |
| 1200 | `signedInAgain`, same account | Kept: the dialog closes and the edits are sent. |
| 1273 | `readFromPage` | From the full sign-in page: no workspace, nothing held. |
| 1315 | `signedOut` | A confirmed deliberate sign-out, asked about before: the edits go. Unconfirmed, this is not reached and they stay. |
| 1536 | `applySetupState` | The page's first read: nothing held yet. |
| 1684 | `applyChecked`, sign-out message, `reloadAs` | As 776. |
| 1688 | `applyChecked`, sign-out message, signed out or not checkable | Held: kept under the dialog, also when the dialog is open already. |
| 1691 | `applyChecked`, sign-out message | Same account: kept. Signed out with nothing held: the sign-in page, as before. |
| 1698, 1699 | `applyChecked` under the dialog | 1698 as 776. 1699 same account: kept, the dialog closes. |
| 1703 | `applyChecked` on the sign-in page or "cannot be checked" | No workspace, nothing held. |
| 1708 | `applyChecked`, `reloadAs` | As 776. |
| 1713, 1714 | `applyChecked`, session found ended | Kept under the dialog. |
| 1717 | `applyChecked` | Same account: kept. Signed out only where nothing was done. |

`location.assign` in `observeHash` (line 295) is new: a reviewer link opened by its hash while work is held. The browser asks; a person who stays has the address and the page as before.

`location.reload` elsewhere: `src/admin/AdministrationPage.jsx` and `src/admin/invitationAddress.js`, on pages with no workspace.

## Verification & AC Proof

`B` is `browser-tests/leaving.spec.mjs` (each test named by its first words); `U` is `tests/unsaved-work.test.mjs`.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-01 | `unsavedWork.js`, `createHeldWork`; `main.jsx`, `observeHash` | B "A wall's height" (refused, on its way, without an answer, half typed; 1280 and 375; reload, link, closing the tab); "A reviewer link"; U | Pass |
| E03-REQ-02 | `wouldBeLost`, `noteDiffers`; `App.jsx`; `SurveyInspector.jsx`; `FloorManager.jsx` | B "Nothing unsaved and", nine kinds | Pass |
| E03-REQ-03 | The same | B "No warning with everything Saved"; "An Editor made a Viewer"; "The page loads again by itself"; "Nothing unsaved and" (none once ended) | Pass |
| E03-REQ-04 | `AccountMenu.jsx`, `SignOutWarning`, `useSignOutStatus`; `main.jsx`, `signOutPending`; `App.jsx` (inert while signing out, `PdfPickerBoundary`) | B "Sign out in the menu" (1280, 375, axe); "with one edit on its way"; "with only unfinished work"; "The name alone"; "session-ended dialog"; "two-step set-up"; "A floor's new name"; "A warning that takes itself back" (menu, dialog twice); "Cancel gives focus back"; "The unsaved name goes"; "While a sign-out is on its way"; "The PDF window's code" (and closed first, and failing as it draws); "A floor's name refused" (two); "A closed form's rename found not made" | Pass |
| E03-REQ-05 | `main.jsx`, `applyChecked`, `readAfterRefusal`, `endedAs` | B "Signed out in another tab" (1280, 375; note; answer 500; nothing unsaved); "A save refused as signed out"; "Under the session-ended dialog"; "A left sign-in's session ended" | Pass |
| INV-2 | As E03-REQ-01, 04, 05 | The same | Pass |
| INV-5 | The warning says "may not be saved" for every edit | B "with one edit on its way" | Pass |

Runs, on the final code: type check and build pass; `npm test` 1,908 pass. No file of `shared/` or a route changed, so no server test was run. Older browser files run for this story: `window-messages`, `session-in-place`, `session-use`, `project-data`, `save-state`, `save-settles`, `unsaved-list`, `project-drawn`, `project-page`, `pending-input`, `account-state`, `project-changes`, `project-devices`, `project-drawing`, `project-walls`, `project-members`, `view-only`, `may-have-been-saved`, `shared-project`, `every-control`; none needed a change. On the code before the build review's fixes, Chromium: 374 pass (these files without the new one). On the code after them (9191b8e), WebKit with `leaving.spec.mjs`: 395 pass, 14 skipped.

**Faults put in and taken out again**, each making its tests fail: the sign-out message applied as before; the reviewer link left to the hash; `letGo` not called; a note's form counted as soon as it is new or touched; no `beforeunload` listener; the warning for the name alone; the refusal's path applied as before; a page already under the dialog not kept; a sent name counted twice.

## Rulings (Claude, accepted on the product owner's instruction)

- A warning that is open while everything gets saved is taken back, and the next Sign out goes without asking. A count of nothing, or one that has passed, would be untrue. Cost if wrong: one more press.
- With only unfinished work the line reads "What you have begun and not finished is lost." without "too". "1 edit ... forgets it." is the singular. Cost if wrong: wording.
- A note's form counts when its values differ from the note it began with, so a text typed and taken back does not warn. Any drawing under way warns, one just begun too (the epic's ruling).
- A building's or floor's name counts when it differs from the one the form opened with; sent and not known to be saved, it is counted as an edit and not twice.
- A drawing file being read, and the choice of a PDF page, do not warn: the requirements' list of unfinished work does not have them.
- While a sign-out is on its way, everything beside the account menu is inert. The two dialogs that sign out cover the page already (ruled by the agent that runs the story, F6 below).
- A left sign-in's confirmed ending says nothing of the page's own session, so a page with work reads the session and is not told that it ended (second review of the fixes, F3; it replaces the first ruling, which opened the dialog at once).
- A warning taken back always says "Nothing on this page is waiting to be saved." (ruled by the agent that runs the story): nothing left to lose does not show that anything was saved.
- A reviewer link is loaded at `/`, not at the project's address, so that the load is a new page and the browser asks.

## Review

Build review at medium depth, one reviewer on Opus 5.6 (`claude-opus-5-6`), started with effort high (the reviewer cannot see its effort). No lost edit and no page left under another account was found. All findings were fixed.

- C1, the extra check was not yet on record: the table above.
- F1, a name sent without an answer was counted twice and called lost: `typedName` against `formRows`; U and B.
- F2, two signed-out-elsewhere paths had no test: two browser tests, each seen to fail.
- F3, three comments: corrected.
- Not verifiable there: a reviewer link on an iPhone, which shows no leave-page warning; added to `deferred-work.md` for story 10.6. The older browser files: run afterwards, above.

No separate check of the fixes by a second reviewer was made; the separate review follows.

## Separate review

Of `6b9c32c..9191b8e`, by a fresh agent on Opus 5.6, started by the agent that runs the story: 1 high, 1 medium, 5 low. All fixed, each new test seen to fail on the unfixed build or with its fault put in (`503dcc5`).

- F1, high: a failed load of the PDF window's code reached the page's boundary, and every unsaved edit went unasked. Its own boundary now, with a line and "Try again" (`src/pageCode.js` holds the pages' retry, moved from `main.jsx`). No other part of the workspace is loaded lazily with React; the other later imports are awaited and caught where they are used.
- F2, medium: a warning that took itself back moved focus to "Sign out". Focus now moves only from inside the warning (to the menu's button or the dialog's heading), "Everything is saved." was said (replaced, see F2 below), and Cancel in the two-step dialog gives focus back.
- F3: the warning now hears of the unsaved name.
- F4: a test makes an Editor a Viewer with a wall half drawn, then with a changed note and a typed floor name.
- F5: a note's form is compared field by field, and only in a shared project.
- F6: the workspace is inert while a sign-out is on its way.
- F7: `sessionEnded` goes to the session-ended state when work is held.
- The last rows of the table were a line off: all lines are read again.

The check of these fixes is started by the agent that runs the story.

## Review of those fixes

Of `503dcc5`, by another fresh agent on Opus 5.6, by reading: 4 medium, 2 low. All fixed in one commit; each new test failed on the unfixed build, or with its fault put in.

- F1, medium: a refused building's or floor's name was counted nowhere for one render, so the warning closed. The form's typed name now counts while it is saved too (`FloorManager.jsx`), and `useSignOutStatus` asks `has()` as it subscribes. The test of the refusal fails without the first; no case was found that reaches the second alone.
- F2, medium: "Everything is saved." was untrue after a refusal or a change found not made. The one line is now "Nothing on this page is waiting to be saved.".
- F3, medium: `sessionEnded` told another account, signed in on the page, that its session had ended. The session is read instead.
- F4, medium: the test expected that fault. Two cases now: another account's session (no dialog) and the page's own (the dialog), neither with a reload.
- F5, low: a PDF window closed before its code failed left the failed load for the next. It is replaced as the load rejects (`App.jsx`, `lazyPdfPicker`).
- F6, low: a failure as the PDF window draws got the line about the connection; it has its own. "Try again" leaves the focus on the window's heading. The built chunk `PdfPagePicker-*.js` matches its pattern in `CHUNK_PATTERNS`, and a test sees the request with `retry=`.
- Found by the browser run, not by either review: the empty line for a warning taken back had `role="status"`, which made the session-ended dialog's one status ambiguous in two tests of `session-in-place`. It is an `aria-live` region without the role.

## Runs on the fixes

On the code of `503dcc5` (after the separate review), Chromium: `leaving.spec.mjs` 45 pass (one selector of a test corrected and that test run again); `leaving`, `window-messages`, `session-in-place`, `session-use`, `account-state`, `two-step-required`, `project-drawing`, `pending-input`, `second-step-leave`, `project-page`, `projects`, `administration` and `signin`: 338 pass, 3 fail. Two were the status role above. The third, `signin.spec.mjs:163`, expects the installation name that file gives the server, and passed when the file ran alone (50 of 50, both projects): another file of that run had set the server up first.

On the final code: type check and build pass; `npm test` 1,909 pass; `leaving.spec.mjs` 51 pass in Chromium.

- Chromium: `session-in-place`, `session-use`, `second-step-leave`, `two-step-required`, `pending-input`, `project-drawing`, `shared-project` and `save-settles`: 204 pass; `signin` alone 50 pass.
- WebKit: the same files with `leaving`: 254 pass, 1 fail; `signin` alone 50 pass. The failure was the PDF test's own: it asked that "Try again" request a `retry=` address, and WebKit asks at the first address again and succeeds. The test was corrected, and it and "closed before its code fails to load" pass in both projects.


## Not verified

- A real iPhone or iPad, and a real browser with no tab channel.
- The whole browser suite (CI).
