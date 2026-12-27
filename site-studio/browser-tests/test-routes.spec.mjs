import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

// The gate's test-only routes are not in the production build (story 1.8, spec 7; criterion 12,
// CAP-6; D-6). D-6 reads "a deployed installation" as the production build served by Cloudflare's
// runtime: the Worker these browser tests serve, built by `npm run build` with
// `__SITE_STUDIO_TEST_ROUTES__` false. Requests only, no page, on the browser project's own server
// (which changes nothing there: an unknown path is answered before any session or input is read).
// Each test route, with its method, answers 404 `not_found`, as any unknown `/api/v1/` path does; and
// the bundle under dist/worker/ holds no test path at all, which tells "absent" from "present but
// refused" (`testUpdateSecret` would answer 404 `not_found` even if present, review findings E10,
// S10). The source map is left out: it records the sources the build read, test modules included,
// and is not served code (spec 2's note).

const APP = { "x-site-survey-design": "1" };
const TEST_PREFIX = "/api/v1/test/";
const PROJECT_ID = "00000000-0000-4000-8000-0000000000b1";

/** D-6's six test routes, with the method and the input each takes in the test build. */
const TEST_ROUTES = [
  { method: "GET", path: `${TEST_PREFIX}project-read?projectId=${PROJECT_ID}` },
  { method: "POST", path: `${TEST_PREFIX}project-change`, data: { projectId: PROJECT_ID } },
  { method: "POST", path: `${TEST_PREFIX}person-only`, data: { accountId: "someone", projectId: PROJECT_ID } },
  { method: "POST", path: `${TEST_PREFIX}unclassified`, data: {} },
  { method: "GET", path: `${TEST_PREFIX}reviewer-link` },
  { method: "POST", path: `${TEST_PREFIX}update-secret`, data: {} },
];

/** site-studio/dist/worker/, the built Worker these tests serve. */
const WORKER_DIR = fileURLToPath(new URL("../dist/worker/", import.meta.url));

/** Every file under `dir` but source maps, as `{ name, text }`. */
function bundleFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith(".map"))
    .map((entry) => {
      const file = join(entry.parentPath ?? entry.path, entry.name);
      return { name: file, text: readFileSync(file, "latin1") };
    });
}

for (const route of TEST_ROUTES) {
  test(`the built Worker answers ${route.method} ${route.path.split("?")[0]} 404 not_found (criterion 12)`, async ({ request, baseURL }) => {
    const options = { headers: { origin: baseURL, ...APP }, ...(route.data ? { data: route.data } : {}) };
    const reply = route.method === "GET" ? await request.get(route.path, options) : await request.post(route.path, options);
    expect(reply.status()).toBe(404);
    expect((await reply.json()).error.code).toBe("not_found");
  });
}

test("the built Worker's bundle under dist/worker/ holds no /api/v1/test/ path, and does hold the production routes (criterion 12)", () => {
  const files = bundleFiles(WORKER_DIR);
  const scripts = files.filter((file) => /\.(m?js)$/.test(file.name));
  expect(scripts.length, "the bundle has script files to read").toBeGreaterThan(0);
  // The control: the same reading finds a production path, so an empty or unreadable bundle cannot pass.
  expect(scripts.some((file) => file.text.includes("/api/v1/projects")), "the bundle holds the production routes").toBe(true);
  const holding = files.filter((file) => file.text.includes(TEST_PREFIX)).map((file) => file.name);
  expect(holding, "files holding a test path").toEqual([]);
});
