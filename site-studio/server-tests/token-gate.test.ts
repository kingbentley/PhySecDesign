import { runInDurableObject } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { ProjectsReply } from "../shared/projects";
import { REFUSALS, type RefusalCode } from "../shared/refusal";
import { APP_HEADER, APP_HEADER_VALUE, ROUTES } from "../shared/routes";
import { TEST_ROUTES } from "../shared/testRoutes";
import { accessTokenHash, newAccessToken } from "../server/auth/accessToken";
import { markerCookieName } from "../server/auth/marker";
import { newSessionToken, pendingCookieName, randomHex, sessionCookieName } from "../server/auth/session";
import { handleRequest } from "../server/index";
import { AGENT_ACCESS_TABLE } from "../server/installation/agentAccessStore";
import type { Admitted, GateInput } from "../server/installation/gate";
import type { Installation } from "../server/installation/Installation";
import { USERS_TABLE } from "../server/installation/setupStore";
import { ACCESS_TOKEN_PROJECTS_TABLE, ACCESS_TOKENS_TABLE } from "../server/installation/tokenStore";
import { TWO_STEP_TABLE } from "../server/installation/twoStepStore";
import {
  GATE_PASSWORD,
  gateAccountOn,
  gateAdministrator,
  gateInputFor,
  insertMembership,
  ORIGIN,
  post,
  projectCreatedBy,
  signedIn,
  signOut,
  wholeReply,
  type GateBrowser,
  type Installed,
  type Wrap,
} from "./signin-helpers";

// The gate accepts an access token (story 1.19, build 5; D-4, D-6 to D-9, D-12): each row of the build's matrix by
// its name, the order of refusals pair by pair, and what the second decision does with what changed since the first.
// Owns criteria 5 to 11, 19, 24 to 28, 31 to 34 and 55.
//
// Tokens are made here and written straight to their table. No assertion prints a token, a hash or a cookie: a
// reply is reduced to its status and code, and anything that could hold one is compared as a boolean.

const DAY = 24 * 60 * 60 * 1000;
const READ = TEST_ROUTES!.testProjectRead;
const CHANGE = TEST_ROUTES!.testProjectChange;
const PERSON = TEST_ROUTES!.testPersonOnly;
const ELSEWHERE = "https://elsewhere.example.test";

interface Token {
  id: string;
  token: string;
  hash: string;
  name: string;
}
interface Seed {
  kind?: "read" | "draft";
  /** The chosen projects; every project without it. */
  projects?: string[];
  expiresAt?: number;
  name?: string;
}

const query = <T extends Record<string, SqlStorageValue>>(installed: Installed, statement: string, ...bindings: SqlStorageValue[]): Promise<T[]> =>
  runInDurableObject(installed.stub, (_instance, state) => state.storage.sql.exec<T>(statement, ...bindings).toArray());

const setAgentAccess = (installed: Installed, enabled: boolean) =>
  query(
    installed,
    `INSERT INTO ${AGENT_ACCESS_TABLE} (id, version, enabled, max_days) VALUES (1, 2, ?, 365) ON CONFLICT (id) DO UPDATE SET enabled = excluded.enabled`,
    enabled ? 1 : 0,
  );

