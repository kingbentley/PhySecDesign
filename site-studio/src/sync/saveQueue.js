// The page's queue of edits to a shared project's items (story 2.2; AD-5). It is given the project each time the page's
// state changes, compares each item with what the store holds, and sends what differs. So every edit is sent, whichever
// control made it, and a control needs no code of its own for that. The names of buildings and floors are items too.
//
// - One operation is on its way at a time, in the order the items were edited, each with one item: an addition with all
//   its values, a change with the changed values alone, or a deletion.
// - An item edited while its save is on its way is sent again once that is saved, on the version the save made.
// - The version sent is only ever the one that the page's value was made on (`held`, below), never the current one a
//   refusal names nor the newest one heard of: an edit sent on that would write over what someone else did.
// - Refused because someone else changed or deleted the item: nothing more of that item is sent. The page keeps the person's
//   value.
// - Not answered, or answered that the server is updating or cannot open its data yet: that does not say whether the change
//   was made. The same request is sent again by itself until it is answered (`tryLater`). Later edits of the item wait
//   for that, its deletion too. What such a sending may still do is in one list for each item (below).
// - Where sending the same request again can say nothing, the project is read instead, and what it holds decides
//   (arrived.js): for a request that is too old, or refused because of its identifier's time; for one whose answer the page
//   cannot read each time; and, once, for every open request when the person may no longer edit. A reading that fails is
//   made again after a while too. One not made goes as a new request. A version that was read is never the base of an edit
//   made before the reading, unless this page's own change made it or the reading found the item just as the page has
//   it, which counts as saved (version 6 story 2.5, E05-REQ-03).
// - A reading made for one item may show that the store holds another that the page took it to have nothing of, as one of
//   its additions arrived late. What the store holds is then that item's, by the same rules as a reading made for it.
// - Refused by the store for another reason: the item is sent again, on the same version, as soon as its values are no
//   longer the refused ones, also when they were changed before the refusal came. One refused because a floor or the
//   project is full goes again as it is once a deletion has made room there, this page's own or one that it hears of. So
//   does one refused because its floor's items take too much room (version 6 story 2.6), after a deletion of any kind
//   there; room made by making an item shorter sends nothing again by itself.
// - An edit that names an item whose addition is not saved (`names` of itemKinds.js), a route's ends, a note's device or a
//   floor's building, waits for it, and holds back no other item (E01-REQ-28). It is sent once the store holds that one.
// - An addition may make a second item (`brings`), which has none of its own: it is not listed, and is held from when the
//   first is saved or found. The page then shows it as the store has it, or not at all when it is gone.
// - A kind that is never deleted (`isKept`): one of which the store has nothing, and nothing may still arrive, goes with
//   no trace when it goes from the page.
// - A floor's placement and its analysis settings are each one item under the floor's identifier, and the capacity
//   settings one under the project's, so another page may add one first. An addition of it is then someone else's change,
//   unless the store holds, at version 1, what this page sent: at a later version nothing tells the two apart
//   (E05-REQ-04).
// - A deletion that is refused, that may not be sent any more, or that was not made when the right to edit was lost, is
//   taken back: the page is given the item again
//   (`onPutBack`), and it counts as not saved until the person changes or deletes it. An item that is not in the store,
//   as its addition was refused or never sent or someone else deleted it, is gone with its deletion, and nothing is sent.
//   So is one that someone else added first, where nothing of this page's may have been saved.
// - Refused before the store looked (a session that ended, a role that changed): the queue stops until `resume` or the
//   next edit, and keeps what it holds. So it does when a request cannot be made: nothing was sent. When either came
//   while that request was being made, it tries once more for it.
// - What is not saved when the person may no longer edit is marked (version 6 story 2.3, E03-REQ-11, 12). A marked item is
//   never sent by itself, also once they may edit again: it waits for `sendAgain`, or for the person's next edit of it.
//   One whose request has no answer is looked for in the project, as before, and stays marked when it was not made.
// - Anything that fails once a request may have gone counts as no answer.
//
// The sendings without an answer. Each item has one list of them, `unanswered`:
// `{ request, action, values, version, canArrive, isSought }`, `values` being null for a deletion and `version` the one it
// was made on, null for an addition.
//
// A sending enters when it ends without an answer (`leftOpen`), one sent again being there already, or with a kept edit
// that is put back (`enter`); both list it by `list`. An addition refused because its identifier is used was itself not
// made: it enters as one that cannot arrive.
//
// It can arrive only while the item is at the version it was made on; an addition only while the store has never had the
// item. It leaves when that is over and nothing is left to say of it:
//
// - Saved, or refused as `item_changed`: the version has moved, and every change and deletion leaves.
// - Refused otherwise by the store (`settled`): the sending answered leaves, but for a name in use, which leaves the
//   version as it was, so that it may still arrive once the name is free.
// - A reading of the project (`takeReading`), and `item_not_found` to a change or a deletion: at its version a sending
//   stays as it was. With the item gone, or at another, it cannot arrive: it stays as one that may have been saved, but for
//   a deletion of an item that is there, which was not made. The next reading or answer takes it away.
// - An addition stays. It may arrive while `held` is null; after this page's own deletion it cannot, and stays all the
//   same, as the refusal of its identifier is then read as `used`.
//
// What is asked of the list, the sending on its way or open (`openSending`) counted with it:
//
// - May something still arrive, for the line of the list of unsaved edits? A change that can, or an addition while the
//   store has nothing of the item. Not a deletion.
// - May it have been saved, and so what is kept of it in an entry (`unansweredOf`)? Every sending that can arrive, and,
//   while the item is stuck as `SINCE` has it, also those that cannot (an addition only if the latest reading was for one).
// - What may the store hold (`mayHold`, `stored`)? What it held when last heard of, and the values of the additions and
//   changes that may still arrive.
// - May the item be removed (`isUnsent`)? Not while an addition of it is in the list, unless a later one was refused.
//
// What the page knows of the store (version 6 story 2.5). Each item has two records, and the difference between them is
// what someone else did:
//
// - `held`, `{ version, values }`: the version that the page's value was made on, and what the store had at it; null for
//   an item that was made on none. An edit is what differs from it, and only its version is ever sent. It changes only
//   with what the page shows: this page's own save, a value of someone else's that the page is given (`show`), or one
//   that the page is found to have already. So it stays as it is while an edit is not saved (E05-REQ-01).
// - `theirs`, `{ version, values, by, at }`: the newest version heard of from the store, where that is another than
//   `held`, and otherwise not there. `values` is null for a deletion. It is written by `heard` alone, which ignores what
//   is older (E05-REQ-02). A check says who (`by`) and when (`at`); a reading says neither, and knows no version of an
//   item that is gone; a reply tells only that an item it did not find is gone.
//
// News that waits (below) is not yet judged, and is neither.
//
// A device's label is the store's to give (story 2.2, E01-REQ-33). Every label the store answers, in a save's reply or in a
// reading, is told to the page (`onNumbered`), which shows it in place of its guess. That is no edit of the person's.
//
// Others' changes come one way, `takeNews`, a whole answer of a check in one step (version 6 story 2.4, story 2). What
// becomes of each item is intake.js's to say; here it is done. News that has to wait, for a request that is out or an
// edit begun, is kept (`newsKept`) and judged again: at each turn of `run`, at each edit, and at `judgeNews`.
// What the page is to show of it goes by `onTakeIn`, as what a reading finds does.
//
// What it takes in is on the page in the same step, before any press or key can come, so that the queue never holds
// something that the page has yet to show (version 6 story 2.4). Such a step is: what is decided, then `tell`, whose
// `onTakeIn` the page draws at once. Before it decides on news or a reading it calls `drawNow`, which has the page draw
// what it has set and not yet drawn and give it to `take`, so that an edit made just now is one the queue knows of. No
// step may be inside work of the page's own that calls here (a React render or effect), where it cannot draw: news is
// judged in a microtask.
//
// If the page fails as it is given what to show (`onTakeIn`, `onPutBack`, `onNumbered`), it may still have the value it
// had, on which a later edit would be made, or the new one. Nothing more is ever sent from this page (E05-REQ-06): no
// request, no reading, no news taken in, and nothing that goes on after another stop lifts that. Each item that was to be
// shown goes back to what the page had before, with what it was to be given as `theirs`, and is as it was to be shown
// once the page is found to have that after all. So an edit is still listed, against the version it was made on.
//
// Who changed what is told from these two places alone (story 3; E04-REQ-30 to 34): a row of an item that is not sent has
// `by` of `theirs`; `onWaiting` hears of the news that waits for an edit begun; and what `onTakeIn` hears of a check has
// its `by` and `at`. News that is not newer still says who and when of what a reading or a reply found first.
//
// An edit that was kept for the account and is put back, its item changed since, is put here as one in conflict
// (`enterConflict`; story 4, E05-REQ-36, 37). `held` means what it always does: the page shows the saved values, and
// that is the version they are of. What the kept edit was made on is apart, in `putBack`, until the conflict is over:
// `{ version, base, names, sent, isDelete }`, the version, all of it as the store had it where the entry said, the names
// of the values that the person set, its sendings without an answer, and whether it is a deletion. A comparison
// (`comparing`) and an entry that is written again (`keptOf`) read what it was made on; `notStored` its names; and
// `savedOf`, the reason of the row, `described` and a failed choice (`unshow`) that it is there or its version. Nothing
// is sent from it. Settings and a drawing's place that another added too are as one that two pages added: made on none,
// with `theirs`.
//
// A person ends a conflict by choosing (version 6 story 2.5, story 3): `choose` below, by the table of conflict.js. A
// choice is the one way a saved value of someone else's is written over, on the version whose values the person was shown.
//
// A deletion is sent only for what the person deleted. What a reading, a reply or news took off the page is not, nor is
// one that may be in the store and went from the page with its floor.
//
// A floor that is not loaded (version 6 story 2.6, part 2; `unloaded`) has no entry here and nothing on the page, and the
// queue takes the store to have nothing said of it: news of an item there is dropped (E06-REQ-20). `load` takes a floor in
// from its reading: the entries first, then the page, in one step, so that `take` meets each item as one that was there
// when the project was opened, and never sees an addition or a deletion (E06-REQ-22). A floor that the page does not know,
// as one that a check adds, is loaded. The set only gets smaller.
//
// A building or a floor that was deleted (version 6 story 2.6, part 3; the table of deletedPlaces.js). The queue learns
// it from a check's answer, once the news of the items in that answer is judged, or from a refusal that names it
// (`learnGone`). From then on nothing is sent for it: an addition there is refused, and an edit of what was there is
// another's deletion (`stopIfGone`). The queue takes one off the page only when nothing of it is unsaved and the page
// says that it neither shows it nor has anything begun there (`judgePlaces`), with what the queue knows of it. The
// person's `letGo` is the one way that unsaved work there is given up, and `addAgain` the one way that it goes on, as new
// items on a new floor (part 5; floorAgain.js). An addition on a floor that the store does not have waits for the floor.
//
// It tells the page which items are not saved, how each stands and why (`onStates`). It keeps nothing in the browser and
// shows nothing.
import { itemNameKey } from '../../shared/projectItems.ts';
import { whatBecame } from './arrived.js';
import { isAsShown } from './conflict.js';
import { judge, latestOf } from './intake.js';
import { ITEM_KINDS, isOnlyOne, itemsIn, objectOf } from './itemKinds.js';
import { CONFLICT, SAVING, UNSAVED, itemKey } from './saveState.js';
import { MAY_BE, REASONS, refusalReason, stopReason, waitingFor } from './unsavedReasons.js';
import { createWait, waitAfter } from './waits.js';
import { sameValue } from './sameValue.js';

export { waitAfter };
/** After how many answers in a row that the page cannot read it looks in the project instead of sending again. */
const UNREADABLE_MAX = 4;

/** What the store holds of an item it answered, its values read as the page's own are, so that the two compare. */
const heldOf = saved => ({ version: saved.version, values: ITEM_KINDS[saved.item].values(ITEM_KINDS[saved.item].shown(saved)) });

/** The values of the changes that may still arrive, but for the sending of the request `but`. */
const changesOf = ({ unanswered }, but) => unanswered.filter(one => one.action === 'change' && one.canArrive && one.request !== but).map(one => one.values);
/** The values of the additions that may have been made, or may be. */
const additionsOf = ({ unanswered }) => unanswered.filter(one => one.action === 'add' && one.canArrive).map(one => one.values);
const canStillArrive = ({ held }, one) => one.canArrive && (one.action !== 'add' || held === null);
/**
 * Lists a sending without an answer. The names of a change that may still arrive are tried, as the page may put one back.
 * Not with `isBehind`, of a deletion that is put back: the page does not have what that change said.
 */
function list(entry, one, { isBehind = false } = {}) {
  entry.unanswered.push(one);
  if (one.action === 'change' && one.canArrive && !isBehind) for (const name of Object.keys(one.values)) entry.tried.add(name);
}

/** The change that takes an item from what the store holds to what the page shows, or null when there is none to make. */
function changeOf({ item, id, floorId, wanted, held, unanswered }) {
  if (held === null) return wanted && { action: 'add', item, id, floorId, values: wanted };
  if (wanted === null) return { action: 'delete', item, id, version: held.version };
  // A value of a request that may still arrive is not known to be the store's, also when it is the one the page has put
  // back: it goes too, and the store's answer settles it.
  const open = new Set(changesOf({ unanswered }).flatMap(Object.keys));
  const changed = Object.entries(wanted).filter(([key, value]) => open.has(key) || !sameValue(value, held.values[key]));
  return changed.length ? { action: 'change', item, id, version: held.version, values: Object.fromEntries(changed) } : null;
}

/** Each `stuck` of an item that the store does not hold any more. */
const GONE = ['deleted', 'deletedSince', 'used'];
/** And of one whose values the page knows are not the store's any more. */
const OUTDATED = [...GONE, 'changed', 'changedSince'];
/** And of those where a sending may have been saved though the item was changed or deleted since. */
const SINCE = ['changedSince', 'deletedSince', 'used', 'deleted'];

/** The newest that the store is known to hold of the item, `{ version, values }`: what was heard of it since, or what the page's value was made on. */
const newestOf = ({ held, theirs }) => (theirs?.values ? theirs : held);

/**
 * The saved version of an item that is stopped: a newer one that was heard of, or, for a kept edit that was put back and
 * of which nothing newer was, the one that the page shows.
 */
const savedOf = ({ held, theirs, putBack }) => theirs ?? (putBack ? held : undefined) ?? undefined;

/**
 * Keeps `said`, `{ version, values, by, at }` of what the store has of an item, as `theirs` where it is newer than what is
 * known: the one place that writes it (E05-REQ-02). `values` is null for a deletion, which is the last there is of an item,
 * as its identifier is never used again. Of the version already known it adds only what was missing: who, when, and of a
 * deletion the version.
 */
