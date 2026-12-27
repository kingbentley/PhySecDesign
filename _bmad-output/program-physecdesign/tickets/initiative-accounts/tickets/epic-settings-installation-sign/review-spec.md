# Story 1.15: spec review (2026-12-10)

`bmad-review`'s method (BMAD 6.12.4), run on the draft committed as `db5cce0`. Content class: docs (a behaviour-defining spec). Three lenses, each an independent read-only subagent started on model `opus` at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A18), **edge-case hunter** (E1–E19), **structure and traceability** (S1–S16 and 7 minor notes). Each reported running as Opus 5.5 (`claude-opus-5-5`); none could confirm its effort level from inside. Not run: verification-gap (code only), prose (not asked). Verdicts are this session's, and the claims that set a verdict were checked against the code (`router.ts` 40–48, `accountAdminStore.ts` 505–513, `CreateProjectForm.jsx` 70–80, `projectsClient.js` 105–110, `ProjectsPage.jsx` 150–156, `playwright.config.mjs` 25–60, `twoStepStore.ts` 310). The decisions the findings change are still proposals awaiting rulings. Overlaps between lenses are marked "=".

Counts: 53 findings and 7 minor notes. **Accepted and applied: 53** and the 7 notes. **Rejected: 0.** Changes to decisions Kevin is to rule: D-2 (now Kevin's; construction order, `endIdleSessions`, the order of checks), D-4 (normalisation; the loose rule in the route, the strict one in the step), D-5 (`liveSessionBindings` takes the period as a required argument; `accountAdminStore.ts`; unbatched deletion, limit 17), D-6 (now Kevin's), D-8 (`addCreator` with no entry; limit 18), D-9 (`keyAttempt`, refusal after the gate and version; trimming; pinned fingerprint), D-10 (no mismatch report claimed), D-18 (the wording rows below).

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | A key refusal thrown in `prepare` comes before the gate: leaks key state to anyone, spends the once-only log line | Accepted, high (= E1; checked `Installation.ts` 987–990, `keyGuard.ts` 140–148) | D-9, D-2's order, spec 5 Boundaries and rows "Gate first", "Version first"; limit 9 notes the log line |
| A2 | Browser tests change installation-wide settings on the shared server and never restore them | Accepted, high (checked `playwright.config.mjs` 30–39) | D-19, SPEC Constraints, specs 4 and 6 (`afterEach` restore, end-of-file check), `brownfield.md` |
| A3 | "Stored `http:` kept" cannot pass with the strict rule in the route schema | Accepted (= E2; checked `router.ts` 47–48) | D-4, spec 2 (route-level row), spec 6 (the page's comparison) |
| A4 | A strict address rule in the entry's detail rolls back the correction it records | Accepted (= E3) | D-11, spec 1, spec 2 row "Stored `http:` corrected" |
| A5 | `accountAdminStore.ts` `liveSessions` is a missing caller of the period | Accepted (= E5; checked 510–513) | D-5, `brownfield.md`, spec 3 and its deactivation row, SPEC file list |
| A6 | The deletion on lengthening has no owner, makes a construction loop and is unbounded | Accepted (= E6, E13) | D-2, D-5, spec 3 (`endIdleSessions`), limit 17 |
| A7 | Reusing `addMember` writes a false `member_added` entry | Accepted (= E9) | D-8, spec 4 (`addCreator`, "exactly one entry", Never) |
| A8 | Status claims a review that did not exist | Accepted (= S1) | This file; SPEC status |
| A9 | Reload after a stale save could take every group's version | Accepted | D-12, spec 6 Boundaries and "Stale" row |
| A10 | `brownfield.md` names the wrong specs | Accepted (= S7, E18) | `brownfield.md` "Older tests at risk", Tests table; spec 1 updates and runs `activity.spec.mjs` |
| A11 | Test files missing from file lists | Accepted (= S8) | SPEC Always; specs 2, 3, 4, 5 Boundaries |
| A12 | Spec 4's browser command omits `membership` | Accepted (= S9) | Spec 4 Verification |
| A13 | Missing key states; first save pins the fingerprint | Accepted | Spec 5 rows "Fingerprint stored, no key given", "Remove under another key"; D-9; limit 9 |
| A14 | D-10 promises a mismatch message nothing delivers | Accepted (= E15) | D-10 wording narrowed |
| A15 | `autocomplete="off"` is ignored on password fields; key must not reach pending input | Accepted (= E10) | D-14, spec 6 (`new-password`, Never browser storage, row "Key") |
| A16 | Last-4 search can match by chance | Accepted | D-15, spec 5 (`~` in test keys' last 5 characters) |
| A17 | Criterion 18 is met by statement only | Accepted | D-16, limit 12 ("evidence deferred"), trace row 18 |
| A18 | Activity's lead does not mention settings | Accepted | `wording.md` "Activity", D-11 |

## Edge cases

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Key refusal before the gate | Accepted (= A1) | as A1 |
| E2 | Stored `http:` exception unreachable through the router | Accepted (= A3) | as A3 |
| E3 | Detail schema for the address can roll back the change | Accepted (= A4) | as A4 |
| E4 | Trailing slash, upper case, default port, IDN refused with a misleading message | Accepted | D-4 normalisation; spec 1 row "Address normalised"; spec 2 rows "Address forms", "No change, padded or other form" |
| E5 | Missing live-session caller | Accepted (= A5) | as A5 |
| E6 | Construction order and store dependencies undefined | Accepted (= A6) | D-2, spec 3 (the settings store given to the sign-in store and gate), spec 4 no longer adds it |
| E7 | A save with no answer may have succeeded; a second Save reads as someone else's change | Accepted | D-12, `wording.md` ("Not known whether this was saved…"), spec 6 row "No answer" |
| E8 | The shared create form shows one message for two causes; `canCreate` stays stale; empty text chosen by `canCreate` | Accepted (checked `CreateProjectForm.jsx` 76, `projectsClient.js` 108, `ProjectsPage.jsx` 154, 239) | spec 4 Boundaries and rows "Empty list", "Browser, turned off meanwhile"; `wording.md` "Projects list" |
| E9 | `addMember` reuse writes an extra entry | Accepted (= A7) | as A7 |
| E10 | Browser may save or fill the key field as a password | Accepted (= A15) | as A15 |
| E11 | Fractional, empty, zero and huge period values unspecified | Accepted | spec 1 (`toMinutes` safe-integer rule, row "Not whole"), spec 3 row "Not whole" |
| E12 | Order of checks unwritten | Accepted | D-2; spec 2, 3, 5 rows "Stale and no change", "Version first" |
| E13 | Unbounded deletion on lengthening | Accepted (= A6) | limit 17 |
| E14 | Pasted keys with whitespace refused | Accepted | D-9 (trim), spec 5 row "Pasted with spaces", `wording.md` |
| E15 | D-10's mismatch promise | Accepted (= A14) | as A14 |
| E16 | Name no-op must use the parsed value | Accepted | D-3, spec 2 row "No change, padded or other form" |
| E17 | An administrator's own project lost after demotion | Accepted | D-8, limit 18 |
| E18 | Run assignments disagree | Accepted (= A10, S7, S9) | as A10 |
| E19 | Page states unspecified (focus, failed Reload, unknown refusal, field after a page refusal) | Accepted | spec 6 Boundaries and rows "No answer", "Unknown refusal"; `wording.md` |

## Structure and traceability

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `review-spec.md` cited but missing | Accepted (= A8) | This file |
| S2 | Spec 6 header omits supporting criteria 5 and 9 | Accepted | Spec 6 header and Acceptance |
| S3 | "Builds to" lists incomplete (D-13 in 5; D-9, D-10 in 6; D-7 in 3; D-19 only in 6) | Accepted | Every spec header; `stories.yaml` |
| S4 | I13 and I22 have no spec; I22's dated line missing | Accepted | I13 now "Not this story's" (limit 13); I22 names spec 3; the AL 1.4 row 1 line added to "Dated lines" and D-17 |
| S5 | I16 names specs 2 and 3 that do not list it | Accepted | Specs 2 and 3 Acceptance |
| S6 | I18's verdict contradicts its spec column | Accepted | I18 "Taken in part"; counts restated (12, 5, 1, 7) |
| S7 | `brownfield.md` spec numbers | Accepted (= A10) | as A10 |
| S8 | SPEC file lists disagree with specs | Accepted (= A11) | as A11 |
| S9 | `membership` browser file | Accepted (= A12) | as A12 |
| S10 | Secrets search rule stated four ways | Accepted | One rule in D-15, its table row, spec 5 and CAP-6 |
| S11 | `Installation.ts` said to write `settings_secrets` | Accepted | Spec 5: `SettingsStore.saveMapKey` and `removeMapKey` write it |
| S12 | Wording rows without spec rows; Maps status form unclear | Accepted | Spec 6 row "Stored `http:` note"; spec 4 row "Empty list"; `wording.md` "Saved. Google Maps key removed." |
| S13 | Six decisions have no rejected option | Accepted | (b) added to D-13, D-15 to D-19 |
| S14 | Kevin's split: D-2 and D-6 are access; D-15 security | Accepted | D-2 and D-6 now Kevin's (nine Kevin's, ten the orchestrator's); the header states why D-1 and D-15 stay the orchestrator's (story 1.14 precedent: where rows live and how a test shows a rule) |
| S15 | Criterion 18 unproved in CAP-1; criterion 3 in two capabilities | Accepted | CAP-1 success names the statement and D-16; criterion 3 removed from CAP-5 |
| S16 | Limits 2, 12, 16 cited nowhere | Accepted | D-3, D-16 and trace row 18, D-4 |

## Minor notes (structure lens)

All applied: D-11's and D-9's citations aligned between table and body; CA-57's attribution to story 1.17 recorded in the trace's ambiguous list; the deletion boundary aligned with `liveSessionCondition` ("at or before" the cutoff equals "not after", D-5); spec 6's key state reads "‹date and time›"; SPEC companions gain story 1.3's SPEC and stories 1.7's and 1.12's wording; D-15 and spec 5 describe the same flow (save, replace, remove, save another); `stories.yaml`'s `invoke_dev_with` lines say they are rewritten at the freeze.

## Not verified by any lens

- What the Claude Design canvas shows for S-33 (not opened by this session or the reviewers).
- `deferred-work.md` line numbers beyond those that set a verdict.
- Whether every caller of `liveSessionBindings` runs inside a synchronous step today (spot-read only; spec 3 keeps them where they are).
