# Story 1.21: evidence

## Spec 1: components.css, its import, and the guards

Built on 2026-12-12 in the worktree `story-1-21-build-1-b2ebe6`, on the branch cut from `story/1.21` at `b7d2799` (`develop` at `8edcf38` plus the frozen spec folder). The comparison base is `8edcf38`. The implementer was Sonnet 5.5. The build session (Opus 5.5) ran every check below unless a line says otherwise.

### The Settings recount (D-6)

`brownfield.md` section 1's table stands as measured:

- 13 Epic 1 stylesheets, 611 rules, 2,078 declarations.
- 68 focus rules with an outline; section 2 gives the count for each file.
- Settings joins the families it already matches: buttons, the alternative-border fields with their hints and errors, the fifth copy of `ui-notice`, and `ui-button-busy-dim`.
- The checkbox joins the radio buttons in the one added kind, `ui-choice`.
- No component is added. The information notice, the warning note, the group boxes and the Remove key dialog stay on the screen (D-7, D-10).

The new style test recounted the focus rules itself. Each of the 13 `FOCUS_LISTED` counts (6, 6, 1, 3, 3, 5, 8, 22, 3, 3, 2, 3, 3, total 68) passes as `brownfield.md` section 2 records it, with no adjustment. No count differs, so nothing fell under Ask First.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (`tsc -p tsconfig.json --noEmit`, no output, exit 0) |
| `npm test` | `ℹ tests 1133`, `ℹ pass 1133`, `ℹ fail 0`, `ℹ skipped 0`. This includes kind 8, the import-order case, the `components.css` assertion and `tests/ui-boundary.test.mjs`, which reports the diagnostic "src/ui/ does not exist yet: nothing to check". |
| `npm run build` | green (`✓ built in 12.32s`) |
| Built CSS order | In `dist/client/assets/index-DjUmiQna.css`, the file starts with the Google Fonts `@import`, then the token rule `:root,::backdrop{…}`. `components.css`'s first rule, `.ui-button-primary{`, starts at the next byte (offset 2104, the token rule closing at 2103). After its last rule, `.ui-focus-target:focus-visible{…}`, comes `.account-menu{…}`, the first screen rule. No `.ui-` selector appears after that point. |
| Browser files, `--project=chromium` (`account`, `session-in-place`, `two-step-required`, `settings`; output folder outside the repository) | `113 passed (14.7m)` |
| Browser files, `--project=webkit-iphone` (the same four files) | `113 passed (12.3m)`; no `D-12:` fallback line was printed, so WebKit read every `::backdrop` colour exactly |
| Static check (story 1.20's `static-check.mjs`) against a base build of `8edcf38` | `SUMMARY files 9, entries compared 7677, differences 119, errors 0, prototype variables equal 5 of 5` |

**The static check.** I built `8edcf38` in a temporary worktree outside the repository and checked its CSS copy before removing the worktree: 9 files and 186,585 bytes on both sides. The tree under test gave 9 files and 190,219 bytes, copied the same way. Each copy went into an emptied folder under the gitignored `qa/style-equivalence/.out/`. The check exits 1 because of the differences, and these are the expected ones:

- All 119 are `only in after` and all are in `index.css`. Nothing is `only in before`, and there are no errors.
- Every selector is a `ui-` class.
- A script expanded `components.css`'s rules into (selector, property) pairs, in file order: 116 pairs. The build's minifier writes `.ui-dialog-backdrop`'s `inset:0` as four longhands (`top`, `right`, `bottom`, `left`), which makes 119. Compared with that expansion, the 119 `DIFF` entries match one for one, in order.
- No element carries a `ui-` class yet: the spec adds none to the JSX. So the new rules reach nothing on screen.

### Planted failures

The build session planted each case in the tree and reverted it. The implementer had shown the same cases on scratch copies.

| Planted | Result |
|---|---|
| `.x:focus-visible{outline:none}` appended to `src/admin/signin.css` | kind 8 fails: `admin/signin.css: 7 focus rules with an outline, more focus rules than recorded (6)`, then each rule's file, line and selector, ending `admin/signin.css:59: … .x:focus-visible` (`ℹ pass 51`, `ℹ fail 1`). Reverted, and `git diff` is empty for the file. |
| The same in a new unlisted `src/x.css` | kind 8 fails: `x.css:1: focus rule with an outline (refusal kind 8): .x:focus-visible`. Removed. |
| `.x:focus-within{outline:2px solid var(--color-accent)}` in a new `src/x.css` | passes (`ℹ pass 53`, `ℹ fail 0`). Removed. |
| `components.css`'s import moved after `import { App } from "./App.jsx";` in `src/main.jsx` | the import case fails: `src/main.jsx:9: the import right after theme/tokens.css must be theme/components.css`. Reverted. |
| `src/ui/Bad.jsx` with the seven breaks of the matrix (`../twoStepRequired.js`, `export { x } from "../projectStorage.js"`, `new WebSocket(u)`, `localStorage.getItem(k)`, `let x`, `const cache = new Map()`, `React.useState()`) | seven failures, each naming `src/ui/Bad.jsx` and its line (1 to 7). Folder removed. |
| `src/ui/` missing | the boundary test passes with `ℹ src/ui/ does not exist yet: nothing to check` |
| `expectSharedClasses` on a scratch page: a throwaway Playwright test with its own config in a temporary folder outside `browser-tests/`, deleted afterwards, output outside the repository | A bare `<button>Save</button>` fails with `"button.(no class) \"Save\" lacks ui-button"`. `within` on a classed block passes. `within` on an unclassed `role="dialog"` root fails, listing the root itself. `except` naming that root skips it. |

After the plants, `git status` shows only the spec's own files. The `main.jsx` revert first went back to `HEAD`, which dropped the implementer's two lines; they were restored from the copy taken before the plant, and the diff of `src/main.jsx` is exactly the two added lines. No planted file or line is in the tree.

The reader cases in both tests also cover each planted shape on small inputs, so `npm test` keeps checking them.

### Notes

- The four browser files import `browser-tests/backdrop-helpers.mjs`. `session-in-place.spec.mjs` also imports `BACKDROP_COLOUR`, because it uses the value itself. `:modal` is asserted at the start of `expectBackdropColours` and `expectSettingsBackdrop`, and it holds for the three native dialogs in both projects.
- `expectSharedClasses` is not called anywhere in this spec.

## Spec 2: the capture extended and the base captured

Built on 2026-12-12 in the worktree `story-1-21-build-2-d90ad4`, on the branch cut from `story/1.21` at `c74b231` (spec 1 merged). The base is `8edcf38`. The implementer was Sonnet 5.5. The build session (Opus 5.5) ran every capture, comparison and plant below. No application file, existing browser test or `playwright.config.mjs` changed.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0) |
| `npm test` | `ℹ tests 1135`, `ℹ pass 1135`, `ℹ fail 0`, `ℹ skipped 0` (spec 1's 1133 plus the two cases of `tests/style-capture-ci-guard.test.mjs`) |
| `npm run build` | green (`✓ built in 12.88s`) |

### The base, the control and this tree

How the base was made:

- `8edcf38` was built in a temporary worktree outside the repository (`npm ci`, `npm run build`).
- This spec's `style-capture.spec.mjs` was copied into it; `cmp` confirmed the copy byte-equal.
- It was captured twice, each time into an empty folder given by absolute path: `.out/base/` and `.out/base-control/`.

The command, run from the worktree's `site-studio/`, with Playwright's output in the session scratchpad:

```
STYLE_CAPTURE_OUT=<this tree>/site-studio/qa/style-equivalence/.out/<base|base-control> npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output <scratch> browser-tests/style-capture.spec.mjs
```

| Run | Result | Files |
|---|---|---|
| Base | `42 passed (5.3m)` | 376 = 47 states × 2 widths × 4 files |
| Control | `42 passed (5.1m)` | 376 |
| This tree (built, captured into `.out/after/`) | `42 passed (6.1m)` | 376 |

| Comparison | Result |
|---|---|
| `compare-computed.mjs --before .out/base --after .out/base-control --leave-out leave-out.txt` | `SUMMARY states 94, elements 9244, forced files 94, forced records 3684, pseudo-elements 470, properties compared 4586153, left out (built in 58300, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before .out/base --after .out/base-control`, with and without `--expect expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18494, ui- class tokens added 0, left out 0, differences 0, errors 0` |
| `compare-computed.mjs`, base against this tree | `… differences 0, errors 0` (same counts) |
| `compare-dom.mjs --expect …`, base against this tree | `… differences 0, errors 0` (same counts) |

`leave-out.txt` has no entry, because the control varied in nothing. All 47 states were reached at both widths. None was dropped.

**Runs before the kept pair.** None was kept or compared as the base, and every stopped or superseded run's files were deleted.

- **Attempt 1** stopped at state 45 (`39 passed, 1 failed, 2 did not run`). This was a reach error in the new test, not a load failure. The implementer fixed the test to reach the state as `pending-input.spec.mjs` 482 does.
- **Attempt 2** passed (`42 passed`). The build session then pinned every state's masking counts to the measured values (below), so the base had to be captured again.
- **The next pair** passed (`42 passed` twice). `compare-computed` found 0 differences, but `compare-dom` found 54. All 54 were server-made UUIDs of projects and accounts, with identical counts in both runs, in states 18, 20, 23, 35, 39, 40 and 42:
  - in `option` `value`s;
  - in the invite panel's radio `name`s;
  - in the `id` and `aria-labelledby` built from those names.

  A leave-out may never name an `aria-*` attribute. So the build session added a `uuid` masking kind (D-12 step 2: values that differ between runs are masked) and captured the pair kept above.

### States 29 to 47

Each state is reached as the named browser test reaches it. The capture file names that test in a comment beside each state.

| State | Reached as |
|---|---|
| 29-signin-field-errors | `signin.spec.mjs` "empty fields are explained on the page…" (482) |
| 30-setup-field-errors | `setup.spec.mjs` "a field that breaks a rule is not sent, is explained and is focused" (81) |
| 31-invitation-field-errors | `invitation.spec.mjs` "typing a password turns each rule met…" (406) |
| 32-reset-field-errors | `reset-page.spec.mjs` "Field checks, Set" (212) |
| 33-recover-alert | `recover.spec.mjs` "No answer: on the read, and on the use…" (516) |
| 34-my-account-errors | `account.spec.mjs` "Name, criterion 2" (244) and "Password, rules" (307) |
| 35-invite-field-errors | `invitation.spec.mjs` 713, then the panel's empty submit (no existing test submits it empty) |
| 36-invite-result | `invitation.spec.mjs` "inviting shows the link once with Copy…" (220) |
| 37-users-links-status | `users-links.spec.mjs` "Cancel invitation" (286) |
| 38-user-detail-step | `user-detail.spec.mjs` "Refused name" (1238) and "Role: Change role asks first" (430) |
| 39-members-field-error, 40-members-remove-step | `project-members.spec.mjs` "No person: Add with Choose a person" (311) and its Remove test |
| 41-settings-errors | `settings.spec.mjs` "Saves on its own" (335) and "Bounds" (477) |
| 42-activity-date-error | `activity.spec.mjs` "To before From…" (509), with fixed dates |
| 43-create-project-error | `projects.spec.mjs` "Create, bad…" (426) |
| 44-required-signout-warning | `two-step-required.spec.mjs` "Required while open, Over My account, Sign out" (271); the unsaved name is stored as state 09 stores it |
| 45-ended-signout-warning | `pending-input.spec.mjs` "Criterion 16, the dialog's Sign out" (482) |
| 46-invitation-accept-failed | `invitation.spec.mjs` "when accepting fails…" (576) |
| 47-reset-done | `reset-page.spec.mjs` "Field checks, Set" (212), its last step |

Two departures from `brownfield.md` section 7, for the orchestrator. Nothing was worked around.

- **States 30 and 31 show the field errors without the alert.**
  - Every submit of `SetupPage.jsx` (121–127) and of the invitation form clears the alert before it checks the fields, and a field refusal never sets the alert. So field errors and the alert cannot show together.
  - The two states capture the field errors.
  - The alert's shown look is captured in states 33 and 46 for the invitation family. For set-up it is covered by `setup.spec.mjs`'s refusal tests.
- **State 46 is the accept-failed alert, not the "cannot be checked" view.**
  - The danger-outline Try again (`invitation-retry`, `InvitationPage.jsx` 215, `class-map.md` section 3) is in the accept-failed alert.
  - The "cannot be checked" view's Try again (line 99) is a plain `invitation-button`.

### Masking (counts only)

Each state's DOM-file replacements are exact and pinned in `EXPECTED_MASKS`. Both kept runs and the tree's run matched them.

Totals over both widths:

| Kind | Total | States |
|---|---|---|
| `two-step-key` | 2 | state 12 |
| `qr-path` | 2 | state 12 |
| `reset-link` | 2 | state 17 |
| `invite-link` | 2 | state 36 |
| `key-last4` | 2 | state 22 |
| `recovery-code` | 0 | no state shows one |
| `time` | 326 | 27 states |
| `href-id` | 80 | 21 states |
| `uuid` | 54 | 7 states |

The aria files' replacements are printed (as `aria:` kinds) but not asserted.

**No-secrets search.** Before the copy, every file of `.out/base/` was searched:

- no `otpauth` string;
- no base32 run of 16 or more characters (the form of an authenticator key);
- no link with a fragment, and no absolute `https://127.0.0.1` address (the form of a full invite or reset link);
- no element inside the recovery codes list;
- the capture file's made-up recovery code appears nowhere;
- `[two-step-key]` stands in place of the key (4 files).

The one run of 32 or more base64url-like characters is an SVG icon path in the prototype workspace (state 07). The search found nothing to remove.

### The kept base capture

The copy is at `C:\Users\Kevin\AppData\Roaming\Claude\side-session-notes\local_f1ffae76-ec6d-4b17-84ee-06a1cf7cd849\story-1-21-base-capture-8edcf38\`. Its manifest, `story-1-21-base-capture-8edcf38.sha256`, sits beside it (`sha256sum *.json *.yml`, 376 lines).

Checked before anything was removed:

- 376 files and 42,818,715 bytes in both the source and the copy;
- `sha256sum -c` gives 376 `OK` in the copy and 376 in the source.

The temporary worktree was removed after that check.

### The forcing proof (state 02, base)

The capture checks the proof on every run: all six full runs printed `FORCING PROVED on 02-sign-in`. The readings are for the sign-in button (`…/main[1]/form[2]/button[2]`) and are the same at 1280 and at 390:

- `background-color`: plain `rgb(0, 126, 115)`; forced `hover` `rgb(0, 108, 99)`.
- `outline-style`: forced `focus` with `focus-visible` gives `solid` (2px, offset 2px); forced `focus` alone gives `none`, no change from plain.

Chromium forced `focus-visible`, so nothing fell under Ask First.

**The rings, checked against `brownfield.md` section 6.** Every outline the base shows under forced `focus-visible` was grouped by ring (at 1280, every state except the prototype workspace):

| Ring | Elements | Which |
|---|---|---|
| 2px at 2px | 183 | |
| 2px at 4px | 85 | |
| 3px offset | 1 | the sign-out warning heading in the menu (D-9's exception) |
| the prototype's 3px `rgb(83, 181, 168)` at 3px | 5 | the user detail's membership links (states 17 and 38) and the members page's role radio buttons (states 20, 39 and 40) |
| the browser's `auto` ring | 1 | the reset page's Done paragraph (state 47) |

So exactly D-8's three elements show a ring that is not an Epic 1 ring, and the static pass missed none.

### Coverage (`coverage.mjs --base .out/base`)

`SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2`

Each unseen item, with the browser test that covers it:

| Unseen | Covered by |
|---|---|
| class `account-error` (`AccountMenu.jsx` 265) | `account.spec.mjs` "Menu load fails (row 32): … the menu says My account could not be loaded" (922) |
| class `activity-note` (`ActivityPage.jsx` 440, 441) | `activity.spec.mjs` "People unavailable (mocked)…" (784) and "People capped (mocked)…" (834) |
| class `invite-projects-note` (`InvitePanel.jsx` 47, 48) | `users-invite.spec.mjs` "No projects; projects fail…" (201) |
| class `project-page-button` (`ProjectPage.jsx` 166, 173) | `project-page.spec.mjs` "Load fails: a record read answering 500…" (201) and "Retry finds none…" (221) |
| element `setup-finished-link` (`SetupPage.jsx` 68) | `setup.spec.mjs` "completes set-up and confirms…" (314) reaches the page; no test asserts the link itself |
| element `project-members-standard` (`ProjectMembers.jsx` 491) | `project-members.spec.mjs` "Demoted, Try again: … shows the standard user's text…" (508) |

The coverage entry for D-8's membership links at first named the wrong ancestor, `user-detail-section`; the links sit in `.user-detail-projects`. The build session corrected it, and the links now show in states 17 and 38.

### Planted cases

Each case was planted, shown, and then removed.

| Planted | Result |
|---|---|
| A `ui-` class (`ui-button ui-button-primary`) added to the sign-in button, in a copy of the base | `compare-dom` 0 differences, with and without `--expect` (`ui- class tokens added 2`) |
| `ui-chip` added to the same button, with `--expect` | `DIFF … class: ui- token not in the expected map for this element (ui-chip)`, exit 1 |
| `signin-button` removed | `DIFF … class: token removed (signin-button)`, exit 1 |
| `extra-class` added | `DIFF … class: token added that is not a ui- class (extra-class)`, exit 1 |
| `type` changed to `button` | `DIFF … attribute type \| before: submit \| after: button`, exit 1 |
| The button moved one place up | `ERROR 02-sign-in-1280.dom.json: … first differing path at position 34`, exit 1 |
| The button's name changed in the aria file | `DIFF … 02-sign-in-1280.aria.yml line 11 \| accessibility snapshot \| before: - button "Sign in" \| after: - button "Log in"`, exit 1 |
| The forced-hover `background-color` changed in a forced file | `compare-computed`: `DIFF 02-sign-in-1280.forced.json \| … [forced hover] \| background-color \| before: rgb(0, 108, 99) \| after: rgb(1, 2, 3)`, exit 1 |
| A `compare-computed` leave-out line for each of `cursor`, `font-weight`, `display`, `text-decoration-line`, `background-color`, `outline-style` | each `REFUSED … may never be left out`, exit 2 |
| A `compare-dom` leave-out line for each of `class`, `role`, `aria-label` | each `REFUSED`, exit 2 (a line for `id` is accepted) |
| `"02-sign-in": { "two-step-key": 1 }` added to `EXPECTED_MASKS` (scratch copy, states 01 to 03) | `State 02-sign-in: the masking counts are not as expected (counts only, no value is shown): two-step-key: 0 replaced, expected 1.`; no file of state 02 written |
| `STYLE_CAPTURE_OUT` naming a folder that holds one file | `STYLE_CAPTURE_OUT <folder> is not empty: … Nothing was written.`; the folder unchanged |
| `CI=1` with `STYLE_CAPTURE_OUT` set | `42 skipped`; nothing written |
| `.github/workflows/zz-plant.yml` naming `STYLE_CAPTURE_OUT` | `npm test`: `ℹ pass 1134`, `ℹ fail 1`, "Named in: .github\workflows\zz-plant.yml:7"; file removed |
| Each stylesheet's first `route.fetch()` made to throw (state 01) | `ASSET RETRIED /assets/index-….css: answered after 1 more try` (and for `SetupPage-….css`); `1 passed` |
| Every stylesheet's `route.fetch()` made to throw (state 01) | `ASSET FAILED /assets/index-….css: still failing after 3 more tries`, then `The stylesheet /assets/index-….css failed (net::ERR_FAILED): the capture is stopped…`; `1 failed` |

After the plants:

- the capture file is byte-equal to the kept one (`cmp`);
- no workflow file was added;
- every scratch folder is deleted.

### Deferred I8: the `net::ERR_TOO_MANY_RETRIES` stops

**The likely cause, found before the retry was written.** The implementer read `serve.mjs` and Miniflare, and the build session checked what it found:

- The servers are `wrangler dev` over local HTTPS, six per run. Both projects' servers start even for `--project chromium`.
- Miniflare's own comment, above its dispatcher's `keepAliveTimeout: 1e3`, says workerd closes idle client sockets after about five seconds.
- `ERR_TOO_MANY_RETRIES` is Chromium's error for a request that failed three times on connections it reused.
- That fits keep-alive sockets the server closed during a pause (a scrypt sign-in, a forced-state pass), which the next page load then reused.

This explanation fits the error and the code. It was not measured.

Each run's log also shows one `TLS handshake failed: received fatal alert: CertificateUnknown` line per new browser connection: 127 in every full run. This is a known, harmless line (`deferred-work.md`, story 1.5 spec 8).

**What happened with the retry in place.** The capture now serves every same-origin `/assets/` request through `route.fetch()`, with up to three more tries.

- This spec made seven capture runs: six full, and one stopped by a test error.
- None of them logged `ERR_TOO_MANY_RETRIES`, an `ASSET RETRIED` line or an `ASSET FAILED` line.
- So each run took a single attempt as far as loading goes. Story 1.20 stopped on about half its runs.
- The retry path itself was exercised only by the plants above.

### Sizes of the base build (`8edcf38`)

Measured with a short Node script over `dist/client/assets`: raw bytes, `zlib.gzipSync` at level 9, and `zlib.brotliCompressSync` at default quality:

```
node -e "<for .css and .js: sum of raw, gzipSync(b,{level:9}).length, brotliCompressSync(b).length>" dist/client/assets
```

| | Files | Raw | gzip 9 | brotli |
|---|---|---|---|---|
| CSS | 9 | 186,585 | 40,590 | 34,668 |
| JavaScript | 34 | 2,067,125 | 618,738 | 510,176 |

The static check's own size table over the base CSS gives the same CSS totals (186,585 / 40,590 / 34,668; `index.css` 137,187 / 30,537 / 26,253).

For reference, this tree's build, with spec 1's `components.css` in it:

| | Raw | gzip 9 | brotli |
|---|---|---|---|
| CSS | 190,219 | 41,034 | 35,037 |
| JavaScript | 2,067,125 | 618,763 | 509,996 |

### Review and the patch round

The review step ran three layers, each on `opus` at medium effort: Blind Hunter, Edge Case Hunter and Verification Gap. They reported 33 findings in all. Each finding has a row and a verdict in the spec's Review Triage Log. There was one patch round. The implementer (Sonnet 5.5) made these changes:

- `compare-computed.mjs` refuses a folder in which a state has its `.json` without its `.forced.json`, or the reverse. Shown on scratch copies, with one forced file removed on both sides: `REFUSED 02-sign-in-1280 has a .json but no .forced.json in …`, exit 2.
- `checkMasks` now compares the aria counts as exactly as the DOM counts, using the measured `aria:` entries in `EXPECTED_MASKS`. It also fails a state if a UUID is still present after masking.
- A read taken after the 3-second transition wait runs out logs a line, `FORCED WAIT TIMEOUT …`.
- Each `FORCED_ATTRIBUTES` entry's hits over the whole run are logged at the end, as `FORCED SELECTOR …`.
- The CI guard fails if the real repository's `.github/workflows` folder is missing.
- Comments were added on the Activity selector's extra sibling and on the run-dependent counts of states 23 and 42.

The build session also swapped the line labels of the two Settings `aria-disabled` entries. Reload is line 526 and sits in `.settings-status-area`; Remove key is line 638 and sits in `.settings-actions`. Each selector already reached its own element, so this changes the log label only.

After the patches:

- `npm run typecheck` was clean, and `npm test` gave `ℹ tests 1135`, `ℹ pass 1135`, `ℹ fail 0`.
- The patched capture file was copied into a rebuilt worktree of `8edcf38` and captured once more into `.out/base-check/` (`42 passed`, 376 files). Against the kept copy's manifest, `sha256sum -c` gives 376 `OK`: the patched file writes exactly the kept base.
- This tree was captured again into `.out/after2/` (`42 passed`, 376 files). Against the base, `compare-computed` reports `differences 0, errors 0` and `compare-dom --expect` reports `differences 0, errors 0`, with the same counts as above.
- Neither run logged a `FORCED WAIT TIMEOUT` line, an `ASSET` line or `ERR_TOO_MANY_RETRIES`.
- With these two runs, this spec made nine capture runs (eight full). None needed a retry.

**Forced attributes no state reaches.** The selector tally is the same in both runs. 62 of the 68 entries reached at least one element. The other six reached none, because no state shows their button, so their forced busy look is not compared by the capture. The browser test that shows each button:

| Entry | Its busy look | Shown by |
|---|---|---|
| `ActivityPage.jsx` 497, Show older entries (`.activity-more`) | `ui-button-busy-dim` (D-4) | `activity.spec.mjs` "Older (mocked)…" (665) |
| `SettingsPage.jsx` 526, a group's Reload (`.settings-status-area`) | `ui-button-busy-dim` (D-4) | `settings.spec.mjs` "Stale (D-12)…" (550) |
| `InvitationPage.jsx` 99, the "cannot be checked" Try again | `ui-button-busy-fill` | `invitation.spec.mjs` 366 ("…the set-up state not checkable at the link…") |
| `ResetPasswordPage.jsx` 84, the "cannot be checked" Try again | `ui-button-busy-fill` | `reset-page.spec.mjs` "Cannot check, updating…" (410) |
| `SignInPage.jsx` 115, "Sign-in cannot be checked" Try again | `ui-button-busy-fill` | `signin.spec.mjs` "when the session read cannot be checked…" (422) |
| `main.jsx` 344, the same view inside the session-ended dialog | `ui-button-busy-fill` | `session-in-place.spec.mjs` "Cannot be checked after sign-in…" (454) |

These browser tests show the buttons. Whether any of them asserts the busy look was not checked.

## Spec 10: capture fixes and a new base

Built on 2026-12-12 in the worktree `story-1-21-capture-fix-4fc6cd`, on the branch cut from `story/1.21` at `d451983` (specs 1 and 2 merged). The implementer was Sonnet 5.5. The build session (Opus 5.5) ran every capture, comparison and check below. No application file, other browser test or `playwright.config.mjs` changed.

**From this spec on, every later spec compares against the v2 base:** `C:\Users\Kevin\AppData\Roaming\Claude\side-session-notes\local_f1ffae76-ec6d-4b17-84ee-06a1cf7cd849\story-1-21-base-capture-8edcf38-v2\`, with `story-1-21-base-capture-8edcf38-v2.sha256` beside it. The base commit stays `8edcf38`.

The first base (Spec 2 above) is kept untouched, but do not use it. It was captured before the `password` and `app-address` masking existed, and `check-no-secrets.mjs` exits 1 on it (24 files).

Specs 3 to 9 and `SPEC.md` name the base only as "the base" or `8edcf38`, never by its folder's path. A search for `base-capture`, `kept base` and `side-session-notes` found no such line, so none of them changed.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0) |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0`, `ℹ skipped 0` (spec 2's 1135 plus the 55 cases of `tests/style-equivalence-comparers.test.mjs`) |
| `npm run build` | green (`✓ built in 12.46s`) |

### The v2 base, its control and this tree

How the v2 base was made:

- `8edcf38` was built in a temporary worktree outside the repository (`npm ci`, `npm run build`).
- The final capture file was copied in; `cmp` confirmed the copy byte-equal.
- It was captured twice, into this tree's `.out/base-v2/` and `.out/base-v2-control/`, given by absolute path. `STYLE_CAPTURE_OUT` was set for each command only, and Playwright's output went to the session scratchpad.
- The worktree was removed after the copy was checked.

| Run | Result | Files |
|---|---|---|
| v2 base | `42 passed (5.2m)` | 376 |
| v2 control | `42 passed (5.2m)` | 376 |
| This tree (built, captured into `.out/after-v2/`) | `42 passed (5.6m)` | 376 |

| Comparison | Result |
|---|---|
| `compare-computed.mjs --before .out/base-v2 --after .out/base-v2-control --leave-out leave-out.txt` | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs`, the same pair, with and without `--expect expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18494, ui- class tokens added 0, left out 0, differences 0, errors 0` |
| `compare-computed.mjs`, the v2 copy against this tree | `… forced records 4232 … differences 0, errors 0` (same counts) |
| `compare-dom.mjs --expect …`, the v2 copy against this tree | `… differences 0, errors 0` (same counts) |

What the three runs' logs show:

- `leave-out.txt` gained no entry.
- Every run printed `FORCING PROVED` and `COMBINATION PROVED`.
- None logged `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES`.
- Each log has the known 127 `CertificateUnknown` lines.
- Six `FORCED SELECTOR` entries reach no state, as in spec 2.

### The forced combinations

Each base folder holds 4,232 forced records (spec 2: 3,684). The counts by kind are the `FORCED KIND` lines of the run, the same in all three runs. The last two columns count the records whose values differ from the same element's record with the attribute alone, or with the pseudo-class alone.

| Kind | Records | Differs from the attribute alone | Differs from the pseudo-class alone |
|---|---|---|---|
| `attr:aria-invalid+focus,focus-visible` | 180 | 158 | 134 |
| `attr:aria-invalid+focus` | 180 | 0 | 134 |
| `attr:disabled+hover` | 16 | 16 | 14 |
| `attr:aria-disabled+focus,focus-visible` | 172 | 172 | 134 |
| (spec 2's `attr:aria-disabled+hover`) | 172 | 94 | 134 |

- `attr:aria-invalid` has 188 records. The 8 without combinations are the invite panel's projects fieldset, which takes no focus.
- `attr:aria-invalid+focus` equals `attr:aria-invalid` everywhere. That is expected: forced `focus` alone draws no ring.

**The proof, on the v2 base**, for the sign-in email field (state 02, 1280):

- The capture printed `COMBINATION PROVED on 02-sign-in`.
- Against `aria-invalid` alone, the combination differs in `outline-color`, `outline-offset`, `outline-style` and `outline-width`.
- Against `focus` alone, it differs in every border colour and width property, physical and logical.

So when a field is invalid and has keyboard focus, both its invalid border and its focus ring show.

### Masking (counts only)

A trial capture of the base, made before the patch round, showed that `check-no-secrets.mjs` was right to fail:

- The DOM files held the `value` of password fields: the capture's made-up passwords in states 33, 34 and 46, and short typed test strings in states 31, 32 and 41.
- The aria files held the same values, found by value.
- Settings' URL field held the test server's absolute address, in states 21, 22 and 41.

The first base holds the same values. The patch round added two masking kinds, `password` and `app-address`, each pinned exactly in `EXPECTED_MASKS`.

Totals over both widths in the v2 base (`MASKED` lines):

| Kind | DOM | Aria |
|---|---|---|
| `password` (new) | 22 | 22 |
| `app-address` (new) | 6 | 6 |
| `two-step-key` | 2 | 2 |
| `qr-path` | 2 | 0 |
| `reset-link` | 2 | 2 |
| `invite-link` | 2 | 2 |
| `key-last4` | 2 | 2 |
| `time` | 326 | 470 |
| `href-id` | 80 | 76 |
| `uuid` | 54 | 76 |

### No secrets

| Folder | `check-no-secrets.mjs` |
|---|---|
| `.out/base-v2/` and `.out/base-v2-control/` | `NO SECRETS 376 files, 43082283 bytes, 6 kinds checked` (each) |
| The v2 copy | the same line |
| `.out/after-v2/` (this tree) | the same line |
| The first base (spec 2's copy, for the record) | `FOUND 24 findings in 24 of 376 files`: the made-up passwords and the test address; no value was printed |

### The kept v2 base

- The source `.out/base-v2/` and the copy each hold 376 files and 43,082,283 bytes.
- The manifest, `story-1-21-base-capture-8edcf38-v2.sha256`, has 376 lines (`sha256sum *.json *.yml`).
- `sha256sum -c` gives 376 `OK` in the copy and 376 in the source.
- The first base was then checked against its own manifest: 376 `OK`, unchanged.

### Planted cases

All of them are in `tests/style-equivalence-comparers.test.mjs`, which `npm test` runs.

**The comparers.**

| Planted | Result |
|---|---|
| Identical folders | 0 differences |
| A computed property changed | DIFF |
| A forced record changed | `[forced hover]` DIFF |
| A `ui-` class added | 0 differences |
| An unexpected `ui-` token, with `--expect` | DIFF |
| A class removed | DIFF |
| A non-`ui-` class added | DIFF |
| An attribute changed | DIFF |
| An element moved | ERROR naming the first differing path |
| The aria file changed | DIFF |
| A `.forced.json` without its `.json`, on both sides | REFUSED, exit 2 |
| Leave-out lines for `color`, and for `class`, `role` and `aria-label` | REFUSED, exit 2 |
| The same folder twice, and an empty folder, for each comparer | REFUSED, exit 2 |

**The deny list.** Each of the five rules refuses on the real `expected-ui-classes.json`:

| Rule | Refused tokens |
|---|---|
| D-8, the membership links | `ui-focus-ring`, `ui-focus-target` |
| D-8, the role radio buttons | `ui-field-control`, `ui-focus-ring` |
| D-8, the reset page's Done paragraph | `ui-focus-ring`, `ui-focus-target` |
| D-10, the Settings dialog | the four dialog classes |
| The prototype screens | `ui-button`, inside `.app` |

These pass, as they should:

- the radio gaining `ui-choice`;
- a Settings dialog button gaining `ui-button ui-button-primary`;
- the account trigger inside `.app .account-menu`;
- the `account-menu` element itself;
- a `p` with a different `data-testid`.

A deny rule wins over an allow rule that gives the same token; a control run without the deny rule passes. Sixteen malformed expect files are refused, exit 2: fifteen bad deny rules, and a `deny` that is not an array.

**The secrets script.** Every planted value is built at run time from pieces, and the test checks that none is printed. Each kind is caught and named once per file and kind:

- `otpauth`;
- `base32`, as one run and in groups;
- `app-address`, over `http`, `https`, `localhost` and `[::1]`;
- `link-fragment`, for `/invite#`, `/reset#` and `/reset/#`;
- `uuid`, in either case;
- each made-up constant, plain, JSON-escaped and YAML-quoted.

The other cases:

- near-misses pass, and a clean folder passes;
- a missing folder, an empty folder and a bad command line each exit 2;
- a capture file holding four constants exits 2;
- the real capture file's constants are found.

### Review and the patch round

The review ran three layers, each on `opus` at medium effort: Blind Hunter, Edge Case Hunter and Verification Gap. They reported 25 findings. The build session added one of its own, S1, from the trial capture. Each has a row in the spec's Review Triage Log.

There was one patch round, made by the implementer (Sonnet 5.5):

- the `password` and `app-address` masking, with pinned counts;
- a tally by kind that fails a run in which a combination kind has no record;
- stricter validation of deny rules;
- the escaped forms of the made-up values;
- more test cases;
- README sentences.

## Spec 3: Field, Message, CardPage, the two hooks and copyText

Built on 2026-12-12 in the worktree `story-1-21-build-3-2a73c4`, on the branch `claude/story-1-21-build-3-2a73c4`, cut from `story/1.21` at `dc899e1` (specs 1, 2 and 10 merged). The implementer was Sonnet 5.5. The build session (Opus 5.5) ran every capture, comparison, browser run and check below, and read the diff copy by copy against `shared-components.md`. No stylesheet, server file, capture tool or comparer changed. The line numbers below are those at `8edcf38`; `src/` had not changed since, and each copy was found where the spec says.

### The six parts (`site-studio/src/ui/`)

`Field.jsx`, `Message.jsx`, `CardPage.jsx`, `useFocusOnMount.js`, `usePageTitle.js` and `copyText.js` follow `shared-components.md` sections 1 to 6. Each has a header comment naming story 1.21, K26 and the copies it replaces. `tests/ui-boundary.test.mjs` passes on them: `✔ src/ui/ imports only what a shared part may, makes no network or storage call, holds no state`.

### Copies converted

| Part | Copies (file:line at `8edcf38`) |
|---|---|
| `Field` | The local `Field` of `SignInPage.jsx` 53, `SetupPage.jsx` 12 and `InvitationPage.jsx` 106 is now a one-line module-level wrapper that passes the screen's classes, so the calls are unchanged. Set-up's wrapper sets `hintAfterError`, and its `code`, `installationName` and `name` calls (171, 172, 176) pass `type="text"`. `PasswordField` (`TwoStepSetup.jsx` 53), `CodeField` (68) and `SecretField` (`MyAccount.jsx` 245) wrap `Field` and keep their names, exports and props. `TwoStepSetup.jsx`'s `FieldError` (48) is removed. Inline copies: `NewPasswordForm.jsx` 134–144 (the confirm field; its now-unused `passwordAgainError` id key is removed, because `Field` makes the same id), `InvitePanel.jsx` 212–231 (email and name), and `RecoverPage.jsx` 67–80 (the code field, with `hintClassName="invite-hint"`) |
| `Message` | `SignInPage.jsx` 586, `SetupPage.jsx` 167, `InvitationPage.jsx` 212 (the `<span>` and Try again stay inside), `InvitePanel.jsx` 247, `RecoverPage.jsx` 46 (`data-testid="recover-general"` passed through; the Sign in link stays inside), `ResetPasswordPage.jsx` 131, and `TwoStepSetup.jsx` 42 (`Alert`, now a wrapper that keeps its own focus effect) |
| `CardPage` | The `Frame` of `InvitationPage.jsx` 47, `RecoverPage.jsx` 34, `ResetPasswordPage.jsx` 43 and `SetupPage.jsx` 36. Set-up's brand line reads the same as the others'. Each `Frame` is a one-line module-level component over `CardPage`, so the frame `InvitationPage.jsx` passes to `TwoStepOffer` is never created inside a render |
| `useFocusOnMount` | The definitions in `SetupPage.jsx` 51, `InvitationPage.jsx` 41 and `ResetPasswordPage.jsx` 37 are removed and the hook is imported instead. Inline copies: `AccountMenu.jsx` 34, `SignInPage.jsx` 103, `MyAccount.jsx` 487, 560 and 850, `TwoStepSetup.jsx` 173, `InvitePanel.jsx` 263, and `CreateProjectForm.jsx` 57. No layout effect, including one inside a custom hook, sits between a ref's old `useRef` and its old effect, so layout effects run in the same order |
| `usePageTitle` | The `useDocumentTitle` of `SignInPage.jsx` 40 (both calls, with `enabled: !inDialog`), `InvitationPage.jsx` 26, `RecoverPage.jsx` 22 and `ResetPasswordPage.jsx` 23. The inline effects of `SetupPage.jsx` 201–209, `ProjectsPage.jsx` 75–83, `AdministrationPage.jsx` 149–152 with 156–162 (now one call), and `ProjectPage.jsx` 109–114 (the title only; its body-class effect at 117–121 stays) |
| `copyText` | `InvitePanel.jsx` 265–277, `ResetLinkPanel.jsx` 24–36 and `TwoStepSetup.jsx` 129–142. Each still calls `setCopy('idle')` first, keeps its words and fallback, and handles `false` in the same handler, before any `await`. `TwoStepSetup.jsx` keeps its stale-attempt guard |

### Copies kept, and why (from `shared-components.md`)

- `InvitationPage.jsx` 222–243 and `NewPasswordForm.jsx` 112–133: the live password-rules list sits inside the field's wrapper, after the error, and `Field` does not render it (review A1).
- `MyAccount.jsx` 205–221, the profile name field: an unsaved row sits between its lines, and it has three described-by ids. It still uses MyAccount's `FieldError` (`MyAccount.jsx` 72), so that `FieldError` stays; spec 5 adds `ui-field-error` to it.
- Copies with a different shape:
  - `CreateProjectForm.jsx` 119–128 (the hint and error come before the input);
  - Settings' five fields and its own `FieldError` (`SettingsPage.jsx` 547–658 and 507);
  - Activity's dates and selects (`ActivityPage.jsx` 432–466);
  - the members' select (`ProjectMembers.jsx` 579–595);
  - UserDetail's two inputs (846, 859).

  Specs 5 and 7 add the shared classes to these by hand.
- `SignInPage.jsx` 67, sign-in's `Shell`: it has a side panel, the installation name and `BrandMark size={44}`.
- `InvitePanel.jsx` 100: it focuses `refs.current.email`, a member of a refs object the form fills, so the hook is not a drop-in.
- The sixteen conditional focus effects (`brownfield.md` section 3.2) stay in their pages.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0), before and after the patch round |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0`, `ℹ skipped 0`, before and after the patch round |
| `npm run build` | green (`✓ built in 12.90s`). The patch round changed comments, one import's position and the added test. After a rebuild, all 50 files in `dist/client/assets` are byte-equal by SHA-256, so the capture below stands for the committed tree |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured once into `.out/after-build3/`, which git ignores. `STYLE_CAPTURE_OUT` was set for that command only, and Playwright's output went to the session scratchpad. The run gave `42 passed (5.6m)` and 376 files.

What the capture's log shows:

- `FORCING PROVED` and `COMBINATION PROVED` were both printed.
- No `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES` line.
- The known 127 `CertificateUnknown` lines.
- The same six `FORCED SELECTOR` entries that reach no state.
- Every pinned mask count held; a count that differs fails its state.

`leave-out.txt` is unchanged.

| Check | Result |
|---|---|
| `check-no-secrets.mjs .out/after-build3` | `NO SECRETS 376 files, 43089121 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after .out/after-build3` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after .out/after-build3 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18598, ui- class tokens added 400, left out 0, differences 0, errors 0` |

The DOM files give the 400 added tokens:

| Token | Added |
|---|---:|
| `ui-field` | 104 |
| `ui-field-control` | 104 |
| `ui-alert` | 64 |
| `ui-focus-ring` | 64 |
| `ui-field-error` | 26 |
| `ui-panel` | 20 |
| `ui-field-hint` | 18 |

Every one is a class the parts render. They appear in 23 states: 01, 02, 03, 11, 12, 13, 14, 18, 24, 25, 26, 28, 29, 30, 31, 32, 33, 34, 35, 44, 45, 46 and 47.

Attributes compared rose from 18,494 to 18,598 (+104). The inputs inside `Field` had no `class` attribute before; each now has one holding only `ui-field-control`. The comparer counts that as an added `ui-` token, not as a difference.

The titles and body classes are equal in every state. That includes state 14, where the sign-in is drawn inside the session-ended dialog (`enabled: false`).

### Browser files (one project at a time)

The sixteen files of the spec's Verification ran by full path, with `--output` in the session scratchpad.

| Project | Result |
|---|---|
| `chromium` | `376 passed`, `1 failed (49.6m)`. Re-run after the patch round, the failed test and `users-invite.spec.mjs` gave `10 passed (1.4m)` |
| `webkit-iphone` | `360 passed`, `1 failed`, `16 did not run (40.2m)`. Re-run alone, `setup.spec.mjs` gave `17 passed (1.4m)` |

The two failures:

- **chromium, `session-in-place.spec.mjs:1373`**: it failed at its first `page.goto`, before the test reaches any converted code. The page snapshot showed the app's load-failure page ("The projects page could not be loaded"). A script chunk had failed to load from the local server, the kind of failure deferred item I8 describes.
- **webkit-iphone, `setup.spec.mjs:66`**: `page.goto` failed with "Could not connect to server", and the file's other 16 tests did not run.

The added test is `users-invite.spec.mjs` 355, "Copy with no clipboard API…". It passed on both projects; the chromium pass is the re-run, which includes the patch round's selection check after the second press. The test works like this:

1. `addInitScript` removes `navigator.clipboard` before the page loads.
2. After one press, the status line says how to copy by hand, and the link is focused and selected.
3. A second press focuses and selects the link again.
4. A `MutationObserver` on the status line sees no empty text between the two presses.

### Review and the patch round

Three layers were started with `model: opus` and effort medium:

- Blind Hunter (B1–B12);
- Edge Case Hunter (E1–E2);
- Verification Gap (V1, plus two other findings).

All three reported Opus 5.5. None could confirm its effort, and each thought it looked low. They reviewed the diff against `dc899e1`. Each finding has a row in the spec's Review Triage Log.

There was one patch round, made by the implementer:

- the copy handlers' comment;
- `Field.jsx`'s header comment;
- in `CreateProjectForm.jsx`, an import moved back above its neighbour's comment;
- `AdministrationPage.jsx`'s citation of the review finding;
- the added test: the unused fixture removed, and the selection checked after the second press.

Nothing was written to `deferred-work.md`; the open items are in the build report.

## Spec 4: ModalDialog and PanelDialog, and the dialog tests

Built on 2026-12-12 in the worktree `story-1-21-build-4-a8662e`, on the branch `claude/story-1-21-build-4-a8662e`, cut from `story/1.21` at `5d63b7d` (specs 1, 2, 10 and 3 merged). The implementer was Sonnet 5.5 (D-22). The build session (Opus 5.5) ran the tests-first runs, the capture, the comparisons, the browser files and the checks below, and read the diff dialog by dialog against `shared-components.md` sections 7 and 8. No stylesheet, server file, capture tool, comparer, dependency or `SettingsPage.jsx` changed, and no existing assertion. Line numbers in the spec were read at `8edcf38`; build 3 moved several, so each copy was found by what the spec says of it.

### Tests first (D-16)

The tests were written before any shell existed, and run by the build session on the worktree's starting tree (`5d63b7d`, where the four dialogs are unchanged since `8edcf38`), built from that tree, with `-g "Story 1.21 spec 4"` over the five files:

| Project | On the unchanged tree | After the shells |
|---|---|---|
| `chromium` | `10 passed (1.2m)` | in the twelve files' run below, and the patched ones again (`5 passed (45.2s)`) |
| `webkit-iphone` | `10 passed (1.1m)` | in the twelve files' run below, and the patched ones again (`5 passed (38.8s)`) |

The order was kept by dispatching the implementer twice: first the tests only, with `src/` untouched (checked by `git diff --quiet HEAD -- src`), then, after the base runs above, the shells. Nothing was committed until the end. The patch round added two assertions to one of these tests and one new test (below); they assert behaviour the base has too, except the synchronous-throw copy test, which checks the `copyText` correction.

### The three parts (`site-studio/src/ui/`)

`focusable.js` (the one list), `ModalDialog.jsx` and `PanelDialog.jsx` follow `shared-components.md` sections 7 and 8: the same markup and attribute order, `ModalDialog`'s keys in a passive `useEffect` with `[]` plus the element's bubble-phase stop, `PanelDialog`'s in a `useLayoutEffect` with `[]` reading the latest `onRequestClose` from a ref, and `resumeOnClose`, `onClosed` (and `onResume`) read through refs updated on each render. `tests/ui-boundary.test.mjs` passes on them. `PanelDialog` passes `openLayer` a function that calls the page's latest `onResume`; for the invite panel, which passes none, a resume would call nothing, as before.

### The four dialogs, and where each page behaviour now sits

| Dialog | On the shell | Still in the page |
|---|---|---|
| Session-ended (`main.jsx` `SessionEndedDialog`) | `ModalDialog` with `signin-dialog-backdrop`, `signin-dialog`, `session-ended`, `session-ended-heading`, `headingRef`, `resumeOnClose={closingSignedIn}`, `onClosed` putting focus back on the element focused before it opened when still connected; the module `FOCUSABLE`, `openLayer` and `createPortal` imports gone | the sign-in module loading and retry (`live`, `loadSignIn`, `retryLoad`), the body it shows, `closingSignedIn`; the session channel and everything outside the component unchanged |
| Two-step-required and the offer (`TwoStepRequiredDialog.jsx` `AccountModal`) | `ModalDialog` with `two-step-modal-backdrop`, `two-step-modal`, `testId`, `labelledBy`/`label`, `headingRef`, `onClosed={() => { if (closingDone?.() === true) focusPageHeading(); }}`; the file's `FOCUSABLE` gone | the name `AccountModal` and its props for its two callers, `closesOthers` (dispatched in the wrapper's own layout effect), `focusPageHeading`, `closingDone` |
| Invite panel (`InvitePanel.jsx`) | `PanelDialog` inside its `createPortal`, with `invite-backdrop`, `invite-panel`, `labelledBy={headingId}`, `onRequestClose={onClose}`; its layer, key handler, trap and `FOCUSABLE` gone | the portal, the Email and result-heading focus, the alert and projects focus effects, the two-step-event listener, the close on demotion |
| My account (`MyAccount.jsx`) | `PanelDialog` inside its `createPortal`, with `my-account-backdrop`, `my-account-panel`, `labelledBy={headingId}`, `onRequestClose={close}`, `onResume={() => { loadNow.current({ keepView: true }); }}`; its layer, key handler, trap, `dialog` ref and `FOCUSABLE` gone | the portal, the heading focus (`useFocusOnMount`), the busy-gated `close`, the two-step-event listener, `loadNow` |

