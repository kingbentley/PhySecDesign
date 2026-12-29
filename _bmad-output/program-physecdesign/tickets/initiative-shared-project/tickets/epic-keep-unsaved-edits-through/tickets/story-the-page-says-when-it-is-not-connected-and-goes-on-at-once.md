---
tracker_id: "SCRUM-434"
id: 2
type: story
title: "The page says when it is not connected, and goes on at once"
parent: "epic-keep-unsaved-edits-through"
covers: ["E03-REQ-06", "E03-REQ-07", "E03-REQ-08", "E03-REQ-09", "E03-REQ-10"]
invariants: ["INV-2", "INV-5"]
context: ["_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md"]
after: [1]
refined: true
hitl: false
risk: medium
---

# The page says when it is not connected, and goes on at once

## Description

The page says when the server cannot be reached, and goes on as soon as it can.

**The banner.** Under the header an Editor reads that nothing is lost while the page stays open. It goes away by itself.

**At once.** When the network is back, or the page is shown again, what waits is tried at once. Today that can take 30 seconds.

**The session.** The saving can learn that the person must sign in again or set up two-step verification while the page does not know. From here on it tells the page, and the right dialog opens.

## Requirements

- **E03-REQ-06 — Not connected (parent R18):** WHEN the browser says that the network is gone, or a request that the page repeats by itself gets no answer, the app shall show an Editor the banner "Not connected. Your entries are kept on this page until you are back online. Keep this page open."
- **E03-REQ-07 — Connected again (parent R18):** WHEN the server answers a request of the project's page, or the browser says that the network is back and no such request is without an answer, the app shall take the banner away.
- **E03-REQ-08 — At once (parent R18):** WHEN the browser says that the network is back, or the page is shown again, the app shall at once try again what waits: saves, readings of the project and readings of the session.
- **E03-REQ-09 — Still once (parent R18):** WHILE one such try is under way, the app shall start no second one, however often the network or the page comes and goes.
- **E03-REQ-10 — The page hears of the session (parent R29):** WHEN a save or a reading is answered that nobody is signed in or that two-step set-up is owed, the app shall read the session itself, again after a while when that fails, until the dialog that is due is open or the session is in order.

The epic says what "unsaved edit", "unfinished work" and "kept edits" mean, and has the wording in its Notes.

## Invariants & Boundaries

- Binding invariants: INV-2 (not lost in silence), INV-5 (true words).
- Must not change: the waits of 2, 5, 15 and 30 seconds while nothing else happens; what is sent, and under which identifier; the lines for an updating server; that an automatic reading does not count as use of the session; what the page does when another account is signed in, until story 5.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-06 | The browser's network off; then a wall's height changed | The banner with the fixed text; Unsaved 1; the height still there. Told once to a screen reader | Browser test with the browser set offline, 1280 and 375 wide; axe; shared classes |
| E03-REQ-06 | The browser says it is online and a save gets no answer; a floor's closed form is looked for with no answer | The banner | Browser test; unit test |
| E03-REQ-06, INV-5 | An answer that the server is updating; a refusal; an answer 500 | No banner; the line that belongs to it | Unit test |
| E03-REQ-06 | A Viewer offline; one who lost the role with an edit unsaved | None; the banner | Browser test |
| E03-REQ-07 | The repeat is answered, saved or refused; the browser is online again with nothing waiting; online again while a save is still without an answer | Gone; gone; still there until an answer comes | Browser test; unit test |
| E03-REQ-07 | The browser says offline and the server answers, as on a computer that runs both | The save goes and is Saved, and the banner goes | Browser test |
| E03-REQ-08 | Four tries without an answer, so that the next is 30 seconds away; then the network is back | The same request at once, then Saved; one entry in the change log | Browser test; unit test with a clock of its own |
| E03-REQ-08 | The same, and the first try after it fails too | The next ones after 2, 5 and 15 seconds | Unit test |
| E03-REQ-08 | The page hidden for a while with a save open, then shown | Tried at once | Browser test |
| E03-REQ-08 | A reading of the project that waits; a closed form's look; a wait for the session | Each made at once | Unit test for each |
| E03-REQ-09 | Offline and online ten times while a request is on its way; and with three edits waiting | One request at a time, each edit under one identifier, in the order made | Unit test; the random runs of story 2.2 with these events added |
| E03-REQ-10 | A save answered `two_step_setup_required`, and the page's own reading of the session fails twice | The set-up dialog opens at the third; the edit is saved once set-up is done | Browser test; unit test |
| E03-REQ-10, INV-5 | "Another account is signed in in this browser", then that account signs out | The session-ended dialog; the line is gone; the same account signs in and the edit is Saved | Browser test |
| E03-REQ-08, INV-2 | Offline with five edits of five kinds, an addition and a deletion among them; online again | All Saved, equal to the store | Browser test |

Verify: Take the network away and change a wall: a banner and Unsaved 1. Give it back: the banner goes and the wall is Saved within a few seconds, with one entry in the change log.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-keep-unsaved-edits-through/epic-keep-unsaved-edits-through.md, sections Requirements, Boundaries and Notes (the rulings and the wording)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 5.1 Project frame (S-01); section 6 The status language; section 8.5 Connection loss and conflicts
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-5, AD-12, AD-20)
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Risk: medium. Requests are tried sooner than before; the identifier and the version keep each from being made twice. No edit leaves the page here.
- Taken from `deferred-work.md` (2026-12-26): the network that is back, the set-up dialog that does not open, and the line that stays after the other account has gone. The closed form and another account are story 5's.
- `tryLater` in `src/sync/saveQueue.js` makes the waits, `waitForSession` and `stillOpen` in `src/projects/projectChanges.js` two more. `asked.tries` counts them. A timer that is overtaken must do nothing later (`turn`).
- `NO_ANSWER` in `postJson.js` is no answer at all; `changeOutcome` puts a 5xx beside it as `unanswered`, and the banner must tell them apart. For a reading, `readProject` in `projectsClient.js` and `recordOutcome` make both `failed`; one of them has to say more.
- `onSessionLost` in `main.jsx` reads the session and opens the dialog that is due. When its read says that another account is signed in, it loads the page again, and until story 5 the edits are gone with it. So here the queue tells the page only of "nobody" and "owed", as the epic rules.
- The banner takes height from the map; at 375 wide with the notice above it the map must stay usable. Two-point alignment on a phone reckons with the map's height (`fitPlanForAlignment`).
- `context.setOffline` of Playwright gives both events. Clock and timers: `holdTimers`, `heldRepeats` in `wall-helpers.mjs`.
- Story 2.4 will add a reading every few seconds: its answers count for the banner too.
