---
tracker_id: "SCRUM-460"
id: 1
type: story
title: "Google Maps is there for every member, with the key an administrator saved"
parent: "epic-property-lookup-and-map-views"
covers: ["E07-REQ-01", "E07-REQ-02", "E07-REQ-03", "E07-REQ-04", "E07-REQ-05", "E07-REQ-06", "E07-REQ-07", "E07-REQ-08", "E07-REQ-09", "E07-REQ-10", "E07-REQ-11", "E07-REQ-12", "E07-REQ-13", "E07-REQ-14", "E07-REQ-15", "E07-REQ-16", "E07-REQ-17", "E07-REQ-18", "E07-REQ-19", "E07-REQ-20", "E07-REQ-21", "E07-REQ-22", "E07-REQ-23", "E07-REQ-24", "E07-REQ-25", "E07-REQ-26", "E07-REQ-27", "E07-REQ-28"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: []
refined: true
hitl: false
risk: high
---

# Google Maps is there for every member, with the key an administrator saved

## Description

An administrator saves one Google Maps key for the installation. Until now it was used nowhere, and each person typed a key of their own.

**The server** gets one new route that hands the key to a signed-in person's browser. It refuses access tokens, ended sessions and everyone else who may not use the app.

**The page** asks for the key when the list of maps is opened. It offers Google Maps if there is a key, and otherwise says why not where that helps. The window in which a key was typed goes away.

**When Google fails**, the page never stays empty: the map shown is exchanged only once Google's is ready, and a refused key brings the other map back.

## Requirements

- **E07-REQ-01 — Answered to a person (parent R28):** WHEN a signed-in person's browser asks for the saved Google Maps key, the server shall answer one of three: that none is saved, the key, or that the saved one cannot be read.
- **E07-REQ-02 — Nobody else (parent R28):** IF the request comes without a live session of an active account, or from an account that still has to set up two-step verification, THEN the server shall refuse it as it refuses every route for a person, and say nothing of whether a key is saved.
- **E07-REQ-03 — No agent (parent R28):** IF the request carries an access token of any kind, THEN the server shall refuse it as every route for a person does, an accepted token with `needs_a_person`.
- **E07-REQ-04 — Every member of every project (parent R28):** The server shall answer the key without asking for a project or a role.
- **E07-REQ-05 — As it is now (parent R28):** The server shall answer no key that was replaced or removed before the moment it decides the request.
- **E07-REQ-06 — A key that cannot be read (parent R28):** IF the saved key cannot be decrypted, because the deployment key is missing or another one or because the stored value is damaged, THEN the server shall answer that it cannot be read, without the cause and without any part of the key.
- **E07-REQ-07 — Kept by nobody on the way (parent R28):** The server shall send the answer so that no cache may store it and no page of another origin can read it.
- **E07-REQ-08 — Leaves no trace (parent R28):** WHEN the key is asked for, the server shall write nothing to its store, to the activity log or to a project, and count no use of the session.
- **E07-REQ-09 — Nowhere else (parent R28):** The system shall put the key in no other reply, log line, error text, page address of the app, browser storage, project file or report.
- **E07-REQ-10 — The administrator is told (parent R28):** The Maps group in Settings shall say that signed-in people's browsers get the key, that it is to be restricted to the installation's public address and to the Maps JavaScript API, and, before a removal, that the removal does not end the key at Google.
- **E07-REQ-11 — Asked for when it is needed (parent R28):** WHEN a person opens the list of maps, the app shall ask the server for the key, and at no other time.
- **E07-REQ-12 — Offered (parent R28):** WHEN the answer holds a key, the app shall offer Google Maps in the list of maps, to an Editor and a Viewer alike, and ask the person for no key.
- **E07-REQ-13 — Not offered (parent R28):** IF the answer is that no key is saved, THEN the app shall not offer Google Maps.
- **E07-REQ-14 — Not usable (parent R28):** IF the answer is that the key cannot be read, THEN the app shall offer no Google Maps and say in the list that an administrator has to look at it.
- **E07-REQ-15 — Not known (parent R28):** IF no usable answer comes within 10 seconds, THEN the app shall say in the list that it could not find out whether Google Maps can be used, and ask again at the next opening of the list.
- **E07-REQ-16 — Who is asked for (parent R28):** WHEN the answer says that the session has ended, that the account was deactivated or that two-step set-up is owed, the app shall take nothing from it and do as after a check that says so.
- **E07-REQ-17 — The list holds still (parent R28):** WHEN the answer comes while the list is open, the app shall leave the other maps where they are and the focus where it is, and announce once what came.
- **E07-REQ-18 — Google only when chosen (parent R3):** The app shall load Google's script only after the person has chosen Google Maps, in a frame of its own that goes when the map of Google does.
- **E07-REQ-19 — The map shown stays (parent R3):** WHILE Google Maps is being opened, the app shall keep the map shown usable, and say that Google Maps is being opened.
- **E07-REQ-20 — Google does not come (parent R3):** IF Google's script fails or is not ready within 20 seconds, THEN the app shall keep the map shown and say that Google Maps could not be opened.
- **E07-REQ-21 — Google refuses the key (parent R3):** IF Google refuses the key, before or after its map is shown, THEN the app shall show OpenStreetMap's map, or the aerial one if that was chosen, at the same place, and say that Google refused the installation's key and that an administrator has to look at it.
- **E07-REQ-22 — Nothing taken from under the hand (parent R3):** WHILE a pointer is held down on the map, the app shall not exchange the map.
- **E07-REQ-23 — The last choice counts (parent R3):** WHEN the person chooses another map while Google Maps is being opened, the app shall end the opening, and take nothing that comes from it later.
- **E07-REQ-24 — Replaced or removed meanwhile (parent R28):** WHEN the key is replaced or removed while a page shows Google Maps, the app shall leave that map as it is until the person chooses another or leaves the page, and use for the next opening only what the server answers then.
- **E07-REQ-25 — Gone with the person (parent R28):** WHEN the person signs out, another account takes the page over, or the project is left, the app shall remove Google's frame and forget the key.
- **E07-REQ-26 — No key is typed any more (parent R28):** The app shall have no place to enter a Google Maps key but the Maps group in Settings.
- **E07-REQ-27 — Without a server (parent R3):** WHERE the app runs without a server, the app shall not offer Google Maps.
- **E07-REQ-28 — The list by keyboard, at both widths (parent R3):** The app shall let a person open the list of maps, hear and choose a map and close the list with the keyboard alone, at 1280 and at 375 wide, with every button whole.

The epic says what "the key", "the list of maps", "map" and "pictures" mean, and has the rulings, the tables and the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-1 (only signed-in people), INV-2 (the key is written nowhere), INV-3 (looking changes nothing), INV-5 (a provider that is away takes no design with it). The invariants of version 6 stories 2.3 to 2.6 and 2.27 stay in force.
- Must not change: the gate and the route classes; how Settings saves, replaces and removes the key; what Google's engine draws; the page with no server, but for Google.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E07-REQ-01, 04 | A Viewer, an Editor, an administrator, a person in no project; no key, a key | `none`; `ready` with the very key | Server test for each |
| E07-REQ-02, INV-1 | The other rows of the table "Who asks": no cookie, ended, timed out, deactivated, set-up owed by the account and by the setting | The refusals of the table, the same with and without a saved key | Server test for each |
| E07-REQ-03 | A read-only and a draft token, of a Viewer and of an administrator; agent access off | `needs_a_person`; `agent_access_off`; no key in the text | Server test; the walk of `token-routes` |
| E07-REQ-05 | Replaced, and removed, between the decryption and the decision; replaced twice | The new key; `none`; `internal_error` | Server test with the object held at that point |
| E07-REQ-06 | No deployment key; another one; a damaged ciphertext | `unreadable`, no refusal code; one log line for each start, without key, ciphertext or last four characters | Server test with the console captured |
| E07-REQ-07 | The reply's headers; a request with a foreign `Origin` | `no-store`, `nosniff`, no `access-control-allow-origin` | Server test |
| E07-REQ-08 | Settings, activity and session rows before and after; the end of the session | Unchanged | Server test |
| E07-REQ-09, INV-2 | The key saved, delivered, used, refused; then every table but its ciphertext, console, activity export, project file, report, `localStorage`, `sessionStorage`, IndexedDB, the page's address and title | The key is in none | Server test; browser test. Compared as booleans, so that a failure prints no key |
| E07-REQ-10 | The Maps group and its question before a removal | The words of the epic | `settings.spec`, unit test of the texts |
| E07-REQ-11 | A project opened, used and reloaded; the list opened twice | No request; one for each opening | Browser test |
| E07-REQ-12 to 15 | Each answer; 500, unreadable JSON, no answer; the list closed and opened again | The line or the choice for each; asked again | Unit test of the table; browser test for an Editor and a Viewer |
| E07-REQ-16 | `not_signed_in`, `access_changed`, `two_step_setup_required` | The session is read; the dialogs of today; no line about Google | Unit test; browser test for the first |
| E07-REQ-17, 28 | The answer held while the focus is on the second map; keys alone; 1280 and 375; axe | The focus stays, nothing above moves, one announcement; every button whole | Browser test with `expectWholeButtons`, `expectSharedClasses` |
| E07-REQ-18, 19 | The script held; a device placed meanwhile; Street pressed meanwhile | No request to Google before the choice; the old map works; the line; then Google's map at the same view | Browser test with the stand-in |
| E07-REQ-20, 21, INV-5 | The script blocked; 20 s without it; refused before and after the map is shown; refused with a wall half drawn | The own map at the same view, its line, the wall still there, no frame | Unit test of the table; browser test for blocked, and refused late |
| E07-REQ-22 | Ready, and refused, while a device is dragged | The drag ends as it was made and is saved; then the exchange | Unit test; browser test for one |
| E07-REQ-23 | Google chosen, then OpenStreetMap, then ready, failed or refused | OpenStreetMap stays, no line | Unit test for each |
| E07-REQ-24 | Replaced and removed in Settings while the map is shown; then another map, then the list | The map stays; then the new key is used, or Google is not offered | Browser test with two people |
| E07-REQ-25 | Signed out, another person signed in in the same tab, another project, in each state of both tables | No frame, no key held, nothing late drawn | Unit test for each; browser test for sign-out and the other person |
| E07-REQ-26 | The source and every window of the workspace | No key field but in Settings; no "Connect Google Maps" | Unit test over the source; `every-control` |
| E07-REQ-27 | The package with no server | Two maps offered, nothing asked | Unit test; a look at the page |
| Random orders | Both machines with every event of the tables, late and twice | Never without a map, never a frame or a key after the end, never an exchange under a held pointer; least counts for each state and event | Random run, with the faults put in once |

Verify: As an administrator save a made-up key in Settings. As a Viewer of a project open the list of maps: Google Maps is there and no key is asked for. Choose it, with a stand-in for Google's script: its map is shown with the devices on it. Have the stand-in refuse the key: OpenStreetMap is back at the same place, with a line that names the key. Remove the key in Settings and open the list again: Google Maps is not offered. Ask the route signed out and with an access token: refused both times.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-property-lookup-and-map-views/epic-property-lookup-and-map-views.md, sections Requirements, Boundaries and Notes (the rulings, the tables and the wording)
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-3, FR-68, FR-70
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 7.1 Plan workspace (S-03); section 17.4 Administration, Settings (S-33)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, rows "Plan workspace with device inspector" (S-03) and "Administration: Settings" (S-33)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-12, AD-16, AD-17, AD-22)
- before — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md, D-9, D-10, D-18, limits 7 to 9