function heard(entry, said) {
  const { held, theirs } = entry;
  // A check alone says who.
  if (said.by !== undefined) entry.isToldOf = true;
  const isDeletion = said.values === null;
  if (theirs && (theirs.values === null) === isDeletion && (isDeletion || theirs.version === said.version)) entry.theirs = { ...said, ...theirs };
  else if (isDeletion || (theirs ? theirs.values !== null && said.version > theirs.version : !held || said.version > held.version)) entry.theirs = said;
}

/** The page's value of the item is from now on made on `held`: what was heard of it that is no newer is not another's. */
function holdAs(entry, held) {
  entry.held = held;
  if (held && entry.theirs && entry.theirs.values !== null && entry.theirs.version <= held.version) entry.theirs = undefined;
}

/** Whether `found`, `{ version, values }` as a reading has an item, is just as the page has `entry`, and no older than what was heard of it (E05-REQ-03). Not where a deletion was taken back. */
const isAsPageHas = ({ kept, wanted, theirs }, found) => !kept && Boolean(wanted) && (!theirs || (theirs.values !== null && found.version >= theirs.version)) && sameValue(wanted, found.values);

/** What of an entry says what the page shows of the item, and on what. */
const shownState = ({ held, object, last, wanted, isGone, stuck, theirs, putBack }) => ({ held, object, last, wanted, isGone, stuck, theirs, putBack });

/** What the queue knows of an item before the page has shown it, `held` being what the store holds of it. */
const newEntry = ({ item, id, floorId }, held) => ({ item, id, floorId, object: undefined, last: undefined, wanted: null, held, refused: undefined, stuck: null, asked: null, triesBefore: 0, wasUnreadable: false, unanswered: [], kept: null, comingBack: false, sending: null, wait: null, isRestarted: false, tried: new Set(), isMarked: false, isGone: false, theirs: undefined, isToldOf: false, unshown: undefined, putBack: undefined });

/**
 * The queue for a project opened with `items`. `requestFor(change)` resolves to the request that makes a change, and
 * `send(request, change)` to its outcome, as `changeOutcome` of projects/projectChanges.js has it. Nothing is sent
 * before `open()`, after `close()` or while `mayEdit()` is false. `onStopped(outcome)` hears of a refusal that stopped it.
 *
 * `onStates(rows)` hears of every item not saved each time that list changes: `{ item, id, floorId, state }`, the item
 * edited first coming first, with `reason`, a line of unsavedReasons.js, when it is Unsaved, and `deleted`, its kind and
 * name, when the page has deleted it. An item that is not in the list is as the store holds it.
 *
 * `onPutBack(items)` hears of the items whose deletion is taken back, as `itemsIn` has them, each with `after`, the
 * identifiers of those that come after it on its floor: the page shows them again.
 *
 * `look(floors)` reads those floors of the project, by their identifiers, for the account that the page shows. It is asked
 * for the floors of the items in the list (version 6 story 2.6, E06-REQ-08), and resolves to `{ items, floors }`: all that
 * the store holds of the names of buildings and floors, of the items on no floor and of the floors in `floors`, a Set; and
 * an item of a floor that is not in `floors` is not said to be gone by not being among them. Else to
 * `{ items, floors, isBarred: true }` for a person who may only view it, `isBack: true` for one who may edit again, to `{ isGone: true }` when they have no such project any
 * more, to `{ refusal }`, an outcome as `send` has it, when the session is not theirs, and to `{}` when it could not be read.
 * `isTooOld(request)` is whether the server would refuse a request for its age. `isInUse(item)` is whether the person has
 * begun an edit of the item that the page does not show yet. `onTakeIn(items)` hears of items that the page is to show as
 * the store holds them, `{ item, id, floorId, object, before }`, in place of the object `before`, and draws them before
 * it returns. One that a check told of has `by` and `at`, and `isBack` where it is the person's own addition shown again.
 * `onWaiting(news)` hears of `{ item, id, by, at, isDeletion }`, all the news that waits for an edit begun, each
 * time that changes, and before `onTakeIn` of what stopped waiting; `drawNow()` has it draw what else it has set, and give that to `take` (the head of this file).
 *
 * `onFailed()` hears once that the page failed as it was given what to show, and that nothing more is sent from it (the
 * head of this file). `takeNews` then throws, so that a check counts as one whose answer cannot be used.
 *
 * `stored(item)` answers the values that the store holds of an item, or may come to hold by what is on its way or without
 * an answer, and null for one that it has nothing of. A route's and a note's devices go back to those when a device they
 * were pointed at is removed (E01-REQ-58). `mayHold(item)` answers every value that the store holds of an item, or may come
 * to, as far as the page knows: none of what is known to be out of date. `saved(item)` answers what it holds, where the page
 * knows that: not where it is out of date or a request for the item is open. `isHeld(item)` is whether it has the item.
 *
 * `pressed(item)` hears that the person pressed Save for the item in a form (version 6 story 2.3, E03-REQ-46): what the
 * store refused of it, or is held for having lost the right to edit, is to go, unchanged too. Nothing goes before the next
 * `take` or `resume`.
 *
 * `onNumbered(devices)` hears of the labels the store named, `{ id, type, label }` each, also of devices the page does not
 * show. A row has `marked` while its item is held for having lost the right to edit, and `again` when `sendAgain` would
 * then do something for it: send its edit, or take away the line of a deletion that was refused for access. One that is
 * not sent as another changed or deleted it has `by`, who did, once a check has said. The row of a
 * kind that `isRemovable` has `unsent` while the store has nothing of it and none of its additions may still arrive, so that
 * the page may offer to remove it (E01-REQ-36), and `isUnsent(item)` answers the same as it stands now. The row of a kind
 * with a `place` has `saved`, the name that the store held when last heard of, which says which item it is.
 *
 * `unsaved(item)` answers what of an item in the list the store does not have as the page has it (E03-REQ-16):
 * `{ isDeleted: true }` for a deletion, else `{ values, page, deletionNotSaved }`, `values` being those values, all of them
 * for an item that the store is not known to hold, and `page` all that the page has. It answers null for one not listed.
 *
 * `itemsOf(project)` answers what of the page's project the store saves, as `itemsIn` does.
 *
 * `later(run, ms)` is the clock.
 */
