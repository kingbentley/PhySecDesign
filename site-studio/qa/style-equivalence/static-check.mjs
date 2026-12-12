#!/usr/bin/env node
// The static equivalence check of story 1.20 (D-10): are two production builds' stylesheets the
// same, rule by rule, once every var() is resolved and every colour is written one way?
//
//   node qa/style-equivalence/static-check.mjs --before <dir> --after <dir> [--json <file>]
//
// Each <dir> is a build's `dist/client/assets` folder. See README.md for how to make the "before"
// build of the base commit. Node's own modules only. Exit code 0 means zero differences and zero
// errors.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";

// ---------------------------------------------------------------------------------------------
// Arguments

function parseArguments(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--before" || arg === "--after" || arg === "--json") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value`);
      options[arg.slice(2)] = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!options.before || !options.after) throw new Error("Usage: static-check.mjs --before <dir> --after <dir> [--json <file>]");
  return options;
}

// ---------------------------------------------------------------------------------------------
// Reading a stylesheet (step 2): one pass; comments are dropped, strings and url() are kept whole

const DECLARATION_AT_RULES = /^@(?:font-face|page|property|counter-style|font-palette-values|view-transition|position-try)\b/i;

function parseStylesheet(text, errors, where) {
  const statements = []; // @import, @charset: { text, rulesBefore }
  const rules = []; // { path: [...], selector, decls: [{ prop, value }] }
  const stack = []; // open blocks: { kind: "container" | "rule", prelude }
  let buf = "";
  let ruleCount = 0;

  const atPath = () => stack.filter((b) => b.kind === "container").map((b) => b.prelude);
  const current = () => stack[stack.length - 1];

  const flush = (terminator) => {
    const piece = buf.trim();
    buf = "";
    if (!piece) return;
    const top = current();
    if (!top || top.kind === "container") {
      if (piece.startsWith("@")) statements.push({ text: piece, rulesBefore: ruleCount, path: atPath() });
      else errors.push(`${where}: text that is neither a rule nor an at-statement: ${piece.slice(0, 80)}`);
      return;
    }
    const colon = piece.indexOf(":");
    if (colon < 0) {
      errors.push(`${where}: a declaration without a colon: ${piece.slice(0, 80)}`);
      return;
    }
    top.decls.push({ prop: piece.slice(0, colon).trim(), value: piece.slice(colon + 1).trim() });
  };

  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
      buf += " ";
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      buf += text.slice(i, j + 1);
      i = j + 1;
    } else if ((c === "u" || c === "U") && /^url\(/i.test(text.slice(i, i + 4)) && !/[\w-]/.test(text[i - 1] ?? " ")) {
      let j = i + 4;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      if (text[j] === '"' || text[j] === "'") {
        const quote = text[j];
        j += 1;
        while (j < text.length && text[j] !== quote) j += text[j] === "\\" ? 2 : 1;
        j += 1;
      }
      while (j < text.length && text[j] !== ")") j += 1;
      buf += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "{") {
      const prelude = buf.trim();
      buf = "";
      const parent = current();
      if (parent && parent.kind === "rule") {
        // A nested rule (CSS nesting): the parent's own declarations so far are kept, the child is a rule of its own.
        stack.push({ kind: "rule", prelude, decls: [], path: [...atPath(), `rule:${normaliseSelector(parent.prelude)}`], opened: true });
      } else if (prelude.startsWith("@") && !DECLARATION_AT_RULES.test(prelude)) {
        stack.push({ kind: "container", prelude: normaliseSpaces(prelude) });
      } else {
        stack.push({ kind: "rule", prelude, decls: [], path: atPath() });
      }
      i += 1;
    } else if (c === "}") {
      flush("}");
      const closed = stack.pop();
      if (!closed) errors.push(`${where}: a closing brace with no open block`);
      else if (closed.kind === "rule") {
        rules.push({ path: closed.path, selector: closed.prelude, decls: closed.decls });
        ruleCount += 1;
      }
      i += 1;
    } else if (c === ";") {
      flush(";");
      i += 1;
    } else {
      buf += c;
      i += 1;
    }
  }
  flush("");
  if (stack.length) errors.push(`${where}: ${stack.length} block(s) left open at the end of the file`);
  return { statements, rules };
}

// ---------------------------------------------------------------------------------------------
// Colours and values (step 5)

