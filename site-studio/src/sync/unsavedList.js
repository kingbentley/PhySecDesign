// What the list of the save status shows of each item that is not saved (story 2.2, E01-REQ-21; UX section 5.1, S-01),
// worked out from the rows of `notSaved` (saveState.js), one for one: a row is never left out, as the header counts it.
import { ITEM_KINDS, everyItemIn, isOnlyOne, itemOf } from './itemKinds.js';
import { itemKey, standingReasons } from './saveState.js';

/**
 * Each of `rows` as the list shows it, in their order: `{ key, row, kind, name, place, state, typed, reasons }`. `kind` and
 * `name` are the item's own, a deleted one's from before; `place` is its building and floor, and of a building's or a
 * floor's name the building and the name that the store holds.
 */
export function listed(rows, project) {
  const items = new Map(everyItemIn(project).map(found => [itemKey(found), found]));
  const floors = new Map(project.floors.map(floor => [floor.id, floor]));
  const buildings = new Map(project.buildings.map(building => [building.id, building]));
  return [...rows].map(([key, row]) => {
    const { kind, name, spoken } = row.deleted ?? row.named ?? ITEM_KINDS[row.item].about(items.get(key)?.object ?? {});
    const floor = floors.get(row.floorId);
    const building = buildings.get(floor?.buildingId)?.name;
    return {
      key, row, kind, spoken, state: row.state, typed: row.typed, reasons: row.reasons,
      name: (name?.trim() || kind) + (row.deleted ? ' (deleted)' : ''),
      place: row.named ? row.named.place : (ITEM_KINDS[row.item].place?.(row, building) ?? [building, floor?.name]).filter(Boolean).join(' · '),
    };
  });
}

/** What is told of the items `news`, as `listed` has them, that have just become Unsaved, or are so for another reason now. */
export function newsText(news) {
  if (news.length === 1) return `${news[0].spoken ?? news[0].name}: ${standingReasons(news[0].row).join(' ')}`;
  return [...new Set(news.flatMap(({ row }) => standingReasons(row)))].join(' ');
}

/**
 * Where the workspace shows the item of a row: `{ floorId, select, at }`, what to select on its floor and its place on the
 * map. Both are undefined for one that is not there any more: its floor alone is shown. A floor's analysis settings are
 * shown also before they are an item, while a value of them is typed, and have a place only with an area of their own;
 * the capacity settings likewise, on no floor. A building or a floor has `inList`
 * instead, with `buildingId`: it is edited in the list of buildings and floors.
 */
export function placeOf(row, project) {
  if (row.named) return { floorId: row.floorId, inList: true };
  if (ITEM_KINDS[row.item].isName) return { inList: true, buildingId: row.item === 'building' ? row.id : project.floors.find(floor => floor.id === row.id)?.buildingId };
  const found = itemOf(project, row);
  const { select, at } = ITEM_KINDS[row.item];
  if (!found) return isOnlyOne(row.item) ? { floorId: row.floorId, select: select(row.id) } : { floorId: row.floorId };
  return { floorId: found.floorId, select: select(row.id), at: at(found.object, project.floors.find(floor => floor.id === found.floorId)) };
}
