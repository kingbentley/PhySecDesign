// The self-hosted images (story 2.21, D-11), checked as an operator runs them: built with Docker, started on
// their own volumes, and reached over the application's Unix socket. Run from site-studio/:
//   npm run smoke:selfhost-image [-- <group> ...]
// Groups: `start` (part 1: the image, the set-up code, whose records a start uses) and `https` (part 2: the
// Compose files, the web server with an operator's certificate, the client's address, two installations;
// selfhost-https.mjs) and `settings` (part 4: the private mail server, and what stays when the images are made
// again; selfhost-settings.mjs). With no group, all run. `https` and `settings` need `openssl`, and `https` also
// `ip` with root for its client from outside.
//
// It needs Docker with BuildKit on Linux, on the platform it checks. The image is built with the Dockerfile's
// own `bundle` stage (npm ci and npm run build inside Docker), as an operator does.
// SELFHOST_BUNDLE=<folder> puts a finished bundle in its place (bin/workerd, dist/client, dist/worker/index.js),
// for a machine whose builds cannot reach npm. SELFHOST_PLATFORM=linux/arm64 checks that platform (emulated
// when the machine is another).
//
// Every code, key and password is made for the run. Nothing printed here holds one: output of a container is
// shown only through `hidden`. It names its containers, volumes and images after the run and removes those
// alone, also after a failure.
import { spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { checkHttps } from "./selfhost-https.mjs";
import { checkSettings } from "./selfhost-settings.mjs";

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.dirname(site);
const dockerfile = path.join(site, "deploy", "selfhost", "Dockerfile");
const PLATFORM = process.env.SELFHOST_PLATFORM ? ["--platform", process.env.SELFHOST_PLATFORM] : [];
const BUNDLE = process.env.SELFHOST_BUNDLE ? ["--build-context", `bundle=${process.env.SELFHOST_BUNDLE}`] : [];
// Emulated, everything takes many times as long.
const PATIENCE = process.env.SELFHOST_PLATFORM ? 4 : 1;

const RUN = `ssd-check-${process.pid}-${randomBytes(3).toString("hex")}`;
const IMAGE = `${RUN}:app`;
const HOST = "a.example.test";
const OTHER_HOST = "b.example.test";
const KEY = randomBytes(32).toString("base64url");
let KEY_2 = randomBytes(32).toString("base64url");
while (KEY_2 === KEY) KEY_2 = randomBytes(32).toString("base64url");
/** Given to the container from outside, in the form of a code: never to be accepted. */
const OUTSIDE_CODE = "OUTSIDEOUTSIDEOUTSIDE234";
const ADMIN = { installationName: "Image Check", name: "Image Check Administrator", email: "image-check@example.test", password: randomBytes(12).toString("hex") };
const CODE_LINE = /^Set-up code: ([A-HJ-NP-Z2-9]{24})$/gm;

const secrets = new Set([KEY, KEY_2, ADMIN.password]);
const containers = new Set();
const volumes = new Set();
const images = new Set();
const folders = new Set();
const planted = [];

class CheckFailure extends Error {}
function fail(message) {
  throw new CheckFailure(message);
}
const check = (condition, message) => condition || fail(message);
const passed = (what) => console.log(`ok - ${what}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `text` with every secret and everything in a set-up code's form taken out. */
function hidden(text) {
  let shown = String(text);
  for (const secret of secrets) shown = shown.split(secret).join("<secret>");
  return shown.replace(/[A-Z2-9]{24}/g, "<code>");
}

/** Runs docker. `mayFail` answers a failure; otherwise it ends the check with docker's own words, hidden. */
function docker(args, { input, mayFail = false, env } = {}) {
  const result = spawnSync("docker", args, { input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...env } });
  if (result.error) fail(`docker could not be run (${result.error.code}).`);
  if (result.status !== 0 && !mayFail) fail(`docker ${args[0]} failed (${result.status}): ${hidden(result.stderr).slice(-2000)}`);
  return { status: result.status, stdout: result.stdout, output: `${result.stdout}${result.stderr}` };
}

function volume(label, options = []) {
  const name = `${RUN}-${label}`;
  docker(["volume", "create", ...options, name]);
  volumes.add(name);
  return name;
}

function temporaryFolder() {
  const made = mkdtempSync(path.join(tmpdir(), "selfhost-image-"));
  chmodSync(made, 0o755);
  folders.add(made);
  return made;
}

/** The rights a Compose file gives: an init process, no network but the socket, read-only, no capability. */
const RIGHTS = ["--init", "--network", "none", "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges"];
const MEMORY = ["--tmpfs", "/tmp"];

let containerCount = 0;
/** Starts the application. `env` values travel in docker's own environment, never in its arguments. */
function startApp({ records, socket, env = {}, mounts = [], memory = MEMORY }) {
  const name = `${RUN}-app-${(containerCount += 1)}`;
  containers.add(name);
  const names = Object.keys(env).flatMap((variable) => ["--env", variable]);
  const kept = records ? ["--volume", `${records.name ?? records}:/var/lib/site-studio${records.readOnly ? ":ro" : ""}`] : [];
  docker(["run", "--detach", "--name", name, ...PLATFORM, ...RIGHTS, ...memory, ...kept, "--volume", `${socket.name ?? socket}:/run/site-studio${socket.readOnly ? ":ro" : ""}`, ...mounts, ...names, IMAGE], { env });
  return name;
}

function remove(name) {
  docker(["rm", "--force", name], { mayFail: true });
  containers.delete(name);
}

const inspect = (name) => JSON.parse(docker(["inspect", name]).stdout)[0];
/** The container's whole output, or what it printed since `since`. */
const logs = (name, since) => docker(["logs", ...(since ? ["--since", since] : []), name]).output;
const codesIn = (text) => [...text.matchAll(CODE_LINE)].map((match) => match[1]);

async function waitFor(name, what, ready, seconds = 60) {
  const deadline = Date.now() + seconds * 1000 * PATIENCE;
  for (;;) {
    const { State } = inspect(name);
    if (ready(State)) return State;
    if (Date.now() > deadline || (what === "healthy" && !State.Running)) fail(`${name} is not ${what}: ${State.Status} (exit ${State.ExitCode}). Its output:\n${hidden(logs(name))}`);
    await sleep(200);
  }
}
const healthy = (name) => waitFor(name, "healthy", (state) => state.Running && state.Health?.Status === "healthy");
const ended = (name, seconds) => waitFor(name, "ended", (state) => !state.Running && state.Status === "exited", seconds);

/** A script run in the container, with `input` as JSON on its standard input; answers its JSON output. */
function inside(name, script, input = {}) {
  const wrapped = `const input = JSON.parse(require("fs").readFileSync(0, "utf8"));(async () => { ${script} })().then((value) => process.stdout.write(JSON.stringify(value ?? null)), (error) => { process.stderr.write(String(error.code ?? error.name)); process.exit(1); });`;
  return JSON.parse(docker(["exec", "--interactive", name, "node", "-e", wrapped], { input: JSON.stringify(input) }).stdout);
}

const ASK = `
  const http = require("http");
  return await new Promise((resolve, reject) => {
    const body = input.body === undefined ? undefined : JSON.stringify(input.body);
    const headers = { host: input.host, accept: "application/json", ...(body ? { "content-type": "application/json", origin: "http://" + input.host, "x-site-survey-design": "1" } : {}), ...(input.cookie ? { cookie: input.cookie } : {}) };
    const request = http.request({ socketPath: "/run/site-studio/app.sock", path: input.path, method: body ? "POST" : "GET", headers, timeout: 60000 }, (response) => {
      let text = "";
      response.on("data", (chunk) => (text += chunk));
      response.on("end", () => { let parsed = null; try { parsed = JSON.parse(text); } catch {} resolve({ status: response.statusCode, body: parsed, cookies: response.headers["set-cookie"] ?? [] }); });
    });
    request.on("error", reject);
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.end(body);
  });`;

const ask = (name, requestPath, { body, host = HOST, cookie } = {}) => inside(name, ASK, { path: requestPath, body, host, cookie });
const refusal = (reply) => `${reply.status} ${reply.body?.error?.code ?? ""}`.trim();
const setUp = (name, code) => ask(name, "/api/v1/setup", { body: { code, ...ADMIN } });
const setupState = (name) => ask(name, "/api/v1/setup/state").body?.state;

/** Signs the administrator in and answers the cookies. */
function signIn(name) {
  const reply = ask(name, "/api/v1/session/sign-in", { body: { email: ADMIN.email, password: ADMIN.password } });
  check(reply.status === 200, `Signing in answered ${refusal(reply)}.`);
  return reply.cookies.map((line) => line.split(";")[0]).join("; ");
}

/** Stores a first value under the deployment key: two-step verification turned on for the administrator. */
function turnOnTwoStep(name) {
  const cookie = signIn(name);
  const account = ask(name, "/api/v1/account", { cookie });
  check(account.status === 200, `The account read answered ${refusal(account)}.`);
  const { accountId } = account.body;
  const started = ask(name, "/api/v1/account/two-step/start", { cookie, body: { accountId, password: ADMIN.password } });
  check(started.status === 200, `Starting two-step verification answered ${refusal(started)}.`);
  secrets.add(started.body.secret);
  let bits = "";
  for (const letter of started.body.secret) bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0");
  const secret = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const code = String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
  const confirmed = ask(name, "/api/v1/account/two-step/confirm", { cookie, body: { accountId, setupId: started.body.setupId, code } });
  check(confirmed.status === 200, `Confirming two-step verification answered ${refusal(confirmed)}.`);
}

/** The names and values the runtime's process was started with. */
const runtimeEnvironment = (name) =>
  inside(
    name,
    `const fs = require("fs");
     for (const p of fs.readdirSync("/proc")) { try { if (fs.readFileSync("/proc/" + p + "/cmdline", "utf8").split("\\0").includes("/app/bin/workerd")) return fs.readFileSync("/proc/" + p + "/environ", "utf8"); } catch {} }
     return "SETUP_CODE=(no runtime)";`,
  );

/** Every file on a volume with its size, mode, owner and hash, read as root in a container of its own. */
function volumeState(name) {
  const script = `
    const fs = require("fs"), path = require("path"), crypto = require("crypto");
    const files = fs.readdirSync("/v", { recursive: true }).sort();
    process.stdout.write(files.map((file) => { const s = fs.statSync(path.join("/v", file)); return [file, s.mode, s.uid, s.isFile() ? crypto.createHash("sha256").update(fs.readFileSync(path.join("/v", file))).digest("hex") : ""].join(" "); }).join("\\n"));`;
  return onVolume(name, script);
}
const onVolume = (name, script) => docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${name}:/v`, "--entrypoint", "node", IMAGE, "-e", script]).stdout;

