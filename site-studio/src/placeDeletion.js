// The person's own deletion of a floor or a building in a shared project (version 6 story 2.6, part 4; E06-REQ-50 to 57;
// INV-3, INV-4): the request and its answers, whether it may be sent, what is said of a refusal, and which floor is
// opened after it. No React and no DOM, so that each can be asked alone (tests/place-deletion.test.mjs). The store alone
// decides what may be deleted, and the page takes nothing off before it has answered.
//
// One deletion at a time. It is sent by itself, beside the save queue's requests, and is not kept once the page is left.
//
// | State              | start         | the request is made      | saved       | not there   | refused by the store | another refusal         | no answer      | the wait is over | the network is back |
// | ------------------ | ------------- | ------------------------ | ----------- | ----------- | -------------------- | ----------------------- | -------------- | ---------------- | ------------------- |
// | none               | being made    |                          |             |             |                      |                         |                |                  |                     |
// | being made         | nothing       | sent; or 'held', and     |             |             |                      |                         |                |                  |                     |
// |                    |               | nothing is sent          |             |             |                      |                         |                |                  |                     |
// | sent               | nothing       |                          | 'deleted'   | 'already'   | 'refused'            | 'failed', or 'maybe'    | not known      |                  |                     |
// |                    |               |                          |             |             |                      | after one without       |                |                  |                     |
// |                    |               |                          |             |             |                      | an answer               |                |                  |                     |
// | not known, waiting | nothing       |                          |             |             |                      |                         |                | sent, the same   | sent at once        |
//
// A word in quotes ends the deletion, and is what `onEnd` hears: the state is then none. "Not there" is `item_not_found`:
// someone else deleted it. A request whose page was closed is not sent, and waits until the page is open again.
//
// "Refused by the store" says that this request deleted nothing: the store answers a request that it has made with its
// first result before it judges anything. The other refusals (the session, the role, the identifier's age) are made
// before the store is asked, and say nothing of an earlier sending that had no answer: it 'maybe' was made.

import { createWait, waitAfter } from './sync/waits.js';
import { goneFloor, rowsOn } from './deletedPlaces.js';

/**
 * `requestFor(place)` makes the request of `{ item, id, version }`, `send(request)` sends it and resolves to an outcome
 * as `changeOutcome` has one (projects/projectChanges.js), and `isOpen` answers whether the page may send.
 */
export function createPlaceDeletion({ requestFor, send, isOpen, later }) {
  /** The deletion under way, `{ place, mayStill, onState, onEnd, request, tries, noAnswer, isOut }`, or null. */
  let now = null;
  const wait = createWait(later, 'place-deletion');

  function end(mine, result) {
    now = null;
    wait.drop();
    mine.onEnd?.({ ...result, place: mine.place });
  }

  async function ask(mine) {
    if (now !== mine || mine.isOut || !isOpen()) return;
    mine.isOut = true;
    let outcome;
    try {
      outcome = await send(mine.request);
    } catch {
      outcome = { kind: 'unanswered' };
    }
    mine.isOut = false;
    if (now !== mine) return;
    if (outcome.kind === 'saved') { end(mine, { kind: 'deleted' }); return; }
    if (outcome.kind === 'refused') {
      if (outcome.code === 'item_not_found') end(mine, { kind: 'already', outcome });
      else if (outcome.settled) end(mine, { kind: 'refused', outcome });
      else end(mine, { kind: mine.tries ? 'maybe' : 'failed', outcome });
      return;
    }
    mine.noAnswer = Boolean(outcome.noAnswer);
    mine.onState?.('unknown');
    wait.after(waitAfter(mine.tries++), () => void ask(mine));
  }

  return {
    /**
     * Deletes `place`, `{ item, id, version }`, and answers whether it was started: not while another is under way.
     * `mayStill` is asked as the request is about to be sent for the first time, `onState('unknown')` hears of a request
     * without an answer, and `onEnd` of how it ended.
     */
    start(place, { mayStill = () => true, onState, onEnd } = {}) {
      if (now || !isOpen()) return false;
      const mine = { place, mayStill, onState, onEnd, request: null, tries: 0, noAnswer: false, isOut: false };
      now = mine;
      (async () => {
        try {
          mine.request = await requestFor(place);
        } catch {
          if (now === mine) end(mine, { kind: 'failed' });
          return;
        }
        if (now !== mine) return;
        if (!isOpen() || !mine.mayStill()) { end(mine, { kind: 'held' }); return; }
        await ask(mine);
      })();
      return true;
    },
    /** The network is back, or the page is open again: what waits is sent at once. */
    tryNow() {
      if (!now?.request || now.isOut || !isOpen()) return;
      now.tries = Math.max(now.tries, 1);
      wait.drop();
      void ask(now);
    },
    /** Whether the deletion under way had no answer at all to its last sending. */
    isUnanswered: () => Boolean(now?.noAnswer),
  };
}

const floorsOf = (project, { item, id }) => new Set(item === 'floor' ? [id] : project.floors.filter(floor => floor.buildingId === id).map(floor => floor.id));

