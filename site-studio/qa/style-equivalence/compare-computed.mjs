// Compares two computed-style captures (story 1.20, spec 2, D-11; extended by story 1.21, spec 2, D-12).
// Each capture is a folder of `<state>-<width>.json` files and `<state>-<width>.forced.json` files
// written by browser-tests/style-capture.spec.mjs. It reads only those two kinds (the capture's
// `.dom.json` and `.aria.yml` files are compare-dom.mjs's). It uses Node's own modules only.
//
//   node qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir> [--leave-out <file>]
//
// What is compared: the same set of state files; per state, the same element paths in the same
// order; per element and pseudo-element, the same value for every property except the left-out
// ones; and the five prototype variables read from `html`. A property present in one capture and
// not in the other is a difference. The forced files (`.forced.json`) are compared the same way,
// element by element and forced state by forced state: each record is `{ p, f, d, x? }`, an element's
// path, the forced state (`hover`, `focus,focus-visible`, `focus`, `attr:aria-disabled`,
// `attr:aria-disabled+hover`, `attr:aria-disabled+focus,focus-visible`, `attr:disabled`,
// `attr:disabled+hover`, `attr:aria-invalid`, `attr:aria-invalid+focus,focus-visible`,
// `attr:aria-invalid+focus`), the properties that state changed
// from the element's unforced style (`d`, a property-to-value object; the unforced style is in the
// `.json` file, compared above) and the element's `::before` and `::after` styles where they exist
// (`x`). A forced record is reported as `<path> [forced <f>]` in DIFF lines and leave-out entries.
// Exit code 0 only with zero differences and no error, 1 with a difference or an error, 2 for a bad
// command line, a refused leave-out file or a refused folder.
//
// Refused before any comparison, with a line starting `REFUSED` and exit code 2: both folders are
// the same real folder; either folder holds no `.json` state file; the two folders do not hold the
// same set of file names (every missing name is listed, per side); a state file is not valid JSON
// or its `elements` is not a non-empty array; an element or pseudo-element whose value list (`s`) is not
// as long as its property list (its own `n`, else the file's `props`); a forced file whose `recordCount`
// is not the length of its `records`. The number of states is not fixed here (the capture
// spec holds the list): it prints `STATES <n> state files in each folder` and compares them.
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";

/** Properties whose value follows text or the viewport; the static check covers their declarations. */
const BUILT_IN_LEFT_OUT = new Set(["width", "height", "inline-size", "block-size", "transform-origin", "perspective-origin"]);

/**
 * Properties no leave-out entry may name (decisions D-11, review A2): a colour, border, outline,
 * shadow, radius, size, layer or target property that varies in a control run is fixed or reported,
 * never excused. Colour properties include every property whose name is or ends in `color`,
 * `color-scheme`, SVG paint (`fill`, `stroke` and their opacities, `stop-opacity`, `flood-opacity`)
 * and colour-bearing images, filters and shadows (`background-image`, `border-image-source`,
 * `mask-image`, `list-style-image`, `filter`, `backdrop-filter`, `text-shadow`). Border properties
 * are every `border-*-color`, `border-*-width`, `border-*-style` and `border-*-radius`. Story 1.21
 * adds `cursor`, `font-weight`, `display` and `text-decoration-line`, the properties it moves. Names
 * are matched exactly (anchored).
 */
const NEVER_LEFT_OUT = [
  /(^|-)color$/,
  /^(fill|stroke)(-opacity)?$/,
  /^(stop|flood)-opacity$/,
  /^color-scheme$/,
  /^text-shadow$/,
  /^(backdrop-)?filter$/,
  /^background-image$/,
  /^border-image-source$/,
  /^(-webkit-)?mask-image$/,
  /^list-style-image$/,
  /^border(-[a-z]+)*-(width|style)$/,
  /^outline(-|$)/,
  /^box-shadow$/,
  /^border-[a-z-]+-radius$/,
  /^font-size$/,
  /^z-index$/,
  /^opacity$/,
  /^min-height$/,
  // Story 1.21 moves these (deferred I4): a control's cursor and weight, how it is laid out, and its underline.
  /^cursor$/,
  /^font-weight$/,
  /^display$/,
  /^text-decoration-line$/,
];

