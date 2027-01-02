---
tracker_id: "SCRUM-97"
type: epic
title: "Story 2.7: Property lookup and map views"
parent: "initiative-shared-project"
covers: ["R3", "R28"]
sources: ["_bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md", "_bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md", "_bmad-output/program-physecdesign/deferred-work.md", "_bmad-output/program-physecdesign/accepted-limits.md"]
companions: []
after: []
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
refined: true
risk: high
---

# Story 2.7: Property lookup and map views

## Description

As a designer, I want to find the property by address and switch between street and aerial maps, so that I can place the design where the building really is.

The prototype already searches addresses, shows a street map and aerial pictures without a key, and draws on Google's maps with a key that each person types anew. Version 6 story 1.15 saves one key for the installation and uses it nowhere. This story hands that key to signed-in people's browsers, takes the typed one out, and makes search and the change of map do what they promise when something is late, refused or missing.

## Outcome

I can place the design where the building really is.

## Invariants

- **INV-1 — Only signed-in people:** The server shall give the saved Google Maps key to nobody but a person with a live session of an active account that owes no two-step set-up, and through one route alone.
- **INV-2 — The key is written nowhere:** The system shall write the key to no log, history, store of the browser, file, report or address of its own.
- **INV-3 — Looking changes nothing:** The app shall change, save and undo nothing in a project because someone searched or chose a map.
- **INV-4 — Coordinates typed stay here:** The app shall send no coordinates that a person typed to an address service.
- **INV-5 — A provider that is away takes no design with it:** The app shall keep the design on the page, on a map and usable, whatever becomes of a provider of maps or addresses.

The invariants of version 6 stories 2.3 to 2.6 and 2.27 stay in force.

## Requirements

The "key" is the Google Maps key saved in Settings. The "list of maps" is the menu at the top right of the map. The "map" is what lies under the design, and its "pictures" are the tiles and images that a provider sends. The "aerial map" is USGS's; "Street" and "Satellite" choose the kind, for Google too. "Begun", "check" and "session ended" are as in version 6 story 2.4.

**Who gets the saved key**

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

**Google Maps in the workspace**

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

**Finding a property**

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

**Street and aerial, and a provider that is away**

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

## Story Coverage Matrix

| Story | Slice | Requirements covered | Binding invariants |
| --- | --- | --- | --- |
| 1 | Google Maps is there for every member, with the key an administrator saved | E07-REQ-01 to 28 | INV-1, INV-2, INV-3, INV-5 |
| 2 | An address or coordinates take the map to the property, and nothing else moves | E07-REQ-29 to 45 | INV-3, INV-4, INV-5 |
| 3 | Every map shows the design in the same place, and says so when its pictures are missing | E07-REQ-46 to 57 | INV-2, INV-3, INV-5 |

## Source criteria

As a designer, I want to find the property by address and switch between street and aerial maps, so that I can place the design where the building really is.

Covers: FR-3, FR-70 (saved map key in use). Screens: S-03.

**Core behaviour**
- Searching by address or by coordinates moves the map view to the result and changes nothing else.
- Street mapping from OpenStreetMap works with no key.
- Switching between street and aerial views leaves the aligned plan and every device at the same geographic position.
- With a Google mapping key saved in Settings (story 1.15), Google mapping is offered to every member of every project without anyone entering a key.
- The prototype's per-session key dialog is removed.
**Refusals and edge cases**
- A lookup that fails, or a provider that is unavailable, shows a plain message.
- Without a saved key, Google mapping is not offered.
- The Google mapping key is sent only to the browsers of signed-in users.

**What is there already, and where the rest is met.** Read in the code on 2027-01-02 (`site-studio/`); no test was run.

| Criterion | Today | Left to do |
| --- | --- | --- |
| A search moves the map and changes nothing else | `AddressSearch.jsx` and `geocoding.js` search on a press, from the browser. Nothing is saved. But `locateProperty` (`App.jsx:1347`) also changes the tool, and Escape in the field reaches the window's handler (`App.jsx:1236`), which drops a wall, route, zone or alignment that was begun | E07-REQ-35, 36 |
| By coordinates | Two decimal numbers are read on the page (`parseCoordinates`). Any other form, such as degrees and minutes or "41.88 N", is taken for an address and sent | E07-REQ-32 to 34 |
| Street map with no key | Built (`MapCanvas.jsx:297`) | Kept: E07-REQ-46 |
| Switching leaves plan and devices | Built for both engines, by coordinates; the view is kept (`MapCanvas.jsx:1142`, `1189`). For Google no test looks at where the drawing lies | E07-REQ-47, 48, with a stand-in that projects |
| Google for every member with the saved key | No route answers the key. The page takes a typed one (`App.jsx:341`, `2067`) | E07-REQ-01 to 25 |
| The dialog is removed | It is there, with its entries in two test lists | E07-REQ-26 |
| A failure is said plainly | Said for search and for Google. A failed load of Google leaves an empty map; a line about one provider is taken away by another's picture (`MapCanvas.jsx:118`); the line for missing pictures comes once and never again (`304`) | E07-REQ-20, 21, 43, 51 to 53 |
| Only to signed-in browsers | No route | E07-REQ-01 to 09 |

