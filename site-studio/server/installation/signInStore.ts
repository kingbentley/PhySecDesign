import { z } from "zod";
import { createHash } from "node:crypto";
import { normaliseEmail } from "../../shared/setup";
import {
  ADDRESS_FREE_FAILURES,
  addressHeldUntil,
  addressWaitMs,
  emailClearsAt,
  emailWaitMs,
  markerClearsAt,
  markerWaitMs,
  secondsLeft,
  MARKER_MAX_AGE_MS,
  SESSION_MAX_AGE_MS,
  signInEmailField,
  signInRunField,
  SIGNIN_TICKET_TTL_MS,
} from "../../shared/signin";
import { normaliseCode, normaliseRecoveryCode, PENDING_SIGNIN_TTL_MS, RECOVERY_CODE_FIELD_MAX_LENGTH } from "../../shared/twoStep";
import { DEVICE_LABEL_MAX, DEVICE_LABEL_PATTERN } from "../auth/device";
import { HMAC_KEY_BYTES, hmacHex, importHmacKey, makeMarker, markerCookieName, newMarkerId, readMarker, type Marker } from "../auth/marker";
import { fromBase64, PASSWORD_HASH_ALGORITHM, toBase64, type PasswordHash } from "../auth/password";
import {
  isWellFormedToken,
  MAX_COOKIE_NAME,
  MAX_COOKIE_VALUE,
  MAX_PASSED_COOKIES,
  newSessionToken,
  pendingCookieName,
  randomHex,
  sessionCookieName,
  sessionTokenHash,
  sha256Hex,
  TOKEN_HASH_PATTERN,
} from "../auth/session";
import { hashTicket, newTicket } from "../auth/ticket";
import { matchingStep } from "../auth/totp";
import { canonicalAddress, sessionPlace, UNKNOWN_ADDRESS } from "../api/clientAddress";
import type { Actor } from "../../shared/actor";
import type { ActivityDetails, FailureReason } from "../../shared/activity";
import { OperationRefusal } from "../objects/ObjectBase";
import type { SettingsStore } from "./settingsStore";
import type { EmailStore } from "./emailStore";
// Type only: gate.ts imports values from this module, so a value import back would be a load-order cycle.
import type { Gate, GateInput } from "./gate";
import { deploymentKeyField } from "./keyGuard";
import { SETTINGS_TABLE, USERS_TABLE } from "./setupStore";
import { TWO_STEP_RULE_ACCOUNT_SQL, twoStepRequiredSql } from "./twoStepRule";
// The activity log (story 1.14, spec 1): this store records its entries through it (specs 2 to 3b).
import { writeWaitEntry, type ActivityLog } from "./activityLog";

// Sign-in storage in the installation object (story 1.3): sessions, the failure counts by email
// key, by known address and by marker, the one-time sign-in tickets, and the identity row holding
// the installation's identifier and the two HMAC keys. Tables are created if absent under data
// format 1 (standing rule 8). `users` and `settings` are read here, never changed.
//
// An attempt (CA-43, D-2 as amended, D-11):
// - The Worker asks `attempt` before checking any password. Cryptography that needs no storage
//   (the email key, the presented session's hash, the marker's signature) is done first; then one
//   synchronous step, with no await, reads the counts, refuses with a wait or raises every count,
//   and issues the ticket. Attempts sent at once are therefore counted one after another, so of 25
//   for one email, 5 get tickets and 20 the wait.
// - The email's count is keyed by HMAC-SHA-256 of the normalised email under a random key kept
//   here (A-13); an unknown email is counted exactly like a known one (CA-43).
// - A valid marker for the entered email's account skips the email's wait, not its count; it has
//   its own count with the email's rules, and while that count waits the marker is ignored.
// - A known address's failures are separate rows, so a success removes exactly its own attempt.
//   An unknown address raises no count and meets no wait (D-11).
// - The answer is the stored hash, or a stand-in signal for an unknown email or inactive account,
//   with the installation's identifier and the ticket, in the same shape either way.
//
// The ticket (A-1, E-22, D-5 amended) lasts 5 minutes; only its SHA-256 is stored, never the ticket
// (SCRUM-279, server/auth/ticket.ts). It records inside the object the account
// (or none, for the stand-in), the email key, the address failure row (or none), the marker
// identifier if a valid one was presented, the stored hash's identity (a digest of its salt and value)
// and the hash of the session the browser presented. Completion takes
// only the ticket and the outcome. Every fault (missing, reused, expired, stand-in, account changed
// or made inactive) is `signin_failed`, and only a correct completion writes a session.
//
// Sessions (D-4 as amended): the table holds the token's SHA-256, never the token, the sign-in time,
// the last use and the expiry, 30 days after sign-in. The session read writes nothing. Accepting an
// invitation (story 1.4, invitationStore.ts) starts a session through the same helpers as a
// completed sign-in.
//
// Story 1.6, spec 2a (D-1 store side, D-2, D-3, D-4 store side):
// - A session is live only while `now < expires_at` and `now < last_used_at + period`, in the one
//   condition `liveSessionAccount` uses, which the session read and every operation that finds an
//   account by its session go through. The period was `IDLE_LIMIT_MS` (24 hours); from story 1.15
//   (D-5) it is the stored session period, read from `SettingsStore.idleMinutes()` in the caller's
//   step (`IDLE_LIMIT_MS` is its default), and a lengthened period first ends, through
//   `endIdleSessions`, every session already ended under the old one, so none revives.
// - `recordUse` is the only writer of `last_used_at` after sign-in: for a live session it moves it
//   to the deciding time (never backward) and replaces the address and place of its details row,
//   both only for a use deciding at or after the stored last use, so the time and the place come
//   from the same use (pull request 14, review round 1); a session past either limit is never revived.
// - `session_details` holds each session's device label, canonical address and place, keyed by the
//   token's hash. `writeSession` writes it with every new session; every delete of a session goes
//   through `deleteSessions`, which deletes the details rows of the hashes it removed; `prune` also
//   sweeps a bounded number of details rows left without a session. No foreign key or trigger.
//
// Story 1.6, spec 2b (D-4 order, D-7 and D-8 store side, collision C1 as ruled):
// - `accountSessions` lists the presented account's live sessions, current first; it writes nothing.
// - `endOtherSessions` ends every other session of the account with its pending sign-ins and
//   tickets, and gives the current session a new token with its times kept (`rotateSession`). The
//   password change does the same, and so does a confirm that completes two-step set-up the account
//   owed (story 1.16, D-19), each in its own store's step, through `endOthersAndRotate`.
// - From story 1.8 (spec 5; D-2, D-9) both are decided by the access gate (attached with
//   `attachGate`) for the routes they accept, in the same synchronous step as their read or write:
//   the gate refuses `not_signed_in` (`access_changed` for a session ended by deactivation, story
//   1.9's D-2) and, for sign-out-others' page binding, `account_changed`.
//   `recordUse`, `sessionInfo` and `endSession` stay the session's own functions, not gated (D-7):
//   the router's counted use records a request the gate then refuses.
// - `session_rotations` keeps each replaced or rotated-away hash 60 seconds. The session read on
//   such a hash answers signed out without the clearing line; every other operation finds no
//   session under it, so it opens nothing. Rows go with the bounded prune.
// - Each tombstone also names its successor's hash (`new_hash`, one row per replacement), and a
//   sign-out presenting a tombstoned hash before its `until` ends every successor too, following up
//   to SUCCESSOR_CHAIN_LIMIT replacements: a deliberate sign-out leaves no live session for that
//   browser, whichever reply arrives last (Kevin's decision of 2026-11-28 on pull request 14's
//   review round 1, finding 1; D-5's C1 as amended). After the 60 seconds it reaches nothing.
// - The same sign-out deletes the sign-in tickets and pending second steps bound to every hash it
//   reached (forward, and back through the hashes the presented one replaced), and the pending
//   sign-in of the pending cookie it presents, so a sign-in in flight on that browser's cookie cannot complete after it (review round
//   2, finding 7; D-5's C1 as amended). An invitation acceptance is not covered (a known limit).
//   The pending cookie's sign-in goes even when no well-formed session cookie is presented (review round 3).
//
// Story 1.6, spec 3 (D-6): `marker_floors` holds, per account, the deciding time of the last step that
// ended its earlier markers: a password change, a reset link's use (story 1.11), an administrator
// recovery (story 1.13) or a confirm that turned two-step verification on (story 1.16, D-21). A marker
// counts only if its issue time (its expiry less MARKER_MAX_AGE_MS) is at or after its account's
// floor; the floor is compared in the deciding step of `attempt` (after its last await) and of the
// two-step store's `accountCheck`, never in `countingInputs`, which reads no storage. `secondStep` does
// not compare it: each step that raises the floor deletes the account's tickets and pending rows, or,
// for a confirm, takes the marker out of them (`dropMarkersUnderWay`).
//
// The second sign-in step (story 1.5, spec 3: D-3, D-4, D-6, D-13, D-15, CA-46, CA-47). For an
// active account with two-step verification on, a correct completion writes no session: in the
// step that consumes the ticket it writes a pending row carrying the ticket's bindings, keyed by the
// SHA-256 of a new 32-byte pending token, for 5 minutes, clears no count, and answers the token.
// `secondStep` then checks a code or a recovery code under the same counts and waits as a password
// (CA-15) and, when right, starts the session as a completed sign-in does. A sign-in attempt
// deletes the pending row of the pending cookie it presents, before its wait check (D-3). The
// two-step rows are reached through `TwoStepAccess`, which the two-step store implements and the
// installation object attaches, so this module imports nothing at run time from twoStepStore.ts.
//
// Leaving a second step (SCRUM-293, SCRUM-297): a password step given the page's run identifier writes, with
// its pending row, a `signin_runs` row holding the SHA-256 of the run and of the pending token; the completing
// second step adds the session's hash. `leaveSignIn` ends what that run made and nothing else. A run sent again
// replaces its row, so it reaches only its newest pending sign-in.
//
// A second step that never comes (SCRUM-345): a pending row that goes without a session, however it goes
// (expired, replaced, discarded, the account changed or signed out, a wait), is one failure
// `second_step_not_completed`, written through `endPending`, the one delete of pending rows but the completing
// second step's `forgetPending`. The password step's address is kept in `signin_pending_addresses`. Expiry is
// recorded by the object's alarm (pendingSignInJob.ts) or by the prune, whichever comes first.
//
// The activity log (story 1.14, spec 2; D-2 to D-6): each sign-in event is written through
// `activityLog.ts` in the step that decides it, with that step's deciding clock (D-1):
// - `attempt`: in its `transactionSync`, after counting, an email matching no account is a failure
//   `unknown_address` naming no account, and a deactivated account's email a failure `deactivated`
//   naming it; the entered email, its key and its hash are never passed to the log (CA-32). A wait
//   (`signin_wait`, thrown by `countAttempt`) rolls that step back, so `attempt` catches exactly that
//   refusal, writes the failure `wait` in a `transactionSync` of its own, and throws it again (D-3).
// - `complete`: a wrong outcome on an active, unchanged account whose ticket was live is a failure
//   `wrong_password`, written in a `transactionSync` before `signin_failed` is thrown; an expired or
//   stand-in ticket and an account changed between the calls write nothing (limit 1). A written
//   session is `signed_in` (method password) with the request's network address, in the session's
//   step; a pending row (two-step) writes nothing yet, and one failure if it never completes (SCRUM-345).
// - `secondStep`: in its step, a wait found first is `wait`; a wrong code `wrong_code` and a wrong
//   recovery code `wrong_recovery_code`, also when that failure starts a wait; a success `signed_in`
//   with method code or recovery code and the network address.
// - `endSession` writes `signed_out` only when it ended a live session; `endOtherSessions` writes
//   `signed_out_elsewhere` whether or not another session was live. (The two-step store's confirm
//   of owed set-up writes it only when it ended a live session; story 1.16, D-19.)
// - While set-up is open (no account exists) nothing here writes an entry (D-2).
// The network address is the counting key (`clientAddressKey`), `unknown` when absent (D-5).
//
// Pruning (A-14, E-17): every row kind has an indexed expiry or clearing time, and expired rows are
// deleted at most PRUNE_BATCH per table per call, during attempts, completions and second steps only
// (expired pending rows also by the alarm, SCRUM-345).
// Sessions are pruned twice, by expiry and by idle time (story 1.6, D-2), each bounded.

export const SESSIONS_TABLE = "sessions";
export const EMAIL_FAILURES_TABLE = "signin_email_failures";
export const ADDRESS_FAILURES_TABLE = "signin_address_failures";
export const MARKER_FAILURES_TABLE = "signin_marker_failures";
export const TICKETS_TABLE = "signin_tickets";
export const IDENTITY_TABLE = "signin_identity";
/** Pending sign-ins between a correct password and the second step (story 1.5, CA-46). */
export const PENDING_TABLE = "signin_pending";
/** Each session's device label, address and place (story 1.6, D-3), keyed by the token's hash. */
export const SESSION_DETAILS_TABLE = "session_details";
/** The hash of each replaced or rotated-away session, kept 60 seconds (story 1.6, collision C1). */
export const SESSION_ROTATIONS_TABLE = "session_rotations";
/** Each account's marker floor: the deciding time of the last step that ended its earlier markers (story 1.6, D-6; see `setMarkerFloor`). */
export const MARKER_FLOORS_TABLE = "marker_floors";
/**
 * The hash of each session, and live tombstone, that a deactivation ended (story 1.9, D-1), kept until
 * that cookie would have stopped working anyway, so the access gate answers it `access_changed`.
 */
