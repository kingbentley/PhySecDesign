// "Read the session for this account, then do this" (version 6 story 2.3, story 6; INV-1, INV-2): what a press or an event
// that acts for one account asks before it acts, so that no place decides for itself what a late, missing or changed answer
// means. "Show them", "Put back", "Discard" and the storage event use it. No React and no DOM, so that
// any order of events can be run against it (tests/session-for.test.mjs).
//
// `run(accountId, { isWanted, act, orSilent })` answers one of 'own', 'other', 'unknown' and 'unwanted', and calls `act()`,
// at once and with nothing in between, only on 'own', or with `orSilent` on an 'unknown' for which there was no answer at
// all and no change told of (a person without a connection, who can have been followed by nobody just now).
//
// | State when an answer comes                                         | Answer                        |
// | the page does not show the account signed in, as it is asked       | unwanted, nothing is read     |
// | `isWanted()` says no, after either reading                         | unwanted                      |
// | the reading: the account, no two-step set-up owed                  | own                           |
// | the reading: another, nobody, or set-up owed; the page's own then: |                               |
// |   the account                                                      | own                           |
// |   another, nobody, or set-up owed                                  | other (the page acts on it)   |
// |   failed, unchecked, or retired by a newer one                     | unknown                       |
// | the reading says nothing                                           | unknown                       |
// | the reading got no answer at all                                   | unknown, silent               |
// | own or unknown, with a change told of that no reading has answered | unknown, not silent           |
// | own or unknown, where the conclusive reading sent last said else   | unknown, not silent           |
// | own or unknown, and the page no longer shows the account           | unwanted                      |
//
// A change told of (`changeSaid()`: another tab says the session changed or ended) is answered by a reading sent after it
// that says who is signed in, or that nobody is.
//
// `isInDoubt(accountId)` is the same question for what is only shown, as the list of a deactivated person's edits: while it
// answers yes, someone else may be signed in. It is no from a reading sent after the last change told of, the one sent last
// of those that said, that found the account or nobody. `subscribe(listener)` tells of each time the answer may change.
//
// The page's readings of its session go through `read(how)`, which marks each as it is sent: what `take()` answers then is
// handed to `found(next, marks)` with its answer. A reading that is joined has the marks of when it was sent, never of when
// it was joined.
//
// Not every reading does. My account (MyAccount.jsx), the two-step set-up (TwoStepSetup.jsx), the recovery page
// (RecoverPage.jsx), the second step of a sign-in (signInClient.js) and the save queue with its readings of the project
// (projectChanges.js, `readProjectFor` of projectsClient.js) call `readSession` themselves. What those find vouches for no
// kept entry, answers no change told of, does not count as what was said last, and is not told to the page's account
// (pageAccount.js). Where the page joins one that is out, when it was sent is not known: its marks are what `takeAtJoin()`
// answers as it is joined, and it vouches, answers and counts for nothing either.

const says = next => next?.kind === 'signedIn' || next?.kind === 'signedOut';
const isOwn = (next, accountId) => next?.kind === 'signedIn' && next.accountId === accountId && next.twoStepSetupRequired !== true;

/**
 * - `send()` sends a reading of the session, and `underWay()` answers the one that is out, or null.
 * - `reread()` makes the page's own reading, which does what the page does on what it finds; null where it was retired.
 * - `shows(accountId)`: the page shows that account signed in.
 * - `take()`, `takeAtJoin()` and `found(next, marks)`: see the head.
 */
export function createSessionFor({ send, underWay, reread, shows, take = () => null, takeAtJoin = () => null, found = () => {} }) {
  /** How many changes have been told of, and how many of them a reading has answered. */
  let told = 0;
  let answered = 0;
  /** How many readings have been sent, and the one sent last of those that said who is signed in, `{ order, next }`. */
  let sends = 0;
  let last = null;
  const listeners = new Set();
  const changed = () => { for (const listener of listeners) listener(); };
  /** The marks of each reading, as it was sent. */
  const sentWith = new WeakMap();

  async function read(how = send) {
    const before = underWay();
    const pending = how();
    // One that was out already and that this module did not send has no order: when it was sent is not known.
    if (!sentWith.has(pending)) sentWith.set(pending, pending === before ? { order: null, taken: takeAtJoin() } : { order: ++sends, told, taken: take() });
    const marks = sentWith.get(pending);
    const next = await pending;
    if (marks.order !== null && says(next)) {
      answered = Math.max(answered, marks.told);
      if (!last || marks.order >= last.order) last = { order: marks.order, next };
      changed();
    }
    found(next, marks.taken);
    return next;
  }

  async function run(accountId, { isWanted = () => true, act = () => {}, orSilent = false } = {}) {
    if (!shows(accountId)) return 'unwanted';
    let next = await read();
    if (!isWanted()) return 'unwanted';
    const isElsewhere = says(next) && !isOwn(next, accountId);
    if (isElsewhere) {
      // A reading sent before this tab's own new cookie may say so: the page's own reading decides.
      next = await reread();
      if (!isWanted()) return 'unwanted';
      if (says(next) && !isOwn(next, accountId)) return 'other';
    }
    // Nothing said since is against it: no change told of, and no reading sent later that found otherwise.
    const isUntold = told <= answered && (!last || isOwn(last.next, accountId));
    const answer = isOwn(next, accountId) && isUntold ? 'own' : 'unknown';
    if (!shows(accountId)) return 'unwanted';
    const isSilent = !isElsewhere && next?.noAnswer === true && isUntold;
    if (answer === 'own' || (isSilent && orSilent)) act();
    return answer;
  }

  return {
    read,
    run,
    changeSaid() {
      told += 1;
      changed();
    },
    isInDoubt: accountId => told > answered || Boolean(last) && last.next.kind !== 'signedOut' && !isOwn(last.next, accountId),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
