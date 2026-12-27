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
import { hashTicket } from "../auth/ticket";
import { OperationRefusal } from "../objects/ObjectBase";
import type { ActivityAppend, ActivityLog } from "./activityLog";
import type { AgentAccessStore } from "./agentAccessStore";
import { gateField, type Gate } from "./gate";
import { PROJECT_MEMBERS_TABLE } from "./membershipStore";
import { PROJECTS_TABLE, sortProjects } from "./projectStore";
import { USERS_TABLE } from "./setupStore";
import { hashIdentity, type SignInStore } from "./signInStore";
import { ticketField, type TokenExpiryRefused, type TwoStepStore } from "./twoStepStore";

// Personal access tokens in the installation object (story 1.19, builds 3, 4, 4b and 5; D-2, D-3, D-5, D-15 to D-18, D-22). The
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
// - A token ends in the step of what ends it (build 4): `end` is the one function that ends a set of them for a
//   reason, called by its owner's or an administrator's revoke, a deactivation, a used reset link and a used
//   administrator recovery code (D-3); `lowerMaximum` shortens or ends what a lower longest lifetime no longer
//   allows; `expire` is the job's, for the others (tokenJob.ts), which also deletes a row 30 days after its end.
//   Each writes one entry for each token, which holds its id, since a person's tokens may share a name.
// - The gate (gate.ts) accepts a token, and decides alone what it may do (build 5): this store finds it by its hash,
//   names its chosen projects and writes its last use, at most once a minute.
// - A project counts as the person's only by a stored membership with a role, for an administrator too (CG-10).
//   One they are not a member of and one that does not exist get the same refusal.
// - Restore (standing rule 9): installation records, off the restore path.
//
// No refusal carries a value; nothing here logs.

export const ACCESS_TOKENS_TABLE = "access_tokens";
export const ACCESS_TOKEN_PROJECTS_TABLE = "access_token_projects";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long after its end a token is listed, and then deleted. */
const LISTED_MS = ACCESS_TOKEN_LISTED_DAYS * DAY_MS;
/** How old a written last use must be before another is written (CA-43). */
const LAST_USE_EVERY_MS = 60_000;
/** `ended_reason` of a token that was not revoked. */
const EXPIRED = "expired";
/** The reasons that are an administrator's doing, whose entries are marked as administrative changes (D-18). */
const ADMINISTRATORS_REASONS: readonly AccessTokenRevokedReason[] = ["administrator", "deactivated"];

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

/** Whose tokens `TokenStore.end` ends: one token, or every one of an account. */
export type TokensToEnd = { tokenId: string } | { accountId: string };

/**
 * SQL for an active token, `tokens` being the table's name or alias in the statement: no recorded end, and an
 * expiry later than the one binding, the deciding time. The one statement of it in SQL: for the gate, the limit of
 * ten, the Users read and the detail. Whether agent access is on is not part of it.
 */
export const activeTokenCondition = (tokens: string) => `${tokens}.ended_at IS NULL AND ${tokens}.expires_at > ?`;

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