/** Writes a new token of `who` straight to the table. */
async function tokenOf(who: GateBrowser, { kind = "draft", projects, expiresAt = Date.now() + 90 * DAY, name = "Survey agent" }: Seed = {}): Promise<Token> {
  const [id, token] = [crypto.randomUUID(), newAccessToken()];
  const hash = await accessTokenHash(token);
  await runInDurableObject(who.installed.stub, (_instance, state) => {
    state.storage.sql.exec(
      `INSERT INTO ${ACCESS_TOKENS_TABLE} (id, hash, account_id, name, kind, reach, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      hash,
      who.accountId,
      name,
      kind,
      projects ? "chosen" : "all",
      Date.now() - DAY,
      expiresAt,
    );
    for (const project of projects ?? []) state.storage.sql.exec(`INSERT INTO ${ACCESS_TOKEN_PROJECTS_TABLE} (token_id, project_id) VALUES (?, ?)`, id, project);
  });
  return { id, token, hash, name };
}

interface Sent {
  /** The whole `Authorization` header, or several. */
  authorization?: string | string[];
  cookies?: Record<string, string>;
  body?: unknown;
  /** With the app's origin and header, as its own page sends them. */
  fromApp?: boolean;
  origin?: string;
  cf?: Record<string, unknown>;
  method?: string;
}

/** A request as an agent sends it: no origin, no app header and no cookie unless given. */
function send(installed: Installed, path: string, { authorization = [], cookies = {}, body, fromApp, origin, cf, method }: Sent = {}): Promise<Response> {
  const headers = new Headers();
  for (const value of [authorization].flat()) headers.append("authorization", value);
  const cookie = Object.entries(cookies).map(([name, value]) => `${name}=${value}`);
  if (cookie.length > 0) headers.set("cookie", cookie.join("; "));
  if (body !== undefined) headers.set("content-type", "application/json");
  if (fromApp) headers.set(APP_HEADER, APP_HEADER_VALUE);
  if (origin ?? fromApp) headers.set("origin", origin ?? ORIGIN);
  const init = { method: method ?? (body === undefined ? "GET" : "POST"), headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...(cf ? { cf } : {}) };
  return handleRequest(new Request(ORIGIN + path, init as RequestInit), installed.env);
}

const bearer = ({ token }: Pick<Token, "token">) => `Bearer ${token}`;

/** "ok", or the refusal's code once its status and text are seen to be the declared ones. Prints no other body. */
async function codeOf(reply: Response | Promise<Response>): Promise<string> {
  const response = await reply;
  if (response.status === 200) return "ok";
  const { error } = (await response.json()) as { error: { code: RefusalCode; message: string } };
  expect([response.status, error.message], error.code).toEqual([REFUSALS[error.code].status, REFUSALS[error.code].message]);
  return error.code;
}

const readPath = (project: string) => `${READ.path}?projectId=${project}`;
const reads = (who: GateBrowser, token: Pick<Token, "token">, project: string) => codeOf(send(who.installed, readPath(project), { authorization: bearer(token) }));
const changes = (who: GateBrowser, token: Pick<Token, "token">, project: string) =>
  codeOf(send(who.installed, CHANGE.path, { authorization: bearer(token), body: { projectId: project } }));
const lists = (who: GateBrowser, token: Pick<Token, "token">) => codeOf(send(who.installed, ROUTES.projects.path, { authorization: bearer(token) }));

async function listOf(who: GateBrowser, token: Pick<Token, "token">): Promise<ProjectsReply> {
  const response = await send(who.installed, ROUTES.projects.path, { authorization: bearer(token) });
  expect(response.status).toBe(200);
  return (await response.json()) as ProjectsReply;
}

/** The code `work` is refused with, or "ok". */
function codeIn(work: () => unknown): string {
  try {
    work();
    return "ok";
  } catch (error) {
    return String((error as { code?: unknown }).code);
  }
}

/** The first decision alone, at `at`. */
const admits = (installed: Installed, route: string, hash: string | null, at = Date.now()) =>
  runInDurableObject(installed.stub, (instance: Installation) => codeIn(() => instance.gate.admitToken(route, hash, at)));

const tokenGate = (route: string, hash: string, values: { project?: string; account?: string; cookies?: Record<string, string> } = {}): GateInput => ({
  ...gateInputFor(route, values.cookies ?? {}, values),
  token: hash,
});

/** The second decision alone, as the work's own step asks it, without the first. */
const decides = (installed: Installed, gate: GateInput, at = Date.now()) =>
  runInDurableObject(installed.stub, async (instance: Installation) => {
    const caller = await instance.gate.identify(gate);
    return codeIn(() => instance.gate.decide(caller, at, [gate.route]));
  });

const admitted = (installed: Installed, gate: GateInput): Promise<Admitted> =>
  runInDurableObject(installed.stub, async (instance: Installation) => instance.gate.decide(await instance.gate.identify(gate), Date.now(), [gate.route]));

const actors = (installed: Installed) => runInDurableObject(installed.stub, (instance: Installation) => instance.testActors.map((actor) => structuredClone(actor)));
const lastUse = async (installed: Installed, id: string) =>
  (await query<{ at: number | null }>(installed, `SELECT last_used_at AS at FROM ${ACCESS_TOKENS_TABLE} WHERE id = ?`, id))[0]!.at;

/** Every table's rows as one text, to compare as a boolean: it holds hashes. */
const everything = (installed: Installed) =>
  runInDurableObject(installed.stub, (_instance, state) => {
    const sql = state.storage.sql;
    const tables = sql
      .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name")
      .toArray();
    return JSON.stringify(tables.map(({ name }) => [name, sql.exec(`SELECT * FROM ${name}`).toArray()]));
  });

/** Runs `work` with every console line kept in `lines`. */
async function logged<T>(lines: string[], work: () => Promise<T>): Promise<T> {
  const target = console as unknown as Record<string, unknown>;
  const methods = ["log", "info", "warn", "error", "debug", "trace"];
  const saved = methods.map((method) => [method, target[method]] as const);
  for (const method of methods) target[method] = (...args: unknown[]) => void lines.push(args.map((arg) => (arg instanceof Error ? `${arg.stack}` : String(JSON.stringify(arg)))).join(" "));
  try {
    return await work();
  } finally {
    for (const [method, value] of saved) target[method] = value;
  }
}

const requireTwoStep = (who: GateBrowser) => query(who.installed, `UPDATE ${USERS_TABLE} SET two_step_required = 1 WHERE id = ?`, who.accountId);
const setUpTwoStep = (who: GateBrowser) =>
  query(who.installed, `INSERT INTO ${TWO_STEP_TABLE} (account_id, secret_ciphertext, last_step, turned_on_at) VALUES (?, 'made-up', 0, 0)`, who.accountId);

interface World {
  installed: Installed;
  /** An administrator who is a member of no project. */
  admin: GateBrowser;
  /** Editor of P, Viewer of Q, no member of R. */
  sam: GateBrowser;
  p: string;
  q: string;
  r: string;
}

async function worldOf(name: string, wrap?: Wrap): Promise<World> {
  const admin = await gateAdministrator(`token-gate:${name}`, wrap);
  const { installed } = admin;
  const sam = await gateAccountOn(installed, { email: "sam@acme.test", name: "Sam Standard" });
  const p = await projectCreatedBy(admin, "Head office");
  const q = await projectCreatedBy(admin, "Warehouse");
  const r = await projectCreatedBy(admin, "Yard");
  await insertMembership(installed, { projectId: p, accountId: sam.accountId, role: "editor" });
  await insertMembership(installed, { projectId: q, accountId: sam.accountId, role: "viewer" });
  await setAgentAccess(installed, true);
  return { installed, admin, sam, p, q, r };
}

describe("Kind x owner x class", { timeout: 120_000 }, () => {
  let world: World;
  let owners: Record<string, GateBrowser>;
  beforeAll(async () => {
    world = await worldOf("table");
    const { installed, p } = world;
    owners = { "no member, an administrator": world.admin };
    for (const [owner, role, stored] of [
      ["Editor", "standard", "editor"],
      ["Viewer", "standard", "viewer"],
      ["no member", "standard", null],
      ["Editor, an administrator", "administrator", "editor"],
      ["Viewer, an administrator", "administrator", "viewer"],
    ] as const) {
      const who = await gateAccountOn(installed, { email: `${owner.replace(/\W+/g, "-").toLowerCase()}@acme.test`, name: owner, role });
      if (stored) await insertMembership(installed, { projectId: p, accountId: who.accountId, role: stored });
      owners[owner] = who;
    }
  }, 120_000);

  const TABLE: [string, "read" | "draft", string, string][] = [
    ["Editor", "read", "ok", "token_read_only"],
    ["Editor", "draft", "ok", "ok"],
    ["Viewer", "read", "ok", "token_read_only"],
    ["Viewer", "draft", "ok", "access_changed"],
    ["no member", "read", "project_not_found", "token_read_only"],
    ["no member", "draft", "project_not_found", "project_not_found"],
    ["Editor, an administrator", "read", "ok", "token_read_only"],
    ["Editor, an administrator", "draft", "ok", "ok"],
    ["Viewer, an administrator", "read", "ok", "token_read_only"],
    ["Viewer, an administrator", "draft", "ok", "access_changed"],
    ["no member, an administrator", "read", "project_not_found", "token_read_only"],
    ["no member, an administrator", "draft", "project_not_found", "project_not_found"],
  ];
  for (const [owner, kind, read, change] of TABLE) {
    it(`${owner}, ${kind}: read ${read}, draft change ${change}, person only and administrator only needs_a_person; by the routes and by the work's own decision`, async () => {
      const { installed, p } = world;
      const who = owners[owner]!;
      const made = await tokenOf(who, { kind });
      const authorization = bearer(made);
      const expected = { read, change, personOnly: "needs_a_person", administratorOnly: "needs_a_person" };
      expect({
        read: await reads(who, made, p),
        change: await changes(who, made, p),
        personOnly: await codeOf(send(installed, PERSON.path, { authorization, body: { accountId: who.accountId, projectId: p } })),
        administratorOnly: await codeOf(send(installed, `${ROUTES.projectMembers.path}?projectId=${p}`, { authorization })),
      }).toEqual(expected);
      expect({
        read: await decides(installed, tokenGate("testProjectRead", made.hash, { project: p })),
        change: await decides(installed, tokenGate("testProjectChange", made.hash, { project: p })),
        personOnly: await decides(installed, tokenGate("testPersonOnly", made.hash, { project: p, account: who.accountId })),
        administratorOnly: await decides(installed, tokenGate("projectMembers", made.hash, { project: p })),
      }).toEqual(expected);
    });
  }

  it("A person-only or administrator-only route never reaches its operation", async () => {
    const { installed, p, admin } = world;
    const asked = () => ["admit", "projectMembers", "createProject"].map((name) => installed.calls.get(name) ?? 0);
    const before = asked();
    const authorization = bearer(await tokenOf(admin));
    for (const [path, body] of [
      [PERSON.path, { accountId: admin.accountId, projectId: p }],
      [`${ROUTES.projectMembers.path}?projectId=${p}`, undefined],
      [ROUTES.projectCreate.path, { accountId: admin.accountId, name: "Made by an agent" }],
    ] as const) {
      expect(await codeOf(send(installed, path, { authorization, body })), path).toBe("needs_a_person");
    }
    expect(asked()).toEqual(before);
  });

  it("What the gate answers for a token: its owner via the token, the stored role, never every project, no session, its projects", async () => {
    const { installed, p } = world;
    const who = owners["Viewer, an administrator"]!;
    const all = await tokenOf(who);
    const chosen = await tokenOf(who, { projects: [p], name: "Chosen" });
    const answered = { role: "administrator", membership: "viewer", membershipRow: "viewer", seesAllProjects: false, session: null };
    const actor = (made: Token) => ({ accountId: who.accountId, name: who.name, via: { tokenId: made.id, tokenName: made.name } });
    expect(await admitted(installed, tokenGate("testProjectRead", all.hash, { project: p }))).toEqual({ ...answered, actor: actor(all), projects: "all" });
    expect(await admitted(installed, tokenGate("testProjectRead", chosen.hash, { project: p }))).toEqual({ ...answered, actor: actor(chosen), projects: [p] });
  });

  it("A use of the session where there is none is internal_error: the gate's helper, and an operation that uses it", async () => {
    const { installed, p } = world;
    const who = owners.Editor!;
    const made = await tokenOf(who);
    const byToken = await admitted(installed, tokenGate("testProjectRead", made.hash, { project: p }));
    const bySession = await admitted(installed, gateInputFor("testProjectRead", who.cookies, { project: p }));
    const code = await runInDurableObject(installed.stub, async (instance: Installation) => {
      expect(codeIn(() => instance.gate.sessionOf(byToken))).toBe("internal_error");
      expect(instance.gate.sessionOf(bySession) === bySession.session).toBe(true);
      instance.gate.decide = () => byToken;
      try {
        await instance.signIn.accountSessions({ gate: gateInputFor("account", {}) }, ["account"], Date.now());
        return "ok";
      } catch (error) {
        return String((error as { code?: unknown }).code);
      } finally {
        delete (instance.gate as { decide?: unknown }).decide;
      }
    });
    expect(code).toBe("internal_error");
  });
});

