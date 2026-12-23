---
type: sprint-change-proposal
created: 2026-12-10
title: "Sprint change proposal: theme tokens for the app's styles"
date: 2026-12-10
workflow: BMAD Correct Course (bmad-correct-course), batch mode, run without stopping for answers
status: approved by Kevin on 2026-12-10 with Claude's recommendations for all nine decisions; applied the same day (section 11)
inputs: "PRD 1.2 with amendments 1.3 and 1.4; UX 0.6; architecture 3.2; epics draft 0.7 (175 stories); sprint-status.yaml; site-studio at origin/develop 15bd21a"
---

# Sprint change proposal: theme tokens for the app's styles

This proposal changes plans only. Kevin approved it on 2026-12-10 with Claude's recommendation for every decision in section 8, and its edits were applied the same day, as section 11 records. No file under `site-studio/` has been changed.

Story numbers in prose are the published numbers in `epics.md`. Inside the epics parts, stories carry their part ids, so the quoted edits use those: published 1.15 is part 1.10a, published 3.3 is part 3.2, published 3.4 is part 3.3.

## 1. Issue summary

**Trigger.** On 2026-12-10 Kevin asked: "i want to use theme tokens to reduce the amount of code and increase the speed of the app."

**Kind of change.** A new engineering requirement from the product owner. It is not a product requirement and adds no feature.

**Problem.** The app has no shared set of style values.

- `src/styles.css` defines five colour variables on `:root` (`--teal`, `--deep`, `--mint`, `--line`, `--muted`). They are used 41 times there and 29 times in six other files.
- The stylesheets written for Epic 1's screens use no variable at all, except the account menu. Their colours are typed out each time: 421 colour literals in 12 files.
- There are no variables for status colours, shadows, radii, type sizes, the focus ring, target sizes or stacking layers.
- The UX specification does not mention theme tokens.

Every new screen copies colours from the last one. Changing the teal, or fixing a contrast problem, means editing the same value in many files.

**When found.** Before story 1.15 (Settings) finishes. Epic 1 has 14 stories merged and five to go. Each later story adds stylesheets, so the cost of converting grows with every story.

## 2. The facts, measured at `origin/develop` (`15bd21a`)

All counts ignore comments. Colours are counted as hex, `rgb()`, `rgba()`, `hsl()` and `hsla()` values; `#fff` and `#ffffff` count as one distinct colour. Sizes are the files as stored in git (LF line endings).

### 2.1 Every stylesheet under `site-studio/src`

| File | Bytes | Gzip | Colour literals | Distinct colours | `var(--` uses |
|---|---:|---:|---:|---:|---:|
| **Epic 1 screens** | | | | | |
| `admin/administration.css` | 15,718 | 3,695 | 115 | 23 | 0 |
| `account/account.css` | 7,546 | 2,171 | 60 | 23 | 0 |
| `admin/invitation.css` | 7,542 | 1,862 | 60 | 16 | 0 |
| `account-menu.css` | 5,556 | 1,668 | 37 | 19 | 14 |
| `admin/signin.css` | 4,939 | 1,549 | 32 | 12 | 0 |
| `admin/activity.css` | 3,728 | 1,245 | 24 | 11 | 0 |
| `admin/setup.css` | 2,736 | 937 | 22 | 11 | 0 |
| `projects/projects.css` | 2,080 | 876 | 20 | 12 | 0 |
| `projects/projectsList.css` | 2,829 | 1,148 | 19 | 14 | 0 |
| `projects/project-page.css` | 1,925 | 757 | 12 | 8 | 0 |
| `account/twoStepRequired.css` | 1,927 | 807 | 11 | 8 | 0 |
| `admin/resetNotice.css` | 1,349 | 748 | 9 | 8 | 0 |
| *Epic 1 subtotal (12 files)* | *57,775* | | *421* | *40* | *14* |
| **Prototype screens** | | | | | |
| `styles.css` | 45,016 | 10,091 | 306 | 259 | 41 |
| `review.css` | 8,095 | 1,959 | 53 | 45 | 0 |
| `combined-coverage.css` | 7,188 | 1,864 | 60 | 50 | 0 |
| `project-panels.css` | 6,424 | 1,786 | 63 | 46 | 0 |
| `revisions.css` | 6,259 | 1,763 | 44 | 36 | 0 |
| `workflow.css` | 6,159 | 1,962 | 51 | 49 | 1 |
| `floors.css` | 5,672 | 1,576 | 54 | 47 | 7 |
| `capacity.css` | 5,396 | 1,437 | 45 | 38 | 0 |
| `coverage-ui.css` | 4,681 | 1,411 | 34 | 25 | 5 |
| `survey.css` | 3,704 | 1,126 | 23 | 19 | 0 |
| `barriers.css` | 3,623 | 970 | 30 | 19 | 1 |
| `routes.css` | 3,546 | 1,054 | 30 | 19 | 1 |
| `materials-estimate.css` | 2,317 | 781 | 18 | 17 | 0 |
| `zones.css` | 2,304 | 798 | 19 | 17 | 0 |
| `report-export.css` | 2,063 | 751 | 15 | 15 | 0 |
| `dori.css` | 1,798 | 728 | 13 | 13 | 0 |
| *Prototype subtotal (16 files)* | *114,245* | | *858* | | *56* |
| **All 28 files** | **172,120** | **47,520** | **1,279** | **664** | **70** |

The orchestrator's counts (115, 60, 60, 32, 24, 22, 11, 8 and 37 for the account menu) match, except `resetNotice.css`, which has 9 colour literals, not 8 (one is an `rgba()` shadow).

**Two different palettes.** The 12 Epic 1 files share a small, consistent palette: 40 distinct colours. The 16 prototype files use 624 more, mostly one-off near-duplicates (`#7a8a7e`, `#7b8b80`, `#7c8c80` and so on). The prototype's variables do not match the Epic 1 values:

| Prototype variable | Value | Nearest Epic 1 value |
|---|---|---|
| `--teal` | `#007e73` | `#007e73`, the same |
| `--deep` | `#006c63` | `#006c63`, the same |
| `--line` | `#e1e6e3` | `#e1e6e3` is used twice; the usual Epic 1 border is `#d9e0db` |
| `--mint` | `#e5f3ef` | `#eaf6f1` |
| `--muted` | `#71807d` | `#4f5b57` |

`:root` also sets the page text to `#182c2c`; Epic 1 text is `#17231f`.

### 2.2 Repeated values other than colour