/** A token the gate found by its hash: what it needs to decide. */
export interface PresentedToken {
  id: string;
  hash: string;
  accountId: string;
  name: string;
  kind: AccessTokenKind;
  reach: AccessTokenReach;
}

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
   * The active token stored under this hash at `at`, for the gate, which decides what it may do; null when there is
   * none. One past its expiry is left for the job to record. Synchronous and read-only.
   */
  presented(hash: string, at: number): PresentedToken | null {
    const row = this.sql
      .exec<TokenRow & { hash: string }>(`SELECT hash, ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE} WHERE hash = ? AND ${activeTokenCondition(ACCESS_TOKENS_TABLE)}`, hash, at)
      .toArray()[0];
    if (!row) return null;
    return { id: row.id, hash: row.hash, accountId: row.account_id, name: row.name, kind: row.kind as AccessTokenKind, reach: row.reach as AccessTokenReach };
  }

  /** Writes a token's last use at `at`, at most once a minute (D-10). Synchronous: the gate calls it for a request it admits. */
  recordUse(tokenId: string, at: number): void {
    this.sql.exec(`UPDATE ${ACCESS_TOKENS_TABLE} SET last_used_at = ? WHERE id = ? AND (last_used_at IS NULL OR last_used_at <= ?)`, at, tokenId, at - LAST_USE_EVERY_MS);
  }

  /** The ids of a token's chosen projects, its owner a member or not; none for a token of every project. */
  chosenProjects(tokenId: string): string[] {
    return this.sql
      .exec<{ project_id: string }>(`SELECT project_id FROM ${ACCESS_TOKEN_PROJECTS_TABLE} WHERE token_id = ?`, tokenId)
      .toArray()
      .map((row) => row.project_id);
  }

  /**
   * The person's list at `now`, for the Create panel too (D-16). Synchronous and read-only.
   */
  read(accountId: string, now: number): AccessTokensReply {
    const { enabled, maxDays, apiAddress, mcpAddress } = this.agentAccess.group();
    const projects = this.memberProjects(accountId);
    return {
      accountId,
      enabled,
      maxDays,
      defaultDays: Math.min(ACCESS_TOKEN_DAYS_DEFAULT, maxDays),
      apiAddress,
      mcpAddress,
      projects: projects.map(projectOf),
      tokens: this.listed(accountId, now, projects),
    };
  }

  /**
   * The account's tokens as a list shows them at `now`, newest first, each until 30 days after its end: for the
   * person's own list and for an administrator's detail of them. `mine` are the account's projects. Synchronous
   * and read-only.
   */
  listed(accountId: string, now: number, mine: readonly ProjectRow[] = this.memberProjects(accountId)): AccessTokenEntry[] {
    return this.sql
      .exec<TokenRow>(
        `SELECT ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE}
          WHERE account_id = ? AND COALESCE(ended_at, expires_at) > ? ORDER BY created_at DESC, rowid DESC`,
        accountId,
        now - LISTED_MS,
      )
      .toArray()
      .map((row) => this.entryOf(row, mine, now));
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
      .exec<{ active: number }>(`SELECT COUNT(*) AS active FROM ${ACCESS_TOKENS_TABLE} WHERE account_id = ? AND ${activeTokenCondition(ACCESS_TOKENS_TABLE)}`, accountId, now)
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
    const ticketHash = await hashTicket(input.ticket);
    // From here to the return there is no await: one reading of the clock for both steps.
    const decideAt = Math.max(now, decidingClock());
    const ticket = this.twoStep.consumeAccessTokenTicket(ticketHash, decideAt);
    return this.storage.transactionSync(() => {
      const admitted = this.gate.decide(caller, decideAt, accepts);
      const { actor } = admitted;
      const accountId = actor.accountId;
      if (!ticket || input.outcome !== "success" || ticket.account_id !== accountId) throw new OperationRefusal("account_password_wrong");
      // Integrity checks, not access: the ticket is bound to its session, the email its counts are kept for
      // and the password hash that was checked.
      if (ticket.session_hash !== this.gate.sessionOf(admitted).tokenHash) throw new OperationRefusal("not_signed_in");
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
            tokenId: row.id,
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
   * Ends one of the actor's own tokens at `now`, as `endOne` says. Synchronous: call it in the operation's deciding
   * step, after the gate admitted `actor`.
   */
  revoke(tokenId: string, actor: Actor, now: number): AccessTokenAnswered {
    return this.endOne(tokenId, actor.accountId, "owner", actor, now);
  }

  /**
   * Ends one of `accountId`'s tokens at `now` by an administrator, their own included, as `endOne` says (build 4b).
   * Synchronous: call it in the operation's deciding step, after the gate admitted `actor` and the account was found.
   */
  revokeFor(accountId: string, tokenId: string, actor: Actor, now: number): AccessTokenAnswered {
    return this.endOne(tokenId, accountId, "administrator", actor, now);
  }

  /**
   * Finds a token of `accountId`, ends it for `reason` and answers its entry, whether or not agent access is on.
   * Refuses `access_token_not_found` for an unknown id and another account's alike. One recorded as ended is
   * answered as it is, writing nothing, also when no list shows it any longer; any other ends as `end` says.
   */
  private endOne(tokenId: string, accountId: string, reason: AccessTokenRevokedReason, actor: Actor, now: number): AccessTokenAnswered {
    const find = () =>
      this.sql.exec<TokenRow>(`SELECT ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE} WHERE id = ? AND account_id = ?`, tokenId, accountId);
    if (find().toArray().length === 0) throw new OperationRefusal("access_token_not_found");
    this.end({ tokenId }, reason, this.acting(actor), now);
    const row = find().one();
    return { entry: this.entryOf(row, this.memberProjects(row.account_id), now) };
  }

  /**
   * Ends one token, or every token of an account, for `reason` at `at` (D-3, D-22): for each with no recorded end,
   * oldest first, writes when and why, deletes its hash and appends one `token_revoked` entry by `actor`, marked as an
   * administrative change where the reason is an administrator's doing. One already past its own expiry is
   * recorded as expired instead, whatever the reason. An unknown id and an account with no live token write
   * nothing. It checks neither who acts nor whose token it is: the caller has decided that. Synchronous: call it in
   * the step of the change that ends them, after that change's own entry.
   */
  end(which: TokensToEnd, reason: AccessTokenRevokedReason, actor: ActivityAppend["actor"], at: number): void {
    const rows = "tokenId" in which ? this.unended("id = ?", which.tokenId) : this.unended("account_id = ?", which.accountId);
    for (const row of rows) {
      if (this.recordExpired(row, at)) continue;
      this.writeEnd(row.id, at, reason);
      const detail = { tokenId: row.id, name: row.name, reason, ...(ADMINISTRATORS_REASONS.includes(reason) ? { viaAdministration: true as const } : {}) };
      this.activityLog.append({ kind: "token_revoked", actor, subject: this.subjectOf(row), detail }, at);
    }
  }

  /**
   * Applies a lower longest lifetime to every token with no recorded end, oldest first, at `at` (D-17, CG-20): one
   * that would last longer than `maxDays` from its creation gets that expiry, or ends now as expired when that is not
   * later than `at`, its expiry then being `at`. Each gets one entry, `actor` acting, marked. One already past its own
   * expiry is recorded first, as in `end`, and is in neither count. Synchronous: call it in the save's step.
   */
  lowerMaximum(maxDays: number, actor: Actor, at: number): { shortened: number; expired: number } {
    const acting = this.acting(actor);
    const counts = { shortened: 0, expired: 0 };
    for (const row of this.unended("TRUE")) {
      if (this.recordExpired(row, at)) continue;
      const lowered = row.created_at + maxDays * DAY_MS;
      if (row.expires_at <= lowered) continue;
      const expiresAt = Math.max(lowered, at);
      this.sql.exec(`UPDATE ${ACCESS_TOKENS_TABLE} SET expires_at = ?, shortened_at = ? WHERE id = ?`, expiresAt, at, row.id);
      const entry = { actor: acting, subject: this.subjectOf(row) };
      if (lowered <= at) {
        this.writeEnd(row.id, at, EXPIRED);
        const detail = { tokenId: row.id, name: row.name, expiresAt: isoTime(at), maximumLowered: true, viaAdministration: true };
        this.activityLog.append({ ...entry, kind: "token_expired", detail }, at);
        counts.expired += 1;
      } else {
        const detail = { tokenId: row.id, name: row.name, from: isoTime(row.expires_at), to: isoTime(expiresAt), viaAdministration: true };
        this.activityLog.append({ ...entry, kind: "token_shortened", detail }, at);
        counts.shortened += 1;
      }
    }
    return counts;
  }

  /**
   * Takes a project out of every chosen list of the account's tokens, ended ones too (CG-28). A list that becomes
   * empty means no project. No entry. Synchronous: call it in the step that removes the membership.
   */
  dropProject(accountId: string, projectId: string): void {
    this.sql.exec(
      `DELETE FROM ${ACCESS_TOKEN_PROJECTS_TABLE} WHERE project_id = ? AND token_id IN (SELECT id FROM ${ACCESS_TOKENS_TABLE} WHERE account_id = ?)`,
      projectId,
      accountId,
    );
  }

  /** The tokens past their expiry at `now` with no recorded end, oldest first: the job's work (tokenJob.ts). */
  pastExpiry(now: number): string[] {
    return this.unended("expires_at <= ?", now).map((row) => row.id);
  }

  /** Records that a token is past its own expiry at `now`, if it is and has no recorded end. Synchronous: in a step of its own. */
  expire(tokenId: string, now: number): void {
    for (const row of this.unended("id = ?", tokenId)) this.recordExpired(row, now);
  }

  /** The tokens whose recorded end is 30 days ago or more at `now`, which no list shows any longer, oldest end first. */
  longEnded(now: number): string[] {
    return this.sql
      .exec<{ id: string }>(`SELECT id FROM ${ACCESS_TOKENS_TABLE} WHERE ended_at <= ? ORDER BY ended_at, rowid`, now - LISTED_MS)
      .toArray()
      .map((row) => row.id);
  }

  /** Deletes a token's row and its chosen projects. Its entries stay. Synchronous: in a step of its own. */
  remove(tokenId: string): void {
    this.sql.exec(`DELETE FROM ${ACCESS_TOKEN_PROJECTS_TABLE} WHERE token_id = ?`, tokenId);
    this.sql.exec(`DELETE FROM ${ACCESS_TOKENS_TABLE} WHERE id = ?`, tokenId);
  }

  /** When the job is next needed: the earliest of every unrecorded expiry and every end plus 30 days; null with no token. */
  nextDue(): number | null {
    return this.sql.exec<{ due: number | null }>(`SELECT MIN(COALESCE(ended_at + ?, expires_at)) AS due FROM ${ACCESS_TOKENS_TABLE}`, LISTED_MS).one().due;
  }

  /** The tokens with no recorded end that meet `condition`, oldest first. */
  private unended(condition: string, ...bindings: SqlStorageValue[]): TokenRow[] {
    return this.sql
      .exec<TokenRow>(`SELECT ${ROW_COLUMNS} FROM ${ACCESS_TOKENS_TABLE} WHERE ended_at IS NULL AND ${condition} ORDER BY created_at, rowid`, ...bindings)
      .toArray();
  }

  /**
   * Whether `row` is past its own expiry at `at`; if so, records its end at that expiry with an entry by the
   * installation itself, whatever brought it to light (D-18).
   */
  private recordExpired(row: TokenRow, at: number): boolean {
    if (row.expires_at > at) return false;
    this.writeEnd(row.id, row.expires_at, EXPIRED);
    const detail = { tokenId: row.id, name: row.name, expiresAt: isoTime(row.expires_at) };
    this.activityLog.append({ kind: "token_expired", actor: { kind: "installation" }, subject: this.subjectOf(row), detail }, at);
    return true;
  }

  /** Writes a token's end and deletes its hash. */
  private writeEnd(tokenId: string, endedAt: number, reason: typeof EXPIRED | AccessTokenRevokedReason): void {
    this.sql.exec(`UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = ?, ended_reason = ? WHERE id = ? AND ended_at IS NULL`, endedAt, reason, tokenId);
  }

  /** A token's owner as an entry's subject, by their name and email now. */
  private subjectOf(row: TokenRow): { id: string; name: string; email: string } {
    const { name, email } = this.account(row.account_id);
    return { id: row.account_id, name, email };
  }

  /** The account the gate admitted as an entry's actor, with its stored email. */
  private acting(actor: Actor): ActivityAppend["actor"] {
    return { kind: "account", id: actor.accountId, name: actor.name, email: this.account(actor.accountId).email, via: actor.via };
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
    const chosen = new Set(this.chosenProjects(tokenId));
    return mine.filter((project) => chosen.has(project.id)).map(projectOf);
  }
}

function projectOf(project: ProjectRow): AccessTokenProject {
  return { id: project.id, name: project.name };
}
