import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { INVITATION_TTL_MS } from "../shared/invitation";
import { REFUSALS } from "../shared/refusal";
import {
  APP_HEADER,
  APP_HEADER_VALUE,
  acceptInviteReply,
  getsSessionCookie,
  invitationReadReply,
  inviteReply,
  isOriginChecked,
  ROUTE_LIST,
  ROUTES,
  sessionReply,
} from "../shared/routes";
import { normalisePassword, normaliseSetupCode } from "../shared/setup";
import { markerCookieName } from "../server/auth/marker";
import { HASH_QUEUE_MAX_WAITING, hashPassword, hashQueue, verifyPassword, type PasswordHash } from "../server/auth/password";
import { sessionCookieName, sha256Hex } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE, INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  gateAccountOn,
  get,
  installationFor,
  jarFrom,
  ORIGIN,
  post,
  PROJECT_STORE_ROUTES,
  readSession,
  refusalOf,
  seedAccount,
  setCookiesOf,
  signedIn,
  signIn,
  signOut,
  awayFromStepEnd,
  startedByRoutes,
  turnedOnByRoutes,
  type Installed,
  accountIdOf,
} from "./signin-helpers";
import { testMessageAccepted } from "./email-helpers";
import { stepAt, totpAt } from "../server/auth/totp";

// The invitation routes (story 1.4, spec 2): invite, read and accept, the session read's new
// fields, the origin rule, the hash queue, the route sweep, the log watch and the invitation page's
// `Referrer-Policy`. Each test has its own installation object. No real address, password or
// secret is used; every value is made up for the test.

const INVITE_PATH = ROUTES.invite.path;
const READ_PATH = ROUTES.invitationRead.path;
const ACCEPT_PATH = ROUTES.acceptInvite.path;

const ADMIN_EMAIL = "dana@acme.test";
const ADMIN_PASSWORD = "correct horse battery staple";
const INVITEE = "robin.new@acme.test";
const INVITEE_NAME = "Robin New";
const NEW_PASSWORD = "a brand new long password";

/** One real hash of ADMIN_PASSWORD, made once and copied into seeded administrators. */
let adminHash: PasswordHash;

beforeAll(async () => {
  adminHash = await hashPassword(normalisePassword(ADMIN_PASSWORD));
});

interface Admin {
  installed: Installed;
  adminId: string;
  /** The administrator's browser cookies: session and marker. */
  cookies: Record<string, string>;
}

/** An installation with one administrator, signed in. */
async function signedInAdmin(name: string, wrap?: Parameters<typeof installationFor>[1]): Promise<Admin> {
  const installed = installationFor(`inv-${name}`, wrap);
  const adminId = await seedAccount(installed.stub, { email: ADMIN_EMAIL, hash: adminHash });
  const cookies = await signedIn(installed.env, ADMIN_EMAIL, ADMIN_PASSWORD);
  return { installed, adminId, cookies };
}

/** Posts an invite bound to the administrator's account (story 1.10, D-6), as the page sends it. */
function invite(admin: Admin, body: Record<string, unknown> = { email: INVITEE, name: INVITEE_NAME, role: "standard" }, cookies = admin.cookies) {
  return post(admin.installed.env, INVITE_PATH, { accountId: admin.adminId, ...body }, { cookies });
}

/** Invites and answers the link's secret, failing the test unless the reply is 200. */
async function invited(admin: Admin, email = INVITEE, role: "standard" | "administrator" = "standard"): Promise<string> {
  const response = await invite(admin, { email, name: INVITEE_NAME, role });
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

function readInvitation(target: Env, secret: string, options: Parameters<typeof post>[3] = {}) {
  return post(target, READ_PATH, { secret }, options);
}

function accept(target: Env, body: { secret: string; name?: string; password?: string }, options: Parameters<typeof post>[3] = {}) {
  return post(target, ACCEPT_PATH, { name: INVITEE_NAME, password: NEW_PASSWORD, ...body }, options);
}

function identifierOf(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
}

function countRows(installed: Installed, table: string): Promise<number> {
  return runInDurableObject(installed.stub, (_i, state) => state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`).one().n);
}

function userRow(installed: Installed, email: string) {
  return runInDurableObject(installed.stub, (_i, state) =>
    state.storage.sql
      .exec<{
        id: string;
        name: string;
        role: string;
        password_algorithm: string;
        password_n: number;
        password_r: number;
        password_p: number;
        password_key_length: number;
        password_salt: string;
        password_hash: string;
      }>(`SELECT * FROM ${USERS_TABLE} WHERE email = ?`, email)
      .toArray()[0],
  );
}

/** True while the invitation is live: its read answers 200. */
async function isLive(target: Env, secret: string): Promise<boolean> {
  const response = await readInvitation(target, secret);
  await response.arrayBuffer();
  return response.status === 200;
}

/**
 * Holds the isolate's hash queue full (one running, 20 waiting) until released. The caller checks
 * that it is full inside its `try`, so the queue is released even when that check fails.
 */
function fillHashQueue() {
  let release!: () => void;
  const running = new Promise<void>((resolve) => (release = resolve));
  const tasks = [hashQueue.run(() => running)];
  for (let index = 0; index < HASH_QUEUE_MAX_WAITING; index += 1) tasks.push(hashQueue.run(async () => undefined));
  return async () => {
    release();
    await Promise.all(tasks);
  };
}

/** Holds the hash queue's running slot (nothing waiting) until released. */
function holdHashSlot() {
  let release!: () => void;
  const running = hashQueue.run(() => new Promise<void>((resolve) => (release = resolve)));
  expect(hashQueue.stats().active).toBe(1);
  return async () => {
    release();
    await running;
  };
}

async function until(condition: () => boolean, what: string) {
  const deadline = Date.now() + 10_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

describe("POST /api/v1/invitations", { timeout: 60_000 }, () => {
  it("is administrator only, so origin-checked and getting the session cookie by its class (story 1.8, D-4)", () => {
    expect(ROUTES.invite.method).toBe("POST");
    expect(ROUTES.invite.class).toBe("administratorOnly");
    expect(isOriginChecked(ROUTES.invite)).toBe(true);
    expect(getsSessionCookie(ROUTES.invite)).toBe(true);
  });

  it("for an administrator answers the link on the recorded public address and the expiry 7 days on", async () => {
    const admin = await signedInAdmin("invite");
    const before = Date.now();
    const response = await invite(admin);
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([]);
    // The only reply holding the secret is never cached.
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = (await response.json()) as { link: string; expiresAt: string };
    expect(inviteReply.parse(body)).toEqual(body);
    expect(Object.keys(body).sort()).toEqual(["expiresAt", "link"]);
    expect(body.link).toMatch(new RegExp(`^${ORIGIN.replace(/\./g, "\\.")}/invite#[A-Za-z0-9_-]{43}$`));
    const expires = Date.parse(body.expiresAt);
    expect(body.expiresAt).toMatch(/Z$/);
    expect(expires).toBeGreaterThanOrEqual(before + INVITATION_TTL_MS);
    expect(expires).toBeLessThanOrEqual(Date.now() + INVITATION_TTL_MS);
  });

  it("builds the link on the recorded public address even when the request's Host and Origin differ (CA-57, AD-12)", async () => {
    const admin = await signedInAdmin("invite-other-host");
    const other = "https://other-host.example.test";
    const cookie = Object.entries(admin.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const response = await handleRequest(
      new Request(other + INVITE_PATH, {
        method: "POST",
        headers: { "content-type": "application/json", origin: other, [APP_HEADER]: APP_HEADER_VALUE, cookie },
        body: JSON.stringify({ accountId: admin.adminId, email: INVITEE, name: INVITEE_NAME, role: "standard" }),
      }),
      admin.installed.env,
    );
    expect(response.status).toBe(200);
    const { link } = (await response.json()) as { link: string };
    expect(link.startsWith(ORIGIN + "/invite#")).toBe(true);
    expect(link).not.toContain("other-host");
  });

  for (const [what, options] of [
    ["another Origin", { origin: "https://evil.example.test" }],
    ["no Origin", { origin: null }],
    ["no app header", { header: null }],
  ] as const) {
    it(`with ${what} is refused origin_refused before the body is read`, async () => {
      const admin = await signedInAdmin(`invite-origin-${what.replace(/\W/g, "")}`);
      admin.installed.calls.clear();
      const response = await handleRequest(
        new Request(ORIGIN + INVITE_PATH, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(options.origin === null ? {} : { origin: "origin" in options ? options.origin : ORIGIN }),
            ...("header" in options ? {} : { [APP_HEADER]: APP_HEADER_VALUE }),
            cookie: Object.entries(admin.cookies)
              .map(([name, value]) => `${name}=${value}`)
              .join("; "),
          },
          // Not JSON: had the body been read, the refusal would be invalid_input.
          body: "not json at all",
        }),
        admin.installed.env,
      );
      expect(response.status).toBe(403);
      expect((await refusalOf(response, [])).code).toBe("origin_refused");
      expect(admin.installed.calls.size).toBe(0);
      expect(await countRows(admin.installed, INVITATIONS_TABLE)).toBe(0);
    });
  }

  it("for a standard user's session is refused 403 administrator_only, and with no session 401 not_signed_in (D-6)", async () => {
    const admin = await signedInAdmin("invite-standard");
    await runInDurableObject(admin.installed.stub, (_i, state) => state.storage.sql.exec(`UPDATE ${USERS_TABLE} SET role = 'standard' WHERE id = ?`, admin.adminId));
    const standard = await invite(admin);
    expect(standard.status).toBe(403);
    expect(await refusalOf(standard, [INVITEE, INVITEE_NAME])).toEqual({ code: "administrator_only", message: REFUSALS.administrator_only.message });

    const none = await invite(admin, undefined, {});
    expect(none.status).toBe(401);
    expect(await refusalOf(none, [INVITEE, INVITEE_NAME])).toEqual({ code: "not_signed_in", message: REFUSALS.not_signed_in.message });
    expect(await countRows(admin.installed, INVITATIONS_TABLE)).toBe(0);
  });

  it("for an email with an account, in another letter case, is refused 409 invitation_email_taken naming the field email (CA-10)", async () => {
    const admin = await signedInAdmin("invite-taken");
    const entered = "DANA@Acme.TEST";
    const response = await invite(admin, { email: entered, name: INVITEE_NAME, role: "standard" });
    expect(response.status).toBe(409);
    expect(await refusalOf(response, [entered, ADMIN_EMAIL, INVITEE_NAME])).toEqual({
      code: "invitation_email_taken",
      message: "That email already has an account.",
      field: "email",
    });
    expect(await countRows(admin.installed, INVITATIONS_TABLE)).toBe(0);
  });

  it("with bad input is refused 400 invalid_input naming the field", async () => {
    const admin = await signedInAdmin("invite-bad-input");
    const cases: [Record<string, unknown>, string, string[]][] = [
      [{ email: "not-an-email", name: INVITEE_NAME, role: "standard" }, "email", ["not-an-email"]],
      [{ email: INVITEE, name: "", role: "standard" }, "name", [INVITEE]],
      [{ email: INVITEE, name: INVITEE_NAME, role: "owner" }, "role", [INVITEE, "owner"]],
    ];
    for (const [body, field, entered] of cases) {
      const response = await invite(admin, body);
      expect(response.status, field).toBe(400);
      expect(await refusalOf(response, entered), field).toMatchObject({ code: "invalid_input", field });
    }
    expect(await countRows(admin.installed, INVITATIONS_TABLE)).toBe(0);
  });
});

