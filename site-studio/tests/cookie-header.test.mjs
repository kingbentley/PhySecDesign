// Only server/api/gate.ts and server/api/router.ts read a request's `Cookie` header (story 1.3, row 15; SCRUM-289):
// the gate to tell whether a session cookie is there, the router to parse it for the routes that get it. This reads
// the source of the Worker's code with the TypeScript compiler, so it sees code no test calls. Two rules:
//
// - no text that is "cookie" in any case, however it is written or joined, and no `.cookie` or `{ cookie }` of
//   anything: the two reads are the only places;
// - no read of a whole `headers` object, or of a header by a name the source does not fix: only `get`, `has`, `set`,
//   `append`, `delete` and `getSetCookie` with fixed names, or a member read by name. Elsewhere the headers could be
//   copied and the cookie taken from the copy.
//
// It is there for a read written by mistake or by habit, not for one hidden on purpose.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { programOf, Values } from "./access-sweep.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOLDERS = ["server", "shared", "worker"];
/** Run by the development server only (vite.config.mjs), so what it imports is not the Worker's code. */
const NOT_THE_WORKER = "server/reviewApi.mjs";

/** The places a `Cookie` header or a text naming it may stand, with how many each file has. */
const COOKIE_ALLOWED = { "server/api/gate.ts": 1, "server/api/router.ts": 1 };
/** The reads of a whole headers object, each for a reason; a new one is added with its own. */
const HEADERS_ALLOWED = {
  "server/assets.ts": 3, // the app's files passed on with their request's headers, and copies of replies
  "server/index.ts": 1, // a copy of a reply's
  "server/email/sender.ts": 1, // the outgoing request's own, spread into the fetch
  "server/http.ts": 1, // a reply's extra headers, from the options object
};

const HEADER_METHODS = new Set(["get", "has", "set", "append", "delete", "getSetCookie"]);
const INSTEAD =
  "Read the session cookie only in server/api/gate.ts and server/api/router.ts: declare `readsSessionCookie` on a public route " +
  "(a gated class gets the cookies anyway) and take `context.cookies` in its handler. Read another header by name, as `request.headers.get(\"origin\")`.";

function sources() {
  const found = [];
  const walk = (directory) => {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const file = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(?:ts|mts|mjs|js)$/.test(entry.name)) found.push({ file, text: readFileSync(path.join(root, file), "utf8") });
    }
  };
  FOLDERS.forEach(walk);
  return found;
}

const isJoin = (node) =>
  ts.isTemplateExpression(node) ||
  (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) ||
  (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ["join", "concat", "toLowerCase"].includes(node.expression.name.text));
const isCookie = (text) => text.toLowerCase() === "cookie";

/** The name of the member `node` reads, when it is a `.name` or a `["name"]`. */
function memberName(node, values) {
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node)) return values.of(node.argumentExpression)[0];
  return undefined;
}

/** Whether a `headers` object is used only for one header named in the source. */
function readsByName(headers, values) {
  const member = headers.parent;
  if (!ts.isPropertyAccessExpression(member) && !ts.isElementAccessExpression(member)) return false;
  if (member.expression !== headers) return false;
  const name = memberName(member, values);
  if (name === undefined) return false;
  const call = member.parent;
  if (HEADER_METHODS.has(name)) {
    if (!ts.isCallExpression(call) || call.expression !== member) return false;
    return name === "getSetCookie" || values.of(call.arguments[0]).length > 0;
  }
  // A plain object's header, as `request.headers.authorization` in Node. The iterating members are not one.
  return !["entries", "forEach", "keys", "values"].includes(name) && !(ts.isCallExpression(call) && call.expression === member);
}

/** Every use against the two rules in `files`, as `{ rule, file, line, text }`. */
function uses(files) {
  const program = programOf(files);
  const values = new Values(program.getTypeChecker());
  return files.flatMap(({ file }) => {
    const source = program.getSourceFile(`/${file}`);
    const [fault] = program.getSyntacticDiagnostics(source);
    assert.ok(!fault, `${file} does not parse.`);
    const found = [];
    const add = (node, rule) => {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      found.push({ rule, file, line: line + 1, text: source.text.split(/\r?\n/)[line].trim() });
    };
    const visit = (node) => {
      if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
      const before = found.length;
      ts.forEachChild(node, visit);
      // A joined text counts once: not again when a part of it already is one.
      if ((ts.isStringLiteralLike(node) || isJoin(node)) && found.length === before && values.of(node).some(isCookie)) add(node, "cookie");
      // A read through a constant counts where it reads, so that one an allowed file exports opens nothing.
      const [argument] = (ts.isCallExpression(node) && ["get", "has"].includes(memberName(node.expression, values)) && node.arguments) || [];
      if (argument && (ts.isIdentifier(argument) || ts.isPropertyAccessExpression(argument)) && values.of(argument).some(isCookie)) add(node, "cookie");
      if (ts.isPropertyAccessExpression(node) && isCookie(node.name.text)) add(node, "cookie");
      if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        const name = values.keyTexts(node.propertyName ?? node.name)[0];
        if (name !== undefined && isCookie(name)) add(node, "cookie");
        if (name === "headers") add(node, "headers");
      }
      const isHeaders = ts.isPropertyAccessExpression(node) || (ts.isElementAccessExpression(node) && !ts.isStringLiteralLike(node.parent));
      if (isHeaders && memberName(node, values) === "headers" && !readsByName(node, values)) add(node, "headers");
    };
    visit(source);
    return found;
  });
}

