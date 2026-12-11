---
title: "Sprint change proposal: shared classes and components for the app's screens"
date: 2026-12-11
workflow: BMAD Correct Course (bmad-correct-course), batch mode, run without stopping for answers
status: proposed, awaiting Kevin's approval; four of its choices carry Kevin's rulings of 2026-12-11 (section 8), the rest are open; nothing in it is applied
inputs: "PRD 1.2 with amendments 1.3 and 1.4; UX 0.6; architecture 3.3; epics draft 0.7 (176 stories); sprint-status.yaml; the sprint change proposal on theme tokens (2026-12-10, finding F2); site-studio at origin/develop da87d8e"
---

# Sprint change proposal: shared classes and components for the app's screens

This proposal changes plans only, and only once Kevin approves it. Until then no planning document other than this file has been changed. No file under `site-studio/` is changed by it at any point.

**Story numbers.** Numbers in prose are the published numbers in `epics.md`. Inside the epics parts, stories carry their part ids, so the quoted edits in section 6 use those:

| Published | Part id | Story |
|---|---|---|
| 1.15 | 1.10a | Settings |
| 1.16 to 1.19 | 1.10b to 1.10e | Two-step for everyone, email, SMTP, tokens |
| 1.20 | 1.10f | Theme tokens |
| **1.21** | **1.10g** | **The new story** |
| 3.1 | 3.1a | Project frame |
| 3.3 | 3.2 | Status language |
| 3.4 | 3.3 | Readable text, contrast, targets and focus |
| 3.5 | 3.4 | Plan workspace |
| 3.6 | 3.5 | Equipment page |
| 3.7 | 3.6 | Device inspector |

## 1. Issue summary

**Trigger.** On 2026-12-11 Kevin asked, through the orchestrator session: "Add the shared component classes to the plan". This is finding F2 of the [sprint change proposal on theme tokens](sprint-change-proposal-2026-12-10-theme-tokens.md) (section 3.3): one set of classes for buttons, fields, chips, panels and dialogs, and one `:focus-visible` rule.

**Kevin's two rules for shared parts**, in his words:

> "Share stable behavior, not specific business rules. Keep shared components focused on generic mechanics (like focus management, layout, or core utilities) and let individual pages pass in specific business logic or content."

> "Keep shared components stateless. Pass data in via parameters/props rather than storing mutable state inside the shared class itself."

**Kevin's rulings of 2026-12-11.** Each was made while this proposal was being written, and each settles one question:

| # | Question | Kevin's ruling |
|---|---|---|
| R1 | Scope: CSS classes only, or classes plus shared components? | "Go with classes plus stateless components": CSS classes, plus a small set of shared stateless UI components that own generic mechanics and take content, handlers and state from the page. CSS classes only was the alternative considered (section 5.1). |
| R2 | What "stateless" means | "Stateless" means no business or page data, not no state at all. The page owns open or closed, field values, error text and anything else it could need to know or change. A shared component may hold only state that is generic mechanics and of no interest to the page, such as which element had focus before a dialog opened, or a focus trap's bookkeeping. |
| R3 | What gets shared | Share only what already repeats. A component or class is included only where several Epic 1 screens write the same thing today. Nothing is designed ahead of need, and options are added only for a use that exists. |
| R4 | Placement | "Go with its own story right after 1.20": its own story in Epic 1, built right after story 1.20 and before story 1.16. Inside Epic 3's component work was the alternative considered. |

None of these rulings approves the proposal. Still open, with Claude's recommendations:
- which classes and components make the list (sections 5.2 to 5.4);
- how the rules are checked (section 5.9);
- the remaining details in section 8.

**Kind of change.** It is an engineering requirement from the product owner. It is not a product requirement and adds no feature. It continues the theme-tokens change: tokens give every screen the same values, and shared classes and components give every screen the same controls and the same mechanics.

## 2. The facts, measured at `origin/develop` (`da87d8e`)

The facts cover the same 12 Epic 1 stylesheets as the theme-tokens proposal (section 2.1 there), and the 23 Epic 1 component files: `src/admin`, `src/account`, `src/projects` and `AccountMenu.jsx`. Where noted, `main.jsx` is included, because it holds the session-ended sign-in dialog.

Two things are not in these figures:
- Story 1.15 has not merged, so its Settings page is not here.
- Story 1.20 is not built, so the stylesheets still hold colour literals.

Counts ignore comments.

### 2.1 Rules, by the kind of thing they style

Rules were sorted by the class names in their selectors: `*-button`, `*-secondary`, `*-cancel` and the like count as buttons; `*-field`, `input` and `select` count as fields; and so on. The sort is by name, so it is approximate. Each rule is counted once, under the first kind that matches.

| Kind | Rules | Bytes of rule text | Distinct bodies | Stylesheets |
|---|---:|---:|---:|---:|
| Buttons | 117 | 9,972 | 69 | 11 |
| Panels, cards, sections, notices | 66 | 6,337 | 54 | 7 |
| Fields (label, input, select, radio) | 51 | 4,730 | 27 | 7 |
| Chips and status marks | 51 | 4,259 | 27 | 5 |
| Dialogs and backdrops | 43 | 4,176 | 34 | 5 |
| Field messages and alerts | 48 | 4,049 | 17 | 10 |
| Tables | 22 | 1,670 | 17 | 2 |
| Everything else (page layout, headers, lists, text) | 175 | 12,468 | 127 | 10 |
| **All** | **573** | **47,661** | | **12** |

### 2.2 How alike the controls look

The controls share their look but not their size. Every screen writes its own copy:

| Control | What every copy shares | What differs between screens |
|---|---|---|
| Primary button (`users-button`, `projects-button`, `two-step-button`, `invite-button`, `invitation-button`, `signin-button`, `setup-button`, `pending-notice-review`) | Teal fill, white text, no border, radius 8 px (6 px in the compact ones), weight 700, inline-flex centred, darker teal on hover, `cursor: progress` while busy | Height 32, 40, 44, 46 or 48 px; side padding 14, 18, 20 or 22 px; type 13, 15 or 16 px |
| Secondary button (`.users-button.secondary`, `projects-button secondary`, `two-step-secondary`, `invite-secondary`, `pending-notice-discard`) | White, 1 px teal border, dark-teal text, pale teal on hover (9 hover selectors share one body) | Height 32, 40 or 44 px |
| Quiet button (`my-account-close`, `invite-close`, `signout-warning-cancel`) | White, 1 px grey border, dark text, weight 600 | Height 32, 36 or 44 px |
| Danger button (`signout-warning-confirm`, `invitation-retry`) | Red | One filled, one outlined |
| Text field (`signin-field`, `setup-field`, `invite-field`, `invitation-field`, `two-step-field`, `projects-field`, `user-detail-row`, `reset-link-field`, `activity-field`, `project-members-field`) | White, radius 8 px, dark text, red 2 px border when invalid | Height 40, 44 or 46 px; border `#6f7c77` or `#6b7671`; side padding 10, 12 or 14 px; type 16 px or inherited |
| Chip (`users-chip`, `account-chip`, `two-step-chip`, `activity-mark`) | Pill shape (radius 999 px), inline-flex, weight 700, icon not shrinking | Height 24 or 28 px; type 13 or 14 px; padding in four variants; colours per status |
| Status message panel (`projects-admin-status p`, `project-members-status p`, `activity-status p`, `projects-status p`) | One body, written in four selectors | Nothing |
| Error box (`signin-alert`, `setup-alert`, `invite-alert`, `invitation-alert`, `two-step-alert`, `projects-form-alert p`) | Red 2 px border, pale red background, dark red text, weight 600, radius 8 px | Padding and type in one of the six |
| Dialog (`signin-dialog`, `two-step-modal`) and backdrop | Same backdrop, same card: white, radius 12 px, border, shadow, padding 28/28/24 px, gap 18 px | Maximum width 480 or 520 px |

