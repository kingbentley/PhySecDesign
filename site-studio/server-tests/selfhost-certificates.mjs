// Certificates that the web server gets by itself (story 2.21, part 3), checked as an operator runs it: the two
// images, the delivered Compose file, and a private certificate authority (smallstep/step-ca) that reaches the
// web server through the ports published on the host, as a public one would. Run from site-studio/:
//   npm run smoke:selfhost-certificates
// What goes wrong is in selfhost-certificates-troubles.mjs, which runs beside the rest on a network of its own.
// It needs Docker on Linux and `openssl`, and takes about 6 minutes. Ports 80 and 443 are used where they are
// free; otherwise other ports, with the authority's own flags for them, and the run says so. A start that finds
// one of them held says what holds it and is tried again for about a minute.
// SELFHOST_BUNDLE=<folder> builds the images from a finished bundle, as in selfhost-image.mjs.
//
// **No public certificate authority is ever asked.** Besides the settings that name the test authority, every
// container of the web server is given a name server that leads nowhere and hosts entries that point the public
// authorities' names at itself, or no network at all; and before each start the Compose file as rendered is read
// for both. Let's Encrypt as the delivered authority is only read from the adapted settings, never run.
//
// Every key, certificate and password is made for the run and none is printed. The run names its containers,
// volumes and images after itself and removes those alone, also after a failure.
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync, randomBytes, X509Certificate } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkTroubles } from "./selfhost-certificates-troubles.mjs";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.dirname(site);
const selfhost = path.join(site, "deploy", "selfhost");
const dockerfile = path.join(selfhost, "Dockerfile");
const BUNDLE = process.env.SELFHOST_BUNDLE ? ["--build-context", `bundle=${process.env.SELFHOST_BUNDLE}`] : [];
/** step-ca 0.31.0, the list for all platforms. */
const CA_IMAGE = "smallstep/step-ca:0.31.0@sha256:6ff9152b060fda4002b866be24f483d2ec306e73ddcf5be7a6b0dea0c4da296a";
const LETS_ENCRYPT = "https://acme-v02.api.letsencrypt.org/directory";
/** The names of the public authorities a web server could turn to, pointed at itself. */
const PUBLIC_AUTHORITIES = ["acme-v02.api.letsencrypt.org", "acme-staging-v02.api.letsencrypt.org", "acme.zerossl.com", "api.zerossl.com"];
/** An address kept for documentation: no name server answers there. */
const NOWHERE = "192.0.2.1";

const RUN = `ssd-certs-${process.pid}-${randomBytes(3).toString("hex")}`;
const TAG = RUN.replace(/[^a-z0-9]/g, "");
const HOST = `survey.${TAG}.internal`;
const HOST_2 = `other.${TAG}.internal`;
const CA_HOST = `ca.${TAG}.test`;
const APP = `${RUN}:app`;
const WEB = `${RUN}:web`;
const NEW_WEB = `${RUN}:web-new`;
const ADMIN = { installationName: "Certificate Check", name: "Certificate Check Administrator", email: "certificate-check@example.test", password: randomBytes(12).toString("hex") };

const containers = new Set();
const volumes = new Set();
const images = new Set();
const folders = new Set();
const networks = new Set();
const secrets = new Set([ADMIN.password]);

class CheckFailure extends Error {}
function fail(message) {
  throw new CheckFailure(message);
}
const check = (condition, message) => condition || fail(message);
const began = Date.now();
const passed = (what) => console.log(`ok - ${what} (${Math.round((Date.now() - began) / 1000)} s)`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `text` with every secret, key block and set-up code taken out. */
function hidden(text) {
  let shown = String(text);
  for (const secret of secrets) shown = shown.split(secret).join("<secret>");
  return shown.replace(/-----BEGIN[^-]*PRIVATE KEY-----[\s\S]*?(-----END[^-]*PRIVATE KEY-----|$)/g, "<key>").replace(/[A-Z2-9]{24}/g, "<code>");
}

function docker(args, { input, mayFail = false, env } = {}) {
  const result = spawnSync("docker", args, { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...env } });
  if (result.error) fail(`docker could not be run (${result.error.code}).`);
  if (result.status !== 0 && !mayFail) fail(`docker ${args.slice(0, 2).join(" ")} failed (${result.status}): ${hidden(result.stderr).slice(-2000)}`);
  return { status: result.status, stdout: result.stdout, output: `${result.stdout}${result.stderr}` };
}
const inspect = (name) => JSON.parse(docker(["inspect", name]).stdout)[0];
const logs = (name) => docker(["logs", name], { mayFail: true }).output;

/** Docker's words where a port it is to publish is held by something else at that moment. */
// The first where a program holds it, the second where another container does.
const PORT_HELD = /failed to bind host port 0\.0\.0\.0:(\d+)\/tcp: address already in use|Bind for 0\.0\.0\.0:(\d+) failed: port is already allocated/;

/** The TCP sockets with `port` on this side, and Docker's containers. */
function holders(port) {
  let sockets = "ss could not be run.";
  // As root where sudo asks for nothing: otherwise ss names no other user's process.
  for (const [program, ...args] of [["sudo", "-n", "ss", "-tanp"], ["ss", "-tanp"]]) {
    const done = spawnSync(program, args, { encoding: "utf8" });
    if (done.status !== 0) continue;
    sockets = done.stdout.split("\n").filter((line) => line.split(/\s+/)[3]?.endsWith(`:${port}`)).join("\n") || "ss shows no socket on it.";
    break;
  }
  return `${sockets}\n${docker(["ps", "--all", "--format", "{{.Names}} | {{.Status}} | {{.Ports}}"], { mayFail: true }).output}`;
}

/**
 * A command of Docker that starts containers. Where a port to publish is held at that moment, what holds it is
 * printed and the command is tried again, for about a minute. Any other failure ends the check at once.
 */
