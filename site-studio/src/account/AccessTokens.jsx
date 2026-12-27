import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ACCESS_TOKENS_ACTIVE_MAX } from '../../shared/accessTokens.ts';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { Alert } from './TwoStepSetup.jsx';
import { AccessTokenList, CreatedText, RevokedText } from './AccessTokenList.jsx';
import CreateTokenPanel from './CreateTokenPanel.jsx';
import { TOKEN_MESSAGES, activeCount, readAccessTokens, revokeAccessToken, withEntry } from './accessTokensClient.js';

// My account's Access tokens (S-29; story 1.19, build 10; D-2, D-3, D-5, D-16): the person's tokens, drawn by
// AccessTokenList.jsx, which a user's detail shares; Revoke, asked once more below the list; and Create token, a panel
// above My account. The list is read when the section is first drawn, after each change, and with My account after a
// sign-in in place. A read that fails keeps the list as last read, and so does one that answers another account's
// list, which is never shown (build 12). A new token itself never comes here: only its entry does.

const QUIET = { message: '', at: 0 };

/** Revoke's question, below the list; its heading takes focus, described by when the token was made: two may have one name. */
function RevokeStep({ name, createdAt, sending, onConfirm, onKeep }) {
  const headingId = useId();
  const createdId = useId();
  const headingRef = useFocusOnMount();
  return (
    <div className="two-step-step" role="group" aria-labelledby={headingId}>
      <h4 id={headingId} ref={headingRef} tabIndex={-1} aria-describedby={createdId} className="ui-focus-target two-step-heading">Revoke &quot;<bdi>{name}</bdi>&quot;?</h4>
      <p id={createdId} className="two-step-text"><CreatedText createdAt={createdAt}/></p>
      <p className="two-step-text">It stops working at once and cannot be turned on again. What it has done stays.</p>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={onConfirm} aria-disabled={sending ? true : undefined}>Revoke token</button>
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={onKeep} aria-disabled={sending ? true : undefined}>Keep it</button>
      </div>
    </div>
  );
}

/** What a revoke did; it takes focus as it is shown, since the button that had it is gone. */
function RevokedLine({ revoked }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (revoked) ref.current?.focus(); }, [revoked]);
  return (
    <p ref={ref} tabIndex={-1} role="status" className="ui-focus-target account-status">
      {revoked && <RevokedText entry={revoked}/>}
    </p>
  );
}

/**
 * `administrator` is the role in My account's own session read. `resumes` changes when My account is read again after a
 * sign-in in place; `onResume` is My account's own part of that, for the panel above it. `rotationCount` answers how
 * often this dialog changed the session's cookie: a read that crossed a change and answers signed out is made again.
 * `onSessionLost`, `onWrongAccount` and `onBusy` are as for My account's other sections.
 */
