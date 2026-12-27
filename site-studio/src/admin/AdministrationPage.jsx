import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { LIST_PATH, replaceAddress } from '../projects/projectAddress.js';
import { ACTIVITY_PATH, PROJECTS_PATH, SETTINGS_PATH, USERS_PATH, administrationView } from './administrationAddress.js';
import { USERS_MESSAGES as TEXT, UNUSED_LINKS_MESSAGES, cancelChangeFor, readUsers, sendSecurityChange } from './usersClient.js';
import { UsersTable } from './UsersTable.jsx';
import { UnusedLinks } from './UnusedLinks.jsx';
import { UserDetail } from './UserDetail.jsx';
import { ProjectsAdmin } from './ProjectsAdmin.jsx';
import { ProjectMembers } from './ProjectMembers.jsx';
import { PROJECTS_ADMIN_MESSAGES } from './projectsAdminClient.js';
import { ActivityPage } from './ActivityPage.jsx';
import { ACTIVITY_MESSAGES } from './activityClient.js';
import { SettingsPage } from './SettingsPage.jsx';
import { SETTINGS_MESSAGES } from './settingsClient.js';
import { arrivalAt, noteShown, openInPage } from './openInPage.js';
import { focusStayed } from './focusStayed.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import './administration.css';

// Administration (S-30; story 1.10, spec 4; CAP-1, CAP-2; D-1, D-17, D-18). Shown by main.jsx's
// `Signed` for every signed-in address under /administration. It carries the app header with the
// same account menu and pending-input notice as the projects list, with the same props, so My
// account, Sign out, the notice, the use ping and the session-ended dialog (drawn over this page,
// which is then inert and hidden) work here as there (story 1.6).
//
// Addresses (D-1): /administration/users shows the Users table; /administration/users/<id> shows a
// person's detail (spec 6, `UserDetail.jsx`) in its place; every other address under /administration
// is replaced by /administration/users, and `Signed` then mounts this page afresh. At a detail the
// Users read still runs: its `activeAdministrators` decides the last administrator's disabled
// controls (D-19), and it runs again after a change of role or state; its other outcomes do not
// replace the detail, which reads the person itself.
//
// Projects (story 1.12, spec 2; D-1, D-2, D-4): the left-hand list holds Users then Projects, the
// current one marked `aria-current="page"` on its own table and `"true"` at a detail or a project's
// members. /administration/projects shows the Projects table (`ProjectsAdmin.jsx`), which reads
// every project itself; /administration/projects/<id> shows a project's members in its place
// (`ProjectMembers.jsx`, spec 3a), which reads the project, its members and the people itself, and a
// segment there that is not a project identifier is replaced by /administration/projects. The
// page's Users read runs only at the Users and detail views. The latch, the tab's title and the
// standard user's text apply unchanged at the new addresses, so a standard user there sends no
// Administration request.
//
// Activity (story 1.14, spec 4; D-9): the left-hand list becomes Users, Projects, Activity, the current
// one marked `aria-current="page"`. /administration/activity shows the Activity section
// (`ActivityPage.jsx`), which reads the log, and the people for its Person filter (through
// `readUsers`), itself; the page's own Users read still runs only at the Users and detail views. The
// latch and the standard user's text apply there too, so a standard user sends no read of the log.
//
// Settings (story 1.15, spec 6; D-14): the left-hand list becomes Users, Projects, Settings, Activity,
// the current one marked `aria-current="page"`. /administration/settings shows the Settings section
// (`SettingsPage.jsx`), which reads the settings and sends each group's save itself; the page's own
// Users read still runs only at the Users and detail views. The latch and the standard user's text
// apply there too, so a standard user sends no read of the settings.
//
// The latch (D-17, Kevin's ruling): the page decides whether it was opened by an administrator when
// it mounts, from the session's role, and keeps that while it stays mounted. A promotion seen on a
// session read shows the table at once; a role drop leaves the page as it is (the menu loses
// Administration, the rows already read stay); a move to another Administration address mounts it
// afresh (`Signed` keys it by the address), which then shows the standard user's page. Mounted for a
// standard user it shows only the heading, that text and its link, and sends no Administration
// request.
//
// Moving between addresses (SCRUM-308, `openInPage.js`): a plain click on a name in the Users table
// opens the person in the page, and Back and Forward then move within it; focus goes to the person's
// heading, or back to the Users heading. Every other link here is a full page load. While an unsaved
// name is held (My account, story 1.6), these too are loads, since a load is what offers it again.
//
// Inviting (spec 5, D-8): "Invite a person" above the table loads and opens the invite panel, as the
// account menu did (same dialog, fields, focus, Escape and load-failure text); closing it returns
// focus to that button, and each invitation made reads Users again. Under the latch the button stays
// after a role drop: a panel with unsaved fields stays, and a send is refused "Not saved: access
// changed."; a panel showing a just-made link closes, as the demotion cancelled it (D-17 (a)).
//
// Unused links (story 1.11, spec 6; D-10, D-11, D-20): under the people table, every live invitation
// and reset link from the same read (`UnusedLinks.jsx`). Cancel acts at once and sends the row's
// cancel by its link id, once; while it is out every Cancel is disabled. The outcome shows on the
// section's status line, which then takes focus (a layout effect), as the row may be gone:
// cancelled, `link_gone` and no answer read Users again (each may have changed the list; after no
// answer the line clears if that read shows the row gone, as the cancel then landed); access
// changed reads the session (the latch keeps the rows, D-17); a lost session goes to story 1.6's
// dialog; any other refusal is "Not saved: " and its message (story 1.10's D-17, D-18).

