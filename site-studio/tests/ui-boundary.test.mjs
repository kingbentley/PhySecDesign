// Standing rule 17 and architecture K26 (story 1.21, D-14): the shared parts in src/ui/ carry generic
// mechanics only, never business rules and never page data. This test parses every .js and .jsx file
// under src/ui/ with @babel/parser and fails, naming file and line, on:
//   - an import, a re-export (`export ... from`), a dynamic import() or a require of anything other than
//     react, react-dom, a ./ file inside src/ui/, ../modalLayer.js or ../BrandMark.jsx;
//   - any reference (identifier, member such as window.fetch, window.localStorage or
//     localStorage.getItem, computed member such as window["fetch"], constructor call, assignment) to
//     fetch, XMLHttpRequest, sendBeacon, WebSocket, EventSource, localStorage, sessionStorage, indexedDB,
//     caches, or to document.cookie, also reached through window, globalThis or self
//     (window.document.cookie);
//   - a module-level let or var, or a module-level const initialised with an array, an object, or a new
//     Map, Set, WeakMap or WeakSet (a frozen value and plain strings pass);
//   - a call to use, useState, useReducer, useContext or useSyncExternalStore, unless STATE_HOOKS_ALLOWED
//     names the file: under the local name it was imported or destructured as from react (`import {
//     useState as useLocal }`, `const { useState: s } = React`), bare (any of them but `use`, which a
//     file may name for its own function), or as a member of React or of react's default or namespace
//     import, written or computed (React.useState, R["useState"]); a member of any other object is not
//     a hook (router.use).
// It fails when src/ui/ is missing or holds no .js or .jsx file. UI_BOUNDARY_ROOT names another
// site-studio root (a scratch copy of src/), so a breakage can be planted without touching the
// repository.
// Not meant to stop a deliberate evasion (review G3, ruled): Reflect.get, a name built from strings, state
// kept in a closure or an IIFE, a var inside a block. This is a lint-level guard; review covers the rest.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// @babel/parser comes with Vite's React plugin; it is not a dependency of its own.
const require = createRequire(import.meta.url);
let parse;
try {
  ({ parse } = require("@babel/parser"));
} catch (error) {
  throw new Error(`tests/ui-boundary.test.mjs needs @babel/parser (installed with @vitejs/plugin-react); it could not be loaded: ${error.message}`);
}

const ROOT = process.env.UI_BOUNDARY_ROOT
  ? path.resolve(process.env.UI_BOUNDARY_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UI_DIR = path.join(ROOT, "src", "ui");

const ALLOWED_IMPORTS = new Set(["react", "react-dom", "../modalLayer.js", "../BrandMark.jsx"]);
const BANNED_NAMES = new Set(["fetch", "XMLHttpRequest", "sendBeacon", "WebSocket", "EventSource", "localStorage", "sessionStorage", "indexedDB", "caches"]);
const STATE_HOOKS = new Set(["use", "useState", "useReducer", "useContext", "useSyncExternalStore"]);
const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"]);
const MUTABLE_CONSTRUCTORS = new Set(["Map", "Set", "WeakMap", "WeakSet"]);
// An entry is { file: "src/ui/Name.jsx", reason: "..." }: it needs a file and a reason.
const STATE_HOOKS_ALLOWED = [];

function importAllowed(specifier) {
  if (typeof specifier !== "string") return false;
  if (ALLOWED_IMPORTS.has(specifier)) return true;
  if (!specifier.startsWith("./")) return false;
  const normal = path.posix.normalize(specifier);
  return !normal.startsWith("../") && normal !== "..";
}

// Every child node of a Babel node, in no particular order.
function* children(node) {
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "start" || key === "end" || key === "extra" || key === "leadingComments" || key === "trailingComments" || key === "innerComments") continue;
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === "string") yield item;
    } else if (value && typeof value.type === "string") {
      yield value;
    }
  }
}

function* walk(node) {
  yield node;
  for (const child of children(node)) yield* walk(child);
}

// A member's property name when the source names it: written (a.b), or computed from a string or a
// template with no expression (a["b"], a[`b`]); otherwise null.
function propertyName(member) {
  const p = member.property;
  if (!member.computed) return p.type === "Identifier" ? p.name : null;
  if (p.type === "StringLiteral") return p.value;
  if (p.type === "TemplateLiteral" && p.expressions.length === 0) return p.quasis[0].value.cooked;
  return null;
}

// `document`, or `document` reached through a global object (window.document, globalThis["document"]).
function isDocument(node) {
  if (node.type === "Identifier") return node.name === "document";
  return node.type === "MemberExpression" && node.object.type === "Identifier" && GLOBAL_OBJECTS.has(node.object.name) && propertyName(node) === "document";
}

