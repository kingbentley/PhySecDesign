// The shared request-layer hook for a session that must set up two-step verification first (story
// 1.11, spec 7; D-16, D-17). The access gate refuses every gated request but set-up's from such a
// session with `two_step_setup_required`; each signed-in client calls `noteTwoStepSetupRequired` with
// the parsed reply body, one line after the refusal is parsed, and keeps its own outcome as it was.
// The page (main.jsx) listens for the window event this raises and turns it into one session read,
// which opens the set-up-only dialog. A refused request is never sent again (standing rule 11).
//
// No imports, so `tests/` loads it under `node --test`, and the prototype's bundle stays small.

/** The window event raised for a `two_step_setup_required` refusal. */
export const TWO_STEP_SETUP_REQUIRED_EVENT = 'site-survey-design:two-step-setup-required';

/**
 * The window event raised as the set-up-only dialog opens: My account and the invite panel listen
 * and close, so the dialog is the only one open (D-17).
 */
export const TWO_STEP_DIALOG_OPENED_EVENT = 'site-survey-design:two-step-dialog-opened';

/**
 * The window event raised once two-step verification is found off, or fresh recovery codes were shown (story 12.1): the
 * page's line that it may be on and its codes cannot be shown no longer holds. `detail.since` is the page's time when
 * what found it began, so that a read already on its way does not take away a line that came after it.
 */
export const TWO_STEP_SETTLED_EVENT = 'site-survey-design:two-step-settled';

/** Raises `TWO_STEP_SETTLED_EVENT` for what began at `since` (`performance.now()`). */
export function noteTwoStepSettled(since) {
  window.dispatchEvent(new CustomEvent(TWO_STEP_SETTLED_EVENT, { detail: { since } }));
}

/** Raises `TWO_STEP_SETUP_REQUIRED_EVENT` when `body` is a `two_step_setup_required` refusal; otherwise does nothing. */
export function noteTwoStepSetupRequired(body) {
  if (body?.error?.code !== 'two_step_setup_required') return;
  const target = globalThis.window;
  if (typeof target?.dispatchEvent !== 'function') return;
  target.dispatchEvent(new Event(TWO_STEP_SETUP_REQUIRED_EVENT));
}
