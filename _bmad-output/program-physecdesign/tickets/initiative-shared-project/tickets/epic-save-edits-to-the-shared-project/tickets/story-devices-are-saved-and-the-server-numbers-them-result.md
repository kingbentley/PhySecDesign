---
title: "Devices are saved, and the server numbers them"
ticket: 6
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "168dae29c6142089c0500954cb17b04e3be62aab"
---

# Devices are saved, and the server numbers them: result

Paths are under `site-studio/`. A device that an Editor places or changes is saved by itself, with all its values, through the path that walls use. The server gives its label. Until it has, the page shows a guess such as "C-02 · provisional", and makes no project file and no report. A saved device cannot be removed. A floor with no drawing opens at the items on it. The data format stays 1. The package with no server behaves as it did.

## Verification & AC Proof

`store` is `server-tests/project-devices.test.ts`, `random` is `server-tests/project-save-devices.test.ts` (the page's queue, two members at once), `browser` is `browser-tests/project-devices.spec.mjs`, `unit` is `tests/device-labels.test.mjs`; each test is named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-32, 33 | `server/project-room/savedItems.ts`; `shared/deviceRules.ts`, `nextDeviceLabel` | `store` "two pages that add a camera at once", "the number is one above", "a request sent again", "a label that is sent"; `browser` "Two members" | Pass |
| E01-REQ-35 | `shared/deviceRules.ts`; `src/projectModel.js`; `src/sync/SavedText.jsx` | `store` "design intent and notes of three lines"; `unit` "a shared project's design intent and notes keep their line breaks"; `browser` "A drag, an aim" | Pass |
| E01-REQ-36, 58 | `isUnsent` in `src/sync/saveQueue.js`; `removeDevice` in `src/App.jsx` | `random` "removable until its request goes", "not removable once a newer addition", "removable when its addition was refused"; `browser` "A camera whose addition was refused", "A Viewer sees" (with no server) | Pass |
| E01-REQ-41 | `openAt` in `src/App.jsx` | `browser` "The map opens", "A device of a floor with others" | Pass |
| E01-REQ-59 | `withNumbers` in `src/sync/itemKinds.js`; `onNumbered` in the queue | `random` "the label of the reply", "a guess that gives way", both random runs; `browser` "A number is marked" | Pass |
| E01-REQ-60 | `unfinishedNumber` in `src/deviceLabel.js`; `exportPortableProject`, `buildDesignReport`, `ReportExportPanel.jsx` | `browser` "While a camera's number is provisional" | Pass |
| E01-REQ-02, 19, 20, 62 to 64 for devices | `CameraControls.jsx`, `CapacityPanel.jsx`, `SavedText.jsx` over `src/sync/typedValues.js` | `browser` "Each number and text of a camera and a switch" | Pass |
| E01-REQ-01, 03, 07 for devices | The queue; the slider holds its value until let go | `browser` "A drag, an aim": one request each, the lens with its angle | Pass (Chromium) |
| E01-REQ-11 for devices | `wrongDeviceValue` in `shared/deviceRules.ts`, checked by the store on the whole device | `store` "an addition with one is refused", "a change that breaks a rule" | Pass |
| E01-REQ-13 | 5,000 on a floor | `store` "the 5001st device" | Pass |
| E01-REQ-14 to 18, INV-1 | The gate and the log, unchanged | `store` "an addition and a change by every kind of caller", "a token's texts", "a change from an old version" | Pass |
| E01-REQ-22 | `placeOf`; `goToUnsaved` | `browser` "The map opens" (the list), "A device of a floor" (Locate) | Pass |
| INV-2 to INV-4 | The queue | `random`, both runs; `browser` "The map opens" (someone else changed the camera) | Pass |

**Extra check, high risk: random runs.** Two members, each a page with its queue and numbering as the workspace has them, against a store that does what the server does, 200 random steps each: replies made and not made, lost, late or unreadable, the server updating, every stop, requests grown too old, a full floor, removals. At every step no label is on two devices of a page or of the store (this was true only of the model, which drew every answer at once; the page could show one number twice, which the separate review found, below), a device with no line is in the store with its label and values, and no value of the other member's is written over unseen. 2,500 seeds pass where each edits their own devices, and 2,500 where both edit three. The walls' two random kinds pass 2,500 seeds each too. The committed runs are 150 of each.

**Faults put in and taken out again**, each making its test fail:

- Store (6): numbers not taken from the project; a label accepted in a change; no rule between target and mounting height; line breaks refused; no check of the whole device on a change; the floor's limit off by one.
- Page's queue (7): guesses not giving way; a reply's label not told; removal offered on its way; removal offered while an addition may still arrive; a numbering taken for an edit; a drag not counted; an old refusal kept over a newer addition.
- Browser (9): every device numbered 01; a message naming the guess; files made while provisional; removal always offered; Enter not leaving a number field; a held slider committing; the map not opening at items; the floor's fit overriding the device gone to; no removal with no server.

**Changed tests, for behaviour that changed on purpose:** the notices (`projects`, `shared-project`, `view-only`), the empty list's line (`unsaved-list`), the toast of a placement and "nothing is sent" (`device-labels`), a device added beside an old draft is now saved (`shared-project`), and the kept handler of "Remove device", which a saved device no longer has, is the status choice's (`view-only`).

Checks on the final code: type check and build pass; `npm test` 1,740 pass; `npm run test:sites` 4 pass; the server files named `project-*` with `token-routes`, `gate-routes`, `api` and `route-classes`: 445 pass, 6 skipped, none of them this story's. In Chromium `device-labels`, `save-state`, `save-settles`, `unsaved-list`: 59 pass; `project-walls`, `view-only`, `shared-project`, `pending-input`: 44 pass; `project-changes`, `project-page`, `session-in-place`, `project-data`, `projects`, `window-messages`: 150 pass; `project-devices`: 9 pass. In the phone project (WebKit) `project-devices` and `device-labels`: 11 pass, 1 is for the desktop alone.

**Looked at** in the built app at 1280 and 375 px: two Editors and a Viewer; provisional numbers, the blocked export, a saved project, a second member after a reload, a refused change and the list, the Capacity window, the view-only page and the package with no server. No page error.

## Separate review

A fresh review of the built part found the faults below (the reviewer's numbering). All are fixed. `queue` is `server-tests/project-save-devices.test.ts` (with `project-save-settles.test.ts` for walls), `browser` is `browser-tests/project-devices.spec.mjs`, `unit` is `tests/device-labels.test.mjs`. "Seen to fail" means on the code before the fix, or with the fault put back.

| Finding | What was done | Proof |
| --- | --- | --- |
| M1: "Remove device" offered for a device that a reading had named | `meet` in `saveQueue.js`: an item that the page took the store to have nothing of, and that a reading names, is decided by the same rules as a reading made for it (`decide`). At version 1 a later edit goes on as a change; changed by someone else, it says so and is not written over | `queue` "an addition that arrived late", "one that someone else has changed since"; seen to fail; random seeds 388 and 1139 |
| M2: the click on "Remove device" lost while a field held typed text | The button takes no focus on a press (`preventDefault` on mouse down). By keyboard the field waits while the focus is on the button, and commits if it goes on from there (`data-keeps-typed`, `typedValues.js`). The text goes with the device | `browser` "A refused camera is removed by a press" (a 120 ms mouse press, a tap on the phone, and the keyboard); seen to fail. This held for a press shorter than the field's two seconds and for a button that stayed: see the second separate review, F1, F3 and F5 |
| M3: "Saved" for a value put back while the earlier change may still arrive | The queue keeps every change that a reading did not find (`sentBefore`, a list) until the item is saved; their keys are sent also when the value is the store's (`changeOf`). A refusal does not clear them. Where nothing else differs, the line says "may have been saved", not "not saved:" | `queue` "a value put back", and the wall's "is sent, on the version there is"; seen to fail; random seed 1816. Three parts of the fix could be undone with every test passing, and the line was wrong while the person was barred: see the second separate review, F2 and F6 |
| M4: the screen reader's line kept a number that became another's | News names a device with a provisional number by its kind | `browser` "The line for a screen reader", and the live region is now watched by "A number is marked"; `unit`; seen to fail |
| M5: every addition of an operation read every label | The labels are read once for the operation and each new one is added to that list; a change or deletion of a device in the same operation reads again | `server-tests/project-devices.test.ts` "an operation with many additions": one reading for 20 additions, 20 with the fault |
| M6: two guesses could show one number | `withPlaced` in `itemKinds.js` works the guess out inside the state updater | random seeds 4 and 1024 with the guess worked out from the page as last drawn, the random page now drawing answers late; `unit` |
| M7: test gaps | A reading that names another member's device; the random page takes states in late, refuses a place, fills and empties the floor and puts values back; the held marker and `unnumbered`; the angle at 0.101 and 0.099 | each seen to fail with its fault, but the angle, which the code had right |
| L1: the slider stayed held | Other buttons are ignored; leaving the field lets go | `browser` "The bearing slider"; each seen to fail |
| L2: Enter did not send the slider | It does | the same test |
| L3: a redrawn map left a device held | Both maps call `onDeviceHeld(null)` where they clear or destroy markers. Leaflet itself ends a drag when a marker is removed; Google does not | `browser` "On Google Maps a drag" (stand-in); seen to fail |
| L4: the taken labels only grew | A `Map`, one entry per label, filled in a loop (`takeLabels`) | `unit` |
| L5: "notes" are lost | "survey notes" in the notice and the empty list | the tests that hold the text |
| L6: a device past 180 degrees stopped an analysis area | A shared project checks the drawn area alone (`normalizeArea`). Zones and notes were checked one at a time already, and routes and the plan are not checked so | `browser` "An analysis area"; seen to fail |
| L7: the comment about saved values | Corrected | - |
| L8: two lists of camera values; the header comment; "Fit plan" and the logo | One list, from `shared/deviceRules.ts`; comment corrected; both show a floor's items where it has no drawing | `browser` "Fit plan"; seen to fail |
| G: Google's zoom limit after a late `fitBounds` | One place is set with `setCenter` and `setZoom`. Otherwise the limit is applied at once and again at the next idle, unless the person or the app has moved the map; no listener is left after that | `browser` "On Google Maps one place" (the stand-in's `fitBounds` is now late); seen to fail |

**Looking again through the queue** for what the page believes after a reading made for another item: an addition refused as more than the floor or the project holds, and since arrived, is now taken in too (it was the second half of an accepted limit, for the cases a reading names). Left as they are: an item that the page has removed and a reading then names stays in the store (the accepted limit of 2026-12-25, until story 2.4); a saved item that a reading shows as changed or deleted by someone else is not looked at until the page sends an edit of it (story 2.4).

**Ruling (Claude, orchestrator, 2026-12-25):** the project file and the report go on trimming the spaces around a text and writing one kind of line break; only the comment in `src/projectModel.js` that said a saved value is never changed there was wrong.

**Not verified:** real Google Maps (both Google fixes rest on the stand-in map script); a real phone and a real screen reader; a touch press on a real device. Keyboard removal is tested in Chromium alone.

Checks after these fixes: type check and build pass; `npm test` 1,743 pass; `npm run test:sites` 4 pass; the server files named `project-*`: 308 pass. The random kinds of the queue (devices, walls and story 2's walls) pass 2,500 seeds each; the committed runs are as before, with the seeds at which M1 and M3 were found added. In Chromium `device-labels`, `project-devices`, `save-settles`, `save-state`, `unsaved-list`, `project-walls`, `view-only`, `shared-project`, `pending-input` and `projects` pass; in the phone project `project-devices`: 14 pass, 4 are for the desktop alone.

## Second separate review

A second fresh review of the built part found no fault of behaviour in `saveQueue.js` (about 80,000 simulated runs) and the findings below. All are fixed, in a commit of their own. `unit` is `tests/typed-values.test.mjs` (the hook drawn by React, with no browser), `queue` is `server-tests/project-save-settles.test.ts`, `browser` is `browser-tests/project-devices.spec.mjs`.

| Finding | What was done | Proof |
| --- | --- | --- |
| F1, medium: a text waiting for "Remove device" was never committed where the button left the page focused and the browser sent no `blur` | `typedValues.js` keeps what it waits for, and after each drawing commits when the button is no longer on the page; the listener is taken off then and when the field goes | `unit` "also in a browser that says nothing of that"; `browser` "A text typed in a camera whose removal is focused" (a Tab in Chromium, a programmatic focus in WebKit, whose Tab passes buttons over) |
| F2, medium (tests): three parts of the M3 fix could be undone unseen | Two queue tests | `queue` "three changes that readings did not find", "a refusal between"; each of the three parts undone made one of them fail |
| F3, low: the two seconds could end during a press on "Remove device" and take the button away | The press holds the timers, until 100 ms after it is let go or cancelled, wherever that is | `unit` "while a control that takes the item away is pressed"; `browser` "The two seconds of a typed text that end while the removal" (Chromium) |
| F4, low: the slider stayed held where the last button let go was not the first | It is let go when it was held, whichever button is named; the aim on the map is cleared only then | `unit` "a slider" |
| F5, low: a `blur` as the button was removed could commit a text of a person just made view-only | The listener does nothing for a button that has left the page, and looks again a moment later | `unit` "is kept, not committed, when the control leaves as the person becomes view-only" |
| F6, low, older: "not saved:" was said of an edit that may still arrive, while the person was barred or the queue stopped | See the ruling | `queue` "while the person is barred or the queue stopped"; one older assertion changed with it |
| N1: labels forgotten on a change, which changes no type | Forgotten on a deletion alone, for story 2.10 | - |
| N2: the M2 and M3 rows above claimed more than held | Corrected | - |

**Ruling (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25), by E01-REQ-52:** while an item still has a change or an addition that may arrive and the person is barred or the queue is stopped, the page says that it may have been saved, not "not saved:". A refusal of the values themselves and a line a reading found still come first, and a deletion that was taken back keeps its own reason.

The reviewer's simulation of the queue was run after F6 (15,000 seeds each): with one person it reports nothing; with deletions it reports "not saved: access changed" of a stored item, for deletions taken back, with the same seeds' kinds before these fixes and after.

## What the next stories can reuse

- **A new kind of item** still needs only what story 1 named. A rule that the page and the store share and that needs no zod goes beside `shared/deviceRules.ts`.
- **A value the store gives** (as a label): the queue tells the page with `onNumbered`; `take` knows such a change from an edit by the values being as wanted. `saveAdded` in `App.jsx` leaves labels out of what counts as the person's work.
- **Story 7, references.** A route or a note names a device by its identifier, which is final from the start. "Waiting for ‹device name› to be saved." can use `deviceLabel`, which carries the mark. The device's addition is open while `held === null`; `isUnsent` says whether it may be removed. Saved routes and notes pointed at a removed unsent device must return to their saved ends or place (the epic's ruling); today none is saved, so `removeDevice` still deletes routes and makes notes pins.
- **Story 8, the opening place.** `openAt` uses the items only where `plan.url` is empty: a saved placement without an image must come before them.
- **Story 9, the Capacity window.** Its device fields are saved and held already (`saved` on `CapacityPanel`); retention is not.
- **Story 2.10, deletion.** `deleteItem` names no device; the queue and the list handle a deletion for every kind already. "A number is not used again" needs the store to remember labels, as `nextLabel` counts the devices there are.
- **Tests:** `addCamera` in the browser spec adds a device through the API; `random` has a page with its numbering for queue tests.

## Rulings (Claude, builder)

- **The store's ruling on labels** is the orchestrator's, in the epic's notes.
- **The mark is part of the label as shown** (`deviceLabel`), so every place that shows a label shows it, and a screen reader reads it. The number itself is `bareLabel`. A message about a placement names no number in a shared project: "Camera placed on Ground floor." Cost if wrong: wording.
- **The line for the file and the report** reads "C-01 · provisional has no final number yet. …": the device's name is its label as shown.
- **Guesses give way also to numbers a reading found** on devices that the page does not show.
- **Texts are counted as the prototype counts them** (`String.length`), so that an exported file never cuts one. Names, model and mounting take no control character; design intent and notes keep line breaks and tabs. A pasted control character becomes a space on the page.
- **A shared project's file and report keep the line breaks** of design intent and notes. A project with no server is exported as before, and opening the file there joins the lines, as before. Cost if wrong: two lines.
- **Values of the other types are flat** (`poeWatts`, `copperPorts`, …) rather than one `capacity` object, so that a change carries the changed values alone.
- **A height or a sensor width that would change another value** is not sent by the two seconds, only when the field is left. The same for copper ports below the PoE ports.
- **The bearing slider** shows where it is, on the map too, and sends on release.
- **A newer addition left without an answer takes away what was refused of an earlier one**, so removal is not offered then.
- **The notices and the empty list** name what is saved now and what is not; story 9 owns their final wording.

## Review

Medium: three fresh reviewer subagents, each asked for on model `opus` at medium effort. All reported Claude Opus 5.6; none could confirm the effort, and one thought it low. They had: the store, the shared rules and the page-to-store contracts; the queue and the numbering; the screens and browser tests.

| Finding | Outcome |
| --- | --- |
| Medium: the file and the report turned saved line breaks into spaces | Fixed; `unit` |
| Medium: Enter on an invalid number left it in the field while the page said Saved | Fixed; `browser` |
| Medium (test): no device field was shown to save after two seconds | Added to `browser` "Each number and text" |
| Low to medium: going to a device on another floor could end on the whole floor | Fixed; `browser` "A device of a floor" |
| Low: removal offered after an old refusal, while a newer addition may arrive | Fixed; `random` |
| Low: a label coming in kept a floor just added from being opened | Fixed in `saveAdded`; not tested: it needs a camera's answer to come during a floor's save |
| Low: the bearing slider no longer showed where it was | Fixed; `browser` "A drag, an aim" |
| Low: with no server, Google's "Fit" stopped at zoom 20 | Fixed; no test: the stand-in map does not zoom |
| Low: the store's comment did not say what a restore does to devices | Added |
| Low (tests): a title claimed a check it did not make; two waiting fields, a second member and removal with no server were not tested | Tested or corrected |

Nothing was rejected.

## Not verified, and leftover notes

- Real Google Maps was not tried. There the one-item view relies on the zoom being read right after `fitBounds`.
- A real screen reader and a real phone were not used. The drag, aim and slider test runs in Chromium alone.
- Two switches of floor within a quarter of a second can leave the map at the first floor's zoom, as Leaflet passes over a zoom while it zooms. Older than this story; owner story 3.1, the project frame.
- The exported file trims the spaces around a name, as `normalizeProject` always has.
- A project with very many devices reads every label to number a new one; not measured. Owner: story 2.11.
- The user manual describes a design kept in the browser; only one note on devices was added, and the PDF was not rebuilt (`deferred-work.md`).
- Routes, zones, notes, analysis settings, placement and retention are not saved: stories 7 to 9; nothing reaches `develop` before story 9.
- The whole server and browser suites were not run; CI runs them.

After the last fixes above, the state handling was looked at again by the whole-story review of 2026-12-26 (a random test of the real queue against the real store, 115 runs of 70 edits, no disagreement).
