---
title: "Google Maps is there for every member, with the key an administrator saved"
ticket: 1
status: built
interactive: false
review: "medium by the builder; then a separate review by a fresh agent (one medium, four low) and three low findings of CodeRabbit, all fixed in one round. The fixes of the round have not been reviewed again"
baseline_revision: "9b65ad5aa5564b445138573348526ee2ba286363"
---

# Google Maps is there for every member, with the key an administrator saved: result

Paths are under `site-studio/`. A signed-in person's browser gets the saved Google Maps key from one route, when the list of maps is opened. The list offers Google Maps or says why not. Google's script loads in a hidden frame while the map shown stays, and is exchanged for it only when it is ready and nothing is held. The window in which a key was typed is gone.

## What is where

- Server: `shared/routes.ts` (`mapsGoogleKey`, `GET /api/v1/maps/google-key`, `personOnly`, no input), `shared/settings.ts` (`mapsGoogleKeyReply`), `server/api/handlers.ts`, `server/installation/Installation.ts` (the operation), `server/installation/settingsStore.ts` (`readMapKey`, `mapKeyAnswer`), `server/objects/operations.ts` (`read`). The gate is unchanged.
- Page: `src/mapChoice.js` (both tables of the epic in one state without React, and its request), `src/mapsKeyClient.js`, `src/MapSources.jsx` and `src/map-sources.css` (the list and the line), `src/MapCanvas.jsx` (the two engines and the exchange), `src/App.jsx`, `src/main.jsx` and `src/sync/accessListHost.js` (`isCovered`), `src/admin/settingsClient.js` (two texts).
- Tests, new: `server-tests/maps-key.test.ts`, `tests/map-choice.test.mjs`, `browser-tests/google-maps.spec.mjs`.
- Lists that learned the route or the operation: `route-classes`, `token-routes`, `signin-declarations`, `two-step-everyone`, `two-step-routes`, `invitation-routes`, `call-retry`, and the operation lists of `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`. `gate-routes` and `gate-input-and-via` needed no change and pass.
- Older tests changed: `settings.spec` (two texts); `project-devices`, `device-labels`, `view-only` and `every-control` use `standInGoogle` and `chooseGoogle` of `workspace-helpers.mjs`; the Google stand-in now takes the map's options from the second argument, keeps a new centre, and names itself so that no error's stack holds the script's address; `editing-controls.mjs`, `design-walk.mjs`; `view-only`'s `OLDER_FAULTS` lost `.source-menu small`, `.basemap-style > button` and `.map-source`; `style-tokens` (the count of `styles.css` 312 to 297, two new layers); `tokens.css`.
- Records: `deferred-work.md` (two entries closed, two new), `accepted-limits.md` (three rows), `README.md` (one sentence that had become false).

## Rulings (Claude)

Each is `Ruling: decision - why - cost if wrong`.

1. E07-REQ-08 needs no correction - the router records use for a non-GET alone (`server/api/router.ts`), and the gate's decision writes nothing; a test compares every table - none.
2. With no server the state is given no `ask`, and answers the list "no key" itself - E07-REQ-27 is then testable without a page - none.
3. An answer of "no key" writes and announces nothing - the wording has no text for it - a screen reader hears nothing after opening the list.
4. The three other lines are announced with their own words; "Google Maps can be chosen." for a key - E07-REQ-17 - none.
5. Choosing Google Maps keeps Street or Satellite as it was (the old window changed it to satellite) - E07-REQ-47, and "Google's opens in that kind" - one more press for who wanted satellite.
6. The button's name is "<map shown>, choose map provider" - its name then holds its visible text, an older axe fault the ticket says to mend - tests that name it.
7. Escape in the open list closes the list alone, and the opening button takes the focus also on a mouse press - E07-REQ-28 must not drop a begun wall; part 2 has Escape in the search - none.
8. "Another account takes the page over" is told to the page by `isCovered` (edits not kept), not by `isBarred` - `isBarred` is also true for a moment as the same person signs in again, whose map has to go on - while a sign-in of another is still in doubt, Google's frame stays under the dialog.
9. An answer of `access_changed` with this account also takes the role from the page, as a check's does - E07-REQ-16 - none.
10. A script that is ready but of which no map can be made counts as "could not be opened" - no page without a map - none.
11. The line for a damaged value is `{"event":"map_key_unreadable","object":"installation"}`, written only once the gate has admitted the caller - nothing is written for a stranger - none.
12. The line that says Google Maps is opened takes no press and only its own width; the failed and refused lines lie over a phone's coverage card, and the open list over both - found by pressing at 375: the opening line covered a camera, and the list could not be pressed (E07-REQ-19, 28) - those two lines cover the top of the card until dismissed.
13. The lines are a plain live region with the warning colours of the older map line, not `Message` - `Message` is a red alert that takes the focus ring, and the ticket says "where they fit" - a look that a later story may unify.

