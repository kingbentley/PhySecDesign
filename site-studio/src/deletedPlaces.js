// A floor or a building of a shared project that was deleted and is still on the page (version 6 story 2.6, part 3;
// E06-REQ-42 to 49; INV-1, INV-3). The store deletes only an empty one, so what such a place still holds on the page is
// the person's alone. No React and no DOM, so that each question can be asked alone (tests/deleted-places.test.mjs).
//
// The save queue (sync/saveQueue.js) is the one place that knows which are deleted and decides when one goes. It hears
// of a deletion from a check's answer, whoever made it, or from a refusal of the page's own save that names the floor
// or the building.
//
// | The page's floor                                   | Deleted                  | It is then                                  |
// | -------------------------------------------------- | ------------------------ | ------------------------------------------- |
// | not loaded, or loaded and neither shown nor holding | goes                     | gone                                        |
// | shown, nothing unsaved or begun                    | stays, marked Deleted    | gone once another floor is shown            |
// | shown, something typed, dragged or drawn           | stays, the work goes on; | as the next row                             |
// |                                                    | ended as an edit: Unsaved |                                            |
// | with unsaved edits, additions not sent, or a name  | stays, each listed with  | gone once each was saved, removed or let go, |
// | not saved, shown or not                            | its reason               | and another floor is shown                  |
// | its name's form open with a text typed             | stays                    | as the others once the form is closed       |
//
// A building goes once none of its floors is on the page and nothing of its name is unsaved or typed. "A new floor in
// it" typed in its form, or added and not saved, keeps it, and its deleted floors with it. An addition for a deleted
// place is refused, by the store or by the queue without asking it, and is not sent again by itself. While a deleted
// floor or building is on the page it is no part of the project: nothing counts it, lists it or puts it in a file
// (`liveProject`), and its name is free.
//
// `places` below is what the queue tells of the page: `{ item, id, by, at }` each, `by` and `at` where a check told them.

const idsOf = (places, kind) => new Set(places.filter(({ item }) => item === kind).map(({ id }) => id));

/** The record of the deletion that takes `floor` out of the project, its own or else its building's, or undefined. */
export const goneFloor = (places, floor) => places.find(({ item, id }) => item === 'floor' && id === floor.id)
  ?? places.find(({ item, id }) => item === 'building' && id === floor.buildingId);

/**
 * Whether a name's form is open on the place itself, `formOpen` being the one that holds a text (App.jsx): on a floor its
 * rename, on a building its rename or "Add floor" in it. Not the renaming of a floor in the building, which is that floor's.
 */
export const isFormOpenOn = (formOpen, { item, id }) => Boolean(formOpen) && (item === 'floor'
  ? formOpen.item === 'floor' && formOpen.id === id
  : (formOpen.item === 'building' && formOpen.id === id) || (formOpen.item === 'newFloor' && formOpen.buildingId === id));

/** `project` without the deleted floors and buildings, which is what every count, window and file is made from. */
export function liveProject(project, places) {
  if (!places.length) return project;
  const buildings = idsOf(places, 'building');
  const floors = project.floors.filter(floor => !goneFloor(places, floor));
  return {
    ...project,
    buildings: project.buildings.filter(({ id }) => !buildings.has(id)),
    floors,
    activeFloorId: floors.some(({ id }) => id === project.activeFloorId) ? project.activeFloorId : floors[0]?.id,
  };
}

/** `project` with the floors and buildings of `removed`, `{ item, id }` each, taken off the page. */
export function withoutPlaces(project, removed) {
  const [buildings, floors] = [idsOf(removed, 'building'), idsOf(removed, 'floor')];
  if (!buildings.size && !floors.size) return project;
  return { ...project, buildings: project.buildings.filter(({ id }) => !buildings.has(id)), floors: project.floors.filter(({ id }) => !floors.has(id)) };
}

/**
 * Those of `rows`, as `notSaved` answers them (sync/saveState.js), that are on the floor or in the building `place`: what
 * is on it and its name, and of a building what is on its floors too.
 */
export function rowsOn(rows, project, { item, id }) {
  if (item === 'floor') return [...rows.values()].filter(row => row.item !== 'building' && row.floorId === id);
  const floors = new Set(project.floors.filter(floor => floor.buildingId === id).map(floor => floor.id));
  return [...rows.values()].filter(row => (row.item === 'building' ? row.id === id : floors.has(row.floorId)));
}
