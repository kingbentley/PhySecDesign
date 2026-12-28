import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { USERS_READ_LIMIT } from "../shared/accounts";
import { ROUTES } from "../shared/routes";
import { INVITATIONS_TABLE } from "../server/installation/invitationStore";
import { PROJECTS_TABLE } from "../server/installation/projectStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { randomHex } from "../server/auth/session";
import {
  completeSetup,
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  get,
  insertMembership,
  installationFor,
  jarFrom,
  post,
  projectCreatedBy,
  refusalOf,
  SECOND_STEP_PATH,
  signedIn,
  signIn,
  signOut,
  TWO_STEP_TURN_OFF_PATH,
  turnedOnByRoutes,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The Users read and last sign-in (story 1.10, spec 1; D-2, D-3, D-4, D-5, D-21, D-22). The
// `accounts` read gains two-step, last sign-in and project counts per account, the live invitations,
// the count of active administrators and a truncation flag per list, each list capped at
// USERS_READ_LIMIT in SQL order; `accountDetail` answers one account with its memberships;
// `users.last_signed_in_at` is written by `SignInStore.writeSession` and by nothing else. Supports
// criteria 2 and 8; owns deferred row A3. Every value is made up for the test, and every password
// beyond the shared test one is made at run time.

const ACCOUNTS_PATH = ROUTES.accounts.path;
// Written out, so the tests that use it fail one by one (not at load) before the route exists.
const DETAIL_PATH = "/api/v1/accounts/detail";

interface Entry {
  id: string;
  name: string;
  email: string;
  role: "administrator" | "standard";
  active: boolean;
  version: number;
  twoStep: boolean;
  lastSignedInAt: string | null;
  projectCount: number;
  /** Story 1.19 (build 4b), tested in access-tokens-administration.test.ts and, at the cap, here. */
  activeTokens: number;
}

interface Invitation {
  /** Story 1.11 (D-10): the public link id. */
  linkId: string;
  email: string;
  name: string;
  role: "administrator" | "standard";
  expiresAt: string;
  invitedBy: string;
  projectCount: number;
}

interface UsersRead {
  accounts: Entry[];
  invitations: Invitation[];
  /** Story 1.11 (D-11): the unused reset links, tested in reset-links.test.ts. */
  resetLinks: unknown[];
  activeAdministrators: number;
  /** Story 1.16 (spec 1, D-3): the installation's setting, tested in two-step-everyone.test.ts. */
  requireTwoStepForEveryone: boolean;
  accountsTruncated: boolean;
  invitationsTruncated: boolean;
  resetLinksTruncated: boolean;
}

interface Detail extends Entry {
  projects: { id: string; name: string; role: "editor" | "viewer" }[];
}

// Story 1.16 (spec 1, D-3): `twoStepRequiredEffective` joins the entry. Story 1.19 (build 4b): `activeTokens`.
const ENTRY_KEYS = ["active", "activeTokens", "email", "id", "lastSignedInAt", "name", "projectCount", "role", "twoStep", "twoStepRequired", "twoStepRequiredEffective", "version"];

/** The status and refusal code (and field) of a reply, or its status and body when it answered. */
async function answer(response: Response): Promise<{ status: number; code?: string; field?: string; body?: unknown }> {
  if (response.status === 200) return { status: 200, body: await response.json() };
  const refusal = await refusalOf(response, []);
  return refusal.field === undefined ? { status: response.status, code: refusal.code } : { status: response.status, code: refusal.code, field: refusal.field };
}

function accounts(who: GateBrowser, cookies = who.cookies) {
  return get(who.installed.env, ACCOUNTS_PATH, { cookies });
}

async function usersRead(who: GateBrowser): Promise<UsersRead> {
  const read = await answer(await accounts(who));
  expect(read.status, JSON.stringify(read)).toBe(200);
  return read.body as UsersRead;
}

function detail(who: GateBrowser, userId: string, cookies = who.cookies) {
  return get(who.installed.env, `${DETAIL_PATH}?userId=${encodeURIComponent(userId)}`, { cookies });
}

async function entryOf(who: GateBrowser, id: string): Promise<Entry | undefined> {
  return (await usersRead(who)).accounts.find((entry) => entry.id === id);
}

/** The stored last sign-in and version of one account. */
function storedOf(installed: Installed, id: string) {
  return runInDurableObject(
    installed.stub,
    (_instance, state) =>
      state.storage.sql
        .exec<{ last_signed_in_at: number | null; version: number }>(`SELECT last_signed_in_at, version FROM ${USERS_TABLE} WHERE id = ?`, id)
        .toArray()[0] ?? null,
  );
}

/** The latest sign-in time among the account's stored sessions. */
function newestSessionOf(installed: Installed, id: string) {
  return runInDurableObject(
    installed.stub,
    (_instance, state) => state.storage.sql.exec<{ at: number | null }>(`SELECT MAX(signed_in_at) AS at FROM sessions WHERE user_id = ?`, id).one().at,
  );
}

function idOfEmail(installed: Installed, email: string) {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<{ id: string }>(`SELECT id FROM ${USERS_TABLE} WHERE email = ?`, email).one().id);
}

/** Lets the clock move on, so a later write's time differs from an earlier one's. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A password made at run time, never written to a file. */
const runtimePassword = () => `${crypto.randomUUID()}-${crypto.randomUUID()}`;

