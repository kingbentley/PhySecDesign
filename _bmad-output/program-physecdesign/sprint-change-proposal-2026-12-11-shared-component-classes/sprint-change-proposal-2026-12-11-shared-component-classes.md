---
type: sprint-change-proposal
created: 2026-12-11
title: "Sprint change proposal: shared classes and components for the app's screens"
date: 2026-12-11
workflow: BMAD Correct Course (bmad-correct-course), batch mode, run without stopping for answers
status: approved by Kevin on 2026-12-11 with Claude's recommendation on every open decision except decision 9 (the Jira item), which Kevin settled later the same day by having SCRUM-353 created; rulings R1 to R4 given earlier the same day; reviewed in two rounds (section 10); applied the same day (section 11)
inputs: "PRD 1.2 with amendments 1.3 and 1.4; UX 0.6; architecture 3.3; epics draft 0.7 (176 stories); sprint-status.yaml; the sprint change proposal on theme tokens (2026-12-10, finding F2); site-studio at origin/develop da87d8e"
---

# Sprint change proposal: shared classes and components for the app's screens

This proposal changes plans only. Kevin approved it on 2026-12-11 with Claude's recommendation on each decision in section 8 except decision 9, and its edits were applied the same day, as section 11 records. No file under `site-studio/` is changed by it at any point.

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

**Trigger.** On 2026-12-11 Kevin asked, through the orchestrator session: "Add the shared component classes to the plan". This is finding F2 of the [sprint change proposal on theme tokens](../sprint-change-proposal-2026-12-10-theme-tokens/sprint-change-proposal-2026-12-10-theme-tokens.md) (section 3.3): one set of classes for buttons, fields, chips, panels and dialogs, and one `:focus-visible` rule.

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
| **A labelled field**: a label, an input with `aria-invalid` when in error, `aria-describedby` joining the error and hint ids, and the hint and error lines | A local `Field` component is defined three times: `SignInPage.jsx:53`, `SetupPage.jsx:12` and `InvitationPage.jsx:106`. They differ in small ways: sign-in puts the hint before the error and set-up after it; invitation has no hint and takes extra described-by ids. A local `FieldError` is defined twice (`MyAccount.jsx`, `TwoStepSetup.jsx`). `TwoStepSetup.jsx`'s `CodeField` and `PasswordField` are the same wiring with a set label and input attributes. | 3 + 2 definitions, plus 2 wrappers |
| **A native modal dialog that isolates the page**: a `<dialog>` opened with `showModal()` and reopened if closed, `closedby="none"` and its cancel event refused, the rest of the page made inert through `modalLayer.js`, keys contained, Escape doing nothing, the Tab trap (including focus that has got outside) | `AccountModal` in `TwoStepRequiredDialog.jsx:55-135`, already shared and used twice (the two-step-required dialog at `:242` and the offer after sign-in at `:146`); and the session-ended sign-in dialog, written separately in `main.jsx:219-304` | 3 uses, 2 copies of the code |
| **A panel dialog over the page**: a backdrop `div` with an inner `role="dialog"`, not isolating, Escape asking the page to close, a Tab trap, a layer in `modalLayer.js` | The invite panel (`InvitePanel.jsx:23`, `:340-390`) and My account (`MyAccount.jsx:37`, `:868-1015`). The two traps differ: My account handles focus that has got outside the panel, and the invite panel does not; one runs its key handler as a layout effect, the other as a passive effect. | 2 copies |
| **Focus on an element when a view appears** | A hook `useFocusOnMount` is defined three times, identically: `SetupPage.jsx:51`, `InvitationPage.jsx` and `ResetPasswordPage.jsx`. The same effect, `useLayoutEffect(() => { ref.current?.focus(); }, [])`, is also written inline about 20 times, for example `InvitePanel.jsx:263`, `TwoStepSetup.jsx:173` and `MyAccount.jsx:850`. | 3 definitions, about 20 inline |
| **Page title and body class while a page is shown**, restored on leaving | A hook `useDocumentTitle` is defined four times: `SignInPage.jsx:40`, `InvitationPage.jsx:26`, `RecoverPage.jsx:22` and `ResetPasswordPage.jsx`. Sign-in's takes an `enabled` option, so that it stays off inside the session-ended dialog. The same effect is written inline in `SetupPage.jsx:201-209`, `ProjectsPage.jsx:75-82` and `AdministrationPage.jsx:140-153`, and, for the title only, in `ProjectPage.jsx:108-114`. | 4 definitions, 4 inline |
| **The brand-and-card page frame** of the pages outside a project | A local `Frame` is defined five times. Three are identical: `InvitationPage.jsx:47`, `RecoverPage.jsx:34` and `ResetPasswordPage.jsx:43`. Set-up (`SetupPage.jsx:36`) has the same elements and nesting with its own classes. Sign-in (`SignInPage.jsx:67`) has a side panel and differs. | 4 alike, 1 different |
| **An alert that is hidden while empty**: a focusable element with `role="alert"`, `tabIndex={-1}`, its class, and the same class with `-empty` added while it has no text | `SignInPage.jsx:586`, `SetupPage.jsx:167`, `InvitationPage.jsx:212`, `InvitePanel.jsx:247`, `RecoverPage.jsx:46`, `ResetPasswordPage.jsx:131` and `TwoStepSetup.jsx:42` (the `Alert` that `MyAccount.jsx` imports) | 7 uses in 7 files |
| Other focusable messages | Status lines that are always shown, with no `-empty` class, as a `<p>` (`UnusedLinks.jsx:29`, `UserDetail.jsx:841`, `MyAccount.jsx:84`) or a `<div>` (`ActivityPage.jsx:478`, `ProjectMembers.jsx:479`, `ProjectsAdmin.jsx:284`); most other `role="alert"` uses are `<p>` elements shown on a condition, without `tabIndex`, or failure blocks with buttons | several patterns, none repeated exactly |
| A busy button: `aria-disabled` while a request runs | Busy `aria-disabled` in 15 files. Most are `type="submit"` with no click handler, and pages guard against double sends with refs (`MyAccount.jsx:545`, `:705`, `AccountMenu.jsx:204`, `SignInPage.jsx:423`), which a prop could not replace. | 15 files, one attribute each |
| **Copy to the clipboard** | `copyLink` in `InvitePanel.jsx` and `ResetLinkPanel.jsx`, and the clipboard in `TwoStepSetup.jsx:123-148`: the same check and `writeText` in all three. What happens after a failure differs and stays in each page. | 3 files |
| A status chip | `StateChip` in `MyAccount.jsx` and `UsersTable.jsx` | 2 |
| Sign-out confirmation when there are unsaved changes | `confirmSignOut` in `AccountMenu.jsx`, `SignInPage.jsx` and `TwoStepRequiredDialog.jsx` | 3 |
| Password rule icons | `RuleIcon` in `InvitationPage.jsx`, `MyAccount.jsx` and `NewPasswordForm.jsx` | 3 |
| Retrying a failed load | A function named `retry` in 11 files | 11 |
| A popover menu: open and closed, closing on an outside click, `aria-expanded` | `AccountMenu.jsx` only | 1 |

**Already shared.**
- `modalLayer.js` (91 lines) is imported by three files. It keeps the stack of open dialogs at module level, so that only the top dialog handles keys. It also makes the rest of the page inert while an isolating dialog is open.
- `NewPasswordForm.jsx` is used by two pages.
- `TwoStepSetup.jsx` exports `Alert`, `CodeField`, `PasswordField` and `Heading`, which `MyAccount.jsx` imports. `Alert` becomes a use of the shared `Message`; its own focusing effect stays in its wrapper. `CodeField` and `PasswordField` become thin wrappers over `Field`, still passing the value to their callers' handlers as they do today. `Heading` fits no shared part and stays.
- `AccountModal` in `TwoStepRequiredDialog.jsx` is already a shared native modal, used twice.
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
- 2 copies of the native modal's mechanics and 2 of the panel dialog's;
- 3 `useFocusOnMount` definitions and about 20 inline copies, and 4 `useDocumentTitle` definitions and 4 inline copies;
- 4 `Frame` definitions;
- 7 hidden-when-empty alerts;
- the copy-link functions.

