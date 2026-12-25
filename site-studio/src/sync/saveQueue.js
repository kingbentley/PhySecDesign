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
// - Refused by the store for another reason: the item is sent again, on the same version, as soon as its values are no
//   longer the refused ones, also when they were changed before the refusal came.
// - Refused before the store looked (a session that ended, a role that changed): the queue stops until `resume` or the
//   next edit, and keeps what it holds. So it does when a request cannot be made: nothing was sent. When either came
//   while that request was being made, it tries once more for it.
// - Anything that fails once a request may have gone counts as no answer.
//
// It tells the page which items are not saved, and how each stands (`onStates`). It keeps nothing in the browser and
// shows nothing.
import { ITEM_KINDS, itemsIn } from './itemKinds.js';
import { SAVING, UNSAVED, itemKey } from './saveState.js';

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

/**
 * The queue for a project opened with `items`. `requestFor(change)` resolves to the request that makes a change, and
 * `send(request, change)` to its outcome, as `changeOutcome` of projects/projectChanges.js has it. Nothing is sent
 * before `open()`, after `close()` or while `mayEdit()` is false. `onStopped(outcome)` hears of a refusal that stopped it.
 * `onStates(rows)` hears of every item not saved each time that list changes: `{ item, id, floorId, state }`, the item
 * edited first coming first. An item that is not in it is as the store holds it.
 */
export function createSaveQueue({ items, requestFor, send, mayEdit = () => true, onStopped, onStates }) {
  /**
   * Each item by its key: `object` as the page last had it (null once it is gone, undefined before it was seen),
   * `wanted`, its values there (null for a deletion), `held`, what the store holds as this page knows it (null for
   * nothing), `refused`, `{ values }` the store refused, and `stuck`, why nothing more of it is sent: 'changed' or
   * 'deleted' by someone else, or 'unanswered', with the `request` that got no answer.
   */
  const entries = new Map(items.map(saved => [itemKey(saved), { item: saved.item, id: saved.id, floorId: saved.floorId, object: undefined, wanted: null, held: heldOf(saved), stuck: null }]));
  /** The keys of the items edited since they were last sent, the first edited first. */
  let waiting = new Set();
  /** The keys of the items edited and not known to be saved, and the item on its way. */
  const unsettled = new Set();
  let onItsWay = null;
  let toldRows = '';
  let [isOpen, stopped, running] = [false, false, false];
  /** How often it was told to go on, by an edit or by `resume`. */
  let told = 0;

  function goOn() {
    stopped = false;
    told += 1;
  }

  const maySend = () => isOpen && !stopped && mayEdit();

  /**
   * How an item stands: null when the page shows what the store holds, SAVING while its edit is on its way or waits its
   * turn, and UNSAVED for everything else, whatever the reason, so that nothing unforeseen passes for saved.
   */
  function stateOf(key, entry) {
    if (entry === onItsWay) return SAVING;
    if (entry.stuck) return UNSAVED;
    if (!changeOf(entry)) return null;
    const refused = entry.refused && sameValue(entry.refused.values, entry.wanted);
    return waiting.has(key) && !refused && maySend() ? SAVING : UNSAVED;
  }

  /** Tells the page how the items stand, when that has changed. */
  function tell() {
    if (!isOpen) return;
    const rows = [];
    for (const key of unsettled) {
      const entry = entries.get(key);
      const state = stateOf(key, entry);
      if (state) rows.push({ item: entry.item, id: entry.id, floorId: entry.floorId, state });
      else unsettled.delete(key);
    }
    const now = JSON.stringify(rows);
    if (now === toldRows) return;
    toldRows = now;
    onStates?.(rows);
  }

  /** The next item to send and its change. Items with nothing to send leave the queue; those that are stuck stay. */
  function next() {
    for (const key of waiting) {
      const entry = entries.get(key);
      if (entry.stuck) continue;
      const change = entry.refused && sameValue(entry.refused.values, entry.wanted) ? null : changeOf(entry);
      if (change) return { entry, change };
      waiting.delete(key);
    }
    return null;
  }

  /** Takes an outcome in, and returns whether it stopped the queue. */
  function settle(entry, change, sent, request, outcome) {
    const saved = outcome.kind === 'saved' && (change.action === 'delete' || outcome.items.items.find(item => itemKey(item) === itemKey(change)));
    if (saved) {
      entry.held = change.action === 'delete' ? null : heldOf(saved);
      entry.refused = undefined;
    } else if (outcome.kind !== 'refused') {
      Object.assign(entry, { stuck: 'unanswered', request });
    } else if (outcome.code === 'item_changed') {
      entry.stuck = 'changed';
    } else if (outcome.code === 'item_not_found' && change.action === 'delete') {
      entry.held = null;
    } else if (outcome.code === 'item_not_found' && change.action === 'change') {
      entry.stuck = 'deleted';
    } else if (outcome.settled || outcome.expired) {
      entry.refused = { values: sent };
    } else {
      stopped = true;
      waiting = new Set([itemKey(entry), ...waiting]);
      return true;
    }
    return false;
  }

  async function run() {
    if (running) return;
    running = true;
    try {
      for (let found; maySend() && (found = next());) {
        const { entry, change } = found;
        const toldBefore = told;
        let request;
        try {
          request = await requestFor(change);
        } catch {
          if (told !== toldBefore) continue;
          stopped = true;
          break;
        }
        if (!maySend()) break;
        // Edited while the request was being prepared: another change, or none, is to be sent.
        if (!sameValue(changeOf(entry), change)) continue;
        const { wanted: sent } = entry;
        waiting.delete(itemKey(entry));
        onItsWay = entry;
        let refusal = null;
        try {
          const outcome = await send(request, change);
          if (settle(entry, change, sent, request, outcome)) refusal = outcome;
        } catch {
          Object.assign(entry, { stuck: 'unanswered', request });
        }
        onItsWay = null;
        tell();
        // What the page does with it is the page's: a failure there is none of the queue's.
        if (refusal && isOpen) (async () => onStopped?.(refusal))().catch(() => {});
      }
    } catch {
      // Nothing above should fail. If it does, nothing more goes by itself, and what waits is not said to be on its way.
      stopped = true;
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
        Object.assign(entry, { object, wanted: values });
        if (opened) return;
        waiting.add(itemKey(entry));
        unsettled.add(itemKey(entry));
        goOn();
      };
      for (const { item, id, floorId, object } of itemsIn(project)) {
        const key = itemKey({ item, id });
        here.add(key);
        if (!entries.has(key)) entries.set(key, { item, id, floorId, object: undefined, wanted: null, held: null, stuck: null });
        const entry = entries.get(key);
        if (entry.object !== object) want(entry, object, ITEM_KINDS[item].values(object));
      }
      // Only what the page has shown can have been deleted on it.
      for (const [key, entry] of entries) if (entry.object && !here.has(key)) want(entry, null, null);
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