const NAMED = Object.fromEntries(
  (
    "aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 " +
    "blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 " +
    "chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b " +
    "darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b " +
    "darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f " +
    "darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 " +
    "deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 " +
    "fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f " +
    "grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa " +
    "lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff " +
    "lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a " +
    "lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 " +
    "lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd " +
    "mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a " +
    "mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 " +
    "navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 " +
    "palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f " +
    "pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 " +
    "saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb " +
    "slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 " +
    "thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 " +
    "yellowgreen 9acd32"
  )
    .split(" ")
    .reduce((pairs, word, index, all) => (index % 2 === 0 ? [...pairs, [word, all[index + 1]]] : pairs), []),
);

// Properties whose values are names, not colours.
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

const rgbaText = (r, g, b, a255) => `rgba(${r},${g},${b},${a255})`;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function hexToRgba(hex) {
  let h = hex.toLowerCase();
  if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
  const n = (i) => Number.parseInt(h.slice(i, i + 2), 16);
  return rgbaText(n(0), n(2), n(4), h.length === 8 ? n(6) : 255);
}

function hslToRgb(h, s, l) {
  const hue = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l, l, l].map((v) => Math.round(v * 255));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [channel(hue + 1 / 3), channel(hue), channel(hue - 1 / 3)].map((v) => Math.round(v * 255));
}

function parseNumberToken(token, percentOf) {
  const t = token.trim().toLowerCase();
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%$/.test(t)) return (Number.parseFloat(t) / 100) * percentOf;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:deg)?$/.test(t)) return Number.parseFloat(t);
  return Number.NaN;
}

function functionToRgba(name, args) {
  const parts = args.split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4) return null;
  const alpha = parts.length === 4 ? clamp(parseNumberToken(parts[3], 1), 0, 1) : 1;
  if (Number.isNaN(alpha)) return null;
  const a255 = Math.round(alpha * 255);
  if (name === "rgb" || name === "rgba") {
    const rgb = parts.slice(0, 3).map((p) => parseNumberToken(p, 255));
    if (rgb.some(Number.isNaN)) return null;
    return rgbaText(...rgb.map((v) => clamp(Math.round(v), 0, 255)), a255);
  }
  const h = parseNumberToken(parts[0], 360);
  const s = parseNumberToken(parts[1], 1);
  const l = parseNumberToken(parts[2], 1);
  if ([h, s, l].some(Number.isNaN) || !parts[1].endsWith("%") || !parts[2].endsWith("%")) return null;
  const [r, g, b] = hslToRgb(h, clamp(s, 0, 1), clamp(l, 0, 1));
  return rgbaText(r, g, b, a255);
}

