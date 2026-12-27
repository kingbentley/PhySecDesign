---
ticket: 6
title: 'Story 1.12, pull request 24, review round 2: fix the ruled findings'
type: 'bugfix'
created: '2026-12-07'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-12-administration-projects-and-members/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/review-whole-story.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-projects/tickets/story-pr-24-round-1-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit left three open threads on pull request 24 (story 1.12) at `63b8ee5`, after round 1. The "No answer, landed, list replaced" browser test can pass before the replacement list arrives, because the held people read times out at 10 seconds and the check then runs on the first list. `readProject` and `readProjects` (`src/projects/projectsClient.js`) and `getJson` (`src/admin/usersClient.js`) leave their GET running when the rules fail to load, as their `finally` clears the timer without aborting. On the members page, `promotedUnseen` is cleared by any members read that succeeds, while a people read sent before the promotion may still answer `administrator_only` and leave the standard user's text on screen.

**Approach:** As ruled in the orchestrator's brief of 2026-12-07 (Claude, accepted on Kevin's instruction): the test asserts the status is still the no-answer line before the held people read is released, and is shown to fail with round 1's shared-ref fix reverted; the three reads abort their controller in `finally`, with one unit test each, modelled on round 1's; `promotedUnseen` is kept until both the members read and the people read have answered since the promotion was seen, still reading again at most once per stale refusal and never looping, with a browser test following the thread's trace. `ProjectsAdmin.jsx` is checked for the same gap and changed only if shown to have it. No server or `shared/` change; the frozen spec folder is not edited except the section appended to `review-whole-story.md`. One local commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-build`'s one-shot route, as round 1 took (no intent gaps, nothing irreversible, the brief names every fix). Worktree `story-1-12-pr-round-2-bdbb7c`, cut from `story/1.12` at `c7f4adb4f034ecae73a28d44ad5e28b767f12c19`. No sprint-status change: a review fix inside story 1.12.
- The three threads were read through `gh api graphql` (read only) and checked against the code; each held. The abort thread is filed on `membersClient.js` 256, but `readProject` and `readProjects` are in `src/projects/projectsClient.js`; `membersClient.js` already aborts since round 1.
- Thread 1 (test only): one assertion that the status is still the no-answer line before the held people read is released. Shown in Chromium: with round 1's fix 6 reverted (the shared `membersNow` ref, the landed check on `membersNow.current`), the test passes the new assertion and fails at the success status; with the fix, it passes. The test still depends on the people read's 10-second deadline: on this machine the steps between the hold and the release took roughly 5 seconds (an estimate: the whole test took 20.8 seconds, 15 of them the change's own deadline); a run slower than that now fails instead of passing vacuously.
- Thread 2: `readProjects`, `readProject` (`projectsClient.js`) and `getJson` (`usersClient.js`, behind `readUsers` and `readDetail`) abort their controller in `finally`; docstrings say so. No other read in those files has the shape: `createProject` is deliberately not abandoned (story 1.7's D-9, "Creating a project on the page"), and `sendAccountChange` and `sendSecurityChange` await the reply before they need the rules. Four unit tests, one per read, all failed before the change.
- Thread 3: `promotedUnseen` is `{ members, people }`; a rise seen while the page is not the standard user's text sets both; a list's current read that answers anything but `administrator_only` clears its own, since its generation makes every older read of that list answer null; a demotion seen clears both; an `administrator_only` with either set reads everything again once and clears both, so a refusal of that read stays (no loop). Chosen over the thread's "read again on every rise", which adds a read to every promotion and changes the read counts other tests pin. The new browser test follows the thread's trace and failed on round 1's code (the project heading never returned; the standard user's text stayed).
- `ProjectsAdmin.jsx`: no equivalent gap, not changed. It has one read with one generation, so a read that answers is the only current one and no older read can answer after it.
- Files: `site-studio/src/admin/ProjectMembers.jsx`, `src/admin/usersClient.js`, `src/projects/projectsClient.js`; tests `browser-tests/project-members.spec.mjs`, `tests/projects-client.test.mjs`, `tests/project-page-client.test.mjs`, `tests/users-client.test.mjs`; records this file and the section appended to `review-whole-story.md`.
- After the review: the new test's held `fulfill` is guarded as the file's other held routes are; the docstrings of `readProjects`, `readProject` and `usersClient.js`'s `getJson` mention the abort.

## Review Triage Log

One Blind Hunter layer, a subagent started on model `opus` at effort `medium` (Kevin's instruction; set at launch). 11 findings on the uncommitted diff (floor 5).

1. The `review-whole-story.md` section, notes and triage log are missing — **false at commit**: written after the review.
2. No recorded evidence that the tests failed first or that `ProjectsAdmin.jsx` was checked — **false at commit**: recorded above; the runs were made before the review.
3. The new browser test depends on the people read's 10-second deadline — **low, rejected**: the run times first noted here (5.0 seconds in the four-file run, 15.7 seconds alone) were not checked against which test they belong to, so they are not relied on (pull request 24, review round 3); the ground for the rejection is that holding the read past the client's deadline would need a clock control the file does not use. A slow run fails loudly, not falsely.
4. Thread 1's assertion catches the false pass but not the race — **low, rejected, as ruled**: the ruling is to fail instead of passing vacuously; the steps take about 5 seconds here.
5. The new test's held `fulfill` is unguarded — **low, patched**.
6. The per-list flags are set even when no read of a list is out, so a genuine later `administrator_only` costs one extra read — **low, rejected**: the extra read is bounded (once), the same cost round 1 accepted; recording generations at the rise would need the staleness passed into `demoted`, beyond the smallest change.
7. A project Try again sent while demoted, answered `project_not_found` after the promotion, shows Project not found to an administrator — **maybe-false, deferred to the orchestrator**: it needs a demoted administrator who is not a member and a project read answering after the promotion; it is outside this round's ruling and files, and existed before round 1. Not written to `deferred-work.md` (outside this round's files); reported.
8. `ProjectsAdmin.jsx` clears its flag only on a table read — **low, rejected**: one read, so a failed answer leaves at most one extra read; the brief limits `ProjectsAdmin.jsx` to a shown gap.
9. No test of the clearing rule's bound or of a failed members read — **low, rejected**: the round 1 "refused again" Projects test pins the once-only bound; the clearing on a failure follows from the generations.
10. Docstrings not updated with the abort — **low, patched**.
11. The read code is copied in five places — **rejected**: declined in round 1 (`PRRT_kwDOVyOxgc7AvVOF`); each copy now has its own unit test.
