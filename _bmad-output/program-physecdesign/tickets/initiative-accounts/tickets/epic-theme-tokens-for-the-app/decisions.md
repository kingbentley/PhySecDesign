# Story 1.20: decisions (ruled and frozen 2026-12-11)

**Decided (2026-12-11).** Every item is ruled as its option (a), as recommended. D-2 is Kevin's own ruling: asked through the orchestrator "Keep the three missed colours exactly as they look now, as three extra tokens?", he answered "Yes, keep all three" on 2026-12-11. The other seventeen (D-1, D-3 to D-18) are "Claude, accepted on Kevin's instruction, 2026-12-11": the orchestrator's rulings, not Kevin's item by item, and Kevin may overrule any. The eleven limits at the end are accepted with the rulings. The spec was frozen on these rulings on 2026-12-11. Rejected options are kept for the record. "Whose" says who rules: **Kevin's** for anything a person using the app would see differently, visible wording, product, security and access; the orchestrator's (recorded as "Claude, accepted on Kevin's instruction, ‹date›") for the rest. Kevin already ruled CA-59 to CA-61 (sprint change proposal on theme tokens, 2026-12-10); where an option would reopen one of them, the item says so and that option is Kevin's. Earlier stories' decisions are "story 1.n's D-n"; a bare "D-n" is this story's. Code references are to `site-studio/` at `1b92e24` (`develop`, story 1.15 merged), read on 2026-12-11 (`brownfield.md`). This story touches no secret, access rule, route or gate.

Sources: `epics.md` "### Story 1.20" (837–865), standing rules 5, 15, 16 and 17 (141–157), the definition of done (159–161), CA-59 to CA-61 (5268–5269, 49) and story 1.21 (867–905) with CA-62 to CA-66; the proposal `sprint-change-proposal-2026-12-10-theme-tokens.md` sections 2, 3.3, 5.3–5.5 and its PR 28 rounds; architecture K25 (623) and section 10's rule (526); UX section 10 (414–428).

## All decisions at a glance

