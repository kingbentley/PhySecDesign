// What becomes of another's change to an item of an open shared project (version 6 story 2.4, story 2; E04-REQ-15 to 28;
// INV-1 to INV-3): the one place that decides it. No React and no queue, so that each cell can be tested alone
// (tests/intake.test.mjs). The save queue (saveQueue.js) asks for each item of a check's answer and does what is said.
//
// "News" is what an answer says of one item: its values and version after its last change there, or that the version it
// names was deleted. News is "newer" when its version is above the one that the page has for the item (held, or kept beside
// an edit); a deletion also at that version. News that comes late, twice, or tells the page its own save again is not newer.
// News that never comes: the checks move their number only when an answer was taken in (newsChecks.js), so it is asked
// for again. The deletion of a building or a floor does not come here: it has its own table (deletedPlaces.js).
//
// | The item on the page                                 | Changed                              | Deleted                          | The person sees; left by        |
// | ---------------------------------------------------- | ------------------------------------ | -------------------------------- | ------------------------------- |
// | not known, in use (settings being set first)         | kept until the use ends              | nothing                          | own input; ending the use       |
// | not known                                            | added at the end of its list         | nothing                          | the item                        |
// | known to be deleted from the store                   | nothing                              | nothing                          |                                 |
// | the news is not newer                                | nothing                              | nothing                          |                                 |
// | a request or a look for it is out                    | kept, judged after its answer        | kept                             | "Saving"; the answer or its end |
// | own addition, deleted on the page, nothing left to   | counted as saved and shown again     | nothing more of it               | the item again, or nothing      |
// |   send of that deletion                              |                                      |                                  |                                 |
// | own addition, its deletion waiting behind it         | judged as a reading does: the        | nothing more of it               | "Saving"; the deletion's answer |
// |                                                      | deletion is sent                     |                                  |                                 |
// | own addition, not known to be in the store:          |                                      |                                  |                                 |
// |   - as the news has it, a sending unanswered or not  | saved                                | was saved, and deleted since     |                                 |
// |   - one of its sendings had no answer                | judged as a reading does (arrived.js)| was saved, and deleted since     | the reading's line              |
// |   - the same, in use and not edited since it was sent| kept until the use ends              | was saved, and deleted since     |                                 |
// |   - none open, otherwise                             | "someone else changed this"          | was saved, and deleted since     | own value, to copy; a reload    |
// | a sending without an answer, the news as the page    | saved                                | a deletion: saved                |                                 |
// |   has the item                                       |                                      |                                  |                                 |
// | a sending without an answer, otherwise               | judged as a reading does             | judged as a reading does         | the reading's line              |
// | an unsaved edit (waits, refused, held for the role,  | as the edit has it: saved. Else own  | a deletion: saved. Else own value| "not saved", to copy; a reload, |
// | a deletion, or stopped before)                       | value stays, "changed", never sent   | stays, "deleted", never sent     | or news equal to the edit       |
// | the same, a deletion taken back, the item in use     | as above                             | kept until the use ends          | own input; ending the use       |
// | in use, nothing edited                               | kept until the use ends              | kept until the use ends          | own input; ending the use       |
// | any other                                            | shown                                | taken away                       | the colleague's change          |
//
// What another's addition makes (a new building's first floor) is no own addition and not edited while the store is not
// known to hold it: its news is shown. An edit that is set to what a check said of the item is saved (saveQueue.js).
//
// The rows are in the order of the questions below: the first that fits is taken. Whose work: what the page shows as "not
// saved" is the person's and is neither replaced nor sent; what the store holds is the colleague's, and no version is
// written over that the page did not show (INV-2). A deletion of the person's that waits behind an addition without an
// answer is listed, and goes on the version the addition made (E01-REQ-65), as when a reading or a repeat finds the
// addition. An item is shown again (E04-REQ-23) where its deletion was not kept to be sent: the header would else say
// Saved over a page without what the store holds.

/**
 * The news of each item in `operations`, `{ at, by, items, deleted }` in order, `items` as the queue has them
 * (projectChanges.js): the last that is said of each, `{ item, id, floorId, version, saved, by, at }`, `saved` null for a
 * deletion. Buildings come first, floors next and devices third, so that what is on them or names them finds them;
 * otherwise the first told first.
 */
export function latestOf(operations) {
  const all = new Map();
  for (const { at, by, items, deleted } of operations) {
    for (const saved of items) {
      const { item, id, floorId, version } = saved;
      const key = `${item} ${id}`;
      all.set(key, { item, id, floorId: floorId ?? all.get(key)?.floorId, version, saved, by, at });
    }
    for (const { item, id, version } of deleted) {
      const key = `${item} ${id}`;
      all.set(key, { item, id, floorId: all.get(key)?.floorId, version, saved: null, by, at });
    }
  }
  const rank = ({ item }) => (item === 'building' ? 0 : item === 'floor' ? 1 : item === 'device' ? 2 : 3);
  return [...all.values()].sort((a, b) => rank(a) - rank(b));
}

/**
 * What becomes of news of one item, by the table: 'add', 'ignore', 'wait', 'restore' (shown again, saved), 'forget',
 * 'used' (the own addition was saved and deleted), 'read' (judged as a reading does), 'saved', 'conflict' or 'show'.
 *
 * `isKnown`: the queue has the item. `isGone`: it knows that the store deleted it. `isNewer` as above. `isBusy`: a request
 * or a look for it is out. `isAddition`: the store is not known to hold it. `isDeletedHere`: the page has deleted it, and
 * `isDeletionWaiting`, that deletion waits for the answer to an addition.
 * `isOpen`: a sending of it had no answer and may arrive or have arrived. `isAsSent`: the page has it as that sent it.
 * `isEdited`: it has an edit that is not saved. `isSame`: the news makes it just as the page's edit has it. `isInUse`: an
 * edit is begun that the page does not show yet. `isDeletion`: the news is a deletion.
 */
export function judge({ isKnown, isGone, isNewer, isBusy, isAddition, isDeletedHere, isDeletionWaiting, isOpen, isAsSent, isEdited, isSame, isInUse, isDeletion }) {
  if (!isKnown) return isDeletion ? 'ignore' : isInUse ? 'wait' : 'add';
  if (isGone || !isNewer) return 'ignore';
  if (isBusy) return 'wait';
  if (isAddition) {
    if (isDeletion) return isDeletedHere ? 'forget' : 'used';
    if (isDeletedHere && !isDeletionWaiting) return 'restore';
    if (isOpen) return isSame ? 'saved' : isInUse && isAsSent ? 'wait' : 'read';
    return isSame ? 'saved' : 'conflict';
  }
  // Also one without an answer: the store has it as the person wants it, whoever saved it.
  if (isOpen) return isSame ? 'saved' : 'read';
  // A deletion that was taken back, and is now made by another, takes the item from the page: not while it is in use.
  if (isEdited) return !isSame ? 'conflict' : isDeletion && isInUse ? 'wait' : 'saved';
  return isInUse ? 'wait' : 'show';
}
