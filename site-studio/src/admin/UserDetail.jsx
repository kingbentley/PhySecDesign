import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { USERS_PATH } from './administrationAddress.js';
import { REFUSALS } from '../../shared/refusal.ts';
import { DETAIL_MESSAGES as TEXT, USERS_MESSAGES, mergeEntry, notSaved, readDetail, sendAccountChange } from './usersClient.js';
import { RoleChip, StateChip } from './UsersTable.jsx';

// A user's detail (S-30; story 1.10, spec 6; CAP-4, CAP-6; D-1, D-5, D-10, D-15, D-17 to D-20), at
// /administration/users/<id>, drawn by AdministrationPage in place of the table. It reads the person
// with `accountDetail` (so an account beyond the table's cap opens too) and shows the name as its
// heading, "Back to Users", the chips, the memberships (D-5), and the controls by state (D-20): Name
// (Save name), Installation role (Change role) and Account (Deactivate, or Reactivate when
// deactivated). Spec 7 adds Email and Sessions.
//
// A role change and Deactivate ask first in an inline step (D-15): focus moves to the step's heading
// as it appears (a layout effect, deferred row A7), and Cancel returns focus to its control by script
// (WebKit does not focus a pressed button). On one's own account the step adds its sentence. Rename
// and Reactivate act at once. Each change sends the version read; a success updates the person from
// the bare entry (`mergeEntry` keeps the read's other fields), shows its status line and moves focus
// there by script; one on the signed-in account brings the session read (the menu's name and role).
//
// The last administrator (D-19): when the person is an active administrator and the Users read's
// `activeAdministrators` (the page's read, passed in) is 1, Change role and Deactivate are
// aria-disabled, still focusable, with the reason beside each (aria-describedby); the server's
// `last_administrator` stays the guard.
//
// Outcomes (D-17, D-18): every refusal keeps what was typed and is never sent again; its line ("Not
// saved: …") is shown in the control's section. `administrator_only` and `account_changed` bring the
// session read; `user_changed` offers Read again, which reads the person and keeps the typed name; a
// lost session goes to story 1.9's D-10 (the page's session read). After no answer the person is read
// again at once, and no change is sent until a read has answered (the change may have landed): a press
// before then reads instead of sending.

const NO_LINES = { name: null, role: null, account: null };

/** A section's refusal line (`{ message, readAgain }`), beside its control; Read again after `user_changed`. */
function Line({ line, lineRef, onReadAgain }) {
  if (!line) return null;
  return (
    <div className="user-detail-line">
      <p role="alert" ref={lineRef} tabIndex={-1}>{line.message}</p>
      {line.readAgain && <button type="button" className="users-button secondary" onClick={onReadAgain}>{TEXT.readAgain}</button>}
    </div>
  );
}

/** An inline confirmation step (D-15), a group named by its question, which is its heading. */
function Step({ text, self, headingRef, onConfirm, onCancel }) {
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} className="user-detail-step">
      <h4 id={headingId} ref={headingRef} tabIndex={-1}>{text.question}</h4>
      <p>{text.detail}</p>
      {self && <p className="user-detail-self">{self}</p>}
      <div className="user-detail-step-actions">
        <button type="button" className="users-button" onClick={onConfirm}>{text.confirm}</button>
        <button type="button" className="users-button secondary" onClick={onCancel}>{TEXT.cancel}</button>
      </div>
    </div>
  );
}

