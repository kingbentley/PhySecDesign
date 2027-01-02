// What "Put back" does with each kept edit (version 6 story 2.3, story 7; E03-REQ-31, 33, 34, 35, 37, 40; INV-2, INV-3,
// INV-5): one pure function decides it (`decidePutBack`), and one puts the edits back (`putBackKept`). No React and no
// DOM, so that any order of events can be run against them (tests/put-back.test.mjs, server-tests/put-back-random.test.ts).
//
// Each kept edit of the project is judged by the entry, the project as the page has it, the page's own unsaved edits and
// the other kept edits. What the store holds of an item, `now`, is what the page knows of it: what it last took in or keeps
// back (`known` of sync/saveQueue.js; version 6 story 2.4, E04-REQ-38). "The page was opened" below is when the last check
// that it took in whole was sent, or, before one, its reading. The store's check of the version is what holds in the end,
// so an edit goes on
// the version it was made on, or on the next where this person's own unanswered save made that: never on a newer one
// because the page happens to know it. The first row that fits is taken:
//
// | The kept edit                                                                          | Outcome |
// | a half-typed text alone; a deletion that was refused and taken back (`deletionNotSaved`) | copy    |
// | a change of no value                                                                    | copy    |
// | its floor, or the building of a floor that it adds, was deleted (E06-REQ-66)            | floorDeleted, buildingDeleted |
// | its floor is in the project and not loaded (version 6 story 2.6, E06-REQ-27)            | notLoaded |
// | the page has an unsaved edit of the item                                                | mine    |
// | the store holds it as made, and nothing sent without an answer can still make it other  | saved   |
// | a later kept edit of the item is put back, or was saved after all                       | later, or laterSaved |
// | a later kept edit of the item could not be taken out of the browser                     | left    |
// | `why` says that the item is gone, or says that it changed and the store has nothing of it | deleted |
// | `why` says that someone else changed it, or that it was since it was sent            | conflict |
// | an addition, and the store has nothing of the item                                      | put     |
// | an addition, the store has at version 1 just what was sent: it arrived                  | put, as a change |
// | a deletion of an addition that had no answer, and the store has nothing of it           | absent  |
// | such a deletion, the store has at version 1 just what was sent                          | put     |
// | the store has nothing of the item, and the page was opened before the edit was kept, or an addition of the page's may still arrive | stale |
// | the store has nothing of the item                                                       | deleted |
// | the store has it at the kept version                                                    | put     |
// | the store has it at the next one, and it is `base` with one of `sent` over it           | put, on that one |
// | the store has it at an earlier version: the page is older than the edit                 | stale   |
// | any other                                                                               | conflict |
//
// 'conflict' (version 6 story 2.5, E05-REQ-36, 37): the edit goes on the page as an item in conflict (`enterConflict` of
// the queue), with nothing sent, and is compared and ended like any other. It takes the place of what the version the edit
// was made on says: the kept `version`, or 1 for an addition, which is the version that it made; none for the addition of
// settings or of a drawing's place that another added too. Where the store is not known to have a newer version than that,
// or news of the item still waits to be shown, there is nothing to compare with, and the edit stays as `changed`.
//
// An edit that would go as a change or a deletion, of an item whose newer news still waits to be shown (in use), is
// `stale` too: the page would send it on the older version.
//
// That the store has nothing of an item is taken from the page only where it can know: not where it was opened before the
// edit was kept, as the item may have been made since, nor while an addition that the page sent may still arrive. Such an
// edit is `stale`, never called saved or deleted, unless the entry itself says that it was found deleted. Of an addition
// the store says it, by the identifier.
//
// An edit of a floor that is not loaded is not judged: the page does not know what is on it, and would take an item that
// is there for one that was deleted or saved. "Put back" has those floors read first (KeptNotices.jsx), so the row says
// that only of a floor that could not be loaded. The name of a building or a floor needs no floor.
//
// A floor is taken to be deleted where the queue has learned of it, or where the project has it no more, no kept addition
// makes it, and the page was read after the edit was kept (version 6 story 2.6, part 5). Nothing of an edit there is put
// back or called saved: it stays, to be copied or discarded. A building likewise, of a kept new floor in it.
//
// A change, an addition or a conflict that would be put back is left after all where what it belongs to is neither on the page nor
// among the kept additions that are put back: `noPlace` (its floor, its building, a device that it names, or for a
// change the item itself); and a new building or floor where the project holds as many as it can: `noRoom`.
//
// "Saved" asks each value of the edit, so of an addition all of them. Of a change at the kept version it also asks that
// every sending without an answer would make those values, as one that would not may still arrive; the edit is then put
// back, and goes. A deletion is saved when the store has nothing of the item, but not one of an addition that had no
// answer: that may still arrive.
//
// A value that belongs together (`together` of sync/itemKinds.js) is put back as it was kept; of an entry that holds only a
// part of one, the rest is the saved one's (E05-REQ-39). Where the two parts do not make an item that the page can read,
// the edit stays (`unfit`).
//
// Of an edit that is put back or was saved, the half-typed texts stay in its entry, and that the item's deletion was not
// saved where the edit says so (`leftBehind`).
import { BUILDINGS_MAX, FLOORS_MAX } from '../../shared/projectLimits.ts';
import { DEVICE_PREFIXES } from '../../shared/deviceRules.ts';
import { isLoaded } from '../floorLoaded.js';
import { withAdded, withName } from '../projects/sharedProject.js';
import { ITEM_KINDS, everyItemIn, isOnlyOne, objectOf, withItem, withPlaced } from '../sync/itemKinds.js';
import { sameValue } from '../sync/sameValue.js';
import { itemKey } from '../sync/saveState.js';
import { savedSubjects } from './keptText.js';

