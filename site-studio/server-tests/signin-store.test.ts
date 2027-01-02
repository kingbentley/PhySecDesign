import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { markerCookieName } from "../server/auth/marker";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, sessionCookieName, sessionTokenHash, sha256Hex } from "../server/auth/session";
import { setupCodeFingerprint } from "../server/auth/setupCode";
import { hashTicket } from "../server/auth/ticket";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import { ACCOUNT_ADMIN_ROUTES, MEMBERSHIP_ROUTES, TOKEN_ROUTES, type Installation } from "../server/installation/Installation";
import {
  hashIdentity,
  ADDRESS_FAILURES_TABLE,
  EMAIL_FAILURES_TABLE,
  IDENTITY_TABLE,
  PRUNE_BATCH,
  SESSION_DETAILS_TABLE,
  SESSION_ROTATIONS_TABLE,
  SESSIONS_TABLE,
  SIGNIN_TABLES,
  TICKETS_TABLE,
  recordUseInput,
  type SignInAttemptCounted,
  type SignInCompleted,
} from "../server/installation/signInStore";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { invitationSecretHash, type InvitationCreated } from "../server/installation/invitationStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { gateInputFor } from "./signin-helpers";
import { callObject } from "../server/objects/call";
import type { ObjectBase } from "../server/objects/ObjectBase";
import { BELOW_THRESHOLD_CLEAR_MS, IDLE_LIMIT_MS, MARKER_MAX_AGE_MS, SESSION_MAX_AGE_MS, SIGNIN_TICKET_TTL_MS } from "../shared/signin";
import { tableExists } from "./helpers";
import { accessTokenFixtures, newDeploymentKey, TWO_STEP_OPERATIONS, twoStepFixtures } from "./two-step-fixtures";

// The installation object's sign-in storage (story 1.3, spec 1): the I/O matrix's store rows, the
// ticket binding and its expiry, the stand-in refusal, HMAC email keys, the marker count, clearing,
// the unknown address, bounded pruning, the identifier, the 30-day boundary, the read-only session
// read, and which operations touch the sessions table (CAP-3 storage, CAP-6, CAP-7, CAP-8, CAP-11).

const SECOND = 1000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 10, 20, 12, 0, 0);
const ADDRESS = "198.51.100.1";

function stubFor(name: string) {
  return env.INSTALLATION.get(env.INSTALLATION.idFromName(name));
}

function idFor(name: string) {
  return env.INSTALLATION.idFromName(name);
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Adds an account straight to the users table, with a made-up hash (no check runs in these tests). */
async function seedUser(name: string, email: string, options: { userName?: string; active?: 0 | 1 } = {}): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, 'administrator', ?, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      email,
      options.userName ?? "Dana Admin",
      options.active ?? 1,
      randomBase64(16),
      randomBase64(32),
      new Date(T0).toISOString(),
    );
  });
  return id;
}

async function seedSettings(name: string, installationName = "Acme Security", publicAddress = "https://survey.acme.test") {
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET installation_name = excluded.installation_name, public_address = excluded.public_address`,
      installationName,
      publicAddress,
      new Date(T0).toISOString(),
    );
  });
}

type Attempt = { outcome: "counted"; value: SignInAttemptCounted } | { outcome: string; retryAfterSeconds?: number };

async function attemptAt(name: string, email: string, now: number, options: { address?: string; cookies?: Record<string, string> } = {}): Promise<Attempt> {
  return runInDurableObject(stubFor(name), async (instance: Installation) => {
    try {
      const value = await instance.signIn.attempt({ email, address: options.address ?? ADDRESS, cookies: options.cookies ?? {} }, now);
      return { outcome: "counted" as const, value };
    } catch (error) {
      const refusal = error as { code?: string; retryAfterSeconds?: number };
      return { outcome: refusal.code ?? String(error), retryAfterSeconds: refusal.retryAfterSeconds };
    }
  });
}

function ticketOf(attempt: Attempt): string {
  if (attempt.outcome !== "counted") throw new Error(`attempt refused: ${attempt.outcome}`);
  return (attempt as { value: SignInAttemptCounted }).value.ticket;
}

type Completion = { outcome: "signedIn"; value: SignInCompleted } | { outcome: string };

async function completeAt(name: string, ticket: string, outcome: "success" | "failure", now: number): Promise<Completion> {
  return runInDurableObject(stubFor(name), async (instance: Installation) => {
    try {
      return { outcome: "signedIn" as const, value: await instance.signIn.complete(ticket, outcome, now) };
    } catch (error) {
      return { outcome: (error as { code?: string }).code ?? String(error) };
    }
  });
}

function signedIn(completion: Completion): SignInCompleted {
  if (completion.outcome !== "signedIn") throw new Error(`completion refused: ${completion.outcome}`);
  return (completion as { value: SignInCompleted }).value;
}

/** Signs in at `now` and answers the completion and the browser's two cookies. */
async function signInAt(name: string, email: string, now: number, options: { address?: string; cookies?: Record<string, string> } = {}) {
  const done = signedIn(await completeAt(name, ticketOf(await attemptAt(name, email, now, options)), "success", now));
  return {
    done,
    cookies: { [sessionCookieName(done.identifier)]: done.sessionToken, [markerCookieName(done.identifier)]: done.marker },
  };
}

function countsOf(name: string) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.counts());
}

function emailKeyOf(name: string, email: string) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.emailKey(email));
}

function sessionsOf(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${SESSIONS_TABLE} ORDER BY token_hash`).toArray());
}

function identifierOf(name: string) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.identifier());
}

function sessionInfoAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, now));
}

/** Fails the given email `count` times at `now`, each with its ticket completed as a failure. */
async function failTimes(name: string, email: string, count: number, now: number, options: { address?: string; cookies?: Record<string, string> } = {}) {
  for (let index = 0; index < count; index += 1) {
    const attempt = await attemptAt(name, email, now, options);
    expect(attempt.outcome, `failure ${index + 1}`).toBe("counted");
    expect((await completeAt(name, ticketOf(attempt), "failure", now)).outcome).toBe("signin_failed");
  }
}

describe("the tables and the identifier", () => {
  it("are created with the object; the identifier survives a restart and a change of public address (D-1, V-11)", async () => {
    const name = "signin-identity";
    const tables = await runInDurableObject(stubFor(name), (_instance, state) => SIGNIN_TABLES.map((table) => tableExists(state.storage.sql, table)));
    expect(tables.every(Boolean)).toBe(true);
    const identifier = await identifierOf(name);
    expect(identifier).toMatch(/^[0-9a-f]{32}$/);

    await seedSettings(name, "Acme Security", "https://survey.acme.test");
    await seedSettings(name, "Acme Security", "https://new-address.acme.test");
    expect(await identifierOf(name)).toBe(identifier);

    const before = await runInDurableObject(stubFor(name), (instance: ObjectBase) => instance.startId);
    await evictDurableObject(stubFor(name));
    expect(await runInDurableObject(stubFor(name), (instance: ObjectBase) => instance.startId)).not.toBe(before);
    expect(await identifierOf(name)).toBe(identifier);
    const identityRows = await runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${IDENTITY_TABLE}`).toArray());
    expect(identityRows).toHaveLength(1);

    // Another installation has another identifier.
    expect(await identifierOf("signin-identity-other")).not.toBe(identifier);
  });
});

describe("the identity of a stored hash", () => {
  it("is the same digest for the same salt and value, and another when either changes", () => {
    const stored = { password_salt: "c2FsdA==", password_hash: "dmFsdWU=" };
    const identity = hashIdentity(stored);
    expect(identity).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIdentity({ ...stored })).toBe(identity);
    expect(hashIdentity({ ...stored, password_salt: "b3RoZXI=" })).not.toBe(identity);
    expect(hashIdentity({ ...stored, password_hash: "b3RoZXI=" })).not.toBe(identity);
  });
});

describe("an attempt", () => {
  it("for a known email under the limits is counted for the email and the address and answers the stored hash and a bound ticket", async () => {
    const name = "attempt-known";
    const userId = await seedUser(name, "dana@acme.test");
    const presented = newSessionToken();
    const identifier = await identifierOf(name);
    const attempt = await attemptAt(name, "  Dana@ACME.test ", T0, { cookies: { [sessionCookieName(identifier)]: presented } });
    expect(attempt.outcome).toBe("counted");
    const value = (attempt as { value: SignInAttemptCounted }).value;
    const stored = await runInDurableObject(stubFor(name), (_instance, state) =>
      state.storage.sql.exec<{ password_salt: string; password_hash: string }>(`SELECT password_salt, password_hash FROM ${USERS_TABLE}`).one(),
    );
    expect(value).toEqual({
      identifier,
      ticket: expect.stringMatching(/^[0-9a-f]{64}$/),
      standIn: false,
      passwordHash: { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: stored.password_salt, hash: stored.password_hash },
    });

    const emailKey = await emailKeyOf(name, "dana@acme.test");
    const counts = await countsOf(name);
    expect(counts.byEmail).toEqual([{ emailKey, failures: 1, lastFailureAt: T0, clearsAt: T0 + BELOW_THRESHOLD_CLEAR_MS }]);
    expect(counts.byAddress).toEqual([{ address: ADDRESS, at: T0, clearsAt: T0 + 15 * MINUTE }]);

    // The ticket is bound inside the object to the account, the email key, the address row, the
    // stored hash's identity and the presented session's hash.
    const ticketRow = await runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${TICKETS_TABLE}`).one());
    expect(ticketRow).toEqual({
      ticket: await hashTicket(value.ticket),
      user_id: userId,
      email_key: emailKey,
      address_failure_id: expect.any(Number),
      marker_id: null,
      hash_identity: await sha256Hex(`${stored.password_salt}.${stored.password_hash}`),
      presented_session_hash: await sessionTokenHash(presented),
      expires_at: T0 + SIGNIN_TICKET_TTL_MS,
    });
  });

  it("for an unknown or inactive email is counted the same and answers the stand-in signal in the same shape", async () => {
    const name = "attempt-unknown";
    await seedUser(name, "dana@acme.test");
    await seedUser(name, "gone@acme.test", { active: 0 });
    const known = await attemptAt(name, "dana@acme.test", T0);
    for (const email of ["nobody@acme.test", "gone@acme.test"]) {
      const attempt = await attemptAt(name, email, T0);
      expect(attempt.outcome).toBe("counted");
      const value = (attempt as { value: SignInAttemptCounted }).value;
      expect(value).toEqual({ identifier: expect.any(String), ticket: expect.stringMatching(/^[0-9a-f]{64}$/), standIn: true, passwordHash: null });
      expect(Object.keys(value).sort()).toEqual(Object.keys((known as { value: SignInAttemptCounted }).value).sort());
    }
    const counts = await countsOf(name);
    expect(counts.byEmail.map((row) => row.failures)).toEqual([1, 1, 1]);
    expect(counts.byAddress).toHaveLength(3);
    const standInTickets = await runInDurableObject(stubFor(name), (_instance, state) =>
      state.storage.sql.exec(`SELECT COUNT(*) AS n FROM ${TICKETS_TABLE} WHERE user_id IS NULL AND hash_identity IS NULL`).one(),
    );
    expect(standInTickets.n).toBe(2);
  });

  it("keys an email's count by HMAC-SHA-256 under the object's key, never the email or its plain hash (A-13)", async () => {
    const name = "attempt-hmac";
    await attemptAt(name, "Someone@Acme.test", T0);
    const key = await emailKeyOf(name, "someone@acme.test");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(await emailKeyOf(name, "  SOMEONE@acme.TEST")).toBe(key);
    const plain = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("someone@acme.test")))]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    expect(key).not.toBe(plain);
    // Another installation's key gives another value for the same email.
    expect(await emailKeyOf("attempt-hmac-other", "someone@acme.test")).not.toBe(key);
    const everything = await runInDurableObject(stubFor(name), (_instance, state) =>
      JSON.stringify(SIGNIN_TABLES.map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray())),
    );
    expect(everything.toLowerCase()).not.toContain("someone");
  });

  it("while set-up is open takes the stand-in path", async () => {
    const attempt = await attemptAt("attempt-setup-open", "dana@acme.test", T0);
    expect(attempt.outcome === "counted" && (attempt as { value: SignInAttemptCounted }).value.standIn).toBe(true);
  });
});

