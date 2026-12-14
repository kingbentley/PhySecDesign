# Style equivalence tools (story 1.20, extended by story 1.21)

Tools that show a styling change leaves every stylesheet rule as it was, and (story 1.21) every element, attribute, accessible name and interactive state of the screens as it was. `static-check.mjs` compares two production builds' CSS. The capture (`browser-tests/style-capture.spec.mjs`) and its comparers (`compare-computed.mjs`, `compare-dom.mjs`) compare what the browser shows. `coverage.mjs` lists what the capture's states never show. Builds and results go under `.out/` here, which git ignores.

| File | What it is |
|---|---|
| `static-check.mjs` | Compares two builds' CSS rule by rule (story 1.20). |
| `compare-computed.mjs` | Compares two captures' computed styles, and their forced hover, focus and attribute states. |
| `compare-dom.mjs` | Compares two captures' DOM files (elements, attributes, own text, added `ui-` classes) and accessibility snapshots. |
| `coverage.mjs` | Lists the screen classes and focus elements of `class-map.md` that no state of a capture shows. |
| `check-no-secrets.mjs` | Searches a capture folder for a secret, an app address, a link fragment or an id (story 1.21, spec 10); run on every capture before it is copied anywhere. |
| `expected-ui-classes.json` | The `ui-` classes each element may gain (`rules`, for `compare-dom.mjs --expect`), the tokens an element may never gain (`deny`, spec 10) and the lists `coverage.mjs` checks (`coverage`), written from `class-map.md` sections 2, 3, 6 and 7. |
| `../../tests/style-equivalence-comparers.test.mjs` | `npm test`: the comparers' and the secrets script's verdicts on minimal fixtures (spec 10). |
| `leave-out.txt` | What the computed-style control showed varying, each with its reason (empty so far). |
| `../../tests/style-capture-ci-guard.test.mjs` | Fails `npm test` if a workflow names `STYLE_CAPTURE_OUT`. |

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

## The capture and its comparers (story 1.20 spec 2, D-11; story 1.21 spec 2, D-12)

`browser-tests/style-capture.spec.mjs` visits 47 screen states in desktop Chromium, each at 1280 x 800 and then (the same page, `setViewportSize`) 390 x 844, and writes four files per state and width into `<STYLE_CAPTURE_OUT>`:

