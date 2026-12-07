import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { isWellFormedResetLinkSecret } from '../../shared/resetLink.ts';
import { normalisePassword } from '../../shared/setup.ts';
import { RESET_FIELDS, RESET_MESSAGES, readResetLink, submitResetUse } from './resetLinkClient.js';
import { ACCEPT_FIELD_MESSAGES, ruleItems } from './invitationRules.js';
import './invitation.css';

// The reset page (S-27 at /reset, story 1.11, spec 4; D-4, D-7, D-8; wording.md). Shown after set-up
// whatever the session, beside the invitation page and in its look. The secret was taken from the
// address before the app started (`invitationAddress.js`) and is kept in memory only; with none, the
// page asks to open the link again. A secret not shaped as the server issues them gets the "no longer
// works" message without a request, as on the invitation page. Setting the password signs nobody in
// (D-4): the page then says so with a link to sign in.

const TITLE = 'Reset your password · Site Survey Design';

/** A refusal's message as the refused view shows it: its first sentence as the heading, the rest below. */
function headingAndDetail(message) {
  const [title, ...rest] = message.split('. ');
  return { title: `${title}.`, detail: rest.join('. ') };
}

function useDocumentTitle() {
  useEffect(() => {
    document.body.classList.add('invitation-open');
    const previous = document.title;
    document.title = TITLE;
    return () => {
      document.body.classList.remove('invitation-open');
      document.title = previous;
    };
  }, []);
}

// Focus moves that follow a reply or a newly shown view are layout effects, so focus has moved
// before the person can start typing (story 1.5 spec 7).
function useFocusOnMount() {
  const ref = useRef(null);
  useLayoutEffect(() => { ref.current?.focus(); }, []);
  return ref;
}

function Frame({ children }) {
  return (
    <div className="invitation-page">
      <header className="invitation-brand"><BrandMark size={40}/><span>Site Survey Design</span></header>
      <main className="invitation-card">{children}</main>
    </div>
  );
}

function RuleIcon({ met }) {
  return met ? (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3 3 7-7"/></svg>
  ) : (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="5"/></svg>
  );
}

function Reopen() {
  const heading = useFocusOnMount();
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1}>{RESET_MESSAGES.reopen}</h1>
    </Frame>
  );
}

function Refused({ message }) {
  const heading = useFocusOnMount();
  const { title, detail } = headingAndDetail(message);
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} data-testid="reset-refused-title">{title}</h1>
      <p className="invitation-lead" data-testid="reset-refused-detail">{detail}</p>
    </Frame>
  );
}

function CannotCheck({ onRetry, message }) {
  const heading = useFocusOnMount();
  const [checking, setChecking] = useState(false);
  async function retry() {
    if (checking) return;
    setChecking(true);
    try { await onRetry(); } finally { setChecking(false); }
  }
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1}>{RESET_MESSAGES.cannotCheckHeading}</h1>
      <p className="invitation-lead">{message}</p>
      <button type="button" className="invitation-button" onClick={retry} aria-disabled={checking ? true : undefined}>Try again</button>
    </Frame>
  );
}

function Done() {
  const line = useFocusOnMount();
  return (
    <Frame>
      <h1>Set a new password</h1>
      <p ref={line} tabIndex={-1} className="invitation-lead" data-testid="reset-done">{RESET_MESSAGES.success}</p>
      <a className="invitation-button" href="/">Sign in</a>
    </Frame>
  );
}

/**
 * The page's field checks (D-7): story 1.4's password rules against the account's email and the
 * repeated field, with story 1.4's lines. A password that breaks a listed rule is not sent.
 */
function checkFields(values, email) {
  const errors = {};
  const [length, notEmail] = ruleItems(values.password, email);
  if (!length.met) errors.password = ACCEPT_FIELD_MESSAGES.password;
  else if (!notEmail.met) errors.password = ACCEPT_FIELD_MESSAGES.passwordIsEmail;
  if (normalisePassword(values.passwordAgain) !== normalisePassword(values.password)) errors.passwordAgain = ACCEPT_FIELD_MESSAGES.passwordAgain;
  return errors;
}

