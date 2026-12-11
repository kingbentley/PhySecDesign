---
title: "Story 1.20, spec 7: The evidence"
type: 'chore'
created: '2026-12-11'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/token-map.md'
---

> Builds to D-10, D-11, D-15. Needs spec 6 and spec 2's base capture. Owns criteria 9, 10, 12, 13, 14; supports 1, 3, 8 (the backdrops in the computed comparison). **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches no application, test or stylesheet file: `evidence.md` and corrections to `qa/style-equivalence/README.md` only. No secret, access rule, route, server file or gate.

## Intent

**Problem:** The story's evidence must be recorded on the finished tree.

**Approach:** Run the static check and the computed-style comparison against the base, read the PDF harness's variables, measure the CSS, check the story's diff, and write it all down.

## Boundaries & Constraints

**Always:**
- Static check, base (`1b92e24` or the base the orchestrator named) against this tree: 0 differences; the five variables equal; sizes of every CSS file and the totals, raw, gzip (level 9) and brotli, before and after, with the token file's own size (criteria 10, 12, 14).
- Computed-style capture of this tree (`STYLE_CAPTURE_OUT`, `--project chromium`) and comparison with spec 2's base capture, with spec 2's left-out list: 0 differences, every state present (criterion 13). If spec 2's base capture is gone, capture the base again and run the control again first.
- The PDF harness (limit 5): under `npm run dev`, open `qa/pdf-import-harness.html` in Chromium on this tree and on the base worktree (made again as spec 1's README says, then removed), and record `getComputedStyle(document.documentElement).getPropertyValue(name)` for the five prototype variables and the computed colour of one element the harness styles with `var(--teal)` from `styles.css` (for example its primary button, found with the browser's inspector; name it in `evidence.md`): equal.
- Diff check (criterion 9): `git diff --stat <base>..HEAD -- site-studio` lists only the files of specs 1 to 6; no `.js`/`.jsx` change except the two import lines; no change under `server/`, `shared/` or `deploy/`.
- `evidence.md`: one section with each command, the base and tree commits, each summary, the size table, the left-out list and any state not captured; the same summary for the pull request description.

**Ask First:** any difference, however small: report it with its context; do not change a stylesheet in this spec.

**Never:** edit a stylesheet, a test or the map; commit builds or captures.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Static check | 0 differences, 5 variables equal |
| Computed comparison | 0 differences in every state at both widths |
| Harness | five variables and the sample colour equal |
| Diff | only the listed files |

## Code Map

- `qa/style-equivalence/*` (run, not changed beyond README corrections); `browser-tests/style-capture.spec.mjs` (run); `evidence.md`.

## Tasks & Acceptance

1. Static check and sizes. Acceptance: criteria 10, 12, 14.
2. Computed-style capture and comparison. Acceptance: criterion 13.
3. Harness read; diff check. Acceptance: criteria 1 (harness), 9.
4. `evidence.md` complete.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`; the two comparisons; no browser suite run locally (CI runs it on the pull request).

## Done looks like

`evidence.md` shows the story changed nothing on screen, with the sizes before and after.
