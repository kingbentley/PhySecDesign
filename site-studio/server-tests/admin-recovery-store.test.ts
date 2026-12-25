import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ADMIN_RECOVERY_CLOCK_TOLERANCE_MS, ADMIN_RECOVERY_TTL_MS } from "../shared/adminRecovery";
import { normalisePassword } from "../shared/setup";
import { markerCookieName } from "../server/auth/marker";
import { hashPassword, toBase64 } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import { hashTicket } from "../server/auth/ticket";
import {
  ADMIN_RECOVERY_CURRENT_TABLE,
  ADMIN_RECOVERY_REPLACED_TABLE,
  ADMIN_RECOVERY_USED_TABLE,
  adminRecoveryAttemptInput,
  adminRecoveryInfoInput,
  adminRecoveryUseInput,
} from "../server/installation/adminRecoveryStore";
import type { Installation } from "../server/installation/Installation";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { PASSWORD_RESETS_TABLE, prepareResetLink } from "../server/installation/resetLinkStore";
import { CAP_WINDOW_MS, INSTALLATION_CAP, SETTINGS_TABLE, TICKET_TTL_MS, USERS_TABLE } from "../server/installation/setupStore";
import {
  ADDRESS_FAILURES_TABLE,
  EMAIL_FAILURES_TABLE,
  MARKER_FLOORS_TABLE,
  PENDING_TABLE,
  SESSIONS_TABLE,
  TICKETS_TABLE,
} from "../server/installation/signInStore";
import {
  ACCOUNT_CHECK_TICKETS_TABLE,
  ACCOUNT_PASSWORD_TICKETS_TABLE,
  RECOVERY_CODES_TABLE,
  TWO_STEP_SETUPS_TABLE,
  TWO_STEP_TABLE,
} from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  insertMembership,
  readSession,
  signedIn,
  signIn,
  turnedOnByRoutes,
  type Installed,
} from "./signin-helpers";

// The administrator recovery code in the installation object (story 1.13, spec 2; D-3, D-4, D-5,
// D-6, D-7, D-16, D-19). Owns criteria 3 (a use is recorded and a used code refused), 5 (a use ends
// every session and clears the sign-in wait), 6 (a new code resets the counts) and 9 (set-up's limit
// and wait, in set-up's tables); supports 4, 7, 8 and 12. Takes deferred rows I2, I5 (the marker
// floor) and I3 (set-up's clearing rules). The object never receives a code: every input holds the
// hash the Worker would pass. Every code, password and hash is made up at run time and never printed.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 11, 7, 12, 0, 0);
const ADDRESS = "198.51.100.70";
const EMAIL = "dana@acme.test";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function stubFor(name: string) {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(`admin-recovery-store:${name}`));
}

type Stub = DurableObjectStub<Installation>;

function hex(bytes = 32): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A throwaway administrator recovery code of 24 symbols, made here and kept in memory only. */
function throwawayCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => ALPHABET[byte & 31]).join("");
}

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  const random = (n: number) => toBase64(crypto.getRandomValues(new Uint8Array(n)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; field?: string; retryAfterSeconds?: number };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const refusal = error as { code?: unknown; field?: string; retryAfterSeconds?: number };
    if (typeof refusal.code !== "string") throw error;
    if (refusal.field !== undefined) return { ok: false, code: refusal.code, field: refusal.field };
    return refusal.retryAfterSeconds === undefined ? { ok: false, code: refusal.code } : { ok: false, code: refusal.code, retryAfterSeconds: refusal.retryAfterSeconds };
  }
}

function valueOf<T>(outcome: Outcome<T>): T {
  if (!outcome.ok) throw new Error(`refused: ${outcome.code}`);
  return outcome.value;
}

