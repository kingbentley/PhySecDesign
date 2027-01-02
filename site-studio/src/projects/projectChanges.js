// Sending a shared project's changes (story 2.2; AD-5): each is one operation sent to the project's change route, with
// an identifier made here and dated by the server's clock. What is sent, and when, is the queue's
// (../sync/saveQueue.js), which is given its requests and outcomes here; the names of buildings and floors are among its
// items (version 6 story 2.3, story 8). Here too are the rules for a name as their forms check it.
//
// No message repeats what was typed. The names' rules are the server's own (shared/projectItems.ts).
import { BUILDINGS_MAX, FLOORS_MAX, changedItems, cleanItemName, ITEM_NAME_MAX, itemNameField, itemNameKey } from '../../shared/projectItems.ts';
import { operationIdAge } from '../../shared/accessTokens.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, postJson } from '../admin/postJson.js';
import { joinSessionRead } from '../admin/setupState.js';
import { randomUuid } from '../projectModel.js';
import { noteNoAnswer } from '../sync/connection.js';
import { ITEM_KINDS, everyItemIn } from '../sync/itemKinds.js';
import { createSaveQueue } from '../sync/saveQueue.js';
import { createPlaceDeletion } from '../placeDeletion.js';
import { stopReason } from '../sync/unsavedReasons.js';
import { createWait, waitAfter } from '../sync/waits.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { readFloors, readProject, readProjectFor } from './projectsClient.js';
import { FIRST_FLOOR_NAME } from './sharedProject.js';

export const CHANGE_URL = '/api/v1/project/change';
/** How long a save may take before it counts as no answer. */
export const CHANGE_TIMEOUT_MS = 15000;
/** How far the computer's two clocks may drift apart before the server's is asked for again. */
const CLOCK_DRIFT_MS = 60000;

export const NOT_SAVED = 'not saved:';
export const CHANGE_MESSAGES = {
  empty: 'Enter a name to continue.',
  tooLong: 'Use 80 characters or fewer.',
  hidden: 'Remove the hidden characters from this name.',
  buildingTaken: 'A building already uses this name.',
  floorTaken: 'A floor in this building already uses this name.',
};

const AGAIN = { updating: 'updating', data_newer_than_build: 'data', update_not_completed: 'data' };
/** What a form says of a name that the page has shown only since the form was opened; a second Save replaces it. */
export const CHANGED_SINCE_OPENED = 'someone else changed this.';
const HIDDEN_CHARACTERS = /[\p{Cc}\p{Cs}]/gu;

/** Why a cleaned name is refused, or ''. */
function nameProblem(name) {
  if (itemNameField.safeParse(name).success) return '';
  if ([...name].length > ITEM_NAME_MAX) return CHANGE_MESSAGES.tooLong;
  // What is left without them says which is wrong: something in the name, or that there is nothing to see in it.
  return itemNameField.safeParse(name.replace(HIDDEN_CHARACTERS, '')).success ? CHANGE_MESSAGES.hidden : CHANGE_MESSAGES.empty;
}

const STILL_SAVED = {
  building: 'another building is still saved under this name. Use it once that building’s new name is saved.',
  floor: 'another floor in this building is still saved under this name. Use it once that floor’s new name is saved.',
};

/**
 * Why the form of a building or a floor refuses `draft` (E03-REQ-43), or ''. `editor` is `{ kind, id, buildingId, opened }`:
 * `kind` 'building' or 'floor', `id` undefined for a new one, `buildingId` a floor's, and `opened` the name that the page
 * showed as the form was opened. `mayHold(item, id)` answers what the store holds of an item, or may come to (saveQueue.js).
 */
