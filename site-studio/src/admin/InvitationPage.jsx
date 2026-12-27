import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isWellFormedInvitationSecret } from '../../shared/invitation.ts';
import { ACCEPT_FIELDS, INVITATION_MESSAGES, readInvitation, submitAccept } from './invitationClient.js';
import { ACCEPT_FIELD_MESSAGES, checkAcceptFields, invitedAsLine, ruleItems, signedInNotice } from './invitationRules.js';
import { readTwoStepState } from '../account/twoStepClient.js';
import TwoStepOffer from '../account/TwoStepOffer.jsx';
import { postSessionChange } from '../sessionChannel.js';
import { CardPage } from '../ui/CardPage.jsx';
import { AnnouncedLine, Field as SharedField } from '../ui/Field.jsx';
import { Message } from '../ui/Message.jsx';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import './invitation.css';
import '../account/account.css';

// The invitation page (S-27, story 1.4, CAP-3, CAP-4, CAP-5, D-2, D-3, D-4, D-7, D-8, D-11). Shown
// at /invite after set-up whatever the session. The secret was taken from the address before the
// app started (`invitationAddress.js`) and is kept in memory only; with none, the page asks to open
// the link again. A secret not shaped as the server issues them gets the "no longer works" message
// without a request (review finding 11). After a successful accept the page reads the two-step
// state and, when two-step verification is available and not required of the account (by its own flag
// or the installation's setting, story 1.16), offers to set it up in place (story 1.5, CAP-8, D-11);
// skipping, finishing, or no offer (a required account meets the set-up-only dialog in the app) loads
// the app in a fresh document (D-2), signed in as the new account.

/** A refusal's message as the unusable view shows it: its first sentence as the heading, the rest below. */
function headingAndDetail(message) {
  const [title, ...rest] = message.split('. ');
  return { title: `${title}.`, detail: rest.join('. ') };
}

function Frame({ children }) {
  return <CardPage pageClassName="invitation-page" brandClassName="invitation-brand" cardClassName="invitation-card">{children}</CardPage>;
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
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">{INVITATION_MESSAGES.reopen}</h1>
      <p className="invitation-lead">For your safety the link is removed from the address bar once the page has opened. The link works until it is used, replaced by a newer invitation, or expires.</p>
    </Frame>
  );
}

// Story 1.11 (D-8; wording.md): a cancelled invitation shows `invitation_cancelled`'s message in the
// same view, passed by the client's outcome; every other unusable link keeps story 1.4's.
function Unusable({ message = INVITATION_MESSAGES.unusable }) {
  const heading = useFocusOnMount();
  const { title, detail } = headingAndDetail(message);
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} data-testid="invitation-unusable-title" className="ui-focus-target">{title}</h1>
      <p className="invitation-lead" data-testid="invitation-unusable-detail">{detail}</p>
    </Frame>
  );
}

function CannotCheck({ onRetry, heading: title = 'The invitation cannot be checked', message = 'The server did not say whether this invitation works. Check the connection and try again.' }) {
  const heading = useFocusOnMount();
  const [checking, setChecking] = useState(false);
  async function retry() {
    if (checking) return;
    setChecking(true);
    try { await onRetry(); } finally { setChecking(false); }
  }
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">{title}</h1>
      <p className="invitation-lead">{message}</p>
      <button type="button" className="ui-button ui-button-primary ui-button-busy-fill invitation-button" onClick={retry} aria-disabled={checking ? true : undefined}>
        {checking ? 'Checking…' : 'Try again'}
      </button>
    </Frame>
  );
}

function Field(props) {
  return <SharedField className="invitation-field" errorClassName="invitation-field-error" {...props}/>;
}

/**
 * The offer after a successful accept (S-27, story 1.5, CAP-8, D-11): set up two-step verification
 * here, asking for the password again (CA-13), or skip. Skipping or finishing loads the app in a
 * fresh document (story 1.4's D-2). `state` is the two-step state read just after accepting. The
 * offer itself is `TwoStepOffer`, shared with the sign-in's offer (story 1.11, spec 7; D-14).
 * `accountId` is the accept reply's. A set-up refused for another account's cookie opens the app too,
 * as the account now signed in, so no key of the invited account stays on screen (SCRUM-298).
 */
function Offer({ accountId, state, runSetupConfirm }) {
  const openApp = () => location.replace('/');
  return <TwoStepOffer accountId={accountId} onWrongAccount={openApp} state={state} Frame={Frame} headingLevel={1} onContinue={openApp} runSetupConfirm={runSetupConfirm}/>;
}

