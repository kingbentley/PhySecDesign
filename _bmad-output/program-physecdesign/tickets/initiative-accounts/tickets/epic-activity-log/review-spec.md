# Story 1.14: spec review (2026-12-09)

`bmad-review` (BMAD 6.12.4) on the draft committed as `41faca9`. Content class: docs (a behaviour-defining spec). Three lenses, each an independent subagent started on model `opus` at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A23), **edge-case hunter** (E1–E29), **structure** (S1–S14 and 4 minor notes). Each reported running as Opus 5.5 (`claude-opus-5-5`); none could confirm its effort level from inside. Not run: verification-gap (code only), prose (not asked). Verdicts are this session's; the decisions they change remain proposals awaiting rulings. Overlaps between lenses are marked "=".

Counts: 66 findings and 4 minor notes. **Accepted and applied: 63** and the 4 notes. **Accepted in part: 3** (A9, A16, E27). **Rejected: 0.** Changes to Kevin's decisions from the review: D-3 (waits written in their own step; reason precedence), D-4 (keyed by network address alone, accounts tried named in child rows, an installation cap), D-5 (addresses on set-up and a reset link's use), D-11 (the "Who's email" column dropped; filters copied at the start), D-12 (recovery waits logged).

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | Keying by address, account and reason breaks CA-56's "one entry per network address a minute" | Accepted (= E2) | D-4 keyed by event and network address only; accounts tried in `activity_failure_accounts` (20 at most); D-1, D-8, spec 1, spec 2 |
| A2 | A wait refusal is thrown inside `attempt`'s transaction, so its entry rolls back | Accepted (= E1; checked, `signInStore.ts` 803) | D-3: written in its own step after the rollback; SPEC Constraints name the exception; spec 2 |
| A3 | Unbounded failure keys (IPv6 /64s, a self-hosted header) and a fail-closed log can deny service | Accepted | D-4's installation cap of 100 new failure entries a minute plus one overflow entry; limit 3 restated |
| A4 | The lead's "never changed" is untrue during a failure entry's minute | Accepted | `wording.md` lead; D-4 says an export can hold an open count |
| A5 | No `actor_email` for the export's "Who's email"; a failure's Who showed its victim | Accepted | D-1 gains `actor_email`; D-11 drops the column; D-6 and `wording.md`: a failure's Who is the network address |
| A6 | The seed route writes the log under `/api/v1/activity`, the sweep cannot tell it apart, and `accountId` contradicts D-17 | Accepted (= S2, S12, E20) | D-14, D-17, spec 6: path `/api/v1/acceptance/activity-seed`, outside `ROUTES`, the constant false in the server tests; `accountId` is the class's page binding; SPEC Never names the exception |
| A7 | The absence test reads a bundle that may be stale; a seed build left in `dist/` | Accepted | Spec 6: a source-and-configuration check like `route-class-build.test.mjs`; the script rebuilds without the variable in its `finally` |
| A8 | The sweep looks for literal table names while the code interpolates constants; misses `.jsx`, `.mjs` and upserts | Accepted (= E7, S11) | D-14 and spec 1: constants confined to `activityLog.ts`, every extension, no `ON CONFLICT` or `REPLACE` |
| A9 | Security events left out: a password accepted on a two-step account with no second step; an expired ticket; wrong set-up codes | In part | Expired ticket added to limit 1; the unfinished second step recorded as limit 20 (Kevin's with D-3); wrong set-up codes stay unlogged (no administrator exists to read them; D-2, limit 10) |
| A10 | A reset link's use is a takeover path but shows the owner acting, with no network address | Accepted (= E13) | D-5, D-6: actor `link_holder` and the network address; also on set-up; spec 3, spec 2b |
| A11 | The secrets search misses stored forms (hashes, salts, ciphertexts, fingerprints, the marker cookie) | Accepted (= E24) | D-15 and spec 3c |
| A12 | `review-spec.md` missing | Accepted (= S1) | This file |
| A13 | "Network address not known" not in `wording.md` | Accepted | `wording.md` Shared pieces, Who and export rows |
| A14 | An exclusive `to` at "the end of the day"; daylight-saving days | Accepted (= E16) | D-9, spec 4: next local midnight by calendar arithmetic; unit rows |
| A15 | `Intl` `en-GB` format differs between engines | Accepted | D-19, spec 4: assembled from `formatToParts` |
| A16 | `;`-locale spreadsheets split mid-cell past the guard | In part | Recorded as limit 19 with D-11 (Kevin's); no extra escaping |
| A17 | Specs 2 and 3 too large for one session | Accepted | Spec 2 split into 2 and 2b; spec 3 into 3, 3b and 3c; `stories.yaml`, trace, SPEC |
| A18 | Missing clock pass-through, `changeRole`'s no-op, sign-outs that end nothing | Accepted (= E10) | D-2, spec 3b, `wording.md` variants |
| A19 | Criterion 18 has no hand-off to the story that builds revision restore | Accepted | D-16, D-20, limit 22; a dated line for story 4.2 |
| A20 | "Old entry (I16 support)" names the wrong item | Accepted (= S5) | Spec 1 row |
| A21 | Person OR filter cannot use one index | Accepted | D-8, spec 1: a `UNION ALL` of three range scans |
| A22 | Wrong recovery codes filed under Failed sign-ins | Accepted | D-7: in Administrator recovery, keeping the Failed mark |
| A23 | Criterion 16's export half shown only on a hand-built object | Accepted | D-16, spec 5: `exportActivity` against the real route with the dated entry |

## Edge cases

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Wait entry rolled back | Accepted (= A2) | As A2 |
| E2 | One address, many accounts and reasons | Accepted (= A1) | As A1 |
| E3 | Which reason when a wait and a failure meet | Accepted | D-3 precedence; spec 2 "Wrong code into a wait" |
| E4 | Expired ticket on an active account logs nothing | Accepted | Limit 1; spec 2 "Expired ticket" |
| E5 | Stand-in paths logged though the request later answers busy | Accepted | Stated in D-3 |
| E6 | `last_at` can move backward; the UPDATE may hit two rows | Accepted | D-4 and spec 1: `MAX`, by `id`; "Backward clock" row |
| E7 | Sweep vs table constants | Accepted (= A8) | As A8 |
| E8 | Attempts before set-up | Accepted | D-2: no entry while set-up is open; limit 10; spec 2 row |
| E9 | Administrator acting on their own account through Administration | Accepted | D-6 (subject always named), D-7 (`viaAdministration` flag), spec 3b |
| E10 | Sign out everywhere that ends nothing | Accepted (= A18) | As A18 |
| E11 | Details asserting consequences that did not happen | Accepted | D-2 (flags read in the step), `wording.md` variants, specs 3, 3b, 2b |
| E12 | A re-invitation silently deletes the earlier one | Accepted (checked, `invitationStore.ts` 303) | `invitation_issued`'s replacement sentence; spec 3b |
| E13 | Reset link holder | Accepted (= A10) | As A10 |
| E14 | Kinds from a later version after a rollback | Accepted | D-8 kind `unknown`; `wording.md`; specs 1, 4 |
| E15 | `next` when exactly `limit` remain | Accepted | D-8 `limit + 1`; spec 1 "Exact page" |
| E16 | Daylight saving | Accepted (= A14) | As A14 |
| E17 | Stale answers after Apply or Clear | Accepted | D-9 sequence numbers; spec 4 |
| E18 | Export while filters change; Cancel; leaving | Accepted | D-11, spec 5 |
| E19 | The Users read fails | Accepted | D-9, `wording.md`, spec 4 |
| E20 | Seed `accountId` | Accepted (= A6) | As A6 |
| E21 | Run's own entries break the exact row count | Accepted | D-17, spec 6: compares with the log's size read just before the export |
| E22 | Retried seed calls duplicate entries | Accepted | D-17, spec 6: never retried |
| E23 | Cleanup failure leaves the Worker | Accepted | D-17, spec 6: "Worker left deployed", non-zero exit, manual step |
| E24 | Search set: unknown email's key; short codes in numbers | Accepted (= A11) | D-15, spec 3c |
| E25 | Unbounded detail sizes | Accepted | D-1 bounds; spec 1 "Detail refused" |
| E26 | Recovery waits unlogged | Accepted | D-12, spec 2b |
| E27 | Stand-in and active paths write in different calls | In part | Recorded as limit 21 with D-3; no padding statement added |
| E28 | `acceptInvitation` and the recovery attempt have no deciding clock | Accepted | D-1: they use `now` |
| E29 | Failure entries crossing the `to` boundary | Accepted | D-8: the time filter matches the first time |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | Status said the review was applied; companion missing | Accepted | This file; SPEC status |
| S2 | Seed route contradicts four texts | Accepted (= A6) | As A6 |
| S3 | Deferred-work line numbers moved | Accepted | `deferred-intake.md` renumbered to the file with this draft's lines (1,157 lines); I17 cites DW 835 |
| S4 | Reasons and failure key defined only in spec 2 | Accepted | `wording.md` "Failure reasons"; spec 1 builds them |
| S5 | I16 label | Accepted (= A20) | As A20 |
| S6 | Intake rows missing from specs' Acceptance | Accepted | Specs 2, 2b, 3, 3b list every row they take |
| S7 | Trace lacks the ambiguity and capability sections and a Group column | Accepted | `acceptance-trace.md` |
| S8 | Criterion 16 on two capabilities; supporting specs not listing criteria | Accepted | CAP-5 alone; specs list their supporting criteria |
| S9 | Compressed wording variants | Accepted | `wording.md` "Shared pieces" and explicit variants; `email_changed`'s ‹name› explained |
| S10 | File ownership list wrong or incomplete | Accepted | SPEC "Always" |
| S11 | Sweep extensions | Accepted (= A8) | As A8 |
| S12 | Seed `accountId` | Accepted (= A6) | As A6 |
| S13 | Companions missing stories 1.11 and 1.6 | Accepted | SPEC frontmatter |
| S14 | `stories.yaml` out of step with the headers | Accepted | `stories.yaml` rewritten |
| Minor | Empty "Signed out" cell; `brownfield.md` missing from specs 5 and 6; `test:server` in specs 4 and 5; D-20's Touches | Accepted | Filled; added; stated; filled |