function rows(stub: Stub, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

async function countOf(stub: Stub, table: string, where = "1", ...bindings: unknown[]): Promise<number> {
  const [row] = await rows(stub, `SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, ...bindings);
  return Number(row!.n);
}

/** Every row of every table, as text: for "nothing written" and "no code in any row". */
function everything(stub: Stub): Promise<string> {
  return runInDurableObject(stub, (_instance, state) => {
    const tables = state.storage.sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, state.storage.sql.exec(`SELECT * FROM "${name}" ORDER BY 1`).toArray()]));
  });
}

function currentRow(stub: Stub) {
  return rows(stub, `SELECT * FROM ${ADMIN_RECOVERY_CURRENT_TABLE}`);
}

async function seedUser(
  stub: Stub,
  account: { email?: string; name?: string; role?: "administrator" | "standard"; active?: 0 | 1 } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  const hash = newHash();
  await runInDurableObject(stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      account.email ?? EMAIL,
      account.name ?? "Dana Admin",
      account.role ?? "administrator",
      account.active ?? 1,
      hash.salt,
      hash.hash,
      new Date(T0).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(T0).toISOString(),
    );
  });
  return id;
}

/** The secret's three items as the Worker passes them: a fingerprint, the email and the expiry. */
function secret(overrides: { fingerprint?: string; email?: string; expiresAt?: number } = {}) {
  return { fingerprint: overrides.fingerprint ?? hex(), email: overrides.email ?? EMAIL, expiresAt: overrides.expiresAt ?? T0 + HOUR };
}

type Secret = ReturnType<typeof secret>;

function attemptAt(stub: Stub, code: Secret, now: number, options: { address?: string; matched?: boolean; passwordRefused?: boolean } = {}) {
  const input = adminRecoveryAttemptInput.parse({
    address: options.address ?? ADDRESS,
    matched: options.matched ?? false,
    ...(options.passwordRefused === undefined ? {} : { passwordRefused: options.passwordRefused }),
    ...code,
  });
  return runInDurableObject(stub, (instance: Installation) => refusedOr(() => instance.adminRecovery.attempt(input, now)));
}

function infoAt(stub: Stub, code: Secret, now: number) {
  const input = adminRecoveryInfoInput.parse(code);
  return runInDurableObject(stub, (instance: Installation) => refusedOr(() => instance.adminRecovery.info(input, now)));
}

function useAt(stub: Stub, code: Secret, ticket: string, now: number, options: { passwordHash?: ReturnType<typeof newHash>; clock?: () => number } = {}) {
  const input = adminRecoveryUseInput.parse({ ...code, ticket, passwordHash: options.passwordHash ?? newHash() });
  return runInDurableObject(stub, (instance: Installation) => refusedOr(() => instance.adminRecovery.use(input, now, options.clock)));
}

function countsOf(stub: Stub) {
  return runInDurableObject(stub, (instance: Installation) => instance.setup.counts());
}

async function ticketsOf(stub: Stub) {
  return (await rows(stub, "SELECT fingerprint FROM setup_tickets ORDER BY fingerprint")).map((row) => row.fingerprint);
}

/** A counted attempt's ticket, failing the test otherwise. */
async function ticketAt(stub: Stub, code: Secret, now: number, options: { address?: string; matched?: boolean; passwordRefused?: boolean } = {}): Promise<string> {
  return valueOf(await attemptAt(stub, code, now, options)).ticket;
}

describe("the attempt: D-4's order, the clock and set-up (D-3, D-4, D-5, D-7)", () => {
  it("First code: with no current one, the attempt makes it current, counts in set-up's tables and answers a ticket under its fingerprint", async () => {
    const stub = stubFor("first");
    await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, T0);
    expect(ticket).toMatch(/^[0-9a-f]{64}$/);
    expect(await currentRow(stub)).toEqual([{ id: 1, fingerprint: code.fingerprint, email: EMAIL, expires_at: code.expiresAt }]);
    expect((await countsOf(stub)).byAddress).toEqual([{ address: ADDRESS, failures: 1, lastFailureAt: T0 }]);
    // Shared tables (I3): the count is set-up's own, and the ticket carries the fingerprint it was issued under.
    expect((await countsOf(stub)).recent).toEqual([T0]);
    expect(await rows(stub, "SELECT ticket, fingerprint, expires_at FROM setup_tickets")).toEqual([{ ticket: await hashTicket(ticket), fingerprint: code.fingerprint, expires_at: T0 + TICKET_TTL_MS }]);
  });

  it("New code: an address in a wait, then a later fingerprint: the earlier one recorded replaced, every count and ticket cleared, counted from one", async () => {
    const stub = stubFor("new-code");
    await seedUser(stub);
    const first = secret();
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, first, T0 + n);
    expect(await attemptAt(stub, first, T0 + 10)).toEqual({ ok: false, code: "admin_recovery_wait", retryAfterSeconds: 60 });
    const second = secret({ expiresAt: first.expiresAt + MINUTE });
    const ticket = await ticketAt(stub, second, T0 + 20);
    expect(await countsOf(stub)).toEqual({ fingerprint: null, byAddress: [{ address: ADDRESS, failures: 1, lastFailureAt: T0 + 20 }], recent: [T0 + 20] });
    expect(await rows(stub, "SELECT ticket FROM setup_tickets")).toEqual([{ ticket: await hashTicket(ticket) }]);
    expect((await currentRow(stub))[0]!.fingerprint).toBe(second.fingerprint);
    expect((await rows(stub, `SELECT fingerprint FROM ${ADMIN_RECOVERY_REPLACED_TABLE}`)).map((row) => row.fingerprint)).toEqual([first.fingerprint]);
  });

  it("Old copy: the replaced fingerprint is refused writing nothing; a never-seen earlier or equal one while the current is live and unused is recorded replaced and refused, nothing else written; neither counted", async () => {
    const stub = stubFor("old-copy");
    await seedUser(stub);
    const first = secret();
    await ticketAt(stub, first, T0);
    const second = secret({ expiresAt: first.expiresAt + MINUTE });
    await ticketAt(stub, second, T0 + 1);
    let before = await everything(stub);
    expect(await attemptAt(stub, first, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await everything(stub)).toBe(before);

    for (const earlier of [secret({ expiresAt: second.expiresAt - 1 }), secret({ expiresAt: second.expiresAt })]) {
      const counts = await countsOf(stub);
      const tickets = await ticketsOf(stub);
      expect(await attemptAt(stub, earlier, T0 + 3)).toEqual({ ok: false, code: "admin_recovery_replaced" });
      expect(await countsOf(stub)).toEqual(counts);
      expect(await ticketsOf(stub)).toEqual(tickets);
      expect((await currentRow(stub))[0]!.fingerprint).toBe(second.fingerprint);
      expect(await countOf(stub, ADMIN_RECOVERY_REPLACED_TABLE, "fingerprint = ?", earlier.fingerprint)).toBe(1);
      // Once recorded, it is refused as replaced writing nothing at all.
      before = await everything(stub);
      expect(await attemptAt(stub, earlier, T0 + 4)).toEqual({ ok: false, code: "admin_recovery_replaced" });
      expect(await everything(stub)).toBe(before);
    }
  });

  it("Spent current: an old copy presenting the current fingerprint after it was used, or after it expired, is told no code is live, writing nothing and uncounted", async () => {
    const stub = stubFor("spent");
    await seedUser(stub);
    const used = secret();
    valueOf(await useAt(stub, used, await ticketAt(stub, used, T0), T0 + 1));
    let before = await everything(stub);
    expect(await attemptAt(stub, used, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_not_issued" });
    expect(await attemptAt(stub, used, T0 + 3, { matched: true })).toEqual({ ok: false, code: "admin_recovery_not_issued" });
    expect(await everything(stub)).toBe(before);

    const other = stubFor("spent-expired");
    await seedUser(other);
    const expired = secret();
    await ticketAt(other, expired, T0);
    before = await everything(other);
    for (const at of [expired.expiresAt, expired.expiresAt + MINUTE]) {
      expect(await attemptAt(other, expired, at)).toEqual({ ok: false, code: "admin_recovery_not_issued" });
    }
    expect(await everything(other)).toBe(before);
  });

  it("Replaces a spent one: with the current code used, a never-seen fingerprint expiring later becomes current; with it expired, one with an earlier expiry does; the counts are cleared", async () => {
    const stub = stubFor("replaces-used");
    await seedUser(stub);
    const used = secret();
    valueOf(await useAt(stub, used, await ticketAt(stub, used, T0), T0 + 1));
    const newer = secret({ expiresAt: used.expiresAt + MINUTE });
    await ticketAt(stub, newer, T0 + 3);
    expect((await currentRow(stub))[0]!.fingerprint).toBe(newer.fingerprint);
    expect(await countOf(stub, ADMIN_RECOVERY_REPLACED_TABLE, "fingerprint = ?", used.fingerprint)).toBe(1);
    expect(await countsOf(stub)).toEqual({ fingerprint: null, byAddress: [{ address: ADDRESS, failures: 1, lastFailureAt: T0 + 3 }], recent: [T0 + 3] });

    const other = stubFor("replaces-expired");
    await seedUser(other);
    const expired = secret({ expiresAt: T0 + 30 * MINUTE });
    for (let n = 0; n < 3; n += 1) await ticketAt(other, expired, T0 + n);
    const at = expired.expiresAt + MINUTE;
    const later = secret({ expiresAt: expired.expiresAt - 1 + 2 * MINUTE });
    // A never-seen code with an earlier expiry than the expired one is first seen expired (the clock rule).
    expect(await attemptAt(other, secret({ expiresAt: expired.expiresAt - 1 }), at)).toEqual({ ok: false, code: "admin_recovery_clock" });
    await ticketAt(other, later, at);
    expect((await currentRow(other))[0]!.fingerprint).toBe(later.fingerprint);
    expect(await countsOf(other)).toEqual({ fingerprint: null, byAddress: [{ address: ADDRESS, failures: 1, lastFailureAt: at }], recent: [at] });
  });

  it("After a use, an older code (review #1): a never-presented fingerprint expiring no later than the used current one is recorded replaced and refused, uncounted, matched or not; the used code's state is unchanged and the older one never becomes current", async () => {
    const stub = stubFor("after-use-older");
    await seedUser(stub);
    const used = secret();
    valueOf(await useAt(stub, used, await ticketAt(stub, used, T0), T0 + 1));
    const usedState = async () => ({
      current: await currentRow(stub),
      used: await rows(stub, `SELECT * FROM ${ADMIN_RECOVERY_USED_TABLE}`),
      counts: await countsOf(stub),
      tickets: await ticketsOf(stub),
    });
    const state = await usedState();
    for (const [n, older] of [secret({ expiresAt: used.expiresAt - MINUTE }), secret({ expiresAt: used.expiresAt })].entries()) {
      expect(await attemptAt(stub, older, T0 + 2 + n, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
      expect(await countOf(stub, ADMIN_RECOVERY_REPLACED_TABLE, "fingerprint = ?", older.fingerprint)).toBe(1);
      expect(await attemptAt(stub, older, T0 + 10 + n)).toEqual({ ok: false, code: "admin_recovery_replaced" });
      expect(await usedState()).toEqual(state);
    }
    expect(await countOf(stub, ADMIN_RECOVERY_REPLACED_TABLE, "fingerprint = ?", used.fingerprint)).toBe(0);
    expect(await attemptAt(stub, used, T0 + 20)).toEqual({ ok: false, code: "admin_recovery_not_issued" });
  });

  it("Rerun from a slow clock (limit 2, review #3): a later-issued code expiring before the live, unused earlier one is refused, and stays refused after the earlier one is used and after it expires; the earlier code stays usable", async () => {
    const stub = stubFor("slow-clock-rerun");
    await seedUser(stub);
    const earlier = secret();
    await ticketAt(stub, earlier, T0);
    const rerun = secret({ expiresAt: earlier.expiresAt - 5 * MINUTE });
    expect(await attemptAt(stub, rerun, T0 + 1, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect((await currentRow(stub))[0]!.fingerprint).toBe(earlier.fingerprint);
    // The earlier code still works: a counted attempt, its info and its use.
    const ticket = await ticketAt(stub, earlier, T0 + 2, { matched: true });
    expect((valueOf(await infoAt(stub, earlier, T0 + 3)) as { email: string }).email).toBe(EMAIL);
    expect(await useAt(stub, earlier, ticket, T0 + 4)).toEqual({ ok: true, value: {} });
    expect(await attemptAt(stub, rerun, T0 + 5, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    for (const at of [rerun.expiresAt - 1, earlier.expiresAt, earlier.expiresAt + MINUTE]) {
      expect(await attemptAt(stub, rerun, at, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    }

    // Unused throughout: after the earlier code expires, the rerun's code is still refused.
    const other = stubFor("slow-clock-rerun-unused");
    await seedUser(other);
    await ticketAt(other, earlier, T0);
    expect(await attemptAt(other, rerun, T0 + 1)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(other, rerun, earlier.expiresAt + 1, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect((await currentRow(other))[0]!.fingerprint).toBe(earlier.fingerprint);
  });

  it("Same hash, other details: the current fingerprint with another email or another expiry is refused as replaced, writing nothing", async () => {
    const stub = stubFor("same-hash");
    await seedUser(stub);
    const code = secret();
    await ticketAt(stub, code, T0);
    const before = await everything(stub);
    expect(await attemptAt(stub, { ...code, email: "other@acme.test" }, T0 + 1)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(stub, { ...code, expiresAt: code.expiresAt + 1 }, T0 + 1)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(stub, { ...code, expiresAt: code.expiresAt - 1 }, T0 + 1)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await everything(stub)).toBe(before);
  });

  it("First seen expired: a never-seen fingerprint whose expiry has passed is refused admin_recovery_clock (expired, or issued on a slow clock: review #2), writing nothing", async () => {
    const stub = stubFor("first-expired");
    await seedUser(stub);
    const before = await everything(stub);
    for (const expiresAt of [T0, T0 - 1, T0 - HOUR]) {
      expect(await attemptAt(stub, secret({ expiresAt }), T0)).toEqual({ ok: false, code: "admin_recovery_clock" });
      expect(await attemptAt(stub, secret({ expiresAt }), T0, { matched: true })).toEqual({ ok: false, code: "admin_recovery_clock" });
    }
    expect(await everything(stub)).toBe(before);
  });

  it("Clock boundary: an expiry exactly 70 minutes ahead is counted; a millisecond more is refused, writing nothing", async () => {
    const stub = stubFor("clock");
    await seedUser(stub);
    expect(ADMIN_RECOVERY_TTL_MS + ADMIN_RECOVERY_CLOCK_TOLERANCE_MS).toBe(70 * MINUTE);
    const before = await everything(stub);
    expect(await attemptAt(stub, secret({ expiresAt: T0 + 70 * MINUTE + 1 }), T0)).toEqual({ ok: false, code: "admin_recovery_clock" });
    expect(await everything(stub)).toBe(before);
    const edge = secret({ expiresAt: T0 + 70 * MINUTE });
    await ticketAt(stub, edge, T0);
    expect((await countsOf(stub)).recent).toEqual([T0]);
    // The clock rule applies to a code already seen too.
    expect(await attemptAt(stub, edge, T0 - 1)).toEqual({ ok: false, code: "admin_recovery_clock" });
  });

  it("Set-up open: with no account, the attempt is refused uncounted and set-up's counts and tickets are untouched", async () => {
    const stub = stubFor("setup-open");
    const setupFingerprint = hex();
    await runInDurableObject(stub, async (instance: Installation) => void (await instance.setup.attempt("198.51.100.72", setupFingerprint, T0)));
    const before = await everything(stub);
    for (const matched of [false, true]) {
      expect(await attemptAt(stub, secret(), T0 + 1, { matched })).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
    }
    expect(await everything(stub)).toBe(before);
    expect(await ticketsOf(stub)).toEqual([setupFingerprint]);
  });
});

describe("the attempt's counting: set-up's limit and wait, and D-19", () => {
  it("Wait: five counted unmatched attempts from one address, then the sixth unmatched is refused with the seconds and not counted", async () => {
    const stub = stubFor("wait");
    await seedUser(stub);
    const code = secret();
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, code, T0 + n * SECOND);
    const counts = await countsOf(stub);
    expect(counts.byAddress).toEqual([{ address: ADDRESS, failures: 5, lastFailureAt: T0 + 4 * SECOND }]);
    expect(await attemptAt(stub, code, T0 + 5 * SECOND)).toEqual({ ok: false, code: "admin_recovery_wait", retryAfterSeconds: 59 });
    expect(await countsOf(stub)).toEqual(counts);
    // Another address is not waiting.
    await ticketAt(stub, code, T0 + 6 * SECOND, { address: "198.51.100.73" });
  });

  it("Matched during a wait (D-19): an address in a wait whose code matched is counted and gets a ticket; an unmatched one is refused uncounted", async () => {
    const stub = stubFor("matched");
    await seedUser(stub);
    const code = secret();
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, code, T0 + n);
    expect(await attemptAt(stub, code, T0 + 10)).toMatchObject({ ok: false, code: "admin_recovery_wait" });
    const ticket = await ticketAt(stub, code, T0 + 11, { matched: true });
    expect(ticket).toMatch(/^[0-9a-f]{64}$/);
    expect((await countsOf(stub)).byAddress).toEqual([{ address: ADDRESS, failures: 6, lastFailureAt: T0 + 11 }]);
    const counts = await countsOf(stub);
    expect(await attemptAt(stub, code, T0 + 12)).toMatchObject({ ok: false, code: "admin_recovery_wait" });
    expect(await countsOf(stub)).toEqual(counts);
  });

  it("Password refused (D-5, D-8; PR 25 round 2): a live matched code is refused invalid_input naming password, uncounted, writing nothing, even during a wait; a spent one gets its own refusal first; an unmatched one ignores the flag and is counted", async () => {
    const stub = stubFor("password-refused");
    await seedUser(stub);
    const refused = { ok: false, code: "invalid_input", field: "password" };
    // Live and never seen: refused before it becomes current.
    const code = secret();
    let before = await everything(stub);
    expect(await attemptAt(stub, code, T0, { matched: true, passwordRefused: true })).toEqual(refused);
    expect(await everything(stub)).toBe(before);
    // Live and current, its address in a wait: still the password's refusal, never the wait (D-19).
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, code, T0 + n);
    expect(await attemptAt(stub, code, T0 + 10)).toMatchObject({ ok: false, code: "admin_recovery_wait" });
    before = await everything(stub);
    expect(await attemptAt(stub, code, T0 + 11, { matched: true, passwordRefused: true })).toEqual(refused);
    expect(await everything(stub)).toBe(before);
    // Unmatched: the flag plays no part; the attempt answers as without it.
    const other = stubFor("password-refused-unmatched");
    await seedUser(other);
    const live = secret();
    await ticketAt(other, live, T0, { passwordRefused: true });
    expect((await countsOf(other)).byAddress).toEqual([{ address: ADDRESS, failures: 1, lastFailureAt: T0 }]);
    // ...and during a wait an unmatched one gets the wait, not the password's refusal.
    for (let n = 1; n < 5; n += 1) await ticketAt(other, live, T0 + n);
    expect(await attemptAt(other, live, T0 + 10, { passwordRefused: true })).toMatchObject({ ok: false, code: "admin_recovery_wait" });

    // Never seen and expiring no later than the live current one (D-4, an old copy's code): the same
    // refusal and the same one write (recorded replaced) whatever the flag, nothing more after it.
    const older = secret({ expiresAt: live.expiresAt - MINUTE });
    expect(await attemptAt(other, older, T0 + 20, { matched: true, passwordRefused: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await countOf(other, ADMIN_RECOVERY_REPLACED_TABLE, "fingerprint = ?", older.fingerprint)).toBe(1);
    before = await everything(other);
    expect(await attemptAt(other, older, T0 + 21, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(other, older, T0 + 22, { matched: true, passwordRefused: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await everything(other)).toBe(before);

    // Spent: used, expired after it was seen, replaced, and first seen expired, each the refusal it
    // gets without the flag, writing nothing.
    const spent = stubFor("password-refused-spent");
    await seedUser(spent);
    const used = secret();
    valueOf(await useAt(spent, used, await ticketAt(spent, used, T0, { matched: true }), T0 + 1));
    const later = secret({ expiresAt: used.expiresAt + MINUTE });
    await ticketAt(spent, later, T0 + 2, { matched: true });
    const latest = secret({ expiresAt: later.expiresAt + MINUTE });
    await ticketAt(spent, latest, T0 + 3, { matched: true });
    const cases: [Secret, number, string][] = [
      [later, T0 + 4, "admin_recovery_replaced"],
      [latest, latest.expiresAt, "admin_recovery_not_issued"],
      [secret({ expiresAt: T0 }), T0 + 5, "admin_recovery_clock"],
    ];
    for (const [presented, at, expected] of cases) {
      before = await everything(spent);
      expect(await attemptAt(spent, presented, at, { matched: true, passwordRefused: true }), expected).toEqual({ ok: false, code: expected });
      expect(await attemptAt(spent, presented, at, { matched: true, passwordRefused: false }), expected).toEqual({ ok: false, code: expected });
      expect(await everything(spent), expected).toBe(before);
    }
    const usedStub = stubFor("password-refused-used");
    await seedUser(usedStub);
    const once = secret();
    valueOf(await useAt(usedStub, once, await ticketAt(usedStub, once, T0, { matched: true }), T0 + 1));
    before = await everything(usedStub);
    expect(await attemptAt(usedStub, once, T0 + 2, { matched: true, passwordRefused: true })).toEqual({ ok: false, code: "admin_recovery_not_issued" });
    expect(await everything(usedStub)).toBe(before);
  });

  it("Cap: 100 counted attempts in an hour across addresses refuse the next unmatched one, uncounted; a matched one still counts (D-19)", async () => {
    const stub = stubFor("cap");
    await seedUser(stub);
    const code = secret({ expiresAt: T0 + HOUR });
    await runInDurableObject(stub, async (instance: Installation) => {
      const input = (n: number) => adminRecoveryAttemptInput.parse({ address: `203.0.113.${n % 250}-${Math.floor(n / 250)}`, matched: false, ...code });
      for (let n = 0; n < INSTALLATION_CAP; n += 1) await instance.adminRecovery.attempt(input(n), T0 + n);
    });
    expect((await countsOf(stub)).recent).toHaveLength(INSTALLATION_CAP);
    const refused = await attemptAt(stub, code, T0 + 200, { address: "198.51.100.74" });
    expect(refused).toEqual({ ok: false, code: "admin_recovery_wait", retryAfterSeconds: Math.ceil((T0 + CAP_WINDOW_MS - (T0 + 200)) / 1000) });
    expect((await countsOf(stub)).recent).toHaveLength(INSTALLATION_CAP);
    await ticketAt(stub, code, T0 + 201, { address: "198.51.100.74", matched: true });
    expect((await countsOf(stub)).recent).toHaveLength(INSTALLATION_CAP + 1);
  });
});

describe("the info (D-7, D-9)", () => {
  it("Info: an active administrator's name, email, the installation's name and the expiry, writing nothing", async () => {
    const stub = stubFor("info");
    await seedUser(stub);
    const code = secret();
    await ticketAt(stub, code, T0, { matched: true });
    const before = await everything(stub);
    expect(valueOf(await infoAt(stub, code, T0 + 1))).toEqual({
      name: "Dana Admin",
      email: EMAIL,
      installationName: "Acme Security",
      expiresAt: new Date(code.expiresAt).toISOString(),
    });
    expect(await everything(stub)).toBe(before);
  });

  it("Account: no such email, a deactivated account or a standard user is refused admin_recovery_account_unusable, writing nothing; used and expired have their own reasons", async () => {
    const stub = stubFor("info-account");
    await seedUser(stub);
    await seedUser(stub, { email: "off@acme.test", name: "Off Admin", active: 0 });
    await seedUser(stub, { email: "tess@acme.test", name: "Tess Standard", role: "standard" });
    const before = await everything(stub);
    for (const email of ["nobody@acme.test", "off@acme.test", "tess@acme.test"]) {
      expect(await infoAt(stub, secret({ email }), T0)).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
    }
    const expiring = secret();
    expect(await infoAt(stub, expiring, expiring.expiresAt)).toEqual({ ok: false, code: "admin_recovery_expired" });
    expect(await infoAt(stub, expiring, expiring.expiresAt - 1)).toMatchObject({ ok: true });
    expect(await everything(stub)).toBe(before);

    const used = secret();
    valueOf(await useAt(stub, used, await ticketAt(stub, used, T0), T0 + 1));
    const afterUse = await everything(stub);
    expect(await infoAt(stub, used, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_used" });
    expect(await everything(stub)).toBe(afterUse);
  });

  it("Account: with no users at all the info is refused admin_recovery_account_unusable, writing nothing", async () => {
    const stub = stubFor("info-no-users");
    const before = await everything(stub);
    expect(await infoAt(stub, secret(), T0)).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
    expect(await everything(stub)).toBe(before);
  });
});

/** Counts five failed attempts for the email with no marker and no known address, so its wait applies (story 1.3). */
async function emailWait(installed: Installed, email: string): Promise<void> {
  await runInDurableObject(installed.stub, async (instance: Installation) => {
    for (let n = 0; n < 5; n += 1) await instance.signIn.attempt({ email, address: "unknown", cookies: {} }, Date.now());
  });
}

/** Stores one row of each kind the use ends: a pending second step, a sign-in ticket, an account check, a password ticket and a set-up. */
async function seedBegun(stub: Stub, userId: string): Promise<void> {
  const later = Date.now() + 5 * MINUTE;
  await runInDurableObject(stub, (_instance, state) => {
    const sql = state.storage.sql;
    sql.exec(
      `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
       VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
      hex(),
      userId,
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${TICKETS_TABLE} (ticket, user_id, email_key, address_failure_id, marker_id, hash_identity, presented_session_hash, expires_at)
       VALUES (?, ?, ?, NULL, NULL, 'x.y', NULL, ?)`,
      hex(),
      userId,
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${ACCOUNT_CHECK_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity, purpose, expires_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 'x.y', 'turn_on', ?)`,
      hex(),
      userId,
      hex(),
      hex(),
      later,
    );
    sql.exec(
      `INSERT INTO ${ACCOUNT_PASSWORD_TICKETS_TABLE} (ticket, account_id, session_hash, email_key, address_failure_id, marker_id, hash_identity, expires_at)
       VALUES (?, ?, ?, ?, NULL, NULL, 'x.y', ?)`,
      hex(),
      userId,
      hex(),
      hex(),
      later,
    );
    sql.exec(`INSERT INTO ${TWO_STEP_SETUPS_TABLE} (account_id, setup_id, secret_ciphertext, expires_at) VALUES (?, ?, 'c', ?)`, userId, hex(), later);
  });
}

