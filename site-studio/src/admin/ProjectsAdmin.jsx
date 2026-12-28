import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Plus } from '@phosphor-icons/react';
import { CreateProjectForm } from '../projects/CreateProjectForm.jsx';
import { dateTimeText } from '../dateTimeText.js';
import { PROJECTS_MESSAGES, scopeText } from '../projects/projectsClient.js';
import { projectAdminPath } from './administrationAddress.js';
import { focusStayed } from './focusStayed.js';
import { useRoleLost } from './RoleLost.jsx';
import { REFUSALS } from '../../shared/refusal.ts';
import {
  PROJECTS_ADMIN_MESSAGES as TEXT, createdDate, membersText, readAllProjects, withCreatedProject,
} from './projectsAdminClient.js';

// Administration's Projects table (S-31; story 1.12, spec 2; CAP-1, CAP-2; D-1, D-2, D-4; criteria 1
// and 2). Shown by AdministrationPage at /administration/projects, in place of Users, only for a page
// opened by an administrator (story 1.10's D-17 latch): a standard user's page never mounts it, so it
// sends nothing for them.
//
// The read (D-2): every project, as `allProjects` answers it, in its order; the Name links to the
// project's members address (D-5, spec 3a). It runs as the table mounts, again when the
// session-ended or set-up-only dialog closes over it as the same account (`refresh`, raised by the
// page) or the role is given back (the same count), on Try again, and after a create (D-1). A read
// answered `administrator_only` brings the session read and shows the standard user's text in place
// of the section's content, unless something is typed in the open form (SCRUM-274); a lost session goes to story 1.6's dialog, its refusal's message shown should the session
// read not be checked; any other outcome is the failure line with Try again.
//
// Create project (D-4): story 1.7's form, shared with the projects list (CreateProjectForm.jsx), opened
// in place above the table. Its outcomes and texts are the form's own. On success the table is read
// again (the row shown from the reply should that read fail), focus goes to the new row's link as it
// appears, the form closes and "Project created." is announced on the status line; a new project
// beyond the cap has no row, so focus goes to the status line. Cancel returns focus to Create project
// by script (WebKit does not focus a pressed button). No answer and a late success each read the
// table again, with no status.
//
// Focus after a reply moves in a layout effect, as the element appears, and never behind an open
// dialog (`aria-modal`): the request is dropped then, and the dialog sets focus when it closes
// (story 1.12's I7, as AdministrationPage's guard).

/**
 * The Create project form, which is the projects list's too (src/projects/), held from here while
 * the role is lost (SCRUM-274): its fields read-only, its send marked unavailable and described, and
 * a submit stopped before the form sees it.
 */
