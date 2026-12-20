#!/usr/bin/env node
// The standing check of self-hosted email (story 1.18, spec 5; D-16, D-20): the built bundle under workerd, on a
// temporary copy of deploy/selfhost/config.capnp, against the server tests' own stand-ins on this machine. Run
// `npm run build` first, then `npm run smoke:selfhost-email`. It needs `openssl`, as the server tests do.
//
// What it shows, the mail server's rows for both forms of encryption but "Forgot password", which uses encryption
// from the start only:
// - as delivered, the private mail server is not reached, and the settings read names the host `selfhost`;
// - with the block of config.capnp turned on (selfhost-network.mjs: its markers, this run's address and
//   authority in place of the examples), a message arrives there, signed in;
// - without the block's certificate line, with a certificate for another name, and with one of a second
//   authority, the secure connection fails and workerd's log holds the reason;
// - another private address than the one allowed is not reached;
// - "Forgot password" through the stand-in HTTP service, also with workerd killed between the request and the
//   send, and through the private mail server with such a stop: each message arrives once and its link works.
// What it does not show: that with the block on, public addresses are still reached and the usual authorities
// still trusted. Nothing here connects to either; host-config.test.ts holds those two lines, as text only.
// Two observations are printed and never fail the run: whether a connection is still open at the mail server
// after a failed start of encryption, and (observeOwnAddress) the same checks on a private address of this machine's own.
//
// Nothing leaves this machine. With the block on, public addresses are open, and the server sends to the real
// service when it does not accept its EMAIL_STAND_IN, so that binding is checked before every start, and the
// service key is made up. Every mail host is localhost, 127.0.0.1, 127.0.0.2 or this machine's own address.
//
// Secrets are made for the run and held in memory. The set-up code and the deployment key reach workerd in its
// environment only. workerd's output is held in memory, never printed, and searched for every secret whenever a
// process has ended, and all of it again at the end, for what was learned later. A failure prints the row, what
// was seen in fixed words, and the `event` names of the log.
//
// The temporary files stand beside config.capnp, so that its `embed` paths still resolve, under names git
// ignores (`.smoke-*.capnp`, the certificate too). They and the storage folders are deleted at the end, after a
// failure and after Ctrl+C.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { connect, createServer, isIPv4 } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as workerd from "workerd";
import startEmailStandIn, { PORT_VARIABLE } from "./email-stand-in.mjs";
import { withAddress, withBinding, withBlock, withCertificate, withoutCertificate } from "./selfhost-network.mjs";
import startMailServer, { SMTP_PORTS_VARIABLE } from "./smtp-stand-in.mjs";
import { trustedAuthority } from "./test-certificates.mjs";

// The workerd package is CommonJS; its binary path is the `default` export of module.exports.
const workerdBinary = typeof workerd.default === "string" ? workerd.default : workerd.default.default;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const selfhost = path.join(root, "deploy", "selfhost");
const client = path.join(root, "dist", "client");
/** The private address to look at besides the loopback ones, by hand; on Linux in CI one is looked for. */
const OWN_ADDRESS_VARIABLE = "SELFHOST_EMAIL_OWN_ADDRESS";

const REQUEST_TIMEOUT_MS = 5_000;
/** One password hash can take a few seconds on a slow runner. */
const HASH_TIMEOUT_MS = 30_000;
/** The product's own limit on a send is 50 seconds (D-10). */
const SEND_TIMEOUT_MS = 60_000;
const ARRIVAL_LIMIT_MS = 20_000;
/** How long a second message is waited for; the job looks again one second after a run. */
const ONCE_MS = 4_000;

/** Both forms of encryption, each with the name it calls the mail server by; the good certificate names both. */
const FORMS = [
  { form: "tls", words: "from the start", named: { host: "127.0.0.1" } },
  { form: "starttls", words: "STARTTLS", named: { host: "localhost" } },
];
const BY_NUMBER = { host: "127.0.0.1" };
const OTHER_NUMBER = { host: "127.0.0.2" };
/**
 * Each reason for a refused certificate as workerd's log words it. The first differs by system (seen with
 * 1.20261117.1): `NotValidForName` on Windows; on Linux `certificate not valid for name "‹host›"; certificate is
 * only valid for …`.
 */