After minifying and compression, that is perhaps 1 to 3 KB less in the Epic 1 page chunks and in the main script. That is under 1% of the 323 KB compressed main script.

### 3.4 Where the bytes move, and the answer

- Most Epic 1 stylesheets and components load only with their own page, such as Administration, invitation, account, set-up and projects. These lazy chunks shrink.
- Three Epic 1 stylesheets already load on every page: `signin.css` and `resetNotice.css` (imported by `main.jsx`) and `account-menu.css` (through `App.jsx`). These shrink too.
- `components.css` and the shared components join the files every page loads. The render-blocking CSS gains `components.css` and loses the shared declarations of those three stylesheets. The net was not measured, and is estimated within a few hundred bytes compressed either way.

**Answer.** Shared classes and components do not make the app measurably smaller or faster: the change is within a few kilobytes either way. Their value is consistency and correctness:
- There is one place to change a button.
- There are two dialog shells with one focus trap each, rather than four copies whose focusable lists and traps already differ.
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
| 2.3 Later epics | Epic 3 follows the same two rules. Story 3.3 (status language) takes its chip's look from `ui-chip`, and it alone owns which statuses exist and what they mean. Story 3.4 makes its focus, label and error-naming fixes through the shared focus rule and `Field`. Whether it also gives each kind of control one size is an open choice for Kevin (decision 10); the Notes do not presume it. Stories 3.1 and 3.5 to 3.7 use the shared parts and add a shared part only on a second use. Notes change in those six stories; no criterion moves. |
| 2.4 Epics invalidated or new | None invalidated. No new epic. |
| 2.5 Order | Story 1.15, then 1.20, then 1.21, then 1.16 to 1.19 (section 5.1). |
| 3.1 PRD | No change. No functional requirement is affected. NFR-3 (accessibility) is served by the shared focus rules and the two dialog shells. |
| 3.2 Architecture | Version 3.4: decision K26, two lines in the code layout (`theme/components.css` and `ui/`) and one rule for implementers. |
| 3.3 UX | Section 11 gains a row for the shared classes and components. Section 10 is unchanged. |
| 3.4 Other artifacts | `sprint-status.yaml` gains one story, regenerated by `bmad-sprint-planning`. `site-studio/AGENTS.md` gains rule 17 when the story is built, not now. The story's Jira item is SCRUM-353 (decision 9, settled by Kevin on 2026-12-11). |
| 4.1 Direct adjustment | Viable: one story, after story 1.20. |
| 4.2 Rollback | Not relevant. |
| 4.3 MVP review | Not affected. |
| 4.4 Path | Direct adjustment. |

## 5. The approach

### 5.1 Scope and placement (Kevin's rulings R1 and R4)

**Scope (R1): CSS classes plus a small set of stateless shared components.**

The alternative considered was (a), CSS classes only:
- **For:** markup gains only class names, so it carries less risk, and the proof of no change is simpler.
- **Against:** the four copies of the dialog focus trap, the three `Field` components and the four title hooks would stay. The trap copies already disagree on what can be focused and on focus that has got outside. The first new screen of stories 1.16 to 1.19 would copy one of them again.

**Placement (R4): its own story in Epic 1, published 1.21 (part 1.10g).**
- It is built right after story 1.20 and before story 1.16.
- It depends on story 1.20, because the shared classes take every value from the tokens.
- Through story 1.20, it also depends on story 1.15 having merged, so that the Settings page's styles and markup are included.
- Stories 1.16 to 1.19 are built after it, so that their screens start on the shared parts. If one of them is started before story 1.21 merges, the two touch the same files, and the orchestrator runs them one after the other.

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

Whether each kind of control later gets one size is not decided (decision 10 in section 8). Story 3.4's criteria today set minimum sizes only. If Kevin rules for one size, it moves into the shared class from the target tokens and the screens' size rules are deleted. Until then, sizes stay where they are.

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
| `Field` | The local `Field` and `FieldError` components; `CodeField` and `PasswordField` become thin wrappers over it | 3 + 2 definitions, plus 2 wrappers | `id`, label, input attributes and handlers (passed through unchanged), error text, hint text, extra described-by ids, a ref to the input, the screen's class names, and `hintAfterError`, an option used by set-up only, which keeps its order | Nothing. The error and hint ids are made from the `id` the page passes. |
| `ModalDialog` | `AccountModal`, generalised to cover the session-ended sign-in dialog in `main.jsx` | 3 uses, 2 copies | The labelling (a labelling id, or `aria-label` as the offer after sign-in uses), the content, the screen's class names, `data-testid`, and the element to focus first; whether it is shown (the page renders it or not) | Mechanics only: its layer in `modalLayer.js`, and the `<dialog>` element's own open state, which it keeps open as today |
| `PanelDialog` | The panel-dialog mechanics of the invite panel and My account | 2 | The labelling id, the content, the screen's class names, `onRequestClose` (called on Escape; the page decides whether to close, as My account refuses while busy), `onResume` (used by My account), and the element to focus first; whether it is shown | Mechanics only: its layer in `modalLayer.js` |
| `useFocusOnMount` | The three identical hooks, and the inline copies that are the same effect with no dependencies | 3 definitions, about 20 inline | Nothing: the page puts the returned ref on the element | A ref |
| `usePageTitle(title, bodyClass, { enabled })` | The four `useDocumentTitle` hooks and the four inline copies; `bodyClass` is left out by the project page, and `enabled` is used by sign-in | 4 + 4 | The title, the body class when there is one, and `enabled` | The title it replaced, to put back on leaving |
| `CardPage` | The brand-and-card `Frame` of invitation, recovery, password reset and set-up | 4 (sign-in differs and keeps its own) | The content and the screen's three class names | Nothing |
| `Message` | The alert that is hidden while empty | 7 uses in 7 files | Text, a ref for the page to focus it, the screen's class name (from which the `-empty` class is made), and pass-through attributes such as `data-testid` | Nothing |
| `copyText(text)`, a function | The clipboard check and `writeText` in three files | 3 | The text | Nothing. It returns whether the copy worked; the page shows "Copied" or the failure in its own words, and keeps its own fallback. |

The components set no visual style beyond the `ui-` classes they add; everything else comes from the screen's classes passed in. A component gains an option only for a use that exists today, as ruling R3 requires. Each option above names its use.

**Neither dialog returns focus on close.** Each page moves focus itself today, to a different place:
- the session-ended dialog returns it to where it was (`main.jsx:243`, `:268`);
- My account's parent focuses the menu trigger (`AccountMenu.jsx:163-166`);
- the invite panel's parent focuses the Invite button or the Users heading (`AdministrationPage.jsx:182-184`), and a browser test checks this;
- `AccountModal` focuses the page heading only when it closed on success (`TwoStepRequiredDialog.jsx:36-42`, `:85`).

Where focus goes is the page's decision (section 5.4), so that code stays in each page.

**Deliberate changes inside the dialogs.** Only the second changes what a user can do, and Kevin approved it as a named exception on 2026-12-11:
- One focusable list for all four dialogs, the longer one that includes `select` and `textarea`. Neither panel contains either element.
- One Tab trap per shell, the more complete of its copies. The invite panel gains My account's handling of focus that has got outside the panel: its Tab trap also brings back focus that has got outside, as My account's does today. This is the one approved exception to "no change in behaviour" (Kevin, 2026-12-11). The session-ended dialog's fallback to its heading when nothing is focusable becomes the modal's.
- One timing per shell for the key handler. Which one is chosen is listed in the story's spec and checked by the browser tests.