describe("Reach, the list and changes of access", { timeout: 120_000 }, () => {
  it("Reach: all; chosen with and without the project; chosen with nothing left; an unknown project; reading and changing alike", async () => {
    const { sam, p, q, r } = await worldOf("reach");
    const answers = async (made: Token, project: string) => [await reads(sam, made, project), await changes(sam, made, project)];
    const missing = ["project_not_found", "project_not_found"];
    const all = await tokenOf(sam);
    expect(await answers(all, p), "all").toEqual(["ok", "ok"]);
    expect(await answers(await tokenOf(sam, { projects: [p] }), p), "chosen with it").toEqual(["ok", "ok"]);
    expect(await answers(await tokenOf(sam, { projects: [q] }), p), "chosen without it").toEqual(missing);
    expect(await answers(await tokenOf(sam, { projects: [] }), p), "nothing left").toEqual(missing);
    expect(await answers(all, crypto.randomUUID()), "unknown").toEqual(missing);
    expect(await answers(await tokenOf(sam, { projects: [r] }), r), "chosen, not a member").toEqual(missing);
  });

  it("The real read of one project: its name within the reach, not found outside it", async () => {
    const { installed, sam, p, q } = await worldOf("record");
    const authorization = bearer(await tokenOf(sam, { kind: "read", projects: [p] }));
    const found = await send(installed, `${ROUTES.project.path}?id=${p}`, { authorization });
    expect([found.status, await found.json()]).toEqual([200, { id: p, name: "Head office" }]);
    expect(await codeOf(send(installed, `${ROUTES.project.path}?id=${q}`, { authorization }))).toBe("project_not_found");
  });

  it("The list: all; chosen; an administrator: only the reachable projects with their stored roles, canCreate false", async () => {
    const { installed, admin, sam, p, q, r } = await worldOf("list");
    const shown = ({ canCreate, projects }: ProjectsReply) => [canCreate, ...projects.map(({ id, role }) => [id, role])];
    expect(shown(await listOf(sam, await tokenOf(sam)))).toEqual([false, [p, "editor"], [q, "viewer"]]);
    expect(shown(await listOf(sam, await tokenOf(sam, { projects: [q, r] })))).toEqual([false, [q, "viewer"]]);
    expect(shown(await listOf(sam, await tokenOf(sam, { projects: [] })))).toEqual([false]);
    expect(shown(await listOf(admin, await tokenOf(admin)))).toEqual([false]);
    await insertMembership(installed, { projectId: r, accountId: admin.accountId, role: "viewer" });
    expect(shown(await listOf(admin, await tokenOf(admin)))).toEqual([false, [r, "viewer"]]);
    // The same administrator signed in: every project, and may create one, as before.
    const own = (await (await send(installed, ROUTES.projects.path, { cookies: admin.cookies })).json()) as ProjectsReply;
    expect([own.canCreate, own.projects.length]).toEqual([true, 3]);
  });

  it("Administrator added as a member, then removed: reached, then not found, on the next request", async () => {
    const { installed, admin, p } = await worldOf("administrator");
    const made = await tokenOf(admin);
    const member = { accountId: admin.accountId, projectId: p, memberId: admin.accountId };
    expect(await reads(admin, made, p)).toBe("project_not_found");
    expect((await post(installed.env, ROUTES.projectMemberAdd.path, { ...member, role: "editor" }, { cookies: admin.cookies })).status).toBe(200);
    expect([await reads(admin, made, p), await changes(admin, made, p)]).toEqual(["ok", "ok"]);
    expect((await post(installed.env, ROUTES.projectMemberRemove.path, { ...member, version: 1 }, { cookies: admin.cookies })).status).toBe(200);
    expect([await reads(admin, made, p), await changes(admin, made, p)]).toEqual(["project_not_found", "project_not_found"]);
    expect((await listOf(admin, made)).projects).toEqual([]);
  });

  it("Joined later; left; Editor to Viewer; demoted; deactivated: decided by the new state on the next request", async () => {
    const { installed, admin, sam, p, r } = await worldOf("changes");
    const byAdmin = (path: string, body: Record<string, unknown>) => post(installed.env, path, { accountId: admin.accountId, ...body }, { cookies: admin.cookies });
    const made = await tokenOf(sam);
    const memberId = sam.accountId;
    expect(await reads(sam, made, r)).toBe("project_not_found");
    expect((await byAdmin(ROUTES.projectMemberAdd.path, { projectId: r, memberId, role: "viewer" })).status).toBe(200);
    expect(await reads(sam, made, r), "joined later").toBe("ok");
    expect((await byAdmin(ROUTES.projectMemberRemove.path, { projectId: r, memberId, version: 1 })).status).toBe(200);
    expect(await reads(sam, made, r), "left").toBe("project_not_found");

    expect(await changes(sam, made, p)).toBe("ok");
    expect((await byAdmin(ROUTES.projectMemberRole.path, { projectId: p, memberId, role: "viewer", version: 1 })).status).toBe(200);
    expect([await reads(sam, made, p), await changes(sam, made, p)], "Editor to Viewer").toEqual(["ok", "access_changed"]);

    const ada = await gateAccountOn(installed, { email: "ada@acme.test", name: "Ada Admin", role: "administrator" });
    await insertMembership(installed, { projectId: p, accountId: ada.accountId, role: "editor" });
    const adas = await tokenOf(ada);
    const reached = async () => [await changes(ada, adas, p), (await listOf(ada, adas)).projects.map(({ id }) => id)];
    expect(await reached()).toEqual(["ok", [p]]);
    expect((await byAdmin(ROUTES.accountRole.path, { userId: ada.accountId, role: "standard", version: 1 })).status).toBe(200);
    expect(await reached(), "demoted: the stored role, as before").toEqual(["ok", [p]]);

    expect((await byAdmin(ROUTES.accountDeactivate.path, { userId: sam.accountId, version: 1 })).status).toBe(200);
    expect(await reads(sam, made, p), "deactivated").toBe("token_not_accepted");
  });
});