async function startContainers(args) {
  for (const wait of [5, 10, 20, 25, 0]) {
    const done = docker(args, { mayFail: true });
    if (done.status === 0) return;
    const held = PORT_HELD.exec(done.output);
    const port = held?.[1] ?? held?.[2];
    if (!port || !wait) fail(`docker ${args.slice(0, 2).join(" ")} failed (${done.status}): ${hidden(done.output).slice(-2000)}`);
    console.log(`Port ${port} was held at the start; it is tried again in ${wait} s. What holds it now:\n${hidden(holders(port))}`);
    await sleep(wait * 1000);
  }
}

async function until(what, reached, seconds, say = () => "") {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const value = await reached();
    if (value) return value;
    if (Date.now() > deadline) fail(`${what} did not happen within ${seconds} s.\n${hidden(say()).slice(-4000)}`);
    await sleep(500);
  }
}

function temporaryFolder() {
  const made = mkdtempSync(path.join(tmpdir(), "selfhost-certs-"));
  chmodSync(made, 0o755);
  folders.add(made);
  return made;
}

/** A script in a container of the application's image, with no network, as root, with `volume` at /v. */
const onVolume = (volume, script, input) =>
  docker(["run", "--rm", "--interactive", "--network", "none", "--user", "0", "--volume", `${volume}:/v`, "--entrypoint", "node", APP, "-e", `const fs = require("fs"), path = require("path"), crypto = require("crypto"); const input = JSON.parse(fs.readFileSync(0, "utf8") || "null"); ${script}`], { input: JSON.stringify(input ?? null) }).stdout;

// ---------------------------------------------------------------------------------------------------------
// The settings as delivered, read and not run

/** The web server's own start, inside its image with no network, with Caddy asked to adapt and not to run. */
function adapted(env, authorityRoot) {
  const script = `
    import { spawnSync } from "node:child_process";
    import { mkdirSync, writeFileSync } from "node:fs";
    import { caddyEnvironment } from "/app/deploy/selfhost/web/caddy.mjs";
    import { WEB_PATHS } from "/app/deploy/selfhost/web/paths.mjs";
    import { runWeb } from "/app/deploy/selfhost/web/run.mjs";
    const paths = { ...WEB_PATHS, authorities: "/tmp/authorities", kept: "/tmp" };
    mkdirSync(paths.authorities);
    if (process.env.ROOT_PEM) writeFileSync(paths.authorities + "/acme-authority.pem", process.env.ROOT_PEM);
    let adapted = null;
    const program = (settings) => ({ valid() {
      const done = spawnSync(paths.caddy, ["adapt", "--config", paths.caddyfile, "--adapter", "caddyfile"], { env: caddyEnvironment({ settings, paths }), encoding: "utf8" });
      if (done.status === 0) adapted = done.stdout;
      return false;
    } });
    const said = [];
    await runWeb({ env: process.env, paths, say: (line) => said.push(line), program }).done;
    process.stdout.write(JSON.stringify({ adapted: adapted && JSON.parse(adapted), said }));
  `;
  const settings = { ...env, ...(authorityRoot ? { ROOT_PEM: authorityRoot } : {}) };
  const names = Object.keys(settings).flatMap((name) => ["--env", name]);
  const out = docker(["run", "--rm", "--network", "none", "--read-only", "--tmpfs", "/tmp", ...names, "--entrypoint", "node", WEB, "--input-type=module", "-e", script], { env: settings }).stdout;
  return JSON.parse(out);
}

/** Every `issuers` list and every certificate name in adapted settings. */
function authoritiesIn(config) {
  return (config.apps.tls?.automation?.policies ?? []).map((policy) => ({ subjects: policy.subjects ?? [], issuers: policy.issuers ?? [] }));
}

function checkDelivered(authorityRoot) {
  const one = (settings, ca, host) => {
    const { adapted: config, said } = adapted(settings, ca === LETS_ENCRYPT ? null : authorityRoot);
    check(config, `The settings for ${host} could not be adapted: ${said.join(" ")}`);
    const named = authoritiesIn(config).filter((policy) => policy.subjects.length > 0 || policy.issuers.length > 0);
    check(named.length === 1 && named[0].subjects.join() === host, `For ${host} the authorities are ${JSON.stringify(authoritiesIn(config))}.`);
    const [issuer, second] = named[0].issuers;
    check(!second && issuer.module === "acme" && issuer.ca === ca && issuer.test_ca === ca, `For ${host} the authority is ${JSON.stringify(named[0].issuers)}.`);
    const text = JSON.stringify(config);
    check(!/zerossl|renewal_window_ratio|"internal"|on_demand|"pki"|load_files/.test(text), `For ${host} the settings hold more than the one authority: ${text}`);
    check(ca === LETS_ENCRYPT ? !issuer.trusted_roots_pem_files : issuer.trusted_roots_pem_files?.join() === "/tmp/authorities/acme-authority.pem", `For ${host} the trusted roots are ${issuer.trusted_roots_pem_files}.`);
    check(config.apps.tls.automation.renew_interval === 600_000_000_000, "The certificates are not looked at every 10 minutes.");
    check(config.storage?.root === "/tmp", "The certificates are not kept where the volume is.");
    return text;
  };
  const delivered = one({ SITE_HOST: "survey.example.com" }, LETS_ENCRYPT, "survey.example.com");
  check(delivered.includes(LETS_ENCRYPT), "Let's Encrypt is not named.");
  for (const host of ["survey.example.com", HOST]) {
    const directory = `https://${CA_HOST}:9000/acme/acme/directory`;
    const text = one({ SITE_HOST: host, ACME_DIRECTORY: directory, ACME_EMAIL: "admin@example.com" }, directory, host);
    check(!text.includes("letsencrypt"), "With another authority named, Let's Encrypt is still in the settings.");
    check(text.includes('"email":"admin@example.com"'), "ACME_EMAIL is not in the settings.");
  }
  passed("read, not run: as delivered one authority, Let's Encrypt, and no second one; with ACME_DIRECTORY that one alone");
}