describe("POST /api/v1/invitations/read", { timeout: 60_000 }, () => {
  it("is appOriginOnly and reads no cookie", () => {
    expect(ROUTES.invitationRead.appOriginOnly).toBe(true);
    expect(ROUTES.invitationRead.readsSessionCookie).toBeUndefined();
  });

  it("for a live secret answers the inviter, the installation, the email, the name and the role", async () => {
    const admin = await signedInAdmin("read");
    const secret = await invited(admin);
    const response = await readInvitation(admin.installed.env, secret);
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([]);
    const text = await response.text();
    expect(text).not.toContain(secret);
    const body = JSON.parse(text);
    expect(body).toEqual({ inviterName: "Dana Admin", installationName: "Acme Security", email: INVITEE, name: INVITEE_NAME, role: "standard" });
    expect(invitationReadReply.parse(body)).toEqual(body);
  });

  it("answers the sender's name at sending time after the sender renames through the account route, an invitation sent after the rename the new name, and records the sender from the session (story 1.8: criteria 7, 9; D-8)", async () => {
    const admin = await signedInAdmin("read-renamed");
    const secret = await invited(admin);
    const renamed = await post(admin.installed.env, ROUTES.accountName.path, { accountId: admin.adminId, name: "Dana Renamed" }, { cookies: admin.cookies });
    expect(renamed.status, await renamed.clone().text()).toBe(200);
    const response = await readInvitation(admin.installed.env, secret);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ inviterName: "Dana Admin" });
    const rows = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql.exec(`SELECT inviter_id, inviter_name, inviter_via FROM ${INVITATIONS_TABLE}`).toArray(),
    );
    expect(rows).toEqual([{ inviter_id: admin.adminId, inviter_name: "Dana Admin", inviter_via: null }]);
    // An invitation sent after the rename carries the new name.
    const later = await invited(admin, "kim.later@acme.test");
    expect(await (await readInvitation(admin.installed.env, later)).json()).toMatchObject({ inviterName: "Dana Renamed" });
  });

  it("for a malformed secret answers 410 invitation_unusable without an object call", async () => {
    const admin = await signedInAdmin("read-malformed");
    admin.installed.calls.clear();
    for (const secret of ["abcdefghij", "a".repeat(42), "a".repeat(44), "+".repeat(43)]) {
      const response = await readInvitation(admin.installed.env, secret);
      expect(response.status).toBe(410);
      expect(await refusalOf(response, [secret])).toEqual({ code: "invitation_unusable", message: REFUSALS.invitation_unusable.message });
    }
    expect(admin.installed.calls.get("invitationInfo")).toBeUndefined();
    expect(admin.installed.calls.size).toBe(0);
  });

  it("for a replaced or used secret answers 410 invitation_unusable", async () => {
    const admin = await signedInAdmin("read-unusable");
    const replaced = await invited(admin);
    const current = await invited(admin);
    const response = await readInvitation(admin.installed.env, replaced);
    expect(response.status).toBe(410);
    expect((await refusalOf(response, [replaced])).code).toBe("invitation_unusable");
    expect(await isLive(admin.installed.env, current)).toBe(true);

    expect((await accept(admin.installed.env, { secret: current })).status).toBe(200);
    const used = await readInvitation(admin.installed.env, current);
    expect(used.status).toBe(410);
    expect((await refusalOf(used, [current])).code).toBe("invitation_unusable");
  });

  it("with another Origin is refused origin_refused", async () => {
    const admin = await signedInAdmin("read-origin");
    const secret = await invited(admin);
    const response = await readInvitation(admin.installed.env, secret, { origin: "https://evil.example.test" });
    expect(response.status).toBe(403);
    expect((await refusalOf(response, [secret])).code).toBe("origin_refused");
  });
});