function AcceptForm({ secret, invitation, session, onUnusable, onAccepted }) {
  const [values, setValues] = useState({ name: invitation.name, password: '', passwordAgain: '' });
  const [errors, setErrors] = useState({});
  // A failure that belongs to no field; `retry` adds Try again (review finding 7), `signIn` the link
  // to sign in (story 12.1).
  const [general, setGeneral] = useState({ message: '', retry: false });
  // An accept may have made the account without this page being told: a later "no longer works" then
  // says that the account may exist (story 12.1). Busy, a wait, updating and a refused field settle nothing,
  // so it holds across them, as on the recovery page.
  const afterNoAnswer = useRef(false);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const refs = useRef({});
  const generalRef = useRef(null);
  useLayoutEffect(() => { if (general.message) generalRef.current?.focus(); }, [general]);
  // A field to focus for its error line, `{ field }` (a new object each time): focused once the line is drawn, so
  // the line its aria-describedby names exists as focus arrives (story 12.2).
  const [fieldFocus, setFieldFocus] = useState(null);
  useLayoutEffect(() => { if (fieldFocus) refs.current[fieldFocus.field]?.focus(); }, [fieldFocus]);

  const rules = ruleItems(values.password, invitation.email);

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
    setGeneral({ message: '', retry: false });
    const found = checkAcceptFields(values, invitation.email);
    setErrors(found);
    const first = ACCEPT_FIELDS.find((field) => found[field]);
    if (first) { setFieldFocus({ field: first }); return; }
    inFlight.current = true;
    setSending(true);
    let result;
    try {
      // The values as typed: the server trims the name and normalises the password.
      result = await submitAccept({ secret, name: values.name, password: values.password, afterNoAnswer: afterNoAnswer.current });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    if (result.kind === 'accepted') {
      // The browser now holds the new account's session: the other tabs are told (SCRUM-297).
      postSessionChange('session-changed');
      // The offer, when two-step verification is available; otherwise the app (story 1.5, D-11).
      // The button stays busy while the state is read: the link is used now.
      inFlight.current = true;
      setSending(true);
      await onAccepted(result.accountId);
      return;
    }
    if (result.kind === 'unusable') return onUnusable(result.message);
    if (result.kind === 'field') {
      const passwordLine = result.tooCommon ? ACCEPT_FIELD_MESSAGES.passwordTooCommon : ACCEPT_FIELD_MESSAGES.passwordServer;
      setErrors({ [result.field]: result.field === 'password' ? passwordLine : ACCEPT_FIELD_MESSAGES.name });
      setFieldFocus({ field: result.field });
      return;
    }
    if (result.kind === 'wait') return setGeneral({ message: result.message, retry: false });
    if (result.kind === 'busy') return setGeneral({ message: INVITATION_MESSAGES.busy, retry: false });
    if (result.kind === 'updating') return setGeneral({ message: INVITATION_MESSAGES.updating, retry: false });
    afterNoAnswer.current = true;
    if (result.sessionMayBeSet) postSessionChange('session-changed');
    if (result.kind === 'mayExist') return setGeneral({ message: INVITATION_MESSAGES.mayExist, retry: false, signIn: true });
    setGeneral({ message: INVITATION_MESSAGES.acceptFailed, retry: true });
  }

  function submit(event) {
    event.preventDefault();
    send();
  }

  const field = (name) => ({
    id: `invitation-${name}`,
    value: values[name],
    readOnly: sending,
    onChange: change(name),
    error: errors[name],
    inputRef: (element) => { refs.current[name] = element; },
  });

  const passwordError = errors.password
    && <p id="invitation-password-error" className="ui-field-error invitation-field-error">{errors.password}</p>;
  // Story 12.2: the refusal of a password too easy to guess is drawn inside a live region that is on the page
  // before the reply, so a screen reader is told of it also with the focus already in the field.
  const announced = errors.password === ACCEPT_FIELD_MESSAGES.passwordTooCommon;

  return (
    <Frame>
      <div>
        <h1 className="ui-focus-target">{`Join ${invitation.installationName}`}</h1>
        <p className="invitation-lead" data-testid="invitation-invited-as">{invitedAsLine(invitation.inviterName, invitation.role)}</p>
      </div>
      <dl className="invitation-summary">
        <div><dt>Email</dt><dd data-testid="invitation-email">{invitation.email}</dd></div>
      </dl>
      {session?.kind === 'signedIn' && (
        <p className="invitation-notice" data-testid="invitation-signed-in">{signedInNotice(session.name)}</p>
      )}
      <Message messageRef={generalRef} className="invitation-alert" empty={!general.message}>
        {general.message && <span>{general.message}</span>}
        {general.retry && (
          <button type="button" className="ui-button ui-button-danger-outline invitation-retry" onClick={send} aria-disabled={sending ? true : undefined}>Try again</button>
        )}
        {general.signIn && <a href="/" className="ui-focus-ring">{INVITATION_MESSAGES.signIn}</a>}
      </Message>
      <form className="invitation-form" noValidate onSubmit={submit}>
        {/* The email beside the new password, so a password manager saves the pair. */}
        <input type="email" name="username" autoComplete="username" value={invitation.email} readOnly hidden/>
        <Field {...field('name')} label="Name" type="text" autoComplete="name"/>
        <div className="ui-field invitation-field">
          <label htmlFor="invitation-password">Password</label>
          <input
            id="invitation-password" className="ui-field-control" type="password" autoComplete="new-password" readOnly={sending}
            ref={(element) => { refs.current.password = element; }}
            value={values.password} onChange={change('password')}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={[errors.password ? 'invitation-password-error' : null, 'invitation-rules'].filter(Boolean).join(' ')}
          />
          <AnnouncedLine announce={announced}>{passwordError}</AnnouncedLine>
          <div aria-live="polite">
            <ul id="invitation-rules" className="invitation-rules" aria-label="Password rules">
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
        <Field {...field('passwordAgain')} label="Password again" type="password" autoComplete="new-password"/>
        <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill invitation-button" aria-disabled={sending ? true : undefined}>
          {sending ? 'Setting password…' : 'Set password and sign in'}
        </button>
      </form>
    </Frame>
  );
}

