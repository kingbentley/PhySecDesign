# Story 1.21: evidence

## Spec 1: components.css, its import, and the guards

Built on 2026-12-12 in the worktree `story-1-21-build-1-b2ebe6`, on the branch cut from `story/1.21` at `b7d2799` (`develop` at `8edcf38` plus the frozen spec folder). The comparison base is `8edcf38`. The implementer was Sonnet 5.5. The build session (Opus 5.5) ran every check below unless a line says otherwise.

### The Settings recount (D-6)

`brownfield.md` section 1's table stands as measured:

- 13 Epic 1 stylesheets, 611 rules, 2,078 declarations.
- 68 focus rules with an outline; section 2 gives the count for each file.
- Settings joins the families it already matches: buttons, the alternative-border fields with their hints and errors, the fifth copy of `ui-notice`, and `ui-button-busy-dim`.
- The checkbox joins the radio buttons in the one added kind, `ui-choice`.
- No component is added. The information notice, the warning note, the group boxes and the Remove key dialog stay on the screen (D-7, D-10).

The new style test recounted the focus rules itself. Each of the 13 `FOCUS_LISTED` counts (6, 6, 1, 3, 3, 5, 8, 22, 3, 3, 2, 3, 3, total 68) passes as `brownfield.md` section 2 records it, with no adjustment. No count differs, so nothing fell under Ask First.

### Commands run (in `site-studio/`)

| Command | Result |
|---|---|
| `npm run typecheck` | clean (`tsc -p tsconfig.json --noEmit`, no output, exit 0) |
| `npm test` | `ℹ tests 1133`, `ℹ pass 1133`, `ℹ fail 0`, `ℹ skipped 0`. This includes kind 8, the import-order case, the `components.css` assertion and `tests/ui-boundary.test.mjs`, which reports the diagnostic "src/ui/ does not exist yet: nothing to check". |
| `npm run build` | green (`✓ built in 12.32s`) |
| Built CSS order | In `dist/client/assets/index-DjUmiQna.css`, the file starts with the Google Fonts `@import`, then the token rule `:root,::backdrop{…}`. `components.css`'s first rule, `.ui-button-primary{`, starts at the next byte (offset 2104, the token rule closing at 2103). After its last rule, `.ui-focus-target:focus-visible{…}`, comes `.account-menu{…}`, the first screen rule. No `.ui-` selector appears after that point. |
| Browser files, `--project=chromium` (`account`, `session-in-place`, `two-step-required`, `settings`; output folder outside the repository) | `113 passed (14.7m)` |
| Browser files, `--project=webkit-iphone` (the same four files) | `113 passed (12.3m)`; no `D-12:` fallback line was printed, so WebKit read every `::backdrop` colour exactly |
| Static check (story 1.20's `static-check.mjs`) against a base build of `8edcf38` | `SUMMARY files 9, entries compared 7677, differences 119, errors 0, prototype variables equal 5 of 5` |

**The static check.** I built `8edcf38` in a temporary worktree outside the repository and checked its CSS copy before removing the worktree: 9 files and 186,585 bytes on both sides. The tree under test gave 9 files and 190,219 bytes, copied the same way. Each copy went into an emptied folder under the gitignored `qa/style-equivalence/.out/`. The check exits 1 because of the differences, and these are the expected ones:

- All 119 are `only in after` and all are in `index.css`. Nothing is `only in before`, and there are no errors.
- Every selector is a `ui-` class.
- A script expanded `components.css`'s rules into (selector, property) pairs, in file order: 116 pairs. The build's minifier writes `.ui-dialog-backdrop`'s `inset:0` as four longhands (`top`, `right`, `bottom`, `left`), which makes 119. Compared with that expansion, the 119 `DIFF` entries match one for one, in order.
- No element carries a `ui-` class yet: the spec adds none to the JSX. So the new rules reach nothing on screen.

### Planted failures

The build session planted each case in the tree and reverted it. The implementer had shown the same cases on scratch copies.

| Planted | Result |
|---|---|
| `.x:focus-visible{outline:none}` appended to `src/admin/signin.css` | kind 8 fails: `admin/signin.css: 7 focus rules with an outline, more focus rules than recorded (6)`, then each rule's file, line and selector, ending `admin/signin.css:59: … .x:focus-visible` (`ℹ pass 51`, `ℹ fail 1`). Reverted, and `git diff` is empty for the file. |
| The same in a new unlisted `src/x.css` | kind 8 fails: `x.css:1: focus rule with an outline (refusal kind 8): .x:focus-visible`. Removed. |
| `.x:focus-within{outline:2px solid var(--color-accent)}` in a new `src/x.css` | passes (`ℹ pass 53`, `ℹ fail 0`). Removed. |
| `components.css`'s import moved after `import { App } from "./App.jsx";` in `src/main.jsx` | the import case fails: `src/main.jsx:9: the import right after theme/tokens.css must be theme/components.css`. Reverted. |
| `src/ui/Bad.jsx` with the seven breaks of the matrix (`../twoStepRequired.js`, `export { x } from "../projectStorage.js"`, `new WebSocket(u)`, `localStorage.getItem(k)`, `let x`, `const cache = new Map()`, `React.useState()`) | seven failures, each naming `src/ui/Bad.jsx` and its line (1 to 7). Folder removed. |
| `src/ui/` missing | the boundary test passes with `ℹ src/ui/ does not exist yet: nothing to check` |
| `expectSharedClasses` on a scratch page: a throwaway Playwright test with its own config in a temporary folder outside `browser-tests/`, deleted afterwards, output outside the repository | A bare `<button>Save</button>` fails with `"button.(no class) \"Save\" lacks ui-button"`. `within` on a classed block passes. `within` on an unclassed `role="dialog"` root fails, listing the root itself. `except` naming that root skips it. |

After the plants, `git status` shows only the spec's own files. The `main.jsx` revert first went back to `HEAD`, which dropped the implementer's two lines; they were restored from the copy taken before the plant, and the diff of `src/main.jsx` is exactly the two added lines. No planted file or line is in the tree.

The reader cases in both tests also cover each planted shape on small inputs, so `npm test` keeps checking them.

### Notes

- The four browser files import `browser-tests/backdrop-helpers.mjs`. `session-in-place.spec.mjs` also imports `BACKDROP_COLOUR`, because it uses the value itself. `:modal` is asserted at the start of `expectBackdropColours` and `expectSettingsBackdrop`, and it holds for the three native dialogs in both projects.
- `expectSharedClasses` is not called anywhere in this spec.
