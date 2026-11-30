import { describe, expect, it } from "vitest";
import { API_PREFIX, ROUTE_LIST, ROUTES, type RouteDeclaration } from "../shared/routes";
import { requestContext } from "../server/api/router";
import { markerCookieName } from "../server/auth/marker";
import { pendingCookieName, sessionCookieName } from "../server/auth/session";

// The declaration sweep (story 1.3, CAP-9, V-12): every route that reads the session cookie and is
// not a GET must be `appOriginOnly`, so another site cannot drive a change made with a person's
// cookie. Only routes declared as reading the session cookie are given it.

/**
 * The routes that break story 1.6's D-1 rule: a non-GET route that reads the session cookie without
 * an explicit `countsAsUse` of its own (no default), or `countsAsUse` on a GET or on a route that
 * does not read the session cookie.
 */
function useUndeclared(routes: readonly RouteDeclaration[]): string[] {
  return routes
    .filter((route) => {
      const stated = Object.hasOwn(route, "countsAsUse");
      if (route.method === "GET" || !route.readsSessionCookie) return stated;
      return !stated || typeof route.countsAsUse !== "boolean";
    })
    .map((route) => route.id);
}

/** The routes that break the rule: non-GET, reading the session cookie, without the origin rule. */
function unguarded(routes: readonly RouteDeclaration[]): string[] {
  return routes.filter((route) => route.readsSessionCookie && route.method !== "GET" && route.appOriginOnly !== true).map((route) => route.id);
}

