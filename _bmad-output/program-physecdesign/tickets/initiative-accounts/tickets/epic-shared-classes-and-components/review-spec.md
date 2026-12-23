# Story 1.21: spec review (2026-12-12)

The draft (commit `4b8e818`) was reviewed by three read-only subagents, each started with `model: opus` and `effort: medium`, as Kevin instructed: an adversarial lens (A1–A11, against the code), an edge-case and verification-gap lens (E1–E18), and a structure lens (S1–S9). Each reported running on Opus 5.5; none could see its effort setting, and two said their reasoning budget looked lower than medium, so the effort is unconfirmed. 38 findings: 37 applied, 1 applied in part, none rejected. No finding was ruled on Kevin's behalf: where a finding showed that a choice was his, it became or moved to a Kevin's decision.

| # | Severity | Finding | Verdict | Where applied |
|---|---|---|---|---|
| S1, E1 | high | The approved exception is already the invite panel's behaviour at `8edcf38` (`InvitePanel.jsx` 361–363); the planned test cannot fail on the base | Applied | New D-21 (Kevin's); D-11 rewritten; D-16; spec 4 (tests pass before and after); `shared-components.md` §8; SPEC planning notes, CAP-3, success signal; acceptance-trace row 12; `stories.yaml` |
| S2, E2 | high | The import-order case as written fails on ~35 page modules and contradicts the harness exemption | Applied | D-13 and spec 1: entries named by path; `components.css` next only in `main.jsx` |
| S3, A6 | high, medium | D-9 departs from rule 17's wording; D-11 changes a key's timing: both are Kevin's | Applied | D-9 and D-11 marked Kevin's; counts in decisions and SPEC |
| E3 | high | DOM and aria captures would hold secrets (the authenticator key, invite and reset links) and run-dependent values | Applied | D-12 step 2 (masking, counted per state); spec 2; `compare-dom` leave-out may never name `class`, `role`, `aria-*` |
| E4, A3, A4 | high, medium | Forced `disabled`/`aria-invalid` on elements the code never sets them on would report differences; `ui-button-busy-dim` merged two looks | Applied | D-12 step 3 (only attributes the JSX sets, listed in spec 2); `ui-button-busy-dim` on `aria-disabled` only; Activity export's `:disabled` kept (X10); class-map §1 notes; D-4; spec 7 |
| S4 | medium-high | `ui-field`'s 6 px gap and the link button's underline offset are spacing beyond the dialog's | Applied | Removed from `components.css`; class-map regenerated (135 rules, 405 declarations); D-2 |
| S5 | medium | D-7's reason contradicted D-2's and D-4's added modifiers | Applied | D-7 (b): new families vs modifiers within named families |
| S6, E16 (part) | medium, low | Layer comments assigned to spec 5, which edits no stylesheet | Applied | `deferred-intake.md` R7 and D-20: spec 6 |
| S7 | medium | "Recommended on Opus for code" for spec 4 was an open choice against Kevin's model ruling | Applied | New D-22 (Kevin's; recommended Sonnet as ruled); spec 4 header; `stories.yaml` |
| S8a, A10 | medium, low | The radio row gave the members' radios `ui-focus-ring` against D-8 (a) | Applied | class-map §3 split into two rows |
| S8b, A11 | medium, low | The class-map rule said layout stays, while shared bodies move `display` and alignment | Applied | Preamble reworded |
| S8c | medium | `text-decoration:none` departs from the subset rule | Applied | Preamble lists it as a departure |
| S8d | medium | File names missing for some §6 line numbers | Applied | class-map §6 |
| S8e | medium | Spec 4 named two files for My account's tests | Applied | `two-step.spec.mjs` |
| S8f, E8 | medium | Comparison state lists too narrow (the account menu renders on most states) | Applied | Every spec from 3 on compares all 47 states |
| S8g | medium | `ui-button-busy-dim`'s two attributes | Applied | With E4 |
| S9a | low | Focus-rule breakdown summed to 69 | Applied | `brownfield.md` §2: 28 + 19 pairs + 1 pair = 68 |
| S9b | low | Memlog said nine deferred entries | Applied | Corrected by a new memlog line (the log is append-only) |
| S9c | low | D-12's state list did not match brownfield's numbering | Applied | D-12 now cites `brownfield.md` §7 (29–47) |
| S9d | low | `review-spec.md` listed but missing | Applied | This file |
| S9e | low | Spec 9 had no I/O matrix | Applied | Spec 9 |
| S9f | low | Spec 6 placed the session-ended dialog's helper call in `signin.spec.mjs` | Applied | `session-in-place.spec.mjs` |
| S9g | low | Only id 1 of `stories.yaml` names the model split | Applied in part | Left to the orchestrator's brief, as for story 1.20; spec headers name it |
| E5 | medium | Forcing `focus-visible` without `focus` is a state that never happens | Applied | D-12 step 3, spec 2: `['focus','focus-visible']` and `['focus']` |
| E6 | medium | Many classed elements appear in no state | Applied | States 46 and 47 added; a coverage script lists the rest with their covering browser tests (D-12, spec 2, brownfield §7) |
| E7 | medium | New files would collide with the comparer's `*.json` read and the manifest | Applied | File filters; manifest covers `*.yml` |
| E9 | medium | "Focus outside" tests could pass without testing anything | Applied | D-16, spec 4: real outside element for panels, blur and assert for native dialogs; limit 10 |
| E10 | medium | The session-ended focus-return holds on one path only | Applied | D-16, spec 4; limit 9 |
| E11 | medium | D-14's wording let breaches through | Applied | D-14, spec 1 |
| E12 | low | Removing whitespace changes the exception selector's meaning | Applied | Collapse to one space |
| E13 | low | `compare-dom` accepted any `ui-` token | Applied | `--expect` map from class-map |
| E14 | low | Helper skipped the `within` root and read the type attribute | Applied | D-15, spec 1 |
| E15 | low | Spec 3's browser files incomplete | Applied | `admin-projects`, `two-step-required` added |
| E16 | low | I4 already met in part; the moved properties can still be excused | Applied | `deferred-intake.md` I4; D-12; spec 2 |
| E17 | low | The retry conflicted with the stylesheet watcher | Applied | I8, spec 2 |
| E18 | low | Hover while busy never captured | Applied | D-12, spec 2 |
| A1 | high | Two "drop-in" field copies hold the rules list inside their wrapper | Applied | `shared-components.md` §1, D-5, spec 3: kept |
| A2 | medium | Set-up's `Field` defaulted `type` | Applied | Set-up's calls pass `type="text"` |
| A5 | medium | `await copyText()` would split today's synchronous failure into two renders | Applied | `copyText` returns `false` synchronously; pages branch before `await`; a browser test added in spec 3 |
| A7 | low | The timing note on `closesOthers` was incomplete | Applied | `shared-components.md` §7; a focus assertion in D-16 |
| A8 | low | `ModalDialog` callbacks not read through refs | Applied | `shared-components.md` §7, spec 4 |
| A9 | low | An inline frame function would remount `TwoStepOffer`'s views | Applied | Module-level component (`shared-components.md` §3, spec 3) |

Confirmed by the reviewers without a finding: every section 4 row's specificity and order against the stylesheets (X1–X6 keep winning); the 68 focus rules file by file; every Epic 1 button has an Epic 1 ring today; each list-B element has its `:focus` / `:focus-visible` pair; the sign-out warning appears only in the menu and the two dialogs; element paths are index-based, so added classes leave them unchanged; `@babel/parser` is hoisted in `node_modules`; WebKit supports `:modal`; all ten deferred entries naming story 1.21 are in the intake.

The review's own fixes were checked by Claude against the reports, not by a further subagent.
