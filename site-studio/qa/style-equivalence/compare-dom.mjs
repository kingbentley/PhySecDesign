// Compares the DOM and accessibility-tree files of two captures (story 1.21, spec 2, D-12 step 4).
// Each capture is a folder with `<state>-<width>.dom.json` and `<state>-<width>.aria.yml` files written by
// browser-tests/style-capture.spec.mjs; no other file is read. Node's own modules only.
//
//   node qa/style-equivalence/compare-dom.mjs --before <dir> --after <dir> (--expect <file> | --no-expect) [--leave-out <file>]
//
// What is compared, per state and width:
//   - the document title and the body's class, and the accessibility snapshot (the whole `.aria.yml`
//     file), byte for byte;
//   - the same elements in the same order with the same paths (a different count or path is an ERROR
//     naming the first differing path: the build fixes the markup, never this comparer);
//   - per element, the tag, every attribute (names and values), and the own text, each equal. The one
//     exception is `class`, held as a sorted token array: `after` must hold every token `before` held,
//     and may hold extra tokens only if each starts with `ui-` (a shared class, story 1.21); with
//     `--expect`, an extra `ui-` token must also be one the expected map gives the element. Without
//     `--expect`, every added `ui-` token is a difference, unless `--no-expect` is given: then an added
//     `ui-` token is accepted unchecked (for a base-against-base control run, which adds none).
//     `--expect` and `--no-expect` together are a usage error (exit 2).
//
// `--expect <file>` is qa/style-equivalence/expected-ui-classes.json: `{ "rules": [ { "tag"?, "classes"?,
// "not"?, "within"?, "add": [...] } ] }`. A rule matches an element with that tag, whose own screen classes
// (the classes not starting `ui-`, as `after` holds them) include every name in `classes` and none in `not`,
// and, for `within`, which has an ancestor with that screen class. The tokens an element may gain are the
// union of the `add` lists of the rules that match it.
//
// The same file may also hold `deny`, a list of rules that refuse tokens even when a `rules` entry gives
// them. A deny rule has `why` (a reason naming its decision), matchers (`tag`, `classes`, `not` as in
// `rules`; `attrs`, an object of attribute name to exact value; `inside` and `notInside`, a screen class on
// the element itself or on any ancestor, inclusive; at least one of `tag`, `classes`, `attrs` or `inside`)
// and exactly one of `tokens` (the `ui-` tokens denied) or `only` (the only `ui-` tokens allowed; `[]` denies
// all). An added `ui-` token a matching deny rule refuses is reported as `class: ui- token denied for this
// element (<token>; <why>)`. A malformed deny rule refuses the file (exit 2).
//
// `--leave-out <file>` lists attributes a run may vary, one per line: `state | element path | attribute  # reason`
// (`state` is a file's name without `.dom.json`, with or without its width). It may never name `class`, `role`,
// an `aria-*` attribute, `tabindex`, `hidden`, `style`, `href`, `disabled`, `type`, `id`, `inert` or `open` (the file is
// refused). Without the file nothing is left out. A line that matched no compared attribute is an ERROR
// line and exit code 1 (a line that excuses nothing is stale or mistyped).
//
// Refused before any comparison (a line starting `REFUSED`, exit code 2): both folders are the same real
// folder; either holds no `.dom.json` file; the two folders do not hold the same `.dom.json` files and the
// same `.aria.yml` files (every missing name is listed, per side), or a state lacks one of its two files; a
// `.dom.json` file is not valid JSON or has no elements. Exit code 0 only with zero differences and zero errors,
// 1 with a difference or an error, 2 for a bad command line, a refused leave-out or expect file, or a refused folder.
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";

const DOM_FILE = /^[0-9]{2}-[a-z0-9-]+-(1280|390)\.dom\.json$/;
const ARIA_FILE = /^[0-9]{2}-[a-z0-9-]+-(1280|390)\.aria\.yml$/;
const NEVER_LEFT_OUT = [/^class$/, /^role$/, /^aria-/, /^(tabindex|hidden|style|href|disabled|type|id|inert|open)$/];

function usage(message) {
  if (message) console.error(`ERROR ${message}`);
  console.error("usage: node qa/style-equivalence/compare-dom.mjs --before <dir> --after <dir> (--expect <file> | --no-expect) [--leave-out <file>]");
  process.exit(2);
}

