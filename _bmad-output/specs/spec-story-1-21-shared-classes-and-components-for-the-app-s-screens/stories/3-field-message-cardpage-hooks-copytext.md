---
title: "Story 1.21, spec 3: Field, Message, CardPage, the two hooks and copyText"
type: 'refactor'
created: '2026-12-12'
status: 'ready-for-dev'
route: 'dispatch'
baseline_commit: '8edcf38'
story_key: '1-21-shared-classes-and-components-for-the-app-s-screens'
context:
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/SPEC.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/decisions.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/shared-components.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/class-map.md'
  - '{project-root}/_bmad-output/specs/spec-story-1-21-shared-classes-and-components-for-the-app-s-screens/brownfield.md'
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

1. [ ] The six parts. Acceptance: the boundary test passes on them.
2. [ ] Each conversion, page by page, with `compare-dom` for its states.
3. [ ] `evidence.md`: converted and kept lists; comparisons.

## Verification

- `npm run typecheck`, `npm test`, `npm run build`.
- The capture of this tree, then `compare-dom` and `compare-computed` against the base: only `ui-` tokens added; 0 computed differences.
- Browser files, each project alone on the machine: `signin.spec.mjs`, `second-step.spec.mjs`, `setup.spec.mjs`, `invitation.spec.mjs`, `recover.spec.mjs`, `reset-page.spec.mjs`, `users-invite.spec.mjs`, `user-detail.spec.mjs` (the reset link copy), `two-step.spec.mjs`, `two-step-required.spec.mjs`, `account.spec.mjs`, `projects.spec.mjs`, `admin-projects.spec.mjs`, `project-page.spec.mjs`, `administration.spec.mjs`, `session-in-place.spec.mjs`.

## Done looks like

Six shared parts in `src/ui/`, every drop-in copy replaced, the rest listed, and the screens identical apart from added `ui-` classes.
