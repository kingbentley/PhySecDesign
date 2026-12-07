import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { EMAIL_MAX } from '../../shared/setup.ts';
import { SIGNIN_PASSWORD_MAX_UNITS, signInEmailField, signInPasswordField } from '../../shared/signin.ts';
import { CODE_FIELD_MAX_LENGTH } from '../../shared/twoStep.ts';
import { SIGN_IN_FIELDS, createSecondStepRun, requestSignOut, submitSignIn } from './signInClient.js';
import { SECOND_STEP_FIELD_MESSAGES, checkSecondStepCode } from './secondStepRules.js';
import { SIGN_OUT_NOT_CONFIRMED, SignOutWarning } from '../AccountMenu.jsx';
import { postSessionChange } from '../sessionChannel.js';
import './signin.css';

// The sign-in page (S-26, FR-67, story 1.3). Shown to anyone not signed in once an administrator
// exists. The fields are a real form a password manager fills (`username`, `current-password`).
// There is no "Forgot password" link until story 1.17 (D-8).
//
// Story 1.5 (spec 8, D-3, D-13): when the password is right for an account with two-step
// verification on, the page shows the second step in place, asking for a code from the
// authenticator app or a recovery code. The pending sign-in lives only in its own HttpOnly cookie,
// so a reload shows the password form again. Every focus move that follows a reply or a newly shown
// view is made in a layout effect, so focus has moved by the time the view can be used (orchestrator
// ruling, 2026-11-23; spec 7's focus race).

const KEY_MISMATCH_LINE = 'You can still sign in with a recovery code.';
const EMPTY_CODES = { code: '', recovery: '' };

const FIELD_MESSAGES = {
  email: `Enter your email address, of at most ${EMAIL_MAX} characters.`,
  password: `Enter your password, of at most ${SIGNIN_PASSWORD_MAX_UNITS} characters.`,
};

/** Checks the entered values with the server's own rules (shared/signin.ts, standing rule 6). */
function checkFields(values) {
  const errors = {};
  if (!signInEmailField.safeParse(values.email).success) errors.email = FIELD_MESSAGES.email;
  if (!signInPasswordField.safeParse(values.password).success) errors.password = FIELD_MESSAGES.password;
  return errors;
}

/** The page's title and body class; nothing in the dialog variant (story 1.6, spec 7a1). */
function useDocumentTitle(title, { enabled = true } = {}) {
  useEffect(() => {
    if (!enabled) return undefined;
    document.body.classList.add('signin-open');
    const previous = document.title;
    document.title = title;
    return () => {
      document.body.classList.remove('signin-open');
      document.title = previous;
    };
  }, [title, enabled]);
}

function Field({ id, label, error, hint, inputRef, ...rest }) {
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="signin-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={inputRef} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...rest}/>
      {hint && <p id={hintId} className="signin-field-hint">{hint}</p>}
      {error && <p id={errorId} className="signin-field-error">{error}</p>}
    </div>
  );
}

function Frame({ installationName, children }) {
  return (
    <div className="signin-page">
      <header className="signin-side">
        <div className="signin-brand"><BrandMark size={44}/><span>Site Survey Design</span></div>
        {installationName && <p className="signin-installation" data-testid="signin-installation">{installationName}</p>}
        <p className="signin-tagline">Design, install, test and look after the security systems at your properties.</p>
      </header>
      <main className="signin-main">{children}</main>
    </div>
  );
}

/**
 * Inside the session-ended dialog (story 1.6, spec 7a1): the forms without the page's side panel
 * and own heading; the dialog around it holds its heading.
 */
function DialogBody({ children }) {
  return <div className="signin-dialog-body">{children}</div>;
}

/**
 * The page shown when the session read could not be checked (D-7 amended, A-3, E-5). With
 * `variant="dialog"`, the same text and Try again inside the session-ended dialog, when the read
 * after its sign-in cannot be checked (story 1.6, spec 7a1): no page title, a level-3 heading.
 */
export function SignInUnknown({ onRetry, variant = 'page' }) {
  const inDialog = variant === 'dialog';
  useDocumentTitle('Sign in · Site Survey Design', { enabled: !inDialog });
  const heading = useRef(null);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  async function retry() {
    if (checking) return;
    setChecking(true);
    try { await onRetry(); } finally { if (mounted.current) setChecking(false); }
  }
  const Shell = inDialog ? DialogBody : Frame;
  const Heading = inDialog ? 'h3' : 'h1';
  return (
    <Shell installationName={null}>
      <Heading ref={heading} tabIndex={-1}>Sign-in cannot be checked</Heading>
      <p className="signin-lead">The server did not say whether you are signed in. Check the connection and try again.</p>
      <button type="button" className="signin-button" onClick={retry} aria-disabled={checking ? true : undefined}>
        {checking ? 'Checking…' : 'Try again'}
      </button>
    </Shell>
  );
}

