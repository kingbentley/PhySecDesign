// The rules of the self-hosted web server (story 2.21, part 2), without Docker: the settings, the checks of the
// operator's files, what happens to a renewed pair, the start with a stand-in for Caddy, and what the delivered
// Caddyfile and Compose files say. The image itself is checked by `npm run smoke:selfhost-image -- https`.
// Every key and certificate is made for the run.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync, X509Certificate } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { caddyEnvironment, TLS_FILE, writePair } from "../deploy/selfhost/web/caddy.mjs";
import { checkPair, readPair } from "../deploy/selfhost/web/certificate.mjs";
import { fault, LINES } from "../deploy/selfhost/web/lines.mjs";
import { runWeb } from "../deploy/selfhost/web/run.mjs";
import { readWebSettings } from "../deploy/selfhost/web/settings.mjs";
import { timeLine, watchCertificate } from "../deploy/selfhost/web/watch.mjs";
import { REFUSALS, refusalBody } from "../shared/refusal.ts";

const selfhost = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "deploy", "selfhost");
const HOST = "a.example.test";
const DAY = 24 * 60 * 60 * 1000;
const noOpenssl = spawnSync("openssl", ["version"]).status !== 0 && "needs openssl";

let work;
/** Certificates of this run by name: `{ certificate, key }` as text. */
const made = {};
let authority;

const openssl = (...args) => execFileSync("openssl", args, { cwd: work, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, OPENSSL_CONF: path.join(work, "openssl.cnf") } });
const file = (name) => readFileSync(path.join(work, name), "utf8");

function newKey(type, options) {
  return generateKeyPairSync(type, options).privateKey.export({ type: "pkcs8", format: "pem" });
}

/** A certificate for `names` with `key`, signed by the test authority. */
function issue(name, names, { key = newKey("ec", { namedCurve: "P-256" }), days = 30, commonName = "server" } = {}) {
  writeFileSync(path.join(work, `${name}.key`), key);
  writeFileSync(path.join(work, `${name}.ext`), `${names ? `subjectAltName=${names}\n` : ""}extendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n`);
  openssl("req", "-new", "-config", "openssl.cnf", "-key", `${name}.key`, "-out", `${name}.csr`, "-subj", `/CN=${commonName}`);
  openssl("x509", "-req", "-in", `${name}.csr`, "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial", "-days", String(days), "-extfile", `${name}.ext`, "-out", `${name}.crt`);
  made[name] = { certificate: file(`${name}.crt`), key };
  return made[name];
}

before(() => {
  if (noOpenssl) return;
  work = mkdtempSync(path.join(tmpdir(), "selfhost-web-ca-"));
  writeFileSync(path.join(work, "openssl.cnf"), "[req]\ndistinguished_name=name\nprompt=no\n[name]\n[authority]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n");
  writeFileSync(path.join(work, "ca.key"), newKey("ec", { namedCurve: "P-256" }));
  openssl("req", "-x509", "-new", "-config", "openssl.cnf", "-extensions", "authority", "-key", "ca.key", "-out", "ca.crt", "-days", "30", "-subj", "/CN=Site Studio test authority");
  authority = file("ca.crt");
  issue("good", `DNS:${HOST}`);
  issue("renewed", `DNS:${HOST}`);
  issue("other", "DNS:b.example.test", { commonName: HOST });
  issue("nameOnly", null, { commonName: HOST });
  issue("wildcard", "DNS:*.example.test");
  issue("partial", "DNS:a*.example.test");
  issue("rsa", `DNS:${HOST}`, { key: newKey("rsa", { modulusLength: 2048 }) });
  issue("ed25519", `DNS:${HOST}`, { key: newKey("ed25519") });
  issue("p384", `DNS:${HOST}`, { key: newKey("ec", { namedCurve: "P-384" }) });
  issue("secp256k1", `DNS:${HOST}`, { key: newKey("ec", { namedCurve: "secp256k1" }) });
  issue("short", `DNS:${HOST}`, { days: 1 });
});
after(() => work && rmSync(work, { recursive: true, force: true }));

function folder(t) {
  const made_ = mkdtempSync(path.join(tmpdir(), "selfhost-web-"));
  t.after(() => rmSync(made_, { recursive: true, force: true }));
  return made_;
}

