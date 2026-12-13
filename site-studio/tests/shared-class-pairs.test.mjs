// Standing rule 17 and architecture K26 (story 1.21): an element that carries a screen class of an Epic 1
// screen carries the shared classes that class must be paired with (class-map.md sections 2, 3 and 6).
// After specs 6 and 8 the screen rules no longer hold the look, so a dropped shared class would fail no
// other CI check; this test reads the JSX and fails, naming file, screen class and the missing shared
// class.
//
// What it reads (and why): every .js and .jsx file in src/admin, src/account, src/projects and src/ui,
// plus src/AccountMenu.jsx and src/main.jsx. Those are the Epic 1 screens, their shared parts and the
// session-ended dialog and reset notice that main.jsx draws. The prototype's own files (App.jsx and the
// other .jsx and .js files at the root of src/) are not read: they use none of these classes and rule 17
// leaves them to the stories that rebuild them.
//
// How it judges. Each `className` attribute (and the `*ClassName` props of the shared components) is
// read as the source gives it: a string, a template literal, or a conditional or logical expression of
// strings is expanded into its branches, and every branch is judged by itself. A branch that names a
// screen class of the table must name every shared class the table gives it. A shared component of
// src/ui/ adds its own ui- classes to the class a page passes in (`<Field className="signin-field">`
// draws `ui-field signin-field`); FORWARDED lists what each prop adds, and a test checks that the
// component's source really adds it. A part of a class string that is built at run time (a variable, a
// call) is "open": it cannot be judged, so each such place must be listed in OPEN_PLACES with its reason,
// and the test fails if a listed place no longer exists.
//
// Beyond the table, four narrow rules read the element's place in the JSX (its ancestors in the same
// file), each with self-checks:
//   - `ui-button-busy-dim`: every `users-button` under an `activity-more`, `settings-actions` or
//     `settings-status-area` element, and every `users-button` in ProjectMembers.jsx (all render inside
//     `.project-members`, D-4), carries it; none in UserDetail.jsx (X6) and no button under
//     `activity-export` (X10) does;
//   - notices: a <p> directly under `activity-status`, `project-members-status`, `projects-admin-status`
//     or `settings-status` carries `ui-notice`, and the Line component's <p> in CreateProjectForm.jsx is
//     exactly `ui-alert` or `ui-notice`;
//   - focus: every intrinsic element with a `tabIndex` carries `ui-focus-target`, `ui-focus-ring`,
//     `ui-button` or `ui-field-control`, and every intrinsic <a href> carries `ui-focus-ring` or
//     `ui-button`, apart from D-8 (a)'s two listed elements (FOCUS_EXCEPTIONS, class-map.md section 6);
//   - a class expression with more than 64 branches fails; it is never cut short.
//
// Still left out, because neither a screen class nor the element's own place decides them:
//   - anything a component renders into a container that belongs to another component or file (a button
//     drawn by a function and placed in `settings-actions` elsewhere, say), and `ui-focus-*` on elements
//     with no tabIndex or href (a heading is focused by code);
//   - text fields, selects and the choice kinds (`ui-field-control`, `ui-choice`) on a bare <input> or
//     <select>: the element has no screen class (only the three that have one are in the table);
//   - the project form's container and the `projects-status` line (drawn through Line, judged above);
//   - the Settings Remove key dialog, `.settings-dialog` (D-10, X9): it takes no shared dialog class, so
//     nothing about it is asked here (the browser helper skips it with `except`);
//   - the `users-chip`-style status colours and anything on an element with no screen class;
//   - classes set outside a `className` attribute (a spread, `classList`, a library): none exists in
//     these files today.
// The browser helper (`expectSharedClasses`) covers the bare controls in desktop Chromium.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// @babel/parser comes with Vite's React plugin; it is not a dependency of its own.
const require = createRequire(import.meta.url);
let parse;
try {
  ({ parse } = require("@babel/parser"));
} catch (error) {
  throw new Error(`tests/shared-class-pairs.test.mjs needs @babel/parser (installed with @vitejs/plugin-react); it could not be loaded: ${error.message}`);
}

const SITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(SITE_ROOT, "src");
const READ_DIRS = ["admin", "account", "projects", "ui"];
const READ_FILES = ["AccountMenu.jsx", "main.jsx"];

const OPEN = "\u0000"; // stands for a part of a class string that is built at run time

// ---------------------------------------------------------------------------------------------
// The table: screen class -> the shared classes that must accompany it (class-map.md sections 2, 3, 6)

const BUTTON = ["ui-button"];
const PRIMARY = [...BUTTON, "ui-button-primary"];
const SECONDARY = [...BUTTON, "ui-button-secondary"];
const QUIET = [...BUTTON, "ui-button-quiet"];
const FILL = "ui-button-busy-fill";
const COMPACT = "ui-button-compact";

