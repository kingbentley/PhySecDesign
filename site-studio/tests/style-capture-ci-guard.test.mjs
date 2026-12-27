// Story 1.21, spec 2, deferred I10: the style capture (browser-tests/style-capture.spec.mjs) runs only when
// STYLE_CAPTURE_OUT names an output folder, and CI must never set it. The capture also skips itself when CI
// is set, and this test fails if any file under .github/ (workflows, actions, anything else) or any script
// in site-studio/package.json names STYLE_CAPTURE_OUT, so a change to the workflows, the actions or the
// package scripts cannot start it (a variable set elsewhere, such as in CI's own settings, is not seen). The skip must be
// a real top-level `test.skip(...)` call of the capture file, read with @babel/parser, so a commented-out
// line does not count (review G9). CI_GUARD_ROOT names another repository root (a scratch folder with its
// own .github/ and site-studio/package.json), so a breach can be planted without touching the repository.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// @babel/parser comes with Vite's React plugin; it is not a dependency of its own.
const require = createRequire(import.meta.url);
let parse;
try {
  ({ parse } = require("@babel/parser"));
} catch (error) {
  throw new Error(`tests/style-capture-ci-guard.test.mjs needs @babel/parser (installed with @vitejs/plugin-react); it could not be loaded: ${error.message}`);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = process.env.CI_GUARD_ROOT ? path.resolve(process.env.CI_GUARD_ROOT) : path.resolve(here, "..", "..");
const github = path.join(repositoryRoot, ".github");
const packageFile = path.join(repositoryRoot, "site-studio", "package.json");
const NAME = "STYLE_CAPTURE_OUT";

/** Every file under `directory`, at any depth (a workflow can be a .yml, a .yaml or a composite action beside them). */
function filesUnder(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(full));
    else found.push(full);
  }
  return found;
}

/** Every file:line under `root`/.github that names the variable. */
export function githubBreaches(root) {
  const breaches = [];
  for (const file of filesUnder(path.join(root, ".github"))) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (line.includes(NAME)) breaches.push(`${path.relative(root, file).split(path.sep).join("/")}:${index + 1}`);
    });
  }
  return breaches;
}

/** The names of the scripts in `root`/site-studio/package.json that name the variable. */
export function packageBreaches(root) {
  const scripts = JSON.parse(readFileSync(path.join(root, "site-studio", "package.json"), "utf8")).scripts ?? {};
  return Object.entries(scripts).filter(([, command]) => String(command).includes(NAME)).map(([name]) => name);
}

test(`no file under .github/ names ${NAME}`, () => {
  if (!existsSync(github)) {
    // A planted root may have none; the real repository must have its workflows, or this guard checks nothing.
    assert.ok(process.env.CI_GUARD_ROOT, `${github} does not exist: the guard would check nothing (a moved test file, or a wrong root)`);
    return;
  }
  assert.ok(process.env.CI_GUARD_ROOT || filesUnder(github).some((f) => /[\\/]workflows[\\/]/.test(f)), `${github} holds no workflow: the guard would check nothing`);
  const breaches = githubBreaches(repositoryRoot);
  assert.deepEqual(
    breaches,
    [],
    `${NAME} starts the style capture, which CI must never run (it needs an empty folder and writes hundreds of files). Named in: ${breaches.join(", ")}`,
  );
});

test(`no script in site-studio/package.json names ${NAME}`, () => {
  if (!existsSync(packageFile)) {
    assert.ok(process.env.CI_GUARD_ROOT, `${packageFile} does not exist: the guard would check nothing`);
    return;
  }
  const breaches = packageBreaches(repositoryRoot);
  assert.deepEqual(breaches, [], `${NAME} starts the style capture, which CI must never run; named in the package scripts: ${breaches.join(", ")}`);
});

// The argument the capture's skip must have, written as the source writes it (whitespace collapsed).
const SKIP_CONDITION = "!process.env.STYLE_CAPTURE_OUT || Boolean(process.env.CI)";

/** Whether `source` has a top-level `test.skip(<SKIP_CONDITION>, ...)` call statement (not in a comment, a string or a function). */
export function skipsWhenAskedOnly(source) {
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  return ast.program.body.some((statement) => {
    if (statement.type !== "ExpressionStatement" || statement.expression.type !== "CallExpression") return false;
    const { callee, arguments: args } = statement.expression;
    const isTestSkip = callee.type === "MemberExpression" && !callee.computed && callee.object.type === "Identifier" && callee.object.name === "test" && callee.property.type === "Identifier" && callee.property.name === "skip";
    if (!isTestSkip || args.length < 1) return false;
    return source.slice(args[0].start, args[0].end).replace(/\s+/g, " ").trim() === SKIP_CONDITION;
  });
}

test("the capture skips itself when CI is set", () => {
  const file = path.join(here, "..", "browser-tests", "style-capture.spec.mjs");
  assert.ok(
    skipsWhenAskedOnly(readFileSync(file, "utf8")),
    `browser-tests/style-capture.spec.mjs must call test.skip(${SKIP_CONDITION}, ...) at its top level, so every test is skipped when STYLE_CAPTURE_OUT is unset or CI is set`,
  );
});

test("reader: only a real top-level test.skip call with the condition counts", () => {
  const ok = `import { test } from "@playwright/test";\ntest.skip(${SKIP_CONDITION}, "why");\n`;
  assert.equal(skipsWhenAskedOnly(ok), true);
  assert.equal(skipsWhenAskedOnly(ok.replace(SKIP_CONDITION, "!process.env.STYLE_CAPTURE_OUT ||\n  Boolean(process.env.CI)")), true, "line breaks inside the condition are allowed");
  for (const source of [
    `// test.skip(${SKIP_CONDITION}, "why");\n`,
    `/* test.skip(${SKIP_CONDITION}, "why"); */\n`,
    `const s = "test.skip(${SKIP_CONDITION})";\n`,
    `function never() { test.skip(${SKIP_CONDITION}, "why"); }\n`,
    `if (false) test.skip(${SKIP_CONDITION}, "why");\n`,
    `test.skip(!process.env.STYLE_CAPTURE_OUT, "why");\n`,
    `test.skip(Boolean(process.env.CI) || !process.env.STYLE_CAPTURE_OUT, "why");\n`,
    `test.only(${SKIP_CONDITION}, "why");\n`,
    "",
  ]) {
    assert.equal(skipsWhenAskedOnly(source), false, source);
  }
});

test("reader: the scan finds the variable at any depth of .github/ and in a package script, and nothing else", () => {
  const root = mkdtempSync(path.join(tmpdir(), "ci-guard-"));
  try {
    mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
    mkdirSync(path.join(root, ".github", "actions", "capture"), { recursive: true });
    mkdirSync(path.join(root, "site-studio"));
    writeFileSync(path.join(root, ".github", "workflows", "test.yml"), "name: test\non: push\n");
    writeFileSync(path.join(root, "site-studio", "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
    assert.deepEqual(githubBreaches(root), []);
    assert.deepEqual(packageBreaches(root), []);
    writeFileSync(path.join(root, ".github", "actions", "capture", "action.yml"), `runs:\n  env:\n    ${NAME}: out\n`);
    writeFileSync(path.join(root, ".github", "dependabot.yml"), `# ${NAME}\n`);
    writeFileSync(path.join(root, "site-studio", "package.json"), JSON.stringify({ scripts: { test: "node --test", capture: `${NAME}=out playwright test` } }));
    assert.deepEqual(githubBreaches(root).sort(), [".github/actions/capture/action.yml:3", ".github/dependabot.yml:1"]);
    assert.deepEqual(packageBreaches(root), ["capture"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
