import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ADMIN_RECOVERY_CODE_LENGTH } from "../shared/adminRecovery";
import { describeEntry, type ActivityEntry } from "../shared/activity";
import { ROUTES } from "../shared/routes";
import { normalisePassword, normaliseSetupCode } from "../shared/setup";
import { IDLE_LIMIT_MS, SIGNIN_TICKET_TTL_MS } from "../shared/signin";
import { HASH_QUEUE_MAX_WAITING, hashPassword, hashQueue, toBase64, type PasswordHash } from "../server/auth/password";
import { sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { prepareResetLink } from "../server/installation/resetLinkStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ADDRESS_FAILURES_TABLE, EMAIL_FAILURES_TABLE, PENDING_ADDRESSES_TABLE, PENDING_TABLE, PRUNE_BATCH, SESSIONS_TABLE, TICKETS_TABLE, type SignInAttemptCounted } from "../server/installation/signInStore";
import {
  gateAccountOn,
  installationFor,
  jarFrom,
  post,
  SECOND_STEP_PATH,
  SIGN_IN_PATH,
  seedAccount,
  signedIn,
  signIn,
  signOut,
  TWO_STEP_TURN_OFF_PATH,
  turnedOnByRoutes,
  type Installed,
} from "./signin-helpers";
import { wrongCodeLive } from "./totp-codes";

// Sign-in events in the activity log (story 1.14, spec 2; D-2 to D-6). Owns criteria 2, 7, 8 and 14;
// supports 1 and 12. Each row of the spec's I/O matrix is a test here: the store's own calls on a
// fixed clock where the time matters (grouping, the minute boundary, the ticket's expiry, waits),
// and the routes where the handler's network address or a real password check matters. Every name,
// email, password, code and network address is made up for the test; no real secret is used.

const SECOND = 1000;
const T0 = Date.UTC(2026, 11, 9, 9, 0, 0);
const ADDRESS = "192.0.2.7";
const OTHER_ADDRESS = "192.0.2.8";

const SYMBOLS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomRecoveryCode = () => [...crypto.getRandomValues(new Uint8Array(ADMIN_RECOVERY_CODE_LENGTH))].map((byte) => SYMBOLS[byte & 31]).join("");

const PASSWORD = "correct horse battery staple";
const WRONG = "not the right password at all";

const ANA = { email: "ana@acme.test", name: "Ana Admin" };
const BEN = { email: "ben@acme.test", name: "Ben Builder" };
const CARA = { email: "cara@acme.test", name: "Cara Clerk" };

// --- The store on a fixed clock -------------------------------------------------------------------

function stubFor(name: string): DurableObjectStub<Installation> {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(`activity-signin:${name}`)) as DurableObjectStub<Installation>;
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Adds an account straight to the users table with a made-up hash (no password check runs in the store tests). */
async function seedUser(name: string, account: { email: string; name: string }, active: 0 | 1 = 1): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, 'administrator', ?, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      account.email,
      account.name,
      active,
      randomBase64(16),
      randomBase64(32),
      new Date(T0).toISOString(),
    );
  });
  return id;
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string };

async function attemptAt(name: string, email: string, now: number, address = ADDRESS): Promise<Outcome<SignInAttemptCounted>> {
  return runInDurableObject(stubFor(name), async (instance: Installation) => {
    try {
      return { ok: true as const, value: await instance.signIn.attempt({ email, address, cookies: {} }, now) };
    } catch (error) {
      return { ok: false as const, code: (error as { code?: string }).code ?? String(error) };
    }
  });
}

async function completeAt(name: string, ticket: string, outcome: "success" | "failure", now: number, address = ADDRESS): Promise<Outcome<unknown>> {
  return runInDurableObject(stubFor(name), async (instance: Installation) => {
    try {
      return { ok: true as const, value: await instance.signIn.complete(ticket, outcome, now, () => now, null, address) };
    } catch (error) {
      return { ok: false as const, code: (error as { code?: string }).code ?? String(error) };
    }
  });
}

function ticketOf(attempt: Outcome<SignInAttemptCounted>): string {
  if (!attempt.ok) throw new Error(`attempt refused: ${attempt.code}`);
  return attempt.value.ticket;
}

/** A counted attempt completed with `outcome` at `now`: answers the completion. */
async function triedAt(name: string, email: string, outcome: "success" | "failure", now: number, address = ADDRESS): Promise<Outcome<unknown>> {
  return completeAt(name, ticketOf(await attemptAt(name, email, now, address)), outcome, now, address);
}

/** The log as the read answers it, newest first. */
function entriesOf(stub: DurableObjectStub<Installation>): Promise<ActivityEntry[]> {
  return runInDurableObject(stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries);
}

/** Every stored row of both log tables, as text, for the searches that a value is stored nowhere. */
function storedLogText(stub: DurableObjectStub<Installation>): Promise<string> {
  return runInDurableObject(stub, (_instance, state) =>
    JSON.stringify([
      state.storage.sql.exec("SELECT * FROM activity_log").toArray(),
      state.storage.sql.exec("SELECT * FROM activity_failure_accounts").toArray(),
    ]),
  );
}

function ticketCount(stub: DurableObjectStub<Installation>): Promise<number> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${TICKETS_TABLE}`).one().n);
}

function sessionCount(stub: DurableObjectStub<Installation>): Promise<number> {
  return runInDurableObject(stub, (_instance, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SESSIONS_TABLE}`).one().n);
}

const iso = (at: number) => new Date(at).toISOString();
const plainTime = (value: string) => `<${value}>`;
const failures = (entries: ActivityEntry[]) => entries.filter((entry) => entry.kind === "signin_failed");

