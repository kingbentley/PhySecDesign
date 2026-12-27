---
ticket: 8
title: 'Story 1.10 whole-story review: fix the accepted findings'
type: 'bugfix'
created: '2026-12-04'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-10-administration-users/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 1.10's whole-story review (2026-12-04) left twelve findings ruled "fix" (Claude's rulings, accepted on Kevin's standing instruction). The serious one: while a read of the person is still owed after no answer, a step's Confirm in `UserDetail.jsx` closes the step, reads, and sends nothing, with nothing on screen saying so. The rest: `account_changed` in the invite panel lacks "Not saved: "; deactivating oneself reads Users and the person on the ended session; Administration sets no `document.title`; `deferred-work.md` has no "built" lines for the items story 1.10 took; four held paths have no browser test; "Users" keeps `aria-current="page"` at a detail; My account can open beside the invite panel; a refused rename does not mark the Name field; `emailUnchanged` copies the normaliser; the menu hard-codes the Users address and the client's API paths are not checked against `shared/routes.ts`; `wording.md` says the viewer's locale where the code uses en-GB.

**Approach:** As ruled in the orchestrator's brief: `confirmStep` reads first with the step kept open and a new line says the person was read again and to confirm again (rename and reactivate show the same line); `inviteOutcome` prefixes `account_changed`; `deactivate` joins the self-ends-session set in both branches of `send`; Administration sets its title as the other pages do; dated "built" and new open entries in `deferred-work.md`; the missing browser tests; `aria-current="true"` at a detail; `openMyAccount` refuses to open beside another dialog; `field: 'name'` marks the Name field; `emailUnchanged` reuses a normaliser only if one is under `src/`; `USERS_PATH` in the menu and a route-path unit test; `wording.md` corrected and extended, each marked as Claude's ruling of 2026-12-04. No change to `server/`, `shared/`, the Playwright config or `serve.mjs`. One commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not in this install's catalog (`_bmad/_config/bmad-help.csv`); `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, small). Worktree `serene-panini-df6bfb`, cut from `story/1.10` at `d75d4d7`. No sprint-status change: this is a review fix inside story 1.10, not the story's own run.
- Numbering: code comments and test titles cite the brief's ruling numbers ("whole-story review, ruling N"); `deferred-work.md` cites the review report's own numbers ("review finding N"); `decisions.md`'s table gives both. They differ from ruling 8 on (ruling 8 = review 9, 9 = 11, 10 = 14, 11 = 15, 12 = 13).
- Ruling 1's new line reads "Not saved: this person was read again first. Check what is shown, then try once more." (one line in the style of the no-answer line; "try once more" covers both a step's Confirm and a press with no step). The Intent's "to confirm again" is met by that wording; recorded here because the text differs. Added to `wording.md` as Claude's ruling of 2026-12-04. Second new text: the tab title "Administration · Site Survey Design" (ruling 4). Changed text: `account_changed` in the invite panel now reads "Not saved: " and its message (ruling 2, no wording row needed: `wording.md`'s preamble already asks for the prefix).
- Ruling 1 test first: "No answer, then the read fails, then a step: …" failed against the unfixed build (no line under Account; the step had closed), then passed.
- `read` now answers the person read (or null) instead of true/false, so `confirmStep` can tell whether the step still fits. A step closes after its read when it no longer fits: Deactivate or Sign out everywhere for a person found deactivated (a Sign out step's line then goes under Account, as Sessions is not drawn for an inactive person), and a role step whose role changed (added after the review layer).
- Ruling 8's test reaches "Invite a person" from the keyboard: a press outside the menu dismisses it, which already cancels My account's load (pull request 13), so the race needs the menu left open.
- Ruling 10: no email normaliser exists under `src/`; `shared/setup.ts`'s would bring zod into the page's first load, so `emailUnchanged` is left as it is, per the ruling. After the review layer, `server-tests/users-client-routes.test.ts` checks it compares as `normaliseEmail` does.
- Ruling 11: the path check is a vitest file, as `shared/routes.ts` uses extension-less imports that `node --test` cannot load.
- An existing test, "No answer: a rename whose answer hangs up …", failed once in Chromium: its second Save was pressed while the automatic read was still under way, so the press was held back (no request sent). It now waits for that read to finish (`aria-busy` gone), as the new tests do. Test-only; the code's hold of a press during a read is unchanged.
- Files (under `site-studio/` unless noted): `src/admin/UserDetail.jsx`, `src/admin/usersClient.js`, `src/admin/invitationClient.js`, `src/admin/AdministrationPage.jsx`, `src/AccountMenu.jsx`; `tests/users-client.test.mjs`, `tests/invitation-client.test.mjs`; `server-tests/users-client-routes.test.ts` (new); `browser-tests/user-detail.spec.mjs`, `users-invite.spec.mjs`, `administration.spec.mjs`, `account-state.spec.mjs`; and `_bmad-output/specs/spec-story-1-10-administration-users/wording.md` and `decisions.md`, `_bmad-output/implementation-artifacts/deferred-work.md`. No file under `server/` or `shared/`, nor the Playwright config or `serve.mjs`, changed.

- Ruling 8's test failed against a build with the new guard removed (My account opened beside the panel), then passed with it.
- Verification after the review layer, alone on the machine: `npm run typecheck` passed; `npm test` 553 of 553; `npm run build` passed; vitest on `server-tests/users-client-routes.test.ts` and `invitation-page-text.test.ts` (the only server tests touching changed files) 16 of 16, the full `npm run test:server` not run, as no file under `server/` or `shared/` changed; Playwright, each file alone with `--output` in a temp folder: `user-detail.spec.mjs` 30, `users-invite.spec.mjs` 8, `administration.spec.mjs` 13, `account-state.spec.mjs` 14 passed in both `chromium` and `webkit-iphone`. Before the review layer, the first Chromium run of `user-detail.spec.mjs` had 2 failures (the race in the old No answer test, and an upper-case label in a new test's email), both fixed in the tests.

## Review Triage Log

One blind-hunter layer (subagent on `opus`, medium effort, Kevin's instruction) on the uncommitted diff; 14 findings.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | A role step kept open after the read can ask for the reverse change when the first one landed | medium, real | patched: the role step closes when the role read differs from the one it was opened on, with focus on the line |
| 2 | `confirmStep` does not check the last-administrator rule after the read | low | rejected: unchanged from before this round (a step opened before the Users read drops the count behaves the same); the server's `last_administrator` refuses it with its line |
| 3 | The read-first branch that closes a step is untested | low, real | patched: "No answer on a deactivation that landed, the read failing, then Sign out everywhere: …" |
| 4 | "Finding N" means two different lists | low, real | patched: code and tests say "ruling N", `deferred-work.md` "review finding N", `decisions.md` both |
| 5 | `emailUnchanged` can drift from `normaliseEmail` | low, real | patched: a vitest check in `users-client-routes.test.ts` |
| 6 | The invite client's paths are not checked against `shared/routes.ts` | low | rejected: outside ruling 11 (the users client); `invitationClient.js` does not export its paths |
| 7 | A new test pins the no-answer line staying, which is deferred as a defect | low, real | patched: that assertion removed, focus kept, with a pointer to the deferred entry |
| 8 | The email no-answer test lacks the sign-out test's end checks | low, real | patched |
| 9 | "Nothing happened" checks wait on `networkidle` | medium for the My account test, false for the others | patched the My account test: it imports the same module itself and waits two frames before checking; the others assert after a definite signal (the line or the dialog), and the reads they rule out would start synchronously before it |
| 10 | The My account guard leaves the menu open; session-ended case untested; matches any `aria-modal` | low | menu now closed on that path; the session-ended case shares the same check and `openInvite`'s pattern (rejected as a separate test); the document-wide match is the established pattern (rejected) |
| 11 | The spec record is incomplete; wording differs from the Intent | low, real | patched: notes above, status set at the end |
| 12 | The new wording row does not say where the line shows when a sign-out step closes | low, real | patched in `wording.md` |
| 13 | The title is not checked at a detail or on leaving | low | patched at a detail (`user-detail.spec.mjs` "Open: …"); leaving is a full page load (links), rejected |
| 14 | A deferred entry cites a line number | low, real | patched: names `USERS_READ_COLUMNS`'s `project_count` subquery |