`closingDone?.()`: the spec's bullet writes `closingDone.current?.()`; the callers pass a function, as before build 4 (the old shell read it through a ref it set from the prop), so the code calls the function.

### Deliberate differences (D-11, D-21)

- One focusable list for both shells, the longer one (with `select` and `textarea`); neither panel holds either (searched again in this build).
- The invite panel's trap now also handles out-of-order focus inside the panel, as My account's does; no out-of-order element sits before its first item or after its last, so nothing a user can do changes (D-21). It already brought back focus from outside at the base: its test passes there and after.
- My account's key handler is now registered in a layout effect instead of a passive one.
- The invite panel's key handler is registered once instead of on each `onClose` change.
- The two-step wrapper's `closesOthers` dispatch now comes after the shell's heading focus; focus stays on the dialog's heading, as the A7 test shows over My account and over the invite panel.

### Carried from build 3

- `copyText.js`: the `writeText(…).then(…)` call is wrapped in `try { … } catch { return false; }`, so a synchronous throw takes each page's fallback, as before build 3. This corrects `shared-components.md` section 6's code, which is frozen and not edited. A test (`users-invite.spec.mjs` 431) uses a `writeText` that throws at once; with the `catch` removed it fails (`Received: ""`, chromium, one run by the build session), and passes with it.
- Copy with no clipboard API: `user-detail-security.spec.mjs` 776 (the reset link) and `two-step.spec.mjs` 1272 (Copy key and Copy codes), asserting the status words, the focus-and-select fallback and no emptied status between two presses.
- `two-step.spec.mjs`'s stale comment (`TwoStepSetup.jsx:131-134`) now names `useCopy`'s `copyText(text)` call at line 124.

