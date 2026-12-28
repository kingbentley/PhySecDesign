import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { EMAIL_MAX, emailField } from '../../shared/setup.ts';
import { SIGNIN_PASSWORD_MAX_UNITS, signInEmailField, signInPasswordField } from '../../shared/signin.ts';
import { CODE_FIELD_MAX_LENGTH } from '../../shared/twoStep.ts';
import { FORGOT_MESSAGES, SIGN_IN_FIELDS, createSecondStepRun, newSignInRun, requestLeaveSignIn, requestPasswordReset, requestSignOut, submitSignIn } from './signInClient.js';
import { SECOND_STEP_FIELD_MESSAGES, checkSecondStepCode } from './secondStepRules.js';
import { SIGN_OUT_NOT_CONFIRMED, SignOutWarning, useSignOutStatus } from '../AccountMenu.jsx';
import { postSessionChange } from '../sessionChannel.js';
import { Field as SharedField } from '../ui/Field.jsx';
import { Message } from '../ui/Message.jsx';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import './signin.css';

// The sign-in page (S-26, FR-67, story 1.3). Shown to anyone not signed in once an administrator
// exists. The fields are a real form a password manager fills (`username`, `current-password`).
// "Forgot password" (story 1.17, spec 8) is a link-styled button under the form, on the page and in the
// session-ended dialog, and opens a third view that asks for an email.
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

function Field(props) {
  return <SharedField className="signin-field" hintClassName="signin-field-hint" errorClassName="signin-field-error" {...props}/>;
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
  usePageTitle('Sign in · Site Survey Design', 'signin-open', { enabled: !inDialog });
  const heading = useFocusOnMount();
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function retry() {
    if (checking) return;
    setChecking(true);
    try { await onRetry(); } finally { if (mounted.current) setChecking(false); }
  }
  const Shell = inDialog ? DialogBody : Frame;
  const Heading = inDialog ? 'h3' : 'h1';
  return (
    <Shell installationName={null}>
      <Heading ref={heading} tabIndex={-1} className="ui-focus-target">Sign-in cannot be checked</Heading>
      <p className="signin-lead">The server did not say whether you are signed in. Check the connection and try again.</p>
      <button type="button" className="ui-button ui-button-primary ui-button-busy-fill signin-button" onClick={retry} aria-disabled={checking ? true : undefined}>
        {checking ? 'Checking…' : 'Try again'}
      </button>
    </Shell>
  );
}

/**
 * What `onSignedIn` is told of a completed sign-in: the name and, when the reply carried them, the
 * account's identifier (SCRUM-321), the notice (D-6) and the two-step offer (story 1.11, spec 7; D-14).
 */
function signedInInfo(result) {
  const info = { name: result.name };
  if (result.accountId) info.accountId = result.accountId;
  if (result.passwordReset) info.passwordReset = result.passwordReset;
  if (result.offerTwoStep === true) info.offerTwoStep = true;
  return info;
}

/**
 * The sign-in page. `onSignedIn({ name, accountId?, passwordReset?, offerTwoStep? })` opens the app once the
 * server has signed the person in, with the once-only password-reset notice and two-step offer when
 * the reply carried them (story 1.11, spec 4, D-6; spec 7, D-14), on the page and in the
 * session-ended dialog alike;
 * `onSessionEnded()` is told when `endAbandonedSession` or `endLeftSession` learns that the left
 * sign-in had made a session, now ended (review round 5; story 1.6, D-13); `onSessionChanging()` is told
 * when a sign-in, a second step, a leave or a sign-out is sent, and again when a sign-in's or a second
 * step's reply is applied, so a session read in flight across them is not applied (story 1.6, spec 5,
 * ruling 1). Any other leave reply tells no callback more.
 *
 * Story 1.6, spec 7a1 (D-10, D-13): with `variant="dialog"` the same forms, second step and
 * sign-out paths are shown inside the session-ended dialog, without the page's title, side panel or
 * heading, and with a "Sign out" button: a deliberate sign-out, which calls `onSignedOut()` once
 * the server confirms it and otherwise says `SIGN_OUT_NOT_CONFIRMED`. Nothing here
 * reloads the page, in either variant; the dialog is given an `onSessionEnded` that retires
 * the session reads in flight and, if the dialog has closed signed in, reads the session again. `onInFlight(busy)` is told when a sign-in, a second step or a
 * sign-out this page sends starts and stops being in flight, so the reads the page would start
 * meanwhile wait for it.
 *
 * Story 1.17, spec 8 (D-11): `passwordResetByEmail` is the session read's boolean for "a reset can be
 * sent by email", or undefined when it is not known (after a deliberate sign-out, which reads nothing).
 * False: "Forgot password" shows one line and sends nothing; true or unknown: it opens the view that
 * asks for an email. That request changes no session, so `onInFlight` is never told of it.
 *
 * Story 1.6, spec 8 (D-14, E7): in the dialog, `pendingSignOut` tells whether something would be
 * lost, the account's pending input or what the workspace holds (`has()`; version 6 story 2.3): its
 * "Sign out" then shows the warning first, and confirming it removes the pending input (`remove()`)
 * before the sign-out request is sent. With `hasNoSignOut` it has none: the session may be another account's, and the
 * warning would say how much is unsaved (version 6 story 2.3, E03-REQ-23).
 */
