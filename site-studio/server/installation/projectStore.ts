import { viaText } from "../../shared/actor";
import {
  PROJECTS_READ_LIMIT,
  type AllProjectsReply,
  type MembershipRole,
  type ProjectCreated,
  type ProjectsReply,
  type WorkScopeState,
} from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ProjectAdmission } from "../project-room/admission";
// gate.ts imports this file's table name; each reads the other's export only when called.
import { mayCreateProject, type Gate, type GateInput } from "./gate";
import { USERS_TABLE } from "./setupStore";
// membershipStore.ts imports this file's collator; each reads the other's export only when called.
import { PROJECT_MEMBERS_TABLE, type MembershipStore } from "./membershipStore";
import type { SettingsStore } from "./settingsStore";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";

// The project catalogue in the installation object (story 1.7, spec 1; AD-17, D-1). The table is
// created if absent under data format 1, beside the other stores' tables (standing rule 8), so
// Epic 9's fix for tables created before the format check moves it with them.
//
// - A row holds a random identifier (`crypto.randomUUID()`, lower case), the name as stored (trimmed
//   and NFC, 1 to 120 characters, CA-21; names may repeat), the creator's account id and the
//   creator's name at the time (`created_by_name`, never updated: a later rename leaves it), how it
//   was made (`created_via`, null for a signed-in person; AD-22's agent marking) and the creation time
//   (UTC milliseconds).
// - The same row holds what the lists show of the project's active work scope (story 2.1): its random
//   identifier, its name as stored (CB-01), its state, and who started it (account id, the account's
//   name at the time, never updated) and when. A project and its first scope are one insert, so a
//   refused scope name leaves no project. The project's own store holds the scope's record under
//   the same identifier, and fills itself from this row on its first admitted request (`projectRecord`). `last_activity_at` is the creation time until a change is saved, then the
//   latest saved change's, written after the change (`recordActivity`).
// - Every operation is decided by the access gate (story 1.8, D-2): `identify` is its only await, the
//   deciding clock is read once after it (story 1.6's D-15), and `decide`, for the routes the
//   operation accepts (fixed where it is registered), runs in the same synchronous step as the read
//   or write, inside its `transactionSync` when it writes. The gate refuses `not_signed_in`
//   (`access_changed` for a session ended by deactivation, story 1.9's D-2), `account_changed` (the create's page binding, D-9), `administrator_only` and `project_not_found`;
//   no access check is left here. The store works for the gate's actor (D-8) and scopes the list by
//   `seesAllProjects` and membership (D-11).
// - No project room is called from here. This row lives only here; no operation of this object is on the
//   revision restore path, so a restore leaves them, the work scope included, unchanged (standing
//   rule 9).
// - Story 1.14 (spec 3b; D-2, D-6, D-7): a creation appends `project_created` in its step, the gate's
//   actor acting, with the project's id and name. A refusal writes none.
// - Story 1.15 (spec 4; D-7, D-8, D-11): the create route is person only; whether a standard account
//   may create is the gate's rule (`mayCreateProject`), never checked here. The list's `canCreate`
//   answers the same rule in the list's step. A standard creator becomes the project's Editor in the
//   creating step (`MembershipStore.addCreator`, no entry of its own); an administrator's creation
//   adds no row. The `project_created` entry is marked `viaAdministration` when the creator is an
//   administrator, and says `creatorMadeEditor` for a standard creator.
//
// No refusal carries a value; nothing here logs.

