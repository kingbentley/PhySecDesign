import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { ActivityEntry } from "../shared/activity";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { ROUTES } from "../shared/routes";
import { normaliseEmail, normalisePassword, normaliseSetupCode } from "../shared/setup";
import { normaliseRecoveryCode, RECOVERY_CODE_ALPHABET } from "../shared/twoStep";
import { toBase64 } from "../server/auth/password";
import { COOKIE_PREFIX, sha256Hex, toBase64Url, toHex } from "../server/auth/session";
import type { Env } from "../server/env";
import { ADMIN_RECOVERY_CURRENT_TABLE, ADMIN_RECOVERY_REPLACED_TABLE, ADMIN_RECOVERY_USED_TABLE } from "../server/installation/adminRecoveryStore";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import { EMAIL_LIMIT_NOTES_TABLE, EMAIL_REQUESTS_TABLE, EMAIL_SENDS_TABLE, EMAIL_SETTINGS_TABLE, EMAIL_SMTP_TABLE, EMAIL_WAITING_TABLE } from "../server/installation/emailStore";
import { TEST_CHANGES_TABLE, type Installation } from "../server/installation/Installation";
import { INVITATION_PROJECTS_TABLE, INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { DEPLOYMENT_KEY_TABLE } from "../server/installation/keyGuard";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import {
  ADDRESS_FAILURES_TABLE,
  EMAIL_FAILURES_TABLE,
  IDENTITY_TABLE,
  MARKER_FAILURES_TABLE,
  MARKER_FLOORS_TABLE,
  PENDING_TABLE,
  PENDING_ADDRESSES_TABLE,
  SIGNIN_RUNS_TABLE,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_DEACTIVATED_TABLE,
  SESSIONS_TABLE,
  TICKETS_TABLE,
} from "../server/installation/signInStore";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import {
  ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE,
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import { ALARM_FAILURES_TABLE, ALARM_SCHEDULE_TABLE } from "../server/objects/alarmSchedule";
import { META_TABLE } from "../server/objects/ObjectBase";
import { ACCESS_TOKEN_OPERATIONS_TABLE } from "../server/objects/tokenOperations";
import { messagesTo, testMessageAccepted } from "./email-helpers";
import {
  installationFor,
  jarFrom,
  post,
  SECOND_STEP_PATH,
  SIGN_IN_PATH,
  setCookiesOf,
  SETUP_PATH,
  signIn,
  signOut,
  TWO_STEP_RECOVERY_CODES_PATH,
  turnedOnByRoutes,
  type Installed,
} from "./signin-helpers";
import { listen, setRules } from "./smtp-helpers";
import { wrongCodeLive } from "./totp-codes";

// No entry holds a password, token, code or link (story 1.14, spec 3c; D-1, D-15). Owns criterion 11.
//
// One installation runs every secret-bearing flow through the routes, in the spec's order: set-up
// with its code; a sign-in; a failed sign-in with another password; a failed sign-in with an unknown
// email; two-step set-up with the deployment key, a wrong code and a wrong recovery code at the
// second step, a sign-in with a code and one with a recovery code, renewing codes; an invitation
// issued and accepted; a reset link issued and used; a password change; a wrong administrator
// recovery code and a use; and (story 1.15, spec 5; story 1.17, spec 1) a Google Maps key and an email
// service key, each saved, replaced, removed and saved again; and (story 1.18, spec 2) a mail server's password
// saved, replaced and removed; and (story 1.17, spec 2) a test message sent
// with that key, and one refused over the limit; and (story 1.17, specs 4 and 5) a reset link the email job sends,
// asked for through "Forgot password" with a known email and with one typed that has no account; and (story 1.19,
// build 3) an access token made, refused for a wrong password, and revoked. It collects the
// search set (D-15):
//
// - every secret entered or answered: passwords (and each one's first 12 characters), the unknown
//   email entered, the set-up code, the invitation and reset secrets and their full links, every
//   session, pending and marker cookie value set, the two-step secret (and its authenticator
//   address) and codes, recovery codes as shown, as entered and normalised, the administrator
//   recovery code (wrong and right) and its secret, the deployment key, and every map key with its
//   last 4 characters (story 1.15, D-15: test map keys carry `~` among their last 4 characters,
//   outside the base64url and UUID alphabets, so those 4 characters cannot match other log text by
//   chance);
// - the SHA-256 hex of each, and of each normalised form;
// - the unknown email's HMAC key (`emailKey`);
// - every value ever written to every secret-bearing column of the installation's other tables
//   during the flows, captured by test-only triggers (AFTER INSERT and AFTER UPDATE) that copy each
//   column's new value into a test-only capture table, so rows made and removed inside one request
//   (tickets, pending rows, two-step set-ups) and values later overwritten or deleted (an old
//   password hash, a replaced or removed map key's ciphertext and last 4 characters) are in the
//   set too. Every table the object holds, and every column of each (story 1.19, build 6), must be
//   classified below, so neither a new table nor a new column can escape the search unseen.
// Each value is also searched as it reads inside JSON text and in a URL, when those forms differ.
//
// It then reads every text column of every row of `activity_log` and `activity_failure_accounts`
// straight from storage (`runInDurableObject`) and fails if any contains any value of the set, a
// six-digit code only as a whole token. It also asserts the log holds each flow's entries, so an empty
// log cannot pass, and that the same search finds a known non-secret value (an email the entries
// name), so a broken read cannot pass either. A failure names only the table, column, row id and
// kind of secret, never a value.
// Every secret is made at run time, kept in memory only, and never printed or written to a file.

const ORIGIN_ADDRESS = {
  setup: "192.0.2.61",
  signIn: "192.0.2.62",
  failed: "192.0.2.63",
  twoStep: "192.0.2.64",
  wrongSecondStep: "192.0.2.68",
  accept: "192.0.2.65",
  reset: "192.0.2.66",
  recovery: "192.0.2.67",
} as const;

const DANA = { email: "dana@acme.test", name: "Dana Admin" };
const ROBIN = { email: "robin.new@acme.test", name: "Robin New" };
/** The emails of the flows' accounts, which entries name. */
const ACCOUNT_EMAILS: readonly string[] = [DANA.email, ROBIN.email];
const MINUTE = 60_000;
const RECOVERY_SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SIX_DIGITS = /^[0-9]{6}$/;

// --- The installation's tables, classified ----------------------------------------------------------

/** The test's own capture table (not part of the installation): every secret column's written values. */
const CAPTURE_TABLE = "test_secret_capture";

/** The two log tables: the search runs over them, so no column of theirs is secret-bearing. */
const LOG_TABLES = ["activity_log", "activity_failure_accounts"] as const;

/**
 * The secret-bearing columns of the other tables, read from the stores' schemas under `server/`:
 * a stored password, a key, a token's or code's hash, a ticket, a ciphertext, a keyed email hash, a
 * marker's identifier (part of the marker cookie) or a fingerprint of a code or key. Every value of
 * each is in the search set.
 */
const SECRET_COLUMNS: Record<string, readonly string[]> = {
  [USERS_TABLE]: ["password_salt", "password_hash"],
  [IDENTITY_TABLE]: ["marker_key", "email_key"],
  [SESSIONS_TABLE]: ["token_hash"],
  [SESSION_ROTATIONS_TABLE]: ["old_hash", "new_hash"],
  [SESSIONS_DEACTIVATED_TABLE]: ["token_hash"],
  [SESSION_DETAILS_TABLE]: ["token_hash"],
  [EMAIL_FAILURES_TABLE]: ["email_key"],
  [MARKER_FAILURES_TABLE]: ["marker_id"],
  [TICKETS_TABLE]: ["ticket", "email_key", "marker_id", "hash_identity", "presented_session_hash"],
  [PENDING_TABLE]: ["token_hash", "email_key", "marker_id", "hash_identity", "presented_session_hash"],
  [SIGNIN_RUNS_TABLE]: ["run_hash", "pending_hash", "session_hash"],
  [PENDING_ADDRESSES_TABLE]: ["token_hash"],
  [TWO_STEP_TABLE]: ["secret_ciphertext"],
  [TWO_STEP_SETUPS_TABLE]: ["secret_ciphertext"],
  [RECOVERY_CODES_TABLE]: ["code_hash"],
  [ACCOUNT_CHECK_TICKETS_TABLE]: ["ticket", "session_hash", "email_key", "marker_id", "hash_identity"],
  [ACCOUNT_PASSWORD_TICKETS_TABLE]: ["ticket", "session_hash", "email_key", "marker_id", "hash_identity"],
  // Story 1.19 (build 3, D-15): a new access token's check, whose email entries name, and a token's hash.
  [ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE]: ["ticket", "session_hash", "email_key", "marker_id", "hash_identity"],
  [ACCESS_TOKENS_TABLE]: ["hash"],
  [INVITATIONS_TABLE]: ["secret_hash"],
  [INVITATION_PROJECTS_TABLE]: ["invitation_hash"],
  [PASSWORD_RESETS_TABLE]: ["secret_hash"],
  setup_code: ["fingerprint"],
  setup_code_replaced: ["fingerprint"],
  setup_tickets: ["ticket", "fingerprint"],
  [ADMIN_RECOVERY_CURRENT_TABLE]: ["fingerprint"],
  [ADMIN_RECOVERY_REPLACED_TABLE]: ["fingerprint"],
  [ADMIN_RECOVERY_USED_TABLE]: ["fingerprint"],
  [DEPLOYMENT_KEY_TABLE]: ["fingerprint"],
  // Story 1.15 (D-10, D-15): a saved secret's ciphertext and its last 4 characters.
  [SETTINGS_SECRETS_TABLE]: ["ciphertext", "last4"],
  // Story 1.17 (spec 4, D-5): a typed email waits here for seconds, and no entry names one with no account.
  // One that has an account is named by its entries by design, so `addStoredSecrets` leaves those out.
  [EMAIL_WAITING_TABLE]: ["email"],
};

/**
 * Tables with no secret-bearing column, each with the reason. (The other columns of the tables
 * above are ids, names, emails, roles, network addresses, counts, times and flags, which an entry
 * may name by design, or public identifiers: `invitations.link_id` and `password_resets.link_id` are
 * the public link ids an administrator's page shows, `two_step_setups.setup_id` grants nothing
 * without the session and a code, and `signin_identity.installation_id` is in every cookie's name.)
 */
const NO_SECRET_TABLES: Record<string, string> = {
  [SETTINGS_TABLE]: "the installation's name, public address and set-up time",
  // Story 1.15 (D-15): whole numbers, a flag and the groups' versions.
  [INSTALLATION_SETTINGS_TABLE]: "the session period, the invitation life, the project-creation flag and the groups' versions",
  // Story 1.19 (build 2, D-15).
  [AGENT_ACCESS_TABLE]: "whether agents may connect, the longest token lifetime in days, and the group's version",
  // Story 1.19 (build 3, D-15).
  [ACCESS_TOKEN_PROJECTS_TABLE]: "the ids of the projects an access token is limited to",
  // Story 1.19 (build 8, D-15): the server writes no token here; the hash is of the request's route and input, never
  // of a token. The identifier is the caller's own, and its field refuses a token with its prefix (build 9;
  // token-operations.test.ts, token-secrets.test.ts); one written without it is not recognised.
  [ACCESS_TOKEN_OPERATIONS_TABLE]: "an access token's id or an account's, its operation identifiers, a hash of each request, and the change's own reply",
  [TEST_CHANGES_TABLE]: "the actors of the test route's changes, in the test build only",
  // Story 1.17 (spec 1, D-19): the key is a row of `settings_secrets`; the last failure is an outcome and a status (D-3).
  // Story 1.18 (spec 2, D-13): the password is a row of `settings_secrets`.
  [EMAIL_SMTP_TABLE]: "the mail server's host, port, encryption and user name, which entries name by design",
  [EMAIL_SETTINGS_TABLE]: "the email service, the sender address, the group's version, times, and the last failure's outcome, status and step",
  // Story 1.17 (spec 2, D-6): what was counted, never a message, a recipient or a key.
  [EMAIL_SENDS_TABLE]: "the time, the kind and the account id of each message counted",
  [EMAIL_LIMIT_NOTES_TABLE]: "which message limit was last logged, and when",
  // Story 1.17 (spec 5, D-6): a "Forgot password" request counted, never the email typed.
  [EMAIL_REQUESTS_TABLE]: "network address keys, which entries name by design (D-5), and times",
  [PROJECTS_TABLE]: "project ids, names, creators, active work scopes and times",
  [PROJECT_MEMBERS_TABLE]: "memberships: ids, roles, adders and times",
  [MARKER_FLOORS_TABLE]: "an account id and a time",
  [ADDRESS_FAILURES_TABLE]: "network address keys, which entries name by design (D-5), and times",
  setup_failures_by_address: "network address keys and counts",
  setup_failures: "times only",
  [META_TABLE]: "the data format and times",
  [ALARM_FAILURES_TABLE]: "alarm kinds and how often each failed in a row",
  [ALARM_SCHEDULE_TABLE]: "alarm kinds and due times",
};

/**
 * Every other column of every table, the log tables' included: with `SECRET_COLUMNS` exactly what
 * `PRAGMA table_xinfo` answers (story 1.19, build 6). A new column fails until it is put here or there: here only
 * when it can hold no password, key, token, code or link, nor anything made from one.
 */
const OTHER_COLUMNS: Record<string, string> = {
  activity_log:
    "id at last_at kind group_name actor_kind actor_id actor_name actor_email actor_via subject_id subject_name subject_email " +
    "project_id project_name network_address count failure_key detail",
  activity_failure_accounts: "entry_id account_id name email count",
  [META_TABLE]: "id format_version created_at last_stop_at",
  [ALARM_FAILURES_TABLE]: "kind failures",
  [ALARM_SCHEDULE_TABLE]: "kind due_at",
  [DEPLOYMENT_KEY_TABLE]: "id stored_at",
  [USERS_TABLE]:
    "id email name role active version last_signed_in_at reset_notice_by reset_notice_at two_step_offer two_step_required " +
    "password_algorithm password_n password_r password_p password_key_length created_at",
  [SETTINGS_TABLE]: "id installation_name public_address set_up_at",
  setup_code: "id",
  setup_code_replaced: "replaced_at",
  setup_failures_by_address: "address failures last_failure_at",
  setup_failures: "id at",
  setup_tickets: "expires_at",
  [INSTALLATION_SETTINGS_TABLE]:
    "id installation_version sign_in_version maps_version session_idle_minutes invitation_days standard_users_create require_two_step",
  [SETTINGS_SECRETS_TABLE]: "name saved_at saved_by saved_by_name",
  [EMAIL_SETTINGS_TABLE]: "id version service sender verified_at accepted_at last_failure_at last_failure",
  [EMAIL_SMTP_TABLE]: "id host port encryption user",
  [EMAIL_SENDS_TABLE]: "id at kind account_id",
  [EMAIL_LIMIT_NOTES_TABLE]: "limit_key noted_at",
  [EMAIL_WAITING_TABLE]: "id kind account_id issuer_id issuer_name address made_at due_at attempts claimed started_at link_id version",
  [EMAIL_REQUESTS_TABLE]: "id address at",
  [AGENT_ACCESS_TABLE]: "id version enabled max_days",
  [IDENTITY_TABLE]: "id installation_id",
  [SESSIONS_TABLE]: "user_id signed_in_at last_used_at expires_at ref",
  [SESSION_ROTATIONS_TABLE]: "until",
  [SESSIONS_DEACTIVATED_TABLE]: "user_id until",
  [SESSION_DETAILS_TABLE]: "device address city country",
  [MARKER_FLOORS_TABLE]: "account_id not_before",
  [EMAIL_FAILURES_TABLE]: "failures last_failure_at clears_at",
  [MARKER_FAILURES_TABLE]: "failures last_failure_at clears_at",
  [ADDRESS_FAILURES_TABLE]: "id address at clears_at",
  [TICKETS_TABLE]: "user_id address_failure_id expires_at",
  [PENDING_TABLE]: "user_id address_failure_id expires_at",
  [SIGNIN_RUNS_TABLE]: "expires_at",
  [PENDING_ADDRESSES_TABLE]: "address expires_at",
  [PASSWORD_RESETS_TABLE]: "link_id account_id source issuer_id issuer_name issuer_via issued_at expires_at used_at cancelled_at",
  [PROJECTS_TABLE]: "id name created_by created_by_name created_via created_at scope_id scope_name scope_state scope_started_by scope_started_by_name scope_started_at " +
    "last_activity_at",
  [PROJECT_MEMBERS_TABLE]: "project_id account_id role version added_by added_by_name added_via added_at",
  [INVITATIONS_TABLE]: "link_id email name role inviter_id inviter_name inviter_via issued_at expires_at cancelled_at",
  [INVITATION_PROJECTS_TABLE]: "project_id role",
  [TWO_STEP_TABLE]: "account_id last_step turned_on_at",
  [TWO_STEP_SETUPS_TABLE]: "account_id setup_id expires_at",
  [RECOVERY_CODES_TABLE]: "account_id made_at",
  [ACCOUNT_CHECK_TICKETS_TABLE]: "account_id address_failure_id purpose expires_at",
  [ACCOUNT_PASSWORD_TICKETS_TABLE]: "account_id address_failure_id expires_at",
  // The email is the account's own, which entries name.
  [ACCOUNT_ACCESS_TOKEN_TICKETS_TABLE]: "account_id address_failure_id email expires_at",
  [ACCESS_TOKENS_TABLE]: "id account_id name kind reach created_at expires_at last_used_at shortened_at ended_at ended_reason",
  [ACCESS_TOKEN_PROJECTS_TABLE]: "token_id project_id",
  [ACCESS_TOKEN_OPERATIONS_TABLE]: "caller operation_id request_hash result until",
  [TEST_CHANGES_TABLE]: "id actor",
  [ADMIN_RECOVERY_CURRENT_TABLE]: "id email expires_at",
  [ADMIN_RECOVERY_REPLACED_TABLE]: "replaced_at",
  [ADMIN_RECOVERY_USED_TABLE]: "account_id used_at",
};

/** Secret-bearing columns none of the flows writes, each for the reason given. */
const NOT_WRITTEN_BY_THE_FLOWS: readonly string[] = [
  // No account is deactivated in the flows.
  `${SESSIONS_DEACTIVATED_TABLE}.token_hash`,
  // The set-up code is never replaced.
  "setup_code_replaced.fingerprint",
  // Only one administrator recovery code is used, so none is replaced.
  `${ADMIN_RECOVERY_REPLACED_TABLE}.fingerprint`,
];

// --- The search set -------------------------------------------------------------------------------

/**
 * The kinds whose values are a test map key's, or a test service key's (story 1.17), last 4 characters
 * (story 1.15, D-15), both made by `madeMapsKey`: as the flow adds
 * them, and as the triggers capture `settings_secrets.last4`. Only these may be shorter than 6.
 */
const MAP_KEY_LAST4_KINDS: readonly string[] = ["last 4 characters of map key", "last 4 characters of email service key", `stored ${SETTINGS_SECRETS_TABLE}.last4`];

/** Values to search for, each with the kind of secret it is; the kind is all a failure prints. */
class SearchSet {
  /** Each value with the first kind it was added as (a stored hash can also be a secret's SHA-256). */
  readonly kinds = new Map<string, string>();
  /** Every kind ever added, including those whose value was already in the set under another kind. */
  private readonly offered = new Set<string>();

  add(kind: string, value: string): void {
    // An empty value would match everything; a value shorter than a six-digit code could match by chance,
    // except a test map key's last 4 characters, which hold a `~` no other log text has (D-15). Nothing is
    // stored of the last characters of a mail server's password (story 1.18, D-7): an empty text, left out.
    if (value === "" && kind === `stored ${SETTINGS_SECRETS_TABLE}.last4`) return;
    const mapKeyLast4 = MAP_KEY_LAST4_KINDS.includes(kind) && value.length === 4 && value.includes("~");
    if (value.length < 6 && !mapKeyLast4) throw new Error(`The search set was given a value of ${value.length} characters for ${kind}.`);
    this.offered.add(kind);
    // The value as it reads inside JSON text and in a URL, when either differs from it.
    for (const form of [value, JSON.stringify(value).slice(1, -1), encodeURIComponent(value)]) {
      if (!this.kinds.has(form)) this.kinds.set(form, kind);
    }
  }

  /** The value, its SHA-256 hex, and the normalised form and its SHA-256 hex when it differs. */
  async addWithHash(kind: string, value: string, normalised?: string | null): Promise<void> {
    this.add(kind, value);
    this.add(`SHA-256 of ${kind}`, await sha256Hex(value));
    if (normalised != null && normalised !== value) {
      this.add(`${kind}, normalised`, normalised);
      this.add(`SHA-256 of ${kind}, normalised`, await sha256Hex(normalised));
    }
  }

  /** A password: itself, normalised (NFKC), each one's SHA-256 hex, and its first 12 characters. */
  async addPassword(kind: string, password: string): Promise<void> {
    await this.addWithHash(kind, password, normalisePassword(password));
    this.add(`first 12 characters of ${kind}`, password.slice(0, 12));
  }

  /** Every cookie value a reply sets, by the cookie's kind; cleared cookies (empty values) are skipped. */
  async addCookies(response: Response): Promise<void> {
    for (const cookie of setCookiesOf(response)) {
      if (!cookie.value) continue;
      const rest = cookie.name.slice(COOKIE_PREFIX.length);
      const kind = rest.startsWith("m-") ? "marker cookie" : rest.startsWith("p-") ? "pending cookie" : "session cookie";
      await this.addWithHash(kind, cookie.value);
    }
  }

  has(kind: string): boolean {
    return this.offered.has(kind);
  }
}

/** A password made at run time: 32 random characters, so its first 12 are random too. */
function madePassword(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(24)));
}