| Kind | All files: uses, distinct values | Epic 1 files: uses, distinct values | Most used in Epic 1 |
|---|---|---|---|
| Spacing (padding, margin, gap) | 1,028 uses, 38 values | 354 uses, 27 values | 16px ×45, 12px ×44, 10px ×36, 8px ×36, 14px ×35, 6px ×29, 18px ×26 |
| Radius | 211, 13 | 70, 6 | 8px ×45, 10px ×9, 6px ×6, 14px ×4, 999px ×4, 12px ×2 |
| Font size | 433, 24 | 120, 13 | 14px ×28, 16px ×25, 15px ×18, 13px ×12, 24px ×9 |
| Font weight | 141, 9 | 132, 3 | 700 ×71, 600 ×60 |
| Box shadow | 25, 23 | 6, 4 | 0 18px 48px `#183c2240` ×2, 0 10px 30px `#183c2224` ×2 |
| Focus outline | | 43 × `outline:2px solid #007e73` | offset 2px ×27, 4px ×18 |
| Minimum heights | | 44px ×20, 40px ×9, 32px ×8, 36px ×4, 24px ×3 | |
| Stacking layers | | 7 uses, 6 values | 760, 800, 1200, 4000, 4900, 5000 |

Spacing in the Epic 1 files is not on a regular scale (6, 10, 14, 18 and 22 px are all common), so spacing tokens could not preserve every screen's look with a short scale.

Repeated rules: in the Epic 1 files, 9,056 of 48,382 bytes of rules (19%) are rule bodies that appear more than once under different class names, such as the same button or field style. Across all files the figure is 14,003 of 158,911 bytes (9%).

### 2.3 How styles reach the page

`npm run build` in `site-studio/` (Vite 7, run with the installed `node_modules`; see section 9) emits 9 CSS files:

| Built file | Raw | Gzip (Vite) | When it loads |
|---|---:|---:|---|
| `index-*.css` | 133,463 | 30,010 | Every page, render-blocking `<link>` in `index.html`. It holds `styles.css`, every prototype sheet, Leaflet's 14.8 KB stylesheet, the account menu, `signin.css` and `resetNotice.css`. |
| `AdministrationPage-*.css` | 16,008 | 2,820 | When Administration opens |
| `invitation-*.css` | 6,951 | 1,570 | Invitation, invite panel, recovery, reset pages |
| `account-*.css` | 6,362 | 1,580 | My account, two-step set-up |
| `SetupPage-*.css` | 2,586 | 850 | Set-up |
| `ProjectsPage-*.css` | 2,103 | 730 | Projects list |
| `TwoStepRequiredDialog-*.css` | 1,592 | 620 | The two-step-required dialog |
| `ProjectPage-*.css` | 1,562 | — | Project page |
| `CreateProjectForm-*.css` | 1,438 | — | Create project form |
| **All CSS** | **172,065** | **≈39,300** | |

For comparison, every page also loads `index-*.js`: **1,108,030 bytes raw, 322,780 gzip**. The PDF library (501 KB raw, 150 KB gzip) loads only when needed.

## 3. Kevin's two goals, answered plainly

### 3.1 Does moving to tokens reduce the amount of code?

**No. On its own it makes the CSS slightly larger, and leaves the compressed size about the same.**

A token name is longer than the colour it replaces: `var(--color-accent)` is 19 characters, `#007e73` is 7. I replaced every colour literal in the built CSS with a `var()` of a realistic, unique name and measured:

| Scope | Raw before → after | Gzip before → after |
|---|---|---|
| All built CSS | 172,065 → 185,640 (+7.9%) | 39,275 → 39,002 (−0.7%) |
| Epic 1 page stylesheets | 38,602 → 41,831 (+8.4%) | 9,258 → 9,317 (+0.6%) |

Add the token file itself: about 1.5 KB raw, about 0.6 KB gzip, for the roughly 60 tokens of section 5.

Gzip already compresses repeated literals well, so there is little left to gain. What would reduce the amount of CSS is something different, listed in section 3.3 as finding F2: shared classes for buttons, fields, panels and the focus ring instead of copies of the same rules.

What does shrink is the code a person must change. Changing the teal today touches 102 literals in 16 files. With tokens it is one line. A contrast fix in story 3.4 becomes a change to a token's value, not a search through every file.

### 3.2 Does it make the app faster?

**No measurable difference, either loading or running.**

- **Loading.** The compressed CSS stays about the same size, as above. All CSS is about 39 KB compressed, against 323 KB of JavaScript on every page. Even a 10% saving in CSS would be under 1% of what the page downloads.
- **Running.** Browsers resolve custom properties while computing styles, once per element. About 60 properties on `:root` cost nothing a person could notice. I did not measure this in a browser. It is a conclusion from how browsers handle custom properties and from the sizes above, not a timing.

The real benefits are these:

- One place to change a colour, shadow, radius or layer.
- New screens use the same values, so they look the same without copying.
- Story 3.4's contrast fixes become value changes in one file, checked once.
- A later dark or high-contrast theme becomes possible by redefining the tokens. Nothing plans one.
- Stacking layers stop colliding by accident. Today 4000, 4900 and 5000 are chosen per file.

### 3.3 What would actually improve speed or size (separate findings, not part of this change)

