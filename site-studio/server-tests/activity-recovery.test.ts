import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { normaliseSetupCode } from "../shared/setup";
import { toBase64 } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { adminRecoveryAttemptInput, adminRecoveryInfoInput, adminRecoveryUseInput } from "../server/installation/adminRecoveryStore";
import type { Installation } from "../server/installation/Installation";
import { PASSWORD_RESETS_TABLE } from "../server/installation/resetLinkStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { GATE_PASSWORD, gateAccountOn, gateAdministrator, post, refusalOf, turnedOnByRoutes, type Installed } from "./signin-helpers";

// The administrator recovery code in the activity log (story 1.14, spec 2b; D-4, D-5, D-12). Owns
// criterion 6 (the code's issue, from the host with the account it names, and its use each add an
// entry); takes deferred rows I4 and I5. The store's own calls run on a fixed clock where the time
// matters (the issue, the grouping, the wait); the routes run where the Worker's compare or the
// handler's network address matters (wrong codes, the use). The object never receives a code: the
// store tests pass a made-up hash, and the route tests make each throwaway code at run time, keep it
// in memory and check it reaches no stored row of the log. Every name, email and network address is
// made up for the test.

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 11, 9, 15, 0, 0);
const ADDRESS = "198.51.100.81";
const EMAIL = "dana@acme.test";
const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Stub = DurableObjectStub<Installation>;

function stubFor(name: string): Stub {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(`activity-recovery:${name}`)) as Stub;
}

function hex(bytes = 32): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A hash as the Worker makes it, with random salt and value: nothing here is a password's. */
function newHash() {
  const random = (n: number) => toBase64(crypto.getRandomValues(new Uint8Array(n)));
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: random(16), hash: random(32) };
}

async function seedUser(stub: Stub, account: { email?: string; name?: string; role?: "administrator" | "standard" } = {}): Promise<string> {
  const id = crypto.randomUUID();
  const hash = newHash();
  await runInDurableObject(stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, 1, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      account.email ?? EMAIL,
      account.name ?? "Dana Admin",
      account.role ?? "administrator",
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

/** The secret's three items as the Worker passes them: a made-up fingerprint, the email and the expiry. */
function secret(overrides: { fingerprint?: string; email?: string; expiresAt?: number } = {}) {
  return { fingerprint: overrides.fingerprint ?? hex(), email: overrides.email ?? EMAIL, expiresAt: overrides.expiresAt ?? T0 + HOUR };
}

type Secret = ReturnType<typeof secret>;
type Outcome<T> = { ok: true; value: T } | { ok: false; code: string };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code !== "string") throw error;
    return { ok: false, code };
  }
}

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

function useAt(stub: Stub, code: Secret, ticket: string, now: number, address?: string) {
  const input = adminRecoveryUseInput.parse({ ...code, ticket, passwordHash: newHash(), ...(address === undefined ? {} : { address }) });
  return runInDurableObject(stub, (instance: Installation) => refusedOr(() => instance.adminRecovery.use(input, now)));
}

async function ticketAt(stub: Stub, code: Secret, now: number, options: { address?: string; matched?: boolean } = {}): Promise<string> {
  const outcome = await attemptAt(stub, code, now, options);
  if (!outcome.ok) throw new Error(`refused: ${outcome.code}`);
  return outcome.value.ticket;
}