## Done when

- With a made-up key saved in Settings, an Editor and a Viewer of different projects each choose Google Maps without typing a key, with a stand-in for Google's script; with no key saved, neither is offered it.
- Every kind of caller in the table "Who asks" gets the answer that the table gives, and the key is found in no log line, activity entry, other reply, project file, report or browser storage.
- No order of choosing maps, answers, refusals, sign-outs and project changes leaves the page without a map, or with Google's frame after the person has gone.
- A search, and every change of map, adds no entry to the project's change log and takes away nothing that was begun.
- The drawing's corners and the devices are at the same latitudes and longitudes on all maps, by the stand-in that projects as Google's map does.
- The prototype's key dialog is gone from the app, the tests, the README and the manual.
- Every entry of `deferred-work.md` that version 6 story 2.7 owned is closed or has another owner.
- Every criterion under Source criteria is met, and the program's definition of done (C18) holds, as far as it can be shown without a real Google key.

## Boundaries

- Non-goal: importing, placing, aligning and locking a drawing (2.8). "Bring plan here" and "Import plan" on the card of a found place stay as they are.
- Non-goal: storing the drawing's image (2.9), searching for devices (2.10), undo (2.18).
- Non-goal: remembering the chosen map or the last view for a person or a project.
- Non-goal: another address service, or a setting for one; other keyed providers (limit 15 of 1.15).
- Non-goal: a full content security policy (accepted-limits.md, story 1.1, row 10). This story adds no host that the prototype did not use already; the list of them is in the Notes for whoever writes it.
- Non-goal: maps in reports. A report holds no map pictures today, and none are added.
- Non-goal: trying a real Google key. None is made or asked for.
- Non-goal: the rest of `styles.css`. Only the rules of the search, the list of maps and the map's line are converted.
- Must not change: what a check for changes answers; how an edit is saved; the route classes and the gate; how the key is saved, replaced and removed in Settings; what either map engine draws of the design.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/initiative-shared-project.md, section Requirements, R3, R28
- source — _bmad-output/program-physecdesign/archive-v6/epics-PhySecDesign-2026-11-18/epics.md, section "Story 2.7: Property lookup and map views"; choice CA-37
- product — _bmad-output/program-physecdesign/prd-PhySecDesign-2026-11-16/prd-PhySecDesign-2026-11-16.md, FR-3, FR-68, FR-70
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, sections 7.1 Plan workspace (S-03), 17.4 Administration, Settings (S-33)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/design-canvas.md, rows "Plan workspace with device inspector" (S-03) and "Administration: Settings" (S-33)
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md, AD-12, AD-16, AD-17, AD-22
- before — _bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-settings-installation-sign/decisions.md, D-9, D-10, D-17, D-18, limits 7 to 9 and 15
- deferred — _bmad-output/program-physecdesign/deferred-work.md, the entries owned by version 6 story 2.7, and "Deferred from: story 2.7, its refinement"
- limits — _bmad-output/program-physecdesign/accepted-limits.md, story 1.1, row 10 (security headers)


## Notes

Every decision below is Claude's, accepted on the product owner's instruction, 2027-01-02. The product owner can overrule any of them.

- Decision: refined on the settled path. FR-3, FR-70, the criteria and CA-37 say what happens; no epic PRD, UX or architecture is written.
- Decision: there is no prerequisite. Story 1.15 (the saved key), 1.19 (tokens refused by class), 2.1 to 2.6 (the shared project) are built, and no fix story in Epic 12 is needed first. Nothing unbuilt is leant on: the missing full content security policy blocks nothing.
- Decision: three parts, the key first, as the riskiest. Search is its own part, because it goes to another provider and has its own table.

**Who gets the key**

