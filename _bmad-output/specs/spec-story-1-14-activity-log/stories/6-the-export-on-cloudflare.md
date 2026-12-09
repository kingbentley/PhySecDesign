---
title: "Story 1.14, spec 6: The export on Cloudflare"
type: 'feature'
created: '2026-12-09'
status: 'proposed'
route: 'dispatch'
baseline_commit: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-14-activity-log/wording.md'
---

> Builds to D-17 (Kevin's). Needs specs 1 to 5 merged. Owns criterion 17. **Part of the story; the deployed run happens only with Kevin's go-ahead at the time**, from his workstation, on the "PhySec Site Studio" test account. The session never prints, stores or reports a password, set-up code, deployment key or cookie. **Proposed: awaiting rulings; build only after the freeze.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing shows the export finishing for 100,000 entries on Cloudflare.

**Approach:** A seed route present only in an acceptance build, and a script that deploys that build to a throwaway Worker, seeds 100,000 entries, exports them through the real page and deletes the Worker.

## Boundaries & Constraints

**Always:**
- `__SITE_STUDIO_ACTIVITY_SEED__`: declared beside `__SITE_STUDIO_TEST_ROUTES__`; `vite.config.mjs` defines it true only when the build's environment has `SITE_STUDIO_ACTIVITY_SEED=1`, otherwise false; the server tests define it true.
- `shared/activitySeed.ts`: the route `activitySeed` (POST `/api/v1/activity/seed`, `administratorOnly`, app-origin-only, input `{ accountId, count 1–1000, start }` (`start` numbers the first seeded entry)), declared inside a function called only when the constant is true, as `shared/testRoutes.ts` does; served through the same lists. The operation appends `count` `name_changed` entries of the signed-in administrator through `activityLog.append` in one step (`wording.md`'s seed text).
- `tests/activity-seed-absent.test.mjs`: after `npm run build`, the production bundle holds neither `/api/v1/activity/seed` nor `activitySeed`. D-14's route sweep allows this one route only in a build with the constant on.
- `deploy/acceptance/activity-export.mjs` (and `activity-export-record.mjs`), as `sessions.mjs`: check the account and that the Worker `site-studio-test-114` does not exist; build with the variable; deploy with the deploy command; complete set-up through the API (secrets in memory only); seed 100 × 1,000; run Playwright Chromium against the Worker's address: sign in, open Activity, Export CSV, wait for the download (up to 15 minutes); count rows; delete the Worker in a `finally` and check it is gone. Every outside effect passed in, so `tests/acceptance-activity-export.test.mjs` runs it against fakes.
- The record (`deploy/acceptance/runs/`): the date, the commit, rows exported, seed time, export time, pass or fail; no secret, address or cookie.

**Ask First:** running against Cloudflare (Kevin's go-ahead at the time); more than one run; another account or Worker name.

**Never:** the seed route in a production build; a secret in the record, a log or the console; leaving the Worker deployed.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Absent | production build | no seed path or id in the bundle | N/A |
| Seed (server test) | administrator, count 1000 | 1,000 entries, one step | N/A |
| Seed refused | standard user; count 1001; no header | nothing written | `administrator_only`; `invalid_input`; `origin_refused` |
| Fakes | the script against fakes; a failing deploy; an interrupt | the Worker deleted in each; no secret in output | N/A |
| Deployed (criterion 17) | Kevin's go-ahead; one run | a file of a header and 100,000 rows within 15 minutes; the Worker deleted | N/A |

</frozen-after-approval>

## Code Map

- `shared/testRoutes.ts` (the pattern), `shared/release.ts` (constant declarations), `vite.config.mjs`, `server-tests/vitest.config.mjs`; `deploy/acceptance/sessions.mjs`, `sessions-record.mjs`, `two-step.mjs` (shared helpers), `scripts/deploy-cloudflare.mjs`.
- Tests: new `tests/activity-seed-absent.test.mjs`, `tests/acceptance-activity-export.test.mjs`, `server-tests/activity-seed.test.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Tests first, run failing.
- [ ] The constant, route and operation; the script and record; the fakes.
- [ ] With Kevin's go-ahead: one deployed run; the record committed.

**Acceptance Criteria:**
- Criterion 17: → "Deployed".

**Deliberate breakages:** defining the constant true in `vite.config.mjs` unconditionally; skipping the `finally` delete; printing the set-up code.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; then the deployed run with Kevin's go-ahead.

## Done looks like

The fakes pass; the record shows 100,000 rows exported on Cloudflare and the Worker deleted.