function formProblem({ kind, id, buildingId, opened }, draft, { buildings, floors }, mayHold) {
  const name = cleanItemName(draft);
  const problem = nameProblem(name);
  if (problem) return problem;
  const list = kind === 'building' ? buildings : floors.filter((floor) => floor.buildingId === buildingId);
  const now = id && list.find((one) => one.id === id)?.name;
  const same = (other) => typeof other === 'string' && itemNameKey(other) === itemNameKey(name);
  // In other letters it is another spelling, which would be written over theirs.
  if (id && now !== opened && now !== name) return CHANGED_SINCE_OPENED;
  const others = list.filter((one) => one.id !== id);
  if (others.some((one) => same(one.name))) return kind === 'building' ? CHANGE_MESSAGES.buildingTaken : CHANGE_MESSAGES.floorTaken;
  if (others.some((one) => mayHold(kind, one.id).some((values) => same(values.name)))) return STILL_SAVED[kind];
  const isFull = !id && (floors.length >= FLOORS_MAX || (kind === 'building' && buildings.length >= BUILDINGS_MAX));
  return isFull ? `a project holds at most ${BUILDINGS_MAX} buildings and ${FLOORS_MAX} floors.` : '';
}

/** The form's rules for a name in a shared project, as FloorManager.jsx takes them: the server's. */
export const SHARED_NAME_RULES = {
  clean: cleanItemName,
  refused: (reason) => `${NOT_SAVED} ${reason}`,
  form: formProblem,
  changed: CHANGED_SINCE_OPENED,
};

/**
 * What a change's reply means:
 * - `{ kind: 'saved', items }`.
 * - `{ kind: 'refused', code, reason }`, with `field` when the server named one, `standing` for what keeps a floor or a
 *   building from being deleted, `signedOut: true` for a session that ended,
 *   `notEditor: true` for a person who may no longer edit, `settled: true` when the project's store refused, so that an
 *   earlier sending of the same request was not saved, and `expired: true` when its identifier's time is out of bounds,
 *   which says nothing of an earlier one.
 * - `{ kind: 'unanswered' }` for anything after which it may have been saved: no answer, a 5xx, or a reply that is
 *   not the declared one, with the server's `reason` where it gave one. It has `noAnswer: true` when there was no answer at all, `again` when the server asks for the same request again: 'updating' while it updates, 'data'
 *   while it cannot open the project's data (standing rule 11). That does not say that nothing was saved. It has
 *   `isUnreadable: true` for a whole reply, not a 5xx, that this build cannot read: sending again may bring the same.
 */
export function changeOutcome(reply, accountId) {
  const unanswered = { kind: 'unanswered' };
  if (reply === NO_ANSWER) return { ...unanswered, noAnswer: true };
  const unreadable = reply.bodyUnreadable ? unanswered : { ...unanswered, isUnreadable: true };
  if (reply.status >= 200 && reply.status < 300) {
    const parsed = changedItems.safeParse(reply.body);
    return parsed.success ? { kind: 'saved', items: parsed.data } : unreadable;
  }
  const code = reply.body?.error?.code;
  const known = typeof code === 'string' && Object.hasOwn(REFUSALS, code) ? REFUSALS[code].message : null;
  if (known === null || code === 'internal_error') return reply.status >= 500 ? unanswered : unreadable;
  // Also an update's refusal, and one for the data's format: the server sends a change with an identifier twice by itself,
  // and one whose first sending was cut off may have been saved though the second is refused so (server/objects/call.ts).
  if (reply.status >= 500) return { kind: 'unanswered', reason: known, ...(Object.hasOwn(AGAIN, code) ? { again: AGAIN[code] } : {}) };
  const expired = code === 'operation_expired' || code === 'operation_from_future';
  const settled = !expired && /^(item|operation)_|^invalid_input$/.test(code);
  // A deactivation's refusal names its account: another's says nothing of the page's (E04-REQ-08).
  const named = reply.body.error.accountId;
  if (code === 'access_changed' && typeof named === 'string' && accountId !== undefined && named !== accountId) {
    return { kind: 'refused', code: 'account_changed', reason: REFUSALS.account_changed.message };
  }
  // The gate's answer to a Viewer, and to a person who is no member any more.
  if (code === 'access_changed') return { kind: 'refused', code, reason: known, notEditor: true };
  // The server's own words name which limit was met.
  const reason = code === 'item_limit' && typeof reply.body.error.message === 'string' ? reply.body.error.message : known;
  const { field } = reply.body.error;
  const { standing } = reply.body.error;
  return { kind: 'refused', code, settled, expired, reason, ...(typeof field === 'string' ? { field } : {}), ...(standing ? { standing } : {}), ...(code === 'not_signed_in' ? { signedOut: true } : {}) };
}

