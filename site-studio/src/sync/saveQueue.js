// The page's queue of edits to a shared project's items (story 2.2; AD-5). It is given the project each time the page's
// state changes, compares each item with what the store holds, and sends what differs. So every edit is sent, whichever
// control made it, and a control needs no code of its own for that. Buildings and floors are saved by their form
// (projects/projectChanges.js) and are not seen here.
//
// - One operation is on its way at a time, in the order the items were edited, each with one item: an addition with all
//   its values, a change with the changed values alone, or a deletion.
// - An item edited while its save is on its way is sent again once that is saved, on the version the save made.
// - The version sent is only ever one this page's own saves made, or the one it opened with, never the current one a
//   refusal names: an edit sent on that would write over what someone else did.
// - Refused because someone else changed or deleted the item, or not answered: nothing more of that item is sent. The
//   page keeps the person's value.
// - Answered that the server is updating, or cannot open its data yet: that is no refusal, and does not say either that
//   nothing was made. The same request is sent again by itself until it is answered (`sendLater`). Later edits of the item
//   wait for that.
// - Refused by the store for another reason: the item is sent again, on the same version, as soon as its values are no
//   longer the refused ones, also when they were changed before the refusal came. One refused because a floor or the
//   project is full goes again as it is once a deletion of this page has made room there.
// - A deletion that is refused, or that may not be sent any more, is taken back: the page is given the item again
//   (`onPutBack`), and it counts as not saved until the person changes or deletes it. An item that is not in the store,
//   as its addition was refused or never sent or someone else deleted it, is gone with its deletion, and nothing is sent.
// - Refused before the store looked (a session that ended, a role that changed): the queue stops until `resume` or the
//   next edit, and keeps what it holds. So it does when a request cannot be made: nothing was sent. When either came
//   while that request was being made, it tries once more for it.
// - Anything that fails once a request may have gone counts as no answer.
//
// It tells the page which items are not saved, how each stands and why (`onStates`). It keeps nothing in the browser and
// shows nothing.
import { ITEM_KINDS, itemsIn } from './itemKinds.js';
import { SAVING, UNSAVED, itemKey } from './saveState.js';
import { REASONS, refusalReason, stopReason } from './unsavedReasons.js';

/** How long after an answer that settled nothing the same request goes again: the first times, and every time after. */
const AGAIN_AFTER_MS = [2000, 5000, 15000];
const AGAIN_EVERY_MS = 30000;

/** A number that JSON cannot carry (NaN) goes as null. */
const asSent = value => (typeof value === 'number' && !Number.isFinite(value) ? null : value);

/** Whether two values are the same as JSON carries them. */
function sameValue(left, right) {
  const [a, b] = [asSent(left), asSent(right)];
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameValue(a[key], b[key]));
}

/** What the store holds of an item it answered, its values read as the page's own are, so that the two compare. */
const heldOf = saved => ({ version: saved.version, values: ITEM_KINDS[saved.item].values(ITEM_KINDS[saved.item].shown(saved)) });

/** The change that takes an item from what the store holds to what the page shows, or null when there is none to make. */
function changeOf({ item, id, floorId, wanted, held }) {
  if (held === null) return wanted && { action: 'add', item, id, floorId, values: wanted };
  if (wanted === null) return { action: 'delete', item, id, version: held.version };
  const changed = Object.entries(wanted).filter(([key, value]) => !sameValue(value, held.values[key]));
  return changed.length ? { action: 'change', item, id, version: held.version, values: Object.fromEntries(changed) } : null;
}

/** What the queue knows of an item before the page has shown it, `held` being what the store holds of it. */
const newEntry = ({ item, id, floorId }, held) => ({ item, id, floorId, object: undefined, last: undefined, wanted: null, held, refused: undefined, stuck: null, asked: null, kept: null, comingBack: false });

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
 * `later(run, ms)` is the clock.
 */
