---
ticket: 1
title: "Story 1.20, spec 1: The token file, its imports and the style test"
type: 'refactor'
created: '2026-12-11'
status: 'done'
route: 'dispatch'
baseline_revision: '1b92e24'
story_key: '1-20-theme-tokens-for-the-app-s-styles'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-20-theme-tokens-for-the-app-s-styles/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/token-map.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/acceptance-trace.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-theme-tokens-for-the-app/brownfield.md'
---

> Builds to D-1, D-2 (Kevin's), D-6, D-7, D-8, D-9, D-10, D-14, D-15, D-18. First spec. Owns criteria 1, 3, 4, 5, 6, 7, 11; supports 10, 12, 14. **Frozen 2026-12-11 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The static check's base build is `1b92e24` unless the orchestrator's brief names another.
>
> Touches outside stylesheets: `src/main.jsx` and `qa/pdf-import-harness.jsx` (one import line each, no behaviour), a new unit test, a new Node script, `.gitignore`, `site-studio/AGENTS.md`. No secret, access rule, route, server file or gate.

## Intent

**Problem:** No token file exists; nothing stops a new colour literal.

**Approach:** Add `src/theme/tokens.css` exactly as `token-map.md` section 1, import it in both entry points, move the five prototype variables into it, add the style test with every current stylesheet listed at its count, and add the static check that later specs run. No screen changes.

## Boundaries & Constraints

**Always:**
- `site-studio/src/theme/tokens.css`: copy `token-map.md` section 1 verbatim (D-1). If D-2 is ruled (b) or (c), write the file as the ruling says and record it in the spec's Review Triage Log.
- `src/main.jsx`: add `import "./theme/tokens.css";` as the second import, directly after the `invitationAddress.js` import and its comment, with the comment `// The theme tokens (story 1.20, K25): first among the stylesheets; every page's styles use them.` The `invitationAddress.js` import stays first.
- `qa/pdf-import-harness.jsx`: add `import '../src/theme/tokens.css';` on the line before `import '../src/styles.css';`.
- `src/styles.css` line 2: remove only `;--teal:#007e73;--deep:#006c63;--mint:#e5f3ef;--line:#e1e6e3;--muted:#71807d` from the `:root` rule (the rule keeps `font-family`, `color`, `background`, `font-synthesis`, `font-size`). Nothing else in `styles.css` changes.
- `tests/style-tokens.test.mjs` (Node's test runner, `node:fs`, `node:path` only), as D-8 and D-9 say:
  - reads every `.css` under `src/` recursively; strips comments; walks rules and declarations, treating only declaration values as values (selectors, at-rule preludes, quoted strings and `url(…)` contents are skipped);
  - refusal kinds 1 to 6 of D-8 with D-8's reading rules (single-pass tokenizer keeping line numbers; named colours matched only outside `var()` names, `(?<![\w-])name(?![\w-])`; `/` path separators; `drop-shadow(`, prefixed shadows, `@property`, non-token `z-index` and the deprecated system colours), each failure message naming file, line and the offending text;
  - the list (D-9) as an array of `{ file, count }` with these counts (the count is: each colour literal once, each `var()` fallback once, a colour inside a fallback not counted again):
    - prototype: `styles.css` 312, `project-panels.css` 63, `combined-coverage.css` 60, `review.css` 57, `floors.css` 55, `workflow.css` 51, `revisions.css` 47, `capacity.css` 45, `coverage-ui.css` 34, `barriers.css` 31, `routes.css` 31, `survey.css` 24, `materials-estimate.css` 19, `zones.css` 19, `report-export.css` 17, `dori.css` 13;
    - Epic 1, to convert (each removed by its conversion spec): `admin/administration.css` 115, `account/account.css` 60, `admin/invitation.css` 60, `account-menu.css` 37, `admin/signin.css` 32, `admin/settings.css` 30, `admin/activity.css` 24, `admin/setup.css` 22, `projects/projects.css` 20, `projects/projectsList.css` 19, `projects/project-page.css` 12, `account/twoStepRequired.css` 11, `admin/resetNotice.css` 9;
  - the list is split by a comment into "prototype stylesheets (standing rule 16: removed when a story rebuilds the screen)" and "Epic 1 stylesheets being converted by story 1.20";
  - listed files: counted for kinds 1 and 2 (count must equal the recorded number; above and below each have their own message; a listed file that does not exist fails); exempt from kinds 4 to 6. Kind 3 (undefined token) applies to every file, listed or not;
  - token-file cases: it defines every token named in `token-map.md` section 1 and nothing else; every declaration in it is a custom property on the one `:root, ::backdrop` rule; no token name contains `space`, `gap` or `padding`;
  - import-order case (D-7): every `.js`, `.jsx`, `.mjs`, `.ts` or `.tsx` file under `src/` and `qa/` (excluding `qa/backups/`) whose import statements (`^\s*import\s+['"]…['"]`, comments ignored) include `styles.css` has an import statement of `theme/tokens.css` on an earlier line;
  - the expected tokens are written in the test as a list of names with their values (not read from `token-map.md`), and the token-file case checks each value, so `--text-field` (16px) and `--target-dense` (24px), which no Epic 1 file uses and the static check therefore never resolves, are checked too (criterion 10).
- `qa/style-equivalence/static-check.mjs` (Node modules only) as D-10 (a) steps 1 to 8 (file names by `^(.*)-[A-Za-z0-9_-]{8}\.css$`; a custom property with two different values is an error), with `--before`, `--after` and an optional `--json <file>` for the summary; `qa/style-equivalence/README.md`: how to make the base build in a temporary worktree outside the repository (`git worktree add <dir> <base>`, `npm ci`, `npm run build`), copy its `dist/client/assets` to an absolute folder under this tree's ignored `qa/style-equivalence/.out/`, stop every server started there, then `git worktree remove --force <dir>` only after the copy is checked (review E8); how to run the check; how to read its output.
- `.gitignore` (site-studio's): `qa/style-equivalence/.out/`.
- `site-studio/AGENTS.md`: D-14's "## Styles" section, inserted after the opening paragraphs and before "## Product direction".
- `evidence.md` in the spec folder: created with a heading per spec; this spec records the base build's commit, the static check's command and summary (expected: differences 0; the five variables equal) and the CSS sizes of the base build.

**Ask First:** a token, name or value not in `token-map.md` section 1; any change to `npm test`'s runner or CI.

**Never:** convert any Epic 1 or prototype stylesheet in this spec; change any rule of `styles.css` but the five declarations; add a dependency; read `token-map.md` from the test.

## I/O & Edge-Case Matrix

| Case | Input | Expected |
|---|---|---|
| Finished spec | the tree after this spec | `npm test` passes; static check against base: 0 differences, 5 variables equal |
| Planted hex | `color:#123456` in an unlisted scratch file under `src/` | test fails naming file and line |
| Planted named colour | `background:white` | fails; `white-space:nowrap` alone passes |
| Planted modern colour | `color:oklch(50% .1 200)` | fails |
| Planted fallback | `color:var(--color-accent,#007e73)` | fails (kind 2) |
| Undefined token | `color:var(--colour-accent)` in any file, listed or not | fails (kind 3) |
| Custom property outside the token file | `--x:1px` in an unlisted file | fails (kind 4) |
| Shadow literal | `box-shadow:0 1px 2px var(--color-text)` in an unlisted file | fails (kind 5); `box-shadow:var(--shadow-card)` passes |
| Layer literal | `z-index:4000` in an unlisted file | fails (kind 6); `z-index:1` passes |
| Ratchet up | a listed file one literal above its count | fails "more than recorded" |
| Ratchet down | a listed file one literal below | fails "lower the recorded count" |
| Listed file gone | a list entry with no file | fails |
| Selector and url | `#id{…}` selector, `url(#marker)` | not colours |
| Prototype variable | `color:var(--teal)` in a listed file | count unchanged (not the colour `teal`) |
| Comment with apostrophe | `/* My account's … */` above a literal | the literal's reported line is right |
| Windows paths | the list matched with `\` and `/` separators | same result |
| Token-file selector | `:root,\n::backdrop {` with CRLF | passes |
| Commented import | `// import "./theme/tokens.css"` only | import-order case fails |
| `drop-shadow`, `@property`, `z-index:calc(var(--layer-dialog) + 1)` in an unlisted file | each fails |
| Harness import | the harness's tokens import removed | import-order case fails |
| Wrong token value | `--color-accent:#007e74` in `tokens.css` | static check reports the differences |
| Static check on base against base | | 0 differences |
| Static check planted cases (D-10): changed selector, swapped declarations, deletion inside `@media`, changed `@media` condition, undefined `var()`, duplicate custom property, `@import` after a rule | in a scratch copy of a build | each reported |
| Case and data URIs | `color:#FFF`, `background:White`, `url("data:image/svg+xml,…fill='%23fff'…")` in an unlisted file | each fails |

Planted cases are made in scratch files or a scratch copy and reverted; none is committed. The test may take an optional root (an environment variable such as `STYLE_TOKENS_ROOT`) so the breakages can run against a scratch copy of `src/`.

## Code Map

- `src/theme/tokens.css` (new); `src/main.jsx` 1–37 (imports); `qa/pdf-import-harness.jsx` 5; `src/styles.css` 2.
- `tests/style-tokens.test.mjs` (new); `scripts/run-unit-tests.mjs` (unchanged: it runs every `tests/*.test.mjs`).
- `qa/style-equivalence/static-check.mjs`, `README.md` (new); `.gitignore`.
- `site-studio/AGENTS.md`.
- `evidence.md` (this spec folder, new).

## Tasks & Acceptance

1. Token file and imports; `styles.css` line 2. Acceptance: criterion 1, criterion 3 (by the static check's variable step), criterion 11 (token-file case).
2. Style test with the list. Acceptance: criteria 5, 6, 7 by the matrix rows; `npm test` green.
3. Static check script and README; base build; run against base. Acceptance: 0 differences; sizes printed (criterion 14's "before").
4. `AGENTS.md`. Acceptance: criterion 4.
5. `evidence.md` started.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The static check: base build of `1b92e24` against this tree's build: 0 differences.
- Browser files in both projects: `browser-tests/signin.spec.mjs` and `browser-tests/project-page.spec.mjs` (the index stylesheet and the prototype workspace), each project alone on the machine.
- Every row of the matrix shown failing, then reverted.

## Done looks like

`tokens.css` loaded first on every page, the prototype still teal, `npm test` refusing literals with every file listed at its count, the static check clean against the base, `AGENTS.md` stating the rule.

## Review Triage Log

Review of 2026-12-11 over the diff from `7b53eb0` (the frozen spec; `site-studio/` there is identical to `1b92e24`) to the working tree. Three layers, each on `opus` at medium effort: Blind Hunter (BH, 12 findings), Edge Case Hunter (EC, 12), Verification Gap (VG, 2). 26 findings. Patch round 1 sent to the implementer (`sonnet`). `deferred-work.md` is not edited by this build (the orchestrator's instruction); "defer" items go to the build report instead.

| # | Layer | Finding | Verdict | Route and evidence |
|---|---|---|---|---|
| 1 | VG | The font `@import` must stay first in the built `index.css`; only the manual static check sees its position | medium | defer: true (tokens now precede `styles.css`; Vite hoists the `@import` today, checked in `index-*.css`). A build-output test is outside this spec's file list (Ask First); every spec runs the static check, which errors on an `@import` after a rule. |
| 2 | VG, BH | `static-check.mjs` has no automated test; the planted cases were a one-time run | medium | defer: true. D-10 asks for the planted cases to be shown, not kept; a new `tests/` file is outside the spec's file list (Ask First). |
| 3 | BH | `tokens.css` keeps the comment "if D-2 is ruled (b) or (c)" after D-2 was ruled (a) | low | reject: the spec requires `token-map.md` section 1 verbatim (D-1); changing it is the map's owner's call. Reported. |
| 4 | BH | Listed files are not checked for kinds 4 to 6, so they can grow custom properties, shadow and layer literals | low | reject: D-8 exempts listed files from kinds 4 to 6 by ruling. Reported. |
| 5 | BH, EC | `z-index:auto`/CSS-wide keywords and `box-shadow:initial|unset|revert` are refused | low | reject: D-8's reading rule says exactly this ("neither a plain number of at most 9 nor a lone `var(--layer-…)`"); no Epic 1 file uses those values (grep), so no conversion spec meets it. Reported. |
| 6 | BH, EC | `NAME_VALUED` misses name-valued properties (grid lines, `container`, timelines, `-webkit-transition`…) | low | patch: direct addition in both files. |
| 7 | BH | Two copies of the colour tables; `SYSTEM_COLOURS` and the static check's map have no size check | low | reject: unlikely to drift in use and the fix adds a shared module or more cases. |
| 8 | BH, EC | Import-order case covers only importers of `styles.css`; misses `?query` and dynamic imports | low | reject: D-7 defines the case as importers of `styles.css`; the two real entries are covered. |
| 9 | EC | A regex literal with a quote before the imports would confuse `importStatements` | low | reject: imports come first in every entry; unlikely, fix is a JS tokenizer. |
| 10 | BH | The JavaScript colour rule in `AGENTS.md` is not enforced | false | recorded limit 10 (`decisions.md`): review asks. |
| 11 | BH | Prototype aliases (`var(--teal)`) pass kind 3 in an unlisted or converted file | medium | defer: true; the spec's "Never leave a prototype variable in a converted file" is not machine-checked. A new refusal is not in D-8 (Ask First). Reported for specs 3 to 6 and the orchestrator. |
| 12 | BH | Dead `inProperty`/`atRule` in `allDecls` | low | patch: delete. |
| 13 | BH | README's limits name tools not yet in the tree; no command for the copy check | low | patch: say spec 2 and specs 3, 6 add them; give the command. |
| 14 | BH | `parseStylesheet` drops stray top-level or colon-less pieces silently | low | patch: report each as an error. |
| 15 | BH, EC | `diffSequences` may allocate up to 100 MB or dump a long region | low | reject: builds hold about 7,500 entries; unlikely. |
| 16 | EC | `var(` inside a string is resolved by the static check | low | reject: fails loudly (an error) and no build holds it. |
| 17 | EC | An unhashed CSS name with an 8-character last segment is truncated | low | reject: every file in `dist/client/assets` is hashed by Vite; D-10 fixes the pattern. |
| 18 | EC | `--json` (or another flag) given without a value is silently ignored | low | patch: refuse a missing value. |
| 19 | EC | `process.exit` may cut off piped output | low | patch: `process.exitCode`. |
| 20 | EC | At-statements inside a container lose their path | low | patch: include the path in the entry. |

Patch round 1 (rows 6, 12, 13, 14, 18, 19, 20) applied by the implementer; the build session reran `npm run typecheck`, `npm test` (1,122 pass), the static check (0 differences, 0 errors, base against itself and against the tree) and the planted cases of both tools (each failing, then discarded). `sprint-status.yaml` was not synced (the orchestrator's instruction).

Follow-up round (2026-12-11, the orchestrator's rulings, "Claude, accepted on Kevin's instruction"): row 11 fixed as refusal kind 7 in `tests/style-tokens.test.mjs` (a stylesheet neither listed nor `tokens.css` fails on `var(--teal|--deep|--mint|--line|--muted)`), recorded as an addendum under D-8; row 3 fixed by removing the stale `--mint` comment from `token-map.md` section 1 and `tokens.css` together; rows 1 and 2 accepted as limits 12 and 13 in `decisions.md`. D-14's `AGENTS.md` text does not list the refusals one by one, so it is unchanged.
