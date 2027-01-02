---
tracker_id: "SCRUM-462"
id: 3
type: story
title: "Every map shows the design in the same place, and says so when its pictures are missing"
parent: "epic-property-lookup-and-map-views"
covers: ["E07-REQ-46", "E07-REQ-47", "E07-REQ-48", "E07-REQ-49", "E07-REQ-50", "E07-REQ-51", "E07-REQ-52", "E07-REQ-53", "E07-REQ-54", "E07-REQ-55", "E07-REQ-56", "E07-REQ-57"]
invariants: ["INV-2", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [2]
refined: true
hitl: false
risk: medium
---

# Every map shows the design in the same place, and says so when its pictures are missing

## Description

Three providers can lie under the design: OpenStreetMap's street map, the aerial pictures of the United States' geological survey, and Google's maps.

**The same place.** Whatever map is chosen, the drawing and the devices keep their latitudes and longitudes, and the view stays. This is built. Part 3 proves it, also between the two engines, where no test looked.

**Pictures that are missing** are said in a line that names the provider, goes when it is no longer true, and comes again when they fail again.

**The manual** tells people what search and maps send to whom, and an administrator how to restrict and save the key.

## Requirements

- **E07-REQ-46 — No key for the street map (parent R3):** The app shall show OpenStreetMap's street map, without any key, when a project is opened.
- **E07-REQ-47 — The same view (parent R3):** WHEN a person switches between Street and Satellite or between providers, the app shall keep the middle and the zoom of the map, as far as the new map has that zoom.
- **E07-REQ-48 — The same places (parent R3):** WHEN a person switches between Street and Satellite or between providers, the app shall show the drawing's four corners and every device at the same latitudes and longitudes as before, and change nothing in the project.
- **E07-REQ-49 — Closer than the pictures (parent R3):** WHILE the map is closer than a provider's pictures go, the app shall enlarge the closest ones.
- **E07-REQ-50 — The person's own choice (parent R3):** The app shall keep the choice of map for the open page alone, and neither save it in the project nor show it to others.
- **E07-REQ-51 — Pictures that do not come (parent R3):** IF at least four pictures of the map in sight could not be loaded, THEN the app shall say which provider's are missing and offer another map, and leave the design usable.
- **E07-REQ-52 — No longer true (parent R3):** WHEN the pictures in sight have all come, another map is shown or the person dismisses the line, the app shall take the line away, and say it again only for a later failure.
- **E07-REQ-53 — Each line its own (parent R3):** The app shall let what becomes of one provider's pictures take away no line about another provider or about Google Maps.
- **E07-REQ-54 — Where there are no aerial pictures (parent R3):** WHILE the aerial map without a key is shown, the app shall say that its pictures cover the United States only and that their date and detail vary.
- **E07-REQ-55 — Whose pictures (parent R3):** The app shall show the provider's credit on every map.
- **E07-REQ-56 — Manual (parent R3):** The user manual shall say how to search, what is sent to whom by a search and by each map, how to choose a map, how an administrator restricts, saves, replaces and removes the Google Maps key, and what each message means.
- **E07-REQ-57 — Records (parent R3):** The README, the notices of third parties and the manual's list of what was not verified shall describe maps and search as they are then, and name what was never tried against Google itself.

The epic says what "the key", "the list of maps", "map" and "pictures" mean, and has the rulings, the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-2 (the key is written nowhere), INV-3 (looking changes nothing), INV-5 (a provider that is away takes no design with it). The invariants of version 6 stories 2.3 to 2.6 and 2.27 stay in force.
- Must not change: what both engines draw of the design; that an import and a two-point alignment choose Satellite; the closest and farthest zoom.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E07-REQ-46 | A project opened by a Viewer, with no key saved | OpenStreetMap's pictures are asked for; no other provider | Browser test |
| E07-REQ-47 | Street, Satellite, Google and back, after moving and zooming, at zoom 3, 17 and 22; a zoom from Google that is no whole number | The same middle; the same zoom, rounded | Unit test for the handing over; browser test |
| E07-REQ-48, INV-3 | A turned and scaled drawing and three devices, on all maps; during an alignment | Corners and devices at the same latitudes and longitudes; on the screen within one pixel of each other; no change sent, none in the log | Browser test; the stand-in for Google's script gets a projection as Google documents it |
| E07-REQ-49 | Zoom 20 to 22 on Street and Satellite | The closest pictures, enlarged; the closer aerial ones from zoom 16 | Browser test that reads the requests |
| E07-REQ-50 | Satellite chosen; another person's page; a reload; the project file | Only the own page shows it; Street after the reload; nothing in the file | Browser test with two people |
| E07-REQ-51 to 53, INV-5 | Three and four pictures blocked; the map moved; let through again; dismissed, then blocked again; the aerial ones blocked with a line about Google on the page; the closer aerial ones blocked alone | No line; the line with its choice; gone; gone and back; each line by itself | Unit test of the counting; browser test |
| E07-REQ-54, 55 | Satellite at 1280 and 375; each map | The standing line; the credit, not covered by the tool dock | Browser test |
| E07-REQ-56 | The manual's text | Chapters 5, 7 and 9, the glossary and the PDF | Read against the app, each step done as written, the administrator's ones as far as Settings goes |
| E07-REQ-57 | `README.md`, `THIRD_PARTY_NOTICES.md`, `COVERAGE.md` | No typed key; Photon named with its terms; the epic's list of what was never tried against Google | `third-party-notices`, a reading |

Verify: Open a project with a drawing and three devices. Switch to Satellite, to Google Maps with a stand-in for its script, and back: the four corners and the devices keep their latitudes and longitudes, and nothing was saved. Block the aerial pictures: a line names them and offers Street. Let them through again: the line goes.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/epic-property-lookup-and-map-views.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-3, FR-68, FR-70
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 7.1 Plan workspace (S-03); section 17.4 Administration, Settings (S-33)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, rows "Plan workspace with device inspector" (S-03) and "Administration: Settings" (S-33)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-12, AD-16, AD-17, AD-22)

