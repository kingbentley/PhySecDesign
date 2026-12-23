---
ticket: 8
title: 'Story 1.6, spec 8: Pending input bound to its account'
type: 'feature'
created: '2026-11-26'
status: 'done'
route: 'dispatch'
baseline_revision: 'd6d09ad6f742ec2fb19bb21ee48ade23543f1882'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-my-account-and-sessions/wording.md'
---

> Builds to D-14 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 13, 14, 19, 39), cut from `SPEC.md` "The session on the page" (the pending-input column, E5's drop, E7's and E8's warning). Needs specs 7a1, 7a2 and 7b. Takes `deferred-intake.md` rows 1 (CA-20) and 7 (CA-48).

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After specs 7a1 to 7b, the same account keeps its input in place, but another account's sign-in reloads the page and the earlier input is gone for good; nothing warns before a deliberate sign-out; nothing in the browser would ever expire; another tab could keep or write back what a sign-out removed.

**Approach:** `src/account/pendingInput.js` holds My account's unsaved name in memory above My account (in `main.jsx`'s signed-in state, so closing My account or storage failing loses nothing on the page) and mirrors it to `localStorage` under `site-survey-design:pending:‹accountId›` (D-14). My account shows it again with "Not saved yet." and "Discard change". When a page opens or a sign-in completes for an account with an entry, a notice offers it ("Review", "Discard"), unless a mounted view already shows the value. The account menu's sign-out and the dialog's "Sign out" warn when the signing-out account has an entry and remove it on confirmation before the sign-out request; other tabs drop it from memory on `signed-out` and never write it back. The purge removes entries 7 days old or more at every page load, signed in or out, and whenever a page becomes visible. Covers CAP-8.

## Boundaries & Constraints

**Always:**
- Entries `{ v: 1, items: { name: { value, changedAt } } }`; mirrored on each change of the Name field; read only for the signed-in `accountId`; every access in try/catch, the page working without storage (private windows) with the in-memory value.
- Each tab mirrors its own value; storage holds the last written. A tab never takes another tab's typing into its memory: the `storage` event is used only to drop the in-memory value when the account's entry is removed by a deliberate sign-out or the purge. Saving or discarding removes the entry only when it still equals this tab's value (compare and delete) (ruling 4 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)).
- Never a password, code or anything but the name in storage; the leak check of story 1.5 (no secret in storage) still passes.
- Removal on sign-out (E7, E8): on confirming the warning, in the menu's sign-out as in the dialog's, the entry and the in-memory value are dropped and the field reset, before the request is sent. If the sign-out is then not confirmed the input is still gone ("You are still signed in. Try again."), and nothing writes it back (ruling 5). On `signed-out` (E5), the in-memory value is dropped at once and never written back for that account, before the read.
- The purge: in `main.jsx` before any session read, on every page load whatever the session, and on every `visibilitychange` to visible; across every `site-survey-design:pending:` key; an entry is removed when its newest `changedAt` is 604 800 000 ms or more before now, when it is malformed, or when its `changedAt` is in the future; the age is re-checked before each offer. No timer.
- The prototype's IndexedDB `physec-site-studio` is not touched (story 1.7, CA-49).
- Pure rules (key, shape check, purge decision, compare-and-delete) in `pendingInput.js` with Node unit tests in `tests/pending-input.test.mjs`, the limit pinned: 604 799 999 ms kept, 604 800 000 ms removed.

**Ask First:** storing any other field.