export const PROJECTS_TABLE = "projects";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${PROJECTS_TABLE} (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_by TEXT NOT NULL,
     created_by_name TEXT NOT NULL,
     created_via TEXT,
     created_at INTEGER NOT NULL,
     scope_id TEXT NOT NULL,
     scope_name TEXT NOT NULL,
     scope_state TEXT NOT NULL,
     scope_started_by TEXT NOT NULL,
     scope_started_by_name TEXT NOT NULL,
     scope_started_at INTEGER NOT NULL,
     last_activity_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS ${PROJECTS_TABLE}_creator ON ${PROJECTS_TABLE} (created_by, created_at)`,
];

/**
 * The most projects one account may create in a sliding hour: one every 18 seconds for the whole hour,
 * which nobody types; well above an import of a customer's whole list; and the lists show 2,000.
 */
export const PROJECTS_CREATED_PER_HOUR = 200;
const HOUR_MS = 60 * 60 * 1000;

/**
 * The creation time of the newest but PROJECTS_CREATED_PER_HOUR - 1 of an account's projects made in the
 * hour up to a time: a row exactly when the account has made that many. A row dated ahead of the clock
 * does not count. The count is exact because nothing deletes a project; a story that deletes rows would
 * make this forget the deleted ones.
 */
export const CREATE_LIMIT_QUERY = `SELECT created_at FROM ${PROJECTS_TABLE}
   WHERE created_by = ? AND created_at > ? AND created_at <= ?
   ORDER BY created_at DESC LIMIT 1 OFFSET ${PROJECTS_CREATED_PER_HOUR - 1}`;

/** The state a work scope starts in. */
const FIRST_SCOPE_STATE: WorkScopeState = "in_progress";

/** Creating a project: its name and its first work scope's, as the route checked them (the actor and the page binding are the gate's). */
export interface CreateProjectInput {
  name: string;
  scopeName: string;
}

/** One project the caller may open, with the caller's role in it (D-11): the list reply's item. */
export type ListedProject = ProjectsReply["projects"][number];

/** What the list operation answers (D-11): each project with the caller's role in it, as the route answers it. */
export interface ProjectsListed {
  canCreate: boolean;
  projects: ListedProject[];
  projectsTruncated: boolean;
}

/**
 * Sorts by name with `Intl.Collator("en", { sensitivity: "accent" })` (letter case ignored, accents
 * not; SQLite's NOCASE folds ASCII only), then by creation time, then by identifier (D-2). Story 1.8's
 * members read sorts people's names with it too (D-10).
 */
export const NAME_ORDER = new Intl.Collator("en", { sensitivity: "accent" });

type ProjectRow = {
  id: string;
  name: string;
  created_at: number;
};

/** The columns `projectRecord` reads. */
type AdmissionRow = {
  id: string;
  name: string;
  scope_id: string;
  scope_name: string;
  scope_state: WorkScopeState;
  scope_started_by: string;
  scope_started_by_name: string;
  scope_started_at: number;
  last_activity_at: number;
};

/** The columns both lists show beside the name (story 2.1), read from the table under the alias `p`. */
type ScopeColumns = { scope_name: string; scope_state: WorkScopeState; last_activity_at: number };
const SCOPE_COLUMNS = "p.scope_name AS scope_name, p.scope_state AS scope_state, p.last_activity_at AS last_activity_at";

/** A row's active work scope and last activity, as both lists answer them. */
const scopeAndActivity = (row: ScopeColumns) => ({
  scope: { name: row.scope_name, state: row.scope_state },
  lastActivityAt: new Date(row.last_activity_at).toISOString(),
});

/** Answers a sorted copy; the rows passed are left in their order. */
export function sortProjects<T extends ProjectRow>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => NAME_ORDER.compare(a.name, b.name) || a.created_at - b.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export class ProjectStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly gate: Gate,
    private readonly activityLog: ActivityLog,
    /** Story 1.15 (D-8): the creator's Editor row. */
    private readonly memberships: MembershipStore,
    /** Story 1.15 (D-7): whether standard users may create projects, for the list's `canCreate`. */
    private readonly settings: SettingsStore,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * The projects the caller may open (D-11), sorted (D-2), each with the caller's role in it. With
   * `seesAllProjects` (an administrator): every project, each `editor`. Otherwise: the projects whose
   * membership row has a role, each with that role. `canCreate` answers the gate's own creation rule
   * (`mayCreateProject`, story 1.15's D-7) with the setting read in this step: true for an
   * administrator, and for a standard account while standard users may create projects. For an access
   * token (story 1.19; CG-10, CG-24): the projects with a stored role, an administrator's too, cut to the
   * token's, and `canCreate` false. Each project carries its active scope and last activity, and the
   * list is cut to PROJECTS_READ_LIMIT after the sort (story 2.1). Writes nothing. The gate decides
   * for `accepts`.
   * `decidingClock` is read once, after the cookie's hash is made (D-15); it defaults to `now`.
   */
  async listProjects(gate: GateInput | null | undefined, accepts: readonly string[], now: number, decidingClock: () => number = () => now): Promise<ProjectsListed> {
    const caller = await this.gate.identify(gate);
    // From here to the return there is no await: the decision and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    const admitted = this.gate.decide(caller, decideAt, accepts);
    const rows = admitted.seesAllProjects
      ? this.sql
          .exec<ProjectRow & ScopeColumns & { role: MembershipRole }>(
            `SELECT p.id AS id, p.name AS name, p.created_at AS created_at, 'editor' AS role, ${SCOPE_COLUMNS} FROM ${PROJECTS_TABLE} p`,
          )
          .toArray()
      : this.sql
          .exec<ProjectRow & ScopeColumns & { role: MembershipRole }>(
            `SELECT p.id AS id, p.name AS name, p.created_at AS created_at, m.role AS role, ${SCOPE_COLUMNS}
               FROM ${PROJECTS_TABLE} p JOIN ${PROJECT_MEMBERS_TABLE} m ON m.project_id = p.id
               WHERE m.account_id = ? AND m.role IS NOT NULL`,
            admitted.actor.accountId,
          )
          .toArray()
          .filter((row) => admitted.session !== null || admitted.projects === "all" || admitted.projects.includes(row.id));
    return {
      canCreate: admitted.session !== null && mayCreateProject(admitted.role, this.settings.standardUsersCreate()),
      projects: sortProjects(rows)
        .slice(0, PROJECTS_READ_LIMIT)
        .map((row) => ({
          id: row.id,
          name: row.name,
          createdAt: new Date(row.created_at).toISOString(),
          role: row.role,
          ...scopeAndActivity(row),
        })),
      projectsTruncated: rows.length > PROJECTS_READ_LIMIT,
    };
  }

  /**
   * Every project of the installation with its member count (story 1.12, D-2), and its active scope
   * and last activity as the list answers them (story 2.1), for Administration's
   * Projects table. The gate decides for `accepts` (the route is administrator only, so the gate
   * refuses a standard account; nothing here tests a role). Each project's count is its membership
   * rows with a role, deactivated accounts and administrators included (D-9, D-13); a removed
   * member's row has no role and is not counted. The rows are sorted with `sortProjects` and only
   * then cut to PROJECTS_READ_LIMIT, `projectsTruncated` saying when more exist. Writes nothing.
   * `decidingClock` as for `listProjects`.
   */
  async allProjects(gate: GateInput | null | undefined, accepts: readonly string[], now: number, decidingClock: () => number = () => now): Promise<AllProjectsReply> {
    const caller = await this.gate.identify(gate);
    // From here to the return there is no await: the decision and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    this.gate.decide(caller, decideAt, accepts);
    const rows = this.sql
      .exec<ProjectRow & ScopeColumns & { member_count: number }>(
        `SELECT p.id AS id, p.name AS name, p.created_at AS created_at, ${SCOPE_COLUMNS},
                (SELECT COUNT(*) FROM ${PROJECT_MEMBERS_TABLE} m WHERE m.project_id = p.id AND m.role IS NOT NULL) AS member_count
           FROM ${PROJECTS_TABLE} p`,
      )
      .toArray();
    const sorted = sortProjects(rows);
    return {
      projects: sorted.slice(0, PROJECTS_READ_LIMIT).map((row) => ({
        id: row.id,
        name: row.name,
        createdAt: new Date(row.created_at).toISOString(),
        memberCount: row.member_count,
        ...scopeAndActivity(row),
      })),
      projectsTruncated: sorted.length > PROJECTS_READ_LIMIT,
    };
  }

  /**
   * Creates a project for the gate's actor, in one synchronous step with the gate's decision for
   * `accepts`: the creator's id and name at the time (D-8), no via for a person, and the deciding
   * time; a standard creator's Editor row in the same step (story 1.15, D-8). The first work scope is
   * in the same row (story 2.1): in progress, started by the same actor at the same time, which is the
   * project's last activity too. The gate refuses first, writing nothing. Answers the id, the name and
   * the scope as stored. An account, an administrator's too, that has created PROJECTS_CREATED_PER_HOUR
   * projects in the last hour is refused `project_create_wait`, after the gate, writing nothing.
   * `decidingClock` as for `listProjects`.
   */
  async createProject(
    gate: GateInput | null | undefined,
    accepts: readonly string[],
    input: CreateProjectInput,
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<ProjectCreated> {
    const caller = await this.gate.identify(gate);
    const id = crypto.randomUUID();
    const scopeId = crypto.randomUUID();
    // From here to the return there is no await: the decision and the write are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const { actor, seesAllProjects } = this.gate.decide(caller, decideAt, accepts);
      this.checkCreateLimit(actor.accountId, decideAt);
      this.sql.exec(
        `INSERT INTO ${PROJECTS_TABLE} (id, name, created_by, created_by_name, created_via, created_at,
           scope_id, scope_name, scope_state, scope_started_by, scope_started_by_name, scope_started_at, last_activity_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        input.name,
        actor.accountId,
        actor.name,
        viaText(actor.via),
        decideAt,
        scopeId,
        input.scopeName,
        FIRST_SCOPE_STATE,
        actor.accountId,
        actor.name,
        decideAt,
        decideAt,
      );
      // Story 1.15 (spec 4; D-8): a standard creator (admitted by the gate's creation rule) becomes the
      // project's Editor in this step; an administrator, who opens every project as Editor, gets no row.
      // The gate's `seesAllProjects` says which (true for an administrator), never a role test here.
      const byAdministrator = seesAllProjects;
      if (!byAdministrator) this.memberships.addCreator(id, actor, decideAt);
      // Story 1.14 (spec 3b; D-2, D-6, D-7): the creation, in this step at its deciding time, the gate's
      // actor acting and the project by its id and name. Story 1.15 (D-11, I17): marked
      // `viaAdministration` when the creator is an administrator (the mark follows the creator's role,
      // read by the gate in this step, not the route's class); a standard creator's entry says they
      // became its Editor and is not marked.
      const acting = this.sql.exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE id = ?`, actor.accountId).toArray()[0];
      // The gate admitted the actor in this step, and accounts are never deleted.
      if (!acting) throw new OperationRefusal("internal_error");
      this.activityLog.append(
        {
          kind: "project_created",
          actor: { kind: "account", id: actor.accountId, name: actor.name, email: acting.email, via: actor.via },
          project: { id, name: input.name },
          detail: byAdministrator ? { viaAdministration: true } : { creatorMadeEditor: true },
        },
        decideAt,
      );
      return { id, name: input.name, scope: { name: input.scopeName, state: FIRST_SCOPE_STATE } };
    });
  }

  /** Refuses `project_create_wait`, with the wait until the hour has room again (CREATE_LIMIT_QUERY). */
  private checkCreateLimit(accountId: string, at: number): void {
    const oldest = this.sql.exec<{ created_at: number }>(CREATE_LIMIT_QUERY, accountId, at - HOUR_MS, at).toArray()[0];
    if (!oldest) return;
    throw new OperationRefusal("project_create_wait", undefined, Math.max(1, Math.ceil((oldest.created_at + HOUR_MS - at) / 1000)));
  }

  /**
   * Notes that a project's store saved a change at `at` (story 2.1): its last activity becomes the later of the
   * two times, so changes that finish out of order never move it back. An unknown project is left alone. The
   * entry calls it, never a request, after the project's store answered; it may be repeated.
   */
  recordActivity(projectId: string, at: number): void {
    this.sql.exec(`UPDATE ${PROJECTS_TABLE} SET last_activity_at = ? WHERE id = ? AND last_activity_at < ?`, at, projectId, at);
  }

  /**
   * The gate input's project for an admitted request (D-2, D-11), as its room is passed it (story 2.1):
   * its identifier and name, who asked and with what role, as the gate found them, and its first work
   * scope, which an empty room fills itself with. The gate decides for `accepts` (an unknown project,
   * and a project the caller is no member of, are `project_not_found`); this reads the row in the same
   * step. Writes nothing. `decidingClock` as for `listProjects`. For a change, `checkAge` judges its operation
   * identifier at the deciding time before the gate decides (story 1.19, D-7), as the project's store does again.
   */
  async projectRecord(
    gate: GateInput | null | undefined,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
    checkAge?: (decideAt: number) => void,
  ): Promise<ProjectAdmission> {
    const caller = await this.gate.identify(gate);
    // From here to the return there is no await: the decision and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    checkAge?.(decideAt);
    const { actor, membership, sessionRef } = this.gate.decide(caller, decideAt, accepts);
    // The gate admitted a route that names a project, so the gate input carries one that exists, and the
    // caller has a role in it.
    const projectId = caller.gate?.project;
    const row = projectId
      ? this.sql
          .exec<AdmissionRow>(
            `SELECT id, name, scope_id, scope_name, scope_state, scope_started_by, scope_started_by_name, scope_started_at, last_activity_at
               FROM ${PROJECTS_TABLE} WHERE id = ?`,
            projectId,
          )
          .toArray()[0]
      : undefined;
    if (!row || membership === null) throw new OperationRefusal("internal_error");
    return {
      project: { id: row.id, name: row.name },
      actor,
      membership,
      sessionRef,
      lastActivityAt: row.last_activity_at,
      scope: {
        id: row.scope_id,
        name: row.scope_name,
        state: row.scope_state,
        startedBy: row.scope_started_by,
        startedByName: row.scope_started_by_name,
        startedAt: row.scope_started_at,
      },
    };
  }
}
