---
title: "The image starts, prints one set-up code and guards its data"
ticket: 1
status: done
interactive: false
review: "medium by the builder, a separate review, and a second review of its fixes; all findings fixed"
baseline_revision: "f500fed9a3579557a7105f4b46b97c4e398130cd"
---

# The image starts, prints one set-up code and guards its data: result

Paths are under `site-studio/`. The application has its image. On an empty volume it prints one set-up code once the server that takes it answers; once an administrator exists no start makes one; a start on another installation's records, on records in use, or on a volume it cannot write refuses with a line and no code. The set-up page's words are true on both hosts.

## What was built

| File | What |
| --- | --- |
| `deploy/selfhost/Dockerfile`, `Dockerfile.dockerignore` | The `app` target. Context: the repository root. Stage `bundle`, replaceable by `--build-context bundle=<folder>` |
| `deploy/selfhost/start.mjs`, `start/*.mjs` | The start: `prepare.mjs` (before the runtime), `machine.mjs` (table of states and events), `supervise.mjs` (carries it out, testable with a stand-in) |
| `deploy/selfhost/health.mjs`, `check-bundle.mjs` | The health check; the build's refusal of an acceptance bundle |
| `deploy/setup-code.mjs`, `bundle-check.mjs`, `deployment-key.mjs` | Taken out of the deploy command, used by both |
| `deploy/selfhost/config.capnp` | The `SETUP_CODE` line. The three smoke checks and `deploy/acceptance/smtp.mjs` no longer add their own |
| `server-tests/selfhost-image.mjs` (`npm run smoke:selfhost-image`) | The image check, group `start` |
| `tests/selfhost-start.test.mjs` | 76 unit tests of the rules |
| `.github/workflows/selfhost-image.yml`, `test.yml` | The check on `ubuntu-latest` and `ubuntu-24.04-arm`, where the browser tests run; also by hand |
| `src/admin/setupClient.js`, `shared/refusal.ts`, `server/env.ts` | The words of D-10 |

## Verification & AC Proof

`U` is `tests/selfhost-start.test.mjs`; `I` is `npm run smoke:selfhost-image`, which passed on linux/amd64 and, emulated, linux/arm64, both with a finished bundle (`--build-context`).

| ID | Implementation | Test | Observed |
| --- | --- | --- | --- |
| E21-REQ-01 | `Dockerfile:29` | I: runtime's version against `package-lock.json`; `/app` against the list | Pass |
| E21-REQ-02 | `Dockerfile` | I on both platforms | Pass. Emulated here; on a real arm64 machine in run 53083319543 on GitHub, 2027-01-01, on 49ca57e |
| E21-REQ-03 | `machine.mjs:73`, `supervise.mjs` | U "set-up open: ..."; I "one code, printed once the server answers" | Pass |
| E21-REQ-04, INV-1 | `machine.mjs`, `runtime.mjs` | I: restart, `docker kill`, the runtime killed; every earlier code `setup_code_wrong` | Pass |
| E21-REQ-05 | as above | I: set-up with the newest code | Pass |
| E21-REQ-06 | `machine.mjs`, `runtime.mjs:12` | U; I: no code after restart or kill; outside `SETUP_CODE` refused and not in the runtime's environment | Pass |
| E21-REQ-07, INV-2 | `machine.mjs`, `ask.mjs` | U: 500, another form, another word, no JSON, nothing, ends at once; I: broken configuration, a bundle answering 500 | Pass |
| E21-REQ-08, INV-5 | `runtime.mjs:12`, `start.mjs:29` | I: not in `docker inspect`, `docker top`, or any file of the container and its volumes; U: in no argument | Pass |
| E21-REQ-09 | `machine.mjs` | U; I: runtime killed, container exit 1 | Pass |
| E21-REQ-10, E21-REQ-11, INV-3 | `records.mjs:38`, `prepare.mjs:33` | U; I: another name refused, volume byte for byte as before; confirmed change keeps the records and their key; without a name only with `unknown` | Pass |
| E21-REQ-12 | `lock.mjs`, `prepare.mjs` | U; I: second container refused, the first answers, a start succeeds after `docker kill`; the runtime holds the lock | Pass |
| E21-REQ-13 | `bundle-check.mjs`, `check-bundle.mjs` | U; I: refused at the start (also unreadable) and at the build | Pass |
| E21-REQ-14 | `Dockerfile` (`USER 65532:65532`) | I: uid, no capability, `EROFS` | Pass for the image's user. Capabilities and the read-only system are the run's flags, which part 2's Compose file has to give |
| E21-REQ-15 | `start.mjs`, `machine.mjs` | I: a request in progress answered, exit 0; idle stop, exit 0 | Pass |
| E21-REQ-16 | `health.mjs:9` | U; I: healthy only with the start's decision, never after a refusal | Pass |
| E21-REQ-17, INV-5 | `Dockerfile.dockerignore` | I: planted `.env`, `.dev.vars` and plain files; history and every layer searched | Pass |
| E21-REQ-18 | `setupClient.js`, `refusal.ts` | `setup.spec.mjs` in Chromium, 21 pass; `setup-client.test.ts` | Pass. WebKit: NOT VERIFIED (CI) |
| E21-REQ-19 | `settings.mjs:31`, `lines.mjs:9` | U; I: no key, another key, a wrong form | Pass |
| E21-REQ-20 | `selfhost-image.yml` | YAML parsed only | NOT VERIFIED until the pull request is marked ready |
| INV-6 | `Dockerfile` | The bundle is `npm run build`'s; `config.capnp` gains one line | Pass |