describe("Changed between admitToken and the work", { timeout: 120_000 }, () => {
  it("revoked, expired, dropped from the list, removed, made a Viewer, turned off, owner inactive or owing set-up: refused by the second decision; nothing written", async () => {
    let between: (() => Promise<unknown>) | null = null;
    const { installed, sam, p } = await worldOf("between", async (name, _init, forward) => {
      if (name === "admit" && between) await between();
      return forward();
    });
    const cases: [string, string, (made: Token) => Promise<unknown>][] = [
      ["revoked", "token_not_accepted", ({ id }) => query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = 1, ended_reason = 'owner' WHERE id = ?`, id)],
      ["expired", "token_not_accepted", ({ id }) => query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET expires_at = 1 WHERE id = ?`, id)],
      ["dropped from the list", "project_not_found", ({ id }) => query(installed, `DELETE FROM ${ACCESS_TOKEN_PROJECTS_TABLE} WHERE token_id = ?`, id)],
      ["removed", "project_not_found", () => insertMembership(installed, { projectId: p, accountId: sam.accountId, role: null })],
      ["made a Viewer", "access_changed", () => insertMembership(installed, { projectId: p, accountId: sam.accountId, role: "viewer" })],
      ["turned off", "agent_access_off", () => setAgentAccess(installed, false)],
      ["owner inactive", "token_not_accepted", () => query(installed, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, sam.accountId)],
      ["owing set-up", "two_step_setup_required", () => requireTwoStep(sam)],
    ];
    for (const [what, code, change] of cases) {
      const made = await tokenOf(sam, { projects: [p] });
      expect(await changes(sam, made, p), `${what}: before`).toBe("ok");
      const calls = installed.calls.get("admit") ?? 0;
      const recorded = (await actors(installed)).length;
      let rows = "";
      between = async () => {
        await change(made);
        rows = await everything(installed);
      };
      expect(await changes(sam, made, p), what).toBe(code);
      between = null;
      expect(installed.calls.get("admit"), `${what}: the work was asked`).toBe(calls + 1);
      expect((await everything(installed)) === rows, `${what}: nothing written`).toBe(true);
      expect((await actors(installed)).length, what).toBe(recorded);
      await setAgentAccess(installed, true);
      await insertMembership(installed, { projectId: p, accountId: sam.accountId, role: "editor" });
      await query(installed, `UPDATE ${USERS_TABLE} SET active = 1, two_step_required = 0 WHERE id = ?`, sam.accountId);
    }
  });
});