describe("too many looks at invitations from one address (SCRUM-291)", { timeout: 300_000 }, () => {
  it("answers the read and the accept 429 signin_wait with the seconds, hashing and writing nothing; another address goes on", async () => {
    const [HERE, THERE] = ["192.0.2.10", "198.51.100.20"];
    const admin = await signedInAdmin("looks");
    const secret = await invited(admin);
    admin.installed.calls.clear();
    // Each read and each accept counts one look, one whose password is refused included.
    await runInDurableObject(admin.installed.stub, (instance: Installation) => {
      for (let time = 0; time < INVITATION_LOOKS_PER_ADDRESS_PER_MINUTE - 2; time += 1) {
        try {
          instance.invitations.invitationInfo("0".repeat(64), Date.now(), HERE);
        } catch {
          // Unusable, as expected.
        }
      }
    });
    expect((await readInvitation(admin.installed.env, secret, { address: HERE })).status).toBe(200);
    expect((await accept(admin.installed.env, { secret, password: INVITEE }, { address: HERE })).status).toBe(400);
    admin.installed.calls.clear();
    for (const response of [await readInvitation(admin.installed.env, secret, { address: HERE }), await accept(admin.installed.env, { secret }, { address: HERE })]) {
      const { error } = (await response.clone().json()) as { error: { retryAfterSeconds: number } };
      expect(error.retryAfterSeconds > 0 && error.retryAfterSeconds <= 60, "a wait of a minute at most").toBe(true);
      expect(response.headers.get("retry-after")).toBe(String(error.retryAfterSeconds));
      expect(response.status).toBe(429);
      expect((await refusalOf(response, [secret, NEW_PASSWORD])).code).toBe("signin_wait");
    }
    expect([...admin.installed.calls.keys()], "the accept stops at its look").toEqual(["invitationInfo"]);
    expect(await userRow(admin.installed, INVITEE)).toBeUndefined();
    expect((await readInvitation(admin.installed.env, secret, { address: THERE })).status).toBe(200);
    expect((await accept(admin.installed.env, { secret }, { address: THERE })).status).toBe(200);
  });
});

describe("POST /api/v1/invitations/accept", { timeout: 120_000 }, () => {
  it("is appOriginOnly and reads the session cookie", () => {
    expect(ROUTES.acceptInvite.appOriginOnly).toBe(true);
    expect(ROUTES.acceptInvite.readsSessionCookie).toBe(true);
  });

  it("creates the account with an edited name, sets the session and marker, and the session read names it with its accountId and role (D-4, D-5, D-7)", async () => {
    const admin = await signedInAdmin("accept");
    const identifier = await identifierOf(admin.installed);
    const secret = await invited(admin);
    const response = await accept(admin.installed.env, { secret, name: "Robin Edited" });
    expect(response.status, await response.clone().text()).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(secret);
    const body = JSON.parse(text);
    expect(body).toEqual({ name: "Robin Edited", accountId: expect.any(String) });
    expect(acceptInviteReply.parse(body)).toEqual(body);
    // The account just made, as the session read then names it (SCRUM-298).
    expect(body.accountId).toBe(await accountIdOf(admin.installed.env, jarFrom(response)));

    const cookies = setCookiesOf(response);
    expect(cookies.map((cookie) => cookie.name).sort()).toEqual([markerCookieName(identifier), sessionCookieName(identifier)].sort());
    for (const cookie of cookies) expect(cookie.name.startsWith("__Host-")).toBe(true);

    const user = await userRow(admin.installed, INVITEE);
    expect(user).toMatchObject({ name: "Robin Edited", role: "standard" });
    const session = await readSession(admin.installed.env, { cookies: jarFrom(response) });
    const read = await session.json();
    expect(read).toEqual({ signedIn: true, name: "Robin Edited", accountId: user!.id, role: "standard", installationName: "Acme Security", twoStepSetupRequired: false });
    expect(sessionReply.parse(read)).toEqual(read);
    expect(await isLive(admin.installed.env, secret)).toBe(false);
  });

  it("stores the password with scrypt as story 1.2 does, and the person then signs in with it (criterion 6)", async () => {
    const admin = await signedInAdmin("accept-hash");
    const secret = await invited(admin);
    expect((await accept(admin.installed.env, { secret })).status).toBe(200);
    const user = (await userRow(admin.installed, INVITEE))!;
    expect(user).toMatchObject({ password_algorithm: "scrypt", password_n: 131_072, password_r: 8, password_p: 1, password_key_length: 32 });
    expect(user.password_salt.length).toBeGreaterThan(0);
    expect(user.password_hash.length).toBeGreaterThan(0);
    const stored: PasswordHash = {
      algorithm: "scrypt",
      n: user.password_n,
      r: user.password_r,
      p: user.password_p,
      keyLength: user.password_key_length,
      salt: user.password_salt,
      hash: user.password_hash,
    };
    expect(await verifyPassword(normalisePassword(NEW_PASSWORD), stored)).toBe(true);
    const signin = await signIn(admin.installed.env, INVITEE, NEW_PASSWORD);
    expect(signin.status).toBe(200);
    expect(await signin.json()).toEqual({ name: INVITEE_NAME, accountId: expect.any(String) });
  });

  it("of an administrator invitation answers role administrator in the session read", async () => {
    const admin = await signedInAdmin("accept-admin");
    const secret = await invited(admin, INVITEE, "administrator");
    const response = await accept(admin.installed.env, { secret });
    expect(response.status).toBe(200);
    expect(await (await readSession(admin.installed.env, { cookies: jarFrom(response) })).json()).toMatchObject({ signedIn: true, role: "administrator" });
  });

  it("while signed in as the administrator ends that session and sets the new account's cookies (D-4)", async () => {
    const admin = await signedInAdmin("accept-signed-in");
    const secret = await invited(admin);
    const response = await accept(admin.installed.env, { secret }, { cookies: admin.cookies });
    expect(response.status).toBe(200);
    const jar = jarFrom(response, admin.cookies);
    const user = (await userRow(admin.installed, INVITEE))!;
    expect(await (await readSession(admin.installed.env, { cookies: jar })).json()).toMatchObject({ signedIn: true, accountId: user.id });
    // The cookie the browser presented before is no longer signed in.
    expect(await (await readSession(admin.installed.env, { cookies: admin.cookies })).json()).toMatchObject({ signedIn: false });
  });

  it("refuses a password breaking story 1.2's rules with field password, leaving the invitation live", async () => {
    const admin = await signedInAdmin("accept-rules");
    const secret = await invited(admin);
    for (const password of ["elevenchars", INVITEE.toUpperCase(), "Robin.New@Acme.Test"]) {
      const response = await accept(admin.installed.env, { secret, password });
      expect(response.status, password).toBe(400);
      expect(await refusalOf(response, [password, secret, INVITEE]), password).toMatchObject({ code: "invalid_input", field: "password" });
    }
    expect(admin.installed.calls.get("acceptInvitation")).toBeUndefined();
    expect(await isLive(admin.installed.env, secret)).toBe(true);
    expect(await userRow(admin.installed, INVITEE)).toBeUndefined();
  });

  it("refuses a password equal to the invitation's email once spaces around it are ignored, with field password; a spaced password that is not the email is kept as typed (SCRUM-312)", async () => {
    const admin = await signedInAdmin("accept-spaced-email");
    const secret = await invited(admin);
    for (const password of [`  ${INVITEE}  `, ` ${INVITEE.toUpperCase()}`, `Robin.New@Acme.Test\t `]) {
      const response = await accept(admin.installed.env, { secret, password });
      expect(response.status, JSON.stringify(password)).toBe(400);
      expect(await refusalOf(response, [password, secret, INVITEE]), JSON.stringify(password)).toMatchObject({ code: "invalid_input", field: "password" });
    }
    expect(admin.installed.calls.get("acceptInvitation")).toBeUndefined();
    expect(await isLive(admin.installed.env, secret)).toBe(true);
    expect(await userRow(admin.installed, INVITEE)).toBeUndefined();
    // Spaces around a password that is not the email stay part of it.
    const spaced = `  ${NEW_PASSWORD}  `;
    expect((await accept(admin.installed.env, { secret, password: spaced })).status).toBe(200);
    expect((await signIn(admin.installed.env, INVITEE, NEW_PASSWORD)).status).toBe(401);
    expect((await signIn(admin.installed.env, INVITEE, spaced)).status).toBe(200);
  });

  for (const [what, options] of [
    ["another Origin", { origin: "https://evil.example.test" }],
    ["no app header", { header: null }],
  ] as const) {
    it(`with ${what} is refused origin_refused, leaving the invitation live (criterion 9)`, async () => {
      const admin = await signedInAdmin(`accept-origin-${what.replace(/\W/g, "")}`);
      const secret = await invited(admin);
      admin.installed.calls.clear();
      const response = await accept(admin.installed.env, { secret }, options);
      expect(response.status).toBe(403);
      expect((await refusalOf(response, [secret, NEW_PASSWORD])).code).toBe("origin_refused");
      expect(response.headers.getSetCookie()).toEqual([]);
      expect(admin.installed.calls.size).toBe(0);
      expect(await isLive(admin.installed.env, secret)).toBe(true);
    });
  }

  it("with a malformed secret answers invitation_unusable without an object call", async () => {
    const admin = await signedInAdmin("accept-malformed");
    admin.installed.calls.clear();
    const response = await accept(admin.installed.env, { secret: "abcdefghij" });
    expect(response.status).toBe(410);
    expect((await refusalOf(response, ["abcdefghij", NEW_PASSWORD])).code).toBe("invitation_unusable");
    expect(admin.installed.calls.size).toBe(0);
  });

  it("with a full hash queue answers 503 signin_busy with Retry-After 5, leaving the invitation live", async () => {
    const admin = await signedInAdmin("accept-busy");
    const secret = await invited(admin);
    admin.installed.calls.clear();
    const release = fillHashQueue();
    let response: Response;
    try {
      expect(hashQueue.hasRoom()).toBe(false);
      response = await accept(admin.installed.env, { secret });
    } finally {
      await release();
    }
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("5");
    expect(await refusalOf(response, [secret, NEW_PASSWORD])).toEqual({ code: "signin_busy", message: REFUSALS.signin_busy.message });
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(admin.installed.calls.size).toBe(0);
    expect(await isLive(admin.installed.env, secret)).toBe(true);
  });

  it("aborted while waiting in the hash queue leaves the queue and answers signin_busy, leaving the invitation live", async () => {
    const admin = await signedInAdmin("accept-abort");
    const secret = await invited(admin);
    const release = holdHashSlot();
    const controller = new AbortController();
    let response: Response;
    try {
      const waitingBefore = hashQueue.stats().waiting;
      const headers = { "content-type": "application/json", origin: ORIGIN, [APP_HEADER]: APP_HEADER_VALUE };
      const pending = handleRequest(
        new Request(ORIGIN + ACCEPT_PATH, {
          method: "POST",
          headers,
          body: JSON.stringify({ secret, name: INVITEE_NAME, password: NEW_PASSWORD }),
          signal: controller.signal,
        }),
        admin.installed.env,
      );
      await until(() => hashQueue.stats().waiting === waitingBefore + 1, "the accept to wait in the hash queue");
      controller.abort();
      expect(hashQueue.stats().waiting).toBe(waitingBefore);
      response = await pending;
    } finally {
      await release();
    }
    expect(response.status).toBe(503);
    expect((await refusalOf(response, [secret, NEW_PASSWORD])).code).toBe("signin_busy");
    expect(admin.installed.calls.get("acceptInvitation")).toBeUndefined();
    expect(await isLive(admin.installed.env, secret)).toBe(true);
  });
});