/** A certificates folder that holds `certificate` and `key` (a text, or nothing). */
function certificates(t, { certificate, key }) {
  const at = folder(t);
  if (certificate !== undefined) writeFileSync(path.join(at, "certificate.pem"), certificate);
  if (key !== undefined) writeFileSync(path.join(at, "private-key.pem"), key);
  return at;
}

const judge = (t, files, host = HOST) => checkPair(readPair(certificates(t, files)), host);
const why = (result) => `${result.ok ? "ok" : `${result.file}: ${result.fault}`}`;
/** No line may hold a piece of a key: any 24 characters of its base64. */
function holdsNoKey(text, key) {
  const body = String(key).replace(/-----[^\n]*-----|\s/g, "");
  for (let at = 0; at + 24 <= body.length; at += 8) assert.ok(!text.includes(body.slice(at, at + 24)), "a line holds key material");
}

describe("the web server's settings", () => {
  test("files is the one way in this version, and nothing changes to the other by itself", () => {
    assert.deepEqual(readWebSettings({ SITE_HOST: "A.Example.Test", CERTIFICATES: "files" }), { ok: true, settings: { host: HOST, port: 443, authority: HOST } });
    assert.equal(readWebSettings({ SITE_HOST: HOST, CERTIFICATES: "files", HTTPS_PORT: "9443" }).settings.authority, `${HOST}:9443`);
    for (const certificates_ of [undefined, "", "automatic", "Files", "files "]) {
      const read = readWebSettings({ SITE_HOST: HOST, CERTIFICATES: certificates_ });
      assert.equal(read.setting, "CERTIFICATES", String(certificates_));
    }
    assert.match(readWebSettings({ SITE_HOST: HOST }).problem, /not in this version.*files.*certificate\.pem.*private-key\.pem/);
  });

  test("a host name or port of a wrong form is refused", () => {
    for (const host of [undefined, "", "https://a.example", "a.example:443", "*.example", "10.0.0.1", "a.example.", 'a.example"} {']) {
      assert.equal(readWebSettings({ SITE_HOST: host, CERTIFICATES: "files" }).setting, "SITE_HOST", String(host));
    }
    assert.equal(readWebSettings({ SITE_HOST: HOST, CERTIFICATES: "files", HTTPS_PORT: "443}" }).setting, "HTTPS_PORT");
  });
});

