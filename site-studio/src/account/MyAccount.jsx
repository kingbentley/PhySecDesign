import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Warning, X } from '@phosphor-icons/react';
import { REFUSALS } from '../../shared/refusal.ts';
import { normaliseCode } from '../../shared/twoStep.ts';
import { readSession } from '../admin/setupState.js';
import { postSessionChange } from '../sessionChannel.js';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { TWO_STEP_DIALOG_OPENED_EVENT, noteTwoStepSettled } from '../twoStepRequired.js';
import { ruleItems } from '../admin/invitationRules.js';
import AccessTokens from './AccessTokens.jsx';
import TwoStepSetup, { Alert, CodeField, Heading, PasswordField, RecoveryCodes } from './TwoStepSetup.jsx';
import { TWO_STEP_MESSAGES, freshRecoveryCodes, readTwoStepState, recoveryCodesLeftLine, turnOffTwoStep } from './twoStepClient.js';
import {
  ACCOUNT_MESSAGES,
  addressLine,
  changePassword,
  checkName,
  checkPasswordFields,
  deviceLine,
  lastUsedLine,
  passwordChangedLine,
  readAccount,
  saveName,
  signOutOthers,
  signedOutOthersLine,
} from './accountClient.js';
import { Field } from '../ui/Field.jsx';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import './account.css';

// My account (S-29; story 1.5, spec 7, D-1; story 1.6, spec 6, D-18): a dialog from the account
// menu with, in UX 17.3's order, Profile (the name, the email read only), Password, Two-step
// verification and Where you're signed in, and last Access tokens (story 1.19), which reads its own
// list (AccessTokens.jsx). It reads the account (`GET /api/v1/account`, which fills
// Profile and the session list), the two-step state and the session (for the installation's name in
// a fresh set's file, and the role) when it opens, and after each change. Every account change sends the
// `accountId` the dialog shows (D-8). Recovery codes are shown once: closing the dialog unmounts them.
//
// Making fresh codes or turning two-step verification off tells the other tabs, where codes still shown
// say they ended (SCRUM-294); the dialog does not read again on focus.

const QUIET = { message: '', at: 0 };
// The two-step views that the resume after a same-account sign-in in place leaves on screen: what
// they hold (a key being set up, a typed password, codes not yet saved) is the person's (spec 7a2).
const KEPT_VIEWS = new Set(['setup', 'fresh', 'codes', 'off']);
// The unsaved name's state beside the field (story 1.6, spec 8; D-14).
const NOT_SAVED = 'Not saved yet.';

// Story 1.11 (spec 7, D-18; wording.md): the two-step section's line while an administrator requires
// it, and the chip's third value, as in Users (D-19).
const REQUIRED_LINE = 'Required by an administrator.';
const REQUIRED_CHIP = 'Required but not set up';
// Read to assistive technology just before the chip, whose label alone does not say what it is about
// (the section's heading, wording.md; as the user's detail names its chip, spec 5). Outside the chip,
// so the chip's own text stays its label.
const CHIP_PREFIX = 'Two-step verification: ';

/**
 * The two-step chip: On, Off, or (story 1.11, D-18) Required but not set up while required and off;
 * a label and a shape, never colour alone (standing rule 3). The warning triangle is Users' shape.
 */
function StateChip({ on, required = false }) {
  const kind = on ? 'on' : required ? 'required' : 'off';
  let shape;
  if (kind === 'on') shape = <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.5 8.2l2.3 2.3 4.7-4.8" fill="none" stroke="#fff" strokeWidth="2"/></svg>;
  else if (kind === 'required') shape = <Warning size={16} weight="fill" aria-hidden="true" data-shape="warning"/>;
  else shape = <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2"/></svg>;
  return (
    <span className={`ui-chip two-step-chip two-step-chip-${kind}`} data-testid="two-step-chip" data-state={kind}>
      {shape}{kind === 'on' ? 'On' : kind === 'required' ? REQUIRED_CHIP : 'Off'}
    </span>
  );
}

/** A field's message under it, named by the field's `aria-describedby`. */
function FieldError({ id, error }) {
  return error ? <p id={id} className="ui-field-error two-step-field-error">{error}</p> : null;
}

/**
 * A status line (`role="status"`): what a change did. With `focusOnShow`, a new message takes focus
 * in the same task that shows it (a layout effect), for a change whose button goes with it.
 */
function StatusLine({ status, focusOnShow = false, testId }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (focusOnShow && status.message) ref.current?.focus(); }, [status, focusOnShow]);
  return (
    <p ref={ref} tabIndex={-1} role="status" className="ui-focus-target account-status" data-testid={testId}>{status.message}</p>
  );
}

/** The unsaved state's shape beside its label (standing rule 3): a ring with a gap, never colour alone. */
function UnsavedShape() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
      <circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 2"/>
    </svg>
  );
}

/**
 * Profile: the name (1 to 80 characters) and the email, read only (CAP-1). `onSessionLost` takes a
 * refusal as not signed in (E1: a session read first, then the line it resolves to, if any, by the
 * form); `onWrongAccount` reads the session after an `account_changed` refusal (E11).
 *
 * Story 1.6, spec 8 (D-14): what is typed is pending input, held by the page above My account
 * (`pendingInput`): its `value` is the unsaved name or null, `changed(value, saved)` is told of each
 * change of the field, `saved(sent)` when a name was saved, `discarded()` on "Discard change", and
 * `shown(true|false)` while this section is mounted. So closing My account keeps it, and a sign-out
 * that removes it resets the field to the saved name. Without `pendingInput` it is kept here only.
 *
 * Story 12.1: after `may_have_been_saved`, `onUnsettled()` reads the account again. Any read that began after that reply
 * settles it, whichever section asked for it: `account.read` numbers the reads as they begin and `readsBegun()` is the
 * last number given. A name found saved is no longer unsaved; until then the field does not say that it is not saved.
 */