function usage(message) {
  if (message) console.error(`ERROR ${message}`);
  console.error("usage: node qa/style-equivalence/compare-computed.mjs --before <dir> --after <dir> [--leave-out <file>]");
  process.exit(2);
}

function parseArguments(argv) {
  const values = { before: null, after: null, leaveOut: null };
  const flags = { "--before": "before", "--after": "after", "--leave-out": "leaveOut" };
  for (let index = 0; index < argv.length; index += 1) {
    const key = flags[argv[index]];
    if (!key) usage(`unknown argument ${argv[index]}`);
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) usage(`${argv[index]} needs a value`);
    values[key] = value;
    index += 1;
  }
  if (!values.before || !values.after) usage("--before and --after are both required");
  return values;
}

/** The leave-out file: one `state | element path | property  # reason` per line; `#` lines and blank lines are ignored. */
function readLeaveOut(file) {
  const entries = [];
  if (!file) return entries;
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  const refused = [];
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    const hash = line.indexOf("#");
    const reason = hash < 0 ? "" : line.slice(hash + 1).trim();
    const fields = (hash < 0 ? line : line.slice(0, hash)).split("|").map((part) => part.trim());
    if (fields.length !== 3 || fields.some((part) => part === "")) {
      refused.push(`${file}:${index + 1}: not "state | element path | property  # reason": ${raw}`);
      return;
    }
    if (reason === "") {
      refused.push(`${file}:${index + 1}: an entry needs a reason after "#": ${raw}`);
      return;
    }
    const [state, path, property] = fields;
    if (NEVER_LEFT_OUT.some((pattern) => pattern.test(property))) {
      refused.push(`${file}:${index + 1}: ${property} may never be left out (a colour property, including SVG paint and colour-bearing images and shadows, or a border, outline, shadow, radius, size, layer, opacity, target, cursor, font-weight, display or text-decoration-line property): ${raw}`);
      return;
    }
    entries.push({ state, path, property, used: 0, line: index + 1 });
  });
  if (refused.length > 0) {
    for (const message of refused) console.error(`REFUSED ${message}`);
    console.error(`The leave-out file ${file} is refused.`);
    process.exit(2);
  }
  return entries;
}

/** `04-projects-list-1280.json`: the computed-style file of a state. The capture's other files are not read here. */
const PLAIN_FILE = /^[0-9]{2}-[a-z0-9-]+-(1280|390)\.json$/;
/** `04-projects-list-1280.forced.json`: the forced-states file of a state. */
const FORCED_FILE = /^[0-9]{2}-[a-z0-9-]+-(1280|390)\.forced\.json$/;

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

const listStates = (directory) => listFiles(directory, PLAIN_FILE);
const listForced = (directory) => listFiles(directory, FORCED_FILE);

function load(directory, name) {
  return JSON.parse(readFileSync(join(directory, name), "utf8"));
}

/** A state's key without its width: `04-projects-list-1280.json` gives `04-projects-list`. */
function stateKey(name) {
  return name.replace(/(\.forced)?\.json$/, "").replace(/-(1280|390)$/, "");
}

/** The element's properties as a name-to-value map, optionally from a pseudo-element's own list. */
function toMap(names, values) {
  const map = new Map();
  for (let index = 0; index < names.length; index += 1) map.set(names[index], values[index]);
  return map;
}

const options = parseArguments(process.argv.slice(2));
const leaveOut = readLeaveOut(options.leaveOut);
const leaveOutIndex = new Map();
for (const entry of leaveOut) {
  const key = `${entry.state}\u0000${entry.path}\u0000${entry.property}`;
  leaveOutIndex.set(key, entry);
}

function refuse(message) {
  console.error(`REFUSED ${message}`);
  process.exit(2);
}