const REASONS = { NotValidForName: ["NotValidForName", "certificate not valid for name"], UnknownIssuer: ["UnknownIssuer"] };
/** The words of `reason` that a log holds, or undefined. */
const wordsFor = (reason, log) => REASONS[reason].find((words) => log.includes(words));
const OUTCOMES = ["accepted", "unconfirmed", "refused", "not_reached", "secure_failed", "no_secure", "sign_in_not_offered", "not_smtp", "connection_lost", "timed_out"];
const STEPS = ["greeting", "hello", "sign_in", "sender", "recipient", "data", "message", "connect", "secure", "reply", "whole"];

/** A check that did not hold. Its message is fixed words, outcomes, codes and counts only. */
class CheckFailure extends Error {}

/** Everything made or received in this run that the log must not hold, with the name printed if it does. */
const secrets = new Map();
const secret = (what, value) => {
  secrets.set(value, what);
  return value;
};
const base64 = (text) => Buffer.from(text, "utf8").toString("base64");
const madeUp = (bytes = 24) => randomBytes(bytes).toString("hex");

const setupCode = secret("the set-up code", madeUp(18));
const deploymentKey = secret("the deployment key", randomBytes(32).toString("base64url"));

/** What has to be undone. */
const made = { files: new Set(), folders: new Set(), running: new Set(), standIns: [] };
/** The output of every process, for the last search. */
const outputs = [];
const LEFT_BEHIND = "Self-hosted email check failed: a temporary file, folder or process could not be removed.";
/** The row under way, for a failure. */
let row = "the start";
let stopping = false;
let cleaned = null;

const mail = {};
let emailStandIn = "";
let base = "";
let port = 0;