- **F1. Every page downloads the whole map workspace.** `src/main.jsx` imports `App.jsx` (the prototype's map, coverage, Leaflet and every panel) directly, not on demand. So the sign-in, set-up, invitation and Administration pages all load the 1.1 MB (323 KB compressed) main script and the 133 KB stylesheet. Leaflet's code and its stylesheet are confirmed in the initial files. Loading the workspace only when a project opens should cut the first load of every page outside a project by a large share. The share was not measured. This is the change that serves "increase the speed of the app". It deserves its own proposal or story; it fits beside Epic 3's frame work (story 3.1, story 3.2: "each loaded when first opened") or as a small story now.
- **F2. Shared component classes.** 19% of the Epic 1 rule bytes are repeated rule bodies, and the focus ring is written out 43 times. One set of classes for buttons, fields, chips, panels and dialogs, and one `:focus-visible` rule, would cut that CSS. Because gzip already shrinks repeats, the saving in transfer is small, probably 1 to 2 KB compressed (estimated, not measured). Its main value is consistency, like tokens. It changes markup in every Epic 1 screen, so it carries more risk than tokens. It could follow this story, or be left to Epic 3's component work.
- **F3. The prototype's 624 near-duplicate colours.** These are a consistency problem, not a speed one. Merging them changes how the prototype screens look slightly, so it belongs in story 3.4, which changes those screens' colours for contrast anyway.
- **F4. Contrast, for story 3.4.** The prototype's `--muted` (`#71807d`) is used for text three times and reaches 4.13:1 on white, below the 4.5:1 of UX section 10. In the Epic 1 files, `#6f7c77` (4.35:1) is used only for control borders, where 3:1 applies, so it passes. One Epic 1 pair falls just short. Teal (`#007e73`) on the pale teal background (`#eaf6f1`) is 4.48:1, below the 4.5:1 that UX section 10 and story 3.4 require for normal-size text. This is a likely failure wherever it is used for text, such as hovered links and chips; where exactly it is used was not checked. Teal on white is 4.96:1. Every other Epic 1 text colour checked is above 5:1, and most are above 6:1. Story 3.4 is where these readings are recorded and fixed, by changing a token's value.

## 4. Impact analysis (checklist results)

**1. Trigger and context**
- [x] 1.1 Trigger: Kevin's request of 2026-12-10, while story 1.15 is mid-build. No story failed.
- [x] 1.2 Kind: a new engineering requirement. The problem is in section 1.
- [x] 1.3 Evidence: section 2.

**2. Epics**
- [x] 2.1 Epic 1 can still be completed as planned.
- [!] 2.2 One story is added at the end of Epic 1 (published 1.20, part id 1.10f). It converts the Epic 1 stylesheets.
- [!] 2.3 Epic 3: story 3.3 (status language) takes its colours from the status tokens. Story 3.4 (readable text and contrast) makes its colour fixes through token values and merges near-duplicate colours. Both gain one Notes sentence. Later epics are bound by a new standing rule 16.
- [x] 2.4 No epic becomes obsolete, and none is needed.
- [!] 2.5 Order: the new story is built right after story 1.15 merges and before story 1.16 (decision 2). The published order stays as it is.

**3. Artifacts**
- [x] 3.1 PRD: no change. Tokens are an engineering practice. NFR-3 is unchanged; tokens make it easier to meet.
- [!] 3.2 Architecture: section 10 gains the token file in the code layout and one rule for implementers; section 13 gains K25; the version line moves to 3.3. No component, data or API changes.
- [!] 3.3 UX: section 10 gains a row naming the token file as where the visual foundation's values live. No screen, flow or component changes.
- [!] 3.4 Other: `site-studio/AGENTS.md` gains the rule for new styles (done by the story itself). A new Node test runs with the existing unit tests, so CI is unchanged. Jira needs a new SCRUM item (see section 7).

**4. Path forward**
- [x] 4.1 Direct adjustment: viable. Effort low, about one to two days. Risk low, given the checks in section 5.4.
- [x] 4.2 Rollback: not viable. No merged story is wrong; reverting gains nothing.
- [x] 4.3 PRD MVP review: not needed. Scope is unaffected.
- [x] 4.4 Selected: direct adjustment, option (a) with the prototype's files handled as in option (c) (section 5.1).

**5. Proposal components:** [x] 5.1 to 5.5 are covered in sections 1 to 7.

**6. Final review and handoff**
- [x] 6.1 and 6.2: reviewed; see section 10.
- [!] 6.3 Kevin's approval: not obtained. This run stops at the proposal.
- [!] 6.4 `sprint-status.yaml`: one line, given in section 6.7, applied only after approval.
- [!] 6.5 Handoff: section 7.

## 5. Recommended approach

### 5.1 Where the work goes

| Option | What it means | For | Against |
|---|---|---|---|
| **(a) A new story now** | Define the tokens and the rule, and convert every Epic 1 stylesheet (including story 1.15's) with no visual change. | The conversion is small now: 13 files, about 450 literals, 40 colours. It grows with every story: stories 1.16, 1.17 and 1.19 each add screens. Every later screen starts on tokens. Story 3.4's contrast work becomes value changes. One reviewable change with one clear proof. | A story with nothing a user can see. One more Jira item. Built out of published order, or the epic is renumbered. |
| (b) Fold into story 3.3 or 3.4 | Epic 3 defines the tokens and converts everything. | No new story. Story 3.4 changes colours anyway. | Epic 3 starts after all 20 stories of Epic 2, so about 25 more stories write literals first. A no-change refactor mixed with deliberate colour changes is hard to verify: a changed pixel could be either. Story 3.4 becomes large. |
| (c) Tokens and rule now, convert on touch | Define the tokens and the rule now. Convert a stylesheet only when a story next changes it. | Cheapest now. | A mixed state for a long time. Every story's diff carries unrelated conversions. Some Epic 1 screens (sign-in, set-up) may not be touched again for many stories. The test needs a long per-file list. |

**Recommendation: (a) for the Epic 1 stylesheets, (c) for the prototype's.**

- The Epic 1 files share one palette of 40 colours, so they convert cleanly with exact values.
- The prototype's 16 files have 624 near-duplicate colours. Converting them exactly would need hundreds of tokens and achieve nothing. Those screens are rebuilt from Epic 2 on (story 3.5 regroups the plan workspace, for example) and recoloured by story 3.4. Each is converted when a story rebuilds it.
- Until then the prototype files stay on a list in the test, each with its current count of colour literals. The count may only go down: a ratchet.

### 5.2 Avoiding a collision with story 1.15

Story 1.15 is mid-build on the local branch `story/1.15` and its build branches. Its spec 6 adds the Settings page with "the page, client and styles": a new stylesheet or additions to `administration.css`.

- The new story starts from `develop` only after story 1.15's pull request has merged.
- Its conversion includes whatever stylesheet story 1.15 added or changed.
- Nothing in this proposal touches `site-studio/` before then, so story 1.15 needs no change.
- If story 1.16 has started by the time this story is built, the two would touch the same files. The orchestrator then runs them one after the other, not side by side.

### 5.3 The token set

**Where.** One file, `site-studio/src/theme/tokens.css`, defining custom properties on `:root, ::backdrop`.

- It is imported in `src/main.jsx` right after `invitationAddress.js`, whose import must stay first (it clears link secrets from the address before anything else runs). That puts it in the render-blocking stylesheet.
- The PDF import harness is a second entry point that loads the app's styles. `site-studio/qa/pdf-import-harness.html` loads `qa/pdf-import-harness.jsx`, which imports `../src/styles.css` directly and never loads `main.jsx`. That file must also import `../src/theme/tokens.css`, before `styles.css`; otherwise, once the five prototype variables move to the token file, the harness's buttons lose `--teal` and the others.
- There is no other entry point. `index.html` loads only `main.jsx`. The two `App-before-*.jsx` files in `qa/backups/` are old copies that no page loads. The harness's own inline `<style>` in its HTML keeps its literals, because the token test reads only `.css` files under `src/`.
- Where it falls in that stylesheet does not matter. Custom properties on `:root` are resolved after the whole cascade, so `App.jsx`'s prototype stylesheets, bundled before it, still see the tokens.
- The page stylesheets loaded on demand rely on it. That is safe, because `index-*.css` always loads first, from a `<link>` in `index.html`.
- `::backdrop` is named as well as `:root`. Browser versions released before about early 2024 did not pass `:root`'s custom properties to `::backdrop` (this date is from memory and was not checked). There, the opaque backdrop of the session-ended sign-in dialog, which is opaque on purpose (`signin.css`), and the two-step dialog's backdrop would turn transparent. The static check cannot see this, so the computed-style run includes both backdrops.

**Values.** Every value is one the app uses today, so no screen changes. Near-duplicates (for example two control-border greys, `#6f7c77` and `#6b7671`) stay separate tokens. Merging them is story 3.4's job (decision 5).

**Colour roles (36 tokens, every distinct colour of the Epic 1 files):**

| Token | Value | Used today for |
|---|---|---|
| `--color-surface` | `#ffffff` | panels, fields, buttons (52 uses) |
| `--color-page` | `#fafbf9` | page background; also the prototype's `:root` background |
| `--color-surface-sunken` | `#f6f8f6` | quiet chips and notices |
| `--color-backdrop-solid` | `#eef3f1` | the opaque backdrop of the sign-in and two-step dialogs |
| `--color-backdrop` | `#17231f66` | the dimmed backdrop of dialogs |
| `--color-text` | `#17231f` | body text (41 uses) |
| `--color-text-lead` | `#26322e` | lead text in Activity and Administration |
| `--color-text-secondary` | `#36413d` | secondary text |
| `--color-text-muted` | `#4f5b57` | hints and rules |
| `--color-border` | `#d9e0db` | panel and section borders (23 uses) |
| `--color-border-subtle` | `#e1e6e3` | table rules |
| `--color-control-border` | `#6f7c77` | field and button outlines |
| `--color-control-border-alt` | `#6b7671` | field outlines in Activity and user detail |
| `--color-accent` | `#007e73` | teal: actions, links, focus ring, selection (76 uses) |
| `--color-accent-hover` | `#006c63` | primary buttons on hover |
| `--color-accent-text` | `#005a52` | teal text and chip outlines |
| `--color-accent-text-strong` | `#004d46` | teal status text |
| `--color-accent-soft` | `#eaf6f1` | hover and selected backgrounds |
| `--color-accent-softer` | `#f3faf8` | notices, the current session |
| `--color-accent-panel` | `#f2f8f5` | step and reset-link panels |
| `--color-accent-border-soft` | `#89bdb1` | the account trigger on hover |
| `--color-accent-border-softer` | `#9cc9c0` | the reset notice outline |
| `--color-success-text` | `#14532d` | success text and outlines |
| `--color-success-soft` | `#ecf7ef` | success chip background |
| `--color-danger-text` | `#8a1c12` | error text (26 uses) |
| `--color-danger` | `#b42318` | error outlines, destructive buttons |
| `--color-danger-hover` | `#912018` | destructive buttons on hover |
| `--color-danger-strong` | `#6b1d14` | deactivated state, "this is you" |
| `--color-danger-text-alt` | `#9a2b1f` | the two-step dialog's error |
| `--color-danger-soft` | `#fff5f4` | error backgrounds |
| `--color-danger-soft-alt` | `#fdf1ef` | failed and deactivated chips |
| `--color-warning-text` | `#5c4000` | warning chip text |
| `--color-warning-text-alt` | `#7a4d00` | "unsaved" text |
| `--color-warning` | `#8a5a00` | warning outlines and text |
| `--color-warning-border` | `#6a4a00` | warning chip outlines |
| `--color-warning-soft` | `#fff8eb` | warning backgrounds |

**Shadows (4):** `--shadow-dialog` (`0 18px 48px #183c2240`), `--shadow-card` (`0 10px 30px #183c2224`), `--shadow-menu` (`0 10px 30px #183c2230`), `--shadow-toast` (`0 6px 20px rgba(23,35,31,.18)`).

**Status colours.** The success, danger and warning tokens above are the status colours that exist today. Story 3.3 (status language) uses them and adds any it lacks, such as the purple for overlap, as tokens with role names.

**Radii (6):** `--radius-sm` 6px, `--radius` 8px, `--radius-md` 10px, `--radius-lg` 12px, `--radius-xl` 14px, `--radius-pill` 999px.

**Type sizes (only those UX section 10 names, plus headings):** `--text-xs` 12px, `--text-sm` 13px, `--text-base` 14px, `--text-field` 16px, `--text-h3` 18px, `--text-h2` 22px, `--text-h1` 28px.

- 15, 17, 20, 21, 24 and 26 px are also used. They stay as written until story 3.4 settles the scale, because mapping them to a token would change text sizes. Heading tokens follow role, not frequency: 24 px (9 uses) is used for several roles and gets no token yet.
- A token is used where its role fits, not wherever its value matches. For example, 16 px desktop text does not take `--text-field`, and a 44 px desktop height does not take `--target-field`, so story 3.4 can change one without moving the other.

**Focus ring:** `--focus-ring` (`2px solid var(--color-accent)`), `--focus-offset` (2px), `--focus-offset-wide` (4px).

**Targets:** `--target-field` 44px, `--target-desktop` 32px, `--target-dense` 24px, the three of UX section 10.

**Layers (6, today's values):**

| Token | Value | Used by |
|---|---|---|
| `--layer-notice` | 760 | the reset notice |
| `--layer-header` | 800 | the header while the account menu is open |
| `--layer-menu` | 1200 | the account menu |
| `--layer-dialog` | 4000 | the My account and invite dialogs |
| `--layer-modal` | 4900 | the two-step-required dialog |
| `--layer-session` | 5000 | the session-ended sign-in dialog |

The prototype's own layers stay as written until its screens are converted: 410 to 600 and 2000 in `styles.css`, 700 and 1200 in `workflow.css`, and 1 in `project-panels.css`. `workflow.css`'s 1200 equals the account menu's. Whether the two can overlap was not checked; the conversion of `workflow.css` settles it.

**Spacing: no tokens in this change** (decision 4). Epic 1 uses 27 spacing values, not a scale. Tokens that keep every value would be a renamed list of pixel sizes, with no consistency gained. A spacing scale is worth defining when a design pass sets one.

**The prototype's variables** move into the token file with their present values. `--teal` becomes `var(--color-accent)`, `--deep` becomes `var(--color-accent-hover)` and `--line` becomes `var(--color-border-subtle)`. `--mint` (`#e5f3ef`) and `--muted` (`#71807d`) keep their own values, marked as the prototype's, for story 3.4 to merge.

### 5.4 The rule for new styles, and how it is checked

**The rule (standing rule 16).**

- No colour literal and no shadow literal in any stylesheet except the token file.
- Radii, type sizes, the focus ring, targets and layers use the token whose role fits the use.
- A colour the tokens lack is added to the token file under a name that says its role.

**The check.** A Node test, `site-studio/tests/style-tokens.test.mjs`, runs with the existing unit tests (`npm test`), so it needs no new dependency and no CI change.

- It reads every `.css` file under `site-studio/src`.
- It fails on a colour literal (hex, `rgb()`, `rgba()`, `hsl()`, `hsla()`, or a named colour other than `transparent`, `currentColor` and `inherit`) outside the token file. A literal used as a fallback inside `var()` counts.
- It fails when a file on its list of prototype stylesheets has more than the count recorded for it. The recorded counts are taken by the test's own rules, so they include named colours and fallbacks. Section 2.1's figures do not: the prototype files also hold `white` in ten files and colour fallbacks such as `var(--teal,#007e73)` in five. One of those fallbacks, `var(--teal, #217967)` in `barriers.css` and `routes.css`, even differs from the token.
- It fails on any `var(--…)` that the token file does not define, whether or not a fallback is given. A typo then cannot pass behind a fallback.
- The one Epic 1 fallback, `var(--teal,#007e73)` in `account-menu.css`, is removed by the conversion.

A lint tool such as Stylelint could do the same. It would add a dependency and a configuration for one rule, so the small test is recommended (decision 6).

**Colour literals in JavaScript** (about 170, in 14 files) are not part of this change, and the test does not read JavaScript. They include:

- device-type, DORI and cable colours held as data (`catalog.js`, `dori.js`, `cables.js`);
- drawing on the map canvas (`MapCanvas.jsx`) and PDF and report output (`designReport.js`, `reportPaper.js`, `reportPlan.js`);
- SVG fills and inline styles in the prototype's components (`RevisionLayout.jsx`, `EquipmentPanel.jsx`);
- the QR code's black and white, the white tick in `MyAccount.jsx`, and the logo's own colours in `BrandMark.jsx`;
- the load-failure message in `main.jsx`, drawn with inline styles on purpose.

Those in prototype components are converted, where CSS can reach them, when their screens are rebuilt.

### 5.5 Showing "no visual change"

| Method | What it proves | Cost | Recommended |
|---|---|---|---|
| **Static equivalence** | A script builds the app before and after. In each build it resolves every `var(--x)` with that build's own definitions: before, the five prototype variables on `styles.css`'s `:root`; after, the token file. It follows aliases such as `--teal: var(--color-accent)` and normalises values (for example `#fff` and `#ffffff`). It then sets every custom-property declaration aside and compares the two builds rule by rule: they must be identical. Separately, it checks that the five prototype variables (`--teal`, `--deep`, `--mint`, `--line`, `--muted`), which move from `styles.css`'s `:root` rule to the token file, resolve to the same values in both builds. Their declarations are the only change excluded from the rule comparison. | A short script, under an hour. Exact and fast. It catches every wrong token. | Yes, as the main proof. |
| **Computed-style check** | A one-off Playwright run in desktop Chromium, against the build before and after. It opens each Epic 1 screen in its usual state and records each element's computed colours, borders, outline, shadow, radius, font and spacing. The two records must match. | About half a day: one helper, reusing the existing browser-test sign-in helpers. Run once; not kept. | Yes, as a check on what the static proof cannot see: the order of imports and the cascade. |
| Screenshots (`toHaveScreenshot`) | Pixels match. | Baselines differ between Windows and CI's Linux fonts. They must be kept up to date with every later screen change, and they fail on noise. | No. |

**Recommendation: both of the first two (decision 7).**

- The static check is recorded in the pull request.
- The computed-style run is recorded as the story's evidence.
- Neither becomes a permanent test. The permanent guard is the token test of section 5.4.

### 5.6 Effort and risk

- **Effort:** one to two days.
  - The conversion is mostly mechanical, by script, with hand-checking of names: about 450 literals in 13 files.
  - The token test is about 60 lines.
  - The two proofs take about half a day together.
- **Risk:** low.
  - Wrong-token mistakes are caught exactly by the static check.
  - Cascade and import-order mistakes are caught by the computed-style run.
  - The main schedule risk is a collision with stories 1.15 and 1.16, handled in section 5.2.

## 6. Detailed change proposals

Each block gives the text as it is now and as it would read. Nothing here has been applied.

### 6.1 Epics: new story (end of `partA.md`, after part 1.10e; published 1.20)

Inserted after the last line of story 1.10e's Notes, which is:

> Notes: Story 1.1 declares every route with its schema, and story 1.7a gives every route its class and adds the `via` field; this story adds the caller kind that uses them. … From Epic 2 on, standing rule 2 makes each story test its routes with both kinds of token.

New text:

```markdown
### Story 1.10f: Theme tokens for the app's styles

As a designer, I want the app's colours and shared style values defined once, so that a change made in one place reaches every screen and new screens match the old ones.

Covers: UX section 10 (visual foundation), NFR-3 (makes story 3.3's contrast fixes value changes), architecture K25. Screens: every screen of story 1.2 to story 1.10a, unchanged in appearance.

**Core behaviour**
- One stylesheet, `site-studio/src/theme/tokens.css`, defines the theme tokens as custom properties on `:root` and `::backdrop`: colour roles, status colours, shadows, radii, type sizes, the focus ring, target sizes and layers. Every entry point that loads the app's stylesheets imports it: `src/main.jsx` and the PDF import harness `qa/pdf-import-harness.jsx`. (CA-59)
- The stylesheets of every screen built in story 1.2 to story 1.10a, and of the account menu, take every colour and shadow from the tokens, and their radii, type sizes, focus ring, targets and layers from the token whose role fits the use, where there is one. Type sizes with no token (15, 17, 20, 21, 24 and 26 px), and other values whose role no token names, stay as written. Converted stylesheets keep no colour fallback inside `var()`.
- The prototype's five variables (`--teal`, `--deep`, `--mint`, `--line`, `--muted`) move to the token file with their present values.
- `site-studio/AGENTS.md` states standing rule 16 for new styles.

**Refusals and edge cases**
- A test over every stylesheet under `site-studio/src` fails when a stylesheet other than the token file contains a colour literal, a named colour or a colour fallback inside `var()`, unless it is on the test's list of prototype stylesheets. (CA-61)
- The same test fails when a listed prototype stylesheet holds more of them than the count recorded for it. (CA-61)
- The same test fails when a stylesheet uses a token that the token file does not define, with or without a fallback.
- The opaque backdrop of the session-ended sign-in dialog, and the two-step-required dialog's backdrop, keep their colour in desktop Chromium and in WebKit with an iPhone viewport.
- This story converts no colour in JavaScript. Map, device-type, DORI and cable colours in the drawing modules, PDF and report output, the QR code, the logo, SVG fills and inline styles in the prototype's components, and the load-failure message in `main.jsx` keep their literals.

**Limits and values**
- Every token's value is one the app used before the story, so no screen changes appearance. (CA-60)
- No spacing tokens are added. (CA-59)

**Evidence to record**
- The static equivalence check: with every `var()` in each build resolved by that build's own definitions, and custom-property declarations set aside, the built CSS after the story equals the built CSS before it, rule by rule; and the five prototype variables moved out of `styles.css` resolve to the same values before and after. (CA-60)
- A computed-style comparison in desktop Chromium of each converted screen in its usual state, including each dialog's `::backdrop`, before and after, with no difference. (CA-60)
- The size of the built CSS before and after, raw and compressed.

Notes: Built after story 1.10a merges, so that its stylesheets are included. Left to later stories: the prototype's stylesheets, each converted when a story rebuilds its screen and then removed from the test's list (standing rule 16); merging near-duplicate colours, and the contrast fixes, made through token values (story 3.3); status colours the status language needs beyond today's (story 3.2). No dark or high-contrast theme is planned; the tokens make one possible.
```

### 6.2 Epics: choices (`choicesA.md`, after CA-58)

```text
CA-59 | 1.10f | value | One token file, `src/theme/tokens.css`, holding 36 colour tokens (every distinct colour of the Epic 1 stylesheets, near-duplicates kept apart), 4 shadows, 6 radii, 7 type sizes, the focus ring, 3 target sizes and 6 layers, named by role, with today's values; no spacing tokens | Spacing tokens too; or merge near-duplicates now | Exact values keep every screen as it is; Epic 1 spacing is not on a scale (sprint change proposal 2026-12-10, section 5.3) | Open (Kevin)
CA-60 | 1.10f | value | "No visual change" is shown by a static equivalence check of the built CSS and a one-off computed-style comparison in desktop Chromium; no screenshot tests | Screenshot comparison | Screenshots differ between Windows and CI fonts and must be maintained; the two checks are exact (proposal, section 5.5) | Open (Kevin)
CA-61 | 1.10f | decide | A Node test with the unit tests refuses colour literals outside the token file; the prototype's stylesheets are listed with their current counts, which may only fall | Stylelint; or convert the prototype's stylesheets now | No new dependency; the prototype's 624 near-duplicate colours are recoloured by story 3.4, the contrast story, and rebuilt in later epics (proposal, section 5.1) | Open (Kevin)
```

The class word is `decide`, the only form `assemble.py` accepts for a decision. When the proposal is applied, each "Open (Kevin)" becomes Kevin's ruling in the form CE-41 to CE-47 use, for example "Yes (Kevin, sprint change proposal on theme tokens, ‹date›)", or the changed value he chose.

### 6.3 Epics: standing rule 16 (`front.md`, after standing rule 15)

Now, the last standing rule ends:

> 15. … A criterion that names a real device, another browser or a deployed installation is still checked there (story 10.3b). (Architecture K24.)

Added after it:

```markdown
16. In every story built after story 1.10f, including story 1.10b to story 1.10e when they are built after it, stylesheets take every colour and shadow from the theme tokens in `site-studio/src/theme/tokens.css`, and radii, type sizes, the focus ring, target sizes and layers from the token whose role fits the use, never from a token that only happens to have the same value. A story that needs a value the tokens lack adds a token named for its role. A story that rebuilds a prototype screen converts that screen's stylesheet and removes it from the token test's list. Colour literals in JavaScript are kept to what CSS cannot reach (story 1.10f). (Architecture K25.)
```

Standing rule 5 is unchanged. It sets what the values must achieve; rule 16 sets where they live.

### 6.4 Epics: status line and history (`front.md` and `back.md`)

`front.md`, a new bullet after "**Browser tests added (K24):** …":

```markdown
- **Theme tokens added (K25):** on ‹date of approval› Kevin approved the [sprint change proposal on theme tokens](../../sprint-change-proposal-2026-12-10-theme-tokens.md). Story 1.10f defines the tokens and converts Epic 1's stylesheets with no visual change; standing rule 16 binds later stories; the Notes of story 3.2 and story 3.3 were adjusted. Choices CA-59 to CA-61 carry Kevin's rulings. No story was renumbered. Not independently reviewed.
```

`back.md`, a new line after "- **Draft 0.7, revised 2026-11-20 for browser tests:** …":

```markdown
- **Draft 0.7, revised ‹date› for theme tokens:** through `bmad-correct-course` Kevin approved shared theme tokens (architecture K25): story 1.10f, standing rule 16, and Notes in story 3.2 and story 3.3.
```

### 6.5 Epics: story 3.3 and story 3.4 (`partB.md`, part ids 3.2 and 3.3)

Story 3.2 (published 3.3, status language), Notes. Now:

> Notes: Left to later stories, which use these components: totals with unknown inputs (story 4.4 and story 4.5); approval states (story 4.6c); condition on devices (story 6.1).

After:

> Notes: The component takes its colours from the status tokens of story 1.10f and adds any it needs as tokens. Left to later stories, which use these components: totals with unknown inputs (story 4.4 and story 4.5); approval states (story 4.6c); condition on devices (story 6.1).

Story 3.3 (published 3.4, readable text), Notes. Now:

> Notes: Left to later stories: the 44 px touch targets of the field shell (story 5.1a). Screens added later meet these rules under standing rule 5. The axe checks of standing rule 15 cover each new screen from story 1.2 on; this story makes the full pass, including the prototype's existing screens.

After:

> Notes: Colours are changed through the theme tokens of story 1.10f: a failing text colour is fixed by changing a token's value, and near-duplicate colours, including the prototype's `--mint` and `--muted`, are merged into one token each. Left to later stories: the 44 px touch targets of the field shell (story 5.1a). Screens added later meet these rules under standing rule 5. The axe checks of standing rule 15 cover each new screen from story 1.2 on; this story makes the full pass, including the prototype's existing screens.

After these edits, `assemble.py --write` reassembles `epics.md`. Epic 1 then has 20 stories and the plan 176. The assembler maps part 1.10f to published 1.20, and `old-to-new.json` gains `"1.10f": "1.20"`.

### 6.6 UX specification 0.6, section 10

Now, the last row of the table:

> | Numbers | Units always shown. Estimated and measured values are labelled. Rounding never changes a pass or fail decision. | FR-15, FR-52 |

A row added after it:

```markdown
| Theme tokens | The colours, shadows, radii, type sizes, focus ring, target sizes and layers above are defined once, as theme tokens in the app's token file, and every screen uses them. Changing a token changes every screen that uses it. | Consistency; makes the contrast fixes of A3 one change each |
```

No screen, flow or component changes. The frontmatter status gains "; section 10 gains theme tokens (‹date›)".

### 6.7 Architecture 3.2 → 3.3

**Section 10, code layout.** Now:

```
  src/              React application (JavaScript, existing)
    areas/          one folder per area, the field shell, the reviewer view
```

After:

```
  src/              React application (JavaScript, existing)
    theme/          tokens.css: the theme tokens every stylesheet uses (K25)
    areas/          one folder per area, the field shell, the reviewer view
```

**Section 10, rules for implementers**, a bullet added after "Nothing in file storage is overwritten. No secret enters records or logs.":

```markdown
- Stylesheets take colours and shadows only from `src/theme/tokens.css`, which defines them on `:root` and `::backdrop`; a unit test refuses a colour literal anywhere else, apart from the listed prototype stylesheets, whose counts may only fall (K25).
```

**Section 13**, a row after K24:

```markdown
| K25 | **Theme tokens.** One token file of CSS custom properties holds the app's colours, shadows, radii, type sizes, focus ring, target sizes and layers; stylesheets use it, checked by a unit test. Chosen for one place to change a value and for consistency; it does not make the app smaller or faster. Set up in story 1.20 (epics part id 1.10f); required of every later stylesheet. Approved by Kevin on ‹date› through the [sprint change proposal on theme tokens](../../sprint-change-proposal-2026-12-10-theme-tokens.md). |
```

**Version note** after the title, before "Version 3.2":

```markdown
**Version 3.3 (‹date›).** Adds theme tokens (K25): the token file in section 10's layout, one rule for implementers, and K25 in section 13. Kevin approved the change through the [sprint change proposal on theme tokens](../../sprint-change-proposal-2026-12-10-theme-tokens.md).
```

The frontmatter status gains "; version 3.3 on ‹date› adds theme tokens (K25)".

No component, data model, API or hosting changes.

### 6.8 `sprint-status.yaml`

Now:

```yaml
  1-19-personal-access-tokens-for-agents: backlog
  epic-1-retrospective: optional
```

After, regenerated with `bmad-sprint-planning` once the epics are reassembled:

```yaml
  1-19-personal-access-tokens-for-agents: backlog
  1-20-theme-tokens-for-the-app-s-styles: backlog
  epic-1-retrospective: optional
```

No existing key changes.

### 6.9 PRD

No change.

## 7. Implementation handoff

**Scope: minor.** This is a direct adjustment: one story, one standing rule, small notes in three documents.

1. **Kevin** rules on the decisions in section 8, approving the proposal with or without changes.
2. **Claude** applies sections 6.1 to 6.7 to the planning documents, reassembles the epics (`assemble.py --write`, expecting 0 problems, 11 epics, 176 stories), regenerates `sprint-status.yaml`, and adds an addendum to the readiness record as earlier changes did.
3. **The orchestrator, after asking Kevin** (Jira status changes are his), creates the SCRUM item for story 1.20 in Jira with the label `1-20-theme-tokens-for-the-app-s-styles`. This session did not touch Jira.
4. **After story 1.15 merges**, the story is specified and built through the usual flow (`bmad-spec`, then `bmad-build`). It starts from `develop`, includes story 1.15's stylesheets, and lands before story 1.16 starts, or runs strictly after it if 1.16 has already begun.
5. **Separately**, if Kevin wants the app faster: finding F1 (load the map workspace only when a project opens) goes through its own `bmad-correct-course` or quick flow.

**Done when:**

- The planning edits are applied and the assembler reports 0 problems.
- The story is merged with its static equivalence check and computed-style comparison recorded.
- `npm test` includes the token test.
- No Epic 1 stylesheet contains a colour literal.

## 8. Decisions for Kevin

Each has Claude's recommendation. None has been made.

1. **Where the work goes.** Recommended: (a), a new story converting the Epic 1 stylesheets now, with the prototype's stylesheets converted as their screens are rebuilt (section 5.1). Alternatives: (b) fold into story 3.3 or 3.4; (c) convert every file on touch.
2. **When it is built.** Recommended: right after story 1.15 merges, before story 1.16. Alternative: after story 1.19, at the end of Epic 1, when four more stories' screens will need converting. This depends on story 1.15's state, which this proposal did not read beyond its spec. If story 1.16 has already started when Kevin approves, the story runs right after whichever story is in flight.
3. **Its number.** Recommended: added at the end of Epic 1 as published story 1.20 (part 1.10f), so nothing is renumbered and no Jira label changes. Alternative: inserted as 1.16, which renumbers stories 1.16 to 1.19 and their tracking keys and Jira labels.
4. **What gets tokens.** Recommended: colours, shadows, radii, the type sizes UX section 10 names plus headings, the focus ring, targets and layers. No spacing tokens (section 5.3). Alternative: a spacing scale now, which either changes spacing on screens or keeps 27 pixel values under new names.
5. **Exact values or merged values.** Recommended: exact values now, with near-duplicates kept as separate tokens, so nothing changes appearance. Story 3.4 merges them while it fixes contrast. Alternative: merge now, accepting small visible changes and a harder proof.
6. **How the rule is enforced.** Recommended: the small Node test with the unit tests, refusing colour literals outside the token file, with the prototype's stylesheets on a list whose counts may only fall. Alternative: Stylelint, a new dependency.
7. **How "no visual change" is shown.** Recommended: the static equivalence check and a one-off computed-style comparison, with no screenshot tests (section 5.5).
8. **Architecture K25.** Recommended: record the token file as K25, with version 3.3, as browser tests were recorded as K24. Alternative: record it only in the epics' standing rules.
9. **The speed finding F1.** Recommended: take it up separately. Loading the map workspace only when a project opens is the change that would make the app faster. It needs its own proposal or quick-flow change and is not part of this one.

## 9. What was not read, run or verified

- **Built CSS.** The sizes come from `npm run build` run with the `node_modules` already in the worktree. `npm ci` did not run: its log redirection failed before it started. The build succeeded, and git shows no change to tracked files.
- **Token conversion.** The effect on size is a simulation that substitutes `var()` names in the built CSS. No stylesheet was converted.
- **Speed in a browser.** Load and rendering speed were not measured, with Lighthouse or otherwise. The speed answer rests on byte sizes and on how browsers handle custom properties.
- **Finding F1.** The share of the main script that the map workspace accounts for was not measured; only Leaflet's presence in it was confirmed.
- **Gzip figures.** Per-source-file sizes use Python's gzip at level 9, and built-file sizes use Vite's report. Brotli, which a host may use, was not measured.
- **Story 1.15.** Its build branches were not read, beyond spec 6's file list on `story/1.15`. Which stylesheet it adds is therefore not known.
- **Prototype stylesheets.** These were measured but not examined rule by rule. The colour roles in section 5.3 come from the Epic 1 files only.
- **Contrast.** Readings in F4 were computed from hex values on white, on `#fafbf9` and on `#eaf6f1`. They were not measured on screens.
- **Planning documents.** The PRD was not reread for this change: it has no style requirement beyond NFR-3, which was checked through UX section 10. The design canvas was not opened.

## 10. Review

One independent reviewer read the proposal. It ran as a subagent, started on `opus` at medium effort on Kevin's explicit instruction. It reported running on Opus 5.5 and could not see its own effort level.

**What it confirmed.**
- It recounted section 2.1's figures for all 28 files and found every one correct.
- The 40 Epic 1 values match the 36 colour tokens plus 4 shadows exactly.
- The z-index values, radii, font sizes and built sizes are right.
- Finding F1 is correct (`main.jsx` line 9 imports `App.jsx` directly).
- Every quoted "before" text exists verbatim.
- Part ids and published numbers are used consistently.

It made 12 findings. All were checked against the files and applied:

| # | Severity | Finding | Done |
|---|---|---|---|
| 1 | High | CA-61's class `decision` would make `assemble.py` refuse; it accepts `decide`, `value` or `reading` | Changed to `decide` (6.2) |
| 2 | Medium | The list of JavaScript colour exceptions missed `catalog.js`, `dori.js`, `cables.js`, `RevisionLayout.jsx` and `EquipmentPanel.jsx` | The story now converts no JavaScript colour and lists the kinds (5.4, 6.1) |
| 3 | Medium | The test refuses named colours, but the counts excluded `white` and colour fallbacks inside `var()`, so the recorded counts would fail on day one; "undefined token with a fallback passes" let typos through | Counts are taken by the test's own rules; fallbacks count; any undefined token fails; Epic 1's one fallback is removed (5.4, 6.1) |
| 4 | Medium | Two converted colours sit in `::backdrop`, which older engines do not give `:root`'s properties, and one is the deliberately opaque sign-in backdrop | Tokens defined on `:root, ::backdrop`; a criterion and the computed-style run cover both backdrops (5.3, 6.1, 6.7) |
| 5 | Medium | Standing rule 16's "From story 1.10f on" would not bind stories 1.10b to 1.10e if they are built after it | The rule now says "every story built after story 1.10f" (6.3) |
| 6 | Low–medium | "Imported first" conflicts with `main.jsx`'s rule that `invitationAddress.js` stays first | Imported second; source order explained (5.3) |
| 7 | Low–medium | "Use a token wherever the value matches" couples unrelated uses | Match by role, in the story, rule 16 and 5.3 |
| 8 | Low | F4 presented 4.48:1 as a pass | Stated as a likely failure for story 3.4 (3.3) |
| 9 | Low | The prototype's layers were listed incompletely, missing `workflow.css`'s 1200, which equals the account menu's | Listed in full (5.3) |
| 10 | Low | "Open (Kevin)" against "carry Kevin's rulings" | The form for applying the ruling is stated (6.2) |
| 11 | Low | This section was empty | Filled |
| 12 | Low | The Jira item had no owner; decision 2 rests on story 1.15's unread state | Owner named in section 7; dependency stated in decision 2 |

Not rechecked: the `::backdrop` browser versions, which come from the reviewer's memory and were not verified.

## 11. Applied (2026-12-10)

Kevin approved the proposal with Claude's recommendation for each of the nine decisions in section 8.

- **Epics.**
  - Story 1.10f was added at the end of `partA.md`, and the assembler published it as story 1.20.
  - CA-59 to CA-61 were added to `choicesA.md`, each ruled "Yes (Kevin, sprint change proposal on theme tokens, 2026-12-10)".
  - Standing rule 16, a status bullet in `front.md` and a history line in `back.md` were added.
  - The Notes of part 3.2 and part 3.3 (published 3.3 and 3.4) were adjusted.
  - `old-to-new.json` maps 1.10f to 1.20.
  - The assembler reports 0 problems: 11 epics, 176 stories and 2,441 criteria.
- **Architecture.** Version 3.3: the token file in section 10's layout, one rule for implementers, K25 in section 13, and the version note and status line.
- **UX.** A "Theme tokens" row in section 10, and the status line.
- **Tracking.**
  - `sprint-status.yaml` gains `1-20-theme-tokens-for-the-app-s-styles: backlog`. The line was added by hand rather than by rerunning `bmad-sprint-planning`, so no other key or status could change.
  - `implementation-readiness.md` gains an addendum. The gate was not run again.

**Not done.**
- Jira: the SCRUM item for story 1.20 is for the orchestrator to create, after asking Kevin.
- Building the story, which waits for story 1.15 to merge.
- An independent review of the text as applied.
- Finding F1 (loading the map workspace on demand), which Kevin's ruling on decision 9 sends to its own change.

### Pull request 28, review round 1 (2026-12-10)

Kevin asked for all four open findings to be fixed in one round. Each was checked against the files.

1. **Static equivalence check (section 5.5 and story 1.20's evidence).** Valid. `styles.css` already uses `var(--teal)` and the other prototype variables. Replacing tokens by values only in the new build would therefore compare literals against unchanged references, and moving the five declarations out of `styles.css` changes a rule outside the token file. The check now:
   - resolves every `var()` in each build with that build's own definitions;
   - sets custom-property declarations aside before comparing rule by rule;
   - checks separately that the five moved variables resolve to the same values.
2. **The same check, in `epics.md`.** Valid, and fixed by the same change in `partA.md`, then reassembled.
3. **Type sizes in story 1.20.** Valid. The story said converted stylesheets take their type sizes from tokens, while section 5.3 keeps 15, 17, 20, 21, 24 and 26 px as written. The story now says tokens are used "where there is one", and names those sizes, and other values whose role no token names, as staying as written. This matches what Kevin approved (7 named sizes and the listed exceptions), so no new decision was needed.
4. **`sprint-status.yaml` edited by hand.** Valid as a process point. The file was regenerated with `bmad-sprint-planning`'s script (`sprint_plan.py generate`). It reported `in_sync: true`, 0 changed, 0 new, 0 dropped and 198 preserved. The result is identical to the hand-edited file apart from `last_updated`. The skill's readiness gate was not run again.

The assembler reports 0 problems: 11 epics and 176 stories.

### Pull request 28, review round 2 (2026-12-10)

Both findings were checked against the files and are valid.

1. **CA-61's rationale named story 3.3.**
   - `assemble.py` copies a choice's rationale into `epics.md` without renumbering it (line 129 takes the field as written), so the part id 3.3 was published as story 3.3, the status language story.
   - The source in `choicesA.md` and the proposal's copy now name story 3.4, the contrast story, by its published number.
   - Section 5.1 already said 3.4, and the phrase appears nowhere else.
2. **The PDF import harness loads `styles.css` without `main.jsx`.**
   - Section 5.3 now names `qa/pdf-import-harness.jsx` as a second entry point that imports the token file, and states that there is no other one.
   - Story 1.20's first criterion (in `partA.md`, reassembled) now names both entry points. Before this, the story did not say where the file is imported. Claude added the clause so that the harness is covered by what the builder tests.