function parseArguments(argv) {
  const values = { before: null, after: null, expect: null, noExpect: false, leaveOut: null };
  const flags = { "--before": "before", "--after": "after", "--expect": "expect", "--leave-out": "leaveOut" };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--no-expect") {
      values.noExpect = true;
      continue;
    }
    const key = flags[argv[index]];
    if (!key) usage(`unknown argument ${argv[index]}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) usage(`${argv[index]} needs a value`);
    values[key] = value;
    index += 1;
  }
  if (!values.before || !values.after) usage("--before and --after are both required");
  if (values.expect && values.noExpect) usage("--expect and --no-expect cannot be given together");
  return values;
}

function refuse(message) {
  console.error(`REFUSED ${message}`);
  process.exit(2);
}

/** The leave-out file: `state | element path | attribute  # reason`; `#` lines and blank lines are ignored. */
function readLeaveOut(file) {
  const entries = [];
  if (!file) return entries;
  const refused = [];
  readFileSync(file, "utf8").split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const hash = line.indexOf("#");
    const reason = hash < 0 ? "" : line.slice(hash + 1).trim();
    const fields = (hash < 0 ? line : line.slice(0, hash)).split("|").map((part) => part.trim());
    if (fields.length !== 3 || fields.some((part) => part === "")) {
      refused.push(`${file}:${index + 1}: not "state | element path | attribute  # reason": ${raw}`);
      return;
    }
    if (reason === "") {
      refused.push(`${file}:${index + 1}: an entry needs a reason after "#": ${raw}`);
      return;
    }
    const [state, path, attribute] = fields;
    if (NEVER_LEFT_OUT.some((pattern) => pattern.test(attribute))) {
      refused.push(`${file}:${index + 1}: ${attribute} may never be left out (class, role, every aria-* attribute, tabindex, hidden, style, href, disabled, type, id, inert and open are compared always): ${raw}`);
      return;
    }
    entries.push({ state, path, attribute, used: 0, line: index + 1 });
  });
  if (refused.length > 0) {
    for (const message of refused) console.error(`REFUSED ${message}`);
    console.error(`The leave-out file ${file} is refused.`);
    process.exit(2);
  }
  return entries;
}

const DENY_KEYS = new Set(["why", "tag", "classes", "not", "attrs", "inside", "notInside", "tokens", "only"]);
const isStringList = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");
const isUiList = (value) => isStringList(value) && value.every((item) => item.startsWith("ui-"));

/** The problems of one deny rule (none when it is well formed). */
function denyProblems(rule) {
  if (rule === null || typeof rule !== "object" || Array.isArray(rule)) return ["it is not an object"];
  const problems = [];
  for (const key of Object.keys(rule)) if (!DENY_KEYS.has(key)) problems.push(`unknown key ${key}`);
  if (typeof rule.why !== "string" || rule.why.trim() === "") problems.push("`why` must be a non-empty string");
  if (rule.tag !== undefined && (typeof rule.tag !== "string" || rule.tag === "")) problems.push("`tag` must be a non-empty string");
  const screenNames = (list) => isStringList(list) && list.every((name) => name !== "" && !name.startsWith("ui-"));
  if (rule.classes !== undefined && (!screenNames(rule.classes) || rule.classes.length === 0)) problems.push("`classes` must be a non-empty list of screen class names (not empty, not ui-)");
  if (rule.not !== undefined && !screenNames(rule.not)) problems.push("`not` must be a list of screen class names (not empty, not ui-)");
  if (rule.inside !== undefined && (typeof rule.inside !== "string" || rule.inside === "")) problems.push("`inside` must be a class name");
  if (rule.notInside !== undefined && (typeof rule.notInside !== "string" || rule.notInside === "")) problems.push("`notInside` must be a class name");
  if (rule.attrs !== undefined && (rule.attrs === null || typeof rule.attrs !== "object" || Array.isArray(rule.attrs) || Object.keys(rule.attrs).length === 0 || Object.values(rule.attrs).some((value) => typeof value !== "string"))) {
    problems.push("`attrs` must be a non-empty object of attribute name to exact string value");
  } else if (rule.attrs !== undefined && Object.keys(rule.attrs).includes("class")) {
    problems.push("`attrs` may not name class (a class list is matched by `classes` and `not`)");
  }
  if (rule.tag === undefined && rule.classes === undefined && rule.attrs === undefined && rule.inside === undefined) problems.push("it needs at least one of `tag`, `classes`, `attrs` or `inside`");
  const hasTokens = rule.tokens !== undefined;
  const hasOnly = rule.only !== undefined;
  if (hasTokens === hasOnly) problems.push("it needs exactly one of `tokens` or `only`");
  if (hasTokens && (!isUiList(rule.tokens) || rule.tokens.length === 0)) problems.push("`tokens` must be a non-empty list of ui- tokens");
  if (hasOnly && !isUiList(rule.only)) problems.push("`only` must be a list of ui- tokens (empty denies all)");
  return problems;
}

