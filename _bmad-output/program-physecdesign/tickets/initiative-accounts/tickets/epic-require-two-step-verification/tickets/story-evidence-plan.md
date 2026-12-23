---
ticket: 5
title: "Story 1.16, spec 5: Evidence"
type: 'chore'
created: '2026-12-14'
status: 'done'
route: 'dispatch'
baseline_revision: '2efc27f'
story_key: '1-16-require-two-step-verification-for-everyone'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-16-require-two-step-verification-for-everyone/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-require-two-step-verification/deferred-intake.md'
---

> **Implementer: evidence only; changes no product code, secret, access rule or gate — Sonnet-eligible.** If a criterion fails, stop and report: the fix goes to the owning spec's implementer kind. Needs spec 4. Owns criterion 16. **Frozen 2026-12-14 on the rulings (all option (a)); ready for `bmad-build`.**

## Intent

Show every criterion of `acceptance-trace.md` met, with the run that shows it, in a new `evidence.md` in the spec folder.

## Boundaries & Constraints

**Always:**
- One row per criterion: the test names, the command, the result in each browser project, the commit.
- Run `npm run typecheck`, `npm test`, `npm run test:server`, `npm run build`, and the story's browser files (`settings`, `administration`, `user-detail-security`, `account`, `two-step-everyone`, `two-step-required`, `invitation`, `activity`) in `chromium` and `webkit-iphone`, alone on the machine. The whole suite runs in CI on the pull request.
- Check the deferred rows taken (`deferred-intake.md`) are met; list the proposed dated lines for the orchestrator.
- Confirm in Chrome against the local server: turning the setting on, a second browser's open page confined at its next request, an invitation accepted into set-up.

**Never:** paste a code, key, password or cookie into `evidence.md`; change a test to make it pass.

## Review Triage Log

Review of 2026-12-16: four subagents on `opus` (Opus 5.5) started at medium effort: Blind Hunter (B, 17 findings), Edge Case Hunter (E, 12), Verification Gap (V, no gap, 6 others) and an evidence checker that read every row against the named test's assertions (C, 16). **No criterion failed the check.** All patches are to `evidence.md`.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B11, C1 | Server passes rest on totals, though names were available; the text is stale | medium | The session had since run the three story files by name: 41 passed | patch |
| B8 | No commit for each row | low | One commit covers all rows; the header did not say so for the table | patch |
| B9 | The failed case and build 4's rulings are tied to no criterion | medium | They were only in "Built beyond the trace" | patch: cited in 14a |
| V2, E8 | 14a leaves out "Set up, then free", the browser case where the setting owes set-up | medium | `two-step-everyone.spec.mjs` 548 | patch |
| C2, C3 | Criterion 15: four Maps saves, not one; "set-up code" is the authenticator secret | low | `activity-secrets.test.ts` 531; `settings-require-two-step.test.ts` 389 | patch |
| C4, C5, C6 | Criteria 3, 9 and 14a say slightly more than the tests assert | low | Read in the tests | patch |
| C7 | Row 1050: a mocked refusal and aborted reads are not said | medium | `route.fulfill` in "Offer hold"; `route.abort` in "Offer, closing reads fail" | patch |
| B17, V3, E10, C16 | Which browser cases turn the setting on is wrong | low | "Own two-step off" never turns it on | patch |
| E9, C8 | "The three checked" lists four; every cited unit test is in the log by name | low | `unit.log` | patch |
| E12, C9 | `expectSharedClasses` is called in more files than named | low | Searched | patch |
| B13, V5, E11, C15 | `retryPage` also reloads every failed stylesheet | low | `src/main.jsx` 162 to 169 | patch |
| B3, V4, E7, C14 (row 45) | "Accepted limit 45" names two rows | medium | `accepted-limits.md` 239 and 328; a note could land on the wrong one | patch |
| V1, E4, C13 | The closing status names row 6, which that entry never held | low | Row 6 is limit 7 | patch |
| B1, E3, C12 | DW cites the source line, not the summary line | low | 1449, not 1448 | patch |
| B2, E1, E2 | Pasting updates inside entries moves every later line number | medium | Line numbers are cited in three files | patch: every update is a new entry at the end |
| B4, E6, C14 (counts) | The counts and title of `accepted-limits.md` are not covered | low | True | patch |
| B5, E5, C11 | "Product owner" is not in that file's legend | low | The legend uses a name this build was told to leave out | patch: a line says so |
| B6, C10 | Limit 3's wider words are not in `decisions.md`, and their source is misattributed | medium | Ending the sessions was D-19 on 2026-12-14; the extension added the token and the entry | patch; `decisions.md` is out of this build's scope, raised in the report |
| B14 | The retry gap has no entry of its own | low | True before this story | patch: proposed, not ruled |
| B10 | The raw logs cannot be read from the repository, and the command has placeholders | low | Logs and traces are kept out on purpose | patch: full command, and a line that they are not kept |
| B12 | Scripted headless Chromium stands in for "Confirm in Chrome", and nobody is asked to accept it | low | True | patch: listed for a person |
| B7 | `sprint-status.yaml` says `backlog` | low | True | no change here (the brief's rule); raised in the report |
| B15 | Spec 5 has no build record and its banner is old | false | Written at the end of the workflow, as in specs 1 to 4 | rejected |
| B16 | `SPEC.md` holds progress in its frozen status line, twice | low | Both places said "Nothing is built" or "ready", and the brief asks to correct both | rejected |
| V6 | `.enola/` is untracked | low | Not this build's | no change; not committed |

## Build Record

Built 2026-12-16 by `bmad-build` (BMAD 6.12.4) on branch `claude/story-1-16-build-5-264c15`, from `story/1.16` at `9560fa4`. `baseline_commit` above is the story's, kept as the workflow says; the review read the diff from `9560fa4`. No product code or test changed.

- **Who did what:** one step-03 subagent on `sonnet` (Sonnet 5.5) wrote `evidence.md`, `SPEC.md`'s status and the `.memlog.md` lines, and the review's patches. The session (Opus 5.5) ran every check and the manual confirmation, read the result against the tests, and wrote this log.
- **Checks:** in `evidence.md`, "Commands run". One Chromium failure, traced to the workstation's sockets; its file passed when run again alone.
- **Criteria:** 1 to 16 and 14a met, with the qualifications in each row.
- **Not changed:** `sprint-status.yaml`, `deferred-work.md`, `accepted-limits.md`, `decisions.md` (the brief's rule).
