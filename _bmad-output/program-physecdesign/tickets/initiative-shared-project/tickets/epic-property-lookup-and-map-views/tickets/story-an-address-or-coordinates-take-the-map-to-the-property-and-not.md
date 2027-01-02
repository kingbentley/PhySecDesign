---
tracker_id: "SCRUM-461"
id: 2
type: story
title: "An address or coordinates take the map to the property, and nothing else moves"
parent: "epic-property-lookup-and-map-views"
covers: ["E07-REQ-29", "E07-REQ-30", "E07-REQ-31", "E07-REQ-32", "E07-REQ-33", "E07-REQ-34", "E07-REQ-35", "E07-REQ-36", "E07-REQ-37", "E07-REQ-38", "E07-REQ-39", "E07-REQ-40", "E07-REQ-41", "E07-REQ-42", "E07-REQ-43", "E07-REQ-44", "E07-REQ-45"]
invariants: ["INV-3", "INV-4", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: medium
---

# An address or coordinates take the map to the property, and nothing else moves

## Description

The search at the top of the map takes an address or coordinates.

**An address** goes to Photon, a public service, from the person's own browser, when they press Search. The page says so before. It lists up to five places, and the map moves when one is chosen.

**Coordinates** are read on the page and never sent, also when they are written in a way that the page does not read: then it says how to write them.

**Nothing else moves.** The prototype puts the tool back to "Select", and Escape in the field drops a wall or zone that was begun. Both stop. An answer that comes late reaches nobody it was not meant for.

## Requirements

- **E07-REQ-29 — Only when asked (parent R3):** The app shall send a search only when the person presses Search or Enter in the field, and never while they type.
- **E07-REQ-30 — What is sent, and to whom (parent R3):** WHEN an address is searched, the app shall send the typed text, the number of results and the language from the person's browser to the address service, with no name, account, project or project address.
- **E07-REQ-31 — Said beforehand (parent R3):** WHILE the search field has the focus or holds text, the app shall say that an address is sent to Photon, a public address service, and that coordinates are not.
- **E07-REQ-32 — Coordinates are read here (parent R3):** WHEN the text is a latitude and a longitude in decimal degrees, the app shall move the map there without asking any service.
- **E07-REQ-33 — What looks like coordinates is never sent (parent R3):** IF the text looks like coordinates or a map link but cannot be read, THEN the app shall send nothing and say how coordinates are written.
- **E07-REQ-34 — Their range (parent R3):** IF a latitude is beyond 85 degrees or a longitude beyond 180, either way, THEN the app shall move nothing and name the range.
- **E07-REQ-35 — Moves the map and nothing else (parent R3):** WHEN a place is found or chosen, the app shall move the map view to it, and send no change, add no step to undo, and leave the floor, the selection, the tool and everything begun as they are.
- **E07-REQ-36 — Escape stays in the search (parent R3):** WHEN a person presses Escape in the search or in the list of maps, the app shall close what is open there and leave everything else as it is.
- **E07-REQ-37 — For a Viewer too (parent R3):** The app shall let a Viewer search, and offer them no control that moves the drawing.
- **E07-REQ-38 — Results to choose from (parent R3):** WHEN the service answers with places, the app shall list up to five with name and address, and move the map only when one is chosen.
- **E07-REQ-39 — Nothing found (parent R3):** WHEN the service answers with no place, the app shall say so and suggest what to type.
- **E07-REQ-40 — The last search counts (parent R3):** WHEN the text is changed, another search is sent or the search is cleared, the app shall take nothing from the earlier search.
- **E07-REQ-41 — Across floors (parent R3):** WHEN the floor shown changes, the app shall keep the search and its results, and a result chosen then shall move the view of the floor shown.
- **E07-REQ-42 — Forgotten with the page (parent R3):** WHEN the project is left, the person signs out or another account takes the page over, the app shall abandon the search and forget its text, its results and earlier answers.
- **E07-REQ-43 — The service is away (parent R3):** IF the service cannot be reached, refuses, is too busy, answers nothing within 10 seconds or answers something unusable, THEN the app shall say which in plain words, keep the typed text and the map, and send nothing again by itself.
- **E07-REQ-44 — Credit (parent R3):** WHEN results of the service are shown, the app shall credit Photon and OpenStreetMap's contributors beside them.
- **E07-REQ-45 — The search by keyboard, at both widths (parent R3):** The app shall let a person search, hear the outcome, choose and close with the keyboard alone, at 1280 and at 375 wide, with every button whole.

The epic says what "the key", "the list of maps", "map" and "pictures" mean, and has the rulings, the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-3 (looking changes nothing), INV-4 (coordinates typed stay here), INV-5 (a provider that is away takes no design with it). The invariants of version 6 stories 2.3 to 2.6 and 2.27 stay in force.
- Must not change: the provider; "Bring plan here" and "Import plan", with who is offered them; what Escape does when the focus is anywhere else.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E07-REQ-29 | Typing, pasting, leaving the field; then Search; Enter; Enter twice | Nothing sent; then one request | Unit test; browser test |
| E07-REQ-30 | One search of a made-up address from a project's page | One GET to the stand-in with the text, `limit`, `lang`; `Origin` and `Referer` without path; no cookie; nothing at the installation | Browser test that reads the request |
| E07-REQ-31 | The field focused; with text; with coordinates | The line of the epic, tied to the field for a screen reader, before anything is sent | Browser test |
| E07-REQ-32 | `41.8898, -87.6366`; a space; plus signs; `N 41.8898 W 87.6366`; `87.6366W 41.8898N`; `(41.8898°, -87.6366°)` | The same place each time; no request | Unit test for each; browser test for the first |
| E07-REQ-33, INV-4 | `41°53'23"N 87°38'12"W`; `41,8898 -87,6366`; `41.2,`; three numbers; `-41.8 S, 87 W`; `geo:` text; a map link; an address with two long decimals in it; then `60606`, `12 W 34th Street` | The line on writing coordinates, no request; the last two are sent | Unit test over a list, asserting that no request is made |
| E07-REQ-34 | 85, 85.1, -90, 180, 180.1, each way | Moved, or the range | Unit test |
| E07-REQ-35, INV-3 | A place by coordinates and by a result: with the ruler set, a wall half drawn, a zone, a survey note's form, an alignment, a device chosen | The view alone moves; each is as it was and can be finished; no change sent, none in the log | Browser test, one for the drawn ones and one for the rest; `every-control` |
| E07-REQ-36 | Escape in the field, in the results, on the card and in the list of maps, with a zone half drawn | They close; the zone is there. Escape on the map: as today | Browser test |
| E07-REQ-37 | A Viewer searches and chooses; the role goes while the card is shown | The map moves; no "Bring plan here", no "Import plan" | `view-only` |
| E07-REQ-38, 39 | Seven places with two alike and one invalid; none | Five at most, each once, by name and address; the line | Unit test; browser test |
| E07-REQ-40 | Answer after the text changed, after Clear, after a newer search, in both orders | Nothing of the earlier one | Unit test of the table |
| E07-REQ-41 | The floor changed while asking, with results and with the card; the floor shown deleted by another | The search stays; a choice moves the view of the floor shown | Unit test; browser test for the first |
| E07-REQ-42 | Another project, sign-out and another account while asking; the same text searched again there | No answer shown; the field empty; asked anew | Unit test; browser test for sign-out |
| E07-REQ-43, INV-5 | No network, 403, 429, 500, 10 s, text that is no JSON, JSON without places, places with wrong coordinates | The line for each; text and map stay; nothing repeated by itself; it goes at the next key or search | Unit test for each; browser test for two |
| E07-REQ-44 | Results, and none | Photon and OpenStreetMap credited, by links | Browser test |
| E07-REQ-45 | Keys alone at 1280 and 375; the longest names (80 letters); axe | Found, chosen and closed; the focus back in the field; each outcome announced once; buttons whole | Browser test with `expectWholeButtons`, `expectSharedClasses` |
| Random orders | The table with every event, late and twice | The map moves only for the last choice; nothing after the end; least counts | Random run, with the faults put in once |

Verify: Draw two corners of a wall, type 41.8898, -87.6366 in the search and press Enter: the map moves, the wall can be finished, and the page sent nothing outside. Type 41 degrees 53 minutes N: it says how to write coordinates, and nothing was sent. Search a made-up address with a stand-in for the service: choose a result, and the map moves. Press Escape in the field: the drawing begun is still there.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/epic-property-lookup-and-map-views.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-3, FR-68, FR-70
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 7.1 Plan workspace (S-03); section 17.4 Administration, Settings (S-33)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, rows "Plan workspace with device inspector" (S-03) and "Administration: Settings" (S-33)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-12, AD-16, AD-17, AD-22)

