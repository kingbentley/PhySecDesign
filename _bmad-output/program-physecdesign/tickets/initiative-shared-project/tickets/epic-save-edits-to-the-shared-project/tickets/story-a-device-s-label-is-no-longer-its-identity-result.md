---
title: "A device's label is no longer its identity"
ticket: 5
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "dc8a85ac0ffb1cc46a7ae1d0c2e1cdd9bc2f132d"
---

# A device's label is no longer its identity: result

Paths are under `site-studio/`. In a shared project a device now has a random identifier that never changes, and "C-01" is its label. A person sees and searches the label everywhere and the identifier nowhere. The exported file names devices, routes and notes by their labels, so it opens in the build without a server. With no server, and in a prototype file, the identifier is the label, as before. No device is saved yet, and no rule of the server changed.

One function answers for both cases, `deviceLabel` in `src/deviceLabel.js`: the device's `label`, and with none its `id`.

## Verification & AC Proof

`unit` is `tests/device-labels.test.mjs`; `browser` is `browser-tests/device-labels.spec.mjs`, run in Chromium and in the phone project. Each test is named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-34, map, lists, properties, Equipment and its search, Capacity, route form, note, coverage choices, messages; Editor and Viewer | `MapCanvas.jsx`, `App.jsx`, `EquipmentPanel.jsx`, `CapacityPanel.jsx`, `RouteInspector.jsx`, `SurveyInspector.jsx` | `browser` "Labels": every view is searched for an identifier in its text, names, titles, alternative texts and field values | Pass |
| E01-REQ-34, the Google map | `MapCanvas.jsx` | `browser` "On Google Maps", with the stand-in for the map script | Pass |
| E01-REQ-34, the design report with a note on a camera | `designReport.js`, `reportPlan.js` | `unit` "the design report names each device" | Pass |
| E01-REQ-34, coverage warnings and the comparison of layouts | `coverage.js`, `revisionComparison.js`, `RevisionPanel.jsx`, `RevisionLayout.jsx` | `unit` "a coverage warning names"; "a comparison of layouts shows labels" (the list's data) and "the comparison of layouts draws and lists" (what is shown) | Pass; the second was added by the separate review |
| E01-REQ-34, the number of a new device | `nextDeviceLabel` in `deviceLabel.js`; `place` in `App.jsx` | `unit` "the next number is one above"; `browser` places C-01 and then C-02 | Pass |
| E01-REQ-34, the label is kept when the project is rebuilt; a prototype project gets none | `normalizeDevice` in `projectModel.js`; `{ labels: false }` in `App.jsx` | `unit` "the label survives", "a project file that is opened", "two floors and a revision"; `browser` "Labels" (a label written into the opened file) | Pass; the revision, the second floor and the opening in the page were added by the separate review |
| E01-REQ-50, export of two cameras, a switch, a route and a note, opened with no server | `namedByLabels` and `exportPortableProject` in `projectModel.js` | `unit` "the exported file names devices"; `browser` "Labels" (the download, then the file opened with no server) | Pass |
| E01-REQ-50, two devices with one label, an empty label, a route or note naming a device that is gone | `exportPortableProject` | `unit` "no file is made of two devices", "no file is made while a route or a note" | Pass: no file, and the message holds no identifier |
| E01-REQ-50, what a reviewer is sent (not offered in a shared project yet) | `reviewModel.js` | `unit` "what a reviewer is sent" | Pass |
| E01-REQ-50, a prototype file and a stored draft with no server | No label, so nothing is renamed | `unit` "a prototype project is exported as it is"; `npm test`; `view-only`, `session-in-place`, `project-data` | Pass |
| INV-5 | Nothing new is stored | `browser` "Labels": the browser's storage, read after the export, holds no identifier, note or project | Pass |

Each new test was seen to fail with a fault in: 15 faults for the unit tests, and faults in the note list, a field's name alone, the Google label and the browser's storage for the browser tests. The two tests added after the review were seen to fail before their fixes.

Checks after the last change: type check and build pass; `npm test` 1,735 pass; `npm run test:sites` 4 pass; `device-labels` passes in both browser projects. In Chromium `project-walls` and `shared-project`: 13 pass. Before the review's fixes, in Chromium: `device-labels`, `view-only`, `shared-project`, `project-walls`, `save-state` 46 pass and one walk of `view-only` failed, as it chose a camera in "Coverage view" by the value "C-01"; fixed, that walk passes. `unsaved-list`, `save-settles`, `project-changes`, `session-in-place`, `project-page`, `project-data`, `two-step-required`: 164 pass. No server code changed for this story, so no server test file was run for it.

The app was looked at in pictures taken at 1280 and 375 px: a shared project as Editor and as Viewer (map, lists, Equipment, Capacity, route form, note, coverage, export window, report page), and the exported file opened with no server.

## Where a device's identifier is used in `src/`

**Identity** (the identifier stays):

| Where | Use |
| --- | --- |
| `App.jsx` `place`, `changeDevice`, `changeCapacityDevice`, `removeDevice`, `locateDevice`, `choose` | The new device's identifier; the device that is edited, removed, located or selected |
| `App.jsx` `currentDevice`, `analysisCamera`, `surveyDevice`, `deviceNotes`, `createSurvey`, `saveSurvey`, `closeSurvey` | Which device is shown, and which a note is on |
| `App.jsx` `startRoute`, `saveRoute`; `RouteInspector.jsx` values of the two choices | A route's ends |
| `App.jsx` "Coverage view" option values, coverage data, undo groups and React keys | Choosing and keeping apart |
| `MapCanvas.jsx` selection, `cameraIds`, analysis layers, marker events | The same on both maps |
| `cables.js`, `capacity.js`, `survey.js`, `materials.js` | Looking a route's ends, a switch's endpoints and a note's device up |
| `coverage.js` `computeCombinedCoverage`, `seen` | One camera is analysed once |
| `revisionComparison.js` `compareFloorDevices`; `RevisionLayout.jsx` `changes` and keys | Matching a device between two layouts |
| `projectModel.js` `normalizeDevice`, `normalizeRoute`, `normalizeSurveyNote` | Uniqueness and references |

**Label** (a person sees, hears, searches or gets it; all go through `deviceLabel` or `labelById`):

| Where | Use |
| --- | --- |
| `MapCanvas.jsx` | Leaflet marker text and title; Google marker label and title |
| `App.jsx` | The properties' heading, "‹label› placed on ‹floor›.", the coverage choices and the line under them, the next number |
| `EquipmentPanel.jsx` | The row, the search, the name of "Locate" |
| `CapacityPanel.jsx` | The table cells, the names of the fields, the switch column, the endpoint and high-power lists |
| `RouteInspector.jsx` | The choices, a Viewer's two lines, the line for a device that is gone |
| `SurveyInspector.jsx` | The note list and a note's heading |
| `designReport.js`, `reportPlan.js` | The equipment and route tables, a note's line, the plan |
| `coverage.js` | A warning about a camera that has no name |
| `revisionComparison.js`, `RevisionPanel.jsx`, `RevisionLayout.jsx` | The list of changes and its order, the drawing and its titles |
| `projectModel.js` `exportPortableProject`; `reviewModel.js` | The identifiers in the exported file and in what a reviewer is sent |

Nothing sorts or breaks a tie by a device's identifier. `materials.csv` names no device. The list of what is not saved and the notices do not know devices yet.

## What the next stories can reuse

- **Story 6, saving devices:** an item's `shown` puts `label` beside `id`; `normalizeProject` keeps it. Its `about` in `ITEM_KINDS` names a device by `deviceLabel`. Items go into the model after `normalizeProject` (`sharedProjectModel`), as for walls.
- **Story 6, numbers:** the page's guess is `nextDeviceLabel`. Two devices of one label make `exportPortableProject` refuse with "Device has a duplicate ID: ‹label›."; E01-REQ-60's line should come before that.
- **Story 7:** `labelById(devices, id)` for "Waiting for ‹device name› to be saved."
- **Story 2.20, import:** `importProject` reads with `labels: false`; a file's identifiers are its labels.
- **Tests:** `expectNoIdentifier` in `device-labels.spec.mjs`; `GOOGLE_STAND_IN` is in `browser-tests/workspace-helpers.mjs` now.

## Rulings (Claude, builder)

- **The label is a field of its own, `label`, only where it differs from the identifier.** No prototype file gets a new field. Cost if wrong: a rename in a few files.
- **A label written into a file that is opened is dropped**, as every unknown field was. Cost if wrong: none today, as no build writes one.
- **The export refuses two devices with one label, or an empty label, and names no identifier.** The page cannot make either before story 6, which forbids the file while a number is provisional. A suffix was not added, as it would give a device a name nobody saw.
- **A route or note that names a device that is gone** makes no file, as before. The page cannot make one now: removing a device removes its routes and turns its notes into pins. The route form says "A removed device — unavailable" rather than the identifier.
- **A route or a wall with an emptied name** is "Cable route", "Wall" or "Obstacle" on the map, not its identifier, also with no server. It is no device, but a person saw the long identifier there. Cost if wrong: four lines.

## Review

Medium: two fresh reviewer subagents, both asked for on model `opus` at medium effort. Both reported Claude Opus 5.6; neither could confirm the effort, and both believed it was low. One had the model, export, report and unit tests; the other the screens, the browser tests and every identifier use in `src/`. Neither found a defect in the change. What they found beside it:

| Finding | Outcome |
| --- | --- |
| Latent: a review snapshot copies a fixed list of device fields without `label`, so it would hold identifiers once a shared project offers reviews | Fixed. `unit` "what a reviewer is sent" |
| Older: a route with an empty name shows its identifier on the map and to a screen reader, and so may a wall | Fixed (ruling above). `browser` "A route or a wall whose name is emptied" |

Nothing was rejected.

## Separate review

A fresh agent's review of the built part. All seven findings are fixed. Every new or changed assertion was seen to fail with its fault in; for F7, whose assertions did not change, five seconds were put in before them.

| Finding | What was done | Proof |
| --- | --- | --- |
| F1, code: `nextDeviceLabel` could give a label that was taken or not a label, as `Number()` reads "Infinity", "1e5" and "0x10". With no server two devices then had one identifier, and neither the local save nor the export worked | The number is read from a hyphen and digits at the end, and only when it is counted exactly; the count goes on while any device of any type has the label. Past the last exact number it goes on from 1, so that the search ends. Ordinary labels give what they gave | `unit` "a label that only looks like a number", "a project with a camera named C-Infinity"; both failed on the old function |
| F2, test: nothing covered labels in named revisions or on a second floor | A test of two floors and one revision, exported and opened with no server | `unit` "two floors and a revision"; fails when the revision's design is not renamed, and when its snapshot drops labels |
| F3, test: nothing covered `App.jsx` opening a file with `labels: false` | The opened file has a stray label on one camera | `browser` "Labels"; fails without the option |
| F4, test and record: the layout comparison had no test of what it shows | `LayoutComparison` is exported and drawn by the test, with its change list, its marks and its titles. Two rows of the table above are corrected. A title in `RevisionLayout.jsx` is one string now, as React asks of a title | `unit` "the comparison of layouts draws and lists"; fails with a change marked or listed by the wrong value |
| F5, tests that could not fail: the coverage choice was the fallback; a pattern matched the list of choices; only a wall's tooltip was opened | C-02 is chosen; the selected ends are read, a Viewer's lines for a Viewer; the route's, the obstacle's and the wall's tooltips are opened. The test's wall was on a phone still a drawing under way; it is now saved first, and checked to be | `browser` "Labels" (fails with the choice ignored, and with another end selected), "A route or a wall" (fails with an identifier in the route's or the obstacle's tooltip) |
| F6, test: the browser's storage was read for the Editor alone, and for the cameras' identifiers | Read again after the Viewer's walk, for every device's identifier | `browser` "Labels"; fails when the Viewer's page stores the reader's identifier |
| F7, test: two assertions depended on a message that goes after 4.5 seconds | Its timer is held, with `holdTimers` | With five seconds added before them: fails without the hold, passes with it |

After the fixes: type check and build pass; `npm test` 1,739 pass; `device-labels` 6 pass, in Chromium and in the phone project.

## Not verified, and leftover notes

- A real screen reader, a real phone and real Google Maps were not tried. The report's text is proved by the unit test and one page was looked at.
- The design report's references for routes ("R-01") look like the labels of readers. This is older than this story.
- The two notices still say that only buildings and floors are saved, and the header knows nothing of devices: stories 6 to 9; nothing reaches `develop` before story 9.
- The whole suites were not run; CI runs them.
