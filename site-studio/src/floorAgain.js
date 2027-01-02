// A deleted floor added again as a new one (version 6 story 2.6, part 5; E06-REQ-61, 62; INV-3). The store deletes only an
// empty floor, so what the page still has on a deleted one is the person's alone. It is copied here, each thing under a new
// identifier, and the save queue sends it as any other addition, the floor first (sync/saveQueue.js, `addAgain`). Nothing
// of the deleted floor is changed by this: it is let go by the queue, once the page has the new one. No React and no DOM.
import { DEVICE_PREFIXES } from '../shared/deviceRules.ts';
import { itemNameKey } from '../shared/projectItems.ts';
import { nextDeviceLabel } from './deviceLabel.js';
import { isLoaded } from './floorLoaded.js';
import { withAdded } from './projects/sharedProject.js';
import { ITEM_KINDS, floorKinds, listOf } from './sync/itemKinds.js';

/** The kinds that a floor keeps in a list of their own: what the window counts. A drawing's place and settings are not. */
const listed = () => floorKinds().filter(kind => ITEM_KINDS[kind].list);

/** How many items the page has on the floor. One that is not loaded has none on the page. */
export const countOn = floor => (isLoaded(floor) ? listed().reduce((count, kind) => count + listOf(floor, kind).length, 0) : 0);

/**
 * `project` with the floor `floorId` added again, at the end, as `{ project, floorId, count }`: `floorId` the new floor's,
 * `count` how many items went with it. Null where something on the floor names an item that is not on it, which could then
 * only be added under the old floor's identifier, or not at all.
 *
 * `newId(key)` answers the new identifier for `key`, the same one each time it is asked. `isGone({ item, id })` is whether
 * a building was deleted: the floor of a deleted one goes into the building of that name, or else into a new building of
 * that name, as its first floor (E06-REQ-62). `plan` is for a floor that the page never loaded, and `taken` every label
 * that the store has named to the page: a new device's number is a guess until the store gives one.
 */
export function floorAgain(project, floorId, { newId, isGone, plan, taken = [] }) {
  const old = project.floors.find(floor => floor.id === floorId);
  const held = isLoaded(old) ? listed().flatMap(kind => listOf(old, kind)) : [];
  const ids = new Map(held.map(({ id }) => [id, newId(id)]));
  const labels = [...project.floors.filter(isLoaded).flatMap(floor => floor.devices), ...taken];
  /** `object` of the kind `kind` as the new floor has it, or null. */
  const copy = (kind, object) => {
    const { names, values, withDevicesOf } = ITEM_KINDS[kind];
    let next = { ...object, id: ids.get(object.id) };
    if (kind === 'device') {
      // The old number is never used again (AD-6).
      next = { ...next, label: nextDeviceLabel(labels, object.type, DEVICE_PREFIXES[object.type]), provisional: true };
      labels.push(next);
    }
    const named = names?.(values(object)) ?? [];
    if (!named.length) return next;
    if (!named.every(id => ids.has(id))) return null;
    // A route's two devices and a note's one, each by its new identifier.
    const renamed = JSON.parse(JSON.stringify(values(object)), (_, value) => (named.includes(value) ? ids.get(value) : value));
    return withDevicesOf(next, renamed);
  };
  // A copy of the plan too: the drawing's place is known by the plan object that it was made of (sync/itemKinds.js).
  const { notLoaded, devicesTold, ...carried } = old;
  let floor = { ...carried, id: newId(floorId), plan: isLoaded(old) ? { ...old.plan } : plan, devices: [], routes: [], barriers: [] };
  if (isLoaded(old)) {
    for (const kind of listed()) {
      const objects = listOf(old, kind).map(object => copy(kind, object));
      if (objects.includes(null)) return null;
      if (objects.length) floor[ITEM_KINDS[kind].list] = objects;
      else if (old[ITEM_KINDS[kind].list]) floor[ITEM_KINDS[kind].list] = [];
    }
  }
  const building = project.buildings.find(({ id }) => id === old.buildingId);
  const isThere = one => !isGone({ item: 'building', id: one.id });
  const into = isThere(building) ? building : project.buildings.find(one => isThere(one) && itemNameKey(one.name) === itemNameKey(building.name));
  const buildingId = into?.id ?? newId(building.id);
  floor = { ...floor, buildingId };
  // Else a new building, whose first floor is this one.
  const buildings = into ? project.buildings : withAdded(project, { item: 'building', id: buildingId, floorId: floor.id, name: building.name }, floor.plan).buildings;
  return { project: { ...project, buildings, floors: [...project.floors, floor] }, floorId: floor.id, count: held.length };
}
