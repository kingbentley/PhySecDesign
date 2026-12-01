// The access gate's test-only routes (story 1.8, D-6). They exist only in the server tests' build:
// `__SITE_STUDIO_TEST_ROUTES__` is `true` in server-tests/vitest.config.mjs's `define` and `false`
// in vite.config.mjs's, so the production build drops everything behind `TEST_ROUTES_ON` and answers
// every test path not found. The constant is read nowhere else (declared in shared/release.ts).
//
// The routes themselves are declared here, with `declareRoute` from shared/routes.ts, by spec 2;
// this file holds none yet.

/** Whether the test-only routes are on: only when the build defines the constant `true`. */
export const TEST_ROUTES_ON: boolean = typeof __SITE_STUDIO_TEST_ROUTES__ === "boolean" && __SITE_STUDIO_TEST_ROUTES__;