process.once("exit", () => {
  for (const child of made.running) child.kill("SIGKILL");
  for (const file of made.files) deleted(file);
  for (const folder of made.folders) deleted(folder);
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
    await withoutItsCertificate();
    await withTheBlock();
    await throughTheHttpService();
    await throughTheMailServer();
    await observeOwnAddress();
    row = "the log holds no secret";
    for (const output of outputs) searchForSecrets(output);
    say(`the output of ${outputs.length} processes holds none of ${secrets.size} secret values`);
  } catch (error) {
    if (!stopping) {
      console.error(`Self-hosted email check failed at "${row}": ${describe(error)}`);
      process.exitCode = 1;
    }
  }
  if (stopping) return;
  if (!(await cleanUp())) {
    console.error(LEFT_BEHIND);
    process.exitCode = 1;
  }
  if (!process.exitCode) console.log("Self-hosted email check passed.");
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

function say(seen) {
  console.log(`ok: ${row}: ${seen}`);
}

// --- The rows.

async function prepare() {
  for (const file of [path.join(root, "dist", "worker", "index.js"), path.join(client, "index.html")]) {
    if (!existsSync(file)) fail(`missing ${path.relative(root, file)}. Run npm run build first.`);
  }
  // Read once here, so that a block that cannot be turned on stops the run before anything is started.
  try {
    blockOn();
  } catch (error) {
    // These texts are selfhost-network.mjs's own: a marker or a line's name, and a count.
    fail(error.message);
  }
  const { version } = JSON.parse(readFileSync(path.join(root, "node_modules", "workerd", "package.json"), "utf8"));
  console.log(`Self-hosted email check on ${process.platform} ${process.arch}, workerd ${version}.`);

  const ports = await freePorts(5);
  port = ports[0];
  base = `http://127.0.0.1:${port}`;
  emailStandIn = `http://127.0.0.1:${ports[1]}`;
  mail.control = `http://127.0.0.1:${ports[2]}`;
  process.env[PORT_VARIABLE] = String(ports[1]);
  process.env[SMTP_PORTS_VARIABLE] = ports.slice(2).join(",");
  let authority;
  try {
    authority = trustedAuthority();
  } catch {
    fail("the certificates for this run could not be made. That needs `openssl`, on the PATH or beside Git for Windows.");
  }
  mail.authority = `.smoke-${process.pid}-authority.capnp`;
  const copy = path.join(selfhost, mail.authority);
  made.files.add(copy);
  copyFileSync(authority, copy);
  made.standIns.push(await startMailServer());
  made.standIns.push(await startEmailStandIn());
}

/** Row "As delivered" (criterion 5), and the settings read's word for the host. */
async function asDelivered() {
  row = "as delivered";
  const it = newInstallation();
  await withServer(it, delivered(), async () => {
    await setUp(it);
    const settings = await readSettings(it);
    if (settings.host !== "selfhost") fail("the settings read does not name the host as selfhost.");
    say("the settings read names the host selfhost");
  });
  await expectEachNotReached("as delivered", it, delivered(), BY_NUMBER);
}

/**
 * Not reached, by either form, each in a process of its own: the runtime logs a refused address once only, and a
 * second attempt in the same process adds no line (seen with workerd 1.20261117.1). The session outlives the restarts.
 */
async function expectEachNotReached(what, it, text, named) {
  for (const form of FORMS) {
    row = `${what}, ${form.words}`;
    await withServer(it, text, (server) => expectNotReached(server, it, form, named));
  }
}

/** Row "The block without the certificate": the address alone is not enough. */
async function withoutItsCertificate() {
  const it = newInstallation();
  row = "the block without the certificate";
  await withServer(it, withoutCertificate(blockOn()), async (server) => {
    await setUp(it);
    for (const form of FORMS) {
      row = `the block without the certificate, ${form.words}`;
      await expectRefusedCertificate(server, it, form, "good", "UnknownIssuer");
    }
  });
}

/** Rows "With the block" (4, 14), "The log holds the reason" (15) and "The narrow address", and two extras. */
async function withTheBlock() {
  const it = newInstallation();
  row = "with the block";
  await withServer(it, blockOn(), async (server) => {
    await setUp(it);
    for (const form of FORMS) {
      row = `with the block, ${form.words}`;
      await expectDelivered(server, it, form);
      row = `a certificate for another name, ${form.words}`;
      const listener = await expectRefusedCertificate(server, it, form, "other", "NotValidForName");
      await observeConnection(listener);
      row = `a certificate of a second authority, ${form.words}`;
      await expectRefusedCertificate(server, it, form, "untrusted", "UnknownIssuer");
      row = `closed while securing, ${form.words}`;
      const closing = await listen({ form: form.form, rules: { secured: { close: true } } });
      await expectOutcome(server, it, { ...form.named, port: closing, encryption: form.form }, "connection_lost", "secure");
      await expectNoSignIn(closing);
      say("connection_lost at secure, no sign-in sent");
    }
  });
  await expectEachNotReached("the narrow address", it, blockOn(), OTHER_NUMBER);
}

/** Row "HTTP service": "Forgot password" through the stand-in service, and again with a stop before the send. */
async function throughTheHttpService() {
  const it = newInstallation();
  const key = secret("the service key", `re_${madeUp()}`);
  row = "HTTP service";
  await withServer(it, blockOn(), async () => {
    await setUp(it);
    const version = await saveEmail(it, { service: "resend", sender: it.sender, key });
    const test = await sendTest(it, version);
    if (test.outcome !== "accepted") fail(`the test message ended as ${resultWords(test)}, not accepted.`);
    await waitFor("the test message at the stand-in service", async () => (await serviceMessages(it)).length === 1);
    if ((await serviceMessages(it))[0].headers.authorization !== `Bearer ${key}`) fail("the stand-in service did not get the saved key.");
    await forgot(it);
    await expectOneReset(it, serviceMessages, 1);
    say("a reset message arrived once, and its link works");
  });
  row = "HTTP service, a stop between request and send";
  await forgotWithStop(it, serviceMessages, async () => 0);
}

/** Row "SMTP job": "Forgot password" through the private mail server, with a stop before the send. */
async function throughTheMailServer() {
  const it = newInstallation();
  const listener = await listen({ form: "tls" });
  row = "SMTP job";
  await withServer(it, blockOn(), async (server) => {
    await setUp(it);
    await expectOutcome(server, it, { ...BY_NUMBER, port: listener, encryption: "tls" }, "accepted", null);
  });
  row = "SMTP job, a stop between request and send";
  await forgotWithStop(it, mailMessages, async () => (await sessionsOf(listener)).length);
  const taken = (await mailMessages(it)).at(-1);
  if (taken.port !== listener || !signedInAs(taken, it)) fail("the reset message did not arrive at the private mail server, signed in over encryption.");
}

/**
 * A private address of this machine's own that is not a loopback one: refused as delivered, and reached with a
 * block naming it, which shows as a certificate for another name. An observation: it never fails the run. On
 * Windows only with the variable set, so that no firewall question appears.
 */
async function observeOwnAddress() {
  row = "this machine's own private address";
  const note = (seen) => console.log(`observed: ${row}: ${seen}`);
  const given = process.env[OWN_ADDRESS_VARIABLE];
  const address = given || (process.platform === "linux" && process.env.CI ? ownPrivateAddress() : null);
  if (!address) return note(given === undefined && process.platform !== "linux" ? "not looked at on this platform" : "none looked at");
  if (!isThisMachines(address)) return note("the address given is not a private IPv4 address of this machine; not looked at");
  try {
    const form = FORMS[0];
    // Built apart: the sweep of tests/outgoing-requests.test.mjs reads only written hosts, and this one is
    // checked above to be this machine's.
    const named = Object.fromEntries([["host", address]]);
    const it = newInstallation();
    const listener = await listen({ form: form.form, address });
    if (listener === null) return note("a listener could not be started there");
    const seen = [];
    for (const text of [delivered(), withAddress(blockOn(), `${address}/32`)]) {
      await withServer(it, text, async (server) => {
        if (seen.length === 0) await setUp(it);
        else await signIn(it);
        const mark = await server.mark();
        const result = await saveAndTest(it, { ...named, port: listener, encryption: form.form });
        await pause(500);
        const log = server.since(mark);
        const words = [...Object.keys(REASONS).flatMap((reason) => wordsFor(reason, log) ?? []), ...(notAllowed(log, address, listener) ? ["not allowed"] : [])];
        seen.push(`${resultWords(result)} (the log: ${words.join(", ") || "no known reason"}; connections: ${(await sessionsOf(listener)).length})`);
      });
    }
    note(`as delivered ${seen[0]}; with a block naming it ${seen[1]}`);
  } catch (error) {
    if (stopping) throw error;
    note(`broke off: ${describe(error).split("\n")[0]}`);
  }
}

// --- What a row expects.

async function expectOutcome(server, it, details, outcome, step) {
  const mark = await server.mark();
  const result = await saveAndTest(it, details);
  if (result.outcome !== outcome || result.step !== step) fail(`the test message ended as ${resultWords(result)}, not ${resultWords({ outcome, step })}.`);
  // The control of every search of the output: the server's own line for this result is in it.
  if (outcome !== "accepted") {
    await waitFor(`the log's line for ${outcome}`, () => events(server.since(mark)).some((line) => line.event === "email_not_accepted" && line.service === "smtp" && line.outcome === outcome));
  }
  return mark;
}

/** Not reached, because the runtime does not allow the address: the listener is there, and saw no connection. */
async function expectNotReached(server, it, form, named) {
  const address = named.host;
  const listener = await listen({ form: form.form, address });
  if (listener === null) fail(`a listener could not be started on ${address}.`);
  const mark = await expectOutcome(server, it, { ...named, port: listener, encryption: form.form }, "not_reached", null);
  await waitFor(`the log's line that ${address} is not allowed`, () => notAllowed(server.since(mark), address, listener));
  if ((await sessionsOf(listener)).length !== 0) fail("the mail server saw a connection.");
  if (!(await reaches(named, listener))) fail("the mail server cannot be reached from this script either, so the refusal shows nothing.");
  say(`not_reached, no connection seen, the log says ${address} is not allowed`);
}

async function expectDelivered(server, it, form) {
  const listener = await listen({ form: form.form });
  const before = (await mailMessages(it)).length;
  await expectOutcome(server, it, { ...form.named, port: listener, encryption: form.form }, "accepted", null);
  const messages = await mailMessages(it);
  if (messages.length !== before + 1) fail(`${messages.length - before} messages arrived, not one.`);
  const taken = messages.at(-1);
  if (taken.port !== listener || !signedInAs(taken, it)) fail("the message did not arrive signed in over encryption.");
  if (!textOf(taken).includes("This is a test message from Site Survey Design.")) fail("the message that arrived is not the test message.");
  say("accepted, the message arrived, signed in");
}

/** The secure connection failed for `reason` and no other, before any sign-in. Answers the listener's port. */
async function expectRefusedCertificate(server, it, form, certificate, reason) {
  const listener = await listen({ form: form.form, certificate });
  const mark = await expectOutcome(server, it, { ...form.named, port: listener, encryption: form.form }, "secure_failed", null);
  await waitFor(`${reason} in the log`, () => wordsFor(reason, server.since(mark)) !== undefined);
  const other = Object.keys(REASONS).find((one) => one !== reason);
  if (wordsFor(other, server.since(mark))) fail(`the log holds ${other} too.`);
  if ((await sessionsOf(listener)).length === 0) fail("the mail server saw no connection.");
  await expectNoSignIn(listener);
  say(`secure_failed, the log holds "${wordsFor(reason, server.since(mark))}", no sign-in sent`);
  return listener;
}

async function expectNoSignIn(listener) {
  const sent = await sessionsOf(listener);
  if (sent.some(({ plain, secure }) => /AUTH/i.test(plain + secure))) fail("the mail server received a sign-in.");
}

/** Build 1b's note: whether a connection is still open at the server after encryption failed to start. */
async function observeConnection(listener) {
  await pause(3_000);
  const sessions = await sessionsOf(listener);
  const open = sessions.filter(({ closed }) => !closed).length;
  console.log(`observed: ${row}: 3 seconds later ${open} of ${sessions.length} connections still open at the mail server`);
}

/** Waits for one more reset message than `before`, sees no second one follow, and opens its link. */
async function expectOneReset(it, messagesOf, before) {
  await waitFor("the reset message", async () => (await messagesOf(it)).length > before, ARRIVAL_LIMIT_MS);
  await pause(ONCE_MS);
  const messages = await messagesOf(it);
  const links = messages.map((message) => /^(\S*)\/reset#(\S+)\r?$/m.exec(textOf(message)) ?? []);
  // Every one, before anything is judged: the search of the output that follows a failure looks for them too.
  for (const [, , linkSecret] of links) if (linkSecret) secret("a reset link's secret", linkSecret);
  if (messages.length !== before + 1) fail(`${messages.length - before} reset messages arrived, not one.`);
  const [, address, linkSecret] = links.at(-1);
  if (!linkSecret) fail("the message that arrived holds no reset link.");
  if (address !== base) fail("the reset link is not on the installation's address.");
  const read = await request("/api/v1/reset-links/read", { body: { secret: linkSecret } });
  if (read.status !== 200 || read.body?.email !== it.email) fail(`reading the reset link answered ${statusWords(read)}, not the account.`);
}

/**
 * "Forgot password" with workerd killed as soon as it has answered: nothing had arrived by then, and after a
 * restart on the same storage the message arrives once. The job waits 2 seconds before it sends
 * (WAITING_DUE_MS), so a stop that comes too late is unlikely; it fails the row.
 */
async function forgotWithStop(it, messagesOf, connectionsOf) {
  const seen = async () => ({ messages: (await messagesOf(it)).length, connections: await connectionsOf() });
  let before;
  await withServer(it, blockOn(), async (server) => {
    before = await seen();
    await forgot(it);
    await server.kill();
  });
  const after = await seen();
  if (after.messages !== before.messages || after.connections !== before.connections) fail("the stop came too late: the send had begun before the process ended.");
  await withServer(it, blockOn(), () => expectOneReset(it, messagesOf, before.messages));
  say("nothing had arrived at the stop; after a restart the reset message arrived once, and its link works");
}

// --- An installation, through its own routes.

function newInstallation() {
  const folder = mkdtempSync(path.join(tmpdir(), "site-studio-smoke-"));
  made.folders.add(folder);
  const it = {
    folder,
    email: secret("the administrator's address", `admin-${madeUp(8)}@example.test`),
    password: secret("the administrator's password", madeUp(16)),
    sender: `survey-${madeUp(8)}@example.test`,
    user: secret("the mail server's user name", `user-${madeUp(8)}`),
    mailPassword: secret("the mail server's password", `pw-${madeUp(16)}`),
    cookie: "",
    accountId: null,
  };
  secret("the user name in base64", base64(it.user));
  secret("the mail server's password in base64", base64(it.mailPassword));
  secret("the sign-in in base64", base64(`\0${it.user}\0${it.mailPassword}`));
  return it;
}

/** One request to the installation, as its app sends it. Answers the status, the body and the cookies set. */
async function request(route, { body, cookie = "", timeout = REQUEST_TIMEOUT_MS } = {}) {
  const headers = { "content-type": "application/json", origin: base, "x-site-survey-design": "1", ...(cookie ? { cookie } : {}) };
  const response = await fetch(base + route, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
  return { status: response.status, body: await response.json().catch(() => null), cookies: response.headers.getSetCookie() };
}

const statusWords = ({ status, body }) => `${status}${/^[a-z_]{1,60}$/.test(body?.error?.code ?? "") ? ` ${body.error.code}` : ""}`;

function need(answer, what) {
  if (answer.status !== 200) fail(`${what} answered ${statusWords(answer)}.`);
  return answer.body;
}

async function setUp(it) {
  const body = { code: setupCode, installationName: "Email Check", name: "Email Check Administrator", email: it.email, password: it.password };
  need(await request("/api/v1/setup", { body, timeout: HASH_TIMEOUT_MS }), "set-up");
  await signIn(it);
}

async function signIn(it) {
  const answer = await request("/api/v1/session/sign-in", { body: { email: it.email, password: it.password }, timeout: HASH_TIMEOUT_MS });
  need(answer, "the sign-in");
  const pairs = answer.cookies.map((line) => line.split(";")[0]);
  for (const pair of pairs) if (pair.length > pair.indexOf("=") + 8) secret("a cookie", pair.slice(pair.indexOf("=") + 1));
  it.cookie = pairs.join("; ");
  it.accountId = need(await request("/api/v1/session", { cookie: it.cookie }), "the session read")?.accountId;
  if (typeof it.accountId !== "string") fail("the session read names no account.");
}

const readSettings = async (it) => need(await request("/api/v1/settings", { cookie: it.cookie }), "the settings read");

/** Saves the Email group on its present version and answers the new one. */
async function saveEmail(it, details) {
  const { version } = (await readSettings(it)).email;
  const saved = need(await request("/api/v1/settings/email", { cookie: it.cookie, body: { accountId: it.accountId, version, ...details } }), "saving the email settings");
  return saved.email.version;
}

const sendTest = async (it, version) =>
  need(await request("/api/v1/settings/email/test", { cookie: it.cookie, body: { accountId: it.accountId, version }, timeout: SEND_TIMEOUT_MS }), "the test message");

const saveAndTest = async (it, details) => sendTest(it, await saveEmail(it, { service: "smtp", sender: it.sender, ...details, user: it.user, password: it.mailPassword }));

/** A result in the words the server may use, and nothing else of the reply. */
const resultWords = ({ outcome, step }) => `${OUTCOMES.includes(outcome) ? outcome : "an unknown outcome"}${step === null ? "" : ` at ${STEPS.includes(step) ? step : "an unknown step"}`}`;

async function forgot(it) {
  const answer = await request("/api/v1/password/forgot", { body: { email: it.email } });
  if (answer.status !== 200) fail(`"Forgot password" answered ${statusWords(answer)}.`);
}

// --- The stand-ins. What they answer holds made-up passwords and keys: compared, never printed.

async function control(origin, route, body) {
  const response = await fetch(`${origin}/control/${route}`, { ...(body ? { method: "POST", body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (response.status !== 200) fail(`a stand-in's control answered ${response.status}.`);
  return response.json();
}

/** Starts one more listener of the mail server and answers its port; null when this machine lacks the address. */
const listen = (listener) => control(mail.control, "listener", listener);
const sessionsOf = (listener) => control(mail.control, `sessions?port=${listener}`);
const mailMessages = (it) => control(mail.control, `messages?recipient=${encodeURIComponent(it.email)}`);
const serviceMessages = (it) => control(emailStandIn, `messages?recipient=${encodeURIComponent(it.email)}`);

const signedInAs = ({ encrypted, signIn: used }, it) => encrypted === true && used?.user === it.user && used?.password === it.mailPassword;

/** A received message's text: the HTTP service's field, or the mail's body, which is in base64. */
function textOf(message) {
  if (message.data === undefined) return String(message.body?.text ?? "");
  const written = Buffer.from(message.data, "base64").toString("utf8");
  return Buffer.from(written.slice(written.indexOf("\r\n\r\n")), "base64").toString("utf8");
}

/** Whether this script itself can open a connection there. */
function reaches(named, at) {
  return new Promise((resolve) => {
    const socket = connect({ port: at, family: 4, ...named });
    const end = (answer) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(REQUEST_TIMEOUT_MS, () => end(false));
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
  });
}

// --- The configuration.

/** config.capnp with this run's three bindings more: the code from the environment, as the key is, and the stand-in. */
function delivered() {
  const text = readFileSync(path.join(selfhost, "config.capnp"), "utf8");
  return withBinding(withBinding(text, '(name = "SETUP_CODE", fromEnvironment = "SETUP_CODE")'), `(name = "EMAIL_STAND_IN", text = "${emailStandIn}")`);
}

/** The same with the private mail server's block on, for this machine's 127.0.0.1 and the run's authority. */
const blockOn = () => withCertificate(withAddress(withBlock(delivered()), "127.0.0.1/32"), mail.authority ?? "none");

/**
 * Stops the run unless the text binds EMAIL_STAND_IN once, to the stand-in, in the form the server accepts
 * (`emailStandIn`, server/env.ts): with any other the server would send to the real service.
 */
function checkStandIn(text) {
  const bound = [...text.matchAll(/"EMAIL_STAND_IN"(.*)/g)].map(([, rest]) => /^, text = "(http:\/\/127\.0\.0\.1:[1-9]\d{0,4})"\),?\r?$/.exec(rest)?.[1]);
  if (bound.length !== 1 || bound[0] === undefined || bound[0] !== emailStandIn) fail("the temporary configuration does not name the stand-in service as the server accepts it. Nothing was started.");
}

// --- workerd.

let configurations = 0;

/**
 * Runs `work` with workerd on `text` and the installation's storage, then ends it. `work` gets `mark()` and
 * `since(mark)`, the output from a moment on, and `kill()`, which ends the process at once.
 */
async function withServer(it, text, work) {
  checkStandIn(text);
  if (stopping) fail("interrupted.");
  const config = path.join(selfhost, `.smoke-${process.pid}-${(configurations += 1)}.capnp`);
  made.files.add(config);
  writeFileSync(config, text, { mode: 0o600 });
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !["DEPLOYMENT_KEY", "SETUP_CODE", "NODE_EXTRA_CA_CERTS"].includes(name.toUpperCase())));
  const child = spawn(
    workerdBinary,
    ["serve", config, "--directory-path", `do-storage=${it.folder}`, "--directory-path", `assets=${client}`, "--socket-addr", `http=127.0.0.1:${port}`],
    { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...env, DEPLOYMENT_KEY: deploymentKey, SETUP_CODE: setupCode }, windowsHide: true },
  );
  made.running.add(child);
  // Each stream kept apart, so a chunk of one never lands inside a line of the other.
  const held = { out: "", err: "" };
  child.stdout.setEncoding("utf8").on("data", (chunk) => (held.out += chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => (held.err += chunk));
  let ended = null;
  /** This script ended the process. */
  let killed = false;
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
  const server = {
    /** Waits until the output rests, so that no late line of an earlier attempt counts for the next one. It gives up after 10 seconds and names the row. */
    async mark() {
      const deadline = Date.now() + 10_000;
      for (let last = -1; last !== held.out.length + held.err.length; await pause(250)) {
        if (Date.now() > deadline) fail(`the output did not rest within 10 seconds at the row "${row}".`);
        last = held.out.length + held.err.length;
      }
      return { out: held.out.length, err: held.err.length };
    },
    since: (mark) => `${held.out.slice(mark.out)}\n${held.err.slice(mark.err)}`,
    async kill() {
      killed = ended === null;
      child.kill("SIGKILL");
      await exit;
    },
  };
  /** Fails when workerd is gone and nobody here ended it. Its end can be seen a moment after a request fails. */
  const stillRunning = async () => {
    if (!killed && !stopping) await Promise.race([exit, pause(250)]);
    if (ended !== null && !killed && !stopping) fail(`workerd ended by itself (${ended}).`);
  };
  let failure = null;
  let answering = false;
  try {
    await untilAnswering(() => ended);
    answering = true;
    const value = await work(server);
    await stillRunning();
    return value;
  } catch (error) {
    failure = error;
    // A workerd that is gone explains whatever else the row saw.
    if (answering) {
      await stillRunning().catch((gone) => {
        failure = gone;
      });
    }
    throw failure;
  } finally {
    if (ended === null) child.kill("SIGTERM");
    const late = setTimeout(() => child.kill("SIGKILL"), 5_000);
    await exit;
    clearTimeout(late);
    const output = `${held.out}\n${held.err}`;
    outputs.push(output);
    deleted(config);
    if (failure && !stopping) {
      const names = events(output).map(({ event }) => event).filter((name) => /^[a-z_]{1,60}$/.test(name));
      console.error(`workerd's log events: ${names.join(", ") || "none"}`);
      const found = secretsIn(output);
      if (found.length > 0) console.error(`workerd's output holds ${found.join(", ")}.`);
    } else searchForSecrets(output);
  }
}

/** The names of the secrets an output holds, never the values. */
const secretsIn = (output) => [...new Set([...secrets].filter(([value]) => output.includes(value)).map(([, what]) => what))];

function searchForSecrets(output) {
  const found = secretsIn(output);
  if (found.length > 0) fail(`workerd's output holds ${found.join(", ")}.`);
}

/** The log lines that are JSON objects with an `event` name. */
function events(output) {
  return output.split(/\r?\n/).flatMap((line) => {
    try {
      const value = JSON.parse(line.trim());
      return typeof value?.event === "string" ? [value] : [];
    } catch {
      return [];
    }
  });
}

/** Whether the runtime logged that it does not allow a connection to that address and port. */
const notAllowed = (log, address, at) => log.split(/\r?\n/).some((line) => line.includes(`${address}:${at} `) && line.includes("not allowed"));

async function untilAnswering(ended) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (ended() !== null) fail(`workerd ended before it answered (${ended()}).`);
    try {
      if ((await request("/api/v1/status", {})).status === 200) return;
    } catch {
      // Not listening yet.
    }
    await pause(100);
  }
  fail("workerd did not answer within 20 seconds.");
}

// --- Small things.

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(what, check, limit = 5_000) {
  const deadline = Date.now() + limit;
  while (!(await check())) {
    if (Date.now() > deadline) fail(`${what} did not come within ${limit / 1_000} seconds.`);
    await pause(50);
  }
}

/** Free ports, all different: each probe stays open until the last one has its port. */
async function freePorts(count) {
  const probes = await Promise.all(
    Array.from({ length: count }, () => new Promise((resolve, reject) => {
      const probe = createServer().once("error", reject);
      probe.listen(0, "127.0.0.1", () => resolve(probe));
    })),
  );
  const ports = probes.map((probe) => probe.address().port);
  await Promise.all(probes.map((probe) => new Promise((resolve) => probe.close(resolve))));
  return ports;
}

const PRIVATE = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/;

/** This machine's IPv4 addresses on its networks. */
const ownAddresses = () => Object.values(networkInterfaces()).flatMap((list) => list ?? []).filter(({ family }) => family === "IPv4").map(({ address }) => address);
const ownPrivateAddress = () => ownAddresses().find((address) => PRIVATE.test(address)) ?? null;
const isThisMachines = (address) => isIPv4(address) && (address.startsWith("127.") || (PRIVATE.test(address) && ownAddresses().includes(address)));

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
    // The mail server's end also deletes this run's certificates.
    for (const stop of made.standIns) await stop().catch(() => {});
    for (const file of made.files) await rm(file, { force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
    // Windows may hold a file for a moment after its process ended.
    for (const folder of made.folders) await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
    return made.running.size === 0 && ![...made.files, ...made.folders].some((one) => existsSync(one));
  })();
  return cleaned;
}

await main();
