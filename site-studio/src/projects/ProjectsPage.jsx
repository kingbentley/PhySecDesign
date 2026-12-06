import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Plus, WarningCircle } from '@phosphor-icons/react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { PROJECT_NAME_MAX, projectNameField } from '../../shared/projects.ts';
import { PROJECTS_MESSAGES as TEXT, createProject, createdLine, readProjects } from './projectsClient.js';
import { LIST_PATH, currentPath, projectPath, replaceAddress } from './projectAddress.js';
import './projects.css';

// The projects list (S-28; story 1.7, spec 3; CAP-1, CAP-2, CAP-4; D-5, D-6, D-7, D-9, D-12). Shown
// for every signed-in address but a project's, /invite and /setup (main.jsx's `Signed`). It carries
// the same account menu and pending-input notice as the prototype, with the props the prototype is
// given, so My account, Invite a person, Sign out, the notice, the use ping and the session-ended
// dialog (drawn over this page, which is then inert and hidden) work here as there (story 1.6).
//
// Where the page goes (D-5, D-6): on a landing (a signed-in load of / or /index.html, a sign-in on
// the full sign-in page at any address that is not a project's, or "Sign-in cannot be checked"'s Try
// again at /), the first list read decides: exactly one project replaces the address with that
// project's, which `Signed` then shows; otherwise, or should the read fail, the address becomes
// /projects. Not a landing, any address other than /projects is replaced by /projects at once and
// the list never redirects. Project links and the menu's Projects are ordinary links: each is a
// full page load.

/** The field's check, with the shared rule (CA-21, D-13): the message, or ''. */
function nameFault(value) {
  if (projectNameField.safeParse(value).success) return '';
  return [...value.trim().normalize('NFC')].length > PROJECT_NAME_MAX ? TEXT.nameTooLong : TEXT.nameEmpty;
}

/** A line that is announced each time it is set, even with the same text (the key remounts it). */
function Line({ line, role, className }) {
  return (
    <div className={className} role={role}>
      {line && <p key={line.at}>{line.message}</p>}
    </div>
  );
}

/**
 * The Create project form (D-9): opened in place at the top of the list, never a dialog. `onCreated`
 * gets the project the reply names; `onUnsettled` is told when the create got no answer (the list
 * is read again); `onLateSuccess` when a create that got no answer later succeeded.
 */
