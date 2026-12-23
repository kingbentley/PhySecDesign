# Story 1.7 spec: review (bmad-review, 2026-11-30)

`bmad-review` on the draft spec folder (all files concatenated into one staged file, commit `27edab4`). Content class: docs that define behaviour. Lenses run, each as its own subagent on `opus` at **medium** effort, in parallel, none seeing another's findings: **adversarial** (20 findings, A1–A20), **edge-case hunter** (19, E1–E19), **editorial structure** (15 rows, S1–S15, of which three are "preserve"). Not run: **verification gap** (its `applies_to` is code), **prose** (its `when` is copy-editing; a draft spec awaiting rulings is not). The findings are the reviewers' words, shortened; the verdicts are Claude's. An accepted finding that changes a decision is Claude's recommendation, awaiting the orchestrator, like every D-n. Overlaps between lenses are noted, not merged.

Totals: 54 findings. **Accepted 46** (applied), **accepted in part 4** (A7, A18, S10, S11), **rejected 1** (S6), **preserve 3** (S13–S15, agreed, nothing to change). By lens: A 18 accepted and 2 in part; E 19 accepted; S 9 accepted, 2 in part, 1 rejected, 3 preserve.

## Adversarial

| # | Finding (short) | Verdict | Applied in |
|---|---|---|---|
| A1 | Nobody owns setting up the second sign-in server; the new files run before `signin.spec.mjs` and would take it over | Accepted | D-11; brownfield (second-server row); spec 3 |
| A2 | Three route sweeps (`invitation-routes`, `two-step-routes`, `api` tests) missing | Accepted | brownfield; spec 1 |
| A3 | Operation sweeps undercounted; three need fixtures and change sets | Accepted | brownfield (six files named); spec 1; trace 13 |
| A4 | Existing browser tests that pin `/` or the prototype understated; "titles do not change" leaves false titles | Accepted | brownfield (each named); D-11; spec 3 |
| A5 | D-11 contradicted: a real project on the first server redirects every later file | Accepted: existing tests use `page.route` reads; `projects.spec` asserts the first server stays empty | D-11; SPEC Assumptions; spec 3 |
| A6 | Claim's review-key removal after the commit; a retry skips it | Accepted: keys swept at every claim | D-4; spec 2 |
| A7 | A stale tab can write review keys back | Accepted in part: swept at every claim; a key written after a claim lives until the next claim, recorded as a limit, since server builds never reach the review middleware. Gating `reviewClient.js` not taken (sync API, dev-only keys) | D-4; SPEC Limits; spec 2 |
| A8 | Tabs on the pre-1.7 bundle bypass the owner check | Accepted: database version 2 | D-4 (listed first); spec 2 |
| A9 | The write-back test can pass without the owner check (the reload wins) | Accepted: reload blocked in the test, breakage seen failing in both projects | trace 6; spec 4 |
| A10 | Claim state not tied to the account; an in-place A→B sign-in could mount A's draft | Accepted: `{ accountId, status }` | D-4; spec 4 |
| A11 | Project page states lack the menu; criterion 8's test hits "Project not found" | Accepted (overlaps E12, E13) | D-8; wording; trace 8; spec 4 |
| A12 | No `via` column for story 1.8's actor | Accepted: `created_via` now | D-1; spec 1 |
| A13 | D-14's check: stop-gap or kept by story 1.8? | Accepted: a page binding story 1.8 keeps; the orchestrator is asked to add it to story 1.8's intake | D-14 (listed first) |
| A14 | Criterion 13's test cannot fail | Accepted: a browser restore test; owner moved to spec 4 | trace 13; specs 1, 4; stories.yaml |
| A15 | Two names on every project page | Accepted: limit recorded; notice text says so | SPEC Limits; wording; D-8 |
| A16 | Duplicate names indistinguishable; focus test ambiguous | Accepted: creation date per row; tests find links by `href` | D-2; D-9; wording; specs 1, 3 |
| A17 | `NOCASE` folds ASCII only | Accepted (overlaps E17): `Intl.Collator` in code | D-2; spec 1 |
| A18 | Redirect depends on how the person arrived | Accepted in part: a sign-in at any non-project address redirects; the bookmark case at `/projects` recorded as an accepted reading | D-5 |
| A19 | Address variants undefined | Accepted (overlaps E6) | D-1; D-6; spec 4 |
| A20 | Needless hedge on importing the shared rule | Accepted | specs 1, 3 |

