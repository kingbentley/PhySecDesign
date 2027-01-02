# Testing

The commands are in `README.md`, under "Commands". This file says how to use them.

## What to run

- **Run only the tests that the change could break** (the product owner, 2026-12-29). Before a run, name each test file and what in the change could break it; leave the rest out. After a fix, run the tests of that fix, not the whole list again.
- Before each commit: type check, unit tests, and the server and browser test files that the change affects, the browser files in Chromium alone.
- After a change to `shared/` or to what a route takes or answers, also run the server tests that look at every route (a few minutes; `two-step-everyone` is the longest): `npm run test:server -- route-classes gate-routes gate-input-and-via token-routes signin-declarations two-step-everyone`. They fail for a field's name alone, in files that do not carry the name of what you changed.
- The whole server suite runs in CI on each push to a pull request. The whole browser suite, in Chromium and WebKit, runs there once the pull request is marked ready, and is not run locally: keep a pull request a draft until its last fixes are in.
- Do not repeat a run on code that has not changed since it passed.

## Browser tests

- **In CI each project runs in 7 shards** (`.github/workflows/test.yml`): `--shard` divides the files by test count, not by time, in name order except that files with their own `trace` setting are grouped apart. `npm run test:browser:built -- --project <name> --shard=<i>/7 --list` shows what a shard holds. Keep a new test from waiting for the next authenticator step: set accounts up with `confirmPreviousStep` (`accountThroughApi`, `turnOnThroughApi`) and take later codes from `nextCode`, passing it the `step` it last answered. Its code may be one step ahead, so do not use `currentCode` for that account afterwards. A shard that is cancelled at its 65 minutes (45 until 2027-01-01) is not a failed test: look at how long "Install the browser" took (18 minutes on 2026-12-31 and 20 on 2027-01-01, with a slow Ubuntu mirror; else about half a minute) and which tests had failed before changing anything.
- **One run at a time.** The test servers have fixed ports, so a second run cannot start. Agents that share this folder agree on who runs.
- **Do not build during a run.** The servers serve `dist/`. Editing source is safe.
- **Run affected files on the present build** with `npm run test:browser:built -- <file names>`. It uses the project's configuration; `npx playwright test` without `--config` does not. After changing the app, build first.
- **Read a failure's trace before running again.** On this computer each run keeps its own folder in `test-results/` for a week: `npx playwright show-trace <trace.zip>`. In CI a failed job uploads its traces.
- **A few files at a time, with a time limit.** Give a run in the background a limit and look at it when the limit is reached, so that one that hangs is seen. Ten minutes hold about 70 tests in Chromium (`--list` counts them); `every-control.spec.mjs` alone takes about 5.
- **A fault of the computer, not of the code:** "database is locked", no network buffers left, or a temporary file of esbuild that cannot be used. Run that file again alone, with nothing else at work. When it passes, name the test and the message in the result file. The same message a second time, in any run or story, is a fault of our test set-up until shown otherwise: find what the servers or runs share before running again.
- **Before a browser run or a walkthrough, see that the build is the present one.** `npm run build` must have ended without an error, and `dist/worker/index.js` and `dist/client/index.html` must both be newer than the last change to the source. A build that fails can leave the earlier files, or a new server beside a client that is old or not whole, since the server is built first.
- **`npm run build` fails on Windows with "remove …\esbuild-…: … being used by another process":** set `TEMP` and `TMP` for that shell to an existing folder `site-studio/node_modules/.tmp` and build again. esbuild passes the client's large chunk through a file there, and something holds such files in the usual folder.
- **Name a cause from what failed,** not from what changed last: which step, which file it left and how large that is. Until that is looked at, write "not known".
- **Traces stay out of the repository.** They hold what the test typed. A test that handles an access token turns its trace off.

## The self-hosted images

- `npm run smoke:selfhost-image` takes the groups `start`, `https` and `settings`; name one to run it alone. Run a group when what it checks changed. Where `npm ci` inside Docker cannot reach npm, set `SELFHOST_BUNDLE` to a folder with `bin/workerd`, `dist/client` and `dist/worker/index.js`, and make that folder anew after `npm run build`.
- `settings` makes internal Docker networks and a mail server of its own. It needs no address or service outside the machine.
- `npm run smoke:selfhost-certificates` (about 6 minutes) has a private certificate authority. No check may ask a public one. Set `SELFHOST_OTHER_PORTS=1` where something else uses ports 80 and 443 at times.
- Walk the manual from its text, in its order, as a person who is not root; try a copy of the source made with `umask` 077 too. A script that sets things up in its own order passes over a wrong order in the text.
- The licence texts in `deploy/selfhost/licenses/` are made by `scripts/make-image-licenses.mjs`; run it again when Caddy, `workerd` or a package of the application changes. The unit tests and the `https` group fail when it was not.