export const SESSIONS_DEACTIVATED_TABLE = "sessions_deactivated";
/** What each password step's run made (SCRUM-293): hashes only, of the run, the pending token and the session. */
export const SIGNIN_RUNS_TABLE = "signin_runs";
/** The password step's network address key of each pending sign-in (SCRUM-345), by the pending token's hash. */
export const PENDING_ADDRESSES_TABLE = "signin_pending_addresses";
/** How long a run is kept after its password step, and again after its second step completes. */
export const SIGNIN_RUN_TTL_MS = 60 * 60_000;
export const SIGNIN_TABLES = [
  SESSIONS_TABLE,
  EMAIL_FAILURES_TABLE,
  ADDRESS_FAILURES_TABLE,
  MARKER_FAILURES_TABLE,
  TICKETS_TABLE,
  IDENTITY_TABLE,
  PENDING_TABLE,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATIONS_TABLE,
  MARKER_FLOORS_TABLE,
  SESSIONS_DEACTIVATED_TABLE,
  SIGNIN_RUNS_TABLE,
  PENDING_ADDRESSES_TABLE,
] as const;

/** How long a replaced or rotated-away session's hash is kept in `session_rotations` (C1 as ruled). */
export const SESSION_ROTATION_TTL_MS = 60_000;
/** The most replacements a sign-out follows from the presented hash to end its successors (finding 1). */
export const SUCCESSOR_CHAIN_LIMIT = 4;

