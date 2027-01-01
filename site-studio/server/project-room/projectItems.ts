import type { Actor } from "../../shared/actor";
import type { EnteredText, EnteredTextSource } from "../../shared/enteredText";
import { BUILDINGS_MAX, FLOORS_MAX, itemNameKey, type ChangedItems, type ItemChange, type NewsOperation, type SavedItemChange } from "../../shared/projectItems";
import type { ProjectFloor, ProjectItem, ProjectReply, WorkScopeState } from "../../shared/projects";
import type { CurrentItem } from "../../shared/refusal";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ProjectAdmission } from "./admission";
import type { LoggedChange, LoggedOperation } from "./changeLog";
import { ITEMS_TABLE, SavedItems, isSavedItem, type DeviceLabels, type FloorGrowth } from "./savedItems";
import { savedKind } from "../../shared/savedItems";

// A project's own records in its room (story 2.1; AD-2, AD-5). The tables are created if absent under data
// format 1, as the installation's are (standing rule 8).
//
// - `project` has one row: which project this room holds, and when it was filled. A row means filled.
// - `scopes` holds the first work scope under the identifier the installation gave it.
// - `buildings` and `floors`: each item has an identifier that never changes, a `version` (1 when added,
//   for the base version an operation names), its place in the list, and its name with where the name came
//   from (AD-22): a source and a reference.
// - Every other kind of item is in savedItems.ts (story 2.2).
//
// The first filling writes one building, its ground floor and the scope in one transaction. It is not a
// person's change, so it adds no change-log entry and does not move the project's last activity. The two
// names it writes are recorded as the member's who created the project, by their account id.
//
// `apply` makes the changes of one operation, inside the operation's transaction (ProjectRoom.ts): whatever it
// refuses rolls the whole operation back. A name it writes comes from who acted: `agent` with the token's id, or
// `member` with the account's.

export const ROOM_PROJECT_TABLE = "project";
export const SCOPES_TABLE = "scopes";
export const BUILDINGS_TABLE = "buildings";
export const FLOORS_TABLE = "floors";

