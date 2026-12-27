---
ticket: 10
title: "Story 1.20 (theme tokens): whole-story review"
type: chore
created: 2026-12-12
status: done
---
# Story 1.20 (theme tokens): whole-story review

**What was reviewed.** `git diff 1b92e24..HEAD` in the worktree `story-1-20-whole-review-b4d34a`, cut from `story/1.20` at `95efdbe`. The diff covers 47 files, +5,511 / −345. 29 of those files are in `site-studio/`, plus `deferred-work.md` and the spec folder. The diff was reviewed against the spec folder (SPEC.md, decisions.md, token-map.md, acceptance-trace.md, evidence.md), against story 1.20 in `epics.md` (lines 837–865), and against standing rule 16 (`epics.md` line 156).

**Workflow.** `bmad-code-review` from `E:\dev\PhySecDesign\.agents\skills\bmad-code-review` (BMAD 6.12.4). I followed steps 1 to 3 and the presentation part of step 4.
- **Checkpoints:** the workflow halts at checkpoints for the user. I did not halt, because the brief fixed the target, the spec and the mode (full).
- **Size warning:** the workflow warns when a diff passes about 3,000 lines. The three context-free layers got the application, test and tool part of the diff (4,068 lines, 257 KB). The Acceptance Auditor got that part and the whole diff (6,612 lines).
- **Review only:** nothing was fixed, no status was changed and nothing was committed.

**Recommendation: ready for a pull request as it is.** Every acceptance criterion is implemented and backed by evidence, and none is violated. No finding is high or medium. Six low findings are worth fixing, and each fix is small. None of them blocks the pull request; the orchestrator can take any of them before opening it. The list is under "Fix list (optional, all low)".

## Models and effort

Five review subagents ran. I launched each with `model: opus` (Opus 5.5) and `effort: medium`. These are my launch settings: the agents did not report their own model.