/** The expected-ui-classes file: `{ rules: [...], deny?: [...] }`; every rule needs a non-empty `add` of `ui-` tokens. Answers `{ rules, deny }`. */
function readExpect(file) {
  if (!file) return null;
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.error(`REFUSED the expect file ${file} is not readable JSON (${error.message})`);
    process.exit(2);
  }
  const problems = [];
  if (!Array.isArray(data?.rules)) problems.push("it has no `rules` array");
  (data?.rules ?? []).forEach((rule, index) => {
    if (!Array.isArray(rule.add) || rule.add.length === 0 || rule.add.some((token) => typeof token !== "string" || !token.startsWith("ui-"))) {
      problems.push(`rule ${index}: \`add\` must be a non-empty list of ui- tokens`);
    }
  });
  if (data?.deny !== undefined && !Array.isArray(data.deny)) problems.push("`deny` must be an array");
  (Array.isArray(data?.deny) ? data.deny : []).forEach((rule, index) => {
    for (const problem of denyProblems(rule)) problems.push(`deny rule ${index}: ${problem}`);
  });
  if (problems.length > 0) {
    console.error(`REFUSED the expect file ${file}: ${problems.join("; ")}`);
    process.exit(2);
  }
  return { rules: data.rules, deny: data.deny ?? [] };
}

function listFiles(directory, pattern) {
  let stat;
  try {
    stat = statSync(directory);
  } catch {
    usage(`${directory} cannot be read`);
  }
  if (!stat.isDirectory()) usage(`${directory} is not a folder`);
  return readdirSync(directory).filter((name) => pattern.test(name)).sort();
}

const load = (directory, name) => JSON.parse(readFileSync(join(directory, name), "utf8"));
const readText = (directory, name) => readFileSync(join(directory, name), "utf8");

/** A state's name without its width and file kind: `04-projects-list-1280.dom.json` gives `04-projects-list`. */
const stateKey = (name) => name.replace(/\.(dom\.json|aria\.yml)$/, "").replace(/-(1280|390)$/, "");
const stateWithWidth = (name) => name.replace(/\.(dom\.json|aria\.yml)$/, "");

const options = parseArguments(process.argv.slice(2));
const leaveOut = readLeaveOut(options.leaveOut);
const leaveOutIndex = new Map(leaveOut.map((entry) => [`${entry.state}\u0000${entry.path}\u0000${entry.attribute}`, entry]));
const expected = readExpect(options.expect);
const rules = expected?.rules ?? null;
const deny = expected?.deny ?? [];

const beforeDom = listFiles(options.before, DOM_FILE);
const afterDom = listFiles(options.after, DOM_FILE);
const beforeAria = listFiles(options.before, ARIA_FILE);
const afterAria = listFiles(options.after, ARIA_FILE);

function checkFolders() {
  let one;
  let two;
  try {
    // The native call gives the folder's real case on Windows, so E:\cap\A and e:\CAP\a are one folder.
    one = realpathSync.native(options.before);
    two = realpathSync.native(options.after);
  } catch (error) {
    refuse(`a folder cannot be resolved: ${error.message}`);
  }
  if (one === two) refuse(`--before and --after are the same folder (${one}): a capture compared with itself proves nothing`);
  if (beforeDom.length === 0) refuse(`no DOM file (.dom.json) in --before ${options.before}`);
  if (afterDom.length === 0) refuse(`no DOM file (.dom.json) in --after ${options.after}`);
  const problems = [];
  for (const [kind, ones, others] of [["DOM files", beforeDom, afterDom], ["aria files", beforeAria, afterAria]]) {
    const onlyBefore = ones.filter((name) => !others.includes(name));
    const onlyAfter = others.filter((name) => !ones.includes(name));
    if (onlyBefore.length > 0) problems.push(`${kind} missing from --after ${options.after}: ${onlyBefore.join(", ")}`);
    if (onlyAfter.length > 0) problems.push(`${kind} missing from --before ${options.before}: ${onlyAfter.join(", ")}`);
  }
  // A state's two files go together, in each folder.
  for (const [directory, doms, arias] of [[options.before, beforeDom, beforeAria], [options.after, afterDom, afterAria]]) {
    const wanted = new Set(doms.map(stateWithWidth));
    const got = new Set(arias.map(stateWithWidth));
    for (const state of wanted) if (!got.has(state)) problems.push(`${state} has a .dom.json but no .aria.yml in ${directory}`);
    for (const state of got) if (!wanted.has(state)) problems.push(`${state} has an .aria.yml but no .dom.json in ${directory}`);
  }
  if (problems.length > 0) refuse(`the two folders do not hold the same files; ${problems.join("; ")}`);
  const bad = [];
  for (const [directory, names] of [[options.before, beforeDom], [options.after, afterDom]]) {
    for (const name of names) {
      let data;
      try {
        data = load(directory, name);
      } catch (error) {
        bad.push(`${join(directory, name)} is not readable JSON (${error.message})`);
        continue;
      }
      if (!Array.isArray(data?.elements) || data.elements.length === 0) bad.push(`${join(directory, name)} has no elements (elements is not a non-empty array)`);
    }
  }
  if (bad.length > 0) refuse(bad.join("; "));
}
checkFolders();
console.log(`STATES ${beforeDom.length} DOM files and ${beforeAria.length} aria files in each folder`);

