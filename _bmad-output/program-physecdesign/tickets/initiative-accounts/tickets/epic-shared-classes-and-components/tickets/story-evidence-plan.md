---
ticket: 9
title: "Story 1.21, spec 9: Evidence"
type: 'chore'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
baseline_revision: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/shared-components.md'
---

> Builds to D-12, D-15. Owns criteria 11, 13, 15, 16, 18, 19, 21; checks every criterion. Needs spec 8. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> Changes no application file and no test. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** The story's evidence must show, on the finished tree, that nothing changed apart from the approved exception, and what the change cost or saved.

**Approach:** Capture the finished tree, compare all 47 states with the base, measure sizes, check the helper calls and the guards, and answer the review question.

## Boundaries & Constraints

**Always:**
- Verify the base capture's copy against its SHA-256 manifest before use; capture the finished tree (`npm run build`, empty output folder); run both comparers against the base (`compare-dom --expect`): 0 differences (DOM: only `class-map.md`'s `ui-` tokens; computed: plain and forced), recorded with commands, commits and summary lines; the masking counts as expected in every state.
- Repeat the control (base against base-control: 0) and one planted difference per comparer (reported, exit 1), as story 1.20's limit 14 asks, then revert.
- Sizes (D-12 step 6): the static check of story 1.20 against the base build (its errors none; its CSS sizes per file and total), and the JavaScript chunks' raw, gzip level 9 and brotli sizes, before and after, in one table.
- Check, by listing them, that every converted screen's browser file calls `expectSharedClasses` (spec 6 and 8's lists) and that a planted missing class fails it once (then reverted).
- `git diff --stat 8edcf38..HEAD -- site-studio/src`: no prototype file changed (criterion 15); every Epic 1 stylesheet changed only by deletions, apart from `account-menu.css`'s exception line and the two reworded comments.
- Answer the review question of CA-66 in `evidence.md`: each shared part's two uses; each option's use; whether any shared part keeps page data in a ref or module state (expected: none; the shells keep the layer handle, the dialog's open state, the element focused before opening).
- `qa/style-equivalence/README.md`: corrections only, if a spec's change left it wrong.

**Ask First:** any difference; a helper call missing.

**Never:** change an application file or a test.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Base against base-control | 0 differences in both comparers |
| A planted forced-hover background change in a copy of the finished capture | `compare-computed` reports it, exit 1; removed |
| A planted extra `ui-` token in a copy | `compare-dom --expect` reports it, exit 1; removed |
| A planted missing `ui-button` on one button | `expectSharedClasses` fails naming it; reverted |
| `git diff --stat 8edcf38..HEAD -- site-studio/src` | no prototype file; Epic 1 stylesheets changed by deletions only, apart from the exception line and the two comments |

## Code Map

- `evidence.md`; `qa/style-equivalence/README.md` (corrections only).

## Tasks & Acceptance

1. [x] Final capture and comparisons. Acceptance: criteria 18, 19 at 0.
2. [x] Control and planted differences.
3. [x] Sizes. Acceptance: criterion 21.
4. [x] Helper, guards, diff stat, review question. Acceptance: criteria 11, 15.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The whole browser suite runs in CI on the story's pull request (Kevin's standing rule); locally, once before merge if the orchestrator asks.

## Done looks like

`evidence.md` shows zero differences in all 47 states, the sizes before and after, and the review question answered.

## Review Triage Log

Review of 2026-12-13: three layers started with `model: opus`, effort medium (Blind Hunter B1–B12, Edge Case Hunter E1–E3, Verification Gap: no gap, V1–V7 as other findings), over the diff of this build against `56d4202`, the worktree's start (the frontmatter's `baseline_commit` `8edcf38` is the comparisons' base). Each was asked to check the section's claims against the earlier sections, the tree and the kept logs. Each reported Opus 5.5; two could not see their effort, one saw a value of 10, which names no level. No implementation subagent was used, so the one patch round was made by the build session. Nothing was written to `deferred-work.md` or `sprint-status.yaml` (the orchestrator's brief forbids both); the open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | The pairs test holds 74 screen classes, not 77 | low | True: `REQUIRED` has 74 keys (counted twice); spec 8's section says 77 | patch (spec 9's row; spec 8's figure recorded as departure 7, its section not edited) |
| B2, E2 | Some file:line references are at `8edcf38` but unlabelled (the six `FORCED SELECTOR` entries, `SetupPage.jsx` 68) | low | True: on this tree `SetupPage.jsx` 68 is a `useState` line; the tools print base lines | patch |
| B3, E3, V4 | The section says the captures and copies were deleted, but they were still in the scratchpad at review | low | True at review time; the deletion follows the review | patch (worded as done after the review; done) |
| B4, V5 | Several quoted results have no kept raw output | low | True: typecheck, `npm ci`, build times, both `sha256sum -c`, the control's `NO SECRETS`, the exit codes and the first plant were read from the console | patch (the section says which) |
| B5 | 527 source declarations and 638 static-check entries not reconciled; 3,634 bytes is not `components.css`'s source size | low | True as written; the two count different units (per selector, after the minifier) | patch |
| B6 | Criterion 15's scope sentence is wrong (`src/ui/`, `src/theme/` omitted) and covers only `src` | low | True: the sentence named three folders; 39 changed files outside `src` were not mentioned | patch |
| B7 | The spec is marked done while criteria it owns are "in part", with no one accepting the gaps | medium | True: 13, 16 and 19 are this spec's and in part; no ruling accepts them | patch (listed as open for the orchestrator in the section and the report; the ruling is the orchestrator's) |
| B8 | Departures 6a to 6d do not say who ruled | low | True for 6a to 6c | patch (each row says who, or that no one did) |
| B9 | The growth sentence names five chunks, the sum uses six | low | True: `designReport.js` (+1) was left out | patch |
| B10 | The asset counts include three files the size script skips | low | True: the PDF worker `.mjs`, a PDF and a PNG; all three byte-equal | patch |
| B11 | 19,088 against 18,494 attributes compared is unexplained | low | True; the 594 are spec 3's 104, spec 5's 98 and spec 7's 392 | patch |
| B12 | No planted aria, title or body-class difference | low | True for this build; spec 2 planted an aria change, spec 10's unit test does; title and body class were never planted | patch (stated) |
| E1 | "The shells never read what a page function returns" is wrong | low | True: `ModalDialog.jsx` 46 passes `resumeOnClose()`'s answer to `layer.close` | patch |
| V1 | Criterion 19 is "shown" though six busy looks and five paragraphs were checked by hand | low | True by the section's own definition | patch (now "in part"; 16 follows) |
| V2 | Verdicts for 7 and 11 lean on helper calls that did not all run on this tree, unlike 5 and 12 | low | True: the rows did not say so | patch (7 and 11 now say the calls' runs are criterion 20's question) |
| V3 | Criterion 14 cites the deletion check for colours kept | low | True: the deletion check shows only removals | patch (cites the computed comparison and specs 6 and 8's checks) |
| V6 | The scratch deletion-check script reads a wrong path as an empty file | low | True of the script; but it is not in the repository and the recorded run has non-zero counts for every file | rejected |
| V7 | The reviewer wrote a stray hash list above the scratchpad | low | True; a file made in this session | deleted by the build session |
