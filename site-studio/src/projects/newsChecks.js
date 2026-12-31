// The checks of an open shared project for what has changed (version 6 story 2.4, story 1; E04-REQ-01 to 14; AD-6):
// when one is sent, and what its answer counts for. What a check is, how it is sent and what the page does with an answer
// are given to it.
//
// The page is "silent" while it is hidden, or barred: under the session-ended or the set-up dialog, covered for another
// account, or with a sign-in or a sign-out under way. "Back" is the page shown, focused or online again.
//
// | State       | back               | hidden          | barred              | wait over | reply begins      | answered                    | no answer in time | left  |
// | ----------- | ------------------ | --------------- | ------------------- | --------- | ----------------- | --------------------------- | ----------------- | ----- |
// | waiting     | asks               | silent          | silent              | asks      | nothing           | (a late one) nothing        | nothing           | ended |
// | asking      | goes on; asks at   | silent, one out | silent; the one out | nothing   | connected; the    | own account: taken, then    | waits, longer     | ended |
// |             | once if this one   |                 | is abandoned        |           | body has 60 s     | waiting, or asks at once    | each time         |       |
// |             | ends with no answer|                 |                     |           |                   | when there is more          |                   |       |
// | silent, out | asking             | stays           | abandoned           | nothing   | connected; 60 s   | taken, stays silent         | silent            | ended |
// | silent      | asks               | stays           | stays               | nothing   | nothing           | nothing                     | nothing           | ended |
// | reading     | asks when read     | silent          | silent              | nothing   | nothing           | nothing                     | nothing           | ended |
// | ended       | nothing            | nothing         | nothing             | nothing   | nothing           | nothing                     | nothing           |       |
//
// "In time": the reply begins within 10 seconds, and its whole body is there within 60 seconds of that.
//
// "Back" by the network being there again also drops a check whose reply has begun, and asks anew: its connection may have
// died under the body, and the body's 60 seconds would be waited out. A focus or a showing leaves it, as a slow link would
// start over at each.
//
// "Silent" ending, by the page being shown or a dialog or a sign-out being over, asks at once. An abandoned request's
// answer is nothing, whenever it comes: it may be of before a sign-in.
//
// "Reading": the answer said that the session has ended, that the account was deactivated, or named another account. The
// session is read, and no check is made until that reading has ended; then the wait begins.
//
// What the person at the page sees, by the answer. News: the role as it is now. "No such project": the project stays,
// view only, with a line that it is not kept up to date, and the next check is 30 seconds on. No answer: the page says
// that it is not connected; checks follow after 2, 5, 15 and then every 30 seconds. An answer that the page cannot use: the
// same waits; after four in a row a line, until one succeeds. Ended or deactivated: the session-ended dialog, or the sign-in
// page where nothing was done. Another account: nothing from the answer; the page goes for that account or is covered.
//
// A long answer comes in parts, `isMore` with each but the last, and is taken in whole (version 6 story 2.27; E27-REQ-17,
// 18): in a part by itself an item can stand on a floor, or name a device, that comes only later. The operations of the
// parts read are kept here, and the number moves with each, so that the next is asked for at once:
//
// | Between two parts      | The parts kept                                | `take` hears                              |
// | ---------------------- | --------------------------------------------- | ----------------------------------------- |
// | a part with more       | joined to them                                | it without `operations`: the role at once |
// | the last part          | dropped once taken in                         | all their operations and its own, once    |
// | no answer, unusable    | kept; asked again from the number reached     | nothing                                   |
// | hidden, barred, again  | kept                                          | nothing                                   |
// | ended, gone, a session | kept                                          | as without parts                          |
// | taking in fails        | kept; the last is asked again                 | them with the next good last part         |
// | left                   | gone with the checks                          | nothing                                   |
//
// The number of the last part moves only once `take` has taken them in, so that nothing is lost: the next check asks from
// the same number again where `take` answers false, as where nothing is there yet to take it, and where it throws, which
// counts as an answer that the page cannot use. `take` answers once the queue has them. A fault of the page as it is then
// given them is the queue's to hear (`hand` in sync/saveQueue.js): it sends nothing more, `take` throws from then on, and
// the page says that it must be reloaded.
//
// What `take` hears of news that is the last part has `askedAt`, when its check was sent: as of then the page knows the
// project (E04-REQ-38).
//
// A check reads. It sends nothing of the person's (E04-REQ-13): the queue is told only that the page looked.
import { createWait, waitAfter } from '../sync/waits.js';

