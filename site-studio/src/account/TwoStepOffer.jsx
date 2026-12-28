import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Message } from '../ui/Message.jsx';
import { loadTwoStepSetup } from './twoStepSetupChunk.js';
import './account.css';

// Story 1.5's offer to set up two-step verification ("Protect your account"; CAP-8, D-11), taken out
// of the invitation page (story 1.11, spec 7; D-14) so the page can also show it after a sign-in whose
// reply carries `offerTwoStep` (after an administrator's two-step reset, or a reset link's use with
// two-step off). Its text and order are story 1.5's, unchanged. It never reloads the page: the host
// decides what continuing does through `onContinue` (the invitation page loads the app in a fresh
// document, as before; after a sign-in the page underneath is shown, with the reset notice and the
// address kept).

const NOT_LOADED = 'The set-up could not be loaded. Check the connection and try again, or skip for now and turn it on later from My account.';

/**
 * A heading at the level the host needs, focusable by script. Not `TwoStepSetup`'s own, so the set-up's
 * code stays out of this module and loads only when the person chooses to set up (story 1.5's offer).
 */
function Heading({ level, headingRef, children }) {
  const Tag = `h${Math.min(Math.max(level, 1), 6)}`;
  return <Tag ref={headingRef} tabIndex={-1} className="ui-focus-target">{children}</Tag>;
}

/** Shows `children` as they are: the default frame, for a host that draws its own. */
function Bare({ children }) {
  return children;
}

/**
 * The offer. `state` is the two-step state read for the account (`email` is used); `accountId` and
 * `onWrongAccount` are the set-up's (SCRUM-298: the app reads the session, the invitation page opens
 * the app); `onContinue()`
 * is called by Skip for now, by the set-up's closing button, and, without `onSessionLost`, when the set-up's server answers that the session ended (the
 * invitation page's behaviour); `onSessionLost`, when given, takes that answer instead (story 1.6's
 * E1). `Frame` wraps each view (the invitation page's card); `headingLevel` is the level of the
 * offer's heading and of each set-up step's; `headingRef`, when given, receives the offer's heading.
 * A set-up whose code cannot be loaded leaves the offer as it is, with a line and Try again, and lets
 * the hold go (SCRUM-294).
 *
 * Story 1.16, spec 4 (D-15; deferred row 1050): the offer's own set-up takes a hold of its own, from
 * "Set up two-step verification" to the recovery codes' closing button: `onHold(true)` as the set-up
 * is chosen, `onHold(false)` when it is cancelled back to the offer. While held the page does not draw
 * the set-up-only dialog over the offer, so recovery codes made just as the requirement was turned on
 * stay on screen. `onDone()` is the closing button (default `onContinue`): the page reads the session
 * and releases the hold when that read answers. `runSetupConfirm(request)`, when given, runs the
 * set-up's confirm through the page's hold (the confirm may give the session a new cookie). `onMayBeOn`, when given, is
 * the set-up's (story 12.1).
 */
export default function TwoStepOffer({ accountId, onWrongAccount, state, onContinue, onDone = onContinue, onHold, onMayBeOn, onSessionLost, runSetupConfirm, Frame = Bare, headingLevel = 1, headingRef }) {
  const ownHeading = useRef(null);
  const heading = headingRef ?? ownHeading;
  const [settingUp, setSettingUp] = useState(false);
  const [TwoStepSetup, setTwoStepSetup] = useState(null);
  // In a layout effect, so focus has moved by the time the offer can be seen or used.
  useLayoutEffect(() => { if (!settingUp) heading.current?.focus(); }, [settingUp, heading]);
  // The line of a set-up that could not be loaded, a new object each time it is said so that it takes focus again, or
  // null. `failed` keeps the button's name through the next try, which takes the line away.
  const [failure, setFailure] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadingNow = useRef(false);
  const alert = useRef(null);
  useLayoutEffect(() => { if (failure) alert.current?.focus(); }, [failure]);
  // Skipped or gone: a load that answers then changes nothing.
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => { left.current = true; };
  }, []);

  async function setUp() {
    if (loadingNow.current) return;
    loadingNow.current = true;
    setLoading(true);
    setFailure(null);
    // Held from the choice, so a set-up already scanned is not replaced when the requirement arrives:
    // its start and its confirm are set-up-only routes.
    onHold?.(true);
    try {
      const module = await loadTwoStepSetup();
      if (left.current) return;
      setTwoStepSetup(() => module.default);
      setSettingUp(true);
      setFailed(false);
    } catch {
      if (left.current) return;
      onHold?.(false);
      setFailed(true);
      setFailure({});
    } finally {
      loadingNow.current = false;
      setLoading(false);
    }
  }

  function skip() {
    left.current = true;
    onContinue();
  }

  if (settingUp && TwoStepSetup) {
    return (
      <Frame>
        <TwoStepSetup
          accountId={accountId} onWrongAccount={onWrongAccount} email={state.email} headingLevel={headingLevel} doneLabel="Continue to Site Survey Design"
          onDone={onDone} onCancel={() => { onHold?.(false); setSettingUp(false); }} onSignedOut={onContinue} onSessionLost={onSessionLost}
          onMayBeOn={onMayBeOn} runConfirm={runSetupConfirm}
        />
      </Frame>
    );
  }
  return (
    <Frame>
      <Heading level={headingLevel} headingRef={heading}>Protect your account</Heading>
      <p className="invitation-lead">
        Turn on two-step verification now? After your password, signing in will also ask for a code from an authenticator app on your phone. You can turn it on later from My account.
      </p>
      <Message messageRef={alert} className="two-step-alert" empty={!failure}>{failure ? NOT_LOADED : ''}</Message>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={setUp} aria-disabled={loading ? true : undefined}>{failed ? 'Try again' : 'Set up two-step verification'}</button>
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={skip}>Skip for now</button>
      </div>
    </Frame>
  );
}