### 2.3 Focus styles

- 64 or 65 rules in the Epic 1 stylesheets style focus, depending on how compound rules are split. They have 5 distinct bodies.
- The ring `outline: 2px solid #007e73` is written out 43 times:
  - 25 times with a 2 px offset, for controls, links and one scroll region (`.users-scroll`);
  - 18 times with a 4 px offset, for the headings, status messages and alerts the app moves focus to.
  - Three more use the `--teal` variable. One of these, the account menu's `.signout-warning-heading`, uses a **3 px** offset, a third value.
- 19 rules set `outline: none` on `:focus` for those headings, status messages and alerts. Each is paired with a `:focus-visible` rule in the same file that draws the ring, so the ring is hidden after a mouse click and shown for keyboard users. Every element the app focuses follows this pattern; none goes without a ring.
- The prototype's `styles.css`, loaded on every page, has its own global rule: `button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid #53b5a8; outline-offset: 3px }`. Its specificity is one pseudo-class plus one element, (0,1,1). A shared rule needs a class plus the pseudo-class, (0,2,0), to win over it (section 5.6).

### 2.4 Markup

| | Count |
|---|---:|
| Epic 1 component files | 23 |
| `className=` attributes in them | 498 |
| `<button>` | 94 |
| `<input>` | 29 |
| `<select>` | 3 |
| `<dialog>` | 1 (the two-step-required dialog; the others use `role="dialog"`) |

- The browser tests in `site-studio/browser-tests/` find elements by 53 distinct class names, 264 times. `account-trigger` alone is used 59 times, `my-account-panel` about 30, `projects-list` 14 and `activity-mark` 6.
- The components themselves find elements by class in two places: `.account-trigger` and `.projects-list a[href=…]`.
- So removing or renaming the screens' classes would break tests and code. Adding classes breaks neither.

### 2.5 Names already taken

- The prototype's `styles.css` already defines `.button`, `.button.primary`, `.button.secondary`, `.button.danger` and `.field-hint`, with different looks (36 px buttons, 10 px hint text).
- Epic 1 uses `.secondary` as a modifier (`.users-button.secondary`) and `.notice` (`.user-detail-line.notice`).
- So plain names such as `.button` or `.chip` would collide with the prototype's styles on any element that carried both.
- No class under `site-studio/src` starts with `ui-`.

### 2.6 Mechanics the Epic 1 components repeat

These counts are what ruling R3 asks for. The table says how many Epic 1 screens write the same mechanics today. The 23 component files and `main.jsx` were searched.

| Mechanic | Where it repeats today | Count |
|---|---|---:|
| **A labelled field**: a label, an input with `aria-invalid` when in error, `aria-describedby` joining the error and hint ids, and the hint and error lines | A local `Field` component is defined three times, nearly identically: `SignInPage.jsx:53`, `SetupPage.jsx:12` and `InvitationPage.jsx:106`. A local `FieldError` is defined twice (`MyAccount.jsx`, `TwoStepSetup.jsx`). The same wiring is written inline elsewhere. | 3 + 2 definitions; `aria-describedby` 33 times and `aria-invalid` 21 times in 12 files |
| **A modal dialog's keyboard mechanics**: a list of focusable elements, Tab and Shift+Tab kept inside, Escape handed to the dialog, focus returned on close, a layer opened in `modalLayer.js` | Four copies: the invite panel (`InvitePanel.jsx:23`, `:340` to `:363`), My account (`MyAccount.jsx:37`, `:868` to `:926`), the two-step-required dialog (`TwoStepRequiredDialog.jsx:25`, `:65` to `:106`) and the session-ended sign-in dialog (`main.jsx:219`, `:243` to `:293`). The `FOCUSABLE` list is written four times, in two versions: two of them leave out `select` and `textarea`. | 4 copies |
| **Focus on a heading when a view appears** | A hook `useFocusOnMount` is defined three times, identically: `SetupPage.jsx:51`, `InvitationPage.jsx` and `ResetPasswordPage.jsx`. | 3 definitions |
| **Page title and body class while a page is shown**, restored on leaving | A hook `useDocumentTitle` is defined four times: `SignInPage.jsx:40`, `InvitationPage.jsx:26`, `RecoverPage.jsx:22` and `ResetPasswordPage.jsx`. Each sets `document.title` and a class on `<body>`, and puts both back. | 4 definitions |
| **The brand-and-card page frame** of the pages outside a project | A local `Frame` is defined five times. Three are identical: `InvitationPage.jsx:47`, `RecoverPage.jsx:34` and `ResetPasswordPage.jsx:43`. Set-up (`SetupPage.jsx:36`) has the same shape with its own classes. Sign-in (`SignInPage.jsx:67`) has a side panel and differs. | 4 alike, 1 different |
| **A message the app can focus**: an element with `role="alert"` or `role="status"`, `tabIndex={-1}`, and an `-empty` class that hides it while it has no text | `role="alert"` 26 times in 19 files; `role="status"` 25 times in 15 files; `tabIndex={-1}` 53 times in 20 files. The hidden-when-empty alert (`signin-alert-empty`, `setup-alert-empty`, `invite-alert-empty`, `invitation-alert-empty`, `two-step-alert-empty`) appears in five screens. | 5 screens with the same alert; dozens of focusable messages |
| **A busy button**: `aria-disabled` while a request runs, and the click ignored | `aria-disabled` 41 times in 17 files | 17 files |
| **Copy to the clipboard**, then report success or failure | `copyLink` in `InvitePanel.jsx` and `ResetLinkPanel.jsx`; the clipboard is also used in `TwoStepSetup.jsx` | 3 files |
| A status chip | `StateChip` in `MyAccount.jsx` and `UsersTable.jsx` | 2 |
| Sign-out confirmation when there are unsaved changes | `confirmSignOut` in `AccountMenu.jsx`, `SignInPage.jsx` and `TwoStepRequiredDialog.jsx` | 3 |
| Password rule icons | `RuleIcon` in `InvitationPage.jsx`, `MyAccount.jsx` and `NewPasswordForm.jsx` | 3 |
| Retrying a failed load | A function named `retry` in 11 files | 11 |
| A popover menu: open and closed, closing on an outside click, `aria-expanded` | `AccountMenu.jsx` only | 1 |

**Already shared.**
- `modalLayer.js` (91 lines) is imported by three files. It keeps the stack of open dialogs at module level, so that only the top dialog handles keys. It also makes the rest of the page inert while an isolating dialog is open.
- `NewPasswordForm.jsx` is used by two pages.
- `TwoStepSetup.jsx` exports `Alert`, `CodeField`, `PasswordField` and `Heading`, which `MyAccount.jsx` imports. These are the first shared field and message parts, and the shared `Field` and `Message` take them over.
- `BrandMark.jsx` is used by eight files.

## 3. Size and speed, answered plainly

### 3.1 Measured: merging the CSS rules that are already identical

All 573 Epic 1 rules were written out one after another. Each body that appears more than once was then kept once, with the selectors that share it joined into one list. This saving needs no decision, because it changes nothing a user sees:

| | Raw bytes | Gzip (level 9, one stream) |
|---|---:|---:|
| As written | 49,635 | 6,977 |
| Identical bodies merged | 39,797 | 6,624 |
| **Saving** | **9,838 (20%)** | **353 (5%)** |

