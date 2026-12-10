// No store or handler keeps an access check of its own (story 1.8, D-13, criterion 2; deferred-intake
// rows 21 and 72). Every source file under server/ is read, except the access gate's two halves
// (server/installation/gate.ts and server/api/gate.ts), and the sweep fails on:
// - a gate code (`not_signed_in`, `administrator_only`, `account_changed`, `access_changed`, and from
//   story 1.11's D-16 `two_step_setup_required`) written as a string in code or read as a property
//   (`REFUSALS.not_signed_in`), which covers every way of refusing with one (`new OperationRefusal(…)`,
//   `refused(…)`, `refusalResponse(…)`, or a code kept in a variable first);
// - a test of an installation role (`=== "administrator"`, `!== "standard"`, `case "administrator"`):
//   stores scope by the gate's `seesAllProjects` (D-2);
// - a `liveSessionAccount(` call: only the sign-in store's own session functions find a session
//   themselves (D-7, D-13).
// What remains is named below in `ALLOWED`, each with its reason and the exact number of uses in its
// function, so a new check in a listed function fails as surely as one in an unlisted file, and a
// listed use that is gone fails too (the list never outlives the code). Comments are not read:
// block comments, also inside a line, and lines starting with `//`. A `//` comment after code on the
// same line is read, so it may fail the sweep, never pass it. A line is read left to right, so a
// quoted string or a `//` comment is recognised before a block comment's delimiters: a `/*` written
// in either opens no block comment (PR 19 review round 1).
//
// Limits (review of spec 6): the sweep reads text, not a parse tree. A regular expression literal is
// not recognised as one: a quote in it is taken to open a string, and a `/*` or `//` in it to start a
// comment; a string taken wrongly only makes the sweep read more, but a `/*` so taken hides the code
// up to the next `*/` (review round 1). Nor is a template literal nested inside another's `${…}`: its
// opening backtick is taken to close the outer one, so a `/*` later in the outer literal's text would
// hide code the same way. A code built by concatenation,
// or taken from a constant whose name is not the code, is not seen; nor is a role named through a
// constant. `within` is the nearest function, method or handler declared above the line, which fits
// this code base's layout (methods and handlers at two spaces, functions at the top level); two
// functions of one name in one file share an entry. Only server/ is read (D-13): shared/ declares the
// codes and their wording and decides nothing.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The access gate's two halves: the only files that refuse with the gate's codes (D-2). */
export const GATE_FILES = ["server/installation/gate.ts", "server/api/gate.ts"];

