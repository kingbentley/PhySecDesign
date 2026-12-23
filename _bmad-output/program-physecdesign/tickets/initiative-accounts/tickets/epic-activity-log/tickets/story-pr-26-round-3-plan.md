---
ticket: 9
title: 'Story 1.14, pull request 26, review round 3: fix the ruled findings'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/tickets/story-pr-26-round-2-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Review round 3 on pull request 26 (story 1.14), 2026-12-10: CodeRabbit posted two minor findings on round 2 (commit `c201190`, merged into `story/1.14` as `ee24574`).

**Approach:** As ruled on 2026-12-10 (both Claude's, accepted on Kevin's instruction):

- Thread 4878863016, on `spec-1-14-pr-26-round-2.md:30`: the note's "at most 200 non-overflow entries a wall-clock minute" is wrong; each backward clock step allows up to 100 more, so two steps in a minute allow 300. Fix the wording with a dated correction (the limit per backward step, not a maximum per real minute), and correct any code comment in `server/installation/activityLog.ts` that states a per-minute maximum. No behaviour change.
- Thread 4878863027, on `src/admin/ActivityPage.jsx:510`: an export started with no dates applied, an unusable From submitted while it runs, then Cancel pressed with the keyboard: `startExport` asks for focus on Export CSV, which the refusal keeps disabled, so focus is lost. Fix: keep Export CSV disabled; when it is blocked, send focus to a target that can take it, preferably the first refused date field, else the status line. Check the other places that request focus on Export CSV. No new visible text. A browser test, shown failing first.

All earlier rules bind: no push or GitHub write, no Jira, no Wrangler or Cloudflare call, no secret in any file, `SPEC.md`, `decisions.md`, `wording.md`, `sprint-status.yaml`, `deferred-work.md` and `.coderabbit.yaml` unchanged, one commit, review subagent on `opus` at medium effort.

</frozen-after-approval>

## Implementation Notes

- Route: `bmad-build`'s one-shot route. Same worktree and branch, fast-forwarded to `story/1.14` at `58657f2`. No sprint-status change.
- Thread 4878863016 (wording): the round 2 spec's note keeps its text, and a dated correction follows it as its own bullet. The limit is per backward step of the clock: a step back of s seconds allows up to 100 more non-overflow failure entries (those started within its span, which can be all 100 even for a step of one second; corrected 2026-12-10, review round 4: this note first said 100 only for 60 seconds or more, which was wrong), so two steps in a real minute allow 300. `activityLog.ts`'s header line and `FAILURE_ENTRIES_PER_MINUTE`'s doc comment stated a cap "a minute"; both now say "in the 60 seconds up to each failure's time" and that the cap is no maximum per real minute. The constant's name is unchanged. Found in passing and fixed, as comment-only changes: the header's "nothing here logs", false since round 1's `writeWaitEntry`, now says its one log line names no entered value, address or error text. No behaviour change.
- Thread 4878863027 (focus): the focus layout effect's `export` target is unchanged when Export CSV is enabled. When it is disabled it goes to the first refused date field (a blocking refusal always names one), else as after a read (the status line holding text, else the table). `startExport`'s end is the only place that requests focus on Export CSV, and it covers cancelled, done and failed alike. Export CSV stays disabled; no new visible text. Browser tests "Cancel while a date is refused" (Cancel by keyboard; nothing saved) and "Export finished while a date is refused" (the export completes with focus on Cancel). Both failed first, at the focus check, on the round 2 page; the first, before review, against a build of the unchanged page, after a build whose Node process crashed on exit (libuv assertion `UV_HANDLE_CLOSING`, after Vite had finished).
- Checks on the final code, one at a time from `site-studio/`: `npm run typecheck` passed; `npm test` 1,014 passed; `npm run test:server` 82 files, 1,372 passed; `npm run build` passed (no `/api/v1/acceptance/`); `activity` in Chromium 39 passed, in WebKit iPhone 37 passed and 2 skipped (Chromium-only part-date tests).

## Review Triage Log

One layer, the Blind Hunter: a subagent on model `opus` at effort `medium` (Kevin's instruction, set at launch). Floor 4 (12.8 kB); 11 findings.

1. The correction sat before the note's last sentence — **low, patched**: a separate bullet after the note.
2. Implementation Notes incomplete — **low, patched**.
3. The header's log sentence was an unrequested change and said "only the event and the error's class" — **low, patched**: recorded above; reworded as the JSDoc says it.
4. `FAILURE_ENTRIES_PER_MINUTE`'s name contradicts the comments — **low, rejected**: renaming is beyond a comment fix; its doc comment states the window.
5. The focus line was one nested ternary — **low, patched**: an `if` with a named fallback.
6. The fallback could land on an empty status line — **low, patched**: the same guarded choice as after a read (status line with text, else the table).
7. The header comment omitted the fallback and "pull request 26" — **low, patched**.
8. The new test did not check nothing was saved — **low, patched**.
9. Only the cancel path was tested — **low, patched**: the `done` path added (failed and signed-out paths share the same line: not added).
10. The test sets focus on Cancel itself, and the `body` branch is untested — **low, rejected**: a keyboard user tabs to Cancel; the `body` branch takes the same request.
11. The correction overstated the per-step bound — **low, patched**: "up to 100, those started within the step's span".