function ProfileSection({ account, headingRef, onSaved, onUnsettled, readsBegun, onSessionLost, onWrongAccount, onBusy, pendingInput }) {
  const headingId = useId();
  const fieldId = useId();
  const fieldRef = useRef(null);
  // The field shows the unsaved name when there is one, else the account as read.
  const [localName, setLocalName] = useState(null);
  const held = pendingInput ? pendingInput.value ?? null : localName;
  const name = held ?? account.name;
  const pendingNow = useRef(pendingInput);
  pendingNow.current = pendingInput;
  useEffect(() => {
    pendingNow.current?.shown?.(true);
    return () => pendingNow.current?.shown?.(false);
  }, []);
  // While Save name is pending, an edit is held whatever it is: the name it would be compared with is
  // about to change. The latest edit is compared with the saved name once the request settles (pull
  // request 14, review round 1).
  // So it is while it is not known whether a name was saved (`unsettled`: the names sent, and the reads begun before).
  const saving = useRef(false);
  const [unsettled, setUnsettled] = useState(null);
  const setName = (value) => {
    const saved = saving.current || unsettled ? null : account.name;
    if (pendingNow.current) pendingNow.current.changed(value, saved);
    else setLocalName(value === saved ? null : value);
  };
  // After the request settles: the pending edit goes when it equals `name` (compare and delete).
  const settle = (name) => {
    if (pendingNow.current) pendingNow.current.saved(name);
    else setLocalName((current) => (current === name ? null : current));
  };
  const [error, setError] = useState('');
  const [alert, setAlert] = useState(QUIET);
  const [status, setStatus] = useState(QUIET);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // A read, also the first after My account was closed and opened again, may find the held name saved, as the server
  // trims it: the menu then shows it too. Other reads compare it as typed, since a space may be the start of a word.
  const opened = useRef(true);
  useEffect(() => {
    if (saving.current || (unsettled && account.read <= unsettled.since)) return;
    setUnsettled(null);
    const trims = unsettled !== null || opened.current;
    opened.current = false;
    const saved = held !== null && (trims ? held.trim() : held) === account.name;
    if (saved) settle(held);
    if (saved || unsettled?.sent.includes(account.name)) onWrongAccount();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when an account is shown or a save ends, never as the person types
  }, [account, unsettled, sending]);
  // One of the names it may be now: not known to be unsaved.
  const notKnown = unsettled !== null && held !== null && [account.name, ...unsettled.sent].includes(held.trim());

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const fault = checkName(name);
    setError(fault);
    if (fault) { fieldRef.current?.focus(); return; }
    inFlight.current = true;
    saving.current = true;
    setSending(true);
    onBusy(true);
    setAlert(QUIET);
    setStatus(QUIET);
    let result;
    let lost = null;
    try {
      result = await saveName({ accountId: account.accountId, name });
      // Nothing is shown until the session read answers; the form stays busy meanwhile (E1).
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
      if (result.kind === 'noAnswer') {
        saving.current = false;
        const since = readsBegun();
        setUnsettled((earlier) => ({ sent: [...(earlier?.sent ?? []), name.trim()], since }));
        setAlert({ message: result.message, at: Date.now() });
        await onUnsettled();
      }
    } finally {
      inFlight.current = false;
      saving.current = false;
      setSending(false);
      onBusy(false);
    }
    if (result.kind === 'saved') {
      // The entry goes only while it still holds what was sent, or the name as stored (compare and
      // delete, ruling 4); an edit typed while the save was pending stays (review round 1).
      setUnsettled(null);
      settle(name);
      if (result.name !== name) settle(result.name);
      setStatus({ message: ACCOUNT_MESSAGES.nameSaved, at: Date.now() });
      onSaved(result.name);
      return;
    }
    if (result.kind === 'noAnswer') return;
    // Not saved: an edit typed back to the saved name while the request was pending is nothing unsaved.
    if (!unsettled) settle(account.name);
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    if (result.kind === 'field') {
      setError(ACCOUNT_MESSAGES.nameField);
      fieldRef.current?.focus();
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
  }

  function discard() {
    if (pendingNow.current) pendingNow.current.discarded();
    else setLocalName(null);
    setError('');
    fieldRef.current?.focus();
  }

  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const unsavedId = `${fieldId}-unsaved`;
  return (
    <section className="account-section" data-testid="account-profile" aria-labelledby={headingId}>
      <h3 id={headingId} ref={headingRef} tabIndex={-1} className="ui-focus-target two-step-section-heading">Profile</h3>
      <Alert alert={alert}/>
      <form className="two-step-form" noValidate onSubmit={submit}>
        <div className="ui-field two-step-field">
          <label htmlFor={fieldId}>Name</label>
          <input
            id={fieldId} ref={fieldRef} className="ui-field-control" type="text" autoComplete="name" value={name}
            onChange={(event) => { setName(event.target.value); setError(''); setStatus(QUIET); }}
            aria-invalid={error ? true : undefined}
            aria-describedby={[error ? errorId : null, held !== null && !notKnown ? unsavedId : null, hintId].filter(Boolean).join(' ')}
          />
          {held !== null && (
            <div className="account-unsaved-row">
              {!notKnown && <p id={unsavedId} className="account-unsaved" data-testid="account-name-unsaved"><UnsavedShape/>{NOT_SAVED}</p>}
              <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={discard}>Discard change</button>
            </div>
          )}
          <p id={hintId} className="ui-field-hint two-step-hint">{ACCOUNT_MESSAGES.nameHint}</p>
          <FieldError id={errorId} error={error}/>
        </div>
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Saving…' : 'Save name'}</button>
        </div>
        <StatusLine status={status} testId="account-name-status"/>
      </form>
      <div className="account-email">
        <p className="two-step-text" data-testid="account-email">Email: {account.email}</p>
        <p className="ui-field-hint two-step-hint">{ACCOUNT_MESSAGES.emailNote}</p>
      </div>
    </section>
  );
}