/** Refuses before any comparison: same folder, no states, different file sets, unreadable or empty state files. */
function checkFolders(beforeDir, afterDir, beforeStates, afterStates, beforeForced, afterForced) {
  let one;
  let two;
  try {
    // The native call gives the folder's real case on Windows, so E:\cap\A and e:\CAP\a are one folder.
    one = realpathSync.native(beforeDir);
    two = realpathSync.native(afterDir);
  } catch (error) {
    refuse(`a folder cannot be resolved: ${error.message}`);
  }
  if (one === two) refuse(`--before and --after are the same folder (${one}): a capture compared with itself proves nothing`);
  if (beforeStates.length === 0) refuse(`no state file (.json) in --before ${beforeDir}`);
  if (afterStates.length === 0) refuse(`no state file (.json) in --after ${afterDir}`);
  for (const [kind, ones, others] of [["state files", beforeStates, afterStates], ["forced-state files", beforeForced, afterForced]]) {
    const missingAfter = ones.filter((name) => !others.includes(name));
    const missingBefore = others.filter((name) => !ones.includes(name));
    if (missingAfter.length > 0 || missingBefore.length > 0) {
      const lines = [];
      if (missingAfter.length > 0) lines.push(`missing from --after ${afterDir}: ${missingAfter.join(", ")}`);
      if (missingBefore.length > 0) lines.push(`missing from --before ${beforeDir}: ${missingBefore.join(", ")}`);
      refuse(`the two folders do not hold the same ${kind}; ${lines.join("; ")}`);
    }
  }
  // A state's two files go together, in each folder: a state missing its forced file (or the reverse) on both sides would never be compared.
  for (const [directory, states, forced] of [[beforeDir, beforeStates, beforeForced], [afterDir, afterStates, afterForced]]) {
    const wanted = new Set(states.map((name) => name.replace(/\.json$/, "")));
    const got = new Set(forced.map((name) => name.replace(/\.forced\.json$/, "")));
    for (const state of wanted) if (!got.has(state)) refuse(`${state} has a .json but no .forced.json in ${directory}`);
    for (const state of got) if (!wanted.has(state)) refuse(`${state} has a .forced.json but no .json in ${directory}`);
  }
  const bad = [];
  // A forced file may hold no record (a state with nothing to hover or focus), but its records must be an array.
  for (const [directory, names] of [[beforeDir, beforeForced], [afterDir, afterForced]]) {
    for (const name of names) {
      let data;
      try {
        data = load(directory, name);
      } catch (error) {
        bad.push(`${join(directory, name)} is not readable JSON (${error.message})`);
        continue;
      }
      if (!Array.isArray(data?.records)) bad.push(`${join(directory, name)} has no records array`);
      else if (data.recordCount !== data.records.length) bad.push(`${join(directory, name)} states recordCount ${data.recordCount} but holds ${data.records.length} records`);
    }
  }
  for (const [directory, names] of [[beforeDir, beforeStates], [afterDir, afterStates]]) {
    for (const name of names) {
      let data;
      try {
        data = load(directory, name);
      } catch (error) {
        bad.push(`${join(directory, name)} is not readable JSON (${error.message})`);
        continue;
      }
      if (!Array.isArray(data?.elements) || data.elements.length === 0) {
        bad.push(`${join(directory, name)} has no elements (elements is not a non-empty array)`);
        continue;
      }
      // Every value list is as long as the property list it is read against, or a value would be compared with nothing.
      for (const item of data.elements) {
        const lists = [[item.p, item]];
        for (const [kind, pseudo] of Object.entries(item.x ?? {})) lists.push([`${item.p}::${kind}`, pseudo]);
        for (const [where, list] of lists) {
          const names = list?.n ?? data.props;
          if (!Array.isArray(list?.s) || !Array.isArray(names) || list.s.length !== names.length) {
            bad.push(`${join(directory, name)} | ${where} has ${Array.isArray(list?.s) ? list.s.length : "no"} values (s) for ${Array.isArray(names) ? names.length : "no"} properties`);
          }
        }
      }
    }
  }
  if (bad.length > 0) refuse(bad.join("; "));
}

