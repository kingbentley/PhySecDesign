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
function tableUnder(heading, row = null) {
  const section = notices.split(`### ${heading}\n`)[1]?.split(/\n##/)[0] ?? "";
  return Object.fromEntries([...section.matchAll(row ?? /^\| (`[^|]+) \| ([^|]+) \|/gm)].flatMap(([, names, license]) =>
    // Only the names before a remark in brackets; with `row` given, a row is taken whole.
    row ? [[names, license]] : [...names.split("(")[0].matchAll(/`([^`]+)`/g)].map(([, name]) => [name, license])));
}
const declared = (names) => Object.fromEntries(names.map((name) => [name, JSON.parse(read(`../node_modules/${name}/package.json`)).license]));

test("the packages in the built application are the runtime dependencies, and the one react-dom brings", () => {
  assert.deepEqual(tableUnder("In the built application"), declared([...Object.keys(dependencies), "scheduler"]));
});

test("the packages used only to develop, build, test and deploy are the development dependencies", () => {
  assert.deepEqual(tableUnder("Used only to develop, build, test and deploy"), declared(Object.keys(devDependencies)));
});

// The self-hosted images (story 2.21, E21-REQ-57): the versions their table names, and the licence texts beside it.
test("the images' table names the pinned versions, and the licence texts are of those versions", () => {
  const dockerfile = read("../deploy/selfhost/Dockerfile");
  // From the FROM lines, which say what is built: one version of each, whatever a comment says.
  const pinned = (image) => [...dockerfile.matchAll(new RegExp(`^FROM ${image}:(\\d+\\.\\d+\\.\\d+)\\S*`, "gm"))].map((found) => found[1]);
  assert.equal(pinned("caddy").length, dockerfile.match(/^FROM caddy:/gm).length);
  assert.equal(new Set(pinned("caddy")).size, 1, `the Caddy stages differ: ${pinned("caddy")}`);
  assert.equal(pinned("node").length, dockerfile.match(/^FROM node:/gm).length);
  assert.equal(new Set(pinned("node")).size, 1, `the Node stages differ: ${pinned("node")}`);
  const [caddy] = pinned("caddy");
  const [node] = pinned("node");
  const { packages } = JSON.parse(read("../package-lock.json"));
  const table = tableUnder("In the self-hosted images", /^\| ([^|]+) \| ([^|]+) \|/gm);
  const rows = Object.keys(table).join("\n");
  for (const wanted of [`Node.js ${node}`, `Caddy ${caddy}`, `workerd\` ${packages["node_modules/workerd"].version}`, "Go modules", "Go standard library", "Debian", "certificate authorities"]) assert.ok(rows.includes(wanted), `${wanted} is not in the images' table`);
  assert.ok(read("../deploy/selfhost/licenses/caddy.txt").includes(`\ngithub.com/caddyserver/caddy/v2 v${caddy}\n`));
  assert.ok(read("../deploy/selfhost/licenses/workerd.txt").startsWith(`workerd ${packages["node_modules/workerd"].version},`));
  const app = read("../deploy/selfhost/licenses/app-packages.txt");
  for (const name of [...Object.keys(dependencies), "scheduler"]) assert.ok(app.includes(`\n${name} ${packages[`node_modules/${name}`].version}\n`), `${name} has no licence text`);
});
