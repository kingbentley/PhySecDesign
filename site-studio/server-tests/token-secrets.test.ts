import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { accessTokenHash, newAccessToken } from "../server/auth/accessToken";
import { toBase64 } from "../server/auth/password";
import { toBase64Url } from "../server/auth/session";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { ACCESS_TOKEN_OPERATIONS_TABLE } from "../server/objects/tokenOperations";
import { readActivity } from "../src/admin/activityClient.js";
import { exportActivity } from "../src/admin/activityExport.js";
import { GATE_PASSWORD, gateAccountOn, gateAdministrator, get, insertMembership, ORIGIN, post, projectCreatedBy, type GateBrowser, type Installed } from "./signin-helpers";
import { bearer, codeOf, DAY, logged, operationIdAt, query, send } from "./token-helpers";

// No access token reaches a stored column, a log line, a reply or an export (story 1.19, build 6). Owns criterion 41.
// One installation makes tokens through the route, uses them on both read routes and the draft-change test route, a
// change repeated and answered from its stored result among them (build 8), gets them refused in each way of D-7,
// sends them in addresses, and ends them. Then every column of every
// table, the object's key-value storage, every console line of the Worker and of the object, every reply but
// Create's and the Activity export are searched for each token, its parts and its hash. While a token is live its
// hash may stand in its own column, and nowhere else.
//
// A finding names the place and the kind of value, never the value, and no assertion is given one.

const READ = TEST_ROUTES!.testProjectRead;
const CHANGE = TEST_ROUTES!.testProjectChange;
const PERSON = TEST_ROUTES!.testPersonOnly;
/** The one column a live token's hash is in. */
const HASH_COLUMN = `column ${ACCESS_TOKENS_TABLE}.hash`;

/** A text that is searched, with the name of where it is from. */
interface Place {
  where: string;
  text: string;
}

const bytesOf = (hex: string) => new Uint8Array(hex.match(/../g)!.map((pair) => parseInt(pair, 16)));

/** What is searched for of one token, by its kind. */
async function partsOf(token: string): Promise<[string, string][]> {
  const random = token.slice("ssat_".length);
  const hash = await accessTokenHash(token);
  return [
    ["the token", token],
    ["its 43 characters", random],
    ["its first 8", random.slice(0, 8)],
    ["its last 8", random.slice(-8)],
    ["its hash", hash],
    // Without the padding, so that it is found with and without.
    ["its hash in base64", toBase64(bytesOf(hash)).replace(/=+$/, "")],
    ["its hash in base64", toBase64Url(bytesOf(hash))],
  ];
}

/** Every place that holds something of one of `tokens`, by name; a live token's whole hash in its own column is no finding. */
async function findings(tokens: Record<string, string>, places: readonly Place[], live: readonly string[] = []): Promise<string[]> {
  const found = new Set<string>();
  for (const [name, token] of Object.entries(tokens)) {
    for (const [kind, value] of await partsOf(token)) {
      for (const { where, text } of places) {
        if (where === HASH_COLUMN && text === value && kind === "its hash" && live.includes(name)) continue;
        // A hash is also looked for in capitals.
        if (text.includes(value) || (kind === "its hash" && text.toLowerCase().includes(value))) found.add(`${where}: ${kind}, ${name}`);
      }
    }
  }
  return [...found];
}