export const REQUIRED = {
  // buttons: variant (and the form buttons' busy-fill, the compact buttons' radius)
  "signin-button": [...PRIMARY, FILL],
  "signin-link-button": [...BUTTON, "ui-button-link"],
  "setup-button": [...PRIMARY, FILL],
  "two-step-button": [...PRIMARY, FILL],
  "two-step-secondary": SECONDARY,
  "my-account-close": QUIET,
  "invite-close": QUIET,
  "invite-button": [...PRIMARY, FILL],
  "invite-secondary": SECONDARY,
  "invitation-button": [...PRIMARY, FILL],
  "invitation-retry": [...BUTTON, "ui-button-danger-outline"],
  // `users-button` and `projects-button` are the primary variant, or the secondary one when the same
  // class string also names `secondary` (see requiredFor)
  "users-button": null,
  "projects-button": null,
  "users-links-cancel": [...BUTTON, "ui-button-busy-dim"], // always inside the Unused links table
  "project-page-button": SECONDARY,
  "reset-notice-dismiss": [...SECONDARY, COMPACT],
  "pending-notice-review": [...PRIMARY, COMPACT],
  "pending-notice-discard": [...SECONDARY, COMPACT],
  "signout-warning-confirm": [...BUTTON, "ui-button-danger", COMPACT],
  "signout-warning-cancel": [...QUIET, COMPACT],
  "account-trigger": BUTTON,
  "account-item": BUTTON,
  "account-signout": BUTTON,
  // fields: wrapper, control (the three controls that carry a screen class), hint, error
  "signin-field": ["ui-field"],
  "setup-field": ["ui-field"],
  "two-step-field": ["ui-field"],
  "invite-field": ["ui-field"],
  "invitation-field": ["ui-field"],
  "projects-field": ["ui-field"],
  "activity-field": ["ui-field"],
  "settings-field": ["ui-field"],
  "project-members-field": ["ui-field"],
  "invite-link": ["ui-field-control"],
  "reset-link-field": ["ui-field-control"],
  "settings-number": ["ui-field-control"],
  "signin-field-hint": ["ui-field-hint"],
  "setup-hint": ["ui-field-hint"],
  "two-step-hint": ["ui-field-hint"],
  "invite-hint": ["ui-field-hint"],
  "invite-projects-note": ["ui-field-hint"],
  "projects-hint": ["ui-field-hint"],
  "user-detail-hint": ["ui-field-hint"],
  "activity-hint": ["ui-field-hint"],
  "activity-note": ["ui-field-hint"],
  "settings-hint": ["ui-field-hint"],
  "signin-field-error": ["ui-field-error"],
  "setup-field-error": ["ui-field-error"],
  "two-step-field-error": ["ui-field-error"],
  "invite-field-error": ["ui-field-error"],
  "invitation-field-error": ["ui-field-error"],
  "projects-field-error": ["ui-field-error"],
  "project-members-error": ["ui-field-error"],
  "activity-error": ["ui-field-error"],
  "settings-error": ["ui-field-error"],
  // chips, panels, alerts, dialogs
  "users-chip": ["ui-chip"],
  "account-chip": ["ui-chip"],
  "two-step-chip": ["ui-chip"],
  "activity-mark": ["ui-chip"],
  "setup-card": ["ui-panel"],
  "invitation-card": ["ui-panel"],
  "my-account-panel": ["ui-panel", "ui-panel-raised"],
  "invite-panel": ["ui-panel", "ui-panel-raised"],
  "signin-alert": ["ui-alert"],
  "setup-alert": ["ui-alert"],
  "two-step-alert": ["ui-alert"],
  "invite-alert": ["ui-alert"],
  "invitation-alert": ["ui-alert"],
  "account-error": ["ui-alert"],
  "signin-dialog": ["ui-dialog"],
  "two-step-modal": ["ui-dialog"],
  "signin-dialog-backdrop": ["ui-dialog-backdrop", "ui-dialog-backdrop-solid"],
  "two-step-modal-backdrop": ["ui-dialog-backdrop", "ui-dialog-backdrop-solid"],
  "my-account-backdrop": ["ui-dialog-backdrop", "ui-dialog-backdrop-dim"],
  "invite-backdrop": ["ui-dialog-backdrop", "ui-dialog-backdrop-dim"],
};

function requiredFor(screenClass, tokens) {
  const fixed = REQUIRED[screenClass];
  if (fixed) return fixed;
  return tokens.has("secondary") ? SECONDARY : PRIMARY; // users-button and projects-button
}

// What a shared component of src/ui/ adds to the class a page passes in through one of its props.
export const FORWARDED = {
  Field: { className: ["ui-field"], hintClassName: ["ui-field-hint"], errorClassName: ["ui-field-error"] },
  Message: { className: ["ui-alert", "ui-focus-ring"] },
  CardPage: { cardClassName: ["ui-panel"] },
  ModalDialog: { className: ["ui-dialog-backdrop", "ui-dialog-backdrop-solid"], cardClassName: ["ui-dialog"] },
  PanelDialog: { className: ["ui-dialog-backdrop", "ui-dialog-backdrop-dim"], panelClassName: ["ui-panel", "ui-panel-raised"] },
};
// Props that pass a class on without adding any ui- class of their own (the page frame and the brand line
// of CardPage are layout, not shared kinds).
const PLAIN_PROPS = { CardPage: ["pageClassName", "brandClassName"] };

