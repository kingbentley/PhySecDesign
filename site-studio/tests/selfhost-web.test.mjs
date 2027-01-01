// The rules of the self-hosted web server (story 2.21, parts 2 and 3), without Docker: the settings, the checks
// of the operator's files and of an authority's root, what happens to a renewed pair, what is said about an
// authority's certificate, the start with a stand-in for Caddy, and what the delivered Caddyfile and Compose
// files say. The images themselves are checked by `npm run smoke:selfhost-image -- https` and
// `npm run smoke:selfhost-certificates`.
// Every key and certificate is made for the run.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync, X509Certificate } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { atStart, watchAutomatic } from "../deploy/selfhost/web/automatic-state.mjs";
import { issuerText, keptProblem, LETS_ENCRYPT, PROBE_BYTES, privateName, readAuthorityRoot } from "../deploy/selfhost/web/automatic.mjs";
import { authorityFolder, keptNames, readKept, setAside, writtenFolders } from "../deploy/selfhost/web/kept.mjs";
import { caddyEnvironment, OTHER_TLS_FILE, TLS_FILE, writeCandidate } from "../deploy/selfhost/web/caddy.mjs";
import { checkPair, readPair } from "../deploy/selfhost/web/certificate.mjs";
import { LINES as START_LINES } from "../deploy/selfhost/start/lines.mjs";
import { fault, LINES } from "../deploy/selfhost/web/lines.mjs";
import { servePair } from "../deploy/selfhost/web/pair-server.mjs";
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

const judge = async (t, files, host = HOST) => checkPair(await readPair(certificates(t, files)), host);
const why = (result) => `${result.ok ? "ok" : `${result.file}: ${result.fault}`}`;
/** No line may hold a piece of a key: any 24 characters of its base64. */
function holdsNoKey(text, key) {
  const body = String(key).replace(/-----[^\n]*-----|\s/g, "");
  for (let at = 0; at + 24 <= body.length; at += 8) assert.ok(!text.includes(body.slice(at, at + 24)), "a line holds key material");
}

describe("the web server's settings", () => {
  const read = (env) => readWebSettings({ SITE_HOST: "survey.example.com", ...env });
  const files = { settings: { host: HOST, port: 443, authority: HOST, certificates: "files", directory: null, email: null, renewInterval: null }, ok: true };

  test("an authority's certificate unless files is chosen, and nothing changes to the other by itself", () => {
    assert.deepEqual(readWebSettings({ SITE_HOST: "A.Example.Test", CERTIFICATES: "files" }), files);
    assert.equal(readWebSettings({ SITE_HOST: HOST, CERTIFICATES: "files", HTTPS_PORT: "9443" }).settings.authority, `${HOST}:9443`);
    for (const chosen of [undefined, "", "automatic"]) assert.equal(read({ CERTIFICATES: chosen }).settings.certificates, "automatic", String(chosen));
    for (const chosen of ["Files", "files ", "Automatic", "acme"]) assert.equal(read({ CERTIFICATES: chosen }).setting, "CERTIFICATES", chosen);
  });

  test("a name that no public authority can certify is refused with the two ways out, unless an authority is named", () => {
    for (const host of ["survey", "survey.local", "survey.internal", "survey.lan", "nas.home.arpa", "a.localhost", "a.example.test", "a.example", "a.invalid", "Survey.Internal"]) {
      const refused = readWebSettings({ SITE_HOST: host });
      assert.equal(refused.setting, "SITE_HOST", host);
      assert.match(refused.problem, /CERTIFICATES=files.*certificate\.pem.*private-key\.pem.*ACME_DIRECTORY/, host);
      assert.equal(readWebSettings({ SITE_HOST: host, ACME_DIRECTORY: "https://ca.internal/acme/acme/directory" }).ok, true, host);
      assert.equal(readWebSettings({ SITE_HOST: host, CERTIFICATES: "files" }).ok, true, host);
    }
    // Only the endings, not the same letters elsewhere.
    for (const host of ["survey.example.com", "test.example.com", "local.example.org", "survey.internal.example.net", "survey.contest", "survey.mylan"]) assert.equal(privateName(host), false, host);
  });

  test("an authority's address is https, without a user, a question mark or what the settings file could read", () => {
    for (const value of ["https://ca.example.com/directory", "https://ca.internal:9000/acme/my%20acme/directory", "https://10.0.0.1:14000/dir", "https://[fd00::1]:9000/dir", "https://ca.example.com"]) {
      assert.equal(read({ ACME_DIRECTORY: value }).settings?.directory, value, value);
    }
    const secret = "s3cr3t-value";
    for (const value of [`http://ca.example.com/${secret}`, "ca.example.com/directory", `https://user:${secret}@ca.example.com/d`, `https://ca.example.com/d?key=${secret}`, `https://ca.example.com/d#${secret}`, "https://ca.example.com/a b", "https://ca.example.com/{env.X}", "https://ca.example.com/d\n}", " https://ca.example.com/d", "https://", "https://:9000/d", "HTTPS://ca.example.com/d"]) {
      const refused = read({ ACME_DIRECTORY: value });
      assert.equal(refused.setting, "ACME_DIRECTORY", value);
      assert.ok(!refused.problem.includes(secret), value);
    }
  });

  test("an e-mail address of a wrong form is refused", () => {
    assert.equal(read({ ACME_EMAIL: "admin+acme@example.co.uk" }).settings.email, "admin+acme@example.co.uk");
    for (const value of ["admin", "admin@localhost", "a b@example.com", "a@example.com,b@example.com", "mailto:a@example.com", "a@example.com}", "{env.HOME}@example.com", "a@exa\nmple.com"]) {
      assert.equal(read({ ACME_EMAIL: value }).setting, "ACME_EMAIL", value);
    }
  });

  test("the interval for tests is from 5 seconds to 10 minutes, or refused", () => {
    assert.equal(read({}).settings.renewInterval, null);
    for (const value of ["5s", "600s", "10m", "1m"]) assert.equal(read({ RENEW_INTERVAL: value }).settings.renewInterval, value, value);
    for (const value of ["0s", "4s", "601s", "11m", "1h", "100ms", "5", "-5s", "5s ", "1m30s"]) {
      const refused = read({ RENEW_INTERVAL: value });
      assert.equal(refused.setting, "RENEW_INTERVAL", value);
      assert.match(refused.problem, /for tests only/, value);
    }
  });

  test("a host name or port of a wrong form is refused", () => {
    for (const host of [undefined, "", "https://a.example", "a.example:443", "*.example", "10.0.0.1", "a.example.", 'a.example"} {']) {
      assert.equal(readWebSettings({ SITE_HOST: host, CERTIFICATES: "files" }).setting, "SITE_HOST", String(host));
      assert.equal(readWebSettings({ SITE_HOST: host }).setting, "SITE_HOST", String(host));
    }
    assert.equal(readWebSettings({ SITE_HOST: HOST, CERTIFICATES: "files", HTTPS_PORT: "443}" }).setting, "HTTPS_PORT");
  });
});