describe("the route declarations", () => {
  it("make every non-GET route that reads the session cookie appOriginOnly", () => {
    expect(unguarded(ROUTE_LIST)).toEqual([]);
  });

  it("would catch a route that broke the rule", () => {
    const broken = { ...ROUTES.signOut, id: "brokenSignOut", appOriginOnly: undefined } as RouteDeclaration;
    expect(unguarded([...ROUTE_LIST, broken])).toEqual(["brokenSignOut"]);
  });

  it("declare the sign-in routes, the invite and accept routes, the second step, the account two-step routes, the use route, the account read, the name, password and sign-out-others routes and the project routes under /api/v1/ with the flag; the session read, the two-step state read, the account read, the project list and the project read are the only GETs among them", () => {
    const flagged = ROUTE_LIST.filter((route) => route.readsSessionCookie);
    expect(flagged.map((route) => [route.id, route.method]).sort()).toEqual([
      ["acceptInvite", "POST"],
      ["account", "GET"],
      ["accountName", "POST"],
      ["accountPassword", "POST"],
      ["invite", "POST"],
      ["project", "GET"],
      ["projectCreate", "POST"],
      ["projects", "GET"],
      ["secondStep", "POST"],
      ["session", "GET"],
      ["sessionUse", "POST"],
      ["signIn", "POST"],
      ["signOut", "POST"],
      ["signOutOthers", "POST"],
      ["twoStepConfirm", "POST"],
      ["twoStepRecoveryCodes", "POST"],
      ["twoStepStart", "POST"],
      ["twoStepState", "GET"],
      ["twoStepTurnOff", "POST"],
    ]);
    for (const route of flagged) expect(route.path.startsWith(API_PREFIX)).toBe(true);
    expect(ROUTES.signIn.appOriginOnly).toBe(true);
    expect(ROUTES.signOut.appOriginOnly).toBe(true);
    // Story 1.5 (standing rule 13, V-12): every new non-GET route is appOriginOnly; the state read
    // and the public key-state read are not, and the key-state read gets no cookie.
    for (const id of ["secondStep", "twoStepStart", "twoStepConfirm", "twoStepTurnOff", "twoStepRecoveryCodes"] as const) {
      expect(ROUTES[id].appOriginOnly, id).toBe(true);
    }
    expect(ROUTES.twoStepState.appOriginOnly).toBeUndefined();
    expect(ROUTES.deploymentKeyState.appOriginOnly).toBeUndefined();
    expect(ROUTES.deploymentKeyState.readsSessionCookie).toBeUndefined();
    // Story 1.6 (D-8, standing rule 13): the use route is appOriginOnly; the account read is a GET and is not.
    expect(ROUTES.sessionUse.appOriginOnly).toBe(true);
    expect(ROUTES.account.appOriginOnly).toBeUndefined();
    expect([ROUTES.sessionUse.path, ROUTES.account.path]).toEqual(["/api/v1/session/use", "/api/v1/account"]);
    // Story 1.6, spec 4b (D-8, standing rule 13): the name, password and sign-out-others routes.
    for (const id of ["accountName", "accountPassword", "signOutOthers"] as const) {
      expect(ROUTES[id].appOriginOnly, id).toBe(true);
    }
    expect([ROUTES.accountName.path, ROUTES.accountPassword.path, ROUTES.signOutOthers.path]).toEqual([
      "/api/v1/account/name",
      "/api/v1/account/password",
      "/api/v1/account/sessions/sign-out-others",
    ]);
    // Story 1.7, spec 1 (D-2, standing rule 13): the create is appOriginOnly; the list and the record
    // read are GETs and are not.
    expect(ROUTES.projectCreate.appOriginOnly).toBe(true);
    expect(ROUTES.projects.appOriginOnly).toBeUndefined();
    expect(ROUTES.project.appOriginOnly).toBeUndefined();
    expect([ROUTES.projects.method, ROUTES.projectCreate.method, ROUTES.project.method]).toEqual(["GET", "POST", "GET"]);
    expect([ROUTES.projects.path, ROUTES.projectCreate.path, ROUTES.project.path]).toEqual(["/api/v1/projects", "/api/v1/projects", "/api/v1/project"]);
  });

  // Story 1.6, D-1 (finding 7): every non-GET route that reads the session cookie states countsAsUse.
  it("state countsAsUse on every non-GET route that reads the session cookie, and on no other", () => {
    expect(useUndeclared(ROUTE_LIST)).toEqual([]);
    const counted = ROUTE_LIST.filter((route) => route.countsAsUse === true).map((route) => route.id).sort();
    const notCounted = ROUTE_LIST.filter((route) => route.countsAsUse === false).map((route) => route.id).sort();
    expect(counted).toEqual(["accountName", "accountPassword", "invite", "projectCreate", "signOutOthers", "twoStepConfirm", "twoStepRecoveryCodes", "twoStepStart", "twoStepTurnOff"]);
    expect(notCounted).toEqual(["acceptInvite", "secondStep", "sessionUse", "signIn", "signOut"]);
  });

  it("would catch a route without countsAsUse, and countsAsUse on a GET or on a route that does not read the cookie", () => {
    const { countsAsUse: _left, ...withoutFlag } = ROUTES.invite;
    const missing = { ...withoutFlag, id: "missingFlag" } as RouteDeclaration;
    const onGet = { ...ROUTES.session, id: "flaggedGet", countsAsUse: false } as RouteDeclaration;
    const notReading = { ...ROUTES.invitationRead, id: "flaggedPublic", countsAsUse: true } as RouteDeclaration;
    const notBoolean = { ...ROUTES.invite, id: "undefinedFlag", countsAsUse: undefined } as RouteDeclaration;
    expect(useUndeclared([...ROUTE_LIST, missing, onGet, notReading, notBoolean])).toEqual(["missingFlag", "flaggedGet", "flaggedPublic", "undefinedFlag"]);
  });
});

describe("the request context", () => {
  const identifier = "a".repeat(32);
  const header = [
    `${sessionCookieName(identifier)}=session-value`,
    `${markerCookieName(identifier)}=marker-value`,
    `${pendingCookieName(identifier)}=pending-value`,
    "unrelated=1",
    "__Host-ssd-q-" + "a".repeat(32) + "=other-kind",
    `${sessionCookieName("b".repeat(32))}=other-installation`,
  ].join("; ");
  const request = new Request("https://survey.acme.test/api/v1/session", { headers: { cookie: header } });
  const url = new URL(request.url);

  it("passes every session, marker and pending cookie to a route that reads the session cookie, and nothing else", () => {
    expect(requestContext(request, url, ROUTES.session).cookies).toEqual({
      [sessionCookieName(identifier)]: "session-value",
      [markerCookieName(identifier)]: "marker-value",
      [pendingCookieName(identifier)]: "pending-value",
      [sessionCookieName("b".repeat(32))]: "other-installation",
    });
  });

  it("passes no cookies to a route that is not declared as reading them", () => {
    for (const route of ROUTE_LIST.filter((candidate) => !candidate.readsSessionCookie)) {
      expect(requestContext(request, url, route).cookies, route.id).toEqual({});
    }
  });
});
