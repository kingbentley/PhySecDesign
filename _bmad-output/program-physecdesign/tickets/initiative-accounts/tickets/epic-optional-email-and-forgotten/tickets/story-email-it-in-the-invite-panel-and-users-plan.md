---
ticket: 9
title: 'Story 1.17, spec 9: "Email it" in the invite panel, and Users'
type: 'feature'
created: '2026-12-17'
status: 'done'
route: 'dispatch'
baseline_revision: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-optional-email-and-forgotten/wording.md'
---

> **Handles a secret in the page (an invitation's link), so build with an Opus implementer; it sets no server rule. Owns criteria 4 and 15.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The invite panel can only copy, and Users has no words for a link nobody issued.

**Approach:** A second button beside Copy link, and one label. Builds to D-10, D-16.

## Boundaries & Constraints

**Always:**
- The panel learns whether email is working from the settings read, made when a link is shown. A failed read means no button. The button shows only when it is working.
- The link stays on screen, selectable and copyable, before, during and after a send. Sending holds only the new button.
- Its status line is its own, apart from Copy's. Deferred row 1375 is taken here for this panel: a copy result older than the last press is dropped.
- A reply that arrives after the panel closed, or after "Invite another person", is ignored. A lost session, a demotion and `account_changed` behave as the invite does.
- Users' "Issued by" shows "Forgot password" for a null issuer in Unused links.
- Activity needs no code: check its new kinds on the page.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change a server file; store the link; send it anywhere but `invitationEmail`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Email an invitation (4) | real actions with the stand-in | "Sent to …"; the message's link is the link shown, and opens the invitation | N/A |
| Email off | a link shown | no button; copying as before | N/A |
| Refused, no answer (15) | the stand-in refuses; hangs | each line; the link still copies | N/A |
| Our own server does not answer; updating | answered by the test | each line; the link still copies | N/A |
| Over the limit, key, off meanwhile (20) | answered by the test | each line | email_limit and others |
| Cancelled from Users meanwhile | the panel open | the refusal's text | invitation_cancelled |
| Again | pressed twice | "Email it again"; two messages | N/A |
| Unused links | an emailed link live | "Forgot password"; Cancel works | N/A |
| Activity | after the flows | the new entries' Who, What and Detail | N/A |

## Code Map

`src/admin/InvitePanel.jsx` (251–300), `src/admin/invitationClient.js`, `src/admin/invitation.css`, `src/admin/usersClient.js` (615–645), `browser-tests/email.spec.mjs`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The code above.
- [x] Extend `tests/invitation-client.test.mjs`, `tests/users-client.test.mjs`.
- [x] `npm run typecheck`, `npm test`, `npm run build`; `email`, `users-invite`, `users-links` browser files in both projects.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 3 (2026-12-17)

- In scope, D-28's page part, in `src/admin/UserDetail.jsx`: `landedCheck` counts an Issue as done only for a link with an issuer (`issuedBy` not null), and the open link panel stays while its own link is live. The server part is build 5's. Add a test of an emailed link appearing while an Issue's reply is lost.
- `usersClient.js` `unusedLinks` passes a null `issuedBy` on and the cell is empty until this build words it.

## Notes from build 6 (2026-12-17)

- `invitationEmail` answers `{ outcome, status, recipient }`, never the service's words. `recipient` is null only when the installation object stopped during the send, and the outcome is then `unconfirmed`: word that case without an address.
- `email_off` also answers an Email group changed and tested again during the press; pressing again works. No new text is needed.
- The route takes `{ accountId, secret }` and refuses a malformed secret `invitation_unusable`. Every press that reaches the service counts one message, whatever the service answers (limits 11, 25 and 26).

## Notes from build 7 (2026-12-18)

- Put this build's browser tests that need email in `browser-tests/email.spec.mjs`: it is the only file that turns email on, its administrator and stand-in are made in `beforeAll`, its `afterEach` puts email off, and its requests count under address 12 of `test-addresses.mjs`.
- Email is on only on `signInServers(project)[1]`, which other files share. Turn it on with the file's `turnOn`, make it working with a test message, read messages with `standIn.messagesTo(recipient)`, and shape replies with `answer(recipient, { status, body, hang, hold })` and `release()`.
- Keep the file under 100 messages an hour for each project (about 6 after build 7) and "Forgot password" requests under 10 an hour for an address.
- Generated keys and secrets are never printed: compare as booleans, as `holdsKeyPart` does.
- The invite panel's deployment key line is `SETTINGS_MESSAGES.email.deploymentKey` in `src/admin/settingsClient.js`: import it, do not copy the text.

## Notes from build 8 (2026-12-18)

- `email.spec.mjs` now has 13 tests and causes about 10 messages a run for each project: keep the file under 100 an hour. Its "Forgot password" tests use `useOwnAddress` and make at most 2 requests an address a run.
- Helpers there to reuse: `accountWithTwoStep` (an invited standard account with two-step verification on), `makeWorking(origin)` (a test message through the API) and `resetLinkIn(origin, recipient)` (the reset link in the stand-in's last message, never printed).
- The Users page's "Issued by: Forgot password" for an emailed link can start from the set-up of the test "Forgot password to a new password".

## Review Triage Log

Reviewers, each on `opus` at medium effort: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V), and a reader for the link and other secrets only (S). The diff reviewed was taken against `b2c2d4b`.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E1 | `emailLink` has no `catch`: a rejecting `onSessionLost` leaves no line and an unhandled rejection | low | The invite form's own submit (`InvitePanel.jsx`, about 165–172) has the same `try`/`finally` without `catch`; the page's `onSessionLost` was not shown to reject. The spec asks that these replies behave as the invite does | rejected (low, unlikely; adds a branch) |
| B2, E3 | An accepted reply with a null recipient reads "no answer" | false | Build 6's note: `recipient` is null only when the object stopped during the send, and the outcome is then `unconfirmed`, which has its own line | rejected |
| B3, S-L4 | `invitationSecretOf` returns the whole link when it has no `#` | false | A link reaches the panel only through `inviteOutcome`, which accepts it only when it ends in `/invite#` and 43 characters; even so it would go only in the same route's body | rejected |
| B4 | The settings read ignores a lost session or demotion | false | The spec: "A failed read means no button". The next press meets the session's refusal and behaves as the invite does | rejected |
| B5 | Copy's status line sits after "Email it" in the row | low | True of the markup; moving it would shift "Email it" each time a copy result shows. Cosmetic | rejected |
| B6 | No test that the two status lines are independent | low | No assertion of the email line after a copy, or of the copy line after a send | patch (test) |
| B7, V1 | "Email it"'s `not_signed_in` and `administrator_only` replies are untested in the panel | medium | The unit test compares only `emailOutcome` with `inviteOutcome`; only `account_changed` is routed in the browser, so dropping the `signedOut` branch or `adminOnly` from `onAccountChanged`'s condition would pass | patch (test) |
| B8 | `account_changed` and `administrator_only` read "Not saved: …" after a send | low | `wording.md` has no "Not sent" line for them and allows no new text; the spec says they behave as the invite does, so the invite's lines are reused. Raised for the orchestrator | rejected (raised) |
| B9 | `landedCheck`'s positive case (an administrator's link after a lost Issue) has no new test | false | Covered by the existing `user-detail-security.spec.mjs` "No answer on Issue, landed", which passed on the final tree in both projects | rejected |
| B10 | The user detail's waiting line does not say an emailed link was asked for | low | No such line in `wording.md`; D-28's page part asks only that an emailed link never shows an Issue done. Raised for the orchestrator | rejected (raised) |
| B11 | A whole settings read for one boolean | false | The spec: "The panel learns whether email is working from the settings read" | rejected |
| B12 | The reviewed diff leaves out the spec file | false | By design: the diff is the code under review | rejected |
| E2 | `two_step_setup_required`, `invalid_input`, `origin_refused` read "Not known whether it was sent" | false | `wording.md`: "No answer from this installation, or any other failure" takes that line | rejected |
| E4 | Email turning on while the link is shown never brings the button | false | The spec: the read is "made when a link is shown" | rejected |
| E5 | An Issue that landed and was then replaced by an emailed link is not shown done | low | D-28 (a)'s ruled trade-off: the no-answer line, which says to read the person again, stays | rejected |
| V2 | None of the browser tests had run when reviewed | true | The machine had no memory for the test servers; see the Build Record | checks |
| V3 | After Close or "Invite another person", the "reply ignored" assertions pass with or without the `live` guard | low | The unmounted part shows nothing either way; the guard has no visible effect to assert | rejected |
| S-L1 | A demotion, lost session or two-step set-up closes the panel and the link with it | false | Existing, ruled behaviour (D-9, story 1.10's D-17 (a)), unchanged here | rejected |
| S-L2 | Close or "Invite another person" does not cancel a send under way, so the message may still go | low | The message goes to the invitation's own email, as pressed; nothing reaches the page. D-10 forbids emailing after the panel closed, which a press before closing does not do | rejected (reported) |
| S-L3 | CI keeps traces and reports of failed runs for 14 days, which can hold generated links | pre-existing | Already deferred after build 8 (its finding 21, with build 7's line on test keys) | defer (already recorded) |

## Build Record (2026-12-18)

- **Base:** `b2c2d4b` on `story/1.17`, branch `claude/story-1-17-build-9-852c0e`. The frontmatter's `baseline_commit` stays the spec's own base; the review diff was taken against `b2c2d4b`. The step-03 subagent ran on `opus` at its usual effort (the brief: this build handles an invitation's link) and made the review fixes in one round. Every reviewer ran on `opus` at medium effort. `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule). No server or `shared/` file changed.
- **Tests first:** the new unit tests failed on the missing exports and on `issuedBy` being undefined. The three new `users-invite` and `users-links` tests failed on a build of the old code in chromium: "Email off" (no settings read), "Copy result order" (the older "Copied" shown) and the D-28 test (the no-answer line cleared). The browser servers serve `dist`, so the old code was built for that run and the new code built again after. The new `email.spec.mjs` tests were not run on the old code, to spare the stand-in's messages.
- **How the panel learns email is working:** `readEmailWorking` reads the settings when a link is shown; only `email.working === true` shows "Email it"; any other answer, a failed read included, shows none.
- **Late replies and older copies:** both "Invite another person" and Close unmount the link's part, which clears its `live` flag: a reply after that changes nothing on the page, while the session reads after `not_signed_in`, `administrator_only` and `account_changed` still run, as the invite's do. Each Copy press takes a number; a result whose number is not the latest, or that comes after the part unmounted, is dropped (deferred row 1375, this panel only).
- **Earlier tests changed:** none; only additions. One new test was corrected after the first chromium run: "Email off" in `users-invite.spec.mjs` removed its route while the routed settings read was still being answered (`waitForLoadState("networkidle")` returns at once once the page has been idle), so the read failed intermittently with "Route is already handled". It now waits until the read has been answered.
- **Matrix rows and tests:** Email an invitation (4): `email` "Email an invitation". Email off: `users-invite` "Email off (story 1.17, spec 9)". Refused, no answer (15): `email` "Refused, not confirmed, cancelled meanwhile". Our own server does not answer; updating: `email` "Answered by the test". Over the limit, key, off meanwhile (20): the same test. Cancelled from Users meanwhile: `email` "Refused, not confirmed, cancelled meanwhile". Again: `email` "Email an invitation" (two presses, two messages; a press while sending sends nothing). Unused links and Activity: `email` "Unused links and Activity". Also: lost session and demotion, `email` "Session and role, answered by the test"; D-28's page part, `users-links` "Emailed link while an Issue's reply is lost"; deferred row 1375, `users-invite` "Copy result order".
- **Messages:** `email.spec.mjs` now causes about 21 messages a run for each project, 11 of them this build's, and 2 "Forgot password" requests under the new test's own address.
- **Checks (final tree):** `npm run typecheck` passed; `npm test` 1324 of 1324; `npm run build` passed. Chromium, the three files together: 45 of 46 (the "Email off" fault above), then `users-invite.spec.mjs` alone 14 of 14 after the fix. Webkit-iphone, the three files together after the fix: 46 of 46 (4.4 min). `email.spec.mjs` alone twice more in each project: 18 of 18 each time (three runs per project in all). `user-detail-security.spec.mjs` "No answer on Issue, landed": passed in both projects. `npm run test:server` was not run: nothing it covers changed.

## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

- "Email it" refused `account_changed` or `administrator_only` shows the invite's "Not saved: " line: kept as built. The spec says these behave as the invite does and `wording.md` has no "Not sent" text for them; the session read that follows usually replaces the page or closes the panel. Told to the product owner, who may ask for "Not sent: " as build 7 uses for the test message.
- Every line but the accepted one is in the danger colour, the "Not known whether it was sent" lines included: kept as built, as Copy's failure line.
- The user detail page's waiting line does not say a link was emailed: agreed, there is no wording for it; Unused links names it "Forgot password".
- "Email it" as a secondary button, and a 25-second deadline (Settings' test message has the same): agreed.
- Secrets note L2, a press under way when the panel closes still sends its message and the reply is ignored: accepted as built, not deferred. The message goes only to the invitation's own email, as pressed (D-10).
- The rejected findings (no `catch` around the send, accepted with a null recipient, the settings read's rules, the copy line's place, other refusal codes): rejections upheld.
- The first chromium run of the three files was 45 of 46, from a fault in the new "Email off" test, fixed; chromium then ran `users-invite.spec.mjs` 14 of 14 and `email.spec.mjs` 18 of 18 twice, but not `users-links.spec.mjs` again, whose file did not change after its passing run: accepted.
- The new `email.spec.mjs` tests were not run on the old code, and the three other new browser tests ran on the old build in chromium only: accepted.
- `baseline_commit` stays the spec's own base: agreed, as in builds 1 to 8.
