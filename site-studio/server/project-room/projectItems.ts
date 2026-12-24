import type { EnteredTextSource } from "../../shared/enteredText";
import type { ProjectReply, WorkScopeState } from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ProjectAdmission } from "./admission";

// A project's own records in its room (story 2.1; AD-2, AD-5). The tables are created if absent under data
// format 1, as the installation's are (standing rule 8).
//
// - `project` has one row: which project this room holds, and when it was filled. A row means filled.
// - `scopes` holds the first work scope under the identifier the installation gave it.
// - `buildings` and `floors`: each item has an identifier that never changes, a `version` (1 when added,
//   for the base version an operation names), its place in the list, and its name with where the name came
//   from (AD-22): a source and a reference.
//
// The first filling writes one building, its ground floor and the scope in one transaction. It is not a
// person's change, so it adds no change-log entry and does not move the project's last activity. The two
// names it writes are recorded as the member's who created the project, by their account id.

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

/** What opening a project reads from its room. */
export type ProjectContents = Pick<ProjectReply, "scope" | "buildings" | "floors">;

type ItemRow = { id: string; version: number; name: string; name_source: EnteredTextSource; name_ref: string };

const itemOf = (row: ItemRow) => ({
  id: row.id,
  version: row.version,
  name: { value: row.name, source: row.name_source, ref: row.name_ref },
});

export class ProjectItems {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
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

  /** The scope, the buildings and the floors, each list in its own order. Writes nothing. */
  read(): ProjectContents {
    const sql = this.storage.sql;
    return {
      scope: sql.exec<{ id: string; name: string; state: WorkScopeState }>(`SELECT id, name, state FROM ${SCOPES_TABLE}`).one(),
      buildings: sql.exec<ItemRow>(`SELECT id, version, name, name_source, name_ref FROM ${BUILDINGS_TABLE} ORDER BY position, id`).toArray().map(itemOf),
      floors: sql
        .exec<ItemRow & { building_id: string }>(`SELECT id, building_id, version, name, name_source, name_ref FROM ${FLOORS_TABLE} ORDER BY position, id`)
        .toArray()
        .map((row) => ({ ...itemOf(row), buildingId: row.building_id })),
    };
  }
}