describe("Which tokens are accepted", { timeout: 120_000 }, () => {
  it("Agent access off, on: 403 for a valid, an unknown and a malformed token alike; then the valid one works", async () => {
    const { installed, sam } = await worldOf("off");
    const made = await tokenOf(sam);
    await setAgentAccess(installed, false);
    expect(await lists(sam, made)).toBe("agent_access_off");
    expect(await lists(sam, { token: newAccessToken() })).toBe("agent_access_off");
    expect(await codeOf(send(installed, ROUTES.projects.path, { authorization: "Bearer" })), "malformed").toBe("agent_access_off");
    expect(await decides(installed, tokenGate("projects", made.hash)), "the second decision").toBe("agent_access_off");
    await setAgentAccess(installed, true);
    expect([await lists(sam, made), await lists(sam, { token: newAccessToken() })]).toEqual(["ok", "token_not_accepted"]);
  });

  it("Never saved: agent access is off", async () => {
    const admin = await gateAdministrator("token-gate:never-saved");
    expect(await lists(admin, await tokenOf(admin))).toBe("agent_access_off");
  });

  it("Expiry: works one millisecond before, refused at the time, by both decisions", async () => {
    const { installed, sam } = await worldOf("expiry");
    const expiresAt = Date.now() + DAY;
    const { hash } = await tokenOf(sam, { expiresAt });
    for (const [at, code] of [
      [expiresAt - 1, "ok"],
      [expiresAt, "token_not_accepted"],
    ] as const) {
      expect([await admits(installed, "projects", hash, at), await decides(installed, tokenGate("projects", hash), at)]).toEqual([code, code]);
    }
  });

  it("Malformed, unknown, expired, revoked and an owner not active: the same reply, byte for byte, with WWW-Authenticate: Bearer", async () => {
    const { installed, sam } = await worldOf("same-reply");
    const { token } = await tokenOf(sam);
    const expired = await tokenOf(sam, { expiresAt: Date.now() - 1 });
    const revoked = await tokenOf(sam);
    await query(installed, `UPDATE ${ACCESS_TOKENS_TABLE} SET hash = NULL, ended_at = 1, ended_reason = 'owner' WHERE id = ?`, revoked.id);
    const lee = await gateAccountOn(installed, { email: "lee@acme.test", name: "Lee Left" });
    const inactive = await tokenOf(lee);
    await query(installed, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, lee.accountId);
    const sent: [string, string | string[]][] = [
      ["unknown", bearer({ token: newAccessToken() })],
      ["expired", bearer(expired)],
      ["revoked", bearer(revoked)],
      ["an owner not active", bearer(inactive)],
      ["42 characters", `Bearer ${token.slice(0, -1)}`],
      ["44 characters", `Bearer ${token}a`],
      ["another prefix", `Bearer ssau_${token.slice(5)}`],
      ["the prefix in capitals", `Bearer SSAT_${token.slice(5)}`],
      ["a space in it", `Bearer ${token.slice(0, 20)} ${token.slice(20)}`],
      ["something after it", `Bearer ${token} x`],
      ["two headers", [`Bearer ${token}`, `Bearer ${token}`]],
      ["two headers, the first empty", ["Bearer", `Bearer ${token}`]],
      ["an empty value", "Bearer"],
      ["a value not shaped as ours", "Bearer something"],
    ];
    const first = JSON.stringify(await wholeReply(await send(installed, ROUTES.projects.path, { authorization: sent[0]![1] })));
    for (const [what, authorization] of sent) {
      const response = await send(installed, ROUTES.projects.path, { authorization });
      expect([response.status, response.headers.get("www-authenticate")], what).toEqual([401, "Bearer"]);
      expect(JSON.stringify(await wholeReply(response)) === first, what).toBe(true);
    }
    expect(await decides(installed, tokenGate("projects", inactive.hash)), "the second decision, an owner not active").toBe("token_not_accepted");
    expect(await decides(installed, tokenGate("projects", randomHex(32))), "the second decision, unknown").toBe("token_not_accepted");
  });

  it("No other refusal carries WWW-Authenticate: a person needed, signed out, access off", async () => {
    const { installed, sam, p } = await worldOf("challenge");
    const authorization = bearer(await tokenOf(sam));
    const person = await send(installed, PERSON.path, { authorization, body: { accountId: sam.accountId, projectId: p } });
    const signedOut = await send(installed, ROUTES.projects.path);
    await setAgentAccess(installed, false);
    const off = await send(installed, ROUTES.projects.path, { authorization });
    const seen = [person, signedOut, off].map((response) => [response.status, response.headers.has("www-authenticate")]);
    expect(seen).toEqual([[403, false], [401, false], [403, false]]);
  });
});

