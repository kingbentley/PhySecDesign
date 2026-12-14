---
title: "Story 1.16, spec 5: Evidence"
type: 'chore'
created: '2026-12-14'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '2efc27f'
story_key: '1-16-require-two-step-verification-for-everyone'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-16-require-two-step-verification-for-everyone/deferred-intake.md'
---

> **Implementer: evidence only; changes no product code, secret, access rule or gate — Sonnet-eligible.** If a criterion fails, stop and report: the fix goes to the owning spec's implementer kind. Needs spec 4. Owns criterion 16. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

Show every criterion of `acceptance-trace.md` met, with the run that shows it, in a new `evidence.md` in the spec folder.

## Boundaries & Constraints

**Always:**
- One row per criterion: the test names, the command, the result in each browser project, the commit.
- Run `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and the story's browser files (`settings`, `administration`, `user-detail-security`, `account`, `two-step-everyone`, `two-step-required`, `invitation`, `activity`) in `chromium` and `webkit-iphone`, alone on the machine. The whole suite runs in CI on the pull request.
- Check the deferred rows taken (`deferred-intake.md`) are met; list the proposed dated lines for the orchestrator.
- Confirm in Chrome against the local server: turning the setting on, a second browser's open page confined at its next request, an invitation accepted into set-up.

**Never:** paste a code, key, password or cookie into `evidence.md`; change a test to make it pass.