## Faults put in

Each was seen to fail and taken out again.

- Server (`maps-key.test.ts`): a stale read answered; the key logged; a use counted; the log line each time; another origin granted; answered before the gate; class `read`.
- State (`map-choice.test.mjs`): exchange under a held pointer; a refused frame taken up again; a late "ready" of an old frame; the request not abandoned; a dialog leaving the list; "gone" keeping the frame; the own choice keeping the frame; a late answer taken. The random run does not catch the last one, as the request's abandoning hides it; the fixed test "the state itself takes one answer for the opening" does. It first passed "a dialog leaves the list" too, until a check was added.
- Browser (`google-maps.spec.mjs`): asked as the project opens; no answer taken as no key; Google offered above the other maps; the own map removed while opening; a failed script saying nothing; a late refusal ignored; presses not reported (mouse, and finger); an alignment dropped at the exchange; a removed key taking the map away; a session answer not passed on; asked without a server; a covered page not told; a deactivation not given to the role; a dialog taking the map off; the list left in the top bar's layer.

Random run: 1200 orders of 120 steps. Reached: opening 1374, ready and waiting 1102, Google's map 440, exchange waiting 385; each event at least 1800; list states at least 2297. The numbers are asserted as least counts.

## Verification & AC Proof

Server tests are `maps-key.test.ts` (S), unit tests `map-choice.test.mjs` (U), browser tests `google-maps.spec.mjs` (B), all Chromium.

