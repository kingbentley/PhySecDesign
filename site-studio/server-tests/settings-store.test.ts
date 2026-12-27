import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { DEFAULT_INVITATION_DAYS, DEFAULT_SESSION_IDLE_MINUTES, settingsReadReply, type SettingsReadReply } from "../shared/settings";
import { IDLE_LIMIT_MS } from "../shared/signin";
import { INVITATION_TTL_MS } from "../shared/invitation";
import type { Installation } from "../server/installation/Installation";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE, SettingsStore } from "../server/installation/settingsStore";
import { gateAccountOn, gateAdministrator, get, ORIGIN, refusalOf, type GateBrowser, type Installed, type Wrap } from "./signin-helpers";

// The settings' storage and read (story 1.15, spec 1; D-1, D-2, D-10, D-16): the two new tables,
// created if absent beside `settings`, whose columns do not change; the administrator-only read
// through the router, answering set-up's name and address, every value or its default, the three
// versions and each secret only as its last 4 characters, who saved it and when; and the synchronous
// readers other stores use. No save exists yet, so the stored rows are written directly. Every name,
// address and value is made up for the test; the "ciphertext" is a placeholder, never a real key's.

const PATH = ROUTES.settings.path;

/** The `settings` table's columns as story 1.2 made them (criterion 18 support: never changed here). */
const SETTINGS_COLUMNS = ["id", "installation_name", "public_address", "set_up_at"];

async function answer(response: Response): Promise<{ status: number; code?: string; body?: SettingsReadReply }> {
  if (response.status === 200) return { status: 200, body: (await response.json()) as SettingsReadReply };
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code };
}

function readAs(who: GateBrowser, cookies = who.cookies) {
  return get(who.installed.env, PATH, { cookies });
}

async function readOk(who: GateBrowser): Promise<SettingsReadReply> {
  const reply = await answer(await readAs(who));
  expect(reply.status, JSON.stringify(reply)).toBe(200);
  expect(settingsReadReply.safeParse(reply.body).success).toBe(true);
  return reply.body!;
}