**Never:** server files; `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Another account | A's unsaved name; session ended; B signs in in the dialog | reload as B; no field, notice or request holds A's value; storage holds it only under A's key | N/A |
| Two tabs, other account | tab 2 shows A's My account with an unsaved name; tab 1 signs in as B; Save in tab 2 | `account_changed`; B's name unchanged; no request carries A's value as B's; A's entry kept under A's key | `account_changed` |
| Offered again | B signs out; A signs in on that browser | the notice; Review opens My account with the value; Save stores it; the entry gone | N/A |
| Other browser | A signs in in a new context | no notice | N/A |
| Close keeps | type, close My account, reopen | the value with "Not saved yet."; also with `localStorage` throwing | N/A |
| Discard | Discard change, or the notice's Discard | the entry gone; the field shows the saved name | N/A |
| Sign-out warning | A's entry present, B's entry seeded; Sign out from the menu | the warning; Cancel keeps it; confirm signs out; storage has no key for A, and B's entry is kept | N/A |
| Dialog's Sign out | the dialog open with A's entry; its Sign out | the same warning; on confirmation A's entry gone before the request; the full sign-in page | N/A |
| Other tab on sign-out | tabs 1 and 2 on A with the unsaved name; tab 1 signs out with removal | after each step storage has no key for A; tab 2 shows the sign-in page and writes nothing back | N/A |
| Sign-out refused | entry present; sign-out answer mocked failing; confirm | entry gone; the field reset to the saved name; "You are still signed in. Try again."; no later write brings it back | N/A |
| 7 days | another account's entry seeded 7 days old exactly, one 6 days old, one malformed, one dated tomorrow; the sign-in page loaded (signed out) | the old, malformed and future entries removed; the 6-day one kept | N/A |
| Visible again | an entry turns 7 days old while the page is hidden (clock moved in the page); shown | removed | N/A |
| Save in one tab | tabs A and B of one account with different unsaved values, B written last; Save in A | storage keeps B's entry (compare and delete); tab A's field never shows B's typing; tab B keeps its own value | N/A |
| No storage | `localStorage` throwing | the page works; no notice; sign-out has no warning | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/account/MyAccount.jsx` (Profile from spec 6), `src/AccountMenu.jsx` (`signOut`, 98–113; `closeMyAccount`, 69–70), `src/main.jsx` (the purge at start, the memory holder, the notice, E5's drop), `src/App.jsx` (the notice's place), `src/admin/SignInPage.jsx` (the dialog's Sign out, spec 7a1), `src/sessionChannel.js` (spec 7b).

## Tasks & Acceptance

**Execution:**
- [x] `site-studio/tests/pending-input.test.mjs` (new) and `site-studio/browser-tests/pending-input.spec.mjs` (new) -- written first and seen failing.
- [x] `site-studio/src/account/pendingInput.js` (new).
- [x] `site-studio/src/account/MyAccount.jsx`, `src/AccountMenu.jsx`, `src/main.jsx`, `src/App.jsx`, `src/admin/SignInPage.jsx` (the dialog's Sign out only), `account.css`, `account-menu.css`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given another account signing in on the page, or in another tab, the earlier account's input is neither shown nor sent (criterion 14). → Test: `browser-tests/pending-input.spec.mjs` "Criterion 14, another account in the dialog: …" and "Criterion 14, another tab signed in as another account: …"
- Given that account signing in again on the same browser, the input is offered again (criterion 15). → Test: "Criterion 15, offered again: …" (with "Other browser: …" for the other side)
- Given a deliberate sign-out with pending input, from the menu or the dialog, the warning, and on confirmation no entry for that account in storage, in every tab (criterion 16). → Test: "Criterion 16, the menu's sign-out: …", "Criterion 16, the dialog's Sign out: …", "Criterion 16, every tab: …" (with "Every tab, the other tab wrote last: …")
- Given an entry 7 days old, it is removed at the first page load or show, signed in or out (criterion 17). → Test: "Criterion 17, signed out: …" and "Criterion 17, signed in and shown again: …"; the limit in `tests/pending-input.test.mjs` "an entry 604 799 999 ms old is kept, and one 604 800 000 ms old is removed"

**Deliberate breakages** (each seen failing): a tab taking another tab's value from the `storage` event (the save-in-one-tab row fails); the field not reset on an unconfirmed sign-out (the refused row fails); entries keyed without the account; removal after the sign-out request; the purge using the oldest `changedAt`; the purge only when signed in (the 7-day row fails on the sign-in page); the sign-out deleting every pending key (the warning row fails on B's entry).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs pending-input.spec.mjs session-in-place.spec.mjs session-use.spec.mjs account.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 14 to 17 proven in both projects with axe on the notice and the warning; the leak check still passes.

## Build record (2026-11-28)

Dated notes, outside the frozen block. Built on `story/1.6` from `d6d09ad6f742ec2fb19bb21ee48ade23543f1882` (spec 7b) by this spec's own session, directly from the spec, as specs 7a1 to 7b were. The orchestrator's brief adds rules that a context-free implementation subagent would not have (tests first, the deliberate breakages, one browser run at a time, the review's model), so no implementation subagent was launched. `sprint-status.yaml` was not changed (the brief forbids it), so the workflow's sprint-status syncs were skipped.

### Files

- New: `src/account/pendingInput.js` (the key, the shape check, `pendingExpired`, `newestChange`, `entryShouldGo`, the purge, the read with its age re-check, the write, compare and delete, the sign-out's removal, `removedName`; every storage access in try/catch, storage passed in); `tests/pending-input.test.mjs` (11 tests); `browser-tests/pending-input.spec.mjs` (19 tests per project).
- Changed, in the Code Map: `src/main.jsx` (the purge at load and on each show, the in-memory value and the notice's offer above My account, E5's drop, the `storage` event, the props down to the app and the dialog); `src/App.jsx` (the props through, the notice under the header); `src/AccountMenu.jsx` (`SignOutWarning`, `PendingNotice`, the menu's warning, Review opening My account, `pendingInput` to My account); `src/account/MyAccount.jsx` (Profile's field held by the page, "Not saved yet." with its shape, "Discard change"); `src/admin/SignInPage.jsx` (the dialog's Sign out only: the warning, and a sign-in sent closes it); `src/account/account.css`.
- Changed, in the Execution list but outside the Code Map: `src/account-menu.css` (the warning's and the notice's styles; and `.app-header` raised to z-index 800 while the account menu is open, because the map's `.coverage-map-card`, z-index 700, covered the taller menu with the warning on WebKit iPhone).
- `src/sessionChannel.js` is in the Code Map but was not changed: E5's drop is in `main.jsx`'s one subscription, before the read.
- Earlier tests changed, by the orchestrator's ruling requested on 2026-11-28 (see "Earlier tests changed" below): `browser-tests/session-in-place.spec.mjs` 570, 590 (was 588) and 762 (was 755), and `browser-tests/session-use.spec.mjs` 376.
- `browser-tests/test-addresses.mjs` is unchanged: no test in the new file leaves a counted sign-in failure (no wrong password or code is sent; the refused sign-outs are answered by a route).
- Bookkeeping: this file; spec 7b's file (the orchestrator's dated acceptance note, at its request); `brownfield.md` (a dated note on the earlier tests changed).

### How it is built

- **Memory.** `main.jsx` holds `{ accountId, value, changedAt }` for the account the page shows (`signedIn` or `ended`); any other kind, or another account, holds none. Profile's Name field shows that value when there is one, else the account as read; each change is held and mirrored at once with a fresh `changedAt`. Typing the saved name back holds nothing and removes the entry while it still holds this tab's value. Closing My account keeps the value; storage that throws only stops the mirror.
- **Save and discard.** A saved name drops the value only while it is still what was sent, and removes the entry only while it still holds it (compare and delete, ruling 4). "Discard change" drops the value and compare-and-deletes. Focus goes to the field.
- **The notice.** When the page's kind becomes `signedIn` from any other kind (a load, a full-page sign-in, a sign-in elsewhere seen by a read, or the dialog closing on a same-account sign-in), the account's entry is read again with its age re-checked. No entry: no notice. When this tab holds a value of its own for the account, the notice offers that value, and none while My account is mounted (it shows it). An entry repeating the saved name is removed and not offered (review row 15). Review opens My account (a deliberate opening, through the account menu) with the offered value, keeping its `changedAt`; Discard compare-and-deletes and drops the value, and focus moves to the account menu's trigger.
- **Sign-out.** The warning is due when the account has an entry in storage (the frozen block's rule; with storage throwing there is none, by its "No storage" row). Confirmed, in the menu as in the dialog, the account's entry is removed (no other key), the value and the notice dropped (the field shows the saved name), and only then is the sign-out request sent. Nothing writes them back, whatever its answer. Cancel keeps both, and focus returns to Sign out.
- **Other tabs.** On a `signed-out` message the value and the notice are dropped at once, before the read and whatever it finds (E5). On a `storage` event removing this account's entry, the value is dropped when the removed entry held it. A value of this tab's own that another tab's later typing had overwritten in storage is kept until the message (see the leftover notes). The event never puts anything into this tab's value; a notice offering a stored entry follows that entry.
- **The purge.** At every page load, at module level in `main.jsx` before anything is read or drawn, whatever the session; and on every change to visible, by a listener added before the session read's own. Every `site-survey-design:pending:` key is checked: malformed, dated in the future, or a newest `changedAt` 604 800 000 ms or more before now, and it goes. This tab's own value goes too once 7 days old. No timer.

### Matrix rows and their tests (`browser-tests/pending-input.spec.mjs`)

| Row | Test |
|---|---|
| Another account | "Criterion 14, another account in the dialog: …" |
| Two tabs, other account | "Criterion 14, another tab signed in as another account: …" |
| Offered again | "Criterion 15, offered again: …" |
| Other browser | "Other browser: …" |
| Close keeps | "Close keeps: …"; with storage throwing, "No storage: …" |
| Discard | "Close keeps: …" (Discard change) and "Discard, from the notice: …" |
| Sign-out warning | "Criterion 16, the menu's sign-out: …" |
| Dialog's Sign out | "Criterion 16, the dialog's Sign out: …" |
| Other tab on sign-out | "Criterion 16, every tab: …" and "Every tab, the other tab wrote last: …" |
| Sign-out refused | "Sign-out refused: …" (menu) and "The dialog's Sign out refused: …" |
| 7 days | "Criterion 17, signed out: …" (with 604 799 999 ms kept beside 604 800 000 ms removed) |
| Visible again | "Criterion 17, signed in and shown again: …" |
| Save in one tab | "Save in one tab: …" |
| No storage | "No storage: …" |

Added for the review: "Typed back: …", "Same account in the dialog: …", "The dialog's Sign out refused: …". Added for the orchestrator's ruling: "Header stacking: …"; and the two warning tests now prove Cancel in full (no request sent, the entry and the typed name kept, still signed in in the menu; the dialog still open in the dialog). axe runs on the notice (two tests), the menu's warning, the dialog with its warning, and My account with "Not saved yet.". The 7-day pin and the rules are unit tests in `tests/pending-input.test.mjs`.

Seen failing first: the unit file failed on import (the module did not exist). The browser file, on the built `d6d09ad` code with only the tests added (Chromium, 15 tests then): 15 failed. The three tests added for the review, and the review's changes to existing ones, were not run against the code before their fixes.

### Deliberate breakages (each built, run in Chromium, restored from a kept copy and checked equal by hash)

1. A tab taking another tab's value from the `storage` event: "Save in one tab" failed (tab A's field showed B's typing).
2. The field not reset on an unconfirmed sign-out (the removal kept the in-memory value): "Sign-out refused" failed (My account showed the typed name).
3. Entries keyed without the account (one key for all): "Criterion 14, another account in the dialog" failed (no entry under A's key).
4. Removal after the sign-out request: "Criterion 16, the menu's sign-out" failed (A's key present when the request was sent).
5. The purge using the oldest `changedAt`: an entry holds one item only (`name`), so no browser test can tell oldest from newest. Seen failing instead in the unit test "the age is the newest changedAt among the items", which checks `newestChange` over two items (10 passed, 1 failed), and restored.
6. The purge only when signed in (the load's purge removed, a purge run only when the app opens): "Criterion 17, signed out" failed (the 7-day, malformed and future entries kept on the sign-in page).
7. The sign-out deleting every pending key: "Criterion 16, the menu's sign-out" failed (B's seeded entry gone when the request was sent).

### Earlier tests changed

Spec 8's warning (E7, E8) comes up for every deliberate sign-out after a name was typed, and ruling 5 resets the field on confirming. Four earlier tests type a name in My account and then sign out; each failed in both projects in the named run. They are not listed in this spec file, so the change was put to the orchestrator on 2026-11-28 and made as it ruled (below). Titles unchanged; each still shows what it showed before.

| Test | Old | New |
|---|---|---|
| `session-in-place.spec.mjs` 570 "Nothing done yet, after signing out and in again: …" | menu Sign out, then the full sign-in page | menu Sign out, "Sign out and remove it", then the full sign-in page; every other step and assertion unchanged |
| `session-in-place.spec.mjs` 762 (was 755) "Unchanged: after something was typed, the account menu's Sign out still shows the full sign-in page, never the dialog" | menu Sign out; the full sign-in page; no dialog | the same, with "Sign out and remove it" clicked after Sign out |
| `session-use.spec.mjs` 376 "Row 20, cross-tab sign-out: …" | menu Sign out; both tabs show the full sign-in page; no dialog in the other; the posts | the same, with "Sign out and remove it" clicked after Sign out (the other tab's typing is the account's entry) |
| `session-in-place.spec.mjs` 590 (was 588) "Dialog's Sign out, not confirmed: …" | the dialog's Sign out (refused by a route); "You are still signed in. Try again."; no sign-in page; My account still mounted; `typedName(page)` is `TYPED_NAME` | the dialog's Sign out (that button now matched exactly, as the warning holds "Sign out and remove it"), then "Sign out and remove it"; the same line, no sign-in page, My account still mounted; `typedName(page)` is the account's saved name (ruling 5); and no `site-survey-design:pending:` key in storage (new: the entry went on confirming and stays gone) |

What the spec says of the entry after an unconfirmed sign-out: the Intent removes the entry "on confirmation before the sign-out request", and E7, E8 and ruling 5 say the input "stays gone and nothing writes it back". So test 590 pins the entry removed, as built.

A WebKit iPhone failure of "Criterion 16, the menu's sign-out" in the same run came from the map's `.coverage-map-card` (z-index 700) drawn over the taller account menu, so Cancel could not be pressed: `account-menu.css` now raises `.app-header` to z-index 800 while the menu is open (`:has(.account-panel)`). That test now passes in WebKit iPhone. How the raised header was checked against what must stay above it: read in the styles, My account's and the invite panel's backdrops are portals on the document's body at z-index 4000, the session-ended dialog is a native modal in the top layer (z-index 5000 besides), and the app's own modals (`Modal` in `App.jsx`) open with `showModal()`, so they are in the top layer and make the page inert. Opening My account or the invite panel from the menu closes it, and pressing outside it (the Export button) closes it too. The test "Header stacking: …" pins this in both projects: the header's z-index is 600 at rest and 800 with the menu open; with My account, the invite panel, or the Export modal open, the header is back at 600 and the element drawn at the middle of the menu's trigger is the dialog's (`.my-account-backdrop`, `.invite-backdrop`, or the native dialog), not the header's.

### Final verification (2026-11-28)

Run in `site-studio/` on the final code, one command at a time, Playwright output in the system temp folder:

- `npm run typecheck`: no errors.
- `npm test`: 377 of 377 passed (366 before, plus the 11 in `tests/pending-input.test.mjs`).
- `npm run build`: built.
- The named run (`pending-input.spec.mjs session-in-place.spec.mjs session-use.spec.mjs account.spec.mjs two-step.spec.mjs`, both projects), before the review's fixes: 233 passed, 9 failed. The failures were the four earlier tests above in both projects, and "Criterion 16, the menu's sign-out" in WebKit iPhone (the stacking described above). After the fixes, `pending-input.spec.mjs` with the four changed tests: 44 of 44 passed (18 + 4 per project). The named run was not repeated whole; the whole suite below covers it.
- The whole browser suite (`npm run test:browser` run as its two parts, the build and then Playwright, so the output stays outside the repository): 450 passed, 225 per project (207 at the start, plus the 18 in `pending-input.spec.mjs`). No failure, no retry. The story 1.5 leak check (`two-step.spec.mjs`, no secret in browser storage) passed in both projects.
- After the orchestrator's ruling (test files only; no source file changed after the whole-suite run and its build): `pending-input.spec.mjs` with the four changed tests, both projects: 45 passed and 1 failed. The failure was the new "Header stacking: …" in WebKit iPhone: its check named the backdrop's class, but on a phone My account's panel itself covers the trigger. The check now asks which dialog layer the element belongs to; that test then passed in both projects (2 of 2). The whole suite was not run again after these test edits.

Not run: `npm run test:server` and `npm run smoke:selfhost` (no server file changed, and this spec's Verification does not name them). Nothing was deployed or pushed.

## Review Triage Log

Three review layers, started together on the latest Opus model (`opus`) at medium effort, by Kevin's instruction relayed by the orchestrator ("I'm ok with reviews using Opus Medium", 2026-11-27): Blind Hunter (floor 10 for an 88 kB diff; 12 findings), Edge Case Hunter (6 located findings and 3 claim findings, so 9), and Verification Gap (4 gaps, no other findings). Each reported its model as Claude Opus 5.5 (`claude-opus-5-5`) and its effort as low, "as far as I can tell" (Edge Case Hunter: "cannot be determined exactly … appears low"), not the medium it was started with. These are recorded as reported. All three read `C:\Users\Kevin\AppData\Local\Temp\spec8-review.diff` (90.3 kB, the diff from the baseline, the new files included). None ran a test. BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | BH1, ECH3, ECH claim 2: the warning checks storage only, so a name held only in memory (storage throwing; or another tab's save removed the entry this tab's typing no longer matched) is lost on sign-out with no warning | low (rejected) | As specified: the frozen block warns "when the signing-out account has an entry", and its "No storage" row says "sign-out has no warning". The second case needs two tabs typing different names and the later one saving. Leftover note for the orchestrator. | reject |
| 2 | BH2: the notice keeps the value it read at load when another tab overwrites the entry; Discard then misses the newer entry, and Review loads the stale one | low | Read in the code: the `storage` handler returned on any write. | patch (the handler follows the entry for an offer from storage: a newer value replaces it, a removal takes the notice away; test "Discard, from the notice" has another tab type a newer name before Discard) |
| 3 | BH3: Review shows this tab's own value while the notice offered the stored entry (after a sign-in in place) | low | Read in the code. | patch (when this tab holds a value for the account, the notice offers that value, and none while My account shows it; test "Same account in the dialog: …") |
| 4 | BH4: Discard on the notice drops focus to the body | low | The notice unmounts with its button. | patch (focus to the account menu's trigger; asserted in "Discard, from the notice") |
| 5 | BH5: the notice is a live region mounted with its text, wrapping buttons | low | Live regions mounted with content are not reliably announced. | patch (a `section` named by its own text, no live region; axe run on it in two tests) |
| 6 | BH6: the notice stays usable during a two-point alignment | low | Read in the code: the nav is inert then, the notice not. | patch (`inert` under the same condition) |
| 7 | BH7: "nothing runs on a timer while hidden" moved the clock without firing timers | gap | As cited. | patch (`page.clock.fastForward` over the 7 days) |
| 8 | BH8, VG2: E5's drop at the message is hidden by the read that follows; the "every tab" tests could not see it | gap | Pre-verified (VG). | patch (both "every tab" tests hold tab 2's session reads and assert its field shows the saved name, without "Not saved yet.", before the read answers) |
| 9 | BH9, VG1, VG3, VG4: untested: the dialog's refused sign-out, focus after the dialog's Cancel, typing the saved name back, the notice after a same-account sign-in in place, and its suppression while My account shows the value | gap | Pre-verified (VG). | patch (tests "The dialog's Sign out refused: …", "Typed back: …", "Same account in the dialog: …"; focus asserted in "Criterion 16, the dialog's Sign out") |
| 10 | BH10: `parseEntry` accepts any string as the name, of any length | low (rejected) | Only a hand-edited entry could be long; the page writes what the field holds, which React shows as text. A cap would add a rule the spec does not have. | reject |
| 11 | BH11: the criterion 14 "no request holds A's value" check read bodies only, attached after the load | low | As cited. | patch (address, headers and body of every request, from before the load) |
| 12 | BH12: "Sign out and remove it" looked like the app's positive teal actions | low | As cited. | patch (red, with its text; Cancel unchanged) |
| 13 | ECH1: Review while My account's code fails to load shows its error only in the closed menu | low | Read in the code. | patch (the menu opens to show the load failure) |
| 14 | ECH2: in the dialog, a sign-in sent while the warning is shown leaves the warning's buttons doing nothing | low | Read in the code: confirm returns while in flight. | patch (sending a sign-in or a second step closes the warning). Not covered by a test. |
| 15 | ECH4: an entry equal to the saved name is offered as unsaved | low | Possible after the same name was saved elsewhere. | patch (not offered, and removed; asserted in "Discard, from the notice") |
| 16 | ECH5: `localStorage.clear()` in another tab (event key null) leaves this tab's value | low (rejected) | Nothing in the app calls `clear()`; clearing site data from the browser does not send `storage` events to open tabs. | reject |
| 17 | ECH6: the field freezes when edited while the page is in no account kind | false | My account is mounted only inside the app, which is shown only in `signedIn` and `ended` (and `ended` is inert). | reject |
| 18 | ECH claim 1: after a refused sign-out, another tab of the account whose value differed from the stored one keeps it and rewrites the entry at its next keystroke | low (rejected) | Real. This build drops another tab's value on the `storage` event only when the removed entry held that value, so a tab whose own typing had been overwritten in storage keeps it (it still drops it on a confirmed sign-out's `signed-out` message). Dropping on any removal would also drop a tab's own typing when another tab's save removed the entry. Leftover note for the orchestrator's verdict. | reject |
| 19 | ECH claim 3: A's typed name is sent in a request made with B's session | false | This is the matrix row "Two tabs, other account": the save carries A's `accountId` and is refused `account_changed`, so nothing is stored as B's (test "Criterion 14, another tab …"). | reject |

Tally: 25 findings in 19 rows. Fixed: 13 rows (2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15). Declined: 6 rows (1, 10, 16, 17, 18, 19). Deferred: none. There is no intent_gap or bad_spec entry, so no loopback. There was no implementation subagent to re-engage, so this session applied the patches. The patches were not reviewed again by a layer.

### Leftover notes for the orchestrator (2026-11-28)

1. The warning is keyed on the account's entry in storage, as the frozen block rules ("No storage … sign-out has no warning"). So a name held only in memory is removed by a sign-out without a warning: with storage throwing, or when another tab of the account saved a name and compare-and-deleted the entry while this tab held different typing (triage row 1).
2. The `storage` event drops this tab's value only when the removed entry held that value (triage row 18). Dropping on any removal would also drop a tab's own different typing when another tab's save removed the entry. Cost: after a sign-out that is then not confirmed, another tab whose own typing had been overwritten in storage keeps it, and its next keystroke writes the entry again. A confirmed sign-out's `signed-out` message drops it in every case.
3. Reading: the field typed back to the saved name holds nothing pending, removes this tab's entry, and gives no warning ("pending from the first change until saved or discarded" read as "while it differs from the saved name").
4. Reading: "when a page opens or a sign-in completes" is built as every move of the page into `signedIn` from another kind, which includes a sign-in made in another tab and found by a read, and the dialog closing on a same-account sign-in.
5. When this tab holds its own value for the account, the notice offers that value and never another tab's (triage row 3). Review of a stored entry with no value of this tab's puts that entry into memory. That entry may have been written by another tab still open; this is the offer D-14 rules, not the `storage` event.
6. This tab's own value is also dropped when it turns 7 days old at a show, as its entry is. Not written in the spec; done so the value cannot outlive its entry.
7. `src/sessionChannel.js` (in the Code Map) is unchanged: E5's drop is in `main.jsx`'s subscription.
8. Breakage 5 (oldest `changedAt`) can only be seen in a unit test, since an entry holds one item.
9. `account-menu.css` raises `.app-header` to z-index 800 while the account menu is open, because the map's `.coverage-map-card` (z-index 700) covered the taller menu on iPhone. The same overlap could already hide the menu's lower items on a short screen before this spec.
10. Untested fixes: the menu opening to show My account's load failure after Review (row 13), the warning closing when a sign-in is sent in the dialog (row 14), the notice made inert during alignment (row 6), and the red confirm button (row 12; a new colour in the menu, not checked against the design direction). None of the review fixes' tests was run against the code with its fix removed.
11. The notice sits between the header and the workflow nav and pushes the workspace down while shown. It was checked only through tests and axe, not by eye on a desktop or phone screenshot.
12. Each review layer reported its effort as low, not the medium it was started with.
13. The four earlier tests were changed as recommended to the orchestrator, and then as it ruled (see "Earlier tests changed" and the ruling below).

## Orchestrator ruling on the earlier tests and the header (2026-11-28)

Dated note, outside the frozen block. Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28): option (a) for the four earlier tests, on conditions: in three of them only the click on "Sign out and remove it" is added, titles and every other assertion staying, each still showing what it showed before; in "Dialog's Sign out, not confirmed" the warning is confirmed, the saved name is expected behind the dialog (ruling 5), and the stored entry's fate after the unconfirmed sign-out is asserted as the spec says; the warning has its own tests in this spec's file, Cancel included (nothing removed, still signed in), the four edited tests not being its proof; each changed test is listed with its old and new assertion here and in `brownfield.md`. The header's z-index fix is accepted if `account-menu.css` is listed as outside the Code Map with the reason, the failing WebKit test passes, and the raised header is checked not to draw over My account, the invite panel or the app's own modals while the menu is open. Each condition is met as recorded above ("Earlier tests changed", "Files", "Final verification").

## Orchestrator's verdicts (2026-11-28)

Dated note, outside the frozen block. Ruling (orchestrator; Claude, accepted on Kevin's instruction, 2026-11-28):

- The orchestrator's rerun on `7c98b44` gave a clean type-check, 377 unit tests, 730 server tests, a passing build and a passing self-hosted smoke test. The whole browser suite gave 439 passed, 1 failed and 12 not run: `two-step.spec.mjs` 766 in Chromium failed at its start with "My account could not be loaded. Check the connection and try again." (the lazy-chunk load flake owned by story 10.1). That file rerun alone gave 36 of 36 in both projects. The suite is 452 tests, 226 per project.
- It accepted the six declined triage rows (1, 10, 16, 17, 18, 19) and the 13 leftover notes as built. That includes: the warning is keyed on the stored entry, so a name held only in memory goes without a warning; another tab's value is dropped on the storage event only when the removed entry held it; a field typed back to the saved name holds nothing pending; this tab's own value is dropped at 7 days as its entry is.
- Stated gaps, accepted and reported to Kevin: the notice and the red confirm button were not checked by eye or against the design direction; the fixes of rows 6, 12, 13 and 14 have no test; no review fix's test was run against the code with its fix removed.

## Correction to triage row 19 (2026-11-28)

Dated note, outside the frozen block; the row itself is left as written. Pull request 14's CodeRabbit review round 1 (finding 6 in `review-round-1.md`) showed that row 19's verdict "false" was wrong. In the matrix row "Two tabs, other account", A's typed name **is** sent, with A's `accountId`, in a request made with B's session. The server refuses it `account_changed` and stores nothing as B's. So the claim holds as stated, and the outcome is "sent and refused", not "not sent". No code changed for it: the page cannot know that the cookie changed before it sends. The same round's finding 2 binds My account to the page's account, so a first opening after the change draws no Profile, and so no A's name, for B's read. Recorded in `deferred-work.md` (orchestrator ruling of 2026-11-28; Kevin approved the orchestrator's recommended verdicts the same day).