/** Why nothing of an edit is sent that was kept as one of these (account/keptEdits.js). */
const OUTDATED = ['changed', 'changedSince', 'deleted', 'deletedSince', 'used'];
/** Whether `why` says that the edit's own sending was found deleted, so that it was saved where it is a deletion. */
const GONE_SINCE = ['deletedSince', 'used'];

export const rowId = ({ key, item, id }) => `${key}|${item}|${id}`;

const RANKS = [0, 1, 2, 3];
/**
 * A building with its first floor goes first, then floors, then devices, then the rest, among it what names them: of each
 * item of `rows` by key. All the edits of one item go at the place of its addition, so that the latest of them is first.
 */
function ranksOf(rows) {
  const ranks = new Map();
  for (const { edit } of rows) {
    const rank = edit.action === 'add' ? { building: 0, floor: 1, device: 2 }[edit.item] ?? 3 : 3;
    ranks.set(itemKey(edit), Math.min(rank, ranks.get(itemKey(edit)) ?? 3));
  }
  return ranks;
}

/** Whether `values`, the edit's, are all as `other` has them. */
const hasAll = (other, values) => Object.entries(values).every(([name, value]) => sameValue(other[name], value));

/** Whether the store, holding `now` of the item, holds the edit as it was made (E03-REQ-34). */
function isHeldAsMade({ action, version, values, sent, why }, now, isUnsure) {
  if (action === 'delete') return now === null && (GONE_SINCE.includes(why) || (version !== null && !isUnsure));
  if (!now || Object.keys(values).length === 0 || !hasAll(now.values, values)) return false;
  if (action === 'add') return true;
  if (now.version !== version) return now.version > version;
  // At the version it was made on: whatever was sent may still arrive.
  return sent.every(each => each !== null && hasAll({ ...values, ...each }, values));
}

/**
 * What the version of `now` allows, for an edit that the store does not hold as made and that no earlier rule settles:
 * `{ outcome: 'put', action, version }`, or another outcome of the table.
 */
function byVersion({ action, version, sent, base }, now, isUnsure) {
  const put = (as, on) => ({ outcome: 'put', action: as, version: on });
  /** Whether the item is just what one of the sendings made of `before`. */
  const isSent = before => sent.some(each => each !== null && sameValue(now.values, { ...before, ...each }));
  if (action === 'add') {
    if (!now) return put('add', null);
    return now.version === 1 && isSent({}) ? put('change', 1) : { outcome: 'changed' };
  }
  if (!now && isUnsure) return { outcome: 'stale' };
  if (version === null) {
    if (!now) return { outcome: 'absent' };
    return now.version === 1 && isSent({}) ? put(action, 1) : { outcome: 'changed' };
  }
  if (!now) return { outcome: 'deleted' };
  if (now.version === version) return put(action, version);
  if (now.version === version + 1 && base && isSent(base)) return put(action, now.version);
  return { outcome: now.version < version ? 'stale' : 'changed' };
}

