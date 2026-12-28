import type { AccountResetLinkEntry, UsersReadResetLink } from "../../shared/accounts";
import { type Actor, viaText } from "../../shared/actor";
import { EMAILED_RESET_LINK_TTL_MS, LINK_ID_LENGTH, RESET_LINK_TTL_MS } from "../../shared/resetLink";
import { sha256Hex, toBase64Url } from "../auth/session";
import { z } from "zod";
import { OperationRefusal } from "../objects/ObjectBase";
import { UNKNOWN_ADDRESS } from "../api/clientAddress";
import { addressField, passwordHashInput, SETTINGS_TABLE, USERS_TABLE } from "./setupStore";
import type { SignInStore } from "./signInStore";
import { AddressRate } from "./tokenRates";
import { TWO_STEP_TABLE } from "./twoStepStore";
import { twoStepRequiredSql } from "./twoStepRule";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";
import type { EmailStore } from "./emailStore";
import type { TokenStore } from "./tokenStore";

// Password reset links in the installation object (story 1.11, spec 1; D-1, D-2, D-10, D-22, D-24).
// The table is created if absent under data format 1 (standing rule 8): a new table, so every
// installation made before it is re-created; no conversion is written.
//
// - Standing rule 14, exactly as for invitations: the secret is 32 random bytes as base64url (43
//   characters), made here and answered once, in the issuing reply, and never stored, logged or
//   answered again; a row holds only its SHA-256 (`secret_hash`, unique). Spec 2's read and use take
//   the hash the Worker computes from the request body, so the object sees the secret only when it
//   makes it. A link cannot be shown again (D-12): an administrator's new one replaces it.
// - Every row has a public link id (`link_id`, 16 random bytes as base64url, 22 characters, never
//   derived from the secret; D-10), by which the Users read lists it and an administrator cancels it.
// - A row records the account it resets and, for an administrator's link, the issuer's account id, the
//   issuer's name at issue (`issuer_name`, never updated, FR-69) and how they acted (`issuer_via`, null
//   for a signed-in person; story 1.19 writes a token's there), the issue time and an indexed expiry, 24
//   hours later (CA-24, D-24), and when it was used (spec 2) or cancelled. An emailed link has no issuer
//   and lasts 1 hour (below).
// - A link is live while unused, uncancelled and unexpired (`expires_at > now`). An administrator's
//   issue cancels the account's earlier live links in the same step (D-2); an emailed link does so only
//   once its message is accepted, so until then an account can have several. A used or
//   cancelled row is kept until it has expired and is pruned, so its link can say why it no longer
//   works (D-8). Rows whose expiry has passed, used, cancelled or not, are deleted at most
//   RESET_LINK_PRUNE_BATCH per successful issue, an emailed link's (`issueByEmail`) included, and, from
//   spec 2, per use, oldest expiry first; nothing else prunes.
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
// Spec 2 adds the read and the use. They take the hash of the secret the Worker computed from the
// request body (D-4, D-5, D-6, D-8, D-14, D-22, D-24):
// - One rule decides both, in D-8's order, so they never drift apart: no row (unknown) ->
//   `reset_link_unusable`; cancelled, or the account inactive (D-22, whatever the row says) ->
//   `reset_link_cancelled`; used -> `reset_link_unusable`; expired (`expires_at <= now`) ->
//   `reset_link_unusable`. A malformed secret never reaches here: the Worker answers it.
// - The read writes nothing and never prunes.
// - The use is a public operation, so no gate: it reads the link (refusals pass through), makes the
//   account's email key in its one await (the same HMAC the email change prepares), then in one
//   `transactionSync`, reading the clock again (so a link that expired during the Worker's hash is
//   refused), decides the link again and writes: the Worker's new hash, `used_at`, the account's
//   other live links cancelled, every session, pending second step, ticket, account check and
//   set-up ended (`SignInStore.endAllSessions`), the email's failure count cleared, the marker floor
//   set to the deciding time (D-5), an administrator's link's notice stored on `users` (D-6), the offer flagged when
//   two-step verification is off and not required (D-14; a required account is confined by the
//   gate instead, D-16), and at most RESET_LINK_PRUNE_BATCH expired rows pruned. It creates no
//   session. Two-step, recovery codes, memberships, role, version and address counts are untouched.
//
// Emailed links (story 1.17, spec 3; D-7, D-9, D-19): `source` is `email`, with no issuer; the table's
// CHECK allows no other mix. Added under data format 1 with no conversion (standing rule 8): every
// installation made before is re-created.
// - `issueByEmail` cancels nothing. `acceptedByEmail`, when the service has accepted the message, cancels
//   the account's live links inserted before this one, unless this one is no longer live. `withdraw`
//   deletes a link whose message was refused. The last two act on emailed links alone.
// - "Before" is the table's `rowid`, never `issued_at`: two links can share a millisecond, and a clock
//   can go back. SQLite gives a new row a `rowid` above that of every row in the table, so among rows that
//   exist together it is the order they were inserted. It may be one a deleted row had, which misleads
//   nothing: it is read and compared inside one statement, and never stored, returned or passed on.
// - The use of an emailed link writes no notice, so an earlier administrator's unread one is kept and
//   still shown (D-9), and its activity entry names no issuer. All else is as for an administrator's.
//
// Story 1.19 (build 4; D-3): the use of a link, issued or emailed, also ends every access token of the account,
// in its step and after its own entry, the link's holder acting. A refused use ends none.
//
// SCRUM-322: every look at a link, which both public routes begin with, is counted by network address in memory
// (`AddressRate`, tokenRates.ts), so it still writes nothing. Over RESET_LOOKS_PER_ADDRESS_PER_MINUTE it is refused as sign-in's
// wait, before the link is looked for, so the refusal says nothing of the link. As at sign-in, an unknown address
// raises no count and meets no wait: everyone would share it, and one person could then keep all the others out.
//
// No refusal carries a value; nothing here logs.