function invite(who: GateBrowser, email: string, role: "administrator" | "standard" = "standard", name = "Invited Person") {
  return post(who.installed.env, ROUTES.invite.path, { accountId: who.accountId, email, name, role }, { cookies: who.cookies });
}

/** Invites through the route and answers the secret from the link. */
async function invitedSecret(who: GateBrowser, email: string): Promise<string> {
  const response = await invite(who, email);
  expect(response.status, await response.clone().text()).toBe(200);
  const { link } = (await response.json()) as { link: string };
  return link.slice(link.indexOf("#") + 1);
}

/** A row in the users table that never signs in: its password columns hold no hash of anything. */
function seedRows(installed: Installed, rows: { id: string; email: string; name: string; role?: "administrator" | "standard"; active?: 0 | 1 }[]) {
  return runInDurableObject(installed.stub, (_instance, state) => {
    for (const row of rows) {
      state.storage.sql.exec(
        `INSERT INTO ${USERS_TABLE} (id, email, name, role, active, password_algorithm, password_n, password_r, password_p,
           password_key_length, password_salt, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?, 'none', 1, 1, 1, 32, 'none', 'none', ?)`,
        row.id,
        row.email,
        row.name,
        row.role ?? "standard",
        row.active ?? 1,
        new Date().toISOString(),
      );
    }
  });
}

