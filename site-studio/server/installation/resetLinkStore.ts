import type { AccountResetLinkEntry, UsersReadResetLink } from "../../shared/accounts";
import { type Actor, viaText } from "../../shared/actor";
import { LINK_ID_LENGTH, RESET_LINK_TTL_MS } from "../../shared/resetLink";
import { sha256Hex, toBase64Url } from "../auth/session";
import { OperationRefusal } from "../objects/ObjectBase";
import { SETTINGS_TABLE, USERS_TABLE } from "./setupStore";

// Password reset links in the installation object (story 1.11, spec 1; D-1, D-2, D-10, D-22, D-24).
// The table is created if absent under data format 1 (standing rule 8): a new table, so every
// installation made before it is re-created; no conversion is written.
//
// - Standing rule 14, exactly as for invitations: the secret is 32 random bytes as base64url (43
//   characters), made here and answered once, in the issuing reply, and never stored, logged or
//   answered again; a row holds only its SHA-256 (`secret_hash`, unique). Spec 2's read and use take
//   the hash the Worker computes from the request body, so the object sees the secret only when it
//   makes it. A link cannot be shown again (D-12): issuing a new one replaces it.
// - Every row has a public link id (`link_id`, 16 random bytes as base64url, 22 characters, never
//   derived from the secret; D-10), by which the Users read lists it and an administrator cancels it.
// - A row records the account it resets, the issuer's account id, the issuer's name at issue
//   (`issuer_name`, never updated, FR-69) and how they acted (`issuer_via`, null for a signed-in
//   person; story 1.19 writes a token's there), the issue time and an indexed expiry, 24 hours later
//   (CA-24, D-24), and when it was used (spec 2) or cancelled.
// - A link is live while unused, uncancelled and unexpired (`expires_at > now`). An account has at
//   most one live link (D-2): issuing cancels any earlier live one in the same step. A used or
//   cancelled row is kept until it has expired and is pruned, so its link can say why it no longer
//   works (D-8). Rows whose expiry has passed, used, cancelled or not, are deleted at most
//   RESET_LINK_PRUNE_BATCH per successful issue (and, from spec 2, per use), oldest expiry first;
//   nothing else prunes.
// - Cancelling (D-10, D-21, D-22) sets `cancelled_at` on live rows only and revives nothing: by link
//   id from Users, by account (its deactivation or email change), and by issuer (the issuer's
//   deactivation or demotion, so no link outlives its issuer's authority). Reactivation and promotion
//   revive none.
// - The Users read lists live links of active accounts only (the same live condition spec 2's use
//   applies), by expiry, never with a hash.
// - Each function is synchronous and called inside its operation's one `transactionSync`, after the
//   access gate admitted the request in the same step (story 1.8, D-2); the access rules are the
//   gate's, the refusals here the link's own, and a refused call writes nothing.
// - Restore (standing rule 9, D-25): reset links are installation records; a revision restore leaves
//   them unchanged. No revision restore exists yet; the story that builds one tests it.
//
// Spec 2 adds the read and the use. No refusal carries a value; nothing here logs.

