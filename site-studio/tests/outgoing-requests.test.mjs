// The server's outgoing requests (story 1.17, spec 2; D-1, D-2, D-18; criterion 23): a source sweep.
// - `server/email/sender.ts` holds the only `fetch` on an outside address under server/ and shared/, which
//   are both built into the Worker. Every other use
//   is one of the calls to the app's own files or to an object, or an object's own entry, listed here
//   with their exact number, so a new one fails; no other way out (EventSource, a Node client) is named.
// - `server/email/smtp.ts` alone names the socket module, once (story 1.18, build 1b; D-24).
// - No test names a mail server but this machine or a name that cannot exist (story 1.18, D-17), also where a
//   browser test fills one in.
// - The services' two addresses are written once each, in their adapters, and no other `https:` address
//   is written in server/email/.
// - No host configuration, deploy script or package script names EMAIL_STAND_IN, so no installation's
//   messages can be sent elsewhere by one.
// Comments are not read. The sweep reads text, so a `fetch` reached through another name is not seen.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** What a browser run leaves, git-ignored. A run, or tests/browser-serve.test.mjs beside this file, may remove it at any time. */
const RUN_STATE = "browser-tests/.local";

/**
 * Every file under a folder, as [relative path, text]. RUN_STATE is not entered at all, neither listed nor read,
 * since what is in it may vanish between the two (story 1.19, build 14). A test gives its own `base`, `list` and `read`.
 */
function files(folder, options = {}) {
  const { base = root, list = readdirSync, read = readFileSync } = options;
  return list(path.join(base, folder), { withFileTypes: true }).flatMap((entry) => {
    const name = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return name === RUN_STATE ? [] : files(name, options);
    return entry.isFile() ? [[name, read(path.join(base, name), "utf8")]] : [];
  });
}

const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const SERVER = files("server").map(([name, text]) => [name, code(text)]);
/** Everything built into the Worker from this repository. */
const WORKER = [...SERVER, ...files("shared").map(([name, text]) => [name, code(text)])];