function matchingParen(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i += 1;
      while (i < text.length && text[i] !== c) i += text[i] === "\\" ? 2 : 1;
    } else if (c === "(") depth += 1;
    else if (c === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// Splits a value into opaque pieces (strings, url(...)) and plain text.
function splitOpaque(value) {
  const pieces = [];
  let plain = "";
  for (let i = 0; i < value.length; ) {
    const c = value[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < value.length && value[j] !== c) j += value[j] === "\\" ? 2 : 1;
      if (plain) pieces.push({ plain });
      plain = "";
      pieces.push({ opaque: value.slice(i, j + 1) });
      i = j + 1;
    } else if ((c === "u" || c === "U") && /^url\(/i.test(value.slice(i, i + 4)) && !/[\w-]/.test(value[i - 1] ?? " ")) {
      const close = matchingParen(value, i + 3);
      const stop = close < 0 ? value.length : close + 1;
      if (plain) pieces.push({ plain });
      plain = "";
      pieces.push({ opaque: value.slice(i, stop) });
      i = stop;
    } else {
      plain += c;
      i += 1;
    }
  }
  if (plain) pieces.push({ plain });
  return pieces;
}

function normaliseNumbers(text) {
  return text.replace(/(?<![\w.#-])(-?)(\d+\.\d*|\.\d+|\d+)(?=[a-zA-Z%]|[^\w.]|$)/g, (all, sign, digits) => {
    let [whole, fraction = ""] = digits.split(".");
    whole = whole.replace(/^0+/, "");
    fraction = fraction.replace(/0+$/, "");
    const body = `${whole}${fraction ? `.${fraction}` : ""}`;
    if (body === "") return "0";
    return `${sign}${body}`;
  });
}

function normalisePlain(text, nameValued) {
  let out = text;
  // colour functions that can be written as rgba(), then hex, then names
  let rebuilt = "";
  for (let i = 0; i < out.length; ) {
    const m = /(?<![\w-])(rgba?|hsla?)\(/i.exec(out.slice(i));
    if (!m) {
      rebuilt += out.slice(i);
      break;
    }
    const start = i + m.index;
    const open = start + m[0].length - 1;
    const close = matchingParen(out, open);
    if (close < 0) {
      rebuilt += out.slice(i);
      break;
    }
    const converted = functionToRgba(m[1].toLowerCase(), out.slice(open + 1, close));
    rebuilt += out.slice(i, start) + (converted ?? out.slice(start, close + 1));
    i = close + 1;
  }
  out = rebuilt;
  out = out.replace(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\w-])/gi, (hex) => hexToRgba(hex.slice(1)));
  if (!nameValued) {
    out = out.replace(/(?<![\w-])([a-z]+)(?![\w-(])/gi, (word) => {
      const hex = NAMED[word.toLowerCase()];
      if (hex) return hexToRgba(hex);
      if (word.toLowerCase() === "transparent") return rgbaText(0, 0, 0, 0);
      if (word.toLowerCase() === "currentcolor") return "currentcolor";
      return word;
    });
  }
  return normaliseNumbers(out);
}

function normaliseSpaces(text) {
  return text.replace(/\s+/g, " ").trim();
}

function normaliseValue(value, prop) {
  const nameValued = NAME_VALUED.has(prop.toLowerCase());
  const opaque = [];
  const joined = splitOpaque(value)
    .map((piece) => {
      if (!("opaque" in piece)) return normalisePlain(piece.plain, nameValued);
      opaque.push(piece.opaque);
      return "\u0000";
    })
    .join("");
  // spaces: single, none around , ( ) and before !important; strings and url() are put back untouched
  let index = 0;
  const spaced = normaliseSpaces(joined)
    .replace(/\s*([,()])\s*/g, "$1")
    .replace(/\s*!\s*important/gi, " !important");
  return spaced.replace(/\u0000/g, () => opaque[index++] ?? "");
}

// Whitespace and the separators > + ~ , are normalised outside quoted strings only; each quoted
// string stays byte for byte as written.
function normaliseSelector(selector) {
  const strings = [];
  const joined = splitOpaque(selector)
    .map((piece) => {
      if (!("opaque" in piece)) return piece.plain;
      strings.push(piece.opaque);
      return "\u0000";
    })
    .join("");
  let index = 0;
  return normaliseSpaces(joined)
    .replace(/\s*([>+~,])\s*/g, "$1")
    .replace(/\u0000/g, () => strings[index++] ?? "");
}

// Splits at top-level commas, outside brackets, parentheses and strings.
function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"' || c === "'") {
      i += 1;
      while (i < text.length && text[i] !== c) i += text[i] === "\\" ? 2 : 1;
    } else if (c === "(" || c === "[") depth += 1;
    else if (c === ")" || c === "]") depth -= 1;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

// ---------------------------------------------------------------------------------------------
// One build

function listCss(dir) {
  const found = [];
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const full = path.join(current, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".css")) found.push(full);
    }
  };
  walk(dir);
  return found;
}

const hashed = /^(.*)-[A-Za-z0-9_-]{8}\.css$/;
const nameOf = (file) => {
  const base = path.basename(file);
  const m = hashed.exec(base);
  return m ? `${m[1]}.css` : base;
};

function resolveValue(value, map, errors, where, stack = []) {
  let out = "";
  let i = 0;
  const re = /(?<![\w-])var\(/gi;
  while (i < value.length) {
    re.lastIndex = i;
    const m = re.exec(value);
    // text inside a quoted string is copied as written; var() there is not resolved
    const quote = /["']/.exec(value.slice(i));
    if (quote && (!m || i + quote.index < m.index)) {
      const start = i + quote.index;
      let end = start + 1;
      while (end < value.length && value[end] !== value[start]) end += value[end] === "\\" ? 2 : 1;
      out += value.slice(i, end + 1);
      i = end + 1;
      continue;
    }
    if (!m) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, m.index);
    const open = m.index + m[0].length - 1;
    const close = matchingParen(value, open);
    if (close < 0) {
      errors.push(`${where}: unbalanced var( in ${value.slice(0, 80)}`);
      out += value.slice(m.index);
      break;
    }
    const inner = value.slice(open + 1, close);
    const named = /^\s*(--[^\s,)]*)\s*(?:,([\s\S]*))?$/.exec(inner);
    if (!named) {
      errors.push(`${where}: unreadable var(${inner.slice(0, 60)})`);
    } else {
      const name = named[1];
      if (map.has(name)) {
        if (stack.includes(name)) errors.push(`${where}: a cycle through ${[...stack, name].join(" -> ")}`);
        else out += resolveValue(map.get(name).value, map, errors, where, [...stack, name]);
      } else if (named[2] !== undefined) {
        out += resolveValue(named[2].trim(), map, errors, where, stack);
      } else {
        errors.push(`${where}: var(${name}) is not defined and has no fallback`);
      }
    }
    i = close + 1;
  }
  return out;
}

