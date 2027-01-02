---
title: "An address or coordinates take the map to the property, and nothing else moves"
ticket: 2
status: built
interactive: false
review: "medium, both passes by the builder; no separate review, as the ticket says"
baseline_revision: "9038802fb8ca16e40ce099f5448142e99a74d494"
---

# An address or coordinates take the map to the property, and nothing else moves: result

Paths are under `site-studio/`. The search moves the map and nothing else. Coordinates and whatever resembles them are read or answered on the page; only an address is sent, on a press, to Photon. The page says so before.

## What is where

- `src/geocoding.js`: `readSearch`, the only judge of what may leave the page, and `askAddresses`, which asks it again before it sends.
- `src/propertySearch.js`: the epic's table of the search, without React, in its module's comment. It holds the answers kept in memory.
- `src/AddressSearch.jsx`, `src/property-search.css` (the search's rules moved out of `styles.css`), `src/App.jsx` (`locateProperty`; the search is keyed by project and told of a covered page).
- Tests, new: `tests/property-search.test.mjs`, `browser-tests/property-search.spec.mjs` (11 tests). Changed: `tests/geocoding.test.mjs`, `tests/style-tokens.test.mjs` (`styles.css` 297 to 265), `browser-tests/view-only.spec.mjs` (four older faults mended and taken out), `browser-tests/every-control.spec.mjs` (its reset leaves the search field before its Escape, which now stays in the search).

## The table's rows and their tests

U is `tests/property-search.test.mjs`, B is `property-search.spec.mjs`.

| Row or column | Test |
|---|---|
| idle, asking, found, placed × text changed, cleared, closed | U "from every phase" |
| × pressed: address | U "typing sends nothing" (asking: nothing), "equal searches" (from memory) |
| × pressed: coordinates | U "coordinates move at once" |
| × pressed: unreadable, short, empty, range | U "an empty, short, unreadable" |
| × answer, no answer | U "only the request that is awaited", "equal searches" |
| × result chosen | U "an answer lists the places" |
| × gone; ended × everything; back | U "gone forgets"; B "Sign-out while asking" |
| floor changed, dialog over the page (no event) | B "An answer for words since changed" (floor, and Google's map exchanged), B "Sign-out while asking" (session ended and back) |
| any order, late and twice | U the random run: 900 orders of 80 steps, least counts asserted (asked 1200, found 400, from memory 60, failed 150, chosen 100, coordinates 500, reasons 1000, late 1000, twice 1500, ended 600) |

## Rulings (Claude)

Each is `Ruling: decision - why - cost if wrong`.

1. More is taken for coordinates than the epic lists, and not sent: a number with four or more decimals; a signed number with decimals; two decimal numbers side by side, with points or commas; a decimal number with N or S and one with E or W; degrees, minutes and seconds as numbers alone beside a hemisphere; two degree signs; two numbers of six or more digits; a grid reference; any text with a domain and a path, or a common domain - INV-4 - an odd address is answered with how to write coordinates and cannot be searched as typed.
2. A text of numbers and the words of a coordinate alone (and "and") is not sent, but for a lone number without point or mark, and a postcode of the form 12-345 or 12345-6789 - the epic names postcodes as addresses - "114 55" alone is read as coordinates and refused for its range; "100 N 200 W" without a town is read as coordinates.
3. Digits of any script, full-width forms, other dashes, primes and the ordinal sign are judged as their plain forms; what is sent is what was typed - they are how coordinates are copied - none.
4. A choice leaves the typed words in the field, where the prototype put the place's name there - a further press would otherwise send words the person never typed, and from E07-REQ-43 the words are kept - the name is read on the card instead.
5. The range line ends "Nothing was sent." - the epic gives no wording for it; the prototype's line with that added - none.
6. Any close (Escape, Clear, a Dismiss button, a changed text) takes the search back to idle - the table - none.
7. After a press or a choice by mouse or key the field has the focus; after a finger's or pen's choice the card has it, and no keyboard is raised over the map - E07-REQ-45, 36 - none.
8. While a search is asked the button is `aria-disabled`, not `disabled` - a disabled button loses the focus, and Escape with it - none.
9. The field has spelling help off - some browsers send the text of a field to a spelling service - no red underline in this field.
10. A found place closes a phone's open panel also while something is begun, where the prototype opened the properties then - the epic's decision - one press on "Properties" to reach "Save".
11. Places that the service answers with, none of which can be shown, are "answered something that cannot be used", not "nothing found" - the epic's verification row - none.
12. The request is made with no credentials and `referrerPolicy: 'strict-origin'` - E07-REQ-30 whatever the page's headers say - none.
13. The card of a place from the service credits it too; a card of coordinates does not - E07-REQ-44 - none.
14. A local project that is replaced by an opened file starts the search anew (the search is keyed by the project) - another project - none.
15. The top bar reaches down to just above the map's scale, and what opens under the field ends there and scrolls; the bar's own children are no taller than what they draw - on a short phone the results ran off the map, and the list of maps' box took presses below its switch - a very low map leaves the results little room.
16. The visual form changed with the shared classes: a bordered field, 32 px buttons, results as bordered buttons, and 12 and 13 px type - the ticket, standing rules 16 and 17 - the product owner may want it tighter.

## Faults put in

Each was seen to fail and taken out again.

- `geocoding.js` and `propertySearch.js`, unit tests: sends anything; nothing looks like coordinates; a sign read with a letter (no test caught it at first; one was added); a late answer taken; answers kept after "gone"; a close keeping the request; a second press asking again; the place's name put in the field; unusable places taken for none; a failure kept as an answer; no timeout.
- Browser: a found place setting the tool to Select; Escape reaching the window; the search box stretching over the map; the results left under the coverage card; a covered page keeping the search; a Viewer offered the move; the focus not taken back; a finger given the field; the line not tied to the field; a request while typing; the page's path sent.

## Verification & AC Proof

All Chromium. B names are the tests' first words.

| ID | Test | Result |
|---|---|---|
| E07-REQ-29 | B "A made-up address", U "typing sends nothing" | pass |
| E07-REQ-30 | B "A made-up address" (the request, its headers, no request elsewhere holds the words), `geocoding.test` | pass |
| E07-REQ-31 | B "A wall half drawn" (shown on focus, the field's description) | pass |
| E07-REQ-32 | `geocoding.test`, B "A wall half drawn" (the place's tile comes into view) | pass |
| E07-REQ-33, INV-4 | `geocoding.test` (a list, and every pair of 15 ways of writing each half, 5,400 texts); B "A wall half drawn" records every request of the page | pass |
| E07-REQ-34 | `geocoding.test`, B "A wall half drawn" | pass |
| E07-REQ-35, INV-3 | B "A wall half drawn", "With the ruler" (no change sent) | pass; at a phone's size the alignment is left to `project-drawing`, as the field is hidden there |
| E07-REQ-36 | B "Escape in the field" | pass |
| E07-REQ-37 | B "A Viewer searches" | pass |
| E07-REQ-38, 39 | B "A made-up address", `geocoding.test` | pass |
| E07-REQ-40 | U, B "An answer for words since changed" | pass |
| E07-REQ-41 | B the same | pass; the floor shown deleted by another is not in a test of its own: no event of the search hears of a floor |
| E07-REQ-42 | U "gone forgets", B "Sign-out while asking" | pass |
| E07-REQ-43, INV-5 | `geocoding.test` (each way), B "The service away" | pass |
| E07-REQ-44 | B "A made-up address" | pass |
| E07-REQ-45 | B "By the keyboard alone", "The search takes presses", "By a finger"; axe | pass |

The deferred entry of this part is closed: a press under the search box reaches the map, and the results lie over a phone's coverage card.

## Runs

- Build, type check: pass. Unit tests: 2689 pass, 8 skipped. Sites tests: 4 pass. No file in `shared/` or `server/` changed, so no server test was run.
- Browser, `--trace off`: `property-search` 11 on the final code. Before the last commit's added forms (in `geocoding.js` alone): `view-only`, `project-drawing`, `project-drawn`, `project-walls`, `pending-input`, `every-control`, `shared-classes`, `project-changes`, `project-capacity`, `google-maps`, `project-devices`, `project-floors`, `device-labels`, `others-while-editing`, `save-state`, `session-in-place`, `another-account`: all pass.
- Two runs of several files ran past the 10 minutes given them; their servers were stopped and the rest run again.
- `property-search` with Chromium at an iPhone 15's screen: 10 passed and one was mended in the test (it looked for the properties' heading while the panel was closed, then ran the alignment there), then passed. The configuration change is not kept.

## Review

Medium, both passes by the builder, against the ticket, `AGENTS.md`, `REVIEW.md` and `TESTING.md`. Fixed from it and from the tests: the empty error box was not hidden; the place's name was sent at a further press; more forms of coordinates; the results ran off a phone's map and under its scale. This is not an independent review.

## Not checked

What to try first, in this order.

1. WebKit: not installed here. The tests were written for it (`focus()` where Tab passes buttons, polled reads) and have not run in it. Above all: a mouse press on Search and then Escape, and whether `autoCorrect` and the spelling setting hold.
2. A real phone: its keyboard's "search" key, whether a tap on a result leaves the keyboard down, the height left to the results with the keyboard up.
3. Photon itself: no test asks it. Its real answers, its refusals and whether they can be read across origins.
4. A screen reader: the line on focus, and each outcome.
5. A composing input method (only a made-up `keydown` was tried: Enter is held back).
6. A pasted text of real coordinates in a form not thought of here: see limit 5 in `accepted-limits.md`.
7. The self-hosted images, a deployment on Cloudflare, and the whole browser suite (CI).

## For the next part

Part 3: the manual's texts of the search are old (`deferred-work.md`).
