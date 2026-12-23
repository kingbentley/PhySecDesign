---
ticket: 7
title: 'Story 1.17, spec 7: The Email group on the Settings page'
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

- [x] Tests first, run failing.
- [x] The code above.
- [x] Extend `tests/settings-client.test.mjs`, `tests/browser-serve.test.mjs`.
- [x] `npm run typecheck`, `npm test`, `npm run build`; `email.spec.mjs` and `settings.spec.mjs` in both projects.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 1 (2026-12-17)

- `changeSentence` in `src/admin/SettingsPage.jsx` has no words yet for `email_service`, `email_sender` and `email_service_key`, and answers an empty string for them.
- The group's input and reply schemas are in `shared/settings.ts`; the services, names and field rules are in `shared/email.ts`.

## Notes from build 2 (2026-12-17)

- After a stop the test message's reply holds only the outcome; `status`, `words`, `recipient` and `email` are null. Read the group again then.
- On this route, treat `internal_error` like no answer: "Not known whether the message was sent". A connection lost to the object ends there.
- A key refusal of the test (`deployment_key_*`) also sets the last failure, and that reply has no group: read the group again to show it.

## Review Triage Log

Four reviewers, each on Opus 5.5 (`opus`) at medium effort: blind hunter (BH), edge case hunter (EC), verification gap (VG), and a reader for the service key alone (KY). They reviewed the diff against `f18a328`, this build's base. Verdicts are this session's, made after reading the code each finding cites.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | BH, KY: `watchRequests` keeps whole save bodies, key included. `toHaveLength` and `toMatchObject` on them would print the generated key if they failed | medium | patch | Playwright prints the received value on failure, and the brief's rule says no key goes into test output. Bodies are now kept without the key. |
| 2 | BH: the line "Saved key ending in …" stays when another service is chosen, though that key will be dropped (D-13) | low | patch | `EmailGroup` drew it whenever `stored.key` existed. Now it is drawn only when the saved key is kept. A direct correction. |
| 3 | EC: the read made after a stopped test or a key refusal can answer after a newer save and overwrite the state lines with older ones | low | patch | `readEmailState` applied any answer. It now applies only an answer of at least the shown version. One comparison. |
| 4 | KY: `checked` holds the typed key and stays reachable through the whole save, the session-lost read included, by a closure and a use after the `await` | low | patch | In memory only, but longer than "the request being sent". `sentKey` is now taken before the await, and nothing after it holds the key. |
| 5 | BH: `emailTestOutcome`'s JSDoc says "or never null otherwise" | low | patch | The wording is garbled. Corrected. |
| 6 | BH: the client tests check only `sender` against the other groups, and the shared refusal loop leaves `email` out | low | patch | Test-only. The check now covers all three fields, and the Email group's refusals are covered. |
| 7 | VG: a test whose reply holds `email: null` (after a stop) re-reads the group, and no test covers it | medium | patch | Deleting `else await readEmailState()` left every test green. A routed case was added. |
| 8 | VG: a test refused `not_signed_in` should show the session dialog and keep "Not sent: …" after signing back in, and no page test covers it | medium | patch | Unit tests stop at the mapping. A browser case was added, following `settings.spec.mjs`'s session-lost test. |
| 9 | KY: a browser may offer to save the key in its password manager (a password field in a submitted form, next to an email-like field) | medium | defer | This repeats story 1.15's map key pattern, which the spec says to follow (`type="password"`, `autocomplete="new-password"`). Changing it changes both groups. A line is proposed for `deferred-work.md`. |
| 10 | KY: a failed test's Playwright trace and report hold the generated key (fill actions, request bodies), and CI uploads them for 14 days | low | defer | Pre-existing pattern: `settings.spec.mjs` does the same with the map key. The keys are generated and reach only the local stand-in. A line is proposed for `deferred-work.md`. |
| 11 | BH: Off deletes the key and the sender with no confirmation, unlike Maps' Remove key | low | reject | `wording.md` has no dialog text, and new text is Ask First. D-13 rules that Off deletes them. Raised to the orchestrator. |
| 12 | BH: a key of spaces only counts as empty and keeps the saved key silently | low | reject | Nothing usable is typed. With no saved key, "Enter the key for this service." is shown. Rarely met, and a fix adds a branch. |
| 13 | BH: Reload is not held during a test | false | reject | Reload shows only on a stale status, and a test starts by clearing the status, so Reload is not drawn during a test. |
| 14 | BH: an unknown failure outcome reads "the service key could not be read" | false | reject | `shared/email.ts`'s failure is a strict union of refused, unconfirmed and `not_prepared`. The read's schema refuses anything else. |
| 15 | BH, EC: the stand-in misfiles a string `to` | false | reject | `server/email/resend.ts` always sends `to: [message.to]`. The stand-in mirrors this build's own sender. |
| 16 | BH: no check that the stand-in received no stray message | low | reject | Every send test counts the recipient's messages. A stray recipient is unlikely, and the check adds an accessor. |
| 17 | BH: the key-leak scan does not read the server's replies | low | reject | The replies' strict schemas hold only `last4`. Server tests of builds 1 and 2 cover the replies. |
| 18 | BH: `checkEmail` has no unit tests | low | reject | Every branch is covered by `email.spec.mjs` in two engines. |
| 19 | BH: `emailStandInVarsLine` accepts ports below 1024 | low | reject | The server accepts any loopback port (D-18), and the config's fixed ports are tested. |
| 20 | BH: the story file is missing from the diff | false | reject | Left out on purpose. The reviewers read code only. |
| 21 | EC: a failed re-read leaves the state lines stale with no word | low | reject | The test's own line is still shown, and Reload or the next read corrects the state. |
| 22 | EC: a non-merge load while a test is on its way draws the button as idle | low | reject | Actions are still guarded by the `testing` ref. Keeping the group through a non-merge load (an account change) would be wrong. |