## Edge-case hunter

| # | Finding (short) | Verdict | Applied in |
|---|---|---|---|
| E1 | Retry after a `localStorage` throw leaves review keys | Accepted (as A6) | D-4; spec 2 |
| E2 | Stale tab writes a review key | Accepted (as A7) | D-4 |
| E3 | Adapter without an account on an owned store | Accepted | D-4; spec 2 |
| E4 | Old-build tab writes back | Accepted (as A8) | D-4 |
| E5 | No usable IndexedDB: message wrongly says close tabs; regression | Accepted: no IndexedDB opens as today; blocked and other failures worded apart | D-4; wording; specs 2, 4 |
| E6 | Upper-case id, trailing slash | Accepted (as A19) | D-1 |
| E7 | Redirect at `/projects/`, `/index.html`, `/somewhere` unstated | Accepted | D-5 |
| E8 | "Sign-in cannot be checked" Try again would redirect at `/projects` | Accepted | D-5; spec 3 |
| E9 | Failed landing read: address and redirect undefined | Accepted | D-5; spec 3 |
| E10 | Signed-in malformed `#review=` | Accepted: today's behaviour kept | D-6; spec 3 |
| E11 | Dialog returns the same account: pages stay stuck | Accepted: re-read | D-8; specs 3, 4 |
| E12 | Menu on project page states | Accepted (as A11) | D-8 |
| E13 | Mocked redirect hits an unknown id | Accepted (as A11) | trace 8; spec 4 |
| E14 | Late create success, Cancel while sending | Accepted | D-9; spec 3 |
| E15 | Create 5xx after a commit | Accepted: treated as no answer | D-9; spec 3 |
| E16 | Invisible or control characters in a name | Accepted, conditional on `normaliseName` not already refusing them | D-13; spec 1 |
| E17 | Non-ASCII case sort | Accepted (as A17) | D-2 |
| E18 | Refusal order with a bad name | Accepted | D-2; spec 1 |
| E19 | Refused creates count as use | Accepted, stated as story 1.6's D-1 rules | D-2; spec 1 |

## Editorial structure

| # | Finding (short) | Verdict | Applied in |
|---|---|---|---|
| S1 | Build specs cite criteria by number without loading the trace | Accepted: `acceptance-trace.md` in `context:` of specs 1–4 | specs 1–4 |
| S2 | Specs cite intake rows without loading the intake | Accepted: `deferred-intake.md` in `context:` | specs 1–4 |
| S3 | Routing table and spec headers disagree | Accepted: the table is the one source; headers point to it | intake; specs 1–4 |
| S4 | Rows 52, 62, 63 read as open questions | Accepted | intake |
| S5 | Conditional verdicts on rows 44, 61, 69 | Accepted | intake |
| S6 | Split the 40 not-applicable rows into a compact table | Rejected: story 1.6's intake keeps one table, which the orchestrator reads the same way; the gain is length only | — |
| S7 | Build order stated four times | Accepted: brownfield is the source; SPEC and the trace point to it | SPEC; trace; stories.yaml |
| S8 | §Decisions repeats the status | Accepted: merged | SPEC |
| S9 | §"A deployed run" repeats Ask First | Accepted: merged | SPEC |
| S10 | D-13 has no options | Accepted in part: D-13 kept (accepting the limits is the ruling); SPEC's limits cite it | D-13; SPEC |
| S11 | `companions:` lists the missing `review-spec.md` and omits the build specs | Accepted in part: `review-spec.md` now exists; the build specs stay out, because bmad-spec keeps `stories.yaml` (and the files it dispatches) out of `companions:` by rule | — |
| S12 | Limits inside Constraints | Accepted: moved after Non-goals | SPEC |
| S13 | Per-item status tag on each D-n | Preserve (agreed) | — |
| S14 | "See first" list | Preserve (agreed) | — |
| S15 | Brownfield's browser-tests row | Preserve (agreed) | — |

## Not applied

- **S6** (rejected, reason above).
- **A7's** gating of `src/reviewClient.js` and **S11's** build specs in `companions:` (the parts not taken, reasons above).
- **A13's** line in story 1.8's intake: outside this session's files (only dated update lines in `deferred-work.md` are in scope); left to the orchestrator.
