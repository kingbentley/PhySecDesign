import { z } from "zod";
import { USERS_READ_LIMIT, type UsersReadInvitation } from "../../shared/accounts";
import { viaText, type Actor } from "../../shared/actor";
import { inviteInput, type InvitationRole } from "../../shared/invitation";
import { normaliseEmail, personNameField } from "../../shared/setup";
import { newMarkerId } from "../auth/marker";
import { sha256Hex, TOKEN_HASH_PATTERN, toBase64Url } from "../auth/session";
import { UNKNOWN_ADDRESS } from "../api/clientAddress";
import { OperationRefusal } from "../objects/ObjectBase";
import { addressField, insertUser, passwordHashInput, SETTINGS_TABLE, USERS_TABLE } from "./setupStore";
import { gateField, type Gate } from "./gate";
import type { MembershipStore } from "./membershipStore";
import { PROJECTS_TABLE } from "./projectStore";
import { newLinkId } from "./resetLinkStore";
import { AddressRate } from "./tokenRates";
import type { SettingsStore } from "./settingsStore";
import { twoStepRequiredForInvitationSql } from "./twoStepRule";
import { cookiesField, sessionClientField, type AccountRole, type SignInStore } from "./signInStore";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import type { ActivityLog } from "./activityLog";

// Invitation storage in the installation object (story 1.4, spec 1). The table is created if
// absent under data format 1 (standing rule 8).
//
// - A row holds the secret's SHA-256 (64 hex digits), never the secret (CA-55, standing rule 14),
//   the invited email (unique: at most one invitation per email), the suggested name, the role,
//   the inviter's account id, the inviter's name at the time (`inviter_name`, never updated: a later
//   rename leaves it) and how they acted (`inviter_via`, null for a signed-in person; story 1.19
//   writes a token's JSON text there), the issue time and an indexed expiry, 7 days after the issue
//   (CA-09). The two inviter columns came with story 1.8 (D-8): before the first release a changed
//   table shape re-creates development and test installations (standing rule 8), so no conversion
//   is written.
// - Creating an invitation is decided by the access gate (story 1.8, D-2) for the routes it accepts,
//   in the same synchronous step as the write: the gate refuses `not_signed_in` (`access_changed`
//   for a session ended by deactivation, story 1.9's D-2) and `administrator_only` (D-6's rule, now
//   the gate's), and the inviter is the gate's actor (D-8),
//   never a body field. An email any account has is `invitation_email_taken`. Any earlier
//   row for the email, live or expired, is deleted before the new one is inserted, in the same
//   transaction (CA-10), so the earlier link stops working at once. The secret, 32 random bytes as
//   base64url, is made here and answered once.
// - The read takes the secret's hash and writes nothing; it answers the inviter's name as it was when
//   the invitation was sent (story 1.8's D-8, Kevin, 2026-12-01, superseding story 1.4's D-10, which
//   answered the current name), the installation's name, the email, the suggested name and the role.
// - Accepting takes the secret's hash, the person's name, the Worker's password hash and the
//   presented cookies. One synchronous transaction checks the invitation is live and its email
//   still free, inserts the account with the invitation's email and role, deletes the invitation
//   (D-3: nothing is kept after use), ends the presented session and stores the new one (D-4).
// - Story 1.9 (D-8, Kevin, 2026-12-02): deactivating an account marks every unused invitation it sent
//   cancelled (`cancelled_at`, the deciding time), in the deactivating step (`cancelSentBy`). The row,
//   its role and `inviter_name` are kept, so the record still shows who sent it; reactivation does not
//   revive it, and a new invitation for the same email replaces it as before. A demotion of an
//   administrator cancels them the same way, in the demoting step (Kevin, 2026-12-03, on story 1.9's
//   whole-story review, finding 1), and a later promotion revives none. The column came with
//   story 1.9: before the first release a changed table shape re-creates development and test
//   installations (standing rule 8), so no conversion is written.
// - Story 1.10 (D-2, D-4): `liveInvitations` lists the live invitations (not expired, not cancelled)
//   by email for the Users read, at most a given number, never with the secret's hash, each with the
//   number of its projects that still exist.
// - Story 1.10 (D-6, D-7, D-9): an invitation may name projects, each with Editor or Viewer, kept in
//   `invitation_projects` (one row per project, keyed by the secret's hash), created beside
//   `invitations` under data format 1 (standing rule 8; no conversion). Creating refuses, after the
//   gate and writing nothing: a deactivated account's email `invitation_account_deactivated`, an
//   active one's `invitation_email_taken` (both field `email`), then a project no row has
//   `project_not_found` (field `projects`). The rows are deleted with their invitation when it is
//   replaced, accepted or pruned, and kept with a cancelled one. Accepting adds, in its step after
//   inserting the account, one membership per row whose project still exists, version 1, at the
//   accepting time, recorded as added by the inviter by the name stored when the invitation was sent
//   (`inviter_id`, `inviter_name`, `inviter_via`; D-7, Kevin's, 2026-12-03). They are installation
//   records: a revision restore leaves them unchanged (D-21); no revision restore exists yet, and the
//   story that builds one tests that it leaves them unchanged.
// - Story 1.11 (D-8, D-9, D-10): each row has a public link id (`link_id`, unique, 16 random bytes as
//   base64url, never derived from the secret), set when it is created; the Users read answers it and
//   `cancelOne` cancels by it, marking only a live row cancelled (row and project rows kept), so an
//   invitation that replaced the one the page showed is never cancelled unseen. The column came with
//   story 1.11: a changed table shape re-creates every installation (standing rule 8), so no
//   conversion is written, and no invitation from before story 1.9's cancellation of a deactivated
//   or demoted sender's invitations can exist (D-9).
// - The read and the accept refuse in one order (D-8): an unknown hash (malformed ones never reach
//   the object; a used or replaced row is deleted, so it is unknown too) is `invitation_unusable`; a
//   row with `cancelled_at`, whether cancelled from Users or by its sender's deactivation or demotion,
//   is `invitation_cancelled`, even once expired, until it is pruned; an expired row
//   (`expires_at <= now`) is `invitation_unusable`.
// - Expired rows are deleted at most INVITATION_PRUNE_BATCH per call, by a successful create or
//   accept only; the read never prunes. A refused call writes nothing: its transaction is undone.
// - Story 1.14 (spec 3b; D-2, D-6, D-7): creating and cancelling one invitation each append their
//   activity entry in their step, after the checks and writes, the gate's actor acting through
//   Administration (`viaAdministration`): `invitation_issued` with the email, role, projects by name
//   and role, expiry and whether a live earlier invitation to the email (not cancelled, not expired)
//   was replaced (the whole-story review's #1, 2026-12-10); `invitation_cancelled`
//   with the email. A cancellation by the sender's deactivation or demotion is part of that change's
//   entry (D-2), not an entry of its own.
// - SCRUM-291: every look at an invitation, which both public routes begin with, is counted by network address in memory
//   (`AddressRate`, tokenRates.ts), so it still writes nothing. Over INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE it is
//   refused as sign-in's wait, before the invitation is looked for, so the refusal says nothing of it. The count is this
//   store's own, apart from reset links'. As there, an unknown address raises no count and meets no wait. Accepting's
//   write and "Email it" count nothing.
// - SCRUM-291: at most WAITING_INVITATIONS_LIMIT invitations wait (not expired, not cancelled) at once. Creating one
//   that would be over is refused `invitations_full`, after the refusals above, writing nothing. One that replaces the
//   live invitation for its email adds none.
//
// The Worker computes the secret's hash (`invitationSecretHash`) from the request body, so the
// object receives the secret only when it makes it.

