import { useLayoutEffect, useRef, useState } from 'react';
import { normalisePassword } from '../../shared/setup.ts';
import { ACCEPT_FIELD_MESSAGES, ruleItems } from './invitationRules.js';
import { AnnouncedLine, Field } from '../ui/Field.jsx';

// Story 1.11's new-password form (S-27; D-7), taken out of `ResetPasswordPage.jsx` unchanged so the
// recovery page (story 1.13, spec 4; D-9) uses the same fields, rules, messages and button: New
// password, New password again, story 1.4's rules against the account's email, and Set password
// (Setting… while sending). The reset page renders the same markup as before, its element ids
// included (`idPrefix` "reset").

/** The form's fields, in page order: the order a field check's focus follows. */
export const NEW_PASSWORD_FIELDS = ['password', 'passwordAgain'];

function RuleIcon({ met }) {
  return met ? (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3 3 7-7"/></svg>
  ) : (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="5"/></svg>
  );
}

/**
 * The page's field checks (story 1.11, D-7): story 1.4's password rules against the account's email
 * and the repeated field, with story 1.4's lines. A password that breaks a listed rule is not sent.
 */
function checkFields(values, email) {
  const errors = {};
  const [length, notEmail] = ruleItems(values.password, email);
  if (!length.met) errors.password = ACCEPT_FIELD_MESSAGES.password;
  else if (!notEmail.met) errors.password = ACCEPT_FIELD_MESSAGES.passwordIsEmail;
  if (normalisePassword(values.passwordAgain) !== normalisePassword(values.password)) errors.passwordAgain = ACCEPT_FIELD_MESSAGES.passwordAgain;
  return errors;
}

/**
 * The form. `onAttempt()` is called as each Set password begins (the page clears its own line);
 * `onSubmit(password)` sends the password as typed, once, while the button is held, and resolves to
 * an outcome: `{ kind: 'field', field: 'password' }` (the server refused the password; `tooCommon`
 * for one too easy to guess, story 12.2) is shown on the field here; any other is passed to `onOutcome(outcome)` once sending has ended. `onSubmit` must
 * resolve, never reject: both pages' clients map every failure, no answer included, to an outcome.
 */
export function NewPasswordForm({ email, idPrefix, onAttempt, onSubmit, onOutcome }) {
  const [values, setValues] = useState({ password: '', passwordAgain: '' });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const refs = useRef({});
  // A field to focus once its error is drawn, `{ field }` (a new object each time, so the same field
  // again moves focus again): a layout effect, so the error its aria-describedby names exists when
  // focus arrives (story 1.11, SPEC Constraints; whole-story review, finding 7).
  const [fieldFocus, setFieldFocus] = useState(null);
  useLayoutEffect(() => { if (fieldFocus) refs.current[fieldFocus.field]?.focus(); }, [fieldFocus]);

  const rules = ruleItems(values.password, email);
  const ids = {
    password: `${idPrefix}-password`,
    passwordError: `${idPrefix}-password-error`,
    rules: `${idPrefix}-rules`,
    passwordAgain: `${idPrefix}-password-again`,
  };

  const change = (field) => (event) => {
    const value = event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  async function send() {
    if (inFlight.current) return;
    onAttempt?.();
    const found = checkFields(values, email);
    setErrors(found);
    const first = NEW_PASSWORD_FIELDS.find((field) => found[field]);
    if (first) { setFieldFocus({ field: first }); return; }
    inFlight.current = true;
    setSending(true);
    let result;
    try {
      // The password as typed: the server normalises it.
      result = await onSubmit(values.password);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    if (result?.kind === 'field') {
      setErrors({ password: result.tooCommon ? ACCEPT_FIELD_MESSAGES.passwordTooCommon : ACCEPT_FIELD_MESSAGES.passwordServer });
      setFieldFocus({ field: 'password' });
      return;
    }
    onOutcome(result);
  }

  function submit(event) {
    event.preventDefault();
    send();
  }

  const passwordError = errors.password
    && <p id={ids.passwordError} className="ui-field-error invitation-field-error">{errors.password}</p>;
  // Story 12.2: the refusal of a password too easy to guess is drawn inside a live region that is on the page
  // before the reply, so a screen reader is told of it also with the focus already in the field.
  const announced = errors.password === ACCEPT_FIELD_MESSAGES.passwordTooCommon;

  return (
    // Both password fields are marked required for assistive technology; `noValidate` keeps the
    // page's own checks and messages, with no browser bubble (pull request 23, review round 1).
    // While a password is being sent both fields are read-only, not disabled, so focus stays where it
    // is and the password sent is the one shown (pull request 25, review round 1).
    <form className="invitation-form" noValidate onSubmit={submit}>
      {/* The email beside the new password, so a password manager saves the pair. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden/>
      <div className="ui-field invitation-field">
        <label htmlFor={ids.password}>New password</label>
        <input
          id={ids.password} className="ui-field-control" type="password" autoComplete="new-password" required
          ref={(element) => { refs.current.password = element; }}
          readOnly={sending} value={values.password} onChange={change('password')}
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={[errors.password ? ids.passwordError : null, ids.rules].filter(Boolean).join(' ')}
        />
        <AnnouncedLine announce={announced}>{passwordError}</AnnouncedLine>
        <div aria-live="polite">
          <ul id={ids.rules} className="invitation-rules" aria-label="Password rules">
            {rules.map((rule) => (
              <li key={rule.id} className="invitation-rule" data-rule={rule.id} data-met={rule.met ? 'true' : 'false'}>
                <RuleIcon met={rule.met}/>
                <span>{rule.label}</span>
                <span className="invitation-rule-state">{rule.state}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Field
        id={ids.passwordAgain} label="New password again" type="password" autoComplete="new-password" required
        inputRef={(element) => { refs.current.passwordAgain = element; }}
        readOnly={sending} value={values.passwordAgain} onChange={change('passwordAgain')}
        error={errors.passwordAgain} className="invitation-field" errorClassName="invitation-field-error"
      />
      <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill invitation-button" aria-disabled={sending ? true : undefined}>
        {sending ? 'Setting…' : 'Set password'}
      </button>
    </form>
  );
}