### Per-dialog coverage after this spec (`browser-tests/`, file:line of the test)

| Dialog | Tab trap (both ways, target asserted) | Focus brought back from outside | Escape | Focus on close |
|---|---|---|---|---|
| Session-ended | `session-in-place.spec.mjs` 1786 (new); 506, 648 (stays inside) | 1786 (blurred to the body; limit 10); nothing focusable: 1816 (new, Tab and Shift+Tab keep the heading) | 506, 648, 785 onwards (does nothing) | 1816 (new: back to the element focused before, the path where the sign-in code is not yet loaded; limit 9) |
| Two-step-required | `two-step-required.spec.mjs` 240 (`expectFocusTrapped`) | 725 (new, blurred to the body) | 241 (does nothing) | 247, 353 (the page heading); 747 (new: its heading takes focus when it opens over My account and over the invite panel) |
| Offer after sign-in | 691 (new) | 691 (new, blurred to the body) | 691 (new, stays open, focus kept) | `two-step-required.spec.mjs` 356 onwards; `reset-page.spec.mjs` 371 onwards |
| My account | `two-step.spec.mjs` 1244 (new); 1233 onwards | 1244 (new, the account trigger) | `two-step.spec.mjs` 327, 1016, 1154; `account.spec.mjs`; held while busy (four tests) | `two-step.spec.mjs` 329, 333 (the account trigger) |
| Invite panel | `users-invite.spec.mjs` 392 (new); 159 onwards | 408 (new, the Users heading: the approved exception's evidence, passing on the base and after, D-21) | `users-invite.spec.mjs` 139, 164; `invitation.spec.mjs`; `session-in-place.spec.mjs` 648 | `users-invite.spec.mjs` 166, 170 (the Invite button); `account-state.spec.mjs` |

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0), before and after the patch round |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0`, before and after the patch round; `✔ src/ui/ imports only what a shared part may, makes no network or storage call, holds no state` |
| `npm run build` | green (`✓ built in 12.29s`). The patch round changed tests and one comment; after a rebuild, all 51 files in `dist/client/assets` are byte-equal by SHA-256 to the build the capture and the browser files used |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured once into `.out/after-build4/` (gitignored), with `STYLE_CAPTURE_OUT` set for that command only and Playwright's output in the session scratchpad: `42 passed (5.8m)`, 376 files. `FORCING PROVED` and `COMBINATION PROVED` were printed; no `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES` line; every pinned mask count held. `leave-out.txt` is unchanged. The capture was deleted afterwards.

| Check | Result |
|---|---|
| `check-no-secrets.mjs .out/after-build4` | `NO SECRETS 376 files, 43090771 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after .out/after-build4` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after .out/after-build4 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18598, ui- class tokens added 486, left out 0, differences 0, errors 0` |

486 tokens: build 3's 400 and this spec's 86, all classes the two shells render:

| Token | Added |
|---|---:|
| `ui-dialog-backdrop` | 24 |
| `ui-dialog-backdrop-dim` | 14 |
| `ui-panel` | 14 |
| `ui-panel-raised` | 14 |
| `ui-dialog-backdrop-solid` | 10 |
| `ui-dialog` | 10 |

They appear in the dialog states 11, 12, 34 (My account), 18, 35, 36 (the invite panel), 13, 44 (two-step-required), 27 (the offer) and 14, 45 (session-ended), at both widths. Attributes compared stayed at 18,598: every element given a shell class already had a `class` attribute. The titles, body classes and accessibility snapshots are equal in every state.

### Browser files (one project at a time)

The twelve files (the spec's eleven and `user-detail-security.spec.mjs`) ran by full path, with `--output` in the session scratchpad.

| Project | Result |
|---|---|
| `chromium` | `293 passed (39.6m)` |
| `webkit-iphone` | `268 passed`, `1 failed`, `24 did not run (32.9m)`. Then `invitation.spec.mjs` alone: `29 passed (2.0m)`; and the failed test ten times alone: `10 passed (1.3m)` |

The one failure, `invitation.spec.mjs:304` ("when the invite request gets no answer the panel says so above its button", webkit-iphone), was not the local server. The trace shows that Playwright's `fill` of the invite panel's Email field returned without error, but the snapshot taken just after it shows the field empty. Name, filled about 3 ms later, kept its value. So the submit met the client-side email error, and the expected alert never appeared. The serial file's other 24 tests then did not run. It did not recur in 39 further runs. The form's inputs and handlers are not touched by this spec, and the panel's markup is unchanged apart from the added classes. The failure is reported to the orchestrator as an Ask First item with its facts, not explained here.

### Review and the patch round

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B16), Edge Case Hunter (E1–E6) and Verification Gap (V1, V2 and one other). All three reported Opus 5.5 and thought their effort looked low. They reviewed the diff against `5d63b7d`. Each finding has a row in the spec's Review Triage Log. There was one patch round, made by the implementer: the synchronous-throw copy test, Tab and Shift+Tab in the empty session-ended dialog (the matrix row "nothing focusable"), and `SessionEndedDialog`'s doc comment. Nothing was written to `deferred-work.md`; the open items are in the build report.

## Spec 5: shared classes in the JSX, part A

Built on 2026-12-13 in the worktree `story-1-21-build-5-58e664`, on the branch `claude/story-1-21-build-5-58e664`, cut from `story/1.21` at `7678e62` (specs 1, 2, 10, 3 and 4 merged). The implementer was Sonnet 5.5. The build session (Opus 5.5) ran the checks, the capture, the comparisons and the browser files below, and read each file's diff against `class-map.md` sections 3 and 6, element by element: shared classes in front, in section 3's order, every branch of a built class, no screen class removed or reordered. Only `className` values changed; no stylesheet, `src/ui/` file, test, tool or dependency. Line numbers in the spec were read at `8edcf38`; builds 3 and 4 moved most of them, so each element was found by its screen class and what the documents say of it.

### Elements changed, per file (`site-studio/src/`)

| File | Elements | What |
|---|---:|---|
| `admin/SignInPage.jsx` | 9 | three `signin-button`, three `signin-link-button`; `ui-focus-target` on `SignInUnknown`'s heading, `SecondHeading` and the page `h1` |
| `admin/SetupPage.jsx` | 8 | three `setup-button` (one `<a>`); four `h1`; `setup-hint`. The finished page's Sign in link is left unchanged (Ask First below) |
| `admin/InvitationPage.jsx` | 10 | three focused `h1` and the form's; two `invitation-button`; `invitation-retry`; the password field's wrapper, input and error (not a `Field` drop-in: it holds the rules list) |
| `admin/RecoverPage.jsx` | 7 | three `h1`; two `invitation-button` (one `<a>`); `invite-secondary`; the Sign in link inside the alert (`ui-focus-ring`) |
| `admin/ResetPasswordPage.jsx` | 6 | three focused `h1` and the form's; two `invitation-button` (one `<a>`). The "Done" paragraph gets no focus class (D-8 (a)) |
| `admin/NewPasswordForm.jsx` | 4 | the password field's wrapper, input and error; `invitation-button` |
| `admin/InvitePanel.jsx` | 14 | the projects fieldset and the result `h3` (`ui-focus-target`); `invite-hint`; two `invite-field-error`; two `invite-projects-note`; the two radio groups' inputs (`ui-choice ui-focus-ring`); `invite-link`; two `invite-button`; `invite-secondary`; `invite-close` |
| `account/MyAccount.jsx` | 28 | four section `h3`, two `Heading` calls, the dialog `h2` and the status line (`ui-focus-target`); six `two-step-button`, six `two-step-secondary`, `my-account-close`; the name field's wrapper and input, two `two-step-hint`, `FieldError`; `two-step-chip`, `account-chip` |
| `account/TwoStepSetup.jsx` | 11 | three `Heading` calls (`ui-focus-target`, passed through its `...rest`); three `two-step-button`, five `two-step-secondary` |
| `account/TwoStepOffer.jsx` | 3 | its local `Heading` (`ui-focus-target` on the tag it renders); `two-step-button`, `two-step-secondary` |
| `account/TwoStepRequiredDialog.jsx` | 2 | the `h2` (`ui-focus-target`); `two-step-secondary` |
| `AccountMenu.jsx` | 11 | the sign-out warning's heading (`ui-focus-target`), Confirm and Cancel; the pending bar's two buttons; `account-trigger`, three `account-item`, `account-signout` (`ui-button` only, D-7); `account-error` (`ui-alert`) |
| `main.jsx` | 3 | the session-ended `h2`; its load-failure Try again (`signin-button`); `reset-notice-dismiss`. The load-failure page's inline Reload button is left as it is (D-7) |
| **All** | **116** | |