## Build Record (2026-12-18)

- **Base:** `f18a328` on `story/1.17`, branch `claude/story-1-17-build-7-2923c5`. The frontmatter's `baseline_commit` is the spec's own base. The review diff was taken against `f18a328`. A step-03 subagent on `opus` (Opus 5.5) did the implementation and the review fixes. `sprint-status.yaml` and `deferred-work.md` were not changed (the brief's rule). No server or `shared/` file changed.
- **Tests first:** the new unit tests and `email.spec.mjs` were run against the old code and failed: on the missing exports, and at the missing "Email" heading.
- **Stand-in:** `browser-tests/email-stand-in.mjs` listens on 127.0.0.1 at a port fixed for each project in `playwright.config.mjs`: 8797 for chromium, 8798 for webkit-iphone. Neither is any server's port or inspector port. Only each project's `-signin-b` server gets `EMAIL_STAND_IN_FOR_TESTS`. `serve.mjs` checks it (`http://127.0.0.1:<port>` only, exit 2 otherwise) and writes `EMAIL_STAND_IN=` into that server's vars file. `wranglerEnvironment` strips every `EMAIL_STAND_IN*` name.
- **The key in the page:** it lives only in the group's `fields.serviceKey` and is emptied as a save is sent, whatever the answer. The `checked` copy is dropped once the request has taken it. It is never in pending input, storage, the URL or a log. Tests generate keys at run time and compare them only as booleans; `watchRequests` keeps no key.
- **Earlier tests changed:** `settings.spec.mjs` "List" now expects the level-3 headings Installation, Sign-in, Email, Maps (the group's place by UX S-33). Elsewhere, only additions.
- **Checks (final tree):** `npm run typecheck` passed, `npm test` passed 1307 of 1307, and `npm run build` passed. `email.spec.mjs` with `settings.spec.mjs` passed 33 of 33 in chromium and 33 of 33 in webkit-iphone. `email.spec.mjs` alone passed 11 of 11 twice more in each project (three runs each in all). `npm run test:server` was not run: nothing it covers changed.
- **Wording not in `wording.md`:** a test refused `administrator_only`, `account_changed`, `updating` or `invalid_input`, or signed out, shows "Not sent: " followed by the refusal's own text, in the same form as the saves' "Not saved: ".

## Orchestrator's verdicts (2026-12-18; Claude, accepted on Kevin's instruction)

- Finding 11, Off deletes the sender and the key with no confirmation: kept as built. D-13 rules that Off deletes them and `wording.md` has no dialog text; told to the product owner, who may ask for a dialog.
- A test refused `administrator_only`, `account_changed`, `updating` or `invalid_input`, or lost to an ended session, reads "Not sent: " and the refusal's own text: kept as built. It is the form `wording.md` gives for `email_off` and `email_limit` and the saves' "Not saved: "; no new words. Told to the product owner.
- After a test whose reply holds a newer group, the state lines show the reply's state and the fields and version stay, so the next save or test is stale and offers Reload: agreed, it is the matrix row.
- `baseline_commit` stays the spec's own base: agreed, as in builds 1 to 6.
- Findings 9 and 10 (a browser may offer to save the key; a failed test's trace holds a generated key): deferred in `deferred-work.md`. Both repeat story 1.15's map key.
- Until a save's request settles (at most 15 seconds) the typed key is still reachable in the page's memory, never on screen or in storage: accepted.
- `settings.css` unchanged and `settings.spec.mjs`'s heading list gaining Email: agreed.
- Every other rejection in the log above: agreed after reading the code.
