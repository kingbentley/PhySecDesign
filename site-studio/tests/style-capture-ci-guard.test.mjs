// Story 1.21, spec 2, deferred I10: the style capture (browser-tests/style-capture.spec.mjs) runs only when
// STYLE_CAPTURE_OUT names an output folder, and CI must never set it. The capture also skips itself when CI
// is set, and this test fails if any workflow file under .github/workflows/ names STYLE_CAPTURE_OUT, so a
// change to a workflow cannot start it. CI_GUARD_ROOT names another repository root (a scratch folder with
// its own .github/workflows/), so a breach can be planted without touching the repository.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = process.env.CI_GUARD_ROOT ? path.resolve(process.env.CI_GUARD_ROOT) : path.resolve(here, "..", "..");
const workflows = path.join(repositoryRoot, ".github", "workflows");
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

test(`no workflow file names ${NAME}`, () => {
  if (!existsSync(workflows)) {
    // A planted root may have none; the real repository must have its workflows, or this guard checks nothing.
    assert.ok(process.env.CI_GUARD_ROOT, `${workflows} does not exist: the guard would check nothing (a moved test file, or a wrong root)`);
    return;
  }
  const breaches = [];
  for (const file of filesUnder(workflows)) {
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, index) => {
      if (line.includes(NAME)) breaches.push(`${path.relative(repositoryRoot, file)}:${index + 1}`);
    });
  }
  assert.deepEqual(
    breaches,
    [],
    `${NAME} starts the style capture, which CI must never run (it needs an empty folder and writes hundreds of files). Named in: ${breaches.join(", ")}`,
  );
});

test("the capture skips itself when CI is set", () => {
  const file = path.join(here, "..", "browser-tests", "style-capture.spec.mjs");
  const source = readFileSync(file, "utf8");
  assert.match(
    source,
    /test\.skip\(\s*!process\.env\.STYLE_CAPTURE_OUT\s*\|\|\s*Boolean\(process\.env\.CI\)/,
    "browser-tests/style-capture.spec.mjs must skip every test when STYLE_CAPTURE_OUT is unset or CI is set",
  );
});
