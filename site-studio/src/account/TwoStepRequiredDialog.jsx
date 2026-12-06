import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { REFUSALS } from '../../shared/refusal.ts';
import { openLayer } from '../modalLayer.js';
import { SIGN_OUT_NOT_CONFIRMED, SignOutWarning } from '../AccountMenu.jsx';
import { requestSignOut } from '../admin/signInClient.js';
import { TWO_STEP_DIALOG_OPENED_EVENT } from '../twoStepRequired.js';
import TwoStepSetup from './TwoStepSetup.jsx';
import TwoStepOffer from './TwoStepOffer.jsx';
import { readTwoStepState } from './twoStepClient.js';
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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const HEADING = 'Set up two-step verification';
const LEAD = 'An administrator requires two-step verification for your account. Set it up to continue. Anything you were doing stays on this page.';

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
 * dialog's pattern, story 1.6, spec 7a1): the top of the dialog stack (`modalLayer.js`), with
 * everything else under the body inert and hidden from assistive technology while it is open. Tab
 * and Shift+Tab stay inside; Escape does nothing, and so does a close request the browser lets
 * through (the dialog opens again at once). Focus moves to `headingRef` as it opens, in the same task
 * (a layout effect). With `closesOthers`, as it opens it raises `TWO_STEP_DIALOG_OPENED_EVENT`, so My
 * account and the invite panel close (the set-up-only dialog, D-17; the offer leaves them open
 * beneath, inert). When it unmounts, focus goes to the page's main heading if `closingDone()`
 * answers true (its work is done and the page is shown again); otherwise the next view decides focus.
 */
export function AccountModal({ testId, labelledBy, label, headingRef, closingDone, closesOthers = false, children }) {
  const element = useRef(null);
  const layer = useRef(null);
  const live = useRef(true);
  const closingDoneNow = useRef(closingDone);
  closingDoneNow.current = closingDone;

  useLayoutEffect(() => {
    live.current = true;
    const dialog = element.current;
    layer.current = openLayer({ element: dialog, isolate: true });
    const open = () => {
      try { dialog?.showModal(); } catch { dialog?.setAttribute('open', ''); }
    };
    open();
    const reopen = () => {
      if (!live.current || !dialog?.isConnected || dialog.open) return;
      open();
      headingRef.current?.focus();
    };
    dialog?.addEventListener('close', reopen);
    // My account, or another dialog of the page that listens, closes now: this one is the only one.
    if (closesOthers) window.dispatchEvent(new Event(TWO_STEP_DIALOG_OPENED_EVENT));
    headingRef.current?.focus();
    return () => {
      live.current = false;
      dialog?.removeEventListener('close', reopen);
      if (dialog?.open) dialog.close();
      layer.current?.close();
      layer.current = null;
      if (closingDoneNow.current?.() === true) focusPageHeading();
    };
    // Opened once; the heading is the same element for the dialog's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function keydown(event) {
      if (!layer.current?.isTop()) return;
      const dialog = element.current;
      if (dialog && !dialog.contains(event.target)) event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((item) => item.offsetParent !== null || item === document.activeElement);
      if (items.length === 0) { event.preventDefault(); headingRef.current?.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = dialog.contains(active);
      const outOfOrder = inside && !items.includes(active);
      const beforeFirst = outOfOrder && Boolean(first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING);
      const afterLast = outOfOrder && Boolean(last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (event.shiftKey && (active === first || !inside || beforeFirst)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !inside || afterLast)) { event.preventDefault(); first.focus(); }
    }
    // Keys pressed in the dialog stop here, so the page's own shortcuts never act behind it.
    const dialog = element.current;
    const contain = (event) => event.stopPropagation();
    document.addEventListener('keydown', keydown, true);
    dialog?.addEventListener('keydown', contain);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      dialog?.removeEventListener('keydown', contain);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <dialog
      ref={element} className="two-step-modal-backdrop" data-testid={testId} aria-modal="true" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}
      closedby="none" onCancel={(event) => event.preventDefault()}
    >
      <div className="two-step-modal">{children}</div>
    </dialog>,
    document.body,
  );
}

