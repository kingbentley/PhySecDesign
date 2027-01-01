// The `https` group of the self-hosted image check (story 2.21, part 2; selfhost-image.mjs): the two images, run
// by the delivered Compose files with an operator's certificate files, and reached over HTTPS and HTTP as a
// browser and others would. Two installations stand side by side, each in a folder of the same name.
//
// The authority, every certificate and every key are made for the run with `openssl`. A client from outside is a
// container with no network, given one end of a veth pair: that needs `ip`, `nsenter` and root (or sudo
// without a password), and the run says when it is left out. In CI it is not left out. IPv6 is checked where
// Docker can make an IPv6 network, and the run says which.
import { execFileSync, spawnSync } from "node:child_process";
import { generateKeyPairSync, randomBytes, randomInt, X509Certificate } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { connect as netConnect, createServer } from "node:net";
import path from "node:path";
import tls from "node:tls";

/**
 * One request, run here and, as its own text, inside a container. Answers `{ status, headers, body }`, or
 * `{ status: 0, error }` with the error's code.
 */
function send(web, options) {
  const { secure = true, address, port, host, method = "GET", path: requestPath = "/", headers = {}, body, ca, servername, local, timeout = 30000 } = options;
  return new Promise((resolve) => {
    const sent = (secure ? web.https : web.http).request(
      {
        host: address,
        port,
        method,
        path: requestPath,
        agent: false,
        localAddress: local,
        timeout,
        ...(secure ? { ca, servername: servername ?? host.replace(/:\d+$/, "") } : {}),
        headers: { host, ...(body === undefined ? {} : { "content-length": String(web.Buffer.byteLength(body)) }), ...headers },
      },
      (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: text }));
      },
    );
    sent.on("error", (error) => resolve({ status: 0, error: error.code ?? error.message }));
    sent.on("timeout", () => sent.destroy(Object.assign(new Error("timeout"), { code: "TIMEOUT" })));
    sent.end(body);
  });
}