// ---------------------------------------------------------------------------------------------
// Places where a class string is built at run time, so the static read cannot judge all of it. Each is a
// file, a stable description (the attribute's value as written, whitespace collapsed) and the reason.
const SUFFIX = "a status colour suffix that is never one of the table's screen classes";
const FORWARD_REASON = "the page's class arrives as a prop and is judged at each call site through FORWARDED; the component's own ui- classes are checked by the forwarding test";
export const OPEN_PLACES = [
  { file: "src/admin/ActivityPage.jsx", value: "{`ui-chip activity-mark activity-mark-${mark}`}", reason: SUFFIX },
  { file: "src/admin/UsersTable.jsx", value: "{`ui-chip users-chip users-state users-state-${kind}`}", reason: SUFFIX },
  { file: "src/admin/UsersTable.jsx", value: "{`ui-chip users-chip users-twostep users-twostep-${kind}`}", reason: SUFFIX },
  { file: "src/account/MyAccount.jsx", value: "{`ui-chip two-step-chip two-step-chip-${kind}`}", reason: SUFFIX },
  { file: "src/projects/CreateProjectForm.jsx", value: "{className}", reason: "the Line component's container: the caller passes `projects-form-alert`, a bare container that is not in the table (its <p> carries ui-alert or ui-notice itself)" },
  { file: "src/ui/CardPage.jsx", value: "{pageClassName}", reason: FORWARD_REASON },
  { file: "src/ui/CardPage.jsx", value: "{brandClassName}", reason: FORWARD_REASON },
  { file: "src/ui/CardPage.jsx", value: "{`ui-panel ${cardClassName}`}", reason: FORWARD_REASON },
  { file: "src/ui/Field.jsx", value: "{`ui-field-hint ${hintClassName}`}", reason: FORWARD_REASON },
  { file: "src/ui/Field.jsx", value: "{`ui-field-error ${errorClassName}`}", reason: FORWARD_REASON },
  { file: "src/ui/Field.jsx", value: "{`ui-field ${className}`}", reason: FORWARD_REASON },
  { file: "src/ui/Message.jsx", value: "{`ui-alert ui-focus-ring ${className}${empty ? ` ${className}-empty` : ''}`}", reason: FORWARD_REASON },
  { file: "src/ui/ModalDialog.jsx", value: "{`ui-dialog-backdrop ui-dialog-backdrop-solid ${className}`}", reason: FORWARD_REASON },
  { file: "src/ui/ModalDialog.jsx", value: "{`ui-dialog ${cardClassName}`}", reason: FORWARD_REASON },
  { file: "src/ui/PanelDialog.jsx", value: "{`ui-dialog-backdrop ui-dialog-backdrop-dim ${className}`}", reason: FORWARD_REASON },
  { file: "src/ui/PanelDialog.jsx", value: "{`ui-panel ui-panel-raised ${panelClassName}`}", reason: FORWARD_REASON },
];

// ---------------------------------------------------------------------------------------------
// Reading the source

function* children(node) {
  for (const [key, value] of Object.entries(node)) {
    if (key === "loc" || key === "start" || key === "end" || key === "extra" || /Comments$/.test(key)) continue;
    if (Array.isArray(value)) {
      for (const item of value) if (item && typeof item.type === "string") yield item;
    } else if (value && typeof value.type === "string") {
      yield value;
    }
  }
}

const MAX_BRANCHES = 64;
class TooManyBranches extends Error {}
// A class expression with more than MAX_BRANCHES branches is refused, never cut short.
const limit = (list) => {
  if (list.length > MAX_BRANCHES) throw new TooManyBranches(`more than ${MAX_BRANCHES} branches`);
  return list;
};

// Every string a class value can take, with OPEN for a part built at run time.
function expand(node) {
  switch (node.type) {
    case "StringLiteral":
      return [node.value];
    case "NullLiteral":
    case "BooleanLiteral":
      return [""];
    case "Identifier":
      return node.name === "undefined" ? [""] : [OPEN];
    case "TemplateLiteral": {
      let parts = [""];
      node.quasis.forEach((quasi, i) => {
        parts = parts.map((p) => p + quasi.value.cooked);
        if (i < node.expressions.length) {
          const options = expand(node.expressions[i]);
          parts = limit(parts.flatMap((p) => options.map((o) => p + o)));
        }
      });
      return parts;
    }
    case "ConditionalExpression":
      return limit([...expand(node.consequent), ...expand(node.alternate)]);
    case "LogicalExpression":
      return node.operator === "&&" ? limit([...expand(node.right), ""]) : limit([...expand(node.left), ...expand(node.right)]);
    case "BinaryExpression":
      if (node.operator === "+") {
        const right = expand(node.right);
        return limit(expand(node.left).flatMap((l) => right.map((r) => l + r)));
      }
      return [OPEN];
    default:
      return [OPEN];
  }
}

const sourceOf = (source, node) => source.slice(node.start, node.end).replace(/\s+/g, " ");
const definiteTokens = (branch) => new Set(branch.split(/\s+/).filter((t) => t && !t.includes(OPEN)));

// One attribute: its value as written, its branches (or tooMany).
function readAttribute(source, attr) {
  if (!attr.value) return { value: "", branches: [""], tooMany: false };
  const value = sourceOf(source, attr.value);
  if (attr.value.type === "StringLiteral") return { value, branches: [attr.value.value], tooMany: false };
  if (attr.value.type !== "JSXExpressionContainer") return { value, branches: [OPEN], tooMany: false };
  try {
    return { value, branches: expand(attr.value.expression), tooMany: false };
  } catch (error) {
    if (error instanceof TooManyBranches) return { value, branches: [OPEN], tooMany: true };
    throw error;
  }
}