| Layer | Agent type | Raw findings |
|---|---|---|
| Blind Hunter (workflow) | general-purpose | 15 |
| Edge Case Hunter (workflow) | general-purpose | 17 |
| Verification Gap (workflow) | general-purpose | 0 gaps |
| Acceptance Auditor (workflow, full mode) | general-purpose | 2 findings, 2 notes, and the criteria table |
| Whole-story probe (added by me for the brief's questions: the guard test, false zeros in the tools, the backdrop assertions, security) | general-purpose | 9 findings, 3 accepted limits |

No layer failed.

## Commands run, with their exact summary lines

All of these ran in `site-studio/` in the worktree.

| Command | Result |
|---|---|
| `npm ci` | exit 0 (only `allow-scripts` warnings) |
| `npm run typecheck` | exit 0 |
| `npm test` | `ℹ tests 1122` / `ℹ pass 1122` / `ℹ fail 0` / `ℹ skipped 0` |
| `npm run build` | exit 0, `✓ built in 13.58s` |
| `git diff --stat 1b92e24..HEAD -- .` | `29 files changed, 3051 insertions(+), 345 deletions(-)` |
| Script comparing token definitions with uses (every `var(--…)` under `src/**/*.css` against `tokens.css`) | 73 tokens defined. Used but not defined: none. Defined but not used: `--target-dense`, `--text-field`, both unused by design (token-map.md line 105, D-4, D-5). |
| `git ls-files --eol site-studio/src/theme/tokens.css`; `git cat-file -s HEAD:site-studio/src/theme/tokens.css` | `i/lf w/crlf`; `3100` |
| `grep` of the kept base capture (56 files) for the QR placeholder and for `otpauth` | The placeholder is in `12-two-step-setup-1280.json` and `-390.json`. `otpauth` appears in no file. |

The subagents also ran some things themselves.
- **Acceptance Auditor:** one Node script in the scratchpad. It rebuilt all 13 converted files from `git show 1b92e24:<file>` and `token-map.md` and compared them with HEAD: 2,078 declarations, 0 mismatches, all 340 section-5 rows applied exactly once, and all 88 "literal" rows kept.
- **Probe layer:**
  - a recount of the 16 prototype files on postcss's parser: every LISTED count matched exactly;
  - planted stylesheets against a scratch copy of the test;
  - scratch runs of `static-check.mjs` and `compare-computed.mjs`.
- **Verification Gap:** a script resolving every `var()` against `tokens.css`. Every converted declaration matched its old value.

All scratch work stayed in `C:\Users\Kevin\AppData\Local\Temp\claude\s\290079123149\scratchpad\`.

**Not run or not verified:**
- No browser test and no style capture. The backdrop and capture evidence rests on the build sessions' recorded runs.
- The static check and the comparer were not rerun on the real builds. They were run only on scratch input.
- `npm run test:server` was not run.
- Probe finding 7 (Chromium styling `::backdrop` on a dialog that is open but not modal) is inferred, not run.

## Acceptance criteria

"Run" means a recorded run in `evidence.md` (each at its spec's tree). "Reading" means it was shown by reading the diff. I confirmed criteria 2, 9 and 10 again at HEAD by reading and with my own scripts.

| # | Criterion (shortened) | Code | Evidence in `evidence.md` | Rests on |
|---|---|---|---|---|
| 1 | `tokens.css` on `:root, ::backdrop`; imported by `main.jsx` and the harness | `src/theme/tokens.css:5-93`; `src/main.jsx:6-7`; `qa/pdf-import-harness.jsx:5`; `tests/style-tokens.test.mjs` token-file and import-order cases | Spec 1: test and breakages. Spec 7: harness read under `npm run dev` | Run |
| 2 | Epic 1 sheets take tokens by role; no fallback | the 13 stylesheets; `LISTED` holds only the 16 prototype sheets | Specs 3–6: static check 0 differences and a planted wrong token each. Spec 7: final static check. Auditor rebuild at HEAD: 0 mismatches | Run |
| 3 | Five variables moved with their values | `tokens.css:86-92`; `styles.css:2` | Specs 1 and 7: `prototype variables equal 5 of 5`; spec 7 harness table | Run |
| 4 | `AGENTS.md` states rule 16 | `site-studio/AGENTS.md` "Styles" | Spec 1 file list | Reading |
| 5 | Literal, named colour or fallback refused unless listed | `style-tokens.test.mjs` reader and file cases | Spec 1 "Style test breakages" | Run |
| 6 | Listed file above its count fails | ratchet case | Spec 1: `dori.css` one above, one below, removed. The probe repeated all three | Run |
| 7 | Undefined token fails, with or without fallback | kind-3 case | Spec 1 breakages | Run |
| 8 | Session-ended and two-step backdrops keep their colour (Chromium and WebKit iPhone), plus Settings (D-12) | `session-in-place.spec.mjs`, `account.spec.mjs`, `two-step-required.spec.mjs`, `settings.spec.mjs` | Spec 3: run on the unconverted build first, then 113 passed per project with no WebKit fallback. Spec 6: 21 passed per project, with WebKit reading the same form. Spec 7: captured states 13, 14 and 22 | Run |
| 9 | No JavaScript colour converted | only the two import lines and one comment | Spec 7 diff check. I confirmed it at HEAD: 29 files, nothing in server, shared or deploy | Reading (with a stat command) |
| 10 | Every token value is one used before | `tokens.css`; token-value case | Spec 7: static check 0 and computed comparison 0 | Run |
| 11 | No spacing tokens | spacing case in the style test | Spec 1 breakage | Run |
| 12 | Static equivalence; five variables equal | `qa/style-equivalence/static-check.mjs` | Spec 7: `files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5` | Run |
| 13 | Computed-style comparison including `::backdrop`, no difference | `style-capture.spec.mjs`, `compare-computed.mjs` | Spec 7: `states 56 … differences 0, errors 0`; control 0; plant 9,515 with exit 1; base manifest 56 OK | Run |
| 14 | Built CSS size before and after, raw and compressed | `static-check.mjs` size output | Spec 7 size table (175,654 → 186,585 raw; gzip; brotli) | Run. The source-size line is the working copy, not the committed file (F-2) |

## Consistency across the seven builds

- **Map and files:** they agree everywhere (the Auditor's full rebuild).
- **One value under two tokens:** only 18 px (`--text-h3` ×4, literal on `.two-step-heading`) and 22 px (`--text-h2` on the dialog h2s, literal on the brand lines). Map rows state both splits. Colours map one-to-one by value (D-3).
- **Tokens:** none is used without being defined. The two defined and unused (`--text-field`, `--target-dense`) are by design.
- **Scope:** nothing in the diff falls outside the specs. The one rewritten assertion (`account.spec.mjs` `opaque`: the `rgb()` pattern dropped) is replaced by the exact-colour helper under D-12, as spec 3 required. Spec 7's comment-only edit to `style-tokens.test.mjs` was already ruled (build 7 review, row 12).

## Security

- **The capture:** it writes only tag-and-index element paths and computed values. It skips custom properties and records no text content, attributes or input values. The QR path's `d` is replaced by `left-out-key-derived`. The kept base capture holds the placeholder in both state 12 files, and no `otpauth` anywhere.
- **The tests and README:** they write no secret. Playwright `trace: retain-on-failure` predates this story and would keep test values from a local server on a failure. The README sends `--output` outside the repository.
- **One fragility:** see F-6.

## Findings

Severity is my triage, not the reviewers' own. Verdicts: **real**, **false**, **already ruled**, **note** (for a later story), **rejected** (real but low, unlikely in everyday use, and the fix adds guards).

### Fix list (optional, all low)

| ID | Sev | Source | File:line | What is wrong | Smallest fix |
|---|---|---|---|---|---|
| F-1 | low | Auditor | `_bmad-output/specs/spec-story-1-20-…/.memlog.md` (last entry 608f262) | SPEC "Always" says "a change to a ruling is recorded in `.memlog.md` first". Since the freeze, decisions.md gained the D-8 addendum (kind 7, after build 1) and limits 12–14, and spec 7 used an orchestrator exception for a test comment. None of these is in `.memlog.md`. | Append three dated `(decision)` lines: the D-8 kind-7 addendum, limits 12–14, and the spec 7 comment exception. |
| F-2 | low | Auditor | `evidence.md`, spec 7 size section ("`tokens.css` is 3,193 … as source") | 3,193 bytes is the Windows CRLF working copy. The committed file is 3,100 bytes (`i/lf`, confirmed). Built sizes are unaffected. | State 3,100 bytes raw and recompute the gzip and brotli figures from `git show HEAD:…`, or say that the figure is for the CRLF working copy. |
| F-3 | low | Probe 9 | `site-studio/browser-tests/style-capture.spec.mjs:183` | The QR placeholder replaces the path only when the `<svg data-testid="two-step-qr">` is its direct parent. It covers today's markup (`TwoStepSetup.jsx:101-108`). If story 1.21 wraps the path in a `<g>`, the key-derived `d` would be written to the capture without warning. | Use `element.closest('[data-testid="two-step-qr"]')`, and fail state 12 unless exactly one replacement happened. |
| F-4 | low | Probe 3 | `site-studio/tests/style-tokens.test.mjs:151-153` | `outline:2px auto -webkit-focus-ring-color`, `color:-webkit-link`, `contrast-color(…)` and an escaped `\72 ed` pass the guard. The first is a common focus-ring idiom that story 1.21's focus work could bring in. | Refuse `-webkit-`/`-moz-` identifiers ending in `color`, plus `-webkit-link` and `-webkit-text`; add `contrast-color` to `COLOUR_FUNCTION`. Escapes can wait. |
| F-5 | low | Edge Case | `site-studio/tests/style-tokens.test.mjs:168-169` | `LAYER_VALUE` refuses `z-index:auto`, `initial` and `unset`, and `SHADOW_VALUE` refuses `initial`, `unset` and `revert`, in an unlisted stylesheet. A correct new style fails as a "literal". It fails loudly, but it will confuse the next author. | Add `auto\|initial\|unset\|revert` to `LAYER_VALUE`, and `initial\|unset\|revert` to `SHADOW_VALUE`. |
| F-6 | low | Probe 5 | `site-studio/qa/style-equivalence/compare-computed.mjs:131-239` | The comparer never checks completeness. Proved: one empty state on both sides gives `properties compared 0, differences 0`, exit 0, and `--before a --after a` exits 0. A serial capture that stops at the same state on both sides compares as green. The recorded runs show 56 states and 5,250 elements, so the story's evidence is not affected. **What is new against limit 14:** limit 14 rules that there is no automated test; this is a missing refusal in the tool itself, which story 1.21 reuses (D-15). | Refuse unless both folders hold the same 56 state names, each with `elements.length > 0`; refuse identical real paths. |

### Notes for a later story (real, not this story's to fix)

- **N-1 (probe 1, 2; Blind Hunter):** guard blind spots. It misses:
  - colours inside a quoted `data:` URI or a base64 `data:` URI;
  - `.pcss` files;
  - stylesheets outside `src/` pulled in by `@import` or from a `.jsx`;
  - a `--x:{}` block value (probe 4; any `var(--x)` still fails).

  None of these occurs in the tree. Story 1.21 is the natural owner, because it adds shared stylesheets.
- **N-2 (Blind Hunter, Edge Case):** the import-order case checks only entries that import `styles.css`. Today only `main.jsx` and the harness render the app, and both are covered (Verification Gap). A future entry that imports a page stylesheet without `styles.css` would pass. Story 1.21.
- **N-3 (Blind Hunter, Edge Case, probe 8):** `NEVER_LEFT_OUT` misses `fill`, `stroke`, `caret-color`, `text-decoration-color`, `text-shadow`, `background-image` and others. `leave-out.txt` has no entries, so nothing is excused today. Story 1.21, when it extends the tools (D-15).
- **N-4 (Blind Hunter):**
  - The comparer ignores the viewport stored in each file, and nothing records the browser version or commit.
  - The static check normalises only `rgb`/`hsl` and keys custom properties by name alone, so scoped or `@media` token overrides would be refused.

  This matters for story 3.4 or a theme, not now.
- **N-5 (probe 6):** the capture writes into an output folder that is not emptied, so a failed run could leave stale files. The README already asks for an emptied folder per run. Fold this into N-3 or F-6.
- **N-6 (probe 7):** the backdrop assertions do not check `:modal`. The three dialogs fall back to `setAttribute('open','')` if `showModal()` throws (`main.jsx:251`, `TwoStepRequiredDialog.jsx:67`, `SettingsPage.jsx:683`). This cannot happen in the two tested engines, and the session-ended test also asserts that the dialog covers the page and the page behind is inert. Adding `expect(element.matches(":modal")).toBe(true)` costs one line. Story 1.21, which owns the shared backdrop helper.
- **N-7 (Blind Hunter):** no exact-colour assertion for `--color-backdrop` (`#17231f66`: My account, the invitation panel). Criterion 8 names only the two opaque backdrops. The computed capture covers these states. Story 3.4.
- **N-8 (Auditor):** in the capture, Tab is pressed at 1280 px only, and the focus carries over to 390 px. This is recorded in the evidence as the build's reading.

### Already ruled (no new reason)

- **Blind Hunter:** the backdrop helper copied into four files. Ruled: shared helper in story 1.21.
- **Blind Hunter:** the 44 px and 16 px literals on fields and buttons. Ruled: D-4, D-5. The Auditor confirmed every one matches a "literal" map row.
- **Blind Hunter:** the style test enforces colours, shadows and layers but not radii, sizes or targets, and does not scan JavaScript. Ruled: D-10, D-11; nothing in CI checks the token choice.
- **Blind Hunter:** the Settings WebKit fallback (`read.backdrop === read.element`) could hide a backdrop that turned white in WebKit. Ruled: D-12, review A7. The new angle is that spec 6 found WebKit reads the exact value, so this branch is now dead and could become a hard assertion. It is not a defect; it is worth considering with the shared helper in story 1.21.
- **Probe:** the built-in `width`/`height` leave-out. Accepted in D-11. The static check catches a wrong target token there (the probe proved it).

### False

- **Edge Case:** the WebKit alpha form for `#17312665` might differ from Chromium's. Spec 6 recorded that WebKit reads `rgba(23, 49, 38, 0.396)`, the same form, with no fallback taken.
- **Blind Hunter:** the padding test can reject a correct read at narrow widths. The opaque dialogs keep a padding of 16 px at 390 px (`signin.css:50`, `twoStepRequired.css:19`), and `::backdrop` has none, so the read still differs. Spec 3 also recorded no fallback in WebKit iPhone.
- **Blind Hunter:** the WebKit annotation text says more than the code checks. The wording ("empty or equal to the element's own style") describes why the read is `""`: the reader returns `""` when the padding equals the element's.
- **Edge Case:** colour literals in the harness's inline `<style>` are not scanned. They are out of scope: SPEC "Never" excludes the harness's inline style.

### Rejected (low, unlikely in everyday use, and the fix adds guards)

- Edge Case: a pending stylesheet request that never settles.
- Edge Case: a stylesheet fails between the last check and `writeFile`.
- Edge Case: `ensureSecondData` caches a rejected promise.
- Edge Case: the comparer and the static check give stack traces instead of exit 2 on bad arguments or unreadable JSON. The exit is still non-zero.
- Edge Case: the static check's handling of backslash escapes and nested at-rules. The built CSS has neither, and it would fail loudly.
- Blind Hunter and Edge Case: a duplicate leave-out entry is overwritten silently. The file has no entries.
- Edge Case: a built-in property named in `leave-out.txt` gives a misleading note.
- Blind Hunter: `127.0.0.1` is hard-coded in the capture. It matches the Playwright config.
- Blind Hunter: an error in test 21's clean-up could mask the first error.

## State at the end

`git status --short` in the worktree is empty, and nothing was committed. No file in the repository was changed. `npm ci` wrote only to the ignored `node_modules`, and `npm run build` wrote only to the ignored `dist`.
