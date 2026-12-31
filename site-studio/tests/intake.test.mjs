import assert from 'node:assert/strict';
import test from 'node:test';
import { judge, latestOf } from '../src/sync/intake.js';

// What becomes of another's change (the table at the head of sync/intake.js), each cell by itself.

const clean = { isKnown: true, isGone: false, isNewer: true, isBusy: false, isAddition: false, isDeletedHere: false, isDeletionWaiting: false, isOpen: false, isAsSent: false, isEdited: false, isSame: false, isInUse: false, isDeletion: false };
const addition = { ...clean, isAddition: true, isEdited: true };

/** Each row of the table: what is so, and what becomes of a change and of a deletion. */
const ROWS = [
  ['not known', { ...clean, isKnown: false }, 'add', 'ignore'],
  ['not known, in use', { ...clean, isKnown: false, isInUse: true }, 'wait', 'ignore'],
  ['known to be deleted from the store', { ...clean, isGone: true }, 'ignore', 'ignore'],
  ['the news is not newer', { ...clean, isNewer: false }, 'ignore', 'ignore'],
  ['a request or a look for it is out', { ...clean, isBusy: true, isEdited: true, isOpen: true }, 'wait', 'wait'],
  ['own addition, deleted on the page, nothing left to send', { ...addition, isDeletedHere: true, isOpen: true }, 'restore', 'forget'],
  ['own addition, its deletion waiting behind it', { ...addition, isDeletedHere: true, isDeletionWaiting: true, isOpen: true }, 'read', 'forget'],
  ['own addition, a sending without an answer', { ...addition, isOpen: true }, 'read', 'used'],
  ['the same, in use and not edited since it was sent', { ...addition, isOpen: true, isAsSent: true, isInUse: true }, 'wait', 'used'],
  ['own addition, none open, as the news has it', { ...addition, isSame: true }, 'saved', 'used'],
  ['own addition, a sending without an answer, as the news has it', { ...addition, isOpen: true, isSame: true }, 'saved', 'used'],
  ['own addition, none open, otherwise', addition, 'conflict', 'used'],
  ['a sending without an answer', { ...clean, isOpen: true, isEdited: true }, 'read', 'read'],
  ['a sending without an answer, the news as the page has it', { ...clean, isOpen: true, isEdited: true, isSame: true }, 'saved', 'saved'],
  ['an unsaved edit, as the news has it', { ...clean, isEdited: true, isSame: true }, 'saved', 'saved'],
  ['an unsaved edit, otherwise', { ...clean, isEdited: true }, 'conflict', 'conflict'],
  ['an unsaved edit of an item in use', { ...clean, isEdited: true, isInUse: true }, 'conflict', 'conflict'],
  ['a deletion taken back, the item in use', { ...clean, isEdited: true, isInUse: true, isSame: true }, 'saved', 'wait'],
  ['in use, nothing edited', { ...clean, isInUse: true }, 'wait', 'wait'],
  ['any other', clean, 'show', 'show'],
];

for (const [name, state, changed, deleted] of ROWS) {
  test(`intake: ${name}: changed ${changed}, deleted ${deleted}`, () => {
    assert.equal(judge(state), changed);
    assert.equal(judge({ ...state, isDeletion: true }), deleted);
  });
}

test('the last that is said of each item counts, buildings first, floors next and devices third, a deletion with its version', () => {
  const by = (name) => ({ name });
  const item = (kind, id, version, floorId) => ({ item: kind, id, version, floorId, values: {} });
  const news = latestOf([
    { at: '1', by: by('A'), items: [item('device', 'd', 1, 'f'), item('obstruction', 'w', 2, 'f')], deleted: [] },
    { at: '2', by: by('B'), items: [item('building', 'b', 1, 'f2'), item('floor', 'f2', 1, 'f2'), item('device', 'd', 2, 'f')], deleted: [{ item: 'obstruction', id: 'w', version: 2 }] },
    { at: '3', by: by('C'), items: [item('building', 'b', 2, undefined)], deleted: [] },
  ]);
  // A device that was changed later than what names it comes before it all the same (version 6 story 2.27, E27-REQ-19).
  assert.deepEqual(latestOf([
    { at: '1', by: by('A'), items: [item('route', 'r', 1, 'f'), item('note', 'n', 1, 'f'), item('obstruction', 'w', 1, 'f')], deleted: [] },
    { at: '2', by: by('A'), items: [item('device', 'd', 2, 'f'), item('floor', 'f', 2, 'f'), item('building', 'b', 2, undefined)], deleted: [] },
  ]).map(({ item: kind }) => kind), ['building', 'floor', 'device', 'route', 'note', 'obstruction']);
  assert.deepEqual(news.map(({ item: kind, version, floorId, saved, by: who, at }) => [kind, version, floorId, saved === null, who.name, at]), [
    ['building', 2, 'f2', false, 'C', '3'],
    ['floor', 1, 'f2', false, 'B', '2'],
    ['device', 2, 'f', false, 'B', '2'],
    ['obstruction', 2, 'f', true, 'B', '2'],
  ]);
});
