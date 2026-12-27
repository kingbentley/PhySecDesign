# Story 1.21: acceptance trace

The criteria are story 1.21 of epics draft 0.7 (`epics.md` 867–903), numbered here in their order; the story's wording governs. Each maps to a capability of `SPEC.md`, the build spec that owns it (others may contribute) and its proof.

| # | Criterion (short) | CAP | Owner | Contributes | Proof |
|---|---|---|---|---|---|
| 1 | `components.css` defines the `ui-` classes (buttons six ways, fields, chips, panels, notices, alerts, dialogs with backdrop) from tokens, no size beyond the dialog's padding and gap; imported right after the token file | 1 | 1 | 5–8 (each class used) | the file equals `class-map.md` section 1; the import-order case (D-13); `npm test` |
| 2 | All focus styling moves to that file, on classes only (2 px ring, 4 px target, none after a click); the one listed exception | 1 | 8 (the ratchet ends) | 1 (classes), 5–8 (each file's rules removed) | the style test's focus case with an empty list (D-13); forced `:focus` and `:focus-visible` comparison (D-12) |
| 3 | `src/ui/` holds `Field`, `ModalDialog`, `PanelDialog`, `Message`, `CardPage`, the two hooks and `copyText`, each replacing repeated code, with only the options used | 2 | 4 | 3 | the files; `shared-components.md`; `evidence.md`'s list of copies converted and kept; review |
| 4 | Shared parts carry generic mechanics only; the page owns every business rule | 2 | 3 | 4 | the boundary test (D-14); the review question (CA-66) |
| 5 | Shared parts hold no business or page data; neither dialog closes itself; `PanelDialog` asks the page on Escape, `ModalDialog` ignores it; focus on close stays with each page | 2 | 4 | 3 | the boundary test; D-16's Escape and focus-on-close tests; review |
| 6 | A part is shared only where several screens repeat it, with only the options they use | 2 | 3 | 1 (classes), 4 | `class-map.md` section 2 counts; `shared-components.md` names each option's use; review |
| 7 | Every button, field, chip, panel, notice, alert and dialog of stories 1.2–1.15 and the account menu uses its shared class and component; screens keep only size, placement, layout and the two colours; no class removed or renamed | 1 | 8 | 3–7 | `class-map.md` sections 3–4 followed; the DOM comparison (class lists gain only `ui-` tokens); the helper (criterion 11); D-3, D-7, D-10's listed exceptions |
| 8 | `site-studio/AGENTS.md` states rule 17 | 5 | 1 | — | the section of D-18 |
| 9 | The style test fails on an outline in a `:focus` or `:focus-visible` rule outside `components.css`, apart from the prototype list and the exception | 4 | 1 | 5–8 (list shrinks) | planted rules fail, file and line named (spec 1) |
| 10 | The `src/ui/` test fails on a foreign import, a network or storage call, a module-level mutable binding, or an unlisted state hook | 4 | 1 | 3, 4 (pass on real files) | planted files fail (spec 1); passes on spec 4's tree |
| 11 | A browser helper fails when a visible button, text field, select or dialog lacks its class; each converted screen's tests call it in desktop Chromium | 4 | 9 | 1 (helper), 5–8 (calls) | a planted missing class fails (spec 1); the call list in spec 9 |
| 12 | Inside the dialogs, only the listed differences (one list, one trap, one timing per shell); only the invite panel's trap changes what a user can do | 2, 3 | 4 | — | D-11's list in `shared-components.md`; D-16's tests; the invite panel's outside-focus test passes before and after (D-21: the change is not observable at `8edcf38`) |
| 13 | Every element with a focus ring for keyboard users still shows it at the same offset, and hides it after a mouse click | 3 | 9 | 5–8 | forced-state comparison, zero differences (D-12); D-8's three listed |
| 14 | No status chip component; chips get `ui-chip` and keep their colours | 1 | 8 | 5, 6, 7 | no chip component in `src/ui/`; `class-map.md` rows for the four chips |
| 15 | The prototype's `.button`, `.primary`, `.secondary`, `.danger`, `.field-hint`, its focus rule and screens untouched | 1 | 9 | all (Never) | the story's diff touches no prototype file (`git diff --stat` in `evidence.md`) |
| 16 | Nothing changes in appearance or behaviour apart from the approved exception; sizes stay on each screen's class | 3 | 9 | 2–8 | criteria 18–20 together |
| 17 | The list of states captured per screen, at 1280 and 390 px, in desktop Chromium | 6 | 2 | 9 | `brownfield.md` section 7 (47 states) and `evidence.md`, with the coverage script's list of elements no state shows |
| 18 | A DOM and accessibility-tree comparison of each state: same elements, roles, names and ARIA attributes, apart from added `ui-` classes | 3, 6 | 9 | 2 (tools, base), 3–8 (per spec) | `compare-dom.mjs` zero differences (D-12) |
| 19 | A computed-style comparison of every element in each state, with pseudo-elements and `::backdrop`, hover, focus-visible, disabled, busy and invalid forced, with no difference | 3, 6 | 9 | 2, 3–8 | `compare-computed.mjs` zero differences on plain and forced files (D-12) |
| 20 | The existing browser tests pass with assertions unchanged; tests added for the four dialogs' trap, Escape and focus on close where missing; a test of the invite panel bringing back focus | 3, 6 | 4 | 1 (backdrop module), 5–8 | targeted browser files in both projects per spec; the whole suite in CI on the pull request (Kevin's standing rule, 2026-11-29) |
| 21 | The size of the built CSS and JavaScript before and after, raw and compressed | 6 | 9 | 2 (base sizes) | `evidence.md` (D-12 step 6) |

The deferred items taken (`deferred-intake.md`) are CAP-7, owned by the specs named there.
