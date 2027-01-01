// The `settings` group of the self-hosted image check (story 2.21, part 4; selfhost-image.mjs): the private mail
// server's setting, and what stays when the images are made again.
//
// First what PRIVATE_MAIL_SERVER opens, asked of the application's image with a Worker bundle of the check's own,
// which only tries the connections it is told to: listeners that are really there, at the named address and at
// others, say who reached them. Then the installation as an operator runs it, with a mail server of the tests
// (smtp-stand-in.mjs) that has certificates of an authority made for the run; and the same installation after
// `docker compose down` and `up` with a newer image, and after `docker compose build --no-cache`.
//
// Every network made here is internal: nothing leaves this machine, and no real mail server or address is used.
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, randomBytes, randomInt } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import https from "node:https";
import { createServer } from "node:net";
import path from "node:path";
import tls from "node:tls";

/** Answers on `port` with a line per connection in the container's output, so that a refusal can be seen. */
const LISTENER = `
  const net = require("net");
  const [port, address] = process.argv.slice(1);
  net.createServer((socket) => {
    console.log("reached " + socket.localAddress);
    socket.on("error", () => {});
    socket.once("data", () => socket.end("HTTP/1.1 200 OK\\r\\ncontent-length: 5\\r\\nconnection: close\\r\\n\\r\\nhello"));
  }).listen(Number(port), address || undefined, () => console.log("listening"));`;

/** The stub bundle: the two routes the start asks, and one that opens the connection it is told to. */
const STUB = `
import { connect } from "cloudflare:sockets";
export class Installation {}
export class ProjectRoom {}
const within = (work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 5000))]);
export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/v1/setup/state") return Response.json({ state: "closed" });
    if (pathname === "/api/v1/status") return Response.json({ release: "check", installation: {} });
    const { way, to, port } = await request.json();
    try {
      if (way === "fetch") return Response.json({ got: await within(fetch("http://" + to + ":" + port + "/").then((reply) => reply.text())) });
      const socket = connect({ hostname: to, port });
      await within(socket.opened);
      const writer = socket.writable.getWriter();
      await within(writer.write(new TextEncoder().encode("GET / HTTP/1.0\\r\\n\\r\\n")));
      const { value } = await within(socket.readable.getReader().read());
      socket.close().catch(() => {});
      return Response.json({ got: new TextDecoder().decode(value).slice(-5) });
    } catch (error) {
      return Response.json({ got: null, error: String(error.message).slice(0, 200) });
    }
  },
};
`;

