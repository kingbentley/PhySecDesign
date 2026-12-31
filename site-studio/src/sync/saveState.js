// The save state of a shared project's items (story 2.2; UX section 6, the save-state family; FR-21): what the header,
// its list and the marks on the items say. It is worked out from rows `{ item, id, floorId, state }`: those of the queue
// (saveQueue.js), one for each item that is not saved, and those of the fields that hold a typed value (typedValues.js).
// An item without a row is saved. A new source of unsaved edits is one more list of rows.
//
// The header's count, the list and the marks all read the one answer of `notSaved`, so that none can disagree with
// another. A row may also hold `reason`, a line of unsavedReasons.js, `deleted`, the kind and name of an item that the
// page has deleted, `saved`, the name that the store last had of a building or a floor, `typed`, `{ field, text }` for a text that is kept without its field, and `marked` and `again` (saveQueue.js) for one held since the right to edit was lost.
import { REASONS } from './unsavedReasons.js';

export const SAVED = 'saved';
export const SAVING = 'saving';
export const UNSAVED = 'unsaved';
/** Not saved because someone else changed or deleted the item since the edit was made (version 6 story 2.5). */
export const CONFLICT = 'conflict';
/** Of the rows of one item, and of the project's status: the first of these that any has. */
const ORDER = [CONFLICT, UNSAVED, SAVING];

/** What an item is known by: its kind too, as two kinds may be named by one floor's identifier. */
export const itemKey = ({ item, id }) => `${item} ${id}`;

/**
 * The items not saved, one row for each by its key: Conflict when any of its rows is, else Unsaved when any is, with `reasons`, each line once,
 * `typed`, every text kept, and `marked` and `again` when any of its rows has them.
 */
export function notSaved(...lists) {
  const rows = new Map();
  for (const { reason, typed, marked, again, ...row } of lists.flat()) {
    const before = rows.get(itemKey(row)) ?? { ...row, reasons: [], typed: [] };
    rows.set(itemKey(row), {
      ...before,
      state: ORDER.find(state => state === before.state || state === row.state),
      reasons: reason && !before.reasons.includes(reason) ? [...before.reasons, reason] : before.reasons,
      typed: typed ? [...before.typed, typed] : before.typed,
      ...(marked ? { marked: true } : {}),
      ...(again ? { again: true } : {}),
    });
  }
  return rows;
}

/** The reasons but for a field in use, which says it itself: to show where the item is edited, and to be told. */
export const standingReasons = (row) => row?.reasons.filter(reason => reason !== REASONS.typing) ?? [];

/** The one status of the project, `{ state, count }`: Conflict before Unsaved before Saving before Saved, with the number of such items. */
export function projectState(rows) {
  for (const state of ORDER) {
    const count = [...rows.values()].filter(row => row.state === state).length;
    if (count) return { state, count };
  }
  return { state: SAVED, count: 0 };
}