describe("an invitation whose sender was deactivated (story 1.9, D-8)", { timeout: 120_000 }, () => {
  it("is refused invitation_cancelled (story 1.11, D-8, D-9) on the read and the accept, the row kept with its sender's name; a new invitation for the email replaces it and works", async () => {
    const admin = await signedInAdmin("sender-deactivated");
    const sender = await gateAccountOn(admin.installed, { email: "sid@acme.test", name: "Sid Sender", role: "administrator" });
    const secret = await invited({ installed: admin.installed, adminId: sender.accountId, cookies: sender.cookies }, INVITEE, "administrator");
    expect((await readInvitation(admin.installed.env, secret)).status).toBe(200);
    const deactivated = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.adminId, userId: sender.accountId, version: 1 }, { cookies: admin.cookies });
    expect(deactivated.status).toBe(200);

    for (const response of [await readInvitation(admin.installed.env, secret), await accept(admin.installed.env, { secret })]) {
      expect(await refusalOf(response, [secret]), "read and accept").toEqual({ code: "invitation_cancelled", message: REFUSALS.invitation_cancelled.message });
    }
    const [row] = await runInDurableObject(admin.installed.stub, (_instance, state) => state.storage.sql.exec(`SELECT inviter_name, role, cancelled_at FROM ${INVITATIONS_TABLE}`).toArray());
    expect(row).toMatchObject({ inviter_name: "Sid Sender", role: "administrator" });
    expect(row!.cancelled_at).not.toBeNull();
    expect(await countRows(admin.installed, USERS_TABLE)).toBe(2);

    // Another administrator's new invitation for the same email replaces the cancelled one (CA-10).
    const fresh = await invited(admin, INVITEE);
    expect((await readInvitation(admin.installed.env, fresh)).status).toBe(200);
    expect(await runInDurableObject(admin.installed.stub, (_instance, state) => state.storage.sql.exec(`SELECT cancelled_at FROM ${INVITATIONS_TABLE}`).toArray())).toEqual([
      { cancelled_at: null },
    ]);
  });
});