| ID | Implementation | Test | Result |
|---|---|---|---|
| E07-REQ-01 | `shared/routes.ts:1392`, `settingsStore.ts:346,360` | S "who is answered" | pass |
| E07-REQ-02 | the gate, class `personOnly` | S "every other caller is refused as the table says" (whole replies equal with and without a key) | pass |
| E07-REQ-03 | the gate | S the same (four tokens, agent access off); `token-routes` | pass |
| E07-REQ-04 | no `projectField` | S "a person in no project" | pass |
| E07-REQ-05 | `Installation.ts:1203`, `settingsStore.ts:360` | S "as it is now", four cases | pass |
| E07-REQ-06 | `settingsStore.ts:346` | S "a key that cannot be read", three cases | pass |
| E07-REQ-07 | `server/http.ts` (unchanged) | S "kept by nobody on the way"; HEAD and other methods | pass |
| E07-REQ-08 | `operations.ts` `read` | S "leaves no trace" (every table, no cookie set) | pass |
| E07-REQ-09 | `mapsKeyClient.js`, `mapChoice.js` `view` | S "nowhere else"; B first test (page, address, title, stores, IndexedDB, project file, report, console) | pass; the report's pages are pictures, so its bytes say little |
| E07-REQ-10 | `settingsClient.js:98,107` | U "Settings says"; `settings.spec` | pass |
| E07-REQ-11 | `mapChoice.js:143` | B first test | pass |
| E07-REQ-12 | `MapSources.jsx` | B first test, Editor and Viewer | pass |
| E07-REQ-13 | `mapChoice.js:127` | B "With no key" | pass |
| E07-REQ-14 | `mapChoice.js:127` | B "With no key" (answered by the test) and S | pass |
| E07-REQ-15 | `mapsKeyClient.js` | B "With no key" (500, not JSON, cut off, 10 s); U | pass |
| E07-REQ-16 | `App.jsx:348` | U; B signed out, set-up owed, deactivated | pass |
| E07-REQ-17 | `MapSources.jsx` | B "The answer comes into the open list" | pass |
| E07-REQ-18 | `MapCanvas.jsx:1169` | B first test (no request before the choice) | pass |
| E07-REQ-19 | `MapCanvas.jsx:1200` | B "While Google Maps is opened" | pass |
| E07-REQ-20 | `MapCanvas.jsx:717` | B "A script that is blocked" (blocked, 20 s) | pass |
| E07-REQ-21 | `mapChoice.js:66` | B the same (before), "A key refused once" (after, wall finished) | pass |
| E07-REQ-22 | `mapChoice.js:59`; `MapCanvas.jsx`, `hold`, `release`, `letGo`, `watchPresses`, `CLICK_WAIT_MS` | B mouse drag, refusal under a press, finger drag; a finger's tap with Google ready, refused, and a drawing owed; no click, and a new press in that time; U | pass |
| E07-REQ-23 | `mapChoice.js:66` | U; B "While Google Maps is opened" | pass |
| E07-REQ-24 | `mapChoice.js:66` | B "A key removed or replaced" (the change made through the API as a second person); U | pass |
| E07-REQ-25 | `App.jsx:359-365` | U every state of both tables; B sign-out and another person, another project, covered page, same person again | pass |
| E07-REQ-26 | the dialog removed | U over the source; `every-control` | pass |
| E07-REQ-27 | `App.jsx:347` | B "Without a server" | pass |
| E07-REQ-28 | `MapSources.jsx`, `map-sources.css` | B keys alone, 1280 and 375, `expectWholeButtons`, `expectSharedClasses`, axe; presses by position | pass |
| INV-1 | the route | S "who is answered", "nobody else" | pass |
| INV-2 | | E07-REQ-09 | pass |
| INV-3 | nothing of a choice reaches the project | `every-control` (the list's controls save and send nothing) | pass |
| INV-5 | | B blocked, refused, no answer | pass |

## Runs

- Type check: pass. Unit tests: 2677 pass, 8 skipped. Sites tests: 4 pass. Build: pass.
- Server (the route is new in `shared/`): `maps-key`, `route-classes`, `gate-routes`, `gate-input-and-via`, `token-routes`, `signin-declarations`, `two-step-everyone`, `call-retry`, `account-store`, `setup-store`, `signin-store`, `invitation-store`, `two-step-store`, `invitation-routes`, `two-step-routes`, `settings-maps`.
- Browser, Chromium, `--trace off`: `google-maps` (16); `view-only`, `every-control`, `project-devices`, `device-labels`, `others-while-editing`, `save-state`, `project-floors` (114 with an earlier `google-maps`); `settings`, `project-walls`, `project-news-told`, `session-in-place`, `another-account`, `project-drawing` (the held pointers, the map element and the session wiring). `settings` to `project-drawing` ran before the last changes of the lines' and the list's styles.
- `google-maps` once more with Chromium at an iPhone 15's screen: 16 pass. The config change is not kept.
- Seen to fail first and mended: `others-while-editing`'s finger drag (the restyled switch was 2 px taller; the search box stretched over the camera); at a phone's size the held-drag test had its camera under the coverage card, and now says so if it does.

## Review

Medium, both passes by the builder: the diff read for itself, then against the ticket, `AGENTS.md`, `REVIEW.md` and `TESTING.md`. Fixed from it: the switch buttons had no shared class; `googleType` was left over; the lines and the list could not be pressed where they overlap; the list's button did not take the focus in Safari. No finding rejected. This is not an independent review.

## Separate review and CodeRabbit

A fresh agent reviewed part 1: **one medium and four low findings**, no high one. CodeRabbit's round on the pull request added three low ones. Each was checked against the code; none was rejected.

| # | Finding | Outcome |
|---|---|---|
| M1 | A finger's or pen's tap was lost when the maps were exchanged: the hold ended 0 ms after `pointerup`, before the tap's click. A postponed drawing ran on the same timer | Fixed. The one mechanism stays: after a touch or pen is let go by `pointerup` the hold lasts until the click is handled, or `CLICK_WAIT_MS` (500) with none. `pointercancel`, mouse, `blur` and a frame that is gone are as before; a call that lets go of nothing now leaves the timer as it is |
| L1 | The finger drag test did not check that the camera moved | Fixed: it compares the camera's place |
| L2 | "... m measured distance" stayed after an exchange, its line gone | Fixed: the length goes with the engine that drew the line, so limit 3 of `accepted-limits.md` is true |
| L3 | The first key saved between the reading and the decision was untested | Test added to `maps-key.test.ts` |
| L4 | Comments misplaced or overstated | Put right |
| C1 | The stand-in for `Storage.prototype.setItem` was never shown to be called | Fixed: its calls are counted |
| C2 | Google's frame can be focused by keyboard and showed no ring | Fixed, but not with `ui-focus-ring`: a frame that holds the focus matches neither `:focus` nor `:focus-visible` here (tried in Chromium), so that class never shows. `ui-focus-inside` (`components.css`), drawn inside the edge as the map element clips, is set from the frame window's own focus and not after a pointer |
| C3 | The failed and refused lines had no shared class | `ui-warning` added to `components.css` with the declarations `.map-error` had, and worn by this line and the older map message; the look is unchanged |

Rulings of this round:

14. A finger's drag gives no click, so what waited for it (the drawing, the exchange) comes 500 ms after the lift, not at once - the ruled limit - a dragged marker that the server refused stands where it was dragged for that moment. `others-while-editing`'s finger drag failed on it (it read the marker's place just before the drawing) and now waits for the drawing.
15. `ui-warning` is a new shared class, not `ui-alert` and not a listed exception - `ui-alert` is the red error box and would change what is seen - both its uses are on the workspace, not on a second screen as K26 words it; other screens' amber boxes are not moved to it. This replaces ruling 13's "a later story may unify" for these two lines only.

Seen to fail first, on the code before the fix: the tap with Google ready (no device), the tap on Google's map refused (placed by the own map under the finger, not by Google's), the tap during a drawing (device not chosen), the measurement (still shown); the first-key test with `none` answered there. The tap tests need a drawing or an exchange that takes the target away: a drawing that leaves a marker in place loses no tap in Chromium, which finds the target anew. The no-click test passed before the fix too; it guards the new timer.

The reviewer's probe also had 2 of 8 finger taps place nothing with no exchange. Not a fault of the app: both taps (the third and sixth) were a few pixels right of the label of a device placed before, and Chromium moves a finger's tap onto a target nearby (the click came 6 px left and 5 px up, inside the label), which chooses that device. With the fix the probe places 6 of 8 by finger, with and without Google becoming ready during the tap (the same two taps), and 8 of 8 by mouse.

Runs of this round: type check; unit tests 2677 pass, 8 skipped; sites tests 4; `maps-key` and `settings-maps` 35; build. Browser, Chromium, `--trace off`: `google-maps` and `project-devices` 45 on the final code; `others-while-editing` 16, `view-only` and `project-drawing` 18, `every-control` and `project-walls` 7, each before C1 to C3, which change Google's frame, the two warning lines and one test.

## Not checked

- Google itself, with any key: the epic's list under "What never was tried against Google itself" holds as it stands.
- WebKit: not installed here. The new browser tests were written for it (focus(), no Tab, polled reads) and have not run in it.
- A real phone, pen and real touch: how late their click comes (WebKit too); Google's real map under a tap and its own focus outline inside the ringed frame.
- A screen reader; the self-hosted images; a deployment on Cloudflare.
- The browser's Back from its memory (no code of this part decides it).
- The whole browser suite (CI, once the pull request is ready). Among the files not run here is `style-capture`.

## For the next parts

- Part 2: the two entries under "Deferred from: story 2.7, its first part".
- Part 3: the manual and its tools still describe the typed key (`deferred-work.md`).
