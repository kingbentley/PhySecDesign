import { runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROUTE_LIST, ROUTES } from "../shared/routes";
import { mapsGoogleKeyReply, type MapsGoogleKeyReply } from "../shared/settings";
import { toBase64Url } from "../server/auth/session";
import { handleRequest } from "../server/index";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { SESSIONS_DEACTIVATED_TABLE, SESSIONS_TABLE } from "../server/installation/signInStore";
import { INSTALLATION_SETTINGS_TABLE, SETTINGS_SECRETS_TABLE } from "../server/installation/settingsStore";
import { USERS_TABLE } from "../server/installation/setupStore";
import {
  gateAccountOn,
  gateAdministrator,
  GATE_PASSWORD,
  get,
  insertMembership,
  jarFrom,
  ORIGIN,
  post,
  projectCreatedBy,
  signIn,
  signedIn,
  turnedOnByRoutes,
  wholeReply,
  type GateBrowser,
  type Installed,
} from "./signin-helpers";
import { bearer, everything, send, setAgentAccess, tokenOf } from "./token-helpers";
import { newDeploymentKey } from "./two-step-fixtures";

// The saved Google Maps key, answered to a signed-in person's browser (version 6 story 2.7, part 1;
// E07-REQ-01 to 09; INV-1, INV-2): the one route by which a saved secret leaves the server.
//
// Every map key is made at run time (39 characters, `~` among its last 4, so it is plainly not a real key),
// kept in memory only and never printed: a check that involves a key or a ciphertext compares booleans, so a
// failure shows only true or false. The console is captured while each test runs, and no line may hold a key
// made or a ciphertext stored.

const ROUTE = ROUTES.mapsGoogleKey;
const PATH = ROUTE.path;

const secrets: string[] = [];

function madeKey(): string {
  let body = "";
  while (body.length < 36) body += toBase64Url(crypto.getRandomValues(new Uint8Array(48)));
  const key = `${body.slice(0, 36)}~${toBase64Url(crypto.getRandomValues(new Uint8Array(3))).slice(0, 2)}`;
  secrets.push(key);
  return key;
}