/**
 * The page. `secret` is the one taken from the address (or null); `session` is what the session
 * read answered (`null` while it has not, or `{ kind: 'unknown' }`): the page shows whatever it is.
 * `runSetupConfirm` is the app's hold for a set-up's confirm (story 1.16, spec 4), which the offer's
 * set-up runs through, so the other tabs are told when its codes arrive.
 */
export default function InvitationPage({ secret, session, runSetupConfirm }) {
  usePageTitle('Invitation · Site Survey Design', 'invitation-open');
  const wellFormed = typeof secret === 'string' && isWellFormedInvitationSecret(secret);
  // 'reopen', 'reading', 'unknown', 'updating', 'wait', 'unusable' or 'form'.
  const [view, setView] = useState(() => (secret === null || secret === undefined ? { kind: 'reopen' } : wellFormed ? { kind: 'reading' } : { kind: 'unusable' }));
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  async function read() {
    const result = await readInvitation(secret);
    if (!live.current) return;
    if (result.kind === 'invitation') setView({ kind: 'form', invitation: result.invitation });
    else if (result.kind === 'unusable') setView({ kind: 'unusable', message: result.message });
    else setView((current) => ({ ...result, attempt: (current.attempt ?? 0) + 1 }));
  }

  useEffect(() => {
    if (wellFormed) read();
    // Read once when the page opens; Try again reads again.
  }, []);

  // After a successful accept (story 1.5, D-11, finding 14): the offer only when two-step
  // verification is available and not required; otherwise, or when the read fails, the app in a fresh
  // document, so its page has the default referrer policy (story 1.4's D-2). Story 1.16 (D-8; reviews
  // R1-10, R3-8): a required account (`required: true`, the account's flag or the installation's
  // setting) goes straight to the app, where the session read answers that set-up is owed and the
  // set-up-only dialog opens; no offer and no "Skip for now". A failed read goes there too, and the
  // app's session read decides.
  async function accepted(accountId) {
    const result = await readTwoStepState();
    if (!live.current) return;
    if (result.kind === 'state' && result.state.required !== true && result.state.availability === 'available' && !result.state.enabled) {
      setView({ kind: 'offer', accountId, state: result.state });
      return;
    }
    location.replace('/');
  }

  if (view.kind === 'reopen') return <Reopen/>;
  if (view.kind === 'unusable') return <Unusable message={view.message}/>;
  if (view.kind === 'unknown') return <CannotCheck key={view.attempt} onRetry={read}/>;
  // An update in progress: the sign-in page's updating wording, with Try again (Kevin, 2026-11-21).
  if (view.kind === 'updating') return <CannotCheck key={view.attempt} onRetry={read} heading="Invitation" message={INVITATION_MESSAGES.updating}/>;
  // Too many looks at invitations from this address (SCRUM-291): the wait, with Try again.
  if (view.kind === 'wait') return <CannotCheck key={view.attempt} onRetry={read} heading="Invitation" message={view.message}/>;
  if (view.kind === 'reading') {
    return (
      <Frame>
        <h1>Invitation</h1>
        <p className="invitation-lead" role="status">Checking the invitation…</p>
      </Frame>
    );
  }
  if (view.kind === 'offer') return <Offer accountId={view.accountId} state={view.state} runSetupConfirm={runSetupConfirm}/>;
  return (
    <AcceptForm
      secret={secret} invitation={view.invitation} session={session}
      onUnusable={(message) => setView({ kind: 'unusable', message })} onAccepted={accepted}
    />
  );
}
