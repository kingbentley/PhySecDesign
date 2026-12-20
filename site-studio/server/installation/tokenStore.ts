import { z } from "zod";
import {
  ACCESS_TOKEN_DAYS_DEFAULT,
  ACCESS_TOKEN_DAYS_MIN,
  ACCESS_TOKEN_KINDS,
  ACCESS_TOKEN_LISTED_DAYS,
  ACCESS_TOKEN_REACHES,
  ACCESS_TOKENS_ACTIVE_MAX,
  accessTokenDaysField,
  accessTokenIdField,
  accessTokenNameField,
  accessTokenProjectsField,
  type AccessTokenEntry,
  type AccessTokenKind,
  type AccessTokenProject,
  type AccessTokenReach,
  type AccessTokenRevokedReason,
  type AccessTokensReply,
} from "../../shared/accessTokens";
import type { Actor } from "../../shared/actor";
import { TOKEN_HASH_PATTERN } from "../auth/session";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ActivityLog } from "./activityLog";
import type { AgentAccessStore } from "./agentAccessStore";
import { gateField, type Gate } from "./gate";
import { PROJECT_MEMBERS_TABLE } from "./membershipStore";
import { PROJECTS_TABLE, sortProjects } from "./projectStore";
import { USERS_TABLE } from "./setupStore";
import { hashIdentity, type SignInStore } from "./signInStore";
import { ticketField, type TokenExpiryRefused, type TwoStepStore } from "./twoStepStore";

// Personal access tokens in the installation object (story 1.19, build 3; D-2, D-5, D-15, D-16, D-18). The
// two tables are created if absent under data format 1 (standing rule 8), and this class is their one writer.
//
// - `access_tokens`: a random id; the SHA-256 of the whole token, unique, deleted when the token ends, so that
//   nothing can make it work again; its owner, name, kind, reach and times; and when and why it ended. The
//   object never receives a token. `ended_reason` is `expired` or why it was revoked, with no CHECK that lists
//   them, since a later story adds one and a table's CHECK cannot change without re-creating the table.
// - `access_token_projects`: the chosen projects. The reach is a column of its own, so a list that becomes empty
//   means no project, never all.
// - A token's state is worked out at the deciding time: ended, else expired when its expiry is not later, else
//   active. A recorded end counts whatever the clock says later. One past its expiry that was not recorded yet
//   ends at its expiry, whenever that is recorded; every other end is at the deciding time.
// - Making one is the password change's way (accountStore.ts): the two-step store's counted `accountCheck`, with a
//   ticket table of its own, then `create`, which checks the ticket and the rules again in the writing step.
// - A project counts as the person's only by a stored membership with a role, for an administrator too (CG-10).
//   One they are not a member of and one that does not exist get the same refusal.
// - Restore (standing rule 9): installation records, off the restore path.
//
// No refusal carries a value; nothing here logs.

export const ACCESS_TOKENS_TABLE = "access_tokens";
export const ACCESS_TOKEN_PROJECTS_TABLE = "access_token_projects";

const DAY_MS = 24 * 60 * 60 * 1000;
/** `ended_reason` of a token that was not revoked. */
const EXPIRED = "expired";

