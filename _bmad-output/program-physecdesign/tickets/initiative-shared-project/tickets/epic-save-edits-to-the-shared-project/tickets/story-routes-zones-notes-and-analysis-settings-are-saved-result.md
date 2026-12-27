---
title: "Routes, zones, notes and analysis settings are saved"
ticket: 7
status: done
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "b77ff80"
---

# Routes, zones, notes and analysis settings are saved: result

Paths are under `site-studio/`. A cable route, a security zone, a survey note and a floor's analysis settings are saved by themselves, through the path that walls and devices use. An edit that names a device which is not saved waits for it. Removing such a device deletes nothing that is saved. A shared project's note takes no photo and a saved note has no "Delete note". The data format stays 1. The package with no server behaves as it did.

## Verification & AC Proof

`store` is `server-tests/project-drawn-items.test.ts`, `queue` is `server-tests/project-save-drawn.test.ts` (its random run has two members at once), `browser` is `browser-tests/project-drawn.spec.mjs`; each test is named by its first words.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E01-REQ-01, 04, 09 for these kinds | `shared/savedItems.ts`; `server/project-room/savedItems.ts`; `ITEM_KINDS` in `src/sync/itemKinds.js` | `store` "is added, changed and read by a second member"; `browser` "A route, a zone, an analysis area and a note are saved" | Pass |
| E01-REQ-02, 03, 20: waypoint, zone corner, area corner | The queue; `MapCanvas.jsx` passes a handle on when it is let go | `browser` the same test: one request each | Pass |
| E01-REQ-02, 20, 62 to 64 for these kinds | `RouteInspector.jsx`, `ZoneInspector.jsx`, `CombinedCoveragePanel.jsx` over `src/sync/typedValues.js` | `browser` "A zone's name and percentage", "A zone's name and a route's slack are saved after two seconds" | Pass |
| E01-REQ-22 | `placeOf`; `goToUnsaved` in `src/App.jsx` | `browser` "Unsaved analysis settings, a route, a zone and a note are chosen"; `queue` "the list goes to each" | Pass |
| E01-REQ-04: analysis settings at versions 1, 2, 3 | `analysis` in `ITEM_KINDS` | `store` "a height, an area and the default area again"; `browser` "A zone's name and percentage" | Pass |
| E01-REQ-04: two first settings at once | `check` in `server/project-room/projectItems.ts`; `decide` in `saveQueue.js` | `store` "of two pages that make a floor's first settings"; `queue` "a floor's first settings made by two pages", "a first addition of settings that was lost" | Pass |
| E01-REQ-12 | `checkDevices` in `server/project-room/savedItems.ts` | `store` "a route to itself, to a device of another floor" | Pass |
| E01-REQ-28 | `awaited` in `saveQueue.js` | `queue` "a route and a note on a camera whose answer is held back", the random run; `browser` "A route and a note on a camera" | Pass |
| E01-REQ-28: the camera refused, then removed | `withoutDevice` in `itemKinds.js` | `queue` "with the camera refused both stay waiting"; `browser` the same | Pass |
| E01-REQ-28, 58, INV-3: a saved route goes back | `withoutDevice`; `stored` in `saveQueue.js` | `queue` "a saved route and a saved note pointed at a camera"; `browser` the same, which counts requests | Pass |
| E01-REQ-45, 36 | `SurveyInspector.jsx` | `browser` "The note form of a shared project" | Pass |
| E01-REQ-11, 13 to 18, 35 for these kinds, INV-1 | `shared/savedItems.ts`, `shared/itemLimits.ts` | `store` "each is refused naming the field", "one more", "an addition and a change of each kind", "a token's texts" | Pass |
| INV-2 to INV-4 | The queue | `queue` "an item of each kind that someone else changed first"; `browser` (a zone) | Pass |
| E01-REQ-41 for these kinds | `itemPoints` in `src/App.jsx` | `browser` "A floor with a zone and nothing else" | Pass |

**Faults put in and taken out again**, each making its test fail: no waiting; a saved route or note deleted with a removed device; another page's settings taken for this page's own; no reference check in the store; values naming a device the page does not have; a deletion taken back with the removed device; no reading after a refused first addition of settings; an open note counted as edited; a zone's message that stays; the floor not opening at a zone.

**Changed tests, for behaviour that changed on purpose:** the notices and the empty list (`projects`, `shared-project`, `unsaved-list`, `view-only`); `view-only`'s design has no survey photo, and `editing-controls.mjs` takes the photo controls and "Delete note" as shown with no server only; `device-labels` passes over the save mark in a note's row.

Checks on the final code: see **Checks**.

## Checks

On the final code (commit 7bdc23c):

