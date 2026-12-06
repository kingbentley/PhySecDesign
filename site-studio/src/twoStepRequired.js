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
 * The window event raised as the set-up-only dialog opens: My account (and any other dialog of the
 * page that listens) closes, so the dialog is the only one open (D-17).
 */
export const TWO_STEP_DIALOG_OPENED_EVENT = 'site-survey-design:two-step-dialog-opened';

/** Raises `TWO_STEP_SETUP_REQUIRED_EVENT` when `body` is a `two_step_setup_required` refusal; otherwise does nothing. */
export function noteTwoStepSetupRequired(body) {
  if (body?.error?.code !== 'two_step_setup_required') return;
  const target = globalThis.window;
  if (typeof target?.dispatchEvent !== 'function') return;
  target.dispatchEvent(new Event(TWO_STEP_SETUP_REQUIRED_EVENT));
}
