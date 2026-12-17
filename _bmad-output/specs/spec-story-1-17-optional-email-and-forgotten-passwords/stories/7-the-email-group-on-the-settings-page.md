---
title: 'Story 1.17, spec 7: The Email group on the Settings page'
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

> **Handles a secret in the page (the service key as it is typed), so build with an Opus implementer; it sets no server rule. Owns criterion 1.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** Nothing on screen sets email up.

**Approach:** A fourth group built as the Maps group is, with the test message, and the browser tests' stand-in service. Builds to D-11, D-14, D-16, D-18.

## Boundaries & Constraints

**Always:**
- The group sits between Sign-in and Maps. Off hides the sender and key. The key field behaves as the map key's: `type="password"`, `autocomplete="new-password"`, never in pending input or storage, emptied once a save is sent.
- The page's checks come from `shared/email.ts`. States, failures, test results and the notice are `wording.md`'s, word for word. The service's words are drawn as text.
- "Send a test message" shows only when the group is saved as on; with unsaved changes it is held, with the reason beside it. After a test the group's state is the one in the reply, never worked out from "accepted", and the fields stay as entered. The test button is held while the group's save is in flight, and Save while a test is.
- `browser-tests/email-stand-in.mjs`: a small HTTP server on a port fixed for each project's second sign-in server, started by the test file, whose answers a test chooses and whose messages it reads. `serve.mjs` passes `EMAIL_STAND_IN` to that server alone.
- New `browser-tests/email.spec.mjs` is the only file that turns email on. It uses an administrator of its own, as `two-step-everyone.spec.mjs` does; puts email off after every test; checks at the end that it is off. It takes a number in `test-addresses.mjs` and sends that address, so builds 8 and 9 stay under the 10 an hour; all its tests together stay under 100 messages.
- Shared classes and parts (standing rules 16 and 17); the notice and state lines reuse the Maps group's classes. The notice is the Maps group's markup without the bold lead.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change a server file. Under `browser-tests/`, `serve.mjs` and `playwright.config.mjs` change for the stand-in only.
- Show a saved key, or keep one in the page after a save.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Turn email on and off (1) | real actions | the change sentences; "not in use yet"; off again | N/A |
| Test accepted | the stand-in answers 200 | the accepted line with the address; "Email is working" | N/A |
| Test refused | 403 with words holding `<b>` | the words as plain text; email not working | N/A |
| Not confirmed | the stand-in hangs | the button held; the line after 10 seconds (the test's own time limit is longer) | N/A |
| Accepted, but the group was changed meanwhile | the reply's group is newer and not working | the accepted line; not "Email is working" | N/A |
| Stale test; email off meanwhile; our own server does not answer | each | each line | settings_changed, email_off |
| Sender, key, key needed | wrong values | each field's line; nothing sent; focus on the first | N/A |
| Stale save | another save meanwhile | "Not saved: …" and Reload | settings_changed |
| Deployment key refusal, plain `http:` address, limit | the reply answered by the test | each line | N/A |
| Phone and keyboard | WebKit iPhone; Tab order | usable; axe clean; `expectSharedClasses` | N/A |

## Code Map

`src/admin/SettingsPage.jsx` (60–160, 234, 645–685), `src/admin/settingsClient.js` (20, 43–125), `src/admin/settings.css`, `browser-tests/serve.mjs`, `browser-tests/playwright.config.mjs`, `browser-tests/test-addresses.mjs`.

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The code above.
- [ ] Extend `tests/settings-client.test.mjs`, `tests/browser-serve.test.mjs`.
- [ ] `npm run typecheck`, `npm test`, `npm run build`; `email.spec.mjs` and `settings.spec.mjs` in both projects.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 1 (2026-12-17)

- `changeSentence` in `src/admin/SettingsPage.jsx` has no words yet for `email_service`, `email_sender` and `email_service_key`, and answers an empty string for them.
- The group's input and reply schemas are in `shared/settings.ts`; the services, names and field rules are in `shared/email.ts`.

## Notes from build 2 (2026-12-17)

- After a stop the test message's reply holds only the outcome; `status`, `words`, `recipient` and `email` are null. Read the group again then.
- On this route, treat `internal_error` like no answer: "Not known whether the message was sent". A connection lost to the object ends there.
- A key refusal of the test (`deployment_key_*`) also sets the last failure, and that reply has no group: read the group again to show it.