Runs: `npm run typecheck` pass; `npm test` 2,298 pass; `test:server` for `host-config`, `host-config-flags`, `setup-client`, `setup-routes`, `setup-store`, 89 pass; `smoke:selfhost`, `smoke:selfhost-email`, `smoke:selfhost-address` pass; `test:sites` 4 pass. The rest of the server suite and of the browser suite was not run.

The default build (`npm ci` and `npm run build` in the `bundle` stage) was run once, amd64, with this machine's proxy certificate added in a copy of the Dockerfile outside the repository and `--network host`. It built, with the lock file's `workerd` and 260 client files, as the local build. Unchanged on an ordinary machine: NOT VERIFIED. That was before the change of user, which touches the last stage only.

## Faults put in and taken out again

| Fault | Caught by |
| --- | --- |
| The code printed as soon as the runtime is started | U "set-up open: ..." and two more; I "printed 2 codes, not one" |
| The code made before asking | U "set-up open", "set-up closed" and more |
| Any answer but `closed` taken for open | U "the state route answers a 500 / another form / another word / no JSON" |
| No lock | U "a volume in use is refused...", "the lock is held while a child..."; I "A second container" |
| The name checked after the runtime started | U "another installation's volume is refused..."; I "A refused start changed the records volume" |
| The outside `SETUP_CODE` passed on | U "the runtime gets the key and the code..."; I "the runtime was given a SETUP_CODE" (I passed this fault until it was given that check) |
| The code put into an argument | U, the same test. Not run in I: the runtime refuses an argument it does not know |
| The whole folder copied into the image | I "/app holds files that are not on the list" |
| The lock not handed to the runtime | I "The runtime does not hold the records lock" |
| The runtime stopped by force | I "A request in progress at the stop was not answered" |
| An earlier runtime's event believed; a stop between the two runtimes ignored; the runtime's end ignored; healthy without the decision | U |

## Changes to the decisions (in `decisions.md`)

- D-7.5: **user 65532, not 1000.** Measured: a user of the server with the container's number reads `/proc/<pid>/environ` (the code, the deployment key) and the volumes through `/proc/<pid>/root`, without Docker rights; 1000 is `ubuntu` on the build machine.
- D-5.8 to 10: a second lock on the socket folder; 1 MiB free required on the records volume; what counts as records.
- D-7.4 and D-11.2: the context is the repository root; the CI job is a workflow of its own.

## Limits

- On the server, root, whoever may use Docker, and a process of user 65532 can read the code and the key.
- A volume with less than 1 MiB free refuses a start, also for an installation that is set up.
- Set-up completed within about 5 seconds of an end of the server may be noted only at the next start (`decisions.md`, Limits 8).
- The code's lines name `https://<host>` without a port: `HTTPS_PORT` is part 2's.
- `docker stop` without a time gives 10 seconds, not 60. Part 2's Compose file sets 60.
- A disk that fills later, and the lock on a network disk, are not shown (2.25, 2.26).

## Left to later (in `deferred-work.md`)

2.23 (missing or other key, "deploy it again"), 2.25 and 2.26 (the volume), 9.2 (bundle, licences, digests), 9.3 and 9.7 (`updating`, restart policy, the updater's way in), part 4 (the manual's chapter 3 quotes the earlier words).

## Not verified

