import { viaText, type Actor } from "../../shared/actor";
import type { MembershipRole, ProjectMember, ProjectMembersReply } from "../../shared/projects";
import { OperationRefusal } from "../objects/ObjectBase";
// A value import closing a cycle (invitationStore -> gate -> projectStore -> here): safe only because
// the constant is read when `addFromInvitation` runs, never while the modules load.
import { INVITATION_PROJECTS_TABLE } from "./invitationStore";
import { NAME_ORDER, PROJECTS_TABLE } from "./projectStore";
import { USERS_TABLE } from "./setupStore";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";
import type { TokenStore } from "./tokenStore";

// Project membership in the installation object (story 1.8, D-1; AD-17). The table is created if
// absent under data format 1, beside the projects table (standing rule 8), so Epic 9's fix for
// tables created before the format check moves it with them.
//
// - A row is one account's membership of one project: its role, `editor` or `viewer`, or null once
//   removed (a row with a null role is no membership anywhere); its version, 1 on the first add and
//   raised by one on every later change (a role change, a removal, an add after a removal), so a
//   version is never reused for a pair; who added it, by id and by name at the time, and how
//   (`added_via`, null for a signed-in person; story 1.19 writes a token's JSON text there); and
//   when (UTC milliseconds, set again on an add after a removal).
// - The access gate (gate.ts) reads one row in every deciding step; nothing is held between
//   requests, so a change made by one request decides the next (criterion 6).
// - The membership functions (spec 3, D-10) are the members read, add, role change and removal.
//   Each is called by its operation in the installation object inside one `transactionSync`, right
//   after the gate's `decide` admitted the request in the same step, and works for the gate's actor
//   (D-8), never a body field. The access rules are the gate's; the refusals here are the
//   membership's own (`member_exists`, `account_not_found`, `account_deactivated`,
//   `membership_changed`), and each writes nothing.
// - A deactivated account (story 1.9, D-7) keeps its rows, so reactivation restores the same projects
//   and roles; the read lists it with `active: false`, an add of it is refused `account_deactivated`,
//   and a role change or removal of it works as for an active account.
// - Story 1.10 (D-6, D-7): accepting an invitation that names projects adds the new account to each
//   one that still exists (`addFromInvitation`), in the accepting step, recorded as the inviter's.
// - Members live only here: no operation of this object is on the revision restore path, so a
//   restore leaves members and roles unchanged (standing rule 9, D-12). No revision restore exists
//   yet; the story that builds one tests that it leaves them unchanged.
// - Story 1.14 (spec 3b; D-2, D-6, D-7): an add, a role change and a removal each append their
//   activity entry in their step, after the checks and the write, at the deciding time: the gate's
//   actor acting through Administration (`viaAdministration`, the routes being administrator only),
//   the member as the account acted on and the project by its id and name at the time; the role
//   change's old role and the removed member's role are read before the write. A refusal, or a role
//   change to the role already held, writes none. An invitation's memberships are named in its
//   acceptance's entry (spec 2b), not here.
// - Story 1.15 (spec 4; D-8): a standard account that creates a project becomes its Editor through
//   `addCreator`, in the creating step, with no entry of its own (the `project_created` entry names
//   it). Adding, changing and removing members stay administrator-only routes.
// - Story 1.19 (build 4; CG-28): a removal also takes the project out of the chosen lists of the member's access
//   tokens (tokenStore.ts), in its step, with no entry beyond `member_removed`; adding them back restores none.
//
// No refusal carries a value; nothing here logs.