// Every JSX element of one source text, with its ancestors in the same file. `shared` is the name of the
// src/ui component the element is, only when its local name is bound to an import from a ui/*.jsx module
// (named or aliased); a local function that happens to be called Field is not the shared Field.
function readElements(source) {
  const ast = parse(source, { sourceType: "module", plugins: ["jsx"] });
  const aliases = new Map();
  for (const node of ast.program.body) {
    if (node.type !== "ImportDeclaration" || !/(^|\/)ui\/\w+\.jsx$/.test(node.source.value)) continue;
    for (const spec of node.specifiers) {
      if (spec.type === "ImportSpecifier") aliases.set(spec.local.name, spec.imported.name ?? spec.imported.value);
    }
  }
  const elements = [];
  const visit = (node, stack) => {
    let inner = stack;
    if (node.type === "JSXElement") {
      const name = node.openingElement.name;
      const local = name.type === "JSXIdentifier" ? name.name : null;
      const record = { local, shared: local ? (aliases.get(local) ?? null) : null, intrinsic: !!local && /^[a-z]/.test(local), line: node.loc.start.line, attrs: new Map(), ancestors: stack };
      for (const attr of node.openingElement.attributes) {
        if (attr.type === "JSXAttribute" && attr.name.type === "JSXIdentifier") record.attrs.set(attr.name.name, { ...readAttribute(source, attr), line: attr.loc.start.line });
      }
      const cls = record.attrs.get("className");
      record.branches = cls ? cls.branches : [];
      record.tokens = new Set(record.branches.flatMap((b) => [...definiteTokens(b)]));
      elements.push(record);
      inner = [...stack, record];
    }
    for (const child of children(node)) visit(child, inner);
  };
  visit(ast.program, []);
  return elements;
}

// The class attributes of one source text: [{ prop, element, shared, line, value, branches, tooMany }]
function classAttributes(rel, source) {
  const found = [];
  for (const record of readElements(source)) {
    for (const [prop, attr] of record.attrs) {
      if (!/^(className|\w+ClassName)$/.test(prop)) continue;
      found.push({ file: rel, line: attr.line, element: record.shared ?? record.local, shared: record.shared, prop, value: attr.value, branches: attr.branches, tooMany: attr.tooMany });
    }
  }
  return found;
}

const BUSY_CONTAINERS = ["activity-more", "settings-actions", "settings-status-area"];
const NOTICE_CONTAINERS = ["activity-status", "project-members-status", "projects-admin-status", "settings-status"];
const FOCUS_CLASSES = ["ui-focus-target", "ui-focus-ring", "ui-button", "ui-field-control"];
const LINK_FOCUS_CLASSES = ["ui-focus-ring", "ui-button"];
const BUSY_DIM = "ui-button-busy-dim";
const everyBranchHas = (record, names) => record.branches.length > 0 && record.branches.every((b) => { const t = definiteTokens(b); return names.some((n) => t.has(n)); });