export async function checkHttps(kit) {
  const { RUN, check, passed, sleep, docker, hidden, secrets, containers, volumes, images, temporaryFolder, site, PLATFORM, BUNDLE_FOLDER, PATIENCE, CODE_LINE, ADMIN } = kit;
  const selfhost = path.join(site, "deploy", "selfhost");
  const APP = `${RUN}:https-app`;
  const WEB = `${RUN}:https-web`;
  const tag = RUN.replace(/[^a-z0-9]/g, "");
  const HOST_A = `a.${tag}.example.test`;
  const HOST_B = `b.${tag}.example.test`;
  const HSTS = /HSTS_VALUE = "([^"]+)"/.exec(readFileSync(path.join(site, "server", "httpsRedirect.ts"), "utf8"))[1];
  const refusalText = /https_required: \{ status: (\d+), message: "([^"]+)" \}/.exec(readFileSync(path.join(site, "shared", "refusal.ts"), "utf8"));
  const HTTPS_REQUIRED = JSON.stringify({ error: { code: "https_required", message: refusalText[2] } });
  const savedText = /may_have_been_saved: \{\s*status: (\d+),\s*message: "([^"]+)",?\s*\}/.exec(readFileSync(path.join(site, "shared", "refusal.ts"), "utf8"));
  const MAY_HAVE_BEEN_SAVED = JSON.stringify({ error: { code: "may_have_been_saved", message: savedText[2] } });
  const env = PLATFORM.length ? { DOCKER_DEFAULT_PLATFORM: PLATFORM[1] } : {};

  // -------------------------------------------------------------------------------------------------------
  // The authority and its certificates

  const ca = temporaryFolder();
  const openssl = (...args) => execFileSync("openssl", args, { cwd: ca, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, OPENSSL_CONF: path.join(ca, "openssl.cnf") } });
  const read = (name) => readFileSync(path.join(ca, name), "utf8");
  const newKey = (name) => writeFileSync(path.join(ca, name), generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  writeFileSync(
    path.join(ca, "openssl.cnf"),
    "[req]\ndistinguished_name=name\nprompt=no\n[name]\n[authority]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n[ca]\ndefault_ca=dated\n[dated]\ndatabase=index.txt\nnew_certs_dir=.\nserial=serial\ndefault_md=sha256\npolicy=any\nunique_subject=no\n[any]\ncommonName=supplied\n",
  );
  newKey("ca.key");
  openssl("req", "-x509", "-new", "-config", "openssl.cnf", "-extensions", "authority", "-key", "ca.key", "-out", "ca.crt", "-days", "7", "-subj", `/CN=Site Studio test ${RUN}`);
  const authority = read("ca.crt");
  let serials = 0x1000 + randomInt(1000);
  /** `{ certificate, key, serial }` for `host`; `dates` as `[from, to]` in openssl's form. */
  function issue(host, dates) {
    const name = `leaf-${(serials += 1)}`;
    newKey(`${name}.key`);
    writeFileSync(path.join(ca, `${name}.ext`), `subjectAltName=DNS:${host}\nextendedKeyUsage=serverAuth\n`);
    openssl("req", "-new", "-config", "openssl.cnf", "-key", `${name}.key`, "-out", `${name}.csr`, "-subj", "/CN=server");
    if (dates) {
      writeFileSync(path.join(ca, "index.txt"), "");
      writeFileSync(path.join(ca, "serial"), `${serials.toString(16)}\n`);
      openssl("ca", "-batch", "-notext", "-config", "openssl.cnf", "-cert", "ca.crt", "-keyfile", "ca.key", "-startdate", dates[0], "-enddate", dates[1], "-extfile", `${name}.ext`, "-in", `${name}.csr`, "-out", `${name}.crt`);
    } else {
      openssl("x509", "-req", "-in", `${name}.csr`, "-CA", "ca.crt", "-CAkey", "ca.key", "-set_serial", String(serials), "-days", "5", "-extfile", `${name}.ext`, "-out", `${name}.crt`);
    }
    const certificate = read(`${name}.crt`);
    return { certificate, key: read(`${name}.key`), serial: new X509Certificate(certificate).serialNumber };
  }

  // -------------------------------------------------------------------------------------------------------
  // Helpers

  /** A script run as root in a container of its own, with `folder` (or a volume) at /c. */
  const asRoot = (folder, script, input) =>
    docker(["run", "--rm", "--interactive", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${folder}:/c`, "--entrypoint", "node", APP, "-e", `const fs = require("fs"); const input = JSON.parse(fs.readFileSync(0, "utf8") || "null"); ${script}`], { input: JSON.stringify(input ?? null) }).stdout;

  /** Writes a pair as an operator would: the key for user 65532 alone, by a rename or over the files there. */
  function place(folder, { certificate, key }, how = "rename") {
    asRoot(
      folder,
      `for (const [name, text, mode, owner] of [["certificate.pem", input.certificate, 0o644, 0], ["private-key.pem", input.key, 0o400, 65532]]) {
         if (text === null) continue;
         const target = "/c/" + name, draft = target + ".next";
         if (input.how === "over") { fs.writeFileSync(target, text); continue; }
         fs.writeFileSync(draft, text); fs.chownSync(draft, owner, owner); fs.chmodSync(draft, mode); fs.renameSync(draft, target);
       }`,
      { certificate: certificate ?? null, key: key ?? null, how },
    );
  }

  const freePort = () =>
    new Promise((resolve, reject) => {
      const server = createServer();
      server.once("error", reject);
      server.listen(0, "0.0.0.0", () => {
        const { port } = server.address();
        server.close(() => resolve(port));
      });
    });

  const projects = new Set();
  /** An installation in a folder of its own, always named selfhost, as two copies of the delivered files. */
  async function installation(host, address) {
    const folder = path.join(temporaryFolder(), "selfhost");
    mkdirSync(path.join(folder, "certificates"), { recursive: true });
    mkdirSync(path.join(folder, "authorities"));
    chmodSync(folder, 0o755);
    chmodSync(path.join(folder, "certificates"), 0o755);
    for (const name of ["docker-compose.yml", "docker-compose.ipv6.yml"]) copyFileSync(path.join(selfhost, name), path.join(folder, name));
    const httpPort = await freePort();
    const httpsPort = await freePort();
    const override = path.join(path.dirname(folder), "run.yml");
    writeFileSync(override, `services:\n  app:\n    image: ${APP}\n    pull_policy: never\n    build: !reset null\n  web:\n    image: ${WEB}\n    pull_policy: never\n    build: !reset null\n`);
    const pair = issue(host);
    place(path.join(folder, "certificates"), pair);
    const made = { host, address, folder, override, httpPort, httpsPort, authority: `${host}:${httpsPort}`, pair, files: ["docker-compose.yml"] };
    made.settings = { SITE_HOST: host.replace(/^./, (letter) => letter.toUpperCase()), CERTIFICATES: "files", DEPLOYMENT_KEY: randomBytes(32).toString("base64url"), HTTP_PORT: String(httpPort), HTTPS_PORT: String(httpsPort), LISTEN_ADDRESS: address };
    secrets.add(made.settings.DEPLOYMENT_KEY);
    writeFileSync(path.join(folder, ".env"), Object.entries(made.settings).map(([name, value]) => `${name}=${value}\n`).join(""), { mode: 0o600 });
    // What Compose calls the project: the host name without its dots.
    made.project = `site-survey-${host.replace(/\./g, "")}`;
    projects.add(made);
    return made;
  }

  /** `docker compose` in the installation's folder, with no setting of this process's own. */
  function compose(at, args, options = {}) {
    const files = [...at.files.map((name) => path.join(at.folder, name)), at.override].flatMap((file) => ["--file", file]);
    return docker(["compose", "--project-directory", at.folder, ...files, ...args], { env, ...options });
  }
  const containerOf = (at, service) => `${at.project}-${service}-1`;
  const inspect = (name) => JSON.parse(docker(["inspect", name]).stdout)[0];
  const logs = (name) => docker(["logs", name]).output;

  async function until(what, reached, seconds = 60, say = () => "") {
    const deadline = Date.now() + seconds * 1000 * PATIENCE;
    for (;;) {
      const value = await reached();
      if (value) return value;
      if (Date.now() > deadline) kit.fail(`${what} did not happen within ${seconds * PATIENCE} s. ${hidden(say())}`);
      await sleep(250);
    }
  }
  const healthy = (name) => until(`${name} healthy`, () => inspect(name).State.Health?.Status === "healthy", 90, () => logs(name).slice(-2000));

  const requestAt = (at, extra) => send({ http, https, Buffer }, { address: at.address, port: extra.secure === false ? at.httpPort : at.httpsPort, host: extra.secure === false ? `${at.host}:${at.httpPort}` : at.authority, ca: authority, ...extra });

  /** A browser's request to the API of `at`, with its own origin. */
  function apiOptions(at, requestPath, { body, cookie, headers = {} } = {}) {
    return {
      path: requestPath,
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json", origin: `https://${at.authority}`, "x-site-survey-design": "1" }), ...(cookie ? { cookie } : {}), ...headers },
    };
  }
  /** `lines` written as they are, and everything that comes back. For what no client of Node will send. */
  const rawRequest = (at, lines, { secure = true, body = "" } = {}) =>
    new Promise((resolve) => {
      const to = { host: at.address, port: secure ? at.httpsPort : at.httpPort };
      const write = () => socket.write(`${lines.join("\r\n")}\r\n\r\n${body}`);
      const socket = secure ? tls.connect({ ...to, servername: at.host, ca: authority }, write) : netConnect(to, write);
      let text = "";
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => (text += chunk));
      socket.setTimeout(20000, () => socket.destroy());
      socket.once("error", () => resolve(text));
      socket.once("close", () => resolve(text));
    });
  async function api(at, requestPath, options) {
    const reply = await requestAt(at, apiOptions(at, requestPath, options));
    let json = null;
    try {
      json = JSON.parse(reply.body);
    } catch {
      // Not JSON.
    }
    return { ...reply, json, cookie: (reply.headers?.["set-cookie"] ?? []).map((line) => line.split(";")[0]).join("; ") };
  }
  const refusal = (reply) => `${reply.status} ${reply.json?.error?.code ?? reply.error ?? ""}`.trim();
  /** "400 invalid_input" for the application's own refusal; anything else says what it lacks. */
  const ownRefusal = (reply) => {
    if (reply.headers?.["content-type"] !== "application/json; charset=utf-8") return `${reply.status} ${reply.error ?? "not the application's JSON"}`;
    try {
      return `${reply.status} ${JSON.parse(reply.body).error.code}`;
    } catch {
      return `${reply.status} no refusal body`;
    }
  };
  /**
   * How `tries` requests with a large body were answered. A client still sending when the web server has answered and
   * closes may see the close and not the answer: that is no answer of anyone's, so it is left out, for less than half.
   */
  async function answersTo(tries, request) {
    const answers = {};
    let cut = 0;
    for (let at = 0; at < tries; at += 1) {
      const reply = await request();
      if (reply.status === 0 && (reply.error === "ECONNRESET" || reply.error === "EPIPE")) cut += 1;
      else answers[ownRefusal(reply)] = (answers[ownRefusal(reply)] ?? 0) + 1;
    }
    check(cut < tries / 2, `${cut} of ${tries} requests with a large body got no answer.`);
    return Object.keys(answers).join(", ");
  }
  const codeOf = async (at) => {
    await healthy(containerOf(at, "app"));
    return [...logs(containerOf(at, "app")).matchAll(CODE_LINE)].at(-1)?.[1];
  };
  const signIn = async (at, extra) => {
    const reply = await api(at, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password }, ...extra });
    check(reply.status === 200, `Signing in at ${at.host} answered ${refusal(reply)}.`);
    check((reply.headers["set-cookie"] ?? []).some((line) => /; *Secure/i.test(line) && /; *HttpOnly/i.test(line)), "The session cookie is not Secure and HttpOnly.");
    return reply.cookie;
  };
  /** The address the account's session list shows for the session of `cookie`. */
  const shownAddress = async (at, cookie) => {
    const reply = await api(at, "/api/v1/account", { cookie });
    check(reply.status === 200, `The account read answered ${refusal(reply)}.`);
    return reply.json.sessions.find((session) => session.current)?.address ?? reply.json.sessions[0]?.address ?? null;
  };
  const FORGED = { "x-forwarded-for": "203.0.113.66", "x-forwarded-proto": "http", "x-forwarded-host": "evil.example", forwarded: "for=203.0.113.67;proto=http;host=evil.example", "cf-connecting-ip": "203.0.113.68", connection: "close, X-Forwarded-For, X-Forwarded-Proto" };

  /** The certificate's serial that `at` shows, or null. It is trusted by the run's authority, or null. */
  const serialOf = (at) =>
    new Promise((resolve) => {
      const socket = tls.connect({ host: at.address, port: at.httpsPort, servername: at.host, ca: authority });
      socket.setTimeout(5000, () => socket.destroy());
      socket.once("secureConnect", () => {
        resolve(socket.getPeerX509Certificate().serialNumber);
        socket.destroy();
      });
      socket.once("error", () => resolve(null));
      socket.once("close", () => resolve(null));
    });

  // -------------------------------------------------------------------------------------------------------
  // A client from outside, where this machine can make one

  const isRoot = process.getuid() === 0;
  const root_ = (command, args) => spawnSync(isRoot ? command : "sudo", isRoot ? args : ["-n", command, ...args], { encoding: "utf8" });
  const octet = 1 + randomInt(250);
  const inside4 = { host: `198.18.${octet}.1`, client: `198.18.${octet}.2`, second: `198.18.${octet}.3` };
  const inside6 = { host: `fd5d:2021:${octet}::1`, client: `fd5d:2021:${octet}::2` };
  const link = `ssd${octet}${process.pid % 10000}`;
  let outside = null;
  let linked = false;

  /** Run `send` in the client container. */
  function fromContainer(name, options) {
    const script = `const send = ${send.toString()}; const input = JSON.parse(require("fs").readFileSync(0, "utf8")); send({ http: require("http"), https: require("https"), Buffer }, input).then((reply) => process.stdout.write(JSON.stringify(reply)));`;
    return JSON.parse(docker(["exec", "--interactive", name, "node", "-e", script], { input: JSON.stringify(options) }).stdout);
  }

  function makeOutsideClient() {
    const name = `${RUN}-outside`;
    containers.add(name);
    docker(["run", "--detach", "--name", name, ...PLATFORM, "--network", "none", "--entrypoint", "node", APP, "-e", "setInterval(() => {}, 1000)"]);
    const pid = String(inspect(name).State.Pid);
    const steps = [
      ["ip", ["link", "add", `${link}h`, "type", "veth", "peer", "name", `${link}c`]],
      ["ip", ["link", "set", `${link}c`, "netns", pid]],
      ["ip", ["addr", "add", `${inside4.host}/29`, "dev", `${link}h`]],
      ["ip", ["link", "set", `${link}h`, "up"]],
      ["nsenter", ["-t", pid, "-n", "ip", "addr", "add", `${inside4.client}/29`, "dev", `${link}c`]],
      ["nsenter", ["-t", pid, "-n", "ip", "addr", "add", `${inside4.second}/29`, "dev", `${link}c`]],
      ["nsenter", ["-t", pid, "-n", "ip", "link", "set", `${link}c`, "up"]],
    ];
    for (const [command, args] of steps) {
      const result = root_(command, args);
      if (result.status !== 0) {
        check(!process.env.CI, `No client from outside could be made: ${command} ${args.join(" ")}: ${result.stderr ?? result.error?.code}`);
        console.log(`NOT RUN: a client from outside (${command} ${args[0]} failed here).`);
        return null;
      }
      linked = true;
    }
    return name;
  }

  try {
    // -----------------------------------------------------------------------------------------------------
    // The images, built as an operator builds them: by the Compose file, with its own build context.

    images.add(APP);
    images.add(WEB);
    const builder = path.join(temporaryFolder(), "build.yml");
    const bundle = BUNDLE_FOLDER ? `      additional_contexts:\n        bundle: ${BUNDLE_FOLDER}\n` : "";
    writeFileSync(builder, `services:\n  app:\n    image: ${APP}\n${bundle ? `    build:\n${bundle}` : ""}  web:\n    image: ${WEB}\n`);
    docker(["compose", "--project-directory", selfhost, "--file", path.join(selfhost, "docker-compose.yml"), "--file", builder, "build"], { env: { SITE_HOST: HOST_A, DOCKER_BUILDKIT: "1", ...env } });
    const [web] = JSON.parse(docker(["image", "inspect", WEB]).stdout);
    check(web.Config.User === "65532:65532" && !web.Config.ExposedPorts, `The web server's image runs as "${web.Config.User}" or names a port.`);
    const held = docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--entrypoint", "find", WEB, "/app", "-type", "f"]).stdout.trim().split("\n");
    const listed = /^\/app\/(deploy\/selfhost\/(Caddyfile|start-web\.mjs|health-web\.mjs|web\/[a-z-]+\.mjs|start\/host\.mjs)|licenses\/(LICENSE|THIRD_PARTY_NOTICES\.md|caddy\.txt))$/;
    check(held.every((file) => listed.test(file)), `The web server's /app holds files that are not on the list: ${held.filter((file) => !listed.test(file)).join(", ")}`);
    passed("the Compose file builds both images, and the web server's holds the listed files alone");

    // The list the official image ships. Caddy is also built with a list of its own (x509roots/fallback), which this
    // one takes the place of; a test authority's root shows neither.
    const roots = docker(["run", "--rm", ...PLATFORM, "--network", "none", "--entrypoint", "cat", WEB, "/etc/ssl/certs/ca-certificates.crt"], { mayFail: true });
    check(roots.status === 0 && roots.stdout.split("-----BEGIN CERTIFICATE-----").length > 100, "The web server's image lacks the usual certificate authorities.");
    passed("the web server's image holds the usual certificate authorities");

    // The licences (E21-REQ-57): every module that the program names itself, Node's, and each Debian package's.
    const inImage = (image, command, ...args) => docker(["run", "--rm", ...PLATFORM, "--network", "none", "--entrypoint", command, image, ...args]).stdout;
    const texts = inImage(WEB, "cat", "/app/licenses/caddy.txt");
    const info = inImage(WEB, "/usr/bin/caddy", "build-info").split("\n").map((line) => line.split("\t"));
    const modules = info.filter(([kind]) => kind === "dep" || kind === "=>").map(([, module, version]) => `\n${module} ${version}\n`);
    const lacking = [`\nGo standard library ${info.find(([kind]) => kind === "go")?.[1]}\n`, ...modules].filter((title) => !texts.includes(title) && !info.some(([kind], at) => kind === "=>" && title === `\n${info[at - 1][1]} ${info[at - 1][2]}\n`));
    check(modules.length > 100 && lacking.length === 0, `licenses/caddy.txt lacks ${lacking.length} of the program's modules, such as ${lacking.slice(0, 3).join(", ").trim()}. Run scripts/make-image-licenses.mjs.`);
    const version = JSON.parse(readFileSync(path.join(site, "package-lock.json"), "utf8")).packages["node_modules/workerd"].version;
    check(inImage(APP, "cat", "/app/licenses/workerd.txt").startsWith(`workerd ${version},`), "licenses/workerd.txt is of another version of the runtime.");
    for (const image of [APP, WEB]) {
      const missing = inImage(image, "node", "-e", `const fs = require("fs"); const need = ["/app/licenses/LICENSE", "/app/licenses/THIRD_PARTY_NOTICES.md", "/usr/local/LICENSE", "/usr/share/common-licenses/MPL-2.0",
        ...fs.readFileSync("/var/lib/dpkg/status", "utf8").match(/^Package: .+$/gm).map((line) => "/usr/share/doc/" + line.slice(9) + "/copyright")];
        process.stdout.write(need.filter((file) => !fs.existsSync(file)).join(" "));`);
      check(missing === "", `An image lacks ${missing}.`);
    }
    passed("both images hold their licences: ours, Node's, the base's packages', and those of the runtime or of Caddy and its modules");

    // Compose ends with its own sentence without a host name.
    const nameless = docker(["compose", "--project-directory", temporaryFolder(), "--file", path.join(selfhost, "docker-compose.yml"), "config"], { mayFail: true, env: { SITE_HOST: "" } });
    check(nameless.status !== 0 && nameless.output.includes("SITE_HOST is not set. Set it in the file .env beside docker-compose.yml"), "Compose without SITE_HOST did not end with our sentence.");
    passed("without SITE_HOST, Compose ends with the sentence that says what to set");

    // -----------------------------------------------------------------------------------------------------
    // What does not fit is refused, and nothing is served.

    const certificates = `${RUN}-certificates`;
    volumes.add(certificates);
    docker(["volume", "create", certificates]);
    const good = issue(HOST_A);
    const another = issue(HOST_B);
    const rights = ["--init", "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--tmpfs", "/tmp"];
    let webCount = 0;
    const startWeb = (settings) => {
      const name = `${RUN}-web-${(webCount += 1)}`;
      containers.add(name);
      const names = Object.keys(settings).flatMap((variable) => ["--env", variable]);
      docker(["run", "--detach", "--name", name, ...PLATFORM, ...rights, "--volume", `${certificates}:/certificates:ro`, ...names, WEB], { env: settings });
      return name;
    };
    const settings = { SITE_HOST: HOST_A, CERTIFICATES: "files" };
    const lay = (script) => asRoot(certificates, `for (const f of fs.readdirSync("/c")) fs.rmSync("/c/" + f, { recursive: true, force: true }); ${script}`, { good, another });
    const pairOf = (certificate, key) => `fs.writeFileSync("/c/certificate.pem", ${certificate}); fs.writeFileSync("/c/private-key.pem", ${key}, { mode: 0o400 }); fs.chownSync("/c/private-key.pem", 65532, 65532);`;
    async function refused(what, line, extra = settings) {
      const name = startWeb(extra);
      await until(`${what}: the web server's end`, () => inspect(name).State.Status === "exited", 30, () => logs(name));
      const output = logs(name);
      check(inspect(name).State.ExitCode === 1, `${what}: the exit code is ${inspect(name).State.ExitCode}, not 1.`);
      check(line.test(output), `${what}: the output lacks ${line}:\n${hidden(output)}`);
      check(!output.includes("serving") && !output.includes('"logger"'), `${what}: the web server's program was started.`);
      check(!output.includes("PRIVATE KEY-----") && !output.includes(good.key.split("\n")[1]) && !output.includes(another.key.split("\n")[1]), `${what}: the output holds a key.`);
      docker(["rm", "--force", name]);
      containers.delete(name);
    }
    lay("");
    await refused("no files", /serves nothing\. certificates\/certificate\.pem is missing\./);
    lay(`fs.writeFileSync("/c/certificate.pem", input.good.certificate);`);
    await refused("no key", /certificates\/private-key\.pem is missing\./);
    lay(`${pairOf("input.good.certificate", "input.good.key")} fs.chownSync("/c/private-key.pem", 0, 0);`);
    await refused("a key of another user", /private-key\.pem cannot be read by user 65532.*sudo chown 65532 certificates\/private-key\.pem && sudo chmod 400 certificates\/private-key\.pem/);
    lay(`${pairOf("input.good.certificate", "input.good.key")} fs.chmodSync("/c/certificate.pem", 0);`);
    await refused("an unreadable certificate", /certificate\.pem cannot be read by user 65532/);
    lay(pairOf('"not a certificate"', "input.good.key"));
    await refused("no certificate", /certificate\.pem holds no certificate/);
    lay(pairOf("input.good.certificate", "input.another.key"));
    await refused("another key", /private-key\.pem is not the key of the certificate/);
    lay(pairOf("input.another.certificate", "input.another.key"));
    await refused("another name", new RegExp(`certificate\\.pem is not for ${HOST_A.replace(/\./g, "\\.")}`));
    lay(pairOf("input.good.certificate", "input.good.key"));
    // Each of these names ends in .test, which no public authority certifies: nothing is asked.
    await refused("automatic", /SITE_HOST: no public certificate authority can certify .*CERTIFICATES=files.*ACME_DIRECTORY/, { SITE_HOST: HOST_A, CERTIFICATES: "automatic" });
    await refused("no way chosen", /SITE_HOST: no public certificate authority can certify /, { SITE_HOST: HOST_A });
    await refused("a URL as host name", /SITE_HOST: give the name alone/, { SITE_HOST: `https://${HOST_A}`, CERTIFICATES: "files" });
    passed("each file that is missing, unreadable or does not fit ends the web server with the file and the fault");

    for (const [what, dates, line] of [
      ["an expired certificate", ["20200101000000Z", "20200201000000Z"], /certificate\.pem expired at 2020-02-01/],
      ["a certificate not yet valid", ["20900101000000Z", "20900201000000Z"], /certificate\.pem is not valid before 2090-01-01/],
    ]) {
      const dated = issue(HOST_A, dates);
      lay(pairOf(JSON.stringify(dated.certificate), JSON.stringify(dated.key)));
      const name = startWeb(settings);
      await healthy(name);
      const shown = docker(["exec", name, "node", "-e", `const s = require("tls").connect({ host: "127.0.0.1", port: 8443, servername: ${JSON.stringify(HOST_A)}, rejectUnauthorized: false }, () => { process.stdout.write(s.getPeerX509Certificate().serialNumber); s.end(); });`]).stdout;
      check(shown === dated.serial && line.test(logs(name)), `${what}: serial ${shown} is served, and the output is:\n${logs(name)}`);
      docker(["rm", "--force", name]);
      containers.delete(name);
    }
    passed("an expired certificate and one not yet valid are served, with a line");

    // -----------------------------------------------------------------------------------------------------
    // Two installations

    const haveOutside = !spawnSync("ip", ["-V"]).error && root_("true", []).status === 0;
    if (!haveOutside) {
      check(!process.env.CI, "No client from outside can be made: `ip` or root is missing.");
      console.log("NOT RUN: a client from outside (needs ip and root or sudo).");
    }
    outside = haveOutside ? makeOutsideClient() : null;
    const a = await installation(HOST_A, outside ? inside4.host : "127.0.0.1");
    const b = await installation(HOST_B, "127.0.0.1");
    for (const at of [a, b]) {
      compose(at, ["up", "--detach", "--no-build"]);
      const running = docker(["ps", "--all", "--format", "{{.Names}}"]).stdout.split("\n");
      check(running.includes(containerOf(at, "app")) && running.includes(containerOf(at, "web")), `The containers of ${at.host} are not named after its host name: the Compose file does not make the project of it.`);
      await healthy(containerOf(at, "app"));
      await healthy(containerOf(at, "web"));
    }
    check(path.basename(a.folder) === path.basename(b.folder), "The two folders do not have one name.");
    const names = docker(["ps", "--format", "{{.Names}}"]).stdout;
    check([a, b].every((at) => names.includes(containerOf(at, "app")) && names.includes(containerOf(at, "web"))), `Both installations do not run: ${names}`);

    // Ports, listeners and rights.
    for (const at of [a, b]) {
      const [app, webServer] = ["app", "web"].map((service) => inspect(containerOf(at, service)));
      const published = (container) => Object.entries(container.NetworkSettings.Ports ?? {}).flatMap(([port, to]) => (to ?? []).map((one) => `${one.HostIp} ${one.HostPort} ${port}`)).sort();
      check(published(app).length === 0, `The application publishes ${published(app).join(", ")}.`);
      check(JSON.stringify(published(webServer)) === JSON.stringify([`${at.address} ${at.httpPort} 8080/tcp`, `${at.address} ${at.httpsPort} 8443/tcp`].sort()), `The web server publishes ${published(webServer).join(", ")}.`);
      // The listening TCP ports and the UDP ports of each container, from the kernel's own lists.
      const listening = (name) =>
        docker(["exec", containerOf(at, name), "node", "-e", `const fs = require("fs"); const out = [];
          for (const list of ["tcp", "tcp6", "udp", "udp6"]) { let lines; try { lines = fs.readFileSync("/proc/net/" + list, "utf8").trim().split("\\n").slice(1); } catch { continue; }
            for (const line of lines) { const [, local, , state] = line.trim().split(/\\s+/); if (local.startsWith("0B00007F:")) continue; if (list.startsWith("udp") || state === "0A") out.push(list.slice(0, 3) + " " + (/^(0100007F|00000000000000000000000001000000):/.test(local) ? "loopback " : "") + parseInt(local.split(":")[1], 16)); } }
          process.stdout.write(out.filter((one) => !one.startsWith("udp loopback")).sort().join(", "));`]).stdout;
      // Docker's own name server, on 127.0.0.11 in every container of a network, is left out above.
      check(listening("app") === "", `The application listens on a network: ${listening("app")}.`);
      check(listening("web") === "tcp 8080, tcp 8443, tcp loopback 8081, tcp loopback 8082", `The web server listens on: ${listening("web")}.`);
      for (const container of [app, webServer]) {
        const { HostConfig: host, Config: config } = container;
        check(host.ReadonlyRootfs && host.Init && String(host.CapDrop) === "ALL" && !host.CapAdd && String(host.SecurityOpt).includes("no-new-privileges") && !host.Privileged, `${container.Name} has more rights than it needs.`);
        check(config.User === "65532:65532" && config.StopTimeout === 60 && host.RestartPolicy.Name === "unless-stopped" && host.LogConfig.Config["max-size"] === "10m" && host.LogConfig.Config["max-file"] === "5", `${container.Name} lacks a setting of the Compose file.`);
      }
      check(Object.keys(app.NetworkSettings.Networks).every((network) => !(network in webServer.NetworkSettings.Networks)), "The application and the web server share a network.");
      check(!webServer.Config.Env.some((line) => line.startsWith("DEPLOYMENT_KEY")), "The web server is given the deployment key.");
    }
    passed("two installations from folders of one name run: two published ports each, no port of the application, no administration");

    // -----------------------------------------------------------------------------------------------------
    // HTTPS, set-up, sign-in

    const hsts = (reply, what) => check(reply.headers?.["strict-transport-security"] === HSTS, `${what} has no Strict-Transport-Security, or another one: ${reply.status} ${reply.error ?? ""}`);
    const code = await codeOf(a);
    check(code && logs(containerOf(a, "app")).includes(`Open https://${a.authority} and enter`), "No code, or its lines do not name the address with its port.");
    const page = await requestAt(a, { path: "/" });
    check(page.status === 200 && page.body.includes("<div id="), `The page answered ${page.status}.`);
    hsts(page, "The page");
    const asset = await requestAt(a, { path: /(?:src|href)="(\/assets\/[^"]+)"/.exec(page.body)[1] });
    check(asset.status === 200, `A file of the app answered ${asset.status}.`);
    hsts(asset, "A file");
    check((await api(a, "/api/v1/setup/state")).json?.state === "open", "Set-up is not open behind the printed code.");
    const setUpBody = { code, ...ADMIN };
    const wrongOrigin = await api(a, "/api/v1/setup", { body: setUpBody, headers: { origin: `https://${a.host}` } });
    check(refusal(wrongOrigin) === "403 origin_refused", `Set-up from the address without its port answered ${refusal(wrongOrigin)}.`);
    hsts(wrongOrigin, "A refusal");

    // The set-up code, a token, a cookie and more are sent everywhere; the log is read further down.
    const marks = [];
    const probes = [];
    async function probe(when) {
      for (const secure of [true, false]) {
        const label = `probe-${when}-${secure ? "https" : "http"}`;
        const mark = `${label}-${randomBytes(9).toString("hex")}`;
        marks.push(mark);
        probes.push(label);
        const headers = { cookie: `s=${mark}`, authorization: `Bearer ${mark}`, referer: `https://${a.authority}/?t=${mark}`, "x-other": mark };
        for (const requestPath of [`/${label}?token=${mark}&code=${code}`, `/api/v1/${label}?token=${mark}&code=${code}`]) {
          await requestAt(a, { secure, path: requestPath, headers });
          await requestAt(a, { secure, path: requestPath, method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ code, mark }) });
        }
        await requestAt(a, { secure, path: `/other-${label}?token=${mark}`, headers: { ...headers, host: "other.example" } });
        const authorityHere = secure ? a.authority : `${a.host}:${a.httpPort}`;
        for (const target of [`${secure ? "https" : "http"}://someone:${mark}@${authorityHere}/user-${label}`, `/hash-${label}#${mark}`]) {
          await rawRequest(a, [`GET ${target} HTTP/1.1`, `Host: ${authorityHere}`, "Connection: close"], { secure });
        }
      }
    }
    await probe("running");

    const made = await api(a, "/api/v1/setup", { body: setUpBody });
    check(made.status === 200, `Set-up with the printed code, from the https address with its port, answered ${refusal(made)}.`);
    check((await api(a, "/api/v1/setup/state")).json?.state === "closed", "Set-up is still open.");
    const cookie = await signIn(a);
    const settingsRead = await api(a, "/api/v1/settings", { cookie });
    check(settingsRead.json?.installation?.publicAddress === `https://${a.authority}`, `The recorded public address is ${settingsRead.json?.installation?.publicAddress}, not https://${a.authority}.`);
    const account = await api(a, "/api/v1/account", { cookie });
    const project = await api(a, "/api/v1/projects", { cookie, body: { accountId: account.json.accountId, name: `Only in A ${RUN}`, scopeName: "First" } });
    check(project.status === 200 || project.status === 201, `Creating a project answered ${refusal(project)}.`);
    const second = await signIn(a);
    check((await api(a, "/api/v1/session/sign-out", { cookie: second, body: {} })).status === 200, "Signing out failed.");
    check((await api(a, "/api/v1/account", { cookie: second })).status === 401, "A signed-out cookie still works.");
    passed("over HTTPS with the test authority: the page, set-up with the https address and its port, sign-in, a project, sign-out");

    // A body over the application's limit: its own refusal, and never the web server's "not available". The
    // fault this finds came in some tries only, so there are many, of two sizes.
    for (const [size, tries] of [[1024 * 1024 + 10, 60], [20 * 1024 * 1024, 20]]) {
      const large = "a".repeat(size);
      const answered = await answersTo(tries, () => requestAt(a, { ...apiOptions(a, "/api/v1/session/sign-in", { body: {} }), body: large }));
      check(answered === "400 invalid_input", `Bodies of ${size} bytes were answered ${answered}, not the application's refusal each time.`);
    }
    passed("a body over the application's limit gets the application's refusal through the web server");

    // And a small body that it refuses without reading: without being asked first, the web server lost some of
    // these refusals too.
    for (const size of [2, 9999, 200 * 1024]) {
      const answered = await answersTo(60, () => requestAt(a, { ...apiOptions(a, "/api/v1/session/sign-in", { body: {}, headers: { origin: "https://other.example" } }), body: "a".repeat(size) }));
      check(answered === "403 origin_refused", `Bodies of ${size} bytes from another origin were answered ${answered}.`);
    }
    passed("a body that the application does not read gets its refusal each time");

    // -----------------------------------------------------------------------------------------------------
    // Another name

    for (const [what, options] of [
      ["another name in the greeting", { servername: "other.example", ca: undefined }],
      ["another name in Host", { headers: { host: "other.example" } }],
      ["another name in both", { servername: "other.example", headers: { host: "other.example" } }],
      ["the bare address", { headers: { host: a.address }, servername: "" }],
      ["a trailing dot", { headers: { host: `${a.host}.` } }],
    ]) {
      // The certificate is for this installation's name, so trust is not asked where another name is greeted.
      const insecure = options.servername === "other.example" || options.servername === "";
      const reply = insecure
        ? await new Promise((resolve) => {
            const sent = https.request({ host: a.address, port: a.httpsPort, path: "/api/v1/setup/state", agent: false, rejectUnauthorized: false, servername: options.servername, headers: { host: options.headers?.host ?? a.authority } }, (response) => {
              let text = "";
              response.on("data", (chunk) => (text += chunk));
              response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: text }));
            });
            sent.on("error", (error) => resolve({ status: 0, error: error.code }));
            sent.end();
          })
        : await requestAt(a, { path: "/api/v1/setup/state", ...options });
      check(reply.status === 421 && reply.body === "" && !reply.headers.location, `${what} answered ${reply.status} ${reply.error ?? ""} with ${reply.body?.length} bytes.`);
    }
    for (const requestPath of ["/", "/api/v1/status"]) {
      const reply = await requestAt(a, { secure: false, path: requestPath, headers: { host: "other.example" } });
      check(reply.status === 421 && reply.body === "" && !reply.headers.location, `Another name over plain HTTP answered ${reply.status}.`);
    }
    const otherPort = await requestAt(a, apiOptions(a, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password }, headers: { host: `${a.host}:1` } }));
    check(otherPort.status === 200, `Host with another port did not reach the application with the installation's own address: ${otherPort.status}.`);
    passed("another name, in the greeting, in Host, in both or as a bare address, is answered 421 with no body");

    // -----------------------------------------------------------------------------------------------------
    // Plain HTTP

    for (const [method, requestPath] of [["GET", "/"], ["GET", "/projects/x?a=1&b=%20"], ["POST", "/somewhere?q=1"], ["GET", "/apix"], ["GET", "/mcpx"]]) {
      const reply = await requestAt(a, { secure: false, method, path: requestPath });
      check(reply.status === 308 && reply.headers.location === `https://${a.authority}${requestPath}` && reply.headers["cache-control"] === "no-store", `${method} ${requestPath} over HTTP answered ${reply.status} ${reply.headers?.location}.`);
    }
    for (const requestPath of ["/api", "/api/", "/api/v1/status", "/api/v1/setup?x=1", "/mcp", "/mcp/x", "/.well-known", "/.well-known/security.txt", "//api/v1/status", "/x/../api/v1/status", "/%61pi/v1/status"]) {
      for (const method of ["GET", "POST"]) {
        const reply = await requestAt(a, { secure: false, method, path: requestPath });
        check(reply.status === Number(refusalText[1]) && reply.body === HTTPS_REQUIRED && !reply.headers.location && reply.headers["content-type"] === "application/json; charset=utf-8", `${method} ${requestPath} over HTTP answered ${reply.status}: ${reply.body}`);
      }
    }
    passed("over plain HTTP a page goes to the same address with the port, and a server address is refused with https_required");

    // An address that is no path would end up as the host of the redirect's address.
    for (const target of ["x:@evil.example/", "x:@evil.example/api/v1/setup/state"]) {
      const text = await rawRequest(a, [`GET ${target} HTTP/1.1`, `Host: ${a.host}`, "Connection: close"], { secure: false });
      check(text.startsWith("HTTP/1.1 400 ") && !/\r\nlocation:/i.test(text), `GET ${target} over HTTP answered ${JSON.stringify(text.slice(0, 200))}.`);
    }
    for (const secure of [true, false]) {
      const authorityHere = secure ? a.authority : `${a.host}:${a.httpPort}`;
      const text = await rawRequest(a, [`CONNECT ${authorityHere} HTTP/1.1`, `Host: ${authorityHere}`, "Connection: close"], { secure });
      check(text.startsWith("HTTP/1.1 405 "), `CONNECT over ${secure ? "HTTPS" : "HTTP"} answered ${JSON.stringify(text.split("\r\n")[0])}.`);
    }
    passed("an address that is no path is redirected nowhere, and CONNECT is refused");

    // -----------------------------------------------------------------------------------------------------
    // The client's address

    const forgedCookie = await signIn(a, { headers: FORGED });
    const fromHost = await shownAddress(a, forgedCookie);
    check(fromHost && !fromHost.startsWith("203.0.113."), `From the host with made-up headers, the session shows ${fromHost}.`);
    // Another container of the web server's network, straight to the web server.
    const neighbour = `${RUN}-neighbour`;
    containers.add(neighbour);
    docker(["run", "--detach", "--name", neighbour, ...PLATFORM, "--network", `${a.project}_web`, "--entrypoint", "node", APP, "-e", "setInterval(() => {}, 1000)"]);
    const neighbourAddress = inspect(neighbour).NetworkSettings.Networks[`${a.project}_web`].IPAddress;
    const nearby = fromContainer(neighbour, { address: "web", port: 8443, host: a.authority, ca: authority, ...apiOptions(a, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password }, headers: FORGED }) });
    check(nearby.status === 200, `Signing in from a neighbouring container answered ${nearby.status} ${nearby.error ?? ""}.`);
    const fromNeighbour = await shownAddress(a, nearby.headers["set-cookie"].map((line) => line.split(";")[0]).join("; "));
    check(fromNeighbour === neighbourAddress, `A neighbouring container at ${neighbourAddress} is shown as ${fromNeighbour}.`);
    docker(["rm", "--force", neighbour]);
    containers.delete(neighbour);
    passed("made-up forwarded headers change nothing, from the host and from another container");

    if (outside) {
      const from = (local, options) => fromContainer(outside, { address: inside4.host, port: a.httpsPort, host: a.authority, ca: authority, local, ...options });
      const reply = from(inside4.client, apiOptions(a, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password }, headers: FORGED }));
      check(reply.status === 200, `Signing in from outside answered ${reply.status} ${reply.error ?? ""}.`);
      const shown = await shownAddress(a, reply.headers["set-cookie"].map((line) => line.split(";")[0]).join("; "));
      check(shown === inside4.client, `A client from outside at ${inside4.client} is shown as ${shown}.`);
      // Failed sign-ins of one address, each for another email, until it has to wait: the other goes on.
      const fail = (local, at) => from(local, apiOptions(a, "/api/v1/session/sign-in", { body: { email: `nobody-${at}-${tag}@example.test`, password: "not-the-password-1" }, headers: { "x-forwarded-for": `203.0.113.${at + 1}` } }));
      let waited = null;
      for (let at = 0; at < 30 && !waited; at += 1) if (JSON.parse(fail(inside4.client, at).body).error.code === "signin_wait") waited = at;
      check(waited !== null, "One address failed 30 sign-ins without having to wait, so it is not counted.");
      const other = JSON.parse(fail(inside4.second, 99).body).error.code;
      check(other === "signin_failed", `The wait of one address holds another: ${other}.`);
      passed(`a client from outside is shown at its own address, and ${inside4.client}'s wait does not hold ${inside4.second}`);
    }

    // The socket, asked by another user of the machine who has the volume.
    const stranger = docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "1000:1000", "--volume", `${a.project}_socket:/s`, "--entrypoint", "node", APP, "-e", `require("net").connect("/s/app.sock").on("connect", () => { console.log("connected"); process.exit(0); }).on("error", (error) => { console.log(error.code); process.exit(0); });`]).stdout.trim();
    check(stranger === "EACCES", `Another user who reaches for the socket gets "${stranger}".`);
    passed("the application's socket is closed to every other user");

    // -----------------------------------------------------------------------------------------------------
    // Apart

    check((await api(b, "/api/v1/setup/state")).json?.state === "open", "The second installation is not open for set-up.");
    check(refusal(await api(b, "/api/v1/setup", { body: { code, ...ADMIN } })) === "403 setup_code_wrong", "The first installation's code was taken by the second.");
    const adminB = { ...ADMIN, installationName: "Second", email: `second-${tag}@example.test` };
    const madeB = await api(b, "/api/v1/setup", { body: { code: await codeOf(b), ...adminB } });
    check(madeB.status === 200, `Set-up of the second installation answered ${refusal(madeB)}.`);
    const foreign = await api(b, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password } });
    check(refusal(foreign) === "401 signin_failed", `The first's account on the second answered ${refusal(foreign)}.`);
    const asB = await api(b, "/api/v1/account", { cookie });
    check(asB.status === 401, `The first's session cookie on the second answered ${refusal(asB)}.`);
    const signedB = await api(b, "/api/v1/session/sign-in", { body: { email: adminB.email, password: ADMIN.password } });
    const projectsB = await api(b, "/api/v1/projects", { cookie: signedB.cookie });
    check(projectsB.status === 200 && !projectsB.body.includes(`Only in A ${RUN}`), "The second installation lists the first's project.");
    check((await api(a, "/api/v1/projects", { cookie })).body.includes(`Only in A ${RUN}`), "The first installation does not list its project.");
    compose(b, ["down", "--volumes"]);
    projects.delete(b);
    check((await api(a, "/api/v1/projects", { cookie })).body.includes(`Only in A ${RUN}`), "Taking the second down with its volumes lost the first's project.");
    await signIn(a);
    check(docker(["volume", "ls", "--format", "{{.Name}}"]).stdout.includes(`${a.project}_records`), "The first installation's records volume is gone.");
    passed("an account, a session cookie, a code and a project of one installation are nothing to the other");

    // -----------------------------------------------------------------------------------------------------
    // A renewed pair

    const certificatesA = path.join(a.folder, "certificates");
    const output = () => logs(containerOf(a, "web")).split("\n").filter((line) => !line.startsWith("{")).join("\n");
    const lines = (start) => output().split("\n").filter((line) => line.startsWith(start)).length;
    const kept = "The certificate in use stays";
    const next = issue(a.host);
    // Requests go on all the while; none may be lost.
    let asking = true;
    const asked = { count: 0, lost: [] };
    const load = (async () => {
      while (asking) {
        const reply = await api(a, "/api/v1/status");
        asked.count += 1;
        if (reply.status !== 200) asked.lost.push(`${reply.status} ${reply.error ?? ""}`);
        await sleep(100);
      }
    })();
    // Requests must have run through each renewal: two more than there were before it.
    const stillAsked = (before) => until("requests during the renewal", () => asked.count >= before + 2, 60);
    try {
      let count = asked.count;
      place(certificatesA, { certificate: next.certificate });
      await until("a line about one replaced file", () => lines(kept) === 1, 90, output);
      check((await serialOf(a)) === a.pair.serial, "With one file replaced, another certificate is served.");
      check(output().includes("certificates/private-key.pem is not the key of the certificate"), "The line does not say why.");
      let since = Date.now();
      place(certificatesA, { key: next.key });
      await until("the new certificate", async () => (await serialOf(a)) === next.serial, 120, output);
      check(Date.now() - since < 120_000 * PATIENCE, "The new pair took more than two minutes.");
      await stillAsked(count);
      count = asked.count;
      // Written over the files that are there.
      const over = issue(a.host);
      since = Date.now();
      place(certificatesA, over, "over");
      await until("the certificate written over the last", async () => (await serialOf(a)) === over.serial, 120, output);
      await stillAsked(count);
      // A pair that does not fit leaves the old one, with one line.
      place(certificatesA, issue(b.host));
      await until("a line about a pair for another name", () => output().includes(`certificate.pem is not for ${a.host}`), 90, output);
      const before = lines(kept);
      await sleep(65_000);
      check(lines(kept) === before && (await serialOf(a)) === over.serial, `A pair for another name: ${lines(kept)} lines, serial ${await serialOf(a)}.`);
      place(certificatesA, over);
    } finally {
      asking = false;
      await load;
    }
    check(asked.lost.length === 0, `${asked.lost.length} of ${asked.count} requests were lost during the renewals: ${asked.lost.slice(0, 3).join(", ")}`);
    check(!output().includes("PRIVATE KEY-----"), "The web server's output holds a key.");
    passed(`a renewed pair is in use without a restart and no request lost (${asked.count} asked); one that does not fit is not`);

    // The start script stands still, and Caddy goes on: the health check notices by its greeting.
    const health = () => docker(["exec", containerOf(a, "web"), "node", "/app/deploy/selfhost/health-web.mjs"], { mayFail: true }).status;
    const signal = (name) => docker(["exec", containerOf(a, "web"), "node", "-e", `const fs = require("fs"); const pid = fs.readdirSync("/proc").filter((one) => /^[0-9]+$/.test(one)).find((one) => { try { const line = fs.readFileSync("/proc/" + one + "/cmdline", "utf8").split("\\0"); return line[1]?.endsWith("start-web.mjs"); } catch { return false; } }); process.kill(Number(pid), "${name}");`]);
    check(health() === 0, "The web server's health check fails while it serves.");
    signal("SIGSTOP");
    try {
      check(health() === 1, "With the start script standing still, the web server counts as healthy.");
    } finally {
      signal("SIGCONT");
    }
    check(health() === 0, "The web server's health check fails after the start script goes on.");
    passed("the web server's health check also greets over TLS with the operator's files");

    // -----------------------------------------------------------------------------------------------------
    // IPv6

    const [webNow] = [inspect(containerOf(a, "web"))];
    check(Object.values(webNow.NetworkSettings.Ports).flat().filter(Boolean).every((one) => !one.HostIp.includes(":")), "An IPv6 port is published as delivered.");
    const v6probe = `${RUN}-v6`;
    // What a web server that is taken down here had logged, for the check of the log at the end.
    let earlierLog = "";
    const canV6 = docker(["network", "create", "--ipv6", v6probe], { mayFail: true }).status === 0;
    if (canV6) docker(["network", "rm", v6probe]);
    if (canV6 && outside) {
      // A container without a network has IPv6 switched off on its interfaces.
      const pid = String(inspect(outside).State.Pid);
      const steps = [
        ["nsenter", ["-t", pid, "-n", "sysctl", "-q", "-w", `net.ipv6.conf.${link}c.disable_ipv6=0`]],
        ["ip", ["-6", "addr", "add", `${inside6.host}/64`, "dev", `${link}h`, "nodad"]],
        ["nsenter", ["-t", pid, "-n", "ip", "-6", "addr", "add", `${inside6.client}/64`, "dev", `${link}c`, "nodad"]],
      ];
      for (const [command, args] of steps) check(root_(command, args).status === 0, `${command} ${args.join(" ")} failed.`);
      // Taken down first, without its volumes, so that the network is made anew with IPv6.
      earlierLog = logs(containerOf(a, "web"));
      compose(a, ["down"]);
      a.files.push("docker-compose.ipv6.yml");
      compose(a, ["up", "--detach", "--no-build"]);
      await healthy(containerOf(a, "web"));
      await healthy(containerOf(a, "app"));
      const reply = await until("an answer over IPv6", () => {
        const one = fromContainer(outside, { address: inside6.host, port: a.httpsPort, host: a.authority, ca: authority, timeout: 5000, ...apiOptions(a, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password }, headers: FORGED }) });
        return one.status === 200 ? one : null;
      });
      const shown = await shownAddress(a, reply.headers["set-cookie"].map((line) => line.split(";")[0]).join("; "));
      check(shown === inside6.client, `An IPv6 client at ${inside6.client} is shown as ${shown}.`);
      passed("with the IPv6 file, an IPv6 client is shown at its own address");
    } else {
      console.log(`NOT RUN: IPv6 (${canV6 ? "no client from outside" : "Docker cannot make an IPv6 network on this machine"}). As delivered no IPv6 port is published, which was checked.`);
    }

    // -----------------------------------------------------------------------------------------------------
    // Without the application, and the log

    // The application is killed while changes are sent. It may have taken any of them, so none is answered 503,
    // which a program sends again by itself.
    const rename = apiOptions(a, "/api/v1/account/name", { cookie, body: { accountId: account.json.accountId, name: ADMIN.name } });
    const changes = [];
    let changing = true;
    const senders = Array.from({ length: 8 }, async () => {
      while (changing) changes.push(await requestAt(a, rename));
    });
    const unanswered = () => changes.filter((reply) => reply.status !== 200).length;
    try {
      await until("changes before the kill", () => changes.length >= 24);
      check(unanswered() === 0, `Before the kill a change was answered ${changes.find((reply) => reply.status !== 200)?.status}.`);
      docker(["kill", containerOf(a, "app")]);
      await until("changes after the kill", () => unanswered() >= 24);
    } finally {
      changing = false;
      await Promise.all(senders);
    }
    for (const method of ["PUT", "PATCH", "DELETE"]) changes.push(await requestAt(a, { ...rename, method }));
    for (const reply of changes.filter((one) => one.status !== 200)) {
      check(reply.status === Number(savedText[1]) && reply.body === MAY_HAVE_BEEN_SAVED && !("retry-after" in reply.headers) && reply.headers["cache-control"] === "no-store" && reply.headers["x-content-type-options"] === "nosniff" && reply.headers["content-type"] === "application/json; charset=utf-8", `A change that the application left unanswered was answered ${reply.status} ${reply.error ?? ""}: ${reply.body}`);
      hsts(reply, "The answer to an unanswered change");
    }
    passed(`a change that the application left unanswered is answered may_have_been_saved (${changes.length} sent, ${unanswered()} unanswered)`);

    const down = await requestAt(a, { path: "/" });
    check(down.status === 503 && down.body === "Site Survey Design is not available for the moment. Try again shortly." && /^\d+$/.test(down.headers["retry-after"] ?? ""), `With the application stopped the web server answered ${down.status}: ${down.body}`);
    hsts(down, "The answer while the application is stopped");
    check((await api(a, "/api/v1/status")).status === 503, "A server address did not answer 503.");
    const head = await requestAt(a, { method: "HEAD", path: "/api/v1/status" });
    check(head.status === 503 && head.body === "" && /^\d+$/.test(head.headers["retry-after"] ?? ""), `HEAD with the application stopped answered ${head.status}.`);
    check((await requestAt(a, { secure: false, path: "/x" })).status === 308, "Plain HTTP is not redirected while the application is stopped.");
    check(inspect(containerOf(a, "web")).State.Health.Status === "healthy", "The web server is unhealthy because the application is stopped.");
    await probe("stopped");
    passed("while the application does not answer, the web server says so with 503 and Retry-After");

    const log = earlierLog + logs(containerOf(a, "web"));
    for (const [what, secret] of [...marks.map((mark) => ["a token", mark]), ["the set-up code", code], ["the password", ADMIN.password], ["a session cookie", cookie.split("=")[1]], ["the deployment key", a.settings.DEPLOYMENT_KEY]]) {
      check(!log.includes(secret), `The web server's output holds ${what}.`);
    }
    check(!log.includes("?token") && !log.includes("Authorization") && !log.includes("Set-Cookie"), "The web server's log holds a query string or a header.");
    for (const label of probes) {
      for (const logged of [`/${label}"`, `/api/v1/${label}"`, `/other-${label}"`, `/user-${label}"`, `/hash-${label}"`]) {
        check(log.includes(logged), `The request ${logged} is not in the web server's log, so its silence proves nothing.`);
      }
    }
    check(log.includes("502") || log.includes("503"), "The log does not name the requests the application did not answer.");
    passed("the web server's log has every request and no query string, header, cookie, token or code");

    const started = Date.now();
    compose(a, ["down"]);
    check(Date.now() - started < 30_000 * PATIENCE, "Taking the installation down took long.");
  } finally {
    // Before the installations go: a container of the run on one of their networks would hold it.
    for (const name of containers) docker(["rm", "--force", name], { mayFail: true });
    for (const at of projects) {
      at.files = ["docker-compose.yml"];
      compose(at, ["down", "--volumes", "--remove-orphans", "--timeout", "5"], { mayFail: true });
    }
    if (linked) root_("ip", ["link", "delete", `${link}h`]);
  }
}
