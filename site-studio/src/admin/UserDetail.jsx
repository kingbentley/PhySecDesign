import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { USERS_PATH } from './administrationAddress.js';
import { REFUSALS } from '../../shared/refusal.ts';
import { DETAIL_MESSAGES as TEXT, USERS_MESSAGES, emailUnchanged, mergeEntry, notSaved, readDetail, sendAccountChange } from './usersClient.js';
import { RoleChip, StateChip } from './UsersTable.jsx';

// A user's detail (S-30; story 1.10, spec 6; CAP-4, CAP-6; D-1, D-5, D-10, D-15, D-17 to D-20), at
// /administration/users/<id>, drawn by AdministrationPage in place of the table. It reads the person
// with `accountDetail` (so an account beyond the table's cap opens too) and shows the name as its
// heading, "Back to Users", the chips, the memberships (D-5), and the controls by state (D-20): Name
// (Save name), Installation role (Change role) and Account (Deactivate, or Reactivate when
// deactivated); spec 7 adds Email (Change email, both states) and Sessions (Sign out everywhere, an
// active account only).
//
// A role change, Deactivate, an email change and Sign out everywhere ask first in an inline step
// (D-15): focus moves to the step's heading as it appears (a layout effect, deferred row A7), and
// Cancel returns focus to its control by script (WebKit does not focus a pressed button). On one's
// own account the step adds its sentence. Rename and Reactivate act at once. An email equal to the
// stored one (trimmed, lower case) opens no step and sends nothing (D-18). Each change sends the
// version read (sign out everywhere none, D-16); a success updates the person from the bare entry
// (`mergeEntry` keeps the read's other fields), shows its status line and moves focus there by
// script; one on the signed-in account brings the session read (the menu's name and role). After an
// email change or a sign out everywhere the person and the Users read are read again; on one's own
// account they are not, as that session has ended too: the session read finds it ended (the server
// keeps the cookie until then) and brings the session-ended dialog.
//
// The last administrator (D-19): when the person is an active administrator and the Users read's
// `activeAdministrators` (the page's read, passed in) is 1, Change role and Deactivate are
// aria-disabled, still focusable, with the reason beside each (aria-describedby); the server's
// `last_administrator` stays the guard.
//
// Outcomes (D-17, D-18): every refusal keeps what was typed and is never sent again; its line ("Not
// saved: …") is shown in the control's section; an email refusal also marks the Email field invalid
// until it is edited (D-18). `administrator_only` and `account_changed` bring the session read;
// `user_changed` offers Read again, which reads the person and keeps what was typed; a lost session
// goes to story 1.9's D-10 (the page's session read). After no answer the person is read again at
// once, and no change is sent until a read has answered (the change may have landed): a press before
// then reads instead of sending, and once that read answers the section says so (wording.md), so
// the press never ends silently; a step's Confirm keeps the step open meanwhile (whole-story review,
// finding 1). A refused name marks the Name field invalid as a refused email marks Email (finding 9).
// A read in place refreshes a field the person has not edited, a step that no longer fits the person
// read closes, and a success leaves a field edited meanwhile as it is (pull request 21, round 1).

const NO_LINES = { name: null, email: null, role: null, sessions: null, account: null };

/** The section each confirmation step belongs to, where its lines are shown. */
const STEP_SECTIONS = { role: 'role', deactivate: 'account', email: 'email', signOut: 'sessions' };

/**
 * A section's line (`{ message, readAgain, field, notice }`), beside its control; Read again after
 * `user_changed`; `notice` for a line that refuses nothing (the unchanged email). `id` lets a field
 * it names be described by it.
 */