## Done when

- Every row above is shown, and the whole story's criteria are walked through with two people at 1280 and 375 wide.
- The manual no longer says that the saved key has no effect, and its record no longer lists the key's dialog.
- Every entry of `deferred-work.md` that names version 6 story 2.7 is closed or has another owner.

## Notes

- Risk: medium. A drawing shown in another place on another map would mislead every placement after it.
- Separate review: no. It reads and draws, and keeps nothing. The review of the whole story follows, by a fresh agent, before the pull request is marked ready.
- Words: the epic's Notes, "Wording".
- New tests: `tests/map-pictures.test.mjs`, `browser-tests/map-views.spec.mjs`. Touched: `GOOGLE_STAND_IN` in `workspace-helpers.mjs`, `every-control`, `editing-controls.mjs`, `tests/third-party-notices.test.mjs`.
- Older browser tests that it could break: `project-drawing`, `project-devices`, `view-only`, `device-labels` (all use the stand-in).
- The manual: chapter 5, "Save a Google Maps key"; chapter 7, "What is saved", "Find the property on the map", "Choose another map"; chapter 9, the new messages. For the administrator, in order: make a key at Google, restrict it to the public address and to the Maps JavaScript API, set a limit on requests, save it, look at a map; to end it, remove it in Settings and delete it at Google. Google's own pages are linked, not copied, as their screens were not seen.

**How it can be done with what is there** (read on 2027-01-02, `site-studio/src/MapCanvas.jsx`). Pointers, not a design.

- `updateBasemap` (285 to 310) counts failures in `tileErrors`, set back only by a change of style. `highResolutionAerial` (85 to 144) calls `onError('')` at each picture that comes (118), which takes away any line. `onError` needs the source beside the text.
- `setPlanImage` (69) lays the drawing for both engines from the same four corners. The stand-in's `OverlayView` never calls `draw`, so nothing checks Google's side today.
- `getView` (711, 1079) and `viewport` (1090, 1189) hand the view over.