/**
 * Whether the page holds something unsaved or begun on the floor or in the building `place`, so that its deletion is not
 * sent (E06-REQ-52). `rows` are the items not saved (sync/saveState.js), `typed` the values held in fields
 * (sync/typedValues.js), `formOpen` the name's form that holds a text (App.jsx), and `isBegunOnShown` whether a shape,
 * a note, an alignment or a file is begun on the floor shown, `shownFloorId`.
 */
export function isUnfinished(place, { project, rows, typed = [], formOpen = null, shownFloorId, isBegunOnShown = false }) {
  const floors = floorsOf(project, place);
  if (rowsOn(rows, project, place).length) return true;
  if (typed.some(text => floors.has(text.of.floorId))) return true;
  if (formOpen?.item === 'floor' && floors.has(formOpen.id)) return true;
  if (place.item === 'building' && (formOpen?.item === 'building' ? formOpen.id === place.id : formOpen?.item === 'newFloor' && formOpen.buildingId === place.id)) return true;
  return isBegunOnShown && floors.has(shownFloorId);
}

/**
 * Whether `place` is the last floor or building that the store has, as the page knows it (E06-REQ-51). `project` is
 * without the deleted ones (`liveProject`), and `isHeld(item, id)` whether the store has one: one that is on the page
 * alone does not count, as the store would refuse.
 */
export function isLastOne({ item }, project, isHeld) {
  let held = 0;
  // No further than the second: this is asked for every row of the list.
  return !(item === 'floor' ? project.floors : project.buildings).some(one => isHeld(item, one.id) && ++held === 2);
}

/** The floors in the order of the list: by building. */
const inList = project => project.buildings.flatMap(building => project.floors.filter(floor => floor.buildingId === building.id));

/** The floor opened after the floor `id` was deleted (E06-REQ-57): the next in the list, or else the one before it. */
export function floorAfter(project, places, isOpenable, id) {
  const floors = inList(project);
  const at = floors.findIndex(floor => floor.id === id);
  return [...floors.slice(at + 1), ...floors.slice(0, Math.max(at, 0)).reverse()]
    .find(floor => floor.id !== id && !goneFloor(places, floor) && isOpenable(floor.id))?.id;
}

/**
 * The control that stands where the deleted one was (E06-REQ-58), by its `data-focus` in the list (FloorManager.jsx):
 * the next floor of the building or else "Add floor"; the next building or else "Add building".
 */
export function focusAfter(project, places, { item, id }) {
  if (item === 'building') {
    const buildings = project.buildings.filter(one => one.id === id || !places.some(place => place.item === 'building' && place.id === one.id));
    const next = buildings[buildings.findIndex(one => one.id === id) + 1];
    return next ? `building ${next.id}` : 'add building';
  }
  const buildingId = project.floors.find(floor => floor.id === id)?.buildingId;
  const floors = project.floors.filter(floor => floor.buildingId === buildingId && (floor.id === id || !goneFloor(places, floor)));
  const next = floors[floors.findIndex(floor => floor.id === id) + 1];
  return next ? `floor ${next.id}` : `add floor ${buildingId}`;
}

const NOUNS = {
  device: ['device', 'devices'], route: ['cable route', 'cable routes'], wall: ['wall', 'walls'], obstacle: ['solid obstruction', 'solid obstructions'],
  zone: ['security zone', 'security zones'], note: ['survey note', 'survey notes'], floor: ['floor', 'floors'],
};
const nounOf = ({ item, type }) => NOUNS[type ?? item] ?? ['item', 'items'];
const together = parts => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/**
 * What the page says of a deletion that was 'refused', 'failed' or 'maybe' made (E06-REQ-54, 55), as `{ title, names, more }`: `names` are
 * entered texts, which are shown as text alone, and `more` says how many are not named, or ''. `name` is the floor's or
 * the building's.
 */
export function refusalLines(name, { kind, outcome }) {
  const line = title => ({ title, names: [], more: '' });
  if (kind === 'maybe') return line(`${name} may have been deleted. The list shows it once the page is up to date.`);
  const not = `\u201c${name}\u201d was not deleted`;
  if (outcome?.code === 'item_changed') return line(`${not}: it was renamed in the meantime.`);
  const { counts, first } = outcome?.code === 'item_not_empty' ? outcome.standing ?? {} : {};
  if (Array.isArray(counts) && Array.isArray(first) && counts.length) {
    const total = counts.reduce((sum, one) => sum + one.count, 0);
    const names = first.map(one => {
      const entered = [one.label, one.name?.value].filter(Boolean).join(' ');
      const noun = nounOf(one)[0];
      return entered.trim() || noun[0].toUpperCase() + noun.slice(1);
    });
    const has = counts.every(one => one.item === 'floor') ? 'It has' : 'It holds';
    return {
      title: `${not}. ${has} ${together(counts.map(one => `${one.count} ${nounOf(one)[one.count === 1 ? 0 : 1]}`))}:`,
      names,
      more: total > names.length ? `and ${total - names.length} more` : '',
    };
  }
  const reason = String(outcome?.reason ?? 'the request could not be sent').replace(/\.$/, '');
  return line(`${not}: ${reason}.`);
}
