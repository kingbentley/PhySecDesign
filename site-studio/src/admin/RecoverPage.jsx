import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import {
  ADMIN_RECOVERY_MESSAGES as M,
  isEmptyAdminRecoveryCode,
  readAdminRecovery,
  submitAdminRecoveryUse,
} from './adminRecoveryClient.js';
import { expiryWording } from './invitationRules.js';
import { NewPasswordForm } from './NewPasswordForm.jsx';
import { readSession } from './setupState.js';
import './invitation.css';

// The recovery page (story 1.13, spec 4; D-9, D-10; wording.md) at /recover: drawn before, and
// whatever, the session read, beside the reset page and in its look. Step one asks for the
// administrator recovery code and reads it (counted on the server); step two shows the account it
// names and story 1.11's password form (`NewPasswordForm.jsx`); Done says what changed, with a link to
// sign in. The code lives only in this component's state: it is sent in a request body, never put in
// the address, storage or a log, and is cleared on Done and on "Use a different code". A reload starts
// again at step one with nothing kept.

function useDocumentTitle() {
  useEffect(() => {
    document.body.classList.add('invitation-open');
    const previous = document.title;
    document.title = M.title;
    return () => {
      document.body.classList.remove('invitation-open');
      document.title = previous;
    };
  }, []);
}

function Frame({ children }) {
  return (
    <div className="invitation-page">
      <header className="invitation-brand"><BrandMark size={40}/><span>Site Survey Design</span></header>
      <main className="invitation-card">{children}</main>
    </div>
  );
}

/** A line that belongs to no field (busy, updating, no answer), focused when shown; `line.signIn` adds the Sign in link. */
function GeneralLine({ line, lineRef }) {
  return (
    <div ref={lineRef} tabIndex={-1} role="alert" className={line ? 'invitation-alert' : 'invitation-alert invitation-alert-empty'} data-testid="recover-general">
      {line && <span>{line.message}</span>}
      {line?.signIn && <a href="/">{M.signIn}</a>}
    </div>
  );
}

/** Step one: the code. `codeError` shows on the field; `general` above it. */
function CodeStep({ code, onCode, codeError, general, generalRef, sending, onContinue, heading, field }) {
  function submit(event) {
    event.preventDefault();
    onContinue();
  }
  return (
    <Frame>
      <div>
        <h1 ref={heading} tabIndex={-1}>{M.heading}</h1>
        <p className="invitation-lead">{M.lead}</p>
      </div>
      <GeneralLine line={general} lineRef={generalRef}/>
      <form className="invitation-form" noValidate onSubmit={submit}>
        <div className="invitation-field">
          <label htmlFor="recover-code">{M.label}</label>
          <input
            id="recover-code" ref={field} type="text" name="administrator-recovery-code"
            autoComplete="off" spellCheck="false" autoCapitalize="characters" autoCorrect="off"
            // Held while the read is sent, so step two always shows the account of the code it will send.
            readOnly={sending}
            value={code} onChange={(event) => onCode(event.target.value)}
            aria-invalid={codeError ? true : undefined}
            aria-describedby={[codeError ? 'recover-code-error' : null, 'recover-code-hint'].filter(Boolean).join(' ')}
          />
          <p id="recover-code-hint" className="invite-hint">{M.hint}</p>
          {codeError && <p id="recover-code-error" className="invitation-field-error">{codeError}</p>}
        </div>
        <button type="submit" className="invitation-button" aria-disabled={sending ? true : undefined}>
          {sending ? M.checking : M.continue}
        </button>
      </form>
    </Frame>
  );
}

/** Step two: the account the code names and the new password. */
function PasswordStep({ account, general, generalRef, heading, onAttempt, onSubmit, onOutcome, onBack }) {
  return (
    <Frame>
      <div>
        <h1 ref={heading} tabIndex={-1}>{M.heading}</h1>
        <p className="invitation-lead" data-testid="recover-account">{M.stepTwoLead(account, expiryWording(account.expiresAt))}</p>
      </div>
      <GeneralLine line={general} lineRef={generalRef}/>
      <NewPasswordForm email={account.email} idPrefix="recover" onAttempt={onAttempt} onSubmit={onSubmit} onOutcome={onOutcome}/>
      <button type="button" className="invite-secondary" onClick={onBack}>{M.back}</button>
    </Frame>
  );
}

function DoneStep({ heading, signedInAs }) {
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1}>{M.doneHeading}</h1>
      <p className="invitation-lead" data-testid="recover-done">{M.done}</p>
      {signedInAs && <p className="invitation-notice" data-testid="recover-signed-in">{M.signedInElsewhere(signedInAs)}</p>}
      <a className="invitation-button" href="/">{M.signIn}</a>
    </Frame>
  );
}