describe("the email's count (D-2 as amended)", () => {
  it("makes an email wait after 5 failures in a row, doubling to 15 minutes; refused attempts are not counted", async () => {
    const name = "email-wait";
    await seedUser(name, "dana@acme.test");
    await failTimes(name, "dana@acme.test", 5, T0);
    let now = T0;
    for (const waitMinutes of [1, 2, 4, 8, 15, 15]) {
      const during = await attemptAt(name, "dana@acme.test", now + 1000, { address: `203.0.113.${waitMinutes}` });
      expect(during).toEqual({ outcome: "signin_wait", retryAfterSeconds: waitMinutes * 60 - 1 });
      now += waitMinutes * MINUTE;
      await failTimes(name, "dana@acme.test", 1, now);
    }
    expect((await countsOf(name)).byEmail[0]!.failures).toBe(11);
  });

  it("applies the same wait to an email with no account", async () => {
    const name = "email-wait-unknown";
    await seedUser(name, "dana@acme.test");
    await failTimes(name, "dana@acme.test", 5, T0);
    await failTimes(name, "nobody@acme.test", 5, T0, { address: "203.0.113.9" });
    expect(await attemptAt(name, "dana@acme.test", T0 + 10 * SECOND)).toEqual(await attemptAt(name, "nobody@acme.test", T0 + 10 * SECOND));
    expect((await attemptAt(name, "nobody@acme.test", T0 + 10 * SECOND)).outcome).toBe("signin_wait");
  });

  it("clears 15 minutes after its wait ended", async () => {
    const name = "email-cleared-after-wait";
    await failTimes(name, "dana@acme.test", 5, T0);
    // The wait ended at T0 + 1 minute; just before 15 minutes later the count is still held.
    await failTimes(name, "dana@acme.test", 1, T0 + MINUTE + 15 * MINUTE - 1);
    expect((await countsOf(name)).byEmail[0]!.failures).toBe(6);
    const last = T0 + 16 * MINUTE - 1;
    // Six failures wait 2 minutes; 15 minutes after that the count starts again.
    await failTimes(name, "dana@acme.test", 1, last + 2 * MINUTE + 15 * MINUTE);
    expect((await countsOf(name)).byEmail[0]!.failures).toBe(1);
  });

  it("below 5 clears 24 hours after its last failure, and otherwise keeps counting (E-8)", async () => {
    const cleared = "email-cleared-below";
    await failTimes(cleared, "dana@acme.test", 4, T0);
    await failTimes(cleared, "dana@acme.test", 1, T0 + 24 * 60 * MINUTE);
    expect((await countsOf(cleared)).byEmail[0]!.failures).toBe(1);

    const kept = "email-kept-below";
    await failTimes(kept, "dana@acme.test", 4, T0);
    await failTimes(kept, "dana@acme.test", 1, T0 + 15 * MINUTE);
    expect((await countsOf(kept)).byEmail[0]!.failures).toBe(5);
    expect((await attemptAt(kept, "dana@acme.test", T0 + 15 * MINUTE + SECOND)).outcome).toBe("signin_wait");
    // Just under 24 hours is still held.
    const held = "email-held-below";
    await failTimes(held, "dana@acme.test", 4, T0);
    await failTimes(held, "dana@acme.test", 1, T0 + 24 * 60 * MINUTE - 1);
    expect((await countsOf(held)).byEmail[0]!.failures).toBe(5);
  });
});

describe("the address's count (D-2 as amended, D-11)", () => {
  it("makes a known address wait at 20 failures within 15 minutes, whatever the emails; refused attempts are not counted", async () => {
    const name = "address-wait";
    for (let index = 0; index < 20; index += 1) await failTimes(name, `person${index}@acme.test`, 1, T0 + index * SECOND);
    const last = T0 + 19 * SECOND;
    expect(await attemptAt(name, "fresh@acme.test", last + 10 * SECOND)).toEqual({ outcome: "signin_wait", retryAfterSeconds: 50 });
    expect((await countsOf(name)).byAddress).toHaveLength(20);
    // Another address is not held.
    expect((await attemptAt(name, "fresh@acme.test", last + 10 * SECOND, { address: "198.51.100.2" })).outcome).toBe("counted");
    // After the wait, the 21st is counted and the next wait is 2 minutes.
    await failTimes(name, "fresh2@acme.test", 1, last + MINUTE);
    expect(await attemptAt(name, "fresh3@acme.test", last + MINUTE + SECOND)).toEqual({ outcome: "signin_wait", retryAfterSeconds: 119 });
  });

  it("counts over a rolling 15 minutes below 20", async () => {
    const name = "address-rolling";
    for (let index = 0; index < 19; index += 1) await failTimes(name, `person${index}@acme.test`, 1, T0);
    // At 15 minutes the 19 have left the window: this is the first again, and no wait follows.
    await failTimes(name, "late@acme.test", 1, T0 + 15 * MINUTE);
    expect(await attemptAt(name, "late2@acme.test", T0 + 15 * MINUTE + SECOND)).toMatchObject({ outcome: "counted" });
  });

  it("keeps a waiting address's failures counted until 15 minutes after its wait ends", async () => {
    const name = "address-kept";
    for (let index = 0; index < 20; index += 1) await failTimes(name, `person${index}@acme.test`, 1, T0);
    expect(await attemptAt(name, "x@acme.test", T0 + 30 * SECOND)).toEqual({ outcome: "signin_wait", retryAfterSeconds: 30 });
    // 15.5 minutes on, the failures are older than the window but held: this is the 21st.
    const at = T0 + 15 * MINUTE + 30 * SECOND;
    await failTimes(name, "y@acme.test", 1, at);
    expect(await attemptAt(name, "z@acme.test", at + SECOND)).toEqual({ outcome: "signin_wait", retryAfterSeconds: 119 });
    // 21 failures wait 2 minutes, so all 21 are held until 17 minutes after the 21st: just before
    // then, one more is counted as the 22nd and starts a 4-minute wait.
    await failTimes(name, "z@acme.test", 1, at + 17 * MINUTE - SECOND);
    expect(await attemptAt(name, "w@acme.test", at + 17 * MINUTE)).toEqual({ outcome: "signin_wait", retryAfterSeconds: 4 * 60 - 1 });
  });

  it("has no count and no wait for an unknown address; the email counts hold alone (D-11, A-7, E-2)", async () => {
    const name = "address-unknown";
    for (let index = 0; index < 25; index += 1) await failTimes(name, `person${index}@acme.test`, 1, T0, { address: "unknown" });
    expect((await countsOf(name)).byAddress).toEqual([]);
    expect((await attemptAt(name, "another@acme.test", T0 + SECOND, { address: "unknown" })).outcome).toBe("counted");
    await failTimes(name, "target@acme.test", 5, T0, { address: "unknown" });
    expect((await attemptAt(name, "target@acme.test", T0 + SECOND, { address: "unknown" })).outcome).toBe("signin_wait");
  });

  it("lets a marker holder sign in after 25 failures from the unknown address over different emails", async () => {
    const name = "address-unknown-marker";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0, { address: "unknown" });
    for (let index = 0; index < 25; index += 1) await failTimes(name, `person${index}@acme.test`, 1, T0 + SECOND, { address: "unknown" });
    await failTimes(name, "dana@acme.test", 5, T0 + SECOND, { address: "unknown" });
    const attempt = await attemptAt(name, "dana@acme.test", T0 + 2 * SECOND, { address: "unknown", cookies });
    expect((await completeAt(name, ticketOf(attempt), "success", T0 + 2 * SECOND)).outcome).toBe("signedIn");
  });
});