Elements a shared part renders (`Field`, `Message`, `CardPage`, `ModalDialog`, `PanelDialog`) already carried that part's classes and were not given them again. No element needed a class its part does not render. Left plain, with no row in `class-map.md` and taking no focus: `two-step-notice`, `two-step-modal-error`, the copy status lines, and three `h1`s in neither of section 6's lists (the invitation's checking view, the reset page's Done and reading views). The four form `h1`s that section 6 names ("the form's") carry `ui-focus-target` though they have no `tabIndex`; the class acts only on focus, so it is inert there.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0), before and after the Ask First revert |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0`, before and after the revert |
| `npm run build` | green (`✓ built in 15.22s`; after the revert `✓ built in 17.45s`) |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured once into `.out/build5/` (gitignored), with `STYLE_CAPTURE_OUT` set for that command only and Playwright's output in the session scratchpad: `42 passed (6.3m)`, 376 files. `FORCING PROVED` and `COMBINATION PROVED` were printed; no `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES` line; the known 127 `CertificateUnknown` lines; every pinned mask count held. `leave-out.txt` is unchanged. The capture was taken before the one-element revert below; that link appears in no state (coverage lists it unseen), so no captured file can differ. The capture was deleted afterwards.

| Check | Result |
|---|---|
| `check-no-secrets.mjs .out/build5` | `NO SECRETS 376 files, 43103223 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after .out/build5` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after .out/build5 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18696, ui- class tokens added 1196, left out 0, differences 0, errors 0` |
| `coverage.mjs --base .out/build5 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2` (the same four classes and two elements as spec 2's listing on the base, each covered by the browser test named there) |

The deny rules (D-8's three elements, the Settings dialog, the prototype screens) stayed silent: no `denied` line. Of the 1,196 tokens, builds 3 and 4 add 486; this spec adds 710:

| Token | Added by this spec | All so far |
|---|---:|---:|
| `ui-button` | 222 | 222 |
| `ui-focus-target` | 118 | 118 |
| `ui-button-primary` | 70 | 70 |
| `ui-button-busy-fill` | 68 | 68 |
| `ui-focus-ring` | 34 | 98 |
| `ui-choice` | 32 | 32 |
| `ui-button-secondary` | 30 | 30 |
| `ui-field-hint` | 24 | 42 |
| `ui-field-control` | 22 | 126 |
| `ui-field` | 20 | 124 |
| `ui-button-quiet` | 20 | 20 |
| `ui-button-compact` | 18 | 18 |
| `ui-chip` | 14 | 14 |
| `ui-button-danger` | 6 | 6 |
| `ui-button-link` | 6 | 6 |
| `ui-field-error` | 4 | 30 |
| `ui-button-danger-outline` | 2 | 2 |

The dialog and panel tokens (86) and `ui-alert` (64) are unchanged from build 4; `account-error`, this spec's one `ui-alert`, shows in no state. Attributes compared rose from 18,598 to 18,696 (+98): elements with no `class` attribute before (headings, links, radio buttons, the name field) now have one holding only `ui-` tokens.

**The focus lists against the capture.** Every record of this capture with forced `focus,focus-visible` and an outline was matched to its element: 470 carry `ui-button`, `ui-field-control`, `ui-focus-ring` or `ui-focus-target`. In the states that show part A, every outlined element without one is on a part-B page behind (the projects list's `h1`, links and buttons; Administration's navigation, Users heading, table, status line and buttons) or is D-8's "Done" paragraph (state 47). No part-A element is in neither list. The sign-out warning heading shows the same outline in states 10, 44 and 45 as on the base (0 computed differences).

### Browser files (one project at a time)

The spec's thirteen files ran by full path, with `--output` in the session scratchpad.

| Project | Result |
|---|---|
| `chromium` | `278 passed`, `2 failed`, `20 did not run (44.0m)`. After the revert: `signin.spec.mjs` `21 passed (2.6m)`; `pending-input.spec.mjs` without the header-stacking test `20 passed (2.6m)` |
| `webkit-iphone` (after the revert) | `298 passed`, `2 failed (37.7m)`. Then `session-in-place.spec.mjs:1816` ten times alone: `10 passed (1.3m)` |

The failures:

- **`signin.spec.mjs:141`** (chromium): it asserts the set-up finished page's Sign in link's whole `outerHTML` as `<a href="/">Sign in</a>`, and section 6 list A gives that link `ui-focus-ring`. Changing the assertion is not allowed, so the element was put back as it was (Ask First, in the build report). Until it is ruled, the link keeps its ring from `setup.css`'s page-wide rule, which spec 6 must therefore not delete as it stands.
- **`pending-input.spec.mjs:790`** (both projects; its line 804 is never reached): it reads the My account and invite backdrops' `className` and expects exactly `my-account-backdrop` and `invite-backdrop`. `PanelDialog` (build 4) renders `ui-dialog-backdrop ui-dialog-backdrop-dim` in front, so this fails on `7678e62` as well (read from the code; not run on that commit). Build 4 did not run this file. Reported as Ask First; not caused by this spec.
- **`session-in-place.spec.mjs:1816`** (webkit-iphone, build 4's test holding the sign-in chunk): the first `page.goto("/")` timed out after 150 s waiting for `load`, before the page showed anything, so no converted code was reached. It did not recur in ten re-runs.

### Review

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B10), Edge Case Hunter (no findings) and Verification Gap (V1 and one other). All three reported Opus 5.5 and thought their effort looked low. They reviewed the diff against `7678e62`. Each finding has a row in the spec's Review Triage Log, with the two browser findings above. No patch round: no finding needed a code change. Open for the orchestrator (V1, B4): the variant, modifier and focus classes are pinned only by the local capture; after spec 6 a dropped class would not fail CI. Nothing was written to `deferred-work.md`.

### Follow-up: the two pinned class assertions (orchestrator's rulings, 2026-12-13)

Both rulings are Claude's, accepted on Kevin's instruction, 2026-12-13, and reported to the product owner, who can overrule them. Each test pinned a literal class string that the story's shared classes must change, so "assertions unchanged" could not hold for them. Each change keeps the assertion exactly as strict as it was.

1. **The set-up finished page's Sign in link: option (a).** `SetupPage.jsx` (`Finished`) now gives the link `ui-focus-ring`, as section 6 list A says (`<a href="/" className="ui-focus-ring">Sign in</a>`). In `browser-tests/signin.spec.mjs` only the expected string changed. It is still an exact `outerHTML` match: `toBe('<a href="/" class="ui-focus-ring">Sign in</a>')`, in the attribute order the browser gave in the failed run. The link appears in no captured state (coverage lists it unseen), so no re-capture is needed: the comparisons above stand. With this, every element of section 6 list A in part A carries its class, and SetupPage has 9 changed elements (117 in all).
2. **`pending-input.spec.mjs`'s header-stacking test: option (a), the narrow form.** Only the helper `drawnOverTrigger` changed. For a panel backdrop, `layer` is now the screen class it matched (`my-account-backdrop` or `invite-backdrop`) instead of the whole `className`. A `dialog` still gives `"DIALOG"`. The expectations at lines 790 and 804 are word for word as before.

| Check | Result |
|---|---|
| `npm run typecheck` | clean (exit 0) |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0` |
| `npm run build` | green (`✓ built in 11.41s`) |
| `signin.spec.mjs`, `setup.spec.mjs`, `pending-input.spec.mjs` in full, `chromium` | `59 passed (6.2m)` |
| the same three, `webkit-iphone` | `59 passed (4.9m)` |

## Spec 6: stylesheets, part A

Built on 2026-12-13 in the worktree `story-1-21-build-6-b2cb93`, on the branch `claude/story-1-21-build-6-b2cb93`, cut from `story/1.21` at `bb19a16` (specs 1, 2, 10, 3, 4 and 5 merged). The implementer was Sonnet 5.5. It deleted the moved declarations with a throwaway script driven by `class-map.md` section 4's rows, kept outside the repository and not committed (story 1.20's D-13 exception, extended to these seven files by the orchestrator, 2026-12-13), and read each file's diff against the rows. The build session (Opus 5.5) then checked every file again with its own script: it took each file at `8edcf38`, applied section 4's rows (with the preamble's note for the two rules written for both warning and both pending buttons) and section 6's deletions, and compared the result rule by rule with the file in this tree. All seven were equal. The session also ran the planted case, the capture, the comparisons, the static check and the browser files below. Nothing else in `src/` changed: no JSX, no `src/theme/` file, no `@media` block.

### Declarations and focus rules deleted, per file (`site-studio/src/`)

| File | Section 4 rows | Declarations deleted (section 4) | Rules left empty and deleted | Focus rules deleted (section 6) |
|---|---:|---:|---:|---:|
| `admin/signin.css` | 15 | 55 (55) | 6 | 6 (6) |
| `admin/setup.css` | 10 | 30 (30) | 3 | 3 (3) |
| `admin/resetNotice.css` | 2 | 9 (9) | 1 | 1 (1) |
| `account-menu.css` | 11 | 29 (29) | 8 | 6 (6): five deleted, lines 39–40 replaced by the exception |
| `account/twoStepRequired.css` | 4 | 20 (20) | 2 | 3 (3) |
| `account/account.css` | 19 | 65 (65) | 7 | 5 (5) |
| `admin/invitation.css` | 25 | 89 (89) | 7 | 8 (8) |
| **All** | **86** | **297** | **34** | **32** |

`account-menu.css`'s 29 counts the two rules written for two members as section 4's preamble says: in `.signout-warning-confirm,.signout-warning-cancel` the radius, `display` and `align-items` move (`justify-content` and `font-weight:700`, X1, stay); in `.pending-notice-review,.pending-notice-discard` the radius, `display`, `align-items`, `justify-content` and `font-weight:700` move. Their Moves cells list only the radius; the rest is marked "moves: see the note above" in the Stays cells. The residuals X1, X7 and X8 are as written. The matrix row holds: `.signin-button` is now `{min-height:48px;padding:0 22px;font-size:16px}`, and `.signin-button:hover` and `.signin-button[aria-disabled="true"]` are gone.

**The listed exception.** Before writing it, the base's forced files were read for every place the sign-out warning heading appears: state 10 (the account menu) shows `outline-offset` 3 px under forced `focus,focus-visible`, states 44 and 45 (inside the two-step-required and session-ended dialogs) 4 px, at both widths. No other state shows the heading, so no Ask First. `account-menu.css` now holds `.account-panel .signout-warning-heading:focus-visible{outline-offset:3px}` in place of lines 39–40, and this tree's capture gives the same values (0 computed differences).

**Comments (deferred R7).** `twoStepRequired.css`: "(5000)" is now "(--layer-session)". `resetNotice.css`: "above the map's floating cards (z-index 700) and below the account menu while it is open (800)" is now "at --layer-notice, above the map's floating cards and below the account menu while it is open (--layer-header)". The 700 is the prototype's map cards' own z-index, which has no token. The open menu is drawn above the notice because its header is raised to `--layer-header`. `signin.css`'s "4000" is outside R7 and was left as it is.

### The style test

- `tests/style-tokens.test.mjs`: the seven files' lines are removed from `FOCUS_LISTED`, leaving six (part B).
- **A change beyond the seven lines.** The test "reader: focus rules (kind 8)…" looked up `admin/resetNotice.css` and `account-menu.css` in `FOCUS_LISTED`, and it threw once they were gone. Its ratchet cases now use `admin/administration.css` (still listed). Its exception case now asserts two things: `account-menu.css` holding only the exception passes, and a near-miss selector fails as unlisted. The review's patch round added a third assertion there: a focus rule in `admin/signin.css` fails as unlisted, naming its selector. Spec 8 will have to change this test again when `FOCUS_LISTED` empties. The comment above `FOCUS_EXCEPTIONS` ("It does not exist yet") now says "Written by spec 6."
- **Planted case** (run by the build session): `.signin-planted:focus-visible{outline:2px solid var(--color-accent)}` was appended to `signin.css`. `npm test` then gave `ℹ pass 1189` / `ℹ fail 1`, naming `admin/signin.css:47: focus rule with an outline (refusal kind 8): .signin-planted:focus-visible`. The file was restored and `npm test` gave `ℹ pass 1190` / `ℹ fail 0`.

### The helper calls and its self-test

`expectSharedClasses` is now called in desktop Chromium only, with an inline `if (testInfo.project.name === "chromium")` as `invitation.spec.mjs` and `two-step.spec.mjs` already guard their Chromium-only checks:

| File | Screen | Scope |
|---|---|---|
| `signin.spec.mjs` | the sign-in page | page |
| `session-in-place.spec.mjs` | the session-ended dialog | `[data-testid="session-ended"]` (the `<dialog>`) |
| `second-step.spec.mjs` | the second-step page | page |
| `setup.spec.mjs` | the set-up page | page |
| `invitation.spec.mjs` | the invitation page | page |
| `recover.spec.mjs` | the recovery page | page |
| `reset-page.spec.mjs` | the reset page; the reset notice | page; `.reset-notice` |
| `users-invite.spec.mjs` | the invite panel | `.invite-panel` |
| `two-step.spec.mjs` | My account | `.my-account-panel` |
| `two-step-required.spec.mjs` | the required dialog; the offer | `dialog.two-step-modal-backdrop`, twice |
| `account.spec.mjs` | the account menu open | `.account-menu` (after the panel is visible: patch round) |
| `pending-input.spec.mjs` | the pending bar; the sign-out warning in the menu | `.pending-notice`; `.signout-warning` (patch round) |

The dialogs are scoped because the pages behind them are part B, not converted yet. **Added to this spec by the orchestrator (2026-12-13):** `browser-tests/shared-classes.spec.mjs`, eleven tests, chromium only (skipped on `browserName`), on static markup through `page.setContent`. They cover:

- conforming markup passes;
- what the helper ignores: hidden elements, non-text-like input types and a closed dialog;
- a failure naming the element for each kind: a button; a text input, typed and untyped; a select; a textarea; a radio; a checkbox; an open native dialog, with `open` and with `showModal`; a visible `[role=dialog]`;
- every offender is listed;
- `within`: offenders outside are ignored, the root itself is checked, a panel as root;
- `except`.

`failure()` rethrows any error that is not the helper's own assertion (patch round).

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (exit 0), by the implementer and by the build session, before and after the patch round |
| `npm test` | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0`, before and after the patch round |
| `npm run build` | green (`✓ built in 12.28s`; after the patch round `✓ built in 12.45s`) |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured once into a folder in the session scratchpad, outside the repository, with `STYLE_CAPTURE_OUT` set for that command only and Playwright's output in the scratchpad. The result was `42 passed (5.7m)`, 376 files.

- `FORCING PROVED` and `COMBINATION PROVED` were printed.
- There was no `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES` line. The known 127 `CertificateUnknown` lines appeared.
- 94 `MASKED` lines; every pinned mask and forced count held.
- `leave-out.txt` is unchanged.
- The patch round changed no stylesheet, so the capture stands. It was deleted afterwards.

| Check | Result |
|---|---|
| `check-no-secrets.mjs <capture>` | `NO SECRETS 376 files, 43103223 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after <capture>` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after <capture> --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 18696, ui- class tokens added 1196, left out 0, differences 0, errors 0` (the same 1,196 tokens as spec 5; this spec adds none; deny rules silent) |
| `coverage.mjs --base <capture> --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2` (the same as on the base: `account-error`, `activity-note`, `invite-projects-note`, `project-page-button`; the set-up finished link, `ProjectMembers.jsx` 491) |

This is the first spec that deletes screen copies, so it is the first in which a rule-order or specificity change could show. None did: 0 differences, forced records included.

**Busy looks no state shows (part A).** The four "cannot be checked" Try again buttons are `InvitationPage.jsx` (the checking view's), `ResetPasswordPage.jsx`, `SignInPage.jsx` and `main.jsx` (the session-ended dialog's). Each carries `ui-button-busy-fill`; spec 2's section names the browser test that shows each. None of those tests asserts the busy look: no cursor, background or colour assertion while `aria-disabled` is set. So the look was confirmed by hand from the built CSS:

- **Before** (`8edcf38`): `.signin-button[aria-disabled=true]{cursor:progress;background:var(--color-accent-hover)}` (in `index`) and `.invitation-button[aria-disabled=true]{…the same…}` (in `invitation`).
- **After:** both are gone. `.ui-button-busy-fill[aria-disabled=true]{cursor:progress;background:var(--color-accent-hover)}` (in `index`) gives the same two declarations at the same specificity, (0,2,0).
- **Hover:** `.ui-button-primary:hover` (0,2,0) comes before it in the same file. The busy rule therefore still wins on a busy hovered button, as the screen's busy rule followed its `:hover` rule before.

No test was added.

### The static check (`static-check.mjs`, against `8edcf38`)

The base was built in a temporary worktree outside the repository: 9 CSS files, 186,585 bytes, copied to `.out/base-assets/` (the copy checked at 9 files and 186,585 bytes) before the worktree was removed. This tree's build was copied to `.out/after-assets/` (9 files, 178,154 bytes).

```
SUMMARY files 9, entries compared 7558, differences 11669, errors 0, prototype variables equal 5 of 5
```

The check compares entry sequences by position, so every entry that moved up after a deletion is listed twice. Taken as a multiset (each entry `file | at-rules | selector | property | value` counted, before against after), the net differences are:

- **Only before: 427 entries.** These are the deleted declarations expanded one per selector, 323 (`index` 104, `SetupPage` 30, `TwoStepRequiredDialog` 23, `account` 68, `invitation` 98), and the 32 focus rules' declarations, 104.
- **Only after: 120 entries.** 119 are the rules of `components.css` (build 1), and one is the exception (`.account-panel .signout-warning-heading:focus-visible | outline-offset | 3px`).

From section 4's rows and the files at `8edcf38` the build session expected 101, 30, 20, 65 and 95 per bundle, and 116 for `components.css`. Each of the four bundles holding a backdrop, and `components.css`, has exactly three more. The minifier writes `inset:0` as `top`, `right`, `bottom` and `left`, four entries for one declaration, in each of `.signin-dialog-backdrop`, `.two-step-modal-backdrop`, `.my-account-backdrop`, `.invite-backdrop` and `.ui-dialog-backdrop`. So the differences are exactly the deleted declarations and focus rules, build 1's `ui-` rules and the exception. No `ERROR` line.

### CSS sizes (raw, gzip level 9, brotli)

| Build | raw | gzip | brotli |
|---|---:|---:|---:|
| `8edcf38` (the base) | 186,585 | 40,590 | 34,668 |
| `bb19a16` (this spec's start: `components.css` added) | 190,219 | 41,034 | 35,037 |
| this tree | 178,154 | 39,355 | 33,712 |

Per changed file, from `bb19a16` to this tree: `index` 140,821 → 136,749; `SetupPage` 2,995 → 1,761; `TwoStepRequiredDialog` 1,783 → 929; `account` 7,544 → 5,037; `invitation` 8,090 → 4,692. The other four are unchanged. `bb19a16` was built in a second temporary worktree outside the repository, which was then removed.

### Browser files (one project at a time)

The twelve files, `account-state.spec.mjs` and `shared-classes.spec.mjs` ran by full path, with `--output` in the session scratchpad.

| Project | Result |
|---|---|
| `chromium` (before the patch round) | `311 passed (42.3m)` |
| `chromium`, the three files the patch round changed (`account`, `pending-input`, `shared-classes`) | `59 passed (6.8m)` |
| `webkit-iphone` (after the patch round) | `300 passed`, `11 skipped` (the self-test, chromium only) `(35.0m)`; no failure, no re-run |

### Review and the patch round

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B13), Edge Case Hunter (E1–E3) and Verification Gap (V1, V2 and two others). They reviewed the diff against `bb19a16`. Every finding has a row in the spec's Review Triage Log.

One patch round, P1–P4, sent to the same implementer:

- P1: the account menu call waits for the panel.
- P2: a call on the sign-out warning.
- P3: the unit assertion for a file taken off the ratchet.
- P4: the self-test rethrows other errors.

Open for the orchestrator (B3–B5 with V1, the same root as spec 5's V1 and B4): the variant, modifier, alert, chip, panel and focus classes are pinned only by the local capture. Now that the screen rules no longer hold the look, a dropped class would fail no CI check. Nothing was written to `deferred-work.md`.

## Spec 7: shared classes in the JSX, part B

Built on 2026-12-13 in the worktree `story-1-21-build-7-85147f`, on the branch `claude/story-1-21-build-7-85147f`, cut from `story/1.21` at `c501945` (specs 1, 2, 10, 3, 4, 5 and 6 merged). The implementer was Sonnet 5.5. The build session (Opus 5.5) read every line of its diff against `class-map.md` sections 3 and 6, element by element: shared classes in front, in section 3's order, every branch of a built class, no screen class removed or reordered. A script then confirmed that each of the twelve files equals its `c501945` text once every `className` value is removed from both, so only `className` values changed; no stylesheet, `src/ui/` file, test, tool or dependency. The session ran the checks, the capture, the comparisons and the browser files below. Line numbers in the spec were read at `8edcf38`; each element was found by its screen class and what the documents say of it.

### Elements changed, per file (`site-studio/src/`)

| File | Elements | What |
|---|---:|---|
| `admin/AdministrationPage.jsx` | 7 | the standard user's projects link (`<a>`, `users-button secondary`); the four navigation links (`ui-focus-ring`); the Users `h2` (`ui-focus-target`); the Invite button |
| `admin/UsersTable.jsx` | 6 | three `users-chip` (`ui-chip`, the state and two-step chips built in code); Try again; `users-scroll` and the name link (`ui-focus-ring`) |
| `admin/UnusedLinks.jsx` | 3 | the status line (`ui-focus-target`); `users-scroll`; `users-links-cancel` (`ui-button ui-button-secondary ui-button-busy-dim`) |
| `admin/UserDetail.jsx` | 23 | 15 `users-button` (12 secondary, 3 primary; no `ui-button-busy-dim`, X6); the `h2`, the status line, the `Line` alert `<p>` and the step `h4` (`ui-focus-target`); the back link (`ui-focus-ring`); the name and email inputs (`ui-field-control`); `user-detail-hint`. The membership links get no class (D-8 (a)) |
| `admin/ResetLinkPanel.jsx` | 2 | `reset-link-field` (`ui-field-control`); Copy |
| `admin/ProjectsAdmin.jsx` | 8 | two Try again, Create; the `h2` and the status line (`ui-focus-target`); the status `<p>` (`ui-notice`); `users-scroll` and the table link |
| `admin/ProjectMembers.jsx` | 26 | nine `users-button`, every one with `ui-button-busy-dim` (seven secondary, two primary: Add and the remove step's Remove); the status line, the standard user's area, two `h2`, two `h3` and the step `h4` (`ui-focus-target`); the status `<p>` (`ui-notice`); two back links, the open-project link, `users-scroll` and the member link (`ui-focus-ring`); the field wrapper, select and error; the role radio buttons (`ui-choice` only, D-8 (a)) |
| `admin/ActivityPage.jsx` | 26 | four `ui-field` wrappers; two selects and two date inputs (`ui-field-control`); two `activity-note` and `activity-hint` (`ui-field-hint`); two `activity-error` (`ui-field-error`); Apply, Clear and the table's Try again; the two `.activity-more` buttons (with `ui-button-busy-dim`); the two export buttons (variant only, X10); the status line (`ui-focus-target`) and its `<p>` (`ui-notice`); `users-scroll activity-scroll`; `activity-mark` (`ui-chip`, in the class built in code); the two heading `h2`s (`ui-focus-target`, below) |
| `admin/SettingsPage.jsx` | 31 | Try again; Save (primary), Reload and Remove key (secondary), each with `ui-button-busy-dim` (Save and Remove key in `.settings-actions`, Reload in `.settings-status-area`); the dialog's Remove and Keep it (primary, secondary; no modifier; the dialog element unchanged, D-10); the `h2` and three group `h3`s (`ui-focus-target`); six `ui-field` wrappers (the checkbox's included); six `settings-hint`; six controls (name, address, the two numeric fields, the period `select`, the key); the checkbox (`ui-choice ui-focus-ring`); `FieldError`'s `<p>` (`ui-field-error`); the status `<p>` (`ui-notice`) |
| `projects/CreateProjectForm.jsx` | 7 | `Line`'s `<p>` (below); the field wrapper, hint, error and input; Send (primary) and Cancel (secondary) |
| `projects/ProjectsPage.jsx` | 4 | Try again; the list link (`ui-focus-ring`); the `h1` (`ui-focus-target`); Create |
| `projects/ProjectPage.jsx` | 4 | the `h1` (`ui-focus-target`); `project-page-link` (`ui-focus-ring`); the two `project-page-button` (secondary) |
| **All** | **147** | |

**Status `<p>`s rendered through a small component** (the spec asks each to be named):

- `CreateProjectForm.jsx`'s `Line` renders the `<p>` inside `projects-form-alert` (its own call, `role="alert"`) and, imported by `ProjectsPage.jsx`, the `<p>` inside `projects-status` (`role="status"`). Its `<p>` now has `className={role === 'alert' ? 'ui-alert' : 'ui-notice'}`, so each caller's `<p>` gets its section 3 class. Neither `<p>` shows in a captured state; the classes were read in the code.
- `UserDetail.jsx`'s `Line` renders an alert `<p>` with `tabIndex`, which takes `ui-focus-target` (list B, "its `Line` alert (108)"). No row gives it `ui-alert`.
- The other three notices are rendered in place: `ProjectsAdmin.jsx`, `ProjectMembers.jsx` (inside `statusArea`), `ActivityPage.jsx`, and `SettingsPage.jsx`'s `GroupFooter`.

**Judged by the build session:**

- **The Activity `h2`s.** Section 6 list B names "the Users and Activity sections'" `h2`s. Both Activity `h2`s (the standard user's branch and the page's) have no `tabIndex`, so the app never focuses them. The build session ruled the class on, as spec 5 did for the four form `h1`s that section 6 names. It is inert there (0 computed differences); the implementer added it in a second message.
- **The standard user's projects link** (`AdministrationPage.jsx`, `<a className="users-button secondary">`) is one element passed to every section, including inside `.project-members`. It gets `ui-button ui-button-secondary` and no `ui-button-busy-dim`. One static class cannot follow its container, and adding the modifier would put it on the same link outside `.project-members`, which D-4 forbids. The link never carries `aria-disabled`, so `.project-members .users-button[aria-disabled=true]` never reaches it today, and spec 8 deleting that rule changes nothing for it.
- **Left plain, with no row in `class-map.md` and taking no focus:** `users-invite-error`, `reset-link-copy-status`, the `user-detail-line` wrapper, `activity-export-failed` and `activity-export-status`, `project-page-quiet`, `projects-admin-quiet`, the section 7 elements (`users-failure`, `settings-note`, `settings-notice` and the like), and the Administration `h1` (in neither list, no `tabIndex`).

### Commands run (in `site-studio/`)

| Command | Who | Result |
|---|---|---|
| `npm run typecheck` | the implementer (after each of its two passes) and the build session | clean (exit 0) |
| `npm test` | the implementer (after each pass) and the build session | `ℹ tests 1190`, `ℹ pass 1190`, `ℹ fail 0` |
| `npm run build` | the implementer and the build session | green (`✓ built in 12.83s`) |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured into `.out/build7/` (gitignored), with `STYLE_CAPTURE_OUT` set for that command only and Playwright's output in the session scratchpad.

- **The first run stopped** at state 11: `page.goto: net::ERR_NO_BUFFER_SPACE at https://127.0.0.1:8793/projects`, before the page loaded (`8 passed`, `1 failed`, `33 did not run`). That is the local socket layer refusing a connection, not a page or style failure. Under the orchestrator's rule the folder was emptied and the capture run once more.
- **The second run:** `42 passed (6.2m)`, 376 files. `FORCING PROVED` and `COMBINATION PROVED` were printed. There was no `FORCED WAIT TIMEOUT`, `ASSET` or `ERR_TOO_MANY_RETRIES` line. The known 127 `CertificateUnknown` lines appeared, and 94 `MASKED` lines; every pinned mask and forced count held. `leave-out.txt` is unchanged. The capture was deleted afterwards.

| Check | Result |
|---|---|
| `check-no-secrets.mjs .out/build7` | `NO SECRETS 376 files, 43124031 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after .out/build7` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after .out/build7 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 19088, ui- class tokens added 2268, left out 0, differences 0, errors 0` |
| `coverage.mjs --base .out/build7 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2` |

The deny rules (D-8's three elements, the Settings dialog, the prototype screens) stayed silent: no `denied` line. Coverage lists the same as on the base and in spec 6: the classes `account-error`, `activity-note`, `invite-projects-note` and `project-page-button`, and the elements `setup-finished-link` and `ProjectMembers.jsx` 491. The part-B ones (`activity-note`, `project-page-button`, the members' standard-user area) are covered by the browser tests spec 2's section names. Attributes compared rose from 18,696 to 19,088 (+392): elements with no `class` attribute before (headings, links, inputs, status `<p>`s) now have one holding only `ui-` tokens.

Of the 2,268 tokens, specs 3 to 6 add 1,196; this spec adds 1,072. The counts below were taken by a script over the `.dom.json` files, base against this capture:

| Token | Added by this spec | All so far |
|---|---:|---:|
| `ui-focus-ring` | 252 | 350 |
| `ui-button` | 148 | 370 |
| `ui-chip` | 128 | 142 |
| `ui-focus-target` | 126 | 244 |
| `ui-button-primary` | 76 | 146 |
| `ui-button-secondary` | 72 | 102 |
| `ui-field-control` | 72 | 198 |
| `ui-field` | 62 | 186 |
| `ui-button-busy-dim` | 54 | 54 |
| `ui-field-hint` | 48 | 90 |
| `ui-choice` | 18 | 50 |
| `ui-field-error` | 14 | 44 |
| `ui-notice` | 2 | 2 |

The other tokens are unchanged: `ui-alert` 64, `ui-button-busy-fill` 68, `ui-button-quiet` 20, `ui-button-compact` 18, `ui-button-danger` 6, `ui-button-link` 6, `ui-button-danger-outline` 2, and the dialog and panel tokens 106 (`ui-panel` 34, `ui-dialog-backdrop` 24, `ui-panel-raised` 14, `ui-dialog-backdrop-dim` 14, `ui-dialog-backdrop-solid` 10, `ui-dialog` 10). Spec 5's section gives the dialog and panel tokens as 86; by this count they are 106, which is what makes spec 5's 1,196 add up. Only state 41 (Settings with a group's status line) shows a status `<p>` with text, so `ui-notice` counts 2, and no state shows the `projects-form-alert` `<p>` (`ui-alert` unchanged).

**The I/O matrix.**

- **Members Add while saving:** `ui-button ui-button-primary ui-button-busy-dim users-button`. The capture's forced `aria-disabled` on it gives the same computed values as the base.
- **A `users-button` on the user detail:** no `ui-button-busy-dim`. The DOM comparison confirms the class set, and the forced `aria-disabled` records equal the base.
- **The Settings status `<p>`:** `ui-notice`, state 41.
- **Activity's failed chip:** `ui-chip activity-mark activity-mark-failed`, built in code from one template for every mark. No state shows the failed chip (spec 2's coverage note names the browser test that does). Its colours stay on `activity-mark-failed`, unchanged.

### Browser files (one project at a time)

The spec's thirteen files, plus `users-invite.spec.mjs` and `two-step.spec.mjs`, ran by full path, with `--output` in the session scratchpad.

| Project | Result |
|---|---|
| `chromium` | `308 passed (34.9m)` |
| `webkit-iphone` | `306 passed`, `2 skipped` (`activity.spec.mjs` 562 and 621, skipped outside chromium: the iPhone's date field is set through its picker) `(28.5m)`; no failure, no re-run |

### Review

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B10), Edge Case Hunter (no findings) and Verification Gap (V1). They reviewed the diff against `c501945`. Each layer reported Opus 5.5 and thought its effort looked low. Every finding has a row in the spec's Review Triage Log. There was no patch round, because no finding needed a code change.

Open for the orchestrator and spec 8 (V1, the same root as spec 5's V1 and spec 6's B3–B5): part B's variant, modifier, notice, chip, hint, error and focus classes are checked only by this local capture. Spec 8 adds `expectSharedClasses` to the part-B browser files, but the helper does not judge notices, chips, hints, errors or focus classes. Nothing was written to `deferred-work.md`.

## Spec 8: stylesheets, part B

Built on 2026-12-13 in the worktree `story-1-21-build-8-5f7f1a`, on the branch `claude/story-1-21-build-8-5f7f1a`, cut from `story/1.21` at `fe18a97` (specs 1, 2, 10 and 3 to 7 merged). The implementer was Sonnet 5.5.

**How the deletions were made and checked.**

- The implementer deleted the moved declarations with a throwaway script driven by `class-map.md` section 4's rows. It was kept outside the repository and not committed, as the orchestrator allowed for these six files (2026-12-13). It then read each file's diff against the rows.
- The build session (Opus 5.5) rebuilt the six files from `8edcf38` with a script of its own, before reading the implementer's result. That script applied section 4's rows (each row's selector must match its line exactly, and each Moves declaration must be present) and deleted every rule with `:focus` or `:focus-visible` and an outline. All six results equal the files in this tree.
- The build session also ran the planted cases, the capture, the comparisons, the static check and the browser files below.

Nothing else in `src/` changed: no JSX file, no `src/theme/` file, no part-A stylesheet, no `@media` block.

### Declarations and focus rules deleted, per file (`site-studio/src/`)

| File | Section 4 rows | Declarations deleted (section 4) | Rules left empty and deleted | Focus rules deleted (section 6) |
|---|---:|---:|---:|---:|
| `admin/administration.css` | 19 | 44 (44) | 6 | 22 (22) |
| `admin/activity.css` | 9 | 17 (17) | 2 | 3 (3) |
| `admin/settings.css` | 8 | 13 (13) | 1 | 3 (3) |
| `projects/projects.css` | 10 | 27 (27) | 4 | 2 (2) |
| `projects/projectsList.css` | 1 | 4 (4) | 0 | 3 (3) |
| `projects/project-page.css` | 2 | 9 (9) | 1 | 3 (3) |
| **All** | **49** | **114** | **14** | **36** |

**How these counts add up.**

- Parts A and B together: 86 + 49 = 135 rows, and 32 + 36 = 68 focus rules, as section 4 and `brownfield.md` section 2 give.
- Section 4's "405 declarations move" is the sum of the Moves cells. Part A's cells hold 291. Spec 6's 297 adds the six that section 4's preamble moves in the two rules written for both warning and both pending buttons. So part B's 114 is 405 − 291.
- In the `projects.css` row, six of the 7 declarations section 4 marks as staying in `.projects-field input` sit in the rule the row names. The seventh, `.projects-field input[aria-invalid=true]`, moves whole.

**What stays, and the matrix.**

- The residuals X2 to X6, X9 and X10 are as written, and so are the alternative field border colours and the chips' status colours.
- `.users-button` is now `{gap:8px;min-height:40px;padding:0 18px;font-size:15px}`. `.users-button.secondary`, its `:hover` and `.users-button:hover` are gone.
- `.activity-field input[aria-invalid=true]` is unchanged (X2).
- Outside `src/theme/components.css` and the 16 prototype stylesheets, a search of `src/**/*.css` for `:focus` finds one line: `account-menu.css`'s exception.

### The style test

- `tests/style-tokens.test.mjs`: `FOCUS_LISTED` is now empty. A comment says that a new entry is not allowed, because new screens take their focus styling from `components.css`.
- The code path stays. `focusProblemsOf` takes the list as a third parameter, which defaults to the module's empty list.
- **The reader test, before:** its ratchet cases looked up `admin/administration.css` in `FOCUS_LISTED`. Once the list emptied, that lookup threw (spec 6's review, B8 and E2).
- **The reader test, after:** the ratchet cases use a list passed in by the test only, `[{ file: "admin/synthetic.css", count: 4 }]`. It checks:
  - at the count: passes;
  - above it: "more focus rules than recorded";
  - below it: "fewer than recorded";
  - a file not on the list: fails;
  - with the module's own list: `FOCUS_LISTED` equals `[]`, and the same file fails as unlisted.
  The exception case and the planted `signin.css` case are unchanged.
- The comment above the kind-8 code says the 13 stylesheets are converted. The test "every file on the focus ratchet exists…" now ends "(the list is empty now)".
- **Patch round (P6):** the assertion that the list is empty is now its own test: "the focus ratchet list is empty: a new entry is not allowed, new screens use components.css".
- **Planted case** (run by the build session): `.activity-planted:focus-visible{outline:2px solid var(--color-accent)}` was appended to `activity.css`. `node --test tests/style-tokens.test.mjs` then gave `ℹ fail 1`, naming `admin/activity.css:49: focus rule with an outline (refusal kind 8): .activity-planted:focus-visible`. The file was restored and checked identical to its copy.

### The shared-class pairs test (`tests/shared-class-pairs.test.mjs`, new; added to this spec by the orchestrator, 2026-12-13)

Reviews of specs 5 to 7 raised the same gap (V1, B3 to B5): once the screen rules no longer hold the look, a dropped variant or kind class fails no CI check. This test reads the JSX statically and runs in `npm test`, so it runs in CI. It does not change the frozen documents.

**What it reads.** It parses (`@babel/parser`, through `createRequire`) every `.js` and `.jsx` file in `src/admin`, `src/account`, `src/projects` and `src/ui`, plus `src/AccountMenu.jsx` and `src/main.jsx`. The prototype's files are not read.

**How it judges a class string.**

- Each `className` is expanded into its branches: a string, a template, or a conditional, logical or `+` expression.
- Any branch that names a screen class of its table must also name that class's shared classes.
- The shared components of `src/ui/` (`Field`, `Message`, `CardPage`, `ModalDialog`, `PanelDialog`) add their own classes to the props a page passes. The test knows what each adds (`FORWARDED`) and checks that each component's source really adds it.
- A `*ClassName` prop it does not know fails.

**The table.** It holds 77 screen classes, from `class-map.md` sections 2, 3 and 6:

- every button screen class with its variant;
- `ui-button-busy-fill` on the five form buttons, and `ui-button-compact`;
- `users-button` and `projects-button`: `ui-button-secondary` when the class string has `secondary`, otherwise `ui-button-primary`;
- `users-links-cancel` with `ui-button-busy-dim`;
- `ui-button` on the account menu's trigger, items and Sign out;
- the nine field wrappers, `invite-link`, `reset-link-field` and `settings-number`;
- the ten hints and nine errors;
- the four chips and the four panels;
- the six alerts with a screen class;
- the two dialog cards and the four backdrops.

**Its own checks.**

- It fails if a table class is found nowhere (a stale row).
- It fails on a class string built at run time that `OPEN_PLACES` does not list, and on a listed place that no longer exists.
- It has self-checks on small sources:
  - a planted element missing a class fails, naming file, class and missing class;
  - a conforming element passes;
  - the `secondary` rule;
  - every branch of a conditional, logical, template and `+` expression;
  - open parts;
  - forwarding;
  - an aliased import (`Field as SharedField`).

**Named exceptions (`OPEN_PLACES`): 16.** Each is a class string built at run time:

- Four status-colour suffixes are never table classes. The fixed parts around each are still judged:
  - `ActivityPage.jsx` `activity-mark-${mark}`;
  - `UsersTable.jsx` `users-state-${kind}` and `users-twostep-${kind}`;
  - `MyAccount.jsx` `two-step-chip-${kind}`.
- `CreateProjectForm.jsx`'s `Line` container, `{className}`. Its caller passes `projects-form-alert`, a container that is not in the table.
- Eleven in `src/ui/`: `CardPage` ×3, `Field` ×3, `Message`, `ModalDialog` ×2 and `PanelDialog` ×2. Each is a page's class forwarded in, and is judged at the call site.

**Rules by place in the JSX** (added in the patch round, P2). These read an element's ancestors in the same file:

- **`ui-button-busy-dim`:**
  - required on every `users-button` under an `activity-more`, `settings-actions` or `settings-status-area` element;
  - required on every `users-button` in `ProjectMembers.jsx` (all of them render inside `.project-members`, D-4);
  - refused on a `users-button` in `UserDetail.jsx` (X6) and on any button under `activity-export` (X10).
- **Notices:**
  - a `<p>` directly under `activity-status`, `project-members-status`, `projects-admin-status` or `settings-status` must carry `ui-notice`;
  - the `Line` component's `<p>` in `CreateProjectForm.jsx` must be exactly `ui-alert` or `ui-notice`.
- **Focus:**
  - every intrinsic element with a `tabIndex` must carry `ui-focus-target`, `ui-focus-ring`, `ui-button` or `ui-field-control`;
  - every intrinsic `<a href>` must carry `ui-focus-ring` or `ui-button`.

  Two exceptions are listed, each with a count and a reason, both D-8 (a): the reset page's "Done" paragraph and the user detail's membership link. No other element needed one.
- **Branch limit:** a class expression with more than 64 branches fails; it is no longer cut short.

**Further fixes from the patch round:**

- Each `OPEN_PLACES` entry has a count.
- The four folders are read recursively.
- An element is credited as a shared component only when its name is bound to an import from a `ui/` module, because `SetupPage.jsx` and `InvitationPage.jsx` have local `Field`s.
- The forwarding check requires every branch of the component's class string to carry the shared class.

**Left out**, because neither a screen class nor the element's place in its own file decides them (stated at the top of the file):

- anything a component renders into a container from another component or file;
- `ui-focus-*` on an element with neither a `tabIndex` nor an `href` (a heading focused by code through a ref);
- `ui-field-control` and `ui-choice` on a bare `<input>` or `<select>` (`expectSharedClasses` covers these in the browser);
- `.settings-dialog` (D-10, X9);
- classes set outside `className` (none exist).

**Results.**

- On this tree the test found no element missing a class the map gives it.
- **Planted cases** (run by the build session in real JSX; each file was restored and `git diff` showed it unchanged):
  - before the patch round, `ui-button-busy-dim` was removed from `users-links-cancel` in `UnusedLinks.jsx`. Result: `ℹ fail 1`, `src/admin/UnusedLinks.jsx:53: "users-links-cancel" is missing "ui-button-busy-dim" (class string: ui-button ui-button-secondary users-button secondary users-links-cancel)`;
  - after the patch round, `ui-button-busy-dim` was removed from Settings' Save. Result: `src/admin/SettingsPage.jsx:520: "users-button" in a busy container (activity-more, settings-actions, settings-status-area) is missing "ui-button-busy-dim"`;
  - `className="ui-notice"` was removed from Activity's status `<p>`. Result: `src/admin/ActivityPage.jsx:479: a <p> in a status container (…) is missing "ui-notice"`;
  - `ui-focus-target` was removed from Projects' status line. Result: `src/admin/ProjectsAdmin.jsx:284: <div> with a tabIndex and class "projects-admin-status" has no focus class (…)`.

### The helper calls

`expectSharedClasses` is now called in desktop Chromium only, with the inline `if (testInfo.project.name === "chromium")` that spec 6 used:

| File | Test | Screen | Scope |
|---|---|---|---|
| `administration.spec.mjs` | "Open: an administrator's menu offers Administration…" | Users | page |
| `users-links.spec.mjs` | "List: one invitation and one reset link…" | Users with unused links | page |
| `user-detail.spec.mjs` | "Open: a row's name opens the person's detail…" | a user's detail | page |
| `admin-projects.spec.mjs` | "Table: projects made through the API…" | Administration Projects | page |
| `project-members.spec.mjs` | "Open, Empty, Add Editor…" | a project's members | page |
| `activity.spec.mjs` | "Open: an administrator opens Activity…" | Activity | page |
| `settings.spec.mjs` | "List (criterion 1)…" | Settings | page |
| `settings.spec.mjs` | "Key (supporting 9, 10, 16), Remove…" | Settings with the Remove key dialog open | `except: ['.settings-dialog']` (D-10 (a)) |
| `projects.spec.mjs` | "Land, admin, two…" | the projects list | page |
| `projects.spec.mjs` | "Create, bad…" | the create form | page |
| `project-page.spec.mjs` | "Load fails: a record read answering 500…" | the project page's own frame | page |
| `project-page.spec.mjs` | "Open from list, two addresses…" | the prototype workspace | `within: '.account-menu'` |
| `user-detail-security.spec.mjs` | "Issue: Issue a reset link…" | a user's detail with the reset link panel shown | page (patch round, P1) |

**The reset link panel.** The spec asks for the call in `user-detail.spec.mjs` "with the reset link panel shown", but no test in that file shows the panel. Only `user-detail-security.spec.mjs` does. The orchestrator ruled (Claude, accepted on Kevin's instruction, 2026-12-13) that this file joins the scope for the import and one call only. The call runs after the panel and its waiting line show, before the test's first axe check, and no assertion changed. The call in `user-detail.spec.mjs` stays, on the detail without the panel. In `settings.spec.mjs` a comment above the `except` call cites D-10 (a) (patch round, P7).

Build 6's scoped calls (`two-step-required`, `two-step`, `users-invite`, `session-in-place`) are left as they are (the orchestrator's ruling).

### Commands run (in `site-studio/`)

| Command | Who | Result |
|---|---|---|
| `npm run typecheck` | the implementer and the build session | clean (exit 0) |
| `npm test` | the implementer and the build session | before the patch round, `ℹ tests 1199`, `ℹ pass 1199`, `ℹ fail 0` (1,190 at the start; the pairs test added 9); after it, `ℹ tests 1206`, `ℹ pass 1206`, `ℹ fail 0` |
| `npm run build` | the implementer and the build session | green (`✓ built in 15.01s`); the patch round changed no file the build reads |

### The capture and the comparisons (against the v2 base)

Before use, the base copy gave 376 `OK` against its manifest. This tree was built and captured once into `.out/build8/` (gitignored), with `STYLE_CAPTURE_OUT` set for that command only and Playwright's output in the session scratchpad.

- The result was `42 passed (6.6m)`, 376 files.
- `FORCING PROVED` and `COMBINATION PROVED` were printed.
- There was no `FORCED WAIT TIMEOUT`, `ASSET`, `ERR_TOO_MANY_RETRIES` or `ERR_NO_BUFFER_SPACE` line. The known 127 `CertificateUnknown` lines appeared.
- 94 `MASKED` lines; every pinned mask and forced count held.
- `leave-out.txt` is unchanged.

| Check | Result |
|---|---|
| `check-no-secrets.mjs .out/build8` | `NO SECRETS 376 files, 43124031 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after .out/build8` (no leave-out file) | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after .out/build8 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 19088, ui- class tokens added 2268, left out 0, differences 0, errors 0` (the same 2,268 tokens as spec 7: this spec adds none; no `denied` line) |
| `coverage.mjs --base .out/build8 --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2` (the same as the base: `account-error`, `activity-note`, `invite-projects-note`, `project-page-button`; `setup-finished-link`, `ProjectMembers.jsx` 491) |

### Looks no captured state shows (checked by hand from the built CSS)

**What "before" and "after" mean here.** "Before" is `8edcf38`'s build. "After" is this tree's build, where the shared rules are in `index` (loaded first) and the screen rules in the page bundles (loaded after).

**The five status and alert paragraphs.** No state shows the `projects-form-alert` `<p>`, or a `projects-status`, `activity-status`, `projects-admin-status` or `project-members-status` `<p>` with text (only Settings' status line, state 41, which compares at 0 differences).

- **Before:** each screen rule set every look declaration itself.
  - `.projects-form-alert p{padding:8px 12px;border:2px solid var(--color-danger);border-radius:var(--radius);background:var(--color-danger-soft);color:var(--color-danger-text);font-size:var(--text-base);font-weight:600}`.
  - The four `… p{padding:8px 12px;border-radius:var(--radius);background:var(--color-accent-soft);color:var(--color-accent-text-strong);font-weight:600}`.
- **After:** each screen rule keeps its padding (and the alert its type size). The `<p>` carries `ui-alert` or `ui-notice` (spec 7).
  - `.ui-alert{border:2px solid var(--color-danger);border-radius:var(--radius);background:var(--color-danger-soft);color:var(--color-danger-text);font-weight:600}`.
  - `.ui-notice{border-radius:var(--radius);background:var(--color-accent-soft);color:var(--color-accent-text-strong);font-weight:600}`.
  - These are the same declarations at (0,1,0).
- **What else reaches these `<p>`s.** A search of the built CSS for every rule that names a `p` found none that sets border, radius, background, colour or weight on them. The `p` rules nearest to them name other containers: `.activity-export-status p`, `.users-failure p`, `.user-detail-line p`, `.administration-standard p`. The only conflicts are inherited values, which a declaration on the element outranks.
- **The result:** the shared rule is the only source of each moved declaration on these elements, as the screen rule was before. The look is the same.
- **Browser tests:** none asserts the colours, border or background of these paragraphs. `projects.spec.mjs` and the members, Activity and Projects files assert their text and focus.

**Busy looks on part-B buttons no state reaches** (spec 2's section): Activity's Show older entries (`.activity-more`) and a Settings group's Reload (`.settings-status-area`).

- **Before:** `.activity-more .users-button[aria-disabled=true]` and `.settings-actions .users-button[aria-disabled=true],.settings-status-area .users-button[aria-disabled=true]` gave `{opacity:.6;cursor:default}`, at (0,3,0).
- **After:** both are gone. `.ui-button-busy-dim[aria-disabled=true]{opacity:.6;cursor:default}` at (0,2,0) is on both buttons (spec 7).
- **What else reaches these buttons.** The built CSS has these other rules that set `opacity` or `cursor` on them, and the busy rule still outranks each:
  - `button{cursor:pointer}` (0,0,1);
  - `button:disabled{cursor:not-allowed;opacity:.5}` (0,1,1).
  
  The rules for the user detail (X6), Activity's export (`:disabled`, X10) and the account menu's Sign out (X7) never reach these buttons. The variants' `:hover` rules set only `background`, so a busy hovered button shows the same as before.
- The same holds for `users-links-cancel` and the members' buttons, which the capture's forced `aria-disabled` does reach (0 differences).
- **Browser tests:** none asserts the busy look (no `opacity` or `cursor` assertion on these buttons). `activity.spec.mjs` 665 and `settings.spec.mjs` 550 show the buttons.

**The project page's buttons** (`project-page-button`, which no state shows; coverage's unseen class).

- **Before:** `.project-page-button{…border:1px solid var(--color-accent);border-radius:var(--radius);background:var(--color-surface);color:var(--color-accent-text);font-weight:700…}`, with its `:hover`, and the focus rule `.project-page-link:focus-visible,.project-page-button:focus-visible{outline:var(--focus-ring);outline-offset:var(--focus-offset)}`.
- **After:**
  - `.ui-button-secondary` and its `:hover` give the same declarations.
  - `.ui-button:focus-visible` gives the same ring at (0,2,0).
  - The only competing rule, `button{border:0;background:none}`, is (0,0,1).
- `project-page.spec.mjs` ("Load fails…") shows the button and now runs `expectSharedClasses` on that frame.

**The standard user's projects link** (`AdministrationPage.jsx`, `ui-button ui-button-secondary users-button secondary`, no `ui-button-busy-dim`) never carries `aria-disabled`. So `.project-members .users-button[aria-disabled=true]`, deleted here, never reached it, and the deletion changes nothing for it. The capture's members states (20, 39, 40) compare at 0 differences.

No capture state was added.

### The static check (`static-check.mjs`, against `8edcf38`)

The base and this spec's start (`fe18a97`) were built in two temporary worktrees outside the repository. Their CSS was copied to `.out/base-assets/` (9 files, 186,585 bytes) and `.out/start-assets/` (9 files, 178,154 bytes). Each copy was checked by count and bytes, and both worktrees were removed. This tree's build was copied to `.out/after-assets/` (9 files, 171,394 bytes).

```
SUMMARY files 9, entries compared 7558, differences 11880, errors 0, prototype variables equal 5 of 5
```

As in spec 6, the check lists by position, so the net is taken as a multiset of entries, before against after.

- **Only before: 638.**
  - Spec 6's bundles: `index` 142, `SetupPage` 41, `TwoStepRequiredDialog` 33, `account` 90 and `invitation` 121. That is 427, exactly spec 6's figure.
  - This spec's bundles: `AdministrationPage` 155, `CreateProjectForm` 31, `ProjectsPage` 9 and `ProjectPage` 16, which is 211.
  - The build session counted the part-B deletions from the source, each deleted declaration once per selector of its rule. It found 155, 31, 9 and 16, equal bundle by bundle. No part-B rule writes `inset`.
- **Only after: 120.** These are the 119 entries of `components.css` (spec 1) and the exception.

So the differences are exactly the deleted declarations and focus rules of specs 6 and 8, spec 1's `ui-` rules and the one exception.

### CSS sizes (raw, gzip level 9, brotli)

| Build | raw | gzip | brotli |
|---|---:|---:|---:|
| `8edcf38` (the base) | 186,585 | 40,590 | 34,668 |
| `fe18a97` (this spec's start) | 178,154 | 39,355 | 33,712 |
| this tree | 171,394 | 38,594 | 33,030 |

Per changed file, from `fe18a97` to this tree:

- `AdministrationPage`: 22,849 → 18,029;
- `CreateProjectForm`: 1,836 → 782;
- `ProjectsPage`: 2,502 → 2,157;
- `ProjectPage`: 1,799 → 1,258.

The other five are unchanged.

### Browser files (one project at a time)

The thirteen files the spec's Verification lists, plus `shared-classes.spec.mjs`, `users-invite.spec.mjs` and `two-step.spec.mjs`, ran by full path, one project at a time, with `--output` in the session scratchpad.

| Project | Run | Result |
|---|---|---|
| `chromium` | before the patch round | `319 passed (38.4m)` |
| `chromium` | after the patch round, the two files it changed (`user-detail-security`, `settings`) | `42 passed (5.0m)` |
| `webkit-iphone` | after the patch round, first run | `305 passed`, `13 skipped`, `1 failed` `(28.7m)` |
| `webkit-iphone` | after the patch round, second run | `305 passed`, `13 skipped`, `1 failed` `(28.8m)` |

The 13 skipped are the eleven self-test cases (Chromium only) and `activity.spec.mjs` 563 and 622 (skipped outside Chromium).

**The two WebKit failures.** Each appeared in one full run and not in the other. Neither test changed in this build. The rule for intermittent failures was followed: keep the trace's facts, run the test ten times, report the count.

- **`users-invite.spec.mjs` 229, "Project gone…"** (first run).
  - `toContainText` timed out after 10 s, waiting for the project-gone line in the invite panel's Projects group.
  - The page snapshot shows the click on Create invitation had no visible effect: Gone P1 still listed, the chosen roles still checked, no line.
  - The project list was long, because earlier files in the same run had added projects to the shared server.
  - Neither the test nor `InvitePanel.jsx` changed in this build, and both replies it waits on are mocked by the test.
  - Ten runs, each its own invocation with a fresh server: `10 passed`. A first attempt with `--repeat-each 10` is not counted. The test makes projects with fixed names, so on one server each repeat found one more copy and failed strict mode (1 passed, 9 failed, all on that).
  - In the second full run it passed.
- **`activity.spec.mjs` 582, "Refused date, nothing applied…"** (second run).
  - `toBeVisible` timed out waiting for "\"To\" must be on or after \"From\"." after a date fill and Apply. This is the WebKit date-field symptom recorded before (a field reading empty after a fill, build 4).
  - Ten runs on this tree, each with a fresh server: `9 passed`, `1 failed`, with the same symptom.
  - To tell whether this build's change to the date field's rule (its radius, colour and background moved to `ui-field-control`) plays a part, the same test was run ten times at `fe18a97`, this spec's start, built in a temporary worktree outside the repository and removed afterwards. Result: `8 passed`, `2 failed`, with the same symptom.
  - So the failure predates this build. It is not caused by it.

### Review and the patch round

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B13), Edge Case Hunter (E1–E5) and Verification Gap (V1 and two others). They reviewed the diff against `fe18a97`. Each reported Opus 5.5; none could see its effort, and one thought its run looked low. Every finding has a row in the spec's Review Triage Log.

One patch round, P1–P9, was sent to the same implementer:

- P1: the reset link panel call (the orchestrator's ruling).
- P2: the pairs test's rules for busy-dim, notices and focus.
- P3: the branch limit fails instead of cutting.
- P4: `OPEN_PLACES` counts.
- P5: the recursive read.
- P6: the empty-ratchet test.
- P7: the D-10 comment.
- P8: the forwarding check on every branch.
- P9: shared components credited only through a `ui/` import.

Rejected:

- B2 and V-o2: the evidence is written in step 5.
- B3: the pairs test was added by the brief.
- B6: the stylesheet order is pinned by the import-order case.
- B10: a low risk that fails loudly.
- B11: D-14 (a).

The patch round changed no stylesheet and no file the build reads, so the capture and comparisons stand. Nothing was written to `deferred-work.md`.

## Spec 9: the finished tree

Built on 2026-12-13 in the worktree `story-1-21-build-9-133bd8`, on the branch `claude/story-1-21-build-9-133bd8`, cut from `story/1.21` at `56d4202` (`56d4202777f5f34cca641a6f2567f9d7d8129b4e`: specs 1, 2, 10 and 3 to 8 merged). Its tree is the tree of build 8's commit `96ab593` (both `8a15741…`), so build 8's browser runs were made on this tree. The base is `8edcf38` (`8edcf38b5b5eedf570007ff3a13501231cafbc0c`).

This spec changes no application file and no test. The build session (Opus 5.5) ran every check, capture, comparison, planted case and measurement below and wrote this section; no implementation subagent was used (departure 13). Captures, Playwright output and the copied builds were kept in the session scratchpad, outside the repository. The control capture, the temporary worktree and the Playwright output were deleted during the build; the finished tree's capture, the copied builds and the plant backups were deleted after the review.

**Where each quoted line comes from.** The capture, comparer, coverage, static-check, plant and `npm test` lines were kept as log files in the scratchpad until the build ended, and the review layers checked them there. These were read from the console and not kept: `npm ci`'s exit code, `npm run typecheck`, the two `✓ built in` times, both `sha256sum -c` results, the control's `NO SECRETS` line, the exit codes on the comparer rows, and the first, uncounted plant at `SignInPage.jsx` 589.

**Line numbers.** File:line references are to this tree, except those the tools print from their own fixed lists, which are at `8edcf38`: the six `FORCED SELECTOR` entries and coverage's element labels (`SetupPage.jsx` 68 and `ProjectMembers.jsx` 491). These are marked "at `8edcf38`" below.

### The base

| Check | Result |
|---|---|
| `sha256sum -c story-1-21-base-capture-8edcf38-v2.sha256`, in the v2 copy | 376 `OK`; 376 files, 43,082,283 bytes |

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm ci` | exit 0 |
| `npm run typecheck` | clean (`tsc -p tsconfig.json --noEmit`, exit 0) |
| `npm test` | `ℹ tests 1206`, `ℹ pass 1206`, `ℹ fail 0`, `ℹ skipped 0` |
| `npm run build` | green (`✓ built in 14.43s`); 51 files in `dist/client/assets` |

### The finished tree's capture

`STYLE_CAPTURE_OUT=<scratch>/cap-final npx playwright test --config browser-tests/playwright.config.mjs --project chromium --output <scratch> browser-tests/style-capture.spec.mjs`, into an empty folder, `STYLE_CAPTURE_OUT` set for that command only.

- `42 passed (6.6m)`; 376 files (94 of each kind: `.json`, `.forced.json`, `.dom.json`, `.aria.yml`), 43,124,031 bytes; all 47 states at both widths.
- `FORCING PROVED` and `COMBINATION PROVED` were printed.
- No `FORCED WAIT TIMEOUT`, `ASSET`, `ERR_TOO_MANY_RETRIES` or `ERR_NO_BUFFER_SPACE` line. The known 127 `CertificateUnknown` lines.
- 94 `MASKED` lines, and no state failed its masking counts: every pinned count in `EXPECTED_MASKS` held, DOM and aria.
- `FORCED KIND` lines, the same as the v2 base's: `hover` 698, `focus,focus-visible` 1,219, `focus` 1,219, `attr:aria-disabled` 172, `+hover` 172, `+focus,focus-visible` 172, `attr:disabled` 16, `+hover` 16, `attr:aria-invalid` 188, `+focus,focus-visible` 180, `+focus` 180.
- The same six `FORCED SELECTOR` entries reach no element (at `8edcf38`: `ActivityPage.jsx` 497, `InvitationPage.jsx` 99, `ResetPasswordPage.jsx` 84, `SettingsPage.jsx` 526, `SignInPage.jsx` 115, `main.jsx` 344; spec 2's list).
- `leave-out.txt` is unchanged and holds no entry.

| Check | Result |
|---|---|
| `check-no-secrets.mjs <cap-final>` | `NO SECRETS 376 files, 43124031 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after <cap-final>` | `STATES 94 state files and 94 forced-state files in each folder`; `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` (exit 0) |
| the same, with `--leave-out qa/style-equivalence/leave-out.txt` | the same line (exit 0) |
| `compare-dom.mjs --before <v2 copy> --after <cap-final> --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 19088, ui- class tokens added 2268, left out 0, differences 0, errors 0` (exit 0); no `denied` line |
| the same, without `--expect` | the same line (exit 0) |
| `coverage.mjs --base <cap-final> --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2`: `account-error`, `activity-note`, `invite-projects-note`, `project-page-button`; `setup-finished-link` (`SetupPage.jsx` 68 at `8edcf38`; line 35 on this tree), `status-project-members-standard` (`ProjectMembers.jsx` 491 at `8edcf38`). The same as on the base and in specs 5 to 8 |

So both comparers report 0 differences in all 47 states at both widths, forced states included, and the titles, body classes and accessibility snapshots are equal byte for byte. The DOM differs from the base only by `ui-` tokens the expected map gives each element (`class-map.md` sections 3 and 6), and no deny rule fired. Attributes compared are 19,088 here and 18,494 in the control: the 594 more are `class` attributes on elements that had none at `8edcf38` and now hold only `ui-` tokens (spec 3's 104, spec 5's 98 and spec 7's 392).

**The 2,268 tokens**, counted by a script over the `.dom.json` files, base against this capture (states with an added token: all 47):

| Token | Added | Token | Added |
|---|---:|---|---:|
| `ui-button` | 370 | `ui-alert` | 64 |
| `ui-focus-ring` | 350 | `ui-button-busy-dim` | 54 |
| `ui-focus-target` | 244 | `ui-choice` | 50 |
| `ui-field-control` | 198 | `ui-field-error` | 44 |
| `ui-field` | 186 | `ui-panel` | 34 |
| `ui-button-primary` | 146 | `ui-dialog-backdrop` | 24 |
| `ui-chip` | 142 | `ui-button-quiet` | 20 |
| `ui-button-secondary` | 102 | `ui-button-compact` | 18 |
| `ui-field-hint` | 90 | `ui-dialog-backdrop-dim`, `ui-panel-raised` | 14 each |
| `ui-button-busy-fill` | 68 | `ui-dialog-backdrop-solid`, `ui-dialog` | 10 each |
| `ui-button-danger`, `ui-button-link` | 6 each | `ui-notice`, `ui-button-danger-outline` | 2 each |

These are spec 7's counts, token for token: specs 8 and 9 added none. Every class `components.css` defines appears on some element.

### The control

No control capture of the base was kept, so one was made (the orchestrator's ruling):

- `git worktree add --detach <scratch>/base-8edcf38 8edcf38`, outside the repository; `npm ci` and `npm run build` there (`✓ built in 14.11s`).
- This tree's `browser-tests/style-capture.spec.mjs` was copied in (`cmp`: byte-equal). The files it imports (`playwright.config.mjs`, `invite-helpers.mjs`, `project-test-helpers.mjs`, `two-step-helpers.mjs`) are byte-equal in both trees, unchanged since `8edcf38`.
- Captured as above into an empty scratch folder: `42 passed (5.8m)`, 376 files, 43,082,283 bytes; `FORCING PROVED`, `COMBINATION PROVED`, 94 `MASKED`, 127 `CertificateUnknown`, no timeout, `ASSET` or socket line, no masking failure.

| Check | Result |
|---|---|
| `check-no-secrets.mjs <control>` | `NO SECRETS 376 files, 43082283 bytes, 6 kinds checked` |
| `compare-computed.mjs --before <v2 copy> --after <control>` | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` |
| `compare-dom.mjs --before <v2 copy> --after <control>`, with and without `--expect` | `SUMMARY states 94, elements 9244, attributes compared 18494, ui- class tokens added 0, left out 0, differences 0, errors 0` (each) |
| `sha256sum -c` of the v2 manifest, run in the control folder | 376 `OK`: the control is byte-identical to the kept v2 base |

The temporary worktree was then removed (`git worktree remove --force`; `git worktree list` no longer shows it), and the control capture deleted.

**Paths these plants do not cover.** Neither comparer plant here changes an accessibility snapshot, a title or a body class. A changed aria line was planted and reported in spec 2 ("The button's name changed in the aria file"), and spec 10's `tests/style-equivalence-comparers.test.mjs` plants one in `npm test`. A changed title or body class was not planted in any build.

### Planted cases

Each was planted, shown failing, and reverted. The two comparer cases were made in copies of the finished capture; the other three in the working tree.

| Planted | Result | Reverted |
|---|---|---|
| In a copy: state 02 at 1280, the sign-in button's (`…/main[1]/form[2]/button[2]`) forced-`hover` `background-color` changed from `rgb(0, 108, 99)` to `rgb(1, 2, 3)` | `compare-computed` against the v2 base: `DIFF 02-sign-in-1280.forced.json \| html/body[1]/div[0]/div[0]/main[1]/form[2]/button[2] [forced hover] \| background-color \| before: rgb(0, 108, 99) \| after: rgb(1, 2, 3)`, `… differences 1, errors 0`, exit 1 | copy deleted |
| In a copy: `ui-chip` added to the same button's class list | `compare-dom --expect`: `DIFF 02-sign-in-1280.dom.json \| … \| class: ui- token not in the expected map for this element (ui-chip) \| before: signin-button \| after: signin-button ui-button ui-button-busy-fill ui-button-primary ui-chip`, `… differences 1, errors 0`, exit 1 | copy deleted |
| `ui-button` removed from the sign-in page's Sign in button (`SignInPage.jsx` 611), then `npm run build` and `signin.spec.mjs` "signed out, the sign-in page names the installation…" (147) in `chromium` | `1 failed`: `Error: every control on this screen carries the shared class of its kind (standing rule 17)`, listing `"button.ui-button-primary \"Sign in\" lacks ui-button"` | file restored from its copy, `git diff` empty; rebuilt (all 51 files in `dist/client/assets` byte-equal by SHA-256 to the build captured above); the same test: `1 passed (30.1s)` |
| `ui-chip` removed from the account chip (`MyAccount.jsx` 382) | `node --test tests/shared-class-pairs.test.mjs`: `ℹ pass 14`, `ℹ fail 1`, `src/account/MyAccount.jsx:382: "account-chip" is missing "ui-chip" (class string: account-chip)` | restored, `git diff` empty; `ℹ pass 15`, `ℹ fail 0` |
| `.project-page-planted:focus-visible{outline:2px solid var(--color-accent)}` appended to `projects/project-page.css` | `node --test tests/style-tokens.test.mjs`: `ℹ pass 52`, `ℹ fail 1`, `projects/project-page.css:26: focus rule with an outline (refusal kind 8): .project-page-planted:focus-visible` | restored, `git diff` empty; `ℹ pass 53`, `ℹ fail 0` |

**A first attempt that did not count.** The first `expectSharedClasses` plant took `ui-button` off `SignInPage.jsx` 589, which is the second-step view's button, not shown on the sign-in page; the test passed (`1 passed (30.7s)`), as it should when the element is not on screen. It was reverted and the plant moved to line 611, the button the test's page shows.

After the plants, `git status` shows only this spec's own files.

### Sizes (D-12 step 6)

Both builds' `dist/client/assets` were copied into empty scratch folders and checked by count and bytes: `8edcf38` 46 files, 5,600,190 bytes (9 CSS, 186,585 bytes; 34 JavaScript, 2,067,125 bytes); this tree 51 files, 5,588,177 bytes (9 CSS, 171,394 bytes; 39 JavaScript, 2,070,303 bytes). The JavaScript counts are the `.js` files. The other three files are byte-equal in both builds (`cmp`) and are not measured below: `pdf.worker.min-CIqJB0yW.mjs` (the PDF worker, JavaScript, the same hashed name), `demo-campus-plans.pdf` and `ground-floor.png`. Each `.css` and `.js` file was measured by a short Node script: raw bytes, `zlib.gzipSync(b, { level: 9 })` and `zlib.brotliCompressSync(b)` (default quality), with the hash taken off each name:

```
node sizes.mjs <assets folder>   # per .css and .js file: { raw, gz: gzipSync(b,{level:9}).length, br: brotliCompressSync(b).length }
```

Each cell is raw / gzip 9 / brotli, in bytes.

| File | `8edcf38` | This tree | Change |
|---|---|---|---|
| **CSS** | | | |
| `index.css` | 137,187 / 30,537 / 26,253 | 136,749 / 30,509 / 26,322 | −438 / −28 / +69 |
| `AdministrationPage.css` | 22,849 / 3,370 / 2,929 | 18,029 / 2,985 / 2,578 | −4,820 / −385 / −351 |
| `invitation.css` | 8,090 / 1,628 / 1,368 | 4,692 / 1,228 / 1,018 | −3,398 / −400 / −350 |
| `account.css` | 7,544 / 1,624 / 1,378 | 5,037 / 1,276 / 1,077 | −2,507 / −348 / −301 |
| `SetupPage.css` | 2,995 / 875 / 719 | 1,761 / 647 / 534 | −1,234 / −228 / −185 |
| `ProjectsPage.css` | 2,502 / 772 / 614 | 2,157 / 707 / 554 | −345 / −65 / −60 |
| `CreateProjectForm.css` | 1,836 / 566 / 453 | 782 / 365 / 282 | −1,054 / −201 / −171 |
| `ProjectPage.css` | 1,799 / 582 / 455 | 1,258 / 472 / 355 | −541 / −110 / −100 |
| `TwoStepRequiredDialog.css` | 1,783 / 636 / 499 | 929 / 405 / 310 | −854 / −231 / −189 |
| **CSS total (9 files)** | **186,585 / 40,590 / 34,668** | **171,394 / 38,594 / 33,030** | **−15,191 / −1,996 / −1,638** |
| **JavaScript, changed or new** | | | |
| `index.js` | 1,108,258 / 322,011 / 256,998 | 1,109,437 / 322,429 / 257,182 | +1,179 / +418 / +184 |
| `AdministrationPage.js` | 121,618 / 33,618 / 28,334 | 124,904 / 33,995 / 28,535 | +3,286 / +377 / +201 |
| `TwoStepSetup.js` | 30,473 / 11,011 / 9,629 | 30,303 / 10,917 / 9,559 | −170 / −94 / −70 |
| `MyAccount.js` | 29,126 / 8,691 / 7,718 | 28,500 / 8,343 / 7,464 | −626 / −348 / −254 |
| `designReport.js` | 14,117 / 6,298 / 5,634 | 14,118 / 6,299 / 5,635 | +1 / +1 / +1 |
| `SetupPage.js` | 10,713 / 3,811 / 3,322 | 10,367 / 3,679 / 3,205 | −346 / −132 / −117 |
| `SignInPage.js` | 10,265 / 3,716 / 3,307 | 10,027 / 3,586 / 3,189 | −238 / −130 / −118 |
| `RecoverPage.js` | 9,078 / 3,265 / 2,881 | 8,824 / 3,213 / 2,834 | −254 / −52 / −47 |
| `InvitePanel.js` | 8,760 / 3,128 / 2,808 | 7,891 / 2,847 / 2,558 | −869 / −281 / −250 |
| `InvitationPage.js` | 8,069 / 2,903 / 2,587 | 7,774 / 2,866 / 2,549 | −295 / −37 / −38 |
| `ResetPasswordPage.js` | 6,148 / 2,252 / 2,003 | 6,026 / 2,248 / 2,004 | −122 / −4 / +1 |
| `ProjectsPage.js` | 5,600 / 2,164 / 1,958 | 5,597 / 2,181 / 1,974 | −3 / +17 / +16 |
| `TwoStepRequiredDialog.js` | 5,309 / 2,332 / 2,048 | 3,554 / 1,668 / 1,477 | −1,755 / −664 / −571 |
| `ProjectPage.js` | 3,808 / 1,415 / 1,266 | 3,878 / 1,456 / 1,293 | +70 / +41 / +27 |
| `NewPasswordForm.js` | 3,446 / 1,364 / 1,225 | 3,314 / 1,412 / 1,261 | −132 / +48 / +36 |
| `CreateProjectForm.js` | 2,645 / 1,218 / 1,073 | 2,751 / 1,251 / 1,098 | +106 / +33 / +25 |
| `TwoStepOffer.js` | 1,894 / 987 / 878 | 2,065 / 1,061 / 944 | +171 / +74 / +66 |
| `PanelDialog.js` (new) | — | 1,460 / 755 / 637 | +1,460 / +755 / +637 |
| `Message.js` (new) | — | 927 / 496 / 435 | +927 / +496 / +435 |
| `CardPage.js` (new) | — | 343 / 230 / 198 | +343 / +230 / +198 |
| `usePageTitle.js` (new) | — | 271 / 201 / 176 | +271 / +201 / +176 |
| `copyText.js` (new) | — | 174 / 145 / 124 | +174 / +145 / +124 |
| **JavaScript, the same raw size** (17 files) | | | |
| `pdf.js` 501,336; `setup.js` 97,229; `routes.js` 21,778; `activity.js` 20,241; `PdfPagePicker.js` 7,794; `twoStepClient.js` 6,170; `pdfImport.js` 5,714; `projectsClient.js` 5,451; `signInClient.js` 5,251; `invitationClient.js` 4,590; `invitation.js` 3,695; `Warning.es.js` 3,322; `invitationRules.js` 1,945; `projects.js` 1,888; `twoStep.js` 851; `waitWording.js` 274; `signin.js` 269 | raw unchanged | raw unchanged | 0 raw; in seven of them gzip −3 to +1 and brotli −15 to +2 (`invitationClient`, `pdfImport`, `PdfPagePicker`, `projectsClient`, `signInClient`, `twoStepClient`, `Warning.es`), from the changed hashed names of the chunks they import |
| **JavaScript total** | **34 files, 2,067,125 / 618,738 / 510,176** | **39 files, 2,070,303 / 619,828 / 510,805** | **+3,178 / +1,090 / +629** |

Counting the rows: 22 changed or new (17 changed, 5 new) and 17 the same raw size make 39 after; 17 + 17 make 34 before.

**Net change.**

- **CSS:** −15,191 bytes raw (−8.1%), −1,996 gzip (−4.9%), −1,638 brotli (−4.7%). Every page bundle shrank. `index.css` lost 438 bytes raw and 28 gzip but gained 69 brotli, because it now holds `components.css` (3,634 bytes once minified into `index.css`, spec 1; the source file is 5,173 bytes) as well as the deletions from the account menu, sign-in and reset notice.
- **JavaScript grew:** +3,178 bytes raw (+0.15%), +1,090 gzip (+0.18%), +629 brotli (+0.12%). The five new shared chunks add 3,175 bytes raw. Six chunks grew: `AdministrationPage.js` (+3,286), `index.js` (+1,179, which holds `ModalDialog`, `Field`, `focusable.js` and `useFocusOnMount` for the session-ended dialog, the account menu and sign-in), `TwoStepOffer.js` (+171), `CreateProjectForm.js` (+106) and `ProjectPage.js` (+70), mostly by the longer class strings, and `designReport.js` (+1). Eleven chunks shrank, by 4,810 bytes raw in all, mostly the pages whose copies were replaced (`TwoStepRequiredDialog.js` most, −1,755). Raw: +3,175 new, +4,813 in the six that grew, −4,810 in the eleven that shrank: +3,178.
- Story 1.21 adds no dependency, so no third-party chunk changed.

**The static check** (story 1.20's `static-check.mjs`, for its errors and its CSS size table; D-12 step 6):

```
node qa/style-equivalence/static-check.mjs --before <css of 8edcf38> --after <css of this tree> --json <scratch>/static.json
SUMMARY files 9, entries compared 7558, differences 11880, errors 0, prototype variables equal 5 of 5
```

- No `ERROR` line: no `@import` after a rule, no undefined `var()`. The five prototype variables are equal.
- Its size table gives the CSS figures above, file by file and in total.
- As in specs 6 and 8, the check lists by position, so the net was taken from its JSON as a multiset (`file | at-rules | selector | property | value`, before against after). **Only before: 638** (`index` 142, `SetupPage` 41, `TwoStepRequiredDialog` 33, `account` 90, `invitation` 121, `AdministrationPage` 155, `CreateProjectForm` 31, `ProjectsPage` 9, `ProjectPage` 16): spec 8's 638, bundle by bundle. **Only after: 120**, all in `index`: 119 `.ui-` entries (spec 1) and `.account-panel .signout-warning-heading:focus-visible | outline-offset | 3px`, the exception.
- The 638 entries and the 527 source declarations of the deletion check below count different things. The static check writes one entry per selector and per declaration, after the minifier: a deleted declaration in a rule with several selectors counts once per selector, and `inset:0` counts four times. Specs 6 and 8 tied the 638 to the source, bundle by bundle, on that basis.

### The diff (`git diff --stat 8edcf38..HEAD -- site-studio/src`)

`48 files changed, 898 insertions(+), 1078 deletions(-)`:

- 13 stylesheets: the 13 Epic 1 stylesheets, no other;
- 25 JSX files: the Epic 1 screens of `src/admin/`, `src/account/` and `src/projects/`, `AccountMenu.jsx` and `main.jsx`;
- 10 new files: `src/theme/components.css` and the nine files of `src/ui/`.

**No prototype file changed** (criterion 15): none of the 16 prototype stylesheets of story 1.20's D-9 list (`styles.css` to `dori.css`), no prototype screen, Every changed file in `site-studio/src` is in `src/admin/`, `src/account/`, `src/projects/` or `src/ui/`, or is `src/theme/components.css`, `AccountMenu.jsx`, `account-menu.css` or `main.jsx`: Epic 1's or the story's own. `tokens.css` is unchanged. Outside `src`, `git diff --name-status 8edcf38..HEAD -- site-studio` lists 39 more files: 26 in `browser-tests/`, 7 in `qa/`, 5 in `tests/`, and `AGENTS.md`. They are tests, tools and guidance; the prototype's stylesheets, classes, focus rule and screens are all in `src`.

**The Epic 1 stylesheets changed only by deletions.** `git diff --stat` shows insertions in every one, because the files hold one rule per line and a line that loses a declaration is counted as one line out and one line in. So each file was checked by a script (kept in the scratchpad): it reads the file at `8edcf38` and at `HEAD` into comments and rules (with their `@media` context), and requires every item of the new file to match, in order, an item of the old one: a comment word for word, or a rule with the same context and selector whose declarations are the old ones with some removed.

| File | Rules | Declarations removed | Not a deletion |
|---|---|---:|---|
| `admin/signin.css` | 48 → 36 | 65 | — |
| `admin/setup.css` | 35 → 29 | 35 | — |
| `admin/resetNotice.css` | 6 → 4 | 11 | the reworded comment (spec 6, deferred R7) |
| `account-menu.css` | 53 → 40 | 40 | `.account-panel .signout-warning-heading:focus-visible{outline-offset:3px}`, the exception |
| `account/twoStepRequired.css` | 15 → 10 | 25 | the reworded comment (spec 6, deferred R7) |
| `account/account.css` | 69 → 57 | 73 | — |
| `admin/invitation.css` | 80 → 65 | 102 | — |
| `admin/administration.css` | 163 → 135 | 82 | — |
| `admin/activity.css` | 39 → 34 | 22 | — |
| `admin/settings.css` | 38 → 34 | 18 | — |
| `projects/projects.css` | 17 → 11 | 31 | — |
| `projects/projectsList.css` | 28 → 25 | 9 | — |
| `projects/project-page.css` | 20 → 16 | 14 | — |
| **All** | **611 → 496** | **527** | **3** |

- 611 rules is `brownfield.md` section 1's count. 116 were deleted: 34 left empty in spec 6, 14 in spec 8, and the 68 focus rules. One was added, the exception: 611 − 116 + 1 = 496.
- 527 declarations = 411 moved (spec 6's 297 and spec 8's 114, section 4's 405 and the preamble's six) + 116, the declarations of the 68 focus rules at `8edcf38` (counted by the same script).
- The three items that are not deletions are exactly the exception line and the two reworded comments.

### The helper calls (criterion 11)

`expectSharedClasses` is called 28 times in 22 browser files, each in desktop Chromium only (`if (testInfo.project.name === "chromium")`), plus its own self-test (`shared-classes.spec.mjs`, eleven cases):

| File:line | Screen | Scope | Spec |
|---|---|---|---|
| `signin.spec.mjs` 165 | the sign-in page | page | 6 |
| `session-in-place.spec.mjs` 300 | the session-ended dialog | `[data-testid="session-ended"]` | 6 |
| `second-step.spec.mjs` 145 | the second-step page | page | 6 |
| `setup.spec.mjs` 79 | the set-up page | page | 6 |
| `invitation.spec.mjs` 443 | the invitation page | page | 6 |
| `recover.spec.mjs` 255 | the recovery page | page | 6 |
| `reset-page.spec.mjs` 210, 277 | the reset page; the reset notice | page; `.reset-notice` | 6 |
| `users-invite.spec.mjs` 158 | the invite panel | `.invite-panel` | 6 |
| `two-step.spec.mjs` 327 | My account | `.my-account-panel` | 6 |
| `two-step-required.spec.mjs` 237, 369 | the required dialog; the offer | `dialog.two-step-modal-backdrop` | 6 |
| `account.spec.mjs` 930 | the account menu open | `.account-menu` | 6 |
| `pending-input.spec.mjs` 332, 462 | the pending bar; the sign-out warning | `.pending-notice`; `.signout-warning` | 6 |
| `administration.spec.mjs` 205 | Users | page | 8 |
| `users-links.spec.mjs` 265 | Users with unused links | page | 8 |
| `user-detail.spec.mjs` 283 | a user's detail | page | 8 |
| `user-detail-security.spec.mjs` 295 | the detail with the reset link panel | page | 8 (departure 3) |
| `admin-projects.spec.mjs` 285 | Administration Projects | page | 8 |
| `project-members.spec.mjs` 273 | a project's members | page | 8 |
| `activity.spec.mjs` 369 | Activity | page | 8 |
| `settings.spec.mjs` 312, 689 | Settings; the Remove key dialog open | page; `except: ['.settings-dialog']` (D-10) | 8 |
| `projects.spec.mjs` 437, 541 | the projects list; the create form | page | 8 |
| `project-page.spec.mjs` 88, 211 | the prototype workspace; the project page's own frame | `within: '.account-menu'`; page | 8 |

Every screen in spec 6's and spec 8's lists has its call, and no call is missing, so nothing fell under Ask First. Each converted dialog and panel is covered: the session-ended dialog, the required dialog and the offer, My account, the invite panel and the Remove key dialog (with its D-10 exception). The calls ran in builds 6 and 8 (spec 8's calls on this very tree); in this build only `signin.spec.mjs` 147 ran, for the planted case.

### The guards

| Guard | On the finished tree | Planted |
|---|---|---|
| The style test's focus case (`tests/style-tokens.test.mjs`, kind 8) | passes in `npm test`; `FOCUS_LISTED` is empty; only the exception is allowed | fails on a focus rule in `project-page.css` (above); also shown in specs 1, 6 and 8 |
| The import-order case | passes | shown in spec 1 |
| The boundary test (`tests/ui-boundary.test.mjs`) | passes on the nine files of `src/ui/` | shown in spec 1 (seven breaks in a planted file); its reader cases run in `npm test` |
| The pairs test (`tests/shared-class-pairs.test.mjs`) | passes; 74 screen classes in its `REQUIRED` table (spec 8's section says 77: departure 7), 16 named run-time places, 2 D-8 focus exceptions | fails on the account chip without `ui-chip` (above); also four cases in spec 8 |
| `expectSharedClasses` | the 28 calls above | fails on a button without `ui-button` (above); its self-test's eleven cases |
| The comparers | 0 differences | each reports a planted difference (above); 55 cases in `tests/style-equivalence-comparers.test.mjs` |

### The review question of CA-66

**Each shared part's uses** (files importing it, in `site-studio/src`):

| Part | Uses |
|---|---|
| `Field` | 8 files: `SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx` (each through a one-line wrapper with its screen's classes), `TwoStepSetup.jsx` (`PasswordField`, `CodeField`), `MyAccount.jsx` (`SecretField`), `NewPasswordForm.jsx`, `InvitePanel.jsx`, `RecoverPage.jsx` |
| `Message` | 7 files: `SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `InvitePanel.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `TwoStepSetup.jsx` (`Alert`) |
| `CardPage` | 4 files: `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `SetupPage.jsx` |
| `ModalDialog` | 2: `main.jsx` (the session-ended dialog) and `TwoStepRequiredDialog.jsx` (`AccountModal`, itself used twice: the required dialog and the offer) |
| `PanelDialog` | 2: `InvitePanel.jsx` and `MyAccount.jsx` |
| `useFocusOnMount` | 9 files, 18 calls: `AccountMenu.jsx`, `SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `ResetPasswordPage.jsx`, `MyAccount.jsx`, `TwoStepSetup.jsx`, `InvitePanel.jsx`, `CreateProjectForm.jsx` |
| `usePageTitle` | 8 files, 9 calls: `SignInPage.jsx` (two), `SetupPage.jsx`, `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `AdministrationPage.jsx`, `ProjectsPage.jsx`, `ProjectPage.jsx` |
| `copyText` | 3: `TwoStepSetup.jsx` 124, `InvitePanel.jsx` 266, `ResetLinkPanel.jsx` 34 |
| `focusable.js` (not a CA-63 part: the one list) | 2: `ModalDialog` and `PanelDialog` |

Every part has two or more uses.

**Each option's use** (beyond the page's classes, content and refs, which every use passes):

| Part | Option | Used by |
|---|---|---|
| `Field` | `hintAfterError` | set-up (`SetupPage.jsx` 17): one use, as `shared-components.md` names |
| `Field` | `describedBy` | `SecretField` (`MyAccount.jsx` 251), whose caller passes the rules list's id for the new password (353). `shared-components.md` also names the invitation's rules list, but that field is not a drop-in and keeps its markup (review A1), so one use remains (departure 8) |
| `usePageTitle` | `bodyClass` left out | `ProjectPage.jsx` 110 (its body class has its own conditional effect) |
| `usePageTitle` | `enabled` | `SignInPage.jsx` 75 and 138 (off inside the session-ended dialog); `ProjectPage.jsx` 110 (on once the name is known) |
| `ModalDialog` | `labelledBy` / `label` | `labelledBy`: the session-ended dialog (`main.jsx` 299) and the required dialog (`TwoStepRequiredDialog.jsx` 176); `label`: the offer (80) |
| `ModalDialog` | `resumeOnClose` | the session-ended dialog (`main.jsx` 300, `closingSignedIn`): one use |
| `ModalDialog` | `onClosed` | `main.jsx` 301 (focus back on the element focused before, if still connected) and `TwoStepRequiredDialog.jsx` 64 (the page heading when `closingDone()` says so) |
| `PanelDialog` | `onRequestClose` | the invite panel (`onClose`) and My account (`close`, which refuses while a request runs) |
| `PanelDialog` | `onResume` | My account (`MyAccount.jsx` 962, its reload): one use, as `shared-components.md` names |

No part has an option that nothing passes.

**Page data in a ref or module state.** None. Read in the nine files:

- **Module level:** the only binding is `FOCUSABLE`, a constant string (`focusable.js`). The boundary test fails on any module-level `let`, `var` or mutable container, and passes.
- **State hooks:** none (`useState`, `useReducer`, `useContext`, `useSyncExternalStore`); the boundary test's list of allowed uses is empty.
- **`Field`, `Message`, `CardPage`, `copyText`:** hold nothing. `copyText` keeps no result; each page keeps its own copy state.
- **`useFocusOnMount`:** the ref it returns points at the element the page puts it on.
- **`usePageTitle`:** the title it replaced, in its effect's closure, to put back on leaving (mechanics, CA-64).
- **`ModalDialog`:** `element` (its `<dialog>` node), `layer` (the layer handle), `live` (whether it is still mounted, so a browser-forced close reopens it only while mounted), `previous` in the effect's closure (the element focused before it opened, handed to `onClosed`), and `resumeOnCloseNow` and `onClosedNow` (the page's latest two functions, so it never calls a stale one). The dialog's open state is the `<dialog>` element's own.
- **`PanelDialog`:** `panel` (its node), `layer` (the layer handle), and `onRequestCloseNow` and `onResumeNow` (the page's latest two functions, so the key listener is registered once).

So the shells hold what the spec expected (the layer handle, the dialog's open state, the element focused before opening) and, beyond that list, only these mechanics: the DOM node refs, `live`, and refs to the page's latest handler functions. A function the page passes is not page data: the shells call it and keep none of what it returns. One return value is read: at close, `ModalDialog` hands `resumeOnClose()`'s answer (`true` or not) to `layer.close({ resume })`, as the page asks (`ModalDialog.jsx` 46). Neither shell closes itself or moves focus on close: `ModalDialog` ignores Escape and calls `onClosed` when the page unmounts it; `PanelDialog` calls `onRequestClose` on Escape and the page decides.

### `qa/style-equivalence/README.md`

No correction was needed. Checked against the tools and the tree: the file table (every file in the folder is listed); the 47 states and the note on states 30, 31 and 46; the masking kinds; the forced kinds and the four combinations; the five deny rules (`expected-ui-classes.json` has 5, with 97 `rules`); the properties `compare-computed.mjs` refuses to leave out; `leave-out.txt` "empty so far" (it has no entry); the five capture constants `check-no-secrets.mjs` reads; the v2 base paragraph. The file is unchanged.

### Departures from the frozen documents

None of the frozen documents was changed. Each departure below is recorded here, as the orchestrator asked; "orchestrator" means Claude, accepted on Kevin's instruction, on the date given, which Kevin may overrule.

| # | Departure | Where | Why | Who ruled |
|---|---|---|---|---|
| 1 | Two existing browser assertions changed, against SPEC.md's "assertions unchanged" and its Never list | `signin.spec.mjs`: the set-up finished link's exact `outerHTML` now includes `class="ui-focus-ring"`; `pending-input.spec.mjs`: the helper `drawnOverTrigger` returns the matched screen class (its expectations word for word) | each pinned a literal class string that the story's classes must change; each stays exactly as strict (spec 5's follow-up) | orchestrator, 2026-12-13 |
| 2 | The ratchet's reader test in `tests/style-tokens.test.mjs` rewritten, beyond "ratchet lines" in the Code Maps of specs 6 and 8 | build 6 (its lookups moved to a listed file; the exception case); build 8 (`focusProblemsOf` takes a list; a synthetic list; a separate empty-list test) | the lookups threw once files left the list, and again once it emptied | orchestrator, 2026-12-13 |
| 3 | `user-detail-security.spec.mjs` given the reset link panel's helper call, instead of `user-detail.spec.mjs` | spec 8 | no test in `user-detail.spec.mjs` shows the panel | orchestrator, 2026-12-13 |
| 4 | Build 10 (capture fixes: the forced combinations, the deny list, `check-no-secrets.mjs`, the `password` and `app-address` masking, `tests/style-equivalence-comparers.test.mjs`) and the v2 base, added after the spec was frozen; specs 3 to 9 compare against the v2 base | `stories/10-capture-fixes.md`; spec 10's section | spec 2's review (forced combinations, B6; no comparer test, V1) and the secrets check, which found made-up passwords and the test address in the first base | orchestrator, 2026-12-12 |
| 5 | Two guards added beyond the specs: `browser-tests/shared-classes.spec.mjs` (the helper's self-test, build 6) and `tests/shared-class-pairs.test.mjs` (build 8) | specs 6 and 8 | spec 1's matrix chose a throwaway helper test; reviews of specs 5 to 7 found that a dropped variant or kind class would fail no CI check | orchestrator, 2026-12-13 |
| 6a | `copyText` wraps `writeText(…).then(…)` in `try`/`catch`, unlike `shared-components.md` section 6's code | `src/ui/copyText.js` (build 4), with a test of a `writeText` that throws at once (`users-invite.spec.mjs`) and two no-clipboard tests (`user-detail-security.spec.mjs`, `two-step.spec.mjs`) beyond spec 4's file list | a synchronous throw went to each page's fallback before build 3; build 3 left it for the orchestrator | no ruling is recorded: build 3 left it for the orchestrator (its report, open item 1); build 4 made it and recorded it in its section |
| 6b | `shared-components.md` section 7 writes `closingDone.current?.()`; the code calls `closingDone?.()` | `TwoStepRequiredDialog.jsx` 64 (build 4) | the callers pass a function, as before build 4 | none: build 4 read the wording as the old ref's and recorded it |
| 6c | States 30 and 31 show field errors without the alert; state 46 is the accept-failed alert, not the "cannot be checked" view | spec 2's state list, against `brownfield.md` section 7 | no form shows its field errors and alert at once; the danger-outline Try again is in the accept-failed alert | none: build 2 reported it to the orchestrator for the record |
| 6d | `ui-focus-target` on elements the app never focuses: the two Activity `h2`s (build 7) and the four form `h1`s (build 5), which section 6 names | `ActivityPage.jsx`; the set-up, invitation and reset forms | section 6 list B names them; the class acts only on focus, so it is inert there (0 computed differences) | none needed: section 6 names them; build 7's session read it so for the Activity `h2`s |
| 7 | Two figures in earlier sections are wrong: spec 5's gives the dialog and panel tokens as 86 (106 by spec 7's count and this build's; its total of 1,196 is right), and spec 8's says the pairs test's table holds 77 screen classes (it holds 74) | the sections of specs 5 and 8 (not edited) | counting slips, found by spec 7 and by this build's review | none: a correction of the record, not of code |
| 8 | `Field`'s `describedBy` has one use, not the two `shared-components.md` section 1 names | `MyAccount.jsx` (`SecretField`) | the invitation's password field is not a drop-in (the same section's review A1), so it keeps its own markup | found in this build; follows from D-5 (a) |
| 9 | State 35 is reached by an empty submit of the invite panel that no existing test makes, against D-12's "each reached as the screen's existing browser file reaches it" | the capture file, state 35 (spec 2) | no browser test submits the panel empty | build 2, recorded in its state table |
| 10 | The moved declarations were deleted by throwaway scripts kept outside the repository | specs 6 and 8 | story 1.20's D-13 exception, extended to these thirteen files; each result was checked by an independent rebuild from `8edcf38` | orchestrator, 2026-12-13 |
| 11 | A `uuid` masking kind (spec 2) and the `password` and `app-address` kinds (spec 10), beyond D-12 step 2's list of examples | the capture file | the control showed server ids varying; the secrets check found secrets in the first base | within D-12 step 2's rule (values that are secrets or differ between runs); builds 2 and 10 |
| 12 | The control was made fresh from `8edcf38` and compared with the kept v2 base, not a kept control | this build | no control capture was kept | orchestrator, 2026-12-13 (this build's brief) |
| 13 | No implementation subagent; the build session ran and wrote everything | this build, against `bmad-build` step 3's dispatch | every step is a capture, comparison, plant or measurement, which the brief gives to the build session; the writing was not delegated | this build, under the brief |
| 14 | Sprint status not synced by `bmad-build` steps 3 and 5, and nothing written to `deferred-work.md` by step 4, in every build | every build | each brief forbids those files | orchestrator, in each brief |

### Each criterion (`acceptance-trace.md`)

"Shown" means a check ran on this tree, or on a tree whose difference from it cannot reach what the criterion is about, and passed. "In part" says what is missing. Nothing is "not shown".

| # | Criterion (short) | Evidence | Verdict |
|---|---|---|---|
| 1 | `components.css` defines the `ui-` classes from tokens; imported right after the token file | `src/theme/components.css` equals `class-map.md` section 1's block (`diff`, this build); the import-order case and the `components.css` assertion pass in `npm test` (`ℹ pass 1206`); every class it defines is on some element in the capture (the token table above) | shown |
| 2 | All focus styling on classes in that file (2 px ring, 4 px target, none after a click); the one exception | `FOCUS_LISTED` is empty and the focus case passes; a planted focus rule fails (this build, and specs 1, 6, 8); the deletion check above finds the exception as the only new rule; forced `focus,focus-visible` and `focus` comparisons at 0 differences (4,232 forced records) | shown |
| 3 | `src/ui/` holds the eight parts, each replacing repeated code, with only the options used | the nine files; spec 3's and 4's "copies converted" and "copies kept"; the uses and options tables above (every part has two or more uses; every option is passed) | shown |
| 4 | Shared parts carry generic mechanics only; the page owns every business rule | the boundary test passes (imports only `react`, `react-dom`, `src/ui/`, `modalLayer.js`, `BrandMark.jsx`); the review question above | shown (the boundary test cannot see what a ref holds, limit 5; the review answers it) |
| 5 | No business or page data; neither dialog closes itself; `PanelDialog` asks the page on Escape, `ModalDialog` ignores it; focus on close stays with the page | the boundary test; the review question above; D-16's Escape and focus-on-close tests (spec 4's coverage table), run in build 4 in both projects; the session-ended and two-step-required files last ran in build 6 (both projects), the invite panel's and My account's in build 8 on this tree | in part: `session-in-place.spec.mjs` and `two-step-required.spec.mjs` did not run on this tree. The dialog code and those two test files are unchanged since build 6's merge `c501945` (`git diff c501945 HEAD` on `main.jsx`, `src/account/`, `src/ui/`, `AccountMenu.jsx`, `account-menu.css`, `InvitePanel.jsx`, `SignInPage.jsx`, `src/theme/` and the two files: empty), but the pages behind them changed in builds 7 and 8. CI runs them on the pull request |
| 6 | A part is shared only where several screens repeat it, with only the options they use | `class-map.md` section 2's counts; the uses and options tables above; the one-use options (`hintAfterError`, `resumeOnClose`, `onResume`, `label`, `describedBy`) are the ones `shared-components.md` names under D-5 (a) | shown |
| 7 | Every button, field, chip, panel, notice, alert and dialog of 1.2–1.15 and the account menu uses its shared class and component; screens keep only size, placement, layout and the two colours; no class removed or renamed | `compare-dom --expect` at 0 differences (no class removed, only mapped `ui-` tokens added); the pairs test passes and its plant fails; the 28 helper calls; specs 6 and 8's independent rebuilds of the 13 stylesheets from section 4, and this build's deletion check; the listed exceptions (D-3 residuals, D-5's kept copies, D-7, D-8, D-10) | shown, with the listed exceptions. The four unseen classes are checked statically by the pairs test, not by a capture. Whether the helper calls pass on this tree is criterion 20's question |
| 8 | `site-studio/AGENTS.md` states rule 17 | its "## Shared parts" section (line 17), D-18's text (spec 1) | shown |
| 9 | The style test fails on an outline in a `:focus` or `:focus-visible` rule outside `components.css`, apart from the prototype list and the exception | planted in `project-page.css` (this build): fails naming file, line and selector; specs 1, 6 and 8 | shown |
| 10 | The `src/ui/` test fails on a foreign import, a network or storage call, a module-level mutable binding, or an unlisted state hook | spec 1's planted file (seven failures, each named); passes on the nine real files (`npm test`); its reader cases run in `npm test` | shown (planted in spec 1 only, before `src/ui/` existed) |
| 11 | A browser helper fails when a visible button, text field, select or dialog lacks its class; each converted screen's tests call it in desktop Chromium | planted here: `"button.ui-button-primary \"Sign in\" lacks ui-button"`; the self-test's eleven cases (builds 6 and 8); the 28 calls above, complete against specs 6 and 8 | shown (the calls exist and the helper fails when it should; whether each call passes on this tree is criterion 20's question: spec 8's calls ran on it, spec 6's last ran in build 6) |
| 12 | Inside the dialogs, only the listed differences; only the invite panel's trap changes what a user can do | spec 4's "deliberate differences" and coverage table; the invite panel's focus-brought-back test passed on the base and after (build 4, both projects); the DOM and accessibility comparisons at 0 in every dialog state | in part: as criterion 5, the session-ended and two-step-required dialog tests did not run on this tree |
| 13 | Every focus ring shows at the same offset for keyboard users and hides after a click | forced `focus,focus-visible` and `focus` at 0 differences in all 47 states; D-8's three listed and denied by the comparer's deny rules | in part: two elements no state shows (`setup-finished-link`; the members' standard-user area, `ProjectMembers.jsx` 491 at `8edcf38`) are checked by their class (the `outerHTML` assertion and the pairs test's focus rule) and the class's rule, not by a comparison |
| 14 | No status chip component; chips get `ui-chip` and keep their colours | no chip component in `src/ui/`; `ui-chip` on 142 elements; the computed comparison at 0 shows the colours unchanged; class-map section 4 keeps the colours on the screen rules, and specs 6 and 8 checked each file against it | shown |
| 15 | The prototype's classes, focus rule and screens untouched | `git diff --stat 8edcf38..HEAD -- site-studio/src`: no prototype file (above) | shown |
| 16 | Nothing changes apart from the approved exception; sizes stay on each screen's class | criteria 18 to 20 together; the deletion check (only moved declarations and focus rules left the screens) | in part: as criteria 19 and 20 |
| 17 | The states captured per screen, at 1280 and 390 px, in desktop Chromium | 47 states (spec 2's table and the README); coverage's list of what no state shows, each with the browser test that covers it (spec 2) | shown |
| 18 | A DOM and accessibility-tree comparison: same elements, roles, names and ARIA attributes, apart from added `ui-` classes | `compare-dom.mjs --expect`: `differences 0, errors 0`, all 47 states, both widths; the control at 0; a planted token reported | shown |
| 19 | A computed-style comparison of every element, with pseudo-elements and `::backdrop`, hover, focus-visible, disabled, busy and invalid forced | `compare-computed.mjs`: `differences 0, errors 0`, 94 state files, 4,232 forced records; the control at 0; a planted forced-hover change reported | in part: six forced-attribute selectors reach no state, so those six buttons' busy looks were checked by hand from the built CSS (specs 6 and 8), not compared; so were the five status paragraphs no state shows with text |
| 20 | The existing browser tests pass with assertions unchanged; dialog tests added; the invite panel bringing back focus | D-16's tests (spec 4); each build's browser files in both projects; two assertions changed by ruling (departure 1) | in part: the whole browser suite has not run on this tree (CI runs it on the pull request); intermittent WebKit failures were recorded in builds 4, 5 and 8 (known limits); two assertions changed, by ruling |
| 21 | The size of the built CSS and JavaScript before and after, raw and compressed | the size table above | shown |

**Open for the orchestrator.** Six criteria are shown in part: 5, 12, 13, 16, 19 and 20. Three of them (13, 16, 19) are this spec's own. No one accepted these gaps in this build; each closes, or stays open, on the orchestrator's ruling. For 5, 12, 16 and 20 what is missing is the whole browser suite on this tree, which CI runs on the pull request. For 13 and 19 it is the elements and buttons no state shows, which were checked by class and by hand.

### Known limits

1. **Looks no captured state shows**, and how each was checked instead:
   - **Busy looks of six buttons** (spec 2: six `FORCED SELECTOR` entries reach no state). The four "cannot be checked" Try again buttons (`ui-button-busy-fill`) were checked by hand from the built CSS in spec 6; Activity's Show older entries and a Settings group's Reload (`ui-button-busy-dim`) in spec 8. No browser test asserts a busy look.
   - **The five status and alert paragraphs** (`projects-form-alert`, `projects-status`, `activity-status`, `projects-admin-status`, `project-members-status`): only Settings' status line (state 41) shows a `ui-notice`. Checked by hand from the built CSS in spec 8; their classes read in the code in spec 7; the pairs test requires them.
   - **`project-page-button`** and the standard user's projects link: checked by hand in spec 8; `project-page.spec.mjs` "Load fails" runs the helper on the button.
   - **Coverage's unseen items** (`account-error`, `activity-note`, `invite-projects-note`, `project-page-button`; `setup-finished-link`, the members' standard-user area): each covered by the browser test spec 2 names, and statically by the pairs test.
   - **Activity's failed chip** (`activity-mark-failed`): no state shows it; its class read in the code (spec 7).
   - **Set-up's alert**: states 30 and 31 cannot show it with the field errors; covered by `setup.spec.mjs`'s refusal tests (spec 2).
2. **What CI does not check** (build 8's leftover note 3): focus classes on elements focused only through a ref (a heading with no `tabIndex`); anything a component renders into a container from another file; `ui-field-control` and `ui-choice` on bare inputs and selects, which only the browser helper checks, in Chromium. The capture and its comparers are not CI checks (the CI guard keeps them out).
3. **Intermittent WebKit failures**, none in a file the failing test's build changed, each reported with its count:
   - `invitation.spec.mjs:304`: once in build 4's full run; 39 further runs passed.
   - `session-in-place.spec.mjs:1816`: once in build 5 (a `page.goto` timeout); 10 of 10 re-runs passed.
   - `users-invite.spec.mjs:229`: once in build 8's first full run; 10 of 10 isolated runs passed, and it passed in the second full run.
   - `activity.spec.mjs:582`: 1 of 10 on build 8's tree (this tree), and 2 of 10 at `fe18a97`, before it; the same WebKit date-fill symptom.
   - Also recorded, as local server or socket failures before any converted code ran: build 3's `session-in-place.spec.mjs:1373` (chromium, a chunk failed to load) and `setup.spec.mjs:66` (webkit, "Could not connect to server"); build 7's first capture run (`net::ERR_NO_BUFFER_SPACE`), run again.
4. **The whole browser suite was not run locally** in any build; CI runs it on the story's pull request (Kevin's standing rule). This build ran no browser file except the capture, the control capture and the planted `expectSharedClasses` case (`signin.spec.mjs` 147, three runs: two planted, one after the revert).
5. **The comparisons run in desktop Chromium at 1280 and 390 px only** (limits 1 and 7 of `decisions.md`); WebKit is covered by the browser tests.
6. **The DOM comparison does not see event handlers** (limit 4): a behaviour change inside a shell shows only in the browser tests and in review.

### Review and the patch round

Three layers were started with `model: opus` and effort medium: Blind Hunter (B1–B12), Edge Case Hunter (E1–E3) and Verification Gap (no gap; V1–V7 under "other findings"). They reviewed the diff against this build's start, `56d4202`, and were asked to check the section's claims against the earlier sections, the tree and the kept logs. Each reported Opus 5.5. Two could not see their effort; one saw a value of 10, which names no level. Every finding has a row in the spec's Review Triage Log.

The reviewers re-derived most of the numbers on their own: the size table and its sums, the static check's 638 and 120, the deletion check's table, the 28 helper calls, the part uses, and the plant and comparer lines. They found them right.

One patch round, made by the build session (the section is its own writing):

- the pairs test holds 74 screen classes, not 77 (spec 8's figure, recorded as departure 7);
- file:line references the tools print at `8edcf38` are now marked;
- which quoted lines were kept as logs and which were read from the console;
- the 638 against 527 reconciled, and `components.css`'s minified size named;
- criterion 15's scope sentence, with the 39 changed files outside `src`;
- the open "in part" criteria listed for the orchestrator;
- departures 6a to 6d each say who ruled, or that no one did;
- the six chunks that grew, and the three assets not measured;
- the 594 more attributes compared explained;
- the comparer paths not planted here;
- `ModalDialog` reads `resumeOnClose()`'s answer;
- criterion 19 is now "in part", and 7, 11 and 14 cite what they rest on.

Rejected: V6, the scratch deletion-check script reading a wrong path as an empty file. The script is not in the repository, and the recorded run has non-zero counts for every file.

The patch changed only this section. `npm run typecheck`, `npm test` and `npm run build` were run again afterwards (below).

| Command, after the patch round | Result |
|---|---|
| `npm run typecheck` (`tsc -p tsconfig.json --noEmit`) | exit 0 |
| `npm test` | `ℹ tests 1206`, `ℹ pass 1206`, `ℹ fail 0`, `ℹ skipped 0` |
| `npm run build` | green (`✓ built in 12.39s`) |

## After the whole-story review

Made on 2026-12-13 in the worktree `story-1-21-review-fix-1-139dba`, on the branch `claude/story-1-21-review-fix-1-139dba`, cut from `story/1.21` at `4fcca31` ("Merge story 1.21 build 9: evidence").

- **Rulings:** the orchestrator's (Claude, accepted on Kevin's instruction, 2026-12-13), on the whole-story review (`bmad-code-review`, eight Opus layers). Its report is kept outside the repository (`<side-session-notes>/story-1-21-whole-review-report.md`), and the finding ids below are its ids.
- **Build spec:** `stories/11-whole-story-review-fixes.md` (`bmad-build`, one-shot route).
- **Earlier sections:** not edited. Where this section corrects one, it says so.

### Corrections and additions to the record

- **P1, departure 15.** D-17 (a) asks for one `:modal` assertion in each of the four dialog files. The check sits instead in the shared backdrop helpers (`browser-tests/backdrop-helpers.mjs`, `expectSettingsBackdrop`), so it runs at every call, in both projects. This is stricter than specified and weakens nothing. Accepted (orchestrator, 2026-12-13).
- **P2, exception 16 (ruled).** The standard user's Projects link keeps no `ui-button-busy-dim`, against `class-map.md` section 2. It is built at `AdministrationPage.jsx` 334, and `ProjectMembers.jsx` draws it inside `.project-members` through `standardOnly`. It never sets `aria-disabled`, so the class could change nothing a user sees, and adding it would change the captured DOM for no visible effect. Ruled an exception (orchestrator, 2026-12-13).
- **P3, correction to departure 1.** `pending-input.spec.mjs`'s `drawnOverTrigger` no longer compares the top layer's whole class string. It now checks only which layer is on top (the matched screen class), so an extra or missing class on that layer goes unnoticed. "Stays exactly as strict" overstated it. What the test is about is still checked. Accepted (orchestrator, 2026-12-13).
- **P4, departure 17.** `FieldError` stays in `MyAccount.jsx`, used by the profile name field. `shared-components.md` section 1 says `Field` replaces it, but D-5 (a) keeps the profile field's own markup, so the spec contradicts itself; the build followed D-5 (a). Until now this was listed only under spec 3's "copies kept".
- **D3, departure 18.** The header of `src/theme/components.css` now also names the busy dim's `opacity:.6` among the literal exceptions. So the file no longer equals `class-map.md` section 1's block byte for byte: the one comment line differs. The section is frozen and was not edited. Criterion 1's "equals section 1's block" now reads "equals it apart from the header comment's last line".
- **P5, criterion 18 is now "in part".** No captured state shows these elements, so their DOM and accessibility tree were never compared:
  - `account-error`, `activity-note`, `invite-projects-note` and `project-page-button`;
  - the five status and alert paragraphs with text: `projects-form-alert`, `projects-status`, `activity-status`, `projects-admin-status` and `project-members-status`;
  - `activity-mark-failed`;
  - the six busy buttons that spec 2's `FORCED SELECTOR` entries reach in no state.

  Only the pairs test and reading the code cover them. **Seven criteria are now in part (5, 12, 13, 16, 18, 19, 20), and 14 are shown.**

### What changed

`git diff --stat 4fcca31..HEAD -- site-studio/src` gives 4 files, 6 insertions and 6 deletions, all of them comment lines:

- `account/MyAccount.jsx` (D1): the focus comment moved from above the `load()` effect to the `useFocusOnMount()` line it describes, reworded to name that hook's layout effect.
- `admin/invitation.css` (D2): "with the same ring" now reads "with ui-focus-target's ring".
- `admin/signin.css` (D4): "4000" now reads `--layer-session`, above `--layer-dialog`.
- `theme/components.css` (D3): as above.

**The guards and tools.** Each check was planted (shown failing), then reverted (shown passing):

| Ruling | Change | Plant, then revert |
|---|---|---|
| G1 `tests/shared-class-pairs.test.mjs` | A capitalised name bound to a tag string counts as an intrinsic element: a constant, a conditional of strings, a template such as `h${level}`, or a prop defaulting to one. A component that puts the caller's class on an element is judged at its call sites, in its own file and in the files that import it. It is the "tabIndex" kind when the element has its own `tabIndex`, and the "spread" kind when the caller's props are spread onto it. A binding only partly made of tag strings is reported, and so is a name bound to a tag string and also to a component, import or parameter. Pinned: the one pass-through component (`TwoStepSetup.jsx#Heading`), and the counts of what the rule reads (by tag: SignInPage 2, AccountMenu 1, TwoStepOffer 1; by pass-through: TwoStepSetup 3, MyAccount 2) | Plant: `ui-focus-target` removed from `AccountMenu.jsx` 38 and from the `<Heading>` at `MyAccount.jsx` 529. Result: `ℹ pass 17`, `ℹ fail 1`, both named (`src/account/MyAccount.jsx:529: <Heading> with a tabIndex and class "two-step-heading" has no focus class…`, `src/AccountMenu.jsx:38: <Heading> … "signout-warning-heading" has no focus class…`). Revert: both files restored, `src` diff back to the four comments; `ℹ pass 18`, `ℹ fail 0` |
| G2 `tests/style-tokens.test.mjs`, kind 8 | Outside `components.css` and the prototype files, `outline`, `outline-*` or `all` is refused in any rule that is not a focus rule, and `all` is refused in a focus rule. No converted stylesheet holds one today, so no exception list was needed. The reader test was updated: `.x{outline:none}` and `.x:hover{outline:none}` now fail | Plant: `.signin-form .signin-button{outline:none}` appended to `admin/signin.css`. Result: `ℹ pass 52`, `ℹ fail 1`, `admin/signin.css:47: outline or all outside a focus rule, or all in one (refusal kind 8): .signin-form .signin-button`. Revert: `ℹ pass 53` |
| G3 `tests/ui-boundary.test.mjs` | Now caught: the local names react's hooks are imported or destructured under; a hook called as a member of `React` or of react's default or namespace import, written or computed; `use`, counted bare only when imported from react; `document.cookie` reached through `window`, `globalThis` or `self`, or by a computed template key. The test fails when `src/ui/` is missing or empty. Each new fixture asserts which rule fires. Deliberate evasions are out of scope, as ruled | Plants in a scratch copy (`UI_BOUNDARY_ROOT`): a file using `useState as useLocal` and `window.document.cookie` gave `ℹ fail 1`, naming `calls useState (imported as useLocal)` and `refers to document.cookie`. An empty `src/ui/` gave `ℹ fail 1`, and a missing one `ℹ fail 1` (`…does not exist…`). In the test file itself, dropping `use` from the hooks and dropping the alias map each failed one fixture. Real tree: `ℹ pass 3` |
| G4 `browser-tests/shared-classes.mjs` and its self-test `shared-classes.spec.mjs` | (a) Inputs of type submit, button, reset and image need `ui-button`, and are not asked for `ui-field-control`. (b) The helper fails when it checked nothing, and returns the count. `allowEmpty: true` opts out; it is used only in five self-test fixtures, each commented, and no real call uses it. (c) An open native dialog that is `:modal` needs `ui-dialog-backdrop` and either `-solid` or `-dim`. Any other open dialog, and `[role=dialog]`, needs `ui-panel-raised`. The stricter rule held for every kind on every screen. Four self-test cases were added and three updated to the kind rule | Plant: each rule switched off in turn, then the self-test run in chromium. (a), (b) and (c) each gave `1 failed`, `13 passed`. Revert: the file is `cmp`-equal to the saved copy; `14 passed (52.4s)` |
| G5 `qa/style-equivalence/compare-dom.mjs`, its README and the comparers' test | Without `--expect`, an added `ui-` token is a difference unless `--no-expect` is given; giving both flags exits 2. `NEVER_LEFT_OUT` now also refuses `tabindex`, `hidden`, `style`, `href`, `disabled`, `type`, `id`, `inert` and `open`. An unused leave-out line is an `ERROR`, exit 1 | Plants, run through `node --test tests/style-equivalence-comparers.test.mjs`: the no-expect rule off gave `ℹ fail 1`; the list narrowed back to three gave `ℹ fail 9`; the unused line turned back into a note gave `ℹ fail 1`. Revert: `ℹ pass 69`. On real data, see "The capture" below |
| G7 `compare-computed.mjs` | Refuses, with exit 2, an element or pseudo-element whose value list is not as long as its property list (its own `n`, else the file's `props`). Also refuses a forced file whose `recordCount` differs from the number of its `records` | Plant: each refusal switched off gave `ℹ fail 1`. Revert: `ℹ pass 69` |
| G9 `tests/style-capture-ci-guard.test.mjs` | The skip must be a real top-level `test.skip(!process.env.STYLE_CAPTURE_OUT \|\| Boolean(process.env.CI), …)` call, read with `@babel/parser`. A comment, a string, a function body or an `if` does not count. The test scans every file under `.github/` and the `scripts` of `site-studio/package.json`, and a committed fixture test covers the scan | Plant: a scratch root (`CI_GUARD_ROOT`) whose `.github/actions/cap/action.yml` and a `capture` script both name the variable. Both scan tests fail, `ℹ fail 2`. A commented-out skip fails the reader cases. Real tree: `ℹ pass 5` |
| G12 `check-no-secrets.mjs` | Two kinds added, eight in all. `recovery-code`: 16 symbols of `RECOVERY_CODE_ALPHABET` (`shared/twoStep.ts`; made by `newRecoveryCode` in `server/installation/twoStepStore.ts`), plain or as `formatRecoveryCode` shows it. `admin-code`: 24 symbols of `SETUP_CODE_ALPHABET` (`generateSetupCode` in `scripts/deploy-cloudflare.mjs`; `generateRecoveryCode` in `scripts/recover-administrator.mjs`), plain or as `groupCode` prints it. The tests build their values at run time from the alphabets, and no code value is written anywhere. Neither kind tripped on either capture, so none was narrowed | Plant: each kind replaced by a pattern that never matches gave `ℹ fail 1`. Revert: `ℹ pass 69` |
| S1 `browser-tests/style-capture.spec.mjs` | `beforeAll` refuses a `STYLE_CAPTURE_OUT` inside the repository unless git ignores all four kinds of file there. If git cannot be asked, it refuses any folder inside the repository | Plant: `STYLE_CAPTURE_OUT=capture-plant-out` (a tracked folder), test 01 only, gave `1 failed`: `…is inside the repository and git does not ignore it…Nothing was written.` Run again with git removed from `PATH`: `1 failed`, `…git could not be asked whether it ignores it…`. Both times the folder was never created |
| S3, same file | `test.use({ trace: "off" })` | No plant: it is a setting |

This change had its own review: two Opus 5.5 layers, then one patch round in G1, G3, G9 and S1. Their findings are in the build spec's Review Triage Log. Every plant above was run on the patched code. The one exception is the capture, run before S1's git-missing branch was added; a capture into a folder outside the repository never reaches that branch.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm ci` | exit 0 |
| `npm run typecheck` | exit 0, before and after the patch round |
| `npm test` | `ℹ tests 1226`, `ℹ pass 1226`, `ℹ fail 0`, `ℹ skipped 0` after the patch round (1225 before it; 1206 at `4fcca31`) |
| `npm run build` | exit 0, `✓ built in 1.06s` and `✓ built in 17.62s` |
| the 22 browser files that call `expectSharedClasses`, plus `shared-classes.spec.mjs`, by full path, `--project chromium`, `--output` to the session scratchpad | `556 passed (1.2h)`; nothing failed or was flaky. Every real call checked at least one element |

- **Not run, as the brief asked:** `webkit-iphone` and the whole suite.
- **The subagent's earlier run:** the browser subagent ran the same files before the patch round. It ended `528 passed`, `1 failed` and `13 did not run`. The failure was `invitation.spec.mjs:507`, a `page.goto` timeout before any helper call; on its own, the whole file then passed (`29 passed`).

### The capture (against the v2 base)

| Check | Result |
|---|---|
| `sha256sum -c story-1-21-base-capture-8edcf38-v2.sha256`, in the v2 folder | 376 `OK`; 376 files, 43,082,283 bytes |
| the capture of this tree, chromium, with `STYLE_CAPTURE_OUT` naming an empty scratch folder outside the repository | `42 passed (5.5m)`; 376 files, 43,124,031 bytes, the same as spec 9's. `FORCING PROVED` and `COMBINATION PROVED`; 94 `MASKED`; no masking failure (every pinned count held); the `FORCED KIND` counts equal spec 9's |
| `check-no-secrets.mjs <capture>` | `NO SECRETS 376 files, 43124031 bytes, 8 kinds checked` |
| `check-no-secrets.mjs <v2 base>` | `NO SECRETS 376 files, 43082283 bytes, 8 kinds checked` |
| `compare-computed.mjs --before <v2> --after <capture>` | `SUMMARY states 94, elements 9244, forced files 94, forced records 4232, pseudo-elements 470, properties compared 4592077, left out (built in 58332, file 0), differences 0, errors 0` (exit 0) |
| `compare-dom.mjs … --expect qa/style-equivalence/expected-ui-classes.json` | `SUMMARY states 94, elements 9244, attributes compared 19088, ui- class tokens added 2268, left out 0, differences 0, errors 0` (exit 0) |
| the same with no flag: G5 on real data | `… ui- class tokens added 0, left out 0, differences 2268, errors 0` (exit 1) |
| the same with `--no-expect` | `… ui- class tokens added 2268, … differences 0, errors 0` (exit 0) |
| `coverage.mjs` | `SUMMARY classes 91, seen 87, unseen 4; section 6 elements 33, seen 31, unseen 2`, as before |

- **Control:** the comparers subagent compared the v2 base with a throwaway copy of itself, using `--no-expect`: `… ui- class tokens added 0, … differences 0, errors 0`.
- **Clean-up:** the capture, the Playwright output and the copies were deleted afterwards.

### Deferred

Appended to `deferred-work.md` under "Deferred from: story 1.21 whole-story review (2026-12-13)":

- **From the review:** D5, G6, G4 (d), G8, G10, G11, observation 7 and observation 8.
- **From this round's own review:** the capture's screenshots on failure, and `PanelDialog`'s backdrop, which the helper does not check.

**No change, as ruled:** S4, G3's deliberate evasions, and observations 1–6 and 9–14.

## Pull request 32, round 1

CodeRabbit's first review of pull request 32, at `fc9d850`, left two minor findings. The orchestrator ruled on both on 2026-12-14; the first ruling is Claude's, accepted on Kevin's instruction, and the second is approved by Kevin. This round is `stories/12-pull-request-32-round-1.md`.

1. **`class-map.md` section 4's table renders one cell short.** Its header and separator had five columns over rows of six cells, so the last cell of every row did not render. **Fixed:** the header and separator now have six columns (`Where`, `Rule`, `Shared`, `Moves`, `Stays`, `Shared, not written by the member`), and the sentence above the table names the six. All 135 data rows already had six cells; none was changed. This is a rendering correction to a frozen document, allowed by the ruling; no declaration, selector or line reference changed.
2. **`UserDetail.jsx` line 108's alert should take `ui-focus-ring`, as `AGENTS.md` said alerts the app focuses keep the 2 px ring.** **Declined:** the alert keeps `ui-focus-target`. At the base `8edcf38` it had the wide ring, from `administration.css` 99: `.user-detail [role=alert]:focus-visible{outline:var(--focus-ring);outline-offset:var(--focus-offset-wide)}` (one selector of the list on line 99; line 98 gives the same list `:focus{outline:none}`), and `class-map.md` section 6 lists it under `ui-focus-target`. The capture comparison found 0 differences with it. What was wrong was the wording of `site-studio/AGENTS.md`'s "Focus:" bullet: it called `ui-focus-target` "the 4 px ring" (it draws the same 2 px ring 4 px out) and said alerts the app focuses keep the 2 px ring, which is true of the seven alerts `Message` draws but not of this one. That first sentence was reworded to match `components.css` and section 6; the rest of the bullet is unchanged. No application file changed, and no test pins the sentence.

**CI.** The whole browser suite passed on `fc9d850` in both projects: chromium and webkit-iphone, five shards each, in GitHub Actions run 49277899761, with the `site-studio` job and the other checks also green. This is the run that criteria 5, 12 and 20 were waiting for ("CI runs it on the pull request"); the criterion table above is left as it was written.

**This round's checks** (`site-studio/`, at the round's tree): `npm run typecheck` exited 0; `npm test` gave `tests 1226`, `pass 1226`, `fail 0`. No browser run and no capture: the round changes no file that either reads.

## Pull request 32, round 2

This round is `stories/13-pull-request-32-round-2.md`.

**The CI failure.** On pull request 32's second CI run (a documents-only commit), one test failed on webkit-iphone: `session-in-place.spec.mjs:1818`, "Story 1.21 spec 4: session-ended dialog on a page reached signed in by cookie (the sign-in form's code not yet loaded as the dialog opens) …". The error was `page.goto: Test timeout of 150000ms exceeded`, while it navigated to `/` and waited for `load`. The test had passed on the first CI run.

**The cause (proven).** The test holds the sign-in form's code (`SignInPage-*.js`) until the dialog has opened. Once the session reads as signed in, the app preloads that code (`src/main.jsx`, `preloadSignIn`): Vite's preload helper appends a `<link rel="modulepreload">` for it, then imports it. Usually the window's `load` event has fired by then. When it has not, Playwright's WebKit (the iPhone profile) counts the held request as part of the page's load. Then:
- `load` never fires, so the `goto` times out.
- The page renders no frames until the code arrives, so a click never passes Playwright's stability check.

This was shown in a scratch copy of the test, never committed and since deleted. An image added at DOMContentLoaded and delayed 4 s kept `load` pending:
- **WebKit, `goto` waiting for `load`:** 3 of 3 timed out.
- **WebKit, `waitUntil: "commit"`:** 3 of 3 failed at the next click, which waited 150 s on "visible, enabled and stable".
- **WebKit, probe:** no `requestAnimationFrame` in 3 s while the code was held (`readyState` `interactive`); frames ran once it was released.
- **Chromium:** 3 of 3 passed, with `load` firing at about 4.2 s while the code was held.

So the fix first planned, a `goto` that does not wait for `load`, cannot work. The orchestrator ruled for a test-only fix (Claude's, accepted on Kevin's instruction).

**The fix (this test only).**
- The test holds the app's session read (`GET /api/v1/session`) until the window's `load` event. A pending read does not hold `load`, so the code is always asked for, and held, after it.
- Two assertions are added as the dialog opens: the code was asked for, and none of it was asked for before `load`.
- A comment says why, and notes that the app gives up on the session read after 5 s (`STATE_TIMEOUT_MS`).
- The hold and every existing assertion are unchanged.
- No application file changed.
- No other browser test holds a script or stylesheet across a `goto`: the others abort the request, or hold it only after the page has loaded.

**Repeat counts.**

| When | Run | Result |
|---|---|---|
| Before | The test as it was, webkit-iphone, `--repeat-each` 20 then 40 | `20 passed (3.9m)`, `40 passed (4.6m)`: 0 of 60 failed |
| After | `--repeat-each 40`, webkit-iphone | `40 passed (4.5m)` |
| After | `--repeat-each 10`, chromium | `10 passed (2.2m)` |
| After | Scratch copy with `load` held open as above | `5 passed` on webkit-iphone, `2 passed` on chromium |
| After | The whole file, once on each project | `49 passed (6.2m)` on webkit-iphone, `49 passed (5.4m)` on chromium |

**Other checks.** `npm run typecheck` exited 0. `npm test` gave `tests 1226`, `pass 1226`, `fail 0`. No capture was run, nor the whole suite.

**Correction to the known limits (item 3).** The build 5 failure of this test (listed there as `session-in-place.spec.mjs:1816`, "a `page.goto` timeout") matches this cause: a `goto` that timed out waiting for `load` before the page showed anything. That run's trace was not kept, so this is very likely rather than shown. The test no longer depends on that order.

**Deferred.** The application behaviour is recorded in `_bmad-output/implementation-artifacts/deferred-work.md` for a later look: on WebKit under Playwright, a held `modulepreload` of the sign-in code that began before `load` keeps `load` from firing and stops frames. It is unshown whether a real slow network on Safari does the same. The preload is older than this story: it came in with `293c007` (story 1.6 spec 7a1), before the base `8edcf38`.
