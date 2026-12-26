# Testing

The commands are in `README.md`, under "Commands". This file says how to use them.

## What to run

- Before each commit: type check, unit tests, and the server and browser test files that the change affects.
- The whole server and browser suites run in CI on each pull request. Run the whole browser suite locally at most once, before a merge.
- Do not repeat a run on code that has not changed since it passed.

## Browser tests

- **One run at a time.** The test servers have fixed ports, so a second run cannot start. Agents that share this folder agree on who runs.
- **Do not build during a run.** The servers serve `dist/`. Editing source is safe.
- **Run affected files on the present build** with `npm run test:browser:built -- <file names>`. It uses the project's configuration; `npx playwright test` without `--config` does not. After changing the app, build first.
- **Read a failure's trace before running again.** On this computer each run keeps its own folder in `test-results/` for a week: `npx playwright show-trace <trace.zip>`. In CI a failed job uploads its traces.
- **Traces stay out of the repository.** They hold what the test typed. A test that handles an access token turns its trace off.

## When you add something

- A control in the workspace goes into `browser-tests/editing-controls.mjs`, as one that edits or one that stays for a Viewer. `view-only.spec.mjs` fails otherwise. Give it a use in `every-control.spec.mjs` too, with what it saves, or why it saves nothing.
- A screen's tests call `expectSharedClasses` (see `AGENTS.md`, "Shared parts").
- Show that a new test can fail: put the fault in, see the test fail, and take it out again.
