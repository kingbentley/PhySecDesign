// The browser jobs' matrix in .github/workflows/test.yml decides which tests run at all. The shard count is written more
// than once (the matrix list, the job's name and the run step), the projects are listed again beside the Playwright
// configuration's, and an `exclude:` drops pairs of the two. A shard or a project missing from the matrix would leave
// tests never run while the `browser` check still passes, so this test fails unless they agree.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../../.github/workflows/test.yml", import.meta.url), "utf8");
// Read as text: loading the configuration makes a run's codes and folders.
const config = readFileSync(new URL("../browser-tests/playwright.config.mjs", import.meta.url), "utf8");

test("every browser shard the run step divides into is in the matrix, and the names say the same count", () => {
  const list = /^ +shard: \[([\d, ]+)\]\r?$/m.exec(workflow);
  assert.ok(list, "the matrix lists the shards");
  const shards = list[1].split(",").map(Number);
  assert.deepEqual(shards, shards.map((_, index) => index + 1), "shards 1 to N, each once");
  const divisors = [...workflow.matchAll(/--shard=\$\{\{ matrix\.shard \}\}\/(\d+)/g)].map((match) => Number(match[1]));
  assert.deepEqual(divisors, [shards.length], "the run step divides by the number of shards listed");
  const named = [...workflow.matchAll(/shard \$\{\{ matrix\.shard \}\} of (\d+)/g)].map((match) => Number(match[1]));
  assert.deepEqual(named, [shards.length, shards.length], "the job's and the step's names");
});

test("the matrix runs every project of the Playwright configuration, and excludes no shard", () => {
  const block = /^const PROJECTS = \[\r?\n([\s\S]*?)^\];/m.exec(config);
  assert.ok(block, "the configuration lists its projects");
  const projects = [...block[1].matchAll(/^ +\{ name: "([^"]+)"/gm)].map((match) => match[1]);
  assert.ok(projects.length > 0, "the configuration's projects have names");
  const list = /^ +project: \[([^\]]+)\]\r?$/m.exec(workflow);
  assert.ok(list, "the matrix lists the projects");
  assert.deepEqual(list[1].split(",").map((name) => name.trim()).sort(), [...projects].sort(), "the matrix's projects are the configuration's");
  assert.doesNotMatch(workflow, /^ +exclude:/m, "the matrix excludes nothing");
});
