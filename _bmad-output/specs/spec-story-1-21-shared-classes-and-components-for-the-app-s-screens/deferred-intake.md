# Story 1.21: deferred intake (frozen 2026-12-12)

Every item `deferred-work.md` gives to story 1.21 (ten entries, lines 1264–1339), and every note story 1.20's build, whole-story review and pull request reports left for it (nine more, in the shared notes folder; not in `deferred-work.md`). Verdicts: **Taken** (a build spec does it), **Decision** (a D-n settles it), **Left** (with the reason). The dated hand-offs of D-20 were written into `deferred-work.md` at the freeze, under "Deferred from: story 1.21 spec (2026-12-12)".

## From `deferred-work.md`

| # | Entry (line) | Verdict | Where |
|---|---|---|---|
| I1 | Story 1.20 spec, frozen: the style test's extension point and D-18's allow-list; the capture tools to extend (D-15); the size ruling starts from D-4 and D-5 (1266–1269) | **Taken** in part, **Left** in part | The focus case goes into the style test (D-13, spec 1); `components.css` declares no custom property, so story 1.20's D-18 allow-list is **not** widened (D-2); the tools are extended (D-12, spec 2). The size ruling is not this story's: sizes stay on screens (CA-65; proposal decision 10 leaves it to story 3.4's spec) |
| I2 | N-1: the style guard misses colours in quoted or base64 `data:` URIs, `.pcss`, stylesheets outside `src/`, a `--x:{}` value, escaped identifiers, vendor colour keywords not ending in `color` (1284–1287) | **Left** | `components.css` adds none of these (it is plain CSS under `src/`, tokens only), so story 1.21 "closes the gaps it needs": none. Recorded so the next story adding such a form takes it |
| I3 | N-2: the import-order case checks only entries that import `styles.css` (1289–1292) | **Taken** | D-13: every entry that imports a `src/` stylesheet must import `theme/tokens.css` and then `theme/components.css`; spec 1 |
| I4 | N-3: `NEVER_LEFT_OUT` misses `fill`, `stroke`, `caret-color`, `text-decoration-color`, `text-shadow`, `background-image` and others (1294–1297) | **Taken** (already met in part) | `compare-computed.mjs` 34–53 already refuses `(^\|-)color$`, `fill`, `stroke`, `text-shadow`, `background-image` and `outline-*` (review E16). Spec 2 adds the properties this story moves: `cursor`, `font-weight`, `display`, `text-decoration-line`; a planted leave-out line for each is refused |
| I5 | N-5: the capture writes into a folder it does not empty (1304–1307) | **Taken** | Spec 2: the capture refuses a non-empty output folder (exit before the first state, naming it) |
| I6 | N-6: the backdrop assertions do not check `:modal`; consider a hard Settings WebKit assertion (1309–1312) | **Taken** in part (D-17) | Spec 1: one shared module, `:modal` asserted for the three native dialogs; the WebKit hard assertion **Left** to story 3.4 (D-17 (b), Kevin's) |
| I7 | N-8: Tab pressed at 1280 px only, focus carried to 390 px (1319–1322) | **Taken** | D-12 replaces the single Tab with forced `:focus-visible` per element at each width; the Tab press is removed |
| I8 | Local captures stop on server load failures about half the time (1324–1327) | **Taken** | Spec 2: the cause is looked for first (the local server under load: spec 2 records what it finds); then a failed same-origin `/assets/` request (stylesheet or script) is retried up to three times before the capture stops naming it, and the existing stylesheet watcher (`style-capture.spec.mjs` 100–117) fires only after the retries are used up (review E17) |
| I9 | The static check does not compare where an `@layer` statement stands (1331–1334) | **Left** | Story 1.21 adds no `@layer` (D-2), so neither build has one; the item stays open for the story that introduces layers |
| I10 | That CI never sets `STYLE_CAPTURE_OUT` is not enforced (1336–1339) | **Taken** | Spec 2: the capture also skips when `CI` is set, and a unit test fails if `.github/workflows/*.yml` names `STYLE_CAPTURE_OUT` |

Ten entries: seven taken (I3, I4, I5, I7, I8, I10, and I6 in part), I1 taken in part, two left (I2, I9).

## From story 1.20's reports (not in `deferred-work.md`)

| # | Note (report) | Verdict | Why |
|---|---|---|---|
| R1 | The backdrop helper is in four test files (build 3 row 2, build 6 row 7, whole-story review "ruled: shared helper in story 1.21") | **Taken** (D-17, spec 1) | as I6 |
| R2 | 16 px and 44 px literals on fields and buttons although `--text-field` and `--target-field` match (build 3 row 9, build 6 row 10) | **Left** | sizes stay on screens (CA-65); story 1.20's D-4 and D-5 stand; story 3.4 decides sizes |
| R3 | 40 px and 36 px control heights have no token (build 5 row 6); heading sizes split between tokens and literals (build 5 row 7) | **Left** | as R2 |
| R4 | Disabled-button opacity `.55` in one place, `.6` elsewhere (build 5 row 10) | **Decision** | D-4 (shared `ui-button-busy-dim`) and D-3 (X6 kept) |
| R5 | My account and the invite panel have token-for-token identical backdrop, panel, alert and button rules (build 4 row 10) | **Taken** | `ui-dialog-backdrop-dim`, `ui-panel-raised`, `ui-alert` and the button variants (D-2; specs 4, 6) |
| R6 | The monospace font stack appears three times with no token (build 4 row 9) | **Left** | no font tokens exist (story 1.20's CA-59); X5 keeps the one in an Epic 1 field |
| R7 | Comments in `twoStepRequired.css` ("5000") and `resetNotice.css` ("700", "800") restate layer numbers now held by tokens (build 3 row 12) | **Taken** | Spec 6 edits both files; it rewords the comments to name the layer tokens (comment only) |
| R8 | D-8's strict `z-index` and shadow rules refuse `z-index:auto`, negatives below −9 and `box-shadow:initial` (build 1 row 5) | **Left** | `components.css` uses none |
| R9 | CI never runs the static check, so a wrong same-type token would pass (builds 4 and 5) | **Left** | a story-level choice not made by story 1.20; not this story's; the orchestrator may file it under Epic 12's rule |
