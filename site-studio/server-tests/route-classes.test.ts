import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { OPERATION_ID_FIELD, operationIdField } from "../shared/accessTokens";
import {
  APP_HEADER,
  APP_HEADER_VALUE,
  BINDS_ACCOUNT_CLASSES,
  declareRoute,
  GATED_CLASSES,
  getsSessionCookie,
  inputKeys,
  isGatedClass,
  isOriginChecked,
  draftAccountField,
  PAGE_BINDING_FIELD,
  ROUTE_CLASSES,
  ROUTE_LIST,
  ROUTES,
  type RouteClass,
  type RouteDeclaration,
} from "../shared/routes";
import { SERVED_ROUTE_LIST, TEST_ROUTES, TEST_ROUTES_ON, type ServedRoute } from "../shared/testRoutes";

// Route classes on every declaration (story 1.8, spec 1; D-3, D-4, D-5, D-6, D-8's key sweep). Over
// the production list `ROUTE_LIST` only: the test routes have their own sweep (spec 2).

const ORIGIN = "https://site-studio.test";
const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;

/** Every production source the Worker is built from, as text (a source read, D-4). */
const SOURCES = import.meta.glob<string>(["../shared/**/*.{ts,mts,js,mjs}", "../server/**/*.{ts,mts,js,mjs}"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The class of every existing route (stories 1.1 to 1.7), as D-3's table rules. */
const EXPECTED_CLASSES: Record<keyof typeof ROUTES, RouteClass> = {
  status: "public",
  setupState: "public",
  setup: "public",
  deploymentKeyState: "public",
  // Version 6 story 2.7: the saved Google Maps key, for a signed-in person's browser.
  mapsGoogleKey: "personOnly",
  session: "public",
  signIn: "public",
  secondStep: "public",
  signOut: "public",
  leaveSignIn: "public",
  invitationRead: "public",
  acceptInvite: "public",
  resetLinkRead: "public",
  resetLinkUse: "public",
  adminRecoveryRead: "public",
  adminRecoveryUse: "public",
  // Story 1.17, spec 5 (D-5): "Forgot password".
  passwordForgot: "public",
  sessionUse: "personOnly",
  account: "personOnly",
  twoStepState: "personOnly",
  accountName: "personOnly",
  accountPassword: "personOnly",
  signOutOthers: "personOnly",
  // Story 1.19, build 3: the person's access tokens.
  accessTokens: "personOnly",
  accessTokenCreate: "personOnly",
  accessTokenRevoke: "personOnly",
  twoStepStart: "personOnly",
  twoStepConfirm: "personOnly",
  twoStepTurnOff: "personOnly",
  twoStepRecoveryCodes: "personOnly",
  invite: "administratorOnly",
  projects: "read",
  project: "read",
  // Story 2.1: a change to a project's saved items.
  projectNews: "read",
  projectChange: "draftChange",
  // Story 1.15, spec 4 (D-7): person only; the gate decides the setting for a standard account.
  projectCreate: "personOnly",
  // Story 1.12, spec 1 (D-2): the administrator's read of every project.
  allProjects: "administratorOnly",
  // Story 1.8, spec 3 (D-10): the membership functions.
  projectMembers: "administratorOnly",
  projectMemberAdd: "administratorOnly",
  projectMemberRole: "administratorOnly",
  projectMemberRemove: "administratorOnly",
  // Story 1.9, spec 1 (D-4): the accounts read and the role change.
  accounts: "administratorOnly",
  accountRole: "administratorOnly",
  // Story 1.9, spec 2 (D-4): deactivation and reactivation.
  accountDeactivate: "administratorOnly",
  accountReactivate: "administratorOnly",
  // Story 1.10, spec 1 (D-2): the detail read.
  accountDetail: "administratorOnly",
  // Story 1.10, spec 2 (D-10, D-11, D-16): the rename, the email change and sign out everywhere.
  accountRename: "administratorOnly",
  accountEmail: "administratorOnly",
  accountSignOut: "administratorOnly",
  // Story 1.11, spec 1 (D-2, D-10): issuing a reset link and cancelling either kind of link.
  accountResetLink: "administratorOnly",
  accountResetLinkCancel: "administratorOnly",
  invitationCancel: "administratorOnly",
  // Story 1.17, spec 6 (D-10): emailing an invitation.
  invitationEmail: "administratorOnly",
  // Story 1.11, spec 3 (D-13, D-15): the two-step reset and the requirement.
  accountTwoStepReset: "administratorOnly",
  accountTwoStepRequire: "administratorOnly",
  // Story 1.19, build 4b: ending a person's access token.
  accountTokenRevoke: "administratorOnly",
  // Story 1.14, spec 1 (D-8): the activity log's read.
  activity: "administratorOnly",
  // Story 1.15, spec 1 (D-2): the settings read.
  settings: "administratorOnly",
  // Story 1.15, spec 2 (D-2): the Installation group's save.
  settingsInstallation: "administratorOnly",
  // Story 1.15, spec 3 (D-2): the Sign-in group's save.
  settingsSignIn: "administratorOnly",
  // Story 1.15, spec 5 (D-2): the Maps group's save.
  settingsMaps: "administratorOnly",
  // Story 1.17, spec 1 (D-13): the Email group's save.
  settingsEmail: "administratorOnly",
  // Story 1.17, spec 2: the test message.
  settingsEmailTest: "administratorOnly",
  // Story 1.19, build 2: the agent-access save.
  settingsAgentAccess: "administratorOnly",
};

/**
 * The input keys that would name an actor (criterion 17): the actor comes only from the gate (D-8). As an actor, `via` is
 * the access token a change came through. A cable route's `via` is something else, its waypoints (story 2.2): that one is
 * excepted by its exact place and shape (`isWaypoints`), and any other `via` still fails.
 */
const ACTOR_KEYS = ["actor", "createdBy", "addedBy", "inviterId", "via"];

/** The one address under /api/ answered outside the declarations, by server/index.ts (D-3). */
const ANSWERED_OUTSIDE_DECLARATIONS = ["/api/reviews"];

/** The source files that name `declareRoute` (shared/ and server/). */
function declareRouteNamers(sources: Record<string, string>): string[] {
  return Object.entries(sources)
    .filter(([, text]) => /\bdeclareRoute\b/.test(text))
    .map(([path]) => path)
    .sort();
}

/** The declarations whose project field or page binding is where D-4 does not allow it, or missing. */
function misplacedFields(routes: readonly RouteDeclaration[]): string[] {
  return routes
    .filter((route) => {
      const keys = inputKeys(route.input);
      const hasProject = Object.hasOwn(route, "projectField");
      const hasBinding = Object.hasOwn(route, "bindsAccount");
      if (hasProject && (!isGatedClass(route.class) || typeof route.projectField !== "string" || !keys.includes(route.projectField))) return true;
      if (!hasProject && route.class === "draftChange") return true;
      if (hasBinding && (!BINDS_ACCOUNT_CLASSES.includes(route.class) || route.bindsAccount !== true || !keys.includes(PAGE_BINDING_FIELD))) return true;
      return !hasBinding && keys.includes(PAGE_BINDING_FIELD);
    })
    .map((route) => route.id);
}

/** A key a schema declares: the schema it holds, and its path, as `changes[]<route>.values.via`. */
interface Declared {
  key: string;
  path: string;
  schema: unknown;
}

interface Def {
  type?: string;
  [part: string]: unknown;
}

const defOf = (schema: unknown): Def | undefined => (schema as { _zod?: { def?: Def } } | null | undefined)?._zod?.def;

/** `<route>` for a choice of a union that names its item, so that a path says which kind of item it goes through. */
function itemKind(schema: unknown): string {
  const item = defOf((defOf(schema)?.shape as Record<string, unknown> | undefined)?.item);
  return item?.type === "literal" ? `<${String((item.values as unknown[])[0])}>` : "";
}

/**
 * Every key a schema declares at any depth (objects, optional and nullable fields, arrays, unions, pipes), at each place
 * that declares it. `above` holds the schemas on the way down, so that one that holds itself ends.
 */
function declaredKeys(schema: unknown, at = "", above = new Set<unknown>()): Declared[] {
  const def = defOf(schema);
  if (!def || above.has(schema)) return [];
  const within = new Set(above).add(schema);
  const inner = (value: unknown, path = at) => declaredKeys(value, path, within);
  switch (def.type) {
    case "object": {
      const shape = def.shape as Record<string, unknown>;
      return Object.entries(shape).flatMap(([key, value]) => {
        const path = at === "" ? key : `${at}.${key}`;
        return [{ key, path, schema: value }, ...inner(value, path)];
      });
    }
    case "array":
      return inner(def.element, `${at}[]`);
    case "union":
      return (def.options as unknown[]).flatMap((option) => inner(option, `${at}${itemKind(option)}`));
    case "intersection":
      return [...inner(def.left), ...inner(def.right)];
    case "pipe":
      return [...inner(def.in), ...inner(def.out)];
    default:
      return "innerType" in def ? inner(def.innerType) : [];
  }
}

const schemaKeys = (schema: unknown): string[] => declaredKeys(schema).map(({ key }) => key);

/** An array, optional or not, of objects of a `lat` and a `lng` number alone. */
function isMapPoints(schema: unknown): boolean {
  let def = defOf(schema);
  if (def?.type === "optional") def = defOf(def.innerType);
  if (def?.type !== "array") return false;
  const shape = defOf(def.element)?.shape as Record<string, unknown> | undefined;
  return shape !== undefined && Object.keys(shape).sort().join() === "lat,lng" && Object.values(shape).every((value) => defOf(value)?.type === "number");
}

/** A cable route's waypoints: the one key excepted from `ACTOR_KEYS`, in this route, at this place and of this shape alone. */
const isWaypoints = (route: string, { key, path, schema }: Declared): boolean =>
  route === "projectChange" && key === "via" && path === "changes[]<route>.values.via" && isMapPoints(schema);

/** The declarations whose input has an actor-named key at any depth. */
function actorKeyed(routes: readonly RouteDeclaration[]): string[] {
  const named = new Set(ACTOR_KEYS.map((key) => key.toLowerCase()));
  return routes
    .filter((route) => declaredKeys(route.input).some((declared) => named.has(declared.key.toLowerCase()) && !isWaypoints(route.id, declared)))
    .map((route) => route.id);
}

const empty = z.object({}).strict();
const base = { id: "testDeclaration", method: "POST" as const, path: "/api/v1/test-declaration", input: empty, reply: empty, summary: "A declaration for this test." };

describe("the route classes (story 1.8, D-3)", () => {
  it("are exactly the seven of AD-22, four of them gated", () => {
    expect([...ROUTE_CLASSES]).toEqual(["public", "reviewerLink", "read", "draftChange", "personOnly", "administratorOnly", "updateSecret"]);
    expect([...GATED_CLASSES]).toEqual(["read", "draftChange", "personOnly", "administratorOnly"]);
  });

  it("give every production declaration exactly one of the seven, pinned per route as D-3 rules", () => {
    for (const route of ROUTE_LIST) expect(ROUTE_CLASSES, route.id).toContain(route.class);
    expect(Object.fromEntries(ROUTE_LIST.map((route) => [route.id, route.class]))).toEqual(EXPECTED_CLASSES);
  });

  it("are keyed by their own ids, production and test routes alike, so the route-id types (the keys) name what the gate compares (the ids; review of spec 6)", () => {
    for (const [key, route] of Object.entries(ROUTES)) expect(route.id, key).toBe(key);
    for (const [key, route] of Object.entries(TEST_ROUTES ?? {})) expect(route.id, key).toBe(key);
    expect(TEST_ROUTES).not.toBeNull();
  });

  it("keep sign-out, the session read, the pre-session routes and the second step public (deferred-intake row 28)", () => {
    for (const id of ["signOut", "leaveSignIn", "session", "signIn", "secondStep", "acceptInvite", "invitationRead", "resetLinkRead", "resetLinkUse", "adminRecoveryRead", "adminRecoveryUse", "passwordForgot", "setup", "status", "setupState", "deploymentKeyState"] as const) {
      expect(ROUTES[id].class, id).toBe("public");
    }
  });

  it("name the project field and the page binding exactly where D-3 does", () => {
    expect(ROUTE_LIST.filter((route) => Object.hasOwn(route, "projectField")).map((route) => [route.id, route.projectField])).toEqual([
      ["project", "id"],
      ["projectNews", "id"],
      ["projectChange", "projectId"],
      ["projectMembers", "projectId"],
      ["projectMemberAdd", "projectId"],
      ["projectMemberRole", "projectId"],
      ["projectMemberRemove", "projectId"],
    ]);
    expect(
      ROUTE_LIST.filter((route) => route.bindsAccount === true)
        .map((route) => route.id)
        .sort(),
    ).toEqual([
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
      // Story 1.19, build 4b: ending a person's access token.
      "accountTokenRevoke",
      // Story 1.11, spec 3 (D-13, D-15): the two-step reset and the requirement.
      "accountTwoStepRequire",
      "accountTwoStepReset",
      // Story 1.11 (D-10): cancelling an invitation is bound to the page's account.
      "invitationCancel",
      // Story 1.17, spec 6 (D-10): emailing an invitation is bound to the page's account.
      "invitationEmail",
      // Story 1.10 (D-6): the invite is bound to the page's account.
      "invite",
      // Story 2.1: a person's change is bound to the page's account.
      "projectChange",
      "projectCreate",
      "projectMemberAdd",
      "projectMemberRemove",
      "projectMemberRole",
      // Story 1.19, build 2: the agent-access save is bound to the page's account.
      "settingsAgentAccess",
      // Story 1.17, spec 1 (D-13): the Email group's save is bound to the page's account.
      "settingsEmail",
      // Story 1.17, spec 2: the test message is bound to the page's account.
      "settingsEmailTest",
      // Story 1.15, spec 2 (D-2): the Installation group's save is bound to the page's account.
      "settingsInstallation",
      // Story 1.15, spec 5 (D-2): the Maps group's save is bound to the page's account.
      "settingsMaps",
      // Story 1.15, spec 3 (D-2): the Sign-in group's save is bound to the page's account.
      "settingsSignIn",
      "signOutOthers",
      // SCRUM-298: the two-step changes are bound to the page's account.
      "twoStepConfirm",
      "twoStepRecoveryCodes",
      "twoStepStart",
      "twoStepTurnOff",
    ]);
    expect(misplacedFields(ROUTE_LIST)).toEqual([]);
  });

  it("would catch a project field or a page binding where D-4 does not allow it, or one missing", () => {
    const onPublic = { ...ROUTES.status, id: "projectOnPublic", projectField: "id" } as RouteDeclaration;
    const notInInput = { ...ROUTES.projects, id: "projectNotInInput", projectField: "id" } as RouteDeclaration;
    const changeWithout = { ...ROUTES.invite, id: "changeWithoutProject", class: "draftChange" } as RouteDeclaration;
    const bindingOnRead = { ...ROUTES.project, id: "bindingOnRead", bindsAccount: true } as RouteDeclaration;
    const bindingWithoutField = { ...ROUTES.account, id: "bindingWithoutField", bindsAccount: true } as RouteDeclaration;
    const { bindsAccount: _left, ...unbound } = ROUTES.accountName;
    const missingBinding = { ...unbound, id: "missingBinding" } as RouteDeclaration;
    expect(misplacedFields([...ROUTE_LIST, onPublic, notInInput, changeWithout, bindingOnRead, bindingWithoutField, missingBinding])).toEqual([
      "projectOnPublic",
      "projectNotInInput",
      "changeWithoutProject",
      "bindingOnRead",
      "bindingWithoutField",
      "missingBinding",
    ]);
  });
});

/** The class of every test route (D-6); `testUnclassified` declares none, excepted by name. */
const EXPECTED_TEST_CLASSES: Record<string, RouteClass | undefined> = {
  testProjectRead: "read",
  testProjectChange: "draftChange",
  testPersonOnly: "personOnly",
  testUnclassified: undefined,
  testReviewerLink: "reviewerLink",
  testUpdateSecret: "updateSecret",
};

describe("the test routes' own sweep (story 1.8, spec 2; D-6)", () => {
  const testList: ServedRoute[] = Object.values(TEST_ROUTES!);
  const classified = testList.filter((route) => route.id !== "testUnclassified") as RouteDeclaration[];

  it("are the six of D-6, under /api/v1/test/, each with its class; testUnclassified, excepted by name, with none", () => {
    expect(Object.fromEntries(testList.map((route) => [route.id, route.class]))).toEqual(EXPECTED_TEST_CLASSES);
    expect(Object.hasOwn(TEST_ROUTES!.testUnclassified, "class")).toBe(false);
    for (const route of testList) expect(route.path.startsWith("/api/v1/test/"), route.id).toBe(true);
    for (const route of classified) expect(ROUTE_CLASSES, route.id).toContain(route.class);
    expect(testList.map((route) => `${route.method} ${route.path}`)).toEqual([
      "GET /api/v1/test/project-read",
      "POST /api/v1/test/project-change",
      "POST /api/v1/test/person-only",
      "GET /api/v1/test/reviewer-link",
      "POST /api/v1/test/update-secret",
      "POST /api/v1/test/unclassified",
    ]);
  });

  it("name the project field and the page binding where D-6 does, and nowhere D-4 does not allow", () => {
    expect(misplacedFields(classified)).toEqual([]);
    expect(classified.filter((route) => Object.hasOwn(route, "projectField")).map((route) => [route.id, route.projectField])).toEqual([
      ["testProjectRead", "projectId"],
      ["testProjectChange", "projectId"],
      ["testPersonOnly", "projectId"],
    ]);
    expect(classified.filter((route) => route.bindsAccount === true).map((route) => route.id)).toEqual(["testProjectChange", "testPersonOnly"]);
  });

  it("count no use, and keep the derived origin rule and cookies for the gated ones", () => {
    for (const route of testList) expect(route.countsAsUse === true, route.id).toBe(false);
    for (const route of classified.filter((candidate) => isGatedClass(candidate.class))) {
      expect(getsSessionCookie(route), route.id).toBe(true);
      expect(isOriginChecked(route), route.id).toBe(route.method !== "GET");
    }
  });

  it("carry the shared operation identifier on every draft-change route, and only there (story 1.19, build 8; D-13)", () => {
    const draftChanges = SERVED_ROUTE_LIST.filter((route) => route.class === "draftChange") as RouteDeclaration[];
    expect(draftChanges.map((route) => route.id)).toEqual(["projectChange", "testProjectChange"]);
    for (const route of draftChanges) expect((route.input as z.ZodObject).shape[PAGE_BINDING_FIELD], route.id).toBe(draftAccountField);
    for (const route of draftChanges) expect((route.input as z.ZodObject).shape[OPERATION_ID_FIELD], route.id).toBe(operationIdField);
    const others = SERVED_ROUTE_LIST.filter((route) => route.class !== "draftChange" && inputKeys(route.input).includes(OPERATION_ID_FIELD));
    expect(others.map((route) => route.id)).toEqual([]);
  });

  it("have no actor-named key but testProjectChange's actor, excepted by name (criterion 17)", () => {
    expect(actorKeyed(testList as RouteDeclaration[])).toEqual(["testProjectChange"]);
    expect(schemaKeys(TEST_ROUTES!.testProjectChange.input).filter((key) => ACTOR_KEYS.includes(key))).toEqual(["actor"]);
  });

  it("are not in the production list, which the router serves together with them only under the constant", () => {
    expect(ROUTE_LIST.filter((route) => route.path.startsWith("/api/v1/test/"))).toEqual([]);
    expect(SERVED_ROUTE_LIST.length).toBe(ROUTE_LIST.length + testList.length);
  });
});

describe("the declarations' gated flags (story 1.8, D-4)", { timeout: 60_000 }, () => {
  it("derive the cookies and the origin rule from a gated class: every gated route gets the cookie, every gated non-GET is origin-checked, a gated GET is not", () => {
    const gated = ROUTE_LIST.filter((route) => isGatedClass(route.class));
    expect(gated.length).toBeGreaterThan(0);
    for (const route of gated) {
      expect(getsSessionCookie(route), route.id).toBe(true);
      expect(isOriginChecked(route), route.id).toBe(route.method !== "GET");
      expect(Object.hasOwn(route, "appOriginOnly") || Object.hasOwn(route, "readsSessionCookie"), route.id).toBe(false);
    }
  });

  it("refuse a gated POST from another site, or from the same origin without the app's header, before its input is read (origin_refused; standing rule 13)", async () => {
    const cases: [string, Record<string, string>][] = [
      ["another site", { origin: "https://elsewhere.acme.test", [APP_HEADER]: APP_HEADER_VALUE }],
      ["no app header", { origin: ORIGIN }],
    ];
    for (const route of ROUTE_LIST.filter((candidate) => isGatedClass(candidate.class) && candidate.method !== "GET")) {
      for (const [what, headers] of cases) {
        const response = await worker.fetch(
          new Request(ORIGIN + route.path, {
            method: route.method,
            headers: { ...headers, "content-type": "application/json" },
            body: "not json",
          }),
        );
        expect(response.status, `${route.id}, ${what}`).toBe(403);
        expect(((await response.json()) as { error: { code: string } }).error.code, `${route.id}, ${what}`).toBe("origin_refused");
      }
    }
  });

  it("answer a gated GET from another site without the origin rule (account, projects: not signed in)", async () => {
    for (const path of [ROUTES.account.path, ROUTES.projects.path]) {
      const response = await worker.fetch(new Request(ORIGIN + path, { headers: { origin: "https://elsewhere.acme.test" } }));
      expect(((await response.json()) as { error: { code: string } }).error.code, path).toBe("not_signed_in");
    }
  });
});

describe("declareRoute (story 1.8, D-5)", () => {
  it("throws for a declaration without a class, and the type checker refuses it", () => {
    // @ts-expect-error: `class` is required (D-5).
    expect(() => declareRoute({ ...base, method: "GET" })).toThrow(/declares no class/);
  });

  it("throws for an unknown class, and the type checker refuses it", () => {
    // @ts-expect-error: "admin" is not one of the seven classes.
    expect(() => declareRoute({ ...base, method: "GET", class: "admin" })).toThrow(/unknown class/);
    expect(() => declareRoute({ ...base, method: "GET", class: undefined } as never)).toThrow(/unknown class/);
  });

  it("throws for a project field on a public, reviewer-link or update-secret route, and for a draft change without one", () => {
    const withProject = { ...base, input: z.object({ projectId: z.string() }).strict() };
    // @ts-expect-error: a public route names no project.
    expect(() => declareRoute({ ...withProject, method: "GET", class: "public", projectField: "projectId" })).toThrow(/project field on a public route/);
    for (const routeClass of ["reviewerLink", "updateSecret"]) {
      expect(() => declareRoute({ ...withProject, method: "GET", class: routeClass, projectField: "projectId" } as never)).toThrow(/project field on/);
    }
    // A draft change also carries the operation identifier (story 1.19, build 8), which this input has, so that the
    // project field is the only fault of the next two.
    const withIdentifier = { ...base, input: z.object({ projectId: z.string(), accountId: draftAccountField, operationId: operationIdField }).strict(), bindsAccount: true as const };
    // @ts-expect-error: a draft change names its project.
    expect(() => declareRoute({ ...withIdentifier, class: "draftChange", countsAsUse: true })).toThrow(/draft change without a project field/);
    // @ts-expect-error: the project field must be a key of the input.
    expect(() => declareRoute({ ...withIdentifier, class: "draftChange", projectField: "id", countsAsUse: true })).toThrow(/does not have/);
    expect(declareRoute({ ...withIdentifier, class: "draftChange", projectField: "projectId", countsAsUse: true }).class).toBe("draftChange");
    expect(declareRoute({ ...withProject, method: "GET", class: "read", projectField: "projectId" }).projectField).toBe("projectId");
  });

  it("throws for a draft change whose input has no operationId, or one of another form, and the type checker refuses the first (story 1.19, build 8; D-13)", () => {
    const withProject = { ...base, input: z.object({ projectId: z.string() }).strict() };
    // @ts-expect-error: a draft change's input carries the operation identifier.
    expect(() => declareRoute({ ...withProject, class: "draftChange", projectField: "projectId", countsAsUse: true })).toThrow(/draft change without operationId/);
    for (const other of [z.string().optional(), z.string(), operationIdField.unwrap()]) {
      const withOther = { ...base, input: z.object({ projectId: z.string(), accountId: draftAccountField, operationId: other }).strict(), bindsAccount: true as const };
      expect(() => declareRoute({ ...withOther, class: "draftChange", projectField: "projectId", countsAsUse: true })).toThrow(/operationId other than the shared field/);
    }
    // No other class is required to carry it.
    for (const routeClass of ["read", "personOnly", "administratorOnly"] as const) {
      expect(declareRoute({ ...withProject, class: routeClass, projectField: "projectId", countsAsUse: true }).class).toBe(routeClass);
    }
    expect(declareRoute({ ...base, method: "GET", class: "public" }).class).toBe("public");
  });

  it("throws for a page binding on a read route, one without accountId, accountId without one, and a draft change without the shared one (story 2.1)", () => {
    const withAccount = { ...base, input: z.object({ accountId: z.string() }).strict() };
    // @ts-expect-error: a read route takes no page binding.
    expect(() => declareRoute({ ...withAccount, method: "GET", class: "read", bindsAccount: true })).toThrow(/page binding on a read route/);
    const change = (accountId: z.ZodType, more: object = { bindsAccount: true }) =>
      declareRoute({ ...base, input: z.object({ projectId: z.string(), accountId, operationId: operationIdField }).strict(), class: "draftChange", projectField: "projectId", countsAsUse: true, ...more } as never);
    expect((change(draftAccountField) as RouteDeclaration).bindsAccount).toBe(true);
    expect(() => change(z.string().optional())).toThrow(/accountId other than the shared field/);
    expect(() => change(draftAccountField, {})).toThrow(/without declaring the page binding/);
    const unbound = { ...base, input: z.object({ projectId: z.string(), operationId: operationIdField }).strict(), projectField: "projectId", countsAsUse: true } as const;
    // @ts-expect-error: a draft change binds the page's account.
    expect(() => declareRoute({ ...unbound, class: "draftChange" })).toThrow(/draft change without a page binding/);
    expect(() => declareRoute({ ...base, class: "personOnly", bindsAccount: true, countsAsUse: true })).toThrow(/does not carry/);
    expect(() => declareRoute({ ...withAccount, class: "personOnly", countsAsUse: true })).toThrow(/without declaring the page binding/);
    expect(() => declareRoute({ ...withAccount, class: "public" })).toThrow(/without declaring the page binding/);
    for (const routeClass of ["personOnly", "administratorOnly"] as const) {
      expect(declareRoute({ ...withAccount, class: routeClass, bindsAccount: true, countsAsUse: true }).bindsAccount).toBe(true);
    }
  });

  it("throws for the explicit flags on any class but public", () => {
    for (const routeClass of ROUTE_CLASSES.filter((candidate) => candidate !== "public")) {
      const fields = routeClass === "draftChange" ? { input: z.object({ projectId: z.string() }).strict(), projectField: "projectId" } : {};
      for (const flag of ["appOriginOnly", "readsSessionCookie"]) {
        expect(() => declareRoute({ ...base, ...fields, class: routeClass, [flag]: true, countsAsUse: true } as never), `${routeClass} ${flag}`).toThrow(
          new RegExp(`states ${flag}`),
        );
      }
    }
    // @ts-expect-error: a gated route's origin rule comes from its class.
    expect(() => declareRoute({ ...base, class: "personOnly", appOriginOnly: true, countsAsUse: true })).toThrow(/states appOriginOnly/);
  });

  it("refuses, in the type checker, a gated POST without countsAsUse and countsAsUse on a gated GET", () => {
    // @ts-expect-error: countsAsUse is required on a non-GET route that gets the session cookie (story 1.6's D-1).
    expect(declareRoute({ ...base, class: "personOnly" }).class).toBe("personOnly");
    // @ts-expect-error: a GET never counts as use.
    expect(declareRoute({ ...base, method: "GET", class: "read", countsAsUse: false }).class).toBe("read");
  });

  it("accepts a reviewer-link and an update-secret declaration with no flags (deferred-intake row 29)", () => {
    expect(declareRoute({ ...base, method: "GET", class: "reviewerLink" }).class).toBe("reviewerLink");
    expect(declareRoute({ ...base, class: "updateSecret" }).class).toBe("updateSecret");
  });
});

describe("the declarations in the source (story 1.8, D-4, D-6)", { timeout: 60_000 }, () => {
  it("are made only in shared/routes.ts, shared/testRoutes.ts and shared/activitySeed.ts", () => {
    // The read covers the JavaScript sources too (server/reviewApi.mjs among them). The acceptance
    // seed route (story 1.14, spec 6, D-17) is declared in shared/activitySeed.ts, only when its build
    // constant is on (tests/activity-seed-absent.test.mjs).
    expect(Object.keys(SOURCES)).toContain("../server/reviewApi.mjs");
    const namers = declareRouteNamers(SOURCES);
    expect(namers).toContain("../shared/routes.ts");
    for (const path of namers) expect(["../shared/routes.ts", "../shared/testRoutes.ts", "../shared/activitySeed.ts"], path).toContain(path);
  });

  it("would catch a declaration made anywhere else", () => {
    const planted = { ...SOURCES, "../server/api/handlers.ts": `${SOURCES["../server/api/handlers.ts"]}\nconst sneaky = declareRoute({});` };
    expect(declareRouteNamers(planted)).toContain("../server/api/handlers.ts");
  });

  it("read the test-routes constant only through TEST_ROUTES_ON, which the server tests define true", () => {
    const naming = Object.entries(SOURCES)
      .filter(([, text]) => text.includes("__SITE_STUDIO_TEST_ROUTES__"))
      .map(([path]) => path)
      .sort();
    expect(naming).toEqual(["../shared/release.ts", "../shared/testRoutes.ts"]);
    expect(SOURCES["../shared/release.ts"]).not.toMatch(/__SITE_STUDIO_TEST_ROUTES__\s*[^:\s]/);
    expect(TEST_ROUTES_ON).toBe(true);
  });

  it("name /api/reviews as the one address under /api/ answered outside the declarations", async () => {
    for (const address of ANSWERED_OUTSIDE_DECLARATIONS) {
      expect(ROUTE_LIST.filter((route) => route.path.startsWith(address))).toEqual([]);
      expect(SOURCES["../server/index.ts"]).toContain(`"${address}"`);
      const response = await worker.fetch(new Request(ORIGIN + address));
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe("not_available");
    }
    // Every declared address lies under /api/v1/; nothing else under /api/ is answered.
    for (const route of ROUTE_LIST) expect(route.path.startsWith("/api/v1/"), route.id).toBe(true);
    const unknown = await worker.fetch(new Request(`${ORIGIN}/api/elsewhere`));
    expect(((await unknown.json()) as { error: { code: string } }).error.code).toBe("not_found");
  });
});

describe("the declared inputs (story 1.8, D-8, criterion 17)", () => {
  it("have no key that names an actor", () => {
    expect(actorKeyed(ROUTE_LIST)).toEqual([]);
    // The sweep sees every top-level key of every input.
    expect(schemaKeys(ROUTES.accountPassword.input)).toEqual(expect.arrayContaining(["accountId", "currentPassword", "newPassword"]));
  });

  it("would catch an actor-named key, at the top level or nested", () => {
    const routes = ACTOR_KEYS.map((key) => ({ ...ROUTES.invite, id: `with-${key}`, input: z.object({ email: z.string(), [key]: z.string() }).strict() }) as RouteDeclaration);
    const nested = { ...ROUTES.invite, id: "nested", input: z.object({ details: z.object({ actor: z.object({ accountId: z.string() }) }).optional() }).strict() } as RouteDeclaration;
    expect(actorKeyed([...ROUTE_LIST, ...routes, nested])).toEqual([...ACTOR_KEYS.map((key) => `with-${key}`), "nested"]);
  });

  it("except a cable route's waypoints in projectChange, and no other `via`", () => {
    // The sweep finds them, as an addition and as a change declare them.
    const found = declaredKeys(ROUTES.projectChange.input).filter(({ key }) => key === "via");
    expect(found.map(({ path }) => path)).toEqual(["changes[]<route>.values.via", "changes[]<route>.values.via"]);

    const points = z.array(z.object({ lat: z.number(), lng: z.number() }).strict());
    const actor = z.object({ accountId: z.string() }).strict();
    const item = (kind: string, values: z.ZodRawShape, beside: z.ZodRawShape = {}) =>
      z.object({ item: z.literal(kind), values: z.object(values).strict(), ...beside }).strict();
    const keyed = (change: z.ZodObject, beside: z.ZodRawShape = {}, id = "projectChange") =>
      actorKeyed([{ ...ROUTES.projectChange, id, input: z.object({ changes: z.array(z.discriminatedUnion("item", [change])), ...beside }).strict() } as unknown as RouteDeclaration]);

    // The planted declarations are read as the real one is.
    expect(keyed(item("route", { via: points }))).toEqual([]);
    expect(keyed(item("route", { via: points.optional() }))).toEqual([]);
    const refused: [string, string[]][] = [
      ["beside the changes", keyed(item("route", {}), { via: points })],
      ["in a change, beside its values", keyed(item("route", {}, { via: points }))],
      ["in another kind of item", keyed(item("zone", { via: points }))],
      ["deeper in a route's values", keyed(item("route", { details: z.object({ via: points }).strict() }))],
      ["a text", keyed(item("route", { via: z.string() }))],
      ["an actor", keyed(item("route", { via: actor }))],
      ["a list of actors", keyed(item("route", { via: z.array(actor) }))],
      ["a point that also names someone", keyed(item("route", { via: z.array(z.object({ lat: z.number(), lng: z.number(), accountId: z.string() }).strict()) }))],
      ["another key of an actor", keyed(item("route", { via: points, createdBy: z.string() }))],
    ];
    for (const [where, result] of refused) expect(result, where).toEqual(["projectChange"]);
    expect(keyed(item("route", { via: points }), {}, "otherChange")).toEqual(["otherChange"]);
  });
});
