---
ticket: 6
title: 'Story 1.9 whole-story review: fix the accepted findings'
type: 'bugfix'
created: '2026-12-03'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-9-installation-roles-deactivation-and-the-last-administrator/SPEC.md', '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-installation-roles-deactivation/decisions.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Four findings accepted from a whole-story review of story 1.9: (1) `accountStore.ts` `changeName` raises `users.version` on a save of the name the account already has, so an administrator's role change, deactivation or reactivation from the earlier version is refused `user_changed` though nothing changed (D-3: the version is raised by a change of name); (2) no test pins D-8's "nothing else changes" for the marker floors and the sign-in failure counts; (3) `AccountMenu.jsx`: when a session read drops the role while the menu is open with focus on "Invite a person", focus falls to the page; and `openInvite` may mount the panel and send the use ping after the role dropped while its code was loading; (4) comments left stale by D-2 (`access_changed` for a session ended by deactivation) and by `user_changed` now answering deactivation and reactivation too.

**Approach:** (1) The update matches only a different name (`AND name IS NOT ?`), the reply unchanged; a route test and the store test's version sweep pin it. (2) A test only: a password change and a wrong password before the deactivation, the tables compared after the deactivation and after the reactivation. (3) A stable ref callback notes that the item had focus when it was removed and a layout effect returns focus to the menu button when focus fell to the page; `openInvite` checks the current role through a ref after its request check; a browser test for the focus. (4) Comments reworded; no message text changed. One commit, nothing pushed.

</frozen-after-approval>

## Implementation Notes

- `bmad-quick-dev` is not installed in BMAD 6.12.4; `bmad-build` took its one-shot route (no intent gaps, nothing irreversible, small). Written in the worktree `story-1-9-review-1`, not the main checkout.
- Finding 1 reverses story 1.9 spec 1's build note 2 ("every successful rename raises the version, even one to the same text"), which the review rejected as a reading of D-3. The frozen spec files are unchanged.
- Files: `server/installation/accountStore.ts` (finding 1's `AND name IS NOT ?`; header comment), `server-tests/account-admin-routes.test.ts` and `server-tests/account-store.test.ts` (finding 1), `server-tests/account-deactivation.test.ts` (finding 2), `src/AccountMenu.jsx` and `browser-tests/account-state.spec.mjs` (finding 3), `server/api/handlers.ts`, `shared/refusal.ts`, and after the review layer `server/installation/invitationStore.ts`, `projectStore.ts` and `signInStore.ts` (finding 4). All under `site-studio/`.
- Tests first: finding 1's route test and changed store test failed before the fix (version 2 and 3 where 1 and 2 were expected). Finding 2's test passed at once, as expected for a test-only finding (it needed a known address so the address count is raised). Finding 3a's browser test failed before the fix (focus "inactive" on the menu button). Finding 3b's browser test failed against a build with the new guard removed (the menu closed); without the guard the panel is still never drawn for a standard user (its render condition and the role-drop effect), and the use ping is held back by the page-open ping's minute, so the menu staying open is the only deterministic sign the guard ran.
- `account-store.test.ts`'s version sweep pinned the old reading (the same text raising the version); it now pins the new one.
- After the commit (orchestrator's run in both projects): the loading test failed in `webkit-iphone` at the menu button's focus. Cause, confirmed by a diagnostic run: WebKit does not focus a button that is tapped or clicked, so after choosing "Invite a person" focus was on the page body (Chromium: on the item); no focus was lost when the item went, and nothing moved it. The test now chooses the item from the keyboard (focus, Enter), so it means the same in both browsers. The component was not changed: a tap that never gave the item focus loses none, and moving focus to the menu button after a tap on a touch device was not asked for. The focus test ("with the menu open and focus on Invite a person") passes in WebKit because it focuses the item by script, which WebKit honours.

## Review Triage Log

One blind-hunter layer (subagent on `opus`, medium effort) on the uncommitted diff; 8 findings.

| # | Finding | Verdict | Outcome |
|---|---|---|---|
| 1 | Other store headers still say the gate refuses only `not_signed_in` | low, real | patched: `invitationStore.ts`, `projectStore.ts`, `signInStore.ts`; `twoStepStore.ts`'s already names `access_changed` (false there) |
| 2 | The reversal of build note 2's reading of D-3 is not recorded where Kevin can overrule it | low, real | recorded here in Implementation Notes; the frozen spec files are left unchanged, as the brief says; reported to the orchestrator |
| 3 | The `openInvite` guard is untested | low, real | patched: a browser test that holds the panel's code, demotes, re-reads and releases; red without the guard |
| 4 | A role dropped during the load gives no feedback | false | the menu stays open without "Invite a person" and focus returns to its button (3a); D-10 asks for nothing more |
| 5 | This spec lacks files, verdicts and the review outcome | low, real | patched |
| 6 | The D-8 test's wrong password checked only "not 200" | low, real | patched: pins 401 `signin_failed` |
| 7 | The D-8 test checks rows, not behaviour after reactivation | low | rejected: identical rows decide the next attempt identically; the brief asks for the snapshot |
| 8 | The focus test sets focus by script, not the keyboard | low | rejected: the fix keys on which element had focus, not how it got there |
