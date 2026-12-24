import { z } from "zod";
import { operationIdField } from "./accessTokens";
import { actorSchema } from "./actor";
import { INVITATION_ROLES } from "./invitation";
import { MEMBERSHIP_ROLES, projectIdField } from "./projects";
import { ACTIVITY_SEED_ROUTE } from "./activitySeed";
import { accountIdField, declareRoute, draftAccountField, ROUTE_LIST, type RouteDeclaration } from "./routes";

// The access gate's test-only routes (story 1.8, D-6). They exist only in the server tests' build:
// `__SITE_STUDIO_TEST_ROUTES__` is `true` in server-tests/vitest.config.mjs's `define` and `false`
// in vite.config.mjs's, so the production build drops everything behind `TEST_ROUTES_ON` and answers
// every test path not found. The constant is read nowhere else (declared in shared/release.ts). It is
// `false` again in "production-routes", the project of server-tests/vitest.config.mjs that walks the
// served routes as a production build has them (story 1.19, build 6).
//
// The declarations are made inside functions called only when `TEST_ROUTES_ON` is true, so a build
// with the constant `false` has no call to them and drops them with their paths. The router
// (server/api/router.ts) and the gate (server/installation/gate.ts) find routes through
// `SERVED_ROUTE_LIST` and `servedRoute`, which hold the test routes only when they are on, and the
// acceptance seed route (shared/activitySeed.ts) only in an acceptance build.

/** Whether the test-only routes are on: only when the build defines the constant `true`. */
export const TEST_ROUTES_ON: boolean = typeof __SITE_STUDIO_TEST_ROUTES__ === "boolean" && __SITE_STUDIO_TEST_ROUTES__;

/**
 * A declaration with no class, which `declareRoute` refuses at module load and the type checker
 * refuses too: only `testUnclassified` has this type, to show the router refusing such a route
 * (criterion 10). It is never made by `declareRoute`.
 */
export type UnclassifiedTestRoute = Omit<RouteDeclaration, "class"> & { class?: undefined };

/** A route the router may find: a declaration, or, in the test build, the unclassified test route. */
export type ServedRoute = RouteDeclaration | UnclassifiedTestRoute;

const empty = z.object({}).strict();

/** What the read test route answers (D-6): the actor, the installation role and the effective membership. */
export const testProjectReadReply = z
  .object({ actor: actorSchema, role: z.enum(INVITATION_ROLES), membership: z.enum(MEMBERSHIP_ROLES).nullable() })
  .strict();

/** What the change and person-only test routes answer (D-6): the actor the gate supplied. */
export const testActorReply = z.object({ actor: actorSchema }).strict();

/** The test routes the gate decides or refuses (D-6), declared only when they are on. */
function declareTestRoutes() {
  return {
    testProjectRead: declareRoute({
      id: "testProjectRead",
      method: "GET",
      path: "/api/v1/test/project-read",
      input: z.object({ projectId: projectIdField }).strict(),
      reply: testProjectReadReply,
      summary: "Test build only: the gate's decision on reading a project, with the actor, role and membership.",
      class: "read",
      projectField: "projectId",
    }),
    // `actor` is accepted and ignored: the actor is the session's account (criterion 17), or a token's owner. The
    // test routes' own sweep excepts this key by name (server-tests/route-classes.test.ts). A draft change, so it
    // carries an operation identifier (story 1.19, build 8) and, from a session, the page's account (story 2.1).
    testProjectChange: declareRoute({
      id: "testProjectChange",
      method: "POST",
      path: "/api/v1/test/project-change",
      input: z
        .object({
          projectId: projectIdField,
          accountId: draftAccountField,
          actor: z.object({ accountId: z.string().max(100), name: z.string().max(200) }).strict().optional(),
          operationId: operationIdField,
        })
        .strict(),
      reply: testActorReply,
      summary: "Test build only: the gate's decision on a change to a project; records and answers the actor.",
      class: "draftChange",
      projectField: "projectId",
      bindsAccount: true,
      countsAsUse: false,
    }),
    testPersonOnly: declareRoute({
      id: "testPersonOnly",
      method: "POST",
      path: "/api/v1/test/person-only",
      input: z.object({ accountId: accountIdField, projectId: projectIdField }).strict(),
      reply: testActorReply,
      summary: "Test build only: the gate's decision on a person-only change to a project, with the page binding.",
      class: "personOnly",
      projectField: "projectId",
      bindsAccount: true,
      countsAsUse: false,
    }),
    testReviewerLink: declareRoute({
      id: "testReviewerLink",
      method: "GET",
      path: "/api/v1/test/reviewer-link",
      input: empty,
      reply: empty,
      summary: "Test build only: a reviewer-link route, refused until stories 4.10 and 4.11.",
      class: "reviewerLink",
    }),
    testUpdateSecret: declareRoute({
      id: "testUpdateSecret",
      method: "POST",
      path: "/api/v1/test/update-secret",
      input: empty,
      reply: empty,
      summary: "Test build only: an update-secret route, refused until Epic 9.",
      class: "updateSecret",
    }),
  } as const;
}

/** The route with no class (criterion 10), made only when the test routes are on. */
function unclassifiedTestRoute(): UnclassifiedTestRoute {
  return {
    id: "testUnclassified",
    method: "POST",
    path: "/api/v1/test/unclassified",
    input: empty,
    reply: empty,
    summary: "Test build only: a route that declares no class, refused by the router.",
  };
}

export type TestRoutes = ReturnType<typeof declareTestRoutes> & { testUnclassified: UnclassifiedTestRoute };

/**
 * A classified test route's id (story 1.8, spec 6): `admit`'s list of test routes is typed by it.
 * `testUnclassified` is left out, as no operation may accept it (review of spec 6).
 */
export type TestRouteId = keyof ReturnType<typeof declareTestRoutes>;

/** The six test routes by id, or null when they are off. */
export const TEST_ROUTES: TestRoutes | null = TEST_ROUTES_ON ? { ...declareTestRoutes(), testUnclassified: unclassifiedTestRoute() } : null;

/**
 * Every route the router serves: the production declarations, plus the test routes when they are on,
 * plus the acceptance seed route when it is declared (story 1.14, spec 6, D-17: an acceptance build
 * only; shared/activitySeed.ts). The production `ROUTES` never holds either.
 */
export const SERVED_ROUTE_LIST: readonly ServedRoute[] = [
  ...ROUTE_LIST,
  ...(TEST_ROUTES_ON && TEST_ROUTES ? Object.values(TEST_ROUTES) : []),
  ...(ACTIVITY_SEED_ROUTE ? [ACTIVITY_SEED_ROUTE] : []),
];

/** The served routes for a path, whatever their method. */
export function servedRoutesForPath(path: string): ServedRoute[] {
  return SERVED_ROUTE_LIST.filter((route) => route.path === path);
}

/** The served route with this id, if any. */
export function servedRoute(id: string): ServedRoute | undefined {
  return SERVED_ROUTE_LIST.find((route) => route.id === id);
}