export const CHECK_EVERY_MS = 3000;
export const GONE_EVERY_MS = 30000;
/** How long the reply may take to begin, and then its body to arrive. */
export const CHECK_LIMIT_MS = 10000;
export const CHECK_BODY_LIMIT_MS = 60000;
/** After how many answers in a row that the page cannot read it says so. */
export const UNUSABLE_MAX = 4;

/**
 * The checks of the project that the account `accountId` has open, read at the change log's number `since`.
 *
 * `ask(since, signal, onReply)` sends one, calls `onReply` as the reply begins, and resolves to `{ kind }`: 'news', with `accountId`, `role`, `sequence`, `isMore` and `operations`;
 * 'notFound'; 'signedOut'; 'deactivated', with `accountId`; 'setupOwed'; 'unusable', with `isBriefly` when a reload would
 * show no more; or 'noAnswer'. One whose `accountId` is another's counts for nothing. `take(outcome)` hears of news, "not
 * found", an ended session and the own account's deactivation, and answers false for news that it did not take. `readSession(outcome)` has the page read its session. `onStatus` hears
 * `{ isGone, cannotLoad }` when that changes, `cannotLoad` being null, 'reload' or 'briefly'. `onNoAnswer` hears of a
 * check without an answer, and `onAnswer` of each that had one, as its reply begins. `later(run, ms)` is the clock.
 */