describe("What counts as carrying a token", { timeout: 120_000 }, () => {
  it("Other ways: in a cookie, a body, another scheme: signed out; Basic beside a session: ignored; bearer in any letter case: works", async () => {
    const { installed, sam, p } = await worldOf("other-ways");
    const { token } = await tokenOf(sam);
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    expect(await codeOf(send(installed, readPath(p), { cookies: { [sessionCookieName(identifier)]: token } })), "a session's cookie").toBe("not_signed_in");
    expect(await codeOf(send(installed, readPath(p), { cookies: { token } })), "another cookie").toBe("not_signed_in");
    const body = { projectId: p, actor: { accountId: token, name: token } };
    expect(await codeOf(send(installed, CHANGE.path, { body, fromApp: true })), "a body").toBe("not_signed_in");
    for (const scheme of ["Basic", "Token", "Bearerx", "Bearer:"]) {
      expect(await codeOf(send(installed, readPath(p), { authorization: `${scheme} ${token}` })), scheme).toBe("not_signed_in");
    }
    expect(await codeOf(send(installed, readPath(p), { authorization: token })), "no scheme").toBe("not_signed_in");
    expect(await codeOf(send(installed, readPath(p), { authorization: `Basic ${token}`, cookies: sam.cookies })), "Basic beside a session").toBe("ok");
    for (const scheme of ["bearer", "BEARER", "bEaReR", "Bearer  "]) expect(await codeOf(send(installed, readPath(p), { authorization: `${scheme} ${token}` })), scheme).toBe("ok");
  });

  it("A session cookie and a token of ours: live, dead, another installation's refused; a marker or pending cookie alone, the token works", async () => {
    const { installed, sam } = await worldOf("both");
    const authorization = bearer(await tokenOf(sam));
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    const own = sessionCookieName(identifier);
    const dead = { [own]: (await signedIn(installed.env, sam.email, GATE_PASSWORD))[own]! };
    expect((await signOut(installed.env, { cookies: dead })).status).toBe(200);
    const many = { [own]: newSessionToken(), ...Object.fromEntries(Array.from({ length: 70 }, () => [markerCookieName(randomHex(16)), "x"])) };
    const sent = (cookies: Record<string, string>, value = authorization) => codeOf(send(installed, ROUTES.projects.path, { authorization: value, cookies }));
    const calls = installed.calls.get("admitToken") ?? 0;
    expect(await sent(sam.cookies), "live").toBe("session_and_token");
    expect(await sent(dead), "dead").toBe("session_and_token");
    expect(await sent({ [sessionCookieName(randomHex(16))]: newSessionToken() }), "another installation's").toBe("session_and_token");
    expect(await sent({ [own]: "" }), "empty").toBe("session_and_token");
    expect(await sent({ [own]: "x".repeat(600) }), "longer than any that is passed on").toBe("session_and_token");
    expect(await sent(many), "before more cookies than are passed on").toBe("session_and_token");
    expect(await sent(sam.cookies, "Bearer ssat_"), "a value that only starts like ours").toBe("session_and_token");
    expect(installed.calls.get("admitToken") ?? 0, "the object was not asked").toBe(calls);
    expect(await sent({ [markerCookieName(identifier)]: "x" }), "a marker").toBe("ok");
    expect(await sent({ [pendingCookieName(identifier)]: newSessionToken() }), "a pending sign-in").toBe("ok");
    expect(await sent({ theme: "dark" }), "a cookie that is not ours").toBe("ok");
  });

  it("Origin: a token request with another Origin and no app header works; a session request the same is origin_refused", async () => {
    const { installed, sam, p } = await worldOf("origin");
    const body = { projectId: p };
    expect(await codeOf(send(installed, CHANGE.path, { authorization: bearer(await tokenOf(sam)), body, origin: ELSEWHERE }))).toBe("ok");
    expect(await codeOf(send(installed, CHANGE.path, { cookies: sam.cookies, body, origin: ELSEWHERE }))).toBe("origin_refused");
  });

  it("A made-up bearer on a session's change from another origin: like ours, session_and_token; another, origin_refused", async () => {
    const { installed, sam, p } = await worldOf("made-up");
    const from = (authorization: string) => codeOf(send(installed, CHANGE.path, { authorization, cookies: sam.cookies, body: { projectId: p }, origin: ELSEWHERE }));
    expect(await from(bearer({ token: newAccessToken() }))).toBe("session_and_token");
    expect(await from("Bearer made-up")).toBe("origin_refused");
    expect(await from("Bearer")).toBe("origin_refused");
    expect(await actors(installed)).toEqual([]);
  });

  it("A proxy's own bearer beside a live session: a read and a change work as without it; without a session cookie, agent_access_off or token_not_accepted", async () => {
    const { installed, sam, p } = await worldOf("proxy");
    const authorization = "Bearer header.payload.signature";
    const read = (cookies = {}) => codeOf(send(installed, readPath(p), { authorization, cookies }));
    expect(await read(sam.cookies)).toBe("ok");
    expect(await codeOf(send(installed, CHANGE.path, { authorization, cookies: sam.cookies, body: { projectId: p }, fromApp: true }))).toBe("ok");
    expect(await actors(installed)).toEqual([{ accountId: sam.accountId, name: sam.name, via: null }]);
    expect(await read()).toBe("token_not_accepted");
    await setAgentAccess(installed, false);
    expect([await read(), await read(sam.cookies)]).toEqual(["agent_access_off", "ok"]);
  });

  it("A public route reads no token: an unknown one changes nothing, and a session read beside one stays signed in", async () => {
    const { installed, sam } = await worldOf("public");
    const signedInWith = async (sent: Sent) => ((await (await send(installed, ROUTES.session.path, sent)).json()) as { signedIn: boolean }).signedIn;
    const authorization = bearer({ token: newAccessToken() });
    expect([await signedInWith({ authorization }), await signedInWith({ authorization, cookies: sam.cookies })]).toEqual([false, true]);
    expect(installed.calls.get("admitToken") ?? 0).toBe(0);
  });

  it("A token request is never a use of a session; a session's is (the test route counts as use for this test)", async () => {
    const { installed, sam, p } = await worldOf("no-use");
    const route = CHANGE as { countsAsUse?: boolean };
    const uses = () => installed.calls.get("recordUse") ?? 0;
    const declared = route.countsAsUse;
    route.countsAsUse = true;
    try {
      const before = uses();
      expect(await changes(sam, await tokenOf(sam), p)).toBe("ok");
      expect(uses()).toBe(before);
      expect(await codeOf(send(installed, CHANGE.path, { cookies: sam.cookies, body: { projectId: p }, fromApp: true }))).toBe("ok");
      expect(uses()).toBe(before + 1);
    } finally {
      route.countsAsUse = declared;
    }
  });
});

describe("Query string", { timeout: 120_000 }, () => {
  const encoded = (text: string) => [...text].map((character) => `%${character.charCodeAt(0).toString(16)}`).join("");
  const marked = [`x=ssat_${"a".repeat(43)}`, "x=ssat_", "ssat_made-up=1", "ssat_", `x=${encoded("ssat_x")}`, `${encoded("ssat_x")}=1`, "a=1&b=2&x=ssat_x"];

  it("A value or a name that starts with ssat_, also percent-encoded, on a gated, a public and an unknown address, /api/reviews, /mcp/x and the like: token_in_address, whatever else applies, logged nowhere", async () => {
    const { installed, sam } = await worldOf("query");
    const before = [...installed.calls];
    const paths = [ROUTES.projects.path, ROUTES.session.path, "/api/v1/nothing-here", "/api", "/api/reviews", "/api/reviews/x", "/mcp", "/mcp/x", "/.well-known", "/.well-known/x"];
    const lines: string[] = [];
    await logged(lines, async () => {
      for (const path of paths) for (const search of marked) expect(await codeOf(send(installed, `${path}?${search}`, { cookies: sam.cookies })), path).toBe("token_in_address");
      expect(await codeOf(send(installed, `${ROUTES.projects.path}?x=ssat_x`, { body: {} })), "1, 2: another method").toBe("token_in_address");
      expect(await codeOf(send(installed, `${ROUTES.projects.path}?x=ssat_x`, { cf: { tlsVersion: "" } })), "plain HTTP").toBe("token_in_address");
    });
    expect(lines).toEqual([]);
    expect([...installed.calls], "the object was not asked").toEqual(before);
    const overTls = await send(installed, `${ROUTES.projects.path}?x=ssat_x`, { cf: { tlsVersion: "TLSv1.3" } });
    expect([overTls.status, overTls.headers.has("strict-transport-security")]).toEqual([400, true]);
  });

  it("?x=my-ssat_, another letter case, a value encoded twice: not one; a page of the app is not checked", async () => {
    const { installed } = await worldOf("query-others");
    for (const search of ["x=my-ssat_", "my-ssat_=1", "x=SSAT_x", "x=%2573sat_x"]) {
      expect(await codeOf(send(installed, `${ROUTES.session.path}?${search}`)), search).toBe("invalid_input");
      expect(await codeOf(send(installed, `/mcp/x?${search}`)), search).toBe("not_found");
    }
    const page = await send(installed, "/apiary?x=ssat_x");
    expect((await page.text()).includes("token_in_address")).toBe(false);
  });
});