/**
 * The server's clock, from its time at a reading. The computer's own clock may be wrong, or be set while the page is
 * open, and the page's running time may stop while the computer sleeps: `now()` answers null when the two disagree,
 * and `set` takes a new reading.
 */
export function serverClock(serverTime, { date = () => Date.now(), elapsed = () => performance.now() } = {}) {
  let start;
  const set = (time) => { start = { server: Date.parse(time), date: date(), elapsed: elapsed() }; };
  const running = () => elapsed() - start.elapsed;
  set(serverTime);
  return {
    set,
    now: () => (Math.abs(date() - start.date - running()) > CLOCK_DRIFT_MS ? null : start.server + running()),
    /** The best there is when the server cannot be asked. */
    guess: () => start.server + Math.max(running(), date() - start.date),
  };
}

/** An operation's identifier: the second it was made, by the server's clock, and a random part (shared/accessTokens.ts). */
export const operationIdFor = (time, random = randomUuid()) => `${new Date(time).toISOString().slice(0, 19)}Z.${random}`;

/** Sends a change. A reply whose body did not arrive in time is an answer all the same, one that cannot be read. */
export async function sendChange(body, { fetcher = fetch, timeoutMs = CHANGE_TIMEOUT_MS, loadHeaders } = {}) {
  let answered = null;
  const reply = await postJson(fetcher, CHANGE_URL, JSON.stringify(body), { timeoutMs, loadHeaders, onResponse: ({ status }) => { answered = { status, body: null, bodyUnreadable: true }; } });
  return reply === NO_ANSWER && answered ? answered : reply;
}

// The queue has one shape for every item. A building's or a floor's is put into it, and taken out of it, here alone: the
// route answers them beside the other items, adds one without `values`, and changes one by `rename`.

/** `answer`, a reading's or a change's, with its buildings and floors among its items. */
function asItems({ buildings = [], floors = [], items = [] }) {
  const named = (item, { id, version, name, buildingId }, floorId) => ({ item, id, version, floorId, values: { name, buildingId } });
  return [
    ...buildings.map(building => named('building', building, floors.find(floor => floor.buildingId === building.id)?.id)),
    ...floors.map(floor => named('floor', floor, floor.id)),
    ...items,
  ];
}

/** A change of the queue's as the route takes it. A new building's first floor has the identifier that the queue has as its floor. */
function asRouteChange(change) {
  const { action, item, id, floorId, version, values } = change;
  if (!ITEM_KINDS[item].isName) return change;
  if (action === 'change') return { action: 'rename', item, id, version, name: values.name };
  const { name, buildingId } = values;
  // A deleted floor that is added again in a new building keeps its name (version 6 story 2.6, part 5): `brought`.
  return item === 'floor' ? { action, item, id, buildingId, name } : { action, item, id, name, floor: { id: floorId, name: change.brought?.name ?? FIRST_FLOOR_NAME } };
}

/**
 * The maker of a change whose maker the server withholds (version 6 story 2.27, E27-REQ-09), so that the news is told as
 * any other: the page knows that it was not this person, and needs no more.
 */
const WITHHELD = { accountId: null, name: 'someone else', tokenName: null };

