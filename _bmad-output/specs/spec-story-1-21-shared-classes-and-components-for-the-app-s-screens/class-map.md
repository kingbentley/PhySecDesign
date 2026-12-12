# Story 1.21: class map (draft for rulings)

The build follows this file the way story 1.20's builds followed `token-map.md`. It was produced by script at `8edcf38` (`site-studio/`), from the 13 Epic 1 stylesheets as story 1.20 left them, and checked by hand. It holds what D-2 to D-10 propose; a ruling that differs from a recommendation changes this file first (recorded in `.memlog.md`), never a build.

**The rule that made it.** A shared class holds exactly the declarations every member of its family writes the same way today (property and value, after story 1.20's tokens), except sizes and spacing, which never move (CA-62: the dialog's padding and gap are the one shared spacing). A member declaration equal to the shared one **moves** (is deleted from the screen rule, because the shared class now gives it). Every declaration not equal to a shared one **stays** on the screen rule; these are typically size (height, width, padding, gap, type size, line height, underline offset), placement (margin, `align-self`, position, layers), layout that not every member writes alike (display, flex, alignment), a chip's status colours, the alternative field border colour, and the **residuals** of section 5 (D-3). Two listed departures from "every member writes it": `text-decoration:none` in the primary and secondary variants (the initial value on a `<button>`, written today by every member that is a link), and the shared invalid rule, which also reaches four controls the code never marks invalid (section 1's notes). Because each shared body is a subset of what every member already declares, adding a shared class to an element changes nothing, and deleting the moved declarations changes nothing; the computed-style comparison proves both (D-12).

Contents: 1 `components.css` verbatim · 2 class families and members · 3 elements: which shared classes each screen class gets in the JSX · 4 declarations moved and kept, rule by rule · 5 residuals · 6 focus rules · 7 left out.

## 1. `site-studio/src/theme/components.css` (D-2, D-4, D-6, D-9)