| D | Question | Ruled (option (a)) | Whose | Touches |
|---|---|---|---|---|
| D-1 | The token set and its names | The proposal's names and values verbatim (section 5.3), plus D-2's three, on `:root, ::backdrop`, in the order of `token-map.md` section 1 | Orchestrator ((b) renames tokens Kevin approved: Kevin's) | criteria 1, 10, 11; CA-59 |
| D-2 | Three values Epic 1 uses that CA-59's list lacks (Settings dialog's backdrop and shadow, the account menu's hover) | (a) Each its own token with its exact value: 38 colours, 5 shadows | **Kevin's** (Kevin, 2026-12-11, (a)) | criteria 2, 10; CA-59, CA-60 |
| D-3 | A value used in several roles (white button text, teal outline) | (a) One token per value, as CA-59 lists; no role aliases | Orchestrator ((b) reopens CA-59: Kevin's) | criterion 2; CA-59 |
| D-4 | Which radius, type size, target, focus and layer values take which token | (a) The rules and table of `token-map.md` section 5 | Orchestrator | criterion 2; rule 16 |
| D-5 | 16 px text, including form fields | (a) Stays literal; `--text-field` unused in Epic 1 | Orchestrator | criterion 2; UX 10 |
| D-6 | The prototype's five variables | (a) Moved into the token file; `--teal`, `--deep`, `--line`, `--mint` alias role tokens, `--muted` keeps its value; the account menu's uses become role tokens | Orchestrator | criterion 3 |
| D-7 | Where the token file is imported | (a) `main.jsx` second import, the harness before `styles.css`; a test case checks the order | Orchestrator | criterion 1 |
| D-8 | What the style test refuses, and how it reads CSS | (a) Colour literals (all colour functions, named and system colours), fallbacks in `var()`, undefined tokens, shadows not from a token, literal layers above 9; values only | Orchestrator | criteria 5, 7; rule 16 |
| D-9 | The ratchet | (a) Exact counts; Epic 1 files listed with their counts until converted, then removed | Orchestrator | criterion 6; CA-61 |
| D-10 | The static equivalence check | (a) A Node script over two production builds, normalised to ordered declarations, every `var()` resolved, colours canonical; no new dependency | Orchestrator | criteria 10, 12; CA-60 |
| D-11 | The computed-style comparison | (a) A capture spec in desktop Chromium over 28 states at 1280 and 390 px, all computed properties of every element and its pseudo-elements, a control run first | Orchestrator | criterion 13; CA-60 |
| D-12 | The backdrops in both browser projects | (a) Existing tests assert exact colours of the dialog element and its `::backdrop`; the Settings dialog's `::backdrop` too | Orchestrator | criterion 8 |
| D-13 | How the conversion is edited | (a) A per-file script driven by `token-map.md`, editing declaration values only, each file diff-read; a stated exception to the house "no bulk search-and-replace" rule | Orchestrator (Kevin's if that rule is his) | criterion 2 |
| D-14 | Rule 16 in `site-studio/AGENTS.md` | (a) A short "Styles" section, as drafted below | Orchestrator | criterion 4 |
| D-15 | Where the checking tools and evidence live | (a) Kept in `site-studio/qa/style-equivalence/` and one browser file skipped unless asked; evidence in `evidence.md` here and the pull request | Orchestrator | criteria 12–14; story 1.21 |
| D-16 | The build split | (a) Seven specs in order: foundation, capture tools, four conversions, evidence | Orchestrator | all |
| D-17 | Hand-offs | (a) Dated lines at the freeze for stories 1.21, 3.3, 3.4 | Orchestrator | — |
| D-18 | Custom properties outside the token file | (a) Refused now; story 1.21 extends the allow-list if it needs | Orchestrator | rule 16; story 1.21 |

Kevin's: D-2 (Kevin, 2026-12-11, (a)). The orchestrator's: seventeen (D-1, D-3 to D-18), each ruled (a), Claude, accepted on Kevin's instruction, 2026-12-11.

## Decisions

1. **D-1 The token set and its names** (Orchestrator for (a); (b) renames tokens approved with CA-59 and is Kevin's; criteria 1, 10, 11; CA-59).
   - (a) **Ruled.** `site-studio/src/theme/tokens.css`, exactly as `token-map.md` section 1: the proposal's 36 colour, 4 shadow, 6 radius, 7 type-size, 3 focus, 3 target and 6 layer tokens with the proposal's names and values, plus D-2's two colours and one shadow, then the five prototype variables (D-6). One rule, `:root, ::backdrop`. Grouped by kind with one comment per group; no other rule, no `@import`. No spacing, weight or line-height token (CA-59).
     - Pros: the names Kevin approved; every value appears in the app today, so criterion 10 holds by construction; one file to read.
     - Cons: names such as `--color-danger-text-alt` describe a near-duplicate, not a role, until story 3.4 merges them. One selector list means a browser that cannot parse `::backdrop` drops every token; the app already needs native `<dialog>` with `showModal()`, and every browser with it parses `::backdrop`, so this is no floor change (review A6, rejected as a change, recorded here).
   - (b) Rename for a cleaner scale (for example numbered greys). Cons: departs from the approved names; scale names invite use by value, which rule 16 forbids.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

2. **D-2 Three values Epic 1 uses that CA-59's list lacks** (**Kevin's**: options (b) and (c) change what people see; criteria 2, 10; CA-59, CA-60).
   - What: CA-59 counted the 12 Epic 1 stylesheets before story 1.15. Story 1.15's Settings page added a dialog whose backdrop is `#17312665` (a dim green-black at 40 %; My account's and the invite panel's backdrop is `#17231f66`, nearly the same) and whose shadow is `0 24px 80px #102f2438` (larger and darker than the other dialogs'). Separately, the account menu's hover background has always used the prototype's variable `--mint` (`#e5f3ef`), which no Epic 1 token holds (the nearest is `#eaf6f1`).
   - (a) **Ruled.** Each becomes its own token with its exact value: `--color-backdrop-alt`, `--shadow-dialog-alt`, `--color-accent-tint` (and `--mint` aliases it, D-6). 38 colour tokens and 5 shadows instead of 36 and 4.
     - Pros: nothing changes on screen; the static check passes exactly; follows CA-59's own rule ("every distinct colour of the Epic 1 stylesheets, near-duplicates kept apart").
     - Cons: three more near-duplicates for story 3.4 to merge; the counts in CA-59's text become stale (the epics are not edited by this spec).
   - (b) Merge into the nearest existing token now: the Settings backdrop and shadow take `--color-backdrop` and `--shadow-dialog`, the account menu's hover takes `--color-accent-soft`. Cost: three small visible changes (the Settings dialog's dimming and shadow, the account menu's hover shade); the static check must list them as the only allowed differences; mixes a deliberate change into a no-change story, which CA-60 and the proposal's section 5.1 argued against.
   - (c) (a) for the two Settings values, (b) for the account menu's hover. Cost: one visible change.
   - Cost of (a), as put to Kevin: three more tokens than the proposal listed; no visible change.
   - Building (b) or (c) is not specified: the static check has no allowed-difference input and specs 3, 6 and 7 expect zero. A ruling of (b) or (c) reopens this spec before the freeze, to add an allowed-difference list to the check and the steps to specs 1, 3, 6 and 7 (review A11).
   - **Ruling:** Kevin, 2026-12-11: (a) ("Yes, keep all three").

3. **D-3 A value used in several roles** (Orchestrator for (a); (b) reopens CA-59 and is Kevin's; criterion 2).
   - What: `#ffffff` is 45 backgrounds and 10 button text colours; `#007e73` is focus ring, border, background, text and `accent-color` (`brownfield.md` section 5).
   - (a) **Ruled.** One token per value, as CA-59 lists: white button text takes `--color-surface`, every teal takes `--color-accent`. Pros: the approved set; mechanical and exact. Cons: a later change to `--color-surface` (a dark theme) would change button text too; story 3.4 or a theme story adds role aliases when it needs them.
   - (b) Add alias tokens for the second roles (`--color-on-accent: var(--color-surface)`, `--color-on-danger`, `--color-accent-control`…), still exact. Pros: ready for theming. Cons: more tokens than CA-59 names; roles chosen now with no theme planned.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

4. **D-4 Which radius, type size, target, focus and layer values take which token** (Orchestrator; criterion 2; rule 16 "the token whose role fits the use").
   - (a) **Ruled.** `token-map.md` section 5, one row per declaration (340), produced by these rules:
     - Radii: by value; the radius tokens are a scale.
     - Type: 12, 13 and 14 px take `--text-xs`, `--text-sm`, `--text-base` (UX section 10's desktop sizes, which every Epic 1 screen is); 18, 22 and 28 px take `--text-h3`, `--text-h2`, `--text-h1` only on a selector that is always a heading of that level (10 rows; `.two-step-heading` is rendered at levels 1 to 4 and stays literal); the brand lines at 22 px and every other size stay literal, as criterion 2 says for 15, 17, 20, 21, 24 and 26 px. 19 px (Settings' dialog heading, new in story 1.15) is in the same position: literal.
     - Focus: every non-`none` outline is in a `:focus-visible` rule and takes `--focus-ring`; offsets 2 and 4 px take `--focus-offset` and `--focus-offset-wide`; the sign-out warning heading's 3 px stays (story 1.21's listed exception).
     - Targets: `min-height:32px` outside narrow-screen queries (account menu, reset notice, project links) takes `--target-desktop`, UX section 10's desktop minimum; `min-height:44px` inside a `max-width` query (the touch size the narrow layouts give controls on a phone) takes `--target-field`; 44 px heights on desktop layouts (sign-in's link button, two-step and invite buttons, fields) and 24 px chips and checkboxes stay literal: no token names "a 44 px desktop control" or "a chip", and the proposal says a 44 px desktop height does not take `--target-field`.
     - Layers: the six `z-index` values take their six tokens.
     - Pros: every choice is written down, so a builder on another model makes none; story 3.4 can change a token knowing exactly what moves.
     - Cons: 12, 13 and 14 px map by the UX size they are, so chips, table headers and button labels share `--text-sm` or `--text-base` with body text: story 3.4 changing either moves them all (review A9). `--target-field`'s use on narrow desktop layouts stretches "the field shell's target"; if story 5.1 later raises it, those narrow controls follow (arguably wanted: both are touch targets).
   - (b) As (a), but 44 px stays literal everywhere (no use of `--target-field` in Epic 1). Pros: `--target-field` stays the field shell's alone. Cons: 13 more literals that are touch targets.
   - (c) Every 44 px takes `--target-field`. Cons: the proposal's role rule rejects it.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

5. **D-5 16 px text, including form fields** (Orchestrator; criterion 2; UX section 10).
   - What: 25 declarations: inputs (the 16 px that stops iPhone Safari zooming a focused field, asserted by 13 browser assertions), buttons, links, small headings. `--text-field` is UX section 10's field-shell body size.
   - (a) **Ruled.** All stay literal; `--text-field` has no Epic 1 use. Pros: the proposal's own example ("16 px desktop text does not take `--text-field`"); no token couples a desktop input's no-zoom size to the field shell's body text. Cons: 25 literals rule 16 cannot steer; story 3.4 or 1.21 may add a role token for control text.
   - (b) A new token `--text-control: 16px` for form controls only. Cons: a token CA-59 does not list (Kevin's then); a role ruling ahead of story 1.21's sizes question.
   - (c) Form inputs take `--text-field`. Cons: couples unrelated roles.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

6. **D-6 The prototype's five variables** (Orchestrator; criterion 3).
   - (a) **Ruled.** The five declarations leave `styles.css`'s `:root` (line 2; the rest of that rule stays) and enter the token file: `--teal: var(--color-accent)`, `--deep: var(--color-accent-hover)`, `--line: var(--color-border-subtle)`, `--mint: var(--color-accent-tint)` (D-2 (a); under (b) or (c) `--mint: #e5f3ef`), `--muted: #71807d` (its own value, the prototype's, for story 3.4). The account menu's 14 uses of `--teal`, `--line` and `--mint` become the role tokens (`token-map.md` section 4), so no converted stylesheet uses a prototype variable. Prototype stylesheets keep `var(--teal)` and the rest, including their dead fallbacks, until each is converted.
     - Departs from the proposal's section 5.3, which kept `--mint` as its own value: here it aliases `--color-accent-tint` (same value), under D-2 (a) only (review A15).
     - Pros: criterion 3's "present values" hold (each resolves as before; the static check's second part shows it); one place.
     - Cons: aliases make the prototype follow the tokens when story 3.4 changes them (intended).
   - (b) Keep the five as literals in the token file. Cons: `--teal` and `--color-accent` could drift apart.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