/** What becomes of an edit whose item the store holds, as `now`, changed by someone else since (the head of this file). */
function asConflict({ item, action, version }, now) {
  const as = action === 'delete' ? 'delete' : 'change';
  if (action === 'add' && isOnlyOne(item)) return { outcome: 'conflict', action: as, version: null };
  const on = version ?? 1;
  return now.version > on ? { outcome: 'conflict', action: as, version: on } : { outcome: 'changed' };
}

/** What the project has, by which a place is judged: `items` by key, and the floors, buildings and each device's floor. */
function placesOf(project) {
  const items = new Set(everyItemIn(project).map(itemKey));
  return {
    items,
    buildings: new Set(project.buildings.map(({ id }) => id)),
    floors: new Set(project.floors.map(({ id }) => id)),
    devices: new Map(project.floors.flatMap(floor => (floor.devices ?? []).map(device => [device.id, floor.id]))),
    unloaded: new Set(project.floors.filter(floor => !isLoaded(floor)).map(({ id }) => id)),
  };
}

/** The floors and buildings that the kept additions of `rows` make. */
function addedBy(rows) {
  const additions = rows.map(({ edit }) => edit).filter(({ action }) => action === 'add');
  return {
    floors: new Set(additions.flatMap(({ item, id, floor }) => (item === 'floor' ? [id] : item === 'building' && floor ? [floor.id] : []))),
    buildings: new Set(additions.filter(({ item }) => item === 'building').map(({ id }) => id)),
  };
}

/**
 * 'floorDeleted' or 'buildingDeleted' where the edit is of a deleted floor or building, on a deleted floor, or adds a
 * floor to a deleted building (the head of this file), else null. `added` is what `addedBy` answers, and `isNewer`
 * whether the page was read after the edit was kept.
 */
function deletedUnder({ item, id, action, floorId, values = {}, floor }, places, added, isDeleted, isNewer) {
  const isGone = (kind, one) => isDeleted({ item: kind, id: one }) || (isNewer && !places[`${kind}s`].has(one) && !added[`${kind}s`].has(one));
  if (!ITEM_KINDS[item].isName) return floorId && isGone('floor', floorId) ? 'floorDeleted' : null;
  if (isDeleted({ item, id })) return `${item}Deleted`;
  // A new building whose first floor has been and gone: the floor would be put back on a page that takes it no more.
  if (item === 'building' && floor && isDeleted({ item: 'floor', id: floor.id })) return 'floorDeleted';
  return item === 'floor' && action === 'add' && values.buildingId && isGone('building', values.buildingId) ? 'buildingDeleted' : null;
}

/** Why the edit, to be put back as `action`, has no place in the project `places`, or null. */
function noPlace(edit, action, places) {
  const { item, id, floorId, values = {}, floor } = edit;
  const kind = ITEM_KINDS[item];
  if (action !== 'add' && !places.items.has(itemKey({ item, id }))) return 'noPlace';
  if (action === 'delete') return null;
  if (!kind.isName && !kind.namedByProject && !places.floors.has(floorId)) return 'noPlace';
  if (action === 'add' && item === 'building' && !floor) return 'noPlace';
  const isThere = named => (kind.namesKind === 'building' ? places.buildings.has(named) : places.devices.get(named) === floorId);
  if ((action === 'add' && item === 'floor' && !values.buildingId) || !(kind.names?.(values) ?? []).every(isThere)) return 'noPlace';
  if (action !== 'add' || !kind.isName) return null;
  const isFull = places.floors.size >= FLOORS_MAX || (item === 'building' && places.buildings.size >= BUILDINGS_MAX);
  return isFull ? 'noRoom' : null;
}

/** Adds to `places` what an addition that is put back makes. */
function addTo(places, { item, id, floorId, floor }) {
  places.items.add(itemKey({ item, id }));
  if (item === 'building') { places.buildings.add(id); places.floors.add(floor.id); }
  if (item === 'floor') places.floors.add(id);
  if (item === 'device') places.devices.set(id, floorId);
}