const oneOf = (values: readonly string[]) => values.map((value) => `'${value}'`).join(", ");

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${ACCESS_TOKENS_TABLE} (
     id TEXT PRIMARY KEY,
     hash TEXT UNIQUE,
     account_id TEXT NOT NULL,
     name TEXT NOT NULL,
     kind TEXT NOT NULL CHECK (kind IN (${oneOf(ACCESS_TOKEN_KINDS)})),
     reach TEXT NOT NULL CHECK (reach IN (${oneOf(ACCESS_TOKEN_REACHES)})),
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     last_used_at INTEGER,
     shortened_at INTEGER,
     ended_at INTEGER,
     ended_reason TEXT,
     CHECK ((hash IS NULL) = (ended_at IS NOT NULL)),
     CHECK ((ended_at IS NULL) = (ended_reason IS NULL))
   )`,
  `CREATE INDEX IF NOT EXISTS ${ACCESS_TOKENS_TABLE}_account ON ${ACCESS_TOKENS_TABLE} (account_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS ${ACCESS_TOKEN_PROJECTS_TABLE} (
     token_id TEXT NOT NULL,
     project_id TEXT NOT NULL,
     PRIMARY KEY (token_id, project_id)
   )`,
];

/** The person's list (D-15): the gate input only. */
export const accessTokensInput = z.object({ gate: gateField }).strict();
/** Ending one of the person's tokens: the gate input, which carries the page's account, and the token's id. */
export const revokeAccessTokenInput = z.object({ gate: gateField, tokenId: accessTokenIdField }).strict();
/**
 * Completing a new token's counted check (D-2): the gate input, the check's ticket and the Worker's outcome; for
 * a right password also the new token's hash and what the person entered. Never a token or a password.
 */
export const createAccessTokenInput = z.discriminatedUnion("outcome", [
  z.object({ gate: gateField, ticket: ticketField, outcome: z.literal("failure") }).strict(),
  z
    .object({
      gate: gateField,
      ticket: ticketField,
      outcome: z.literal("success"),
      hash: z.string().regex(TOKEN_HASH_PATTERN),
      name: accessTokenNameField,
      kind: z.enum(ACCESS_TOKEN_KINDS),
      projects: accessTokenProjectsField,
      expiresInDays: accessTokenDaysField,
    })
    .strict(),
]);

/** One token's entry, as creating and revoking answer it. */
export interface AccessTokenAnswered {
  entry: AccessTokenEntry;
}

/** A token's row, without its hash. */
type TokenRow = {
  id: string;
  account_id: string;
  name: string;
  kind: string;
  reach: string;
  created_at: number;
  expires_at: number;
  last_used_at: number | null;
  shortened_at: number | null;
  ended_at: number | null;
  ended_reason: string | null;
};

const ROW_COLUMNS = "id, account_id, name, kind, reach, created_at, expires_at, last_used_at, shortened_at, ended_at, ended_reason";

type ProjectRow = { id: string; name: string; created_at: number };

const isoTime = (at: number) => new Date(at).toISOString();

export class TokenStore {
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly gate: Gate,
    private readonly signIn: SignInStore,
    private readonly twoStep: TwoStepStore,
    private readonly agentAccess: AgentAccessStore,
    private readonly activityLog: ActivityLog,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * The person's list at `now`, for the Create panel too (D-16): their tokens, newest first, each until 30 days
   * after its end. Synchronous and read-only.
   */
  read(accountId: string, now: number): AccessTokensReply {
    const { enabled, maxDays, apiAddress, mcpAddress } = this.agentAccess.group();
    const rows = this.sql
      .exec<TokenRow>(
        `SELECT ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE}
          WHERE account_id = ? AND COALESCE(ended_at, expires_at) > ? ORDER BY created_at DESC, rowid DESC`,
        accountId,
        now - ACCESS_TOKEN_LISTED_DAYS * DAY_MS,
      )
      .toArray();
    const projects = this.memberProjects(accountId);
    return {
      enabled,
      maxDays,
      defaultDays: Math.min(ACCESS_TOKEN_DAYS_DEFAULT, maxDays),
      apiAddress,
      mcpAddress,
      projects: projects.map(projectOf),
      tokens: rows.map((row) => this.entryOf(row, projects, now)),
    };
  }

  /**
   * Whether the account may have a new token of `days` days at `now` (D-2), asked before the password is counted
   * and again in the writing step: refuses `agent_access_off`, then `token_limit` with ten active; answers wrong
   * days as a value, since a refusal carries no text and this one states the maximum; null when all is well.
   */
  newTokenRefusal(accountId: string, days: number, now: number): TokenExpiryRefused | null {
    const { enabled, maxDays } = this.agentAccess.group();
    if (!enabled) throw new OperationRefusal("agent_access_off");
    const { active } = this.sql
      .exec<{ active: number }>(`SELECT COUNT(*) AS active FROM ${ACCESS_TOKENS_TABLE} WHERE account_id = ? AND ended_at IS NULL AND expires_at > ?`, accountId, now)
      .one();
    if (active >= ACCESS_TOKENS_ACTIVE_MAX) throw new OperationRefusal("token_limit");
    if (!Number.isInteger(days) || days < ACCESS_TOKEN_DAYS_MIN || days > maxDays) return { refused: "token_expiry", maxDays };
    return null;
  }

  /**
   * Completes a new token's counted check (D-2), as the password change completes its own: the ticket is consumed
   * in a step of its own whatever follows; then one step decides, in this order:
   * 1. the gate, for `accepts`, with the page's account;
   * 2. a ticket that is missing, used, expired or another account's, or a failure: `account_password_wrong`;
   * 3. another session's ticket, or an email changed since the check: `not_signed_in`;
   * 4. another stored password hash since the check: `account_password_wrong`;
   * 5. the three rules of `newTokenRefusal` again;
   * 6. a chosen project the person is not a member of: `project_not_found`.
   * Then the token, its projects, its entry, and the check's counts cleared. Any refusal leaves the counts raised.
   */
  async create(
    input: z.output<typeof createAccessTokenInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<AccessTokenAnswered | TokenExpiryRefused> {
    const caller = await this.gate.identify(input.gate);
    // From here to the return there is no await: one reading of the clock for both steps.
    const decideAt = Math.max(now, decidingClock());
    const ticket = this.twoStep.consumeAccessTokenTicket(input.ticket, decideAt);
    return this.storage.transactionSync(() => {
      const { actor, session } = this.gate.decide(caller, decideAt, accepts);
      const accountId = actor.accountId;
      if (!ticket || input.outcome !== "success" || ticket.account_id !== accountId) throw new OperationRefusal("account_password_wrong");
      // Integrity checks, not access: the ticket is bound to its session, the email its counts are kept for
      // and the password hash that was checked.
      if (ticket.session_hash !== session.tokenHash) throw new OperationRefusal("not_signed_in");
      const account = this.account(accountId);
      if (account.email !== ticket.email) throw new OperationRefusal("not_signed_in");
      if (ticket.hash_identity !== hashIdentity(account)) throw new OperationRefusal("account_password_wrong");

      const refusal = this.newTokenRefusal(accountId, input.expiresInDays, decideAt);
      if (refusal) return refusal;
      const { projects } = input;
      const mine = this.memberProjects(accountId);
      const chosen = projects === "all" ? [] : mine.filter((project) => projects.includes(project.id));
      if (projects !== "all" && chosen.length !== projects.length) throw new OperationRefusal("project_not_found");

      const row: TokenRow = {
        id: crypto.randomUUID(),
        account_id: accountId,
        name: input.name,
        kind: input.kind,
        reach: projects === "all" ? "all" : "chosen",
        created_at: decideAt,
        expires_at: decideAt + input.expiresInDays * DAY_MS,
        last_used_at: null,
        shortened_at: null,
        ended_at: null,
        ended_reason: null,
      };
      this.sql.exec(
        `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        row.id,
        input.hash,
        row.account_id,
        row.name,
        row.kind,
        row.reach,
        row.created_at,
        row.expires_at,
      );
      for (const project of chosen) this.sql.exec(`INSERT INTO ${ACCESS_TOKEN_PROJECTS_TABLE} (token_id, project_id) VALUES (?, ?)`, row.id, project.id);
      this.activityLog.append(
        {
          kind: "token_created",
          actor: { kind: "account", id: accountId, name: actor.name, email: account.email, via: actor.via },
          detail: {
            name: row.name,
            tokenKind: input.kind,
            projects: projects === "all" ? "all" : chosen.map((project) => project.name),
            expiresAt: isoTime(row.expires_at),
          },
        },
        decideAt,
      );
      this.signIn.clearCounts({ emailKey: ticket.email_key, markerId: ticket.marker_id, addressFailureId: ticket.address_failure_id });
      return { entry: this.entryOf(row, mine, decideAt) };
    });
  }

  /**
   * Ends one of the actor's own tokens at `now`, whether or not agent access is on. Refuses
   * `access_token_not_found` for an unknown id and another account's alike. One recorded as ended is answered as it
   * is, writing nothing. One past its expiry is recorded as expired, so that its hash goes too. Synchronous: call it
   * in the operation's deciding step, after the gate admitted `actor`.
   */
  revoke(tokenId: string, actor: Actor, now: number): AccessTokenAnswered {
    const find = () =>
      this.sql.exec<TokenRow>(`SELECT ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE} WHERE id = ? AND account_id = ?`, tokenId, actor.accountId).toArray()[0];
    const row = find();
    if (!row) throw new OperationRefusal("access_token_not_found");
    if (row.ended_at === null) {
      const { name, email } = this.account(row.account_id);
      const subject = { id: row.account_id, name, email };
      if (row.expires_at <= now) {
        this.end(row.id, row.expires_at, EXPIRED);
        this.activityLog.append({ kind: "token_expired", actor: { kind: "installation" }, subject, detail: { name: row.name, expiresAt: isoTime(row.expires_at) } }, now);
      } else {
        this.end(row.id, now, "owner");
        this.activityLog.append(
          {
            kind: "token_revoked",
            actor: { kind: "account", id: actor.accountId, name: actor.name, email, via: actor.via },
            subject,
            detail: { name: row.name, reason: "owner" },
          },
          now,
        );
      }
    }
    return { entry: this.entryOf(find()!, this.memberProjects(row.account_id), now) };
  }

  /** Writes a token's end and deletes its hash. */
  private end(tokenId: string, endedAt: number, reason: typeof EXPIRED | AccessTokenRevokedReason): void {
    this.sql.exec(`UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = ?, ended_reason = ? WHERE id = ? AND ended_at IS NULL`, endedAt, reason, tokenId);
  }

  /** The account's name, email and stored hash. The gate read it in this step, so a missing one is a fault. */
  private account(accountId: string): { name: string; email: string; password_salt: string; password_hash: string } {
    const row = this.sql
      .exec<{ name: string; email: string; password_salt: string; password_hash: string }>(
        `SELECT name, email, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`,
        accountId,
      )
      .toArray()[0];
    if (!row) throw new OperationRefusal("internal_error");
    return row;
  }

  /** The projects the account has a stored role in, an administrator's too (CG-10), in the projects list's order. */
  private memberProjects(accountId: string): ProjectRow[] {
    const rows = this.sql.exec<ProjectRow>(
      `SELECT p.id AS id, p.name AS name, p.created_at AS created_at
         FROM ${PROJECT_MEMBERS_TABLE} m JOIN ${PROJECTS_TABLE} p ON p.id = m.project_id
        WHERE m.account_id = ? AND m.role IS NOT NULL`,
      accountId,
    );
    return sortProjects(rows.toArray());
  }

  /** A row as the list shows it at `now`. `mine` are its owner's projects, so a chosen one they have left is not named. */
  private entryOf(row: TokenRow, mine: readonly ProjectRow[], now: number): AccessTokenEntry {
    const expired = row.ended_at === null ? row.expires_at <= now : row.ended_reason === EXPIRED;
    const state = expired ? "expired" : row.ended_at === null ? "active" : "revoked";
    return {
      id: row.id,
      name: row.name,
      kind: row.kind as AccessTokenKind,
      reach: row.reach as AccessTokenReach,
      projects: row.reach === "all" ? [] : this.chosenOf(row.id, mine),
      createdAt: isoTime(row.created_at),
      expiresAt: isoTime(row.expires_at),
      expiryLowered: row.shortened_at !== null,
      lastUsedAt: row.last_used_at === null ? null : isoTime(row.last_used_at),
      state,
      reason: state === "revoked" ? (row.ended_reason as AccessTokenRevokedReason) : null,
    };
  }

  private chosenOf(tokenId: string, mine: readonly ProjectRow[]): AccessTokenProject[] {
    const chosen = new Set(
      this.sql
        .exec<{ project_id: string }>(`SELECT project_id FROM ${ACCESS_TOKEN_PROJECTS_TABLE} WHERE token_id = ?`, tokenId)
        .toArray()
        .map((row) => row.project_id),
    );
    return mine.filter((project) => chosen.has(project.id)).map(projectOf);
  }
}

function projectOf(project: ProjectRow): AccessTokenProject {
  return { id: project.id, name: project.name };
}