/**
 * A made-up Google Maps key (story 1.15, D-15): 39 characters, random base64url with a `~` among its
 * last 4, so neither the key nor its last 4 characters can match other log text by chance.
 */
function madeMapsKey(): string {
  const random = (bytes: number) => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
  return `${random(30).slice(0, 36)}~${random(3).slice(0, 2)}`;
}

/** A made-up two-step recovery code as a person might type it: four groups of four, in upper case. */
function madeRecoveryCode(): string {
  const code = [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => RECOVERY_CODE_ALPHABET[byte & 31]).join("");
  return code.toUpperCase().match(/.{4}/gu)!.join("-");
}

/** A throwaway administrator recovery code of 24 symbols, made here at run time. */
function throwawayRecoveryCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => RECOVERY_SYMBOLS[byte & 31]).join("");
}

/**
 * A request sent and answered: its status, and for a refusal its error code, checked (a failure shows
 * only the status and the error code), and its cookies added to the set.
 */
async function sent(search: SearchSet, what: string, request: Promise<Response>, refusal?: { status: number; code: string }): Promise<Response> {
  const response = await request;
  const code = response.status === 200 ? null : (((await response.clone().json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code ?? "no error code");
  if (response.status !== (refusal?.status ?? 200) || (refusal && code !== refusal.code)) {
    throw new Error(`${what} answered ${response.status} (${code ?? "no error"}), not ${refusal ? `${refusal.status} (${refusal.code})` : 200}.`);
  }
  await search.addCookies(response);
  return response;
}

function secretOfLink(link: string): string {
  return link.slice(link.indexOf("#") + 1);
}

/** The lists above, as the check reads them; the planted test gives it others. */
const CLASSIFIED = { secret: SECRET_COLUMNS, other: OTHER_COLUMNS, noSecret: Object.keys(NO_SECRET_TABLES) };

/**
 * What the lists and the stored tables disagree about, each by its table and column: a table or column that is new,
 * one that is gone, and one that is classified twice. `table_xinfo` also names generated columns.
 */
function columnFaults(sql: SqlStorage, { secret, other, noSecret }: typeof CLASSIFIED = CLASSIFIED): string[] {
  const tables = sql
    .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .toArray()
    .map((row) => row.name)
    .filter((name) => !name.startsWith("sqlite_") && !name.startsWith("_cf_"));
  const classified = [...Object.keys(secret), ...noSecret, ...LOG_TABLES];
  const faults: string[] = [];
  for (const table of new Set([...classified, ...Object.keys(other), ...tables])) {
    const classes = classified.filter((name) => name === table).length;
    if (classes === 0) faults.push(`${table}: a table not classified`);
    if (classes > 1) faults.push(`${table}: a table classified twice`);
    if (!tables.includes(table)) faults.push(`${table}: no such table`);
    if (classes === 0 || !tables.includes(table)) continue;
    const secrets = secret[table] ?? [];
    const others = other[table]?.split(" ") ?? [];
    const present = sql.exec<{ name: string }>(`PRAGMA table_xinfo(${table})`).toArray().map((row) => row.name);
    faults.push(...present.filter((column) => !secrets.includes(column) && !others.includes(column)).map((column) => `${table}.${column}: a column not classified`));
    faults.push(...[...secrets, ...others].filter((column) => !present.includes(column)).map((column) => `${table}.${column}: no such column`));
    faults.push(...secrets.filter((column) => others.includes(column)).map((column) => `${table}.${column}: a column classified twice`));
  }
  return faults;
}

/**
 * Before the flows: checks every table and column the object holds is classified, then creates the test-only
 * capture table and, on each secret-bearing table, AFTER INSERT and AFTER UPDATE triggers that copy each
 * listed column's new value into it.
 */
async function captureSecretColumns(installed: Installed): Promise<void> {
  const faults = await runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const found = columnFaults(sql);
    if (found.length > 0) return found;
    sql.exec(`CREATE TABLE IF NOT EXISTS ${CAPTURE_TABLE} (kind TEXT NOT NULL, value TEXT NOT NULL)`);
    for (const [table, columns] of Object.entries(SECRET_COLUMNS)) {
      const copies = columns
        .map((column) => `INSERT INTO ${CAPTURE_TABLE} (kind, value) SELECT 'stored ${table}.${column}', NEW.${column} WHERE NEW.${column} IS NOT NULL;`)
        .join(" ");
      for (const event of ["INSERT", "UPDATE"]) {
        sql.exec(`CREATE TRIGGER IF NOT EXISTS test_capture_${table}_${event.toLowerCase()} AFTER ${event} ON ${table} BEGIN ${copies} END`);
      }
    }
    return found;
  });
  expect(faults, "tables and columns, classified as secret-bearing or not").toEqual([]);
}

