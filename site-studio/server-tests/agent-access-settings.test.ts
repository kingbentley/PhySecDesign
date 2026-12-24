import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ACCESS_TOKEN_DAYS_MAX, ACCESS_TOKEN_DAYS_MIN, DEFAULT_AGENT_ACCESS } from "../shared/accessTokens";
import { describeEntry, marksOf, type ActivityEntry } from "../shared/activity";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { agentAddresses, API_PREFIX, MCP_PATH, ROUTE_LIST, ROUTES } from "../shared/routes";
import {
  agentAccessGroupReply,
  PUBLIC_ADDRESS_MAX,
  publicAddressValue,
  settingsAgentAccessReply,
  settingsReadReply,
  type SettingsAgentAccessReply,
  type SettingsReadReply,
} from "../shared/settings";
import { SERVED_ROUTE_LIST } from "../shared/testRoutes";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import type { Installation } from "../server/installation/Installation";
import { SETTINGS_TABLE } from "../server/installation/setupStore";
import { SESSIONS_TABLE } from "../server/installation/signInStore";
import { gateAccountOn, gateAdministrator, get, ORIGIN, post, refusalOf, type GateBrowser, type Installed, type RequestOptions } from "./signin-helpers";

// The agent-access setting (story 1.19, build 2; D-15, D-17's values, D-20): whether agents may connect
// and for how long a token may live, in a table of its own; its part of the settings read; and its
// administrator-only save, given the group's version. The two addresses come from the stored public
// address and the routes served, never from a request. Supports criteria 1, 24, 25, 36 and 42. Every name
// and address is made up; no cookie or password is printed.

const PATH = "/api/v1/settings/agent-access";
const ADDRESSES = { apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: null };
const NEW = { version: 1, enabled: false, maxDays: 365, ...ADDRESSES };
const NONE_ENDED = { shortened: 0, expired: 0 };

type Values = { version: unknown; enabled: unknown; maxDays: unknown; [unknown: string]: unknown };
type Answer = { status: number; code?: string; field?: string; body?: SettingsAgentAccessReply };

const refusedAs = (code: RefusalCode, field?: string): Answer => ({ status: REFUSALS[code].status, code, ...(field === undefined ? {} : { field }) });

async function save(who: GateBrowser, values: Values, options: RequestOptions = {}): Promise<Answer> {
  const response = await post(who.installed.env, PATH, { accountId: who.accountId, ...values }, { cookies: who.cookies, ...options });
  if (response.status === 200) {
    const body = (await response.json()) as SettingsAgentAccessReply;
    expect(settingsAgentAccessReply.safeParse(body).success, "the reply is the declared one").toBe(true);
    return { status: 200, body };
  }
  const error = await refusalOf(response, []);
  return { status: response.status, code: error.code, ...(error.field === undefined ? {} : { field: error.field }) };
}

async function saveOk(who: GateBrowser, values: Values): Promise<SettingsAgentAccessReply> {
  const reply = await save(who, values);
  expect([reply.status, reply.code ?? null]).toEqual([200, null]);
  return reply.body!;
}