const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace"] as const;
let lines: string[] = [];
let saved: ((...args: unknown[]) => void)[] = [];
beforeEach(() => {
  lines = [];
  saved = CONSOLE_METHODS.map((method) => console[method]);
  for (const method of CONSOLE_METHODS) {
    console[method] = (...args: unknown[]) => {
      lines.push(args.map((arg) => (arg instanceof Error ? String(arg.stack) : typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    };
  }
});
afterEach(() => {
  CONSOLE_METHODS.forEach((method, index) => (console[method] = saved[index]!));
  const leaked = lines.some((line) => secrets.some((secret) => line.includes(secret) || line.includes(secret.slice(-4))));
  expect(leaked, "a console line holds a map key, its last 4 characters or a ciphertext").toBe(false);
});

const holds = (text: string, ...values: string[]) => values.some((value) => text.includes(value));

/** What a signed-in browser is answered: the state, or the refusal's code; the key is compared, never shown. */
async function asked(env: Env, cookies: Record<string, string>): Promise<{ status: number; code: string | null; reply: MapsGoogleKeyReply | null }> {
  const response = await get(env, PATH, { cookies });
  const body = (await response.json()) as { error?: { code: string } } & MapsGoogleKeyReply;
  if (response.status !== 200) return { status: response.status, code: body.error!.code, reply: null };
  expect(mapsGoogleKeyReply.safeParse(body).success, "the reply is the declared one").toBe(true);
  return { status: 200, code: null, reply: body };
}

const stateOf = async (who: GateBrowser, env = who.installed.env) => {
  const answer = await asked(env, who.cookies);
  return answer.code ?? answer.reply!.state;
};
const keyIs = async (who: GateBrowser, key: string) => {
  const { reply } = await asked(who.installed.env, who.cookies);
  return reply?.state === "ready" && reply.key === key;
};

async function saveKey(admin: GateBrowser, key: string | null): Promise<void> {
  const version = await runInDurableObject(admin.installed.stub, (instance: Installation) => instance.settings.read().maps.version);
  const response = await post(admin.installed.env, ROUTES.settingsMaps.path, { accountId: admin.accountId, version, googleMapsKey: key }, { cookies: admin.cookies });
  expect(response.status).toBe(200);
}

const sql = <T extends Record<string, SqlStorageValue>>(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<T[]> =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<T>(statement, ...bindings).toArray());

async function ciphertextOf(installed: Installed): Promise<string> {
  const [row] = await sql<{ ciphertext: string }>(installed, `SELECT ciphertext FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`);
  secrets.push(row!.ciphertext);
  return row!.ciphertext;
}

const setCiphertext = (installed: Installed, value: string) => sql(installed, `UPDATE ${SETTINGS_SECRETS_TABLE} SET ciphertext = ? WHERE name = 'google_maps_key'`, value);

function withKey(installed: Installed, key: string | undefined): Env {
  const changed = { ...installed.env, DEPLOYMENT_KEY: key } as unknown as Env;
  if (key === undefined) delete (changed as { DEPLOYMENT_KEY?: unknown }).DEPLOYMENT_KEY;
  return changed;
}

describe("the route", () => {
  it("is a person-only GET naming no project, with no input, binding no account and counting no use, alone at its path", () => {
    expect([ROUTE.id, ROUTE.method, PATH, ROUTE.class]).toEqual(["mapsGoogleKey", "GET", "/api/v1/maps/google-key", "personOnly"]);
    expect([ROUTE.projectField, ROUTE.bindsAccount, ROUTE.countsAsUse, ROUTE.readsSessionCookie, ROUTE.appOriginOnly]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    expect(ROUTE_LIST.filter((route) => route.path === PATH).map((route) => route.id)).toEqual(["mapsGoogleKey"]);
  });

  it("its reply has a state, and a key with `ready` alone, and nothing else", () => {
    expect(mapsGoogleKeyReply.safeParse({ state: "none" }).success).toBe(true);
    expect(mapsGoogleKeyReply.safeParse({ state: "unreadable" }).success).toBe(true);
    expect(mapsGoogleKeyReply.safeParse({ state: "ready", key: "k" }).success).toBe(true);
    for (const reply of [{ state: "ready" }, { state: "none", key: "k" }, { state: "unreadable", key: "k" }, { state: "ready", key: "k", last4: "abcd" }]) {
      expect(mapsGoogleKeyReply.safeParse(reply).success, Object.keys(reply).join()).toBe(false);
    }
  });
});

describe("who is answered (E07-REQ-01, 04)", { timeout: 120_000 }, () => {
  it("an administrator, an Editor, a Viewer and a person in no project are answered none with no key, and the very key with one; removed, none again", async () => {
    const admin = await gateAdministrator("maps-key:members");
    const editor = await gateAccountOn(admin.installed, { email: "ed@acme.test", name: "Ed Editor" });
    const viewer = await gateAccountOn(admin.installed, { email: "vi@acme.test", name: "Vi Viewer" });
    const nobodys = await gateAccountOn(admin.installed, { email: "no@acme.test", name: "No Project" });
    const project = await projectCreatedBy(admin);
    await insertMembership(admin.installed, { projectId: project, accountId: editor.accountId, role: "editor" });
    await insertMembership(admin.installed, { projectId: project, accountId: viewer.accountId, role: "viewer" });
    const people = [admin, editor, viewer, nobodys];
    for (const who of people) expect(await stateOf(who), who.name).toBe("none");
    const key = madeKey();
    await saveKey(admin, key);
    for (const who of people) expect(await keyIs(who, key), `${who.name} is answered the very key`).toBe(true);
    await saveKey(admin, null);
    for (const who of people) expect(await stateOf(who), who.name).toBe("none");
  });
});

describe("nobody else (E07-REQ-02, 03; INV-1; the table \"Who asks\")", { timeout: 240_000 }, () => {
  it("every other caller is refused as the table says, and each refusal is the same, whole, with and without a saved key", async () => {
    const admin = await gateAdministrator("maps-key:refused");
    const installed = admin.installed;
    const env = installed.env;
    const account = (email: string, role?: "administrator") => gateAccountOn(installed, { email, name: "Sam Person", role });

    // A session that was signed out, one that timed out, and one signed out from another browser.
    const ended = await account("ended@acme.test");
    expect((await post(env, ROUTES.signOut.path, {}, { cookies: ended.cookies })).status).toBe(200);
    const idle = await account("idle@acme.test");
    await sql(installed, `UPDATE ${SESSIONS_TABLE} SET last_used_at = ? WHERE user_id = ?`, Date.now() - 400 * 24 * 60 * 60_000, idle.accountId);
    const elsewhere = await account("elsewhere@acme.test");
    const other = await signedIn(env, elsewhere.email, GATE_PASSWORD);
    expect((await post(env, ROUTES.signOutOthers.path, { accountId: elsewhere.accountId }, { cookies: other })).status).toBe(200);
    // Someone at the second step of signing in has a pending cookie and no session.
    const second = await account("second@acme.test");
    await turnedOnByRoutes(env, second.cookies, GATE_PASSWORD);
    const pending = await signIn(env, second.email, GATE_PASSWORD);
    // Deactivated, with the old cookie; and one whose kept time is over.
    const deactivated = await account("gone@acme.test");
    const longGone = await account("long-gone@acme.test");
    for (const who of [deactivated, longGone]) {
      expect((await post(env, ROUTES.accountDeactivate.path, { accountId: admin.accountId, userId: who.accountId, version: 1 }, { cookies: admin.cookies })).status).toBe(200);
    }
    await sql(installed, `UPDATE ${SESSIONS_DEACTIVATED_TABLE} SET until = ? WHERE user_id = ?`, Date.now() - 1, longGone.accountId);
    // An account that owes two-step set-up by its own flag.
    const owed = await account("owed@acme.test");
    await sql(installed, `UPDATE ${USERS_TABLE} SET two_step_required = 1 WHERE id = ?`, owed.accountId);
    // Tokens: read-only and draft, of a Viewer and of an administrator.
    const viewer = await account("viewer@acme.test");
    await insertMembership(installed, { projectId: await projectCreatedBy(admin), accountId: viewer.accountId, role: "viewer" });
    const tokens = [
      await tokenOf(viewer, { kind: "read" }),
      await tokenOf(viewer, { kind: "draft" }),
      await tokenOf(admin, { kind: "read" }),
      await tokenOf(admin, { kind: "draft" }),
    ];
    // Agent access is off until an administrator turns it on.
    await setAgentAccess(installed, true);

    const callers: [string, string, () => Promise<Response>][] = [
      ["nobody signed in", "not_signed_in", () => get(env, PATH)],
      // Somebody invited who has not finished, and a reviewer with a review link, have no session either: this request.
      ["a made-up session cookie", "not_signed_in", () => get(env, PATH, { cookies: Object.fromEntries(Object.keys(admin.cookies).map((name) => [name, "A".repeat(43)])) })],
      ["signed out", "not_signed_in", () => get(env, PATH, { cookies: ended.cookies })],
      ["timed out", "not_signed_in", () => get(env, PATH, { cookies: idle.cookies })],
      ["signed out elsewhere", "not_signed_in", () => get(env, PATH, { cookies: elsewhere.cookies })],
      ["at the second step", "not_signed_in", () => get(env, PATH, { cookies: jarFrom(pending) })],
      ["deactivated", "access_changed", () => get(env, PATH, { cookies: deactivated.cookies })],
      ["deactivated, after the kept time", "not_signed_in", () => get(env, PATH, { cookies: longGone.cookies })],
      ["set-up owed by the account", "two_step_setup_required", () => get(env, PATH, { cookies: owed.cookies })],
      ...tokens.map((token, index): [string, string, () => Promise<Response>] => [`token ${index}`, "needs_a_person", () => send(installed, PATH, { authorization: bearer(token) })]),
    ];
    const refusals = async () => {
      const replies = [];
      for (const [who, code, ask] of callers) {
        const reply = await wholeReply(await ask());
        expect((JSON.parse(reply.body) as { error?: { code?: string } }).error?.code ?? `status ${reply.status}`, who).toBe(code);
        replies.push([who, reply]);
      }
      // Set-up owed by the installation's setting, and agent access off: set for these asks alone.
      await sql(
        installed,
        `INSERT INTO ${INSTALLATION_SETTINGS_TABLE} (id, session_idle_minutes, invitation_days, standard_users_create, require_two_step) VALUES (1, 1440, 7, 0, 1)
         ON CONFLICT (id) DO UPDATE SET require_two_step = 1`,
      );
      for (const who of [admin, viewer]) {
        const reply = await wholeReply(await get(env, PATH, { cookies: who.cookies }));
        expect((JSON.parse(reply.body) as { error?: { code?: string } }).error?.code, "set-up owed by the setting").toBe("two_step_setup_required");
        replies.push(["by the setting", reply]);
      }
      await sql(installed, `UPDATE ${INSTALLATION_SETTINGS_TABLE} SET require_two_step = 0`);
      await setAgentAccess(installed, false);
      for (const token of tokens) {
        const reply = await wholeReply(await send(installed, PATH, { authorization: bearer(token) }));
        expect((JSON.parse(reply.body) as { error?: { code?: string } }).error?.code, "agent access off").toBe("agent_access_off");
        replies.push(["agent access off", reply]);
      }
      await setAgentAccess(installed, true);
      return JSON.stringify(replies);
    };
    const without = await refusals();
    const key = madeKey();
    await saveKey(admin, key);
    const withSaved = await refusals();
    expect(holds(withSaved, key), "a refusal holds the key").toBe(false);
    expect(withSaved).toBe(without);
    // The key is there to be had, so the refusals are not those of a route that answers nobody.
    expect(await keyIs(viewer, key)).toBe(true);
  });

  it("HEAD is answered as the GET without a body, another method is method_not_allowed and any query invalid_input, none with the key", async () => {
    const admin = await gateAdministrator("maps-key:methods");
    const env = admin.installed.env;
    const key = madeKey();
    await saveKey(admin, key);
    const cookie = Object.entries(admin.cookies).map(([name, value]) => `${name}=${value}`).join("; ");
    const request = (method: string, path: string, headers: Record<string, string> = { cookie }) =>
      handleRequest(new Request(ORIGIN + path, { method, headers }), env);
    const head = await request("HEAD", PATH);
    const headBody = await head.text();
    expect([head.status, headBody, head.headers.get("cache-control")]).toEqual([200, "", "no-store"]);
    const signedOutHead = await request("HEAD", PATH, {});
    expect([signedOutHead.status, await signedOutHead.text()]).toEqual([401, ""]);
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "PATCH"]) {
      const reply = await wholeReply(await request(method, PATH, { cookie, origin: ORIGIN, "x-site-survey-design": "1" }));
      expect([reply.status, holds(reply.body, key), reply.headers.some(([name]) => name.startsWith("access-control-"))], method).toEqual([405, false, false]);
    }
    for (const query of ["?x=1", "?project=a", "?accountId=a"]) {
      const reply = await wholeReply(await request("GET", PATH + query));
      expect([(JSON.parse(reply.body) as { error?: { code?: string } }).error?.code, holds(reply.body, key)], query).toEqual(["invalid_input", false]);
    }
  });
});

describe("kept by nobody on the way (E07-REQ-07)", { timeout: 120_000 }, () => {
  it("the reply is no-store and nosniff and grants no other origin, also to a request that names a foreign one", async () => {
    const admin = await gateAdministrator("maps-key:headers");
    await saveKey(admin, madeKey());
    const cookie = Object.entries(admin.cookies).map(([name, value]) => `${name}=${value}`).join("; ");
    for (const origin of [undefined, "https://elsewhere.test", "null"]) {
      const response = await handleRequest(new Request(ORIGIN + PATH, { headers: { cookie, ...(origin === undefined ? {} : { origin }) } }), admin.installed.env);
      await response.text();
      const named = [...response.headers.keys()].sort();
      expect([response.status, response.headers.get("cache-control"), response.headers.get("x-content-type-options"), response.headers.get("content-type")], String(origin))
        .toEqual([200, "no-store", "nosniff", "application/json; charset=utf-8"]);
      expect(named.filter((name) => name.startsWith("access-control-") || name === "set-cookie"), String(origin)).toEqual([]);
    }
  });
});

describe("as it is now (E07-REQ-05)", { timeout: 120_000 }, () => {
  /** Runs `change` after each of the first `times` decryptions, before the deciding step. Answers how often it decrypted. */
  async function changingAfterDecryption(admin: GateBrowser, times: number, change: (sql: SqlStorage, round: number) => void) {
    let decryptions = 0;
    await runInDurableObject(admin.installed.stub, (instance: Installation, state) => {
      const guard = instance.keyGuard;
      const decrypt = guard.decrypt.bind(guard);
      guard.decrypt = async (...args: Parameters<typeof decrypt>) => {
        const value = await decrypt(...args);
        decryptions += 1;
        if (decryptions <= times) change(state.storage.sql, decryptions);
        return value;
      };
    });
    return () => decryptions;
  }
  /** Three keys saved in turn, their ciphertexts kept: the first is then the one saved. */
  async function threeKeys(name: string) {
    const admin = await gateAdministrator(name);
    const keys = [madeKey(), madeKey(), madeKey()];
    const ciphertexts: string[] = [];
    for (const key of keys) {
      await saveKey(admin, key);
      ciphertexts.push(await ciphertextOf(admin.installed));
    }
    await setCiphertext(admin.installed, ciphertexts[0]!);
    return { admin, keys, ciphertexts };
  }

  it("a key replaced between the decryption and the decision: the new one is decrypted and answered", async () => {
    const { admin, keys, ciphertexts } = await threeKeys("maps-key:replaced");
    const decryptions = await changingAfterDecryption(admin, 1, (store) =>
      void store.exec(`UPDATE ${SETTINGS_SECRETS_TABLE} SET ciphertext = ? WHERE name = 'google_maps_key'`, ciphertexts[1]!));
    expect(await keyIs(admin, keys[1]!), "the new key").toBe(true);
    expect(decryptions()).toBe(2);
  });

  it("a key removed between the decryption and the decision: none", async () => {
    const { admin } = await threeKeys("maps-key:removed");
    const decryptions = await changingAfterDecryption(admin, 1, (store) => void store.exec(`DELETE FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`));
    expect(await stateOf(admin)).toBe("none");
    expect(decryptions()).toBe(1);
  });

  it("the first key saved between the reading, which found none, and the decision: it is read and answered", async () => {
    const admin = await gateAdministrator("maps-key:first");
    const key = madeKey();
    await saveKey(admin, key);
    const [row] = await sql<Record<string, string | number>>(admin.installed, `SELECT * FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`);
    const saved = Object.entries(row!);
    await sql(admin.installed, `DELETE FROM ${SETTINGS_SECRETS_TABLE} WHERE name = 'google_maps_key'`);
    let readings = 0;
    await runInDurableObject(admin.installed.stub, (instance: Installation, state) => {
      const read = instance.settings.readMapKey.bind(instance.settings);
      instance.settings.readMapKey = async (...args: Parameters<typeof read>) => {
        const found = await read(...args);
        readings += 1;
        if (readings === 1) {
          state.storage.sql.exec(
            `INSERT INTO ${SETTINGS_SECRETS_TABLE} (${saved.map(([name]) => name).join(", ")}) VALUES (${saved.map(() => "?").join(", ")})`,
            ...saved.map(([, value]) => value),
          );
        }
        return found;
      };
    });
    expect(await keyIs(admin, key), "the key saved meanwhile").toBe(true);
    expect(readings).toBe(2);
  });

  it("a key replaced twice in a row: internal_error, and no key", async () => {
    const { admin, keys, ciphertexts } = await threeKeys("maps-key:twice");
    const decryptions = await changingAfterDecryption(admin, 2, (store, round) =>
      void store.exec(`UPDATE ${SETTINGS_SECRETS_TABLE} SET ciphertext = ? WHERE name = 'google_maps_key'`, ciphertexts[round]!));
    const response = await get(admin.installed.env, PATH, { cookies: admin.cookies });
    const text = await response.text();
    expect([response.status, (JSON.parse(text) as { error: { code: string } }).error.code, holds(text, ...keys)]).toEqual([500, "internal_error", false]);
    expect(decryptions()).toBe(2);
    // The next request, with nothing changing under it, is answered.
    expect(await keyIs(admin, keys[2]!)).toBe(true);
  });

  it("a session ended between the decryption and the decision is refused, and answered no key", async () => {
    const { admin, keys } = await threeKeys("maps-key:ended-between");
    await changingAfterDecryption(admin, 1, (store) => void store.exec(`DELETE FROM ${SESSIONS_TABLE}`));
    const response = await get(admin.installed.env, PATH, { cookies: admin.cookies });
    const text = await response.text();
    expect([response.status, holds(text, ...keys)]).toEqual([401, false]);
  });
});

describe("a key that cannot be read (E07-REQ-06)", { timeout: 180_000 }, () => {
  const parsed = () => lines.map((line) => JSON.parse(line) as { event?: string });
  const events = () => parsed().map((line) => line.event).filter((event) => event !== undefined);

  it("no deployment key, and another one, once a key is saved: unreadable, no refusal code, and one log line for each start", async () => {
    for (const [name, key, event] of [
      ["missing", undefined, "deployment_key_missing"],
      ["other", newDeploymentKey(), "deployment_key_mismatch"],
    ] as const) {
      const admin = await gateAdministrator(`maps-key:${name}`);
      expect(await stateOf(admin, withKey(admin.installed, key)), `${name}, with nothing saved`).toBe("none");
      await saveKey(admin, madeKey());
      await ciphertextOf(admin.installed);
      lines.length = 0;
      for (let asks = 0; asks < 2; asks += 1) {
        const response = await get(withKey(admin.installed, key), PATH, { cookies: admin.cookies });
        expect([response.status, await response.text()], name).toEqual([200, '{"state":"unreadable"}']);
      }
      expect(events(), name).toEqual([event]);
    }
  });

  it("a damaged stored value, in each way it can be damaged: unreadable, with one log line for the start", async () => {
    const admin = await gateAdministrator("maps-key:damaged");
    await saveKey(admin, madeKey());
    const stored = await ciphertextOf(admin.installed);
    const [prefix, iv, body] = stored.split(".") as [string, string, string];
    const flipped = `${body.startsWith("A") ? "B" : "A"}${body.slice(1)}`;
    lines.length = 0;
    for (const [what, value] of [
      ["a changed byte", `${prefix}.${iv}.${flipped}`],
      ["cut short", stored.slice(0, -6)],
      ["another prefix", `v2.${iv}.${body}`],
      ["no parts", "damaged"],
      ["empty", ""],
    ] as const) {
      await setCiphertext(admin.installed, value);
      const response = await get(admin.installed.env, PATH, { cookies: admin.cookies });
      expect([response.status, await response.text()], what).toEqual([200, '{"state":"unreadable"}']);
    }
    expect(events()).toEqual(["map_key_unreadable"]);
    expect(Object.keys(parsed()[0]!).sort()).toEqual(["event", "object"]);
    // A value bound to another setting is not this one's.
    await setCiphertext(admin.installed, await runInDurableObject(admin.installed.stub, async (instance: Installation) => {
      const pending = await instance.keyGuard.encrypt(admin.installed.env.DEPLOYMENT_KEY, new TextEncoder().encode(madeKey()), "settings:email_service_key:resend");
      return pending.value;
    }));
    expect(await stateOf(admin)).toBe("unreadable");
  });

  it("a caller who is refused has no damaged value's line written for them", async () => {
    const admin = await gateAdministrator("maps-key:damaged-refused");
    await saveKey(admin, madeKey());
    await setCiphertext(admin.installed, "damaged");
    lines.length = 0;
    await (await get(admin.installed.env, PATH)).text();
    expect(events()).toEqual([]);
  });
});

describe("leaves no trace (E07-REQ-08)", { timeout: 120_000 }, () => {
  it("every table is as before after the key was asked for, answered and refused: no setting, activity, project or session row moves", async () => {
    const admin = await gateAdministrator("maps-key:no-trace");
    const viewer = await gateAccountOn(admin.installed, { email: "vi@acme.test", name: "Vi Viewer" });
    await insertMembership(admin.installed, { projectId: await projectCreatedBy(admin), accountId: viewer.accountId, role: "viewer" });
    const key = madeKey();
    await saveKey(admin, key);
    // Last use long enough ago that counting this request as a use would show.
    await sql(admin.installed, `UPDATE ${SESSIONS_TABLE} SET last_used_at = last_used_at - ?`, 60 * 60_000);
    const before = await everything(admin.installed);
    expect(await keyIs(viewer, key)).toBe(true);
    expect(await keyIs(admin, key)).toBe(true);
    await (await get(admin.installed.env, PATH)).text();
    const response = await get(admin.installed.env, PATH, { cookies: admin.cookies });
    expect(response.headers.getSetCookie()).toEqual([]);
    await response.text();
    expect((await everything(admin.installed)) === before, "no table changed").toBe(true);
  });
});

describe("nowhere else (E07-REQ-09; INV-2)", { timeout: 120_000 }, () => {
  it("after the key was saved, delivered, replaced and refused, it is in no table, no log line and no other reply", async () => {
    const admin = await gateAdministrator("maps-key:nowhere");
    const project = await projectCreatedBy(admin);
    const keys = [madeKey(), madeKey()];
    for (const key of keys) {
      await saveKey(admin, key);
      expect(await keyIs(admin, key)).toBe(true);
    }
    await (await get(admin.installed.env, PATH)).text();
    const tables = await everything(admin.installed);
    expect(holds(tables, ...keys), "a table holds a key").toBe(false);
    for (const path of [
      ROUTES.session.path,
      ROUTES.account.path,
      ROUTES.settings.path,
      ROUTES.activity.path + "?limit=500",
      ROUTES.projects.path,
      `${ROUTES.project.path}?id=${project}`,
      `${ROUTES.projectNews.path}?id=${project}&since=0`,
    ]) {
      const response = await get(admin.installed.env, path, { cookies: admin.cookies });
      const text = await response.text();
      expect([response.status, holds(text, ...keys)], path.split("?")[0]).toEqual([200, false]);
    }
  });
});
