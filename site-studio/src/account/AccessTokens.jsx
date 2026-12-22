import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CheckCircle, Clock, Prohibit, Warning } from '@phosphor-icons/react';
import { ACCESS_TOKENS_ACTIVE_MAX } from '../../shared/accessTokens.ts';
import { expiryWording } from '../admin/invitationRules.js';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { Alert } from './TwoStepSetup.jsx';
import CreateTokenPanel from './CreateTokenPanel.jsx';
import { TOKEN_MESSAGES, activeCount, readAccessTokens, revokeAccessToken, revokedReasonLine, tokenState, withEntry } from './accessTokensClient.js';

// My account's Access tokens (S-29; story 1.19, build 10; D-2, D-3, D-5, D-16): the person's tokens, each with what it
// may do, where, until when and its state; Revoke, asked once more below the list; and Create token, a panel above My
// account. The list is read when the section is first drawn, after each change, and with My account after a sign-in in
// place. A read that fails keeps the list as last read. A new token itself never comes here: only its entry does.

const QUIET = { message: '', at: 0 };

// A label and a shape, never colour alone (standing rule 3).
const CHIPS = {
  active: { label: 'Active', Shape: CheckCircle },
  expiresSoon: { label: 'Expires soon', Shape: Warning },
  expired: { label: 'Expired', Shape: Clock },
  revoked: { label: 'Revoked', Shape: Prohibit },
};

function TokenChip({ state }) {
  const { label, Shape } = CHIPS[state];
  return (
    <span className="ui-chip access-token-chip" data-testid="access-token-state" data-state={state}>
      <Shape size={16} weight="fill" aria-hidden="true"/>{label}
    </span>
  );
}

/** What a token reaches: all of the person's projects, or the chosen ones the person is still a member of. */
function Reach({ token }) {
  if (token.reach === 'all') return 'All of my projects';
  if (token.projects.length === 0) return 'None left';
  return token.projects.map((project, index) => <span key={project.id}>{index > 0 && ', '}<bdi>{project.name}</bdi></span>);
}

function TokenRow({ token, held, onRevoke, buttonRef }) {
  const state = tokenState(token);
  const ended = state === 'expired' || state === 'revoked';
  // Under the date while the token still works, under the chip once it has expired.
  const lowered = token.expiryLowered ? <p className="access-token-line">{TOKEN_MESSAGES.lowered}</p> : null;
  const reason = state === 'revoked' ? revokedReasonLine(token.reason) : null;
  return (
    <tr data-ended={ended ? 'true' : undefined}>
      <th scope="row"><bdi>{token.name}</bdi></th>
      <td>{token.kind === 'read' ? 'Read only' : 'Read and draft'}</td>
      <td className="access-token-reach"><Reach token={token}/></td>
      <td>{expiryWording(token.expiresAt)}{!ended && lowered}</td>
      <td>{expiryWording(token.createdAt)}</td>
      <td>{token.lastUsedAt === null ? 'Never' : expiryWording(token.lastUsedAt)}</td>
      <td>
        <TokenChip state={state}/>
        {state === 'expired' && lowered}
        {reason && <p className="access-token-line">{reason}</p>}
      </td>
      <td>
        {/* By the server's word alone: a device whose clock runs ahead must not take Revoke from a token that works. */}
        {token.state === 'active' && (
          <button type="button" ref={buttonRef} className="ui-button ui-button-secondary two-step-secondary" onClick={onRevoke} aria-disabled={held ? true : undefined}>
            Revoke<span className="sr-only"> <bdi>{token.name}</bdi></span>
          </button>
        )}
      </td>
    </tr>
  );
}

/** Revoke's question, below the list; its heading takes focus. */
function RevokeStep({ name, sending, onConfirm, onKeep }) {
  const headingId = useId();
  const headingRef = useFocusOnMount();
  return (
    <div className="two-step-step" role="group" aria-labelledby={headingId}>
      <h4 id={headingId} ref={headingRef} tabIndex={-1} className="ui-focus-target two-step-heading">Revoke &quot;<bdi>{name}</bdi>&quot;?</h4>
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
      {revoked && <>&quot;<bdi>{revoked.name}</bdi>&quot; was revoked.</>}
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

  /** Reads the list; answers 'read', 'failed', or 'superseded' when a later read or change took its place. */
  const read = useCallback(async () => {
    const mine = ++generation.current;
    const rotations = rotationCount();
    const reply = await readAccessTokens();
    if (!live.current || mine !== generation.current) return 'superseded';
    if (reply.kind === 'signedOut') {
      if (rotations !== rotationCount()) return read();
      await onSessionLost(reply.message);
      if (!live.current || mine !== generation.current) return 'superseded';
    }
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
  }, [onSessionLost, rotationCount, showUnknown]);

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
    setAsked({ id: token.id, name: token.name, press: presses.current });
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
      result = await revokeAccessToken({ accountId: account.accountId, tokenId: asked.id });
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
      // One that had expired meanwhile stays expired: its row says so.
      if (result.entry.state === 'revoked') setRevoked({ name: result.entry.name });
      else heading.current?.focus();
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
        <div className="ui-focus-ring access-tokens-scroll" role="region" aria-label="Your access tokens" tabIndex={0}>
          <table className="access-tokens-table">
            <thead>
              <tr>
                {['Name', 'Kind', 'Projects', 'Expires', 'Created', 'Last used', 'State'].map((name) => <th key={name} scope="col">{name}</th>)}
                <td/>
              </tr>
            </thead>
            <tbody>
              {list.tokens.map((token) => (
                <TokenRow
                  key={token.id} token={token} held={sending} onRevoke={() => ask(token)}
                  buttonRef={(button) => { if (button) revokeButtons.current.set(token.id, button); else revokeButtons.current.delete(token.id); }}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {asked && <RevokeStep key={asked.press} name={asked.name} sending={sending} onConfirm={revoke} onKeep={keep}/>}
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
