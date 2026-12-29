---
title: "My kept edits are offered to me again"
ticket: 6
status: built
interactive: false
review: "medium"
review_model: "opus"
baseline_revision: "7cd9daf79fa460a1c5135770ad54cfc502c54d3d"
---

# My kept edits are offered to me again: result

Paths are under `site-studio/`. The account whose edits story 5 kept is told of them on the project's page, on the projects list and on "Project not found", reads them in a panel, copies them and discards them. Putting them back is story 7.

## What is where

- `src/account/keptOffer.js`: the one place that says what is offered. Which page offers which project, the words of a notice, the front page's choice, and the watch over storage. No React and no DOM. Its head has the table of pages.
- `src/account/keptText.js`: one kept edit as the panel shows it and as it is copied: its reasons, values and text.
- `src/account/sessionFor.js`: "read the session for this account, then do this", for "Show them", "Discard" and the storage event, with the table of its states in its head.
- `src/sync/sameValue.js`: whether two values are the same, for the save queue and the offer.
- `src/account/keptEdits.js`: `readKept` (the account's own entries), `takeKept` (edits taken out one by one, answering which).
- `src/account/KeptNotices.jsx`, `KeptPanel.jsx`, `kept.css`, `keptContext.js`: the notices and the panel.
- `src/main.jsx`: holds the watch and `sessionFor`, through which every reading of the session that the page makes goes, so that each vouches for the entries there as it was sent; hides the page as it goes for another account.
- `src/sync/unsavedText.js`: `valueLines` is exported; a value of a shape the page cannot write is written as it is held. `itemKinds.js`: a floor's `buildingId` is `unlisted`.

## Who is offered what, and when

An edit is offered only to the account that the page shows signed in: not under the session-ended dialog, on a covered page, to a set-up-only sign-in or by a reviewer link. An entry is shown only once a reading of the session, sent while the entry was there, has found that account. "Show them" and "Discard" read the session again (`sessionFor.js`). `tests/kept-offer.test.mjs` has these rules and 400 random orders of a tab's events: entries written and removed, days passing, the account shown changing, the list read, readings answered late.

## Rulings (Claude, accepted on the product owner's instruction, 2026-12-29)

- The reasons, from `why`, `sent` and `deletionNotSaved`. Each is "not saved: …" only where nothing of it can have been saved: "this was still waiting to be saved.", "this was still being typed.", "access changed", "someone else changed this.", "someone else deleted this.", or the line of a refused value. With a sending without an answer: "This may have been saved.", with "Your access had changed.", "Someone else changed it." or "A save of it was refused: …" where that holds. A deletion is named apart: "Its deletion may have been saved." beside a change, "An earlier change of it may have been saved." beside a deletion that was never sent. A read finding gives "This may have been saved, and was changed since." or "deleted since"; an identifier found used is said so too, not as saved.
- A sentence of the live list that speaks of its page (reload, sent again, Save again, sign in, set up, ask someone) is left out.
- A kept deletion is marked "(deleted)" after its name, on the row and in the text, as the list marks one.
- The date of a notice is the one on which the first of its entries goes, so that it is true of each edit.
- "Show them" and "Discard" read the session first. With no answer at all "Show them" opens, so that a person without a connection can copy, and "Discard" does nothing. With an answer that says nothing, neither does anything. Two lines were added for this, for the product owner to change at will: "They cannot be shown now: the sign-in could not be checked. Try again." and "Not discarded: the sign-in could not be checked. Try again."
- A reading made for a kept entry that finds another account, or none, has the page do what it does for that.
- "Discard" removes what was shown when it was pressed. An edit that comes meanwhile stays and is asked about afresh.
- The front page stays on the list while edits of any other project are kept, whether or not that project can be opened.
- A list cut at its limit without the project says "in a project that is not in this list", as the ticket's Notes have it. The Verification table's row can be read as wanting "that you cannot open" there; the Notes are followed (INV-5).
- A value of a shape the page cannot write, and a value by a name the page does not know, are shown as they are held. Where an edit has no unsaved value, what was sent without an answer is shown.
- The panel repeats the notice's line under its title, so that it says of which project it is.

## Verification

`B` is `browser-tests/kept-offer.spec.mjs`, `O` `tests/kept-offer.test.mjs`, `T` `tests/kept-text.test.mjs`.

| Line of the ticket | Tested by |
| --- | --- |
| E03-REQ-25, INV-1: story 5's four edits; nothing for the second; the notice with 4 and the date for the first, same tab and new, 1280 and 375; axe; shared classes | B "Four edits kept for another account …" (the second account: project, list, My account, "Project not found") |
| E03-REQ-25: two entries of one project; two projects | B "Two entries of one project …"; O |
| E03-REQ-25: one project, front page | B "A person with one project …" |
| E03-REQ-26: each kind, a deletion, a half-typed text, a floor's name, a new building with its floor, one that may have been saved; Copy | B "An edit of each kind …"; T; `tests/unsaved-text.test.mjs` |
| E03-REQ-26: 40 edits at 375 with a note of 5,000; scroll, Escape, Close, focus | B "40 edits at 375 wide …" |
| E03-REQ-26: markup shown as text | B, the same; T |
| E03-REQ-27: Cancel, confirmed, 1280 and 375 | B "Four edits kept …" |
| E03-REQ-27, INV-1: another account's stay | B "Discarded in one tab …"; O |
| E03-REQ-27: two tabs | B, the same |
| E03-REQ-26, INV-2: left open or not looked at | B "The page left with the offer …" |
| E03-REQ-30: removed; cut list | B "Removed from the project meanwhile …", "Nothing is said of a project out of reach …"; O |
| E03-REQ-30, INV-2: front page with one other project, then the address | B "Removed from the project meanwhile …" |
| E03-REQ-30, INV-5: list not read | B "Nothing is said …"; O |
| INV-5: 7 days while open, shown again | B "Kept edits that are 7 days old …" |
| INV-1: other ways | B "Another account signed in and the page not yet told …" (an entry written meanwhile, "Show them", "Discard"), "The page is out of sight …", "A session that ends …", "A reviewer link …", "A session reading that fails …" |

**Seen to fail.** The unit tests: each rule was broken in turn (the waiting of an unseen entry, the cut list, the unread list, another account's key in `takeKept`, the age, the front page, `sent`, the filter of sentences, unknown values, the language's words, the raw form). The browser tests, with faults built in: the front page's choice, `isShown`, the waiting entry and the reading before "Show them"; and after the review, the hiding, the acting on another account, the gate before "Discard" and the question's clearing (5 of 6 tried failed; "Show them reads the session first" passed, as the reading itself takes the page away). The tests of the review's text findings failed before the fixes (13 unit tests).

**Looked at in the running app,** Chromium, 1280 and 375 wide, with a spec deleted afterwards: the list with the name's notice and two kept notices; a project's page with the "Not connected" banner, the name's notice and the kept notice; 40 edits with a note of 5,000 characters; the question before Discard. All lines wrap and nothing is cut. At 375 with all of them the map is 222 px high of 760 and its floating card covers most of it; it is usable after a scroll of the page's parts and no worse than the notices' text needs. Story 3.1 rebuilds that frame.

**Runs on the final code (`bc2a970`).** Type check and build pass; `npm test` 2,038 pass. No server test file and nothing in `shared/` changed, so no server test was run.

Browser, Chromium only: `kept-offer`, `another-account`, `copying`, `view-only`, `leaving`, `pending-input`, `access-lost`, `session-in-place`, `project-page`, `projects` (the name takes `admin-projects` too), `shared-project`, `unsaved-list` and `connection`, 361 tests in one run. 3 failed, each on a page that was still opening, or not yet showing the account, after 10 seconds: `leaving` "The unsaved name goes while the warning is open …" and "A left sign-in's session ended …", and `pending-input` "Criterion 15, offered again …". Run alone on the same build, with the 2 tests that share their names, all 5 pass. The cause is not known. The log of the run was removed from the temporary folder while it ran, so its counts of passed and flaky tests are not known; the 3 are named by its failure record.

Before the build's review fixes, 323 tests of these files (without `connection`, and without the cases added since) passed in Chromium.

**WebKit (`webkit-iphone`)** was not run by the build. The fix round ran it (below).

**Runs of the fix round** (2026-12-29). Type check and build pass; `npm test` 2,055 pass; the server test files of the save queue and of kept edits (`project-save*`, `project-kept*`) 273 pass, run before the last two commits, which touch no file they load.

| Files | Chromium | WebKit |
|---|---|---|
| `kept-offer` | 30 pass | 30 pass |
| `another-account`, `copying` | 48 pass | 48 pass (on the build before the Escape change) |
| `view-only`, `leaving`, `pending-input` | 80 pass | 80 pass |
| `projects`, `project-page`, `shared-project` | 52 pass | 52 pass |
| `access-lost`, `session-in-place`, `unsaved-list`, `connection` | 135 pass | 131 pass, 4 skipped |
| `account`, `session-use`, `save-state`, `save-settles` | 93 pass | 89 pass, 4 skipped |
| `two-step-required`, `administration-role-lost` | 125 pass | 124 pass, 1 failed |

The one failure is `administration-role-lost` "Settings: every group is held", which fails in WebKit on the workstation and passes in CI. In Chromium, every file but `kept-offer` and the group of `access-lost` last ran on the build before the Escape change (`KeptNotices.jsx` alone). The three tests that failed in the build's run on a page still opening passed in each run here; why they failed is not known.

**What is not verified.** WebKit, for every browser test of this part; a set-up-only sign-in in a browser (the rule is one line in `main.jsx`); a covered page that also has older entries; a Google map under the notices; a phone's own browser and a browser other than Chromium; the order in which a suspended tab hears of storage and of being shown; how a screen reader reads the panel beyond the roles and names axe checks.

## Review

The separate review of `7cd9daf..bc2a970`: Claude Opus 5.6, with two helpers asked for at effort high. Its 12 findings and a note on the PDF page label were fixed or recorded in one round (2026-12-29). The shared module, F2, F3 and F7 were then checked by a separate reviewer (below); what that check's fixes changed has not had another review.

| Finding | What became of it |
|---|---|
| F1 high: Discard deleted after the person had taken it back, while the session was read | Fixed. Cancel, Escape, Close and the panel going take the press back; it is checked after each reading and before anything is removed. "Checking the sign-in…" shows meanwhile, also to a screen reader, and a second press does nothing. The same for "Show them", which Escape takes back. |
| F2 medium: "Show them" opened with no answer although another tab had said that the session changed | Fixed. The change is remembered until a reading sent after it says who is signed in, or that nobody is; until then the answer is not known. The comment in `KeptNotices.jsx` is corrected. |
| F3 medium: "This may have been saved." over a value that was never sent | Fixed as ruled: "An earlier change of it may have been saved.", with what was sent under "Sent without an answer:", on the row and in Copy. The wording is in the epic's Notes. |
| F4 medium: "Someone else deleted it." of the person's own deletion | Fixed: "It has been deleted since." where `sent` holds a deletion. The test has the states that the queue writes. |
| F5 low: a storage event under the session-ended dialog retired the dialog's reading | Fixed: no reading is made for one unless the page is signed in. |
| F6 low: "other" where the second reading failed | Fixed: not known, with its line. |
| F7 low: a joined reading vouched for an entry written after it was sent | Fixed: the marks are taken as the reading is sent and stay with it; one that another part of the page sent has none and vouches for nothing. |
| F8 low: the focus was lost after signing in again | Fixed: back to "Show them", or the account button where there is no notice. |
| F9 medium, tests: a refused save's line was not pinned; a device's present label | Tests added. |
| F10 low, tests: the entry's key in `takeKept`'s filter | Test added. |
| F11 low: "a project that you cannot open" can be out of date | Accepted limit, story 2.3 row 18. |
| F12, for story 7 | `takeKept` answers which edits it took out. Story 7's Notes say it, and where "‹name› was saved after all." stands. |
| A PDF page label of a wrong shape read "[object Object]" | Fixed: the page's facts are shown as held. |

Rulings of the fix round (Claude, accepted on the product owner's instruction, 2026-12-29):

- The line while the session is read is "Checking the sign-in…", for the product owner to change at will.
- One press at a time. Escape takes a waiting "Show them" back, and any Escape in the panel takes a waiting "Discard" back, also the one that closes the text of a refused Copy.
- A sending holds what is shown when it has every value shown, each the same; else the change that may have been saved is called an earlier one.
- An account that must set up two-step verification first is not shown anything on its own reading either.

A separate check of the fix round (`af8bde1..1575180`): one Claude Opus 5.6 reviewer, no helpers, 56,088 random runs. It found no path on which "Discard" acts after being taken back, twice or for another account, and nothing that stayed stuck. 2 medium and 6 low findings, all fixed in this round:

| Finding | What became of it |
|---|---|
| M1 medium: a joined reading that the module did not send was marked when its answer came, so an answer from before another tab's sign-out cleared it, and edits could then be written for an account that had signed out | Fixed: its mark for the page's account is taken as it is joined. It still vouches for no entry and answers no change. |
| M2 medium: "An earlier change of it may have been saved." of the change that was sent, where the queue writes more values than it sends (all of an item found deleted; both halves of a position) | Fixed: a sending is taken over `base`. Tested with entries that the queue writes (`server-tests/project-save-kept.test.ts`). |
| Low 1: an older "own" was accepted after a reading sent later said otherwise | Fixed: the answer is then "not known". Story 7's "Put back" relies on it. |
| Low 2: an entry written while the session-ended dialog's reading was out was not offered until the next reading | Fixed: it is asked about as the page comes back. The comment is corrected. |
| Low 3: while one "Show them" checked, a press on another project's did nothing without a sign | Fixed: all of them say that they take no press. |
| Low 4: `takeKept` did not read back what it wrote, and could answer a ref twice | Fixed. |
| Low 5: the comment said that every reading the page makes goes through the module | Fixed: the head of `sessionFor.js` names those that do not, and what that means for them. |
| Low 6: values were compared as JSON text | Fixed: the queue's own `sameValue`. |

Found by the fix round's own runs, after both checks:

- WebKit, which had not been run for this part before: Escape did not take a waiting "Show them" back, as a pressed button gets no focus there. It is heard on the document now.
- A Chromium run lost a test server (`EPERM` on `.wrangler\registry\site-studio`, then 66 tests refused a connection): the test servers of a run are one Worker by name and registered it in one folder of the account. Each has a registry of its own now (`browser-tests/serve.mjs`, `WRANGLER_REGISTRY_PATH`).


The build's own review step: level medium, two fresh reviewers, each asked for `opus` at effort high. Both said they ran on Claude Opus 5.6 (`claude-opus-5-6`); neither could name its effort level. No second round was made here: a separate agent reviews the part.

**The words and the panel.** 9 findings, all fixed, 8 by the row keeping its line breaks.

1. High: the panel did not say that an edit is a deletion. Fixed: "(deleted)", and what may have been saved is named. T; B.
2. High: a new floor showed its building's identifier. Fixed: `unlisted`. T.
3. Medium: an undone deletion without an answer was not mentioned. Fixed. T.
4. Medium: the filter took "design intent" for "sign in". Fixed: whole words from the start. T over every refusal of every value.
5. Medium: a typed word such as "function" turned a value into its held form, in the list's Copy too. Fixed: the shape is asked, not the text. T.
6. Medium: after Discard with something left, the question stayed and did nothing. Fixed. B.
7. Low: "This" beside a deletion taken back. Fixed. T.
8. Low: a typed text of several lines lost its breaks. Fixed in `kept.css`.
9. Low: an empty list, half a position, a field without a name. Fixed. T. A number that JSON could not carry reads "null": left, as it is what the entry holds.

Its test gaps (no clipboard, Escape over the question) have tests now.

**Who is offered what.** 3 medium, 5 low.

1. The page stayed visible with the panel while it went for another account. Fixed. B.
2. The watch's own reading found another account and the page ignored it. Fixed. B.
3. Discard asked nothing of the session. Fixed, as ruled above. B.
4. "Show them" opened when the reading failed. Fixed: only with no answer at all. B.
5 and 6. One cause: an entry waited because an event came, not because no reading had seen it. The design was changed: the watch keeps what a reading has seen. O.
7. As finding 6 above.
8. A set-up-only session could open the panel, and a press after a replaced cookie did nothing: fixed. The wait before the panel has no sign of its own: left.

## What story 7 has to know

- "Put back" goes into `KeptPanel.jsx`, beside "Discard", and does its work through `forAccount`, as `discard` in `KeptNotices.jsx` does.
- A row is `{ key, item, id, edit }`. `takeKept({ storage, accountId, refs: rows })` takes exactly those out; an entry keeps its key and time with what is left. Both answer the rows that were really taken out; put back those alone. `watch.discard` does that and tells the page. A row left in the offer keeps its entry.
- A project's rows are the oldest entry's first (`groupKept`): of two edits of one item the later row is the later one.
- The reasons are `keptReasons`; what "Put back" cannot take needs its line there.
- There is no lock for tabs yet, and `takeKept` reads an entry and writes it in two steps.
- A key written again keeps its place in what a reading has seen; a new key waits for a reading.

## Left over

In `deferred-work.md` ("Deferred from: story 2.3, its sixth story") and `accepted-limits.md`, story 2.3, rows 14 to 17. The manual is story 7's.
