---
ticket: 10
title: 'Story 1.10, pull request 21, review round 2: two findings fixed'
type: 'bugfix'
created: '2026-12-04'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/tickets/story-pr-21-review-round-1-plan.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit's second round on pull request 21 (story 1.10, SCRUM-90) raised two things, which the orchestrator checked and ruled to fix (Claude, accepted on Kevin's instruction, 2026-12-04). In `UserDetail.jsx` a saved change does not advance the read `generation`, so a read of the person started before the change committed (the in-place read after the session-ended dialog, which does not hold the form) can answer after the change's reply, and `install` puts the older name and version back (1). In `accepted-limits.md`, story 1.8's count still says 26 after row 18 was closed in round 1 (2).

**Approach:** Verify each against the code first. (1) In `send`, a `changed` reply advances `generation.current` before the entry is merged; check that no caller is left waiting or showing a wrong line when its read is dropped; a browser test in `user-detail.spec.mjs` that holds the read's reply until after the change's reply, failing before the fix, if it can be made reliable. (2) Every count in the file means open rows only and agrees with the rows (story 1.8, story 1.10, and any total that depends on them); "How to read this file" says so in one sentence. A round section in `decisions.md`. No on-screen text changes. No change to `server/` or `shared/`; one commit, not pushed; `sprint-status.yaml` untouched.

</frozen-after-approval>

## Implementation Notes

- Worktree `trusting-brattain-27a7c8`, branch `claude/trusting-brattain-27a7c8`, cut from `story/1.10` at `d163c17`. One-shot route (no intent gaps, nothing irreversible, small); `story_key` left unset and `sprint-status.yaml` untouched (a review round inside story 1.10). `bmad-quick-dev` is not in this install; `bmad-build`'s one-shot route instead.
- Both findings held when checked against the code. Finding 1: the refresh effect's `read({ inPlace: true, section: 'name' })` after the session-ended dialog is the only read that neither holds `inFlight` nor runs while the form is hidden (the first read and Try again show no form; Read again, read-first and the reads after a change or after no answer hold `inFlight`), so it is the only one Save can overtake; `send`'s `changed` case did not touch `generation`.
- Finding 1 (`site-studio/src/admin/UserDetail.jsx`, `send`): a `changed` reply advances `generation.current` before `mergeEntry`, so an earlier read is dropped at its generation check. The dropped read installs nothing and sets no line; its only caller, the refresh effect, ignores the answer, so nothing waits on it and `sending` is not involved (that read never set it). The read that follows an email change or a sign out everywhere is started after the advance and is unaffected.
- Test: `browser-tests/user-detail.spec.mjs` "A read overtaken by a change: …" signs the administrator out everywhere on their own detail, holds the reply of the detail read made after the session-ended dialog (fetched from the server before the rename), saves a new name, releases the held reply, waits for the request to finish and two animation frames, then checks the heading and Name keep the saved name and that the next Save is not refused as stale. Against `HEAD`'s `UserDetail.jsx` it failed in Chromium at the heading check after the release, the page showing the old name in the heading and Name while the account menu showed the new one; with the fix it passes. It is reliable in the direction that matters (the fix cannot make it fail); a page that took in the held reply later than two frames after the request finished could let it pass without the fix, though the final Save would still catch that if the reply landed before it.
- Finding 2 (`_bmad-output/implementation-artifacts/accepted-limits.md`): counts are of open rows, said in "How to read this file". Story 1.8 26 → 25 (row 18 closed); story 1.10 31 → 29 (rows 20 and 25 closed; row 22 partly closed, counted; row 31 counted); story 1.5 48 → 36 (found while checking: its rows are numbered 13 to 48 and have been since `093eaee`; a note under "Places not read or not finished"); "Since closed" moved out of the open-rows table into a sentence; the total "about 300" → "about 290 open rows" (286 numbered open rows plus 3 grouped). The "about 40 tracked in DW" figure is not affected by these changes (the three closed rows were all "Not tracked") and was not recounted.
- No on-screen text was added or changed, so `wording.md` is unchanged. No file under `server/` or `shared/` changed, so no server tests were run. `node_modules` was installed in this worktree with `npm ci` (npm held back the `workerd` and `esbuild` install scripts, as in round 1).
- Files: `site-studio/src/admin/UserDetail.jsx`; `site-studio/browser-tests/user-detail.spec.mjs`; `_bmad-output/implementation-artifacts/accepted-limits.md`; `_bmad-output/specs/spec-story-1-10-administration-users/decisions.md`; and this file.
- Verification: `npm run typecheck` passed; `npm test` 554 of 554; `npm run build` passed. Playwright with `--output` in a scratch folder outside the repository: Chromium `user-detail.spec.mjs` 35 of 35; `webkit-iphone` `user-detail.spec.mjs` 35 of 35. No flake was seen.

## Review Triage Log

One blind-hunter layer (subagent on `opus`, medium effort, Kevin's instruction) on the uncommitted change; 10 findings.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | Dropping the read after the dialog also loses its refresh of fields the change's entry does not carry (projects, two-step, last sign-in) | low, real | rejected: only when a Save lands while that read is on its way; name, email, role, active and version are current from the entry, and Read again or a reload refreshes the rest. A re-read after the merge would add a read path for a rare case |
| 2 | The root cause is that read not holding `inFlight`; holding it would follow the file's pattern | false as a defect | the ruling chose advancing `generation`; holding the read would make the form busy after every sign-in from the dialog, a visible change the ruling did not ask for |
| 3 | "Answers null before it shows any line or calls anyone" overstates: a read can pass on a sign-out or access refusal before it is dropped | low, real | patched: `decisions.md` now says a dropped read installs nothing and shows no line, a refusal it met having still been passed on (which is right). Corrected in round 3: that held only for a read dropped after its outcome was handled; one dropped as soon as its reply came passed nothing on, fixed in round 3 (`spec-pr-21-review-round-3.md`) |
| 4 | A dropped read's failure line (person deactivated or removed) is lost when an unrelated change commits | false | a change that commits proves the person exists, and its entry carries `active`, so the merged person shows a deactivation |
| 5 | The test can pass without the fix if the page takes in the held reply late | maybe-false, low | kept as it is: it failed before the fix on the first run; the limit is said in the notes above |
| 6 | Coverage is only a rename on one's own account | low | rejected: the fix is one line in the `changed` case, shared by every change; another test would cost a slow browser run for no new path |
| 7 | This record is still in progress | false | it was being written; finalized here |
| 8 | The counts rule does not say how a row ruled for a fix still to be made counts (story 1.2 row 10); story 1.9 row 18 does not show its ruling | low, real in part | patched the rule: such a row counts until the fix lands. Story 1.9 row 18's marker is outside this round (finding 2 is about counts); it is counted correctly as open |
| 9 | Whether story 1.5 rows 1 to 12 were lost was not settled | low | rejected: the file had rows 13 to 48 from its first commit; settling it needs the research passes' output, which is not in the repository. Recorded in the file |
| 10 | "How the file was made" does not mention the later hand edits | low, real | patched: one sentence pointing to `S10\decisions.md` |