describe("failed sign-ins in the store (D-3, D-4; criteria 7, 8, 14)", { timeout: 60_000 }, () => {
  it("Wrong password: an active account's wrong password is one failure entry, Who the network address, the account in its rows, reason wrong password", async () => {
    const name = "wrong-password";
    const id = await seedUser(name, ANA);
    expect(await triedAt(name, ANA.email, "failure", T0)).toEqual({ ok: false, code: "signin_failed" });
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    const [entry] = entries as [ActivityEntry & { kind: "signin_failed" }];
    expect(entry).toMatchObject({
      kind: "signin_failed",
      at: iso(T0),
      lastAt: iso(T0),
      actor: { kind: "network", id: null, name: null, email: null, via: null },
      subject: null,
      networkAddress: ADDRESS,
      count: 1,
      accounts: [{ id, name: ANA.name, email: ANA.email, count: 1 }],
      detail: { reasons: { wrong_password: 1 }, otherAccounts: 0 },
    });
    expect(describeEntry(entry, plainTime)).toEqual({
      who: ADDRESS,
      what: "Failed sign-in",
      detail: "1 failed: wrong password ×1. Accounts tried: Ana Admin (ana@acme.test) ×1.",
    });
  });

  it("Unknown email (I7): reason unknown address, no account row, and the entered text, its hash and its key are in no stored column; the completion adds no second entry", async () => {
    const name = "unknown-email";
    await seedUser(name, ANA);
    const entered = "Nobody.Here@Elsewhere.test";
    const attempt = await attemptAt(name, entered, T0);
    // A completion of the stand-in ticket, whatever its outcome, writes nothing more.
    expect(await completeAt(name, ticketOf(attempt), "success", T0 + SECOND)).toEqual({ ok: false, code: "signin_failed" });
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: "signin_failed", count: 1, accounts: [], networkAddress: ADDRESS, detail: { reasons: { unknown_address: 1 }, otherAccounts: 0 } });
    expect(describeEntry(entries[0]!, plainTime).detail).toBe("1 failed: unknown address ×1. Accounts tried: none.");

    const emailKey = await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.emailKey(entered));
    const stored = (await storedLogText(stubFor(name))).toLowerCase();
    for (const value of [entered, entered.toLowerCase(), "nobody.here", "elsewhere.test", emailKey, await sha256Hex(entered), await sha256Hex(entered.toLowerCase())]) {
      expect(stored).not.toContain(value.toLowerCase());
    }
  });

  it("Deactivated (I7): a deactivated account's email is a failure naming the account, reason deactivated account; the stand-in completion adds nothing", async () => {
    const name = "deactivated";
    const id = await seedUser(name, CARA, 0);
    expect(await triedAt(name, CARA.email, "success", T0)).toEqual({ ok: false, code: "signin_failed" });
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: "signin_failed",
      count: 1,
      accounts: [{ id, name: CARA.name, email: CARA.email, count: 1 }],
      detail: { reasons: { deactivated: 1 }, otherAccounts: 0 },
    });
    expect(describeEntry(entries[0]!, plainTime).detail).toBe("1 failed: deactivated account ×1. Accounts tried: Cara Clerk (cara@acme.test) ×1.");
  });

  it("Grouping (criterion 14): six failures from one network address in 40 s, on three accounts and two reasons, are one entry with count 6, three account rows and both reasons counted", async () => {
    const name = "grouping";
    const ana = await seedUser(name, ANA);
    const ben = await seedUser(name, BEN);
    const cara = await seedUser(name, CARA, 0);
    const plan: [string, number][] = [
      [ANA.email, 0],
      [BEN.email, 8],
      [CARA.email, 16],
      [ANA.email, 24],
      [BEN.email, 32],
      [CARA.email, 40],
    ];
    for (const [email, seconds] of plan) expect((await triedAt(name, email, "failure", T0 + seconds * SECOND)).ok).toBe(false);
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      at: iso(T0),
      lastAt: iso(T0 + 40 * SECOND),
      count: 6,
      networkAddress: ADDRESS,
      detail: { reasons: { wrong_password: 4, deactivated: 2 }, otherAccounts: 0 },
    });
    expect(entries[0]!.accounts).toEqual([
      { id: ana, name: ANA.name, email: ANA.email, count: 2 },
      { id: ben, name: BEN.name, email: BEN.email, count: 2 },
      { id: cara, name: CARA.name, email: CARA.email, count: 2 },
    ]);
    expect(describeEntry(entries[0]!, plainTime).detail).toBe(
      "6 failed: wrong password ×4, deactivated account ×2. Accounts tried: Ana Admin (ana@acme.test) ×2, Ben Builder (ben@acme.test) ×2, Cara Clerk (cara@acme.test) ×2. " +
        `6 attempts, the last at <${iso(T0 + 40 * SECOND)}>.`,
    );
  });

  it("Minute boundary (criteria 12, 14): a failure 61 s after the first starts a second entry and leaves the first unchanged", async () => {
    const name = "minute-boundary";
    await seedUser(name, ANA);
    await triedAt(name, ANA.email, "failure", T0);
    const first = (await entriesOf(stubFor(name)))[0]!;
    await triedAt(name, ANA.email, "failure", T0 + 61 * SECOND);
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(2);
    expect(entries[1]).toEqual(first);
    expect(entries[0]).toMatchObject({ at: iso(T0 + 61 * SECOND), count: 1, detail: { reasons: { wrong_password: 1 } } });
  });

  it("Two addresses (criterion 7): the same account from two IPv4 addresses is two entries", async () => {
    const name = "two-addresses";
    await seedUser(name, ANA);
    await triedAt(name, ANA.email, "failure", T0, ADDRESS);
    await triedAt(name, ANA.email, "failure", T0 + SECOND, OTHER_ADDRESS);
    const entries = await entriesOf(stubFor(name));
    expect(entries.map((entry) => entry.networkAddress)).toEqual([OTHER_ADDRESS, ADDRESS]);
    expect(entries.every((entry) => entry.count === 1)).toBe(true);
  });

  it("Wait (D-3): an attempt refused by a wait is a failure with reason refused while waiting, kept after the refused step rolls back, naming the account its email matched", async () => {
    const name = "wait";
    const id = await seedUser(name, ANA);
    // Five wrong passwords (EMAIL_FREE_FAILURES) start the email's wait.
    for (let index = 0; index < 5; index += 1) await triedAt(name, ANA.email, "failure", T0 + index * SECOND);
    const ticketsBefore = await ticketCount(stubFor(name));
    const refused = await attemptAt(name, ANA.email, T0 + 5 * SECOND, OTHER_ADDRESS);
    expect(refused).toEqual({ ok: false, code: "signin_wait" });
    // The refused step wrote nothing of its own: no ticket.
    expect(await ticketCount(stubFor(name))).toBe(ticketsBefore);
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      networkAddress: OTHER_ADDRESS,
      count: 1,
      accounts: [{ id, name: ANA.name, email: ANA.email, count: 1 }],
      detail: { reasons: { wait: 1 }, otherAccounts: 0 },
    });
    expect(describeEntry(entries[0]!, plainTime).detail).toBe("1 failed: refused while waiting ×1. Accounts tried: Ana Admin (ana@acme.test) ×1.");
    expect(entries[1]).toMatchObject({ networkAddress: ADDRESS, count: 5, detail: { reasons: { wrong_password: 5 } } });
  });

  it("Wait on an unknown email: the wait failure names no account and stores nothing of the email", async () => {
    const name = "wait-unknown";
    await seedUser(name, ANA);
    const entered = "guess@elsewhere.test";
    for (let index = 0; index < 5; index += 1) await attemptAt(name, entered, T0 + index * SECOND);
    expect(await attemptAt(name, entered, T0 + 5 * SECOND)).toEqual({ ok: false, code: "signin_wait" });
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ count: 6, accounts: [], detail: { reasons: { unknown_address: 5, wait: 1 } } });
    expect((await storedLogText(stubFor(name))).toLowerCase()).not.toContain("guess");
  });

  it("Wait whose failure entry cannot be written (pull request 26, review round 1): the answer is still signin_wait with its seconds, and the log line names no entered value", async () => {
    const name = "wait-unwritten";
    await seedUser(name, ANA);
    for (let index = 0; index < 5; index += 1) await triedAt(name, ANA.email, "failure", T0 + index * SECOND);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const refused = await runInDurableObject(stubFor(name), async (instance: Installation) => {
        const log = instance.activityLog;
        const original = log.recordFailure.bind(log);
        log.recordFailure = (failure, at) => {
          if (failure.reason === "wait") throw new Error("disk full");
          original(failure, at);
        };
        try {
          await instance.signIn.attempt({ email: ANA.email, address: OTHER_ADDRESS, cookies: {} }, T0 + 5 * SECOND);
          return null;
        } catch (error) {
          const { code, retryAfterSeconds } = error as { code?: unknown; retryAfterSeconds?: unknown };
          return { code, retryAfterSeconds };
        } finally {
          log.recordFailure = original;
        }
      });
      expect(refused).not.toBeNull();
      expect(refused!.code).toBe("signin_wait");
      expect(typeof refused!.retryAfterSeconds).toBe("number");
      expect(refused!.retryAfterSeconds as number).toBeGreaterThan(0);
      const lines = logged.mock.calls.map((call) => call.map(String).join(" "));
      expect(lines).toEqual([JSON.stringify({ event: "activity_entry_failed", object: "installation", failure: "signin", reason: "wait", error: "Error" })]);
      for (const value of [ANA.email, ANA.name, OTHER_ADDRESS, "disk full"]) expect(lines.join(" ")).not.toContain(value);
    } finally {
      logged.mockRestore();
    }
    // No wait entry: only the five wrong passwords' entry.
    const entries = await entriesOf(stubFor(name));
    expect(entries.map((entry) => [entry.networkAddress, entry.count])).toEqual([[ADDRESS, 5]]);
  });

  it("The pairing recordFailure is given (it enforces none itself): unknown_address and an unknown email's wait pass account null; wrong_password, deactivated and a matched email's wait, deactivated included, pass the matched account", async () => {
    const name = "pairing";
    const ana = await seedUser(name, ANA);
    const cara = await seedUser(name, CARA, 0);
    const calls: unknown[] = [];
    await runInDurableObject(stubFor(name), (instance: Installation) => {
      const log = instance.activityLog;
      const original = log.recordFailure.bind(log);
      log.recordFailure = (failure, at) => {
        calls.push(structuredClone(failure));
        original(failure, at);
      };
    });
    const guess = "guess@elsewhere.test";
    await triedAt(name, ANA.email, "failure", T0);
    await attemptAt(name, guess, T0 + SECOND);
    await attemptAt(name, CARA.email, T0 + 2 * SECOND);
    // Waits: five more failures for each email from other network addresses, then one refused attempt each.
    for (let index = 0; index < 4; index += 1) await triedAt(name, ANA.email, "failure", T0 + (3 + index) * SECOND, `198.51.100.${index + 1}`);
    for (let index = 0; index < 4; index += 1) await attemptAt(name, guess, T0 + (3 + index) * SECOND, `198.51.100.${index + 11}`);
    for (let index = 0; index < 4; index += 1) await attemptAt(name, CARA.email, T0 + (3 + index) * SECOND, `198.51.100.${index + 21}`);
    expect(await attemptAt(name, ANA.email, T0 + 8 * SECOND, "203.0.113.1")).toEqual({ ok: false, code: "signin_wait" });
    expect(await attemptAt(name, guess, T0 + 8 * SECOND, "203.0.113.2")).toEqual({ ok: false, code: "signin_wait" });
    expect(await attemptAt(name, CARA.email, T0 + 8 * SECOND, "203.0.113.3")).toEqual({ ok: false, code: "signin_wait" });

    const anaAccount = { id: ana, name: ANA.name, email: ANA.email };
    const caraAccount = { id: cara, name: CARA.name, email: CARA.email };
    const pairs = (calls as { reason: string; account: unknown; networkAddress: string }[]).map((call) => [call.reason, call.account, call.networkAddress]);
    expect(pairs.slice(0, 3)).toEqual([
      ["wrong_password", anaAccount, ADDRESS],
      ["unknown_address", null, ADDRESS],
      ["deactivated", caraAccount, ADDRESS],
    ]);
    expect(pairs.slice(-3)).toEqual([
      ["wait", anaAccount, "203.0.113.1"],
      ["wait", null, "203.0.113.2"],
      ["wait", caraAccount, "203.0.113.3"],
    ]);
    for (const [reason, account] of pairs) {
      if (reason === "unknown_address") expect(account).toBeNull();
      else if (reason === "wrong_password") expect(account).toEqual(anaAccount);
      else if (reason === "deactivated") expect(account).toEqual(caraAccount);
    }
    expect(JSON.stringify(calls).toLowerCase()).not.toContain("guess");
  });

  it("Account changed: a password changed between the attempt and the completion writes no failure entry", async () => {
    const name = "account-changed";
    const id = await seedUser(name, ANA);
    const ticket = ticketOf(await attemptAt(name, ANA.email, T0));
    await runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET password_hash = ? WHERE id = ?`, randomBase64(32), id);
    });
    expect(await completeAt(name, ticket, "failure", T0 + SECOND)).toEqual({ ok: false, code: "signin_failed" });
    expect(await entriesOf(stubFor(name))).toEqual([]);
  });

  it("Expired ticket (limit 1): a completion after the ticket expired writes no entry", async () => {
    const name = "expired-ticket";
    await seedUser(name, ANA);
    const ticket = ticketOf(await attemptAt(name, ANA.email, T0));
    expect(await completeAt(name, ticket, "failure", T0 + SIGNIN_TICKET_TTL_MS + SECOND)).toEqual({ ok: false, code: "signin_failed" });
    expect(await entriesOf(stubFor(name))).toEqual([]);
  });

  it("Set-up open (D-2): sign-in attempts before set-up, waits included, write no entry", async () => {
    const name = "setup-open";
    for (let index = 0; index < 5; index += 1) {
      expect(await triedAt(name, "first@acme.test", "failure", T0 + index * SECOND)).toEqual({ ok: false, code: "signin_failed" });
    }
    expect(await attemptAt(name, "first@acme.test", T0 + 5 * SECOND)).toEqual({ ok: false, code: "signin_wait" });
    expect(await entriesOf(stubFor(name))).toEqual([]);
  });
});

describe("sign-ins in the store (D-2, D-5)", { timeout: 60_000 }, () => {
  it("Sign-in: a right password with no two-step is one signed_in entry, With a password, with the network address", async () => {
    const name = "signed-in";
    const id = await seedUser(name, ANA);
    expect((await triedAt(name, ANA.email, "success", T0)).ok).toBe(true);
    const entries = await entriesOf(stubFor(name));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: "signed_in",
      at: iso(T0),
      actor: { kind: "account", id, name: ANA.name, email: ANA.email, via: null },
      subject: null,
      networkAddress: ADDRESS,
      count: 1,
      detail: { method: "password" },
    });
    expect(describeEntry(entries[0]!, plainTime)).toEqual({ who: "Ana Admin", what: "Signed in", detail: `With a password. From ${ADDRESS}.` });
  });

  it("Rollback (D-1): an append made to throw inside the completion's session step leaves no session and no entry", async () => {
    const name = "rollback";
    await seedUser(name, ANA);
    const ticket = ticketOf(await attemptAt(name, ANA.email, T0));
    const thrown = await runInDurableObject(stubFor(name), async (instance: Installation) => {
      const original = instance.activityLog.append.bind(instance.activityLog);
      instance.activityLog.append = () => {
        throw new Error("append refused for the test");
      };
      try {
        await instance.signIn.complete(ticket, "success", T0, () => T0, null, ADDRESS);
        return null;
      } catch (error) {
        return error;
      } finally {
        instance.activityLog.append = original;
      }
    });
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBeUndefined();
    expect(await sessionCount(stubFor(name))).toBe(0);
    expect(await entriesOf(stubFor(name))).toEqual([]);
  });
});

// --- Through the routes ---------------------------------------------------------------------------

/** One real hash of PASSWORD, made once and copied into seeded accounts. */
let hash: PasswordHash;

beforeAll(async () => {
  hash = await hashPassword(normalisePassword(PASSWORD));
});

async function seeded(name: string, account = ANA): Promise<{ installed: Installed; id: string }> {
  const installed = installationFor(`activity-signin:${name}`);
  const id = await seedAccount(installed.stub, { email: account.email, hash, name: account.name });
  return { installed, id };
}

describe("sign-in events through the routes (D-3, D-5; criteria 2, 7)", { timeout: 120_000 }, () => {
  it("Sign-in: the route records the request's network address on signed_in", async () => {
    const { installed, id } = await seeded("route-signed-in");
    await signedIn(installed.env, ANA.email, PASSWORD, { address: ADDRESS });
    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: "signed_in", actor: { kind: "account", id }, networkAddress: ADDRESS, detail: { method: "password" } });
  });

  it("Wrong password through the route: the failure carries the request's network address", async () => {
    const { installed, id } = await seeded("route-wrong");
    const response = await signIn(installed.env, ANA.email, WRONG, { address: ADDRESS });
    expect(response.status).toBe(401);
    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: "signin_failed", networkAddress: ADDRESS, accounts: [{ id, count: 1 }], detail: { reasons: { wrong_password: 1 } } });
  });

  it("IPv6 (criterion 7): two addresses in one /64 are one entry, shown as the /64", async () => {
    const { installed } = await seeded("route-ipv6");
    expect((await signIn(installed.env, ANA.email, WRONG, { address: "2001:db8:1:2::a" })).status).toBe(401);
    expect((await signIn(installed.env, ANA.email, WRONG, { address: "2001:db8:1:2:ffff::b" })).status).toBe(401);
    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ networkAddress: "2001:db8:1:2::/64", count: 2 });
    expect(describeEntry(entries[0]!, plainTime).who).toBe("2001:db8:1:2::/64");
  });

  it("Unknown network address (I13): without CF-Connecting-IP the failure is grouped under unknown, Who Network address not known", async () => {
    const { installed } = await seeded("route-unknown-address");
    expect((await signIn(installed.env, ANA.email, WRONG)).status).toBe(401);
    expect((await signIn(installed.env, ANA.email, WRONG)).status).toBe(401);
    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ networkAddress: "unknown", count: 2 });
    expect(describeEntry(entries[0]!, plainTime).who).toBe("Network address not known");
  });

  it("Not failures: signin_busy, invalid_input and origin_refused write no entry", async () => {
    const { installed } = await seeded("route-not-failures");
    let release!: () => void;
    const running = new Promise<void>((resolve) => (release = resolve));
    const tasks = [hashQueue.run(() => running)];
    try {
      for (let index = 0; index < HASH_QUEUE_MAX_WAITING; index += 1) tasks.push(hashQueue.run(async () => undefined));
      const busy = await signIn(installed.env, ANA.email, WRONG, { address: ADDRESS });
      expect(((await busy.json()) as { error: { code: string } }).error.code).toBe("signin_busy");
    } finally {
      release();
      await Promise.all(tasks);
    }
    const invalid = await signIn(installed.env, ANA.email, "", { address: ADDRESS });
    expect(((await invalid.json()) as { error: { code: string } }).error.code).toBe("invalid_input");
    const origin = await signIn(installed.env, ANA.email, WRONG, { address: ADDRESS, origin: "https://elsewhere.test" });
    expect(((await origin.json()) as { error: { code: string } }).error.code).toBe("origin_refused");
    expect(await entriesOf(installed.stub)).toEqual([]);
  });

  it("Rollback through the route: an append that throws in the completion's session step answers may_have_been_saved, with no session and no entry", async () => {
    const { installed } = await seeded("route-rollback");
    await runInDurableObject(installed.stub, (instance: Installation) => {
      const original = instance.activityLog.append.bind(instance.activityLog);
      (instance as unknown as { restoreAppend: () => void }).restoreAppend = () => (instance.activityLog.append = original);
      instance.activityLog.append = () => {
        throw new Error("append refused for the test");
      };
    });
    try {
      const response = await signIn(installed.env, ANA.email, PASSWORD, { address: ADDRESS });
      expect(response.status).toBe(500);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("may_have_been_saved");
    } finally {
      await runInDurableObject(installed.stub, (instance: Installation) => (instance as unknown as { restoreAppend: () => void }).restoreAppend());
    }
    expect(await sessionCount(installed.stub)).toBe(0);
    expect(await entriesOf(installed.stub)).toEqual([]);
  });
});

describe("two-step sign-ins through the routes (D-3; criterion 2, I11)", { timeout: 180_000 }, () => {
  /** An account with two-step verification on, turned on from a signed-in browser; the log then holds that sign-in. */
  async function twoStepAccount(name: string) {
    const { installed, id } = await seeded(name);
    const cookies = await signedIn(installed.env, ANA.email, PASSWORD);
    const on = await turnedOnByRoutes(installed.env, cookies, PASSWORD);
    return { installed, id, on };
  }

  /** A fresh browser's right password for the two-step account: answers its cookies, holding the pending cookie. */
  async function pendingFrom(installed: Installed, address = ADDRESS): Promise<Record<string, string>> {
    const response = await signIn(installed.env, ANA.email, PASSWORD, { address });
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ secondStep: true });
    return jarFrom(response);
  }

  function secondStep(installed: Installed, body: unknown, cookies: Record<string, string>, address = ADDRESS) {
    return post(installed.env, SECOND_STEP_PATH, body, { cookies, address });
  }

  it("Two-step sign-in: nothing at the first step; one signed_in with a code, another with a recovery code, each with the network address", async () => {
    const { installed, id, on } = await twoStepAccount("two-step-sign-in");
    const before = (await entriesOf(installed.stub)).length;

    const first = await pendingFrom(installed);
    expect((await entriesOf(installed.stub)).length).toBe(before);
    const withCode = await secondStep(installed, { method: "code", code: await on.codes.next() }, first);
    expect(withCode.status, await withCode.clone().text()).toBe(200);

    const second = await pendingFrom(installed, OTHER_ADDRESS);
    expect((await entriesOf(installed.stub)).length).toBe(before + 1);
    const withRecovery = await secondStep(installed, { method: "recovery", code: on.recoveryCodes[0] }, second, OTHER_ADDRESS);
    expect(withRecovery.status, await withRecovery.clone().text()).toBe(200);

    const entries = await entriesOf(installed.stub);
    expect(entries).toHaveLength(before + 2);
    expect(entries[1]).toMatchObject({ kind: "signed_in", actor: { kind: "account", id }, networkAddress: ADDRESS, detail: { method: "password_and_code" } });
    expect(entries[0]).toMatchObject({ kind: "signed_in", actor: { kind: "account", id }, networkAddress: OTHER_ADDRESS, detail: { method: "password_and_recovery_code" } });
    expect(describeEntry(entries[1]!, plainTime).detail).toBe(`With a password and a two-step code. From ${ADDRESS}.`);
    expect(describeEntry(entries[0]!, plainTime).detail).toBe(`With a password and a recovery code. From ${OTHER_ADDRESS}.`);
  });

  it("Wrong code into a wait: every wrong code is reason wrong two-step code, the one that starts the wait included; a wrong recovery code is wrong recovery code", async () => {
    const { installed, id, on } = await twoStepAccount("wrong-code-wait");
    const cookies = await pendingFrom(installed);
    // Well formed, and none of the ten codes the account was given.
    const madeUp = "aaaa-bbbb-cccc-dddd";
    expect(on.recoveryCodes).not.toContain(madeUp);
    const wrongRecovery = await secondStep(installed, { method: "recovery", code: madeUp }, cookies);
    expect(((await wrongRecovery.json()) as { error: { code: string } }).error.code).toBe("second_step_recovery_code_wrong");
    const recoveryCounted = 1;

    let sent = 0;
    let last = "";
    while (last !== "signin_wait") {
      const response = await secondStep(installed, { method: "code", code: await wrongCodeLive(on.secret) }, cookies);
      last = ((await response.json()) as { error: { code: string } }).error.code;
      expect(["second_step_code_wrong", "signin_wait"]).toContain(last);
      sent += 1;
      expect(sent).toBeLessThanOrEqual(10);
    }
    const entries = failures(await entriesOf(installed.stub));
    expect(entries).toHaveLength(1);
    // The wait ends the pending sign-in, which counts once more beside the codes (SCRUM-345).
    expect(entries[0]).toMatchObject({
      networkAddress: ADDRESS,
      count: sent + recoveryCounted + 1,
      accounts: [{ id, count: sent + recoveryCounted + 1 }],
      detail: { reasons: { wrong_code: sent, wrong_recovery_code: recoveryCounted, second_step_not_completed: 1 } },
    });
    expect((entries[0]!.detail as { reasons: Record<string, number> }).reasons.wait).toBeUndefined();
  });

  it("Wait found first at the second step: reason refused while waiting", async () => {
    const { installed, id, on } = await twoStepAccount("second-step-wait-first");
    // A browser with no marker holds a pending sign-in (the email's count is 1)...
    const cookies = await pendingFrom(installed);
    // ...then four wrong passwords from another network address bring the email's count to five.
    for (let index = 0; index < 4; index += 1) expect((await signIn(installed.env, ANA.email, WRONG, { address: OTHER_ADDRESS })).status).toBe(401);
    const response = await secondStep(installed, { method: "code", code: await on.codes.next() }, cookies);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe("signin_wait");
    const entry = failures(await entriesOf(installed.stub)).find((found) => found.networkAddress === ADDRESS);
    expect(entry).toMatchObject({ count: 2, accounts: [{ id, count: 2 }], detail: { reasons: { wait: 1, second_step_not_completed: 1 } } });
  });

  it("Not a failure: second_step_expired writes no entry", async () => {
    const { installed } = await twoStepAccount("second-step-expired");
    const before = await entriesOf(installed.stub);
    const response = await secondStep(installed, { method: "code", code: "123456" }, {});
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe("second_step_expired");
    expect(await entriesOf(installed.stub)).toEqual(before);
  });
});

// SCRUM-345 (Epic 12 limit 20): a correct password whose second step never comes is one failure, however it ends.
describe("a second step that never comes (SCRUM-345)", { timeout: 240_000 }, () => {
  async function account(name: string) {
    const { installed, id } = await seeded(`second-never-${name}`);
    const on = await turnedOnByRoutes(installed.env, await signedIn(installed.env, ANA.email, PASSWORD), PASSWORD);
    return { installed, id, on };
  }

  /** The password step from `address`, in the browser holding `cookies`: answers its cookies and the reply. */
  async function passwordStep(installed: Installed, cookies: Record<string, string> = {}, address = ADDRESS, run?: string) {
    // A first step counts until a second completes it: cleared, so that many of them meet no wait.
    await sql(installed, `DELETE FROM ${EMAIL_FAILURES_TABLE}`);
    await sql(installed, `DELETE FROM ${ADDRESS_FAILURES_TABLE}`);
    const response = await post(installed.env, SIGN_IN_PATH, { email: ANA.email, password: PASSWORD, ...(run ? { run } : {}) }, { cookies, address });
    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ secondStep: true });
    return jarFrom(response, cookies);
  }

  const pendingOnly = (cookies: Record<string, string>) => Object.fromEntries(Object.entries(cookies).filter(([name]) => name.includes("-p-")));
  const withoutPending = (cookies: Record<string, string>) => Object.fromEntries(Object.entries(cookies).filter(([name]) => !name.includes("-p-")));

  /** Every count of the reason, over all entries. */
  async function notCompleted(installed: Installed): Promise<number> {
    return failures(await entriesOf(installed.stub)).reduce(
      (total, entry) => total + ((entry.detail as { reasons: Record<string, number> }).reasons.second_step_not_completed ?? 0),
      0,
    );
  }

  const sql = <T extends Record<string, SqlStorageValue>>(installed: Installed, query: string, ...bindings: unknown[]) =>
    runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<T>(query, ...bindings).toArray());

  /** The pending rows and their address rows, which must match. */
  async function held(installed: Installed): Promise<[number, number]> {
    const [pending] = await sql<{ n: number }>(installed, `SELECT COUNT(*) AS n FROM ${PENDING_TABLE}`);
    const [addresses] = await sql<{ n: number }>(installed, `SELECT COUNT(*) AS n FROM ${PENDING_ADDRESSES_TABLE}`);
    return [pending!.n, addresses!.n];
  }

  const inStore = (installed: Installed, work: (instance: Installation) => unknown) =>
    runInDurableObject(installed.stub, async (instance: Installation) => void (await work(instance)));

  it("Replaced in the same browser: the earlier one is one failure naming the account and the password step's address, and the new one none yet; the reply is as ever", async () => {
    const { installed, id } = await account("replaced");
    const cookies = await passwordStep(installed);
    expect(await notCompleted(installed)).toBe(0);
    await passwordStep(installed, cookies, OTHER_ADDRESS);
    const entries = failures(await entriesOf(installed.stub));
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      networkAddress: ADDRESS,
      count: 1,
      accounts: [{ id, name: ANA.name, email: ANA.email, count: 1 }],
      detail: { reasons: { second_step_not_completed: 1 }, otherAccounts: 0 },
    });
    expect(describeEntry(entries[0]!, plainTime).detail).toBe(
      "1 failed: second step not completed after a correct password ×1. Accounts tried: Ana Admin (ana@acme.test) ×1.",
    );
    expect(await held(installed)).toEqual([1, 1]);
    // The person filter and the failed sign-ins group find it.
    const found = await runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({ person: id, group: "failed_sign_ins" }, null, 500).entries);
    expect(found).toHaveLength(1);
  });

  it("A completed second step is none, and its address row goes", async () => {
    const { installed, on } = await account("completed");
    const cookies = await passwordStep(installed);
    const done = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies, address: ADDRESS });
    expect(done.status, await done.clone().text()).toBe(200);
    expect(await notCompleted(installed)).toBe(0);
    expect(await held(installed)).toEqual([0, 0]);
  });

  it("Sign-out: with the pending cookie alone, with the session cookie the password step presented, and the leave of a run, one each and none on a repeat", async () => {
    const { installed, on } = await account("sign-out");
    const alone = pendingOnly(await passwordStep(installed));
    expect((await signOut(installed.env, { cookies: alone })).status).toBe(200);
    expect((await signOut(installed.env, { cookies: alone })).status).toBe(200);
    expect(await notCompleted(installed)).toBe(1);

    const bound = withoutPending(await passwordStep(installed, on.cookies));
    expect((await signOut(installed.env, { cookies: bound })).status).toBe(200);
    expect(await notCompleted(installed)).toBe(2);

    const run = "7a".repeat(16);
    await passwordStep(installed, {}, ADDRESS, run);
    for (let repeat = 0; repeat < 2; repeat += 1) {
      const left = await post(installed.env, ROUTES.leaveSignIn.path, { run });
      expect(await left.json()).toEqual({ sessionEnded: false });
    }
    expect(await notCompleted(installed)).toBe(3);
    expect(await held(installed)).toEqual([0, 0]);
  });

  it("The second step after expiry, or after the password changed, is one each; a request refused as invalid discards only one no second step would take", async () => {
    const { installed, id, on } = await account("refused");
    const first = await passwordStep(installed);
    await sql(installed, `UPDATE ${PENDING_TABLE} SET expires_at = ?`, Date.now() - 1);
    const code = await on.codes.next();
    const expired = await post(installed.env, SECOND_STEP_PATH, { method: "code", code }, { cookies: first, address: OTHER_ADDRESS });
    expect(((await expired.json()) as { error: { code: string } }).error.code).toBe("second_step_expired");
    expect(await notCompleted(installed)).toBe(1);
    expect(failures(await entriesOf(installed.stub))[0]).toMatchObject({ networkAddress: ADDRESS });

    const second = await passwordStep(installed);
    const invalid = () => post(installed.env, SIGN_IN_PATH, { email: ANA.email }, { cookies: second });
    expect((await invalid()).status).toBe(400);
    expect(await notCompleted(installed)).toBe(1);
    await sql(installed, `UPDATE ${USERS_TABLE} SET password_hash = ? WHERE id = ?`, randomBase64(32), id);
    expect((await invalid()).status).toBe(400);
    expect(await notCompleted(installed)).toBe(2);
    expect(await held(installed)).toEqual([0, 0]);
  });

  it("A change of the account ends it: two-step reset, sign out everywhere, deactivation and sign out elsewhere, one for each pending sign-in, naming the account as it is now", async () => {
    const { installed, id, on } = await account("account-changes");
    const endings: [string, (instance: Installation) => unknown][] = [
      ["two-step reset or turned off", (instance) => instance.signIn.deletePendingSignIns(id, Date.now())],
      ["sign out everywhere, email change or password reset", (instance) => instance.signIn.endAllSessions(id, Date.now())],
      ["deactivation", (instance) => instance.signIn.endSessionsForDeactivation(id, Date.now())],
    ];
    // First, while the browser that turned verification on still has its session.
    await passwordStep(installed);
    const elsewhere = await post(installed.env, ROUTES.signOutOthers.path, { accountId: id }, { cookies: on.cookies });
    expect(elsewhere.status, await elsewhere.clone().text()).toBe(200);
    expect(await notCompleted(installed)).toBe(1);
    let expected = 1;
    for (const [what, end] of endings) {
      // Two pending sign-ins of one account, in two browsers.
      await passwordStep(installed);
      await passwordStep(installed, {}, OTHER_ADDRESS);
      await inStore(installed, end);
      expected += 2;
      expect(await notCompleted(installed), what).toBe(expected);
      await inStore(installed, end);
      expect(await notCompleted(installed), what).toBe(expected);
      expect(await held(installed), what).toEqual([0, 0]);
    }

    // From an address of its own, so that its entry is a new one and names the account afresh.
    const fresh = "192.0.2.99";
    await passwordStep(installed, {}, fresh);
    await sql(installed, `UPDATE ${USERS_TABLE} SET name = 'Ana Renamed', active = 0 WHERE id = ?`, id);
    await inStore(installed, (instance) => instance.signIn.deletePendingSignIns(id, Date.now()));
    const [renamed] = failures(await entriesOf(installed.stub)).filter((entry) => entry.networkAddress === fresh);
    expect(renamed!.accounts).toMatchObject([{ id, name: "Ana Renamed", count: 1 }]);
    expect(await notCompleted(installed)).toBe(expected + 1);
  });

  /**
   * A second step under way in another browser, then `act` through its real caller: that pending sign-in is one
   * failure, however many steps of the caller delete pending rows, and no row is left.
   */
  async function countsOnce(installed: Installed, act: () => Promise<Response>) {
    await passwordStep(installed, {}, OTHER_ADDRESS);
    const before = await notCompleted(installed);
    const response = await act();
    expect(response.status, await response.clone().text()).toBe(200);
    expect((await notCompleted(installed)) - before).toBe(1);
    expect(await held(installed)).toEqual([0, 0]);
  }

  const otherAdministrator = (installed: Installed) => gateAccountOn(installed, { email: BEN.email, name: BEN.name, role: "administrator" });

  it("Administrator recovery, which resets two-step verification and ends every session, counts a pending sign-in once", async () => {
    const { installed } = await account("caller-recovery");
    const code = randomRecoveryCode();
    const secret = { v: 1, email: ANA.email, codeHash: await sha256Hex(normaliseSetupCode(code)), expiresAt: Date.now() + 30 * 60_000 };
    const env = { ...installed.env, ADMIN_RECOVERY: JSON.stringify(secret) } as Env;
    await countsOnce(installed, () => post(env, ROUTES.adminRecoveryUse.path, { code, password: "a new passphrase for the recovery" }));
  });

  it("An administrator's two-step reset counts the person's pending sign-in once", async () => {
    const { installed, id } = await account("caller-two-step-reset");
    const ben = await otherAdministrator(installed);
    await countsOnce(installed, () => post(installed.env, ROUTES.accountTwoStepReset.path, { accountId: ben.accountId, userId: id }, { cookies: ben.cookies }));
  });

  it("Turning one's own two-step verification off counts a pending sign-in once", async () => {
    const { installed, id, on } = await account("caller-turn-off");
    await countsOnce(installed, () => post(installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: id, password: PASSWORD }, { cookies: on.cookies }));
  });

  it("Use of a reset link counts a pending sign-in once", async () => {
    const { installed, id } = await account("caller-reset-link");
    const link = await prepareResetLink();
    await inStore(installed, (instance) => instance.resetLinks.issueByEmail(id, Date.now(), link));
    await countsOnce(installed, () => post(installed.env, ROUTES.resetLinkUse.path, { secret: link.secret, password: "a new passphrase from the link" }));
  });

  it("A pending row from an earlier build, with no address row, is recorded as from an address not known", async () => {
    const { installed, id } = await account("earlier-build");
    await passwordStep(installed);
    await sql(installed, `DELETE FROM ${PENDING_ADDRESSES_TABLE}`);
    await inStore(installed, (instance) => instance.signIn.deletePendingSignIns(id, Date.now()));
    expect(failures(await entriesOf(installed.stub))[0]).toMatchObject({ networkAddress: "unknown", detail: { reasons: { second_step_not_completed: 1 } } });
  });

  it("A row goes with its entry or not at all: when the entry cannot be written, the pending sign-in stays", async () => {
    const { installed, id } = await account("unwritten");
    await passwordStep(installed);
    await inStore(installed, (instance) => {
      const log = instance.activityLog;
      const original = log.recordFailure.bind(log);
      log.recordFailure = () => {
        throw new Error("disk full");
      };
      try {
        expect(() => instance.signIn.deletePendingSignIns(id, Date.now())).toThrow("disk full");
      } finally {
        log.recordFailure = original;
      }
    });
    expect(await held(installed)).toEqual([1, 1]);
    expect(await notCompleted(installed)).toBe(0);
  });

  it("At the minute's cap it is counted in the overflow entry", async () => {
    const { installed, id } = await account("cap");
    await passwordStep(installed);
    const now = Date.now();
    await inStore(installed, (instance) => {
      for (let index = 0; index < 100; index += 1) {
        instance.activityLog.recordFailure({ event: "signin", networkAddress: `198.51.100.${index}`, reason: "unknown_address", account: null }, now);
      }
      instance.signIn.deletePendingSignIns(id, now);
    });
    const overflow = (await entriesOf(installed.stub)).filter((entry) => entry.kind === "signin_failed" && entry.networkAddress === null);
    expect(overflow).toHaveLength(1);
    expect(overflow[0]).toMatchObject({ detail: { reasons: { second_step_not_completed: 1 } } });
  });

  const jobsOf = (installed: Installed) =>
    runInDurableObject(installed.stub, async (_instance, state) => ({
      jobs: state.storage.sql.exec<{ kind: string; due_at: number }>("SELECT kind, due_at FROM _alarm_schedule WHERE kind = 'pending_sign_ins'").toArray(),
      alarm: await state.storage.getAlarm(),
    }));
  const expiries = async (installed: Installed) =>
    (await sql<{ expires_at: number }>(installed, `SELECT expires_at FROM ${PENDING_TABLE} ORDER BY expires_at`)).map((row) => row.expires_at);
  const runAt = (installed: Installed, at: number) =>
    inStore(installed, async (instance) => {
      instance.pendingSignInJob.clock = { now: () => at };
      await instance["runDueWork"](at);
    });

  it("Expiry on a quiet installation: the alarm records each pending sign-in at its expiry, moves on to the next, cancels itself, and a later sign-in records none again", async () => {
    const { installed } = await account("alarm");
    await passwordStep(installed);
    const [first] = await expiries(installed);
    expect((await jobsOf(installed)).jobs).toEqual([{ kind: "pending_sign_ins", due_at: first }]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await passwordStep(installed, {}, OTHER_ADDRESS);
    const [, second] = await expiries(installed);
    // The later one does not move the earlier due time.
    expect((await jobsOf(installed)).jobs).toEqual([{ kind: "pending_sign_ins", due_at: first }]);

    await runAt(installed, first!);
    expect(await notCompleted(installed)).toBe(1);
    expect(failures(await entriesOf(installed.stub))[0]).toMatchObject({ at: iso(first!), networkAddress: ADDRESS });
    expect(await jobsOf(installed)).toEqual({ jobs: [{ kind: "pending_sign_ins", due_at: second }], alarm: second });

    await runAt(installed, second!);
    expect(await notCompleted(installed)).toBe(2);
    expect(await held(installed)).toEqual([0, 0]);
    expect(await jobsOf(installed)).toEqual({ jobs: [], alarm: null });

    await signIn(installed.env, "nobody@acme.test", WRONG);
    expect(await notCompleted(installed)).toBe(2);
  });

  /** Adds `count` pending sign-ins of the account, with no address row, all expiring at `expiresAt`. */
  async function insertPending(installed: Installed, id: string, count: number, expiresAt: number) {
    for (let index = 0; index < count; index += 1) {
      await sql(
        installed,
        `INSERT INTO ${PENDING_TABLE} (token_hash, user_id, email_key, hash_identity, expires_at) VALUES (?, ?, 'key', 'identity', ?)`,
        `old-${index}`,
        id,
        expiresAt,
      );
    }
  }

  it("More pending sign-ins of one expiry than a batch: the alarm stays due after the first run and records the rest at the next", async () => {
    const { installed, id } = await account("alarm-backlog");
    await passwordStep(installed);
    const [expiry] = await expiries(installed);
    await insertPending(installed, id, PRUNE_BATCH, expiry!);

    await runAt(installed, expiry!);
    expect(await notCompleted(installed)).toBe(PRUNE_BATCH);
    expect(await jobsOf(installed)).toEqual({ jobs: [{ kind: "pending_sign_ins", due_at: expiry! + 1 }], alarm: expiry! + 1 });

    await runAt(installed, expiry! + 1);
    expect(await notCompleted(installed)).toBe(PRUNE_BATCH + 1);
    expect(await jobsOf(installed)).toEqual({ jobs: [], alarm: null });
  });

  it("A due time that cannot be set costs one log line and not the password step's answer; the next pending sign-in sets it", async () => {
    const { installed } = await account("alarm-unset");
    const lines: string[] = [];
    const log = vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => void lines.push(args.map(String).join(" ")));
    try {
      await sql(installed, "CREATE TRIGGER no_due BEFORE INSERT ON _alarm_schedule BEGIN SELECT RAISE(ABORT, 'refused for the test'); END");
      // Answers 200 with `secondStep`, which `passwordStep` checks.
      await passwordStep(installed);
      expect(lines.filter((line) => line.includes("pending_sign_in"))).toEqual([JSON.stringify({ event: "pending_sign_in_due_failed", object: "installation" })]);
      expect(await jobsOf(installed)).toEqual({ jobs: [], alarm: null });
    } finally {
      log.mockRestore();
      await sql(installed, "DROP TRIGGER IF EXISTS no_due");
    }
    await passwordStep(installed, {}, OTHER_ADDRESS);
    const [first] = await expiries(installed);
    expect(await jobsOf(installed)).toEqual({ jobs: [{ kind: "pending_sign_ins", due_at: first }], alarm: first });
  });

  it("A completed sign-in leaves the alarm to find nothing and cancel itself", async () => {
    const { installed, on } = await account("alarm-completed");
    const cookies = await passwordStep(installed);
    const [expiry] = await expiries(installed);
    const done = await post(installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies, address: ADDRESS });
    expect(done.status).toBe(200);
    await runAt(installed, expiry!);
    expect(await notCompleted(installed)).toBe(0);
    expect((await jobsOf(installed)).jobs).toEqual([]);
  });

  it("Expired rows left with no alarm are recorded by the pruning of the next sign-in attempt, more than one batch in several", async () => {
    const { installed, id } = await account("pruned");
    await passwordStep(installed);
    await sql(installed, `UPDATE ${PENDING_TABLE} SET expires_at = ?`, Date.now() - 1);
    // A sign-in prunes twice, at its attempt and at its completion.
    await insertPending(installed, id, 2 * PRUNE_BATCH, Date.now() - 1);
    await signIn(installed.env, "nobody@acme.test", WRONG);
    expect(await notCompleted(installed)).toBe(2 * PRUNE_BATCH);
    await signIn(installed.env, "nobody@acme.test", WRONG);
    expect(await notCompleted(installed)).toBe(2 * PRUNE_BATCH + 1);
    expect(await held(installed)).toEqual([0, 0]);
  });

  it("The pruning deletes an address row left with no pending sign-in once it has expired, and keeps one that has not", async () => {
    const { installed } = await account("orphan-address");
    const add = (hash: string, expiresAt: number) =>
      sql(installed, `INSERT INTO ${PENDING_ADDRESSES_TABLE} (token_hash, address, expires_at) VALUES (?, ?, ?)`, hash, ADDRESS, expiresAt);
    await add("orphan-expired", Date.now() - 1);
    await add("orphan-live", Date.now() + 60_000);
    await signIn(installed.env, "nobody@acme.test", WRONG);
    expect(await sql(installed, `SELECT token_hash FROM ${PENDING_ADDRESSES_TABLE}`)).toEqual([{ token_hash: "orphan-live" }]);
    expect(await notCompleted(installed)).toBe(0);
  });
});

describe("sign-outs through the routes (D-2; criterion 2, I6, I12)", { timeout: 120_000 }, () => {
  it("Sign-out (I6): a live session's sign-out is one signed_out entry; a repeat and an unknown cookie write none", async () => {
    const { installed, id } = await seeded("sign-out");
    const cookies = await signedIn(installed.env, ANA.email, PASSWORD, { address: ADDRESS });
    expect((await signOut(installed.env, { cookies })).status).toBe(200);
    expect((await signOut(installed.env, { cookies })).status).toBe(200);
    const unknown = Object.fromEntries(Object.keys(cookies).map((key) => [key, "x".repeat(43)]));
    expect((await signOut(installed.env, { cookies: unknown })).status).toBe(200);
    const entries = await entriesOf(installed.stub);
    expect(entries.map((entry) => entry.kind)).toEqual(["signed_out", "signed_in"]);
    expect(entries[0]).toMatchObject({ actor: { kind: "account", id, name: ANA.name, email: ANA.email }, subject: null, networkAddress: null, detail: {} });
    expect(describeEntry(entries[0]!, plainTime)).toEqual({ who: "Ana Admin", what: "Signed out", detail: "This browser's session ended." });
  });

  it("Sign-out of a stale session: a session past its idle limit but not yet pruned is ended with no signed_out entry", async () => {
    const { installed } = await seeded("sign-out-stale");
    const cookies = await signedIn(installed.env, ANA.email, PASSWORD, { address: ADDRESS });
    await runInDurableObject(installed.stub, (_instance, state) => {
      state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, IDLE_LIMIT_MS + SECOND);
    });
    expect(await sessionCount(installed.stub)).toBe(1);
    expect((await signOut(installed.env, { cookies })).status).toBe(200);
    expect(await sessionCount(installed.stub)).toBe(0);
    expect((await entriesOf(installed.stub)).map((entry) => entry.kind)).toEqual(["signed_in"]);
  });

  it("Sign-out on a rotated-away cookie: the walk ends the live successor and writes exactly one signed_out naming the account", async () => {
    const { installed, id } = await seeded("sign-out-rotated");
    const first = await signedIn(installed.env, ANA.email, PASSWORD);
    await signedIn(installed.env, ANA.email, PASSWORD);
    const ended = await post(installed.env, ROUTES.signOutOthers.path, { accountId: id }, { cookies: first });
    expect(ended.status, await ended.clone().text()).toBe(200);
    expect(jarFrom(ended, first)).not.toEqual(first);
    // The first browser's cookies from before the rotation.
    expect((await signOut(installed.env, { cookies: first })).status).toBe(200);
    expect(await sessionCount(installed.stub)).toBe(0);
    const signedOut = (await entriesOf(installed.stub)).filter((entry) => entry.kind === "signed_out");
    expect(signedOut).toHaveLength(1);
    expect(signedOut[0]).toMatchObject({ actor: { kind: "account", id, name: ANA.name, email: ANA.email } });
  });

  it("Elsewhere (I12): sign out everywhere else writes signed_out_elsewhere, with and without other sessions", async () => {
    const { installed, id } = await seeded("sign-out-elsewhere");
    const first = await signedIn(installed.env, ANA.email, PASSWORD);
    await signedIn(installed.env, ANA.email, PASSWORD);
    const ended = await post(installed.env, ROUTES.signOutOthers.path, { accountId: id }, { cookies: first });
    expect(ended.status, await ended.clone().text()).toBe(200);
    const rotated = jarFrom(ended, first);
    const none = await post(installed.env, ROUTES.signOutOthers.path, { accountId: id }, { cookies: rotated });
    expect(none.status, await none.clone().text()).toBe(200);
    const entries = (await entriesOf(installed.stub)).filter((entry) => entry.kind === "signed_out_elsewhere");
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({ actor: { kind: "account", id, name: ANA.name, email: ANA.email }, subject: null, detail: { sessionsEnded: true } });
    expect(entries[0]).toMatchObject({ detail: { sessionsEnded: false } });
    expect(describeEntry(entries[1]!, plainTime).detail).toBe("Every other session of this account ended.");
    expect(describeEntry(entries[0]!, plainTime).detail).toBe("No other session was live.");
  });
});
