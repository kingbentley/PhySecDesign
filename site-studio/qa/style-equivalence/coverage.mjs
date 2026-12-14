// Lists what the capture's states never show (story 1.21, spec 2, D-12 step 1; review E6). It reads the `.dom.json`
// files of one capture (the base) and the `coverage` part of qa/style-equivalence/expected-ui-classes.json, written
// from class-map.md sections 3 and 6:
//
//   node qa/style-equivalence/coverage.mjs --base <dir> [--expect <file>]
//
// - `classes`: every screen class of class-map.md section 3 (and the few section 6 names the maps rely on). A
//   class that no element of any state carries is listed under UNSEEN CLASS.
// - `focus`: every element of class-map.md section 6, each with a match (a tag, own classes, an ancestor's class,
//   a text pattern). One that no state shows is listed under UNSEEN ELEMENT.
//
// The listing is not a failure: evidence.md gives, for each unseen name, the browser test that covers it instead.
// Exit code 0 when the files could be read, 2 for a bad command line or a refused folder. Node's own modules only.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DOM_FILE = /^[0-9]{2}-[a-z0-9-]+-(1280|390)\.dom\.json$/;

function usage(message) {
  if (message) console.error(`ERROR ${message}`);
  console.error("usage: node qa/style-equivalence/coverage.mjs --base <dir> [--expect <file>]");
  process.exit(2);
}

const values = { base: null, expect: join(dirname(fileURLToPath(import.meta.url)), "expected-ui-classes.json") };
const flags = { "--base": "base", "--expect": "expect" };
const argv = process.argv.slice(2);
for (let index = 0; index < argv.length; index += 2) {
  const key = flags[argv[index]];
  if (!key) usage(`unknown argument ${argv[index]}`);
  if (argv[index + 1] === undefined || argv[index + 1].startsWith("--")) usage(`${argv[index]} needs a value`);
  values[key] = argv[index + 1];
}
if (!values.base) usage("--base is required");

let stat;
try {
  stat = statSync(values.base);
} catch {
  usage(`${values.base} cannot be read`);
}
if (!stat.isDirectory()) usage(`${values.base} is not a folder`);
const files = readdirSync(values.base).filter((name) => DOM_FILE.test(name)).sort();
if (files.length === 0) {
  console.error(`REFUSED no DOM file (.dom.json) in ${values.base}`);
  process.exit(2);
}
let expected;
try {
  expected = JSON.parse(readFileSync(values.expect, "utf8")).coverage;
} catch (error) {
  console.error(`REFUSED the expect file ${values.expect} is not readable JSON (${error.message})`);
  process.exit(2);
}
if (!Array.isArray(expected?.classes) || !Array.isArray(expected?.focus)) {
  console.error(`REFUSED the expect file ${values.expect} has no coverage.classes and coverage.focus lists`);
  process.exit(2);
}

const seenClasses = new Map();
const seenFocus = new Map(expected.focus.map((entry) => [entry.id, null]));
const patterns = new Map(expected.focus.map((entry) => [entry.id, entry.match.text ? new RegExp(entry.match.text) : null]));

for (const name of files) {
  const dom = JSON.parse(readFileSync(join(values.base, name), "utf8"));
  if (!Array.isArray(dom.elements)) {
    console.error(`REFUSED ${join(values.base, name)} has no elements`);
    process.exit(2);
  }
  const state = name.replace(/-(1280|390)\.dom\.json$/, "");
  const byPath = new Map(dom.elements.map((element) => [element.path, element]));
  const classesOf = (element) => element.attrs?.class ?? [];
  const ancestorClasses = (element) => {
    const found = new Set();
    for (let path = element.path; path.includes("/");) {
      path = path.slice(0, path.lastIndexOf("/"));
      const ancestor = byPath.get(path);
      if (ancestor) for (const token of classesOf(ancestor)) found.add(token);
    }
    return found;
  };
  for (const element of dom.elements) {
    for (const token of classesOf(element)) if (!seenClasses.has(token)) seenClasses.set(token, state);
    for (const entry of expected.focus) {
      if (seenFocus.get(entry.id) !== null) continue;
      const { tag, classes = [], not = [], within, text } = entry.match;
      if (tag && tag !== element.tag) continue;
      const own = new Set(classesOf(element));
      if (classes.some((token) => !own.has(token)) || not.some((token) => own.has(token))) continue;
      if (text && !patterns.get(entry.id).test(element.text)) continue;
      if (within && !ancestorClasses(element).has(within)) continue;
      seenFocus.set(entry.id, state);
    }
  }
}

const unseenClasses = expected.classes.filter((token) => !seenClasses.has(token));
const unseenFocus = expected.focus.filter((entry) => seenFocus.get(entry.id) === null);
console.log(`BASE ${values.base}: ${files.length} DOM files`);
for (const token of unseenClasses) console.log(`UNSEEN CLASS ${token}`);
for (const entry of unseenFocus) console.log(`UNSEEN ELEMENT ${entry.id} (${entry.source})`);
console.log(
  `SUMMARY classes ${expected.classes.length}, seen ${expected.classes.length - unseenClasses.length}, unseen ${unseenClasses.length}; `
  + `section 6 elements ${expected.focus.length}, seen ${expected.focus.length - unseenFocus.length}, unseen ${unseenFocus.length}`,
);
