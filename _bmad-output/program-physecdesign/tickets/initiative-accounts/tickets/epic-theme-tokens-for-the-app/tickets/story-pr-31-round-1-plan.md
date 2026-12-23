---
ticket: 9
title: "Story 1.20, spec 9: pull request 31, round 1"
type: 'bugfix'
created: '2026-12-12'
status: 'done'
route: 'oneshot'
baseline_revision: 'ba62440bc3275025a587d3233917fcf0f62291e5'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Codacy and CodeRabbit reviewed pull request 31 (story 1.20 into `develop`) and left ten minor or medium findings. The product owner approved fixing seven in one commit, ruling on one (finding 8), and deferring two; the orchestrator's brief fixes each verdict.

**Approach:** Apply each fix as the brief states it, record the ruling and the deferrals, and show each tool fix working by a scratch run or a test.

- **1** `evidence.md` (spec 2's follow-up, line 123): the QR-artefact note applies to local runs only: CI (`.github/workflows/test.yml`) never sets `STYLE_CAPTURE_OUT`, so the capture is skipped there and the failure upload holds nothing from state 12.
- **2** `qa/style-equivalence/compare-computed.mjs` `NEVER_LEFT_OUT`: also refuse `fill`, `stroke`, `caret-color`, `text-decoration-color`, `text-emphasis-color`, `accent-color`, `flood-color`, `lighting-color`, `stop-color`, `text-shadow`, `background-image`, `border-image-source`, `-webkit-text-fill-color`, `-webkit-text-stroke-color`; `letter-spacing` stays allowed. README lists the protected set.
- **3** README: copy each build's CSS into an empty folder, base and after, every time.
- **4** README: the PowerShell capture command does not leave `STYLE_CAPTURE_OUT` set in the session, and stays pasteable.
- **5** `static-check.mjs` `normaliseSelector`: spaces and separators normalised only outside quoted strings.
- **6** `static-check.mjs` `resolveValue`: no `var()` resolved inside a quoted string.
- **7** `tests/style-tokens.test.mjs` `importStatements`: an `import` line inside a string or template literal is not a statement; regression case beside the comment fixtures.
- **8 (ruling, Claude, accepted on Kevin's instruction, 2026-12-12)** D-18 (a) governs over D-8 (a) for custom properties: kind 4 applies to listed files too; the reader test asserts the refusal. Listed files stay exempt from kinds 5 and 6. Dated line in `.memlog.md`, addendum under D-8 in `decisions.md`.
- **Deferred:** `deferred-work.md`: Codacy's on-accent text token (`signin.css` 28) extends the existing story 3.4 entry; the static check not comparing `@layer` statement positions goes to story 1.21.

## Boundaries & Constraints

**Always:** scratch proofs outside the repository; the real static check `1b92e24` against this tree stays `differences 0, errors 0, prototype variables equal 5 of 5`, `entries compared 7558`; `compare-computed.mjs` on the kept base capture against a copy of itself gives 0 differences; one commit.

**Never:** change a stylesheet, `tokens.css`, the token map, markup, a browser test or any `LISTED` count; run the browser suite or the capture; push, comment on GitHub, change Jira.

</frozen-after-approval>

## Implementation Notes

- **Who did what.** Fixes 2, 4 to 7, the code half of 8 and the README were written by an implementation subagent on Sonnet 5.5 (`model: sonnet`, the product owner's instruction; it reported Sonnet 5.5 and ran every command in the foreground). Fix 1, the D-8 addendum, the `.memlog.md` lines, the deferred entries, `evidence.md`, the review's patch round and every check recorded in `evidence.md` were done by the build session (Opus 5.5, medium effort).
- **Fix 2.** `/(^|-)color$/` replaces the separate colour entries and covers every property whose name is or ends in `color` (`caret-color`, `-webkit-text-fill-color`, `column-rule-color` …). `fill-opacity` and `stroke-opacity` are refused with `fill` and `stroke`.
- **Fix 5.** `normaliseSelector` reuses `splitOpaque`, so quoted strings stay as written. **Fix 6.** `resolveValue` copies a quoted string whole when it comes before the next `var(`; a string inside a `var()` fallback is still handled by `matchingParen` as before.
- **Fix 7.** Template literals, and strings that span a line break, are blanked (newlines kept). Nested templates and regular-expression literals with quotes are not handled (review finding 5, rejected below).
- **Surprise.** The worktree had no `node_modules`. The subagent briefly linked the main checkout's folder for its checks and removed the link; the build session then ran `npm ci` in the worktree (gitignored) for its own checks.
- **Not done.** `story_key` left unset and the sprint status not synced: this is a review-fix round, and the orchestrator owns the story's status. `stories.yaml` gets no entry for id 9 (as for spec 8).

## Review Triage Log

Review step: one Blind Hunter subagent, started on Opus 5.5 (`model: opus`) at medium effort; it reported Opus 5.5. Floor 6 (31.2 kB); 7 findings; 1 patch round.

1. No record of the round's checks: spec still in progress, no `evidence.md` section. **false at review time.** Written after the review, as planned (`evidence.md`, "Pull request 31, round 1").
2. `decisions.md` D-8 still says listed files are "exempt from 4 to 6" above the new addendum. **low, not patched.** The brief limits `decisions.md` to the addendum, which sits directly under that sentence and says it governs. Left to the orchestrator.
3. The refusal list misses colour-bearing `filter`, `backdrop-filter`, `mask-image`, `-webkit-mask-image`, `list-style-image`, `color-scheme`, `stop-opacity`, `flood-opacity`, and the docstring says "border" while only colour and radius were refused. **low, patched:** all added, plus `border-*-width` and `border-*-style`; README and docstring updated; shown by scratch runs.
4. Kind 4 for listed files is tested only through `refusals()`, not the suite's `failuresOf()`, and kind 7's exemption is not asserted. **low, patched:** assertions through `failuresOf()` for a listed and an unlisted file, and `var(--teal)` in a listed file gives no refusal.
5. Fix 7's line-continued string has no case; nested templates and regex literals with quotes confuse the scanner. **low.** Continued-string case **patched** (a single-quoted string, so by reading the case fails without the fix; the planted revert stopped at the template case before it). Nested templates and regex literals **rejected**: a full JavaScript tokenizer for an import-order check; no entry file uses either near an import.
6. `resolveValue`'s quote skip is a third scanner and would misread a quote inside an unquoted `url()` or an escaped quote outside a string. **low, rejected.** A quote in an unquoted `url()` is a bad URL in CSS and an escaped quote outside a string does not occur in a minified build; reusing `splitOpaque` would split a string out of a `var()` fallback and break `matchingParen`. The real check is unchanged at 7,558 entries.
7. The CI claim of fix 1 rests on the workflow never setting `STYLE_CAPTURE_OUT`, with no guard. **low, deferred** to story 1.21 in `deferred-work.md`.
