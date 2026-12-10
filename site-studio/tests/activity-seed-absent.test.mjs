// Story 1.14, spec 6 (D-17), matrix row "Absent": the acceptance seed route is absent from every
// build made without `SITE_STUDIO_ACTIVITY_SEED=1`. As tests/route-class-build.test.mjs does for the
// test-only routes, this reads sources and configuration, never a built bundle:
// - vite.config.mjs defines `__SITE_STUDIO_ACTIVITY_SEED__` false without the variable (and with any
//   value but "1"), true only with it; the server tests define it false, and true only in the seed's
//   own project, which runs only the seed's own test;
// - every declaration and registration of the seed sits behind the constant;
// - the production `ROUTES` holds no `/api/v1/acceptance/` path, and the shared modules, loaded
//   without a define, declare and serve no seed route.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");
const CONSTANT = "__SITE_STUDIO_ACTIVITY_SEED__";
const VARIABLE = "SITE_STUDIO_ACTIVITY_SEED";
const PREFIX = "/api/v1/acceptance/";

/** Every production source file under `dirs`: .ts, .tsx, .js, .jsx and .mjs, by path from site-studio/. */
function sources(dirs) {
  const found = {};
  const walk = (relative) => {
    for (const name of readdirSync(path.join(root, relative))) {
      const child = path.posix.join(relative, name);
      if (statSync(path.join(root, child)).isDirectory()) walk(child);
      else if (/\.(?:ts|tsx|js|jsx|mjs)$/.test(name)) found[child] = read(child);
    }
  };
  for (const dir of dirs) walk(dir);
  return found;
}

// `text` without its comments (line comments, and block comments), for counting code only.
function code(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** The text of the block that starts at `opening` (the index of its `{`), braces balanced. */
function blockAt(text, opening) {
  assert.equal(text[opening], "{");
  let depth = 0;
  for (let index = opening; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(opening, index + 1);
    }
  }
  throw new Error("unbalanced block");
}