/** The record of whose records a volume holds, read in the running container. */
const record = (name) => docker(["exec", name, "cat", "/var/lib/site-studio/installation.json"]).stdout.trim();

/** A new volume with everything that `from` holds, owners and modes kept. */
function copyOfVolume(from, label) {
  const name = volume(label);
  docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${from}:/a:ro`, "--volume", `${name}:/b`, "--entrypoint", "cp", IMAGE, "-a", "/a/.", "/b/"]);
  return name;
}

/** A start that must refuse: it ends with 1, prints `line`, and prints no code. Answers its output. */
async function refusedStart(options, line, what, seconds) {
  const name = startApp(options);
  const state = await ended(name, seconds);
  const output = logs(name);
  check(state.ExitCode === 1, `${what}: the exit code is ${state.ExitCode}, not 1.`);
  check(line.test(output), `${what}: the output lacks ${line}:\n${hidden(output)}`);
  check(codesIn(output).length === 0, `${what}: a set-up code was printed.`);
  check(state.Health?.Status !== "healthy", `${what}: the container was healthy.`);
  remove(name);
  return output;
}

/** Waits for a healthy start and answers its one printed code. */
async function codeOfStart(name, since) {
  await healthy(name);
  const codes = codesIn(logs(name, since));
  check(codes.length === 1, `A start with set-up open printed ${codes.length} codes, not one.`);
  return codes[0];
}

// ---------------------------------------------------------------------------------------------------------
// The image

/** Files with a mark, beside the sources, that no image may hold. */
function plant() {
  const mark = `selfhost-check-mark-${randomBytes(12).toString("hex")}`;
  for (const relative of [`.env.${RUN}`, `deploy/selfhost/.dev.vars.${RUN}`, `src/.env.${RUN}`, `${RUN}.txt`, `deploy/selfhost/${RUN}.txt`]) {
    const file = path.join(site, relative);
    writeFileSync(file, `SECRET=${mark}\n`, { flag: "wx" });
    planted.push(file);
  }
  return mark;
}

function build(tag, extra = BUNDLE, mayFail = false) {
  images.add(tag);
  return docker(["build", "--file", dockerfile, "--target", "app", ...PLATFORM, ...extra, "--tag", tag, root], { mayFail, env: { DOCKER_BUILDKIT: "1" } });
}

const APP_FILES = [/^bin\/workerd$/, /^dist\/client\/./, /^dist\/worker\/index\.js$/, /^deploy\/(bundle-check|deployment-key|setup-code)\.mjs$/, /^deploy\/selfhost\/(config\.capnp|image\.capnp|start\.mjs|health\.mjs|check-bundle\.mjs)$/, /^deploy\/selfhost\/start\/[a-z]+\.mjs$/, /^licenses\/(LICENSE|THIRD_PARTY_NOTICES\.md|workerd\.txt|app-packages\.txt)$/];

function checkImage(mark) {
  const [image] = JSON.parse(docker(["image", "inspect", IMAGE]).stdout);
  check(image.Config.User === "65532:65532", `The image's user is "${image.Config.User}", not 65532:65532.`);
  check(!image.Config.ExposedPorts, "The image names a port.");
  // As root, so that the list below holds every file, whatever its mode.
  const oneOff = (script) => docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--entrypoint", "node", IMAGE, "-e", script]).stdout;

  const wanted = JSON.parse(readFileSync(path.join(site, "package-lock.json"), "utf8")).packages["node_modules/workerd"].version;
  const date = wanted.split(".")[1];
  const version = docker(["run", "--rm", ...PLATFORM, "--network", "none", "--entrypoint", "/app/bin/workerd", IMAGE, "--version"]).stdout.trim();
  check(version === `workerd ${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, `The image's runtime is "${version}", not the lock file's ${wanted}.`);
  const arch = oneOff("process.stdout.write(process.arch)");
  const platform = process.env.SELFHOST_PLATFORM?.split("/")[1] ?? { x64: "amd64", arm64: "arm64" }[process.arch];
  check({ x64: "amd64", arm64: "arm64" }[arch] === platform && image.Architecture === platform, `The image runs as ${arch} and is marked ${image.Architecture}, not ${platform}.`);
  passed(`the image for ${platform} holds workerd ${wanted} and runs as user 65532`);

  const files = JSON.parse(oneOff(`const fs = require("fs"); process.stdout.write(JSON.stringify(fs.readdirSync("/app", { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => require("path").relative("/app", require("path").join(e.parentPath, e.name)))))`));
  const extra = files.filter((file) => !APP_FILES.some((pattern) => pattern.test(file)));
  check(extra.length === 0, `/app holds files that are not on the list: ${extra.slice(0, 10).join(", ")}${extra.length > 10 ? ` and ${extra.length - 10} more` : ""}`);
  check(files.includes("dist/client/index.html") && files.includes("deploy/selfhost/start/machine.mjs"), "/app lacks a file that the start needs.");

  const history = docker(["history", "--no-trunc", "--format", "{{json .}}", IMAGE]).stdout + JSON.stringify(image.Config);
  check(!history.includes(mark), "The image's history holds the mark of a planted file.");
  const folder = temporaryFolder();
  const saved = path.join(folder, "image.tar");
  docker(["save", "--output", saved, ...PLATFORM, IMAGE]);
  const unpacked = path.join(folder, "layers");
  mkdirSync(unpacked);
  check(spawnSync("tar", ["-xf", saved, "-C", unpacked]).status === 0, "The saved image could not be unpacked.");
  let searched = 0;
  for (const entry of readdirSync(unpacked, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    let bytes = readFileSync(path.join(entry.parentPath, entry.name));
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes, { maxOutputLength: 2 ** 31 - 1 });
    check(!(bytes[0] === 0x28 && bytes[1] === 0xb5 && bytes[2] === 0x2f && bytes[3] === 0xfd), "A layer is packed with zstd, which this check cannot read.");
    searched += bytes.length;
    check(!bytes.includes(mark), "A layer of the image holds the mark of a planted file.");
  }
  check(searched > 50_000_000, `Only ${searched} bytes of layers were searched, so the search proves nothing.`);
  rmSync(saved);
  passed("the image holds the listed files alone, and no planted secret is in its layers or history");
}

/** A folder with the image's own bundle, its Worker changed by `change`. */
function bundleFolder(change) {
  const folder = temporaryFolder();
  const name = `${RUN}-copy`;
  containers.add(name);
  docker(["create", "--name", name, ...PLATFORM, IMAGE]);
  docker(["cp", `${name}:/app/bin`, path.join(folder, "bin")]);
  docker(["cp", `${name}:/app/dist`, path.join(folder, "dist")]);
  remove(name);
  const worker = path.join(folder, "dist", "worker", "index.js");
  writeFileSync(worker, change(readFileSync(worker, "utf8")));
  return folder;
}

// ---------------------------------------------------------------------------------------------------------
// The set-up code

async function checkCode() {
  const records = volume("records");
  const socket = volume("socket");
  const env = { SITE_HOST: "A.Example.Test", DEPLOYMENT_KEY: KEY, SETUP_CODE: OUTSIDE_CODE };
  const app = startApp({ records, socket, env });
  const first = await codeOfStart(app);
  // That the code is printed only once that server answers is an order this check cannot see: the unit test
  // "set-up open" shows it.
  check(setupState(app) === "open", "Set-up is not open behind the printed code.");
  const output = logs(app);
  check(output.includes(`New installation for ${HOST}. Its records are empty.`), "The first start did not say that the records are empty.");
  check(output.includes(`https://${HOST} `), "The code's lines do not name the installation's address.");

  // Where the code is not.
  const [container] = JSON.parse(docker(["inspect", app]).stdout);
  check(!JSON.stringify({ ...container, LogPath: "" }).includes(first), "docker inspect holds the set-up code.");
  const processes = docker(["top", app, "-eo", "pid,args"]).stdout;
  check(processes.includes("workerd serve") && !processes.includes(first), "A process's arguments hold the set-up code.");
  check(!processes.includes(KEY), "A process's arguments hold the deployment key.");
  const found = inside(
    app,
    `const fs = require("fs"), path = require("path"); const hits = []; let count = 0;
     const walk = (folder) => { for (const entry of fs.readdirSync(folder, { withFileTypes: true })) { const file = path.join(folder, entry.name);
       if (["/proc", "/sys", "/dev"].includes(file)) continue;
       if (entry.isDirectory()) { try { walk(file); } catch {} }
       else if (entry.isFile()) { let bytes; try { bytes = fs.readFileSync(file); } catch { continue; } count += 1; if (bytes.includes(input.code) || file.includes(input.code)) hits.push(file); } } };
     walk("/"); return { hits, count };`,
    { code: first },
  );
  check(found.count > 100 && found.hits.length === 0, `Files hold the set-up code: ${found.hits.join(", ")} (of ${found.count} read)`);
  passed("one code, a server that takes codes behind it, and the code in no file, argument or docker inspect");

  const process_ = inside(
    app,
    `const fs = require("fs"); const status = fs.readFileSync("/proc/1/status", "utf8");
     const pid = fs.readdirSync("/proc").find((p) => /^[0-9]+$/.test(p) && (() => { try { return fs.readFileSync("/proc/" + p + "/cmdline", "utf8").split("\\0").includes("/app/bin/workerd"); } catch { return false; } })());
     const locked = fs.readdirSync("/proc/" + pid + "/fd").map((fd) => { try { return fs.readFileSync("/proc/" + pid + "/fdinfo/" + fd, "utf8").includes("FLOCK") ? fs.readlinkSync("/proc/" + pid + "/fd/" + fd) : ""; } catch { return ""; } });
     let write = "written"; try { fs.writeFileSync("/app/x", ""); } catch (error) { write = error.code; }
     return { uid: /^Uid:\\s+(\\d+)/m.exec(status)[1], capabilities: /^CapEff:\\s+(\\w+)/m.exec(status)[1], locked, write,
       modes: ["/var/lib/site-studio", "/var/lib/site-studio/installation.json", "/run/site-studio/app.sock"].map((f) => fs.statSync(f).mode & 0o077) };`,
  );
  check(process_.uid === "65532" && /^0+$/.test(process_.capabilities), `The start runs as user ${process_.uid} with capabilities ${process_.capabilities}.`);
  check(process_.write === "EROFS", `Writing beside the app answered ${process_.write}, not EROFS.`);
  check(process_.modes.every((mode) => mode === 0), "The records or the socket are open to another user.");
  for (const held of ["/var/lib/site-studio/lock", "/var/lib/site-studio/do", "/run/site-studio/lock"]) check(process_.locked.includes(held), `The runtime does not hold the lock on ${held}.`);
  passed("user 65532, no capability, a read-only system, and the runtime holds the three locks too");

  // Each kind of start before set-up prints a new code.
  const codes = [first];
  const again = async (how, act) => {
    const since = new Date().toISOString();
    await act();
    const code = await codeOfStart(app, since);
    check(!codes.includes(code), `After ${how} the start printed an earlier code.`);
    codes.push(code);
  };
  await again("a restart", () => {
    docker(["stop", "--time", "60", app]);
    // Read while it is stopped: Docker resets the exit code when the container starts again.
    check(inspect(app).State.ExitCode === 0, `A running container did not end cleanly: exit ${inspect(app).State.ExitCode}.`);
    docker(["start", app]);
  });
  await again("docker kill", () => {
    docker(["kill", app]);
    docker(["start", app]);
  });
  await again("the runtime's end", async () => {
    docker(["exec", app, "node", "-e", `const fs = require("fs"); for (const p of fs.readdirSync("/proc")) { try { if (fs.readFileSync("/proc/" + p + "/cmdline", "utf8").split("\\0").includes("/app/bin/workerd")) process.kill(Number(p), "SIGKILL"); } catch {} }`], { mayFail: true });
    const state = await ended(app);
    check(state.ExitCode === 1, `The container ended with ${state.ExitCode} when the runtime ended, not 1.`);
    docker(["start", app]);
  });
  passed("a restart, a kill and the runtime's end each give a new code, the last with exit code 1");

  for (const [index, code] of [...codes.slice(0, -1), OUTSIDE_CODE].entries()) {
    const reply = setUp(app, code);
    check(refusal(reply) === "403 setup_code_wrong", `Earlier or outside code ${index + 1} answered ${refusal(reply)}.`);
  }
  const made = setUp(app, codes.at(-1));
  check(made.status === 200, `Set-up with the newest printed code answered ${refusal(made)}.`);
  check(setupState(app) === "closed", "Set-up is still open after it completed.");
  // Written while the server runs, within some seconds.
  await waitFor(app, "noting that set-up was completed", () => record(app) === `{"host":"${HOST}","setUp":true}`, 30);
  passed("every earlier code and the outside SETUP_CODE are refused, and the newest creates the administrator");

  turnOnTwoStep(app);

  for (const [how, act] of [
    ["a restart", () => docker(["restart", "--time", "60", app])],
    ["docker kill", () => (docker(["kill", app]), docker(["start", app]))],
  ]) {
    const since = new Date().toISOString();
    act();
    await healthy(app);
    const printed = logs(app, since);
    check(codesIn(printed).length === 0, `After set-up, ${how} printed a code.`);
    check(printed.includes("An administrator exists, so there is no set-up code."), `After ${how} the start did not say why there is no code.`);
    check(refusal(setUp(app, OUTSIDE_CODE)) === "409 setup_closed", "The outside SETUP_CODE was taken after set-up.");
    check(!runtimeEnvironment(app).includes("SETUP_CODE="), `After ${how} the runtime was given a SETUP_CODE.`);
  }
  passed("once an administrator exists, no start makes a code");

  // Healthy only while the start has decided.
  const health = () => docker(["exec", app, "node", "/app/deploy/selfhost/health.mjs"], { mayFail: true }).status;
  check(health() === 0, "The health check fails on a serving container.");
  docker(["exec", app, "rm", "/tmp/site-studio-decided"]);
  check(health() === 1, "The health check passes without the start's decision.");

  // A second container on the volume in use: with its own socket folder, so the records lock alone refuses it.
  await refusedStart({ records, socket: volume("socket-second"), env: { SITE_HOST: HOST } }, /Another container is using these records\./, "A second container");
  await refusedStart({ records: volume("records-second"), socket, env: { SITE_HOST: HOST } }, /Another container is using the socket folder\./, "A second installation on the socket folder");
  check(setupState(app) === "closed", "The first container stopped answering when a second one tried.");
  // The same storage from a second installation: the records folder mounted by itself, and reached by a link.
  const own = volume("records-own");
  await refusedStart({ records: own, socket: volume("socket-own"), env: { SITE_HOST: HOST }, mounts: ["--mount", `type=volume,source=${records},target=/var/lib/site-studio/do,volume-subpath=do`] }, /\/var\/lib\/site-studio\/do is mounted by itself/, "The records folder of another volume mounted");
  const linked = volume("records-linked");
  onVolume(linked, `const fs = require("fs"); fs.symlinkSync("/mnt/other/do", "/v/do"); fs.chownSync("/v", 65532, 65532);`);
  await refusedStart({ records: linked, socket: volume("socket-linked"), env: { SITE_HOST: HOST }, mounts: ["--volume", `${records}:/mnt/other`] }, /Another container is using these records\./, "The records folder of another volume reached by a link");
  check(setupState(app) === "closed", "The first container stopped answering when its storage was asked for.");
  passed("a second installation cannot run on the first one's records folder");
  docker(["kill", app]);
  remove(app);
  const next = startApp({ records, socket, env: { SITE_HOST: HOST, DEPLOYMENT_KEY: KEY } });
  await healthy(next);
  check(setupState(next) === "closed", "The records were not there after the first container was killed.");
  passed("a second container is refused while the first runs, and takes over once it is gone");

  await checkStop(next, socket);
  remove(next);
  return { records, socket };
}

/** The exit code of a stop, and that a request in progress is answered first. */
async function checkStop(app, socket) {
  const client = `${RUN}-client`;
  containers.add(client);
  const script = `
    const body = JSON.stringify({ email: "nobody@example.test", password: "nothing-at-all" });
    const request = require("http").request({ socketPath: "/run/site-studio/app.sock", path: "/api/v1/session/sign-in", method: "POST",
      headers: { host: "${HOST}", origin: "http://${HOST}", "content-type": "application/json", "x-site-survey-design": "1", "content-length": String(Buffer.byteLength(body)) } },
      (response) => { response.resume(); response.on("end", () => console.log("answered " + response.statusCode)); });
    request.on("error", (error) => console.log("failed " + error.code));
    request.write(body.slice(0, 10), () => console.log("sent the first part"));
    setTimeout(() => request.end(body.slice(10)), ${4000 * PATIENCE});`;
  docker(["run", "--detach", "--name", client, ...PLATFORM, "--network", "none", "--volume", `${socket}:/run/site-studio`, "--entrypoint", "node", IMAGE, "-e", script]);
  await waitFor(client, "sending", () => logs(client).includes("sent the first part"), 30);
  await sleep(500);
  docker(["stop", "--time", "60", app]);
  await ended(client);
  check(logs(client).includes("answered 401"), `A request in progress at the stop was not answered: ${logs(client)}`);
  check(inspect(app).State.ExitCode === 0, `A stop during a request ended with ${inspect(app).State.ExitCode}.`);
  remove(client);
  // A stop before Node has its handler: the start is held back for some seconds, and the init process ends it.
  const slow = path.join(temporaryFolder(), "slow.cjs");
  writeFileSync(slow, `if (process.argv[1]?.endsWith("start.mjs")) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${8000 * PATIENCE});\n`);
  chmodSync(slow, 0o644);
  const early = startApp({ records: volume("records-early"), socket: volume("socket-early"), env: { SITE_HOST: HOST, NODE_OPTIONS: "--require=/mnt/slow.cjs" }, mounts: ["--volume", `${slow}:/mnt/slow.cjs:ro`] });
  await sleep(1000 * PATIENCE);
  docker(["stop", "--time", "30", early]);
  check(inspect(early).State.ExitCode !== 137 && codesIn(logs(early)).length === 0, `A stop at the very start was lost: exit ${inspect(early).State.ExitCode}.`);
  remove(early);
  docker(["start", app]);
  await healthy(app);
  const before = Date.now();
  docker(["stop", "--time", "60", app]);
  check(Date.now() - before < 15_000 * PATIENCE && inspect(app).State.ExitCode === 0, `A stop when idle ended with ${inspect(app).State.ExitCode} after ${Date.now() - before} ms.`);
  passed("a stop answers the request in progress first, and ends with exit code 0");
}

// ---------------------------------------------------------------------------------------------------------
// Whose records, the key, and every other refusal

async function checkRecords({ records, socket }) {
  const before = volumeState(records);
  const both = await refusedStart({ records, socket, env: { SITE_HOST: OTHER_HOST } }, /These records belong to a\.example\.test, and SITE_HOST is b\.example\.test\./, "Another host name");
  check(both.includes("SITE_HOST_BEFORE=a.example.test"), "The refusal does not say how to confirm a change of name.");
  await refusedStart({ records, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: "c.example.test" } }, /These records belong to a\.example\.test/, "A wrong earlier name");
  check(volumeState(records) === before, "A refused start changed the records volume.");

  // A change of name made without COMPOSE_PROJECT_NAME: a new volume, and the earlier name set.
  const other = volume("records-elsewhere");
  for (const earlier of [HOST, "unknown"]) {
    await refusedStart({ records: other, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: earlier } }, /No records (of a\.example\.test )?are here; nothing was changed\..*COMPOSE_PROJECT_NAME/, "An earlier name on a volume without records");
  }
  const left = onVolume(other, `process.stdout.write(require("fs").readdirSync("/v").join())`);
  check(left === "lock", `The refused start left on the new volume: ${left}`);
  passed("an earlier name on a volume without records is refused, with no code and nothing but the lock file");

  const renamed = startApp({ records, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: HOST, DEPLOYMENT_KEY: KEY } });
  await healthy(renamed);
  check(logs(renamed).includes(`The records of ${HOST} now belong to ${OTHER_HOST}. Now remove SITE_HOST_BEFORE.`), "The change of name was not said.");
  check(record(renamed) === `{"host":"${OTHER_HOST}","setUp":true}`, "The change of name lost the note that set-up was completed.");
  check(setupState(renamed) === "closed" && !logs(renamed).includes("DEPLOYMENT_KEY"), "The records, or their key, are not as before under the new name.");
  signIn(renamed);
  remove(renamed);

  onVolume(records, `require("fs").rmSync("/v/installation.json")`);
  const nameless = volumeState(records);
  await refusedStart({ records, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: HOST } }, /no installation\.json/, "Records without a name");
  check(volumeState(records) === nameless, "A refused start changed records without a name.");
  onVolume(records, `require("fs").writeFileSync("/v/installation.json", "{\\"ho")`);
  await refusedStart({ records, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: "unknown" } }, /cannot be read as a host name/, "A record half written");
  onVolume(records, `require("fs").rmSync("/v/installation.json")`);
  const adopted = startApp({ records, socket, env: { SITE_HOST: OTHER_HOST, SITE_HOST_BEFORE: "unknown", DEPLOYMENT_KEY: KEY } });
  await healthy(adopted);
  check(setupState(adopted) === "closed", "The adopted records hold no administrator.");
  remove(adopted);
  passed("another host name is refused with the files unchanged; a confirmed change keeps every record");

  // Records partly lost: the note stays, the runtime says that there is no administrator.
  for (const [label, damage] of [
    ["records-gone", `fs.rmSync("/v/do", { recursive: true }); fs.mkdirSync("/v/do"); fs.chownSync("/v/do", 65532, 65532);`],
    ["records-emptied", `for (const f of fs.readdirSync("/v/do", { recursive: true })) { const p = "/v/do/" + f; if (!fs.statSync(p).isFile()) continue; if (/-(wal|shm)$/.test(p)) fs.rmSync(p); else fs.truncateSync(p); }`],
  ]) {
    const lost = copyOfVolume(records, label);
    // Noted by a start that heard closed; the adopted records had lost the record that held the note.
    onVolume(lost, `const fs = require("fs"); if (!fs.readFileSync("/v/installation.json", "utf8").includes('"setUp":true')) process.exit(1); ${damage}`);
    const out = await refusedStart({ records: lost, socket, env: { SITE_HOST: OTHER_HOST } }, /records are missing from the volume/, `Records partly lost (${label})`, 90);
    check(!out.includes("Set-up code"), "A start on lost records named a code.");
  }
  passed("an installation that was set up and lost its records starts for nobody and prints no code");

  const env = (extra) => ({ SITE_HOST: OTHER_HOST, ...extra });
  const keyed = async (variables, line, what) => {
    const app = startApp({ records, socket, env: env(variables) });
    await healthy(app);
    await waitFor(app, what, () => logs(app).includes(line), 20);
    check(!logs(app).includes(KEY) && !logs(app).includes(KEY_2), "The output holds a deployment key.");
    remove(app);
  };
  await keyed({}, "No DEPLOYMENT_KEY is set, so two-step verification and email are not available. To make a key: openssl rand", "a start without a key");
  await keyed({ DEPLOYMENT_KEY: KEY_2 }, "DEPLOYMENT_KEY is not the key that these records were saved with.", "a start with another key");
  const bad = `${KEY_2.slice(1)}`;
  secrets.add(bad);
  const output = await refusedStart({ records, socket, env: env({ DEPLOYMENT_KEY: bad }) }, /DEPLOYMENT_KEY is not a deployment key\./, "A key of a wrong form");
  check(!output.includes(bad.slice(0, 16)), "The refusal holds the key's value.");
  passed("without a key or with another one the start says so and goes on; a key of a wrong form is refused");
}