describe("the route sweep (criterion 8)", { timeout: 300_000 }, () => {
  it("finds that only setup reaches createFirstAdministrator, only acceptInvite reaches acceptInvitation, and only they add users", async () => {
    type RouteId = keyof typeof ROUTES;
    // What the two-step routes need before they can answer 200 (story 1.5, spec 4): a started
    // set-up for the confirm, two-step verification on for turning off and fresh codes, and a
    // pending sign-in cookie for the second step. Made through the routes before the calls are counted.
    interface TwoStepPrepared {
      setupId: string;
      code: string;
      cookies?: Record<string, string>;
      /** The account the page shows, for story 1.6's account-changing routes (spec 4b) and story 1.7's create. */
      accountId?: string;
      /** A project made through the create route, for story 1.7's record read. */
      projectId?: string;
      /** Another account, for story 1.9's deactivation. */
      userId?: string;
      /** An access token's id, for story 1.19's revoke. */
      tokenId?: string;
      /** A link id, for story 1.11's cancels. */
      linkId?: string;
      /** A reset link's secret, for story 1.11's reset read and use (spec 2). Made by the issue route; never written down. */
      resetSecret?: string;
      /** A throwaway administrator recovery code, for story 1.13's read and use (spec 3). Made here at run time; never written down. */
      recoveryCode?: string;
    }
    /**
     * Puts an ADMIN_RECOVERY secret naming the administrator into the installation's environment, as
     * the recovery command would (story 1.13, spec 3), and answers its throwaway code.
     */
    async function sweepRecoveryCode(admin: Admin): Promise<string> {
      const symbols = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      const code = [...crypto.getRandomValues(new Uint8Array(24))].map((byte) => symbols[byte & 31]).join("");
      const codeHash = await sha256Hex(normaliseSetupCode(code));
      (admin.installed.env as { ADMIN_RECOVERY?: string }).ADMIN_RECOVERY = JSON.stringify({ v: 1, email: ADMIN_EMAIL, codeHash, expiresAt: Date.now() + 50 * 60_000 });
      return code;
    }
    const newToken = (accountId: string | undefined) => ({ accountId, name: "Sweep", kind: "read", projects: "all", expiresInDays: 1, currentPassword: ADMIN_PASSWORD });
    /** Turns agent access on through its route (story 1.19), for the access token routes. */
    async function agentAccessOn(admin: Admin): Promise<void> {
      const saved = await post(admin.installed.env, ROUTES.settingsAgentAccess.path, { accountId: admin.adminId, version: 1, enabled: true, maxDays: 365 }, { cookies: admin.cookies });
      expect(saved.status).toBe(200);
    }
    /** A token of the administrator's, made through its route with agent access on; answers its id. */
    async function sweepToken(admin: Admin): Promise<string> {
      await agentAccessOn(admin);
      const made = await post(admin.installed.env, ROUTES.accessTokenCreate.path, newToken(admin.adminId), { cookies: admin.cookies });
      expect(made.status).toBe(200);
      return ((await made.json()) as { entry: { id: string } }).entry.id;
    }
    const prepare: Partial<Record<RouteId, (admin: Admin) => Promise<TwoStepPrepared>>> = {
      twoStepStart: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      twoStepConfirm: async (admin) => {
        const started = await startedByRoutes(admin.installed.env, admin.cookies, ADMIN_PASSWORD);
        await awayFromStepEnd();
        return { accountId: admin.adminId, setupId: started.setupId, code: await totpAt(started.secret, stepAt(Date.now())) };
      },
      twoStepTurnOff: async (admin) => {
        await turnedOnByRoutes(admin.installed.env, admin.cookies, ADMIN_PASSWORD);
        return { accountId: admin.adminId, setupId: "", code: "" };
      },
      twoStepRecoveryCodes: async (admin) => {
        const on = await turnedOnByRoutes(admin.installed.env, admin.cookies, ADMIN_PASSWORD);
        return { accountId: admin.adminId, setupId: "", code: await on.codes.next() };
      },
      secondStep: async (admin) => {
        const on = await turnedOnByRoutes(admin.installed.env, admin.cookies, ADMIN_PASSWORD);
        const pending = await signIn(admin.installed.env, ADMIN_EMAIL, ADMIN_PASSWORD, { cookies: admin.cookies });
        expect(pending.status).toBe(200);
        return { setupId: "", code: await on.codes.next(), cookies: jarFrom(pending, admin.cookies) };
      },
      // Story 1.6, spec 4b.
      accountName: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      accountPassword: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      signOutOthers: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.19, build 3: agent access on; for the revoke also a token, made through its route.
      accessTokenCreate: async (admin) => {
        await agentAccessOn(admin);
        return { setupId: "", code: "", accountId: admin.adminId };
      },
      accessTokenRevoke: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, tokenId: await sweepToken(admin) }),
      // Story 1.19, build 4b: an administrator ending one, here of their own.
      accountTokenRevoke: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, tokenId: await sweepToken(admin) }),
      // Story 1.7, spec 1.
      projectCreate: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      project: async (admin) => {
        const made = await post(admin.installed.env, ROUTES.projectCreate.path, { accountId: admin.adminId, name: "Head office", scopeName: "Initial design" }, { cookies: admin.cookies });
        expect(made.status, await made.clone().text()).toBe(200);
        return { setupId: "", code: "", projectId: ((await made.json()) as { project: { id: string } }).project.id };
      },
      projectNews: async (admin) => ({ setupId: "", code: "", projectId: await sweepProject(admin) }),
      projectChange: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, projectId: await sweepProject(admin) }),
      // Story 1.8, spec 3: a project of its own; the administrator adds themself (any account may be
      // a member, D-10), and the role change and removal start from that membership at version 1.
      projectMembers: async (admin) => ({ setupId: "", code: "", projectId: await sweepProject(admin) }),
      projectMemberAdd: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, projectId: await sweepProject(admin) }),
      projectMemberRole: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, projectId: await sweepMembership(admin) }),
      projectMemberRemove: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, projectId: await sweepMembership(admin) }),
      // Story 1.9, spec 1: the role change, by and of the administrator, to the role it has at its
      // first version (a success that writes nothing).
      accountRole: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.15, spec 2: the Installation group's save, bound to the administrator's page.
      settingsInstallation: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.15, spec 3: the Sign-in group's save, bound to the administrator's page.
      settingsSignIn: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.15, spec 5: the Maps group's save, bound to the administrator's page.
      settingsMaps: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.19, build 2: the agent-access save, bound to the administrator's page.
      settingsAgentAccess: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.17, spec 1 (D-13): the Email group's save, bound to the administrator's page.
      settingsEmail: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.17, spec 2: the test message, with email turned on first (sent to the stand-in service).
      settingsEmailTest: async (admin) => {
        const on = { accountId: admin.adminId, version: 1, service: "resend", sender: "survey@acme.test", key: `sweep-${crypto.randomUUID()}~ab` };
        expect((await post(admin.installed.env, ROUTES.settingsEmail.path, on, { cookies: admin.cookies })).status).toBe(200);
        return { setupId: "", code: "", accountId: admin.adminId };
      },
      // Story 1.17, spec 5: "Forgot password", with email turned on and made working by a test message first.
      passwordForgot: async (admin) => {
        const on = { accountId: admin.adminId, version: 1, service: "resend", sender: "survey@acme.test", key: `sweep-${crypto.randomUUID()}~ab` };
        expect((await post(admin.installed.env, ROUTES.settingsEmail.path, on, { cookies: admin.cookies })).status).toBe(200);
        await testMessageAccepted(await post(admin.installed.env, ROUTES.settingsEmailTest.path, { accountId: admin.adminId, version: 2 }, { cookies: admin.cookies }));
        return { setupId: "", code: "" };
      },
      // Story 1.17, spec 6: "Email it", with email turned on and made working by a test message first, for
      // the sweep's own invitation (sent to the stand-in service).
      invitationEmail: async (admin) => {
        const on = { accountId: admin.adminId, version: 1, service: "resend", sender: "survey@acme.test", key: `sweep-${crypto.randomUUID()}~ab` };
        expect((await post(admin.installed.env, ROUTES.settingsEmail.path, on, { cookies: admin.cookies })).status).toBe(200);
        await testMessageAccepted(await post(admin.installed.env, ROUTES.settingsEmailTest.path, { accountId: admin.adminId, version: 2 }, { cookies: admin.cookies }));
        return { setupId: "", code: "", accountId: admin.adminId };
      },
      // Story 1.9, spec 2: deactivation of another account, a copy of the administrator's row made
      // standard (no session); reactivation of the administrator, already active at its first version
      // (a success that writes nothing).
      accountDeactivate: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      accountReactivate: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.10, spec 1: the detail read of the administrator.
      accountDetail: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.10, spec 2: the rename, the email change and sign out everywhere, each of another
      // account (the standard copy, with no session), at its first version where one is carried.
      accountRename: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      accountEmail: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      accountSignOut: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      // Story 1.10, spec 3: the invite, bound to the administrator's account.
      invite: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId }),
      // Story 1.11, spec 1: a reset link issued for the standard copy, then cancelled by its link id;
      // the invitation made for the sweep cancelled by its link id, read from the Users read.
      accountResetLink: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      accountResetLinkCancel: async (admin) => {
        const userId = await standardCopy(admin);
        const issued = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.adminId, userId }, { cookies: admin.cookies });
        expect(issued.status, await issued.clone().text()).toBe(200);
        return { setupId: "", code: "", accountId: admin.adminId, linkId: ((await issued.json()) as { linkId: string }).linkId };
      },
      // Story 1.11, spec 2: a reset link issued for the standard copy, then read or used by its secret.
      resetLinkRead: async (admin) => ({ setupId: "", code: "", resetSecret: await sweepResetSecret(admin) }),
      resetLinkUse: async (admin) => ({ setupId: "", code: "", resetSecret: await sweepResetSecret(admin) }),
      adminRecoveryRead: async (admin) => ({ setupId: "", code: "", recoveryCode: await sweepRecoveryCode(admin) }),
      adminRecoveryUse: async (admin) => ({ setupId: "", code: "", recoveryCode: await sweepRecoveryCode(admin) }),
      // Story 1.11, spec 3: the standard copy's two-step reset, with a two-step row written for it
      // directly (no secret is ever decrypted), and a requirement for it at its first version.
      accountTwoStepReset: async (admin) => {
        const userId = await standardCopy(admin);
        await runInDurableObject(admin.installed.stub, (_instance, state) =>
          void state.storage.sql.exec(`INSERT INTO two_step (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'v1.x.y', 0, 0)`, userId),
        );
        return { setupId: "", code: "", accountId: admin.adminId, userId };
      },
      accountTwoStepRequire: async (admin) => ({ setupId: "", code: "", accountId: admin.adminId, userId: await standardCopy(admin) }),
      invitationCancel: async (admin) => {
        const read = await get(admin.installed.env, ROUTES.accounts.path, { cookies: admin.cookies });
        expect(read.status, await read.clone().text()).toBe(200);
        const { invitations } = (await read.json()) as { invitations: { linkId: string }[] };
        return { setupId: "", code: "", accountId: admin.adminId, linkId: invitations[0]!.linkId };
      },
    };
    /** Another account: the administrator's row copied with a new id and email, standard; answers its id. */
    async function standardCopy(admin: Admin): Promise<string> {
      const id = crypto.randomUUID();
      await runInDurableObject(admin.installed.stub, (_instance, state) =>
        void state.storage.sql.exec(
          `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p, password_key_length,
             password_salt, password_hash, created_at, version)
           SELECT ?, 'copy@acme.test', 'Copy Person', 'standard', 1, password_algorithm, password_n, password_r, password_p, password_key_length,
             password_salt, password_hash, created_at, 1 FROM ${USERS_TABLE} WHERE id = ?`,
          id,
          admin.adminId,
        ),
      );
      return id;
    }
    /** A reset link issued through the issue route for a standard copy; answers its secret (story 1.11, spec 2). */
    async function sweepResetSecret(admin: Admin): Promise<string> {
      const userId = await standardCopy(admin);
      const issued = await post(admin.installed.env, ROUTES.accountResetLink.path, { accountId: admin.adminId, userId }, { cookies: admin.cookies });
      expect(issued.status, await issued.clone().text()).toBe(200);
      const { link } = (await issued.json()) as { link: string };
      return link.slice(link.indexOf("#") + 1);
    }
    /** A project made through the create route; answers its id. */
    async function sweepProject(admin: Admin): Promise<string> {
      const made = await post(admin.installed.env, ROUTES.projectCreate.path, { accountId: admin.adminId, name: "Members", scopeName: "Initial design" }, { cookies: admin.cookies });
      expect(made.status, await made.clone().text()).toBe(200);
      return ((await made.json()) as { project: { id: string } }).project.id;
    }
    /** A project with the administrator added as Viewer through the add route (version 1); answers its id. */
    async function sweepMembership(admin: Admin): Promise<string> {
      const projectId = await sweepProject(admin);
      const added = await post(admin.installed.env, ROUTES.projectMemberAdd.path, { accountId: admin.adminId, projectId, memberId: admin.adminId, role: "viewer" }, { cookies: admin.cookies });
      expect(added.status, await added.clone().text()).toBe(200);
      return projectId;
    }
    const none: TwoStepPrepared = { setupId: "", code: "" };

    // Valid input for every declared route; a route added without one is a type error.
    const inputs: Record<RouteId, (secret: string, installed: Installed, two: TwoStepPrepared) => unknown> = {
      status: () => ({}),
      setupState: () => ({}),
      setup: (_secret, installed) => ({
        code: installed.setupCode,
        installationName: "Acme Security",
        name: "Dana Admin",
        email: "sweep-admin@acme.test",
        password: ADMIN_PASSWORD,
      }),
      session: () => ({}),
      signIn: () => ({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
      signOut: () => ({}),
      leaveSignIn: () => ({ run: "0".repeat(32) }),
      invite: (_secret, _installed, two) => ({ accountId: two.accountId, email: "sweep-new@acme.test", name: INVITEE_NAME, role: "standard" }),
      invitationRead: (secret) => ({ secret }),
      acceptInvite: (secret) => ({ secret, name: INVITEE_NAME, password: NEW_PASSWORD }),
      secondStep: (_secret, _installed, two) => ({ method: "code", code: two.code }),
      twoStepState: () => ({}),
      twoStepStart: (_secret, _installed, two) => ({ accountId: two.accountId, password: ADMIN_PASSWORD }),
      twoStepConfirm: (_secret, _installed, two) => ({ accountId: two.accountId, setupId: two.setupId, code: two.code }),
      twoStepTurnOff: (_secret, _installed, two) => ({ accountId: two.accountId, password: ADMIN_PASSWORD }),
      twoStepRecoveryCodes: (_secret, _installed, two) => ({ accountId: two.accountId, password: ADMIN_PASSWORD, code: two.code }),
      deploymentKeyState: () => ({}),
      mapsGoogleKey: () => ({}),
      // Story 1.6, spec 4a.
      sessionUse: () => ({}),
      account: () => ({}),
      // Story 1.6, spec 4b.
      accountName: (_secret, _installed, two) => ({ accountId: two.accountId, name: "Dana Renamed" }),
      accountPassword: (_secret, _installed, two) => ({ accountId: two.accountId, currentPassword: ADMIN_PASSWORD, newPassword: NEW_PASSWORD }),
      signOutOthers: (_secret, _installed, two) => ({ accountId: two.accountId }),
      // Story 1.19, build 3: the person's access tokens, making one and ending one.
      accessTokens: () => ({}),
      accessTokenCreate: (_secret, _installed, two) => newToken(two.accountId),
      accessTokenRevoke: (_secret, _installed, two) => ({ accountId: two.accountId, tokenId: two.tokenId }),
      accountTokenRevoke: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.accountId, tokenId: two.tokenId }),
      // Story 1.7, spec 1: the list, the create and the record read (its id in the query string).
      projects: () => ({}),
      projectCreate: (_secret, _installed, two) => ({ accountId: two.accountId, name: "Head office", scopeName: "Initial design" }),
      project: (_secret, _installed, two) => ({ id: two.projectId }),
      projectNews: (_secret, _installed, two) => ({ id: two.projectId, since: "0" }),
      // Story 2.1: a building and its floor, added by the administrator.
      projectChange: (_secret, _installed, two) => ({ ...PROJECT_STORE_ROUTES.projectChange!(two.projectId!), accountId: two.accountId }),
      // Story 1.12, spec 1: the administrator's read of every project.
      allProjects: () => ({}),
      // Story 1.8, spec 3: the members read (its project in the query string), the add, the role
      // change and the removal, each by and of the administrator.
      projectMembers: (_secret, _installed, two) => ({ projectId: two.projectId }),
      projectMemberAdd: (_secret, _installed, two) => ({ accountId: two.accountId, projectId: two.projectId, memberId: two.accountId, role: "editor" }),
      projectMemberRole: (_secret, _installed, two) => ({ accountId: two.accountId, projectId: two.projectId, memberId: two.accountId, role: "editor", version: 1 }),
      projectMemberRemove: (_secret, _installed, two) => ({ accountId: two.accountId, projectId: two.projectId, memberId: two.accountId, version: 1 }),
      // Story 1.9, spec 1: the accounts read and the role change.
      accounts: () => ({}),
      accountRole: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.accountId, role: "administrator", version: 1 }),
      // Story 1.9, spec 2: deactivation and reactivation.
      accountDeactivate: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId, version: 1 }),
      accountReactivate: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.accountId, version: 1 }),
      // Story 1.10, spec 1: the detail read (its person in the query string), of the administrator.
      accountDetail: (_secret, _installed, two) => ({ userId: two.accountId }),
      // Story 1.10, spec 2: the rename, the email change and sign out everywhere, of the standard copy.
      accountRename: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId, name: "Copy Renamed", version: 1 }),
      accountEmail: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId, email: "copy.new@acme.test", version: 1 }),
      accountSignOut: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId }),
      // Story 1.11, spec 1: issuing a reset link for the standard copy, and the two cancels by link id.
      accountResetLink: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId }),
      accountResetLinkCancel: (_secret, _installed, two) => ({ accountId: two.accountId, linkId: two.linkId }),
      invitationCancel: (_secret, _installed, two) => ({ accountId: two.accountId, linkId: two.linkId }),
      resetLinkRead: (_secret, _installed, two) => ({ secret: two.resetSecret }),
      resetLinkUse: (_secret, _installed, two) => ({ secret: two.resetSecret, password: NEW_PASSWORD }),
      // Story 1.13, spec 3: an administrator recovery code put into the environment for the administrator.
      adminRecoveryRead: (_secret, _installed, two) => ({ code: two.recoveryCode }),
      adminRecoveryUse: (_secret, _installed, two) => ({ code: two.recoveryCode, password: NEW_PASSWORD }),
      accountTwoStepReset: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId }),
      accountTwoStepRequire: (_secret, _installed, two) => ({ accountId: two.accountId, userId: two.userId, required: true, version: 1 }),
      // Story 1.14, spec 1: the activity log's read, with no filter.
      activity: () => ({}),
      // Story 1.15, spec 1: the settings read, which takes no input.
      settings: () => ({}),
      // Story 1.15, spec 2: the Installation group's save, renaming and readdressing, bound to the administrator.
      settingsInstallation: (_secret, _installed, two) => ({
        accountId: two.accountId,
        version: 1,
        installationName: "Acme Surveys",
        publicAddress: "https://survey.example.test",
      }),
      // Story 1.15, spec 3: the Sign-in group's save, changing every value, bound to the administrator.
      settingsSignIn: (_secret, _installed, two) => ({
        accountId: two.accountId,
        version: 1,
        sessionIdleMinutes: 480,
        invitationDays: 14,
        standardUsersCreate: true,
      }),
      // Story 1.15, spec 5: the Maps group's save, a made-up key, bound to the administrator.
      settingsMaps: (_secret, _installed, two) => ({ accountId: two.accountId, version: 1, googleMapsKey: `sweep-${crypto.randomUUID()}~ab` }),
      // Story 1.19, build 2: the agent-access save, changing both values, bound to the administrator.
      settingsAgentAccess: (_secret, _installed, two) => ({ accountId: two.accountId, version: 1, enabled: true, maxDays: 30 }),
      // Story 1.17, spec 1 (D-13): the Email group's save, a made-up key, bound to the administrator.
      settingsEmail: (_secret, _installed, two) => ({ accountId: two.accountId, version: 1, service: "resend", sender: "survey@acme.test", key: `sweep-${crypto.randomUUID()}~ab` }),
      // Story 1.17, spec 2: the test message, at the version the preparing save made.
      settingsEmailTest: (_secret, _installed, two) => ({ accountId: two.accountId, version: 2 }),
      // Story 1.17, spec 5: "Forgot password" for an email with no account, so the job sends nothing.
      passwordForgot: () => ({ email: "sweep-nobody@acme.test" }),
      // Story 1.17, spec 6: "Email it" for the sweep's invitation, bound to the administrator.
      invitationEmail: (secret, _installed, two) => ({ accountId: two.accountId, secret }),
    };

    const reached: Record<string, string[]> = {};
    const usersAdded: Record<string, number> = {};
    const reachedRoom: string[] = [];
    for (const route of ROUTE_LIST) {
      const id = route.id as RouteId;
      let installed: Installed;
      let cookies: Record<string, string> = {};
      let secret = "";
      let two = none;
      if (id === "setup") {
        installed = installationFor(`inv-sweep-${id}`);
      } else {
        const admin = await signedInAdmin(`sweep-${id}`);
        installed = admin.installed;
        cookies = getsSessionCookie(route) ? admin.cookies : {};
        secret = await invited(admin);
        const preparation = prepare[id];
        if (preparation) {
          two = await preparation(admin);
          if (two.cookies) cookies = two.cookies;
        }
      }
      const before = await countRows(installed, USERS_TABLE);
      installed.calls.clear();
      installed.roomCalls.clear();
      const input = inputs[id](secret, installed, two);
      // A GET's input travels as its query string (story 1.7's record read takes an id).
      const query = new URLSearchParams(input as Record<string, string>).toString();
      const response =
        route.method === "GET"
          ? await get(installed.env, query ? `${route.path}?${query}` : route.path, { cookies })
          : await post(installed.env, route.path, input, { cookies });
      expect(response.status, `${id}: ${await response.clone().text()}`).toBe(200);
      reached[id] = [...installed.calls.keys()].sort();
      if (installed.roomCalls.size > 0) reachedRoom.push(id);
      usersAdded[id] = (await countRows(installed, USERS_TABLE)) - before;
    }

    const reaching = (operation: string) => Object.keys(reached).filter((id) => reached[id]!.includes(operation));
    expect(reaching("createFirstAdministrator")).toEqual(["setup"]);
    expect(reaching("acceptInvitation")).toEqual(["acceptInvite"]);
    expect(reaching("createInvitation")).toEqual(["invite"]);
    // Story 1.7, spec 1: each project route reaches its own operation only.
    expect(reaching("createProject")).toEqual(["projectCreate"]);
    expect(reaching("listProjects")).toEqual(["projects"]);
    expect(reaching("projectRecord")).toEqual(["project", "projectNews", "projectChange"]);
    expect(reaching("recordProjectActivity")).toEqual(["projectChange"]);
    // Story 2.1: the routes that reach a project's own store, each shown refused in project-room.test.ts.
    expect(reachedRoom.sort()).toEqual(Object.keys(PROJECT_STORE_ROUTES).sort());
    // Story 1.12, spec 1: the read of every project reaches its own operation only.
    expect(reaching("listAllProjects")).toEqual(["allProjects"]);
    // Story 1.8, spec 3: each membership route reaches its own operation only (the role change's and
    // the removal's preparing add runs before the calls are counted).
    expect(reaching("projectMembers")).toEqual(["projectMembers"]);
    expect(reaching("addProjectMember")).toEqual(["projectMemberAdd"]);
    expect(reaching("changeProjectMemberRole")).toEqual(["projectMemberRole"]);
    expect(reaching("removeProjectMember")).toEqual(["projectMemberRemove"]);
    // Story 1.9, spec 1: each account administration route reaches its own operation only.
    expect(reaching("listAccounts")).toEqual(["accounts"]);
    expect(reaching("changeAccountRole")).toEqual(["accountRole"]);
    expect(reaching("deactivateAccount")).toEqual(["accountDeactivate"]);
    expect(reaching("reactivateAccount")).toEqual(["accountReactivate"]);
    // Story 1.10, spec 1: the detail read reaches its own operation only.
    expect(reaching("accountDetail")).toEqual(["accountDetail"]);
    // Story 1.10, spec 2: each change reaches its own operation only.
    expect(reaching("renameAccount")).toEqual(["accountRename"]);
    expect(reaching("changeAccountEmail")).toEqual(["accountEmail"]);
    expect(reaching("signAccountOut")).toEqual(["accountSignOut"]);
    // Story 1.11, spec 1: issuing and each cancel reach their own operation only (the cancels'
    // preparing issue and read run before the calls are counted).
    expect(reaching("issueResetLink")).toEqual(["accountResetLink"]);
    expect(reaching("cancelResetLink")).toEqual(["accountResetLinkCancel"]);
    expect(reaching("cancelInvitation")).toEqual(["invitationCancel"]);
    // Story 1.11, spec 2: the read reaches only the link's read; the use reads it and then uses it.
    expect(reaching("resetLinkInfo")).toEqual(["resetLinkRead", "resetLinkUse"]);
    expect(reaching("useResetLink")).toEqual(["resetLinkUse"]);
    // Story 1.13, spec 3: the read and the use each count an attempt and read the code's account;
    // only the use uses the code.
    expect(reaching("adminRecoveryAttempt")).toEqual(["adminRecoveryRead", "adminRecoveryUse"]);
    expect(reaching("adminRecoveryInfo")).toEqual(["adminRecoveryRead", "adminRecoveryUse"]);
    expect(reaching("adminRecoveryUse")).toEqual(["adminRecoveryUse"]);
    // Story 1.11, spec 3: the two-step reset and the requirement reach their own operation only.
    expect(reaching("resetAccountTwoStep")).toEqual(["accountTwoStepReset"]);
    expect(reaching("requireAccountTwoStep")).toEqual(["accountTwoStepRequire"]);
    // Story 1.14, spec 1: the activity log's read reaches its own operation only.
    expect(reaching("activityRead")).toEqual(["activity"]);
    // Story 1.17, spec 5: "Forgot password" reaches its own operation only.
    expect(reaching("askPasswordReset")).toEqual(["passwordForgot"]);
    // Story 1.17, spec 6: "Email it" reaches its own operation only.
    expect(reaching("emailInvitation")).toEqual(["invitationEmail"]);
    // Story 1.19, build 3: each access token route reaches its own operation only.
    expect(reaching("accessTokens")).toEqual(["accessTokens"]);
    expect(reaching("createAccessToken")).toEqual(["accessTokenCreate"]);
    expect(reaching("revokeAccessToken")).toEqual(["accessTokenRevoke"]);
    expect(reaching("revokeAccountToken")).toEqual(["accountTokenRevoke"]);
    expect(Object.keys(usersAdded).filter((id) => usersAdded[id] !== 0).sort()).toEqual(["acceptInvite", "setup"]);
    expect(Object.keys(reached).sort()).toEqual(Object.keys(ROUTES).sort());
  });
});