/** The log as the read answers it, newest first. */
function entriesOf(stub: Stub): Promise<ActivityEntry[]> {
  return runInDurableObject(stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

function ofKind(entries: ActivityEntry[], kind: ActivityEntry["kind"]): ActivityEntry[] {
  return entries.filter((entry) => entry.kind === kind);
}

/** Every stored row of both log tables, as text, for the searches that a value is stored nowhere. */
function storedLogText(stub: Stub): Promise<string> {
  return runInDurableObject(stub, (_instance, state) =>
    JSON.stringify([state.storage.sql.exec("SELECT * FROM activity_log").toArray(), state.storage.sql.exec("SELECT * FROM activity_failure_accounts").toArray()]),
  );
}

const iso = (at: number) => new Date(at).toISOString();
const plainTime = (value: string) => `<${value}>`;

describe("the code's issue (D-12; criterion 6, I4)", { timeout: 60_000 }, () => {
  it("Recovery issue: the first attempt with a new secret writes admin_recovery_issued at its time: actor the host, subject the administrator, the expiry; marked administrative; no fingerprint stored", async () => {
    const stub = stubFor("issue");
    const id = await seedUser(stub);
    const code = secret();
    await ticketAt(stub, code, T0, { matched: true });
    const issued = ofKind(await entriesOf(stub), "admin_recovery_issued");
    expect(issued).toHaveLength(1);
    const entry = issued[0]!;
    expect(entry).toMatchObject({
      at: iso(T0),
      actor: { kind: "host", id: null, name: null, email: null, via: null },
      subject: { id, name: "Dana Admin", email: EMAIL },
      networkAddress: null,
      detail: { expiresAt: iso(code.expiresAt) },
    });
    expect(entry.detail).not.toHaveProperty("email");
    expect(describeEntry(entry, plainTime)).toEqual({
      who: "The host (administrator recovery command)",
      what: "Administrator recovery code issued",
      detail: `For Dana Admin (${EMAIL}). Expires <${iso(code.expiresAt)}>. Recorded when the installation first saw the code.`,
    });
    expect(marksOf(entry)).toEqual(["administrative"]);
    // A matched attempt is no failure; later attempts with the same code issue nothing more.
    expect(ofKind(await entriesOf(stub), "admin_recovery_failed")).toEqual([]);
    await ticketAt(stub, code, T0 + SECOND, { matched: true });
    expect(ofKind(await entriesOf(stub), "admin_recovery_issued")).toHaveLength(1);
    expect(await storedLogText(stub)).not.toContain(code.fingerprint);
  });

  it("Issue, no account: a secret naming an email with no active administrator, with the right code, writes the issue entry for that email alone; the info then refuses admin_recovery_account_unusable", async () => {
    const stub = stubFor("issue-no-account");
    await seedUser(stub);
    await seedUser(stub, { email: "tess@acme.test", name: "Tess Standard", role: "standard" });
    for (const [n, email] of ["nobody@acme.test", "tess@acme.test"].entries()) {
      const code = secret({ email, expiresAt: T0 + HOUR + n * MINUTE });
      await ticketAt(stub, code, T0 + n, { matched: true });
      expect(await infoAt(stub, code, T0 + n)).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
      const [entry] = ofKind(await entriesOf(stub), "admin_recovery_issued");
      expect(entry).toMatchObject({ actor: { kind: "host" }, subject: null, detail: { expiresAt: iso(code.expiresAt), email } });
      expect(describeEntry(entry!, plainTime).detail).toBe(
        `For ${email}, which is not an active administrator. Expires <${iso(code.expiresAt)}>. Recorded when the installation first saw the code.`,
      );
    }
    expect(ofKind(await entriesOf(stub), "admin_recovery_issued")).toHaveLength(2);
  });

  it("Replaced code: an old copy's earlier code, recorded replaced or already replaced, writes no issue entry; a later code replacing the current one writes its own", async () => {
    const stub = stubFor("replaced");
    await seedUser(stub);
    const first = secret();
    await ticketAt(stub, first, T0);
    const second = secret({ expiresAt: first.expiresAt + MINUTE });
    await ticketAt(stub, second, T0 + 1);
    expect(ofKind(await entriesOf(stub), "admin_recovery_issued")).toHaveLength(2);
    const before = await storedLogText(stub);
    // The replaced fingerprint, and a never-seen one expiring no later than the live current one.
    expect(await attemptAt(stub, first, T0 + 2, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(stub, secret({ expiresAt: second.expiresAt }), T0 + 3, { matched: true })).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await storedLogText(stub)).toBe(before);
  });

  it("Refused, uncounted: set-up open, the clock, the current code with other details, a used code and a refused password write no entry", async () => {
    const open = stubFor("refused-setup-open");
    expect(await attemptAt(open, secret(), T0)).toEqual({ ok: false, code: "admin_recovery_account_unusable" });
    expect(await entriesOf(open)).toEqual([]);

    const stub = stubFor("refused-uncounted");
    await seedUser(stub);
    expect(await attemptAt(stub, secret({ expiresAt: T0 + 2 * HOUR }), T0)).toEqual({ ok: false, code: "admin_recovery_clock" });
    expect(await attemptAt(stub, secret({ expiresAt: T0 - 1 }), T0)).toEqual({ ok: false, code: "admin_recovery_clock" });
    expect(await attemptAt(stub, secret(), T0, { matched: true, passwordRefused: true })).toMatchObject({ ok: false, code: "invalid_input" });
    expect(await entriesOf(stub)).toEqual([]);

    const code = secret();
    await useAt(stub, code, await ticketAt(stub, code, T0, { matched: true }), T0 + 1);
    const before = await storedLogText(stub);
    expect(await attemptAt(stub, { ...code, email: "other@acme.test" }, T0 + 2)).toEqual({ ok: false, code: "admin_recovery_replaced" });
    expect(await attemptAt(stub, code, T0 + 3)).toEqual({ ok: false, code: "admin_recovery_not_issued" });
    expect(await storedLogText(stub)).toBe(before);
  });
});

describe("wrong codes and waits (D-4, D-12)", { timeout: 60_000 }, () => {
  it("Wrong codes: three unmatched counted attempts in a minute from one network address are one admin_recovery_failed entry, count 3, naming no account; marked failed", async () => {
    const stub = stubFor("wrong");
    await seedUser(stub);
    const code = secret();
    for (let n = 0; n < 3; n += 1) await ticketAt(stub, code, T0 + n * 10 * SECOND);
    const failed = ofKind(await entriesOf(stub), "admin_recovery_failed");
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({
      at: iso(T0),
      lastAt: iso(T0 + 20 * SECOND),
      actor: { kind: "network" },
      subject: null,
      networkAddress: ADDRESS,
      count: 3,
      detail: { reasons: { wrong_code: 3 } },
      accounts: [],
    });
    expect(describeEntry(failed[0]!, plainTime)).toEqual({
      who: ADDRESS,
      what: "Failed administrator recovery",
      detail: `3 failed: wrong administrator recovery code ×3. 3 attempts, the last at <${iso(T0 + 20 * SECOND)}>.`,
    });
    expect(marksOf(failed[0]!)).toEqual(["failed"]);
    // A minute after the first, the next wrong code starts a new entry; another network address its own.
    await ticketAt(stub, code, T0 + MINUTE + SECOND);
    await ticketAt(stub, code, T0 + MINUTE + 2 * SECOND, { address: "198.51.100.82" });
    const later = ofKind(await entriesOf(stub), "admin_recovery_failed");
    expect(later.map((entry) => [entry.networkAddress, entry.count])).toEqual([
      ["198.51.100.82", 1],
      [ADDRESS, 1],
      [ADDRESS, 3],
    ]);
  });

  it("Recovery wait: an unmatched attempt refused by the wait is counted in the entry as refused while waiting and persists, though the refused step rolled back; the counts are unchanged", async () => {
    const stub = stubFor("wait");
    await seedUser(stub);
    const code = secret();
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, code, T0 + n * SECOND);
    const counts = await runInDurableObject(stub, (instance: Installation) => instance.setup.counts());
    expect(await attemptAt(stub, code, T0 + 5 * SECOND)).toMatchObject({ ok: false, code: "admin_recovery_wait" });
    expect(await runInDurableObject(stub, (instance: Installation) => instance.setup.counts())).toEqual(counts);
    const [entry] = ofKind(await entriesOf(stub), "admin_recovery_failed");
    expect(entry).toMatchObject({ count: 6, lastAt: iso(T0 + 5 * SECOND), detail: { reasons: { wrong_code: 5, wait: 1 } } });
    expect(describeEntry(entry!, plainTime).detail).toBe(
      `6 failed: wrong administrator recovery code ×5, refused while waiting ×1. 6 attempts, the last at <${iso(T0 + 5 * SECOND)}>.`,
    );
    // After the entry's minute, a wait refusal starts an entry of its own.
    expect(await attemptAt(stub, code, T0 + 61 * SECOND)).toMatchObject({ ok: false, code: "admin_recovery_wait" });
    const [newest] = ofKind(await entriesOf(stub), "admin_recovery_failed");
    expect(newest).toMatchObject({ at: iso(T0 + 61 * SECOND), count: 1, detail: { reasons: { wait: 1 } } });
    // A matched attempt during the wait is counted and is no failure.
    await ticketAt(stub, code, T0 + 62 * SECOND, { matched: true });
    expect(ofKind(await entriesOf(stub), "admin_recovery_failed")).toHaveLength(2);
  });

  it("Recovery wait whose failure entry cannot be written (pull request 26, review round 1): the answer is still admin_recovery_wait with its seconds, and the log line names no entered value", async () => {
    const stub = stubFor("wait-unwritten");
    await seedUser(stub);
    const code = secret();
    for (let n = 0; n < 5; n += 1) await ticketAt(stub, code, T0 + n * SECOND);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const refused = await runInDurableObject(stub, async (instance: Installation) => {
        const log = instance.activityLog;
        const original = log.recordFailure.bind(log);
        log.recordFailure = (failure, at) => {
          if (failure.reason === "wait") throw new Error("disk full");
          original(failure, at);
        };
        try {
          await instance.adminRecovery.attempt(adminRecoveryAttemptInput.parse({ address: ADDRESS, matched: false, ...code }), T0 + 5 * SECOND);
          return null;
        } catch (error) {
          const { code: refusal, retryAfterSeconds } = error as { code?: unknown; retryAfterSeconds?: unknown };
          return { refusal, retryAfterSeconds };
        } finally {
          log.recordFailure = original;
        }
      });
      expect(refused).not.toBeNull();
      expect(refused!.refusal).toBe("admin_recovery_wait");
      expect(typeof refused!.retryAfterSeconds).toBe("number");
      expect(refused!.retryAfterSeconds as number).toBeGreaterThan(0);
      const lines = logged.mock.calls.map((call) => call.map(String).join(" "));
      expect(lines).toEqual([JSON.stringify({ event: "activity_entry_failed", object: "installation", failure: "admin_recovery", reason: "wait", error: "Error" })]);
      for (const value of [ADDRESS, EMAIL, code.fingerprint, "disk full"]) expect(lines.join(" ")).not.toContain(value);
    } finally {
      logged.mockRestore();
    }
    // The refusal was not counted, and no wait entry was written.
    const [entry] = ofKind(await entriesOf(stub), "admin_recovery_failed");
    expect(entry).toMatchObject({ count: 5, detail: { reasons: { wrong_code: 5 } } });
  });
});

