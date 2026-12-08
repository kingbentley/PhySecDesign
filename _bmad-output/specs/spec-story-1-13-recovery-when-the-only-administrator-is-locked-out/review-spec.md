# Story 1.13: spec review (2026-12-07)

`bmad-review` (BMAD 6.12.4) on the draft committed as `efe01aa`. Content class: docs (a behaviour-defining spec). Three lenses, each an independent subagent started on model `opus` at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A14), **edge-case hunter** (E1–E18), **structure** (S1–S20). Each reported running as Opus 5.5 (`claude-opus-5-5`); none could confirm its effort level from inside. Not run: verification-gap (code only), prose (not asked). Verdicts are this session's; the decisions they change remain recommendations awaiting rulings. Overlaps are noted, not deduplicated. Several findings were checked against the code before acceptance: `wranglerSpawn` runs from the repository root with no `--config` (A3), `account-store.test.ts` 1190–1258 pins the operations list (S5), `createFirstAdministrator` checks `isReplaced` before the ticket (E2), `serve.mjs` strip regex and vars file (E16).

Counts: 52 findings. **Accepted and applied: 45.** **Accepted in part: 5** (A4, A5, A13, E8, S20). **Turned into a decision for Kevin: 2** (A2 and E15 → D-19). **Rejected: 0.**

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | In the rollout window the new code meets the old hash: "not correct", counted | Accepted (= E1) | D-4: a used or expired current code answers "no live code" uncounted; the remaining case (previous code still live) keeps `code_wrong`, whose message now says to wait and use the newest code; specs 2, 3, 5 rows |
| A2 | Anyone can fill the installation cap and hold off recovery | Decision for Kevin (= E15) | New D-19: waits refuse only unmatched attempts, counts still raised; option (b) keeps set-up's rule with a limit |
| A3 | Without `--name` the secret can go to the wrong or a new Worker | Accepted (checked) | D-1: `--name` required; `secret list` must list `DEPLOYMENT_KEY` first; Worker named in the output; spec 1 rows |
| A4 | Any administrator can be taken over silently; a stale "reset by" notice survives | In part | D-6 clears `reset_notice_*`; D-7 marked Kevin's (scope beyond the title). Notifying other administrators not added: no channel exists before story 1.14 (limit 10) |
| A5 | Ordering by the operator's clock can block recovery; clock gaps | In part | D-3: a code first seen already expired is `admin_recovery_clock`; D-4 Cons and limit 2 corrected. Ordering by Cloudflare's version metadata rejected: a new binding outside AD-16 (standing rule 7) |
| A6 | D-8's "tells a guesser nothing" is false | Accepted | D-8 reworded; limit 13 (whether a live code exists is public) |
| A7 | Five free attempts spent fast | Accepted (= E5) | D-5: code shape and password rules checked before counting; D-19 lets a correct code through a wait |
| A8 | Spec 5 could echo the deployment key and set-up code | Accepted | D-14 and spec 5: output piped, never inherited; a unit test scans the runner's output and record |
| A9 | The browser-test code reaches `serve.mjs`; expiry too short for both projects | Accepted (= E7, E16) | D-13: only the JSON goes to the server; expiry run start plus 65 minutes; the test fails fast past it |
| A10 | Spec 1 and the trace disagree on when the hour starts | Accepted | D-1 and the trace: the issue instant, repeated in the printed expiry; ambiguity noted |
| A11 | "The read writes the count and nothing else" contradicts D-4 | Accepted | D-11 reworded |
| A12 | The object trusts email and expiry on every call | Accepted | D-3: stored at first sighting; a mismatch is `replaced`; spec 2 row |
| A13 | The D-12 sweeps are coarse | In part | D-12 adds the object-level check that only the attempt writes `admin_recovery_current`. A `randomBytes` sweep not added: the server makes tokens and secrets legitimately in several places |
| A14 | `review-spec.md` missing | Accepted (= S1) | This file |