// ---------------------------------------------------------------------------------------------------------
// Refusals, with no network at all

function checkRefusals(authorityRoot, operator) {
  const certificates = `${RUN}-refusal-certificates`;
  const authorities = `${RUN}-refusal-authorities`;
  for (const name of [certificates, authorities]) {
    docker(["volume", "create", name]);
    volumes.add(name);
  }
  onVolume(certificates, `fs.writeFileSync("/v/certificate.pem", input.certificate); fs.writeFileSync("/v/private-key.pem", input.key, { mode: 0o400 }); fs.chownSync("/v/private-key.pem", 65532, 65532); fs.chmodSync("/v", 0o755);`, operator);
  function refused(what, env, line, rootText) {
    onVolume(authorities, `fs.rmSync("/v/acme-authority.pem", { force: true }); if (input) fs.writeFileSync("/v/acme-authority.pem", input); fs.chmodSync("/v", 0o755);`, rootText ?? null);
    const name = `${RUN}-refused`;
    containers.add(name);
    const names = Object.keys(env).flatMap((variable) => ["--env", variable]);
    const done = docker(["run", "--name", name, "--init", "--network", "none", "--read-only", "--cap-drop", "ALL", "--tmpfs", "/tmp", "--tmpfs", "/certificates-kept:uid=65532,gid=65532,mode=0700", "--volume", `${certificates}:/certificates:ro`, "--volume", `${authorities}:/authorities:ro`, ...names, WEB], { env, mayFail: true });
    check(done.status === 1 && line.test(done.output) && !done.output.includes('"logger"'), `${what}: exit ${done.status}, and the output is:\n${hidden(done.output)}`);
    check(done.output.trim().split("\n").length === 1, `${what}: not one line:\n${hidden(done.output)}`);
    docker(["rm", "--force", name]);
    containers.delete(name);
  }
  for (const host of ["survey", "survey.internal", "survey.local", "survey.home", "survey.corp", "home.arpa"]) refused(host, { SITE_HOST: host }, /SITE_HOST: no public certificate authority can certify .*CERTIFICATES=files.*ACME_DIRECTORY/);
  const named = { SITE_HOST: "survey.example.com", ACME_DIRECTORY: `https://${CA_HOST}/d` };
  refused("a plain http directory", { ...named, ACME_DIRECTORY: `http://${CA_HOST}/d` }, /ACME_DIRECTORY: it must be the https/);
  refused("a wrong e-mail address", { ...named, ACME_EMAIL: "admin" }, /ACME_EMAIL: it must be one e-mail address/);
  refused("an interval out of range", { ...named, RENEW_INTERVAL: "1s" }, /RENEW_INTERVAL: it is for tests only/);
  refused("a root without an authority", { SITE_HOST: "survey.example.com" }, /acme-authority\.pem is there and ACME_DIRECTORY is not set/, authorityRoot);
  refused("a root that is no certificate", named, /acme-authority\.pem holds no certificate/, "nothing\n");
  refused("a server's certificate as root", named, /acme-authority\.pem holds a certificate that is not an authority's/, operator.certificate);
  refused("files for another name", { SITE_HOST: "survey.example.com", CERTIFICATES: "files" }, /certificate\.pem is not for survey\.example\.com/);
  passed("a name nobody certifies, each setting of a wrong form and files that do not fit end the web server with one line");
}

// ---------------------------------------------------------------------------------------------------------
// The operator's own certificate, which `automatic` must never serve

function operatorPair(host) {
  const folder = temporaryFolder();
  const openssl = (...args) => execFileSync("openssl", args, { cwd: folder, stdio: ["ignore", "ignore", "pipe"] });
  const newKey = (name) => writeFileSync(path.join(folder, name), generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  newKey("ca.key");
  newKey("leaf.key");
  openssl("req", "-x509", "-new", "-key", "ca.key", "-out", "ca.crt", "-days", "2", "-subj", "/CN=Operator test authority");
  writeFileSync(path.join(folder, "ext"), `subjectAltName=DNS:${host}\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n`);
  openssl("req", "-new", "-key", "leaf.key", "-out", "leaf.csr", "-subj", "/CN=server");
  openssl("x509", "-req", "-in", "leaf.csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial", "-days", "1", "-extfile", "ext", "-out", "leaf.crt");
  const read = (name) => readFileSync(path.join(folder, name), "utf8");
  const certificate = read("leaf.crt");
  return { certificate, key: read("leaf.key"), root: read("ca.crt"), serial: new X509Certificate(certificate).serialNumber };
}

// ---------------------------------------------------------------------------------------------------------
// The test authority

/** With SELFHOST_OTHER_PORTS=1, ports 80 and 443 are left alone, for a machine on which something else comes and goes. */
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "0.0.0.0", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
/** Whether a TCP socket has `port` on this side, on any address. One that only waits out its time (06) is no hindrance. */
const onSocket = (port) =>
  ["/proc/net/tcp", "/proc/net/tcp6"].filter(existsSync).some((file) =>
    readFileSync(file, "utf8").split("\n").slice(1).some((line) => {
      const [, local, , state] = line.trim().split(/\s+/);
      return local !== undefined && parseInt(local.split(":")[1], 16) === port && state !== "06";
    }));
/**
 * Whether `port` can be bound on 0.0.0.0, as Docker binds it. A user who is not root may be refused a port below
 * 1024 whether or not it is held (EACCES): the kernel's list of sockets is read then.
 */
const unused = (port) =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", (error) => {
      if (error.code === "EADDRINUSE") resolve(false);
      else if (error.code === "EACCES") resolve(!onSocket(port));
      else reject(error);
    });
    server.listen(port, "0.0.0.0", () => server.close(() => resolve(true)));
  });

