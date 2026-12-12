# Story 1.20: evidence

One heading per build spec. Each records the commands run, the commits, the results and the sizes.

## Spec 1: the token file, its imports and the style test (2026-12-11)

**Base build.** Commit `1b92e24` (`develop`, story 1.15 merged), built in a temporary git worktree outside the repository with its own `npm ci` and `npm run build`; its `dist/client/assets/*.css` (9 files, 175,654 bytes) were copied to `site-studio/qa/style-equivalence/.out/base-assets/` (9 files, 175,654 bytes, counted before the worktree was removed with `git worktree remove --force`). No server was started there.

**Tree under test.** The branch `claude/story-1-20-build-1-4d0226` at `7b53eb0` with spec 1's changes, committed as the spec 1 commit on that branch; built with `npm run build`, CSS copied to `.out/after-assets/`.

**Static check.**

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after qa/style-equivalence/.out/after-assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

The five variables resolve to `rgba(0,126,115,255)` (`--teal`), `rgba(0,108,99,255)` (`--deep`), `rgba(229,243,239,255)` (`--mint`), `rgba(225,230,227,255)` (`--line`) and `rgba(113,128,125,255)` (`--muted`) in both builds. The base against itself: `differences 0, errors 0`. The built `index-*.css` begins with the `@import` of the font and the token rule directly after it.

**Planted cases in a scratch copy of the after build (each reported, exit 1).** Wrong token value (`--color-accent: #007e74`): differences in every rule using it and in the variables. Changed selector. Two declarations swapped. A declaration deleted inside `@media`. A changed `@media` condition. An undefined `var()`. A duplicate custom property with another value. `@import` moved after a rule. The unplanted control: 0 differences, exit 0.

**CSS sizes (bytes: raw, gzip level 9, brotli default quality).**

| Build | Raw | Gzip | Brotli |
|---|---:|---:|---:|
| Base `1b92e24` (total, 9 files) | 175,654 | 39,492 | 33,666 |
| After spec 1 (total, 9 files) | 177,578 | 40,063 | 34,172 |
| Base `index.css` | 133,463 | 29,789 | 25,615 |
| After spec 1 `index.css` | 135,387 | 30,360 | 26,121 |

The other eight files are the same size in both (the token file adds the 1,924 bytes to `index.css`, the one stylesheet every page loads first).

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 0 failing (including `tests/style-tokens.test.mjs`); `npm run build` clean. Browser files, each project alone (`npx playwright test --config browser-tests/playwright.config.mjs --project <p> --output <scratch folder outside the repository> browser-tests/signin.spec.mjs browser-tests/project-page.spec.mjs`): `chromium` 34 passed; `webkit-iphone` 34 passed.

**After the review's patch round (2026-12-11).** The static check was changed (name-valued properties, errors for stray text, flags needing a value, at-statements carrying their at-rule path, `process.exitCode`). Rerun by the build session: base against itself and base against `.out/after-assets`, each `SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5`. The planted cases were made again in a scratch copy of the after build and each failed (exit 1): `--color-accent: #007e74` (87 differences, `--teal` unequal), a changed selector, two declarations swapped, a declaration deleted inside `@media`, a changed `@media` condition, `var(--teel)` in a rule (an error), a duplicate `--teal` with another value (an error), the font `@import` moved after the token rule (an error), and an `@layer` statement added inside `@media print`; the unplanted copy gave 0. The style test was rerun against a scratch copy through `STYLE_TOKENS_ROOT`: the control passed; a hex and `white` in an unlisted file, an undefined token in a listed file, `dori.css` one above and one below its count, `dori.css` removed, the harness's tokens import removed, `main.jsx`'s tokens import commented out, and a wrong `--color-accent` value each failed.

**Style test breakages (scratch copy of `src/` and `qa/` through `STYLE_TOKENS_ROOT`, each failing with file, line and text, then discarded).** Hex colour, `white`, `oklch()`, a `var()` fallback, an undefined token (in an unlisted and in a listed file), a custom property, a `box-shadow` literal, `z-index:4000`, `drop-shadow(`, `@property`, `z-index:calc(var(--layer-dialog) + 1)`, `#FFF` / `White` / a colour in a `data:` URL; a listed file one literal above and one below its count, and a listed file gone; the harness's tokens import removed, and `main.jsx`'s import commented out; a wrong token value, an extra token, a spacing token. Cases that pass: `white-space:nowrap`, `var(--teal)` (count unchanged), `url(#marker)` and an `#id` selector, `box-shadow:var(--shadow-card)`, `z-index:1`, the token file's selector split by CRLF. An apostrophe in a comment above a literal reports the literal's own line.

**Counts.** The style test's list was entered with the spec's counts; the test passes on the tree, so each of the 29 files holds exactly its recorded number under the test's own reading rules (`styles.css` 312 once its five variables left).

