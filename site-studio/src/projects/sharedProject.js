// A shared project in the workspace (story 2.1): the workspace's own model of the project, built from
// what the server answers when the project is opened, and the words the page shows for what is not
// available or not saved yet. Nothing here reads or writes the browser's stored project data.
import { sameDesignValue } from '../projectHistory.js';
import { isLoaded } from '../floorLoaded.js';
import { createBlankPlan, normalizeBarrier, normalizeProject } from '../projectModel.js';
import { withItems } from '../sync/itemKinds.js';
import { PROJECTS_MESSAGES } from './projectsClient.js';
import { REASONS } from '../sync/unsavedReasons.js';

/** The name of a new building's first floor, as the page shows it and as it is sent. */
export const FIRST_FLOOR_NAME = 'Ground floor';

export const SHARED_PROJECT_MESSAGES = {
  noticeLabel: PROJECTS_MESSAGES.noticeLabel,
  notice: PROJECTS_MESSAGES.notice,
  // For a Viewer, who makes no changes: why the project may show so little.
  noticeViewOnly: 'This build does not save drawings. Do not use it for real project data.',
  // Version 6 story 2.3 (E03-REQ-06): while there is no connection.
  notConnected: 'Not connected. Your entries are kept on this page until you are back online. Keep this page open.',
  // Version 6 story 2.4 (E04-REQ-10, 12, 14): why others' changes do not reach the page.
  notConnectedViewing: 'Not connected. Changes other people make are not shown until you are back online.',
  noAccess: 'You no longer have access to this project. What you see here is not kept up to date.',
  cannotLoad: 'Other people\u2019s changes cannot be loaded at the moment. Reload the page to see the latest.',
  cannotLoadBriefly: 'Other people\u2019s changes cannot be loaded at the moment.',
  // Version 6 story 2.5 (E05-REQ-06): the list of unsaved items says the same of each edit that only waited.
  pageFailed: REASONS.pageFailed,
  viewOnly: 'View only',
  becameViewOnly: 'You can no longer edit this project.',
  unavailable: 'Not available yet in a shared project.',
  costsUnavailable: 'Costs are not available yet in a shared project.',
  // Items the person deleted that the page shows again; the list of unsaved items says why.
  putBack: names => (names.length === 1 ? `${names[0]} is back: its deletion is not saved.` : `${names.length} items are back: their deletions are not saved.`),
  scopeLabel: 'Work scope',
  // A floor that the page has not loaded (version 6 story 2.6, part 2; E06-REQ-11 to 18, 26).
  notOpened: 'Not opened yet',
  opening: 'Opening\u2026',
  openingFloor: name => `Opening ${name}\u2026`,
  canBeOpened: name => `${name} can be opened now.`,
  floorFailed: name => `${name} cannot be loaded at the moment. Choose it again to try again.`,
  loadingFloors: (read, floors) => `Loading every floor: ${read} of ${floors}.`,
  loadingOffline: 'Not connected. This is shown once every floor is loaded.',
  // Version 6 story 2.6, part 3: a floor or a building that someone deleted (E06-REQ-43 to 48). `who` is the name of who
  // did it, 'you', or 'someone else'.
  deletedBy: who => `Deleted by ${who}`,
  deletedByYou: kind => `You deleted this ${kind}. Choose another floor.`,
  // The floor shown was deleted: "‹floor› was deleted by ‹name›. Nothing more…", in parts, as a phone cuts the two names
  // and leaves the last part to a screen reader where a side panel lies over the map.
  deletedShown: { by: ' was deleted by ', more: '. Nothing more can be saved on it. Choose another floor.' },
  wasDeleted: (name, who) => `${name} was deleted by ${who}.`,
  deletedUnsaved: (name, who, count) => `${name} was deleted by ${who}. ${count === 1 ? '1 item on it is' : `${count} items on it are`} not saved.`,
  deletedTitle: name => `${name} was deleted`,
  // Version 6 story 2.6, part 5: unsaved work on a deleted floor, added again as a new one (E06-REQ-61 to 65).
  addAgain: count => (count ? `Add it again as a new floor, with ${count === 1 ? '1 item' : `${count} items`}` : 'Add it again as a new floor'),
  // In a deleted building's window there is a button for each floor, which names it.
  addFloorAgain: (name, count) => `Add ${name} again as a new floor${count ? `, with ${count === 1 ? '1 item' : `${count} items`}` : ''}`,
  addedAgain: name => `${name} was added again and is being saved.`,
  mayBeSavedBefore: 'Some of it may have been saved before the floor was deleted.',
  addAgainOver: 'There is nothing here to add again any more. Close this window.',
  addAgainViewer: 'You can no longer change this project, so nothing was added.',
  addAgainBusy: 'Finish or cancel what you are doing there, and wait for what is being saved, then add it again.',
  addAgainTyped: 'First choose \u201cSave again\u201d in the list of unsaved items, or type the value again: a text that you typed is not taken in yet.',
  addAgainMissing: 'It cannot be added again, as something on it names a device that is not on this page. Copy what is there instead.',
  addAgainFailed: 'It could not be added again. Nothing was changed.',
  // Remove, of a new floor or building that has something on it: what is on it goes with it.
  removeQuestion: name => `Remove \u201c${name}\u201d?`,
  removeWhat: 'What is on it is not saved, and is removed with it. This cannot be undone.',
  removeYes: { floor: 'Remove floor', building: 'Remove building' },
  showNotSaved: count => (count === 1 ? '1 item not saved' : `${count} items not saved`),
  notSavedThere: 'What you have not saved on it:',
  copyAll: 'Copy all',
  letAllGo: 'Let it all go',
  close: 'Close',
  reportOutdated: 'A floor in the prepared report was deleted. Prepare the report again.',
  letGoDone: name => `${name} was let go.`,
  letGoOver: 'There is nothing here to let go any more. Close this window.',
  letGoViewer: 'You can no longer change this project, so nothing was let go.',
  letGoBusy: 'Finish or cancel what you are doing there, and wait for what is being saved, then let it all go.',
  // Version 6 story 2.6, part 4: the person's own deletion (E06-REQ-50 to 58).
  deleteName: name => `Delete ${name}`,
  deleteQuestion: name => `Delete \u201c${name}\u201d?`,
  deleteWhat: {
    floor: 'Only an empty floor can be deleted. The place of its drawing and its analysis settings are deleted with it. This cannot be undone.',
    building: 'Only a building without floors can be deleted. This cannot be undone.',
  },
  delete: 'Delete',
  cancel: 'Cancel',
  deleting: 'Deleting\u2026',
  keepsOne: { floor: 'A project keeps at least one floor.', building: 'A project keeps at least one building.' },
  unsavedThere: {
    floor: 'Something on this floor is not saved yet. Wait until it is, or let it go, then delete the floor.',
    building: 'Something in this building is not saved yet. Wait until it is, or let it go, then delete the building.',
  },
  notDeleted: name => `\u201c${name}\u201d was not deleted.`,
  deleted: name => `${name} deleted.`,
  deletedAlready: name => `${name} was deleted already.`,
  notSavedCount: count => `${count === 1 ? '1 item on it is' : `${count} items on it are`} not saved.`,
  notKnown: name => `It is not known yet whether ${name} was deleted. This page asks again by itself.`,
  notEveryFloor: 'Not every floor can be loaded at the moment, so this is not shown.',
  notExported: 'Nothing was exported: not every floor can be loaded at the moment.',
  countedOnce: 'Devices and cable routes are counted once every floor has been opened.',
  // A drawing (story 2.2, E01-REQ-37, 38): its placement is saved and its image is not.
  placementSaved: 'Position saved. The drawing itself is not saved yet.',
  drawingNotSaved: 'The drawing itself is not saved yet.',
  drawingMissing: name => `${name} is placed on this floor, but the drawing is not saved yet. Import it again to see it.`,
  drawingMissingViewOnly: name => `${name} is placed on this floor, but drawings are not saved yet.`,
};

