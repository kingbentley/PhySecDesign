# Story 1.20: spec review (2026-12-11)

`bmad-review`'s method (BMAD 6.12.4), run on the draft committed as `3d2b387`. Content class: docs (a behaviour-defining spec). Three lenses, each an independent read-only subagent started on model `opus` at **medium** effort, set explicitly on Kevin's instruction: **adversarial** (A1–A19), **edge-case hunter** (E1–E17), **structure and traceability** (S1–S17). Each reported running as Opus 5.5 (`claude-opus-5-5`); none could see its effort level. Not run: verification-gap (code only), prose (not asked). Verdicts are this session's; the claims that set a verdict were checked against the files (`#fff` written 55 times and `#ffffff` never in the 13 Epic 1 files; `settings.spec.mjs` 183–188 `generatedKey()` not exported; `accepted-limits.md` rows 60 and 12). Overlaps are marked "=". The decisions the findings change are still open, awaiting rulings.

Counts: 53 findings. **Accepted and applied: 51. Rejected: 1** (A6, recorded in D-1's cons). **No change: 1** (S17, a "preserve" note). New decision: D-18 (A8). Decisions changed: D-1 (whose for (b); A6 note), D-2 (building (b) or (c) reopens the spec), D-4 (`.two-step-heading` literal; by-value cons), D-6 (departure stated), D-8 (reading rules, more refusals), D-10 (file pairing, `@import`, duplicate properties, planted cases), D-11 (custom properties, repeatability, never-left-out set, hover and focus, 28 states), D-12 (expected strings, a read equal to the element, Settings in WebKit), D-13 (`#fff`), D-15 (whose; departure stated).

## Adversarial

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| A1 | Custom properties would differ on every element in the computed comparison | Accepted (= E2) | D-11, spec 2 |
| A2 | A global left-out list can hide colours; states not repeatable (tiles, transitions, Activity rows) | Accepted (= E7) | D-11 (per state/path/property, never-left-out set, `.leaflet-container` skipped, mouse parked, Activity before actions), spec 2 |
| A3 | "Every stylesheet answered 200" depends on Google Fonts | Accepted (= E6) | D-11, spec 2, deferred I1 |
| A4 | The static check does not compare `@import` placement | Accepted | D-10 step 6, spec 1 matrix |
| A5 | The static check only shown failing on values | Accepted (= E17 in part) | D-10 planted cases, base-against-base, spec 1 matrix |
| A6 | One `:root, ::backdrop` rule drops every token where `::backdrop` does not parse | **Rejected** as a change: the app already needs native `<dialog>` with `showModal()`, and browsers with it parse `::backdrop`; recorded in D-1's cons | D-1 |
| A7 | D-12's WebKit fallback says nothing about the translucent Settings backdrop | Accepted | D-12 (limit option (a), pixel option (a′)), spec 6, limit 11 |
| A8 | Refusing custom properties outside `tokens.css` is a silent rule that constrains story 1.21 | Accepted | new D-18; D-8 kind 4 cites it; D-17 hand-off |
| A9 | `.two-step-heading` is rendered at levels 1–4; 12–14 px map by value | Accepted | token-map row `account.css` 55 now literal; section 5 counts (10 heading rows, 71 literal); D-4; spec 4; brownfield |
| A10 | The map names `#ffffff`, the files write `#fff` | Accepted (= E5) | token-map section 2, D-13, specs 3–6 |
| A11 | D-2 (b) and (c) cannot be built as written | Accepted | D-2: a ruling of (b) or (c) reopens the spec before the freeze |
| A12 | File lists disagree; companions missing | Accepted (= S1, S2, S12) | SPEC Always; this file written |
| A13 | CAP-4 says tests unchanged while D-12 edits four; assertions never run on the base | Accepted | SPEC CAP-4; specs 3 and 6 task 0 |
| A14 | Capture order for one-shot states; two screens not captured | Accepted | D-11 (resize in place; the two-step offer and second-step page added: 28 states), spec 2 |
| A15 | D-6 and D-15 depart from the approved text without saying so | Accepted | D-6, D-15 (Kevin's if "one-off" means "not kept") |
| A16 | D-1 (b) reopens Kevin's names but is marked the orchestrator's | Accepted | D-1 |
| A17 | Wrong lines for the two-step dialog; chunk names guessed | Accepted | brownfield sections 1 and 8; D-10 step 1 pairs from the builds |
| A18 | `accepted-limits.md` not searched | Accepted | deferred-intake (rows 60, 12) |
| A19 | Case-insensitivity and data URIs unstated | Accepted | D-8, spec 1 matrix |

## Edge-case hunter

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| E1 | Hashes may hold `-` (`SetupPage-BZQ-0Qqv.css`) | Accepted | D-10 step 1, spec 1 |
| E2 | Custom properties in computed styles | Accepted (= A1) | D-11, spec 2 |
| E3 | `var(--teal)` read as the colour `teal` | Accepted | D-8 reading rules, spec 1 matrix |
| E4 | Windows path separators | Accepted | D-8, spec 1 matrix |
| E5 | `#fff` against `#ffffff` | Accepted (= A10) | D-13, specs 3–6 |
| E6 | Fonts and 304 answers in the stylesheet rule | Accepted (= A3) | D-11, spec 2 |
| E7 | Tiles and animations | Accepted (= A2) | D-11, spec 2 |
| E8 | Base worktree cannot hold the capture or be removed cleanly | Accepted | spec 1 README, spec 2 (absolute output in this tree's `.out/`) |
| E9 | `generatedKey()` not exported | Accepted | spec 2 (copy in the capture file), spec 6 |
| E10 | A `::backdrop` read may return the element's own style | Accepted | D-12, specs 3 and 6 |
| E11 | Spec 6's expected value read from the converted build | Accepted | D-12 (strings worked out from values), spec 6 |
| E12 | Hover and focus rings never seen at runtime | Accepted | D-11 (hover in the menu state, one Tab focus per state), spec 2, spec 3 matrix |
| E13 | Parser order: comments, strings, statements | Accepted | D-8 reading rules, D-10 step 2, spec 1 matrix |
| E14 | Token-file selector compared exactly | Accepted | D-8, spec 1 matrix |
| E15 | Gaps: `drop-shadow`, prefixed shadows, `@property`, `calc()` layers, deprecated system colours, JS inline colours | Accepted | D-8, limit 10 |
| E16 | Import-order case satisfied by a comment | Accepted | D-8, spec 1 |
| E17 | One map of custom properties ignores duplicates | Accepted (= A5) | D-10 step 3 |

## Structure

| # | Finding | Verdict | Where applied |
|---|---|---|---|
| S1 | `evidence.md` missing from spec 1's lists | Accepted (= A12) | SPEC Always, spec 1 Code Map |
| S2 | `leave-out.txt` missing; two file lists drift | Accepted | SPEC Always (SPEC's list governs), D-15 |
| S3 | Specs 4–6 depend on spec 3's rules and lack the trace | Accepted | SPEC "Conversion specs (3 to 6)"; rules written into specs 4–6; trace added to their context |
| S4 | Unused tokens' values never checked | Accepted | spec 1 (names and values in the test); trace |
| S5 | 883 against 878 | Accepted | D limits 7, SPEC Why |
| S6 | Two expected Settings backdrop values | Accepted | D-12, spec 6 |
| S7 | Spec 6 unsure whether the dialog needs a key | Accepted | spec 6 |
| S8 | Shadow counts written three ways; signin's shadow missing | Accepted | specs 3, 4, 6 |
| S9 | No planted breakage in spec 6 | Accepted | spec 6 matrix |
| S10 | Trace lacks the house sections; spec 2 lacks a deferred line | Accepted | acceptance-trace sections; spec 2 task 4 |
| S11 | Memlog "(decision)" lines read as ruled | Accepted | memlog note (append-only: clarified, not edited) |
| S12 | `review-spec.md` listed but absent | Accepted | this file |
| S13 | Deferred item cited at two line numbers | Accepted | D-11 |
| S14 | Supporting criteria disagree between trace and headers | Accepted | spec headers 3–7; trace criterion 2 gains D-6 |
| S15 | Spec 7 needs a removed worktree and a sample element | Accepted | spec 7 |
| S16 | Status stated three times | Accepted | SPEC body |
| S17 | Keep token-map section 5 and the at-a-glance table | No change (agrees with the draft) | — |
