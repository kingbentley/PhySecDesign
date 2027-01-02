import { describe, expect, it } from "vitest";
import { API_PREFIX, getsSessionCookie, isOriginChecked, ROUTE_LIST, ROUTES, type RouteDeclaration } from "../shared/routes";
import { requestContext } from "../server/api/router";
import { markerCookieName } from "../server/auth/marker";
import { pendingCookieName, sessionCookieName } from "../server/auth/session";

// The declaration sweep (story 1.3, CAP-9, V-12), kept for the route classes (story 1.8, D-4): every
// non-GET route that gets the session cookie must be origin-checked, whatever its class, so another
// site cannot drive a change made with a person's cookie. A gated route gets the cookie and, unless
// it is a GET, the origin rule from its class; a public route only from its own explicit flags,
// which no other class states. Only routes that get the session cookie are given it.

/**
 * The routes that break story 1.6's D-1 rule: a non-GET route that gets the session cookie without
 * an explicit `countsAsUse` of its own (no default), or `countsAsUse` on a GET or on a route that
 * does not get the session cookie.
 */
function useUndeclared(routes: readonly RouteDeclaration[]): string[] {
  return routes
    .filter((route) => {
      const stated = Object.hasOwn(route, "countsAsUse");
      if (route.method === "GET" || !getsSessionCookie(route)) return stated;
      return !stated || typeof route.countsAsUse !== "boolean";
    })
    .map((route) => route.id);
}

/** The routes that break the rule: non-GET, getting the session cookie, without the origin rule. */
function unguarded(routes: readonly RouteDeclaration[]): string[] {
  return routes.filter((route) => getsSessionCookie(route) && route.method !== "GET" && !isOriginChecked(route)).map((route) => route.id);
}

/** The routes that state `appOriginOnly` or `readsSessionCookie` without being public (D-4). */
function flaggedNotPublic(routes: readonly RouteDeclaration[]): string[] {
  return routes
    .filter((route) => route.class !== "public" && (Object.hasOwn(route, "appOriginOnly") || Object.hasOwn(route, "readsSessionCookie")))
    .map((route) => route.id);
}