7. **D-7 Where the token file is imported** (Orchestrator; criterion 1).
   - (a) **Ruled.** `src/main.jsx`: `import "./theme/tokens.css";` as the second import, right after `./admin/invitationAddress.js` (which must stay first), with a one-line comment; `qa/pdf-import-harness.jsx`: `import '../src/theme/tokens.css';` on the line before `import '../src/styles.css';`. The style test (D-8) gains a case: every file under `src/` and `qa/` (not `qa/backups/`) that imports `styles.css` imports `theme/tokens.css` on an earlier line. Pros: the token rule comes first in `index-*.css`, which every page loads before its lazy chunks; the harness keeps `--teal` (proposal section 5.3); the import case keeps a future entry from forgetting. Cons: none found; custom properties resolve after the cascade, so position inside the file does not matter for the values.
   - (b) An `@import` of `tokens.css` at the top of `styles.css`. Cons: a second `@import` beside the font's; ties the tokens to a prototype file.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

8. **D-8 What the style test refuses, and how it reads CSS** (Orchestrator; criteria 5, 7; rule 16; CA-61).
   - (a) **Ruled.** `site-studio/tests/style-tokens.test.mjs`, run by `npm test` (so by CI's unit job; no new dependency, no CI change). It reads every `.css` file under `src/` (recursively), removes comments, and reads declaration values only: selectors, at-rule preludes, quoted strings and `url(…)` are skipped, so `#id` selectors and `url(#marker)` are not colours. Outside `src/theme/tokens.css` a file fails on:
     1. a colour literal: hex of 3, 4, 6 or 8 digits; `rgb()`, `rgba()`, `hsl()`, `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`, `color-mix()`; a CSS named colour (the 148 keywords) or system colour (`Canvas`, `CanvasText`, `LinkText`, `VisitedText`, `ActiveText`, `ButtonFace`, `ButtonText`, `ButtonBorder`, `Field`, `FieldText`, `Highlight`, `HighlightText`, `SelectedItem`, `SelectedItemText`, `Mark`, `MarkText`, `GrayText`, `AccentColor`, `AccentColorText`), matched as a whole identifier so `white-space` is not `white`; `transparent`, `currentColor`, `inherit`, `initial`, `unset`, `revert` pass;
     2. any `var(--name, …)` with a fallback, whatever the fallback;
     3. a `var(--name)` whose name the token file does not define (with or without a fallback);
     4. a custom-property declaration (`--x: …`) anywhere but the token file (D-18);
     5. a `box-shadow` or `text-shadow` value other than `none`, `inherit`, or one or more `var(--shadow-…)` separated by commas (rule 16: every shadow from a token);
     6. a `z-index` literal above 9 (rule 16: layers from tokens; small local stacking such as `z-index:1` stays allowed).
     Reading rules (review E3, E4, E13 to E16): one single-pass tokenizer reads comments, strings and `url()` in the order they appear and replaces each comment with the same number of newlines, so line numbers hold and an apostrophe in a comment (`signin.css` 34–37) is not a string; named colours are matched with `(?<![\w-])name(?![\w-])` after every `var(…)` name is removed, so `var(--teal)` is not the colour `teal`; paths are compared with `/` separators on every platform (`rel.split(path.sep).join('/')`); the token file's selector is compared with whitespace removed. Keywords, colour functions and hex are matched without regard to case (`White`, `#FFF`, `RGB(`). A `url(data:…)` value is not skipped: a colour in it (`%23fff`, `fill='red'`) counts as kind 1 (review A19). Further refusals: `drop-shadow(` inside `filter` and the `-webkit-`/`-moz-` shadow properties are judged as kind 5; `@property` outside the token file as kind 4; a `z-index` value that is neither a plain number of at most 9 nor a lone `var(--layer-…)` as kind 6; the deprecated system colours (`ActiveBorder`, `ButtonHighlight`, `ButtonShadow`, `Menu`, `MenuText`, `ThreeDFace`, `Window`, `WindowFrame`, `WindowText` and the rest of CSS Color 4's list) as kind 1. The import-order case matches only real import statements (`^\s*import\s+['"][^'"]*theme/tokens\.css['"]`) in `.js`, `.jsx`, `.mjs`, `.ts` and `.tsx` files, so a comment cannot satisfy it. Colours in new JavaScript inline styles are not seen by the test (limit 10).
     Listed files (D-9) are judged by count for kinds 1 and 2 only, and are exempt from 4 to 6 until converted; kind 3 applies to every file. The token file itself must define every token `token-map.md` section 1 lists, no spacing token (no name containing `space`, `gap` or `padding`; criterion 11), and only custom properties on `:root, ::backdrop`. The test prints, on failure, the file, line and the offending text (no secret is involved). The case of D-7 (import order) is in the same file. Story 1.21 adds its focus-outline case here (CA-66).
     - Pros: enforces every part of rule 16 that can be checked by machine (colours, shadows, layers); fast; one file.
     - Cons: radii and type sizes cannot be checked by role; a reviewer still asks the rule 16 question for them.
   - (b) Only what the criteria name (kinds 1 to 3). Cons: rule 16's shadows and layers unguarded.
   - (c) Stylelint. Cons: a new dependency; CA-61 ruled it out.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).
   - **Addendum (2026-12-11, after build 1's review, row 11):** kind 7 added: a stylesheet that is neither listed (D-9) nor `src/theme/tokens.css` fails on `var(--teal)`, `var(--deep)`, `var(--mint)`, `var(--line)` or `var(--muted)`, naming file, line and text, so a converted file cannot keep a prototype variable; listed files stay exempt. Claude (the orchestrator), accepted on Kevin's instruction, 2026-12-11.
   - **Addendum (2026-12-12, pull request 31 round 1, CodeRabbit's finding on `style-tokens.test.mjs` 451):** D-18 (a) governs over this item's (a) for custom properties: no stylesheet outside `src/theme/tokens.css` may declare a custom property or `@property`, listed prototype files included, so kind 4 applies to listed files too. Listed files stay judged by count for kinds 1 and 2 and exempt from kinds 5, 6 and 7. No stylesheet under `src/` other than the token file declared a custom property on 2026-12-12, so no file and no `LISTED` count changes. The reader test that asserted the exemption now asserts the refusal. Claude, accepted on Kevin's instruction, 2026-12-12.

9. **D-9 The ratchet** (Orchestrator; criterion 6; CA-61 "counts may only fall").
   - (a) **Ruled.** The test holds a list `{ file, count }`. A listed file fails if its count (kinds 1 and 2 of D-8) differs from the recorded number: above, "more colour literals than recorded"; below, "fewer than recorded: lower the recorded count in this list" so a reduction is locked in and cannot rise again. A listed file that no longer exists fails ("remove it from the list"). Spec 1 lists the 16 prototype files (with `styles.css` at 312) and the 13 Epic 1 files at their current counts; each conversion spec removes the files it converts; after spec 6 only the 16 prototype files remain. Pros: every spec leaves `npm test` green; a true ratchet. Cons: a later story that removes literals must edit the list (one line).
   - (b) Fail only above the count (criterion's minimum). Cons: a fall can silently rise back to the old count.
   - (c) List only the prototype files from the start and convert all Epic 1 files in one spec. Cons: one very large build spec.
   - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

10. **D-10 The static equivalence check** (Orchestrator; criteria 10, 12; CA-60).
    - (a) **Ruled.** `site-studio/qa/style-equivalence/static-check.mjs`, run with Node, no dependency beyond Node's own modules: `node qa/style-equivalence/static-check.mjs --before <dir> --after <dir>`, each a `dist/client/assets` folder of a production build (`npm run build`). "Before" is a build of the base commit (`1b92e24` unless the orchestrator names another) made in a temporary git worktree outside the repository with its own `npm ci`; "after" is the build of the tree under test.
      1. Pair the CSS files by name before the hash, taken with `^(.*)-[A-Za-z0-9_-]{8}\.css$` because a hash may hold `-` (`SetupPage-BZQ-0Qqv.css`); two files with one name in a build is an error; the two sets of names must be equal.
      2. Parse each file with a single-pass tokenizer (comments, strings and `url()` read as they appear, so `@import"…;…"` and Leaflet's `filter:progid:…` and `behavior:url(#default#VML)` stay whole; nested at-rules: `@media`, `@supports`, `@layer`, `@container`; `@keyframes` and `@font-face` blocks kept as units; `@import` as a statement).
      3. Collect every custom-property declaration in the build (all files) into one map; a name declared twice with different normalised values is an error naming both places; resolve every `var(--x[, fallback])` in every value recursively with that build's own map (a fallback used only if the name is undefined; an undefined name with no fallback is an error); report a cycle as an error.
      4. Set aside every custom-property declaration and drop rules left empty.
      5. Normalise each remaining value: colours to `rgba(r,g,b,a)` with `a` as `round(a×255)`, so `#fff`, `#ffffff`, `white`, `#ffffffff` and `rgba(255,255,255,1)` are equal; lower-case hex; numbers without a leading zero or trailing zeros (`0.6` = `.6`); single spaces; no spaces around `,`, `(` and `)`; `!important` kept.
      6. Emit `@import` and `@charset` statements as entries with their position, and fail if one is not before every rule of its file (review A4). Expand each rule into one entry per selector and per declaration, in order: `(file, at-rule path, selector, property, value)`. Compare the two sequences exactly. This tolerates the minifier merging adjacent rules differently in the two builds (`a{x}b{x}` and `a,b{x}` give the same sequence) and still sees any change of value, order or selector.
      7. Separately, check that `--teal`, `--deep`, `--mint`, `--line` and `--muted` resolve to the same normalised value in both builds.
      Before use, the check is shown on the base against itself (0 differences) and failing on planted cases: a changed selector, two declarations swapped, a declaration deleted inside an `@media` block, a changed `@media` condition, an undefined `var()`, a duplicate custom property with another value, and an `@import` moved after a rule (review A5).
      8. Print a summary (files, entries compared, differences) and every difference with its context; exit non-zero on any difference. Also print the raw and gzip size of each CSS file in both builds and their totals (criterion 14; gzip at level 9 with `node:zlib`, and brotli at its default quality, labelled).
      - Pros: exact; catches every wrong token and every typo; fast; runnable by each conversion spec against the same base.
      - Cons: a hand-written parser; it cannot see cascade order between files at runtime or the `::backdrop` inheritance question (D-11, D-12 cover those).
    - (b) Compare builds made with CSS minification off (a second Vite config). Pros: no merge noise. Cons: compares something other than what ships; (a)'s expansion already removes merge noise.
    - (c) Use `postcss`, present in `node_modules` only as Vite's dependency. Cons: an undeclared dependency; a version change could break the check.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

11. **D-11 The computed-style comparison** (Orchestrator; criterion 13; CA-60).
    - (a) **Ruled.** A Playwright file `browser-tests/style-capture.spec.mjs`, skipped unless the environment variable `STYLE_CAPTURE_OUT` names an output folder, run in the `chromium` project only (`npx playwright test --config browser-tests/playwright.config.mjs --project chromium style-capture.spec.mjs` after `npm run build`), and a comparer `qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir>`.
      - States (each at a 1280 × 800 and then a 390 × 844 viewport, the second reached by `page.setViewportSize` on the same page, in a fixed order, so one-shot states such as set-up are reached once; desktop Chromium; story 1.21's list is a superset; the two-step offer dialog and the second-step sign-in page added by review A14): set-up page before set-up; sign-in page; sign-in page with a refusal shown; projects list (administrator, with projects); create project form open; project page (the Epic 1 frame); the prototype workspace at a project's address (exercises the moved variables); account menu open; pending-changes notice; sign-out warning; My account open; two-step set-up in My account; the two-step-required dialog; the session-ended dialog; reset notice; Administration Users; a user's detail with its reset-link panel; invite panel open; Administration Projects; a project's members; Settings; Settings' Remove key dialog open; Activity; invitation page; reset-password page; administrator recovery page; the two-step offer dialog after a sign-in; the second-step sign-in page. Each reached the way the existing browser file for that screen reaches it (`brownfield.md` section 7 and the browser files named in spec 2), with fixed names, emails and project names written in the capture file, never generated, so both runs show the same text.
      - For each state: every element in document order (path of tag names and child indexes), `getComputedStyle` for every property of the element and of `::before`, `::after`, `::placeholder` (inputs), `::marker` (list items) and `::backdrop` (dialogs open as modals); stored as JSON per state.
      - Custom properties (names starting `--`) are not compared per element: the token file adds about 68 to every element's computed style. The five prototype variables are compared once, on `html` (review E2).
      - Repeatability (review E6, E7): requests to other hosts (Google Fonts, map tiles) are answered empty by `page.route` in every run; `page.emulateMedia({ reducedMotion: 'reduce' })`; collection waits until `document.getAnimations()` is empty and the DOM has not changed for 500 ms. A colour, border, outline, shadow, radius or font property may never enter the left-out list; if one varies in the control, the state is fixed or reported, not excused.
      - Hover and focus (review E12): in the account menu state the first item is hovered (the `--color-accent-tint` hover, D-2), and in each state one control is focused with Tab (a `:focus-visible` ring), so the converted hover colour and `--focus-ring` are seen at runtime.
      - Size-derived properties whose value depends on text or the viewport (`width`, `height`, `inline-size`, `block-size`, `transform-origin`, `perspective-origin`) are left out; the static check covers their declarations exactly. Any other property that differs between two captures of the same build (the control run) is added to the left-out list for that state, element path and property only, with the reason, in `evidence.md`. Never left out (if one varies, Ask First): `color`, `background-color`, every `border-*-color`, every `outline-*`, `box-shadow`, every `border-*-radius`, `font-size`, `z-index`, `opacity`, `accent-color`, `min-height` (review A2). The `.leaflet-container` subtree of the workspace state is not captured (its look comes from `MapCanvas.jsx` and `leaflet.css`, which do not change); the mouse is parked at (0, 0) except where a state hovers; the Activity state is captured before any action that adds rows.
      - Order: spec 2 captures the base twice (control: zero differences required with the left-out list) and keeps the base capture; spec 7 captures the finished story and compares. Pass: same states, same elements, no difference in any compared property, every same-origin `/assets/*.css` request answered 200 or 304 during capture (a failed load fails the capture at once, naming the file, so a slow machine's `net::ERR_*` cannot pass for a style difference; deferred I1: DW 374, 680).
      - Pros: sees the cascade, the import order and `::backdrop`; exact; reusable by story 1.21, which extends the state list.
      - Cons: about half a day; one browser file that is skipped in every normal run; a state the capture cannot reach is reported and covered by the static check only.
    - (b) A one-off script outside the repository, deleted after the story. Cons: story 1.21 rebuilds it.
    - (c) Screenshots. Cons: CA-60 ruled them out.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

12. **D-12 The backdrops in both browser projects** (Orchestrator; criterion 8).
    - (a) **Ruled.** Permanent assertions, run in `chromium` and `webkit-iphone`:
      - `session-in-place.spec.mjs` `expectNothingBehind` and `account.spec.mjs` (171): the session-ended dialog's element background is exactly `rgb(238, 243, 241)` (`#eef3f1`) instead of "any opaque colour", and its `::backdrop` (read with `getComputedStyle(dialog, "::backdrop").backgroundColor`) is the same.
      - `two-step-required.spec.mjs`: the same two assertions for the two-step-required dialog.
      - `settings.spec.mjs`: with Remove key's dialog open, its `::backdrop` is the computed form of `#17312665`, expected `rgba(23, 49, 38, 0.396)` (0x65/255; the build session records the exact string Chromium and WebKit report, which may round the alpha, and asserts it).
      - Expected strings are worked out from the values, not read from a build: `#eef3f1` is `rgb(238, 243, 241)`; `#17312665` is `rgba(23, 49, 38, 0.396)` (alpha 101/255) in Chromium, and the build session records WebKit's form. A `::backdrop` read counts only if it differs from the dialog element's own computed style in a property where they must differ (for Settings, `background-color`; for the two opaque dialogs, `padding-top`, 64 px on the element); a read equal to the element's is treated like an empty answer (review E10, E11).
      - If WebKit cannot read a `::backdrop` (empty, or equal to the element's own style): for the two opaque full-screen dialogs the element's own colour is asserted (the `::backdrop` is hidden behind it); for the Settings dialog, whose translucent `::backdrop` is the visible one, (a) records "Settings `::backdrop` not verified in WebKit" as a limit, and Chromium keeps the assertion (review A7).
      - Option (a′), not recommended: in WebKit, sample a pixel outside the Settings dialog from a screenshot and compare it with the base build's pixel. Cons: depends on what is beneath, and on font rendering near the sample.
      - Pros: criterion 8 checked on every push in both projects; the third backdrop, also token-coloured, is covered. Cons: an exact colour assertion fails when story 3.4 changes `--color-backdrop-solid` (intended: that story updates it).
    - (b) Only the one-off computed-style run in Chromium. Cons: criterion 8 names WebKit iPhone.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

13. **D-13 How the conversion is edited** (Orchestrator; if the house rule below was Kevin's instruction, Kevin's; criterion 2).
    - What: every spec since story 1.5 carries "Never edit files by bulk search-and-replace". Its origin is not recorded in the spec folders read. The conversion changes 451 colour literals (45 of them inside focus outlines and 7 inside shadows, replaced with their whole value), 14 `var()` uses and 205 other values in 13 files: about 670 edits whose rules sit one per line.
    - (a) **Ruled.** Each conversion spec writes the replacements for its files with a small throwaway script (not committed) that reads `token-map.md`'s rows for those files and edits declaration values only, never selectors, comments or at-rule preludes; colours by value from section 2, shadows whole from section 3. The stylesheets write white as `#fff` (all 55 uses) while the map lists `#ffffff`: the script expands 3- and 4-digit hex to 6 and 8 digits, lower case, before looking a value up, and each file's replacement count per value must equal the map's uses for that file (review E5). The builder then reads the whole diff of each file, line by line, against the map, and runs the static check, which fails on any wrong value. Stated in each conversion spec as the one exception to the house rule, limited to that spec's files.
      - Pros: exact and fast; hand-editing about 670 values invites slips the static check would only catch afterwards.
      - Cons: departs from a house rule.
    - (b) Hand edits only, file by file. Pros: keeps the rule. Cons: slow; more errors to find; the static check still decides.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a). The "no bulk search-and-replace" line first appears in the story 1.5 spec and no instruction of Kevin's behind it was found, so the exception is the orchestrator's; Kevin was told and can overrule.

14. **D-14 Rule 16 in `site-studio/AGENTS.md`** (Orchestrator; criterion 4).
    - (a) **Ruled.** A section "## Styles" added after the opening paragraphs, before "## Product direction":
      > - Take every colour and shadow from the theme tokens in `src/theme/tokens.css`, and radii, type sizes, the focus ring, target sizes and layers from the token whose role fits the use, never from a token that only happens to have the same value. If the tokens lack a value you need, add a token named for its role. (Standing rule 16, architecture K25.)
      > - No stylesheet but `tokens.css` declares a custom property or uses a colour literal or a fallback inside `var()`. `tests/style-tokens.test.mjs` checks this; the prototype's stylesheets are listed there with counts that may only fall. A story that rebuilds a prototype screen converts that screen's stylesheet and removes it from the list.
      > - Keep colour literals in JavaScript to what CSS cannot reach: map and canvas drawing, PDF and report output, the QR code, the logo, and the page-load failure message.
      - The file's existing line "the interface keeps teal `#007e73`" stays (it describes the colour, now `--color-accent`).
    - (b) One sentence pointing to standing rule 16. Cons: agents working in `site-studio/` read this file, not the epics.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

15. **D-15 Where the checking tools and evidence live** (Orchestrator; Kevin's if CA-60's "one-off" is read as "not kept"; criteria 12–14; story 1.21).
    - (a) **Ruled.** Committed: `qa/style-equivalence/static-check.mjs`, `compare-computed.mjs`, `leave-out.txt`, `README.md` (how to make the base build and run both), and `browser-tests/style-capture.spec.mjs` (skipped unless `STYLE_CAPTURE_OUT` is set; never run by CI's suite as a check). Not committed: builds and captures (a folder under `site-studio/qa/style-equivalence/.out/`, added to `.gitignore`, or outside the repository). Recorded: `evidence.md` in this spec folder (each run's command, base and tree commits, summary lines, sizes, the left-out list) and the same summary in the pull request. Neither check becomes a CI test; the permanent guard is the style test (proposal section 5.5).
      - Departs from the proposal's section 5.5 ("Run once; not kept"): the comparison is still run once for this story and is no CI test, but its tools are kept (review A15).
      - Pros: story 1.21's DOM, accessibility-tree and computed-style comparisons extend these instead of starting again. Cons: one skipped test file in the suite.
    - (b) Nothing committed beyond the evidence. Cons: story 1.21 writes the same tools.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a). Departs from the proposal's "run once; not kept" only in keeping the scripts; Kevin was told and can overrule.

16. **D-16 The build split** (Orchestrator).
    - (a) **Ruled.** Seven build specs, strictly in order (`stories.yaml`), each leaving `npm test`, `npm run typecheck` and `npm run build` green and the app unchanged on screen:
      1. Foundation: the token file, the imports, the five variables moved, the style test with all 29 files listed, the static check script; `AGENTS.md`.
      2. Capture tools and the base capture: `style-capture.spec.mjs`, the comparer, the control run.
      3. Conversion A, the always-loaded and dialog sheets: `signin.css`, `resetNotice.css`, `account-menu.css`, `twoStepRequired.css`, `setup.css` (111 literals), with D-12's session-ended and two-step backdrop assertions.
      4. Conversion B: `account.css`, `invitation.css` (120).
      5. Conversion C: `administration.css`, `activity.css` (139).
      6. Conversion D: `settings.css`, `projects.css`, `projectsList.css`, `project-page.css` (81), with D-12's Settings assertion.
      7. Evidence: the final static check, the computed-style comparison, sizes, `evidence.md`.
      - Pros: each conversion is reviewable alone and proved by the static check against the same base; specs 3 to 6 touch disjoint stylesheets. Cons: seven sessions for a small story; spec 2 could run beside spec 1 (different files), but strict order is simpler.
    - (b) Three specs (foundation and tools; all conversions; evidence). Cons: one 451-literal diff.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

17. **D-17 Hand-offs** (Orchestrator).
    - (a) **Ruled.** Dated lines written at the freeze (this draft writes none to `deferred-work.md`): story 1.21 (the style test's extension point and D-18's allow-list; the capture tools to extend; `--target-*` and type tokens left unused or literal by D-4 and D-5, so its size ruling starts from them); story 3.4 (the near-duplicates of `brownfield.md` section 4, the shared roles of section 5, D-2's three values, `--muted`, the contrast readings of section 9, and that an exact-colour backdrop assertion (D-12) changes with `--color-backdrop-solid`); story 3.3 (status colours are the success, danger and warning tokens).
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

18. **D-18 Custom properties outside the token file** (Orchestrator; standing rule 16; story 1.21's CA-62, CA-65).
    - What: rule 16 and criteria 5 to 7 say where colours come from, not where custom properties may be declared. The style test's kind 4 (D-8) and D-14's text would refuse any custom property outside `tokens.css`. Story 1.21 leaves "a chip's status colours and the alternative field border colour" to each screen, which could be written as a per-screen custom property (review A8).
    - (a) **Ruled.** Refuse custom properties outside `tokens.css` now; story 1.21 extends the test's allow-list (for example `components.css`, or names prefixed `--ui-`) if its design needs them, recorded in D-17's hand-off. Pros: no second place for values while nothing needs one. Cons: story 1.21 may edit the test.
    - (b) Allow custom properties anywhere, as long as their values obey kinds 1, 5 and 6. Cons: invites screen-local colour tokens that rule 16 means to centralise.
    - (c) Allow them now in `components.css` and under `--ui-` names. Cons: decides story 1.21's design in advance.
    - **Ruling:** Claude, accepted on Kevin's instruction, 2026-12-11: (a).

## Limits recorded

Accepted with the rulings, 2026-12-11.


1. The static check cannot see runtime cascade order between files or `::backdrop` inheritance; the computed-style comparison and D-12's assertions cover them.
2. The computed-style comparison leaves out size-derived properties and any property the control run shows to vary; their declarations are compared exactly by the static check.
3. The computed-style comparison runs in desktop Chromium only (CA-60); WebKit is covered for the backdrops by D-12 and otherwise by the static check.
4. A screen state the capture cannot reach is covered by the static check alone; spec 2 lists any such state.
5. The PDF import harness is not built by `npm run build`, so the static check does not cover it; the import-order case (D-7) and a one-off read of its five variables in the dev server (spec 7) do.
6. Radii and type sizes cannot be checked by machine against rule 16's role clause; review asks.
7. Prototype stylesheets keep 878 literals (883 before the five variables leave `styles.css`) and three dead `var()` fallbacks, one (`#007f74`) not even equal to the token, until each is rebuilt.
8. JavaScript colours are unchanged (criterion 9): 173 literals in 15 files.
9. Built sizes were not measured at `1b92e24`; spec 1 records the base.
10. Colours added later in JavaScript inline styles are not seen by the style test; review asks (rule 16's last sentence).
11. The Settings dialog's translucent `::backdrop` may be unverifiable in WebKit (D-12); Chromium asserts it.
12. The position of the font `@import` in the built `index.css` (first, before the token rule) is not checked by `npm test`; Vite hoists it today. Accepted (orchestrator, 2026-12-11, after build 1's review, row 1): the static check is run by every build spec and by story 1.21, and errors on an `@import` after a rule.
13. `qa/style-equivalence/static-check.mjs` has no automated tests; its planted cases are shown by hand in each build spec that changes it. Accepted (orchestrator, 2026-12-11, after build 1's review, row 2): the static check is run by every build spec and by story 1.21, and errors on an `@import` after a rule.
14. `qa/style-equivalence/compare-computed.mjs` has no automated tests; its rules are shown by hand. Accepted (orchestrator, 2026-12-11, after build 2's review, row 1): spec 7 repeats the control comparison (base against base-control, 0 differences) and a planted difference (reported, exit 1) as its demonstration that the comparer works.