export const INVITATIONS_TABLE = "invitations";
/** The projects an invitation adds on acceptance (story 1.10, D-6). */
export const INVITATION_PROJECTS_TABLE = "invitation_projects";
/** The most expired invitation rows one create or accept deletes. */
export const INVITATION_PRUNE_BATCH = 20;
/**
 * How often one address may ask about invitations in a minute (SCRUM-291). Opening the page asks once, and so does each
 * password sent, so 100 people of one office joining in the same minute, each trying twice, need 300. It does not protect
 * the secret, which no one can guess (32 random bytes); it bounds the work a stranger can cause.
 */
export const INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE = 300;
/**
 * The most invitations that wait to be accepted at once (SCRUM-291). The Users table and Unused links list 2,000
 * invitations at most, and one left out can be neither seen nor cancelled there, so with this cap every waiting one can
 * be. It is also as many people as Users can show, far above what a proof of concept invites within one invitation life.
 */
export const WAITING_INVITATIONS_LIMIT = USERS_READ_LIMIT;
const SECRET_BYTES = 32;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${INVITATIONS_TABLE} (
     secret_hash TEXT PRIMARY KEY,
     link_id TEXT NOT NULL UNIQUE,
     email TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('administrator', 'standard')),
     inviter_id TEXT NOT NULL,
     inviter_name TEXT NOT NULL,
     inviter_via TEXT,
     issued_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     cancelled_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS invitations_expires_at ON ${INVITATIONS_TABLE} (expires_at)`,
  `CREATE TABLE IF NOT EXISTS ${INVITATION_PROJECTS_TABLE} (
     invitation_hash TEXT NOT NULL,
     project_id TEXT NOT NULL,
     role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
     PRIMARY KEY (invitation_hash, project_id)
   )`,
];

/** The secret's hash as the Worker passes it: SHA-256, 64 lower-case hex digits. */
export const secretHashField = z.string().regex(TOKEN_HASH_PATTERN);

/** Creating an invitation: the route's input and the gate input the router built (story 1.8, D-2). */
export const createInvitationInput = inviteInput.omit({ accountId: true }).extend({ gate: gateField }).strict();
/** The read's input: the secret's hash and the request's network address key, by which it is counted (SCRUM-291). */
export const invitationInfoInput = z.object({ secretHash: secretHashField, address: addressField.optional() }).strict();
export const acceptInvitationInput = z
  .object({
    secretHash: secretHashField,
    name: personNameField,
    passwordHash: passwordHashInput,
    cookies: cookiesField,
    /** The new session's details (story 1.6, D-3): passed by the route from spec 4a; without them, none ("Unknown device"). */
    client: sessionClientField.optional(),
    /** The request's network address key for the acceptance's activity entry (story 1.14, spec 2b, D-5): `unknown` when omitted. */
    address: addressField.optional(),
  })
  .strict();

export type CreateInvitationInput = z.input<typeof createInvitationInput>;
export type AcceptInvitationInput = z.input<typeof acceptInvitationInput>;

/** What creating an invitation answers the Worker, which builds the link from it (D-1). */
export interface InvitationCreated {
  /** 43 base64url characters. Answered once; only its hash is kept. Never logged. */
  secret: string;
  /** UTC, ISO 8601: 7 days after the issue. */
  expiresAt: string;
  /** The installation's recorded public address (CA-57), never a request header. */
  publicAddress: string;
}

/** What the invitation read answers (story 1.8's D-8, superseding story 1.4's D-10). */
export interface InvitationInfo {
  /** The inviter's name when the invitation was sent. */
  inviterName: string;
  installationName: string;
  email: string;
  /** The name the administrator entered, for the page to prefill (D-7). */
  name: string;
  role: InvitationRole;
}

/** What accepting answers the Worker, which sets the two cookies from it (D-4). */
export interface InvitationAccepted {
  identifier: string;
  /** Goes only into the `Set-Cookie` line; never logged. */
  sessionToken: string;
  /** The marker for the new account, with a fresh marker id. */
  marker: string;
  account: { id: string; name: string; role: AccountRole };
  /** UTC, ISO 8601. */
  signedInAt: string;
}

/** The secret's SHA-256 as stored and as the Worker passes it: 64 lower-case hex digits. */
export function invitationSecretHash(secret: string): Promise<string> {
  return sha256Hex(secret);
}

/** A new secret: 32 random bytes, base64url without padding (43 characters). */
function newInvitationSecret(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
}

type InvitationRow = {
  email: string;
  name: string;
  role: string;
  inviter_id: string;
  inviter_name: string;
  inviter_via: string | null;
  expires_at: number;
};

/** What "Email it" makes its message from (story 1.17, spec 6; D-10): the stored invitation, never the request. */
export interface InvitationToEmail {
  email: string;
  name: string;
  /** The inviter's name when the invitation was sent (story 1.8's D-8). */
  inviterName: string;
  /** Milliseconds. */
  expiresAt: number;
}

export class InvitationStore {
  /** The looks at invitations in the last minute, by address, in memory (SCRUM-291). */
  private readonly looks = new AddressRate(INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE);

  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly signIn: SignInStore,
    private readonly gate: Gate,
    private readonly memberships: MembershipStore,
    private readonly activityLog: ActivityLog,
    /** The installation's settings (story 1.15, D-2): the invitation life, read at issue (D-6). */
    private readonly settingsStore: SettingsStore,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** Deletes expired invitations, at most INVITATION_PRUNE_BATCH, oldest expiry first, each with its project rows. */
  private prune(now: number): void {
    const expired = this.sql
      .exec<{ secret_hash: string }>(
        `SELECT secret_hash FROM ${INVITATIONS_TABLE} WHERE expires_at <= ? ORDER BY expires_at LIMIT ?`,
        now,
        INVITATION_PRUNE_BATCH,
      )
      .toArray();
    for (const { secret_hash } of expired) this.deleteInvitation(secret_hash);
  }

  /** Deletes one invitation and its project rows (story 1.10, D-6). */
  private deleteInvitation(secretHash: string): void {
    this.sql.exec(`DELETE FROM ${INVITATION_PROJECTS_TABLE} WHERE invitation_hash = ?`, secretHash);
    this.sql.exec(`DELETE FROM ${INVITATIONS_TABLE} WHERE secret_hash = ?`, secretHash);
  }

  private emailHasAccount(email: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${USERS_TABLE} WHERE email = ? LIMIT 1`, email).toArray().length > 0;
  }

  /** Whether an account holds the email, and whether it is active: null when none does. */
  private emailAccount(email: string): { active: boolean } | null {
    const row = this.sql.exec<{ active: number }>(`SELECT active FROM ${USERS_TABLE} WHERE email = ?`, email).toArray()[0];
    return row ? { active: row.active === 1 } : null;
  }

  private projectExists(projectId: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${PROJECTS_TABLE} WHERE id = ? LIMIT 1`, projectId).toArray().length > 0;
  }

  /** A project's name, for an issue's activity entry (story 1.14, spec 3b); the caller checked it exists in this step. */
  private projectName(projectId: string): string {
    const row = this.sql.exec<{ name: string }>(`SELECT name FROM ${PROJECTS_TABLE} WHERE id = ?`, projectId).toArray()[0];
    if (!row) throw new OperationRefusal("internal_error");
    return row.name;
  }

  /**
   * The live invitation for `secretHash` at `now`, or the refusal D-8's order gives: unknown (used and
   * replaced rows are deleted) `invitation_unusable`; cancelled `invitation_cancelled`, expired or
   * not; expired (`expires_at <= now`) `invitation_unusable`. Read-only.
   */
  private liveInvitation(secretHash: string, now: number): InvitationRow {
    const row = this.sql
      .exec<InvitationRow & { cancelled_at: number | null }>(
        `SELECT email, name, role, inviter_id, inviter_name, inviter_via, expires_at, cancelled_at FROM ${INVITATIONS_TABLE}
           WHERE secret_hash = ?`,
        secretHash,
      )
      .toArray()[0];
    if (!row) throw new OperationRefusal("invitation_unusable");
    if (row.cancelled_at !== null) throw new OperationRefusal("invitation_cancelled");
    if (row.expires_at <= now) throw new OperationRefusal("invitation_unusable");
    return {
      email: row.email,
      name: row.name,
      role: row.role,
      inviter_id: row.inviter_id,
      inviter_name: row.inviter_name,
      inviter_via: row.inviter_via,
      expires_at: row.expires_at,
    };
  }

  /**
   * The live invitation `secretHash` names at `now`, for "Email it" (story 1.17, spec 6; D-10): its email,
   * the name entered, the inviter's stored name and its expiry. Refuses as the read does, in D-8's order.
   * Read-only; synchronous, in the operation's deciding step.
   */
  invitationToEmail(secretHash: string, now: number): InvitationToEmail {
    const row = this.liveInvitation(secretHash, now);
    return { email: row.email, name: row.name, inviterName: row.inviter_name, expiresAt: row.expires_at };
  }

  private settings(): { installationName: string; publicAddress: string } | null {
    const row = this.sql
      .exec<{ installation_name: string; public_address: string }>(`SELECT installation_name, public_address FROM ${SETTINGS_TABLE} WHERE id = 1`)
      .toArray()[0];
    return row ? { installationName: row.installation_name, publicAddress: row.public_address } : null;
  }

  /**
   * Creates an invitation for the request the gate admits for `accepts` (an administrator), replacing
   * any earlier one for the email, and answers its secret once with the expiry and the public
   * address. The inviter recorded is the gate's actor, with its name at the time (D-8). Refuses,
   * writing nothing: the gate's refusals (the page binding's `account_changed` among them), then
   * `invitation_account_deactivated` or `invitation_email_taken` (field `email`), then
   * `project_not_found` (field `projects`, story 1.10's D-6, D-9), then `invitations_full`
   * (SCRUM-291). The earlier invitation for the email is deleted with its project rows, and one row
   * is written per named project.
   *
   * `decidingClock` is read once, after the cryptography, and the gate's decision and the write use
   * that reading (never earlier than `now`; story 1.6's D-15, pull request 14 review round 1). It
   * defaults to `now`; the installation object passes the real clock.
   */
  async createInvitation(
    input: z.output<typeof createInvitationInput>,
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<InvitationCreated> {
    // Cryptography that needs no storage first; the gate's only await is the cookie's hash.
    const caller = await this.gate.identify(input.gate);
    const secret = newInvitationSecret();
    const secretHash = await invitationSecretHash(secret);
    const email = normaliseEmail(input.email);

    // From here to the return there is no await: the gate's decision and the write are one step.
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const { actor } = this.gate.decide(caller, decideAt, accepts);
      // A deactivated account's email has its own refusal (D-9), decided before an active one's.
      const holder = this.emailAccount(email);
      if (holder && !holder.active) throw new OperationRefusal("invitation_account_deactivated", "email");
      if (holder) throw new OperationRefusal("invitation_email_taken", "email");
      const projects = input.projects ?? [];
      for (const project of projects) {
        if (!this.projectExists(project.projectId)) throw new OperationRefusal("project_not_found", "projects");
      }
      // SCRUM-291: the waiting invitations of other emails; this email's is replaced below, so it adds none.
      const { waiting } = this.sql
        .exec<{ waiting: number }>(
          `SELECT COUNT(*) AS waiting FROM ${INVITATIONS_TABLE} WHERE expires_at > ? AND cancelled_at IS NULL AND email <> ?`,
          decideAt,
          email,
        )
        .one();
      if (waiting >= WAITING_INVITATIONS_LIMIT) throw new OperationRefusal("invitations_full");
      const settings = this.settings();
      if (!settings) throw new Error("The installation has an account but no settings row.");
      // The invitation life stored now (story 1.15, D-6; `INVITATION_TTL_MS` is its default), kept as
      // this invitation's expiry: a later change leaves it as issued.
      const expiresAt = decideAt + this.settingsStore.invitationDays() * 86_400_000;
      const earlier = this.sql
        .exec<{ secret_hash: string; cancelled_at: number | null; expires_at: number }>(
          `SELECT secret_hash, cancelled_at, expires_at FROM ${INVITATIONS_TABLE} WHERE email = ?`,
          email,
        )
        .toArray();
      // Story 1.14's whole-story review, #1: only a live earlier invitation (not cancelled, not
      // expired at the deciding time) is one this replaces; every earlier row is deleted all the same.
      const replacedLive = earlier.some((row) => row.cancelled_at === null && row.expires_at > decideAt);
      for (const { secret_hash } of earlier) this.deleteInvitation(secret_hash);
      this.sql.exec(
        `INSERT INTO ${INVITATIONS_TABLE} (secret_hash, link_id, email, name, role, inviter_id, inviter_name, inviter_via, issued_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        secretHash,
        // Story 1.11 (D-10): the public link id, never derived from the secret.
        newLinkId(),
        email,
        input.name,
        input.role,
        actor.accountId,
        actor.name,
        viaText(actor.via),
        decideAt,
        expiresAt,
      );
      for (const project of projects) {
        this.sql.exec(
          `INSERT INTO ${INVITATION_PROJECTS_TABLE} (invitation_hash, project_id, role) VALUES (?, ?, ?)`,
          secretHash,
          project.projectId,
          project.role,
        );
      }
      // Story 1.14 (spec 3b; D-2, D-6, D-7): the issue, in this step at its deciding time, the gate's
      // actor acting through Administration: the email, the role, each project by its name now with
      // its role, in the order given, the expiry, and whether a live earlier invitation to the email
      // was replaced above (whole-story review #1). Never the secret, its hash or the link id.
      const invited = projects.map((project) => ({ name: this.projectName(project.projectId), role: project.role }));
      this.activityLog.append(
        {
          kind: "invitation_issued",
          actor: this.actingAccount(actor),
          detail: {
            email,
            role: input.role,
            projects: invited,
            expiresAt: new Date(expiresAt).toISOString(),
            replaced: replacedLive,
            viaAdministration: true,
          },
        },
        decideAt,
      );
      this.prune(decideAt);
      return { secret, expiresAt: new Date(expiresAt).toISOString(), publicAddress: settings.publicAddress };
    });
  }

  /**
   * Marks every unused invitation `inviterId` sent cancelled at `now` (story 1.9, D-8), keeping each
   * row with its role and sender's name; one already cancelled keeps its time. Synchronous: call it
   * inside the deactivating or demoting step's `transactionSync`. Answers how many of those it marked
   * were still live (not expired at `now`), for the step's activity entry (story 1.14, spec 3b, D-2):
   * marking an expired one cancels nothing anyone could use.
   */
  cancelSentBy(inviterId: string, now: number): number {
    return this.sql
      .exec<{ expires_at: number }>(
        `UPDATE ${INVITATIONS_TABLE} SET cancelled_at = ? WHERE inviter_id = ? AND cancelled_at IS NULL RETURNING expires_at`,
        now,
        inviterId,
      )
      .toArray()
      .filter((row) => row.expires_at > now).length;
  }

  /**
   * Cancels the live invitation `linkId` at `now` (story 1.11, D-10): marks it cancelled, keeping the
   * row and its project rows, so its link answers `invitation_cancelled`; answers when. Refuses
   * `link_gone`, writing nothing, for an invitation accepted, replaced (both deleted, so unknown),
   * already cancelled, expired (`expires_at <= now`) or unknown. Synchronous: call it in the
   * operation's deciding step, after the gate admitted it. Story 1.14 (spec 3b; D-2, D-6, D-7): the
   * cancellation appends `invitation_cancelled` with the invitation's email, `actor` (the gate's)
   * acting through Administration; a refusal writes none.
   */
  cancelOne(linkId: string, actor: Actor, now: number): { cancelledAt: string } {
    const cancelled = this.sql
      .exec<{ email: string }>(
        `UPDATE ${INVITATIONS_TABLE} SET cancelled_at = ? WHERE link_id = ? AND cancelled_at IS NULL AND expires_at > ? RETURNING email`,
        now,
        linkId,
        now,
      )
      .toArray();
    const email = cancelled[0]?.email;
    if (email === undefined) throw new OperationRefusal("link_gone");
    this.activityLog.append({ kind: "invitation_cancelled", actor: this.actingAccount(actor), detail: { email, viaAdministration: true } }, now);
    return { cancelledAt: new Date(now).toISOString() };
  }

  /** `actor`, the gate's, as an entry names it (D-6): with the name the gate read and its row's email. */
  private actingAccount(actor: Actor): { kind: "account"; id: string; name: string; email: string; via: Actor["via"] } {
    const row = this.sql.exec<{ email: string }>(`SELECT email FROM ${USERS_TABLE} WHERE id = ?`, actor.accountId).toArray()[0];
    // The gate admitted the actor in this step, and accounts are never deleted.
    if (!row) throw new OperationRefusal("internal_error");
    return { kind: "account", id: actor.accountId, name: actor.name, email: row.email, via: actor.via };
  }

  /**
   * The live invitations at `now` (story 1.10, D-2, D-4): not expired and not cancelled, by email,
   * at most `limit`, each with its link id (story 1.11, D-10), email, name, role, expiry, the inviter's name stored when it was
   * sent (story 1.8's D-8) and the number of projects it adds on acceptance (its rows whose project
   * still exists, as acceptance counts them; story 1.10's D-6), and whether two-step verification will
   * be required of the account it makes (story 1.16, D-3, D-13: the installation's setting, from the
   * rule's module, since an invitation has no flag of its own).
   * Never the secret's hash. Synchronous and read-only: the caller passes `limit + 1` to learn
   * whether more exist.
   */
  liveInvitations(now: number, limit: number): UsersReadInvitation[] {
    return this.sql
      .exec<{
        link_id: string;
        email: string;
        name: string;
        role: string;
        expires_at: number;
        inviter_name: string;
        project_count: number;
        two_step_required_effective: number;
      }>(
        `SELECT i.link_id AS link_id, i.email AS email, i.name AS name, i.role AS role, i.expires_at AS expires_at, i.inviter_name AS inviter_name,
                (SELECT COUNT(*) FROM ${INVITATION_PROJECTS_TABLE} ip
                   WHERE ip.invitation_hash = i.secret_hash
                     AND EXISTS (SELECT 1 FROM ${PROJECTS_TABLE} p WHERE p.id = ip.project_id)) AS project_count,
                ${twoStepRequiredForInvitationSql()} AS two_step_required_effective
           FROM ${INVITATIONS_TABLE} i
           WHERE i.expires_at > ? AND i.cancelled_at IS NULL ORDER BY i.email LIMIT ?`,
        now,
        limit,
      )
      .toArray()
      .map((row) => ({
        linkId: row.link_id,
        email: row.email,
        name: row.name,
        role: row.role as InvitationRole,
        expiresAt: new Date(row.expires_at).toISOString(),
        invitedBy: row.inviter_name,
        projectCount: row.project_count,
        twoStepRequiredEffective: row.two_step_required_effective === 1,
      }));
  }

  /**
   * Reads a live invitation by its secret's hash, writing nothing; refuses `invitation_unusable` or `invitation_cancelled`
   * (D-8's order). A look from a known `address` is counted first; one too many is refused `signin_wait`, with the wait
   * (SCRUM-291).
   */
  invitationInfo(secretHash: string, now: number, address: string = UNKNOWN_ADDRESS): InvitationInfo {
    const wait = address === UNKNOWN_ADDRESS ? null : this.looks.count(address, now);
    if (wait !== null) throw new OperationRefusal("signin_wait", undefined, wait);
    const row = this.liveInvitation(secretHash, now);
    const settings = this.settings();
    // An invitation is made only after set-up, so the settings row always exists.
    if (!settings) throw new Error("A live invitation has no settings row.");
    return {
      // The name stored when the invitation was sent (D-8), not the inviter's current one.
      inviterName: row.inviter_name,
      installationName: settings.installationName,
      email: row.email,
      name: row.name,
      role: row.role as InvitationRole,
    };
  }

  /**
   * Accepts a live invitation: creates the account with the invitation's email and role and the
   * given name and password hash, consumes the invitation, ends the presented session and starts a
   * new one, all in one synchronous transaction. After the account is inserted, it becomes a member
   * of each project the invitation names that still exists, recorded as the inviter's (story 1.10,
   * D-6, D-7), and the invitation's project rows are deleted with it. Refuses `invitation_unusable`,
   * `invitation_cancelled` (story 1.11, D-8) or `invitation_email_taken` (field `email`), writing nothing.
   * The same step writes the activity entry `invitation_accepted` (story 1.14, spec 2b), at `now`.
   */
  async acceptInvitation(input: z.output<typeof acceptInvitationInput>, now: number): Promise<InvitationAccepted> {
    const { tokenHash: presentedHash } = await this.signIn.presentedSession(input.cookies);
    const session = await this.signIn.prepareSession();
    const markerId = newMarkerId();

    // From here to the end of the write there is no await, so of two accepts at once only the
    // first finds the invitation.
    const account = this.storage.transactionSync(() => {
      const invitation = this.liveInvitation(input.secretHash, now);
      if (this.emailHasAccount(invitation.email)) throw new OperationRefusal("invitation_email_taken", "email");
      const role = invitation.role as AccountRole;
      const userId = insertUser(this.sql, { email: invitation.email, name: input.name, role, passwordHash: input.passwordHash }, now);
      // D-7 (Kevin's, 2026-12-03): the inviter, by the name stored when the invitation was sent.
      const projectsAdded = this.memberships.addFromInvitation(
        input.secretHash,
        userId,
        { accountId: invitation.inviter_id, name: invitation.inviter_name, via: invitation.inviter_via },
        now,
      );
      this.deleteInvitation(input.secretHash);
      this.signIn.writeSession(userId, presentedHash, session.tokenHash, now, input.client ?? null);
      // Story 1.14 (spec 2b; D-1, D-2, D-5, D-6): the acceptance, in its own step with its `now`: the
      // new account as actor, the role, the inviter's stored name, the memberships just added and the
      // network address. An append that throws leaves no account, membership or session.
      this.activityLog.append(
        {
          kind: "invitation_accepted",
          actor: { kind: "account", id: userId, name: input.name, email: invitation.email, via: null },
          networkAddress: input.address ?? UNKNOWN_ADDRESS,
          detail: { role, inviterName: invitation.inviter_name, projectsAdded },
        },
        now,
      );
      this.prune(now);
      return { id: userId, name: input.name, role };
    });

    return {
      identifier: session.identifier,
      sessionToken: session.sessionToken,
      marker: await this.signIn.sessionMarker(session, account.id, markerId, now),
      account,
      signedInAt: new Date(now).toISOString(),
    };
  }
}
