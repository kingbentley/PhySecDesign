---
ticket: 7
title: "Story 1.20, spec 7: The evidence"
type: 'chore'
created: '2026-12-11'
status: 'done'
route: 'dispatch'
baseline_revision: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/token-map.md'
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

1. [x] Static check and sizes. Acceptance: criteria 10, 12, 14.
2. [x] Computed-style capture and comparison. Acceptance: criterion 13.
3. [x] Harness read; diff check. Acceptance: criteria 1 (harness), 9.
4. [x] `evidence.md` complete.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`; the two comparisons; no browser suite run locally (CI runs it on the pull request).

## Done looks like

`evidence.md` shows the story changed nothing on screen, with the sizes before and after.

## Review Triage Log

Review of 2026-12-12 over the diff from `b6ef153` (builds 1 to 6 merged into `story/1.20`; the spec's `baseline_commit` `1b92e24` is kept, but those builds' own changes were reviewed in their builds) to the working tree (22,514 bytes: `evidence.md`, this file, `qa/style-equivalence/README.md`, the comment in `tests/style-tokens.test.mjs`). Three layers, each on `opus` at medium effort: Blind Hunter (BH, 12 findings), Edge Case Hunter (EC, 7), Verification Gap (VG, no gap: nothing in the diff changes behaviour). 19 raw findings, grouped into 18 rows (BH2 and EC4 report the same thing). One patch round, applied by the build session itself (there was no implementation subagent to re-engage), to `evidence.md` and the README only; no loopback: no finding routed to bad_spec or intent_gap. `deferred-work.md` is not edited by this build (outside the files the orchestrator put in scope); row 3 goes to the build report for the orchestrator.

| # | Source | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | BH1 | The new capture's width differences from the base are put down to dates without a check | low | patch | Checked: every differing element in states 16, 18, 19, 20 and 23 is a table or part of one, and each table has a date or time column ("Last sign-in", "Created", "Added", "Time"); every other property of those elements compared equal. `evidence.md` now names the columns. |
| 2 | BH2, EC4 | The static check's rerun after the plant may have read the stale `.out/after-assets/` | low | patch | It did not: the folder was emptied and copied again from the rebuilt `dist` (same 9 names, 186,585 bytes) before the rerun; `evidence.md` did not say so and now does. |
| 3 | BH3 | Capture load failures (3 of 6 runs stopped) are documented but not tracked or fixed | medium | defer (to the build report) | Real: the main capture needed three attempts and the control two. The tools are spec 2's and outside this spec's files; the README now says what to do. Raised for the orchestrator (story 1.21 extends the capture). |
| 4 | BH4 | The PDF harness read cannot be repeated: the script is not committed or quoted | low | patch | `evidence.md` now quotes the read's code and names the element. |
| 5 | BH5 | The harness check is narrow and on a dev server | false | reject | The spec's own method (Always, third bullet; limit 5): `npm run dev`, the five variables and one element styled with `var(--teal)`; the harness is not in `npm run build`. `evidence.md` now says so. |
| 6 | BH6 | `evidence.md` names a personal machine path for the kept base capture | low | reject | The same path is already recorded in spec 2's section, and it is where the orchestrator keeps the capture; a placeholder would hide it from the next build. No secret is in it. |
| 7 | BH7 | The README says to keep a manifest but not how to write it | low | patch | Added the `sha256sum` commands to write and to check it. |
| 8 | BH8 | "Every run is of the application at `b6ef153`" is untrue for the planted capture | low | patch | Reworded with the plant named as the exception. |
| 9 | BH9 | The pull request summary calls the change "documentation" and drops caveats | low | patch | It now names the test comment, the three capture attempts, the width-only file differences and the dev server. |
| 10 | BH10 | The source of the growth beyond the token rule is asserted, not measured | low | patch | Reworded as unmeasured, with the five declarations `styles.css` lost. |
| 11 | BH11 | `in-review` may not be a workflow status | false | reject | Step 4 of `bmad-build` sets `in-review`; step 5 sets `done`, as specs 1 to 6 are. |
| 12 | BH12 | The orchestrator's ruling on the test comment is recorded only in `evidence.md` | low | reject | Its fix edits this build's spec; the orchestrator's brief says to record the ruling in `evidence.md`, where it is. |
| 13 | EC1 | A real missing file could be retried as "load" and dismissed | low | patch | README: if the same file stops every attempt, check it is in `dist/client/assets` and served first. In this build each named file loaded in another attempt. |
| 14 | EC2 | The README says a failed script chunk always fails the test | low | patch | README now says chunks are not watched and describes what happened when one failed (spec 2's control). |
| 15 | EC3 | `sha256sum -c` has no PowerShell form | low | patch | The block is marked Git Bash, as the README's other shell blocks are; Git Bash is on the workstation. |
| 16 | EC5 | "Three backdrops" while four are captured | low | patch | README names the three D-12 assertions cover and says the two-step offer's is compared only by the capture. |
| 17 | EC6 | `main.jsx` adds a comment line beyond "the two import lines" | false | reject | SPEC.md's file list gives spec 1 "`src/main.jsx` (one import line and its comment)"; the evidence names it. |
| 18 | EC7 | The load cause of `ERR_TOO_MANY_RETRIES` is stated as fact | low | patch | Reworded: read as load failures because each named file loaded in another attempt of the same build; no server log was kept. |