const errors = [];
const differences = [];
const totals = { states: 0, elements: 0, attributes: 0, tokensAdded: 0, leftOut: 0 };

/** A value for a line: long values are cut after 160 characters; arrays are shown as their tokens. */
function shown(value) {
  if (value === undefined || value === null) return "(absent)";
  const text = Array.isArray(value) ? value.join(" ") : String(value);
  return text.length > 160 ? `${text.slice(0, 160)}... (${text.length} characters)` : text;
}

function differ(state, path, what, before, after) {
  differences.push(`DIFF ${state} | ${path} | ${what} | before: ${shown(before)} | after: ${shown(after)}`);
}

function isLeftOut(name, path, attribute) {
  for (const state of [stateWithWidth(name), stateKey(name)]) {
    const entry = leaveOutIndex.get(`${state}\u0000${path}\u0000${attribute}`);
    if (entry) {
      entry.used += 1;
      totals.leftOut += 1;
      return true;
    }
  }
  return false;
}

/** The screen classes of an element (every class that does not start `ui-`). */
const screenClasses = (element) => (element.attrs?.class ?? []).filter((token) => !token.startsWith("ui-"));

/** The screen classes of the ancestors of an element (not its own). */
function ancestorScreenClasses(element, byPath) {
  const found = new Set();
  for (let path = element.path; path.includes("/");) {
    path = path.slice(0, path.lastIndexOf("/"));
    const ancestor = byPath.get(path);
    if (ancestor) for (const token of screenClasses(ancestor)) found.add(token);
  }
  return found;
}

/** The deny rules that match an element (`inside` and `notInside` count the element itself as well as its ancestors). */
function matchingDeny(element, byPath) {
  const own = new Set(screenClasses(element));
  const around = new Set([...own, ...ancestorScreenClasses(element, byPath)]);
  return deny.filter((rule) => {
    if (rule.tag && rule.tag !== element.tag) return false;
    if ((rule.classes ?? []).some((name) => !own.has(name))) return false;
    if ((rule.not ?? []).some((name) => own.has(name))) return false;
    for (const [name, value] of Object.entries(rule.attrs ?? {})) if (element.attrs?.[name] !== value) return false;
    if (rule.inside && !around.has(rule.inside)) return false;
    if (rule.notInside && around.has(rule.notInside)) return false;
    return true;
  });
}

/** The ui- tokens the expected map allows an element to gain: the union of the `add` lists of its matching rules. */
function allowedTokens(element, byPath) {
  const own = new Set(screenClasses(element));
  const ancestorClasses = new Set();
  for (let path = element.path; path.includes("/");) {
    path = path.slice(0, path.lastIndexOf("/"));
    const ancestor = byPath.get(path);
    if (ancestor) for (const token of screenClasses(ancestor)) ancestorClasses.add(token);
  }
  const allowed = new Set();
  for (const rule of rules) {
    if (rule.tag && rule.tag !== element.tag) continue;
    if ((rule.classes ?? []).some((name) => !own.has(name))) continue;
    if ((rule.not ?? []).some((name) => own.has(name))) continue;
    if (rule.within && !ancestorClasses.has(rule.within)) continue;
    for (const token of rule.add) allowed.add(token);
  }
  return allowed;
}

