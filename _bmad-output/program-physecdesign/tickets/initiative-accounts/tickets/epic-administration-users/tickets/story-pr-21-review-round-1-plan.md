---
ticket: 9
title: 'Story 1.10, pull request 21, review round 1: twelve findings fixed, one deferred'
type: 'bugfix'
created: '2026-12-04'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/decisions.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-administration-users/wording.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** CodeRabbit and Codacy reviewed pull request 21 (story 1.10, SCRUM-90); the orchestrator checked each finding and ruled (Claude, accepted on Kevin's instruction, 2026-12-04). In `UserDetail.jsx` an in-place read updates the person but not the Name and Email fields, so Save can undo another administrator's change (1); a confirmation step that no longer fits the person stays open when a read other than Confirm's installs a new person (2); a save's success overwrites a field edited while it was pending (3). The invite panel's refused projects group exposes no invalid state on a role that supports `aria-invalid` (4). `dateParts` builds an `Intl.DateTimeFormat` per call (5). Two browser tests race: `menuOffersAdministration` counts once (6); a Save in the "No answer, then the read fails" test is pressed while the automatic read may be under way (7). `accepted-limits.md` has four stale rows (8 to 10); `wording.md`'s D-4 record does not say the cap selects in NOCASE order (11). Codacy flags `STATE_ICONS[kind]` (12). One finding is deferred: `lastAdministrator` mixes the detail's role with the Users read's possibly older count.

**Approach:** Verify each against the code, then fix as ruled. (1) An in-place read refreshes a field still equal to the previously stored value and keeps an edited one. (2) Every read that installs a person closes a step that no longer fits it (Deactivate or Sign out everywhere for a deactivated person; a role step whose role changed since it opened), keeping a fitting one. (3) A success adopts the server's value only into a field still holding what was sent. (4) The invalid state on an element whose role supports `aria-invalid`, `aria-describedby` kept. (5) One formatter per option set. (6), (7) Retrying assertion; wait for busy to clear. (8) to (11) Records corrected; (9) only if the code binds the invite page. (12) A `Map`. Browser tests for 1 to 3 (and 4 if practical); a round section in `decisions.md`; deferral in the spec's `deferred-work.md` and `accepted-limits.md`. No change to `server/` or `shared/`; one commit, not pushed; `sprint-status.yaml` untouched.

</frozen-after-approval>

## Implementation Notes

- Worktree `charming-cohen-48fb27`, branch `claude/charming-cohen-48fb27`, cut from `story/1.10` at `d185a55`. One-shot route (no intent gaps, nothing irreversible, small); `story_key` left unset and `sprint-status.yaml` untouched (a review round inside story 1.10). `bmad-quick-dev` is not in this install; `bmad-build`'s one-shot route instead.
- Every finding was checked against the code first; all twelve held. Finding 9: `invite` declares `bindsAccount: true` and takes `accountId` (`shared/routes.ts`, `shared/invitation.ts`); `server/installation/gate.ts` refuses `account_changed` when the page's account is not the session's; `server-tests/invitation-projects.test.ts` "Binding" pins it.
- Findings 1 to 3 (`src/admin/UserDetail.jsx`): every read installs the person through a new `install`, which keeps a ref of the person as last installed (`personNow`) and of the open step (`stepNow`, with `stepRole`, the role a role step opened on), so it can compare as the read answers. A read in place refreshes a field still equal to the stored value and keeps an edited one. A step that no longer fits closes; focus in it goes to the section's control (Change role, or the Account button), except on Confirm's own read, which places focus on its line (`stepFocus: false`, added after the review layer). Confirm's read-first branch now tests `stepNow.current !== kind` instead of comparing roles itself. `send`'s success adopts the server's value only into a field still holding what was sent, and keeps `personNow` in step with `mergeEntry`. `setConfirm` is called only through `setStep`.
- Finding 4 (`src/admin/InvitePanel.jsx`): each project's inner `fieldset` is `role="radiogroup"`, named by its legend through `aria-labelledby`; while the line shows, each chosen one is `aria-invalid` and described by the line (after the review layer: chosen ones only, not those left at Not added). `users-invite.spec.mjs`'s `projectChoice` helper now finds radio groups.
- Finding 5 (`src/admin/usersClient.js`): `formatterFor` keeps one formatter per `timeZone`/with-time key in a module `Map`.
- Finding 6: `menuOffersAdministration` in `account-state.spec.mjs` takes the expected answer and asserts with a retrying `toHaveCount` in the open menu; eleven callers updated. On Kevin's instruction (2026-12-04, during the round) `administration.spec.mjs`'s copy was changed the same way, with its four callers (one `expect.poll` around it became the retrying assertion). `user-detail.spec.mjs`'s copy is only used inside `expect.poll` and is left.
- Finding 7: the "No answer, then the read fails" test waits for `aria-busy` to clear before the press.
- Findings 8 to 11 and the deferral: `accepted-limits.md` (story 1.2 row 10, the DW 52 line, story 1.8 row 18 closed in place as story 1.10 rows 20 and 25 were, its "Not checked" bullet removed, story 1.10 row 1 reworded, new row 31, story 1.10's count 31; story 1.8's count left at 26, as the earlier in-place closings left theirs). The spec folder has no `deferred-work.md`; the deferral is in `_bmad-output/implementation-artifacts/deferred-work.md` under a new section, as the whole-story review's were. `wording.md`'s "Beyond the cap" row: description only, the notice unchanged.
- Test first: the four new `user-detail.spec.mjs` tests ("Read again refreshes an untouched field", "A step that no longer fits closes on a read", "A role step closes on a read …", "Edited while saving") each failed in Chromium against `HEAD`'s `UserDetail.jsx` at the assertion for their finding, then passed with the fix.
- No on-screen text was added or changed. No file under `server/` or `shared/` changed, so no server tests were run. `node_modules` was installed in this worktree with `npm ci` (npm held back the `workerd` and `esbuild` install scripts; the build and the browser servers work without them).
- Files: `site-studio/src/admin/UserDetail.jsx`, `InvitePanel.jsx`, `usersClient.js`, `UsersTable.jsx`; `site-studio/tests/users-client.test.mjs`; `site-studio/browser-tests/user-detail.spec.mjs`, `users-invite.spec.mjs`, `account-state.spec.mjs`, `administration.spec.mjs`; `_bmad-output/specs/spec-story-1-10-administration-users/decisions.md`, `wording.md`; `_bmad-output/implementation-artifacts/accepted-limits.md`, `deferred-work.md`, and this file.
- Verification, alone on the machine: `npm run typecheck` passed; `npm test` 554 of 554; `npm run build` passed. Playwright with `--output` in a scratch folder outside the repository: Chromium `user-detail.spec.mjs`, `account-state.spec.mjs` and `users-invite.spec.mjs` 56 of 56 before the review layer; after its patches, Chromium `user-detail.spec.mjs`, `users-invite.spec.mjs` and `administration.spec.mjs` 55 of 55 (`account-state.spec.mjs` was not changed by those patches and not run again in Chromium), and `webkit-iphone` on all four files 69 of 69. No flake was seen.

## Review Triage Log

One blind-hunter layer (subagent on `opus`, medium effort, Kevin's instruction) on the uncommitted change; 13 findings.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | This spec records nothing of the fix | low, real | patched: these notes; status set at the end |
| 2 | `decisions.md` row 6 says `administration.spec.mjs` was not changed, but it was | false by the time it was read | the file was changed on Kevin's instruction during the review and the row had already been updated |
| 3 | No test reaches `install`'s focus move to the section's control | low | rejected: the move is the final focus only when a read the person did not start (the session-ended dialog's) closes a step they had focus in; Read again and Confirm each place focus afterwards. The step heading is a child of its group in `Step`, in the same file |
| 4 | Confirm's read-first can move focus twice (control, then line) | maybe-false, low | patched anyway, cheaply: Confirm's read passes `stepFocus: false`, so `install` requests no focus of its own there |
| 5 | A step closed by a plain Read again gives no reason | low | rejected: the chips and controls show the new state, and a line would be new text needing a wording ruling; recorded here |
| 6 | Findings 1 and 3 are tested for Name only, not Email | low | rejected: Email takes the same two lines as Name in `install` and `send`; an Email test needs a held, confirmed email change, more than the cover it adds |
| 7 | Every project's radio group is marked invalid, including those left at Not added | low, real | patched: chosen ones only; the test checks one left at Not added is not marked |
| 8 | The formatter test does not check reuse; the viewer's zone is fixed at first use | low | rejected for the test (the output check is what matters); the zone note added to the JSDoc |
| 9 | `accepted-limits.md` still asks whether a whole-story review of story 1.10 exists | low, real | patched: the bullet now says it exists and only row 26 was not re-checked |
| 10 | The deferred item has no Jira task | low | not done: Jira changes are outside this session; for the orchestrator |
| 11 | The deferral misses that a closed role step can move focus to a disabled Change role | low, real | patched: added to the deferred entry and row 31 |
| 12 | "Untouched" means equal to the stored or sent value; typed back to it counts as untouched | low, real | patched: said in `install`'s comment |
| 13 | `wording.md`'s "Beyond the cap" label column now holds a long explanation | low | rejected: cosmetic in a record; the text on screen is unchanged |