async function checkRefusals() {
  const env = { SITE_HOST: HOST };
  const socket = volume("socket-refusals");
  const fresh = volume("records-refusals");
  await refusedStart({ records: fresh, socket, env: {} }, /SITE_HOST: it is not set/, "No host name");
  await refusedStart({ records: fresh, socket, env: { SITE_HOST: "https://a.example.test" } }, /SITE_HOST: give the name alone/, "A host name with a scheme");
  await refusedStart({ records: fresh, socket, env: { SITE_HOST: "unknown" } }, /SITE_HOST: the word unknown/, "The word unknown as host name");
  await refusedStart({ records: null, socket, env }, /No volume is mounted at \/var\/lib\/site-studio/, "No records volume");
  await refusedStart({ records: fresh, socket, env, memory: [] }, /\/tmp cannot be written \(EROFS\)/, "No memory folder at /tmp");
  const piped = volume("records-pipe");
  docker(["run", "--rm", ...PLATFORM, "--network", "none", "--user", "0", "--volume", `${piped}:/v`, "--entrypoint", "sh", IMAGE, "-c", "mkfifo /v/lock && chown 65532:65532 /v /v/lock"]);
  await refusedStart({ records: piped, socket, env }, /The file lock on the records volume is not a plain file\./, "A lock that is a pipe", 30);
  passed("no records volume, no /tmp and a lock that is a pipe end the start with their lines");

  const folder = temporaryFolder();
  const mounted = (name, text, mode = 0o644) => {
    const file = path.join(folder, name);
    writeFileSync(file, text);
    chmodSync(file, mode);
    return file;
  };
  const worker = (file) => ["--volume", `${file}:/app/dist/worker/index.js:ro`];
  await refusedStart({ records: fresh, socket, env, mounts: worker(mounted("acceptance.js", 'export default {}; // "/api/v1/acceptance/seed"\n')) }, /holds a route for acceptance tests/, "An acceptance bundle");
  await refusedStart({ records: fresh, socket, env, mounts: worker(mounted("unreadable.js", "export default {};\n", 0o000)) }, /bundle in the image cannot be read/, "An unreadable bundle");
  check(volumeState(fresh) === "", "A start refused for its settings or bundle touched the records volume.");
  const refused = build(`${RUN}:acceptance`, ["--build-context", `bundle=${bundleFolder((text) => `${text}\n// "/api/v1/acceptance/seed"\n`)}`], true);
  check(refused.status !== 0 && refused.output.includes("holds a route for acceptance tests"), "The build took an acceptance bundle.");
  passed("an acceptance bundle and one that cannot be read are refused at the start, and the former at the build");

  // Volumes that cannot be used. A new named volume takes the image's owner when first mounted, unless it
  // already holds a file.
  const unreadable = volume("records-unreadable");
  onVolume(unreadable, `const fs = require("fs"); fs.writeFileSync("/v/kept", "x"); fs.chmodSync("/v", 0o700);`);
  const full = volume("records-full", ["--driver", "local", "--opt", "type=tmpfs", "--opt", "device=tmpfs", "--opt", "o=size=512k,uid=65532,gid=65532,mode=0700"]);
  const used = volume("records-used");
  const usedSocket = volume("socket-used");
  const first = startApp({ records: used, socket: usedSocket, env });
  await healthy(first);
  remove(first);
  const before = volumeState(used);
  const cannot = (what, code) => new RegExp(`The ${what} cannot be used \\(${code}\\)\\.`);
  await refusedStart({ records: { name: used, readOnly: true }, socket, env }, cannot("records volume", "EROFS"), "A read-only records volume");
  check(volumeState(used) === before, "A read-only volume was changed.");
  await refusedStart({ records: unreadable, socket, env }, cannot("records volume", "EACCES"), "An unreadable records volume");
  await refusedStart({ records: full, socket, env }, cannot("records volume", "ENOSPC"), "A full records volume");
  await refusedStart({ records: used, socket: { name: usedSocket, readOnly: true }, env }, cannot("socket folder", "EROFS"), "A read-only socket folder");
  check(volumeState(used) === before, "A refused start changed the records.");
  passed("a read-only, unreadable or full volume ends the start with its line and no code");

  // Whether set-up is open cannot be learnt.
  const config = ["--volume", `${mounted("broken.capnp", "this is no configuration\n")}:/app/deploy/selfhost/config.capnp:ro`];
  await refusedStart({ records: fresh, socket, env, mounts: config }, /The server ended before it said whether set-up is open, so there is no set-up code\./, "A runtime that ends at once");
  const stub = 'export class Installation {}\nexport class ProjectRoom {}\nexport default { fetch: () => new Response("no", { status: 500 }) };\n';
  const failing = await refusedStart({ records: fresh, socket, env, mounts: worker(mounted("failing.js", stub)) }, /The server did not say within 60 seconds whether set-up is open/, "A state route that answers 500", 90);
  check(failing.split("\n").length < 500, `A start whose state route fails logged ${failing.split("\n").length} lines.`);
  passed("a runtime that ends at once, or never says open or closed, gives no code and exit code 1");
}

// ---------------------------------------------------------------------------------------------------------

async function start() {
  const mark = plant();
  build(IMAGE);
  passed("the image was built");
  checkImage(mark);
  const used = await checkCode();
  await checkRecords(used);
  await checkRefusals();
}

/** What the groups in selfhost-https.mjs and selfhost-settings.mjs use of this file. The bundle's folder is made
 *  absolute: Compose reads a relative one from the folder of its project, not from here. */
const kit = { RUN, check, fail, passed, sleep, docker, hidden, secrets, containers, volumes, images, temporaryFolder, site, root, PLATFORM, BUNDLE_FOLDER: process.env.SELFHOST_BUNDLE && path.resolve(process.env.SELFHOST_BUNDLE), PATIENCE, CODE_LINE, ADMIN };

const GROUPS = { start, https: () => checkHttps(kit), settings: () => checkSettings(kit) };

function cleanUp() {
  for (const name of containers) docker(["rm", "--force", name], { mayFail: true });
  for (const name of volumes) docker(["volume", "rm", "--force", name], { mayFail: true });
  for (const tag of images) docker(["image", "rm", "--force", tag], { mayFail: true });
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
  for (const file of planted) rmSync(file, { force: true });
}

async function main(asked) {
  const groups = asked.length > 0 ? asked : Object.keys(GROUPS);
  const unknown = groups.filter((group) => !Object.hasOwn(GROUPS, group));
  if (unknown.length > 0) {
    console.error(`No group ${unknown.join(", ")}. The groups are: ${Object.keys(GROUPS).join(", ")}.`);
    process.exit(2);
  }
  const began = Date.now();
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      cleanUp();
      process.exit(1);
    });
  }
  try {
    for (const group of groups) await GROUPS[group]();
    console.log(`The self-hosted image check passed (${Math.round((Date.now() - began) / 1000)} s).`);
  } catch (error) {
    // Never an error's own text as it stands: it may quote what a command was given.
    console.error(`The self-hosted image check failed: ${hidden(error instanceof CheckFailure ? error.message : (error?.stack ?? error))}`);
    process.exitCode = 1;
  } finally {
    cleanUp();
  }
}

await main(process.argv.slice(2));