| File | Holds | Compared by |
|---|---|---|
| `<state>-<width>.json` | every element's computed style and its pseudo-elements' (story 1.20's file) | `compare-computed.mjs` |
| `<state>-<width>.forced.json` | the computed style of each interactive element under forced hover, focus and the attributes the code can set | `compare-computed.mjs` |
| `<state>-<width>.dom.json` | every element in document order: path, tag, attributes (`class` as a sorted token array), own text; the document's title and the body's class in its header | `compare-dom.mjs` |
| `<state>-<width>.aria.yml` | `page.locator("body").ariaSnapshot()` | `compare-dom.mjs` |

47 states at two widths is 376 files in a folder. Neither comparer is a CI check: the capture file skips every test unless `STYLE_CAPTURE_OUT` is set and `CI` is not, and it runs in the `chromium` project only (it is also skipped in `webkit-iphone`). `tests/style-capture-ci-guard.test.mjs` (in `npm test`) fails if any file under `.github/workflows/` names `STYLE_CAPTURE_OUT` (deferred I10).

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

The output folder must be empty: the capture fails before its first state, naming the folder, if it holds anything (deferred I5), so a stopped run's files are never mixed with a new run's. The servers start fresh for each run, so the first state (set-up before set-up) is reached on a server whose set-up is still open. The run takes a while (every state is captured twice, and every interactive element is forced three or more times). Keep captures under `.out/` (git ignores it) or outside the repository, never in a tracked folder: the base capture is `.out/base/`, its control `.out/base-control/`. `.out/` belongs to one worktree, so a capture another worktree will use is copied to a folder outside the repository, with a SHA-256 manifest beside it covering the `.json` and `.yml` files (the first form of this file covered `*.json` only, which left the aria files unchecked), and checked before it is used (Git Bash; the story's spec records where its copy is):

```
cd <copy> && sha256sum *.json *.yml > ../<copy name>.sha256      # once, when the copy is made
cd <copy> && sha256sum -c ../<copy name>.sha256                  # before each use: every line OK
```

What a capture holds, per state and width:

- **Computed styles** (`.json`): every element in document order with its path (tag names and child indexes from `html`), its computed style (every property, `for (const name of style)`), and, where they exist, its `::before`, `::after` (when `content` is not `none` or `normal`), `::placeholder` (inputs and textareas), `::marker` (list items) and `::backdrop` (an open modal) styles. The `<head>` and the `.leaflet-container` subtree are not captured. Names starting `--` are not captured per element (the token file adds about 68 to every element). The five prototype variables (`--teal`, `--deep`, `--mint`, `--line`, `--muted`) are captured once, from `html`.
- **DOM** (`.dom.json`): the same elements and paths; per element `tag`, `attrs` (an object with its names sorted, `class` an array of its tokens sorted) and `text` (its own text nodes joined and trimmed). Header: `title` (`document.title`), `bodyClass` (`document.body.className`), `masks` (the counts of the values replaced, below), `elementCount`.
- **Accessibility tree** (`.aria.yml`): Playwright's `ariaSnapshot()` of `body`, masked as the DOM is.
- **Forced states** (`.forced.json`): one CDP session (`page.context().newCDPSession(page)`; `DOM` and `CSS` enabled). Every visible element is a target of the forced states it takes: `button` and `a[href]` take forced `hover`; `button`, `a[href]`, `input`, `select`, `textarea` and `[tabindex]` take forced `focus` together with `focus-visible` (a keyboard focus) and forced `focus` alone (a click). The capture marks each target with a temporary `data-capture-id` attribute after the DOM file is written and removes every one before it finishes, so the DOM file never shows it. For each target and forced state, `CSS.forcePseudoState` is set on the element, its computed style is read (and its `::before` and `::after`), and the forced state is cleared before the next. Then the attributes the code can set, only on the elements whose JSX sets them (the list `FORCED_ATTRIBUTES` in the capture file, by source file and line, found by a search of `aria-disabled`, `disabled=` and `aria-invalid` in the Epic 1 JSX): `aria-disabled="true"` (read, then read again with `hover` forced too), `disabled`, and `aria-invalid="true"` on the field controls whose JSX sets it. The attribute is put back to its earlier value or absence. Spec 10 added four combinations, each read with the attribute still set: `aria-invalid` with forced `focus,focus-visible` and with forced `focus` (on every target that takes focus), `disabled` with forced `hover` (on every target that takes hover), and `aria-disabled` with forced `focus,focus-visible` (on every target that takes focus, after the `+hover` record). A record is `{ p, f, d, x? }`: the element's path, the forced state (`hover`, `focus,focus-visible`, `focus`, `attr:aria-disabled`, `attr:aria-disabled+hover`, `attr:aria-disabled+focus,focus-visible`, `attr:disabled`, `attr:disabled+hover`, `attr:aria-invalid`, `attr:aria-invalid+focus,focus-visible`, `attr:aria-invalid+focus`), `d` the properties whose value differs from the element's unforced style (the file says `"format": "delta"`; the unforced style is in the `.json` file, compared on its own) and `x` the whole styles of its `::before` and `::after` where they exist. No Tab key is pressed any more (deferred I7): forced `focus-visible` replaces the one Tab press, at both widths, on every element that can take focus.
- **Proof that forcing works.** On state 02 at 1280 the capture checks, before it writes the forced file, that the sign-in button's `background-color` differs between plain and forced `hover`, and that its `outline-style` is `solid` under forced `focus-visible` and `none` under forced `focus`. If Chromium refused `focus-visible` it stops: that is an Ask First (limit 3 of D-12).
- **Proof that the combinations work** (spec 10). On state 02 at 1280, for the first `.signin-field input` (the email field), the `d` of `attr:aria-invalid+focus,focus-visible` must differ from the `d` of `attr:aria-invalid` and from the `d` of `focus,focus-visible`, each in at least one property. It logs `COMBINATION PROVED on 02-sign-in: ...` with the property names only, and stops the run if either is equal.
- Before each capture: requests to other hosts (fonts, map tiles) are answered empty, `prefers-reduced-motion` is `reduce`, the mouse is parked at (0, 0) except where a state hovers (the account menu's first item), and the page is still: no running animation and no DOM change for 500 ms.

**Masking** (D-12 step 2, review E3). Values the server or the clock makes, or that are secrets, never reach a file: they are replaced with fixed placeholders in the DOM and aria files, each replacement counted per state. The kinds: `two-step-key` (the key's text in state 12), `qr-path` (the QR code path's data, state 12), `invite-link` (the invitation link field's value, state 36), `reset-link` (the reset link field's value, state 17), `recovery-code` (a recovery code list item or the recovery code field's value; no state shows one), `key-last4` (Settings' "Saved key ending in ...", state 22), `password` (the `value` attribute of an `input[type="password"]` that is not empty, a secret found by value in the aria snapshot too; states 31, 32, 33, 34, 41 and 46), `app-address` (the test server's own absolute address, `http(s)://` then `127.0.0.1`, `localhost` or `[::1]`, an optional port and the rest of the URL, replaced wherever it shows in text, an attribute or the aria snapshot: Settings' URL field, states 21, 22 and 41), `time` (a date, a date and time, an ISO instant or "Last used now", wherever it shows: expiries, last use, event times, dates of creation) `href-id` (an id in an `href` or an aria snapshot's `/url:` line, and any fragment or query) and `uuid` (a project's or an account's id outside an `href`: an option's `value`, the invite panel's radio group `name` and the `id` and `aria-labelledby` made from it; added when the base's control run showed them varying). The secrets are found in the aria text by value and replaced there too. The expected count of each kind per state is `EXPECTED_MASKS` in the capture file, exact for every kind: the DOM counts under the kind's name (`time`, `href-id`, `uuid`, and the secret kinds) and the aria snapshot's counts under `aria:<kind>` in the same entry (absent means 0). A kind with a count that differs from its expectation, in either file, fails the state with its name and the kind, never a value. The residue check, run on everything that would be written, also fails the state when any of these is still present: a secret by value (the key, a link, a recovery code), a date or time of the two date patterns, the last characters of a saved key, or a UUID. Each capture prints a `MASKED` line with the counts only. The one map key and every authenticator key are never written or printed.

Fixed strings: names, emails, passwords, project names and the made-up recovery code are fixed strings in the capture file (made-up test values); the one map key is generated at run time and removed again after its state.

**Failed asset requests** (deferred I1, I8). A same-origin `/assets/*.css` request that fails or is answered other than 200 or 304 stops the capture at once and names the file. Script chunks are not watched by name; when one fails, the app shows its load-failure page, the state's landmark is not found and the test fails. The local server refused such requests now and then (`net::ERR_TOO_MANY_RETRIES`). What is thought to cause it: the servers are `wrangler dev` on https, whose listener closes a connection idle for about five seconds; Chromium keeps up to six idle connections to 127.0.0.1 and, on a page load after a gap, asks for the stylesheet and the script chunks on sockets the server has closed; it resends a request that fails on a reused connection twice only, and each resend can draw another dead socket, so the third failure is `ERR_TOO_MANY_RETRIES`. So each same-origin `/assets/` request is now answered through `route.fetch()` and fetched again up to three more times when it throws or is not answered 200 or 304 (a `ASSET RETRIED` line says so); only after the retries are used up does the page see the failure and the stylesheet watcher stop the capture. A stop of either kind is a load failure, not a style difference: empty the output folder and run the whole capture again; never keep or compare a stopped run's files.

The states, in order: 01 set-up page, 02 sign-in, 03 sign-in with a refusal, 04 projects list, 05 create project form, 06 project page ("Project not found", the page's own frame), 07 prototype workspace, 08 account menu (first item hovered), 09 pending-changes notice, 10 sign-out warning, 11 My account, 12 two-step set-up in My account (second step), 13 two-step-required dialog, 14 session-ended dialog, 15 reset notice, 16 Users, 17 a user's detail with its reset-link panel, 18 invite panel, 19 Administration Projects, 20 a project's members, 21 Settings, 22 Remove key dialog, 23 Activity, 24 invitation page, 25 reset-password page, 26 administrator recovery page, 27 two-step offer, 28 second-step sign-in page. Activity is captured before the key is saved for the Remove key dialog, so the capture's own settings changes are not in it. Added by story 1.21, each reached as the named browser test reaches it (the comment beside each test in the capture file names it): 29 sign-in with field errors, 30 set-up with field errors, 31 the invitation page with field errors, 32 the reset-password page with field errors, 33 the recovery page's alert (with its Sign in link), 34 My account with field errors and its "Name saved." status line, 35 the invite panel with field errors, 36 the invite panel's result (the link and the copy button), 37 Users with the unused links' status line, 38 a user's detail with an error line and a confirmation step, 39 a project's members with a field error, 40 the same page with the remove step, 41 Settings with field errors and a group's status line, 42 Activity with a date error, 43 the create-project form with a field error, 44 the two-step-required dialog with its sign-out warning, 45 the session-ended dialog with its sign-out warning, 46 the invitation page's alert with its Try again button (the one `ui-button-danger-outline`), 47 the reset-password page's "Done" view. In every Epic 1 form the page's own submit clears the form-wide alert before it checks the fields and shows an alert only when the fields passed, so no screen shows field errors and its alert at once: each state shows one of them.

Limits of the capture:

- Only 1280 and 390 px are captured, so a rule that lives only between those widths, or above 1280, is covered by the static check alone.
- Motion is captured with `prefers-reduced-motion: reduce` only.
- 390 is desktop Chromium resized: no touch, and hover and pointer stay desktop.
- The `<head>` and the `.leaflet-container` subtree are not captured.
- The DOM comparison compares attributes and own text, not event handlers: a behaviour change inside a shell is seen only by the browser tests and by review.
- The forced states cover only the attributes the code can set, on the elements whose JSX sets them; a selector in `FORCED_ATTRIBUTES` is as narrow as an element's classes and place allow, and a few reach a sibling the JSX does not set the attribute on (noted in the list). Forced `:hover` and `:focus-visible` rely on Chromium's DevTools protocol.
- The `d` of the two-step QR code's path (state 12) is never recorded: it is drawn from an authenticator key, so the fixed text `left-out-key-derived` is written in its place in the computed file (and `[qr-path]` in the DOM file), on every `path` inside the QR code's `svg` (found with `closest`), and nowhere else; every other path's `d` is compared. State 12 fails unless exactly one `d` was replaced, so a change to the QR code's markup cannot let the key through unnoticed.
- Pseudo-elements other than `::before`, `::after`, `::placeholder`, `::marker` and `::backdrop` (for example `::-webkit-details-marker`, `::-webkit-inner-spin-button`) are not captured, and the forced states read `::before` and `::after` only.

### Comparing the computed styles

```
node qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir> [--leave-out qa/style-equivalence/leave-out.txt]
```

- It reads only `<state>-<width>.json` and `<state>-<width>.forced.json` (files are chosen by name; the capture's `.dom.json` and `.aria.yml` files are never opened).
- Before comparing, the comparer refuses and exits 2 if: `--before` and `--after` are the same real folder; either folder has no state file; the two folders do not hold the same state files and the same forced-state files (it lists every name missing from each side); or, in either folder, a state has its `.json` but not its `.forced.json` (or the reverse; the line names the state and the folder), or a state file is not valid JSON or has no elements, or an element or pseudo-element has a value list (`s`) of a different length from its property list (its own `n`, else the file's `props`), or a forced file has no `records` array or its `recordCount` is not the length of its `records`. It does not know how many states there should be: it prints `STATES <n> state files and <m> forced-state files in each folder` so the counts can be checked by eye.
- The two folders must hold the same state files, each with the same element paths in the same order (a different element count or path is an error naming the state and the first differing path), and the same forced records (the same path and forced state, in the same order; otherwise an error naming the first three that differ).
- Per element and pseudo-element, every property must have the same value. A property present in one capture only is a difference. The five prototype variables must be equal. In a forced file the same, per record: the properties each forced state changed, and the `::before` and `::after` styles.
- Left out: `width`, `height`, `inline-size`, `block-size`, `transform-origin`, `perspective-origin` (they follow text and the viewport; the static check covers their declarations), and the entries of the `--leave-out` file, one per line: `state | element path | property  # reason`. `state` is a file's name without `.json` or `.forced.json` (one width) or without its width (both); a forced record's path is the element's path plus ` [forced <state>]`, and a pseudo-element adds `::before` or `::after`. A line needs all three fields and a reason. The comparer refuses a file naming any property whose name is or ends in `color` (`color`, `background-color`, `border-*-color`, `accent-color`, `caret-color`, `-webkit-text-fill-color` and so on), `color-scheme`, `fill`, `stroke`, `fill-opacity`, `stroke-opacity`, `stop-opacity`, `flood-opacity`, `text-shadow`, `filter`, `backdrop-filter`, `background-image`, `border-image-source`, `mask-image` (and `-webkit-mask-image`), `list-style-image`, any `outline-*`, `box-shadow`, any `border-*-width`, `border-*-style` or `border-*-radius`, `font-size`, `z-index`, `opacity`, `min-height`, and, since story 1.21 (deferred I4), `cursor`, `font-weight`, `display` and `text-decoration-line`. Non-colour text and size properties such as `letter-spacing`, `word-spacing`, `stroke-width` and `stroke-dasharray` remain allowed. If one of the refused properties varies between two captures of one build, the state is fixed or reported, never excused. An entry that matched nothing is noted.
- Every difference is printed as `DIFF <state file> | <element path> | <property> | before: ... | after: ...`, then a `SUMMARY` line. The exit code is 0 only with zero differences and zero errors (2 for a bad command line, a refused leave-out file or a refused folder, as above).

### Comparing the DOM and the accessibility tree

```
node qa/style-equivalence/compare-dom.mjs --before <dir> --after <dir> (--expect qa/style-equivalence/expected-ui-classes.json | --no-expect) [--leave-out <file>]
```

- It reads only `.dom.json` and `.aria.yml` files. It refuses (exit 2) as `compare-computed.mjs` does: the same real folder; no DOM file in either; the two folders not holding the same DOM files and the same aria files (every missing name is listed), or a state with one of its two files only; a DOM file that is not valid JSON or has no elements.
- Per state and width: the document title, the body's class and the whole accessibility snapshot are compared byte for byte (a difference names the first differing line of the snapshot). The two folders must hold the same elements with the same paths in the same order: a different count or path is an ERROR naming the first differing path, and the rest of that state is not compared (the build fixes the markup, never the comparer). Per element the tag, the own text and every attribute (names and values) must be equal.
- `class` is the one exception. `after` must hold every token `before` held. It may hold extra tokens only if each starts with `ui-`; with `--expect`, an extra `ui-` token must also be one the expected map allows the element. Without `--expect`, every added `ui-` token is a `DIFF ... class: ui- token added with no --expect map (<token>)`, unless `--no-expect` is given, which accepts added `ui-` tokens unchecked (use it for a base-against-base control run, which adds none). `--expect` and `--no-expect` together are a usage error (exit 2). `expected-ui-classes.json` holds `rules`, each `{ tag?, classes?, not?, within?, add }`: a rule matches an element with that tag, whose own screen classes (those not starting `ui-`) include every name in `classes` and none in `not`, and which has an ancestor with the class `within`; an element may gain the union of the `add` lists of the rules that match it. The focus tokens (`ui-focus-ring`, `ui-focus-target`) are matched by tag, because most headings, status lines and links have no class of their own, so for them the map is an upper bound.
- **The deny list** (spec 10). `expected-ui-classes.json` also holds `deny`, read with `--expect`. A deny rule has `why` (a reason naming its decision) and matchers: `tag`, `classes` and `not` as in `rules`; `attrs`, an object of attribute name to exact value; `inside` and `notInside`, a screen class on the element itself or on any ancestor (inclusive, unlike `within`). It needs at least one of `tag`, `classes`, `attrs` or `inside`, and exactly one of `tokens` (the `ui-` tokens it denies) or `only` (the only `ui-` tokens it allows; `[]` denies all). An added `ui-` token that a matching deny rule refuses is a `DIFF ... class: ui- token denied for this element (<token>; <why>)`, even when a `rules` entry gives it. A malformed deny rule refuses the file (exit 2). The five rules: D-8 (a link inside `user-detail-projects`, an input inside `project-members-roles` beyond `ui-choice`, the reset page's Done paragraph: no focus class), D-10 (inside `settings-dialog`: no dialog class) and the prototype (inside `app`, outside `account-menu`: no `ui-` token).
- `--leave-out` names attributes a run may vary: `state | element path | attribute  # reason`. It may never name `class`, `role`, an `aria-*` attribute, `tabindex`, `hidden`, `style`, `href`, `disabled`, `type`, `id`, `inert` or `open` (the file is refused, exit 2). Without it nothing is left out. A line that matched no compared attribute is an `ERROR leave-out line <n> matched no compared attribute` and the exit code is 1.
- Every difference is printed as `DIFF <file> | <element path> | <what> | before: ... | after: ...`, then a `SUMMARY` line; exit 0 only with zero differences and zero errors.

### Listing what the states never show

```
node qa/style-equivalence/coverage.mjs --base <dir> [--expect qa/style-equivalence/expected-ui-classes.json]
```

It reads the base capture's `.dom.json` files and lists every screen class of `class-map.md` section 3 that no element of any state carries (`UNSEEN CLASS`) and every element of section 6 that no state shows (`UNSEEN ELEMENT`, found by the match in the `coverage.focus` list of the expected file). It is a listing, not a check: `evidence.md` gives, for each, the browser test that covers it instead.

### Searching a capture for secrets

```
node qa/style-equivalence/check-no-secrets.mjs <folder> [--capture-file <path>]
```

Run it on every capture before copying it anywhere. It reads every file under the folder and prints `SECRET <relative file> | <kind>` once per file and kind (never the value) for any of eight kinds, then a count, and exits 1: `otpauth` (`otpauth:`, any case); `base32` (16 or more of `[A-Z2-7]` in a row, or four or more groups of four separated by one space or hyphen); `app-address` (`http(s)://` then `127.0.0.1`, `localhost` or `[::1]`); `link-fragment` (`/invite` or `/reset`, an optional `/`, then `#` and text); `uuid` (the 8-4-4-4-12 form, any case); `recovery-code` (a two-step recovery code as `newRecoveryCode` in `server/installation/twoStepStore.ts` makes it: 16 lower-case symbols of `RECOVERY_CODE_ALPHABET` in `shared/twoStep.ts`, plain or as shown, four groups of four joined by hyphens; a plain one needs at least one letter; neither may sit inside a longer run of letters and digits); `admin-code` (an administrator recovery code or set-up code as `generateRecoveryCode` and `generateSetupCode` make it: 24 upper-case symbols of `SETUP_CODE_ALPHABET` in `scripts/deploy-cloudflare.mjs`, plain or as `groupCode` prints it, six groups of four joined by hyphens; `base32` misses a code holding 8 or 9); `made-up-secret` (any string constant of the capture file whose name contains `PASSWORD`, or `MADE_UP_RECOVERY_CODE`). It does not look for the authenticator key, the last characters of a saved key (`key-last4`) or the QR code's path: the capture's own residue check, which fails a state that still holds one, is what covers them. It reads those constants from `browser-tests/style-capture.spec.mjs`, or from `--capture-file`, with a regular expression and never imports the file; with fewer than the five today's file has, it exits 2. On a clean folder it prints `NO SECRETS <files> files, <bytes> bytes, 8 kinds checked` and exits 0; a missing or empty folder or a bad command line exits 2. `tests/style-equivalence-comparers.test.mjs` plants each kind, built at run time from pieces, and checks that no planted value is printed.

### The control and the base capture

The capture is proved repeatable on the base build before it is used on the finished one: build the base commit in a temporary worktree outside the repository (as above), copy `browser-tests/style-capture.spec.mjs` into that worktree's `browser-tests/`, capture twice into empty folders (the first run into this tree's `.out/base/` by its absolute path, so it is kept for the final comparison, never inside the worktree; the second into `.out/base-control/`), and compare the two with both comparers until each reports 0 differences. Then remove the worktree. `leave-out.txt` lists what the control showed varying, each with its reason, and nothing else.

**The v2 base (spec 10).** The four forced combinations change every `.forced.json`, so `8edcf38` was captured again with them (twice, control at 0 differences on both comparers, `check-no-secrets.mjs` clean) and copied, with its manifest, to the shared notes folder as `story-1-21-base-capture-8edcf38-v2`. The comparisons of specs 3 to 9 use it; the first base and its manifest are kept untouched. The base commit stays `8edcf38`. The first base was captured before the `password` and `app-address` masking existed, so it holds the capture's made-up passwords and the test server's address in 24 files (`check-no-secrets.mjs` exits 1 on it); use the v2 base.