describe("the operator's files", { skip: noOpenssl }, () => {
  test("a pair for the host name is taken, with its chain, with each usual kind of key", (t) => {
    for (const name of ["good", "rsa", "p384", "wildcard"]) {
      const { certificate, key } = made[name];
      const result = judge(t, { certificate: certificate + authority, key });
      assert.equal(why(result), "ok", name);
      assert.equal(result.leaf.serial, new X509Certificate(certificate).serialNumber);
    }
    // As openssl and others write them: the curve's parameters before the key, both in one file, CRLF.
    const parameters = "-----BEGIN EC PARAMETERS-----\nBggqhkjOPQMBBw==\n-----END EC PARAMETERS-----\n";
    assert.equal(why(judge(t, { certificate: made.good.certificate, key: parameters + made.good.key })), "ok");
    assert.equal(why(judge(t, { certificate: made.good.key + made.good.certificate, key: made.good.key + made.good.certificate })), "ok");
    assert.equal(why(judge(t, { certificate: made.good.certificate.replace(/\n/g, "\r\n"), key: made.good.key.replace(/\n/g, "\r\n") })), "ok");
  });

  test("the name is read from the subject alternative names, and a wildcard stands for one label", (t) => {
    assert.equal(why(judge(t, made.other)), "certificate.pem: another_name", "the common name alone does not count");
    assert.equal(why(judge(t, made.nameOnly)), "certificate.pem: another_name");
    assert.equal(why(judge(t, made.wildcard, "b.example.test")), "ok");
    for (const host of ["example.test", "b.a.example.test"]) assert.equal(why(judge(t, made.wildcard, host)), "certificate.pem: another_name", host);
    assert.equal(why(judge(t, made.partial, "ab.example.test")), "certificate.pem: another_name");
  });

  test("each thing that does not fit names its file and its fault", (t) => {
    const { certificate, key } = made.good;
    const encrypted = execFileSync("openssl", ["pkey", "-aes256", "-passout", "pass:for-this-run"], { input: key }).toString();
    const traditional = encrypted.replace("-----BEGIN ENCRYPTED PRIVATE KEY-----", "-----BEGIN EC PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED").replace("END ENCRYPTED", "END EC");
    const cases = [
      [{ key }, "certificate.pem: missing"],
      [{ certificate }, "private-key.pem: missing"],
      [{ certificate: "", key }, "certificate.pem: no_certificate"],
      [{ certificate: "not a certificate\n", key }, "certificate.pem: no_certificate"],
      [{ certificate: new X509Certificate(certificate).raw, key }, "certificate.pem: no_certificate"],
      [{ certificate: "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n", key }, "certificate.pem: bad_certificate"],
      [{ certificate: certificate + "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n", key }, "certificate.pem: bad_certificate"],
      [{ certificate, key: "" }, "private-key.pem: no_key"],
      [{ certificate, key: certificate }, "private-key.pem: no_key"],
      [{ certificate, key: encrypted }, "private-key.pem: encrypted"],
      [{ certificate, key: traditional }, "private-key.pem: encrypted"],
      [{ certificate, key: "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n" }, "private-key.pem: bad_key"],
      [made.secp256k1, "private-key.pem: unsupported_key"],
      // Browsers built on Chromium cannot open a site with such a certificate.
      [made.ed25519, "private-key.pem: unsupported_key"],
      [{ certificate, key: made.renewed.key }, "private-key.pem: another_key"],
      [{ certificate: authority + certificate, key }, "certificate.pem: wrong_order"],
    ];
    for (const [files, expected] of cases) {
      const result = judge(t, files);
      assert.equal(why(result), expected);
      const line = LINES.refused(result, HOST);
      assert.ok(line.startsWith(`The web server did not start, and serves nothing. certificates/${expected.split(":")[0]} `), line);
      for (const secret of [key, made.renewed.key, made.secp256k1.key, made.ed25519.key, encrypted]) holdsNoKey(line, secret);
      assert.doesNotMatch(line, /ed25519/i);
    }
    assert.match(LINES.refused(judge(t, made.other), HOST), new RegExp(`certificate\\.pem is not for ${HOST.replace(/\./g, "\\.")}`));
  });

  test("a folder, a huge file and a link out of the folder are named as that", (t) => {
    const at = certificates(t, { key: made.good.key });
    mkdirSync(path.join(at, "certificate.pem"));
    assert.equal(why(checkPair(readPair(at), HOST)), "certificate.pem: not_a_file");
    rmSync(path.join(at, "certificate.pem"), { recursive: true });
    writeFileSync(path.join(at, "certificate.pem"), Buffer.alloc(1024 * 1024 + 1, 65));
    assert.equal(why(checkPair(readPair(at), HOST)), "certificate.pem: too_large");
    if (process.platform === "win32") return;
    rmSync(path.join(at, "certificate.pem"));
    symlinkSync("../nowhere/fullchain.pem", path.join(at, "certificate.pem"));
    assert.equal(why(checkPair(readPair(at), HOST)), "certificate.pem: link_outside");
  });

  test("a file the user may not read says which user must, and never to open the key to everybody", { skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a file can be closed to" }, (t) => {
    const at = certificates(t, made.good);
    chmodSync(path.join(at, "private-key.pem"), 0);
    const result = checkPair(readPair(at), HOST);
    assert.equal(why(result), "private-key.pem: not_readable");
  });

  test("the lines for a file that cannot be read give the command, without reading rights for everybody on the key", () => {
    const key = fault({ file: "private-key.pem", fault: "not_readable" }, HOST);
    assert.match(key, /user 65532.*sudo chown 65532 certificates\/private-key\.pem && sudo chmod 400 certificates\/private-key\.pem/);
    assert.doesNotMatch(key, /chmod [0-7]*[0-7][4-7][0-7]? certificates\/private-key|chmod [0-7]*[0-7][0-7][4-7] certificates\/private-key|644|a\+r|o\+r/);
    assert.match(fault({ file: "certificate.pem", fault: "not_readable" }, HOST), /user 65532.*chmod 644 certificates\/certificate\.pem/);
  });

  test("the digest changes with either file, and with its fault", (t) => {
    const at = certificates(t, made.good);
    const first = readPair(at).digest;
    assert.equal(readPair(at).digest, first);
    writeFileSync(path.join(at, "private-key.pem"), made.renewed.key);
    const second = readPair(at).digest;
    rmSync(path.join(at, "private-key.pem"));
    assert.equal(new Set([first, second, readPair(at).digest]).size, 3);
  });
});