Written exactly as below (one rule per line, as the screens' stylesheets are). It declares no custom property (D-18 of story 1.20 stands), no colour literal, no `@layer`, and no size apart from the dialog's padding and gap (CA-62). Order matters: variants, then `ui-button-compact`, then the busy modifiers, then focus last.

```css
/* Shared ui- classes (story 1.21, standing rule 17, architecture K26). Each class holds what every
   copy of its kind writes alike; size, placement and layout stay on each screen's class, which loads
   after this file. Every value comes from src/theme/tokens.css, apart from the dialog's padding and
   gap, which have no token (spacing has none). */

/* Buttons: ui-button on every button (its focus ring), plus one variant. */
.ui-button-primary{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:var(--radius);background:var(--color-accent);color:var(--color-surface);font-weight:700;text-decoration:none}
.ui-button-primary:hover{background:var(--color-accent-hover)}
.ui-button-secondary{display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--color-accent);border-radius:var(--radius);background:var(--color-surface);color:var(--color-accent-text);font-weight:700;text-decoration:none}
.ui-button-secondary:hover{background:var(--color-accent-soft)}
.ui-button-quiet{display:inline-flex;align-items:center;border:1px solid var(--color-control-border);border-radius:var(--radius);background:var(--color-surface);color:var(--color-text);font-weight:600}
.ui-button-quiet:hover{background:var(--color-accent-soft)}
.ui-button-danger{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:var(--radius);background:var(--color-danger);color:var(--color-surface);font-weight:700}
.ui-button-danger:hover{background:var(--color-danger-hover)}
.ui-button-danger-outline{border:1px solid var(--color-danger-text);border-radius:var(--radius);background:var(--color-surface);color:var(--color-danger-text);font-weight:700}
.ui-button-link{border:0;background:none;color:var(--color-accent);font-weight:600;text-decoration:underline;cursor:pointer;text-align:left}
.ui-button-link:hover{color:var(--color-accent-hover)}
/* The compact buttons of the account menu, the pending-changes bar and the reset notice. */
.ui-button-compact{border-radius:var(--radius-sm)}
/* While a request runs (aria-disabled): the form buttons take the hover fill and a progress cursor;
   the Administration buttons dim. */
.ui-button-busy-fill[aria-disabled="true"]{cursor:progress;background:var(--color-accent-hover)}
.ui-button-busy-dim[aria-disabled="true"]{opacity:.6;cursor:default}

/* Fields: ui-field on the wrapper, ui-field-control on the input or select. */
.ui-field{display:flex;flex-direction:column}
.ui-field-control{border:1px solid var(--color-control-border);border-radius:var(--radius);background:var(--color-surface);color:var(--color-text)}
.ui-field-control[aria-invalid="true"]{border:2px solid var(--color-danger)}
.ui-field-hint{color:var(--color-text-muted)}
.ui-field-error{color:var(--color-danger);font-weight:600}
/* Radio buttons and checkboxes (story 1.21's Settings recount, D-6). */
.ui-choice{accent-color:var(--color-accent)}

/* Chips: the shape only; each chip's colours stay on its screen (story 3.3 owns statuses). */
.ui-chip{display:inline-flex;align-items:center;border-radius:var(--radius-pill);font-weight:700}
.ui-chip svg{flex:none}

/* Panels: a white card; raised adds the dialog shadow. */
.ui-panel{border:1px solid var(--color-border);border-radius:var(--radius-xl);background:var(--color-surface)}
.ui-panel-raised{box-shadow:var(--shadow-dialog);color:var(--color-text)}

/* The pale teal status message, and the red error box. */
.ui-notice{border-radius:var(--radius);background:var(--color-accent-soft);color:var(--color-accent-text-strong);font-weight:600}
.ui-alert{border:2px solid var(--color-danger);border-radius:var(--radius);background:var(--color-danger-soft);color:var(--color-danger-text);font-weight:600}

/* Dialogs: the card, and the backdrop that holds it (solid for the native modal dialogs, dimmed for
   the panels). */
.ui-dialog{display:flex;flex-direction:column;gap:18px;padding:28px 28px 24px;border:1px solid var(--color-border);border-radius:var(--radius-lg);background:var(--color-surface);box-shadow:var(--shadow-card)}
.ui-dialog-backdrop{position:fixed;inset:0;align-items:flex-start;justify-content:center;overflow-y:auto}
.ui-dialog-backdrop-solid{margin:0;border:0;box-sizing:border-box;background:var(--color-backdrop-solid);color:var(--color-text)}
.ui-dialog-backdrop-solid[open]{display:flex}
.ui-dialog-backdrop-solid::backdrop{background:var(--color-backdrop-solid)}
.ui-dialog-backdrop-dim{display:flex;background:var(--color-backdrop)}

/* Focus (the one focus rule): the 2 px ring on buttons, field controls and other focusable elements
   (ui-focus-ring); the 4 px ring on elements the app moves focus to (ui-focus-target), hidden after a
   mouse click. Class plus pseudo-class, (0,2,0), outranks the prototype's button:focus-visible. */
.ui-button:focus-visible,.ui-field-control:focus-visible,.ui-focus-ring:focus-visible{outline:var(--focus-ring);outline-offset:var(--focus-offset)}
.ui-focus-target:focus:not(:focus-visible){outline:none}
.ui-focus-target:focus-visible{outline:var(--focus-ring);outline-offset:var(--focus-offset-wide)}
```

Cascade notes the build relies on (each was checked against the code; the computed-style comparison is the proof):
- `main.jsx` imports `./theme/components.css` on the line after `./theme/tokens.css` (line 7), before `App.jsx` (line 11), whose imports bring `account-menu.css`, and before `styles.css` (line 35), `signin.css` and `resetNotice.css`. Every screen stylesheet, eager or lazy, therefore comes after it, and a screen rule of equal specificity wins by order.
- `styles.css` defines no bare `.secondary`, `.primary`, `.danger` or `.notice`; its `button{border:0;background:none}` and `button:disabled{…}` are (0,0,1) and (0,1,1), below every shared rule; its `button:focus-visible,…{outline:3px …}` is (0,1,1), below `.ui-button:focus-visible` (0,2,0). No other prototype stylesheet has a `:focus` rule that reaches an Epic 1 element (`styles.css` 138 is `.number-wrap input:focus`, the workspace's).
- The alternative-border fields keep their own invalid rule (`border-color` and `border-width`), which outranks the shared invalid rule and gives today's 2 px `--color-danger-text` border; the settings base rule `.settings-field input[type=text]` (0,2,1) outranks the shared invalid shorthand too, so its own invalid rule decides, as today.
- `text-decoration:none` in the primary and secondary variants is already on every member that is a link (`<a className="users-button secondary">`, `setup-button`, `invitation-button`); on a `<button>` it is the initial value, so the members that lack it (rows marked "lacks" in section 4) do not change.
- The shared invalid rule `.ui-field-control[aria-invalid="true"]` also reaches four controls that have no invalid rule today and that the code never marks invalid: `invite-link`, `reset-link-field`, Activity's two `select`s and Settings' `select`. In every state the app can reach they are unchanged; spec 2 forces `aria-invalid` only on controls whose JSX sets it (D-12), so the comparison does not report them.
- `ui-button-busy-dim` acts on `aria-disabled` only. Activity's export button dims on `:disabled` (`activity.css` 25, one use): that rule stays on its screen (X10), and the export buttons get no busy modifier.

## 2. Class families and their members (D-2)

| Shared class | Members today (screen class) | Screens |
|---|---|---:|
| `ui-button` | every `<button>` of the converted screens, and every link drawn as a button (`a.users-button`, `a.setup-button`, `a.invitation-button`) | all |
| `ui-button-primary` | `signin-button`, `setup-button`, `two-step-button`, `invite-button`, `invitation-button`, `users-button` (without `secondary`), `projects-button` (without `secondary`), `pending-notice-review` | 9 |
| `ui-button-secondary` | `users-button secondary`, `projects-button secondary`, `two-step-secondary`, `invite-secondary`, `project-page-button`, `pending-notice-discard`, `reset-notice-dismiss` | 9 |
| `ui-button-quiet` | `my-account-close`, `invite-close`, `signout-warning-cancel` | 3 |
| `ui-button-danger` | `signout-warning-confirm` (one component, shown in the account menu, the session-ended dialog and the two-step-required dialog) | 1 component, 3 places |
| `ui-button-danger-outline` | `invitation-retry` | 1 (listed by CA-62) |
| `ui-button-link` | `signin-link-button` (sign-in page and the session-ended dialog) | 1 component, 2 places (listed by CA-62) |
| `ui-button-compact` | `pending-notice-review`, `pending-notice-discard`, `signout-warning-confirm`, `signout-warning-cancel`, `reset-notice-dismiss` | 3 (menu, pending bar, reset notice) |
| `ui-button-busy-fill` | `signin-button`, `setup-button`, `two-step-button`, `invite-button`, `invitation-button` | 5 (D-4) |
| `ui-button-busy-dim` | `users-links-cancel`; every `users-button` inside `.project-members`, `.activity-more`, `.settings-actions` and `.settings-status-area` (not `.activity-export`: X10) | 4 (D-4) |
| `ui-field` (display and direction only; the 6 px gap stays on each wrapper) | `signin-field`, `setup-field`, `two-step-field`, `invite-field`, `invitation-field`, `projects-field`, `activity-field`, `settings-field`, `project-members-field` | 9 |
| `ui-field-control` | the text-like `input` and the `select` inside those wrappers; `invite-link`; `user-detail-row input`; `reset-link-field` (not radio buttons or checkboxes) | 11 |
| `ui-field-hint` | `signin-field-hint`, `setup-hint`, `two-step-hint`, `invite-hint`, `invite-projects-note`, `projects-hint`, `user-detail-hint`, `activity-hint`, `activity-note`, `settings-hint` | 9 |
| `ui-field-error` | `signin-field-error`, `setup-field-error`, `two-step-field-error`, `invite-field-error`, `invitation-field-error`, `projects-field-error`, `project-members-error`, `activity-error`, `settings-error` | 9 |
| `ui-choice` | `invite-radio input`, `project-members-roles input`, `settings-check input[type=checkbox]` | 3 (D-6) |
| `ui-chip` | `users-chip`, `account-chip`, `two-step-chip`, `activity-mark` | 4 |
| `ui-panel` | `setup-card`, `invitation-card`, `my-account-panel`, `invite-panel` | 4 |
| `ui-panel-raised` | `my-account-panel`, `invite-panel` | 2 |
| `ui-notice` | the `<p>` inside `projects-admin-status`, `project-members-status`, `activity-status`, `projects-status`, `settings-status` | 5 (Settings is the fifth) |
| `ui-alert` | `signin-alert`, `setup-alert`, `two-step-alert`, `invite-alert`, `invitation-alert`, `account-error`, the `<p>` inside `projects-form-alert` | 7 |
| `ui-dialog` | `signin-dialog`, `two-step-modal` (the cards inside the native dialogs) | 2 |
| `ui-dialog-backdrop` | `signin-dialog-backdrop`, `two-step-modal-backdrop`, `my-account-backdrop`, `invite-backdrop` | 4 |
| `ui-dialog-backdrop-solid` | `signin-dialog-backdrop`, `two-step-modal-backdrop` (the `<dialog>` elements) | 2 |
| `ui-dialog-backdrop-dim` | `my-account-backdrop`, `invite-backdrop` | 2 |
| `ui-focus-ring` | section 6, list A | — |
| `ui-focus-target` | section 6, list B | — |

## 3. Elements: where the classes go in the JSX

The shared classes are **added in front of** the screen's classes; no class is removed or renamed (CA-65): `className="signin-button"` becomes `className="ui-button ui-button-primary ui-button-busy-fill signin-button"`. Where a class is built in code, the shared classes are added to every branch (`'invite-alert'` and `'invite-alert invite-alert-empty'` both gain them). A shared component adds its own `ui-` classes (`shared-components.md`); the page does not pass them.

| Screen class (in JSX) | Shared classes added, in this order | Found in |
|---|---|---|
| `signin-button` | `ui-button ui-button-primary ui-button-busy-fill` | `SignInPage.jsx` (3), `main.jsx` 342 |
| `signin-link-button` | `ui-button ui-button-link` | `SignInPage.jsx` 476, 615, 618 |
| `setup-button` | `ui-button ui-button-primary ui-button-busy-fill` | `SetupPage.jsx` 79 (`<a>`), 90, 184 |
| `two-step-button` | `ui-button ui-button-primary ui-button-busy-fill` | `MyAccount.jsx`, `TwoStepOffer.jsx`, `TwoStepSetup.jsx` (10) |
| `two-step-secondary` | `ui-button ui-button-secondary` | `MyAccount.jsx`, `TwoStepOffer.jsx`, `TwoStepRequiredDialog.jsx`, `TwoStepSetup.jsx` (13) |
| `my-account-close` | `ui-button ui-button-quiet` | `MyAccount.jsx` 1009 |
| `invite-close` | `ui-button ui-button-quiet` | `InvitePanel.jsx` 376 |
| `invite-button` | `ui-button ui-button-primary ui-button-busy-fill` | `InvitePanel.jsx` 250, 289 |
| `invite-secondary` | `ui-button ui-button-secondary` | `InvitePanel.jsx` 295, `RecoverPage.jsx` 99 |
| `invitation-button` | `ui-button ui-button-primary ui-button-busy-fill` | `InvitationPage.jsx`, `NewPasswordForm.jsx`, `RecoverPage.jsx` (110 is `<a>`), `ResetPasswordPage.jsx` (95 is `<a>`) (7) |
| `invitation-retry` | `ui-button ui-button-danger-outline` | `InvitationPage.jsx` 215 |
| `users-button` (no `secondary`) | `ui-button ui-button-primary` (+ `ui-button-busy-dim` where D-4 lists) | Administration files (45 with the next row) |
| `users-button secondary` | `ui-button ui-button-secondary` (+ `ui-button-busy-dim` where D-4 lists) | as above; `AdministrationPage.jsx` 344 is `<a>` |
| `projects-button` / `projects-button secondary` | `ui-button ui-button-primary` / `ui-button ui-button-secondary` | `CreateProjectForm.jsx`, `ProjectsPage.jsx` |
| `project-page-button` | `ui-button ui-button-secondary` | `ProjectPage.jsx` 166, 173 |
| `reset-notice-dismiss` | `ui-button ui-button-secondary ui-button-compact` | `main.jsx` 571 |
| `pending-notice-review` | `ui-button ui-button-primary ui-button-compact` | `AccountMenu.jsx` 64 |
| `pending-notice-discard` | `ui-button ui-button-secondary ui-button-compact` | `AccountMenu.jsx` 65 |
| `signout-warning-confirm` | `ui-button ui-button-danger ui-button-compact` | `AccountMenu.jsx` 41 |
| `signout-warning-cancel` | `ui-button ui-button-quiet ui-button-compact` | `AccountMenu.jsx` 42 |
| `account-trigger`, `account-item` (button and `<a>`), `account-signout` | `ui-button` only (the popover's look stays: D-7) | `AccountMenu.jsx` 247, 266, 270, 274, 280 |
| field wrappers of section 2 | `ui-field` | through `Field` where `shared-components.md` says; otherwise in the JSX |
| text-like inputs and selects of section 2 | `ui-field-control` | as above; `invite-link` (`InvitePanel.jsx` 284), `reset-link-field` (`ResetLinkPanel.jsx` 42), the two `UserDetail.jsx` inputs (846, 859), Activity (434, 445, 452, 459), Members select (581), Settings (550, 560, 587, 594, 608, 651) |
| hints and errors of section 2 | `ui-field-hint`, `ui-field-error` | as above |
| the invite panel's radio buttons and Settings' checkbox | `ui-choice ui-focus-ring` | `InvitePanel.jsx` 62, 236; `SettingsPage.jsx` 620 |
| the members page's role radio buttons | `ui-choice` only (D-8 (a); `ui-choice ui-focus-ring` under D-8 (b)) | `ProjectMembers.jsx` 600 |
| `users-chip`, `account-chip`, `two-step-chip`, `activity-mark` | `ui-chip` | `UsersTable.jsx` 21, 45, 52; `MyAccount.jsx` 65, 387; `ActivityPage.jsx` (marks) |
| `setup-card`, `invitation-card` | `ui-panel` | through `CardPage` |
| `my-account-panel`, `invite-panel` | `ui-panel ui-panel-raised` | through `PanelDialog` |
| `my-account-backdrop`, `invite-backdrop` | `ui-dialog-backdrop ui-dialog-backdrop-dim` | through `PanelDialog` |
| `signin-dialog-backdrop`, `two-step-modal-backdrop` | `ui-dialog-backdrop ui-dialog-backdrop-solid` | through `ModalDialog` |
| `signin-dialog`, `two-step-modal` | `ui-dialog` | through `ModalDialog` |
| status `<p>` of section 2's notices | `ui-notice` | where each page renders the `<p>` |
| alerts of section 2 | `ui-alert` (+ `ui-focus-ring` where section 6 says) | through `Message` for the seven hidden-while-empty alerts; `account-error` (`AccountMenu.jsx` 265) and the `projects-form-alert` `<p>` (`CreateProjectForm.jsx` `Line`) in the JSX |

The main.jsx load-failure page's inline-styled Reload button (`main.jsx` 385) is left as it is (D-7).

## 4. Declarations moved and kept, rule by rule

Columns: the rule (file:line at `8edcf38`), the shared class(es) it maps to, the declarations that **move** (delete from the rule), the declarations that **stay** with why, and the shared declarations the member does not write itself (each explained in section 1's notes or section 5). A rule left with no declaration is deleted. Rules not listed here (135 member rules are listed; 405 declarations move) stay unchanged, apart from the focus rules of section 6. Within a rule written for two members (`.pending-notice-review,.pending-notice-discard`, `.signout-warning-confirm,.signout-warning-cancel`), a declaration moves only if the shared classes of **both** members hold it: for the pending pair `display`, `align-items`, `justify-content` and `font-weight:700` move as well as the radius; for the sign-out pair `display` and `align-items` move, `justify-content` stays (layout) and `font-weight:700` stays (residual X1).

| Rule | Shared | Moves | Stays | Shared, not written by the member |
|---|---|---|---|---|
| admin/signin.css:28 | `.signin-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` `text-decoration:none` | `min-height:48px [size]` `padding:0 22px [size]` `font-size:16px [size]` | — |
| admin/signin.css:30 | `.signin-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| admin/signin.css:31 | `.signin-button[aria-disabled="true"]` | ui-button-busy-fill[aria-disabled] | `cursor:progress` `background:var(--color-accent-hover)` | — | — |
| admin/signin.css:23 | `.signin-link-button` | ui-button-link | `border:0` `background:none` `color:var(--color-accent)` `font-weight:600` `text-decoration:underline` `cursor:pointer` `text-align:left` | `min-height:44px [size]` `padding:0 2px [size]` `font-size:16px [size]` `text-underline-offset:3px [size]` | — |
| admin/signin.css:24 | `.signin-link-button:hover` | ui-button-link:hover | `color:var(--color-accent-hover)` | — | — |
| admin/signin.css:15 | `.signin-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` `min-width:0 [size]` | — |
| admin/signin.css:17 | `.signin-field input` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `height:46px [size]` `width:100% [size]` `padding:0 14px [size]` `font-size:16px [size]` | — |
| admin/signin.css:18 | `.signin-field input[aria-invalid="true"]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| admin/signin.css:19 | `.signin-field-error` | ui-field-error | `color:var(--color-danger)` `font-weight:600` | `font-size:var(--text-base) [size]` | — |
| admin/signin.css:20 | `.signin-field-hint` | ui-field-hint | `color:var(--color-text-muted)` | `font-size:var(--text-base) [size]` | — |
| admin/signin.css:26 | `.signin-alert` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:12px 14px [size]` | — |
| admin/signin.css:41 | `.signin-dialog` | ui-dialog | `display:flex` `flex-direction:column` `gap:18px` `padding:28px 28px 24px` `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-lg)` `box-shadow:var(--shadow-card)` | `width:100% [size]` `max-width:480px [size]` `min-width:0 [size]` | — |
| admin/signin.css:38 | `.signin-dialog-backdrop` | ui-dialog-backdrop + ui-dialog-backdrop-solid | `position:fixed` `inset:0` `margin:0` `border:0` `box-sizing:border-box` `align-items:flex-start` `justify-content:center` `background:var(--color-backdrop-solid)` `overflow-y:auto` `color:var(--color-text)` | `z-index:var(--layer-session) [placement]` `width:100% [size]` `height:100% [size]` `max-width:none [size]` `max-height:none [size]` `padding:64px 16px 16px [size]` `font-size:15px [size]` `line-height:1.45 [size]` | — |
| admin/signin.css:39 | `.signin-dialog-backdrop[open]` | ui-dialog-backdrop-solid[open] | `display:flex` | — | — |
| admin/signin.css:40 | `.signin-dialog-backdrop::backdrop` | ui-dialog-backdrop-solid::backdrop | `background:var(--color-backdrop-solid)` | — | — |
| admin/setup.css:24 | `.setup-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` `text-decoration:none` | `min-height:46px [size]` `padding:0 22px [size]` `align-self:flex-start [placement]` | — |
| admin/setup.css:26 | `.setup-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| admin/setup.css:27 | `.setup-button[aria-disabled="true"]` | ui-button-busy-fill[aria-disabled] | `cursor:progress` `background:var(--color-accent-hover)` | — | — |
| admin/setup.css:11 | `.setup-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` `min-width:0 [size]` | — |
| admin/setup.css:13 | `.setup-field input` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `height:44px [size]` `width:100% [size]` `padding:0 14px [size]` `font-size:16px [size]` | — |
| admin/setup.css:14 | `.setup-field input[aria-invalid="true"]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| admin/setup.css:16 | `.setup-hint` | ui-field-hint | `color:var(--color-text-muted)` | `font-size:var(--text-base) [size]` | — |
| admin/setup.css:17 | `.setup-field-error` | ui-field-error | `color:var(--color-danger)` `font-weight:600` | `font-size:var(--text-base) [size]` | — |
| admin/setup.css:18 | `.setup-alert` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:12px 14px [size]` | — |
| admin/setup.css:5 | `.setup-card` | ui-panel | `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-xl)` | `width:100% [size]` `max-width:760px [size]` `padding:32px 36px [size]` `display:flex [layout]` `flex-direction:column [placement]` `gap:18px [layout]` | — |
| admin/resetNotice.css:8 | `.reset-notice-dismiss` | ui-button-secondary + ui-button-compact | `display:inline-flex` `align-items:center` `justify-content:center` `border:1px solid var(--color-accent)` `border-radius:var(--radius-sm)` `background:var(--color-surface)` `color:var(--color-accent-text)` `font-weight:700` | `min-height:var(--target-desktop) [size]` `padding:0 14px [size]` `font-size:var(--text-sm) [size]` | `text-decoration:none` |
| admin/resetNotice.css:9 | `.reset-notice-dismiss:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |
| account-menu.css:12 | `.account-error` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:8px 10px [size]` `font-size:var(--text-sm) [size]` | — |
| account-menu.css:43 | `.signout-warning-confirm,.signout-warning-cancel` | ui-button-compact (rule for both: danger + quiet) | `border-radius:var(--radius-sm)` | `display:inline-flex [moves: see the note above]` `align-items:center [moves: see the note above]` `justify-content:center [layout]` `min-height:var(--target-desktop) [size]` `padding:0 12px [size]` `font-size:var(--text-sm) [size]` `font-weight:700 [X1]` | — |
| account-menu.css:45 | `.signout-warning-confirm` | ui-button-danger | `border:0` `background:var(--color-danger)` `color:var(--color-surface)` | — | `display:inline-flex` `align-items:center` `justify-content:center` `border-radius:var(--radius)` `font-weight:700` |
| account-menu.css:46 | `.signout-warning-confirm:hover` | ui-button-danger:hover | `background:var(--color-danger-hover)` | — | — |
| account-menu.css:47 | `.signout-warning-cancel` | ui-button-quiet | `border:1px solid var(--color-control-border)` `background:var(--color-surface)` `color:var(--color-text)` | — | `display:inline-flex` `align-items:center` `border-radius:var(--radius)` `font-weight:600` |
| account-menu.css:48 | `.signout-warning-cancel:hover` | ui-button-quiet:hover | `background:var(--color-accent-soft)` | — | — |
| account-menu.css:59 | `.pending-notice-review,.pending-notice-discard` | ui-button-compact (rule for both: primary + secondary) | `border-radius:var(--radius-sm)` | `display:inline-flex [moves: see the note above]` `align-items:center [moves: see the note above]` `justify-content:center [moves: see the note above]` `min-height:var(--target-desktop) [size]` `padding:0 14px [size]` `font-size:var(--text-sm) [size]` `font-weight:700 [moves: see the note above]` | — |
| account-menu.css:60 | `.pending-notice-review` | ui-button-primary | `border:0` `background:var(--color-accent)` `color:var(--color-surface)` | — | `display:inline-flex` `align-items:center` `justify-content:center` `border-radius:var(--radius)` `font-weight:700` `text-decoration:none` |
| account-menu.css:61 | `.pending-notice-review:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| account-menu.css:62 | `.pending-notice-discard` | ui-button-secondary | `border:1px solid var(--color-accent)` `background:var(--color-surface)` `color:var(--color-accent-text)` | — | `display:inline-flex` `align-items:center` `justify-content:center` `border-radius:var(--radius)` `font-weight:700` `text-decoration:none` |
| account-menu.css:63 | `.pending-notice-discard:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |
| account/twoStepRequired.css:5 | `.two-step-modal-backdrop` | ui-dialog-backdrop + ui-dialog-backdrop-solid | `position:fixed` `inset:0` `margin:0` `border:0` `box-sizing:border-box` `align-items:flex-start` `justify-content:center` `background:var(--color-backdrop-solid)` `overflow-y:auto` `color:var(--color-text)` | `z-index:var(--layer-modal) [placement]` `width:100% [size]` `height:100% [size]` `max-width:none [size]` `max-height:none [size]` `padding:64px 16px 16px [size]` `font-size:15px [size]` `line-height:1.45 [size]` | — |
| account/twoStepRequired.css:6 | `.two-step-modal-backdrop[open]` | ui-dialog-backdrop-solid[open] | `display:flex` | — | — |
| account/twoStepRequired.css:7 | `.two-step-modal-backdrop::backdrop` | ui-dialog-backdrop-solid::backdrop | `background:var(--color-backdrop-solid)` | — | — |
| account/twoStepRequired.css:8 | `.two-step-modal` | ui-dialog | `display:flex` `flex-direction:column` `gap:18px` `padding:28px 28px 24px` `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-lg)` `box-shadow:var(--shadow-card)` | `width:100% [size]` `max-width:520px [size]` `min-width:0 [size]` `text-align:left [layout]` `white-space:normal [layout]` | — |
| account/account.css:6 | `.my-account-backdrop` | ui-dialog-backdrop + ui-dialog-backdrop-dim | `position:fixed` `inset:0` `display:flex` `align-items:flex-start` `justify-content:center` `background:var(--color-backdrop)` `overflow-y:auto` | `z-index:var(--layer-dialog) [placement]` `padding:64px 16px 16px [size]` | — |
| account/account.css:7 | `.my-account-panel` | ui-panel + ui-panel-raised | `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-xl)` `box-shadow:var(--shadow-dialog)` `color:var(--color-text)` | `width:100% [size]` `max-width:520px [size]` `padding:22px 24px 24px [size]` `display:flex [layout]` `flex-direction:column [placement]` `gap:16px [layout]` `font-size:15px [size]` `line-height:1.45 [size]` `white-space:normal [layout]` `text-align:left [layout]` | — |
| account/account.css:10 | `.my-account-close` | ui-button-quiet | `display:inline-flex` `align-items:center` `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` `font-weight:600` | `gap:6px [layout]` `min-height:44px [size]` `padding:0 14px [size]` `font-size:15px [size]` | — |
| account/account.css:11 | `.my-account-close:hover` | ui-button-quiet:hover | `background:var(--color-accent-soft)` | — | — |
| account/account.css:33 | `.account-chip` | ui-chip | `display:inline-flex` `align-items:center` `border-radius:var(--radius-pill)` `font-weight:700` | `gap:6px [layout]` `min-height:24px [size]` `padding:1px 10px 1px 8px [size]` `border:1px solid var(--color-accent-text) [chip colour (story)]` `background:var(--color-accent-soft) [chip colour (story)]` `color:var(--color-accent-text) [chip colour (story)]` `font-size:var(--text-sm) [size]` | — |
| account/account.css:34 | `.account-chip svg` | ui-chip svg | `flex:none` | — | — |
| account/account.css:47 | `.two-step-chip` | ui-chip | `display:inline-flex` `align-items:center` `border-radius:var(--radius-pill)` `font-weight:700` | `gap:6px [layout]` `min-height:28px [size]` `padding:2px 12px 2px 8px [size]` `font-size:var(--text-base) [size]` | — |
| account/account.css:48 | `.two-step-chip svg` | ui-chip svg | `flex:none` | — | — |
| account/account.css:58 | `.two-step-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` `min-width:0 [size]` | — |
| account/account.css:60 | `.two-step-field input` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `height:46px [size]` `width:100% [size]` `padding:0 14px [size]` `font-size:16px [size]` | — |
| account/account.css:61 | `.two-step-field input[aria-invalid="true"]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| account/account.css:62 | `.two-step-hint` | ui-field-hint | `color:var(--color-text-muted)` | `font-size:var(--text-base) [size]` | — |
| account/account.css:63 | `.two-step-field-error` | ui-field-error | `color:var(--color-danger)` `font-weight:600` | `font-size:var(--text-base) [size]` | — |
| account/account.css:64 | `.two-step-alert` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:12px 14px [size]` | — |
| account/account.css:67 | `.two-step-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` | `min-height:44px [size]` `padding:0 20px [size]` `font-size:16px [size]` | `text-decoration:none` |
| account/account.css:68 | `.two-step-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| account/account.css:69 | `.two-step-button[aria-disabled="true"]` | ui-button-busy-fill[aria-disabled] | `cursor:progress` `background:var(--color-accent-hover)` | — | — |
| account/account.css:70 | `.two-step-secondary` | ui-button-secondary | `display:inline-flex` `align-items:center` `justify-content:center` `border:1px solid var(--color-accent)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-accent-text)` `font-weight:700` | `min-height:44px [size]` `padding:0 18px [size]` `font-size:16px [size]` | `text-decoration:none` |
| account/account.css:71 | `.two-step-secondary:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |
| admin/invitation.css:5 | `.invite-backdrop` | ui-dialog-backdrop + ui-dialog-backdrop-dim | `position:fixed` `inset:0` `display:flex` `align-items:flex-start` `justify-content:center` `background:var(--color-backdrop)` `overflow-y:auto` | `z-index:var(--layer-dialog) [placement]` `padding:64px 16px 16px [size]` | — |
| admin/invitation.css:6 | `.invite-panel` | ui-panel + ui-panel-raised | `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-xl)` `box-shadow:var(--shadow-dialog)` `color:var(--color-text)` | `width:100% [size]` `max-width:460px [size]` `padding:22px 24px 24px [size]` `display:flex [layout]` `flex-direction:column [placement]` `gap:16px [layout]` `font-size:15px [size]` `line-height:1.45 [size]` `white-space:normal [layout]` `text-align:left [layout]` | — |
| admin/invitation.css:9 | `.invite-close` | ui-button-quiet | `display:inline-flex` `align-items:center` `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` `font-weight:600` | `gap:6px [layout]` `min-height:36px [size]` `padding:0 12px [size]` `font-size:var(--text-base) [size]` | — |
| admin/invitation.css:10 | `.invite-close:hover,.invite-secondary:hover` | ui-button-quiet:hover | `background:var(--color-accent-soft)` | — | — |
| admin/invitation.css:12 | `.invite-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` `min-width:0 [size]` | — |
| admin/invitation.css:14 | `.invite-field input,.invite-link` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `height:44px [size]` `width:100% [size]` `padding:0 12px [size]` `font-size:16px [size]` | — |
| admin/invitation.css:15 | `.invite-field input[aria-invalid="true"]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| admin/invitation.css:19 | `.invite-radio input` | ui-choice | `accent-color:var(--color-accent)` | `width:20px [size]` `height:20px [size]` `margin:0 [placement]` | — |
| admin/invitation.css:20 | `.invite-field-error` | ui-field-error | `color:var(--color-danger)` `font-weight:600` | `font-size:var(--text-base) [size]` | — |
| admin/invitation.css:21 | `.invite-alert` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:12px 14px [size]` | — |
| admin/invitation.css:23 | `.invite-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` | `align-self:flex-start [placement]` `min-height:44px [size]` `padding:0 20px [size]` `font-size:16px [size]` | `text-decoration:none` |
| admin/invitation.css:24 | `.invite-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| admin/invitation.css:25 | `.invite-button[aria-disabled="true"]` | ui-button-busy-fill[aria-disabled] | `cursor:progress` `background:var(--color-accent-hover)` | — | — |
| admin/invitation.css:26 | `.invite-secondary` | ui-button-secondary | `display:inline-flex` `align-items:center` `justify-content:center` `border:1px solid var(--color-accent)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-accent-text)` `font-weight:700` | `align-self:flex-start [placement]` `min-height:44px [size]` `padding:0 18px [size]` `font-size:16px [size]` | `text-decoration:none` |
| admin/invitation.css:43 | `.invite-hint,.invite-projects-note` | ui-field-hint | `color:var(--color-text-muted)` | `font-size:var(--text-base) [size]` | — |
| admin/invitation.css:61 | `.invitation-card` | ui-panel | `background:var(--color-surface)` `border:1px solid var(--color-border)` `border-radius:var(--radius-xl)` | `width:100% [size]` `max-width:620px [size]` `padding:32px 36px [size]` `display:flex [layout]` `flex-direction:column [placement]` `gap:18px [layout]` `min-width:0 [size]` | — |
| admin/invitation.css:72 | `.invitation-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` `min-width:0 [size]` | — |
| admin/invitation.css:74 | `.invitation-field input` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `height:46px [size]` `width:100% [size]` `padding:0 14px [size]` `font-size:16px [size]` | — |
| admin/invitation.css:75 | `.invitation-field input[aria-invalid="true"]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| admin/invitation.css:76 | `.invitation-field-error` | ui-field-error | `color:var(--color-danger)` `font-weight:600` | `font-size:var(--text-base) [size]` | — |
| admin/invitation.css:83 | `.invitation-alert` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `display:flex [layout]` `flex-direction:column [placement]` `align-items:flex-start [layout]` `gap:10px [layout]` `padding:12px 14px [size]` | — |
| admin/invitation.css:85 | `.invitation-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` `text-decoration:none` | `align-self:flex-start [placement]` `min-height:48px [size]` `padding:0 22px [size]` `font-size:16px [size]` | — |
| admin/invitation.css:86 | `.invitation-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| admin/invitation.css:87 | `.invitation-button[aria-disabled="true"]` | ui-button-busy-fill[aria-disabled] | `cursor:progress` `background:var(--color-accent-hover)` | — | — |
| admin/invitation.css:88 | `.invitation-retry` | ui-button-danger-outline | `border:1px solid var(--color-danger-text)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-danger-text)` `font-weight:700` | `min-height:44px [size]` `padding:0 18px [size]` `font-size:16px [size]` | — |
| admin/administration.css:30 | `.users-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` `text-decoration:none` | `gap:8px [layout]` `min-height:40px [size]` `padding:0 18px [size]` `font-size:15px [size]` | — |
| admin/administration.css:31 | `.users-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| admin/administration.css:32 | `.users-button.secondary` | ui-button-secondary | `border:1px solid var(--color-accent)` `background:var(--color-surface)` `color:var(--color-accent-text)` | — | `display:inline-flex` `align-items:center` `justify-content:center` `border-radius:var(--radius)` `font-weight:700` `text-decoration:none` |
| admin/administration.css:33 | `.users-button.secondary:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |
| admin/administration.css:89 | `.users-links-cancel[aria-disabled=true]` | ui-button-busy-dim[aria-disabled] | `opacity:.6` `cursor:default` | — | — |
| admin/administration.css:187 | `.project-members .users-button[aria-disabled=true]` | ui-button-busy-dim[aria-disabled] | `opacity:.6` `cursor:default` | — | — |
| admin/administration.css:60 | `.users-chip` | ui-chip | `display:inline-flex` `align-items:center` `border-radius:var(--radius-pill)` `font-weight:700` | `gap:6px [layout]` `min-height:24px [size]` `padding:1px 10px [size]` `font-size:var(--text-sm) [size]` `white-space:nowrap [layout]` | — |
| admin/administration.css:61 | `.users-chip svg` | ui-chip svg | `flex:none` | — | — |
| admin/administration.css:112 | `.user-detail-row input` | ui-field-control | `border-radius:var(--radius)` `color:var(--color-text)` `background:var(--color-surface)` | `width:min(360px,100%) [size]` `min-height:40px [size]` `padding:0 12px [size]` `border:1px solid var(--color-control-border-alt) [alternative field border colour (story)]` `font:inherit [size]` | — |
| admin/administration.css:114 | `.user-detail-row input[aria-invalid=true]` | ui-field-control[aria-invalid] | — | `border-color:var(--color-danger-text) [X2]` `border-width:2px [X2]` | `border:2px solid var(--color-danger)` |
| admin/administration.css:131 | `.user-detail-hint` | ui-field-hint | — | `color:var(--color-text-secondary) [X3]` `font-size:var(--text-base) [size]` | — |
| admin/administration.css:137 | `.reset-link-field` | ui-field-control | `border-radius:var(--radius)` `color:var(--color-text)` `background:var(--color-surface)` | `width:100% [size]` `min-height:40px [size]` `padding:0 12px [size]` `border:1px solid var(--color-control-border-alt) [alternative field border colour (story)]` `font:inherit [size]` `font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace [X5]` `font-size:var(--text-base) [size]` | — |
| admin/administration.css:152 | `.projects-admin-status p` | ui-notice | `border-radius:var(--radius)` `background:var(--color-accent-soft)` `color:var(--color-accent-text-strong)` `font-weight:600` | `padding:8px 12px [size]` | — |
| admin/administration.css:189 | `.project-members-field` | ui-field | `display:flex` `flex-direction:column` | `align-items:flex-start [layout]` `gap:6px [layout]` `max-width:100% [size]` | — |
| admin/administration.css:191 | `.project-members-field select` | ui-field-control | `border-radius:var(--radius)` `color:var(--color-text)` `background:var(--color-surface)` | `width:min(480px,100%) [size]` `min-height:40px [size]` `padding:0 10px [size]` `border:1px solid var(--color-control-border-alt) [alternative field border colour (story)]` `font:inherit [size]` | — |
| admin/administration.css:193 | `.project-members-field select[aria-invalid=true]` | ui-field-control[aria-invalid] | — | `border-color:var(--color-danger-text) [X2]` `border-width:2px [X2]` | `border:2px solid var(--color-danger)` |
| admin/administration.css:194 | `.project-members-error` | ui-field-error | `font-weight:600` | `color:var(--color-danger-text) [X4]` | — |
| admin/administration.css:198 | `.project-members-roles input` | ui-choice | `accent-color:var(--color-accent)` | `width:18px [size]` `height:18px [size]` | — |
| admin/administration.css:175 | `.project-members-status p` | ui-notice | `border-radius:var(--radius)` `background:var(--color-accent-soft)` `color:var(--color-accent-text-strong)` `font-weight:600` | `padding:8px 12px [size]` | — |
| admin/activity.css:13 | `.activity-field` | ui-field | `display:flex` `flex-direction:column` | `align-items:flex-start [layout]` `gap:6px [layout]` `min-width:0 [size]` `max-width:100% [size]` | — |
| admin/activity.css:15 | `.activity-field select,.activity-field input` | ui-field-control | `border-radius:var(--radius)` `color:var(--color-text)` `background:var(--color-surface)` | `min-height:40px [size]` `padding:0 10px [size]` `border:1px solid var(--color-control-border-alt) [alternative field border colour (story)]` `font:inherit [size]` `max-width:100% [size]` | — |
| admin/activity.css:18 | `.activity-field input[aria-invalid=true]` | ui-field-control[aria-invalid] | — | `border-color:var(--color-danger-text) [X2]` `border-width:2px [X2]` | `border:2px solid var(--color-danger)` |
| admin/activity.css:19 | `.activity-note,.activity-hint` | ui-field-hint | — | `color:var(--color-text-secondary) [X3]` `font-size:var(--text-base) [size]` | — |
| admin/activity.css:21 | `.activity-error` | ui-field-error | `font-weight:600` | `color:var(--color-danger-text) [X4]` | — |
| admin/activity.css:48 | `.activity-more .users-button[aria-disabled=true]` | ui-button-busy-dim[aria-disabled] | `opacity:.6` `cursor:default` | — | — |
| admin/activity.css:41 | `.activity-mark` | ui-chip | `display:inline-flex` `align-items:center` `border-radius:var(--radius-pill)` `font-weight:700` | `gap:5px [layout]` `margin-top:4px [placement]` `min-height:24px [size]` `padding:1px 9px 1px 7px [size]` `font-size:var(--text-sm) [size]` `white-space:nowrap [layout]` | — |
| admin/activity.css:42 | `.activity-mark svg` | ui-chip svg | `flex:none` | — | — |
| admin/activity.css:30 | `.activity-status p` | ui-notice | `border-radius:var(--radius)` `background:var(--color-accent-soft)` `color:var(--color-accent-text-strong)` `font-weight:600` | `padding:8px 12px [size]` | — |
| admin/settings.css:15 | `.settings-field` | ui-field | `display:flex` `flex-direction:column` | `align-items:flex-start [layout]` `gap:6px [layout]` `min-width:0 [size]` `max-width:100% [size]` | — |
| admin/settings.css:17 | `.settings-hint` | ui-field-hint | — | `max-width:640px [size]` `color:var(--color-text-secondary) [X3]` `font-size:var(--text-base) [size]` | — |
| admin/settings.css:18 | `.settings-field input[type=text],.settings-field input[type=url],.settings-field input[type=password],.settings-field select` | ui-field-control | `border-radius:var(--radius)` `color:var(--color-text)` `background:var(--color-surface)` | `min-height:40px [size]` `padding:0 12px [size]` `border:1px solid var(--color-control-border-alt) [alternative field border colour (story)]` `font:inherit [size]` `max-width:100% [size]` | — |
| admin/settings.css:23 | `.settings-field input[aria-invalid=true]` | ui-field-control[aria-invalid] | — | `border-color:var(--color-danger-text) [X2]` `border-width:2px [X2]` | `border:2px solid var(--color-danger)` |
| admin/settings.css:26 | `.settings-check input[type=checkbox]` | ui-choice | `accent-color:var(--color-accent)` | `width:20px [size]` `height:20px [size]` | — |
| admin/settings.css:27 | `.settings-error` | ui-field-error | `font-weight:600` | `color:var(--color-danger-text) [X4]` `max-width:640px [size]` | — |
| admin/settings.css:35 | `.settings-actions .users-button[aria-disabled=true],.settings-status-area .users-button[aria-disabled=true]` | ui-button-busy-dim[aria-disabled] | `opacity:.6` `cursor:default` | — | — |
| admin/settings.css:37 | `.settings-status p` | ui-notice | `border-radius:var(--radius)` `background:var(--color-accent-soft)` `color:var(--color-accent-text-strong)` `font-weight:600` | `padding:8px 12px [size]` `overflow-wrap:anywhere [layout]` | — |
| projects/projects.css:8 | `.projects-button` | ui-button-primary | `display:inline-flex` `align-items:center` `justify-content:center` `border:0` `border-radius:var(--radius)` `background:var(--color-accent)` `color:var(--color-surface)` `font-weight:700` | `gap:8px [layout]` `min-height:40px [size]` `padding:0 18px [size]` `font-size:15px [size]` | `text-decoration:none` |
| projects/projects.css:9 | `.projects-button:hover` | ui-button-primary:hover | `background:var(--color-accent-hover)` | — | — |
| projects/projects.css:10 | `.projects-button.secondary` | ui-button-secondary | `border:1px solid var(--color-accent)` `background:var(--color-surface)` `color:var(--color-accent-text)` | — | `display:inline-flex` `align-items:center` `justify-content:center` `border-radius:var(--radius)` `font-weight:700` `text-decoration:none` |
| projects/projects.css:11 | `.projects-button.secondary:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |
| projects/projects.css:16 | `.projects-field` | ui-field | `display:flex` `flex-direction:column` | `gap:6px [layout]` | — |
| projects/projects.css:18 | `.projects-hint` | ui-field-hint | `color:var(--color-text-muted)` | `font-size:var(--text-base) [size]` | — |
| projects/projects.css:19 | `.projects-field input` | ui-field-control | `border:1px solid var(--color-control-border)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-text)` | `width:100% [size]` `max-width:520px [size]` `min-height:44px [size]` `padding:0 12px [size]` `font-size:16px [size]` | — |
| projects/projects.css:20 | `.projects-field input[aria-invalid=true]` | ui-field-control[aria-invalid] | `border:2px solid var(--color-danger)` | — | — |
| projects/projects.css:22 | `.projects-field-error` | ui-field-error | `font-weight:600` | `color:var(--color-danger-text) [X4]` `font-size:var(--text-base) [size]` | — |
| projects/projects.css:25 | `.projects-form-alert p` | ui-alert | `border:2px solid var(--color-danger)` `border-radius:var(--radius)` `background:var(--color-danger-soft)` `color:var(--color-danger-text)` `font-weight:600` | `padding:8px 12px [size]` `font-size:var(--text-base) [size]` | — |
| projects/projectsList.css:20 | `.projects-status p` | ui-notice | `border-radius:var(--radius)` `background:var(--color-accent-soft)` `color:var(--color-accent-text-strong)` `font-weight:600` | `padding:8px 12px [size]` | — |
| projects/project-page.css:19 | `.project-page-button` | ui-button-secondary | `display:inline-flex` `align-items:center` `justify-content:center` `border:1px solid var(--color-accent)` `border-radius:var(--radius)` `background:var(--color-surface)` `color:var(--color-accent-text)` `font-weight:700` | `min-height:40px [size]` `padding:0 18px [size]` `font-size:15px [size]` | `text-decoration:none` |
| projects/project-page.css:20 | `.project-page-button:hover` | ui-button-secondary:hover | `background:var(--color-accent-soft)` | — | — |