/** Every table of the object (but the platform's) with every row, as text, for "nothing written". */
function snapshot(installed: Installed): Promise<string> {
  return runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const tables = sql
      .exec<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`)
      .toArray()
      .map((row) => row.name);
    return JSON.stringify(tables.map((table) => [table, sql.exec(`SELECT * FROM ${table} ORDER BY 1`).toArray()]));
  });
}

function columnsOf(installed: Installed, table: string): Promise<string[]> {
  return runInDurableObject(installed.stub, (_instance, state) =>
    state.storage.sql
      .exec<{ name: string }>(`PRAGMA table_info(${table})`)
      .toArray()
      .map((row) => row.name),
  );
}

function exec(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(statement, ...bindings));
}

const bareReset = () => Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });

/** Fails the first call to `operation` as a bare reset would, after the object answered. */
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

describe("the tables (D-1)", { timeout: 120_000 }, () => {
  it("creates installation_settings and settings_secrets if absent, with no row", async () => {
    const admin = await gateAdministrator("settings:tables");
    expect(await columnsOf(admin.installed, INSTALLATION_SETTINGS_TABLE)).toEqual([
      "id",
      "installation_version",
      "sign_in_version",
      "maps_version",
      "session_idle_minutes",
      "invitation_days",
      "standard_users_create",
      // Story 1.16 (spec 1, D-2).
      "require_two_step",
    ]);
    expect(await columnsOf(admin.installed, SETTINGS_SECRETS_TABLE)).toEqual(["name", "ciphertext", "last4", "saved_at", "saved_by", "saved_by_name"]);
    const rows = await runInDurableObject(admin.installed.stub, (_instance, state) => [
      state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${INSTALLATION_SETTINGS_TABLE}`).one().n,
      state.storage.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM ${SETTINGS_SECRETS_TABLE}`).one().n,
    ]);
    expect(rows).toEqual([0, 0]);
  });

  it("No change of shape (criterion 18 support): the settings table's columns are the same before and after the constructor, and a second construction changes nothing", async () => {
    const admin = await gateAdministrator("settings:shape");
    expect(await columnsOf(admin.installed, SETTINGS_TABLE)).toEqual(SETTINGS_COLUMNS);
    await exec(admin.installed, `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, installation_version, sign_in_version, maps_version, session_idle_minutes, invitation_days, standard_users_create) VALUES (1, 2, 3, 4, 90, 2, 1)`);
    const before = await snapshot(admin.installed);
    await runInDurableObject(admin.installed.stub, (instance: Installation, state) => void new SettingsStore(state.storage, instance.activityLog));
    expect(await columnsOf(admin.installed, SETTINGS_TABLE)).toEqual(SETTINGS_COLUMNS);
    expect(await snapshot(admin.installed)).toBe(before);
  });
});

describe("the read (D-2, D-10)", { timeout: 120_000 }, () => {
  it("Defaults: after set-up with no settings row, answers set-up's name and address, 1,440 minutes, 7 days, creation off, versions 1 and no key, and writes nothing", async () => {
    const admin = await gateAdministrator("settings:defaults");
    const before = await snapshot(admin.installed);
    expect(await readOk(admin)).toEqual({
      installation: { version: 1, installationName: "Acme Security", publicAddress: ORIGIN },
      // Story 1.16 (spec 1, D-2): the group also answers requireTwoStep, off with no row.
      signIn: { version: 1, sessionIdleMinutes: 1440, invitationDays: 7, standardUsersCreate: false, requireTwoStep: false },
      maps: { version: 1, googleMapsKey: null },
      // Story 1.17 (spec 1, D-11, D-19): the Email group, off at version 1 with no row.
      email: { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null },
      // Story 1.19 (build 2, D-15, D-20): agent access, off with 365 days at version 1 with no row.
      agentAccess: { version: 1, enabled: false, maxDays: 365, apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: null },
      // Story 1.18 (spec 2, D-15): the host's kind, from the Cloudflare configuration.
      host: "cloudflare",
    });
    expect(await snapshot(admin.installed)).toBe(before);
    expect(admin.installed.calls.get("settingsRead")).toBe(1);
  });

  it("Readers' defaults: idleMinutes 1,440, invitationDays 7 and standardUsersCreate false with no row, equal to the constants", async () => {
    const admin = await gateAdministrator("settings:readers");
    const values = await runInDurableObject(admin.installed.stub, (instance: Installation) => [
      instance.settings.idleMinutes(),
      instance.settings.invitationDays(),
      instance.settings.standardUsersCreate(),
    ]);
    expect(values).toEqual([1440, 7, false]);
    expect(values[0]).toBe(IDLE_LIMIT_MS / 60_000);
    expect(values[1]).toBe(INVITATION_TTL_MS / 86_400_000);
    expect([DEFAULT_SESSION_IDLE_MINUTES, DEFAULT_INVITATION_DAYS]).toEqual([1440, 7]);
  });

  it("Stored row: answers the row's values and versions, and the readers answer them", async () => {
    const admin = await gateAdministrator("settings:stored");
    await exec(
      admin.installed,
      `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, installation_version, sign_in_version, maps_version, session_idle_minutes, invitation_days, standard_users_create) VALUES (1, 3, 5, 2, 90, 2, 1)`,
    );
    await exec(admin.installed, `UPDATE ${SETTINGS_TABLE} SET installation_name = 'Acme Surveys', public_address = 'http://localhost:8787' WHERE id = 1`);
    expect(await readOk(admin)).toEqual({
      installation: { version: 3, installationName: "Acme Surveys", publicAddress: "http://localhost:8787" },
      // Story 1.16 (spec 1, D-2): require_two_step takes its column default, 0.
      signIn: { version: 5, sessionIdleMinutes: 90, invitationDays: 2, standardUsersCreate: true, requireTwoStep: false },
      maps: { version: 2, googleMapsKey: null },
      email: { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null },
      // Story 1.19 (build 2, D-20): the addresses follow the stored public address.
      agentAccess: { version: 1, enabled: false, maxDays: 365, apiAddress: "http://localhost:8787/api/v1/", mcpAddress: null },
      host: "cloudflare",
    });
    const values = await runInDurableObject(admin.installed.stub, (instance: Installation) => [
      instance.settings.idleMinutes(),
      instance.settings.invitationDays(),
      instance.settings.standardUsersCreate(),
    ]);
    expect(values).toEqual([90, 2, true]);
  });

  it("Stored secret: answers only last4, savedAt and savedByName, never the ciphertext or who saved it by id", async () => {
    const admin = await gateAdministrator("settings:secret");
    const savedAt = Date.UTC(2026, 11, 10, 9, 30, 0);
    // A placeholder in the stored form's shape, generated for the test: not a real key's ciphertext.
    const ciphertext = `v1.${crypto.randomUUID()}.${crypto.randomUUID()}~`;
    await exec(
      admin.installed,
      `INSERT INTO ${SETTINGS_SECRETS_TABLE} (name, ciphertext, last4, saved_at, saved_by, saved_by_name) VALUES ('google_maps_key', ?, 'Ab3~', ?, ?, ?)`,
      ciphertext,
      savedAt,
      admin.accountId,
      admin.name,
    );
    const response = await readAs(admin);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(ciphertext);
    expect(text).not.toContain(admin.accountId);
    const reply = JSON.parse(text) as SettingsReadReply;
    expect(reply.maps).toEqual({ version: 1, googleMapsKey: { last4: "Ab3~", savedAt: new Date(savedAt).toISOString(), savedByName: admin.name } });
    expect(Object.keys(reply.maps.googleMapsKey!).sort()).toEqual(["last4", "savedAt", "savedByName"]);
  });

  it("Retry: the read is retried once after a bare reset and answers", async () => {
    const admin = await gateAdministrator("settings:reset", resetOnce("settingsRead"));
    expect((await readOk(admin)).signIn.sessionIdleMinutes).toBe(1440);
    expect(admin.installed.calls.get("settingsRead")).toBe(2);
  });
});

describe("who may read (D-2)", { timeout: 120_000 }, () => {
  it("Standard user: a standard account's read is refused administrator_only, and nothing is written", async () => {
    const admin = await gateAdministrator("settings:standard");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const before = await snapshot(admin.installed);
    const reply = await answer(await readAs(standard));
    expect(reply).toEqual({ status: REFUSALS.administrator_only.status, code: "administrator_only" });
    expect(await snapshot(admin.installed)).toBe(before);
  });

  it("Signed out: a read without a session is refused not_signed_in", async () => {
    const admin = await gateAdministrator("settings:signed-out");
    const reply = await answer(await readAs(admin, {}));
    expect(reply).toEqual({ status: REFUSALS.not_signed_in.status, code: "not_signed_in" });
  });
});

describe("the route (D-2)", () => {
  it("is the administrator-only GET read, with wording.md's summary, recording no use and binding no page", () => {
    const route = ROUTES.settings;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settings", "GET", "/api/v1/settings", "administratorOnly"]);
    expect(Object.hasOwn(route, "countsAsUse")).toBe(false);
    expect(Object.hasOwn(route, "bindsAccount")).toBe(false);
    expect(route.summary).toBe(
      // Story 1.17 (its wording.md, Route summaries): the Email group's parts are added; story 1.18, the SMTP server's, the password's and the host's.
      "The installation's settings, for a signed-in administrator: each group's values and version, the email service, sender, " +
        "for an SMTP server its host, port, encryption and user name, never the password, " +
        "whether email is working, and the last failure, and for each secret only whether one is saved, who saved it and when, " +
        "and of a key its last 4 characters, of a password none of its characters; and which kind of host the installation runs on. Changes nothing.",
    );
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH).map((candidate) => candidate.id)).toEqual(["settings"]);
  });
});