describe("last sign-in (story 1.10, D-3)", { timeout: 300_000 }, () => {
  it("is null for the administrator set-up made, read before their first sign-in, and then that sign-in's time; set-up starts no session", async () => {
    const installed = installationFor("users-read:fresh");
    await completeSetup(installed, { email: "first@acme.test", password: GATE_PASSWORD, name: "First Admin" });
    const firstId = await idOfEmail(installed, "first@acme.test");
    expect(await storedOf(installed, firstId)).toEqual({ last_signed_in_at: null, version: 1 });
    expect(await newestSessionOf(installed, firstId)).toBeNull();

    // A second administrator reads the first one before the first signs in.
    const second = await gateAccountOn(installed, { email: "second@acme.test", name: "Second Admin", role: "administrator" });
    expect(await entryOf(second, firstId)).toEqual({
      id: firstId,
      name: "First Admin",
      email: "first@acme.test",
      role: "administrator",
      active: true,
      version: 1,
      twoStep: false,
      twoStepRequired: false,
      twoStepRequiredEffective: false,
      lastSignedInAt: null,
      projectCount: 0,
      activeTokens: 0,
    });

    const before = Date.now();
    await signedIn(installed.env, "first@acme.test", GATE_PASSWORD);
    const after = Date.now();
    const stored = await storedOf(installed, firstId);
    expect(stored!.last_signed_in_at).not.toBeNull();
    expect(stored!.last_signed_in_at!).toBeGreaterThanOrEqual(before);
    expect(stored!.last_signed_in_at!).toBeLessThanOrEqual(after);
    expect(stored!.last_signed_in_at).toBe(await newestSessionOf(installed, firstId));
    expect(stored!.version).toBe(1);
    expect((await entryOf(second, firstId))!.lastSignedInAt).toBe(new Date(stored!.last_signed_in_at!).toISOString());
  });

  it("is the completion time of a standard user's sign-in without two-step, and with it; the password step alone writes nothing; no sign-in raises the version", async () => {
    const admin = await gateAdministrator("users-read:sign-in");
    const before = Date.now();
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const first = (await storedOf(admin.installed, sam.accountId))!;
    expect(first.last_signed_in_at!).toBeGreaterThanOrEqual(before);
    expect(first.last_signed_in_at).toBe(await newestSessionOf(admin.installed, sam.accountId));
    expect(first.version).toBe(1);
    expect((await entryOf(admin, sam.accountId))!.lastSignedInAt).toBe(new Date(first.last_signed_in_at!).toISOString());

    // A refused sign-in (a wrong password) writes nothing.
    await tick();
    const refused = await signIn(admin.installed.env, "sam@acme.test", runtimePassword());
    expect(refused.status).not.toBe(200);
    expect(await storedOf(admin.installed, sam.accountId)).toEqual({ last_signed_in_at: first.last_signed_in_at, version: 1 });

    const on = await turnedOnByRoutes(admin.installed.env, sam.cookies, GATE_PASSWORD);
    await tick();
    const pending = await signIn(admin.installed.env, "sam@acme.test", GATE_PASSWORD);
    expect(await pending.clone().json()).toEqual({ secondStep: true });
    // The password step alone starts no session and writes nothing.
    expect(await storedOf(admin.installed, sam.accountId)).toEqual({ last_signed_in_at: first.last_signed_in_at, version: 1 });

    await tick();
    const stepStart = Date.now();
    const stepped = await post(admin.installed.env, SECOND_STEP_PATH, { method: "code", code: await on.codes.next() }, { cookies: jarFrom(pending) });
    expect(stepped.status, await stepped.clone().text()).toBe(200);
    const stepEnd = Date.now();
    const second = (await storedOf(admin.installed, sam.accountId))!;
    expect(second.last_signed_in_at!).toBeGreaterThanOrEqual(stepStart);
    expect(second.last_signed_in_at!).toBeLessThanOrEqual(stepEnd);
    expect(second.last_signed_in_at).toBe(await newestSessionOf(admin.installed, sam.accountId));
    expect(second.version).toBe(1);
    expect(await entryOf(admin, sam.accountId)).toMatchObject({ lastSignedInAt: new Date(second.last_signed_in_at!).toISOString(), version: 1, twoStep: true });
  });

  it("is the acceptance time for the account an accepted invitation makes", async () => {
    const admin = await gateAdministrator("users-read:accept");
    const secret = await invitedSecret(admin, "nina@acme.test");
    const before = Date.now();
    const accepted = await post(admin.installed.env, ROUTES.acceptInvite.path, { secret, name: "Nina New", password: runtimePassword() });
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    const after = Date.now();
    const ninaId = await idOfEmail(admin.installed, "nina@acme.test");
    const stored = (await storedOf(admin.installed, ninaId))!;
    expect(stored.last_signed_in_at!).toBeGreaterThanOrEqual(before);
    expect(stored.last_signed_in_at!).toBeLessThanOrEqual(after);
    expect(stored.last_signed_in_at).toBe(await newestSessionOf(admin.installed, ninaId));
    expect(stored.version).toBe(1);
    expect(await entryOf(admin, ninaId)).toEqual({
      id: ninaId,
      name: "Nina New",
      email: "nina@acme.test",
      role: "standard",
      active: true,
      version: 1,
      twoStep: false,
      twoStepRequired: false,
      twoStepRequiredEffective: false,
      lastSignedInAt: new Date(stored.last_signed_in_at!).toISOString(),
      projectCount: 0,
      activeTokens: 0,
    });
  });

  it("is left by sign out everywhere else and by a password change, which rotate the session; a later sign-in writes it again, the version unchanged", async () => {
    const admin = await gateAdministrator("users-read:rotation");
    const rosa = await gateAccountOn(admin.installed, { email: "rosa@acme.test", name: "Rosa Rotate" });
    // A second browser, which sign out everywhere else ends.
    await signedIn(admin.installed.env, "rosa@acme.test", GATE_PASSWORD);
    const signedInAt = (await storedOf(admin.installed, rosa.accountId))!.last_signed_in_at;
    expect(signedInAt).not.toBeNull();

    await tick();
    const others = await post(admin.installed.env, ROUTES.signOutOthers.path, { accountId: rosa.accountId }, { cookies: rosa.cookies });
    expect(others.status, await others.clone().text()).toBe(200);
    const rotated = jarFrom(others, rosa.cookies);
    expect(((await others.json()) as { sessionsEnded: number }).sessionsEnded).toBe(1);
    expect(await storedOf(admin.installed, rosa.accountId)).toEqual({ last_signed_in_at: signedInAt, version: 1 });

    await tick();
    const newPassword = runtimePassword();
    const changed = await post(
      admin.installed.env,
      ROUTES.accountPassword.path,
      { accountId: rosa.accountId, currentPassword: GATE_PASSWORD, newPassword },
      { cookies: rotated },
    );
    expect(changed.status, await changed.clone().text()).toBe(200);
    expect(await storedOf(admin.installed, rosa.accountId)).toEqual({ last_signed_in_at: signedInAt, version: 1 });

    await tick();
    const before = Date.now();
    await signedIn(admin.installed.env, "rosa@acme.test", newPassword);
    const again = (await storedOf(admin.installed, rosa.accountId))!;
    expect(again.last_signed_in_at!).toBeGreaterThanOrEqual(before);
    expect(again.version).toBe(1);
  });

  it("is written only by writeSession: the source sweep finds the column written in signInStore.ts's writeSession and nowhere else", () => {
    const sources = import.meta.glob<string>(["../server/**/*.ts"], { query: "?raw", import: "default", eager: true });
    // A write is an assignment in SQL (`last_signed_in_at = ?`, not a TypeScript `===`) or an insert naming the column.
    const assignment = /last_signed_in_at\s*=(?!=)/g;
    const insert = /INSERT[^`]*last_signed_in_at/;
    const writers = Object.entries(sources)
      .filter(([, text]) => (text.match(assignment) ?? []).length > 0 || insert.test(text))
      .map(([path]) => path);
    expect(writers).toEqual(["../server/installation/signInStore.ts"]);
    const text = sources["../server/installation/signInStore.ts"]!.replace(/\r\n/g, "\n");
    const start = text.indexOf("  writeSession(");
    const end = text.indexOf("\n  }\n", start);
    expect(start).toBeGreaterThan(-1);
    expect(text.slice(start, end)).toMatch(/UPDATE \$\{USERS_TABLE\} SET last_signed_in_at = \? WHERE id = \?/);
    expect(text.match(assignment)).toHaveLength(1);
  });
});

// Why the page may say "Never" for a date that is not there: every new session writes it (the tests above;
// the two here hold the rest).
describe("an account with no last sign-in has never signed in (story 1.10, row 4)", { timeout: 300_000 }, () => {
  it("has no way to a session but writeSession, which writes the date, and rotateSession, which moves a session that exists", () => {
    const sources = import.meta.glob<string>(["../server/**/*.ts"], { query: "?raw", import: "default", eager: true });
    const inserting = (text: string): (string | undefined)[] => {
      const source = text.replace(/\r\n/g, "\n");
      // Over the whole text, so that an insert split over lines is found.
      return [...source.matchAll(/INSERT[^`]*?INTO\s+(?:\$\{SESSIONS_TABLE\}|sessions\b)/g)].map((match) =>
        // The method it stands in: the nearest line above at a class member's indent that opens one.
        [...source.slice(0, match.index).matchAll(/^  (?:private |async )*(\w+)\(/gm)].at(-1)?.[1]);
    };
    const split = "class A {\n  other() {\n    sql.exec(`INSERT\n      INTO ${SESSIONS_TABLE} (token_hash) VALUES (?)`);\n  }\n}\n";
    expect(inserting(split)).toEqual(["other"]);
    const found = Object.entries(sources).flatMap(([path, text]) => inserting(text).map((method) => `${path}:${method}`));
    expect(found.sort()).toEqual(["../server/installation/signInStore.ts:rotateSession", "../server/installation/signInStore.ts:writeSession"]);
  });

  it("fails the Users read and a sign-in, rather than showing no date, on an accounts table from before the column", async () => {
    const admin = await gateAdministrator("users-read:no-column");
    await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const sessions = () => runInDurableObject(admin.installed.stub, (_instance, state) => state.storage.sql.exec("SELECT token_hash FROM sessions").toArray().length);
    const before = await sessions();
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`ALTER TABLE ${USERS_TABLE} DROP COLUMN last_signed_in_at`));
    expect(await answer(await accounts(admin))).toEqual({ status: 500, code: "internal_error" });
    expect((await signIn(admin.installed.env, "sam@acme.test", GATE_PASSWORD)).status).toBe(500);
    expect(await sessions()).toBe(before);
  });
});