/**
 * The line that the page shows of being kept up to date, or null. `isFailed` is that the page failed to show something and
 * can do nothing more (saveQueue.js, `onFailed`), `isDown` that there is no connection, `holdsEntries`
 * that the page has, or may make, entries, and `upkeep` what the checks say (newsChecks.js).
 */
export function keptUpToDateLine({ isFailed, isDown, holdsEntries, upkeep }) {
  if (isFailed) return SHARED_PROJECT_MESSAGES.pageFailed;
  if (isDown && holdsEntries) return SHARED_PROJECT_MESSAGES.notConnected;
  if (upkeep?.isGone) return SHARED_PROJECT_MESSAGES.noAccess;
  if (isDown) return SHARED_PROJECT_MESSAGES.notConnectedViewing;
  if (!upkeep?.cannotLoad) return null;
  return SHARED_PROJECT_MESSAGES[upkeep.cannotLoad === 'briefly' ? 'cannotLoadBriefly' : 'cannotLoad'];
}

/** The page's model of a project with these buildings and floors, each floor with no drawing and nothing on it. */
const blankModel = ({ id, name, buildings, floors }) => normalizeProject({
  format: 'physec-studio',
  version: 2,
  id,
  name,
  activeFloorId: floors[0]?.id,
  buildings,
  floors: floors.map(floor => ({ id: floor.id, buildingId: floor.buildingId, name: floor.name, plan: createBlankPlan(), devices: [], routes: [] })),
  costs: {},
});