- `npm run typecheck` and `npm run build`: pass. `npm test`: 1,749 pass. `npm run test:sites`: 4 pass.
- Server files named `project*`: 371 pass.
- Random queue suites at 2,500 seeds each (devices, walls, drawn items): 143 tests pass.
- Chromium, `npm run test:browser:built`: `project-drawn`, `project-devices`, `device-labels`, `project-walls`, `shared-project`, `projects`, `unsaved-list`, `save-state`, `save-settles`, `pending-input`, `project-changes`, `project-page`, `session-in-place`, `project-data`, `window-messages`, `may-have-been-saved` and `view-only` pass.
- Phone project (`webkit-iphone`): `project-drawn` 8 pass; `project-devices`, `device-labels`, `projects` and `unsaved-list` pass. In `shared-project` two tests fail ("Earlier draft", "On this page only": the map never stands still for a click) and in `view-only` one fails ("Every control": no "Obstruction 1" in the list). All three fail the same way on `b77ff80`, the commit before this ticket, on this computer. The other tests of both files pass. So `view-only`'s check of every control is shown in Chromium alone.

## Rulings (Claude, accepted on the product owner's instruction)

- **Limits are the prototype's**, and texts are counted as it counts them (`String.length`), so that a file never cuts one: route name 100, 500 waypoints; zone name 80; note title 100, text 5,000, 12 measurements with a label of 80.
- **A measurement's label is an entered text** with its source. A change sends the whole list; a row whose label was there keeps that label's source, each old row counted once.
- **Analysis settings** are named by their floor. A second addition is refused as changed. One found in the store with the very values the page sent is taken as the page's own, as nothing tells them apart and nothing is lost.
- **The waiting line names the device by its name**, or its kind, never by its provisional number.
- **A refused reference** reads "not saved: it names a device that is not on this floor.", a route to itself "not saved: it joins a device to itself."
- **Removing a refused or unsent device**: a route or note that the store has or may have goes back to the devices or place it had there, and its other unsaved edits stay. Values that name a device the page does not have are passed over. The message says "Its other routes and notes are back at their earlier devices or places.", not that they are saved.
- **A form or a drawing writes back only what was changed in it**, so that another person's or an agent's text is not rewritten.
- **An open note with no edit** takes what the store holds; only a form with an edit counts as in use. A shape or path held by a handle counts too.
- **A floor with no drawing opens at these items too** (E01-REQ-41 says "its saved items").
- **A control character in a new route's name** becomes a space, and a route takes no 501st waypoint, with a message.
- **The notices and the empty list** name what is saved now; story 9 owns their final wording.

## Review

Medium: three fresh reviewer subagents, each asked for on model `opus` at high effort, as the product owner instructed. All reported Claude Opus 5.6 (`claude-opus-5-6`); none could tell its effort. They had: the shared rules, the store and the page-to-store contracts; the queue, the item kinds and removal; the inspectors, `App.jsx`, texts and browser tests.

All findings were fixed. None was rejected.

| Finding | Fixed in | Proof |
| --- | --- | --- |
| Medium: removing a device could point a route at a device the page does not have; a deletion taken back could show a removed one | `keptValues` in `saveQueue.js` | `queue`, two tests; seen to fail |
| Medium: a floor with only zones, pins or an area did not open at them | `itemPoints` | `browser`; seen to fail |
| Medium: a zone's error stayed beside a saved value | `ZoneInspector.jsx` | `browser`; seen to fail |
| Medium to low: a saved note said "not saved" because it was open | The form says when it holds an edit, and takes the page's note while it holds none | `browser` "An open note"; seen to fail |
| Low: late first settings called someone else's | `settle` reads the project | `queue`; seen to fail |
| Low: removal could claim a save not known, and lose a route put back but not yet drawn | New wording; asked as the state is worked out | wording by `queue` and `browser`; the second is not tested |
| Low: a Viewer saw no mark or reason on a note | `SurveyNoteView` | not tested |
| Low: a tab in a new route's name; a 501st waypoint | `saveRoute`, `pickRoutePoint` | not tested |
| Low: the new panel key lost focus, also with no server | The key is on the two typed fields | `shared-project`, `view-only` and the route tests pass |
| Low: a held handle could write back an old shape; a long route name fell under its icon | `MapCanvas.jsx`; `save-state.css` | not tested |
| Low: the page's limits were a second copy; README left out two rules | `projectModel.js` and `survey.js` read `itemLimits.ts`; README | `npm test` |
| Low (tests): no two-second commit or refusal message was shown | A new test | `browser` |

## Leftover notes

