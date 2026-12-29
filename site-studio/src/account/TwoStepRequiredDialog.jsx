import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { REFUSALS } from '../../shared/refusal.ts';
import { ModalDialog } from '../ui/ModalDialog.jsx';
import { SIGN_OUT_NOT_CONFIRMED, SignOutWarning, useSignOutStatus } from '../AccountMenu.jsx';
import { requestSignOut } from '../admin/signInClient.js';
import { TWO_STEP_DIALOG_OPENED_EVENT, noteTwoStepSettled } from '../twoStepRequired.js';
import TwoStepSetup, { Alert } from './TwoStepSetup.jsx';
import TwoStepOffer from './TwoStepOffer.jsx';
import { TWO_STEP_MESSAGES, readTwoStepState } from './twoStepClient.js';
import './account.css';
import './twoStepRequired.css';

// The set-up-only dialog (story 1.11, spec 7; D-17, UX 17): shown over whatever signed-in page is
// open while the session read answers `twoStepSetupRequired`, for an account an administrator
// requires to use two-step verification and that has not set it up. It holds story 1.5's set-up
// steps, unchanged, and Sign out; nothing else closes it. The page underneath, with anything typed
// in it, stays mounted and inert; the page (main.jsx) closes the dialog when a session read answers
// that set-up is no longer required, except while the dialog's own set-up holds its recovery codes
// (`onHold`), which stay on screen until "I have saved my codes" (pull request 23, review round 1).
//
// Also exported: `AccountModal`, the modal shell it draws in, which the two-step offer after a
// sign-in reuses (spec 7; D-14).

const HEADING = 'Set up two-step verification';
const LEAD = 'An administrator requires two-step verification for your account. Set it up to continue. Anything you were doing stays on this page.';
// While set-up is not available (SCRUM-321), and while the server has not said whether it is.
const LEAD_UNAVAILABLE = 'An administrator requires two-step verification for your account, but it cannot be set up now. Anything you were doing stays on this page.';
const LEAD_UNKNOWN = 'An administrator requires two-step verification for your account. Anything you were doing stays on this page.';

const NOT_CHECKED = 'Whether two-step verification can be set up now could not be checked. Try again in a moment.';
/** What the dialog says instead of the steps, by the state read's `availability` (SCRUM-321): My account's lines. */
const UNAVAILABLE = { no_key: TWO_STEP_MESSAGES.noKey, key_mismatch: TWO_STEP_MESSAGES.mismatch };

/**
 * Focus after a modal of this page closed because its work is done (set-up no longer required, the
 * offer skipped or finished): the page's main heading, made focusable by script if it is not already;
 * or, when another of the page's dialogs is still open beneath (My account under an offer shown after
 * a sign-in in place), that dialog's heading.
 */
function focusPageHeading() {
  const beneath = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].pop();
  const heading = beneath ? beneath.querySelector('h1, h2, h3') : document.querySelector('#root h1');
  if (!(heading instanceof HTMLElement)) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus();
}

/**
 * A native modal dialog drawn on the document's body over the mounted page (the session-ended
 * dialog's pattern, story 1.6, spec 7a1): the shell (`src/ui/ModalDialog.jsx`) holds its layer in
 * the dialog stack (`modalLayer.js`), everything else under the body inert and hidden from
 * assistive technology while it is open, Tab and Shift+Tab staying inside, Escape and a close
 * request the browser lets through doing nothing, and focus moving to `headingRef` as it opens.
 * With `closesOthers`, as it opens it raises `TWO_STEP_DIALOG_OPENED_EVENT`, so My account and the
 * invite panel close (the set-up-only dialog, D-17; the offer leaves them open beneath, inert).
 * When it unmounts, focus goes to the page's main heading if `closingDone()` answers true (its
 * work is done and the page is shown again); otherwise the next view decides focus.
 */