/** After the flows: every value the triggers captured, and every value stored now, added to the set. */
async function addStoredSecrets(installed: Installed, search: SearchSet): Promise<void> {
  const values = await runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const rows = sql.exec<{ kind: string; value: SqlStorageValue }>(`SELECT kind, value FROM ${CAPTURE_TABLE}`).toArray();
    for (const [table, columns] of Object.entries(SECRET_COLUMNS)) {
      for (const column of columns) {
        rows.push(...sql.exec<{ kind: string; value: SqlStorageValue }>(`SELECT 'stored ${table}.${column}' AS kind, ${column} AS value FROM ${table} WHERE ${column} IS NOT NULL`).toArray());
      }
    }
    return rows.map((row) => ({ kind: row.kind, value: String(row.value) }));
  });
  for (const { kind, value } of values) if (!(kind === `stored ${EMAIL_WAITING_TABLE}.email` && ACCOUNT_EMAILS.includes(value))) search.add(kind, value);
}

// --- The search -----------------------------------------------------------------------------------

interface Finding {
  table: string;
  column: string;
  rowId: number;
  kind: string;
}

/** Whether `text` holds `value`: as a substring, or a six-digit code only as a whole token. */
function holds(text: string, value: string): boolean {
  if (!SIX_DIGITS.test(value)) return text.includes(value);
  return new RegExp(`(?<![A-Za-z0-9])${value}(?![A-Za-z0-9])`).test(text);
}