function ResetForm({ secret, link, onRefused, onDone }) {
  const [values, setValues] = useState({ password: '', passwordAgain: '' });
  const [errors, setErrors] = useState({});
  // A failure that belongs to no field (no answer, busy, updating), shown by the form.
  const [general, setGeneral] = useState('');
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const refs = useRef({});
  const generalRef = useRef(null);
  // Bumped on each new message, so the same message again moves focus again.
  const [generalShown, setGeneralShown] = useState(0);
  useLayoutEffect(() => { if (general) generalRef.current?.focus(); }, [general, generalShown]);
  // A field to focus once its error is drawn, `{ field }` (a new object each time, so the same field
  // again moves focus again): a layout effect, so the error its aria-describedby names exists when
  // focus arrives (SPEC Constraints; whole-story review, finding 7).
  const [fieldFocus, setFieldFocus] = useState(null);
  useLayoutEffect(() => { if (fieldFocus) refs.current[fieldFocus.field]?.focus(); }, [fieldFocus]);

  const rules = ruleItems(values.password, link.email);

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

  function showGeneral(message) {
    setGeneral(message);
    setGeneralShown((count) => count + 1);
  }

  async function send() {
    if (inFlight.current) return;
    setGeneral('');
    const found = checkFields(values, link.email);
    setErrors(found);
    const first = RESET_FIELDS.find((field) => found[field]);
    if (first) { setFieldFocus({ field: first }); return; }
    inFlight.current = true;
    setSending(true);
    let result;
    try {
      // The password as typed: the server normalises it.
      result = await submitResetUse({ secret, password: values.password });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    if (result.kind === 'done') return onDone();
    if (result.kind === 'refused') return onRefused(result.message);
    if (result.kind === 'field') {
      setErrors({ password: ACCEPT_FIELD_MESSAGES.passwordServer });
      setFieldFocus({ field: 'password' });
      return;
    }
    if (result.kind === 'busy') return showGeneral(RESET_MESSAGES.busy);
    if (result.kind === 'updating') return showGeneral(RESET_MESSAGES.updating);
    showGeneral(RESET_MESSAGES.noAnswer);
  }

  function submit(event) {
    event.preventDefault();
    send();
  }

  return (
    <Frame>
      <div>
        <h1>Set a new password</h1>
        <p className="invitation-lead" data-testid="reset-lead">
          {`${link.issuerName} issued this link to reset the password of the account ${link.email} on ${link.installationName}.`}
        </p>
      </div>
      <div ref={generalRef} tabIndex={-1} role="alert" className={general ? 'invitation-alert' : 'invitation-alert invitation-alert-empty'}>
        {general && <span>{general}</span>}
      </div>
      {/* Both password fields are marked required for assistive technology; `noValidate` keeps the
          page's own checks and messages, with no browser bubble (pull request 23, review round 1). */}
      <form className="invitation-form" noValidate onSubmit={submit}>
        {/* The email beside the new password, so a password manager saves the pair. */}
        <input type="email" name="username" autoComplete="username" value={link.email} readOnly hidden/>
        <div className="invitation-field">
          <label htmlFor="reset-password">New password</label>
          <input
            id="reset-password" type="password" autoComplete="new-password" required
            ref={(element) => { refs.current.password = element; }}
            value={values.password} onChange={change('password')}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={[errors.password ? 'reset-password-error' : null, 'reset-rules'].filter(Boolean).join(' ')}
          />
          {errors.password && <p id="reset-password-error" className="invitation-field-error">{errors.password}</p>}
          <div aria-live="polite">
            <ul id="reset-rules" className="invitation-rules" aria-label="Password rules">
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
        <div className="invitation-field">
          <label htmlFor="reset-password-again">New password again</label>
          <input
            id="reset-password-again" type="password" autoComplete="new-password" required
            ref={(element) => { refs.current.passwordAgain = element; }}
            value={values.passwordAgain} onChange={change('passwordAgain')}
            aria-invalid={errors.passwordAgain ? true : undefined}
            aria-describedby={errors.passwordAgain ? 'reset-password-again-error' : undefined}
          />
          {errors.passwordAgain && <p id="reset-password-again-error" className="invitation-field-error">{errors.passwordAgain}</p>}
        </div>
        <button type="submit" className="invitation-button" aria-disabled={sending ? true : undefined}>
          {sending ? 'Setting…' : 'Set password'}
        </button>
      </form>
    </Frame>
  );
}

/** The page. `secret` is the one taken from the address, or null. */
export default function ResetPasswordPage({ secret }) {
  useDocumentTitle();
  const wellFormed = typeof secret === 'string' && isWellFormedResetLinkSecret(secret);
  // 'reopen', 'reading', 'unknown', 'updating', 'refused', 'form' or 'done'.
  const [view, setView] = useState(() => {
    if (secret === null || secret === undefined) return { kind: 'reopen' };
    return wellFormed ? { kind: 'reading' } : { kind: 'refused', message: RESET_MESSAGES.unusable };
  });
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  async function read() {
    const result = await readResetLink(secret);
    if (!live.current) return;
    if (result.kind === 'link') setView({ kind: 'form', link: result.link });
    else if (result.kind === 'refused') setView({ kind: 'refused', message: result.message });
    else setView((current) => ({ kind: result.kind === 'updating' ? 'updating' : 'unknown', attempt: (current.attempt ?? 0) + 1 }));
  }

  useEffect(() => {
    if (wellFormed) read();
    // Read once when the page opens; Try again reads again.
  }, []);

  if (view.kind === 'reopen') return <Reopen/>;
  if (view.kind === 'refused') return <Refused message={view.message}/>;
  if (view.kind === 'unknown') return <CannotCheck key={view.attempt} onRetry={read} message={RESET_MESSAGES.cannotCheck}/>;
  if (view.kind === 'updating') return <CannotCheck key={view.attempt} onRetry={read} message={RESET_MESSAGES.updating}/>;
  if (view.kind === 'reading') {
    return (
      <Frame>
        <h1>Set a new password</h1>
        <p className="invitation-lead" role="status">{RESET_MESSAGES.reading}</p>
      </Frame>
    );
  }
  if (view.kind === 'done') return <Done/>;
  return (
    <ResetForm
      secret={secret} link={view.link}
      onRefused={(message) => setView({ kind: 'refused', message })} onDone={() => setView({ kind: 'done' })}
    />
  );
}
