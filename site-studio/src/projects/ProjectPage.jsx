import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { App } from '../App.jsx';
import { PROJECT_ID_PATTERN } from '../../shared/projects.ts';
import { PROJECT_MESSAGES as TEXT, readProject, readProjectFor } from './projectsClient.js';
import { ITEM_SAVING } from './projectChanges.js';
import { LIST_PATH, canonicalProjectPath, replaceAddress } from './projectAddress.js';
import { usePageTitle } from '../ui/usePageTitle.js';
import KeptNotices from '../account/KeptNotices.jsx';
import './project-page.css';

// A project's address (story 1.7, spec 4; CAP-3, CAP-4; D-4, D-6, D-8). `main.jsx`'s `Signed` shows
// it for a signed-in address under /projects/ (the list's own /projects and /projects/ aside). The
// page reads the project's record and waits for the browser's project data to be claimed for the
// account the session shows now (`claim`, held by `main.jsx`'s `Start`); only when both have
// succeeded does it mount the prototype (`<App>`), with the props the list page is given, and the
// document title naming the project. Until then, and whenever it cannot open the project, it shows
// a header with the brand, the account menu and the pending-input notice, so Projects and Sign out
// are always reachable (D-8).
//
// The address: an upper-case identifier or one trailing slash is replaced by the canonical address;
// anything else under /projects/, a malformed identifier included, is "Project not found" with no
// request. The prototype is given what the server answered for this project (story 2.1) and shows that,
// never the project data an earlier build kept in this browser. The claim still runs first, so another
// account's stored data is cleared before a project opens.

/**
 * The page. `path` is the address it was opened at; `account` is `{ name, role, accountId }`; `claim`
 * is the claim's status for this account: 'pending', 'done', 'blocked' or 'failed', and
 * `onRetryClaim` runs it again. `ended` is whether the session-ended dialog is drawn over the page,
 * `confined` whether the session must set up two-step verification first: the set-up-only dialog is
 * drawn, except while the offer's own set-up is held (story 1.11, D-17; story 1.16, D-15).
 * `onWork` hears from the workspace what leaving it would lose, each time that changes (main.jsx, `workChanged`), and
 * `onKeeper` how its unsaved edits are had when the page goes for another account (unsavedWork.js, `provide`).
 * The rest are the props `App` and the account menu are given (main.jsx's `Signed`).
 */