async function read(who: GateBrowser): Promise<SettingsReadReply> {
  const response = await get(who.installed.env, ROUTES.settings.path, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const body = (await response.json()) as SettingsReadReply;
  expect(settingsReadReply.safeParse(body).success, "the read is the declared one").toBe(true);
  return body;
}

function exec(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<void> {
  return runInDurableObject(installed.stub, (_instance, state) => void state.storage.sql.exec(statement, ...bindings));
}

/** The table's rows as stored. */
function rows(installed: Installed): Promise<Record<string, SqlStorageValue>[]> {
  return runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec(`SELECT * FROM ${AGENT_ACCESS_TABLE}`).toArray());
}

/** Every entry of the log, oldest first. */
function entries(installed: Installed): Promise<ActivityEntry[]> {
  return runInDurableObject(installed.stub, (instance: Installation) => instance.activityLog.read({}, null, 500).entries.slice().reverse());
}

const settingEntries = async (installed: Installed) => (await entries(installed)).filter((entry) => entry.kind === "setting_changed");
const detailWords = (entry: ActivityEntry) => describeEntry(entry, (iso) => iso).detail;

/** Runs `work`, which must write neither the setting nor an entry. */
async function writesNothing(installed: Installed, work: () => Promise<void>): Promise<void> {
  const before = [await rows(installed), (await entries(installed)).length];
  await work();
  expect([await rows(installed), (await entries(installed)).length]).toEqual(before);
}

/** Runs `work` while the log's append number `failing` (from 1), and every later one, throws inside the object. */
async function withAppendThrowing<T>(installed: Installed, failing: number, work: () => Promise<T>): Promise<T> {
  let calls = 0;
  await runInDurableObject(installed.stub, (instance: Installation) => {
    const append = instance.activityLog.append.bind(instance.activityLog);
    instance.activityLog.append = (...entry) => {
      calls += 1;
      if (calls >= failing) throw new Error("append refused for the test");
      return append(...entry);
    };
  });
  try {
    return await work();
  } finally {
    await runInDurableObject(installed.stub, (instance: Installation) => void delete (instance.activityLog as { append?: unknown }).append);
    expect(calls, "the append that throws was reached").toBe(failing);
  }
}

/** When the account's one session was last used. */
function lastUsedAt(who: GateBrowser): Promise<number> {
  return runInDurableObject(
    who.installed.stub,
    (_instance, state) => state.storage.sql.exec<{ at: number }>(`SELECT last_used_at AS at FROM ${SESSIONS_TABLE} WHERE user_id = ?`, who.accountId).one().at,
  );
}

describe("the route (D-15)", () => {
  it("is the administrator-only POST, binding the page's account and counting as use, with wording.md's summary", () => {
    const route = ROUTES.settingsAgentAccess;
    expect([route.id, route.method, route.path, route.class]).toEqual(["settingsAgentAccess", "POST", PATH, "administratorOnly"]);
    expect([route.bindsAccount, route.countsAsUse]).toEqual([true, true]);
    expect(route.summary).toBe("Turns agent access on or off and sets the longest lifetime of a token; a lower one shortens existing tokens, counted from creation.");
    expect(ROUTE_LIST.filter((candidate) => candidate.path === PATH)).toHaveLength(1);
  });
});

describe("the shared values", () => {
  it("are 1 to 365 days, and off with 365 days where nothing is saved", () => {
    expect([ACCESS_TOKEN_DAYS_MIN, ACCESS_TOKEN_DAYS_MAX]).toEqual([1, 365]);
    expect(DEFAULT_AGENT_ACCESS).toEqual({ enabled: false, maxDays: 365 });
  });
});

describe("the addresses (D-20)", () => {
  it("No route at /mcp: the API address alone, also from the routes the server answers today", () => {
    expect(agentAddresses(ORIGIN, [])).toEqual(ADDRESSES);
    expect(agentAddresses(ORIGIN, SERVED_ROUTE_LIST)).toEqual(ADDRESSES);
    expect(agentAddresses(ORIGIN, [{ path: `${API_PREFIX}mcp` }, { path: "/mcp/" }, { path: "/.well-known/mcp" }])).toEqual(ADDRESSES);
  });

  it("A route declared at /mcp: the MCP address on the public address, which the reply takes", () => {
    const addresses = agentAddresses(ORIGIN, [...ROUTE_LIST, { path: MCP_PATH }]);
    expect(addresses).toEqual({ apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: `${ORIGIN}/mcp` });
    expect(agentAccessGroupReply.safeParse({ ...NEW, ...addresses }).success).toBe(true);
  });

  it("The reply takes the addresses of every public address that can be stored, the longest and http: ones too", () => {
    const longest = `https://${"a".repeat(PUBLIC_ADDRESS_MAX - "https://".length)}`;
    for (const publicAddress of [longest, "http://survey.example.test", "http://localhost:8787", "http://[::1]:8080", "https://xn--bcher-kva.example"]) {
      expect(publicAddressValue.safeParse(publicAddress).success, "can be stored").toBe(true);
      const group = { ...NEW, ...agentAddresses(publicAddress, [{ path: MCP_PATH }]) };
      expect(agentAccessGroupReply.safeParse(group).success, publicAddress.slice(0, 40)).toBe(true);
    }
    for (const apiAddress of ["", "/api/v1/", "ftp://survey.example.test/api/v1/", "https://user@survey.example.test/api/v1/"]) {
      expect(agentAccessGroupReply.safeParse({ ...NEW, apiAddress }).success, apiAddress).toBe(false);
    }
  });
});

describe("the read", { timeout: 120_000 }, () => {
  it("New installation: off, 365 days, version 1, the API address and no MCP address, with no row written", async () => {
    const admin = await gateAdministrator("agent-access:new");
    expect((await read(admin)).agentAccess).toEqual(NEW);
    expect(await rows(admin.installed)).toEqual([]);
  });

  it("The address is the stored public address, not the one the request came to, and follows a change of it at once", async () => {
    const admin = await gateAdministrator("agent-access:address");
    await exec(admin.installed, `UPDATE ${SETTINGS_TABLE} SET public_address = 'http://intranet.example.test' WHERE id = 1`);
    const addresses = { apiAddress: "http://intranet.example.test/api/v1/", mcpAddress: null };
    expect((await read(admin)).agentAccess).toEqual({ ...NEW, ...addresses });
    // Off, since such an address is refused for turning it on (build 5).
    expect((await saveOk(admin, { version: 1, enabled: false, maxDays: 30 })).agentAccess).toEqual({ version: 2, enabled: false, maxDays: 30, ...addresses });
  });

  it("A new public address saved through its own route is in the next read, in the same object", async () => {
    const admin = await gateAdministrator("agent-access:address-saved");
    expect((await read(admin)).agentAccess).toEqual(NEW);
    const values = { accountId: admin.accountId, version: 1, installationName: "Acme Security", publicAddress: "https://survey.example.test" };
    expect((await post(admin.installed.env, ROUTES.settingsInstallation.path, values, { cookies: admin.cookies })).status).toBe(200);
    expect((await read(admin)).agentAccess).toEqual({ ...NEW, apiAddress: "https://survey.example.test/api/v1/" });
  });

  it("Not kept in memory: a row changed in storage is answered by the next read", async () => {
    const admin = await gateAdministrator("agent-access:not-cached");
    await saveOk(admin, { version: 1, enabled: true, maxDays: 30 });
    await exec(admin.installed, `UPDATE ${AGENT_ACCESS_TABLE} SET enabled = 0, max_days = 12, version = 7`);
    expect((await read(admin)).agentAccess).toEqual({ ...NEW, version: 7, maxDays: 12 });
  });
});

describe("the save", { timeout: 120_000 }, () => {
  it("On; then 30 days; then both at once: the version rises by one each time, with one, one and two entries, the switch first", async () => {
    const admin = await gateAdministrator("agent-access:saves");
    const others = async () => ({ ...(await read(admin)), agentAccess: null });
    const othersBefore = await others();

    const on = { setting: "agent_access", from: false, to: true };
    expect(await saveOk(admin, { version: 1, enabled: true, maxDays: 365 })).toEqual({ agentAccess: { ...NEW, version: 2, enabled: true }, changes: [on], ...NONE_ENDED });
    expect(await settingEntries(admin.installed)).toHaveLength(1);

    const days = { setting: "agent_access_max_days", from: 365, to: 30 };
    expect(await saveOk(admin, { version: 2, enabled: true, maxDays: 30 })).toEqual({
      agentAccess: { ...NEW, version: 3, enabled: true, maxDays: 30 },
      changes: [days],
      ...NONE_ENDED,
    });
    expect(await settingEntries(admin.installed)).toHaveLength(2);

    const both = [{ setting: "agent_access", from: true, to: false }, { setting: "agent_access_max_days", from: 30, to: 1 }];
    const last = await saveOk(admin, { version: 3, enabled: false, maxDays: 1 });
    expect(last).toEqual({ agentAccess: { ...NEW, version: 4, maxDays: 1 }, changes: both, ...NONE_ENDED });

    expect((await read(admin)).agentAccess).toEqual(last.agentAccess);
    expect(await rows(admin.installed)).toEqual([{ id: 1, version: 4, enabled: 0, max_days: 1 }]);
    expect(await others()).toEqual(othersBefore);

    const written = await settingEntries(admin.installed);
    expect(written.map((entry) => entry.detail)).toEqual([on, days, ...both].map((change) => ({ ...change, viaAdministration: true })));
    expect(written.map(detailWords)).toEqual([
      "Agent access: from Off to On.",
      "Longest token lifetime: from 365 days to 30 days.",
      "Agent access: from On to Off.",
      "Longest token lifetime: from 30 days to 1 day.",
    ]);
    for (const entry of written) {
      expect(entry.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
      expect(marksOf(entry)).toEqual(["administrative"]);
    }
  });

  it("Nothing changed: no entry and the same version, before the first save and after one", async () => {
    const admin = await gateAdministrator("agent-access:no-change");
    await writesNothing(admin.installed, async () => {
      expect(await saveOk(admin, { version: 1, enabled: false, maxDays: 365 })).toEqual({ agentAccess: NEW, changes: [], ...NONE_ENDED });
    });
    const saved = await saveOk(admin, { version: 1, enabled: true, maxDays: 30 });
    await writesNothing(admin.installed, async () => {
      expect(await saveOk(admin, { version: 2, enabled: true, maxDays: 30 })).toEqual({ agentAccess: saved.agentAccess, changes: [], ...NONE_ENDED });
    });
  });

  it("A stale version: refused settings_changed whatever the values, nothing written", async () => {
    const admin = await gateAdministrator("agent-access:stale");
    await writesNothing(admin.installed, async () => {
      expect(await save(admin, { version: 2, enabled: true, maxDays: 30 }), "ahead").toEqual(refusedAs("settings_changed"));
    });
    await saveOk(admin, { version: 1, enabled: true, maxDays: 30 });
    await writesNothing(admin.installed, async () => {
      expect(await save(admin, { version: 1, enabled: false, maxDays: 10 }), "other values").toEqual(refusedAs("settings_changed"));
      expect(await save(admin, { version: 1, enabled: true, maxDays: 30 }), "the stored values").toEqual(refusedAs("settings_changed"));
    });
  });

  it("Two saves at once from the same version: one is saved, the other refused settings_changed, the version raised once, only the saved one's entries", async () => {
    const admin = await gateAdministrator("agent-access:at-once");
    const sent = [{ version: 1, enabled: true, maxDays: 30 }, { version: 1, enabled: true, maxDays: 60 }];
    const replies = await Promise.all(sent.map((values) => save(admin, values)));
    expect(replies.map((reply) => reply.status).sort()).toEqual([200, REFUSALS.settings_changed.status]);
    const winner = replies.findIndex((reply) => reply.status === 200);
    expect(replies[1 - winner]).toEqual(refusedAs("settings_changed"));
    const { maxDays } = sent[winner]!;
    expect((await read(admin)).agentAccess).toEqual({ ...NEW, version: 2, enabled: true, maxDays });
    expect((await settingEntries(admin.installed)).map((entry) => entry.detail)).toEqual([
      { setting: "agent_access", from: false, to: true, viaAdministration: true },
      { setting: "agent_access_max_days", from: 365, to: maxDays, viaAdministration: true },
    ]);
  });

  it("Rollback: a save whose entry cannot be written, the second of two included, answers may_have_been_saved and changes nothing", async () => {
    const admin = await gateAdministrator("agent-access:rollback");
    const failsAt = async (failing: number, values: Values) => {
      const before = (await read(admin)).agentAccess;
      await writesNothing(admin.installed, async () => {
        expect(await withAppendThrowing(admin.installed, failing, () => save(admin, values)), `entry ${failing}`).toEqual(refusedAs("may_have_been_saved"));
      });
      expect((await read(admin)).agentAccess).toEqual(before);
    };
    await failsAt(1, { version: 1, enabled: true, maxDays: 365 });
    await failsAt(2, { version: 1, enabled: true, maxDays: 30 });
    expect(await rows(admin.installed)).toEqual([]);
    // The same over a saved row.
    await saveOk(admin, { version: 1, enabled: true, maxDays: 30 });
    await failsAt(2, { version: 2, enabled: false, maxDays: 10 });
  });

  it("A version that is missing, 0, 1.5 or a text: refused invalid_input naming version; an unknown key, naming no field", async () => {
    const admin = await gateAdministrator("agent-access:input");
    await writesNothing(admin.installed, async () => {
      for (const version of [undefined, 0, 1.5, "1"]) {
        expect(await save(admin, { version, enabled: true, maxDays: 30 }), String(version)).toEqual(refusedAs("invalid_input", "version"));
      }
      expect(await save(admin, { version: 1, enabled: true, maxDays: 30, other: 1 }), "an unknown key").toEqual(refusedAs("invalid_input"));
    });
  });

  it("0, 366, 1.5 or a text as the days: refused invalid_input naming maxDays; a switch that is not true or false, naming enabled", async () => {
    const admin = await gateAdministrator("agent-access:bounds");
    await writesNothing(admin.installed, async () => {
      for (const maxDays of [0, 366, 1.5, -1, "30", null, undefined]) {
        expect(await save(admin, { version: 1, enabled: true, maxDays }), String(maxDays)).toEqual(refusedAs("invalid_input", "maxDays"));
      }
      for (const enabled of [1, "true", null, undefined]) {
        expect(await save(admin, { version: 1, enabled, maxDays: 30 }), String(enabled)).toEqual(refusedAs("invalid_input", "enabled"));
      }
    });
    expect((await saveOk(admin, { version: 1, enabled: false, maxDays: 1 })).agentAccess.maxDays).toBe(1);
    expect((await saveOk(admin, { version: 2, enabled: false, maxDays: 365 })).agentAccess.maxDays).toBe(365);
  });

  it("Counts as use of the session; the settings read does not", async () => {
    const admin = await gateAdministrator("agent-access:use");
    const earlier = Date.now() - 10 * 60_000;
    await exec(admin.installed, `UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE user_id = ?`, earlier, admin.accountId);
    await read(admin);
    expect(await lastUsedAt(admin)).toBe(earlier);
    await saveOk(admin, { version: 1, enabled: true, maxDays: 365 });
    expect(await lastUsedAt(admin)).toBeGreaterThan(earlier);
  });
});

describe("the public address (build 5; the ruling on build 2's question 2)", { timeout: 120_000 }, () => {
  const address = (installed: Installed, value: string) => exec(installed, `UPDATE ${SETTINGS_TABLE} SET public_address = ? WHERE id = 1`, value);

  it("Turning it on is refused agent_access_needs_https on an http: address, with or without a change of the days, nothing written; after the version check", async () => {
    const admin = await gateAdministrator("agent-access:http");
    await address(admin.installed, "http://intranet.example.test");
    await writesNothing(admin.installed, async () => {
      expect(await save(admin, { version: 1, enabled: true, maxDays: 365 }), "on").toEqual(refusedAs("agent_access_needs_https"));
      expect(await save(admin, { version: 1, enabled: true, maxDays: 30 }), "on, and the days").toEqual(refusedAs("agent_access_needs_https"));
      expect(await save(admin, { version: 2, enabled: true, maxDays: 365 }), "a stale version").toEqual(refusedAs("settings_changed"));
    });
    const response = await post(admin.installed.env, PATH, { accountId: admin.accountId, version: 1, enabled: true, maxDays: 365 }, { cookies: admin.cookies });
    expect((await refusalOf(response, [])).message).toBe("Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed.");
  });

  it("An https: address, and http: on this machine: turned on", async () => {
    for (const [index, value] of ["https://survey.example.test", "http://localhost:8787", "http://127.0.0.1:8787", "http://[::1]:8080"].entries()) {
      const admin = await gateAdministrator(`agent-access:strict-${index}`);
      await address(admin.installed, value);
      expect((await saveOk(admin, { version: 1, enabled: true, maxDays: 365 })).agentAccess.enabled, value).toBe(true);
    }
  });

  it("On an http: address, the days while it is off, the days while it is on already, and turning it off are not refused", async () => {
    const admin = await gateAdministrator("agent-access:http-others");
    await saveOk(admin, { version: 1, enabled: true, maxDays: 365 });
    await address(admin.installed, "http://intranet.example.test");
    expect((await saveOk(admin, { version: 2, enabled: true, maxDays: 30 })).agentAccess).toMatchObject({ enabled: true, maxDays: 30 });
    expect((await saveOk(admin, { version: 3, enabled: false, maxDays: 30 })).agentAccess).toMatchObject({ enabled: false, maxDays: 30 });
    expect((await saveOk(admin, { version: 4, enabled: false, maxDays: 60 })).agentAccess).toMatchObject({ enabled: false, maxDays: 60 });
    expect(await save(admin, { version: 5, enabled: true, maxDays: 60 })).toEqual(refusedAs("agent_access_needs_https"));
  });
});

describe("who may save", { timeout: 120_000 }, () => {
  it("Signed out, a standard user, another account's page, another origin: refused as story 1.15's saves, nothing written", async () => {
    const admin = await gateAdministrator("agent-access:access");
    const standard = await gateAccountOn(admin.installed, { email: "sam@acme.test", name: "Sam Standard" });
    const other = await gateAccountOn(admin.installed, { email: "lee@acme.test", name: "Lee Admin", role: "administrator" });
    const values = { version: 1, enabled: true, maxDays: 30 };
    await writesNothing(admin.installed, async () => {
      expect(await save(admin, values, { cookies: {} }), "signed out").toEqual(refusedAs("not_signed_in"));
      expect(await save(standard, values), "a standard user").toEqual(refusedAs("administrator_only"));
      expect(await save({ ...admin, accountId: other.accountId }, values), "another account's page").toEqual(refusedAs("account_changed"));
      expect(await save(admin, values, { origin: "https://elsewhere.example.test" }), "another origin").toEqual(refusedAs("origin_refused"));
      expect(await save(admin, values, { origin: null }), "no origin").toEqual(refusedAs("origin_refused"));
      expect(await save(admin, values, { header: null }), "without the app's header").toEqual(refusedAs("origin_refused"));
    });
  });
});

describe("the table (D-15)", { timeout: 120_000 }, () => {
  it("takes one row, with a version from 1, a switch of 0 or 1 and 1 to 365 days", async () => {
    const admin = await gateAdministrator("agent-access:checks");
    const refused = await runInDurableObject(admin.installed.stub, (_instance, state) =>
      [
        [2, 1, 0, 365],
        [1, 0, 0, 365],
        [1, 1, 2, 365],
        [1, 1, 0, 0],
        [1, 1, 0, 366],
      ].map((row) => {
        try {
          state.storage.sql.exec(`INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (?, ?, ?, ?)`, ...row);
          return "taken";
        } catch (error) {
          return String(error).includes("CHECK constraint failed") ? "refused" : String(error);
        }
      }),
    );
    expect(refused).toEqual(["refused", "refused", "refused", "refused", "refused"]);
    expect(await rows(admin.installed)).toEqual([]);
  });

  it("An installation from before this build: the table is created when the object starts, and everything else is unchanged", async () => {
    const admin = await gateAdministrator("agent-access:earlier");
    const { env, stub } = admin.installed;
    const saves: [string, Record<string, unknown>][] = [
      [ROUTES.settingsInstallation.path, { installationName: "Acme Surveys", publicAddress: "https://survey.example.test" }],
      [ROUTES.settingsSignIn.path, { sessionIdleMinutes: 480, invitationDays: 14, standardUsersCreate: true }],
      [ROUTES.settingsMaps.path, { googleMapsKey: `made-${crypto.randomUUID()}` }],
      [ROUTES.settingsEmail.path, { service: "resend", sender: "survey@acme.test", key: `made-${crypto.randomUUID()}` }],
    ];
    for (const [path, body] of saves) {
      expect((await post(env, path, { accountId: admin.accountId, version: 1, ...body }, { cookies: admin.cookies })).status, path).toBe(200);
    }
    await exec(admin.installed, `DROP TABLE ${AGENT_ACCESS_TABLE}`);

    /** Every other table's definition and rows, as text: compared as a boolean, since it holds hashes. */
    const everythingElse = () =>
      runInDurableObject(stub, (_instance, state) => {
        const sql = state.storage.sql;
        const made = sql
          .exec<{ name: string; type: string; sql: string | null }>(
            `SELECT name, type, sql FROM sqlite_master WHERE name <> ? AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name`,
            AGENT_ACCESS_TABLE,
          )
          .toArray();
        return JSON.stringify(made.map((item) => [item, item.type === "table" ? sql.exec(`SELECT * FROM ${item.name} ORDER BY 1`).toArray() : null]));
      });
    const before = await everythingElse();
    await evictDurableObject(stub);
    expect((await everythingElse()) === before, "everything else is unchanged").toBe(true);
    expect(await rows(admin.installed)).toEqual([]);

    const addresses = { apiAddress: "https://survey.example.test/api/v1/", mcpAddress: null };
    const settings = await read(admin);
    expect(settings.agentAccess).toEqual({ ...NEW, ...addresses });
    expect([settings.installation.version, settings.signIn.version, settings.maps.version, settings.email.version]).toEqual([2, 2, 2, 2]);
    expect((await saveOk(admin, { version: 1, enabled: true, maxDays: 30 })).agentAccess).toEqual({ version: 2, enabled: true, maxDays: 30, ...addresses });
  });
});