export default function SignInPage({ installationName, passwordResetByEmail, onSignedIn, onSessionEnded, onSessionChanging, onSignedOut, onInFlight, pendingSignOut, hasNoSignOut = false, onMaybeSignedIn, variant = 'page' }) {
  const inDialog = variant === 'dialog';
  usePageTitle('Sign in · Site Survey Design', 'signin-open', { enabled: !inDialog });
  const [values, setValues] = useState({ email: '', password: '' });
  // Which form is shown: the password form, or the second step asking for a code from the
  // authenticator app or a recovery code (story 1.5).
  const [view, setView] = useState('password');
  const [codes, setCodes] = useState(EMPTY_CODES);
  const [errors, setErrors] = useState({});
  // A refusal: shown in the alert, which takes focus once it is drawn (a new object each time, so
  // the same message shown twice is announced and focused again), unless `focus` is false.
  const [general, setGeneral] = useState({ message: '' });
  // Where focus goes once a newly shown view is drawn: 'heading', 'email', 'password', 'code' or 'recovery'.
  const [focusTo, setFocusTo] = useState(null);
  const [sending, setSending] = useState(false);
  // "Forgot password" (story 1.17, spec 8): the line shown under the control or in the view (the reply
  // or the without-email line; a new object each time, so it takes focus each time), whether the request
  // is on its way, and a count that Back, a sign-out or the page going moves on, so a reply that arrives
  // afterwards changes nothing and moves no focus.
  const [forgotLine, setForgotLine] = useState({ message: '' });
  const [forgotSending, setForgotSending] = useState(false);
  const forgotRun = useRef(0);
  const forgotBusy = useRef(false);
  const forgotLineRef = useRef(null);
  const inFlight = useRef(false);
  const inFlightChanged = useRef(onInFlight);
  inFlightChanged.current = onInFlight;
  // The dialog's "Sign out" while it runs (story 1.6, spec 7a1): no sign-in is sent meanwhile.
  const [signingOut, setSigningOut] = useState(false);
  const signOutRunning = useRef(false);
  // The dialog's sign-out warning while it is shown (spec 8), and where focus goes once it has gone.
  const [signOutWarning, setSignOutWarning] = useState(false);
  const signOutButton = useRef(null);
  const [sayNothingWaiting, signOutStatus] = useSignOutStatus(pendingSignOut);
  const focusSignOut = useRef(false);
  useLayoutEffect(() => {
    if (!focusSignOut.current || signOutWarning) return;
    focusSignOut.current = false;
    signOutButton.current?.focus();
  }, [signOutWarning]);
  // What `onInFlight` was last told: true while a sign-in, a second step, the dialog's sign-out, or
  // the leaving of a second step (`endAbandonedSession`) is in flight, so a session read the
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
  // The name of the latest password submit (SCRUM-293): its second step is sent with it, and leaving
  // it ends only what it made. Held in memory only.
  const signInRun = useRef(null);
  // That run while a second step of it got no answer: it may have made a session no page shows. Left when the
  // person leaves that sign-in, not before, so the same code can be tried again. A failed session read leaves it
  // too (`endAbandonedSession`).
  const unansweredRun = useRef(null);
  // The names of left sign-ins whose leaving the server has not confirmed (the person went back, or a
  // failed session read; review round 4): each later submit or leave tries each once more.
  const unconfirmedRuns = useRef(new Set());
  // A leaving while it runs: the next submit waits for it, so its answer cannot reload the app a newer
  // sign-in has opened (`sessionEnded`, main.jsx), and no session read starts meanwhile (rounds 2 and 4).
  const leftSessionEnding = useRef(null);
  // False once the page has gone (the app opened, for example because someone signed in meanwhile).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // The page going while a second step is in flight, or after one went unanswered, leaves it as "Back to sign
      // in" does: abandoned and ended (`endLeftSession`; the app reloads, or in the dialog reads the session again, only if it
      // holds a signed-in session, D-13).
      const request = secondStepRequest.current;
      secondStepRequest.current = null;
      if (request && inFlight.current) {
        request.abandon();
        unansweredRun.current = signInRun.current;
        // The server may have made the session: the other tabs are told (version 6 story 2.3, INV-1).
        postSessionChange('session-changed');
      }
      if (unansweredRun.current) endLeftSession(unansweredRun.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, []);
  const refs = useRef({});
  const generalRef = useRef(null);
  const secondHeading = useRef(null);
  useLayoutEffect(() => { if (general.message && general.focus !== false) generalRef.current?.focus(); }, [general]);
  useLayoutEffect(() => { if (forgotLine.message) forgotLineRef.current?.focus(); }, [forgotLine]);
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
    setForgotLine({ message: '' });
    const found = checkFields(values);
    setErrors(found);
    const first = SIGN_IN_FIELDS.find((field) => found[field]);
    if (first) { refs.current[first]?.focus(); return; }
    setInFlight(true);
    setSending(true);
    let result;
    try {
      await finishLeftSignIn();
      // The page went while that leaving ran (the app opened, for example): no sign-in is sent
      // (story 1.6, spec 5; story 1.5 review round 5, T7).
      if (!mounted.current) return;
      onSessionChanging?.();
      // The values as typed: the server trims and lower-cases the email and normalises the password.
      signInRun.current = newSignInRun();
      // An earlier run put back stays in `unconfirmedRuns` only: left as this page goes, it would reload the app.
      unansweredRun.current = null;
      result = await submitSignIn({ email: values.email, password: values.password, run: signInRun.current }, undefined, { onBegun: onSignInBegun, onUnsure: mayBeSignedIn });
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
      // No session was made: what the reply's beginning put away comes back with the reading.
      onMaybeSignedIn?.();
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

  /** A success whose body is still to come: the page this is on says nothing of the edits from here (version 6 story 2.3). */
  function onSignInBegun() {
    onMaybeSignedIn?.({ isBegun: true });
  }

  /** A sign-in or second step that may have made a session: the other tabs are told, and the page this is on. */
  function mayBeSignedIn() {
    postSessionChange('session-changed');
    onMaybeSignedIn?.();
  }

  /**
   * "Back to sign in": the pending cookie simply expires or is replaced (D-3). A second step in
   * flight is abandoned: aborted, so a reply whose headers have not arrived cannot land a cookie
   * later (findings 1 and 2 of review round 2). Whatever that sign-in made or would still make is then
   * ended (SCRUM-293), as it is after a second step that went unanswered: its pending sign-in and its
   * session, never one from another sign-in; the next
   * submit waits (`finishLeftSignIn`; each try is bounded by its own 15-second deadline). Nothing is
   * shown about it.
   */
  function backToSignIn() {
    secondStepRun.current += 1;
    const request = secondStepRequest.current;
    secondStepRequest.current = null;
    // Sent whether or not a success was seen: the server may have made the session, and the browser
    // can store a reply's cookies a task before the page sees the reply.
    if (request && inFlight.current) {
      request.abandon();
      unansweredRun.current = signInRun.current;
      mayBeSignedIn();
    }
    leaveUnansweredRun();
    // The abandoned request no longer holds the page: the password form can be sent at once.
    setInFlight(false);
    setSending(false);
    showPasswordForm(null);
  }

  /**
   * Before a sign-in or a second step is sent: a leaving still running from `endAbandonedSession`
   * finishes first; then those not confirmed get one more try each. The request is sent whatever the
   * outcome (never blocked; review round 2, and since review round 4 also before a second step, as a
   * failed session read leaves with the code form still shown).
   */
  async function finishLeftSignIn() {
    // A loop: while this submit waited, another one (a code submit that "Back to sign in" then left)
    // may have started the retry below (review round 4).
    while (leftSessionEnding.current) await leftSessionEnding.current;
    // Tracked like the first try, so a submit started after "Back to sign in" interrupts this wait
    // waits for it too (review round 4's review layers).
    if (unconfirmedRuns.current.size > 0) await endAbandonedSession();
  }

  /**
   * Ends what the sign-in named `run` made, and tries again each leaving not yet confirmed; a run is
   * kept until the server confirms it. Returns a promise that never rejects.
   */
  function leaveRuns(run) {
    if (run) unconfirmedRuns.current.add(run);
    return Promise.all([...unconfirmedRuns.current].map(async (name) => {
      let ended = null;
      onSessionChanging?.();
      try {
        ended = await requestLeaveSignIn(name);
      } catch {
        ended = null;
      }
      if (ended === null) return;
      unconfirmedRuns.current.delete(name);
      // A visibility read started before this answer may have found the session: it is not
      // applied (pull request 13, review round 5). If the app opened meanwhile (the visibility check
      // found the session), `onSessionEnded` reloads it, or in the dialog reads the session again, so it shows the truth; after any other
      // unmount (a reviewer link arriving by a hash change, for example) nothing reloads (story 1.6,
      // D-13).
      if (ended) onSessionEnded?.();
    }));
  }

  /**
   * `leaveRuns`, tracked so that submits wait for it: as the person leaves a second step in flight or unanswered (see
   * `backToSignIn`), when a second step's 200 could not be settled because the session read failed
   * (review round 4), and as `finishLeftSignIn`'s retry.
   */
  function endAbandonedSession(run) {
    // Cleared while its run is being left, so no second leave is sent meanwhile: Back's would be tracked in place
    // of this one, the page going's would duplicate it.
    const held = unansweredRun.current;
    if (held && (held === run || unconfirmedRuns.current.has(held))) unansweredRun.current = null;
    const ending = leaveRuns(run);
    leftSessionEnding.current = ending;
    reportBusy();
    return ending.finally(() => {
      if (leftSessionEnding.current === ending) leftSessionEnding.current = null;
      // Not confirmed, and no later password submit: Back or the page going tries it once more. A leave that Back
      // itself started is not put back (`leaveUnansweredRun`): only a later submit or leave tries that again.
      if (unconfirmedRuns.current.has(held) && signInRun.current === held && unansweredRun.current === null) unansweredRun.current = held;
      reportBusy();
    });
  }

  /** `endAbandonedSession` for the run a second step left unanswered, if there is one. */
  function leaveUnansweredRun() {
    const run = unansweredRun.current;
    unansweredRun.current = null;
    if (run) endAbandonedSession(run);
  }

  /**
   * A fallback since review round 2 (the request is now aborted when the person goes back, so a
   * success can reach here only if its body was already read when the abort came): a second step
   * that succeeded after the person went back: the server has signed that account in
   * and the browser holds its session, which no page shows. That session is ended and
   * nothing changes on screen. Also run when the page goes while a second step is in flight or unanswered. An
   * answer that it had made one tells `onSessionEnded`, which retires the session reads already
   * started and reloads the app (in the dialog, reads the session again) if it holds a signed-in session, so it
   * shows the truth; nothing else reloads (story 1.6, D-13). Any other reply leaves things as
   * they are (pull request 13, review round 1; orchestrator ruling of 2026-11-24).
   */
  function endLeftSession(run) {
    leaveRuns(run);
  }

  /**
   * The dialog's "Sign out" (story 1.6, spec 7a1, E7): a deliberate sign-out, not while a sign-in
   * or a second step is in flight. A left sign-in is finished first (`finishLeftSignIn`): the
   * sign-out ends only the session of the browser's cookie. Confirmed: `onSignedOut()` shows the full sign-in page.
   * Not confirmed: the dialog stays and says so; nothing retries (D-12).
   */
  function askSignOut() {
    if (inFlight.current || signOutRunning.current) return;
    sayNothingWaiting(false);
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

  // Focus that was in the warning goes to the dialog's heading; a field being typed in keeps it.
  function takeBackWarning({ hadFocus }) {
    setSignOutWarning(false);
    sayNothingWaiting(true);
    if (hadFocus) document.getElementById('session-ended-heading')?.focus();
  }

  async function signOutFromDialog() {
    if (inFlight.current || signOutRunning.current) return;
    signOutRunning.current = true;
    reportBusy();
    leaveForgotRequest();
    setSigningOut(true);
    setGeneral({ message: '' });
    let confirmed = false;
    try {
      await finishLeftSignIn();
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

  /** Ends a "Forgot password" request's hold on the page: a reply that comes later is dropped. */
  function leaveForgotRequest() {
    forgotRun.current += 1;
    forgotBusy.current = false;
    setForgotSending(false);
  }

  /** "Forgot password": not while a sign-in is in flight; with email off one line, otherwise the view. */
  function pressForgot() {
    if (inFlight.current || signOutRunning.current) return;
    setGeneral({ message: '' });
    setErrors({});
    if (passwordResetByEmail === false) {
      setForgotLine({ message: FORGOT_MESSAGES.withoutEmail });
      return;
    }
    setForgotLine({ message: '' });
    // The password is not needed here: dropped from state, the email kept (as the second step does).
    setValues((current) => ({ ...current, password: '' }));
    setView('forgot');
    setFocusTo({ to: 'heading' });
  }

  /** "Back to sign in" from the view: the password form, the email kept, focus on the email field. */
  function backFromForgot() {
    leaveForgotRequest();
    setView('password');
    setErrors({});
    setGeneral({ message: '' });
    setForgotLine({ message: '' });
    setFocusTo({ to: 'email' });
  }

  async function submitForgot(event) {
    event.preventDefault();
    if (forgotBusy.current) return;
    setGeneral({ message: '' });
    setForgotLine({ message: '' });
    // The email as the accounts' own rule reads it (standing rule 6): what cannot be an address is not sent.
    if (!emailField.safeParse(values.email).success) {
      setErrors({ email: FIELD_MESSAGES.email });
      refs.current.email?.focus();
      return;
    }
    setErrors({});
    const run = forgotRun.current + 1;
    forgotRun.current = run;
    forgotBusy.current = true;
    setForgotSending(true);
    const result = await requestPasswordReset({ email: values.email });
    // Back to sign in, a sign-out or the page going meanwhile: nothing is shown and no focus moves.
    if (run !== forgotRun.current || !mounted.current) return;
    forgotBusy.current = false;
    setForgotSending(false);
    switch (result.kind) {
      case 'sent':
        setForgotLine({ message: FORGOT_MESSAGES.reply });
        return;
      case 'off':
        setForgotLine({ message: FORGOT_MESSAGES.withoutEmail });
        return;
      case 'field':
        setErrors({ email: FIELD_MESSAGES.email });
        refs.current.email?.focus();
        return;
      case 'mayBeReceived':
        setGeneral({ message: FORGOT_MESSAGES.mayBeReceived });
        return;
      default:
        setGeneral({ message: FORGOT_MESSAGES.failed });
    }
  }

  const forgotLineElement = forgotLine.message && (
    <p ref={forgotLineRef} tabIndex={-1} role="status" className="ui-notice ui-focus-target signin-status">{forgotLine.message}</p>
  );

  let dialogSignOut = null;
  if (inDialog && signOutWarning) {
    dialogSignOut = <SignOutWarning pendingSignOut={pendingSignOut} onConfirm={confirmSignOut} onCancel={cancelSignOut} onNothingLeft={takeBackWarning}/>;
  } else if (inDialog && !hasNoSignOut) {
    dialogSignOut = <button ref={signOutButton} type="button" className="ui-button ui-button-link signin-link-button" onClick={askSignOut} aria-disabled={signingOut ? true : undefined}>Sign out</button>;
  }
  const Shell = inDialog ? DialogBody : Frame;

  /** "Forgot password"'s button, link-styled, under the form (a sign-in in flight makes it do nothing). */
  const forgotControl = (
    <button type="button" className="ui-button ui-button-link signin-link-button" onClick={pressForgot} aria-disabled={sending || signingOut ? true : undefined}>
      {FORGOT_MESSAGES.control}
    </button>
  );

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
    // The password submit this code belongs to: a later submit names another.
    const signIn = signInRun.current;
    setInFlight(true);
    setSending(true);
    let request = null;
    let result;
    try {
      // A leaving after a failed session read (below) or from Back finishes first (review round 4).
      await finishLeftSignIn();
      // Back to sign in, or the page going, while that ran: the code is not sent.
      if (run !== secondStepRun.current || !mounted.current) return;
      onSessionChanging?.();
      request = createSecondStepRun(undefined, { onBegun: onSignInBegun });
      secondStepRequest.current = request;
      // With the run (SCRUM-293): another tab's later password step has replaced the pending cookie.
      result = await request.send({ method, code: checked.code, run: signIn });
    } finally {
      if (request && secondStepRequest.current === request) secondStepRequest.current = null;
      // After "Back to sign in" this request no longer owns the page's sending state.
      if (run === secondStepRun.current) {
        setInFlight(false);
        setSending(false);
      }
    }
    if (run !== secondStepRun.current) {
      if (result.kind === 'signedIn') endLeftSession(signIn);
      return;
    }
    // The page went while the code was checked: its clean-up abandoned the request and left the
    // sign-in (`endLeftSession`); nothing more is done here.
    if (!mounted.current) return;
    onSessionChanging?.();
    if (request.unanswered) {
      unansweredRun.current = signIn;
      // The browser may hold a session by now, which need not be this person's (version 6 story 2.3, INV-1).
      mayBeSignedIn();
    }
    if (result.kind === 'signedIn') {
      unansweredRun.current = null;
      // As for the password sign-in: this tab's own sign-in is told to the other tabs (spec 7b).
      postSessionChange('session-changed');
      return onSignedIn(signedInInfo(result));
    }
    switch (result.kind) {
      case 'restart':
        leaveUnansweredRun();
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
        // this sign-in's session, so it is ended as "Back to sign in" ends it; the refusal is the same
        // (pull request 13, review round 4; orchestrator ruling of 2026-11-25).
        if (result.endSession) endAbandonedSession(signIn);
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
    <Message messageRef={generalRef} className="signin-alert" empty={!general.message}>
      {general.message}
    </Message>
  );

  // "Forgot password" (story 1.17, spec 8): its own branch, before the second step's, which is drawn for
  // any view that is not the password form.
  const SecondHeading = inDialog ? 'h3' : 'h1';
  if (view === 'forgot') {
    return (
      <Shell installationName={installationName}>
        <SecondHeading ref={secondHeading} tabIndex={-1} className="ui-focus-target">{FORGOT_MESSAGES.heading}</SecondHeading>
        <p className="signin-lead">{FORGOT_MESSAGES.lead}</p>
        {alert}
        {forgotLineElement}
        <form className="signin-form" noValidate onSubmit={submitForgot}>
          <Field {...field('email')} label={FORGOT_MESSAGES.field} type="email" autoComplete="email" spellCheck={false} autoCapitalize="none"/>
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill signin-button" aria-disabled={forgotSending ? true : undefined}>
            {forgotSending ? FORGOT_MESSAGES.sending : FORGOT_MESSAGES.send}
          </button>
        </form>
        <div className="signin-second-actions">
          <button type="button" className="ui-button ui-button-link signin-link-button" onClick={backFromForgot}>{FORGOT_MESSAGES.back}</button>
          {dialogSignOut}
        {inDialog && signOutStatus}
        </div>
      </Shell>
    );
  }

  if (view !== 'password') {
    const recovery = view === 'recovery';
    return (
      <Shell installationName={installationName}>
        <SecondHeading ref={secondHeading} tabIndex={-1} className="ui-focus-target">Two-step verification</SecondHeading>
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
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill signin-button" aria-disabled={sending ? true : undefined}>
            {sending ? 'Checking…' : recovery ? 'Sign in with recovery code' : 'Verify and sign in'}
          </button>
        </form>
        <div className="signin-second-actions">
          <button type="button" className="ui-button ui-button-link signin-link-button" onClick={() => switchMode(recovery ? 'code' : 'recovery')}>
            {recovery ? 'Use a code from your authenticator app' : 'Use a recovery code'}
          </button>
          <button type="button" className="ui-button ui-button-link signin-link-button" onClick={backToSignIn}>Back to sign in</button>
          {dialogSignOut}
        {inDialog && signOutStatus}
        </div>
      </Shell>
    );
  }

  return (
    <Shell installationName={installationName}>
      {!inDialog && <h1 className="ui-focus-target">{installationName ? `Sign in to ${installationName}` : 'Sign in'}</h1>}
      {alert}
      <form className="signin-form" noValidate onSubmit={submit}>
        <Field {...field('email')} label="Email" type="email" autoComplete="username" spellCheck={false} autoCapitalize="none"/>
        <Field {...field('password')} label="Password" type="password" autoComplete="current-password"/>
        <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill signin-button" aria-disabled={sending ? true : undefined}>
          {sending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <div className="signin-second-actions">
        {forgotControl}
        {dialogSignOut}
        {inDialog && signOutStatus}
      </div>
      {forgotLineElement}
      <p className="signin-note">Accounts are created by invitation. If you do not have one, ask an administrator at your organisation.</p>
      <p className="signin-note">Reviewing a design for someone? Open the review link they sent you. You do not need an account.</p>
    </Shell>
  );
}
