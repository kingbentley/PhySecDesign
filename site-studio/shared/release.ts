// The release this build belongs to and the data format it reads and writes.
//
// The release version comes from package.json through a Vite `define` (see vite.config.mjs and
// server-tests/vitest.config.mjs). A build without the define reports a development release, so
// it can never be mistaken for a published one.

declare const __SITE_STUDIO_RELEASE__: string | undefined;

declare global {
  /**
   * Whether this build serves the access gate's test-only routes (story 1.8, D-6): `true` in the
   * server tests' `define` (server-tests/vitest.config.mjs), `false` in the production build's
   * (vite.config.mjs). Read only through `TEST_ROUTES_ON` in shared/testRoutes.ts, which treats a
   * build without the define as off.
   */
  const __SITE_STUDIO_TEST_ROUTES__: boolean | undefined;
  /**
   * Whether this build serves the acceptance seed route (story 1.14, spec 6, D-17): `true` only in a
   * build made with `SITE_STUDIO_ACTIVITY_SEED=1` (vite.config.mjs) and in the seed's own server-test
   * project; `false` in every other build and server test. Read only through `ACTIVITY_SEED_ON` in
   * shared/activitySeed.ts, which treats a build without the define as off.
   */
  const __SITE_STUDIO_ACTIVITY_SEED__: boolean | undefined;
}

export const RELEASE: string =
  typeof __SITE_STUDIO_RELEASE__ === "string" && __SITE_STUDIO_RELEASE__ ? __SITE_STUDIO_RELEASE__ : "0.0.0-dev";

/** The data-format version this build writes. Raised only together with a conversion (AD-20). */
export const DATA_FORMAT_VERSION = 1;

/** The header that carries the caller's release on every call to an object (AD-20). */
export const RELEASE_HEADER = "x-site-studio-release";
