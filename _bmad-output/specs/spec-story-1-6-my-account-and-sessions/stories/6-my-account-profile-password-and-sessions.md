---
title: "Story 1.6, spec 6: My account's profile, password and sessions"
type: 'feature'
created: '2026-11-26'
status: 'ready-for-dev'
route: 'dispatch'
story_key: '1-6-my-account-and-sessions'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/wording.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-6-my-account-and-sessions/brownfield.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux/ux-PhySecDesign-2026-11-18/ux-design-specification.md'
---

> Builds to D-4 (page side), D-8 (page side), D-9, D-17 and D-18 as ruled 2026-11-26 (Claude, accepted on Kevin's instruction; amended for review findings 13, 27, 29, 33, 34 and the intake's row 32). The generation rule's sending side for its own changes is here (ruling 1 (orchestrator ruling of 2026-11-26 after the verification read, Claude, accepted on Kevin's instruction)). Needs specs 4b and 5. Takes `deferred-intake.md` rows 3 (shown), 17, 18 (file), 32.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** My account holds only two-step verification; the routes for profile, password and sessions exist but no screen uses them; story 1.5 left pending labels, a zero-codes line and the fresh-codes file's account to this story.

**Approach:** In the same dialog (D-18), sections Profile, Password, Two-step verification (story 1.5's, unchanged apart from the deferred labels and line) and Where you're signed in, reading `GET /api/v1/account` with the two-step state when the dialog opens and after each change. Covers CAP-1, CAP-2 (page), CAP-3 (page), CAP-4 (page).

## Boundaries & Constraints

**Always:**
- Every visible string from `wording.md` word for word; refusals from the reply's message; `signin_wait`, `signin_busy`, no answer and `updating` as the sign-in page words them (reused).
- Profile: Name field (16 px, label, `autocomplete="name"`), "Save name", the email read only. The account menu shows a saved name without a reload: a new `onAccountChanged` callback from `main.jsx` (through `App.jsx` and `AccountMenu.jsx` to My account) re-reads the session and applies it with the same `accountId`, so `<App>` is not remounted. Spec 6's changes to `main.jsx` and `App.jsx` are this callback and `onSessionChanging` (below) only (built after spec 5, before spec 7a1).
- Password: three fields, the live rule list reused from `src/admin/invitationRules.js` (`passwordRules`, `RULE_STATE_TEXT`), the hidden `username` field as the other password forms have; the new password sent once; on success the count message and both password fields cleared; the marker cookie arrives in the reply (nothing for the page to do).
- Sessions: the list as `wording.md`; "This device" a chip with label and shape; times with `expiryWording`; the country name with `Intl.DisplayNames`, its `of()` wrapped in try/catch (the code if it throws or has none); a city without a country shows nothing; "Sign out everywhere else" then the list re-read.
- Every account-changing request (name, password, sign out others) sends the `accountId` the page shows; `account_changed` shows its `wording.md` line by the form (spec 7a2 adds the session check after it).
- Password: the submit is disabled while a change is pending; no answer within the timeout shows "The change may have been made…" (`wording.md`), never the generic refusal.
- Generations (ruling 1): the password change, "Sign out everywhere else" and the account menu's sign-out call `onSessionChanging` from `main.jsx` (through `App.jsx` and `AccountMenu.jsx`) when their request is sent and again when their reply is applied, so `sessionCheck` advances and a read in flight across them is ignored.
- Pending labels and the zero-codes-under-mismatch line in the two-step section (rows 17); the fresh-codes file's account from the reply's `email` (row 18); the load-failure texts naming My account (row 32).
- A refusal `not_signed_in` keeps today's `onSignedOut` call in this spec (spec 7a2 changes it).
- Dialog semantics, focus and Escape as story 1.5's dialog; focus moved after an `await` in a layout effect, checked with `watchFocusOnAppear`.
- Tests in a new `browser-tests/account.spec.mjs` on `signInServers(project)[0]`, each with its own email; wrong-password tests with `test-addresses.mjs`; a second browser context for the session list.

**Ask First:** any dependency; any change to `SignInPage.jsx`, or to `main.jsx` beyond `onAccountChanged` and `onSessionChanging`.

**Never:** server files; the in-place dialog, the use ping and the channel, or pending-input storage (specs 7a1, 7a2, 7b, 8); `playwright.config.mjs`, `serve.mjs`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Open | signed in | four sections in order; axe clean | N/A |
| Name | a new name; a `window` marker set before Save | "Name saved."; the menu shows it; the marker survives and My account stays open (no reload, no remount); a reload shows it | N/A |
| Name, bad | empty; 81 characters | not sent; field message | field |
| Password | right current, valid new twice | "Password changed. You were signed out of 1 other session."; the other context's next action is refused | N/A |
| Password, in-flight read across the change | a session read held (init-script fetch stub, as `holdSecondStepBody`) across the password change's reply, then released | the page stays signed in; the session cookie set by the change is still present; a following request (the account read) works | N/A |
| Password, wrong current | — | message by Current password | `account_password_wrong` |
| Password, pending | Change password pressed twice quickly | one request; the button disabled while it is pending | N/A |
| Password, no answer | reply held past the timeout | "The change may have been made…" | N/A |
| Wrong account | name save answered `account_changed` (mocked) | its line by the form; nothing else changes | `account_changed` |
| Password, rules | short; equal to email; not matching | not sent; rule list and field messages | field |
| Sessions | two contexts | two rows, "This device" first, device, last use, an address | N/A |
| Place | account read mocked with a city and country code | "Leeds, United Kingdom" | N/A |
| Sign out others | two contexts | "Signed out of 1 other session."; one row; "You are signed in only on this device." | N/A |
| Pending labels | held replies | each button's pending label | N/A |
| Zero codes, mismatch | state read mocked | the new line | N/A |
| Fresh codes file | fresh codes, the reply routed to return another test account's email | the file's Account line is that other email, not the state read's | N/A |
| Load fails | account read 500 | "My account could not be loaded…" with Try again | N/A |
| Menu load fails | the My account chunk fails to load from the menu | the menu shows "My account could not be loaded…" (`AccountMenu.jsx` 17, row 32) | N/A |
| Place, unmocked | the real local account read | a place line is shown (Miniflare supplies `cf`; optional, skipped if Miniflare's `cf` fetch fails) | N/A |

</frozen-after-approval>

## Code Map

- `site-studio/src/account/MyAccount.jsx`, `TwoStepSetup.jsx`, `twoStepClient.js`, `account.css` -- the dialog, forms and requests.
- `site-studio/src/AccountMenu.jsx` -- `MY_ACCOUNT_NOT_LOADED` (17).
- `site-studio/src/admin/invitationRules.js` -- the password rules list and `expiryWording`.
- `site-studio/browser-tests/two-step.spec.mjs`, `two-step-helpers.mjs`, `test-addresses.mjs` -- helpers and patterns.

## Tasks & Acceptance

**Execution:**
- [ ] `site-studio/browser-tests/account.spec.mjs` (new) and `site-studio/server-tests/account-page-text.test.ts` (new) -- written first and seen failing.
- [ ] `site-studio/src/account/MyAccount.jsx`, `TwoStepSetup.jsx` (labels only), `account.css`, `accountClient.js` (new: the account read and changes, pure outcome functions like `twoStepClient.js`'s), `twoStepClient.js` (the zero line, the file's email).
- [ ] `site-studio/src/AccountMenu.jsx` -- the load-failure text, passing `onAccountChanged`, `onSessionChanging` on the menu's sign-out.
- [ ] `site-studio/src/main.jsx`, `src/App.jsx` -- `onAccountChanged` and `onSessionChanging` only.
- [ ] `site-studio/server-tests/account-page-text.test.ts` (new) -- the device, place, address (a null address gives "Address not known") and count wording functions, and the country name for `XX`, `T1` and an invalid code without throwing, as `two-step-page-text.test.ts` does.
- [ ] `site-studio/browser-tests/account.spec.mjs` (new) -- the matrix; `two-step.spec.mjs` only where the load-failure text is asserted.

**Acceptance Criteria** (the builder records each proving test's title after the arrow):
- Given the account menu, My account shows name, email and the two-step controls (criterion 1). → Test:
- Given a new name, it is saved and shown in the menu (criterion 2). → Test:
- Given two signed-in contexts, both sessions are listed with device, last use and address, the current marked (criterion 5). → Test:
- Given axe on each new section, no serious or critical violation (standing rule 15). → Test:
- Supporting criterion 3 (owned by spec 4b): the password form changes the password, shows its rule list, and shows a wrong current password's refusal by its field. → Test:
- Supporting criterion 4 (owned by spec 3): after a change, the other browser context's next action is refused. → Test:
- Given a session read in flight across the password change, the new cookie survives and the page stays signed in (C1 as ruled, test 3). → Test:
- Supporting criterion 7 (owned by spec 4b): "Sign out everywhere else" leaves one row and the other context's next action is refused. → Test:

**Deliberate breakages** (each seen failing): `sessionCheck` not advanced on sending the password change (the in-flight read row fails); the current session not marked; the menu keeping the old name; the file taking the state read's email (the routed-email row fails); `<App>` remounted on a name change (the marker row fails).

## Verification

In `site-studio/`: `npm test`, `npm run typecheck`, `npm run test:server`, `npm run build`, `npx playwright test --config browser-tests/playwright.config.mjs account.spec.mjs two-step.spec.mjs`, then `npm run test:browser`.

## Done looks like

Criteria 1, 2 and 5 proven in both projects with axe; rows 17, 18 and 32 met; only the listed existing tests changed.