/**
 * Every text column of every row of both log tables that holds a value of the set: the table, the
 * column, the row id and the secret's kind, never the value. Also answers how many rows it read.
 */
async function logFindings(installed: Installed, search: SearchSet): Promise<{ findings: Finding[]; rows: Record<string, number> }> {
  const stored = await runInDurableObject(installed.stub, (_instance, state) =>
    LOG_TABLES.map((table) => ({ table, rows: state.storage.sql.exec<Record<string, SqlStorageValue>>(`SELECT rowid AS row_id, * FROM ${table}`).toArray() })),
  );
  const findings: Finding[] = [];
  const rows: Record<string, number> = {};
  for (const { table, rows: tableRows } of stored) {
    rows[table] = tableRows.length;
    for (const row of tableRows) {
      for (const [column, text] of Object.entries(row)) {
        if (column === "row_id" || typeof text !== "string") continue;
        for (const [value, kind] of search.kinds) {
          if (holds(text, value)) findings.push({ table, column, rowId: Number(row.row_id), kind });
        }
      }
    }
  }
  return { findings, rows };
}

function entriesOf(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function accountIdOf(installed: Installed, email: string): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ id: string }>(`SELECT id FROM ${USERS_TABLE} WHERE email = ?`, email).one().id);
}

// --- The flows ------------------------------------------------------------------------------------