/** A stored value as text: a blob both as the text and as the hex of its bytes. */
function textsOf(value: SqlStorageValue): string[] {
  if (!(value instanceof ArrayBuffer)) return value === null ? [] : [String(value)];
  const bytes = new Uint8Array(value);
  return [new TextDecoder().decode(bytes), [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")];
}

/** Every value of every column of every table, and every key and value of the object's key-value storage. */
const stored = (installed: Installed): Promise<Place[]> =>
  runInDurableObject(installed.stub, async (_instance, { storage }) => {
    const places: Place[] = [];
    const tables = storage.sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").toArray();
    for (const { name } of tables) {
      // The runtime's own tables cannot be read; its key-value one is read below.
      if (name.startsWith("_cf_")) continue;
      for (const row of storage.sql.exec(`SELECT * FROM ${name}`)) {
        for (const [column, value] of Object.entries(row)) for (const text of textsOf(value)) places.push({ where: `column ${name}.${column}`, text });
      }
    }
    for (const [key, value] of await storage.list()) places.push({ where: "key-value storage", text: `${key} ${JSON.stringify(value)}` });
    return places;
  });

/** The Activity export, as the page makes it for the signed-in administrator. */
async function exported(admin: GateBrowser): Promise<Place> {
  const fetcher = (url: RequestInfo | URL) => get(admin.installed.env, String(url), { cookies: admin.cookies });
  const result = await exportActivity({}, (filters: Record<string, string>, before: string | null, options: { limit: number; signal?: AbortSignal }) => readActivity(filters, before, { ...options, fetcher }), () => {});
  if (result.kind !== "done") throw new Error("The export did not finish.");
  return { where: "the Activity export", text: result.file };
}

const linesOf = (lines: readonly string[]): Place[] => lines.map((text, index) => ({ where: `console line ${index + 1}`, text }));

interface Cast {
  installed: Installed;
  admin: GateBrowser;
  /** Editor of P and Viewer of Q. */
  sam: GateBrowser;
  p: string;
  q: string;
}

async function castOf(name: string): Promise<Cast> {
  const admin = await gateAdministrator(`token-secrets:${name}`);
  const { installed } = admin;
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  await insertMembership(installed, { projectId: p, accountId: sam.accountId, role: "editor" });
  await insertMembership(installed, { projectId: q, accountId: sam.accountId, role: "viewer" });
  return { installed, admin, sam, p, q };
}

/** A token made through Create's route, the one reply that holds it: read here and shown nowhere. */
async function created(who: GateBrowser, name: string, values: { kind?: "read" | "draft"; projects?: "all" | string[] } = {}): Promise<{ id: string; token: string }> {
  const body = { accountId: who.accountId, name, kind: "draft", projects: "all", expiresInDays: 30, currentPassword: GATE_PASSWORD, ...values };
  const response = await post(who.installed.env, ROUTES.accessTokenCreate.path, body, { cookies: who.cookies });
  expect(response.status).toBe(200);
  const { token, entry } = (await response.json()) as { token: string; entry: { id: string } };
  return { id: entry.id, token };
}

describe("No token in a stored column, a log line, a reply or the export (criterion 41)", { timeout: 120_000 }, () => {
  it("made, used on both read routes and the draft change, refused in each way, sent in an address, ended: only a live token's hash is stored, in its own column, and nothing once it has ended", async () => {
    const lines: string[] = [];
    await logged(lines, async () => {
      const { installed, admin, sam, p, q } = await castOf("flow");
      const replies: Place[] = [];
      /** A request's code; its whole reply, headers too, is kept to be searched. */
      const code = async (what: string, request: Promise<Response>) => {
        const response = await request;
        replies.push({ where: `the reply to: ${what}`, text: `${JSON.stringify([...response.headers])} ${await response.clone().text()}` });
        return codeOf(response);
      };
      const byAdmin = async (path: string, body: Record<string, unknown>) =>
        expect(await code(`an administrator's ${path}`, post(installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies }))).toBe("ok");
      const agentAccess = (version: number, enabled: boolean, maxDays = 365) => byAdmin(ROUTES.settingsAgentAccess.path, { version, enabled, maxDays });

      await agentAccess(1, true);
      const main = await created(sam, "Main");
      const readOnly = await created(sam, "Read only", { kind: "read" });
      const chosen = await created(sam, "Chosen", { projects: [q] });
      const expiring = await created(sam, "Expiring");
      const lee = await gateAccountOn(installed, { email: "lee@acme.test", name: "Lee Left" });
      const leaving = await created(lee, "Leaving");
      const tokens: Record<string, string> = { main: main.token, "read only": readOnly.token, chosen: chosen.token, expiring: expiring.token, leaving: leaving.token };

      const [list, record] = [ROUTES.projects.path, `${ROUTES.project.path}?id=${p}`];
      const readOf = (project: string) => `${READ.path}?projectId=${project}`;
      const authorization = bearer(main);
      const asked = (what: string, path: string, sent: Parameters<typeof send>[2] = { authorization }) => code(what, send(installed, path, sent));
      const change = (project: string, extra = {}) => ({ authorization, body: { projectId: project, operationId: operationIdAt(), ...extra } });

      // Used.
      expect(await asked("the list", list)).toBe("ok");
      expect(await asked("a project", record)).toBe("ok");
      expect(await asked("the read test route", readOf(p))).toBe("ok");
      const operationId = operationIdAt();
      for (const what of ["a draft change", "the same again, from its stored result"]) expect(await asked(what, CHANGE.path, change(p, { operationId }))).toBe("ok");
      expect((await query(installed, `SELECT result FROM ${ACCESS_TOKEN_OPERATIONS_TABLE}`)).length, "one change, its result stored").toBe(1);
      for (const [name, token] of Object.entries(tokens)) expect(await asked(`the list, ${name}`, list, { authorization: bearer({ token }) })).toBe("ok");

      // Refused, in D-7's order.
      for (const path of [`${list}?token=${main.token}`, `${list}?${main.token}=1`, `${ROUTES.session.path}?x=${main.token}`, `/mcp?x=${main.token}`]) {
        expect(await asked("1: in the address", path)).toBe("token_in_address");
      }
      expect(await asked("2: no such route", "/api/v1/nothing-here")).toBe("not_found");
      expect(await asked("2: in the path", `/api/v1/${main.token}`)).toBe("not_found");
      expect(await asked("2: another method", list, { authorization, method: "DELETE" })).toBe("method_not_allowed");
      expect(await asked("3: beside a session", list, { authorization, cookies: sam.cookies })).toBe("session_and_token");
      await agentAccess(2, false);
      expect(await asked("4: agent access off", list)).toBe("agent_access_off");
      await agentAccess(3, true);
      expect(await asked("5: malformed", list, { authorization: `${authorization}a` })).toBe("token_not_accepted");
      expect(await asked("5: sent twice", list, { authorization: [authorization, authorization] })).toBe("token_not_accepted");
      await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET expires_at = ? WHERE id = ?`, Date.now() - 1, expiring.id);
      expect(await asked("5: expired", list, { authorization: bearer(expiring) })).toBe("token_not_accepted");
      await byAdmin(ROUTES.accountDeactivate.path, { userId: lee.accountId, version: 1 });
      expect(await asked("5: the owner deactivated", list, { authorization: bearer(leaving) })).toBe("token_not_accepted");
      // 5 and 6, the limits (build 7), each with tokens or an address of its own, so that the rest of this flow is not
      // held up: a 21st token not accepted within a minute from one address, a token's 301st request, a person's 601st.
      tokens.unknown = newAccessToken();
      const fromElsewhere = (token: string) =>
        handleRequest(new Request(ORIGIN + list, { headers: { authorization: bearer({ token }), "cf-connecting-ip": "203.0.113.30" } }), installed.env);
      for (let sent = 0; sent < 20; sent += 1) expect(await code("5: not accepted, from one address", fromElsewhere(tokens.unknown))).toBe("token_not_accepted");
      expect(await code("5: the 21st not accepted from that address", fromElsewhere(tokens.unknown))).toBe("too_many_requests");
      const busy = await created(sam, "Busy");
      const pia = await gateAccountOn(installed, { email: "pia@acme.test", name: "Pia Plenty" });
      const pias = [await created(pia, "Pia one"), await created(pia, "Pia two"), await created(pia, "Pia three")];
      Object.assign(tokens, { busy: busy.token, "pia one": pias[0]!.token, "pia two": pias[1]!.token, "pia three": pias[2]!.token });
      /** How many of `count` requests with `token` are answered 200; their replies are those of the list. */
      const filled = async (token: string, count: number) => {
        let answered = 0;
        for (let sent = 0; sent < count; sent += 1) if ((await send(installed, list, { authorization: bearer({ token }) })).status === 200) answered += 1;
        return answered;
      };
      expect(await filled(busy.token, 300)).toBe(300);
      expect(await asked("6: a token's 301st", list, { authorization: bearer(busy) })).toBe("too_many_requests");
      for (const made of pias) expect(await filled(made.token, 200)).toBe(200);
      for (const made of pias) expect(await asked("6: a person's 601st", list, { authorization: bearer(made) })).toBe("too_many_requests");
      await byAdmin(ROUTES.accountTwoStepRequire.path, { userId: sam.accountId, required: true, version: 1 });
      expect(await asked("7: set-up owed", list)).toBe("two_step_setup_required");
      await byAdmin(ROUTES.accountTwoStepRequire.path, { userId: sam.accountId, required: false, version: 2 });
      expect(await asked("8: person only", PERSON.path, { authorization, body: { accountId: sam.accountId, projectId: p } })).toBe("needs_a_person");
      expect(await asked("8: administrator only", ROUTES.settings.path)).toBe("needs_a_person");
      expect(await asked("9: read only", CHANGE.path, { ...change(p), authorization: bearer(readOnly) })).toBe("token_read_only");
      expect(await asked("10: the input, with the token in it", CHANGE.path, change(p, { [main.token]: main.token }))).toBe("invalid_input");
      expect(await asked("10: the token for an operation identifier", CHANGE.path, change(p, { operationId: main.token }))).toBe("invalid_input");
      const withToken = `${operationIdAt().split(".")[0]}.${main.token}`;
      expect(await asked("10: a time followed by the token for an operation identifier", CHANGE.path, change(p, { operationId: withToken }))).toBe("invalid_input");
      expect(await asked("11: an identifier from the future", CHANGE.path, change(p, { operationId: operationIdAt(Date.now() + 2 * DAY) }))).toBe("operation_from_future");
      expect(await asked("11: an expired identifier", CHANGE.path, change(p, { operationId: operationIdAt(Date.now() - 2 * DAY) }))).toBe("operation_expired");
      expect(await asked("12: outside its projects", readOf(p), { authorization: bearer(chosen) })).toBe("project_not_found");
      expect(await asked("13: a Viewer's change", CHANGE.path, change(q))).toBe("access_changed");
      expect(await asked("14: an identifier used before", CHANGE.path, change(p, { operationId, actor: { accountId: "someone", name: "Someone" } }))).toBe("operation_reused");
      // Sent where no token is read.
      expect(await asked("in a cookie", list, { cookies: { token: main.token } })).toBe("not_signed_in");
      expect(await asked("another scheme", list, { authorization: `Basic ${main.token}` })).toBe("not_signed_in");
      expect(await asked("a public route", ROUTES.session.path)).toBe("ok");
      expect(await asked("a route without a class, which is logged", TEST_ROUTES!.testUnclassified.path, { authorization, body: {} })).toBe("internal_error");
      expect(await code("the owner's own list of tokens", get(installed.env, ROUTES.accessTokens.path, { cookies: sam.cookies }))).toBe("ok");

      const everywhere = async () => [...(await stored(installed)), ...linesOf(lines), ...replies, await exported(admin)];
      const live = ["main", "read only", "chosen", "busy", "pia one", "pia two", "pia three"];
      // The expired one keeps its hash until its end is recorded: below, unless the object's own job was faster.
      expect(await findings(tokens, await everywhere(), [...live, "expiring"])).toEqual([]);
      const { expiring: _expiring, ...others } = tokens;
      expect((await findings(others, await stored(installed))).sort(), "live hashes are found where they may stand, so that column is searched").toEqual(
        live.map((name) => `${HASH_COLUMN}: its hash, ${name}`).sort(),
      );

      // Ended: by the owner, by an administrator, and the expired one by the job.
      for (const [who, ended] of [[sam, [main, chosen, busy]], [pia, pias]] as const) {
        for (const { id } of ended) {
          expect(await code("revoked", post(installed.env, ROUTES.accessTokenRevoke.path, { accountId: who.accountId, tokenId: id }, { cookies: who.cookies }))).toBe("ok");
        }
      }
      await byAdmin(ROUTES.accountTokenRevoke.path, { userId: sam.accountId, tokenId: readOnly.id });
      await runInDurableObject(installed.stub, (instance: Installation) => instance.tokens.expire(expiring.id, Date.now()));
      for (const [name, token] of Object.entries(tokens)) expect(await asked(`5: ended, ${name}`, list, { authorization: bearer({ token }) })).toBe("token_not_accepted");
      expect(await findings(tokens, await everywhere())).toEqual([]);

      // What was searched is there: the log's entries, in the table and in the export, the line of the route without
      // a class, and the replies.
      const kinds = (await query<{ kind: string }>(installed, "SELECT kind FROM activity_log")).map(({ kind }) => kind);
      expect(["token_created", "token_revoked", "token_expired"].every((kind) => kinds.includes(kind))).toBe(true);
      expect((await query(installed, `SELECT result FROM ${ACCESS_TOKEN_OPERATIONS_TABLE}`)).length, "the stored result").toBe(1);
      const { text } = await exported(admin);
      expect(["Access token created", "Access token revoked", "Access token expired"].every((what) => text.includes(what))).toBe(true);
      expect(lines.filter((line) => line.includes("route_without_class")).length).toBe(1);
      expect(replies.length).toBeGreaterThan(40);
    });
  });

  it("A token, or its hash, planted in a column, a blob, the key-value storage, an entry, a console line of the Worker and of the object, and a reply: each found and named, and the failure does not hold the value", async () => {
    const lines: string[] = [];
    const { tokens, found } = await logged(lines, async () => {
      const { installed, admin, sam } = await castOf("planted");
      const path = ROUTES.settingsAgentAccess.path;
      expect((await post(installed.env, path, { accountId: admin.accountId, version: 1, enabled: true, maxDays: 365 }, { cookies: admin.cookies })).status).toBe(200);
      const { token } = await created(sam, "Planted");
      const [random, hash] = [token.slice("ssat_".length), await accessTokenHash(token)];
      await runInDurableObject(installed.stub, async (instance: Installation, { storage }) => {
        storage.sql.exec("CREATE TABLE planted (in_text TEXT, in_bytes BLOB, hash_bytes BLOB, hash_base64 TEXT, hash_base64url TEXT)");
        const bytes = bytesOf(hash);
        storage.sql.exec("INSERT INTO planted VALUES (?, ?, ?, ?, ?)", `ends ${random.slice(-8)}`, new TextEncoder().encode(token).buffer, bytes.buffer, toBase64(bytes), toBase64Url(bytes));
        await storage.put("planted", { deep: [random.slice(0, 8)] });
        const actor = { kind: "account" as const, id: sam.accountId, name: sam.name, email: sam.email, via: null };
        storage.transactionSync(() => instance.activityLog.append({ kind: "name_changed", actor, detail: { from: sam.name, to: token } }, Date.now()));
        console.log(JSON.stringify({ event: "planted_in_the_object", token }));
      });
      console.error("planted in the Worker", hash.toUpperCase());
      // Where the token may be, by the name the search gives it.
      const places = [...(await stored(installed)), ...linesOf(lines), { where: "a reply", text: JSON.stringify({ token }) }, await exported(admin)];
      return { tokens: { planted: token }, found: await findings({ planted: token }, places, ["planted"]) };
    });
    const all = ["the token", "its 43 characters", "its first 8", "its last 8"];
    const expected = [
      "column planted.in_text: its last 8, planted",
      ...all.map((kind) => `column planted.in_bytes: ${kind}, planted`),
      "column planted.hash_bytes: its hash, planted",
      "column planted.hash_base64: its hash in base64, planted",
      "column planted.hash_base64url: its hash in base64, planted",
      "key-value storage: its first 8, planted",
      ...all.map((kind) => `column activity_log.detail: ${kind}, planted`),
      ...all.map((kind) => `console line 1: ${kind}, planted`),
      "console line 2: its hash, planted",
      ...all.map((kind) => `a reply: ${kind}, planted`),
      ...all.map((kind) => `the Activity export: ${kind}, planted`),
    ];
    expect([...found].sort()).toEqual([...expected].sort());

    let failure = "";
    try {
      expect(found).toEqual([]);
    } catch (error) {
      failure = `${(error as Error).stack} ${JSON.stringify(error)}`;
    }
    expect(failure.includes("column activity_log.detail"), "the failure names the place").toBe(true);
    const values = (await partsOf(tokens.planted)).map(([, value]) => value);
    expect(values.some((value) => failure.includes(value)), "the failure holds the value").toBe(false);
  });
});
