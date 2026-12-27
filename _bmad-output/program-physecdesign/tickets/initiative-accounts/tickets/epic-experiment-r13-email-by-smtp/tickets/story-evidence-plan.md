---
ticket: 8
title: 'Story 1.18, spec 8: Evidence'
type: 'chore'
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

> **Touches no secret, access rule or product code: a Sonnet implementer may build it (D-23). Owns criterion 19.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> Last. After a failed gate it records the failure and what remains.

## Intent

**Problem:** The criteria are shown in the earlier builds and one real run.

**Approach:** `evidence.md`: each criterion with its test, command, date and result, and what is not shown.

## Boundaries & Constraints

**Always:**
- Run the checks of the earlier builds on the final code, the self-hosted script included.
- Cite build 4's record for criteria 2, 3, 12 and 13. Do not repeat the run.
- Each Taken row of `deferred-intake.md` with its test, and the lines ready for the freeze's dated entries.
- State what is not shown: other mail providers, servers without `PLAIN`, a private server on another machine, Safari, the job by SMTP across a real deployment.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Change product code. A failing criterion goes back to its owner.
- Call a real mail server or Cloudflare.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Every criterion | the trace | a row with test, command and result |
| Deferred rows | `deferred-intake.md` | each Taken row met, or why not |

## Code Map

New `evidence.md`; `acceptance-trace.md`.

## Tasks & Acceptance

- [x] Tests first, run failing (none here: the evidence only).
- [x] The work above.
- [x] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, both self-hosted scripts, and the browser files builds 6 and 7 name.

**Done:** no criterion without a result. Each change to an earlier test is listed in the build record with its reason.

## Review Triage Log

Review of 2026-12-19 by the workflow's three layers and, as story 1.17's build 10 advised, a reader of every cited test. Each is a subagent on `opus` at medium effort: Blind Hunter (B, 14 findings), Edge Case Hunter (E, 8), Verification Gap (V, no gap, 8 other findings), the citation reader (R, 25). S is this session's own. None is `high`; none needed a change of the spec.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, V8, E8 | Results still missing (C3's second run, C7, C8) | medium | True: the runs were under way | patch (session): filled in |
| B2 | `Passed` and "pending" cells contradict the rule | low | True | patch |
| B3, V5, E5, R4b | The comparison with the run's commit leaves out `config.capnp` | medium | 23 comment lines, seen in the diff | patch |
| V4, E4, R4 | Row 2 names a change that was not made (the list of outcomes) and misses `emailFailure`'s step | medium | Seen in the diff of `shared/email.ts` | patch |
| V1, E1, R1 | The failed test is said to have failed before its assertions | medium | `usual(world)` ends each pass, line 541 | patch |
| V2, E2, R2 | "Several" uncaught lines; there is one | low | True, log line 910 | patch |
| B8 | The failure rests on a likeness; no owner | medium | True. `email-helpers.ts` tries its control call twice since story 1.17, `smtp-helpers.ts` does not | patch: said so, for builds 1b and 3; not fixed here |
| V3, E3, R3 | "Each shard runs the new file" | medium | One shard in each project does | patch |
| B4 | The new README paragraph's approval is not recorded | medium | True | patch |
| E7 | "For any other change, leave it empty" is wrong after a change of service and back, which deletes the password | medium | D-8; `emailStore.ts` | patch: "to change only the encryption or the sender address" |
| E6 | The paragraph does not say that a refused sign-in stops email | low | The page says so itself | rejected: the paragraph is to be short |
| B5, R21 | It does not say that the deployment key, and a public https address when email is turned on, are needed | medium | True (`emailStore.ts`, `email_needs_https`); the page refuses with the reason | not added: the product owner approved the paragraph as written, 2026-12-19 (correction, 2026-12-19: asked again, the product owner ruled that the sentence is added; see the correction below) |
| B6 | It does not tell of Cloudflare's limits | false | The section's last paragraph does | rejected |
| B7, R14 | Row 8 lacks the page's line and the drop while securing | medium | True | patch |
| V6, R16 | Row 11 cites the invite panel's 65 seconds, lacks C2, and does not say that one socket is made up | medium | True | patch |
| V7, R9 | Cloudflare's first message took two tries | low | True; nothing was sent by the first | patch |
| R10 | Not said that it was the fourth run | medium | True | patch |
| R5, R6, R7 | A wrong group name, a wrong sentence in row 7, seven routes for six | low | True | patch |
| R8 | A refusal before encryption shows no words | medium | D-9 | patch |
| R11, R12, R13, R15, R17 | Better tests not cited (D-25, "Counting", the jobs, the panel) | medium | True | patch |
| R18, R20, R25 | Missing under "What is not shown" | low | True | patch |
| B9 | Some limits cannot be read from the list | medium | True | patch: each in a few words |
| B10 | A bullet without meaning; two words for one clock | low | True | patch |
| B11 | The run's clean-up is missing | low | True | patch |
| B12 | The trace does not say what kind of change was made | low | True | patch |
| B13 | The trace's Result column holds row numbers only | low | So that a result stands in one place | rejected |
| B14, R19 | Closing lines missing; AL 341 called answered | medium | The figures are known, the ruling is not | patch; the session corrected two more places |
| R22, R23, R24 | Rows 4 and 5 for DW 1510; limit 8 answered by limit 15; a sentence that names no test | low | True | patch |
| S1 | Row 18 said that a refused sign-in ends "working" and nothing else | low | It also drops the waiting resets | patch (session) |

