---
title: 'Story 1.6, spec 8: Pending input bound to its account'
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/wording.md'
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
- [ ] `site-studio/tests/pending-input.test.mjs` (new) and `site-studio/browser-tests/pending-input.spec.mjs` (new) -- written first and seen failing.
- [ ] `site-studio/src/account/pendingInput.js` (new).
- [ ] `site-studio/src/account/MyAccount.jsx`, `src/AccountMenu.jsx`, `src/main.jsx`, `src/App.jsx`, `src/admin/SignInPage.jsx` (the dialog's Sign out only), `account.css`, `account-menu.css`.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given another account signing in on the page, or in another tab, the earlier account's input is neither shown nor sent (criterion 14). → Test:
- Given that account signing in again on the same browser, the input is offered again (criterion 15). → Test:
- Given a deliberate sign-out with pending input, from the menu or the dialog, the warning, and on confirmation no entry for that account in storage, in every tab (criterion 16). → Test:
- Given an entry 7 days old, it is removed at the first page load or show, signed in or out (criterion 17). → Test:

**Deliberate breakages** (each seen failing): a tab taking another tab's value from the `storage` event (the save-in-one-tab row fails); the field not reset on an unconfirmed sign-out (the refused row fails); entries keyed without the account; removal after the sign-out request; the purge using the oldest `changedAt`; the purge only when signed in (the 7-day row fails on the sign-in page); the sign-out deleting every pending key (the warning row fails on B's entry).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs pending-input.spec.mjs session-in-place.spec.mjs session-use.spec.mjs account.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 14 to 17 proven in both projects with axe on the notice and the warning; the leak check still passes.
