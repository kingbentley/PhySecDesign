---
title: 'Codacy findings, round two: exclude test code, secure ID fallback (SCRUM-245)'
type: 'bugfix'
created: '2026-11-30'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['_bmad-output/implementation-artifacts/codacy-fix-2026-11-29.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After the first fix (pull request 16), Codacy reports 34 issues on `develop`. 20 are false alarms in test and test-tooling code: test passwords read as secrets, `fetch` to a local test server read as request forgery, test regular expressions. One in product code is a real, small weakness: `site-studio/src/projectModel.js` line 46 falls back to `Math.random` for IDs when `crypto.randomUUID` is missing.

**Approach:** Exclude `site-studio/browser-tests/**`, `site-studio/server-tests/**`, `site-studio/tests/**` and `site-studio/deploy/selfhost/smoke.mjs` from Codacy in `.codacy.yaml`, and `site-studio/deploy/acceptance/**` if it holds only test scripts. Do not exclude `site-studio/vite.config.mjs` or product code. In `makeId`, replace the `Math.random` fallback with one built on `crypto.getRandomValues`, keeping the ID shape, and add a unit test.

</frozen-after-approval>

## Implementation Notes

Route: `bmad-build`, one-shot. Branch `claude/scrum-245-codacy-exclusions-and-ids`, cut from `origin/develop` at `80788a6`.

### What changed

- `.codacy.yaml`: five paths added to `exclude_paths`: the four named in the brief and `site-studio/deploy/acceptance/**`. That folder holds three files: `two-step.mjs` and `sessions.mjs`, hand-run acceptance runs that deploy a throwaway test Worker, and `sessions-record.mjs`, their record builder. Nothing in the app, the server, the build or the deploy scripts imports them; they are themselves tested by `tests/acceptance-*.test.mjs`. So they are test scripts and are excluded. The header comment now says test code is excluded and everything not listed stays analysed. This reverses the first round's "Tests stay analysed": that rule is replaced by this brief's instruction, recorded here so a later session does not restore it. `site-studio/vite.config.mjs` and all of `src/`, `server/`, `shared/`, `worker/` and `scripts/` stay analysed.
- `site-studio/src/projectModel.js`: `makeId` now calls a new private `randomUuid()`. It uses `crypto.randomUUID` when present; otherwise it builds a version 4 UUID from 16 bytes of `crypto.getRandomValues` (version and variant bits set). IDs keep the shape `<prefix>-<36-character UUID>`, so their length is unchanged from the `randomUUID` path and stays well inside the importer's 96-character ID check. The old fallback (`Date.now` plus `Math.random`) is gone.
- Why there is no last-resort fallback: `crypto.randomUUID` is missing only outside secure contexts (the app opened over plain HTTP on a local network), and `crypto.getRandomValues` exists in every context in all supported browsers, in Workers and in Node 24 (used here). No test stubs `crypto` away, and the Sites package serves the same browser bundle. With neither function present, `makeId` throws "This environment cannot generate secure random IDs." rather than make a weak ID.
- `site-studio/tests/project-model.test.mjs`: three tests. With `randomUUID`, it is used (a fixed stub wins over a `getRandomValues` that throws). Without it, 50 IDs keep the UUID v4 shape and length and are distinct, and all-`0xff` and all-zero bytes give the exact expected IDs, which checks the version and variant bits. Without either, `makeId` throws. `Math.random` is stubbed to throw during these tests, so a return to it would fail them.

### Codacy issues on `develop` each change is expected to clear

These clear only after Codacy analyses the default branch with this change merged.

| Change | File | Issues |
|---|---|---|
| exclusion | `site-studio/deploy/selfhost/smoke.mjs` | 9 |
| exclusion | `site-studio/server-tests/` | 6 |
| exclusion | `site-studio/browser-tests/` | 3 |
| exclusion | `site-studio/tests/` | 1 |
| exclusion | `site-studio/deploy/acceptance/` | 0 reported (excluded as test code) |
| code | `site-studio/src/projectModel.js:46` (weak random) | 1 |
| **Total** | | **20** |

Left: `site-studio/vite.config.mjs` (1, not excluded by instruction) and 13 product-code false alarms for Kevin to mark in Codacy. Expected count afterwards: 14.

### Checks (worktree, Windows workstation, 2026-11-30)

- `npm ci` (the worktree had no `node_modules`), then `npm run typecheck`: passed.
- `npm test`: 425 passed of 425 (422 before, plus 3 new).
- `npm run build`: passed.
- All three were run again after the review's patches, with the same results.

Not run or not verified: browser tests and server tests (by instruction; nothing they cover changed), `npm run test:sites`, Codacy's own reanalysis, `codacy-analysis validate-configuration`, and the app in a browser over plain HTTP.

## Review Triage Log

Review layer: Blind Hunter on Opus (`opus`), medium effort. Diff 5.6 kB, floor 3; 9 findings.

- `site-studio/deploy/probe/**` is test tooling (a password fixture and a workerd probe) and is not excluded: low, real. Codacy reports nothing there on `develop`, and the brief named the paths. Deferred.
- `scripts/run-unit-tests.mjs` is test tooling but analysed: false as a problem. Codacy reports nothing there; the comment now says `scripts/` stays analysed.
- The "stays analysed" comment leaves folders out: low. Patched: it now says everything not listed stays analysed.
- Excluding whole test folders turns off every check, not only the noisy patterns: low, rejected. The brief chose path exclusions; per-pattern settings are Codacy settings, which this task does not change.
- Reversing "Tests stay analysed" is not recorded: low. Patched: recorded above.
- The error message says "browser" and nothing catches it: low. Patched: "environment", and the comment says the throw is unreachable on supported runtimes. Not caught by design.
- The `randomUUID` test does not prove it is preferred: low. Patched: a fixed stub plus a throwing `getRandomValues`.
- No browser test over plain HTTP: low, rejected. Browser tests were out of scope for this task; the unit tests cover the code path.
- No test ties a maximum-length prefix to the 96-character ID check: low, rejected. ID length is unchanged from the `randomUUID` path (57 at most).