test("the line about a certificate's time: none, from 14 days before, after it, and before it holds", () => {
  const leaf = { notBefore: 100 * DAY, notAfter: 200 * DAY };
  assert.equal(timeLine(leaf, 100 * DAY), null);
  assert.equal(timeLine(leaf, 186 * DAY - 1), null);
  assert.equal(timeLine(leaf, 186 * DAY), LINES.expiresSoon(leaf.notAfter));
  assert.equal(timeLine(leaf, 200 * DAY - 1), LINES.expiresSoon(leaf.notAfter));
  assert.equal(timeLine(leaf, 200 * DAY), LINES.expired(leaf.notAfter));
  assert.equal(timeLine(leaf, 100 * DAY - 1), LINES.notYetValid(leaf.notBefore));
});

/** A watch over files that the test sets: `set(digest, leaf | fault)`, then `look()`. */
function watched({ notAfter = 100 * DAY } = {}) {
  const at = { now: 10 * DAY, pair: { digest: "first" }, results: { first: { ok: true, leaf: { notBefore: 0, notAfter, serial: "01" } } }, taken: "shown", said: [], installed: [] };
  const watch = watchCertificate({
    first: { digest: "first", leaf: at.results.first.leaf },
    read: () => at.pair,
    check: (pair) => at.results[pair.digest],
    install: async (pair) => {
      at.installed.push(pair.digest);
      return at.taken;
    },
    say: (line) => at.said.push(line),
    now: () => at.now,
    host: HOST,
  });
  const set = (digest, result) => {
    at.pair = { digest };
    if (result) at.results[digest] = result;
  };
  const look = async (times = 1) => {
    for (let time = 0; time < times; time += 1) await watch.look();
  };
  return { at, set, look, start: watch.start };
}
const holds = (serial, { notBefore = 0, notAfter = 200 * DAY } = {}) => ({ ok: true, leaf: { serial, notBefore, notAfter } });
const BROKEN = { ok: false, file: "private-key.pem", fault: "another_key" };

describe("a renewed pair", () => {
  test("that passes the checks is taken at the first look, once", async () => {
    const { at, set, look } = watched();
    await look();
    set("second", holds("02"));
    await look(3);
    assert.deepEqual(at.installed, ["second"]);
    assert.deepEqual(at.said, [LINES.inUse(at.results.second.leaf)]);
  });

  test("that fails them is never given to the server; the line comes once, at the second look that finds it", async () => {
    const { at, set, look } = watched();
    set("broken", BROKEN);
    await look();
    assert.deepEqual(at.said, [], "a renewal may be half written");
    await look(4);
    assert.deepEqual(at.installed, []);
    assert.deepEqual(at.said, [LINES.kept(BROKEN, HOST)]);
    assert.match(at.said[0], /certificate in use stays.*certificates\/private-key\.pem is not the key/);
  });

  test("that is half written for one look says nothing, and is taken once whole", async () => {
    const { at, set, look } = watched();
    set("half", BROKEN);
    await look();
    set("second", holds("02"));
    await look();
    assert.deepEqual(at.installed, ["second"]);
    assert.equal(at.said.length, 1);
  });

  test("said again when it comes back after the pair in use was put back", async () => {
    const { at, set, look } = watched();
    set("broken", BROKEN);
    await look(2);
    set("first");
    await look();
    set("broken");
    await look(2);
    assert.equal(at.said.filter((line) => line.startsWith("The certificate in use stays")).length, 2);
  });

  test("that does not hold yet is kept out until it does, and an expired one does not replace a good one", async () => {
    const { at, set, look } = watched();
    set("early", holds("02", { notBefore: 20 * DAY }));
    await look(3);
    assert.deepEqual(at.installed, []);
    assert.deepEqual(at.said, [LINES.keptNotYet(20 * DAY)]);
    at.now = 20 * DAY;
    await look();
    assert.deepEqual(at.installed, ["early"]);
    set("old", holds("03", { notAfter: 5 * DAY }));
    await look(2);
    assert.deepEqual(at.installed, ["early"]);
    assert.equal(at.said.at(-1), LINES.keptExpired(5 * DAY));
  });

  test("an expired one does replace an expired one", async () => {
    const { at, set, look } = watched({ notAfter: 5 * DAY });
    set("old", holds("03", { notAfter: 6 * DAY }));
    await look();
    assert.deepEqual(at.installed, ["old"]);
  });

  test("that the server does not take, or has not shown, is said so and no more", async () => {
    const refused = watched();
    refused.at.taken = "refused";
    refused.set("second", holds("02"));
    await refused.look(4);
    assert.deepEqual(refused.at.installed, ["second"]);
    assert.deepEqual(refused.at.said, [LINES.kept({ file: "certificate.pem", fault: "not_taken" }, HOST)]);
    const given = watched();
    given.at.taken = "given";
    given.set("second", holds("02"));
    await given.look(3);
    assert.deepEqual(given.at.said, [LINES.notConfirmed(given.at.results.second.leaf)]);
  });

  test("an expiry is said at the start and then once a day", async () => {
    const { at, look, start } = watched({ notAfter: 20 * DAY });
    start();
    await look();
    assert.deepEqual(at.said, [LINES.expiresSoon(20 * DAY)]);
    at.now += DAY - 1;
    await look();
    assert.equal(at.said.length, 1);
    at.now += 1;
    await look(2);
    assert.equal(at.said.length, 2);
    at.now = 20 * DAY;
    at.now += DAY;
    await look();
    assert.equal(at.said.at(-1), LINES.expired(20 * DAY));
  });
});

