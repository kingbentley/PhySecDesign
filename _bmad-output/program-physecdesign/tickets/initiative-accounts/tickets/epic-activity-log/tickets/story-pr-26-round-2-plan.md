---
ticket: 8
title: 'Story 1.14, pull request 26, review round 2: fix the ruled findings'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-pr-26-round-1-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Review round 2 on pull request 26 (story 1.14), 2026-12-10: CodeRabbit posted three findings on round 1's fixes (commit `0d9878e`, merged into `story/1.14` as `2f8745d`).

**Approach:** As ruled on 2026-12-10.

- Thread 4877972996, on `spec-1-14-pr-26-round-1.md:44`: with no filters applied before, an invalid date leaves the applied filters empty and Export CSV still exports everything. Ruling (Claude's, accepted on Kevin's instruction, 2026-12-10): fix. While a date field is refused, Export CSV must not run an export that ignores it; an export of filters applied earlier and still shown is fine. Existing text only; if it needs new visible text, stop the item and report.
- Thread 4877973014, on `server/installation/activityLog.ts:304`: after a backward clock step the cap count still includes future-dated entries, so a repeat failure is sent to the overflow entry and loses its network address. Ruling (Kevin's own; he accepted Claude's recommendation, 2026-12-10; it touches D-4): fix by giving the cap query the same upper time bound as `openEntry`. Change nothing else about the cap. This reverses round 1's "leave it" verdict on review finding 8.
- Thread 4877973037, on `src/admin/ActivityPage.jsx:290`: Clear filters leaves a half-typed date in the field, so the next Apply is refused again. Ruling (Claude's, accepted on Kevin's instruction, 2026-12-10): fix; Clear resets the date fields themselves.

Tests first for each, shown failing for the right reason. Round 1's standing rules bind: no push or GitHub write, no Jira, no Wrangler or Cloudflare call, no secret in any file, `SPEC.md`, `decisions.md`, `wording.md`, `sprint-status.yaml` and `.coderabbit.yaml` unchanged, no new visible text, one commit, review subagent on `opus` at medium effort.

</frozen-after-approval>

## Implementation Notes

- Route: `bmad-build`'s one-shot route. Same worktree and branch as round 1, fast-forwarded to `story/1.14` at `2f8745d`. No sprint-status change.
- Thread 4877973014 (cap): the cap's count in `recordFailure` takes `AND at <= ?` with the failure's time, as `openEntry` does; nothing else about the cap changed. Test "does not count entries dated after the failure towards its cap" (`activity-log.test.ts`): 100 addresses at T0, then one of them at T0 − 5 s starts its own entry with its network address, and its T0 entry is unchanged. Shown failing first (the failure went to an overflow entry with no address). Effect recorded here because `decisions.md` is frozen: after a clock step back, entries dated after the failure are not counted, so up to 100 more entries can start in the same real minute (at most 200 non-overflow entries a wall-clock minute, only after a backward step). This reverses round 1's "leave it" verdict on its review finding 8.
- **Correction, 2026-12-10 (review round 3), to the note above:** "at most 200 non-overflow entries a wall-clock minute" is wrong. The limit is per backward step of the clock, not per real minute: a step back of s seconds leaves out of the count the entries started in those s seconds, so it allows up to 100 more non-overflow failure entries, as many as were started in those s seconds. A step of any size can allow the full 100: 100 entries started in one second are all left out by a step back of one second (corrected again 2026-12-10, review round 4: an earlier wording here said 100 only for a step of 60 seconds or more, which was wrong). Two such steps within one real minute allow 300; there is no fixed maximum per real minute.
- Thread 4877973037 (Clear): `clear()` sets both date inputs' DOM `value` to `''` before the form state empties (a half-typed field already reads `''`, so React would write nothing). Chromium test "Clear after part of a date", shown failing first (`badInput` still true after Clear).
- Thread 4877972996 (export): the form's refusal records `blocksExport`, true when a refused date has no value in the filters applied (for To before From, either date, since the refusal concerns both; my choice, after review). While it is true Export CSV is disabled and described by the refusal's own line (`aria-describedby` the error line); `startExport` also returns. No new visible text. An export of filters applied earlier and still shown stays available (round 1's "Unusable date" test passes unchanged). Browser test "Refused date, nothing applied": a bad From and a To before From with nothing applied disable it; after only To is applied, a later From refused disables it; a refused To with that To applied leaves it enabled. Shown failing first (Export enabled), and the To-before-From step failing without the both-dates rule.
- Checks on the final code, one at a time from `site-studio/`: `npm run typecheck` passed; `npm test` 1,014 passed; `npm run test:server` 82 files, 1,372 passed; `npm run build` passed (no `/api/v1/acceptance/` in the bundle); `activity` in Chromium 37 passed, in WebKit iPhone 35 passed and 2 skipped (the two Chromium-only part-date tests).

## Review Triage Log

One layer, the Blind Hunter: a subagent on model `opus` at effort `medium` (Kevin's instruction, set at launch). Floor 4 (14.5 kB); 10 findings.

1. To before From with only To applied still lets an export drop the refused From — **low, patched**: both dates count for that refusal; test step, shown failing without it.
2. The To-before-From step does not check the button's description — **low, patched**.
3. No test for "only the other field applied" or for a refused field that is applied — **low, patched** (two steps in the same test).
4. `startExport`'s guard cannot be reached through the disabled button — **low, rejected**: a one-line guard kept as defence; no harm.
5. The Clear test half-types From only — **low, rejected**: `clear()` empties both fields in one loop.
6. The cap test does not check the address's T0 entry — **low, patched**.
7. The cap's weaker bound after a backward step is not recorded — **low, patched** (note above).
8. The spec was incomplete — **low, patched**.
9. The page's header comment repeated itself, and the export rule sat in the Apply paragraph — **low, patched**: Clear in one sentence; the export rule beside the export's comment.
10. `clear()`'s DOM write depends on `EMPTY_FORM`'s dates being `''` — **low, patched**: the comment states it.
