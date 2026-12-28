import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { ACCESS_TOKEN_PREFIX } from "../shared/accessTokens";
import { COOKIE_PREFIX, newSessionToken } from "../server/auth/session";
import type { Env } from "../server/env";
import { handleRequest } from "../server/index";
import type { Installation } from "../server/installation/Installation";
import { gateAdministrator, ORIGIN } from "./signin-helpers";
import { bearer, send, setAgentAccess, tokenOf } from "./token-helpers";

// SCRUM-286: HEAD on a GET route takes the GET route's whole path and answers its status and headers without a body.

/** What a reply says, without its body. `head` also proves it has none. */
async function said(response: Response) {
  return { status: response.status, headers: Object.fromEntries(response.headers), cookies: response.headers.getSetCookie() };
}

async function bothOf(ask: (method: "GET" | "HEAD") => Promise<Response>, what: string) {
  const got = await ask("GET");
  const head = await ask("HEAD");
  expect(await said(head), what).toEqual(await said(got));
  expect(head.body, what).toBeNull();
  return got;
}

const request = (path: string, init: RequestInit & { cf?: Record<string, unknown> } = {}, target: Env = env as unknown as Env) =>
  handleRequest(new Request(ORIGIN + path, init), target);

describe("HEAD on a GET route", () => {
  it("answers a public read's status and headers with no body", async () => {
    for (const path of [ROUTES.status.path, ROUTES.setupState.path]) {
      expect((await bothOf((method) => request(path, { method }), path)).status).toBe(200);
    }
  });

  it("goes through the access checks, for a session and for none, with the cookies a GET sets", async () => {
    const admin = await gateAdministrator("head:session");
    const cookie = Object.entries(admin.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const paths = [ROUTES.account.path, ROUTES.projects.path, ROUTES.session.path, `${ROUTES.project.path}?id=${crypto.randomUUID()}`];
    for (const path of paths) {
      await bothOf((method) => request(path, { method, headers: { cookie } }, admin.installed.env), path);
      await bothOf((method) => request(path, { method }, admin.installed.env), `${path} with no session`);
    }
    expect((await request(ROUTES.account.path, { method: "HEAD" }, admin.installed.env)).status).toBe(REFUSALS.not_signed_in.status);
    // A cookie that names nothing is cleared by a GET, and so by a HEAD.
    // This installation's session cookie, with a token that is no session's.
    const own = Object.keys(admin.cookies).find((name) => admin.cookies[name] !== "" && name.startsWith(COOKIE_PREFIX))!;
    const stale = `${own}=${newSessionToken()}`;
    const cleared = await bothOf((method) => request(ROUTES.session.path, { method, headers: { cookie: stale } }, admin.installed.env), "a stale cookie");
    expect(cleared.headers.getSetCookie().length).toBeGreaterThan(0);
  });

  it("is no use of the session, and calls the object only as GET does", async () => {
    const admin = await gateAdministrator("head:no-use");
    const cookie = Object.entries(admin.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const lastUses = () =>
      runInDurableObject(admin.installed.stub, (_instance: Installation, state) => state.storage.sql.exec("SELECT last_used_at FROM sessions").toArray());
    const before = await lastUses();
    admin.installed.calls.clear();
    await request(ROUTES.account.path, { method: "GET", headers: { cookie } }, admin.installed.env);
    const calls = new Map(admin.installed.calls);
    admin.installed.calls.clear();
    await request(ROUTES.account.path, { method: "HEAD", headers: { cookie } }, admin.installed.env);
    expect(admin.installed.calls).toEqual(calls);
    expect(await lastUses()).toEqual(before);
  });

  it("is admitted, counted and refused for an access token as GET is", async () => {
    const admin = await gateAdministrator("head:token");
    await setAgentAccess(admin.installed, true);
    const token = await tokenOf(admin);
    admin.installed.calls.clear();
    const got = await bothOf((method) => send(admin.installed, ROUTES.projects.path, { authorization: bearer(token), method }), "a token");
    expect(got.status).toBe(200);
    expect(admin.installed.calls.get("admitToken")).toBe(2);
    await bothOf((method) => send(admin.installed, ROUTES.account.path, { authorization: bearer(token), method }), "a route no token may use");
    await bothOf((method) => send(admin.installed, ROUTES.projects.path, { authorization: "Bearer nonsense", method }), "a token not accepted");
  });

  it("refuses bad input as GET does, with no body", async () => {
    const reply = await bothOf((method) => request(`${ROUTES.status.path}?unknown=1`, { method }), "unknown parameter");
    expect(reply.status).toBe(400);
  });

  it("has no body for the refusals made before any route, or for a failure", async () => {
    const cases: [string, number, RequestInit & { cf?: Record<string, unknown> }, Env?][] = [
      ["/api/v1/nothing", 404, {}],
      ["/api", 404, {}],
      ["/api/reviews", 404, {}],
      [`${ROUTES.status.path}?x=${ACCESS_TOKEN_PREFIX}abc`, 400, {}],
      [ROUTES.status.path, 403, { cf: { tlsVersion: "" } }],
      ["/signin", 308, { cf: { tlsVersion: "" } }],
    ];
    for (const [path, status, init] of cases) {
      // Plain HTTP is Cloudflare's empty TLS version on an http: address.
      const target = (init.cf ? ORIGIN.replace("https:", "http:") : ORIGIN) + path;
      const head = await handleRequest(new Request(target, { ...init, method: "HEAD" } as RequestInit), env as unknown as Env);
      expect(head.status, path).toBe(status);
      expect(head.body, path).toBeNull();
    }
    const failing = { ...env, INSTALLATION: { idFromName: () => { throw new Error("no"); } } } as unknown as Env;
    const head = await request(ROUTES.status.path, { method: "HEAD" }, failing);
    expect(head.status).toBe(500);
    expect(head.body).toBeNull();
  });

  it("stays 405 on a path with no GET route, and Allow names HEAD wherever it names GET", async () => {
    const noGet = await request(ROUTES.setup.path, { method: "HEAD" });
    expect([noGet.status, noGet.headers.get("allow")]).toEqual([405, "POST"]);
    expect(noGet.body).toBeNull();
    const put = await request(ROUTES.status.path, { method: "PUT" });
    expect([put.status, put.headers.get("allow")]).toEqual([405, "GET, HEAD"]);
  });
});

// SCRUM-286: one of the routes that reads the query, with a parameter it declares.
describe("a repeated query parameter", () => {
  it("is refused for the declared field, though either value alone is read", async () => {
    const admin = await gateAdministrator("head:repeated");
    const cookie = Object.entries(admin.cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    const ask = (query: string, method: "GET" | "HEAD" = "GET") => request(`${ROUTES.accountDetail.path}${query}`, { method, headers: { cookie } }, admin.installed.env);
    expect((await ask(`?userId=${admin.accountId}`)).status).toBe(200);
    const twice = await ask(`?userId=${admin.accountId}&userId=${admin.accountId}`);
    expect(twice.status).toBe(400);
    expect(((await twice.json()) as { error: { code: string; field?: string } }).error).toMatchObject({ code: "invalid_input", field: "userId" });
    expect((await ask(`?userId=${admin.accountId}&userId=other`, "HEAD")).status).toBe(400);
  });
});