/** A rule's shape in the live rule list (story 1.4's invitation page, D-11): a tick when met, a ring when not. */
function RuleIcon({ met }) {
  return met ? (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3 3 7-7"/></svg>
  ) : (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="5"/></svg>
  );
}

/** One of the password form's fields. */
function SecretField({ id, label, autoComplete, value, onChange, error, inputRef, describedBy, readOnly, announceError }) {
  return (
    <Field
      id={id} label={label} inputRef={inputRef} type="password" autoComplete={autoComplete} value={value}
      onChange={(event) => onChange(event.target.value)} readOnly={readOnly} announceError={announceError}
      error={error} describedBy={describedBy} className="two-step-field" errorClassName="two-step-field-error"
    />
  );
}

const PASSWORD_FIELDS = ['currentPassword', 'newPassword', 'newPasswordAgain'];
const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '', newPasswordAgain: '' };

/**
 * Password: the current one and the new one twice (CAP-2, D-5). Only the new password is sent once.
 * `onSessionLost` and `onWrongAccount` as for Profile: a second change in flight answers not signed
 * in, and E1's read then finds the same account (the renewed-meanwhile line).
 */
function PasswordSection({ account, onChanged, onUnsettled, onSessionLost, onWrongAccount, onSessionChanging, onBusy }) {
  const headingId = useId();
  const baseId = useId();
  const rulesId = `${baseId}-rules`;
  const refs = { currentPassword: useRef(null), newPassword: useRef(null), newPasswordAgain: useRef(null) };
  const [values, setValues] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(QUIET);
  const [status, setStatus] = useState(QUIET);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const rules = ruleItems(values.newPassword, account.email);
  // A field to focus for its error line, `{ field }` (a new object each time): focused once the line is drawn, so
  // the line its aria-describedby names exists as focus arrives (story 12.2).
  const [fieldFocus, setFieldFocus] = useState(null);
  useLayoutEffect(() => { if (fieldFocus) refs[fieldFocus.field].current?.focus(); }, [fieldFocus]); // eslint-disable-line react-hooks/exhaustive-deps -- the refs do not change
  // An earlier change got no answer (story 12.2): its line stays, or comes back, beside a refusal of a later one's
  // fields, until a change succeeds.
  const mayHaveChanged = useRef(false);

  const change = (field) => (value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setStatus(QUIET);
  };

  async function submit(event) {
    event.preventDefault();
    // One change at a time: the button is disabled while one is pending (D-5).
    if (inFlight.current) return;
    const found = checkPasswordFields(values, account.email);
    setErrors(found);
    const first = PASSWORD_FIELDS.find((field) => found[field]);
    if (first) { setFieldFocus({ field: first }); return; }
    inFlight.current = true;
    setSending(true);
    // Close and Escape wait for the reply, as for the two-step changes: its line says what happened.
    onBusy(true);
    setAlert((current) => (mayHaveChanged.current && current.message === ACCOUNT_MESSAGES.passwordNoAnswer ? current : QUIET));
    setStatus(QUIET);
    let result;
    let lost = null;
    // The change rotates this session's token (D-5): a session read in flight across it is from an
    // older generation and ignored, both when it is sent and when its reply is applied (ruling 1).
    onSessionChanging();
    try {
      try {
        result = await changePassword({ accountId: account.accountId, currentPassword: values.currentPassword, newPassword: values.newPassword });
      } finally {
        onSessionChanging();
      }
      // After the reply is applied, so E1's read is not retired by it; the form stays busy.
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy(false);
    }
    if (result.kind === 'done') {
      mayHaveChanged.current = false;
      setAlert(QUIET);
      setValues(EMPTY_PASSWORDS);
      setErrors({});
      setStatus({ message: passwordChangedLine(result.sessionsEnded), at: Date.now() });
      onChanged();
      return;
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    if (result.kind === 'field') {
      const message = result.message
        ?? (result.field === 'newPassword' ? ACCOUNT_MESSAGES.newPasswordServer : ACCOUNT_MESSAGES.currentPasswordField);
      const field = result.field === 'newPassword' ? 'newPassword' : 'currentPassword';
      setErrors({ [field]: message });
      // Another line may have taken its place meanwhile (a wait, a busy server): it is said again. The field's
      // focus, set after the alert's, wins.
      if (mayHaveChanged.current) {
        setAlert((current) => (current.message ? current : { message: ACCOUNT_MESSAGES.passwordNoAnswer, at: Date.now() }));
      }
      setFieldFocus({ field });
      return;
    }
    // No answer, or one that does not say: the change may have been made and other sessions ended, so
    // the list is read again.
    if (result.kind === 'noAnswer') {
      mayHaveChanged.current = true;
      onUnsettled();
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
  }

  return (
    <section className="account-section" data-testid="account-password" aria-labelledby={headingId}>
      <h3 id={headingId} tabIndex={-1} className="ui-focus-target two-step-section-heading">Password</h3>
      <p className="two-step-text">{ACCOUNT_MESSAGES.passwordIntro}</p>
      <p className="two-step-text">{ACCOUNT_MESSAGES.tokensKeepWorking}</p>
      <Alert alert={alert}/>
      <form className="two-step-form" noValidate onSubmit={submit} data-testid="account-password-form">
        <input type="email" name="username" autoComplete="username" value={account.email} readOnly hidden/>
        <SecretField
          id={`${baseId}-current`} label="Current password" autoComplete="current-password" readOnly={sending}
          value={values.currentPassword} onChange={change('currentPassword')} error={errors.currentPassword} inputRef={refs.currentPassword}
        />
        <SecretField
          id={`${baseId}-new`} label="New password" autoComplete="new-password" readOnly={sending}
          value={values.newPassword} onChange={change('newPassword')} error={errors.newPassword} inputRef={refs.newPassword} describedBy={rulesId}
          announceError={errors.newPassword === ACCOUNT_MESSAGES.newPasswordTooCommon}
        />
        <div aria-live="polite">
          <ul id={rulesId} className="account-rules" aria-label="Password rules">
            {rules.map((rule) => (
              <li key={rule.id} className="account-rule" data-rule={rule.id} data-met={rule.met ? 'true' : 'false'}>
                <RuleIcon met={rule.met}/>
                <span>{rule.label}</span>
                <span className="account-rule-state">{rule.state}</span>
              </li>
            ))}
          </ul>
        </div>
        <SecretField
          id={`${baseId}-again`} label="New password again" autoComplete="new-password" readOnly={sending}
          value={values.newPasswordAgain} onChange={change('newPasswordAgain')} error={errors.newPasswordAgain} inputRef={refs.newPasswordAgain}
        />
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Changing…' : 'Change password'}</button>
        </div>
        <StatusLine status={status} testId="account-password-status"/>
      </form>
    </section>
  );
}

/** "This device": a filled dot and the label (standing rule 3). */
function ThisDeviceChip() {
  return (
    <span className="ui-chip account-chip" data-testid="account-this-device">
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="currentColor"/></svg>
      {ACCOUNT_MESSAGES.thisDevice}
    </span>
  );
}

/**
 * Where you're signed in: each live session, the current first (CAP-3), and "Sign out everywhere
 * else" (CAP-4). `onSessionLost` and `onWrongAccount` as for Profile.
 */
function SessionsSection({ account, onChanged, onUnsettled, onSessionLost, onWrongAccount, onSessionChanging, onBusy }) {
  const headingId = useId();
  const [alert, setAlert] = useState(QUIET);
  const [status, setStatus] = useState(QUIET);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const now = Date.now();
  const others = account.sessions.some((session) => !session.current);

  async function signOutElsewhere() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    onBusy(true);
    setAlert(QUIET);
    setStatus(QUIET);
    let result;
    let lost = null;
    // The current session is given a new token (D-7): as for a password change (ruling 1).
    onSessionChanging();
    try {
      try {
        result = await signOutOthers({ accountId: account.accountId });
      } finally {
        onSessionChanging();
      }
      // After the reply is applied, as for a password change; the button stays busy.
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy(false);
    }
    if (result.kind === 'done') {
      // The other rows go at once; the line saying what happened takes focus.
      setStatus({ message: signedOutOthersLine(result.sessionsEnded), at: Date.now() });
      onChanged();
      return;
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    // A refusal or no answer may follow a sign-out the server made: the list is read again.
    onUnsettled();
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
  }

  return (
    <section className="account-section" data-testid="account-sessions-section" aria-labelledby={headingId}>
      <h3 id={headingId} tabIndex={-1} className="ui-focus-target two-step-section-heading">Where you&apos;re signed in</h3>
      <Alert alert={alert}/>
      <ul className="account-sessions" data-testid="account-sessions">
        {account.sessions.map((session, index) => (
          // A session has no identifier on the page (D-8): its place in the list keys it.
          <li key={index} className="account-session" data-current={session.current ? 'true' : 'false'}>
            <div className="account-session-device">
              <span data-line="device">{deviceLine(session.device)}</span>
              {session.current && <ThisDeviceChip/>}
            </div>
            <p className="two-step-text" data-line="last-used">{lastUsedLine(session.lastUsedAt, { current: session.current, now })}</p>
            <p className="two-step-text" data-line="address">{addressLine(session)}</p>
          </li>
        ))}
      </ul>
      {others ? (
        <>
          <p className="two-step-text">{ACCOUNT_MESSAGES.tokensKeepWorking}</p>
          <div className="two-step-row">
            <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={signOutElsewhere} aria-disabled={sending ? true : undefined}>
              {sending ? 'Signing out…' : 'Sign out everywhere else'}
            </button>
          </div>
        </>
      ) : (
        <p className="two-step-text">{ACCOUNT_MESSAGES.onlyThisDevice}</p>
      )}
      <StatusLine status={status} focusOnShow testId="account-sessions-status"/>
    </section>
  );
}

/** "Make fresh recovery codes": the password and a current code (CAP-13). */
function FreshCodesForm({ accountId, email, onCodes, onCancel, onSessionLost, onWrongAccount, onBusy }) {
  const passwordRef = useFocusOnMount();
  const codeRef = useRef(null);
  const [values, setValues] = useState({ password: '', code: '' });
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(QUIET);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const change = (field) => (value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors({});
  };

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const found = {};
    if (values.password.length === 0) found.password = TWO_STEP_MESSAGES.passwordField;
    const code = normaliseCode(values.code);
    if (code === null) found.code = TWO_STEP_MESSAGES.codeField;
    setErrors(found);
    if (found.password) { passwordRef.current?.focus(); return; }
    if (found.code) { codeRef.current?.focus(); return; }
    inFlight.current = true;
    setSending(true);
    onBusy(true);
    setAlert(QUIET);
    let result;
    let lost = null;
    const since = performance.now();
    try {
      result = await freshRecoveryCodes({ accountId, password: values.password, code });
      // Nothing is shown until the session read answers; the form stays busy meanwhile (E1).
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy(false);
    }
    // The other tabs' shown codes may have stopped working (SCRUM-294).
    if (result.noAnswer) postSessionChange('recovery-codes-may-have-ended');
    if (result.kind === 'codes') {
      postSessionChange('recovery-codes-ended');
      // The reply names the account whose password and code were checked (story 1.6, D-9).
      return onCodes(result.codes, result.email, since);
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    if (result.kind === 'field') {
      setErrors({ [result.field]: result.field === 'code' ? TWO_STEP_MESSAGES.codeField : TWO_STEP_MESSAGES.passwordField });
      (result.field === 'code' ? codeRef : passwordRef).current?.focus();
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
  }

  return (
    <div className="two-step-step" data-step="fresh">
      <Heading level={4} className="ui-focus-target two-step-heading">Make fresh recovery codes</Heading>
      <p className="two-step-text">Your current recovery codes stop working.</p>
      <Alert alert={alert}/>
      <form className="two-step-form" noValidate onSubmit={submit}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden/>
        <PasswordField id="two-step-fresh-password" value={values.password} onChange={change('password')} error={errors.password} inputRef={passwordRef}/>
        <CodeField id="two-step-fresh-code" value={values.code} onChange={change('code')} error={errors.code} inputRef={codeRef}/>
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Making codes…' : 'Make fresh codes'}</button>
          {/* Nothing while the request is in flight: leaving would lose codes the server made. */}
          <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={() => { if (!inFlight.current) onCancel(); }} aria-disabled={sending ? true : undefined}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/** "Turn off two-step verification": the password (CAP-7). */
function TurnOffForm({ accountId, email, onOff, onUnsettled, onCancel, onSessionLost, onWrongAccount, onBusy }) {
  const passwordRef = useFocusOnMount();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [alert, setAlert] = useState(QUIET);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    if (password.length === 0) {
      setError(TWO_STEP_MESSAGES.passwordField);
      passwordRef.current?.focus();
      return;
    }
    setError('');
    inFlight.current = true;
    setSending(true);
    onBusy(true);
    setAlert(QUIET);
    let result;
    let lost = null;
    const since = performance.now();
    try {
      result = await turnOffTwoStep({ accountId, password });
      // Nothing is shown until the session read answers; the form stays busy meanwhile (E1).
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy(false);
    }
    // The other tabs' shown codes may have stopped working (SCRUM-294).
    if (result.noAnswer) postSessionChange('recovery-codes-may-have-ended');
    if (result.kind === 'off') {
      postSessionChange('recovery-codes-ended');
      return onOff(since);
    }
    // It may be off (story 12.1): the overview shows what the server holds.
    if (result.kind === 'noAnswer') return onUnsettled(result.message);
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    if (result.kind === 'field') {
      setError(TWO_STEP_MESSAGES.passwordField);
      passwordRef.current?.focus();
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
  }

  return (
    <div className="two-step-step" data-step="turn-off">
      <Heading level={4} className="ui-focus-target two-step-heading">Turn off two-step verification</Heading>
      <p className="two-step-text">Signing in will need only your password, and your recovery codes stop working.</p>
      <Alert alert={alert}/>
      <form className="two-step-form" noValidate onSubmit={submit}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden/>
        <PasswordField id="two-step-off-password" value={password} onChange={(value) => { setPassword(value); setError(''); }} error={error} inputRef={passwordRef}/>
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Turning off…' : 'Turn off'}</button>
          {/* Nothing while the request is in flight: the overview would show On and then change
              when the request turns it off (pull request 13, review round 1). */}
          <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={() => { if (!inFlight.current) onCancel(); }} aria-disabled={sending ? true : undefined}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

/** The two-step section's resting view: the chip and what can be done, by the state read (D-21). */
function Overview({ state, notice, onTurnOn, onFresh, onTurnOff }) {
  const { enabled, recoveryCodesRemaining, availability, required = false } = state;
  return (
    <div className="two-step-overview">
      <p className="two-step-chip-line"><span className="sr-only">{CHIP_PREFIX}</span><StateChip on={enabled} required={required}/></p>
      {required && <p className="two-step-text" data-testid="two-step-required">{REQUIRED_LINE}</p>}
      {notice && <p className="ui-notice two-step-notice" role="status">{notice}</p>}
      {availability === 'no_key' && <p className="two-step-text" data-testid="two-step-availability">{TWO_STEP_MESSAGES.noKey}</p>}
      {availability === 'key_mismatch' && (
        <>
          <p className="two-step-text" data-testid="two-step-availability">{TWO_STEP_MESSAGES.mismatch}</p>
          {/* Only while a recovery code is left to sign in with (pull request 13, review round 1). */}
          {enabled && recoveryCodesRemaining > 0 && <p className="two-step-text">{TWO_STEP_MESSAGES.recoveryStillWorks}</p>}
        </>
      )}
      {!enabled && availability === 'available' && (
        <>
          <p className="two-step-text">
            After your password, signing in will also ask for a code from an authenticator app on your phone, so a stolen password alone is not enough.
          </p>
          <div className="two-step-row">
            <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={onTurnOn}>Turn on two-step verification</button>
          </div>
        </>
      )}
      {enabled && (
        <>
          <p className="two-step-text" data-testid="two-step-count">{recoveryCodesLeftLine(recoveryCodesRemaining, availability)}</p>
          <div className="two-step-row">
            {availability === 'available' && <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={onFresh}>Make fresh recovery codes</button>}
            <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={onTurnOff}>Turn off two-step verification</button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The dialog. `onClose` closes it and returns focus to the menu trigger; `onSessionLost` takes a
 * request or read refused as not signed in: it reads the session first (the session-ended dialog
 * over the app only when the session is really gone) and resolves to the line to show, or null
 * (story 1.6, spec 7a2, E1); `onAccountChanged` has the app read the session again after a saved
 * name (the menu shows it) or an `account_changed` refusal (E11); `onSessionChanging` retires the
 * session reads in flight across a token rotation. `onSessionRotated` is told when a password change
 * or "Sign out everywhere else" succeeded, so the other tabs are told (story 1.6, spec 7b).
 * `pendingInput` is the page's unsaved name for Profile (story 1.6, spec 8; see `ProfileSection`).
 */
export default function MyAccount({ accountId: pageAccountId = null, onClose, onSessionLost, onAccountChanged, onSessionChanging, onSessionRotated, runSetupConfirm, pendingInput }) {
  const headingId = useId();
  const sectionId = useId();
  // Focus moves into the dialog in the same task that shows it (useFocusOnMount's layout effect):
  // the dialog appears after its code has loaded, not straight from the click.
  const dialogHeading = useFocusOnMount();
  const sectionHeading = useRef(null);
  const firstSection = useRef(null);
  // The two-step section's view: 'loading', 'failed', 'overview', 'setup', 'fresh', 'codes' or 'off'.
  const [view, setView] = useState('loading');
  const viewNow = useRef(view);
  viewNow.current = view;
  // The failure's line when a read was refused as not signed in and E1's read answered with one (the
  // renewed-meanwhile line, or the refusal's own); empty for the load-failure text.
  const [failedLine, setFailedLine] = useState('');
  // The account as last read (Profile and the session list); null until the first read succeeds.
  const [account, setAccount] = useState(null);
  // The two-step state and the installation's name, as last read.
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  // A fresh set, shown once, with the account its reply names; dropped when the view changes or the
  // dialog closes.
  const [codes, setCodes] = useState(null);
  const [retrying, setRetrying] = useState(false);
  // True while a set-up start or confirm, fresh-codes or turn-off request is in flight: Escape and
  // Close then do nothing, as Cancel does, so codes the server makes are not lost unseen while their
  // reply can still come (pull request 13, review round 1; orchestrator ruling of 2026-11-24).
  // Cleared when the request settles, whatever its outcome, including the client's own time limit:
  // a reply lost after that limit is the limit spec 7's triage row 2 accepted. Sections can each have
  // a request in flight at once (Save name beside Change password, say, or beside a two-step request),
  // so the requests are counted and the dialog stays held until the last one settles, on failure too
  // (pull request 14, review round 1). Every caller pairs `onBusy(true)` with `onBusy(false)` in a
  // `finally`; the count never goes below 0.
  const [busy, setBusy] = useState(false);
  const busyCount = useRef(0);
  const onBusy = useCallback((next) => {
    busyCount.current = Math.max(0, busyCount.current + (next ? 1 : -1));
    if (live.current) setBusy(busyCount.current > 0);
  }, []);
  const close = useCallback(() => { if (busyCount.current === 0) onClose(); }, [onClose]);
  // Story 1.11, spec 7 (D-17): the set-up-only dialog opened over the page; My account closes at
  // once, whatever is in flight (only set-up's own requests are let through for such a session, and
  // the dialog holds set-up), so the dialog is the only one open.
  const onCloseNow = useRef(onClose);
  onCloseNow.current = onClose;
  useEffect(() => {
    const closeNow = () => onCloseNow.current();
    window.addEventListener(TWO_STEP_DIALOG_OPENED_EVENT, closeNow);
    return () => window.removeEventListener(TWO_STEP_DIALOG_OPENED_EVENT, closeNow);
  }, []);
  const live = useRef(true);
  const generation = useRef(0);
  const accountGeneration = useRef(0);
  // Set by Try again when the sections were not shown: the first section's heading takes focus as
  // soon as it is drawn.
  const focusFirstSection = useRef(false);
  // The latest callbacks, so a parent's re-render never reads the state again.
  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const sessionLost = useCallback((message) => sessionLostNow.current?.(message) ?? Promise.resolve(null), []);
  const accountChanged = useRef(onAccountChanged);
  accountChanged.current = onAccountChanged;
  const wrongAccount = useCallback(() => { accountChanged.current?.(); }, []);
  const sessionChangingNow = useRef(onSessionChanging);
  sessionChangingNow.current = onSessionChanging;
  const sessionRotatedNow = useRef(onSessionRotated);
  sessionRotatedNow.current = onSessionRotated;
  // The account the page shows (`accountId`), or, without one, the account the dialog first read:
  // every change sends its identifier (D-8). A read that answers another account (another tab signed
  // in as someone else) is never shown, the first one included, so the dialog never draws editable
  // sections, or the page's pending name, for an account the page does not show; it takes the
  // account-change path instead (the page reads the session and reloads as the other account), and
  // the server's `account_changed` covers the rest (pull request 14, review round 1).
  const shownAccountId = useRef(pageAccountId);
  // Counts this dialog's own token rotations (a password change, "Sign out everywhere else", a
  // set-up's confirm, which may have been owed, below), when each is sent and when its reply comes
  // back. A read of its own that was in flight across one may have presented the rotated-away cookie,
  // which answers signed out (C1's tombstone): that answer says nothing about the session now, so it
  // is not taken as a sign-out.
  const rotations = useRef(0);
  const rotationCount = useCallback(() => rotations.current, []);
  const sessionChanging = useCallback(() => {
    rotations.current += 1;
    sessionChangingNow.current?.();
  }, []);
  // Story 1.16, spec 4 (rulings 1 to 3): the set-up's confirm may give the session a new cookie
  // (a set-up that was owed, D-19), so it runs through the page's hold (`runSetupConfirm`), which
  // retires the session reads in flight, holds back or discards the ones that cross it and tells the
  // other tabs; and, as a password change does, it counts as a rotation as it is sent and as it
  // settles, so a read of this dialog's own that crossed it is not taken as a sign-out.
  const runSetupConfirmNow = useRef(runSetupConfirm);
  runSetupConfirmNow.current = runSetupConfirm;
  const runConfirm = useCallback((request) => {
    rotations.current += 1;
    const counted = async () => {
      try {
        return await request();
      } finally {
        rotations.current += 1;
      }
    };
    return runSetupConfirmNow.current ? runSetupConfirmNow.current(counted) : counted();
  }, []);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /** Shows an account read (`number`: `accountGeneration` as it began), unless it answers another account than the page's (or the first read's): that takes the account-change path. */
  const showAccount = useCallback((read, number) => {
    if (shownAccountId.current !== null && read.accountId !== shownAccountId.current) {
      wrongAccount();
      return false;
    }
    shownAccountId.current = read.accountId;
    setAccount({ ...read, read: number });
    return true;
  }, [wrongAccount]);

  /**
   * Reads the account, the two-step state and the session; answers true when everything is shown.
   * With `keepView` (the resume after a same-account sign-in in place), a set-up step, a fresh-codes
   * or turn-off form, or recovery codes not yet saved stay on screen: only the data is read again.
   */
  const load = useCallback(async ({ keepView = false } = {}) => {
    const mine = ++generation.current;
    const accountMine = ++accountGeneration.current;
    const rotationsAtStart = rotations.current;
    const since = performance.now();
    const [read, state, session] = await Promise.all([readAccount(), readTwoStepState(), readSession()]);
    if (!live.current || mine !== generation.current) return false;
    // Decided when the reply comes, so a step opened while the read ran stays too.
    const kept = keepView && KEPT_VIEWS.has(viewNow.current);
    const anySignedOut = read.kind === 'signedOut' || state.kind === 'signedOut' || session.kind === 'signedOut';
    if (anySignedOut && rotationsAtStart === rotations.current) {
      // E1: nothing is shown until the session read answers. Signed out moves the page to the
      // session-ended dialog, with this dialog left loading beneath it; the resume after the same
      // account signs in again loads it. Signed in still, or a read that cannot be checked: the
      // failure with E1's line and Try again (a kept view stays as it is).
      // The refusal's own message, should the session read not be checked (story 1.9's D-10).
      const lost = await sessionLost([read, state].find((reply) => reply.kind === 'signedOut')?.message);
      // Decided again after the wait: a step opened while the session was checked stays too (pull
      // request 14, review round 1).
      const keptNow = keepView && KEPT_VIEWS.has(viewNow.current);
      if (!live.current || mine !== generation.current || !lost || keptNow) return false;
      setFailedLine(lost);
      setView('failed');
      return false;
    }
    // The installation's name goes into a fresh set's file, so a session read without one fails.
    let ok = !anySignedOut && read.kind === 'account' && state.kind === 'state' && session.kind === 'signedIn' && typeof session.installationName === 'string';
    // The three replies must describe one account (the cookie may have changed between them): the
    // session by its identifier, the two-step state by its email. Otherwise nothing is committed, the
    // page reads the session (another account reloads), and Try again reads all three again (pull
    // request 14, review round 1).
    if (ok && (session.accountId !== read.account.accountId || state.state.email !== read.account.email)) {
      ok = false;
      wrongAccount();
    }
    if (ok && accountMine === accountGeneration.current) ok = showAccount(read.account, accountMine);
    // Found off after all: nothing to sign in with, and no codes to make (story 12.1).
    if (ok && !state.state.enabled) {
      setNotice((shown) => (shown === TWO_STEP_MESSAGES.mayBeOn ? REFUSALS.may_have_been_saved.message : shown));
      noteTwoStepSettled(since);
    }
    if (ok) setData({ state: state.state, installationName: session.installationName, administrator: session.role === 'administrator' });
    if (kept) return ok;
    // A failure keeps the account as last read (D-18: the failure text names My account).
    setFailedLine('');
    setView(ok ? 'overview' : 'failed');
    return ok;
  }, [showAccount, sessionLost, wrongAccount]);

  /** Reads the account again after a change of Profile, Password or the sessions; a failure leaves it as last read. */
  const refreshAccount = useCallback(async () => {
    const mine = ++accountGeneration.current;
    const rotationsAtStart = rotations.current;
    const read = await readAccount();
    if (!live.current || mine !== accountGeneration.current) return;
    if (read.kind === 'signedOut') {
      // E1's read; the change's own line stays, so no line of E1 is added to it.
      if (rotationsAtStart === rotations.current) sessionLost();
      return;
    }
    if (read.kind === 'account') showAccount(read.account, mine);
  }, [showAccount, sessionLost]);

  const accountReadsBegun = useCallback(() => accountGeneration.current, []);

  // After a change, what its successful reply proves is shown whether or not the read after it
  // succeeds (orchestrator ruling, 2026-11-27): the name as stored, and, once other sessions are
  // ended, only this session's row. A read that fails then leaves the rest as last read, with no
  // load-failure message beside the change's own line.
  const nameSaved = useCallback((name) => {
    ++accountGeneration.current;
    setAccount((current) => (current ? { ...current, name } : current));
    accountChanged.current?.();
    refreshAccount();
  }, [refreshAccount]);

  // Called only on a `done` reply of the password change or "Sign out everywhere else", each of which
  // rotated this session's token (spec 7b: the other tabs are told).
  const othersEnded = useCallback(() => {
    sessionRotatedNow.current?.();
    ++accountGeneration.current;
    setAccount((current) => (current ? { ...current, sessions: current.sessions.filter((session) => session.current) } : current));
    refreshAccount();
  }, [refreshAccount]);

  useEffect(() => { load(); }, [load]);
  // Try again after a failed first read: the first section's heading takes focus as it is drawn.
  useLayoutEffect(() => {
    if (focusFirstSection.current && firstSection.current) {
      focusFirstSection.current = false;
      firstSection.current.focus();
    }
  });

  // The dialog stack (story 1.6, spec 7a1, D-10) is the shell's (src/ui/PanelDialog.jsx): it acts on
  // keys only while My account is the top dialog, so the session-ended dialog opened over it takes
  // Tab and Escape; when that dialog closes after a sign-in as the same account, the shell calls
  // `onResume`, and My account reads its data again, keeping a two-step step or codes on screen as
  // they were (spec 7a2, settling spec 7a1's resume).
  const loadNow = useRef(load);
  loadNow.current = load;
  // Access tokens reads its own list again with it. The Create token panel (story 1.19) may be the top
  // dialog at the time: the shell then tells that panel alone, which passes it on to here.
  const [resumes, setResumes] = useState(0);
  const resume = useCallback(() => {
    loadNow.current({ keepView: true });
    setResumes((count) => count + 1);
  }, []);

  /**
   * Fresh codes are here to be saved: a line of the page that codes cannot be shown no longer holds (story 12.1), unless
   * it was said after `since`, when they were asked for.
   */
  function showFreshCodes(fresh, email, since) {
    if (!live.current) return;
    setCodes({ codes: fresh, email });
    setView('codes');
    noteTwoStepSettled(since);
  }

  /** Two-step verification was turned off, asked for at `since`: said to the page now, whether or not the read below succeeds. */
  function turnedOff(since) {
    if (!live.current) return;
    noteTwoStepSettled(since);
    backToOverview(TWO_STEP_MESSAGES.turnedOff);
  }

  /** Back to the overview after a change or a cancel: everything but the access tokens is read again. */
  function backToOverview(nextNotice = '') {
    setCodes(null);
    setNotice(nextNotice);
    setView('loading');
    // The button that had focus is about to go: the section heading, which stays, takes it now,
    // once (the read below moves no focus, so nothing chosen while it runs is taken away).
    sectionHeading.current?.focus();
    load();
  }

  async function retry(event) {
    if (retrying) return;
    const button = event.currentTarget;
    const sectionsShown = account !== null;
    setRetrying(true);
    let ok = false;
    try { ok = await load(); } finally { if (live.current) setRetrying(false); }
    // Try again goes only when everything is shown; focus then moves to a heading, and only if it is
    // still on that button or fell to the page as the button went (not if the person has moved it
    // since): the two-step section's when the failure was shown in it, else the first section's,
    // once it is drawn.
    const active = document.activeElement;
    if (!ok || !live.current || !(active === button || active === document.body || active === null)) return;
    if (sectionsShown) sectionHeading.current?.focus();
    else if (firstSection.current) firstSection.current.focus();
    else focusFirstSection.current = true;
  }

  function start(next) {
    setNotice('');
    setView(next);
  }

  const failure = (
    <>
      <p className="two-step-text" data-testid="two-step-load-failed">{failedLine || ACCOUNT_MESSAGES.loadFailed}</p>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={retry} aria-disabled={retrying ? true : undefined}>Try again</button>
      </div>
    </>
  );

  let body = null;
  if (view === 'failed') {
    body = <>{notice && <p className="ui-notice two-step-notice" role="status">{notice}</p>}{failure}</>;
  } else if (view === 'overview' && data) {
    body = (
      <Overview
        state={data.state} notice={notice}
        onTurnOn={() => start('setup')} onFresh={() => start('fresh')} onTurnOff={() => start('off')}
      />
    );
  } else if (view === 'setup' && data) {
    body = (
      <TwoStepSetup
        accountId={account.accountId} onWrongAccount={wrongAccount} email={data.state.email} headingLevel={4} doneLabel="I have saved my codes"
        onDone={() => backToOverview()} onCancel={() => backToOverview()} onSessionLost={sessionLost} onBusy={onBusy}
        onMayBeOn={(message) => { backToOverview(message); return null; }}
        runConfirm={runConfirm}
      />
    );
  } else if (view === 'fresh' && data) {
    body = <FreshCodesForm accountId={account.accountId} onWrongAccount={wrongAccount} email={data.state.email} onCodes={showFreshCodes} onCancel={() => backToOverview()} onSessionLost={sessionLost} onBusy={onBusy}/>;
  } else if (view === 'codes' && codes && data) {
    body = (
      <RecoveryCodes
        codes={codes.codes} accountId={account.accountId} installationName={data.installationName} email={codes.email ?? data.state.email}
        headingLevel={4} doneLabel="I have saved my codes" onDone={() => backToOverview()}
      />
    );
  } else if (view === 'off' && data) {
    body = <TurnOffForm accountId={account.accountId} onWrongAccount={wrongAccount} email={data.state.email} onOff={turnedOff} onUnsettled={backToOverview} onCancel={() => backToOverview()} onSessionLost={sessionLost} onBusy={onBusy}/>;
  }

  let content;
  if (account === null) {
    // Nothing read yet: the failure alone (D-18), or nothing while the first read runs.
    content = view === 'failed' ? <div className="account-load-failed">{failure}</div> : <div aria-busy="true"/>;
  } else {
    content = (
      <>
        <ProfileSection account={account} headingRef={firstSection} onSaved={nameSaved} onUnsettled={refreshAccount} readsBegun={accountReadsBegun} onSessionLost={sessionLost} onWrongAccount={wrongAccount} onBusy={onBusy} pendingInput={pendingInput}/>
        <PasswordSection
          account={account} onChanged={othersEnded} onUnsettled={refreshAccount} onSessionLost={sessionLost} onWrongAccount={wrongAccount}
          onSessionChanging={sessionChanging} onBusy={onBusy}
        />
        <section className="two-step-section" data-testid="two-step-section" aria-labelledby={sectionId} aria-busy={view === 'loading' ? true : undefined}>
          <h3 id={sectionId} ref={sectionHeading} tabIndex={-1} className="ui-focus-target two-step-section-heading">Two-step verification</h3>
          {body}
        </section>
        <SessionsSection
          account={account} onChanged={othersEnded} onUnsettled={refreshAccount} onSessionLost={sessionLost} onWrongAccount={wrongAccount}
          onSessionChanging={sessionChanging} onBusy={onBusy}
        />
        <AccessTokens
          account={account} administrator={data?.administrator === true} resumes={resumes} onResume={resume} rotationCount={rotationCount}
          onSessionLost={sessionLost} onWrongAccount={wrongAccount} onBusy={onBusy}
        />
      </>
    );
  }

  // Drawn on the document's body, outside the app header, so no header style reaches it.
  return createPortal(
    // A press on the backdrop does not close the dialog (Escape and Close do, as the spec rules,
    // except while a request is in flight).
    <PanelDialog
      className="my-account-backdrop" panelClassName="my-account-panel" labelledBy={headingId}
      onRequestClose={close} onResume={resume}
    >
      <div className="my-account-header">
        <h2 id={headingId} ref={dialogHeading} tabIndex={-1} className="ui-focus-target">My account</h2>
        <button type="button" className="ui-button ui-button-quiet my-account-close" onClick={close} aria-disabled={busy ? true : undefined}><X size={18} aria-hidden="true"/>Close</button>
      </div>
      {content}
    </PanelDialog>,
    document.body,
  );
}
