# Story 1.20: brownfield (styles as built at `1b92e24`, read 2026-12-11)

What exists that this story converts, guards or must leave as it is. Paths under `site-studio/`. Counted by a script over each stylesheet as stored in git (LF line endings), comments removed, declarations only (selectors, `url()` and strings are not values). Colours are hex, `rgb()`, `rgba()`, `hsl()`, `hsla()` and named colours other than `transparent`, `currentColor` and `inherit`; a colour inside a `var()` fallback counts once; `#fff` and `#ffffff` are one distinct value. These are the counting rules of the style test (D-8), so the figures are the ones its list records. Nothing was built: the worktree has no `node_modules`, so built-file sizes are the proposal's (section 2.3, measured at `15bd21a`, before story 1.15's `settings.css`).

## 1. Every stylesheet under `src/`

| File | Bytes | Gzip | Colour literals | Distinct | `var()` uses | Fallbacks | Imported by | Built into (expected; only `index`, `account`, `invitation` and `SetupPage` seen in a real build, the main checkout's of 2026-11-29; D-10 pairs files from the two builds, never from this column) |
|---|---:|---:|---:|---:|---:|---:|---|---|
| **Epic 1 (converted by this story)** | | | | | | | | |
| `admin/administration.css` | 15,718 | 3,689 | 115 | 23 | 0 | 0 | `AdministrationPage.jsx` | `AdministrationPage-*.css` (lazy) |
| `account/account.css` | 7,546 | 2,170 | 60 | 23 | 0 | 0 | `MyAccount.jsx`, `TwoStepOffer.jsx`, `TwoStepRequiredDialog.jsx`, `TwoStepSetup.jsx`, `InvitationPage.jsx` | `account-*.css` (lazy) |
| `admin/invitation.css` | 7,542 | 1,861 | 60 | 16 | 0 | 0 | `InvitationPage.jsx`, `InvitePanel.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx` | `invitation-*.css` (lazy) |
| `account-menu.css` | 5,556 | 1,667 | 37 | 19 | 14 | 1 | `AccountMenu.jsx` | `index-*.css` |
| `admin/signin.css` | 4,939 | 1,549 | 32 | 12 | 0 | 0 | `main.jsx` (line 36), `SignInPage.jsx` | `index-*.css` |
| `admin/settings.css` | 4,180 | 1,379 | 30 | 15 | 0 | 0 | `SettingsPage.jsx` (imported by `AdministrationPage.jsx`) | `AdministrationPage-*.css` (not verified) |
| `admin/activity.css` | 3,728 | 1,245 | 24 | 11 | 0 | 0 | `ActivityPage.jsx` | Administration's chunk (not verified) |
| `admin/setup.css` | 2,736 | 937 | 22 | 11 | 0 | 0 | `SetupPage.jsx` | `SetupPage-*.css` (lazy) |
| `projects/projects.css` | 2,080 | 876 | 20 | 12 | 0 | 0 | `CreateProjectForm.jsx` | `CreateProjectForm-*.css` |
| `projects/projectsList.css` | 2,829 | 1,148 | 19 | 14 | 0 | 0 | `ProjectsPage.jsx` | `ProjectsPage-*.css` (lazy) |
| `projects/project-page.css` | 1,925 | 757 | 12 | 8 | 0 | 0 | `ProjectPage.jsx` | `ProjectPage-*.css` (lazy) |
| `account/twoStepRequired.css` | 1,927 | 807 | 11 | 8 | 0 | 0 | `TwoStepRequiredDialog.jsx` | `TwoStepRequiredDialog-*.css` (lazy) |
| `admin/resetNotice.css` | 1,349 | 748 | 9 | 8 | 0 | 0 | `main.jsx` (line 37) | `index-*.css` |
| *Epic 1, 13 files* | *62,055* | | *451* | *42* | *14* | *1* | | |
| **Prototype (listed in the style test, not converted)** | | | | | | | | |
| `styles.css` | 45,016 | 10,021 | 317 | 260 | 41 | 0 | `main.jsx` (line 33), `qa/pdf-import-harness.jsx` | `index-*.css` |
| `project-panels.css` | 6,424 | 1,785 | 63 | 46 | 0 | 0 | `App.jsx`, `EquipmentPanel.jsx`, `MaterialsPanel.jsx` | `index-*.css` |
| `combined-coverage.css` | 7,188 | 1,863 | 60 | 50 | 0 | 0 | `CombinedCoveragePanel.jsx` | `index-*.css` |
| `review.css` | 8,095 | 1,959 | 57 | 46 | 0 | 0 | `RevisionReview.jsx` | `index-*.css` |
| `floors.css` | 5,672 | 1,576 | 55 | 48 | 7 | 7 | `App.jsx`, `FloorManager.jsx` | `index-*.css` |
| `workflow.css` | 6,159 | 1,960 | 51 | 49 | 1 | 1 | `App.jsx` | `index-*.css` |
| `revisions.css` | 6,259 | 1,761 | 47 | 37 | 0 | 0 | `RevisionLayout.jsx`, `RevisionPanel.jsx` | `index-*.css` |
| `capacity.css` | 5,396 | 1,437 | 45 | 38 | 0 | 0 | `CapacityPanel.jsx` | `index-*.css` |
| `coverage-ui.css` | 4,681 | 1,410 | 34 | 25 | 5 | 5 | `CameraControls.jsx` | `index-*.css` |
| `barriers.css` | 3,623 | 970 | 31 | 20 | 1 | 1 | `BarrierInspector.jsx` | `index-*.css` |
| `routes.css` | 3,546 | 1,054 | 31 | 20 | 1 | 1 | `App.jsx`, `RouteInspector.jsx` | `index-*.css` |
| `survey.css` | 3,704 | 1,126 | 24 | 20 | 0 | 0 | `SurveyInspector.jsx` | `index-*.css` |
| `materials-estimate.css` | 2,317 | 781 | 19 | 18 | 0 | 0 | `MaterialsPanel.jsx` | `index-*.css` |
| `zones.css` | 2,304 | 798 | 19 | 17 | 0 | 0 | `ZoneInspector.jsx` | `index-*.css` |
| `report-export.css` | 2,063 | 751 | 17 | 16 | 0 | 0 | `ReportExportPanel.jsx` | `index-*.css` |
| `dori.css` | 1,798 | 728 | 13 | 13 | 0 | 0 | `DoriControls.jsx` | `index-*.css` |
| *Prototype, 16 files* | *114,245* | | *883* | | *56* | *15* | | |
| **All 29 files** | **176,300** | | **1,334** | | **70** | **16** | | |

Differences from the proposal's section 2.1 (12 Epic 1 files at `15bd21a`): story 1.15 added `settings.css` (30 literals, two values the proposal's 36 colours and 4 shadows lack); the prototype counts here include named colours (`white` 25 times in 9 files) and `rgba(255,255,255,…)` (3) and fallbacks, as the proposal's PR 28 round said the test's own counts would. `styles.css`'s 317 include its five custom-property declarations (`--teal`, `--deep`, `--mint`, `--line`, `--muted`), which move to the token file, so its listed count becomes **312**. The other prototype counts do not change.