describe("the operator's files", { skip: noOpenssl }, () => {
  test("a pair for the host name is taken, with its chain, with each usual kind of key", async (t) => {
    for (const name of ["good", "rsa", "p384", "wildcard"]) {
      const { certificate, key } = made[name];
      const result = await judge(t, { certificate: certificate + authority, key });
      assert.equal(why(result), "ok", name);
      assert.equal(result.leaf.serial, new X509Certificate(certificate).serialNumber);
    }
    // As openssl and others write them: the curve's parameters before the key, both in one file, CRLF.
    const parameters = "-----BEGIN EC PARAMETERS-----\nBggqhkjOPQMBBw==\n-----END EC PARAMETERS-----\n";
    assert.equal(why(await judge(t, { certificate: made.good.certificate, key: parameters + made.good.key })), "ok");
    assert.equal(why(await judge(t, { certificate: made.good.key + made.good.certificate, key: made.good.key + made.good.certificate })), "ok");
    assert.equal(why(await judge(t, { certificate: made.good.certificate.replace(/\n/g, "\r\n"), key: made.good.key.replace(/\n/g, "\r\n") })), "ok");
  });

  test("the name is read from the subject alternative names, and a wildcard stands for one label", async (t) => {
    assert.equal(why(await judge(t, made.other)), "certificate.pem: another_name", "the common name alone does not count");
    assert.equal(why(await judge(t, made.nameOnly)), "certificate.pem: another_name");
    assert.equal(why(await judge(t, made.wildcard, "b.example.test")), "ok");
    for (const host of ["example.test", "b.a.example.test"]) assert.equal(why(await judge(t, made.wildcard, host)), "certificate.pem: another_name", host);
    assert.equal(why(await judge(t, made.partial, "ab.example.test")), "certificate.pem: another_name");
  });

  test("each thing that does not fit names its file and its fault", async (t) => {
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
      const result = await judge(t, files);
      assert.equal(why(result), expected);
      const line = LINES.refused(result, HOST);
      assert.ok(line.startsWith(`The web server did not start, and serves nothing. certificates/${expected.split(":")[0]} `), line);
      for (const secret of [key, made.renewed.key, made.secp256k1.key, made.ed25519.key, encrypted]) holdsNoKey(line, secret);
      assert.doesNotMatch(line, /ed25519/i);
    }
    assert.match(LINES.refused(await judge(t, made.other), HOST), new RegExp(`certificate\\.pem is not for ${HOST.replace(/\./g, "\\.")}`));
  });

  test("a folder, a huge file and a link out of the folder are named as that", async (t) => {
    const at = certificates(t, { key: made.good.key });
    mkdirSync(path.join(at, "certificate.pem"));
    assert.equal(why(checkPair(await readPair(at), HOST)), "certificate.pem: not_a_file");
    rmSync(path.join(at, "certificate.pem"), { recursive: true });
    writeFileSync(path.join(at, "certificate.pem"), Buffer.alloc(1024 * 1024 + 1, 65));
    assert.equal(why(checkPair(await readPair(at), HOST)), "certificate.pem: too_large");
    if (process.platform === "win32") return;
    rmSync(path.join(at, "certificate.pem"));
    symlinkSync("../nowhere/fullchain.pem", path.join(at, "certificate.pem"));
    assert.equal(why(checkPair(await readPair(at), HOST)), "certificate.pem: link_outside");
  });

  test("a file the user may not read says which user must, and never to open the key to everybody", { skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a file can be closed to" }, async (t) => {
    const at = certificates(t, made.good);
    chmodSync(path.join(at, "private-key.pem"), 0);
    const result = checkPair(await readPair(at), HOST);
    assert.equal(why(result), "private-key.pem: not_readable");
  });

  test("the lines for a file that cannot be read give the command, without reading rights for everybody on the key", () => {
    const key = fault({ file: "private-key.pem", fault: "not_readable" }, HOST);
    assert.match(key, /user 65532.*sudo chown 65532 certificates\/private-key\.pem && sudo chmod 400 certificates\/private-key\.pem/);
    assert.doesNotMatch(key, /chmod [0-7]*[0-7][4-7][0-7]? certificates\/private-key|chmod [0-7]*[0-7][0-7][4-7] certificates\/private-key|644|a\+r|o\+r/);
    assert.match(fault({ file: "certificate.pem", fault: "not_readable" }, HOST), /user 65532.*chmod 644 certificates\/certificate\.pem/);
  });

  const closed = async () => {
    throw Object.assign(new Error("closed"), { code: "EACCES" });
  };
  const opens = "certificates/certificate.pem cannot be looked for: the folder certificates/ is closed to user 65532, which the web server runs as. Open it: chmod 755 certificates.";

  test("a closed folder certificates/ is told apart, and its line gives no command for a file that may not be there", async (t) => {
    const result = checkPair(await readPair(certificates(t, {}), { stat: closed, readFile: closed, lstat: closed }), HOST);
    assert.equal(why(result), "certificate.pem: closed_folder");
    assert.equal(fault(result, HOST), opens);
  });

  test("a folder certificates/ closed to the user is refused with that line, whether it is empty or not", { skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a folder can be closed to" }, async (t) => {
    for (const files of [{}, { certificate: "c", key: "k" }]) {
      const at = certificates(t, files);
      chmodSync(at, 0);
      try {
        assert.equal(fault(checkPair(await readPair(at), HOST), HOST), opens);
      } finally {
        chmodSync(at, 0o700);
      }
    }
  });

  test("the digest changes with either file, and with its fault", async (t) => {
    const at = certificates(t, made.good);
    const first = (await readPair(at)).digest;
    assert.equal((await readPair(at)).digest, first);
    writeFileSync(path.join(at, "private-key.pem"), made.renewed.key);
    const second = (await readPair(at)).digest;
    rmSync(path.join(at, "private-key.pem"));
    assert.equal(new Set([first, second, (await readPair(at)).digest]).size, 3);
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
  const at = { now: 10 * DAY, pair: { digest: "first" }, results: { first: { ok: true, leaf: { notBefore: 0, notAfter, serial: "01" } } }, taken: "taken", said: [], installed: [] };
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

  test("that the server does not take is said so and no more", async () => {
    const refused = watched();
    refused.at.taken = "refused";
    refused.set("second", holds("02"));
    await refused.look(4);
    assert.deepEqual(refused.at.installed, ["second"]);
    assert.deepEqual(refused.at.said, [LINES.kept({ file: "certificate.pem", fault: "not_taken" }, HOST)]);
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

/** The pair that Caddy would be given now: what the address that tls.caddy names answers. */
async function asked(work) {
  const url = /get_certificate http (\S+)/.exec(readFileSync(path.join(work, TLS_FILE), "utf8"))[1];
  const reply = await fetch(`${url}?server_name=${HOST}`);
  assert.equal(reply.status, 200);
  return reply.text();
}

/** `runWeb` with a stand-in for Caddy. */
function web(t, files, { env = {}, valid = () => true, readFiles, readWithin } = {}) {
  const root = folder(t);
  const paths = { certificates: certificates(t, files), authorities: folder(t), kept: folder(t), work: path.join(root, "work"), socket: "/s/app.sock", pairPort: 0 };
  const said = [];
  const events = [];
  /** What each copy given to be checked held. */
  const checked = [];
  let end = null;
  const program = () => ({
    valid(file) {
      events.push("valid");
      if (file) checked.push(readFileSync(file, "utf8").trim().split(" ").slice(1).map((one) => readFileSync(one, "utf8")));
      return valid(events.length, file);
    },
    start() {
      events.push("start");
      const exited = new Promise((resolve) => (end = resolve));
      return { exited, stop: () => (events.push("stop"), end()), kill: () => end() };
    },
    reload: () => events.push("reload"),
  });
  const started = runWeb({ env: { SITE_HOST: HOST, CERTIFICATES: "files", ...env }, paths, say: (line) => said.push(line), program, timing: { every: 10, ...(readWithin ? { readWithin } : {}) }, readFiles });
  t.after(() => started.stop());
  const until = async (what, reached) => {
    for (let tries = 0; tries < 500; tries += 1) {
      if (await reached()) return;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail(`${what} did not happen: ${said.join(" | ")}`);
  };
  return { ...started, paths, said, events, checked, until, served: () => asked(paths.work), end: () => end() };
}

const write = (at, pair) => {
  for (const [name, text] of Object.entries(pair)) writeFileSync(path.join(at, name === "key" ? "private-key.pem" : "certificate.pem"), text);
};
const both = (pair) => `${pair.certificate.trim()}\n${pair.key.trim()}\n`;

describe("the web server's start", { skip: noOpenssl }, () => {
  test("a refusal starts nothing, and writes no copy of anything", LIMIT, async (t) => {
    for (const [files, env] of [[{ key: made.good.key }, {}], [made.other, {}], [made.good, { SITE_HOST: "" }], [made.good, { CERTIFICATES: "both" }], [made.good, { CERTIFICATES: "" }], [made.good, { ACME_DIRECTORY: "http://ca.example.com" }]]) {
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

  // No reload: Caddy closed connections whose request it had not read as it read its settings again.
  test("Caddy is given the pair at each asking, and a renewed one whole at the next, without a reload", LIMIT, async (t) => {
    const started = web(t, made.good);
    await started.until("the start", () => started.events.includes("start"));
    assert.equal(await started.served(), both(made.good));
    assert.deepEqual(started.checked, [[made.good.certificate, made.good.key]]);
    // The copy that Caddy checked is gone.
    assert.equal(existsSync(path.join(started.paths.work, "candidate")), false);
    // One file replaced: nothing changes, and it is said once.
    writeFileSync(path.join(started.paths.certificates, "certificate.pem"), made.renewed.certificate);
    await started.until("the line", () => started.said.some((line) => line.startsWith("The certificate in use stays")));
    assert.equal(await started.served(), both(made.good));
    writeFileSync(path.join(started.paths.certificates, "next"), made.renewed.key);
    renameSync(path.join(started.paths.certificates, "next"), path.join(started.paths.certificates, "private-key.pem"));
    await started.until("the new pair", () => started.said.some((line) => line.startsWith("The new certificate is in use")));
    assert.equal(await started.served(), both(made.renewed));
    assert.ok(!started.events.includes("reload"));
    for (const line of started.said) for (const secret of [made.good.key, made.renewed.key]) holdsNoKey(line, secret);
    const url = /http \S+/.exec(readFileSync(path.join(started.paths.work, TLS_FILE), "utf8"))[0].slice(5);
    // Nothing is given on another path, and nothing after the end.
    assert.equal((await fetch(new URL("/", url))).status, 404);
    started.stop();
    assert.equal(await started.done, 0);
    await assert.rejects(fetch(url));
  });

  // A dead network mount: the read does not end, and holds a thread.
  test("files that are not read in time: one line, the pair in use still given, no second read; read again, taken", LIMIT, async (t) => {
    let hang = false;
    let begun = 0;
    let release;
    const started = web(t, made.good, {
      readWithin: 20,
      readFiles: async (at) => {
        begun += 1;
        if (hang) await new Promise((resolve) => (release = resolve));
        return readPair(at);
      },
    });
    await started.until("the start", () => started.events.includes("start"));
    hang = true;
    await started.until("the line", () => started.said.includes(LINES.notRead));
    const count = begun;
    await new Promise((next) => setTimeout(next, 150));
    assert.equal(begun, count, "a second read was begun while one hangs");
    assert.deepEqual(started.said, [LINES.notRead]);
    assert.equal(started.hung(), true);
    assert.equal(await started.served(), both(made.good));
    write(started.paths.certificates, made.renewed);
    hang = false;
    release();
    await started.until("the new pair", () => started.said.some((line) => line.startsWith("The new certificate is in use")));
    assert.equal(started.hung(), false);
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("files that are not read in time at the start end it with a line", LIMIT, async (t) => {
    const started = web(t, made.good, { readWithin: 20, readFiles: () => new Promise(() => {}) });
    assert.equal(await started.done, 1);
    assert.deepEqual([started.events, started.said, started.hung()], [[], [LINES.notReadAtStart], true]);
  });

  // Four reads that hang fill Node's threads: what Caddy asks must be answered all the same.
  test("the pair is given while every thread for files hangs", { ...LIMIT, skip: process.platform === "win32" && "no pipes of files" }, (t) => {
    const at = folder(t);
    const pipes = [0, 1, 2, 3].map((number) => path.join(at, `pipe-${number}`));
    for (const pipe of pipes) execFileSync("mkfifo", [pipe]);
    const module = fileURLToPath(new URL("../deploy/selfhost/web/pair-server.mjs", import.meta.url));
    const script = `
      import { readFile } from "node:fs/promises";
      import { get } from "node:http";
      import { servePair } from ${JSON.stringify(module)};
      const pair = { certificate: { bytes: Buffer.from(${JSON.stringify(made.good.certificate)}) }, key: { bytes: Buffer.from(${JSON.stringify(made.good.key)}) } };
      const source = await servePair({ port: 0, current: () => pair });
      for (const pipe of ${JSON.stringify(pipes)}) readFile(pipe);
      get(source.url, (response) => { response.resume(); response.on("end", () => process.stdout.write("answered " + response.statusCode, () => process.kill(process.pid, "SIGKILL"))); });
    `;
    const done = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 10_000 });
    assert.equal(done.stdout, "answered 200");
  });

  test("each start's pair is on a path of its own", async () => {
    const one = await servePair({ port: 0, current: () => null });
    const two = await servePair({ port: 0, current: () => null });
    one.close();
    two.close();
    assert.match(new URL(one.url).pathname, /^\/[0-9a-f]{36}$/);
    assert.notEqual(new URL(one.url).pathname, new URL(two.url).pathname);
  });

  test("a renewed pair the program does not take leaves the earlier one served", LIMIT, async (t) => {
    let first = true;
    const started = web(t, made.good, { valid: () => first });
    await started.until("the start", () => started.events.includes("start"));
    first = false;
    write(started.paths.certificates, made.renewed);
    await started.until("the line", () => started.said.some((line) => line.includes("was not taken")));
    assert.equal(await started.served(), both(made.good));
    assert.equal(existsSync(path.join(started.paths.work, "candidate")), false);
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("a look that fails says once that the certificate stays, and the files are looked at again", LIMIT, async (t) => {
    let full = false;
    let asked = 0;
    const started = web(t, made.good, {
      valid: () => {
        if (!full) return true;
        asked += 1;
        throw Object.assign(new Error("no room"), { code: "ENOSPC" });
      },
    });
    await started.until("the start", () => started.events.includes("start"));
    full = true;
    write(started.paths.certificates, made.renewed);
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
    const paths = { certificates: certificates(t, made.short), work: path.join(root, "work"), socket: "/s", pairPort: 0 };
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

  test("the copy that is checked is this user's alone", { ...LIMIT, skip: process.platform === "win32" && "no modes" }, async (t) => {
    const at = folder(t);
    const { folder: copy, file: named } = writeCandidate(at, await readPair(certificates(t, made.good)));
    assert.equal(statSync(named).mode & 0o777, 0o600);
    assert.deepEqual(readdirSync(copy).sort(), ["certificate.pem", "private-key.pem", "tls.caddy"]);
    for (const name of readdirSync(copy)) assert.equal(statSync(path.join(copy, name)).mode & 0o777, 0o600, name);
  });
});

/** `runWeb` with an authority and a stand-in for Caddy. `lay(paths)` sets up the folders before the start. */
function authority_(t, { env = {}, lay = () => {}, valid = true, shown = () => null, timing = {}, reloaded = () => {} } = {}) {
  const root = folder(t);
  // No folder of the operator's certificate files is there at all: a look into it would be a fault that ends the start.
  const paths = { certificates: null, authorities: folder(t), kept: folder(t), work: path.join(root, "work"), socket: "/s/app.sock" };
  lay(paths);
  const said = [];
  const events = [];
  let end = null;
  let given = null;
  const program = (settings) => {
    given = settings;
    return {
      valid: () => valid,
      start() {
        events.push("start");
        return { exited: new Promise((resolve) => (end = resolve)), stop: () => end(), kill: () => end() };
      },
      certificate: async () => shown(),
      reload: () => (events.push("reload"), reloaded()),
    };
  };
  const started = runWeb({ env: { SITE_HOST: "survey.example.com", ...env }, paths, say: (line) => said.push(line), program, timing: { lookAt: 5, ...timing } });
  t.after(() => started.stop());
  const until = async (what, reached) => {
    for (let tries = 0; tries < 500; tries += 1) {
      if (reached()) return;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail(`${what} did not happen: ${said.join(" | ")}`);
  };
  const issuer = () => readFileSync(path.join(paths.work, TLS_FILE), "utf8");
  return { ...started, paths, said, events, until, issuer, settings: () => given };
}

const leaf = (fingerprint, notBefore, notAfter) => ({ serial: `0${fingerprint}`, fingerprint, notBefore, notAfter });

describe("the web server's start with an authority", () => {
  test("with the host name alone, Let's Encrypt is named on the site and nothing else", LIMIT, async (t) => {
    const started = authority_(t);
    await started.until("the start", () => started.events.includes("start"));
    assert.equal(started.issuer(), `tls {\n\tissuer acme {\n\t\tdir ${LETS_ENCRYPT}\n\t\ttest_dir ${LETS_ENCRYPT}\n\t}\n}\n`);
    assert.equal(LETS_ENCRYPT, "https://acme-v02.api.letsencrypt.org/directory");
    assert.match(readFileSync(path.join(started.paths.work, OTHER_TLS_FILE), "utf8"), /^#[^\n]*\n$/);
    assert.deepEqual(started.said, [LINES.automatic("survey.example.com", "Let's Encrypt")]);
    assert.equal(started.settings().certificates, "automatic");
    started.stop();
    assert.equal(await started.done, 0);
  });

  test("a named authority is asked alone, with its address for e-mail and its root", { ...LIMIT, skip: noOpenssl }, async (t) => {
    const directory = "https://ca.internal:9000/acme/acme/directory";
    const started = authority_(t, { env: { SITE_HOST: "survey.internal", ACME_DIRECTORY: directory, ACME_EMAIL: "a@example.com" }, lay: (paths) => writeFileSync(path.join(paths.authorities, "acme-authority.pem"), authority) });
    await started.until("the start", () => started.events.includes("start"));
    assert.equal(started.issuer(), `tls {\n\tissuer acme {\n\t\tdir ${directory}\n\t\ttest_dir ${directory}\n\t\temail a@example.com\n\t\ttrusted_roots ${path.join(started.paths.authorities, "acme-authority.pem")}\n\t}\n}\n`);
    assert.deepEqual(started.said, [LINES.automatic("survey.internal", directory)]);
  });

  test("an authority's root without its address is refused: Let's Encrypt is not asked in its place", { ...LIMIT, skip: noOpenssl }, async (t) => {
    const started = authority_(t, { lay: (paths) => writeFileSync(path.join(paths.authorities, "acme-authority.pem"), authority) });
    assert.equal(await started.done, 1);
    assert.deepEqual(started.events, []);
    assert.deepEqual(started.said, [LINES.rootWithoutDirectory]);
  });

  test("a root of a wrong form, a volume that cannot be written and settings not taken end the start with a line", { ...LIMIT, skip: noOpenssl }, async (t) => {
    const env = { ACME_DIRECTORY: "https://ca.example.com/d" };
    const lay = (text) => (paths) => writeFileSync(path.join(paths.authorities, "acme-authority.pem"), text);
    for (const [name, options, line] of [
      ["no certificate", { env, lay: lay("nothing\n") }, /authorities\/acme-authority\.pem holds no certificate/],
      ["a key", { env, lay: lay(authority + made.good.key) }, /acme-authority\.pem holds a private key/],
      ["a server's certificate", { env, lay: lay(made.good.certificate) }, /acme-authority\.pem holds a certificate that is not an authority's.*ACME_DIRECTORY/],
      ["a broken certificate", { env, lay: lay("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n") }, /acme-authority\.pem holds a certificate that cannot be read/],
      ["a folder", { env, lay: (paths) => mkdirSync(path.join(paths.authorities, "acme-authority.pem")) }, /acme-authority\.pem is not a file/],
      ["no volume", { lay: (paths) => (paths.kept = path.join(paths.kept, "none")) }, /certificates-kept cannot be written \(ENOENT\), and it holds no certificate that can still be served/],
      ["not taken", { valid: false }, /did not take the settings of the authority.*ACME_DIRECTORY/],
    ]) {
      const started = authority_(t, options);
      assert.equal(await started.done, 1, name);
      assert.deepEqual(started.events, [], name);
      assert.equal(started.said.length, 1, name);
      assert.match(started.said[0], line, name);
      holdsNoKey(started.said[0], made.good.key);
    }
  });

  test("the certificate shown is looked at and said, and a look that fails is said once", LIMIT, async (t) => {
    let answer = () => leaf("AA", Date.now() - DAY, Date.now() + 80 * DAY);
    const started = authority_(t, { shown: () => answer() });
    await started.until("the line", () => started.said.some((line) => line.includes("serial 0AA")));
    let looks = 0;
    answer = () => {
      looks += 1;
      throw Object.assign(new Error("x"), { code: "EMFILE" });
    };
    await started.until("several looks", () => looks >= 3);
    assert.equal(started.said.filter((line) => line === LINES.shownFailed("EMFILE")).length, 1);
    answer = () => leaf("BB", Date.now() - DAY, Date.now() + 80 * DAY);
    await started.until("the renewed one", () => started.said.some((line) => line.includes("serial 0BB")));
    assert.equal(started.said.length, 4);
  });

  test("with the operator's files no authority is named anywhere, and nothing is kept on the volume", { skip: noOpenssl }, () => {
    const settings = readWebSettings({ SITE_HOST: HOST, CERTIFICATES: "files", ACME_DIRECTORY: "https://ca.example.com/d" }).settings;
    const env = caddyEnvironment({ settings, paths: { work: "/w", kept: "/k", socket: "/s" } });
    assert.equal(env.AUTO_HTTPS, "off");
    assert.equal(env.STORAGE, path.join("/w", "storage"));
    assert.equal(env.OTHER_TLS_FILE, env.TLS_FILE);
    assert.ok(!Object.values(env).some((value) => value.includes("ca.example.com")));
  });
});

// The rows of the table in web/automatic-state.mjs, by their numbers.
describe("what the web server does about an authority's certificate at its start", () => {
  const serve = (more) => ({ refuse: null, setAside: false, unwritableLine: false, ...more });
  for (const [row, kept, writable, expected] of [
    ["S1", "none", true, serve()],
    ["S2", "none", false, { refuse: "unwritable" }],
    ["S3", "good", true, serve()],
    ["S4", "good", false, serve({ unwritableLine: true })],
    ["S5", "out_of_time", true, serve()],
    ["S6", "out_of_time", false, { refuse: "unwritable" }],
    ["S7", "damaged", true, serve({ setAside: true })],
    ["S8", "damaged", false, { refuse: "unwritable" }],
    ["S9", "unreadable", true, { refuse: "unreadable" }],
    ["S9", "unreadable", false, { refuse: "unreadable" }],
  ]) {
    test(`${row}: ${kept}, ${writable ? "written" : "not written"}`, () => assert.deepEqual(atStart({ kept, writable }), expected));
  }
});

describe("what is said about an authority's certificate", () => {
  const HOUR = 60 * 60 * 1000;
  const NAME = "s.example.com";
  function watched({ named = false } = {}) {
    const at = { now: 1000 * DAY, said: [], problem: null, probes: 0, anew: 0 };
    const watch = watchAutomatic({
      host: NAME,
      authority: "the authority",
      named,
      say: (line) => at.said.push(line),
      now: () => at.now,
      probe: () => ((at.probes += 1), at.problem),
      askAnew: () => (at.anew += 1),
    });
    const look = (certificate = null, later = 0) => {
      at.now += later;
      watch.look(certificate);
    };
    return { at, look };
  }
  const NONE = LINES.noCertificate(NAME, "the authority", false);

  test("L1: none in the first 30 seconds: nothing, and the volume is not tried", () => {
    const { at, look } = watched();
    look();
    look(null, 29_999);
    assert.deepEqual([at.said, at.probes, at.anew], [[], 0, 0]);
  });

  test("L2: none later, the authority silent: what to check, again each hour and no sooner", () => {
    const { at, look } = watched();
    look(null, 30_000);
    look();
    assert.deepEqual(at.said, [NONE]);
    assert.match(at.said[0], /No certificate for s\.example\.com yet.*DNS.*ports 80 and 443.*the authority.*disk is not full.*Any answer is in the lines above.*tries again/);
    assert.doesNotMatch(at.said[0], /acme-authority\.pem|The lines above hold/);
    look(null, HOUR - 1);
    assert.equal(at.said.length, 1);
    look(null, 1);
    assert.deepEqual(at.said, [NONE, NONE]);
    assert.equal(at.anew, 0);
  });

  test("L2: a named authority: the line also says where its root belongs", () => {
    const { at, look } = watched({ named: true });
    look(null, 30_000);
    assert.match(at.said[0], /\(the authority\), that a private authority's root certificate is in authorities\/acme-authority\.pem/);
  });

  test("L3: none and the volume cannot be written: that is said in place of the DNS, at once when it starts", () => {
    const { at, look } = watched();
    look(null, 30_000);
    at.problem = { code: "ENOSPC", where: null };
    look(null, 30_000);
    assert.deepEqual(at.said, [NONE, LINES.noCertificateUnwritable(NAME, { code: "ENOSPC", where: null })]);
    assert.match(at.said[1], /cannot be written \(ENOSPC\).*disk is not full/);
    assert.doesNotMatch(at.said[1], /DNS/);
    look(null, HOUR - 30_000);
    assert.equal(at.said.length, 2);
    look(null, 30_000);
    assert.equal(at.said.length, 3);
    assert.equal(at.anew, 0);
  });

  test("L3: the volume is tried for the line itself, so that a line true 20 seconds ago is not printed", () => {
    const { at, look } = watched();
    at.problem = { code: "ENOSPC", where: null };
    look(null, 30_000);
    assert.equal(at.said.length, 1);
    at.now += HOUR - 10_000;
    look();
    // Mended since the try of 10 seconds ago, as the hour's line is due.
    at.problem = null;
    look(null, 10_000);
    assert.equal(at.said.at(-1), NONE);
  });

  test("L4: writable again after it was not: the authority is asked anew at once, and once", () => {
    const { at, look } = watched();
    at.problem = { code: "ENOSPC", where: null };
    look(null, 30_000);
    at.problem = null;
    look(null, 29_999);
    assert.equal(at.anew, 0);
    look(null, 1);
    assert.equal(at.anew, 1);
    assert.equal(at.said.at(-1), NONE);
    look(null, 30_000);
    assert.equal(at.anew, 1);
  });

  test("L4: free space that hovers about 1 MiB asks anew once in an hour, not each time", () => {
    const { at, look } = watched();
    look(null, 30_000);
    const hover = (rounds) => {
      for (let round = 0; round < rounds; round += 1) {
        at.problem = round % 2 ? null : { code: "ENOSPC", where: null };
        look(null, 30_000);
      }
    };
    hover(120);
    assert.equal(at.anew, 1);
    hover(4);
    assert.equal(at.anew, 2);
  });

  test("L5: none after 7 days, and each 7 days after: asked anew, before Caddy's 30 days end it", () => {
    const { at, look } = watched();
    look(null, 7 * DAY - 1);
    assert.equal(at.anew, 0);
    look(null, 1);
    look();
    assert.equal(at.anew, 1);
    look(null, 7 * DAY - 1);
    assert.equal(at.anew, 1);
    look(null, 1);
    assert.equal(at.anew, 2);
  });

  test("L6: each new certificate once, however late; seen again, nothing", () => {
    const { at, look } = watched();
    look(null, 30_000);
    const first = leaf("AA", at.now, at.now + 90 * DAY);
    look(first, 3 * DAY);
    look(first);
    assert.deepEqual(at.said, [NONE, LINES.obtained(NAME, first)]);
    look(leaf("BB", at.now, at.now + 90 * DAY));
    assert.match(at.said[2], /serial 0BB, valid until/);
    assert.equal(at.said.length, 3);
  });

  test("L7, L12: a good one: the volume is not tried; none shown after it says nothing and asks nothing", () => {
    const { at, look } = watched();
    const first = leaf("AA", at.now, at.now + 90 * DAY);
    look(first);
    look(first, DAY);
    look(null, 8 * DAY);
    assert.deepEqual([at.said, at.probes, at.anew], [[LINES.obtained(NAME, first)], 0, 0]);
  });

  test("L8, L10, L11: late from a quarter of its lifetime, not in the first 30 seconds, then each day, and after its end", () => {
    const { at, look } = watched();
    const began = at.now;
    const one = leaf("AA", began - 70 * DAY, began + 10 * DAY);
    look(one);
    look(one, 29_999);
    assert.deepEqual(at.said, [LINES.obtained(NAME, one)]);
    look(one, 1);
    look(one);
    assert.equal(at.said.length, 2);
    assert.match(at.said[1], /has not been renewed and expires at .*DNS.*ports 80 and 443.*Any answer is in the lines above/);
    look(one, DAY - 1);
    assert.equal(at.said.length, 2);
    look(one, 1);
    assert.equal(at.said.length, 3);
    at.now = one.notAfter;
    look(one);
    assert.match(at.said.at(-1), /has not been renewed and expired at /);
    assert.equal(at.said.length, 4);
    // L12: a greeting that fails, whatever the state, says nothing.
    look(null, 8 * DAY);
    assert.deepEqual([at.said.length, at.anew], [4, 0]);
    look(leaf("BB", at.now, at.now + 80 * DAY));
    assert.match(at.said.at(-1), /serial 0BB/);
    look(leaf("BB", at.now, at.now + 80 * DAY), DAY);
    assert.equal(at.said.length, 5);
  });

  test("L8: at the quarter itself, and not before", () => {
    const { at, look } = watched();
    const one = leaf("AA", at.now, at.now + 80 * DAY);
    look(one);
    look(one, 60 * DAY - 1);
    assert.equal(at.said.length, 1);
    look(one, 1);
    assert.equal(at.said.length, 2);
  });

  test("L9: late and the volume cannot be written: that is what to mend", () => {
    const { at, look } = watched();
    const one = leaf("AA", at.now - 70 * DAY, at.now + 10 * DAY);
    look(one);
    at.problem = { code: "EROFS", where: null };
    look(one, 30_000);
    assert.equal(at.said[1], LINES.notRenewedUnwritable(NAME, one.notAfter, false, { code: "EROFS", where: null }));
    assert.match(at.said[1], /expires at .*cannot be written \(EROFS\)/);
    at.problem = null;
    look(one, 30_000);
    assert.equal(at.said[2], LINES.notRenewed(NAME, "the authority", one.notAfter, false, false));
    // Renewal tries again by itself: nothing is asked anew while a certificate serves.
    assert.equal(at.anew, 0);
  });

  test("the volume is tried at most each 30 seconds while nothing is to be said", () => {
    const { at, look } = watched();
    for (let second = 0; second <= 150; second += 5) look(null, second ? 5_000 : 0);
    assert.equal(at.probes, 5);
  });

  test("the root of a private authority: none, or a certificate of an authority", { skip: noOpenssl }, (t) => {
    const at = folder(t);
    assert.deepEqual(readAuthorityRoot(at), { ok: true, file: null });
    writeFileSync(path.join(at, "acme-authority.pem"), authority + authority);
    assert.deepEqual(readAuthorityRoot(at), { ok: true, file: path.join(at, "acme-authority.pem") });
    assert.equal(keptProblem(at), null);
    assert.deepEqual(readdirSync(at), ["acme-authority.pem"]);
    assert.equal(issuerText({ directory: "https://c/d", email: null }, null), "tls {\n\tissuer acme {\n\t\tdir https://c/d\n\t\ttest_dir https://c/d\n\t}\n}\n");
  });
});

const ROOT_CLOSED = "The web server did not start, and serves nothing. authorities/acme-authority.pem cannot be looked for: the folder authorities/ is closed to user 65532, which the web server runs as. Open it: chmod 755 authorities.";

describe("a folder authorities/ closed to the web server", () => {
  test("is told apart from a root that cannot be read, and is never taken for no root", (t) => {
    const look = () => {
      throw Object.assign(new Error("closed"), { code: "EACCES" });
    };
    const root = readAuthorityRoot(folder(t), look);
    assert.deepEqual(root, { ok: false, fault: "closed_folder" });
    assert.equal(LINES.rootRefused(root), ROOT_CLOSED);
  });

  test("ends the start with one line and one command, and asks no authority, with or without ACME_DIRECTORY", { ...LIMIT, skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a folder can be closed to" }, async (t) => {
    for (const env of [{}, { ACME_DIRECTORY: "https://ca.example.com/d" }]) {
      let authorities;
      const started = authority_(t, { env, lay: (paths) => chmodSync((authorities = paths.authorities), 0) });
      try {
        assert.equal(await started.done, 1);
        assert.deepEqual(started.events, []);
        assert.deepEqual(started.said, [ROOT_CLOSED]);
      } finally {
        chmodSync(authorities, 0o700);
      }
    }
  });
});

/** The delivered files without their comments. */
const delivered = (name) => readFileSync(path.join(selfhost, name), "utf8").split(/\r?\n/).filter((line) => !line.trim().startsWith("#")).join("\n");

describe("the delivered Caddyfile", () => {
  const text = delivered("Caddyfile");

  test("names no authority itself, has no administration and no HTTP/3, and makes no authority of its own", () => {
    for (const line of ["admin off", "persist_config off", "auto_https {$AUTO_HTTPS}", "storage file_system {$STORAGE}", "ocsp_stapling off", "protocols h1 h2"]) assert.ok(text.includes(line), line);
    // The authority is written by the start, on the site. `skip_install_trust` would make Caddy's own one, key and all.
    assert.doesNotMatch(text, /acme|cert_issuer|cert_ca|on_demand|tls internal|local_certs|skip_install_trust|h3/);
    // `email` stands in the log's filter alone.
    assert.doesNotMatch(text.replace(/^\s*email delete$/m, ""), /email/);
  });

  test("renews on Caddy's own rule, a third of the lifetime left, and looks every 10 minutes", () => {
    assert.doesNotMatch(text, /renewal_window_ratio/);
    assert.match(text, /renew_interval \{\$RENEW_INTERVAL\}/);
    const settings = readWebSettings({ SITE_HOST: "survey.example.com" }).settings;
    const env = caddyEnvironment({ settings, paths: { work: "/w", kept: "/certificates-kept", socket: "/s" } });
    assert.deepEqual([env.AUTO_HTTPS, env.STORAGE, env.RENEW_INTERVAL], ["disable_redirects", "/certificates-kept", "10m"]);
    assert.notEqual(env.OTHER_TLS_FILE, env.TLS_FILE);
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

  test("leaves the fields that hold ACME_EMAIL out of its log", () => {
    for (const field of ["email", "contact", "account_contact", "account", "key_location"]) assert.match(text, new RegExp(`\n\\s*${field} delete\n`), field);
  });

  test("takes the address out of an error about the account's files, and out of any other", () => {
    const [, pattern, by] = /error regexp "([^"]+)" "([^"]*)"/.exec(text);
    const logged = (error) => error.replace(new RegExp(pattern, "g"), by);
    assert.equal(logged("open /certificates-kept/acme/ca-d/users/a.person@example.com/a.person.json: no such file or directory"), "open /certificates-kept/acme/ca-d/-: no such file or directory");
    assert.equal(logged("invalid contact mailto:a.person@example.com"), "invalid contact -");
    assert.equal(logged("no address here"), "no address here");
  });

  test("sets the forwarded headers anew and drops the ones it does not set", () => {
    for (const line of ["header_up Host {$PUBLIC_AUTHORITY}", "header_up X-Forwarded-For {remote_host}", "header_up X-Forwarded-Proto https", "header_up -X-Forwarded-Host", "header_up -CF-Connecting-IP", "header_up -Forwarded", "header_up Expect 100-continue", "expect_continue_timeout 30s"]) {
      assert.ok(text.includes(line), line);
    }
    assert.doesNotMatch(text, /trusted_proxies|header_up \+/);
  });

  test("names only settings that the program is given", () => {
    const env = caddyEnvironment({ settings: { host: "a.b.example", authority: "a.b.example:9443", certificates: "files" }, paths: { work: "/w", socket: "/s" } });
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

  test("give the web server the socket, the certificates and the authorities read-only, and the kept volume", () => {
    for (const line of ["- socket:/run/site-studio:ro\n", "- ./certificates:/certificates:ro\n", "- ./authorities:/authorities:ro\n", "- certificates-kept:/certificates-kept\n"]) assert.ok(service("web").includes(line), line);
    assert.match(compose, /\nvolumes:\n(  [a-z-]+: \{\}\n)*  certificates-kept: \{\}\n/);
    assert.doesNotMatch(service("app"), /certificates-kept|ACME_/);
    for (const name of ["CERTIFICATES: ${CERTIFICATES:-automatic}", "ACME_DIRECTORY: ${ACME_DIRECTORY:-}", "ACME_EMAIL: ${ACME_EMAIL:-}", "RENEW_INTERVAL: ${RENEW_INTERVAL:-}"]) assert.ok(service("web").includes(name), name);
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

describe("the certificate that the volume holds", { skip: noOpenssl }, () => {
  const NAME = "survey.example.com";
  const DIRECTORY = "https://ca.example.com:9000/acme/acme/directory";
  const [CRT, KEY, META] = ["crt", "key", "json"].map((ending) => `certificates/ca.example.com-9000-acme-acme-directory/${NAME}/${NAME}.${ending}`);
  let good;
  let later;
  before(() => {
    good = issue("keptGood", `DNS:${NAME}`);
    later = issue("keptLater", `DNS:${NAME}`);
  });

  /** A volume that holds `pair` as Caddy keeps it, with an account and another name's files beside it. */
  function volume(t, pair = good, change = () => {}) {
    const at = folder(t);
    for (const [name, text] of [
      [CRT, pair.certificate],
      [KEY, pair.key],
      [META, '{"sans":["survey.example.com"]}'],
      ["acme/ca.example.com-9000-acme-acme-directory/users/default/default.key", "account"],
      [CRT.replaceAll(NAME, "other.example.com"), "another name's"],
    ]) {
      mkdirSync(path.dirname(path.join(at, name)), { recursive: true });
      writeFileSync(path.join(at, name), text);
    }
    change((name) => path.join(at, name));
    return at;
  }
  const all = (at) => readdirSync(at, { recursive: true }).filter((name) => statSync(path.join(at, name)).isFile()).sort();

  test("is where the library keeps it: the authority by host, port and path, then the name", () => {
    assert.deepEqual(keptNames(DIRECTORY, NAME), [CRT, KEY, META]);
    assert.equal(authorityFolder(LETS_ENCRYPT), "acme-v02.api.letsencrypt.org-directory");
    assert.equal(authorityFolder("https://CA.Example.com"), "ca.example.com");
    assert.equal(authorityFolder("https://ca.example.com:443/d/"), "ca.example.com-443-d");
    assert.equal(authorityFolder("https://[fd00::1]:9000/acme%20x"), "fd00--1-9000-acme_x");
  });

  test("none, good, ended, and damaged in each way", (t) => {
    const now = Date.now();
    assert.deepEqual(readKept(folder(t), DIRECTORY, NAME, now), { state: "none" });
    assert.equal(readKept(volume(t), DIRECTORY, NAME, now).state, "good");
    assert.ok(readKept(volume(t), DIRECTORY, NAME, now).notAfter > now + 29 * DAY);
    assert.equal(readKept(volume(t), DIRECTORY, NAME, now + 31 * DAY).state, "out_of_time");
    assert.equal(readKept(volume(t), DIRECTORY, NAME, now - DAY).state, "out_of_time");
    for (const [what, change] of [
      ["an empty certificate", (at) => writeFileSync(at(CRT), "")],
      ["half a certificate", (at) => writeFileSync(at(CRT), good.certificate.slice(0, 200))],
      ["a broken certificate", (at) => writeFileSync(at(CRT), "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n")],
      ["an empty key", (at) => writeFileSync(at(KEY), "")],
      ["another certificate's key", (at) => writeFileSync(at(KEY), later.key)],
      ["empty facts", (at) => writeFileSync(at(META), "")],
      ["facts that are no object", (at) => writeFileSync(at(META), "7")],
      ["no key", (at) => rmSync(at(KEY))],
      ["no certificate", (at) => rmSync(at(CRT))],
    ]) {
      assert.deepEqual(readKept(volume(t, good, change), DIRECTORY, NAME, now), { state: "damaged" }, what);
    }
    assert.deepEqual(readKept(volume(t, made.good), DIRECTORY, NAME, now), { state: "damaged" }, "another name's certificate");
  });

  test("metadata that the library cannot decode makes it damaged, so that it is set aside; other fields are taken", (t) => {
    const withMeta = (text) => readKept(volume(t, good, (name) => writeFileSync(name(META), text)), DIRECTORY, NAME, Date.now()).state;
    for (const meta of ["[]", '[{"sans":["a"]}]', '{"sans":"a"}', '{"sans":{}}', '{"sans":[1]}', '"a"', '{"SANS":"a"}', '{"Sans":[1]}', '{"ſans":"a"}', '{"sans":[],"SANS":{}}']) assert.equal(withMeta(meta), "damaged", meta);
    for (const meta of ["{}", '{"sans":null}', '{"sans":[]}', "null", '{"sans":[null]}', '{"sans":["a",null]}', '{"SANS":["a"]}', '{"sans":["a.example"],"issuer_data":[1],"added_later":{"a":1}}']) assert.equal(withMeta(meta), "good", meta);
  });

  test("one that cannot be read is named, with why", { skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a file can be closed to" }, (t) => {
    const at = volume(t, good, (name) => chmodSync(name(CRT), 0));
    assert.deepEqual(readKept(at, DIRECTORY, NAME, Date.now()), { state: "unreadable", file: CRT, fault: "not_readable", code: undefined });
  });

  test("a damaged one is moved aside with what is there of it, whole, and nothing else is touched", (t) => {
    const at = volume(t, good, (name) => writeFileSync(name(CRT), "damaged"));
    const others = all(at).filter((name) => ![CRT, KEY, META].includes(name));
    const aside = setAside(at, DIRECTORY, NAME, Date.parse("2027-01-01T12:00:00Z"));
    assert.equal(aside, `set-aside/2027-01-01T12-00-00-000Z-${NAME}`);
    assert.deepEqual(all(at), [...others, ...["crt", "json", "key"].map((ending) => `${aside}/${NAME}.${ending}`)].sort());
    assert.equal(readFileSync(path.join(at, aside, `${NAME}.crt`), "utf8"), "damaged");
    assert.equal(readFileSync(path.join(at, aside, `${NAME}.key`), "utf8"), good.key);
    assert.deepEqual(readKept(at, DIRECTORY, NAME, Date.now()), { state: "none" });
  });

  const env = { SITE_HOST: NAME, ACME_DIRECTORY: DIRECTORY };
  const lay = (pair, change) => (paths) => (paths.kept = volume({ after: () => {} }, pair, change));

  test("S7: a damaged one is said once and the start goes on; S1 at the next start", LIMIT, async (t) => {
    let kept;
    const started = authority_(t, { env, lay: (paths) => (kept = paths.kept = volume(t, good, (name) => writeFileSync(name(CRT), ""))) });
    await started.until("the start", () => started.events.includes("start"));
    assert.match(started.said[0], /^The certificate kept for survey\.example\.com was damaged.*moved to set-aside\/.*a new one is asked for\.$/);
    assert.equal(started.said.length, 2);
    assert.equal(existsSync(path.join(kept, CRT)), false);
    started.stop();
    assert.equal(await started.done, 0);
    const again = authority_(t, { env, lay: (paths) => (paths.kept = kept) });
    await again.until("the start", () => again.events.includes("start"));
    assert.deepEqual(again.said, [LINES.automatic(NAME, DIRECTORY)]);
  });

  test("S4, S6, S8: a volume that takes nothing: a good one is served with a line; else refused, nothing moved", { ...LIMIT, skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a folder can be closed to" }, async (t) => {
    const closed = (pair, change) => {
      let at;
      const started = authority_(t, {
        env,
        lay: (paths) => {
          at = paths.kept = volume({ after: () => {} }, pair, change);
          chmodSync(at, 0o500);
        },
      });
      t.after(() => {
        chmodSync(at, 0o700);
        rmSync(at, { recursive: true, force: true });
      });
      return { ...started, at };
    };
    const served = closed(good);
    await served.until("the start", () => served.events.includes("start"));
    assert.match(served.said[0], /cannot be written \(EACCES\)\. The certificate kept for survey\.example\.com is served; it is valid until 20/);
    const ended = closed(good, (name) => (writeFileSync(name(CRT), made.short.certificate), writeFileSync(name(KEY), made.short.key)));
    assert.equal(await ended.done, 1);
    assert.deepEqual(ended.said, [LINES.keptUnwritable({ code: "EACCES", where: null })]);
    assert.equal(readFileSync(path.join(ended.at, CRT), "utf8"), made.short.certificate);
  });

  test("S9: an unreadable one ends the start with its name and the command that mends it", { ...LIMIT, skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a file can be closed to" }, async (t) => {
    const started = authority_(t, { env, lay: lay(good, (name) => chmodSync(name(KEY), 0)) });
    assert.equal(await started.done, 1);
    assert.deepEqual(started.events, []);
    assert.match(started.said[0], new RegExp(`serves nothing\\. In the volume certificates-kept, ${KEY.replaceAll(".", "\\.")} cannot be read by user 65532.*docker compose run .*chown web -R 65532:65532 /certificates-kept`));
  });
});

describe("the try of the volume", () => {
  test("writes 1 MiB, and leaves nothing, also after a failure that left a part", (t) => {
    const at = folder(t);
    let written = 0;
    assert.equal(keptProblem(at, undefined, (file, data) => (written = data.length)), null);
    assert.equal(written, PROBE_BYTES);
    assert.equal(PROBE_BYTES, 1024 * 1024);
    assert.equal(keptProblem(at), null);
    assert.deepEqual(readdirSync(at), []);
    const full = (file) => {
      writeFileSync(file, "part of it");
      throw Object.assign(new Error("full"), { code: "ENOSPC" });
    };
    assert.deepEqual(keptProblem(at, undefined, full), { code: "ENOSPC", where: null });
    assert.deepEqual(readdirSync(at), []);
    assert.deepEqual(keptProblem(path.join(at, "none")), { code: "ENOENT", where: null });
  });
});

describe("the names that no public authority certifies", () => {
  test(".home, .corp and the bare home.arpa among them", () => {
    for (const name of ["survey.home", "survey.corp", "home.arpa", "a.home.arpa", "survey.internal", "survey"]) assert.ok(privateName(name), name);
    for (const name of ["survey.example.com", "home.arpa.example.com", "my-home.org", "arpa.net", "acorp.com"]) assert.ok(!privateName(name), name);
  });
});

describe("the folders of the volume that are tried", () => {
  const DIRECTORY = "https://ca.example.com/d";
  const AUTHORITY = "ca.example.com-d";
  const NAME = "survey.example.com";
  const ADDRESS = "a.person@example.com";

  function volume(t) {
    const at = folder(t);
    for (const one of ["locks", `certificates/${AUTHORITY}/${NAME}`, `acme/${AUTHORITY}/users/${ADDRESS}`, `acme/${AUTHORITY}/challenge_tokens`]) mkdirSync(path.join(at, one), { recursive: true });
    return at;
  }
  const refusing = (part) => (file) => {
    if (file.includes(part)) throw Object.assign(new Error("closed"), { code: "EACCES" });
  };

  test("each folder Caddy writes in is tried, and named without the account's address", (t) => {
    const at = volume(t);
    const folders = () => writtenFolders(at, DIRECTORY, NAME);
    const tried = [];
    assert.equal(keptProblem(at, folders, (file) => tried.push(path.posix.dirname(path.relative(at, file).split(path.sep).join("/")))), null);
    assert.deepEqual(tried, [".", "locks", "certificates", `certificates/${AUTHORITY}`, `certificates/${AUTHORITY}/${NAME}`, "acme", `acme/${AUTHORITY}`, `acme/${AUTHORITY}/challenge_tokens`, `acme/${AUTHORITY}/users`, `acme/${AUTHORITY}/users/${ADDRESS}`]);
    assert.deepEqual(keptProblem(at, folders, refusing(`${path.sep}certificates${path.sep}.probe`)), { code: "EACCES", where: "certificates/" });
    const account = keptProblem(at, folders, refusing(ADDRESS));
    assert.deepEqual(account, { code: "EACCES", where: `the account's folder in acme/${AUTHORITY}/users/` });
    const line = LINES.keptUnwritable(account);
    assert.doesNotMatch(line, /a\.person/);
    assert.match(line, /cannot be written \(EACCES, the account's folder.*chown web -R 65532:65532 \/certificates-kept/);
  });

  test("a file among the accounts' folders is no account, and the volume counts as writable", (t) => {
    const at = folder(t);
    mkdirSync(path.join(at, `acme/${AUTHORITY}/users/${ADDRESS}`), { recursive: true });
    writeFileSync(path.join(at, `acme/${AUTHORITY}/users/.DS_Store`), "x");
    assert.equal(keptProblem(at, () => writtenFolders(at, DIRECTORY, NAME)), null);
    assert.equal(writtenFolders(at, DIRECTORY, NAME).filter(({ folder: one }) => one.startsWith(`acme/${AUTHORITY}/users/`)).length, 1);
  });

  test("a folder that is not there yet is no problem, and a file in a folder's place is", (t) => {
    const at = folder(t);
    const folders = () => writtenFolders(at, DIRECTORY, NAME);
    assert.equal(keptProblem(at, folders), null);
    writeFileSync(path.join(at, "certificates"), "in the way");
    assert.deepEqual(keptProblem(at, folders), { code: "ENOTDIR", where: "certificates/" });
  });

  test("a start with certificates/ closed to it is refused, and asks nothing", { ...LIMIT, skip: (process.platform === "win32" || process.getuid() === 0) && "needs a user that a folder can be closed to" }, async (t) => {
    const started = authority_(t, { env: { SITE_HOST: NAME, ACME_DIRECTORY: DIRECTORY }, lay: (paths) => mkdirSync(path.join(paths.kept, "certificates"), { mode: 0o500 }) });
    assert.equal(await started.done, 1);
    assert.deepEqual(started.events, []);
    assert.deepEqual(started.said, [LINES.keptUnwritable({ code: "EACCES", where: "certificates/" })]);
  });
});

// Each line that refuses a start, by its name in start/lines.mjs or web/lines.mjs, with words that both the line and
// the README's table "When a start refuses" hold. A new refusal has no entry here, and fails.
describe("the README's table of refused starts", () => {
  const code = { code: "EIO", where: null };
  const refusals = {
    app: {
      setting: "did not start.",
      badKey: "DEPLOYMENT_KEY is not a deployment key.",
      "bundle.unread": "The Worker bundle in the image",
      "bundle.acceptance": "The Worker bundle in the image",
      mailAuthority: "authorities/mail-authority.pem",
      mailAuthorityAlone: "authorities/mail-authority.pem is there and PRIVATE_MAIL_SERVER is not set.",
      mailConfiguration: "The configuration in the image",
      inUse: "Another container is using",
      noVolume: "No volume is mounted at",
      folderMounted: "is mounted by itself",
      temporary: "/tmp cannot be written",
      lockFile: "is not a plain file",
      socketInUse: "the socket folder.",
      "records.no_records_here": "are here; nothing was changed.",
      "records.record_unreadable": "installation.json on the records volume cannot be read",
      "records.other_installation": "These records belong to",
      "records.records_without_name": "but no installation.json",
      "records.records_outside_folder": "but no installation.json",
      records_missing: "Set-up was completed on this installation, and now the records say that there is no administrator",
      volume: "cannot be used (",
      no_answer: "The server did not say within 60 seconds",
      ended_before_answer: "The server ended before it said",
    },
    web: {
      setting: "did not start.",
      rootRefused: "authorities/acme-authority.pem",
      rootWithoutDirectory: "authorities/acme-authority.pem is there and ACME_DIRECTORY is not set",
      keptUnwritable: "The volume certificates-kept cannot be written",
      keptUnreadable: "In the volume certificates-kept,",
      setAsideFailed: "could not be moved aside",
      authorityNotTaken: "Its program did not take the settings of the authority.",
      refused: "certificates/certificate.pem",
      notReadAtStart: "could not be read in 10 seconds",
    },
  };
  const arguments_ = {
    mailAuthority: [{ fault: "holds_key" }],
    "records.other_installation": ["a.example", "b.example"],
    volume: ["records volume", "EIO"],
    setting: ["SITE_HOST", "is wrong"],
    rootRefused: [{ fault: "holds_key" }],
    keptUnwritable: [code],
    keptUnreadable: [{ file: "certificates/a.crt", fault: "not_readable" }],
    setAsideFailed: ["a.example", "EIO"],
    refused: [{ file: "certificate.pem", fault: "missing" }, "a.example"],
    "records.no_records_here": ["a.example", "b.example"],
  };
  const flat = (lines, under = "") => Object.entries(lines).flatMap(([name, line]) => (typeof line === "object" ? flat(line, `${name}.`) : [[under + name, line]]));

  test("names every refusal of both containers", () => {
    const readme = readFileSync(path.join(selfhost, "../../README.md"), "utf8");
    const table = readme.split("### When a start refuses")[1].split("\n## ")[0];
    for (const [container, lines] of [["app", START_LINES], ["web", LINES]]) {
      const found = [];
      for (const [name, line] of flat(lines)) {
        // By its source, so that only a refusal has to be given arguments.
        if (!/NOT_STARTED\b|did not start/.test(String(line))) continue;
        found.push(name);
        const text = typeof line === "function" ? line(...(arguments_[name] ?? ["x", "x"])) : line;
        assert.match(text, /(The server|The web server) did not start/, name);
        const words = refusals[container][name];
        assert.ok(words, `${container} ${name}: a refusal that this test does not know`);
        assert.ok(text.includes(words), `${container} ${name}: the line no longer holds "${words}"`);
        assert.ok(table.includes(words), `${container} ${name}: the README's table does not hold "${words}"`);
      }
      assert.deepEqual(found.sort(), Object.keys(refusals[container]).sort(), container);
    }
  });
});