Gzip already removes most of the repetition, so the saving in transfer is about a third of a kilobyte. That is far less than F2's estimate of 1 to 2 KB.

### 3.2 Estimated: the shared classes

This was **estimated, not measured**:
- The Epic 1 stylesheets lose an estimated 20 to 30% of their raw bytes, roughly 10 to 14 KB in all. Sizes stay on the screens' classes (section 5.2), which limits the saving.
- The new `components.css` adds an estimated 3 to 5 KB raw, about 1 KB compressed.
- Net, the Epic 1 CSS shrinks by an estimated 6 to 10 KB raw. Compressed, the net is about zero: the classes take out an estimated 0.5 to 1 KB, and `components.css` adds about 1 KB. Merging only identical bodies saved 0.35 KB (section 3.1). The compressed net could be slightly worse.

### 3.3 Estimated: the shared components

This was **estimated, not measured**. The components of section 5.3 replace the following, an estimated 250 to 400 lines of JavaScript, or 8 to 15 KB of source:
- 3 `Field` and 2 `FieldError` definitions;
- 4 copies of the dialog's keyboard mechanics;
- 3 `useFocusOnMount` and 4 `useDocumentTitle` definitions;
- 4 `Frame` definitions;
- the copy-link functions.

After minifying and compression, that is perhaps 1 to 3 KB less in the Epic 1 page chunks and in the main script. That is under 1% of the 323 KB compressed main script.

### 3.4 Where the bytes move, and the answer

- Most Epic 1 stylesheets and components load only with their own page, such as Administration, invitation, account, set-up and projects. These lazy chunks shrink.
- Three Epic 1 stylesheets already load on every page: `signin.css` and `resetNotice.css` (imported by `main.jsx`) and `account-menu.css` (through `App.jsx`). These shrink too.
- `components.css` and the shared components join the files every page loads. The render-blocking CSS gains `components.css` and loses the shared declarations of those three stylesheets. The net was not measured, and is estimated within a few hundred bytes compressed either way.

**Answer.** Shared classes and components do not make the app measurably smaller or faster: the change is within a few kilobytes either way. Their value is consistency and correctness:
- There is one place to change a button.
- There is one dialog whose focus trap is right, rather than four copies whose focusable lists already differ.
- New screens match the old ones without copying code.

The change that would make the app faster is still F1 of the theme-tokens proposal: loading the map workspace only when a project opens.

## 4. Impact analysis (checklist results)

| Checklist item | Result |
|---|---|
| 1.1 Triggering story | None. A request from the product owner, following finding F2, with his two rules and four rulings (section 1). |
| 1.2 Core problem | Every Epic 1 screen restyles its own buttons, fields, chips, panels and dialogs and rewrites the same mechanics: field wiring, dialog focus trap, page title and frame. Each new screen copies one of them, and the copies already differ (two versions of the focusable list; sizes, borders and focus offsets). |
| 1.3 Evidence | Section 2. |
| 2.1 Current epic | Epic 1 is in progress: stories 1.1 to 1.14 are done. Stories 1.15 to 1.20 are in backlog in `sprint-status.yaml`, and story 1.15's build is under way on its own branch. The new story is published 1.21 (part 1.10g), the next free number at the end of Epic 1. It is built right after story 1.20 (ruling R4). |
| 2.2 Epic-level changes | One story added to Epic 1. No story removed or renumbered. |
| 2.3 Later epics | Epic 3 follows the same two rules. Story 3.3 (status language) takes its chip's look from `ui-chip`, and it alone owns which statuses exist and what they mean. Story 3.4 makes its focus, label and error-naming fixes through the shared focus rule and `Field`, and gives each control one size. Stories 3.1 and 3.5 to 3.7 use the shared parts and add a shared part only on a second use. Notes change in those six stories; no criterion moves. |
| 2.4 Epics invalidated or new | None invalidated. No new epic. |
| 2.5 Order | Story 1.15, then 1.20, then 1.21, then 1.16 to 1.19 (section 5.1). |
| 3.1 PRD | No change. No functional requirement is affected. NFR-3 (accessibility) is served by the one focus rule and the one dialog. |
| 3.2 Architecture | Version 3.4: decision K26, two lines in the code layout (`theme/components.css` and `ui/`) and one rule for implementers. |
| 3.3 UX | Section 11 gains a row for the shared classes and components. Section 10 is unchanged. |
| 3.4 Other artifacts | `sprint-status.yaml` gains one story, regenerated by `bmad-sprint-planning`. `site-studio/AGENTS.md` gains rule 17 when the story is built, not now. Kevin approves the Jira item for the story. |
| 4.1 Direct adjustment | Viable: one story, after story 1.20. |
| 4.2 Rollback | Not relevant. |
| 4.3 MVP review | Not affected. |
| 4.4 Path | Direct adjustment. |

## 5. The approach

### 5.1 Scope and placement (Kevin's rulings R1 and R4)

**Scope (R1): CSS classes plus a small set of stateless shared components.**

The alternative considered was (a), CSS classes only:
- **For:** markup gains only class names, so it carries less risk, and the proof of no change is simpler.
- **Against:** the four copies of the dialog focus trap, the three `Field` components and the four title hooks would stay. The four trap copies already disagree on what can be focused. The first new screen of stories 1.16 to 1.19 would copy one of them again.

**Placement (R4): its own story in Epic 1, published 1.21 (part 1.10g).**
- It is built right after story 1.20 and before story 1.16.
- It depends on story 1.20, because the shared classes take every value from the tokens.
- Through story 1.20, it also depends on story 1.15 having merged, so that the Settings page's styles and markup are included.
- It blocks nothing, but stories 1.16 to 1.19 should be built after it, so that their screens start on the shared parts. If one of them is started before story 1.21 merges, the two touch the same files, and the orchestrator runs them one after the other.

Alternatives considered:
- **Inside Epic 3's component work.** Epic 3 starts after the 20 stories of Epic 2, so many more screens would copy first. A no-change refactor mixed with Epic 3's deliberate size and contrast changes is hard to verify.
- **Folded into story 1.20.** That would cost story 1.20 its exact static proof, because the markup would change.
- **A rule only, converting each screen when a story next touches it.** That leaves two ways of doing everything for a long time.

**How it relates to standing rule 16.**
- Rule 16 binds values: colours, shadows, radii, sizes and layers come from tokens.
- Rule 17 (section 5.9) binds parts: a button is a `ui-button`, and a field is a `Field`.
- The two rules do not overlap. `components.css` obeys rule 16, so the token test of story 1.20 covers it unchanged.

### 5.2 The shared classes

One stylesheet, `site-studio/src/theme/components.css`, sits beside `tokens.css`. Every class starts with `ui-` (section 2.5).

Each class carries what every copy shares (section 2.2):
- colour, border, radius, weight and alignment;
- the hover, busy and disabled states;
- the focus ring.

**The shared classes set no size.** Height, side padding, type size and width stay on the screen's own class, as today, for two reasons:
- The sizes differ between screens, so any default would be overridden on most screens anyway.
- Story 1.20 gives the target tokens to roles: `--target-field` (44 px) is the field-shell target, `--target-desktop` (32 px) the desktop minimum and `--target-dense` (24 px) the dense table actions. No token names "a 40 to 48 px desktop button", and rule 16 forbids taking a token whose value only happens to match.

Story 3.4 gives each class one size from the target tokens and deletes the screens' size rules.

One exception: where every copy has the same spacing today, the shared class carries it. This applies to the dialog's padding (28/28/24 px) and gap (18 px). Spacing has no tokens (CA-59), so the values stay as written. The narrow-screen overrides in `signin.css` and `twoStepRequired.css` still win, because those stylesheets load after `components.css`.

