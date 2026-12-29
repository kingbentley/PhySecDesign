// "Read the session for this account, then do this" (version 6 story 2.3, story 6; INV-1, INV-2): what a press or an event
// that acts for one account asks before it acts, so that no place decides for itself what a late, missing or changed answer
// means. "Show them", "Discard" and the storage event use it, and so will story 7's "Put back". No React and no DOM, so that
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
// | own or unknown, and the page no longer shows the account           | unwanted                      |
//
// A change told of (`changeSaid()`: another tab says the session changed or ended) is answered by a reading sent after it
// that says who is signed in, or that nobody is.
//
// Every reading of the session that the page makes by itself goes through `read(how)`, which marks it as it is sent: what
// `take()` answers then is handed to `found(next, marks)` with its answer. A reading that is joined has the marks of when it
// was sent, never of when it was joined; `marks` is null where another part of the page sent it, and it answers no change.

const says = next => next?.kind === 'signedIn' || next?.kind === 'signedOut';
const isOwn = (next, accountId) => next?.kind === 'signedIn' && next.accountId === accountId && next.twoStepSetupRequired !== true;

/**
 * - `send()` sends a reading of the session, and `underWay()` answers the one that is out, or null.
 * - `reread()` makes the page's own reading, which does what the page does on what it finds; null where it was retired.
 * - `shows(accountId)`: the page shows that account signed in.
 * - `take()` and `found(next, marks)`: see the head.
 */
export function createSessionFor({ send, underWay, reread, shows, take = () => null, found = () => {} }) {
  /** How many changes have been told of, and how many of them a reading has answered. */
  let told = 0;
  let answered = 0;
  /** The marks of each reading, as it was sent. */
  const sentWith = new WeakMap();

  async function read(how = send) {
    const before = underWay();
    const pending = how();
    if (!sentWith.has(pending)) sentWith.set(pending, pending === before ? null : { told, taken: take() });
    const marks = sentWith.get(pending);
    const next = await pending;
    if (marks && says(next)) answered = Math.max(answered, marks.told);
    found(next, marks?.taken ?? null);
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
    const isUntold = told <= answered;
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
    },
  };
}