export function createSaveQueue({ items, requestFor, send, mayEdit = () => true, onStopped, onStates, onPutBack, later = (run, ms) => setTimeout(run, ms) }) {
  /**
   * Each item by its key:
   * - `object` as the page last had it (null once it is gone, undefined before it was seen), and `last`, the one before it
   *   was gone;
   * - `wanted`, its values there (null for a deletion), and `held`, what the store holds as this page knows it (null for
   *   nothing);
   * - `refused`, `{ values, reason, isFull }` the store refused, `isFull` when it was for how many there are already;
   * - `stuck`, why nothing more of it is sent: 'changed' or 'deleted' by someone else, or with the answer still open
   *   'unanswered', 'updating' or 'data'. `asked` is then the request that is open, which may have been made whatever the
   *   answer was: `{ request, change, sent, tries }`, `tries` being how often it was to be sent again;
   * - `kept`, the reason why its deletion was taken back, and `comingBack` until the page shows it again.
   *
   * They stay in the order of their floors' lists, to which the page adds at the end.
   */
  const entries = new Map(items.map(saved => [itemKey(saved), newEntry(saved, heldOf(saved))]));
  /** The keys of the items edited since they were last sent, the first edited first. */
  let waiting = new Set();
  /** The keys of the items whose open request is to be sent again now. */
  const due = new Set();
  /** The keys of the items edited and not known to be saved, and the item on its way. */
  const unsettled = new Set();
  let onItsWay = null;
  let toldRows = '';
  let [isOpen, running] = [false, false];
  /** Why the queue stopped, one of the names in `REASONS`, or null. */
  let stopped = null;
  /** How often it was told to go on, by an edit or by `resume`. */
  let told = 0;

  function goOn() {
    stopped = null;
    told += 1;
  }

  const maySend = () => isOpen && !stopped && mayEdit();
  /** Whether the person may no longer edit, as the page says or as a refusal did. */
  const isBarred = () => stopped === 'access' || !mayEdit();
  const isRefused = ({ refused, wanted }) => Boolean(refused) && sameValue(refused.values, wanted);

  /**
   * How an item stands: null when the page shows what the store holds, SAVING while its edit is on its way or waits its
   * turn, and UNSAVED for everything else, whatever the reason, so that nothing unforeseen passes for saved.
   */
  function stateOf(key, entry) {
    // First: a request sent again does not make the item look as if all were well.
    if (entry.stuck) return UNSAVED;
    if (entry === onItsWay) return SAVING;
    if (!changeOf(entry)) return entry.kept ? UNSAVED : null;
    return waiting.has(key) && !isRefused(entry) && maySend() ? SAVING : UNSAVED;
  }

  /** Why an Unsaved item is not saved. */
  function reasonOf(entry) {
    const { stuck, asked } = entry;
    if (asked && maySend()) return stuck === 'unanswered' && asked.tries ? REASONS.unansweredAgain : REASONS[stuck];
    // Nothing is sent again now. What may have been made is not said to be refused.
    if (asked) return REASONS.unanswered;
    if (stuck) return REASONS[stuck];
    // Before the deletion's: this is what the person has to correct.
    if (isRefused(entry)) return entry.refused.reason;
    // An edit of its own that still waits has the present reason.
    if (entry.kept && !(waiting.has(itemKey(entry)) && changeOf(entry))) return entry.kept;
    return REASONS[!mayEdit() ? 'access' : stopped ?? 'unanswered'];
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
      if (stuck === 'deleted') Object.assign(entry, { held: null, stuck: null });
      if (asked && (asked.change.action === 'delete' || !isBarred())) continue;
      if (entry.held === null && !asked) continue;
      const reason = stuck === 'changed' ? REASONS.changed : refused?.values === null ? refused.reason : isBarred() ? REASONS.access : null;
      if (reason === null) continue;
      // What the store refused of its values stays refused.
      Object.assign(entry, { object: last, wanted: ITEM_KINDS[entry.item].values(last), refused: refused?.values === null ? undefined : refused, kept: reason, comingBack: true });
      // An edit made before the deletion, which went in its place, is still to be sent.
      if (!entry.stuck && !isRefused(entry) && changeOf(entry)) waiting.add(key);
      const all = [...entries.values()];
      const after = all.slice(all.indexOf(entry) + 1).filter(({ item, floorId }) => item === entry.item && floorId === entry.floorId).map(({ id }) => id);
      back.push({ item: entry.item, id: entry.id, floorId: entry.floorId, object: last, after });
    }
    return back;
  }

  /** Tells the page how the items stand, when that has changed. */
  function tell() {
    if (!isOpen) return;
    const back = takeBackDeletions();
    const rows = [];
    for (const key of unsettled) {
      const entry = entries.get(key);
      const state = stateOf(key, entry);
      if (!state) { unsettled.delete(key); continue; }
      rows.push({
        item: entry.item, id: entry.id, floorId: entry.floorId, state,
        ...(state === UNSAVED ? { reason: reasonOf(entry) } : {}),
        ...(entry.object === null ? { deleted: ITEM_KINDS[entry.item].about(entry.last) } : {}),
      });
    }
    const now = JSON.stringify(rows);
    if (now !== toldRows) {
      toldRows = now;
      onStates?.(rows);
    }
    if (back.length) onPutBack?.(back);
  }

  /** The next request to send: one that is sent again, or the change of an edited item. Items with nothing to send leave the queue; those that are stuck stay. */
  function next() {
    for (const key of due) {
      due.delete(key);
      const entry = entries.get(key);
      if (entry.asked) return { entry, asked: entry.asked, change: entry.asked.change };
    }
    for (const key of waiting) {
      const entry = entries.get(key);
      if (entry.stuck) continue;
      const change = isRefused(entry) ? null : changeOf(entry);
      if (change) return { entry, change };
      waiting.delete(key);
    }
    return null;
  }

  /** Has the open request `asked` of the item sent again after a while. */
  function sendLater(key, asked) {
    const ms = AGAIN_AFTER_MS[asked.tries] ?? AGAIN_EVERY_MS;
    asked.tries += 1;
    later(() => {
      if (entries.get(key).asked !== asked) return;
      due.add(key);
      void run();
    }, ms);
  }

  /**
   * It is not known whether the request was made: it got no answer, or with `again` ('updating' or 'data') one that lets it
   * be sent again.
   */
  function leftOpen(entry, { request, change, sent }, again) {
    const asked = { request, change, sent, tries: entry.asked?.tries ?? 0 };
    Object.assign(entry, { stuck: again ?? 'unanswered', asked });
    // One that got no answer is sent again only when it was being sent again already (the rest is story 4's).
    if (again || asked.tries) sendLater(itemKey(entry), asked);
  }

  /**
   * A deletion of `gone` was made: what the store refused because there were too many is sent again, the first edited first.
   * It counts by kind, on each floor or in the project (`limit` of itemKinds.js).
   */
  function roomMade(gone) {
    const { per } = ITEM_KINDS[gone.item].limit;
    const freed = [...unsettled].filter(key => {
      const { item, floorId, refused } = entries.get(key);
      return refused?.isFull && item === gone.item && (per === 'project' || floorId === gone.floorId);
    });
    for (const key of freed) entries.get(key).refused = undefined;
    waiting = new Set([...freed, ...waiting]);
  }

  /** Takes an outcome in, and returns whether it stopped the queue. */
  function settle(entry, sending, outcome) {
    const { change, sent } = sending;
    const key = itemKey(entry);
    const saved = outcome.kind === 'saved' && (change.action === 'delete' || outcome.items.items.find(item => itemKey(item) === itemKey(change)));
    if (!saved && outcome.kind !== 'refused') {
      leftOpen(entry, sending, outcome.again);
      return false;
    }
    if (!saved && !outcome.settled && entry.asked) {
      // It says nothing of the sendings before. Unless the request is too old, the same one goes again once it may.
      entry.stuck = 'unanswered';
      if (outcome.expired) { entry.asked.tries = 0; return false; }
      due.add(key);
      stopped = stopReason(outcome);
      return true;
    }
    const held = saved && change.action !== 'delete' ? heldOf(saved) : null;
    Object.assign(entry, { stuck: null, asked: null });
    // The store's answer to an edit of an item whose deletion was taken back is what counts from then on.
    if (saved || outcome.settled) entry.kept = null;
    if (saved) {
      Object.assign(entry, { held, refused: undefined });
    } else if (outcome.code === 'item_changed') {
      entry.stuck = 'changed';
    } else if (outcome.code === 'item_not_found' && change.action === 'delete') {
      entry.held = null;
    } else if (outcome.code === 'item_not_found' && change.action === 'change') {
      entry.stuck = 'deleted';
    } else if (outcome.settled || outcome.expired) {
      entry.refused = { values: sent, reason: refusalReason(outcome, { item: entry.item, values: sent }), isFull: outcome.code === 'item_limit' };
    } else {
      stopped = stopReason(outcome);
      waiting = new Set([key, ...waiting]);
      return true;
    }
    if (change.action === 'delete' && entry.held === null) roomMade(entry);
    return false;
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      for (let found; maySend() && (found = next());) {
        const { entry, change } = found;
        let sending = found.asked;
        if (!sending) {
          const toldBefore = told;
          let request;
          try {
            request = await requestFor(change);
          } catch {
            if (told !== toldBefore) continue;
            stopped = 'notSent';
            break;
          }
          if (!maySend()) break;
          // Edited while the request was being prepared: another change, or none, is to be sent.
          if (!sameValue(changeOf(entry), change)) continue;
          sending = { request, change, sent: entry.wanted };
          waiting.delete(itemKey(entry));
        }
        onItsWay = entry;
        let refusal = null;
        try {
          const outcome = await send(sending.request, change);
          if (settle(entry, sending, outcome)) refusal = outcome;
        } catch {
          leftOpen(entry, sending);
        }
        onItsWay = null;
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
        // As it was opened: nothing was edited.
        const opened = entry.object === undefined && entry.held !== null;
        Object.assign(entry, { last: object ?? entry.object, object, wanted: values, kept: null });
        if (opened) return;
        waiting.add(itemKey(entry));
        unsettled.add(itemKey(entry));
        goOn();
      };
      for (const { item, id, floorId, object } of itemsIn(project)) {
        const key = itemKey({ item, id });
        here.add(key);
        if (!entries.has(key)) entries.set(key, newEntry({ item, id, floorId }, null));
        const entry = entries.get(key);
        entry.comingBack = false;
        if (entry.object !== object) want(entry, object, ITEM_KINDS[item].values(object));
      }
      // Only what the page has shown can have been deleted on it, and not what it has yet to show again.
      for (const [key, entry] of entries) if (entry.object && !here.has(key) && !entry.comingBack) want(entry, null, null);
      return start();
    },
    /** Goes on after a refusal that stopped it. */
    resume() {
      goOn();
      return start();
    },
    open() {
      isOpen = true;
      return start();
    },
    /** What `mayEdit` answers has changed: tells the page how the items stand now. */
    tell,
    /** Sends nothing more, and tells the page nothing more. */
    close() {
      isOpen = false;
    },
  };
}