`closesOthers`, which sends a business event from `twoStepRequired.js`, stays in the page.

### 5.4 Candidates left out, and why

| Candidate | Count | Why it is left out |
|---|---:|---|
| A status chip component (`StateChip`) | 2 | Story 3.3 alone owns which statuses exist and what they mean. Story 1.21 must not build the status component ahead of it, so chips get only the `ui-chip` shape class. |
| A panel component | 4 | A panel has no mechanics; the class is enough. |
| Sign-out confirmation (`confirmSignOut`) | 3 | Business behaviour: whether unsaved changes block sign-out, and what is said. Rule 1 keeps it out of shared UI. |
| Password rule icons (`RuleIcon`) | 3 | They belong to the password rules (`invitationRules.js`), which are business rules. If they are shared, it is with the password form, not as generic UI. |
| Retry after a failed load (`retry`) | 11 | Each retry reloads its own page's data: business, not mechanics. |
| A popover menu (open, outside click, `aria-expanded`) | 1 | Only the account menu has one. It is shared on a second use. |
| A `Button` component for the busy state | 15 files | Each use is one `aria-disabled` attribute. Most busy buttons are submit buttons with no click handler, and the pages' guards against double sends use refs, which a prop could not replace. A component would add almost nothing beyond the `ui-button` class, which every button gets anyway. |
| Other focusable messages (status lines, failure blocks) | several | They are written in several different ways (a `<p>` or a `<div>`, always shown or shown on a condition, with or without `tabIndex`); no two screens write exactly the same thing. |
| Focus moved after an action or when a dialog closes (`activeElement`, `focus()`) | 9 and 22 files | Where focus goes is the page's decision, and the four dialogs each send it somewhere different (section 5.3). |
| Tables | 2 | They differ; the "Data table" component is designed later. |
| Tabs, tree, tool menu | 0 | These do not exist in Epic 1. Epic 3 introduces them and shares them only on a second use. |

### 5.5 Where "stateless" is drawn (Kevin's ruling R2)

**The rule.** A shared component holds no business or page data. The page owns open or closed, field values, error and hint text, busy and disabled, and anything else it could need to know or change. A shared component may hold only state that is generic mechanics and of no interest to the page.

**The cases that look as if they need state:**
- **A dialog that is open or closed.** The page decides by rendering the dialog or not. Neither shell ever closes itself. `PanelDialog` calls `onRequestClose` on Escape, and the page closes it or not; for example, My account refuses while a request is running. `ModalDialog` does nothing on Escape, as today. What a shell holds:
  - its layer handle;
  - for `ModalDialog`, the `<dialog>` element's own open state, which it reopens if the browser closes it, as today;
  - the focusable list, read afresh when Tab is pressed.

  Where focus goes on close stays with the page (section 5.3).
- **The dialog stack in `modalLayer.js`.** This is module-level state: the list of open dialogs, and which parts of the page were made inert. It is mechanics of no interest to any page, so ruling R2 allows it. It stays as it is, and both shells use it.
- **A field.** The page holds the value, the error and the hint. The field holds nothing, not even its own ids.
- **The account menu's open or closed state** is left out (section 5.4). When a second popover makes it shared, the page will own open or closed, and the component will hold only the outside-click listener.
- **A focus trap's bookkeeping**, such as which element is first and which is last, is computed when Tab is pressed and kept nowhere.

**Where a strict reading would cost more than it gains.** If "stateless" meant no state at all, the shells could not hold their layer handle in `modalLayer.js`, or keep the native `<dialog>` open. Every page would then open and close its own layer and repeat the code the shells exist to remove. Ruling R2 allows this mechanics state, so it is not a choice. No other case was found where the line is unclear. In particular, no shell needs to remember which element had focus, because the pages decide where focus goes.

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
- **Recommended:** keep it exactly, as the one listed exception in the style test. It stays in `account-menu.css`, so nothing changes. It is removed when Kevin rules on uniform sizes and offsets (decision 10), or when a story changes the account menu.
- Give it `ui-focus-target` and accept a 1 px change.

The build session draws the full lists of elements for parts 1 and 2 from today's rules, rule by rule. After the story, no screen stylesheet of Epic 1 declares an outline in a `:focus` or `:focus-visible` rule, apart from that one exception.

### 5.7 How markup changes, and why nothing breaks

- Every button, field, chip, panel, notice, alert and dialog on the screens of stories 1.2 to 1.15 and in the account menu gains its shared class, directly or through a shared component. No class is removed or renamed. For example, `className="signin-button"` becomes `className="ui-button ui-button-primary signin-button"`.
- The shared components render the same elements, in the same order, with the same attributes, as the code they replace. Because the page passes the screen's class names, the DOM after the story equals the DOM before it, apart from the added `ui-` classes.
  - The one deliberate set of exceptions is inside the dialogs' keyboard handling (section 5.3): one focusable list, one Tab trap and one handler timing per shell. Only one of them changes what a user can do: the invite panel's Tab trap also brings back focus that has got outside the panel, as My account's does today, the one exception Kevin approved on 2026-12-11. The browser tests check all of them.
- Each screen stylesheet keeps only what differs from the shared class:
  - its size, for example `.signin-button { min-height: 48px; padding: 0 22px; font-size: 16px }`;
  - its placement, such as `align-self`, `width` and `margin`;
  - its layout;
  - the colours the shared class leaves to it: a chip's status colours and the alternative field border colour (section 5.2).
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
3. **Behaviour.** The existing browser tests pass, with their existing assertions unchanged, in desktop Chromium and in WebKit with an iPhone viewport. The story only adds calls, such as the helper of section 5.9. For each of the four dialogs, the build session lists which of these the tests already cover, and adds a test for any that is not covered:
   - the Tab trap, including focus that has got outside;
   - Escape;
   - where focus goes on close.

   The invite panel's fuller Tab trap, the one approved change in behaviour, is covered only by a browser test. The DOM, accessibility-tree and computed-style comparisons cannot see it.
4. **Size.** The built CSS and JavaScript are measured before and after, raw and compressed, so that the estimates in sections 3.2 and 3.3 are replaced by measurements.

No screenshot tests are added, for the reasons recorded in CA-60.

### 5.9 Standing rule 17, and how the rules are checked