function CreateForm({ accountId, onCancel, onCreated, onUnsettled, onLateSuccess, onSessionLost, onAccountChanged }) {
  const fieldId = useId();
  const field = useRef(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  useLayoutEffect(() => { field.current?.focus(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const fault = nameFault(name);
    setError(fault);
    setAlert(null);
    if (fault) { field.current?.focus(); return; }
    inFlight.current = true;
    setSending(true);
    let result;
    let lost = null;
    try {
      result = await createProject({ accountId, name }, { onLateSuccess });
      // Nothing is shown until the session read answers (story 1.6's E1).
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
      // Still sending until the success is handled (the list read again, then the form closed), so a
      // second press cannot create the project twice (review round 1).
      if (result.kind === 'created' && live.current) await onCreated(result.project);
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    // The session read after `account_changed` (E11) or a demoted administrator's create (story 1.9's
    // D-10, review finding E11) is the page's: it runs even when the form has closed meanwhile, so the
    // page learns the new account or role at once (pull request 20, review round 1, finding 1).
    if (result.kind === 'accountChanged' || result.kind === 'adminOnly') onAccountChanged?.();
    if (!live.current || result.kind === 'created') return;
    if (result.kind === 'field') {
      setError(result.message);
      field.current?.focus();
      return;
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'noAnswer') onUnsettled();
  }

  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  return (
    <form className="projects-form" noValidate onSubmit={submit} aria-label={TEXT.create}>
      <Line line={alert} role="alert" className="projects-form-alert"/>
      <div className="projects-field">
        <label htmlFor={fieldId}>{TEXT.nameLabel}</label>
        <p id={hintId} className="projects-hint">{TEXT.nameHint}</p>
        {error && <p id={errorId} className="projects-field-error">{error}</p>}
        <input
          id={fieldId} ref={field} type="text" autoComplete="off" value={name}
          onChange={(event) => { setName(event.target.value); setError(''); }}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? errorId : null, hintId].filter(Boolean).join(' ')}
        />
      </div>
      <div className="projects-form-actions">
        <button type="submit" className="projects-button" disabled={sending}>{sending ? TEXT.sending : TEXT.send}</button>
        <button type="button" className="projects-button secondary" disabled={sending} onClick={onCancel}>{TEXT.cancel}</button>
      </div>
    </form>
  );
}

/**
 * The page. `account` is `{ name, role, accountId }` as the session shows it; `landing` whether this
 * page opened on a landing (D-5); `ended` whether the session-ended dialog is drawn over it, and
 * `confined` whether the set-up-only dialog is (story 1.11, D-17). The menu's props and
 * `pendingOffer` are those `App` is given (main.jsx's `Signed`).
 */
export default function ProjectsPage({
  account, landing = false, onLandingUsed, ended = false, confined = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening,
  onSessionRotated, pendingInput, pendingOffer = null, myAccountRequest = 0, pendingSignOut,
}) {
  // Whether the first read is a landing's: decided once, as the page opens.
  const [landed] = useState(landing);
  // { state: 'loading' } | { state: 'failed', message } | { state: 'loaded', canCreate, projects }
  const [list, setList] = useState({ state: 'loading' });
  // Whether this person may create, from the last list read that answered: kept while a later read
  // fails, so a Create project form in use is not taken away by it.
  const [canCreate, setCanCreate] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const generation = useRef(0);
  const live = useRef(true);
  // The projects of the last list read that answered, kept for a create whose list read fails while
  // the list is not shown (review round 1).
  const lastProjects = useRef([]);
  const heading = useRef(null);
  const createButton = useRef(null);
  const retryButton = useRef(null);
  const landingUsedNow = useRef(onLandingUsed);
  landingUsedNow.current = onLandingUsed;
  // Where focus goes once the next view is drawn; setting it draws again, so it is never missed.
  const focusAfter = useRef(null);
  const [, setFocusRequest] = useState(0);
  const requestFocus = useCallback((target) => {
    focusAfter.current = target;
    setFocusRequest((count) => count + 1);
  }, []);
  const noticeId = useId();
  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const sessionLost = useCallback((message) => sessionLostNow.current?.(message) ?? Promise.resolve(null), []);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const before = document.title;
    document.title = TEXT.title;
    document.body.classList.add('projects-open');
    return () => {
      document.title = before;
      document.body.classList.remove('projects-open');
    };
  }, []);

  /**
   * Reads the list. With `landing`, the reply decides where the page goes (D-5). `added`, from a
   * create whose list read failed, is shown from the create's reply. Answers the outcome, or null
   * when a newer read replaced it.
   */
  const read = useCallback(async ({ landing: first = false, added = null } = {}) => {
    const mine = ++generation.current;
    const outcome = await readProjects();
    if (!live.current || mine !== generation.current) return null;
    if (first && outcome.kind === 'list' && outcome.projects.length === 1) {
      replaceAddress(projectPath(outcome.projects[0].id));
      return outcome;
    }
    if (first && currentPath() !== LIST_PATH) replaceAddress(LIST_PATH);
    if (outcome.kind === 'list') {
      lastProjects.current = outcome.projects;
      setList({ state: 'loaded', projects: outcome.projects });
      setCanCreate(outcome.canCreate);
      return outcome;
    }
    if (added && outcome.kind !== 'signedOut') {
      // The created project is shown from the create's reply: added to the list shown, or, when the
      // list is not shown (its read failed, or one is running), to the last list read that answered,
      // so its link exists and takes focus (review round 1).
      setList((current) => {
        const projects = current.state === 'loaded' ? current.projects : lastProjects.current;
        if (projects.some((project) => project.id === added.id)) return current.state === 'loaded' ? current : { state: 'loaded', projects };
        // Kept as the last list too, so a later create whose read fails does not drop this one.
        lastProjects.current = [...projects, added];
        return { state: 'loaded', projects: lastProjects.current };
      });
      return outcome;
    }
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1: the session is read; signed out moves the page to the session-ended dialog
      // (or the sign-in page), which reads the list again after a same-account sign-in.
      const lost = await sessionLost(outcome.message);
      if (!live.current || mine !== generation.current) return null;
      if (lost) message = lost;
    }
    setList({ state: 'failed', message });
    return outcome;
  }, [sessionLost]);

  // A landing whose first read was refused because set-up is required: the read made once set-up is
  // done decides where the page goes instead (whole-story review, finding 1). Told by the refusal
  // itself, as the session read that confines the page may not have been applied yet.
  const landingOwed = useRef(false);

  // The first read, and the address (D-5, D-6).
  useEffect(() => {
    if (!landed && currentPath() !== LIST_PATH) replaceAddress(LIST_PATH);
    // The landing mark is used once: a later mount of this page (after a reviewer link and Back, say)
    // is not a landing.
    read({ landing: landed }).then((outcome) => {
      if (landed && outcome?.setupRequired === true) landingOwed.current = true;
    }).finally(() => { if (landed) landingUsedNow.current?.(); });
  }, [landed, read]);

  // The role changed (a session read applied it; story 1.9's D-10, deferred row A5): Create project
  // follows it at once, and the list is read again, as an administrator's list differs from a
  // standard user's; that read's answer then decides, as on any read.
  const isAdministrator = account.role === 'administrator';
  const shownRole = useRef(account.role);
  // A layout effect, as the account menu's, so Create project is never drawn for a standard user.
  useLayoutEffect(() => {
    if (shownRole.current === account.role) return;
    shownRole.current = account.role;
    setCanCreate(isAdministrator);
    read();
  }, [account.role, isAdministrator, read]);

  // Create project went with the form open: the form closes and what was typed is dropped. Focus,
  // left on nothing as the form went, moves to the heading (the button it would return to is gone).
  useLayoutEffect(() => {
    if (canCreate || !formOpen) return;
    setFormOpen(false);
    const focused = document.activeElement;
    if (!focused || focused === document.body) requestFocus({ heading: true });
  }, [canCreate, formOpen, requestFocus]);

  // The session-ended dialog closed over this page as the same account (another account reloads):
  // the list is read again, as My account reads its data again (story 1.6, E11). So it is when the
  // set-up-only dialog closes (`confined` goes false), redoing a landing its refusal left owed
  // (whole-story review, finding 1).
  const held = ended || confined;
  const wasHeld = useRef(held);
  useEffect(() => {
    if (wasHeld.current && !held) {
      const owed = landingOwed.current;
      landingOwed.current = false;
      read({ landing: owed });
    }
    wasHeld.current = held;
  }, [held, read]);

  // Focus after a change of view: the new project's link, the Create project button, or the heading.
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    let element = null;
    if (target.project) element = document.querySelector(`.projects-list a[href="${projectPath(target.project)}"]`);
    else if (target.create) element = createButton.current;
    else if (target.retry) element = retryButton.current;
    else if (target.heading) element = heading.current;
    if (!element) return;
    focusAfter.current = null;
    element.focus();
  });

  async function retry() {
    setStatus(null);
    setList({ state: 'loading' });
    const outcome = await read();
    // Focus goes to the heading over the list, or to the failure's Try again, which replaced the one pressed.
    if (live.current && outcome) requestFocus(outcome.kind === 'list' ? { heading: true } : { retry: true });
  }

  function openForm() {
    setStatus(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    requestFocus({ create: true });
  }

  // The create succeeded: the list is read again (the project shown from the reply should that read
  // fail), and focus is set to go to the new project's link as it is drawn (D-9); then the form
  // closes and "Project created." is announced.
  async function created(project) {
    // Only an administrator creates (story 1.8, D-3), and an administrator is an Editor of every project (D-11).
    const added = { id: project.id, name: project.name, createdAt: new Date().toISOString(), role: 'editor' };
    focusAfter.current = { project: project.id };
    await read({ added });
    if (!live.current) return;
    setFormOpen(false);
    setStatus({ message: TEXT.created, at: Date.now() });
    if (focusAfter.current) requestFocus(focusAfter.current);
  }

  let body;
  if (list.state === 'loading') {
    body = <p className="projects-quiet">{TEXT.loading}</p>;
  } else if (list.state === 'failed') {
    body = (
      <div className="projects-failure" role="alert">
        <p>{list.message}</p>
        <button ref={retryButton} type="button" className="projects-button secondary" onClick={retry}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (list.projects.length === 0) {
    body = <p className="projects-quiet">{canCreate ? TEXT.administratorEmpty : TEXT.standardEmpty}</p>;
  } else {
    body = (
      <ul className="projects-list">
        {list.projects.map((project) => (
          <li key={project.id}>
            <a href={projectPath(project.id)}>{project.name}</a>
            <span className="projects-role"><span className="sr-only">{TEXT.rolePrefix}</span>{' '}{TEXT.roles[project.role]}</span>
            <span className="projects-created">{createdLine(project.createdAt)}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="projects-page">
      <header className="app-header projects-header">
        <span className="brand"><BrandMark size={32}/><span>Phy<b>Sec</b></span></span>
        <AccountMenu
          name={account.name} role={account.role} accountId={account.accountId} projectsCurrent
          onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost}
          onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} pendingInput={pendingInput}
          myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
        />
      </header>
      {pendingOffer && <PendingNotice onReview={pendingOffer.onReview} onDiscard={pendingOffer.onDiscard}/>}
      <main className="projects-main">
        <h1 ref={heading} tabIndex={-1}>{TEXT.heading}</h1>
        <div className="projects-notice" role="note" aria-labelledby={noticeId}>
          <p id={noticeId} className="projects-notice-label"><WarningCircle size={20} weight="fill" aria-hidden="true"/>{TEXT.noticeLabel}</p>
          <p>{TEXT.notice}</p>
        </div>
        {canCreate && !formOpen && (
          <button ref={createButton} type="button" className="projects-button projects-create" onClick={openForm}>
            <Plus size={18} aria-hidden="true"/>{TEXT.create}
          </button>
        )}
        {canCreate && formOpen && (
          <CreateForm
            accountId={account.accountId} onCancel={closeForm} onCreated={created} onUnsettled={() => read()} onLateSuccess={() => read()}
            onSessionLost={sessionLost} onAccountChanged={onAccountChanged}
          />
        )}
        <Line line={status} role="status" className="projects-status"/>
        {body}
      </main>
    </div>
  );
}