const errors = [];
const differences = [];
const totals = { states: 0, elements: 0, pseudo: 0, compared: 0, builtIn: 0, fromFile: 0, forcedFiles: 0, forcedRecords: 0 };

const beforeStates = listStates(options.before);
const afterStates = listStates(options.after);
const beforeForced = listForced(options.before);
const afterForced = listForced(options.after);
checkFolders(options.before, options.after, beforeStates, afterStates, beforeForced, afterForced);
console.log(`STATES ${beforeStates.length} state files and ${beforeForced.length} forced-state files in each folder`);
const everyState = beforeStates;

/** Records a difference line. */
function differ(state, path, property, before, after) {
  differences.push(`DIFF ${state} | ${path} | ${property} | before: ${shown(before)} | after: ${shown(after)}`);
}

/** A value for a difference line: long values (an SVG path) are cut after 160 characters. */
function shown(value) {
  if (value === undefined || value === null) return "(absent)";
  return value.length > 160 ? `${value.slice(0, 160)}... (${value.length} characters)` : value;
}

/**
 * Whether `property` of `path` in `name` is left out: built in, or in the leave-out file (the entry
 * names the state with or without its width).
 */
function isLeftOut(name, path, property) {
  if (BUILT_IN_LEFT_OUT.has(property)) {
    totals.builtIn += 1;
    return true;
  }
  const base = name.replace(/(\.forced)?\.json$/, "");
  for (const state of [base, stateKey(name)]) {
    const entry = leaveOutIndex.get(`${state}\u0000${path}\u0000${property}`);
    if (entry) {
      entry.used += 1;
      totals.fromFile += 1;
      return true;
    }
  }
  return false;
}

/** Compares one property list pair (an element's own, or a pseudo-element's). */
function compareStyles(name, path, before, after, beforeNames, afterNames) {
  const left = toMap(beforeNames, before);
  const right = toMap(afterNames, after);
  for (const property of new Set([...left.keys(), ...right.keys()])) {
    if (isLeftOut(name, path, property)) continue;
    totals.compared += 1;
    const one = left.get(property);
    const two = right.get(property);
    if (one !== two) differ(name, path, property, one, two);
  }
}

for (const name of everyState) {
  totals.states += 1;
  const before = load(options.before, name);
  const after = load(options.after, name);
  const beforeProps = before.props;
  const afterProps = after.props;

  // The five prototype variables, read once from html.
  for (const variable of new Set([...Object.keys(before.protoVars ?? {}), ...Object.keys(after.protoVars ?? {})])) {
    totals.compared += 1;
    const one = before.protoVars?.[variable];
    const two = after.protoVars?.[variable];
    if (one !== two) differ(name, "html", variable, one, two);
  }

  // The same element paths in the same order: otherwise name the first differing path.
  const limit = Math.min(before.elements.length, after.elements.length);
  let firstDifferent = -1;
  for (let index = 0; index < limit; index += 1) {
    if (before.elements[index].p !== after.elements[index].p) {
      firstDifferent = index;
      break;
    }
  }
  if (firstDifferent >= 0 || before.elements.length !== after.elements.length) {
    const at = firstDifferent >= 0 ? firstDifferent : limit;
    const one = before.elements[at]?.p ?? "(none)";
    const two = after.elements[at]?.p ?? "(none)";
    errors.push(`ERROR ${name}: element count differs or paths differ (before ${before.elements.length}, after ${after.elements.length}); first differing path at position ${at}: before ${one}, after ${two}`);
    continue;
  }

  for (let index = 0; index < before.elements.length; index += 1) {
    const one = before.elements[index];
    const two = after.elements[index];
    totals.elements += 1;
    compareStyles(name, one.p, one.s, two.s, one.n ?? beforeProps, two.n ?? afterProps);
    const kinds = new Set([...Object.keys(one.x ?? {}), ...Object.keys(two.x ?? {})]);
    for (const kind of kinds) {
      const path = `${one.p}::${kind}`;
      const left = one.x?.[kind];
      const right = two.x?.[kind];
      if (!left || !right) {
        differ(name, path, "(pseudo-element)", left ? "present" : null, right ? "present" : null);
        continue;
      }
      totals.pseudo += 1;
      compareStyles(name, path, left.s, right.s, left.n ?? beforeProps, right.n ?? afterProps);
    }
  }
}