describe("the Users read (story 1.10, D-2, D-5)", { timeout: 300_000 }, () => {
  it("answers each account with exactly its entry fields, the live invitations, the active administrators and both flags, and nothing else", async () => {
    const admin = await gateAdministrator("users-read:shape");
    const ada = await gateAccountOn(admin.installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    const dee = await gateAccountOn(admin.installed, { email: "dee@acme.test", name: "Dee Deactivated", role: "administrator" });
    const deactivated = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: dee.accountId, version: 1 }, { cookies: admin.cookies });
    expect(deactivated.status, await deactivated.clone().text()).toBe(200);

    const read = await usersRead(admin);
    // Story 1.11 (D-11) adds the reset links and their flag; story 1.16 (spec 1, D-3) the setting.
    expect(Object.keys(read).sort()).toEqual([
      "accounts",
      "accountsTruncated",
      "activeAdministrators",
      "invitations",
      "invitationsTruncated",
      "requireTwoStepForEveryone",
      "resetLinks",
      "resetLinksTruncated",
    ]);
    expect(read.requireTwoStepForEveryone).toBe(false);
    for (const entry of read.accounts) expect(Object.keys(entry).sort()).toEqual(ENTRY_KEYS);
    expect(read.accounts.map((entry) => entry.name)).toEqual(["Ada Admin", "Dana Admin", "Dee Deactivated"]);
    expect(read.accounts.find((entry) => entry.id === dee.accountId)).toMatchObject({ active: false, role: "administrator", version: 2 });
    // Dana and Ada; Dee is deactivated (D-19's count).
    expect(read.activeAdministrators).toBe(2);
    expect(read.invitations).toEqual([]);
    expect(read.accountsTruncated).toBe(false);
    expect(read.invitationsTruncated).toBe(false);
    expect(read.resetLinks).toEqual([]);
    expect(read.resetLinksTruncated).toBe(false);
    expect(read.accounts.find((entry) => entry.id === ada.accountId)).toMatchObject({ role: "administrator", active: true, version: 1, twoStep: false, projectCount: 0 });
  });

  it("answers twoStep true once two-step verification is turned on, and false once it is turned off", async () => {
    const admin = await gateAdministrator("users-read:two-step");
    const tara = await gateAccountOn(admin.installed, { email: "tara@acme.test", name: "Tara Two" });
    expect((await entryOf(admin, tara.accountId))!.twoStep).toBe(false);
    await turnedOnByRoutes(admin.installed.env, tara.cookies, GATE_PASSWORD);
    expect((await entryOf(admin, tara.accountId))!.twoStep).toBe(true);
    const off = await post(admin.installed.env, TWO_STEP_TURN_OFF_PATH, { accountId: tara.accountId, password: GATE_PASSWORD }, { cookies: tara.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    expect((await entryOf(admin, tara.accountId))!.twoStep).toBe(false);
  });

  it("counts only memberships with a role: a member of two projects removed from one has projectCount 1, and the detail lists the one left with its role", async () => {
    const admin = await gateAdministrator("users-read:memberships");
    const mo = await gateAccountOn(admin.installed, { email: "mo@acme.test", name: "Mo Member" });
    const north = await projectCreatedBy(admin, "North yard");
    const south = await projectCreatedBy(admin, "South yard");
    await insertMembership(admin.installed, { projectId: north, accountId: mo.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: south, accountId: mo.accountId, role: "viewer" });
    expect((await entryOf(admin, mo.accountId))!.projectCount).toBe(2);

    // Removed: the row stays with no role (story 1.8's D-10).
    await insertMembership(admin.installed, { projectId: north, accountId: mo.accountId, role: null, version: 2 });
    const entry = (await entryOf(admin, mo.accountId))!;
    expect(entry.projectCount).toBe(1);
    // An administrator who is a member of nothing counts none (the page shows "All projects", D-5).
    expect((await entryOf(admin, admin.accountId))!.projectCount).toBe(0);

    const read = await answer(await detail(admin, mo.accountId));
    // Story 1.11 (D-19): no reset link waits for Mo. Story 1.16 (spec 1, D-3): the setting, off. Story 1.19
    // (build 4b): no access token, and agent access off.
    expect(read).toEqual({
      status: 200,
      body: { ...entry, projects: [{ id: south, name: "South yard", role: "viewer" }], resetLink: null, requireTwoStepForEveryone: false, accessTokens: [], agentAccessEnabled: false },
    });
  });

  it("counts only memberships of projects that exist: a project row deleted directly takes its membership out of projectCount, as the detail already leaves it out (story 1.12, D-17)", async () => {
    const admin = await gateAdministrator("users-read:removed-project");
    const mo = await gateAccountOn(admin.installed, { email: "mo@acme.test", name: "Mo Member" });
    const kept = await projectCreatedBy(admin, "Kept yard");
    const gone = await projectCreatedBy(admin, "Gone yard");
    await insertMembership(admin.installed, { projectId: kept, accountId: mo.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: gone, accountId: mo.accountId, role: "viewer" });
    expect((await entryOf(admin, mo.accountId))!.projectCount).toBe(2);

    // No route removes a project yet: the row is deleted directly, its membership row left behind.
    await runInDurableObject(admin.installed.stub, (_instance, state) => void state.storage.sql.exec(`DELETE FROM ${PROJECTS_TABLE} WHERE id = ?`, gone));
    const entry = (await entryOf(admin, mo.accountId))!;
    expect(entry.projectCount).toBe(1);
    const read = await answer(await detail(admin, mo.accountId));
    expect(read).toMatchObject({ status: 200, body: { projectCount: 1, projects: [{ id: kept, name: "Kept yard", role: "editor" }] } });
  });

  it("lists only live invitations, by email, each with the name stored when it was sent as invitedBy and no secret or hash; expired, cancelled and used ones are left out", async () => {
    const admin = await gateAdministrator("users-read:invitations");
    const ivy = await gateAccountOn(admin.installed, { email: "ivy@acme.test", name: "Ivy Inviter", role: "administrator" });
    const carl = await gateAccountOn(admin.installed, { email: "carl@acme.test", name: "Carl Cancelled", role: "administrator" });

    const liveB = await invitedSecret(ivy, "b-live@acme.test");
    expect((await invite(admin, "a-live@acme.test", "administrator", "Alma Live")).status).toBe(200);
    const expired = await invitedSecret(admin, "expired@acme.test");
    const cancelled = await invitedSecret(carl, "cancelled@acme.test");
    const used = await invitedSecret(admin, "used@acme.test");

    // Ivy renames herself after sending: the invitation keeps the name stored when it was sent (story 1.8's D-8).
    const renamed = await post(admin.installed.env, ROUTES.accountName.path, { accountId: ivy.accountId, name: "Ivy Renamed" }, { cookies: ivy.cookies });
    expect(renamed.status).toBe(200);
    // Cancelled: its sender deactivated (story 1.9's D-8).
    const off = await post(admin.installed.env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: carl.accountId, version: 1 }, { cookies: admin.cookies });
    expect(off.status, await off.clone().text()).toBe(200);
    // Used: accepted.
    const accepted = await post(admin.installed.env, ROUTES.acceptInvite.path, { secret: used, name: "Uma Used", password: runtimePassword() });
    expect(accepted.status, await accepted.clone().text()).toBe(200);
    // Expired: its expiry moved into the past, after the accept (which prunes expired rows).
    await runInDurableObject(admin.installed.stub, (_instance, state) => {
      state.storage.sql.exec(`UPDATE ${INVITATIONS_TABLE} SET expires_at = ? WHERE email = ?`, Date.now() - 1, "expired@acme.test");
    });

    const stored = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      state.storage.sql
        .exec<{ email: string; secret_hash: string; expires_at: number; link_id: string }>(`SELECT email, secret_hash, expires_at, link_id FROM ${INVITATIONS_TABLE} ORDER BY email`)
        .toArray(),
    );
    // Expired and cancelled rows are still stored; the read leaves them out.
    expect(stored.map((row) => row.email)).toEqual(["a-live@acme.test", "b-live@acme.test", "cancelled@acme.test", "expired@acme.test"]);
    const expiryOf = (email: string) => new Date(stored.find((row) => row.email === email)!.expires_at).toISOString();
    const linkIdOf = (email: string) => stored.find((row) => row.email === email)!.link_id;

    const response = await accounts(admin);
    const text = await response.clone().text();
    for (const row of stored) expect(text).not.toContain(row.secret_hash);
    for (const secret of [liveB, expired, cancelled, used]) expect(text).not.toContain(secret);
    const read = (await answer(response)).body as UsersRead;
    expect(read.invitations).toEqual([
      // Story 1.11 (D-10): each with its link id. Story 1.16 (spec 1, D-3, D-13): the setting, off.
      {
        linkId: linkIdOf("a-live@acme.test"),
        email: "a-live@acme.test",
        name: "Alma Live",
        role: "administrator",
        expiresAt: expiryOf("a-live@acme.test"),
        invitedBy: "Dana Admin",
        projectCount: 0,
        twoStepRequiredEffective: false,
      },
      {
        linkId: linkIdOf("b-live@acme.test"),
        email: "b-live@acme.test",
        name: "Invited Person",
        role: "standard",
        expiresAt: expiryOf("b-live@acme.test"),
        invitedBy: "Ivy Inviter",
        projectCount: 0,
        twoStepRequiredEffective: false,
      },
    ]);
    expect(read.invitationsTruncated).toBe(false);
  });
});

