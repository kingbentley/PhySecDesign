# Testing

The commands are in `README.md`, under "Commands". This file says how to use them.

## What to run

- Before each commit: type check, unit tests, and the server and browser test files that the change affects.
- After a change to `shared/` or to what a route takes or answers, also run the server tests that look at every route (about a minute): `npm run test:server -- route-classes gate-routes gate-input-and-via token-routes signin-declarations`. They fail for a field's name alone, in files that do not carry the name of what you changed.
- The whole server and browser suites run in CI on each pull request. Run the whole browser suite locally at most once, before a merge.
- Do not repeat a run on code that has not changed since it passed.

## Browser tests

- **In CI each project runs in 7 shards** (`.github/workflows/test.yml`): `--shard` divides the files by test count, not by time, in name order except that files with their own `trace` setting are grouped apart. `npm run test:browser:built -- --project <name> --shard=<i>/7 --list` shows what a shard holds. Keep a new test from waiting for the next authenticator step: set accounts up with `confirmPreviousStep` (`accountThroughApi`, `turnOnThroughApi`) and take later codes from `nextCode`, passing it the `step` it last answered. Its code may be one step ahead, so do not use `currentCode` for that account afterwards.
- **One run at a time.** The test servers have fixed ports, so a second run cannot start. Agents that share this folder agree on who runs.
- **Do not build during a run.** The servers serve `dist/`. Editing source is safe.
- **Run affected files on the present build** with `npm run test:browser:built -- <file names>`. It uses the project's configuration; `npx playwright test` without `--config` does not. After changing the app, build first.
- **Read a failure's trace before running again.** On this computer each run keeps its own folder in `test-results/` for a week: `npx playwright show-trace <trace.zip>`. In CI a failed job uploads its traces.
- **A few files at a time, with a time limit.** Give a run in the background a limit and look at it when the limit is reached, so that one that hangs is seen. `every-control.spec.mjs` alone takes about 5 minutes in Chromium.
- **A fault of the computer, not of the code:** "database is locked", no network buffers left, or a temporary file of esbuild that cannot be used. Run that file again alone, with nothing else at work. When it passes, name the test and the message in the result file; when it fails again, it is a fault to find.
- **Before a browser run or a walkthrough, see that the build is the present one.** `npm run build` must have ended without an error, and `dist/worker/index.js` and `dist/client/index.html` must both be newer than the last change to the source. A build that fails can leave the earlier files, or a new server beside a client that is old or not whole, since the server is built first.
- **`npm run build` fails on Windows with "remove …\esbuild-…: … being used by another process":** set `TEMP` and `TMP` for that shell to an existing folder `site-studio/node_modules/.tmp` and build again. esbuild passes the client's large chunk through a file there, and something holds such files in the usual folder.
- **Name a cause from what failed,** not from what changed last: which step, which file it left and how large that is. Until that is looked at, write "not known".
- **Traces stay out of the repository.** They hold what the test typed. A test that handles an access token turns its trace off.

## When you add something

- A control in the workspace goes into `browser-tests/editing-controls.mjs`, as one that edits or one that stays for a Viewer. `view-only.spec.mjs` fails otherwise. Give it a use in `every-control.spec.mjs` too, with what it saves, or why it saves nothing.
- A screen's tests call `expectSharedClasses` (see `AGENTS.md`, "Shared parts").
- When the page begins to do something by itself (send, read again, load again), look through the older browser tests for those that reach that moment. A project's page sends a typed value 2 seconds after the last key, so a test that then signs out, ends the session, changes a role or reloads first waits for the answer and for "Saved" (as `endedInTabOne` in `project-data.spec.mjs` does), or holds the timer (`holdTimers` in `wall-helpers.mjs`).
- Read a text that changes while the page is still asking the server with `toHaveText`, `toContainText` or `expect.poll`, never once with `evaluate` or `textContent`.
- Show that a new test can fail: put the fault in, see the test fail, and take it out again.