/** The memberships (D-5): All projects for an administrator; None; or each project with its role. */
function Memberships({ person }) {
  if (person.role === 'administrator') return <p className="user-detail-projects">{TEXT.projects} {USERS_MESSAGES.allProjects}</p>;
  if (person.projects.length === 0) return <p className="user-detail-projects">{TEXT.projects} {USERS_MESSAGES.noProjects}</p>;
  return (
    <div className="user-detail-projects">
      <p>{TEXT.projects}</p>
      <ul>
        {person.projects.map((project) => (
          <li key={project.id}>{`${project.name} — ${TEXT.memberRoles[project.role] ?? project.role}`}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * `userId` is the address's id; `account` the session's `{ accountId, name, role }`;
 * `activeAdministrators` the Users read's count, or null while the page has none; `onCountMayChange`
 * reads Users again after a change of role or state; `refresh` rises when the session-ended dialog
 * closes as the same account, to read the person again; `standardOnly` is the standard user's text.
 */
export function UserDetail({ userId, account, activeAdministrators, onCountMayChange, onSessionLost, onAccountChanged, refresh = 0, standardOnly }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'notFound', message } | { state: 'adminOnly' } | { state: 'loaded' }
  const [view, setView] = useState({ state: 'loading' });
  const [person, setPerson] = useState(null);
  const [nameValue, setNameValue] = useState('');
  const [status, setStatus] = useState('');
  const [lines, setLines] = useState(NO_LINES);
  const [confirm, setConfirm] = useState(null); // null | 'role' | 'deactivate'
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  // After no answer, true until a read of the person has answered (D-18).
  const mustRead = useRef(false);
  const live = useRef(true);
  const generation = useRef(0);

  const headingRef = useRef(null);
  const statusRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const nameFieldRef = useRef(null);
  const roleButton = useRef(null);
  const accountButton = useRef(null);
  const retryButton = useRef(null);
  const lineRefs = { name: useRef(null), role: useRef(null), account: useRef(null) };
  const headingId = useId();
  const nameHeadingId = useId();
  const roleHeadingId = useId();
  const accountHeadingId = useId();
  const roleReasonId = useId();
  const accountReasonId = useId();

  // Where focus goes once the next view is drawn (deferred row A7: a layout effect, as it appears).
  const focusAfter = useRef(null);
  const [, setFocusRequest] = useState(0);
  const requestFocus = useCallback((target) => {
    focusAfter.current = target;
    setFocusRequest((count) => count + 1);
  }, []);

  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const accountChangedNow = useRef(onAccountChanged);
  accountChangedNow.current = onAccountChanged;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /**
   * Reads the person. The first read (and Try again) replaces the view with its outcome; a read again
   * (`inPlace`: Read again, after no answer, after the session-ended dialog) keeps the detail and what
   * was typed, and shows a failure as the section's line (`keepLine`: a line already shown, the
   * no-answer one, is kept instead). Answers whether the person was read.
   */
  const read = useCallback(async ({ inPlace = false, section = null, keepLine = false } = {}) => {
    const mine = ++generation.current;
    const outcome = await readDetail(userId);
    if (!live.current || mine !== generation.current) return false;
    if (outcome.kind === 'detail') {
      mustRead.current = false;
      setPerson(outcome.person);
      if (!inPlace) {
        setNameValue(outcome.person.name);
        setView({ state: 'loaded' });
      }
      return true;
    }
    if (outcome.kind === 'adminOnly') accountChangedNow.current?.();
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let lost = null;
    if (outcome.kind === 'signedOut') {
      lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
      if (!live.current || mine !== generation.current) return false;
    }
    if (inPlace) {
      // A read made for a change: a refusal is worded as that change's (D-17, D-18); the person
      // not found is account_not_found's own message, as the detail says it (wording.md).
      let message = TEXT.loadFailed;
      if (outcome.kind === 'adminOnly') message = TEXT.accessChanged;
      else if (outcome.kind === 'accountChanged') message = notSaved(REFUSALS.account_changed.message);
      else if (outcome.kind === 'notFound') message = outcome.message;
      else if (outcome.kind === 'signedOut') message = lost;
      if (message && section && !keepLine) setLines((current) => ({ ...current, [section]: { message } }));
      return false;
    }
    if (outcome.kind === 'notFound') setView({ state: 'notFound', message: outcome.message });
    else if (outcome.kind === 'adminOnly') setView({ state: 'adminOnly' });
    else setView({ state: 'failed', message: lost ?? TEXT.loadFailed });
    return false;
  }, [userId]);

  useEffect(() => { read(); }, [read]);

  // The session-ended dialog closed over the page as the same account: the person is read again; a
  // read that fails then says so beside the name, the first control.
  const seenRefresh = useRef(refresh);
  useEffect(() => {
    if (refresh === seenRefresh.current) return;
    seenRefresh.current = refresh;
    if (view.state === 'loaded') read({ inPlace: true, section: 'name' });
    else read();
  }, [refresh, view.state, read]);

  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    let element = null;
    if (target === 'heading') element = headingRef.current;
    else if (target === 'retry') element = retryButton.current;
    else if (target === 'status') element = statusRef.current;
    else if (target === 'step') element = stepHeadingRef.current;
    else if (target === 'nameField') element = nameFieldRef.current;
    else if (target.line) element = lineRefs[target.line].current;
    // A request whose element this view does not have (Try again ending in the unknown person) is
    // dropped, so it cannot fire on a later view.
    focusAfter.current = null;
    element?.focus();
  });

  async function retry() {
    setView({ state: 'loading' });
    const found = await read();
    if (live.current) requestFocus(found ? 'heading' : 'retry');
  }

  const isSelf = person !== null && person.id === account.accountId;
  const lastAdministrator = person !== null && person.active && person.role === 'administrator' && activeAdministrators === 1;

  function showLine(section, line, { focus = false } = {}) {
    setLines((current) => ({ ...current, [section]: line }));
    if (focus) requestFocus({ line: section });
  }

  /**
   * Sends one change for `section`, never twice at once and never again after a refusal. `focusLine`
   * moves focus to a refusal's line (a step's buttons have gone); otherwise focus stays where it was.
   */
  async function send(change, section, extra = {}, { focusLine = false } = {}) {
    if (inFlight.current || !person) return;
    setStatus('');
    if (mustRead.current) {
      // No change is sent until a read of the person has answered (D-18): this press reads instead.
      inFlight.current = true;
      setSending(true);
      let found = false;
      try {
        found = await read({ inPlace: true, section });
      } finally {
        inFlight.current = false;
        if (live.current) setSending(false);
      }
      // Read: the line asking for it is done with, and the next press sends.
      if (found && live.current) setLines((current) => ({ ...current, [section]: null }));
      return;
    }
    setLines(NO_LINES);
    inFlight.current = true;
    setSending(true);
    let result;
    let lost = null;
    try {
      result = await sendAccountChange(change, { accountId: account.accountId, userId: person.id, version: person.version, ...extra });
      if (result.kind === 'signedOut') lost = (await sessionLostNow.current?.(result.message)) ?? null;
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
    if (result.kind === 'changed') {
      if (result.entry.id === account.accountId) accountChangedNow.current?.();
      if (change !== 'rename') onCountMayChange?.();
    }
    if (!live.current) return;
    switch (result.kind) {
      case 'changed':
        setPerson((current) => mergeEntry(current, result.entry));
        if (change === 'rename') setNameValue(result.entry.name);
        setStatus(TEXT.status[change]);
        requestFocus('status');
        return;
      case 'stale':
        showLine(section, { message: result.message, readAgain: true }, { focus: focusLine });
        return;
      case 'signedOut':
        if (lost) showLine(section, { message: lost }, { focus: focusLine });
        return;
      case 'noAnswer':
        // The change may have landed: the person is read again before anything else is sent, the
        // no-answer line kept whatever that read answers; and, as after a success, the Users count
        // and (for one's own account) the session are read again.
        mustRead.current = true;
        showLine(section, { message: result.message }, { focus: focusLine });
        if (change !== 'rename') onCountMayChange?.();
        if (person.id === account.accountId) accountChangedNow.current?.();
        inFlight.current = true;
        setSending(true);
        try {
          await read({ inPlace: true, section, keepLine: true });
        } finally {
          inFlight.current = false;
          if (live.current) setSending(false);
        }
        return;
      default:
        showLine(section, { message: result.message }, { focus: focusLine });
    }
  }

  async function readAgain(section) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    let found = false;
    try {
      found = await read({ inPlace: true, section });
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (found && live.current) {
      setLines((current) => ({ ...current, [section]: null }));
      requestFocus(section === 'name' ? 'nameField' : 'heading');
    }
  }

  function rename(event) {
    event.preventDefault();
    send('rename', 'name', { name: nameValue });
  }

  function openStep(kind) {
    if (lastAdministrator || sending) return;
    setStatus('');
    setConfirm(kind);
    requestFocus('step');
  }

  function cancelStep(control) {
    setConfirm(null);
    // By script: WebKit does not focus a pressed button, so focus would otherwise be lost.
    control.current?.focus();
  }

  async function confirmStep() {
    // Another change is still on its way: the step stays open, to be confirmed after it.
    if (inFlight.current) return;
    const kind = confirm;
    setConfirm(null);
    if (kind === 'role') await send('role', 'role', { role: person.role === 'administrator' ? 'standard' : 'administrator' }, { focusLine: true });
    else if (kind === 'deactivate') await send('deactivate', 'account', {}, { focusLine: true });
  }

  const back = <p className="user-detail-back"><a href={USERS_PATH}>{TEXT.backToUsers}</a></p>;

  if (view.state === 'loading') return <div className="user-detail"><div className="users-loading" aria-busy="true"/></div>;
  if (view.state === 'adminOnly') return <div className="user-detail" role="status">{standardOnly}</div>;
  if (view.state === 'notFound') {
    return (
      <div className="user-detail">
        {back}
        <p className="user-detail-missing">{view.message}</p>
      </div>
    );
  }
  if (view.state === 'failed') {
    return (
      <div className="user-detail">
        {back}
        <div className="users-failure" role="alert">
          <p>{view.message}</p>
          <button ref={retryButton} type="button" className="users-button secondary" onClick={retry}>{TEXT.tryAgain}</button>
        </div>
      </div>
    );
  }

  const roleTarget = person.role === 'administrator' ? 'standard' : 'administrator';
  const reason = (id) => lastAdministrator && <p id={id} className="user-detail-reason">{TEXT.lastAdministrator}</p>;

  return (
    <div className="user-detail" role="region" aria-labelledby={headingId} aria-busy={sending || undefined}>
      {back}
      <h2 id={headingId} ref={headingRef} tabIndex={-1}>{person.name}</h2>
      <div className="user-detail-summary">
        <span className="user-detail-email">{person.email}</span>
        <RoleChip role={person.role}/>
        {person.active
          ? <StateChip kind="active">{USERS_MESSAGES.active}</StateChip>
          : <StateChip kind="deactivated">{USERS_MESSAGES.deactivated}</StateChip>}
      </div>
      <Memberships person={person}/>
      <p ref={statusRef} role="status" tabIndex={-1} className="user-detail-status">{status}</p>

      <section className="user-detail-section" aria-labelledby={nameHeadingId}>
        <h3 id={nameHeadingId}>{TEXT.sections.name}</h3>
        <form className="user-detail-row" onSubmit={rename} noValidate>
          <input
            ref={nameFieldRef} type="text" value={nameValue} onChange={(event) => setNameValue(event.target.value)}
            aria-labelledby={nameHeadingId} autoComplete="off"
          />
          <button type="submit" className="users-button">{TEXT.saveName}</button>
        </form>
        <Line line={lines.name} lineRef={lineRefs.name} onReadAgain={() => readAgain('name')}/>
      </section>

      <section className="user-detail-section" aria-labelledby={roleHeadingId}>
        <h3 id={roleHeadingId}>{TEXT.sections.role}</h3>
        <button
          ref={roleButton} type="button" className="users-button secondary" onClick={() => openStep('role')}
          aria-disabled={lastAdministrator || undefined} aria-describedby={lastAdministrator ? roleReasonId : undefined}
        >{TEXT.changeRole}</button>
        {reason(roleReasonId)}
        {confirm === 'role' && (
          <Step
            text={TEXT.confirmRole(person.name, roleTarget)} self={isSelf && roleTarget === 'standard' ? TEXT.selfDemotion : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(roleButton)}
          />
        )}
        <Line line={lines.role} lineRef={lineRefs.role} onReadAgain={() => readAgain('role')}/>
      </section>

      <section className="user-detail-section" aria-labelledby={accountHeadingId}>
        <h3 id={accountHeadingId}>{TEXT.sections.account}</h3>
        {person.active
          ? (
            <button
              ref={accountButton} type="button" className="users-button secondary" onClick={() => openStep('deactivate')}
              aria-disabled={lastAdministrator || undefined} aria-describedby={lastAdministrator ? accountReasonId : undefined}
            >{TEXT.deactivate}</button>
          )
          : <button ref={accountButton} type="button" className="users-button secondary" onClick={() => send('reactivate', 'account')}>{TEXT.reactivate}</button>}
        {person.active && reason(accountReasonId)}
        {confirm === 'deactivate' && (
          <Step
            text={TEXT.confirmDeactivate(person.name)} self={isSelf ? TEXT.selfDeactivate : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(accountButton)}
          />
        )}
        <Line line={lines.account} lineRef={lineRefs.account} onReadAgain={() => readAgain('account')}/>
      </section>
    </div>
  );
}