describe("the caps (story 1.10, D-4; deferred row A3)", { timeout: 600_000 }, () => {
  it("keeps the first 2,000 accounts by name and email with each one's full projectCount and says when more exist; activeAdministrators counts an administrator the cap cuts off and not a deactivated one", async () => {
    expect(USERS_READ_LIMIT).toBe(2000);
    const admin = await gateAdministrator("users-read:cap-accounts");
    const { installed } = admin;
    const number = (n: number) => String(n).padStart(4, "0");
    // With Dana, 2,000 accounts: "Dana Admin", then "Person 0001" to "Person 1999".
    const people = Array.from({ length: USERS_READ_LIMIT - 1 }, (_, index) => ({
      id: `person-${number(index + 1)}`,
      email: `person-${number(index + 1)}@acme.test`,
      name: `Person ${number(index + 1)}`,
      // A third administrator, deactivated.
      ...(index + 1 === 5 ? { role: "administrator" as const, active: 0 as const } : {}),
    }));
    await seedRows(installed, people);
    const yards = [await projectCreatedBy(admin, "Yard one"), await projectCreatedBy(admin, "Yard two"), await projectCreatedBy(admin, "Yard three")];
    // Memberships near the cut: 1998 one, 1999 (the last kept) three, the 2,001st two.
    await insertMembership(installed, { projectId: yards[0]!, accountId: "person-1998", role: "viewer" });
    for (const yard of yards) await insertMembership(installed, { projectId: yard, accountId: "person-1999", role: "editor" });
    // A removed membership counts nothing.
    await insertMembership(installed, { projectId: yards[1]!, accountId: "person-1998", role: null, version: 2 });

    const full = await usersRead(admin);
    expect(full.accounts).toHaveLength(USERS_READ_LIMIT);
    expect(full.accountsTruncated).toBe(false);
    expect(full.activeAdministrators).toBe(1);

    // The 2,001st by name and email: an active administrator holding two memberships.
    await seedRows(installed, [{ id: "person-2000", email: "person-2000@acme.test", name: "Person 2000", role: "administrator" }]);
    await insertMembership(installed, { projectId: yards[0]!, accountId: "person-2000", role: "editor" });
    await insertMembership(installed, { projectId: yards[2]!, accountId: "person-2000", role: "viewer" });

    const cut = await usersRead(admin);
    expect(cut.accountsTruncated).toBe(true);
    expect(cut.accounts).toHaveLength(USERS_READ_LIMIT);
    expect(new Set(cut.accounts.map((entry) => entry.id)).size).toBe(USERS_READ_LIMIT);
    expect(cut.accounts[0]!.name).toBe("Dana Admin");
    expect(cut.accounts.map((entry) => entry.name).slice(1)).toEqual(people.map((person) => person.name));
    expect(cut.accounts.find((entry) => entry.id === "person-2000")).toBeUndefined();
    expect(cut.accounts.at(-1)).toMatchObject({ id: "person-1999", projectCount: 3 });
    expect(cut.accounts.find((entry) => entry.id === "person-1998")).toMatchObject({ projectCount: 1 });
    // Dana and Person 2000, cut off; Person 0005 is deactivated.
    expect(cut.activeAdministrators).toBe(2);
    expect(cut.invitationsTruncated).toBe(false);

    // A detail opens beyond the cap.
    const beyond = await answer(await detail(admin, "person-2000"));
    expect(beyond.status).toBe(200);
    expect(beyond.body).toMatchObject({ id: "person-2000", name: "Person 2000", role: "administrator", active: true, projectCount: 2, twoStep: false, lastSignedInAt: null });
    expect((beyond.body as Detail).projects.map((project) => [project.name, project.role])).toEqual([
      ["Yard one", "editor"],
      ["Yard three", "viewer"],
    ]);
  });

  it("counts every kept account's active access tokens, the last one's too, and cuts accounts, never tokens (story 1.19, build 4b)", async () => {
    const admin = await gateAdministrator("users-read:cap-tokens");
    const { installed } = admin;
    const idOf = (n: number) => `person-${String(n).padStart(4, "0")}`;
    // With Dana, 2,001 accounts: person-1999 is the last kept, person-2000 cut off.
    await seedRows(installed, Array.from({ length: USERS_READ_LIMIT }, (_, index) => ({ id: idOf(index + 1), email: `${idOf(index + 1)}@acme.test`, name: `Person ${idOf(index + 1)}` })));
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    await runInDurableObject(installed.stub, (_instance, state) => {
      const insert = (accountId: string, expiresAt: number, endedAt: number | null = null) =>
        state.storage.sql.exec(
          `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at, ended_at, ended_reason)
           VALUES (?, ?, ?, 'Sweep', 'read', 'all', ?, ?, ?, ?)`,
          crypto.randomUUID(),
          endedAt === null ? randomHex(32) : null,
          accountId,
          now - 2 * day,
          expiresAt,
          endedAt,
          endedAt === null ? null : "owner",
        );
      // Ten each for 201 people: more tokens than the cap has places.
      for (let person = 1; person <= 201; person += 1) for (let token = 0; token < 10; token += 1) insert(idOf(person), now + day);
      for (let token = 0; token < 3; token += 1) insert(idOf(1999), now + day);
      insert(idOf(1999), now - day);
      insert(idOf(1999), now + day, now - day);
      insert(idOf(2000), now + day);
      insert(idOf(2000), now + day);
    });
    const read = await usersRead(admin);
    expect([read.accounts.length, read.accountsTruncated]).toEqual([USERS_READ_LIMIT, true]);
    expect(read.accounts.at(-1)).toMatchObject({ id: idOf(1999), activeTokens: 3 });
    const counts = new Map(read.accounts.map((entry) => [entry.id, entry.activeTokens]));
    expect(counts.has(idOf(2000))).toBe(false);
    expect([idOf(1), idOf(201), idOf(202), admin.accountId].map((id) => counts.get(id))).toEqual([10, 10, 0, 0]);
    // The detail opens beyond the cap.
    const beyond = await answer(await detail(admin, idOf(2000)));
    expect(beyond).toMatchObject({ status: 200, body: { activeTokens: 2 } });
  });

  it("keeps the first 2,000 live invitations by email and says when more exist; expired and cancelled ones take no place in the list", async () => {
    const admin = await gateAdministrator("users-read:cap-invitations");
    const { installed } = admin;
    const number = (n: number) => String(n).padStart(4, "0");
    const insert = (rows: { email: string; expiresAt: number; cancelledAt?: number }[]) =>
      runInDurableObject(installed.stub, (_instance, state) => {
        for (const row of rows) {
          const hash = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
          state.storage.sql.exec(
            `INSERT INTO ${INVITATIONS_TABLE} (secret_hash, link_id, email, name, role, inviter_id, inviter_name, inviter_via, issued_at, expires_at, cancelled_at)
               VALUES (?, ?, ?, 'Invited Person', 'standard', ?, 'Dana Admin', NULL, ?, ?, ?)`,
            hash,
            // Story 1.11 (D-10): every invitation row has a unique link id.
            hash.slice(0, 22),
            row.email,
            admin.accountId,
            Date.now(),
            row.expiresAt,
            row.cancelledAt ?? null,
          );
        }
      });
    const later = Date.now() + 24 * 60 * 60 * 1000;
    // Sorting before every live one: an expired and a cancelled invitation.
    await insert([
      { email: "a-expired@acme.test", expiresAt: Date.now() - 1 },
      { email: "a-cancelled@acme.test", expiresAt: later, cancelledAt: Date.now() },
    ]);
    await insert(Array.from({ length: USERS_READ_LIMIT }, (_, index) => ({ email: `invitee-${number(index + 1)}@acme.test`, expiresAt: later })));

    const full = await usersRead(admin);
    expect(full.invitations).toHaveLength(USERS_READ_LIMIT);
    expect(full.invitationsTruncated).toBe(false);
    expect(full.invitations[0]!.email).toBe("invitee-0001@acme.test");

    await insert([{ email: "invitee-2001@acme.test", expiresAt: later }]);
    const cut = await usersRead(admin);
    expect(cut.invitationsTruncated).toBe(true);
    expect(cut.invitations).toHaveLength(USERS_READ_LIMIT);
    expect(cut.invitations.map((invitation) => invitation.email)).toEqual(Array.from({ length: USERS_READ_LIMIT }, (_, index) => `invitee-${number(index + 1)}@acme.test`));
    expect(cut.accountsTruncated).toBe(false);
  });
});