async function testAuthority(ports) {
  const volume = `${RUN}-ca`;
  const name = `${RUN}-ca`;
  docker(["volume", "create", volume]);
  volumes.add(volume);
  docker(["run", "--rm", "--network", "none", "--volume", `${volume}:/home/step`, "--entrypoint", "sh", CA_IMAGE, "-c",
    `umask 077 && head -c 24 /dev/urandom | base64 > /home/step/password && step ca init --name "Test authority" --dns ${CA_HOST} --address :9000 --provisioner admin --password-file /home/step/password --acme > /dev/null 2>&1`]);
  const port = await freePort();
  let earlier = "";
  const authority = {
    directory: `https://${CA_HOST}:${port}/acme/acme/directory`,
    root: docker(["run", "--rm", "--network", "none", "--volume", `${volume}:/home/step`, "--entrypoint", "cat", CA_IMAGE, "/home/step/certs/root_ca.crt"]).stdout,
    /** What it has logged, across its restarts. */
    logs: () => earlier + (containers.has(name) ? logs(name) : ""),
    count: (route) => (authority.logs().match(new RegExp(`path=/acme/acme/${route}\\b`, "g")) ?? []).length,
    stop() {
      if (!containers.has(name)) return;
      earlier += logs(name);
      docker(["rm", "--force", name]);
      containers.delete(name);
    },
    /**
     * Starts it anew. `lifetime` is what its certificates last (step-ca also dates them a minute back); `allow`
     * names the only names it certifies; `challenge` the only way it asks its question (`tls-alpn-01`, `http-01`).
     */
    async start({ lifetime = "2m", allow = null, challenge = null } = {}) {
      authority.stop();
      onVolume(
        volume,
        `const file = "/v/config/ca.json"; const config = JSON.parse(fs.readFileSync(file, "utf8"));
         const acme = config.authority.provisioners.find((p) => p.type === "ACME");
         acme.claims = { ...acme.claims, minTLSCertDuration: "1m", defaultTLSCertDuration: input.lifetime, maxTLSCertDuration: "24h" };
         if (input.challenge) acme.challenges = [input.challenge]; else delete acme.challenges;
         if (input.allow) config.authority.policy = { x509: { allow: { dns: input.allow } } }; else delete config.authority.policy;
         fs.writeFileSync(file, JSON.stringify(config));`,
        { lifetime, allow, challenge },
      );
      const flags = [...(ports.https === 443 ? [] : ["--acme-tls-port", String(ports.https)]), ...(ports.http === 80 ? [] : ["--acme-http-port", String(ports.http)])];
      containers.add(name);
      docker(["run", "--detach", "--name", name, "--dns", NOWHERE, ...[HOST, HOST_2].flatMap((host) => ["--add-host", `${host}:host-gateway`]), "--publish", `${port}:9000`, "--volume", `${volume}:/home/step`,
        "--entrypoint", "step-ca", CA_IMAGE, "/home/step/config/ca.json", "--password-file", "/home/step/password", ...(flags.length ? ["--insecure", ...flags] : [])]);
      await until("the test authority's start", () => logs(name).includes("Serving HTTPS"), 30, () => logs(name));
    },
  };
  return authority;
}

// ---------------------------------------------------------------------------------------------------------
// The installation

function installation(authority, ports, operator) {
  const folder = path.join(temporaryFolder(), "selfhost");
  for (const part of ["", "certificates", "authorities"]) {
    mkdirSync(path.join(folder, part), { recursive: true });
    chmodSync(path.join(folder, part), 0o755);
  }
  copyFileSync(path.join(selfhost, "docker-compose.yml"), path.join(folder, "docker-compose.yml"));
  const project = `site-survey-${HOST.replace(/\./g, "")}`;
  const override = path.join(path.dirname(folder), "run.yml");
  const at = { folder, project, web: `${project}-web-1`, app: `${project}-app-1`, kept: `${project}_certificates-kept`, records: `${project}_records`, output: "" };
  at.image = (web) =>
    writeFileSync(override, [
      "services:",
      "  app:", `    image: ${APP}`, "    pull_policy: never", "    build: !reset null",
      "  web:", `    image: ${web}`, "    pull_policy: never", "    build: !reset null",
      `    dns: [${NOWHERE}]`,
      "    extra_hosts:", `      - "${CA_HOST}:host-gateway"`, ...PUBLIC_AUTHORITIES.map((name) => `      - "${name}:127.0.0.1"`),
      "",
    ].join("\n"));
  at.image(WEB);
  writeFileSync(path.join(folder, "authorities", "acme-authority.pem"), authority.root, { mode: 0o644 });
  onVolume(path.join(folder, "certificates"), `fs.writeFileSync("/v/certificate.pem", input.certificate); fs.writeFileSync("/v/private-key.pem", input.key, { mode: 0o400 }); fs.chownSync("/v/private-key.pem", 65532, 65532);`, operator);
  /** Only SITE_HOST and the test authority's settings, and the interval for tests. */
  const settings = { SITE_HOST: HOST, ACME_DIRECTORY: authority.directory, RENEW_INTERVAL: "5s", ...(ports.http === 80 ? {} : { HTTP_PORT: String(ports.http) }), ...(ports.https === 443 ? {} : { HTTPS_PORT: String(ports.https) }) };
  at.set = (changes) => {
    for (const [name, value] of Object.entries(changes)) {
      if (value === null) delete settings[name];
      else settings[name] = value;
    }
    writeFileSync(path.join(folder, ".env"), Object.entries(settings).map(([name, value]) => `${name}=${value}\n`).join(""), { mode: 0o600 });
  };
  at.set({});
  const composed = (args) => ["compose", "--project-directory", folder, "--project-name", project, "--file", path.join(folder, "docker-compose.yml"), "--file", override, ...args];
  at.compose = (args, options) => docker(composed(args), options);
  /** For a command that starts the web server, and with it publishes its ports. */
  at.start = (args) => startContainers(composed(args));
  /** Before any start: the web server would be given the test authority alone, and no way to a public one. */
  function guard(directory = authority.directory) {
    const web = JSON.parse(at.compose(["config", "--format", "json"]).stdout).services.web;
    const hosts = JSON.stringify(web.extra_hosts);
    check(web.environment.ACME_DIRECTORY === directory, "The settings do not name the test authority, so nothing is started.");
    check(web.dns.join() === NOWHERE && PUBLIC_AUTHORITIES.every((name) => hosts.includes(name)), "The web server could look up a public authority, so nothing is started.");
  }
  /** What the containers printed, kept before they are replaced. */
  at.collect = () => {
    for (const name of [at.web, at.app]) {
      const done = docker(["logs", name], { mayFail: true });
      if (done.status === 0) at.output += done.output;
    }
  };
  at.guard = guard;
  at.up = async (more = [], directory) => {
    guard(directory);
    at.collect();
    await at.start(["up", "--detach", "--no-build", ...more]);
    await until("the containers' health", () => [at.app, at.web].every((name) => inspect(name).State.Health?.Status === "healthy"), 120, () => logs(at.web) + logs(at.app));
  };
  /** Inside the web server's container: where the public authorities' names lead. */
  at.lookedUp = () => {
    const script = `const dns = require("dns").promises; Promise.all(${JSON.stringify([...PUBLIC_AUTHORITIES, "example.com"])}.map((name) => dns.lookup(name).then((found) => found.address, () => "none"))).then((all) => process.stdout.write(all.join()));`;
    return docker(["exec", at.web, "node", "-e", script]).stdout;
  };
  return at;
}