// What one source text breaks: { problems, seen (screen classes found), open (the open places found),
// focus (elements the two focus rules find without a class) }
export function judgeSource(rel, source) {
  const problems = [];
  const seen = new Set();
  const open = [];
  const focus = [];
  const elements = readElements(source);

  for (const attr of classAttributes(rel, source)) {
    if (attr.tooMany) {
      problems.push(`${rel}:${attr.line}: the class expression has more than ${MAX_BRANCHES} branches; the test will not cut it short (write it more simply)`);
      continue;
    }
    const forwarding = attr.shared && FORWARDED[attr.shared];
    const added = forwarding ? (forwarding[attr.prop] ?? null) : null;
    if (attr.prop !== "className" && !added && !(PLAIN_PROPS[attr.shared] ?? []).includes(attr.prop)) {
      problems.push(`${rel}:${attr.line}: ${attr.prop} on <${attr.element}> is not a prop the test knows (FORWARDED or PLAIN_PROPS must name it, and the element must be imported from a ui/ module)`);
      continue;
    }
    let isOpen = false;
    for (const branch of attr.branches) {
      const all = branch.split(/\s+/).filter(Boolean);
      const definite = new Set(all.filter((t) => !t.includes(OPEN)));
      if (all.some((t) => t.includes(OPEN))) isOpen = true;
      for (const c of added ?? []) definite.add(c);
      for (const token of definite) {
        if (!Object.hasOwn(REQUIRED, token)) continue;
        seen.add(token);
        for (const need of requiredFor(token, definite)) {
          if (!definite.has(need)) problems.push(`${rel}:${attr.line}: "${token}" is missing "${need}" (class string: ${branch.replace(new RegExp(OPEN, "g"), "${...}")})`);
        }
      }
    }
    if (isOpen) open.push({ file: rel, value: attr.value, line: attr.line });
  }

  for (const record of elements) {
    const at = `${rel}:${record.line}`;
    // 1. ui-button-busy-dim: by container, by page, and the two places that must not carry it (X6, X10)
    const inBusy = record.ancestors.some((a) => BUSY_CONTAINERS.some((c) => a.tokens.has(c)));
    const inExport = record.ancestors.some((a) => a.tokens.has("activity-export"));
    const mustCarry = inBusy || rel === "src/admin/ProjectMembers.jsx";
    for (const branch of record.branches) {
      const t = definiteTokens(branch);
      if (t.has("users-button") && mustCarry && !t.has(BUSY_DIM)) problems.push(`${at}: "users-button" in ${inBusy ? `a busy container (${BUSY_CONTAINERS.join(", ")})` : "the members page"} is missing "${BUSY_DIM}" (class string: ${branch})`);
      if (t.has(BUSY_DIM) && (inExport || (rel === "src/admin/UserDetail.jsx" && t.has("users-button")))) problems.push(`${at}: "${BUSY_DIM}" must not be on a button ${inExport ? "inside activity-export (X10)" : "of the user detail (X6)"} (class string: ${branch})`);
    }
    // 2. notices: a <p> directly in a status container
    const parent = record.ancestors.at(-1);
    if (record.local === "p" && parent && NOTICE_CONTAINERS.some((c) => parent.tokens.has(c)) && !everyBranchHas(record, ["ui-notice"])) {
      problems.push(`${at}: a <p> in a status container (${NOTICE_CONTAINERS.join(", ")}) is missing "ui-notice"`);
    }
    // 3. focus: an intrinsic element with a tabIndex, and an intrinsic link with an href
    const found = (rule) => focus.push({ file: rel, rule, tag: record.local, value: record.attrs.get("className")?.value ?? "", line: record.line });
    if (record.intrinsic && record.attrs.has("tabIndex") && !everyBranchHas(record, FOCUS_CLASSES)) found("tabIndex");
    if (record.intrinsic && record.local === "a" && record.attrs.has("href") && !everyBranchHas(record, LINK_FOCUS_CLASSES)) found("href");
  }

  // The Line component of the create-project form: its <p> is exactly an alert or a notice.
  if (rel === "src/projects/CreateProjectForm.jsx") {
    const lines = elements.filter((r) => r.local === "p" && r.attrs.has("key") && r.ancestors.at(-1)?.local === "div" && r.ancestors.at(-1).attrs.get("className")?.value === "{className}");
    if (lines.length !== 1) problems.push(`${rel}: the Line component's <p> was not found exactly once (${lines.length})`);
    else if (JSON.stringify([...new Set(lines[0].branches)].sort()) !== JSON.stringify(["ui-alert", "ui-notice"])) problems.push(`${rel}:${lines[0].line}: the Line component's <p> must be exactly "ui-alert" or "ui-notice", it is ${JSON.stringify(lines[0].branches)}`);
  }
  return { problems, seen, open, focus };
}

function readAll() {
  const files = [];
  for (const dir of READ_DIRS) {
    const names = readdirSync(path.join(SRC, dir), { recursive: true }).map((n) => String(n).replace(/\\/g, "/")).sort();
    for (const name of names) if (/\.jsx?$/.test(name)) files.push(`src/${dir}/${name}`);
  }
  for (const name of READ_FILES) files.push(`src/${name}`);
  return files.map((rel) => ({ rel, source: readFileSync(path.join(SITE_ROOT, rel), "utf8") }));
}

const norm = (s) => s.replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------------------------------
// The tests on the finished tree

const all = readAll();
const results = all.map(({ rel, source }) => ({ rel, ...judgeSource(rel, source) }));