describe("the detail read (story 1.10, D-2)", { timeout: 300_000 }, () => {
  it("answers one account's entry with its projects sorted by name with story 1.7's collator, each with its role", async () => {
    const admin = await gateAdministrator("users-read:detail");
    const pia = await gateAccountOn(admin.installed, { email: "pia@acme.test", name: "Pia Projects" });
    const made: Record<string, string> = {};
    for (const name of ["beta yard", "Eve store", "Alpha site", "Émile depot"]) made[name] = await projectCreatedBy(admin, name);
    await insertMembership(admin.installed, { projectId: made["beta yard"]!, accountId: pia.accountId, role: "viewer" });
    await insertMembership(admin.installed, { projectId: made["Eve store"]!, accountId: pia.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: made["Alpha site"]!, accountId: pia.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: made["Émile depot"]!, accountId: pia.accountId, role: "viewer" });

    const read = await answer(await detail(admin, pia.accountId));
    expect(read.status).toBe(200);
    const body = read.body as Detail;
    // Story 1.11 (D-19) adds the account's unused reset link, none here; story 1.16 (spec 1, D-3) the setting;
    // story 1.19 (build 4b) the access tokens and the agent-access setting.
    expect(Object.keys(body).sort()).toEqual([...ENTRY_KEYS, "accessTokens", "agentAccessEnabled", "projects", "requireTwoStepForEveryone", "resetLink"].sort());
    expect((body as unknown as { resetLink: unknown }).resetLink).toBeNull();
    expect(body).toMatchObject({ id: pia.accountId, name: "Pia Projects", email: "pia@acme.test", role: "standard", active: true, version: 1, twoStep: false, projectCount: 4 });
    expect(body.lastSignedInAt).toBe((await entryOf(admin, pia.accountId))!.lastSignedInAt);
    expect(body.projects).toEqual([
      { id: made["Alpha site"], name: "Alpha site", role: "editor" },
      { id: made["beta yard"], name: "beta yard", role: "viewer" },
      { id: made["Émile depot"], name: "Émile depot", role: "viewer" },
      { id: made["Eve store"], name: "Eve store", role: "editor" },
    ]);
  });

  it("refuses an unknown, well-formed account account_not_found 404 and a malformed one invalid_input naming userId", async () => {
    const admin = await gateAdministrator("users-read:detail-unknown");
    expect(await answer(await detail(admin, crypto.randomUUID()))).toEqual({ status: 404, code: "account_not_found" });
    expect(await answer(await detail(admin, ""))).toEqual({ status: 400, code: "invalid_input", field: "userId" });
    expect(await answer(await detail(admin, "x".repeat(101)))).toEqual({ status: 400, code: "invalid_input", field: "userId" });
  });

  it("is retried once after a bare reset, and the read answers", async () => {
    const admin = await gateAdministrator("users-read:detail-reset", resetOnce("accountDetail"));
    expect(await answer(await detail(admin, admin.accountId))).toMatchObject({ status: 200, body: { id: admin.accountId, projects: [] } });
    expect(admin.installed.calls.get("accountDetail")).toBe(2);
  });
});

