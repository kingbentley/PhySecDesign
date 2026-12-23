---
ticket: 10
title: 'Story 1.14: refuse a seed build for any Worker but site-studio-test-*'
type: 'bugfix'
created: '2026-12-10'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `npm run deploy:cloudflare` builds and deploys whatever its environment says. A shell that still has `SITE_STUDIO_ACTIVITY_SEED=1` set (left over from the story 1.14 export run) builds the acceptance seed route into the Worker bundle and deploys it to any Worker named, production included; nothing refuses it (build 6 review, finding B9; decided 2026-12-10 to add a guard in `site-studio/scripts/deploy-cloudflare.mjs`).

**Approach:** Before anything is built or any Wrangler command starts, the deploy command refuses when `SITE_STUDIO_ACTIVITY_SEED` is exactly `1` (the rule `vite.config.mjs` uses) and the Worker it will deploy is not named `site-studio-test-` followed by at least one character. The Worker judged is the one the deploy really uses: the `--name` value as the command reads it, or, with none given, the configuration's default, which counts as not a test Worker. A refusal prints one plain line (the seed variable is set, the seed route must never reach a Worker other than `site-studio-test-*`, unset the variable), no secret, and exits non-zero. Any other value of the variable (unset, empty, `0`, `true`, ` 1`) leaves the command as it was. `deploy/acceptance/activity-export.mjs`, which deploys `site-studio-test-114` with the variable set, keeps working unchanged.

</frozen-after-approval>

## Implementation Notes

- The quick flow named in the brief, `bmad-quick-dev`, is not installed; the catalog's equivalent, `bmad-build`, was run on its oneshot route.
- `package.json` changed as well as the script and its test: `deploy:cloudflare` was `npm run build && node scripts/deploy-cloudflare.mjs`, so npm built before the script could check anything, and npm appends `-- --name X` only to the last command. It is now `node scripts/deploy-cloudflare.mjs`, and the script runs `npm run build` itself (`runBuild`: a fixed command string with a shell, the environment less SITE_SURVEY_DEPLOYMENT_KEY) after the guard. A test pins that line and that no `predeploy:cloudflare` script exists. The four acceptance scripts still spawn `npm run deploy:cloudflare -- --name <worker>` unchanged.
- `runDeployCommand` order: options (an option error is now reported before the build), the seed guard, the build (its exit code ends the run when non-zero), then, for a Worker that is not `site-studio-test-*`, a read of `dist/worker/index.js` for `/api/v1/acceptance/` (refused if found or unreadable), then the existing `runDeploy`.
- Choices where the brief was silent: the test-Worker pattern is `^site-studio-test-[a-z0-9-]+$` (lower case, digits and hyphens only); with no `--name` the configuration's name is not read, it is simply not a test Worker; the variable is read as `env.SITE_STUDIO_ACTIVITY_SEED` (case-insensitive on Windows through `process.env`, exact on Linux, as the build reads it); the refusal line is fixed text without the Worker name; the bundle check after the build (from review) fails closed when the bundle cannot be read.
- `main()` now goes through an exported factory, `createDeployCommand`, so its wiring is tested on a fake spawn.

## Review Triage Log

Two reviewers, both on `opus` at medium effort: the workflow's Blind Hunter (BH) and a reviewer asked whether any path through the deploy script can still ship a seed build to a non-test Worker (LP).

- BH1 spec unfinished, design change unrecorded — low, real; patched (these notes).
- BH2 finding B9 recorded nowhere but the spec — low; rejected: the spec names the finding and its review, and the build 6 report records it.
- BH3 README does not describe the guard; its example `site-studio-test` would be refused with the variable set — low; rejected: the README's example never sets the variable, and the refusal line says what to do.
- BH4 an allowed seed deploy leaves the seed route in `dist/` for manual deploys and self-hosting — medium, outside the script; deferred (deferred-work.md, with LP's outside paths).
- BH5 a build that cannot start is reported as "Deploy failed", a signal as exit 1 — low; rejected: the exit is non-zero and nothing is deployed, the message carries the spawn error.
- BH6 `main()` wiring untested — medium; patched (`createDeployCommand`, four wiring tests).
- BH7 comments claim the configured name is judged; the pattern accepts names Cloudflare would refuse — low; patched (comments reworded).
- BH8 untested cases: `env` undefined, two `--url`, a `predeploy:cloudflare` script — low; patched for `env` undefined and the predeploy script; two `--url` rejected (the URL does not choose the Worker).
- BH9 the guard reads the exact upper-case name while the export script strips any case — low/false for `main`: LP confirmed the guard and the build both read `process.env`, case-insensitive on Windows and exact on Linux; only an injected plain object could differ. Comment added; no code change.
- LP1 two runs at once in one checkout can deploy another run's seed build from the shared `dist/` — medium; patched in part (bundle check after the build for non-test Workers); the remaining race between the check and Wrangler reading `dist/` is deferred.
- LP2–LP9 npm forwarding, repeated `--name`, Wrangler's name choice (`args.name ?? config.name`), `.env` files, stale or failed builds, `--url`, the secret steps and the acceptance scripts — false: no path found, each confirmed by reading.
- LP10 any Worker named `site-studio-test-*` takes a seed build, long-lived or not — low; rejected: that is the rule asked for.
- LP outside paths (manual build then `wrangler deploy`, a leftover seed `dist/`, self-hosting, a build service with the variable set) — deferred with BH4.

