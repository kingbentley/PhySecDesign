// Server tests inside Cloudflare's runtime (workerd), through @cloudflare/vitest-plugin, using
// the Cloudflare host configuration itself.
//
// Two projects (story 1.14, spec 6; D-17). "server" is every server test, with the acceptance seed
// route's constant `__SITE_STUDIO_ACTIVITY_SEED__` false, as in a production build, so every sweep
// over the routes and the object's operations sees the production ones. "activity-seed" is the seed's
// own test alone, with the constant true, as a build made with `SITE_STUDIO_ACTIVITY_SEED=1`.
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// A deployment key for this run only (story 1.5), generated when the configuration loads and
// passed as the Worker's `DEPLOYMENT_KEY` binding for the route tests; never written to a file.
// Store-level tests pass keys of their own.
const deploymentKey = randomBytes(32).toString("base64url");

/** The seed route's own server test (story 1.14, spec 6), run only with the seed's constant on. */
const SEED_TEST = "server-tests/activity-seed.test.ts";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  define: {
    __SITE_STUDIO_RELEASE__: JSON.stringify(version),
    // The access gate's test-only routes are on in the server tests only (shared/testRoutes.ts).
    __SITE_STUDIO_TEST_ROUTES__: JSON.stringify(true),
    // The acceptance seed route is off here, as in a production build (shared/activitySeed.ts); only
    // the "activity-seed" project below turns it on.
    __SITE_STUDIO_ACTIVITY_SEED__: JSON.stringify(false),
  },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: fileURLToPath(new URL("../deploy/cloudflare/wrangler.jsonc", import.meta.url)) },
      miniflare: { bindings: { DEPLOYMENT_KEY: deploymentKey } },
    }),
  ],
  test: {
    projects: [
      {
        extends: true,
        test: { name: "server", include: ["server-tests/**/*.test.ts"], exclude: [SEED_TEST] },
      },
      {
        extends: true,
        define: { __SITE_STUDIO_ACTIVITY_SEED__: JSON.stringify(true) },
        test: { name: "activity-seed", include: [SEED_TEST] },
      },
    ],
  },
});