describe("the marker (D-2 amended, D-3, CA-44, E-1, V-1)", () => {
  async function lockedWithMarker(name: string) {
    await seedUser(name, "dana@acme.test");
    const { cookies, done } = await signInAt(name, "dana@acme.test", T0, { address: "192.0.2.50" });
    // Someone else locks the email from their own address.
    await failTimes(name, "dana@acme.test", 5, T0 + MINUTE, { address: "203.0.113.66" });
    expect((await attemptAt(name, "dana@acme.test", T0 + MINUTE + SECOND, { address: "192.0.2.50" })).outcome).toBe("signin_wait");
    return { cookies, done };
  }

  it("skips the email's wait but not its count: the attempt is counted for email, marker and known address", async () => {
    const name = "marker-skips-wait";
    const { cookies, done } = await lockedWithMarker(name);
    const attempt = await attemptAt(name, "dana@acme.test", T0 + MINUTE + SECOND, { address: "192.0.2.50", cookies });
    expect(attempt.outcome).toBe("counted");
    const counts = await countsOf(name);
    expect(counts.byEmail[0]!.failures).toBe(6);
    expect(counts.byMarker).toEqual([expect.objectContaining({ failures: 1 })]);
    expect(counts.byAddress.filter((row) => row.address === "192.0.2.50")).toHaveLength(1);
    // CA-44: the owner signs in with the correct password from the browser holding the marker.
    const completed = signedIn(await completeAt(name, ticketOf(attempt), "success", T0 + MINUTE + SECOND));
    expect(completed.account).toEqual(done.account);
    expect((await countsOf(name)).byEmail).toEqual([]);
  });

  it("raises the email count when the email is not waiting (E-1)", async () => {
    const name = "marker-raises-email";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    await failTimes(name, "dana@acme.test", 1, T0 + SECOND, { cookies });
    const counts = await countsOf(name);
    expect(counts.byEmail).toEqual([expect.objectContaining({ failures: 1 })]);
    expect(counts.byMarker).toEqual([expect.objectContaining({ failures: 1 })]);
  });

  it("has its own count: after 5 marker failures it is treated as absent and the email's wait applies", async () => {
    const name = "marker-exhausted";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    await failTimes(name, "dana@acme.test", 5, T0 + SECOND, { cookies });
    const counts = await countsOf(name);
    expect(counts.byEmail[0]!.failures).toBe(5);
    expect(counts.byMarker[0]!.failures).toBe(5);
    expect(await attemptAt(name, "dana@acme.test", T0 + 2 * SECOND, { cookies })).toEqual({ outcome: "signin_wait", retryAfterSeconds: 59 });
    // Not counted, for the marker or the email.
    const after = await countsOf(name);
    expect([after.byEmail[0]!.failures, after.byMarker[0]!.failures]).toEqual([5, 5]);
  });

  it("counts as no marker when expired, for another account or badly signed", async () => {
    const name = "marker-invalid";
    const { cookies } = await lockedWithMarker(name);
    await seedUser(name, "other@acme.test", { userName: "Other Person" });
    const identifier = await identifierOf(name);
    const markerName = markerCookieName(identifier);
    const value = cookies[markerName]!;

    // For another account: a marker for Dana does not help with Other's locked email.
    await failTimes(name, "other@acme.test", 5, T0 + MINUTE, { address: "203.0.113.67" });
    expect((await attemptAt(name, "other@acme.test", T0 + MINUTE + SECOND, { address: "192.0.2.50", cookies })).outcome).toBe("signin_wait");

    // Badly signed.
    const at = value.lastIndexOf(".") + 1;
    const tampered = value.slice(0, at) + (value[at] === "A" ? "B" : "A") + value.slice(at + 1);
    expect((await attemptAt(name, "dana@acme.test", T0 + MINUTE + SECOND, { address: "192.0.2.50", cookies: { [markerName]: tampered } })).outcome).toBe(
      "signin_wait",
    );

    // Expired: a year after the sign-in, with the email locked again then.
    const later = T0 + MARKER_MAX_AGE_MS;
    await failTimes(name, "dana@acme.test", 5, later, { address: "203.0.113.68" });
    expect((await attemptAt(name, "dana@acme.test", later + SECOND, { address: "192.0.2.50", cookies })).outcome).toBe("signin_wait");
    // A second earlier would have been valid.
    const fresh = "marker-not-yet-expired";
    const { cookies: freshCookies } = await lockedWithMarker(fresh);
    await failTimes(fresh, "dana@acme.test", 5, later - 2 * SECOND, { address: "203.0.113.68" });
    expect((await attemptAt(fresh, "dana@acme.test", later - SECOND, { address: "192.0.2.50", cookies: freshCookies })).outcome).toBe("counted");
  });

  it("is renewed at each sign-in with a later expiry", async () => {
    const name = "marker-renewed";
    await seedUser(name, "dana@acme.test");
    const first = await signInAt(name, "dana@acme.test", T0);
    const second = await signInAt(name, "dana@acme.test", T0 + MINUTE, { cookies: first.cookies });
    const expiry = (marker: string) => Number(marker.split(".")[3]);
    expect(expiry(second.done.marker)).toBe(expiry(first.done.marker) + MINUTE);
    // The marker identifier is kept when the browser already held a valid one.
    expect(second.done.marker.split(".")[2]).toBe(first.done.marker.split(".")[2]);
  });
});