- Decision: this takes up one line of story 1.15's D-10, "no route ever answers the key", for this one key. CA-37 foresaw it: a map key cannot be kept from the browser that uses it. The email service's key and the mail password stay as D-10 has them.
- Decision: one new route, `GET /api/v1/maps/google-key`, class `personOnly`, with no project and no input. The class does the work: the gate refuses tokens, ended sessions, deactivated accounts and owed two-step set-up before the handler matters. No rule is added to the gate. A project in the input was weighed: `personOnly` with a project admits Editors only, and `read` admits tokens, so either would need an exception in the gate.
- Decision: so somebody signed in who is a member of no project gets the key if they ask the route by hand. The app never asks, as they have no map. The Settings notice already says "anyone signed in can read it".
- Decision: the reply has a `state`, `none`, `ready` or `unreadable`, and with `ready` the `key`. It tells no one who saved the key, when, or its last four characters; those stay in Settings. So it says nothing of who did what (version 6 story 2.27).
- Decision: a key that cannot be read is answered as `unreadable`, not as a refusal. The codes there are (`deployment_key_missing`, `deployment_key_mismatch`) speak of two-step verification and of the deployment, which a Viewer has no use for. For the operator: `KeyGuard` already logs a missing or other deployment key once for each start; a value that does not decrypt under the right key gets one line of its own, once for each start, naming no value.
- Decision: the key is decrypted in the gate's one await, as the emails' key is, and the deciding step compares the stored ciphertext with the one decrypted. If it is gone, `none`. If it is another, it is decrypted and decided once more; if that happens twice in a row, `internal_error`, and the page says "could not find out".
- Decision: no extra origin check. The session's cookie is `SameSite=Lax`, the reply is JSON with `no-store` and `nosniff` and grants no other origin, so a foreign page can at most open it in the person's own tab and not read it. Tests pin these headers.

| Who asks | Answer |
| --- | --- |
| Nobody signed in; a session that has ended, timed out or was signed out elsewhere | `not_signed_in` |
| Someone invited who has not finished; someone at the second step of signing in | They have no session: `not_signed_in` |
| A deactivated account, with its old cookie | `access_changed`; after the kept time, `not_signed_in` |
| An account that owes two-step set-up | `two_step_setup_required` (the route is not in `SETUP_ONLY_ROUTES`) |
| A Viewer, an Editor, an administrator, a person in no project | The state, and the key if one can be read |
| An access token, read-only or not, also an administrator's; agent access off | `needs_a_person`; `agent_access_off` |
| A reviewer with a review link | Has no session, and its page shows no map: `not_signed_in` |
| `HEAD`; another method; any query | As the GET, without a body; `method_not_allowed`; `invalid_input` |

The app has no session with raised rights, and no state in which a password change is owed: both were looked for and not found.

- Decision: what protects the key is the restriction in Google's console, and not this route. Whoever was signed in once can have copied it. Restricted to the installation's public address, it serves no other website; restricted to the Maps JavaScript API, it opens no other service of Google's. A program that is no browser can still claim the address, so the manual also advises a limit on requests. Removing the key in Settings, signing out or deactivating someone does not end it: that is done at Google. Settings and the manual say so.

**The key and Google's map on the page**

- Decision: the page asks when the list of maps is opened, each time anew, and at no other time. Asking as the project opens was weighed: the key would go to every browser, also of those who never use Google. Cost: the third line of the list comes a moment after the first two.
- Decision: so the key is on the page from an answer that holds it until Google's map goes or the list is closed without choosing it. It is a value in memory, never in storage, in the page's own address or in a text. Google's script takes it in its address (`maps.googleapis.com/maps/api/js?key=…`); Google offers no other way. The browser may keep that address with the script in its cache: accepted.
- Decision: Google's script does not stay in the page. The code already puts it in a frame made for it and removes that frame with the map (`MapCanvas.jsx:1157`, `1191`). So a sign-out, another account or another project takes script and key away. That frame is of the app's own origin, so while it is there, Google's script could read the page, as on every site that uses it. Cost accepted for those who choose Google; E07-REQ-18 keeps it from everyone else.
- Decision: an answer changes the list and never the map. A key that is replaced or removed leaves a map that is shown alone, so nobody loses a map in the middle of drawing because of a change in Settings.
- Decision: the map shown stays until Google's script is ready, and is exchanged then. Today it goes at once, and a failed load leaves nothing. Cost: for a moment two maps are in memory.
- Decision: after a refusal the page goes back by itself. Google's own error map is grey, and the design on it is hard to use. What was begun is the workspace's and is kept.

Two small machines, in one module without React (`src/mapChoice.js`, proposed), each run against any order of events.