function readBuild(dir, label, errors) {
  const files = new Map(); // name -> { file, text, parsed }
  for (const file of listCss(dir)) {
    const name = nameOf(file);
    if (files.has(name)) {
      errors.push(`${label}: two stylesheets are named ${name}: ${path.basename(files.get(name).file)} and ${path.basename(file)}`);
      continue;
    }
    const text = readFileSync(file, "utf8");
    files.set(name, { file, name, text, parsed: parseStylesheet(text, errors, `${label} ${path.basename(file)}`) });
  }
  // custom properties of the whole build (step 3)
  const map = new Map();
  for (const { name, parsed } of files.values()) {
    for (const rule of parsed.rules) {
      for (const decl of rule.decls) {
        if (!decl.prop.startsWith("--")) continue;
        const normal = normaliseValue(decl.value, decl.prop);
        const where = `${name}: ${rule.selector.trim().slice(0, 40)}`;
        const previous = map.get(decl.prop);
        if (previous && previous.normal !== normal) {
          errors.push(`${label}: ${decl.prop} is declared twice with different values: ${previous.where} (${previous.normal}) and ${where} (${normal})`);
        } else if (!previous) {
          map.set(decl.prop, { value: decl.value, normal, where });
        }
      }
    }
  }
  // entries (steps 4 to 6)
  const entries = new Map(); // name -> [string]
  for (const { name, parsed } of files.values()) {
    const list = [];
    const where = `${label} ${name}`;
    for (const statement of parsed.statements) {
      list.push(`${name} | ${statement.path.join(" > ")} | @statement | ${normaliseSpaces(statement.text)}`);
      if (statement.path.length === 0 && statement.rulesBefore > 0 && /^@(?:import|charset)\b/i.test(statement.text)) errors.push(`${where}: "${statement.text.slice(0, 60)}" comes after a rule`);
    }
    for (const rule of parsed.rules) {
      const decls = rule.decls.filter((d) => !d.prop.startsWith("--"));
      if (decls.length === 0) continue;
      const pathText = rule.path.join(" > ");
      for (const selectorPart of splitTopLevel(rule.selector)) {
        const selector = normaliseSelector(selectorPart);
        for (const decl of decls) {
          const resolved = resolveValue(decl.value, map, errors, `${where} ${selector} { ${decl.prop} }`);
          list.push(`${name} | ${pathText} | ${selector} | ${decl.prop.toLowerCase()} | ${normaliseValue(resolved, decl.prop)}`);
        }
      }
    }
    entries.set(name, list);
  }
  return { files, map, entries };
}

// ---------------------------------------------------------------------------------------------
// Comparing (step 6)

