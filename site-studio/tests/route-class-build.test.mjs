// The build fails when a route declares no class (story 1.8, D-5, criterion 11), or when a draft change's input does
// not carry the operation identifier (story 1.19, build 8; D-13), and the test-only routes' constant is off in the
// production build and without a define (D-6).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { register } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = path.join(root, "tests", "fixtures");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");

/** Runs TypeScript's compiler with the arguments, from the project's own copy. */
function tsc(...args) {
  const compiler = path.join(root, "node_modules", "typescript", "bin", "tsc");
  const result = spawnSync(process.execPath, [compiler, ...args, "--pretty", "false"], { cwd: root, encoding: "utf8" });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe("a route declared without a class", () => {
  it("fails the typecheck on that declaration alone, naming the class", () => {
    const fixture = readFileSync(path.join(fixtures, "unclassified-route.ts"), "utf8");
    const line = fixture.split("\n").findIndex((text) => text.includes("// UNCLASSIFIED")) + 1;
    assert.ok(line > 0);
    const { status, output } = tsc("-p", path.join(fixtures, "tsconfig.unclassified-route.json"));
    assert.notEqual(status, 0, output);
    const errors = output.split(/\r?\n/).filter((text) => /error TS\d+/.test(text));
    assert.ok(errors.length > 0, output);
    for (const error of errors) assert.match(error, new RegExp(`unclassified-route\\.ts\\(${line},`), error);
    assert.match(output, /'class'/);
  });

  it("is a fixture no project tsconfig includes", () => {
    for (const config of ["tsconfig.json", "tsconfig.build.json"]) {
      const { include } = JSON.parse(read(config));
      for (const pattern of include) assert.ok(!pattern.startsWith("tests"), `${config}: ${pattern}`);
    }
  });
});

describe("a draft change declared without the operation identifier (story 1.19, build 8)", () => {
  it("fails the typecheck on that declaration alone, naming the field", () => {
    const fixture = readFileSync(path.join(fixtures, "draft-change-route.ts"), "utf8");
    const line = fixture.split("\n").findIndex((text) => text.includes("// NO OPERATION ID")) + 1;
    assert.ok(line > 0);
    const { status, output } = tsc("-p", path.join(fixtures, "tsconfig.draft-change-route.json"));
    assert.notEqual(status, 0, output);
    const errors = output.split(/\r?\n/).filter((text) => /error TS\d+/.test(text));
    assert.ok(errors.length > 0, output);
    for (const error of errors) assert.match(error, new RegExp(`draft-change-route\\.ts\\(${line},`), error);
    assert.match(output, /operationId/);
  });
});

describe("npm run build", () => {
  it("starts with the production typecheck, before Vite builds anything", () => {
    const { scripts } = JSON.parse(read("package.json"));
    assert.ok(scripts.build.startsWith("tsc -p tsconfig.build.json --noEmit && vite build"), scripts.build);
    // The full typecheck, tests included, stays its own command.
    assert.equal(scripts.typecheck, "tsc -p tsconfig.json --noEmit");
  });

  it("typechecks the production sources only: shared/ and server/, not the tests", () => {
    const config = JSON.parse(read("tsconfig.build.json"));
    assert.equal(config.extends, "./tsconfig.json");
    assert.deepEqual(config.include, ["shared/**/*.ts", "server/**/*.ts"]);
    assert.equal(config.files, undefined);
  });
});

describe("the test-only routes' constant", () => {
  it("is defined false in the production build's configuration and true only in the server tests'", () => {
    assert.match(read("vite.config.mjs"), /__SITE_STUDIO_TEST_ROUTES__:\s*JSON\.stringify\(false\)/);
    assert.match(read("server-tests/vitest.config.mjs"), /__SITE_STUDIO_TEST_ROUTES__:\s*JSON\.stringify\(true\)/);
  });

  it("is false again in the server tests' production-routes project, which runs the walk over the served routes (story 1.19, build 6)", () => {
    const config = read("server-tests/vitest.config.mjs");
    const walk = /const ROUTE_WALK_TEST = "([^"]+)";/.exec(config)?.[1];
    // A name that matches no file would leave the project empty, and the run green.
    assert.ok(walk && existsSync(path.join(root, walk)), `no such file: ${walk}`);
    assert.match(
      config,
      /define: \{ __SITE_STUDIO_TEST_ROUTES__: JSON\.stringify\(false\) \},\s*test: \{ name: "production-routes", include: \[ROUTE_WALK_TEST\], provide: \{ servedRoutes: "production" \} \}/,
    );
  });

  it("is in no browser-test harness file (deferred-intake row 44)", () => {
    for (const file of ["browser-tests/playwright.config.mjs", "browser-tests/serve.mjs"]) {
      assert.ok(!read(file).includes("__SITE_STUDIO_TEST_ROUTES__"), file);
    }
  });

  it("leaves TEST_ROUTES_ON false, without an error, when shared/testRoutes.ts loads without a define", async () => {
    // shared/testRoutes.ts imports the other shared modules without extensions, as the bundler and
    // workerd resolve them (story 1.8, spec 2), so this process resolves a relative import that is not
    // found to the same path with `.ts`. `register` (not `registerHooks`, which needs Node 22.15) works
    // on every Node the engines field allows. Only this test file's process has the hook, and it acts
    // only on a relative import that would otherwise fail.
    const hook = `export async function resolve(specifier, context, nextResolve) {
      try {
        return await nextResolve(specifier, context);
      } catch (error) {
        if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
        return nextResolve(specifier + ".ts", context);
      }
    }`;
    register(`data:text/javascript,${encodeURIComponent(hook)}`);
    const { SERVED_ROUTE_LIST, TEST_ROUTES, TEST_ROUTES_ON } = await import("../shared/testRoutes.ts");
    assert.equal(TEST_ROUTES_ON, false);
    // Off: no test route is declared or served (D-6).
    assert.equal(TEST_ROUTES, null);
    assert.ok(SERVED_ROUTE_LIST.length > 0);
    assert.ok(SERVED_ROUTE_LIST.every((route) => !route.path.startsWith("/api/v1/test/")));
  });
});