## When you add something

- A control in the workspace goes into `browser-tests/editing-controls.mjs`, as one that edits or one that stays for a Viewer. `view-only.spec.mjs` fails otherwise. Give it a use in `every-control.spec.mjs` too, with what it saves, or why it saves nothing.
- A screen's tests call `expectSharedClasses` (see `AGENTS.md`, "Shared parts").
- A window or a row with buttons is measured at 1280 and 375 with the longest names it can hold (80 letters): `expectWholeButtons` of `browser-tests/whole-buttons.mjs`. `scrollWidth` does not see a row that runs out to the left.
- When the page begins to do something by itself (send, read again, load again), look through the older browser tests for those that reach that moment. A project's page sends a typed value 2 seconds after the last key, so a test that then signs out, ends the session, changes a role or reloads first waits for the answer and for "Saved" (as `endedInTabOne` in `project-data.spec.mjs` does), or holds the timer (`holdTimers` in `wall-helpers.mjs`).
- A shared project's page also asks every 3 seconds what has changed (`/api/v1/project/news`), and learns a role, a removal, another account or an ended session by itself. Hold the checks off (`withoutChecks` of `wall-helpers.mjs`) in a test that changes the session, the account or a role behind the page, makes up a refusal, or is about what a save or a reading tells the page: from before that step until the page is meant to hear of it. Without that the test passes on a fast machine and fails on a slow one. Holding them after a lost reply is too late: hold them from before it. To find such tests, set `CHECK_EVERY_MS` in `src/projects/newsChecks.js` to 150 for a build that is never committed, run the files that open a shared project's page, and judge each failure: it rests on no check coming (hold them off), it is about the 3 seconds themselves (leave it), or the app is at fault. A serial file stops at its first failure: take `mode: "serial"` out for that run. Afterwards restore the source and build again.
- Wrap a route handler in `untilClosed` (`project-test-helpers.mjs`) when it asks the server and a request can still be with it as the test ends, such as a check's or a reading's after a reload: the test otherwise fails, or the one after it, with "Response has been disposed" or "Test ended".
- With the page's clock stopped, move it to the next check in small steps: a long step also runs out the check's own 10 seconds (`nextCheck` in `project-news.spec.mjs`).
- Read a text that changes while the page is still asking the server with `toHaveText`, `toContainText` or `expect.poll`, never once with `evaluate` or `textContent`; measure a place again until it is right, too. In WebKit, Tab passes buttons over: there, move the focus with `focus()`.
- A phone hides the project panel and the inspector's fields. A test that looks at the list of buildings and floors calls `showBuildings` first, and one that types in the inspector uses `fillHidden` or opens the field as a person would. Only `webkit-iphone` has a phone's size, so a test without them fails first in CI. To see it before a push, run the new tests in Chromium at that size: for that run alone, give the `chromium` project of `browser-tests/playwright.config.mjs` the screen of `devices["iPhone 15"]` without its `defaultBrowserType` and `userAgent`. A floor that is chosen closes the list only as it opens, which for one not yet loaded is later than the press: wait for the floor and the list together.
- Put a stand-in for a browser's function on the class (`LockManager.prototype`), not on the object (`navigator.locks`), and assert that it was called. In WebKit one on the object seems to have been lost (by reading the failure, not proven).
- Show that a new test can fail: put the fault in, see the test fail, and take it out again.

## Random runs

A random run proves only what it reaches. Run a large one once for a change of the module it covers. Each has:

- **A set-up that is checked.** Before the first step, assert that the store holds every item the set-up adds. Give the set-up identifiers that the run's counter cannot make again, and use identifiers of the real form (UUIDs), as the page refuses others without a word.
- **Counts that are checked.** Count each outcome the run is for, each kind of item that was saved, and each reply the page read as saved. At the end assert a least number for each, and never lower one to make a run pass: change the mix of steps until the situation comes up often.
- **Checks outside the code under test.** A check that runs inside a callback of the queue or of a state machine only notes what is wrong in a list. The run asserts after each step that the list is empty: thrown inside, it is taken for a lost reply.
- **Narrow excuses.** Where the run forgets a value or allows a repeat, it first checks the reason: the person was offered that value, the reply could not be read. A wider excuse hides the fault that the run is for.
- **Faults put in.** Break each promise once and see the run fail. Name in the result file each fault that the run does not catch, with the fixed test that does.

Give the number of orders in a result file only together with the counts.
