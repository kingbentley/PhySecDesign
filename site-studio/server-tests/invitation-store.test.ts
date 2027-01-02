import { env } from "cloudflare:workers";
import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { markerCookieName } from "../server/auth/marker";
import { toBase64 } from "../server/auth/password";
import { newSessionToken, sessionCookieName, sessionTokenHash, sha256Hex } from "../server/auth/session";
import { setupCodeFingerprint } from "../server/auth/setupCode";
import { ACCOUNT_ROUTES, INVITATION_ROUTES, type Installation } from "../server/installation/Installation";
import {
  acceptInvitationInput,
  createInvitationInput,
  INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE,
  INVITATION_PRUNE_BATCH,
  INVITATIONS_TABLE,
  invitationSecretHash,
  WAITING_INVITATIONS_LIMIT,
  type InvitationAccepted,
  type InvitationCreated,
} from "../server/installation/invitationStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { PROJECT_MEMBERS_TABLE } from "../server/installation/membershipStore";
import { gateInputFor } from "./signin-helpers";
import { SETTINGS_TABLE, USERS_TABLE } from "../server/installation/setupStore";
import { RESET_LOOKS_PER_ADDRESS_PER_MINUTE } from "../server/installation/resetLinkStore";
import { SESSION_ROTATION_TTL_MS, SESSIONS_TABLE, type SignInAttemptCounted, type SignInCompleted } from "../server/installation/signInStore";
import { callObject } from "../server/objects/call";
import { USERS_READ_LIMIT } from "../shared/accounts";
import { INVITATION_TTL_MS } from "../shared/invitation";
import { SESSION_MAX_AGE_MS } from "../shared/signin";
import { tableExists } from "./helpers";
import { accessTokenFixtures, newDeploymentKey, TWO_STEP_OPERATIONS, twoStepFixtures } from "./two-step-fixtures";

// The installation object's invitation storage (story 1.4, spec 1): the I/O matrix's rows for
// creating, reading and accepting invitations, the 7-day boundary, replacement, single use under
// concurrent accepts, bounded pruning, the restart, the session read's role, and which operations
// change the invitations table and insert into users (CAP-1, CAP-2, CAP-5 to CAP-9 storage).

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
const T0 = Date.UTC(2026, 10, 21, 12, 0, 0);
const ADMIN_EMAIL = "dana@acme.test";

function idFor(name: string) {
  return env.INSTALLATION.idFromName(`invitation-store:${name}`);
}

function stubFor(name: string) {
  return env.INSTALLATION.get(idFor(name));
}

function randomBase64(bytes: number) {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)));
}

function madeUpHash() {
  return { algorithm: "scrypt", n: 131_072, r: 8, p: 1, keyLength: 32, salt: randomBase64(16), hash: randomBase64(32) } as const;
}

async function seedUser(
  name: string,
  email: string,
  options: { userName?: string; role?: "administrator" | "standard"; active?: 0 | 1 } = {},
): Promise<string> {
  const id = crypto.randomUUID();
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
         password_key_length, password_salt, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, 'scrypt', 131072, 8, 1, 32, ?, ?, ?)`,
      id,
      email,
      options.userName ?? "Dana Admin",
      options.role ?? "administrator",
      options.active ?? 1,
      randomBase64(16),
      randomBase64(32),
      new Date(T0).toISOString(),
    );
    state.storage.sql.exec(
      `INSERT OR IGNORE INTO ${SETTINGS_TABLE} (id, installation_name, public_address, set_up_at) VALUES (1, 'Acme Security', 'https://survey.acme.test', ?)`,
      new Date(T0).toISOString(),
    );
  });
  return id;
}

function identifierOf(name: string) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.identifier());
}

/** Stores a session for the account straight in the sessions table and answers the browser's cookies. */
async function sessionFor(name: string, userId: string, signedInAt = T0): Promise<Record<string, string>> {
  const token = newSessionToken();
  const tokenHash = await sessionTokenHash(token);
  await runInDurableObject(stubFor(name), (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${SESSIONS_TABLE} (token_hash, user_id, signed_in_at, last_used_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
      tokenHash,
      userId,
      signedInAt,
      signedInAt,
      signedInAt + SESSION_MAX_AGE_MS,
    );
  });
  return { [sessionCookieName(await identifierOf(name))]: token };
}

/**
 * An installation with an administrator signed in at `signedInAt`. A test whose operations run on
 * the live clock (through `callObject`, or with `Date.now()`) passes `Date.now()`, so its session is
 * not past its 30 days whenever the test runs; a test that gives every operation its own time keeps
 * `T0` (pull request 12, review round 1).
 */
async function withAdministrator(name: string, signedInAt = T0) {
  const adminId = await seedUser(name, ADMIN_EMAIL);
  const cookies = await sessionFor(name, adminId, signedInAt);
  return { adminId, cookies };
}

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; field?: string };

async function refusedOr<T>(run: () => Promise<T> | T): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    const refusal = error as { code?: string; field?: string };
    if (!refusal.code) throw error;
    return refusal.field === undefined ? { ok: false, code: refusal.code } : { ok: false, code: refusal.code, field: refusal.field };
  }
}

/**
 * The account a cookie set's session belongs to, as the page signed in with it shows (story 1.10,
 * D-6: invite is bound to the page's account); a made-up id when the cookies hold no stored session,
 * whose request the gate refuses before it compares the binding.
 */
function pageAccountOf(name: string, cookies: Record<string, string>): Promise<string> {
  return runInDurableObject(stubFor(name), async (instance: Installation, state) => {
    const { tokenHash } = await instance.gate.identify(gateInputFor("testPersonOnly", cookies));
    const row = tokenHash ? state.storage.sql.exec<{ user_id: string }>(`SELECT user_id FROM ${SESSIONS_TABLE} WHERE token_hash = ?`, tokenHash).toArray()[0] : undefined;
    return row?.user_id ?? "no-stored-session";
  });
}

/**
 * Creates through the store with a gate input built as the router builds it for the invite route
 * (story 1.8, spec 4), bound to the cookies' account unless `account` names another (story 1.10, D-6).
 */
async function createAt(name: string, raw: { email: string; name?: string; role?: string; projects?: { projectId: string; role: string }[]; account?: string; cookies: Record<string, string> }, now: number) {
  const { cookies, account, ...fields } = raw;
  const gate = gateInputFor("invite", cookies, { account: account ?? (await pageAccountOf(name, cookies)) });
  const input = createInvitationInput.parse({ name: "Sam Person", role: "standard", ...fields, gate });
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.invitations.createInvitation(input, INVITATION_ROUTES.createInvitation, now)));
}

async function created(name: string, raw: Parameters<typeof createAt>[1], now: number): Promise<InvitationCreated & { secretHash: string }> {
  const outcome = await createAt(name, raw, now);
  if (!outcome.ok) throw new Error(`create refused: ${outcome.code}`);
  return { ...outcome.value, secretHash: await invitationSecretHash(outcome.value.secret) };
}

function infoAt(name: string, secretHash: string, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.invitations.invitationInfo(secretHash, now)));
}

function acceptAt(name: string, raw: { secretHash: string; name?: string; cookies?: Record<string, string> }, now: number, passwordHash = madeUpHash()) {
  const input = acceptInvitationInput.parse({ name: "Sam Person", cookies: {}, passwordHash, ...raw });
  return runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.invitations.acceptInvitation(input, now)));
}

function accepted(outcome: Outcome<InvitationAccepted>): InvitationAccepted {
  if (!outcome.ok) throw new Error(`accept refused: ${outcome.code}`);
  return outcome.value;
}

function invitationRows(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${INVITATIONS_TABLE} ORDER BY email`).toArray());
}

function usersOf(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${USERS_TABLE} ORDER BY email`).toArray());
}

function sessionsOf(name: string) {
  return runInDurableObject(stubFor(name), (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${SESSIONS_TABLE} ORDER BY token_hash`).toArray());
}

/** Everything a refused call could have written. */
async function snapshot(name: string) {
  return { invitations: await invitationRows(name), users: await usersOf(name), sessions: await sessionsOf(name) };
}

function sessionInfoAt(name: string, cookies: Record<string, string>, now: number) {
  return runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.sessionInfo(cookies, now));
}