/** A forced record's name in DIFF lines and leave-out entries. */
const forcedPath = (record) => `${record.p} [forced ${record.f}]`;

/** The records of one forced file by path and forced state; a pair seen twice is an error. */
function forcedIndex(name, which, records) {
  const index = new Map();
  for (const record of records) {
    const key = `${record.p}\u0000${record.f}`;
    if (index.has(key)) errors.push(`ERROR ${name}: ${which} holds two forced records for ${forcedPath(record)}`);
    index.set(key, record);
  }
  return index;
}

// The forced files: the same elements in the same forced states, in the same order (the document's), and
// per record the same changed properties and the same pseudo-element styles.
for (const name of beforeForced) {
  totals.forcedFiles += 1;
  const before = load(options.before, name);
  const after = load(options.after, name);
  const left = forcedIndex(name, "--before", before.records);
  const right = forcedIndex(name, "--after", after.records);
  const beforeKeys = [...left.keys()];
  const afterKeys = [...right.keys()];
  const same = beforeKeys.length === afterKeys.length && beforeKeys.every((key, index) => key === afterKeys[index]);
  if (!same) {
    const onlyBefore = beforeKeys.filter((key) => !right.has(key));
    const onlyAfter = afterKeys.filter((key) => !left.has(key));
    const show = (keys, map) => (keys.length === 0 ? "(none)" : keys.slice(0, 3).map((key) => forcedPath(map.get(key))).join(", "));
    errors.push(
      `ERROR ${name}: the forced records differ (before ${beforeKeys.length}, after ${afterKeys.length}); `
      + `only in before: ${show(onlyBefore, left)}; only in after: ${show(onlyAfter, right)}`
      + `${onlyBefore.length === 0 && onlyAfter.length === 0 ? "; the order differs" : ""}`,
    );
    continue;
  }
  for (const key of beforeKeys) {
    const one = left.get(key);
    const two = right.get(key);
    totals.forcedRecords += 1;
    const path = forcedPath(one);
    for (const property of new Set([...Object.keys(one.d ?? {}), ...Object.keys(two.d ?? {})])) {
      if (isLeftOut(name, path, property)) continue;
      totals.compared += 1;
      const was = one.d?.[property];
      const now = two.d?.[property];
      if (was !== now) differ(name, path, property, was, now);
    }
    for (const kind of new Set([...Object.keys(one.x ?? {}), ...Object.keys(two.x ?? {})])) {
      const pseudoPath = `${path}::${kind}`;
      const was = one.x?.[kind];
      const now = two.x?.[kind];
      if (!was || !now) {
        differ(name, pseudoPath, "(pseudo-element)", was ? "present" : null, now ? "present" : null);
        continue;
      }
      totals.pseudo += 1;
      for (const property of new Set([...Object.keys(was), ...Object.keys(now)])) {
        if (isLeftOut(name, pseudoPath, property)) continue;
        totals.compared += 1;
        if (was[property] !== now[property]) differ(name, pseudoPath, property, was[property], now[property]);
      }
    }
  }
}

for (const entry of leaveOut) {
  if (entry.used === 0) console.log(`NOTE leave-out line ${entry.line} matched no compared property: ${entry.state} | ${entry.path} | ${entry.property}`);
}
for (const line of errors) console.log(line);
for (const line of differences) console.log(line);
console.log(
  `SUMMARY states ${totals.states}, elements ${totals.elements}, forced files ${totals.forcedFiles}, forced records ${totals.forcedRecords}, pseudo-elements ${totals.pseudo}, properties compared ${totals.compared}, `
  + `left out (built in ${totals.builtIn}, file ${totals.fromFile}), differences ${differences.length}, errors ${errors.length}`,
);
if (differences.length > 0 || errors.length > 0) process.exitCode = 1;
