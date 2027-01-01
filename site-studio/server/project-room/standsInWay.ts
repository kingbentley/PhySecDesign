import type { Standing } from "../../shared/refusal";
import { savedKind, type SavedKindName } from "../../shared/savedItems";
import { GOING_WITH_FLOOR, ITEMS_TABLE } from "./savedItems";

// What stands in the way of deleting a floor or a building (version 6 story 2.6; E06-REQ-32, 33; INV-4): the one place
// that says it. A later story that adds a record which is no item of a floor, and that a floor or a building is used by
// (a saved revision, say), adds its question here, with how it is called and its first records. An item needs nothing:
// every kind on a floor stands in the way unless it says that it goes with its floor (`goesWithFloor`).

/** How many of what stands in the way are named; all are counted. */
export const STANDING_NAMED = 20;

const GOING = GOING_WITH_FLOOR.map((kind) => `'${kind}'`).join(", ");
const ON_FLOOR = `FROM ${ITEMS_TABLE} WHERE floor_id = ? AND kind NOT IN (${GOING || "''"})`;
/** A wall and a solid obstruction are one kind here, and two to a person. */
const TYPE = "CASE WHEN kind = 'obstruction' THEN json_extract(content, '$.type') END";

/** What the floor holds that keeps it from being deleted, or null for an empty one. */
export function onFloor(sql: SqlStorage, floorId: string): Standing | null {
  const counts = sql
    .exec<{ kind: SavedKindName; type: string | null; count: number }>(`SELECT kind, ${TYPE} AS type, COUNT(*) AS count ${ON_FLOOR} GROUP BY kind, type ORDER BY kind, type`, floorId)
    .toArray();
  if (counts.length === 0) return null;
  const first = sql
    .exec<{ id: string; kind: SavedKindName; type: string | null; content: string }>(`SELECT id, kind, ${TYPE} AS type, content ${ON_FLOOR} ORDER BY kind, type, position, id LIMIT ${STANDING_NAMED}`, floorId)
    .toArray();
  return {
    counts: counts.map(({ kind, type, count }) => ({ item: kind, ...(type === null ? {} : { type }), count })),
    first: first.map(({ id, kind, type, content }) => {
      const values = JSON.parse(content) as Record<string, unknown>;
      const name = values[savedKind(kind).texts[0]!] as Standing["first"][number]["name"];
      return { item: kind, ...(type === null ? {} : { type }), id, name, ...(typeof values.label === "string" ? { label: values.label } : {}) };
    }),
  };
}

/** The floors that keep the building from being deleted, or null for one that has none. */
export function inBuilding(sql: SqlStorage, buildingId: string): Standing | null {
  const { count } = sql.exec<{ count: number }>("SELECT COUNT(*) AS count FROM floors WHERE building_id = ?", buildingId).one();
  if (count === 0) return null;
  const first = sql
    .exec<{ id: string; name: string; name_source: Standing["first"][number]["name"]["source"]; name_ref: string }>(
      `SELECT id, name, name_source, name_ref FROM floors WHERE building_id = ? ORDER BY position, id LIMIT ${STANDING_NAMED}`,
      buildingId,
    )
    .toArray();
  return {
    counts: [{ item: "floor", count }],
    first: first.map((row) => ({ item: "floor", id: row.id, name: { value: row.name, source: row.name_source, ref: row.name_ref } })),
  };
}
