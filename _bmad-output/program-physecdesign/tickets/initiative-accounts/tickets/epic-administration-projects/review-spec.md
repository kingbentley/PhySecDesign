# Story 1.12: spec review (2026-12-06)

`bmad-review` (BMAD 6.12.4) on the draft spec folder before its commit. Content class: docs (a behaviour-defining spec). Lenses run, each as an independent subagent on the `opus` model at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A15), **edge-case hunter** (E1–E24), **structure** (S1–S15). Not run: verification-gap (code only), prose (not asked). Before accepting them, this session re-checked against the code at `8ea67c1`: A1 (`user-detail.spec.mjs` 286, `users-client.test.mjs` 234), A2 (`postJson.js` 52, 57 abort at the deadline), A5 (`projects.css` imported only by `ProjectsPage.jsx` 8), A14 (`project-store.test.ts` 418, 446), A13 (`accepted-limits.md` has 644 lines), S13 (`project-page.spec.mjs` 124), and the router's exact path match (`servedRoutesForPath`, so `/api/v1/projects/all` cannot collide with `/api/v1/projects`). Verdicts are this session's; the decisions they change remain recommendations awaiting rulings. Overlaps are noted, not deduplicated.

Counts: 54 findings. **Accepted: 51** (applied), **accepted as a recorded limit: 3** (A15 → limit 8, E12 → limit 9, E22 → limit 10, each also partly applied), **rejected: 0**.

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | D-10 breaks two pinned tests the spec does not list | Accepted (checked) | D-10: the demotion text as its own paragraph, so `users-client.test.mjs` 234 stays; `user-detail.spec.mjs` 286 named as changing; brownfield, spec 4 |
| A2 | `postJson` aborts at its deadline, so a held-then-continued route never lands | Accepted (checked) | Spec 3 and 4 test notes: `route.fetch()` first, fulfil after the limit; "No answer, not landed" row |
| A3 | Create's `administrator_only` line contradicts SPEC's "Not saved: access changed." | Accepted | D-4 and SPEC Constraints: the shared form keeps story 1.7's lines, named as the one exception |
| A4 | The page's Users read at every view; no refresh for new views after a dialog | Accepted (= E4, E5) | D-1: Users read at Users and detail only; `refresh` prop for both new views; specs 2, 3 rows |
| A5 | The extracted form is unstyled on a load into Administration | Accepted (checked) | D-4; spec 2 ("Styled on load"); brownfield |
| A6 | `review-spec.md` claimed applied but absent | Accepted (= S1) | This file; SPEC and decisions header reworded to cite it |
| A7 | From story 1.19 an administrator's stored role matters to tokens, so the D-9 line and limit 5 are incomplete; Viewer default limits a future token | Accepted | D-9 cons and Kevin's note on the default; D-16 hands the line and default to story 1.19; limit 5 revised |
| A8 | Accessible names "Make ‹name› a Viewer" fail label-in-name | Accepted (= E18) | D-7 and wording: "Make Viewer: ‹name› (‹email›)", "Remove: ‹name› (‹email›)" |
| A9 | Late success and the fallback row unspecified in Administration | Accepted (= E19, E20) | D-4; spec 2 |
| A10 | No loading texts on the members page | Accepted (= S9) | wording: three loading lines, heading empty until read |
| A11 | D-12 departs from story 1.10's mapping without saying so; `two_step_setup_required` and `updating` | Accepted | D-12 now follows `changeOutcome` exactly (no answer only for no reply, cut-off body, unloadable rules); `two_step_setup_required` mapped; `updating` precedent named |
| A12 | Untested outcomes; a demoted non-member gets "Project not found" on Try again | Accepted (= E2) | D-1 priority rule; spec 3 rows "Account changed; signed out", "Project gone", "People read fails", "Demoted, Try again" |
| A13 | Two numberings for deferred entries; `accepted-limits.md` line count | Accepted (= S2) | One numbering (each entry's first line): 860, 907, 932, 1003, 766, 985; 644 lines |
| A14 | `project-store.test.ts` 418, 446 certainly change | Accepted (checked) | brownfield; spec 1 Code Map |
| A15 | Two projects with one name share link text and heading | Accepted as limit | Limit 8 in decisions; D-2 notes it |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | A non-UUID id makes the members page fail for ever | Accepted | D-1: replaced by `/administration/projects`, pattern pinned equal; spec 2 row "Not a UUID" |
| E2 | Demoted then Try again shows "Project not found" | Accepted (= A12) | D-1: `administrator_only` wins; spec 3 row |
| E3 | `administrator_only` on the new reads unspecified; promotion does not re-read new views | Accepted | D-1; spec 2 row "Demoted, Try again" |
| E4 | No re-read after a dialog closes over new views | Accepted (= A4) | D-1 `refresh` prop; specs 2, 3 rows "Dialog closes" |
| E5 | The page's Users read runs needlessly at new views | Accepted (= A4) | D-1 |
| E6 | Members reply has no installation role: source of the chip | Accepted | D-6: from the people read by `accountId`; unknown → no chip; spec 3 |
| E7 | Administrator lines false for a deactivated administrator or after self-demotion | Accepted | D-8 |
| E8 | A stale choice after Read again | Accepted | D-6: reset to "Choose a person", role kept; spec 3 row "Choice gone" |
| E9 | Members read failing while people succeed | Accepted | D-6: add form held until the members read answers; spec 3 row |
| E10 | "Everyone … already a member" false when truncated | Accepted | D-6: cap line instead |
| E11 | No-answer text claims a read that failed | Accepted | D-12 and wording: second line with Read again; spec 3 row |
| E12 | A late landing after the read; time-outs unnamed | Accepted as limit, in part applied | D-12: limits 10 s / 15 s named; limit 9 |
| E13 | Form after no answer, landed or not | Accepted | D-12 |
| E14 | Remove step after a refused or unanswered reply | Accepted | D-8: closes on every reply, focus to status; spec 3 row "Stale Remove" |
| E15 | A re-read under an open Remove step | Accepted | D-8: version at open; closes when the row changes; spec 3 row |
| E16 | Focus targets after add, field check, Read again | Accepted | D-12 |
| E17 | Which controls are held | Accepted | D-7; spec 3 row "Held" |
| E18 | Duplicate accessible names | Accepted (= A8) | D-7, wording; spec 3 row "Same names" |
| E19 | Focus and fallback row after create | Accepted (= A9) | D-4 |
| E20 | Cancel focus and late success in Administration | Accepted (= A9) | D-4; spec 2 row "Create cancelled" |
| E21 | `updating` precedence | Accepted (= A11) | D-12 |
| E22 | Demotion list stale and unbounded | Accepted as limit, in part applied | D-10: ten named then "and ‹n› more"; limit 10 |
| E23 | Tests adding the shared server's administrator to projects | Accepted | D-9 note; specs 3, 4: fresh administrator accounts |
| E24 | New links matching page-wide locators in co-run files | Accepted | brownfield: each spec searches its co-run files and scopes |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `review-spec.md` claimed before it existed | Accepted (= A6) | This file; headers reworded |
| S2 | Mixed DW numbering | Accepted (= A13) | All files |
| S3 | AL 1.10 row 15 both an item and "not applicable" | Accepted | deferred-intake: rows 1–14, 17–30 |
| S4 | I3 handed on yet "taken" by spec 1 | Accepted | Spec 1 header and Acceptance; stories.yaml; intake spec column |
| S5 | Spec 3 builds the guard but does not name I7 | Accepted | Spec 3 header, row "Guard", stories.yaml; intake |
| S6 | Spec 1 supports 3 without mapping it; trace row 5 | Accepted | Spec 1 Acceptance; trace row 5 Supporting |
| S7 | Shared-files table: spec 4 imports; spec 2's allowed `usersClient.js` export; "full list" | Accepted | brownfield table and note; spec 2 forbids changing `usersClient.js`; SPEC Always reworded |
| S8 | Spec 3 does not run `users-invite.spec.mjs` | Accepted | Spec 3 Verification (six files); stories.yaml; brownfield |
| S9 | No loading texts | Accepted (= A10) | wording |
| S10 | Spec 2's Back to Projects has no wording row of its own | Accepted | wording, Projects table section |
| S11 | Draft guard only on spec 1's `invoke_dev_with`, worded differently | Accepted | stories.yaml: one line on all four, "ready-for-dev" |
| S12 | Trace names only line 189 | Accepted | acceptance-trace row 1 |
| S13 | Scope 196 with the house locator | Accepted (checked) | brownfield |
| S14 | Specs 2–4 omit `npm run test:server` silently | Accepted | Each Verification says why |
| S15 | Whether the Projects failure line is reused | Accepted | wording and D-2: marked new |
