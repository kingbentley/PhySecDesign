# Story 1.20: evidence

One heading per build spec. Each records the commands run, the commits, the results and the sizes.

## Spec 1: the token file, its imports and the style test (2026-12-11)

**Base build.** Commit `1b92e24` (`develop`, story 1.15 merged), built in a temporary git worktree outside the repository with its own `npm ci` and `npm run build`; its `dist/client/assets/*.css` (9 files, 175,654 bytes) were copied to `site-studio/qa/style-equivalence/.out/base-assets/` (9 files, 175,654 bytes, counted before the worktree was removed with `git worktree remove --force`). No server was started there.

**Tree under test.** The branch `claude/story-1-20-build-1-4d0226` at `7b53eb0` with spec 1's changes, committed as the spec 1 commit on that branch; built with `npm run build`, CSS copied to `.out/after-assets/`.

**Static check.**

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after qa/style-equivalence/.out/after-assets
SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5
```

The five variables resolve to `rgba(0,126,115,255)` (`--teal`), `rgba(0,108,99,255)` (`--deep`), `rgba(229,243,239,255)` (`--mint`), `rgba(225,230,227,255)` (`--line`) and `rgba(113,128,125,255)` (`--muted`) in both builds. The base against itself: `differences 0, errors 0`. The built `index-*.css` begins with the `@import` of the font and the token rule directly after it.

**Planted cases in a scratch copy of the after build (each reported, exit 1).** Wrong token value (`--color-accent: #007e74`): differences in every rule using it and in the variables. Changed selector. Two declarations swapped. A declaration deleted inside `@media`. A changed `@media` condition. An undefined `var()`. A duplicate custom property with another value. `@import` moved after a rule. The unplanted control: 0 differences, exit 0.

**CSS sizes (bytes: raw, gzip level 9, brotli default quality).**

| Build | Raw | Gzip | Brotli |
|---|---:|---:|---:|
| Base `1b92e24` (total, 9 files) | 175,654 | 39,492 | 33,666 |
| After spec 1 (total, 9 files) | 177,578 | 40,063 | 34,172 |
| Base `index.css` | 133,463 | 29,789 | 25,615 |
| After spec 1 `index.css` | 135,387 | 30,360 | 26,121 |

The other eight files are the same size in both (the token file adds the 1,924 bytes to `index.css`, the one stylesheet every page loads first).

**Checks.** `npm run typecheck` clean; `npm test` 1,122 tests, 0 failing (including `tests/style-tokens.test.mjs`); `npm run build` clean. Browser files, each project alone (`npx playwright test --config browser-tests/playwright.config.mjs --project <p> --output <scratch folder outside the repository> browser-tests/signin.spec.mjs browser-tests/project-page.spec.mjs`): `chromium` 34 passed; `webkit-iphone` 34 passed.

**After the review's patch round (2026-12-11).** The static check was changed (name-valued properties, errors for stray text, flags needing a value, at-statements carrying their at-rule path, `process.exitCode`). Rerun by the build session: base against itself and base against `.out/after-assets`, each `SUMMARY files 9, entries compared 7558, differences 0, errors 0, prototype variables equal 5 of 5`. The planted cases were made again in a scratch copy of the after build and each failed (exit 1): `--color-accent: #007e74` (87 differences, `--teal` unequal), a changed selector, two declarations swapped, a declaration deleted inside `@media`, a changed `@media` condition, `var(--teel)` in a rule (an error), a duplicate `--teal` with another value (an error), the font `@import` moved after the token rule (an error), and an `@layer` statement added inside `@media print`; the unplanted copy gave 0. The style test was rerun against a scratch copy through `STYLE_TOKENS_ROOT`: the control passed; a hex and `white` in an unlisted file, an undefined token in a listed file, `dori.css` one above and one below its count, `dori.css` removed, the harness's tokens import removed, `main.jsx`'s tokens import commented out, and a wrong `--color-accent` value each failed.

**Style test breakages (scratch copy of `src/` and `qa/` through `STYLE_TOKENS_ROOT`, each failing with file, line and text, then discarded).** Hex colour, `white`, `oklch()`, a `var()` fallback, an undefined token (in an unlisted and in a listed file), a custom property, a `box-shadow` literal, `z-index:4000`, `drop-shadow(`, `@property`, `z-index:calc(var(--layer-dialog) + 1)`, `#FFF` / `White` / a colour in a `data:` URL; a listed file one literal above and one below its count, and a listed file gone; the harness's tokens import removed, and `main.jsx`'s import commented out; a wrong token value, an extra token, a spacing token. Cases that pass: `white-space:nowrap`, `var(--teal)` (count unchanged), `url(#marker)` and an `#id` selector, `box-shadow:var(--shadow-card)`, `z-index:1`, the token file's selector split by CRLF. An apostrophe in a comment above a literal reports the literal's own line.

**Counts.** The style test's list was entered with the spec's counts; the test passes on the tree, so each of the 29 files holds exactly its recorded number under the test's own reading rules (`styles.css` 312 once its five variables left).
