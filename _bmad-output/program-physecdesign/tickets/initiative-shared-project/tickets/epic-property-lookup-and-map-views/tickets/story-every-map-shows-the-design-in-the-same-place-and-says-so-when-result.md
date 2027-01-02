---
title: "Every map shows the design in the same place, and says so when its pictures are missing"
ticket: 3
status: built
interactive: false
review: "medium, both passes by the builder; no separate review, as the ticket says"
baseline_revision: "3636b973c051caa938130928a4c48e1b364b5d5d"
---

# Every map shows the design in the same place, and says so when its pictures are missing: result

Paths are under `site-studio/` unless they say otherwise. Street, aerial and Google's maps show the design at the same places, proven by measuring. A line names the provider whose pictures are missing, goes when it stops being true and comes again for a later failure. The manual, the README and the notices describe search, maps and the key.

## What is where

- `src/mapPictures.js`: the table of the lines about missing pictures, without React, in its module's comment.
- `src/tileWatch.js`: what of one Leaflet tile layer is in sight, has come or is missing; it asks for the failed ones again when the map is moved.
- `src/MapCanvas.jsx`: sends those counts and the closer aerial picture's; hands the view between the engines with `handedView` (`src/mapChoice.js`). Its waiting for a pressed pointer is unchanged.
- `src/MapSources.jsx`, `src/map-sources.css`, `src/projects/shared-project.css`, `src/App.jsx`: the line and its button, its place beside the floor line and an alignment, and the aerial note during an alignment.
- Tests, new: `browser-tests/map-views.spec.mjs` (10), `tests/map-pictures.test.mjs` (8). Changed: the Google stand-in in `browser-tests/workspace-helpers.mjs` now projects as Web Mercator, draws its overlay and says where its objects lie; `editing-controls.mjs` and `every-control.spec.mjs` (the button "Choose another map"); `tests/style-tokens.test.mjs` (the new layer `--layer-map-note`).
- Manual: `docs/user-manual/` chapters 5, 7, 9 and 10, `COVERAGE.md`, `tools/12-align-and-search.mjs` and the PDF. Records: `deferred-work.md` (two entries closed, two new), `accepted-limits.md` (rows 7 to 11).

## The table's rows and their tests

U is `tests/map-pictures.test.mjs`, B is `map-views.spec.mjs` (first words of the test).

| Row or column | Test |
|---|---|
| quiet × 1 to 3 missing; × 4, or all of fewer | U "three missing pictures", B "Three pictures missing" |
| said × all come, none in sight, asked again | U "the line goes", B "The street map away", "The closer aerial" (below zoom 16) |
| said × another map | U, B "Three pictures missing" |
| said × dismissed; dismissed × more failures, moved, all come, another map | U "a dismissed line", B "The street map away", "The closer aerial" |
| one line at a time; a source's own pictures alone | U "one line at a time", B "The closer aerial", "What becomes of one provider's" (with Google's lines) |
| away from the start; goes away while moved; some tiles and not others; comes back; slow | B "The street map away", "Three pictures missing" |
| two providers at once | B "What becomes of one provider's" |
| any order | U the random run: 2000 orders of 60 steps, least counts asserted (said 10,000; street 3000; aerial 2000; closer 300; dismissed 1000; held while dismissed 300; all come 10,000; closer hidden 100) |

## Rulings (Claude)

Each is `Ruling: decision - why - cost if wrong`.

1. "Pictures missing" is judged from the failed pictures in sight now, not from a count of failures since the map last moved. A move asks the failed ones again, so what is in sight is counted anew - E07-REQ-51 as written, and E07-REQ-52's "all come" can be told - none seen.
2. Fewer than four are enough where fewer than four are in sight and all are missing - zoomed in past a provider's pictures, one to four of them fill the map, and the aerial line would never be said there - a line on a small view after one or two failures.
3. Failed pictures in sight are asked for again when the map is moved or zoomed, by setting their address again - Leaflet never retries one that stays on the map, so a provider that is back would stay blank where one looks - a few more requests to a provider that is away, only when the person moves.
4. The closer aerial picture is one picture, so its line follows one failure. It is said only while a coarser picture has come and the aerial line is not said - its words say the coarser ones are shown - none.
5. One line about pictures at a time - two would fill a phone's map, and each source keeps its state beneath - none.
6. A dismissed line stays away until the map moves or zooms, until all have come, or another map is shown - "only for a later failure"; without this the other failures of the same view would bring it back at once - none.
7. The street line's button is "Choose another map" and opens the list; the aerial ones offer "Use street map" - E07-REQ-51 asks for another map, and for the street map no single one is right - one more press.
8. The button and the X give the focus to the list of maps' button - both take themselves away - none.
9. The line lies over a phone's coverage card until dismissed, as Google's lines do (part 1, ruling 12); beside a floor line it starts lower or, on a narrow page and beside Google's line, waits; during an alignment on a narrow page the guide lies over it - the floor line lay over the new button (`project-floors` failed) - accepted limit 10.
10. During an alignment the aerial note is said under the search, as the foot of the map is put away then - E07-REQ-54 - none.
11. The line's icon is not drawn on a page 500 px wide or less - the line's height - none.
12. The manual links Google's two pages and copies nothing of them - their screens were not seen - a moved page.

## Faults put in

Each was seen to fail and taken out again.

