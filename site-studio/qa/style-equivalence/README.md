# Style equivalence tools (story 1.20)

Tools that show a styling change leaves every stylesheet rule as it was. `static-check.mjs` compares two production builds' CSS. Builds and results go under `.out/` here, which git ignores.

## `static-check.mjs`

```
node qa/style-equivalence/static-check.mjs --before <dir> --after <dir> [--json <file>]
```

Each `<dir>` is the CSS of one build: its `dist/client/assets` folder, or a copy of it. It uses Node's own modules only.

What it does, per build:

1. Pairs the CSS files of the two builds by their name without the hash (`index-Dt1hibNm.css` is `index.css`). Two files with one name in a build, or a name in only one build, is an error.
2. Reads each file with one pass that keeps strings and `url()` whole, and nested at-rules (`@media`, `@supports`, `@layer`, `@container`, `@keyframes`) with their conditions.
3. Collects every custom property of the build and resolves every `var()` with that build's own values, including fallbacks. A name declared twice with different values, an undefined `var()` with no fallback, and a cycle are errors.
4. Sets the custom property declarations aside; rules left empty drop out.
5. Writes colours one way (`rgba(r,g,b,a)` with `a` from 0 to 255, so `#fff`, `white` and `rgb(255 255 255 / 1)` are equal), numbers without a leading zero or trailing zeros, and spaces the same.
6. Expands each rule to one entry per selector and per declaration, in order (`file | at-rules | selector | property | value`), and compares the two sequences exactly. A minifier merging rules differently in the two builds gives the same sequence. An `@import` or `@charset` must come before every rule of its file.
7. Resolves `--teal`, `--deep`, `--mint`, `--line` and `--muted` in both builds and requires equal values.

## Making the "before" build

The base is the commit named by the story's spec (`1b92e24` for story 1.20). Build it in a temporary worktree outside the repository, so the tree under test is not touched:

```
git worktree add <dir> <base-commit>        # <dir> outside the repository, absolute
cd <dir>/site-studio
npm ci
npm run build
```

Copy the CSS to an absolute folder under this tree's `.out/` and check the copy before anything is removed (the count and total bytes of the `.css` files must match; this prints both for a folder):

```
# Git Bash
cd <folder> && ls *.css | wc -l && cat *.css | wc -c
# PowerShell
Get-ChildItem <folder>\*.css | Measure-Object -Property Length -Sum | Select-Object Count, Sum
```

Then copy into an empty folder. Do this for both the base and the after build, each time the comparison is run: a rebuild after a CSS change gives a new hashed name, and copied beside the old file the two collapse to one name, so the static check reports an error and the count check fails.

```
# Git Bash
rm -rf <this tree>/site-studio/qa/style-equivalence/.out/base-assets && mkdir -p <this tree>/site-studio/qa/style-equivalence/.out/base-assets
cp <dir>/site-studio/dist/client/assets/*.css <this tree>/site-studio/qa/style-equivalence/.out/base-assets/
# PowerShell
Remove-Item -Recurse -Force <this tree>\site-studio\qa\style-equivalence\.out\base-assets -ErrorAction SilentlyContinue; New-Item -ItemType Directory <this tree>\site-studio\qa\style-equivalence\.out\base-assets | Out-Null
Copy-Item <dir>\site-studio\dist\client\assets\*.css <this tree>\site-studio\qa\style-equivalence\.out\base-assets\
```

Stop every server started in the temporary worktree, then remove it once the copy is checked:

```
git worktree remove --force <dir>
```

Build the tree under test (`npm run build` in `site-studio/`) and copy its CSS to `.out/after-assets/` the same way (empty the folder first, each time).

## Running and reading the output

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after qa/style-equivalence/.out/after-assets --json qa/style-equivalence/.out/summary.json
```

- `ERROR` lines are problems in one build (a duplicate custom property, an undefined `var()`, an `@import` after a rule, a file in only one build).
- `DIFF` lines are entries that exist in only one build: `only in before` is a rule or value that disappeared, `only in after` one that appeared. A changed value shows as one of each. The `#n` is the entry's position in its file.
- The prototype variables are listed with their resolved values in both builds.
- Sizes are the raw bytes of each file, gzip at level 9 and brotli at its default quality, with totals for each build.
- The last line is the summary. The exit code is 0 only when there are zero differences and zero errors.

Strings are compared as written: separators (`>`, `+`, `~`, `,`) in selectors are normalised only outside quoted strings, and `var()` inside a quoted string is not resolved.