Nothing was deferred to `deferred-work.md`. The fixes had no second review; the building session read the whole of `evidence.md` after them.
## Build Record

Building on branch `claude/story-1-18-build-8-703c23`, from `story/1.18` at `2552c73` (the diff starts there, not at the frontmatter's `baseline_commit`). `{project-root}` in this file means this worktree's root. Build 4's gate was ruled a pass on 2026-12-19, so criterion 1 applies and build 4b was not needed.

### An addition the product owner ruled

`decisions.md`, "Rulings made during the builds", build 6, point 4: a short paragraph in `site-studio/README.md`, "Email through your own mail server", on setting SMTP up on the Settings page. It goes after the paragraph that ends "a certificate that fails this check." and before the one on a server on a private network, exactly:

> **Setting it up on the Settings page.** An administrator sets the mail server up in **Settings**, in the **Email** group. Choose **SMTP server** as the **Email service**, fill in **Mail server**, **Encryption**, **Port**, **User name**, **Password** and **Sender address**, and press **Save**. The password is stored encrypted and never shown again. When you change the server, the port or the user name later, enter the password again; to change only the encryption or the sender address, leave it empty to keep the saved password. Then press **Send a test message**: email is not in use until the mail server has accepted one, and after each change it needs a new one.

### Notes for the implementer

The building session runs the checks, not you. Its logs are in `<the session's scratch folder>\checks\` (`summary.txt` has exit codes and seconds; one log for each command; some may still be running). Run no check, test, build, server or Wrangler yourself. Where a log is not finished, write `PENDING` in the result cell.

- **Follow the shape** of `../../spec-story-1-17-optional-email-and-forgotten-passwords/evidence.md`: an introduction (written 2026-12-19 against `2552c73`; `S`, `U`, `B` for the three test folders; who read what), Commands, Criteria, Runs that failed (only if any did), Deferred items taken, the standing self-hosted check, What is not shown, Accepted limits, CI. Shorter where it can be.
- **Commands** C1 to C8: the eight of `summary.txt`, with the command as a person would type it, the date, counts and time.
- **Criteria:** all 19 rows of `acceptance-trace.md`, each with the test as it is named in the file today, the command, what the test shows less than the criterion, and the result. **Open and read the body of every test you cite**, and say only what its assertions show; in story 1.17 tests were cited unread and the citations were wrong. Criteria 2, 3, 12 and 13 cite `site-studio/deploy/acceptance/runs/smtp-2026-12-19-4.md` and the gate's ruling in `decisions.md`, with no repeat of the run. The record says "not a pass on both hosts" by itself; the product owner's ruling makes it one. Say both. The run was made on commit `1390a2d`; say what of `site-studio/server/email/` and `server/installation/` changed since (`git diff 1390a2d 2552c73 --stat -- site-studio/server site-studio/shared`), since the code that delivered is not byte for byte the final code.
- **Deferred items:** each Taken row of `deferred-intake.md` with its test or record, or why it is not met. Read `_bmad-output/implementation-artifacts/deferred-work.md` at the rows named. Then the state of its dated lines 1 to 8, with text ready to paste for those still to be written (lines 1 and 8, and closing lines for the taken rows), each dated 2026-12-19. Do not edit `deferred-work.md`, `accepted-limits.md` or the architecture.
- **Accepted limits:** one list, gathered from "Limits recorded" in `decisions.md` (1 to 17) and from every "Orchestrator's verdicts" section and the limits named in the build records of `1a` to `7` in this folder. One line each with its source; do not repeat one that `decisions.md` already numbers.
- **Not shown:** at least other mail providers; servers without `PLAIN` (with a real one: `LOGIN` is shown against the stand-in only); a private server on another machine; Safari; password managers installed as extensions; the job by SMTP across a real deployment; Linux and CI; that public addresses and the usual authorities still work with the private server's block on; the 65 and 50 seconds by waiting, where so; the page on a deployed or self-hosted installation.
- **CI**, as the building session found (read-only, 2026-12-19): the job images are `ubuntu-26.04`, version 20261214.36.1, in every job of the last pull request's run (50438211237), whose published software list names OpenSSL 3.5.5; so `openssl` is there for the server tests, the self-hosted email check and the browser jobs, though none has run with it. The step "Self-hosted email check" comes after "Build" and "Self-hosted smoke test", in the job that has run `workerd` on Linux before, and needs no secret. It has never run: `story/1.18` is not pushed. The job has 20 minutes and took 5 to 7. On a runner `CI` is set and the platform is `linux`, so the script looks for the machine's own private address and prints one line "observed: this machine's own private address: …", which cannot fail the run. Expected, not seen: as delivered `not_reached`, the log "not allowed", 0 connections; with a block naming it `secure_failed`, the log `NotValidForName`, 1 connection. "none looked at" would mean the runner has no private IPv4 address, which is no fault. Check these against `site-studio/server-tests/selfhost-email.mjs` and `.github/workflows/test.yml` before writing them.
- **`acceptance-trace.md`:** keep its rows; correct the last column where a test's name today differs from the proposal, and add a column or a line that points to `evidence.md` for the result. Say in its heading that it was updated on 2026-12-19.
- Files you may change: the new `evidence.md`, `acceptance-trace.md` and `site-studio/README.md` (the one paragraph). No other file. Write "the product owner", never a name or an address. No password, key, code or address of a person in any file. Plain, short English. Commit and push nothing. Start no subagent. Use PowerShell: the Git Bash shell hangs on this machine.

### Built 2026-12-19

By `bmad-build` (BMAD 6.12.4), rendered from the main checkout's `_bmad`. Written and corrected after the review by one subagent on `sonnet` (D-23), no effort named; the reviewers as above. Two reviewers reported Opus 5.5 and saw no named effort, one of them a low number; the other two did not say. `sprint-status.yaml` and `deferred-work.md` were not changed.

- **Every criterion has a result**, in `evidence.md`; nothing is failing. Criterion 18 rests on the second server run.
- **Checks** in `site-studio/`, run by the building session on `2552c73`, whose code is the final code: `npm run typecheck` clean; `npm test` 1,484 passed; `npm run test:server` 2,057 of 2,058 in the first run and 2,058 of 2,058 in the second; `npm run build`, `npm run smoke:selfhost` and `npm run smoke:selfhost-email` passed; the five browser files 108 passed in `chromium`, 107 passed and 1 skipped in `webkit-iphone`.
- **The one failure:** a lost connection in the test's own call to the throwaway mail server (`evidence.md`, "Runs that failed"). `control` in `server-tests/smtp-helpers.ts` lacks the second try that story 1.17 gave `email-helpers.ts`. Owner: builds 1b and 3.
- **Earlier tests changed:** none. No product code, test or workflow changed.
- **CI:** nothing in the workflow is plainly wrong, so it is as it was. Every runner image has `openssl`. Neither the step nor the browser jobs have run with this story.

**Ruled by the product owner, 2026-12-19:** the README paragraph, changed in one place since it was first written into this spec (E7), is approved as written. So it does not say what must be in place first (B5, R21).

**Correction, 2026-12-19:** this ruling was overtaken. Asked again because the product owner's two answers differed, the product owner ruled: "Add the sentence on the https address and deployment key to the README." The paragraph now says "The installation needs an https public address and a deployment key first." (`decisions.md`, build 8's ruling). The two statements above and the one in the orchestrator's verdicts that the paragraph names no prerequisites are the history as it stood.

**Not shown:** `evidence.md`, "What is not shown".

## Orchestrator's verdicts (2026-12-19; Claude, accepted on the product owner's instruction)

Checked: the session's report, the whole of `evidence.md`, and the README change, whose labels were compared with the page's. The cited tests were not opened again here; a reviewer of the session read each. The session's checks were not run again: the merged tree equals the tree it tested (commit `f067975`), and no code changed.

- **Evidence:** accepted. All 19 criteria have a result; criterion 18 rests on the second server run.
- **The failed server test** (`email-smtp-send.test.ts`, "tls: Later: …", a lost connection of the test's own control call): not a product fault. `control` in `server-tests/smtp-helpers.ts` gets a second try where repeating is safe, as story 1.17's helper has, with the fixes of the whole-story review and before the pull request.
- **The README paragraph** "Setting it up on the Settings page" and the question of a sentence on what must be in place first: visible wording, put to the product owner. Row 4 of `evidence.md` calls the paragraph approved; that holds only once the product owner has answered. (Answered 2026-12-19: add the sentence; see the correction under "Ruled by the product owner" above.)
- **CI:** the step "Self-hosted email check" and the browser jobs with `openssl` are unseen until the pull request exists; read then.
- **Rejected findings** B6, E6 and B13: accepted as rejected.
- **The closing lines** for `deferred-work.md`, `accepted-limits.md` and the architecture are entered when the story is done, not before.
- **Fixes after the review had no second review.** Carried to the whole-story review.
- **Not verified:** Linux and CI; Safari; other mail providers; a private mail server on another machine; the job by SMTP across a real deployment; `style-capture.spec.mjs`.