/**
 * The workspace's model of `contents` (the project read's reply, its items in one list): the server's name, buildings and
 * floors under the server's identifiers, each floor with no drawing, and on it the items the server holds (story 2.2),
 * exactly as saved: `normalizeProject` cuts and rewrites texts, so they are put in after it. The first floor is the one
 * shown. `floorsRead`, where given, names the floors whose content is among the items: any other is not loaded
 * (floorLoaded.js), and has the number of its devices as the server told it. Without it every floor is loaded.
 */
export function sharedProjectModel(contents) {
  const model = blankModel({
    id: contents.id,
    name: contents.name,
    buildings: contents.buildings.map(({ id, name }) => ({ id, name: name.value })),
    floors: contents.floors.map(({ id, buildingId, name }) => ({ id, buildingId, name: name.value })),
  });
  const { floorsRead } = contents;
  const held = floorsRead ? {
    ...model,
    floors: model.floors.map((floor, at) => (floorsRead.has(floor.id) ? floor
      : { id: floor.id, buildingId: floor.buildingId, name: floor.name, notLoaded: true, devicesTold: contents.floors[at].devices })),
  } : model;
  return withItems(held, contents.items);
}

/**
 * `project` with the floor `floorId` loaded, `items` being everything the store holds on it. It keeps the name and the
 * building that the page has: the checks say those. One that is loaded, or not there, stays as it is.
 */
export function withLoaded(project, floorId, items) {
  const page = project.floors.find(floor => floor.id === floorId);
  if (!page || isLoaded(page)) return project;
  const blank = blankModel({ id: project.id, name: project.name, buildings: [{ id: page.buildingId, name: 'Building' }], floors: [{ id: floorId, buildingId: page.buildingId, name: 'Floor' }] });
  const [content] = withItems(blank, items.filter(item => item.floorId === floorId)).floors;
  return { ...project, floors: project.floors.map(floor => (floor === page ? { ...content, buildingId: page.buildingId, name: page.name } : floor)) };
}

/** `project` without the number of devices of the floors `floorIds`, as news of a device there has come (E06-REQ-17). */
export function withoutCounts(project, floorIds) {
  const isTold = floor => floorIds.includes(floor.id) && floor.devicesTold !== undefined;
  if (!project.floors.some(isTold)) return project;
  return { ...project, floors: project.floors.map(floor => { if (!isTold(floor)) return floor; const { devicesTold, ...rest } = floor; return rest; }) };
}