/** Every use of `fetch` as a call or a definition, as "file: use" with its receiver, in order. */
const fetches = (sources) => sources.flatMap(([name, text]) => [...text.matchAll(/(?:[\w$.]+\.|\basync )?\bfetch(?:\(|: ?\()/g)].map((use) => `${name}: ${use[0]}`)).sort();

/** The uses that stay inside the installation, then the one that leaves it. */
const ALLOWED = [
  "server/assets.ts: env.ASSETS.fetch(",
  "server/assets.ts: env.ASSETS.fetch(",
  "server/assets.ts: env.ASSETS.fetch(",
  "server/assets.ts: env.ASSETS.fetch(",
  // The sender's own step, through the `fetch` it was given, the type of that `fetch`, and the one real call.
  "server/email/sender.ts: fetch(",
  "server/email/sender.ts: fetch: (",
  "server/email/sender.ts: fetch: (",
  "server/email/sender.ts: outside.fetch(",
  // The Worker's entry, an object's entry and the one call to an object.
  "server/index.ts: fetch: (",
  "server/objects/ObjectBase.ts: async fetch(",
  "server/objects/call.ts: stub.fetch(",
].sort();

const OTHER_WAYS_OUT = /\bnew WebSocket\b|\bEventSource\b|\bXMLHttpRequest\b|\bnode:(?:https?|net|tls|dgram)\b|\bsendBeacon\b/;

describe("the reading itself (story 1.19, build 14)", () => {
  it("does not enter browser-tests/.local/, whose files another test or a browser run may remove meanwhile", (context) => {
    const base = mkdtempSync(path.join(tmpdir(), "outgoing-requests-"));
    context.after(() => rmSync(base, { recursive: true, force: true }));
    mkdirSync(path.join(base, "browser-tests", ".local", "chromium"), { recursive: true });
    mkdirSync(path.join(base, "browser-tests", "parts"));
    writeFileSync(path.join(base, "browser-tests", ".local", "chromium", ".dev.vars"), "left by a run");
    writeFileSync(path.join(base, "browser-tests", "a.spec.mjs"), "a");
    writeFileSync(path.join(base, "browser-tests", "parts", "b.mjs"), "b");
    /** Every path listed or read, relative to `base`. */
    const met = [];
    const meet = (full) => met.push(path.relative(base, full).split(path.sep).join("/"));
    const found = files("browser-tests", {
      base,
      list: (folder, options) => {
        const entries = readdirSync(folder, options);
        for (const entry of entries) meet(path.join(entry.parentPath, entry.name));
        return entries;
      },
      read: (full, encoding) => {
        meet(full);
        return readFileSync(full, encoding);
      },
    });
    assert.deepEqual(met.filter((name) => name.startsWith("browser-tests/.local/")), []);
    // The control: it stood there to be entered, and everything else is read.
    assert.ok(met.includes("browser-tests/.local"));
    assert.deepEqual(found.sort(), [["browser-tests/a.spec.mjs", "a"], ["browser-tests/parts/b.mjs", "b"]]);
  });
});

describe("the one outside fetch (D-2)", () => {
  it("is in server/email/sender.ts, every other fetch staying inside the installation", () => {
    assert.ok(WORKER.some(([name]) => name === "shared/routes.ts"));
    assert.deepEqual(fetches(WORKER), ALLOWED);
    const sender = SERVER.find(([name]) => name === "server/email/sender.ts")[1];
    assert.equal(sender.match(/(?<![.\w])fetch\(/g).length, 1);
    assert.match(sender, /redirect: "manual"/);
  });

  it("would catch another one", () => {
    const planted = [...WORKER, ["shared/x.ts", "await fetch(url);"], ["server/installation/emailStore.ts", 'await fetch("https://mail.example.test");'], ["server/api/x.ts", "await globalThis.fetch(url);"]];
    assert.equal(fetches(planted).length, ALLOWED.length + 3);
  });

  it("is the only way out but the mail server's socket: no other client is named under server/ or shared/", () => {
    assert.deepEqual(WORKER.filter(([, text]) => OTHER_WAYS_OUT.test(text)).map(([name]) => name), []);
  });
});

describe("the one outgoing socket (story 1.18, D-24)", () => {
  const sockets = (sources) => sources.flatMap(([name, text]) => [...text.matchAll(/\bcloudflare:sockets\b/g)].map(() => name));

  it("is in server/email/smtp.ts, which names the socket module once", () => {
    assert.deepEqual(sockets(WORKER), ["server/email/smtp.ts"]);
    const smtp = SERVER.find(([name]) => name === "server/email/smtp.ts")[1];
    assert.match(smtp, /^import \{ connect \} from "cloudflare:sockets";$/m);
    assert.equal(smtp.match(/(?<![.\w])connect\(/g).length, 1);
  });

  /** Every use of the opened socket's two names, as "file: use", in order. */
  const opens = (sources) => sources.flatMap(([name, text]) => [...text.matchAll(/\bopenSocket\b|(?:[\w$]+\.)*\bconnect\(/g)].map((use) => `${name}: ${use[0]}`)).sort();
  const OPENS = [
    // The import, and the real outside's `connect`.
    "server/email/sender.ts: openSocket",
    "server/email/sender.ts: openSocket",
    // The definition, the one real call, and the conversation's own step through the `connect` it was given.
    "server/email/smtp.ts: connect(",
    "server/email/smtp.ts: openSocket",
    "server/email/smtp.ts: outside.connect(",
  ];

  it("is opened by the conversation alone", () => {
    assert.deepEqual(opens(WORKER), OPENS);
    const planted = [["server/x.ts", "REAL_OUTSIDE.connect(address, options);"], ["server/y.ts", "openSocket(address, options);"], ["shared/x.ts", "email.outside.connect(address, options);"]];
    assert.equal(opens([...WORKER, ...planted]).length, OPENS.length + 3);
  });

  it("would catch another one", () => {
    const planted = [...WORKER, ["server/x.ts", 'import { connect } from "cloudflare:sockets";'], ["shared/x.ts", 'await import("cloudflare:sockets");']];
    assert.equal(sockets(planted).length, 3);
  });
});

describe("the mail servers the tests name (story 1.18, D-17)", () => {
  // `cloudflare`, `selfhost` and null are the settings read's word for the kind of host (D-15), not a mail server.
  const ONLY_HERE = /^(?:null|(["'])(?:cloudflare|selfhost|localhost|127\.0\.0\.\d{1,3}|[a-z0-9.:-]+\.(?:invalid|test))\1)$/;
  /**
   * Every value given to `host` in the test files that name SMTP, as written: after `host:`, `"host":` or
   * `host =`. A shorthand `{ host }` has no value to read, so it stands as itself.
   */
  const hosts = (sources) => sources.filter(([, text]) => /smtp/i.test(text)).flatMap(([name, text]) => [...text.matchAll(/\bhost["'\]]*\s*(?::|=(?![=>]))\s*([^,;})\r\n]*)|[{,]\s*(host)\s*(?=[,}])/g)].map((use) => [name, (use[1] ?? use[2]).trim()]));
  const elsewhere = (sources) => hosts(sources).filter(([, host]) => !ONLY_HERE.test(host));
  // This file's own planted values are not read.
  const TESTS = ["tests", "server-tests", "browser-tests"].flatMap((folder) => files(folder)).filter(([name]) => name !== "tests/outgoing-requests.test.mjs").map(([name, text]) => [name, code(text)]);

  it("are this machine or a name that cannot exist", () => {
    assert.ok(hosts(TESTS).some(([name]) => name === "server-tests/smtp.test.ts"));
    assert.deepEqual(elsewhere(TESTS), []);
  });

  it("would catch any other, and a value it cannot read", () => {
    const planted = ['"mail.example.com"', '"10.0.0.1"', '"localhost.example.com"', "name", '`${name}.test`'].map((host) => ["x.test.ts", `sendBySmtp({ host: ${host}, port: 465 })`]);
    planted.push(...["smtp({ host })", "smtp({ port, host, user })", 'smtp({ "host": "mail.example.com" })', 'smtp(details); details.host = "mail.example.com";', 'smtp(details); details["host"] = name;'].map((text) => ["x.test.ts", text]));
    for (const one of planted) assert.equal(elsewhere([one]).length, 1, one[1]);
    assert.deepEqual(elsewhere([["x.test.ts", 'smtp({ host: "no-such.invalid" }, { host: "127.0.0.2" })']]), []);
  });
});

describe("the mail server a browser test fills in (story 1.18, whole-story review, finding 10)", () => {
  // What it reads: the text written in `serverField(page).fill(...)` or `getByLabel("Mail server"...).fill(...)`, also
  // with `pressSequentially`, and the values in a table row that begins with `serverField` (`[serverField,
  // "mail.invalid"]`, as the loop that calls `field(page).fill(other)` has it), the page's other fields and
  // sentences left out. It fails on a value held in a variable or a template. What it cannot see: the field under
  // another name, and a `fill` that is not directly after the field.
  const FILLED = /(?:\bserverField\(\w+\)|\bgetByLabel\(\s*["']Mail server["'][^)]*\))\s*\.(?:fill|pressSequentially)\(\s*([^)]*?)\s*\)/g;
  const ROW = /\[\s*(?:["'][\w ]+["']\s*,\s*)?serverField\b((?:"[^"\r\n]*"|'[^'\r\n]*'|`[^`]*`|[^\]"'`])*)\]/g;
  const VALUE = /"[^"\r\n]*"|'[^'\r\n]*'|`[^`]*`|[^\s,"'`][^,"'`]*/g;
  const NO_HOST = /^(?:\w+Field|saveButton|[A-Z]+_BOUNDS)$/;
  /** A host as the tests may write it: this machine or a name that cannot exist, in any case, with spaces around. */
  const HOST = /^(?:localhost|127\.0\.0\.\d{1,3}|\[?::1\]?|[a-z0-9.-]+\.(?:invalid|test))$/;
  /** The one value that is not a host on purpose: the test of a malformed one. Only in this file, only this text. */
  const MALFORMED = [["browser-tests/email-smtp.spec.mjs", "https://mail.invalid/"]];
  const values = (sources) =>
    sources.flatMap(([name, text]) => [
      ...[...text.matchAll(FILLED)].map((use) => [name, use[1]]),
      ...[...text.matchAll(ROW)].flatMap((row) => (row[1].match(VALUE) ?? []).map((value) => value.trim()).filter((value) => !NO_HOST.test(value)).map((value) => [name, value])),
    ]);
  const readable = ([name, written]) => {
    const quoted = /^(["'`])(.*)\1$/s.exec(written);
    if (quoted === null || (quoted[1] === "`" && quoted[2].includes("${"))) return false;
    return HOST.test(quoted[2].trim().toLowerCase()) || MALFORMED.some(([file, value]) => file === name && value === quoted[2]);
  };
  const elsewhere = (sources) => values(sources).filter((one) => !readable(one));
  const SPECS = files("browser-tests").map(([name, text]) => [name, code(text)]);

  it("is this machine or a name that cannot exist, and the sweep finds the places used today", () => {
    const found = values(SPECS);
    for (const expected of ["localhost", "typed.invalid", "mail.invalid", " LocalHost ", "https://mail.invalid/"]) {
      assert.ok(found.some(([name, written]) => name === "browser-tests/email-smtp.spec.mjs" && written.slice(1, -1) === expected), expected);
    }
    assert.ok(found.length >= 6, `${found.length} values found`);
    assert.deepEqual(elsewhere(SPECS), []);
  });

  it("would catch a real-looking host and a value it cannot read, and lets the malformed one through only where it stands", () => {
    const planted = [
      'await serverField(page).fill("mail.example.com");',
      'await group(page).getByLabel("Mail server", { exact: true }).fill("10.0.0.1");',
      'for (const [field, other] of [[serverField, "smtp.example.com", "localhost"]]) {}',
      "await serverField(page).fill(name);",
      "await serverField(page).fill(`${name}.test`);",
      'await serverField(page).fill("https://mail.invalid/");',
      'await serverField(page).pressSequentially("mail.example.com");',
      "for (const [field, other] of [[serverField, HOST]]) {}",
      '[serverField,\n  "smtp.example.com",\n]',
      '[serverField, "[::1]", "smtp.example.com"]',
    ];
    for (const text of planted) assert.equal(elsewhere([["browser-tests/x.spec.mjs", text]]).length, 1, text);
    assert.deepEqual(elsewhere([["browser-tests/x.spec.mjs", 'await serverField(page).fill("a.invalid"); await serverField(page).fill(" LocalHost "); [serverField, "127.0.0.1", "b.test"]']]), []);
    assert.deepEqual(elsewhere([["browser-tests/email-smtp.spec.mjs", 'await serverField(page).fill("https://mail.invalid/");']]), []);
  });
});

describe("the fixed addresses (D-1)", () => {
  it("are written once each, in their adapters, and nothing else in server/email/ writes one", () => {
    const written = SERVER.flatMap(([name, text]) => [...text.matchAll(/https?:\/\/[a-z0-9-]+\.[a-z0-9./-]*/gi)].map((address) => [name, address[0]]));
    const emails = written.filter(([name, address]) => name.startsWith("server/email/") || /resend|postmark/.test(address));
    assert.deepEqual(emails.sort(), [
      ["server/email/postmark.ts", "https://api.postmarkapp.com/email"],
      ["server/email/resend.ts", "https://api.resend.com/emails"],
    ]);
  });
});

describe("EMAIL_STAND_IN (D-18)", () => {
  it("is named by no host configuration, deploy script or package script", () => {
    const hosting = [...files("deploy"), ...files("scripts"), ...files(".openai"), ...files("worker"), ["package.json", readFileSync(path.join(root, "package.json"), "utf8")]];
    for (const expected of ["deploy/cloudflare/wrangler.jsonc", "deploy/selfhost/config.capnp", "scripts/deploy-cloudflare.mjs", "package.json"]) {
      assert.ok(hosting.some(([name]) => name === expected), expected);
    }
    assert.deepEqual(hosting.filter(([, text]) => text.includes("EMAIL_STAND_IN")).map(([name]) => name), []);
    // The control: the name is the one the server reads.
    assert.ok(SERVER.some(([name, text]) => name === "server/env.ts" && text.includes("EMAIL_STAND_IN")));
  });
});