export function createNewsChecks({ accountId, since, ask, take, readSession, onStatus = () => {}, onNoAnswer = () => {}, onAnswer = () => {}, later = (run, ms) => setTimeout(run, ms), now = () => Date.now() }) {
  let number = since;
  /** The operations of the parts read of a long answer whose last part has not been taken in. */
  let parts = [];
  let [started, left, hidden, barred, isReading, isUnheard] = [false, false, false, false, false, false];
  /** The check that is out, `{ controller, isAsked }`, `isAsked` when one was asked for meanwhile; or null. */
  let out = null;
  let [tries, unusable] = [0, 0];
  let status = { isGone: false, cannotLoad: null };
  const wait = createWait(later, 'news'), limit = createWait(later, 'news-limit');
  const isSilent = () => hidden || barred;

  function say(next) {
    if (next.isGone === status.isGone && next.cannotLoad === status.cannotLoad) return;
    status = next;
    onStatus(status);
  }

  function check() {
    if (!started || left || out || isReading || isSilent()) return;
    wait.drop();
    const mine = { controller: new AbortController(), isAsked: false, sentAt: now() };
    out = mine;
    const giveUp = () => { mine.controller.abort(); end(mine, { kind: 'noAnswer' }); };
    limit.after(CHECK_LIMIT_MS, giveUp);
    // A part of the news may be slow to arrive on a slow link: the server has answered, so the page is connected.
    const onReply = () => {
      if (out !== mine) return;
      mine.isReplied = true;
      isUnheard = false;
      limit.after(CHECK_BODY_LIMIT_MS, giveUp);
      onAnswer();
    };
    Promise.resolve(ask(number, mine.controller.signal, onReply)).then((outcome) => end(mine, outcome), () => end(mine, { kind: 'noAnswer' }));
  }

  function rest(ms) {
    if (!left && !isSilent()) wait.after(ms, check);
  }

  function abandon() {
    out?.controller.abort();
    out = null;
    limit.drop();
  }

  /** One was asked for while the session was being read. */
  let readAgain = false;

  function read(outcome) {
    isReading = true;
    const done = () => {
      isReading = false;
      const isAsked = readAgain;
      readAgain = false;
      if (isAsked) check();
      else rest(CHECK_EVERY_MS);
    };
    Promise.resolve(readSession(outcome)).then(done, done);
  }

  function end(mine, outcome) {
    if (out !== mine) return;
    out = null;
    limit.drop();
    // It can end with its request still out, as when the rules to read the reply by cannot be loaded: no request is left
    // running without a time limit.
    mine.controller.abort();
    const isAnothers = outcome.accountId !== undefined ? outcome.accountId !== accountId : outcome.kind === 'news' || outcome.kind === 'deactivated';
    let kind = isAnothers ? 'otherAccount' : outcome.kind;
    isUnheard = kind === 'noAnswer';
    if (!isUnheard && !mine.isReplied) onAnswer();
    // One that says there are more without reaching further is taken as the last: it would be asked for without end.
    const isMore = kind === 'news' && outcome.isMore && outcome.sequence > number;
    let [isTaken, operations] = [true, []];
    if (kind === 'news') {
      try {
        operations = [...parts, ...(outcome.operations ?? [])];
        isTaken = take(isMore ? { ...outcome, operations: undefined } : { ...outcome, operations, askedAt: mine.sentAt }) !== false;
      } catch { kind = 'unusable'; }
    }
    if (kind !== 'unusable') unusable = 0;
    if (kind === 'noAnswer' || kind === 'unusable') {
      if (kind === 'noAnswer') onNoAnswer();
      else if (++unusable >= UNUSABLE_MAX) say({ ...status, cannotLoad: outcome.isBriefly ? 'briefly' : 'reload' });
      if (kind === 'noAnswer' && mine.isAsked && !isSilent()) check();
      else rest(waitAfter(tries++));
      return;
    }
    tries = 0;
    if (kind === 'news') {
      if (isTaken) [number, parts] = [outcome.sequence, isMore ? operations : []];
      say({ isGone: false, cannotLoad: null });
      if (isMore && isTaken) check();
      else rest(CHECK_EVERY_MS);
    } else if (kind === 'notFound') {
      say({ isGone: true, cannotLoad: null });
      rest(GONE_EVERY_MS);
      take(outcome);
    } else if (kind === 'signedOut' || kind === 'deactivated' || kind === 'otherAccount') {
      if (kind !== 'otherAccount') take(outcome);
      read(outcome);
    } else {
      rest(CHECK_EVERY_MS);
    }
  }

  return {
    /** The first check is made a wait after this: the project was just read. */
    start() {
      if (started || left) return;
      started = true;
      rest(CHECK_EVERY_MS);
    },
    /** The page was shown or focused again, or has its network back (`isOnline`): one at once. */
    back({ isOnline = false } = {}) {
      if (left || isSilent()) return;
      tries = 0;
      if (isOnline && out?.isReplied) abandon();
      if (out) out.isAsked = true;
      else if (isReading) readAgain = true;
      else check();
    },
    /** Whether the page is hidden, and whether it is covered or signing in or out. */
    silence(next) {
      if (left) return;
      const was = isSilent();
      [hidden, barred] = [next.hidden, next.barred];
      if (barred) abandon();
      if (isSilent()) { wait.drop(); return; }
      if (!was) return;
      tries = 0;
      if (out) out.isAsked = true;
      else check();
    },
    /** The page has heard something that the answer on its way may not know: it is asked anew. */
    again() {
      if (!out) return;
      abandon();
      check();
    },
    /** Whether the last check got no answer. */
    isUnanswered: () => !left && isUnheard,
    stop() {
      left = true;
      wait.drop();
      abandon();
    },
  };
}
