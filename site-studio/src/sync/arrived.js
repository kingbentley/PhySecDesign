// What a reading of the project says of a change that got no answer (story 2.2, E01-REQ-53, 55): the one place that decides
// it, for the queue (saveQueue.js) and for the forms of buildings and floors (../projects/projectChanges.js).

/**
 * What became of `change` ({ action, version }) when the project now holds `version` of its item, or null for none.
 * `isAsSent` is whether the item's values are those that the change would have made.
 *
 * - `made`: the item is as the change made it, or gone when that was a deletion.
 * - `notMade`: the change can be sent anew.
 * - `madeThenChanged`: an addition was made, and the item changed since.
 * - `changedFirst`: not made, as someone else changed the item before.
 * - `changedSince` and `deletedSince`: it may have been made, and the item was changed or deleted since.
 */
export function whatBecame({ action, version: base }, version, isAsSent) {
  if (action === 'add') return version === null ? 'notMade' : isAsSent ? 'made' : 'madeThenChanged';
  if (version === base) return 'notMade';
  if (action === 'delete') return version === null ? 'made' : 'changedFirst';
  if (version === null) return 'deletedSince';
  if (version !== base + 1) return 'changedSince';
  return isAsSent ? 'made' : 'changedFirst';
}