/**
 * What `onSignedIn` is told of a completed sign-in: the name and, when the reply carried them, the
 * notice (D-6) and the two-step offer (story 1.11, spec 7; D-14).
 */
function signedInInfo(result) {
  const info = { name: result.name };
  if (result.passwordReset) info.passwordReset = result.passwordReset;
  if (result.offerTwoStep === true) info.offerTwoStep = true;
  return info;
}

/**
 * The sign-in page. `onSignedIn({ name, passwordReset?, offerTwoStep? })` opens the app once the
 * server has signed the person in, with the once-only password-reset notice and two-step offer when
 * the reply carried them (story 1.11, spec 4, D-6; spec 7, D-14), on the page and in the
 * session-ended dialog alike;
 * `onSessionEnded()` is told when `endAbandonedSession` or `endLeftSession` confirms a sign-out
 * (review round 5; story 1.6, D-13); `onSessionChanging()` is told when a sign-in, a second step or
 * a sign-out is sent, and again when a sign-in's or a second step's reply is applied, so a session
 * read in flight across them is not applied (story 1.6, spec 5, ruling 1). A sign-out's reply tells
 * `onSessionEnded` only when it confirms the sign-out; an unconfirmed reply tells neither callback.
 *
 * Story 1.6, spec 7a1 (D-10, D-13): with `variant="dialog"` the same forms, second step and
 * sign-out paths are shown inside the session-ended dialog, without the page's title, side panel or
 * heading, and with a "Sign out" button: a deliberate sign-out, which calls `onSignedOut()` once
 * the server confirms it and otherwise says "You are still signed in. Try again.". Nothing here
 * reloads the page, in either variant; the dialog is given an `onSessionEnded` that only retires
 * the session reads in flight. `onInFlight(busy)` is told when a sign-in, a second step or a
 * sign-out this page sends starts and stops being in flight, so the reads the page would start
 * meanwhile wait for it.
 *
 * Story 1.6, spec 8 (D-14, E7): in the dialog, `pendingSignOut` tells whether the account has
 * pending input (`has()`): its "Sign out" then shows the warning first, and confirming it removes
 * the input (`remove()`) before the sign-out request is sent.
 */