| Class | Takes over the shared part of | Screens that repeat it today |
|---|---|---:|
| `ui-button` with `-primary`, `-secondary`, `-quiet`, `-danger`, `-danger-outline`, `-link` | The primary, secondary, quiet, danger and link-style buttons of section 2.2 | 8 primary, 5 secondary, 3 quiet; danger and link each have one or two, kept because they are variants of a repeated base |
| `ui-field`, `ui-field-control`, `ui-field-hint`, `ui-field-error` | The ten field families and their hint and error lines. Fields drawn with the alternative border colour (Activity, user detail, reset link, members) keep it on their screen class. | 10 |
| `ui-chip` | The pill shape only. Each chip's colours stay on its screen class: they are status colours, and story 3.3 owns them. | 4 |
| `ui-panel`, `ui-panel-raised` | White card, 1 px border, 14 px radius (`setup-card`, `invitation-card`); `-raised` adds the shadow (`my-account-panel`, `invite-panel`) | 2 + 2 |
| `ui-notice` | The pale teal status message written in four selectors | 4 |
| `ui-alert` | The red-bordered error box | 6 |
| `ui-dialog`, `ui-dialog-backdrop` | `signin-dialog`, `two-step-modal` and their backdrops; each keeps its maximum width | 2 |

Under ruling R3, these are left out:
- Tables, which the "Data table" component of UX section 11 designs in a later epic; there are only two tables today and they differ.
- Page layouts, headers, navigation and lists.
- The account menu's popover (`account-panel`, radius 10 px) and the pending-changes bar (`pending-notice`). Each is the only one of its kind. Their buttons do gain the shared button classes, because they match the compact buttons except in size.

### 5.3 The shared components (recommended list, from the counts in section 2.6)

They live in a new folder, `site-studio/src/ui/`. Each one renders the same elements, attributes and classes as the screens render today, and takes the screen's own class names from the page. Each one is included because several screens write the same thing today (R3), and the table says what it holds and what the page passes in (R2).

| Component | Replaces | Count today | What the page passes in | What the component holds |
|---|---|---:|---|---|
| `Field` | The local `Field` and `FieldError` components and the inline label, input, hint and error wiring | 3 + 2 definitions, 12 files | `id`, label, value and change handler (or any input attributes), error text, hint text, a ref to the input, extra described-by ids, the screen's class names | Nothing. The error and hint ids are made from the `id` the page passes. |
| `DialogShell` | The four copies of the dialog's keyboard mechanics | 4 | Whether it is open (the page renders it or not); `onRequestClose`, called on Escape, with the page deciding whether to close; whether it isolates the page (`isolate`); `onResume`; the labelling id; the element to focus first; the content; the screen's class names | Mechanics only: the element that had focus before it opened (to return focus on close), its layer in `modalLayer.js`, and the trap's list of focusable elements, read when Tab is pressed |
| `useFocusOnMount` | The three identical hooks | 3 | Nothing: the page puts the returned ref on its heading | A ref |
| `usePageTitle(title, bodyClass)` | The four `useDocumentTitle` hooks | 4 | The title and the body class | The title it replaced, to put back on leaving |
| `CardPage` | The brand-and-card `Frame` of invitation, recovery, password reset and set-up | 4 (sign-in differs and keeps its own) | The content and the screen's three class names | Nothing |
| `Message` | The focusable alert or status line that is hidden while empty | 5 screens with the same alert; `role="alert"` in 19 files | Kind (`alert` or `status`), text, a ref for the page to focus it, the screen's class names | Nothing |
| `Button` | The busy-button pattern | 17 files | Variant, `busy`, `disabled`, the click handler, the content, the screen's class names | Nothing. While `busy` is true it sets `aria-disabled` and does not call the handler. |
| `copyText(text)`, a function | The copy-link functions | 3 files | The text | Nothing. It returns whether the copy worked; the page shows "Copied" or the failure in its own words. |

The components set no visual style beyond the `ui-` classes they add. Everything else comes from the screen's classes passed in. A component gains an option only when a screen today needs it, as ruling R3 requires.

### 5.4 Candidates left out, and why

| Candidate | Count | Why it is left out |
|---|---:|---|
| A status chip component (`StateChip`) | 2 | Story 3.3 alone owns which statuses exist and what they mean. Story 1.21 must not build the status component ahead of it, so chips get only the `ui-chip` shape class. |
| A panel component | 4 | A panel has no mechanics; the class is enough. |
| Sign-out confirmation (`confirmSignOut`) | 3 | Business behaviour: whether unsaved changes block sign-out, and what is said. Rule 1 keeps it out of shared UI. |
| Password rule icons (`RuleIcon`) | 3 | They belong to the password rules (`invitationRules.js`), which are business rules. If they are shared, it is with the password form, not as generic UI. |
| Retry after a failed load (`retry`) | 11 | Each retry reloads its own page's data: business, not mechanics. |
| A popover menu (open, outside click, `aria-expanded`) | 1 | Only the account menu has one. It is shared on a second use. |
| Focus moved after an action (`activeElement`, `focus()`) | 9 and 22 files | Where focus goes after an action is the page's decision. Only the dialog's return of focus, which is the same everywhere, is shared. |
| Tables | 2 | They differ; the "Data table" component is designed later. |
| Tabs, tree, tool menu | 0 | These do not exist in Epic 1. Epic 3 introduces them and shares them only on a second use. |

### 5.5 Where "stateless" is drawn (Kevin's ruling R2)

**The rule.** A shared component holds no business or page data. The page owns open or closed, field values, error and hint text, busy and disabled, and anything else it could need to know or change. A shared component may hold only state that is generic mechanics and of no interest to the page.

**The cases that look as if they need state:**
- **A dialog that is open or closed.** The page decides by rendering `DialogShell` or not. The shell never closes itself. On Escape it calls `onRequestClose`, and the page closes it or not; for example, a page may refuse while a request is running. What the shell holds:
  - the element that had focus before it opened, which is mechanics: the page never needs it, and the shell returns focus to it on close;
  - its layer handle;
  - the focusable list, read afresh when Tab is pressed.
- **The dialog stack in `modalLayer.js`.** This is module-level state: the list of open dialogs, and which parts of the page were made inert. It is mechanics of no interest to any page, so ruling R2 allows it. It stays as it is, and `DialogShell` uses it.
- **A busy button.** The page holds `busy` and passes it in. The button holds nothing; it only refuses the click while `busy` is true.
- **A field.** The page holds the value, the error and the hint. The field holds nothing, not even its own ids.
- **The account menu's open or closed state** is left out (section 5.4). When a second popover makes it shared, the page will own open or closed, and the component will hold only the outside-click listener.
- **A focus trap's bookkeeping**, such as which element is first and which is last, is computed when Tab is pressed and kept nowhere.

**Where a strict reading would cost more than it gains.** If "stateless" meant no state at all, the page would have to remember the element to return focus to and pass it back to the shell. That would add the same three lines to all four dialogs, which is exactly the repetition this story removes. Ruling R2 already settles this in favour of the shell holding it, so it is not a choice. No other case was found where the line is unclear.

### 5.6 The one focus rule

All of the focus styling of the converted screens moves into `components.css`, and its selectors use classes only. This does three things:
- A screen rule can never outrank the shared one, because no screen rule about focus remains.
- Dialogs and the account menu, which sit outside the screens' root elements, are covered without scoping.
- Each selector has a specificity of at least (0,2,0), which beats the prototype's global rule (0,1,1) without `!important`.