function HeldCreateForm({ formRef, children }) {
  const held = useRoleLost();
  const reasonId = held.button()['aria-describedby'];
  useLayoutEffect(() => {
    if (!held.lost) return undefined;
    const area = formRef.current;
    const fields = [...area.querySelectorAll('input')];
    const send = area.querySelector('button[type="submit"]');
    const describedBy = (element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    const describe = () => {
      for (const element of [...fields, send]) {
        const ids = describedBy(element);
        if (!ids.includes(reasonId)) element.setAttribute('aria-describedby', [...ids, reasonId].join(' '));
      }
    };
    fields.forEach((field) => {
      field.readOnly = true;
      field.setAttribute('data-role-held', 'true');
    });
    send.setAttribute('aria-disabled', 'true');
    send.setAttribute('data-role-held', 'true');
    describe();
    // The form writes a field's description anew as its error comes or goes: the reason is put back.
    const observer = new MutationObserver(describe);
    observer.observe(area, { subtree: true, attributeFilter: ['aria-describedby'] });
    return () => {
      observer.disconnect();
      fields.forEach((field) => { field.readOnly = false; });
      for (const element of [...fields, send]) {
        element.removeAttribute('data-role-held');
        const ids = describedBy(element).filter((id) => id !== reasonId);
        if (ids.length > 0) element.setAttribute('aria-describedby', ids.join(' '));
        else element.removeAttribute('aria-describedby');
      }
      send.removeAttribute('aria-disabled');
    };
  }, [held.lost, reasonId, formRef]);
  function stop(event) {
    if (!held.lost) return;
    event.preventDefault();
    event.stopPropagation();
  }
  return <div ref={formRef} className="role-lost-form" onSubmitCapture={stop}>{children}</div>;
}

/** Whether the open Create project form holds anything typed: a name, or another first work scope than the one filled in. */
function typedIn(area) {
  const [name, scope] = area ? area.querySelectorAll('input') : [];
  return Boolean(name) && (name.value !== '' || scope.value !== PROJECTS_MESSAGES.scopeDefault);
}

/**
 * `account` is `{ name, role, accountId }` as the session shows it; `refresh` a count the page raises
 * when a dialog over it closes as the same account; `standardOnly` the standard user's text and link,
 * shown in place of the section's content after a read answered `administrator_only`.
 */
export function ProjectsAdmin({ account, refresh = 0, standardOnly, onSessionLost, onAccountChanged }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'adminOnly' }
  // | { state: 'loaded', projects, projectsTruncated, failure? } (`failure`: the failure line kept
  // beside a row shown from a create's reply before any read answered the table)
  const [table, setTable] = useState({ state: 'loading' });
  const [formOpen, setFormOpen] = useState(false);
  const [status, setStatus] = useState(null);
  const generation = useRef(0);
  const live = useRef(true);
  // The last read that answered, kept for a create whose read fails while the table is not shown.
  const lastLoaded = useRef({ projects: [], projectsTruncated: false });
  // Whether a read has ever answered the table: until one has, a row shown from a create's reply
  // keeps the failure line with Try again, so the other projects can still be read (pull request 24,
  // review round 1).
  const readOnce = useRef(false);
  // A project just created, kept until a read answers: shown from the create's reply should that
  // read fail, whichever read it is (a Try again may replace the create's own read; pull request 24,
  // review round 1).
  const pendingCreated = useRef(null);
  // The latest read that has answered: an earlier number than `generation`'s means it is still out.
  const answered = useRef(0);
  const headingId = useId();
  const heading = useRef(null);
  const createButton = useRef(null);
  const retryButton = useRef(null);
  const statusLine = useRef(null);
  const tableArea = useRef(null);
  const formArea = useRef(null);
  // While the role is lost (SCRUM-274) nothing is sent, and no read that would be refused is started.
  const held = useRoleLost();
  const lostNow = useRef(held.lost);
  lostNow.current = held.lost;
  // Where focus goes once the next view is drawn; setting it draws again, so it is never missed.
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
  const sessionLost = useCallback((message) => sessionLostNow.current?.(message) ?? Promise.resolve(null), []);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /**
   * Puts a project just created into the table from the create's reply: added to the table shown,
   * or, when it is not shown (its read failed, or one is running), to the last read that answered,
   * so its link exists and takes focus (as the projects list does, D-4). It goes in the table's
   * order, and not into a table cut at the cap, where focus goes to the status line instead, as for a
   * project the read leaves out (whole-story review, finding 7). Until a read has answered the table,
   * the failure line stays with it (pull request 24, review round 1).
   */
  const showCreated = useCallback((added) => {
    setTable((current) => {
      const base = current.state === 'loaded' ? current : { state: 'loaded', ...lastLoaded.current };
      const shown = withCreatedProject(base, added);
      if (shown !== base) lastLoaded.current = shown;
      const next = shown === base ? base : { state: 'loaded', ...shown };
      return readOnce.current ? next : { ...next, failure: TEXT.loadFailed };
    });
  }, []);

  /**
   * Reads the table. A project just created (`pendingCreated`) is shown from the create's reply
   * should the read fail; it is kept while a newer read replaces this one, and dropped on a table
   * read, `administrator_only` or a lost session. Answers the outcome, or null when a newer read
   * replaced it.
   */
  const read = useCallback(async () => {
    // It would be refused (SCRUM-274): a project made by a request already out is shown from its reply.
    if (lostNow.current) {
      if (pendingCreated.current) showCreated(pendingCreated.current);
      // It stays pending only for the answer of a read still out, sent before the loss, which may not
      // hold it.
      if (answered.current === generation.current) pendingCreated.current = null;
      return null;
    }
    const mine = ++generation.current;
    const outcome = await readAllProjects();
    if (!live.current || mine !== generation.current) return null;
    answered.current = mine;
    // Every read that answers settles the project just created: a table read holds it, or is given it
    // (one sent before the create); any other
    // answer but `administrator_only` or a lost session shows it from the create's reply.
    const added = pendingCreated.current;
    pendingCreated.current = null;
    if (outcome.kind === 'projects') {
      readOnce.current = true;
      const loaded = { projects: outcome.projects, projectsTruncated: outcome.projectsTruncated };
      lastLoaded.current = added ? withCreatedProject(loaded, added) : loaded;
      setTable({ state: 'loaded', ...lastLoaded.current });
      return outcome;
    }
    if (outcome.kind === 'adminOnly') {
      // The standard user's text in place of the table, and the session read (D-1), which takes
      // Administration out of the menu.
      // With something typed in the form, which the text would take away, the section stays as it
      // is and the session read brings the notice (SCRUM-274). A project just made is shown from the
      // create's reply: its name still fills the form, which then closes.
      if (added) showCreated(added);
      else if (typedIn(formArea.current)) {
        setTable((current) => (current.state === 'loaded' ? current : { state: 'failed', message: REFUSALS.administrator_only.message }));
      } else setTable({ state: 'adminOnly' });
      accountChangedNow.current?.();
      return outcome;
    }
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    if (added && outcome.kind !== 'signedOut') {
      showCreated(added);
      return outcome;
    }
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1, as story 1.9's D-10 maps it: the session is read; signed out moves the page to
      // the session-ended dialog (or the sign-in page), which raises `refresh` after a same-account
      // sign-in. A read that cannot be checked shows the refusal's own message.
      const lost = await sessionLost(outcome.message);
      if (!live.current || mine !== generation.current) return null;
      if (lost) message = lost;
    }
    setTable({ state: 'failed', message });
    return outcome;
  }, [sessionLost, showCreated]);

  // The first read, as the table mounts.
  useEffect(() => {
    read();
  }, [read]);

  // A dialog over the page closed as the same account, or the role was given back (D-1): the table
  // is read again. A read sent before is replaced, whatever it answers.
  const shownRefresh = useRef(refresh);
  useEffect(() => {
    if (shownRefresh.current === refresh) return;
    shownRefresh.current = refresh;
    // The focused Try again goes with what answers: as a press of it (SCRUM-308).
    if (retryButton.current && document.activeElement === retryButton.current) retry({ keepLine: true });
    else read();
  }, [refresh, read]);

  // Focus after a reply (I7): a layout effect, as the element appears, never behind an open dialog.
  // A new project's link while its read is out (`waiting`) is waited for; once the read has answered,
  // a project with no row (beyond the cap) gives focus to the status line instead.
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    if (document.querySelector('[aria-modal="true"]')) {
      focusAfter.current = null;
      return;
    }
    let element = null;
    if (target.project) {
      element = tableArea.current?.querySelector(`a[href="${projectAdminPath(target.project)}"]`) ?? null;
      if (!element && !target.waiting) element = statusLine.current;
    } else if (target.create) element = createButton.current;
    // A read that failed but showed a created project may draw no Try again: focus goes to the heading.
    else if (target.retry) element = retryButton.current ?? heading.current;
    else if (target.heading) element = heading.current;
    if (!element) return;
    focusAfter.current = null;
    element.focus();
  });

  // `keepLine`: taken as pressed for focus alone, when the role returns, so no line goes unread.
  async function retry({ keepLine = false } = {}) {
    if (held.lost) return;
    // The pressed button goes: the heading holds focus while the list is read (SCRUM-308).
    const holder = heading.current;
    holder?.focus();
    if (!keepLine) setStatus(null);
    setTable({ state: 'loading' });
    const outcome = await read();
    // Focus goes to the heading over what was read, or to the failure's Try again, which replaced the
    // one pressed. A read replaced by a newer one (null) gives focus to the heading, as the pressed
    // Try again is gone. Focus moved elsewhere meanwhile is left.
    if (!live.current || !focusStayed(holder)) return;
    if (!outcome) requestFocus({ heading: true });
    else requestFocus(outcome.kind === 'projects' || outcome.kind === 'adminOnly' ? { heading: true } : { retry: true });
  }

  function openForm() {
    if (held.lost) return;
    setStatus(null);
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    requestFocus({ create: true });
  }

  // The create succeeded (D-4): the table is read again (the project shown from the reply should
  // that read fail), and focus is set to go to the new project's link as it is drawn; then the form
  // closes and "Project created." is announced.
  async function created(project) {
    const createdAt = new Date().toISOString();
    const added = { id: project.id, name: project.name, createdAt, memberCount: 0, scope: project.scope, lastActivityAt: createdAt };
    focusAfter.current = { project: project.id, waiting: true };
    pendingCreated.current = added;
    await read();
    if (!live.current) return;
    setFormOpen(false);
    setStatus({ message: TEXT.created, at: Date.now() });
    if (focusAfter.current) requestFocus({ project: project.id });
  }

  let body;
  if (table.state === 'loading') {
    body = <p className="projects-admin-quiet">{TEXT.loading}</p>;
  } else if (table.state === 'failed') {
    body = (
      <div className="users-failure" role="alert">
        <p>{table.message}</p>
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...held.button()} onClick={retry}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (table.state === 'loaded') {
    body = (
      <>
        {table.failure && (
          <div className="users-failure" role="alert">
            <p>{table.failure}</p>
            <button ref={retryButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...held.button()} onClick={retry}>{TEXT.tryAgain}</button>
          </div>
        )}
        {table.projects.length === 0
          ? <p className="projects-admin-quiet">{TEXT.empty}</p>
          : <ProjectsTable projects={table.projects}/>}
        {table.projectsTruncated && <p className="users-capped">{TEXT.capped}</p>}
      </>
    );
  }

  return (
    <section className="administration-section" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h2>
      {table.state === 'adminOnly'
        ? <div role="status">{standardOnly}</div>
        : (
          <>
            {!formOpen && (
              <button ref={createButton} type="button" className="ui-button ui-button-primary users-button" {...held.button()} onClick={openForm}>
                <Plus size={18} aria-hidden="true"/>{TEXT.create}
              </button>
            )}
            {formOpen && (
              <HeldCreateForm formRef={formArea}>
                <CreateProjectForm
                  accountId={account.accountId} onCancel={closeForm} onCreated={created} onUnsettled={() => read()} onLateSuccess={() => read()}
                  onSessionLost={sessionLost} onAccountChanged={onAccountChanged}
                />
              </HeldCreateForm>
            )}
          </>
        )}
      {/* One status line, always rendered, scoped by its own class for tests. */}
      <div ref={statusLine} className="ui-focus-target projects-admin-status" role="status" tabIndex={-1}>
        {status && <p key={status.at} className="ui-notice">{status.message}</p>}
      </div>
      {table.state !== 'adminOnly' && <div ref={tableArea} className="projects-admin-body">{body}</div>}
    </section>
  );
}

/** The table (D-2): caption, then Name (a link to the project's members), Work scope with its state, Members, Last activity and Created. */
function ProjectsTable({ projects }) {
  const captionId = useId();
  return (
    <div className="ui-focus-ring users-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className="users-table projects-admin-table">
        <caption id={captionId}>{TEXT.caption}</caption>
        <thead>
          <tr>{TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr key={project.id}>
              <th scope="row"><a href={projectAdminPath(project.id)} className="ui-focus-ring">{project.name}</a></th>
              <td className="projects-admin-scope">{scopeText(project.scope)}</td>
              <td>{membersText(project.memberCount)}</td>
              <td>{dateTimeText(project.lastActivityAt)}</td>
              <td>{createdDate(project.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