| Note | Verdict |
| --- | --- |
| Ticket 6: removal of an unsent device still deletes routes and makes notes pins | Done here |
| Ticket 6: the waiting line could use `deviceLabel` | Not taken: the ticket asks for the device's name |
| A route or a note that someone else changed or deleted is not looked at until the page sends an edit of it | Story 2.4 |
| An item that only the store has (added elsewhere) is not shown | Story 2.4 |
| The opening place: a saved drawing placement must come before the items | Ticket 8 |
| Retention is not saved; the manual's statements on where a design is kept, and its PDF | Ticket 9 |
| Survey notes become entries that cannot be edited; photos | Stories 2.16, 2.17 |

## What the next tickets can reuse

- A kind with no list of its own on a floor gives `read` and `write` in `ITEM_KINDS`; a kind that names devices gives `names` and `withDevicesOf`; a kind named by its floor gives `namedByFloor`. Ticket 8's placement is named by its floor and needs the same store check as `analysis` (`check` in `projectItems.ts`), which now names `analysis` alone.

## Not verified

- Real Google Maps: the handle reports and the saving of its shapes rest on the Leaflet tests.
- A real phone and a real screen reader. Which browser files ran in the phone project is under **Checks**.
- The whole server and browser suites; CI runs them.

## Separate review

A separate review of `b77ff80..a14b064` ran on 2026-12-25 (`bmad-code-review` at medium depth, two reviewer subagents, both reporting `claude-opus-5-6`). Its findings are fixed in one commit. Each new unit and server test was seen to fail with its fix or its guard taken out.

| Finding | What was done | Proof |
| --- | --- | --- |
| M1: a field kept its old text after another person's value was taken in, and the next key wrote over theirs | `typedValues.js` shows the item's value when it changes under a text that was passed on. Values are compared as the field shows them, so a rounded number does not redraw the field. `SavedText` replaces a control character as it reads, so the field's own value coming back changes nothing in the field (E01-REQ-64) | `typed-values` "a text that was passed on while its field is still in use", two tests |
| M2: nothing covered the guard that keeps an edited note form from writing over someone else | The form hands `onSave` the note it began from, and `saveSurvey` tells the changes from that | `shared-project.test` "a form writes back what was changed since it began"; `project-drawn` "An open note with text typed in it" |
| L1: a release that was not heard stopped the two-second save in every field | A press also ends on a mouse release, the browser's menu, its own drag and the window losing the focus | `typed-values` "a press whose release is not heard" |
| L2: a second press within 100 ms of a release was not protected | The pending run is put off again | `typed-values` "a second press just after a release" |
| L3: changing one measurement rewrote the other labels and lost their source | `keptLabels`: an unchanged label stays as it was saved | `shared-project.test` "a measurement's label that was not changed" |
| L4: four guards had no test | A test for each | `project-save-drawn`: "a route added without an answer", "a change of the floor that is none of its settings", "settings of this page that were made"; `typed-values` "is committed once they may edit again" |
| L5: README and the manual said that removing a device always removes its routes | Both say what a shared project does | Read |
| Ruling asked: removing a refused device also dropped an edit of the route's other end | Fixed, see the ruling below | `project-save-drawn` "the other end of a saved route" |
| The random drawn-items run did not start from a store that two members edit | A second run does, with a placement in it, and three more checks: nothing reads Saved that the store never held, nothing is deleted over a change the page never showed, and nothing waits for a device that is saved | `project-save-drawn` "the same over a store that holds devices" |

**Ruling (Claude, orchestrator, accepted on the product owner's instruction, 2026-12-25, by INV-4):** when a refused or unsent device is removed, a route gets back only the end that named it; an edit of its other end stays, unless the two ends would then be the same device, when both go back.

Checks: `npm test`, type check, the server files `project-save*` and `project-drawn` in Chromium and `webkit-iphone` pass with this commit. The browser test of M2 was seen to fail with the form not said to hold an edit; with that wiring lost, `saveSurvey` comparing with the note as the form began is a second guard, held by the unit test of `editedFields`.

Not verified: a real context menu or a window that loses the focus during a press, and Safari's focus on a real phone.

## Found at the merge of `develop` (2026-12-26)

Two tests of `server-tests/route-classes.test.ts` ("have no key that names an actor" and "would catch an actor-named key") failed from `d748043`, this ticket's build: a cable route's `via`, its waypoints, has the name by which the guard knows the access token a change came through (story 1.8, D-8). They were found when `develop` was merged, because only the `project*` server files had been run.

**Ruling (Claude, accepted on the product owner's instruction, 2026-12-26):** the field keeps its name. The guard excepts it by its exact place and shape alone: in the input of `projectChange`, `via` in the values of a route change, holding map points. A `via` anywhere else, or of another shape, and every other actor key still fail; a test plants each. Cost if wrong: the field is renamed before release.

After the last fixes above, the state handling was looked at again by the whole-story review of 2026-12-26 (a random test of the real queue against the real store, 115 runs of 70 edits, no disagreement).