// ---------------------------------------------------------------------------------------------------------
// Requests, as a browser makes them from outside

/** `{ status, headers, body, serial, validFrom, validTo }`, or `{ status: 0, error }`. Each request is a connection of its own. */
function request(ports, { secure = true, host = HOST, name = host, ca, method = "GET", path: requestPath = "/", headers = {}, body }) {
  return new Promise((resolve) => {
    const port = secure ? ports.https : ports.http;
    const authority = port === (secure ? 443 : 80) ? host : `${host}:${port}`;
    let serial = null;
    let validFrom = 0;
    let validTo = 0;
    const sent = (secure ? https : http).request(
      { host: "127.0.0.1", port, method, path: requestPath, agent: false, timeout: 20000, ...(secure ? { ca, servername: name } : {}), headers: { host: authority, ...(body === undefined ? {} : { "content-length": Buffer.byteLength(body) }), ...headers } },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: text, serial, validFrom, validTo }));
      },
    );
    sent.on("socket", (socket) =>
      socket.once("secureConnect", () => {
        const leaf = socket.getPeerCertificate();
        [serial, validFrom, validTo] = [leaf.serialNumber, Date.parse(leaf.valid_from), Date.parse(leaf.valid_to)];
      }),
    );
    sent.on("error", (error) => resolve({ status: 0, error: error.code ?? error.message }));
    sent.on("timeout", () => sent.destroy(Object.assign(new Error("timeout"), { code: "TIMEOUT" })));
    sent.end(body);
  });
}

/** Every file and folder of a volume: path, mode, owner and, for a file, a digest. */
const volumeState = (volume) =>
  onVolume(
    volume,
    `const all = [".", ...fs.readdirSync("/v", { recursive: true })].sort();
     process.stdout.write(all.map((file) => { const s = fs.statSync(path.join("/v", file)); return [file, (s.mode & 0o777).toString(8), s.uid, s.isFile() ? crypto.createHash("sha256").update(fs.readFileSync(path.join("/v", file))).digest("hex") : "dir"].join(" "); }).join("\\n"));`,
  ).split("\n");
/** The account's files and the certificates, without the locks and marks that come and go. */
const keptFiles = (volume) => volumeState(volume).filter((line) => /^(acme\/.*\/users\/|certificates\/)/.test(line));