test("every element with a screen class of the table carries the shared classes it is paired with", () => {
  const problems = results.flatMap((r) => r.problems);
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

test("every screen class of the table is found in the JSX (a screen class that is gone is a stale table row)", () => {
  const seen = new Set(results.flatMap((r) => [...r.seen]));
  const stale = Object.keys(REQUIRED).filter((k) => !seen.has(k));
  assert.deepEqual(stale, [], `table rows with no element in the JSX: ${stale.join(", ")}`);
});

test("every class string built at run time is a listed place, and every listed place exists", () => {
  const found = results.flatMap((r) => r.open.map((o) => ({ ...o, value: norm(o.value) })));
  const listed = OPEN_PLACES.map((p) => ({ ...p, value: norm(p.value) }));
  // each listed place is matched by file and value, and the number found must equal its count (default 1)
  const countFound = (p) => found.filter((f) => f.file === p.file && f.value === p.value).length;
  const unlisted = found.filter((f) => !listed.some((p) => p.file === f.file && p.value === f.value));
  assert.deepEqual(unlisted.map((f) => `${f.file}:${f.line}: ${f.value}`), [], "class strings built at run time that OPEN_PLACES does not list (add them with a reason, or write the class out)");
  const wrong = listed.filter((p) => countFound(p) !== (p.count ?? 1));
  assert.deepEqual(wrong.map((p) => `${p.file}: ${p.value}: found ${countFound(p)}, listed ${p.count ?? 1}`), [], "OPEN_PLACES entries whose count differs from what is found: remove the entry or correct its count (a second identical string needs its own count)");
  for (const p of OPEN_PLACES) assert.ok(p.reason && p.file && p.value, `an OPEN_PLACES entry needs a file, a value and a reason: ${JSON.stringify(p)}`);
});

test("each shared component adds the ui- classes FORWARDED says it adds, and the files read exist", () => {
  const problems = [];
  for (const [component, props] of Object.entries(FORWARDED)) {
    const rel = `src/ui/${component}.jsx`;
    const file = all.find((f) => f.rel === rel);
    if (!file) {
      problems.push(`${rel}: not read`);
      continue;
    }
    const attrs = classAttributes(rel, file.source);
    for (const [prop, classes] of Object.entries(props)) {
      // the component's own attribute that receives the prop (`${prop}` inside a template)
      const holders = attrs.filter((a) => a.value.includes("${" + prop + "}"));
      if (holders.length === 0) problems.push(`${rel}: no className uses the ${prop} prop`);
      for (const c of classes) {
        // every holder, in every branch, must add the class
        for (const a of holders) {
          for (const b of a.branches) if (!b.split(/\s+/).includes(c)) problems.push(`${rel}:${a.line}: ${prop} is forwarded without adding "${c}" in the branch "${b.replace(new RegExp(OPEN, "g"), "${...}")}"`);
        }
      }
    }
  }
  for (const entry of [...READ_FILES.map((f) => `src/${f}`)]) assert.ok(all.some((f) => f.rel === entry), `${entry} was not read`);
  assert.equal(problems.length, 0, `\n${problems.join("\n")}`);
});

// ---------------------------------------------------------------------------------------------
// The judge itself, on small sources

const UI_IMPORTS = ["Field", "Message", "CardPage", "ModalDialog", "PanelDialog"].map((n) => `import { ${n} } from '../ui/${n}.jsx';`).join("\n");
const jsx = (body, rel = "src/admin/Planted.jsx", imports = UI_IMPORTS) => judgeSource(rel, `${imports}\nexport const X = () => (${body});`);
test("reader: a planted element missing a shared class fails, naming file, screen class and the missing class", () => {
  const r = jsx('<button className="ui-button ui-button-primary signin-button">Go</button>');
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /^src\/admin\/Planted\.jsx:6: "signin-button" is missing "ui-button-busy-fill"/);
  const none = jsx('<button className="signin-button">Go</button>');
  assert.deepEqual(none.problems.map((p) => p.match(/is missing "([^"]+)"/)[1]).sort(), ["ui-button", "ui-button-busy-fill", "ui-button-primary"]);
});

test("reader: a conforming element passes and its screen class is seen", () => {
  const r = jsx('<button className="ui-button ui-button-primary ui-button-busy-fill signin-button">Go</button>');
  assert.deepEqual(r.problems, []);
  assert.deepEqual([...r.seen], ["signin-button"]);
  assert.deepEqual(jsx('<p className="nothing-of-ours">x</p>').problems, []);
});

test("reader: users-button and projects-button are primary, or secondary when the class string says so", () => {
  assert.deepEqual(jsx('<a className="ui-button ui-button-secondary users-button secondary">x</a>').problems, []);
  assert.deepEqual(jsx('<a className="ui-button ui-button-primary users-button">x</a>').problems, []);
  assert.match(jsx('<a className="ui-button ui-button-primary users-button secondary">x</a>').problems[0], /"users-button" is missing "ui-button-secondary"/);
  assert.match(jsx('<a className="ui-button ui-button-secondary projects-button">x</a>').problems[0], /"projects-button" is missing "ui-button-primary"/);
  assert.deepEqual(jsx('<a className="ui-button ui-button-secondary projects-button secondary">x</a>').problems, []);
});

test("reader: each branch of a conditional, logical or template expression is judged", () => {
  const cond = jsx('<p className={bad ? "ui-field-error projects-field-error" : "projects-field-error"}>x</p>');
  assert.equal(cond.problems.length, 1);
  assert.match(cond.problems[0], /"projects-field-error" is missing "ui-field-error"/);
  const both = jsx('<p className={bad ? "projects-field-error" : "setup-field-error"}>x</p>');
  assert.equal(both.problems.length, 2);
  assert.deepEqual(jsx('<p className={x ? "ui-field-error projects-field-error" : "ui-field-error projects-field-error is-on"}>x</p>').problems, []);
  assert.equal(jsx('<p className={x && "projects-field-error"}>x</p>').problems.length, 1);
  assert.equal(jsx('<p className={`projects-field-error${x ? " on" : ""}`}>x</p>').problems.length, 2, "both branches are judged");
  assert.deepEqual(jsx('<p className={`ui-field-error projects-field-error${x ? " on" : ""}`}>x</p>').problems, []);
  assert.equal(jsx('<p className={"a " + "projects-field-error"}>x</p>').problems.length, 1);
});

test("reader: a part built at run time is open; a shared component adds its own classes to a forwarded prop", () => {
  const open = jsx("<span className={`ui-chip users-chip x-${kind}`}>x</span>");
  assert.deepEqual(open.problems, []);
  assert.equal(open.open.length, 1);
  assert.equal(jsx("<span className={someClass}>x</span>").open.length, 1);
  assert.equal(jsx('<span className="ui-chip users-chip">x</span>').open.length, 0);
  // an open part does not excuse a missing class
  assert.equal(jsx("<span className={`users-chip x-${kind}`}>x</span>").problems.length, 1);
  // forwarding
  assert.deepEqual(jsx('<Field className="signin-field" hintClassName="signin-field-hint" errorClassName="signin-field-error"/>').problems, []);
  assert.deepEqual(jsx('<ModalDialog className="signin-dialog-backdrop" cardClassName="signin-dialog"/>').problems, []);
  assert.deepEqual(jsx('<PanelDialog className="invite-backdrop" panelClassName="invite-panel"/>').problems, []);
  assert.deepEqual(jsx('<CardPage pageClassName="setup-page" brandClassName="setup-brand" cardClassName="setup-card"/>').problems, []);
  assert.deepEqual(jsx('<Message className="signin-alert" empty/>').problems, []);
  // a plain element with the same prop gets nothing added
  assert.match(jsx('<div className="signin-field"/>').problems[0], /"signin-field" is missing "ui-field"/);
  // an unknown forwarding prop is refused
  assert.match(jsx('<Other panelClassName="invite-panel"/>').problems[0], /panelClassName on <Other> is not a prop the test knows/);
  // a shared component imported under another name is still the shared component
  const aliased = judgeSource("src/admin/Planted.jsx", "import { Field as SharedField } from '../ui/Field.jsx';\nexport const X = () => <SharedField className=\"signin-field\" hintClassName=\"signin-field-hint\" errorClassName=\"signin-field-error\"/>;");
  assert.deepEqual(aliased.problems, []);
  assert.deepEqual([...aliased.seen].sort(), ["signin-field", "signin-field-error", "signin-field-hint"]);
  // a local component that only shares the name is not credited with the shared classes
  const local = judgeSource("src/admin/Planted.jsx", "function Field(props) { return null; }\nexport const X = () => <Field className=\"signin-field\"/>;");
  assert.equal(local.problems.length, 1);
  assert.match(local.problems[0], /"signin-field" is missing "ui-field"/);
  const localProp = judgeSource("src/admin/Planted.jsx", "function Field(props) { return null; }\nexport const X = () => <Field hintClassName=\"signin-field-hint\"/>;");
  assert.match(localProp.problems[0], /hintClassName on <Field> is not a prop the test knows/);
  // an import from somewhere other than a ui/ module is no shared component either
  assert.equal(judgeSource("src/admin/Planted.jsx", "import { Field } from './Field.jsx';\nexport const X = () => <Field className=\"signin-field\"/>;").problems.length, 1);
});

test("reader: a class expression with more than 64 branches fails instead of being cut short", () => {
  const seven = "`${a ? 'x' : 'y'} ${b ? 'x' : 'y'} ${c ? 'x' : 'y'} ${d ? 'x' : 'y'} ${e ? 'x' : 'y'} ${f ? 'x' : 'y'} ${g ? 'x' : 'y'}`"; // 128 branches
  const r = jsx(`<p className={${seven}}>x</p>`);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /^src\/admin\/Planted\.jsx:6: the class expression has more than 64 branches/);
  const six = "`${a ? 'x' : 'y'} ${b ? 'x' : 'y'} ${c ? 'x' : 'y'} ${d ? 'x' : 'y'} ${e ? 'x' : 'y'} ${f ? 'x' : 'y'}`"; // 64 branches
  assert.deepEqual(jsx(`<p className={${six}}>x</p>`).problems, []);
});

test("reader: ui-button-busy-dim is required in the busy containers and on the members page, and refused in the user detail and the export", () => {
  const dim = "ui-button ui-button-secondary ui-button-busy-dim users-button secondary";
  const plain = "ui-button ui-button-secondary users-button secondary";
  for (const container of ["activity-more", "settings-actions", "settings-status-area"]) {
    assert.deepEqual(jsx(`<div className="${container}"><button className="${dim}">x</button></div>`).problems, [], container);
    const bad = jsx(`<div className="${container}"><span><button className="${plain}">x</button></span></div>`);
    assert.equal(bad.problems.length, 1, container);
    assert.match(bad.problems[0], /"users-button" in a busy container .* is missing "ui-button-busy-dim"/);
  }
  // each branch is judged
  assert.equal(jsx(`<div className="activity-more"><button className={x ? "${dim}" : "${plain}"}>x</button></div>`).problems.length, 1);
  // outside the containers it is not required
  assert.deepEqual(jsx(`<div className="elsewhere"><button className="${plain}">x</button></div>`).problems, []);
  // the members page: every users-button
  assert.match(jsx(`<button className="${plain}">x</button>`, "src/admin/ProjectMembers.jsx").problems[0], /the members page is missing "ui-button-busy-dim"/);
  assert.deepEqual(jsx(`<button className="${dim}">x</button>`, "src/admin/ProjectMembers.jsx").problems, []);
  // the user detail (X6) and the export (X10) must not carry it
  assert.match(jsx(`<button className="${dim}">x</button>`, "src/admin/UserDetail.jsx").problems[0], /must not be on a button of the user detail \(X6\)/);
  assert.deepEqual(jsx(`<button className="${plain}">x</button>`, "src/admin/UserDetail.jsx").problems, []);
  assert.match(jsx(`<div className="activity-export"><button className="${dim}">x</button></div>`).problems[0], /inside activity-export \(X10\)/);
  assert.deepEqual(jsx(`<div className="activity-export"><button className="${plain}">x</button></div>`).problems, []);
});

test("reader: a <p> directly in a status container carries ui-notice; the Line component's <p> is exactly an alert or a notice", () => {
  for (const container of ["activity-status", "project-members-status", "projects-admin-status", "settings-status"]) {
    assert.deepEqual(jsx(`<div className="${container}"><p className="ui-notice">x</p></div>`).problems, [], container);
    assert.match(jsx(`<div className="${container}"><p>x</p></div>`).problems[0], /a <p> in a status container .* is missing "ui-notice"/, container);
    assert.equal(jsx(`<div className="ui-focus-target ${container}"><p className={x ? "ui-notice" : "other"}>x</p></div>`).problems.length, 1, "each branch");
  }
  assert.deepEqual(jsx('<div className="elsewhere"><p>x</p></div>').problems, []);
  const line = (p) => jsx(`<div className={className} role={role}>{line && ${p}}</div>`, "src/projects/CreateProjectForm.jsx");
  assert.deepEqual(line("<p key={line.at} className={role === 'alert' ? 'ui-alert' : 'ui-notice'}>x</p>").problems, []);
  assert.match(line("<p key={line.at} className={role === 'alert' ? 'ui-alert' : 'plain'}>x</p>").problems[0], /must be exactly "ui-alert" or "ui-notice"/);
  assert.match(line("<p key={line.at} className=\"ui-notice\">x</p>").problems[0], /must be exactly/);
  assert.match(jsx("<div/>", "src/projects/CreateProjectForm.jsx").problems[0], /not found exactly once/);
});

test("reader: a tabIndex element and a link with an href carry a focus class", () => {
  assert.deepEqual(jsx('<div tabIndex={-1} className="ui-focus-target x">x</div>').focus, []);
  assert.deepEqual(jsx('<ul tabIndex={0} className="ui-focus-ring users-scroll"/>').focus, []);
  assert.deepEqual(jsx('<a href="/x" className="ui-focus-ring y">x</a>').focus, []);
  assert.deepEqual(jsx('<a href="/x" className="ui-button users-button">x</a>').focus.length, 0);
  assert.equal(jsx('<p tabIndex={-1}>x</p>').focus.length, 1);
  assert.equal(jsx('<p tabIndex={-1} className="plain">x</p>').focus.length, 1);
  assert.equal(jsx('<a href="/x">x</a>').focus.length, 1);
  assert.equal(jsx('<a href="/x" className="ui-field-control">x</a>').focus.length, 1, "a link needs a ring or a button class");
  assert.equal(jsx('<div tabIndex={-1} className={x ? "ui-focus-ring" : "plain"}>x</div>').focus.length, 1, "each branch");
  assert.deepEqual(jsx("<a>x</a>").focus, [], "no href, no rule");
  assert.deepEqual(jsx("<Thing tabIndex={-1}/>").focus, [], "a component is not an intrinsic element");
  const f = jsx('<p tabIndex={-1} className="plain">x</p>').focus[0];
  assert.deepEqual({ rule: f.rule, tag: f.tag, value: f.value }, { rule: "tabIndex", tag: "p", value: '"plain"' });
});

// The two elements the focus rules find that carry no focus class, by design: D-8 (a), class-map.md
// sections 6 and 7. Matched by file, rule, tag and class value as written; the number found must equal
// the count. Anything else the rules find fails the test.
const FOCUS_EXCEPTIONS = [
  { file: "src/admin/ResetPasswordPage.jsx", rule: "tabIndex", tag: "p", value: '"invitation-lead"', count: 1, reason: "D-8 (a): the reset page's \"Done\" paragraph keeps the browser's own ring (story 3.4's)" },
  { file: "src/admin/UserDetail.jsx", rule: "href", tag: "a", value: "", count: 1, reason: "D-8 (a): the user detail's membership links keep the prototype's ring (story 3.4's)" },
];

test("every focusable element carries a focus class, apart from D-8's two listed ones", () => {
  const found = results.flatMap((r) => r.focus);
  const same = (e, f) => e.file === f.file && e.rule === f.rule && e.tag === f.tag && e.value === f.value;
  const unexplained = found.filter((f) => !FOCUS_EXCEPTIONS.some((e) => same(e, f)));
  assert.deepEqual(unexplained.map((f) => `${f.file}:${f.line}: <${f.tag}> with ${f.rule === "tabIndex" ? "a tabIndex" : "an href"} and class ${f.value || "(none)"} has no focus class (ui-focus-target, ui-focus-ring, ui-button or ui-field-control; a link needs ui-focus-ring or ui-button)`), []);
  const wrong = FOCUS_EXCEPTIONS.filter((e) => found.filter((f) => same(e, f)).length !== e.count);
  assert.deepEqual(wrong.map((e) => `${e.file}: ${e.rule} <${e.tag}> ${e.value}: not found ${e.count} time(s)`), [], "FOCUS_EXCEPTIONS entries that no longer match: remove them or correct the count");
  for (const e of FOCUS_EXCEPTIONS) assert.ok(e.reason, `a FOCUS_EXCEPTIONS entry needs a reason: ${JSON.stringify(e)}`);
});

test("reader: a recursive read finds nested files (the four folders and the two root files are read)", () => {
  assert.ok(all.some((f) => f.rel === "src/ui/Field.jsx") && all.some((f) => f.rel === "src/main.jsx") && all.some((f) => f.rel === "src/AccountMenu.jsx"));
  assert.ok(all.every((f) => !f.rel.includes("\\")));
});