describe("the logs (criterion 7, building block)", { timeout: 120_000 }, () => {
  it("hold no secret, password or hash over invite, read, refused accepts and accept", async () => {
    const lines: string[] = [];
    const methods = ["log", "info", "warn", "error", "debug"] as const;
    const saved = methods.map((method) => console[method]);
    for (const method of methods) {
      console[method] = (...args: unknown[]) => {
        lines.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg) ?? String(arg))).join(" "));
      };
    }
    let secret = "";
    let acceptedCookies: string[] = [];
    let admin: Admin;
    try {
      admin = await signedInAdmin("logs");
      secret = await invited(admin);
      expect((await readInvitation(admin.installed.env, secret)).status).toBe(200);
      expect((await accept(admin.installed.env, { secret }, { origin: "https://evil.example.test" })).status).toBe(403);
      expect((await accept(admin.installed.env, { secret, password: INVITEE.toUpperCase() })).status).toBe(400);
      const accepted = await accept(admin.installed.env, { secret }, { cookies: admin.cookies });
      expect(accepted.status).toBe(200);
      acceptedCookies = setCookiesOf(accepted).map((cookie) => cookie.value);
      expect(acceptedCookies).toHaveLength(2);
      expect((await accept(admin.installed.env, { secret })).status).toBe(410);
      expect((await signOut(admin.installed.env, { cookies: admin.cookies })).status).toBe(200);
    } finally {
      methods.forEach((method, index) => (console[method] = saved[index]!));
    }
    const user = (await userRow(admin.installed, INVITEE))!;
    const forbidden = [secret, await sha256Hex(secret), NEW_PASSWORD, INVITEE.toUpperCase(), ADMIN_PASSWORD, user.password_hash, user.password_salt,
      // The session token and marker the accept reply set, and the administrator's cookie values.
      ...acceptedCookies, ...Object.values(admin.cookies)];
    for (const value of forbidden) {
      expect(value.length).toBeGreaterThan(0);
      for (const line of lines) expect(line).not.toContain(value);
    }
  });
});

