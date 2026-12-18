---
title: 'Story 1.17, spec 9: "Email it" in the invite panel, and Users'
type: 'feature'
created: '2026-12-17'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2c4c7e0'
story_key: '1-17-optional-email-and-forgotten-passwords'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-17-optional-email-and-forgotten-passwords/wording.md'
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

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] Extend `tests/invitation-client.test.mjs`, `tests/users-client.test.mjs`.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `email`, `users-invite`, `users-links` browser files in both projects.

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
