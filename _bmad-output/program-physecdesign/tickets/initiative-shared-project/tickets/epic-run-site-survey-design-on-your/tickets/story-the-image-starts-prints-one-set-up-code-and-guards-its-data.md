---
tracker_id: "SCRUM-451"
id: 1
type: story
title: "The image starts, prints one set-up code and guards its data"
parent: "epic-run-site-survey-design-on-your"
covers: ["E21-REQ-01", "E21-REQ-02", "E21-REQ-03", "E21-REQ-04", "E21-REQ-05", "E21-REQ-06", "E21-REQ-07", "E21-REQ-08", "E21-REQ-09", "E21-REQ-10", "E21-REQ-11", "E21-REQ-12", "E21-REQ-13", "E21-REQ-14", "E21-REQ-15", "E21-REQ-16", "E21-REQ-17", "E21-REQ-18", "E21-REQ-19", "E21-REQ-20"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-5", "INV-6"]
context: ["_bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md", "_bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md"]
after: []
refined: true
hitl: false
risk: high
---

# The image starts, prints one set-up code and guards its data

## Description

An operator starts the image on an empty volume, finds a set-up code in its output and completes set-up with it. This part has no web server yet: the checks reach the application over its Unix socket.

**The start.** It checks its settings and the bundle, takes the lock, checks whose records they are, and learns from the runtime whether set-up is open. Only then is there a code (`decisions.md`, D-1 and D-5).

**The words.** The set-up page and its refusals stop naming Cloudflare (D-10).

Source criteria of the epic met here: One Docker image; x64 and arm64 on glibc; first-run set-up with the printed code; a start while no administrator exists prints a new code and the earlier one stops working; once an administrator exists, no start does; by default the application's port is not published (it has none).

## Requirements

- **E21-REQ-01 — One image (parent R32):** The application's image shall hold the open-source runtime at the version of the lock file, the Worker bundle that the deploy command would send to Cloudflare, the app's files and the configuration.
- **E21-REQ-02 — Both platforms (parent R25):** The image shall be built for x64 and for arm64 on a glibc base and start on both.
- **E21-REQ-03 — Printed (parent R25):** WHEN the server starts and no administrator exists, it shall print a new set-up code once the server that takes this code answers.
- **E21-REQ-04 — The earlier one ends (parent R25):** WHEN a start has printed a set-up code, the server shall refuse every earlier one.
- **E21-REQ-05 — It works (parent R25):** WHEN set-up is sent with the printed code, the server shall create the first administrator.
- **E21-REQ-06 — None afterwards (parent R25):** WHILE an administrator exists, no start shall make or print a set-up code.
- **E21-REQ-07 — Not known, no code (parent R25):** IF a start cannot learn whether an administrator exists, THEN it shall end with the reason and make no code.
- **E21-REQ-08 — Where the code is (parent R25):** The server shall hold the set-up code nowhere but in its output and in the memory of its own processes.
- **E21-REQ-09 — The runtime ends (parent R25):** IF the runtime ends by itself, THEN the container shall end too, so that the next start decides about the code again.
- **E21-REQ-10 — Another installation's data (parent R25):** IF the records belong to an installation with another host name, THEN the start shall end with both names and change nothing.
- **E21-REQ-11 — A real change of name (parent R25):** WHERE the operator has confirmed the earlier host name, the start shall take the new one and keep every record.
- **E21-REQ-12 — In use (parent R25):** IF another container uses the records, THEN the start shall end with an explanation, and the other shall go on.
- **E21-REQ-13 — No acceptance build (parent R25):** IF the Worker bundle holds an address under `/api/v1/acceptance/` or cannot be read, THEN the start shall be refused.
- **E21-REQ-14 — Few rights (parent R25):** The containers shall run as a user other than root, without capabilities and with a read-only file system.
- **E21-REQ-15 — A clean stop (parent R25):** WHEN the container is stopped, the server shall finish the requests in progress for up to 60 seconds and end.
- **E21-REQ-16 — Health (parent R25):** The container shall report itself healthy only while the installation answers and the start has decided about the code.
- **E21-REQ-17 — No secret in the image (parent R25):** The image's layers and history shall hold no file or value from outside the list of what goes in.
- **E21-REQ-18 — True words on both hosts (parent R32):** The set-up page and the refusals of set-up shall say where the code is found in words that are right on both hosts and do not say which host it is.
- **E21-REQ-19 — The deployment key (parent R25):** WHEN the server starts without a deployment key, it shall say what is not available and how to make one; IF the key has a wrong form, THEN the start shall be refused.
- **E21-REQ-20 — Checked on each change (parent R32):** Continuous integration shall build the image and run its checks on an x64 and on an arm64 machine.

## Invariants & Boundaries

- Binding invariants: INV-1 (one code), INV-2 (refuse, and lose nothing), INV-3 (its own data), INV-5 (no secret left lying), INV-6 (one product).
- Must not change: how set-up is counted, limited and refused in the installation object; the Cloudflare deploy command's behaviour and output; `npx workerd serve` with `config.capnp` by hand.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E21-REQ-03, 05, 06, 08 | An empty volume; set-up with the printed code; a restart | One code after the server answers; accepted; no code after the restart. The code not in `docker inspect`, `docker top`, a file of the container or the volumes | image check |
| E21-REQ-04, 09, INV-1 | Before set-up: a restart, `docker kill` and start, and the runtime killed inside the container | A new code each time; every earlier one `setup_code_wrong`, the newest accepted | image check |
| E21-REQ-07, INV-2 | The state route answers 500, something else than the exact form, nothing for the whole time, or the runtime ends at once | Exit code 1, the reason, no code in the output | Unit test with a stand-in for the runtime; image check with a socket folder that cannot be written |
| E21-REQ-06 | `SETUP_CODE` given to the container from outside, before and after set-up | Not passed on, never accepted | image check |
| E21-REQ-10, 11, INV-3 | A volume of `a`, started as `b`; with the wrong name before; with the right one; records without a remembered name | Refused with both names, all files of the volume byte for byte as before; refused; started with every record; refused until `unknown` | Unit test; image check |
| E21-REQ-12, INV-1 | A second container on the volume in use; then the first killed by force | The second ends with the explanation and prints no code, the first answers on; then a start succeeds | image check |
| E21-REQ-13 | A bundle with `/api/v1/acceptance/`; one that cannot be read; the prefix here and in the deploy command | Refused at the start and at the build; the same text | Unit test; image check |
| E21-REQ-14, 16, 17 | The running container; a marked `.env` and `.dev.vars` beside the sources | Not root, no capability, no write outside the volumes and memory; healthy only after the decision; the mark in no layer and not in the history | image check |
| E21-REQ-15 | Stop when idle, and with a request of some seconds in progress | Exit code 0; the request is answered | image check |
| E21-REQ-18 | The set-up page, each refusal, and an empty code | The words of D-10; no "Cloudflare" | `setup.spec.mjs` in Chromium, `setup-client.test.ts` |
| E21-REQ-19 | No key, a key of a wrong form, a key other than the one of the records | The line with the command; refused without the value; one line and the start goes on | Unit test; image check |
| E21-REQ-01, 02, 20 | The job on both machines; the version the image's runtime reports | Green on x64 and arm64; the version of the lock file | Continuous integration |

Verify: Start the image on an empty volume: a code is printed and works. Restart before set-up: a new code, and the earlier one is refused. Restart after set-up: no code.

## References

- parent — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/epic-run-site-survey-design-on-your.md, sections Requirements, Invariants and Boundaries
- decisions — _bmad-output/program-physecdesign/tickets/initiative-shared-project/tickets/epic-run-site-survey-design-on-your/decisions.md
- architecture — _bmad-output/program-physecdesign/architecture-PhySecDesign-2026-11-18/architecture-PhySecDesign-2026-11-18.md (AD-1, AD-16, AD-17, AD-21)
- design — _bmad-output/program-physecdesign/ux-PhySecDesign-2026-11-18/ux-PhySecDesign-2026-11-18.md, section 17.2 Getting in
- constraints — _bmad-output/program-physecdesign/program-physecdesign.md, section Constraints (C1 to C18)

## Notes

- Files: `site-studio/deploy/selfhost/`: `Dockerfile`, `Dockerfile.dockerignore`, `start.mjs` with its rules in modules that have no side effects, `config.capnp` (the `SETUP_CODE` line); `site-studio/deploy/setup-code.mjs`, taken out of `scripts/deploy-cloudflare.mjs`; `src/admin/setupClient.js`, `shared/refusal.ts` (one line), comments in `server/env.ts`; `server-tests/selfhost-image.mjs`, `host-config.test.ts`, `setup-client.test.ts`, `selfhost-address.mjs`, `selfhost-email.mjs` and `deploy/selfhost/smoke.mjs` (they add a `SETUP_CODE` binding that the file will now have); a unit test of the start's rules; `browser-tests/setup.spec.mjs`; `.github/workflows/test.yml`; `package.json`.
- Tests worth running: unit tests of the start's rules and of the deploy command; `host-config`, `host-config-flags` and `setup-client` on the server side; `setup.spec.mjs` (words); the three existing `smoke:selfhost*` commands, because `config.capnp` changes; the image check. Show that the checks can fail by putting in, one at a time: print before serving; make the code before asking; take any answer but `closed` for open; leave out the lock; check the name after the runtime started; pass the outside `SETUP_CODE` on; put the code into an argument; copy the whole folder into the image.
- High risk: records or access could reach the wrong person. Beyond the criteria, the separate reviewer tries by hand to become administrator with an old code, with a code read by a user without Docker rights, or in the moment between two starts; get a code after set-up by making the state route fail; start on another installation's volume in every way Docker offers.
- The entrypoint decides from a table of states (asked, open, closed, not known, ended) in a module without Docker or processes, with a row for what comes late or twice: a stop signal while it asks, the runtime ending just after it answered, a stop between the two runtimes.
- The runtime inherits the lock's file handle on purpose: the lock must last while either process lives.
- `installation.json` is written completely or not at all (a file beside it, then a rename), and flushed, before the runtime first starts. An empty volume with a file half written must not lock the operator out.
- A leftover socket file is removed only under the lock.
- Record the time of the CI job on both machines, and set its limit from that.