**Standing rule 17** (recommended as a new rule; rule 16's approved wording is left as it is):

> In every story built after story 1.10g, including story 1.10b to story 1.10e when they are built after it:
> - A button, text field, select, chip, panel, notice, alert or dialog on a new or changed screen uses the shared class for its kind from `site-studio/src/theme/components.css`, and the shared component from `site-studio/src/ui/` where there is one. Its screen's stylesheet adds only size, placement and layout, and the colours the shared class leaves to the screen: a chip's status colours and the alternative field border colour. Its size matches an existing control of the same kind until a ruling sets one size per kind. The screen's browser tests call the shared-class helper of story 1.10g.
> - Shared parts carry stable, generic mechanics (focus handling, layout, core utilities), never business rules. The page passes in content, handlers and state.
> - Shared parts are stateless: they hold no business or page data. The page owns open or closed, field values, error text and anything else it could need to know or change. A shared component may hold only generic mechanics of no interest to the page, such as a dialog's layer or a focus trap's bookkeeping.
> - A part becomes shared only when a second screen needs the same thing, and gains an option only for a use that exists.
> - An element that can take focus and is not a button or field carries `ui-focus-ring`; an element the app moves focus to, other than a button or field, carries `ui-focus-target`. No stylesheet other than `components.css` declares an outline in a `:focus` or `:focus-visible` rule, apart from the prototype's listed stylesheets and the one listed exception of story 1.10g.
> - A story that rebuilds a prototype screen uses the shared parts.
>
> (Story 1.10g; architecture K26.)

**How the rules are checked** (open; recommended: all four, each cheap):

| Check | What it catches | Recommendation |
|---|---|---|
| One more case in story 1.20's style test: a stylesheet other than `components.css` that declares `outline` in a `:focus` or `:focus-visible` rule fails, unless it is a listed prototype stylesheet or the one listed exception of section 5.6 | A second focus rule | **Yes**: no new list, a few lines of test |
| A Node test over `src/ui/`, written as an allow-list. A file in `src/ui/` imports only `react`, `react-dom`, other files in `src/ui/`, and listed generic modules: at the start, `modalLayer.js` (both dialogs) and `BrandMark.jsx` (`CardPage`). It calls no network or storage API (`fetch`, XHR, `sendBeacon`, `localStorage`, `sessionStorage`, `indexedDB`) and declares no module-level mutable binding. It calls `useState`, `useReducer`, `useContext` or `useSyncExternalStore` only if the test lists it with a reason; the list is empty at the start. | Business rules or page data creeping into shared parts (Kevin's two rules) | **Yes**: an allow-list also catches business modules at the root of `src/`, such as `twoStepRequired.js`, which a deny-list would miss. It is a stand-in, not a proof, because a ref could still hold page data, so the review question below covers what it cannot. |
| A browser-test helper, `expectSharedClasses(page)`. It checks that every visible `button`, text `input`, `select` and dialog carries its `ui-` class. Each converted and new screen's browser test calls it once in desktop Chromium, like the axe check. | A new screen that copies a control instead of using the shared one | **Yes**. It cannot judge chips, panels or notices, which have no element of their own; review covers those. |
| A review question in the story's review step: is each new shared part used by two screens today, does each option have a use, and does any shared part store page data, in a ref or in module state? (Props that pass page data in are expected.) | Designing ahead of need (R3), and page data that the test cannot see (R2) | **Yes**: this cannot be tested mechanically |

A lint rule over JSX was considered and set aside. Class names are often built in code, such as `className={busy ? … : …}`, so a static check would give false alarms, while the browser sees the final classes.

### 5.10 Effort and risk

**Effort**, estimated, is somewhat larger than story 1.20:
- Markup: an estimated 150 to 200 class additions in 23 files.
- Components: eight shared parts (six components and hooks, two shells), replacing the copies listed in section 5.3, about 30 inline effects among them.
- Styles: the shared declarations removed from 13 stylesheets.
- New files: `components.css`, of an estimated 150 to 250 lines, and the `ui/` folder.
- Tests: the style-test case, the boundary test and the helper.

**Risk** is moderate: higher than story 1.20, because the dialog mechanics change hands. It is held down in three ways:
- No class is removed.
- The DOM, accessibility-tree and computed-style comparisons are exact.
- The existing browser tests already exercise the dialogs.

The main risks are:
- **Style order:** a screen rule that loses to a shared rule it should override. The computed-style comparison catches it.
- **Behaviour:** a dialog whose focus trap, Escape handling or focus on close differs after the change. The browser tests, plus the added tests of section 5.8, catch it.

## 6. Detailed change proposals

These are applied only after Kevin approves. Paths are relative to `_bmad-output/planning-artifacts/`. After the parts are edited, `epics.md` is reassembled with `assemble.py --write` and must report 0 problems. `sprint-status.yaml` is then regenerated with `bmad-sprint-planning`.

### 6.1 Epics: new story (end of `partA.md`, after part 1.10f; published 1.21)

```markdown
### Story 1.10g: Shared classes and components for the app's screens

As a designer, I want buttons, fields, chips, panels and dialogs drawn by one set of shared classes, and their repeated mechanics written once, so that every screen's controls look and behave alike and a new screen gets them without copying code.

Covers: UX section 10 (focus) and section 11 (components), NFR-3, architecture K26. Screens: every screen of story 1.2 to story 1.10a and the account menu, unchanged in appearance and behaviour, with one approved exception: the invite panel's Tab trap also brings back focus that has got outside the panel, as My account's does today (Kevin, 2026-12-11).

**Core behaviour**
- One stylesheet, `site-studio/src/theme/components.css`, defines shared classes named with the prefix `ui-`: buttons (primary, secondary, quiet, danger, danger outline and link), fields (with control, hint and error), chips (the shape only), panels (plain and raised), notices, alerts and dialogs with their backdrop. It takes every colour, shadow, radius, type size and focus ring from the theme tokens of story 1.10f, keeps the dialog's shared padding and gap as written because spacing has no tokens, and otherwise sets no size: height, padding, type size and width stay on each screen's class. `src/main.jsx` imports it immediately after the token file, before any screen's stylesheet. (CA-62)
- All focus styling of the converted screens moves to that file, on classes only: the 2 px ring on buttons, field controls and elements marked `ui-focus-ring`, and the 4 px ring on elements other than buttons and fields that the app moves focus to, marked `ui-focus-target`, with no ring after a mouse click, as today. No other stylesheet of a converted screen declares an outline in a `:focus` or `:focus-visible` rule, apart from one listed exception, the account menu's sign-out warning heading. (CA-62)
- A folder, `site-studio/src/ui/`, holds the shared components: `Field`, `ModalDialog` (the two-step dialogs' `AccountModal`, generalised to cover the session-ended sign-in dialog), `PanelDialog` (the invite panel and My account), `Message` (the alert hidden while empty), `CardPage`, the hooks `useFocusOnMount` and `usePageTitle`, and the function `copyText`. Each replaces code that several Epic 1 screens write today, and has only the options those uses need. (CA-63)
- Shared parts carry generic mechanics only (focus handling, layout, core utilities); the page passes in content, handlers and state, and owns every business rule. (Kevin, 2026-12-11)
- Shared parts hold no business or page data. The page owns open or closed, field values, error and hint text, busy and disabled. A shared component holds only mechanics of no interest to the page, such as a dialog's layer in `modalLayer.js`. Neither dialog closes itself: `PanelDialog` asks the page on Escape, and `ModalDialog` ignores Escape, as today. Where focus goes when a dialog closes stays with each page. (CA-64)
- A part is shared only where several Epic 1 screens write the same thing today, and has only the options those screens use. (Kevin, 2026-12-11)
- Every button, field, chip, panel, notice, alert and dialog on the screens of story 1.2 to story 1.10a and in the account menu uses its shared class, and its shared component where there is one. Each screen's stylesheet keeps only size, placement and layout, and the colours the shared class leaves to the screen: a chip's status colours and the alternative field border colour. No class the screens have today is removed or renamed. (CA-65)
- `site-studio/AGENTS.md` states standing rule 17.

**Refusals and edge cases**
- The style test of story 1.10f also fails when a stylesheet other than `components.css` declares an outline in a `:focus` or `:focus-visible` rule, unless it is on the test's list of prototype stylesheets or is the listed exception. (CA-66)
- A test over `src/ui/` fails when a file there imports anything other than `react`, `react-dom`, another file in `src/ui/` or a listed generic module (`modalLayer.js`, `BrandMark.jsx`); calls a network or storage API; declares a module-level mutable binding; or calls `useState`, `useReducer`, `useContext` or `useSyncExternalStore` without being listed with a reason. (CA-66)
- A browser-test helper fails when a visible button, text field, select or dialog on the page lacks its shared class; each converted screen's browser tests call it in desktop Chromium. (CA-66)
- Inside the dialogs, the only differences are deliberate: one focusable list (the invite panel and My account, whose list lacked `select` and `textarea`, contain neither), one Tab trap per shell and one key-handler timing per shell, each listed in the story's spec. Of these, only the invite panel's Tab trap changes what a user can do, and it is the one approved exception: the invite panel's Tab trap also brings back focus that has got outside the panel, as My account's does today (Kevin, 2026-12-11).
- Every element that shows a focus ring for keyboard users today still shows it, at the same offset, and still hides it after a mouse click.
- No status chip component is built; chips get the `ui-chip` shape and keep their colours.
- The prototype's own `.button`, `.primary`, `.secondary`, `.danger` and `.field-hint` classes, its focus rule in `styles.css`, and its screens are left as they are.

**Limits and values**
- Nothing changes in appearance or behaviour, with one approved exception: the invite panel's Tab trap also brings back focus that has got outside the panel, as My account's does today (Kevin, 2026-12-11). Sizes that differ between screens today (primary buttons 32 to 48 px high, fields 40 to 46 px, chips 24 and 28 px) stay as they are, set by the screen's class. (CA-65)

**Evidence to record**
- The list of states captured for each converted screen: usual, with its alert and field errors shown, with each dialog and panel open, with the account menu open and with the pending-changes bar shown; each at 1280 px and 390 px wide in desktop Chromium. (CA-65)
- A DOM and accessibility-tree comparison of each state, before and after: the same elements, roles, names and ARIA attributes, apart from added `ui-` classes. (CA-65)
- A computed-style comparison of every element in each state, before and after, including pseudo-elements and each dialog's `::backdrop`, with hover forced on each button, focus-visible forced on every element that can take focus or that the app focuses, and disabled, busy and invalid set on each button and field, with no difference. (CA-65)
- The existing browser tests pass with their assertions unchanged; a test is added for any of the four dialogs' Tab trap, Escape handling and focus on close that had none. A browser test covers the invite panel bringing back focus that has got outside it; the DOM, accessibility-tree and computed-style comparisons do not cover that change.
- The size of the built CSS and JavaScript before and after, raw and compressed.

Notes: Built right after story 1.10f merges and before story 1.10b (Kevin, 2026-12-11); depends on story 1.10f's tokens, and through it on story 1.10a. Story 1.10a's Settings page exists by the time this story is built but was not in the proposal's counts. The build session recounts with it included. If it adds a control kind, such as a toggle or a radio group, or a further copy of a repeated mechanic, the lists of shared classes and components follow the share-only-what-repeats rule: a kind used on two or more screens joins the shared parts, and one used once stays on its screen. The build session records the change in the story's spec and in its evidence, with no new proposal, unless the change would alter appearance or behaviour. Not decided here: whether each kind of control later gets one size (sizes stay on each screen's class meanwhile), and with it the listed focus exception. Left to later stories: the status chip of the status language, which takes its look from `ui-chip` (story 3.2); tables, page layouts and headers; a popover component, when a second screen needs one; the prototype's screens, which use the shared parts when a story rebuilds them (standing rule 17).
```

### 6.2 Epics: choices (`choicesA.md`, after CA-61)

The rationales name stories by their published numbers, because the assembler copies a choice's rationale without renumbering it. All five now carry Kevin's rulings of 2026-12-11, as the note below the list says.

```text
CA-62 | 1.10g | decide | One stylesheet, `src/theme/components.css`, imported in `main.jsx` right after the token file, holding `ui-` classes for buttons (primary, secondary, quiet, danger, danger outline, link), fields, chips (shape only), panels, notices, alerts and dialogs, and all focus styling on classes only (`ui-focus-ring`, `ui-focus-target`), with the 3 px sign-out warning heading as the one listed exception; no sizes; tables, layouts, the account menu's popover and the pending-changes bar left out | Plain names such as `.button`; sizes in the shared classes now | The prototype already defines `.button`, `.primary`, `.secondary`, `.danger` and `.field-hint`; sizes differ between screens and no token names them (proposal 2026-12-11, sections 2.5 and 5.2) | Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)
CA-63 | 1.10g | decide | Shared components in `src/ui/`: Field, ModalDialog, PanelDialog, Message (the alert hidden while empty), CardPage, useFocusOnMount, usePageTitle and copyText, each replacing code that several Epic 1 screens repeat; no button, status chip, panel, popover, sign-out confirmation, rule icon or retry component | More components now; or fewer | Kevin's ruling to share only what repeats; story 3.3 owns statuses (proposal, sections 2.6, 5.3 and 5.4) | Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)
CA-64 | 1.10g | decide | Stateless means no business or page data: the page owns open or closed, values, errors, busy; a shared component holds only mechanics of no interest to the page, such as a dialog's layer, a native dialog's open state, or a focus trap's bookkeeping | No state at all in shared components | A strict reading would make every page open and close its own dialog layer, repeating the code the story removes (proposal, section 5.5) | Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)
CA-65 | 1.10g | decide | Shared classes and components are added beside the screens' own classes, which stay; sizes stay on the screen's class; nothing changes in appearance or behaviour, apart from one approved exception (the invite panel's Tab trap also brings back focus that has got outside the panel, as My account's does today; Kevin, 2026-12-11), shown by DOM, accessibility-tree and computed-style comparisons and the browser tests; whether each kind of control later gets one size is not decided here | Replace the screens' classes; or make sizes uniform now | 264 class lookups in the browser tests and two in the code depend on today's classes; deliberate size changes would make a no-change refactor unverifiable (proposal, sections 2.4, 5.7 and 5.8) | Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)
CA-66 | 1.10g | decide | Standing rule 17, checked by a case in story 1.20's style test, a boundary test over `src/ui/`, a browser-test helper on each screen, and a review question on reuse | Review only; or a lint rule over JSX | The tests are cheap and exist in kind already; class names built in code defeat a static JSX check; reuse cannot be tested (proposal, section 5.9) | Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)
```

*This copy now shows the rulings as applied in `choicesA.md`* (updated in pull request 29, round 2). Each choice was proposed as "(open: Kevin)", and CA-64 as "Yes (Kevin, 2026-12-11)"; Kevin approved them all on 2026-12-11, and CA-65 gained the named exception the same day.

### 6.3 Epics: standing rule 17 (`front.md`, after standing rule 16)

This is the text of section 5.9, numbered 17. In `front.md` the rule is written as one paragraph, like rules 1 to 16.

### 6.4 Epics: status line, history and numbering (`front.md`, `back.md`, `old-to-new.json`)

`front.md`, a status bullet after "Theme tokens added (K25)":

```markdown
- **Shared classes and components added (K26):** on 2026-12-11 Kevin approved the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md), having ruled on 2026-12-11 on its scope (classes plus stateless components), on what "stateless" means, on sharing only what repeats, and on its placement. Story 1.10g gives the screens of story 1.2 to story 1.10a and the account menu shared `ui-` classes and shared stateless components with no change in appearance or behaviour, apart from one approved exception, the invite panel's fuller Tab trap; standing rule 17 binds later stories; the Notes of story 1.10f and of story 3.1a to story 3.6 were adjusted. Choices CA-62 to CA-66 carry Kevin's rulings. No story was renumbered.
```

`back.md`, a history line after the theme-tokens line:

```markdown
- **Draft 0.7, revised 2026-12-11 for shared classes and components:** through `bmad-correct-course` Kevin approved shared classes and stateless shared components (architecture K26): story 1.10g, standing rule 17, and Notes in story 1.10f and story 3.1a to story 3.6.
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

In story 3.4, also append:

```markdown
 Parts this story introduces, such as the tool menu and the layers tree, are not shared in advance.
```

In story 3.6, also append:

```markdown
 Parts this story introduces, such as the inspector's tabs, are not shared in advance.
```

*Corrected after approval (Claude, accepted on Kevin's instruction, 2026-12-11).* As approved, one sentence was appended to both stories: "Parts this story introduces, such as the tool menu, the layers tree and the inspector's tabs, are not shared in advance." But the plan workspace story (part 3.4) introduces the tool menu and the layers tree, and the device inspector story (part 3.6) introduces the tabs. Each story now names only its own. No rule or scope changed. This was finding 2 of the review of the applied text (section 11).

**Story 3.2** (published 3.3, status language). Its Notes begin "The component takes its colours from the status tokens of story 1.10f and adds any it needs as tokens." After that sentence, insert:

```markdown
 It follows standing rule 17: its chip takes its look from the shared `ui-chip` class of story 1.10g. Whether the Epic 1 chips (account, role, two-step state, activity marks) move onto the status component is decided in this story's spec. This story alone owns which statuses exist and what they mean; story 1.10g builds no status component.
```

**Story 3.3** (published 3.4, readable text and focus). Its Notes begin "Colours are changed through the theme tokens of story 1.10f: …". After the sentence that ends "…are merged into one token each.", insert:

```markdown
 Its focus, label and error-naming fixes are made through the shared focus rule and the shared `Field` of story 1.10g where they apply. The sizes this story requires are minimums; where a screen's size rule falls below a minimum, it is raised on that screen's class or in the shared class, as the story's spec decides.
```

### 6.6 UX specification 0.6, section 11

Add a row at the end of the components table:

```markdown
| Shared classes and components | Buttons, fields, chips, panels, notices, alerts and dialogs drawn by one set of `ui-` classes built on the theme tokens, with one focus rule; field wiring, the two kinds of dialog and their focus traps, the page frame, the alert hidden while empty, focus on arrival and the page title written once as stateless components. Screens pass in content and state; a part is shared once a second screen needs it. |
```

Add to the status line: "section 11 gains shared classes and components (sprint change proposal on shared component classes, 2026-12-11)".

### 6.7 Architecture 3.3 → 3.4

**Status line and a version note:**

```markdown
**Version 3.4 (2026-12-11).** Adds shared classes and components (K26): `components.css` and the `ui/` folder in section 10's layout, one rule for implementers, and K26 in section 13. Kevin approved the change through the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md).
```

**Section 10, code layout.** The `theme/` line becomes the first line below, and a `ui/` line follows it:

```text
    theme/          tokens.css: the theme tokens every stylesheet uses (K25); components.css: the shared ui- classes and the one focus rule (K26)
    ui/             shared stateless components: Field, ModalDialog, PanelDialog, Message, CardPage, their hooks (K26)
```

**Rules for implementers**, after the K25 rule:

```markdown
- Buttons, fields, chips, panels, notices, alerts and dialogs use the shared `ui-` classes, and the shared component in `src/ui/` where there is one. Shared parts hold generic mechanics only, never business rules or page data; the page passes content, handlers and state in. A part is shared once a second screen needs it. No stylesheet but `components.css` declares an outline in a `:focus` or `:focus-visible` rule, apart from the listed prototype stylesheets and one listed exception (K26).
```

**Section 13, decisions table**, after K25:

```markdown
| K26 | **Shared classes and components.** One stylesheet of `ui-` classes styles every button, field, chip, panel, notice, alert and dialog, with shared focus rules; a folder of stateless components writes the repeated mechanics once (field wiring, the two kinds of dialog and their focus traps, the page frame, the alert hidden while empty, focus on arrival, the page title). Shared parts carry generic mechanics, never business rules; they hold no page data; a part is shared only once two screens need it. Chosen for consistency and correctness; it does not make the app measurably smaller or faster. Set up in story 1.21 (epics part id 1.10g); required of every later screen. Approved by Kevin on 2026-12-11 through the [sprint change proposal on shared component classes](../../sprint-change-proposal-2026-12-11-shared-component-classes.md); its scope, the meaning of "stateless", sharing only what repeats and its placement were his rulings of 2026-12-11. |
```

### 6.8 `sprint-status.yaml`

It is regenerated with `bmad-sprint-planning` after `epics.md` is reassembled. The expected result is one new line after story 1.20, and no other status changed:

```yaml
  1-21-shared-classes-and-components-for-the-app-s-screens: backlog
```

### 6.9 PRD and implementation readiness

- **PRD:** no change.
- **`implementation-readiness.md`:** an addendum like the theme-tokens one. It says that story 1.21 adds no requirement, depends on story 1.20, and comes before stories 1.16 to 1.19.

## 7. Implementation handoff

- **Scope:** minor. Planning edits only, applied by a session after Kevin approves, followed by one build story.
- **Order of building:**
  1. Story 1.15 merges.
  2. Story 1.20, the theme tokens.
  3. Story 1.21, the shared classes and components, from `develop` after story 1.20 merges.
  4. Stories 1.16 to 1.19.
- **Jira:** a SCRUM item for story 1.21, with the label `1-21-shared-classes-and-components-for-the-app-s-screens`: Kevin had it created on 2026-12-11 as SCRUM-353.
- **Build:** `bmad-build`, or the project's build workflow, from the story in a session of its own. Its review checks the comparison records and asks the reuse question of section 5.9.

## 8. Decisions

**Already ruled by Kevin on 2026-12-11:**

| # | Decision | Ruling |
|---|---|---|
| R1 | Scope | Classes plus stateless shared components |
| R2 | What "stateless" means | No business or page data; mechanics state allowed (CA-64) |
| R3 | What gets shared | Only what several Epic 1 screens repeat today; options only for a use that exists |
| R4 | Placement | Its own story, 1.21, right after 1.20 and before 1.16 |

**Ruled by Kevin on 2026-12-11.** He approved the proposal at `fbb79b5` "with its recommendations", answering "Yes" through the orchestrator session. Each recommendation below is therefore his ruling, except decision 9, which was not among the recommendations. Kevin settled it later the same day by having the item created as SCRUM-353.

| # | Decision | Recommendation, now Kevin's ruling |
|---|---|---|
| 1 | Approve the proposal as a whole | **Yes** |
| 2 | Which classes make the list (CA-62, section 5.2) | **As proposed**: the seven class families, no sizes, chips' colours left to story 3.3 |
| 3 | Which components make the list (CA-63, sections 5.3 and 5.4) | **As proposed**: `Field`, `ModalDialog`, `PanelDialog`, `Message`, `CardPage`, `useFocusOnMount`, `usePageTitle`, `copyText`; the candidates of section 5.4 left out, including a `Button` component |
| 4 | Keep the screens' classes, add the shared ones, sizes on the screen's class, with nothing changing in appearance or behaviour (CA-65), apart from the invite panel's fuller Tab trap, a named exception Kevin approved on 2026-12-11 | **As proposed**. The alternative is uniform sizes now: primary buttons from 32 to 48 px would become one or two sizes, a visible change on most Epic 1 screens, proven only by review. |
| 5 | Focus: all focus styling in `components.css` on classes only, with today's rings kept exactly. The account menu's 3 px sign-out warning heading stays as the one listed exception until decision 10 is settled or the menu is changed, or takes the 4 px ring now, a 1 px visible change. | **Keep the exception**, so that nothing changes |
| 6 | A new standing rule 17, leaving rule 16's wording alone, rather than extending rule 16 | **New rule 17** |
| 7 | How the rules are checked (CA-66, section 5.9) | **All four**: the style-test case, the boundary test over `src/ui/`, the browser-test helper, and the review question |
| 8 | Proof: DOM, accessibility-tree and computed-style comparisons, run once, plus the browser tests; no screenshot tests | **As proposed** |
| 9 | Creating the Jira item for story 1.21 | **Settled by Kevin on 2026-12-11**, after approval: the item was created as SCRUM-353. |
| 10 | Should each kind of control (primary button, field, chip and so on) later have one size on every screen? (a) Yes, in story 3.4. (b) No: screens keep their own sizes, held to story 3.4's minimums. (c) Decide in story 3.4's own spec, with Kevin ruling there. | **(c)**. See below. |

**Decision 10 in more detail.** Today primary buttons run from 32 to 48 px high, fields from 40 to 46 px, and chips 24 or 28 px. Story 3.4's criteria set minimum sizes only (32 px desktop buttons, 24 px dense actions, 16 px field text on a narrow screen). UX section 10 likewise sets minimums, not one size.
- **(a) Yes, in story 3.4.** For: the most consistent look; the shared classes would then carry the size, and the screens' size rules would go. Against: a visible change on most Epic 1 screens that nobody has designed, and some sizes look deliberate (the 48 px main action on sign-in). Ruling it now commits story 3.4 before its design work.
- **(b) No.** For: nothing changes, and the minimums still guarantee usable targets. Against: screens stay inconsistent, and each new screen picks its own size from the range.
- **(c) Decide in story 3.4's spec.** For: decided with that story's design in front of Kevin, when the prototype's screens are being regrouped and their sizes are measured anyway; story 1.21 does not depend on the answer, because sizes stay on the screens' classes either way. Against: the question stays open for a while, and new screens in stories 1.16 to 1.19 and Epic 2 choose from today's sizes meanwhile.

Recommendation: **(c)**, ruled by Kevin on 2026-12-11. Story 1.21 keeps every size where it is whatever the answer. Until the ruling, rule 17 asks new screens to copy the size of the nearest existing control of the same kind.

## 9. What was not read, run or verified

**Measurements:**
- Section 3.1's figures are measured on the Epic 1 rules written out as one stream. The built app compresses each chunk separately, so the real saving per chunk may differ.
- Sections 3.2 and 3.3 are estimates. No `components.css` or component was written, and no build was run for this proposal.
- Section 2.1 sorts rules by class-name patterns, so a few rules may sit under the wrong kind. Section 2.2 was read from the rules themselves.

**Counts in section 2.6:**
- They are text searches over the 23 component files and `main.jsx`. A pattern written differently, for example a focus trap written without a constant named `FOCUSABLE`, would be missed.
- The `Field`, `Frame`, `useFocusOnMount` and `useDocumentTitle` definitions were read side by side; the dialog copies were read at the lines cited.
- After the second review, the `Message`, dialog, title and busy-button counts were corrected by reading the uses. About 20 inline focus-on-mount copies are an estimate: the build session converts only those that are the same effect with no dependencies.

**Not seen or not checked:**
- Story 1.15's Settings page has not merged, so it was not seen. It may add a kind of control, such as a toggle or a radio group.
- That the invite panel and My account contain no `select` or `textarea` was checked by search at `da87d8e`, not in the running app.
- Whether the browser tests already cover each dialog's Tab trap, Escape handling and focus on close was not checked fully. The review found one check, the invite panel's focus on close (`users-invite.spec.mjs:166`, `:170`), and section 5.8 leaves the rest to the build session.
- Story 1.15's Settings page will exist when story 1.21 is built. The story's Notes have the build session recount with it, under ruling R3.

**Not verified as written:**
- The focus-rule selector and its specificity were reasoned, not tried in a browser.
- The boundary test, the browser-test helper and the style-test case are proposals, not code.
- Whether Chromium's forced pseudo-states cover hover and `:focus-visible` as needed was not tried.

**Not run:** the app and its tests. Nothing under `site-studio/` was changed.

**Review:** this proposal was reviewed in two rounds, as section 10 records. The first round covered the classes; the second covered the components half, as revised before round two. The round-two fixes themselves, and the edits for decision 10 and the Settings recount, were checked by Claude but not by a further subagent. The text that will be applied after approval is not reviewed again.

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

The first round saw the classes-only draft. Kevin's rulings R1 to R4, and the components of sections 2.6 and 5.3 to 5.5, were added afterwards.

### Round two (2026-12-11)

The orchestrator asked for a review of the components half. A second review subagent read sections 2.6, 5.3 to 5.5, 5.7 to 5.9 and 6.1 to 6.7 against the code at `da87d8e`, reading each use. It ran on Opus 5.5 at medium effort, as Kevin instructed. It returned 11 findings, all applied:

| # | Severity | Finding | What changed |
|---|---|---|---|
| 1 | High | Only the session-ended dialog returns focus to where it was. My account's and the invite panel's parents send focus elsewhere (`AccountMenu.jsx:163-166`, `AdministrationPage.jsx:182-184`, checked by a browser test), and `AccountModal` focuses the page heading only on success. A shell that returned focus would have changed three dialogs. | No shell returns focus; it stays with each page. The rationale of CA-64 and section 5.5 was corrected: the mechanics state is the dialog layer and the native dialog's open state. |
| 2 | High | The four dialogs are two kinds. Two are native, isolating `<dialog>`s (`AccountModal`, already shared and used twice, and the session-ended dialog), and two are non-isolating panels. They also differ in Escape handling, in how they treat focus that has got outside, and in effect timing. | `DialogShell` was replaced by `ModalDialog` (generalising `AccountModal`, 3 uses) and `PanelDialog` (2 uses), each with only options that have a use. The unified traps and timing are listed as deliberate, invisible changes. `closesOthers` stays in the page. |
| 3 | Medium | `Message` was miscounted: the hidden-when-empty alert has 7 uses in 7 files, and the status lines are a different pattern. | `Message` was narrowed to that alert, with no `kind`; the status lines are left out (section 5.4). |
| 4 | Medium | A `Button` component adds almost nothing. The busy state is one attribute in 15 files (not 17), most are submit buttons, and pages guard with refs. | `Button` was dropped; buttons get the `ui-button` class only. |
| 5 | Medium | `Field` cannot keep today's DOM without a hint-position option, because set-up puts its hint after the error. `CodeField` and `PasswordField` fit as wrappers; `Heading` does not. | `hintAfterError` was added (used by set-up). The `TwoStepSetup.jsx` parts are described accordingly. |
| 6 | Medium | `usePageTitle` would lose sign-in's `enabled` option, and four inline copies were not counted. | It is now `usePageTitle(title, bodyClass, { enabled })`, counted 4 + 4. |
| 7 | Low | `useFocusOnMount` also has about 20 inline copies. | They are counted, and the inline copies that are the same effect convert. |
| 8 | Medium | The boundary test's deny-list missed root-level business modules, other state hooks, module-level bindings and storage APIs. | It is now an allow-list (section 5.9, story 1.10g), with the review question also asking about page data in refs. |
| 9 | Medium | The focus exception was worded differently in rule 17, the story and section 5.6. | Aligned: rule 17 names the one listed exception, and its removal waits for decision 10 or a change to the account menu. |
| 10 | Low | "Existing browser tests pass unchanged" conflicts with adding helper calls. | Now "existing assertions unchanged". |
| 11 | Low | The Note on story 3.3 (part 3.2) added scope: "the Epic 1 chips are moved onto it". | Softened: whether they move is decided in that story's spec. |

The review confirmed:
- `CardPage`: set-up's frame has the same elements and nesting as the other three.
- The `copyText` mechanics are the same in all three files.
- No part of `src/ui/` needs `shared/`.

**Also changed in this round, at the orchestrator's request:**
- Uniform sizes per control are no longer presumed in the Notes of story 3.4 or elsewhere. They are now open decision 10, where the recommendation is to decide in story 3.4's spec.
- The story's Notes have the build session recount with story 1.15's Settings page, and say how a new control kind is handled under ruling R3 without a new proposal.

## 11. Applied (2026-12-11)

Kevin approved the proposal at `fbb79b5` on 2026-12-11 with Claude's recommendations, answering "Yes" through the orchestrator session. Decision 9 (the Jira item) stayed open, and no Jira item was created while applying; Kevin later had it created as SCRUM-353 (see pull request 29, round 1, below). Section 6 was applied as written:

- **Epics parts** in `draft-0.7-working/`:
  - story 1.10g at the end of `partA.md`;
  - choices CA-62 to CA-66 in `choicesA.md`, each ruled "Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)";
  - standing rule 17 and the status bullet in `front.md`;
  - the history line in `back.md`;
  - `"1.10g": "1.21"` in `old-to-new.json`;
  - the Notes of story 1.10f and of parts 3.1a and 3.2 to 3.6.
- **`epics.md`** was reassembled with `assemble.py --write`: 0 problems, 11 epics, 177 stories and 2,462 criteria, with 9 notes. One note is about the new story: a chained-bullet note on story 1.21's `src/ui/` test bullet, the same kind the assembler gives stories 3.5, 7.2, 8.4, 9.4, 9.7, 9.10, 9.14 and 11.2. That bullet was left as written in section 6.1. The new story is published as 1.21.
- **UX 0.6**, section 11: the shared classes and components row, and the status line.
- **Architecture 3.4**: the status line, the version note, the `theme/` and `ui/` lines in section 10, the rule for implementers, and K26 in section 13.
- **`implementation-readiness.md`**: an addendum on shared classes and components. The gate was not run again.
- **`sprint-status.yaml`** was regenerated with `bmad-sprint-planning` (`sprint_plan.py generate`, through `uv run`). It gained one line, `1-21-shared-classes-and-components-for-the-app-s-screens: backlog`, and the generator's `last_updated` timestamp changed. No status changed, nothing was dropped, and 198 entries were kept.
- **The root `AGENTS.md`**, planning notes: architecture version 3.4, 177 stories, and stories 1.20 and 1.21. These notes had not been updated for the theme-tokens change either: they still said version 3.1 and 175 stories, with every story in backlog. All three facts were brought up to date.

Also changed in this proposal while applying it:
- The status line, the opening paragraph and section 8 now record the approval.
- The `<date>` placeholders in sections 6.4 and 6.7 were filled with 2026-12-11.
- CA-62 to CA-66 were all given the ruling text used by CA-59 to CA-61, "Yes (Kevin, sprint change proposal on shared component classes, 2026-12-11)". CA-64 included, so all five match.

Nothing under `site-studio/` was changed.

### Review of the applied text (2026-12-11)

One review subagent compared commit `b1b2235` with the approved text at `fbb79b5`. It ran on Opus 5.5 at medium effort, as Kevin instructed. It found section 6 applied verbatim at the right anchors, and confirmed:
- the renumbering in `epics.md`;
- that the check run would write the same `epics.md` that is on disk;
- the `sprint-status.yaml` diff;
- the `AGENTS.md` facts.

Its findings:

1. Section 11 wrongly said that none of the assembler's notes concerned the new text. Corrected above.
2. **Held at first, because it departs from the approved text.** The sentence appended to the Notes of story 3.5 (part 3.4) and story 3.7 (part 3.6) lists the same three examples in both: the tool menu, the layers tree and the inspector's tabs. In fact the plan workspace story introduces the tool menu and the layers tree, and the device inspector story introduces the tabs. The proposed fix is "such as the tool menu and the layers tree" for part 3.4, and "such as the inspector's tabs" for part 3.6, then reassemble. It was then applied in a later commit, as Claude's correction accepted on Kevin's instruction on 2026-12-11 (section 6.5).
3. CA-64's ruling text now matches CA-59 to CA-61, not section 6.2's "in the same form as CA-64". This is recorded above.
4. The `<date>` placeholders in section 6 were filled. This is recorded above.
5. The root `AGENTS.md` lacked the date of architecture 3.2, and still said that nothing is built. Fixed: 3.2 is dated 2026-11-20, and both sentences now point to `sprint-status.yaml` for build progress.

### Pull request 29, round 1 (2026-12-11)

The branch was opened as pull request 29, with the title "SCRUM-353 Planning: add story 1.21, shared classes and components". Kevin had the Jira story created as SCRUM-353, which settles decision 9. The first review round left 12 open threads: 4 from Codacy and 8 from CodeRabbit. Each was checked against the documents. All fixes are wording changes that remove a contradiction. None adds scope or changes a ruling.

| # | Thread | Verdict | Change |
|---|---|---|---|
| 1 | Rule 17 should allow the documented screen-specific variants | Fix, together with 6 and 7 | Rule 17 and the story now let a screen's stylesheet keep the colours the shared class leaves to it: a chip's status colours and the alternative field border colour (section 5.2). |
| 2 | The helper should be required for new screens too | Fix in rule 17 | Rule 17 now says "The screen's browser tests call the shared-class helper of story 1.10g", as check 2 of section 5.9 already intended ("each converted and new screen"). The story keeps it for the converted screens, because later screens are built in later stories. |
| 3 | Token-only wording against the dialog's approved padding and gap | Fix | The story now says the shared classes take every colour, shadow, radius, type size and focus ring from the tokens, keep the dialog's shared padding and gap as written because spacing has no tokens, and otherwise set no size. |
| 4 | The story's screen scope may omit a screen | Reject | The scope, "every screen of story 1.2 to story 1.15 and the account menu", is the same as story 1.20's and section 5.7's. No built screen falls outside it. The screens of stories 1.16 to 1.19 do not exist yet, and rule 17 covers them. |
| 5 | The K26 implementer rule requires a component for every kind | Fix | It now says "the shared component in `src/ui/` where there is one", as rule 17 does. |
| 6 | Chips keep their colours, but the screen stylesheet may hold only size, placement and layout | Fix (see 1) | |
| 7 | The same for the alternative field border colour | Fix (see 1) | Section 5.7 lists the same colours. |
| 8 | Readiness says "blocks nothing", but stories 1.16 to 1.19 come after 1.21 | Fix | The readiness addendum and sections 5.1 and 6.9 now state the order instead. |
| 9 | Fields the app focuses would take the 4 px ring | Fix | Rule 17 and the story now limit `ui-focus-target` to elements other than buttons and fields, as section 5.6 intends. A field focused by the app keeps its 2 px ring. |
| 10 | The review question should ask whether a part stores page data | Fix | Section 5.9 now asks whether any shared part stores page data, in a ref or in module state, and says that props passing page data in are expected. |
| 11 | The Jira handoff contradicted decision 9 | Fix | Sections 4, 7, 8, 11 and the status line now record SCRUM-353, which Kevin had created on 2026-12-11. The readiness addendum says the same. |
| 12 | Story 1.21 had no Jira key | No text change in `AGENTS.md` | The item now exists as SCRUM-353, and finding 11's fix removes the "pending" wording elsewhere. `AGENTS.md` itself never said the item was pending. |

`epics.md` was reassembled with 0 problems.

### Pull request 29, round 2 (2026-12-11)

CodeRabbit's review of `81879a2` opened two threads. Both point to one gap: the story said nothing changes in behaviour, yet section 5.3 lets the invite panel's Tab trap bring back focus that has got outside the panel, which it does not do today. On 2026-12-11 Kevin answered "Yes, named exception".

The exception is now named in every place that makes the no-change claim:
- story 1.21's Covers line, its dialog edge case and its Limits line;
- CA-65 in `choicesA.md` and in section 6.2;
- the status bullet in `front.md`;
- the readiness addendum;
- sections 5.3, 5.7 and 8 (decision 4).

Rule 17 and K26 make no such claim, so they are unchanged. The story's evidence and section 5.8 now say that a browser test covers this change, and that the DOM, accessibility-tree and computed-style comparisons do not.

The second thread quoted CA-65 as open. It was reading section 6.2's copy, which still showed "(open: Kevin)". That copy now shows the rulings as applied, with a note beside it.

`epics.md` was reassembled with 0 problems.

### Pull request 29, round 3 (2026-12-11)

CodeRabbit's review of `b04c16f` opened two wording threads, both fixed:
- **Scope.** The `front.md` status bullet, published as `epics.md` line 28, said story 1.21 covers "every Epic 1 screen". It covers the screens of stories 1.2 to 1.15 and the account menu; later Epic 1 screens come under rule 17. The bullet, the same sentence in the readiness addendum, and section 6.4's copy now say so.
- **Section 6.2's introduction** still said that every choice but CA-64 was open. It now says that all five carry Kevin's rulings.

No other "every Epic 1 screen", and no "open" left behind from before the approval, was found in the proposal, K26, the readiness addendum, the UX row or `AGENTS.md`. `epics.md` was reassembled with 0 problems.
