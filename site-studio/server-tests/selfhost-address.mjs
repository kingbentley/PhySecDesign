#!/usr/bin/env node
// The standing check of the client's address self-hosted (story 1.19, spec 1; D-11): the built bundle under
// workerd, on a temporary copy of deploy/selfhost/config.capnp. Run `npm run build` first, then
// `npm run smoke:selfhost-address`.
//
// What it shows, each time by signing in and reading the address My account gives that session, with a made-up
// CF-Connecting-IP and X-Forwarded-For on every request:
// - as delivered, it is the connection's own address, over IPv4 and over IPv6;
// - through a proxy on this machine that is not listed in TRUSTED_PROXIES, it is the proxy's address;
// - through the same proxy once listed, it is the address the proxy saw its client at;
// - a client that goes to the server directly is shown at its own address, also with that list;
// - the sign-in limit for an address counts by it: failed sign-ins through the listed proxy, each with another
//   email and other made-up headers, make the client wait, also directly and with the right password, while
//   another address signs in.
// What it does not show: a real web server as the proxy, Docker's network, or a Unix socket.
//
// Nothing leaves this machine: every address is a loopback one (127.0.0.1 to 127.0.0.3, ::1), and no email
// service is set up. The IPv6 row is left out, with a line that says so, where the machine has no ::1.
//
// Secrets are made for the run and held in memory. The set-up code and the deployment key reach workerd in its
// environment only. workerd's output is held in memory, never printed, and searched for every secret at the
// end. A failure prints the row, what was seen in fixed words, and the `event` names of the log.
//
// The temporary configurations stand beside config.capnp, so that its `embed` paths still resolve, under names
// git ignores (`.smoke-*.capnp`). They and the storage folder are deleted at the end, after a failure and after
// Ctrl+C.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as workerd from "workerd";
import { withBinding } from "./selfhost-network.mjs";

// The workerd package is CommonJS; its binary path is the `default` export of module.exports.
const workerdBinary = typeof workerd.default === "string" ? workerd.default : workerd.default.default;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const selfhost = path.join(root, "deploy", "selfhost");
const client = path.join(root, "dist", "client");

/** One password hash can take a few seconds on a slow runner. */
const REQUEST_TIMEOUT_MS = 30_000;
/** The failures that start an address's wait, as the sign-in store counts them, and its two refusals. */
const ADDRESS_FREE_FAILURES = Number(/^export const ADDRESS_FREE_FAILURES = (\d+);/m.exec(readFileSync(path.join(root, "shared", "signin.ts"), "utf8"))?.[1]);
const WRONG = "401 signin_failed";
const WAIT = "429 signin_wait";
const START_TIMEOUT_MS = 20_000;

const SERVER = "127.0.0.1";
const PROXY = "127.0.0.2";
const CLIENT = "127.0.0.3";
const IPV6 = "::1";
/** What a request claims unless it claims something else; nothing may show either. */
const FORGED = { "CF-Connecting-IP": "203.0.113.66", "X-Forwarded-For": "203.0.113.67" };
/** The addresses a failure may print; any other is called "another address". */
const KNOWN = [SERVER, PROXY, CLIENT, IPV6, ...Object.values(FORGED)];

/** A check that did not hold. Its message is fixed words, known addresses, codes and counts only. */
class CheckFailure extends Error {}

/** Everything made or received in this run that the log must not hold, with the name printed if it does. */
const secrets = new Map();
const secret = (what, value) => {
  secrets.set(value, what);
  return value;
};
const madeUp = (bytes) => randomBytes(bytes).toString("hex");

const setupCode = secret("the set-up code", madeUp(18));
const deploymentKey = secret("the deployment key", randomBytes(32).toString("base64url"));
const email = secret("the administrator's address", `admin-${madeUp(8)}@example.test`);
const password = secret("the administrator's password", madeUp(16));

/** What has to be undone. */
const made = { files: new Set(), folders: new Set(), running: new Set(), proxies: new Set() };
const outputs = [];
const LEFT_BEHIND = "Self-hosted address check failed: a temporary file, folder or process could not be removed.";
/** The row under way, for a failure. */
let row = "the start";
let stopping = false;
let cleaned = null;
let storage = "";
let port = 0;

process.once("exit", () => {
  for (const child of made.running) child.kill("SIGKILL");
  for (const one of [...made.files, ...made.folders]) deleted(one);
});
for (const name of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) {
  process.on(name, () => {
    if (stopping) return;
    stopping = true;
    console.error("Interrupted: cleaning up.");
    cleanUp().then((clean) => {
      if (!clean) console.error(LEFT_BEHIND);
      process.exit(130);
    });
  });
}