## Done when

- Every row above is shown, and the two tables of the epic stand in the module that they describe.
- The separate review has no high or medium finding left.
- In `deferred-work.md` the entry of story 1.15 on the key's delivery and the entry of story 1.18 on the dialog's password field are closed.

## Notes

- Risk: high. A secret of the installation leaves the server for the first time.
- Separate review: **yes**, by a fresh agent, of the route, what it answers to whom, and where the key goes on the page (`AGENTS.md`: what could be seen by the wrong person). One check beyond the criteria: that reviewer asks the running server as each row of "Who asks".
- Words: the epic's Notes, "Wording".
- New tests: `server-tests/maps-key.test.ts`, `tests/map-choice.test.mjs` (the tables and the random run), `browser-tests/google-maps.spec.mjs`. The made-up key is made at run time, as in `settings-maps.test.ts`. A browser test that handles it turns its trace off.
- Lists that must learn the route or the operation: `route-classes` (`EXPECTED_CLASSES`), `token-routes` (its samples), `gate-routes`, `gate-input-and-via`, `signin-declarations`, `two-step-everyone`; `call-retry`, and the operation lists in `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`.
- Tests touched: `settings.spec` (two texts), `tests/settings-client`, `tests/secret-fields`; the four that use the dialog, `project-devices`, `device-labels`, `view-only`, `every-control`, which get one shared helper in `workspace-helpers.mjs` that answers the route; `editing-controls.mjs` (the window's line goes, the two rows of the list change), `design-walk.mjs`; `tests/style-tokens.test.mjs` (the count for `styles.css` falls). The tests that an old project file's `googleKey` is dropped stay (`project-storage`, `project-model`).
- Older browser tests that it could break: `project-news-told`, `others-while-editing` (the map's exchange and held pointers), `session-in-place`, `another-account`.

**How it can be done with what is there** (read on 2027-01-02, `site-studio/`). Pointers, not a design.

- Server: `shared/routes.ts` beside `settingsMaps` (line 1374); reply schema in `shared/settings.ts`; handler beside `settingsMaps` (`server/api/handlers.ts:1666`) with `deploymentKeyInput(env)`; an operation through `gatedWithoutProject` with a `prepare` (`Installation.ts:1716`), as `readDetails` of `emailStore.ts:449` decrypts; a read in `SettingsStore`, the one reader of `settings_secrets`; the operation as `"read"` in `server/objects/operations.ts`. The associated data is `secretAssociatedData("google_maps_key")`.
- Page: `App.jsx` 340 to 343 (state), 1342 (`selectProvider`), 1931 (the list), 1940 (the line), 2067 (the dialog). `MapCanvas.jsx` 716 (`loadGoogle`), 1135 to 1193 (the engine's life, which removes the old map first today).
- Nothing was ever kept in the browser: the typed key was React state in every version looked at, and project files dropped an old `googleKey` field on opening. So there is nothing to clean up, and a browser's own password manager, which may hold a typed key, cannot be reached from the page. The manual says to delete it there.
- Styles: the rules of `.source-wrap`, `.map-source`, `.source-menu`, `.basemap-style` and `.map-error` go from `styles.css` to a stylesheet of their own with tokens, with `ui-button`, `ui-panel` and `Message` where they fit. The older faults of these parts in `OLDER_FAULTS` (`view-only.spec.mjs`), the contrast and the name of `.map-source` among them, are mended and taken out of that list.
