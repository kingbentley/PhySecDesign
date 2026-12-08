import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { isWellFormedResetLinkSecret } from '../../shared/resetLink.ts';
import { RESET_MESSAGES, readResetLink, submitResetUse } from './resetLinkClient.js';
import { NewPasswordForm } from './NewPasswordForm.jsx';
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

function ResetForm({ secret, link, onRefused, onDone }) {
  // A failure that belongs to no field (no answer, busy, updating), shown by the form.
  const [general, setGeneral] = useState('');
  const generalRef = useRef(null);
  // Bumped on each new message, so the same message again moves focus again.
  const [generalShown, setGeneralShown] = useState(0);
  useLayoutEffect(() => { if (general) generalRef.current?.focus(); }, [general, generalShown]);

  function showGeneral(message) {
    setGeneral(message);
    setGeneralShown((count) => count + 1);
  }

  // The fields, their checks and the server's refusal of the password are the shared form's
  // (`NewPasswordForm.jsx`, story 1.13 spec 4: taken out of this page unchanged).
  function outcome(result) {
    if (result.kind === 'done') return onDone();
    if (result.kind === 'refused') return onRefused(result.message);
    if (result.kind === 'busy') return showGeneral(RESET_MESSAGES.busy);
    if (result.kind === 'updating') return showGeneral(RESET_MESSAGES.updating);
    showGeneral(RESET_MESSAGES.noAnswer);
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
      <NewPasswordForm
        email={link.email} idPrefix="reset"
        onAttempt={() => setGeneral('')}
        onSubmit={(password) => submitResetUse({ secret, password })}
        onOutcome={outcome}
      />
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
