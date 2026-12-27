import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isWellFormedResetLinkSecret } from '../../shared/resetLink.ts';
import { RESET_MESSAGES, readResetLink, submitResetUse } from './resetLinkClient.js';
import { NewPasswordForm } from './NewPasswordForm.jsx';
import { CardPage } from '../ui/CardPage.jsx';
import { Message } from '../ui/Message.jsx';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { usePageTitle } from '../ui/usePageTitle.js';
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

function Frame({ children }) {
  return <CardPage pageClassName="invitation-page" brandClassName="invitation-brand" cardClassName="invitation-card">{children}</CardPage>;
}

function Reopen() {
  const heading = useFocusOnMount();
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">{RESET_MESSAGES.reopen}</h1>
    </Frame>
  );
}

function Refused({ message }) {
  const heading = useFocusOnMount();
  const { title, detail } = headingAndDetail(message);
  return (
    <Frame>
      <h1 ref={heading} tabIndex={-1} data-testid="reset-refused-title" className="ui-focus-target">{title}</h1>
      <p className="invitation-lead" data-testid="reset-refused-detail">{detail}</p>
      {/* Story 1.17, spec 8 (D-22): the next step from a refused link, a text link and not a button. */}
      <p><a href="/" className="ui-focus-ring">{RESET_MESSAGES.goToSignIn}</a></p>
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
      <h1 ref={heading} tabIndex={-1} className="ui-focus-target">{RESET_MESSAGES.cannotCheckHeading}</h1>
      <p className="invitation-lead">{message}</p>
      <button type="button" className="ui-button ui-button-primary ui-button-busy-fill invitation-button" onClick={retry} aria-disabled={checking ? true : undefined}>Try again</button>
    </Frame>
  );
}

function Done() {
  const line = useFocusOnMount();
  return (
    <Frame>
      <h1>Set a new password</h1>
      <p ref={line} tabIndex={-1} className="invitation-lead" data-testid="reset-done">{RESET_MESSAGES.success}</p>
      <a className="ui-button ui-button-primary ui-button-busy-fill invitation-button" href="/">Sign in</a>
    </Frame>
  );
}

function ResetForm({ secret, link, onRefused, onDone }) {
  // A failure that belongs to no field (no answer, busy, a wait, updating), shown by the form: `{ message,
  // signIn? }`, a new object each time, so the same message again moves focus again.
  const [general, setGeneral] = useState(null);
  const generalRef = useRef(null);
  useLayoutEffect(() => { if (general) generalRef.current?.focus(); }, [general]);
  // A use may have changed the password without this page being told: a later "no longer works" then
  // still says so (story 12.1). Busy, a wait, updating and a refused password settle nothing, so it holds
  // across them, as on the recovery page.
  const afterNoAnswer = useRef(false);

  // The fields, their checks and the server's refusal of the password are the shared form's
  // (`NewPasswordForm.jsx`, story 1.13 spec 4: taken out of this page unchanged).
  function outcome(result) {
    if (result.kind === 'done') return onDone();
    if (result.kind === 'refused') return onRefused(result.message);
    if (result.kind === 'wait') return setGeneral({ message: result.message });
    if (result.kind === 'busy') return setGeneral({ message: RESET_MESSAGES.busy });
    if (result.kind === 'updating') return setGeneral({ message: RESET_MESSAGES.updating });
    afterNoAnswer.current = true;
    // The link no longer works after such a use: the same words, with the refused view's way to sign in.
    setGeneral({ message: RESET_MESSAGES.noAnswer, signIn: result.kind === 'mayHaveChanged' });
  }

  return (
    <Frame>
      <div>
        <h1 className="ui-focus-target">Set a new password</h1>
        <p className="invitation-lead" data-testid="reset-lead">
          {/* An emailed link has no issuer to name (story 1.17, D-9). */}
          {link.issuerName === null
            ? `This link sets a new password for the account ${link.email} on ${link.installationName}.`
            : `${link.issuerName} issued this link to reset the password of the account ${link.email} on ${link.installationName}.`}
        </p>
        <p className="invitation-lead" data-testid="reset-tokens">{RESET_MESSAGES.revokesTokens}</p>
      </div>
      <Message messageRef={generalRef} className="invitation-alert" empty={!general}>
        {general && <span>{general.message}</span>}
        {general?.signIn && <a href="/" className="ui-focus-ring">{RESET_MESSAGES.goToSignIn}</a>}
      </Message>
      <NewPasswordForm
        email={link.email} idPrefix="reset"
        onAttempt={() => setGeneral(null)}
        onSubmit={(password) => submitResetUse({ secret, password, afterNoAnswer: afterNoAnswer.current })}
        onOutcome={outcome}
      />
    </Frame>
  );
}

/** The page. `secret` is the one taken from the address, or null. */
export default function ResetPasswordPage({ secret }) {
  usePageTitle(TITLE, 'invitation-open');
  const wellFormed = typeof secret === 'string' && isWellFormedResetLinkSecret(secret);
  // 'reopen', 'reading', 'unknown', 'updating', 'wait', 'refused', 'form' or 'done'.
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
    else setView((current) => ({ ...result, attempt: (current.attempt ?? 0) + 1 }));
  }

  useEffect(() => {
    if (wellFormed) read();
    // Read once when the page opens; Try again reads again.
  }, []);

  if (view.kind === 'reopen') return <Reopen/>;
  if (view.kind === 'refused') return <Refused message={view.message}/>;
  if (view.kind === 'unknown') return <CannotCheck key={view.attempt} onRetry={read} message={RESET_MESSAGES.cannotCheck}/>;
  if (view.kind === 'wait') return <CannotCheck key={view.attempt} onRetry={read} message={view.message}/>;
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