async function main() {
  try {
    await prepare();
    await asDelivered();
    await overIpv6();
    await behindTheProxy();
    await theLimit();
    row = "the log holds no secret";
    searchForSecrets();
    console.log(`ok: ${row}: the output of ${outputs.length} processes holds none of ${secrets.size} secret values`);
  } catch (error) {
    if (!stopping) {
      console.error(`Self-hosted address check failed at "${row}": ${describe(error)}`);
      process.exitCode = 1;
    }
  }
  if (stopping) return;
  if (!(await cleanUp())) {
    console.error(LEFT_BEHIND);
    process.exitCode = 1;
  }
  if (!process.exitCode) console.log("Self-hosted address check passed.");
}

/** An unexpected error's message may quote what it was given, so only its kind and place are shown. */
function describe(error) {
  if (error instanceof CheckFailure) return error.message;
  const frames = String(error?.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line));
  return [`unexpected ${error?.name ?? "error"}${typeof error?.code === "string" ? ` ${error.code}` : ""}`, ...frames.slice(0, 5)].join("\n");
}

function fail(message) {
  throw new CheckFailure(message);
}

// --- The rows.

async function prepare() {
  for (const file of [path.join(root, "dist", "worker", "index.js"), path.join(client, "index.html")]) {
    if (!existsSync(file)) fail(`missing ${path.relative(root, file)}. Run npm run build first.`);
  }
  const { version } = JSON.parse(readFileSync(path.join(root, "node_modules", "workerd", "package.json"), "utf8"));
  console.log(`Self-hosted address check on ${process.platform} ${process.arch}, workerd ${version}.`);
  storage = mkdtempSync(path.join(tmpdir(), "site-studio-smoke-"));
  made.folders.add(storage);
  port = await freePort(SERVER);
}

async function asDelivered() {
  row = "as delivered";
  const direct = { host: SERVER, port, localAddress: CLIENT };
  await withServer(configuration(""), SERVER, async () => {
    const body = { code: setupCode, installationName: "Address Check", name: "Address Check Administrator", email, password };
    need(await send(direct, "/api/v1/setup", { body }), "set-up");
    await expectShown("as delivered, directly", direct, CLIENT);
    await throughProxy(async (proxy) => expectShown("through a proxy that is not listed", proxy, PROXY));
  });
}

async function overIpv6() {
  row = "as delivered, over IPv6";
  let free;
  try {
    free = await freePort(IPV6);
  } catch (error) {
    if (!["EADDRNOTAVAIL", "EAFNOSUPPORT"].includes(error?.code)) throw error;
    console.log(`skipped: ${row}: this machine has no IPv6 loopback address`);
    return;
  }
  await withServer(configuration(""), IPV6, () => expectShown(row, { host: IPV6, port: free }, IPV6), free);
}

async function behindTheProxy() {
  row = "with the proxy listed";
  await withServer(configuration(`${PROXY}/32`), SERVER, async () => {
    await throughProxy(async (proxy) => expectShown("through a listed proxy", proxy, CLIENT));
    await expectShown("directly, with the same list", { host: SERVER, port, localAddress: CLIENT }, CLIENT);
  });
}

/** Last, because the client's address then waits. */
async function theLimit() {
  row = "the sign-in limit";
  if (!(ADDRESS_FREE_FAILURES > 0)) fail("shared/signin.ts does not give the number of failures before a wait.");
  const direct = { host: SERVER, port, localAddress: CLIENT };
  let claims = 0;
  /** Other made-up addresses each time, in the ranges kept for examples. */
  const otherClaims = () => ({ "CF-Connecting-IP": `198.51.100.${(claims += 1)}`, "X-Forwarded-For": `192.0.2.${claims}` });
  const tryUnknown = (way) => send(way, "/api/v1/session/sign-in", { body: { email: secret("an unknown email", `nobody-${madeUp(8)}@example.test`), password: secret("a wrong password", madeUp(16)) }, claimed: otherClaims() });
  const expectAnswer = (what, answer, expected) => {
    if (answerWords(answer) !== expected) fail(`${what} answered ${answerWords(answer)}, not ${expected}.`);
  };
  await withServer(configuration(`${PROXY}/32`), SERVER, async () => {
    await throughProxy(async (proxy) => {
      for (let count = 1; count <= ADDRESS_FREE_FAILURES; count += 1) expectAnswer(`failed sign-in ${count}`, await tryUnknown(proxy), WRONG);
    });
    expectAnswer("the next try, directly", await tryUnknown(direct), WAIT);
    expectAnswer("the right password, directly", await send(direct, "/api/v1/session/sign-in", { body: { email, password }, claimed: otherClaims() }), WAIT);
    console.log(`ok: ${row}: after ${ADDRESS_FREE_FAILURES} failures through the proxy, ${CLIENT} waits, also directly and with the right password`);
    await expectShown("the sign-in limit, another address", { host: SERVER, port, localAddress: SERVER }, SERVER);
  });
}