/** The most expired rows deleted from one table by one attempt or completion. */
export const PRUNE_BATCH = 20;
const IDENTIFIER_BYTES = 16;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${IDENTITY_TABLE} (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     installation_id TEXT NOT NULL,
     marker_key TEXT NOT NULL,
     email_key TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS ${SESSIONS_TABLE} (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     signed_in_at INTEGER NOT NULL,
     last_used_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     -- Names the session in a project's change log (story 2.1): random, never made from the token, kept when the
     -- session's token is rotated, and in no reply.
     ref TEXT NOT NULL DEFAULT (lower(hex(randomblob(16))))
   )`,
  `CREATE INDEX IF NOT EXISTS sessions_expires_at ON ${SESSIONS_TABLE} (expires_at)`,
  // For the idle prune (story 1.6, D-2).
  `CREATE INDEX IF NOT EXISTS sessions_last_used_at ON ${SESSIONS_TABLE} (last_used_at)`,
  // For an account's session list and ending its other sessions (story 1.6, D-4, D-7); an index,
  // not a column, so `sessions` keeps its shape.
  `CREATE INDEX IF NOT EXISTS sessions_user_id ON ${SESSIONS_TABLE} (user_id)`,
  // Story 1.6, collision C1 as ruled: the tombstone of a replaced or rotated-away session. It holds
  // the old token's hash, the time it stops being answered without the clearing line, and the hash
  // of the session that replaced it, never a token: one row per replacement, so a hash replaced
  // twice within the 60 seconds (a rotation and another tab's sign-in) names both successors. The
  // table is new in this story, and story 1.6's one deployment (spec 9) was deleted, so no
  // installation holds an earlier shape. It grants nothing; only
  // a sign-out uses `new_hash`, to end the successors (finding 1 and its review).
  `CREATE TABLE IF NOT EXISTS ${SESSION_ROTATIONS_TABLE} (
     old_hash TEXT NOT NULL,
     until INTEGER NOT NULL,
     new_hash TEXT NOT NULL,
     PRIMARY KEY (old_hash, new_hash)
   )`,
  `CREATE INDEX IF NOT EXISTS session_rotations_until ON ${SESSION_ROTATIONS_TABLE} (until)`,
  // For the sign-out's walk back from a successor (review round 2, finding 7's review).
  `CREATE INDEX IF NOT EXISTS session_rotations_new_hash ON ${SESSION_ROTATIONS_TABLE} (new_hash)`,
  // Story 1.9, D-1: the hash of each session and live tombstone a deactivation ended, never a token,
  // with the account and the time that cookie would have stopped working anyway (at most the
  // session period at deactivation after the session's last use; 24 hours by default, story 1.15,
  // D-5). A new table, created if absent under data format 1 (standing
  // rule 8); it grants nothing. Rows go with the bounded prune, and reactivation deletes the account's.
  `CREATE TABLE IF NOT EXISTS ${SESSIONS_DEACTIVATED_TABLE} (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     until INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS sessions_deactivated_until ON ${SESSIONS_DEACTIVATED_TABLE} (until)`,
  `CREATE INDEX IF NOT EXISTS sessions_deactivated_user_id ON ${SESSIONS_DEACTIVATED_TABLE} (user_id)`,
  // Story 1.6, D-6: one row per account whose earlier markers were ended (`setMarkerFloor`), never pruned.
  `CREATE TABLE IF NOT EXISTS ${MARKER_FLOORS_TABLE} (
     account_id TEXT PRIMARY KEY,
     not_before INTEGER NOT NULL
   )`,
  // Story 1.6, D-3: a new table, so existing installations get it too (standing rule 8); `sessions`
  // keeps its shape. `address` is canonical (at most 45 characters), `city` at most 80, `country`
  // two letters; each may be null.
  `CREATE TABLE IF NOT EXISTS ${SESSION_DETAILS_TABLE} (
     token_hash TEXT PRIMARY KEY,
     device TEXT,
     address TEXT,
     city TEXT,
     country TEXT
   )`,
  `CREATE TABLE IF NOT EXISTS ${EMAIL_FAILURES_TABLE} (
     email_key TEXT PRIMARY KEY,
     failures INTEGER NOT NULL,
     last_failure_at INTEGER NOT NULL,
     clears_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_email_failures_clears_at ON ${EMAIL_FAILURES_TABLE} (clears_at)`,
  `CREATE TABLE IF NOT EXISTS ${MARKER_FAILURES_TABLE} (
     marker_id TEXT PRIMARY KEY,
     failures INTEGER NOT NULL,
     last_failure_at INTEGER NOT NULL,
     clears_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_marker_failures_clears_at ON ${MARKER_FAILURES_TABLE} (clears_at)`,
  `CREATE TABLE IF NOT EXISTS ${ADDRESS_FAILURES_TABLE} (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     address TEXT NOT NULL,
     at INTEGER NOT NULL,
     clears_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_address_failures_address ON ${ADDRESS_FAILURES_TABLE} (address, clears_at)`,
  `CREATE INDEX IF NOT EXISTS signin_address_failures_clears_at ON ${ADDRESS_FAILURES_TABLE} (clears_at)`,
  `CREATE TABLE IF NOT EXISTS ${TICKETS_TABLE} (
     ticket TEXT PRIMARY KEY,
     user_id TEXT,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT,
     presented_session_hash TEXT,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_tickets_expires_at ON ${TICKETS_TABLE} (expires_at)`,
  // For the sign-out's cancelling of the sign-ins in flight on its cookies (review round 2, finding 7).
  `CREATE INDEX IF NOT EXISTS signin_tickets_presented_session_hash ON ${TICKETS_TABLE} (presented_session_hash)`,
  `CREATE TABLE IF NOT EXISTS ${PENDING_TABLE} (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     email_key TEXT NOT NULL,
     address_failure_id INTEGER,
     marker_id TEXT,
     hash_identity TEXT NOT NULL,
     presented_session_hash TEXT,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_pending_expires_at ON ${PENDING_TABLE} (expires_at)`,
  `CREATE INDEX IF NOT EXISTS signin_pending_presented_session_hash ON ${PENDING_TABLE} (presented_session_hash)`,
  // SCRUM-293: a new table, created if absent under data format 1 (standing rule 8); it grants nothing.
  `CREATE TABLE IF NOT EXISTS ${SIGNIN_RUNS_TABLE} (
     run_hash TEXT PRIMARY KEY,
     pending_hash TEXT NOT NULL,
     session_hash TEXT,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_runs_pending_hash ON ${SIGNIN_RUNS_TABLE} (pending_hash)`,
  `CREATE INDEX IF NOT EXISTS signin_runs_expires_at ON ${SIGNIN_RUNS_TABLE} (expires_at)`,
  // SCRUM-345: a new table beside `signin_pending`, not a column of it (standing rule 8); `expires_at` for
  // the prune of a row whose pending row a build without this table removed.
  `CREATE TABLE IF NOT EXISTS ${PENDING_ADDRESSES_TABLE} (
     token_hash TEXT PRIMARY KEY,
     address TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS signin_pending_addresses_expires_at ON ${PENDING_ADDRESSES_TABLE} (expires_at)`,
];

const addressField = z.string().min(1).max(100);
/** The session and marker cookies the Worker passes on, bounded in number and size. */
export const cookiesField = z
  .record(z.string().min(1).max(MAX_COOKIE_NAME), z.string().max(MAX_COOKIE_VALUE))
  .refine((cookies) => Object.keys(cookies).length <= MAX_PASSED_COOKIES);

/** What a session's details row holds (story 1.6, D-3, D-4); each may be null. */
export interface SessionDetails {
  /** A label from `deviceLabel`, never the raw `User-Agent`. */
  device: string | null;
  /** Canonical (`canonicalAddress`). */
  address: string | null;
  city: string | null;
  country: string | null;
}

// The address and place as the Worker passes them: any text, made canonical here (D-4), so a
// value that is not an address is stored as none and a place that breaks the rule as none. Text
// too long to be an address (over 100 characters) or a city (over 320, four times the 80-character
// rule) is treated as none before it is parsed, never refused: a request's own header must not stop
// a sign-in (review round 1).
const longerThan = (max: number) => z.string().nullable().transform((text) => (text !== null && text.length <= max ? text : null));
const clientPlaceFields = {
  address: longerThan(100),
  city: longerThan(4 * 80),
  country: longerThan(2),
};

/**
 * The client of a request that writes a session (story 1.6, D-3, D-4): the device label, which must
 * be one `deviceLabel` answers (so the raw header is refused, never stored), and the address and
 * place, made canonical. Optional in each session writer's input: the routes pass it from story 1.6
 * spec 4a, and a session written without it has no details, shown as "Unknown device".
 */
export const sessionClientField = z
  .object({ device: z.string().max(DEVICE_LABEL_MAX).regex(DEVICE_LABEL_PATTERN).nullable(), ...clientPlaceFields })
  .strict()
  .transform((client): SessionDetails => ({ device: client.device, address: canonicalAddress(client.address), ...sessionPlace(client.city, client.country) }));

/** The client of a counted use: the address and place only; a use never sets the device (D-3). */
export const useClientField = z
  .object(clientPlaceFields)
  .strict()
  .transform((client): Omit<SessionDetails, "device"> => ({ address: canonicalAddress(client.address), ...sessionPlace(client.city, client.country) }));

/** A counted use as the Worker passes it (story 1.6, D-1): the request's cookies and client. */
export const recordUseInput = z.object({ cookies: cookiesField, client: useClientField }).strict();
export type RecordUseInput = z.output<typeof recordUseInput>;

/** An account's identifier as a page sends it (story 1.6, D-8); compared, never looked up by itself. */
export const accountIdField = z.string().min(1).max(100);
// The session list's and sign-out-others' operation inputs (`{ gate }`) are in Installation.ts
// (story 1.8, spec 5): `gateField` is gate.ts's, which this module cannot import as a value.

export const signInAttemptInput = z.object({ email: signInEmailField, address: addressField, cookies: cookiesField }).strict();
/**
 * A completion as the Worker passes it: the ticket, the outcome, the new session's details and, from
 * story 1.14 (spec 2, D-5), the request's network address key for its activity entry (`unknown`
 * when omitted).
 */
export const completeSignInInput = z
  .object({
    ticket: z.string().regex(/^[0-9a-f]{64}$/),
    outcome: z.enum(["success", "failure"]),
    client: sessionClientField.optional(),
    address: addressField.optional(),
    run: signInRunField.optional(),
  })
  .strict();
/** The discard of a presented pending sign-in; with `onlyUnusable`, only of one the second step would refuse. */
export const discardPendingInput = z.object({ cookies: cookiesField, onlyUnusable: z.boolean().optional() }).strict();
export const cookiesInput = z.object({ cookies: cookiesField }).strict();
/** A sign-out by its cookies, or leaving a second step (SCRUM-293) by the run the page named at the password step. */
export const endSessionInput = z.union([cookiesInput, z.object({ run: signInRunField }).strict()]);
/**
 * The second step as the Worker passes it (story 1.5): the request's cookies and address, the
 * method, the code as sent (the route's schema has refused a malformed one; here a value that does
 * not normalise counts as wrong), the Worker's deployment key (D-22) and, from story 1.6, the
 * client whose details the new session records.
 */
export const secondStepOperationInput = z
  .object({
    cookies: cookiesField,
    address: addressField,
    method: z.enum(["code", "recovery"]),
    code: z.string().max(RECOVERY_CODE_FIELD_MAX_LENGTH),
    deploymentKey: deploymentKeyField,
    /** The new session's details (story 1.6, D-3): passed by the route from spec 4a; without them, none ("Unknown device"). */
    client: sessionClientField.optional(),
    /** The page's name for its password step (SCRUM-293), when it sends one. */
    run: signInRunField.optional(),
  })
  .strict();

export type SignInAttemptInput = z.input<typeof signInAttemptInput>;
export type SecondStepOperationInput = z.output<typeof secondStepOperationInput>;

/**
 * What a counted attempt answers the Worker: the stored hash to check against, or `null` with
 * `standIn: true` for an unknown email or an inactive account, the identifier and the ticket. The
 * ticket and the hash stay inside the Worker's handling of that request.
 */
export interface SignInAttemptCounted {
  identifier: string;
  ticket: string;
  standIn: boolean;
  passwordHash: PasswordHash | null;
}

/**
 * What a correct completion, or a correct second step, answers the Worker, which sets the two
 * cookies from it (story 1.5 adds `kind`, telling it from a `SignInPending`).
 */
export interface SignInCompleted {
  kind: "signedIn";
  identifier: string;
  sessionToken: string;
  marker: string;
  account: { id: string; name: string };
  /** UTC, ISO 8601. */
  signedInAt: string;
  /**
   * Story 1.11 (D-6): who reset the password with a reset link (the issuer's name at issue) and when
   * it was used (UTC, ISO 8601), answered once by the completion that follows the use; absent when none.
   */
  passwordReset?: { by: string; at: string };
  /** Story 1.11 (D-14): present, and true, once, when the account is to be offered two-step set-up. */
  offerTwoStep?: true;
}

/** What a completion reads and clears from the account's row (story 1.11, D-6, D-14). */
export interface SignInNotices {
  passwordReset?: { by: string; at: string };
  offerTwoStep?: true;
}

/**
 * What a correct completion answers for an account with two-step verification on (story 1.5): no
 * session, only the pending token, which goes into its own cookie (D-2) and is never logged.
 */
export interface SignInPending {
  kind: "pending";
  identifier: string;
  pendingToken: string;
}

export type SignInCompletion = SignInCompleted | SignInPending;

/**
 * What the sign-in store needs of the two-step rows (story 1.5), implemented by the two-step store
 * and attached by the installation object, so this module imports nothing at run time from
 * twoStepStore.ts (which imports from here).
 */
export interface TwoStepAccess {
  /** Synchronous: the account's `two_step` row (its ciphertext and last accepted step), or null when off. */
  secretRow(accountId: string): { secretCiphertext: string; lastStep: number } | null;
  /**
   * Decrypts a `two_step` ciphertext under the key guard with associated data `two-step:<account id>`.
   * Refuses `deployment_key_missing` or `deployment_key_mismatch`; answers null when the value is refused.
   */
  decryptSecret(deploymentKey: string | null | undefined, ciphertext: string, accountId: string): Promise<Uint8Array | null>;
  /** Synchronous: sets the account's last accepted step (D-6). */
  setLastStep(accountId: string, step: number): void;
  /** Synchronous: deletes the account's recovery code with this hash; true when one was deleted. */
  useRecoveryCode(accountId: string, codeHash: string): boolean;
  /**
   * Synchronous: deletes the account's unused account-check tickets and password-change tickets
   * (story 1.6, D-7; spec 3).
   */
  deleteAccountChecks(accountId: string): void;
  /** Synchronous: deletes the account's unconfirmed two-step set-up, if any (story 1.9, D-1). */
  deleteSetups(accountId: string): void;
}

/** An installation role (story 1.2's `users.role`). */
export type AccountRole = "administrator" | "standard";

/** A new session's token and hash, made before the synchronous write that stores it. */
export interface PreparedSession {
  identifier: string;
  markerKey: CryptoKey;
  /** Goes only into the `Set-Cookie` line; never logged. */
  sessionToken: string;
  tokenHash: string;
}

/** The account a live session belongs to. */
export interface LiveSessionAccount {
  id: string;
  name: string;
  role: AccountRole;
  /** Milliseconds since the epoch. */
  signedInAt: number;
}

export type SessionInfo =
  | {
      identifier: string;
      signedIn: true;
      account: { id: string; name: string };
      /** The account's installation role (story 1.4, D-5). */
      role: AccountRole;
      /** UTC, ISO 8601. */
      signedInAt: string;
      installationName: string | null;
      /**
       * Story 1.11 (D-16): an administrator requires two-step verification for the account and it has
       * none, so the gate refuses every gated route but set-up's. The read itself refuses nothing.
       */
      twoStepSetupRequired: boolean;
    }
  | {
      identifier: string;
      signedIn: false;
      installationName: string | null;
      /** Story 1.17 (spec 5, D-11): whether email is working, so a password reset can be sent by email. */
      passwordResetByEmail: boolean;
      /** True when this installation's session cookie was presented but names no live session. */
      clearSession: boolean;
    };

export interface SessionEnded {
  identifier: string;
  ended: boolean;
}

/** One live session of the account, as the list shows it (story 1.6, D-4, D-8): no hash or token. */
export interface AccountSession {
  /** The session the request presented. */
  current: boolean;
  /** The label `deviceLabel` made from the browser's `User-Agent`, or null when none was recorded (the page shows "Unknown device"). */
  device: string | null;
  /** UTC, ISO 8601. */
  lastUsedAt: string;
  address: string | null;
  city: string | null;
  country: string | null;
}

/** The presented session's account and its live sessions, current first (story 1.6, D-4). */
export interface AccountSessionsListed {
  identifier: string;
  accountId: string;
  sessions: AccountSession[];
}

/** What "Sign out everywhere else" answers the Worker (story 1.6, D-7). */
export interface OtherSessionsEnded {
  /** The other sessions that were live at the deciding time; dead rows are deleted but not counted. */
  sessionsEnded: number;
  identifier: string;
  /** The current session's new token: goes only into the `Set-Cookie` line; never logged. */
  sessionToken: string;
}

/** Rows read and written by the store's last attempt or completion, for the bounded-work test. */
export interface StoreWork {
  rowsRead: number;
  rowsWritten: number;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  active: number;
  password_algorithm: string;
  password_n: number;
  password_r: number;
  password_p: number;
  password_key_length: number;
  password_salt: string;
  password_hash: string;
}

interface CountRow {
  failures: number;
  last_failure_at: number;
  clears_at: number;
}

interface TicketRow {
  user_id: string | null;
  email_key: string;
  address_failure_id: number | null;
  marker_id: string | null;
  hash_identity: string | null;
  presented_session_hash: string | null;
}

interface PendingRow {
  user_id: string;
  email_key: string;
  address_failure_id: number | null;
  marker_id: string | null;
  hash_identity: string;
  presented_session_hash: string | null;
}

/** The counts that decide an attempt's wait, read in its synchronous step. */
interface CountState {
  emailRow: CountRow | null;
  markerRow: CountRow | null;
  /** The marker counted with the attempt: null when none was given or its own count waits. */
  usableMarker: string | null;
  known: boolean;
  address: { n: number; last: number | null };
  /** Whole seconds to wait; 0 when none applies. */
  wait: number;
}

/** A second step's refusal, decided in its synchronous step and raised after that step commits. */
type SecondStepRefusal =
  | { code: "second_step_expired"; otherRun?: true }
  | { code: "second_step_code_wrong" | "second_step_recovery_code_wrong" }
  | { code: "signin_wait"; seconds: number };

/**
 * The identity of a stored hash, kept in a short-lived record: the SHA-256, in hex, of its salt and its
 * value together (E-22), so that the record holds neither. Synchronous: every comparer, and every
 * writer but the pending sign-in's, calls it on the account row read in its own step, with no await
 * between, so the digest is of the hash that step read. The pending sign-in row copies the ticket's
 * `hash_identity`, just compared with such a digest in the same step.
 */
export function hashIdentity(user: { password_salt: string; password_hash: string }): string {
  return createHash("sha256").update(`${user.password_salt}.${user.password_hash}`).digest("hex");
}

interface Keys {
  identifier: string;
  marker: CryptoKey;
  email: CryptoKey;
}

/**
 * The one live-session condition on a `sessions` row (story 1.6, D-2): before 30 days after its
 * sign-in and before the session period after its last use, at `now`. `liveSessionAccount`, the
 * session list and the count of sessions ended all use it (review round 1), with
 * `liveSessionBindings(now, idleMs)`; so does the access gate's own session read (story 1.8, D-2;
 * server/installation/gate.ts).
 */
export function liveSessionCondition(alias: string): string {
  return `${alias}.expires_at > ? AND ${alias}.last_used_at > ?`;
}

/**
 * The bindings of `liveSessionCondition` at `now` for a session period of `idleMs` (story 1.15, D-5).
 * The period is required, with no default, so no live-session check can stay on the constant by
 * omission: every caller passes the stored period, read through `SignInStore.idleLimitMs()` (which
 * reads `SettingsStore.idleMinutes()`) in its own deciding step, the gate's included.
 */
export function liveSessionBindings(now: number, idleMs: number): [number, number] {
  return [now, now - idleMs];
}

export class SignInStore {
  private keys: Promise<Keys> | null = null;
  /**
   * Where the orphan sweep of `session_details` goes on (story 1.6, D-3): the last rowid it looked
   * at. Each prune looks at the next PRUNE_BATCH rows after it and starts again from the beginning
   * after a short window, so its reads stay bounded however many sessions are stored. Kept in
   * memory only: after a restart the sweep starts again from the beginning.
   */
  private orphanSweepAfter = 0;
  private work: StoreWork = { rowsRead: 0, rowsWritten: 0 };
  /** The two-step rows, attached by the installation object after both stores exist (story 1.5). */
  private twoStep: TwoStepAccess | null = null;
  /** The access gate (story 1.8, D-2), attached by the installation object after it is built. */
  private gate: Gate | null = null;

  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly activityLog: ActivityLog,
    /** The installation's settings (story 1.15, D-2), for the session period (D-5). */
    private readonly settings: SettingsStore,
    /** The Email group (story 1.17, spec 5; D-11): whether a signed-out visitor can ask for a reset by email. */
    private readonly email: EmailStore,
  ) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
    // The identifier and the keys are made once, when the object is first created, and never
    // change: not on restart, not when the recorded public address changes (D-1, V-11).
    storage.sql.exec(
      `INSERT OR IGNORE INTO ${IDENTITY_TABLE} (id, installation_id, marker_key, email_key) VALUES (1, ?, ?, ?)`,
      randomHex(IDENTIFIER_BYTES),
      toBase64(crypto.getRandomValues(new Uint8Array(HMAC_KEY_BYTES))),
      toBase64(crypto.getRandomValues(new Uint8Array(HMAC_KEY_BYTES))),
    );
  }

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** Attaches the two-step rows (story 1.5). Until attached, no account has two-step verification on. */
  attachTwoStep(access: TwoStepAccess): void {
    this.twoStep = access;
  }

  /**
   * The access gate (story 1.8, D-2), built after this store from its session cookie hash; the
   * session list and sign-out-others decide through it. Set once, by the installation object.
   */
  attachGate(gate: Gate): void {
    this.gate = gate;
  }

  private decidingGate(): Gate {
    if (!this.gate) throw new Error("The sign-in store has no access gate attached.");
    return this.gate;
  }

  /** Runs one statement, adding its rows read and written to the current operation's work. */
  private exec<T extends Record<string, SqlStorageValue>>(query: string, ...bindings: unknown[]): T[] {
    const cursor = this.sql.exec<T>(query, ...bindings);
    const rows = cursor.toArray();
    this.work.rowsRead += cursor.rowsRead;
    this.work.rowsWritten += cursor.rowsWritten;
    return rows;
  }

  /**
   * The session period in milliseconds (story 1.15, D-5): the stored setting, read now, so a caller
   * reads it in its own deciding step, after its last await. No value is kept between requests.
   */
  idleLimitMs(): number {
    return this.settings.idleMinutes() * 60_000;
  }

  /**
   * Ends every session last used at or before `cutoff`, with its details (`deleteSessions`, as the
   * prune's own deletion does), for a lengthened session period (story 1.15, D-5): the Sign-in save's
   * step calls it with its deciding time less the old period, so exactly the sessions the old period
   * already counted as ended are deleted and none revives under the new one. Not batched (limit 17).
   * Synchronous: call it inside the saving step. Answers how many sessions were deleted.
   */
  endIdleSessions(cutoff: number): number {
    return this.deleteSessions("last_used_at <= ?", cutoff).length;
  }

  /** The installation's identifier, in every cookie name (D-1). */
  identifier(): string {
    return this.sql.exec<{ installation_id: string }>(`SELECT installation_id FROM ${IDENTITY_TABLE} WHERE id = 1`).one().installation_id;
  }

  private loadKeys(): Promise<Keys> {
    this.keys ??= (async () => {
      const row = this.sql
        .exec<{ installation_id: string; marker_key: string; email_key: string }>(
          `SELECT installation_id, marker_key, email_key FROM ${IDENTITY_TABLE} WHERE id = 1`,
        )
        .one();
      const [marker, email] = await Promise.all([importHmacKey(fromBase64(row.marker_key)), importHmacKey(fromBase64(row.email_key))]);
      return { identifier: row.installation_id, marker, email };
    })().catch((error: unknown) => {
      // Not kept: a failed read or import is tried again by the next call, rather than failing
      // every sign-in, read and sign-out until the object is evicted (story 1.3 code review).
      this.keys = null;
      throw error;
    });
    return this.keys;
  }

  /** The key an email's failures are counted under: HMAC-SHA-256 of the normalised email (A-13). */
  async emailKey(email: string): Promise<string> {
    return hmacHex((await this.loadKeys()).email, normaliseEmail(email));
  }

  /** The work of the last attempt or completion. */
  lastWork(): StoreWork {
    return { ...this.work };
  }

  /**
   * Deletes expired rows, at most PRUNE_BATCH per table (A-14). Attempts, completions and second
   * steps only. Story 1.6 (D-2, D-3): sessions are deleted through `deleteSessions`, at most
   * PRUNE_BATCH 30 days after sign-in and at most PRUNE_BATCH the session period after last use (the
   * stored period, read in this step; story 1.15, D-5); and first,
   * the orphan sweep looks at the next PRUNE_BATCH details rows (by rowid, from where the last sweep
   * stopped) and deletes those with no session, so both its reads and its deletes are bounded
   * (review round 1). The sweep runs before the session deletes, so it removes only what an earlier
   * call left and never hides a delete that skipped the helper.
   */
  private prune(now: number): void {
    const window = this.exec<{ id: number }>(
      `SELECT rowid AS id FROM ${SESSION_DETAILS_TABLE} WHERE rowid > ? ORDER BY rowid LIMIT ?`,
      this.orphanSweepAfter,
      PRUNE_BATCH,
    );
    if (window.length > 0) {
      this.exec(
        `DELETE FROM ${SESSION_DETAILS_TABLE} WHERE rowid IN
           (SELECT d.rowid FROM ${SESSION_DETAILS_TABLE} d WHERE d.rowid > ? AND d.rowid <= ?
              AND NOT EXISTS (SELECT 1 FROM ${SESSIONS_TABLE} s WHERE s.token_hash = d.token_hash))`,
        this.orphanSweepAfter,
        window[window.length - 1]!.id,
      );
    }
    this.orphanSweepAfter = window.length < PRUNE_BATCH ? 0 : window[window.length - 1]!.id;
    this.deleteSessions(`rowid IN (SELECT rowid FROM ${SESSIONS_TABLE} WHERE expires_at <= ? ORDER BY expires_at LIMIT ?)`, now, PRUNE_BATCH);
    this.deleteSessions(
      `rowid IN (SELECT rowid FROM ${SESSIONS_TABLE} WHERE last_used_at <= ? ORDER BY last_used_at LIMIT ?)`,
      now - this.idleLimitMs(),
      PRUNE_BATCH,
    );
    this.expirePending(now);
    // Only rows whose pending row is already gone: the others go with it, in `endPending`.
    this.exec(
      `DELETE FROM ${PENDING_ADDRESSES_TABLE} WHERE rowid IN (SELECT a.rowid FROM ${PENDING_ADDRESSES_TABLE} a
         WHERE a.expires_at <= ? AND NOT EXISTS (SELECT 1 FROM ${PENDING_TABLE} p WHERE p.token_hash = a.token_hash)
         ORDER BY a.expires_at LIMIT ?)`,
      now,
      PRUNE_BATCH,
    );
    const batches: [string, string][] = [
      [TICKETS_TABLE, "expires_at"],
      [SIGNIN_RUNS_TABLE, "expires_at"],
      [EMAIL_FAILURES_TABLE, "clears_at"],
      [MARKER_FAILURES_TABLE, "clears_at"],
      [ADDRESS_FAILURES_TABLE, "clears_at"],
      // Tombstones whose 60 seconds are over (story 1.6, C1), with the sessions' bounded prune.
      [SESSION_ROTATIONS_TABLE, "until"],
      // Kept hashes of sessions a deactivation ended, once that cookie would have stopped working (story 1.9, D-1).
      [SESSIONS_DEACTIVATED_TABLE, "until"],
    ];
    for (const [table, column] of batches) {
      this.exec(`DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${column} <= ? ORDER BY ${column} LIMIT ?)`, now, PRUNE_BATCH);
    }
  }

  /**
   * The one way a pending sign-in goes without a session (SCRUM-345): deletes the pending rows the condition
   * selects with their address rows, and records for each row really deleted one failure
   * `second_step_not_completed` at `at`, naming its account as it is now and the password step's network
   * address, unknown where an earlier build kept none. One step, nested in the caller's where there is one,
   * so a row goes with its entry or not at all, and never twice. The log groups and caps the entries.
   */
  private endPending(at: number, where: string, ...bindings: unknown[]): void {
    this.storage.transactionSync(() => {
      const gone = this.exec<{ token_hash: string; user_id: string }>(`DELETE FROM ${PENDING_TABLE} WHERE ${where} RETURNING token_hash, user_id`, ...bindings);
      for (const row of gone) {
        const kept = this.exec<{ address: string }>(`DELETE FROM ${PENDING_ADDRESSES_TABLE} WHERE token_hash = ? RETURNING address`, row.token_hash)[0];
        const account = this.exec<{ id: string; name: string; email: string }>(`SELECT id, name, email FROM ${USERS_TABLE} WHERE id = ?`, row.user_id)[0];
        this.recordSignInFailure(
          kept?.address ?? UNKNOWN_ADDRESS,
          "second_step_not_completed",
          account ? { id: account.id, name: account.name, email: account.email } : null,
          at,
        );
      }
    });
  }

  /** Deletes the rows of a pending sign-in whose second step completed: nothing to record. Call inside its step. */
  private forgetPending(pendingHash: string): void {
    this.exec(`DELETE FROM ${PENDING_TABLE} WHERE token_hash = ?`, pendingHash);
    this.exec(`DELETE FROM ${PENDING_ADDRESSES_TABLE} WHERE token_hash = ?`, pendingHash);
  }

  /** Records and deletes at most PRUNE_BATCH expired pending sign-ins (SCRUM-345): the prune and the alarm. */
  expirePending(now: number): void {
    this.endPending(now, `rowid IN (SELECT rowid FROM ${PENDING_TABLE} WHERE expires_at <= ? ORDER BY expires_at LIMIT ?)`, now, PRUNE_BATCH);
  }

  /** The earliest expiry of a pending sign-in, or null when none is stored. */
  nextPendingExpiry(): number | null {
    return this.sql.exec<{ at: number | null }>(`SELECT MIN(expires_at) AS at FROM ${PENDING_TABLE}`).one().at;
  }

  private liveCount(table: string, keyColumn: string, key: string, now: number): CountRow | null {
    return this.exec<CountRow & Record<string, number>>(
      `SELECT failures, last_failure_at, clears_at FROM ${table} WHERE ${keyColumn} = ? AND clears_at > ?`,
      key,
      now,
    )[0] ?? null;
  }

  private raiseCount(table: string, keyColumn: string, key: string, current: CountRow | null, now: number, clearsAt: (last: number, n: number) => number): void {
    const failures = (current?.failures ?? 0) + 1;
    // A failure's time never moves backward: two requests deciding out of order keep the later time,
    // and the clearing time is computed from the kept one (story 1.6's D-15). `clears_at` is not
    // kept at its maximum: it legitimately drops when the count reaches its threshold.
    const kept = Math.max(current?.last_failure_at ?? now, now);
    this.exec(
      `INSERT INTO ${table} (${keyColumn}, failures, last_failure_at, clears_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (${keyColumn}) DO UPDATE SET failures = excluded.failures,
         last_failure_at = MAX(${table}.last_failure_at, excluded.last_failure_at), clears_at = excluded.clears_at`,
      key,
      failures,
      now,
      clearsAt(kept, failures),
    );
  }

  private findUser(email: string): UserRow | null {
    return (
      this.exec<UserRow & Record<string, SqlStorageValue>>(
        `SELECT id, name, email, active, password_algorithm, password_n, password_r, password_p, password_key_length, password_salt,
           password_hash FROM ${USERS_TABLE} WHERE email = ?`,
        email,
      )[0] ?? null
    );
  }

  /** Synchronous and read-only: set-up is open while no account exists (story 1.2), when nothing here is logged (story 1.14, D-2). */
  private setUpOpen(): boolean {
    return this.exec(`SELECT 1 FROM ${USERS_TABLE} LIMIT 1`).length === 0;
  }

  /** Synchronous and read-only: an account as an entry names it, with its name and email now (story 1.14, D-6). Throws when there is none. */
  private accountNamed(accountId: string): { id: string; name: string; email: string } {
    const row = this.exec<{ id: string; name: string; email: string }>(`SELECT id, name, email FROM ${USERS_TABLE} WHERE id = ?`, accountId)[0];
    if (!row) throw new Error("The account to record is not stored.");
    return { id: row.id, name: row.name, email: row.email };
  }

  /** An account as the actor of its own sign-in or sign-out entry (story 1.14, D-6): `via` null unless the gate's actor says otherwise. */
  private accountActor(accountId: string, via: Actor["via"] = null) {
    return { kind: "account" as const, ...this.accountNamed(accountId), via };
  }

  /**
   * Records one failed sign-in at `at` from the network address key `address` (story 1.14, D-3, D-4),
   * naming the account only when the email matched one. Synchronous: call it inside the deciding step.
   */
  private recordSignInFailure(
    address: string,
    reason: FailureReason<"signin">,
    account: { id: string; name: string; email: string } | null,
    at: number,
  ): void {
    this.activityLog.recordFailure({ event: "signin", networkAddress: address, reason, account }, at);
  }

  /** Records a sign-in at `at` (story 1.14, D-2, D-5): the account, the method and the network address key. */
  private recordSignedIn(accountId: string, method: ActivityDetails["signed_in"]["method"], address: string, at: number): void {
    this.activityLog.append({ kind: "signed_in", actor: this.accountActor(accountId), networkAddress: address, detail: { method } }, at);
  }

  // The counting of an attempt, callable for another kind of attempt (story 1.5, D-5): a two-step
  // account action counts its password check exactly as a sign-in attempt for the account's email
  // key, the browser's usable marker and a known address. The rules are story 1.3's, unchanged.

  /**
   * The storage-free inputs of counting for one email and the presented cookies: the email's key,
   * and the marker presented with this installation's identifier when it is valid at `now` (its
   * account is for the caller to compare).
   */
  async countingInputs(email: string, cookies: Record<string, string>, now: number): Promise<{ emailKey: string; marker: Marker | null }> {
    const keys = await this.loadKeys();
    const emailKey = await hmacHex(keys.email, normaliseEmail(email));
    const markerValue = cookies[markerCookieName(keys.identifier)];
    const marker = markerValue !== undefined ? await readMarker(keys.marker, markerValue, now) : null;
    return { emailKey, marker };
  }

  /**
   * Counts one attempt, or refuses it with `signin_wait` (not counted). Synchronous: call it inside
   * the caller's transaction, after its cryptography. `markerId` is the presented marker's
   * identifier when that marker belongs to the attempt's account, else null; a marker whose own
   * count waits is treated as absent. `address` is the request's address key, `unknown` when absent.
   * Answers the address failure row (null for an unknown address) and the marker that was counted.
   */
  countAttempt(input: { emailKey: string; markerId: string | null; address: string }, now: number): { addressFailureId: number | null; usableMarker: string | null } {
    const state = this.countState(input, now);
    if (state.wait > 0) throw new OperationRefusal("signin_wait", undefined, state.wait);
    return this.raiseCounts(input, state, now);
  }

  /**
   * Synchronous and read-only: the counts that decide an attempt for this email key, marker and
   * address at `now`, and the wait they impose. A marker whose own count waits is treated as
   * absent, so the email's wait applies (D-2 amended).
   */
  private countState(input: { emailKey: string; markerId: string | null; address: string }, now: number): CountState {
    const { emailKey, markerId } = input;
    const emailRow = this.liveCount(EMAIL_FAILURES_TABLE, "email_key", emailKey, now);
    const markerRow = markerId ? this.liveCount(MARKER_FAILURES_TABLE, "marker_id", markerId, now) : null;
    const markerWaitEnds = markerRow ? markerRow.last_failure_at + markerWaitMs(markerRow.failures) : 0;
    // A marker whose own count waits is treated as absent (D-2 amended).
    const usableMarker = markerId !== null && markerWaitEnds <= now ? markerId : null;
    const known = input.address !== UNKNOWN_ADDRESS;
    const address = known
      ? this.exec<{ n: number; last: number | null }>(
          `SELECT COUNT(*) AS n, MAX(at) AS last FROM ${ADDRESS_FAILURES_TABLE} WHERE address = ? AND clears_at > ?`,
          input.address,
          now,
        )[0]!
      : { n: 0, last: null };

    let waitEndsAt = 0;
    if (usableMarker === null && emailRow) waitEndsAt = Math.max(waitEndsAt, emailRow.last_failure_at + emailWaitMs(emailRow.failures));
    if (address.last !== null) waitEndsAt = Math.max(waitEndsAt, address.last + addressWaitMs(address.n));
    return { emailRow, markerRow, usableMarker, known, address, wait: secondsLeft(waitEndsAt, now) };
  }

  /** Synchronous: raises the email count, the usable marker's count and a known address's count by one failure at `now`. */
  private raiseCounts(input: { emailKey: string; address: string }, state: CountState, now: number): { addressFailureId: number | null; usableMarker: string | null } {
    const { emailKey } = input;
    const { emailRow, markerRow, usableMarker, known, address } = state;
    this.raiseCount(EMAIL_FAILURES_TABLE, "email_key", emailKey, emailRow, now, emailClearsAt);
    if (usableMarker !== null) this.raiseCount(MARKER_FAILURES_TABLE, "marker_id", usableMarker, markerRow, now, markerClearsAt);
    let addressFailureId: number | null = null;
    if (known) {
      const failures = address.n + 1;
      const heldUntil = addressHeldUntil(now, failures);
      addressFailureId = this.exec<{ id: number }>(
        `INSERT INTO ${ADDRESS_FAILURES_TABLE} (address, at, clears_at) VALUES (?, ?, ?) RETURNING id`,
        input.address,
        now,
        heldUntil,
      )[0]!.id;
      // Once a wait starts, every failure counted for the address is kept until 15 minutes after
      // that wait ends (D-2 amended).
      if (failures >= ADDRESS_FREE_FAILURES) {
        this.exec(
          `UPDATE ${ADDRESS_FAILURES_TABLE} SET clears_at = ? WHERE address = ? AND clears_at > ? AND clears_at < ?`,
          heldUntil,
          input.address,
          now,
          heldUntil,
        );
      }
    }
    return { addressFailureId, usableMarker };
  }

  /**
   * Clears what a successful attempt clears: its own address failure row, the email's count and the
   * marker's count. Synchronous: call it inside the transaction that decides the success.
   */
  clearCounts(counted: { emailKey: string; markerId: string | null; addressFailureId: number | null }): void {
    if (counted.addressFailureId !== null) this.exec(`DELETE FROM ${ADDRESS_FAILURES_TABLE} WHERE id = ?`, counted.addressFailureId);
    this.exec(`DELETE FROM ${EMAIL_FAILURES_TABLE} WHERE email_key = ?`, counted.emailKey);
    if (counted.markerId !== null) this.exec(`DELETE FROM ${MARKER_FAILURES_TABLE} WHERE marker_id = ?`, counted.markerId);
  }

  /**
   * Counts one sign-in attempt before its password is checked, or refuses it with `signin_wait`
   * (not counted). `email` is compared exactly after `normaliseEmail` (D-15); `address` is the
   * request's address key, `unknown` when absent (D-11); `cookies` are the request's cookies with
   * the session prefix, of which this object uses the two named with its identifier.
   *
   * `now` is the request's time, used to read the marker; `decidingClock` is read once, after the
   * last await before the deciding step, and the pruning, the counting and the ticket's expiry use that reading (never
   * earlier than `now`; story 1.6's D-15). It defaults to `now`; the installation object passes the
   * real clock.
   */
  async attempt(
    input: { email: string; address: string; cookies: Record<string, string> },
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<SignInAttemptCounted> {
    this.work = { rowsRead: 0, rowsWritten: 0 };
    const email = normaliseEmail(input.email);
    // Work that needs no storage first, the same steps for every email.
    const keys = await this.loadKeys();
    const emailKey = await hmacHex(keys.email, email);
    const presented = input.cookies[sessionCookieName(keys.identifier)];
    const presentedSessionHash = presented !== undefined && isWellFormedToken(presented) ? await sessionTokenHash(presented) : null;
    const markerValue = input.cookies[markerCookieName(keys.identifier)];
    const marker = markerValue !== undefined ? await readMarker(keys.marker, markerValue, now) : null;
    const pendingHash = await this.presentedPendingHash(keys.identifier, input.cookies);
    const { ticket, ticketHash } = await newTicket();

    // From here to the return there is no await: counting and the ticket are one step, decided with
    // one reading of the clock taken after the cryptography (D-15).
    const decideAt = Math.max(now, decidingClock());
    this.prune(decideAt);
    // A new attempt discards the pending sign-in this browser presents, before the wait check and
    // outside the counting transaction, so an attempt refused with a wait discards it too (D-3).
    if (pendingHash !== null) this.endPending(decideAt, "token_hash = ?", pendingHash);
    const user = this.findUser(email);
    const account = user && user.active === 1 ? user : null;
    // The marker's floor is read here, in the deciding step, after the last await (D-6).
    const markerId = marker && account && marker.accountId === account.id && this.markerAboveFloor(marker) ? marker.markerId : null;

    // The activity log (story 1.14, D-2, D-3): nothing while set-up is open; the account the email
    // matched, active or deactivated, is named; an email matching none is never passed on (CA-32).
    const logging = !this.setUpOpen();
    const tried = user ? { id: user.id, name: user.name, email: user.email } : null;

    try {
      this.storage.transactionSync(() => {
        const counted = this.countAttempt({ emailKey, markerId, address: input.address }, decideAt);
        this.exec(
          `INSERT INTO ${TICKETS_TABLE} (ticket, user_id, email_key, address_failure_id, marker_id, hash_identity,
             presented_session_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ticketHash,
          account?.id ?? null,
          emailKey,
          counted.addressFailureId,
          counted.usableMarker,
          account ? hashIdentity(account) : null,
          presentedSessionHash,
          decideAt + SIGNIN_TICKET_TTL_MS,
        );
        // The outcome is certain here for an unknown email and a deactivated account (D-3), so they
        // are logged in this step, even if the request later answers busy; an active account's
        // wrong password is logged by `complete`.
        if (logging && user === null) this.recordSignInFailure(input.address, "unknown_address", null, decideAt);
        else if (logging && account === null) this.recordSignInFailure(input.address, "deactivated", tried, decideAt);
      });
    } catch (error) {
      // A wait rolls the counting step back, entry and all, so the wait's failure is written in a
      // step of its own, then the same refusal is thrown again (D-3).
      if (error instanceof OperationRefusal && error.code === "signin_wait" && logging) {
        // If that step fails, the wait refusal is still the answer (pull request 26, review round 1).
        writeWaitEntry("signin", () => {
          this.storage.transactionSync(() => {
            this.recordSignInFailure(input.address, "wait", tried, decideAt);
          });
        });
      }
      throw error;
    }

    return {
      identifier: keys.identifier,
      ticket,
      standIn: account === null,
      passwordHash: account
        ? {
            algorithm: account.password_algorithm as typeof PASSWORD_HASH_ALGORITHM,
            n: account.password_n,
            r: account.password_r,
            p: account.password_p,
            keyLength: account.password_key_length,
            salt: account.password_salt,
            hash: account.password_hash,
          }
        : null,
    };
  }

  /**
   * Completes a counted attempt with the Worker's outcome. The ticket is consumed whatever the
   * outcome. Only a correct check on a real account that is still active with the same stored hash
   * signs in: it removes this attempt from the address count, clears the email's and the marker's
   * counts, ends the session the browser presented, and stores the new session's hash with its
   * sign-in time and last use set to `now`. Anything else is `signin_failed`, with the counts left
   * raised.
   *
   * For an account with two-step verification on (story 1.5), a correct completion instead writes a
   * pending row with the ticket's bindings, expiring 5 minutes later (CA-46), clears no count,
   * writes no session and answers the pending token; only the token's hash is stored. The row is
   * written under a key mismatch too, so recovery codes still work (D-15).
   *
   * `decidingClock` is read once, after the last await before the deciding step; the ticket's consumption, the pending row's
   * expiry, the session, the marker and the answered sign-in time all use that reading (never
   * earlier than `now`; story 1.6's D-15). It defaults to `now`; the installation object passes the
   * real clock. `client` is the new session's details (story 1.6, D-3), or null when the Worker
   * passed none; a pending sign-in records none (the second step passes its own). `address` is the
   * request's network address key for the activity entry (story 1.14, D-5), `unknown` when absent.
   */
  async complete(
    ticket: string,
    outcome: "success" | "failure",
    now: number,
    decidingClock: () => number = () => now,
    client: SessionDetails | null = null,
    address: string = UNKNOWN_ADDRESS,
    run?: string,
  ): Promise<SignInCompletion> {
    this.work = { rowsRead: 0, rowsWritten: 0 };
    const session = await this.prepareSession();
    const freshMarkerId = newMarkerId();
    const pendingToken = newSessionToken();
    const pendingHash = await sessionTokenHash(pendingToken);
    const ticketHash = await hashTicket(ticket);
    const runHash = run === undefined ? null : await sha256Hex(run);

    // From here to the end of the write there is no await: the ticket's consumption, the account
    // check and the session or pending row are one synchronous step (finding 22), decided with one
    // reading of the clock taken after the cryptography (D-15).
    const decideAt = Math.max(now, decidingClock());
    this.prune(decideAt);
    const row = this.storage.transactionSync(
      () =>
        this.exec<TicketRow & Record<string, SqlStorageValue>>(
          `DELETE FROM ${TICKETS_TABLE} WHERE ticket = ? AND expires_at > ?
           RETURNING user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash`,
          ticketHash,
          decideAt,
        )[0] ?? null,
    );
    // An expired, reused or stand-in ticket: nothing more is logged here (the stand-in's failure was
    // written by `attempt`; an expired ticket's is limit 1).
    if (!row || row.user_id === null) throw new OperationRefusal("signin_failed");
    const user = this.exec<{ id: string; name: string; email: string; active: number; password_salt: string; password_hash: string }>(
      `SELECT id, name, email, active, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`,
      row.user_id,
    )[0];
    // The account was made inactive, or its hash replaced, between the attempt and now (E-22): the
    // completion writes nothing; that change's own entry is written by its operation (story 1.14,
    // specs 3 and 3b; D-3).
    const unchanged = user !== undefined && user.active === 1 && hashIdentity(user) === row.hash_identity;
    if (outcome !== "success") {
      // A wrong password on an active account whose ticket was live (story 1.14, D-3).
      if (unchanged) {
        this.storage.transactionSync(() => {
          this.recordSignInFailure(address, "wrong_password", { id: user.id, name: user.name, email: user.email }, decideAt);
        });
      }
      throw new OperationRefusal("signin_failed");
    }
    if (!unchanged) throw new OperationRefusal("signin_failed");

    if (this.twoStep?.secretRow(user.id)) {
      this.storage.transactionSync(() => {
        this.exec(
          `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, address_failure_id, marker_id, hash_identity,
             presented_session_hash, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          pendingHash,
          user.id,
          row.email_key,
          row.address_failure_id,
          row.marker_id,
          row.hash_identity,
          row.presented_session_hash,
          decideAt + PENDING_SIGNIN_TTL_MS,
        );
        this.exec(`INSERT INTO ${PENDING_ADDRESSES_TABLE} (token_hash, address, expires_at) VALUES (?, ?, ?)`, pendingHash, address, decideAt + PENDING_SIGNIN_TTL_MS);
        if (runHash !== null) {
          this.exec(
            `INSERT OR REPLACE INTO ${SIGNIN_RUNS_TABLE} (run_hash, pending_hash, session_hash, expires_at) VALUES (?, ?, NULL, ?)`,
            runHash,
            pendingHash,
            decideAt + SIGNIN_RUN_TTL_MS,
          );
        }
      });
      return { kind: "pending", identifier: session.identifier, pendingToken };
    }

    const markerId = row.marker_id ?? freshMarkerId;
    const notices = this.storage.transactionSync(() => {
      this.clearCounts({ emailKey: row.email_key, markerId: row.marker_id, addressFailureId: row.address_failure_id });
      this.writeSession(user.id, row.presented_session_hash, session.tokenHash, decideAt, client);
      // Story 1.14 (D-2, D-5): the sign-in, in the step that writes its session, so an append that
      // throws leaves no session (D-1).
      this.recordSignedIn(user.id, "password", address, decideAt);
      // Story 1.11 (D-6, D-14): the notice and the offer, read and cleared in the step that writes the session.
      return this.takeNotices(user.id);
    });

    return {
      kind: "signedIn",
      identifier: session.identifier,
      sessionToken: session.sessionToken,
      marker: await this.sessionMarker(session, user.id, markerId, decideAt),
      account: { id: user.id, name: user.name },
      signedInAt: new Date(decideAt).toISOString(),
      ...notices,
    };
  }

  /**
   * Reads and clears the account's password-reset notice and two-step offer (story 1.11, D-6, D-14):
   * answers them for the completed sign-in's reply, each omitted when there is none. Synchronous:
   * call it inside the step that writes the session, and only there, so a pending first step neither
   * answers nor clears them and a later completion never answers them again.
   */
  takeNotices(userId: string): SignInNotices {
    const row = this.exec<{ reset_notice_by: string | null; reset_notice_at: number | null; two_step_offer: number; offered: number }>(
      `SELECT u.reset_notice_by AS reset_notice_by, u.reset_notice_at AS reset_notice_at, u.two_step_offer AS two_step_offer,
              (u.two_step_offer = 1 AND NOT ${twoStepRequiredSql("u")}) AS offered
         FROM ${USERS_TABLE} u WHERE u.id = ?`,
      userId,
    )[0];
    if (!row) return {};
    const notices: SignInNotices = {};
    if (row.reset_notice_by !== null && row.reset_notice_at !== null) notices.passwordReset = { by: row.reset_notice_by, at: new Date(row.reset_notice_at).toISOString() };
    // Story 1.11, spec 3 (D-14): the offer only while two-step verification is off (always so when a
    // password alone completes; a second step clears it without answering it), and never for an
    // account that is required, which gets the set-up-only dialog instead (D-16): one rule for every
    // way the flag was set (whole-story review, finding 16). From story 1.16 (D-1) "required" is the
    // rule's fragment, by the account's flag or the installation's setting, so an administrator's
    // two-step reset, which sets the offer unconditionally, is answered only here (review R1-8). The
    // flag is cleared either way.
    if (row.offered === 1 && !this.twoStep?.secretRow(userId)) notices.offerTwoStep = true;
    if (row.reset_notice_by !== null || row.reset_notice_at !== null || row.two_step_offer !== 0) {
      this.exec(`UPDATE ${USERS_TABLE} SET reset_notice_by = NULL, reset_notice_at = NULL, two_step_offer = 0 WHERE id = ?`, userId);
    }
    return notices;
  }

  /**
   * Discards the pending sign-in of the pending cookie this browser presents, and nothing else: no
   * pruning, no count, no ticket. For a sign-in refused as busy before it is counted, which must
   * still discard the pending sign-in it presents (D-3; CodeRabbit review of pull request 13).
   * With `onlyUnusable` (SCRUM-297, a request refused `invalid_input`), one the second step would still take is
   * left, nothing written, and answered `kept`. Answers the identifier, for the line clearing the cookie.
   */
  async discardPending(cookies: Record<string, string>, onlyUnusable = false): Promise<{ identifier: string; kept?: true }> {
    this.work = { rowsRead: 0, rowsWritten: 0 };
    const keys = await this.loadKeys();
    const pendingHash = await this.presentedPendingHash(keys.identifier, cookies);
    if (onlyUnusable && pendingHash !== null) {
      const row = this.livePending(pendingHash, Date.now());
      if (row && this.pendingAccount(row)) return { identifier: keys.identifier, kept: true };
    }
    if (pendingHash !== null) this.endPending(Date.now(), "token_hash = ?", pendingHash);
    return { identifier: keys.identifier };
  }

  /** The hash of the pending cookie named with this identifier, or null when none or a malformed one was presented. */
  private async presentedPendingHash(identifier: string, cookies: Record<string, string>): Promise<string | null> {
    const value = cookies[pendingCookieName(identifier)];
    return value !== undefined && isWellFormedToken(value) ? sessionTokenHash(value) : null;
  }

  /**
   * The second sign-in step (story 1.5): a code from the authenticator app or a recovery code for
   * the pending sign-in of the pending cookie the browser presents. A browser holds one pending
   * cookie, so the code is checked against the account of the newest pending sign-in there
   * (finding 33). `address` is the request's address key, counted and checked as `attempt` does.
   *
   * Cryptography first: the cookies' hashes, the new session, and for a code the account's
   * decrypted secret and the matching candidate step, for a recovery code its SHA-256. A code under
   * a key mismatch is refused `deployment_key_mismatch` there, nothing counted, the row kept (D-15).
   * Then one synchronous step:
   * 1. no live pending row, an inactive account or a replaced hash, no `two_step` row any more
   *    (either method; orchestrator ruling, 2026-11-22), or (for a code) a `two_step` row other
   *    than the one decrypted (finding 18): `second_step_expired`, the row deleted, nothing counted.
   *    Except: a run that does not own the live row (SCRUM-293) is refused `second_step_expired` with
   *    the row kept, before the account is looked at;
   * 2. a wait applies (the email's unless the row has a usable marker, and the address's): the row
   *    deleted, `signin_wait` (D-4);
   * 3. a code is right when its step is later than the last accepted step read in this step (D-6);
   *    a recovery code when `DELETE … RETURNING` removes the account's code with its hash;
   * 4. wrong: the email, usable marker and known address counts raised as for a wrong password; if
   *    they now impose a wait, the row deleted and `signin_wait` (finding 3); otherwise
   *    `second_step_code_wrong` or `second_step_recovery_code_wrong` (D-13);
   * 5. right: the row deleted, the last step set, the counts cleared as a sign-in clears them, the
   *    sessions presented at the password step and now ended, the new session written (CA-47); the
   *    answer is a completed sign-in's.
   *
   * `now` is the request's time, used to match the code and for the first read of the pending row;
   * `decidingClock` is read once at the start of the synchronous step, and every row decided on,
   * count raised and session written there uses that reading (never earlier than `now`). It
   * defaults to `now`; the installation object passes the real clock.
   */
  async secondStep(input: SecondStepOperationInput, now: number, decidingClock: () => number = () => now): Promise<SignInCompleted> {
    this.work = { rowsRead: 0, rowsWritten: 0 };
    const access = this.twoStep;
    if (!access) throw new Error("The two-step rows are not attached to the sign-in store.");
    // Cryptography and reads that decide nothing first.
    const keys = await this.loadKeys();
    const pendingHash = await this.presentedPendingHash(keys.identifier, input.cookies);
    const { tokenHash: presentedNow } = await this.presentedSession(input.cookies);
    const session = await this.prepareSession();
    const freshMarkerId = newMarkerId();
    const runHash = input.run === undefined ? null : await sha256Hex(input.run);
    const before = pendingHash !== null ? this.livePending(pendingHash, now) : null;

    let decrypted: string | null = null;
    let matched: number | null = null;
    let recoveryHash: string | null = null;
    if (before && input.method === "code") {
      const stored = access.secretRow(before.user_id);
      if (stored) {
        // A key refusal (deployment_key_mismatch) leaves here, before anything is counted or deleted.
        const secret = await access.decryptSecret(input.deploymentKey, stored.secretCiphertext, before.user_id);
        decrypted = stored.secretCiphertext;
        const code = normaliseCode(input.code);
        if (secret && code !== null) matched = await matchingStep(secret, code, now);
      }
    } else if (before) {
      const code = normaliseRecoveryCode(input.code);
      if (code !== null) recoveryHash = await sha256Hex(code);
    }

    // From here to the end of the write there is no await: every row decided on is read again.
    // The deciding step reads the clock again (CodeRabbit review of pull request 13): a pending token
    // that expired while the cryptography ran is expired here, and counts are read, raised and
    // re-checked at the time they are decided, so requests deciding out of order never move a
    // failure's time backward. `now`, the request's time, is kept for matching the code.
    let decideAt = now;
    const decided = this.storage.transactionSync((): { refusal: SecondStepRefusal } | { userId: string; name: string; markerId: string; notices: SignInNotices } => {
      decideAt = Math.max(now, decidingClock());
      this.prune(decideAt);
      const row = pendingHash !== null ? this.livePending(pendingHash, decideAt) : null;
      const discard = () => {
        if (pendingHash !== null) this.endPending(decideAt, "token_hash = ?", pendingHash);
      };
      if (!row || !before || row.user_id !== before.user_id) {
        discard();
        return { refusal: { code: "second_step_expired" } };
      }
      // The pending cookie is every tab's, a run one tab's (SCRUM-293): another tab's pending sign-in is left as it is.
      if (runHash !== null && this.exec(`SELECT 1 FROM ${SIGNIN_RUNS_TABLE} WHERE run_hash = ? AND pending_hash = ?`, runHash, pendingHash).length === 0) {
        return { refusal: { code: "second_step_expired", otherRun: true } };
      }
      const pending = this.pendingAccount(row);
      if (!pending || (input.method === "code" && pending.current.secretCiphertext !== decrypted)) {
        discard();
        return { refusal: { code: "second_step_expired" } };
      }
      const { user, current } = pending;

      const counting = { emailKey: row.email_key, markerId: row.marker_id, address: input.address };
      // The account a failure here names (story 1.14, D-3): the pending sign-in's, active and unchanged.
      const tried = { id: user.id, name: user.name, email: user.email };
      const state = this.countState(counting, decideAt);
      if (state.wait > 0) {
        discard();
        // A wait found first (D-3); this step's refusals are returned, so the entry commits.
        this.recordSignInFailure(input.address, "wait", tried, decideAt);
        return { refusal: { code: "signin_wait", seconds: state.wait } };
      }

      const right =
        input.method === "code"
          ? matched !== null && matched > current.lastStep
          : recoveryHash !== null && access.useRecoveryCode(row.user_id, recoveryHash);
      if (!right) {
        this.raiseCounts(counting, state, decideAt);
        // The wrong code's own reason, also when this failure starts a wait (D-3).
        this.recordSignInFailure(input.address, input.method === "code" ? "wrong_code" : "wrong_recovery_code", tried, decideAt);
        const after = this.countState(counting, decideAt);
        if (after.wait > 0) {
          discard();
          return { refusal: { code: "signin_wait", seconds: after.wait } };
        }
        return { refusal: { code: input.method === "code" ? "second_step_code_wrong" : "second_step_recovery_code_wrong" } };
      }

      this.forgetPending(pendingHash!);
      if (input.method === "code") access.setLastStep(row.user_id, matched!);
      this.clearCounts({ emailKey: row.email_key, markerId: row.marker_id, addressFailureId: row.address_failure_id });
      if (presentedNow !== null && presentedNow !== row.presented_session_hash) this.replaceSession(presentedNow, decideAt, session.tokenHash);
      this.writeSession(row.user_id, row.presented_session_hash, session.tokenHash, decideAt, input.client ?? null);
      // SCRUM-293: the run of this pending sign-in, if any, now names the session.
      this.exec(`UPDATE ${SIGNIN_RUNS_TABLE} SET session_hash = ?, expires_at = ? WHERE pending_hash = ?`, session.tokenHash, decideAt + SIGNIN_RUN_TTL_MS, pendingHash);
      // Story 1.14 (D-2, D-5): the sign-in, in the step that writes its session.
      this.recordSignedIn(row.user_id, input.method === "code" ? "password_and_code" : "password_and_recovery_code", input.address, decideAt);
      // Story 1.11 (D-6, D-14): the notice and the offer, read and cleared in the step that writes the session.
      return { userId: user.id, name: user.name, markerId: row.marker_id ?? freshMarkerId, notices: this.takeNotices(user.id) };
    });

    if ("refusal" in decided) {
      const { refusal } = decided;
      if (refusal.code === "signin_wait") throw new OperationRefusal("signin_wait", undefined, refusal.seconds);
      // The field tells the route to keep the pending cookie.
      throw new OperationRefusal(refusal.code, "otherRun" in refusal ? "run" : undefined);
    }
    return {
      kind: "signedIn",
      identifier: session.identifier,
      sessionToken: session.sessionToken,
      marker: await this.sessionMarker(session, decided.userId, decided.markerId, decideAt),
      account: { id: decided.userId, name: decided.name },
      signedInAt: new Date(decideAt).toISOString(),
      ...decided.notices,
    };
  }

  /** Synchronous and read-only: the live pending row under this token hash, or null. */
  private livePending(tokenHash: string, now: number): PendingRow | null {
    return (
      this.exec<PendingRow & Record<string, SqlStorageValue>>(
        `SELECT user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash FROM ${PENDING_TABLE}
           WHERE token_hash = ? AND expires_at > ?`,
        tokenHash,
        now,
      )[0] ?? null
    );
  }

  /**
   * The account of a live pending row and its `two_step` row, or null when the second step would refuse the row as
   * expired: an inactive account, a replaced password, or two-step verification off (for either method;
   * orchestrator ruling, 2026-11-22). Synchronous and read-only.
   */
  private pendingAccount(row: PendingRow) {
    const user = this.exec<{ id: string; name: string; email: string; active: number; password_salt: string; password_hash: string }>(
      `SELECT id, name, email, active, password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`,
      row.user_id,
    )[0];
    const current = this.twoStep?.secretRow(row.user_id) ?? null;
    if (!user || user.active !== 1 || hashIdentity(user) !== row.hash_identity || current === null) return null;
    return { user, current };
  }

  /**
   * Leaving a second step (SCRUM-293, SCRUM-297): in one step, deletes the run's own pending sign-in, so a second
   * step still being decided answers `second_step_expired`, and ends the session that sign-in made if it is still
   * stored, with one `signed_out` entry when it was live. Nothing else is touched; an unknown or expired run writes
   * nothing. Answers whether the run had made a session, also on a repeat.
   */
  async leaveSignIn(run: string, now: number = Date.now(), decidingClock: () => number = () => now): Promise<{ sessionEnded: boolean }> {
    const runHash = await sha256Hex(run);
    const decideAt = Math.max(now, decidingClock());
    return this.storage.transactionSync(() => {
      const row = this.exec<{ pending_hash: string; session_hash: string | null }>(
        `SELECT pending_hash, session_hash FROM ${SIGNIN_RUNS_TABLE} WHERE run_hash = ? AND expires_at > ?`,
        runHash,
        decideAt,
      )[0];
      if (!row) return { sessionEnded: false };
      this.endPending(decideAt, "token_hash = ?", row.pending_hash);
      if (row.session_hash === null) return { sessionEnded: false };
      const live = this.liveSessionAccount(row.session_hash, decideAt);
      if (this.endSessionByHash(row.session_hash) && live) {
        this.activityLog.append({ kind: "signed_out", actor: this.accountActor(live.id), detail: {} }, decideAt);
      }
      return { sessionEnded: true };
    });
  }

  /** The number of pending sign-ins stored, for tests. */
  pendingCount(): number {
    return this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${PENDING_TABLE}`).one().n;
  }

  // Starting a session, shared by a completed sign-in and an accepted invitation (story 1.4, D-4).
  // The cryptography comes before and after the caller's synchronous write: `prepareSession` makes
  // the token and its hash, `writeSession` (with no await, inside the caller's transaction) ends the
  // presented session and stores the new one, and `sessionMarker` signs the marker.

  /** A new session token and its hash, with the identifier and marker key, before any write. */
  async prepareSession(): Promise<PreparedSession> {
    const keys = await this.loadKeys();
    const sessionToken = newSessionToken();
    return { identifier: keys.identifier, markerKey: keys.marker, sessionToken, tokenHash: await sessionTokenHash(sessionToken) };
  }

  /**
   * Ends the presented session, if any, keeping its hash 60 seconds as a tombstone (story 1.6, C1),
   * and stores the new session's hash with its sign-in time and last use set to `now` and its expiry
   * 30 days later, with its details row (story 1.6, D-3): the client's details, or a row of nulls
   * when the caller has none. Records `now` as the account's last sign-in (story 1.10, D-3), the one
   * writer of `users.last_signed_in_at`, leaving its version. Synchronous: call it inside the
   * transaction that decides the account.
   */
  writeSession(userId: string, presentedSessionHash: string | null, tokenHash: string, now: number, details: SessionDetails | null): void {
    if (presentedSessionHash !== null) this.replaceSession(presentedSessionHash, now, tokenHash);
    this.exec(`UPDATE ${USERS_TABLE} SET last_signed_in_at = ? WHERE id = ?`, now, userId);
    this.exec(
      `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      tokenHash,
      userId,
      now,
      now,
      now + SESSION_MAX_AGE_MS,
    );
    this.exec(
      `INSERT OR REPLACE INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, ?, ?, ?, ?)`,
      tokenHash,
      details?.device ?? null,
      details?.address ?? null,
      details?.city ?? null,
      details?.country ?? null,
    );
  }

  /**
   * The one way a session is deleted (story 1.6, D-3): `DELETE ... RETURNING token_hash` with the
   * given condition on the sessions table, then the details rows of exactly those hashes.
   * Synchronous: call it inside the caller's step. Answers the hashes deleted.
   */
  private deleteSessions(where: string, ...bindings: unknown[]): string[] {
    const hashes = this.exec<{ token_hash: string }>(`DELETE FROM ${SESSIONS_TABLE} WHERE ${where} RETURNING token_hash`, ...bindings).map(
      (row) => row.token_hash,
    );
    for (const hash of hashes) this.exec(`DELETE FROM ${SESSION_DETAILS_TABLE} WHERE token_hash = ?`, hash);
    return hashes;
  }

  /**
   * Ends a session another one replaces (sign-in completion, second step, accepted invitation) or a
   * rotation moves away from (story 1.6, C1 as ruled): deleted through `deleteSessions`, and its hash
   * written to `session_rotations` until `now + SESSION_ROTATION_TTL_MS`, so a session read still in
   * flight on the old cookie does not clear the new one. Written whether or not the hash named a
   * session still stored: the browser held that cookie either way. The tombstone grants nothing; it
   * names `successorHash`, which a sign-out on the old cookie before `until` ends (finding 1). Each
   * replacement writes its own row, so every successor is named; written again for the same pair, the
   * row keeps the later `until`. Synchronous: call it inside the caller's step.
   */
  private replaceSession(oldHash: string, now: number, successorHash: string): void {
    this.deleteSessions("token_hash = ?", oldHash);
    this.exec(
      `INSERT INTO ${SESSION_ROTATIONS_TABLE} (old_hash, until, new_hash) VALUES (?, ?, ?)
       ON CONFLICT (old_hash, new_hash) DO UPDATE SET until = MAX(${SESSION_ROTATIONS_TABLE}.until, excluded.until)`,
      oldHash,
      now + SESSION_ROTATION_TTL_MS,
      successorHash,
    );
  }

  /**
   * Gives a live session a new token (story 1.6, D-5, D-7; finding 4): the new hash gets the old
   * row's account, sign-in time, last use, expiry (CA-47 not extended) and reference (story 2.1), the details row moves to
   * it, and the old hash is deleted and kept as a tombstone (`replaceSession`). Synchronous: call it
   * inside the caller's step, after `prepareSession` made the new token and after the caller found
   * the old session live. Used through `endOthersAndRotate`. Throws (rolling the caller's
   * step back) when no session is stored under `oldHash`, so a wrong call
   * never answers a token naming no session (review round 1). Answers the session's account.
   */
  rotateSession(oldHash: string, newHash: string, now: number): string {
    const moved = this.exec<{ user_id: string }>(
      `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at, ref)
         SELECT ?, user_id, signed_in_at, last_used_at, expires_at, ref FROM ${SESSIONS_TABLE} WHERE token_hash = ?
       RETURNING user_id`,
      newHash,
      oldHash,
    );
    if (moved.length !== 1) throw new Error("rotateSession: no session is stored under the old hash.");
    this.exec(`UPDATE ${SESSION_DETAILS_TABLE} SET token_hash = ? WHERE token_hash = ?`, newHash, oldHash);
    this.replaceSession(oldHash, now, newHash);
    return moved[0]!.user_id;
  }

  /**
   * Ends every session of the account but `keptHash`, with their details, deletes the account's
   * pending sign-ins, sign-in tickets and unused account-check and password-change tickets (through
   * `TwoStepAccess.deleteAccountChecks`, story 1.6 spec 3), and rotates the kept session
   * to `newHash` (story 1.6, D-7). Answers how many of the ended sessions were live at `now`; dead
   * rows are deleted but not counted (finding 25). Synchronous: call it inside the step that found
   * `keptHash` live for this account. Spec 3's password change uses it too, and so does a confirm that
   * completes owed two-step set-up (story 1.16, D-19). Throws (rolling the caller's step back) when
   * `keptHash` is not a stored session of `accountId` (review round 1).
   */
  endOthersAndRotate(accountId: string, keptHash: string, newHash: string, now: number): number {
    const access = this.twoStep;
    if (!access) throw new Error("The two-step rows are not attached to the sign-in store.");
    const kept = this.exec<{ user_id: string }>(`SELECT user_id FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, keptHash)[0];
    if (kept?.user_id !== accountId) throw new Error("endOthersAndRotate: the kept session is not the account's.");
    const live = this.exec<{ n: number }>(
      `SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE} s WHERE s.user_id = ? AND s.token_hash != ? AND ${liveSessionCondition("s")}`,
      accountId,
      keptHash,
      ...liveSessionBindings(now, this.idleLimitMs()),
    )[0]!.n;
    this.deleteSessions("user_id = ? AND token_hash != ?", accountId, keptHash);
    this.endPending(now, "user_id = ?", accountId);
    this.exec(`DELETE FROM ${TICKETS_TABLE} WHERE user_id = ?`, accountId);
    access.deleteAccountChecks(accountId);
    this.rotateSession(keptHash, newHash, now);
    return live;
  }

  /**
   * Ends everything the account has in flight, for its deactivation (story 1.9, D-1). In this order:
   * 1. keeps in `sessions_deactivated` the hash of each of the account's sessions live at `now`, until
   *    the earlier of its idle end and its 30-day end (the two limits of `liveSessionCondition`), and
   *    of each tombstone (story 1.6, C1) whose successor is one of those sessions and whose `until`
   *    is after `now`, until the earlier of the tombstone's and its successor's; a hash kept twice
   *    keeps the later time;
   * 2. deletes every session of the account with its details, its pending second steps and sign-in
   *    tickets, its unused account-check and password-change tickets, and its unconfirmed two-step
   *    set-up (`endAllSessions`, story 1.10).
   * A dead session is deleted but not kept: its cookie already answers `not_signed_in`. Keeps hashes
   * only, never a token. Synchronous: call it inside the deactivating step's `transactionSync`.
   */
  endSessionsForDeactivation(accountId: string, now: number): void {
    if (!this.twoStep) throw new Error("The two-step rows are not attached to the sign-in store.");
    // The period at deactivation (story 1.15, D-5; limit 6), read once for both the condition and `until`.
    const idleMs = this.idleLimitMs();
    const [liveAt, idleAfter] = liveSessionBindings(now, idleMs);
    this.exec(
      `INSERT INTO ${SESSIONS_DEACTIVATED_TABLE} (token_hash, user_id, until)
         SELECT s.token_hash, s.user_id, MIN(s.expires_at, s.last_used_at + ?) FROM ${SESSIONS_TABLE} s
          WHERE s.user_id = ? AND ${liveSessionCondition("s")}
       ON CONFLICT (token_hash) DO UPDATE SET until = MAX(${SESSIONS_DEACTIVATED_TABLE}.until, excluded.until)`,
      idleMs,
      accountId,
      liveAt,
      idleAfter,
    );
    this.exec(
      `INSERT INTO ${SESSIONS_DEACTIVATED_TABLE} (token_hash, user_id, until)
         SELECT r.old_hash, s.user_id, MIN(r.until, s.expires_at, s.last_used_at + ?) FROM ${SESSION_ROTATIONS_TABLE} r
           JOIN ${SESSIONS_TABLE} s ON s.token_hash = r.new_hash
          WHERE s.user_id = ? AND r.until > ? AND ${liveSessionCondition("s")}
       ON CONFLICT (token_hash) DO UPDATE SET until = MAX(${SESSIONS_DEACTIVATED_TABLE}.until, excluded.until)`,
      idleMs,
      accountId,
      now,
      liveAt,
      idleAfter,
    );
    this.endAllSessions(accountId, now);
  }

  /**
   * Ends everything the account has in flight, keeping nothing (story 1.10, D-11, D-16): every
   * session with its details (`deleteSessions`), its pending second steps and sign-in tickets, its
   * unused account-check and password-change tickets, and its unconfirmed two-step set-up; exactly
   * what a deactivation deletes. It keeps no hash and neither writes nor deletes a `session_rotations`
   * row: a tombstone grants nothing once its successor is gone (story 1.6, C1), so its cookie then
   * answers `not_signed_in`. Used by the administrator's email change and sign out everywhere, and
   * by `endSessionsForDeactivation` after it has kept its hashes. Synchronous: call it inside the
   * caller's `transactionSync`.
   */
  endAllSessions(accountId: string, now: number): void {
    const access = this.twoStep;
    if (!access) throw new Error("The two-step rows are not attached to the sign-in store.");
    this.deleteSessions("user_id = ?", accountId);
    this.endPending(now, "user_id = ?", accountId);
    this.exec(`DELETE FROM ${TICKETS_TABLE} WHERE user_id = ?`, accountId);
    access.deleteAccountChecks(accountId);
    access.deleteSetups(accountId);
  }

  /**
   * Deletes the account's pending second steps (story 1.11, D-13): an administrator's two-step reset,
   * through the two-step store's `resetForAccount`, and turning one's own verification off, so a second step under way answers
   * `second_step_expired`. Synchronous: call it inside the caller's `transactionSync`.
   */
  deletePendingSignIns(accountId: string, now: number): void {
    this.endPending(now, "user_id = ?", accountId);
  }

  /**
   * Deletes the failure count of one email key (story 1.10, D-11): an email change clears the new
   * address's count, which recorded failures against an address no account held. Synchronous: call
   * it inside the changing step.
   */
  clearEmailCount(emailKey: string): void {
    this.exec(`DELETE FROM ${EMAIL_FAILURES_TABLE} WHERE email_key = ?`, emailKey);
  }

  /**
   * Deletes the account's kept hashes (story 1.9, D-1), for its reactivation: its old cookies then
   * answer `not_signed_in`. Creates no session. Synchronous: call it inside the reactivating step.
   */
  clearDeactivated(accountId: string): void {
    this.exec(`DELETE FROM ${SESSIONS_DEACTIVATED_TABLE} WHERE user_id = ?`, accountId);
  }

  /**
   * The presented session's account and its sessions live at the deciding time (story 1.6, D-4):
   * the current one first, then by `last_used_at DESC, signed_in_at DESC, token_hash`, each with its
   * device, canonical address and place (null where none is recorded), never its hash. Writes
   * nothing. The gate decides for `accepts` (story 1.8, D-2): `not_signed_in` without a live
   * presented session; a rotated-away hash is none.
   *
   * `decidingClock` is read once, after the cookie's hash is made (story 1.6's D-15). It defaults to
   * `now`; the installation object passes the real clock.
   */
  async accountSessions(
    input: { gate?: GateInput | null },
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<AccountSessionsListed> {
    const gate = this.decidingGate();
    const caller = await gate.identify(input.gate);
    // From here to the return there is no await: the decision and the read are one step.
    const decideAt = Math.max(now, decidingClock());
    const admitted = gate.decide(caller, decideAt, accepts);
    const { actor } = admitted;
    const session = gate.sessionOf(admitted);
    const rows = this.sql
      .exec<{ current: number; last_used_at: number; device: string | null; address: string | null; city: string | null; country: string | null }>(
        `SELECT s.token_hash = ? AS current, s.last_used_at AS last_used_at, d.device AS device, d.address AS address, d.city AS city,
           d.country AS country
         FROM ${SESSIONS_TABLE} s LEFT JOIN ${SESSION_DETAILS_TABLE} d ON d.token_hash = s.token_hash
         WHERE s.user_id = ? AND ${liveSessionCondition("s")}
         ORDER BY current DESC, s.last_used_at DESC, s.signed_in_at DESC, s.token_hash`,
        session.tokenHash,
        actor.accountId,
        ...liveSessionBindings(decideAt, this.idleLimitMs()),
      )
      .toArray();
    return {
      identifier: caller.identifier,
      accountId: actor.accountId,
      sessions: rows.map((row) => ({
        current: row.current === 1,
        device: row.device,
        lastUsedAt: new Date(row.last_used_at).toISOString(),
        address: row.address,
        city: row.city,
        country: row.country,
      })),
    };
  }

  /**
   * "Sign out everywhere else" (story 1.6, D-7 store side): in one synchronous step after the new
   * token is made, the gate decides for `accepts` (story 1.8, D-2, D-9: `not_signed_in` without a
   * live presented session, `account_changed` when the page binding names another account, both
   * changing nothing); then `endOthersAndRotate`, and one `signed_out_elsewhere` entry, whether or not
   * another session was live (story 1.14, D-2).
   * Answers the live sessions ended, the identifier and the current session's new token.
   *
   * `decidingClock` is read once, after the cryptography, and the checks, the deletes and the
   * tombstone use that reading (never earlier than `now`; story 1.6's D-15). It defaults to `now`;
   * the installation object passes the real clock.
   */
  async endOtherSessions(
    input: { gate?: GateInput | null },
    accepts: readonly string[],
    now: number,
    decidingClock: () => number = () => now,
  ): Promise<OtherSessionsEnded> {
    const gate = this.decidingGate();
    const caller = await gate.identify(input.gate);
    const session = await this.prepareSession();
    // From here to the return there is no await: the decision and every write are one step.
    const decideAt = Math.max(now, decidingClock());
    const sessionsEnded = this.storage.transactionSync(() => {
      const admitted = gate.decide(caller, decideAt, accepts);
      const ended = this.endOthersAndRotate(admitted.actor.accountId, gate.sessionOf(admitted).tokenHash, session.tokenHash, decideAt);
      // Story 1.14 (D-2): logged as a request made, with "No other session was live." when it ended none.
      this.activityLog.append(
        { kind: "signed_out_elsewhere", actor: this.accountActor(admitted.actor.accountId, admitted.actor.via), detail: { sessionsEnded: ended > 0 } },
        decideAt,
      );
      return ended;
    });
    return { sessionsEnded, identifier: caller.identifier, sessionToken: session.sessionToken };
  }

  /**
   * Synchronous and read-only: whether a valid marker is issued at or after its account's floor,
   * the deciding time of the last step that ended the account's earlier markers (story 1.6, D-6; see
   * `setMarkerFloor`). Call it inside the deciding step, after the last await, so a floor committed
   * meanwhile is seen.
   */
  markerAboveFloor(marker: Marker): boolean {
    const floor = this.exec<{ not_before: number }>(`SELECT not_before FROM ${MARKER_FLOORS_TABLE} WHERE account_id = ?`, marker.accountId)[0];
    return floor === undefined || marker.expiresAt - MARKER_MAX_AGE_MS >= floor.not_before;
  }

  /**
   * Sets the account's marker floor to `at`, never lowering it (story 1.6, D-6), and answers the
   * floor as stored: `at`, or the higher floor already there. Set by a password change, a reset
   * link's use, an administrator recovery and a confirm that turns two-step verification on (story
   * 1.16, D-21). Synchronous: call it inside that operation's deciding step, with its deciding time.
   */
  setMarkerFloor(accountId: string, at: number): number {
    return this.exec<{ not_before: number }>(
      `INSERT INTO ${MARKER_FLOORS_TABLE} (account_id, not_before) VALUES (?, ?)
       ON CONFLICT (account_id) DO UPDATE SET not_before = MAX(${MARKER_FLOORS_TABLE}.not_before, excluded.not_before)
       RETURNING not_before`,
      accountId,
      at,
    )[0]!.not_before;
  }

  /**
   * Takes the marker out of the account's sign-in tickets and pending second steps (story 1.16, D-21):
   * each goes on without one, so its wrong codes meet the email's wait. Synchronous: called in the step
   * of a confirm that turns two-step verification on, beside `setMarkerFloor`, whose other callers
   * delete these rows.
   */
  dropMarkersUnderWay(accountId: string): void {
    this.exec(`UPDATE ${TICKETS_TABLE} SET marker_id = NULL WHERE user_id = ? AND marker_id IS NOT NULL`, accountId);
    this.exec(`UPDATE ${PENDING_TABLE} SET marker_id = NULL WHERE user_id = ? AND marker_id IS NOT NULL`, accountId);
  }

  /** The signed marker for the account just signed in (story 1.3's D-3). */
  sessionMarker(session: PreparedSession, userId: string, markerId: string, now: number): Promise<string> {
    return makeMarker(session.markerKey, userId, markerId, now);
  }

  /**
   * The hash of the session cookie named with this installation's identifier, or `null` when none
   * or a malformed one was presented; `presented` says whether that cookie was there at all. A
   * cookie named with another identifier is not this installation's and is ignored.
   */
  async presentedSession(cookies: Record<string, string>): Promise<{ identifier: string; presented: boolean; tokenHash: string | null }> {
    const keys = await this.loadKeys();
    const value = cookies[sessionCookieName(keys.identifier)];
    if (value === undefined) return { identifier: keys.identifier, presented: false, tokenHash: null };
    return { identifier: keys.identifier, presented: true, tokenHash: isWellFormedToken(value) ? await sessionTokenHash(value) : null };
  }

  /**
   * The account of a live session: one stored under this hash, before 30 days after its sign-in and
   * before the session period after its last use (story 1.6, D-2; the stored period, story 1.15, D-5),
   * for an active account. Synchronous and
   * read-only, so a caller can decide and write in one step. The session read, `recordUse` and every
   * operation that finds an account by its session use it; its time condition is
   * `liveSessionCondition`, which the session list and the count of sessions ended share.
   */
  liveSessionAccount(tokenHash: string | null, now: number): LiveSessionAccount | null {
    if (tokenHash === null) return null;
    const found = this.sql
      .exec<{ id: string; name: string; role: string; signed_in_at: number }>(
        `SELECT u.id AS id, u.name AS name, u.role AS role, s.signed_in_at AS signed_in_at FROM ${SESSIONS_TABLE} s
           JOIN ${USERS_TABLE} u ON u.id = s.user_id WHERE s.token_hash = ? AND ${liveSessionCondition("s")} AND u.active = 1`,
        tokenHash,
        ...liveSessionBindings(now, this.idleLimitMs()),
      )
      .toArray()[0];
    if (!found) return null;
    return { id: found.id, name: found.name, role: found.role as AccountRole, signedInAt: found.signed_in_at };
  }

  /**
   * Reads the session named with this installation's identifier, writing nothing (D-4 amended):
   * no pruning, no last-use update. A session is live before 30 days after its sign-in and before
   * the session period after its last use (story 1.6, D-2; story 1.15, D-5), for an active account. Anything else, including a
   * cookie that is ended, unknown or malformed, is "not signed in"; a presented but dead cookie is
   * flagged for clearing, except a replaced or rotated-away one before its tombstone's `until`
   * (story 1.6, C1 as ruled), so a read in flight on the old cookie does not clear the new one, and
   * one that a deactivation ended while its hash is kept (story 1.9, D-1): the gate answers it
   * `access_changed`, by which an open page knows why it was refused, also when it reads the session
   * first (version 6 story 2.3, E03-REQ-18). The cookie opens nothing, and the next sign-in replaces
   * it. A cookie named with another identifier is not this installation's and is left alone.
   */
  async sessionInfo(cookies: Record<string, string>, now: number, decidingClock: () => number = () => now): Promise<SessionInfo> {
    const { identifier, presented, tokenHash } = await this.presentedSession(cookies);
    // From here to the return there is no await. The deciding clock is read once, after the cookie's
    // hash is made (story 1.6's D-15; pull request 14, review round 1), never earlier than `now`.
    const decideAt = Math.max(now, decidingClock());
    const installationName =
      this.sql.exec<{ installation_name: string }>(`SELECT installation_name FROM ${SETTINGS_TABLE} WHERE id = 1`).toArray()[0]?.installation_name ?? null;
    // Story 1.17 (D-11): what a signed-out visitor learns of email, and nothing more.
    const passwordResetByEmail = this.email.workingAt();
    if (!presented) return { identifier, signedIn: false, installationName, passwordResetByEmail, clearSession: false };
    const found = this.liveSessionAccount(tokenHash, decideAt);
    if (found) {
      return {
        identifier,
        signedIn: true,
        account: { id: found.id, name: found.name },
        role: found.role,
        signedInAt: new Date(found.signedInAt).toISOString(),
        installationName,
        // Story 1.11 (D-16): what the gate decides from the same rows; reported, never refused here.
        twoStepSetupRequired: this.twoStepSetupRequired(found.id),
      };
    }
    const isKept =
      tokenHash !== null &&
      (this.sql.exec(`SELECT 1 FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ? AND until > ?`, tokenHash, decideAt).toArray().length > 0 ||
        this.sql.exec(`SELECT 1 FROM ${SESSIONS_DEACTIVATED_TABLE} WHERE token_hash = ? AND until > ?`, tokenHash, decideAt).toArray().length > 0);
    return { identifier, signedIn: false, installationName, passwordResetByEmail, clearSession: !isKept };
  }

  /**
   * Whether the account owes two-step set-up (story 1.11, D-16; story 1.16, D-1: the rule's fragment,
   * required by its flag or the installation's setting, and no `two_step` row), for the session read:
   * what the gate decides from the same rows. Synchronous and read-only.
   */
  private twoStepSetupRequired(accountId: string): boolean {
    return this.sql.exec<{ owed: number }>(TWO_STEP_RULE_ACCOUNT_SQL, accountId).toArray()[0]?.owed === 1;
  }

  /**
   * Records one counted use of the presented session (story 1.6, D-1 store side): for a live
   * session only, `last_used_at` becomes the deciding time (never earlier than it was, `MAX`), and,
   * when this use decides at or after the stored last use, its details row is upserted in the same
   * step with this use's address and place, the device kept (null for a session made before story
   * 1.6). An earlier-decided use (two uses out of order) keeps the newer use's time and place
   * together (pull request 14, review round 1). A session past either limit, an unknown or absent
   * cookie, or an inactive account, writes nothing. Answers whether the session was live, which is
   * what the use route answers from (spec 4a). No throttle: every call writes.
   *
   * `decidingClock` is read once, after the cookie's hash is made, and the live check and the write
   * use that reading (never earlier than `now`; story 1.6's D-15). It defaults to `now`; the
   * installation object passes the real clock.
   */
  async recordUse(input: RecordUseInput, now: number, decidingClock: () => number = () => now): Promise<{ identifier: string; live: boolean }> {
    const { identifier, tokenHash } = await this.presentedSession(input.cookies);
    // From here to the return there is no await: the live check and the writes are one step.
    const decideAt = Math.max(now, decidingClock());
    const live = this.storage.transactionSync(() => {
      if (tokenHash === null || !this.liveSessionAccount(tokenHash, decideAt)) return false;
      const stored = this.sql.exec<{ last_used_at: number }>(`SELECT last_used_at FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash).one().last_used_at;
      if (decideAt < stored) {
        // An earlier-decided use keeps the newer use's time and place; a session with no details
        // row yet (made before story 1.6) still gets this use's place.
        this.sql.exec(
          `INSERT OR IGNORE INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, NULL, ?, ?, ?)`,
          tokenHash,
          input.client.address,
          input.client.city,
          input.client.country,
        );
        return true;
      }
      this.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE token_hash = ?`, decideAt, tokenHash);
      this.sql.exec(
        `INSERT INTO ${SESSION_DETAILS_TABLE} (token_hash, device, address, city, country) VALUES (?, NULL, ?, ?, ?)
         ON CONFLICT (token_hash) DO UPDATE SET address = excluded.address, city = excluded.city, country = excluded.country`,
        tokenHash,
        input.client.address,
        input.client.city,
        input.client.country,
      );
      return true;
    });
    return { identifier, live };
  }

  /** Ends a session by its token hash, with its details row; ending one already gone also succeeds (D-13). */
  endSessionByHash(tokenHash: string): boolean {
    if (!TOKEN_HASH_PATTERN.test(tokenHash)) return false;
    return this.deleteSessions("token_hash = ?", tokenHash).length > 0;
  }

  /**
   * Ends the session named with this installation's identifier, if any. Safe to repeat (E-6). When
   * the presented hash names no stored session but has tombstones whose `until` is after the
   * deciding time, every session that replaced it is ended too, and so on along the chains, at most
   * SUCCESSOR_CHAIN_LIMIT replacements from the presented hash: a rotation or sign-in that committed
   * while this sign-out was on its way cannot leave its new cookie live (Kevin's decision of
   * 2026-11-28, finding 1; one row per successor from its review). A successor still stored has no
   * tombstone, so the walk goes on only through replaced ones. In the same step, the sign-in tickets
   * and pending second steps bound to any hash it reached, or to a hash the presented one replaced
   * (followed back the same way), are deleted, with the pending sign-in of the presented pending
   * cookie, so a sign-in started before this sign-out cannot complete after it (review round 2,
   * finding 7 and its review). Without a well-formed session cookie nothing is ended, but the
   * pending sign-in of the presented pending cookie is still deleted (review round 3). Answers
   * whether any session was ended. When a live session was ended, one `signed_out` entry names its
   * account (story 1.14, D-2); a repeat or an unknown cookie writes none.
   *
   * `decidingClock` is read once, after the cookie's hash is made (never earlier than `now`; D-15).
   * Both default to the real clock; the installation object passes it.
   */
  async endSession(cookies: Record<string, string>, now: number = Date.now(), decidingClock: () => number = () => now): Promise<SessionEnded> {
    const keys = await this.loadKeys();
    const presented = cookies[sessionCookieName(keys.identifier)];
    const pendingHash = await this.presentedPendingHash(keys.identifier, cookies);
    if (presented === undefined || !isWellFormedToken(presented)) {
      // No session to end, but the browser's pending sign-in still goes, so it cannot complete after this
      // sign-out (review round 3).
      if (pendingHash !== null) this.endPending(Math.max(now, decidingClock()), "token_hash = ?", pendingHash);
      return { identifier: keys.identifier, ended: false };
    }
    const presentedHash = await sessionTokenHash(presented);
    // From here to the return there is no await: the deletes are one step.
    const decideAt = Math.max(now, decidingClock());
    const ended = this.storage.transactionSync(() => {
      // The account of the first live session this sign-out ends, for its one entry (story 1.14, D-2):
      // a session already ended, past its limits or unknown is not live, so a repeat writes none.
      let signedOut: string | null = null;
      const end = (hash: string): boolean => {
        const live = signedOut === null ? this.liveSessionAccount(hash, decideAt) : null;
        const gone = this.endSessionByHash(hash);
        if (gone && live && signedOut === null) signedOut = live.id;
        return gone;
      };
      // Every cookie hash this sign-out reaches: the presented one and each successor the walk meets.
      const reached = new Set([presentedHash]);
      let any = end(presentedHash);
      let frontier = any ? [] : [presentedHash];
      for (let step = 0; frontier.length > 0 && step < SUCCESSOR_CHAIN_LIMIT; step += 1) {
        const next: string[] = [];
        for (const hash of frontier) {
          const rows = this.exec<{ new_hash: string }>(`SELECT new_hash FROM ${SESSION_ROTATIONS_TABLE} WHERE old_hash = ? AND until > ?`, hash, decideAt);
          for (const row of rows) {
            reached.add(row.new_hash);
            if (end(row.new_hash)) any = true;
            else next.push(row.new_hash);
          }
        }
        frontier = next;
      }
      // For cancelling only, the cookies the presented one replaced: a sign-in still in flight on
      // one of them would otherwise complete after this sign-out (two sign-ins sent at once on one
      // cookie, the first of which set the cookie presented here). Ended sessions are not followed
      // back; tombstones before their `until` only, at most SUCCESSOR_CHAIN_LIMIT steps.
      let back = [presentedHash];
      for (let step = 0; back.length > 0 && step < SUCCESSOR_CHAIN_LIMIT; step += 1) {
        const previous: string[] = [];
        for (const hash of back) {
          for (const row of this.exec<{ old_hash: string }>(`SELECT old_hash FROM ${SESSION_ROTATIONS_TABLE} WHERE new_hash = ? AND until > ?`, hash, decideAt)) {
            if (!reached.has(row.old_hash)) {
              reached.add(row.old_hash);
              previous.push(row.old_hash);
            }
          }
        }
        back = previous;
      }
      // The sign-ins in flight on those cookies go too, so none completes after this sign-out
      // (review round 2, finding 7), and so does the pending sign-in of the pending cookie this
      // browser presents, whatever cookie its password step presented: a ticket's completion then
      // answers `signin_failed`, a pending second step `second_step_expired`. Their counted attempts
      // stay counted.
      for (const hash of reached) {
        this.exec(`DELETE FROM ${TICKETS_TABLE} WHERE presented_session_hash = ?`, hash);
        this.endPending(decideAt, "presented_session_hash = ?", hash);
      }
      if (pendingHash !== null) this.endPending(decideAt, "token_hash = ?", pendingHash);
      if (signedOut !== null) this.activityLog.append({ kind: "signed_out", actor: this.accountActor(signedOut), detail: {} }, decideAt);
      return any;
    });
    return { identifier: keys.identifier, ended };
  }

  /** The stored counts, for tests and diagnostics. Holds no email, only its key. */
  counts(): {
    byEmail: { emailKey: string; failures: number; lastFailureAt: number; clearsAt: number }[];
    byMarker: { markerId: string; failures: number; lastFailureAt: number; clearsAt: number }[];
    byAddress: { address: string; at: number; clearsAt: number }[];
    tickets: number;
  } {
    return {
      byEmail: this.sql
        .exec<{ email_key: string; failures: number; last_failure_at: number; clears_at: number }>(
          `SELECT email_key, failures, last_failure_at, clears_at FROM ${EMAIL_FAILURES_TABLE} ORDER BY email_key`,
        )
        .toArray()
        .map((row) => ({ emailKey: row.email_key, failures: row.failures, lastFailureAt: row.last_failure_at, clearsAt: row.clears_at })),
      byMarker: this.sql
        .exec<{ marker_id: string; failures: number; last_failure_at: number; clears_at: number }>(
          `SELECT marker_id, failures, last_failure_at, clears_at FROM ${MARKER_FAILURES_TABLE} ORDER BY marker_id`,
        )
        .toArray()
        .map((row) => ({ markerId: row.marker_id, failures: row.failures, lastFailureAt: row.last_failure_at, clearsAt: row.clears_at })),
      byAddress: this.sql
        .exec<{ address: string; at: number; clears_at: number }>(`SELECT address, at, clears_at FROM ${ADDRESS_FAILURES_TABLE} ORDER BY id`)
        .toArray()
        .map((row) => ({ address: row.address, at: row.at, clearsAt: row.clears_at })),
      tickets: this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TICKETS_TABLE}`).one().n,
    };
  }
}