// The problems of one source text, as "file:line: what" lines.
export function boundaryProblems(rel, source) {
  const problems = [];
  const at = (node, what) => problems.push(`${rel}:${node.loc?.start.line ?? "?"}: ${what}`);
  let ast;
  try {
    ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  } catch (error) {
    return [`${rel}: cannot be parsed: ${error.message}`];
  }
  const hooksAllowed = STATE_HOOKS_ALLOWED.some((entry) => entry.file === rel && entry.reason);
  // The local names react's state hooks were imported under (named, aliased), so a call is read by what
  // it is, not by how it is spelt here.
  const hookLocals = new Map();
  const reactLocals = new Set(["React"]); // react's default or namespace import, and the usual global name
  for (const statement of ast.program.body) {
    if (statement.type !== "ImportDeclaration" || statement.source.value !== "react") continue;
    for (const spec of statement.specifiers) {
      const imported = spec.type === "ImportSpecifier" ? (spec.imported.name ?? spec.imported.value) : null;
      if (imported && STATE_HOOKS.has(imported)) hookLocals.set(spec.local.name, imported);
      if (spec.type === "ImportDefaultSpecifier" || spec.type === "ImportNamespaceSpecifier") reactLocals.add(spec.local.name);
    }
  }
  // `const { useState } = React` and `const { useState: s } = R`, at any depth
  for (const node of walk(ast.program)) {
    if (node.type !== "VariableDeclarator" || node.id.type !== "ObjectPattern" || node.init?.type !== "Identifier" || !reactLocals.has(node.init.name)) continue;
    for (const prop of node.id.properties) {
      if (prop.type !== "ObjectProperty" || prop.value.type !== "Identifier") continue;
      const key = prop.computed ? (prop.key.type === "StringLiteral" ? prop.key.value : null) : (prop.key.name ?? prop.key.value);
      if (key && STATE_HOOKS.has(key)) hookLocals.set(prop.value.name, key);
    }
  }
  const checkSpecifier = (node, specifierNode) => {
    const value = specifierNode && (specifierNode.type === "StringLiteral" || (specifierNode.type === "TemplateLiteral" && specifierNode.expressions.length === 0))
      ? (specifierNode.type === "StringLiteral" ? specifierNode.value : specifierNode.quasis[0].value.cooked)
      : null;
    if (!importAllowed(value)) at(node, `imports ${value === null ? "a computed specifier" : `"${value}"`}, which src/ui/ may not import`);
  };
  for (const node of walk(ast.program)) {
    switch (node.type) {
      case "ImportDeclaration":
        checkSpecifier(node, node.source);
        break;
      case "ExportNamedDeclaration":
      case "ExportAllDeclaration":
        if (node.source) checkSpecifier(node, node.source);
        break;
      case "CallExpression": {
        const callee = node.callee;
        if (callee.type === "Import") checkSpecifier(node, node.arguments[0]);
        else if (callee.type === "Identifier" && callee.name === "require") checkSpecifier(node, node.arguments[0]);
        let named = null;
        let hook = null;
        if (callee.type === "Identifier") {
          named = callee.name;
          hook = hookLocals.has(named) ? hookLocals.get(named) : named === "use" ? null : named;
        } else if (callee.type === "MemberExpression" && callee.object.type === "Identifier" && reactLocals.has(callee.object.name)) {
          named = propertyName(callee);
          hook = named;
        }
        if (hook && STATE_HOOKS.has(hook) && !hooksAllowed) at(node, `calls ${hook}${hook !== named ? ` (imported as ${named})` : ""}: a shared part holds no state of its own (STATE_HOOKS_ALLOWED needs the file and a reason)`);
        break;
      }
      case "Identifier":
        if (BANNED_NAMES.has(node.name)) at(node, `refers to ${node.name}: a shared part makes no network or storage call`);
        break;
      case "MemberExpression":
        if (node.computed && BANNED_NAMES.has(propertyName(node))) at(node, `refers to ${propertyName(node)}: a shared part makes no network or storage call`);
        if (isDocument(node.object) && propertyName(node) === "cookie") at(node, "refers to document.cookie: a shared part makes no storage call");
        break;
      default:
        break;
    }
  }
  for (const statement of ast.program.body) {
    const declaration = (statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration") ? statement.declaration : statement;
    if (!declaration || declaration.type !== "VariableDeclaration") continue;
    if (declaration.kind !== "const") {
      at(declaration, `a module-level ${declaration.kind}: a shared part holds no mutable module state`);
      continue;
    }
    for (const d of declaration.declarations) {
      const init = d.init;
      if (!init) continue;
      if (init.type === "ArrayExpression" || init.type === "ObjectExpression") at(d, "a module-level const holding an array or object literal: freeze it or keep it inside the component");
      else if (init.type === "NewExpression" && init.callee.type === "Identifier" && MUTABLE_CONSTRUCTORS.has(init.callee.name)) at(d, `a module-level const holding new ${init.callee.name}: a shared part holds no module-level cache`);
    }
  }
  return problems;
}

function uiFiles() {
  const found = [];
  const walkDir = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walkDir(full);
      else if (/\.jsx?$/.test(name)) found.push(full);
    }
  };
  walkDir(UI_DIR);
  return found;
}

