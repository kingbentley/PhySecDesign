---
ticket: 6
title: "Story 1.14, spec 6: The export on Cloudflare"
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
baseline_revision: 'f51009d'
story_key: '1-14-activity-log'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-14-activity-log/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/wording.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-activity-log/brownfield.md'
---

> Builds to D-17 (Kevin's). Needs specs 1 to 5 merged. Owns criterion 17. **Part of the story; the deployed run happens only with Kevin's go-ahead at the time**, from his workstation, on the "PhySec Site Studio" test account. The session never prints, stores or reports a password, set-up code, deployment key or cookie. **Frozen 2026-12-09 on the rulings (all option (a)); ready for `bmad-build`.**

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nothing shows the export finishing for 100,000 entries on Cloudflare.

**Approach:** A seed route present only in an acceptance build, and a script that deploys that build to a throwaway Worker, seeds 100,000 entries, exports them through the real page and deletes the Worker.

## Boundaries & Constraints

**Always:**
- `__SITE_STUDIO_ACTIVITY_SEED__`: declared beside `__SITE_STUDIO_TEST_ROUTES__` (`shared/release.ts`); `vite.config.mjs` defines it true only when the build's environment has `SITE_STUDIO_ACTIVITY_SEED=1`, otherwise false; `server-tests/vitest.config.mjs` defines it false, and the seed's own server test runs under a second Vitest project that defines it true, so spec 1's sweeps keep seeing the production routes.
- `shared/activitySeed.ts`: the route `activitySeed` (POST `/api/v1/acceptance/activity-seed`, `administratorOnly`, app-origin-only, input `{ accountId, count 1–1000, start }`: `accountId` is the page binding the class requires, so it is always the signed-in administrator; `start` numbers the first seeded entry), declared inside a function called only when the constant is true, as `shared/testRoutes.ts` does, and served through the served-route list, never `ROUTES`. The operation `activitySeed` (`Installation.ts`, registered only when the constant is on) appends `count` `name_changed` entries of the gate's actor, flagged `viaAdministration`, through `activityLog.append` in one step (`wording.md`'s seed text). SPEC's Never names this route as the one exception, in an acceptance build only.
- `tests/activity-seed-absent.test.mjs`, as `tests/route-class-build.test.mjs` checks the test routes: without the variable `vite.config.mjs` defines the constant false; every declaration and registration of the seed sits behind it; the production `ROUTES` holds no `/api/v1/acceptance/` path. It reads sources and configuration, never a built bundle.
- `deploy/acceptance/activity-export.mjs` (and `activity-export-record.mjs`), as `sessions.mjs`: check the account and that the Worker `site-studio-test-114` does not exist; build with the variable; deploy with the deploy command; complete set-up through the API (secrets in memory only); seed 100 × 1,000, never retrying a call (a failed call stops the run); run Playwright Chromium against the Worker's address: sign in, open Activity, read the log's size through `activity` just before the export, press Export CSV, wait for the download (up to 15 minutes), and check its rows equal that size, which must be at least 100,000. In a `finally`, and on an interrupt: delete the Worker and check it is gone; if either fails, record "Worker left deployed", print the manual delete step and exit non-zero; then rebuild without the variable, so `dist/` holds no seed build. Every outside effect passed in, so `tests/acceptance-activity-export.test.mjs` runs it against fakes.
- The record (`deploy/acceptance/runs/`): the date, the commit, rows exported, seed time, export time, pass or fail; no secret, address or cookie.