export function createSaveQueue({ items, unloaded = [], onFloor, onDeviceNews, onPlaces, isPlaceInUse = () => false, requestFor, send, look = async () => ({}), isTooOld = () => false, isInUse = () => false, mayEdit = () => true, onStopped, onFailed, onStates, onWaiting, onPutBack, onTakeIn, later = (run, ms) => setTimeout(run, ms), onNumbered, itemsOf = itemsIn, drawNow = () => {} }) {
  /**
   * Each item by its key:
   * - `object` as the page last had it (null once it is gone, undefined before it was seen), and `last`, the one before it
   *   was gone;
   * - `wanted`, its values there (null for a deletion); `held`, the version that they were made on (null for none), and
   *   `theirs`, a newer one that was heard of (the head of this file);
   * - `refused`, `{ values, reason, isFull, isTooBig, isNameTaken }` the store refused, `isFull` when it was for how many
   *   there are already, `isTooBig` for how much room the floor's items take, `isNameTaken` for a name that another has;
   * - `stuck`, why nothing more of it is sent, one of the names in `REASONS`: 'changed' or 'deleted' by someone else, or
   *   'changedSince', 'deletedSince' or 'used' as a reading found it; or with the answer still open 'unanswered', 'updating'
   *   or 'data'. `asked` is then the request that is open, which may have been made whatever the answer was:
   *   `{ request, change, sent, tries }`, `tries` being how often it was tried again, with `unreadable`, how many answers in a
   *   row could not be read, `byLooking` when the project is read in place of sending it, `isUsed` when the store said that
   *   the identifier of the item is used, `isUnread` when the project could not be read for it, `noAnswer` when the last try
   *   got no answer at all, and `looked` once it was looked for while the person may not edit: 'failed', or
   *   'gone' when they have no such project;
   * - `wait`, the wait before its next try (waits.js), and `isRestarted`, that the waits began again since a reading;
   * - `triesBefore`, how often it was tried before a reading had it sent as a new request, and 0 once the store answered, and
   *   `wasUnreadable`, whether that was for want of an answer the page can read;
   * - `unanswered`, its sendings without an answer (the head of this file);
   * - `kept`, `{ why, line }` why its deletion was taken back, `why` one of the names in `REASONS` and `line` what the
   *   server said where it refused it; and `comingBack` until the page shows it again;
   * - `tried`, the names of the values of each change sent since the store last saved the item: the page may have put
   *   one back, and the store is not known to have it so;
   * - `isMarked`, it was not saved when the person lost the right to edit;
   * - `isGone`, the store has deleted it: an identifier is never used again;
   * - `isToldOf`, a check has told of the item since the page last showed or saved it as the store had it;
   * - `putBack`, what a kept edit that was put back as a conflict was made on (the head of this file);
   * - `unshown`, what it is to be once the page is found to have what it failed to show (E05-REQ-06).
   *
   * They stay in the order of their floors' lists, to which the page adds at the end.
   */
  const entries = new Map(items.map(saved => [itemKey(saved), newEntry(saved, heldOf(saved))]));
  /** The keys of the items edited since they were last sent, the first edited first. */
  let waiting = new Set();
  /** The news that waits to be judged, by key. */
  const newsKept = new Map();
  /** The keys of the items that the reading under way was made for. */
  let looking = new Set();
  /** The keys of the items whose open request is to be sent again now, and of those that are to be looked for now. */
  const due = new Set();
  const lookFor = new Set();
  /** The building or floor that a change is on or in, which the store has to have, as `{ item, id }`, or null. */
  const placeOfChange = change => {
    if (ITEM_KINDS[change.item].isName) {
      return change.action === 'add' ? (change.item === 'floor' ? { item: 'building', id: change.values.buildingId } : null) : { item: change.item, id: change.id };
    }
    return change.action === 'add' && change.floorId ? { item: 'floor', id: change.floorId } : null;
  };
  /** The floors that are not loaded. */
  const notLoaded = new Set(unloaded);
  /** The buildings and floors known to be deleted, `{ item, id, by, at }` by key; kept, as no identifier is used again. */
  const gone = new Map();
  /** The news of deleted ones that waits to be learned, after the news of the items. */
  let goneNews = [];
  /** The floors whose deletion was heard of, learned or not yet. */
  const goneFloors = new Set();
  /** The buildings and floors that the page has, as it last gave them to `take`. */
  let pagePlaces = { buildings: [], floors: [] };
  /** Those to be taken off the page, until it is told; and what it was last told of the deleted ones. */
  let removed = [];
  /**
   * The keys of all that were taken off. The page may still have one as `take` is called, before it is told: nothing of
   * it is taken up again. Kept, as no identifier is used again.
   */
  const dropped = new Set();
  let toldPlaces = '[]';
  /** What the page is to show as the store holds it (`onTakeIn`), until it is told; and, of each, the entry and what it was before. */
  let takenIn = [];
  let shownFrom = [];
  /** The page has failed to show something: nothing more is ever sent from it (E05-REQ-06). */
  let isBroken = false;
  /** The labels the store named that the page has yet to be told of. */
  let numbered = [];
  /** The keys of the items edited and not known to be saved, and the item on its way. */
  const unsettled = new Set();
  let onItsWay = null;
  let [toldRows, toldWaiting] = ['', '[]'];
  let [isOpen, running, isHolding] = [false, false, false];
  /** Why the queue stopped, one of the names in `REASONS`, or null. */
  let stopped = null;
  /** How often it was told to go on, by an edit or by `resume`. */
  let told = 0;

  function goOn() {
    stopped = null;
    told += 1;
    for (const key of unsettled) if (entries.get(key).asked) entries.get(key).asked.looked = undefined;
  }

  const number = saved => { if (saved.item === 'device') numbered.push({ id: saved.id, type: saved.values.type, label: saved.values.label }); };
  /** The sending of the item that is on its way or without an answer, sent again or looked for. */
  const openSending = entry => (entry === onItsWay ? entry.sending : entry.asked);
  /**
   * Whether the store has nothing of the item, and nothing of it may still arrive. One not met yet was never sent. A later
   * refusal says that an earlier addition will not arrive only of a kind that the page can delete again.
   */
  const isUnsent = entry => !entry || (entry.held === null && !entry.asked && entry !== onItsWay && ((Boolean(entry.refused) && !ITEM_KINDS[entry.item].isKept) || additionsOf(entry).length === 0));
  const maySend = () => !isBroken && isOpen && !stopped && mayEdit();
  /** Whether the person may no longer edit, as the page says or as a refusal did. */
  const isBarred = () => stopped === 'access' || !mayEdit();
  const isRefused = ({ refused, wanted }) => Boolean(refused) && sameValue(refused.values, wanted);
  /** The items that the values `values` of an item of the kind `item` name, as the queue has them. */
  const namedBy = (item, values) => (ITEM_KINDS[item].names?.(values) ?? []).map(id => entries.get(itemKey({ item: ITEM_KINDS[item].namesKind ?? 'device', id })));
  /**
   * The item that `change` waits for, as the store does not hold it yet, or undefined: one that it names, or, of an
   * addition on a floor, that floor (version 6 story 2.6, E06-REQ-63).
   */
  const awaited = (entry, change) => {
    if (!change || change.action === 'delete') return undefined;
    const floor = change.action === 'add' && !ITEM_KINDS[entry.item].isName && entry.floorId ? floorEntry(entry.floorId) : undefined;
    if (floor && floor.held === null) return floor;
    return namedBy(entry.item, change.values).find(named => named && named.held === null);
  };
  /** Whether `values` names an item that the page does not have. */
  const namesMissing = (item, values) => namedBy(item, values).some(named => !named?.object);
  /** The key of the item that the addition of `entry` makes besides it, or undefined. */
  const broughtBy = entry => { const second = ITEM_KINDS[entry.item].brings?.(entry); return second && itemKey(second); };
  /** Whether the item `key` is made by the addition of another, one that is not saved. */
  const isBrought = key => [...entries.values()].some(entry => entry.held === null && broughtBy(entry) === key);
  /**
   * The values that a building or a floor not known to be saved is taken to have been added with, where it turns out that
   * the store had it (`learnGone`); undefined where nothing of it was sent. Of a new building's first floor, what the
   * page has, which cannot be renamed before the floor is saved; also where the building is known to be saved by now, as
   * the news of one answer may say before the floor's deletion is learned. Else of the additions that may have been made,
   * never of what the page has now: which of several made it is not known, so one that differs from the page counts, and
   * the page's value stays unsaved. This rests on no deleted floor or building being renamed on the page (FloorManager.jsx
   * offers no form for one), which any later change has to keep.
   */
  const madeAs = entry => {
    if (!entry || entry.held !== null) return undefined;
    const key = itemKey(entry);
    if ([...entries.values()].some(other => broughtBy(other) === key)) return entry.wanted;
    const additions = additionsOf(entry);
    return additions.find(values => !sameValue(values, entry.wanted)) ?? additions[0];
  };
  /**
   * The values that the store holds of the item, or may come to hold: what is on its way or unanswered, what it held when
   * last heard of, or an addition left open, the latest first. Of these, one that names only devices that the page has:
   * someone else may have pointed the item at a device that this page does not show.
   */
  const keptValues = entry => {
    // The newest heard of, and then what the page's value was made on.
    const known = [openSending(entry)?.sent, entry.theirs?.values, entry.held?.values, ...additionsOf(entry).toReversed()].filter(Boolean);
    return known.find(values => !namesMissing(entry.item, values)) ?? known[0] ?? null;
  };

  /**
   * How an item stands: null when the page shows what the store holds, SAVING while its edit is on its way or waits its
   * turn, CONFLICT while someone else's change or deletion keeps it from being saved (version 6 story 2.5, E05-REQ-08),
   * and UNSAVED for everything else, whatever the reason, so that nothing unforeseen passes for saved. A page that failed
   * compares nothing: what it could not show may be what a comparison would have to show.
   */
  function stateOf(key, entry) {
    // First: a request sent again does not make the item look as if all were well.
    if (entry.stuck) return !isBroken && !entry.asked && OUTDATED.includes(entry.stuck) ? CONFLICT : UNSAVED;
    if (entry === onItsWay) return SAVING;
    const change = changeOf(entry);
    if (!change) return entry.kept ? UNSAVED : null;
    return waiting.has(key) && !entry.isMarked && !isRefused(entry) && maySend() && !awaited(entry, change) ? SAVING : UNSAVED;
  }

  /** Whether a change or an addition of the item that had no answer may still arrive (the head of this file). */
  const mayStillArrive = entry => entry.unanswered.some(one => one.action !== 'delete' && canStillArrive(entry, one));

  /** Why an Unsaved item is not saved. */
  function reasonOf(entry) {
    const { stuck, asked } = entry;
    // Nothing goes any more: no line that says it will. What may have been saved, or was someone else's doing, stays said.
    if (isBroken) return asked ? REASONS.unanswered : REASONS[stuck ?? (mayStillArrive(entry) ? 'unanswered' : 'pageFailed')];
    // What may have been made is not said to be refused, and nothing is promised that does not come.
    if (asked && isBarred()) return asked.looked === 'gone' ? REASONS.mayBeNoMember : REASONS.mayBeAccess;
    if (asked && stopped) return MAY_BE[stopped] ?? REASONS.unanswered;
    // A marked edit is not sent again, so nothing is said that would be: it is looked for.
    if (asked && entry.isMarked) return asked.unreadable >= UNREADABLE_MAX && asked.isUnread ? REASONS.mayBeReload : REASONS.unanswered;
    if (asked?.byLooking) return asked.unreadable >= UNREADABLE_MAX && asked.isUnread ? REASONS.mayBeReload : REASONS.unanswered;
    if (asked) return stuck === 'unanswered' ? REASONS.unansweredAgain : REASONS[stuck];
    // On a deleted floor or in a deleted building, that says more than that someone else changed or deleted it.
    const why = goneReason(entry);
    if (why && (stuck === 'changed' || stuck === 'deleted')) return why;
    // Nobody is named of what a kept edit was put back over: it may have been the person.
    if (stuck === 'changed' && entry.putBack && entry.theirs?.by === undefined) return REASONS.changedSinceEdit;
    if (stuck) return REASONS[stuck];
    // Before the deletion's: this is what the person has to correct.
    if (isRefused(entry)) return entry.refused.reason;
    // A change or an addition that may still arrive: what the person may no longer send, or cannot for now, is not said to
    // be not saved (E01-REQ-52). A deletion that was taken back keeps its own reason.
    const lost = isBarred() || entry.isMarked;
    if (mayStillArrive(entry) && (lost || stopped) && !(entry.kept && !(waiting.has(itemKey(entry)) && changeOf(entry)))) {
      return lost ? REASONS.mayBeAccess : MAY_BE[stopped] ?? REASONS.unanswered;
    }
    const named = !entry.isMarked && maySend() && awaited(entry, changeOf(entry));
    // By its name, as its number is not final.
    if (named) {
      // A new building's first floor has no row of its own: the building that brings it is named, which the person sees.
      const waited = [...entries.values()].find(other => other.held === null && broughtBy(other) === itemKey(named)) ?? named;
      const shown = waited.object ?? waited.last;
      return waitingFor(shown.name?.trim() || ITEM_KINDS[waited.item].about(shown).kind);
    }
    // Listed only as an earlier change may still arrive: the store held what the page shows when it was last heard of, so
    // "not saved:" is not said of it.
    if (entry.held && entry.wanted && changesOf(entry).length && !changeOf({ ...entry, unanswered: [] })) return lost ? REASONS.mayBeAccess : MAY_BE[stopped] ?? REASONS.unanswered;
    // An edit of its own that still waits has the present reason.
    if (entry.kept && !(waiting.has(itemKey(entry)) && changeOf(entry))) return entry.kept.line ?? REASONS[entry.kept.why];
    return REASONS[!mayEdit() || entry.isMarked ? 'access' : stopped ?? 'unanswered'];
  }

  /** What a row says of an item that is marked. */
  function markOf(entry) {
    const { isMarked, stuck, asked, kept } = entry;
    if (!isMarked || isRefused(entry) || (stuck && !asked)) return {};
    return { marked: true, ...(!isBroken && !asked && (changeOf(entry) || kept?.why === 'access') ? { again: true } : {}) };
  }

  const floorEntry = id => entries.get(itemKey({ item: 'floor', id }));
  const buildingOf = floorId => { const floor = floorEntry(floorId); return (floor?.wanted ?? floor?.held?.values)?.buildingId; };

  /** Why nothing of the entry can be saved any more, as its floor or building was deleted, or null. */
  function goneReason(entry) {
    if (!gone.size) return null;
    if (entry.item === 'building') return gone.has(itemKey(entry)) ? REASONS.buildingDeleted : null;
    const { floorId } = entry;
    if (!floorId) return null;
    if (gone.has(itemKey({ item: 'floor', id: floorId }))) return REASONS.floorDeleted;
    return gone.has(itemKey({ item: 'building', id: buildingOf(floorId) })) ? REASONS.buildingDeleted : null;
  }

  /**
   * Stops an edit of the entry that is not on its way, where its floor or building was deleted, and answers whether it
   * did: an addition is refused, never to be sent again by itself; a change is of an item that someone else deleted; a
   * deletion of the person's needs nothing.
   */
  function stopIfGone(entry) {
    const why = goneReason(entry);
    if (!why || entry === onItsWay || entry.asked || entry.stuck) return false;
    const change = changeOf(entry);
    if (!change) return false;
    const key = itemKey(entry);
    waiting.delete(key);
    unsettled.add(key);
    if (change.action === 'add') {
      // No earlier sending of it can arrive either.
      entry.unanswered = [];
      entry.refused = { values: change.values, reason: why, isFull: false };
    } else if (change.action === 'delete') settleAs(entry, null);
    else {
      entry.stuck = 'deleted';
      heard(entry, { values: null });
    }
    return true;
  }

  /**
   * The building or floor is deleted, with `said`, `{ by, at }` where a check told it, and null where a refusal did. Each
   * edit there is stopped, and a deletion frees room for an addition of a building or a floor that was refused as the
   * project was full. A check and a reading tell that the store had it: an addition of this page's that was not known to
   * be saved was then made, with the values `sent`, which the caller says, as this function cannot tell them from what
   * was typed since. Of a refusal, one whose addition the store never made is none.
   */
  function learnGone(item, id, said, sent) {
    const key = itemKey({ item, id });
    const known = gone.get(key);
    if (known) {
      if (!known.by && said) gone.set(key, { ...known, ...said });
      return;
    }
    const entry = entries.get(key);
    if (!entry) return;
    if (entry.held === null) {
      if (!said || !sent) return;
      answered(entry);
      entry.unanswered = [];
      entry.tried.clear();
      for (const set of [waiting, due, lookFor]) set.delete(itemKey(entry));
      entry.refused = undefined;
      holdAs(entry, { version: 1, values: sent });
    }
    // The names that it had, of which one may be free for an addition that was refused for it.
    const had = [entry.held?.values.name, entry.theirs?.values?.name].filter(Boolean);
    const buildingId = item === 'floor' ? buildingOf(id) : undefined;
    gone.set(key, { item, id, ...said });
    if (item === 'floor') goneFloors.add(id);
    newsKept.delete(itemKey(entry));
    entry.isGone = true;
    heard(entry, { values: null, ...said });
    // What was typed over the name since it was sent is still the person's.
    stopIfGone(entry);
    for (const each of entries.values()) {
      const why = goneReason(each);
      if (why && each.refused) each.refused = { ...each.refused, reason: why };
      else if (!stopIfGone(each) && ITEM_KINDS[each.item].isName && (each.refused?.isFull || isNameFreed(each, { item, buildingId, had }))) {
        each.refused = undefined;
        waiting.add(itemKey(each));
      }
    }
    // What nothing needs goes now, and not only at the next thing that is judged.
    judgeSoon();
  }

  /**
   * Whether `entry` is an addition refused as its name was taken, and the deleted building or floor, `{ item, buildingId,
   * had }`, had that name and no other beside it that is left has it or may.
   */
  function isNameFreed(entry, { item, buildingId, had }) {
    const { refused, held, wanted } = entry;
    if (!refused?.isNameTaken || held !== null || !wanted || entry.item !== item) return false;
    const name = itemNameKey(refused.values.name);
    const isSame = other => typeof other === 'string' && itemNameKey(other) === name;
    if (item === 'floor' && wanted.buildingId !== buildingId) return false;
    return had.some(isSame) && ![...entries.values()].some(other => other !== entry && other.item === item && !goneReason(other)
      && (item === 'building' || buildingOf(other.id) === buildingId)
      && [other.held?.values.name, other.theirs?.values?.name, other.wanted?.name].some(isSame));
  }

  /** The keys of the items that are listed as not saved now. */
  const listedKeys = () => [...unsettled].filter(key => stateOf(key, entries.get(key)));

  /** Forgets what the queue knows of the floor, which goes from the page. */
  function forgetFloor(id) {
    for (const [key, entry] of entries) {
      if (entry.item === 'building' || entry.floorId !== id) continue;
      entries.delete(key);
      for (const set of [unsettled, waiting, due, lookFor, newsKept]) set.delete(key);
    }
    notLoaded.delete(id);
  }

  /**
   * Takes off the page each deleted floor and building that nothing needs any more (E06-REQ-42, 47): nothing unsaved on
   * it, and the page neither shows it nor has anything begun there. Floors first, as a building goes after them.
   */
  function judgePlaces() {
    if (!gone.size) return;
    const listed = listedKeys().map(key => entries.get(key));
    const isBusy = entry => entry === onItsWay || looking.has(itemKey(entry));
    const held = entry => listed.includes(entry) || isBusy(entry);
    /** Whether the building is needed for its own sake: for its name, its form, or a new floor in it. */
    const isBuildingNeeded = id => isPlaceInUse('building', id)
      || [...entries.values()].some(entry => held(entry) && ((entry.item === 'building' && entry.id === id)
        || (entry.item === 'floor' && entry.held === null && entry.wanted?.buildingId === id)));
    const left = [];
    for (const floor of pagePlaces.floors) {
      const isGoneHere = gone.has(itemKey({ item: 'floor', id: floor.id }));
      const needed = !isGoneHere || isPlaceInUse('floor', floor.id)
        || [...entries.values()].some(entry => entry.item !== 'building' && entry.floorId === floor.id && held(entry))
        || (gone.has(itemKey({ item: 'building', id: floor.buildingId })) && isBuildingNeeded(floor.buildingId));
      if (needed) left.push(floor);
      else {
        forgetFloor(floor.id);
        dropped.add(itemKey({ item: 'floor', id: floor.id }));
        removed.push(gone.get(itemKey({ item: 'floor', id: floor.id })));
      }
    }
    const buildings = pagePlaces.buildings.filter(({ id }) => {
      if (!gone.has(itemKey({ item: 'building', id })) || isBuildingNeeded(id) || left.some(floor => floor.buildingId === id)) return true;
      const key = itemKey({ item: 'building', id });
      entries.delete(key);
      for (const set of [unsettled, waiting, due, lookFor, newsKept]) set.delete(key);
      dropped.add(key);
      removed.push(gone.get(key));
      return false;
    });
    pagePlaces = { buildings, floors: left };
  }

  /** The deleted buildings and floors that are on the page. */
  const placesOnPage = () => (gone.size ? [...pagePlaces.floors.map(({ id }) => gone.get(itemKey({ item: 'floor', id }))),
    ...pagePlaces.buildings.map(({ id }) => gone.get(itemKey({ item: 'building', id })))].filter(Boolean) : []);

  /**
   * The unsaved items that giving up `isHere` would take, as `{ mine }`, or `{ refused }`: 'viewer', or 'busy', something
   * there is begun or on its way. An item whose request has no answer is given up with the others: nothing of it can be
   * made on a deleted floor any more. Called from a press, after `drawNow`.
   */
  function claim(isHere) {
    if (!mayEdit() || isBarred()) return { refused: 'viewer' };
    const mine = [...entries.values()].filter(isHere).filter(entry => unsettled.has(itemKey(entry)) || entry === onItsWay);
    return mine.some(entry => entry === onItsWay || looking.has(itemKey(entry)) || isInUse(entry)) ? { refused: 'busy' } : { mine };
  }

  /** Gives up the unsaved items `mine`, which are on a deleted floor or in a deleted building, and takes them off the page. Nothing is sent. */
  function giveUp(mine) {
    /** The new floors that go with what is given up: those that the store never had. */
    const newFloors = [];
    for (const entry of mine) {
      const key = itemKey(entry);
      const { held, object, wanted } = entry;
      answered(entry);
      entry.unanswered = [];
      entry.tried.clear();
      for (const set of [unsettled, waiting, due, lookFor, newsKept]) set.delete(key);
      Object.assign(entry, { refused: undefined, kept: null, isMarked: false, comingBack: false, theirs: undefined, putBack: undefined, triesBefore: 0 });
      if (ITEM_KINDS[entry.item].isName) {
        if (held === null) {
          // A new floor in a deleted building. It leaves the page as the deleted ones do (`onPlaces`).
          newFloors.push(entry.id);
          dropped.add(key);
          removed.push({ item: entry.item, id: entry.id });
          pagePlaces = { ...pagePlaces, floors: pagePlaces.floors.filter(({ id }) => id !== entry.id) };
        } else if (!sameValue(wanted, held.values)) {
          // The name goes back to the last that the store had.
          show(entry, ITEM_KINDS[entry.item].shown({ id: entry.id, values: { name: { value: held.values.name }, buildingId: held.values.buildingId } }), {}, held);
        }
      } else if (entry.item === 'placement') {
        // A floor keeps its drawing on the page: it is taken as it is, and goes with the floor.
        holdAs(entry, { version: held?.version ?? 1, values: wanted });
      } else if (object === null) Object.assign(entry, { held: null, isGone: true });
      else {
        show(entry, null, {}, null);
        entry.isGone = true;
      }
    }
    // All that the queue knows of such a floor goes with it, as of a deleted one: nothing of it is taken for deleted by the
    // person where the page still has the floor as it is given the project.
    newFloors.forEach(forgetFloor);
    judgePlaces();
    tell();
  }

  /**
   * The person's "Let it all go" for the deleted floor or building (E06-REQ-46): every unsaved edit there is given up and
   * taken off the page, and nothing is sent. Answers `{ refused }` and does nothing: 'over', it is not a deleted one on
   * the page; 'viewer'; 'busy', something there is begun or on its way. Else `{ isDone: true }`, or `{ isFailed }` where the
   * page failed as it was shown the result. Called from a press.
   */
  function letGo(place) {
    if (!isOpen || isBroken || !gone.has(itemKey(place))) return { refused: 'over' };
    drawNow();
    const floors = new Set(place.item === 'floor' ? [place.id] : pagePlaces.floors.filter(({ buildingId }) => buildingId === place.id).map(({ id }) => id));
    const { refused, mine } = claim(entry => (entry.item === 'building' ? place.item === 'building' && entry.id === place.id : floors.has(entry.floorId)));
    if (refused) return { refused };
    giveUp(mine);
    // The page failed as it was shown the result, and its own line says what became of it.
    return isBroken ? { isFailed: true } : { isDone: true };
  }

  /**
   * The person's "Add it again as a new floor" (E06-REQ-61, 64). `show()` has the page draw the new floor with everything
   * that it has on the deleted floor `floorId` (floorAgain.js), and give that to `take`. `show` may throw or answer false
   * only when it did not draw: nothing here takes back what `take` was given. Only once it has drawn is the old floor's
   * unsaved work given up, in the same step: so each item is at every moment on one of the two floors. `take` also goes
   * on with what waits, and so would send a request of the old floor once more before it is let go: nothing is sent
   * until that is done. Answers `{ refused }` as `letGo` does, 'failed' among them, and has then done nothing; else
   * `{ mayBeSaved }`, whether any of it may have been saved before the floor was deleted, or `{ isFailed }` as `letGo`
   * does. Called from a press.
   */
  function addAgain(floorId, show) {
    if (!isOpen || isBroken) return { refused: 'over' };
    drawNow();
    const floor = floorEntry(floorId);
    const isOld = entry => entry.item !== 'building' && entry.floorId === floorId;
    // With nothing unsaved left on it, it was added again or let go: there is nothing to add a second time.
    if (!floor || !goneReason(floor) || !pagePlaces.floors.some(({ id }) => id === floorId) || ![...unsettled].some(key => isOld(entries.get(key)))) return { refused: 'over' };
    const { refused, mine } = claim(isOld);
    if (refused) return { refused };
    const mayBeSaved = mine.some(entry => entry.asked || entry.unanswered.some(one => canStillArrive(entry, one)) || ['changedSince', 'deletedSince', 'used'].includes(entry.stuck));
    isHolding = true;
    let isShown = false;
    try {
      isShown = show() !== false && !isBroken;
    } catch (error) {
      console.error(error);
    }
    if (isShown) giveUp(mine);
    isHolding = false;
    void start();
    if (!isShown) return { refused: 'failed' };
    return isBroken ? { isFailed: true } : { mayBeSaved };
  }

  /**
   * Settles the deletions that will not be made, and answers the items to be shown again. One of an item that is not in
   * the store needs none; one that was refused, or that the person may no longer make, is taken back. One that may have
   * been made stays as it is. One that waits behind an edit without an answer was never sent: it waits on, and is taken
   * back when the person may no longer edit; that edit then keeps its line.
   */
  function takeBackDeletions() {
    const back = [];
    for (const key of unsettled) {
      const entry = entries.get(key);
      const { stuck, asked, refused, last } = entry;
      if (entry.object !== null || entry === onItsWay) continue;
      if (GONE.includes(stuck)) Object.assign(entry, { held: null, stuck: null, isGone: true, putBack: undefined });
      // Nothing of it is in the store that the page knows of as its own, and no sending of it may have been saved: the
      // deletion takes the page's edit with it, also one held back as someone else added the item first. What is listed
      // or kept of it else would be a deletion of nothing.
      else if (entry.held === null && !asked && unansweredOf(entry).length === 0) entry.stuck = null;
      if (asked && (asked.change.action === 'delete' || !isBarred())) continue;
      if (entry.held === null && !asked) continue;
      // Also one found not made, or still waiting, once the role is back: what was held is never deleted by "Save again".
      const reason = stuck === 'changed' || stuck === 'changedSince' ? { why: stuck } : refused?.values === null ? { why: 'refused', line: refused.reason } : isBarred() || entry.isMarked ? { why: 'access' } : null;
      if (reason === null) continue;
      // What the store refused of its values stays refused.
      // A device that was removed since is no longer named: it goes back to those the store holds.
      const kept = namesMissing(entry.item, ITEM_KINDS[entry.item].values(last)) ? keptValues(entry) : null;
      const object = kept ? ITEM_KINDS[entry.item].withDevicesOf(last, kept) : last;
      Object.assign(entry, { object, last: object, wanted: ITEM_KINDS[entry.item].values(object), refused: refused?.values === null ? undefined : refused, kept: reason, comingBack: true });
      // An edit made before the deletion, which went in its place, is still to be sent.
      if (!entry.stuck && !isRefused(entry) && changeOf(entry)) waiting.add(key);
      const all = [...entries.values()];
      const after = all.slice(all.indexOf(entry) + 1).filter(({ item, floorId }) => item === entry.item && floorId === entry.floorId).map(({ id }) => id);
      back.push({ item: entry.item, id: entry.id, floorId: entry.floorId, object, after });
    }
    return back;
  }

  /**
   * The saved version of an item in conflict, as `theirs` has one, or undefined while the page knows only that there is
   * another. A deletion that waits for an edit begun, as one of an item whose own deletion was taken back does, has been
   * heard of too.
   */
  function saidOf(key, entry) {
    const news = newsKept.get(key);
    const said = savedOf(entry);
    return news?.saved === null && said?.values !== null ? { version: news.version, values: null, by: news.by, at: news.at } : said;
  }
  const seenOf = said => (said ? `${said.version} ${said.values === null} ${said.by?.accountId} ${said.at}` : '');

  const entryOf = (item, id) => entries.get(itemKey({ item, id }));
  /** What the page has, or last had, of a building or a floor. */
  const nameNow = entry => entry?.object ?? entry?.last;

  /** What the list of unsaved items shows of an item (unsavedList.js): its kind, name, building and floor; and its version. */
  function described({ item, id, floorId }) {
    const entry = entryOf(item, id);
    const { kind, name } = ITEM_KINDS[item].about(entry?.object ?? entry?.last ?? {});
    const floor = nameNow(entryOf('floor', floorId));
    const building = nameNow(entryOf('building', floor?.buildingId))?.name;
    const place = ITEM_KINDS[item].place?.({ saved: entry && newestOf(entry)?.values.name }, building) ?? [building, floor?.name];
    return { item, id, floorId: floorId ?? null, kind, name: name?.trim() || kind, place: place.filter(Boolean).join(' \u00b7 '), version: (entry?.putBack ?? entry?.held)?.version ?? null };
  }

  /** Why an edit is not saved, of what stays true once the page is gone (account/keptEdits.js), or nothing. */
  function whyKept(entry) {
    if (OUTDATED.includes(entry.stuck)) return { why: entry.stuck };
    if (isRefused(entry)) return { why: 'refused', line: entry.refused.reason };
    if (entry.isMarked || isBarred()) return { why: 'access' };
    return { ...entry.kept };
  }

  /** The values of each sending of the item that had no answer, a deletion's being null, each once. */
  function unansweredOf(entry) {
    const sending = openSending(entry)?.change;
    // Also what may have been saved though the reading found the item changed or deleted since.
    const isSince = SINCE.includes(entry.stuck);
    const listed = entry.unanswered.filter(one => canStillArrive(entry, one) || (isSince && (one.action !== 'add' || one.isSought)));
    // The deletions after the values.
    const all = [...listed.filter(one => one.values !== null), ...listed.filter(one => one.values === null)].map(one => one.values);
    if (sending) all.push(sending.action === 'delete' ? null : sending.values);
    const same = (a, b) => (a === null || b === null ? a === b : sameValue(a, b));
    return all.filter((values, index) => all.findIndex(other => same(other, values)) === index);
  }

  /**
   * The values of the item that the person changed: those that differ from the version they were made on, were sent since
   * the last save or were set by a kept edit that was put back; all of them for one that was made on none, or is gone.
   */
  const notStored = ({ wanted, held, stuck, tried, putBack }) => (held === null || GONE.includes(stuck) ? wanted
    : Object.fromEntries(Object.entries(wanted).filter(([name, value]) => tried.has(name) || putBack?.names.includes(name) || !sameValue(value, held.values[name]))));

  /** One unsaved edit as it is kept for another account, or null for an item that is as the store holds it. */
  function keptOf(entry) {
    const { object, wanted, held, stuck, kept, putBack } = entry;
    // As `stateOf` has it: what the header counts, and nothing else.
    if (!stuck && entry !== onItsWay && !changeOf(entry) && !kept) return null;
    // Gone from the page, and gone from the store: nothing of it is left to keep.
    if (object === null && GONE.includes(stuck) && !entry.asked) return null;
    const { version, ...about } = described(entry);
    // Also a deletion that was taken back, with nothing else of the item to send.
    const isDelete = object === null || (Boolean(kept) && Object.keys(notStored(entry)).length === 0);
    const action = isDelete ? 'delete' : held === null ? 'add' : 'change';
    const values = isDelete ? undefined : { ...notStored(entry) };
    // What belongs together is kept whole where a part of it was changed (version 6 story 2.5, E05-REQ-38).
    for (const { names } of values ? ITEM_KINDS[entry.item].together ?? [] : []) {
      if (names.some(name => Object.hasOwn(values, name))) for (const name of names) if (wanted[name] !== undefined) values[name] = wanted[name];
    }
    const floor = entry.item === 'building' && action === 'add' ? nameNow(entryOf('floor', entry.floorId)) : undefined;
    // Of a kept edit that was put back, its own sendings as it had them, and what its version had. An entry says both or
    // neither, but for an addition's.
    const sent = !putBack ? unansweredOf(entry) : putBack.base || action === 'add' ? putBack.sent : [];
    // What the store had at the version, beside a sending that may have been made over it: with that, story 7 can tell the
    // person's own change from a colleague's that sets the same value and more, by the whole item.
    const base = action !== 'add' && version !== null && sent.some(Boolean) ? (putBack ?? held).base ?? held.values : undefined;
    return {
      ...about, version: action === 'add' ? null : version, action,
      ...(values ? { values } : {}),
      sent,
      ...(base ? { base: { ...base } } : {}),
      ...whyKept(entry),
      // A deletion that was put back and still waits for the choice goes back into the browser as the deletion it is.
      ...(kept && !(isDelete && putBack?.isDelete) ? { deletionNotSaved: true } : {}),
      ...(floor ? { floor: { id: entry.floorId, name: floor.name } } : {}),
    };
  }

  /**
   * What the additions of an item may have saved, where the version that the page's value was made on is the one an
   * addition made and which of its sendings made it is not known (`decide`): of each the names that it has marked as
   * tried. An addition stays listed also once it is known to be saved, and what it set then is not the person's change
   * after someone else's.
   */
  const guessedOf = entry => (entry.held?.version === 1
    ? additionsOf(entry).map(values => Object.fromEntries(Object.entries(values).filter(([name]) => entry.tried.has(name))))
    : []);

  /**
   * What a comparison of an item in conflict shows (version 6 story 2.5, E05-REQ-12; conflict.js), or null for one that
   * is not in conflict, and for a name or a drawing's place of a deleted floor or building. All of one moment: `base`, the values of the version that the edit was made on, or null where it
   * was made on none; `mine`, the person's; `saved`, `{ version, values }` of the saved version, `values` null for a
   * deletion, or null while the page knows only that there is another; `by` and `at` of that version where a check told
   * them; `sent`, the values of each sending that may have been saved; `stuck`, why it is in conflict; and
   * `isDeletedHere` for a deletion of the person's that was taken back.
   */
  function comparing(item) {
    const key = itemKey(item);
    const entry = entries.get(key);
    if (!entry || !unsettled.has(key) || stateOf(key, entry) !== CONFLICT) return null;
    // A name or a drawing's place on a deleted floor or building is given up in the window of that place alone (`letGo`):
    // here, letting a name go would take the floor off the page with what is not saved on it, and a drawing's place let go
    // would be added again, as the floor on the page keeps its drawing.
    if ((ITEM_KINDS[entry.item].isName || entry.item === 'placement') && goneReason(entry)) return null;
    const { held, wanted, last, kept, stuck, putBack } = entry;
    const said = saidOf(key, entry);
    const isGone = GONE.includes(stuck) || said?.values === null;
    let base = held?.values ?? null;
    let mine = wanted ?? ITEM_KINDS[entry.item].values(last);
    const isDeletionPutBack = Boolean(putBack?.isDelete && kept);
    // A deletion that was put back and nothing else: where the entry says what its version had, that is what the person
    // gave up. Once they have changed the item since, what they see of it is theirs.
    if (isDeletionPutBack && putBack.base && Object.keys(notStored(entry)).length === 0) base = mine = putBack.base;
    else if (putBack && held) {
      // What the page shows, but for the values that the person set: those as their version had them, where that is known.
      base = { ...held.values };
      for (const name of putBack.names) {
        if (putBack.base && Object.hasOwn(putBack.base, name)) base[name] = putBack.base[name];
        else delete base[name];
      }
    }
    // A sending is of a value that the person set. Of a deletion none is set, and what was sent is not told apart.
    const ownSent = (putBack?.sent ?? []).filter(Boolean).map(each => Object.fromEntries(Object.entries(each).filter(([name]) => putBack.names.includes(name))));
    // Copies: what the queue holds is not handed out.
    return structuredClone({
      stuck,
      isDeletedHere: Boolean(kept),
      // What was changed since the person's deletion is not known.
      isNotKnown: isDeletionPutBack && !putBack.base,
      base,
      mine,
      // The values that a kept edit set: each is the person's, also one that is as their version had it.
      own: putBack?.names ?? [],
      saved: isGone ? { values: null } : said ? { version: said.version, values: said.values } : null,
      by: said?.by,
      at: said?.at,
      sent: [...ownSent, ...unansweredOf(entry), ...guessedOf(entry)].filter(Boolean),
    });
  }

  /** The page's object of the item of `entry`, under the identifier `id`, with `values`, all of them. */
  const objectWith = (entry, id, values) => (ITEM_KINDS[entry.item].isName
    ? ITEM_KINDS[entry.item].shown({ id, values: { name: { value: values.name }, buildingId: values.buildingId } })
    : objectOf(entry.item, id, values, id === entry.id ? entry.object : undefined));

  /**
   * The person's press in a comparison (version 6 story 2.5, E05-REQ-24 to 32; the table of conflict.js). `shown` is what
   * `comparing` answered for the panel as it was drawn, and `use` what was pressed: `{ keep }`, the names of the values of
   * their own that they chose, every other being the saved one; `{ isDelete: true }`, to delete the item that they had
   * deleted, as it is now; `{ isLetGo: true }`, to let go an item that someone else deleted; or `{ addAs }`, to add it
   * again under that new identifier. Answers `{ refused }` and does nothing: 'over', it is in conflict no longer; 'viewer';
   * 'inUse', something is begun with it that is no edit yet; 'changed', the saved version or the person's values are not
   * those shown, or news waits. Else `{ isSent }`, whether something is left to send, or `{ isFailed }` where the page
   * failed as it was given the result.
   *
   * A choice is an edit made on the saved version that was shown: the item is taken as saved at that, the page is given
   * the values to show over it, and only what differs from it is sent, by the way of every other edit. All in one step, so
   * it is called from a press, never from inside a React render or effect.
   */
  function choose(item, shown, use) {
    if (!isOpen) return { refused: 'over' };
    // An edit that is set and not yet drawn is one of the person's values.
    drawNow();
    const now = comparing(item);
    if (!now) return { refused: 'over' };
    if (!mayEdit() || isBarred()) return { refused: 'viewer' };
    const key = itemKey(item);
    const entry = entries.get(key);
    if (isInUse(entry)) return { refused: 'inUse' };
    if (newsKept.has(key) || looking.has(key) || entry === onItsWay) {
      judgeSoon();
      return { refused: 'changed' };
    }
    if (!isAsShown(shown, now)) return { refused: 'changed' };
    const isGone = now.saved.values === null;
    // Listed until the page has the result: a page that fails to show it keeps the item in the list (E05-REQ-06).
    const was = { held: entry.held, putBack: entry.putBack, isListed: true };
    if (isGone) {
      if (!use.isLetGo && !(use.addAs && ITEM_KINDS[entry.item].isDeletable && !goneReason(entry))) return { refused: 'changed' };
      // The new item on the page first and the old one let go second, so that a failure in between leaves two and never
      // none. The queue hears of the new one as of any that the person adds, when the page has drawn it.
      if (use.addAs) takenIn.push({ item: entry.item, id: use.addAs, floorId: entry.floorId, object: objectWith(entry, use.addAs, now.mine), before: undefined });
      settleAs(entry, null);
      show(entry, null, {}, null, was);
    } else {
      if (!use.keep && !(use.isDelete && now.isDeletedHere)) return { refused: 'changed' };
      const held = { version: now.saved.version, values: now.saved.values };
      // Of the person's values those they chose, and no other: not what was sent and refused, and has been set back since.
      const values = { ...held.values, ...Object.fromEntries((use.keep ?? []).map(name => [name, now.mine[name]])) };
      const object = objectWith(entry, entry.id, values);
      settleAs(entry, held);
      if (use.isDelete) {
        show(entry, null, {}, held, was);
        // A deletion that is refused gives the item back as it was saved: nothing of the person's that they gave up.
        entry.last = object;
      } else {
        // The queue then has of the object what the kind reads of it: a row may name a value that the item does not have,
        // as a reader has no sensor width.
        show(entry, object, {}, held, was);
      }
      if (changeOf(entry)) waiting.add(key);
    }
    goOn();
    void start();
    // The page failed as it was shown the result, and its own line says what became of it.
    return isBroken ? { isFailed: true } : { isSent: Boolean(use.addAs) || Boolean(changeOf(entry)) };
  }

  /** Tells the page how the items stand, when that has changed. */
  function tell() {
    if (!isOpen) return;
    const back = takeBackDeletions();
    // Before the rows are made, and after the deletions that the loss of access takes back.
    if (unsettled.size > 0 && isBarred()) for (const key of unsettled) entries.get(key).isMarked = true;
    const rows = [];
    for (const key of unsettled) {
      const entry = entries.get(key);
      const state = stateOf(key, entry);
      if (!state) { unsettled.delete(key); entry.isMarked = false; continue; }
      rows.push({
        item: entry.item, id: entry.id, floorId: entry.floorId, state,
        ...(state !== SAVING ? { reason: reasonOf(entry), ...markOf(entry) } : {}),
        // Which saved version a comparison would show, so that the page draws it again when that is another.
        ...(state === CONFLICT ? { seen: seenOf(saidOf(key, entry)) } : {}),
        ...(entry.object === null ? { deleted: ITEM_KINDS[entry.item].about(entry.last) } : {}),
        ...(ITEM_KINDS[entry.item].isRemovable && isUnsent(entry) ? { unsent: true } : {}),
        ...(ITEM_KINDS[entry.item].place && newestOf(entry) ? { saved: newestOf(entry).values.name } : {}),
        ...(entry.stuck && entry.theirs?.by !== undefined ? { by: entry.theirs.by } : {}),
      });
    }
    const now = JSON.stringify(rows);
    if (now !== toldRows) {
      toldRows = now;
      onStates?.(rows);
    }
    const waits = [...newsKept.values()].filter(news => news.isForUse)
      .map(({ item, id, by, at, saved }) => ({ item, id, by, at, isDeletion: saved === null }));
    if (JSON.stringify(waits) !== toldWaiting) {
      toldWaiting = JSON.stringify(waits);
      onWaiting?.(waits);
    }
    const [taken, from] = [takenIn, shownFrom];
    [takenIn, shownFrom] = [[], []];
    // Also what the page is to hear of deleted places is taken now, as it calls back in here while it is handed things.
    const places = placesOnPage();
    const taking = removed;
    removed = [];
    const said = JSON.stringify(places);
    const isPlacesNews = taking.length > 0 || said !== toldPlaces;
    toldPlaces = said;
    let isShown = true;
    if (taken.length) isShown = hand(onTakeIn, taken, from);
    // After those: what is taken in has its label already.
    const named = numbered;
    numbered = [];
    if (named.length) isShown = hand(onNumbered, named) && isShown;
    if (back.length) isShown = hand(onPutBack, back) && isShown;
    // Last, as it takes away what the others may be of.
    if (isPlacesNews) isShown = hand(onPlaces, { places, removed: taking }) && isShown;
    // How the items stand now that nothing more is sent.
    if (!isShown) tell();
  }

  /**
   * Gives the page `what` to show, and answers whether it did. Where it fails, nothing more is ever sent from this page,
   * and each item of `from` goes back to what the page had before, which it may still have (the head of this file).
   */
  function hand(on, what, from = []) {
    try {
      on?.(what);
      return true;
    } catch (error) {
      // For whoever looks: the page says only that it cannot go on.
      console.error(error);
      // Each once, back to what it was before the first of them.
      const first = new Map(from.toReversed().map(({ entry, was }) => [entry, was]));
      for (const [entry, was] of first) {
        unshow(entry, was);
        // A choice had taken it out of the list of unsaved items, which keeps every edit.
        if (was.isListed) unsettled.add(itemKey(entry));
      }
      if (!isBroken) {
        isBroken = true;
        try { onFailed?.(); } catch { /* The page is failing: its own words for that may fail too. */ }
      }
      return false;
    }
  }

  /** The page may not show what `entry` has: it goes back to `was`, what it had before, and what was to be shown is another's. */
  function unshow(entry, was) {
    const state = shownState(entry);
    const { held, object, putBack } = was;
    Object.assign(entry, {
      unshown: state, held, putBack, object, last: object ?? state.last, wanted: object ? ITEM_KINDS[entry.item].values(object) : null,
      // The store holds the item where it was to be shown, or was to be deleted by the person; else another deleted it.
      isGone: false, stuck: state.object || state.held ? 'changed' : 'deleted', theirs: undefined,
    });
    const { told } = entry;
    heard(entry, { ...(state.held ?? { values: null }), ...(told && told.of === state.held ? { by: told.by, at: told.at } : {}) });
  }

  /** The next request to send: one that is sent again, or the change of an edited item. Items with nothing to send leave the queue; those that are stuck stay. */
  function next() {
    for (const key of due) {
      due.delete(key);
      const entry = entries.get(key);
      if (!entry.asked) continue;
      // One that is marked is not sent again: the project says whether it was made.
      if (!entry.isMarked && !isTooOld(entry.asked.request)) return { entry, asked: entry.asked, change: entry.asked.change };
      entry.asked.byLooking = true;
      lookFor.add(key);
    }
    for (const key of waiting) {
      const entry = entries.get(key);
      if (entry.stuck || entry.isMarked || stopIfGone(entry)) continue;
      const change = isRefused(entry) ? null : changeOf(entry);
      // It keeps its turn, and the others go on.
      if (awaited(entry, change)) continue;
      if (change) return { entry, change };
      waiting.delete(key);
    }
    return null;
  }

  /** Has the open request `asked` of the item tried again after a while: sent, or looked for in the project. */
  function tryLater(key, asked) {
    const entry = entries.get(key);
    const ms = waitAfter(asked.tries);
    asked.tries += 1;
    // One at a time: a reading made for another item may have come before.
    entry.wait ??= createWait(later, 'repeat');
    entry.wait.after(ms, () => {
      if (entry.asked !== asked) return;
      (asked.byLooking ? lookFor : due).add(key);
      void run();
    });
  }

  /**
   * It is not known whether the request was made. `outcome` has `again`, 'updating' or 'data', when the server asked for it
   * again, and `isUnreadable` when there was an answer that the page cannot read. One that is `byLooking` is looked for
   * now, or after a while when that has settled nothing before.
   */
  function leftOpen(entry, { request, change, sent }, { again, isUnreadable = false, byLooking = false, isUsed = false, noAnswer = false } = {}) {
    const key = itemKey(entry);
    const unreadable = isUnreadable ? (entry.asked?.unreadable ?? 0) + 1 : 0;
    const asked = { request, change, sent, unreadable, isUsed, noAnswer, byLooking: byLooking || unreadable >= UNREADABLE_MAX, tries: entry.asked?.tries ?? (entry.isRestarted ? 0 : entry.triesBefore) };
    Object.assign(entry, { stuck: again ?? 'unanswered', asked });
    // It enters the list. Of additions one stands for each set of values, of the others each request once.
    const values = change.action === 'delete' ? null : change.values;
    const isListed = entry.unanswered.some(change.action === 'add'
      ? one => one.action === 'add' && one.canArrive && sameValue(one.values, values)
      : one => one.request === request);
    // One refused because its identifier is used was itself not made.
    if (!isListed) list(entry, { request, action: change.action, values, version: change.version ?? null, canArrive: !isUsed, isSought: false });
    // What the store refused of an earlier addition says nothing of this one, which may arrive.
    if (change.action === 'add') entry.refused = undefined;
    if (asked.byLooking && !entry.triesBefore) lookFor.add(key);
    else tryLater(key, asked);
  }

  /**
   * A deletion of `gone` was made, the person's or another's: what the store refused because there were too many, or
   * because the floor's items took too much room, is sent again, the first edited first.
   * How many counts by kind, on each floor or in the project (`limit` of itemKinds.js); room counts by floor, whatever
   * the kind.
   */
  function roomMade(gone) {
    const { limit } = ITEM_KINDS[gone.item];
    // A name has none: `learnGone` sees to a building's or a floor's.
    if (!limit) return;
    const freed = [...unsettled].filter(key => {
      const { item, floorId, refused } = entries.get(key);
      // A deletion of an item that the page never had does not say its floor: each floor's are tried (E05-REQ-05).
      const isThere = gone.floorId === undefined || floorId === gone.floorId;
      return (refused?.isFull && item === gone.item && (limit.per === 'project' || isThere)) || (refused?.isTooBig && isThere);
    });
    for (const key of freed) entries.get(key).refused = undefined;
    waiting = new Set([...freed, ...waiting]);
  }

  /** Takes an outcome in, and returns whether it stopped the queue. */
  function settle(entry, sending, outcome) {
    const { change, sent } = sending;
    const saved = outcome.kind === 'saved' && (change.action === 'delete' || outcome.items.items.find(item => itemKey(item) === itemKey(change)));
    if (!saved && outcome.kind !== 'refused') {
      // Saved, and yet it does not name the item.
      leftOpen(entry, sending, outcome.kind === 'saved' ? { isUnreadable: true } : outcome);
      return false;
    }
    // Neither says whether an earlier sending was made: the project does. The others come to a request that is sent anew
    // when the earlier one arrived after the project was read, or, for an identifier that is used, was made and deleted. An
    // operation is kept only once it is made, so one that is kept for another request, as a build before may have, was. An
    // addition once left open may also have arrived after the store refused it, for room that has been made since.
    const isUsed = outcome.code === 'item_exists' && change.action === 'add';
    if (!saved && (outcome.expired || (outcome.code === 'operation_reused' && entry.asked) || (isUsed && (entry.triesBefore || additionsOf(entry).length)) || ((entry.triesBefore || changesOf(entry, sending.request).length || (change.action === 'add' && additionsOf(entry).length)) && outcome.code === 'item_changed'))) {
      leftOpen(entry, sending, { byLooking: true, isUsed });
      return false;
    }
    if (!saved && !outcome.settled && entry.asked) {
      // It says nothing of the sendings before. The same request goes again once it may.
      entry.stuck = 'unanswered';
      entry.asked.noAnswer = false;
      due.add(itemKey(entry));
      stopped = stopReason(outcome);
      return true;
    }
    answered(entry);
    // The store has no such floor or building, which it had: it was deleted (version 6 story 2.6, E06-REQ-40). Of a change,
    // only a name's says which: `item_not_found` names the item itself else. That the store had it follows from the request
    // having been made: nothing is sent on a floor, or in a building, that it does not have (`awaited`).
    const place = outcome.code === 'item_not_found' && (change.action === 'add' || ITEM_KINDS[change.item].isName) ? placeOfChange(change) : null;
    if (place) learnGone(place.item, place.id, null);
    // What the answer shows of the sendings (the head of this file).
    if (saved || outcome.code === 'item_changed') leave(entry, () => true);
    else if (outcome.settled && outcome.code !== 'item_name_taken') leave(entry, one => one.request === sending.request);
    // The item is gone: what is left of it is as a reading that did not find it would have it.
    if (outcome.code === 'item_not_found' && change.action !== 'add') {
      takeReading(entry, null, { isOfAddition: false });
      heard(entry, { values: null });
    }
    const held = saved && change.action !== 'delete' ? heldOf(saved) : null;
    if (saved && change.action === 'delete') Object.assign(entry, { isGone: true, theirs: undefined });
    if (held) number(saved);
    if (held && change.action === 'add') bring(entry, outcome.items.items);
    // The store's answer to an edit of an item whose deletion was taken back is what counts from then on.
    if (saved || outcome.settled) Object.assign(entry, { kept: null, triesBefore: 0, wasUnreadable: false });
    if (saved) {
      holdAs(entry, held);
      entry.refused = undefined;
      entry.tried.clear();
    } else if (outcome.code === 'item_changed') {
      entry.stuck = 'changed';
    } else if (outcome.code === 'item_not_found' && change.action === 'delete') {
      Object.assign(entry, { held: null, isGone: true });
    } else if (outcome.code === 'item_not_found' && change.action === 'change') {
      entry.stuck = 'deleted';
    } else if (outcome.settled) {
      // Refused, so not made: what the store holds of these values is as it was. One sent before may still arrive.
      stillTried(entry);
      entry.refused = { values: sent, reason: refusalReason(outcome, { item: entry.item, values: sent }), isFull: outcome.code === 'item_limit', isTooBig: outcome.code === 'item_floor_full', isNameTaken: outcome.code === 'item_name_taken' };
    } else {
      stillTried(entry);
      stopped = stopReason(outcome);
      waiting = new Set([itemKey(entry), ...waiting]);
      return true;
    }
    // A change that found its item gone tells of another's deletion, which a check then says nothing new of.
    if ((change.action === 'delete' && entry.held === null) || (change.action === 'change' && entry.stuck === 'deleted')) roomMade(entry);
    return false;
  }

  /** The values of changes that may still arrive are all that are tried: the last sending was refused. */
  const stillTried = entry => { entry.tried = new Set(changesOf(entry).flatMap(Object.keys)); };
  /** Takes out of the list the changes and deletions that `is` picks. An addition stays. */
  const leave = (entry, is) => { entry.unanswered = entry.unanswered.filter(one => one.action === 'add' || !is(one)); };

  /**
   * What a reading that found the item at `version`, null for not there, shows of its sendings; `request` is the one it was
   * made for, and `isOfAddition` whether that was an addition.
   */
  function takeReading(entry, version, { request, isOfAddition }) {
    entry.unanswered = entry.unanswered.flatMap(one => {
      // Closed by an earlier reading, whose account this one's takes the place of.
      if (!one.canArrive && one.request !== request) return [];
      if (one.action === 'add') return [{ ...one, isSought: isOfAddition }];
      if (one.version === version) return [one];
      // The item is there at another version: the deletion was not made.
      if (one.action === 'delete' && version !== null) return [];
      return [{ ...one, canArrive: false }];
    });
  }

  /** The open request of the item is settled: nothing of it is sent again or looked for. */
  const answered = entry => Object.assign(entry, { stuck: null, asked: null });

  /**
   * The addition of `entry` is made, and `items`, the store's own, hold what it made besides it, if that is still there:
   * it is held from now on, and the page is to show it as the store has it. With `isWhole` false, `items` are those a
   * check told of, and one that is not among them is not gone.
   */
  function bring(entry, items, isWhole = true) {
    const key = broughtBy(entry);
    const second = key && entries.get(key);
    if (!second || second.held !== null) return;
    const found = items.find(item => itemKey(item) === key);
    if (!found && !isWhole) return;
    const held = found ? heldOf(found) : null;
    // A floor that the store has no more was deleted: it leaves the page as every deleted one does, and not by this.
    if (!held) { learnGone(second.item, second.id, {}, second.wanted); return; }
    // It cannot be renamed before this step, so what the page has of it is what the addition made it with.
    if (sameValue(second.wanted, held.values)) holdAs(second, held);
    else show(second, ITEM_KINDS[second.item].shown(found), undefined, held);
  }

  /**
   * Has the page show `object` in place of what it has of the item, or take that away: the next `tell` says so, with
   * `said`, `{ by, at, isBack }` of the check that told of it. `held` is the version that `object` is, on which it is then
   * made, and `was` what the entry was made on before.
   */
  function show(entry, object, said, held, was = entry) {
    const before = entry.object;
    const from = { held: was.held, putBack: was.putBack, object: before, isListed: was.isListed };
    holdAs(entry, held);
    // Who and when, of this very version, should the page fail to show it (`unshow`).
    entry.told = said?.by === undefined ? null : { of: held, by: said.by, at: said.at };
    if (!object && !before) return;
    takenIn.push({ item: entry.item, id: entry.id, floorId: entry.floorId, object, before, ...said });
    shownFrom.push({ entry, was: from });
    Object.assign(entry, { object, last: object ?? before, wanted: object && ITEM_KINDS[entry.item].values(object) });
  }

  /**
   * The sending of the item that may still arrive, or may have, as the one that a reading is made for (`asked`), or null:
   * that without an answer, else the last that is listed, of an item not stopped. An item that the store holds and that is
   * not in the list of unsaved items has none to ask of: a deletion that was taken back, and whose line has gone since.
   */
  function openOf(entry) {
    if (entry.asked) return entry.asked;
    const isDone = entry.stuck || (entry.held !== null && !unsettled.has(itemKey(entry)));
    const one = isDone ? undefined : entry.unanswered.findLast(sending => canStillArrive(entry, sending));
    if (!one) return null;
    const { item, id } = entry;
    const sent = one.values && { ...entry.held?.values, ...one.values };
    return { request: one.request, change: { action: one.action, item, id, version: one.version, values: one.values }, sent, tries: 0, unreadable: 0 };
  }

  /** Does with the news of one item what `judge` says (intake.js), and answers what that was. */
  function takeOne(key, news) {
    const { item, id, floorId, version, saved, held, object, items, by, at } = news;
    let entry = entries.get(key);
    const open = entry ? openOf(entry) : null;
    const isDeletion = saved === null;
    // What another's addition makes, a new building's first floor, is no addition of the page's and no edit of the
    // person's while the store is not known to hold it.
    const isSecond = entry?.held === null && isBrought(key);
    const isAddition = entry?.held === null && !isSecond;
    // A deletion that was taken back is still the person's edit, though the page shows the item: values alone do not make
    // it as they wanted it.
    const isKeptDeletion = Boolean(entry?.kept && entry.object);
    const base = Math.max(entry?.theirs?.version ?? 0, entry?.held?.version ?? 0);
    const what = judge({
      isKnown: Boolean(entry),
      isGone: Boolean(entry) && (entry.isGone || GONE.includes(entry.stuck)),
      isNewer: isDeletion ? version >= base : version > base,
      isBusy: Boolean(entry) && (entry === onItsWay || looking.has(key)),
      isAddition,
      isDeletedHere: entry?.wanted === null,
      isDeletionWaiting: entry?.wanted === null && Boolean(entry.asked),
      isOpen: Boolean(open),
      isAsSent: Boolean(open) && sameValue(entry.wanted, open.sent),
      isEdited: !isSecond && entry?.object !== undefined && Boolean(entry.stuck || entry.kept || changeOf(entry)),
      isSame: isKeptDeletion ? isDeletion : isDeletion ? entry?.wanted === null : Boolean(entry?.wanted) && sameValue(entry.wanted, held.values),
      // Also of an item the page has nothing of: settings have their floor's or the project's identifier before they are added.
      isInUse: isInUse(entry ?? { item, id, floorId }),
      isDeletion,
    });
    // What the store holds of the item, for an edit that is kept from it.
    const theirs = { version, values: held?.values ?? null, by, at };
    // A floor's settings that went with their floor stay on the page with it, unless they are edited: taken from it, a
    // drawing's place, which no floor is without, would be added again (version 6 story 2.6).
    if (isDeletion && ITEM_KINDS[item].namedByFloor && goneFloors.has(id) && entry && entry.held && !open && !entry.stuck && !entry.kept && entry !== onItsWay && !looking.has(key) && !changeOf(entry)) {
      heard(entry, theirs);
      return 'ignore';
    }
    // Found stuck before a check said of it, by a reading or a refusal that names nobody (E04-REQ-34): the check still says
    // who and when. News that is older than what is known, or of the version that a refused edit was made on, which may be
    // the page's own save heard of late, changes nothing (`heard`).
    if (what === 'ignore' && entry?.stuck && (isDeletion || !GONE.includes(entry.stuck))) {
      heard(entry, theirs);
      // Also one that was set to just this while the news waited, when `take` could not settle it (E04-REQ-22).
      const { theirs: newest } = entry;
      if (!entry.asked && entry !== onItsWay && newest && isAsPageHas(entry, newest)) settleAs(entry, { version: newest.version, values: newest.values });
    }
    // An item that the page never had is deleted: that made room, on a floor that the check does not say (E05-REQ-05).
    if (what === 'ignore' && !entry && isDeletion) roomMade({ item, floorId });
    if (what === 'ignore' || what === 'wait') return what;
    if (saved) number(saved);
    if (what === 'add') {
      entry = newEntry({ item, id, floorId }, null);
      entries.set(key, entry);
      show(entry, object, { by, at }, held);
    } else if (what === 'show') {
      Object.assign(entry, { isGone: isDeletion, theirs: undefined, isToldOf: false });
      show(entry, object, { by, at }, held ?? null);
    } else if (what === 'read') {
      entry.asked = open;
      lookFor.delete(key);
      due.delete(key);
      decide(key, items, false, { by, at });
      if (isDeletion) {
        entry.isGone = true;
        // Deleted, and still on the page: nothing more of it is sent, no addition of the identifier either.
        if (entry.object) {
          entry.stuck ??= 'deletedSince';
          unsettled.add(key);
        }
      }
      if (entry.stuck) heard(entry, theirs);
    } else if (what === 'forget') {
      answered(entry);
      Object.assign(entry, { isGone: true, kept: null });
    } else if (what === 'used' || what === 'conflict') {
      // What may have been saved is not said to be refused.
      const since = entry.stuck === 'changedSince' || entry.stuck === 'deletedSince';
      const stuck = what === 'used' ? 'used' : isDeletion ? (since ? 'deletedSince' : 'deleted') : since ? 'changedSince' : 'changed';
      Object.assign(entry, { stuck, asked: null, isGone: isDeletion });
      heard(entry, theirs);
      unsettled.add(key);
    } else {
      // 'saved' and 'restore': the store has it as the person wants it, or the person's deletion of an addition is undone.
      const was = { held: entry.held };
      settleAs(entry, held ?? null);
      if (what === 'restore') show(entry, object, { by, at, isBack: true }, held, was);
      if (isDeletion) {
        if (entry.object) show(entry, null, { by, at }, null, was);
      } else if (isAddition) bring(entry, items, false);
    }
    // News of a deletion, whatever became of it here: the store held the item, so it has room for one more.
    if (isDeletion) roomMade(entry);
    return what;
  }

  /** The store holds `held` of the item, null for nothing, and that is as the person wants it: nothing of it is left to send. */
  function settleAs(entry, held) {
    answered(entry);
    leave(entry, () => true);
    entry.tried.clear();
    waiting.delete(itemKey(entry));
    Object.assign(entry, { held, isGone: held === null, refused: undefined, kept: null, isMarked: false, comingBack: false, theirs: undefined, isToldOf: false, unshown: undefined, triesBefore: 0, wasUnreadable: false, putBack: undefined });
  }

  /**
   * A reading told that the store holds `found` of an item that is stopped, or whose change the store refused, and that no
   * request is made or looked for of: saved where that is newer and just as the page has it (E05-REQ-03), else another's if it is newer (E05-REQ-02).
   */
  function takeFound(entry, found) {
    if (found.version > (entry.held?.version ?? 0) && isAsPageHas(entry, found)) settleAs(entry, found);
    else heard(entry, found);
  }

  /**
   * Judges the news that waits, and drops what is done with: in a microtask, as what calls here may be React's work, where
   * the page cannot draw at once.
   */
  const hasToJudge = () => newsKept.size > 0 || goneNews.length > 0 || placesOnPage().length > 0;
  const judgeKept = () => Promise.resolve().then(() => {
    if (!isOpen || isBroken || !hasToJudge()) return;
    drawNow();
    for (const [key, news] of newsKept) {
      if (takeOne(key, news) !== 'wait') newsKept.delete(key);
      // Not said of one that waits for a request: that may be the page's own save, heard of before its answer.
      else news.isForUse = !(looking.has(key) || (onItsWay && itemKey(onItsWay) === key));
    }
    // Floors and buildings after the items, so that a floor is judged when its items are (version 6 story 2.6).
    // One whose own addition is on its way, or is being looked for, waits for what becomes of that.
    const places = goneNews;
    const isBusy = ({ item, id }) => (onItsWay && itemKey(onItsWay) === itemKey({ item, id })) || looking.has(itemKey({ item, id }));
    goneNews = places.filter(isBusy);
    // What each was added with is taken before any of them is learned, as that changes what waits for it.
    const learned = places.filter(place => !isBusy(place)).map(place => ({ ...place, sent: madeAs(entries.get(itemKey(place))) }));
    for (const { item, id, by, at, sent } of learned) learnGone(item, id, { by, at }, sent);
    judgePlaces();
    tell();
  });
  const judgeSoon = () => { if (!isBroken && hasToJudge()) void judgeKept().then(run); };

  /**
   * Takes in what the store holds of the item whose request is open, `items` being all that a reading found there, or with
   * `isWhole` false what a check said, with `said`, `{ by, at }` of that check.
   */
  function decide(key, items, isWhole = true, said) {
    const entry = entries.get(key);
    const { request, change, sent, tries, unreadable, isUsed } = entry.asked;
    const found = items.find(item => itemKey(item) === key);
    // Whatever became of the change, the label of what the store holds is final.
    if (found) number(found);
    const now = found ? heldOf(found) : null;
    const wasSent = { ...entry.held?.values, ...change.values };
    // The request before, which was not made when the project was last read, has arrived since: that is this page's own too.
    // So is an item at version 1: only an addition of this page can have made it, as the page makes the identifier and the
    // server never lets one be used twice.
    const before = changesOf(entry, request);
    const additions = additionsOf(entry);
    // The only one of its kind has its floor's or the project's identifier: one there at version 1 is this page's own only with its values.
    // Nor at a later version, where nothing tells its values from another's who set the same (E05-REQ-04).
    const isAnothers = change.action === 'add' && isOnlyOne(entry.item) && now !== null
      && (now.version > 1 || (!sameValue(now.values, wasSent) && !additions.some(values => sameValue(now.values, values))));
    const isBefore = change.action === 'add' ? !isAnothers && now?.version === 1 : now?.version === (entry.held?.version ?? 0) + 1 && before.some(values => sameValue(now.values, { ...entry.held?.values, ...values }));
    let became = whatBecame(change, now?.version ?? null, now !== null && sameValue(now.values, wasSent));
    if (change.action === 'add' && now) bring(entry, items, isWhole);
    // Another's from the start when this page sent nothing that may have arrived, or when it was never changed since.
    if (isAnothers) became = additions.length === 0 || now.version === 1 ? 'changedFirst' : 'changedSince';
    // The deletion looked for says nothing of a change made before it: two versions on, one of those may be among them.
    if (change.action === 'delete' && became === 'changedFirst' && before.length && now.version > entry.held.version + 1) became = 'changedSince';
    const isUnreadable = unreadable >= UNREADABLE_MAX;
    const { wasUnreadable } = entry;
    takeReading(entry, now?.version ?? null, { request, isOfAddition: change.action === 'add' });
    Object.assign(answered(entry), { triesBefore: 0, wasUnreadable: false });
    // Just as the page has it: saved, whoever saved it (E05-REQ-03).
    if (now && ['changedFirst', 'changedSince', 'madeThenChanged'].includes(became) && isAsPageHas(entry, now)) {
      settleAs(entry, now);
      return;
    }
    if (isBefore && became !== 'made') {
      holdAs(entry, now);
      entry.refused = undefined;
      entry.tried.clear();
      waiting.add(key);
      return;
    }
    if (became === 'notMade') {
      if (isUsed) { entry.stuck = 'used'; heard(entry, { values: null }); return; }
      // Tried anew before, and the server still answered each time what the page cannot read: it does not take this.
      if (isUnreadable && wasUnreadable) { entry.refused = { values: sent, reason: REASONS.refused, isFull: false }; return; }
      Object.assign(entry, { triesBefore: Math.max(tries, 1), isRestarted: false, wasUnreadable: isUnreadable });
      waiting.add(key);
      return;
    }
    // What the reading found is another's, and the page's value stays on the version it was made on.
    if (became === 'changedFirst') { entry.stuck = 'changed'; heard(entry, now); return; }
    if (became === 'changedSince' || became === 'deletedSince') {
      entry.stuck = became;
      heard(entry, now ?? { values: null });
      // Found by a reading, the check that follows says nothing new: room is made here (E01-REQ-22).
      if (became === 'deletedSince') roomMade(entry);
      return;
    }
    if (change.action === 'delete') {
      Object.assign(entry, { held: null, refused: undefined, isGone: true, theirs: undefined });
      roomMade(entry);
      return;
    }
    // Made. What the page's own change made is the base of a later edit; what someone else made of it since is not.
    const isOwn = became === 'made' && now.version === (change.version ?? 0) + 1;
    // An addition found changed may be of an earlier sending with other values: what was sent last is then not in it.
    const isLater = !sameValue(entry.wanted, sent) || (became === 'madeThenChanged' && (isInUse(entry) || additionsOf(entry).some(values => !sameValue(values, sent))));
    // What the page shows was made on the version that its own change made: a later one is someone else's.
    holdAs(entry, isOwn ? now : { version: (change.version ?? 0) + 1, values: wasSent });
    if (!isOwn) {
      heard(entry, now);
      // Which of the additions made that version is not known, so a value that they were sent with differently counts as
      // the person's change also where the last one asked about had it so (E05-REQ-01: sent, and may have been saved).
      for (const values of additions) for (const [name, value] of Object.entries(values)) if (!sameValue(value, wasSent[name])) entry.tried.add(name);
    }
    entry.refused = undefined;
    if (isLater) {
      if (isOwn) { entry.tried.clear(); waiting.add(key); }
      // What is on the page may be what one of the additions left open saved.
      else entry.stuck = !isInUse(entry) && additionsOf(entry).some(values => sameValue(values, entry.wanted)) ? 'changedSince' : 'changed';
    } else if (became === 'madeThenChanged' && namesMissing(entry.item, now.values)) {
      // The store's own names a device that the page does not have: it is not shown in place of the page's.
      entry.stuck = 'changedSince';
    } else if (became === 'madeThenChanged') {
      entry.tried.clear();
      show(entry, ITEM_KINDS[entry.item].shown(found), said, now);
    } else {
      entry.tried.clear();
      // Saved, whatever became of it since with the same values: a later edit is made on the store's present version.
      holdAs(entry, now);
    }
  }

  /** The keys of the items to look for in the project now: once each when the person may no longer edit. */
  function toLookFor() {
    if (isBroken) return [];
    if (isBarred()) return [...unsettled].filter(key => entries.get(key).asked && !entries.get(key).asked.looked);
    if (!maySend() || lookFor.size === 0) return [];
    // One reading does for every request that is too old by now.
    return [...unsettled].filter(key => { const { asked } = entries.get(key); return asked && (lookFor.has(key) || isTooOld(asked.request)); });
  }

  /** Runs from a reading that failed while the person may not edit until the next may be asked for. */
  const lookWait = createWait(later, 'look');
  let failedLooks = 0;
  const lookAtOnce = () => { lookWait.drop(); failedLooks = 0; };

  /** Whether the item is on a floor: its content says whether the store holds it. A name is in every reading's lists. */
  const isOnFloor = ({ item, floorId }) => !ITEM_KINDS[item].isName && Boolean(floorId);

  /** Reads the project once for the open requests of the items `keys`, and returns a refusal that the page is to hear of. */
  async function lookForAll(keys) {
    let read;
    looking = new Set(keys);
    // The floors of every item in the list: what a reading finds is judged for all of them, not for those asked about alone.
    const floors = [...new Set([...unsettled, ...keys].map(key => entries.get(key)).filter(isOnFloor).map(({ floorId }) => floorId))];
    try {
      read = await look(floors);
    } catch {
      read = {};
    }
    looking = new Set();
    drawNow();
    const barred = isBarred() || read.isBarred || read.isGone;
    // Others' labels too: a guess on the page gives way to them.
    read.items?.forEach(number);
    for (const key of keys) {
      const entry = entries.get(key);
      const { asked } = entry;
      // An item of a floor that was not read is not taken for missing: it is looked for again (E06-REQ-08).
      if (read.items && (!isOnFloor(entry) || read.floors.has(entry.floorId))) {
        lookFor.delete(key);
        due.delete(key);
        const sentAs = madeAs(entry);
        decide(key, read.items);
        // A name is in every reading. One that the store had and has no more is of a deleted building or floor, which is
        // learned here, before a check says it: the window of the deleted place alone gives it up (`comparing`).
        if (ITEM_KINDS[entry.item].isName && ['deletedSince', 'used'].includes(entry.stuck)) learnGone(entry.item, entry.id, {}, sentAs);
      }
      else if (barred) Object.assign(asked, { looked: read.isGone ? 'gone' : 'failed', noAnswer: false });
      // It is looked for again once the queue goes on.
      else if (!read.refusal) {
        lookFor.delete(key);
        due.delete(key);
        Object.assign(asked, { isUnread: true, byLooking: true, noAnswer: Boolean(read.noAnswer) });
        tryLater(key, asked);
      }
    }
    if (read.items) {
      failedLooks = 0;
      for (const saved of read.items) {
        const entry = unsettled.has(itemKey(saved)) && !keys.includes(itemKey(saved)) ? entries.get(itemKey(saved)) : null;
        if (!entry || entry.asked || entry === onItsWay || GONE.includes(entry.stuck)) continue;
        const found = heldOf(saved);
        // Also a change that the store refused of just these values (E05-REQ-03). A refused addition is `meet`'s.
        if (entry.stuck || (entry.held && isRefused(entry) && isAsPageHas(entry, found))) takeFound(entry, found);
      }
      meet(read.items);
    }
    // The checks would have one that the person may not edit looked for every few seconds: it waits, longer each time.
    else if (barred && !read.isGone) lookWait.after(waitAfter(failedLooks++), () => {});
    if (read.isBack) stopped = stopped === 'access' ? null : stopped;
    else if (barred) stopped = 'access';
    else if (read.refusal) stopped = stopReason(read.refusal);
    tell();
    return read.refusal ?? null;
  }

  /**
   * Takes in the items of `items`, all that a reading found, that the page took the store to have nothing of: one of their
   * additions has arrived since, after the store had refused a later one say. So none is offered for removal, or said to
   * be refused as an addition, and what someone else did with it since is kept. One that a check has spoken of
   * (`isToldOf`) is passed over: the reading may be older than that, and the checks say what becomes of it.
   */
  function meet(items) {
    const named = new Set(items.map(itemKey));
    for (const key of unsettled) {
      const entry = entries.get(key);
      if (entry.held !== null || entry.isGone || entry.asked || entry.isToldOf || !entry.wanted || !named.has(key)) continue;
      // No request: what the page has stands for one, so that the reading is taken in by the same rules.
      entry.asked = { change: { action: 'add', values: entry.wanted }, sent: entry.wanted, tries: 0, unreadable: 0 };
      decide(key, items);
    }
  }

  /** Sends what is `found` (`next`), and returns the refusal that stopped the queue, if one did. */
  async function sendOne({ entry, change, asked }) {
    let sending = asked;
    if (!sending) {
      const toldBefore = told;
      let request = null;
      // The name of a new building's first floor goes with the building's addition, as it has none of its own.
      const key = change.action === 'add' && broughtBy(entry);
      try {
        request = await requestFor(key ? { ...change, brought: entries.get(key)?.wanted } : change);
      } catch {
        // Not made: nothing was sent.
      }
      // The queue acts on an entry that it still holds, and on no other: one taken out of `entries` while its request was
      // made, by whatever path, is done with. One on its way cannot be taken out (`letGo`, `judgePlaces`, `take`).
      if (entries.get(itemKey(entry)) !== entry) return null;
      if (request === null) {
        if (told === toldBefore) stopped = 'notSent';
        return null;
      }
      // Stopped meanwhile, edited, marked as the role went and came back, or its floor deleted: another change, or none, is
      // to be sent.
      if (entry.isMarked || entry.stuck || goneReason(entry) || !maySend() || !sameValue(changeOf(entry), change)) return null;
      sending = { request, change, sent: entry.wanted };
      // The store's answer to this sending counts from now on, not why a deletion was taken back.
      entry.kept = null;
      waiting.delete(itemKey(entry));
      if (change.action === 'change') for (const name of Object.keys(change.values)) entry.tried.add(name);
    }
    onItsWay = entry;
    entry.sending = sending;
    // A device on its way may no longer be removed.
    tell();
    try {
      // The page failed just now: the request does not go.
      if (isBroken) return null;
      const outcome = await send(sending.request, change);
      return settle(entry, sending, outcome) ? outcome : null;
    } catch {
      leftOpen(entry, sending, { isUnreadable: true });
      return null;
    } finally {
      onItsWay = null;
      entry.sending = null;
      // At once, for what the reply had taken in: a brought floor, which the page cannot have renamed before this.
      tell();
    }
  }

  async function run() {
    // `take` calls here as the new floor is drawn, before the old one's work is let go (`addAgain`).
    if (running || isHolding) return;
    running = true;
    try {
      while (isOpen) {
        // What waited for the answer that has come is judged before anything more goes, out of the caller's stack.
        if (newsKept.size > 0 || goneNews.length > 0) await judgeKept();
        const keys = toLookFor();
        const found = keys.length === 0 && maySend() ? next() : null;
        // `next` may have found one too old to be sent.
        if (keys.length === 0 && !found && toLookFor().length === 0) break;
        const refusal = keys.length ? await lookForAll(keys) : found ? await sendOne(found) : null;
        tell();
        // What the page does with it is the page's: a failure there is none of the queue's.
        if (refusal && isOpen) (async () => onStopped?.(refusal))().catch(() => {});
      }
    } catch {
      // Nothing above should fail. If it does, nothing more goes by itself, and what waits is not said to be on its way.
      stopped = 'notSent';
    } finally {
      running = false;
      tell();
    }
  }

  /** Goes on, and tells the page at once how the items stand then. */
  function start() {
    const going = run();
    tell();
    return going;
  }

  return {
    /** Takes the project as the page has it now, and sends what was edited. */
    take(project) {
      const here = new Set();
      const want = (entry, object, values) => {
        // As it was opened: nothing was edited. Nor is one that another's addition makes, while that is not saved.
        const opened = entry.object === undefined && (entry.held !== null || isBrought(itemKey(entry)));
        // The person's new edit of a marked item sends it, as any edit does.
        if (entry.isMarked && mayEdit() && !sameValue(values, entry.wanted)) entry.isMarked = false;
        Object.assign(entry, { last: object ?? entry.object, object, wanted: values, kept: null });
        // Set to what the store holds by now, as the last check said: saved (E04-REQ-22).
        const key = itemKey(entry);
        const theirs = savedOf(entry);
        if (theirs && entry.stuck && !entry.asked && entry !== onItsWay && !newsKept.has(key) && (values === null ? theirs.values === null : theirs.values !== null && sameValue(values, theirs.values))) {
          settleAs(entry, values === null ? null : { version: theirs.version, values: theirs.values });
        }
        if (opened) return;
        waiting.add(itemKey(entry));
        unsettled.add(itemKey(entry));
        goOn();
        stopIfGone(entry);
      };
      for (const { item, id, floorId, object } of itemsOf(project)) {
        const key = itemKey({ item, id });
        if (dropped.size && (dropped.has(key) || (item !== 'building' && dropped.has(itemKey({ item: 'floor', id: floorId }))))) continue;
        here.add(key);
        if (!entries.has(key)) entries.set(key, newEntry({ item, id, floorId }, null));
        const entry = entries.get(key);
        entry.comingBack = false;
        // What it took in itself is here already.
        if (entry.object === object) continue;
        const values = ITEM_KINDS[item].values(object);
        // What the page failed to show is there after all: no edit of the person's.
        if (entry.unshown?.wanted && sameValue(values, entry.unshown.wanted)) {
          Object.assign(entry, entry.unshown, { object, last: object, unshown: undefined });
          continue;
        }
        // Its label given, or a guess that gave way to one: no edit of the person's.
        const isNumbering = Boolean(entry.object) && (entry.object.label !== object.label || entry.object.provisional !== object.provisional) && sameValue(values, ITEM_KINDS[item].values(entry.object));
        // Nor is an object made anew with the values that it has, of an item that the page failed to show: it is stopped.
        if (isNumbering || (entry.unshown && sameValue(values, entry.wanted))) Object.assign(entry, { object, last: object });
        else want(entry, object, values);
      }
      const isOnPage = item => ({ id }) => !dropped.has(itemKey({ item, id }));
      pagePlaces = {
        buildings: (project.buildings ?? []).filter(isOnPage('building')).map(({ id }) => ({ id })),
        floors: project.floors.filter(isOnPage('floor')).map(({ id, buildingId }) => ({ id, buildingId })),
      };
      // Only what the page has shown can have been deleted on it, and not what it has yet to show again.
      const floors = new Set(project.floors.map(({ id }) => id));
      for (const [key, entry] of entries) {
        if (here.has(key) || entry.comingBack) continue;
        // So is what it failed to take away.
        if (entry.unshown?.wanted === null) Object.assign(entry, entry.unshown, { unshown: undefined });
        // Gone with its floor, which no person takes off the page while the store may hold what is on it: not deleted here.
        if (!ITEM_KINDS[entry.item].isName && entry.floorId && !floors.has(entry.floorId) && !isUnsent(entry)) { entry.object = undefined; continue; }
        if (!ITEM_KINDS[entry.item].isKept) { if (entry.object) want(entry, null, null); continue; }
        if (entry.held !== null || !isUnsent(entry) || entry.unshown) continue;
        for (const set of [entries, unsettled, waiting]) set.delete(key);
      }
      judgeSoon();
      return start();
    },
    /**
     * Takes in a whole answer of a check, `operations` as `latestOf` takes them (intake.js), in one step, and answers
     * whether it did: not once closed, and it throws once the page has failed to show something. What can fail on what the answer holds is done before anything is changed.
     */
    takeNews(operations) {
      if (!isOpen) return false;
      // Thrown, so that the check counts as one whose answer cannot be used (projects/newsChecks.js).
      if (isBroken) throw new Error('The page cannot show what others change.');
      const all = latestOf(operations);
      // Buildings and floors that were deleted are learned apart from the items' news, and after it.
      const isPlaceGone = ({ item, saved }) => saved === null && ITEM_KINDS[item].isName;
      const places = all.filter(isPlaceGone);
      // Nothing of what was taken off the page is taken up again, however late an answer tells of it.
      const news = all.filter(one => !isPlaceGone(one) && !dropped.has(itemKey(one)) && !(one.floorId && dropped.has(itemKey({ item: 'floor', id: one.floorId }))));
      const items = news.flatMap(({ saved }) => saved ?? []);
      /** The floors not loaded whose number of devices this news makes untrue (E06-REQ-17). */
      const counted = new Set();
      const ofPage = news.filter(({ item, id, floorId, saved }) => {
        if (!ITEM_KINDS[item].isName && floorId && notLoaded.has(floorId)) {
          if (item === 'device') counted.add(floorId);
          return false;
        }
        // A deletion says no floor: a device that the page does not have may have been on any of those not loaded.
        if (item === 'device' && saved === null && floorId === undefined && !entries.has(itemKey({ item, id }))) for (const floor of notLoaded) counted.add(floor);
        return true;
      });
      const ready = ofPage.map(one => ({ ...one, items, held: one.saved && heldOf(one.saved), object: one.saved && ITEM_KINDS[one.item].shown(one.saved) }));
      for (const one of ready) {
        // News that still waits is not replaced by older (E04-REQ-18).
        const kept = newsKept.get(itemKey(one));
        if (!kept || one.version > kept.version || (one.version === kept.version && kept.saved !== null)) newsKept.set(itemKey(one), one);
      }
      for (const { item, id, by, at } of places) {
        if (item === 'floor') goneFloors.add(id);
        goneNews.push({ item, id, by, at });
      }
      if (counted.size) onDeviceNews?.([...counted]);
      judgeSoon();
      return true;
    },
    /**
     * Takes in a floor that was not loaded, `floorItems` being everything that its reading found on it, and has the page
     * show it (`onFloor`, which draws at once), all in one step. Answers whether the floor is loaded then: not once closed.
     * It throws once the page has failed to show something, and what can fail on what the answer holds is done before
     * anything is changed. Not to be called inside work of the page's own, as `drawNow` is not.
     */
    load(floorId, floorItems) {
      if (!isOpen) return false;
      if (isBroken) throw new Error('The page cannot show a floor.');
      if (!notLoaded.has(floorId)) return true;
      // What is set and not yet drawn is an edit before the floor is there.
      drawNow();
      const ready = floorItems.map(saved => ({ saved, held: heldOf(saved) }));
      const added = [];
      for (const { saved, held } of ready) {
        const key = itemKey(saved);
        if (!entries.has(key)) { entries.set(key, newEntry(saved, held)); added.push(key); }
      }
      notLoaded.delete(floorId);
      if (!hand(onFloor, { floorId, items: floorItems })) {
        // The page may not have the floor: as if it had not been read. Nothing more is sent from it.
        notLoaded.add(floorId);
        for (const key of added) entries.delete(key);
        tell();
        throw new Error('The page cannot show a floor.');
      }
      // The labels of the floor's devices: a guess on the page gives way to them.
      ready.forEach(({ saved }) => number(saved));
      tell();
      return true;
    },
    /** An edit that was begun may have ended: what waited for it is judged (E04-REQ-25). */
    judgeNews() {
      if (isOpen) judgeSoon();
    },
    /**
     * The newest that was heard of an item where that is another than the person's value was made on, `theirs` as the head of
     * this file has it, or null. The page reads it with the rest of a comparison (`comparing`).
     */
    theirs: item => entries.get(itemKey(item))?.theirs ?? null,
    comparing,
    choose,
    letGo,
    addAgain,
    /**
     * The person's own deletion of a building or a floor was answered: it is learned as the news of a check is, and by the
     * same rules (version 6 story 2.6, part 4). `said` is `{ by, at }`, empty where someone else had deleted it. Resolves
     * once the page has been told.
     */
    placeDeleted({ item, id }, said = {}) {
      if (!isOpen || isBroken) return Promise.resolve();
      if (item === 'floor') goneFloors.add(id);
      goneNews.push({ item, id, ...said });
      return judgeKept().then(() => { void run(); });
    },
    /**
     * Whether the item is on a floor or in a building that was deleted, or is one; also a floor or building that has left
     * this page as deleted or let go, of which the page takes up nothing again (account/putBack.js).
     */
    hasGone(item) {
      const key = itemKey(item);
      const entry = entries.get(key);
      return gone.has(key) || dropped.has(key) || Boolean(entry && goneReason(entry));
    },
    /** Whether the item is on a floor or in a building that was deleted, or is one. */
    isOnDeleted: item => Boolean(entries.get(itemKey(item)) && goneReason(entries.get(itemKey(item)))),
    /** Whether something is begun with the item that is no edit yet, which keeps a press from doing anything. */
    inUse(item) {
      const entry = entries.get(itemKey(item));
      return Boolean(entry) && isInUse(entry);
    },
    /**
     * The person chooses to send what is marked (E03-REQ-13), each on the version it was made on. A deletion that was
     * refused for access has brought its item back: its line goes, and nothing is sent for it. One whose request has no
     * answer stays marked until the project has said what became of it.
     */
    sendAgain() {
      if (!mayEdit() || isBroken) return undefined;
      for (const key of unsettled) {
        const entry = entries.get(key);
        // Only what is listed as held: nothing on its way, without an answer or with another line of its own.
        if (entry === onItsWay || !markOf(entry).again) continue;
        entry.isMarked = false;
        if (entry.kept?.why === 'access') entry.kept = null;
      }
      goOn();
      return start();
    },
    /**
     * The page has read the person's role again (E03-REQ-39): what could not be looked for in the project while they may
     * not edit is looked for once more, after a wait since the last reading that failed (`waitAfter`).
     */
    lookAgain() {
      if (isBroken || lookWait.isWaiting()) return undefined;
      for (const key of unsettled) {
        const { asked } = entries.get(key);
        if (asked?.looked === 'failed') asked.looked = undefined;
      }
      return start();
    },
    /** The person pressed Save for `item` in its form. One that someone else changed or deleted stays as it is. */
    pressed(item) {
      const key = itemKey(item);
      if (!unsettled.has(key) || !mayEdit() || isBroken) return;
      const entry = entries.get(key);
      entry.refused = undefined;
      // Also one whose request is open: the press is the person's, as a new value would be.
      entry.isMarked = false;
      waiting.add(key);
      goOn();
    },
    /** Every value that the store holds of the item, or may come to hold: what is out of date is left out. */
    mayHold(item) {
      const entry = entries.get(itemKey(item));
      // Of a deleted floor or building, and of what was on it, nothing: its name is free (E06-REQ-49).
      if (!entry || goneReason(entry)) return [];
      const now = openSending(entry);
      // Once it holds the item, no earlier addition of it can arrive.
      // Of a kept edit put back with nothing newer heard of, the page shows what is saved.
      return [OUTDATED.includes(entry.stuck) ? null : entry.held?.values, savedOf(entry)?.values, newsKept.get(itemKey(item))?.held?.values, now?.sent, ...(entry.held ? [] : additionsOf(entry)), ...changesOf(entry, now?.request)].filter(Boolean);
    },
    /** What the store holds of the item, or null where the page does not know that: out of date, or a request for it open. */
    saved(item) {
      const entry = entries.get(itemKey(item));
      if (!entry || entry === onItsWay || entry.asked || OUTDATED.includes(entry.stuck) || goneReason(entry)) return null;
      return newestOf(entry)?.values ?? null;
    },
    isHeld: item => Boolean(entries.get(itemKey(item))?.held),
    /**
     * What the store holds of the item as the page knows it, `{ version, values }`, or null where it has nothing of it:
     * what it last took in, or keeps for later or beside an edit (E04-REQ-38).
     */
    known(item) {
      const key = itemKey(item);
      const entry = entries.get(key);
      // Of what was on a deleted floor the store holds nothing, whatever the page kept of it, as a drawing's place.
      if (entry?.isGone || GONE.includes(entry?.stuck) || (entry && goneReason(entry))) return null;
      const later = newsKept.has(key) ? newsKept.get(key).held : entry && newestOf(entry);
      return later ? { version: later.version, values: later.values } : null;
    },
    /** Whether news of the item still waits that is newer than what the page shows of it (account/putBack.js). */
    isBehind(item) {
      const key = itemKey(item);
      const waits = newsKept.get(key);
      return Boolean(waits?.held) && !(entries.get(key)?.held?.version >= waits.version);
    },
    /** Whether the item is in the list of unsaved items, or is to be. */
    isUnsaved: item => unsettled.has(itemKey(item)),
    /**
     * A kept edit of the item is about to be put on the page (version 6 story 2.3, story 7), `version` being the one it was
     * made on, `sent` its sendings that had no answer and `action` what it is (account/keptEdits.js). They enter the list by its rule: a change
     * or a deletion can arrive only while the item is at `version`, an addition while the store has nothing of it. The page
     * then shows the edit, and `take` finds it, on the version that the store holds as this page knows it. Which of the two
     * may be sent is judged before (account/putBack.js). Not to be called for an item in the list of unsaved items.
     */
    enter({ item, id, floorId }, { action: of, version, sent }) {
      const key = itemKey({ item, id });
      if (!entries.has(key)) entries.set(key, newEntry({ item, id, floorId }, null));
      const entry = entries.get(key);
      for (const values of sent) {
        const action = values === null ? 'delete' : version === null ? 'add' : 'change';
        const canArrive = action === 'add' ? entry.held === null : newestOf(entry)?.version === version;
        // Each with a request of its own, which only tells sendings apart.
        if (canArrive) list(entry, { request: {}, action, values, version: action === 'add' ? null : version, canArrive: true, isSought: false }, { isBehind: of === 'delete' });
      }
      // A value put back to what the store holds changes nothing on the page, where a sending of another may still arrive.
      if (entry.wanted && changesOf(entry).length) for (const set of [waiting, unsettled]) set.add(key);
    },
    /**
     * A kept edit whose item was changed since is about to be put on the page (version 6 story 2.5, E05-REQ-36, 37; the
     * table of conflict.js): it is an item in conflict from now on, and nothing of it is sent before the person chooses.
     * `version` is the one the edit was made on, null for the addition of settings that another added too (`asConflict` of
     * account/putBack.js); the rest is the entry's edit. What the page shows of the item now is what is saved. To be
     * called before the page shows the edit, and only for an item that the page holds and that is not in the list of
     * unsaved items.
     */
    enterConflict({ item, id }, { action: of, values = {}, sent, base, why }, version) {
      const key = itemKey({ item, id });
      const entry = entries.get(key);
      const saved = { version: entry.held.version, values: entry.held.values };
      const isSent = sent.some(Boolean) || why === 'changedSince';
      Object.assign(entry, {
        stuck: isSent ? 'changedSince' : 'changed',
        putBack: { version, base, names: Object.keys(values), sent, isDelete: of === 'delete' },
        // Made on none, as where two pages added it: the saved one is then another's.
        ...(version === null ? { held: null, theirs: saved } : { theirs: undefined }),
        kept: of === 'delete' ? { why: 'changed' } : null, refused: undefined,
        // A reading takes nothing for an addition of the page's that has arrived (`meet`).
        isToldOf: true,
      });
      unsettled.add(key);
    },
    /** Goes on after a refusal that stopped it. */
    resume() {
      goOn();
      return start();
    },
    /** The person is back on the page: the next `lookAgain` does not wait (`tryNow` says so too). */
    lookAtOnce,
    /**
     * The network is back, or the page is shown again (E03-REQ-08, 09): what waits for its next try is tried at once, and
     * the waits begin again. A request on its way is left as it is, and nothing is sent that was not to be.
     */
    tryNow() {
      lookAtOnce();
      const open = [...unsettled].map(key => entries.get(key));
      for (const entry of open) {
        if (entry.triesBefore) entry.isRestarted = true;
        if (entry.asked) entry.asked.tries = 0;
      }
      for (const entry of open) entry.wait?.now();
      return start();
    },
    /**
     * Whether the page has failed to show something, so that nothing more goes (`hand`): the one place that says it
     * (E05-REQ-06). `onFailed` only has the page draw itself again.
     */
    hasFailed: () => isBroken,
    /** Whether a request that it repeats by itself is without an answer. */
    isUnanswered: () => !isBroken && isOpen && !stopped && mayEdit() && [...unsettled].some(key => entries.get(key).asked?.noAnswer),
    open() {
      isOpen = true;
      return start();
    },
    /** Whether the store has nothing of the item, and nothing of it may still arrive. */
    isUnsent: item => isUnsent(entries.get(itemKey(item))),
    /** The values that the store holds of the item, or may come to hold, or null for one that it has nothing of. */
    stored(item) {
      const entry = entries.get(itemKey(item));
      if (isUnsent(entry)) return null;
      return keptValues(entry);
    },
    unsaved(item) {
      const key = itemKey(item);
      const entry = entries.get(key);
      if (!entry || !unsettled.has(key)) return null;
      const { object, wanted, kept } = entry;
      if (object === null) return { isDeleted: true };
      return { values: notStored(entry), page: wanted, deletionNotSaved: Boolean(kept) };
    },
    /**
     * Each unsaved edit as it is kept for another account (version 6 story 2.3, story 5), in the order of `onStates`: what
     * account/keptEdits.js calls an edit, but for a typed text, which the field has. A closed queue says it too, so that
     * the page can stop it first.
     */
    kept: () => [...unsettled].map(key => keptOf(entries.get(key))).filter(Boolean),
    /** What `kept` says of an item's kind, name, place and version, also of one that it has nothing to keep of. */
    describe: described,
    /** Whether `reason`, one of the names in `REASONS`, is what stopped it. */
    isStopped: reason => stopped === reason,
    /** It stays stopped, now for `reason`, one of the names in `REASONS`, as the page has found out since. */
    stopAs(reason) {
      if (!stopped) return;
      stopped = reason;
      tell();
    },
    /** Goes on if it was `reason`, one of the names in `REASONS`, that stopped it. */
    resumeFrom(reason) {
      return stopped === reason ? this.resume() : undefined;
    },
    /** What `mayEdit` answers has changed: looks once for what is open when it is no, and tells the page how the items stand. */
    mayEditChanged: start,
    /** Sends nothing more, and tells the page nothing more. */
    close() {
      isOpen = false;
    },
  };
}
