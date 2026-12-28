import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { LIST_PATH, replaceAddress } from '../projects/projectAddress.js';
import { ACTIVITY_PATH, PROJECTS_PATH, SETTINGS_PATH, USERS_PATH, administrationView } from './administrationAddress.js';
import { USERS_MESSAGES as TEXT, UNUSED_LINKS_MESSAGES, cancelChangeFor, readUsers, sendSecurityChange } from './usersClient.js';
import { UsersTable } from './UsersTable.jsx';
import { UnusedLinks } from './UnusedLinks.jsx';
import { LateInvitationNotices } from './LateInvitationNotices.jsx';
import {
  addLateInvitation, cancelledBy, endLateInvitations, goneByRead, lateStamp, markLateInvitationGone, noteInvited, readLateInvitations, removeLateInvitations,
  subscribeLateInvitations,
} from './lateInvitations.js';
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
import { RoleLost, RoleLostNotice, ROLE_LOST_MESSAGES } from './RoleLost.jsx';
import { roleHeld } from './roleHeld.js';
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
// The role lost while the page stays (SCRUM-274, `RoleLost.jsx`): a notice under the heading, every
// control that would be refused held, and no read started that would be. Where a section holds
// something entered, an `administrator_only` read keeps it rather than put the standard user's text
// in its place, and the session read brings the notice.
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
// after a role drop, held (below): a panel with unsaved fields stays, its send held once the session
// shows the drop and refused "Not saved: access changed." before; a panel showing a just-made link
// closes, as the demotion cancelled it (D-17 (a)).
//
// Late invitations (SCRUM-306, `lateInvitations.js`): an invite whose reply came after its panel
// closed is told under the heading, at every Administration address, to the account that sent it
// (`LateInvitationNotices.jsx`), with "Show the link" where the link is known, which opens the invite
// panel showing it, once. A Users read that no longer lists the invitation takes the notice away, as
// does its expiry; a press reads Users first. An account that is not an administrator holds none: a
// demotion cancels its invitations.
//
// Unused links (story 1.11, spec 6; D-10, D-11, D-20): under the people table, every live invitation
// and reset link from the same read (`UnusedLinks.jsx`). Cancel acts at once and sends the row's
// cancel by its link id, once; while it is out every Cancel is disabled. The outcome shows on the
// section's status line, which then takes focus (a layout effect), as the row may be gone:
// cancelled, `link_gone` and no answer read Users again (each may have changed the list; after no
// answer the line clears if that read shows the row gone, as the cancel then landed); access
// changed reads the session (the latch keeps the rows, D-17); a lost session goes to story 1.6's
// dialog; any other refusal is "Not saved: " and its message (story 1.10's D-17, D-18).

/**
 * What the invite panel tells the late invitations with. Handed to it, not imported by it: its chunk
 * would then import this page's, which the retry of a failed load asks for under another address
 * (main.jsx's `retryPage`), and the build would give this chunk no default export.
 */
const LATE = { stamp: lateStamp, noteInvited, add: addLateInvitation };

/** What Users says when the invite panel's code could not be loaded (the menu's text, story 1.4). */
export const INVITE_NOT_LOADED = 'The invite panel could not be loaded. Check the connection and try again.';
const INVITE_LABEL = 'Invite a person';

/**
 * The standard user's text and link, in place of the page or of a section. It tells the page it is
 * shown, so that the role-lost notice does not say the same beside it.
 */