function Line({ line, lineRef, id, onReadAgain }) {
  if (!line) return null;
  return (
    <div className={line.notice ? 'user-detail-line notice' : 'user-detail-line'}>
      <p role="alert" ref={lineRef} id={id} tabIndex={-1}>{line.message}</p>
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
  const [emailValue, setEmailValue] = useState('');
  const [status, setStatus] = useState('');
  const [lines, setLines] = useState(NO_LINES);
  const [confirm, setConfirm] = useState(null); // null | 'role' | 'deactivate' | 'email' | 'signOut'
  const [sending, setSending] = useState(false);
  // The person as last installed and the open step (with the role it was opened on), kept as refs
  // so a read can compare against them as it answers (pull request 21, round 1, findings 1 and 2).
  const personNow = useRef(null);
  const stepNow = useRef(null);
  const stepRole = useRef(null);
  const inFlight = useRef(false);
  // After no answer, true until a read of the person has answered (D-18).
  const mustRead = useRef(false);
  const live = useRef(true);
  const generation = useRef(0);

  const headingRef = useRef(null);
  const statusRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const nameFieldRef = useRef(null);
  const emailFieldRef = useRef(null);
  const emailButton = useRef(null);
  const roleButton = useRef(null);
  const signOutButton = useRef(null);
  const accountButton = useRef(null);
  const retryButton = useRef(null);
  const lineRefs = { name: useRef(null), email: useRef(null), role: useRef(null), sessions: useRef(null), account: useRef(null) };
  const headingId = useId();
  const nameHeadingId = useId();
  const emailHeadingId = useId();
  const emailLineId = useId();
  const nameLineId = useId();
  const roleHeadingId = useId();
  const sessionsHeadingId = useId();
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

  /** Opens step `kind` (or closes the step, null), noting the role a role step was opened on. */
  const setStep = useCallback((kind) => {
    stepNow.current = kind;
    stepRole.current = kind === 'role' ? personNow.current?.role ?? null : null;
    setConfirm(kind);
  }, []);

  /**
   * Installs a person read. The first read (and Try again) fills both fields; a read in place
   * refreshes a field that still holds the value stored before it and keeps one holding an unsaved
   * edit, so an untouched field cannot send back an older value (pull request 21, round 1, finding
   * 1); a field typed back to exactly the stored value counts as untouched. A step that no longer
   * fits the person closes: Deactivate or Sign out everywhere for a person now deactivated, a role
   * step whose role changed since it opened; focus inside it goes to the section's control, unless
   * the caller places focus itself (`stepFocus` false: Confirm's read, which focuses its line)
   * (finding 2).
   */
  const install = useCallback((next, inPlace, stepFocus = true) => {
    const before = personNow.current;
    personNow.current = next;
    setPerson(next);
    if (inPlace && before) {
      setNameValue((value) => (value === before.name ? next.name : value));
      setEmailValue((value) => (value === before.email ? next.email : value));
    } else {
      setNameValue(next.name);
      setEmailValue(next.email);
    }
    const open = stepNow.current;
    const fits = open === null
      || (open === 'role' && next.role === stepRole.current)
      || ((open === 'deactivate' || open === 'signOut') && next.active)
      || open === 'email';
    if (fits) return;
    const focusWasInStep = Boolean(stepHeadingRef.current?.parentElement?.contains(document.activeElement));
    setStep(null);
    if (focusWasInStep && stepFocus) requestFocus({ control: open === 'role' ? 'role' : 'account' });
  }, [requestFocus, setStep]);

  /**
   * Reads the person. The first read (and Try again) replaces the view with its outcome; a read again
   * (`inPlace`: Read again, after no answer, after the session-ended dialog) keeps the detail and what
   * was typed, and shows a failure as the section's line (`keepLine`: a line already shown, the
   * no-answer one, is kept instead). A read made out of date by a newer read or a saved change shows
   * nothing, but still passes on a sign-out or a refusal of access. Answers the person read, or null.
   */
  const read = useCallback(async ({ inPlace = false, section = null, keepLine = false, stepFocus = true } = {}) => {
    const mine = ++generation.current;
    const outcome = await readDetail(userId);
    if (!live.current) return null;
    // A read made out of date by a newer read or a saved change (pull request 21, round 2, finding
    // 1) installs nothing and shows nothing, but still passes on a sign-out or a refusal of access:
    // those are about this browser's session, not the person, and a newer read may never come
    // (round 3). A newer read or change that meets the same refusal passes it on as well, which is
    // harmless: refusals share one session read, and the session-ended dialog is raised once.
    const current = () => live.current && mine === generation.current;
    if (outcome.kind === 'detail') {
      if (!current()) return null;
      mustRead.current = false;
      install(outcome.person, inPlace, stepFocus);
      if (!inPlace) setView({ state: 'loaded' });
      return outcome.person;
    }
    if (outcome.kind === 'adminOnly') accountChangedNow.current?.();
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let lost = null;
    if (outcome.kind === 'signedOut') {
      lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
    }
    if (!current()) return null;
    if (inPlace) {
      // A read made for a change: a refusal is worded as that change's (D-17, D-18); the person
      // not found is account_not_found's own message, as the detail says it (wording.md).
      let message = TEXT.loadFailed;
      if (outcome.kind === 'adminOnly') message = TEXT.accessChanged;
      else if (outcome.kind === 'accountChanged') message = notSaved(REFUSALS.account_changed.message);
      else if (outcome.kind === 'notFound') message = outcome.message;
      else if (outcome.kind === 'signedOut') message = lost;
      if (message && section && !keepLine) setLines((current) => ({ ...current, [section]: { message } }));
      return null;
    }
    if (outcome.kind === 'notFound') setView({ state: 'notFound', message: outcome.message });
    else if (outcome.kind === 'adminOnly') setView({ state: 'adminOnly' });
    else setView({ state: 'failed', message: lost ?? TEXT.loadFailed });
    return null;
  }, [userId, install]);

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
    else if (target === 'emailField') element = emailFieldRef.current;
    else if (target.line) element = lineRefs[target.line].current;
    else if (target.control) element = (target.control === 'role' ? roleButton : accountButton).current;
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
   * After no answer, a press reads the person instead of sending (D-18). Read, the section says so
   * (the press sent nothing) and the next press sends; a failed read shows the read's own line.
   * Answers the person read, or null.
   */
  async function readFirst(section, { stepFocus = true } = {}) {
    inFlight.current = true;
    setSending(true);
    let found = null;
    try {
      found = await read({ inPlace: true, section, stepFocus });
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (found && live.current) setLines((current) => ({ ...current, [section]: { message: TEXT.readFirst } }));
    return found;
  }

  /**
   * Sends one change for `section`, never twice at once and never again after a refusal. `focusLine`
   * moves focus to a refusal's line (a step's buttons have gone); otherwise focus stays where it was.
   */
  async function send(change, section, extra = {}, { focusLine = false } = {}) {
    if (inFlight.current || !person) return;
    setStatus('');
    if (mustRead.current) {
      await readFirst(section);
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
    // An email change, a sign out everywhere or a deactivation on one's own account has ended this
    // browser's session too: the status is shown, but neither the person nor Users is read again
    // (either read would be refused); the session read brings the session-ended dialog (whole-story
    // review, finding 3, for the deactivation). After an email change or a sign out everywhere on
    // another person, the person is read again.
    const endsSessions = change === 'email' || change === 'signOut';
    const endsOwnSession = endsSessions || change === 'deactivate';
    const selfChanged = result.kind === 'changed' && result.entry.id === account.accountId;
    if (result.kind === 'changed') {
      if (selfChanged) accountChangedNow.current?.();
      if (change !== 'rename' && !(selfChanged && endsOwnSession)) onCountMayChange?.();
    }
    if (!live.current) return;
    switch (result.kind) {
      case 'changed':
        // A read started before this reply (the one after the session-ended dialog, which does not
        // hold the form) holds the person as before the change: it is out of date, so it installs
        // and shows nothing and cannot put the older name and version back (pull request 21, round
        // 2, finding 1); a sign-out or refusal of access it meets is still passed on (round 3). No
        // caller waits on it.
        generation.current += 1;
        personNow.current = mergeEntry(personNow.current, result.entry);
        setPerson(personNow.current);
        // A field edited while the change was on its way keeps the edit; one still holding what was
        // sent takes the server's normalised value (pull request 21, round 1, finding 3).
        if (change === 'rename') setNameValue((value) => (value === extra.name ? result.entry.name : value));
        if (change === 'email') setEmailValue((value) => (value === extra.email ? result.entry.email : value));
        if (change === 'email') setStatus(result.entry.active ? TEXT.status.email : TEXT.status.emailDeactivated);
        else setStatus(TEXT.status[change]);
        requestFocus('status');
        // The person is read again after an email change or a sign out everywhere (D-18), keeping
        // what is typed; a failure of that read is not shown (the change itself was made).
        // Held like a change, so a press meanwhile cannot have its reply overwritten by this read.
        if (endsSessions && !selfChanged) {
          inFlight.current = true;
          setSending(true);
          try {
            await read({ inPlace: true });
          } finally {
            inFlight.current = false;
            if (live.current) setSending(false);
          }
        }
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
        if (person.id === account.accountId) accountChangedNow.current?.();
        // On one's own account an email change, a sign out everywhere or a deactivation that landed
        // has ended this session: only the session read; the next press reads the person first.
        if (endsOwnSession && person.id === account.accountId) return;
        if (change !== 'rename') onCountMayChange?.();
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
        // `field: 'email'` marks the Email field invalid, `field: 'name'` the Name field, each
        // described by the line while it holds the text refused (D-18; whole-story review, ruling 9).
        showLine(section, { message: result.message, field: result.field, refused: result.field === 'name' ? extra.name : extra.email }, { focus: focusLine });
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
      requestFocus(section === 'name' ? 'nameField' : section === 'email' ? 'emailField' : 'heading');
    }
  }

  function rename(event) {
    event.preventDefault();
    send('rename', 'name', { name: nameValue });
  }

  function openStep(kind) {
    if (sending || ((kind === 'role' || kind === 'deactivate') && lastAdministrator)) return;
    setStatus('');
    setStep(kind);
    requestFocus('step');
  }

  /** Change email: an email equal to the stored one opens no step and sends nothing (D-18). */
  function openEmailStep(event) {
    event.preventDefault();
    if (sending) return;
    if (emailUnchanged(emailValue, person.email)) {
      setStatus('');
      setStep(null);
      showLine('email', { message: TEXT.emailUnchanged, notice: true });
      return;
    }
    showLine('email', null);
    // Enter in the field while the step is open leaves focus where it is.
    if (confirm !== 'email') openStep('email');
  }

  function cancelStep(control) {
    setStep(null);
    // By script: WebKit does not focus a pressed button, so focus would otherwise be lost.
    control.current?.focus();
  }

  async function confirmStep() {
    // Another change is still on its way: the step stays open, to be confirmed after it.
    if (inFlight.current) return;
    const kind = confirm;
    if (mustRead.current) {
      // After no answer: the person is read first, the step kept open on what is read, and the
      // section says so; nothing is sent (D-18; whole-story review, ruling 1). A step the read
      // closed as no longer fitting the person (`install`: Deactivate or Sign out everywhere for a
      // person deactivated meanwhile, a role step whose role changed, as the change it was opened for
      // landed and it would now ask for the reverse) leaves focus on the line.
      setStatus('');
      const section = STEP_SECTIONS[kind];
      const found = await readFirst(section, { stepFocus: false });
      if (live.current && found && stepNow.current !== kind) {
        // An inactive person has no Sessions section: that line is shown under Account instead.
        const shown = kind === 'signOut' ? 'account' : section;
        if (shown !== section) setLines((current) => ({ ...current, [section]: null, [shown]: { message: TEXT.readFirst } }));
        requestFocus({ line: shown });
      }
      return;
    }
    setStep(null);
    if (kind === 'role') await send('role', 'role', { role: person.role === 'administrator' ? 'standard' : 'administrator' }, { focusLine: true });
    else if (kind === 'deactivate') await send('deactivate', 'account', {}, { focusLine: true });
    else if (kind === 'email') {
      // The field may have been edited back while the step was open: nothing is sent then either.
      if (emailUnchanged(emailValue, person.email)) showLine('email', { message: TEXT.emailUnchanged, notice: true }, { focus: true });
      else await send('email', 'email', { email: emailValue }, { focusLine: true });
    } else if (kind === 'signOut') await send('signOut', 'sessions', {}, { focusLine: true });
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
  // Marked invalid only while the field still holds the email refused.
  const emailRefused = lines.email?.field === 'email' && lines.email.refused === emailValue;
  const nameRefused = lines.name?.field === 'name' && lines.name.refused === nameValue;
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
            aria-invalid={nameRefused || undefined} aria-describedby={nameRefused ? nameLineId : undefined}
          />
          <button type="submit" className="users-button">{TEXT.saveName}</button>
        </form>
        <Line line={lines.name} lineRef={lineRefs.name} id={nameLineId} onReadAgain={() => readAgain('name')}/>
      </section>

      <section className="user-detail-section" aria-labelledby={emailHeadingId}>
        <h3 id={emailHeadingId}>{TEXT.sections.email}</h3>
        <form className="user-detail-row" onSubmit={openEmailStep} noValidate>
          <input
            ref={emailFieldRef} type="email" value={emailValue} onChange={(event) => setEmailValue(event.target.value)}
            aria-labelledby={emailHeadingId} autoComplete="off" spellCheck={false}
            aria-invalid={emailRefused || undefined} aria-describedby={emailRefused ? emailLineId : undefined}
          />
          <button ref={emailButton} type="submit" className="users-button">{TEXT.changeEmail}</button>
        </form>
        {confirm === 'email' && (
          <Step
            text={TEXT.confirmEmail(person.name, person.active)} self={isSelf ? TEXT.selfSignedOut : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(emailButton)}
          />
        )}
        <Line line={lines.email} lineRef={lineRefs.email} id={emailLineId} onReadAgain={() => readAgain('email')}/>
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

      {person.active && (
        <section className="user-detail-section" aria-labelledby={sessionsHeadingId}>
          <h3 id={sessionsHeadingId}>{TEXT.sections.sessions}</h3>
          <button ref={signOutButton} type="button" className="users-button secondary" onClick={() => openStep('signOut')}>{TEXT.signOutEverywhere}</button>
          {confirm === 'signOut' && (
            <Step
              text={TEXT.confirmSignOut(person.name)} self={isSelf ? TEXT.selfSignedOut : null}
              headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(signOutButton)}
            />
          )}
          <Line line={lines.sessions} lineRef={lineRefs.sessions} onReadAgain={() => readAgain('sessions')}/>
        </section>
      )}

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

