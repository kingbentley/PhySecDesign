---
title: "Every unsaved edit can be copied"
ticket: 3
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "9ffa397fb26409a6385d0162d02d08f718b3bf7e"
---

# Every unsaved edit can be copied: result

Paths are under `site-studio/`. Each Unsaved item in the list of the save status has a Copy button, and a list with two or more of them has "Copy all" above its rows. A pressed Copy says "Copied.". Where the browser does not let the page copy, the text is shown in a field, selected.

## What is where

- `src/sync/unsavedText.js`: `unsavedText(entry, deviceLabel)` and `allText(texts)`. The entry is `{ item, kind, name, place, reasons, values, page, isDeleted, deletionNotSaved, typed }`. It needs no page state, so kept edits (stories 5 and 6) can be given to it.
- `src/sync/CopyText.jsx`: `useCopying()`, `CopyButton` and `CopyRefused`. They draw one row's Copy, "Copy all" and the field.
- `src/sync/saveQueue.js`, `unsaved(item)`: the values of an item that the store does not have as the page has them.
- `src/sync/typedValues.js`, `texts(item)`: the texts typed and not committed, also those kept.
- `src/App.jsx`, `textOfUnsaved`: puts the three together for a row of the list.

## The text form

Lines, in this order: the kind and name (the name alone where it is the kind), the building and floor, each reason of the list, "its deletion was not saved" or "deleted", each value as `Name: value`, then each typed text as `Field: “text”`. "Copy all" joins the texts with an empty line. An addition has every value; a change has the changed values alone. A drawing's opacity is in percent, as its slider has it ("68%"). An item that someone else deleted has every value. A text with line breaks, and a list, start on the line under the name. An empty text is "left empty".

Example:

```
Wall: North
Building A · Ground floor
not saved: the server did not accept the height.
The height: 4
```

### The values of each kind, read against `ITEM_KINDS`

`tests/unsaved-text.test.mjs` holds one expected text for each kind with every value.

| Kind (title) | Values, by name | Words in place of codes |
| --- | --- | --- |
| `placement` (Drawing) | The latitude, The longitude, The width, The height, The rotation, The opacity (in percent), Whether it is shown, Whether it is locked, The plan name, The file name, The PDF page (File name, Page n of m, Page label, Page size, Image size) | Yes, No, none, "68%" |
| `device` (Camera, Reader, Light, Door contact, Sensor, Intercom, Switch, Cabinet) | Its type, The name, The position (latitude, longitude), The bearing, The mounting height, The field of view, The analysis distance, The lens, The catalog entry, The model, The mounting, The design intent, The installation notes, The installation status, The sensor width, The aspect ratio, The tilt, The target height, The stream resolution, Whether it needs a switch port, The PoE allocation, The stream bitrate, The recording time, The copper ports, The PoE ports, The total PoE budget, The max PoE per port | type, catalog entry's name, "Proposed · include in materials" or "Existing · retain on plan", 16:9 or 4:3, Yes, No |
| `obstruction` (Wall, Solid obstruction) | The name, The height, The outline (one position to a line), Whether it blocks views, Its type | Wall, Solid obstruction, Yes, No |
| `route` (Cable route) | The name, The first device, The second device, The path, The cable type, The slack | device labels, cable names, none |
| `zone` (Security zone) | The name, The zone type, The DORI target, The required coverage, The outline | zone and DORI names, "No requirement" |
| `note` (Survey note) | The title, The installation notes, The measurements (`label: value unit`), The place of the note | "device C-01" or a position |
| `analysis` (Analysis settings) | The analysis area, The target height | "the default area" |
| `capacity` (Capacity settings) | The retention | |
| a building or a floor | The name | |

A typed text that the browser gives no text for (a half-typed number) is "not a number".

## Decisions (Claude, on the product owner's instruction)

