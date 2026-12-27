import { useLayoutEffect, useRef, useState } from 'react';
import { FIELD_HINTS, FIELD_MESSAGES, SETUP_FIELDS, checkSetupFields, submitSetup } from './setupClient.js';
import { readSetupState } from './setupState.js';
import { CardPage } from '../ui/CardPage.jsx';
import { Field as SharedField } from '../ui/Field.jsx';
import { Message } from '../ui/Message.jsx';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import './setup.css';

// First-run set-up (S-25, FR-66, story 1.2). Shown only while the installation has no users; once
// an administrator exists the same address says set-up is already complete (D-5).

const EMPTY = { code: '', installationName: '', name: '', email: '', password: '', passwordAgain: '' };

function Field(props) {
  return <SharedField className="setup-field" hintClassName="setup-hint" errorClassName="setup-field-error" hintAfterError {...props}/>;
}

function Frame({ children }) {
  return <CardPage pageClassName="setup-page" brandClassName="setup-brand" cardClassName="setup-card">{children}</CardPage>;
}

function Finished({ installationName, email }) {
  const heading = useFocusOnMount();
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">Set-up is complete</h1>
      <p className="setup-lead">You are this installation's first administrator. This page is no longer available.</p>
      <dl className="setup-summary">
        <div><dt>Installation</dt><dd data-testid="setup-done-installation">{installationName}</dd></div>
        <div><dt>Administrator</dt><dd data-testid="setup-done-email">{email}</dd></div>
      </dl>
      <p className="setup-lead" data-testid="setup-done-next">Sign in with the email and password you just chose.</p>
      <a href="/" className="ui-focus-ring">Sign in</a>
    </Frame>
  );
}

// `mayBeTheirs`: an earlier request from this form may be what completed set-up (story 12.2).
function AlreadyComplete({ mayBeTheirs = false }) {
  const heading = useFocusOnMount();
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">Set-up is already complete</h1>
      <p className="setup-lead">This installation already has an administrator, so the set-up page is no longer available.</p>
      {mayBeTheirs && (
        <p className="setup-lead">An earlier request of yours may have completed set-up. If it did, sign in with the email and password you sent then.</p>
      )}
      <a className="ui-button ui-button-primary ui-button-busy-fill setup-button" href="/">{mayBeTheirs ? 'Sign in' : 'Open Site Survey Design'}</a>
    </Frame>
  );
}

function StateUnknown({ onRetry }) {
  const heading = useFocusOnMount();
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">Set-up cannot be checked</h1>
      <p className="setup-lead">The server did not say whether set-up is open. Check the connection and try again.</p>
      <button type="button" className="ui-button ui-button-primary ui-button-busy-fill setup-button" onClick={onRetry}>Try again</button>
    </Frame>
  );
}

