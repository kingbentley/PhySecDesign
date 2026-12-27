import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { CODE_FIELD_MAX_LENGTH, normaliseCode } from '../../shared/twoStep.ts';
import {
  RECOVERY_CODES_FILE_NAME,
  TWO_STEP_MESSAGES,
  confirmTwoStep,
  entryNameLine,
  groupedKey,
  qrLabel,
  recoveryCodesFile,
  startTwoStep,
} from './twoStepClient.js';
import { readSession } from '../admin/setupState.js';
import { subscribeRecoveryCodesEnded } from '../sessionChannel.js';
import { Field } from '../ui/Field.jsx';
import { Message } from '../ui/Message.jsx';
import { copyText } from '../ui/copyText.js';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import './account.css';

// Turning two-step verification on (story 1.5, spec 7; CAP-1, CAP-2, CAP-13; D-6, D-7, D-8, D-10,
// D-11, D-21), written once and used by My account and by the invitation page's offer: step 1 the
// password, step 2 the QR code and the key with the code from the app, step 3 the recovery codes
// with Copy and Download. The QR code is drawn here by React as inline SVG from the start reply's
// `otpauth://` URI with the pinned encoder, which only this module imports (D-8): no image address,
// no `innerHTML`, no request. The secret, the URI and the codes live only in this component's state
// and are dropped when it unmounts; they are never stored, put in the address bar or logged.
//
// Also exported: the password and code fields and the recovery-codes view, which My account's fresh
// codes reuse.

/** A heading at the level the host page needs (the dialog's section, or the offer page's card). */
export function Heading({ level, headingRef, children, ...rest }) {
  const Tag = `h${Math.min(Math.max(level, 1), 6)}`;
  return <Tag ref={headingRef} tabIndex={-1} {...rest}>{children}</Tag>;
}

/**
 * The refusal area; it takes focus whenever a new message is set (`alert.at` changes). Focus moves
 * in a layout effect, in the same task that shows the message, so nothing typed or clicked in
 * between can land elsewhere (every focus move on these screens does the same).
 */
export function Alert({ alert }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (alert.message) ref.current?.focus(); }, [alert]);
  return <Message messageRef={ref} className="two-step-alert" empty={!alert.message}>{alert.message}</Message>;
}

/** The password field (`autocomplete="current-password"`). */
export function PasswordField({ id, value, onChange, error, inputRef }) {
  return (
    <Field
      id={id} label="Password" inputRef={inputRef} type="password" autoComplete="current-password"
      value={value} onChange={(event) => onChange(event.target.value)}
      error={error} className="two-step-field" errorClassName="two-step-field-error"
    />
  );
}

/** The code field with CAP-13's attributes: a phone's number keypad and code autofill. */
export function CodeField({ id, value, onChange, error, inputRef }) {
  return (
    <Field
      id={id} label="Code from the app" inputRef={inputRef} type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
      maxLength={CODE_FIELD_MAX_LENGTH} spellCheck={false} autoCapitalize="none"
      value={value} onChange={(event) => onChange(event.target.value)}
      error={error} hint="6 digits. Spaces are ignored."
      className="two-step-field" hintClassName="two-step-hint" errorClassName="two-step-field-error"
    />
  );
}

/** The `otpauth://` URI as a QR code, drawn as inline SVG with a quiet zone of 4 modules (D-8). */
function QrCode({ text, label }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(text, 'Byte');
    code.make();
    const count = code.getModuleCount();
    let drawn = '';
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (code.isDark(row, column)) drawn += `M${column + 4} ${row + 4}h1v1h-1z`;
      }
    }
    return { size: count + 8, path: drawn };
  }, [text]);
  return (
    <svg
      className="two-step-qr" data-testid="two-step-qr" xmlns="http://www.w3.org/2000/svg"
      role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="#fff"/>
      <path d={path} fill="#000"/>
    </svg>
  );
}

/** Selects an element's text, so a failed copy leaves it ready to copy by hand. */
function selectText(element) {
  const selection = window.getSelection?.();
  if (!element || !selection) return;
  selection.removeAllRanges();
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.addRange(range);
}

