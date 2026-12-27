// Server tests inside Cloudflare's runtime (workerd), through @cloudflare/vitest-plugin, using
// the Cloudflare host configuration itself.
//
// Three projects (story 1.14, spec 6; D-17). "server" is every server test, with the acceptance seed
// route's constant `__SITE_STUDIO_ACTIVITY_SEED__` false, as in a production build, so every sweep
// over the routes and the object's operations sees the production ones. "activity-seed" is the seed's
// own test alone, with the constant true, as a build made with `SITE_STUDIO_ACTIVITY_SEED=1`.
// "production-routes" (story 1.19, build 6) runs the walk over the served routes with access tokens once more,
// with the test-only routes off, so that it sees the list a production build has.
//
// Email (story 1.17, spec 2; D-18): the "server" project starts a stand-in email service on this machine
// (email-stand-in.mjs), and `EMAIL_STAND_IN` points every object at it, so no test reaches a real one.
//
// SMTP (story 1.18, build 1b; D-17): that project also starts a throwaway mail server (smtp-stand-in.mjs),
// with certificates made for this run. The local runtime trusts their authority through
// `NODE_EXTRA_CA_CERTS`, which the test plugin reads once, as it loads: so it is set first, and the plugin
// imported after it.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { PORT_VARIABLE, standInPort } from "./email-stand-in.mjs";
import { SMTP_PORTS_VARIABLE, smtpPorts } from "./smtp-stand-in.mjs";
import { trustedAuthority } from "./test-certificates.mjs";

process.env.NODE_EXTRA_CA_CERTS = trustedAuthority();
const { cloudflareTest } = await import("@cloudflare/vitest-plugin");

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

// A deployment key for this run only (story 1.5), generated when the configuration loads and
// passed as the Worker's `DEPLOYMENT_KEY` binding for the route tests; never written to a file.
// Store-level tests pass keys of their own.
const deploymentKey = randomBytes(32).toString("base64url");

/** Free ports, all different: every probe stays open until the last one has its port. */
async function freePorts(count) {
  const probes = await Promise.all(
    Array.from({ length: count }, () => new Promise((resolve, reject) => {
      const probe = createServer().once("error", reject);
      probe.listen(0, "127.0.0.1", () => resolve(probe));
    })),
  );
  const ports = probes.map((probe) => probe.address().port);
  await Promise.all(probes.map((probe) => new Promise((resolve) => probe.close(resolve))));
  return ports;
}

// The stand-ins' ports: free ones, chosen here because the binding is made before `globalSetup` runs. The
// configuration loads once for each project, so the first load's choice is kept for this process. A preset
// value that is no port stops the run here (`standInPort`, `smtpPorts`).
const [emailPort, ...mailPorts] = await freePorts(4);
process.env[PORT_VARIABLE] ??= String(emailPort);
process.env[SMTP_PORTS_VARIABLE] ??= mailPorts.join(",");
const emailStandIn = `http://127.0.0.1:${standInPort()}`;
const { control, ...smtp } = smtpPorts();
const smtpStandIn = { control: `http://127.0.0.1:${control}`, ...smtp };

const STAND_IN_SETUPS = ["./email-stand-in.mjs", "./smtp-stand-in.mjs"].map((file) => fileURLToPath(new URL(file, import.meta.url)));

/** The seed route's own server test (story 1.14, spec 6), run only with the seed's constant on. */
const SEED_TEST = "server-tests/activity-seed.test.ts";

/** The walk over the served routes (story 1.19, build 6), run with and without the test-only routes. */
const ROUTE_WALK_TEST = "server-tests/token-routes.test.ts";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  define: {
    __SITE_STUDIO_RELEASE__: JSON.stringify(version),
    // The access gate's test-only routes are on in the server tests only (shared/testRoutes.ts), and off
    // again in the "production-routes" project below.
    __SITE_STUDIO_TEST_ROUTES__: JSON.stringify(true),
    // The acceptance seed route is off here, as in a production build (shared/activitySeed.ts); only
    // the "activity-seed" project below turns it on.
    __SITE_STUDIO_ACTIVITY_SEED__: JSON.stringify(false),
  },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: fileURLToPath(new URL("../deploy/cloudflare/wrangler.jsonc", import.meta.url)) },
      miniflare: { bindings: { DEPLOYMENT_KEY: deploymentKey, EMAIL_STAND_IN: emailStandIn, SMTP_STAND_IN: smtpStandIn } },
    }),
  ],
  test: {
    // Says which list the walk must find, so that neither project can pass with the other's constant.
    provide: { servedRoutes: "with test routes" },
    projects: [
      {
        extends: true,
        test: { name: "server", include: ["server-tests/**/*.test.ts"], exclude: [SEED_TEST], globalSetup: STAND_IN_SETUPS },
      },
      {
        extends: true,
        define: { __SITE_STUDIO_ACTIVITY_SEED__: JSON.stringify(true) },
        test: { name: "activity-seed", include: [SEED_TEST] },
      },
      {
        extends: true,
        define: { __SITE_STUDIO_TEST_ROUTES__: JSON.stringify(false) },
        test: { name: "production-routes", include: [ROUTE_WALK_TEST], provide: { servedRoutes: "production" } },
      },
    ],
  },
});
