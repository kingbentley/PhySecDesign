// THIRD_PARTY_NOTICES.md lists every direct dependency in the table it belongs to (SCRUM-309), with the license its
// own package file declares: a package added, moved or taken out changes that file too.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
// A Windows checkout may have CRLF line endings.
const notices = read("../../THIRD_PARTY_NOTICES.md").replaceAll("\r\n", "\n");
const { dependencies, devDependencies } = JSON.parse(read("../package.json"));

/** The packages of the table under `heading`, each with the license its row gives. */
function tableUnder(heading) {
  const section = notices.split(`### ${heading}\n`)[1]?.split(/\n##/)[0] ?? "";
  return Object.fromEntries([...section.matchAll(/^\| (`[^|]+) \| ([^|]+) \|/gm)].flatMap(([, names, license]) =>
    // Only the names before a remark in brackets.
    [...names.split("(")[0].matchAll(/`([^`]+)`/g)].map(([, name]) => [name, license])));
}
const declared = (names) => Object.fromEntries(names.map((name) => [name, JSON.parse(read(`../node_modules/${name}/package.json`)).license]));

test("the packages in the built application are the runtime dependencies, and the one react-dom brings", () => {
  assert.deepEqual(tableUnder("In the built application"), declared([...Object.keys(dependencies), "scheduler"]));
});

test("the packages used only to develop, build, test and deploy are the development dependencies", () => {
  assert.deepEqual(tableUnder("Used only to develop, build, test and deploy"), declared(Object.keys(devDependencies)));
});
