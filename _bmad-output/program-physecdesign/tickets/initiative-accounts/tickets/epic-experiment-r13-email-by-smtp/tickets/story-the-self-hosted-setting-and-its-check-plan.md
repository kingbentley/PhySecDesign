---
ticket: 5
title: 'Story 1.18, spec 5: The self-hosted setting and its standing check'
type: 'feature'
created: '2026-12-18'
status: 'done'
route: 'dispatch'
baseline_revision: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/brownfield.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-experiment-r13-email-by-smtp/wording.md'
---

> **Touches what the server may reach: build with an Opus implementer. Owns criteria 4, 5, 14 and 15.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> May go ahead of build 4 (D-22).

## Intent

**Problem:** A private mail server cannot be used, and no check covers self-hosted email.

**Approach:** A documented, commented block in `config.capnp` and a script that proves it on the built bundle. Builds to D-16, D-20.

## Boundaries & Constraints

**Always:**
- `config.capnp`: two marked, commented pieces, the network service and the `globalOutbound` line, with a placeholder address and certificate file. The active text stays as delivered; `host-config.test.ts` asserts that no network is active and that the block keeps `trustBrowserCas = true`.
- `server-tests/selfhost-email.mjs` follows `smoke.mjs`: the built bundle, a temporary copy of the configuration beside the original, secrets made at run time, `workerd`'s output held in memory and never echoed. It uncomments the block by its markers and fills in `127.0.0.1/32` and the run's authority. It fails if the markers are missing.
- The HTTP cases use the same temporary configuration with the block filled in, since the delivered network refuses the stand-in's loopback address too, and add `EMAIL_STAND_IN`. The script stays outside `deploy/`.
- The settings read answers `selfhost`.
- `npm run smoke:selfhost-email`, and a CI step after "Self-hosted smoke test". It also runs on Windows.
- README: the section `wording.md` describes.
- The private server is on a loopback address, which the runtime treats as private. If CI's Linux runner has another private address of its own, use that one too and record it; do not require it.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Open the default network.
- Print `workerd`'s output or a secret, also on failure.
- Commit a certificate or a key.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| As delivered (5) | the private server, both forms | `not_reached`; the server saw no connection; the log says the address is not allowed |
| With the block (4, 14) | the same | the message arrives, signed in |
| The block without the certificate | only the address | `secure_failed`; the log names the unknown issuer |
| The log holds the reason (15) | with the block: a certificate for another name, and one of a second authority; both forms | `secure_failed`; the log holds "NotValidForName" and "UnknownIssuer" and nothing of the password, user or link |
| The narrow address | the block for `127.0.0.1/32`, a server on `127.0.0.2` | `not_reached` |
| HTTP service | "Forgot password"; again with a stop between request and send | the stand-in receives the message (1.17's evidence C7) |
| SMTP job | "Forgot password" through the private server, with a stop between request and send | arrives once |

## Code Map

`deploy/selfhost/config.capnp`, new `server-tests/selfhost-email.mjs`, `server-tests/host-config.test.ts`, `package.json`, `.github/workflows/test.yml`, `site-studio/README.md`. Starting point: story 1.17's one-off run, described in its `evidence.md`.

## Tasks & Acceptance

- [x] Tests first, run failing.
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, `npm run smoke:selfhost-email`.

**Done:** every row passes here; the CI step is seen to pass once the story's pull request exists, and build 8 says if it has not been seen. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers, each a subagent started on `opus` at medium effort: Blind Hunter (B, 12 findings), Edge Case Hunter (E, 9), Verification Gap (V, one gap and 3 others). None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1 | The second try after a late stop can meet the first try's message and fail falsely | medium | True: the pending job sends after the restart | patch: the retry is removed, a late stop fails the row |
| B2 | Only the last reset link's secret is searched for in the log | low | True when more than one arrived | patch |
| B3 | The header says both forms everywhere; the SMTP job uses one | low | True. The matrix asks for one | patch: header |
| B4, V1 | Nothing shows that public addresses and the usual authorities still work with the block on | medium | Shown: without `"public"` the check passed. Both lines are held as text only. Showing it needs a connection to a public address, which this check must not make | patch: header says so. The rest deferred: limit 1 of the build record |
| B5, E1 | `/32` on an IPv6 address allows a huge range | medium | True for a name that leads to an IPv6 address | patch: README and comment |
| B6 | Not said that the number must be the one the mail server's name leads to | medium | True: the runtime checks the address the name gives | patch, with B5 |
| B7, E3 | The README does not explain the log's "not allowed" | medium | True, but `wording.md` lists two reasons, for a failed secure connection, and the builder adds no other text | not changed: question 1 |
| E2 | Nor an expired certificate, or the server's own certificate given as the authority's | medium | The words exist in the runtime; what each case logs was not seen | not changed: question 1 |
| B8 | Not said that every port of the address is opened | low | True | patch: "on any port" |
| B9 | Not said that a new release's `config.capnp` drops the setting | medium | True in principle; no self-hosted release or update exists yet, and the image's way of taking the setting is story 2.21's | rejected; note for story 2.21 |
| B10, E9 | macOS has no `127.0.0.2` by default, so the check fails there | low | True; it runs on Windows and Linux as asked, and the failure names the address | rejected |
| B11 | A storage folder made during an interrupt's clean-up stays | low | True | patch |
| B12 | A start-up failure says only the exit code | low | True; the spec says never to print the runtime's output | rejected |
| E4, E5, E6 | A deletion error skips the search, replaces the failure or leaves folders; an incomplete clean-up after Ctrl+C is not said | medium | True on Windows | patch |
| E7 | The runtime ending by itself after the last request passes unseen | medium | True | patch, shown to fail |
| E8 | Waiting for the log to rest has no limit | low | The log is written only for requests and jobs; CI's own limit ends it | rejected |
| V2 | Two hosts are hidden from the sweep of the tests' hosts | low | True; one needlessly | patch for that one; the other says so and is checked when it runs |
| V3 | With the usual authorities off, a wrong name is logged in other words | low | Seen; only for a setting the README says not to use | rejected |
| V4 | The machine's own address is only observed | low | As the spec says | rejected; its line is to be read in the first CI run |
## Build Record

Building on branch `claude/story-1-18-build-5-c292ac`, from `story/1.18` at `70c22c0` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Commands run in `site-studio/`, where `npm ci` has been run.

### Notes for the implementer

How this session reads the points the spec leaves open:

- **The block.** Two commented pieces in `config.capnp`, each between a start and an end marker line: a service of its own name holding the `network` (`allow = ["public", "10.1.2.3/32"]`, `tlsOptions` with `trustBrowserCas = true` and `trustedCertificates = [embed "…"]`), and the Worker's `globalOutbound` line naming it. An administrator uses it by removing the leading `# ` of the lines between the markers; explanation lines are told apart from configuration lines, so that nothing else is ever uncommented. A short comment says what to put in. The example address and file name are placeholders. The active text does not change by a character.
- **One helper for the text.** Uncommenting, filling in the address and the certificate file, leaving the certificate out, adding a binding: plain functions on text in a small module beside the script, imported by it and by `host-config.test.ts`. Each throws when a marker, the address, the certificate line or the line that trusts the usual authorities is missing or there twice. Line endings may be CR LF.
- **`host-config.test.ts`** also shows: the file as delivered has no active network; the uncommented text differs from it only in the block's lines, keeps `trustBrowserCas = true` and the public addresses, and adds exactly one address (a `/32`) and one certificate file; a missing marker throws.
- **Temporary files** stand beside `config.capnp`, so that `embed "../../dist/…"` still resolves, with names that git already ignores: `.smoke-*.capnp` (root `.gitignore`). `embed` does not mind the ending, so the copy of the run's authority certificate can have such a name too. All are removed in a `finally`, with the storage folder; after a failure as well.
- **Set-up code:** a binding in the temporary copy only, read from the environment (`fromEnvironment`), as build 4's run did, so the code is in no file. The deployment key likewise, as delivered.
- **The stand-ins are the server tests' own:** `email-stand-in.mjs`, `smtp-stand-in.mjs`, `test-certificates.mjs`, started in this process through the environment variables they read. `GET /control/…` answers hold made-up passwords: read, compare as booleans, never print. Change them only where a row needs it.
- **No real service may be reached.** With the block, public addresses are open, and the server sends to the real service when it does not accept the `EMAIL_STAND_IN` it is given (`emailStandIn` in `server/`). So the script checks the temporary configuration's binding is the exact form the server accepts before it starts, and the saved service key is made up. Every mail host is `localhost`, `127.0.0.1` or `127.0.0.2`.
- **The rows.** Work through the real routes: set-up, sign-in, public address, email settings, the test message (its reply has `outcome` and `step`), "Forgot password". Each expected refusal also has its reason: for "as delivered" and "the narrow address" the runtime's log says that connection to that address is not allowed, the stand-in's list of connections is empty, and a plain connection from the script itself to the same port works. For "the block without the certificate" the log names `UnknownIssuer`. Count log reasons from a mark taken before each attempt, so that one row cannot pass on another's line; the log line may come after the reply, so wait for it, bounded. "With the block" and the certificate rows run for both forms of encryption, with `localhost` or `127.0.0.1`, which the good certificate names.
- **After a stop.** "Forgot password" waits 2 seconds before it sends (`WAITING_DUE_MS`). Kill the process at once after the reply, and check that nothing had arrived when it had ended; restart on the same storage; the message arrives once, and no second one within some seconds after. If something had arrived before the process ended, the case was not made: say so and try it again, a bounded number of times, as `smoke.mjs` does with its codes. Without a stop as well, for the HTTP service. Check that the link's secret works, through the reset read route.
- **The log holds no secret.** At the end of every process, its whole output is searched for the password, its base64 forms as sent, the user name, every reset secret, the service key, the set-up code, the deployment key, the administrator's password and address. On a failure only the name of what was found is printed.
- **What is printed:** one line for each row, with outcomes, counts and fixed words only; the platform and the runtime's version; on a failure the row, the outcome and the `event` names of the log, never workerd's output. `smoke.mjs` prints start-up errors before anything is handled; here do not.
- **Cheap extras:** (a) `connection_lost` with the step `secure`, by a listener with the rule `secured: { close: true }`, both forms; (b) after a failed start of encryption, whether the connection is still open at the server some seconds later: an observation to print, never a failure (build 1b's note).
- **Linux's own address.** Only when an environment variable names it or on Linux in CI (`CI` set): the first private IPv4 address of this machine that is not a loopback one gets a listener too, refused as delivered and reached with a block naming it. The good certificate does not name it, so reaching it shows as `secure_failed` with `NotValidForName`. Print what was seen; it never fails the run, whatever happens. On Windows it is off, so that no firewall question appears; with the variable set to `127.0.0.3` the same path can be run here.
- **`workerd` and Windows:** paths with spaces, CR LF, no signal handling on kill; wait for the process to end before deleting its storage. Stop only processes started by the script, through their own handles. Nothing may be left behind after Ctrl+C either, as far as Node allows it cheaply.
- **CI:** one step after "Self-hosted smoke test" in `.github/workflows/test.yml`. The runner has `openssl`.
- **README:** a section "Email through your own mail server", saying what `wording.md` lists under "Documentation" and no more, in plain words for the person who runs the server. Where the reason is logged: the log of `workerd` on a self-hosted installation, with `NotValidForName` and `UnknownIssuer` explained; on Cloudflare no reason is shown. What Cloudflare cannot do is `decisions.md`, limits 3 and 15. D-16's limits belong there: the setting holds for every outgoing connection, and needs a restart. The command list gains the new script; the server tests and it need `openssl`. `npm run smoke:selfhost` is also in the sentence about keys made for each run.
- **No product code** (`server/`, `shared/`, `src/`) and no file of another build changes. A fault found there is reported, not fixed.

Rules for this build: nothing made up at run time is printed, also not by a failing check. Connect to nothing but this machine. No Wrangler or Cloudflare call; do not run `deploy/acceptance/smtp.mjs`. Commit and push nothing; do not touch `_bmad-output/`, `.claude/`, `.enola/` or `Site Studio UX screens.pdf`. Start no subagent. Write the test of the configuration and the script before the block, see them fail, and report how they failed. Then show that the script can fail: with the expectation's cause removed (for instance the block left commented, or the certificate check's listener given the good certificate), each kind of row fails with a plain message, no secret and nothing left behind. Run the affected test files, `npm run typecheck`, `npm test`, `npm run build` and both smoke scripts while working. The building session runs every check again. The Git Bash shell hangs on this machine: use PowerShell.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4), rendered from the main checkout's `_bmad`, since a worktree has none. Implementation and review fixes by one subagent on `opus`, no effort named. The three reviewers were asked for on `opus` at medium effort; all three reported Opus 5.5 and none could confirm its effort. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Tests first** (as the implementer reported): before the block existed, 6 of the 12 tests of `host-config.test.ts` failed, on the missing marker or lines, and the script stopped because the marker was missing.
- **The script can fail:** the implementer ran 15 altered copies, one fault each, and a simulated interrupt; after the review 6 more. Each fault gave a plain message and left nothing behind.
- **Checks** in `site-studio/`, run by the building session on the final code: `npm run typecheck` clean; `npm test` 1,443 passed; `npm run test:server` 102 files, 2,058 passed; `npm run build` and `npm run smoke:selfhost` passed; `npm run smoke:selfhost-email` passed, 19 lines `ok` over 13 processes, none of 51 secret values in their output. No browser test was run: nothing on a page changes.
- **Earlier tests changed:** none. `host-config.test.ts` gained four tests, each with LF and CR LF; its older assertion that no network is active holds as it was.
- **No product code changed, and no fault found in it.**

