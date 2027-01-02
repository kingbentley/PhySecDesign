// Standing rule 16 and architecture K25 (story 1.20): colours, shadows and layers come from the theme
// tokens in src/theme/tokens.css. This test reads every stylesheet under src/, refuses what the
// rule forbids, and holds the prototype's stylesheets to a recorded count of colour literals that
// may only fall. Decisions D-8 and D-9 of the story's spec.
// Node's own modules only. STYLE_TOKENS_ROOT names another site-studio root (a scratch copy of
// src/ and qa/), so a breakage can be planted without touching the repository.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = process.env.STYLE_TOKENS_ROOT
  ? path.resolve(process.env.STYLE_TOKENS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const TOKEN_FILE = "theme/tokens.css";

// D-9: every stylesheet that still holds colour literals or var() fallbacks, with how many (each
// colour literal once, each var() fallback once, a colour inside a fallback not counted again).
// A count may only fall: a file above its number fails, and a file below it fails too, so the
// number is lowered here and cannot rise again. A conversion removes its file from the list.
const LISTED = [
  // Prototype stylesheets (standing rule 16: removed when a story rebuilds the screen)
  { file: "styles.css", count: 265 },
  { file: "project-panels.css", count: 63 },
  { file: "combined-coverage.css", count: 60 },
  { file: "review.css", count: 57 },
  { file: "floors.css", count: 55 },
  { file: "workflow.css", count: 51 },
  { file: "revisions.css", count: 47 },
  { file: "capacity.css", count: 45 },
  { file: "coverage-ui.css", count: 34 },
  { file: "barriers.css", count: 31 },
  { file: "routes.css", count: 31 },
  { file: "survey.css", count: 24 },
  { file: "materials-estimate.css", count: 19 },
  { file: "zones.css", count: 19 },
  { file: "report-export.css", count: 17 },
  { file: "dori.css", count: 13 },
];

// The token file's contents (token-map.md section 1, written out here on purpose: a changed value
// fails this test, so criterion 10's "every token is a value the app used" holds for tokens no
// stylesheet uses yet, such as --text-field and --target-dense).
const EXPECTED_TOKENS = [
  ["--color-surface", "#ffffff"],
  ["--color-page", "#fafbf9"],
  ["--color-surface-sunken", "#f6f8f6"],
  ["--color-backdrop-solid", "#eef3f1"],
  ["--color-backdrop", "#17231f66"],
  ["--color-backdrop-alt", "#17312665"],
  ["--color-text", "#17231f"],
  ["--color-text-lead", "#26322e"],
  ["--color-text-secondary", "#36413d"],
  ["--color-text-muted", "#4f5b57"],
  ["--color-border", "#d9e0db"],
  ["--color-border-subtle", "#e1e6e3"],
  ["--color-control-border", "#6f7c77"],
  ["--color-control-border-alt", "#6b7671"],
  ["--color-accent", "#007e73"],
  ["--color-accent-hover", "#006c63"],
  ["--color-accent-text", "#005a52"],
  ["--color-accent-text-strong", "#004d46"],
  ["--color-accent-soft", "#eaf6f1"],
  ["--color-accent-softer", "#f3faf8"],
  ["--color-accent-tint", "#e5f3ef"],
  ["--color-accent-panel", "#f2f8f5"],
  ["--color-accent-border-soft", "#89bdb1"],
  ["--color-accent-border-softer", "#9cc9c0"],
  ["--color-success-text", "#14532d"],
  ["--color-success-soft", "#ecf7ef"],
  ["--color-danger-text", "#8a1c12"],
  ["--color-danger", "#b42318"],
  ["--color-danger-hover", "#912018"],
  ["--color-danger-strong", "#6b1d14"],
  ["--color-danger-text-alt", "#9a2b1f"],
  ["--color-danger-soft", "#fff5f4"],
  ["--color-danger-soft-alt", "#fdf1ef"],
  ["--color-warning-text", "#5c4000"],
  ["--color-warning-text-alt", "#7a4d00"],
  ["--color-warning", "#8a5a00"],
  ["--color-warning-border", "#6a4a00"],
  ["--color-warning-soft", "#fff8eb"],
  ["--color-conflict", "var(--color-danger)"],
  ["--color-conflict-text", "var(--color-danger-text)"],
  ["--color-conflict-soft", "var(--color-danger-soft)"],
  ["--shadow-dialog", "0 18px 48px #183c2240"],
  ["--shadow-dialog-alt", "0 24px 80px #102f2438"],
  ["--shadow-card", "0 10px 30px #183c2224"],
  ["--shadow-menu", "0 10px 30px #183c2230"],
  ["--shadow-toast", "0 6px 20px rgba(23,35,31,.18)"],
  ["--radius-sm", "6px"],
  ["--radius", "8px"],
  ["--radius-md", "10px"],
  ["--radius-lg", "12px"],
  ["--radius-xl", "14px"],
  ["--radius-pill", "999px"],
  ["--text-xs", "12px"],
  ["--text-sm", "13px"],
  ["--text-base", "14px"],
  ["--text-field", "16px"],
  ["--text-h3", "18px"],
  ["--text-h2", "22px"],
  ["--text-h1", "28px"],
  ["--focus-ring", "2px solid var(--color-accent)"],
  ["--focus-offset", "2px"],
  ["--focus-offset-wide", "4px"],
  ["--target-field", "44px"],
  ["--target-action", "48px"],
  ["--target-desktop", "32px"],
  ["--target-dense", "24px"],
  ["--layer-map-note", "410"],
  ["--layer-map-line", "440"],
  ["--layer-map-google-line", "705"],
  ["--layer-map-menu", "710"],
  ["--layer-notice", "760"],
  ["--layer-header", "800"],
  ["--layer-menu", "1200"],
  ["--layer-dialog", "4000"],
  ["--layer-modal", "4900"],
  ["--layer-session", "5000"],
  ["--teal", "var(--color-accent)"],
  ["--deep", "var(--color-accent-hover)"],
  ["--mint", "var(--color-accent-tint)"],
  ["--line", "var(--color-border-subtle)"],
  ["--muted", "#71807d"],
];

// ---------------------------------------------------------------------------------------------
// Reading CSS

const NAMED_COLOURS = (
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown " +
  "burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan " +
  "darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid " +
  "darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet " +
  "deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro " +
  "ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
  "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow " +
  "lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
  "lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine " +
  "mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise " +
  "mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab " +
  "orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru " +
  "pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
  "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan " +
  "teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
).split(" ");
const SYSTEM_COLOURS = (
  "Canvas CanvasText LinkText VisitedText ActiveText ButtonFace ButtonText ButtonBorder Field FieldText " +
  "Highlight HighlightText SelectedItem SelectedItemText Mark MarkText GrayText AccentColor AccentColorText " +
  // CSS Color 4's deprecated system colours
  "ActiveBorder ActiveCaption AppWorkspace Background ButtonHighlight ButtonShadow CaptionText " +
  "InactiveBorder InactiveCaption InactiveCaptionText InfoBackground InfoText Menu MenuText Scrollbar " +
  "ThreeDDarkShadow ThreeDFace ThreeDHighlight ThreeDLightShadow ThreeDShadow Window WindowFrame WindowText"
).split(" ");

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\w-])/gi;
const COLOUR_FUNCTION = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|contrast-color)\(/gi;
// Also refused, as whole identifiers: vendor colour keywords (-webkit-...color, -moz-...color) and
// exactly -webkit-link and -webkit-text. Escaped identifiers (such as \72 ed) are left as they are.
const VENDOR_COLOURS = ["-(?:webkit|moz)-[\\w-]*color", "-webkit-link", "-webkit-text"];
const COLOUR_NAME = new RegExp(`(?<![\\w-])(?:${[...NAMED_COLOURS, ...SYSTEM_COLOURS, ...VENDOR_COLOURS].join("|")})(?![\\w-])`, "gi");
// Properties whose values are names, not colours (a font called Menu, an animation or a transition
// property called background); hex and colour functions are still refused in them.
const NAME_VALUED = new Set([
  "font-family", "font", "animation", "animation-name", "transition", "transition-property", "will-change",
  "grid-area", "grid-template-areas", "grid-template", "counter-reset", "counter-increment", "content",
  "view-transition-name", "container-name",
  "-webkit-transition", "-webkit-transition-property", "-webkit-animation", "-webkit-animation-name",
  "grid", "grid-row", "grid-column", "grid-row-start", "grid-row-end", "grid-column-start",
  "grid-column-end", "grid-template-columns", "grid-template-rows", "container", "counter-set",
  "list-style", "list-style-type", "anchor-name", "position-anchor", "animation-timeline",
  "scroll-timeline", "scroll-timeline-name", "view-timeline", "view-timeline-name",
  "timeline-scope",
]);
const SHADOW_PROPERTIES = new Set(["box-shadow", "text-shadow", "-webkit-box-shadow", "-moz-box-shadow", "-webkit-text-shadow"]);
const SHADOW_VALUE = /^(?:none|inherit|initial|unset|revert-layer|revert|var\(--shadow-[\w-]+\)(?:\s*,\s*var\(--shadow-[\w-]+\))*)(?:\s*!important)?$/i;
const LAYER_VALUE = /^(?:-?[0-9]|auto|inherit|initial|unset|revert-layer|revert|var\(--layer-[\w-]+\))(?:\s*!important)?$/i;

// One pass over the text: comments become a space and their newlines (so line numbers hold and an
// apostrophe in a comment is not a string), strings become "" and url(...) becomes url(). A data:
// URL is not skipped: a colour inside it is returned in `dataColours`.
function scrub(text) {
  let out = "";
  let line = 1;
  const dataColours = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      const newlines = text.slice(i, stop).split("\n").length - 1;
      out += ` ${"\n".repeat(newlines)}`;
      line += newlines;
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      const stop = text[j] === c ? j + 1 : j;
      const newlines = text.slice(i, stop).split("\n").length - 1;
      out += `${c}${c}${"\n".repeat(newlines)}`;
      line += newlines;
      i = stop;
    } else if ((c === "u" || c === "U") && /^url\(/i.test(text.slice(i, i + 4)) && !/[\w-]/.test(text[i - 1] ?? " ")) {
      let j = i + 4;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      let inner;
      if (text[j] === '"' || text[j] === "'") {
        const quote = text[j];
        let k = j + 1;
        while (k < text.length && text[k] !== quote) k += text[k] === "\\" ? 2 : 1;
        inner = text.slice(j + 1, k);
        j = k + 1;
        while (j < text.length && text[j] !== ")") j += 1;
      } else {
        let k = j;
        while (k < text.length && text[k] !== ")") k += 1;
        inner = text.slice(j, k);
        j = k;
      }
      const stop = Math.min(j + 1, text.length);
      if (/^\s*data:/i.test(inner)) {
        let decoded = inner;
        try {
          decoded = decodeURIComponent(inner);
        } catch {
          decoded = inner.replace(/%23/gi, "#");
        }
        for (const found of scanColours(decoded, true)) dataColours.push({ line, text: found });
      }
      const newlines = text.slice(i, stop).split("\n").length - 1;
      out += `url()${"\n".repeat(newlines)}`;
      line += newlines;
      i = stop;
    } else {
      out += c;
      if (c === "\n") line += 1;
      i += 1;
    }
  }
  return { clean: out, dataColours };
}

function matchingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// The colour literals of a value (var() calls already taken out): hex, colour functions (counted
// once, with their arguments), and named or system colours as whole identifiers.
function scanColours(value, namesToo) {
  const hits = [];
  const found = [];
  for (const re of namesToo ? [HEX, COLOUR_FUNCTION, COLOUR_NAME] : [HEX, COLOUR_FUNCTION]) {
    for (const m of value.matchAll(re)) {
      let end = m.index + m[0].length;
      if (re === COLOUR_FUNCTION) {
        const close = matchingParen(value, end - 1);
        end = close < 0 ? value.length : close + 1;
      }
      found.push({ start: m.index, end, text: value.slice(m.index, end) });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  let covered = -1;
  for (const f of found) {
    if (f.start < covered) continue;
    hits.push(f.text);
    covered = f.end;
  }
  return hits;
}

// Takes every var(...) out of a value: returns the rest, and each call's name and whether it has a
// fallback (fallbacks are searched for nested calls, but their colours are not counted again).
function scanVars(value) {
  const calls = [];
  let rest = "";
  let i = 0;
  const re = /(?<![\w-])var\(/gi;
  while (i < value.length) {
    re.lastIndex = i;
    const m = re.exec(value);
    if (!m) {
      rest += value.slice(i);
      break;
    }
    rest += `${value.slice(i, m.index)} `;
    const open = m.index + m[0].length - 1;
    const close = matchingParen(value, open);
    const inner = value.slice(open + 1, close < 0 ? value.length : close);
    const named = /^\s*(--[^\s,)]*)\s*(,)?/.exec(inner);
    calls.push({ name: named ? named[1] : inner.trim(), fallback: Boolean(named && named[2]), text: value.slice(m.index, close < 0 ? value.length : close + 1) });
    if (named && named[2]) calls.push(...scanVars(inner.slice(named[0].length)).calls);
    i = close < 0 ? value.length : close + 1;
  }
  return { rest, calls };
}

// Reads a stylesheet into nodes: { prelude, line, decls, children }, plus the at-statements of the
// top level. Selectors and at-rule preludes are kept only to be compared or skipped; only
// declaration values are ever searched for colours.
function parseCss(text) {
  const { clean, dataColours } = scrub(text);
  const newlineAt = [];
  for (let i = 0; i < clean.length; i += 1) if (clean[i] === "\n") newlineAt.push(i);
  const lineOf = (index) => {
    let lo = 0;
    let hi = newlineAt.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (newlineAt[mid] < index) lo = mid + 1;
      else hi = mid;
    }
    return lo + 1;
  };
  const root = { prelude: "", line: 1, decls: [], children: [], statements: [] };
  const stack = [root];
  let start = 0;
  const startOf = (end) => {
    let s = start;
    while (s < end && /\s/.test(clean[s])) s += 1;
    return s;
  };
  const flush = (end, terminator) => {
    const piece = clean.slice(start, end);
    const top = stack[stack.length - 1];
    if (piece.trim()) {
      const at = startOf(end);
      if (stack.length === 1) top.statements.push({ text: piece.trim(), line: lineOf(at) });
      else if (piece.includes(":")) {
        const colon = piece.indexOf(":");
        top.decls.push({ name: piece.slice(0, colon).trim(), value: piece.slice(colon + 1).trim(), line: lineOf(at) });
      }
    }
    start = end + (terminator ? 1 : 0);
  };
  for (let i = 0; i < clean.length; i += 1) {
    const c = clean[i];
    if (c === "{") {
      const node = { prelude: clean.slice(start, i).trim(), line: lineOf(startOf(i)), decls: [], children: [] };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
      start = i + 1;
    } else if (c === "}") {
      flush(i, false);
      if (stack.length > 1) stack.pop();
      start = i + 1;
    } else if (c === ";") {
      flush(i, true);
    }
  }
  flush(clean.length, false);
  return { root, dataColours };
}

function* allDecls(node) {
  for (const d of node.decls) yield { ...d, node };
  for (const child of node.children) yield* allDecls(child);
}
function* allNodes(node) {
  for (const child of node.children) {
    yield child;
    yield* allNodes(child);
  }
}

// What one stylesheet holds, by kind (D-8). Line numbers are the file's own.
function analyse(text) {
  const { root, dataColours } = parseCss(text);
  const colours = [...dataColours]; // kind 1
  const fallbacks = []; // kind 2
  const vars = []; // kind 3 needs the token file's names: judged by the caller
  const customProperties = []; // kind 4
  const shadows = []; // kind 5
  const layers = []; // kind 6
  for (const node of allNodes(root)) {
    if (/^@property\b/i.test(node.prelude)) customProperties.push({ line: node.line, text: node.prelude });
  }
  for (const d of allDecls(root)) {
    const name = d.name.toLowerCase();
    const { rest, calls } = scanVars(d.value);
    for (const call of calls) {
      vars.push({ line: d.line, name: call.name, text: call.text });
      if (call.fallback) fallbacks.push({ line: d.line, text: call.text });
    }
    for (const hit of scanColours(rest, !NAME_VALUED.has(name))) colours.push({ line: d.line, text: hit });
    if (d.name.startsWith("--")) customProperties.push({ line: d.line, text: `${d.name}: ${d.value}` });
    if (SHADOW_PROPERTIES.has(name) && !SHADOW_VALUE.test(d.value.trim())) shadows.push({ line: d.line, text: `${d.name}: ${d.value}` });
    if (/drop-shadow\(/i.test(d.value)) shadows.push({ line: d.line, text: `${d.name}: ${d.value}` });
    if (name === "z-index" && !LAYER_VALUE.test(d.value.trim())) layers.push({ line: d.line, text: `${d.name}: ${d.value}` });
  }
  return { root, colours, fallbacks, vars, customProperties, shadows, layers };
}

// ---------------------------------------------------------------------------------------------
// The tree under test

function listFiles(dir, accept, skip = () => false) {
  const found = [];
  const walk = (current) => {
    let entries;
    try {
      entries = readdirSync(current);
    } catch {
      return;
    }
    for (const name of entries.sort()) {
      const full = path.join(current, name);
      if (skip(full)) continue;
      if (statSync(full).isDirectory()) walk(full);
      else if (accept(name)) found.push(full);
    }
  };
  walk(dir);
  return found;
}
const slash = (full, base) => path.relative(base, full).split(path.sep).join("/");

const cssFiles = listFiles(SRC, (name) => name.endsWith(".css")).map((full) => slash(full, SRC));
const analysed = new Map(cssFiles.map((rel) => [rel, analyse(readFileSync(path.join(SRC, rel), "utf8"))]));

const tokenAnalysis = analysed.get(TOKEN_FILE);
const definedTokens = new Set();
if (tokenAnalysis) {
  for (const d of allDecls(tokenAnalysis.root)) if (d.name.startsWith("--")) definedTokens.add(d.name);
}

// Kind 7: the prototype's five variables are for listed stylesheets only (with or without a fallback).
const PROTOTYPE_VARIABLES = new Set(["--teal", "--deep", "--mint", "--line", "--muted"]);
const prototypeUses = (a) => a.vars.filter((use) => PROTOTYPE_VARIABLES.has(use.name));

// Failures of one file, as "file:line: kind N: text" lines.
function failuresOf(rel, a) {
  const listed = LISTED.some((entry) => entry.file === rel);
  const fail = (kind, what, items) => items.map((item) => `${rel}:${item.line}: ${what} (refusal kind ${kind}): ${item.text}`);
  const failures = [];
  for (const use of a.vars) {
    if (!definedTokens.has(use.name)) failures.push(`${rel}:${use.line}: ${use.name} is not defined in src/${TOKEN_FILE} (refusal kind 3): ${use.text}`);
  }
  if (rel === TOKEN_FILE) return failures;
  // Kind 4 applies to listed files too (D-18 over D-8).
  failures.push(...fail(4, "custom property outside the token file", a.customProperties));
  if (!listed) {
    failures.push(...fail(1, "colour literal outside the token file", a.colours));
    failures.push(...fail(2, "var() fallback", a.fallbacks));
    failures.push(...fail(5, "shadow not taken from a --shadow- token", a.shadows));
    failures.push(...fail(6, "z-index literal above 9, or not a --layer- token", a.layers));
    failures.push(...fail(7, "prototype variable outside a listed stylesheet", prototypeUses(a)));
  }
  return failures;
}

for (const rel of cssFiles) {
  test(`${rel} follows rule 16`, () => {
    const failures = failuresOf(rel, analysed.get(rel));
    assert.equal(failures.length, 0, `\n${failures.join("\n")}`);
  });
}

test("every listed stylesheet exists, has no duplicate entry, and holds exactly its recorded count", () => {
  const problems = [];
  const seen = new Set();
  for (const entry of LISTED) {
    if (seen.has(entry.file)) problems.push(`${entry.file}: listed twice`);
    seen.add(entry.file);
    const a = analysed.get(entry.file);
    if (!a) {
      problems.push(`${entry.file}: listed but does not exist: remove it from the list`);
      continue;
    }
    const found = a.colours.length + a.fallbacks.length;
    if (found > entry.count) problems.push(`${entry.file}: ${found} colour literals and var() fallbacks, more than recorded (${entry.count})`);
    if (found < entry.count) problems.push(`${entry.file}: ${found} colour literals and var() fallbacks, fewer than recorded (${entry.count}): lower the recorded count in this list`);
  }
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

// ---------------------------------------------------------------------------------------------
// The token file

test("the token file defines exactly the tokens of the map, with their values, on one :root, ::backdrop rule", () => {
  assert.ok(tokenAnalysis, `src/${TOKEN_FILE} does not exist`);
  const { root } = tokenAnalysis;
  assert.equal(root.statements.length, 0, "the token file holds no at-statement (no @import)");
  assert.equal(root.children.length, 1, "the token file holds one rule");
  const [rule] = root.children;
  assert.equal(rule.prelude.replace(/\s+/g, ""), ":root,::backdrop");
  assert.equal(rule.children.length, 0, "the rule holds declarations only");
  const problems = [];
  const seen = new Map();
  for (const d of rule.decls) {
    if (!d.name.startsWith("--")) problems.push(`${d.name}: not a custom property (line ${d.line})`);
    if (seen.has(d.name)) problems.push(`${d.name}: declared twice (line ${d.line})`);
    seen.set(d.name, d.value.replace(/\s+/g, " ").trim());
  }
  for (const [name, value] of EXPECTED_TOKENS) {
    if (!seen.has(name)) problems.push(`${name}: missing`);
    else if (seen.get(name) !== value) problems.push(`${name}: is ${seen.get(name)}, expected ${value}`);
  }
  const expectedNames = new Set(EXPECTED_TOKENS.map(([name]) => name));
  for (const name of seen.keys()) if (!expectedNames.has(name)) problems.push(`${name}: not in the token map`);
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

test("no token is a spacing token (CA-59)", () => {
  const spacing = [...definedTokens].filter((name) => /space|gap|padding/i.test(name));
  assert.deepEqual(spacing, []);
});

// ---------------------------------------------------------------------------------------------
// Import order (D-7)

// Side-effect import statements of a script, comments ignored: [{ line, specifier }] (with `allKinds`, every
// static import statement, the others with a null specifier).
function importStatements(source, allKinds = false) {
  let code = "";
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
    } else if (c === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      const stop = end < 0 ? source.length : end + 2;
      code += source.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < source.length && source[j] !== c) j += source[j] === "\\" ? 2 : 1;
      const literal = source.slice(i, j + 1);
      // template literals, and strings continued over a line break, never hold a real import
      code += c === "`" || literal.includes("\n") ? literal.replace(/[^\n]/g, " ") : literal;
      i = j + 1;
    } else {
      code += c;
      i += 1;
    }
  }
  const statements = [];
  code.split("\n").forEach((text, index) => {
    const m = /^\s*import\s+['"]([^'"]+)['"]/.exec(text);
    if (m) statements.push({ line: index + 1, specifier: m[1] });
    // every other static import statement (story 1.21, D-13: the next statement after the tokens)
    else if (allKinds && /^\s*import(?![\w$(.])/.test(text)) statements.push({ line: index + 1, specifier: null });
  });
  return statements;
}

function importOrderProblems(files) {
  const problems = [];
  for (const { rel, source } of files) {
    const statements = importStatements(source);
    const sheet = statements.find((s) => /(^|\/)styles\.css$/.test(s.specifier));
    if (!sheet) continue;
    const tokens = statements.find((s) => /(^|\/)theme\/tokens\.css$/.test(s.specifier));
    if (!tokens || tokens.line >= sheet.line) {
      problems.push(`${rel}:${sheet.line}: imports styles.css without importing theme/tokens.css on an earlier line`);
    }
  }
  return problems;
}

test("every entry that imports styles.css imports theme/tokens.css before it", () => {
  const skip = (full) => slash(full, ROOT).startsWith("qa/backups") || path.basename(full) === "node_modules";
  const scripts = [
    ...listFiles(SRC, (name) => /\.(?:js|jsx|mjs|ts|tsx)$/.test(name), skip),
    ...listFiles(path.join(ROOT, "qa"), (name) => /\.(?:js|jsx|mjs|ts|tsx)$/.test(name), skip),
  ].map((full) => ({ rel: slash(full, ROOT), source: readFileSync(full, "utf8") }));
  const importers = scripts.filter(({ source }) => importStatements(source).some((s) => /(^|\/)styles\.css$/.test(s.specifier)));
  assert.ok(importers.length > 0, "found no file that imports styles.css, so the case would prove nothing");
  const problems = importOrderProblems(scripts);
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

// Import order for the shared classes (story 1.21, D-13; deferred N-2). The entries are named by
// path. In each, the real import of theme/tokens.css comes before every other stylesheet import (any
// .css); in src/main.jsx only, theme/components.css is the next import statement after it. The QA
// harness renders no Epic 1 screen and does not import components.css (proposal 5.7). Page modules that
// import their own stylesheet (SignInPage.jsx, MyAccount.jsx, App.jsx and so on) are not entries.
const ENTRIES = ["src/main.jsx", "qa/pdf-import-harness.jsx"];
const isSheet = (s) => s.specifier !== null && /\.css$/.test(s.specifier);
const isTokens = (s) => s.specifier !== null && /(^|\/)theme\/tokens\.css$/.test(s.specifier);
const isComponents = (s) => s.specifier !== null && /(^|\/)theme\/components\.css$/.test(s.specifier);
function entryOrderProblems(rel, source) {
  const problems = [];
  const statements = importStatements(source, true);
  const tokensAt = statements.findIndex(isTokens);
  if (tokensAt < 0) return [`${rel}: does not import theme/tokens.css`];
  const tokens = statements[tokensAt];
  for (const s of statements) {
    if (isSheet(s) && s !== tokens && s.line < tokens.line) problems.push(`${rel}:${s.line}: imports ${s.specifier} before theme/tokens.css`);
  }
  if (rel === "src/main.jsx") {
    const next = statements[tokensAt + 1];
    if (!next || !isComponents(next)) problems.push(`${rel}:${(next ?? tokens).line}: the import right after theme/tokens.css must be theme/components.css`);
    if (statements.filter(isComponents).length !== 1) problems.push(`${rel}: must import theme/components.css exactly once`);
  }
  return problems;
}

test("the entries import theme/tokens.css before every other stylesheet, and main.jsx imports components.css next", () => {
  const problems = [];
  for (const rel of ENTRIES) {
    let source;
    try {
      source = readFileSync(path.join(ROOT, rel), "utf8");
    } catch {
      problems.push(`${rel}: cannot be read`);
      continue;
    }
    problems.push(...entryOrderProblems(rel, source));
  }
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

test("reader: the entry order is read from real statements, any stylesheet counts", () => {
  const main = (body) => entryOrderProblems("src/main.jsx", body);
  assert.deepEqual(main('import "./a.js";\nimport "./theme/tokens.css";\nimport "./theme/components.css";\nimport React from "react";\nimport "./App.css";\n'), []);
  assert.equal(main('import "./theme/tokens.css";\nimport React from "react";\nimport "./theme/components.css";\n').length, 1);
  assert.equal(main('import "./theme/tokens.css";\nimport { App } from "./App.jsx";\nimport "./theme/components.css";\n').length, 1);
  assert.equal(main('import "./theme/tokens.css";\nimport "./theme/components.css";\nimport "./theme/components.css";\n').length, 1);
  assert.equal(main('import "./theme/tokens.css";\n').length, 2);
  assert.equal(main('import "./App.css";\nimport "./theme/tokens.css";\nimport "./theme/components.css";\n').length, 1);
  assert.equal(main('import "./theme/components.css";\nimport "./theme/tokens.css";\n').length, 2);
  assert.equal(main('// import "./theme/tokens.css";\nimport "./theme/components.css";\n').length, 1);
  // the harness: tokens first, no components.css required
  assert.deepEqual(entryOrderProblems("qa/pdf-import-harness.jsx", "import X from 'x';\nimport '../src/theme/tokens.css';\nimport '../src/styles.css';\n"), []);
  assert.equal(entryOrderProblems("qa/pdf-import-harness.jsx", "import '../src/other.css';\nimport '../src/theme/tokens.css';\n").length, 1);
});

// ---------------------------------------------------------------------------------------------
// Kind 8: focus outlines (story 1.21, D-13)

// A rule whose selector list has the pseudo-class :focus or :focus-visible (also inside :is(),
// :where() or :not(); not :focus-within) and that declares outline or outline-* is refused outside
// src/theme/components.css, where the one focus rule lives. Exempt: the prototype stylesheets (story
// 1.20's list), and the one exception below. The 13 Epic 1 stylesheets have all been converted (story
// 1.21, specs 6 and 8), so the ratchet list below is empty and a focus rule in any of them fails as
// unlisted.
// Also refused in the same files (review G2): an `outline`, `outline-*` or `all` declaration in any
// other rule (no :focus or :focus-visible in its selector, so also :hover, :focus-within or a plain
// class), and `all` in a focus rule. A screen rule of the same weight as a components.css focus rule
// loads after it, so `.signin-form .signin-button{outline:none}` or `:focus-visible{all:unset}` would
// remove a shared ring. No converted stylesheet declares one today, so this part has no exception list.
const COMPONENTS_FILE = "theme/components.css";
const FOCUS_PSEUDO = /:focus(?![-\w])|:focus-visible(?![-\w])/i;
const FOCUS_PROTOTYPE_FILES = [
  "styles.css", "project-panels.css", "combined-coverage.css", "review.css", "floors.css", "workflow.css",
  "revisions.css", "capacity.css", "coverage-ui.css", "barriers.css", "routes.css", "survey.css",
  "materials-estimate.css", "zones.css", "report-export.css", "dori.css",
];
// By file and exact selector text, whitespace collapsed to one space. Written by spec 6.
const FOCUS_EXCEPTIONS = [{ file: "account-menu.css", selector: ".account-panel .signout-warning-heading:focus-visible" }];
// The ratchet: a file listed here may hold exactly `count` focus rules with an outline, no more and no
// fewer. The list is empty and a new entry is not allowed: a new screen takes its focus styling from
// components.css (`ui-button`, `ui-field-control`, `ui-focus-ring`, `ui-focus-target`) and declares no
// focus rule of its own. The code path stays so that the counting is still tested (the reader test
// passes its own list).
const FOCUS_LISTED = [];

// The rules of one analysed stylesheet that are not focus rules (or are, and declare `all`) and declare
// outline, outline-* or all, each rule once: [{ line, selector }] (review G2).
const OUTLINE_OR_ALL = (name) => /^outline(?:-|$)/i.test(name) || /^all$/i.test(name);
function outlineRulesOf(a) {
  const found = [];
  for (const node of allNodes(a.root)) {
    if (node.prelude.startsWith("@")) continue;
    const focus = FOCUS_PSEUDO.test(node.prelude);
    if (!node.decls.some((d) => (focus ? /^all$/i.test(d.name) : OUTLINE_OR_ALL(d.name)))) continue;
    found.push({ line: node.line, selector: node.prelude.replace(/\s+/g, " ").trim() });
  }
  return found;
}

// The focus rules with an outline in one analysed stylesheet, each rule once: [{ line, selector }].
function focusRulesOf(a) {
  const found = [];
  for (const node of allNodes(a.root)) {
    if (node.prelude.startsWith("@") || !FOCUS_PSEUDO.test(node.prelude)) continue;
    if (!node.decls.some((d) => /^outline(?:-|$)/i.test(d.name))) continue;
    found.push({ line: node.line, selector: node.prelude.replace(/\s+/g, " ").trim() });
  }
  return found;
}

function focusProblemsOf(rel, a, ratchet = FOCUS_LISTED) {
  if (rel === COMPONENTS_FILE || FOCUS_PROTOTYPE_FILES.includes(rel)) return [];
  const rules = focusRulesOf(a).filter((r) => !FOCUS_EXCEPTIONS.some((e) => e.file === rel && e.selector === r.selector));
  const listed = ratchet.find((entry) => entry.file === rel);
  const lines = rules.map((r) => `${rel}:${r.line}: focus rule with an outline (refusal kind 8): ${r.selector}`);
  const others = outlineRulesOf(a).map((r) => `${rel}:${r.line}: outline or all outside a focus rule, or all in one (refusal kind 8): ${r.selector}`);
  if (!listed) return [...lines, ...others];
  if (rules.length === listed.count) return others;
  const direction = rules.length > listed.count ? "more focus rules than recorded" : "fewer than recorded: lower or remove the line";
  return [`${rel}: ${rules.length} focus rules with an outline, ${direction} (${listed.count})`, ...lines, ...others];
}

test("no stylesheet draws a focus outline outside components.css, beyond the recorded Epic 1 counts (kind 8)", () => {
  const failures = [];
  for (const rel of cssFiles) failures.push(...focusProblemsOf(rel, analysed.get(rel)));
  assert.equal(failures.length, 0, `\n${failures.join("\n")}`);
});

test("every file on the focus ratchet exists, is listed once and is not a prototype file", () => {
  const problems = [];
  const seen = new Set();
  for (const entry of FOCUS_LISTED) {
    if (seen.has(entry.file)) problems.push(`${entry.file}: listed twice`);
    seen.add(entry.file);
    if (!analysed.has(entry.file)) problems.push(`${entry.file}: listed but does not exist: remove it from the list`);
    if (FOCUS_PROTOTYPE_FILES.includes(entry.file)) problems.push(`${entry.file}: both a prototype file and on the ratchet`);
  }
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

test("the focus ratchet list is empty: a new entry is not allowed, new screens use components.css", () => {
  assert.deepEqual(FOCUS_LISTED, [], "FOCUS_LISTED takes no new entry: a new screen takes its focus styling from components.css (ui-button, ui-field-control, ui-focus-ring, ui-focus-target) and declares no focus rule of its own");
});

test("components.css declares no custom property (story 1.20's kind 4 still holds for it)", () => {
  const a = analysed.get(COMPONENTS_FILE);
  assert.ok(a, `src/${COMPONENTS_FILE} does not exist`);
  assert.deepEqual(a.customProperties, []);
});

test("reader: focus rules (kind 8) are read by pseudo-class and property, each rule once", () => {
  const problems = (css, rel = "src-new.css") => focusProblemsOf(rel, analyse(css));
  for (const css of [
    ".x:focus-visible{outline:none}", ".x:focus{outline-offset:2px}", ".x:focus,.y:hover{outline:0}", "a:is(.x:focus){outline:none}",
    "a:where(:focus-visible){outline:none}", "a:not(:focus-visible){outline:none}", "@media (min-width:1px){.x:focus{outline:none}}",
    ".x:FOCUS-VISIBLE{OUTLINE:none}", ".x:focus-visible{outline-width:3px}", ".x:focus,.y:focus-visible{outline:none}",
  ]) {
    assert.equal(problems(css).length, 1, css);
  }
  for (const css of [".x:focus-visible{color:var(--color-text)}", "/* .x:focus{outline:none} */", ".x{color:var(--color-text)}", "/* .x{all:unset} */"]) {
    assert.deepEqual(problems(css), [], css);
  }
  // review G2: outline, outline-* and all in a rule that is not a focus rule, and all in a focus rule
  for (const css of [
    ".x{outline:none}", ".x:hover{outline:none}", ".signin-form .signin-button{outline:none}", ".x{outline-offset:0}",
    ".x:focus-within{outline:2px solid var(--color-accent)}", "[data-a=\":focus\"]{outline:none}", ".x:focus-visibles{outline:none}",
    ".x{all:unset}", ".x:focus-visible{all:unset}", "@media (max-width:1px){.x{OUTLINE-WIDTH:0}}", ".x{ALL:revert}",
  ]) {
    const found = problems(css);
    assert.equal(found.length, 1, css);
    assert.match(found[0], /outline or all outside a focus rule, or all in one \(refusal kind 8\)/, css);
  }
  assert.deepEqual(problems(".x{outline:none}", COMPONENTS_FILE), [], "components.css may");
  assert.deepEqual(problems(".x{outline:none}", "styles.css"), [], "a prototype file may");
  assert.equal(problems(".x:focus-visible{outline:none;all:unset}").length, 2, "a focus rule with an outline and all is refused for each");
  assert.equal(problems(".x:focus-visible{outline:none;outline-offset:1px}").length, 1);
  assert.match(problems("a{color:var(--color-text)}\n.x:focus-visible{outline:none}")[0], /^src-new\.css:2: /);
  // exempt: components.css and the prototype files
  assert.deepEqual(problems(".x:focus{outline:none}", COMPONENTS_FILE), []);
  assert.deepEqual(problems(".x:focus{outline:none}", "styles.css"), []);
  // the ratchet code path, on a list passed in by this test only (the module's own list is empty and
  // takes no new entry): at, above and below a recorded count, and a file that is not on the list
  const ratcheted = "admin/synthetic.css";
  const recorded = 4;
  const testList = [{ file: ratcheted, count: recorded }];
  const ratchetProblems = (css, rel) => focusProblemsOf(rel, analyse(css), testList);
  const rules = (n) => Array.from({ length: n }, (_, i) => `.r${i}:focus-visible{outline:none}`).join("\n");
  assert.deepEqual(ratchetProblems(rules(recorded), ratcheted), []);
  assert.match(ratchetProblems(rules(recorded + 1), ratcheted)[0], /more focus rules than recorded/);
  assert.match(ratchetProblems(rules(recorded - 1), ratcheted)[0], /fewer than recorded/);
  assert.equal(ratchetProblems(rules(1), "admin/other.css").length, 1, "a file not on the list takes none");
  // with no list passed, the module's own list applies, and it is empty: the same file fails as unlisted
  assert.equal(problems(rules(recorded), ratcheted).length, recorded);
  // the one exception: by file and exact selector, whitespace collapsed to one space (not removed)
  const exception = ".account-panel   .signout-warning-heading:focus-visible{outline-offset:3px}";
  // account-menu.css is off the ratchet (spec 6): the exception alone passes there, and anything else fails as unlisted
  assert.deepEqual(problems(exception, "account-menu.css"), []);
  assert.match(problems(".account-panel.signout-warning-heading:focus-visible{outline-offset:3px}", "account-menu.css")[0], /focus rule with an outline/);
  assert.equal(problems(exception, "src-new.css").length, 1, "the exception is for account-menu.css only");
  // a file off the ratchet takes no focus rule: it fails as unlisted, naming the rule
  const planted = problems(".signin-planted:focus-visible{outline:2px solid red}", "admin/signin.css");
  assert.equal(planted.length, 1);
  assert.match(planted[0], /admin\/signin\.css:\d+: focus rule with an outline .*\.signin-planted:focus-visible/);
});

// ---------------------------------------------------------------------------------------------
// The reader itself, on small inputs (the matrix of the spec's planted cases)

const TOKENS_FOR_READER = new Set(["--color-text", "--color-accent", "--shadow-card", "--layer-dialog", "--teal"]);
function refusals(css, listed = false) {
  const a = analyse(css);
  const out = [];
  for (const use of a.vars) if (!TOKENS_FOR_READER.has(use.name)) out.push({ kind: 3, line: use.line });
  for (const item of a.customProperties) out.push({ kind: 4, line: item.line, text: item.text });
  if (!listed) {
    for (const [kind, items] of [[1, a.colours], [2, a.fallbacks], [5, a.shadows], [6, a.layers], [7, prototypeUses(a)]]) {
      for (const item of items) out.push({ kind, line: item.line, text: item.text });
    }
  }
  return out;
}
const kindsOf = (css, listed) => refusals(css, listed).map((r) => r.kind);

test("reader: colour literals of every form are refused, whole identifiers only", () => {
  for (const value of ["#123456", "#FFF", "#1234", "#12345678", "white", "White", "oklch(50% .1 200)", "RGB(1,2,3)", "color-mix(in srgb, red, blue)", "hsl(0 0% 0%)", "Canvas", "Window", "linear-gradient(#fff, var(--color-text))"]) {
    assert.ok(kindsOf(`a{color:${value}}`).includes(1), value);
  }
  for (const css of ["a{grid-column:menu}", "a{container:mark / inline-size}", "a{white-space:nowrap}", "a{color:transparent}", "a{color:currentColor}", "a{background:none}", "#id{color:var(--color-text)}", "a{background:url(#marker)}", "a{content:\"white #fff\"}", "a{font-family:Menu,sans-serif}", "a{transition:background .2s}", "a.red-card:hover{color:var(--color-text)}"]) {
    assert.deepEqual(refusals(css), [], css);
  }
});

test("reader: vendor colour keywords and contrast-color are refused as colour literals, whole identifiers only", () => {
  for (const css of [
    "a{outline:2px auto -webkit-focus-ring-color}", "a{color:-webkit-link}", "a{color:-webkit-text}", "a{color:-moz-default-color}",
    "a{border-color:-webkit-focus-ring-color}", "a{color:-MOZ-DEFAULT-COLOR}", "a{color:contrast-color(var(--color-text))}",
  ]) {
    assert.ok(kindsOf(css).includes(1), css);
  }
  for (const css of [
    "a{-webkit-text-fill-color:var(--color-text)}", "a{-webkit-appearance:none}", "a{color:var(--color-text)}",
    "a{color:-webkit-textfoo}", "a{color:-webkit-link-x}", "a{color:-webkit-text-x}", "a{color:-moz-colorful}", "a{-moz-appearance:none}",
  ]) {
    assert.deepEqual(refusals(css), [], css);
  }
  assert.equal(analyse("a{color:contrast-color(var(--color-text))}").colours.length, 1);
  assert.equal(analyse("a{outline:2px auto -webkit-focus-ring-color}").colours.length, 1);
  // A property that takes names (NAME_VALUED) may still name a vendor property.
  for (const css of ["a{transition:-webkit-text-fill-color .2s}", "a{transition-property:-webkit-tap-highlight-color}"]) assert.deepEqual(refusals(css), [], css);
});

test("reader: a colour function counts once, with its arguments", () => {
  assert.equal(analyse("a{color:rgba(0,0,0,.5)}").colours.length, 1);
  assert.equal(analyse("a{background:linear-gradient(#fff,#000)}").colours.length, 2);
  assert.equal(analyse("a{color:color-mix(in srgb, red 50%, white)}").colours.length, 1);
});

test("reader: a var() fallback counts once and its colour is not counted again; an undefined token fails everywhere", () => {
  const a = analyse("a{color:var(--color-accent,#007e73);border-color:var(--teal,var(--color-text,red))}");
  assert.equal(a.fallbacks.length, 3);
  assert.equal(a.colours.length, 0);
  assert.deepEqual(kindsOf("a{color:var(--color-accent,#007e73)}"), [2]);
  assert.deepEqual(kindsOf("a{color:var(--colour-accent)}"), [3]);
  assert.deepEqual(kindsOf("a{color:var(--colour-accent)}", true), [3]);
  assert.deepEqual(kindsOf("a{color:var(--teal)}", true), []);
  assert.deepEqual(kindsOf("a{color:var(--teal)}"), [7]);
  assert.deepEqual(kindsOf("a{color:var(--teal,var(--color-accent))}").sort(), [2, 7]);
  assert.ok(!kindsOf("a{color:var(--teal-x)}").includes(7));
});

test("reader: custom properties, @property, shadows and layers", () => {
  assert.deepEqual(kindsOf("a{--x:1px}"), [4]);
  assert.deepEqual(kindsOf("@property --x{syntax:'<length>';inherits:false;initial-value:0px}"), [4]);
  assert.deepEqual(kindsOf("a{box-shadow:0 1px 2px var(--color-text)}"), [5]);
  assert.deepEqual(kindsOf("a{filter:drop-shadow(0 1px var(--color-text))}"), [5]);
  assert.deepEqual(kindsOf("a{-webkit-box-shadow:0 1px 2px var(--color-text)}"), [5]);
  for (const ok of ["a{box-shadow:var(--shadow-card)}", "a{box-shadow:none}", "a{box-shadow:var(--shadow-card),var(--shadow-card)}"]) assert.deepEqual(refusals(ok).filter((r) => r.kind === 5), [], ok);
  assert.deepEqual(kindsOf("a{z-index:4000}"), [6]);
  assert.deepEqual(kindsOf("a{z-index:calc(var(--layer-dialog) + 1)}"), [6]);
  assert.deepEqual(kindsOf("a{z-index:1}"), []);
  assert.deepEqual(kindsOf("a{z-index:var(--layer-dialog)}"), []);
  for (const word of ["inherit", "initial", "unset", "revert", "revert-layer", "INITIAL"]) {
    assert.deepEqual(kindsOf(`a{box-shadow:${word}}`), [], word);
    assert.deepEqual(kindsOf(`a{text-shadow:${word} !important}`), [], word);
    assert.deepEqual(kindsOf(`a{z-index:${word}}`), [], word);
  }
  assert.deepEqual(kindsOf("a{z-index:auto}"), []);
  assert.deepEqual(kindsOf("a{z-index:AUTO !important}"), []);
  assert.deepEqual(kindsOf("a{z-index:autox}"), [6]);
  assert.deepEqual(kindsOf("a{z-index:auto 1}"), [6]);
  assert.deepEqual(kindsOf("a{box-shadow:unset 1px}"), [5]);
  assert.deepEqual(kindsOf("a{box-shadow:initialx}"), [5]);
});

test("reader: listed files are refused custom properties (kind 4, D-18), exempt from kinds 5 and 6, and counted for 1 and 2", () => {
  assert.deepEqual(kindsOf("a{--x:1px;box-shadow:0 0 1px #fff;z-index:99}", true), [4]);
  assert.deepEqual(kindsOf("@property --x{syntax:'<length>';inherits:false;initial-value:0px}", true), [4]);
  assert.deepEqual(kindsOf("a{box-shadow:0 0 1px #fff;z-index:99}", true), []);
  assert.deepEqual(kindsOf("a{color:var(--teal)}", true), []);
  // the suite's own path: a listed file is refused a custom property, an unlisted one too
  assert.equal(failuresOf("styles.css", analyse("a{--x:1px;box-shadow:0 0 1px #fff;z-index:99}")).filter((line) => line.includes("(refusal kind 4)")).length, 1);
  assert.equal(failuresOf("styles.css", analyse("a{box-shadow:0 0 1px #fff;z-index:99;color:var(--teal)}")).length, 0);
  assert.equal(failuresOf("not-listed.css", analyse("a{--x:1px}")).filter((line) => line.includes("(refusal kind 4)")).length, 1);
  const a = analyse("a{--x:#fff;box-shadow:0 0 1px #fff;z-index:99}");
  assert.equal(a.colours.length + a.fallbacks.length, 2);
});

test("reader: a data: URL's colours are refused, a plain url() is skipped", () => {
  assert.deepEqual(kindsOf("a{background:url(\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><path fill='%23fff'/></svg>\")}"), [1]);
  assert.deepEqual(kindsOf("a{background:url('data:image/svg+xml,<svg><path fill=\"red\"/></svg>')}"), [1]);
  assert.deepEqual(kindsOf("a{background:url(\"/img/white-card.png\")}"), []);
});

test("reader: an apostrophe in a comment does not hide the next literal, and the line is right", () => {
  const css = "/* My account's panel,\n   two lines */\na{\n  color:#123456}\n";
  assert.deepEqual(refusals(css), [{ kind: 1, line: 4, text: "#123456" }]);
  assert.deepEqual(refusals("a{color:var(--color-text)}\r\n/* it's */\r\nb{color:#fff}\r\n"), [{ kind: 1, line: 3, text: "#fff" }]);
});

test("reader: the token file's selector may break across lines (CRLF)", () => {
  const { root } = parseCss(":root,\r\n::backdrop {\r\n  --a: 1px;\r\n}\r\n");
  assert.equal(root.children[0].prelude.replace(/\s+/g, ""), ":root,::backdrop");
});

test("reader: import order is read from real statements only", () => {
  const ok = [{ rel: "a.jsx", source: "import \"./theme/tokens.css\";\nimport \"./styles.css\";\n" }];
  assert.deepEqual(importOrderProblems(ok), []);
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "// import \"./theme/tokens.css\"\nimport \"./styles.css\";\n" }]).length, 1);
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "/* import \"./theme/tokens.css\";\n*/\nimport \"./styles.css\";\n" }]).length, 1);
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "import \"../src/styles.css\";\nimport \"../src/theme/tokens.css\";\n" }]).length, 1);
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "import \"../src/styles.css\";\n" }]).length, 1);
  assert.deepEqual(importOrderProblems([{ rel: "b.jsx", source: "import \"./other.css\";\n" }]), []);
  // an import line inside a template literal is text, not a statement
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "const s = `\nimport \"./theme/tokens.css\";\n`;\nimport \"./styles.css\";\n" }]).length, 1);
  // the same for a string continued over a line break
  assert.equal(importOrderProblems([{ rel: "a.jsx", source: "const s = 'a\\\nimport \"./theme/tokens.css\";';\nimport \"./styles.css\";\n" }]).length, 1);
  // positive control: real statements after a template literal are still found
  assert.deepEqual(importOrderProblems([{ rel: "a.jsx", source: "const s = `\nsome text\n`;\nimport \"./theme/tokens.css\";\nimport \"./styles.css\";\n" }]), []);
});

test("the named and system colour lists are complete", () => {
  assert.equal(NAMED_COLOURS.length, 148);
  assert.equal(new Set(NAMED_COLOURS).size, 148);
});