- Values are written without units, as the list writes a typed text. A number is written as the page holds it.
- A value that was sent and not saved since is listed also when the page put the old one back: the store is not known to hold it. A definite refusal takes it off the list again.
- A change to an item that someone else deleted lists every value: the store has none of them.
- A device's position is one value by name, so both halves are written when either is not saved.
- A device that is not on the page and a catalog entry that the page does not know are called so, never by identifier.
- "Copied." goes when the text changes, at the next key typed anywhere, at another Copy, and as the list closes. The clipboard holds one text.
- The shown text is a picture of the moment Copy was pressed, and its line says so: "Copying is not allowed here. This is the text as it was when you pressed Copy: select it and copy it." (Ruled on 2026-12-28, "After part 3: the shown text" below, which replaces the earlier rules of a text that goes and a typed value that waits.)
- A drawing's opacity is given in percent ("68%"), with no tail that the multiplying leaves; a half-typed one the same way. (The agent that runs the story ruled it.)
- The Copy buttons have no name of their row in their label. Each is described by its row's name, so that "North" still names the row's own button.
- `every-control.spec.mjs` has no use for them: its walk has nothing unsaved. Its header names `copying.spec.mjs`, and `editing-controls.mjs` lists them in `WITH_UNSAVED`, which `unseenReading` leaves out.

## Verification & AC Proof

`B` is `browser-tests/copying.spec.mjs`, `U` is `tests/unsaved-text.test.mjs`, `S` is `server-tests/project-save-unsaved.test.ts`.

| ID | Implementation | Executed Test / Command | Observed Result |
| --- | --- | --- | --- |
| E03-REQ-14 | `SaveStatus.jsx`, `CopyText.jsx` | B "A wall and a note refused"; "A half-typed height" | Pass |
| E03-REQ-15 | `SaveStatus.jsx`, `allText` | B "A wall and a note refused"; "then the role lost"; U "several texts" | Pass |
| E03-REQ-16 | `unsavedText.js`, `saveQueue.js` `unsaved`, `typedValues.js` `texts` | U (all); S (all); `tests/typed-values.test.mjs`; B "A deletion without an answer" | Pass |
| E03-REQ-17 | `CopyRefused` | B "No clipboard, and one that refuses" (1280, 375); "Without a clipboard, a half-typed height"; "A text shown to be copied by hand goes" (two); "From the shown text back into the height"; "A second Copy"; `tests/typed-values.test.mjs` | Pass |
| E03-REQ-19 | The list as built | B "then the role lost" | Pass |
| INV-5 | Reasons as the list has them | B "A wall and a note refused" (the text of an edit without an answer holds no "not saved") | Pass |
| Layout at 1280, 375, 320, a name of 100 letters | `save-state.css` | B "A name of 100 letters" (44 px under 850 px, nothing cut off, axe, shared classes) | Pass |
| No Copy while Saving; no Copy all for one; none when empty | `SaveStatus.jsx` | B "A wall and a note refused"; "A half-typed height" | Pass |
| Focus while typing; a row that goes | `SaveStatus.jsx`, `CopyText.jsx` | B "A half-typed height" | Pass |

## Runs

On the final code: type check and build pass; `npm test` 1,938 pass; the server tests `project-save*` and `project-changes-client` 242 pass.

- `copying.spec.mjs` and `unsaved-list.spec.mjs`: 31 pass in Chromium; 27 pass and 4 skip by design in WebKit.
- `connection.spec.mjs`: passes in both projects, on the code before the last change to `SaveStatus.jsx`, which acts only while a text that could not be copied is shown.
- Before the reviews' last fixes: `save-state`, `every-control`, `view-only` and `connection` in both projects; `session-use`, `session-in-place`, `save-settles` and the three tests of `project-devices`, `project-drawing` and `project-drawn` whose row selector changed, in Chromium. One test of `session-use` failed with `net::ERR_NO_BUFFER_SPACE` as it opened the page, and passed alone.

**Faults put in and taken out again**, each making a test fail: `tried` not looked at or not kept; every value given for a change; a deletion that was taken back not said; half a position; numbers rounded and texts cut; a device by its identifier; typed texts left out; the focus taken from the field as Copy is pressed; the field's text not selected; Copy at a row being saved; no 44 px on a phone; a row's Copy not counted as its row for the focus; "Copied." kept over a changed text; Escape closing the list under the field; "Copy all" for one item; the focus taken from a field for a refused copy; "Copied." kept while typing on; the shown text kept after its item changed; the field gone back into taken as left; a second refused Copy dropping the shown text at once; another window counted as leaving; a value name added with no field entry; the opacity not in percent.