describe("the code's use (D-5, D-12; criterion 6, I5)", { timeout: 60_000 }, () => {
  it("Recovery use in the store: admin_recovery_used at the use's time, actor the code's holder, the account, the network address; two-step off reads without its reset", async () => {
    const stub = stubFor("use");
    const id = await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, T0, { matched: true });
    expect(await useAt(stub, code, ticket, T0 + SECOND, ADDRESS)).toEqual({ ok: true, value: {} });
    const used = ofKind(await entriesOf(stub), "admin_recovery_used");
    expect(used).toHaveLength(1);
    expect(used[0]).toMatchObject({
      at: iso(T0 + SECOND),
      actor: { kind: "code_holder", id: null, name: null, email: null },
      subject: { id, name: "Dana Admin", email: EMAIL },
      networkAddress: ADDRESS,
      detail: { twoStepReset: false },
    });
    expect(describeEntry(used[0]!, plainTime)).toEqual({
      who: "Holder of an administrator recovery code",
      what: "Administrator access recovered",
      detail: `Account: Dana Admin (${EMAIL}). Password set. Every session ended. From ${ADDRESS}.`,
    });
    expect(marksOf(used[0]!)).toEqual(["administrative"]);
    // No reset link was live, so the entry carries no flag (whole-story review #5).
    expect(used[0]!.detail).not.toHaveProperty("resetLinkCancelled");
  });

  it("Recovery use with a live reset link (whole-story review #5): the use cancels it and its entry says Their unused reset link was cancelled.; a used, cancelled or expired link only sets no flag", async () => {
    const insertLink = (stub: Stub, accountId: string, link: { expiresAt: number; usedAt?: number; cancelledAt?: number }) =>
      runInDurableObject(stub, (_instance, state) => {
        state.storage.sql.exec(
          `INSERT INTO ${PASSWORD_RESETS_TABLE} (link_id, secret_hash, account_id, issuer_id, issuer_name, issuer_via, issued_at, expires_at, used_at, cancelled_at)
           VALUES (?, ?, ?, ?, 'Robin Admin', NULL, ?, ?, ?, ?)`,
          hex(16),
          hex(),
          accountId,
          crypto.randomUUID(),
          T0 - HOUR,
          link.expiresAt,
          link.usedAt ?? null,
          link.cancelledAt ?? null,
        );
      });

    const live = stubFor("use-live-link");
    const id = await seedUser(live);
    await insertLink(live, id, { expiresAt: T0 + HOUR });
    const code = secret();
    const ticket = await ticketAt(live, code, T0, { matched: true });
    expect(await useAt(live, code, ticket, T0 + SECOND, ADDRESS)).toEqual({ ok: true, value: {} });
    const [used] = ofKind(await entriesOf(live), "admin_recovery_used");
    expect(used!.detail).toEqual({ twoStepReset: false, resetLinkCancelled: true });
    expect(describeEntry(used!, plainTime).detail).toBe(
      `Account: Dana Admin (${EMAIL}). Password set. Every session ended. Their unused reset link was cancelled. From ${ADDRESS}.`,
    );
    expect(await rowsOf(live, `SELECT cancelled_at FROM ${PASSWORD_RESETS_TABLE} WHERE account_id = ?`, id)).toEqual([{ cancelled_at: T0 + SECOND }]);

    const spent = stubFor("use-spent-links");
    const spentId = await seedUser(spent);
    await insertLink(spent, spentId, { expiresAt: T0 + HOUR, usedAt: T0 - MINUTE });
    await insertLink(spent, spentId, { expiresAt: T0 + HOUR, cancelledAt: T0 - MINUTE });
    await insertLink(spent, spentId, { expiresAt: T0 });
    const spentCode = secret();
    const spentTicket = await ticketAt(spent, spentCode, T0, { matched: true });
    expect(await useAt(spent, spentCode, spentTicket, T0 + SECOND, ADDRESS)).toEqual({ ok: true, value: {} });
    const [none] = ofKind(await entriesOf(spent), "admin_recovery_used");
    expect(none!.detail).toEqual({ twoStepReset: false });
    expect(describeEntry(none!, plainTime).detail).toBe(`Account: Dana Admin (${EMAIL}). Password set. Every session ended. From ${ADDRESS}.`);
  });

  it("Refused use: a wrong ticket and a used code write no use entry", async () => {
    const stub = stubFor("use-refused");
    await seedUser(stub);
    const code = secret();
    const ticket = await ticketAt(stub, code, T0, { matched: true });
    expect(await useAt(stub, code, hex(), T0 + 1, ADDRESS)).toEqual({ ok: false, code: "admin_recovery_code_wrong" });
    expect(ofKind(await entriesOf(stub), "admin_recovery_used")).toEqual([]);
    expect(await useAt(stub, code, ticket, T0 + 2)).toEqual({ ok: true, value: {} });
    expect(await useAt(stub, code, ticket, T0 + 3)).toEqual({ ok: false, code: "admin_recovery_used" });
    const [entry] = ofKind(await entriesOf(stub), "admin_recovery_used");
    expect(entry).toMatchObject({ networkAddress: "unknown" });
    expect(ofKind(await entriesOf(stub), "admin_recovery_used")).toHaveLength(1);
  });
});