/**
 * A wall or an obstruction edited on the page: `after` made to fit the page's rules, as `normalizeBarrier` has them and
 * throws, but for what is as it was `before` (undefined for a new one), which is left alone. So an edit of its height
 * does not rewrite the name another person or an agent gave it.
 */
export function editedBarrier(before, after) {
  const clean = normalizeBarrier(after);
  if (!before) return clean;
  return Object.fromEntries(Object.entries(clean).map(([key, value]) => [key, sameDesignValue(after[key], before[key]) ? before[key] : value]));
}

/**
 * What a form or a drawing changed of an item of a shared project (story 2.2): the values of `after`, as the page's rules
 * made them, whose values in `draft` are not as they were `before`. The rest is not rewritten, so what another person or an
 * agent saved stays as they saved it.
 */
export function editedFields(before, draft, after) {
  return Object.fromEntries(Object.entries(after).filter(([key]) => !sameDesignValue(draft[key], before[key])));
}

/**
 * `rows`, the measurements a note's form is saved with, as the page's rules made them from `drafts`, one for one: a label
 * that was not changed stays as it was `before`, spaces around it too, so that it keeps where it came from.
 */
export function keptLabels(rows, drafts, before) {
  const labels = new Set(before.map(({ label }) => label));
  return rows.map((row, index) => (labels.has(drafts[index].label) ? { ...row, label: drafts[index].label } : row));
}

/** What an edit of a stored wall changed: the values of `editedBarrier` that are not as they were `before`. */
export function barrierEdit(before, after) {
  return Object.fromEntries(Object.entries(editedBarrier(before, after)).filter(([key, value]) => value !== before[key]));
}

// What a shared project's page does with its buildings and floors (version 6 story 2.3, story 8): the change is made here,
// and the queue saves it as any other (../sync/saveQueue.js).

/** `project` with `name` on the building or floor `id`. */
export function withName(project, item, id, name) {
  const list = `${item}s`;
  return { ...project, [list]: project[list].map(one => (one.id === id ? { ...one, name } : one)) };
}

/**
 * `project` with a new floor, or a new building with its first floor, `floorId`, added at the end. A floor has `plan` and
 * nothing on it.
 */
export function withAdded(project, { item, id, buildingId, floorId = id, name, floorName = FIRST_FLOOR_NAME }, plan) {
  const floor = { id: floorId, buildingId: item === 'building' ? id : buildingId, name: item === 'building' ? floorName : name, plan, devices: [], routes: [], barriers: [] };
  return { ...project, buildings: item === 'building' ? [...project.buildings, { id, name }] : project.buildings, floors: [...project.floors, floor] };
}

/** `project` without a building or a floor that the store has nothing of (E03-REQ-51): a building goes with its floors. */
export function withoutPlace(project, item, id) {
  return {
    ...project,
    buildings: item === 'building' ? project.buildings.filter(building => building.id !== id) : project.buildings,
    floors: project.floors.filter(floor => (item === 'building' ? floor.buildingId : floor.id) !== id),
  };
}

/**
 * Remove in the list of floors (E03-REQ-51): takes the building or floor from the page, unless by now the store may have
 * it, which the list as last drawn may not show yet. Answers whether it did.
 */
export function nameRemoved(queue, change, item, id) {
  if (!queue.isUnsent({ item, id })) return false;
  change(before => withoutPlace(before, item, id));
  return true;
}

/**
 * Save in the form of a building or a floor, with the name it has accepted: the queue hears of the press, so that a name
 * it holds goes, also unchanged (E03-REQ-46), and the page gets the name. `change(update)` changes the project.
 */
export function nameSaved(queue, project, change, item, id, name) {
  queue.pressed({ item, id });
  if (project[`${item}s`].find(one => one.id === id)?.name === name) queue.resume();
  else change(before => withName(before, item, id, name));
}