export default function SignInPage({ installationName, onSignedIn, onSessionEnded, onSessionChanging, onSignedOut, onInFlight, pendingSignOut, variant = 'page' }) {
  const inDialog = variant === 'dialog';
  useDocumentTitle('Sign in · Site Survey Design', { enabled: !inDialog });
  const [values, setValues] = useState({ email: '', password: '' });
  // Which form is shown: the password form, or the second step asking for a code from the
  // authenticator app or a recovery code (story 1.5).
  const [view, setView] = useState('password');
  const [codes, setCodes] = useState(EMPTY_CODES);
  const [errors, setErrors] = useState({});
  // A refusal: shown in the alert, which takes focus once it is drawn (a new object each time, so
  // the same message shown twice is announced and focused again), unless `focus` is false.
  const [general, setGeneral] = useState({ message: '' });
  // Where focus goes once a newly shown view is drawn: 'heading', 'password', 'code' or 'recovery'.
  const [focusTo, setFocusTo] = useState(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const inFlightChanged = useRef(onInFlight);
  inFlightChanged.current = onInFlight;
  // The dialog's "Sign out" while it runs (story 1.6, spec 7a1): no sign-in is sent meanwhile.
  const [signingOut, setSigningOut] = useState(false);
  const signOutRunning = useRef(false);
  // The dialog's sign-out warning while it is shown (spec 8), and where focus goes once it has gone.
  const [signOutWarning, setSignOutWarning] = useState(false);
  const signOutButton = useRef(null);
  const focusSignOut = useRef(false);
  useLayoutEffect(() => {
    if (!focusSignOut.current || signOutWarning) return;
    focusSignOut.current = false;
    signOutButton.current?.focus();
  }, [signOutWarning]);
  // What `onInFlight` was last told: true while a sign-in, a second step, the dialog's sign-out, or
  // a sign-out of a left second step (`endAbandonedSession`) is in flight, so a session read the
  // page would start meanwhile cannot find a session that is about to end (spec 7a1, review).
  const reportedBusy = useRef(false);
  function reportBusy() {
    const busy = inFlight.current || signOutRunning.current || leftSessionEnding.current !== null;
    if (reportedBusy.current === busy) return;
    reportedBusy.current = busy;
    inFlightChanged.current?.(busy);
  }
  /** Marks a sign-in or a second step as in flight, or no longer. */
  function setInFlight(next) {
    if (inFlight.current === next) return;
    inFlight.current = next;
    reportBusy();
  }
  // Raised by "Back to sign in", so a second-step reply that arrives afterwards changes nothing on
  // screen, a late success included: the person has left that sign-in and may be signing in as
  // someone else; a late success's session is ended (`endLeftSession`; pull request 13, review
  // round 1; orchestrator rulings of 2026-11-24).
  const secondStepRun = useRef(0);
  // The second-step request in flight, which leaving the second step abandons (`createSecondStepRun`):
  // aborted, so a reply whose headers have not arrived never sets a cookie (pull request 13, review
  // round 2; orchestrator ruling of 2026-11-24).
  const secondStepRequest = useRef(null);
  // True when a success's session was being ended (the person went back, or a failed session read;
  // review round 4) and the sign-out was not confirmed: the next submit, of either form, first tries
  // the sign-out once more.
  const leftSessionUnended = useRef(false);
  // That sign-out while it runs: the next submit waits for it, so its reply (which clears the session
  // cookie) can never land after, and clear, the newer sign-in's (review rounds 2 and 4).
  const leftSessionEnding = useRef(null);
  // False once the page has gone (the app opened, for example because someone signed in meanwhile).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // The page going while a second step is in flight leaves it as "Back to sign in" does: abandoned
      // and signed out (`endLeftSession`; the app reloads only if it holds a signed-in session, D-13).
      const request = secondStepRequest.current;
      secondStepRequest.current = null;
      if (request && inFlight.current) {
        request.abandon();
        endLeftSession();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, []);
  const refs = useRef({});
  const generalRef = useRef(null);
  const secondHeading = useRef(null);
  useLayoutEffect(() => { if (general.message && general.focus !== false) generalRef.current?.focus(); }, [general]);
  useLayoutEffect(() => {
    if (!focusTo) return;
    if (focusTo.to === 'heading') secondHeading.current?.focus();
    else refs.current[focusTo.to]?.focus();
  }, [focusTo]);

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
    if (inFlight.current || signOutRunning.current) return;
    // A sign-in sent closes the sign-out warning (spec 8): its buttons would do nothing meanwhile.
    setSignOutWarning(false);
    setGeneral({ message: '' });
    const found = checkFields(values);
    setErrors(found);
    const first = SIGN_IN_FIELDS.find((field) => found[field]);
    if (first) { refs.current[first]?.focus(); return; }
    setInFlight(true);
    setSending(true);
    let result;
    try {
      await finishLeftSignOut();
      // The page went while that sign-out ran (the app opened, for example): no sign-in is sent
      // (story 1.6, spec 5; story 1.5 review round 5, T7).
      if (!mounted.current) return;
      onSessionChanging?.();
      // The values as typed: the server trims and lower-cases the email and normalises the password.
      result = await submitSignIn({ email: values.email, password: values.password });
    } finally {
      setInFlight(false);
      setSending(false);
    }
    onSessionChanging?.();
    if (result.kind === 'signedIn') {
      // This tab's own sign-in: the other tabs are told, so each runs one read (story 1.6, spec 7b).
      postSessionChange('session-changed');
      return onSignedIn(signedInInfo(result));
    }
    if (result.kind === 'field') {
      setErrors({ [result.field]: FIELD_MESSAGES[result.field] });
      refs.current[result.field]?.focus();
      return;
    }
    setValues((current) => ({ ...current, password: '' }));
    if (result.kind === 'secondStep') {
      // The password is no longer needed: dropped from state, the email kept (D-3).
      setCodes(EMPTY_CODES);
      setErrors({});
      setView('code');
      setFocusTo({ to: 'heading' });
      return;
    }
    setGeneral({ message: result.message });
  }

  /** Back to the password form, the email kept, with `message` in the alert or focus on the password. */
  function showPasswordForm(message) {
    setView('password');
    setCodes(EMPTY_CODES);
    setErrors({});
    setValues((current) => ({ ...current, password: '' }));
    if (message) {
      setGeneral({ message });
    } else {
      setGeneral({ message: '' });
      setFocusTo({ to: 'password' });
    }
  }

  /**
   * "Back to sign in": the pending cookie simply expires or is replaced (D-3). A second step in
   * flight is abandoned: aborted, so a reply whose headers have not arrived cannot land a cookie
   * later (findings 1 and 2 of review round 2), and the browser's session is ended with the sign-out
   * route in case a success's cookies were already stored; the next submit waits for that sign-out
   * (`finishLeftSignOut`; each try is bounded by its own 15-second deadline). Nothing is shown about it. Cost,
   * accepted: a sign-in made in another tab while this second step was in flight is signed out too.
   */
  function backToSignIn() {
    secondStepRun.current += 1;
    const request = secondStepRequest.current;
    secondStepRequest.current = null;
    // Signed out whether or not a success was seen: the browser can store a reply's cookies a task
    // before the page sees the reply (orchestrator ruling of 2026-11-24, option (a)).
    if (request && inFlight.current) {
      request.abandon();
      endAbandonedSession();
    }
    // The abandoned request no longer holds the page: the password form can be sent at once.
    setInFlight(false);
    setSending(false);
    showPasswordForm(null);
  }

  /**
   * Before a sign-in or a second step is sent: a sign-out still running from `endAbandonedSession`
   * finishes first, so its reply (which clears the session cookie) can never land after, and clear,
   * the newer sign-in's; then a session whose sign-out was not confirmed gets one more try. The
   * request is sent whatever the outcome (never blocked; review round 2, and since review round 4
   * also before a second step, as a failed session read now signs out with the code form still shown).
   */
  async function finishLeftSignOut() {
    // A loop: while this submit waited, another one (a code submit that "Back to sign in" then left)
    // may have started the retry below (review round 4).
    while (leftSessionEnding.current) await leftSessionEnding.current;
    if (leftSessionUnended.current) {
      leftSessionUnended.current = false;
      // Tracked like the first try, so a submit started after "Back to sign in" interrupts this
      // wait waits for it too (review round 4's review layers); tried once, not flagged again.
      await endAbandonedSession({ retry: true });
    }
  }

  /**
   * Ends the browser's session as the person leaves a second step in flight (see `backToSignIn`), or
   * when a second step's 200 could not be settled because the session read failed (review round 4).
   * With `retry`, it is `finishLeftSignOut`'s one more try: not flagged again if unconfirmed.
   * Returns the sign-out's promise, which never rejects.
   */
  function endAbandonedSession({ retry = false } = {}) {
    const ending = (async () => {
      let confirmed = false;
      onSessionChanging?.();
      try {
        confirmed = await requestSignOut();
      } catch {
        confirmed = false;
      }
      if (!confirmed) { if (!retry) leftSessionUnended.current = true; return; }
      // A visibility read started before this confirmation may have found the session: it is not
      // applied (pull request 13, review round 5). If the app opened meanwhile (the visibility check
      // found the session), `onSessionEnded` reloads it so it shows the truth; after any other
      // unmount (a reviewer link arriving by a hash change, for example) nothing reloads (story 1.6,
      // D-13).
      onSessionEnded?.();
    })();
    leftSessionEnding.current = ending;
    reportBusy();
    ending.finally(() => {
      if (leftSessionEnding.current === ending) leftSessionEnding.current = null;
      reportBusy();
    });
    return ending;
  }

  /**
   * A fallback since review round 2 (the request is now aborted when the person goes back, so a
   * success can reach here only if its body was already read when the abort came): a second step
   * that succeeded after the person went back: the server has signed that account in
   * and the browser holds its session, which no page shows. It is ended with the sign-out route and
   * nothing changes on screen. Also run when the page goes while a second step is in flight. A
   * confirmed sign-out tells `onSessionEnded`, which retires the session reads already started and
   * reloads the app if it holds a signed-in session (someone signed in meanwhile), so it shows the
   * truth; nothing else reloads (story 1.6, D-13). A sign-out that is not confirmed leaves things as
   * they are (pull request 13, review round 1; orchestrator ruling of 2026-11-24).
   */
  async function endLeftSession() {
    let confirmed = false;
    onSessionChanging?.();
    try {
      confirmed = await requestSignOut();
    } catch {
      confirmed = false;
    }
    if (confirmed) onSessionEnded?.();
  }

  /**
   * The dialog's "Sign out" (story 1.6, spec 7a1, E7): a deliberate sign-out, not while a sign-in
   * or a second step is in flight. A sign-out still running from `endAbandonedSession` finishes
   * first, so the two replies cannot cross. Confirmed: `onSignedOut()` shows the full sign-in page.
   * Not confirmed: the dialog stays and says so; nothing retries (D-12).
   */
  function askSignOut() {
    if (inFlight.current || signOutRunning.current) return;
    if (pendingSignOut?.has()) {
      setGeneral({ message: '' });
      setSignOutWarning(true);
      return;
    }
    signOutFromDialog();
  }

  // Confirmed (spec 8): the input is removed before the request; a sign-out not confirmed afterwards
  // leaves it gone (ruling 5).
  function confirmSignOut() {
    if (inFlight.current || signOutRunning.current) return;
    pendingSignOut?.remove();
    focusSignOut.current = true;
    setSignOutWarning(false);
    signOutFromDialog();
  }

  function cancelSignOut() {
    focusSignOut.current = true;
    setSignOutWarning(false);
  }

  async function signOutFromDialog() {
    if (inFlight.current || signOutRunning.current) return;
    signOutRunning.current = true;
    reportBusy();
    setSigningOut(true);
    setGeneral({ message: '' });
    let confirmed = false;
    try {
      while (leftSessionEnding.current) await leftSessionEnding.current;
      leftSessionUnended.current = false;
      onSessionChanging?.();
      confirmed = await requestSignOut();
    } catch {
      confirmed = false;
    } finally {
      signOutRunning.current = false;
      reportBusy();
      if (mounted.current) setSigningOut(false);
    }
    onSessionChanging?.();
    if (!mounted.current) return;
    if (confirmed) { onSignedOut?.(); return; }
    setGeneral({ message: SIGN_OUT_NOT_CONFIRMED });
  }

  let dialogSignOut = null;
  if (inDialog && signOutWarning) {
    dialogSignOut = <SignOutWarning onConfirm={confirmSignOut} onCancel={cancelSignOut}/>;
  } else if (inDialog) {
    dialogSignOut = <button ref={signOutButton} type="button" className="signin-link-button" onClick={askSignOut} aria-disabled={signingOut ? true : undefined}>Sign out</button>;
  }
  const Shell = inDialog ? DialogBody : Frame;

  /** "Use a recovery code" and "Use a code from your authenticator app"; not while a code is being checked. */
  function switchMode(next) {
    if (inFlight.current || signOutRunning.current) return;
    setView(next);
    setErrors({});
    setGeneral({ message: '' });
    setFocusTo({ to: next });
  }

  async function submitSecondStepForm(event) {
    event.preventDefault();
    if (inFlight.current || signOutRunning.current) return;
    const method = view === 'recovery' ? 'recovery' : 'code';
    setSignOutWarning(false);
    setGeneral({ message: '' });
    // The server's own rules, before sending (standing rule 6); the normalised value is sent.
    const checked = checkSecondStepCode(method, codes[method]);
    if (checked.error) {
      setErrors({ [method]: checked.error });
      refs.current[method]?.focus();
      return;
    }
    setErrors({});
    const run = secondStepRun.current;
    setInFlight(true);
    setSending(true);
    let request = null;
    let result;
    try {
      // A sign-out from a failed session read (below) or from Back finishes first (review round 4).
      await finishLeftSignOut();
      // Back to sign in, or the page going, while that sign-out ran: the code is not sent.
      if (run !== secondStepRun.current || !mounted.current) return;
      onSessionChanging?.();
      request = createSecondStepRun();
      secondStepRequest.current = request;
      result = await request.send({ method, code: checked.code });
    } finally {
      if (request && secondStepRequest.current === request) secondStepRequest.current = null;
      // After "Back to sign in" this request no longer owns the page's sending state.
      if (run === secondStepRun.current) {
        setInFlight(false);
        setSending(false);
      }
    }
    if (run !== secondStepRun.current) {
      if (result.kind === 'signedIn') endLeftSession();
      return;
    }
    // The page went while the code was checked: its clean-up abandoned the request and ended the
    // session (`endLeftSession`); nothing more is done here.
    if (!mounted.current) return;
    onSessionChanging?.();
    if (result.kind === 'signedIn') {
      // As for the password sign-in: this tab's own sign-in is told to the other tabs (spec 7b).
      postSessionChange('session-changed');
      return onSignedIn(signedInInfo(result));
    }
    switch (result.kind) {
      case 'restart':
        showPasswordForm(result.message);
        return;
      case 'keyMismatch':
        // Codes cannot be checked here, but recovery codes can (finding 26): focus goes to that field.
        setView('recovery');
        setCodes((current) => ({ ...current, code: '' }));
        setGeneral({ message: `${result.message} ${KEY_MISMATCH_LINE}`, focus: false });
        setFocusTo({ to: 'recovery' });
        return;
      case 'field':
        setErrors({ [method]: SECOND_STEP_FIELD_MESSAGES[method] });
        refs.current[method]?.focus();
        return;
      default:
        // A 200 that could not be settled because the session read failed: the browser may hold
        // that session, so it is ended as "Back to sign in" ends it; the refusal is the same
        // (pull request 13, review round 4; orchestrator ruling of 2026-11-25).
        if (result.endSession) endAbandonedSession();
        // A wrong code or any other refusal: the field keeps its value for correction.
        setGeneral({ message: result.message });
    }
  }

  const changeCode = (method) => (event) => {
    const value = event.target.value;
    setCodes((current) => ({ ...current, [method]: value }));
    setErrors((current) => (current[method] ? {} : current));
  };

  const field = (name) => ({
    id: `signin-${name}`,
    value: values[name],
    onChange: change(name),
    error: errors[name],
    inputRef: (element) => { refs.current[name] = element; },
  });

  const codeField = (method) => ({
    id: `signin-${method}`,
    value: codes[method],
    onChange: changeCode(method),
    error: errors[method],
    inputRef: (element) => { refs.current[method] = element; },
  });

  const alert = (
    <div ref={generalRef} tabIndex={-1} role="alert" className={general.message ? 'signin-alert' : 'signin-alert signin-alert-empty'}>
      {general.message}
    </div>
  );

  if (view !== 'password') {
    const recovery = view === 'recovery';
    const SecondHeading = inDialog ? 'h3' : 'h1';
    return (
      <Shell installationName={installationName}>
        <SecondHeading ref={secondHeading} tabIndex={-1}>Two-step verification</SecondHeading>
        <p className="signin-lead">
          {recovery
            ? 'Enter one of the recovery codes you saved when you turned on two-step verification. Each code works once.'
            : `Open your authenticator app and enter the 6-digit code for ${installationName || 'Site Survey Design'}.`}
        </p>
        {alert}
        <form className="signin-form" noValidate onSubmit={submitSecondStepForm}>
          {recovery ? (
            <Field {...codeField('recovery')} label="Recovery code" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false}/>
          ) : (
            <Field {...codeField('code')} label="Code" hint="6 digits. Spaces are ignored." type="text" inputMode="numeric"
              autoComplete="one-time-code" pattern="[0-9]*" maxLength={CODE_FIELD_MAX_LENGTH}/>
          )}
          <button type="submit" className="signin-button" aria-disabled={sending ? true : undefined}>
            {sending ? 'Checking…' : recovery ? 'Sign in with recovery code' : 'Verify and sign in'}
          </button>
        </form>
        <div className="signin-second-actions">
          <button type="button" className="signin-link-button" onClick={() => switchMode(recovery ? 'code' : 'recovery')}>
            {recovery ? 'Use a code from your authenticator app' : 'Use a recovery code'}
          </button>
          <button type="button" className="signin-link-button" onClick={backToSignIn}>Back to sign in</button>
          {dialogSignOut}
        </div>
      </Shell>
    );
  }

  return (
    <Shell installationName={installationName}>
      {!inDialog && <h1>{installationName ? `Sign in to ${installationName}` : 'Sign in'}</h1>}
      {alert}
      <form className="signin-form" noValidate onSubmit={submit}>
        <Field {...field('email')} label="Email" type="email" autoComplete="username" spellCheck={false} autoCapitalize="none"/>
        <Field {...field('password')} label="Password" type="password" autoComplete="current-password"/>
        <button type="submit" className="signin-button" aria-disabled={sending ? true : undefined}>
          {sending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="signin-note">Accounts are created by invitation. If you do not have one, ask an administrator at your organisation.</p>
      <p className="signin-note">Reviewing a design for someone? Open the review link they sent you. You do not need an account.</p>
      {dialogSignOut && <div className="signin-second-actions">{dialogSignOut}</div>}
    </Shell>
  );
}