describe("Two-step owed", { timeout: 120_000 }, () => {
  const everyClass = (who: GateBrowser, p: string): [string, unknown][] => [
    [ROUTES.projects.path, undefined],
    [`${ROUTES.project.path}?id=${p}`, undefined],
    [CHANGE.path, { projectId: p }],
    [PERSON.path, { accountId: who.accountId, projectId: p }],
    [`${ROUTES.projectMembers.path}?projectId=${p}`, undefined],
    // The routes of set-up itself, open to a session that owes it.
    [ROUTES.twoStepState.path, undefined],
    [ROUTES.twoStepStart.path, {}],
    [ROUTES.sessionUse.path, {}],
  ];
  for (const source of ["the account's flag", "the setting"] as const) {
    it(`by ${source}: two_step_setup_required on any route; works after set-up`, async () => {
      const { installed, admin, sam, p } = await worldOf(`owed by ${source}`);
      const made = await tokenOf(sam);
      expect(await changes(sam, made, p)).toBe("ok");
      if (source === "the account's flag") await requireTwoStep(sam);
      else {
        await setUpTwoStep(admin);
        const values = { accountId: admin.accountId, version: 1, sessionIdleMinutes: 480, invitationDays: 7, standardUsersCreate: false, requireTwoStep: true };
        expect((await post(installed.env, ROUTES.settingsSignIn.path, values, { cookies: admin.cookies })).status).toBe(200);
      }
      for (const [path, body] of everyClass(sam, p)) expect(await codeOf(send(installed, path, { authorization: bearer(made), body })), path).toBe("two_step_setup_required");
      expect(await decides(installed, tokenGate("projects", made.hash)), "the second decision").toBe("two_step_setup_required");
      await setUpTwoStep(sam);
      expect([await lists(sam, made), await changes(sam, made, p)]).toEqual(["ok", "ok"]);
    });
  }
});

describe("Actor and last use", { timeout: 120_000 }, () => {
  it("Actor (19): a draft change records the owner's name then, via the token; after a rename, the new name on the next", async () => {
    const { installed, sam, p } = await worldOf("actor");
    const made = await tokenOf(sam, { name: "Claude on my laptop" });
    const via = { tokenId: made.id, tokenName: "Claude on my laptop" };
    const response = await send(installed, CHANGE.path, { authorization: bearer(made), body: { projectId: p, actor: { accountId: "someone", name: "Someone" } } });
    expect([response.status, await response.json()]).toEqual([200, { actor: { accountId: sam.accountId, name: "Sam Standard", via } }]);
    expect((await post(installed.env, ROUTES.accountName.path, { accountId: sam.accountId, name: "Sam Renamed" }, { cookies: sam.cookies })).status).toBe(200);
    expect(await changes(sam, made, p)).toBe("ok");
    expect(await actors(installed)).toEqual(["Sam Standard", "Sam Renamed"].map((name) => ({ accountId: sam.accountId, name, via })));
  });

  it("Last use: three requests within a minute, one after: written twice", async () => {
    const { installed, sam } = await worldOf("last-use");
    const { id, hash } = await tokenOf(sam);
    const at = Date.now();
    const seen: (number | null)[] = [await lastUse(installed, id)];
    for (const time of [at, at + 1000, at + 59_999, at + 60_000]) {
      expect(await admits(installed, "projects", hash, time)).toBe("ok");
      seen.push(await lastUse(installed, id));
    }
    expect(seen).toEqual([null, at, at, at, at + 60_000]);
  });

  it("Last use: written by a request through the router, for that token alone, also by one admitted and then refused for its project; not by one admitToken refuses, nor by the second decision", async () => {
    const { installed, sam, p } = await worldOf("last-use-route");
    const [made, other] = [await tokenOf(sam, { kind: "read" }), await tokenOf(sam)];
    expect(await changes(sam, made, p)).toBe("token_read_only");
    expect(await decides(installed, tokenGate("projects", made.hash))).toBe("ok");
    expect(await lastUse(installed, made.id)).toBeNull();
    const before = Date.now();
    expect(await lists(sam, made)).toBe("ok");
    expect(await lastUse(installed, made.id)).toBeGreaterThanOrEqual(before);
    expect(await lastUse(installed, other.id)).toBeNull();
    expect(await reads(sam, other, crypto.randomUUID())).toBe("project_not_found");
    expect(await lastUse(installed, other.id)).toBeGreaterThanOrEqual(before);
  });
});

describe("The order of refusals (D-7), pair by pair", { timeout: 120_000 }, () => {
  // Steps 6 (the limits), 11 and 14 (operation identifiers) are builds 7 and 8. A route is of one class, so steps 8
  // and 9 never both apply: 7 and 9, and 8 and 10, are asked as neighbours. Steps 1 and 2 are in "Query string".
  it("2 before 3, 3 before 4, 4 before 5, 5 before 7, 7 before 8 and 9, 8 and 9 before 10, 9 and 10 before 12, 12 before 13", async () => {
    const { installed, sam, p, q } = await worldOf("order");
    const live = await tokenOf(sam);
    const readOnly = await tokenOf(sam, { kind: "read" });
    const expired = await tokenOf(sam, { expiresAt: Date.now() - 1 });
    const code = (path: string, made: Pick<Token, "token">, sent: Sent = {}) => codeOf(send(installed, path, { authorization: bearer(made), ...sent }));

    expect(await code("/api/v1/nothing-here", live, { cookies: sam.cookies }), "2, 3").toBe("not_found");
    expect(await code(ROUTES.project.path, live, { cookies: sam.cookies, method: "DELETE" }), "2, 3").toBe("method_not_allowed");
    expect(await code(PERSON.path, live, { body: { wrong: true } }), "8, 10").toBe("needs_a_person");
    expect(await code(CHANGE.path, readOnly, { body: { wrong: true } }), "9, 10").toBe("token_read_only");
    const unknown = crypto.randomUUID();
    expect(await decides(installed, tokenGate("testProjectChange", readOnly.hash, { project: unknown })), "9, 12").toBe("token_read_only");
    expect(await code(CHANGE.path, live, { body: { projectId: unknown, wrong: true } }), "10, 12").toBe("invalid_input");
    expect(await changes(sam, await tokenOf(sam, { projects: [p] }), q), "12, 13").toBe("project_not_found");
    expect(await changes(sam, live, q), "13 alone").toBe("access_changed");

    await requireTwoStep(sam);
    expect(await lists(sam, expired), "5, 7").toBe("token_not_accepted");
    expect(await decides(installed, tokenGate("projects", expired.hash)), "5, 7").toBe("token_not_accepted");
    await query(installed, `UPDATE ${USERS_TABLE} SET active = 0 WHERE id = ?`, sam.accountId);
    expect(await lists(sam, live), "5, 7: an owner not active who owes set-up").toBe("token_not_accepted");
    expect(await decides(installed, tokenGate("projects", live.hash)), "5, 7: the same").toBe("token_not_accepted");
    await query(installed, `UPDATE ${USERS_TABLE} SET active = 1 WHERE id = ?`, sam.accountId);
    expect(await code(PERSON.path, live, { body: {} }), "7, 8").toBe("two_step_setup_required");
    expect(await decides(installed, tokenGate("testPersonOnly", live.hash, { project: p, account: sam.accountId })), "7, 8").toBe("two_step_setup_required");
    expect(await changes(sam, readOnly, p), "7, 9").toBe("two_step_setup_required");
    expect(await decides(installed, tokenGate("testProjectChange", readOnly.hash, { project: p })), "7, 9").toBe("two_step_setup_required");

    await setAgentAccess(installed, false);
    expect(await code(ROUTES.projects.path, live, { cookies: sam.cookies }), "3, 4").toBe("session_and_token");
    expect(await lists(sam, { token: newAccessToken() }), "4, 5").toBe("agent_access_off");
    expect(await decides(installed, tokenGate("projects", randomHex(32))), "4, 5").toBe("agent_access_off");
  });
});

