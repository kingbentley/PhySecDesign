---
ticket: 3
title: "Story 1.21, spec 3: Field, Message, CardPage, the two hooks and copyText"
type: 'refactor'
created: '2026-12-12'
status: 'done'
route: 'dispatch'
baseline_revision: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/program-physecdesign/archive-v6/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/decisions.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/shared-components.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/class-map.md'
  - '{project-root}/_bmad-output/program-physecdesign/tickets/initiative-accounts/tickets/epic-shared-classes-and-components/brownfield.md'
---

> Builds to D-5 and the product owner's two rules (quoted in `SPEC.md` and `shared-components.md`). Owns criteria 4, 6; supports 3, 5, 7, 10. Needs specs 1 and 2. **Frozen 2026-12-12 on the rulings (all option (a)); ready for `bmad-build`.**
>
> The comparisons' base is `8edcf38` unless the orchestrator's brief names another.
>
> JSX only, no stylesheet. No secret, access rule, route, server file or gate. Code-writing subagent: Sonnet 5.5; reviewers Opus.

## Intent

**Problem:** Field wiring, the alert hidden while empty, the card page frame, focus on arrival, the page title and the clipboard copy are each written several times.

**Approach:** Create the six parts of `shared-components.md` sections 1 to 6 in `src/ui/` and use them where they are drop-ins, rendering the same DOM plus their `ui-` classes. The classes they add are a subset of what each element already declares (`class-map.md` section 1's rule), so nothing changes on screen.

## Boundaries & Constraints

**Always:**
- Create `src/ui/Field.jsx`, `Message.jsx`, `CardPage.jsx`, `useFocusOnMount.js`, `usePageTitle.js`, `copyText.js` exactly as `shared-components.md` sections 1 to 6 give them (props, markup, order, effects), each with a header comment naming story 1.21, K26 and the copies it replaces.
- Convert exactly the copies `shared-components.md` names in each section, and no other:
  - `Field`: `SignInPage.jsx` 53, `SetupPage.jsx` 12 (`hintAfterError`), `InvitationPage.jsx` 106 (`describedBy`); `FieldError` in `MyAccount.jsx` 72 and `TwoStepSetup.jsx` 48 removed once nothing uses it (MyAccount's profile name field, a kept copy, still uses its `FieldError`: that one stays, and spec 5 adds `ui-field-error` to it); `PasswordField`, `CodeField` (`TwoStepSetup.jsx` 53, 68) and `SecretField` (`MyAccount.jsx` 245) rewritten as thin wrappers over `Field`, keeping their names, exports and props; inline: `NewPasswordForm.jsx` 134–144, `InvitePanel.jsx` 212–231, `RecoverPage.jsx` 67–80 (its `invite-hint` class passed as `hintClassName`). Not `InvitationPage.jsx` 222–243 or `NewPasswordForm.jsx` 112–133 (the rules list sits inside their wrapper). Set-up's calls pass `type="text"` explicitly.
  - `Message`: the seven alerts of `shared-components.md` section 2; `TwoStepSetup.jsx`'s `Alert` becomes a wrapper (its focus effect stays in it).
  - `CardPage`: the four `Frame`s; `InvitationPage.jsx` 125 passes a frame component defined at module level (never created inside a render).
  - `useFocusOnMount`: the three definitions removed (imported instead); the eight drop-in inline copies (`AccountMenu.jsx` 34, `SignInPage.jsx` 103, `MyAccount.jsx` 487, 560, 850, `TwoStepSetup.jsx` 173, `InvitePanel.jsx` 263, `CreateProjectForm.jsx` 57). `InvitePanel.jsx` 100 stays.
  - `usePageTitle`: the four `useDocumentTitle` and the four inline copies of `shared-components.md` section 5.
  - `copyText`: the three files of section 6, each keeping its state, words, fallback and guard, and handling the synchronous `false` (no clipboard API) in the same handler as today, before any `await`.
- Every converted copy keeps its element order, attributes (values and presence: `null` and `undefined` both render nothing), ids, text and classes; the only DOM change is the shared part's `ui-` classes in front of the screen's. Check with `compare-dom --expect` against the base for all 47 states: differences only in the expected `ui-` tokens.
- Record in `evidence.md`: each copy converted (file:line), each copy kept and why (from `shared-components.md`), and the boundary test passing on `src/ui/`.

**Ask First:** a copy that cannot keep its DOM through the shared part; an option the part would need that `shared-components.md` does not name; a test that fails.

**Never:** change an existing browser test's assertion (one test is added); add `ui-` classes outside what the parts render (specs 5 and 7 do that); edit a stylesheet; change an effect's timing (a `useLayoutEffect` stays one; `usePageTitle` is a `useEffect`, as every copy is); move a business rule, a request or a page state into `src/ui/`.

## I/O & Edge-Case Matrix

| Case | Expected |
|---|---|
| Sign-in with an empty submit | the same field errors, ids, `aria-describedby` and focus as before; the error `<p>` now `ui-field-error signin-field-error` |
| Set-up form with a hint and an error | error before hint, as before (`hintAfterError`) |
| The two-step code field | the hint always shown; described-by `error hint` or `hint` |
| A page leaving | the earlier title and body class back |
| Sign-in inside the session-ended dialog | no title or body-class change (`enabled: false`) |
| Copy refused by the browser | each page's own words and fallback, as before |
| No clipboard API (plain-http install), Copy pressed twice | the status line and the focus-and-select fallback exactly as today: one render, no second announcement (a browser test with `navigator.clipboard` removed by `addInitScript`, in the invite panel's file) |
| `compare-dom` and `compare-computed` against the base | only `ui-` class tokens added; 0 computed differences |

## Code Map

- `src/ui/Field.jsx`, `Message.jsx`, `CardPage.jsx`, `useFocusOnMount.js`, `usePageTitle.js`, `copyText.js` (new).
- `src/admin/SignInPage.jsx`, `SetupPage.jsx`, `InvitationPage.jsx`, `RecoverPage.jsx`, `ResetPasswordPage.jsx`, `NewPasswordForm.jsx`, `InvitePanel.jsx`, `ResetLinkPanel.jsx`, `AdministrationPage.jsx`; `src/account/MyAccount.jsx`, `TwoStepSetup.jsx`; `src/AccountMenu.jsx`; `src/projects/CreateProjectForm.jsx`, `ProjectsPage.jsx`, `ProjectPage.jsx`.
- `browser-tests/users-invite.spec.mjs` (one added test: copy with no clipboard API).
- `evidence.md`.

## Tasks & Acceptance

1. [x] The six parts. Acceptance: the boundary test passes on them.
2. [x] Each conversion, page by page, with `compare-dom` for its states.
3. [x] `evidence.md`: converted and kept lists; comparisons.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree, then `compare-dom` and `compare-computed` against the base: only `ui-` tokens added; 0 computed differences.
- Browser files, each project alone on the machine: `signin.spec.mjs`, `second-step.spec.mjs`, `setup.spec.mjs`, `invitation.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs`, `users-invite.spec.mjs`, `user-detail.spec.mjs` (the reset link copy), `two-step.spec.mjs`, `two-step-required.spec.mjs`, `account.spec.mjs`, `projects.spec.mjs`, `admin-projects.spec.mjs`, `project-page.spec.mjs`, `administration.spec.mjs`, `session-in-place.spec.mjs`.

## Done looks like

Six shared parts in `src/ui/`, every drop-in copy replaced, the rest listed, and the screens identical apart from added `ui-` classes.

## Review Triage Log

Review of 2026-12-12: three layers started with `model: opus`, effort medium (Blind Hunter B1–B12, Edge Case Hunter E1–E2, Verification Gap V1–V3), over the diff of this spec against `dc899e1` (builds 1, 2 and 10 were reviewed in their own sessions). One patch round (comments and the added test only). Nothing was written to `deferred-work.md` (the orchestrator's brief forbids it); the open items are in the build report.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| B1, E1, V-o1 | `copyText` calls `writeText` outside a `try`, so a synchronous throw from it now escapes the click handler, where the old `try` sent it to the fallback | low | True for a non-conforming `writeText` that throws instead of returning a rejected promise; the standard API returns a promise, and a missing API is handled (`false`). The fix adds a guard to the part's code, which `shared-components.md` section 6 gives verbatim | rejected (unlikely; the fix departs from the frozen part); left for the orchestrator |
| B2 | "Cleared first, so each attempt's outcome is announced afresh" reads as true on every path, but with no clipboard API nothing is emptied between presses | low | The behaviour is as before (the old synchronous throw batched too) and as the matrix asks; only the comment is incomplete | patch (comment in the three handlers) |
| B3 | `Field.jsx`'s header says it replaces MyAccount's `FieldError`, which stays for the profile name | low | `MyAccount.jsx` still defines and uses it | patch (comment) |
| B4, E2 | `Message` without `className` renders a bare `-empty` class; `Field` renders trailing spaces with its `''` defaults | low | Every caller passes a class (seven alerts); `shared-components.md` section 2 gives this template and rule 6 forbids options for unused uses; trailing spaces make no token | rejected (no reachable harm) |
| B5 | `Message` should carry `ui-focus-target`, not `ui-focus-ring`, as the app focuses it | false | D-9 (Kevin's ruling) classes the seven alerts by today's 2 px offset: `ui-focus-ring` (`class-map.md` section 6, list A); the computed comparison shows 0 differences | rejected |
| B6 | `ProjectPage` calls `TEXT.title(null)` while the project is unread | false | `shared-components.md` section 5 prescribes this call; `TEXT.title` is a template (`projectsClient.js` 215) and the effect does nothing while `enabled` is false | rejected |
| B7 | `CreateProjectForm.jsx`: the hook import splits the stylesheet comment from its import | low | Seen in the diff | patch (import moved) |
| B8 | `AdministrationPage.jsx`: the merged comment cites the review finding for the body class too | low | The finding was about the title | patch (comment) |
| B9a | The added test destructures `playwright` and never uses it; it checks selection only after the first press | low | Seen in the diff | patch (fixture removed, selection asserted after the second press) |
| B9b, V1 | No no-clipboard test for `ResetLinkPanel` or `TwoStepSetup`'s `useCopy`; no test removes the `pending === false` branch there | medium | `user-detail-security.spec.mjs` 255–262 and `two-step.spec.mjs` 271–276 use a rejecting `writeText`; nothing reaches the `false` branch in those two files. The spec's matrix and Code Map name one test, in the invite panel's file; the two pages use the same helper and pattern | rejected for this build (the Code Map limits the added test to `users-invite.spec.mjs`); left for the orchestrator |
| B10 | The six parts have no unit tests | low | The DOM comparison checks every converted copy's markup (0 differences, 400 expected tokens); the spec asks for no unit test | rejected; left for the orchestrator |
| B11 | No `evidence.md` in the diff | false | Written by the build session after the comparisons (task 3) | rejected (order of the workflow) |
| B12 | A `copyWithFallback` helper would hold the "handle `false` before any await" rule in one place | low | A different part from `shared-components.md` section 6 (frozen) | rejected (needs a ruling) |
| V-o2 | `two-step.spec.mjs` 1048 cites `TwoStepSetup.jsx` 131–134, now 115–131 | low | A comment in a browser file outside the Code Map | rejected; left for the orchestrator |