There are three parts, reproducing today's 64 or 65 focus rules exactly:

1. **The control ring.** It uses story 1.20's `--focus-ring` and `--focus-offset` (2 px) tokens, on `.ui-button`, `.ui-field-control` and a new class `ui-focus-ring` (all with `:focus-visible`). `ui-focus-ring` is added to every other element that shows a 2 px ring today: links such as `.user-detail-back a`, the radio and checkbox inputs, and the scrolling user table `.users-scroll`.
2. **The focus-target ring.** It uses `--focus-offset-wide` (4 px), on a new class `ui-focus-target` with `:focus-visible`. `ui-focus-target` is added to every element that the app moves focus to and that shows a 4 px ring today. These include the page and section headings (`.signin-main h1`, `.administration-section h2`, `.project-members h3` and the like), the dialog headings, the status messages (`.activity-status`, `.users-links-status`, `.projects-admin-status`, `.account-status`, `.project-members-status` and the like) and the user detail's headings, status and alert.
3. **No ring after a mouse click.** Today's 19 `:focus { outline: none }` rules on those same elements become one rule, `.ui-focus-target:focus:not(:focus-visible) { outline: none }`. It gives the same result as today's pair, where `:focus-visible` later in the same file won.

**The one element that differs.** The account menu's sign-out warning heading has a 3 px offset, the only one. There are two ways to handle it (decision 5 in section 8):
- **Recommended:** keep it exactly, as the one listed exception in the style test. It stays in `account-menu.css`, so nothing changes, and story 3.4, which unifies focus, removes the exception.
- Give it `ui-focus-target` and accept a 1 px change.

The build session draws the full lists of elements for parts 1 and 2 from today's rules, rule by rule. After the story, no screen stylesheet of Epic 1 declares an outline in a `:focus` or `:focus-visible` rule, apart from that one exception.

### 5.7 How markup changes, and why nothing breaks

- Every button, field, chip, panel, notice, alert and dialog on the screens of stories 1.2 to 1.15 and in the account menu gains its shared class, directly or through a shared component. No class is removed or renamed. For example, `className="signin-button"` becomes `className="ui-button ui-button-primary signin-button"`.
- The shared components render the same elements, in the same order, with the same attributes, as the code they replace. Because the page passes the screen's class names, the DOM after the story equals the DOM before it, apart from the added `ui-` classes.
  - One deliberate exception: the four dialogs now share one focusable list, the longer one that includes `select` and `textarea`. Neither the invite panel nor My account contains a `select` or a `textarea` today, so nothing changes for a user. The build session confirms this.
- Each screen stylesheet keeps only what differs from the shared class:
  - its size, for example `.signin-button { min-height: 48px; padding: 0 22px; font-size: 16px }`;
  - its placement, such as `align-self`, `width` and `margin`;
  - its layout.
- Because no class is removed, the browser tests and the two `querySelector` calls keep working.
- `components.css` is imported in `src/main.jsx` immediately after `theme/tokens.css` and before `App.jsx`. Every screen stylesheet therefore comes after it in the built CSS, and lazy page stylesheets load later still. A screen class then overrides a shared class of equal specificity by order alone.
- The PDF import harness renders no Epic 1 component, so it does not import `components.css`.

### 5.8 Showing that nothing changed

Story 1.20's static equivalence check does not apply, because the markup changes. Instead, all of these are run once and recorded:

**The states captured.** For each converted screen:
- its usual state;
- with its alert and field errors shown, for example after submitting an empty form;
- with each of its dialogs and panels open: My account, the invite panel, the session-ended dialog and the two-step-required dialog;
- with the account menu open;
- with the pending-changes bar shown.

The build session writes the list down screen by screen. Every state is captured in desktop Chromium at 1280 px wide and again at 390 px wide, because the screens have rules for 500, 600, 640, 720, 850 and 900 px and below.

1. **A DOM and accessibility-tree comparison** of each state, before and after.
   - The element trees are equal apart from added `ui-` classes.
   - Each element keeps its role, accessible name and ARIA attributes.
2. **A computed-style comparison** of each state, as for story 1.20 (CA-60).
   - Every element is matched by its position in the page, and every computed property is compared, including `::before`, `::after` and each dialog's `::backdrop`.
   - Hover is forced on each button.
   - `:focus-visible` is forced on every element that can take focus or that the app focuses: buttons, fields, links, alerts, headings, status messages and scroll regions.
   - Disabled, busy (`aria-disabled`) and invalid are set on each button and field.
   - The expected difference is none.
3. **Behaviour.** The existing browser tests pass unchanged, in desktop Chromium and in WebKit with an iPhone viewport. The build session lists which of the four dialogs' Tab trap, Escape and return of focus they already test, and adds a test for any that is not tested.
4. **Size.** The built CSS and JavaScript are measured before and after, raw and compressed, so that the estimates in sections 3.2 and 3.3 are replaced by measurements.

No screenshot tests are added, for the reasons recorded in CA-60.

### 5.9 Standing rule 17, and how the rules are checked