Known limits: the check sees declared values, not cascade order between files at runtime or what a `::backdrop` inherits. The computed-style comparison below covers those, and the backdrop assertions that specs 3 and 6 (D-12) added to the browser tests cover the exact colours of three backdrops: the session-ended dialog's, the two-step-required dialog's and the Settings Remove key dialog's. The two-step offer's `::backdrop` is compared only by the computed-style capture.

## The computed-style capture and comparer (spec 2, D-11)

`browser-tests/style-capture.spec.mjs` visits 28 screen states in desktop Chromium, each at 1280 x 800 and then (the same page, `setViewportSize`) 390 x 844, and writes every element's computed style to `<STYLE_CAPTURE_OUT>/<state>-<width>.json`. `compare-computed.mjs` compares two such folders. Neither is a CI check: the capture file skips every test unless `STYLE_CAPTURE_OUT` is set, and it runs in the `chromium` project only (it is also skipped in `webkit-iphone`).

### Capturing

Build first, then run the one file with the one project, from `site-studio/`, and send Playwright's output folder somewhere outside the repository (no traces or `test-results` in the tree):

```
npm run build
# Git Bash
STYLE_CAPTURE_OUT=<absolute folder> npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output <scratch folder outside the repository> browser-tests/style-capture.spec.mjs
# PowerShell
$prior = $env:STYLE_CAPTURE_OUT; try { $env:STYLE_CAPTURE_OUT = "<absolute folder>"; npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output "<scratch folder outside the repository>" browser-tests/style-capture.spec.mjs } finally { if ($null -eq $prior) { Remove-Item Env:STYLE_CAPTURE_OUT -ErrorAction SilentlyContinue } else { $env:STYLE_CAPTURE_OUT = $prior } }
```

The PowerShell form puts the variable back as it was afterwards, because a variable left set would make a later `npm run test:browser` in the same session run the capture into that folder.