test("src/ui/ imports only what a shared part may, makes no network or storage call, holds no state", () => {
  let exists = true;
  try {
    exists = statSync(UI_DIR).isDirectory();
  } catch {
    exists = false;
  }
  assert.ok(exists, `${UI_DIR} does not exist: the shared parts are missing, so the boundary check would prove nothing`);
  const files = uiFiles();
  assert.ok(files.length > 0, `${UI_DIR} holds no .js or .jsx file: the boundary check would prove nothing`);
  const problems = [];
  for (const full of files) {
    const rel = path.relative(ROOT, full).split(path.sep).join("/");
    problems.push(...boundaryProblems(rel, readFileSync(full, "utf8")));
  }
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

test("every state-hook exception names a file and a reason", () => {
  for (const entry of STATE_HOOKS_ALLOWED) {
    assert.ok(entry.file && entry.reason, "an entry needs a file and a reason");
  }
});

test("reader: each kind of break is found, and the allowed shapes pass", () => {
  const found = (code) => boundaryProblems("src/ui/X.jsx", code);
  for (const code of [
    'import x from "../twoStepRequired.js";',
    'export { x } from "../projectStorage.js";',
    'export * from "../projectStorage.js";',
    'const m = await import("../x.js");',
    'const m = require("../x.js");',
    'import x from "react-dom/client";',
    'import x from "./../x.js";',
    'import x from "../modalLayer.jsx";',
    "const s = new WebSocket(u);",
    "const s = new EventSource(u);",
    "localStorage.getItem(k);",
    "sessionStorage.setItem(k, v);",
    "window.fetch(u);",
    "fetch(u);",
    "navigator.sendBeacon(u);",
    "indexedDB.open(n);",
    "caches.open(n);",
    "const x = new XMLHttpRequest();",
    "window.localStorage = null;",
    "const c = document.cookie;",
    "document.cookie = 'a=b';",
    'window["fetch"](u);',
    "let x = 1;",
    "var x = 1;",
    "export let x = 1;",
    "const cache = new Map();",
    "const cache = new WeakSet();",
    "const list = [];",
    "const table = {};",
    "const s = React.useState(0);",
    "const s = useState(0);",
    "const s = useReducer(r, 0);",
    "const s = useContext(C);",
    "const s = useSyncExternalStore(a, b);",
  ]) {
    assert.ok(found(code).length >= 1, code);
  }
  // review G3: each new case, with the rule that must fire
  for (const [code, rule] of [
    ['import { useState as useLocal } from "react";\nconst s = useLocal(0);', /calls useState \(imported as useLocal\)/],
    ['import { useReducer as r } from "react";\nexport function X() { return r(f, 0); }', /calls useReducer \(imported as r\)/],
    ['import * as R from "react";\nconst s = R.useState(0);', /calls useState:/],
    ['import R from "react";\nconst s = R["useState"](0);', /calls useState:/],
    ["const s = React[`useContext`](C);", /calls useContext:/],
    ['import { use } from "react";\nconst v = use(C);', /calls use:/],
    ['import { use as read } from "react";\nconst v = read(p);', /calls use \(imported as read\)/],
    ["const v = React.use(p);", /calls use:/],
    ["const { useState } = React;\nexport function X() { return useState(0); }", /calls useState:/],
    ['import * as R from "react";\nexport function X() { const { useReducer: r } = R; return r(f, 0); }', /calls useReducer \(imported as r\)/],
    ["const c = window.document.cookie;", /refers to document\.cookie/],
    ["globalThis.document.cookie = 'a=b';", /refers to document\.cookie/],
    ['const c = self["document"]["cookie"];', /refers to document\.cookie/],
    ["const c = document[`cookie`];", /refers to document\.cookie/],
    ['globalThis["sessionStorage"].clear();', /refers to sessionStorage/],
    ["window[`indexedDB`].open(n);", /refers to indexedDB/],
  ]) {
    const lines = found(code);
    assert.equal(lines.length, 1, code);
    assert.match(lines[0], rule, code);
  }
  assert.equal(found("export function X() { const [a] = useState(0); return a; }").length, 1);
  for (const code of [
    'import React, { useEffect, useRef } from "react";\nimport { createPortal } from "react-dom";\nimport { openLayer } from "../modalLayer.js";\nimport { BrandMark } from "../BrandMark.jsx";\nimport { Other } from "./Other.jsx";',
    "const NAME = 'a';\nconst FROZEN = Object.freeze({ a: 1 });\nconst N = 4;\nexport function X() { let y = 1; const z = []; return <div ref={(el) => { y = el; }}>{z}</div>; }",
    'import { useEffect as useAfter, useRef } from "react";\nexport function X() { const r = useRef(null); useAfter(() => {}, []); return r; }',
    "const t = document.title;\nconst c = cookieJar.cookie;\nconst w = window.document.body;",
    "export function X(router, mw) { router.use(mw); return store.useState(); }",
    "const use = (x) => x;\nexport function X() { return use(1); }",
  ]) {
    assert.deepEqual(found(code), [], code);
  }
  assert.match(found("let x;")[0], /^src\/ui\/X\.jsx:1: /);
  assert.match(found('import { useState as useLocal } from "react";\nconst s = useLocal(0);')[0], /calls useState \(imported as useLocal\)/);
});