**Standing rule 17** (recommended as a new rule; rule 16's approved wording is left as it is):

> In every story built after story 1.10g, including story 1.10b to story 1.10e when they are built after it:
> - A button, text field, select, chip, panel, notice, alert or dialog on a new or changed screen uses the shared class for its kind from `site-studio/src/theme/components.css`, and the shared component from `site-studio/src/ui/` where there is one. Its screen's stylesheet adds only size, placement and layout.
> - Shared parts carry stable, generic mechanics (focus handling, layout, core utilities), never business rules. The page passes in content, handlers and state.
> - Shared parts are stateless: they hold no business or page data. The page owns open or closed, field values, error text and anything else it could need to know or change. A shared component may hold only generic mechanics of no interest to the page, such as the element to return focus to.
> - A part becomes shared only when a second screen needs the same thing, and gains an option only for a use that exists.
> - An element that can take focus and is not a button or field carries `ui-focus-ring`; an element the app moves focus to carries `ui-focus-target`. No stylesheet other than `components.css` declares an outline in a `:focus` or `:focus-visible` rule, apart from the prototype's listed stylesheets.
> - A story that rebuilds a prototype screen uses the shared parts.
>
> (Story 1.10g; architecture K26.)

**How the rules are checked** (open; recommended: all four, each cheap):

| Check | What it catches | Recommendation |
|---|---|---|
| One more case in story 1.20's style test: a stylesheet other than `components.css` that declares `outline` in a `:focus` or `:focus-visible` rule fails, unless it is a listed prototype stylesheet or the one listed exception of section 5.6 | A second focus rule | **Yes**: no new list, a few lines of test |
| A Node test over `src/ui/`. It fails when a shared component imports from a screen folder (`admin/`, `account/`, `projects/`, later `areas/`), from a `*Client.js` module or from `shared/`, or calls `fetch`. It also fails when a shared component calls `useState` or `useReducer`, unless the component is on a short list, kept in the test, of mechanics state with a reason. The list is empty at the start, because `DialogShell` needs only refs. | Business rules or page data creeping into shared parts (Kevin's two rules) | **Yes**: the import boundary is the honest, testable form of "no business rules"; "no page state" is checked by the hook calls |
| A browser-test helper, `expectSharedClasses(page)`. It checks that every visible `button`, text `input`, `select` and dialog carries its `ui-` class. Each converted and new screen's browser test calls it once in desktop Chromium, like the axe check. | A new screen that copies a control instead of using the shared one | **Yes**. It cannot judge chips, panels or notices, which have no element of their own; review covers those. |
| A review question in the story's review step: is each new shared part used by two screens today, and does each option have a use? | Designing ahead of need (R3) | **Yes**: this cannot be tested mechanically |

A lint rule over JSX was considered and set aside. Class names are often built in code, such as `className={busy ? … : …}`, so a static check would give false alarms, while the browser sees the final classes.

### 5.10 Effort and risk

**Effort**, estimated, is somewhat larger than story 1.20:
- Markup: an estimated 150 to 200 class additions in 23 files.
- Components: eight shared components, replacing the copies listed in section 5.3.
- Styles: the shared declarations removed from 13 stylesheets.
- New files: `components.css`, of an estimated 150 to 250 lines, and the `ui/` folder.
- Tests: the style-test case, the boundary test and the helper.

**Risk** is moderate: higher than story 1.20, because the dialog mechanics change hands. It is held down in three ways:
- No class is removed.
- The DOM, accessibility-tree and computed-style comparisons are exact.
- The existing browser tests already exercise the dialogs.

The main risks are:
- **Style order:** a screen rule that loses to a shared rule it should override. The computed-style comparison catches it.
- **Behaviour:** a dialog whose focus trap or return of focus differs after the change. The browser tests, plus the added tests of section 5.8, catch it.

## 6. Detailed change proposals

These are applied only after Kevin approves. Paths are relative to `_bmad-output/planning-artifacts/`. After the parts are edited, `epics.md` is reassembled with `assemble.py --write` and must report 0 problems. `sprint-status.yaml` is then regenerated with `bmad-sprint-planning`.

### 6.1 Epics: new story (end of `partA.md`, after part 1.10f; published 1.21)

```markdown
### Story 1.10g: Shared classes and components for the app's screens

As a designer, I want buttons, fields, chips, panels and dialogs drawn by one set of shared classes, and their repeated mechanics written once, so that every screen's controls look and behave alike and a new screen gets them without copying code.

Covers: UX section 10 (focus) and section 11 (components), NFR-3, architecture K26. Screens: every screen of story 1.2 to story 1.10a and the account menu, unchanged in appearance and behaviour.

**Core behaviour**
- One stylesheet, `site-studio/src/theme/components.css`, defines shared classes named with the prefix `ui-`: buttons (primary, secondary, quiet, danger, danger outline and link), fields (with control, hint and error), chips (the shape only), panels (plain and raised), notices, alerts and dialogs with their backdrop. It takes every value from the theme tokens of story 1.10f and sets no size: height, padding, type size and width stay on each screen's class. `src/main.jsx` imports it immediately after the token file, before any screen's stylesheet. (CA-62)
- All focus styling of the converted screens moves to that file, on classes only: the 2 px ring on buttons, field controls and elements marked `ui-focus-ring`, and the 4 px ring on elements the app moves focus to, marked `ui-focus-target`, with no ring after a mouse click, as today. No other stylesheet of a converted screen declares an outline in a `:focus` or `:focus-visible` rule, apart from one listed exception, the account menu's sign-out warning heading. (CA-62)
- A folder, `site-studio/src/ui/`, holds the shared components: `Field`, `DialogShell`, `Message`, `Button`, `CardPage`, the hooks `useFocusOnMount` and `usePageTitle`, and the function `copyText`. Each replaces code that several Epic 1 screens write today. (CA-63)
- Shared parts carry generic mechanics only (focus handling, layout, core utilities); the page passes in content, handlers and state, and owns every business rule. (Kevin, 2026-12-11)
- Shared parts hold no business or page data. The page owns open or closed, field values, error and hint text, busy and disabled. A shared component holds only mechanics of no interest to the page: `DialogShell` holds the element to return focus to and its dialog layer, and never closes itself; on Escape it asks the page. (CA-64)
- A part is shared only where several Epic 1 screens write the same thing today, and has only the options those screens use. (Kevin, 2026-12-11)
- Every button, field, chip, panel, notice, alert and dialog on the screens of story 1.2 to story 1.10a and in the account menu uses its shared class, and its shared component where there is one. Each screen's stylesheet keeps only size, placement and layout. No class the screens have today is removed or renamed. (CA-65)
- `site-studio/AGENTS.md` states standing rule 17.

**Refusals and edge cases**
- The style test of story 1.10f also fails when a stylesheet other than `components.css` declares an outline in a `:focus` or `:focus-visible` rule, unless it is on the test's list of prototype stylesheets or is the listed exception. (CA-66)
- A test over `src/ui/` fails when a shared component imports from a screen folder, a client module or `shared/`, calls `fetch`, or calls `useState` or `useReducer` without being on the test's list of mechanics state. (CA-66)
- A browser-test helper fails when a visible button, text field, select or dialog on the page lacks its shared class; each converted screen's browser tests call it in desktop Chromium. (CA-66)
- The four dialogs share one list of focusable elements; the invite panel and My account, whose list lacked `select` and `textarea`, contain neither, so their behaviour is unchanged.
- Every element that shows a focus ring for keyboard users today still shows it, at the same offset, and still hides it after a mouse click.
- No status chip component is built; chips get the `ui-chip` shape and keep their colours.
- The prototype's own `.button`, `.primary`, `.secondary`, `.danger` and `.field-hint` classes, its focus rule in `styles.css`, and its screens are left as they are.

**Limits and values**
- Nothing changes in appearance or behaviour. Sizes that differ between screens today (primary buttons 32 to 48 px high, fields 40 to 46 px, chips 24 and 28 px) stay as they are, set by the screen's class. (CA-65)

**Evidence to record**
- The list of states captured for each converted screen: usual, with its alert and field errors shown, with each dialog and panel open, with the account menu open and with the pending-changes bar shown; each at 1280 px and 390 px wide in desktop Chromium. (CA-65)
- A DOM and accessibility-tree comparison of each state, before and after: the same elements, roles, names and ARIA attributes, apart from added `ui-` classes. (CA-65)
- A computed-style comparison of every element in each state, before and after, including pseudo-elements and each dialog's `::backdrop`, with hover forced on each button, focus-visible forced on every element that can take focus or that the app focuses, and disabled, busy and invalid set on each button and field, with no difference. (CA-65)
- The existing browser tests pass unchanged; a test is added for any of the four dialogs' Tab trap, Escape and return of focus that had none.
- The size of the built CSS and JavaScript before and after, raw and compressed.

Notes: Built right after story 1.10f merges and before story 1.10b (Kevin, 2026-12-11); depends on story 1.10f's tokens, and through it on story 1.10a. Left to later stories: one size for each kind of control, made by deleting the screens' size rules, and one focus offset, removing the listed exception (story 3.3); the status chip of the status language, which takes its look from `ui-chip` (story 3.2); tables, page layouts and headers; a popover component, when a second screen needs one; the prototype's screens, which use the shared parts when a story rebuilds them (standing rule 17).
```

### 6.2 Epics: choices (`choicesA.md`, after CA-61)

The rationales name stories by their published numbers, because the assembler copies a choice's rationale without renumbering it. CA-64 is recorded with Kevin's ruling. The others are open until Kevin rules on the proposal.

```text
CA-62 | 1.10g | decide | One stylesheet, `src/theme/components.css`, imported in `main.jsx` right after the token file, holding `ui-` classes for buttons (primary, secondary, quiet, danger, danger outline, link), fields, chips (shape only), panels, notices, alerts and dialogs, and all focus styling on classes only (`ui-focus-ring`, `ui-focus-target`), with the 3 px sign-out warning heading as the one listed exception; no sizes; tables, layouts, the account menu's popover and the pending-changes bar left out | Plain names such as `.button`; sizes in the shared classes now | The prototype already defines `.button`, `.primary`, `.secondary`, `.danger` and `.field-hint`; sizes differ between screens and no token names them (proposal 2026-12-11, sections 2.5 and 5.2) | (open: Kevin)
CA-63 | 1.10g | decide | Shared components in `src/ui/`: Field, DialogShell, Message, Button, CardPage, useFocusOnMount, usePageTitle and copyText, each replacing code that several Epic 1 screens repeat; no status chip, panel, popover, sign-out confirmation, rule icon or retry component | More components now; or fewer | Kevin's ruling to share only what repeats; story 3.3 owns statuses (proposal, sections 2.6, 5.3 and 5.4) | (open: Kevin)
CA-64 | 1.10g | decide | Stateless means no business or page data: the page owns open or closed, values, errors, busy; a shared component holds only mechanics of no interest to the page, such as the element to return focus to and a focus trap's bookkeeping | No state at all in shared components | A strict reading would make every page remember where focus was, repeating the code the story removes (proposal, section 5.5) | Yes (Kevin, 2026-12-11)
CA-65 | 1.10g | decide | Shared classes and components are added beside the screens' own classes, which stay; sizes stay on the screen's class; nothing changes in appearance or behaviour, shown by DOM, accessibility-tree and computed-style comparisons and the browser tests; one size per control is left to story 3.4 | Replace the screens' classes; or make sizes uniform now | 264 class lookups in the browser tests and two in the code depend on today's classes; deliberate size changes would make a no-change refactor unverifiable (proposal, sections 2.4, 5.7 and 5.8) | (open: Kevin)
CA-66 | 1.10g | decide | Standing rule 17, checked by a case in story 1.20's style test, a boundary test over `src/ui/`, a browser-test helper on each screen, and a review question on reuse | Review only; or a lint rule over JSX | The tests are cheap and exist in kind already; class names built in code defeat a static JSX check; reuse cannot be tested (proposal, section 5.9) | (open: Kevin)
```

When the proposal is approved, each "(open: Kevin)" becomes Kevin's ruling in the same form as CA-64.

### 6.3 Epics: standing rule 17 (`front.md`, after standing rule 16)

This is the text of section 5.9, numbered 17. In `front.md` the rule is written as one paragraph, like rules 1 to 16.

### 6.4 Epics: status line, history and numbering (`front.md`, `back.md`, `old-to-new.json`)

`front.md`, a status bullet after "Theme tokens added (K25)":

```markdown
- **Shared classes and components added (K26):** on <date> Kevin approved the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md), having ruled on 2026-12-11 on its scope (classes plus stateless components), on what "stateless" means, on sharing only what repeats, and on its placement. Story 1.10g gives every Epic 1 screen shared `ui-` classes and shared stateless components with no change in appearance or behaviour; standing rule 17 binds later stories; the Notes of story 1.10f and of story 3.1a to story 3.6 were adjusted. Choices CA-62 to CA-66 carry Kevin's rulings. No story was renumbered.
```

`back.md`, a history line after the theme-tokens line:

```markdown
- **Draft 0.7, revised <date> for shared classes and components:** through `bmad-correct-course` Kevin approved shared classes and stateless shared components (architecture K26): story 1.10g, standing rule 17, and Notes in story 1.10f and story 3.1a to story 3.6.
```

`old-to-new.json`: add `"1.10g": "1.21"` after `"1.10f": "1.20"`.

### 6.5 Epics: Notes of story 1.10f and of Epic 3 (`partA.md`, `partB.md`)

**Story 1.10f** (published 1.20). Its Notes end with "…the tokens make one possible." Append:

```markdown
 Shared classes and components built on these tokens follow in story 1.10g.
```

**Story 3.1a** (published 3.1, project frame), **story 3.4** (published 3.5, plan workspace), **story 3.5** (published 3.6, equipment page) and **story 3.6** (published 3.7, device inspector). Add one sentence at the start of each Notes:

```markdown
Notes: Uses the shared classes and components of story 1.10g under standing rule 17; a part this story adds becomes shared only when a second screen needs it.
```

In story 3.4 and story 3.6, also append:

```markdown
 Parts this story introduces, such as the tool menu, the layers tree and the inspector's tabs, are not shared in advance.
```

**Story 3.2** (published 3.3, status language). Its Notes begin "The component takes its colours from the status tokens of story 1.10f and adds any it needs as tokens." After that sentence, insert:

```markdown
 It follows standing rule 17: its chip takes its look from the shared `ui-chip` class of story 1.10g, and the Epic 1 chips are moved onto it. This story alone owns which statuses exist and what they mean; story 1.10g builds no status component.
```

**Story 3.3** (published 3.4, readable text and focus). Its Notes begin "Colours are changed through the theme tokens of story 1.10f: …". After the sentence that ends "…are merged into one token each.", insert:

```markdown
 Its focus, label and error-naming fixes are made through the shared focus rule and the shared `Field` of story 1.10g where they apply. Sizes are made uniform through the shared classes: each kind of control gets one size, set in `components.css` from the target tokens, and the screens' size rules are deleted. The one focus offset that differs, the account menu's sign-out warning heading, is brought into line and its exception removed from the style test.
```

### 6.6 UX specification 0.6, section 11

Add a row at the end of the components table:

```markdown
| Shared classes and components | Buttons, fields, chips, panels, notices, alerts and dialogs drawn by one set of `ui-` classes built on the theme tokens, with one focus rule; field wiring, the dialog's focus trap, the page frame, focusable messages and busy buttons written once as stateless components. Screens pass in content and state; a part is shared once a second screen needs it. |
```

Add to the status line: "section 11 gains shared classes and components (sprint change proposal on shared component classes, 2026-12-11)".

### 6.7 Architecture 3.3 → 3.4

**Status line and a version note:**

```markdown
**Version 3.4 (<date>).** Adds shared classes and components (K26): `components.css` and the `ui/` folder in section 10's layout, one rule for implementers, and K26 in section 13. Kevin approved the change through the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md).
```

**Section 10, code layout.** The `theme/` line becomes the first line below, and a `ui/` line follows it:

```text
    theme/          tokens.css: the theme tokens every stylesheet uses (K25); components.css: the shared ui- classes and the one focus rule (K26)
    ui/             shared stateless components: Field, DialogShell, Message, Button, CardPage, their hooks (K26)
```

**Rules for implementers**, after the K25 rule:

```markdown
- Buttons, fields, chips, panels, notices, alerts and dialogs use the shared `ui-` classes and the components in `src/ui/`. Shared parts hold generic mechanics only, never business rules or page data; the page passes content, handlers and state in. A part is shared once a second screen needs it. No stylesheet but `components.css` declares an outline in a `:focus` or `:focus-visible` rule, apart from the listed prototype stylesheets and one listed exception (K26).
```

**Section 13, decisions table**, after K25:

```markdown
| K26 | **Shared classes and components.** One stylesheet of `ui-` classes styles every button, field, chip, panel, notice, alert and dialog, with one focus rule; a folder of stateless components writes the repeated mechanics once (field wiring, the dialog's focus trap, the page frame, focusable messages, busy buttons). Shared parts carry generic mechanics, never business rules; they hold no page data; a part is shared only once two screens need it. Chosen for consistency and correctness; it does not make the app measurably smaller or faster. Set up in story 1.21 (epics part id 1.10g); required of every later screen. Approved by Kevin on <date> through the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md); its scope, the meaning of "stateless", sharing only what repeats and its placement were his rulings of 2026-12-11. |
```

### 6.8 `sprint-status.yaml`

It is regenerated with `bmad-sprint-planning` after `epics.md` is reassembled. The expected result is one new line after story 1.20, and no other status changed:

```yaml
  1-21-shared-classes-and-components-for-the-app-s-screens: backlog
```

### 6.9 PRD and implementation readiness

- **PRD:** no change.
- **`implementation-readiness.md`:** an addendum like the theme-tokens one. It says that story 1.21 adds no requirement, depends on story 1.20, and blocks nothing.

## 7. Implementation handoff

- **Scope:** minor. Planning edits only, applied by a session after Kevin approves, followed by one build story.
- **Order of building:**
  1. Story 1.15 merges.
  2. Story 1.20, the theme tokens.
  3. Story 1.21, the shared classes and components, from `develop` after story 1.20 merges.
  4. Stories 1.16 to 1.19.
- **Jira:** a SCRUM item for story 1.21, with the label `1-21-shared-classes-and-components-for-the-app-s-screens`. Kevin approves creating it.
- **Build:** `bmad-build`, or the project's build workflow, from the story in a session of its own. Its review checks the comparison records and asks the reuse question of section 5.9.

## 8. Decisions

**Already ruled by Kevin on 2026-12-11:**

| # | Decision | Ruling |
|---|---|---|
| R1 | Scope | Classes plus stateless shared components |
| R2 | What "stateless" means | No business or page data; mechanics state allowed (CA-64) |
| R3 | What gets shared | Only what several Epic 1 screens repeat today; options only for a use that exists |
| R4 | Placement | Its own story, 1.21, right after 1.20 and before 1.16 |

**Open, with Claude's recommendations:**

| # | Decision | Recommendation |
|---|---|---|
| 1 | Approve the proposal as a whole | **Yes** |
| 2 | Which classes make the list (CA-62, section 5.2) | **As proposed**: the seven class families, no sizes, chips' colours left to story 3.3 |
| 3 | Which components make the list (CA-63, sections 5.3 and 5.4) | **As proposed**: `Field`, `DialogShell`, `Message`, `Button`, `CardPage`, `useFocusOnMount`, `usePageTitle`, `copyText`; the candidates of section 5.4 left out |
| 4 | Keep the screens' classes, add the shared ones, sizes on the screen's class, with nothing changing in appearance or behaviour (CA-65) | **As proposed**. The alternative is uniform sizes now: primary buttons from 32 to 48 px would become one or two sizes, a visible change on most Epic 1 screens, proven only by review. |
| 5 | Focus: all focus styling in `components.css` on classes only, with today's rings kept exactly. The account menu's 3 px sign-out warning heading stays as the one listed exception until story 3.4, or takes the 4 px ring now, a 1 px visible change. | **Keep the exception**, so that nothing changes |
| 6 | A new standing rule 17, leaving rule 16's wording alone, rather than extending rule 16 | **New rule 17** |
| 7 | How the rules are checked (CA-66, section 5.9) | **All four**: the style-test case, the boundary test over `src/ui/`, the browser-test helper, and the review question |
| 8 | Proof: DOM, accessibility-tree and computed-style comparisons, run once, plus the browser tests; no screenshot tests | **As proposed** |
| 9 | Creating the Jira item for story 1.21 | Kevin's call, through the orchestrator |

## 9. What was not read, run or verified

**Measurements:**
- Section 3.1's figures are measured on the Epic 1 rules written out as one stream. The built app compresses each chunk separately, so the real saving per chunk may differ.
- Sections 3.2 and 3.3 are estimates. No `components.css` or component was written, and no build was run for this proposal.
- Section 2.1 sorts rules by class-name patterns, so a few rules may sit under the wrong kind. Section 2.2 was read from the rules themselves.

**Counts in section 2.6:**
- They are text searches over the 23 component files and `main.jsx`. A pattern written differently, for example a focus trap written without a constant named `FOCUSABLE`, would be missed.
- The `Field`, `Frame`, `useFocusOnMount` and `useDocumentTitle` definitions were read side by side; the dialog copies were read at the lines cited.
- The `Button` and `Message` patterns were counted by attribute (`aria-disabled`, `role="alert"`), not read one by one. Some of those uses may not fit the shared component, and the build session may find fewer than the counts suggest.

**Not seen or not checked:**
- Story 1.15's Settings page has not merged, so it was not seen. It may add a kind of control, such as a toggle or a radio group.
- That the invite panel and My account contain no `select` or `textarea` was checked by search at `da87d8e`, not in the running app.
- Whether the browser tests already cover each dialog's Tab trap, Escape and return of focus was not checked; section 5.8 leaves that to the build session.

**Not verified as written:**
- The focus-rule selector and its specificity were reasoned, not tried in a browser.
- The boundary test, the browser-test helper and the style-test case are proposals, not code.
- Whether Chromium's forced pseudo-states cover hover and `:focus-visible` as needed was not tried.

**Not run:** the app and its tests. Nothing under `site-studio/` was changed.

**Review:** this proposal was reviewed once, as section 10 records. The text that will be applied after approval is not reviewed again.

## 10. Review

An independent review subagent read the first draft, the classes-only version, against the code and the planning documents. It ran on Opus at medium effort, as Kevin instructed, and was told so in its brief; the subagent itself could not confirm its effort setting. It returned 10 findings, all applied:

| # | Severity | Finding | What changed |
|---|---|---|---|
| 1 | High | The draft said some focused elements show no ring. In fact all 19 `outline: none` rules are on `:focus`, each paired with a `:focus-visible` ring. | Section 2.3 corrected; the "no ring" claims were removed from the story, the Notes of story 3.4 (part 3.3) and decision 5. |
| 2 | High | The 4 px selector was too narrow, missing status messages, page headings and the user detail. `.users-scroll` and a 3 px heading were not covered at all. | Section 5.6: the focus styling now uses `ui-focus-ring` and `ui-focus-target`, the build session lists every element rule by rule, and the 3 px heading is the one listed exception (decision 5). |
| 3 | High | The screens' `:focus { outline: none }` rules, loading after `components.css` at equal or higher specificity, would have hidden the shared ring. | Section 5.6: all focus styling, including the suppression, moves into `components.css` as `.ui-focus-target:focus:not(:focus-visible)`; no screen focus rule remains. |
| 4 | Medium | The proof would not see focus regressions on links, alerts or headings, missed states that exist only while shown, and ran only at desktop width. | Section 5.8 and the story's evidence now list the states, force focus-visible on every focusable or focused element, and add a 390 px width. |
| 5 | Medium | "No stylesheet declares a focus outline" contradicted the kept `:focus` rules. | The wording is now "an outline in a `:focus` or `:focus-visible` rule", in rule 17, the style test and the K26 rule. |
| 6 | Medium | Scoping the focus rule by screen root missed the dialogs and the account menu, which sit outside those roots. | The selectors use classes only, with no root scoping (section 5.6). |
| 7 | Low–medium | `signin.css`, `resetNotice.css` and `account-menu.css` load on every page, and the compressed net was overstated. | Sections 3.2 and 3.4 corrected; the compressed net is now about zero. |
| 8 | Low | The dialog class carries padding, against "no size". | The exception is stated in section 5.2. |
| 9 | Low | Story 1.15's status; the `my-account-panel` count; the specificity wording. | Corrected in sections 2.3, 2.4 and 4. |
| 10 | Low | CA-62 is a structural choice. | Its class is now `decide`. |

The review saw the classes-only draft. Kevin's rulings R1 to R4, and the components of sections 2.6 and 5.3 to 5.5, were added afterwards and were not reviewed by a subagent. Claude checked the component counts against the code: the `Field`, `Frame` and hook definitions and the four dialog copies were read at the cited lines, and the absence of `select` and `textarea` from the invite panel and My account was checked by search.