export async function checkSettings(kit) {
  const { RUN, check, passed, sleep, docker, hidden, secrets, containers, volumes, images, temporaryFolder, site, PLATFORM, BUNDLE_FOLDER, PATIENCE, CODE_LINE, ADMIN } = kit;
  const selfhost = path.join(site, "deploy", "selfhost");
  const APP = `${RUN}:settings-app`;
  const WEB = `${RUN}:settings-web`;
  const HOST = `settings.${RUN.replace(/[^a-z0-9]/g, "")}.example.test`;
  const env = PLATFORM.length ? { DOCKER_DEFAULT_PLATFORM: PLATFORM[1] } : {};
  const networks = new Set();
  let project = null;

  const inspect = (name) => JSON.parse(docker(["inspect", name]).stdout)[0];
  const logs = (name, since) => docker(["logs", ...(since ? ["--since", since] : []), name]).output;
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

  function network(label) {
    const name = `${RUN}-${label}`;
    docker(["network", "create", "--internal", name]);
    networks.add(name);
    return name;
  }
  /** A container of the run that stays, running `script` with Node. */
  function node(label, script, args = [], options = [], image = APP) {
    const name = `${RUN}-${label}`;
    containers.add(name);
    docker(["run", "--detach", "--name", name, ...PLATFORM, ...options, "--entrypoint", "node", image, "-e", script, ...args]);
    return name;
  }
  /** Gives the keys in `folder` to the user the containers run as, who alone may then read them. */
  const giveKeys = (folder, names) =>
    docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${folder}:/c`, "--entrypoint", "node", APP, "-e", `const fs = require("fs"); for (const name of ${JSON.stringify(names)}) { fs.chownSync("/c/" + name, 65532, 65532); fs.chmodSync("/c/" + name, 0o400); }`]);
  const addressOn = (name, net) => inspect(name).NetworkSettings.Networks[net].IPAddress;
  const remove = (name) => {
    docker(["rm", "--force", name], { mayFail: true });
    containers.delete(name);
  };

  // -------------------------------------------------------------------------------------------------------
  // The images, built by the Compose file as an operator builds them

  images.add(APP);
  images.add(WEB);
  const builder = path.join(temporaryFolder(), "build.yml");
  const bundle = BUNDLE_FOLDER ? `      additional_contexts:\n        bundle: ${BUNDLE_FOLDER}\n` : "";
  writeFileSync(builder, `services:\n  app:\n    image: ${APP}\n${bundle ? `    build:\n${bundle}` : ""}  web:\n    image: ${WEB}\n`);
  const build = (...extra) =>
    docker(["compose", "--project-directory", selfhost, "--file", path.join(selfhost, "docker-compose.yml"), "--file", builder, "build", ...extra], { env: { SITE_HOST: HOST, DOCKER_BUILDKIT: "1", ...env } });
  build();

  try {
    // -----------------------------------------------------------------------------------------------------
    // What the setting opens

    const inner = network("mail-net");
    const other = network("other-net");
    const PORT = 2525;
    const listener = (label, net) => node(label, LISTENER, [String(PORT)], ["--network", net]);
    const named = listener("named", inner);
    const beside = listener("beside", inner);
    const elsewhere = listener("elsewhere", other);
    for (const name of [named, beside, elsewhere]) await until(`${name} listening`, () => logs(name).includes("listening"), 20);
    const NAMED = addressOn(named, inner);
    const BESIDE = addressOn(beside, inner);
    const ELSEWHERE = addressOn(elsewhere, other);
    const gateway = docker(["network", "inspect", inner, "--format", "{{(index .IPAM.Config 0).Gateway}}"]).stdout.trim();
    // The host, on its address in that network alone.
    const gatewayPort = 20000 + randomInt(20000);
    const onHost = node("host", LISTENER, [String(gatewayPort), gateway], ["--network", "host"]);
    await until("the listener on the host", () => logs(onHost).includes("listening"), 20);

    const stubFolder = temporaryFolder();
    const stub = path.join(stubFolder, "stub.js");
    writeFileSync(stub, STUB);
    chmodSync(stub, 0o644);

    const appWith = (label, settings, extra = []) => {
      const name = `${RUN}-${label}`;
      containers.add(name);
      const records = `${name}-records`;
      const socket = `${name}-socket`;
      for (const one of [records, socket]) {
        volumes.add(one);
        docker(["volume", "create", one]);
      }
      const variables = Object.keys(settings).flatMap((variable) => ["--env", variable]);
      docker(["create", "--name", name, ...PLATFORM, "--init", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--tmpfs", "/tmp", "--network", inner,
        "--volume", `${records}:/var/lib/site-studio`, "--volume", `${socket}:/run/site-studio`, ...extra, ...variables, APP], { env: settings });
      return { name, records };
    };
    const ASK = `const input = JSON.parse(require("fs").readFileSync(0, "utf8"));
      const request = require("http").request({ socketPath: "/run/site-studio/app.sock", path: "/try", method: "POST", headers: { Host: input.name } }, (response) => { let text = ""; response.on("data", (c) => (text += c)); response.on("end", () => process.stdout.write(text)); });
      request.end(JSON.stringify(input));`;
    const attempt = (app, way, hostName, port) => JSON.parse(docker(["exec", "--interactive", app, "node", "-e", ASK], { input: JSON.stringify({ name: HOST, way, to: hostName, port }) }).stdout);
    const reached = (name) => logs(name).split("\n").filter((line) => line.startsWith("reached ")).length;

    async function opens(label, settings, wanted) {
      const { name: app } = appWith(label, settings, ["--volume", `${stub}:/app/dist/worker/index.js:ro`]);
      docker(["network", "connect", other, app]);
      docker(["start", app]);
      await healthy(app);
      // The application's own container: a listener on its loopback addresses, where nothing else listens.
      docker(["exec", "--detach", app, "node", "-e", `const net = require("net"), fs = require("fs"); for (const a of ["127.0.0.1", "::1"]) net.createServer((s) => { fs.appendFileSync("/tmp/loopback", "reached\\n"); s.on("error", () => {}); s.once("data", () => s.end("hello")); }).on("error", () => {}).listen(${PORT}, a);`]);
      await sleep(500);
      const onLoopback = () => docker(["exec", app, "node", "-e", `const fs = require("fs"); process.stdout.write(fs.existsSync("/tmp/loopback") ? fs.readFileSync("/tmp/loopback", "utf8") : "")`]).stdout.split("reached").length - 1;
      const dotted = (address) => address.split(".").reduce((all, part) => all * 256 + Number(part), 0);
      const spellings = (address) => [address, `[::ffff:${address}]`, String(dotted(address)), `0x${dotted(address).toString(16)}`];

      // The named address, by its number, by a name that leads to it, and in the other spellings of the number.
      for (const way of ["socket", "fetch"]) {
        for (const hostName of [NAMED, named]) {
          const result = attempt(app, way, hostName, PORT);
          check(wanted ? result.got === "hello" : result.got === null, `${label}: ${way} to the named address as ${hostName === NAMED ? "a number" : "a name"} answered ${JSON.stringify(result)}.`);
        }
      }
      if (!wanted) for (const spelling of spellings(NAMED)) attempt(app, "fetch", spelling, PORT);
      // The control of the spellings below: the number written as one number, or in hex, is a way to an address.
      // (Written as IPv6, `[::ffff:...]`, the runtime takes it for no address of the setting's, the named one too.)
      else for (const spelling of spellings(NAMED).slice(2)) check(attempt(app, "fetch", spelling, PORT).got === "hello", `${label}: ${spelling} did not reach the named address, so refusing such spellings of others shows nothing.`);
      check(wanted ? reached(named) >= 4 : reached(named) === 0, `${label}: the named address was reached ${reached(named)} times.`);

      const refused = [
        ...spellings(BESIDE), beside, ...spellings(ELSEWHERE), "127.0.0.1", "127.1", "2130706433", "[::ffff:127.0.0.1]", "[::1]", "0.0.0.0", "[::]", "localhost",
        // The application's own address on the network.
        addressOn(app, inner),
      ];
      for (const way of ["socket", "fetch"]) {
        for (const hostName of refused) {
          const result = attempt(app, way, hostName, PORT);
          check(result.got === null, `${label}: ${way} to ${hostName} answered ${JSON.stringify(result)}.`);
        }
        for (const hostName of [gateway, `[::ffff:${gateway}]`]) check(attempt(app, way, hostName, gatewayPort).got === null, `${label}: ${way} to the host's gateway as ${hostName} was answered.`);
      }
      await sleep(500);
      for (const [what, count] of [["the other address of the network", reached(beside)], ["the address on another network", reached(elsewhere)], ["the host", reached(onHost)], ["the application's own container", onLoopback()]]) {
        check(count === 0, `${label}: ${what} was reached ${count} times.`);
      }
      // The listeners are there, and the network carries: the refusals are the runtime's.
      const straight = (hostName, port) => docker(["exec", app, "node", "-e", `require("net").connect(${port}, ${JSON.stringify(hostName)}).on("connect", () => { process.stdout.write("open"); process.exit(0); }).on("error", (e) => { process.stdout.write(e.code); process.exit(0); })`]).stdout;
      for (const [hostName, port] of [[NAMED, PORT], [BESIDE, PORT], [ELSEWHERE, PORT], [gateway, gatewayPort], ["127.0.0.1", PORT]]) {
        check(straight(hostName, port) === "open", `${label}: ${hostName}:${port} cannot be reached at all, so its refusal shows nothing.`);
      }
      const output = logs(app);
      remove(app);
      return output;
    }

    const before = [named, beside, elsewhere, onHost].map(reached);
    check(before.every((count) => count === 0), "A listener was reached before anything tried.");
    const delivered = await opens("as-delivered", { SITE_HOST: HOST }, false);
    check(!delivered.includes("PRIVATE_MAIL_SERVER"), "Without the setting the start speaks of it.");
    passed("as delivered, no private address is reached, by a socket or by fetch");
    // The listeners' counts start anew.
    for (const name of [named, beside, elsewhere, onHost]) {
      docker(["rm", "--force", name]);
      containers.delete(name);
    }
    for (const [label, net] of [["named", inner], ["beside", inner], ["elsewhere", other]]) listener(label, net);
    node("host", LISTENER, [String(gatewayPort), gateway], ["--network", "host"]);
    for (const name of [named, beside, elsewhere, onHost]) await until(`${name} listening`, () => logs(name).includes("listening"), 20);
    check(addressOn(named, inner) === NAMED && addressOn(beside, inner) === BESIDE && addressOn(elsewhere, other) === ELSEWHERE, "The listeners did not get their addresses again.");
    const withSetting = await opens("with-setting", { SITE_HOST: HOST, PRIVATE_MAIL_SERVER: NAMED }, true);
    check(withSetting.includes(`PRIVATE_MAIL_SERVER is set: this installation may also connect to ${NAMED}, on any port.`), "The start did not say what it allows.");
    passed("PRIVATE_MAIL_SERVER opens that one address: not another of the network, another network, the host, or the container itself, in any spelling");
    for (const name of [named, beside, elsewhere, onHost]) remove(name);

    // A setting that cannot be read ends the start, before the records volume is touched.
    const authorityFolder = temporaryFolder();
    writeFileSync(path.join(authorityFolder, "mail-authority.pem"), "this is no certificate\n", { mode: 0o644 });
    let count = 0;
    for (const [settings, mounts, line] of [
      [{ PRIVATE_MAIL_SERVER: "10.20.30.0/24" }, [], /The server did not start\. PRIVATE_MAIL_SERVER: it takes one address, not a range/],
      [{ PRIVATE_MAIL_SERVER: "10.20.30.40" }, ["--volume", `${authorityFolder}:/authorities:ro`], /The server did not start\. authorities\/mail-authority\.pem holds no certificate/],
    ]) {
      const { name, records } = appWith(`refused-${(count += 1)}`, { SITE_HOST: HOST, ...settings }, mounts);
      docker(["start", name]);
      await until(`${name} ended`, () => inspect(name).State.Status === "exited", 30);
      const output = logs(name);
      check(inspect(name).State.ExitCode === 1 && line.test(output), `A start with a setting that cannot be read printed:\n${hidden(output)}`);
      check(!output.includes("10.20.30.") && !CODE_LINE.test(output), "The refusal quotes the value, or a code was printed.");
      CODE_LINE.lastIndex = 0;
      const files = docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${records}:/v`, "--entrypoint", "find", APP, "/v", "-type", "f"]).stdout.trim();
      check(files === "", `A start refused for its settings left on the records volume: ${files}`);
      remove(name);
    }
    passed("a range, and a certificate file that is none, end the start with the setting's name and no value");

    // -----------------------------------------------------------------------------------------------------
    // The installation, with a mail server on its private network

    const ca = temporaryFolder();
    const openssl = (...args) => execFileSync("openssl", args, { cwd: ca, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, OPENSSL_CONF: path.join(ca, "openssl.cnf") } });
    const read = (name) => readFileSync(path.join(ca, name), "utf8");
    writeFileSync(path.join(ca, "openssl.cnf"), "[req]\ndistinguished_name=name\nprompt=no\n[name]\n[authority]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\nsubjectKeyIdentifier=hash\n");
    const newKey = (name) => writeFileSync(path.join(ca, `${name}.key`), generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
    for (const name of ["web-authority", "mail-authority"]) {
      newKey(name);
      openssl("req", "-x509", "-new", "-config", "openssl.cnf", "-extensions", "authority", "-key", `${name}.key`, "-out", `${name}.crt`, "-days", "2", "-subj", `/CN=Site Studio test ${name} ${RUN}`);
    }
    let serial = 100;
    function issue(name, authority, names) {
      newKey(name);
      writeFileSync(path.join(ca, `${name}.ext`), `subjectAltName=${names}\nextendedKeyUsage=serverAuth\n`);
      openssl("req", "-new", "-config", "openssl.cnf", "-key", `${name}.key`, "-out", `${name}.csr`, "-subj", `/CN=${name}`);
      openssl("x509", "-req", "-in", `${name}.csr`, "-CA", `${authority}.crt`, "-CAkey", `${authority}.key`, "-set_serial", String((serial += 1)), "-days", "2", "-extfile", `${name}.ext`, "-out", `${name}.crt`);
      chmodSync(path.join(ca, `${name}.crt`), 0o644);
    }

    const mailNet = network("smtp-net");
    const serverTests = path.join(site, "server-tests");
    /** The tests' mail server in a container of its own, once its certificates are in `folder`. */
    const STAND_IN = `const fs = require("fs");
      const wait = setInterval(async () => { if (!fs.existsSync("/certs/ready")) return; clearInterval(wait);
        process.env.SITE_STUDIO_TEST_CERTIFICATES = "/certs"; process.env.SITE_STUDIO_TEST_SMTP_PORTS = "2500,2465,2587";
        await (await import("/tests/smtp-stand-in.mjs")).default(); console.log("serving"); }, 200);`;
    const standIns = ["smtp-a", "smtp-b"].map((label) => {
      const folder = temporaryFolder();
      return { folder, name: node(label, STAND_IN, [], ["--network", mailNet, "--volume", `${folder}:/certs:ro`, "--volume", `${serverTests}:/tests:ro`]) };
    });
    for (const one of standIns) {
      one.address = addressOn(one.name, mailNet);
      issue("good", "mail-authority", `IP:${one.address}`);
      for (const kind of ["good", "other", "untrusted"]) for (const ending of ["crt", "key"]) copyFileSync(path.join(ca, `good.${ending}`), path.join(one.folder, `${kind}.${ending}`));
      for (const kind of ["good", "other", "untrusted"]) chmodSync(path.join(one.folder, `${kind}.crt`), 0o644);
      giveKeys(one.folder, ["good.key", "other.key", "untrusted.key"]);
      writeFileSync(path.join(one.folder, "ready"), "");
      await until(`${one.name} serving`, () => logs(one.name).includes("serving"), 20, () => logs(one.name));
    }
    const [mailServer, otherServer] = standIns;
    const control = (one, route, body) =>
      JSON.parse(docker(["exec", "--interactive", one.name, "node", "-e", `const input = JSON.parse(require("fs").readFileSync(0, "utf8")); fetch("http://127.0.0.1:2500/control/" + input.route, input.body ? { method: "POST", body: JSON.stringify(input.body) } : {}).then((r) => r.text()).then((t) => process.stdout.write(t))`], { input: JSON.stringify({ route, body }) }).stdout);
    for (const one of standIns) one.port = control(one, "listener", { form: "tls", address: "0.0.0.0" });

    const folder = path.join(temporaryFolder(), "selfhost");
    for (const sub of ["certificates", "authorities"]) mkdirSync(path.join(folder, sub), { recursive: true });
    for (const sub of ["", "certificates", "authorities"]) chmodSync(path.join(folder, sub), 0o755);
    copyFileSync(path.join(selfhost, "docker-compose.yml"), path.join(folder, "docker-compose.yml"));
    issue("web", "web-authority", `DNS:${HOST}`);
    copyFileSync(path.join(ca, "web.crt"), path.join(folder, "certificates", "certificate.pem"));
    copyFileSync(path.join(ca, "web.key"), path.join(folder, "certificates", "private-key.pem"));
    giveKeys(path.join(folder, "certificates"), ["private-key.pem"]);
    copyFileSync(path.join(ca, "mail-authority.crt"), path.join(folder, "authorities", "mail-authority.pem"));
    const freePort = () =>
      new Promise((resolve, reject) => {
        const server = createServer().once("error", reject);
        server.listen(0, "127.0.0.1", () => {
          const { port } = server.address();
          server.close(() => resolve(port));
        });
      });
    const httpPort = await freePort();
    const httpsPort = await freePort();
    const settings = { SITE_HOST: HOST, CERTIFICATES: "files", DEPLOYMENT_KEY: randomBytes(32).toString("base64url"), HTTP_PORT: String(httpPort), HTTPS_PORT: String(httpsPort), LISTEN_ADDRESS: "127.0.0.1", PRIVATE_MAIL_SERVER: mailServer.address };
    secrets.add(settings.DEPLOYMENT_KEY);
    writeFileSync(path.join(folder, ".env"), Object.entries(settings).map(([name, value]) => `${name}=${value}\n`).join(""), { mode: 0o600 });
    // The application's network for outgoing connections is the mail server's here, which has no way out.
    const override = path.join(path.dirname(folder), "run.yml");
    writeFileSync(override, `services:\n  app:\n    image: ${APP}\n    pull_policy: never\n    build: !reset null\n  web:\n    image: ${WEB}\n    pull_policy: never\n    build: !reset null\nnetworks:\n  outgoing:\n    name: ${mailNet}\n    external: true\n`);
    project = `site-survey-${HOST.replace(/\./g, "")}`;
    const compose = (args, options = {}) => docker(["compose", "--project-directory", folder, "--file", path.join(folder, "docker-compose.yml"), "--file", override, ...args], { env, ...options });
    const appName = `${project}-app-1`;
    const webName = `${project}-web-1`;
    const up = async () => {
      compose(["up", "--detach", "--no-build"]);
      await healthy(appName);
      await healthy(webName);
    };

    const authority = read("web-authority.crt");
    const origin = `https://${HOST}:${httpsPort}`;
    function api(requestPath, { body, cookie } = {}) {
      const text = body === undefined ? undefined : JSON.stringify(body);
      return new Promise((resolve) => {
        const sent = https.request({ host: "127.0.0.1", port: httpsPort, servername: HOST, ca: authority, path: requestPath, method: text ? "POST" : "GET", agent: false, timeout: 70_000,
          headers: { Host: `${HOST}:${httpsPort}`, accept: "application/json", ...(text ? { "content-type": "application/json", "content-length": String(Buffer.byteLength(text)), origin, "x-site-survey-design": "1" } : {}), ...(cookie ? { cookie } : {}) } },
          (response) => {
            let answer = "";
            response.on("data", (chunk) => (answer += chunk));
            response.on("end", () => {
              let json = null;
              try {
                json = JSON.parse(answer);
              } catch {
                // Not JSON.
              }
              resolve({ status: response.statusCode, json, body: answer, cookie: (response.headers["set-cookie"] ?? []).map((line) => line.split(";")[0]).join("; ") });
            });
          });
        sent.on("timeout", () => sent.destroy(new Error("timeout")));
        sent.on("error", (error) => resolve({ status: 0, error: error.code ?? error.message }));
        sent.end(text);
      });
    }
    const need = (reply, what) => {
      check(reply.status === 200 || reply.status === 201, `${what} answered ${reply.status} ${reply.json?.error?.code ?? reply.error ?? ""}.`);
      return reply.json;
    };
    const serialNow = () =>
      new Promise((resolve) => {
        const socket = tls.connect({ host: "127.0.0.1", port: httpsPort, servername: HOST, ca: authority });
        socket.once("secureConnect", () => {
          resolve(socket.getPeerX509Certificate().serialNumber);
          socket.destroy();
        });
        socket.once("error", () => resolve(null));
      });

    await up();
    const code = [...logs(appName).matchAll(CODE_LINE)].at(-1)?.[1];
    check(code, "No set-up code was printed.");
    need(await api("/api/v1/setup", { body: { code, ...ADMIN } }), "Set-up");
    const signIn = async () => {
      const reply = await api("/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password } });
      need(reply, "Signing in");
      return reply.cookie;
    };
    let cookie = await signIn();
    const { accountId } = need(await api("/api/v1/account", { cookie }), "The account read");
    const projectName = `Kept ${RUN}`;
    need(await api("/api/v1/projects", { cookie, body: { accountId, name: projectName, scopeName: "First" } }), "Creating a project");

    const mailPassword = `pw-${randomBytes(12).toString("hex")}`;
    secrets.add(mailPassword);
    // A stand-in's address is a number of an internal network made here, so it is not written as the sweep of
    // tests/outgoing-requests.test.mjs reads hosts.
    const server = (one) => Object.fromEntries([["host", one.address]]);
    const save = async (one) => {
      const { email } = need(await api("/api/v1/settings", { cookie }), "The settings read");
      return need(await api("/api/v1/settings/email", { cookie, body: { accountId, version: email.version, service: "smtp", sender: "survey@example.test", ...server(one), port: one.port, encryption: "tls", user: "survey", password: mailPassword } }), "Saving the mail server").email.version;
    };
    const test = async (version) => need(await api("/api/v1/settings/email/test", { cookie, body: { accountId, version } }), "The test message");
    const recipient = encodeURIComponent(ADMIN.email);

    const refusedVersion = await save(otherServer);
    const refused = await test(refusedVersion);
    check(refused.outcome === "not_reached", `A test message to another private address ended as ${refused.outcome}.`);
    check(control(otherServer, `sessions?port=${otherServer.port}`).length === 0, "The mail server at another private address saw a connection.");
    await until("the runtime's line that the other address is not allowed", () => logs(appName).split("\n").some((line) => line.includes(`${otherServer.address}:${otherServer.port} `) && line.includes("not allowed")), 10, () => logs(appName).slice(-1500));
    async function sends(version, what, messages) {
      const sent = await test(version);
      check(sent.outcome === "accepted", `${what}: the test message ended as ${sent.outcome} at ${sent.step}.`);
      check(control(mailServer, `messages?recipient=${recipient}`).length === messages, `${what}: the message did not arrive.`);
    }
    await sends(await save(mailServer), "The first start", 1);
    passed("a test message arrives at the private mail server, signed in under its own authority, and another private address is not reached");

    // A mark on the volume where certificates from an authority are kept: with the operator's files nothing else
    // there would show that the volume stayed.
    const mark = "/certificates-kept/kept-by-the-check";
    docker(["exec", webName, "node", "-e", `require("fs").writeFileSync(${JSON.stringify(mark)}, ${JSON.stringify(RUN)})`]);

    const kept = async () => {
      const record = docker(["exec", appName, "cat", "/var/lib/site-studio/installation.json"]).stdout;
      const serialShown = await serialNow();
      return { record, serialShown };
    };
    // Written while the server runs, within some seconds after set-up.
    const first = await until("noting that set-up was completed", async () => {
      const now = await kept();
      return now.record.includes('"setUp":true') ? now : null;
    }, 30);
    check(first.serialShown, "The certificate is not trusted.");
    const image = () => inspect(appName).Image;

    async function again(how, change, messages) {
      const earlier = image();
      compose(["down"]);
      change();
      await up();
      check(image() !== earlier, `${how}: the application runs from the same image, so nothing new was shown.`);
      const output = logs(appName);
      check([...output.matchAll(CODE_LINE)].length === 0 && output.includes("An administrator exists"), `${how}: a set-up code was printed, or no line says why there is none.`);
      check(!output.includes("New installation for"), `${how}: the start took the records for a new installation.`);
      cookie = await signIn();
      check((await api("/api/v1/projects", { cookie })).body.includes(projectName), `${how}: the project is gone.`);
      const saved = need(await api("/api/v1/settings", { cookie }), "The settings read").email;
      check(JSON.stringify(saved).includes(mailServer.address), `${how}: the saved mail server is gone.`);
      check(output.includes(`may also connect to ${mailServer.address}`), `${how}: PRIVATE_MAIL_SERVER is not in use.`);
      // With nothing saved first, which would store the password anew: the one saved before the new image is used.
      const held = need(await api("/api/v1/settings", { cookie }), "The settings read").email.version;
      await sends(held, how, messages);
      const marked = docker(["exec", webName, "cat", mark], { mayFail: true });
      check(marked.status === 0 && marked.stdout === RUN, `${how}: what was written on the volume certificates-kept is gone.`);
      const now = await kept();
      check(now.record === first.record && now.serialShown === first.serialShown, `${how}: the record or the certificate changed: ${now.record} ${now.serialShown}.`);
      passed(`${how}: the person signs in; the project, the mail server's setting, the host name, the certificate and what is on certificates-kept are there, and no code`);
    }
    await again("after down, a newer image under the same name, and up", () => {
      const newer = temporaryFolder();
      for (const tag of [APP, WEB]) {
        writeFileSync(path.join(newer, "Dockerfile"), `FROM ${tag}\nLABEL site-survey.check=${RUN}\n`);
        docker(["build", ...PLATFORM, "--tag", tag, newer], { env: { DOCKER_BUILDKIT: "1" } });
      }
    }, 2);
    await again("after docker compose build --no-cache", () => build("--no-cache"), 3);
  } finally {
    for (const name of containers) docker(["rm", "--force", name], { mayFail: true });
    containers.clear();
    if (project) {
      for (const name of [`${project}-app-1`, `${project}-web-1`]) docker(["rm", "--force", name], { mayFail: true });
      for (const name of [`${project}_records`, `${project}_socket`, `${project}_certificates-kept`]) docker(["volume", "rm", "--force", name], { mayFail: true });
      docker(["network", "rm", `${project}_web`], { mayFail: true });
    }
    for (const name of networks) docker(["network", "rm", name], { mayFail: true });
  }
}
