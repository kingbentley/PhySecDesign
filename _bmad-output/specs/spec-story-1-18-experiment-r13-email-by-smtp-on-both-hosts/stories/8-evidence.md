---
title: 'Story 1.18, spec 8: Evidence'
type: 'chore'
created: '2026-12-18'
status: 'draft'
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

> **Touches no secret, access rule or product code: a Sonnet implementer may build it if the product owner agrees (D-23). Owns criterion 19.**
> **Draft: not ready for `bmad-build` until the decisions it builds to are ruled.**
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

- [ ] Tests first, run failing (none here: the evidence only).
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, both self-hosted scripts, and the browser files builds 6 and 7 name.

**Done:** no criterion without a result. Each change to an earlier test is listed in the build record with its reason.
