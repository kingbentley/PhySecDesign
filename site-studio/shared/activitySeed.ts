import { z } from "zod";
import { accountIdField, declareRoute } from "./routes";

// The acceptance seed route (story 1.14, spec 6, D-17): `activitySeed` appends up to 1,000 numbered
// `name_changed` entries of the signed-in administrator, so the deployed export run can fill a
// throwaway installation's log with 100,000 entries in 100 requests. It exists only in an acceptance
// build: `__SITE_STUDIO_ACTIVITY_SEED__` is `true` only when vite.config.mjs builds with
// `SITE_STUDIO_ACTIVITY_SEED=1`, and in the seed's own server-test project
// (server-tests/vitest.config.mjs); every other build and server test defines it `false`, so the
// declaration below is never made and the bundler drops it with its path. The constant is read
// nowhere else (declared in shared/release.ts).
//
// As shared/testRoutes.ts does for the access gate's test routes, the route is declared inside a
// function called only when `ACTIVITY_SEED_ON` is true, and served through the served-route list
// (`SERVED_ROUTE_LIST` in shared/testRoutes.ts), never `ROUTES`. Its handler
// (server/api/activitySeedHandler.ts) and its object operation (server/installation/Installation.ts)
// are likewise made only when the constant is on. SPEC's Never list names this route as the one
// exception to "no route writes the log", in an acceptance build only.

/** Whether the acceptance seed route is on: only when the build defines the constant `true`. */
export const ACTIVITY_SEED_ON: boolean = typeof __SITE_STUDIO_ACTIVITY_SEED__ === "boolean" && __SITE_STUDIO_ACTIVITY_SEED__;

/** The most entries one seed call appends (D-17). */
export const ACTIVITY_SEED_MAX = 1000;

/** The largest number the first seeded entry may have; the run numbers from 1 to 100,000. */
export const ACTIVITY_SEED_START_MAX = 1_000_000_000;

/**
 * The seed route, declared only when it is on, with its schemas, so a build without it holds none of
 * them. The input's `accountId` is the page binding the administrator-only class requires, so it is
 * always the signed-in administrator; `count` entries are appended, the first numbered `start`. The
 * reply says how many were appended, all in one step.
 */
function declareActivitySeed() {
  return declareRoute({
    id: "activitySeed",
    method: "POST",
    path: "/api/v1/acceptance/activity-seed",
    input: z
      .object({
        accountId: accountIdField,
        count: z.number().int().min(1).max(ACTIVITY_SEED_MAX),
        start: z.number().int().min(1).max(ACTIVITY_SEED_START_MAX),
      })
      .strict(),
    reply: z.object({ appended: z.number().int().min(1).max(ACTIVITY_SEED_MAX) }).strict(),
    summary: "Acceptance build only: appends up to 1,000 numbered entries for the export check. Absent from every other build.",
    class: "administratorOnly",
    bindsAccount: true,
    // A test harness's call, not a person's use of the session.
    countsAsUse: false,
  });
}

/** The seed route, or null when it is off (every build but an acceptance build). */
export const ACTIVITY_SEED_ROUTE: ReturnType<typeof declareActivitySeed> | null = ACTIVITY_SEED_ON ? declareActivitySeed() : null;
