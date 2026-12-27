import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createReviewApi } from "./server/reviewApi.mjs";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const localReviewApi = createReviewApi({ directory: fileURLToPath(new URL("./.review-data/", import.meta.url)) });
const localReviews = {
  name: "site-studio-local-reviews",
  configureServer(server) { server.middlewares.use(localReviewApi); },
  configurePreviewServer(server) { server.middlewares.use(localReviewApi); },
};

export default defineConfig({
  define: {
    // The release version every object call carries (shared/release.ts).
    __SITE_STUDIO_RELEASE__: JSON.stringify(version),
    // The access gate's test-only routes are off in every build made here (shared/testRoutes.ts).
    __SITE_STUDIO_TEST_ROUTES__: JSON.stringify(false),
    // The acceptance seed route (story 1.14, spec 6, D-17; shared/activitySeed.ts) is in a build only
    // when its environment sets SITE_STUDIO_ACTIVITY_SEED to exactly 1, as the deployed export run
    // does for its throwaway Worker; every other build leaves it out.
    __SITE_STUDIO_ACTIVITY_SEED__: JSON.stringify(process.env.SITE_STUDIO_ACTIVITY_SEED === "1"),
  },
  environments: {
    // The app's files, also used by the Sites package (scripts/prepare-sites-build.mjs).
    client: { build: { outDir: "dist/client" } },
    // The server bundle for both hosts; never dist/server, which belongs to the Sites package.
    worker: { build: { outDir: "dist/worker" } },
  },
  optimizeDeps: {
    include: ["react", "react-dom/client"],
  },
  server: {
    // This machine only by default (also `vite preview`, which inherits it). To reach the dev server
    // from another device on the network, for example a phone, opt in for that run with
    // `npm run dev -- --host` (all addresses) or `--host <address>`: vite's command-line options
    // override this file. Until it stops, anyone on the same network can then reach the app, the
    // local Worker and the local review API (/api/reviews/, whose links are bearer links).
    host: "127.0.0.1",
    // Only used with that opt-in: the name a phone on the network may use for this machine.
    allowedHosts: ["terminal.local"],
    fs: {
      deny: [
        ".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.review-data/**",
        // Local secrets and state: Wrangler's variables, local data and the runtime's storage, and the
        // smoke test's throwaway configuration with its set-up code.
        "**/.dev.vars*", "**/.local/**", "**/.wrangler/**", "**/.smoke-*.capnp",
      ],
    },
    watch: { ignored: ["**/.review-data/**", "**/.wrangler/**"] },
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
  },
  // The review plugin comes before Cloudflare's so that its middleware still answers
  // /api/reviews/ first in development; the Worker refuses that address when deployed.
  plugins: [react(), localReviews, cloudflare({ configPath: "deploy/cloudflare/wrangler.jsonc", viteEnvironment: { name: "worker" } }),
  ],
});