/** A start that serves where it should refuse never ends, so each of these tests has a time of its own. */
const LIMIT = { timeout: 20_000 };

/** `runWeb` with a stand-in for Caddy. */
function web(t, files, { env = {}, valid = () => true, shown: answer = (now) => now, reloaded = () => {}, asked = () => {} } = {}) {
  const root = folder(t);
  const paths = { certificates: certificates(t, files), work: path.join(root, "work"), socket: "/s/app.sock" };
  const said = [];
  const events = [];
  let end = null;
  let shown = null;
  const current = () => readFileSync(path.join(paths.work, TLS_FILE), "utf8").trim().split(" ").slice(1);
  const program = () => ({
    valid: () => (events.push("valid"), valid(events.length)),
    start() {
      events.push("start");
      shown = new X509Certificate(readFileSync(current()[0])).fingerprint256;
      const exited = new Promise((resolve) => (end = resolve));
      return { exited, stop: () => (events.push("stop"), end()), kill: () => end() };
    },
    reload() {
      events.push("reload");
      reloaded(shown);
      shown = new X509Certificate(readFileSync(current()[0])).fingerprint256;
    },
    shown: async () => {
      asked();
      return answer(shown);
    },
  });
  const started = runWeb({ env: { SITE_HOST: HOST, CERTIFICATES: "files", ...env }, paths, say: (line) => said.push(line), program, timing: { every: 10, shownWithin: 100, shownEvery: 5 } });
  t.after(() => started.stop());
  const until = async (what, reached) => {
    for (let tries = 0; tries < 500; tries += 1) {
      if (reached()) return;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail(`${what} did not happen: ${said.join(" | ")}`);
  };
  return { ...started, paths, said, events, current, until, end: () => end() };
}

describe("the web server's start", { skip: noOpenssl }, () => {
  test("a refusal starts nothing, and writes no copy of anything", LIMIT, async (t) => {
    for (const [files, env] of [[{ key: made.good.key }, {}], [made.other, {}], [made.good, { CERTIFICATES: "automatic" }], [made.good, { SITE_HOST: "" }], [{}, { CERTIFICATES: "" }]]) {
      const started = web(t, files, { env });
      assert.equal(await started.done, 1);
      assert.deepEqual(started.events, []);
      assert.equal(started.said.length, 1);
      assert.match(started.said[0], /^The web server did not start/);
      assert.equal(existsSync(started.paths.work), false);
    }
  });

  test("a pair the program does not take ends the start with a line", LIMIT, async (t) => {
    const started = web(t, made.good, { valid: () => false });
    assert.equal(await started.done, 1);
    assert.deepEqual(started.events, ["valid"]);
    assert.match(started.said[0], /serves nothing.*certificate\.pem was not taken/);
  });

  test("it serves copies of its own, and takes a renewed pair whole with a reload", LIMIT, async (t) => {
    const started = web(t, made.good);
    await started.until("the start", () => started.events.includes("start"));
    const [certificate, key] = started.current();
    assert.equal(path.dirname(certificate).startsWith(started.paths.work), true);
    assert.equal(readFileSync(key, "utf8"), made.good.key);
    // One file replaced: nothing changes, and it is said once.
    writeFileSync(path.join(started.paths.certificates, "certificate.pem"), made.renewed.certificate);
    await started.until("the line", () => started.said.some((line) => line.startsWith("The certificate in use stays")));
    assert.ok(!started.events.includes("reload"));
    assert.equal(readFileSync(started.current()[0], "utf8"), made.good.certificate);
    writeFileSync(path.join(started.paths.certificates, "next"), made.renewed.key);
    renameSync(path.join(started.paths.certificates, "next"), path.join(started.paths.certificates, "private-key.pem"));
    await started.until("the new pair", () => started.said.some((line) => line.startsWith("The new certificate is in use")));
    assert.equal(readFileSync(started.current()[0], "utf8"), made.renewed.certificate);
    assert.equal(readFileSync(started.current()[1], "utf8"), made.renewed.key);
    await started.until("the earlier copy gone", () => !existsSync(certificate));
    for (const line of started.said) for (const secret of [made.good.key, made.renewed.key]) holdsNoKey(line, secret);
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("the earlier copy stays until the program shows the new certificate", LIMIT, async (t) => {
    // A program that goes on showing the first certificate for a while after the reload.
    const lag = {};
    const started = web(t, made.good, { shown: (now) => (lag.asked === undefined ? now : (lag.asked += 1) < 5 ? lag.before : now), reloaded: (before) => Object.assign(lag, { asked: 0, before, gone: [] }) , asked: (current) => lag.gone?.push(!existsSync(lag.first)) });
    await started.until("the start", () => started.events.includes("start"));
    lag.first = started.current()[0];
    for (const [name, text] of Object.entries(made.renewed)) writeFileSync(path.join(started.paths.certificates, name === "key" ? "private-key.pem" : "certificate.pem"), text);
    await started.until("the new pair", () => started.said.some((line) => line.startsWith("The new certificate is in use")));
    assert.ok(lag.asked >= 5);
    assert.deepEqual([...new Set(lag.gone)], [false], "the copy the program may still read was deleted");
    assert.equal(existsSync(lag.first), false);
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("a renewed pair the program does not take leaves the earlier one named", LIMIT, async (t) => {
    const started = web(t, made.good, { valid: (event) => event === 1 });
    await started.until("the start", () => started.events.includes("start"));
    for (const [name, text] of Object.entries(made.renewed)) writeFileSync(path.join(started.paths.certificates, name === "key" ? "private-key.pem" : "certificate.pem"), text);
    await started.until("the line", () => started.said.some((line) => line.includes("was not taken")));
    assert.equal(readFileSync(started.current()[0], "utf8"), made.good.certificate);
    assert.ok(!started.events.includes("reload"));
    assert.equal(readdirSync(started.paths.work).filter((name) => name.startsWith("pair-")).length, 1);
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("a look that fails says once that the certificate stays, and the files are looked at again", LIMIT, async (t) => {
    let full = true;
    let asked = 0;
    const started = web(t, made.good, {
      valid: (event) => {
        if (event === 1 || !full) return true;
        asked += 1;
        throw Object.assign(new Error("no room"), { code: "ENOSPC" });
      },
    });
    await started.until("the start", () => started.events.includes("start"));
    for (const [name, text] of Object.entries(made.renewed)) writeFileSync(path.join(started.paths.certificates, name === "key" ? "private-key.pem" : "certificate.pem"), text);
    await started.until("several looks that fail", () => asked >= 3);
    assert.deepEqual(started.said, [LINES.lookFailed("ENOSPC")]);
    assert.doesNotMatch(started.said[0], /stops/);
    full = false;
    await started.until("the new pair", () => started.said.some((line) => line.startsWith("The new certificate is in use")));
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("an expired certificate serves, with a line; a program that ends by itself ends the start with 1", LIMIT, async (t) => {
    // Made for one day; the start's clock is two days on.
    const root = folder(t);
    const paths = { certificates: certificates(t, made.short), work: path.join(root, "work"), socket: "/s" };
    const said = [];
    let end;
    const started = runWeb({
      env: { SITE_HOST: HOST, CERTIFICATES: "files" },
      paths,
      say: (line) => said.push(line),
      program: () => ({ valid: () => true, start: () => ({ exited: new Promise((resolve) => (end = resolve)), stop: () => end(), kill: () => end() }) }),
      timing: { now: () => Date.now() + 2 * DAY },
    });
    for (let tries = 0; tries < 500 && !end; tries += 1) await new Promise((next) => setTimeout(next, 10));
    assert.match(said[0], /expired at .*browsers refuse it/);
    end();
    assert.equal(await started.done, 1);
    assert.equal(said.at(-1), LINES.ended);
  });

  test("the copies are this user's alone", { ...LIMIT, skip: process.platform === "win32" && "no modes" }, (t) => {
    const at = folder(t);
    const copy = writePair(at, 1, readPair(certificates(t, made.good)));
    assert.deepEqual(readdirSync(copy).sort(), ["certificate.pem", "private-key.pem"]);
    for (const name of readdirSync(copy)) assert.equal(statSync(path.join(copy, name)).mode & 0o777, 0o600, name);
  });
});

/** The delivered files without their comments. */
const delivered = (name) => readFileSync(path.join(selfhost, name), "utf8").split(/\r?\n/).filter((line) => !line.trim().startsWith("#")).join("\n");

describe("the delivered Caddyfile", () => {
  const text = delivered("Caddyfile");

  test("asks no authority for anything, has no administration and no HTTP/3", () => {
    for (const line of ["admin off", "persist_config off", "auto_https off", "ocsp_stapling off", "skip_install_trust", "protocols h1 h2"]) assert.ok(text.includes(line), line);
    assert.doesNotMatch(text, /acme|on_demand|tls internal|h3/);
  });

  test("refuses a server address over plain HTTP with the body of shared/refusal.ts", () => {
    const body = /respond `([^`]*https_required[^`]*)` (\d+)/.exec(text);
    assert.equal(body[1], JSON.stringify(refusalBody("https_required")));
    assert.equal(Number(body[2]), REFUSALS.https_required.status);
  });

  test("sends the header of server/httpsRedirect.ts", () => {
    const value = /HSTS_VALUE = "([^"]+)"/.exec(readFileSync(path.join(selfhost, "..", "..", "server", "httpsRedirect.ts"), "utf8"))[1];
    assert.ok(text.includes(`header Strict-Transport-Security "${value}"`));
  });

  test("answers a change that the application left unanswered with may_have_been_saved of shared/refusal.ts, and only a reading with 503", () => {
    const errors = /handle_errors 502 503 504 \{([\s\S]*?)\n\t\}/.exec(text);
    assert.ok(errors, "502, 503 and 504 are all answered");
    const [, reading, change] = /handle @read \{([\s\S]*?)\}\s*handle \{([\s\S]*)\}/.exec(errors[1]);
    assert.match(errors[1], /@read method GET HEAD\n/);
    assert.match(reading, /header Retry-After 10\n[\s\S]*respond "[^"]+" 503/);
    const body = /respond `([^`]*)` (\d+)/.exec(change);
    assert.equal(body[1], JSON.stringify(refusalBody("may_have_been_saved")));
    assert.equal(Number(body[2]), REFUSALS.may_have_been_saved.status);
    assert.doesNotMatch(change, /Retry-After/);
    assert.match(errors[1], /header Cache-Control no-store/);
    assert.match(change, /header X-Content-Type-Options nosniff/);
  });

  test("redirects only an address that is a path, takes no CONNECT, and gives another greeting the certificate", () => {
    assert.match(text, /@nopath not vars_regexp \{http\.request\.uri\} \^\/\n\s*handle @nopath \{\n\s*respond 400/);
    assert.equal(text.match(/@connect method CONNECT\n\s*handle @connect \{\n\s*respond 405/g).length, 2);
    for (const line of ["default_sni {$SITE_HOST}", "fallback_sni {$SITE_HOST}"]) assert.ok(text.includes(line), line);
  });

  test("waits 120 seconds for the application's answer", () => {
    assert.match(text, /response_header_timeout 120s\n/);
  });

  test("leaves no query string, fragment or user of an address in its log", () => {
    const [, pattern, by] = /request>uri regexp "([^"]+)" "([^"]*)"/.exec(text);
    const logged = (uri) => uri.replace(new RegExp(pattern, "g"), by);
    for (const [uri, expected] of [
      ["/a?token=s", "/a"],
      ["/a#s", "/a"],
      ["/a#s?t", "/a"],
      ["http://user:s@host/p?q=s#s", "http://host/p"],
      ["x:@host/p", "host/p"],
      ["s:s@host", "host"],
      ["/a@b", "/a@b"],
    ]) assert.equal(logged(uri), expected, uri);
    assert.match(text, /request>headers delete\n\s*resp_headers delete/);
  });

  test("sets the forwarded headers anew and drops the ones it does not set", () => {
    for (const line of ["header_up Host {$PUBLIC_AUTHORITY}", "header_up X-Forwarded-For {remote_host}", "header_up X-Forwarded-Proto https", "header_up -X-Forwarded-Host", "header_up -CF-Connecting-IP", "header_up -Forwarded", "header_up Expect 100-continue", "expect_continue_timeout 30s"]) {
      assert.ok(text.includes(line), line);
    }
    assert.doesNotMatch(text, /trusted_proxies|header_up \+/);
  });

  test("names only settings that the program is given", () => {
    const env = caddyEnvironment({ settings: { host: "a.b.example", authority: "a.b.example:9443" }, paths: { work: "/w", socket: "/s" } });
    for (const [, name] of text.matchAll(/\{\$([A-Z_]+)\}/g)) assert.ok(name in env, name);
    assert.equal(env.SITE_HOST_PATTERN, "a\\.b\\.example");
    assert.equal("DEPLOYMENT_KEY" in env, false);
  });
});

describe("the delivered Compose files", () => {
  const compose = delivered("docker-compose.yml");
  const service = (name) => new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z]+:\\n|\\n[a-z]+:)`).exec(compose)[1];

  test("name the project after the host name, and end with our sentence without one", () => {
    assert.match(compose, /^name: site-survey-\$\{SITE_HOST:\?SITE_HOST is not set\. Set it in the file \.env/m);
  });

  test("publish the web server's two ports and nothing of the application", () => {
    assert.doesNotMatch(service("app"), /ports:|expose:|network_mode/);
    assert.equal(service("web").match(/- "\$\{LISTEN_ADDRESS:-0\.0\.0\.0\}:\$\{HTTPS?_PORT:-(80|443)\}:8(080|443)"/g).length, 2);
  });

  test("give the web server the socket and the certificates read-only", () => {
    for (const line of ["- socket:/run/site-studio:ro\n", "- ./certificates:/certificates:ro\n"]) assert.ok(service("web").includes(line), line);
  });

  test("give both containers few rights, a stop of 60 seconds, bounded logs and a restart", () => {
    for (const line of ["init: true", "restart: unless-stopped", "stop_grace_period: 60s", "read_only: true", "cap_drop: [ALL]", 'security_opt: ["no-new-privileges:true"]', "tmpfs: [/tmp]", "max-size: 10m", 'max-file: "5"']) {
      assert.ok(compose.includes(line), line);
    }
    for (const name of ["app", "web"]) assert.match(service(name), /<<: \*both/);
    assert.doesNotMatch(compose, /privileged|cap_add|\buser:/);
  });

  test("give the deployment key to the application alone, and no env file", () => {
    assert.doesNotMatch(service("web"), /DEPLOYMENT_KEY/);
    assert.doesNotMatch(compose, /env_file/);
  });

  test("turn IPv6 on only by the second file", () => {
    assert.doesNotMatch(compose, /ipv6|\[::/i);
    const ipv6 = delivered("docker-compose.ipv6.yml");
    assert.match(ipv6, /enable_ipv6: true/);
    assert.equal(ipv6.match(/- "\$\{LISTEN_ADDRESS_IPV6:-\[::\]\}:\$\{HTTPS?_PORT:-(80|443)\}:8(080|443)"/g).length, 2);
  });
});
