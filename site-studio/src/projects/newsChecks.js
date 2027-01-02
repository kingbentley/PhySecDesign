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
//
// The floors (version 6 story 2.6, part 2; E06-REQ-10 to 26). The page opens with one floor, and reads another when it is
// chosen, or when a window or "Put back" needs it. Readings of floors and checks are one line: one request out, never a
// check and a floor together. So no news can come while a floor is read, the number to ask from is never later than the
// one a floor was read at, and nothing has to be kept for a floor. The order of the line: the floor chosen last; then a
// check that is due; then the other floors that are wanted. The queue's own look for a lost save is outside the line, as
// it decides only about items on floors that are loaded.
//
// | State of a floor | chosen, or needed | its turn     | its answer, whole          | its answer without the floor | no answer        | an answer it cannot use  | another floor chosen          | hidden             | barred             | news of an item on it | of its deletion |
// | ---------------- | ----------------- | ------------ | -------------------------- | ---------------------------- | ---------------- | ------------------------ | ----------------------------- | ------------------ | ------------------ | --------------------- | --------------- |
// | not loaded       | wanted            |              | a late one: nothing        | nothing                      | nothing          | nothing                  | stays                         | stays              | stays              | dropped; no device    | goes from the   |
// |                  |                   |              |                            |                              |                  |                          |                               |                    |                    | count for a device    | list            |
// | wanted           | stays; the last   | being read   | a late one: nothing        | nothing                      | nothing          | nothing                  | not loaded, unless it is      | waits              | waits              | dropped               | the wish ends   |
// |                  | choice first      |              |                            |                              |                  |                          | needed                        |                    |                    |                       |                 |
// | being read       | stays             |              | taken in: loaded; then a   | held for the first wait, and | wanted, after    | wanted, after the same   | abandoned, then as wanted     | goes on, and is    | abandoned: wanted, | no check is out       |                 |
// |                  |                   |              | check at once if it was    | a check at once; the fourth  | the waits of a   | waits; after four, not   |                               | taken              | asked anew         |                       |                 |
// |                  |                   |              | chosen, or none is wanted  | such answer ends it          | check            | loaded and said so       |                               |                    | afterwards         |                       |                 |
// | loaded           | nothing           |              |                            |                              |                  |                          | stays                         | stays              | stays              | judged (intake.js)    | the wish ends   |
//
// "Taken in" is `takeFloor`, which has the page show the floor in the same step. Who the answer says the person is counts
// as a check's answer does: another account, an ended session or a deactivation has the session read, and nothing else of
// the answer is taken; another role is taken; "no such project" leaves the page as it is, view only, and ends every wish
// for a floor, which then cannot be opened. A floor pressed again starts anew. A floor that a check told to be deleted
// (`gone`; version 6 story 2.6, part 3) is wished for no more: a reading of it that is out is abandoned, and whoever
// needed it hears of it as of one that is there, as there is nothing of it to wait for. A wish that ends, as when its window is
// closed, abandons the reading that served it alone. The time limits of a floor's reading are the reading's own
// (`readProject`), and a floor without an answer holds back the floors, not the checks. "No answer" of a floor is also a
// reply that began and whose body stalled or broke off (`isCutOff`): neither is an answer that the page cannot use.
//
// The page is not connected while the last check got no answer, and also while a floor's reading got none and a floor is
// still wanted: checks that are answered meanwhile do not unsay it, or the line would come and go with each. It ends with
// any answer to a floor's reading, or with the last wish, of which `onWaitEnded` hears, as no check brings it.
//
// Whoever asks for floors hears once for each, loaded or not: `choose(id, onFailed)` and `need(ids, listener)`.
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
 * check or a reading without an answer, and `onAnswer` of each that had one, a check's as its reply begins; `onWaitEnded`
 * of floors that are wanted no more while their last reading had no answer. `later(run, ms)` is the clock.
 */