async function main() {
  const build = (target, tag) => {
    images.add(tag);
    docker(["build", "--file", dockerfile, "--target", target, ...BUNDLE, "--tag", tag, root], { env: { DOCKER_BUILDKIT: "1" } });
  };
  build("app", APP);
  build("web", WEB);

  const ports = !process.env.SELFHOST_OTHER_PORTS && (await unused(80)) && (await unused(443)) ? { http: 80, https: 443 } : { http: await freePort(), https: await freePort() };
  if (ports.http !== 80) console.log(`Ports 80 and 443 are taken or to be left alone: ${ports.http} and ${ports.https} are used, and the authority asks there (--insecure).`);
  const authority = await testAuthority(ports);
  const operator = operatorPair(HOST);
  secrets.add(operator.key.split("\n")[1]);
  checkDelivered(authority.root);
  checkRefusals(authority.root, operator);

  // Beside the rest, on a network and in containers of its own. Its failure is taken up at the end.
  const troubles = checkTroubles({ RUN, TAG, docker, logs, inspect, check, passed, until, sleep, onVolume, containers, volumes, networks, WEB, CA_IMAGE, NOWHERE, PUBLIC_AUTHORITIES }).then(() => null, (error) => error);

  const at = installation(authority, ports, operator);
  const ca = authority.root;
  const ask = (options) => request(ports, { ca, ...options });
  const webLog = () => logs(at.web);

  // The authority is not there at the first start.
  await at.up();
  check(at.lookedUp() === "127.0.0.1,127.0.0.1,127.0.0.1,127.0.0.1,none", `Inside the web server the public authorities lead to ${at.lookedUp()}.`);
  const firstContainer = inspect(at.web).State.StartedAt;
  const none = await ask({});
  check(none.status === 0 && /SSL|TLS|EPROTO|ECONNRESET/.test(none.error), `With no certificate yet, HTTPS answered ${none.status} ${none.error}.`);
  console.log(`  With no certificate yet, a client's greeting ends with ${none.error}.`);
  const page = await ask({ secure: false });
  check(page.status === 308 && page.headers.location.startsWith(`https://${HOST}`), `A page over plain HTTP answered ${page.status}.`);
  const api = await ask({ secure: false, path: "/api/v1/status" });
  check(api.status === 403 && api.body.includes("https_required"), `A server address over plain HTTP answered ${api.status}.`);
  const challenge = await ask({ secure: false, path: "/.well-known/acme-challenge/nothing-asked" });
  check(challenge.status === 403, `The challenge's path with nothing asked answered ${challenge.status}.`);
  check((await ask({ secure: false, host: "elsewhere.example.test" })).status === 421, "Another name over plain HTTP was not refused.");
  // With the time that Docker took it, by the clock that dates the container's start.
  const stamped = () => docker(["logs", "--timestamps", at.web], { mayFail: true }).output.split("\n").find((line) => line.includes(`No certificate for ${HOST} yet`));
  const noCertificate = await until("the line that there is no certificate", stamped, 60, webLog);
  // The web server counts from its own start (web/run.mjs), not from `up`, which may also have waited for a held port.
  check(Date.parse(noCertificate.split(" ")[0]) - Date.parse(firstContainer) >= 30_000, "The line about no certificate came at once.");
  check(/Check that the name's DNS entry points to this server, that ports 80 and 443 reach it/.test(webLog()), "The line does not say what to check.");
  check(/that a private authority's root certificate is in authorities\/acme-authority\.pem/.test(webLog()), "With ACME_DIRECTORY named, the line does not say where the authority's root belongs.");
  check(webLog().includes("could not get certificate from issuer"), "The authority's error is not in the output.");
  passed("with the authority stopped: no certificate, a line that says what to check, plain HTTP answers, and the container is healthy");

  // It is there and refuses the name; then it takes it.
  await authority.start({ allow: ["nothing.example.test"] });
  await until("the authority's refusal in the output", () => webLog().includes("rejectedIdentifier"), 150, webLog);
  check((await ask({})).status === 0, "HTTPS answered though the authority refused the name.");
  // It asks over TLS alone.
  await authority.start({ challenge: "tls-alpn-01" });
  const first = await until("the certificate, by itself", async () => ((reply) => reply.status === 200 && reply)(await ask({})), 240, webLog);
  const firstGot = Date.now();
  // From here on its certificates last an hour, and it asks over plain HTTP alone.
  await authority.start({ lifetime: "1h", challenge: "http-01" });
  check(inspect(at.web).State.StartedAt === firstContainer && inspect(at.web).RestartCount === 0, "The web server was restarted while it waited for its certificate.");
  check(/"challenge":"tls-alpn-01"/.test(webLog()), "The first certificate was not asked for over TLS.");
  check(first.body.includes("Site Survey Design"), "The page is not the application's.");
  check(first.serial !== operator.serial, "The operator's certificate file is served with an authority chosen.");
  check((await request(ports, { ca: operator.root })).status === 0, "A certificate of another source is served.");
  await until("the line with the serial", () => webLog().includes(`serial ${first.serial.replace(/^0+/, "")}`) || webLog().includes(`serial ${first.serial}`), 20, webLog);
  passed(`refused by the authority, said so; then its certificate came by itself over TLS: serial ${first.serial}, trusted by the authority's root`);

  const code = [...logs(at.app).matchAll(/^Set-up code: ([A-HJ-NP-Z2-9]{24})$/gm)].at(-1)?.[1];
  check(code, "No set-up code.");
  const origin = `https://${HOST}${ports.https === 443 ? "" : `:${ports.https}`}`;
  const post = (requestPath, body) => ask({ method: "POST", path: requestPath, body: JSON.stringify(body), headers: { "content-type": "application/json", accept: "application/json", origin, "x-site-survey-design": "1" } });

  // Renewal, with requests all the time.
  const expiry = first.validTo;
  check(expiry > Date.now(), "The certificate's end could not be read.");
  const setUp = await post("/api/v1/setup", { code, ...ADMIN });
  check(setUp.status === 200, `Set-up over HTTPS answered ${setUp.status}.`);
  let requests = 0;
  const failed = [];
  let renewed = null;
  let renewedAt = 0;
  while (!renewed || Date.now() < renewedAt + 5000) {
    const reply = requests % 20 === 0 ? await post("/api/v1/session/sign-in", { email: ADMIN.email, password: ADMIN.password }) : await ask({ path: "/api/v1/status" });
    requests += 1;
    if (reply.status !== 200) failed.push(`${reply.status} ${reply.error ?? ""}`);
    else if (!renewed && reply.serial !== first.serial) [renewed, renewedAt] = [reply.serial, Date.now()];
    check(Date.now() < expiry, `The first certificate ended and no other was served. ${hidden(webLog()).slice(-3000)}`);
    await sleep(100);
  }
  // The real rule is a third of the lifetime left. Caddy also renews at the last moment whatever its rule says
  // (5 times the interval, 25 s here), so that a certificate was renewed at all proves nothing.
  const left = (expiry - renewedAt) / (expiry - first.validFrom);
  check(left > 0.2 && left < 0.45, `The certificate was renewed with ${Math.round(left * 100)} % of its lifetime left, not with about a third.`);
  check(failed.length === 0, `${failed.length} of ${requests} requests failed while the certificate was renewed: ${[...new Set(failed)].join(", ")}`);
  check(inspect(at.web).State.StartedAt === firstContainer && inspect(at.web).RestartCount === 0, "The web server was restarted for the renewal.");
  check(webLog().includes("certificate renewed successfully") && /"challenge_type":"http-01"/.test(webLog()), "The renewal was not the web server's own, over HTTP.");
  passed(`renewed while it served: serial ${first.serial} became ${renewed}, ${Math.round((expiry - renewedAt) / 1000)} s before the first ended and ${Math.round((renewedAt - firstGot) / 1000)} s after it came; ${requests} requests, none failed, no restart; asked over HTTP`);

  // Kept over down and up, and over a new image, with the authority stopped.
  authority.stop();
  const accounts = authority.count("new-account");
  const kept = keptFiles(at.kept);
  check(kept.some((line) => /users\/default\/default\.key 600 65532/.test(line)), `The account is not on the volume: ${kept.join("; ")}`);
  const modes = volumeState(at.kept);
  const open = modes.filter((line) => !/^\S+ (700 65532 \S*dir|600 65532 [0-9a-f]{64})$/.test(line));
  check(open.length === 0, `On certificates-kept these are open to others or not the web server's: ${open.join("; ")}`);
  const same = async (after) => {
    const reply = await ask({});
    check(reply.status === 200 && reply.serial === renewed, `After ${after} HTTPS answered ${reply.status} ${reply.error ?? ""} with serial ${reply.serial}, not ${renewed}.`);
    check(keptFiles(at.kept).join() === kept.join(), `After ${after} the account or the certificate on the volume changed.`);
  };
  at.collect();
  at.compose(["down"]);
  await at.up();
  await same("down and up");
  const context = temporaryFolder();
  writeFileSync(path.join(context, "Dockerfile"), `FROM ${WEB}\nCOPY mark /app/mark\n`);
  writeFileSync(path.join(context, "mark"), "a newer image\n");
  images.add(NEW_WEB);
  docker(["build", "--network", "none", "--tag", NEW_WEB, context], { env: { DOCKER_BUILDKIT: "1" } });
  const before = inspect(at.web).Image;
  at.image(NEW_WEB);
  await at.up();
  check(inspect(at.web).Image !== before, "The new image was not started.");
  await same("a new image");
  check(authority.count("new-account") === accounts, "A new account was made.");
  passed(`kept: serial ${renewed} at once after down and up, and after a new image, with the authority stopped; no new account; the volume is user 65532's alone`);

  // With a certificate, no restart orders another.
  await authority.start({ lifetime: "1h" });
  const orders = authority.count("new-order");
  for (let time = 0; time < 3; time += 1) await startContainers(["restart", "--time", "60", at.web]);
  await until("health after restarts", () => inspect(at.web).State.Health?.Status === "healthy", 60, webLog);
  await sleep(10_000);
  await same("three restarts");
  check(authority.count("new-order") === orders, "A restart ordered a certificate.");
  passed("three restarts order no certificate");

  // To the operator's files and back, with the kept volume in place.
  at.set({ CERTIFICATES: "files" });
  await at.up();
  const own = await request(ports, { ca: operator.root });
  check(own.status === 200 && own.serial === operator.serial, `With files the web server answered ${own.status} ${own.error ?? ""} serial ${own.serial}.`);
  check((await ask({})).status === 0, "With files the authority's certificate is still served.");
  check(authority.count("new-order") === orders && authority.count("new-account") === accounts, "With files the authority was asked.");
  const other = operatorPair(HOST_2);
  onVolume(path.join(at.folder, "certificates"), `fs.writeFileSync("/v/certificate.pem", input.certificate); fs.rmSync("/v/private-key.pem"); fs.writeFileSync("/v/private-key.pem", input.key, { mode: 0o400 }); fs.chownSync("/v/private-key.pem", 65532, 65532);`, other);
  at.collect();
  at.guard();
  await at.start(["up", "--detach", "--no-build", "--force-recreate", "web"]);
  await until("the refusal of files for another name", () => webLog().includes(`is not for ${HOST}`), 30, webLog);
  await sleep(3000);
  for (const trusted of [ca, operator.root, other.root]) check((await request(ports, { ca: trusted })).status === 0, "With files that do not fit, something is served.");
  check(!webLog().includes('"logger"') && authority.count("new-order") === orders, "With files that do not fit, the web server's program ran or the authority was asked.");
  at.set({ CERTIFICATES: null });
  await at.up(["--force-recreate"]);
  await same("the way back to automatic, beside the operator's files");
  check(authority.count("new-order") === orders, "The way back ordered a certificate that is there.");
  passed("files never asks the authority, serves its own or nothing; back to automatic, the kept certificate and not the files");

  // Another authority named, with the first one's certificate on the volume: it is not served.
  const elsewhere = authority.directory.replace("/acme/acme/", "/acme/another/");
  at.set({ ACME_DIRECTORY: elsewhere });
  await at.up([], elsewhere);
  await until("the request to the other authority", () => webLog().includes("could not get certificate from issuer"), 30, webLog);
  check((await ask({})).status === 0, "With another authority named, the first one's certificate is still served.");
  at.set({ ACME_DIRECTORY: authority.directory });
  await at.up();
  await same("the way back to the first authority");
  check(authority.count("new-order") === orders, "The way back ordered a certificate that is there.");
  passed("with another authority named the first one's certificate is not served, and it is kept for the way back");

  // Another host name, with the certificate of the earlier one on the volume.
  at.set({ SITE_HOST: HOST_2, SITE_HOST_BEFORE: HOST });
  await at.up();
  const moved = await until("a certificate for the new name", async () => ((reply) => reply.status === 200 && reply)(await ask({ host: HOST_2 })), 90, webLog);
  check(moved.serial !== renewed, "The earlier name's certificate serves the new one.");
  const gone = await ask({ host: HOST });
  check(gone.status === 0, `The earlier name still answered ${gone.status}.`);
  check(authority.count("new-account") === accounts, "A new account was made for the new name.");
  passed("a new host name got a certificate of its own with the same account, and the earlier one's is not served");

  // No secret left lying.
  at.collect();
  const keys = JSON.parse(onVolume(at.kept, `process.stdout.write(JSON.stringify(fs.readdirSync("/v", { recursive: true }).filter((f) => f.endsWith(".key")).map((f) => fs.readFileSync(path.join("/v", f), "utf8"))));`));
  check(keys.length >= 3, `Only ${keys.length} keys are on the volume, so the search proves nothing.`);
  const fragments = [...keys, operator.key, other.key].flatMap((key) => key.split("\n").filter((line) => line.length >= 32 && !line.startsWith("-----")));
  for (const fragment of fragments) secrets.add(fragment);
  check(!at.output.includes("PRIVATE KEY"), "The output holds a key block.");
  check(!fragments.some((fragment) => at.output.includes(fragment)), "The output holds part of a key.");
  check(at.output.length > 10_000 && at.output.includes("could not get certificate from issuer"), "The output searched is not the web server's.");
  const found = onVolume(at.records, `let found = 0; for (const f of fs.readdirSync("/v", { recursive: true })) { const file = path.join("/v", f); if (!fs.statSync(file).isFile()) continue; const bytes = fs.readFileSync(file); if (bytes.includes("PRIVATE KEY") || input.some((k) => bytes.includes(k))) found += 1; } process.stdout.write(String(found));`, fragments);
  check(found === "0", `${found} files of the records volume hold a key.`);
  passed("no private key and no account key in the output of the containers or on the records volume");

  // A kept key that the web server's user cannot read: refused, and the command of the line gives it back.
  const beforeClosed = await ask({ host: HOST_2 });
  const keptKey = onVolume(at.kept, `const found = fs.readdirSync("/v/certificates", { recursive: true }).find((file) => file.endsWith(input)); const full = "/v/certificates/" + found; fs.chownSync(full, 0, 0); process.stdout.write(found);`, `${HOST_2}.key`);
  at.collect();
  at.guard();
  await at.start(["up", "--detach", "--no-build", "--force-recreate", "web"]);
  await until("the refusal of a key that cannot be read", () => webLog().includes("cannot be read by user 65532"), 30, webLog);
  const command = /docker compose (run .*?\/certificates-kept)/.exec(webLog())?.[1];
  check(webLog().includes(keptKey) && command, `The line does not name the file and the command: ${webLog()}`);
  at.compose(command.split(" "));
  await at.start(["restart", "web"]);
  await until("the kept certificate again", async () => (await ask({ host: HOST_2 })).serial === beforeClosed.serial, 60, webLog);
  passed("a kept key of another user ends the start with its name, and the line's own command gives it back");

  // The way to a new certificate before its time, as README.md gives it (a new root at the authority).
  const readme = readFileSync(path.join(site, "README.md"), "utf8");
  const anew = /docker compose (run --rm --no-deps --entrypoint mv web \/certificates-kept\/certificates \/certificates-kept\/[a-z-]+)\$\(date (\+[%A-Za-z-]+)\)/.exec(readme);
  check(anew, "README.md does not give the command for a new certificate.");
  // What the operator's shell puts in the place of $(date ...): a folder of its own each time.
  const dated = spawnSync("date", [anew[2]], { encoding: "utf8" }).stdout.trim();
  check(dated, "date gave nothing.");
  at.compose(`${anew[1]}${dated}`.split(" "));
  await at.start(["restart", "web"]);
  await until("a new certificate", async () => ((reply) => reply.status === 200 && reply.serial !== beforeClosed.serial)(await ask({ host: HOST_2 })), 90, webLog);
  passed("the README's command and a restart bring a new certificate");

  const troubleFailure = await troubles;
  if (troubleFailure) throw troubleFailure;

  // Down, with the installation's volumes.
  at.compose(["down", "--volumes", "--remove-orphans", "--timeout", "10"]);
}

function cleanUp() {
  // The installation first: its containers hold its volumes.
  for (const folder of folders) {
    const compose = path.join(folder, "selfhost", "docker-compose.yml");
    spawnSync("docker", ["compose", "--project-directory", path.dirname(compose), "--project-name", `site-survey-${HOST.replace(/\./g, "")}`, "--file", compose, "down", "--volumes", "--remove-orphans", "--timeout", "10"], { env: { ...process.env, SITE_HOST: HOST }, stdio: "ignore" });
  }
  for (const name of containers) docker(["rm", "--force", name], { mayFail: true });
  for (const name of volumes) docker(["volume", "rm", "--force", name], { mayFail: true });
  for (const name of networks) docker(["network", "rm", name], { mayFail: true });
  for (const tag of images) docker(["image", "rm", "--force", tag], { mayFail: true });
  for (const folder of folders) {
    // The certificate files there belong to another user.
    spawnSync("docker", ["run", "--rm", "--network", "none", "--user", "0", "--volume", `${folder}:/c`, "--entrypoint", "sh", CA_IMAGE, "-c", "rm -rf /c/selfhost/certificates"], { stdio: "ignore" });
    rmSync(folder, { recursive: true, force: true });
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    cleanUp();
    process.exit(1);
  });
}
try {
  await main();
  console.log(`The certificates check passed (${Math.round((Date.now() - began) / 1000)} s).`);
} catch (error) {
  console.error(`The certificates check failed: ${hidden(error instanceof CheckFailure ? error.message : (error?.stack ?? error))}`);
  process.exitCode = 1;
} finally {
  cleanUp();
}