function diffSequences(a, b) {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const removed = [];
  const added = [];
  if (midA.length * midB.length <= 25_000_000) {
    const rows = midA.length + 1;
    const cols = midB.length + 1;
    const table = Array.from({ length: rows }, () => new Uint32Array(cols));
    for (let i = midA.length - 1; i >= 0; i -= 1) {
      for (let j = midB.length - 1; j >= 0; j -= 1) {
        table[i][j] = midA[i] === midB[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < midA.length || j < midB.length) {
      if (i < midA.length && j < midB.length && midA[i] === midB[j]) {
        i += 1;
        j += 1;
      } else if (j >= midB.length || (i < midA.length && table[i + 1][j] >= table[i][j + 1])) {
        removed.push({ at: start + i, entry: midA[i] });
        i += 1;
      } else {
        added.push({ at: start + j, entry: midB[j] });
        j += 1;
      }
    }
  } else {
    midA.forEach((entry, i) => removed.push({ at: start + i, entry }));
    midB.forEach((entry, j) => added.push({ at: start + j, entry }));
  }
  return { removed, added };
}

// ---------------------------------------------------------------------------------------------
// Sizes (criterion 14)

function sizesOf(build) {
  const rows = [];
  for (const { name, text } of build.files.values()) {
    const bytes = Buffer.from(text, "utf8");
    rows.push({ name, raw: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length, brotli: brotliCompressSync(bytes).length });
  }
  const total = rows.reduce((sum, row) => ({ raw: sum.raw + row.raw, gzip: sum.gzip + row.gzip, brotli: sum.brotli + row.brotli }), { raw: 0, gzip: 0, brotli: 0 });
  return { rows, total };
}

// ---------------------------------------------------------------------------------------------
// Main

const PROTOTYPE_VARIABLES = ["--teal", "--deep", "--mint", "--line", "--muted"];

function main() {
  const options = parseArguments(process.argv.slice(2));
  const errors = [];
  const before = readBuild(options.before, "before", errors);
  const after = readBuild(options.after, "after", errors);

  const differences = [];
  const beforeNames = [...before.files.keys()].sort();
  const afterNames = [...after.files.keys()].sort();
  for (const name of beforeNames) if (!after.files.has(name)) errors.push(`${name} is in the before build only`);
  for (const name of afterNames) if (!before.files.has(name)) errors.push(`${name} is in the after build only`);

  let compared = 0;
  const paired = beforeNames.filter((name) => after.files.has(name));
  for (const name of paired) {
    const a = before.entries.get(name);
    const b = after.entries.get(name);
    compared += Math.max(a.length, b.length);
    const { removed, added } = diffSequences(a, b);
    for (const item of removed) differences.push({ file: name, kind: "only in before", position: item.at, entry: item.entry });
    for (const item of added) differences.push({ file: name, kind: "only in after", position: item.at, entry: item.entry });
  }

  // step 7: the five prototype variables
  const variables = PROTOTYPE_VARIABLES.map((variable) => {
    const resolve = (build, label) => {
      if (!build.map.has(variable)) {
        errors.push(`${label}: ${variable} is not defined`);
        return null;
      }
      return normaliseValue(resolveValue(build.map.get(variable).value, build.map, errors, `${label} ${variable}`), variable);
    };
    const was = resolve(before, "before");
    const now = resolve(after, "after");
    return { variable, before: was, after: now, equal: was !== null && was === now };
  });
  for (const v of variables) {
    if (!v.equal) differences.push({ file: "(variables)", kind: "variable differs", position: 0, entry: `${v.variable}: before ${v.before}, after ${v.after}` });
  }

  const sizesBefore = sizesOf(before);
  const sizesAfter = sizesOf(after);

  const summary = {
    files: paired.length,
    entriesCompared: compared,
    differences: differences.length,
    errors: errors.length,
    variablesEqual: variables.filter((v) => v.equal).length,
    variablesChecked: variables.length,
  };

  for (const e of errors) console.log(`ERROR  ${e}`);
  for (const d of differences) console.log(`DIFF   ${d.file} #${d.position} ${d.kind}: ${d.entry}`);
  console.log("");
  console.log("Prototype variables (resolved):");
  for (const v of variables) console.log(`  ${v.variable}: before ${v.before}, after ${v.after}${v.equal ? "" : "  <-- DIFFERENT"}`);
  console.log("");
  console.log("CSS sizes in bytes (raw, gzip level 9, brotli default quality):");
  const sizeLine = (row) => `${row.name.padEnd(36)} ${String(row.raw).padStart(9)} ${String(row.gzip).padStart(9)} ${String(row.brotli).padStart(9)}`;
  for (const [label, sizes] of [["before", sizesBefore], ["after", sizesAfter]]) {
    console.log(`  ${label}:`);
    for (const row of sizes.rows) console.log(`    ${sizeLine(row)}`);
    console.log(`    ${sizeLine({ name: "TOTAL", ...sizes.total })}`);
  }
  console.log("");
  console.log(
    `SUMMARY files ${summary.files}, entries compared ${summary.entriesCompared}, differences ${summary.differences}, errors ${summary.errors}, ` +
      `prototype variables equal ${summary.variablesEqual} of ${summary.variablesChecked}`,
  );

  if (options.json) {
    writeFileSync(options.json, `${JSON.stringify({ summary, differences, errors, variables, sizes: { before: sizesBefore, after: sizesAfter } }, null, 2)}\n`);
  }
  process.exitCode = differences.length === 0 && errors.length === 0 ? 0 : 1;
}

main();
