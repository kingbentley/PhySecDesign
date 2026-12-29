// What a page does when its session is another account's (version 6 story 2.3, story 5; E03-REQ-20 to 24; INV-1, INV-2).
// One state machine, with no React and no DOM, so that any order of events can be run against it
// (server-tests/project-kept-random.test.ts). main.jsx holds one; every way by which the page goes for another account
// ends in `another`, so that the unsaved edits are kept in one place.
//
// The state, of the page's account:
// - open: the page is its account's, and goes on.
// - covered: another account was found and the edits could not be kept. The page stays under the session-ended dialog, shows
//   none of them and sends none, until its account is back or the person there discards them.
// - gone: the page is being loaded again. Nothing more is done.
// Beside open and covered, `signedOut`: the account signed out in this browser, as another tab said or as was confirmed in
// this one, whether or not the server's answer came, and no reading sent since has found it signed in. Nothing of its edits is
// written then, as it chose to sign out (CA-48). A sign-out confirmed here is told of twice where it gets no confirmation:
// as it is sent, and as it ends, so that a reading answered in between does not undo it (main.jsx, `signOutPending`).
//
// | Event                                   | open                              | covered                 |
// | signedOut()                             | signedOut                         | signedOut               |
// | saw(own, mark as now)                   | not signedOut                     | not signedOut           |
// | saw(own, mark from before a sign-out)   | -                                 | -                       |
// | shows(own): the page shows it signed in | -                                 | open; `uncover()`       |
// | another(id), nothing unsaved            | gone; `leave`                     | -                       |
// | another(id), signedOut                  | covered; `cover()`, nothing kept  | -                       |
// | another(id), kept (`keep` answers yes)  | gone; `leave`                     | -                       |
// | another(id), not kept                   | covered; `cover()`                | -                       |
// | discard()                               | -                                 | gone; `leave`           |
// In gone, no event does anything.

/** The window's event for a sign-out that was sent and not confirmed (admin/signInClient.js, `requestSignOut`). */
export const SIGN_OUT_UNCONFIRMED_EVENT = 'site-survey-design:sign-out-unconfirmed';

/**
 * - `gather()` answers `{ projectId, edits }`, the page's unsaved edits (keptEdits.js), and stops the page sending them; or
 *   null for a page that holds no project.
 * - `keep(accountId, found)` writes them for the account, and answers whether all of them are kept.
 * - `cover()` and `uncover()` cover the page, and let it go on.
 * - `leave(otherId, { isKept })` loads the page again for the account `otherId`.
 */
export function createPageAccount({ gather, keep, cover, uncover, leave }) {
  let account = null;
  let state = 'open';
  let signedOut = false;
  /** How many sign-outs there have been. */
  let signOuts = 0;
  /** The other account last found. */
  let other = null;
  /** While `another` is at work: what it calls may tell of the same account again. */
  let isBusy = false;

  function go(isKept) {
    state = 'gone';
    leave(other, { isKept });
  }

  return {
    state: () => state,
    isCovered: () => state === 'covered',
    /** To be taken as a reading of the session is sent, and given back to `saw` with what it answers. */
    mark: () => signOuts,
    signedOut() {
      signOuts += 1;
      signedOut = true;
    },
    /** A reading of the session, sent at `mark`, answered that `accountId` is signed in. */
    saw(accountId, mark) {
      if (accountId === account && mark === signOuts) signedOut = false;
    },
    /** The page shows `accountId` signed in. */
    shows(accountId) {
      if (state === 'gone') return;
      if (accountId !== account) {
        // A covered page is another's to nobody: it is not shown as anyone else's.
        if (state === 'covered') return;
        account = accountId;
        signedOut = false;
        return;
      }
      if (state !== 'covered') return;
      state = 'open';
      uncover();
    },
    /** The session is `otherId`'s, not the page's account's: the page is to go. */
    another(otherId) {
      if (state === 'gone' || isBusy) return;
      other = otherId;
      if (state === 'covered') return;
      isBusy = true;
      try {
        let found;
        let isKept = false;
        try {
          found = gather();
          const isEmpty = !found || found.edits.length === 0;
          if (!isEmpty) isKept = !signedOut && keep(account, found) === true;
          if (isEmpty || isKept) { go(isKept); return; }
        } catch {
          // What cannot be gathered or written is not lost by staying.
        }
        state = 'covered';
        cover();
      } finally {
        isBusy = false;
      }
    },
    /** The person at a covered page chooses to discard the edits. */
    discard() {
      if (state === 'covered') go(false);
    },
  };
}