function StandardOnly({ onShown }) {
  useLayoutEffect(() => {
    onShown((count) => count + 1);
    return () => onShown((count) => count - 1);
  }, [onShown]);
  return (
    <div className="administration-standard">
      <p>{TEXT.standardOnly}</p>
      <a href={LIST_PATH} className="ui-button ui-button-secondary users-button secondary">{TEXT.toProjects}</a>
    </div>
  );
}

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

  // The role lost since the page was opened by an administrator (SCRUM-274).
  const lost = asAdministrator && !isAdministrator && !replacing;
  const lostNow = useRef(lost);
  lostNow.current = lost;
  const reasonId = useId();
  // Whether the notice has been given to a live region in this loss: on the page, or in the invite panel.
  const [told, setTold] = useState(false);
  if (told && !lost) setTold(false);
  const onTold = useCallback(() => setTold(true), []);
  const roleLost = useMemo(() => (lost ? { reasonId, told, onTold } : null), [lost, reasonId, told, onTold]);
  const role = roleHeld(lost ? reasonId : null);
  // What the Users table here and each section read again on: a dialog over the page closed as the same
  // account (`closed`; another account reloads), and the role given back (`returned`), which reads what
  // would have been read meanwhile. Counted while drawing, so that both of one render read once, and a
  // section sees the role and the counts change together. A dialog that closes while the role is lost
  // is counted when it returns: every read it starts would be refused.
  const covered = ended || confined;
  const [seen, setSeen] = useState({ lost: false, covered, skipped: false });
  const [closed, setClosed] = useState(0);
  const [returned, setReturned] = useState(0);
  if (lost !== seen.lost || covered !== seen.covered) {
    const back = seen.lost && !lost;
    const closing = seen.covered && !covered && asAdministrator && !replacing;
    setSeen({ lost, covered, skipped: lost && (seen.skipped || closing) });
    if (back) setReturned((count) => count + 1);
    if (!lost && (closing || (back && seen.skipped))) setClosed((count) => count + 1);
  }
  // How many standard user's texts are shown (`StandardOnly`).
  const [standardShown, setStandardShown] = useState(0);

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
  // The link of the Cancel whose no-answer line stands; a read without it shows the cancel landed.
  const unansweredLink = useRef(null);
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

  // Whose late invitations are read: the reads below judge only the shown account's own.
  const shownAccount = useRef(account.accountId);
  shownAccount.current = account.accountId;
  const lateEntries = useSyncExternalStore(subscribeLateInvitations, readLateInvitations);
  const ownLate = useMemo(
    () => (isAdministrator ? lateEntries.filter((entry) => entry.accountId === account.accountId) : []),
    [lateEntries, isAdministrator, account.accountId],
  );
  // The notice whose panel is being opened, and one whose panel could not be.
  const [openingLate, setOpeningLate] = useState(null);
  const [lateError, setLateError] = useState(null);
  // The link the panel opens with, when it was opened from a notice.
  const [panelResult, setPanelResult] = useState(null);
  const pageHeading = useRef(null);
  // When the latest Users read of this mounting started.
  const lastReadAt = useRef(0);

  // The invite panel's component once loaded and chosen; null while it is closed. Each press takes
  // the next request number, so only the latest load may open it.
  const [InvitePanel, setInvitePanel] = useState(null);
  const [inviteError, setInviteError] = useState('');
  const inviteRequest = useRef(0);
  const inviteButton = useRef(null);

  async function openInvite() {
    if (lostNow.current) return;
    setInviteError('');
    setLateError(null);
    setPanelResult(null);
    setOpeningLate(null);
    // Unused links' line about an earlier Cancel does not stay over the list the invitation changes.
    showLinksMessage('');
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

  // "Show the link" (SCRUM-306), by `openInvite`'s rules; the Users read made with the load tells
  // whether the invitation still waits. The notice goes as the panel opens: the link is shown once.
  async function showLate(entry) {
    setInviteError('');
    showLinksMessage('');
    setLateError(null);
    setOpeningLate(entry.id);
    const mine = ++inviteRequest.current;
    try {
      const [module, outcome] = await Promise.all([import('./InvitePanel.jsx'), readUsers()]);
      if (!live.current || mine !== inviteRequest.current) return;
      if (outcome.kind === 'adminOnly' || outcome.kind === 'accountChanged') { onAccountChanged?.(); return; }
      if (outcome.kind === 'signedOut') {
        // A session read that cannot be checked resolves to the line to show (story 1.6's E1).
        const lost = (await onSessionLost?.(outcome.message)) ?? null;
        if (lost && live.current && mine === inviteRequest.current) setLateError({ id: entry.id, message: lost });
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;
      // The entry as it is now: a read meanwhile may have taken it away.
      const held = readLateInvitations().find((each) => each.id === entry.id);
      if (!held?.link) return;
      if (Date.parse(held.expiresAt) <= Date.now()) { endLateInvitations((each) => each.id === entry.id); return; }
      // A read that did not answer shows nothing of it: the link is offered as it is.
      if (outcome.kind === 'users' && goneByRead(held, outcome, Infinity)) { markLateInvitationGone(entry.id); return; }
      removeLateInvitations((each) => each.id === entry.id);
      setPanelResult(held);
      setInvitePanel(() => module.default);
      onDeliberateOpening?.();
    } catch {
      if (live.current && mine === inviteRequest.current) setLateError({ id: entry.id, message: INVITE_NOT_LOADED });
    } finally {
      if (live.current && mine === inviteRequest.current) setOpeningLate(null);
    }
  }

  const closeInvite = useCallback(() => {
    setInvitePanel(null);
    setPanelResult(null);
    // By script, so WebKit, which does not focus a pressed button, returns there too. Opened from a
    // notice where there is no such button or heading, the page's heading takes it.
    (inviteButton.current ?? usersHeading.current ?? pageHeading.current)?.focus();
  }, []);

  /** Reads the Users table; answers the outcome's kind, or null when a newer read replaced it. */
  const read = useCallback(async () => {
    // It would be refused (SCRUM-274).
    if (lostNow.current) return null;
    const mine = ++generation.current;
    const startedAt = lateStamp();
    lastReadAt.current = startedAt;
    const outcome = await readUsers();
    if (!live.current || mine !== generation.current) return null;
    if (outcome.kind === 'users') {
      const { kind, ...loaded } = outcome;
      loadedNow.current = loaded;
      // After no answer, a read that answers without the row shows the cancel landed: the line clears
      // (the orchestrator's ruling of 2026-12-05, as spec 5's R12).
      if (unansweredLink.current && !listsHold(loaded, unansweredLink.current)) {
        unansweredLink.current = null;
        // A focused line about to empty gives focus to the Users heading first, so focus is never left
        // on a line clipped from view (pull request 23, review round 1).
        const status = linksStatus.current;
        if (status && document.activeElement === status && status.textContent === UNUSED_LINKS_MESSAGES.noAnswer) usersHeading.current?.focus();
        setLinksMessage((shown) => (shown === UNUSED_LINKS_MESSAGES.noAnswer ? '' : shown));
      }
      endLateInvitations((entry) => entry.accountId === shownAccount.current && goneByRead(entry, loaded, startedAt));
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

  // The session-ended dialog closed over this page as the same account, or the role was given back
  // (the latch was already set, so the first read's effect does not run again): the table is read
  // again, as the projects list reads its list again, also after a read answered `administrator_only`
  // (D-17). Only on a change of the counts, so a session read that still shows the old role cannot
  // start a loop of reads.
  // A detail reads its person again then too, the Projects table its projects and a project's members
  // page its project, members and people (as their `refresh`; story 1.12, D-1). So it is when the
  // set-up-only dialog closes (story 1.11; whole-story review, finding 1).
  const refresh = closed + returned;
  const readFor = useRef(refresh);
  useEffect(() => {
    if (readFor.current === refresh) return;
    readFor.current = refresh;
    if (!readsUsers) return;
    // The focused Try again goes with what answers: as a press of it (SCRUM-308).
    if (retryButton.current && document.activeElement === retryButton.current) retry({ keepLine: true });
    else read();
  }, [refresh, readsUsers, read]);

  // "Show the link"'s line about a session it could not check goes as the dialog closes (SCRUM-306).
  const wasCovered = useRef(covered);
  useEffect(() => {
    if (wasCovered.current && !covered && asAdministrator && !replacing) setLateError(null);
    wasCovered.current = covered;
  }, [covered, asAdministrator, replacing]);

  // The set-up dialog could not be loaded: a project's members page, which held its reads for it,
  // reads again and shows what they answer (SCRUM-328).
  const wasUndrawn = useRef(setupUndrawn);
  useEffect(() => {
    if (setupUndrawn && !wasUndrawn.current && view.view === 'members' && !lostNow.current) setClosed((count) => count + 1);
    wasUndrawn.current = setupUndrawn;
  }, [setupUndrawn, view.view]);

  // The shown account's own late invitations (SCRUM-306). Another account's are dropped, and every one
  // for an account that is no longer an administrator.
  useEffect(() => {
    removeLateInvitations((entry) => !isAdministrator || entry.accountId !== account.accountId);
    // One held since the table was read, by a panel of an earlier mounting of this page: read again.
    if (asAdministrator && readsUsers && lastReadAt.current && ownLate.some((entry) => entry.id > lastReadAt.current && !entry.gone)) read();
  }, [lateEntries, ownLate, isAdministrator, account.accountId, asAdministrator, readsUsers, read]);

  // A link's expiry takes its notice away: an expired link is not offered.
  const [expiryTick, setExpiryTick] = useState(0);
  useEffect(() => {
    const expiries = ownLate.filter((entry) => entry.link).map((entry) => Date.parse(entry.expiresAt));
    if (expiries.length === 0) return undefined;
    // A timer takes at most 2^31 - 1 ms; a longer wait is taken up again.
    const timer = setTimeout(() => {
      endLateInvitations((entry) => entry.link && Date.parse(entry.expiresAt) <= Date.now());
      setExpiryTick((count) => count + 1);
    }, Math.min(Math.max(Math.min(...expiries) - Date.now(), 0), 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [ownLate, expiryTick]);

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
  /** Sets the line; `linkId` is the link of a Cancel that got no answer, which any other line forgets. */
  function showLinksMessage(message, linkId = null) {
    unansweredLink.current = linkId;
    setLinksMessage(message);
  }
  const cancellingNow = useRef(false);

  async function cancelLink(row) {
    if (cancellingNow.current || lostNow.current) return;
    // Every Cancel stays held (aria-disabled) until the read after the reply settles, so a row already
    // cancelled cannot be pressed again before it goes (review, edge case 1).
    cancellingNow.current = true;
    setCancelling(row.linkId);
    showLinksMessage('');
    // Taken at the press: a notice held while the reply is out may not be of the one cancelled (SCRUM-306).
    const pressedAt = lateStamp();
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
      showLinksMessage(message, result.kind === 'noAnswer' ? row.linkId : null);
      // What the cancelled row stands for has nothing more to tell (SCRUM-306).
      if (result.kind === 'cancelled' && row.kind === 'invitation') {
        endLateInvitations((entry) => entry.accountId === account.accountId && cancelledBy(entry, row, pressedAt));
      }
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
    } finally {
      cancellingNow.current = false;
      if (live.current) setCancelling(null);
    }
  }

  // A person's detail asks for the count again (SCRUM-308): 'loading' while it is read.
  function readAgainForDetail() {
    if (lostNow.current) return;
    setUsers({ state: 'loading' });
    read();
  }

  // `keepLine`: taken as pressed for focus alone, when the role returns, so no line goes unread.
  async function retry({ keepLine = false } = {}) {
    if (lostNow.current) return;
    // The pressed button goes: the heading holds focus while the table is read (SCRUM-308).
    const holder = usersHeading.current;
    holder?.focus();
    // A line about an earlier Cancel does not stay over what is read now.
    if (!keepLine) showLinksMessage('');
    setUsers({ state: 'loading' });
    const kind = await read();
    // Focus goes to the Users heading over what was read, or to the failure's Try again, which
    // replaced the one pressed; focus moved elsewhere meanwhile is left.
    if (live.current && kind && focusStayed(holder)) requestFocus(kind === 'users' || kind === 'adminOnly' ? { heading: true } : { retry: true });
  }

  const standardOnly = <StandardOnly onShown={setStandardShown}/>;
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
        <h1 ref={pageHeading} id={listId} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h1>
        {/* What the held controls are described by, also behind a dialog. */}
        {lost && <span id={reasonId} hidden>{ROLE_LOST_MESSAGES.reason}</span>}
        {standardShown === 0 && <RoleLostNotice/>}
        {isAdministrator && (
          <LateInvitationNotices
            entries={ownLate} openingId={openingLate} error={lateError} onShow={showLate}
            onDismiss={(entry) => removeLateInvitations((each) => each.id === entry.id)} onLeft={() => pageHeading.current?.focus()}
          />
        )}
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
              account={account} refresh={refresh} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : inSettings ? (
            <SettingsPage
              account={account} refresh={refresh} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : inActivity ? (
            <ActivityPage
              account={account} refresh={closed} returned={returned} standardOnly={standardOnly}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : view.view === 'members' ? (
            // A project's members (story 1.12, spec 3a; D-5), keyed by the project, so another project's
            // address mounts it afresh; it reads again when a dialog over it closes (spec 3b; D-1).
            <ProjectMembers
              key={view.projectId} projectId={view.projectId} account={account} standardOnly={standardOnly} refresh={refresh}
              isSetupDue={isSetupDue} setupUndrawn={setupUndrawn}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}
            />
          ) : detailId !== null ? (
            <div className="administration-section">
              <UserDetail
                key={detailId} userId={detailId} account={account} standardOnly={standardOnly} refresh={refresh}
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
                      <button ref={inviteButton} type="button" className="ui-button ui-button-primary users-button" {...role.button()} onClick={() => openInvite()}>{INVITE_LABEL}</button>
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
    <RoleLost.Provider value={roleLost}>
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
          onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} onInviteCreated={read} initialResult={panelResult} late={LATE}
          held={role} heldNotice={<RoleLostNotice/>}
        />
      )}
    </div>
    </RoleLost.Provider>
  );
}