/** Signs in by `way` and checks the address My account, read the same way, shows for that session. */
async function expectShown(name, way, expected) {
  row = name;
  const signedIn = await send(way, "/api/v1/session/sign-in", { body: { email, password } });
  need(signedIn, "the sign-in");
  const pairs = signedIn.cookies.map((line) => line.split(";")[0]);
  for (const pair of pairs) if (pair.length > pair.indexOf("=") + 8) secret("a cookie", pair.slice(pair.indexOf("=") + 1));
  const account = need(await send(way, "/api/v1/account", { cookie: pairs.join("; ") }), "the account read");
  const shown = account?.sessions?.find(({ current }) => current === true)?.address;
  if (shown !== expected) fail(`the session shows ${shown === null ? "no address" : KNOWN.includes(shown) ? shown : "another address"}, not ${expected}.`);
  console.log(`ok: ${row}: the session shows ${expected}`);
}

// --- Requests, as the app sends them, with the made-up headers on each.

/** `way` is the host and port to connect to and, if given, the address to connect from. */
function send(way, route, { body, cookie, claimed = FORGED } = {}) {
  // The address the installation knows itself by, whichever way the request goes.
  const host = `${SERVER}:${port}`;
  const text = body && JSON.stringify(body);
  const headers = {
    host,
    origin: `http://${host}`,
    "x-site-survey-design": "1",
    ...claimed,
    ...(text ? { "content-type": "application/json", "content-length": Buffer.byteLength(text) } : {}),
    ...(cookie ? { cookie } : {}),
  };
  return new Promise((resolve, reject) => {
    const outgoing = httpRequest({ ...way, path: route, method: text ? "POST" : "GET", headers, agent: false, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) }, (answer) => {
      const chunks = [];
      answer.on("data", (chunk) => chunks.push(chunk));
      answer.once("error", reject);
      answer.once("end", () => resolve({ status: answer.statusCode, body: parsed(Buffer.concat(chunks).toString("utf8")), cookies: answer.headers["set-cookie"] ?? [] }));
    });
    outgoing.once("error", reject);
    outgoing.end(text);
  });
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const answerWords = ({ status, body }) => `${status}${/^[a-z_]{1,60}$/.test(body?.error?.code ?? "") ? ` ${body.error.code}` : ""}`;

function need(answer, what) {
  if (answer.status !== 200) fail(`${what} answered ${answerWords(answer)}.`);
  return answer.body;
}

/**
 * Runs `work` with a forwarding proxy that connects to the server from PROXY and, as web servers do, adds the
 * address it saw its client at to the end of X-Forwarded-For. `work` gets the way through it, from CLIENT.
 */
async function throughProxy(work) {
  const proxy = createServer((incoming, outgoing) => {
    const headers = { ...incoming.headers, "x-forwarded-for": `${incoming.headers["x-forwarded-for"]}, ${incoming.socket.remoteAddress}` };
    const onward = httpRequest({ host: SERVER, port, localAddress: PROXY, path: incoming.url, method: incoming.method, headers, agent: false }, (answer) => {
      outgoing.writeHead(answer.statusCode, answer.headers);
      answer.pipe(outgoing);
    });
    onward.once("error", () => outgoing.destroy());
    incoming.pipe(onward);
  });
  await listening(proxy, SERVER);
  made.proxies.add(proxy);
  try {
    return await work({ host: SERVER, port: proxy.address().port, localAddress: CLIENT });
  } finally {
    await closed(proxy);
    made.proxies.delete(proxy);
  }
}

// --- workerd.

/** config.capnp with `proxies` as its list and the set-up code from the environment, as the key is. */
function configuration(proxies) {
  const text = readFileSync(path.join(selfhost, "config.capnp"), "utf8");
  const line = '(name = "TRUSTED_PROXIES", text = "")';
  if (text.split(line).length !== 2) fail("config.capnp does not hold the empty TRUSTED_PROXIES line once.");
  return withBinding(text.replace(line, `(name = "TRUSTED_PROXIES", text = "${proxies}")`), '(name = "SETUP_CODE", fromEnvironment = "SETUP_CODE")');
}

