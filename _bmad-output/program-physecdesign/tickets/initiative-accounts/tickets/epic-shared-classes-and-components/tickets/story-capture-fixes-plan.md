---
ticket: 10
title: "Story 1.21, spec 10: Capture fixes and a new base"
type: 'chore'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_revision: 'd45198394af2fa3634b68c7f4cd7a3c081edd203'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/tickets/story-capture-tools-and-the-base-plan.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
  - '{project-root}/site-studio/qa/style-equivalence/README.md'
---

> Follows spec 2's leftover notes B6, V1, B11 and note 5, each ruled "fix now, before any markup change" by the orchestrator (Claude, accepted on Kevin's instruction, 2026-12-12). Runs after spec 2 and before spec 3; numbered 10 so specs 1 to 9 keep their numbers. **Written by the build session from the orchestrator's brief, which is its approval; ready for `bmad-build`.**
>
> The comparisons' base stays `8edcf38`; this spec captures it again (v2), because the new forced records change every forced file.
>
> Changes no application file, no other browser test, `playwright.config.mjs`, server or deploy code, or dependency. No secret is written anywhere: fixtures build placeholder strings at run time. Code-writing subagent: Sonnet 5.5; reviewers Opus 5.5 at medium effort.

## Intent

**Problem:** Spec 2's capture cannot see an invalid field that has focus, or a disabled or busy button under hover or focus, where story 1.21's rule moves could change the cascade; the comparers' verdicts have no committed test; `--expect` lets the listed exceptions gain shared classes; and the no-secrets search is done by hand.

**Approach:** Add the four forced combinations, a committed comparer test, a deny list for `--expect`, and a no-secrets script; then capture `8edcf38` again as the v2 base that every later spec compares against.

## Boundaries & Constraints