## 2. How styles reach the page

- `src/main.jsx` is the only entry of the Vite build (`index.html` loads only it). Its first import is `./admin/invitationAddress.js`, which must stay first (comment at line 1: it clears link secrets before anything else runs). It imports `App.jsx` (line 9; every prototype stylesheet and `AccountMenu.jsx`'s `account-menu.css` come with it), then `./styles.css` (33), `./admin/signin.css` (36, so the session-ended dialog's opaque backdrop is drawn even if the sign-in code fails to load) and `./admin/resetNotice.css` (37). All of these are in the render-blocking `index-*.css`.
- Pages load on demand (`lazy`, `main.jsx` 96–123): set-up, sign-in, invitation, reset, recovery, projects, project, Administration and the two-step dialogs. Their stylesheets are separate chunks loaded with their code, always after `index-*.css`, which `index.html` links.
- `styles.css` begins with `@import url('https://fonts.googleapis.com/…DM+Sans…')`. In the built `index-*.css` the bundler puts it first although `styles.css` comes after the prototype sheets (seen in the main checkout's older `dist/`, not in a build of `1b92e24`). An earlier import of `tokens.css` must leave it first; the static check (D-10) compares at-rule order.
- `styles.css`'s `:root` (line 2) sets the font, `color:#182c2c`, `background:#fafbf9`, `font-size:14px` and the five variables. Only the five variables move (D-6).
- `MapCanvas.jsx` imports `leaflet/dist/leaflet.css` from `node_modules`: outside `src/`, not read by the style test, unchanged.
- `qa/pdf-import-harness.html` loads `qa/pdf-import-harness.jsx`, which imports `../src/styles.css` directly and never loads `main.jsx`. It is not an input of `npm run build` (served only by `npm run dev`). Its HTML has an inline `<style>` (line 7) that keeps its literals. `qa/backups/App-before-*.jsx` are copies no page loads.
- No JavaScript reads or sets a custom property (`getPropertyValue`, `setProperty('--…')`: none in `src/`), and no `.jsx`/`.js` file uses `var(--…)`.

## 3. Distinct values in the 13 Epic 1 files

| Kind | Uses | Values (uses) | Token by D-4 |
|---|---:|---|---|
| Colour (outside shadows) | 444 | 37 values; table in `token-map.md` section 2 | One token per value (D-3) |
| Box shadow | 7 | `0 18px 48px #183c2240` (2), `0 10px 30px #183c2224` (2), `0 10px 30px #183c2230` (1), `0 6px 20px rgba(23,35,31,.18)` (1), `0 24px 80px #102f2438` (1, `settings.css`) | Five shadow tokens |
| Radius | 76 | 8px (48), 10px (10), 6px (7), 14px (4), 999px (4), 12px (3) | Six radius tokens |
| Font size | 124 | 14px (30), 16px (25), 15px (18), 13px (12), 24px (9), 18px (5), 17px (4), 20px (4), 21px (4), 22px (4), 28px (4), 26px (3), 12px (1), 19px (1, `settings.css` `.settings-dialog h3`) | 53 to tokens, 71 literal |
| Font weight | 140 | 700 (74), 600 (65), 650 (1) | none (no token kind) |
| Focus outline | 48 | `2px solid #007e73` (45), `2px solid var(--teal)` (2), `2px solid var(--teal,#007e73)` (1); all in `:focus-visible` rules | `--focus-ring` |
| Outline offset | 48 | 2px (28), 4px (19), 3px (1, the sign-out warning heading) | 47 to tokens |
| `outline:none` | 20 | in `:focus` rules on headings and status regions | stays |
| Minimum height | 61 | 44px (22), 40px (10), 32px (8), 36px (4), 24px (3), 100dvh (3), 100vh (3), 1.45em (2), 48px (2), 28px, 120px, 1.25em, 46px | 21 to target tokens |
| Height and width at 24/44 px | 5 | `height:44px` (2: set-up and invite inputs), `height:24px` and `width:24px` (Settings' checkbox at narrow widths) | stay |
| Layer (`z-index`) | 7 | 4000 (2), 760, 800, 1200, 4900, 5000 | Six layer tokens |
| Spacing (padding, margin, gap, insets) | 488 numbers | 0 (106), 12px (48), 16px (48), 8px (42), 10px (41), 14px (36), 6px (30), 18px (29), 4px (17), 22px (15), 24px, 20px (10 each), 28px (8) and 17 rarer values | none (CA-59) |
| Line height | 34 | 1.45 (12), 1.2 (10), 1.25 (6), 1.3 (5), 0 (1) | none |
| Font family | 4 | `ui-monospace,SFMono-Regular,Menlo,Consolas,monospace` | none |
| Opacity | 6 | .6 (5), .55 (1) | none |

## 4. Near-duplicates (kept apart by CA-59; for story 3.4)

- Backdrops: `#17231f66` (My account, invite panel) and `#17312665` (Settings dialog, D-2).
- Dialog shadows: `0 18px 48px #183c2240`, `0 24px 80px #102f2438` (D-2); card and menu shadows differ only in alpha (`#183c2224`, `#183c2230`).
- Control borders `#6f7c77` and `#6b7671`. Danger text `#8a1c12` and `#9a2b1f`; danger backgrounds `#fff5f4` and `#fdf1ef`.
- Warning browns `#5c4000`, `#6a4a00`, `#7a4d00`, `#8a5a00`.
- Pale teals `#eaf6f1`, `#e5f3ef` (the prototype's `--mint`, used by the account menu's hover, D-2), `#f3faf8`, `#f2f8f5`; teal borders `#89bdb1`, `#9cc9c0`; teal texts `#006c63`, `#005a52`, `#004d46`.
- Prototype against Epic 1: `--muted` `#71807d` against `#4f5b57`; the page text `#182c2c` (`styles.css` `:root`) against `#17231f`; dead fallbacks `var(--teal, #217967)` (`barriers.css`, `routes.css`) and `var(--teal,#007f74)` (`workflow.css`), never used while `--teal` is defined.

## 5. One value, several roles (D-3)

`#ffffff`: 45 backgrounds and 10 text colours (on teal and danger buttons). `#007e73`: 46 focus outlines, 13 borders, 9 backgrounds, 9 text colours, 3 `accent-color`. `#4f5b57`: 13 text, 3 borders. `#b42318`: 13 borders, 5 text, 1 background. `#8a1c12`: 22 text, 6 borders. `#14532d`: 10 text, 3 borders. Under D-3 (a) each takes the token of its value; story 3.4, changing a value for contrast, changes every role that shares it.

## 6. Values set in JavaScript (unchanged by this story)

| File | Colour literals | Inline `style` | What |
|---|---:|---:|---|
| `MapCanvas.jsx` | 72 | 1 | Map drawing, device and coverage colours |
| `BrandMark.jsx` | 41 | 0 | The logo's own colours (site-studio `AGENTS.md`) |
| `reportPlan.js`, `reportPaper.js`, `designReport.js` | 25, 5, 3 | 0 | PDF and report output |
| `catalog.js`, `dori.js`, `cables.js`, `survey.js`, `pdfImport.js` | 8, 6, 3, 1, 1 | 0 | Colours held as data, canvas fills |
| `main.jsx` | 3 | 4 | The page-load failure message (380–383), inline on purpose: it must draw without any stylesheet |
| `account/TwoStepSetup.jsx` | 2 | 0 | The QR code's black and white |
| `account/MyAccount.jsx` | 1 | 0 | The white tick |
| `EquipmentPanel.jsx`, `RevisionLayout.jsx` | 1, 1 | 1, 0 | SVG fill, inline style |
| `App.jsx`, `ZoneInspector.jsx`, `DoriControls.jsx`, `AlignmentGuide.jsx` | 0 | 1, 2, 2, 1 | Inline styles without colours (sizes, positions) |

Story 1.20 converts none of these (criterion 9).

## 7. Browser tests that read styles

None asserts a token or a stylesheet; all read computed values, which this story must leave unchanged, so none should change:

- Exact colours: `admin-projects.spec.mjs` 816–842 (form border `rgb(217, 224, 219)`, button `rgb(0, 126, 115)`), `administration.spec.mjs` 515 (current item's left border teal), `projects.spec.mjs` 379 (`rgb(138, 90, 0)`), 400–403, `recover.spec.mjs` 461.
- Radius and type size: `nameField` radius `8px` (`admin-projects`, `projects`); field `font-size: 16px` in `account`, `admin-projects`, `invitation`, `projects`, `second-step`, `setup`, `signin`, `two-step` (13 assertions: the 16 px of form fields that stays literal, D-5).
- Backdrops: `account.spec.mjs` 171 and `session-in-place.spec.mjs` 159 assert the session-ended dialog's backdrop element is opaque (`/^rgb\(\d+, \d+, \d+\)$/`, opacity 1), not its exact colour; `two-step-required.spec.mjs` asserts nothing about its backdrop's colour. No test reads a `::backdrop` pseudo-element. D-12 adds the exact colours.
- Layers: `pending-input.spec.mjs` 772 reads the header's `z-index` (800 while the account menu is open).
- Layout only: `activity.spec.mjs` 371, `membership.spec.mjs` 123, `project-page.spec.mjs` 346, `users-links.spec.mjs` 337.

## 8. Dialogs and their backdrops

| Dialog | Element | Backdrop colour | `::backdrop` rule | Layer |
|---|---|---|---|---|
| Session ended (sign in again in place) | native `<dialog>` `.signin-dialog-backdrop`, full-screen, `signin.css` 38–40 | element `#eef3f1` (opaque) | `#eef3f1` | `z-index:5000` (used only if not opened as a modal) |
| Two-step required and the two-step offer | native `<dialog>` `.two-step-modal-backdrop`, full-screen, `twoStepRequired.css` 5–7 | element `#eef3f1` | `#eef3f1` | 4900 |
| Settings' Remove key | native `<dialog>` `.settings-dialog`, `settings.css` 40–41 | — | `#17312665` (translucent) | none (top layer) |
| My account, invite panel | `div` backdrops `.my-account-backdrop`, `.invite-backdrop` | `#17231f66` | none | 4000 |

The story's criterion 8 names the first two; the Settings dialog is a third `::backdrop` whose colour comes from a token once converted (D-12).

## 9. Contrast readings already known (for story 3.4, not changed here)

From the proposal's finding F4: teal `#007e73` on `#eaf6f1` is 4.48:1, below 4.5:1 for normal text; the prototype's `--muted` on white 4.13:1; `#6f7c77` 4.35:1, used only for control borders (3:1 applies). Not re-measured. The prototype header's three axe contrast failures (deferred entry DW 755) are in `styles.css` and `App.jsx`, unchanged.