/** Copy with "Copied" or the failure text, as the invite panel's Copy link does. */
function useCopy(failure) {
  const [copy, setCopy] = useState('idle');
  // Each attempt's number; `reset` (a new key) and a newer attempt make an earlier one's outcome
  // stale, so a write that settles late says nothing about what is shown now (pull request 13,
  // review round 1).
  const attempt = useRef(0);
  async function run(text, target) {
    const mine = ++attempt.current;
    // Cleared first, so a refused or successful copy is announced afresh; with no clipboard API the failure is set in the same handler, so it renders once.
    setCopy('idle');
    const failed = () => {
      if (mine !== attempt.current) return;
      setCopy('failed');
      selectText(target.current);
    };
    const pending = copyText(text);
    if (pending === false) { failed(); return; }
    if (await pending) {
      if (mine === attempt.current) setCopy('copied');
    } else {
      failed();
    }
  }
  function reset() {
    attempt.current += 1;
    setCopy('idle');
  }
  const status = copy === 'copied' ? 'Copied' : copy === 'failed' ? failure : '';
  return { run, status, failed: copy === 'failed', reset };
}

/** Saves `text` as a file through a `Blob` link, revoked once the download has started. */
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Step 3: the recovery codes, shown once (CAP-2), with Copy codes, Download codes and the closing
 * button (`doneLabel`). `installationName` and `email` go into the downloaded file. `accountId` is the
 * account the codes are for: when another tab says codes ended (SCRUM-294), an alert says so if the
 * session is still that account's, and the closing button reads "Done" (not "Close", which in My
 * account is the header's button that closes the dialog). A message that codes may have ended, or a
 * session that cannot be read or is signed out, says they may no longer work; another account's session
 * says nothing. A hidden tab reads as the message comes and shows the line once it is visible.
 */
export function RecoveryCodes({ codes, accountId, installationName, email, headingLevel, doneLabel, onDone }) {
  const heading = useFocusOnMount();
  const list = useRef(null);
  const copy = useCopy(TWO_STEP_MESSAGES.copyCodesFailed);
  // Null, 'maybe' or 'yes'.
  const [ended, setEnded] = useState(null);
  useEffect(() => {
    let shown = true;
    // What the reads have found, 'yes' over 'maybe'; kept while the tab is hidden, where the alert would not be heard.
    let found = null;
    function show() {
      if (found && document.visibilityState !== 'hidden') setEnded(found);
    }
    // Read as the message comes: it is judged by whose session it was then.
    async function read(kind) {
      // Only read: the page's own session state is left as it is.
      const session = await readSession();
      if (!shown) return;
      // Another account: the codes shown may still work. Signed out: the same account may sign in again in place.
      if (session.kind === 'signedIn' && session.accountId !== accountId) return;
      if (kind === 'recovery-codes-ended' && session.kind === 'signedIn') found = 'yes';
      else found ??= 'maybe';
      show();
    }
    document.addEventListener('visibilitychange', show);
    const unsubscribe = subscribeRecoveryCodesEnded(read);
    return () => {
      shown = false;
      unsubscribe();
      document.removeEventListener('visibilitychange', show);
    };
  }, [accountId]);

  function save() {
    download(recoveryCodesFile({ installationName, email, made: new Date(), codes }), RECOVERY_CODES_FILE_NAME);
  }

  return (
    <div className="two-step-step" data-step="codes">
      <Heading level={headingLevel} headingRef={heading} className="ui-focus-target two-step-heading">Save your recovery codes</Heading>
      {ended !== 'yes' && (
        <p className="two-step-text">
          Each code signs you in once if you cannot use your authenticator app. Keep them somewhere safe, such as a password manager. They are shown only now.
        </p>
      )}
      <Message className="two-step-alert" empty={!ended}>
        {ended && (ended === 'yes' ? TWO_STEP_MESSAGES.codesEnded : TWO_STEP_MESSAGES.codesMayHaveEnded)}
      </Message>
      <ol ref={list} className="two-step-codes" data-testid="two-step-codes" aria-label="Recovery codes">
        {codes.map((code) => <li key={code}><code>{code}</code></li>)}
      </ol>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={() => copy.run(codes.join('\n'), list)}>Copy codes</button>
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={save}>Download codes</button>
      </div>
      <p role="status" className={copy.failed ? 'two-step-copy-status two-step-copy-failed' : 'two-step-copy-status'} data-testid="two-step-codes-copy-status">
        {copy.status}
      </p>
      <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={onDone}>{ended === 'yes' ? 'Done' : doneLabel}</button>
    </div>
  );
}

const QUIET = { message: '', at: 0 };