export const PROJECT_MEMBERS_TABLE = "project_members";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${PROJECT_MEMBERS_TABLE} (
     project_id TEXT NOT NULL,
     account_id TEXT NOT NULL,
     role TEXT CHECK (role IS NULL OR role IN ('editor', 'viewer')),
     version INTEGER NOT NULL,
     added_by TEXT NOT NULL,
     added_by_name TEXT NOT NULL,
     added_via TEXT,
     added_at INTEGER NOT NULL,
     PRIMARY KEY (project_id, account_id)
   )`,
  // The projects list (spec 4) finds an account's memberships by account.
  `CREATE INDEX IF NOT EXISTS ${PROJECT_MEMBERS_TABLE}_account ON ${PROJECT_MEMBERS_TABLE} (account_id)`,
];

/** One stored membership row as the gate reads it: the role (null once removed) and the version. */
export interface MembershipRow {
  role: MembershipRole | null;
  version: number;
}

/** A member's account as a reply shows it: its current name and email (D-10), and whether it is active (story 1.9, D-7). */
interface MemberAccount {
  name: string;
  email: string;
  active: number;
}

export class MembershipStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly activityLog: ActivityLog,
    /** The token store's, called only when a member is removed, so that store may be built after this one (story 1.19). */
    private readonly dropTokensProject: TokenStore["dropProject"],
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * The stored row for one account in one project, or null when there is none. Synchronous and
   * read-only, so the gate reads it inside the calling operation's deciding step.
   */
  membershipRow(projectId: string, accountId: string): MembershipRow | null {
    const row = this.sql
      .exec<{ role: string | null; version: number }>(
        `SELECT role, version FROM ${PROJECT_MEMBERS_TABLE} WHERE project_id = ? AND account_id = ?`,
        projectId,
        accountId,
      )
      .toArray()[0];
    if (!row) return null;
    return { role: row.role === null ? null : (row.role as MembershipRole), version: row.version };
  }

  /**
   * The project's members (D-10): only rows with a role, each with the account's current name and
   * email and whether it is active (story 1.9, D-7), sorted by name with story 1.7's collator, then
   * by email. Synchronous and read-only.
   */
  members(projectId: string): ProjectMembersReply {
    const rows = this.sql
      .exec<{ account_id: string; name: string; email: string; active: number; role: string; version: number; added_at: number }>(
        `SELECT m.account_id AS account_id, u.name AS name, u.email AS email, u.active AS active, m.role AS role, m.version AS version,
                m.added_at AS added_at
           FROM ${PROJECT_MEMBERS_TABLE} m JOIN ${USERS_TABLE} u ON u.id = m.account_id
           WHERE m.project_id = ? AND m.role IS NOT NULL`,
        projectId,
      )
      .toArray();
    rows.sort((a, b) => NAME_ORDER.compare(a.name, b.name) || (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
    return {
      members: rows.map((row) => ({
        accountId: row.account_id,
        name: row.name,
        email: row.email,
        role: row.role as MembershipRole,
        version: row.version,
        addedAt: new Date(row.added_at).toISOString(),
        active: row.active === 1,
      })),
    };
  }

  /**
   * Adds `memberId` to the project as `role`, recording `actor` (its id and name at the time, `via`)
   * and `decideAt` as the adder and the time. A new pair gets version 1; a removed row is reused with
   * the next version (D-1), so a page holding a version from before the removal is refused. Refuses,
   * writing nothing, in this order: `account_not_found` when no account has the id;
   * `account_deactivated` when the account is inactive (story 1.9, D-7), whether or not it is a
   * member; `member_exists` when the row has a role. Synchronous: call it in the operation's deciding
   * step, after the gate admitted it.
   */
  addMember(actor: Actor, projectId: string, memberId: string, role: MembershipRole, decideAt: number): ProjectMember {
    const account = this.account(memberId);
    if (!account) throw new OperationRefusal("account_not_found");
    if (account.active !== 1) throw new OperationRefusal("account_deactivated");
    const existing = this.membershipRow(projectId, memberId);
    if (existing?.role) throw new OperationRefusal("member_exists");
    const version = existing ? existing.version + 1 : 1;
    const via = viaText(actor.via);
    this.sql.exec(
      `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_via, added_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (project_id, account_id) DO UPDATE SET
           role = excluded.role, version = excluded.version, added_by = excluded.added_by,
           added_by_name = excluded.added_by_name, added_via = excluded.added_via, added_at = excluded.added_at`,
      projectId,
      memberId,
      role,
      version,
      actor.accountId,
      actor.name,
      via,
      decideAt,
    );
    this.record("member_added", actor, projectId, { id: memberId, name: account.name, email: account.email }, { role }, decideAt);
    return { accountId: memberId, name: account.name, email: account.email, role, version };
  }

  /**
   * Makes a standard account that just created `projectId` its Editor (story 1.15, spec 4; D-8):
   * role `editor`, version 1, added by the creator (its id and name at the time, `via`) at `at`, the
   * creating step's deciding time. The project is new, so no row exists for it. Makes none of
   * `addMember`'s checks and writes no activity entry: the project's own `project_created` entry
   * names the Editor (D-11). Synchronous: call it in the creating step, after the project's insert.
   * Never called for an administrator's creation.
   */
  addCreator(projectId: string, actor: Actor, at: number): void {
    this.sql.exec(
      `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_via, added_at)
         VALUES (?, ?, 'editor', 1, ?, ?, ?, ?)`,
      projectId,
      actor.accountId,
      actor.accountId,
      actor.name,
      viaText(actor.via),
      at,
    );
  }

  /**
   * Makes a just-accepted invitation's account a member of each project the invitation names that
   * still exists (story 1.10, D-6), with the role it names, version 1, at `at`, recorded as added by
   * `adder`: the inviter by the name stored when the invitation was sent (D-7, Kevin's, 2026-12-03).
   * A project gone since the invite adds nothing. The account is new, so no row exists for it.
   * Synchronous: call it in the accepting step, after the account is inserted. Answers the number of
   * memberships it wrote, for the acceptance's activity entry (story 1.14, spec 2b, D-2): the account
   * is new, so every membership row it holds is one written here.
   */
  addFromInvitation(invitationHash: string, accountId: string, adder: { accountId: string; name: string; via: string | null }, at: number): number {
    this.sql.exec(
      `INSERT INTO ${PROJECT_MEMBERS_TABLE} (project_id, account_id, role, version, added_by, added_by_name, added_via, added_at)
         SELECT ip.project_id, ?, ip.role, 1, ?, ?, ?, ?
           FROM ${INVITATION_PROJECTS_TABLE} ip
           WHERE ip.invitation_hash = ? AND EXISTS (SELECT 1 FROM ${PROJECTS_TABLE} p WHERE p.id = ip.project_id)`,
      accountId,
      adder.accountId,
      adder.name,
      adder.via,
      at,
      invitationHash,
    );
    return this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PROJECT_MEMBERS_TABLE} WHERE account_id = ?`, accountId).one().n;
  }

  /**
   * Sets a member's role, given the version the page read (standing rule 1). Refuses
   * `membership_changed`, writing nothing, when there is no row, the row was removed or its version
   * differs. The same role as stored succeeds and keeps the version; a new role raises it by one.
   * Synchronous, as `addMember`. A new role appends `member_role_changed` for `actor`, the gate's,
   * at `decideAt` (story 1.14, spec 3b); the same role writes no entry.
   */
  changeRole(actor: Actor, projectId: string, memberId: string, role: MembershipRole, baseVersion: number, decideAt: number): ProjectMember {
    const current = this.currentRow(projectId, memberId, baseVersion);
    const account = this.account(memberId);
    // Accounts are never deleted (D-1), so a membership row always has its account.
    if (!account) throw new OperationRefusal("internal_error");
    const version = current.role === role ? current.version : current.version + 1;
    if (version !== current.version) {
      this.sql.exec(`UPDATE ${PROJECT_MEMBERS_TABLE} SET role = ?, version = ? WHERE project_id = ? AND account_id = ?`, role, version, projectId, memberId);
      this.record("member_role_changed", actor, projectId, { id: memberId, name: account.name, email: account.email }, { from: current.role, to: role }, decideAt);
    }
    return { accountId: memberId, name: account.name, email: account.email, role, version };
  }

  /**
   * Removes a member, given the version the page read: the row stays with no role and the next
   * version, so versions never repeat (D-1). Refuses `membership_changed` as `changeRole` does.
   * Synchronous, as `addMember`. Appends `member_removed` with the role it held, for `actor`, the
   * gate's, at `decideAt` (story 1.14, spec 3b). The member's access tokens lose the project for good
   * (story 1.19, CG-28).
   */
  removeMember(actor: Actor, projectId: string, memberId: string, baseVersion: number, decideAt: number): void {
    const current = this.currentRow(projectId, memberId, baseVersion);
    const account = this.account(memberId);
    if (!account) throw new OperationRefusal("internal_error");
    this.sql.exec(
      `UPDATE ${PROJECT_MEMBERS_TABLE} SET role = NULL, version = ? WHERE project_id = ? AND account_id = ?`,
      current.version + 1,
      projectId,
      memberId,
    );
    this.record("member_removed", actor, projectId, { id: memberId, name: account.name, email: account.email }, { role: current.role }, decideAt);
    this.dropTokensProject(memberId, projectId);
  }

  /**
   * Appends a membership change (story 1.14, spec 3b; D-6, D-7) at `at`, in the caller's step, after
   * its write: `actor`, the gate's, with the name the gate read and its row's email; the member as
   * the account acted on; the project by its id and name now; the detail flagged `viaAdministration`.
   */
  private record(
    kind: "member_added" | "member_role_changed" | "member_removed",
    actor: Actor,
    projectId: string,
    subject: { id: string; name: string; email: string },
    detail: Record<string, unknown>,
    at: number,
  ): void {
    const acting = this.account(actor.accountId);
    const project = this.sql.exec<{ name: string }>(`SELECT name FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId).toArray()[0];
    // The gate admitted the actor and the project in this step; accounts are never deleted.
    if (!acting || !project) throw new OperationRefusal("internal_error");
    this.activityLog.append(
      {
        kind,
        actor: { kind: "account", id: actor.accountId, name: actor.name, email: acting.email, via: actor.via },
        subject,
        project: { id: projectId, name: project.name },
        detail: { ...detail, viaAdministration: true },
      },
      at,
    );
  }

  /** The row with a role at the page's version, or `membership_changed` (no row, removed, another version). */
  private currentRow(projectId: string, memberId: string, baseVersion: number): { role: MembershipRole; version: number } {
    const row = this.membershipRow(projectId, memberId);
    if (!row || row.role === null || row.version !== baseVersion) throw new OperationRefusal("membership_changed");
    return { role: row.role, version: row.version };
  }

  private account(accountId: string): MemberAccount | null {
    return (
      this.sql.exec<{ name: string; email: string; active: number }>(`SELECT name, email, active FROM ${USERS_TABLE} WHERE id = ?`, accountId).toArray()[0] ?? null
    );
  }
}