## Spec 2: the computed-style capture and the base capture (2026-12-11)

**Tree.** The branch `claude/story-1-20-build-2-51f3fe` at `7230db6`, with spec 2's files uncommitted at the time of writing: `browser-tests/style-capture.spec.mjs`, `qa/style-equivalence/compare-computed.mjs`, `qa/style-equivalence/leave-out.txt`, `qa/style-equivalence/README.md` and this file. No application file and no existing browser file was changed.

**Base.** Commit `1b92e24` (`develop`, story 1.15 merged), in a temporary git worktree under the session's scratch folder (`git worktree add <scratch>/base-1b92e24 1b92e24`), with its own `npm ci` and `npm run build`. The capture file was copied into that worktree's `browser-tests/`. After the captures the worktree was removed with `git worktree remove --force` (the copied capture file made it untracked) and `git worktree list` no longer shows it; no server of it was still running. The base capture is in this tree's `qa/style-equivalence/.out/base/` (git-ignored), written by its absolute path, never inside the worktree.

**Commands** (in `site-studio/` of the base worktree, with the output folders as absolute paths; Playwright's own output went to a scratch folder outside the repository):

```
STYLE_CAPTURE_OUT=<this tree>\site-studio\qa\style-equivalence\.out\base          npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output <scratch> browser-tests/style-capture.spec.mjs
STYLE_CAPTURE_OUT=<this tree>\site-studio\qa\style-equivalence\.out\base-control  npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output <scratch> browser-tests/style-capture.spec.mjs
node qa/style-equivalence/compare-computed.mjs --before qa/style-equivalence/.out/base --after qa/style-equivalence/.out/base-control --leave-out qa/style-equivalence/leave-out.txt
```

Results: the base capture passed on its first attempt (`24 passed (2.7m)`). The control took three attempts, each into an emptied folder: attempt 1 stopped at state 20 by the stylesheet watcher (`The stylesheet /assets/CreateProjectForm-7t6orMTn.css failed (net::ERR_TOO_MANY_RETRIES)`; `1 failed, 17 passed`), attempt 2 stopped at state 12 (the app showed "The projects page could not be loaded": a script chunk of the local server failed to load; `1 failed, 9 passed`), attempt 3 passed (`24 passed (2.8m)`). These are the local server's occasional refused connections under a burst of chunk requests (the app's own chunk-retry tests exist for the same cause), which is what deferred I1's stop-at-once rule is for; a stopped capture is repeated whole and never kept.

```
SUMMARY states 56, elements 5250, pseudo-elements 242, properties compared 2587010, left out (built in 32952, file 2), differences 0, errors 0
```

Without the leave-out file the same pair gives `differences 2`: the one property `d` of the two-step set-up's QR code path, at both widths (below).

