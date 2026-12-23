# Story 1.8: spec review (2026-12-01)

`bmad-review` (BMAD 6.12.4) on the draft spec folder (commit `3cee67f`), staged as one file. Content class: docs (a behaviour-defining spec). Lenses run, each as an independent subagent on `opus` at the session's default (medium) effort, with no effort override: **adversarial** (A1–A20), **edge-case hunter** (E1–E18), **structure** (S1–S17). Not run: verification-gap (applies to code only), prose (copy-editing; not asked). Verdicts are this session's; every resulting change was ruled with the decisions it amends on 2026-12-01 (`decisions.md`). Overlaps are noted, not deduplicated.

Counts: 55 findings. **Accepted: 46** (applied), **accepted in part: 3** (A8, A12, A17), **rejected: 4** (E13, E14, E17, S2), **preserve: 2** (S16, S17).

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | Gating `recordUse` would stop a refused request counting as use (= E6) | Accepted | D-7; spec 5: `recordUse` stays ungated for the router; the ping's handler calls `admit` first; D-13 allow-list |
| A2 | The sweep's role test forbids the list's administrator branch (= E7) | Accepted | D-2 `Admitted.seesAllProjects`; spec 4; D-13 (story 1.9's rule will add an allow-list entry) |
| A3 | administratorOnly checked project before role: an existence oracle (= E8) | Accepted | D-3 table and order; spec 3 matrix |
| A4 | Nothing ties an operation to the routes it serves (= E4) | Accepted | D-2 `decide(…, accepts)`; specs 2–6 |
| A5 | Test routes break the production sweeps (= E9) | Accepted | D-4: sweeps over `ROUTE_LIST`; spec 2: a separate test-route sweep with named exceptions |
| A6 | `declareRoute` is module-private | Accepted | D-4, spec 1: exported, callers limited by the sweep |
| A7 | Unguarded constant throws where no define exists (= E11) | Accepted | D-6 `TEST_ROUTES_ON`; spec 1 |
| A8 | "Deployed" replaced by the local build without a ruling | Accepted in part | Raised to the orchestrator (decisions "Items"); a deferred-work entry for the next deployed run is a leftover (this session adds only dated lines) |
| A9 | `access_changed` text is project-specific but reused by 1.9 and 1.10 | Accepted | `wording.md`, D-7 |
| A10 | `decide` cannot tell deactivation from an ended session | Accepted | D-2 (the gate's session read tells an inactive account apart); D-7 says what story 1.9 still needs |
| A11 | Source sweep scope too narrow | Accepted | D-13: every `server/**/*.ts`, refusal calls of every form |
| A12 | Restore criterion proven only vacuously | Accepted in part | D-12 says "by construction"; the deferred entry for the restore story is a leftover for the orchestrator |
| A13 | Criterion 17 "recorded" shown only as answered | Accepted | D-6: `testProjectChange` stores the actor in an in-memory list read back; trace |
| A14 | One `*_via` TEXT loses a token's name at the time | Accepted | D-1, D-8: JSON `{ tokenId, tokenName }` in the same column from story 1.19 |
| A15 | Members read cannot tell two people with one name apart | Accepted | D-10: `email` in the members read and add reply |
| A16 | Administrator's full-list assertion races other shards | Accepted | spec 7 |
| A17 | Specs 2 and 5 too large for one session | Accepted in part | Spec 5 split into 5 (ping, My account, sessions) and 6 (two-step, the sweep); the page spec renumbered 7. Spec 2 kept whole: its two halves are only testable together through the router, and its matrix is one proof |
| A18 | Table ownership left open (= S8) | Accepted | D-1, spec 2 creates `MembershipStore` with the schema and read; spec 3 adds writes |
| A19 | Wrong cross-references and line numbers | Accepted | lines 312 and 339; config `define` lines; deferred-intake rows 44, 45 |
| A20 | Build typecheck includes test files (= E16) | Accepted | D-5, spec 1: `tsconfig.build.json` (`shared/`, `server/`) |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Version reused after remove and re-add | Accepted | D-1, D-10: removal keeps the row (null role) and raises the version; spec 3 matrix |
| E2 | Read without a project field, and draftChange without one, undefined | Accepted | D-3 table; spec 1 (draftChange requires a project field) |
| E3 | Gate input missing project/account fails open | Accepted | D-2 presence check; spec 2 matrix |
| E4 | = A4 | Accepted | as A4 |
| E5 | Unknown class string falls through as public | Accepted | D-2 Worker half |
| E6 | = A1 | Accepted | as A1 |
| E7 | = A2 | Accepted | as A2 |
| E8 | = A3 | Accepted | as A3 |
| E9 | = A5 | Accepted | as A5 |
| E10 | The 404 cannot show the code is absent | Accepted | D-6, spec 7: the bundle holds no `/api/v1/test/` |
| E11 | = A7 | Accepted | as A7 |
| E12 | Second `decide` may reuse an early clock reading | Accepted | D-2: clock read after the last await; specs 5, 6 |
| E13 | Outdated table shape gives an opaque SQL error | Rejected | Standing rule 8 re-creates development and test installations before the first release; the build record tells the developer (D-8) |
| E14 | A retried change after a bare reset answers "changed by someone else" | Rejected | The refusal's text already says to read the members again, which is the right next step after an unknown outcome; recorded in D-10 |
| E15 | `Admitted.membership` says viewer for an administrator who is a Viewer member | Accepted | D-2: effective `membership` plus `membershipRow` |
| E16 | = A20 | Accepted | as A20 |
| E17 | Members read drops a row whose account is missing | Rejected | Accounts are never deleted (`invitationStore.ts` relies on it); recorded in D-1 |
| E18 | `/api/reviews` bypasses the class proof | Accepted | D-3, D-4: named as the one exclusion in the class sweep |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `review-spec.md` listed but absent; no `.memlog.md` | Accepted | This file; `.memlog.md` exists (a hidden file, not in the staged content) |
| S2 | Reshape `deferred-intake.md` (Taken rows first, collapse not-applicable) | Rejected | It follows story 1.7's accepted layout, and the routing table at its top already gives each build spec its rows; the reshape saves reading, not correctness |
| S3 | Routing table and specs disagree | Accepted | Routing table rewritten; each spec header and "Deferred rows" line lists exactly its rows |
| S4 | Stale note in row 28 | Accepted | deferred-intake row 28 |
| S5 | Wrong spec numbers and premise in rows 44, 45 | Accepted | deferred-intake rows 44, 45 |
| S6 | Members read carries `bindsAccount` without `accountId` | Accepted | D-10, spec 3: the read does not bind |
| S7 | Sweep file name left open | Accepted | D-4, spec 1, brownfield: new `route-classes.test.ts` |
| S8 | Spec 2 leaves table, helper file and helper owner open | Accepted | spec 2 (`MembershipStore`, `gateInputFor` in `signin-helpers.ts`); brownfield |
| S9 | Test route paths never given | Accepted | D-6 table |
| S10 | `testUpdateSecret` 404 indistinguishable from absent | Accepted | via E10's bundle check |
| S11 | Spec 2's matrix mixes two kinds of row | Accepted | spec 2: two tables |
| S12 | Spec headers name fewer decisions than they build to | Accepted | every spec header and `stories.yaml`; spec 1 supports criterion 17 |
| S13 | Spec 4's context lacks `wording.md` | Accepted | spec 4 |
| S14 | Owner of `api.test.ts` and route-sweep changes ambiguous | Accepted | brownfield, spec 2 |
| S15 | No decisions summary; items out of order | Accepted | decisions "All decisions at a glance"; the two D-3 items merged |
| S16 | Overlapping tables may drift | Preserve | brownfield column headed "as D-3; D-3 governs"; SPEC's limits point to `decisions.md` |
| S17 | The story 2.1 paragraph in D-2 | Preserve | kept |

## Leftovers (recorded in `deferred-work.md` under "Deferred from: story 1.8 spec rulings (2026-12-01)")

- A deferred-work entry for repeating criterion 12 on a deployed installation at the next deployed run (A8).
- A deferred-work entry giving the story that builds revision restore the test "a restore leaves members and roles unchanged" (A12).
- Story 1.9's spec must keep or mark sessions ended by deactivation for `access_changed` (A10), and add its last-administrator rule to D-13's allow-list (A2).