describe("no secret in the log (D-1, D-15; criterion 11)", () => {
  it("Secrets and Not empty: after every secret-bearing flow, no text column of either log table holds any value of the search set, and the log holds each flow's entries", { timeout: 300_000 }, async () => {
    const installed = installationFor("activity-secrets:flows");
    const search = new SearchSet();
    const env = installed.env;

    const deploymentKey = env.DEPLOYMENT_KEY;
    if (typeof deploymentKey !== "string" || deploymentKey.length === 0) throw new Error("The server tests' deployment key binding is missing.");
    await search.addWithHash("deployment key", deploymentKey);
    await captureSecretColumns(installed);

    // 1. Set-up with its code.
    const danaPassword = madePassword();
    // Entered in groups of four with spaces, so the entered, made and normalised forms all differ.
    const enteredSetupCode = installed.setupCode.toLowerCase().match(/.{1,4}/gu)!.join(" ");
    await search.addWithHash("set-up code", installed.setupCode, normaliseSetupCode(installed.setupCode));
    await search.addWithHash("set-up code as entered", enteredSetupCode, normaliseSetupCode(enteredSetupCode));
    await search.addPassword("set-up password", danaPassword);
    await sent(
      search,
      "Set-up",
      post(env, SETUP_PATH, { code: enteredSetupCode, installationName: "Acme Security", name: DANA.name, email: DANA.email, password: danaPassword }, { address: ORIGIN_ADDRESS.setup }),
    );
    const danaId = await accountIdOf(installed, DANA.email);

    // 2. A sign-in.
    const signedIn = await sent(search, "Sign-in", signIn(env, DANA.email, danaPassword, { address: ORIGIN_ADDRESS.signIn }));
    let dana = jarFrom(signedIn);

    // 3. A failed sign-in with another password.
    const wrongPassword = madePassword();
    await search.addPassword("wrong password", wrongPassword);
    await sent(search, "Sign-in with another password", signIn(env, DANA.email, wrongPassword, { address: ORIGIN_ADDRESS.failed }), { status: 401, code: "signin_failed" });

    // 4. A failed sign-in with an unknown email (in mixed case, so its normalised form differs).
    const unknownEmail = `Nobody.${toHex(crypto.getRandomValues(new Uint8Array(6)))}@Elsewhere.test`;
    await search.addWithHash("unknown email", unknownEmail, normaliseEmail(unknownEmail));
    const unknownPassword = madePassword();
    await search.addPassword("password entered with the unknown email", unknownPassword);
    await sent(search, "Sign-in with an unknown email", signIn(env, unknownEmail, unknownPassword, { address: ORIGIN_ADDRESS.failed }), { status: 401, code: "signin_failed" });
    search.add("the unknown email's HMAC key (emailKey)", await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.emailKey(unknownEmail)));

    // 5. Two-step set-up with the deployment key (the Worker passes its binding), a sign-in with a
    //    code, one with a recovery code, then renewing the codes.
    const on = await turnedOnByRoutes(env, dana, danaPassword);
    // The confirm gave this browser a fresh marker, the earlier one ended (story 1.16, D-21).
    dana = on.cookies;
    for (const [name, value] of Object.entries(dana)) if (name.startsWith(`${COOKIE_PREFIX}m-`)) await search.addWithHash("marker cookie", value);
    await search.addWithHash("two-step secret", on.secretText, on.secretText.toLowerCase());
    search.add("two-step secret as hex", toHex(on.secret));
    search.add("two-step secret as base64", toBase64(on.secret));
    await search.addWithHash("two-step authenticator address", String(on.reply.otpauthUri));
    await search.addWithHash("two-step code", on.confirmCode);
    for (const code of on.recoveryCodes) await search.addWithHash("recovery code as shown", code, normaliseRecoveryCode(code));

    // A wrong code and a wrong recovery code at the second step (D-3), then the right code, all on one
    // pending sign-in: each sign-in's first step and each wrong code raise the email's count, and
    // separate pending sign-ins would reach its fifth failure and a wait before the right code. Sent
    // from the browser already signed in, so its marker and session hash reach the ticket and pending rows.
    // The page's name for the password submit (SCRUM-293), stored only as its hash.
    const run = "5c".repeat(16);
    await search.addWithHash("sign-in run", run);
    const pendingForCode = await sent(search, "Two-step sign-in, first step", post(env, SIGN_IN_PATH, { email: DANA.email, password: danaPassword, run }, { cookies: dana, address: ORIGIN_ADDRESS.twoStep }));
    const pendingJar = jarFrom(pendingForCode, dana);
    const wrongCode = await wrongCodeLive(on.secret);
    await search.addWithHash("wrong two-step code", wrongCode);
    await sent(
      search,
      "Second step with a wrong code",
      post(env, SECOND_STEP_PATH, { method: "code", code: wrongCode }, { cookies: pendingJar, address: ORIGIN_ADDRESS.wrongSecondStep }),
      { status: 401, code: "second_step_code_wrong" },
    );
    let wrongRecovery = madeRecoveryCode();
    while (on.recoveryCodes.some((code) => normaliseRecoveryCode(code) === normaliseRecoveryCode(wrongRecovery))) wrongRecovery = madeRecoveryCode();
    await search.addWithHash("wrong recovery code as entered", wrongRecovery, normaliseRecoveryCode(wrongRecovery));
    await sent(
      search,
      "Second step with a wrong recovery code",
      post(env, SECOND_STEP_PATH, { method: "recovery", code: wrongRecovery }, { cookies: pendingJar, address: ORIGIN_ADDRESS.wrongSecondStep }),
      { status: 401, code: "second_step_recovery_code_wrong" },
    );

    const signInCode = await on.codes.next();
    await search.addWithHash("two-step code", signInCode);
    const withCode = await sent(
      search,
      "Second step with a code",
      post(env, SECOND_STEP_PATH, { method: "code", code: signInCode }, { cookies: pendingJar, address: ORIGIN_ADDRESS.twoStep }),
    );
    dana = jarFrom(withCode, pendingJar);

    const pendingForRecovery = await sent(search, "Two-step sign-in, first step again", signIn(env, DANA.email, danaPassword, { address: ORIGIN_ADDRESS.twoStep }));
    const enteredRecovery = on.recoveryCodes[0]!.toUpperCase();
    await search.addWithHash("recovery code as entered", enteredRecovery, normaliseRecoveryCode(enteredRecovery));
    await sent(
      search,
      "Second step with a recovery code",
      post(env, SECOND_STEP_PATH, { method: "recovery", code: enteredRecovery }, { cookies: jarFrom(pendingForRecovery), address: ORIGIN_ADDRESS.twoStep }),
    );

    // A second step that never comes (SCRUM-345): a sign-out on the pending cookie ends it, with its entry.
    const abandoned = await sent(search, "Two-step sign-in, never completed", signIn(env, DANA.email, danaPassword, { address: ORIGIN_ADDRESS.twoStep }));
    await sent(search, "Sign-out before the second step", signOut(env, { cookies: jarFrom(abandoned) }));

    const renewCode = await on.codes.next();
    await search.addWithHash("two-step code", renewCode);
    const renewed = await sent(search, "Renewing recovery codes", post(env, TWO_STEP_RECOVERY_CODES_PATH, { accountId: danaId, password: danaPassword, code: renewCode }, { cookies: dana }));
    const { recoveryCodes: renewedCodes } = (await renewed.json()) as { recoveryCodes: string[] };
    for (const code of renewedCodes) await search.addWithHash("renewed recovery code", code, normaliseRecoveryCode(code));

    // 6. An invitation issued (with a project, so its project rows are searched too) and accepted.
    const created = await sent(search, "Project", post(env, ROUTES.projectCreate.path, { accountId: danaId, name: "Head office", scopeName: "Initial design" }, { cookies: dana }));
    const { project } = (await created.json()) as { project: { id: string } };
    const invitation = await sent(
      search,
      "Invitation",
      post(env, ROUTES.invite.path, { accountId: danaId, email: ROBIN.email, name: ROBIN.name, role: "standard", projects: [{ projectId: project.id, role: "viewer" }] }, { cookies: dana }),
    );
    const { link: invitationLink } = (await invitation.json()) as { link: string };
    const invitationSecret = secretOfLink(invitationLink);
    await search.addWithHash("invitation link", invitationLink);
    await search.addWithHash("invitation secret", invitationSecret);
    const robinPassword = madePassword();
    await search.addPassword("invitee's password", robinPassword);
    await sent(search, "Acceptance", post(env, ROUTES.acceptInvite.path, { secret: invitationSecret, name: ROBIN.name, password: robinPassword }, { address: ORIGIN_ADDRESS.accept }));
    const robinId = await accountIdOf(installed, ROBIN.email);

    // 7. A reset link issued and used.
    const issued = await sent(search, "Reset link", post(env, ROUTES.accountResetLink.path, { accountId: danaId, userId: robinId }, { cookies: dana }));
    const { link: resetLink } = (await issued.json()) as { link: string };
    const resetSecret = secretOfLink(resetLink);
    await search.addWithHash("reset link", resetLink);
    await search.addWithHash("reset secret", resetSecret);
    const resetPassword = madePassword();
    await search.addPassword("password set with the reset link", resetPassword);
    await sent(search, "Reset link use", post(env, ROUTES.resetLinkUse.path, { secret: resetSecret, password: resetPassword }, { address: ORIGIN_ADDRESS.reset }));

    // 8. A password change.
    // With full-width letters, which NFKC changes, so the normalised form is a different value.
    const changedPassword = `${madePassword()}\uFF30\uFF57`;
    await search.addPassword("changed password", changedPassword);
    const changed = await sent(
      search,
      "Password change",
      post(env, ROUTES.accountPassword.path, { accountId: danaId, currentPassword: danaPassword, newPassword: changedPassword }, { cookies: dana }),
    );
    dana = jarFrom(changed, dana);

    // 8a. An access token made and revoked, after one refused for a wrong password (story 1.19, build 3). The set
    //     holds the token, its first and last 8 random characters and its hash.
    await sent(search, "Agent access", post(env, ROUTES.settingsAgentAccess.path, { accountId: danaId, version: 1, enabled: true, maxDays: 365 }, { cookies: dana }));
    const newToken = { accountId: danaId, name: "Claude on my laptop", kind: "draft", projects: "all", expiresInDays: 90 };
    const notThePassword = madePassword();
    await search.addPassword("wrong password for an access token", notThePassword);
    await sent(search, "Access token, wrong password", post(env, ROUTES.accessTokenCreate.path, { ...newToken, currentPassword: notThePassword }, { cookies: dana }), {
      status: 403,
      code: "account_password_wrong",
    });
    const tokenMade = await sent(search, "Access token", post(env, ROUTES.accessTokenCreate.path, { ...newToken, currentPassword: changedPassword }, { cookies: dana }));
    const { token, entry: tokenEntry } = (await tokenMade.json()) as { token: string; entry: { id: string } };
    await search.addWithHash("access token", token);
    search.add("first characters of access token", token.slice("ssat_".length).slice(0, 8));
    search.add("last characters of access token", token.slice(-8));
    await sent(search, "Access token revoked", post(env, ROUTES.accessTokenRevoke.path, { accountId: danaId, tokenId: tokenEntry.id }, { cookies: dana }));

    // 8b. A Google Maps key saved, replaced, removed and saved again (story 1.15, spec 5; D-15): the
    //     Worker passes its deployment key with each key; the removal sends none. Each key, its SHA-256
    //     and its last 4 characters join the set, and each ciphertext as stored after its save (the
    //     triggers also capture every ciphertext and last 4 written).
    const mapsChanges: string[] = [];
    let mapsVersion = 1;
    for (const googleMapsKey of [madeMapsKey(), madeMapsKey(), null, madeMapsKey()]) {
      if (googleMapsKey !== null) {
        await search.addWithHash("map key", googleMapsKey);
        search.add("last 4 characters of map key", googleMapsKey.slice(-4));
      }
      const mapsSaved = await sent(search, "Maps save", post(env, ROUTES.settingsMaps.path, { accountId: danaId, version: mapsVersion, googleMapsKey }, { cookies: dana }));
      const reply = (await mapsSaved.json()) as { maps: { version: number }; changes: { change: string }[] };
      mapsVersion = reply.maps.version;
      mapsChanges.push(...reply.changes.map((change) => change.change));
      if (googleMapsKey !== null) {
        const ciphertext = await runInDurableObject(installed.stub, (_instance, state) =>
          state.storage.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`).one().ciphertext,
        );
        search.add("map key ciphertext", ciphertext);
      }
    }
    expect(mapsChanges).toEqual(["saved", "replaced", "removed", "saved"]);

    // 8c. An email service key saved, replaced, removed with email turned off, and saved again (story
    //     1.17, spec 1), searched for as the map key is.
    const emailChanges: string[] = [];
    let emailVersion = 1;
    for (const key of [madeMapsKey(), madeMapsKey(), null, madeMapsKey()]) {
      if (key !== null) {
        await search.addWithHash("email service key", key);
        search.add("last 4 characters of email service key", key.slice(-4));
      }
      const values = key === null ? { service: "off" } : { service: "resend", sender: "survey@acme.test", key };
      const emailSaved = await sent(search, "Email save", post(env, ROUTES.settingsEmail.path, { accountId: danaId, version: emailVersion, ...values }, { cookies: dana }));
      const reply = (await emailSaved.json()) as { email: { version: number }; changes: { change?: string }[] };
      emailVersion = reply.email.version;
      emailChanges.push(...reply.changes.flatMap((change) => change.change ?? []));
      if (key !== null) {
        const ciphertext = await runInDurableObject(installed.stub, (_instance, state) =>
          state.storage.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'email_service_key'`).one().ciphertext,
        );
        search.add("email service key ciphertext", ciphertext);
      }
    }
    expect(emailChanges).toEqual(["saved", "replaced", "removed", "saved"]);

    // 8c2. A mail server's password saved, sent with, replaced and removed (story 1.18, specs 2 and 3), then the service key
    //      saved again for the flows after it.
    const passwordChanges: string[] = [];
    const lastKey = madeMapsKey();
    await search.addWithHash("email service key", lastKey);
    search.add("last 4 characters of email service key", lastKey.slice(-4));
    const mailPort = await listen("tls");
    const smtp = { service: "smtp", sender: "survey@acme.test", host: "localhost", port: mailPort, encryption: "tls", user: "mailer" };
    const passwords = [madePassword(), madePassword()];
    for (const password of passwords) {
      await search.addPassword("mail server password", password);
      for (const sentAs of [password, `\0${smtp.user}\0${password}`]) await search.addWithHash("mail server password as sent", btoa(sentAs));
    }
    for (const values of [...passwords.map((password) => ({ ...smtp, password })), { service: "resend", sender: "survey@acme.test", key: lastKey }]) {
      const smtpSaved = await sent(search, "Mail server save", post(env, ROUTES.settingsEmail.path, { accountId: danaId, version: emailVersion, ...values }, { cookies: dana }));
      const reply = (await smtpSaved.json()) as { email: { version: number }; changes: { setting: string; change?: string }[] };
      emailVersion = reply.email.version;
      passwordChanges.push(...reply.changes.flatMap(({ setting, change }) => (setting === "email_smtp_password" && change ? [change] : [])));
      if (values.service === "smtp") {
        const ciphertext = await runInDurableObject(installed.stub, (_instance, state) =>
          state.storage.sql.exec<{ ciphertext: string }>(`SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'email_smtp_password'`).one().ciphertext,
        );
        search.add("mail server password ciphertext", ciphertext);
        // A test message refused with the password in the reply, one accepted, then the sign-in refused later,
        // which stops email (story 1.18, spec 3).
        const { password } = values as { password: string };
        const reply = `no ${password}, ${btoa(password)}, ${btoa(`\0${smtp.user}\0${password}`)}`;
        for (const [rules, outcome] of [[{ auth: { reply: `454 ${reply}\r\n` } }, "refused"], [{}, "accepted"], [{ auth: { reply: `535 ${reply}\r\n` } }, "refused"]] as const) {
          await setRules(mailPort, rules);
          const tested = await sent(search, "Test message by SMTP", post(env, ROUTES.settingsEmailTest.path, { accountId: danaId, version: emailVersion }, { cookies: dana }));
          expect(((await tested.json()) as { outcome: string }).outcome).toBe(outcome);
        }
      }
    }
    expect(passwordChanges).toEqual(["saved", "replaced", "removed"]);

    // 8d. A reset link sent by the email job, asked for through "Forgot password" with a known email and
    //     with one typed that has no account (story 1.17, specs 4 and 5). The object's email clock is set
    //     two hours ahead first, so the request's wake-up lies hours away and the test runs the job itself,
    //     2 seconds later on that clock; the run leaves nothing scheduled.
    await testMessageAccepted(await sent(search, "Test message that makes email work", post(env, ROUTES.settingsEmailTest.path, { accountId: danaId, version: emailVersion }, { cookies: dana })));
    const typedEmail = `nobody.${toHex(crypto.getRandomValues(new Uint8Array(6)))}@elsewhere.test`;
    await search.addWithHash("typed email with no account", typedEmail);
    const earlierMessages = (await messagesTo(ROBIN.email)).length;
    const emailClock = { now: Date.now() + 2 * 60 * MINUTE };
    let realOutside: Installation["email"]["outside"] | null = null;
    await runInDurableObject(installed.stub, (instance: Installation) => {
      realOutside = instance.email.outside;
      instance.email.outside = { ...instance.email.outside, clock: { ...instance.email.outside.clock, now: () => emailClock.now } };
    });
    for (const email of [typedEmail, ROBIN.email]) await sent(search, "Forgot password", post(env, ROUTES.passwordForgot.path, { email }, { address: ORIGIN_ADDRESS.reset }));
    emailClock.now += 2_000;
    // The run, then the object's own clock again for every later step.
    await runInDurableObject(installed.stub, async (instance: Installation) => {
      try {
        await instance.emailJob.run();
      } finally {
        if (realOutside) instance.email.outside = realOutside;
      }
    });
    const emailedMessages = await messagesTo(ROBIN.email);
    expect(emailedMessages.length, "reset messages sent by the job").toBe(earlierMessages + 1);
    const emailedLink = /^\S+\/reset#\S+$/m.exec(String(emailedMessages.at(-1)!.body.text))?.[0];
    if (!emailedLink) throw new Error("The emailed message holds no reset link.");
    await search.addWithHash("emailed reset link", emailedLink);
    await search.addWithHash("emailed reset secret", secretOfLink(emailedLink));

    // 8d2. An invitation emailed (story 1.17, spec 6): its secret goes back in the request's body and out
    //      in the message to the stand-in service, never into the log.
    const invitee = { email: `invited.${toHex(crypto.getRandomValues(new Uint8Array(6)))}@acme.test`, name: "Ivy Invited" };
    const toEmail = await sent(search, "Invitation to email", post(env, ROUTES.invite.path, { accountId: danaId, email: invitee.email, name: invitee.name, role: "standard" }, { cookies: dana }));
    const { link: emailedInvitationLink } = (await toEmail.json()) as { link: string };
    await search.addWithHash("emailed invitation link", emailedInvitationLink);
    await search.addWithHash("emailed invitation secret", secretOfLink(emailedInvitationLink));
    const emailedInvitation = await sent(
      search,
      "Invitation emailed",
      post(env, "/api/v1/invitations/email", { accountId: danaId, secret: secretOfLink(emailedInvitationLink) }, { cookies: dana }),
    );
    expect(((await emailedInvitation.json()) as { outcome: string }).outcome, "the invitation emailed").toBe("accepted");
    expect((await messagesTo(invitee.email)).length, "invitation messages").toBe(1);

    // 8e. A test message sent with the saved key to the stand-in service, then one over the hour's limit
    //     (story 1.17, spec 2), which is the send's only entry.
    const testBody = { accountId: danaId, version: emailVersion };
    await sent(search, "Test message", post(env, ROUTES.settingsEmailTest.path, testBody, { cookies: dana }));
    await runInDurableObject(installed.stub, (instance: Installation) => {
      while (instance.email.claim("test", null, Date.now())) continue;
    });
    await sent(search, "Test message over the limit", post(env, ROUTES.settingsEmailTest.path, testBody, { cookies: dana }), { status: 429, code: "email_limit" });

    // 8f. An owner's notice that cannot be sent (story 1.17, spec 6): a reset link issued for Robin with
    //     email working writes the notice, and the job finds the hour's messages used up on its own clock,
    //     set two hours ahead as in 8d, so it drops the notice with its entry. The link joins the set.
    const noticeClock = { now: Date.now() + 2 * 60 * MINUTE };
    // The object's own clock is put back however the flow ends.
    let outsideBefore: Installation["email"]["outside"] | null = null;
    try {
      await runInDurableObject(installed.stub, (instance: Installation) => {
        outsideBefore = instance.email.outside;
        instance.email.outside = { ...instance.email.outside, clock: { ...instance.email.outside.clock, now: () => noticeClock.now } };
        while (instance.email.claim("test", null, noticeClock.now)) continue;
      });
      const noticeIssue = await sent(search, "Reset link with a notice", post(env, ROUTES.accountResetLink.path, { accountId: danaId, userId: robinId }, { cookies: dana }));
      const { link: noticedLink } = (await noticeIssue.json()) as { link: string };
      await search.addWithHash("reset link of a notice", noticedLink);
      await search.addWithHash("reset secret of a notice", secretOfLink(noticedLink));
      noticeClock.now += 2_000;
      await runInDurableObject(installed.stub, (instance: Installation) => instance.emailJob.run());
    } finally {
      await runInDurableObject(installed.stub, (instance: Installation) => {
        if (outsideBefore) instance.email.outside = outsideBefore;
      });
    }

    // 9. A wrong administrator recovery code, then a use.
    const recoveryCode = throwawayRecoveryCode();
    const recoveryCodeHash = await sha256Hex(normaliseSetupCode(recoveryCode));
    const recoverySecret = JSON.stringify({ v: 1, email: normaliseEmail(DANA.email), codeHash: recoveryCodeHash, expiresAt: Date.now() + 55 * MINUTE });
    await search.addWithHash("administrator recovery code", recoveryCode, normaliseSetupCode(recoveryCode));
    await search.addWithHash("ADMIN_RECOVERY secret", recoverySecret);
    let wrongRecoveryCode = throwawayRecoveryCode();
    while (wrongRecoveryCode === recoveryCode) wrongRecoveryCode = throwawayRecoveryCode();
    const enteredWrong = wrongRecoveryCode.toLowerCase();
    await search.addWithHash("wrong administrator recovery code", enteredWrong, normaliseSetupCode(enteredWrong));
    const recoveryEnv = { ...env, ADMIN_RECOVERY: recoverySecret } as Env;
    await sent(search, "Wrong administrator recovery code", post(recoveryEnv, ROUTES.adminRecoveryRead.path, { code: enteredWrong }, { address: ORIGIN_ADDRESS.recovery }), { status: 403, code: "admin_recovery_code_wrong" });
    const recoveredPassword = madePassword();
    await search.addPassword("password set with the administrator recovery code", recoveredPassword);
    await sent(search, "Administrator recovery use", post(recoveryEnv, ROUTES.adminRecoveryUse.path, { code: recoveryCode, password: recoveredPassword }, { address: ORIGIN_ADDRESS.recovery }));

    await addStoredSecrets(installed, search);

    // The search set holds every kind the spec lists (D-15), so a flow that set nothing cannot pass.
    const kindsWanted = [
      "deployment key",
      "set-up code",
      "set-up password",
      "first 12 characters of set-up password",
      "wrong password",
      "unknown email",
      "unknown email, normalised",
      "the unknown email's HMAC key (emailKey)",
      "session cookie",
      "pending cookie",
      "marker cookie",
      "two-step secret",
      "two-step code",
      "recovery code as shown",
      "recovery code as entered",
      "wrong two-step code",
      "wrong recovery code as entered",
      "wrong recovery code as entered, normalised",
      "set-up code as entered",
      "set-up code as entered, normalised",
      "changed password, normalised",
      "renewed recovery code",
      "invitation link",
      "invitation secret",
      "SHA-256 of invitation secret",
      "reset link",
      "reset secret",
      "SHA-256 of reset secret",
      "changed password",
      "administrator recovery code",
      "SHA-256 of administrator recovery code",
      "wrong administrator recovery code",
      "wrong administrator recovery code, normalised",
      "map key",
      "SHA-256 of map key",
      "last 4 characters of map key",
      "map key ciphertext",
      "email service key",
      "SHA-256 of email service key",
      "last 4 characters of email service key",
      "email service key ciphertext",
      "mail server password",
      "first 12 characters of mail server password",
      "mail server password ciphertext",
      "mail server password as sent",
      "typed email with no account",
      "emailed reset link",
      "emailed reset secret",
      "emailed invitation link",
      "emailed invitation secret",
      "reset link of a notice",
      "reset secret of a notice",
      "access token",
      "first characters of access token",
      "last characters of access token",
      // Every secret-bearing column the flows write, rows made and removed within a request included.
      ...Object.entries(SECRET_COLUMNS)
        .flatMap(([table, columns]) => columns.map((column) => `${table}.${column}`))
        .filter((column) => !NOT_WRITTEN_BY_THE_FLOWS.includes(column))
        .map((column) => `stored ${column}`),
    ];
    expect(kindsWanted.filter((kind) => !search.has(kind)), "kinds of secret missing from the search set").toEqual([]);
    // The SHA-256 hex of each secret D-15 names, and of each normalised form that differs, is in the set
    // too, not only the raw value (pull request 26, review round 1): a column holding only a digest fails.
    const digestsWanted = [
      "deployment key",
      "set-up code",
      "set-up code as entered",
      "set-up code as entered, normalised",
      "set-up password",
      "wrong password",
      "unknown email",
      "unknown email, normalised",
      "password entered with the unknown email",
      "session cookie",
      "pending cookie",
      "marker cookie",
      "two-step secret",
      "two-step secret, normalised",
      "two-step authenticator address",
      "two-step code",
      "wrong two-step code",
      "recovery code as shown",
      "recovery code as shown, normalised",
      "recovery code as entered",
      "wrong recovery code as entered",
      "wrong recovery code as entered, normalised",
      "renewed recovery code",
      "renewed recovery code, normalised",
      "invitation link",
      "invitation secret",
      "invitee's password",
      "reset link",
      "reset secret",
      "password set with the reset link",
      "changed password",
      "changed password, normalised",
      "administrator recovery code",
      "wrong administrator recovery code",
      "wrong administrator recovery code, normalised",
      "ADMIN_RECOVERY secret",
      "password set with the administrator recovery code",
      "map key",
      "email service key",
      "mail server password",
      "typed email with no account",
      "emailed reset link",
      "emailed reset secret",
      "emailed invitation link",
      "emailed invitation secret",
      "reset link of a notice",
      "reset secret of a notice",
      "access token",
    ].map((kind) => `SHA-256 of ${kind}`);
    expect(digestsWanted.filter((kind) => !search.has(kind)), "SHA-256 forms missing from the search set").toEqual([]);

    // Not empty: at least one entry of each flow's kind.
    const entries = await entriesOf(installed);
    const kinds = new Set(entries.map((entry) => entry.kind));
    const flowKinds: ActivityEntry["kind"][] = [
      "setup_completed",
      "signed_in",
      "signin_failed",
      "two_step_on",
      "recovery_codes_renewed",
      "project_created",
      "invitation_issued",
      "invitation_accepted",
      "reset_link_issued",
      "password_reset",
      "password_changed",
      "admin_recovery_issued",
      "admin_recovery_failed",
      "admin_recovery_used",
      "setting_secret_changed",
      "setting_changed",
      "email_limit_reached",
      "reset_link_emailed",
      "reset_notice_not_sent",
      "token_created",
      "token_revoked",
    ];
    expect(flowKinds.filter((kind) => !kinds.has(kind)), "flow kinds with no entry").toEqual([]);
    const methods = entries.flatMap((entry) => (entry.kind === "signed_in" ? [entry.detail.method] : []));
    expect(new Set(methods)).toEqual(new Set(["password", "password_and_code", "password_and_recovery_code"]));
    const reasons = entries.flatMap((entry) =>
      entry.kind === "signin_failed" ? Object.entries(entry.detail.reasons).flatMap(([reason, count]) => ((count ?? 0) > 0 ? [reason] : [])) : [],
    );
    expect(reasons).toEqual(expect.arrayContaining(["wrong_password", "unknown_address", "wrong_code", "wrong_recovery_code", "second_step_not_completed"]));
    const recoveryFailures = entries.flatMap((entry) => (entry.kind === "admin_recovery_failed" ? [entry.detail.reasons.wrong_code ?? 0] : []));
    expect(recoveryFailures.some((count) => count > 0), "an admin_recovery_failed entry counting a wrong code").toBe(true);
    const failure = entries.find((entry) => entry.kind === "signin_failed")!;
    expect(failure.accounts.map((account) => account.id)).toContain(danaId);

    // Control: the same read and search find a known non-secret value the entries name, so a read that
    // saw no column could not pass. Kept apart from the real search set.
    const control = new SearchSet();
    control.add("control", DANA.email);
    const controlFound = (await logFindings(installed, control)).findings.filter((finding) => finding.kind === "control").map((finding) => finding.column);
    expect(controlFound.some((column) => column === "actor_email" || column === "subject_email"), "the control value found in an email column").toBe(true);

    // Secrets: no text column of either log table holds any value of the set.
    const { findings, rows } = await logFindings(installed, search);
    expect(rows.activity_log).toBe(entries.length);
    expect(rows.activity_failure_accounts).toBeGreaterThan(0);
    expect(findings).toEqual([]);
  });

  it("Columns (story 1.19, build 6): a table or column that is new, gone or classified twice, a generated column too, each fails the check, by name", async () => {
    const { stub } = installationFor("activity-secrets:planted");
    const faults = await runInDurableObject(stub, (_instance, { storage: { sql } }) => {
      const before = columnFaults(sql);
      sql.exec(`ALTER TABLE ${ACCESS_TOKENS_TABLE} ADD COLUMN token TEXT`);
      sql.exec("ALTER TABLE activity_log ADD COLUMN planted TEXT");
      sql.exec(`ALTER TABLE ${PROJECTS_TABLE} ADD COLUMN made TEXT GENERATED ALWAYS AS (name) VIRTUAL`);
      sql.exec("CREATE TABLE planted (id INTEGER PRIMARY KEY)");
      sql.exec(`ALTER TABLE ${AGENT_ACCESS_TABLE} DROP COLUMN max_days`);
      sql.exec(`DROP TABLE ${EMAIL_SMTP_TABLE}`);
      const after = columnFaults(sql, {
        secret: { ...SECRET_COLUMNS, [RECOVERY_CODES_TABLE]: ["code_hash", "made_at"] },
        other: { ...OTHER_COLUMNS, forgotten: "id" },
        noSecret: [...CLASSIFIED.noSecret, ACCESS_TOKENS_TABLE],
      });
      return { before, after: after.sort() };
    });
    expect(faults).toEqual({
      before: [],
      after: [
        `${ACCESS_TOKENS_TABLE}.token: a column not classified`,
        `${ACCESS_TOKENS_TABLE}: a table classified twice`,
        "activity_log.planted: a column not classified",
        `${AGENT_ACCESS_TABLE}.max_days: no such column`,
        `${EMAIL_SMTP_TABLE}: no such table`,
        "forgotten: a table not classified",
        "forgotten: no such table",
        "planted: a table not classified",
        `${PROJECTS_TABLE}.made: a column not classified`,
        `${RECOVERY_CODES_TABLE}.made_at: a column classified twice`,
      ],
    });
  });
});