## Done when

- Every row above is shown, and the table of the epic stands in the module that it describes.
- No test asks Photon itself, and no file holds a real person's or customer's address.

## Notes

- Risk: medium. Nothing of the project can be lost, but what a person types goes to a stranger.
- Separate review: no. No data of the project is kept, overwritten or shown to another person here. The review of the whole story looks at what is sent.
- Words: the epic's Notes, "Wording".
- New tests: `tests/property-search.test.mjs` (the table and the random run), `browser-tests/property-search.spec.mjs`. Touched: `tests/geocoding.test.mjs`, `browser-tests/view-only`, `every-control`, `editing-controls.mjs`, `design-walk.mjs`, `project-drawing` (it searches and brings the plan), `shared-classes`, `tests/style-tokens.test.mjs`.
- Older browser tests that it could break: `project-drawn`, `project-walls`, `pending-input` (Escape and what is begun).

**How it can be done with what is there** (read on 2027-01-02, `site-studio/src/`). Pointers, not a design.

- `AddressSearch.jsx` has the life of a search in `useRef`s; the table goes into a module without React (`propertySearch.js`, proposed) that is given the request. `geocoding.js` keeps request and reading of places; its `resultCache` is one for the whole page today (line 6) and becomes the machine's own.
- `searchAddresses` reads coordinates too, so that there are two ways past the check: leave one.
- `locateProperty` (`App.jsx:1347`) sets the tool. It is called for a found place alone.
- Escape: the window's handler is at `App.jsx:1236`. React's `stopPropagation` in the search and the list keeps the key from it.
- Styles: `.search-wrap`, `.address-search`, `.coordinate-search`, `.search-*`, `.address-results`, `.results-heading`, `.property-*` go from `styles.css` to a stylesheet of their own with tokens, `ui-field-control`, `ui-button`, `ui-panel` and `Message`. `.map-topbar.marking-drawing .address-search` (line 381) must go on working. Their entries in `OLDER_FAULTS` are mended and taken out.