/**
 * The set-up. `accountId` is the account the page shows, sent with its requests (SCRUM-298): another account's
 * cookie is refused `account_changed`, whose message is shown, and `onWrongAccount`, if given, has the host act (the app
 * reads the session; the invitation page opens the app). `email` is the state read's (for the password form's hidden user name; the downloaded
 * file names the start reply's email); `headingLevel` the level of
 * each step's heading; `doneLabel` step 3's closing button; `onDone` closes it after step 3;
 * `onCancel` leaves steps 1 and 2; `onSignedOut` when the server answers that the session ended (the
 * invitation page's offer); `onSessionLost`, when given (My account, story 1.6, spec 7a2, E1), takes
 * that answer instead: it reads the session first and resolves to the line the step shows, or null;
 * `onBusy(true | false)`, if given, as a request starts and settles (My account's Escape and Close);
 * `onRefused(result)`, if given, is told of each refusal shown in the alert, after it is shown (the
 * set-up-only dialog reads the session on `two_step_already_on`, story 1.11, spec 7, D-17);
 * `onHold(true)`, if given, as the code is sent, since its reply may carry the recovery codes, and
 * `onHold(false)` when the reply carries none (the set-up-only dialog stays open while the codes are
 * on screen, pull request 23, review round 1); the host releases held codes itself, from `onDone`.
 * A reply that comes after this set-up unmounted releases nothing (review round 2).
 * `onMayBeOn(message)`, if given, takes a confirm of kind `noAnswer` (`may_have_been_saved`, story 12.1; a success
 * without the codes; a 5xx with no known refusal code): it reads the state
 * again and resolves to the line this step shows, or null when the host shows its own. It is the one given when the code
 * was sent: the reply may come after this set-up unmounted, with another account at the page.
 *
 * Story 1.16, spec 4 (rulings 1 to 3 of 2026-12-16): a confirm that completes owed set-up gives the
 * session a new cookie (D-19), so the host's `runConfirm(request)` runs the confirm, and the confirm
 * only, through the page's hold: it retires the session reads in flight, keeps the ones that cross the
 * confirm from replacing this set-up or its one-time codes, and tells the other tabs when the codes
 * arrive. It answers the request's result; the default just runs it. One mechanism for the three
 * places that set up (the set-up-only dialog, My account and the offer).
 */
