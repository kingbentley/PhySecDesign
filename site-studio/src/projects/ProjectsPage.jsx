import { useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Plus, WarningCircle } from '@phosphor-icons/react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { PROJECTS_READ_LIMIT } from '../../shared/projects.ts';
import { PROJECTS_MESSAGES as TEXT, createdLine, lastActivityLine, readProjects, scopeText } from './projectsClient.js';
import { CreateProjectForm } from './CreateProjectForm.jsx';
import { LIST_PATH, currentPath, projectPath, replaceAddress } from './projectAddress.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import { KeptOffers } from '../account/keptContext.js';
import KeptNotices from '../account/KeptNotices.jsx';
import { opensOnlyProject } from '../account/keptOffer.js';
// The list page's own rules; the buttons and the form are styled by projects.css, which
// CreateProjectForm.jsx imports (story 1.12, D-4).
import './projectsList.css';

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
// /projects. While edits of another project are kept in the browser, the one project is not opened, or they could run out
// unseen (version 6 story 2.3, story 6). Not a landing, any address other than /projects is replaced by /projects at once and
// the list never redirects. Project links and the menu's Projects are ordinary links: each is a
// full page load.
//
// The Create project form and its line are in CreateProjectForm.jsx, shared with Administration's
// Projects table (story 1.12, D-4).
//
// Story 2.1: each row also shows the project's active work scope with its state, and its last
// activity. The list holds at most the first 2,000 projects by name, with a line when more exist; a
// new project the cut list leaves out has no row, so focus goes to the status line, as in
// Administration's table.

/**
 * The page. `account` is `{ name, role, accountId }` as the session shows it; `landing` whether this
 * page opened on a landing (D-5); `ended` whether the session-ended dialog is drawn over it, and
 * `confined` whether the session must set up two-step verification first: the set-up-only dialog is
 * drawn, except while the offer's own set-up is held (story 1.11, D-17; story 1.16, D-15). The menu's props and
 * `pendingOffer` are those `App` is given (main.jsx's `Signed`).
 */