describe("completing an attempt", () => {
  it("when correct removes its own attempt from the address count, clears the email and marker counts, ends the presented session and stores the new one", async () => {
    const name = "complete-correct";
    const userId = await seedUser(name, "dana@acme.test");
    const first = await signInAt(name, "dana@acme.test", T0);
    // Other failures from the same address, and failures for this email with the marker.
    await failTimes(name, "someone@acme.test", 2, T0 + SECOND);
    await failTimes(name, "dana@acme.test", 2, T0 + SECOND, { cookies: first.cookies });
    const now = T0 + 2 * SECOND;
    const attempt = await attemptAt(name, "dana@acme.test", now, { cookies: first.cookies });
    const before = await countsOf(name);
    expect(before.byAddress).toHaveLength(5);
    const done = signedIn(await completeAt(name, ticketOf(attempt), "success", now));
    expect(done).toEqual({
      kind: "signedIn",
      identifier: await identifierOf(name),
      sessionToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      marker: expect.any(String),
      account: { id: userId, name: "Dana Admin" },
      signedInAt: new Date(now).toISOString(),
    });
    const after = await countsOf(name);
    const someoneKey = await emailKeyOf(name, "someone@acme.test");
    expect(after.byEmail.map((row) => row.emailKey)).toEqual([someoneKey]);
    expect(after.byMarker).toEqual([]);
    expect(after.byAddress).toHaveLength(4);
    expect(after.byAddress.some((row) => row.at === now)).toBe(false);
    expect(after.tickets).toBe(0);

    // The presented session ended; only the new one is stored, by hash, last use = sign-in.
    const sessions = await sessionsOf(name);
    expect(sessions).toEqual([
      { token_hash: await sessionTokenHash(done.sessionToken), user_id: userId, signed_in_at: now, last_used_at: now, expires_at: now + SESSION_MAX_AGE_MS, ref: expect.stringMatching(/^[0-9a-f]{32}$/) },
    ]);
    expect((await sessionInfoAt(name, first.cookies, now + SECOND)).signedIn).toBe(false);
  });

  it("with a stand-in ticket is refused whatever the outcome, with no session and the counts kept (A-1, E-4)", async () => {
    const name = "complete-stand-in";
    const attempt = await attemptAt(name, "nobody@acme.test", T0);
    expect(await completeAt(name, ticketOf(attempt), "success", T0)).toEqual({ outcome: "signin_failed" });
    expect(await sessionsOf(name)).toEqual([]);
    const counts = await countsOf(name);
    expect(counts.byEmail[0]!.failures).toBe(1);
    expect(counts.byAddress).toHaveLength(1);
  });

  it("is refused when the account was made inactive or its hash replaced between the two calls (E-22)", async () => {
    const changes: [string, string][] = [
      ["inactive", `UPDATE ${USERS_TABLE} SET active = 0`],
      ["salt", `UPDATE ${USERS_TABLE} SET password_salt = '${randomBase64(16)}'`],
      // A rehash that kept the salt is still a replaced hash.
      ["hash", `UPDATE ${USERS_TABLE} SET password_hash = '${randomBase64(32)}'`],
    ];
    for (const [label, change] of changes) {
      const name = `complete-changed-${label}`;
      await seedUser(name, "dana@acme.test");
      const attempt = await attemptAt(name, "dana@acme.test", T0);
      await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(change));
      expect(await completeAt(name, ticketOf(attempt), "success", T0 + SECOND)).toEqual({ outcome: "signin_failed" });
      expect(await sessionsOf(name)).toEqual([]);
      expect((await countsOf(name)).byEmail[0]!.failures).toBe(1);
    }
  });

  it("when wrong leaves the counts raised and stores no session", async () => {
    const name = "complete-wrong";
    await seedUser(name, "dana@acme.test");
    const attempt = await attemptAt(name, "dana@acme.test", T0);
    expect(await completeAt(name, ticketOf(attempt), "failure", T0)).toEqual({ outcome: "signin_failed" });
    expect(await sessionsOf(name)).toEqual([]);
    const counts = await countsOf(name);
    expect([counts.byEmail[0]!.failures, counts.byAddress.length, counts.tickets]).toEqual([1, 1, 0]);
  });

  it("with a missing, reused or expired ticket is refused and writes nothing (D-5 amended)", async () => {
    const name = "complete-bad-ticket";
    await seedUser(name, "dana@acme.test");
    // Sessions and counts. A ticket the bounded pruning removes once expired is not a write of the
    // completion.
    const snapshot = async () => {
      const { tickets: _tickets, ...counts } = await countsOf(name);
      return { sessions: await sessionsOf(name), counts };
    };

    const unknownTicket = "a".repeat(64);
    let before = await snapshot();
    expect(await completeAt(name, unknownTicket, "success", T0)).toEqual({ outcome: "signin_failed" });
    expect(await snapshot()).toEqual(before);

    const used = ticketOf(await attemptAt(name, "dana@acme.test", T0));
    expect((await completeAt(name, used, "success", T0)).outcome).toBe("signedIn");
    before = await snapshot();
    expect(await completeAt(name, used, "success", T0 + SECOND)).toEqual({ outcome: "signin_failed" });
    expect(await snapshot()).toEqual(before);

    const late = ticketOf(await attemptAt(name, "dana@acme.test", T0 + 2 * SECOND));
    before = await snapshot();
    expect(await completeAt(name, late, "success", T0 + 2 * SECOND + SIGNIN_TICKET_TTL_MS)).toEqual({ outcome: "signin_failed" });
    expect(await snapshot()).toEqual(before);

    const inTime = ticketOf(await attemptAt(name, "dana@acme.test", T0 + 3 * SECOND));
    expect((await completeAt(name, inTime, "success", T0 + 3 * SECOND + SIGNIN_TICKET_TTL_MS - 1)).outcome).toBe("signedIn");
  });
});

describe("attempts sent at once (CA-43, A-6)", () => {
  async function sendAtOnce(name: string, cookies: Record<string, string>) {
    const results = await Promise.all(
      Array.from({ length: 25 }, () =>
        callObject(env.INSTALLATION, idFor(name), "signInAttempt", { email: "dana@acme.test", address: "unknown", cookies }),
      ),
    );
    return {
      tickets: results.filter((result) => result.ok).length,
      waits: results.filter((result) => !result.ok && result.body.error.code === "signin_wait").length,
    };
  }

  it("give 5 tickets and 20 waits for one email with no marker", async () => {
    const name = "at-once";
    await seedUser(name, "dana@acme.test");
    expect(await sendAtOnce(name, {})).toEqual({ tickets: 5, waits: 20 });
  });

  it("give 5 tickets and 20 waits when they carry a valid marker", async () => {
    const name = "at-once-marker";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", Date.now() - MINUTE, { address: "unknown" });
    delete cookies[Object.keys(cookies).find((cookie) => !cookie.includes("-m-"))!];
    expect(await sendAtOnce(name, cookies)).toEqual({ tickets: 5, waits: 20 });
    const counts = await countsOf(name);
    expect([counts.byEmail[0]!.failures, counts.byMarker[0]!.failures]).toEqual([5, 5]);
  });

  it("answer the wait with the fixed message and the seconds, never the email", async () => {
    const name = "at-once-refusal";
    for (let index = 0; index < 5; index += 1) {
      await callObject(env.INSTALLATION, idFor(name), "signInAttempt", { email: "Secret.Person@acme.test", address: "unknown", cookies: {} });
    }
    const refused = await callObject(env.INSTALLATION, idFor(name), "signInAttempt", { email: "Secret.Person@acme.test", address: "unknown", cookies: {} });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.status).toBe(429);
      expect(refused.body).toEqual({ error: { code: "signin_wait", message: "Too many attempts. Wait before trying again.", retryAfterSeconds: expect.any(Number) } });
      expect(JSON.stringify(refused.body).toLowerCase()).not.toContain("secret.person");
    }
  });
});

describe("a restart", () => {
  it("leaves counts, waits and the identifier unchanged", async () => {
    const name = "signin-restart";
    await failTimes(name, "dana@acme.test", 1, T0);
    const identifier = await identifierOf(name);
    const before = await countsOf(name);
    await evictDurableObject(stubFor(name));
    expect(await countsOf(name)).toEqual(before);
    expect(await identifierOf(name)).toBe(identifier);
    await failTimes(name, "dana@acme.test", 4, T0 + SECOND);
    expect((await attemptAt(name, "dana@acme.test", T0 + 2 * SECOND)).outcome).toBe("signin_wait");
  });
});

describe("pruning (A-14, E-17)", () => {
  async function seedEmailRows(name: string, count: number, clearsAt: number) {
    await runInDurableObject(stubFor(name), (_instance, state) => {
      for (let index = 0; index < count; index += 1) {
        state.storage.sql.exec(
          `INSERT INTO ${EMAIL_FAILURES_TABLE} (email_key, failures, last_failure_at, clears_at) VALUES (?, 1, ?, ?)`,
          index.toString(16).padStart(64, "0"),
          T0 - MINUTE,
          clearsAt,
        );
      }
    });
  }

  function workOf(name: string) {
    return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.lastWork());
  }

  it("leaves one attempt's work unchanged with 1,000 distinct live email rows", async () => {
    await seedEmailRows("prune-few", 10, T0 + 60 * MINUTE);
    await seedEmailRows("prune-many", 1000, T0 + 60 * MINUTE);
    for (const name of ["prune-few", "prune-many"]) await seedUser(name, "dana@acme.test");
    await attemptAt("prune-few", "dana@acme.test", T0);
    await attemptAt("prune-many", "dana@acme.test", T0);
    const [few, many] = [await workOf("prune-few"), await workOf("prune-many")];
    expect(many).toEqual(few);
    expect(many.rowsRead).toBeGreaterThan(0);
    expect(many.rowsRead).toBeLessThan(50);
  });

  it("deletes expired rows in bounded steps during attempts and completions", async () => {
    const name = "prune-expired";
    await seedEmailRows(name, 1000, T0 - 1);
    await attemptAt(name, "dana@acme.test", T0);
    expect((await countsOf(name)).byEmail).toHaveLength(1000 - PRUNE_BATCH + 1);
    expect((await workOf(name)).rowsWritten).toBeLessThan(PRUNE_BATCH * 5);
    const ticket = ticketOf(await attemptAt(name, "dana@acme.test", T0 + SECOND, { address: "198.51.100.77" }));
    await completeAt(name, ticket, "failure", T0 + SECOND);
    expect((await countsOf(name)).byEmail).toHaveLength(1000 - 3 * PRUNE_BATCH + 1);
  });

  it("removes expired sessions, tickets and failure rows of every kind", async () => {
    const name = "prune-kinds";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    await failTimes(name, "dana@acme.test", 1, T0 + SECOND, { cookies });
    await attemptAt(name, "dana@acme.test", T0 + 2 * SECOND, { address: "198.51.100.2" }); // a ticket left unused
    const later = T0 + SESSION_MAX_AGE_MS + BELOW_THRESHOLD_CLEAR_MS;
    await attemptAt(name, "someone@acme.test", later, { address: "198.51.100.9" });
    const counts = await countsOf(name);
    expect(counts.byEmail).toHaveLength(1);
    expect(counts.byMarker).toEqual([]);
    expect(counts.byAddress.map((row) => row.address)).toEqual(["198.51.100.9"]);
    expect(counts.tickets).toBe(1);
    expect(await sessionsOf(name)).toEqual([]);
  });
});