**Always:**
- **Forced combinations** (`style-capture.spec.mjs`, `captureForced`), on the targets FORCED_ATTRIBUTES already selects, with the attribute set as today and, while it is set:
  - `aria-invalid`, when the target is a focus target: forced `['focus','focus-visible']`, read as `attr:aria-invalid+focus,focus-visible`; then forced `['focus']`, read as `attr:aria-invalid+focus`;
  - `disabled`, when the target is a hover target: forced `['hover']`, read as `attr:disabled+hover`;
  - `aria-disabled`, when the target is a focus target: forced `['focus','focus-visible']`, read as `attr:aria-disabled+focus,focus-visible` (after today's `+hover` record).
  - Each forced state is cleared before the next read, and the attribute is restored in the existing `finally`. No other target, attribute or state is added. The comment above `captureForced` and the README name the new records.
- **Combination proof**: at state 02, width 1280, the sign-in email input (`.signin-field input`, the first). Its `attr:aria-invalid+focus,focus-visible` record's `d` must differ from its `attr:aria-invalid` record's `d` and from its `focus,focus-visible` record's `d`, each in at least one property. The check lives beside `proveForcing`. On success it logs `COMBINATION PROVED on 02-sign-in: …`, naming the differing properties (names only). On failure it stops the run, as `proveForcing` does.
- **`tests/style-equivalence-comparers.test.mjs`** (new, `node:test`, picked up by `npm test`):
  - builds each fixture folder in `mkdtemp(os.tmpdir())`, removed in `after`;
  - runs `compare-computed.mjs` and `compare-dom.mjs` with `spawnSync(process.execPath, …)`, and asserts the exit code and a key output line;
  - cases: identical folders (0 on both); one computed property changed (1, `DIFF`); one forced record's value changed (1, `[forced hover]`); a `ui-` class added (0); an unexpected `ui-` token under `--expect` (1); a class removed (1); a non-`ui-` class added (1); an attribute changed (1); an element moved (1, `ERROR … first differing path`); the aria file changed (1); a `.forced.json` without its `.json` on both sides (2, `REFUSED`); leave-out lines for `color` (computed) and for each of `class`, `role`, `aria-label` (DOM) (2); the same folder twice and an empty folder, for each comparer (2);
  - the deny cases below, and the no-secrets cases below;
  - fixtures are minimal files in the formats the comparers read (read each comparer to its end for the fields it needs).
- **Deny list** (`expected-ui-classes.json` gains a top-level `deny` array; `compare-dom.mjs --expect` applies it):
  - A deny rule has `why` (a reason naming its decision) and matchers. `tag`, `classes` and `not` work as in the allow rules. `attrs` is an object of attribute name to exact value. `inside` and `notInside` are a screen class on the element itself or any ancestor (inclusive, unlike the allow rules' `within`). A rule needs at least one of `tag`, `classes`, `attrs` or `inside`.
  - A rule also has exactly one of: `tokens`, a list of `ui-` tokens denied; or `only`, a list of `ui-` tokens that are the only ones allowed (`[]` denies all).
  - An added `ui-` token that a matching deny rule refuses is reported as `DIFF … class: ui- token denied for this element (<token>; <why>)`, even when an allow rule gives it. `readExpect` refuses a malformed deny rule (exit 2).
  - The rules (`class-map.md` sections 5 to 7, D-8, D-10):
    1. D-8: `a` inside `user-detail-projects`: tokens `ui-focus-ring`, `ui-focus-target`;
    2. D-8: `input` inside `project-members-roles`: only `ui-choice`;
    3. D-8: `p` with `attrs` `{"data-testid":"reset-done"}`: tokens `ui-focus-ring`, `ui-focus-target`;
    4. D-10: inside `settings-dialog`: tokens `ui-dialog`, `ui-dialog-backdrop`, `ui-dialog-backdrop-dim`, `ui-dialog-backdrop-solid` (its buttons still gain `ui-button` and their variants);
    5. Prototype screens: inside `app`, `notInside` `account-menu`: only `[]`.
  - The `_about` text says what `deny` is.
  - The test shows each of the five refusing on a fixture element, using the real `expected-ui-classes.json`. It also shows: the radio gaining `ui-choice` (0); a Settings dialog button gaining `ui-button ui-button-primary` (0); the account trigger inside `.app .account-menu` gaining `ui-button` (0); and a fixture expect file whose allow rule gives `ui-dialog` to every `dialog` while rule 4 denies it (1).
- **`qa/style-equivalence/check-no-secrets.mjs <folder> [--capture-file <path>]`** (new; Node modules only):
  - It reads every file under the folder, recursively.
  - It fails (exit 1) on any of these kinds, printing `SECRET <relative file> | <kind>` once per file and kind, never the value, then a count:
    - `otpauth`: `otpauth:`, any case;
    - `base32`: 16 or more of `[A-Z2-7]` in a row, or four or more groups of four separated by one space or hyphen;
    - `app-address`: `http(s)://` followed by `127.0.0.1`, `localhost` or `[::1]`;
    - `link-fragment`: `/invite` or `/reset`, an optional `/`, then `#` and one or more characters other than whitespace, a quote or `]`;
    - `uuid`: the 8-4-4-4-12 hex form, any case;
    - `made-up-secret`: any string constant of the capture file whose name contains `PASSWORD` or is `MADE_UP_RECOVERY_CODE`.
  - It reads those constants from `browser-tests/style-capture.spec.mjs`, or from `--capture-file`, with a regular expression; it never imports the file. If it finds none, or fewer than the five today's file has, it exits 2.
  - On a clean folder it exits 0 with one line: `NO SECRETS <files> files, <bytes> bytes, 6 kinds checked`. A missing, empty or unreadable folder, or a bad command line, exits 2.
  - The test covers each kind failing, a clean folder passing, and the output never holding the planted value. Every planted value and the fixture capture file are built at run time from pieces (for example `'otp' + 'auth:'`, or a repeat of `'ABCD'`), so no committed line holds a real-looking secret.
- **README**: describe the combinations, the deny list, the script (run it on every capture before copying it anywhere), the new test, and the v2 base.
- **`compare-computed.mjs`**: comment only (its header lists the forced-state names), unless the new records need code; `leave-out.txt` comments only.

**The new base (build session):** build `8edcf38` in a temporary worktree outside the repository and copy in the final capture file (`cmp` equal). Capture twice into empty absolute folders, with Playwright output in a scratch folder outside the repository and `STYLE_CAPTURE_OUT` set for that command only. Both comparers must give 0 differences with no new leave-out entry; a refused property that varies is fixed, never excused. Then run `check-no-secrets.mjs` on the base. Copy it to `…\local_f1ffae76-…\story-1-21-base-capture-8edcf38-v2\`, with `story-1-21-base-capture-8edcf38-v2.sha256` beside it (`*.json *.yml`), checked by count, bytes and `sha256sum -c`. Leave the first base and its manifest untouched, and remove the temporary worktree. Capture this tree once and compare it with v2: 0 differences on both comparers. `evidence.md` gets a "Spec 10" section naming v2 as the base for specs 3 to 9; the Spec 1 and Spec 2 sections are unchanged. Specs 3 to 9 and `SPEC.md` name the base only as "the kept base" or `8edcf38`, never by path (searched), so no path line changes.

**Ask First:** a refused property varying in the control; Chromium refusing a combination; a fix that needs an application or server change. Finish what does not depend on it.

**Never:** change an application file, another browser test, `playwright.config.mjs`, server or deploy code, or a dependency; commit a real-looking secret; print a found value; write a capture into a tracked folder; touch `deferred-work.md`, `sprint-status.yaml` or planning documents.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Base captured twice with the combinations | both comparers 0 differences; 376 files each; `COMBINATION PROVED` and `FORCING PROVED` logged |
| An element with a denied token (each of the five rules) | `compare-dom --expect` DIFF naming the rule's `why`, exit 1 |
| Denied by a deny rule but allowed by an allow rule | still DIFF |
| A malformed deny rule | REFUSED, exit 2 |
| `check-no-secrets` on the v2 base | exit 0, one summary line |
| A folder holding one planted value of each kind | exit 1, one `SECRET` line per kind, no value printed |

## Code Map

- `browser-tests/style-capture.spec.mjs`: `captureForced` (740–796), `proveForcing` (804–817), the call at 877, and FORCED_ATTRIBUTES (540–618), unchanged. The made-up constants are at 64–65 and 85–87.
- `qa/style-equivalence/compare-dom.mjs`: `readExpect` (100–121), `allowedTokens` (228–245) and `compareClasses` (248–266) take the deny rules.
- `qa/style-equivalence/expected-ui-classes.json`: `_about`, `rules`, `coverage`; this spec adds `deny`.
- `qa/style-equivalence/compare-computed.mjs`: header comment (lines 11–17).
- `qa/style-equivalence/check-no-secrets.mjs` (new). `tests/style-equivalence-comparers.test.mjs` (new; `scripts/run-unit-tests.mjs` runs every `tests/*.test.mjs`).
- `qa/style-equivalence/README.md`; `leave-out.txt` (comments).
- In this spec folder: `stories.yaml` (id 10), `evidence.md` (Spec 10), `.memlog.md`, this file.
- Base facts: state 07 is the only prototype screen (root `div.app`, the account menu at `header > div.account-menu`); D-8's elements are at state 17 `…/ul/li/a` inside `div.user-detail-projects`, at state 20 the radios inside `fieldset.project-members-roles`, and at state 47 `p.invitation-lead[data-testid=reset-done]`; the Settings dialog is at state 22 `dialog.settings-dialog`.

## Tasks & Acceptance

1. [x] Forced combinations and their proof. Acceptance: `COMBINATION PROVED` on the base, and the new record counts recorded.
2. [x] The deny list and `--expect`. Acceptance: the five rules each refuse, and the allowed tokens pass (in the test).
3. [x] `check-no-secrets.mjs`. Acceptance: every kind is caught without its value printed; the v2 base passes.
4. [x] `tests/style-equivalence-comparers.test.mjs`. Acceptance: every case above, in `npm test`.
5. [x] README; the v2 base and control; this tree against v2; evidence. Acceptance: 0 differences everywhere.

## Verification

- `npm run typecheck`, `npm test` (count recorded), `npm run build`.
- The capture twice on `8edcf38` and once on this tree, and nothing else: no other browser file, not the whole browser suite.

## Done looks like

The four fixes in place and tested; the v2 base kept, with a passing manifest and a passing no-secrets run; this tree at 0 differences against it; one commit; nothing pushed.

## Review Triage Log

Review of 2026-12-12: three layers on `opus` at medium effort (Blind Hunter B1–B12, Edge Case Hunter E1–E9, Verification Gap V1–V4), over the diff of this spec against `d451983`, plus one finding of the build session's own (S1) from the trial capture of the base. One patch round. Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| S1 | The capture writes typed passwords (`value` of `input[type=password]`) and Settings' absolute test-server address into `.dom.json` and `.aria.yml` | high | The trial base capture: `check-no-secrets.mjs` exit 1, 24 files (made-up passwords in states 33, 34, 46; address in 21, 22, 41); short typed passwords also in 31, 32, 41. Build 2's hand search missed both, so the first kept base holds them too | patch (two masking kinds, `password` and `app-address`, counts pinned) |
| B1, E9, V3 | `evidence.md` Spec 10, `.memlog.md` and the ticked tasks are missing; README states v2 as done | false | Written by the build session after the base is captured (task 5); present in the commit | rejected (order of the workflow) |
| B2 | README's v2 paragraph is in the past tense before the base exists | false | True by the commit, checked then | rejected |
| B3 | Code Map line numbers stale after the change | low | True, but the fix edits this build's spec | rejected (spec edit) |
| B4, E8, V2 | Only `aria-invalid+focus,focus-visible` is proved; a combination branch that never runs would go unseen | medium | Trial base: every new kind written (180, 180, 16, 172 records) and each differs from its single-condition records (`attr:disabled+hover` from `attr:disabled` on 16 of 16; `attr:aria-disabled+focus,focus-visible` from `attr:aria-disabled` on 172 of 172). Nothing would fail if a branch stopped running | patch (per-kind tally in `afterAll`, fails on 0) |
| B5, E1 | Deny rule `tag: ""` passes and matches every element | low | `denyProblems` checks only the type; `matchingDeny` tests `rule.tag &&` | patch |
| B6, E2 | Deny `attrs` naming `class` never matches | low | DOM `class` is an array; `!==` against a string | patch |
| E3 | Deny `classes`/`not` holding `""` or a `ui-` name never matches | low | `own` holds screen classes only | patch |
| B7 | Deny tests miss `notInside` on the element itself and an `attrs` mismatch | low | No such case in the test | patch (two cases) |
| B8 | The shipped-`why` test checks length only | low | Each rule's own test checks its `why` prefix | rejected (low) |
| B9 | No near-miss cases for the secrets script | medium | Only one clean fixture; the patterns' edges are untested | patch |
| V1 | No planted `https://`, `/reset#`, `/reset/#` | medium | `PLANTED` holds only `http://` and `/invite#` | patch |
| E5 | A made-up value with a quote can appear escaped and be missed | low | Two constants hold an apostrophe; YAML single-quoting doubles it | patch (escaped forms matched) |
| B10, E4 | The constants' regex misses `let`/`var`, template literals, split lines; the minimum of five does not track the file | low | Today's file declares all five as `const "…";` | rejected (low, adds complexity) |
| B11 | The six kinds do not cover the map key, `key-last4` or the QR path | low | Those are found by the capture's residue check, which the README does not say | patch (README sentence) |
| B12, V4 | `--capture-file` error paths and the `deny`-not-array message untested | low | Exit codes are asserted; messages not | rejected (low) |
| E6 | A symlinked folder gives exit 2 | low | Captures hold no links | rejected (low) |
| E7 | `aria-disabled` with forced `focus` alone is not recorded | low | The orchestrator's ruling names `focus`+`focus-visible` only for `aria-disabled` | rejected (outside the ruling; noted for the orchestrator) |