export default function AccessTokens({ account, administrator, resumes, onResume, rotationCount, onSessionLost, onWrongAccount, onBusy }) {
  const { accountId } = account;
  const headingId = useId();
  const heading = useRef(null);
  const createButton = useRef(null);
  const retryButton = useRef(null);
  const revokeButtons = useRef(new Map());
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [creating, setCreating] = useState(false);
  // The token whose question is open, as it was listed when Revoke was pressed, and the number of that press.
  const [asked, setAsked] = useState(null);
  const presses = useRef(0);
  const [sending, setSending] = useState(false);
  const [alert, setAlert] = useState(QUIET);
  const [revoked, setRevoked] = useState(null);
  const inFlight = useRef(false);
  const live = useRef(true);
  const generation = useRef(0);
  // The line for a revoke without an answer, until a read has succeeded: it says that the list was read again. While the
  // Create token panel is open it is held, since it takes focus; `unknownDue` says that a read succeeded meanwhile.
  const unknown = useRef('');
  const unknownDue = useRef(false);
  const panelOpen = useRef(false);
  // What takes focus once it is drawn: 'back' after the panel closed, 'retry' after a read that failed.
  const focusNext = useRef(null);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /** Shows the line held for a revoke without an answer; it takes focus. */
  const showUnknown = useCallback(() => {
    setAlert({ message: unknown.current, at: Date.now() });
    unknown.current = '';
    unknownDue.current = false;
  }, []);

  /** Reads the list; answers 'read', 'failed' (another account's list too), or 'superseded' when a later read or change took its place. */
  const read = useCallback(async () => {
    const mine = ++generation.current;
    const rotations = rotationCount();
    const reply = await readAccessTokens(accountId);
    if (!live.current || mine !== generation.current) return 'superseded';
    if (reply.kind === 'signedOut') {
      if (rotations !== rotationCount()) return read();
      await onSessionLost(reply.message);
      if (!live.current || mine !== generation.current) return 'superseded';
    }
    if (reply.kind === 'otherAccount') onWrongAccount();
    if (reply.kind !== 'tokens') {
      setFailed(true);
      return 'failed';
    }
    setList(reply.data);
    setFailed(false);
    if (unknown.current) {
      if (panelOpen.current) unknownDue.current = true;
      else showUnknown();
    }
    return 'read';
  }, [accountId, onSessionLost, onWrongAccount, rotationCount, showUnknown]);

  useEffect(() => { read(); }, [read, resumes]);

  useLayoutEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (next === 'back') (createButton.current ?? heading.current)?.focus();
    if (next === 'retry') retryButton.current?.focus();
  });

  /** Shows a change's own entry at once, whatever the read after it answers; a read in flight is out of date. */
  function show(entry) {
    ++generation.current;
    setList((current) => withEntry(current, entry));
    read();
  }

  async function retry(event) {
    if (retrying) return;
    const button = event.currentTarget;
    setRetrying(true);
    const hadUnknown = unknown.current !== '';
    const outcome = await read();
    if (!live.current) return;
    setRetrying(false);
    // The button is gone now: focus goes to the line shown in its place, or to the heading, unless the person moved it.
    const active = document.activeElement;
    if (outcome === 'read' && !hadUnknown && (active === button || active === document.body || active === null)) heading.current?.focus();
  }

  function ask(token) {
    if (inFlight.current) return;
    setAlert(QUIET);
    setRevoked(null);
    presses.current += 1;
    setAsked({ id: token.id, name: token.name, createdAt: token.createdAt, press: presses.current });
  }

  function keep() {
    if (inFlight.current) return;
    (revokeButtons.current.get(asked.id) ?? heading.current)?.focus();
    setAsked(null);
  }

  async function revoke() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    // Close and Escape wait for the reply, as for My account's other changes.
    onBusy(true);
    setAlert(QUIET);
    unknown.current = '';
    let result;
    let lost = null;
    let outcome = null;
    try {
      result = await revokeAccessToken({ accountId, tokenId: asked.id });
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
      // Never sent again: the list says whether it is revoked, and the line waits for it.
      if (result.kind === 'noAnswer') {
        unknown.current = result.message;
        outcome = await read();
      }
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusy(false);
    }
    if (!live.current) return;
    if (result.kind === 'noAnswer') {
      setAsked(null);
      if (outcome === 'failed') focusNext.current = 'retry';
      return;
    }
    if (result.kind === 'revoked') {
      setAsked(null);
      setRevoked(result.entry);
      show(result.entry);
      return;
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'accountChanged') onWrongAccount();
    if (result.readAgain) {
      setAsked(null);
      read();
    }
  }

  function openPanel() {
    if (inFlight.current) return;
    setAlert(QUIET);
    setRevoked(null);
    panelOpen.current = true;
    setCreating(true);
  }

  function closePanel() {
    panelOpen.current = false;
    if (unknownDue.current) showUnknown();
    else focusNext.current = 'back';
    setCreating(false);
  }

  let create = null;
  if (list && !list.enabled) create = <p className="two-step-text">Agent access is turned off for this installation.</p>;
  else if (list && activeCount(list.tokens) >= ACCESS_TOKENS_ACTIVE_MAX) create = <p className="two-step-text">You have {ACCESS_TOKENS_ACTIVE_MAX} active tokens, the most allowed. Revoke one to create another.</p>;
  else if (list) {
    create = (
      <div className="two-step-row">
        <button type="button" ref={createButton} className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={openPanel} aria-disabled={sending ? true : undefined}>Create token</button>
      </div>
    );
  }

  return (
    <section className="account-section" data-testid="access-tokens" aria-labelledby={headingId} aria-busy={list === null && !failed ? true : undefined}>
      <h3 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target two-step-section-heading">Access tokens</h3>
      <p className="two-step-text">A token lets an AI agent or another program act for you. It can never do more than you can, and you can revoke it at any time.</p>
      <Alert alert={alert}/>
      {failed && (
        <>
          <p className="two-step-text">{TOKEN_MESSAGES.loadFailed}</p>
          <div className="two-step-row">
            <button type="button" ref={retryButton} className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={retry} aria-disabled={retrying ? true : undefined}>Try again</button>
          </div>
        </>
      )}
      {create}
      {list && list.tokens.length === 0 && <p className="two-step-text">You have no access tokens.</p>}
      {list && list.tokens.length > 0 && (
        <AccessTokenList
          tokens={list.tokens} label="Your access tokens" allProjects="All of my projects" held={sending} onRevoke={ask}
          buttonRef={(id, button) => { if (button) revokeButtons.current.set(id, button); else revokeButtons.current.delete(id); }}
        />
      )}
      {asked && <RevokeStep key={asked.press} name={asked.name} createdAt={asked.createdAt} sending={sending} onConfirm={revoke} onKeep={keep}/>}
      <RevokedLine revoked={revoked}/>
      {creating && list && (
        <CreateTokenPanel
          account={account} administrator={administrator} list={list} onCreated={show} onReadAgain={read} onClose={closePanel}
          onResume={onResume} onSessionLost={onSessionLost} onWrongAccount={onWrongAccount} onBusy={onBusy}
        />
      )}
    </section>
  );
}