**Notes carried in:**
- Build 1b, a connection left open at the server after encryption failed: not seen here. With a wrong certificate 0 of 1 connections were open 3 seconds later, in both forms. Weak evidence, since the stand-in may close it itself; a handshake that never finishes was not tried. It does not matter for the result.
- `openssl`: said in the README.
- Build 4, `connection_lost` at `secure`: produced under the self-hosted runtime, in both forms.

**Seen:** the runtime logs "not allowed" for a refused address once for each process; a second attempt adds no line.

**For a ruling:**
1. **Should the README explain more of the log** (B7, E2)? The first thing an administrator with a private server meets is "could not be reached", with "not allowed" in the log; the README leads to the setting but does not name those words. Recommended: yes, one row for "not allowed", with the note that it is logged once after each start. The expired certificate only after its words have been seen.

**Limits found:**
1. With the block on, that public addresses are still reached and the usual authorities still trusted is held as text, not shown in a run (V1). A later approved real run could show it.

**For later builds:**
- Build 6: the README describes SMTP as offered; the page does not offer it until then.
- Build 8: read the CI step's result and its line "this machine's own private address" once the pull request exists.
- Story 2.21: a new `config.capnp` would drop the setting (B9).

**Not shown:** Linux and CI, the runner's own private address among them; that public addresses work with the block on; a real Ctrl+C at the keyboard.