/**
 * The offer after a sign-in (story 1.11, spec 7; D-14): story 1.5's offer (`TwoStepOffer`) in the same
 * modal shell, over the page the sign-in reached, so the page, its address and the reset notice are
 * kept. Named by the offer's heading text, which stays the dialog's name while its set-up steps show.
 * `state` is `{ email }`; `onContinue()` closes it (Skip for now, or the set-up done).
 */
export function TwoStepOfferDialog({ state, onContinue, onSessionLost, closingDone }) {
  const heading = useRef(null);
  return (
    <AccountModal testId="two-step-offer" label="Protect your account" headingRef={heading} closingDone={closingDone}>
      <TwoStepOffer state={state} onContinue={onContinue} onSessionLost={onSessionLost} headingLevel={2} headingRef={heading}/>
    </AccountModal>
  );
}

/**
 * The dialog. It reads the account's two-step state as it opens, for the password form's hidden user
 * name (the set-up's own start reply names the account for the codes file), and reads the session
 * when that state says two-step verification is already on. `onCheck()` has the page read the session
 * (after the recovery codes are saved, and on `two_step_already_on`), which closes the dialog when
 * set-up is no longer required, and resolves to the session read it applied or looked at, or null
 * when none could decide; `onHold(true)` as the set-up sends its code (the reply may carry the
 * recovery codes) and `onHold(false)` when that reply carries none, or once the codes are saved: the
 * page keeps the dialog open while held, whatever the session read says of the requirement;
 * `onSessionLost`, `onSessionChanging`, `onSignedOut` and `pendingSignOut` are the page's (story
 * 1.6: E1, the sign-out flow and its pending-input warning); `closingDone()` answers whether the
 * dialog is closing because set-up is done (focus then goes to the page's heading).
 */
export default function TwoStepRequiredDialog({ onCheck, onHold, onSessionLost, onSessionChanging, onSignedOut, pendingSignOut, closingDone }) {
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
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const onCheckNow = useRef(onCheck);
  onCheckNow.current = onCheck;
  useEffect(() => {
    readTwoStepState().then((result) => {
      if (!live.current || result.kind !== 'state') return;
      setEmail(result.state.email);
      // Already on (set up in another tab before this one opened): the session read closes it.
      if (result.state.enabled) onCheckNow.current();
    }, () => {});
  }, []);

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
  }

  function signOut() {
    if (signOutRunning.current) return;
    setSignOutError('');
    if (pendingSignOut?.has()) {
      setWarning(true);
      return;
    }
    sendSignOut();
  }

  function confirmSignOut() {
    pendingSignOut?.remove();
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

  return (
    <AccountModal testId="two-step-required" labelledBy={headingId} headingRef={heading} closingDone={closingDone} closesOthers>
      <h2 id={headingId} ref={heading} tabIndex={-1}>{HEADING}</h2>
      <p className="two-step-modal-lead">{LEAD}</p>
      <div className="two-step-modal-steps">
        <TwoStepSetup
          key={attempt} email={email} headingLevel={3} doneLabel="I have saved my codes"
          onDone={done} onCancel={() => setAttempt((count) => count + 1)} onSessionLost={onSessionLost} onRefused={refused} onHold={onHold}
        />
      </div>
      <div className="two-step-modal-signout">
        {signOutError && <p role="alert" className="two-step-modal-error">{signOutError}</p>}
        {warning ? (
          <SignOutWarning onConfirm={confirmSignOut} onCancel={() => setWarning(false)}/>
        ) : (
          <button type="button" className="two-step-secondary" onClick={signOut} aria-disabled={signingOut ? true : undefined}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        )}
      </div>
    </AccountModal>
  );
}