Use an empty output folder for each run (a file left from an earlier run with another state list would make the comparer report a missing state). The servers start fresh for each run, so the first state (set-up before set-up) is reached on a server whose set-up is still open. The run takes a few minutes. Keep captures under `.out/` (git ignores it) or outside the repository, never in a tracked folder: the base capture is `.out/base/`, its control `.out/base-control/`. `.out/` belongs to one worktree, so a capture another worktree will use is copied to a folder outside the repository, with a SHA-256 manifest beside it, and checked before it is used (Git Bash; the story's spec records where its copy is):

```
cd <copy> && sha256sum *.json > ../<copy name>.sha256      # once, when the copy is made
cd <copy> && sha256sum -c ../<copy name>.sha256            # before each use: every line OK
```

What a capture holds, per state and width:

- Every element in document order with its path (tag names and child indexes from `html`), its computed style (every property, `for (const name of style)`), and, where they exist, its `::before`, `::after` (when `content` is not `none` or `normal`), `::placeholder` (inputs and textareas), `::marker` (list items) and `::backdrop` (an open modal) styles. The `<head>` and the `.leaflet-container` subtree are not captured.
- Names starting `--` are not captured per element (the token file adds about 68 to every element). The five prototype variables (`--teal`, `--deep`, `--mint`, `--line`, `--muted`) are captured once, from `html`.
- Before each capture: requests to other hosts (fonts, map tiles) are answered empty, `prefers-reduced-motion` is `reduce`, the mouse is parked at (0, 0) except where a state hovers (the account menu's first item), one control is focused with the Tab key (wide capture only; the focus stays when the page narrows), and the page is still: no running animation and no DOM change for 500 ms.
- A same-origin `/assets/*.css` request that fails or is answered other than 200 or 304 stops the capture at once and names the file (deferred I1). Script chunks are not watched; when one failed in story 1.20's runs, the app showed its load-failure page, the state's landmark was not found and the test failed. A stop of either kind is a load failure, not a style difference: empty the output folder and run the whole capture again; never keep or compare a stopped run's files. Under load the local server refuses such requests now and then (`net::ERR_TOO_MANY_RETRIES`), so a capture can take a few attempts. If the same file stops every attempt, check that it is in `dist/client/assets` and is served before calling it a load failure.

The states, in order: 01 set-up page, 02 sign-in, 03 sign-in with a refusal, 04 projects list, 05 create project form, 06 project page ("Project not found", the page's own frame), 07 prototype workspace, 08 account menu (first item hovered), 09 pending-changes notice, 10 sign-out warning, 11 My account, 12 two-step set-up in My account (second step), 13 two-step-required dialog, 14 session-ended dialog, 15 reset notice, 16 Users, 17 a user's detail with its reset-link panel, 18 invite panel, 19 Administration Projects, 20 a project's members, 21 Settings, 22 Remove key dialog, 23 Activity, 24 invitation page, 25 reset-password page, 26 administrator recovery page, 27 two-step offer, 28 second-step sign-in page. Activity is captured before the key is saved for the Remove key dialog, so the capture's own settings changes are not in it.

Names, emails, passwords and project names are fixed strings in the capture file (made-up test values). The one map key is generated at run time, never printed or written, and removed again after its state.

Limits of the capture:

- Only 1280 and 390 px are captured, so a rule that lives only between those widths, or above 1280, is covered by the static check alone.
- Motion is captured with `prefers-reduced-motion: reduce` only.
- 390 is desktop Chromium resized: no touch, and hover and pointer stay desktop.
- The `<head>` and the `.leaflet-container` subtree are not captured.
- The `d` of the two-step QR code's path (state 12) is never recorded: it is drawn from an authenticator key, so the fixed text `left-out-key-derived` is written in its place, on every `path` inside the QR code's `svg` (found with `closest`), and nowhere else; every other path's `d` is compared. State 12 fails unless exactly one `d` was replaced, so a change to the QR code's markup cannot let the key through unnoticed.
- Pseudo-elements other than `::before`, `::after`, `::placeholder`, `::marker` and `::backdrop` (for example `::-webkit-details-marker`, `::-webkit-inner-spin-button`) are not captured.

### Comparing

```
node qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir> [--leave-out qa/style-equivalence/leave-out.txt]
```

- Before comparing, the comparer refuses and exits 2 if: `--before` and `--after` are the same real folder; either folder has no state file (`.json`); the two folders do not hold the same file names (it lists every name missing from each side); or a state file is not valid JSON or has no elements. It does not know how many states there should be: it prints `STATES <n> state files in each folder` so the count can be checked by eye.
- The two folders must hold the same state files, each with the same element paths in the same order (a different element count or path is an error naming the state and the first differing path).
- Per element and pseudo-element, every property must have the same value. A property present in one capture only is a difference. The five prototype variables must be equal.
- Left out: `width`, `height`, `inline-size`, `block-size`, `transform-origin`, `perspective-origin` (they follow text and the viewport; the static check covers their declarations), and the entries of the `--leave-out` file, one per line: `state | element path | property  # reason`. `state` is a file's name without `.json` (one width) or without its width (both). A line needs all three fields and a reason. The comparer refuses a file naming any property whose name is or ends in `color` (`color`, `background-color`, `border-*-color`, `accent-color`, `caret-color`, `-webkit-text-fill-color` and so on), `color-scheme`, `fill`, `stroke`, `fill-opacity`, `stroke-opacity`, `stop-opacity`, `flood-opacity`, `text-shadow`, `filter`, `backdrop-filter`, `background-image`, `border-image-source`, `mask-image` (and `-webkit-mask-image`), `list-style-image`, any `outline-*`, `box-shadow`, any `border-*-width`, `border-*-style` or `border-*-radius`, `font-size`, `z-index`, `opacity` or `min-height`. Non-colour text and size properties such as `letter-spacing`, `word-spacing`, `stroke-width` and `stroke-dasharray` remain allowed. If one of the refused properties varies between two captures of one build, the state is fixed or reported, never excused. An entry that matched nothing is noted.
- Every difference is printed as `DIFF <state> | <element path> | <property> | before: ... | after: ...`, then a `SUMMARY` line. The exit code is 0 only with zero differences and zero errors (2 for a bad command line, a refused leave-out file or a refused folder, as above).

### The control and the base capture

The capture is proved repeatable on the base build before it is used on the finished one: build the base commit in a temporary worktree outside the repository (as above), copy `browser-tests/style-capture.spec.mjs` into that worktree's `browser-tests/`, capture twice (the first run into this tree's `.out/base/` by its absolute path, so it is kept for the final comparison, never inside the worktree; the second into `.out/base-control/`), and compare the two with the leave-out file until the comparer reports 0 differences. Then remove the worktree. `leave-out.txt` lists what the control showed varying, each with its reason, and nothing else.