- `mapPictures.js` and `mapChoice.js` (U): three are enough; no "all of fewer"; the line going while pictures are asked; a dismissal that does not silence; a move that does not arm; one dismissal taking all lines; one source's counts for all; the closer line with no coarser picture; the zoom not rounded; not limited.
- Browser: no retry of failed tiles; the view lost at an exchange; Google's drawing drawn unturned; Google's devices a metre off; the street line staying over Google's map; a closer picture taking the aerial line; closer pictures asked below zoom 16; tiles beyond zoom 16 asked; no aerial note during an alignment; the line under a phone's coverage card; the choice of map kept in the browser; moves not heard.
- Two of these passed at first and the tests were strengthened: the closer picture taking the aerial line (the closer one is now held until the line is said), and the line under the coverage card (the finger test now looks at its words).

## Verification & AC Proof

All Chromium.

| ID | Implementation | Test | Result |
|---|---|---|---|
| E07-REQ-46 | unchanged (`makeLeaflet`) | B "The choice of map" (a Viewer, no key: OpenStreetMap alone asked) | pass |
| E07-REQ-47 | `handedView` | U "the view handed over"; B "The drawing, the devices" (zoom 17 to 20; 18.4 and 17.6 from Google), "The closest and the farthest" (3 and 22) | pass; limit 11 |
| E07-REQ-48, INV-3 | both engines, unchanged | B "The drawing, the devices" (devices, drawing's corners, wall, zone and route against their known places, by a projection written in the test; no change sent, the store equal with its versions), "During an alignment" | pass |
| E07-REQ-49 | unchanged | B "The closest and the farthest" (tile levels 19 and 16 at zoom 22; closer requests from 16) | pass |
| E07-REQ-50 | unchanged | B "The choice of map" (second person, reload, project file) | pass |
| E07-REQ-51 | `mapPictures.js`, `tileWatch.js`, `PictureLine` | U; B "The street map away", "Three pictures missing", "The credit" (1280 and 375, whole buttons, keys, axe), "By a finger" | pass |
| E07-REQ-52 | the same | U; B the same and "The closer aerial" | pass |
| E07-REQ-53 | sources apart | U "one line at a time"; B "What becomes of one provider's" | pass |
| E07-REQ-54 | `canvas-note`, `alignment-imagery-note` | B "The credit", "During an alignment", "The closer aerial" | pass |
| E07-REQ-55 | unchanged | B "The credit" (both credits uncovered; nothing of the app over the foot of Google's map) | pass; Google's own credit is not in the stand-in |
| E07-REQ-56 | `docs/user-manual/` | read against the source; the PDF built (95 pages) and two pages looked at | not walked by hand |
| E07-REQ-57 | `README.md`, `THIRD_PARTY_NOTICES.md`, `COVERAGE.md` | `third-party-notices` | pass |
| INV-2 | nothing of the key is touched | `google-maps` | pass |
| INV-5 | | B "The street map away" (no pictures at all: the design whole, a device placed and saved) | pass |

## Runs

- Type check: pass. Unit tests: 2697 pass, 8 skipped. Sites tests: 4 pass. Build: pass. No file in `shared/` or `server/` changed, so no server test was run.
- Browser, `--trace off`, at the end: `map-views`, `google-maps`, `property-search` (43 pass); `delete-floor`, `project-deleted-floor`, `project-floor-again` (36 pass).
- Earlier in this part, before the last changes of the line's place and of `tileWatch.js`: `every-control`, `view-only`, `project-drawing`, `project-devices`, `device-labels`, `project-drawn`, `project-walls`, `pending-input`, `shared-classes`, `project-changes`, `project-capacity`, `project-floors`, `others-while-editing`, `save-state`, `session-in-place`, `another-account`. `every-control` (the new button) and `project-floors` (the floor line) failed once, were mended and passed.
- `map-views` with Chromium at an iPhone 15's screen: 10 pass (a pan was mended in the test). `google-maps` and `property-search` there: two tests of `google-maps` fail, also on the baseline; both are skipped in WebKit (`deferred-work.md`). The configuration change is not kept.

## Review

Medium, both passes by the builder, against the ticket, `AGENTS.md`, `REVIEW.md` and `TESTING.md`. Fixed from it and from the tests: a picture counted in sight that Leaflet never asks for would have kept a line for ever (`tileWatch.js` now works the range out as Leaflet does); the floor line over the new button; the aerial note missing during an alignment; the line too tall on a phone. This is not an independent review.

## Not checked

What to try first, in this order.

1. Google itself, with any key: the epic's list under "What never was tried against Google itself" holds, and the manual's `COVERAGE.md` has it.
2. WebKit: not installed here. The new tests were written for it (no Tab, polled reads) and have not run in it. Above all whether setting a failed picture's address again asks for it there, and whether the measured places hold within the bounds.
3. Real providers: how OpenStreetMap and USGS fail (refusals, empty pictures, slowness). Only stand-ins answered. A browser's own cache of pictures is not in a test.
4. The manual followed by hand, above all chapter 5's steps for the administrator; Google's two linked pages were not opened. The manual's pictures and `tools/12-align-and-search.mjs` were not retaken or run: they need the public map services.
5. A real phone: touch on the line, pinch zoom with pictures missing, and how much room the line leaves.
6. A screen reader on the line.
7. A very large screen, a map moved across the date line, and the self-hosted images or a deployment on Cloudflare.
8. The whole browser suite (CI, once the pull request is ready).

## Walkthrough by the orchestrator
