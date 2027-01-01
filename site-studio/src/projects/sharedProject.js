// A shared project in the workspace (story 2.1): the workspace's own model of the project, built from
// what the server answers when the project is opened, and the words the page shows for what is not
// available or not saved yet. Nothing here reads or writes the browser's stored project data.
import { sameDesignValue } from '../projectHistory.js';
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

/**
 * The workspace's model of `contents` (the project read's reply): the server's name, buildings and floors
 * under the server's identifiers, each floor with no drawing, and on it the items the server holds (story 2.2),
 * exactly as saved: `normalizeProject` cuts and rewrites texts, so they are put in after it. The first floor is the
 * one shown.
 */
export function sharedProjectModel(contents) {
  const model = normalizeProject({
    format: 'physec-studio',
    version: 2,
    id: contents.id,
    name: contents.name,
    activeFloorId: contents.floors[0]?.id,
    buildings: contents.buildings.map(({ id, name }) => ({ id, name: name.value })),
    floors: contents.floors.map(({ id, buildingId, name }) => ({ id, buildingId, name: name.value, plan: createBlankPlan(), devices: [], routes: [] })),
    costs: {},
  });
  return withItems(model, contents.items);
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
export function withAdded(project, { item, id, buildingId, floorId = id, name }, plan) {
  const floor = { id: floorId, buildingId: item === 'building' ? id : buildingId, name: item === 'building' ? FIRST_FLOOR_NAME : name, plan, devices: [], routes: [], barriers: [] };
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