## Orchestrator's verdicts (2026-12-19; Claude, accepted on Kevin's instruction)

Merged into `story/1.18` from `claude/story-1-18-build-5-c292ac` at `2730bd8`; the merged tree equals the branch's tree, so the session's checks were not rerun (typecheck clean, 1,443 unit, 2,058 server, build, `smoke:selfhost` and `smoke:selfhost-email` passed, on Windows).

**Checked by the orchestrator:** the report; the diff of `config.capnp` (comment lines only, the default network unchanged), `package.json`, `test.yml`, `README.md` and `host-config.test.ts`, read line by line. No product code changed. `selfhost-email.mjs` and `selfhost-network.mjs` were not read line by line.

**Review findings left open, accepted:** B9 (a new release's `config.capnp` drops the setting: note for story 2.21), B10/E9 (macOS lacks `127.0.0.2`), B12 (a start-up failure shows only the exit code, as the spec's "never print" asks), E8, V2's second host, V3, V4.

**Limit accepted (goes into the accepted limits at the whole-story review):** with the block on, no run shows that public addresses are still reached and the usual authorities still trusted; the tests hold those two lines as text only.

**To the product owner (wording):** the README sentences that `wording.md` does not cover word for word, listed in the build's report, and whether the README gains a row for "not allowed" in the log. Not decided here.

**Notes carried on:**
- Build 6: the README describes SMTP as offered; the page offers it from build 6.
- Build 8: read the CI step "Self-hosted email check" and its line on the machine's own private address; say if it has not been seen. Linux is unseen until the story's pull request exists.
- Story 2.21: keep the private mail server's setting when `config.capnp` is replaced by a new release.
- Build 1b's note (the connection left open after encryption failed): not seen here, on weak evidence; left as it is.

**Not verified:** Linux and CI; a real Ctrl+C; the two fixes the report says were not forced.