/** vite.config.mjs's `define`, evaluated in a child process with `value` as the variable (undefined: unset). */
function viteDefine(value) {
  const env = { ...process.env };
  delete env[VARIABLE];
  if (value !== undefined) env[VARIABLE] = value;
  const script = "const m = await import('./vite.config.mjs'); process.stdout.write(JSON.stringify(m.default.define));";
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

describe("the seed's constant in the build configuration (D-17)", () => {
  it("is false without the variable, and with any value but 1", () => {
    for (const value of [undefined, "", "0", "true", "yes", " 1", "1 "]) {
      assert.equal(viteDefine(value)[CONSTANT], "false", `${VARIABLE}=${JSON.stringify(value)}`);
    }
  });

  it("is true only when the build's environment has the variable set to 1", () => {
    assert.equal(viteDefine("1")[CONSTANT], "true");
  });

  it("is decided by the variable alone in vite.config.mjs, never written true", () => {
    const config = read("vite.config.mjs");
    assert.match(config, new RegExp(`${CONSTANT}:\\s*JSON\\.stringify\\(process\\.env\\.${VARIABLE}\\s*===\\s*"1"\\)`));
    assert.doesNotMatch(config, new RegExp(`${CONSTANT}:\\s*JSON\\.stringify\\(true\\)`));
    assert.doesNotMatch(config, new RegExp(`${CONSTANT}:\\s*["'\`]true`));
  });

  it("is false in the server tests, and true only in the project that runs the seed's own test", () => {
    const config = read("server-tests/vitest.config.mjs");
    const defines = [...config.matchAll(new RegExp(`${CONSTANT}:\\s*JSON\\.stringify\\((\\w+)\\)`, "g"))].map((match) => match[1]);
    assert.deepEqual(defines, ["false", "true"]);
    // The top-level define (false) comes before the projects; the true one is in the seed's project.
    const projects = config.indexOf("projects:");
    assert.ok(projects > 0);
    assert.ok(config.indexOf(`${CONSTANT}: JSON.stringify(false)`) < projects);
    assert.ok(config.indexOf(`${CONSTANT}: JSON.stringify(true)`) > projects);
    assert.match(config, /const SEED_TEST = "server-tests\/activity-seed\.test\.ts";/);
    assert.match(config, /name: "server", include: \["server-tests\/\*\*\/\*\.test\.ts"\], exclude: \[SEED_TEST\]/);
    assert.match(config, /define: \{ __SITE_STUDIO_ACTIVITY_SEED__: JSON\.stringify\(true\) \},\s*test: \{ name: "activity-seed", include: \[SEED_TEST\] \}/);
  });

  it("is in no browser-test harness file", () => {
    for (const file of ["browser-tests/playwright.config.mjs", "browser-tests/serve.mjs"]) assert.ok(!read(file).includes(CONSTANT), file);
  });
});

describe("the seed's declarations and registrations (D-17)", () => {
  const all = sources(["shared", "server", "src", "scripts", "deploy"]);

  it("name the constant only in shared/release.ts (its declaration) and shared/activitySeed.ts", () => {
    const naming = Object.keys(all).filter((file) => all[file].includes(CONSTANT)).sort();
    assert.deepEqual(naming, ["shared/activitySeed.ts", "shared/release.ts"]);
    // release.ts declares it, beside the test routes' constant, and reads nothing from it.
    const release = all["shared/release.ts"];
    assert.match(release, new RegExp(`const ${CONSTANT}: boolean \\| undefined;`));
    assert.ok(release.indexOf(CONSTANT) > release.indexOf("const __SITE_STUDIO_TEST_ROUTES__"));
    assert.equal(release.split(CONSTANT).length - 1, 1, "release.ts names the constant once");
  });

  it("read the constant once, as ACTIVITY_SEED_ON, which a build without the define treats as off", () => {
    const seed = all["shared/activitySeed.ts"];
    assert.match(seed, new RegExp(`export const ACTIVITY_SEED_ON: boolean = typeof ${CONSTANT} === "boolean" && ${CONSTANT};`));
    assert.equal(code(seed).split(CONSTANT).length - 1, 2, "read in that one line, and nowhere else in the code");
  });

  it("declare the route only inside a function called only when the constant is on", () => {
    const seed = all["shared/activitySeed.ts"];
    const declares = [...seed.matchAll(/\bdeclareRoute\(/g)];
    assert.equal(declares.length, 1);
    const fn = seed.indexOf("function declareActivitySeed()");
    assert.ok(fn >= 0);
    const body = blockAt(seed, seed.indexOf("{", fn));
    assert.ok(body.includes("declareRoute("), "the declaration is inside declareActivitySeed");
    const calls = [...seed.matchAll(/\bdeclareActivitySeed\(\)/g)];
    assert.equal(calls.length, 2, "defined once and called once");
    assert.match(seed, /export const ACTIVITY_SEED_ROUTE: [^=]+ = ACTIVITY_SEED_ON \? declareActivitySeed\(\) : null;/);
  });

  it("put the path under /api/v1/acceptance/ in shared/activitySeed.ts alone among the served sources, inside the declaring function", () => {
    // The acceptance script under deploy/ calls the path; it is run from a workstation, never served.
    const served = Object.keys(all).filter((file) => /^(?:shared|server|src)\//.test(file));
    const naming = served.filter((file) => all[file].includes(PREFIX)).sort();
    assert.deepEqual(naming, ["shared/activitySeed.ts"]);
    const seed = all["shared/activitySeed.ts"];
    const body = blockAt(seed, seed.indexOf("{", seed.indexOf("function declareActivitySeed()")));
    assert.equal(seed.split(PREFIX).length - 1, 1);
    assert.ok(body.includes(`"${PREFIX}activity-seed"`));
  });

  it("serve the route only through the served-route list, when it is declared", () => {
    const testRoutes = all["shared/testRoutes.ts"];
    assert.match(testRoutes, /ACTIVITY_SEED_ROUTE \? \[ACTIVITY_SEED_ROUTE\] : \[\]/);
    assert.ok(!all["shared/routes.ts"].includes("activitySeed"), "shared/routes.ts never names the seed");
  });

  it("give the handler only when the constant is on, and the router finds it only there", () => {
    const handler = all["server/api/activitySeedHandler.ts"];
    assert.match(handler, /export const ACTIVITY_SEED_HANDLERS: [^=]+ = ACTIVITY_SEED_ON \? activitySeedHandlers\(\) : null;/);
    assert.equal([...handler.matchAll(/\bactivitySeedHandlers\(\)/g)].length, 2);
    const router = all["server/api/router.ts"];
    assert.match(router, /if \(ACTIVITY_SEED_HANDLERS && Object\.hasOwn\(ACTIVITY_SEED_HANDLERS, id\)\)/);
    assert.ok(!all["server/api/handlers.ts"].includes("activitySeed"), "the production handlers never name the seed");
  });

  it("register the object's operation only inside a block run when the constant is on", () => {
    const installation = all["server/installation/Installation.ts"];
    const registrations = [...installation.matchAll(/ops\.set\("activitySeed"/g)];
    assert.equal(registrations.length, 1);
    const guard = installation.indexOf("if (ACTIVITY_SEED_ON) {");
    assert.ok(guard >= 0);
    const block = blockAt(installation, guard + "if (ACTIVITY_SEED_ON) ".length);
    assert.ok(block.includes('ops.set("activitySeed"'), "the registration is inside the guarded block");
    // Beside the import of shared/activitySeed.ts, the seed is named only inside the block.
    const named = code(installation).replaceAll('from "../../shared/activitySeed"', "");
    assert.equal(named.split("activitySeed").length - 1, code(block).split("activitySeed").length - 1, "Installation.ts names the seed only inside the block");
    assert.equal([...installation.matchAll(/if \(ACTIVITY_SEED_ON\)/g)].length, 1);
  });
});

describe("the shared modules loaded without a define (D-17)", () => {
  it("declare no seed route and serve nothing under /api/v1/acceptance/; the production ROUTES holds none", async () => {
    // As tests/route-class-build.test.mjs does: shared/ imports its siblings without extensions, so a
    // relative import that is not found is retried with `.ts`, in this test file's process only.
    const hook = `export async function resolve(specifier, context, nextResolve) {
      try {
        return await nextResolve(specifier, context);
      } catch (error) {
        if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
        return nextResolve(specifier + ".ts", context);
      }
    }`;
    register(`data:text/javascript,${encodeURIComponent(hook)}`);
    const { ACTIVITY_SEED_ON, ACTIVITY_SEED_ROUTE } = await import("../shared/activitySeed.ts");
    const { SERVED_ROUTE_LIST } = await import("../shared/testRoutes.ts");
    const { ROUTES, ROUTE_LIST } = await import("../shared/routes.ts");
    assert.equal(ACTIVITY_SEED_ON, false);
    assert.equal(ACTIVITY_SEED_ROUTE, null);
    assert.ok(Object.values(ROUTES).every((route) => !route.path.startsWith(PREFIX)));
    assert.ok(!Object.hasOwn(ROUTES, "activitySeed"));
    assert.ok(ROUTE_LIST.length > 0);
    assert.ok(SERVED_ROUTE_LIST.every((route) => !route.path.startsWith(PREFIX) && route.id !== "activitySeed"));
  });
});
