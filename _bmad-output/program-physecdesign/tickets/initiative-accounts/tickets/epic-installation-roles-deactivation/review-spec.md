# Story 1.9: spec review (2026-12-02)

`bmad-review` (BMAD 6.12.4) on the draft spec folder (commit `3817bb5`), staged as one file. Content class: docs (a behaviour-defining spec). Lenses run, each as an independent subagent on the `opus` model at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A18), **edge-case hunter** (E1–E15), **structure** (S1–S19). Not run: verification-gap (applies to code only), prose (copy-editing; not asked). The adversarial and edge-case lenses read the code at `3e7614b` to check claims. Verdicts are this session's; the decisions they change remain recommendations awaiting rulings. Overlaps are noted, not deduplicated.

Counts: 52 findings. **Accepted: 44** (applied), **accepted in part: 5** (A6, A16, S8, S11, S15), **rejected: 2** (E9, E15), **preserve: 1** (S18).

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | A kept hash lives at most 24 hours after last use (idle limit), not 30 days | Accepted | D-1, limits, SPEC assumptions |
| A2 | CAP-2's "never `not_signed_in`" contradicts D-2's exceptions | Accepted | CAP-2; D-2 names the exceptions |
| A3 | `earlyAdmitted` swallows only `not_signed_in`; under D-2 a ticket would be left unconsumed | Accepted (checked: `twoStepStore.ts` 337–344) | D-2, D-12, spec 2, brownfield |
| A4 | Account checks and two-step set-ups survive deactivation (= E6) | Accepted | D-1 (`deleteAccountChecks`), spec 2 matrix "Begun before" |
| A5 | A deactivated administrator's unused invitations, including administrator ones, still mint accounts | Accepted | D-8 changed to cancel them (rows kept, so criterion 7 still holds), marked Kevin's; spec 2 |
| A6 | `Promise.all` may not interleave, so criterion 13 could pass without exercising the race | Accepted in part | D-5: each order sequenced with its pinned code, `Promise.all` as a smoke run; a held-await test only if the build can hold one, else a recorded limit |
| A7 | D-5's "is the target an administrator" needs a role literal that trips the sweep | Accepted | D-5 and spec 1: the test in SQL |
| A8 | No origin or header refusal tests for the new POSTs (standing rule 13) | Accepted | D-4, specs 1 and 2, SPEC constraints |
| A9 | `recordOutcome` serves the project read, which names a project (= E10) | Accepted | D-10 corrected, with the reason the mapping is safe there and a comment against copying it |
| A10 | Story 1.10 expects "not saved: access changed" where the gate answers `administrator_only` | Accepted | New D-13 (flagged); leftover dated line for story 1.10 |
| A11 | The second step after deactivation is certainly `second_step_expired` | Accepted | D-9, spec 3 matrix, wording |
| A12 | Live tombstones not copied (= E4) | Accepted | D-1, spec 2, trace row 3 |
| A13 | `deleteSessions` is private; no public method named | Accepted | D-1: `endSessionsForDeactivation`, `clearDeactivated`, exported table |
| A14 | Inactive target's role change, stale no-op, reactivating an administrator unspecified (= E7) | Accepted | D-4, spec 1 and 2 matrices |
| A15 | Criterion 12's owner proves it with a direct write | Accepted | Owner moved to spec 2 (real deactivation); spec 1 supporting |
| A16 | Self-deactivation's page experience untested | Accepted in part | Spec 4 browser row; D-6 limit; the warning is left to story 1.10's confirmation |
| A17 | `user_changed` says "someone else" though most triggers are the person or another tab | Accepted | wording |
| A18 | Nobody is assigned the dated lines | Accepted | CAP-7; deferred-intake "Leftovers" |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | The expected second refusal depends on order (`administrator_only`, `access_changed`) | Accepted | D-5 table; CAP-4; specs 1, 2; trace row 13 |
| E2 | Both orders unproven by `Promise.all` | Accepted | as A6 |
| E3 | Cross-deactivation pairs missing | Accepted | D-5 table rows 3–4 |
| E4 | = A12 | Accepted | as A12 |
| E5 | Session read clears a kept cookie, losing the distinct reason | Accepted | D-2: clearing stated as intended (the cookie never works again; the page treats both codes alike) |
| E6 | = A4 | Accepted | as A4 |
| E7 | = A14 | Accepted | as A14 |
| E8 | Input ranges for `version` and `userId` unstated | Accepted | D-4, spec 1 matrix |
| E9 | An installation without `users.version` fails opaquely | Rejected | Standing rule 8 re-creates development and test installations before the first release; each build record says so (as story 1.8's review ruled on its E13) |
| E10 | = A9 | Accepted | as A9 |
| E11 | A demoted administrator's invite before any re-read leaves the panel open | Accepted | D-10, spec 4: `administrator_only` brings a session read |
| E12 | Closing the panel loses a just-made link | Accepted | D-10, spec 4: a panel showing a link stays until closed |
| E13 | A late reply after the panel closes | Accepted | D-10, spec 4 |
| E14 | The unchecked path shows "Sign in to do this." for a deactivation | Accepted | D-10, spec 4 (`readAfterRefusal`'s unchecked path), wording |
| E15 | The use ping is not gated, so its mapping is dead | Rejected | `sessionUse` is declared `personOnly` (`shared/routes.ts` 503) and its handler calls `admit`, so the gate decides it and can answer `access_changed` |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | Spec 1 builds to D-12 but A3 is not named | Accepted | A3 now spec 2 only (the sweep's count change is there); intake Spec column |
| S2 | Spec 2's matrix lacks the `accounts` read | Accepted | spec 2 "Next request" |
| S3 | Spec 2's Never contradicts its sign-in store edits | Accepted | Never names `attempt`, `complete`, `secondStep` |
| S4 | Three browsers, one pending: hash count ambiguous | Accepted | trace row 3 and spec 2: three live sessions, a tombstone, a fourth browser pending; four hashes |
| S5 | `second_step_expired` missing from wording and SPEC | Accepted | wording, SPEC constraints |
| S6 | Inconsistent flag scheme | Accepted | decisions: Mark and Touches columns; Items to see first lists exactly the marked set |
| S7 | Routing table before the rows | Accepted | intake: a Spec column, table removed |
| S8 | Session narration in the contract | Accepted in part | SPEC status one line; intake keeps "What was searched" (the orchestrator asked for the sweep to be checkable) |
| S9 | "Review applied" stated before the review | Accepted | true as of this commit |
| S10 | D-3's item too long | Accepted | condensed |
| S11 | Re-create instruction repeated five times | Accepted in part | kept in SPEC, D-3 (one clause) and the specs' verification; removed from brownfield |
| S12 | New test files not in brownfield | Accepted | brownfield "Tests" |
| S13 | Spec 4 needs specs 1 and 2, not 3 | Accepted | spec 4 header, stories.yaml, brownfield |
| S14 | Spec 2's matrix lacks fresh sign-in, signed out, other page | Accepted | spec 2 matrix |
| S15 | Owner list repeats the table; criterion 12 line outside its row | Accepted in part | criterion 12 merged into its row; the owner list kept (the self-validate reads it, as in story 1.8) |
| S16 | CAP-7 omits "Taken in part" | Accepted | CAP-7 |
| S17 | Assumption points at routes brownfield does not list | Accepted | SPEC assumptions |
| S18 | Repeated "(Claude's recommendation …)" tags | Preserve | each is where the ruling will be written |
| S19 | wording.md title lists too few decisions | Accepted | title shortened |

## Beyond the findings

- Applying A5 as "delete the invitations" would break criterion 7 ("invitations sent … still show their name"); D-8 (a) therefore cancels and keeps the rows, and options (b)–(d) are listed for Kevin.
- On the orchestrator's message of 2026-12-02 (Kevin's instruction), the deferred-work sweep was widened to every spec folder: story 1.7's intake row 35 (the projects list's "Create project" control following the role) had never reached `deferred-work.md`; it is taken by spec 4 (`deferred-intake.md` A5).