export const PASSWORD_RESETS_TABLE = "password_resets";
/** The most expired reset link rows one issue (or, from spec 2, one use) deletes (D-24). */
export const RESET_LINK_PRUNE_BATCH = 20;
const SECRET_BYTES = 32;
const LINK_ID_BYTES = 16;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${PASSWORD_RESETS_TABLE} (
     link_id TEXT PRIMARY KEY,
     secret_hash TEXT NOT NULL UNIQUE,
     account_id TEXT NOT NULL,
     issuer_id TEXT NOT NULL,
     issuer_name TEXT NOT NULL,
     issuer_via TEXT,
     issued_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     used_at INTEGER,
     cancelled_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS password_resets_expires_at ON ${PASSWORD_RESETS_TABLE} (expires_at)`,
  `CREATE INDEX IF NOT EXISTS password_resets_account_id ON ${PASSWORD_RESETS_TABLE} (account_id)`,
  `CREATE INDEX IF NOT EXISTS password_resets_issuer_id ON ${PASSWORD_RESETS_TABLE} (issuer_id)`,
];

/** The live condition at a bound `now`: unused, uncancelled and unexpired. */
const LIVE = "used_at IS NULL AND cancelled_at IS NULL AND expires_at > ?";
/** The same on a row aliased `r`. */
const LIVE_R = "r.used_at IS NULL AND r.cancelled_at IS NULL AND r.expires_at > ?";

/** A new public link id (D-10): 16 random bytes, base64url without padding (22 characters). */
export function newLinkId(): string {
  const id = toBase64Url(crypto.getRandomValues(new Uint8Array(LINK_ID_BYTES)));
  if (id.length !== LINK_ID_LENGTH) throw new Error("A link id has the wrong length.");
  return id;
}

/**
 * A reset link made before the deciding step: the secret, its hash and a link id. Cryptography that
 * depends on nothing stored, so the operation makes it in the gate's one await; it writes nothing,
 * and a refused request's link is simply dropped. The secret is never logged.
 */
export interface PreparedResetLink {
  secret: string;
  secretHash: string;
  linkId: string;
}

/** Makes a new link: 32 random bytes as base64url (43 characters), its SHA-256 and a link id. */
export async function prepareResetLink(): Promise<PreparedResetLink> {
  const secret = toBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
  return { secret, secretHash: await sha256Hex(secret), linkId: newLinkId() };
}

/** What issuing answers the Worker, which builds the link from it (D-2). */
export interface ResetLinkIssued {
  /** 43 base64url characters. Answered once; only its hash is kept. Never logged. */
  secret: string;
  /** UTC, ISO 8601: 24 hours after the issue. */
  expiresAt: string;
  linkId: string;
  /** Whether a live link of the account was cancelled by this issue (review E5). */
  replaced: boolean;
  /** The installation's recorded public address (CA-57), never a request header. */
  publicAddress: string;
}

export class ResetLinkStore {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * Issues a reset link for `accountId` by `issuer` at `now`, from `link` made before the step: marks
   * every live link of the account cancelled, inserts the new row with the hash only, prunes at most
   * RESET_LINK_PRUNE_BATCH expired rows, and answers the secret once with its expiry, its link id,
   * whether an earlier link was replaced and the public address. The caller has checked the account
   * (it exists, is active and is not the issuer's own, D-2, D-28). Password, sessions, two-step and
   * markers are untouched, so the current password keeps working (criterion 3).
   */
  issue(accountId: string, issuer: Actor, now: number, link: PreparedResetLink): ResetLinkIssued {
    const settings = this.sql.exec<{ public_address: string }>(`SELECT public_address FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0];
    if (!settings) throw new Error("The installation has an account but no settings row.");
    const replaced = this.cancelForAccount(accountId, now) > 0;
    const expiresAt = now + RESET_LINK_TTL_MS;
    this.sql.exec(
      `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issuer_via, issued_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      link.linkId,
      link.secretHash,
      accountId,
      issuer.accountId,
      issuer.name,
      viaText(issuer.via),
      now,
      expiresAt,
    );
    this.prune(now);
    return { secret: link.secret, expiresAt: new Date(expiresAt).toISOString(), linkId: link.linkId, replaced, publicAddress: settings.public_address };
  }

  /**
   * Cancels the live reset link `linkId` at `now` (D-10) and answers when; refuses `link_gone`,
   * writing nothing, for a link used, cancelled, replaced, expired (`expires_at <= now`) or unknown.
   */
  cancel(linkId: string, now: number): { cancelledAt: string } {
    const cancelled = this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE link_id = ? AND ${LIVE} RETURNING link_id`, now, linkId, now).toArray();
    if (cancelled.length === 0) throw new OperationRefusal("link_gone");
    return { cancelledAt: new Date(now).toISOString() };
  }

  /**
   * Marks every live reset link of `accountId` cancelled at `now` (D-2, D-21, D-22); answers how many.
   * A link already used, cancelled or expired keeps its state. Called by an issue, a deactivation and
   * an email change, in their step.
   */
  cancelForAccount(accountId: string, now: number): number {
    return this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE account_id = ? AND ${LIVE} RETURNING link_id`, now, accountId, now).toArray().length;
  }

  /**
   * Marks every live reset link `issuerId` issued cancelled at `now` (D-22, as story 1.9's D-8 does for
   * invitations): called where `InvitationStore.cancelSentBy` is, by the issuer's deactivation and
   * demotion, in their step.
   */
  cancelIssuedBy(issuerId: string, now: number): void {
    this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE issuer_id = ? AND ${LIVE}`, now, issuerId, now);
  }

  /**
   * The live reset links at `now` of active accounts (D-11), by expiry then link id, at most `limit`,
   * each with the account's id and current name and email, the issuer's name stored at issue and the
   * expiry. Never the secret's hash. Read-only: the caller passes `limit + 1` to learn whether more exist.
   */
  liveLinks(now: number, limit: number): UsersReadResetLink[] {
    return this.sql
      .exec<{ link_id: string; account_id: string; name: string; email: string; issuer_name: string; expires_at: number }>(
        `SELECT r.link_id AS link_id, r.account_id AS account_id, u.name AS name, u.email AS email, r.issuer_name AS issuer_name,
                r.expires_at AS expires_at
           FROM ${PASSWORD_RESETS_TABLE} r JOIN ${USERS_TABLE} u ON u.id = r.account_id
           WHERE ${LIVE_R} AND u.active = 1 ORDER BY r.expires_at, r.link_id LIMIT ?`,
        now,
        limit,
      )
      .toArray()
      .map((row) => ({
        linkId: row.link_id,
        userId: row.account_id,
        name: row.name,
        email: row.email,
        issuedBy: row.issuer_name,
        expiresAt: new Date(row.expires_at).toISOString(),
      }));
  }

  /** The account's live reset link at `now`, as its detail shows it (D-19), or null; none for an inactive account. Read-only. */
  liveLinkOf(accountId: string, now: number): AccountResetLinkEntry | null {
    const row = this.sql
      .exec<{ link_id: string; expires_at: number }>(
        `SELECT r.link_id AS link_id, r.expires_at AS expires_at
           FROM ${PASSWORD_RESETS_TABLE} r JOIN ${USERS_TABLE} u ON u.id = r.account_id
           WHERE r.account_id = ? AND ${LIVE_R} AND u.active = 1 ORDER BY r.expires_at DESC LIMIT 1`,
        accountId,
        now,
      )
      .toArray()[0];
    return row ? { linkId: row.link_id, expiresAt: new Date(row.expires_at).toISOString() } : null;
  }

  /** Deletes rows whose expiry has passed, used, cancelled or not, at most RESET_LINK_PRUNE_BATCH, oldest expiry first (D-24). */
  private prune(now: number): void {
    this.sql.exec(
      `DELETE FROM ${PASSWORD_RESETS_TABLE} WHERE link_id IN
         (SELECT link_id FROM ${PASSWORD_RESETS_TABLE} WHERE expires_at <= ? ORDER BY expires_at LIMIT ?)`,
      now,
      RESET_LINK_PRUNE_BATCH,
    );
  }
}
