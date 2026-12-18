---
title: 'Story 1.17, spec 10: Evidence'
type: 'chore'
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

> **Touches no secret, access rule or the gate: evidence only, no product code (a Sonnet implementer may build it, D-25). Owns criterion 25.**
> **Frozen 2026-12-17 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

**Problem:** The criteria are shown by tests in nine builds.

**Approach:** `evidence.md`: each criterion with its test, command, date and result, and what a stand-in cannot show. Builds to D-20, D-23.

## Boundaries & Constraints

**Always:**
- Run `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and the browser files builds 3, 7, 8 and 9 name, in both projects.
- Self-hosted: run the bundle under the self-hosted runtime as `deploy/selfhost/smoke.mjs` does, with a temporary copy of the configuration that allows a loopback network and names the stand-in. Show one "Forgot password" message, and one after the process is stopped between the request and the send. With the network unchanged, show that the stand-in is not reached. Extend the smoke test only for what it can keep checking.
- State what is not shown: a real service's acceptance, arrival in a mailbox, spam handling, an unchanged link after a real service, and the job across a real Cloudflare deployment.
- D-23's optional run is written as steps for the product owner to approve. It is not run.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change product code. A failing criterion stops the build and goes back to its owner.
- Call a real service or a Cloudflare account.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Every criterion | the trace | a row with test, command, result | N/A |
| Deferred rows | `deferred-intake.md` | each Taken row met, with its test | N/A |
| Self-hosted job | as above | sent; sent after a restart; blocked by default | N/A |

## Code Map

`evidence.md` (new), `acceptance-trace.md`, `deploy/selfhost/smoke.mjs` (if extended).

## Tasks & Acceptance

- [ ] `evidence.md`.
- [ ] The optional run's steps.

**Acceptance:** every row of the matrix passes; earlier tests pass unchanged, or each change is listed with its reason in the build record.

## Notes from build 3 (2026-12-17)

- `site-studio/README.md` (the local set-up section) says an installation made before story 1.16 must be set up again. It must now say story 1.17: an older `password_resets` table has no `source`, so issuing any reset link fails. This one documentation line is in scope.

## Notes from build 7 (2026-12-18)

- `browser-tests/email.spec.mjs` holds the harness (own administrator, the stand-in on port 8797 or 8798, email off after every test). Its "Not confirmed" test waits on the server's real 10 seconds.

## Notes from build 8 (2026-12-18)

- Evidence: criterion 5 is `email.spec.mjs` "Forgot password to a new password" (also 9 and 17); criterion 13 is `signin.spec.mjs` "Forgot password without email (criterion 13)"; criterion 16 is `email.spec.mjs` "An email with no account". The flow waits for the job's message with a 60-second poll.
- Not shown by build 8: a real change of the email setting while the sign-in page is open.

## Notes from build 9 (2026-12-18)

- The browser test servers serve `dist`, not `src`: run `npm run build` before any browser run, and before a tests-first run build the old code.
- Evidence: criterion 4 is `email.spec.mjs` "Email an invitation"; criterion 15 is `email.spec.mjs` "Refused, not confirmed, cancelled meanwhile"; criterion 20 on the page is `email.spec.mjs` "Answered by the test", run in both projects. Activity's new kinds are checked on the page in "Unused links and Activity".
- `email.spec.mjs` now has 18 tests and causes about 21 messages a run for each project: keep it under 100 an hour.
- Deferred row 1375 is taken for `InvitePanel.jsx` only (`users-invite.spec.mjs` "Copy result order"); `ResetLinkPanel.jsx` keeps its entry.
- The browser runs need free memory: with under about 3 GB of commit memory free the `wrangler dev` servers fail to start (spawn UNKNOWN). Report it and wait; do not stop other programs.