/**
 * The outcome of each of `rows`, `{ key, item, id, edit }`, the oldest first (`groupKept` of keptOffer.js), in their
 * order: `{ row, outcome }`, for 'put' the `action` and `version` it goes as, and for 'conflict' the `action` and the
 * `version` that it was made on. `page` is
 * `{ project, known(item), busy(item), openedAt, mayArrive(item), isBehind(item) }`: the project as the page has it, what
 * the store holds of `{ item, id }` as the page knows it (`{ version, values }` or null), whether the page has an unsaved
 * edit of it, as of when the page knows the project, whether an addition it sent may still arrive of an item it has nothing
 * of, whether news of it waits that the page does not show yet, and whether the page knows that the floor or building
 * `{ item, id }` was deleted (`isDeleted`). `unavailable` holds the
 * `rowId` of those that cannot be taken out of the browser, and `unfit` of those that make no item the page can read.
 */
export function decidePutBack(rows, { project, known, busy, openedAt = Infinity, mayArrive = () => false, isBehind = () => false, isDeleted = () => false }, { unavailable = new Set(), unfit = new Set() } = {}) {
  const places = placesOf(project);
  const added = addedBy(rows);
  /**
   * The items of which a later edit is put back or saved, each with which, and those of which a later one stays for the
   * storage.
   */
  const [claimed, held] = [new Map(), new Map()];
  const decided = new Array(rows.length);
  function judge({ edit, keptAt, ...row }) {
    const { action, values, deletionNotSaved, why } = edit;
    const of = { item: edit.item, id: edit.id };
    if (action === 'typed' || (action === 'delete' && deletionNotSaved) || (action === 'change' && Object.keys(values).length === 0)) return { outcome: 'copy' };
    const deleted = deletedUnder(edit, places, added, isDeleted, keptAt < openedAt);
    if (deleted) return { outcome: deleted };
    if (!ITEM_KINDS[edit.item].isName && places.unloaded.has(edit.floorId)) return { outcome: 'notLoaded' };
    if (busy(of)) return { outcome: 'mine' };
    const now = known(of);
    const isUnsure = !now && (keptAt >= openedAt || mayArrive(of));
    const isSaved = isHeldAsMade(edit, now, isUnsure);
    if (unavailable.has(rowId(row)) || unfit.has(rowId(row))) {
      const isUnfit = unfit.has(rowId(row));
      held.set(itemKey(of), isUnfit ? 'laterUnfit' : 'left');
      return { outcome: isUnfit ? 'unfit' : 'left' };
    }
    if (isSaved) {
      if (!claimed.has(itemKey(of))) claimed.set(itemKey(of), 'laterSaved');
      return { outcome: 'saved' };
    }
    if (claimed.has(itemKey(of))) return { outcome: claimed.get(itemKey(of)) };
    if (held.has(itemKey(of))) return { outcome: held.get(itemKey(of)) };
    // A page that was read before the item was deleted still has it: it is called deleted all the same.
    const isGone = why === 'deleted' || GONE_SINCE.includes(why);
    const isOutdated = OUTDATED.includes(why);
    if (isOutdated && (isGone || !now)) return { outcome: !now && isUnsure && !GONE_SINCE.includes(why) ? 'stale' : 'deleted' };
    let made = isOutdated ? { outcome: 'changed' } : byVersion(edit, now, isUnsure);
    if (made.outcome === 'changed') made = asConflict(edit, now);
    const isConflict = made.outcome === 'conflict';
    if (made.outcome !== 'put' && !isConflict) return made;
    // A conflict compares with what the page shows, so that has to be the newest; an edit may not go on an older version.
    if ((isConflict || made.version !== null) && isBehind(of)) return { outcome: isConflict ? 'changed' : 'stale' };
    const without = noPlace(edit, made.action, places);
    // A page that was read before the edit was kept cannot know that what it belongs to is gone.
    if (without) return { outcome: without === 'noPlace' && keptAt >= openedAt ? 'stale' : without };
    if (made.action === 'add') addTo(places, edit);
    claimed.set(itemKey(of), 'later');
    return made;
  }
  // What another may belong to first, and of each rank the latest first.
  const ranks = ranksOf(rows);
  const rankAt = at => ranks.get(itemKey(rows[at].edit));
  const order = rows.map((_, at) => at).sort((a, b) => rankAt(a) - rankAt(b) || b - a);
  for (const at of order) decided[at] = { row: rows[at], ...judge(rows[at]) };
  return decided;
}

/**
 * What stays in its entry of an edit that leaves the offer, put back or saved, or undefined where nothing does:
 * - that the deletion of the item was not saved, where the edit has values too, so that the line which says so is not gone
 *   with them. Not of an addition, whose item the person then sees added again;
 * - the half-typed texts, which are only copied (E03-REQ-37).
 */