/** The page. */
export default function RecoverPage() {
  useDocumentTitle();
  // 'code', 'password' or 'done'.
  const [step, setStep] = useState('code');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [account, setAccount] = useState(null);
  // `{ message, signIn? }`: a line that belongs to no field. A new object each time, so the same
  // message again moves focus again.
  const [general, setGeneral] = useState(null);
  const generalRef = useRef(null);
  useLayoutEffect(() => { if (general) generalRef.current?.focus(); }, [general]);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // A use on this step got no answer: a later `admin_recovery_used`, `admin_recovery_not_issued` or
  // `admin_recovery_replaced` then says the password may already have been changed (review E4;
  // orchestrator ruling of 2026-12-08). Busy, updating and a refused password change nothing, so it
  // holds across them; only done or a refusal of the code clears it, as does leaving the step
  // (whole-story review #6, 2026-12-09).
  const afterNoAnswer = useRef(false);
  // The name of another account this browser is still signed in to, read when Done shows (review E12).
  const [signedInAs, setSignedInAs] = useState(null);
  const live = useRef(true);
  // Bumped whenever step two is left, so a use's reply that arrives after "Use a different code" is
  // dropped rather than shown on another step.
  const visit = useRef(0);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  // Where focus goes next, set by script (WebKit does not move it itself): the step's heading on each
  // step change, or the code field on a code refusal, in step one or back from step two. A layout
  // effect, so the field's message, which its aria-describedby names, exists when focus arrives. A
  // new object each time, so the same target again moves focus again.
  const heading = useRef(null);
  const field = useRef(null);
  const [focus, setFocus] = useState({ target: 'heading' });
  useLayoutEffect(() => { (focus.target === 'field' ? field : heading).current?.focus(); }, [focus]);

  function refuseCode(message) {
    setCodeError(message);
    setFocus({ target: 'field' });
  }

  function changeCode(value) {
    setCode(value);
    if (codeError) setCodeError('');
  }

  async function continueWithCode() {
    if (inFlight.current) return;
    setGeneral(null);
    if (isEmptyAdminRecoveryCode(code)) return refuseCode(M.empty);
    inFlight.current = true;
    setSending(true);
    let result;
    try {
      result = await readAdminRecovery(code);
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (!live.current) return;
    if (result.kind === 'account') {
      setCodeError('');
      afterNoAnswer.current = false;
      setAccount(result.account);
      setStep('password');
      setFocus({ target: 'heading' });
      return;
    }
    if (result.kind === 'code') return refuseCode(result.message);
    setGeneral({ message: result.message });
  }

  function backToCode({ clear, message }) {
    visit.current += 1;
    setAccount(null);
    setGeneral(null);
    afterNoAnswer.current = false;
    if (clear) setCode('');
    setCodeError(message ?? '');
    setStep('code');
    setFocus({ target: message ? 'field' : 'heading' });
  }

  async function done() {
    visit.current += 1;
    setCode('');
    setAccount(null);
    setGeneral(null);
    setStep('done');
    setFocus({ target: 'heading' });
    // Every session of the recovered account has ended, so a session still here is another account's.
    const session = await readSession();
    if (live.current && session.kind === 'signedIn') setSignedInAs(session.name);
  }

  function afterUse(result, sentOn) {
    if (!live.current || sentOn !== visit.current) return;
    if (result.kind === 'done') return done();
    if (result.kind === 'code') return backToCode({ clear: false, message: result.message });
    if (result.kind === 'mayHaveChanged') return setGeneral({ message: result.message, signIn: true });
    setGeneral({ message: result.message });
  }

  if (step === 'done') return <DoneStep heading={heading} signedInAs={signedInAs}/>;
  if (step === 'password' && account) {
    return (
      <PasswordStep
        account={account} general={general} generalRef={generalRef} heading={heading}
        onAttempt={() => setGeneral(null)}
        onSubmit={(password) => {
          const sentOn = visit.current;
          return submitAdminRecoveryUse({ code, password, afterNoAnswer: afterNoAnswer.current }).then((result) => {
            // A no answer is carried to later uses until done or a refusal of the code (review #6);
            // `done` and `backToCode` also clear it when they leave the step.
            if (sentOn === visit.current) {
              if (result.kind === 'noAnswer') afterNoAnswer.current = true;
              else if (result.kind === 'done' || result.kind === 'code') afterNoAnswer.current = false;
            }
            return { ...result, sentOn };
          });
        }}
        onOutcome={(result) => afterUse(result, result.sentOn)}
        onBack={() => backToCode({ clear: true })}
      />
    );
  }
  return (
    <CodeStep
      code={code} onCode={changeCode} codeError={codeError} field={field}
      general={general} generalRef={generalRef} sending={sending} onContinue={continueWithCode} heading={heading}
    />
  );
}
