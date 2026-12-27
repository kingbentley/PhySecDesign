// The browser jobs' shard count is written more than once in .github/workflows/test.yml: the matrix list, the job's
// name and the run step. A list shorter than the count in the command would leave tests never run while the `browser`
// check still passes, so this test fails unless they agree.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(new URL("../../.github/workflows/test.yml", import.meta.url), "utf8");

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