**Ask First:** running against Cloudflare (Kevin's go-ahead at the time); more than one run; another account or Worker name.

**Never:** the seed route in a production build; a secret in the record, a log or the console; leaving the Worker deployed.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error |
|---|---|---|---|
| Absent | sources and configuration without the variable | the constant false; the seed behind it; no `/api/v1/acceptance/` in `ROUTES` | N/A |
| Seed (server test) | administrator, count 1000 | 1,000 entries, one step | N/A |
| Seed refused | standard user; count 1001; no header; another account's `accountId` | nothing written | `administrator_only`; `invalid_input`; `origin_refused`; `account_changed` |
| Fakes | the script against fakes; a failing deploy; a failing seed call; an interrupt; a failing delete | the Worker deleted (or "Worker left deployed" and a non-zero exit); the rebuild run; no retry; no secret in output | N/A |
| Deployed (criterion 17) | Kevin's go-ahead; one run | a file of a header and 100,000 rows within 15 minutes; the Worker deleted | N/A |

</frozen-after-approval>

## Code Map

- `shared/testRoutes.ts` (the pattern), `shared/release.ts` (constant declarations), `vite.config.mjs`, `server-tests/vitest.config.mjs`, `tests/route-class-build.test.mjs` (the source check to copy), `Installation.ts` (the operation); `deploy/acceptance/sessions.mjs`, `sessions-record.mjs`, `two-step.mjs` (shared helpers), `scripts/deploy-cloudflare.mjs`.
- Tests: new `tests/activity-seed-absent.test.mjs`, `tests/acceptance-activity-export.test.mjs`, `server-tests/activity-seed.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Tests first, run failing.
- [x] The constant, route and operation; the script and record; the fakes.
- [x] With Kevin's go-ahead: one deployed run; the record committed.

**Acceptance Criteria:**
- Criterion 17: → "Deployed".

**Deliberate breakages:** defining the constant true in `vite.config.mjs` unconditionally; adding the seed to `ROUTES`; skipping the `finally` delete; retrying a seed call; printing the set-up code.

## Verification

`npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`; then the deployed run with Kevin's go-ahead.

## Done looks like

The fakes pass; the record shows 100,000 rows exported on Cloudflare and the Worker deleted.

## Build Record

Built 2026-12-10 with `bmad-build` on branch `claude/story-1-14-build-6-a325b2` (cut from `story/1.14` at `0cd6211`, builds 1 to 5 merged). **Only the first two tasks are built. The deployed run (task 3, criterion 17) is pending Kevin's go-ahead at the time; nothing was run against Cloudflare, no Wrangler command was run, and no file under `deploy/acceptance/runs/` was written.** Status is `in-progress`, not `done`, for that reason. Implemented directly in this session rather than by an implementation subagent: the orchestrator's brief asked this session to write the tests first, run the breakages and report. The three review layers ran on `opus` at medium effort (Kevin's instruction). The sprint-status sync was skipped: the brief and SPEC.md forbid a spec build to change `sprint-status.yaml`. `baseline_commit` (`f51009d`) predates the story's own commits, so the reviewed diff was taken against `0cd6211` and holds `site-studio/` only.

**The deployed run (task 3, criterion 17), 2026-12-10.** With Kevin's go-ahead that day, the orchestrator ran `node deploy/acceptance/activity-export.mjs --confirm-cloudflare` once, from `story/1.14` at `b9a0a74` (after the seed guard, `spec-1-14-seed-guard.md`). Result PASS: 100,003 rows exported, equal to the log's size, in 12.5 s against a limit of 15 minutes; the seed took 19.2 s for 100 calls; the Worker `site-studio-test-114` was deleted and confirmed gone, and `dist/` was rebuilt without the seed. The record is `site-studio/deploy/acceptance/runs/activity-export-2026-12-10.md`. Status is now `done`.

- **What was built** (all under `site-studio/`): `__SITE_STUDIO_ACTIVITY_SEED__` declared in `shared/release.ts`; `vite.config.mjs` defines it `process.env.SITE_STUDIO_ACTIVITY_SEED === "1"`; `server-tests/vitest.config.mjs` defines it false and runs two projects, "server" (every server test but the seed's) and "activity-seed" (the seed's test, constant true). New `shared/activitySeed.ts` (`ACTIVITY_SEED_ON`, the route and its schemas declared inside `declareActivitySeed`, `ACTIVITY_SEED_ROUTE` null when off); `shared/testRoutes.ts` adds it to `SERVED_ROUTE_LIST` only when declared. New `server/api/activitySeedHandler.ts` (`ACTIVITY_SEED_HANDLERS`, null when off) and `router.ts`'s `handlerFor` consults it. `Installation.ts` registers `activitySeed` inside `if (ACTIVITY_SEED_ON) { … }`: gate decided for that route alone, then `count` `name_changed` entries appended at one deciding time in the gate's `transactionSync`. New `deploy/acceptance/activity-export.mjs` and `activity-export-record.mjs`; tests `tests/activity-seed-absent.test.mjs`, `tests/acceptance-activity-export.test.mjs`, `server-tests/activity-seed.test.ts`. `server-tests/route-classes.test.ts`'s declaration sweep now allows `shared/activitySeed.ts` (it named only `routes.ts` and `testRoutes.ts`).
- **Tests first.** Before any code: the seed's server test failed to load (`Cannot find module '../shared/activitySeed'`); the absence test failed 11 of 13 (no define, no module, no registration; the two passing checked the Vitest configuration, already written, and the browser harness files); the fakes' test failed to load (`activity-export.mjs` not found).
- **Choices where the spec was silent.** The seed's input bounds `start` to 1–1,000,000,000; its reply is `{ appended }`; `countsAsUse: false` (a harness call, not a person's use); seeded entries carry the administrator as actor and subject, no network address, and leave the account's name unchanged. The deploy command's own build is the seed build (`SITE_STUDIO_ACTIVITY_SEED=1` in its environment), since `npm run deploy:cloudflare` always builds first. The run needs `--confirm-cloudflare` and nothing else on the command line, or it starts nothing. The log's size is read through the `activity` route (500 a read) before the seed as well as just before the export, and the export passes only when its rows equal the second size, which must be at least 100,000 and at least the first plus 100,000 (D-17's "starting size plus 100,000"). The rebuild passes only when its exit is 0 and the rebuilt `dist/worker/index.js` holds no `/api/v1/acceptance/`. The export's header is kept in `activity-export-record.mjs` (plain Node cannot load the page module's TypeScript import); a test checks it equals `ACTIVITY_CSV_HEADER`.
- **Deliberate breakages** (each planted, run, then restored, checksum compared): the constant true unconditionally in `vite.config.mjs` (absence test: 2 failed); the seed added to `ROUTES` (absence test: 3 failed; server tests: the route-class pins, the activity route sweep and the seed's own declaration test failed); skipping the `finally` delete, retrying a seed call, and printing the set-up code (directly, and through the line guard) (fakes' test: each failed, re-run on the final script); and, from review, Playwright's signal handling left on (fakes' test: the driver's launch test failed).

## Review Triage Log

Layers: Blind Hunter (B, 14 findings), Edge Case Hunter (E, 8), Verification Gap (V, 2 gaps and 4 other notes), each on `opus` at medium effort (Kevin's instruction). None was skipped. Nothing was deferred to `deferred-work.md`; the out-of-scope items are left as notes in the build's report.

| # | Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| B1 | Blind | `chromium.launch()` keeps Playwright's SIGINT handler, which closes the browser and calls `process.exit(130)` before the `finally` deletes the Worker | high | read in `playwright-core/lib/coreBundle.js`: the first SIGINT runs `gracefullyCloseAll().then(exitWithCode130)` | patch: `handleSIGINT/SIGTERM/SIGHUP: false`; driver test |
| B2, E1 | Blind, Edge | SIGHUP (console window closed), SIGBREAK and uncaught exceptions end the run with no clean-up and no message | medium | `main` handled only SIGINT and SIGTERM | patch: the four signals start the clean-up; an uncaught exception prints "Worker left deployed?" and the manual step |
| B3, E4, E5, V1 | all | `download.path()` and `browser.close()` have no limit, and the close came before the delete, so a hung browser could hold up the delete; no test had an effect that never settles | medium | `finally` awaited `browser.close()` before `cleanup()`; fakes all settled | patch: the delete runs first; every page-driver call is bounded by the run (and an interrupt); `path()` bounded by what is left of 15 minutes; four never-settling tests |
| B4, E2 | Blind, Edge | the "Worker left deployed" line went through the line guard and could be withheld | low | it is fixed text, yet `printSafe` could withhold it if a remembered value were a substring | patch: printed plainly |
| B12, E7 | Blind, Edge | the armed `waitForEvent` promise was left unhandled when the click failed; `main` overwrote an unhandled rejection's exit code | low | read in the driver and `main` | patch: `.catch` on it; `Math.max` for the exit code; test |
| E6 | Edge | a failing `newContext`/`newPage` left Chromium running | low | the browser was not yet stored for the run to close | patch: closed on that failure; test |
| B13 | Blind | D-17 reads the size before the seed and expects the starting size plus 100,000; the build read only the size before the export | medium | `decisions.md` D-17's run text | patch: size read before the seed too; the pass needs both |
| B8, B7 | Blind | the rebuild passed on its exit code alone; nothing checks a built bundle | low | `rebuildWithoutSeed` read only the code | patch: the rebuild reads `dist/worker/index.js` for `/api/v1/acceptance/`; the build's own search found none (see the report); no test reads `dist/`, as the frozen spec asks for sources only |
| V2 | Verification Gap | the withheld-line and withheld-record paths were never triggered | medium | no test text "withheld" | patch: two tests; they showed the reduced record could still hold the value, now replaced by fixed text |
| B11 | Blind | the page driver and `main` are untested | low | no import of either | patch: driver tests with a fake Playwright; `main` stays untested (a note) |
| B14 | Blind | with the seed on, the served routes' uniqueness and an entry reading as ordinary were untested | low | `api.test.ts` runs only in the "server" project | patch: two seed tests |
| V-o1 | Verification Gap | Wrangler's arguments are not checked for secrets | low | `assertNothingSecret` read only output | patch: the arguments are checked too |
| B10 | Blind | the download is saved on disk, unlike the header comment's "read in memory" | low | Playwright saves it in its temporary folder | patch: comment corrected |
| B5, E3 | Blind, Edge | a deploy killed on time-out or interrupt might publish after the clean-up confirmed the Worker gone | low | shared `watchChild` (admin-recovery.mjs) lets go after a grace period; `taskkill /T /F` ends the tree, and the absence is asked three times over 20 s | reject: shared machinery, unlikely; a note |
| B6 | Blind | clean-up children are not in their own process group on Windows, so a Ctrl+C reaches them | low | they start after the first interrupt; a second interrupt ends the run anyway with the manual step printed | reject |
| B9 | Blind | a shell with `SITE_STUDIO_ACTIVITY_SEED=1` left set would put the seed in any build or deploy | medium | the variable is set only in the deploy child's environment by this script; nothing else sets it | reject here (fix belongs in `scripts/deploy-cloudflare.mjs`, out of this spec's files); a note |
| B10b | Blind | the deploy command's temporary `wrangler-output.json` and Wrangler's logs may keep the address on disk | low | pre-existing in `scripts/deploy-cloudflare.mjs`; the address is not a secret, and the spec bars it from the record only | reject; a note |
| E8 | Edge | a hard kill may leave Chromium's temporary profile on disk | low | Playwright's temporary profile; a hard kill skips every clean-up | reject |
| V-o2 | Verification Gap | `setup.refusal` passes outside text into the record | false | `refusalCode` keeps only `^[a-z_]{1,64}$` (two-step.mjs) | reject |
| V-o3 | Verification Gap | the Account check line's FAIL rule may differ from `checkAccount` | false | `checkAccount` sets `name` only when it passes | reject |