function leftBehind({ item, id, floorId, kind, name, place, action, version, sent, typed, why, deletionNotSaved }) {
  const about = { item, id, floorId, kind, name, place };
  const access = why === 'access' ? { why } : {};
  if (action === 'typed') return undefined;
  if (deletionNotSaved && version !== null) {
    return { ...about, action: 'delete', version, sent: sent.filter(each => each === null), deletionNotSaved: true, ...access, ...(typed ? { typed } : {}) };
  }
  return typed ? { ...about, action: 'typed', version, sent: [], typed, ...access } : undefined;
}

/**
 * What `decidePutBack` judges by, of a page with `project` and `queue` (sync/saveQueue.js). `busy(item)` is whether the
 * page has an unsaved edit of it, and `openedAt` as of when the page knows the project.
 */
export const putBackPage = ({ project, queue, busy, openedAt }) => ({
  project, busy, openedAt, known: of => queue.known(of), isBehind: of => queue.isBehind(of), isDeleted: of => queue.hasGone(of),
  // An item that the page has held is no addition on its way: with nothing known of it, the store has deleted it.
  mayArrive: of => !queue.isHeld(of) && !queue.isUnsent(of) && !queue.known(of),
});

/** `project` with the edit of the decision, 'put' or 'conflict', on it. A new floor has `plan`; a new device's number is worked out. */
function withOne(project, { row: { edit }, action }, plan, taken) {
  const { item, id, floorId, values = {} } = edit;
  if (ITEM_KINDS[item].isName) {
    if (action !== 'add') return withName(project, item, id, values.name);
    return withAdded(project, { item, id, buildingId: values.buildingId, floorId: item === 'building' ? edit.floor.id : id, floorName: edit.floor?.name, name: values.name }, plan);
  }
  const at = { item, id, floorId };
  if (action === 'delete') return withItem(project, at, null);
  const before = everyItemIn(project).find(found => itemKey(found) === itemKey(at))?.object;
  const full = { ...(before ? ITEM_KINDS[item].values(before) : {}), ...values };
  const object = objectOf(item, id, full, before);
  // The queue reads the values back from it: what cannot be read so is found here, not once it is out of the browser.
  ITEM_KINDS[item].values(object);
  if (item === 'device' && !before) return withPlaced(project, floorId, { ...object, provisional: true }, DEVICE_PREFIXES[object.type], taken);
  return withItem(project, at, object);
}

/**
 * Puts the kept edits `rows` back, as `decidePutBack` judges them: takes them out of the browser, tells `queue`
 * (sync/saveQueue.js) of each, and has `change(update)` put them on the project, all with nothing in between, so that
 * each is at every moment in the browser or on the page (INV-2). `page` is as `decidePutBack` takes it. `take(refs)` takes
 * edits out of the browser and answers those it took (`takeKept` of keptEdits.js): the others stay in the offer, and
 * nothing is done with them. `plan` is a new floor's, and `taken` every label the store has named to the page.
 *
 * `change` throws where the page could not draw the result. `hold(rows)`, asked before anything is taken, answers a
 * function that writes the entries back as they were: it is called then, and where the queue says that the page failed.
 *
 * Answers `{ saved, put, left }`: `{ name, isDeletion }` of each that was saved after all, how many were put back, and by
 * `rowId` the outcome of each that stays.
 */