Rules inside `@media` blocks are not listed: they hold only sizes and layout (min-height, padding, width, `align-self`, `flex`, the narrow layouts' `display`) and stay as they are.

## 5. Residuals: look declarations that differ between copies (D-3)

These stay on the screen rule exactly as written, and are listed so that a reviewer can tell them from a missed move. None is size, placement or layout, and none is one of the two colours story 1.21 leaves to screens (a chip's status colours, the alternative field border colour). D-3 asks whether to keep them (no change) or unify them (a visible change).

| # | Where | Declaration kept | The shared class has | Why it differs |
|---|---|---|---|---|
| X1 | `account-menu.css` 43, `.signout-warning-cancel` (through the rule written for both warning buttons) | `font-weight:700` | quiet: `600` | the warning's two buttons share one weight |
| X2 | `administration.css` 114, 193; `activity.css` 18; `settings.css` 23 (invalid rules of the alternative-border fields) | `border-color:var(--color-danger-text);border-width:2px` | `2px solid var(--color-danger)` | the Administration fields mark an error in the darker red; D-3 (a) reads it as part of the alternative-border exception |
| X3 | `administration.css` 131 `.user-detail-hint`; `activity.css` 19 `.activity-note,.activity-hint`; `settings.css` 17 `.settings-hint` | `color:var(--color-text-secondary)` | `--color-text-muted` | Administration hints are a darker grey |
| X4 | `administration.css` 194 `.project-members-error`; `activity.css` 21 `.activity-error`; `settings.css` 27 `.settings-error`; `projects.css` 22 `.projects-field-error` | `color:var(--color-danger-text)` | `--color-danger` | as X2 |
| X5 | `administration.css` 137 `.reset-link-field` | the monospace `font-family` | — | the reset link is shown in monospace; there is no font token |
| X6 | `administration.css` 115–116 `.user-detail .users-button[aria-disabled=true]` and its `:hover` | `opacity:.55;cursor:not-allowed`; hover `background:var(--color-surface)` | busy-dim: `.6`, `default` | the user detail's own busy look (D-4) |
| X7 | `account-menu.css` 15 `.account-signout[aria-disabled=true]` | `cursor:progress` | — | one use |
| X8 | `account-menu.css` 3–6, 13–14, 17–19, 22–23 (`account-trigger`, `account-item`, `account-signout`) | their borders, backgrounds, colours, weights and hovers | — | the popover's items, left out with the popover (CA-62; D-7) |
| X9 | `settings.css` 40–41 `.settings-dialog` and its `::backdrop` | the whole look | — | D-10 |
| X10 | `activity.css` 25 `.activity-export .users-button:disabled` | `opacity:.6;cursor:default` | — | the one button that dims on `:disabled`; the shared dim acts on `aria-disabled` only (D-4) |

## 6. Focus rules (D-8, D-9)

All 68 focus rules of the 13 stylesheets are deleted, apart from the listed exception, which is rewritten. Each element they drew a ring on gets the class that draws the same ring. A button gets its ring from `ui-button`, a text field or select from `ui-field-control`; nothing more is added for them.

**List A: the 2 px ring at 2 px (`ui-focus-ring`)**, on focusable elements that are neither buttons nor field controls:
- links: Administration's navigation (`AdministrationPage.jsx` 362, 364, 369, 372); the tables' links (`UsersTable.jsx` 82, `ProjectMembers.jsx` 665, `ProjectsAdmin.jsx` 305); back links (`UserDetail.jsx` 796, `ProjectMembers.jsx` 509, 616); `ProjectMembers.jsx` 625; the projects list (`ProjectsPage.jsx` 269); `ProjectPage.jsx` 159 (`project-page-link`); set-up's finished link (`SetupPage.jsx` 68); the recovery page's sign-in link inside its alert (`RecoverPage.jsx` 48);
- the scrolling tables (`users-scroll`: `UsersTable.jsx` 73, `UnusedLinks.jsx` 33, `ProjectMembers.jsx` 649, `ProjectsAdmin.jsx` 296, `ActivityPage.jsx` 539);
- the radio buttons and the checkbox (`InvitePanel.jsx` 62, 236; `SettingsPage.jsx` 620), with `ui-choice`;
- the seven alerts hidden while empty (through `Message`): they show 2 px at 2 px today, from the page-wide rules (`signin.css` 25 and 48, `setup.css` 15, `account.css` 81, `invitation.css` 36 and 89), not 4 px.

**List B: the 4 px ring at 4 px, hidden after a mouse click (`ui-focus-target`)**, on every element the app focuses that a 4 px rule styles today:
- headings: sign-in's `h1` (`SignInPage.jsx` `Shell`), the session-ended dialog's `h2` (`main.jsx` 360) and the sign-in headings drawn inside it (`SignInPage.jsx` `SecondHeading`, `SignInUnknown` 113), the two-step-required dialog's `h2` (`TwoStepRequiredDialog.jsx` 243), `TwoStepOffer.jsx` `Heading` (18), `TwoStepSetup.jsx` `Heading` (30, `two-step-heading`), My account's `h2` (1008) and section `h3`s (202, 347, 449, 990), set-up's `h1`s (`SetupPage.jsx` 61, 77, 88 and the form's), the invitation, recovery and reset pages' `h1`s (`InvitationPage.jsx` 68, 81, 97 and the form's; `RecoverPage.jsx` 62, 94, 107; `ResetPasswordPage.jsx` 56, 66, 82 and the form's), the invite result `h3` (`InvitePanel.jsx` 281), Administration's section `h2`s (`AdministrationPage.jsx` 409, `ProjectMembers.jsx` 507, 617, `ProjectsAdmin.jsx` 265, `SettingsPage.jsx` 498 and the Users and Activity sections'), the members' `h3`s (`ProjectMembers.jsx` 629, 633) and step `h4` (`ProjectMembers.jsx` 714), the user detail's `h2` (`UserDetail.jsx` 829) and step `h4` (`UserDetail.jsx` 119), Settings' group `h3`s (`SettingsPage.jsx` 546, 582, 642), the projects list's `h1` (`ProjectsPage.jsx` 291), the project page's `h1` (`ProjectPage.jsx` 157);
- status lines and notes: `MyAccount.jsx` 84, `UnusedLinks.jsx` 29, `UserDetail.jsx` 841 and its `Line` alert (108), `ProjectsAdmin.jsx` 284, `ProjectMembers.jsx` 479 and 491, `ActivityPage.jsx` 478;
- the invite panel's projects fieldset (`InvitePanel.jsx` 40);
- the sign-out warning's heading (`AccountMenu.jsx` 38), with the exception below.

The build checks these lists against the base capture: every element that the forced-`:focus-visible` capture shows with an outline must carry `ui-button`, `ui-field-control`, `ui-focus-ring` or `ui-focus-target` afterwards, apart from D-8's three and the exception; an element found that is in neither list is Ask First.

**The listed exception (CA-62, D-9).** The sign-out warning's heading shows a 3 px offset in the account menu today (`account-menu.css` 39–40), and 4 px inside the session-ended and two-step-required dialogs, where `.signin-dialog h3:focus-visible` and `.two-step-modal h3:focus-visible` (0,2,1) outrank it. After the story it carries `ui-focus-target`, and `account-menu.css` keeps one focus rule, scoped to where 3 px shows today: `.account-panel .signout-warning-heading:focus-visible{outline-offset:3px}` (D-9 (a)). The build confirms from the base capture every place the heading appears and its offset there, and Asks First if a place shows 3 px outside `.account-panel`.

**Three elements whose ring today is not an Epic 1 ring** (D-8): the user detail's membership links (`UserDetail.jsx` 140: the prototype's 3 px `#53b5a8` ring at 3 px, from `styles.css` 10), the members page's role radio buttons (`ProjectMembers.jsx` 600: the same prototype ring), and the reset page's "Done" paragraph (`ResetPasswordPage.jsx` 94, focused by the app: the browser's own ring). Under D-8 (a) they get no focus class and keep those rings (the radio buttons take `ui-choice` only); under (b) they get list A's or list B's class.

## 7. Left out (D-7)

Given no shared look by this story; their rules stay as they are:
- the account menu's popover (`account-panel`) and its items' look (X8), and the pending-changes bar (`pending-notice`), each the only one of its kind (CA-62); their buttons get `ui-button` and, for the bar and the warning, their variants;
- tables, page layouts, headers, navigation and lists (CA-62);
- the grey information boxes (`two-step-notice`, `invitation-notice`), the warning notes (`settings-note`, `projects-notice`), Settings' teal key notice (`settings-notice`), the white section boxes (`user-detail-section`, `settings-group`, `projects-form`, the Activity filters' `fieldset`, `users-scroll`, `projects-list`), the reset link panel and the user detail's steps (`reset-link-panel`, `user-detail-step`), the copy status lines and the failure blocks (`users-failure`, `projects-failure`, `project-page-failure`): not in CA-62's approved list and not added by the Settings recount (D-7);
- field labels (CA-62 lists control, hint and error only);
- the load-failure page's inline-styled Reload button (`main.jsx` 385): drawn without any stylesheet, because it shows when a page's code or styles failed to load;
- the Settings Remove key dialog's look and mechanics (D-10);
- the prototype's `.button`, `.primary`, `.secondary`, `.danger`, `.field-hint`, its focus rule and its screens (story criterion).