export default function TwoStepSetup({ accountId, email, headingLevel, doneLabel, onDone, onCancel, onSignedOut, onSessionLost, onBusy, onRefused, onHold, onMayBeOn, onWrongAccount, runConfirm = (request) => request() }) {
  // 'password', 'scan' or 'codes'.
  const [step, setStep] = useState('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(QUIET);
  const [sending, setSending] = useState(false);
  // The start reply (secret, URI, set-up identifier, installation name, email), then the codes.
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const inFlight = useRef(false);
  // Whether this set-up is still mounted: a reply that comes after it went (a sign-out and a sign-in
  // again meanwhile, say) releases no hold, since a newer set-up may hold its own codes by then; the
  // page clears the hold itself when the session leaves signed in (pull request 23, review round 2).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const passwordRef = useRef(null);
  const codeRef = useRef(null);
  const heading = useRef(null);
  const keyRef = useRef(null);
  const copyKey = useCopy(TWO_STEP_MESSAGES.copyKeyFailed);

  // A new step takes focus, unless it opens with a refusal: the alert has it then. In a layout
  // effect, so focus has moved by the time the step can be seen or used (a passive effect could
  // run after a first keystroke and take focus from the field it was typed into).
  const alertNow = useRef(alert);
  alertNow.current = alert;
  useLayoutEffect(() => {
    if (alertNow.current.message) return;
    if (step === 'password') passwordRef.current?.focus();
    else if (step === 'scan') heading.current?.focus();
  }, [step]);

  const say = (message) => setAlert({ message, at: Date.now() });
  // Cancel does nothing while a request is in flight: leaving would lose codes the server made.
  const cancel = () => { if (!inFlight.current) onCancel(); };

  async function send(request) {
    if (inFlight.current) return null;
    inFlight.current = true;
    setSending(true);
    onBusy?.(true);
    setAlert(QUIET);
    try {
      const result = await request();
      // Not signed in, with `onSessionLost`: nothing is shown until the session read answers (E1);
      // the step stays busy meanwhile.
      if (result?.kind === 'signedOut' && onSessionLost) return { ...result, lost: await onSessionLost(result.message) };
      return result;
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy?.(false);
    }
  }

  function refused(result) {
    if (result.kind === 'signedOut') {
      if (!onSessionLost) onSignedOut();
      else if (result.lost) say(result.lost);
      return;
    }
    if (result.kind === 'field') {
      setErrors({ [result.field]: result.field === 'code' ? TWO_STEP_MESSAGES.codeField : TWO_STEP_MESSAGES.passwordField });
      (result.field === 'code' ? codeRef : passwordRef).current?.focus();
      return;
    }
    if (result.kind === 'expired') {
      // Replaced or expired (D-10): back to the start, with the refusal.
      setSetup(null);
      setCode('');
      setErrors({});
      setStep('password');
      say(result.message);
      return;
    }
    say(result.message);
    if (result.kind === 'accountChanged') onWrongAccount?.();
    onRefused?.(result);
  }

  async function submitPassword(event) {
    event.preventDefault();
    if (password.length === 0) {
      setErrors({ password: TWO_STEP_MESSAGES.passwordField });
      passwordRef.current?.focus();
      return;
    }
    setErrors({});
    const result = await send(() => startTwoStep({ accountId, password }));
    if (!result) return;
    if (result.kind === 'started') {
      setPassword('');
      // A new key: what an earlier key's Copy said no longer applies.
      copyKey.reset();
      setSetup(result.setup);
      setStep('scan');
      return;
    }
    refused(result);
  }

  async function submitCode(event) {
    event.preventDefault();
    const normalised = normaliseCode(code);
    if (normalised === null) {
      setErrors({ code: TWO_STEP_MESSAGES.codeField });
      codeRef.current?.focus();
      return;
    }
    setErrors({});
    if (inFlight.current) return;
    onHold?.(true);
    let result = null;
    try {
      result = await send(async () => {
        const reply = await runConfirm(() => confirmTwoStep({ accountId, setupId: setup.setupId, code: normalised }));
        return reply.kind === 'noAnswer' && onMayBeOn ? { ...reply, message: await onMayBeOn(reply.message) } : reply;
      });
    } finally {
      if (result?.kind !== 'codes' && mounted.current) onHold?.(false);
    }
    if (!result || (result.kind === 'noAnswer' && !result.message)) return;
    if (result.kind === 'codes') {
      // The secret is no longer needed: only the installation's name and the account's email stay,
      // for the file.
      setSetup((current) => ({ installationName: current.installationName, email: current.email }));
      setCode('');
      setCodes(result.codes);
      setStep('codes');
      return;
    }
    // A wrong code keeps step 2 and what was typed.
    refused(result);
  }

  if (step === 'codes') {
    // The file names the account the start reply was for (a start reply without an email is refused
    // by `startOutcome`), which is the account the codes were made for, not the email the host read
    // earlier (pull request 13, review round 1).
    return (
      <RecoveryCodes
        codes={codes} accountId={accountId} installationName={setup.installationName} email={setup.email}
        headingLevel={headingLevel} doneLabel={doneLabel} onDone={onDone}
      />
    );
  }

  if (step === 'scan') {
    return (
      <div className="two-step-step" data-step="scan">
        <Heading level={headingLevel} headingRef={heading} className="ui-focus-target two-step-heading">Scan this code with your authenticator app</Heading>
        <QrCode text={setup.otpauthUri} label={qrLabel(setup.installationName)}/>
        <p className="two-step-text">Can&apos;t scan it? Enter this key in the app instead:</p>
        <p ref={keyRef} className="two-step-key" data-testid="two-step-key">{groupedKey(setup.secret)}</p>
        <div className="two-step-row">
          <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={() => copyKey.run(setup.secret, keyRef)}>Copy key</button>
          <p role="status" className={copyKey.failed ? 'two-step-copy-status two-step-copy-failed' : 'two-step-copy-status'} data-testid="two-step-key-copy-status">
            {copyKey.status}
          </p>
        </div>
        <p className="two-step-text" data-testid="two-step-entry-name">{entryNameLine(setup.installationName, setup.email)}</p>
        <Alert alert={alert}/>
        <form className="two-step-form" noValidate onSubmit={submitCode}>
          <CodeField id="two-step-setup-code" value={code} onChange={(value) => { setCode(value); setErrors({}); }} error={errors.code} inputRef={codeRef}/>
          <div className="two-step-row">
            <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Turning on…' : 'Turn on'}</button>
            <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={cancel} aria-disabled={sending ? true : undefined}>Cancel</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="two-step-step" data-step="password">
      <Heading level={headingLevel} headingRef={heading} className="ui-focus-target two-step-heading">Confirm it is you</Heading>
      <p className="two-step-text">Enter your password to set up two-step verification.</p>
      <Alert alert={alert}/>
      <form className="two-step-form" noValidate onSubmit={submitPassword}>
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden/>
        <PasswordField id="two-step-setup-password" value={password} onChange={(value) => { setPassword(value); setErrors({}); }} error={errors.password} inputRef={passwordRef}/>
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Checking…' : 'Continue'}</button>
          <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={cancel} aria-disabled={sending ? true : undefined}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