/** Runs `work` in the object with `activityLog.append` made to throw, restoring it after; answers what was thrown, or null. */
function withAppendThrowing(stub: Stub, work: (instance: Installation) => unknown): Promise<unknown> {
  return runInDurableObject(stub, async (instance: Installation) => {
    const original = instance.activityLog.append.bind(instance.activityLog);
    instance.activityLog.append = () => {
      throw new Error("append refused for the test");
    };
    try {
      await work(instance);
      return null;
    } catch (error) {
      return error;
    } finally {
      instance.activityLog.append = original;
    }
  });
}

function rowsOf(stub: Stub, query: string, ...bindings: unknown[]): Promise<Record<string, unknown>[]> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec(query, ...bindings).toArray());
}

describe("Rollback (D-1) at the recovery code's issue and use", { timeout: 60_000 }, () => {
  it("Rollback (D-1): an issue whose append throws leaves the code not current, no count, no ticket and no entry; the next attempt issues it", async () => {
    const stub = stubFor("rollback-issue");
    await seedUser(stub);
    const code = secret();
    const input = adminRecoveryAttemptInput.parse({ address: ADDRESS, matched: true, ...code });
    const counts = await runInDurableObject(stub, (instance: Installation) => instance.setup.counts());
    const thrown = await withAppendThrowing(stub, (instance) => instance.adminRecovery.attempt(input, T0));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBeUndefined();
    expect(await rowsOf(stub, "SELECT * FROM admin_recovery_current")).toEqual([]);
    expect(await rowsOf(stub, "SELECT * FROM admin_recovery_replaced")).toEqual([]);
    expect(await rowsOf(stub, "SELECT * FROM setup_tickets")).toEqual([]);
    expect(await runInDurableObject(stub, (instance: Installation) => instance.setup.counts())).toEqual(counts);
    expect(await entriesOf(stub)).toEqual([]);
    await ticketAt(stub, code, T0 + 1, { matched: true });
    expect((await rowsOf(stub, "SELECT fingerprint FROM admin_recovery_current"))[0]!.fingerprint).toBe(code.fingerprint);
    expect(ofKind(await entriesOf(stub), "admin_recovery_issued")).toHaveLength(1);
  });

  it("Rollback (D-1): a use whose append throws leaves the password hash and the two-step row unchanged, no used row and no use entry; the ticket still works", async () => {
    const stub = stubFor("rollback-use");
    const id = await seedUser(stub);
    await runInDurableObject(stub, (_instance, state) => {
      state.storage.sql.exec("INSERT INTO two_step (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'placeholder-ciphertext', 0, ?)", id, T0);
    });
    const code = secret();
    const ticket = await ticketAt(stub, code, T0, { matched: true });
    const account = await rowsOf(stub, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, id);
    const twoStep = await rowsOf(stub, "SELECT * FROM two_step WHERE account_id = ?", id);
    const entries = await entriesOf(stub);
    const input = adminRecoveryUseInput.parse({ ...code, ticket, passwordHash: newHash(), address: ADDRESS });
    const thrown = await withAppendThrowing(stub, (instance) => instance.adminRecovery.use(input, T0 + SECOND));
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBeUndefined();
    expect(await rowsOf(stub, `SELECT * FROM ${USERS_TABLE} WHERE id = ?`, id)).toEqual(account);
    expect(await rowsOf(stub, "SELECT * FROM two_step WHERE account_id = ?", id)).toEqual(twoStep);
    expect(twoStep).toHaveLength(1);
    expect(await rowsOf(stub, "SELECT * FROM admin_recovery_used")).toEqual([]);
    expect(await entriesOf(stub)).toEqual(entries);
    expect(await useAt(stub, code, ticket, T0 + 2 * SECOND, ADDRESS)).toEqual({ ok: true, value: {} });
    expect(ofKind(await entriesOf(stub), "admin_recovery_used")[0]).toMatchObject({ detail: { twoStepReset: true } });
  });
});