describe("the invitations table", () => {
  it("is created with the object, with an index on the expiry", async () => {
    const found = await runInDurableObject(stubFor("table"), (_instance, state) => ({
      table: tableExists(state.storage.sql, INVITATIONS_TABLE),
      index: state.storage.sql.exec("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'invitations_expires_at'").toArray().length,
    }));
    expect(found).toEqual({ table: true, index: 1 });
  });
});

describe("creating an invitation", () => {
  it("for a signed-in administrator stores the secret's hash, email, name, role, inviter (the gate's actor, with the name at the time and no via), issue and expiry, and answers the secret once", async () => {
    const name = "create";
    const { adminId, cookies } = await withAdministrator(name);
    const outcome = await createAt(name, { email: "  Sam@Acme.TEST ", name: " Sam Person ", role: "standard", cookies }, T0);
    expect(outcome.ok).toBe(true);
    const value = (outcome as { value: InvitationCreated }).value;
    expect(value).toEqual({
      secret: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      expiresAt: new Date(T0 + 7 * DAY).toISOString(),
      publicAddress: "https://survey.acme.test",
    });
    // 43 base64url characters are 32 bytes.
    const decoded = atob(value.secret.replace(/-/g, "+").replace(/_/g, "/") + "=");
    expect(decoded.length).toBe(32);

    const rows = await invitationRows(name);
    expect(rows).toEqual([
      {
        secret_hash: await sha256Hex(value.secret),
        // Story 1.11 (D-10): a public link id, 22 base64url characters, never derived from the secret.
        link_id: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/),
        email: "sam@acme.test",
        name: "Sam Person",
        role: "standard",
        inviter_id: adminId,
        inviter_name: "Dana Admin",
        inviter_via: null,
        issued_at: T0,
        expires_at: T0 + INVITATION_TTL_MS,
        // Story 1.9 (D-8): not cancelled until its sender is deactivated.
        cancelled_at: null,
      },
    ]);
    expect(rows[0]!.secret_hash).toMatch(/^[0-9a-f]{64}$/);
    // No column holds the secret (criterion 7, CA-55).
    expect(Object.values(rows[0]!)).not.toContain(value.secret);
    expect(JSON.stringify(rows)).not.toContain(value.secret);
  });

  it("gives a different secret each time", async () => {
    const name = "create-distinct";
    const { cookies } = await withAdministrator(name);
    const first = await created(name, { email: "a@acme.test", cookies }, T0);
    const second = await created(name, { email: "b@acme.test", cookies }, T0);
    expect(first.secret).not.toBe(second.secret);
  });

  it("for an active standard account's live session is refused administrator_only and writes nothing (criterion 14)", async () => {
    const name = "create-standard";
    await seedUser(name, ADMIN_EMAIL);
    const standardId = await seedUser(name, "sam@acme.test", { userName: "Sam Standard", role: "standard" });
    const cookies = await sessionFor(name, standardId);
    const before = await snapshot(name);
    expect(await createAt(name, { email: "new@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "administrator_only" });
    expect(await snapshot(name)).toEqual(before);
  });

  // Story 1.9 (D-2): a live session of an inactive account is access_changed, no longer not_signed_in.
  it("for an inactive administrator's session is refused access_changed and writes nothing (review finding 9; story 1.9, D-2)", async () => {
    const name = "create-inactive";
    const { cookies } = await withAdministrator(name);
    await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET active = 0`));
    const before = await snapshot(name);
    expect(await createAt(name, { email: "new@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "access_changed" });
    expect(await snapshot(name)).toEqual(before);
  });

  it("with no live session is refused not_signed_in and writes nothing", async () => {
    const name = "create-no-session";
    const { adminId, cookies } = await withAdministrator(name);
    const identifier = await identifierOf(name);
    const own = sessionCookieName(identifier);
    const ended = await sessionFor(name, adminId);
    await runInDurableObject(stubFor(name), (instance: Installation) => instance.signIn.endSession(ended));
    const expired = await sessionFor(name, adminId, T0 - SESSION_MAX_AGE_MS);
    const cases: [string, Record<string, string>][] = [
      ["none", {}],
      ["ended", ended],
      ["expired", expired],
      ["unknown", { [own]: newSessionToken() }],
      ["malformed", { [own]: "not a token" }],
      ["foreign name", { [sessionCookieName("f".repeat(32))]: cookies[own]! }],
      ["marker only", { [markerCookieName(identifier)]: cookies[own]! }],
    ];
    const before = await snapshot(name);
    for (const [label, presented] of cases) {
      expect(await createAt(name, { email: "new@acme.test", cookies: presented }, T0 + SECOND), label).toEqual({ ok: false, code: "not_signed_in" });
    }
    expect(await snapshot(name)).toEqual(before);
    // The live session itself still works.
    expect((await createAt(name, { email: "new@acme.test", cookies }, T0 + SECOND)).ok).toBe(true);
  });

  it("for an email with an account, after trim and lower case, is refused invitation_email_taken naming the field, writing nothing (CA-10); a deactivated account's invitation_account_deactivated (story 1.10, D-9)", async () => {
    const name = "create-email-taken";
    const { adminId, cookies } = await withAdministrator(name);
    await seedUser(name, "gone@acme.test", { userName: "Gone Person", role: "standard", active: 0 });
    const before = await snapshot(name);
    for (const email of ["  DANA@acme.TEST ", ADMIN_EMAIL]) {
      expect(await createAt(name, { email, cookies }, T0 + SECOND), email).toEqual({ ok: false, code: "invitation_email_taken", field: "email" });
    }
    // Story 1.10 (D-9): a deactivated account's email has its own refusal, also after trim and lower case.
    for (const email of ["gone@acme.test", " GONE@Acme.test "]) {
      expect(await createAt(name, { email, cookies }, T0 + SECOND), email).toEqual({ ok: false, code: "invitation_account_deactivated", field: "email" });
    }
    expect(await snapshot(name)).toEqual(before);

    // Through the object's call, which runs on the live clock, with a session signed in now: the
    // refusal names the field and never the email.
    const liveCookies = await sessionFor(name, adminId, Date.now());
    const refused = await callObject(env.INSTALLATION, idFor(name), "createInvitation", {
      email: ADMIN_EMAIL,
      name: "Dana Again",
      role: "standard",
      gate: gateInputFor("invite", liveCookies, { account: adminId }),
    });
    expect(refused.ok ? null : { status: refused.status, body: refused.body }).toEqual({
      status: 409,
      body: { error: { code: "invitation_email_taken", message: "That email already has an account.", field: "email" } },
    });
    expect(JSON.stringify(refused)).not.toContain("dana@");
  });

  it("for an email differing from an account's only in Unicode form is created (story 1.3's D-15)", async () => {
    const name = "create-unicode";
    const { cookies } = await withAdministrator(name);
    const nfc = "jos\u00e9@acme.test";
    const nfd = "jose\u0301@acme.test";
    expect(nfc).not.toBe(nfd);
    await seedUser(name, nfc, { userName: "José", role: "standard" });
    const outcome = await createAt(name, { email: nfd, cookies }, T0 + SECOND);
    expect(outcome.ok).toBe(true);
    expect((await invitationRows(name)).map((row) => row.email)).toEqual([nfd]);
  });

  it("for an email with a pending invitation replaces it: the earlier hash is unusable, the new one live (criterion 13, CA-10)", async () => {
    const name = "create-replace";
    const { cookies } = await withAdministrator(name);
    const first = await created(name, { email: "sam@acme.test", name: "Sam First", cookies }, T0);
    const second = await created(name, { email: " SAM@acme.test", name: "Sam Second", role: "administrator", cookies }, T0 + SECOND);
    const rows = await invitationRows(name);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ secret_hash: second.secretHash, name: "Sam Second", role: "administrator", issued_at: T0 + SECOND });
    expect(await infoAt(name, first.secretHash, T0 + 2 * SECOND)).toEqual({ ok: false, code: "invitation_unusable" });
    expect((await infoAt(name, second.secretHash, T0 + 2 * SECOND)).ok).toBe(true);
    expect((await acceptAt(name, { secretHash: first.secretHash }, T0 + 2 * SECOND)).ok).toBe(false);
  });

  it("for an email whose earlier invitation expired and was not pruned is created (review finding 12)", async () => {
    const name = "create-after-expiry";
    const { cookies } = await withAdministrator(name);
    const first = await created(name, { email: "sam@acme.test", cookies }, T0);
    const later = T0 + 8 * DAY;
    // The expired row is still there: only creates and accepts prune.
    expect((await invitationRows(name)).map((row) => row.secret_hash)).toEqual([first.secretHash]);
    const second = await created(name, { email: "sam@acme.test", cookies: await sessionFor(name, (await usersOf(name))[0]!.id as string, later) }, later);
    expect((await invitationRows(name)).map((row) => row.secret_hash)).toEqual([second.secretHash]);
    expect((await infoAt(name, second.secretHash, later + SECOND)).ok).toBe(true);
  });
});

describe("reading an invitation", () => {
  it("answers the inviter's name at the time, the installation's name, the email, the suggested name and the role (story 1.8's D-8)", async () => {
    const name = "read";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", name: "Sam Person", role: "administrator", cookies }, T0);
    expect(await infoAt(name, invitation.secretHash, T0 + SECOND)).toEqual({
      ok: true,
      value: { inviterName: "Dana Admin", installationName: "Acme Security", email: "sam@acme.test", name: "Sam Person", role: "administrator" },
    });
  });

  it("answers the inviter's earlier name after a rename, and a later invitation the new name (story 1.8: criterion 9, D-8, superseding story 1.4's D-10)", async () => {
    const name = "read-rename";
    const { adminId, cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    await runInDurableObject(stubFor(name), (instance: Installation) =>
      instance.account.changeName({ gate: gateInputFor("accountName", cookies, { account: adminId }), name: "Dana Renamed" }, ACCOUNT_ROUTES.changeName, T0 + SECOND),
    );
    expect(await infoAt(name, invitation.secretHash, T0 + 2 * SECOND)).toMatchObject({ ok: true, value: { inviterName: "Dana Admin" } });
    const later = await created(name, { email: "kim@acme.test", cookies }, T0 + 2 * SECOND);
    expect(await infoAt(name, later.secretHash, T0 + 3 * SECOND)).toMatchObject({ ok: true, value: { inviterName: "Dana Renamed" } });
    expect((await invitationRows(name)).map((row) => [row.email, row.inviter_id, row.inviter_name])).toEqual([
      ["kim@acme.test", adminId, "Dana Renamed"],
      ["sam@acme.test", adminId, "Dana Admin"],
    ]);
  });

  it("is live just before 7 days and unusable at and after 7 days (criterion 15, CA-09)", async () => {
    const name = "read-expiry";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    expect((await infoAt(name, invitation.secretHash, T0 + 7 * DAY - 1)).ok).toBe(true);
    expect(await infoAt(name, invitation.secretHash, T0 + 7 * DAY)).toEqual({ ok: false, code: "invitation_unusable" });
    expect(await infoAt(name, invitation.secretHash, T0 + 8 * DAY)).toEqual({ ok: false, code: "invitation_unusable" });
    // Accepting follows the same boundary.
    const before = await snapshot(name);
    expect(await acceptAt(name, { secretHash: invitation.secretHash }, T0 + 7 * DAY)).toEqual({ ok: false, code: "invitation_unusable" });
    expect(await snapshot(name)).toEqual(before);
    expect((await acceptAt(name, { secretHash: invitation.secretHash }, T0 + 7 * DAY - 1)).ok).toBe(true);
  });

  it("is unusable for an unknown or used hash, and writes nothing, even long after everything expired", async () => {
    const name = "read-unusable";
    const { cookies } = await withAdministrator(name);
    const used = await created(name, { email: "used@acme.test", cookies }, T0);
    accepted(await acceptAt(name, { secretHash: used.secretHash }, T0 + SECOND));
    // An invitation that has expired by the last read below, which a read must not prune.
    await created(name, { email: "expired@acme.test", cookies }, T0);
    const before = await snapshot(name);
    for (const hash of ["0".repeat(64), used.secretHash, await sha256Hex("not a secret")]) {
      expect(await infoAt(name, hash, T0 + 2 * SECOND)).toEqual({ ok: false, code: "invitation_unusable" });
    }
    await infoAt(name, "0".repeat(64), T0 + 30 * DAY);
    expect(await snapshot(name)).toEqual(before);
  });

  it("refuses a hash that is not 64 hex digits as invalid input, through the object's call", async () => {
    const name = "read-invalid";
    for (const secretHash of ["", "A".repeat(64), "a".repeat(63), "the secret itself"]) {
      const result = await callObject(env.INSTALLATION, idFor(name), "invitationInfo", { secretHash });
      expect(result.ok ? null : result.body.error.code).toBe("invalid_input");
      expect(JSON.stringify(result)).not.toContain("the secret itself");
    }
  });
});

describe("the cap on waiting invitations (SCRUM-291)", { timeout: 120_000 }, () => {
  /** Inserts `count` invitations of made-up emails straight into the table: never that many real creates. */
  function seedInvitations(name: string, count: number, row: { prefix: string; expiresAt: number; cancelledAt?: number }) {
    return runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
         INSERT INTO ${INVITATIONS_TABLE} (secret_hash, link_id, email, name, role, inviter_id, inviter_name, issued_at, expires_at, cancelled_at)
         SELECT ? || '-hash-' || i, ? || '-link-' || i, ? || '-' || i || '@acme.test', 'Seeded Person', 'standard', 'seeded-inviter', 'Seeded Inviter', ?, ?, ? FROM n`,
        count,
        row.prefix,
        row.prefix,
        row.prefix,
        T0,
        row.expiresAt,
        row.cancelledAt ?? null,
      );
    });
  }

  /** Everything a refused create could have written, the activity entries included. */
  const written = (name: string) =>
    runInDurableObject(stubFor(name), (_instance, state) =>
      JSON.stringify([INVITATIONS_TABLE, "activity_log"].map((table) => state.storage.sql.exec(`SELECT * FROM ${table}`).toArray())),
    );

  it("is as many as the Users read lists", () => {
    expect(WAITING_INVITATIONS_LIMIT).toBe(USERS_READ_LIMIT);
  });

  it("allows the last one under the limit; at it, a new email's is refused invitations_full, writing nothing; cancelled and expired ones do not count", async () => {
    const name = "cap";
    const { cookies } = await withAdministrator(name);
    await seedInvitations(name, WAITING_INVITATIONS_LIMIT - 1, { prefix: "waiting", expiresAt: T0 + DAY });
    await seedInvitations(name, 5, { prefix: "expired", expiresAt: T0 + SECOND });
    await seedInvitations(name, 5, { prefix: "cancelled", expiresAt: T0 + DAY, cancelledAt: T0 });
    await created(name, { email: "last@acme.test", cookies }, T0 + SECOND);
    const before = await written(name);
    expect(await createAt(name, { email: "over@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitations_full" });
    // An email with only a cancelled or an expired invitation would add one too; its earlier row is kept.
    expect(await createAt(name, { email: "cancelled-1@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitations_full" });
    expect(await createAt(name, { email: "expired-1@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitations_full" });
    expect(await written(name)).toBe(before);
    // The refusals before it keep their place.
    expect(await createAt(name, { email: ADMIN_EMAIL, cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitation_email_taken", field: "email" });
  });

  it("replaces an email's waiting invitation at the limit, and allows a new one once one is cancelled", async () => {
    const name = "cap-replace";
    const { cookies } = await withAdministrator(name);
    await seedInvitations(name, WAITING_INVITATIONS_LIMIT, { prefix: "waiting", expiresAt: T0 + DAY });
    expect((await createAt(name, { email: "waiting-1@acme.test", cookies }, T0 + SECOND)).ok).toBe(true);
    expect(await createAt(name, { email: "new@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitations_full" });
    await runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET cancelled_at = ? WHERE email = 'waiting-2@acme.test'`, T0 + SECOND);
    });
    expect((await createAt(name, { email: "new@acme.test", cookies }, T0 + SECOND)).ok).toBe(true);
    expect(await createAt(name, { email: "another@acme.test", cookies }, T0 + SECOND)).toEqual({ ok: false, code: "invitations_full" });
  });
});

describe("the count of looks at invitations by address (SCRUM-291)", { timeout: 120_000 }, () => {
  const [HERE, THERE] = ["192.0.2.10", "198.51.100.20"];
  const UNKNOWN = "0".repeat(64);

  /** Looks at an invitation no one has `times` times from `address` at `at`: what each answered. */
  const looks = (name: string, address: string | undefined, times: number, at = T0) =>
    runInDurableObject(stubFor(name), (instance: Installation) =>
      Array.from({ length: times }, () => {
        try {
          return instance.invitations.invitationInfo(UNKNOWN, at, address);
        } catch (error) {
          const { code, retryAfterSeconds } = error as { code: string; retryAfterSeconds?: number };
          return retryAfterSeconds === undefined ? code : `${code} ${retryAfterSeconds}`;
        }
      }));

  it("answers up to the limit, then signin_wait with the seconds, before the invitation is looked for; another address goes on", async () => {
    const name = "looks";
    const { cookies } = await withAdministrator(name);
    const { secretHash } = await created(name, { email: "new@acme.test", cookies }, T0);
    expect(new Set(await looks(name, HERE, INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE))).toEqual(new Set(["invitation_unusable"]));
    expect(await looks(name, HERE, 1, T0 + 30 * SECOND)).toEqual(["signin_wait 30"]);
    const live = (address: string | undefined) =>
      runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.invitations.invitationInfo(secretHash, T0 + 30 * SECOND, address)));
    expect(await live(HERE)).toEqual({ ok: false, code: "signin_wait" });
    expect((await live(THERE)).ok).toBe(true);
    expect((await live(undefined)).ok, "no address known").toBe(true);
    // A refused look did not lengthen the wait: a minute after the first looks there is room again.
    expect(await looks(name, HERE, 1, T0 + 60 * SECOND)).toEqual(["invitation_unusable"]);
  });

  it("never refuses the unknown address, however it is given", async () => {
    for (const address of ["unknown", undefined]) {
      expect(new Set(await looks("looks-unknown", address, INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE * 2))).toEqual(new Set(["invitation_unusable"]));
    }
  });

  it("is its own count, apart from reset links'", async () => {
    const name = "looks-apart";
    await looks(name, HERE, INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE);
    const reset = () =>
      runInDurableObject(stubFor(name), (instance: Installation) => refusedOr(() => instance.resetLinks.info(UNKNOWN, T0, HERE)));
    expect(await reset()).toEqual({ ok: false, code: "reset_link_unusable" });
    // And the other way: reset links' looks at their limit leave an invitation's alone.
    await runInDurableObject(stubFor(name), (instance: Installation) => {
      for (let time = 0; time < RESET_LOOKS_PER_ADDRESS_PER_MINUTE; time += 1) {
        try {
          instance.resetLinks.info(UNKNOWN, T0, THERE);
        } catch {
          // Unusable, as expected.
        }
      }
    });
    expect(await reset()).toEqual({ ok: false, code: "reset_link_unusable" });
    expect(await looks(name, THERE, 1)).toEqual(["invitation_unusable"]);
  });
});

describe("accepting an invitation", () => {
  it("inserts the account with the invitation's email and role and the given name and hash, consumes the invitation and starts a session", async () => {
    const name = "accept";
    const { adminId, cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", name: "Sam Suggested", role: "standard", cookies }, T0);
    const passwordHash = madeUpHash();
    const now = T0 + DAY;
    const done = accepted(await acceptAt(name, { secretHash: invitation.secretHash, name: " Sam Chosen " }, now, passwordHash));
    const identifier = await identifierOf(name);
    expect(done).toEqual({
      identifier,
      sessionToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      marker: expect.any(String),
      account: { id: expect.stringMatching(/^[0-9a-f-]{36}$/), name: "Sam Chosen", role: "standard" },
      signedInAt: new Date(now).toISOString(),
    });

    const user = (await usersOf(name)).find((row) => row.email === "sam@acme.test");
    expect(user).toEqual({
      id: done.account.id,
      email: "sam@acme.test",
      name: "Sam Chosen",
      role: "standard",
      active: 1,
      // Story 1.9 (D-3): a new account's version is 1.
      version: 1,
      // Story 1.10 (D-3): the accepting step's session is the account's last sign-in.
      last_signed_in_at: now,
      // Story 1.11, spec 2 (D-6, D-14): no reset notice and no two-step offer.
      reset_notice_by: null,
      reset_notice_at: null,
      two_step_offer: 0,
      // Story 1.11, spec 3 (D-15): not required.
      two_step_required: 0,
      password_algorithm: "scrypt",
      password_n: 131_072,
      password_r: 8,
      password_p: 1,
      password_key_length: 32,
      password_salt: passwordHash.salt,
      password_hash: passwordHash.hash,
      created_at: new Date(now).toISOString(),
    });
    expect(await invitationRows(name)).toEqual([]);

    // The new session is stored by hash, with sign-in and last use at now; the administrator's is untouched.
    const sessions = await sessionsOf(name);
    expect(sessions).toHaveLength(2);
    expect(sessions).toContainEqual({
      token_hash: await sessionTokenHash(done.sessionToken),
      user_id: done.account.id,
      signed_in_at: now,
      last_used_at: now,
      expires_at: now + SESSION_MAX_AGE_MS,
      ref: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(JSON.stringify(sessions)).not.toContain(done.sessionToken);
    expect(sessions.some((row) => row.user_id === adminId)).toBe(true);

    // The marker is for the new account.
    expect(done.marker.split(".")[1]).toBe(done.account.id);

    // The session read answers the new account with its role (CAP-9).
    const newCookies = { [sessionCookieName(identifier)]: done.sessionToken };
    expect(await sessionInfoAt(name, newCookies, now + SECOND)).toEqual({
      identifier,
      signedIn: true,
      account: { id: done.account.id, name: "Sam Chosen" },
      role: "standard",
      signedInAt: new Date(now).toISOString(),
      installationName: "Acme Security",
      // Story 1.11, spec 3 (D-16): not required to set up two-step verification.
      twoStepSetupRequired: false,
    });
  });

  it("of an administrator invitation makes an administrator, whom the session read answers as one (review finding 14)", async () => {
    const name = "accept-administrator";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "second.admin@acme.test", role: "administrator", cookies }, T0);
    const done = accepted(await acceptAt(name, { secretHash: invitation.secretHash }, T0 + SECOND));
    expect(done.account.role).toBe("administrator");
    expect((await usersOf(name)).find((row) => row.id === done.account.id)?.role).toBe("administrator");
    const info = await sessionInfoAt(name, { [sessionCookieName(done.identifier)]: done.sessionToken }, T0 + 2 * SECOND);
    expect(info).toMatchObject({ signedIn: true, role: "administrator" });
    // And the new administrator can invite in turn.
    expect((await createAt(name, { email: "third@acme.test", cookies: { [sessionCookieName(done.identifier)]: done.sessionToken } }, T0 + 2 * SECOND)).ok).toBe(true);
  });

  it("twice with the same hash is refused the second time and writes nothing (criterion 10)", async () => {
    const name = "accept-twice";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    accepted(await acceptAt(name, { secretHash: invitation.secretHash }, T0 + SECOND));
    const before = await snapshot(name);
    expect(await acceptAt(name, { secretHash: invitation.secretHash, name: "Someone Else" }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "invitation_unusable" });
    expect(await snapshot(name)).toEqual(before);
  });

  it("twice at once creates one account and one session; the other is refused (criterion 10)", async () => {
    const name = "accept-at-once";
    const { cookies } = await withAdministrator(name, Date.now());
    const invitation = await created(name, { email: "sam@acme.test", cookies }, Date.now());
    const input = { secretHash: invitation.secretHash, name: "Sam Person", cookies: {} };
    const results = await Promise.all([
      callObject(env.INSTALLATION, idFor(name), "acceptInvitation", { ...input, passwordHash: madeUpHash() }),
      callObject(env.INSTALLATION, idFor(name), "acceptInvitation", { ...input, passwordHash: madeUpHash() }),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const refused = results.find((result) => !result.ok);
    expect(refused && !refused.ok ? { status: refused.status, code: refused.body.error.code } : null).toEqual({ status: 410, code: "invitation_unusable" });
    const users = (await usersOf(name)).filter((row) => row.email === "sam@acme.test");
    expect(users).toHaveLength(1);
    expect((await sessionsOf(name)).filter((row) => row.user_id === users[0]!.id)).toHaveLength(1);
    expect(await invitationRows(name)).toEqual([]);
  });

  it("while signed in as another account ends that session and starts one for the new account, with a fresh marker (D-4)", async () => {
    const name = "accept-signed-in";
    const { adminId, cookies } = await withAdministrator(name);
    const identifier = await identifierOf(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    // A validly signed marker for the administrator, so reusing its id would be visible.
    const presentedMarker = await runInDurableObject(stubFor(name), async (instance: Installation) =>
      instance.signIn.sessionMarker(await instance.signIn.prepareSession(), adminId, "a".repeat(32), T0),
    );
    const done = accepted(
      await acceptAt(name, { secretHash: invitation.secretHash, cookies: { ...cookies, [markerCookieName(identifier)]: presentedMarker } }, T0 + SECOND),
    );
    const sessions = await sessionsOf(name);
    expect(sessions.map((row) => row.user_id)).toEqual([done.account.id]);
    // Read once the replaced session's 60-second tombstone is over (story 1.6 spec 2b, C1): before
    // then the read answers signed out without clearing (session-list-store.test.ts).
    expect(await sessionInfoAt(name, cookies, T0 + SECOND + SESSION_ROTATION_TTL_MS)).toMatchObject({ signedIn: false, clearSession: true });
    expect(done.marker.split(".")[2]).not.toBe("a".repeat(32));
    expect(done.marker.split(".")[2]).toMatch(/^[0-9a-f]{32}$/);
  });

  it("rolls back account creation and keeps the previous session and invitation if the new session cannot be saved", async () => {
    const name = "accept-session-write-fails";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    const before = await snapshot(name);

    // Fail at the session insert, after acceptance has attempted to create the user and consume the link.
    await runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec(`CREATE TRIGGER reject_new_session BEFORE INSERT ON ${SESSIONS_TABLE}
        BEGIN SELECT RAISE(ABORT, 'test session insert failure'); END`);
    });
    await expect(acceptAt(name, { secretHash: invitation.secretHash, cookies }, T0 + SECOND))
      .rejects.toThrow("test session insert failure");
    expect(await snapshot(name)).toEqual(before);

    await runInDurableObject(stubFor(name), (_instance, state) => {
      state.storage.sql.exec("DROP TRIGGER reject_new_session");
    });
    const done = accepted(await acceptAt(name, { secretHash: invitation.secretHash, cookies }, T0 + 2 * SECOND));
    expect((await sessionsOf(name)).map((row) => row.user_id)).toEqual([done.account.id]);
    expect(await invitationRows(name)).toEqual([]);
  });

  it("leaves another installation's session alone", async () => {
    const name = "accept-foreign-session";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    const own = sessionCookieName(await identifierOf(name));
    const foreign = { [sessionCookieName("f".repeat(32))]: cookies[own]! };
    accepted(await acceptAt(name, { secretHash: invitation.secretHash, cookies: foreign }, T0 + SECOND));
    expect((await sessionInfoAt(name, cookies, T0 + 2 * SECOND)).signedIn).toBe(true);
  });

  it("is refused invitation_email_taken when an account with the email appeared meanwhile, writing nothing", async () => {
    const name = "accept-email-taken";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    expect((await infoAt(name, invitation.secretHash, T0 + SECOND)).ok).toBe(true);
    // A test-only insert between the read and the accept.
    await seedUser(name, "sam@acme.test", { userName: "Sam Elsewhere", role: "standard" });
    const before = await snapshot(name);
    expect(await acceptAt(name, { secretHash: invitation.secretHash }, T0 + 2 * SECOND)).toEqual({ ok: false, code: "invitation_email_taken", field: "email" });
    expect(await snapshot(name)).toEqual(before);
  });

  it("refuses a password hash with other scrypt parameters as invalid input (review finding 10)", async () => {
    const name = "accept-parameters";
    const { cookies } = await withAdministrator(name, Date.now());
    const invitation = await created(name, { email: "sam@acme.test", cookies }, Date.now());
    const before = await snapshot(name);
    for (const [field, value] of [
      ["n", 16_384],
      ["algorithm", "pbkdf2"],
      ["salt", randomBase64(8)],
      ["hash", randomBase64(16)],
    ] as const) {
      const result = await callObject(env.INSTALLATION, idFor(name), "acceptInvitation", {
        secretHash: invitation.secretHash,
        name: "Sam Person",
        cookies: {},
        passwordHash: { ...madeUpHash(), [field]: value },
      });
      expect(result.ok ? null : result.body.error, field).toEqual(expect.objectContaining({ code: "invalid_input", field: `passwordHash.${field}` }));
    }
    expect(await snapshot(name)).toEqual(before);
  });
});

describe("pruning expired invitations (A-14)", () => {
  async function seedExpired(name: string, count: number, inviterId: string) {
    await runInDurableObject(stubFor(name), (_instance, state) => {
      for (let index = 0; index < count; index += 1) {
        state.storage.sql.exec(
          `INSERT INTO ${INVITATIONS_TABLE} (secret_hash, link_id, email, name, role, inviter_id, inviter_name, issued_at, expires_at)
             VALUES (?, ?, ?, 'Old', 'standard', ?, 'Dana Admin', ?, ?)`,
          index.toString(16).padStart(64, "0"),
          // Story 1.11 (D-10): every invitation row has a unique link id.
          index.toString(16).padStart(22, "0"),
          `old${index}@acme.test`,
          inviterId,
          T0 - 8 * DAY,
          T0 - DAY + index,
        );
      }
    });
  }

  const count = async (name: string) => (await invitationRows(name)).length;

  it("removes at most 20 expired rows per create or accept, and none per read", async () => {
    const name = "prune";
    const { adminId, cookies } = await withAdministrator(name);
    await seedExpired(name, 50, adminId);
    expect(await count(name)).toBe(50);

    await infoAt(name, "0".repeat(64), T0);
    expect(await count(name)).toBe(50);

    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    expect(await count(name)).toBe(50 - INVITATION_PRUNE_BATCH + 1);
    expect(INVITATION_PRUNE_BATCH).toBe(20);
    // The oldest expiries went first: the seeded rows left are indices 20 to 49, plus the new one.
    const seededHash = (index: number) => index.toString(16).padStart(64, "0");
    expect(new Set((await invitationRows(name)).map((row) => row.secret_hash))).toEqual(
      new Set([...Array.from({ length: 30 }, (_, offset) => seededHash(20 + offset)), invitation.secretHash]),
    );

    await infoAt(name, invitation.secretHash, T0 + SECOND);
    expect(await count(name)).toBe(50 - INVITATION_PRUNE_BATCH + 1);

    accepted(await acceptAt(name, { secretHash: invitation.secretHash }, T0 + SECOND));
    expect(await count(name)).toBe(50 - 2 * INVITATION_PRUNE_BATCH);

    // The live invitations are never pruned.
    const live = await created(name, { email: "pat@acme.test", cookies }, T0 + 2 * SECOND);
    expect(await count(name)).toBe(1);
    expect((await invitationRows(name)).map((row) => row.secret_hash)).toEqual([live.secretHash]);
  });

  it("is undone with a refused create", async () => {
    const name = "prune-refused";
    const { adminId } = await withAdministrator(name);
    await seedExpired(name, 30, adminId);
    expect(await createAt(name, { email: "sam@acme.test", cookies: {} }, T0)).toEqual({ ok: false, code: "not_signed_in" });
    expect(await count(name)).toBe(30);
  });
});

describe("a restart", () => {
  it("leaves an invitation live with the same expiry", async () => {
    const name = "restart";
    const { cookies } = await withAdministrator(name);
    const invitation = await created(name, { email: "sam@acme.test", cookies }, T0);
    const before = await invitationRows(name);
    await evictDurableObject(stubFor(name));
    expect(await invitationRows(name)).toEqual(before);
    expect((await infoAt(name, invitation.secretHash, T0 + 7 * DAY - 1)).ok).toBe(true);
    expect((await infoAt(name, invitation.secretHash, T0 + 7 * DAY)).ok).toBe(false);
  });
});

describe("the installation object's operations (criteria 8 and 16, standing rule 9)", () => {
  it("change the invitations table only in createInvitation, acceptInvitation, deactivateAccount and cancelInvitation (story 1.11), and insert into users only in createFirstAdministrator and acceptInvitation", async () => {
    const name = "operations";
    const fingerprint = await setupCodeFingerprint("an-invitation-sweep-code");
    const call = (operation: string, input: unknown) => callObject(env.INSTALLATION, idFor(name), operation, input);
    const results = new Map<string, Awaited<ReturnType<typeof call>>>();
    const value = <T>(operation: string): T => {
      const result = results.get(operation);
      if (!result?.ok) throw new Error(`${operation} did not succeed`);
      return result.value as T;
    };
    // The sweep's session: the completed sign-in's, or its new token once endOtherSessions (story 1.6
    // spec 2b) or changePassword (spec 3) has rotated it.
    const sessionCookies = () => {
      const done = value<SignInCompleted>("completeSignIn");
      const rotated = results.get("changePassword") ?? results.get("endOtherSessions");
      const token = rotated?.ok ? (rotated.value as { sessionToken: string }).sessionToken : done.sessionToken;
      return { [sessionCookieName(done.identifier)]: token };
    };
    const ticketFor = async (operation: string, input: unknown) => {
      const result = await call(operation, input);
      if (!result.ok) throw new Error(`${operation}: ${result.body.error.code}`);
      return (result.value as { ticket: string }).ticket;
    };
    const liveHash = async (email: string) => {
      const accountId = value<SignInCompleted>("completeSignIn").account.id;
      const result = await call("createInvitation", { email, name: "Fixture Person", role: "standard", gate: gateInputFor("invite", sessionCookies(), { account: accountId }) });
      if (!result.ok) throw new Error(result.body.error.code);
      return invitationSecretHash((result.value as InvitationCreated).secret);
    };

    // One deployment key for the sweep: the two-step fixtures and the Maps save encrypt under it.
    const sweepKey = newDeploymentKey();
    const twoStep = twoStepFixtures(call, sessionCookies, sweepKey, () => value<SignInCompleted>("completeSignIn").account.id);
    /** The administrator recovery code the attempt's fixture presents, for the info's (story 1.13). */
    let recoveryCode: { fingerprint: string; email: string; expiresAt: number } | null = null;
    const randomHex = () => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

    // In an order that lets each fixture use what the earlier operations made; endSession last.
    /** A project for a membership fixture, with the sweep's administrator added as Viewer when `member`; answers its id. */
    const membershipFixture = async (member: boolean): Promise<string> => {
      const accountId = value<SignInCompleted>("completeSignIn").account.id;
      const made = await call("createProject", { gate: gateInputFor("projectCreate", sessionCookies(), { account: accountId }), name: "Membership fixture", scopeName: "Initial design" });
      if (!made.ok) throw new Error(`membership fixture: ${made.body.error.code}`);
      const projectId = (made.value as { id: string }).id;
      if (member) {
        const added = await call("addProjectMember", { gate: gateInputFor("projectMemberAdd", sessionCookies(), { project: projectId, account: accountId }), memberId: accountId, role: "viewer" });
        if (!added.ok) throw new Error(`membership fixture: ${added.body.error.code}`);
      }
      return projectId;
    };
    /** A membership change's gate input and member: the sweep's administrator, on a fixture project. */
    const membershipGate = async (route: string, member: boolean) => {
      const accountId = value<SignInCompleted>("completeSignIn").account.id;
      return { gate: gateInputFor(route, sessionCookies(), { project: await membershipFixture(member), account: accountId }), memberId: accountId };
    };
    const fixtures: [string, () => Promise<unknown>][] = [
      ["status", async () => null],
      ["setupState", async () => null],
      ["setupAttempt", async () => ({ address: "198.51.100.1", fingerprint })],
      [
        "createFirstAdministrator",
        async () => ({
          fingerprint,
          ticket: await ticketFor("setupAttempt", { address: "198.51.100.2", fingerprint }),
          installationName: "Acme Security",
          publicAddress: "https://survey.acme.test",
          name: "Dana Admin",
          email: ADMIN_EMAIL,
          passwordHash: madeUpHash(),
        }),
      ],
      ["signInAttempt", async () => ({ email: ADMIN_EMAIL, address: "198.51.100.3", cookies: {} })],
      [
        "completeSignIn",
        async () => ({ ticket: (await call("signInAttempt", { email: ADMIN_EMAIL, address: "198.51.100.4", cookies: {} }).then((r) => (r.ok ? (r.value as SignInAttemptCounted).ticket : ""))), outcome: "success" }),
      ],
      ["sessionInfo", async () => ({ cookies: sessionCookies() })],
      [
        "createInvitation",
        async () => ({
          email: "invited@acme.test",
          name: "Invited Person",
          role: "standard",
          gate: gateInputFor("invite", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
        }),
      ],
      ["invitationInfo", async () => ({ secretHash: await liveHash("read@acme.test") })],
      ["deploymentKeyState", async () => ({})],
      ["acceptInvitation", async () => ({ secretHash: await liveHash("accept@acme.test"), name: "Accepting Person", passwordHash: madeUpHash(), cookies: {} })],
      // Two-step verification (story 1.5, spec 2), in the order its fixtures need.
      ...TWO_STEP_OPERATIONS.map((operation) => [operation, twoStep[operation]] as [string, () => Promise<unknown>]),
      // Records a use of the live session (story 1.6 spec 2a), after ageing its last use, so it succeeds and writes.
      [
        "recordUse",
        async () => {
          await runInDurableObject(stubFor(name), (_instance, state) => void state.storage.sql.exec(`UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - 60000`));
          return { cookies: sessionCookies(), client: { address: "198.51.100.5", city: null, country: null } };
        },
      ],
      // Discards only a presented pending sign-in (D-3; pull request 13, review round 1).
      ["discardPending", async () => ({ cookies: sessionCookies() })],
      // The account's session list and ending its other sessions (story 1.6 spec 2b): a second
      // session first, so the end succeeds with one to end; it rotates the sweep's session.
      ["accountSessions", async () => ({ gate: gateInputFor("account", sessionCookies()) })],
      [
        "endOtherSessions",
        async () => {
          const attempt = await call("signInAttempt", { email: ADMIN_EMAIL, address: "198.51.100.6", cookies: {} });
          const second = attempt.ok ? await call("completeSignIn", { ticket: (attempt.value as SignInAttemptCounted).ticket, outcome: "success" }) : null;
          if (!second?.ok) throw new Error("endOtherSessions fixture: the second session was refused");
          return { gate: gateInputFor("signOutOthers", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }) };
        },
      ],
      // The account's profile, its name and a password change (story 1.6 spec 3). The change gets a
      // second session and its counted check first, so it succeeds with one to end; it rotates the
      // sweep's session.
      ["accountProfile", async () => ({ gate: gateInputFor("account", sessionCookies()) })],
      ["changeName", async () => ({ gate: gateInputFor("accountName", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), name: "Dana Renamed" })],
      [
        "changePassword",
        async () => {
          const attempt = await call("signInAttempt", { email: ADMIN_EMAIL, address: "198.51.100.7", cookies: {} });
          const second = attempt.ok ? await call("completeSignIn", { ticket: (attempt.value as SignInAttemptCounted).ticket, outcome: "success" }) : null;
          if (!second?.ok) throw new Error("changePassword fixture: the second session was refused");
          const accountId = value<SignInCompleted>("completeSignIn").account.id;
          const gate = gateInputFor("accountPassword", sessionCookies(), { account: accountId });
          const ticket = await ticketFor("accountCheck", { gate, address: "unknown", purpose: "change_password" });
          return { gate, ticket, outcome: "success", email: ADMIN_EMAIL, newPasswordHash: madeUpHash() };
        },
      ],
      // The project catalogue (story 1.7, spec 1), for the sweep's administrator. The record read gets
      // a project of its own, made before the snapshot.
      ["listProjects", async () => ({ gate: gateInputFor("projects", sessionCookies()) })],
      // Story 1.12, spec 1: the read of every project; it writes nothing.
      ["listAllProjects", async () => ({ gate: gateInputFor("allProjects", sessionCookies()) })],
      // Story 1.14, spec 1: the activity log's read, which writes nothing.
      ["activityRead", async () => ({ gate: gateInputFor("activity", sessionCookies()), limit: 100 })],
      // Story 1.15, spec 1 (D-2): the settings read writes nothing.
      ["settingsRead", async () => ({ gate: gateInputFor("settings", sessionCookies()) })],
      // Version 6 story 2.7: the saved Google Maps key's read writes nothing.
      ["mapsGoogleKey", async () => ({ gate: gateInputFor("mapsGoogleKey", sessionCookies()) })],
      // Story 1.15, spec 2 (D-2): the Installation group's save, renaming and readdressing.
      [
        "settingsInstallation",
        async () => ({
          gate: gateInputFor("settingsInstallation", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 1,
          installationName: "Acme Surveys",
          publicAddress: "https://survey.example.test",
        }),
      ],
      // Story 1.15, spec 3 (D-2): the Sign-in group's save, changing every value.
      [
        "settingsSignIn",
        async () => ({
          gate: gateInputFor("settingsSignIn", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 1,
          sessionIdleMinutes: 480,
          invitationDays: 14,
          standardUsersCreate: true,
        }),
      ],
      // Story 1.15, spec 5 (D-2, D-9): the Maps group's save, a made-up key encrypted under the sweep's deployment key.
      [
        "settingsMaps",
        async () => ({
          gate: gateInputFor("settingsMaps", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 1,
          googleMapsKey: `sweep-${crypto.randomUUID()}~ab`,
          deploymentKey: sweepKey,
        }),
      ],
      // Story 1.19, build 2: the agent-access save, changing both values.
      [
        "settingsAgentAccess",
        async () => ({
          gate: gateInputFor("settingsAgentAccess", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 1,
          enabled: true,
          maxDays: 30,
        }),
      ],
      // Story 1.19, build 3: the person's access tokens, with agent access on.
      ...Object.entries(accessTokenFixtures(call, sessionCookies, () => value<SignInCompleted>("completeSignIn").account.id)),
      // Story 1.17, spec 1 (D-13): the Email group's save, a made-up key encrypted under the sweep's deployment key.
      [
        "settingsEmail",
        async () => ({
          gate: gateInputFor("settingsEmail", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 1,
          service: "resend",
          sender: "survey@acme.test",
          key: `sweep-${crypto.randomUUID()}~ab`,
          deploymentKey: sweepKey,
        }),
      ],
      // Story 1.17, spec 2: the test message with the details just saved, sent to the stand-in service.
      [
        "settingsEmailTest",
        async () => ({
          gate: gateInputFor("settingsEmailTest", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          version: 2,
          deploymentKey: sweepKey,
        }),
      ],
      // Story 1.17, spec 5: "Forgot password" with email working (the test message above), for an email with no
      // account, so the job sends nothing; it reads no account.
      ["askPasswordReset", async () => ({ email: "sweep-nobody@acme.test", address: "198.51.100.50", deploymentKey: sweepKey })],
      // Story 1.17, spec 6: "Email it" with email working (the test message above), for an invitation of its own
      // made before the snapshot and sent to the stand-in service; it changes no invitation.
      [
        "emailInvitation",
        async () => {
          const accountId = value<SignInCompleted>("completeSignIn").account.id;
          const created = await call("createInvitation", { email: "emailed@acme.test", name: "Emailed Person", role: "standard", gate: gateInputFor("invite", sessionCookies(), { account: accountId }) });
          if (!created.ok) throw new Error(`emailInvitation fixture: ${created.body.error.code}`);
          return { gate: gateInputFor("invitationEmail", sessionCookies(), { account: accountId }), secret: (created.value as InvitationCreated).secret, deploymentKey: sweepKey };
        },
      ],
      ["createProject", async () => ({ gate: gateInputFor("projectCreate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), name: "Head office", scopeName: "Initial design" })],
      [
        "projectRecord",
        async () => {
          const made = await call("createProject", { gate: gateInputFor("projectCreate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), name: "Record fixture", scopeName: "Initial design" });
          if (!made.ok) throw new Error(`projectRecord fixture: ${made.body.error.code}`);
          return { gate: gateInputFor("project", sessionCookies(), { project: (made.value as { id: string }).id }) };
        },
      ],
      // Story 2.1: a change saved a minute from now in a project of its own.
      [
        "recordProjectActivity",
        async () => {
          const made = await call("createProject", { gate: gateInputFor("projectCreate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), name: "Activity fixture", scopeName: "Initial design" });
          if (!made.ok) throw new Error(`recordProjectActivity fixture: ${made.body.error.code}`);
          return { projectId: (made.value as { id: string }).id, at: Date.now() + 60_000 };
        },
      ],
      // The access gate on its own (story 1.8, spec 2): a read decision on a project of its own.
      [
        "admit",
        async () => {
          const made = await call("createProject", { gate: gateInputFor("projectCreate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), name: "Gate fixture", scopeName: "Initial design" });
          if (!made.ok) throw new Error(`admit fixture: ${made.body.error.code}`);
          return { gate: gateInputFor("testProjectRead", sessionCookies(), { project: (made.value as { id: string }).id }) };
        },
      ],
      // Project membership (story 1.8, spec 3): each on a project of its own, made before the
      // snapshot, the sweep's administrator adding themself; the role change and the removal start
      // from that membership at version 1.
      ["projectMembers", async () => ({ gate: gateInputFor("projectMembers", sessionCookies(), { project: await membershipFixture(false) }) })],
      ["addProjectMember", async () => ({ ...(await membershipGate("projectMemberAdd", false)), role: "viewer" })],
      ["changeProjectMemberRole", async () => ({ ...(await membershipGate("projectMemberRole", true)), role: "editor", version: 1 })],
      ["removeProjectMember", async () => ({ ...(await membershipGate("projectMemberRemove", true)), version: 1 })],
      // Account administration (story 1.9, spec 1): the read, and the sweep's administrator promoting
      // the account acceptInvitation made (standard, version 1), so the change is seen to write users.
      ["listAccounts", async () => ({ gate: gateInputFor("accounts", sessionCookies()) })],
      // Story 1.10, spec 1: the detail read of the account acceptInvitation made; it writes nothing.
      ["accountDetail", async () => ({ gate: gateInputFor("accountDetail", sessionCookies()), userId: value<InvitationAccepted>("acceptInvitation").account.id })],
      [
        "changeAccountRole",
        async () => ({
          gate: gateInputFor("accountRole", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
          role: "administrator",
          version: 1,
        }),
      ],
      // Story 1.9, spec 2: the account acceptInvitation made (an administrator since the role change),
      // given an unused invitation it sent before the snapshot, is deactivated (the invitation marked
      // cancelled, D-8), then reactivated (the invitation stays cancelled).
      [
        "deactivateAccount",
        async () => {
          const accepted = value<InvitationAccepted>("acceptInvitation").account;
          await runInDurableObject(stubFor(name), (_instance, state) =>
            void state.storage.sql.exec(
              `INSERT INTO ${INVITATIONS_TABLE} (secret_hash, link_id, email, name, role, inviter_id, inviter_name, inviter_via, issued_at, expires_at)
                 VALUES (?, ?, 'sent-by-accepted@acme.test', 'Sent Invitee', 'standard', ?, ?, NULL, ?, ?)`,
              "d".repeat(64),
              // Story 1.11 (D-10): every invitation row has a unique link id.
              "d".repeat(22),
              accepted.id,
              accepted.name,
              Date.now(),
              Date.now() + 60_000,
            ),
          );
          return { gate: gateInputFor("accountDeactivate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), userId: accepted.id, version: 2 };
        },
      ],
      [
        "reactivateAccount",
        async () => ({
          gate: gateInputFor("accountReactivate", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
          version: 3,
        }),
      ],
      // Story 1.10, spec 2: the account acceptInvitation made is renamed and given a new email (each
      // writes users with its version), then signed out everywhere (no users or invitation row
      // written; the invitation it sent is left as it was, D-14).
      [
        "renameAccount",
        async () => ({
          gate: gateInputFor("accountRename", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
          name: "Accepted Renamed",
          version: 4,
        }),
      ],
      [
        "changeAccountEmail",
        async () => ({
          gate: gateInputFor("accountEmail", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
          email: "accepted.new@acme.test",
          version: 5,
        }),
      ],
      [
        "signAccountOut",
        async () => ({
          gate: gateInputFor("accountSignOut", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
        }),
      ],
      // Story 1.11, spec 1: a reset link issued for the account acceptInvitation made (no users or
      // invitation row written), a second one cancelled by its link id, and an invitation of its own,
      // made before the snapshot, cancelled by its link id (the invitation row marked cancelled).
      [
        "issueResetLink",
        async () => ({
          gate: gateInputFor("accountResetLink", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
        }),
      ],
      [
        "cancelResetLink",
        async () => {
          const accountId = value<SignInCompleted>("completeSignIn").account.id;
          const issued = await call("issueResetLink", { gate: gateInputFor("accountResetLink", sessionCookies(), { account: accountId }), userId: value<InvitationAccepted>("acceptInvitation").account.id });
          if (!issued.ok) throw new Error(`cancelResetLink fixture: ${issued.body.error.code}`);
          return { gate: gateInputFor("accountResetLinkCancel", sessionCookies(), { account: accountId }), linkId: (issued.value as { linkId: string }).linkId };
        },
      ],
      [
        "cancelInvitation",
        async () => {
          await liveHash("cancelled@acme.test");
          const { link_id: linkId } = await runInDurableObject(stubFor(name), (_instance, state) =>
            state.storage.sql.exec<{ link_id: string }>(`SELECT link_id FROM ${INVITATIONS_TABLE} WHERE email = 'cancelled@acme.test'`).one(),
          );
          return { gate: gateInputFor("invitationCancel", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), linkId };
        },
      ],
      // Story 1.11, spec 2: a reset link issued for the account acceptInvitation made, read by its
      // secret's hash (nothing written); another issued and used, which writes the account's row.
      [
        "resetLinkInfo",
        async () => {
          const issued = await call("issueResetLink", {
            gate: gateInputFor("accountResetLink", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
            userId: value<InvitationAccepted>("acceptInvitation").account.id,
          });
          if (!issued.ok) throw new Error(`resetLinkInfo fixture: ${issued.body.error.code}`);
          return { secretHash: await sha256Hex((issued.value as { secret: string }).secret) };
        },
      ],
      [
        "useResetLink",
        async () => {
          const issued = await call("issueResetLink", {
            gate: gateInputFor("accountResetLink", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
            userId: value<InvitationAccepted>("acceptInvitation").account.id,
          });
          if (!issued.ok) throw new Error(`useResetLink fixture: ${issued.body.error.code}`);
          return { secretHash: await sha256Hex((issued.value as { secret: string }).secret), passwordHash: madeUpHash() };
        },
      ],
      // Story 1.11, spec 3: the account acceptInvitation made, given a two-step row directly (nothing is
      // decrypted) and its set-up offer cleared before the snapshot, is required at its current version
      // (users written, no key needed with two-step on), then its two-step is reset (the offer set).
      [
        "requireAccountTwoStep",
        async () => {
          const userId = value<InvitationAccepted>("acceptInvitation").account.id;
          const version = await runInDurableObject(stubFor(name), (_instance, state) => {
            state.storage.sql.exec(`INSERT INTO two_step (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'v1.made-up', 0, 0)`, userId);
            state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET two_step_offer = 0 WHERE id = ?`, userId);
            return state.storage.sql.exec<{ version: number }>(`SELECT version FROM ${USERS_TABLE} WHERE id = ?`, userId).one().version;
          });
          return { gate: gateInputFor("accountTwoStepRequire", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }), userId, required: true, version };
        },
      ],
      [
        "resetAccountTwoStep",
        async () => ({
          gate: gateInputFor("accountTwoStepReset", sessionCookies(), { account: value<SignInCompleted>("completeSignIn").account.id }),
          userId: value<InvitationAccepted>("acceptInvitation").account.id,
          // Required just above, so it is reset only with the key that can set it up again (SCRUM-321).
          deploymentKey: sweepKey,
        }),
      ],
      // Story 1.13, spec 2: an administrator recovery attempt (counted in set-up's tables), the info of
      // that code for the sweep's administrator (nothing written), and a use, with an attempt of a later
      // code of its own, for an administrator of its own seeded before the snapshot, whose password it
      // writes (D-6). Each input holds a made-up hash, never a code.
      [
        "adminRecoveryAttempt",
        async () => {
          recoveryCode = { fingerprint: randomHex(), email: ADMIN_EMAIL, expiresAt: Date.now() + 60 * 60_000 };
          return { ...recoveryCode, address: "198.51.100.40", matched: true };
        },
      ],
      ["adminRecoveryInfo", async () => recoveryCode],
      [
        "adminRecoveryUse",
        async () => {
          await seedUser(name, "ada@acme.test", { userName: "Ada Other" });
          const code = { fingerprint: randomHex(), email: "ada@acme.test", expiresAt: Date.now() + 61 * 60_000 };
          const ticket = await ticketFor("adminRecoveryAttempt", { ...code, address: "198.51.100.41", matched: true });
          return { ...code, ticket, passwordHash: madeUpHash() };
        },
      ],
      ["endSession", async () => ({ cookies: sessionCookies() })],
    ];
    const operations = await runInDurableObject(stubFor(name), (instance: Installation) => [...instance.ops.keys()].sort());
    expect(fixtures.map(([operation]) => operation).sort()).toEqual(operations);

    const projectRows = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECTS_TABLE} ORDER BY id`).toArray()));
    const changedProjects: string[] = [];
    const memberRows = () => runInDurableObject(stubFor(name), (_instance, state) => JSON.stringify(state.storage.sql.exec(`SELECT * FROM ${PROJECT_MEMBERS_TABLE} ORDER BY 1, 2`).toArray()));
    const changedMembers: string[] = [];
    // Users are compared by their identifiers, not their number, so an operation that replaced a
    // user without changing the count would be seen too (pull request 12, review round 1).
    const userIds = async () => (await usersOf(name)).map((row) => String(row.id)).sort();
    const changedInvitations: string[] = [];
    const insertedUsers: string[] = [];
    // Story 1.9 (D-3): which operations write any account row, a version included.
    const changedUsers: string[] = [];
    for (const [operation, fixture] of fixtures) {
      const input = await fixture();
      const before = { invitations: JSON.stringify(await invitationRows(name)), users: await userIds(), projects: await projectRows(), members: await memberRows() };
      const usersBefore = JSON.stringify(await usersOf(name));
      const result = await call(operation, input);
      if ((await projectRows()) !== before.projects) changedProjects.push(operation);
      if ((await memberRows()) !== before.members) changedMembers.push(operation);
      expect(result.ok, `${operation}: ${result.ok ? "" : result.body.error.code}`).toBe(true);
      if (operation === "recordUse") expect(result).toMatchObject({ ok: true, value: { live: true } });
      // The fixture made a second session, so at least one is ended (the exact count is the sign-in sweep's).
      if (operation === "endOtherSessions" || operation === "changePassword") expect((result.ok && (result.value as { sessionsEnded: number }).sessionsEnded) || 0).toBeGreaterThanOrEqual(1);
      results.set(operation, result);
      if (JSON.stringify(await invitationRows(name)) !== before.invitations) changedInvitations.push(operation);
      const after = await userIds();
      // No operation removes or replaces a user: every identifier from before is still there.
      expect(before.users.filter((id) => !after.includes(id)), `users ${operation} removed or replaced`).toEqual([]);
      if (after.some((id) => !before.users.includes(id))) insertedUsers.push(operation);
      if (JSON.stringify(await usersOf(name)) !== usersBefore) changedUsers.push(operation);
    }
    // Story 1.11 (D-10): cancelling one invitation marks its row cancelled.
    expect(changedInvitations.sort()).toEqual(["acceptInvitation", "cancelInvitation", "createInvitation", "deactivateAccount"]);
    expect(insertedUsers.sort()).toEqual(["acceptInvitation", "createFirstAdministrator"]);
    // The inserts, the name change (with its version, D-3), the password change, the role change,
    // deactivation and reactivation; and (story 1.10, D-3) every operation that starts a session,
    // which records the account's last sign-in; and (story 1.10, spec 2) the administrator's rename
    // and email change; and (story 1.11) a reset link's use, the two-step requirement and a two-step
    // reset, which sets the set-up offer.
    expect(changedUsers.sort()).toEqual([
      "acceptInvitation",
      "changeAccountEmail",
      "changeAccountRole",
      "changeName",
      "changePassword",
      "completeSignIn",
      "createFirstAdministrator",
      "deactivateAccount",
      "reactivateAccount",
      "renameAccount",
      "requireAccountTwoStep",
      "resetAccountTwoStep",
      "secondStep",
      "useResetLink",
      // Story 1.13, spec 2 (D-6): the recovery use writes the account's password.
      "adminRecoveryUse",
    ].sort());
    // The project catalogue (story 1.7, spec 1): only createProject writes it.
    expect(changedProjects).toEqual(["createProject", "recordProjectActivity"]);
    // Project membership (story 1.8, spec 3): only the three membership changes write it.
    expect(changedMembers).toEqual(["addProjectMember", "changeProjectMemberRole", "removeProjectMember"]);

    // Invitations are only in the installation object: project rooms have no invitations table.
    const room = env.PROJECT_ROOM.get(env.PROJECT_ROOM.idFromName(name));
    const roomHasInvitations = await runInDurableObject(room as unknown as DurableObjectStub<Installation>, (_instance, state) =>
      tableExists(state.storage.sql, INVITATIONS_TABLE),
    );
    expect(roomHasInvitations).toBe(false);
  }, 30_000);
});