/** What Users says when the invite panel's code could not be loaded (the menu's text, story 1.4). */
export const INVITE_NOT_LOADED = 'The invite panel could not be loaded. Check the connection and try again.';
const INVITE_LABEL = 'Invite a person';

/** Whether the Users read's lists still hold the link `linkId`. */
const listsHold = (loaded, linkId) => [...(loaded?.invitations ?? []), ...(loaded?.resetLinks ?? [])].some((entry) => entry.linkId === linkId);

/** The tab's title at every Administration address (wording.md, Claude's ruling of 2026-12-04). */
export const ADMINISTRATION_TITLE = 'Administration · Site Survey Design';

/**
 * `path` is the address; `account` is `{ name, role, accountId }` as the session shows it; `ended`
 * whether the session-ended dialog is drawn over the page, `confined` whether the session must set
 * up two-step verification first: the set-up-only dialog is drawn, except while the offer's own
 * set-up is held (story 1.11, D-17; story 1.16, D-15). The menu's props and `pendingOffer` are those the projects list is given
 * (main.jsx's `Signed`).
 */
export default function AdministrationPage({
  path, account, ended = false, confined = false, isSetupDue, setupUndrawn = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening, onSessionRotated, runSetupConfirm,
  pendingInput, pendingOffer = null, myAccountRequest = 0, pendingSignOut,
}) {
  const view = administrationView(path);
  const replacing = view.view === 'replace';
  const replacement = replacing ? view.path : null;
  const detailId = view.view === 'detail' ? view.userId : null;
  // The page's own Users read runs only at the Users table and a person's detail (story 1.12, D-1):
  // the Projects table reads every project itself, and a project's members read people themselves.
  const readsUsers = view.view === 'users' || view.view === 'detail';
  const inProjects = view.view === 'projects' || view.view === 'members';
  const inActivity = view.view === 'activity';
  const inSettings = view.view === 'settings';
  // Any other address under /administration is replaced before anything is drawn or read.
  useLayoutEffect(() => {
    if (replacement) replaceAddress(replacement);
  }, [replacement]);

  // Whether this page was reached without a load (SCRUM-308), and whether the address must be loaded
  // after all, as before these history entries were the page's own: with an unsaved name held, or
  // with a dialog open over the page left (only Back and Forward move then). A load holds no name and
  // is no arrival, so it does not load again.
  const unsavedName = pendingInput?.value != null;
  const [arrival] = useState(() => arrivalAt(path, unsavedName));
  // Lowered by a promotion seen after focus was moved elsewhere (below), so nothing is taken from there.
  const [arrived, setArrived] = useState(arrival.inPage);
  useEffect(() => {
    if (arrival.load) location.reload();
  }, [arrival]);
  useEffect(() => {
    if (!replacing) noteShown(path);
  }, [path, replacing]);

  // The standard user's page and its heading (SCRUM-308).
  const standardMain = useRef(null);
  const standardHeading = useRef(null);

  // The latch (D-17): set as the page mounts, raised by a promotion, never lowered while mounted.
  const isAdministrator = account.role === 'administrator';
  const [asAdministrator, setAsAdministrator] = useState(isAdministrator);
  if (isAdministrator && !asAdministrator) {
    setAsAdministrator(true);
    // Read while the standard user's page is still drawn: after an arrival its focus, or the body's,
    // is carried to the new view; focus elsewhere stays (SCRUM-308).
    if (arrived) setArrived(focusStayed(standardHeading.current) || Boolean(standardMain.current?.contains(document.activeElement)));
  }

  // { state: 'loading' } | { state: 'failed', message } | { state: 'adminOnly' }
  // | { state: 'loaded', accounts, invitations, resetLinks, activeAdministrators, accountsTruncated,
  //     invitationsTruncated, resetLinksTruncated }
  // Each account is the read's full entry, keyed by its `id`: a later change that answers only the
  // bare entry must keep the other fields or read again (spec 1's note 3).
  const [users, setUsers] = useState({ state: 'loading' });
  const generation = useRef(0);
  const live = useRef(true);
  const usersHeading = useRef(null);
  const retryButton = useRef(null);
  const linksStatus = useRef(null);
  // The lists of the latest read that answered, for Unused links' check after no answer.
  const loadedNow = useRef(null);
  const listId = useId();
  const usersHeadingId = useId();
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

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  // The tab's title (wording.md; whole-story review, finding 4) and the body class, both put back
  // on leaving.
  usePageTitle(ADMINISTRATION_TITLE, 'administration-open');

  // The invite panel's component once loaded and chosen; null while it is closed. Each press takes
  // the next request number, so only the latest load may open it.
  const [InvitePanel, setInvitePanel] = useState(null);
  const [inviteError, setInviteError] = useState('');
  const inviteRequest = useRef(0);
  const inviteButton = useRef(null);

  async function openInvite() {
    setInviteError('');
    // Unused links' line about an earlier Cancel does not stay over the list the invitation changes.
    setLinksMessage('');
    const mine = ++inviteRequest.current;
    try {
      // Loaded only when chosen, as from the menu before (story 1.4, review finding 27).
      const module = await import('./InvitePanel.jsx');
      if (!live.current || mine !== inviteRequest.current) return;
      // Another dialog opened while the code was loading (My account from the menu, or the
      // session-ended dialog): the last chosen wins, and the panel never opens beside it.
      if (document.querySelector('[aria-modal="true"]')) return;
      setInvitePanel(() => module.default);
      onDeliberateOpening?.();
    } catch {
      if (live.current && mine === inviteRequest.current) setInviteError(INVITE_NOT_LOADED);
    }
  }

  const closeInvite = useCallback(() => {
    setInvitePanel(null);
    // By script, so WebKit, which does not focus a pressed button, returns there too.
    (inviteButton.current ?? usersHeading.current)?.focus();
  }, []);

  /** Reads the Users table; answers the outcome's kind, or null when a newer read replaced it. */
  const read = useCallback(async () => {
    const mine = ++generation.current;
    const outcome = await readUsers();
    if (!live.current || mine !== generation.current) return null;
    if (outcome.kind === 'users') {
      const { kind, ...loaded } = outcome;
      loadedNow.current = loaded;
      setUsers({ state: 'loaded', ...loaded });
      return kind;
    }
    if (outcome.kind === 'adminOnly') {
      // The standard user's text in place of the table, and the session read (D-18), which takes
      // Administration out of the menu.
      setUsers({ state: 'adminOnly' });
      accountChangedNow.current?.();
      return outcome.kind;
    }
    let message = TEXT.loadFailed;
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1, as story 1.9's D-10 maps it: the session is read; signed out moves the page to
      // the session-ended dialog (or the sign-in page), which reads the table again after a
      // same-account sign-in. A read that cannot be checked shows the refusal's own message.
      const lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
      if (!live.current || mine !== generation.current) return null;
      if (lost) message = lost;
    }
    setUsers({ state: 'failed', message });
    return outcome.kind;
  }, []);

  // The first read, once the page knows it was opened by an administrator (at mount, or on a
  // promotion); never for a standard user, never at an address being replaced, and only at the Users
  // table and a detail (story 1.12, D-1).
  useEffect(() => {
    if (!asAdministrator || !readsUsers) return;
    read();
  }, [asAdministrator, readsUsers, read]);

  // Promoted again after a read answered `administrator_only` (the latch was already set, so the
  // first read's effect does not run again): the table is read again, at once (D-17). Only on the
  // role's rise, so a session read that still shows the old role cannot start a loop of reads.
  const shownRole = useRef(isAdministrator);
  useEffect(() => {
    const rose = isAdministrator && !shownRole.current;
    shownRole.current = isAdministrator;
    if (rose && users.state === 'adminOnly' && readsUsers) read();
  }, [isAdministrator, users.state, readsUsers, read]);

  // The session-ended dialog closed over this page as the same account (another account reloads):
  // the table is read again, as the projects list reads its list again.
  // A detail reads its person again then too (`detailRefresh`), the Projects table its projects and a
  // project's members page its project, members and people (the same count, as their `refresh`;
  // story 1.12, D-1). So it is when the set-up-only dialog closes (story 1.11; whole-story review,
  // finding 1).
  const held = ended || confined;
  const wasHeld = useRef(held);
  const [detailRefresh, setDetailRefresh] = useState(0);
  useEffect(() => {
    if (wasHeld.current && !held && asAdministrator && !replacing) {
      if (readsUsers) read();
      setDetailRefresh((count) => count + 1);
    }
    wasHeld.current = held;
  }, [held, asAdministrator, replacing, readsUsers, read]);

  // The set-up dialog could not be loaded: a project's members page, which held its reads for it,
  // reads again and shows what they answer (SCRUM-328).
  const wasUndrawn = useRef(setupUndrawn);
  useEffect(() => {
    if (setupUndrawn && !wasUndrawn.current && view.view === 'members') setDetailRefresh((count) => count + 1);
    wasUndrawn.current = setupUndrawn;
  }, [setupUndrawn, view.view]);

  // Focus after a reply (deferred row A7: a layout effect, as the element appears). Never behind an
  // open dialog (the invite panel, My account, or a dialog over the page): the request is dropped, and
  // the dialog sets focus when it closes (pull request 23, review round 1).
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    if (document.querySelector('[aria-modal="true"]')) {
      focusAfter.current = null;
      return;
    }
    let element = usersHeading.current;
    if (target.retry) element = retryButton.current;
    else if (target.linksStatus) element = linksStatus.current;
    else if (target.standard) element = standardHeading.current;
    if (!element) return;
    focusAfter.current = null;
    element.focus();
  });

  // Back or Forward to the table (SCRUM-308), or a promotion seen there after an arrival: focus on its
  // heading. A standard user's page, however it was reached in the page, takes focus on its own. After
  // a load none is moved.
  useLayoutEffect(() => {
    if (!arrived || replacing) return;
    if (!asAdministrator) requestFocus({ standard: true });
    else if (view.view === 'users') requestFocus({ heading: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the page mounts, and on a promotion
  }, [asAdministrator]);

  function openPerson(address) {
    // A load sent the use ping; opening in the page is as deliberate.
    onDeliberateOpening?.();
    openInPage(address);
  }

  // Unused links' status line and the link id being cancelled (null when none is out).
  const [linksMessage, setLinksMessage] = useState('');
  const [cancelling, setCancelling] = useState(null);
  const cancellingNow = useRef(false);

  async function cancelLink(row) {
    if (cancellingNow.current) return;
    // Every Cancel stays held (aria-disabled) until the read after the reply settles, so a row already
    // cancelled cannot be pressed again before it goes (review, edge case 1).
    cancellingNow.current = true;
    setCancelling(row.linkId);
    setLinksMessage('');
    try {
      let lost = null;
      const result = await sendSecurityChange(cancelChangeFor(row.kind), { accountId: account.accountId, linkId: row.linkId });
      if (result.kind === 'signedOut') lost = (await sessionLostNow.current?.(result.message)) ?? null;
      if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
      if (!live.current) return;
      let message;
      if (result.kind === 'cancelled') message = UNUSED_LINKS_MESSAGES.cancelled;
      else if (result.kind === 'signedOut') message = lost ?? '';
      else if (result.kind === 'noAnswer') message = UNUSED_LINKS_MESSAGES.noAnswer;
      else message = result.message;
      setLinksMessage(message);
      // With no message (a refusal whose session read set none), focus goes to the Users heading, so
      // it is never left on nothing (whole-story review, finding 8).
      requestFocus(message ? { linksStatus: true } : { heading: true });
      // Each of these may have changed the list: the row goes, or a newer state shows.
      if (result.kind !== 'cancelled' && result.kind !== 'gone' && result.kind !== 'noAnswer') return;
      const kind = await read();
      if (!live.current || !kind) return;
      // A read that fails replaces the section with its failure: focus goes to its Try again.
      if (kind !== 'users' && kind !== 'adminOnly') {
        requestFocus({ retry: true });
        return;
      }
      // After no answer, a read that answers without the row shows the cancel landed: the line clears
      // (the orchestrator's ruling of 2026-12-05, as spec 5's R12). If the row is still there, or the
      // read did not answer, the line stays.
      if (result.kind === 'noAnswer' && kind === 'users' && !listsHold(loadedNow.current, row.linkId)) {
        // A focused line about to empty gives focus to the Users heading first, so focus is never left
        // on a line clipped from view (pull request 23, review round 1).
        const status = linksStatus.current;
        if (status && document.activeElement === status && status.textContent === UNUSED_LINKS_MESSAGES.noAnswer) usersHeading.current?.focus();
        setLinksMessage((shown) => (shown === UNUSED_LINKS_MESSAGES.noAnswer ? '' : shown));
      }
    } finally {
      cancellingNow.current = false;
      if (live.current) setCancelling(null);
    }
  }

  // A person's detail asks for the count again (SCRUM-308): 'loading' while it is read.
  function readAgainForDetail() {
    setUsers({ state: 'loading' });
    read();
  }

  async function retry() {
    // The pressed button goes: the heading holds focus while the table is read (SCRUM-308).
    const holder = usersHeading.current;
    holder?.focus();
    // A line about an earlier Cancel does not stay over what is read now.
    setLinksMessage('');
    setUsers({ state: 'loading' });
    const kind = await read();
    // Focus goes to the Users heading over what was read, or to the failure's Try again, which
    // replaced the one pressed; focus moved elsewhere meanwhile is left.
    if (live.current && kind && focusStayed(holder)) requestFocus(kind === 'users' || kind === 'adminOnly' ? { heading: true } : { retry: true });
  }

  const standardOnly = (
    <div className="administration-standard">
      <p>{TEXT.standardOnly}</p>
      <a href={LIST_PATH} className="ui-button ui-button-secondary users-button secondary">{TEXT.toProjects}</a>
    </div>
  );

  let main = null;
  if (replacing) {
    main = null;
  } else if (!asAdministrator) {
    main = (
      <main ref={standardMain} className="administration-main">
        <h1 ref={standardHeading} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h1>
        {standardOnly}
      </main>
    );
  } else {
    main = (
      <main className="administration-main">
        <h1 id={listId}>{TEXT.heading}</h1>
        <div className="administration-layout">
          <nav className="administration-nav" aria-labelledby={listId}>
            <ul>
              {/* At a detail or a project's members the item is the current section, not the current
                  page (story 1.10's finding 7). */}
              <li><a href={USERS_PATH} className="ui-focus-ring" aria-current={readsUsers ? (detailId === null ? 'page' : 'true') : undefined}>{TEXT.usersItem}</a></li>
              <li>
                <a href={PROJECTS_PATH} className="ui-focus-ring" aria-current={inProjects ? (view.view === 'projects' ? 'page' : 'true') : undefined}>
                  {PROJECTS_ADMIN_MESSAGES.projectsItem}
                </a>
              </li>
              <li>
                <a href={SETTINGS_PATH} className="ui-focus-ring" aria-current={inSettings ? 'page' : undefined}>{SETTINGS_MESSAGES.settingsItem}</a>
              </li>
              <li>
                <a href={ACTIVITY_PATH} className="ui-focus-ring" aria-current={inActivity ? 'page' : undefined}>{ACTIVITY_MESSAGES.activityItem}</a>
              </li>
            </ul>
          </nav>
          {view.view === 'projects' ? (
            <ProjectsAdmin
              account={account} refresh={detailRefresh} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : inSettings ? (
            <SettingsPage
              account={account} refresh={detailRefresh} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : inActivity ? (
            <ActivityPage
              account={account} refresh={detailRefresh} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : view.view === 'members' ? (
            // A project's members (story 1.12, spec 3a; D-5), keyed by the project, so another project's
            // address mounts it afresh; it reads again when a dialog over it closes (spec 3b; D-1).
            <ProjectMembers
              key={view.projectId} projectId={view.projectId} account={account} standardOnly={standardOnly} refresh={detailRefresh}
              isSetupDue={isSetupDue} setupUndrawn={setupUndrawn}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : detailId !== null ? (
            <div className="administration-section">
              <UserDetail
                key={detailId} userId={detailId} account={account} standardOnly={standardOnly} refresh={detailRefresh}
                arrived={arrived}
                activeAdministrators={users.state === 'loaded' ? users.activeAdministrators : null}
                countState={users.state === 'loading' || users.state === 'failed' ? users.state : null} onCountAgain={readAgainForDetail}
                usersEntry={users.state === 'loaded' ? users.accounts.find((entry) => entry.id === detailId) ?? null : null}
                onCountMayChange={read} onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
              />
            </div>
          ) : (
            <section className="administration-section" aria-labelledby={usersHeadingId}>
              <h2 id={usersHeadingId} ref={usersHeading} tabIndex={-1} className="ui-focus-target">{TEXT.usersHeading}</h2>
              {users.state === 'adminOnly'
                ? <div role="status">{standardOnly}</div>
                : (
                  <>
                    <div className="users-actions">
                      <button ref={inviteButton} type="button" className="ui-button ui-button-primary users-button" onClick={openInvite}>{INVITE_LABEL}</button>
                      {inviteError && <p role="alert" className="users-invite-error">{inviteError}</p>}
                    </div>
                    <UsersTable users={users} onRetry={retry} retryRef={retryButton} onOpen={unsavedName ? null : openPerson}/>
                    {users.state === 'loaded' && (
                      <UnusedLinks users={users} status={linksMessage} statusRef={linksStatus} sending={cancelling} onCancel={cancelLink}/>
                    )}
                  </>
                )}
            </section>
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="administration-page">
      <header className="app-header administration-header">
        <span className="brand"><BrandMark size={32}/><span>Phy<b>Sec</b></span></span>
        <AccountMenu
          name={account.name} role={account.role} accountId={account.accountId} administrationCurrent
          onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost}
          onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} pendingInput={pendingInput}
          myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
        />
      </header>
      {pendingOffer && <PendingNotice onReview={pendingOffer.onReview} onDiscard={pendingOffer.onDiscard}/>}
      {main}
      {InvitePanel && (
        <InvitePanel
          accountId={account.accountId} administrator={isAdministrator} onClose={closeInvite}
          onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} onInviteCreated={read}
        />
      )}
    </div>
  );
}
