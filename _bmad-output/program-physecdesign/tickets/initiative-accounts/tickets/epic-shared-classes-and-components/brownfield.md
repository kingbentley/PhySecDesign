# Story 1.21: brownfield inventory

`site-studio/` at `8edcf38` (`develop` with story 1.20 merged by pull request 31 and marked done), read on 2026-12-12. Taken by script where possible: the 13 Epic 1 stylesheets parsed into rules (`class-map.md` was generated from the same parse), the Epic 1 JSX scanned for controls and walked with `@babel/parser` for every focusable element and its static ancestors; the dialogs, the repeated mechanics and the dialog tests read by two read-only subagents, whose file:line claims were spot-checked. No build and no browser was run. "Epic 1 JSX" means every `.jsx` under `src/admin`, `src/account`, `src/projects`, plus `src/AccountMenu.jsx` and the session-ended dialog in `src/main.jsx` (234–367); `App.jsx` holds no Epic 1 page frame.

## 1. Where the inventory differs from the proposal (measured at `da87d8e`, before story 1.15)

| Item | Proposal | Now | Effect on the spec |
|---|---|---|---|
| Stylesheets | 12 | 13 (`settings.css` added by story 1.15) | Settings converted with Administration (spec 7) |
| Rules | 573 | 611 (2,078 declarations) | — |
| Focus rules | 64 or 65 | 68 rules that declare an outline (per file in section 2) | D-13's ratchet counts |
| Buttons in JSX | 94 | 103 (84 `type="button"`, 19 `submit`), plus 4 links drawn as buttons | — |
| Native `<dialog>` | 1 counted in markup (3 uses of the native modal mechanic) | 3 elements: the session-ended dialog, `AccountModal` (two uses) and **Settings' Remove key dialog**, whose mechanics differ (no layer, no trap, Escape closes, not portalled) | D-10 |
| Fields | 10 families | 11 (Settings' text, URL, password and number-like fields and its `select`, all with the alternative border) | D-6 |
| Radio buttons and checkboxes | radio on the invite panel and the members page | plus Settings' checkbox: one "choice" kind on 3 screens | D-6 (`ui-choice`) |
| Teal status notice | 4 selectors | 5 (`settings-status p`) | `ui-notice` |
| `FieldError` | 2 | 3 (`SettingsPage.jsx` 507, a different signature: a boolean and a bounds text) | stays (D-5) |
| Field wrappers | `CodeField`, `PasswordField` | plus `SecretField` (`MyAccount.jsx` 245, the invitation `Field`'s shape) | wraps `Field` |
| Focus on mount inline | "about 20" | 9 identical `useLayoutEffect(…, [])` copies, and 16 conditional ones that stay | `useFocusOnMount` (D-5) |
| Title inline copies | 4 (`AdministrationPage.jsx` 140–153 one effect) | 4, Administration now two effects (149–152, 156–162); ProjectPage 109–114 | `usePageTitle` |
| Busy `aria-disabled` | 15 files | 17 files, 39 uses; three busy looks in CSS, plus one unique | D-4 |
| Rings | every Epic 1 focusable element has an Epic 1 ring | 3 do not (section 6) | D-8 |
| The sign-out warning heading | 3 px everywhere | 3 px in the menu, 4 px inside the two dialogs that show it | D-9 |
| Browser-test class lookups | 53 classes, 264 uses | 58 distinct class names, 286 uses (quoted `.class` strings in `browser-tests/*.mjs`) | no class removed (CA-65) |
| Code lookups by class | 2 (`.account-trigger`, `.projects-list a[…]`) | 3: `AccountMenu.jsx` 58 and `main.jsx` 562 (`.account-trigger`), `ProjectsPage.jsx` 203 | unchanged |

Settings adds no toggle and no radio group. Its kinds no other screen uses (a checkbox, a URL field, a `select` named by two ids, a number held in a text field, a native confirmation dialog, several forms with their own Save and status on one page, an information notice with an icon) are recorded; only the checkbox joins a shared kind (`ui-choice`, with the radio buttons).

## 2. The 13 stylesheets

| File | Rules | Declarations | Focus rules with an outline |
|---|---:|---:|---:|
| `src/account-menu.css` | 53 | 177 | 6 |
| `src/admin/signin.css` | 48 | 173 | 6 |
| `src/admin/resetNotice.css` | 6 | 38 | 1 |
| `src/account/twoStepRequired.css` | 15 | 64 | 3 |
| `src/admin/setup.css` | 35 | 111 | 3 |
| `src/account/account.css` | 69 | 266 | 5 |
| `src/admin/invitation.css` | 80 | 297 | 8 |
| `src/admin/administration.css` | 163 | 493 | 22 |
| `src/admin/activity.css` | 39 | 119 | 3 |
| `src/admin/settings.css` | 38 | 135 | 3 |
| `src/projects/projects.css` | 17 | 60 | 2 |
| `src/projects/projectsList.css` | 28 | 88 | 3 |
| `src/projects/project-page.css` | 20 | 57 | 3 |
| **All** | **611** | **2,078** | **68** |

Sizes that differ between copies (they stay on each screen, CA-65): primary buttons 32 (pending bar), 40 (Administration, projects), 44 (two-step, invite), 46 (set-up), 48 (sign-in, invitation) px; side padding 12 to 22 px; type 13, 15, 16 px. Fields 40 (Administration's alternative-border fields), 44 (set-up, invite, projects), 46 (sign-in, two-step, invitation) px. Chips 24 and 28 px. Radio buttons 20 and 18 px, the checkbox 20 (24 narrow) px. Radii: 8 px for most controls, 6 px for the compact buttons, 14 px cards and panels, 12 px dialogs, 10 px section boxes and the popover.

The focus rules: 28 page-wide or class rules draw the 2 px ring at 2 px (controls, links, `users-scroll`, the forms' alerts); 19 pairs (`:focus{outline:none}` with `:focus-visible` at 4 px) on headings, status lines and the user detail's elements; one pair at 3 px (`.signout-warning-heading`): 28 + 38 + 2 = 68 (recounted after review S9). `class-map.md` section 6 maps every one.

## 3. Repeated mechanics, recounted with Settings

### 3.1 Field wiring
- Local `Field`: `SignInPage.jsx` 53 (hint, then error), `SetupPage.jsx` 12 (error, then hint; `type`, `value`, `onChange`, `autoComplete` named), `InvitationPage.jsx` 106 (error only; an extra described-by id). All three: ids `${id}-error` and `${id}-hint`, described-by error first, `aria-invalid={error ? true : undefined}`, the ref as `inputRef`.
- `FieldError`: `MyAccount.jsx` 72 and `TwoStepSetup.jsx` 48 identical (`two-step-field-error`); `SettingsPage.jsx` 507 different.
- Wrappers: `PasswordField` (`TwoStepSetup.jsx` 53), `CodeField` (68; its hint always shown), `SecretField` (`MyAccount.jsx` 245).
- Inline copies with the same shape: `InvitationPage.jsx` 222–243, `NewPasswordForm.jsx` 112–133 and 134–144, `InvitePanel.jsx` 212–231, `RecoverPage.jsx` 67–80 (hint, then error; borrows `invite-hint`). Different shapes: `MyAccount.jsx` 205–221, `CreateProjectForm.jsx` 119–128 (lines before the input), `SettingsPage.jsx` 547–658 (hint before the input; described-by hint first), `ActivityPage.jsx` 432–466 (one error for two fields; `aria-invalid="true"` as a string), `ProjectMembers.jsx` 579–595 (string `aria-invalid`), `UserDetail.jsx` 846, 859 (no `<label>`; labelled by the section heading).

### 3.2 Focus on mount
- `useFocusOnMount` defined three times, identically: `SetupPage.jsx` 51, `InvitationPage.jsx` 41, `ResetPasswordPage.jsx` 37.
- Inline, the same effect with `[]` (all `useLayoutEffect`): `AccountMenu.jsx` 34, `SignInPage.jsx` 103, `MyAccount.jsx` 487, 560, 850, `TwoStepSetup.jsx` 173, `InvitePanel.jsx` 100 (a member of a refs object: stays) and 263, `CreateProjectForm.jsx` 57.
- Conditional (stay in their pages): `MyAccount.jsx` 82; `TwoStepOffer.jsx` 40; `TwoStepSetup.jsx` 40, 248–252; `InvitationPage.jsx` 137; `InvitePanel.jsx` 101, 102; `SetupPage.jsx` 108; `SignInPage.jsx` 182–186, 239, 240–244; `AccountMenu.jsx` 110–114; `RecoverPage.jsx` 127, 153; `ResetPasswordPage.jsx` 106; `NewPasswordForm.jsx` 52.

### 3.3 Page title and body class
- `useDocumentTitle`: `SignInPage.jsx` 40 (title, `enabled`; body class `signin-open`), `InvitationPage.jsx` 26, `RecoverPage.jsx` 22, `ResetPasswordPage.jsx` 23 (no parameters; `invitation-open`). All put the old title back.
- Inline: `SetupPage.jsx` 201–209 (`setup-open`), `ProjectsPage.jsx` 75–83 (title then class, `projects-open`), `AdministrationPage.jsx` 149–152 (class) and 156–162 (title), `ProjectPage.jsx` 109–114 (title once the project's name is read; its body class at 117–121 is separate and conditional). None in Settings, Activity, UserDetail, ProjectMembers or ProjectsAdmin: sections of Administration.

### 3.4 Page frame
`Frame` identical in `InvitationPage.jsx` 47, `RecoverPage.jsx` 34, `ResetPasswordPage.jsx` 43 (`invitation-page`, `invitation-brand`, `invitation-card`, `BrandMark size={40}`, "Site Survey Design"); `SetupPage.jsx` 36 the same elements with `setup-` classes; `SignInPage.jsx` 67 differs (side panel, installation name, `BrandMark size={44}`). `InvitationPage.jsx` 125 passes its frame to `TwoStepOffer`.

### 3.5 Alert hidden while empty
Seven, each `role="alert"`, `tabIndex={-1}`, class `x-alert` plus `x-alert-empty` while empty: `SignInPage.jsx` 586, `SetupPage.jsx` 167, `InvitationPage.jsx` 212 (a `<span>` and an optional Try again button inside), `InvitePanel.jsx` 247, `RecoverPage.jsx` 46 (`data-testid="recover-general"`; a Sign in link inside), `ResetPasswordPage.jsx` 131, `TwoStepSetup.jsx` 42 (`Alert`, with its own focus effect). Settings has none.

### 3.6 Copy to the clipboard
`InvitePanel.jsx` 265–277 and `ResetLinkPanel.jsx` 24–36 identical (on failure: focus and select the link); `TwoStepSetup.jsx` 129–142 the same check and `writeText`, with a stale-attempt guard and `selectText` on failure.

### 3.7 Repeated, not shared (D-5, D-7)
`StateChip` (`MyAccount.jsx` 58, `UsersTable.jsx` 18: different props); `confirmSignOut` (`AccountMenu.jsx` 215, `SignInPage.jsx` 434, `TwoStepRequiredDialog.jsx` 217); `RuleIcon` (`InvitationPage.jsx` 56, `MyAccount.jsx` 236, `NewPasswordForm.jsx` 14); twelve `retry` functions; busy `aria-disabled` in 17 files; the "live" ref in 17 files; the `requestFocus` layout effect in 7 Administration screens; the failure block with Try again (`users-failure` in 5 files; `projects-failure`, `project-page-failure`); the "cannot be checked" pages (4); `headingAndDetail` (2); the standard user's text (6); status lines with `tabIndex={-1}` (6) and without (3); Read again beside a line (3); the live password-rule list (3); the hidden username input (6, each with the `hidden` attribute, so never shown or focused); `showModal()` with an `open` fallback (3); confirmation groups labelled by an `h4` (3).

## 4. The dialogs

| | Session-ended (`main.jsx` 234–367) | `AccountModal` (`TwoStepRequiredDialog.jsx` 55–135) | Invite panel (`InvitePanel.jsx` 311–390) | My account (`MyAccount.jsx` 667–1016) | Remove key (`SettingsPage.jsx` 675–702) |
|---|---|---|---|---|---|
| Element | `<dialog>`, `showModal`, portalled | `<dialog>`, `showModal`, portalled | `div` backdrop, inner `role="dialog"`, portalled | the same | `<dialog>`, `showModal`, in place |
| `aria-modal`, labelling | yes; `aria-labelledby` | yes; `aria-labelledby` or `aria-label` (the offer) | yes; `aria-labelledby` | yes; `aria-labelledby` | yes; `aria-labelledby` and `aria-describedby` |
| Layer | `openLayer({ isolate: true })`; closes with `resume` from `closingSignedIn` | `openLayer({ isolate: true })`; no resume | `openLayer` (not isolating) | `openLayer` with `onResume` | none |
| Focusable list | with `select`, `textarea` (221) | the same (25) | without (23) | without (37) | none |
| Key handler | `useEffect []`, document capture, plus a stop on the element | the same | `useLayoutEffect [onClose]`, document capture | `useEffect [close]`, document capture | none |
| Not on top | `!layer?.isTop()` returns | the same | `layer && !isTop()` returns | the same | — |
| Escape | swallowed | swallowed | `onClose()` | `close()` (refused while busy) | `cancel` → Keep it |
| Trap | out-of-order and outside handled; nothing focusable: the heading | the same | outside handled; out-of-order not; nothing focusable: nothing | out-of-order and outside; nothing focusable: nothing | browser only |
| Reopen on close, `closedby="none"`, cancel refused | yes | yes | — | — | no |
| Initial focus | the heading | the heading (and `TwoStepOffer`'s own) | the Email field; the result heading | the heading | Keep it |
| Focus on close | back to the element focused before (270) | `focusPageHeading()` when `closingDone()` (85) | the parent: the Invite button or Users heading (`AdministrationPage.jsx` 190–194) | the parent: the menu trigger (`AccountMenu.jsx` 163–166) | the parent: Remove or the Maps heading |
| Business logic beside the shell | sign-in loading and retry; `closingSignedIn` | `closesOthers` event; `focusPageHeading` | closes on the two-step event and on demotion | busy-gated close; the two-step event; reload on resume | — |

`modalLayer.js` exports only `openLayer({ element, isolate, onResume })`, returning `isTop()` and `close({ resume })`; its module state is the stack of layers and the isolated elements' saved attributes. Eight pages test `[aria-modal="true"]` to know a dialog is open, so every shell keeps it. `focusPageHeading` looks for `[role="dialog"][aria-modal="true"]`, which only the panels match.

## 5. Browser-test coverage of the dialogs

| Dialog | Tab trap | Focus brought back from outside | Escape | Focus on close |
|---|---|---|---|---|
| Session-ended | `session-in-place.spec.mjs` 532, 674, 785 (stays inside) | none | 549–551, 690–692, 821–823 | none |
| Two-step-required | `two-step-required.spec.mjs` 250 (`expectFocusTrapped` 215–223) | none | 267–268 | 273, 379, 533, 582, 686 (not the `closingDone` false branch) |
| Offer after sign-in | none | none | none | `two-step-required.spec.mjs` 653; `reset-page.spec.mjs` 371–373 |
| My account | `two-step.spec.mjs` 321–325 (Chromium), 1233–1237 (the only wrap target asserted), 1120–1121; `session-in-place.spec.mjs` 572–576 | none | closes: `two-step` 327, 1154; `account` 991; `session-in-place` 577; held while busy: four tests | `two-step.spec.mjs` 329, 333 |
| Invite panel | `users-invite.spec.mjs` 159–162 (Shift+Tab only) | none | `users-invite` 164, `invitation` 211, `session-in-place` 699, `account-state` 429 | `users-invite` 166, 170; `invitation` 213, 217; `account-state` 431, 460 |
| Remove key | none | none | `settings.spec.mjs` 716–720 | none |

D-16 adds the missing ones for the four dialogs the story names. The backdrop helper is copied four times: `account.spec.mjs` 150–175, `session-in-place.spec.mjs` 149–174, `two-step-required.spec.mjs` 51–76 (identical), and `settings.spec.mjs` 83–106 (its own expected colours; excuses WebKit also when the read equals the element's) (D-17).

## 6. Focusable elements and the ring each shows today

The AST pass listed 229 focusable or focused elements in the Epic 1 JSX (buttons, inputs, selects, links with `href`, elements with `tabIndex`, dialogs). Each was matched by hand to the focus rule that reaches it through its static ancestors (same file) or, where a component is used across files, through its callers. All but three show an Epic 1 ring; `class-map.md` section 6 gives the class each gets. The three:
- `UserDetail.jsx` 140, `MembershipList` links: inside the user detail, but no rule names `.user-detail a` (only `.user-detail-back a`); they show the prototype's `button:focus-visible,a:focus-visible,…{outline:3px solid #53b5a8;outline-offset:3px}` (`styles.css` 10).
- `ProjectMembers.jsx` 600, the role radio buttons: `.project-members-roles input` has no focus rule; the same prototype ring.
- `ResetPasswordPage.jsx` 94, the "Done" paragraph (`p.invitation-lead`, `tabIndex={-1}`, focused by the page): no rule names it, and the prototype rule does not reach a `p`; the browser's own `:focus-visible` ring.
Spec 2's base capture with forced `:focus-visible` confirms these and finds any the static pass missed (Ask First).

## 7. The states captured (D-12)

Story 1.20's 28 (its README): 01 set-up page, 02 sign-in, 03 sign-in with a refusal, 04 projects list, 05 create project form, 06 project page, 07 prototype workspace, 08 account menu, 09 pending-changes notice, 10 sign-out warning, 11 My account, 12 two-step set-up in My account, 13 two-step-required dialog, 14 session-ended dialog, 15 reset notice, 16 Users, 17 a user's detail with its reset-link panel, 18 invite panel, 19 Administration Projects, 20 a project's members, 21 Settings, 22 Remove key dialog, 23 Activity, 24 invitation page, 25 reset-password page, 26 administrator recovery page, 27 two-step offer, 28 second-step sign-in page.

Added by story 1.21 (each with its alert, field errors or status line shown, reached as the screen's browser file reaches it; 46 and 47 added after the review's coverage finding E6): 29 sign-in with field errors (empty submit); 30 set-up with field errors and its alert; 31 invitation with field errors and its alert; 32 reset-password with field errors; 33 recovery with its alert; 34 My account with a field error and its status line; 35 the invite panel with field errors and its alert; 36 the invite panel's result (the link and copy buttons); 37 Users with the unused links' status line; 38 a user's detail with an error line and a confirmation step; 39 a project's members with a field error; 40 a project's members with the remove step; 41 Settings with field errors and a group's status line; 42 Activity with a date error; 43 the create-project form with a field error; 44 the two-step-required dialog with its sign-out warning; 45 the session-ended dialog with its sign-out warning; 46 the invitation page's "cannot be checked" view with its Try again button (the one `ui-button-danger-outline`); 47 the reset page's "Done" view (the paragraph of D-8).

States 08 to 10 and 44 to 45 cover the sign-out warning heading in each placement (D-9). Busy states are not captured as states: D-12's forced `aria-disabled` covers every button whose JSX sets it. Elements no state shows (for example the non-empty two-step alert, the account menu's error, the create-project form's alert, the session-ended dialog's load-failure Try again, the two-step set-up's first and third steps inside the dialogs, Activity's failed chip) are listed by spec 2's coverage script with the browser test that covers each.