describe("the invitation page", () => {
  const html = '<!doctype html><div id="root"></div>';
  const stubs: [string, (path: string) => Response][] = [
    // Cloudflare's assets service with single-page-application handling answers index.html directly.
    ["an SPA-style ASSETS service", () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } })],
    // A disk service answers 404 for /invite, then index.html, as application/octet-stream.
    [
      "a disk-style ASSETS service",
      (path) =>
        path === "/index.html"
          ? new Response(html, { status: 200, headers: { "content-type": "application/octet-stream" } })
          : new Response("missing", { status: 404 }),
    ],
  ];

  for (const [what, answer] of stubs) {
    it(`is served with Referrer-Policy: no-referrer at /invite and /invite/ from ${what}, and / is not (D-2)`, async () => {
      const fakeEnv = {
        ...env,
        ASSETS: { fetch: async (input: Request | string) => answer(new URL(typeof input === "string" ? input : input.url).pathname) },
      } as unknown as Env;
      for (const path of ["/invite", "/invite/"]) {
        const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
        expect(response.status, path).toBe(200);
        expect(response.headers.get("content-type"), path).toMatch(/^text\/html/);
        expect(await response.text(), path).toContain('<div id="root">');
        expect(response.headers.get("referrer-policy"), path).toBe("no-referrer");
      }
      for (const path of ["/", "/invite/other", "/inviter"]) {
        const response = await handleRequest(new Request(ORIGIN + path, { headers: { accept: "text/html" } }), fakeEnv);
        await response.arrayBuffer();
        expect(response.headers.get("referrer-policy"), path).toBeNull();
      }
    });
  }

  it("applies the invitation policy to a cached page response without changing its status or ETag", async () => {
    const fakeEnv = {
      ...env,
      ASSETS: {
        fetch: async () => new Response(null, {
          status: 304,
          headers: { etag: '"invitation-page"', "referrer-policy": "same-origin" },
        }),
      },
    } as unknown as Env;
    for (const [path, policy] of [["/invite?source=email", "no-referrer"], ["/invite-preview", "same-origin"]]) {
      const response = await handleRequest(new Request(ORIGIN + path, {
        headers: { accept: "text/html", "if-none-match": '"invitation-page"' },
      }), fakeEnv);
      expect(response.status, path).toBe(304);
      expect(response.body, path).toBeNull();
      expect(response.headers.get("etag"), path).toBe('"invitation-page"');
      expect(response.headers.get("referrer-policy"), path).toBe(policy);
    }
  });

  it("keeps the header on the HTTPS redirect of a plain HTTP request on Cloudflare", async () => {
    const request = new Request("http://survey.acme.test/invite", { headers: { accept: "text/html" }, cf: { tlsVersion: "" } } as RequestInit);
    const response = await handleRequest(request, env as unknown as Env);
    expect(response.status).toBe(308);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });
});