/** Compares a `class` token array pair; the rule is at the top of this file. */
function compareClasses(name, before, after, afterByPath) {
  const was = before.attrs?.class ?? [];
  const now = after.attrs?.class ?? [];
  totals.attributes += 1;
  for (const token of was) {
    if (!now.includes(token)) differ(name, before.path, `class: token removed (${token})`, was, now);
  }
  const allowed = rules ? allowedTokens(after, afterByPath) : null;
  const denying = rules ? matchingDeny(after, afterByPath) : [];
  for (const token of now) {
    if (was.includes(token)) continue;
    const refusedBy = token.startsWith("ui-") ? denying.find((rule) => (rule.tokens ? rule.tokens.includes(token) : !rule.only.includes(token))) : null;
    if (!token.startsWith("ui-")) {
      differ(name, before.path, `class: token added that is not a ui- class (${token})`, was, now);
    } else if (!rules && !options.noExpect) {
      differ(name, before.path, `class: ui- token added with no --expect map (${token}); pass --expect <file>, or --no-expect to accept added ui- tokens unchecked`, was, now);
    } else if (refusedBy) {
      differ(name, before.path, `class: ui- token denied for this element (${token}; ${refusedBy.why})`, was, now);
    } else if (allowed && !allowed.has(token)) {
      differ(name, before.path, `class: ui- token not in the expected map for this element (${token})`, was, now);
    } else {
      totals.tokensAdded += 1;
    }
  }
}

for (const name of beforeDom) {
  totals.states += 1;
  const before = load(options.before, name);
  const after = load(options.after, name);

  // The title and the body's class.
  if (before.title !== after.title) differ(name, "html", "document.title", before.title, after.title);
  if (before.bodyClass !== after.bodyClass) differ(name, "html/body", "document.body.className", before.bodyClass, after.bodyClass);

  // The accessibility snapshot, byte for byte.
  const ariaName = name.replace(/\.dom\.json$/, ".aria.yml");
  const wasAria = readText(options.before, ariaName);
  const nowAria = readText(options.after, ariaName);
  if (wasAria !== nowAria) {
    const one = wasAria.split("\n");
    const two = nowAria.split("\n");
    let at = 0;
    while (at < one.length && at < two.length && one[at] === two[at]) at += 1;
    differ(name, `${ariaName} line ${at + 1}`, "accessibility snapshot", one[at] ?? "(end of file)", two[at] ?? "(end of file)");
  }

  // The same elements with the same paths, in order; otherwise name the first differing path and go on to the next state.
  const limit = Math.min(before.elements.length, after.elements.length);
  let first = -1;
  for (let index = 0; index < limit; index += 1) {
    if (before.elements[index].path !== after.elements[index].path) {
      first = index;
      break;
    }
  }
  if (first >= 0 || before.elements.length !== after.elements.length) {
    const at = first >= 0 ? first : limit;
    errors.push(
      `ERROR ${name}: element count differs or paths differ (before ${before.elements.length}, after ${after.elements.length}); `
      + `first differing path at position ${at}: before ${before.elements[at]?.path ?? "(none)"}, after ${after.elements[at]?.path ?? "(none)"}`,
    );
    continue;
  }

  const afterByPath = new Map(after.elements.map((element) => [element.path, element]));
  for (let index = 0; index < before.elements.length; index += 1) {
    const one = before.elements[index];
    const two = after.elements[index];
    totals.elements += 1;
    if (one.tag !== two.tag) differ(name, one.path, "tag", one.tag, two.tag);
    if (one.text !== two.text) differ(name, one.path, "own text", one.text, two.text);
    for (const attribute of new Set([...Object.keys(one.attrs ?? {}), ...Object.keys(two.attrs ?? {})])) {
      if (attribute === "class") {
        compareClasses(name, one, two, afterByPath);
        continue;
      }
      if (isLeftOut(name, one.path, attribute)) continue;
      totals.attributes += 1;
      const was = one.attrs?.[attribute];
      const now = two.attrs?.[attribute];
      if (was !== now) differ(name, one.path, `attribute ${attribute}`, was, now);
    }
  }
}

for (const entry of leaveOut) {
  if (entry.used === 0) errors.push(`ERROR leave-out line ${entry.line} matched no compared attribute (an unused leave-out entry is a failure): ${entry.state} | ${entry.path} | ${entry.attribute}`);
}
for (const line of errors) console.log(line);
for (const line of differences) console.log(line);
console.log(
  `SUMMARY states ${totals.states}, elements ${totals.elements}, attributes compared ${totals.attributes}, ui- class tokens added ${totals.tokensAdded}, `
  + `left out ${totals.leftOut}, differences ${differences.length}, errors ${errors.length}`,
);
if (differences.length > 0 || errors.length > 0) process.exitCode = 1;
