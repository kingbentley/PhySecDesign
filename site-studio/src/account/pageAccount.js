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
// written then, as it chose to sign out (CA-48). While a sign-out that was confirmed here with work on the page is on its
// way, no reading undoes that, whenever it was sent; a sign-in in place made since does, being the later.
//
// | Event                                        | open                              | covered                    |
// | signedOut()                                  | signedOut                         | signedOut                  |
// | signOutSent(true), chosen with work          | signedOut, held                   | signedOut, held            |
// | signOutSent(false)                           | -                                 | -                          |
// | signOutAnswered(its token, confirmed)        | held no more                      | held no more               |
// | signOutAnswered(its token, not confirmed)    | signedOut, held no more           | signedOut, held no more    |
// |   ... its hold ended by a sign-in since      | -                                 | -                          |
// | signOutConfirmed(holds): someone signed in   | answers 'read'                    | answers 'read'             |
// |   since it was sent, and the page holds work |                                   |                            |
// | signOutConfirmed(holds), otherwise           | answers 'apply'                   | gone; `leave`, 'gone'      |
// | signedInAgain(): a sign-in in place          | the holds end, and signedOut with them where nothing said so since |
// | left(): shown signed out, or not checkable   | no account, not signedOut; `forget()`      | the same, and open |
// | saw(own, mark as now), nothing held          | not signedOut                     | not signedOut              |
// | saw(own, mark from before a sign-out)        | -                                 | -                          |
// | shows(own): the page shows it signed in      | -                                 | open; `uncover()`          |
// | shows(id), another than the account it has:  | its account, not signedOut;       | -                          |
// |   the first, or one after `left()`           | a sign-in counted                 |                            |
// | another(id), nothing unsaved                 | gone; `leave`                     | -                          |
// | another(id), signedOut                       | covered; `cover()`, nothing kept  | -                          |
// | another(id), kept (`keep` answers yes)       | gone; `leave`                     | -                          |
// | another(id), not kept                        | covered; `cover()`                | -                          |
// | discard()                                    | -                                 | gone; `leave`              |
// In gone, no event does anything.

/**
 * The window's events for a sign-out as it is sent and as it ends (admin/signInClient.js, `requestSignOut`). The first's
 * `detail` stands for the request, and the second's is `{ request, isConfirmed }`.
 */
export const SIGN_OUT_SENT_EVENT = 'site-survey-design:sign-out-sent';
export const SIGN_OUT_ANSWERED_EVENT = 'site-survey-design:sign-out-answered';

/**
 * - `gather()` answers `{ projectId, edits }`, the page's unsaved edits (keptEdits.js), and stops the page sending them; or
 *   null for a page that holds no project.
 * - `keep(accountId, found)` writes them for the account, and answers whether all of them are kept.
 * - `cover()` and `uncover()` cover the page, and let it go on.
 * - `forget()` drops what a covered page holds, without letting it go on: the page shows no account any more.
 * - `leave(otherId, { isKept })` loads the page again for the account `otherId`.
 */
export function createPageAccount({ gather, keep, cover, uncover, forget, leave }) {
  let account = null;
  let state = 'open';
  let signedOut = false;
  /** How many sign-outs there have been. */
  let signOuts = 0;
  /** The sign-ins, in place or on the sign-in page, and how many there were as the last sign-out was sent. */
  let signIns = 0;
  let sentAfter = 0;
  /** The sign-outs confirmed here with work on the page that are on their way, and the mark set as the last was sent. */
  const held = new Set();
  let heldMark = 0;
  /** The other account last found. */
  let other = null;
  /** While `another` is at work: what it calls may tell of the same account again. */
  let isBusy = false;

  function markSignedOut() {
    signOuts += 1;
    signedOut = true;
  }

  function go(isKept) {
    state = 'gone';
    leave(other, { isKept });
  }

  return {
    state: () => state,
    isCovered: () => state === 'covered',
    /** To be taken as a reading of the session is sent, and given back to `saw` with what it answers. */
    mark: () => signOuts,
    signedOut: markSignedOut,
    /** A sign-out is sent; `isChosen` where the person was told that work on the page is lost. Answers its token. */
    signOutSent(isChosen) {
      sentAfter = signIns;
      const token = {};
      if (isChosen && state !== 'gone') {
        markSignedOut();
        heldMark = signOuts;
        held.add(token);
      }
      return token;
    },
    /** The sign-out of `token` ended: the server may have ended the session also where it did not confirm it. */
    signOutAnswered(token, isConfirmed) {
      if (held.delete(token) && !isConfirmed) markSignedOut();
    },
    /**
     * The server confirmed a sign-out, and the page `isHolding` work or not. Answers 'read' where someone has signed in, in
     * place or on the sign-in page, since it was sent and there is work: the session is read, and nothing is taken as
     * signed out. 'gone' where the page leaves, and 'apply' where the page is to show that nobody is signed in.
     */
    signOutConfirmed(isHolding) {
      if (state === 'gone') return 'gone';
      if (isHolding && signIns !== sentAfter) return 'read';
      if (state !== 'covered') return 'apply';
      // The person agreed to the loss, and the page is another's to nobody.
      go(false);
      return 'gone';
    },
    /** Someone signed in under the session-ended dialog, as the page's account. */
    signedInAgain() {
      signIns += 1;
      if (held.size === 0) return;
      if (signOuts === heldMark) signedOut = false;
      held.clear();
    },
    /** The page shows that nobody is signed in, or that it cannot be checked: it is no account's now. */
    left() {
      if (state === 'gone') return;
      state = 'open';
      account = null;
      other = null;
      signedOut = false;
      held.clear();
      forget();
    },
    /** A reading of the session, sent at `mark`, answered that `accountId` is signed in. */
    saw(accountId, mark) {
      if (accountId === account && mark === signOuts && held.size === 0) signedOut = false;
    },
    /** The page shows `accountId` signed in. */
    shows(accountId) {
      if (state === 'gone') return;
      if (accountId !== account) {
        // A covered page is another's to nobody: it is not shown as anyone else's.
        if (state === 'covered') return;
        account = accountId;
        signIns += 1;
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
