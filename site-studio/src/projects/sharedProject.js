// A shared project in the workspace (story 2.1): the workspace's own model of the project, built from
// what the server answers when the project is opened, and the words the page shows for what is not
// available or not saved yet. Nothing here reads or writes the browser's stored project data.
import { createBlankPlan, normalizeProject } from '../projectModel.js';
import { PROJECTS_MESSAGES } from './projectsClient.js';

export const SHARED_PROJECT_MESSAGES = {
  noticeLabel: PROJECTS_MESSAGES.noticeLabel,
  notice: PROJECTS_MESSAGES.notice,
  // For a Viewer, who makes no changes: why the project may show so little.
  noticeViewOnly: 'This build saves only buildings and floors. Nothing else is kept when a page closes. Do not use it for real project data.',
  viewOnly: 'View only',
  becameViewOnly: 'You can no longer edit this project.',
  unavailable: 'Not available yet in a shared project.',
  scopeLabel: 'Work scope',
};

/**
 * The workspace's model of `contents` (the project read's reply): the server's name, buildings and floors
 * under the server's identifiers, each floor with no drawing and nothing on it, since only buildings and
 * floors are held by the server so far. The first floor is the one shown.
 */
export function sharedProjectModel(contents) {
  return normalizeProject({
    format: 'physec-studio',
    version: 2,
    id: contents.id,
    name: contents.name,
    activeFloorId: contents.floors[0]?.id,
    buildings: contents.buildings.map(({ id, name }) => ({ id, name: name.value })),
    floors: contents.floors.map(({ id, buildingId, name }) => ({ id, buildingId, name: name.value, plan: createBlankPlan(), devices: [], routes: [] })),
    costs: {},
  });
}

/**
 * `project` with the buildings and floors the server answered after a change (story 2.1): each one there gets the
 * server's name, and each new one is added at the end, a floor with `plan` and nothing on it.
 */
export function withSavedItems(project, items, plan) {
  const merged = (list, saved, added) => {
    const known = new Set(list.map(({ id }) => id));
    const names = new Map(saved.map(({ id, name }) => [id, name.value]));
    return [...list.map(item => names.has(item.id) ? { ...item, name: names.get(item.id) } : item), ...saved.filter(({ id }) => !known.has(id)).map(added)];
  };
  return {
    ...project,
    buildings: merged(project.buildings, items.buildings, ({ id, name }) => ({ id, name: name.value })),
    floors: merged(project.floors, items.floors, ({ id, buildingId, name }) => ({ id, buildingId, name: name.value, plan, devices: [], routes: [], barriers: [] })),
  };
}