| The list's answer | list opened | answer | no answer, unusable, 10 s | says session ended, deactivated, set-up owed | list closed | session-ended or set-up dialog | left, signed out, other account |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Closed | asking | a late one: nothing | nothing | nothing | - | nothing | ended |
| Asking: "Looking for Google Maps…" | - | ready, none or unreadable | not known | nothing taken; the session is read | closed, request abandoned | closed, abandoned | ended, abandoned |
| Ready: Google Maps can be chosen | - | does not happen: one request, one answer | the same | the same | closed, key forgotten unless Google was chosen | closed, key forgotten | ended, key forgotten |
| None, unreadable or not known: its line | - | the same | the same | the same | closed | closed | ended |
| Ended | nothing | nothing | nothing | nothing | nothing | nothing | nothing |

| The map | Google chosen | another map chosen | script ready | script failed, or 20 s | Google refuses the key | pointer held down | session-ended or set-up dialog | left, signed out, other account |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Own map (street or aerial) | opening | that map | (from an abandoned opening) nothing | nothing | nothing | - | stays | gone |
| Opening Google: the own map stays | stays; its key is the one of this opening | that map; the opening abandoned | Google's map at the same view; the line goes | own map; the line says so; the frame goes | own map; the line says so; the frame goes | "ready" waits until it is let go | goes on; the line is there afterwards | gone, with frame and key |
| Google's map | stays | that map; frame and key go | does not happen: once for each frame | does not happen | own map of the same kind at the same view; the line; frame and key go | the exchange waits until it is let go | stays under the dialog | gone, with frame and key |

| What else can come | What happens |
| --- | --- |
| Google refuses twice, or after the frame has gone | Nothing |
| Ready and refused in one moment, with a pointer held | The later one counts: the own map stays |
| Waiting for a pointer whose release never comes | `watchPresses` of `MapCanvas.jsx` already ends a press at a lost pointer, a menu and a lost window |
| Street or Satellite pressed while Google is opened | The own map changes; Google's opens in that kind |
| The floor, the role or an alignment changes meanwhile | The map is exchanged all the same; what is drawn comes from the workspace |
| The same person signs in again in the session-ended dialog | The page and its map go on |
| The page comes back by the browser's Back | After a full load of the page a new start with the street map. From the browser's memory: as it was left, and the page's own check reads the session |
| The page is reloaded | Street map; nothing is asked for |

**Search**

- Decision: the provider stays Photon (`https://photon.komoot.io/api/`), asked from the person's browser. Through the server was weighed: the installation would then see and could log everyone's addresses, all would share one address at Photon and its limit, and the server would need a way out to the internet that a closed network may not have. Cost: Photon sees the person's network address, and by the browser's headers the installation's public address (`Origin`, `Referer`), never the project's page: the browser's own rule sends the origin alone across origins. A test pins it. The installation logs nothing of a search, as it never hears of one.
- Decision: Photon's terms, read on its page on 2027-01-02: free to use, "please be fair - extensive usage will be throttled", no promise of availability. A search by a pressed button, five results, none repeated by itself, and equal searches answered from memory fit that for a proof of concept. Beyond it, an installation needs a service of its own: `VITE_GEOCODING_URL` exists, but only for whoever builds the app, and the self-hosted image's build does not take it. Recorded in `deferred-work.md`.
- Decision: what is read as coordinates, latitude first: two decimal numbers with a comma or a space between; with a sign, or with N, S, E, W before or after each, in which case the letters give the order; with or without "°" and brackets. Not both a sign and a letter. Latitude to 85 (the maps end there), longitude to 180.
- Decision: what looks like coordinates and is not read is not sent: degrees with minutes or seconds, a decimal comma, a lone number with a point, three numbers, a `geo:` text, and any text with "://" or with two numbers of three or more decimals in it. It is answered with how to write them. A postcode, or a house number with a street, is an address. A plus code is sent as text: it cannot be told from a name for certain. Accepted.
- Decision: the tool stays. The prototype goes back to "Select" when a place is chosen; the criterion says "nothing else". On a phone the open panel closes, so that the map can be seen: that is view too.
- Decision: a found place belongs to the property and not to a floor, so search, results and card stay when the floor changes. "Bring plan here" moves the drawing of the floor shown when it is pressed, as its words say, by the rules of every move of it.
- Decision: earlier answers are kept for one open project, 30 at most, and go with it. Today they stay in the page's memory for the next person.