export function createNewsChecks({ accountId, since, ask, take, readSession, askFloor, takeFloor, onStatus = () => {}, onNoAnswer = () => {}, onAnswer = () => {}, onWaitEnded = () => {}, later = (run, ms) => setTimeout(run, ms), now = () => Date.now() }) {
  let number = since;
  /** The operations of the parts read of a long answer whose last part has not been taken in. */
  let parts = [];
  let [started, left, hidden, barred, isReading, isUnheard] = [false, false, false, false, false, false];
  /** Whether the last reading of a floor got no answer. A check's answer leaves it; `unheard`, the waits, is counted apart. */
  let isFloorUnheard = false;
  /**
   * The request that is out, `{ controller, isAsked }`, `isAsked` when one was asked for meanwhile, and `floor` for a
   * reading of a floor; or null.
   */
  let out = null;
  let [tries, unusable] = [0, 0];
  let status = { isGone: false, cannotLoad: null };
  const wait = createWait(later, 'news'), limit = createWait(later, 'news-limit');
  const isSilent = () => hidden || barred;
  /** Whether a check is to be sent as soon as the line is free: else the wait for the next one is running, or one is out. */
  let isDue = false;
  /** The floor chosen last and not loaded yet, `{ id, onFailed }`, or null. */
  let chosen = null;
  /** What windows and "Put back" need, `{ ids, listener }` each, the first asked for first. */
  const needs = new Set();
  /** How many answers in a row that cannot be used each floor has had. */
  const unusableOf = new Map();
  /** While the page is given a floor, or is told that none can be: what it then asks for or ends is acted on after. */
  let isTaking = false;
  /** Whether the floors wait, after a reading that brought none. */
  let isHeld = false;
  /** How many readings of floors in a row got no answer, apart from the checks', which go on between. */
  let unheard = 0;
  const floorWait = createWait(later, 'floor');
  const isNeeded = id => [...needs].some(need => need.ids.has(id));
  const neededNext = () => { for (const need of needs) for (const id of need.ids) return id; return undefined; };
  const isWanted = () => Boolean(chosen) || neededNext() !== undefined;

  function say(next) {
    if (next.isGone === status.isGone && next.cannotLoad === status.cannotLoad) return;
    status = next;
    onStatus(status);
  }

  /** Sends what is next in the line, if it is free: the floor chosen last, a check that is due, another floor wanted. */
  function next() {
    if (!started || left || out || isReading || isTaking || isSilent()) return;
    if (chosen && !isHeld) readFloor(chosen.id);
    else if (isDue) check();
    else if (!isHeld && neededNext() !== undefined) readFloor(neededNext());
  }

  /** A check is wanted now: sent as soon as the line allows. */
  function checkNow() {
    isDue = true;
    next();
  }

  function check() {
    wait.drop();
    isDue = false;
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
    if (!left && !isSilent()) wait.after(ms, checkNow);
  }

  function holdFloors(ms) {
    isHeld = true;
    floorWait.after(ms, () => { isHeld = false; next(); });
  }

  /** Floors may be read at once again: a press, or the page is back. */
  function letFloorsGo() {
    isHeld = false;
    unheard = 0;
    floorWait.drop();
  }

  function abandon() {
    out?.controller.abort();
    out = null;
    limit.drop();
  }

  /** Abandons a reading of a floor that nothing asks for any more. */
  function dropUnwanted() {
    if (out?.floor && out.floor !== chosen?.id && !isNeeded(out.floor)) abandon();
  }

  /** No floor is wanted any more: a reading without an answer is waited for by nobody. */
  function endFloorWait() {
    if (!isFloorUnheard || isWanted()) return;
    isFloorUnheard = false;
    onWaitEnded();
  }

  /** Each who asked for the floor `id` hears whether it is loaded, and their wish for it ends. */
  function endWish(id, isRead) {
    const asked = chosen?.id === id ? chosen : null;
    if (asked) chosen = null;
    const told = [];
    for (const need of needs) {
      if (!need.ids.delete(id)) continue;
      told.push(need);
      if (!need.ids.size) needs.delete(need);
    }
    if (!isRead) asked?.onFailed?.(id);
    for (const need of told) need.listener(id, isRead);
  }

  function readFloor(id) {
    const mine = { controller: new AbortController(), isAsked: false, floor: id };
    out = mine;
    Promise.resolve(askFloor(id, mine.controller.signal)).then((outcome) => endFloor(mine, outcome), () => endFloor(mine, { kind: 'failed' }));
  }

  /** Whether a reading of a floor answers for another account than the page's. */
  function isFloorAnothers(outcome) {
    if (outcome.otherAccount) return true;
    if (outcome.kind === 'found') return outcome.project.accountId !== accountId;
    if (outcome.kind === 'notFound') return outcome.accountId !== undefined && outcome.accountId !== accountId;
    return Boolean(outcome.deactivated) && outcome.accountId !== accountId;
  }

  /** `outcome` is a reading's, as `readProjectFor` answers one. */
  function endFloor(mine, outcome) {
    if (out !== mine) return;
    out = null;
    mine.controller.abort();
    const id = mine.floor;
    const isNone = outcome.kind === 'failed' && Boolean(outcome.noAnswer || outcome.isCutOff);
    isFloorUnheard = isNone;
    if (!isNone) {
      isUnheard = false;
      onAnswer();
    }
    const session = isFloorAnothers(outcome) ? { kind: 'otherAccount' }
      : outcome.kind === 'signedOut' ? { ...outcome, kind: outcome.deactivated ? 'deactivated' : 'signedOut' } : null;
    if (session) {
      // Asked anew once the session is read, and never again at once: the two would go on for ever.
      holdFloors(CHECK_EVERY_MS);
      if (session.kind === 'deactivated') take(session);
      read(session);
      return;
    }
    if (isNone) {
      onNoAnswer();
      // One asked for meanwhile (the page is back) is sent at once.
      if (!mine.isAsked) holdFloors(waitAfter(unheard++));
    } else if (outcome.kind === 'notFound') {
      say({ isGone: true, cannotLoad: null });
      take({ kind: 'notFound' });
      // One who ends their need as they hear would else have another's floor read, which nobody can open now.
      isTaking = true;
      for (const wished of [chosen?.id, ...[...needs].flatMap(need => [...need.ids])]) if (wished) endWish(wished, false);
      isTaking = false;
      isDue = true;
    } else if (outcome.setupRequired) {
      holdFloors(CHECK_EVERY_MS);
    } else {
      let isTaken = false;
      const content = outcome.kind === 'found' ? outcome.project.floor : null;
      // An answer of another floor is never taken for this one (E06-REQ-07; INV-2).
      if (content && content.floorId === id) {
        isTaking = true;
        try { isTaken = takeFloor(id, content.items, outcome.project.role) !== false; } catch { isTaken = false; }
        isTaking = false;
      }
      if (isTaken) {
        unheard = 0;
        unusableOf.delete(id);
        const wasChosen = chosen?.id === id;
        endWish(id, true);
        // At once for a floor that was chosen, and after the last of those needed.
        if (wasChosen || !isWanted()) { wait.drop(); isDue = true; }
      } else {
        const count = (unusableOf.get(id) ?? 0) + 1;
        unusableOf.set(id, count);
        // A floor that is not there: a check at once tells of its deletion.
        if (outcome.kind === 'found' && !content) { wait.drop(); isDue = true; }
        if (count >= UNUSABLE_MAX) {
          unusableOf.delete(id);
          endWish(id, false);
        } else holdFloors(waitAfter(count - 1));
      }
    }
    next();
  }

  /** One was asked for while the session was being read. */
  let readAgain = false;

  function read(outcome) {
    isReading = true;
    const done = () => {
      isReading = false;
      const isAsked = readAgain;
      readAgain = false;
      if (isAsked) checkNow();
      else {
        rest(CHECK_EVERY_MS);
        next();
      }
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
      if (kind === 'noAnswer' && mine.isAsked && !isSilent()) checkNow();
      else {
        rest(waitAfter(tries++));
        // The floors do not wait for the checks' next turn.
        next();
      }
      return;
    }
    tries = 0;
    if (kind === 'news') {
      if (isTaken) [number, parts] = [outcome.sequence, isMore ? operations : []];
      say({ isGone: false, cannotLoad: null });
      if (isMore && isTaken) checkNow();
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
    // What is wanted of the floors goes on, as does a part that follows.
    next();
  }

  return {
    /** The first check is made a wait after this: the project was just read. */
    start() {
      if (started || left) return;
      started = true;
      rest(CHECK_EVERY_MS);
      next();
    },
    /**
     * The person chose the floor `id`, which is not loaded, or with null one that is: the choice before it ends.
     * `onFailed(id)` hears of a floor that cannot be loaded.
     */
    choose(id, onFailed) {
      if (left) return;
      chosen = id === null ? null : { id, onFailed };
      if (id !== null) {
        unusableOf.delete(id);
        letFloorsGo();
        // A choice takes the place of what is under way; a check given up so is asked again after it.
        if (out && out.floor !== id) {
          if (!out.floor) isDue = true;
          abandon();
        }
      } else {
        dropUnwanted();
        endFloorWait();
      }
      next();
    },
    /**
     * A window or "Put back" needs the floors `ids`, none of them loaded. `listener(id, isRead)` hears of each. Answers
     * what ends the need.
     */
    need(ids, listener) {
      if (left) return () => {};
      const need = { ids: new Set(ids), listener };
      if (!need.ids.size) return () => {};
      for (const id of need.ids) unusableOf.delete(id);
      needs.add(need);
      letFloorsGo();
      next();
      return () => {
        if (!needs.delete(need)) return;
        dropUnwanted();
        endFloorWait();
        next();
      };
    },
    /**
     * The floors `ids` were deleted (version 6 story 2.6, E06-REQ-48): every wish for them ends. Who chose one says it
     * by what they heard of the deletion, and one who needs it has nothing of it to wait for.
     */
    gone(ids) {
      if (left) return;
      for (const id of ids) {
        unusableOf.delete(id);
        endWish(id, true);
      }
      dropUnwanted();
      endFloorWait();
      next();
    },
    /** The page was shown or focused again, or has its network back (`isOnline`): one at once. */
    back({ isOnline = false } = {}) {
      if (left || isSilent()) return;
      tries = 0;
      // A reading of a floor may have died with the connection under it, as a check's body may.
      if (isOnline && (out?.isReplied || out?.floor)) abandon();
      letFloorsGo();
      if (out) out.isAsked = true;
      if (out?.floor) isDue = true;
      else if (isReading) readAgain = true;
      else if (!out) checkNow();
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
      letFloorsGo();
      if (out) out.isAsked = true;
      if (out?.floor) isDue = true;
      else if (!out) checkNow();
    },
    /** The page has heard something that the answer on its way may not know: it is asked anew. */
    again() {
      if (!out) return;
      // A floor's reading says the role too: it is asked anew, after a check.
      abandon();
      checkNow();
    },
    /** Whether the last check got no answer, or a floor that is still wanted had none. */
    isUnanswered: () => !left && (isUnheard || (isFloorUnheard && isWanted())),
    stop() {
      left = true;
      wait.drop();
      floorWait.drop();
      abandon();
    },
  };
}