The CI job and its time on either machine (the check took 157 s here on amd64 with a finished bundle, 292 s for emulated arm64; the limit of 20 minutes is D-11's, not measured there). A real arm64 machine. A start of the workflow by hand, which GitHub offers only once the file is on the default branch. Rootless Docker, a SELinux host, a records folder mounted from the host.

## Review

Medium, both passes by the builder, as no agent could be started: the ticket asks for a separate `bmad-code-review` and the hand attacks of its Notes. Found and fixed: the user number (above); unit tests that rested on a fast machine, hung instead of failing, or could not run on Windows; the image check passing the outside code; the exit not waiting for the last line. Verdict: ready for the separate review.

## Separate review

A separate reviewer confirmed each finding with Docker. Rulings: Claude, accepted on the product owner's instruction. Each test below was seen to fail with its fix taken out (`U` in `tests/selfhost-start.test.mjs`, on a copy of the sources; `I` the image check).

| Finding | What became of it | Test that fails without it |
| --- | --- | --- |
| F1 medium: records partly lost, a code printed | Fixed: the note `"setUp":true` in `installation.json`; `open` with the note is refused; empty records are said (`machine.mjs`, `records.mjs`, `run.mjs`) | U "set-up is noted while serving, and a later start that hears open gives no code"; also, with one part out each: "set-up was completed and the runtime says open", "set-up completed while serving", "a note that cannot be written", "the note ... kept by a change of name", "records that are empty". I "an installation that was set up and lost its records" (passes; faults shown in U) |
| F2 medium: two servers on one `do/` | Fixed: a lock on the folder `do/`; a mount at or below `do/` refused (`lock.mjs`, `mounts.mjs`, `prepare.mjs`) | U "the records folder itself is locked", "records that are no volume are refused, and so is a records folder mounted by itself"; I "a second installation cannot run on the first one's records folder" |
| No volume given | Fixed: refused, with the `--volume` to give | U "records that are no volume are refused"; I "No records volume" |
| F3 low: `SITE_HOST_BEFORE` stays active | Fixed: "Now remove SITE_HOST_BEFORE."; a line while it is not needed; `unknown` refused as `SITE_HOST` | U "an earlier name that is not needed is said at each start" (each of the three parts) |
| F4 low: no writable `/tmp` | Fixed: refused before the lock | U "a temporary folder that cannot be written"; I "No memory folder at /tmp" |
| F5 low: probe and draft written through links | Fixed: removed, then opened `wx` | U "a link where the probe or the draft belongs is removed" |
| F6 low: `lock` as a pipe hangs | Fixed: opened without waiting, not through a link, plain files only | U "a lock that is a pipe or a link is refused at once"; I "A lock that is a pipe" |
| F7 low: a stop in the first moments is lost | Not solved in the image: a start script before Node would have the same gap. `--init` in the image check and the README; `init: true` noted on part 2's ticket | I "A stop at the very start was lost" (seen: exit 137 with `--init` taken out; the start is held back by a preload) |
| F8 low: 3,451 lines from a failing route | Fixed: the pause doubles to 2 seconds | U "a route that keeps failing is asked less and less often"; I fewer than 500 lines |
| T1: socket lock held by the runtime | The image check reads the runtime's `fdinfo` for the three locks, as an open file alone proves no lock | I |
| T2: "decided" removed at start and stop | Tested through `start/run.mjs`, taken out of `start.mjs` | U "a mark left by an earlier start is removed", and the whole-start test's stop |
| T3: last line at the exit; record before `do/` | Tested | U "the last line is not lost at the exit", "the record is written before the records folder is made" |
| T4: wording promised an order | Wording corrected; the order is the unit test's | |
| CI comment on 15 of 20 jobs | Now 17 | |

Runs after the fixes: `npm run typecheck` pass; `npm test` 2,321 pass; `npm run build`; `npm run smoke:selfhost` pass; the image check, group `start`, pass on amd64 (169 s) and emulated arm64 (332 s), with a finished bundle. The server and browser suites were not run: no file they read changed. The epic's requirements are unchanged: no promise changed.

## Second review, of the fixes

It found the fixes sound, with six things left. Each new test was seen to fail with its fix taken out.

| Finding | What became of it | Test that fails without it |
| --- | --- | --- |
| G1 medium: data at the volume's root, then `unknown` adopted an empty `do/` and printed a code | Refused unless `do/` holds something; nothing changed; the line names `do/` | U "records that lie beside do/ are never adopted" |
| G2 low: no test that only `closed` is noted while waiting | Test added | U "while set-up is open, only the word closed is noted" |
| G3 low: the pauses and the 2-second limit untested | Tests on a clock of the test's own | U "a route without an answer", "it asks every 5 seconds", "a note that fails is tried again every 5 seconds" |
| G4 low: the runtime made new databases before the refusal | With the note and an empty or missing `do/`, refused before the runtime; the line says to copy the volume first | U "set-up was completed and do/ is empty or gone" |
| G5 low: README told to empty the storage folder | It says that with the image a new volume is needed | none, words |
| G6 low: comment on a stop in the first moments | `start.mjs` says 143 under an init process | none, words |

Runs after these: `npm run typecheck` pass; `npm test` 2,327 pass; the image check, group `start`, pass on amd64. Arm64 and the smoke test were not run again.

## CodeRabbit, 2026-12-31

One round on the pull request, fixed together (Claude, accepted on the product owner's instruction).

- The socket folder's lock is taken before anything on the records volume changes, so a change of name refused for it leaves the volume as it was.
- `do/` is made and probed before `installation.json` is made or changed. A probe file left in `do/` by a start cut off counts as no record.
- Tests tightened: the records lock after its holder ended, the key command's result, and the exit code of a stop read before the container starts again.
- Words: INV-5's exceptions for certificate keys, E21-REQ-34 and tokens in a path, E21-REQ-38 and names that differ only in their dots, and the README on a new code after a hand start.

Run after it: `npm test` 2,364 pass, 1 skipped; `npm run typecheck`; `npm run build`; the image check, group `start`, pass on amd64. Arm64 and the https group were not run again.
