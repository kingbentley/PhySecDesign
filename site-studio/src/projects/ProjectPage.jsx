import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BrandMark } from '../BrandMark.jsx';
import { AccountMenu, PendingNotice } from '../AccountMenu.jsx';
import { App } from '../App.jsx';
import { PROJECT_ID_PATTERN } from '../../shared/projects.ts';
import { PROJECT_MESSAGES as TEXT, isAnothers, readFloors, readNews, readProject, readProjectFor } from './projectsClient.js';
import { randomUuid } from '../projectModel.js';
import { createNewsChecks } from './newsChecks.js';
import { noteCheckAnswered, noteNoAnswer, noteWaitEnded, watchUnanswered } from '../sync/connection.js';
import { REFUSALS } from '../../shared/refusal.ts';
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

/** What a later reading's outcome says of the person, as `heard` takes it, or null where it says nothing. */
function saidByReading(outcome) {
  if (outcome.kind === 'found') return { role: outcome.project.role };
  return outcome.kind === 'notFound' || outcome.deactivated ? { role: null } : null;
}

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
  // { state: 'loading' } | { state: 'found', project, role } | { state: 'notFound', message } | { state: 'failed', message }
  // `project` is the reading that opened it, with the content of the first floor (`floorsRead`), and is never replaced: a later reading and each check say the role alone.
  const [record, setRecord] = useState(() => (id === null ? { state: 'notFound', message: TEXT.notFound } : { state: 'loading' }));
  const recordNow = useRef(record);
  recordNow.current = record;
  // How often the person was back after a dialog over the page: what waited under it is then taken up again.
  const [backTimes, setBackTimes] = useState(0);
  // What the checks say of being kept up to date (newsChecks.js).
  const [upkeep, setUpkeep] = useState(null);
  const checks = useRef(null);
  /** What takes a check's operations into the workspace, or null while it is not there (saveQueue.js, `takeNews`). */
  const newsTaker = useRef(null);
  const onNews = useCallback((take) => {
    newsTaker.current = take;
    return () => { newsTaker.current = null; };
  }, []);
  /** What takes a floor that was read into the workspace, or null while it is not there (App.jsx). */
  const floorTaker = useRef(null);
  /** What the workspace asks of the floors it has not loaded: the checks read them, in their one line (newsChecks.js). */
  const [floorLine] = useState(() => ({
    choose: (floorId, onFailed) => checks.current?.choose(floorId, onFailed),
    need: (floorIds, listener) => checks.current?.need(floorIds, listener) ?? (() => {}),
    gone: (floorIds) => checks.current?.gone(floorIds),
    onFloor(take) {
      floorTaker.current = take;
      return () => { floorTaker.current = null; };
    },
  }));
  /** Those who are to hear that a check was answered. */
  const checkedListeners = useRef(new Set());
  const onChecked = useCallback((listener) => {
    checkedListeners.current.add(listener);
    return () => checkedListeners.current.delete(listener);
  }, []);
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
  const confinedNow = useRef(confined);
  confinedNow.current = confined;
  const signingNow = useRef(false);
  /** The reading of the project that is under way, or null: a later one waits for it or joins it. */
  const reading = useRef(null);

  // How often the server has said the person's role: a reading sent before the latest says nothing of it.
  const said = useRef(0);
  /** Takes the `role` as the server said it last: the one place where it changes on an open project. */
  const heard = useCallback((role) => {
    said.current += 1;
    setRecord((kept) => (kept.state !== 'found' || kept.role === role ? kept : { ...kept, role }));
  }, []);
  const roleMark = useCallback(() => said.current, []);
  // A save refused for access, or a role that the queue found: a check on its way may have been answered before that.
  const roleRefused = useCallback((role) => {
    heard(role);
    checks.current?.again();
  }, [heard]);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (replacing) replaceAddress(canonical);
  }, [replacing, canonical]);

  /**
   * Reads the record: while the project is not open, with the content of its first floor, which the workspace shows
   * (version 6 story 2.6, E06-REQ-10); on an open project one reading, of which the role is taken and nothing else, and
   * which asks for a floor that no project has, so that no floor's content comes with it.
   * With `keepFound`, a reply that is not the record leaves a record already read
   * as it is, so an open project is never taken away by a later read. "Not found" says that the person has no role in
   * it any more, so the open project can then only be viewed (story 2.1, story 4). A reading counts only when it names this
   * account (story 2.2, E01-REQ-61; 2.4, E04-REQ-08); another's has the session read (E03-REQ-24). One answered
   * `access_changed` for this account says that it was deactivated: the project can then only be viewed, and the
   * session-ended dialog, which asks by this reading, offers the unsaved edits (version 6 story 2.3; whyEnded.js). One answered that nobody is signed in has the
   * session read (E03-REQ-10). Answers the outcome. Called through `readShared` alone, so that one is out at a time.
   */
  const read = useCallback(async ({ keepFound = false } = {}) => {
    // Taken before the reading is sent: what is kept from here on may be of what the answer does not hold.
    const readAt = Date.now();
    const before = said.current;
    const one = async (floor) => {
      if (keepFound) return readProjectFor(id, account.accountId, { floor });
      const answer = await readProject(id, { floor });
      return isAnothers(answer, account.accountId) ? { kind: 'failed', otherAccount: true } : answer;
    };
    // Also a reading for the role alone, when it is the first to be answered: what it opens has to hold a floor.
    let outcome = recordNow.current.state === 'found' ? await one(randomUuid()) : await readFloors(one, { floors: [] });
    // The floor that the workspace shows is loaded, or the project is not opened.
    if (outcome.kind === 'found' && outcome.project.floorsRead?.size === 0) outcome = { kind: 'failed' };
    if (!live.current) return undefined;
    if (keepFound && recordNow.current.state === 'found') {
      // What was said again while it was out, it no longer says.
      const says = saidByReading(outcome);
      if (says && before === said.current) heard(says.role);
      // Another account's reading has the session read too (version 6 story 2.3, E03-REQ-24).
      if ((outcome.kind === 'signedOut' || outcome.otherAccount) && !endedNow.current) sessionLostNow.current?.(outcome.message);
      return outcome;
    }
    if (outcome.kind === 'found') { setRecord({ state: 'found', project: { ...outcome.project, readAt }, role: outcome.project.role }); return outcome; }
    if (outcome.kind === 'notFound') { setRecord({ state: 'notFound', message: outcome.message }); return outcome; }
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut' || outcome.otherAccount) {
      // Story 1.6's E1: the session is read; signed out moves the page to the session-ended dialog
      // (or the sign-in page), which reads the record again after a same-account sign-in.
      const lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
      if (!live.current) return outcome;
      if (lost && !outcome.otherAccount) message = lost;
    }
    setRecord({ state: 'failed', message });
    return outcome;
  }, [id, account.accountId, heard]);

  /** The one reading: joins the one that is out, else makes it. None retires another. */
  const readShared = useCallback((options) => {
    reading.current ??= read(options).finally(() => { reading.current = null; });
    return reading.current;
  }, [read]);

  useEffect(() => {
    if (id !== null && !replacing) readShared();
  }, [id, replacing, readShared]);

  /**
   * The reading for the person's role that the workspace asks for under the dialog (version 6 story 2.3, E03-REQ-18).
   * With `anew`, one that began earlier is waited for and not taken for the answer. `isWanted` is asked again after that
   * wait: who asked may have stopped asking meanwhile, as the page was covered for another account, and then nothing is sent.
   */
  const readRole = useCallback(async ({ anew = false, isWanted } = {}) => {
    if (anew) await reading.current;
    if (isWanted && !isWanted()) return undefined;
    return readShared({ keepFound: true });
  }, [readShared]);

  // The session-ended dialog closed over this page as the same account (another account reloads):
  // the record is read again, as the list and My account read theirs again (D-8, review finding E11).
  // So it is when the set-up-only dialog closes (story 1.11; whole-story review, finding 1). The person is then back,
  // whether the reading was answered or not (story 2.2): what waited goes on.
  const held = ended || confined;
  const wasHeld = useRef(held);
  useEffect(() => {
    if (wasHeld.current && !held && id !== null && !replacing) {
      (async () => {
        await reading.current;
        await readShared({ keepFound: true });
        if (live.current && !endedNow.current && !confinedNow.current) setBackTimes((times) => times + 1);
      })();
    }
    wasHeld.current = held;
  }, [held, id, replacing, readShared]);
  const open = record.state === 'found' && (claim === 'done' || wasOpen.current);
  // Recorded once the render is committed, so a render React discards never counts as mounted.
  useLayoutEffect(() => { wasOpen.current = open; }, [open]);
  const projectName = record.state === 'found' ? record.project.name : null;

  // An open project is checked for what has changed (version 6 story 2.4; newsChecks.js).
  const silence = useCallback(() => {
    checks.current?.silence({ hidden: document.visibilityState === 'hidden', barred: endedNow.current || confinedNow.current || signingNow.current });
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const checked = () => { for (const listener of checkedListeners.current) listener(); };
    const made = createNewsChecks({
      accountId: account.accountId,
      since: recordNow.current.project.sequence,
      ask: (since, signal, onReply) => readNews(id, since, account.accountId, { signal, onReply }),
      askFloor: (floor, signal) => readProjectFor(id, account.accountId, { floor, signal }),
      takeFloor(floorId, items, role) {
        heard(role);
        return floorTaker.current?.(floorId, items) ?? false;
      },
      take(outcome) {
        // An ended session says nothing of the role. A deactivation takes it; why the session ended is the dialog's to ask.
        if (outcome.kind === 'signedOut') return;
        heard(outcome.kind === 'news' ? outcome.role : null);
        if (outcome.kind !== 'deactivated') checked();
        // The checks move their number only for what was taken in.
        // A part that more follow brings the role alone: its operations are taken in with the last (newsChecks.js).
        if (outcome.kind === 'news') return outcome.operations ? newsTaker.current?.(outcome.operations, outcome.askedAt) ?? false : true;
      },
      readSession: (outcome) => sessionLostNow.current?.(outcome.message ?? (outcome.kind === 'otherAccount' ? REFUSALS.account_changed.message : undefined)),
      onStatus: setUpkeep,
      onNoAnswer: noteNoAnswer,
      onAnswer: noteCheckAnswered,
      onWaitEnded: noteWaitEnded,
    });
    checks.current = made;
    silence();
    made.start();
    const visibility = () => {
      silence();
      if (document.visibilityState === 'visible') made.back();
    };
    const back = () => made.back();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('focus', back);
    const online = () => made.back({ isOnline: true });
    window.addEventListener('online', online);
    const unwatch = watchUnanswered(made.isUnanswered);
    return () => {
      unwatch();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('focus', back);
      window.removeEventListener('online', online);
      made.stop();
      checks.current = null;
    };
  }, [open, id, account.accountId, heard, silence]);
  useLayoutEffect(silence, [ended, confined, silence]);
  const signing = useCallback((busy) => {
    signingNow.current = busy;
    silence();
  }, [silence]);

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
        shared={record.project} role={record.role} onRole={roleRefused} roleMark={roleMark} saving={ITEM_SAVING} account={account}
        ended={ended} confined={confined} onReadRole={readRole}
        backTimes={backTimes} upkeep={upkeep} onChecked={onChecked} onNews={onNews} onSigning={signing} floorLine={floorLine}
        onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
        onSessionLost={onSessionLost} onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} onWork={onWork} onKeeper={onKeeper}
        pendingInput={pendingInput} pendingOffer={pendingOffer} myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}
      />
    );
  }

  function retryRecord() {
    focusRetry.current = true;
    setRecord({ state: 'loading' });
    readShared();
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