function SetupForm({ onDone, onClosed }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  // A refusal that belongs to no field: shown in the alert, which takes focus once it is drawn
  // (a new object each time, so the same message shown twice is focused again).
  const [general, setGeneral] = useState({ message: '' });
  const [sending, setSending] = useState(false);
  // Set before the request is sent, so a second submit in the same moment (before the re-render
  // that `sending` causes) sends nothing.
  const inFlight = useRef(false);
  // A request may have completed set-up without this page being told (story 12.2, the epic's Notes on repeating a
  // request): a later "already complete" then says so. No later refusal settles it.
  const mayHaveCompleted = useRef(false);
  const refs = useRef({});
  const generalRef = useRef(null);
  const focusField = (field) => refs.current[field]?.focus();
  useLayoutEffect(() => { if (general.message) generalRef.current?.focus(); }, [general]);
  // A field to focus for its error line, `{ field }` (a new object each time): focused once the line is drawn, so
  // the line its aria-describedby names exists as focus arrives (story 12.2).
  const [fieldFocus, setFieldFocus] = useState(null);
  useLayoutEffect(() => { if (fieldFocus) focusField(fieldFocus.field); }, [fieldFocus]);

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

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    setGeneral({ message: '' });
    const { errors: found, input } = checkSetupFields(values);
    const first = SETUP_FIELDS.find((field) => found[field]);
    setErrors(found);
    if (first) { setFieldFocus({ field: first }); return; }
    inFlight.current = true;
    setSending(true);
    let result;
    try {
      result = await submitSetup(input);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    if (result.kind === 'done') return onDone(result);
    if (result.kind === 'closed') return onClosed(mayHaveCompleted.current);
    if (result.signIn || result.noAnswer) mayHaveCompleted.current = true;
    if (result.kind === 'field') {
      setErrors({ [result.field]: result.message });
      setFieldFocus({ field: result.field });
      return;
    }
    if (result.focus) {
      setErrors({ [result.focus]: result.message });
      setFieldFocus({ field: result.focus });
    } else {
      setGeneral({ message: result.message, signIn: result.signIn });
    }
  }

  const field = (name) => ({
    id: `setup-${name}`,
    value: values[name],
    readOnly: sending,
    onChange: change(name),
    error: errors[name],
    inputRef: (element) => { refs.current[name] = element; },
  });

  return (
    <Frame>
      <h1 className="ui-focus-target">Set up this installation</h1>
      <p className="setup-lead" id="setup-statement">
        This page appears because no one has an account yet. It disappears once an administrator exists.
      </p>
      <Message messageRef={generalRef} className="setup-alert" empty={!general.message}>
        {general.message && <span>{general.message}</span>}
        {general.signIn && <a href="/" className="ui-focus-ring">Sign in</a>}
      </Message>
      <form className="setup-form" noValidate onSubmit={submit} aria-describedby="setup-statement">
        <Field {...field('code')} type="text" label="Set-up code" hint={FIELD_HINTS.code} autoComplete="off" spellCheck={false} autoCapitalize="characters"/>
        <Field {...field('installationName')} type="text" label="Name of this installation" hint={FIELD_HINTS.installationName} autoComplete="organization"/>
        <fieldset className="setup-admin">
          <legend>First administrator</legend>
          <div className="setup-grid">
            <Field {...field('name')} type="text" label="Your name" autoComplete="name"/>
            <Field {...field('email')} label="Email" type="email" autoComplete="email" spellCheck={false} autoCapitalize="none"/>
            <Field {...field('password')} label="Password" type="password" hint={FIELD_HINTS.password} autoComplete="new-password"
              announceError={errors.password === FIELD_MESSAGES.passwordTooCommon}/>
            <Field {...field('passwordAgain')} label="Password again" type="password" autoComplete="new-password"/>
          </div>
          <p className="ui-field-hint setup-hint">An administrator manages users, projects, backups and updates. You can add more administrators later.</p>
        </fieldset>
        <div className="setup-actions">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill setup-button" aria-disabled={sending ? true : undefined}>
            {sending ? 'Creating administrator…' : 'Create administrator and finish'}
          </button>
        </div>
      </form>
    </Frame>
  );
}

/**
 * The set-up address's page. `initialState` is what the state route said: open, closed or unknown.
 * `onStateRead`, when given, receives what Try again reads instead of this page showing it, so the
 * app can route it from whichever address the page was shown at (story 1.3, D-7 amended again).
 */
export default function SetupPage({ initialState, onStateRead }) {
  const [view, setView] = useState(() => (initialState === 'open' ? { kind: 'form' } : { kind: initialState }));

  usePageTitle('Set up · Site Survey Design', 'setup-open');

  async function retry() {
    const state = await readSetupState();
    if (onStateRead) return onStateRead(state);
    setView(state === 'open' ? { kind: 'form' } : { kind: state, attempt: Date.now() });
  }

  if (view.kind === 'form') {
    return <SetupForm onDone={(result) => setView({ kind: 'done', ...result })} onClosed={(mayBeTheirs) => setView({ kind: 'closed', mayBeTheirs })}/>;
  }
  if (view.kind === 'done') return <Finished installationName={view.installationName} email={view.email}/>;
  if (view.kind === 'closed') return <AlreadyComplete mayBeTheirs={view.mayBeTheirs}/>;
  return <StateUnknown key={view.attempt ?? 0} onRetry={retry}/>;
}