export function putBackKept({ rows, page, take, queue, change, plan, taken = [], hold = _rows => () => {} }) {
  const unavailable = new Set();
  const unfit = new Set();
  const [puts, saved] = [[], []];
  /** Whether the decision puts something on the page: not a conflict over a deletion, whose item stays as it is. */
  const isShown = ({ outcome, action }) => outcome === 'put' || action !== 'delete';
  const onPage = each => each.outcome === 'put' || each.outcome === 'conflict';
  // Nor is one taken out whose values the page cannot make an item of: an entry that another build wrote, say.
  const fails = (decision) => { try { withOne(page.project, decision, plan, taken); return false; } catch { return true; } };
  for (const decision of decidePutBack(rows, page)) if (onPage(decision) && isShown(decision) && fails(decision)) unfit.add(rowId(decision.row));
  // Rank by rank, so that nothing is put back whose floor, building or device could not be taken out of the browser.
  const ranks = ranksOf(rows);
  // Writes what is about to be taken back into the browser, should the page then fail to show it.
  const giveBack = hold(rows);
  for (const rank of RANKS) {
    const now = decidePutBack(rows, page, { unavailable, unfit }).filter(each => ranks.get(itemKey(each.row.edit)) === rank && (onPage(each) || each.outcome === 'saved'));
    if (!now.length) continue;
    const refs = now.map(({ row }) => ({ key: row.key, item: row.item, id: row.id, leaves: leftBehind(row.edit) }));
    const out = new Set(take(refs));
    now.forEach((decision, at) => {
      if (!out.has(refs[at])) unavailable.add(rowId(decision.row));
      else (onPage(decision) ? puts : saved).push(decision);
    });
  }
  const gone = new Set([...puts, ...saved].map(({ row }) => rowId(row)));
  // Judged as before the taking, so that each that stays has its reason.
  const left = new Map(decidePutBack(rows, page, { unavailable, unfit }).filter(({ row }) => !gone.has(rowId(row))).map(({ row, outcome }) => [rowId(row), outcome]));
  if (puts.length) {
    try {
      // A conflict is one for the queue before the page shows the kept values: else they would be sent on what is saved.
      for (const { row: { edit }, outcome, version } of puts) {
        if (outcome === 'conflict') queue.enterConflict(edit, edit, version);
        else queue.enter(edit, edit);
      }
      // Also where nothing of the project changes, so that the page draws how the items stand.
      change(before => puts.filter(isShown).reduce((project, each) => withOne(project, each, plan, taken), { ...before }));
    } catch (error) {
      giveBack();
      throw error;
    }
    void queue.resume();
    // The page could not show something, and nothing more is sent from it: a reload would lose what it lists.
    if (queue.hasFailed?.()) giveBack();
  }
  return {
    saved: saved.map(({ row }) => ({ name: row.edit.name, isDeletion: row.edit.action === 'delete' })),
    put: puts.length, compared: puts.filter(each => each.outcome === 'conflict').length, left,
  };
}

export const NOTHING_LEFT = 'Nothing is left to put back.';
export const NOTHING_PUT = 'Nothing here can be put back. It can be copied.';
export const savedLine = ({ name, isDeletion }) => `${isDeletion ? `The deletion of ${name}` : name} was saved after all.`;

/** The lines that say what "Put back" did, `outcome` being `putBackKept`'s and `isEmpty` that no edit of the project is left. */
export function saidAfter({ saved, put, left }, isEmpty) {
  const isIdle = !put && !saved.length;
  if (isIdle && isEmpty) return [NOTHING_LEFT];
  // A press that did nothing says so, also where each row already says why; not where no row was judged.
  return isIdle && left.size > 0 && [...left.values()].every(one => one === 'copy') ? [NOTHING_PUT] : saved.map(savedLine);
}

const NOT_PUT = {
  floorDeleted: 'its floor was deleted.',
  buildingDeleted: 'its building was deleted.',
  mine: 'this page has another edit of it.',
  later: 'a later edit of it was.',
  laterSaved: 'a later edit of it was saved.',
  left: 'it could not be taken out of the browser.',
  noRoom: `a project holds at most ${BUILDINGS_MAX} buildings and ${FLOORS_MAX} floors.`,
  noPlace: 'what it belongs to is not in the project.',
  stale: 'this page is older than this edit. Reload the page.',
  notLoaded: 'its floor could not be loaded. Try again.',
  absent: 'it is not in the project, so there is nothing to delete.',
  unfit: 'its values do not fit what is saved now.',
  laterUnfit: 'a later edit of it does not fit what is saved now.',
};

/**
 * The lines that the panel shows of an edit that "Put back" left, in place of its reason, or null where the reason it had
 * stands: what of it may have been saved is named as before (INV-5).
 */
export function leftLine(edit, outcome) {
  const { deletion, may } = savedSubjects(edit);
  const before = deletion ? [deletion] : [];
  if (outcome === 'changed' || outcome === 'deleted') {
    const isMay = may || edit.why === 'changedSince' || GONE_SINCE.includes(edit.why);
    return [...before, isMay ? `${may ?? 'This'} may have been saved, and was ${outcome} since.` : `not saved: this was ${outcome} since.`];
  }
  if (!Object.hasOwn(NOT_PUT, outcome)) return null;
  return [...before, ...(may ? [`${may} may have been saved.`] : []), `not put back: ${NOT_PUT[outcome]}`];
}