/** The uses beyond what a file is allowed, or too few of them, as lines to read. */
function faults(files) {
  const all = uses(files);
  return [
    ["cookie", COOKIE_ALLOWED],
    ["headers", HEADERS_ALLOWED],
  ].flatMap(([rule, allowed]) => {
    const found = all.filter((use) => use.rule === rule);
    const names = new Set([...found.map((use) => use.file), ...Object.keys(allowed)]);
    return [...names].flatMap((file) => {
      const here = found.filter((use) => use.file === file);
      if (here.length === (allowed[file] ?? 0)) return [];
      return [`${file}: ${here.length} ${rule} uses, ${allowed[file] ?? 0} allowed: ${here.map((use) => `line ${use.line}: ${use.text}`).join("; ")}`];
    });
  });
}

const PLANTED = "server/api/handlers.ts";
/** The sources with `line` added to a function at the end of one file, and any other files. */
function planted(line, extra = []) {
  return [
    ...sources().map((source) => (source.file === PLANTED ? { ...source, text: `${source.text}\nfunction planted(request: Request, name: string) {\n  ${line}\n}\n` } : source)),
    ...extra,
  ];
}

describe("the Cookie header (story 1.3, row 15)", () => {
  it("is read only by the gate and the router, and no code takes the headers whole but where listed", () => {
    assert.deepEqual(faults(sources()), [], INSTEAD);
  });

  it("is looked for in all the Worker's code: the entry is under server/, and nothing under the folders read imports from outside them", () => {
    const config = readFileSync(path.join(root, "deploy/cloudflare/wrangler.jsonc"), "utf8");
    assert.match(config, /"main": "\.\.\/\.\.\/server\/index\.ts"/);
    const outside = sources()
      .filter(({ file }) => file !== NOT_THE_WORKER)
      .flatMap(({ file, text }) =>
        ts
          .preProcessFile(text, true, true)
          .importedFiles.filter(({ fileName }) => fileName.startsWith("."))
          .map(({ fileName }) => path.posix.join(path.posix.dirname(file), fileName))
          .filter((target) => !FOLDERS.includes(target.split("/")[0]))
          .map((target) => `${file} imports ${target}`),
      );
    assert.deepEqual(outside, []);
  });

  it("is caught in each way of writing it", () => {
    const lines = [
      'request.headers.get("cookie");',
      'request.headers.get("Cookie");',
      "request.headers.get(`COOKIE`);",
      'request.headers["get"]("cookie");',
      'request?.headers?.get?.("cookie");',
      'const NAME = "cookie"; request.headers.get(NAME);',
      'request.headers.get("coo" + "kie");',
      'request.headers.get(["coo", "kie"].join(""));',
      'request.headers.get(`coo${"kie"}`);',
      'request.headers.get("COOKIE".toLowerCase());',
      "request.headers.get(name);",
      "for (const [key, value] of request.headers.entries()) key;",
      "request.headers.forEach(() => {});",
      "for (const [key] of request.headers) key;",
      "Object.fromEntries(request.headers);",
      "const all = [...request.headers];",
      "new Map(request.headers);",
      "const copy = request.headers;",
      "const { headers } = request;",
      'request["headers"].entries();',
      "const found = (Object.fromEntries(new Map()) as Record<string, string>).cookie;",
      'const { cookie } = {} as Record<string, string>;',
      'const found = ({} as Record<string, string>)["cookie"];',
    ];
    const caught = (files) => faults(files).some((fault) => fault.startsWith(`${PLANTED}:`));
    for (const line of lines) assert.ok(caught(planted(line)), line);
    const elsewhere = [{ file: "shared/plantedName.ts", text: 'export const COOKIE_HEADER = "Cookie";\n' }];
    const imported = planted('request.headers.get(COOKIE_HEADER);', elsewhere).map((source) =>
      source.file === PLANTED ? { ...source, text: `import { COOKIE_HEADER } from "../../shared/plantedName";\n${source.text}` } : source,
    );
    assert.ok(caught(imported), "a name from another file");

    // Exported by a file that may have one "cookie", in its place, and read elsewhere.
    const exported = planted("request.headers.get(NAME);").map((source) => {
      if (source.file === "server/api/gate.ts") return { ...source, text: `export const NAME = "cookie";\n${source.text.replace('request.headers.get("cookie")', "request.headers.get(NAME)")}` };
      return source.file === PLANTED ? { ...source, text: `import { NAME } from "./gate";\n${source.text}` } : source;
    });
    assert.ok(caught(exported), "a constant an allowed file exports");
  });

  it("fails for a second read in a file that may have one", () => {
    const more = sources().map((source) => (source.file === "server/api/gate.ts" ? { ...source, text: `${source.text}\nexport const again = (request: Request) => request.headers.get("cookie");\n` } : source));
    assert.notDeepEqual(faults(more), []);
  });

  it("leaves writing Set-Cookie and reading other headers by name alone", () => {
    const lines = [
      'new Headers().append("set-cookie", "a=1");',
      'new Headers().set("Set-Cookie", "a=1");',
      'const line = { "set-cookie": "a=1" };',
      'request.headers.get("origin");',
      'request.headers.has("accept");',
      'const cookies = [] as string[]; cookies.push("x=1");',
    ];
    for (const line of lines) assert.deepEqual(faults(planted(line)), [], line);
  });
});
