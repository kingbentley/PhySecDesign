import { z } from "zod";
import { projectIdField, projectNameField, type ProjectReply, type ProjectsReply } from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
import { accountIdField, cookiesField, type SignInStore } from "./signInStore";

// The project catalogue in the installation object (story 1.7, spec 1; AD-17, D-1). The table is
// created if absent under data format 1, beside the other stores' tables (standing rule 8), so
// Epic 9's fix for tables created before the format check moves it with them.
//
// - A row holds a random identifier (`crypto.randomUUID()`, lower case), the name as stored (trimmed
//   and NFC, 1 to 120 characters, CA-21; names may repeat), the creator's account id and the
//   creator's name at the time (`created_by_name`, never updated: a later rename leaves it), how it
//   was made (`created_via`, null for a signed-in person; AD-22's agent marking) and the creation time
//   (UTC milliseconds).
// - Each operation decides in one synchronous step with one reading of the deciding clock, taken
//   after the cookie's hash is made (story 1.6's D-15), from the presented session found by the
//   sign-in store's `liveSessionAccount` (both limits).
// - No project room is made (story 2.1). Project records live only here; no operation of this
//   object is on the revision restore path, so a restore leaves them unchanged (standing rule 9).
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
     created_at INTEGER NOT NULL
   )`,
];

/** The list (D-2): the request's cookies only. */
export const listProjectsInput = z.object({ cookies: cookiesField }).strict();
/** Creating a project (D-2, D-14): the request's cookies, the account the page shows and the name. */
export const createProjectInput = z.object({ cookies: cookiesField, accountId: accountIdField, name: projectNameField }).strict();
/** A project's record (D-2): the request's cookies and the project's identifier. */
export const projectRecordInput = z.object({ cookies: cookiesField, id: projectIdField }).strict();

export type CreateProjectInput = z.output<typeof createProjectInput>;

/** What creating a project answers: the new project's identifier and name as stored. */
export type ProjectCreated = ProjectReply;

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

/** Answers a sorted copy; the rows passed are left in their order. */
export function sortProjects<T extends ProjectRow>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => NAME_ORDER.compare(a.name, b.name) || a.created_at - b.created_at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export class ProjectStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * The projects the presented session's account may open (D-3). An administrator: every project,
   * sorted (D-2), and `canCreate: true`. A standard account: none and `canCreate: false` (no
   * membership exists before story 1.8). Writes nothing. `not_signed_in` without a live session.
   * `decidingClock` is read once, after the cookie's hash is made (D-15); it defaults to `now`.
   */
  async listProjects(input: z.output<typeof listProjectsInput>, now: number, decidingClock: () => number = () => now): Promise<ProjectsReply> {
    const { tokenHash } = await this.signIn.presentedSession(input.cookies);
    // From here to the return there is no await: the check and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    const live = this.signIn.liveSessionAccount(tokenHash, decideAt);
    // Stop-gap until story 1.8's gate: the session and role checks below.
    if (!live) throw new OperationRefusal("not_signed_in");
    // Stop-gap until story 1.8's gate: a standard account sees no project until membership exists.
    if (live.role !== "administrator") return { canCreate: false, projects: [] };
    const rows = this.sql.exec<ProjectRow>(`SELECT id, name, created_at FROM ${PROJECTS_TABLE}`).toArray();
    return {
      canCreate: true,
      projects: sortProjects(rows).map((row) => ({ id: row.id, name: row.name, createdAt: new Date(row.created_at).toISOString() })),
    };
  }

  /**
   * Creates a project for the presented session's account, in one synchronous step, refusing in
   * this order and writing nothing: `not_signed_in` without a live session; `account_changed` when
   * the page shows another account (D-14); `administrator_only` for a standard account (D-3).
   * Records the creator's id and current name and the deciding time. Answers the id and the name
   * as stored. `decidingClock` as for `listProjects`.
   */
  async createProject(input: CreateProjectInput, now: number, decidingClock: () => number = () => now): Promise<ProjectCreated> {
    const { tokenHash } = await this.signIn.presentedSession(input.cookies);
    const id = crypto.randomUUID();
    // From here to the return there is no await: the checks and the write are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const creator = this.signIn.liveSessionAccount(tokenHash, decideAt);
      // Stop-gap until story 1.8's gate: no live session.
      if (!creator) throw new OperationRefusal("not_signed_in");
      // A page binding, not a stop-gap: story 1.8 keeps it (or moves it into the gate) when it
      // removes the role check; the actor stays the session's account, never a body field (D-14).
      if (creator.id !== input.accountId) throw new OperationRefusal("account_changed");
      // Stop-gap until story 1.8's gate: only an administrator creates a project (story 1.15 adds standard users).
      if (creator.role !== "administrator") throw new OperationRefusal("administrator_only");
      this.sql.exec(
        `INSERT INTO ${PROJECTS_TABLE} (id, name, created_by, created_by_name, created_via, created_at) VALUES (?, ?, ?, ?, NULL, ?)`,
        id,
        input.name,
        creator.id,
        creator.name,
        decideAt,
      );
      return { id, name: input.name };
    });
  }

  /**
   * A project's identifier and name (D-2, D-3). Writes nothing. `not_signed_in` without a live
   * session; `project_not_found` for an unknown identifier and, until story 1.8's membership, for
   * a standard account whatever the identifier. `decidingClock` as for `listProjects`.
   */
  async projectRecord(input: z.output<typeof projectRecordInput>, now: number, decidingClock: () => number = () => now): Promise<ProjectReply> {
    const { tokenHash } = await this.signIn.presentedSession(input.cookies);
    // From here to the return there is no await: the check and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    const live = this.signIn.liveSessionAccount(tokenHash, decideAt);
    // Stop-gap until story 1.8's gate: no live session.
    if (!live) throw new OperationRefusal("not_signed_in");
    // Stop-gap until story 1.8's gate: a standard account is refused as if the project did not exist.
    if (live.role !== "administrator") throw new OperationRefusal("project_not_found");
    const row = this.sql.exec<{ id: string; name: string }>(`SELECT id, name FROM ${PROJECTS_TABLE} WHERE id = ?`, input.id).toArray()[0];
    if (!row) throw new OperationRefusal("project_not_found");
    return { id: row.id, name: row.name };
  }
}