**The base capture kept for spec 7.** `qa/style-equivalence/.out/base/`: 56 files (28 states, two widths each), 22,858,106 bytes (about 21.8 MiB) as captured; 22,780,076 bytes after the follow-up scrub. The control's `.out/base-control/` is 56 files of the same shape. Because that folder is git-ignored and lives in this build's worktree, which later builds do not share, the build session also copied it, outside the repository, to `C:\Users\Kevin\AppData\Roaming\Claude\side-session-notes\local_f1ffae76-ec6d-4b17-84ee-06a1cf7cd849\story-1-20-base-capture-1b92e24\` (56 files, 22,780,076 bytes after the follow-up scrub; the comparer gives `differences 0` between the two copies with no leave-out file). A SHA-256 manifest of the 56 files is beside it (`story-1-20-base-capture-1b92e24.sha256`, also `.out/base-manifest.sha256` here); spec 7 checks its copy with `sha256sum -c` before comparing. Spec 7 uses either copy as `--before`.

**States captured** (all 28 reached, none dropped; element and pseudo-element counts are the same at 1280 and 390 for every state; each pair is 1280 x 800 / 390 x 844):

| File prefix | State | Elements | Pseudo-elements |
|---|---|---|---|
| 01-setup | Set-up page before set-up | 54 / 54 | 6 / 6 |
| 02-sign-in | Sign-in page | 39 / 39 | 2 / 2 |
| 03-sign-in-refused | Sign-in page with a refusal | 39 / 39 | 2 / 2 |
| 04-projects-list | Projects list (two projects, answered as projects.spec.mjs answers them) | 54 / 54 | 0 / 0 |
| 05-create-project | Create project form open | 60 / 60 | 1 / 1 |
| 06-project-page | Project page: the frame under the header, "Project not found" | 36 / 36 | 0 / 0 |
| 07-workspace | Prototype workspace at a project's address (`.leaflet-container` subtree not captured) | 424 / 424 | 10 / 10 |
| 08-account-menu | Account menu open, first item hovered | 69 / 69 | 0 / 0 |
| 09-pending-notice | Pending-changes notice | 59 / 59 | 0 / 0 |
| 10-sign-out-warning | Sign-out warning | 72 / 72 | 0 / 0 |
| 11-my-account | My account | 161 / 161 | 7 / 7 |
| 12-two-step-setup | Two-step set-up in My account, second step (QR code and key) | 147 / 147 | 8 / 8 |
| 13-two-step-required | Two-step-required dialog | 62 / 62 | 3 / 3 |
| 14-session-ended | Session-ended dialog | 87 / 87 | 3 / 3 |
| 15-reset-notice | Reset notice | 44 / 44 | 0 / 0 |
| 16-users | Users | 98 / 98 | 4 / 4 |
| 17-user-detail-reset-link | A user's detail with its reset-link panel | 108 / 108 | 8 / 8 |
| 18-invite-panel | Invite panel open | 170 / 170 | 16 / 16 |
| 19-admin-projects | Administration Projects | 71 / 71 | 4 / 4 |
| 20-project-members | A project's members | 100 / 100 | 6 / 6 |
| 21-settings | Settings, no key saved | 107 / 107 | 10 / 10 |
| 22-remove-key | Remove key dialog open | 114 / 114 | 11 / 11 |
| 23-activity | Activity | 227 / 227 | 6 / 6 |
| 24-invitation | Invitation page | 55 / 55 | 6 / 6 |
| 25-reset-password | Reset-password page | 48 / 48 | 5 / 5 |
| 26-recover | Administrator recovery page | 33 / 33 | 1 / 1 |
| 27-two-step-offer | Two-step offer after a sign-in | 48 / 48 | 1 / 1 |
| 28-second-step | Second-step sign-in page | 39 / 39 | 1 / 1 |

**States not reached:** none. Readings the build made where the table is short (for the orchestrator to confirm):

- State 6, "Project page (Epic 1 frame)": captured as the page's own frame under the header, the "Project not found" view reached at `/projects/not-an-id`, which needs no server data. The page's other own views (Opening the project, the load failure with Try again, the claim failure) are not in the table and were not captured; the static check covers `project-page.css` for them.
- State 12: the second step of two-step set-up (the QR code and key), after the password step. The QR code's `<path>` `d` is drawn from a key the server makes at each run.
- States 21 to 23: Activity (23) is captured straight after Settings (21) and before the Remove key dialog (22), because the dialog needs a key saved, and a save adds rows to the log. The key (made by a copy of `settings.spec.mjs`'s `generatedKey()`, never printed or written) is saved through the API after Activity is captured and removed again after state 22.
- The account menu's first item is hovered at both widths, and one control is focused with the Tab key at 1280 only (the focus stays after the page narrows).
- The `<head>` is not captured (its link and style elements are added by the loader in an order that follows load timing); the captured elements are `html` and everything under `body`, except the `.leaflet-container` subtree.
- The refusal of state 3 is sent under the capture file's own fixed `CF-Connecting-IP` (`fd00:ca:0:1::1`), because `test-addresses.mjs` has no entry for this file and is outside spec 2's file list; the capture runs alone on its own servers, so it collides with no other file. Of the spec's named helpers, `signInWithPassword` and `turnOnThroughApi` were not needed (`accountThroughApi` with `twoStep` and the page's own sign-in do the same).
- The QR code's `d` (state 12) is drawn from the account's two-step key, so it is not recorded: the capture writes the fixed text `left-out-key-derived` in its place (the follow-up below).
- A page script chunk that fails to load is not watched by the stylesheet check (only `/assets/*.css`), but a failed chunk shows the app's load-failure page, so the state's landmark is not found and the capture fails (control attempt 2).

**Left-out list** (`qa/style-equivalence/leave-out.txt`): empty, beyond the comparer's built-in `width`, `height`, `inline-size`, `block-size`, `transform-origin` and `perspective-origin`. The first control showed one property varying: the `d` of the two-step set-up's QR code path (`html/body[1]/div[1]/div[0]/section[3]/div[1]/svg[1]/path[1]`, state 12, both widths: 2 differences), drawn from the key the server makes for each run. It was first left out by an entry; the follow-up below stops the capture recording it at all, so the entry was removed. No property on the never-left-out list (`color`, `background-color`, any `border-*-color`, any `outline-*`, `box-shadow`, any `border-*-radius`, `font-size`, `z-index`, `opacity`, `accent-color`, `min-height`) varied.

**Demonstrations** (scratch copies outside the repository; each exit code is the comparer's):

- Planted difference: a copy of the control's `04-projects-list-1280.json` with `html`'s `background-color` edited to `rgb(0, 126, 116)`: `DIFF 04-projects-list-1280.json | html | background-color | before: rgb(250, 251, 249) | after: rgb(0, 126, 116)`, `differences 1`, exit 1. The unplanted control of the same three files: `differences 0`, exit 0.
- A missing state file: `ERROR state file 04-projects-list-390.json is missing from <dir>`, exit 1.
- An element count that differs (one element removed): `ERROR 04-projects-list-1280.json: element count differs or paths differ (before 54, after 53); first differing path at position 10: before .../svg[0]/path[3], after .../svg[0]/g[4]`, exit 1.
- A property in one capture only (`text-decoration-thickness` removed from one element): `DIFF ... | text-decoration-thickness | before: auto | after: (absent)`, exit 1.
- A leave-out file naming `background-color`, `outline-width` or `border-top-left-radius`: `REFUSED ... may never be left out`, exit 2; an entry with no reason is refused too.
- A failed stylesheet request: a scratch copy of the capture file in the base worktree with `/assets/index-*.css` aborted (`The stylesheet /assets/index-D4AxQUOL.css failed (net::ERR_FAILED): the capture is stopped, so a failed load cannot pass for a style difference.`) and another answering it 404 (`... was answered 404: ...`); each stopped the test at once with no file written. The same stop happened by itself on a refused connection in the control's attempt 1 (above).
- The capture file with `STYLE_CAPTURE_OUT` unset, in both projects: `npx playwright test --config browser-tests/playwright.config.mjs --project chromium --project webkit-iphone --output <scratch> browser-tests/style-capture.spec.mjs` gave `48 skipped` (24 tests in each).

**Checks in this tree.** `npm run typecheck` clean; `npm test` 1,122 tests, 1,122 passing, 0 failing; `npm run build` clean. Only `browser-tests/style-capture.spec.mjs` was run as a browser file, in `chromium` for captures and in both projects for the skip, always with `--output` to the scratch folder.

**Follow-up (2026-12-11, the orchestrator's ruling on the QR path).** No authenticator key may be written to any file, and the QR path is the key in another form. The capture file now writes the fixed text `left-out-key-derived` as the `d` of the path inside `[data-testid="two-step-qr"]` (that one element; every other path's `d` is still captured). The existing captures were scrubbed, not recaptured: in `12-two-step-setup-1280.json` and `12-two-step-setup-390.json` of `.out/base/`, `.out/base-control/` and the durable copy, that one value was replaced by the same placeholder, so the files are what the changed capture would write (each file was checked to round-trip byte-for-byte through `JSON.parse`/`JSON.stringify` before the change). The SHA-256 manifests were regenerated. The scratch outputs that held the value (trial captures, a comparer output, Playwright traces) were deleted from the session scratchpad. The entry in `leave-out.txt` was removed. Checks after the follow-up:

```
node qa/style-equivalence/compare-computed.mjs --before qa/style-equivalence/.out/base --after qa/style-equivalence/.out/base-control --leave-out qa/style-equivalence/leave-out.txt
SUMMARY states 56, elements 5250, pseudo-elements 242, properties compared 2587012, left out (built in 32952, file 0), differences 0, errors 0
```

The comparer between `.out/base/` and the durable copy also gives `differences 0, errors 0`, and the durable copy passes `sha256sum -c` against its new manifest. A new capture was not run (the file's tests run in serial from a fresh server, so a capture of state 12 alone is not cheap): that the changed capture writes the placeholder is shown by reading, not by a run.

## Spec 3: sign-in, set-up, the account menu, the reset notice and the two-step dialog (2026-12-11)

**Tree.** The branch `claude/story-1-20-build-3-f8a476`, cut from `story/1.20` at `5f9848d`, with spec 3's files: the five stylesheets `src/admin/signin.css`, `src/admin/resetNotice.css`, `src/account-menu.css`, `src/account/twoStepRequired.css` and `src/admin/setup.css`; `tests/style-tokens.test.mjs` (the five removed from the list); the D-12 assertions in `browser-tests/session-in-place.spec.mjs`, `account.spec.mjs` and `two-step-required.spec.mjs`.

**Conversion (D-13 (a)).** A throwaway script outside the repository read `token-map.md` and edited declaration values only, expanding 3- and 4-digit hex before lookup. A second, independent script (the build session's) rebuilt each file from the base `1b92e24` and the map, declaration by declaration, and compared it with the converted file line by line: every line equal, every section-5 row used once. Replacements per file, against the map:

| File | Colours (in shadow, in `var()` fallback) | Shadows | Section 4 `var()` uses | Section 5 rows (literal) |
|---|---:|---:|---:|---:|
| `admin/signin.css` | 32 (1, 0) | 1 | 0 | 29 (12) |
| `admin/resetNotice.css` | 9 (1, 0) | 1 | 0 | 9 (0) |
| `account-menu.css` | 37 (1, 1) | 1 | 14 | 42 (7) |
| `account/twoStepRequired.css` | 11 (1, 0) | 1 | 0 | 9 (3) |
| `admin/setup.css` | 22 (0, 0) | 0 | 0 | 16 (5) |

The colour counts include the focus-ring literals replaced with their whole `outline` value by section 5, and the `rgba()` inside `resetNotice.css`'s shadow. Per value, `#fff` (`#ffffff`) went to `--color-surface` in every file. No value lacked a map row.

**Static check** against a base build of `1b92e24` (built in a temporary git worktree under the session's scratch folder, its CSS copied to `qa/style-equivalence/.out/base-assets/`, 9 files, 175,654 bytes; the worktree then removed and `git worktree list` checked):

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after dist/client/assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

Sizes (raw / gzip / brotli): before 175,654 / 39,492 / 33,666; after 179,978 / 40,286 / 34,351.

**Planted breakages** (each reverted and the file compared byte for byte with the kept copy; `dist` rebuilt afterwards and the static check rerun at 0):

- One `color:var(--color-text)` in `signin.css` (`.signin-page`) changed to `--color-text-lead`: the static check gave `differences 2` (the `.signin-page` `color` declaration, `rgba(23,35,31,255)` before and `rgba(38,50,46,255)` after), exit 1.
- `.planted{color:#123456}` appended to `signin.css`: the style test failed with `admin/signin.css:59: colour literal outside the token file (refusal kind 1): #123456`.

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 1,122 passing, 0 failing, with the five files judged as unlisted; `npm run build` clean.

**D-12 backdrops.** Task 0: the new assertions passed in both projects before the conversion was built (the test server serves the existing `dist`, built before the stylesheets were edited): `session-in-place`, `account` and `two-step-required` gave `92 passed` in `chromium` (13.3m) and in `webkit-iphone` (10.8m). On the converted tree, after the review's patch round, the four files `session-in-place`, `account`, `two-step-required` and `signin`, each project alone:

```
npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <the four files by full path> --output <scratch>
113 passed (13.4m)
npx playwright test --config browser-tests/playwright.config.mjs --project=webkit-iphone <the four files by full path> --output <scratch>
113 passed (12.2m)
```

WebKit did not answer `""` for the `::backdrop`: no test took the fallback (it logs a `D-12:` line and annotates the test, and none appeared), so the session-ended dialog's and the two-step-required dialog's `::backdrop` are asserted at `rgb(238, 243, 241)` in both projects, beside the element's own colour. A run before the patch round gave `113 passed (14.8m)` in `chromium`.

**Not run here** (CI runs the whole browser suite): the spec's other browser files `setup.spec.mjs`, `account-state.spec.mjs`, `pending-input.spec.mjs` and `reset-page.spec.mjs`; the computed-style capture (spec 7).

## Spec 4: My account and the invitation pages (2026-12-11)

**Tree.** The branch `claude/story-1-20-build-4-f5f04c`, cut from `story/1.20` at `9a9b579`, with spec 4's files: `src/account/account.css` and `src/admin/invitation.css`; `tests/style-tokens.test.mjs` (the two removed from the list).

**Conversion (D-13 (a)).** A throwaway script outside the repository (the implementer's) read `token-map.md` sections 2, 3 and 5 and edited declaration values only, expanding 3- and 4-digit hex before lookup. A second, independent script (the build session's) rebuilt each file from `git show 1b92e24:<file>` and the map, declaration by declaration, and compared it with the converted file line by line: `account.css` 91 of 91 lines equal, `invitation.css` 95 of 95; every one of the 87 section-5 rows for these files used once; no colour literal and no prototype variable left. The whole diff was also read against the map. Replacements per file, against the map:

| File | Colours (in shadow, in `var()` fallback) | Shadows | Section 4 `var()` uses | Section 5 rows (literal) |
|---|---:|---:|---:|---:|
| `account/account.css` | 60 (1, 0) | 1 | 0 | 39 (12) |
| `admin/invitation.css` | 60 (1, 0) | 1 | 0 | 48 (17) |

The colour counts include the focus-ring literals replaced with their whole `outline` value by section 5 (3 in `account.css`, 5 in `invitation.css`). Per value (both scripts agree):

- `account.css`: `#ffffff` (written `#fff`) 7 to `--color-surface`; `#d9e0db` 7; `#007e73` 6 (3 in focus rings); `#14532d` 5; `#005a52`, `#17231f`, `#4f5b57`, `#b42318`, `#eaf6f1`, `#f6f8f6` 3 each; `#006c63`, `#36413d`, `#6f7c77`, `#8a1c12` 2 each; `#17231f66`, `#5c4000`, `#6a4a00`, `#7a4d00`, `#ecf7ef`, `#f3faf8`, `#fff5f4`, `#fff8eb` 1 each; `#183c2240` 1 inside the shadow.
- `invitation.css`: `#007e73` 10 (5 in focus rings); `#ffffff` (written `#fff`) 9 to `--color-surface`; `#b42318` 6; `#17231f`, `#8a1c12` 5 each; `#006c63`, `#4f5b57`, `#d9e0db` 4 each; `#6f7c77` 3; `#14532d`, `#f6f8f6`, `#fff5f4` 2 each; `#005a52`, `#17231f66`, `#eaf6f1` 1 each; `#183c2240` 1 inside the shadow.

Both shadows are `0 18px 48px #183c2240` to `--shadow-dialog`. No value lacked a map row, and no row looked wrong. The literal rows kept include `.two-step-heading`'s 18 px and every 16 px field text (D-5).

**Static check** against a base build of `1b92e24` (built in a temporary git worktree under the session's scratch folder, its CSS copied to `qa/style-equivalence/.out/base-assets/`, 9 files, 175,654 bytes, the copy's count and bytes checked; the worktree then removed and `git worktree list` checked):

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after dist/client/assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

Sizes (raw / gzip / brotli): before 175,654 / 39,492 / 33,666; after 182,299 / 40,391 / 34,469.

**Planted breakage** (the I/O matrix row): `.my-account-close`'s `border-radius:var(--radius)` in `account.css` changed to `var(--radius-md)`; after a rebuild the static check gave `DIFF account.css #40 only in before: ... .my-account-close | border-radius | 8px` and `... only in after: ... border-radius | 10px`, `differences 2, errors 0`, exit 1. The file was restored from a kept copy and compared byte for byte; `dist` was rebuilt and the static check rerun at 0.

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 1,122 passing, 0 failing, with the two files judged as unlisted; `npm run build` clean.

**Browser files** on the converted build, the seven the spec names, each project alone:

```
npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <account, two-step, second-step, invitation, users-invite, recover, reset-page by full path> --output <scratch>
151 passed (25.6m)
npx playwright test --config browser-tests/playwright.config.mjs --project=webkit-iphone <the same seven files> --output <scratch>
151 passed (21.1m)
```

No run was stopped by a failed load or repeated. The existing `font-size: 16px` assertions on the fields (D-5) are among the passing tests.

**Not run here** (CI runs the whole browser suite): the other browser files; the computed-style capture (spec 7).

## Spec 5: Administration and Activity (2026-12-12)

**Tree.** The branch `claude/story-1-20-build-5-6dcfaa`, cut from `story/1.20` at `e248295`, with spec 5's files: `src/admin/administration.css` and `src/admin/activity.css`; `tests/style-tokens.test.mjs` (the two removed from the list).

**Conversion (D-13 (a)).** A throwaway script outside the repository (the implementer's) read `token-map.md` sections 2 and 5 and edited declaration values only, expanding 3- and 4-digit hex before lookup. A second, independent script (the build session's) rebuilt each file from `git show 1b92e24:<file>` and the map, section 5 rows first by file, line, selector and property, then colours by value outside comments, and compared it with the converted file line by line: `administration.css` 213 of 213 lines equal, `activity.css` 54 of 54; every one of the 84 section-5 rows for these files used once; each row's media context checked against the map's Context column; no colour literal, `rgb()`, `var()` fallback, prototype variable or undefined token left. The whole diff was also read against the map. Replacements per file, against the map:

| File | Colours (in shadow, in `var()` fallback) | Shadows | Section 4 `var()` uses | Section 5 rows (literal) |
|---|---:|---:|---:|---:|
| `admin/administration.css` | 115 (0, 0) | 0 | 0 | 72 (14) |
| `admin/activity.css` | 24 (0, 0) | 0 | 0 | 12 (1) |

The colour counts include the focus-ring literals replaced with their whole `outline` value by section 5 (16 in `administration.css`, 2 in `activity.css`). Per value (both scripts agree):

- `administration.css`: `#26322e` 12; `#17231f` 11; `#007e73` 10 (plus 16 in focus rings); `#ffffff` (written `#fff`) 10 to `--color-surface`; `#8a1c12` 7; `#36413d`, `#14532d` 6 each; `#eaf6f1`, `#005a52` 5 each; `#004d46`, `#6b1d14`, `#6b7671` 3 each; `#d9e0db`, `#4f5b57`, `#ecf7ef`, `#6a4a00`, `#fff8eb`, `#5c4000`, `#f2f8f5` 2 each; `#fafbf9`, `#006c63`, `#e1e6e3`, `#fdf1ef` 1 each.
- `activity.css`: `#8a1c12` 5; `#17231f` 4; `#26322e`, `#ffffff` (written `#fff`), `#eaf6f1`, `#004d46` 2 each; `#d9e0db`, `#6b7671`, `#36413d`, `#fdf1ef` 1 each; `#007e73` 1 (plus 2 in focus rings).

The four narrow-screen `min-height:44px` rows (`administration.css` 90 in `(max-width:720px)`, 201 and 207 in `(max-width:850px)`; `activity.css` 52 in `(max-width:850px)`) take `--target-field` (D-4). The literal rows kept include the 15, 16, 17, 21 and 24 px type sizes (the 24 px `h1` and 21 px brand inside the narrow queries among them) and the 24 px chip and mark heights. No value lacked a map row, and no row looked wrong.

**Static check** against a base build of `1b92e24` (built in a temporary git worktree under the session's scratch folder, its CSS copied to `qa/style-equivalence/.out/base-assets/`, 9 files, 175,654 bytes, the copy's count and bytes checked; the worktree then removed and `git worktree list` checked). The implementer ran it, and the session reran it on its own build of the final tree:

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after dist/client/assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

Sizes (raw / gzip / brotli): before 175,654 / 39,492 / 33,666; after 184,952 / 40,607 / 34,669.

**Planted breakage** (the I/O matrix row): `activity.css` 52, the narrow-screen `.activity-field select,.activity-field input{min-height:var(--target-field)}`, changed to `var(--target-desktop)`; after a rebuild the static check gave `DIFF AdministrationPage.css #132` and `#133` (`@media(max-width:850px)`, `.activity-field select` and `.activity-field input`, `min-height` `44px` only in before, `32px` only in after), `differences 4, errors 0`, exit 1. The file was restored from a kept copy and compared byte for byte (`--target-desktop` appears in neither file afterwards); `dist` was rebuilt and the static check rerun at 0, and the independent rebuild still matched every line.

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 1,122 passing, 0 failing, with the two files judged as unlisted; `npm run build` clean.

**Browser files** on the converted build, the eight the spec names, each project alone:

```
npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <administration, user-detail, user-detail-security, users-links, admin-projects, project-members, membership, activity by full path> --output <scratch>
199 passed (26.3m)
npx playwright test --config browser-tests/playwright.config.mjs --project=webkit-iphone <the same eight files> --output <scratch>
197 passed, 2 skipped (21.1m)
```

No run was stopped by a failed load or repeated. The two skipped tests are `activity.spec.mjs` 562 and 621, which skip themselves outside `chromium` by design (the iPhone date field is set through its picker). The `[WebServer] TLS handshake failed` lines in the logs are the servers logging browsers that refuse the self-signed certificate, not test failures. The current item's teal left border (`administration.spec.mjs` 515) is among the passing tests.

**Not run here** (CI runs the whole browser suite): the other browser files; the computed-style capture (spec 7).

## Spec 6: Settings and the projects pages (2026-12-12)

**Tree.** The branch `claude/story-1-20-build-6-dd01d9`, cut from `story/1.20` at `e4d36c9`, with spec 6's files: `src/admin/settings.css`, `src/projects/projects.css`, `src/projects/projectsList.css` and `src/projects/project-page.css`; `tests/style-tokens.test.mjs` (the four removed from the list, and the emptied "Epic 1 stylesheets being converted" part deleted with its comment, so `LISTED` holds only the 16 prototype stylesheets); `browser-tests/settings.spec.mjs` (the Settings `::backdrop` assertion, D-12).

**Task 0: the backdrop assertion before the conversion.** `expectSettingsBackdrop` was added to the existing Remove key test (the dialog appears once the test's own `generatedKey()` is saved; the test removes the key afterwards, as before). It asserts the dialog's own background `rgb(255, 255, 255)`, then its `::backdrop` `rgba(23, 49, 38, 0.396)` (`#17312665`, alpha 101/255), counting the `::backdrop` read only if it differs from the element's own style. On the unconverted stylesheets (the implementer's runs): `--project=chromium` `21 passed (2.6m)`, `--project=webkit-iphone` `21 passed (2.1m)`. WebKit gives `rgba(23, 49, 38, 0.396)`, the same form as Chromium, so the assertion is exact in both projects and D-12's WebKit fallback was not used. The review's patch round then added the element's own colour and a clearer failure message (spec 6's Review Triage Log, rows 4, 5 and 11).

**Conversion (D-13 (a)).** A throwaway script outside the repository (the implementer's) edited declaration values only, expanding 3- and 4-digit hex before lookup. A second, independent script (the build session's) rebuilt each file from `git show 1b92e24:<file>` and the map, section 5 rows first by file, line, selector and property (each matched exactly once, its media context checked against the map's Context column), then the section 3 shadow whole, then colours by value outside comments, and compared it with the converted file line by line: `settings.css` 52 of 52 lines equal, `projects.css` 29 of 29, `projectsList.css` 45 of 45, `project-page.css` 30 of 30; no colour literal, `rgb()`, named colour, `var()` fallback, prototype variable or undefined token left. Before the conversion, a dry run of the same script on the unconverted files gave the same row and colour counts with no context mismatch. The whole diff was also read against the map. Replacements per file, against the map:

| File | Colours (in shadow, in `var()` fallback) | Shadows | Section 4 `var()` uses | Section 5 rows (literal) |
|---|---:|---:|---:|---:|
| `admin/settings.css` | 30 (1, 0) | 1 | 0 | 18 (3) |
| `projects/projects.css` | 20 (0, 0) | 0 | 0 | 15 (3) |
| `projects/projectsList.css` | 19 (0, 0) | 0 | 0 | 17 (5) |
| `projects/project-page.css` | 12 (0, 0) | 0 | 0 | 14 (6) |

The colour counts include the focus-ring literals replaced with their whole `outline` value by section 5 (2 in each file) and, in `settings.css`, the `#102f2438` inside the shadow. Per value, outside focus rings and the shadow (both scripts agree):

- `settings.css`: `#17231f`, `#26322e` 4 each; `#ffffff` (written `#fff`) 3 to `--color-surface`; `#004d46`, `#007e73`, `#8a1c12`, `#d9e0db`, `#eaf6f1` 2 each; `#17312665` (to `--color-backdrop-alt`, D-2 (a)), `#36413d`, `#5c4000`, `#6a4a00`, `#6b7671`, `#fff8eb` 1 each; the shadow `0 24px 80px #102f2438` to `--shadow-dialog-alt` (D-2 (a)).
- `projects.css`: `#ffffff` (written `#fff`) 4; `#007e73`, `#8a1c12`, `#b42318` 2 each; `#005a52`, `#006c63`, `#17231f`, `#4f5b57`, `#6f7c77`, `#d9e0db`, `#eaf6f1`, `#fff5f4` 1 each.
- `projectsList.css`: `#17231f`, `#36413d`, `#8a5a00` 2 each; `#004d46`, `#005a52`, `#007e73`, `#4f5b57`, `#8a1c12`, `#d9e0db`, `#e1e6e3`, `#eaf6f1`, `#fafbf9`, `#fff8eb`, `#ffffff` (written `#fff`) 1 each.
- `project-page.css`: `#005a52`, `#007e73` 2 each; `#17231f`, `#36413d`, `#8a1c12`, `#eaf6f1`, `#fafbf9`, `#ffffff` (written `#fff`) 1 each.

The narrow-screen `min-height:44px` rows (`settings.css` 48 and 50, `projects.css` 27, `projectsList.css` 38, `project-page.css` 23, all in `(max-width:850px)`) take `--target-field`; the desktop `min-height:32px` rows (`projectsList.css` 29, `project-page.css` 16) take `--target-desktop` (D-4). The literal rows kept include the 15, 16, 19, 21 and 24 px type sizes, `.projects-field input`'s desktop `min-height:44px`, and the 24 px checkbox size. No value lacked a map row, and no row looked wrong.

**Static check** against the base build of `1b92e24` (its CSS, 9 files and 175,654 bytes, copied into `qa/style-equivalence/.out/base-assets/` from build 5's checked copy, with the count, bytes and SHA-256 of each file checked against the source). The implementer ran it, and the session reran it on its own build of the final tree:

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after dist/client/assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

Sizes (raw / gzip / brotli): before 175,654 / 39,492 / 33,666; after 186,585 / 40,590 / 34,668.

**Planted breakage** (the I/O matrix row): `settings.css` 41, `.settings-dialog::backdrop{background:var(--color-backdrop-alt)}`, changed to `var(--color-backdrop)`; after a rebuild the static check gave `DIFF AdministrationPage.css #293`, `.settings-dialog::backdrop` `background` `rgba(23,49,38,101)` only in before and `rgba(23,35,31,102)` only in after, `differences 2, errors 0`, exit 1. The Remove key test in `--project=chromium` then failed at the new assertion (`Expected: "rgba(23, 49, 38, 0.396)"`, `Received: "rgba(23, 35, 31, 0.4)"`). The file was restored from a kept copy and compared byte for byte (`var(--color-backdrop)` appears nowhere in it); `dist` was rebuilt, the static check was back at 0, and the independent rebuild still matched every line.

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 1,122 passing, 0 failing, with only the 16 prototype stylesheets listed; `npm run build` clean (implementer, then the session).

**Browser files** on the converted build, the five the spec names, each project alone (the session's runs):

```
npx playwright test --config browser-tests/playwright.config.mjs --project=chromium <settings, projects, projects-standard-create, project-page, project-data by full path> --output <scratch>
76 passed (9.4m)
npx playwright test --config browser-tests/playwright.config.mjs --project=webkit-iphone <the same five files> --output <scratch>
76 passed (7.2m)
```

After the review's patch to `settings.spec.mjs`, that file was run again whole, each project alone: `--project=chromium` `21 passed (4.2m)`, `--project=webkit-iphone` `21 passed (2.1m)`, with no `D-12` line. No run was stopped by a failed load or repeated. The projects form border, field radius and font size and the Create button background (`projects.spec.mjs` 400–403) are among the passing tests.

**Not run here** (CI runs the whole browser suite): the other browser files; the computed-style capture (spec 7).