async function begunOf(stub: Stub, userId: string) {
  return {
    twoStep: await countOf(stub, TWO_STEP_TABLE, "account_id = ?", userId),
    recoveryCodes: await countOf(stub, RECOVERY_CODES_TABLE, "account_id = ?", userId),
    sessions: await countOf(stub, SESSIONS_TABLE, "user_id = ?", userId),
    pending: await countOf(stub, PENDING_TABLE, "user_id = ?", userId),
    signInTickets: await countOf(stub, TICKETS_TABLE, "user_id = ?", userId),
    checkTickets: await countOf(stub, ACCOUNT_CHECK_TICKETS_TABLE, "account_id = ?", userId),
    passwordTickets: await countOf(stub, ACCOUNT_PASSWORD_TICKETS_TABLE, "account_id = ?", userId),
    setups: await countOf(stub, TWO_STEP_SETUPS_TABLE, "account_id = ?", userId),
  };
}

describe("the use (D-6)", { timeout: 300_000 }, () => {
  it("Use: {}; the new hash; two-step, its set-ups and recovery codes gone; every session, pending step and ticket gone; the email's count gone; the marker floor set; the reset link cancelled; the offer set; the used row; counts cleared; others untouched", async () => {
    const ann = await gateAdministrator("admin-recovery-use", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const installed = ann.installed;
    const stub = installed.stub;
    const bo = await gateAccountOn(installed, { email: "bo@acme.test", name: "Bo Admin", role: "administrator" });
    const identifier = await runInDurableObject(stub, (instance: Installation) => instance.signIn.identifier());
    const oldMarker = { [markerCookieName(identifier)]: ann.cookies[markerCookieName(identifier)]! };
    expect(Object.values(oldMarker)[0]).toBeTruthy();
    // Three sessions, then two-step on (with its recovery codes), then rows begun under the old password.
    await signedIn(installed.env, ann.email, GATE_PASSWORD);
    await signedIn(installed.env, ann.email, GATE_PASSWORD);
    await turnedOnByRoutes(installed.env, ann.cookies, GATE_PASSWORD);
    await seedBegun(stub, ann.accountId);
    await insertMembership(installed, { projectId: "project-one", accountId: ann.accountId, role: "editor" });
    const link = await runInDurableObject(stub, async (instance: Installation) =>
      instance.resetLinks.issue(ann.accountId, { accountId: bo.accountId, name: "Bo Admin", via: null }, Date.now(), await prepareResetLink()),
    );
    await rows(stub, `UPDATE ${USERS_TABLE} SET reset_notice_by = 'Bo Admin', reset_notice_at = ? WHERE id = ?`, Date.now(), ann.accountId);
    await emailWait(installed, ann.email);
    const emailKey = await runInDurableObject(stub, (instance: Installation) => instance.signIn.emailKey(ann.email));
    expect(await countOf(stub, EMAIL_FAILURES_TABLE, "email_key = ?", emailKey)).toBe(1);
    // The email's wait left five sign-in tickets beside the one seeded.
    expect(await begunOf(stub, ann.accountId)).toEqual({ twoStep: 1, recoveryCodes: 10, sessions: 3, pending: 1, signInTickets: 6, checkTickets: 1, passwordTickets: 1, setups: 1 });

    const untouched = async () => ({
      ann: await rows(stub, `SELECT role, active, version, two_step_required FROM ${USERS_TABLE} WHERE id = ?`, ann.accountId),
      bo: await rows(stub, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, bo.accountId),
      boSessions: await rows(stub, `SELECT token_hash FROM ${SESSIONS_TABLE} WHERE user_id = ? ORDER BY 1`, bo.accountId),
      memberships: await rows(stub, `SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`),
      addressCounts: await rows(stub, `SELECT * FROM ${ADDRESS_FAILURES_TABLE} ORDER BY 1`),
    });
    const before = await untouched();

    const code = secret({ email: ann.email, expiresAt: Date.now() + HOUR });
    const ticket = await ticketAt(stub, code, Date.now(), { matched: true });
    expect(await countOf(stub, "setup_failures")).toBe(1);
    const password = `pw-${hex(12)}`;
    const passwordHash = await hashPassword(normalisePassword(password));
    const start = Date.now();
    // Through the registered operation, as the Worker will call it.
    const answer = await runInDurableObject(stub, (instance: Installation) =>
      refusedOr(() => instance.ops.get("adminRecoveryUse")!.run({ ...code, ticket, passwordHash })),
    );
    const end = Date.now();
    expect(answer).toEqual({ ok: true, value: {} });

    const [row] = await rows(stub, `SELECT password_salt, password_hash, reset_notice_by, reset_notice_at, two_step_offer FROM ${USERS_TABLE} WHERE id = ?`, ann.accountId);
    expect(row).toEqual({ password_salt: passwordHash.salt, password_hash: passwordHash.hash, reset_notice_by: null, reset_notice_at: null, two_step_offer: 1 });
    expect(await begunOf(stub, ann.accountId)).toEqual({ twoStep: 0, recoveryCodes: 0, sessions: 0, pending: 0, signInTickets: 0, checkTickets: 0, passwordTickets: 0, setups: 0 });
    expect(await countOf(stub, EMAIL_FAILURES_TABLE, "email_key = ?", emailKey)).toBe(0);
    const [floor] = await rows(stub, `SELECT not_before FROM ${MARKER_FLOORS_TABLE} WHERE account_id = ?`, ann.accountId);
    expect(Number(floor!.not_before)).toBeGreaterThanOrEqual(start);
    expect(Number(floor!.not_before)).toBeLessThanOrEqual(end);
    const [linkRow] = await rows(stub, `SELECT cancelled_at, used_at FROM ${PASSWORD_RESETS_TABLE} WHERE link_id = ?`, link.linkId);
    expect(linkRow!.used_at).toBeNull();
    expect(Number(linkRow!.cancelled_at)).toBeGreaterThanOrEqual(start);
    const [usedRow] = await rows(stub, `SELECT * FROM ${ADMIN_RECOVERY_USED_TABLE}`);
    expect(usedRow!.fingerprint).toBe(code.fingerprint);
    expect(usedRow!.account_id).toBe(ann.accountId);
    expect(Number(usedRow!.used_at)).toBeGreaterThanOrEqual(start);
    expect(await countOf(stub, "setup_failures")).toBe(0);
    expect(await countOf(stub, "setup_failures_by_address")).toBe(0);
    expect(await countOf(stub, "setup_tickets")).toBe(0);
    expect(await untouched()).toEqual(before);

    // Every old cookie is signed out; the new password alone signs in at once (the wait is gone) with the offer.
    expect(await (await readSession(installed.env, { cookies: ann.cookies })).json()).toMatchObject({ signedIn: false });
    const fresh = await signIn(installed.env, ann.email, password);
    expect(fresh.status, await fresh.clone().text()).toBe(200);
    expect(await fresh.json()).toMatchObject({ name: "Ann Admin", offerTwoStep: true });
    // Marker floor: with a new wait, the marker issued before no longer skips it.
    await emailWait(installed, ann.email);
    expect((await signIn(installed.env, ann.email, password, { cookies: oldMarker })).status).toBe(429);
  });

  it("Required: with two-step required, the use leaves the offer at 0 and keeps the requirement", async () => {
    const stub = stubFor("use-required");
    const id = await seedUser(stub);
    await rows(stub, `UPDATE ${USERS_TABLE} SET two_step_required = 1 WHERE id = ?`, id);
    const code = secret();
    valueOf(await useAt(stub, code, await ticketAt(stub, code, T0), T0 + 1));
    expect(await rows(stub, `SELECT two_step_offer, two_step_required FROM ${USERS_TABLE} WHERE id = ?`, id)).toEqual([{ two_step_offer: 0, two_step_required: 1 }]);
  });

  it("Notice cleared: a reset notice from an earlier administrator reset is cleared by the use", async () => {
    const stub = stubFor("use-notice");
    const id = await seedUser(stub);
    await rows(stub, `UPDATE ${USERS_TABLE} SET reset_notice_by = 'Bo Admin', reset_notice_at = ? WHERE id = ?`, T0, id);
    const code = secret();
    valueOf(await useAt(stub, code, await ticketAt(stub, code, T0), T0 + 1));
    expect(await rows(stub, `SELECT reset_notice_by, reset_notice_at FROM ${USERS_TABLE} WHERE id = ?`, id)).toEqual([{ reset_notice_by: null, reset_notice_at: null }]);
  });

  it("Twice: a used fingerprint's use is refused admin_recovery_used, writing nothing", async () => {
    const stub = stubFor("use-twice");
    await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, T0);
    valueOf(await useAt(stub, code, ticket, T0 + 1));
    const before = await everything(stub);
    expect(await useAt(stub, code, ticket, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_used" });
    expect(await useAt(stub, code, hex(), T0 + 2)).toEqual({ ok: false, code: "admin_recovery_used" });
    expect(await everything(stub)).toBe(before);
  });

  it("Two uses at once: two tickets, two uses: one answers {}, the other admin_recovery_used, and only one password is written", async () => {
    const stub = stubFor("use-race");
    const id = await seedUser(stub);
    const code = secret();
    const first = await ticketAt(stub, code, T0);
    const second = await ticketAt(stub, code, T0 + 1);
    const hashes = [newHash(), newHash()];
    const outcomes = await Promise.all([useAt(stub, code, first, T0 + 2, { passwordHash: hashes[0] }), useAt(stub, code, second, T0 + 2, { passwordHash: hashes[1] })]);
    const winners = outcomes.filter((outcome) => outcome.ok);
    expect(winners).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.ok)).toEqual([{ ok: false, code: "admin_recovery_used" }]);
    const winner = outcomes.findIndex((outcome) => outcome.ok);
    expect(await rows(stub, `SELECT password_hash FROM ${USERS_TABLE} WHERE id = ?`, id)).toEqual([{ password_hash: hashes[winner]!.hash }]);
    expect(await countOf(stub, ADMIN_RECOVERY_USED_TABLE)).toBe(1);
  });

  it("Changed during the await: the account demoted, deactivated or its email changed while the email key is made: refused admin_recovery_account_unusable, nothing written", async () => {
    const changes = [
      `UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`,
      `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`,
      `UPDATE ${USERS_TABLE} SET email = 'moved@acme.test' WHERE id = ?`,
    ];
    for (const [index, change] of changes.entries()) {
      const stub = stubFor(`use-changed-${index}`);
      const id = await seedUser(stub);
      const code = secret();
      const ticket = await ticketAt(stub, code, T0);
      const input = adminRecoveryUseInput.parse({ ...code, ticket, passwordHash: newHash() });
      const { outcome, before } = await runInDurableObject(stub, async (instance: Installation, state) => {
        const pending = refusedOr(() => instance.adminRecovery.use(input, T0 + 1));
        // The use is waiting for its email key: this change lands in that await.
        state.storage.sql.exec(change, id);
        const snapshot = JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${USERS_TABLE}`).toArray());
        return { outcome: await pending, before: snapshot };
      });
      expect(outcome).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
      expect(JSON.stringify(await rows(stub, `SELECT * FROM ${USERS_TABLE}`))).toBe(before);
      expect(await countOf(stub, ADMIN_RECOVERY_USED_TABLE)).toBe(0);
      expect(await countOf(stub, "setup_tickets", "ticket = ?", await hashTicket(ticket))).toBe(1);
    }
  });

  it("Email moved: the email now belonging to another active administrator recovers that account", async () => {
    const stub = stubFor("use-moved");
    const first = await seedUser(stub);
    const other = await seedUser(stub, { email: "bo@acme.test", name: "Bo Admin" });
    const code = secret();
    const ticket = await ticketAt(stub, code, T0);
    await rows(stub, `UPDATE ${USERS_TABLE} SET email = 'dana.old@acme.test' WHERE id = ?`, first);
    await rows(stub, `UPDATE ${USERS_TABLE} SET email = ? WHERE id = ?`, EMAIL, other);
    const firstBefore = await rows(stub, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, first);
    const passwordHash = newHash();
    valueOf(await useAt(stub, code, ticket, T0 + 1, { passwordHash }));
    expect(await rows(stub, `SELECT password_hash FROM ${USERS_TABLE} WHERE id = ?`, other)).toEqual([{ password_hash: passwordHash.hash }]);
    expect(await rows(stub, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, first)).toEqual(firstBefore);
    expect((await rows(stub, `SELECT account_id FROM ${ADMIN_RECOVERY_USED_TABLE}`))[0]!.account_id).toBe(other);
  });

  it("Account: a code naming no account, a deactivated one or a standard user is refused at use, writing nothing", async () => {
    const stub = stubFor("use-account");
    await seedUser(stub);
    await seedUser(stub, { email: "off@acme.test", active: 0 });
    await seedUser(stub, { email: "tess@acme.test", role: "standard" });
    let at = T0;
    for (const email of ["nobody@acme.test", "off@acme.test", "tess@acme.test"]) {
      at += MINUTE;
      const code = secret({ email, expiresAt: at + HOUR });
      const ticket = await ticketAt(stub, code, at, { matched: true });
      const before = await everything(stub);
      expect(await useAt(stub, code, ticket, at + 1)).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
      expect(await everything(stub)).toBe(before);
    }
  });

  it("Expired: at the expiry, and when the clock passes it during the email key, refused admin_recovery_expired writing nothing; a millisecond before, accepted", async () => {
    const stub = stubFor("use-expired");
    await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, code.expiresAt - 2 * MINUTE);
    const before = await everything(stub);
    expect(await useAt(stub, code, ticket, code.expiresAt)).toEqual({ ok: false, code: "admin_recovery_expired" });
    expect(await useAt(stub, code, ticket, code.expiresAt - 1, { clock: () => code.expiresAt })).toEqual({ ok: false, code: "admin_recovery_expired" });
    expect(await everything(stub)).toBe(before);
    expect(await useAt(stub, code, ticket, code.expiresAt - 1)).toEqual({ ok: true, value: {} });
  });

  it("Replaced during: a newer code seen between the attempt and the use: refused admin_recovery_replaced, writing nothing", async () => {
    const stub = stubFor("use-replaced");
    await seedUser(stub);
    const first = secret();
    const ticket = await ticketAt(stub, first, T0);
    await ticketAt(stub, secret({ expiresAt: first.expiresAt + MINUTE }), T0 + 1);
    const before = await everything(stub);
    expect(await useAt(stub, first, ticket, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await everything(stub)).toBe(before);
  });

  it("Ticket: a wrong ticket, one already gone, or one issued under another fingerprint: refused admin_recovery_code_wrong, writing nothing", async () => {
    const stub = stubFor("use-ticket");
    await seedUser(stub);
    const code = secret();
    const gone = await ticketAt(stub, code, T0);
    await rows(stub, "DELETE FROM setup_tickets WHERE ticket = ?", await hashTicket(gone));
    expect(await ticketsOf(stub)).toEqual([]);
    const foreign = hex();
    await rows(stub, "INSERT INTO setup_tickets (ticket, fingerprint, expires_at) VALUES (?, ?, ?)", await hashTicket(foreign), hex(), T0 + TICKET_TTL_MS);
    const expiredTicket = await ticketAt(stub, code, T0);
    const before = await everything(stub);
    for (const ticket of [hex(), gone, foreign]) {
      expect(await useAt(stub, code, ticket, T0 + 1)).toEqual({ ok: false, code: "admin_recovery_code_wrong" });
    }
    expect(await useAt(stub, code, expiredTicket, T0 + TICKET_TTL_MS)).toEqual({ ok: false, code: "admin_recovery_code_wrong" });
    expect(await everything(stub)).toBe(before);
  });
});

describe("what the object receives and writes (D-12, standing rule 14)", () => {
  it("Inputs hold a hash: every operation's input refuses a code and a 24-symbol value; after a whole recovery no row holds the code, only its hash", async () => {
    const code = throwawayCode();
    const fingerprint = await sha256Hex(code);
    const base = { fingerprint, email: EMAIL, expiresAt: T0 + HOUR };
    const inputs = {
      attempt: { schema: adminRecoveryAttemptInput, value: { ...base, address: ADDRESS, matched: true } },
      info: { schema: adminRecoveryInfoInput, value: base },
      use: { schema: adminRecoveryUseInput, value: { ...base, ticket: hex(), passwordHash: newHash() } },
    };
    for (const [name, { schema, value }] of Object.entries(inputs)) {
      expect(schema.safeParse(value).success, name).toBe(true);
      expect(schema.safeParse({ ...value, code }).success, `${name} with a code`).toBe(false);
      expect(schema.safeParse({ ...value, fingerprint: code }).success, `${name} with the code as its fingerprint`).toBe(false);
      expect(Object.keys(schema.shape).some((key) => /code/i.test(key)), name).toBe(false);
    }

    const stub = stubFor("hash-only");
    await seedUser(stub);
    const ticket = await ticketAt(stub, base, T0, { matched: true });
    valueOf(await infoAt(stub, base, T0 + 1));
    valueOf(await useAt(stub, base, ticket, T0 + 2));
    const all = await everything(stub);
    expect(all).toContain(fingerprint);
    expect(all).not.toContain(code);
    expect(all.toUpperCase()).not.toContain(code);
  });

  it("Only the attempt writes current: the info and the use, answered or refused, never write admin_recovery_current", async () => {
    const stub = stubFor("only-attempt");
    await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, T0);
    const current = JSON.stringify(await currentRow(stub));
    const unchanged = async () => expect(JSON.stringify(await currentRow(stub))).toBe(current);
    await infoAt(stub, code, T0 + 1);
    await infoAt(stub, secret({ email: "nobody@acme.test" }), T0 + 1);
    await unchanged();
    await useAt(stub, code, hex(), T0 + 1);
    await useAt(stub, secret(), ticket, T0 + 1);
    await unchanged();
    valueOf(await useAt(stub, code, ticket, T0 + 2));
    await unchanged();
    await useAt(stub, code, ticket, T0 + 3);
    await infoAt(stub, code, T0 + 3);
    await unchanged();
  });

  it("registers the three operations, each parsing its input: a call with a code is refused invalid_input", async () => {
    const stub = stubFor("operations");
    await seedUser(stub);
    const outcomes = await runInDurableObject(stub, async (instance: Installation) => {
      const results: Record<string, Outcome<unknown>> = {};
      for (const name of ["adminRecoveryAttempt", "adminRecoveryInfo", "adminRecoveryUse"]) {
        const op = instance.ops.get(name);
        expect(op, name).toBeDefined();
        results[name] = await refusedOr(() => op!.run({ code: throwawayCode() }));
      }
      return results;
    });
    for (const outcome of Object.values(outcomes)) expect(outcome).toMatchObject({ ok: false, code: "invalid_input" });
  });
});
