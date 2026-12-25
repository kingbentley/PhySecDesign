// The save state of a shared project's items (story 2.2; UX section 6, the save-state family; FR-21): what the header
// and the marks on the items say. It is worked out from rows `{ item, id, state }`, one for each item that is not saved:
// those of the queue (saveQueue.js) and those of the fields that hold a typed value (typedValues.js). An item without a
// row is saved. A new source of unsaved edits is one more list of rows.
export const SAVED = 'saved';
export const SAVING = 'saving';
export const UNSAVED = 'unsaved';

/** What an item is known by: its kind too, as two kinds may be named by one floor's identifier. */
export const itemKey = ({ item, id }) => `${item} ${id}`;

/** The items not saved, one row for each by its key: Unsaved when any of its rows is. */
export function notSaved(...lists) {
  const rows = new Map();
  for (const row of lists.flat()) if (rows.get(itemKey(row))?.state !== UNSAVED) rows.set(itemKey(row), row);
  return rows;
}

/** The one status of the project, `{ state, count }`: Unsaved before Saving before Saved, with the number of such items. */
export function projectState(rows) {
  for (const state of [UNSAVED, SAVING]) {
    const count = [...rows.values()].filter(row => row.state === state).length;
    if (count) return { state, count };
  }
  return { state: SAVED, count: 0 };
}
