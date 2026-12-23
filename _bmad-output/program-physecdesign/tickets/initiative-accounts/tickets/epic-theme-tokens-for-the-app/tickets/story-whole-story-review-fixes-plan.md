---
ticket: 8
title: "Story 1.20, spec 8: whole-story review fixes"
type: 'bugfix'
created: '2026-12-12'
status: 'done'
route: 'oneshot'
baseline_revision: '95efdbe7076a16d3a75ae98e7fd022c05d019693'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The whole-story review of story 1.20 found every criterion met and six low findings (F-1 to F-6) plus eight notes for later stories (N-1 to N-8). The product owner approved fixing all six in one commit before the pull request.

**Approach:** Apply each finding's smallest fix as the review report gives it, record the notes in `deferred-work.md`, and show each code fix working by a test or a recorded run.

- **F-1** `.memlog.md`: three dated `(decision)` lines for rulings made after the freeze (D-8's kind-7 addendum after build 1; limits 12 to 14; the orchestrator's exception that let spec 7 reword a comment in `style-tokens.test.mjs`), plus one line for this fix round.
- **F-2** `evidence.md`, spec 7 size section: the token file's source size from the committed file (`git show HEAD:site-studio/src/theme/tokens.css`): 3,100 raw, 1,224 gzip (level 9), 1,033 brotli; the earlier 3,193 / 1,235 / 1,042 was the CRLF working copy.
- **F-3** `browser-tests/style-capture.spec.mjs`: find the QR with `element.closest('[data-testid="two-step-qr"]')` and fail state 12 unless exactly one path's `d` was replaced by the placeholder.
- **F-4** `tests/style-tokens.test.mjs`: refuse `-webkit-`/`-moz-` identifiers ending in `color`, `-webkit-link` and `-webkit-text` as colour names; `contrast-color(` is a colour function. Escaped identifiers are left for later.
- **F-5** the same file: `z-index` also accepts `auto`, `initial`, `unset`, `revert`; shadows also accept `initial`, `unset`, `revert`.
- **F-6** `qa/style-equivalence/compare-computed.mjs`: exit 2 with a clear message unless both folders hold the same non-empty set of state file names, each with at least one element; exit 2 when `--before` and `--after` are the same real path; print the state count. The state list lives in the capture, not the comparer, so 56 is not hard-coded. README updated.

## Boundaries & Constraints

**Always:** F-4 and F-5 get new planted cases in `style-tokens.test.mjs`; F-6 refusals shown on scratch folders outside the repository plus a normal 0-difference comparison; F-3 shown by one capture run (output outside the repository) with the placeholder in both state-12 files and 0 differences against the kept base capture.

**Never:** change a stylesheet, `tokens.css`, the token map, markup, another browser test, any `LISTED` count, or anything the review marked already ruled, false or rejected; create Jira items; push.

</frozen-after-approval>

## Implementation Notes

- **Who did what.** F-3 to F-6 and the README were written by an implementation subagent on Sonnet 5.5 (`model: sonnet`, the product owner's instruction), which ran typecheck, the unit tests and its own scratch smoke runs of the comparer. F-1, F-2, the nine `deferred-work.md` entries, `evidence.md` and the review's patch round were done by the build session (Opus 5.5, medium effort), which also ran every check recorded in `evidence.md`.
- **F-3.** `collectStyles` returns `keyDerivedReplaced`; `capture()` asserts it is 1 for `12-two-step-setup` at both widths. The count is not written to the capture file, so captures stay comparable with the kept base.
- **F-4.** `VENDOR_COLOURS` joins `COLOUR_NAME`, so it is scanned only where names are (not in `NAME_VALUED` properties). No stylesheet under `src/` uses any of the new identifiers, so no `LISTED` count moved.
- **F-5.** Beyond the brief's keywords, the patch round added `inherit` for `z-index` and `revert-layer` for both, so every CSS-wide keyword is accepted (review finding 4).
- **F-6.** `checkFolders()` runs before any comparison; the old in-loop "missing from" error and the "no state file in either folder" error became unreachable and were removed. `realpathSync.native` is used so a different letter case on Windows is the same folder.
- **Not done.** The sprint status was not synced: `story_key` is left unset, because this fix spec is not the story's spec and the orchestrator owns the story's status. `stories.yaml` has no entry for id 8; this spec is a review-fix round outside the planned breakdown.
- **Capture attempts: 2.** The first stopped at state 19 on `net::ERR_TOO_MANY_RETRIES`, a load failure; the second passed.

## Review Triage Log

Review step: one Blind Hunter subagent, started on Opus 5.5 (`model: opus`) at medium effort; it reported Opus 5.5. It returned 10 findings, and there was 1 patch round.

1. The README's capture section still says "that one element only" and does not mention the state 12 count. **low, patched:** README updated.
2. The README's exit-code line and the comparer's header comment do not list exit 2 for refused folders. **low, patched.**
3. F-4 misses vendor colour keywords that do not end in `color` (`-webkit-activelink`, `-moz-hyperlinktext`, `-moz-field`, …, `-apple-system-*`), and the test case `-webkit-activelink-color` is not a real keyword. **low.** The test case was patched (now `border-color:-webkit-focus-ring-color`). The keyword gap is deferred: N-1 in `deferred-work.md` now names it. Listing every engine-internal keyword is beyond the review's smallest fix.
4. `z-index: inherit` is still refused, and neither pattern accepts `revert-layer`. **low, patched:** both added, with tests.
5. No test shows that a vendor name is still allowed where a property takes names. **low, patched:** `transition` and `transition-property` cases added.
6. On Windows, `realpathSync` keeps the typed case, so the same folder typed in another case was not refused. **low, patched:** switched to `realpathSync.native`. Shown refused (exit 2) with a lower-cased path.
7. The folder check validates only `elements`, not `props`/`p`/`s`, and reads every file twice. **low, rejected.** The capture always writes these fields, so a malformed file still fails loudly (exit non-zero). The whole-story review already rejected stack traces on bad input. The second read of 112 small files costs under a second.
8. The F-3 assertion depends on the literal name `12-two-step-setup`. A rename would silently skip it. **low, rejected.** A rename means editing the state list and the call site together, which is rare. The fix adds a guard that the review did not ask for.
9. Spec 8 is a stub with no evidence of runs, and `stories.yaml` has no id 8. **false at review time.** The spec and `evidence.md` were finished after the review, as planned. The `stories.yaml` entry was rejected: this is a fix round outside the planned breakdown, and the file is not in the brief's scope.
10. The whole-story review report is not in the repository (stories 1.10 to 1.14 have `spec-1-1x-whole-story-review-1.md`), so N-1 to N-8 cite a report that cannot be traced. **low, left to the orchestrator.** The report lives in the side-session notes folder, and the brief's file list does not include adding it. This is named in the hand-over report.