describe("who may read (story 1.10, supporting criterion 8)", { timeout: 300_000 }, () => {
  it("refuses a standard user, an Editor of a project included, administrator_only on both reads, and a request with no session not_signed_in", async () => {
    const admin = await gateAdministrator("users-read:standard");
    const sam = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const eddie = await gateAccountOn(admin.installed, { email: "eddie@acme.test", name: "Eddie Editor" });
    await insertMembership(admin.installed, { projectId: await projectCreatedBy(admin), accountId: eddie.accountId, role: "editor" });
    for (const who of [sam, eddie]) {
      expect(await answer(await accounts(who)), `${who.name} read`).toEqual({ status: 403, code: "administrator_only" });
      expect(await answer(await detail(who, who.accountId)), `${who.name} own detail`).toEqual({ status: 403, code: "administrator_only" });
      expect(await answer(await detail(who, admin.accountId)), `${who.name} detail`).toEqual({ status: 403, code: "administrator_only" });
    }
    expect(await answer(await detail(admin, admin.accountId, {}))).toEqual({ status: 401, code: "not_signed_in" });
    const out = await signOut(admin.installed.env, { cookies: sam.cookies });
    expect(out.status).toBe(200);
    expect(await answer(await detail(admin, admin.accountId, sam.cookies))).toEqual({ status: 401, code: "not_signed_in" });
  });

  it("declares accountDetail as a GET administrator-only read with no page binding, project or use flag, and both summaries as wording.md gives them", () => {
    const route = (ROUTES as Record<string, (typeof ROUTES)[keyof typeof ROUTES]>).accountDetail;
    expect(route).toBeDefined();
    expect({ method: route!.method, path: route!.path, class: route!.class }).toEqual({ method: "GET", path: DETAIL_PATH, class: "administratorOnly" });
    for (const flag of ["bindsAccount", "projectField", "countsAsUse", "appOriginOnly", "readsSessionCookie"]) expect(Object.hasOwn(route!, flag), flag).toBe(false);
    // Story 1.11 (D-11, D-19; wording.md's amended summaries): the link ids, the reset links and the detail's reset link;
    // spec 3 adds the two-step requirement to both. Story 1.16 (whole-story review, finding 9, ruled by the
    // product owner on 2026-12-16) adds the effective requirement, each invitation's and "required for everyone".
    // Story 1.19 (build 14; approved by the product owner on 2026-12-22) adds the access tokens to both.
    expect(route!.summary).toBe(
      "One account, for a signed-in administrator: as in the accounts read, with each project it is a member of and its role there, " +
        "the two-step requirement, whether it is required for everyone, the account's unused password reset link, and its access " +
        "tokens (name, kind, projects, dates and state, never the token itself) with whether agent access is on.",
    );
    expect(ROUTES.accounts.summary).toBe(
      "The installation's accounts, live invitations and unused password reset links, for a signed-in administrator: each " +
        "account's identifier, name, email, installation role, whether it is active, version, whether two-step verification " +
        "is on, its two-step requirement, its own and in effect, last sign-in, number of projects and number of active access tokens; each invitation's link identifier, email, name, role, expiry, inviter, " +
        "number of projects and whether two-step verification will be required; each reset link's link identifier, account, issuer, if an administrator issued it, and expiry; how many active administrators " +
        "there are; whether it is required for everyone; at most 2,000 of each list, saying when more exist.",
    );
  });

  it("declares twoStepConfirm's summary with the new cookie an owed set-up gives (story 1.16, D-19; whole-story review, finding 9)", () => {
    expect(ROUTES.twoStepConfirm.summary).toBe(
      "Turns two-step verification on with the set-up's identifier and a current code; answers 10 recovery codes once. " +
        "When two-step verification was required of the account, also ends its other sessions and gives this one a new cookie.",
    );
  });
});

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

function resetOnce(operation: string): Wrap {
  let done = false;
  return async (name, _init, send) => {
    const response = await send();
    if (name !== operation || done) return response;
    done = true;
    await response.arrayBuffer();
    throw bareReset();
  };
}