let configurations = 0;

/** Runs `work` with workerd on `text`, listening on `address`, and the run's storage, then ends it. */
async function withServer(text, address, work, at = port) {
  if (stopping) fail("interrupted.");
  const config = path.join(selfhost, `.smoke-${process.pid}-${(configurations += 1)}.capnp`);
  made.files.add(config);
  writeFileSync(config, text, { mode: 0o600 });
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !["DEPLOYMENT_KEY", "SETUP_CODE"].includes(name.toUpperCase())));
  const written = address.includes(":") ? `[${address}]` : address;
  const child = spawn(
    workerdBinary,
    ["serve", config, "--directory-path", `do-storage=${storage}`, "--directory-path", `assets=${client}`, "--socket-addr", `http=${written}:${at}`],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...env, DEPLOYMENT_KEY: deploymentKey, SETUP_CODE: setupCode }, windowsHide: true },
  );
  made.running.add(child);
  // Each stream kept apart, so a chunk of one never lands inside a line of the other.
  const held = { out: "", err: "" };
  child.stdout.setEncoding("utf8").on("data", (chunk) => (held.out += chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => (held.err += chunk));
  let ended = null;
  const exit = new Promise((resolve) => {
    const end = (how) => {
      ended ??= how;
      made.running.delete(child);
      resolve();
    };
    // `close` comes after the output streams have ended, so the output is complete.
    child.once("close", (code, signal) => end(signal ? `signal ${signal}` : `exit code ${code}`));
    child.once("error", (error) => end(`start error ${error?.code ?? "unknown"}`));
  });
  let passed = false;
  try {
    await untilAnswering({ host: address, port: at }, () => ended);
    await work();
    passed = true;
  } catch (error) {
    // A workerd that is gone explains whatever else the row saw; its end can be seen a moment later.
    await Promise.race([exit, pause(250)]);
    if (ended !== null && !stopping) fail(`workerd ended by itself (${ended}).`);
    throw error;
  } finally {
    if (ended === null) child.kill("SIGTERM");
    const late = setTimeout(() => child.kill("SIGKILL"), 5_000);
    await exit;
    clearTimeout(late);
    outputs.push(`${held.out}\n${held.err}`);
    deleted(config);
    if (!passed && !stopping) console.error(`workerd's log events: ${events(outputs.at(-1)).join(", ") || "none"}`);
  }
}

async function untilAnswering(way, ended) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (ended() !== null) fail(`workerd ended before it answered (${ended()}).`);
    try {
      if ((await send(way, "/api/v1/status")).status === 200) return;
    } catch {
      // Not listening yet.
    }
    await pause(100);
  }
  fail(`workerd did not answer within ${START_TIMEOUT_MS / 1_000} seconds.`);
}

/** The `event` names of the log lines that are JSON objects. */
function events(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    const name = parsed(line.trim())?.event;
    return typeof name === "string" && /^[a-z_]{1,60}$/.test(name) ? [name] : [];
  });
}

function searchForSecrets() {
  const found = new Set([...secrets].filter(([value]) => outputs.some((output) => output.includes(value))).map(([, what]) => what));
  if (found.size > 0) fail(`workerd's output holds ${[...found].join(", ")}.`);
}

// --- Small things.

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function listening(server, address) {
  return new Promise((resolve, reject) => server.once("error", reject).listen(0, address, resolve));
}

function closed(server) {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
}

async function freePort(address) {
  const probe = createServer();
  await listening(probe, address);
  const free = probe.address().port;
  await closed(probe);
  return free;
}

/** Deletes a file or folder if it can: cleanUp's last look reports what is left, so no error leaves here. */
function deleted(one) {
  try {
    rmSync(one, { recursive: true, force: true });
  } catch {
    // Windows may still hold it.
  }
}

/** Ends what runs and deletes what was made, once. Answers whether nothing is left. */
function cleanUp() {
  cleaned ??= (async () => {
    const ending = [...made.running].map((child) => new Promise((resolve) => {
      child.once("close", resolve);
      child.kill("SIGKILL");
    }));
    await Promise.race([Promise.all(ending), pause(5_000)]);
    for (const proxy of made.proxies) await closed(proxy);
    // Windows may hold a file for a moment after its process ended.
    for (const one of [...made.files, ...made.folders]) await rm(one, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
    return made.running.size === 0 && ![...made.files, ...made.folders].some((one) => existsSync(one));
  })();
  return cleaned;
}

await main();
