---
ticket: 7
title: 'Story 1.9, pull request 20, review round 1: four findings'
type: 'bugfix'
created: '2026-12-03'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Codacy and CodeRabbit left four findings on pull request 20 (story 1.9, SCRUM-80), each verified against the code by the orchestrator: (1) `InvitePanel.jsx`'s submit handler returns on `!live.current` before calling `onAccountChanged` for an `adminOnly` reply, so a panel closed before an `administrator_only` reply leaves the account menu offering "Invite a person" until a later read; the projects create form has the same ordering. (2) The account menu keeps the invite panel while `isAdministrator || inviteLinkShown` (D-10, review finding E12), but since Kevin's ruling of 2026-12-03 a demotion cancels the account's unused sent invitations, so the kept panel shows a cancelled link. (3) `wording.md`'s `access_changed` row does not say that past the session's kept time the answer is `not_signed_in`. (4) That a demotion cancels the account's sent invitations is not in `wording.md` (`invitation_unusable` row, `accountRole` summary) nor in `shared/routes.ts`'s `accountRole` summary.

**Approach:** One commit. (1) The session read for `adminOnly` (and, in the create form, the same-ordered `accountChanged`) runs whether or not the form is still mounted, as `signedOut`'s does; nothing is shown in a closed form. Browser test in `account-state.spec.mjs` with the invite's reply held until the panel is closed. (2) The panel is drawn only while `isAdministrator`; a role drop closes it even with a link shown, focus to the menu button; `onLinkShown`/`inviteLinkShown` removed. No new wording. "Demoted with link shown" pins the close and that the link then answers the "no longer works" page; the test of "Invite another person" on a kept panel goes, as the panel is no longer kept. Ruling (Claude, accepted on Kevin's instruction, 2026-12-03): D-10's exception for a shown link (E12) is withdrawn. (3), (4) Dated clarifications and amendments in the frozen `wording.md`, and the `accountRole` summary in `routes.ts`, matching `accountDeactivate`'s. Records: a round section in `decisions.md`; the deferred entry from `spec-1-9-demotion-cancels-invitations.md` marked done. `sprint-status.yaml` untouched.

</frozen-after-approval>

## Implementation Notes

- Worktree branch `claude/story-1-9-round-1-e10d3e`, cut from `story/1.9` at `34003c2ec5c56dbeb4cc78a7e2a56dce6801743e`. One-shot route; `story_key` left unset and `sprint-status.yaml` untouched (orchestrator's instruction).
- Each finding was checked against the code first; all four hold. Finding 1: `InvitePanel.jsx` returned on `!live.current` before the `adminOnly` read; `ProjectsPage.jsx`'s `CreateForm` had the same order for `adminOnly` and `accountChanged`.
- `site-studio/src/admin/InvitePanel.jsx`: the `adminOnly` session read moved above the `!live.current` return; `onLinkShown`, its ref and layout effect removed; comments updated.
- `site-studio/src/AccountMenu.jsx`: `inviteLinkShown` state and its setters removed; the panel is drawn only while `isAdministrator`; the closing layout effect no longer waits for a shown link.
- `site-studio/src/projects/ProjectsPage.jsx`: the `accountChanged` and `adminOnly` session reads moved above the `!live.current` return. The person cannot close the form while a create is sending (Cancel is disabled; a project link loads a new page), and a re-read that applies a role drop has already read the session, so this has no browser test of its own.
- `site-studio/shared/routes.ts`: `accountRole` summary names the cancelling, worded as `accountDeactivate`'s. No test compares route summaries with `wording.md`, and no generated API document is in the repository.
- `site-studio/browser-tests/account-state.spec.mjs`: new test "Demoted, acts first, panel closed before the reply" (the invite's POST held by `page.route` until the panel is closed with Escape; sent and closed from the keyboard for WebKit). "Demoted with link shown" now pins the close, focus on the menu button, no reload, and that the link then shows "This invitation link no longer works." (axe on that page). The test "Demoted with link shown, then Invite another person" is removed: no panel is kept after a role drop.
- The link names the sign-in server's http:// origin; the test opens its path and fragment on the https:// origin, as `invitation.spec.mjs` does (the first full run failed on `page.goto` of the raw link in both projects; fixed, then passed).
- Red run first (chromium, before the source change): both tests failed for the intended reasons (no session read after the late refusal; the panel still shown after the demotion's re-read).
- Records: dated amendments in the frozen `wording.md`; a round section in `decisions.md` plus dated pointers at D-10's E12 exception and two of spec 4's leftover notes; the deferred entry from `spec-1-9-demotion-cancels-invitations.md` closed. The frozen spec 4 story file (`stories/4-...md`) still describes the kept panel and the removed test; left unedited, as earlier rounds left frozen story files, and recorded for the orchestrator.
- Checks, in `site-studio/` after `npm ci --ignore-scripts`: `npm run typecheck` passes; `npm test` 495 passed; `npm run test:server` 994 passed in 60 files (the first two full runs each had one different 5-second timeout in an untouched client-requests test, `two-step-page-text.test.ts` then `invitation-page-text.test.ts`, while other work loaded the machine; both files passed alone, and the third full run passed); `npm run build` passes; Playwright `account-state.spec.mjs`, `invitation.spec.mjs` and `projects.spec.mjs` on `chromium` and `webkit-iphone`: 134 passed (output kept outside the repository).

## Review Triage Log

One layer, Blind Hunter (a context-free subagent on `opus`, medium effort, the owner's explicit instruction). Thirteen findings.

1. D-10's text and two of spec 4's notes in `decisions.md` still describe the kept panel — **low, patch**: dated pointers added.
2. The frozen spec 4 story file still describes the kept panel, `onLinkShown` and the removed test — **low, reject**: frozen story files are not edited in fix rounds; `decisions.md` records the change. Left for the orchestrator.
3. `InvitePanel.jsx`'s new comment said a late-reply invitation is always cancelled, but Escape can close the panel with no demotion — **low, patch**: comment reworded (live unless a demotion closed the panel).
4. The round record said the create form cannot be closed while sending, but a role drop closes it — **low, patch**: record reworded (a role-drop close has already read the session).
5. A re-read that closed the panel, then a late `adminOnly`, makes two session reads — **low, reject**: harmless and rare; recorded in `decisions.md`.
6. The new test counts any session read after release — **low, reject**: nothing else reads the session in that window, and the red run showed none without the fix.
7. The held route is not released in a `finally` — **low, reject**: a failing assertion fails the test either way; Playwright tears the page down.
8. No check that no refusal text is shown after the late reply — **false**: the panel is unmounted; there is nowhere to show it, and the test checks the panel stays gone.
9. Coverage of "Invite another person" after a role drop is gone — **false**: that path no longer exists; the removal is recorded.
10. This record unfinished — **false at commit**: written now.
11. D-8's decision row names only deactivation — **low, reject**: its extension is recorded in D-8's body (2026-12-03).
12. "The account's unused invitations" could mean invitations to it — **low, reject**: the brief asks to match `accountDeactivate`'s wording; changing both is a wording change for Kevin.
13. Long inline amendments in `wording.md` table cells — **low, reject**: the brief asks for dated inline marks.

