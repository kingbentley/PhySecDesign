---
title: 'Story 1.18, spec 4: The real run: experiment R13 on both hosts (gate)'
type: 'chore'
created: '2026-12-18'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '9fff12e'
story_key: '1-18-experiment-r13-email-by-smtp-on-both-hosts'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/acceptance-trace.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/brownfield.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-18-experiment-r13-email-by-smtp-on-both-hosts/wording.md'
---

> **Touches a real mailbox's password and a deployed installation: build with an Opus implementer. Owns criteria 2, 3, 12 and 13.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build`.**
> **The run needs the product owner's go-ahead in that session, for D-1 and D-2 as ruled, and their presence.** The script and its tests need none.

## Intent

**Problem:** Nothing shows a complete delivery from Cloudflare.

**Approach:** A script tried against stand-ins first, then one session with the product owner. Builds to D-1, D-2, D-5 (its open point), D-21.

## Boundaries & Constraints

**Always:**
- `deploy/acceptance/smtp.mjs`, in the manner of `admin-recovery.mjs`: every outside effect passed in, refuses to start without `--name` (a throwaway name) and `--confirm-cloudflare`, checks the account is "PhySec Site Studio" and that neither Worker exists, deletes both in a `finally`, checks they are gone, and writes the record.
- The product owner runs it in their own terminal. It asks at hidden prompts for the mailbox's address, user name and password. The provider's host is a constant in the script, as D-2 is ruled, and is shown before the prompt. It refuses to run when input is not a terminal. The script itself never puts these values in an argument, an environment variable, a file, the output or the record; the installations store them as the product does. A line that would hold one, or its base64, is withheld.
- Phase 1, Cloudflare: deploy; set up with a generated administrator whose email is the mailbox; save the server for port 465, send a test; save for 587, send a test; a wrong generated password; the provider's server by its number, once for each form, with a generated password (its certificate then names another host). The settings read answers `cloudflare`. Then D-21's routes and probe.
- Phase 2, self-hosted: the same build under `workerd` with `config.capnp` unchanged, its public address a loopback one, its storage in a fresh temporary folder and its deployment key only in the child's environment; the same two messages and three refusals; the read answers `selfhost`; the probe.
- Clean-up, in a `finally` and on an interrupt (Ctrl+C), as `admin-recovery.mjs` handles one (the names and the folder are printed at the start, for a clean-up by hand): save Off on each installation, delete both Workers, stop `workerd`, delete the folder, check that all are gone, and say plainly what could not be deleted.
- Each message's subject names the host and form through the installation's generated name, so the product owner can tell the four apart. The script asks for each: arrived, in spam, or not there.
- The record, `deploy/acceptance/runs/smtp-‹date›.md`: commit, versions, times, the provider's host, outcome, number, step and duration of each attempt, the product owner's answers, whether Cloudflare's log showed the reason for the refused certificate (the script stops before the clean-up and asks; the product owner looks in the dashboard; the script starts no log reader, and after an interrupt it does not ask), D-21's two results, the deletion, and what was not shown.
- The wrong password is tried once for each host, so that the provider does not lock the mailbox.
- Afterwards the product owner removes the app password or the mailbox; the record says that they confirmed it.
- A pass is D-1's: on each host both forms delivered, and `secure_failed` for the wrong certificate with both. A refusal counts only for a form that delivered on that host. A sign-in sent to a server with a wrong certificate fails the gate; `not_reached` there is "not shown".
- If Cloudflare's log does not hold the reason, the line in `wording.md` needs a ruling before build 6; say so in the hand-over.
- The result goes to the product owner: pass on both hosts, or not. Only their ruling opens builds 6 and 7. One form missing on a host goes back to them with D-1's choices, not decided here.
- D-21's probe is a small Worker beside the password probe in `deploy/probe/`: a Durable Object reads the clock, hashes a generated password, reads the clock again, and answers the two readings' difference and nothing else.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Run anything against Cloudflare or a real mail server before the go-ahead.
- Use any account but "PhySec Site Studio", or leave a Worker behind.
- Ask for the password in a chat, or accept one given there.
- Change product code. A fault found goes back to its build.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| Stand-in run | every effect replaced | the whole order, the record, nothing secret in output or record |
| Failed or interrupted at each step | a stand-in that fails there; an interrupt there | email saved Off, both Workers and the folder deleted; the record says where it stopped |
| A secret in a line | a stand-in that echoes one | withheld |
| Wrong account, or a Worker of that name exists | stand-ins | stops before anything is deployed |
| Not a terminal | input from a file | refuses |
| The run (3, 12, 13) | real | the record, pass or not for each host |

## Code Map

New `deploy/acceptance/smtp.mjs`, its pure helpers beside it, `tests/smtp-acceptance.test.mjs`, the record; `deploy/probe/` (a second probe and its configuration).

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run build`, and the run itself once approved.

**Done:** the stand-in rows pass; then, after the go-ahead, the record is committed and the product owner's ruling on the gate is in `decisions.md`. Without a go-ahead the build stops after its stand-in rows and says so. Each change to an earlier test is listed in the build record with its reason.
