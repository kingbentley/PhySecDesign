# Style equivalence tools (story 1.20)

Tools that show a styling change leaves every stylesheet rule as it was. `static-check.mjs` compares two production builds' CSS. Builds and results go under `.out/` here, which git ignores.

## `static-check.mjs`

```
node qa/style-equivalence/static-check.mjs --before <dir> --after <dir> [--json <file>]
```

Each `<dir>` is the CSS of one build: its `dist/client/assets` folder, or a copy of it. It uses Node's own modules only.

What it does, per build:

1. Pairs the CSS files of the two builds by their name without the hash (`index-Dt1hibNm.css` is `index.css`). Two files with one name in a build, or a name in only one build, is an error.
2. Reads each file with one pass that keeps strings and `url()` whole, and nested at-rules (`@media`, `@supports`, `@layer`, `@container`, `@keyframes`) with their conditions.
3. Collects every custom property of the build and resolves every `var()` with that build's own values, including fallbacks. A name declared twice with different values, an undefined `var()` with no fallback, and a cycle are errors.
4. Sets the custom property declarations aside; rules left empty drop out.
5. Writes colours one way (`rgba(r,g,b,a)` with `a` from 0 to 255, so `#fff`, `white` and `rgb(255 255 255 / 1)` are equal), numbers without a leading zero or trailing zeros, and spaces the same.
6. Expands each rule to one entry per selector and per declaration, in order (`file | at-rules | selector | property | value`), and compares the two sequences exactly. A minifier merging rules differently in the two builds gives the same sequence. An `@import` or `@charset` must come before every rule of its file.
7. Resolves `--teal`, `--deep`, `--mint`, `--line` and `--muted` in both builds and requires equal values.

## Making the "before" build

The base is the commit named by the story's spec (`1b92e24` for story 1.20). Build it in a temporary worktree outside the repository, so the tree under test is not touched:

```
git worktree add <dir> <base-commit>        # <dir> outside the repository, absolute
cd <dir>/site-studio
npm ci
npm run build
```

Copy the CSS to an absolute folder under this tree's `.out/` and check the copy before anything is removed (the count and total bytes of the `.css` files must match; this prints both for a folder):

```
# Git Bash
cd <folder> && ls *.css | wc -l && cat *.css | wc -c
# PowerShell
Get-ChildItem <folder>\*.css | Measure-Object -Property Length -Sum | Select-Object Count, Sum
```

Then copy:

```
mkdir -p <this tree>/site-studio/qa/style-equivalence/.out/base-assets
cp <dir>/site-studio/dist/client/assets/*.css <this tree>/site-studio/qa/style-equivalence/.out/base-assets/
```

Stop every server started in the temporary worktree, then remove it once the copy is checked:

```
git worktree remove --force <dir>
```

Build the tree under test (`npm run build` in `site-studio/`) and copy its CSS to `.out/after-assets/` the same way.

## Running and reading the output

```
node qa/style-equivalence/static-check.mjs --before qa/style-equivalence/.out/base-assets --after qa/style-equivalence/.out/after-assets --json qa/style-equivalence/.out/summary.json
```

- `ERROR` lines are problems in one build (a duplicate custom property, an undefined `var()`, an `@import` after a rule, a file in only one build).
- `DIFF` lines are entries that exist in only one build: `only in before` is a rule or value that disappeared, `only in after` one that appeared. A changed value shows as one of each. The `#n` is the entry's position in its file.
- The prototype variables are listed with their resolved values in both builds.
- Sizes are the raw bytes of each file, gzip at level 9 and brotli at its default quality, with totals for each build.
- The last line is the summary. The exit code is 0 only when there are zero differences and zero errors.

Known limits: the check sees declared values, not cascade order between files at runtime or what a `::backdrop` inherits. The computed-style comparison that covers those is added by the story's spec 2 (D-11), and the backdrop assertions in the browser tests by specs 3 and 6 (D-12); neither exists yet.