// --- Through the routes ---------------------------------------------------------------------------

/** A throwaway code of 24 symbols, made here at run time and kept in memory only. */
function throwawayCode(): string {
  return [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");
}

/** An ADMIN_RECOVERY value for `email`, as the recovery command would put it, with its code and hash. */
async function issue(email: string): Promise<{ code: string; codeHash: string; text: string }> {
  const code = throwawayCode();
  const codeHash = await sha256Hex(normaliseSetupCode(code));
  return { code, codeHash, text: JSON.stringify({ v: 1, email, codeHash, expiresAt: Date.now() + 55 * MINUTE }) };
}

function withSecret(installed: Installed, text: string | undefined): Env {
  return { ...installed.env, ADMIN_RECOVERY: text } as Env;
}

function password(): string {
  return `pw-${hex(12)}`;
}

function routeEntries(installed: Installed): Promise<ActivityEntry[]> {
  return entriesOf(installed.stub as Stub);
}

function routeLogText(installed: Installed): Promise<string> {
  return storedLogText(installed.stub as Stub);
}

describe("through the routes (D-5, D-12)", { timeout: 300_000 }, () => {
  it("Recovery use (I5): with two-step on, the use's entry reads Two-step verification reset. with the request's network address; again with two-step off, without it; no code or hash in the log", async () => {
    const ann = await gateAdministrator("activity-recovery:use", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    await turnedOnByRoutes(ann.installed.env, ann.cookies, GATE_PASSWORD);
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const firstPassword = password();
    const response = await post(target, ROUTES.adminRecoveryUse.path, { code: issued.code, password: firstPassword }, { address: "198.51.100.91" });
    expect(response.status, await response.clone().text()).toBe(200);
    let used = ofKind(await routeEntries(ann.installed), "admin_recovery_used");
    expect(used).toHaveLength(1);
    expect(used[0]).toMatchObject({ subject: { id: ann.accountId, name: "Ann Admin", email: ann.email }, networkAddress: "198.51.100.91", detail: { twoStepReset: true } });
    expect(describeEntry(used[0]!, plainTime).detail).toBe(
      "Account: Ann Admin (ann@acme.test). Password set. Two-step verification reset. Every session ended. From 198.51.100.91.",
    );

    // Two-step is now off: a second code's use says nothing of a reset.
    const again = await issue(ann.email);
    const secondPassword = password();
    const second = await post(withSecret(ann.installed, again.text), ROUTES.adminRecoveryUse.path, { code: again.code, password: secondPassword }, { address: "198.51.100.92" });
    expect(second.status, await second.clone().text()).toBe(200);
    used = ofKind(await routeEntries(ann.installed), "admin_recovery_used");
    expect(used).toHaveLength(2);
    expect(used[0]).toMatchObject({ networkAddress: "198.51.100.92", detail: { twoStepReset: false } });
    expect(describeEntry(used[0]!, plainTime).detail).toBe("Account: Ann Admin (ann@acme.test). Password set. Every session ended. From 198.51.100.92.");
    const issuedEntries = ofKind(await routeEntries(ann.installed), "admin_recovery_issued");
    expect(issuedEntries).toHaveLength(2);
    expect(issuedEntries[0]).toMatchObject({
      actor: { kind: "host", id: null, name: null, email: null },
      subject: { id: ann.accountId, name: "Ann Admin", email: ann.email },
      networkAddress: null,
    });
    expect(issuedEntries[0]!.detail).not.toHaveProperty("email");

    const stored = await routeLogText(ann.installed);
    // Neither code, its fingerprint, the new passwords nor their stored hashes reach any stored column of the log.
    const hashes = await runInDurableObject(ann.installed.stub as Stub, (_instance, state) =>
      state.storage.sql.exec<{ password_salt: string; password_hash: string }>(`SELECT password_salt, password_hash FROM ${USERS_TABLE} WHERE id = ?`, ann.accountId).one(),
    );
    for (const value of [issued.code, issued.codeHash, again.code, again.codeHash, firstPassword, secondPassword, hashes.password_salt, hashes.password_hash]) {
      expect(stored.includes(value)).toBe(false);
    }
  });

  it("Wrong recovery codes: three wrong codes in a minute from one network address answer admin_recovery_code_wrong and are one admin_recovery_failed entry with count 3 and no account", async () => {
    const ann = await gateAdministrator("activity-recovery:wrong", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const issued = await issue(ann.email);
    const target = withSecret(ann.installed, issued.text);
    const wrongs = [throwawayCode(), throwawayCode(), throwawayCode()];
    for (const wrong of wrongs) {
      const response = await post(target, ROUTES.adminRecoveryRead.path, { code: wrong }, { address: "198.51.100.93" });
      expect((await refusalOf(response, [wrong])).code).toBe("admin_recovery_code_wrong");
    }
    const failed = ofKind(await routeEntries(ann.installed), "admin_recovery_failed");
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ networkAddress: "198.51.100.93", count: 3, subject: null, accounts: [], detail: { reasons: { wrong_code: 3 } } });
    const stored = await routeLogText(ann.installed);
    for (const value of [...wrongs, issued.code, issued.codeHash]) expect(stored.includes(value)).toBe(false);
  });

  it("No active administrator (whole-story review #2): a code naming an unknown email, or a standard user, answers admin_recovery_account_unusable on read and use and writes exactly one admin_recovery_issued entry with no subject and the email, and no used or failed entry", async () => {
    for (const [n, named] of ["unknown", "standard"].entries()) {
      const ann = await gateAdministrator(`activity-recovery:no-administrator-${named}`, undefined, { name: "Ann Admin", email: "ann@acme.test" });
      const email = named === "unknown" ? "nobody@acme.test" : (await gateAccountOn(ann.installed, { email: "tess@acme.test", name: "Tess Standard" })).email;
      const before = await routeEntries(ann.installed);
      const issued = await issue(email);
      const target = withSecret(ann.installed, issued.text);
      const read = await post(target, ROUTES.adminRecoveryRead.path, { code: issued.code }, { address: `198.51.100.${95 + n}` });
      expect((await refusalOf(read, [issued.code])).code, named).toBe("admin_recovery_account_unusable");
      const newPassword = password();
      const use = await post(target, ROUTES.adminRecoveryUse.path, { code: issued.code, password: newPassword }, { address: `198.51.100.${95 + n}` });
      expect((await refusalOf(use, [issued.code, newPassword])).code, named).toBe("admin_recovery_account_unusable");
      const known = new Set(before.map((entry) => entry.id));
      const written = (await routeEntries(ann.installed)).filter((entry) => !known.has(entry.id));
      expect(
        written.map((entry) => entry.kind),
        named,
      ).toEqual(["admin_recovery_issued"]);
      expect(written[0], named).toMatchObject({ actor: { kind: "host" }, subject: null, detail: { email } });
      const stored = await routeLogText(ann.installed);
      for (const value of [issued.code, issued.codeHash, newPassword]) expect(stored.includes(value), named).toBe(false);
    }
  });

  it("Refused, uncounted: no secret (not issued) and a code of the wrong shape write no entry", async () => {
    const ann = await gateAdministrator("activity-recovery:uncounted", undefined, { name: "Ann Admin", email: "ann@acme.test" });
    const before = await routeLogText(ann.installed);
    const notIssued = await post(withSecret(ann.installed, undefined), ROUTES.adminRecoveryRead.path, { code: throwawayCode() });
    expect((await refusalOf(notIssued, [])).code).toBe("admin_recovery_not_issued");
    const issued = await issue(ann.email);
    const shape = await post(withSecret(ann.installed, issued.text), ROUTES.adminRecoveryRead.path, { code: "A".repeat(ADMIN_RECOVERY_CODE_LENGTH - 1) });
    expect((await refusalOf(shape, [])).code).toBe("invalid_input");
    expect(await routeLogText(ann.installed)).toBe(before);
  });
});