export default function ProjectsPage({
  account, landing = false, onLandingUsed, ended = false, confined = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening,
  onSessionRotated, runSetupConfirm, pendingInput, pendingOffer = null, myAccountRequest = 0, pendingSignOut,
}) {
  const keptNow = useRef(null);
  keptNow.current = useContext(KeptOffers);
  // Whether the first read is a landing's: decided once, as the page opens.
  const [landed] = useState(landing);
  // { state: 'loading' } | { state: 'failed', message } | { state: 'loaded', projects, projectsTruncated }
  const [list, setList] = useState({ state: 'loading' });
  // Whether this person may create, from the last list read that answered: kept while a later read
  // fails, so a Create project form in use is not taken away by it.
  const [canCreate, setCanCreate] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const generation = useRef(0);
  const live = useRef(true);
  // The last list read that answered, kept for a create whose list read fails while the list is not
  // shown (review round 1).
  const lastList = useRef({ projects: [], projectsTruncated: false });
  const heading = useRef(null);
  const createButton = useRef(null);
  const retryButton = useRef(null);
  const statusLine = useRef(null);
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

  usePageTitle(TEXT.title, 'projects-open');

  // Story 1.15 (spec 4; ruling on review finding B1 / E2, 2026-12-11): set while a standard user's
  // create, refused because the installation no longer allows it, has the list read again; when a
  // read then closes the form, the page's status line repeats the form's line, so it outlives the
  // form. A read that answers `canCreate: true` clears it (the form stays, so nothing closed for it).
  const creationClosing = useRef(false);

  /**
   * Reads the list. With `landing`, the reply decides where the page goes (D-5). `added`, from a
   * create whose list read failed, is shown from the create's reply. Answers the outcome, or null
   * when a newer read replaced it.
   */
  const read = useCallback(async ({ landing: first = false, added = null } = {}) => {
    const mine = ++generation.current;
    const outcome = await readProjects();
    if (!live.current || mine !== generation.current) return null;
    if (first && outcome.kind === 'list' && opensOnlyProject(outcome.projects, keptNow.current?.watch.all(account.accountId) ?? [])) {
      replaceAddress(projectPath(outcome.projects[0].id));
      return outcome;
    }
    if (first && currentPath() !== LIST_PATH) replaceAddress(LIST_PATH);
    if (outcome.kind === 'list') {
      // Whichever read it was, a list has answered a create still waiting for its project's link.
      if (focusAfter.current?.project) focusAfter.current.answered = true;
      lastList.current = { projects: outcome.projects, projectsTruncated: outcome.projectsTruncated };
      setList({ state: 'loaded', ...lastList.current });
      setCanCreate(outcome.canCreate);
      if (outcome.canCreate) creationClosing.current = false;
      return outcome;
    }
    if (added && outcome.kind !== 'signedOut') {
      // The created project is shown from the create's reply: added to the list shown, or, when the
      // list is not shown (its read failed, or one is running), to the last list read that answered,
      // so its link exists and takes focus (review round 1). A list at its limit takes no more rows:
      // it says that more exist (story 2.1).
      setList((current) => {
        const { projects, projectsTruncated } = current.state === 'loaded' ? current : lastList.current;
        if (projects.some((project) => project.id === added.id)) return current.state === 'loaded' ? current : { state: 'loaded', projects, projectsTruncated };
        const full = projectsTruncated || projects.length >= PROJECTS_READ_LIMIT;
        // Kept as the last list too, so a later create whose read fails does not drop this one.
        lastList.current = full ? { projects, projectsTruncated: true } : { projects: [...projects, added], projectsTruncated };
        return { state: 'loaded', ...lastList.current };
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
  }, [sessionLost, account.accountId]);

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

  // The role changed (a session read applied it; story 1.9's D-10, deferred row A5): the list is read
  // again, as an administrator's list differs from a standard user's, and its answer decides Create
  // project, as on any read. Story 1.15 (spec 4; D-7): Create project no longer follows the role
  // itself, since a standard user may create while the installation allows it; `canCreate` is the
  // list's, which answers the gate's own rule.
  const isAdministrator = account.role === 'administrator';
  const shownRole = useRef(account.role);
  useLayoutEffect(() => {
    if (shownRole.current === account.role) return;
    shownRole.current = account.role;
    read();
  }, [account.role, read]);

  function creationClosed() {
    creationClosing.current = true;
    read();
  }

  // Create project went with the form open: the form closes and what was typed is dropped. Focus,
  // left on nothing as the form went, moves to the heading (the button it would return to is gone).
  useLayoutEffect(() => {
    if (canCreate || !formOpen) return;
    setFormOpen(false);
    if (creationClosing.current) {
      creationClosing.current = false;
      setStatus({ message: TEXT.creationOff, at: Date.now() });
    }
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

  // Focus after a change of view: the new project's link, the Create project button, or the heading. A
  // new project whose link is not drawn is waited for until its create is announced and a list read has
  // answered (`announced`, `answered`: in either order, as a newer read may replace the create's own);
  // then, with no link for it, focus goes to the status line, which is not drawn while empty (story 2.1).
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    let element = null;
    if (target.project) {
      element = document.querySelector(`.projects-list a[href="${projectPath(target.project)}"]`);
      if (!element && target.announced && target.answered) element = statusLine.current;
    } else if (target.create) element = createButton.current;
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
    creationClosing.current = false;
    setStatus(null);
    setFormOpen(true);
  }

  function closeForm() {
    creationClosing.current = false;
    setFormOpen(false);
    requestFocus({ create: true });
  }

  // The create succeeded: the list is read again (the project shown from the reply should that read
  // fail), and focus is set to go to the new project's link as it is drawn (D-9); then the form
  // closes and "Project created." is announced.
  async function created(project) {
    // The creator is its Editor: an administrator of every project (D-11), a standard user through the
    // Editor row made with it (story 1.15, D-8).
    const createdAt = new Date().toISOString();
    const added = { id: project.id, name: project.name, createdAt, role: 'editor', scope: project.scope, lastActivityAt: createdAt };
    focusAfter.current = { project: project.id, announced: false, answered: false };
    const outcome = await read({ added });
    if (!live.current) return;
    setFormOpen(false);
    setStatus({ message: TEXT.created, at: Date.now() });
    // A read replaced by a newer one, or refused as signed out, leaves the list still to be read.
    const waiting = focusAfter.current;
    if (waiting) {
      const answered = Boolean(waiting.answered) || (outcome !== null && outcome.kind !== 'signedOut');
      requestFocus({ project: project.id, announced: true, answered });
    }
  }

  let body;
  if (list.state === 'loading') {
    body = <p className="projects-quiet">{TEXT.loading}</p>;
  } else if (list.state === 'failed') {
    body = (
      <div className="projects-failure" role="alert">
        <p>{list.message}</p>
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary projects-button secondary" onClick={retry}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (list.projects.length === 0) {
    // Chosen by the account's role (story 1.15, D-7): an administrator keeps story 1.7's text; a
    // standard user's says they may create while the list answers `canCreate`.
    let empty = TEXT.standardEmpty;
    if (isAdministrator) empty = TEXT.administratorEmpty;
    else if (canCreate) empty = TEXT.standardEmptyMayCreate;
    body = <p className="projects-quiet">{empty}</p>;
  } else {
    body = (
      <>
        <ul className="projects-list">
          {list.projects.map((project) => (
            <li key={project.id}>
              <a href={projectPath(project.id)} className="ui-focus-ring">{project.name}</a>
              <span className="projects-role"><span className="sr-only">{TEXT.rolePrefix}</span>{' '}{TEXT.roles[project.role]}</span>
              <span className="projects-created">{createdLine(project.createdAt)}</span>
              <span className="projects-row-line">
                <span className="projects-scope">{scopeText(project.scope)}</span>{' '}
                <span className="projects-activity">{lastActivityLine(project.lastActivityAt)}</span>
              </span>
            </li>
          ))}
        </ul>
        {list.projectsTruncated && <p className="projects-quiet projects-capped">{TEXT.capped}</p>}
      </>
    );
  }

  return (
    <div className="projects-page">
      <header className="app-header projects-header">
        <span className="brand"><BrandMark size={32}/><span>Phy<b>Sec</b></span></span>
        <AccountMenu
          name={account.name} role={account.role} accountId={account.accountId} projectsCurrent
          onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost}
          onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} pendingInput={pendingInput}
          myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
        />
      </header>
      {pendingOffer && <PendingNotice onReview={pendingOffer.onReview} onDiscard={pendingOffer.onDiscard}/>}
      <KeptNotices where={{ page: 'list', list: list.state === 'loaded' ? list : null }}/>
      <main className="projects-main">
        <h1 ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h1>
        <div className="projects-notice" role="note" aria-labelledby={noticeId}>
          <p id={noticeId} className="projects-notice-label"><WarningCircle size={20} weight="fill" aria-hidden="true"/>{TEXT.noticeLabel}</p>
          <p>{TEXT.notice}</p>
        </div>
        {canCreate && !formOpen && (
          <button ref={createButton} type="button" className="ui-button ui-button-primary projects-button projects-create" onClick={openForm}>
            <Plus size={18} aria-hidden="true"/>{TEXT.create}
          </button>
        )}
        {canCreate && formOpen && (
          <CreateProjectForm
            accountId={account.accountId} role={account.role} onCancel={closeForm} onCreated={created} onUnsettled={() => read()} onLateSuccess={() => read()}
            onSessionLost={sessionLost} onAccountChanged={onAccountChanged} onCreationClosed={creationClosed}
          />
        )}
        <div ref={statusLine} className="ui-focus-target projects-status" role="status" tabIndex={-1}>
          {status && <p key={status.at} className="ui-notice">{status.message}</p>}
        </div>
        {body}
      </main>
    </div>
  );
}