describe("The wiring", { timeout: 120_000 }, () => {
  it("A gate input with both a token and cookies, of any name, or that disagrees with the operation or the route: internal_error, nothing written", async () => {
    const { installed, sam, p } = await worldOf("wiring");
    const { hash } = await tokenOf(sam);
    const before = await everything(installed);
    for (const cookies of [sam.cookies, { other: "x" }]) expect(await decides(installed, tokenGate("testProjectRead", hash, { project: p, cookies }))).toBe("internal_error");
    expect(await decides(installed, tokenGate("testProjectRead", hash)), "no project").toBe("internal_error");
    const other = await runInDurableObject(installed.stub, async (instance: Installation) => {
      const caller = await instance.gate.identify(tokenGate("projects", hash));
      return codeIn(() => instance.gate.decide(caller, Date.now(), ["project"]));
    });
    expect(other, "another operation's route").toBe("internal_error");
    for (const route of [ROUTES.session.id, "testReviewerLink", "testUpdateSecret", "testUnclassified", "nothing"]) expect(await admits(installed, route, hash), route).toBe("internal_error");
    expect((await everything(installed)) === before).toBe(true);
  });

  it("The object gets the token's hash, the route and the address key, then a gate input with the hash and no cookies; never the token; nothing is logged", async () => {
    const sent: { name: string; body: string }[] = [];
    const { installed, sam, p } = await worldOf("sent", (name, init, forward) => {
      sent.push({ name, body: String(init?.body) });
      return forward();
    });
    const made = await tokenOf(sam);
    const identifier = await runInDurableObject(installed.stub, (instance: Installation) => instance.signIn.identifier());
    sent.length = 0;
    const lines: string[] = [];
    await logged(lines, async () => {
      const headers = { authorization: bearer(made), cookie: `${markerCookieName(identifier)}=x`, "cf-connecting-ip": "2001:db8:1:2:3::4" };
      expect((await handleRequest(new Request(ORIGIN + readPath(p), { headers }), installed.env)).status).toBe(200);
      expect(await lists(sam, { token: `${made.token}a` })).toBe("token_not_accepted");
    });
    expect(lines.length).toBe(0);
    expect(sent.map(({ name }) => name)).toEqual(["admitToken", "admit", "admitToken"]);
    expect(sent.some(({ body }) => body.includes(made.token.slice(5)))).toBe(false);
    const [first, second, malformed] = sent.map(({ body }) => JSON.parse(body) as Record<string, unknown>);
    const gate = second!.gate as GateInput;
    expect([first!.token === made.hash, gate.token === made.hash, malformed!.token === null]).toEqual([true, true, true]);
    expect({ ...first, token: "" }).toEqual({ token: "", route: "testProjectRead", address: "2001:db8:1:2::/64" });
    expect({ ...gate, token: "" }).toEqual({ route: "testProjectRead", cookies: {}, token: "", project: p, account: null });
  });

  it("admitToken is never sent again after a bare reset, and the handler does not run", async () => {
    const { installed, sam } = await worldOf("reset", async (name, _init, forward) => {
      const response = await forward();
      if (name !== "admitToken") return response;
      await response.arrayBuffer();
      throw Object.assign(new Error("Durable Object reset because its code was updated."), { durableObjectReset: true });
    });
    const made = await tokenOf(sam);
    const lines: string[] = [];
    expect(await logged(lines, () => lists(sam, made))).toBe("internal_error");
    expect(["admitToken", "listProjects"].map((name) => installed.calls.get(name) ?? 0)).toEqual([1, 0]);
    expect(lines.some((line) => line.includes(made.token) || line.includes(made.hash))).toBe(false);
  });

  it("An answer of admitToken that is not its admission stops the request", async () => {
    const { installed, sam } = await worldOf("no-admission", async (name, _init, forward) => {
      const response = await forward();
      return name === "admitToken" ? Response.json({ value: null }) : response;
    });
    expect(await lists(sam, await tokenOf(sam))).toBe("internal_error");
    expect(installed.calls.get("listProjects") ?? 0).toBe(0);
  });
});

describe("The refusals", () => {
  it("are wording.md's", () => {
    expect(REFUSALS).toMatchObject({
      token_in_address: {
        status: 400,
        message: "An access token was sent in the address. Send it in the Authorization header only, and revoke this one: addresses may be kept in logs.",
      },
      session_and_token: { status: 400, message: "This request carries both a signed-in session and an access token. Send only one of them." },
      agent_access_needs_https: {
        status: 409,
        message: "Agent access needs a public address that starts with https://. Change the public address first. Nothing was changed.",
      },
      token_not_accepted: { status: 401, message: "This access token is not accepted." },
      needs_a_person: { status: 403, message: "This needs a person. The token's owner can do it in Site Survey Design." },
      token_read_only: { status: 403, message: "This access token can only read. Nothing was changed." },
    });
  });
});