export function AccountModal({ testId, labelledBy, label, headingRef, closingDone, closesOthers = false, children }) {
  // After the shell's own layout effect (its children's effects run before the parent's): My
  // account, or another dialog of the page that listens, closes now: this one is the only one.
  useLayoutEffect(() => {
    if (closesOthers) window.dispatchEvent(new Event(TWO_STEP_DIALOG_OPENED_EVENT));
    // Opened once, as the shell is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ModalDialog
      className="two-step-modal-backdrop" cardClassName="two-step-modal" testId={testId} labelledBy={labelledBy} label={label}
      headingRef={headingRef} onClosed={() => { if (closingDone?.() === true) focusPageHeading(); }}
    >
      {children}
    </ModalDialog>
  );
}

/**
 * The offer after a sign-in (story 1.11, spec 7; D-14): story 1.5's offer (`TwoStepOffer`) in the same
 * modal shell, over the page the sign-in reached, so the page, its address and the reset notice are
 * kept. Named by the offer's heading text, which stays the dialog's name while its set-up steps show.
 * `state` is `{ email }`; `onContinue()` closes it (Skip for now, or the set-up done). Story 1.16 (spec
 * 4; D-15): `onHold(true | false)` is the offer's own set-up holding its recovery codes, which the page
 * keeps on screen whatever a session read says; `onDone()` is the codes' closing button, which has the
 * page read the session and release the hold (default `onContinue`); `runSetupConfirm` runs the
 * set-up's confirm through the page's hold; `onMayBeOn` (story 12.1) is the page's, as the set-up-only dialog's.
 */
export function TwoStepOfferDialog({ accountId, onWrongAccount, state, onContinue, onDone, onHold, onMayBeOn, onSessionLost, runSetupConfirm, closingDone }) {
  const heading = useRef(null);
  return (
    <AccountModal testId="two-step-offer" label="Protect your account" headingRef={heading} closingDone={closingDone}>
      <TwoStepOffer
        accountId={accountId} onWrongAccount={onWrongAccount} state={state} onContinue={onContinue} onDone={onDone} onHold={onHold} onMayBeOn={onMayBeOn} onSessionLost={onSessionLost}
        runSetupConfirm={runSetupConfirm} headingLevel={2} headingRef={heading}
      />
    </AccountModal>
  );
}

/**
 * The dialog. It reads the account's two-step state as it opens, for the password form's hidden user
 * name (the set-up's own start reply names the account for the codes file), and reads the session
 * when that state says two-step verification is already on. When it says that set-up is not available
 * (SCRUM-321: the deployment key is missing or is another one), or the set-up is refused for that, the
 * dialog says so in place of the steps, which the server would refuse; Try again reads the state and
 * the session again, and the steps come back once set-up is available. `onCheck()` has the page read the session
 * (after the recovery codes are saved, and on `two_step_already_on`), which closes the dialog when
 * set-up is no longer required, and resolves to the session read it applied or looked at, or null
 * when none could decide; `onHold(true)` as the set-up sends its code (the reply may carry the
 * recovery codes) and `onHold(false)` when that reply carries none, or once the codes are saved: the
 * page keeps the dialog open while held, whatever the session read says of the requirement;
 * `onMayBeOn` is the page's too (story 12.1): what it says outlives this dialog, which its session read may close;
 * `accountId` is the account the dialog was opened for, and `onWrongAccount` the page's read of the session
 * when a step is refused `account_changed` (SCRUM-298);
 * `onSessionLost`, `onSessionChanging`, `onSignedOut` and `pendingSignOut` are the page's (story
 * 1.6: E1, the sign-out flow and its warning, of what would be lost since version 6 story 2.3); `closingDone()` answers whether the
 * dialog is closing because set-up is done (focus then goes to the page's heading).
 *
 * Story 1.16 (D-19; spec 4, rulings 1 to 3): the confirm gives this session a new token, so it runs
 * through the page's hold (`runSetupConfirm`), which retires the session reads in flight as it starts
 * and settles (as My account's does around a password change), never applies a read that crossed it
 * (it would answer signed out on the old cookie and take the codes off the screen), and tells the
 * other tabs when the codes arrive. `onSessionChanging` is Sign out's.
 */
export default function TwoStepRequiredDialog({ accountId, onWrongAccount, onCheck, onHold, onMayBeOn, onSessionLost, onSessionChanging, runSetupConfirm, onSignedOut, pendingSignOut, closingDone }) {
  const headingId = useId();
  const [email, setEmail] = useState('');
  const heading = useRef(null);
  // A new set-up starts at step 1 each time this changes: Cancel in steps 1 and 2 (nothing else
  // closes the dialog), and the codes saved while a session read still says set-up is required.
  const [attempt, setAttempt] = useState(0);
  const [warning, setWarning] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const signOutRunning = useRef(false);
  const warningNow = useRef(false);
  warningNow.current = warning;
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  // The line that stands in place of the steps while set-up is not available, `{ message, at }` (a new
  // object each time it is said, so that it takes focus again), or null: the steps are shown.
  const [unavailable, setUnavailable] = useState(null);
  const [looking, setLooking] = useState(false);
  // Raised by each request of the set-up and each look again: the first state read, if it answers after one, is too
  // old to take the steps away, or the recovery codes (the request's own answer says whether set-up is available).
  const asked = useRef(0);
  const onCheckNow = useRef(onCheck);
  onCheckNow.current = onCheck;
  useEffect(() => {
    const since = performance.now();
    readTwoStepState().then((result) => {
      if (!live.current || result.kind !== 'state') return;
      setEmail(result.state.email);
      // Already on (set up in another tab before this one opened): the session read closes it.
      if (result.state.enabled) onCheckNow.current();
      else {
        noteTwoStepSettled(since);
        const line = UNAVAILABLE[result.state.availability];
        if (line && asked.current === 0 && !leaving()) setUnavailable({ message: line, at: since });
      }
    }, () => {});
  }, []);

  /** Whether the person is signing out, or is asked whether to: an answer that comes then changes nothing and moves no focus. */
  const leaving = () => signOutRunning.current || warningNow.current;

  /** Try again: the requirement may be gone, two-step verification on, or set-up available by now. */
  async function lookAgain() {
    if (looking || leaving()) return;
    setLooking(true);
    asked.current += 1;
    const since = performance.now();
    // The session read closes the dialog when set-up is no longer required.
    const [result, session] = await Promise.all([readTwoStepState(), Promise.resolve(onCheck()).catch(() => null)]);
    if (!live.current) return;
    setLooking(false);
    if (leaving()) return;
    if (result.kind === 'state' && result.state.enabled) {
      // On already: the session is read once more, as the read above may have been overtaken by a newer one.
      setUnavailable({ message: REFUSALS.two_step_already_on.message, at: since });
      onCheck();
      return;
    }
    if (result.kind === 'state') {
      noteTwoStepSettled(since);
      const line = UNAVAILABLE[result.state.availability];
      setUnavailable(line ? { message: line, at: since } : null);
      if (!line) setAttempt((count) => count + 1);
      return;
    }
    // Not known: neither line of the key is said, nor that the session ended when its own read says that it has not.
    setUnavailable({ message: result.kind === 'signedOut' && session?.kind !== 'signedIn' ? result.message : NOT_CHECKED, at: since });
  }

  function done() {
    // The codes are saved: the dialog may close, at once if a read has already found set-up done.
    onHold?.(false);
    Promise.resolve(onCheck()).then((read) => {
      // Still open, and a read says set-up is required again (reset meanwhile): it starts afresh. A
      // read that could not decide leaves the codes on screen, and their button reads again.
      if (live.current && read?.kind === 'signedIn' && read.twoStepSetupRequired === true) setAttempt((count) => count + 1);
    }, () => {});
  }

  function refused(result) {
    // Set up in another tab meanwhile (D-17): the session read closes the dialog.
    if (result?.message === REFUSALS.two_step_already_on.message) onCheck();
    // Found by a step, when the state read came earlier or was lost: the line takes the steps' place.
    if (Object.values(UNAVAILABLE).includes(result?.message)) setUnavailable({ message: result.message, at: performance.now() });
  }

  // Where focus goes once the warning has gone: the button it came from.
  const signOutButton = useRef(null);
  const focusSignOut = useRef(false);
  useLayoutEffect(() => {
    if (!focusSignOut.current || warning) return;
    focusSignOut.current = false;
    signOutButton.current?.focus();
  }, [warning]);
  const [sayNothingWaiting, signOutStatus] = useSignOutStatus(pendingSignOut);

  function cancelSignOut() {
    focusSignOut.current = true;
    setWarning(false);
  }

  // Focus that was in the warning goes to the dialog's heading; a field being typed in keeps it.
  function takeBackWarning({ hadFocus }) {
    setWarning(false);
    sayNothingWaiting(true);
    if (hadFocus) heading.current?.focus();
  }

  function signOut() {
    if (signOutRunning.current) return;
    setSignOutError('');
    sayNothingWaiting(false);
    if (pendingSignOut?.has()) {
      setWarning(true);
      return;
    }
    sendSignOut();
  }

  function confirmSignOut() {
    pendingSignOut?.remove();
    focusSignOut.current = true;
    setWarning(false);
    sendSignOut();
  }

  async function sendSignOut() {
    if (signOutRunning.current) return;
    signOutRunning.current = true;
    setSigningOut(true);
    let confirmed = false;
    try {
      onSessionChanging?.();
      confirmed = await requestSignOut();
    } catch {
      confirmed = false;
    } finally {
      signOutRunning.current = false;
      if (live.current) setSigningOut(false);
    }
    if (confirmed) { onSignedOut?.(); return; }
    if (live.current) setSignOutError(SIGN_OUT_NOT_CONFIRMED);
  }

  const known = unavailable !== null && Object.values(UNAVAILABLE).includes(unavailable.message);
  const lead = unavailable === null ? LEAD : known ? LEAD_UNAVAILABLE : LEAD_UNKNOWN;

  return (
    <AccountModal testId="two-step-required" labelledBy={headingId} headingRef={heading} closingDone={closingDone} closesOthers>
      <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{HEADING}</h2>
      <p className="two-step-modal-lead">{lead}</p>
      <div className="two-step-modal-steps">
        {unavailable ? (
          <>
            <Alert alert={unavailable}/>
            <div className="two-step-row">
              <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={lookAgain} aria-disabled={looking || warning || signingOut ? true : undefined}>{looking ? 'Checking…' : 'Try again'}</button>
            </div>
          </>
        ) : <TwoStepSetup
          key={attempt} accountId={accountId} onWrongAccount={onWrongAccount} email={email} headingLevel={3} doneLabel="I have saved my codes"
          onDone={done} onCancel={() => setAttempt((count) => count + 1)} onSessionLost={onSessionLost} onRefused={refused} onHold={onHold} onMayBeOn={onMayBeOn}
          runConfirm={runSetupConfirm} onBusy={() => { asked.current += 1; }}
        />}
      </div>
      <div className="two-step-modal-signout">
        {signOutError && <p role="alert" className="two-step-modal-error">{signOutError}</p>}
        {warning ? (
          <SignOutWarning pendingSignOut={pendingSignOut} onConfirm={confirmSignOut} onCancel={cancelSignOut} onNothingLeft={takeBackWarning}/>
        ) : (
          <button ref={signOutButton} type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={signOut} aria-disabled={signingOut ? true : undefined}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        )}
        {signOutStatus}
      </div>
    </AccountModal>
  );
}
