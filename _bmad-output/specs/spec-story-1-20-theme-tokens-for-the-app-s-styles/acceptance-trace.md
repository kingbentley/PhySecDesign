# Acceptance trace: story 1.20 criteria to capabilities and specs

The 14 criteria of story 1.20 (epics draft 0.7, "### Story 1.20: Theme tokens for the app's styles", 837–865), numbered in the story's order: 4 Core, 5 Refusals and edge cases, 2 Limits and values, 3 Evidence to record. Each has the capability whose `success` proves it and the **one** spec that owns it; other specs supply parts under "Supporting". The criteria are shortened; the story's wording governs. "Where checked": U = unit test (`tests/`, `node --test`), B = browser test in desktop Chromium and WebKit iPhone, S = the static equivalence check (`qa/style-equivalence/static-check.mjs`), C = the computed-style comparison (desktop Chromium), R = read in the diff and recorded in `evidence.md`.

Specs, in build order: 1 `1-tokens-and-the-style-test`; 2 `2-computed-style-capture`; 3 `3-convert-sign-in-menu-and-dialogs`; 4 `4-convert-account-and-invitation`; 5 `5-convert-administration-and-activity`; 6 `6-convert-settings-and-projects`; 7 `7-evidence`.

| # | Group | Criterion (shortened) | Capability | Owner | Supporting | Where checked | Decisions |
|---|---|---|---|---|---|---|---|
| 1 | Core | `src/theme/tokens.css` defines the tokens on `:root` and `::backdrop`; `main.jsx` and the PDF harness import it (CA-59) | CAP-1 | 1 | 7 (the harness read) | U, S, R | D-1, D-2, D-7 |
| 2 | Core | Every Epic 1 stylesheet and the account menu take colours and shadows from tokens, and radii, type sizes, focus ring, targets and layers by role where a token fits; other values stay; no colour fallback | CAP-2 | 6 | 3, 4, 5 (their files) | U, S | D-3, D-4, D-5, D-6, D-13 |
| 3 | Core | The five prototype variables move to the token file with their present values | CAP-1 | 1 | 7 (final check) | S, R | D-6 |
| 4 | Core | `site-studio/AGENTS.md` states rule 16 | CAP-5 | 1 | | R | D-14 |
| 5 | Refusals | The test fails on a colour literal, named colour or `var()` fallback outside the token file, unless listed (CA-61) | CAP-3 | 1 | 3–6 (list shrinks) | U | D-8 |
| 6 | Refusals | The test fails when a listed file holds more than its recorded count (CA-61) | CAP-3 | 1 | 3–6 | U | D-9 |
| 7 | Refusals | The test fails on a token the token file does not define, with or without a fallback | CAP-3 | 1 | | U | D-8 |
| 8 | Refusals | The session-ended and two-step-required backdrops keep their colour in Chromium and WebKit iPhone | CAP-4 | 3 | 6 (the Settings dialog's), 7 (C) | B, C | D-12 |
| 9 | Refusals | No colour in JavaScript is converted | CAP-6 | 7 | every spec (Never) | R | — |
| 10 | Limits | Every token's value is one the app used before, so no screen changes (CA-60) | CAP-4 | 7 | 1 (the file), 3–6 (S per spec) | S, C | D-1, D-2 |
| 11 | Limits | No spacing tokens (CA-59) | CAP-1 | 1 | | U | D-1, D-8 |
| 12 | Evidence | Static equivalence: every `var()` resolved per build, custom properties set aside, rule by rule equal; the five variables equal (CA-60) | CAP-4, CAP-6 | 7 | 1 (the script), 3–6 (partial runs) | S | D-10 |
| 13 | Evidence | Computed-style comparison in desktop Chromium of each converted screen, including each `::backdrop`, no difference (CA-60) | CAP-4, CAP-6 | 7 | 2 (tools, base capture) | C | D-11 |
| 14 | Evidence | Size of the built CSS before and after, raw and compressed | CAP-6 | 7 | 1 (the script prints it) | S, R | D-10 |

Deliberate breakages each spec must show failing (and then revert): spec 1, one per refusal kind of D-8 and both directions of D-9 in a scratch copy of the test's input, plus a wrong token value in `tokens.css` failing the static check; specs 3 to 6, one wrong token in one of its files failing the static check; spec 2, a planted style difference in a scratch capture failing the comparer.

## Owners by spec

- Spec 1: criteria 1, 3, 4, 5, 6, 7, 11. Spec 2: none (supports 13; deferred I1). Spec 3: 8. Specs 4 and 5: none (support 2). Spec 6: 2. Spec 7: 9, 10, 12, 13, 14.

## Criteria read in a particular way

- Criterion 5 speaks of "the test's list of prototype stylesheets"; by D-9 the list also holds the Epic 1 files until each is converted, and after spec 6 holds only the prototype's.
- Criterion 8's "keep their colour" is read as an exact-colour assertion of the element and its `::backdrop` (D-12); the Settings dialog's `::backdrop` is added, though the criterion names two.
- Criterion 9 is shown by reading the story's diff (spec 7), not by a test.
- Criterion 10 is shown for used tokens by the static check and for every token, used or not, by the style test's token-value case (spec 1).

## Capabilities with no criterion of their own

- CAP-7 (deferred items and hand-offs): `deferred-intake.md` and D-17.

## Deferred items taken

- I1, in part, by spec 2: the capture fails at once on a failed stylesheet request.
