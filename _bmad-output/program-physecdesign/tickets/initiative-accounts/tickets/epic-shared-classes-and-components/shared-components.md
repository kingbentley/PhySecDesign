# Story 1.21: the shared components (frozen 2026-12-12)

The folder `site-studio/src/ui/` holds the eight shared parts CA-63 names, with the props below (D-5, D-11). Code references are to `site-studio/src` at `8edcf38`; `brownfield.md` section 3 quotes the copies each part replaces.

## The product owner's two rules (binding)

> "Share stable behavior, not specific business rules. Keep shared components focused on generic mechanics (like focus management, layout, or core utilities) and let individual pages pass in specific business logic or content."

> "Keep shared components stateless. Pass data in via parameters/props rather than storing mutable state inside the shared class itself."

As ruled for this story (R2, CA-64): stateless means no business or page data. The page owns open or closed, values, error and hint text, busy and disabled, and anything else it could need to know or change. A shared part may hold only mechanics of no interest to the page.

**What every part obeys** (the boundary test of D-14 checks the first four):
1. It imports only `react`, `react-dom`, files in `src/ui/`, and the listed generic modules `../modalLayer.js` (the two dialog shells) and `../BrandMark.jsx` (`CardPage`).
2. It calls no network or storage API.
3. It declares no module-level `let` or `var`, and no module-level mutable container (D-14).
4. It calls no `useState`, `useReducer`, `useContext` or `useSyncExternalStore` (the boundary test's list of allowed uses is empty).
5. It renders exactly the elements, attributes, text and order the code it replaces renders today, adding only its `ui-` classes (`class-map.md` section 3) in front of the screen's classes, which the page passes in. The DOM comparison of D-12 checks it.
6. It has an option only for a use that exists today; each option below names its use.
7. It never moves focus on close and never closes itself: the page decides (CA-64).

Files: one component per file, named as below, each with a short header comment naming story 1.21, K26 and the copies it replaces. `.jsx` for components, `.js` for the hook files and `copyText`.

## 1. `Field` (`src/ui/Field.jsx`)

Replaces: the local `Field` of `SignInPage.jsx` 53, `SetupPage.jsx` 12 and `InvitationPage.jsx` 106; `FieldError` of `MyAccount.jsx` 72 and `TwoStepSetup.jsx` 48; and, as thin wrappers kept in their files with their exported names and signatures (`onChange` still receives the value), `PasswordField` (`TwoStepSetup.jsx` 53), `CodeField` (`TwoStepSetup.jsx` 68) and `SecretField` (`MyAccount.jsx` 245). Also the inline copies with exactly the same DOM: `NewPasswordForm.jsx` 134–144 (confirm), `InvitationPage.jsx` 244 onward where it is the same shape, `InvitePanel.jsx` 212–231 (email, name), `RecoverPage.jsx` 67–80 (code; hint before error, so default order). Not `InvitationPage.jsx` 222–243 or `NewPasswordForm.jsx` 112–133: their wrapper holds the live password-rules list after the error (231–241, 122–132), which `Field` does not render; they keep their markup and get the shared classes by hand (review A1).

Renders, in this order:
```jsx
<div className={`ui-field ${className}`}>
  <label htmlFor={id}>{label}</label>
  <input id={id} ref={inputRef} className="ui-field-control"
    aria-invalid={error ? true : undefined} aria-describedby={described} {...rest}/>
  {/* default: hint then error; hintAfterError: error then hint */}
  {hint && <p id={`${id}-hint`} className={`ui-field-hint ${hintClassName}`}>{hint}</p>}
  {error && <p id={`${id}-error`} className={`ui-field-error ${errorClassName}`}>{error}</p>}
</div>
```
- `described` = `[error ? `${id}-error` : null, hint ? `${id}-hint` : null, describedBy].filter(Boolean).join(' ') || undefined`: the error first, as every replaced copy does.
- **Props:** `id`, `label`, `error` (text or empty), `hint` (text or empty), `describedBy` (extra ids: invitation's rules list, `SecretField`'s), `inputRef`, `className` (the wrapper's screen class, for example `signin-field`), `hintClassName` (`signin-field-hint`, `setup-hint`, `two-step-hint`, `invite-hint`), `errorClassName` (`signin-field-error`, …), `hintAfterError` (set-up only), and every other prop passed unchanged to the `<input>` (`type`, `value`, `onChange`, `autoComplete`, `inputMode`, `readOnly`, `required`, `maxLength`, `pattern`, `spellCheck`, `autoCapitalize`).
- No other option: none of the replaced inputs has a class of its own, and none puts content inside the wrapper after the lines, so neither is an option (rule 6).
- React 19.2 (`package.json`): `ref` could be a plain prop; `inputRef` is kept because every caller passes `inputRef` today.
- Holds nothing; its ids are made from the `id` the page passes.
- **Set-up's calls** (`SetupPage.jsx` 171, 172, 176) pass `type="text"` explicitly, because its local `Field` defaulted the type and the shared one passes props through (review A2).
- **Where the shapes differ and the page keeps its own markup** (listed so a reviewer does not take them for misses; each gets the shared classes by hand from `class-map.md` section 3): MyAccount's profile name (`MyAccount.jsx` 205–221: an unsaved row between, three described-by ids); `CreateProjectForm.jsx` 119–128 (hint and error before the input); Settings' five fields (`SettingsPage.jsx` 547–658: the hint before the input, described-by in another order, the unit span, two-id select labels) and its own `FieldError` (507, a different signature); the two password fields with the rules list (above); Activity's dates and selects (`ActivityPage.jsx` 432–466: one shared error line for two fields); the members' select (`ProjectMembers.jsx` 579–595: a `<select>`, which `Field` does not render); UserDetail's two inputs (846, 859: no `<label>`, labelled by the section heading).

## 2. `Message` (`src/ui/Message.jsx`)

Replaces: the alert hidden while empty at `SignInPage.jsx` 586, `SetupPage.jsx` 167, `InvitationPage.jsx` 212, `InvitePanel.jsx` 247, `RecoverPage.jsx` 46, `ResetPasswordPage.jsx` 131, and `TwoStepSetup.jsx` 42 (`Alert`, which stays as a wrapper with its own focusing effect, as `MyAccount.jsx` imports it).

Renders:
```jsx
<div ref={messageRef} role="alert" tabIndex={-1}
  className={`ui-alert ui-focus-ring ${className}${empty ? ` ${className}-empty` : ''}`} {...rest}>
  {children}
</div>
```
- **Props:** `className` (the screen's alert class: `signin-alert`, `setup-alert`, `invitation-alert`, `invite-alert`, `two-step-alert`), `empty` (the page decides: today `!general.message`, `!line`, `!general`, `!alert.message`), `messageRef`, `children` (text, or the `<span>` with a Try again button or Sign in link the invitation and recovery pages put inside), and other attributes passed through (`data-testid="recover-general"`).
- Holds nothing. Focusing it is the page's (each page's effect stays where it is).

## 3. `CardPage` (`src/ui/CardPage.jsx`)

Replaces: the local `Frame` of `InvitationPage.jsx` 47, `RecoverPage.jsx` 34, `ResetPasswordPage.jsx` 43 (identical) and `SetupPage.jsx` 36 (same elements, its own classes). Sign-in's `Shell` (`SignInPage.jsx` 67) differs and stays.

Renders:
```jsx
<div className={pageClassName}>
  <header className={brandClassName}><BrandMark size={40}/><span>Site Survey Design</span></header>
  <main className={`ui-panel ${cardClassName}`}>{children}</main>
</div>
```
- **Props:** `pageClassName` (`invitation-page`, `setup-page`), `brandClassName` (`invitation-brand`, `setup-brand`), `cardClassName` (`invitation-card`, `setup-card`), `children`. `InvitationPage.jsx` 125 passes its frame to `TwoStepOffer` as a prop: it passes a component defined at module level (for example `function InvitationFrame({ children }) { return <CardPage … >{children}</CardPage>; }`), never one created inside a render, which React would treat as a new type each time and remount (review A9).
- The build checks set-up's frame text against the others before converting it (the brand line must read the same).

## 4. `useFocusOnMount` (`src/ui/useFocusOnMount.js`)

```js
export function useFocusOnMount() {
  const ref = useRef(null);
  useLayoutEffect(() => { ref.current?.focus(); }, []);
  return ref;
}
```
Replaces the three identical definitions (`SetupPage.jsx` 51, `InvitationPage.jsx` 41, `ResetPasswordPage.jsx` 37) and the nine inline `useLayoutEffect(() => { x.current?.focus(); }, [])` copies whose ref is used for nothing else in a way the hook would change: `AccountMenu.jsx` 34, `SignInPage.jsx` 103, `MyAccount.jsx` 487, 560, 850, `TwoStepSetup.jsx` 173, `InvitePanel.jsx` 100 and 263, `CreateProjectForm.jsx` 57. Where the hook is not a drop-in, the build keeps the inline effect and lists it in `evidence.md` (D-5): `InvitePanel.jsx` 100 focuses `refs.current.email`, a member of a refs object the form fills, so it stays; the other eight are drop-ins (the ref the hook returns replaces the `useRef`). The sixteen conditional focus effects (`brownfield.md` section 3.2) stay in their pages.

## 5. `usePageTitle` (`src/ui/usePageTitle.js`)

```js
export function usePageTitle(title, bodyClass, { enabled = true } = {}) {
  useEffect(() => {
    if (!enabled) return undefined;
    if (bodyClass) document.body.classList.add(bodyClass);
    const previous = document.title;
    document.title = title;
    return () => { if (bodyClass) document.body.classList.remove(bodyClass); document.title = previous; };
  }, [title, bodyClass, enabled]);
}
```
Replaces: `useDocumentTitle` of `SignInPage.jsx` 40 (with `enabled`: off inside the session-ended dialog), `InvitationPage.jsx` 26, `RecoverPage.jsx` 22, `ResetPasswordPage.jsx` 23; the inline effects of `SetupPage.jsx` 201–209, `ProjectsPage.jsx` 75–83, `AdministrationPage.jsx` 149–152 with 156–162 (two effects become one call), and `ProjectPage.jsx` 109–114 (`usePageTitle(TEXT.title(projectName), undefined, { enabled: projectName !== null })`, called only for the title: its separate conditional body-class effect at 117–121 stays).
- Holds the title it replaced, in the effect's closure, to put back on leaving (mechanics, CA-64).
- Order inside the effect (class, then title) differs from ProjectsPage's (title, then class) and Administration's (two effects); nothing reads between the two lines, so the result is the same (D-12 checks the title and body class in each state).

## 6. `copyText` (`src/ui/copyText.js`)

```js
// Returns false at once when the browser has no clipboard API, so a page can fail in the same
// handler as today (one render, focus and select inside the click); otherwise a promise of true or
// false.
export function copyText(text) {
  if (!navigator.clipboard?.writeText) return false;
  return navigator.clipboard.writeText(text).then(() => true, () => false);
}
```
Each page: `const pending = copyText(text); if (pending === false) { /* today's failure path, unchanged */ return; } const ok = await pending;` Today the missing-API case throws synchronously inside the `try`, so `setCopy('idle')` and `setCopy('failed')` batch into one render and the fallback's `focus()` and `select()` run inside the click; awaiting a plain `false` would split them (review A5).
Replaces the check and `writeText` of `InvitePanel.jsx` 265–277, `ResetLinkPanel.jsx` 24–36 and `TwoStepSetup.jsx` 129–142. Each page keeps its state (`setCopy`), its words, its fallback (focus and select the link, `selectText`), and TwoStepSetup its stale-attempt guard: `const ok = await copyText(text); if (mine !== attempt.current) return; …`. The order of `setCopy('idle')` before the copy is kept in each page.

## 7. `ModalDialog` (`src/ui/ModalDialog.jsx`): the native modal that isolates the page

Replaces: the mechanics of `AccountModal` (`TwoStepRequiredDialog.jsx` 55–135; used by the two-step-required dialog and the offer after sign-in) and of the session-ended dialog (`main.jsx` 234–367). The two copies are the same code today (`brownfield.md` section 4), so nothing changes in behaviour.

Renders, through `createPortal(…, document.body)`:
```jsx
<dialog ref={element} className={`ui-dialog-backdrop ui-dialog-backdrop-solid ${className}`} data-testid={testId}
  aria-modal="true" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}
  closedby="none" onCancel={(event) => event.preventDefault()}>
  <div className={`ui-dialog ${cardClassName}`}>{children}</div>
</dialog>
```
- **Props:** `className` (`signin-dialog-backdrop`, `two-step-modal-backdrop`), `cardClassName` (`signin-dialog`, `two-step-modal`), `testId` (`session-ended`, `two-step-required`, `two-step-offer`), `labelledBy` or `label` (the offer uses `aria-label`), `headingRef` (the element focused on open, on reopen and when nothing is focusable), `resumeOnClose` (a function the page passes; at close the shell calls `layer.close({ resume: resumeOnClose?.() === true })`; used by the session-ended dialog's `closingSignedIn`), `onClosed({ previous })` (called after the layer has closed, with the element that had focus when the dialog opened: the session-ended page puts focus back on it when it is still connected; the two-step wrapper calls `focusPageHeading()` when `closingDone?.() === true`), `children`.
- **Mechanics it holds** (CA-64): its layer handle from `openLayer({ element, isolate: true })`; the `<dialog>`'s open state (`showModal()`, falling back to `setAttribute('open', '')`; reopened on `close` with focus on the heading while mounted; closed on unmount); the element focused before it opened (R2 names this as allowed); the focusable list, read when Tab is pressed.
- **Keys**, exactly as both copies today: a document `keydown` listener in the capture phase, registered in a `useEffect` with `[]`; a bubble-phase listener on the element that stops propagation; nothing when the layer is not on top (`!layer.current?.isTop()`); a key whose target is outside the dialog is stopped; Escape is prevented and stopped and does nothing; Tab and Shift+Tab wrap with the trap of `main.jsx` 290–301 (out-of-order focus and focus outside both handled; nothing focusable: prevent and focus the heading).
- **Focusable list:** `'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'`, one constant in `src/ui/focusable.js`, shared with `PanelDialog`.
- **Stays in the pages:** the two-step wrapper keeps the name `AccountModal` (props unchanged for its two callers), the `closesOthers` event (dispatched in its own layout effect), `focusPageHeading` and `closingDone`; the session-ended page keeps the sign-in module loading, retry and `closingSignedIn`.
- **Timing check:** child layout effects run before the parent's. The shell opens the layer, the dialog and the heading focus in its own layout effect; the two-step wrapper's `closesOthers` dispatch then comes after the heading focus, where today it comes just before it (`TwoStepRequiredDialog.jsx` 77, then 78). The listeners (`AccountMenu.jsx` 163–166, `AdministrationPage.jsx` 190–194) focus elements that are already inert by then, so focus stays on the dialog's heading, as today; D-16 adds an assertion of it (review A7).
- **Latest values:** `resumeOnClose` and `onClosed` are read through refs updated on each render, as `AccountModal` reads `closingDone` today (59–60, 85), so the shell never calls a stale function (review A8).

## 8. `PanelDialog` (`src/ui/PanelDialog.jsx`): the panel over the page

Replaces: the panel mechanics of the invite panel (`InvitePanel.jsx` 339–390) and My account (`MyAccount.jsx` 867–1015).

Renders (in place: each page keeps its own `createPortal`, as both do today, `InvitePanel.jsx` 370, `MyAccount.jsx` 1002):
```jsx
<div className={`ui-dialog-backdrop ui-dialog-backdrop-dim ${className}`}>
  <div ref={panel} className={`ui-panel ui-panel-raised ${panelClassName}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
    {children}
  </div>
</div>
```
- **Props:** `className` (`invite-backdrop`, `my-account-backdrop`), `panelClassName` (`invite-panel`, `my-account-panel`), `labelledBy`, `onRequestClose` (called on Escape; the page closes or not: My account refuses while a request runs), `onResume` (My account's reload when the layer above closes with resume; passed to `openLayer`), `children`.
- **Mechanics it holds:** its layer handle from `openLayer({ element: panel, onResume })` (not isolating), the focusable list read on Tab, and the latest `onRequestClose` in a ref, so the key listener is registered once.
- **Keys:** a document `keydown` listener in the capture phase; nothing when `layer && !layer.isTop()`; Escape: prevent, stop, call `onRequestClose()`; Tab and Shift+Tab: My account's trap (`MyAccount.jsx` 884–898: focus outside the panel and out-of-order focus inside it are brought back; nothing focusable: nothing done). Registered in a `useLayoutEffect` with `[]` (D-11).
- **What changes, and only this** (D-11, D-21): the invite panel's trap now also handles out-of-order focus inside the panel, as My account's does (it already brings back focus from outside, `InvitePanel.jsx` 361–363; no out-of-order element sits before its first or after its last item, so nothing a user can do changes); both panels use the longer focusable list (neither contains a `select` or `textarea`; checked by search at `8edcf38`); My account's key handler is registered in a layout effect instead of a passive one; the invite panel's is registered once instead of on each `onClose` change.
- **Stays in the pages:** initial focus (My account's heading through `useFocusOnMount`; the invite panel's Email field and result heading); focus on close (`AccountMenu.jsx` 163–166, `AdministrationPage.jsx` 190–194); My account's busy-gated close; both pages' `TWO_STEP_DIALOG_OPENED_EVENT` listeners; the invite panel's close on demotion; the "is a dialog open" checks on `[aria-modal="true"]` in eight pages (every shell keeps `aria-modal="true"`).

## Not shared (CA-63, R3, D-5)

`StateChip` (two definitions with different props; story 3.3 owns statuses), `confirmSignOut` (business), `RuleIcon` (the password rules), the twelve `retry` functions, a `Button` component, a popover, the status lines and failure blocks (written several ways), the "live" ref pattern, the `requestFocus` layout-effect pattern of seven Administration screens, the `headingAndDetail` helper, the hidden username inputs, the Settings `FieldError`, the Settings Remove key dialog (D-10). `brownfield.md` section 3.7 lists where each repeats; none is in CA-63's approved list, and the Settings recount adds no component (D-6).