export const PASSWORD_RESETS_TABLE = "password_resets";
/** The most expired reset link rows one issue (or, from spec 2, one use) deletes (D-24). */
export const RESET_LINK_PRUNE_BATCH = 20;
/**
 * How often one address may ask about reset links in a minute (SCRUM-322): two a second, for a minute. Opening the
 * page asks once, and so does each password sent, so one person needs a few a minute, and an office of 30 people behind
 * one address, all resetting at once, about 100. It does not protect the secret, which no one can guess (32 random
 * bytes); it bounds the work a stranger can cause.
 */
export const RESET_LOOKS_PER_ADDRESS_PER_MINUTE = 120;
const SECRET_BYTES = 32;
const LINK_ID_BYTES = 16;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${PASSWORD_RESETS_TABLE} (
     link_id TEXT PRIMARY KEY,
     secret_hash TEXT NOT NULL UNIQUE,
     account_id TEXT NOT NULL,
     source TEXT NOT NULL DEFAULT 'issued',
     issuer_id TEXT,
     issuer_name TEXT,
     issuer_via TEXT,
     issued_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     used_at INTEGER,
     cancelled_at INTEGER,
     CHECK ((source = 'issued' AND issuer_id IS NOT NULL AND issuer_name IS NOT NULL)
       OR (source = 'email' AND issuer_id IS NULL AND issuer_name IS NULL AND issuer_via IS NULL))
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

/**
 * The read operation's input: the SHA-256 of the secret, as the Worker computed it (spec 2), and the request's network
 * address key, by which it is counted (SCRUM-322; `unknown` when omitted, as the use's).
 */
export const resetLinkInfoInput = z.object({ secretHash: z.string().regex(/^[0-9a-f]{64}$/), address: addressField.optional() }).strict();

/**
 * The use's input: the secret's hash, the new password's hash made by the Worker and, from story 1.14
 * (spec 3, D-5), the request's network address key for the use's activity entry (`unknown` when
 * omitted, so an object on this code accepts a Worker on the previous one during a rollout).
 */
export const useResetLinkInput = z
  .object({ secretHash: z.string().regex(/^[0-9a-f]{64}$/), passwordHash: passwordHashInput, address: addressField.optional() })
  .strict();

export type UseResetLinkInput = z.output<typeof useResetLinkInput>;

/** What the read answers (D-4): never the hash, the link id or the account's id. */
export interface ResetLinkInfo {
  /** Null for an emailed link (story 1.17, D-9). */
  issuerName: string | null;
  installationName: string;
  email: string;
  name: string;
}

/** A live link and its account, as the one rule answers it. */
interface DecidedLink {
  linkId: string;
  accountId: string;
  /** Null for an emailed link, and for no other: the table's CHECK. */
  issuerName: string | null;
  email: string;
  name: string;
}

export class ResetLinkStore {
  /** The looks at links in the last minute, by address, in memory (SCRUM-322). */
  private readonly looks = new AddressRate(RESET_LOOKS_PER_ADDRESS_PER_MINUTE);

  /** `email` is the Email group's store, built before this one, whose waiting requests a cancel drops (story 1.17, D-26). */
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly activityLog: ActivityLog,
    private readonly email: EmailStore,
    /** The token store's, called only when a link is used, so that store may be built after this one (story 1.19). */
    private readonly endTokens: TokenStore["end"],
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /**
   * Issues a reset link for `accountId` by `issuer` at `now` (its activity entry is written by the
   * caller, `AccountAdminStore.issueResetLink`, which holds the account's row; story 1.14, spec 3b),
   * from `link` made before the step: marks every live link of the account cancelled, inserts the new
   * row with the hash only, prunes at most
   * RESET_LINK_PRUNE_BATCH expired rows, and answers the secret once with its expiry, its link id,
   * whether an earlier link was replaced and the public address. The caller has checked the account
   * (it exists, is active and is not the issuer's own, D-2, D-28). Password, sessions, two-step and
   * markers are untouched, so the current password keeps working (criterion 3). Story 1.17 (spec 6; D-8):
   * while email is working the same step writes the owner's notice for the job, which holds no link; the
   * answer is unchanged, and the operation wakes the job after the step.
   */
  issue(accountId: string, issuer: Actor, now: number, link: PreparedResetLink): ResetLinkIssued {
    const settings = this.sql.exec<{ public_address: string }>(`SELECT public_address FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0];
    if (!settings) throw new Error("The installation has an account but no settings row.");
    const replaced = this.cancelForAccount(accountId, now) > 0;
    const expiresAt = now + RESET_LINK_TTL_MS;
    this.sql.exec(
      `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, source, issuer_id, issuer_name, issuer_via, issued_at, expires_at)
         VALUES (?, ?, ?, 'issued', ?, ?, ?, ?, ?)`,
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
    this.email.addNotice(accountId, issuer);
    return { secret: link.secret, expiresAt: new Date(expiresAt).toISOString(), linkId: link.linkId, replaced, publicAddress: settings.public_address };
  }

  /**
   * Stores an emailed link for `accountId` at `now` (story 1.17, D-7), from `link` made before the step:
   * its hash only, with no issuer, for 1 hour. Cancels nothing and prunes as an issue does. The caller
   * has checked the account.
   */
  issueByEmail(accountId: string, now: number, link: Pick<PreparedResetLink, "linkId" | "secretHash">): void {
    this.sql.exec(
      `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, source, issued_at, expires_at) VALUES (?, ?, ?, 'email', ?, ?)`,
      link.linkId,
      link.secretHash,
      accountId,
      now,
      now + EMAILED_RESET_LINK_TTL_MS,
    );
    this.prune(now);
  }

  /**
   * The service accepted the message of the emailed link `linkId` (story 1.17, D-7): cancels, at `now`,
   * its account's live links inserted before it, an administrator's included, and no later one. Does
   * nothing when the link is itself no longer live, or is not an emailed one. The order is the `rowid`'s;
   * see the header. Answers whether it cancelled an administrator's, which the entry says (D-33).
   */
  acceptedByEmail(linkId: string, now: number): boolean {
    const cancelled = this.sql.exec<{ source: string }>(
      `UPDATE ${PASSWORD_RESETS_TABLE} AS r SET cancelled_at = ?
         FROM (SELECT rowid AS place, account_id FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ? AND source = 'email' AND ${LIVE}) AS accepted
         WHERE r.account_id = accepted.account_id AND r.rowid < accepted.place AND ${LIVE_R} RETURNING source`,
      now,
      linkId,
      now,
      now,
    );
    return cancelled.toArray().some(({ source }) => source === "issued");
  }

  /** Whether the link `linkId` is live at `now`: what a refused message's next try asks before `withdraw` (story 1.17, D-26). */
  isLive(linkId: string, now: number): boolean {
    return this.sql.exec(`SELECT 1 FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ? AND ${LIVE}`, linkId, now).toArray().length > 0;
  }

  /** Deletes the emailed link `linkId`, whose message the service refused (story 1.17, D-7). No other kind. */
  withdraw(linkId: string): void {
    this.sql.exec(`DELETE FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ? AND source = 'email'`, linkId);
  }

  /**
   * Cancels the live reset link `linkId` at `now` (D-10) and answers when; refuses `link_gone`,
   * writing nothing, for a link used, cancelled, replaced, expired (`expires_at <= now`) or unknown.
   * Story 1.14 (spec 3b; D-2, D-6, D-7): the cancellation appends `reset_link_cancelled` in its step,
   * naming the link's account as it is now, `actor` (the gate's) acting through Administration.
   */
  cancel(linkId: string, actor: Actor, now: number): { cancelledAt: string } {
    const cancelled = this.sql
      .exec<{ account_id: string }>(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE link_id = ? AND ${LIVE} RETURNING account_id`, now, linkId, now)
      .toArray();
    const accountId = cancelled[0]?.account_id;
    if (accountId === undefined) throw new OperationRefusal("link_gone");
    const subject = this.account(accountId);
    const acting = this.account(actor.accountId);
    // Accounts are never deleted, so the link's account and the gate's actor both have rows.
    if (!subject || !acting) throw new OperationRefusal("internal_error");
    this.activityLog.append(
      {
        kind: "reset_link_cancelled",
        actor: { kind: "account", id: actor.accountId, name: actor.name, email: acting.email, via: actor.via },
        subject,
        detail: { viaAdministration: true },
      },
      now,
    );
    return { cancelledAt: new Date(now).toISOString() };
  }

  /** An account's id, name and email as stored now (story 1.14, spec 3b), or null. */
  private account(accountId: string): { id: string; name: string; email: string } | null {
    return this.sql.exec<{ id: string; name: string; email: string }>(`SELECT id, name, email FROM ${USERS_TABLE} WHERE id = ?`, accountId).toArray()[0] ?? null;
  }

  /**
   * Marks every live reset link of `accountId` cancelled at `now` (D-2, D-21, D-22); answers how many
   * links. A link already used, cancelled or expired keeps its state. Called by an issue, a deactivation,
   * an email change, a promotion (D-22 extended, 2026-12-06), the person's own password change, a link's
   * use and story 1.13's recovery, in their step.
   *
   * Story 1.17 (spec 5, D-26): the same step drops the account's "Forgot password" requests that wait and
   * are not started, found by the email typed, compared as stored: the account's email as stored now and
   * `formerEmail`, which an email change passes since it stores the new email first. A started one is left
   * to its run, whose link this cancels; owners' notices stay. The answer still counts links only.
   */
  cancelForAccount(accountId: string, now: number, formerEmail?: string): number {
    const emails = [this.account(accountId)?.email, formerEmail].filter((email) => email !== undefined);
    this.email.dropResetRowsFor(accountId, emails);
    return this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE account_id = ? AND ${LIVE} RETURNING link_id`, now, accountId, now).toArray().length;
  }

  /**
   * Marks every live reset link `issuerId` issued cancelled at `now` (D-22, as story 1.9's D-8 does for
   * invitations): called where `InvitationStore.cancelSentBy` is, by the issuer's deactivation and
   * demotion, in their step. Answers how many, for that step's activity entry (story 1.14, spec 3b).
   * An emailed link has no issuer, so this never cancels one.
   */
  cancelIssuedBy(issuerId: string, now: number): number {
    return this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET cancelled_at = ? WHERE issuer_id = ? AND ${LIVE} RETURNING link_id`, now, issuerId, now).toArray().length;
  }

  /**
   * The live reset links at `now` of active accounts (D-11), by expiry then link id, at most `limit`,
   * each with the account's id and current name and email, the issuer's name stored at issue (null for an
   * emailed link) and the expiry. Never the secret's hash. Read-only: the caller passes `limit + 1` to
   * learn whether more exist.
   */
  liveLinks(now: number, limit: number): UsersReadResetLink[] {
    return this.sql
      .exec<{ link_id: string; account_id: string; name: string; email: string; issuer_name: string | null; expires_at: number }>(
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

  /**
   * The account's live reset link at `now`, as its detail shows it (D-19), or null; none for an inactive
   * account. Of several, an administrator's before an emailed one (story 1.17, D-28), then the one that
   * expires last, and of those that expire together the newest (the highest `rowid`). With the issuer's
   * name at issue, null for an emailed link. Read-only.
   */
  liveLinkOf(accountId: string, now: number): AccountResetLinkEntry | null {
    const row = this.sql
      .exec<{ link_id: string; expires_at: number; issuer_name: string | null }>(
        `SELECT r.link_id AS link_id, r.expires_at AS expires_at, r.issuer_name AS issuer_name
           FROM ${PASSWORD_RESETS_TABLE} r JOIN ${USERS_TABLE} u ON u.id = r.account_id
           WHERE r.account_id = ? AND ${LIVE_R} AND u.active = 1
           ORDER BY r.source = 'issued' DESC, r.expires_at DESC, r.rowid DESC LIMIT 1`,
        accountId,
        now,
      )
      .toArray()[0];
    return row ? { linkId: row.link_id, expiresAt: new Date(row.expires_at).toISOString(), issuedBy: row.issuer_name } : null;
  }

  /**
   * The one rule the read and the use decide by (D-8, D-22), at `now`: answers the live link and its
   * account, or refuses in D-8's order. Read-only.
   */
  private decided(secretHash: string, now: number): DecidedLink {
    const row = this.sql
      .exec<{
        link_id: string;
        account_id: string;
        issuer_name: string | null;
        expires_at: number;
        used_at: number | null;
        cancelled_at: number | null;
        active: number | null;
        email: string | null;
        name: string | null;
      }>(
        `SELECT r.link_id AS link_id, r.account_id AS account_id, r.issuer_name AS issuer_name, r.expires_at AS expires_at,
                r.used_at AS used_at, r.cancelled_at AS cancelled_at, u.active AS active, u.email AS email, u.name AS name
           FROM ${PASSWORD_RESETS_TABLE} r LEFT JOIN ${USERS_TABLE} u ON u.id = r.account_id
           WHERE r.secret_hash = ?`,
        secretHash,
      )
      .toArray()[0];
    if (!row) throw new OperationRefusal("reset_link_unusable");
    if (row.cancelled_at !== null || row.active !== 1 || row.email === null || row.name === null) throw new OperationRefusal("reset_link_cancelled");
    if (row.used_at !== null) throw new OperationRefusal("reset_link_unusable");
    if (row.expires_at <= now) throw new OperationRefusal("reset_link_unusable");
    return { linkId: row.link_id, accountId: row.account_id, issuerName: row.issuer_name, email: row.email, name: row.name };
  }

  /**
   * Reads a live reset link by its secret's hash at `now` (D-4): the issuer's name at issue (null for an
   * emailed link), the installation's name, and the account's current email and name; refuses as
   * `decided` does. First counts the look by `address` and refuses `signin_wait`, with its wait, over the limit
   * (SCRUM-322). Writes nothing and never prunes.
   */
  info(secretHash: string, now: number, address: string = UNKNOWN_ADDRESS): ResetLinkInfo {
    const wait = address === UNKNOWN_ADDRESS ? null : this.looks.count(address, now);
    if (wait !== null) throw new OperationRefusal("signin_wait", undefined, wait);
    const link = this.decided(secretHash, now);
    const settings = this.sql.exec<{ installation_name: string }>(`SELECT installation_name FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0];
    if (!settings) throw new Error("The installation has an account but no settings row.");
    return { issuerName: link.issuerName, installationName: settings.installation_name, email: link.email, name: link.name };
  }

  /**
   * Uses a reset link (D-4, D-5, D-6, D-14, D-24); see the header. `now` is the request's time, for
   * the first read; `decidingClock` is read once, inside the step, after the only await (the email
   * key), and every decision and write uses that reading (never earlier than `now`). It defaults to
   * `now`; the installation object passes the real clock. Answers nothing and creates no session.
   */
  async use(input: UseResetLinkInput, now: number, decidingClock: () => number = () => now): Promise<Record<string, never>> {
    // The installation object parsed the input (`useResetLinkInput`); a test calls this with a parsed input too.
    const parsed = input;
    // The read's refusals pass through before any await.
    const before = this.decided(parsed.secretHash, now);
    const emailKey = await this.signIn.emailKey(before.email);
    // From here to the return there is no await: the decision and the writes are one step.
    return this.storage.transactionSync(() => {
      const decideAt = Math.max(now, decidingClock());
      const link = this.decided(parsed.secretHash, decideAt);
      // An email change cancels the account's links (D-21), so a key made for another email cannot
      // meet a live link here; were it to, it is a fault, never a silent wrong clear.
      if (link.accountId !== before.accountId || link.email !== before.email) throw new OperationRefusal("internal_error");
      const hash = parsed.passwordHash;
      // The stored row says whether the link was emailed: that use makes no notice and leaves an unread
      // one as it is (story 1.17, D-9).
      const notice = link.issuerName === null ? null : [link.issuerName, decideAt];
      // The set-up offer only for an account not required (story 1.16, D-1: the rule's fragment, by its
      // flag or the installation's setting) and without two-step verification.
      this.sql.exec(
        `UPDATE ${USERS_TABLE} SET password_algorithm = ?, password_n = ?, password_r = ?, password_p = ?, password_key_length = ?,
           password_salt = ?, password_hash = ?,${notice ? " reset_notice_by = ?, reset_notice_at = ?," : ""}
           two_step_offer = CASE WHEN ${twoStepRequiredSql(USERS_TABLE)} OR EXISTS (SELECT 1 FROM ${TWO_STEP_TABLE} WHERE account_id = ?) THEN two_step_offer ELSE 1 END
         WHERE id = ?`,
        hash.algorithm,
        hash.n,
        hash.r,
        hash.p,
        hash.keyLength,
        hash.salt,
        hash.hash,
        ...(notice ?? []),
        link.accountId,
        link.accountId,
      );
      this.sql.exec(`UPDATE ${PASSWORD_RESETS_TABLE} SET used_at = ? WHERE link_id = ?`, decideAt, link.linkId);
      this.cancelForAccount(link.accountId, decideAt);
      this.signIn.endAllSessions(link.accountId, decideAt);
      this.signIn.clearEmailCount(emailKey);
      this.signIn.setMarkerFloor(link.accountId, decideAt);
      // Story 1.14 (spec 3; D-2, D-5, D-6): the use, in its step at its deciding time: the link's
      // holder acting (not known to be the account's owner), the account as the link row names it, the
      // issuer's name stored at issue, or that the link was emailed, and the network address. A refusal
      // above wrote nothing; an append that throws rolls the whole use back.
      const actor = { kind: "link_holder" } as const;
      this.activityLog.append(
        {
          kind: "password_reset",
          actor,
          subject: { id: link.accountId, name: link.name, email: link.email },
          networkAddress: parsed.address ?? UNKNOWN_ADDRESS,
          detail: link.issuerName === null ? { emailed: true } : { issuerName: link.issuerName },
        },
        decideAt,
      );
      this.endTokens({ accountId: link.accountId }, "reset_link", actor, decideAt);
      this.prune(decideAt);
      return {};
    });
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