/** What a new project holds. */
export const FIRST_BUILDING_NAME = "Building A";
export const FIRST_FLOOR_NAME = "Ground floor";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${ROOM_PROJECT_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     project_id TEXT NOT NULL,
     filled_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${SCOPES_TABLE} (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     state TEXT NOT NULL,
     started_by TEXT NOT NULL,
     started_by_name TEXT NOT NULL,
     started_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${BUILDINGS_TABLE} (
     id TEXT PRIMARY KEY,
     version INTEGER NOT NULL,
     position INTEGER NOT NULL,
     name TEXT NOT NULL,
     name_source TEXT NOT NULL,
     name_ref TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${FLOORS_TABLE} (
     id TEXT PRIMARY KEY,
     building_id TEXT NOT NULL REFERENCES ${BUILDINGS_TABLE} (id),
     version INTEGER NOT NULL,
     position INTEGER NOT NULL,
     name TEXT NOT NULL,
     name_source TEXT NOT NULL,
     name_ref TEXT NOT NULL
   )`,
];

/** What a reading of a project takes from its room. */
export type ProjectContents = Pick<ProjectReply, "scope" | "buildings" | "floors" | "projectItems" | "floor">;

type ItemKind = "building" | "floor";
/** A change to a building or a floor. */
type PlaceChange = Exclude<ItemChange, SavedItemChange>;
const TABLE_OF = { building: BUILDINGS_TABLE, floor: FLOORS_TABLE } as const satisfies Record<ItemKind, string>;

type ItemRow = { id: string; version: number; name: string; name_source: EnteredTextSource; name_ref: string };

type FloorRow = ItemRow & { building_id: string };

const itemOf = (row: ItemRow): ProjectItem => ({
  id: row.id,
  version: row.version,
  name: { value: row.name, source: row.name_source, ref: row.name_ref },
});
const floorOf = (row: FloorRow): ProjectFloor => ({ ...itemOf(row), buildingId: row.building_id });

/** Where a name comes from when `actor` writes it (AD-22). */
const writtenBy = ({ accountId, via }: Actor): Pick<EnteredText, "source" | "ref"> => (via === null ? { source: "member", ref: accountId } : { source: "agent", ref: via.tokenId });

export class ProjectItems {
  private readonly saved: SavedItems;

  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
    this.saved = new SavedItems(storage);
  }

  /**
   * Fills an empty room from the installation's record; a filled one is left as it is. Synchronous and one
   * transaction, so two first requests at once fill it once. A room that holds another project's records
   * refuses: `internal_error`.
   */
  fillOnce({ project, scope }: ProjectAdmission, now: number): void {
    const sql = this.storage.sql;
    const held = sql.exec<{ project_id: string }>(`SELECT project_id FROM ${ROOM_PROJECT_TABLE} WHERE id = 1`).toArray()[0];
    if (held) {
      if (held.project_id !== project.id) throw new OperationRefusal("internal_error");
      return;
    }
    this.storage.transactionSync(() => {
      const buildingId = crypto.randomUUID();
      const source: EnteredTextSource = "member";
      sql.exec(`INSERT INTO ${ROOM_PROJECT_TABLE} (id, project_id, filled_at) VALUES (1, ?, ?)`, project.id, now);
      sql.exec(
        `INSERT INTO ${SCOPES_TABLE} (id, name, state, started_by, started_by_name, started_at) VALUES (?, ?, ?, ?, ?, ?)`,
        scope.id,
        scope.name,
        scope.state,
        scope.startedBy,
        scope.startedByName,
        scope.startedAt,
      );
      sql.exec(
        `INSERT INTO ${BUILDINGS_TABLE} (id, version, position, name, name_source, name_ref) VALUES (?, 1, 1, ?, ?, ?)`,
        buildingId,
        FIRST_BUILDING_NAME,
        source,
        scope.startedBy,
      );
      sql.exec(
        `INSERT INTO ${FLOORS_TABLE} (id, building_id, version, position, name, name_source, name_ref) VALUES (?, ?, 1, 1, ?, ?, ?)`,
        crypto.randomUUID(),
        buildingId,
        FIRST_FLOOR_NAME,
        source,
        scope.startedBy,
      );
    });
  }

  /**
   * The scope, the buildings, the floors with how many devices stand on each, the items that stand on no floor, and the
   * content of the floor `floorId`, or of the first without one; no content where the project has no such floor
   * (version 6 story 2.6). Each list in its own order. Writes nothing.
   */
  read(floorId?: string): ProjectContents {
    const sql = this.storage.sql;
    const floors = sql
      .exec<FloorRow & { devices: number }>(
        `SELECT id, building_id, version, name, name_source, name_ref,
           (SELECT COUNT(*) FROM ${ITEMS_TABLE} WHERE floor_id = ${FLOORS_TABLE}.id AND kind = 'device') AS devices
         FROM ${FLOORS_TABLE} ORDER BY position, id`,
      )
      .toArray()
      .map((row) => ({ ...floorOf(row), devices: row.devices }));
    const shown = floorId === undefined ? floors[0] : floors.find((floor) => floor.id === floorId);
    return {
      scope: sql.exec<{ id: string; name: string; state: WorkScopeState }>(`SELECT id, name, state FROM ${SCOPES_TABLE}`).one(),
      buildings: sql.exec<ItemRow>(`SELECT id, version, name, name_source, name_ref FROM ${BUILDINGS_TABLE} ORDER BY position, id`).toArray().map(itemOf),
      floors,
      projectItems: this.saved.read(null),
      floor: shown ? { floorId: shown.id, items: this.saved.read(shown.id) } : null,
    };
  }

  /**
   * Makes an operation's changes, in their order, and answers each item before and after. Synchronous: call it
   * inside the operation's `transactionSync`, which a refusal rolls back. It refuses, naming the field but for `item_limit`:
   * - first, before any write: `item_exists` for a new identifier the project uses for anything, or used for an item
   *   since deleted, or that comes twice; `item_not_found` for an item, a floor's building or an item's floor that is
   *   not in the project; `invalid_input` for a second change of one item; then `item_changed`, with every item whose
   *   version is no longer the one named;
   * - `invalid_input` for a changed value that breaks a rule together with those the item keeps, and for a device that
   *   an item names and its floor does not have;
   * - then the rules that span items, on the project as the whole operation leaves it, so that two items may
   *   exchange their names: `item_name_taken`, `item_limit` and `item_floor_full`.
   */
  apply(changes: readonly ItemChange[], actor: Actor): LoggedChange[] {
    this.check(changes);
    const from = writtenBy(actor);
    const labels: DeviceLabels = {};
    const grown: FloorGrowth = new Map();
    const made = changes.flatMap((change, index) => {
      if (isSavedItem(change)) return [this.saved.make(change, index, from, labels, grown)];
      return change.action === "rename" ? [this.rename(change, from)] : this.add(change, from);
    });
    changes.forEach((change, index) => {
      if (!isSavedItem(change)) this.checkNames(change, index);
    });
    this.saved.checkDevices(changes);
    this.saved.checkLimits(changes.filter(isSavedItem));
    this.saved.checkSizes(grown);
    const { buildings, floors } = this.storage.sql
      .exec<{ buildings: number; floors: number }>(`SELECT (SELECT COUNT(*) FROM ${BUILDINGS_TABLE}) AS buildings, (SELECT COUNT(*) FROM ${FLOORS_TABLE}) AS floors`)
      .one();
    const adds = changes.some((change) => change.action === "add");
    if (adds && (buildings > BUILDINGS_MAX || floors > FLOORS_MAX)) throw new OperationRefusal("item_limit");
    return made;
  }

  private check(changes: readonly ItemChange[]): void {
    const added = new Map<string, ItemChange["item"]>();
    // By kind and identifier: a later kind of item may have its floor's identifier.
    const named = new Set<string>();
    const stale: CurrentItem[] = [];
    let staleField: string | undefined;
    const addNew = (kind: ItemChange["item"], id: string, field: string) => {
      if (added.has(id) || this.uses(id)) throw new OperationRefusal("item_exists", field);
      added.set(id, kind);
    };
    changes.forEach((change, index) => {
      const at = `changes.${index}`;
      if (change.action !== "add") {
        const key = `${change.item} ${change.id}`;
        if (named.has(key)) throw new OperationRefusal("invalid_input", `${at}.id`);
        named.add(key);
        const now = isSavedItem(change) ? this.saved.item(change.item, change.id) : this.place(change.item, change.id);
        if (now === null) throw new OperationRefusal("item_not_found", `${at}.id`);
        if (now.version === change.version) return;
        stale.push(now);
        staleField ??= `${at}.version`;
      } else if (isSavedItem(change)) {
        const { namedByFloor, namedByProject } = savedKind(change.item);
        const floorId = change.floorId ?? "";
        if (!namedByProject && added.get(floorId) !== "floor" && this.item("floor", floorId) === null) throw new OperationRefusal("item_not_found", `${at}.floorId`);
        if (!namedByFloor && !namedByProject) {
          addNew(change.item, change.id, `${at}.id`);
          return;
        }
        // A placement and analysis settings are named by their floor, which has one of each, and capacity settings by
        // the project. One it has already is another's first.
        const key = `${change.item} ${change.id}`;
        if (change.id !== (namedByProject ? this.projectId() : floorId) || named.has(key)) throw new OperationRefusal("invalid_input", `${at}.id`);
        named.add(key);
        const now = this.saved.item(change.item, change.id);
        if (now === null) return;
        stale.push(now);
        staleField ??= `${at}.id`;
      } else if (change.item === "building") {
        addNew("building", change.id, `${at}.id`);
        addNew("floor", change.floor.id, `${at}.floor.id`);
      } else {
        if (added.get(change.buildingId) !== "building" && this.item("building", change.buildingId) === null) throw new OperationRefusal("item_not_found", `${at}.buildingId`);
        addNew("floor", change.id, `${at}.id`);
      }
    });
    if (stale.length > 0) throw new OperationRefusal("item_changed", staleField, undefined, stale);
  }

  /** The identifier of the project that the room holds. */
  private projectId(): string {
    return this.storage.sql.exec<{ project_id: string }>(`SELECT project_id FROM ${ROOM_PROJECT_TABLE} WHERE id = 1`).one().project_id;
  }

  /** A building or a floor as a change made from an old version is answered it. */
  private place(item: ItemKind, id: string): CurrentItem | null {
    const now = this.item(item, id);
    return now && { item, id: now.id, version: now.version, name: now.name };
  }

  /** Whether the project has this identifier already, for an item of any kind, one since deleted, its scope or itself. */
  private uses(id: string): boolean {
    return (
      this.saved.uses(id) ||
      this.storage.sql
        .exec(
          `SELECT id FROM ${BUILDINGS_TABLE} WHERE id = ?1 UNION ALL SELECT id FROM ${FLOORS_TABLE} WHERE id = ?1
           UNION ALL SELECT id FROM ${SCOPES_TABLE} WHERE id = ?1 UNION ALL SELECT project_id FROM ${ROOM_PROJECT_TABLE} WHERE project_id = ?1`,
          id,
        )
        .toArray().length > 0
    );
  }

  private item(kind: "floor", id: string): ProjectFloor | null;
  private item(kind: ItemKind, id: string): ProjectItem | null;
  private item(kind: ItemKind, id: string): ProjectItem | null {
    const [row] = this.storage.sql.exec<ItemRow | FloorRow>(`SELECT * FROM ${TABLE_OF[kind]} WHERE id = ?`, id).toArray();
    if (!row) return null;
    return "building_id" in row ? floorOf(row) : itemOf(row);
  }

  private add(change: Extract<PlaceChange, { action: "add" }>, from: Pick<EnteredText, "source" | "ref">): LoggedChange[] {
    const next = (table: string) => `(SELECT COALESCE(MAX(position), 0) + 1 FROM ${table})`;
    const addFloor = (id: string, buildingId: string, name: string): LoggedChange => {
      this.storage.sql.exec(
        `INSERT INTO ${FLOORS_TABLE} (id, building_id, version, position, name, name_source, name_ref) VALUES (?, ?, 1, ${next(FLOORS_TABLE)}, ?, ?, ?)`,
        id,
        buildingId,
        name,
        from.source,
        from.ref,
      );
      return { item: "floor", before: null, after: { id, version: 1, name: { value: name, ...from }, buildingId } };
    };
    if (change.item === "floor") return [addFloor(change.id, change.buildingId, change.name)];
    this.storage.sql.exec(
      `INSERT INTO ${BUILDINGS_TABLE} (id, version, position, name, name_source, name_ref) VALUES (?, 1, ${next(BUILDINGS_TABLE)}, ?, ?, ?)`,
      change.id,
      change.name,
      from.source,
      from.ref,
    );
    return [
      { item: "building", before: null, after: { id: change.id, version: 1, name: { value: change.name, ...from } } },
      addFloor(change.floor.id, change.id, change.floor.name),
    ];
  }

  private rename(change: Extract<ItemChange, { action: "rename" }>, from: Pick<EnteredText, "source" | "ref">): LoggedChange {
    const before = this.item(change.item, change.id);
    if (before === null) throw new Error("An item was renamed that `check` did not find.");
    // A token that sends a name just as stored leaves it its writer's (E27-REQ-21).
    const name = from.source === "agent" && before.name.value === change.name ? before.name : { value: change.name, ...from };
    this.storage.sql.exec(
      `UPDATE ${TABLE_OF[change.item]} SET version = version + 1, name = ?, name_source = ?, name_ref = ? WHERE id = ?`,
      name.value,
      name.source,
      name.ref,
      change.id,
    );
    const after = { ...before, version: before.version + 1, name };
    return { item: change.item, before, after } as LoggedChange;
  }

  /** Refuses a name `change` gave that another building, or another floor of the same building, has. */
  private checkNames(change: PlaceChange, index: number): void {
    const taken = (id: string, name: string, siblings: ItemRow[]) => siblings.some((sibling) => sibling.id !== id && itemNameKey(sibling.name) === itemNameKey(name));
    // A new building's one floor has no siblings, but for one added to it in the same operation, which is checked itself.
    const siblings =
      change.item === "building"
        ? this.storage.sql.exec<ItemRow>(`SELECT * FROM ${BUILDINGS_TABLE}`).toArray()
        : this.storage.sql.exec<ItemRow>(`SELECT * FROM ${FLOORS_TABLE} WHERE building_id = (SELECT building_id FROM ${FLOORS_TABLE} WHERE id = ?)`, change.id).toArray();
    if (taken(change.id, change.name, siblings)) throw new OperationRefusal("item_name_taken", `changes.${index}.name`);
  }

  /**
   * Logged operations as a check is answered them (story 2.27; E27-REQ-12 to 14): of each, the items that it left in the
   * version that the project holds now, and those that it deleted, so that nothing an item no longer has is sent. One that
   * nothing is left of is left out. Call it in the synchronous step that read the log.
   */
  news(operations: readonly LoggedOperation[]): NewsOperation[] {
    const held = new Map<string, number | undefined>();
    const versionNow = ({ item }: LoggedChange, id: string) => {
      const key = `${item} ${id}`;
      if (!held.has(key)) {
        const [row] =
          item === "building" || item === "floor"
            ? this.storage.sql.exec<{ version: number }>(`SELECT version FROM ${TABLE_OF[item]} WHERE id = ?`, id).toArray()
            : [this.saved.version(item, id)];
        held.set(key, row?.version);
      }
      return held.get(key);
    };
    return operations.flatMap((operation) => {
      // A deletion stays so: an identifier is never used again.
      const changes = operation.changes.filter((change) => change.after === null || versionNow(change, change.after.id) === change.after.version);
      return changes.length === 0 ? [] : [ProjectItems.operationNews({ ...operation, changes })];
    });
  }

  /** A logged operation as a check is answered it: as `changed` has it, each deletion with the version that was deleted. */
  private static operationNews({ sequence, at, accountId, name, tokenName, changes }: LoggedOperation): NewsOperation {
    const { buildings, floors, items, deleted } = ProjectItems.changed(changes);
    const versionOf = new Map(changes.map(({ before }) => (before ? [before.id, before.version] : ["", 0])));
    return {
      sequence,
      at: new Date(at).toISOString(),
      by: { accountId, name, tokenName },
      changed: { buildings, floors, items },
      deleted: deleted.map((one) => ({ ...one, version: versionOf.get(one.id)! })),
    };
  }

  /** What an operation answers: each item it added or changed, as it is after it, and each it deleted. */
  static changed(changes: readonly LoggedChange[]): ChangedItems {
    const saved = changes.filter((change) => change.item !== "building" && change.item !== "floor");
    return {
      buildings: changes.flatMap((change) => (change.item === "building" ? [change.after] : [])),
      floors: changes.flatMap((change) => (change.item === "floor" ? [change.after] : [])),
      items: saved.flatMap(({ after }) => (after === null ? [] : [after])),
      // Only a kind that may be deleted is ever without an `after`.
      deleted: saved.flatMap(({ item, before, after }) => (before === null || after !== null ? [] : [{ item: item as ChangedItems["deleted"][number]["item"], id: before.id }])),
    };
  }
}