describe("the session read (D-4 as amended, V-18)", () => {
  it("answers the account, its name and the sign-in time for the cookie named with this identifier", async () => {
    const name = "session-read";
    const userId = await seedUser(name, "dana@acme.test");
    await seedSettings(name);
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    const identifier = await identifierOf(name);
    expect(await sessionInfoAt(name, cookies, T0 + SECOND)).toEqual({
      identifier,
      signedIn: true,
      account: { id: userId, name: "Dana Admin" },
      role: "administrator",
      signedInAt: new Date(T0).toISOString(),
      installationName: "Acme Security",
      // Story 1.11, spec 3 (D-16): not required to set up two-step verification.
      twoStepSetupRequired: false,
    });
  });

  it("is signed in just before 30 days after sign-in and not at 30 days", async () => {
    const name = "session-30-days";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    // Used every 23 hours (story 1.6 spec 2a), so the idle limit never ends it and this still proves the 30-day limit.
    for (let at = T0 + 23 * HOUR; at < T0 + SESSION_MAX_AGE_MS; at += 23 * HOUR) {
      await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.recordUse(recordUseInput.parse({ cookies, client: { address: null, city: null, country: null } }), at));
    }
    expect((await sessionInfoAt(name, cookies, T0 + SESSION_MAX_AGE_MS - 1)).signedIn).toBe(true);
    expect(await sessionInfoAt(name, cookies, T0 + SESSION_MAX_AGE_MS)).toMatchObject({ signedIn: false, clearSession: true });
  });

  it("is not signed in for a cookie that is ended, unknown, foreign or malformed, and flags its own dead cookie for clearing", async () => {
    const name = "session-not-signed-in";
    await seedUser(name, "dana@acme.test");
    await seedSettings(name);
    const identifier = await identifierOf(name);
    const own = sessionCookieName(identifier);
    const { cookies, done } = await signInAt(name, "dana@acme.test", T0);
    await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.endSession(cookies));
    const cases: [Record<string, string>, boolean][] = [
      [{ [own]: done.sessionToken }, true], // ended
      [{ [own]: newSessionToken() }, true], // unknown
      [{ [own]: "not a token" }, true], // malformed
      [{ [own]: "" }, true],
      [{ [sessionCookieName("f".repeat(32))]: done.sessionToken }, false], // another installation's name
      [{}, false],
    ];
    for (const [presented, clearSession] of cases) {
      expect(await sessionInfoAt(name, presented, T0 + SECOND), JSON.stringify(presented)).toEqual({
        identifier,
        signedIn: false,
        installationName: "Acme Security",
        // Story 1.17 (spec 5, D-11): email is off here.
        passwordResetByEmail: false,
        clearSession,
      });
    }
  });

  it("is not signed in once the account is inactive", async () => {
    const name = "session-inactive";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0`));
    expect((await sessionInfoAt(name, cookies, T0 + SECOND)).signedIn).toBe(false);
  });

  it("writes nothing: last use, expired rows, tombstones and every table stay as they were", async () => {
    const name = "session-read-only";
    await seedUser(name, "dana@acme.test");
    const { cookies } = await signInAt(name, "dana@acme.test", T0);
    await failTimes(name, "dana@acme.test", 1, T0 + SECOND);
    // A sign-in presenting the first session replaces it, keeping its hash as a tombstone for 60
    // seconds (story 1.6 spec 2b, C1 test 4); the reads below present the replaced cookie, within the
    // 60 seconds and long after, and neither deletes the tombstone.
    const replacement = await signInAt(name, "dana@acme.test", T0 + 2 * SECOND, { cookies });
    expect(await runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${SESSION_ROTATIONS_TABLE}`).toArray())).toHaveLength(1);
    const everything = () =>
      runInDurableObject(stubFor(name), (_instance, state) =>
        SIGNIN_TABLES.map((table) => state.storage.sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()),
      );
    const before = await everything();
    // A live session read inside the idle limit: signed in, and its last use not moved (pull request
    // 14, review round 1: the replaced cookie alone never reads a live session).
    expect((await sessionInfoAt(name, replacement.cookies, T0 + MINUTE)).signedIn).toBe(true);
    expect(await everything()).toEqual(before);
    // The replaced cookie, within the tombstone's 60 seconds and long after everything expired: the
    // read still deletes nothing.
    await sessionInfoAt(name, cookies, T0 + MINUTE);
    await sessionInfoAt(name, cookies, T0 + 2 * SESSION_MAX_AGE_MS);
    expect(await everything()).toEqual(before);
  });

  it("while set-up is open reports no installation name (E-11)", async () => {
    expect(await sessionInfoAt("session-setup-open", {}, T0)).toMatchObject({ signedIn: false, installationName: null });
  });
});

describe("ending a session (D-13)", () => {
  it("removes the row, and ending one already gone, or none, also succeeds", async () => {
    const name = "end-session";
    await seedUser(name, "dana@acme.test");
    const { cookies, done } = await signInAt(name, "dana@acme.test", T0);
    const end = (presented: Record<string, string>) => callObject(env.INSTALLATION, idFor(name), "endSession", { cookies: presented });
    expect(await end(cookies)).toEqual({ ok: true, value: { identifier: done.identifier, ended: true } });
    expect(await sessionsOf(name)).toEqual([]);
    expect(await end(cookies)).toEqual({ ok: true, value: { identifier: done.identifier, ended: false } });
    expect(await end({})).toEqual({ ok: true, value: { identifier: done.identifier, ended: false } });
    expect(await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.endSessionByHash("0".repeat(64)))).toBe(false);
  });
});