/**
 * The queue that saves the project's items (../sync/saveQueue.js), for the project `contents` and the account the
 * page shows. `onSignedOut` hears of an ended session when a refusal stops the queue, and `onRole` of the person's role
 * each time the project is read again, null when a save is refused because they may no longer edit.
 * `onSignedOut` may resolve to another line than the reason it was given when the same person turns out to be signed in
 * still (`readAfterRefusal` in main.jsx): the queue then goes on by itself, at once the first time, and after a while when it
 * is refused again before anything was saved, or when the session could not be read.
 * After `two_step_setup_required` the queue reads the session itself (`session`, `readSession`), with the same waits,
 * and goes on once the page's account is signed in and owes no set-up. A reading that finds nobody signed in is told to
 * `onSignedOut`, and one that finds set-up owed to `onSetupOwed` (E03-REQ-10).
 * A save or a reading answered `account_changed` is told to `onSignedOut` too, which has the page read its session and go
 * for another account (version 6 story 2.3, E03-REQ-24); one that finds the page's account after all has the queue go on
 * by itself. When that reading could not be made, the queue waits for one as above, and tells the page of another account.
 * `onNoAnswer` hears of a save or a reading that got no answer.
 * `onStates` hears how the items not saved stand, `onWaiting` of the news that waits, `onPutBack` which are to be shown again, `onTakeIn` which as the store
 * has them, `onFloor` a floor that is taken in, `onDeviceNews` the floors not loaded that there was news of a device on,
 * `onPlaces` the buildings and floors that were deleted, as `isPlaceInUse` lets them go,
 * and `onNumbered` the labels the store named, as `createSaveQueue` has it; so are `onFailed`, `isInUse` and
 * `later`, its clock.
 */
