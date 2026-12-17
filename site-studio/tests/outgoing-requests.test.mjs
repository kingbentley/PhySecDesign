// The server's outgoing requests (story 1.17, spec 2; D-1, D-2, D-18; criterion 23): a source sweep.
// - `server/email/sender.ts` holds the only `fetch` on an outside address under server/ and shared/, which
//   are both built into the Worker. Every other use
//   is one of the calls to the app's own files or to an object, or an object's own entry, listed here
//   with their exact number, so a new one fails; no other way out (a socket, EventSource) is named.
// - The services' two addresses are written once each, in their adapters, and no other `https:` address
//   is written in server/email/.
// - No host configuration, deploy script or package script names EMAIL_STAND_IN, so no installation's
//   messages can be sent elsewhere by one.
// Comments are not read. The sweep reads text, so a `fetch` reached through another name is not seen.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Every file under a folder, as [relative path, text]. */
function files(folder) {
  return readdirSync(path.join(root, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name))
    .map((full) => [path.relative(root, full).split(path.sep).join("/"), readFileSync(full, "utf8")]);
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

const OTHER_WAYS_OUT = /\bnew WebSocket\b|\bEventSource\b|\bcloudflare:sockets\b|\bXMLHttpRequest\b|\bnode:(?:https?|net|tls|dgram)\b|\bsendBeacon\b/;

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

  it("is the only way out: no socket or other client is named under server/ or shared/", () => {
    assert.deepEqual(WORKER.filter(([, text]) => OTHER_WAYS_OUT.test(text)).map(([name]) => name), []);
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