## Review

Build review at medium depth, one reviewer on Opus 5.6 (`claude-opus-5-6`), started with effort high (the reviewer cannot see its effort): 0 high, 2 medium, 6 low. All eight were fixed.

1. Medium, "Copied." stayed while the same field was typed in further: it goes at the next input.
2. Medium, without a clipboard the field being typed in lost its text, and the shown text stayed after it stopped being true: the two decisions above.
3. A value refused for good and put back was copied with a later change.
4. A half-typed number was copied as "left empty".
5. In `main.jsx`, a `session-changed` message did not forget the read under way, so the page's reading made again could join one sent before it: it does now. No test of its own.
6. `every-control.spec.mjs` did not say where the new controls are checked.
7. A comment of `App.jsx` was parted from its function.
8. The refused path had no test for a row that goes: two browser tests.

A check of these fixes (of `b371d19`, a fresh agent on Opus 5.6 started with effort high, by reading) found them made but for the second, with 1 medium and 1 low more: going back from the shown text into the field took the typed text as left, and a second Copy left it with nothing to take it. Both are fixed, in one commit with the findings of the separate review.

## Separate review

Of `9ffa397..b371d19`, by a fresh agent on Opus 5.6 with one review subagent, started by the agent that runs the story: no missing value and no change to what is sent; 3 medium, 3 low, 1 optional. All fixed in one commit, each new test seen to fail on the fault.

1. Medium, a second press of Copy stranded a half-typed value: the shown text stays until the new answer is known.
2. Medium (INV-5), the shown text stayed after its lines were no longer true: it goes once its button would copy another, or at a key typed.
3. Medium, going to another window to paste counted as leaving the half-typed field: it does not.
4. Low, a text that starts with a line break lost it: lists say that they are lists.
5. Low, no test fails without `forgetSessionRead()` on a `session-changed` message: recorded in part 2's result file.
6. Low, the "every value" test did not compare the value names with those of `ITEM_KINDS`: it does, and reads every value a page's object is asked for.
7. Optional, a drawing's opacity: in percent.

## After part 3: the shown text

A review of `b198df1` by a fresh agent on Opus 5.6 at low depth found 2 medium and 3 low faults, all in holding a half-typed value while the text was shown (`data-keeps-typed`, the wait in `typedValues.js`, the stale check and its wait of a task in `SaveStatus.jsx`): a value out of range was dropped when another row was pressed; a value was stranded when the text went while another window had the focus; a refusal that came late took the focus from someone typing; and two paths had no test.

Ruling (Claude, on the product owner's instruction): that machinery is taken out, not mended. The shown text is a picture of the moment of the press and says so. It stays until it is closed, a Copy is pressed again, or the list closes. A field being typed in is left like any other when the text takes the focus. A second press keeps the present text until the new answer is known. A late refusal takes the focus only if nothing was typed and the focus did not move since the press. On closing, the focus goes from inside the text to the button pressed, else to the save status. "Copied." keeps its rule. `data-keeps-typed` and the wait stay for the control that removes a device, as they were before part 3.

Its tests are in `browser-tests/copying.spec.mjs`; those of the removed behaviour went, and two of `tests/typed-values.test.mjs` with them.

## Left over

- The list itself (not the copied text) still says "left empty" of a kept half-typed number. The ticket leaves what the list shows as it is. In `deferred-work.md`.
- Deleting `forgetSessionRead()` on a `session-changed` message fails no test (recorded in part 2's result file).
- A half-typed value is left as the shown text takes the focus: a number out of range is brought to the nearest limit and saved.

## Not verified

- A real iPhone or iPad: that a tap on Copy leaves the focus and the keyboard in a field being typed in, and that the text field can be selected and copied by hand. In `deferred-work.md`.
- A real clipboard in WebKit (the test replaces it), and a plain HTTP address, where there is none.
- The whole browser and server suites (CI).