describe("the sessions table (CAP-3, CAP-11, CA-47)", () => {
  it("holds a 64-hex token hash and no token after a completed sign-in", async () => {
    const name = "sessions-hash-only";
    await seedUser(name, "dana@acme.test");
    const { done } = await signInAt(name, "dana@acme.test", T0);
    const rows = await sessionsOf(name);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    const everything = await runInDurableObject(stubFor(name), (_instance, state) =>
      JSON.stringify(SIGNIN_TABLES.map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray())),
    );
    expect(everything).not.toContain(done.sessionToken);
    expect(everything).not.toContain(done.marker);
  });

  it("gets a different token for each of two sign-ins", async () => {
    const name = "sessions-two-tokens";
    await seedUser(name, "dana@acme.test");
    const first = await signInAt(name, "dana@acme.test", T0);
    const second = await signInAt(name, "dana@acme.test", T0 + SECOND);
    expect(first.done.sessionToken).not.toBe(second.done.sessionToken);
    expect(await sessionsOf(name)).toHaveLength(2);
  });

  it("is changed only by completeSignIn, acceptInvitation, secondStep, recordUse, endOtherSessions, changePassword, endSession, deactivateAccount, changeAccountEmail, signAccountOut and the bounded pruning; sessionInfo, accountSessions, accountProfile, changeName, reactivateAccount and renameAccount change nothing; session_rotations only by endOtherSessions and changePassword here", async () => {
    const name = "sessions-operations";
    const fingerprint = await setupCodeFingerprint("a-set-up-code-for-this-test");
    await seedUser(name, "dana@acme.test");
    await seedSettings(name);
    const live = await signInAt(name, "dana@acme.test", Date.now());
    const operations = await runInDurableObject(stubFor(name), (instance: Installation) => [...instance.ops.keys()].sort());
    expect(operations).toEqual([
      "acceptInvitation",
      // Story 1.19, build 3: the person's access tokens.
      "accessTokens",
      "accountCheck",
      "accountDetail",
      "accountProfile",
      "accountSessions",
      "activityRead",
      "addProjectMember",
      "adminRecoveryAttempt",
      "adminRecoveryInfo",
      "adminRecoveryUse",
      "admit",
      // Story 1.19, build 5: the first decision on an access token's request, which writes its last use.
      "admitToken",
      // Story 1.17, spec 5: "Forgot password".
      "askPasswordReset",
      "cancelInvitation",
      "cancelResetLink",
      "changeAccountEmail",
      "changeAccountRole",
      "changeName",
      "changePassword",
      "changeProjectMemberRole",
      "completeSignIn",
      "confirmTwoStep",
      // Story 1.19, build 3: completing a new access token.
      "createAccessToken",
      "createFirstAdministrator",
      "createInvitation",
      "createProject",
      "deactivateAccount",
      "deploymentKeyState",
      "discardPending",
      // Story 1.17, spec 6: "Email it".
      "emailInvitation",
      "endOtherSessions",
      "endSession",
      "invitationInfo",
      "issueResetLink",
      "listAccounts",
      "listAllProjects",
      "listProjects",
      // Version 6 story 2.7: the saved Google Maps key, read.
      "mapsGoogleKey",
      "projectMembers",
      "projectRecord",
      "reactivateAccount",
      // Story 2.1: a project's last activity, after its own store saved a change.
      "recordProjectActivity",
      "recordUse",
      "removeProjectMember",
      "renameAccount",
      "renewRecoveryCodes",
      "requireAccountTwoStep",
      "resetAccountTwoStep",
      "resetLinkInfo",
      // Story 1.19, build 3: ending an access token.
      "revokeAccessToken",
      // Story 1.19, build 4b: an administrator ending one.
      "revokeAccountToken",
      "secondStep",
      "sessionInfo",
      // Story 1.19, build 2: the agent-access save.
      "settingsAgentAccess",
      // Story 1.17, spec 1 (D-13): the Email group's save.
      "settingsEmail",
      // Story 1.17, spec 2: the test message.
      "settingsEmailTest",
      // Story 1.15, spec 2 (D-2): the Installation group's save.
      "settingsInstallation",
      // Story 1.15, spec 5 (D-2, D-9): the Maps group's save and removal.
      "settingsMaps",
      // Story 1.15, spec 1 (D-2): the settings read.
      "settingsRead",
      // Story 1.15, spec 3 (D-2): the Sign-in group's save.
      "settingsSignIn",
      "setupAttempt",
      "setupState",
      "signAccountOut",
      "signInAttempt",
      "startTwoStep",
      "status",
      // Story 1.19, build 8: the draft-change test route's own operation, which only the test build has.
      "testChange",
      "turnOffTwoStep",
      "twoStepState",
      "useResetLink",
    ]);

    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const ticket = async () => {
      const attempt = await call("signInAttempt", { email: "dana@acme.test", address: "198.51.100.200", cookies: {} });
      if (!attempt.ok) throw new Error(attempt.body.error.code);
      return (attempt.value as SignInAttemptCounted).ticket;
    };
    // Set by endOtherSessions' and changePassword's fixtures: the account's other live sessions just before the call.
    let othersBefore = 0;
    const liveOthers = async () => {
      const at = Date.now();
      return (await sessionsOf(name)).filter(
        (row) => row.user_id === live.done.account.id && Number(row.expires_at) > at && Number(row.last_used_at) > at - IDLE_LIMIT_MS,
      ).length - 1;
    };
    /** A project for a membership fixture, with the live administrator added as Viewer when `member`; answers its id. */
    const membershipFixture = async (member: boolean): Promise<string> => {
      const made = await call("createProject", { gate: gateInputFor("projectCreate", live.cookies, { account: live.done.account.id }), name: "Membership fixture", scopeName: "Initial design" });
      if (!made.ok) throw new Error(made.body.error.code);
      const projectId = (made.value as { id: string }).id;
      if (member) {
        const gate = gateInputFor("projectMemberAdd", live.cookies, { project: projectId, account: live.done.account.id });
        const added = await call("addProjectMember", { gate, memberId: live.done.account.id, role: "viewer" });
        if (!added.ok) throw new Error(added.body.error.code);
      }
      return projectId;
    };
    /** The administrator recovery code the attempt's fixture presents, for the info's (story 1.13). */
    let recoveryCode: { fingerprint: string; email: string; expiresAt: number } | null = null;
    const randomHex = () => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    // One deployment key for the sweep: the two-step fixtures and the Maps save encrypt under it.
    const sweepKey = newDeploymentKey();
    const fixtures: Record<string, () => Promise<unknown>> = {
      status: async () => null,
      setupState: async () => null,
      setupAttempt: async () => ({ address: "198.51.100.201", fingerprint }),
      createFirstAdministrator: async () => ({ fingerprint, ticket: "b".repeat(64) }),
      signInAttempt: async () => ({ email: "dana@acme.test", address: "198.51.100.202", cookies: live.cookies }),
      sessionInfo: async () => ({ cookies: live.cookies }),
      completeSignIn: async () => ({ ticket: await ticket(), outcome: "success" }),
      endSession: async () => ({ cookies: live.cookies }),
      createInvitation: async () => ({ email: "invited@acme.test", name: "Invited Person", role: "standard", gate: gateInputFor("invite", live.cookies, { account: live.done.account.id }) }),
      invitationInfo: async () => ({ secretHash: "c".repeat(64) }),
      deploymentKeyState: async () => ({}),
      // Discards only a presented pending sign-in (D-3; pull request 13, review round 1).
      discardPending: async () => ({ cookies: live.cookies }),
      // Records a use of the live session (story 1.6 spec 2a), after ageing its last use, so a
      // succeeding use is seen to write.
      recordUse: async () => {
        await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, MINUTE));
        return { cookies: live.cookies, client: { address: "198.51.100.204", city: null, country: null } };
      },
      // The account's session list (story 1.6 spec 2b): a read, so it changes nothing.
      accountSessions: async () => ({ gate: gateInputFor("account", live.cookies) }),
      // Ends the account's other sessions (story 1.6 spec 2b), after making a second session, so the
      // succeeding call is seen to end one and rotate the live session (whose new cookie the sweep
      // then uses).
      endOtherSessions: async () => {
        const second = await call("completeSignIn", { ticket: await ticket(), outcome: "success" });
        if (!second.ok) throw new Error(second.body.error.code);
        // The other sessions live now (review round 1): the count answered is of live sessions only.
        othersBefore = await liveOthers();
        return { gate: gateInputFor("signOutOthers", live.cookies, { account: live.done.account.id }) };
      },
      // The account's profile and its name (story 1.6 spec 3): neither changes the sessions table.
      accountProfile: async () => ({ gate: gateInputFor("account", live.cookies) }),
      changeName: async () => ({ gate: gateInputFor("accountName", live.cookies, { account: live.done.account.id }), name: "Dana Renamed" }),
      // A password change (story 1.6 spec 3), after making a second session and counting the check,
      // so the succeeding completion is seen to end one and rotate the live session (whose new
      // cookie the sweep then uses).
      changePassword: async () => {
        const second = await call("completeSignIn", { ticket: await ticket(), outcome: "success" });
        if (!second.ok) throw new Error(second.body.error.code);
        const gate = gateInputFor("accountPassword", live.cookies, { account: live.done.account.id });
        const check = await call("accountCheck", { gate, address: "unknown", purpose: "change_password" });
        if (!check.ok) throw new Error(check.body.error.code);
        othersBefore = await liveOthers();
        const newPasswordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
        return { gate, ticket: (check.value as { ticket: string }).ticket, outcome: "success", email: "dana@acme.test", newPasswordHash };
      },
      acceptInvitation: async () => {
        const created = await call("createInvitation", { email: "accepting@acme.test", name: "Accepting Person", role: "standard", gate: gateInputFor("invite", live.cookies, { account: live.done.account.id }) });
        if (!created.ok) throw new Error(created.body.error.code);
        const { secret } = created.value as InvitationCreated;
        const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
        return { secretHash: await invitationSecretHash(secret), name: "Accepting Person", passwordHash, cookies: {} };
      },
      // Two-step verification (story 1.5, specs 2 and 3): of these only secondStep changes the
      // sessions table (D-10, CA-47).
      ...twoStepFixtures(call, () => live.cookies, sweepKey, () => live.done.account.id),
      // The project catalogue (story 1.7, spec 1), for the live administrator: none changes the
      // sessions table; only createProject changes the projects table. The record read gets a
      // project of its own, made before the snapshot.
      listProjects: async () => ({ gate: gateInputFor("projects", live.cookies) }),
      // Story 1.12, spec 1: the read of every project, for the live administrator; it writes nothing.
      listAllProjects: async () => ({ gate: gateInputFor("allProjects", live.cookies) }),
      // Story 1.14, spec 1: the activity log's read, which writes nothing.
      activityRead: async () => ({ gate: gateInputFor("activity", live.cookies), limit: 100 }),
      // Story 1.15, spec 1 (D-2): the settings read writes nothing.
      settingsRead: async () => ({ gate: gateInputFor("settings", live.cookies) }),
      // Version 6 story 2.7: the saved Google Maps key's read writes nothing.
      mapsGoogleKey: async () => ({ gate: gateInputFor("mapsGoogleKey", live.cookies) }),
      // Story 1.15, spec 2 (D-2): the Installation group's save, renaming and readdressing; it changes no session.
      settingsInstallation: async () => ({
        gate: gateInputFor("settingsInstallation", live.cookies, { account: live.done.account.id }),
        version: 1,
        installationName: "Acme Surveys",
        publicAddress: "https://survey.example.test",
      }),
      // Story 1.15, spec 3 (D-2): the Sign-in group's save, changing the invitation life and project
      // creation; the period is kept, so it deletes no session and every later fixture's sessions stay live.
      settingsSignIn: async () => ({
        gate: gateInputFor("settingsSignIn", live.cookies, { account: live.done.account.id }),
        version: 1,
        sessionIdleMinutes: 1440,
        invitationDays: 14,
        standardUsersCreate: true,
      }),
      // Story 1.15, spec 5 (D-2, D-9): the Maps group's save, a made-up key encrypted under the sweep's
      // deployment key; it changes no session.
      settingsMaps: async () => ({
        gate: gateInputFor("settingsMaps", live.cookies, { account: live.done.account.id }),
        version: 1,
        googleMapsKey: `sweep-${crypto.randomUUID()}~ab`,
        deploymentKey: sweepKey,
      }),
      // Story 1.19, build 2: the agent-access save, changing the days; it changes no session.
      settingsAgentAccess: async () => ({
        gate: gateInputFor("settingsAgentAccess", live.cookies, { account: live.done.account.id }),
        version: 1,
        enabled: true,
        maxDays: 30,
      }),
      // Story 1.19, build 3: the person's access tokens, with agent access turned on below; they change no session.
      ...accessTokenFixtures(call, () => live.cookies, () => live.done.account.id),
      // Story 1.17, spec 1 (D-13): the Email group's save, a made-up key encrypted under the sweep's deployment key; it changes no session.
      settingsEmail: async () => ({
        gate: gateInputFor("settingsEmail", live.cookies, { account: live.done.account.id }),
        version: 1,
        service: "resend",
        sender: "survey@acme.test",
        key: `sweep-${crypto.randomUUID()}~ab`,
        deploymentKey: sweepKey,
      }),
      // Story 1.17, spec 2: the test message with the details just saved, sent to the stand-in service; it changes no session.
      settingsEmailTest: async () => ({
        gate: gateInputFor("settingsEmailTest", live.cookies, { account: live.done.account.id }),
        version: 2,
        deploymentKey: sweepKey,
      }),
      // Story 1.17, spec 5: "Forgot password" with email working (the test message above), for an email with
      // no account; it reads no account and changes no session.
      askPasswordReset: async () => ({ email: "sweep-nobody@acme.test", address: "198.51.100.50", deploymentKey: sweepKey }),
      // Story 1.17, spec 6: "Email it" for an invitation of its own; it runs before the Email group's save in
      // the sweep's order, so it is refused email_off and changes no session.
      emailInvitation: async () => {
        const created = await call("createInvitation", { email: "emailed@acme.test", name: "Emailed Person", role: "standard", gate: gateInputFor("invite", live.cookies, { account: live.done.account.id }) });
        if (!created.ok) throw new Error(created.body.error.code);
        return { gate: gateInputFor("invitationEmail", live.cookies, { account: live.done.account.id }), secret: (created.value as InvitationCreated).secret, deploymentKey: sweepKey };
      },
      createProject: async () => ({ gate: gateInputFor("projectCreate", live.cookies, { account: live.done.account.id }), name: "Head office", scopeName: "Initial design" }),
      projectRecord: async () => {
        const made = await call("createProject", { gate: gateInputFor("projectCreate", live.cookies, { account: live.done.account.id }), name: "Record fixture", scopeName: "Initial design" });
        if (!made.ok) throw new Error(made.body.error.code);
        return { gate: gateInputFor("project", live.cookies, { project: (made.value as { id: string }).id }) };
      },
      // Story 2.1: a change saved a minute from now in a project of its own.
      recordProjectActivity: async () => {
        const made = await call("createProject", { gate: gateInputFor("projectCreate", live.cookies, { account: live.done.account.id }), name: "Activity fixture", scopeName: "Initial design" });
        if (!made.ok) throw new Error(made.body.error.code);
        return { projectId: (made.value as { id: string }).id, at: Date.now() + 60_000 };
      },
      // The access gate on its own (story 1.8, spec 2): a read decision on a project of its own.
      admit: async () => {
        const made = await call("createProject", { gate: gateInputFor("projectCreate", live.cookies, { account: live.done.account.id }), name: "Gate fixture", scopeName: "Initial design" });
        if (!made.ok) throw new Error(made.body.error.code);
        return { gate: gateInputFor("testProjectRead", live.cookies, { project: (made.value as { id: string }).id }) };
      },
      // Project membership (story 1.8, spec 3): each on a project of its own, made before the
      // snapshot, the live administrator adding themself; the role change and the removal start from
      // that membership at version 1. None changes the sessions table.
      projectMembers: async () => ({ gate: gateInputFor("projectMembers", live.cookies, { project: await membershipFixture(false) }) }),
      addProjectMember: async () => ({
        gate: gateInputFor("projectMemberAdd", live.cookies, { project: await membershipFixture(false), account: live.done.account.id }),
        memberId: live.done.account.id,
        role: "viewer",
      }),
      changeProjectMemberRole: async () => ({
        gate: gateInputFor("projectMemberRole", live.cookies, { project: await membershipFixture(true), account: live.done.account.id }),
        memberId: live.done.account.id,
        role: "editor",
        version: 1,
      }),
      removeProjectMember: async () => ({
        gate: gateInputFor("projectMemberRemove", live.cookies, { project: await membershipFixture(true), account: live.done.account.id }),
        memberId: live.done.account.id,
        version: 1,
      }),
      // Account administration (story 1.9, spec 1): the read, and the live administrator setting its
      // own role to the one it has, at its current version (a success that writes nothing). Neither
      // changes the sessions table.
      listAccounts: async () => ({ gate: gateInputFor("accounts", live.cookies) }),
      // Story 1.10, spec 1: the detail read of the live administrator; it changes nothing.
      accountDetail: async () => ({ gate: gateInputFor("accountDetail", live.cookies), userId: live.done.account.id }),
      changeAccountRole: async () => ({
        gate: gateInputFor("accountRole", live.cookies, { account: live.done.account.id }),
        userId: live.done.account.id,
        role: "administrator",
        version: await runInDurableObject(stubFor(name), (_instance, state) =>
          state.storage.sql.exec<{ version: number }>(`SELECT version FROM ${USERS_TABLE} WHERE id = ?`, live.done.account.id).one().version,
        ),
      }),
      // Story 1.9, spec 2: another account, signed in before the snapshot, deactivated (its session
      // ended and its hash kept, D-1), then reactivated (its kept hash deleted; no session written).
      deactivateAccount: async () => {
        const otherId = await seedUser(name, "pat@acme.test", { userName: "Pat Other" });
        await signInAt(name, "pat@acme.test", Date.now());
        return { gate: gateInputFor("accountDeactivate", live.cookies, { account: live.done.account.id }), userId: otherId, version: 1 };
      },
      reactivateAccount: async () => {
        const other = await runInDurableObject(stubFor(name), (_instance, state) =>
          state.storage.sql.exec<{ id: string; version: number }>(`SELECT id, version FROM ${USERS_TABLE} WHERE email = 'pat@acme.test'`).one(),
        );
        return { gate: gateInputFor("accountReactivate", live.cookies, { account: live.done.account.id }), userId: other.id, version: other.version };
      },
      // Story 1.10, spec 2: the rename of an account of its own (no session changed); the email change
      // and sign out everywhere of accounts of their own, each signed in before the snapshot, whose
      // session each ends (D-11, D-16).
      renameAccount: async () => {
        const otherId = await seedUser(name, "rae@acme.test", { userName: "Rae Other" });
        return { gate: gateInputFor("accountRename", live.cookies, { account: live.done.account.id }), userId: otherId, name: "Rae Renamed", version: 1 };
      },
      changeAccountEmail: async () => {
        const otherId = await seedUser(name, "quinn@acme.test", { userName: "Quinn Other" });
        await signInAt(name, "quinn@acme.test", Date.now());
        return { gate: gateInputFor("accountEmail", live.cookies, { account: live.done.account.id }), userId: otherId, email: "quinn.new@acme.test", version: 1 };
      },
      signAccountOut: async () => {
        const otherId = await seedUser(name, "sol@acme.test", { userName: "Sol Other" });
        await signInAt(name, "sol@acme.test", Date.now());
        return { gate: gateInputFor("accountSignOut", live.cookies, { account: live.done.account.id }), userId: otherId };
      },
      // Story 1.11, spec 1: a reset link issued for an account of its own, signed in before the
      // snapshot, whose session it leaves (criterion 3); a reset link and an invitation of their own,
      // made before the snapshot, each cancelled by its link id. None changes the sessions table.
      issueResetLink: async () => {
        const otherId = await seedUser(name, "rex@acme.test", { userName: "Rex Other" });
        await signInAt(name, "rex@acme.test", Date.now());
        return { gate: gateInputFor("accountResetLink", live.cookies, { account: live.done.account.id }), userId: otherId };
      },
      cancelResetLink: async () => {
        const otherId = await seedUser(name, "cat@acme.test", { userName: "Cat Other" });
        const gate = gateInputFor("accountResetLink", live.cookies, { account: live.done.account.id });
        const issued = await call("issueResetLink", { gate, userId: otherId });
        if (!issued.ok) throw new Error(issued.body.error.code);
        return { gate: gateInputFor("accountResetLinkCancel", live.cookies, { account: live.done.account.id }), linkId: (issued.value as { linkId: string }).linkId };
      },
      // Story 1.11, spec 2: a reset link of an account of its own read by its secret's hash (nothing
      // written); another, for an account signed in before the snapshot, used, which ends its session.
      resetLinkInfo: async () => {
        const otherId = await seedUser(name, "ria@acme.test", { userName: "Ria Other" });
        const issued = await call("issueResetLink", { gate: gateInputFor("accountResetLink", live.cookies, { account: live.done.account.id }), userId: otherId });
        if (!issued.ok) throw new Error(issued.body.error.code);
        return { secretHash: await sha256Hex((issued.value as { secret: string }).secret) };
      },
      useResetLink: async () => {
        const otherId = await seedUser(name, "uma@acme.test", { userName: "Uma Other" });
        await signInAt(name, "uma@acme.test", Date.now());
        const issued = await call("issueResetLink", { gate: gateInputFor("accountResetLink", live.cookies, { account: live.done.account.id }), userId: otherId });
        if (!issued.ok) throw new Error(issued.body.error.code);
        const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
        return { secretHash: await sha256Hex((issued.value as { secret: string }).secret), passwordHash };
      },
      cancelInvitation: async () => {
        const created = await call("createInvitation", { email: "cancelled@acme.test", name: "Cancelled Person", role: "standard", gate: gateInputFor("invite", live.cookies, { account: live.done.account.id }) });
        if (!created.ok) throw new Error(created.body.error.code);
        const { link_id: linkId } = await runInDurableObject(stubFor(name), (_instance, state) =>
          state.storage.sql.exec<{ link_id: string }>(`SELECT link_id FROM invitations WHERE email = 'cancelled@acme.test'`).one(),
        );
        return { gate: gateInputFor("invitationCancel", live.cookies, { account: live.done.account.id }), linkId };
      },
      // Story 1.11, spec 3: a two-step reset and a requirement, each for an account of its own with a
      // two-step row written directly after it signed in (nothing is decrypted, and no key is needed
      // with two-step on), before the snapshot, whose session each leaves (D-13, D-15).
      resetAccountTwoStep: async () => {
        const otherId = await seedUser(name, "tia@acme.test", { userName: "Tia Other" });
        await signInAt(name, "tia@acme.test", Date.now());
        await runInDurableObject(stubFor(name), (_instance, state) =>
          void state.storage.sql.exec(`INSERT INTO two_step (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'v1.made-up', 0, 0)`, otherId),
        );
        return { gate: gateInputFor("accountTwoStepReset", live.cookies, { account: live.done.account.id }), userId: otherId };
      },
      requireAccountTwoStep: async () => {
        const otherId = await seedUser(name, "rui@acme.test", { userName: "Rui Other" });
        await signInAt(name, "rui@acme.test", Date.now());
        await runInDurableObject(stubFor(name), (_instance, state) =>
          void state.storage.sql.exec(`INSERT INTO two_step (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'v1.made-up', 0, 0)`, otherId),
        );
        return { gate: gateInputFor("accountTwoStepRequire", live.cookies, { account: live.done.account.id }), userId: otherId, required: true, version: 1 };
      },
      // Story 1.13, spec 2: an administrator recovery attempt (counted in set-up's tables, no session
      // changed), the info of that code for the live administrator (nothing written), and a use, with an
      // attempt of a later code of its own, for an administrator of its own signed in before the
      // snapshot, whose session it ends (D-6). Each input holds a made-up hash, never a code.
      adminRecoveryAttempt: async () => {
        recoveryCode = { fingerprint: randomHex(), email: "dana@acme.test", expiresAt: Date.now() + HOUR };
        return { ...recoveryCode, address: "198.51.100.205", matched: true };
      },
      adminRecoveryInfo: async () => recoveryCode,
      adminRecoveryUse: async () => {
        await seedUser(name, "ada@acme.test", { userName: "Ada Other" });
        await signInAt(name, "ada@acme.test", Date.now());
        const code = { fingerprint: randomHex(), email: "ada@acme.test", expiresAt: Date.now() + HOUR + MINUTE };
        const attempt = await call("adminRecoveryAttempt", { ...code, address: "198.51.100.206", matched: true });
        if (!attempt.ok) throw new Error(attempt.body.error.code);
        const passwordHash = { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) };
        return { ...code, ticket: (attempt.value as { ticket: string }).ticket, passwordHash };
      },
    };
    // At version 1, so that the sweep's own agent-access save still finds the version it carries.
    await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(`INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 1, 1, 365)`));
    const changed: string[] = [];
    const changedRotations: string[] = [];
    const changedProjects: string[] = [];
    const changedMembers: string[] = [];
    const members = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`).toArray()));
    const projects = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECTS_TABLE} ORDER BY id`).toArray()));
    // The two-step operations in the order their fixtures need; endOtherSessions (which rotates the
    // live session) and endSession last, so the live session is there for the others.
    const twoStepOperations: readonly string[] = TWO_STEP_OPERATIONS;
    const last = ["endOtherSessions", "changePassword", "endSession"];
    const order = [...operations.filter((op) => !last.includes(op) && !twoStepOperations.includes(op)), ...TWO_STEP_OPERATIONS, ...last];
    expect([...order].sort()).toEqual(operations);
    for (const operation of order) {
      const input = await fixtures[operation]!();
      // The sessions and their details rows (story 1.6 spec 2a).
      const snapshot = async () => JSON.stringify([await sessionsOf(name), await runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${SESSION_DETAILS_TABLE} ORDER BY token_hash`).toArray())]);
      // The tombstones (story 1.6 spec 2b, C1 test 4).
      const rotations = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${SESSION_ROTATIONS_TABLE} ORDER BY old_hash`).toArray()));
      const before = await snapshot();
      const rotationsBefore = await rotations();
      const projectsBefore = await projects();
      const membersBefore = await members();
      const result = await call(operation, input);
      if ((await members()) !== membersBefore) changedMembers.push(operation);
      if (["resetLinkInfo", "useResetLink", "adminRecoveryAttempt", "adminRecoveryInfo", "adminRecoveryUse"].includes(operation)) expect(result.ok, `${operation}: ${result.ok ? "" : result.body.error.code}`).toBe(true);
      if (operation === "admit" || operation === "admitToken" || operation === "testChange" || Object.hasOwn(MEMBERSHIP_ROUTES, operation) || Object.hasOwn(ACCOUNT_ADMIN_ROUTES, operation) || Object.hasOwn(TOKEN_ROUTES, operation)) expect(result.ok, `${operation}: ${result.ok ? "" : result.body.error.code}`).toBe(true);
      // Each project operation must succeed, so its success is what the tables are compared against.
      if (["createProject", "listProjects", "projectRecord", "recordProjectActivity", "listAllProjects"].includes(operation)) expect(result.ok, `${operation}: ${result.ok ? "" : result.body.error.code}`).toBe(true);
      if ((await projects()) !== projectsBefore) changedProjects.push(operation);
      // Each two-step operation must succeed, so its success is what the sessions table is compared against.
      if (twoStepOperations.includes(operation)) expect(result.ok, `${operation}: ${result.ok ? "" : result.body.error.code}`).toBe(true);
      if (operation === "recordUse") expect(result).toMatchObject({ ok: true, value: { live: true } });
      if (operation === "accountSessions") expect(result).toMatchObject({ ok: true, value: { accountId: live.done.account.id } });
      if (operation === "accountProfile") expect(result).toMatchObject({ ok: true, value: { accountId: live.done.account.id } });
      if (operation === "changeName") expect(result).toMatchObject({ ok: true, value: { name: "Dana Renamed" } });
      if (operation === "endOtherSessions" || operation === "changePassword") {
        expect(othersBefore).toBeGreaterThanOrEqual(1);
        expect(result).toMatchObject({ ok: true, value: { sessionsEnded: othersBefore } });
        if (result.ok) live.cookies = { [sessionCookieName(live.done.identifier)]: (result.value as { sessionToken: string }).sessionToken };
      }
      if ((await snapshot()) !== before) changed.push(operation);
      if ((await rotations()) !== rotationsBefore) changedRotations.push(operation);
    }
    expect(changed.sort()).toEqual([
      "acceptInvitation",
      "changeAccountEmail",
      "changePassword",
      "completeSignIn",
      "deactivateAccount",
      "endOtherSessions",
      "endSession",
      "recordUse",
      "secondStep",
      "signAccountOut",
      "useResetLink",
      // Story 1.13, spec 2 (D-6): the use ends every session of the account it recovers.
      "adminRecoveryUse",
    ].sort());
    // No fixture here presents a session to a replacing sign-in, so only the rotations write a tombstone.
    expect(changedRotations).toEqual(["endOtherSessions", "changePassword"]);
    // The project catalogue (story 1.7, spec 1): only createProject writes it, and recordProjectActivity its last activity (story 2.1).
    expect(changedProjects).toEqual(["createProject", "recordProjectActivity"]);
    // Project membership (story 1.8, spec 3): only the three membership changes write it.
    expect(changedMembers).toEqual(["addProjectMember", "changeProjectMemberRole", "removeProjectMember"]);

    // The pruning: an attempt or a completion removes an expired session row; the read does not.
    const expiredHash = "e".repeat(64);
    await runInDurableObject(stubFor(name), (_instance, state) =>
      void state.storage.sql.exec(
        `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, 'x', 0, 0, ?)`,
        expiredHash,
        Date.now() - 1,
      ),
    );
    const hashes = async () => (await sessionsOf(name)).map((row) => row.token_hash);
    await call("sessionInfo", { cookies: live.cookies });
    expect(await hashes()).toContain(expiredHash);
    const beforeAttempt = (await hashes()).filter((hash) => hash !== expiredHash);
    await call("signInAttempt", { email: "dana@acme.test", address: "198.51.100.203", cookies: {} });
    expect(await hashes()).toEqual(beforeAttempt);

    // Sessions and their tombstones (story 1.6 spec 2b) are only in the installation object: project
    // rooms have neither table.
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
    const roomHasSessions = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (_instance, state) =>
      [SESSIONS_TABLE, SESSION_ROTATIONS_TABLE].some((table) => tableExists(state.storage.sql, table)),
    );
    expect(roomHasSessions).toBe(false);
  }, 30_000);
});

describe("addresses and tickets kept in storage", () => {
  it("never hold an entered email, a token or a marker", async () => {
    const name = "storage-clean";
    await seedUser(name, "dana@acme.test");
    const { done, cookies } = await signInAt(name, "dana@acme.test", T0);
    await failTimes(name, "wrong.person@acme.test", 2, T0 + SECOND, { cookies });
    const text = await runInDurableObject(stubFor(name), (_instance, state) =>
      JSON.stringify([TICKETS_TABLE, ADDRESS_FAILURES_TABLE, EMAIL_FAILURES_TABLE, SESSIONS_TABLE].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray())),
    );
    expect(text).not.toContain("wrong.person");
    expect(text).not.toContain(done.sessionToken);
    expect(text).not.toContain(done.marker);
  });
});