export default function ProjectPage({
  path, account, claim, onRetryClaim, ended = false, confined = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost,
  onDeliberateOpening, onSessionRotated, runSetupConfirm, onWork, onKeeper, pendingInput, pendingOffer = null, myAccountRequest = 0, pendingSignOut,
}) {
  const canonical = canonicalProjectPath(path, PROJECT_ID_PATTERN);
  const id = canonical === null ? null : canonical.slice(LIST_PATH.length + 1);
  // Replaced by the canonical address: `Signed` then shows the page again for it (keyed by the
  // address), which reads the record; this one reads nothing.
  const replacing = canonical !== null && canonical !== path;
  // { state: 'loading' } | { state: 'found', project } | { state: 'notFound', message } | { state: 'failed', message }
  const [record, setRecord] = useState(() => (id === null ? { state: 'notFound', message: TEXT.notFound } : { state: 'loading' }));
  const recordNow = useRef(record);
  recordNow.current = record;
  // How often the open project was read again without an answer: its unsaved edits go on all the same (story 2.2).
  const [readInVain, setReadInVain] = useState(0);
  const generation = useRef(0);
  const live = useRef(true);
  const retryButton = useRef(null);
  const notFoundHeading = useRef(null);
  // Set when a Try again was pressed: focus goes to the next failure's Try again, which replaces it,
  // or to "Project not found" when the retry finds no project (review round 1).
  const focusRetry = useRef(false);
  // Whether the prototype is mounted. A claim run again for the same account (main.jsx, as the page
  // leaves the session-ended state) keeps it mounted however that claim ends: an open project neither
  // reads nor writes the claimed data, and taking it away would lose what is on the page (story 2.1).
  // A claim that failed is run again at the next opening.
  const wasOpen = useRef(false);
  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const endedNow = useRef(ended);
  endedNow.current = ended;
  /** The reading of the person's role that is under way, or null. */
  const roleReading = useRef(null);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (replacing) replaceAddress(canonical);
  }, [replacing, canonical]);

  /**
   * Reads the record. With `keepFound`, a reply that is not the record leaves a record already read
   * as it is, so an open project is never taken away by a later read. "Not found" says that the person has no role in
   * it any more, so the open project can then only be viewed (story 2.1, story 4). Such a later read counts only when it
   * is this account's (story 2.2, E01-REQ-61). One answered `access_changed` says that the account was deactivated: the
   * project can then only be viewed, and the session-ended dialog offers the unsaved edits (version 6 story 2.3). One
   * answered that nobody is signed in has the session read (E03-REQ-10). Answers the outcome, or undefined for a reading
   * that a later one took the place of.
   */
  const read = useCallback(async ({ keepFound = false, isBack = false } = {}) => {
    const mine = ++generation.current;
    // Taken before the reading is sent: what is kept from here on may be of what the answer does not hold.
    const readAt = Date.now();
    const outcome = await (keepFound ? readProjectFor(id, account.accountId) : readProject(id));
    if (!live.current || mine !== generation.current) return undefined;
    if (outcome.kind === 'found') { setRecord({ state: 'found', project: { ...outcome.project, readAt } }); return outcome; }
    if (keepFound && recordNow.current.state === 'found') {
      // Left as it is for one who is known to have no role: a new object would have the page go on as after any reading.
      // After a dialog over the page, `isBack`, it goes on all the same: what waited under it is taken up again.
      if (outcome.kind === 'notFound') setRecord((kept) => (kept.project.role === null && !isBack ? kept : { ...kept, project: { ...kept.project, role: null } }));
      else if (outcome.deactivated) setRecord((kept) => ({ ...kept, deactivated: true, project: { ...kept.project, role: null } }));
      // Under the session-ended dialog nothing goes on, a refused change least of all.
      else if (!endedNow.current) setReadInVain((count) => count + 1);
      // Another account's reading has the session read too (version 6 story 2.3, E03-REQ-24).
      if ((outcome.kind === 'signedOut' || outcome.otherAccount) && !endedNow.current) sessionLostNow.current?.(outcome.message);
      return outcome;
    }
    if (outcome.kind === 'notFound') { setRecord({ state: 'notFound', message: outcome.message }); return; }
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1: the session is read; signed out moves the page to the session-ended dialog
      // (or the sign-in page), which reads the record again after a same-account sign-in.
      const lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
      if (!live.current || mine !== generation.current) return;
      if (lost) message = lost;
    }
    setRecord({ state: 'failed', message });
  }, [id, account.accountId]);

  useEffect(() => {
    if (id !== null && !replacing) read();
  }, [id, replacing, read]);

  /**
   * The reading for the person's role that the workspace asks for (version 6 story 2.3, E03-REQ-39, 18): one at a time.
   * With `anew`, one that began earlier is waited for and not taken for the answer. `isWanted` is asked again after that
   * wait: who asked may have stopped asking meanwhile, as the page was covered for another account, and then nothing is sent.
   */
  const readRole = useCallback(async ({ anew = false, isWanted } = {}) => {
    if (anew) await roleReading.current;
    if (isWanted && !isWanted()) return undefined;
    roleReading.current ??= read({ keepFound: true }).finally(() => { roleReading.current = null; });
    return roleReading.current;
  }, [read]);

  // The session-ended dialog closed over this page as the same account (another account reloads):
  // the record is read again, as the list and My account read theirs again (D-8, review finding E11).
  // So it is when the set-up-only dialog closes (story 1.11; whole-story review, finding 1).
  const held = ended || confined;
  const wasHeld = useRef(held);
  useEffect(() => {
    if (wasHeld.current && !held && id !== null && !replacing) read({ keepFound: true, isBack: true });
    wasHeld.current = held;
  }, [held, id, replacing, read]);
  // What a deactivation said of the account goes with the dialog, as the person is back.
  const wasEnded = useRef(ended);
  useEffect(() => {
    if (wasEnded.current && !ended) setRecord((kept) => (kept.deactivated ? { ...kept, deactivated: false } : kept));
    wasEnded.current = ended;
  }, [ended]);

  const open = record.state === 'found' && (claim === 'done' || wasOpen.current);
  // Recorded once the render is committed, so a render React discards never counts as mounted.
  useLayoutEffect(() => { wasOpen.current = open; }, [open]);
  const projectName = record.state === 'found' ? record.project.name : null;

  // The title names the project once its record is read (`wording.md`).
  usePageTitle(TEXT.title(projectName), undefined, { enabled: projectName !== null });

  // The prototype keeps its own page width; the page's own states fit a phone.
  useEffect(() => {
    if (open) return undefined;
    document.body.classList.add('project-page-shell');
    return () => document.body.classList.remove('project-page-shell');
  }, [open]);

  useLayoutEffect(() => {
    if (open) { focusRetry.current = false; return; }
    const target = retryButton.current ?? notFoundHeading.current;
    if (!focusRetry.current || !target) return;
    focusRetry.current = false;
    target.focus();
  });

  if (open) {
    return (
      <App
        shared={record.project} readInVain={readInVain} saving={ITEM_SAVING} account={account}
        ended={ended} confined={confined} deactivated={record.deactivated === true} onReadRole={readRole}
        onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
        onSessionLost={onSessionLost} onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} onWork={onWork} onKeeper={onKeeper}
        pendingInput={pendingInput} pendingOffer={pendingOffer} myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
      />
    );
  }

  function retryRecord() {
    focusRetry.current = true;
    setRecord({ state: 'loading' });
    read();
  }

  function retryClaim() {
    focusRetry.current = true;
    onRetryClaim?.();
  }

  let body;
  if (record.state === 'notFound') {
    body = (
      <>
        <h1 ref={notFoundHeading} tabIndex={-1} className="ui-focus-target">{TEXT.notFoundHeading}</h1>
        <p>{record.message}</p>
        <a className="ui-focus-ring project-page-link" href={LIST_PATH}>{TEXT.toProjects}</a>
      </>
    );
  } else if (record.state === 'failed') {
    body = (
      <div className="project-page-failure" role="alert">
        <p>{record.message}</p>
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary project-page-button" onClick={retryRecord}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (claim === 'blocked' || claim === 'failed') {
    body = (
      <div className="project-page-failure" role="alert">
        <p>{claim === 'blocked' ? TEXT.claimBlocked : TEXT.claimFailed}</p>
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary project-page-button" onClick={retryClaim}>{TEXT.tryAgain}</button>
      </div>
    );
  } else {
    body = <p className="project-page-quiet" role="status">{TEXT.opening}</p>;
  }

  return (
    <div className="project-page">
      <header className="app-header project-page-header">
        <span className="brand"><BrandMark size={32}/><span>Phy<b>Sec</b></span></span>
        <AccountMenu
          name={account.name} role={account.role} accountId={account.accountId}
          onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost}
          onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} pendingInput={pendingInput}
          myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
        />
      </header>
      {pendingOffer && <PendingNotice onReview={pendingOffer.onReview} onDiscard={pendingOffer.onDiscard}/>}
      {/* Edits kept for a project that cannot be opened are offered here (version 6 story 2.3, E03-REQ-30). */}
      {record.state === 'notFound' && id !== null && <KeptNotices where={{ page: 'notFound', projectId: id }}/>}
      <main className="project-page-main">{body}</main>
    </div>
  );
}
