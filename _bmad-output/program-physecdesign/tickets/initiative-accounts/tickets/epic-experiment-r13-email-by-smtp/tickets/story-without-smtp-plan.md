---
ticket: "4b"
title: 'Story 1.18, spec 4b: Without SMTP (only after a failed gate)'
type: 'chore'
created: '2026-12-18'
status: 'dropped'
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

> **Touches secrets, stored settings and the network block: build with an Opus implementer. Owns criterion 2 and the records of 14 and 15, after a failed gate only.**
> **Frozen 2026-12-18 on the rulings (all option (a)); ready for `bmad-build` once its condition below is met.**
> **Built only if the product owner rules that the gate failed, or that the run is not to be made after all.** Builds 5, 6 and 7 are then not built.

## Intent

**Problem:** The story branch holds code that may not be offered, and three deferred items still need doing.

**Approach:** Take the SMTP code out, keep what does not depend on it. Builds to D-1 (the failed path), D-14, D-18, D-20.

## Boundaries & Constraints

**Always:**
- First, before anything is removed: criteria 14 and 15 once, with build 5's script if it exists, else with the files of `experiments/r13-smtp/` and the self-hosted configuration's default network. Record the result for build 8.
- Remove the SMTP service, its files, fields, outcomes, table and tests, `HOST_KIND` with the read's `host`, its summary and tests, and build 5's network block. Keep the unknown service's state (D-14), so that a test installation with SMTP saved still opens Settings; its password is then a secret this version cannot name, which build 2's rule deletes.
- `selfhost-email.mjs` with its HTTP cases only, its CI step, and a temporary configuration that allows the one loopback address (D-20).
- D-18 for the two existing keys, as build 7 describes it.
- `tests/outgoing-requests.test.mjs` again allows no socket.

**Ask First:** anything `SPEC.md` lists under Ask First.

**Never:**
- Leave a switch that turns SMTP on.
- Touch the run's record.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected |
|---|---|---|
| No SMTP choice (2) | the page's list, the save route, a direct operation | absent; refused |
| A test installation with SMTP saved | its Settings | the unknown service's state; Off works and deletes the password |
| Story 1.17 | its email tests and browser file | pass |
| HTTP cases | `selfhost-email.mjs` | as build 5's two rows |

## Code Map

The files of builds 1a to 3, and of 5 if built; `src/admin/SettingsPage.jsx`, `settings.css` (D-18).

## Tasks & Acceptance

- [ ] Tests first, run failing.
- [ ] The work above.
- [ ] Checks: `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, `npm run smoke:selfhost`, `npm run smoke:selfhost-email`, and `email.spec.mjs` and `settings.spec.mjs` in both projects.

**Done:** a search finds no SMTP code outside the records, the experiment and this spec; every row passes. Each change to an earlier test is listed in the build record with its reason.
