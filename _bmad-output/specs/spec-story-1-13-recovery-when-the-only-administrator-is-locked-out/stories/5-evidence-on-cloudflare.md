---
title: "Story 1.13, spec 5: Evidence on Cloudflare"
type: 'chore'
created: '2026-12-07'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: 'b86911a'
story_key: '1-13-recovery-when-the-only-administrator-is-locked-out'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-13-recovery-when-the-only-administrator-is-locked-out/acceptance-trace.md'
---

> Builds to D-14 as ruled. Needs specs 1 to 4 merged into the story branch. Owns criterion 14. Kevin's decision built here: D-14. **Frozen 2026-12-07 on the rulings (all option (a)); ready for `bmad-build`.** As ruled, the deployed run is part of the story; it still happens only with Kevin's go-ahead at the time, from his workstation, on the "PhySec Site Studio" test account.

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Criterion 14 needs a deployed Cloudflare installation: the code must work within 60 seconds of the command finishing.

**Approach:** A runner script in `deploy/acceptance/` (the pattern of story 1.5's spec 9) on a throwaway Worker, three timed runs, a run record with no secret in it.

## Boundaries & Constraints

**Always:**
- Kevin gives the go-ahead at the time of the run, and approves its Worker name; it runs from his workstation, with Wrangler as pinned, signed in to the "PhySec Site Studio" test account.
- `deploy/acceptance/admin-recovery.mjs`: deploys with `npm run deploy:cloudflare -- --name <test worker>`, sets up with a generated throwaway administrator (password and set-up code in memory only), then three times: runs `recover:cloudflare` with `--name` and `--url`, reads the code from its output in memory, notes the exit time, posts the use once a second with the app's header and origin and a fresh generated password until `{}` or 60 s; records seconds to success and each reply code seen; then one more use of the same code (expect `admin_recovery_used`); signs in once with the newest password to confirm. At the end deletes the Worker.
- Run record `deploy/acceptance/runs/admin-recovery-‹date›.md`: date, Wrangler version, Worker name, per run the seconds and reply codes; no code, password, hash or cookie.
- Both commands are spawned with standard output piped and parsed in memory, never inherited or echoed: the deploy command prints the deployment key and the set-up code (review A8).
- `tests/admin-recovery-acceptance.test.mjs`: the runner's parsing and timing with stand-ins (no network), and that no 24-symbol or 43-character value reaches its output or the record.

**Ask First:** everything that touches Cloudflare; a rerun after a failure.

**Never:** a real installation; keeping the Worker; printing a secret.

## I/O & Edge-Case Matrix

| Scenario | Expected |
|---|---|
| Three runs | each use answers `{}` within 60 s of the command's exit |
| Window replies | `admin_recovery_replaced`, `admin_recovery_not_issued`, `admin_recovery_code_wrong` or `admin_recovery_wait` before success noted, not failures |
| Second use | `admin_recovery_used` |
| Sign-in | the last password signs in without a second step |
| Clean-up | the Worker is gone from the account |

</frozen-after-approval>

## Code Map

- `deploy/acceptance/two-step.mjs` (story 1.5 spec 9's runner, the pattern; its `SETUP_CODE_LINE` parse at 403); `scripts/recover-administrator.mjs`; `scripts/deploy-cloudflare.mjs`.
- New: `deploy/acceptance/admin-recovery.mjs`, `tests/admin-recovery-acceptance.test.mjs`, the run record.

## Tasks & Acceptance

**Acceptance Criteria:** Criterion 14: → "Three runs", with the run record.

**Deliberate breakages:** starting the timer before the command exits; writing the code to the record.

## Verification

`npm test` (runner unit test); the deployed run as above.

## Done looks like

The run record shows three passes; a failure goes back to the orchestrator with the record.