| The search | text changed, cleared, Escape | pressed: an address | pressed: coordinates | pressed: unreadable or empty | answer | no answer, refused, unusable, 10 s | result chosen | floor changed, dialog over the page | project left, signed out, other account |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Idle | idle | asking, or found at once from memory | placed | idle, with the reason | a late one: nothing | nothing | - | stays | ended |
| Asking | idle, abandoned | the control is off, and Enter does nothing | does not happen: changing the text went to idle | the same | found, or nothing found | idle, with the reason | - | stays; the answer is taken | ended, abandoned |
| Found | idle | asking | placed | idle, with the reason | nothing | nothing | placed | stays | ended |
| Placed: the map has moved | idle; the map stays | asking | placed | idle, with the reason | nothing | nothing | - | stays | ended |
| Ended | nothing | nothing | nothing | nothing | nothing | nothing | nothing | nothing | nothing |

Escape changes no text: it closes results and card and abandons a request.

**Maps**

- Decision: the chosen map stays the person's own, for the open page. The code keeps it in the page today (`App.jsx:340` to `342`), stories 2.1 to 2.6 save nothing of it, and the manual says so. Importing a drawing and starting a two-point alignment go on choosing Satellite by themselves.
- Decision: between OpenStreetMap and Google it is two engines, between Street and Satellite one. Both take the same latitudes and longitudes. The view is handed over by its middle and its zoom; a zoom that is no whole number is rounded, and one beyond 3 to 22 is limited.
- Decision: "pictures missing" is judged for the view in sight: four failures since the map last moved or changed. Counted for ever, as today, the line comes late in a long session and never twice. Each line belongs to a source (street, aerial, closer aerial, Google), and only that source, a change of map or the person takes it away. Outside the United States the aerial service may send empty pictures rather than failures; this cannot be told, so the standing line says where the pictures are.
- Decision: what each provider learns from a map is the area looked at and the person's network address; the manual says so. Nothing more is asked of the person, as it is so since the prototype.

**What never was tried against Google itself.** There is no key, and the tests use a stand-in. So nobody has seen: that the saved key loads the map; that a key restricted to the public address is accepted from the app's own frame; what Google does for a refused, unpaid or exhausted key, and that it always says so through `gm_authFailure`; where its overlay lays the drawing, and how it looks when zoomed; its zoom and `fitBounds` at the closest levels; touch; WebKit; and how long `google.maps.Marker`, which the app uses, goes on working. Story 3 writes this list into the manual's record of what was not verified.

**Hosts that the page asks, for a later content security policy:** `tile.openstreetmap.org`, `basemap.nationalmap.gov`, `imagery.nationalmap.gov`, `photon.komoot.io`; with Google chosen `maps.googleapis.com` and what its script asks for; and `fonts.googleapis.com` with its font files, from `styles.css`, on every page.

**Wording** (to be used as written)

| Where | Text |
| --- | --- |
| List of maps | "Looking for Google Maps…"; "Google Maps" with "Street & satellite"; announced: "Google Maps can be chosen." |
| The same | "Google Maps cannot be used: its saved key cannot be read. Ask an administrator." |
| The same | "Could not find out whether Google Maps can be used. Open this list again to try once more." |
| The same, Google's map shown and no key any more | "The Google Maps key was removed. The map shown stays until you choose another." |
| Above the map | "Opening Google Maps…" |
| Above the map | "Google Maps could not be opened. The map you had is still shown." |
| Above the map | "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key." |
| Above the map | "Some street map pictures could not be loaded. Check your connection, or choose another map." |
| Above the map | "Aerial pictures could not be loaded here. They cover the United States only. Choose Street, or Google Maps if it is offered." |
| Above the map | "The closer aerial pictures could not be loaded. The coarser ones are shown." |
| Below the search field | "An address is sent to Photon, a public address service. Coordinates are not sent." |
| Search, unreadable | "Write coordinates as latitude, longitude in decimal degrees, for example 41.8898, -87.6366. Nothing was sent." |
| Search, service | "Address search is busy. Wait a moment and try again."; "Address search did not answer in time. Try again, or enter coordinates."; "Address search could not be reached. Check your connection, or enter coordinates."; "Address search is not available right now. Try again later, or enter coordinates."; "Address search answered something that cannot be used. Try again, or enter coordinates." |
| Settings, beside the key | Visible to signed-in users: "this key is sent to the browsers of signed-in users so they can load Google maps, so anyone signed in can read it. In Google Cloud, restrict it to this installation's public address and to the Maps JavaScript API." |
| Settings, before removal | "Members will no longer be offered Google maps. A page that shows one keeps it until it is reloaded or another map is chosen. This does not end the key at Google: delete it in Google Cloud too. You can save a key again later." |