const RULES = [
  {
    rule: "gate code",
    pattern:
      /["'`](?:not_signed_in|administrator_only|account_changed|access_changed|two_step_setup_required)["'`]|\.(?:not_signed_in|administrator_only|account_changed|access_changed|two_step_setup_required)\b/g,
  },
  {
    rule: "role test",
    pattern: /[!=]==?\s*["'`](?:administrator|standard)["'`]|["'`](?:administrator|standard)["'`]\s*[!=]==?|\bcase\s+["'`](?:administrator|standard)["'`]/g,
  },
  { rule: "live session read", pattern: /\bliveSessionAccount\s*\(/g },
];

/**
 * The uses left outside the gate, each an integrity check or a session function, not an access
 * check (story 1.8, D-7, D-13; orchestrator ruling on spec 5, 2026-12-02). `within` is the function,
 * method or handler the use is written in; `count` the exact number of uses there.
 */
export const ALLOWED = [
  {
    file: "server/api/handlers.ts",
    within: "sessionUse",
    rule: "gate code",
    count: 1,
    reason:
      "The use ping answers signed in only when the ungated recordUse (the session's own function, D-7) found the session live: a session ended between the gate's decision and the record (spec 5 review).",
  },
  {
    file: "server/api/handlers.ts",
    within: "account",
    rule: "gate code",
    count: 1,
    reason: "A consistency check of My account's two gated reads: the profile and the session list must name one account (spec 5).",
  },
  {
    file: "server/installation/accountStore.ts",
    within: "changePassword",
    rule: "gate code",
    count: 2,
    reason:
      "Integrity checks after the gate's decision: the password ticket is bound to the session that made it, and the email the Worker checked the new password against is still the account's (story 1.6, finding 6).",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "accountCheck",
    rule: "gate code",
    count: 1,
    reason: "An integrity check after the gate's decision: the account's email is the one read before the awaits, for which the email key was computed.",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "earlyAdmitted",
    rule: "gate code",
    count: 2,
    reason:
      "Recognises the gate's own not_signed_in, and its access_changed for a session ended by deactivation (story 1.9, D-2, D-12), from an early decision so a completion skips its cryptography and still consumes its ticket; it refuses nothing, and the decision that binds is the gate's in the deciding step.",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "confirmTwoStep",
    rule: "gate code",
    count: 1,
    reason: "An integrity check after the gate's decision: the admitted account is the one whose set-up was decrypted before the awaits.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "liveSessionAccount",
    rule: "live session read",
    count: 1,
    reason: "The live-session read's own definition.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "sessionInfo",
    rule: "live session read",
    count: 1,
    reason: "The public session read (story 1.3): a session function, which answers signed in or out and never refuses.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "recordUse",
    rule: "live session read",
    count: 1,
    reason: "The counted use (story 1.6, D-1): kept ungated so a request the gate then refuses still counts (D-7).",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "endSession",
    rule: "live session read",
    count: 1,
    reason:
      "The sign-out (story 1.3, D-13), the session's own ungated function (D-7): it refuses nothing and always succeeds; the read only tells whether a live session was ended, so one signed_out entry names its account and a repeat writes none (story 1.14, spec 2, D-2).",
  },
];

const SOURCE = /\.(?:ts|mts|mjs|js)$/;

/** Every source file under server/, as `{ file, text }`, `file` relative to site-studio/ with slashes. */
export function serverSources() {
  const found = [];
  const walk = (directory) => {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else if (SOURCE.test(entry.name)) found.push({ file: relative, text: readFileSync(path.join(root, relative), "utf8") });
    }
  };
  walk("server");
  return found.sort((a, b) => a.file.localeCompare(b.file));
}

const NOT_A_NAME = new Set(["if", "for", "while", "switch", "catch", "return", "function", "constructor", "super"]);
const DECLARATIONS = [
  /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/,
  /^(?:export\s+)?(?:const|let)\s+(\w+)\s*=/,
  // A method or handler: at two spaces, its line ending in the parameter list's "(" or the body's "{",
  // so a call statement at two spaces (`  walk(x);`) is not taken for one (review of spec 6).
  /^ {2}(?:(?:private|protected|public|static|readonly|async|get|set|override)\s+)*(\w+)\s*(?:<[^>]*>)?\s*\((?:.*[({])?\s*$/,
];

/** The function, method or handler a line is written in: the nearest declaration above it. */
function enclosingName(lines, index) {
  for (let at = index; at >= 0; at -= 1) {
    for (const declaration of DECLARATIONS) {
      const name = lines[at].match(declaration)?.[1];
      if (name && !NOT_A_NAME.has(name)) return name;
    }
  }
  return "(top level)";
}

/**
 * Each line's code with its comments blanked: block comments (across lines too, or inside one) and
 * `//` lines. Read left to right, so a quoted string or a `//` comment is recognised before a block
 * comment's delimiters: a `/*` inside either opens nothing (PR 19 review round 1). A `//` comment after
 * code is kept, as code. A template literal may run on to later lines; a single or double quote ends
 * with its line.
 */
function codeLines(lines) {
  let inBlock = false;
  let quote = null;
  return lines.map((line) => {
    const startsInString = quote !== null;
    let code = "";
    let at = 0;
    while (at < line.length) {
      if (inBlock) {
        const end = line.indexOf("*/", at);
        if (end < 0) break;
        at = end + 2;
        inBlock = false;
      } else if (quote !== null) {
        const char = line[at];
        const step = char === "\\" ? 2 : 1;
        code += line.slice(at, at + step);
        at += step;
        if (char === quote) quote = null;
      } else if (line.startsWith("//", at)) {
        code += line.slice(at);
        break;
      } else if (line.startsWith("/*", at)) {
        inBlock = true;
        at += 2;
      } else {
        const char = line[at];
        if (char === '"' || char === "'" || char === "`") quote = char;
        code += char;
        at += 1;
      }
    }
    if (quote === '"' || quote === "'") quote = null;
    return !startsInString && code.trim().startsWith("//") ? "" : code;
  });
}

/** The uses of each rule in one file's code, comments left out. */
export function scanFile({ file, text }) {
  const lines = codeLines(text.split(/\r?\n/));
  const hits = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    for (const { rule, pattern } of RULES) {
      for (const _match of line.matchAll(pattern)) hits.push({ file, line: index + 1, within: enclosingName(lines, index), rule, text: trimmed });
    }
  });
  return hits;
}

/**
 * Sweeps the sources: answers every use not in `allowed` (`unlisted`) and every allowed entry whose
 * number of uses differs (`miscounted`, including an entry with none left).
 */
export function sweep(sources, allowed = ALLOWED) {
  const hits = sources.filter(({ file }) => !GATE_FILES.includes(file)).flatMap(scanFile);
  const key = (entry) => `${entry.file}|${entry.within}|${entry.rule}`;
  const listed = new Map(allowed.map((entry) => [key(entry), entry]));
  const unlisted = hits.filter((hit) => !listed.has(key(hit)));
  const miscounted = allowed
    .map((entry) => ({ ...entry, found: hits.filter((hit) => key(hit) === key(entry)) }))
    .filter((entry) => entry.found.length !== entry.count)
    .map(({ file, within, rule, count, found }) => ({ file, within, rule, count, found: found.map((hit) => `${hit.line}: ${hit.text}`) }));
  return { hits, unlisted, miscounted };
}

const describeUnlisted = (unlisted) => unlisted.map((hit) => `${hit.file}:${hit.line} (${hit.within}, ${hit.rule}): ${hit.text}`).join("\n");

/** The sources with `line` inserted into `file` after the first line containing `after` (or before the file's last `}`). */
function planted(sources, file, line, after) {
  return sources.map((source) => {
    if (source.file !== file) return source;
    const lines = source.text.split("\n");
    let at = after === undefined ? lines.map((text) => text.trim()).lastIndexOf("}") : lines.findIndex((text) => text.includes(after)) + 1;
    assert.ok(at > 0, `${file}: nowhere to plant after ${after ?? "the last }"}`);
    lines.splice(at, 0, line);
    return { file, text: lines.join("\n") };
  });
}

describe("no access check outside the gate (story 1.8, D-13; criterion 2; deferred-intake rows 21 and 72)", () => {
  const sources = serverSources();

  it("reads every source file under server/, the two gate files among them, and sweeps all but those two", () => {
    const files = sources.map(({ file }) => file);
    for (const gate of GATE_FILES) assert.ok(files.includes(gate), `${gate} exists`);
    for (const expected of ["server/api/handlers.ts", "server/installation/twoStepStore.ts", "server/project-room/ProjectRoom.ts", "server/update/UpdateHost.ts"]) {
      assert.ok(files.includes(expected), expected);
    }
    assert.ok(files.length > 30, `${files.length} files`);
  });

  it("finds no access check outside the gate but the allowed ones, each named with its reason and its exact number of uses", () => {
    const { unlisted, miscounted } = sweep(sources);
    assert.equal(unlisted.length, 0, `access checks outside the gate:\n${describeUnlisted(unlisted)}`);
    assert.deepEqual(miscounted, []);
    for (const entry of ALLOWED) {
      assert.ok(entry.reason.length > 20, `${entry.file} ${entry.within}: a reason`);
      assert.ok(!GATE_FILES.includes(entry.file), `${entry.file}: the gate files are not swept, so never listed`);
    }
  });

  it("catches a planted administrator_only refusal in a store", () => {
    const { unlisted } = sweep(planted(sources, "server/installation/projectStore.ts", `    throw new OperationRefusal("administrator_only");`));
    assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
    assert.equal(unlisted[0].file, "server/installation/projectStore.ts");
    assert.equal(unlisted[0].rule, "gate code");
  });

  it("catches a planted two_step_setup_required refusal outside the gate, written as a string or read as a property (story 1.11, D-16)", () => {
    for (const line of [`    throw new OperationRefusal("two_step_setup_required");`, `    return refused(REFUSALS.two_step_setup_required);`]) {
      const { unlisted } = sweep(planted(sources, "server/installation/twoStepStore.ts", line));
      assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
      assert.equal(unlisted[0].rule, "gate code");
    }
  });

  it("catches a planted liveSessionAccount( call in a handler", () => {
    const { unlisted } = sweep(
      planted(sources, "server/api/handlers.ts", `    const live = signIn.liveSessionAccount(null, Date.now());`, "async twoStepState("),
    );
    assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
    assert.deepEqual([unlisted[0].file, unlisted[0].within, unlisted[0].rule], ["server/api/handlers.ts", "twoStepState", "live session read"]);
  });

  it("catches a planted role === \"administrator\" test, and one written the other way round", () => {
    for (const line of [`    if (account.role === "administrator") return;`, `    if ("standard" !== role) return;`]) {
      const { unlisted } = sweep(planted(sources, "server/installation/invitationStore.ts", line));
      assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
      assert.equal(unlisted[0].rule, "role test");
    }
  });

  it("catches a refusal kept in a variable, refused(…) and refusalResponse(…), and a new folder's file", () => {
    const extra = [
      { file: "server/project-room/planted.ts", text: `export function x() {\n  const code = "access_changed";\n  return code;\n}\n` },
      { file: "server/api/planted.ts", text: `export function y() {\n  return refused('not_signed_in');\n}\nexport const z = () => refusalResponse(\`account_changed\`);\n` },
    ];
    const { unlisted } = sweep([...sources, ...extra]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.file, hit.within, hit.rule]),
      [
        ["server/project-room/planted.ts", "x", "gate code"],
        ["server/api/planted.ts", "y", "gate code"],
        ["server/api/planted.ts", "z", "gate code"],
      ],
    );
  });

  it("catches one more check inside an allowed function, and an allowed use that is gone", () => {
    const more = sweep(planted(sources, "server/installation/twoStepStore.ts", `    if (!before) throw new OperationRefusal("not_signed_in");`, "async confirmTwoStep("));
    assert.equal(more.unlisted.length, 0);
    assert.deepEqual(
      more.miscounted.map(({ within, count, found }) => [within, count, found.length]),
      [["confirmTwoStep", 1, 2]],
    );
    const gone = sweep(sources, [...ALLOWED, { file: "server/installation/twoStepStore.ts", within: "turnOffTwoStep", rule: "gate code", count: 1, reason: "stale" }]);
    assert.deepEqual(
      gone.miscounted.map(({ within, found }) => [within, found.length]),
      [["turnOffTwoStep", 0]],
    );
  });

  it("does not read comments, but reads code after a block comment on its line, and code after a block comment ends", () => {
    const { hits } = sweep([{ file: "server/api/commented.ts", text: `// refused("not_signed_in")\n/* "administrator_only"\n * role === "administrator"\n */\nconst a = 1; /* "access_changed" */\n` }]);
    assert.deepEqual(hits, []);
    const read = sweep([
      {
        file: "server/api/commented.ts",
        text: `function f() {\n  /* x */ throw new OperationRefusal("not_signed_in");\n  /* a\n   b */ return refused("access_changed");\n}\n`,
      },
    ]);
    assert.deepEqual(
      read.unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [
        [2, "f", "gate code"],
        [4, "f", "gate code"],
      ],
    );
  });

  it("does not take a /* in a // comment or a string for a block comment, so the code after it is read (PR 19 review round 1)", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/slash-star.ts",
        text: [
          "// Matches paths like /api/* only.",
          "function g() {",
          '  throw new OperationRefusal("administrator_only");',
          "}",
          "function h() {",
          '  const glob = "/api/*"; // and a /* here',
          "  const tail = `/*",
          "  ` + '/*';",
          '  return refused("access_changed");',
          "}",
          "/* a real",
          '   "not_signed_in" block */',
          "function k() {",
          '  return refused("account_changed");',
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [
        [3, "g", "gate code"],
        [9, "h", "gate code"],
        [14, "k", "gate code"],
      ],
    );
  });

  it("keeps a string open past an escaped quote and the other kind of quote, and never blanks a template literal's line that starts with //", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/quotes.ts",
        text: [
          "function m() {",
          `  const a = "say \\"/*\\" now"; const b = "it's /*";`,
          "  const c = `one",
          '// two ${"x"}`; return refused("not_signed_in");',
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [[4, "m", "gate code"]],
    );
  });

  it("catches a gate code read as a property, and credits a use to its function, not to a call statement above it", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/planted-property.ts",
        text: `function outer() {\n  walk(x);\n  return refusalResponse(REFUSALS.administrator_only);\n}\n`,
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.within, hit.rule]),
      [["outer", "gate code"]],
    );
  });
});