export function createItemQueue({ contents, accountId, onSignedOut, onRole, onStates, onWaiting, onPutBack, onTakeIn, onFloor, onDeviceNews, onPlaces, isPlaceInUse, onFailed, drawNow, onNumbered, isInUse, mayEdit, roleMark = () => 0, later = (run, ms) => setTimeout(run, ms), ask = sendChange, look = (floors, isWanted) => readFloors((floor) => readProjectFor(contents.id, accountId, { floor }), { floors, isWanted }), lookAtClock = () => readProject(contents.id, { floor: randomUuid() }), session = () => joinSessionRead(), clock = serverClock(contents.serverTime), onNoAnswer = noteNoAnswer, onSetupOwed = () => noteTwoStepSetupRequired({ error: { code: 'two_step_setup_required' } }) }) {
  async function serverTime() {
    if (clock.now() === null) {
      // The time is the server's, whoever is signed in. The floor asked for is in no project, so no content comes with it.
      const read = await lookAtClock();
      if (read.kind === 'found') clock.set(read.project.serverTime);
    }
    return clock.now() ?? clock.guess();
  }
  /** How often the queue went on by itself after `not_signed_in` since something was saved, for how long it waits. */
  let wentOn = 0;
  /** Whether it has gone on at once since then, which it does once. */
  let wentAtOnce = false;
  /** How often it waited for the session after another refusal of the session since something was saved. */
  let waited = 0;
  /** The wait for the session that counts, so that a later refusal's takes an earlier one's place; and whether the queue is open. */
  let [turn, isOpen] = [0, false];
  const [sessionWait, renewedWait] = [createWait(later), createWait(later)];
  /** Whether the last reading of the session got no answer. */
  let sessionUnheard = false;
  /** Whether a refusal said that the person may not edit, and whether a reading then said once that they may. */
  let [roleLost, roleBack] = [false, false];

  /** Whether a request of the queue's without an answer is made again: not of a queue left, or of a person who may no longer edit. */
  const repeats = () => isOpen && mayEdit?.() !== false && !queue.isStopped('access');

  /** Reads the floors `floors` for the queue (`look` of `createSaveQueue`), and tells the page the person's role in it. */
  async function lookFor(floors) {
    const sentAt = roleMark();
    // A queue closed meanwhile reads no further floor: the page is left, or the session may be another account's.
    const read = await look(floors, () => isOpen);
    // The page has heard the role since this was sent: what the reading says of it is not taken.
    const isOvertaken = roleMark() !== sentAt;
    if (read.kind === 'found') {
      const { role, serverTime: time } = read.project;
      const found = { items: asItems(read.project), floors: read.project.floorsRead };
      clock.set(time);
      if (isOvertaken) return mayEdit?.() !== false ? found : { ...found, isBarred: true };
      if (role !== 'editor') { onRole?.(role); return { ...found, isBarred: true }; }
      if (!roleLost && mayEdit?.() !== false) return found;
      // Refused, and yet an Editor: given back meanwhile. Believed once, or the two could go on for ever.
      if (roleBack) return { ...found, isBarred: true };
      [roleLost, roleBack] = [false, true];
      onRole?.(role);
      return { ...found, isBack: true };
    }
    if (read.kind === 'notFound') {
      if (isOvertaken) return {};
      onRole?.(null);
      return { isGone: true };
    }
    if (read.kind === 'signedOut') return { refusal: { kind: 'refused', code: 'not_signed_in', signedOut: true, reason: read.message } };
    if (read.setupRequired) return { refusal: { kind: 'refused', code: 'two_step_setup_required', reason: REFUSALS.two_step_setup_required.message } };
    if (read.otherAccount) return { refusal: { kind: 'refused', code: 'account_changed', reason: REFUSALS.account_changed.message } };
    if (!read.noAnswer) return {};
    if (repeats()) onNoAnswer();
    return { noAnswer: true };
  }

  const queue = createSaveQueue({
    items: asItems(contents),
    // The floors whose content the opening did not read; every floor is loaded where the reading does not say.
    unloaded: contents.floorsRead ? contents.floors.filter((floor) => !contents.floorsRead.has(floor.id)).map((floor) => floor.id) : [],
    onFloor,
    onDeviceNews,
    onPlaces,
    isPlaceInUse,
    itemsOf: everyItemIn,
    mayEdit,
    onStates,
    onWaiting,
    onPutBack,
    onTakeIn,
    onFailed,
    drawNow,
    onNumbered,
    isInUse,
    later,
    look: lookFor,
    isTooOld: ({ operationId }) => operationIdAge(operationId, clock.now() ?? clock.guess()) === 'operation_expired',
    requestFor: async (change) => ({ projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [asRouteChange(change)] }),
    send: async (request) => {
      const outcome = changeOutcome(await ask(request), accountId);
      if (outcome.kind === 'saved') {
        outcome.items = { ...outcome.items, items: asItems(outcome.items) };
        [wentOn, waited, wentAtOnce, roleBack] = [0, 0, false, false];
      }
      if (outcome.noAnswer && repeats()) onNoAnswer();
      return outcome;
    },
    async onStopped({ code, signedOut, notEditor, reason }) {
      // A project that is not there for this person any more is one they may not edit.
      if (notEditor || code === 'project_not_found') { roleLost = true; onRole?.(null); }
      // The page may hear nothing more of these: its own read may fail, or find nothing changed (story 2.2, E01-REQ-30).
      if (code === 'two_step_setup_required') { sessionUnheard = false; waitForSession(stopReason({ code })); return; }
      if (code === 'account_changed') { sessionUnheard = false; await askPage(reason, 'otherAccount'); return; }
      if (signedOut) await askPage(reason, 'signedOut');
    },
  });

  /**
   * A refusal or a reading says that the session is not the page's, the queue being stopped for `from`: the page reads the
   * session, and the queue goes on if it may.
   */
  async function askPage(reason, from) {
    const line = await onSignedOut?.(reason);
    // Null: the sign-in dialog is open, or the page is left or covered. The page says when the person is back.
    if (typeof line !== 'string') return;
    // The page could not read it. Another account's refusal is not followed by a sending until it is read.
    if (line === reason && from === 'otherAccount') { waitForSession(from); return; }
    if (line !== reason && !wentAtOnce) { [wentOn, wentAtOnce] = [1, true]; void queue.resumeFrom(from); return; }
    renewedWait.after(waitAfter(wentOn), () => void queue.resumeFrom(from));
    wentOn += 1;
  }

  /** Reads the session after a while, until it lets the queue that `reason` stopped go on, or the queue has gone on. */
  function waitForSession(reason) {
    const mine = ++turn;
    const isWanted = () => isOpen && mine === turn && queue.isStopped(reason);
    // Stopped by something else, a lost role say: there is nothing for the session to let go on.
    if (!isWanted()) return;
    sessionWait.after(waitAfter(waited++), async () => {
      if (!isWanted()) return;
      const now = await session();
      if (!isWanted()) return;
      sessionUnheard = Boolean(now.noAnswer);
      if (sessionUnheard) onNoAnswer();
      if (now.kind === 'signedOut') {
        queue.stopAs('signedOut');
        void askPage(REFUSALS.not_signed_in.message, 'signedOut').catch(() => {});
        return;
      }
      const isOwn = now.kind === 'signedIn' && now.accountId === accountId;
      if (isOwn && now.twoStepSetupRequired !== true) { void queue.resumeFrom(reason); return; }
      // Nobody can be told of: a reading that could not say leaves the line, another account's changes it.
      if (now.kind !== 'signedIn') { waitForSession(reason); return; }
      if (isOwn) {
        onSetupOwed();
        queue.stopAs('twoStep');
        waitForSession('twoStep');
        return;
      }
      // Another account's: the page is told, and goes for it.
      queue.stopAs('otherAccount');
      void askPage(REFUSALS.account_changed.message, 'otherAccount').catch(() => {});
    });
  }

  /**
   * A deletion's refusal that says something of the person: the page hears of it as of a save's. The request is ended
   * with it, and nothing waits for the session.
   */
  function heardOfPerson({ code, signedOut, notEditor, reason }) {
    if (notEditor || code === 'project_not_found') onRole?.(null);
    if (code === 'two_step_setup_required') onSetupOwed();
    if (signedOut || code === 'account_changed') Promise.resolve(onSignedOut?.(reason)).catch(() => {});
  }

  // The person's own deletion of a floor or a building (version 6 story 2.6, part 4; placeDeletion.js). It is sent by
  // itself, not through the queue: the page waits for its answer, and no deletion is ever taken back or kept.
  const deletion = createPlaceDeletion({
    later,
    isOpen: () => isOpen,
    requestFor: async ({ item, id, version }) => ({ projectId: contents.id, accountId, operationId: operationIdFor(await serverTime()), changes: [{ action: 'delete', item, id, version }] }),
    send: async (request) => {
      const outcome = changeOutcome(await ask(request), accountId);
      if (outcome.noAnswer && isOpen) onNoAnswer();
      // As a save's refusal (`run` of sync/saveQueue.js): not of a page that was left, where its role and session would be
      // changed by an answer to what is gone. A page that only stopped for another account learns of them by its next
      // request, and the outcome still ends the deletion.
      if (outcome.kind === 'refused' && isOpen) heardOfPerson(outcome);
      return outcome;
    },
  });

  return {
    ...queue,
    /** Deletes a floor or a building (`start` of placeDeletion.js). */
    deletePlace: (place, handlers) => deletion.start(place, handlers),
    /** Takes in a check's operations, as `projectNewsReply` has them (`takeNews` of saveQueue.js). */
    takeNews: operations => queue.takeNews(operations.map(({ at, by, changed, deleted }) => ({ at, by: by ?? WITHHELD, items: asItems(changed), deleted }))),
    tryNow() {
      [wentOn, waited] = [0, 0];
      sessionWait.now();
      renewedWait.now();
      deletion.tryNow();
      return queue.tryNow();
    },
    isUnanswered: () => queue.isUnanswered() || (isOpen && deletion.isUnanswered()) || (isOpen && sessionUnheard && ['twoStep', 'otherAccount'].some(reason => queue.isStopped(reason))),
    open() {
      isOpen = true;
      // One stopped when it was closed waits again.
      for (const reason of ['twoStep', 'otherAccount']) if (queue.isStopped(reason)) waitForSession(reason);
      const going = queue.open();
      // A deletion whose wait ran out while the page was closed.
      deletion.tryNow();
      return going;
    },
    close() {
      isOpen = false;
      queue.close();
    },
  };
}

/** What the workspace is given to save a shared project (App.jsx's `saving`). */
export const ITEM_SAVING = { createQueue: createItemQueue, nameRules: SHARED_NAME_RULES };