## Edge cases

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Rollout window before the new code is seen | Accepted (= A1) | As A1 |
| E2 | The use checks the ticket first, so races answer `code_wrong` | Accepted (checked) | D-6 and spec 2: replaced → used → expired → ticket → account; "Two uses at once" row |
| E3 | A new code with an earlier expiry is refused for good when the current is spent | Accepted | D-4: a spent current code is replaced by any new one; spec 2 "Replaces a spent one" |
| E4 | After no answer, a retry reads as failure; double submit | Accepted | D-9, wording, spec 4 rows |
| E5 | A weak password costs counted attempts | Accepted (= A7) | D-5, D-11, spec 3 |
| E6 | Eleven older browser files use server b | Accepted | brownfield "Older tests at risk (spec 4)"; spec 4 verification; stories.yaml |
| E7 | The test code's hour against the suite; `??=` | Accepted (= A9) | D-13, spec 4 |
| E8 | PowerShell and argument forms | In part | Argument forms in D-1 and spec 1 rows; the PowerShell form is to be checked on Kevin's workstation before the README states it (spec 1 Ask First) |
| E9 | Recovery while set-up is open shares live counts | Accepted | D-5, D-7: refused uncounted |
| E10 | Empty or wrong-length codes counted | Accepted | D-5: shape checked uncounted; wording; specs 3, 4 rows |
| E11 | Changes during the await; email moved to another administrator | Accepted | D-7 sentence; spec 2 rows |
| E12 | Done when another account is signed in here | Accepted | D-9, wording, spec 4 row |
| E13 | Boundary rows for clock and expiry | Accepted | Spec 2 "Clock boundary", "Expired"; spec 3 "Expired" |
| E14 | An older printed code's holder gets "check it" | Accepted (with E1) | Wording; spec 3 "Older code after a rerun" |
| E15 | Filling the cap blocks recovery | Decision for Kevin (= A2) | D-19 |
| E16 | Vars file and test environment | Accepted (= A9) | D-13, spec 4 |
| E17 | Deleting the secret takes a minute to bite | Accepted | D-15 README content |
| E18 | Rows missing from spec 3 | Accepted | Spec 3: `v` 2, read of a spent code, shape, unused ticket |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `review-spec.md` missing | Accepted | This file |
| S2 | No `<frozen-after-approval>` wrapper | Accepted | All five build specs |
| S3 | Deferred entry 210 should be 208 | Accepted | SPEC |
| S4 | DW 58 should be DW 57 | Accepted | D-4 |
| S5 | `account-store.test.ts` operations list and restore test not named | Accepted (checked) | brownfield (spec 2 at risk), spec 2 row and Code Map, stories.yaml |
| S6 | `invitation-address.test.mjs` not named | Accepted | Spec 4 Code Map and row; brownfield |
| S7 | Re-create note contradicts "created if absent" | Accepted | SPEC and spec 2: nothing is re-created |
| S8 | Criterion 11's support from spec 1 has no row | Accepted | Spec 1 "Generator only here" |
| S9 | "Accepted a millisecond before" in no matrix | Accepted | Specs 2, 3 "Expired" |
| S10 | "The object never sees a code" has no row | Accepted | Spec 2 "Inputs hold a hash" |
| S11 | Command lines not in D-1 | Accepted | D-1 order; spec 1 "Header lines" |
| S12 | D-9 and wording differ on the time | Accepted | D-9 |
| S13 | `https_required` in no build spec | Accepted | Spec 4 row |
| S14 | Intake I10 names a spec | Accepted | Intake |
| S15 | Build specs do not flag Kevin's decisions | Accepted | Each header |
| S16 | UX spec and story 1.10's wording not companions | Accepted | SPEC frontmatter |
| S17 | Shared-file ownership incomplete | Accepted | SPEC Always; stories.yaml spec 4 |
| S18 | Spec 5 thin | Accepted | Code Map, test file, breakages |
| S19 | Spec 3 misses `call-retry.test.ts` | Accepted | Spec 3 Code Map |
| S20 | D-1 (a) one dense paragraph | In part | D-1 (a) split into inputs, order, reuse, never; the printed text points to `wording.md` |