describe("the route declarations", () => {
  it("make every non-GET route that gets the session cookie origin-checked, whatever its class", () => {
    expect(unguarded(ROUTE_LIST)).toEqual([]);
  });

  it("would catch a route that broke the rule: a public POST that reads the cookie without its origin flag", () => {
    const brokenPublic = { ...ROUTES.signOut, id: "brokenSignOut", appOriginOnly: undefined } as RouteDeclaration;
    expect(unguarded([...ROUTE_LIST, brokenPublic])).toEqual(["brokenSignOut"]);
    // A public POST that reads the cookie and is not flagged appOriginOnly.
    const { appOriginOnly: _left, ...unflagged } = ROUTES.acceptInvite;
    const brokenAccept = { ...unflagged, id: "brokenAccept" } as RouteDeclaration;
    expect(unguarded([...ROUTE_LIST, brokenAccept])).toEqual(["brokenAccept"]);
  });

  it("state appOriginOnly and readsSessionCookie only on public routes", () => {
    expect(flaggedNotPublic(ROUTE_LIST)).toEqual([]);
  });

  it("would catch a flag on a route that is not public", () => {
    const flagged = { ...ROUTES.invite, id: "flaggedInvite", appOriginOnly: true } as RouteDeclaration;
    const reading = { ...ROUTES.projects, id: "readingProjects", readsSessionCookie: true } as RouteDeclaration;
    const undefinedFlag = { ...ROUTES.account, id: "undefinedFlag", appOriginOnly: undefined } as RouteDeclaration;
    expect(flaggedNotPublic([...ROUTE_LIST, flagged, reading, undefinedFlag])).toEqual(["flaggedInvite", "readingProjects", "undefinedFlag"]);
  });

  it("give the session cookie to the sign-in routes, the invite and accept routes, the second step, the account two-step routes, the use route, the account read, the name, password and sign-out-others routes, the access token routes, the project routes, the membership routes, the account administration routes and the settings saves under /api/v1/; the session read, the two-step state read, the account read, the access token list, the project list, the project read, the check for changes, the read of every project, the members read, the accounts read, the account detail read, the activity log's read and the settings read are the only GETs among them", () => {
    const getting = ROUTE_LIST.filter((route) => getsSessionCookie(route));
    expect(getting.map((route) => [route.id, route.method]).sort()).toEqual([
      ["acceptInvite", "POST"],
      // Story 1.19, build 3: the person's access tokens.
      ["accessTokenCreate", "POST"],
      ["accessTokenRevoke", "POST"],
      ["accessTokens", "GET"],
      ["account", "GET"],
      ["accountDeactivate", "POST"],
      ["accountDetail", "GET"],
      ["accountEmail", "POST"],
      ["accountName", "POST"],
      ["accountPassword", "POST"],
      ["accountReactivate", "POST"],
      ["accountRename", "POST"],
      ["accountResetLink", "POST"],
      ["accountResetLinkCancel", "POST"],
      ["accountRole", "POST"],
      ["accountSignOut", "POST"],
      ["accountTokenRevoke", "POST"],
      ["accountTwoStepRequire", "POST"],
      ["accountTwoStepReset", "POST"],
      ["accounts", "GET"],
      // Story 1.14, spec 1 (D-8): the activity log's read.
      ["activity", "GET"],
      // Story 1.12, spec 1 (D-2): the administrator's read of every project.
      ["allProjects", "GET"],
      ["invitationCancel", "POST"],
      // Story 1.17, spec 6: emailing an invitation.
      ["invitationEmail", "POST"],
      ["invite", "POST"],
      // Version 6 story 2.7: the saved Google Maps key, for a signed-in person's browser.
      ["mapsGoogleKey", "GET"],
      ["project", "GET"],
      // Story 2.1: a change to a project's saved items.
      ["projectChange", "POST"],
      ["projectCreate", "POST"],
      ["projectMemberAdd", "POST"],
      ["projectMemberRemove", "POST"],
      ["projectMemberRole", "POST"],
      ["projectMembers", "GET"],
      ["projectNews", "GET"],
      ["projects", "GET"],
      ["secondStep", "POST"],
      ["session", "GET"],
      ["sessionUse", "POST"],
      // Story 1.15, spec 1 (D-2): the settings read.
      ["settings", "GET"],
      // Story 1.19, build 2: the agent-access save.
      ["settingsAgentAccess", "POST"],
      // Story 1.17, spec 1 (D-13): the Email group's save.
      ["settingsEmail", "POST"],
      // Story 1.17, spec 2: the test message.
      ["settingsEmailTest", "POST"],
      // Story 1.15, spec 2 (D-2): the Installation group's save.
      ["settingsInstallation", "POST"],
      // Story 1.15, spec 5 (D-2): the Maps group's save.
      ["settingsMaps", "POST"],
      // Story 1.15, spec 3 (D-2): the Sign-in group's save.
      ["settingsSignIn", "POST"],
      ["signIn", "POST"],
      ["signOut", "POST"],
      ["signOutOthers", "POST"],
      ["twoStepConfirm", "POST"],
      ["twoStepRecoveryCodes", "POST"],
      ["twoStepStart", "POST"],
      ["twoStepState", "GET"],
      ["twoStepTurnOff", "POST"],
    ]);
    for (const route of getting) expect(route.path.startsWith(API_PREFIX)).toBe(true);
    // The public routes that read the cookie themselves keep their explicit flags (story 1.3,
    // story 1.8's deferred-intake row 28): the session read, sign-in, the second step, sign-out and accept.
    expect(ROUTE_LIST.filter((route) => route.readsSessionCookie === true).map((route) => route.id).sort()).toEqual([
      "acceptInvite",
      "secondStep",
      "session",
      "signIn",
      "signOut",
    ]);
    expect(ROUTES.signIn.appOriginOnly).toBe(true);
    expect(ROUTES.signOut.appOriginOnly).toBe(true);
    // Story 1.5 (standing rule 13, V-12): every new non-GET route is origin-checked; the state read
    // and the public key-state read are not, and the key-state read gets no cookie.
    for (const id of ["secondStep", "twoStepStart", "twoStepConfirm", "twoStepTurnOff", "twoStepRecoveryCodes"] as const) {
      expect(isOriginChecked(ROUTES[id]), id).toBe(true);
    }
    expect(isOriginChecked(ROUTES.twoStepState)).toBe(false);
    expect(isOriginChecked(ROUTES.deploymentKeyState)).toBe(false);
    expect(getsSessionCookie(ROUTES.deploymentKeyState)).toBe(false);
    // Story 1.6 (D-8, standing rule 13): the use route is origin-checked; the account read is a GET and is not.
    expect(isOriginChecked(ROUTES.sessionUse)).toBe(true);
    expect(isOriginChecked(ROUTES.account)).toBe(false);
    expect([ROUTES.sessionUse.path, ROUTES.account.path]).toEqual(["/api/v1/session/use", "/api/v1/account"]);
    // Story 1.6, spec 4b (D-8, standing rule 13): the name, password and sign-out-others routes.
    for (const id of ["accountName", "accountPassword", "signOutOthers"] as const) {
      expect(isOriginChecked(ROUTES[id]), id).toBe(true);
    }
    expect([ROUTES.accountName.path, ROUTES.accountPassword.path, ROUTES.signOutOthers.path]).toEqual([
      "/api/v1/account/name",
      "/api/v1/account/password",
      "/api/v1/account/sessions/sign-out-others",
    ]);
    // Story 1.7, spec 1 (D-2, standing rule 13): the create is origin-checked; the list and the
    // record read are GETs and are not.
    expect(isOriginChecked(ROUTES.projectCreate)).toBe(true);
    expect(isOriginChecked(ROUTES.projects)).toBe(false);
    expect(isOriginChecked(ROUTES.project)).toBe(false);
    expect([ROUTES.projects.method, ROUTES.projectCreate.method, ROUTES.project.method]).toEqual(["GET", "POST", "GET"]);
    expect([ROUTES.projects.path, ROUTES.projectCreate.path, ROUTES.project.path]).toEqual(["/api/v1/projects", "/api/v1/projects", "/api/v1/project"]);
    // Every origin-checked route, public or gated, is a POST (story 1.4's invitation read included).
    expect(ROUTE_LIST.filter((route) => isOriginChecked(route)).map((route) => route.id).sort()).toEqual([
      "acceptInvite",
      // Story 1.19, build 3: making and ending an access token.
      "accessTokenCreate",
      "accessTokenRevoke",
      "accountDeactivate",
      "accountEmail",
      "accountName",
      "accountPassword",
      "accountReactivate",
      "accountRename",
      "accountResetLink",
      "accountResetLinkCancel",
      "accountRole",
      "accountSignOut",
      "accountTokenRevoke",
      "accountTwoStepRequire",
      "accountTwoStepReset",
      "adminRecoveryRead",
      "adminRecoveryUse",
      "invitationCancel",
      // Story 1.17, spec 6: emailing an invitation.
      "invitationEmail",
      "invitationRead",
      "invite",
      // SCRUM-293: leaving a second step, by its run and not by cookie.
      "leaveSignIn",
      // Story 1.17, spec 5: "Forgot password".
      "passwordForgot",
      "projectChange",
      "projectCreate",
      "projectMemberAdd",
      "projectMemberRemove",
      "projectMemberRole",
      "resetLinkRead",
      "resetLinkUse",
      "secondStep",
      "sessionUse",
      // Story 1.19, build 2: the agent-access save.
      "settingsAgentAccess",
      // Story 1.17, spec 1 (D-13): the Email group's save.
      "settingsEmail",
      // Story 1.17, spec 2: the test message.
      "settingsEmailTest",
      // Story 1.15, spec 2 (D-2): the Installation group's save.
      "settingsInstallation",
      // Story 1.15, spec 5 (D-2): the Maps group's save.
      "settingsMaps",
      // Story 1.15, spec 3 (D-2): the Sign-in group's save.
      "settingsSignIn",
      "setup",
      "signIn",
      "signOut",
      "signOutOthers",
      "twoStepConfirm",
      "twoStepRecoveryCodes",
      "twoStepStart",
      "twoStepTurnOff",
    ]);
  });

  // Story 1.6, D-1 (finding 7): every non-GET route that gets the session cookie states countsAsUse.
  it("state countsAsUse on every non-GET route that gets the session cookie, and on no other", () => {
    expect(useUndeclared(ROUTE_LIST)).toEqual([]);
    const counted = ROUTE_LIST.filter((route) => route.countsAsUse === true).map((route) => route.id).sort();
    const notCounted = ROUTE_LIST.filter((route) => route.countsAsUse === false).map((route) => route.id).sort();
    expect(counted).toEqual([
      // Story 1.19, build 3: making and ending an access token.
      "accessTokenCreate",
      "accessTokenRevoke",
      "accountDeactivate",
      "accountEmail",
      "accountName",
      "accountPassword",
      "accountReactivate",
      "accountRename",
      "accountResetLink",
      "accountResetLinkCancel",
      "accountRole",
      "accountSignOut",
      "accountTokenRevoke",
      "accountTwoStepRequire",
      "accountTwoStepReset",
      "invitationCancel",
      // Story 1.17, spec 6: emailing an invitation.
      "invitationEmail",
      "invite",
      "projectChange",
      "projectCreate",
      "projectMemberAdd",
      "projectMemberRemove",
      "projectMemberRole",
      // Story 1.19, build 2: the agent-access save.
      "settingsAgentAccess",
      // Story 1.17, spec 1 (D-13): the Email group's save.
      "settingsEmail",
      // Story 1.17, spec 2: the test message.
      "settingsEmailTest",
      // Story 1.15, spec 2 (D-2): the Installation group's save.
      "settingsInstallation",
      // Story 1.15, spec 5 (D-2): the Maps group's save.
      "settingsMaps",
      // Story 1.15, spec 3 (D-2): the Sign-in group's save.
      "settingsSignIn",
      "signOutOthers",
      "twoStepConfirm",
      "twoStepRecoveryCodes",
      "twoStepStart",
      "twoStepTurnOff",
    ]);
    expect(notCounted).toEqual(["acceptInvite", "secondStep", "sessionUse", "signIn", "signOut"]);
  });

  it("would catch a route without countsAsUse, gated or public, and countsAsUse on a GET or on a route that does not get the cookie", () => {
    const { countsAsUse: _left, ...withoutFlag } = ROUTES.invite;
    const missing = { ...withoutFlag, id: "missingFlag" } as RouteDeclaration;
    const { countsAsUse: _publicLeft, ...publicWithoutFlag } = ROUTES.signOut;
    const publicMissing = { ...publicWithoutFlag, id: "missingPublicFlag" } as RouteDeclaration;
    const onGet = { ...ROUTES.session, id: "flaggedGet", countsAsUse: false } as RouteDeclaration;
    const onGatedGet = { ...ROUTES.account, id: "flaggedGatedGet", countsAsUse: false } as RouteDeclaration;
    const notReading = { ...ROUTES.invitationRead, id: "flaggedPublic", countsAsUse: true } as RouteDeclaration;
    const notBoolean = { ...ROUTES.invite, id: "undefinedFlag", countsAsUse: undefined } as RouteDeclaration;
    expect(useUndeclared([...ROUTE_LIST, missing, publicMissing, onGet, onGatedGet, notReading, notBoolean])).toEqual([
      "missingFlag",
      "missingPublicFlag",
      "flaggedGet",
      "flaggedGatedGet",
      "flaggedPublic",
      "undefinedFlag",
    ]);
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
  const expected = {
    [sessionCookieName(identifier)]: "session-value",
    [markerCookieName(identifier)]: "marker-value",
    [pendingCookieName(identifier)]: "pending-value",
    [sessionCookieName("b".repeat(32))]: "other-installation",
  };

  it("passes every session, marker and pending cookie to a public route that reads the session cookie, and nothing else", () => {
    expect(requestContext(request, url, ROUTES.session).cookies).toEqual(expected);
  });

  it("passes the same cookies to every gated route, by its class (story 1.8, D-4)", () => {
    for (const id of ["account", "projects", "project", "invite", "accountName", "twoStepState"] as const) {
      expect(requestContext(request, url, ROUTES[id]).cookies, id).toEqual(expected);
    }
  });

  it("passes no cookies to a route that does not get them", () => {
    const without = ROUTE_LIST.filter((candidate) => !getsSessionCookie(candidate));
    expect(without.map((route) => route.id).sort()).toEqual([
      "adminRecoveryRead",
      "adminRecoveryUse",
      "deploymentKeyState",
      "invitationRead",
      // SCRUM-293: leaving a second step, by its run and not by cookie.
      "leaveSignIn",
      // Story 1.17, spec 5: "Forgot password".
      "passwordForgot",
      "resetLinkRead",
      "resetLinkUse",
      "setup",
      "setupState",
      "status",
    ]);
    for (const route of without) {
      expect(requestContext(request, url, route).cookies, route.id).toEqual({});
    }
  });
});
