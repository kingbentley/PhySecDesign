---
title: "Story 1.21, spec 9: Evidence"
type: 'chore'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/shared-components.md'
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

1. [ ] Final capture and comparisons. Acceptance: criteria 18, 19 at 0.
2. [ ] Control and planted differences.
3. [ ] Sizes. Acceptance: criterion 21.
4. [ ] Helper, guards, diff stat, review question. Acceptance: criteria 11, 15.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The whole browser suite runs in CI on the story's pull request (Kevin's standing rule); locally, once before merge if the orchestrator asks.

## Done looks like

`evidence.md` shows zero differences in all 47 states, the sizes before and after, and the review question answered.
