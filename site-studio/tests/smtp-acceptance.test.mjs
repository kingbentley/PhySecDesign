// Story 1.18, spec 4: the real run of experiment R13 (deploy/acceptance/smtp.mjs), tried against stand-ins
// only. Nothing here starts Wrangler, npm or workerd, opens a connection, looks up a name or asks at a
// terminal: every outside effect is a fake. Every address, password, key and code is made up at run time,
// and a check that could show one compares booleans, so a failing check prints none.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ADMIN_NAME,
  CLOCK_CONFIG,
  CONFIRM_FLAG,
  PROBE_CALLS,
  PROVIDER_HOST,
  REQUEST_TIMEOUT_MS,
  SPREAD_LIMIT_MS,
  TEST_REQUEST_TIMEOUT_MS,
  TEST_ROUTES,
  clockRuntimeConfig,
  createFolders,
  createInstallationWrangler,
  createProbeWrangler,
  createRealEffects,
  createRecordFiles,
  createRuntimes,
  installationNameFor,
  parseSmtpArgs,
  runFromCommandLine,
  runSmtpAcceptance,
  subjectFor,
  watchProcess,
  withSetupCodeBinding,
} from "../deploy/acceptance/smtp.mjs";
import { AcceptanceError } from "../deploy/acceptance/two-step.mjs";
import { checkAddress, checkPassword, checkUser, createTerminal, isTerminal } from "../deploy/acceptance/smtp-prompts.mjs";
import { FORMS, OUTCOMES, STEPS, createSecretGuard, judgeHost, judgeNumber } from "../deploy/acceptance/smtp-record.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");

// The shared modules import their neighbours without an extension (as settings-rules.test.mjs says).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const shared = { ...(await import("../shared/email.ts")), ...(await import("../shared/settings.ts")) };
const { testMessage } = await import("../server/email/messages.ts");
const { mimeMessage } = await import("../server/email/mime.ts");

const WORKER = "site-studio-test-118a";
const PROBE = "site-studio-test-118b";
const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const CLOUD = `https://${WORKER}.acceptance-sub.workers.dev`;
const CLOUD_PROBE = `https://${PROBE}.acceptance-sub.workers.dev`;
const LOCAL = "http://127.0.0.1:41901";
const LOCAL_PROBE = "http://127.0.0.1:41902";
const NUMBER = "192.0.2.25"; // Kept for documentation (RFC 5737): no machine has it.
const HOST_WORDS = { cloudflare: { host: "cloudflare" }, selfhost: { host: "selfhost" } };
const FOLDER = path.join("made-up", "site-studio-smtp-folder");

const lowerLetters = (n) => Array.from({ length: n }, () => String.fromCharCode(97 + randomInt(26))).join("");
/** A mailbox made up for one test; the password in groups, as Google shows one. */
function madeUpMailbox() {
  const groups = [4, 4, 4, 4].map(lowerLetters);
  return { address: `Mailbox.${lowerLetters(8)}@example.test`, user: `user-${lowerLetters(10)}`, typed: groups.join(" "), password: groups.join("") };
}

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
const refusal = (status, code) => json(status, { error: { code, message: "words" } });

/**
 * A fake world: a clock, Wrangler, the deploy, a terminal, the run's folder and runtimes, and the two
 * installations as the product answers them. Every outside call goes through `hit(label)`, which can fail or
 * interrupt it: `at(label, count, index)` answers "fail", "interrupt" or nothing.
 */
function createWorld(options = {}) {
  const {
    at = () => undefined,
    accounts = [{ name: "PhySec Site Studio", id: ACCOUNT_ID }],
    existing = [],
    /** What came of a message: `({ kind, port, number, typed, count })` answers a reply, "drop", `{ http, code }` or nothing. */
    send = () => undefined,
    /** Extra replies to a path: `(kind, method, pathname, count)` answers a Response, "drop", "hang" or nothing. */
    extra = () => undefined,
    answers = {},
    undeletable = [],
    folderStays = false,
    differences = [0, 0, 0],
    /** What a call to Wrangler or the deploy ended with instead, by its label: `{ code }` or `{ timedOut }`. */
    ended = () => undefined,
    /** Workers that stay listed though their delete exits 0, and a runtime that stays. */
    listed = [],
    runtimeStays = false,
  } = options;
  const mailbox = options.mailbox ?? madeUpMailbox();
  const controller = new AbortController();
  let time = Date.UTC(2026, 11, 19, 9, 0, 0);
  const calls = [];
  const counts = new Map();
  const printed = [];
  const written = [];
  const asked = [];
  const secrets = new Set([mailbox.address, mailbox.user, mailbox.typed, mailbox.password]);
  const state = { deployed: new Set(), deleted: new Set(), folder: null, running: new Set(), started: null, prompts: 0, endings: {} };

  function hit(label) {
    const count = (counts.get(label) ?? 0) + 1;
    counts.set(label, count);
    calls.push(label);
    const what = at(label, count, calls.length);
    if (what === "interrupt") controller.abort();
    // The message holds secrets on purpose: none of it may be shown.
    if (what === "fail") throw new Error(`failed with ${mailbox.password} and ${mailbox.address}`);
  }

  /** One installation, with the rules of the product the run depends on. */
  function createInstallation(kind, origin, setupCode) {
    const it = {
      kind,
      password: null,
      accountId: `account-${lowerLetters(12)}`,
      session: null,
      installation: { version: 1, installationName: "", publicAddress: origin },
      email: { version: 1, service: "off" },
      emailPassword: null,
      saves: [],
      sent: [],
    };
    const group = () => ({ version: it.email.version, service: it.email.service });
    it.answer = (method, pathname, body, cookie) => {
      if (pathname === "/api/v1/setup") {
        if (it.password) return refusal(409, "setup_closed");
        if (body.code !== setupCode) return refusal(403, "setup_code_wrong");
        it.password = body.password;
        it.adminEmail = body.email.toLowerCase();
        it.installation.installationName = body.installationName;
        return json(200, { installationName: body.installationName, email: body.email });
      }
      if (pathname === "/api/v1/session/sign-in") {
        if (body.password !== it.password || body.email.toLowerCase() !== it.adminEmail) return refusal(401, "signin_failed");
        it.session = randomBytes(24).toString("base64url");
        secrets.add(it.session);
        return json(200, { name: ADMIN_NAME }, { "set-cookie": `__Host-session=${it.session}; Path=/; Secure; HttpOnly` });
      }
      const signedIn = it.session !== null && String(cookie ?? "").includes(it.session);
      if (pathname === "/api/v1/session") return json(200, signedIn ? { signedIn: true, accountId: it.accountId } : { signedIn: false });
      if (!pathname.startsWith("/api/v1/settings")) return refusal(404, "not_found");
      if (!signedIn) return refusal(401, "not_signed_in");
      if (method === "GET") return json(200, { installation: it.installation, email: group(), ...HOST_WORDS[kind] });
      if (body.accountId !== it.accountId) return refusal(409, "account_changed");
      if (pathname === "/api/v1/settings/installation") {
        if (body.version !== it.installation.version) return refusal(409, "settings_changed");
        it.installation = { version: body.version + 1, installationName: body.installationName, publicAddress: body.publicAddress };
        return json(200, { installation: it.installation, changes: [] });
      }
      if (body.version !== it.email.version) return refusal(409, "settings_changed");
      if (pathname === "/api/v1/settings/email") {
        assert.equal(shared.settingsEmailInput.safeParse(body).success, true, "a save the product would refuse");
        it.saves.push(body);
        it.email = { ...body, version: body.version + 1 };
        it.emailPassword = body.password ?? null;
        return json(200, { email: group(), changes: [] });
      }
      const typed = it.emailPassword === mailbox.password;
      const number = it.email.host === NUMBER;
      const message = { kind, port: it.email.port, number, typed, count: it.sent.length + 1, name: it.installation.installationName };
      it.sent.push({ ...message, user: it.email.user, encryption: it.email.encryption, at: time });
      time += 1_500;
      const given = send(message) ?? (number ? { outcome: "secure_failed" } : typed ? { outcome: "accepted", status: 250 } : { outcome: "refused", status: 535, step: "sign_in" });
      if (given === "drop") return "drop";
      if (given.http) return refusal(given.http, given.code);
      // A server's words echo what it was sent; the run must show none of them.
      const words = given.outcome === "refused" ? `5.7.8 ${mailbox.user} ${mailbox.password} words-of-the-server` : null;
      return json(200, { outcome: given.outcome, status: given.status ?? null, step: given.step ?? null, words, recipient: mailbox.address, email: null });
    };
    return it;
  }

  let cloud = null;
  let local = null;
  const setupCodes = { cloud: randomBytes(12).toString("hex").toUpperCase(), local: null };
  const keys = { cloud: randomBytes(32).toString("base64url"), local: null };
  secrets.add(setupCodes.cloud).add(keys.cloud);

  const listing = (worker) => {
    const there = existing.includes(worker) || (listed.includes(worker) && state.deployed.has(worker)) || (state.deployed.has(worker) && !state.deleted.has(worker));
    return there ? { code: 0, timedOut: false, stdout: "[]", stderr: "" } : { code: 1, timedOut: false, stdout: "", stderr: `✘ [ERROR] Worker "${worker}" not found.\n` };
  };
  const wranglerFor = (worker) => async (args, { accountId = null, cleanup = false } = {}) => {
    const dry = args.includes("--dry-run");
    const label = `wrangler ${args[0]}${args[0] === "secret" || args[0] === "delete" ? ` ${worker}` : dry ? " --dry-run" : ""}`;
    hit(label);
    if (args[0] === "--version") return { code: 0, timedOut: false, stdout: options.wranglerVersion?.(mailbox) ?? "4.164.0\n", stderr: "" };
    if (args[0] === "whoami") return { code: 0, timedOut: false, stdout: JSON.stringify({ accounts }), stderr: "" };
    assert.equal(accountId, ACCOUNT_ID);
    // The real runner starts nothing but a clean-up call after an interrupt.
    if (controller.signal.aborted && !cleanup) return { code: null, timedOut: false, stdout: "", stderr: "" };
    if (args[0] === "secret") return listing(worker);
    if (args[0] === "delete") {
      const it = worker === WORKER ? cloud : null;
      if (it) state.endings.cloud = it.email.service;
      if (!undeletable.includes(worker)) state.deleted.add(worker);
      return { code: undeletable.includes(worker) ? 1 : 0, timedOut: false, stdout: "", stderr: "" };
    }
    assert.equal(args[0], "deploy");
    time += 20_000;
    if (!dry) state.deployed.add(worker);
    return { code: 0, timedOut: false, stdout: `Uploaded ${worker}`, stderr: "", ...ended(label) };
  };

  async function fetchImpl(url, init = {}) {
    const { origin, pathname } = new URL(url);
    const method = init.method ?? "GET";
    const kind = { [CLOUD]: "cloudflare", [LOCAL]: "selfhost", [CLOUD_PROBE]: "cloudflare probe", [LOCAL_PROBE]: "selfhost probe" }[origin];
    assert.ok(kind, "a request to an address outside the run");
    const label = `${kind} ${method} ${pathname}`;
    hit(label);
    time += 100;
    const given = extra(kind, method, pathname, counts.get(label));
    if (given === "drop") throw new Error("no answer");
    if (given === "hang") return new Promise(() => {});
    if (given) return given;
    if (kind.endsWith("probe")) return json(200, { differenceMs: differences[(counts.get(label) - 1) % differences.length] });
    const it = kind === "cloudflare" ? cloud : local;
    if (!it || (kind === "selfhost" && !state.running.has("installation"))) throw new Error("no answer");
    if (method === "POST") assert.equal(init.headers.origin, origin);
    const body = init.body ? JSON.parse(init.body) : {};
    for (const value of [body.password, body.code]) if (typeof value === "string") secrets.add(value);
    const answer = it.answer(method, pathname, body, init.headers?.cookie);
    if (answer === "drop") throw new Error("no answer");
    return answer;
  }

  const typedAnswers = options.typed ?? [mailbox.address, mailbox.user, mailbox.typed];
  const effects = {
    sourceRevision: async () => (hit("source revision"), { commit: "0123456789abcdef0123456789abcdef01234567", localChanges: options.localChanges ?? "no" }),
    versions: () => (hit("versions"), { node: "24.18.0", workerd: "1.20261117.1" }),
    wrangler: { installation: wranglerFor(WORKER), probe: wranglerFor(PROBE) },
    deployCommand: async (worker, { accountId }) => {
      hit("deploy command");
      assert.equal(worker, WORKER);
      assert.equal(accountId, ACCOUNT_ID);
      time += 90_000;
      state.deployed.add(WORKER);
      cloud = createInstallation("cloudflare", CLOUD, setupCodes.cloud);
      return {
        code: 0,
        timedOut: false,
        lines: [`  Deployment key: ${keys.cloud}`, `Deployed to ${CLOUD}. Set-up is open.`, `  Set-up code: ${setupCodes.cloud}`].map((text) => ({ stream: "out", text, at: time })),
        ...ended("deploy command"),
      };
    },
    fetch: fetchImpl,
    lookup: async (name) => {
      hit("lookup");
      assert.equal(name, PROVIDER_HOST);
      return options.number ?? NUMBER;
    },
    terminal: {
      readHidden: async (question) => {
        hit("hidden prompt");
        asked.push(question);
        const typed = typedAnswers[state.prompts];
        state.prompts += 1;
        assert.ok(typed !== undefined, "more prompts than expected");
        return typed;
      },
      readKey: async (question, keysOffered) => {
        const about = /read exactly/i.test(question) ? "reading" : /arriv/i.test(question) ? "arrival" : /reason/i.test(question) ? "log" : /which/i.test(question) ? "which" : "removed";
        hit(`question ${about}`);
        asked.push(question);
        const next = answers[about];
        const key = (Array.isArray(next) ? next[counts.get(`question ${about}`) - 1] : next) ?? { arrival: "a", reading: "b", log: "y", which: "n", removed: "y" }[about];
        assert.ok(keysOffered.includes(key), `${about} does not offer ${key}`);
        return key;
      },
    },
    makeFolder: () => {
      hit("make folder");
      state.folder = FOLDER;
      return FOLDER;
    },
    startInstallation: async ({ folder, setupCode, deploymentKey }) => {
      assert.equal(folder, FOLDER);
      secrets.add(setupCode).add(deploymentKey);
      setupCodes.local = setupCode;
      keys.local = deploymentKey;
      hit("start installation");
      state.running.add("installation");
      local = createInstallation("selfhost", LOCAL, setupCode);
      return { origin: LOCAL, reasons: () => options.reasons ?? { NotValidForName: true, UnknownIssuer: false } };
    },
    startProbe: async ({ folder }) => {
      assert.equal(folder, FOLDER);
      hit("start probe");
      state.running.add("probe");
      return { origin: LOCAL_PROBE };
    },
    stopRuntimes: async () => {
      hit("stop runtimes");
      if (runtimeStays) return false;
      if (local) state.endings.local = local.email.service;
      state.running.clear();
      return true;
    },
    deleteFolder: async (folder) => {
      hit("delete folder");
      assert.equal(folder, FOLDER);
      if (folderStays) return false;
      state.folder = null;
      return true;
    },
    now: () => time,
    clock: () => time,
    sleep: async (ms) => {
      hit("sleep");
      time += ms;
    },
    cleanupSleep: async (ms) => {
      time += ms;
    },
    print: (line) => printed.push(line),
    writeRecord: async (date, text) => {
      hit("write record");
      written.push(text);
      return `deploy/acceptance/runs/smtp-${date}.md`;
    },
    rewriteRecord: async (file, text) => {
      hit("rewrite record");
      written.push(text);
    },
  };
  return {
    effects, mailbox, controller, calls, counts, printed, written, asked, secrets, state, keys, setupCodes,
    get cloud() { return cloud; },
    get local() { return local; },
    run: () => runSmtpAcceptance(effects, { worker: WORKER, signal: controller.signal }),
  };
}

/** Every secret of the world, and its base64, against everything shown. Only booleans are compared. */
function assertNothingSecret(world, result) {
  const texts = [...world.printed, ...world.asked, ...world.written, JSON.stringify(result ?? null)].map((text) => text.toLowerCase());
  const shown = (value) => texts.some((text) => text.includes(value.toLowerCase()));
  for (const value of world.secrets) {
    const bytes = Buffer.from(value, "utf8");
    assert.equal([value, bytes.toString("base64").replace(/=+$/, ""), bytes.toString("base64url"), encodeURIComponent(value)].some(shown), false, "a secret was shown");
  }
  const plain = Buffer.from(`\0${world.mailbox.user}\0${world.mailbox.password}`).toString("base64").replace(/=+$/, "");
  assert.equal(shown(plain), false, "the sign-in was shown");
  assert.equal(shown("words-of-the-server"), false, "the server's words were shown");
}

const lastRecord = (world) => world.written.at(-1);

/** What must hold after every run, however it ended. */
function assertCleanedUp(world) {
  for (const worker of world.state.deployed) assert.ok(world.state.deleted.has(worker), `${worker} was left behind`);
  assert.equal(world.state.folder, null, "the folder was left behind");
  assert.equal(world.state.running.size, 0, "a runtime was left running");
  // Off was saved before either installation went, wherever a save had been made.
  if (world.cloud?.saves.length) assert.equal(world.state.endings.cloud, "off");
  if (world.local?.saves.length) assert.equal(world.state.endings.local, "off");
}

describe("the command line", () => {
  const good = ["--name", WORKER, CONFIRM_FLAG];

  test("refuses without a throwaway name ending in a and the confirmation, and starts nothing", async () => {
    for (const argv of [[], ["--name", WORKER], [CONFIRM_FLAG], ["--name", "site-studio", CONFIRM_FLAG], ["--name", PROBE, CONFIRM_FLAG], ["--name", "site-studio-test-118", CONFIRM_FLAG], [...good, "--provider", "mail.example.test"], [...good, "--password", "x"]]) {
      const printed = [];
      const code = await runFromCommandLine({ argv, terminal: true, print: (line) => printed.push(line), createEffects: () => assert.fail("effects were made") });
      assert.equal(code, 2, JSON.stringify(argv));
      assert.ok(printed.some((line) => line.includes(CONFIRM_FLAG)));
    }
  });

  test("names the probe's Worker after the installation's", () => {
    assert.deepEqual(parseSmtpArgs(good), { worker: WORKER, probe: PROBE });
  });

  test("refuses when input or output is not a terminal, and starts nothing", async () => {
    const printed = [];
    const code = await runFromCommandLine({ argv: good, terminal: false, print: (line) => printed.push(line), createEffects: () => assert.fail("effects were made") });
    assert.equal(code, 2);
    assert.match(printed.join("\n"), /terminal/);
    const tty = { isTTY: true, setRawMode() {} };
    assert.equal(isTerminal(tty, { isTTY: true }), true);
    assert.equal(isTerminal({ setRawMode() {} }, { isTTY: true }), false);
    assert.equal(isTerminal(tty, {}), false);
    assert.equal(isTerminal({ isTTY: true }, { isTTY: true }), false);
  });

  test("the script itself refuses without its options", () => {
    const result = spawnSync(process.execPath, [path.join(root, "deploy", "acceptance", "smtp.mjs")], { encoding: "utf8", input: "" });
    assert.equal(result.status, 2);
    assert.ok(result.stdout.includes(CONFIRM_FLAG));
  });

  test("with both, answers the run's exit code", async () => {
    const world = createWorld();
    assert.equal(await runFromCommandLine({ argv: good, terminal: true, print: world.effects.print, createEffects: () => world.effects, signal: world.controller.signal }), 0);
  });
});

describe("the whole run against stand-ins", () => {
  test("passes on both hosts, in the spec's order, with nothing secret shown", async () => {
    const world = createWorld();
    const result = await world.run();
    assert.equal(result.exitCode, 0);
    assert.deepEqual([result.hosts.cloudflare.result, result.hosts.selfhost.result], ["pass", "pass"]);
    assertNothingSecret(world, result);
    assertCleanedUp(world);
    assert.match(world.printed.slice(0, 3).join(" "), /Do not type or paste/);

    // Nothing is deployed before the checks, the lookup and the prompts; the folder comes first of all that is made.
    const first = (label) => world.calls.indexOf(label);
    const order = ["wrangler whoami", `wrangler secret ${WORKER}`, `wrangler secret ${PROBE}`, "lookup", "make folder", "hidden prompt", "deploy command", "cloudflare POST /api/v1/setup", "wrangler deploy", "start installation", "selfhost POST /api/v1/setup", "question log", `wrangler delete ${WORKER}`, "stop runtimes", "delete folder", "write record", "question removed", "rewrite record"];
    for (let index = 1; index < order.length; index += 1) assert.ok(first(order[index - 1]) >= 0 && first(order[index - 1]) < first(order[index]), `${order[index - 1]} before ${order[index]}`);

    for (const it of [world.cloud, world.local]) {
      const { mailbox } = world;
      assert.equal(it.adminEmail, mailbox.address.toLowerCase());
      // Two messages, one wrong password, the number by both forms, then Off.
      assert.deepEqual(it.sent.map(({ port, encryption, number, typed }) => [port, encryption, number, typed]), [
        [465, "tls", false, true],
        [587, "starttls", false, true],
        [465, "tls", false, false],
        [465, "tls", true, false],
        [587, "starttls", true, false],
      ]);
      assert.equal(it.saves.length, 6);
      assert.equal(it.saves.slice(0, 3).every((save) => save.host === PROVIDER_HOST && save.user === mailbox.user), true);
      assert.equal(it.saves.slice(0, 5).every((save) => save.sender === mailbox.address), true);
      const passwords = it.saves.slice(0, 5).map((save) => save.password);
      assert.equal(passwords[0] === mailbox.password && passwords[1] === mailbox.password, true);
      assert.equal(new Set(passwords.slice(1)).size, 4, "a new generated password each time");
      // The mailbox's user name does not go to the server whose certificate is wrong.
      assert.equal(it.saves.slice(3, 5).some((save) => save.user === mailbox.user), false);
      assert.equal(it.saves[5].service, "off");
    }

    const record = lastRecord(world);
    for (const expected of [
      /commit 0123456789abcdef0123456789abcdef01234567/, /Wrangler 4\.164\.0/, /workerd 1\.20261117\.1/, new RegExp(PROVIDER_HOST.replaceAll(".", "\\.")),
      /Cloudflare: pass/, /Self-hosted: pass/, /refused \| 535 \| sign_in/, /secure_failed/, /arrived/, /NotValidForName/, /names the host as `cloudflare`/, /names the host as `selfhost`/,
      /one line/, /SETUP_CODE/, /Not shown/, /expectedServerHostname/, /number alone/, /2026-12-19T09:/, /removed: confirmed/i,
    ]) assert.match(record, expected);
    assert.equal(record.includes(FOLDER), false);
    for (const { method, path: route } of TEST_ROUTES) assert.ok(record.includes(`${method} ${route}`));
    // The names and the folder are printed before anything is deployed, the provider's host before the prompts.
    for (const text of [WORKER, PROBE, FOLDER, PROVIDER_HOST]) assert.ok(world.printed.slice(0, 12).some((line) => line.includes(text)), text);
  });

  test("the four messages can be told apart, and their subjects need more than one encoded word", async () => {
    const world = createWorld();
    await world.run();
    const names = [world.cloud, world.local].flatMap((it) => it.sent.slice(0, 2).map(({ name }) => name));
    assert.equal(new Set(names).size, 4);
    // The attempts that should send nothing have a name of their own: one that delivered is never taken for a message.
    for (const it of [world.cloud, world.local]) {
      assert.equal(it.sent.length, 5);
      assert.equal(it.sent.slice(2).some(({ name }) => names.includes(name)), false);
    }
    names.forEach((name, index) => {
      assert.ok(name.includes(index < 2 ? "Cloudflare" : "Self-hosted") && name.includes(index % 2 ? "587" : "465"), name);
      assert.ok([...name].length <= 80 && name === name.normalize("NFC") && /[^\0-\x7F]/.test(name), name);
      assert.equal(shared.installationNameValue.safeParse(name).success, true);
      const message = testMessage({ installation: name, sender: "a@example.test", recipient: "a@example.test", administrator: ADMIN_NAME });
      assert.equal(subjectFor(name), message.subject);
      assert.ok(world.printed.some((line) => line.includes(message.subject)), "the subject to compare with");
      assert.ok(world.printed.some((line) => line.includes(message.text.split("\n")[0])), "the sentence to compare with");
      const header = mimeMessage(message, { date: 0, random: "x" }).split(/\r\n(?=\S)/).find((line) => line.startsWith("Subject:"));
      assert.ok(header.match(/=\?UTF-8\?B\?/g).length > 1, "one encoded word only");
    });
    assert.notEqual(installationNameFor("Cloudflare", FORMS[0], "abcdef"), installationNameFor("Cloudflare", FORMS[0], "ghijkl"));
  });

  test("stops before anything is deployed, made or asked: a wrong account, a Worker of either name, no number", async () => {
    for (const options of [
      { accounts: [{ name: "Another", id: ACCOUNT_ID }] },
      { accounts: [{ name: "PhySec Site Studio", id: ACCOUNT_ID }, { name: "Another", id: "f".repeat(32) }] },
      { existing: [WORKER] },
      { existing: [PROBE] },
      { number: "2001:db8::1" },
    ]) {
      const world = createWorld(options);
      const result = await world.run();
      assert.equal(result.exitCode, 1);
      assert.equal(world.state.deployed.size + world.state.deleted.size + world.state.prompts, 0, JSON.stringify(Object.keys(options)));
      assert.equal(world.calls.includes("make folder"), false);
      assert.match(lastRecord(world), /Stopped/);
      assert.equal(world.asked.length, 0);
    }
  });

  test("a prompt is asked again after a value that is not valid, which is never repeated", async () => {
    const mailbox = madeUpMailbox();
    const bad = [`no-at-${lowerLetters(6)}`, mailbox.address, "abc", "", "short", mailbox.address, mailbox.typed];
    const world = createWorld({ mailbox, typed: bad });
    const result = await world.run();
    assert.equal(result.exitCode, 0);
    assert.equal(world.state.prompts, 7);
    // Enter took the address as the user name.
    assert.equal(world.cloud.saves[0].user === mailbox.address, true);
    const shown = [...world.printed, ...world.asked, ...world.written].join("\n");
    assert.equal(shown.includes(bad[0]), false);
  });

  test("a user name or a password that ordinary text of the run holds is asked again", async () => {
    const mailbox = madeUpMailbox();
    const world = createWorld({ mailbox, typed: [mailbox.address, "Cloudflare", "not as expected", "NOT CONFIRMED", "Cleaning up", FOLDER, "repository-path", "something else", mailbox.user, "certificate", mailbox.typed] });
    world.effects.root = path.join("made-up", "repository-path");
    assert.equal((await world.run()).exitCode, 0);
    assert.equal(world.state.prompts, 11);
  });
});

describe("secrets", () => {
  test("the guard finds each form of a value, whatever the letters' case", () => {
    const guard = createSecretGuard();
    const { address, user, typed, password } = madeUpMailbox();
    const odd = `Pä"ss\\${lowerLetters(8)}/+`;
    for (const value of [address, user, typed, odd]) guard.add(value);
    guard.addSignIn(user, password);
    const b64 = (text) => Buffer.from(text, "utf8").toString("base64");
    const forms = (value) => [value, value.toUpperCase(), value.toLowerCase(), b64(value), b64(value.toLowerCase()), Buffer.from(value).toString("base64url"), JSON.stringify(value).slice(1, -1), encodeURIComponent(value)];
    for (const form of [...[address, user, typed, password, odd].flatMap(forms), b64(`\0${user}\0${password}`)]) assert.equal(guard.holds(`before ${form} after`), true, "a form was missed");
    assert.equal(guard.holds(randomBytes(32).toString("base64url")), true, "a key's shape");
    for (const text of ["commit 0123456789abcdef0123456789abcdef01234567", "|---|---|---|", `${WORKER} at 2026-12-19T09:00:00.000Z`, ""]) assert.equal(guard.holds(text), false, text);
  });

  test("a line that would hold a secret is withheld, in the output and in the record", async () => {
    // A refusal code that is the mailbox's user name, and one that is its password typed in capitals.
    const inUser = { ...madeUpMailbox(), user: lowerLetters(12) };
    const letters = lowerLetters(16);
    const inCapitals = { ...madeUpMailbox(), typed: letters.toUpperCase(), password: letters.toUpperCase() };
    for (const [mailbox, code] of [[inUser, inUser.user], [inCapitals, letters]]) {
      const world = createWorld({ mailbox, send: ({ kind, number }) => (kind === "cloudflare" && number ? { http: 409, code } : undefined) });
      const result = await world.run();
      assertNothingSecret(world, result);
      assert.match(lastRecord(world), /withheld/);
      assert.ok(world.printed.some((line) => /withheld/.test(line)));
      // The rest of the record is kept, and the run does not count.
      assert.match(lastRecord(world), /Self-hosted: pass/);
      assert.equal(result.exitCode, 1);
    }
  });

  test("what Wrangler says is never repeated", async () => {
    const world = createWorld({ wranglerVersion: (mailbox) => `wrangler ${mailbox.password}` });
    assertNothingSecret(world, await world.run());
    assert.match(lastRecord(world), /Wrangler unknown/);
  });
});

/**
 * Whether one failure of a call may leave a pass: what is only recorded as unknown, what is tried again, D-21's
 * steps, a test message's lost answer (the owner saw it arrive; the wrong password decides nothing) and the
 * last question. The attempts by number, the fourth and fifth, are not harmless.
 */
function harmless(label, count) {
  if (label.startsWith("wrangler secret")) return count > 1;
  if (label.endsWith("/email/test")) return count <= 3;
  return /^(?:source revision|versions|wrangler (?:--version|deploy.*|delete.*)|start probe|stop runtimes|delete folder|question removed)$/.test(label) || /^(?:cloudflare|selfhost) (?:probe )?(?:GET|POST) /.test(label);
}

describe("a failure or an interrupt at each step", () => {
  // The steps are read from a run in which nothing fails, so that a new step joins the table by itself.
  test("each call made once fails, or is interrupted: the clean-up is done, the record is there, nothing secret is shown", async () => {
    const clean = createWorld();
    assert.equal((await clean.run()).exitCode, 0);
    const steps = [...clean.calls];
    for (const needed of ["hidden prompt", "question arrival", "question log", "question removed", `wrangler delete ${WORKER}`, `wrangler delete ${PROBE}`, "stop runtimes", "delete folder", "write record"]) assert.ok(steps.includes(needed), needed);
    for (let index = 0; index < steps.length; index += 1) {
      for (const what of ["fail", "interrupt"]) {
        const context = `${what} at call ${index + 1}, ${steps[index]}`;
        const world = createWorld({ at: (_label, _count, call) => (call === index + 1 ? what : undefined) });
        const result = await world.run().catch((error) => assert.fail(`${context}: ${error?.name}`));
        try {
          assertCleanedUp(world);
          assertNothingSecret(world, result);
        } catch (error) {
          throw new Error(`${context}: ${error.message}`);
        }
        if (what === "interrupt") {
          const asksAfter = world.calls.slice(index + 1).filter((label) => /question|prompt/.test(label));
          assert.deepEqual(asksAfter, [], `${context}: nothing is asked afterwards`);
          // Also while the record is written or completed, and at the last question: the record says so.
          assert.equal(result.exitCode, 1, context);
          assert.match(lastRecord(world), /Stopped: interrupted, at: \S/, context);
          if (/ record$/.test(steps[index])) assert.match(lastRecord(world), /Stopped: interrupted, at: writing the record/, context);
        } else if (steps[index] !== "write record") {
          assert.ok(world.written.length > 0, context);
          const count = steps.slice(0, index + 1).filter((label) => label === steps[index]).length;
          assert.equal(result.exitCode, harmless(steps[index], count) ? 0 : 1, context);
          if (result.exitCode !== 0) assert.match(lastRecord(world), /Stopped: |not a pass|not confirmed/, context);
        }
      }
    }
  });

  test("each call that keeps failing: the rest of the clean-up is done and what is left is named", async () => {
    const clean = createWorld();
    await clean.run();
    for (const label of new Set(clean.calls)) {
      const world = createWorld({ at: (given) => (given === label ? "fail" : undefined) });
      const result = await world.run();
      assertNothingSecret(world, result);
      const shown = world.printed.join("\n");
      for (const worker of [WORKER, PROBE]) {
        if (label === `wrangler delete ${worker}`) assert.match(shown, new RegExp(`NOT CONFIRMED.*${worker}`));
        else if (world.state.deployed.has(worker)) assert.ok(world.state.deleted.has(worker), `${label}: ${worker}`);
      }
      if (label === "delete folder") assert.ok(/NOT CONFIRMED/.test(shown) && world.printed.some((line) => line.includes("NOT CONFIRMED") && line.includes(FOLDER)));
      else assert.equal(world.state.folder, null, label);
      if (label === "stop runtimes") assert.match(shown, /NOT CONFIRMED.*workerd/);
      else assert.equal(world.state.running.size, 0, label);
      if (/delete|stop runtimes/.test(label)) {
        assert.equal(result.exitCode, 1, label);
        assert.match(lastRecord(world), /NOT CONFIRMED/, label);
      }
    }
  });

  test("what is still there after a clean-up that reports no error is named, in the output and the record", async () => {
    for (const [options, named] of [[{ listed: [WORKER] }, WORKER], [{ listed: [PROBE] }, PROBE], [{ folderStays: true }, "folder"], [{ runtimeStays: true }, "workerd"]]) {
      const world = createWorld(options);
      const result = await world.run();
      assert.equal(result.exitCode, 1, named);
      assert.ok(world.printed.some((line) => line.startsWith("NOT CONFIRMED") && line.includes(named)), named);
      const left = lastRecord(world).split("\n").filter((line) => line.endsWith(": NOT CONFIRMED"));
      assert.ok(left.length === 1 && left[0].includes(named), named);
      assert.deepEqual([result.hosts.cloudflare.result, result.hosts.selfhost.result], ["pass", "pass"]);
    }
  });

  test("a deploy or a build that ends with an error code or a time-out, without throwing", async () => {
    for (const how of [{ code: 1 }, { code: null, timedOut: true }, { code: 0, timedOut: true }]) {
      const failed = createWorld({ ended: (label) => (label === "deploy command" ? how : undefined) });
      assert.equal((await failed.run()).exitCode, 1);
      assert.match(lastRecord(failed), /Stopped: The deploy failed, at: Cloudflare: the deploy/);
      // Nothing of the mailbox left the script, to either host.
      assert.deepEqual(failed.calls.filter((label) => /^(?:cloudflare|selfhost) /.test(label)), []);
      assertCleanedUp(failed);
      for (const [label, text] of [["wrangler deploy", /Durable Object.*Cloudflare: not measured \(its deploy failed\)/], ["wrangler deploy --dry-run", /Durable Object.*Self-hosted: not measured \(it could not be built\)/]]) {
        const world = createWorld({ ended: (given) => (given === label ? how : undefined) });
        assert.equal((await world.run()).exitCode, 0, label);
        assert.match(lastRecord(world), text);
        assertCleanedUp(world);
      }
    }
  });

  test("an interrupt while a test message is under way is recorded as no answer, not as not tried", async () => {
    for (const [count, row] of [[1, /Message to the mailbox \| 465 .*no answer/], [2, /Message to the mailbox \| 587 .*no answer/], [3, /Wrong password \| 465 .*no answer/], [4, /by its number \| 465 .*no answer/], [5, /by its number \| 587 .*no answer/]]) {
      const world = createWorld({ at: (label, given) => (label === "cloudflare POST /api/v1/settings/email/test" && given === count ? "interrupt" : undefined) });
      await world.run();
      assert.match(lastRecord(world), row);
    }
  });

  test("each request has its route's limit, and the short one in the clean-up", async (t) => {
    // Timers that end only when told, so that each is seen to reach the request's own signal.
    const limits = [];
    t.mock.method(AbortSignal, "timeout", (ms) => {
      const controller = new AbortController();
      limits.push({ ms, controller });
      return controller.signal;
    });
    const world = createWorld();
    const { fetch } = world.effects;
    const seen = [];
    world.effects.fetch = async (url, init) => {
      // The browser's own limit, then the route's: the shorter one counts.
      const [first, second] = limits.slice(-2);
      const shorter = first.ms < second.ms ? first : second;
      const answer = await fetch(url, init);
      const early = init.signal.aborted;
      shorter.controller.abort();
      seen.push({ test: url.endsWith("/email/test"), cleaning: world.calls.includes("question log"), limit: shorter.ms, ends: !early && init.signal.aborted });
      return answer;
    };
    await world.run();
    assert.ok(seen.length > 0 && seen.every(({ ends }) => ends), "the limit ends the request it is for");
    const of = (wanted) => [...new Set(seen.filter(wanted).map(({ limit }) => limit))];
    const [tests] = [of(({ test: isTest }) => isTest)];
    assert.ok(tests.length === 1 && tests[0] > 50_000, String(tests));
    assert.deepEqual(of(({ test: isTest, cleaning }) => !isTest && !cleaning), [30_000]);
    assert.deepEqual(of(({ cleaning }) => cleaning), [15_000]);
  });

  test("email that cannot be turned off is named, and the Workers and the folder still go", async () => {
    let cleaning = false;
    const world = createWorld({ extra: (kind, method, pathname) => (cleaning && kind === "cloudflare" ? "drop" : undefined), at: (label) => { if (label === "question log") cleaning = true; } });
    const result = await world.run();
    assert.equal(result.exitCode, 1);
    assert.ok(world.printed.some((line) => /NOT CONFIRMED/.test(line) && /email/i.test(line) && line.includes("Cloudflare")));
    assert.ok(world.state.deleted.has(WORKER) && world.state.deleted.has(PROBE) && world.state.folder === null);
    assert.equal(world.state.endings.local, "off");
  });

  test("a session that ended is signed in again to turn email off", async () => {
    const world = createWorld({ at: (label) => { if (label === "question log") world.cloud.session = null; } });
    assert.equal((await world.run()).exitCode, 0);
    assertCleanedUp(world);
  });

  test("an interrupt ends a wait at once: a message's request, and a prompt", async () => {
    const hanging = createWorld({ extra: (_kind, _method, pathname) => (pathname.endsWith("/email/test") ? "hang" : undefined) });
    const running = hanging.run();
    while (!hanging.calls.some((label) => label.endsWith("/email/test"))) await new Promise((resolve) => setImmediate(resolve));
    const before = performance.now();
    hanging.controller.abort();
    assert.equal((await running).exitCode, 1);
    assert.ok(performance.now() - before < 5_000);
    assertCleanedUp(hanging);

    const prompting = createWorld();
    prompting.effects.terminal.readHidden = () => new Promise(() => {});
    const waiting = prompting.run();
    await new Promise((resolve) => setTimeout(resolve, 20));
    prompting.controller.abort();
    assert.equal((await waiting).exitCode, 1);
    assert.equal(prompting.state.deployed.size, 0);
    assertCleanedUp(prompting);
  });

  test("a failure after the messages were sent still asks about them", async () => {
    const world = createWorld({ at: (label) => (label === "start installation" ? "fail" : undefined) });
    const result = await world.run();
    assert.equal(world.counts.get("question arrival"), 2);
    assert.equal(world.counts.get("question log"), 1);
    assert.equal(result.hosts.cloudflare.result, "pass");
    assert.match(lastRecord(world), /Stopped: .*at: Self-hosted/);
    const inside = createWorld({ extra: (kind, _method, pathname, count) => (kind === "cloudflare" && pathname === "/api/v1/settings/email" && count >= 3 ? "drop" : undefined) });
    const half = await inside.run();
    // The other host still has its turn, and the first reason stays the run's.
    assert.equal(inside.counts.get("question arrival"), 4);
    assert.equal(inside.local.sent.length, 5);
    assert.deepEqual([half.exitCode, half.hosts.selfhost.result], [1, "pass"]);
    assert.match(lastRecord(inside), /Stopped: .*at: Cloudflare/);
    const both = createWorld({ extra: (_kind, _method, pathname) => (pathname === "/api/v1/session/sign-in" ? refusal(401, "signin_failed") : undefined) });
    await both.run();
    assert.match(lastRecord(both), /Stopped: .*at: Cloudflare: sign-in[^]*Failed later: .*at: Self-hosted: sign-in/);
  });
});

describe("the messages", () => {
  test("a sign-in refused with the typed password is not tried again on that host; the other host still runs", async () => {
    const world = createWorld({ send: ({ kind, typed }) => (kind === "cloudflare" && typed ? { outcome: "refused", status: 534, step: "sign_in" } : undefined) });
    const result = await world.run();
    assert.deepEqual(world.cloud.sent.map(({ port, number, typed }) => [port, number, typed]), [[465, false, true], [465, true, false], [587, true, false]]);
    assert.equal(world.local.sent.length, 5);
    assert.equal(world.counts.get("question arrival"), 2, "only the other host's are asked about");
    assert.match(lastRecord(world), /not tried/);
    assert.equal(result.hosts.cloudflare.result, "not a pass");
    assert.equal(result.hosts.selfhost.result, "pass");
    assert.equal(result.exitCode, 1);
  });

  test("the wrong password goes by a form that delivered, once", async () => {
    const world = createWorld({ send: ({ port, typed }) => (typed && port === 465 ? { outcome: "not_reached" } : undefined) });
    await world.run();
    for (const it of [world.cloud, world.local]) assert.deepEqual(it.sent.filter(({ typed, number }) => !typed && !number).map(({ port }) => port), [587]);
    const neither = createWorld({ send: ({ typed }) => (typed ? { outcome: "not_reached" } : undefined) });
    await neither.run();
    assert.deepEqual(neither.cloud.sent.filter(({ typed, number }) => !typed && !number).map(({ port }) => port), [465]);
    assert.equal(neither.counts.get("question arrival"), undefined, "nothing was sent, so nothing is asked");
  });

  test("a message without an answer or not confirmed is asked about and never sent again", async () => {
    for (const given of ["drop", { http: 500, code: "internal_error" }, { http: 503, code: "other_busy" }, { outcome: "unconfirmed" }]) {
      const world = createWorld({ send: ({ kind, port, typed }) => (kind === "cloudflare" && port === 587 && typed ? given : undefined) });
      const result = await world.run();
      assert.equal(world.cloud.sent.filter(({ port, typed }) => port === 587 && typed).length, 1);
      assert.equal(world.counts.get("question arrival"), 4);
      assert.equal(result.exitCode, 0, "the owner saw it arrive");
    }
  });

  test("a message is tried again after a refusal that certainly sent nothing", async () => {
    for (const given of [{ http: 503, code: "deployment_key_missing" }, { http: 503, code: "deployment_key_mismatch" }, { http: 404, code: "not_found" }]) {
      let refused = 0;
      const world = createWorld({ send: ({ kind, typed }) => (kind === "cloudflare" && typed && refused < 2 ? ((refused += 1), given) : undefined) });
      assert.equal((await world.run()).exitCode, 0);
      assert.equal(refused, 2);
    }
    const forever = createWorld({ send: ({ kind, typed }) => (kind === "cloudflare" && typed ? { http: 503, code: "deployment_key_missing" } : undefined) });
    const result = await forever.run();
    assert.match(lastRecord(forever), /not sent \(deployment_key_missing\)/);
    assert.equal(result.hosts.cloudflare.result, "not a pass");
    const tries = forever.cloud.sent.filter(({ typed, port }) => typed && port === 465);
    assert.ok(tries.at(-1).at - tries[0].at <= SPREAD_LIMIT_MS + 10_000 && tries.length > 5);
  });

  test("a save is tried again while a new version spreads, and read again when its version moved", async () => {
    const replies = [() => "drop", () => new Response("<html>", { status: 404 }), () => new Response("", { status: 502 }), () => refusal(503, "deployment_key_missing"), () => refusal(503, "deployment_key_mismatch"), () => refusal(409, "settings_changed")];
    const world = createWorld({ extra: (kind, method, pathname, count) => (kind === "cloudflare" && method === "POST" && /settings\/(?:email|installation)$/.test(pathname) ? replies[count - 1]?.() : undefined) });
    assert.equal((await world.run()).exitCode, 0);
    assert.equal(world.cloud.sent.length, 5);
    // The save was made and its answer lost: the version moved, and the next save reads it.
    let lost = false;
    const moved = createWorld();
    const { fetch } = moved.effects;
    moved.effects.fetch = async (url, init) => {
      const answer = await fetch(url, init);
      if (!lost && url === `${CLOUD}/api/v1/settings/email`) {
        lost = true;
        throw new Error("answer lost");
      }
      return answer;
    };
    assert.equal((await moved.run()).exitCode, 0);
    assert.equal(lost, true);
  });

  test("set-up whose answer was lost is taken as made", async () => {
    let lost = false;
    const world = createWorld();
    const { fetch } = world.effects;
    world.effects.fetch = async (url, init) => {
      const answer = await fetch(url, init);
      if (!lost && url === `${CLOUD}/api/v1/setup`) {
        lost = true;
        throw new Error("answer lost");
      }
      return answer;
    };
    assert.equal((await world.run()).exitCode, 0);
  });

  test("set-up is tried again while its code spreads", async () => {
    const world = createWorld({ extra: (kind, _method, pathname, count) => (kind === "cloudflare" && pathname === "/api/v1/setup" ? [refusal(409, "setup_code_not_configured"), refusal(409, "setup_code_replaced")][count - 1] : undefined) });
    assert.equal((await world.run()).exitCode, 0);
    assert.equal(world.counts.get("cloudflare POST /api/v1/setup"), 3);
  });

  test("a message's request waits long enough for the product's 50 seconds", () => {
    assert.ok(TEST_REQUEST_TIMEOUT_MS >= 70_000);
    assert.ok(REQUEST_TIMEOUT_MS < TEST_REQUEST_TIMEOUT_MS);
  });

  test("in spam counts as delivered and is recorded; not there does not", async () => {
    const spam = createWorld({ answers: { arrival: ["s", "a", "a", "a"] } });
    assert.equal((await spam.run()).exitCode, 0);
    assert.match(lastRecord(spam), /in spam/);
    const missing = createWorld({ answers: { arrival: ["a", "n", "a", "a"] } });
    const result = await missing.run();
    assert.equal(result.exitCode, 1);
    assert.equal(result.hosts.cloudflare.goesBack, true);
    assert.match(lastRecord(missing), /Cloudflare: not a pass/);
    assert.match(lastRecord(missing), /goes back to the product owner/);
    assert.ok(missing.printed.some((line) => /spam/.test(line) && /minutes/.test(line)));
  });
});

describe("what the record and the last lines say", () => {
  test("a message that arrived is also asked about its subject and text, which does not decide the gate", async () => {
    const world = createWorld({ answers: { arrival: ["a", "s", "n", "a"], reading: ["s", "t", "w"] } });
    await world.run();
    assert.equal(world.counts.get("question reading"), 3, "not for one that is not there");
    for (const seen of [/465 .*\| arrived; subject wrong \|/, /587 .*\| in spam; text wrong \|/, /465 .*\| not there \|/, /587 .*\| arrived; both wrong \|/]) assert.match(lastRecord(world), seen);
    const pass = createWorld({ answers: { reading: "w" } });
    assert.equal((await pass.run()).exitCode, 0);
  });

  const named = (body) => ({ extra: (kind, method, pathname, count) => (kind === "cloudflare" && method === "GET" && pathname === "/api/v1/settings" && count === 1 ? json(200, body) : undefined) });
  const wrongPassword = (given) => ({ send: ({ kind, typed, number }) => (kind === "cloudflare" && !typed && !number ? given : undefined) });
  const byNumber = (given) => ({ send: ({ kind, number, port }) => (kind === "cloudflare" && number && port === 465 ? given : undefined) });
  const other = { installation: { version: 1 }, email: { version: 1 } };
  for (const [what, options, expected, exitCode, alsoPrinted] of [
    ["another kind of host", named({ ...other, ...HOST_WORDS.selfhost }), /Result[^]*- Settings names the host as selfhost, not the expected cloudflare[^]*## Cloudflare\n/, 0, /not the expected cloudflare/],
    ["an unknown kind of host", named({ ...other, ...Object.fromEntries([["host", null]]) }), /Result[^]*- Settings names the host as unknown, not the expected cloudflare[^]*## Cloudflare\n/, 0, /as unknown/],
    ["no kind of host read", { extra: (kind, _method, pathname) => (kind === "cloudflare" && pathname === "/api/v1/session/sign-in" ? refusal(401, "signin_failed") : undefined) }, /Result[^]*- the kind of host in Settings was not read[^]*- the wrong password was not tried: the run stopped before it[^]*## Cloudflare\n/, 1, /was not read/],
    ["a wrong password that was accepted", wrongPassword({ outcome: "accepted", status: 250 }), /Result[^]*- the wrong password was NOT refused at the sign-in: accepted[^]*## Cloudflare\n/, 0, /NOT refused at the sign-in/],
    ["a wrong password that was not reached", wrongPassword({ outcome: "not_reached" }), /the wrong password was NOT refused at the sign-in: not_reached/, 0, /NOT refused/],
    ["a connection lost after a reply over encryption", byNumber({ outcome: "connection_lost" }), /Cloudflare: not a pass: the wrong certificate was taken\. the wrong certificate was taken on port 465 \(From the start\)\n/, 1, /Cloudflare: not a pass: the wrong certificate was taken/],
    ["a reply that ran out after encryption", byNumber({ outcome: "timed_out", step: "reply" }), /port 465 \(From the start\) \(a reply over encryption did not come in time: look closer\)/, 1, /look closer/],
    ["workerd's log with both reasons", { reasons: { NotValidForName: true, UnknownIssuer: true } }, /held NotValidForName: yes; UnknownIssuer: yes/, 0],
    ["workerd's log with neither", { reasons: { NotValidForName: false, UnknownIssuer: false } }, /held NotValidForName: no; UnknownIssuer: no/, 0],
    ["how long an attempt took", {}, /Message to the mailbox \| 465 .*\| accepted \| 250 \| – \| 1\.6 \| 1 \|/, 0],
    ["a checkout with local changes", { localChanges: "yes" }, /local changes in site-studio\/ \(run records aside\): yes/, 0],
    ["a checkout without", { localChanges: "no" }, /local changes in site-studio\/ \(run records aside\): no/, 0],
  ]) {
    test(what, async () => {
      const world = createWorld(options);
      assert.equal((await world.run()).exitCode, exitCode);
      assert.match(lastRecord(world), expected);
      if (alsoPrinted) assert.match(world.printed.join("\n"), alsoPrinted);
    });
  }

  test("nothing is said to have been used that was not reached", async () => {
    const full = createWorld();
    await full.run();
    for (const text of [/with one line more/, /made-up user name/]) assert.match(lastRecord(full), text);
    const stopped = createWorld({ ended: (label) => (label === "deploy command" ? { code: 1 } : undefined) });
    await stopped.run();
    for (const text of [/with one line more/, /made-up user name/, /NOT refused/, /was not read/]) assert.doesNotMatch(lastRecord(stopped), text);
  });
});

describe("judging", () => {
  const [tls, starttls] = FORMS;
  const attempt = (outcome, step = null) => ({ outcome, step });

  test("an attempt with the server's number: refused, taken, or not shown", () => {
    for (const form of FORMS) {
      assert.equal(judgeNumber(form, attempt("secure_failed")), "refused");
      for (const outcome of ["accepted", "unconfirmed", "sign_in_not_offered"]) assert.equal(judgeNumber(form, attempt(outcome)), "taken", outcome);
      for (const step of ["sign_in", "sender", "recipient", "data", "message"]) assert.equal(judgeNumber(form, attempt("refused", step)), "taken", step);
      for (const outcome of ["not_reached", "no_secure", "timed_out", "no answer", "not sent"]) assert.equal(judgeNumber(form, attempt(outcome)), "not shown", outcome);
      assert.equal(judgeNumber(form, null), "not shown");
    }
    for (const given of [attempt("refused", "greeting"), attempt("refused", "hello"), attempt("not_smtp"), attempt("connection_lost")]) {
      assert.equal(judgeNumber(tls, given), "taken");
      assert.equal(judgeNumber(starttls, given), "not shown");
    }
  });

  const tried = (answers, numbers) => ({
    complete: true,
    messages: FORMS.map((_, index) => ({ attempt: attempt("accepted"), answer: answers[index] })),
    numbers: FORMS.map((_, index) => ({ attempt: numbers[index] })),
  });
  const refused = attempt("secure_failed");

  test("a host passes only with both forms delivered and both wrong certificates refused", () => {
    assert.deepEqual(judgeHost(tried(["arrived", "in spam"], [refused, refused])), { result: "pass", missing: [], goesBack: false });
    const one = judgeHost(tried(["arrived", "not there"], [refused, refused]));
    assert.deepEqual([one.result, one.goesBack], ["not a pass", true]);
    assert.equal(one.missing.length, 1, "a refusal does not count for a form that did not deliver, nor is it missed");
    const unshown = judgeHost(tried(["arrived", "arrived"], [refused, attempt("not_reached")]));
    assert.deepEqual([unshown.result, unshown.goesBack], ["not a pass", true]);
    const none = judgeHost(tried(["not there", "not there"], [refused, refused]));
    assert.deepEqual([none.result, none.goesBack], ["not a pass", false]);
    assert.equal(judgeHost(null).result, "not a pass");
    assert.equal(judgeHost({ ...tried(["arrived", null], [refused, refused]), complete: false }).goesBack, false, "a run cut short decides nothing");
  });

  const lost = attempt("connection_lost", "secure");
  const DROPPED = "dropped while securing, no sign-in sent";
  const CONDITIONAL = "pass only if the product owner rules that a connection dropped while securing counts as a refusal (D-1)";
  const droppedOn = (form) => `the connection was dropped while securing, with no sign-in sent, on port ${form.port} (${form.name})`;

  test("a connection dropped while securing is an answer of its own, on both forms; without a step it is taken from the start, and not shown by STARTTLS", () => {
    for (const form of FORMS) {
      assert.equal(judgeNumber(form, lost), DROPPED);
      assert.equal(judgeNumber(form, attempt("connection_lost")), form === tls ? "taken" : "not shown");
    }
  });

  test("dropped while securing, beside a refusal or on both forms: a pass only by the product owner's ruling", () => {
    for (const [numbers, missing] of [[[lost, refused], [tls]], [[refused, lost], [starttls]], [[lost, lost], [tls, starttls]]]) {
      assert.deepEqual(judgeHost(tried(["arrived", "in spam"], numbers)), { result: CONDITIONAL, missing: missing.map(droppedOn), goesBack: true });
    }
  });

  test("dropped while securing, beside a certificate that was taken: taken, in both orders", () => {
    for (const numbers of [[lost, attempt("accepted")], [attempt("accepted"), lost]]) {
      const { result, missing, goesBack } = judgeHost(tried(["arrived", "arrived"], numbers));
      assert.deepEqual([result, goesBack], ["not a pass: the wrong certificate was taken", false]);
      assert.ok(missing.includes(droppedOn(FORMS[numbers.indexOf(lost)])), missing.join("; "));
    }
  });

  test("dropped while securing, beside an attempt that is not shown: not a pass, both named", () => {
    for (const numbers of [[lost, attempt("not_reached")], [attempt("not_reached"), lost]]) {
      const { result, missing, goesBack } = judgeHost(tried(["arrived", "arrived"], numbers));
      assert.deepEqual([result, goesBack, missing.length], ["not a pass", true, 2]);
      assert.ok(missing.includes(droppedOn(FORMS[numbers.indexOf(lost)])), missing.join("; "));
    }
  });

  test("dropped while securing, beside a form that did not deliver: not a pass; named only for a form that did", () => {
    const other = judgeHost(tried(["arrived", "not there"], [lost, refused]));
    assert.deepEqual(other, { result: "not a pass", missing: [droppedOn(tls), "no message was delivered by port 587 (STARTTLS)"], goesBack: true });
    const same = judgeHost(tried(["arrived", "not there"], [refused, lost]));
    assert.deepEqual(same, { result: "not a pass", missing: ["no message was delivered by port 587 (STARTTLS)"], goesBack: true });
  });

  test("dropped while securing in a run cut short goes back to nobody", () => {
    const { result, goesBack } = judgeHost({ ...tried(["arrived", "arrived"], [lost, refused]), complete: false });
    assert.deepEqual([result, goesBack], [CONDITIONAL, false]);
  });

  const QUESTION = "This goes back to the product owner with one question to rule: whether a connection dropped while securing counts as a refusal (D-1)";
  const CHOICES = "This goes back to the product owner with D-1's choices: one form alone, D-5 (b), or a failure";

  for (const [kind, name, otherKind, otherName] of [["cloudflare", "Cloudflare", "selfhost", "Self-hosted"], ["selfhost", "Self-hosted", "cloudflare", "Cloudflare"]]) {
    for (const ports of [[465, 587], [465], [587]]) {
      test(`a whole run, dropped while securing on ${name}, port ${ports.join(" and ")}: the question to rule, in the record and in the last lines`, async () => {
        const world = createWorld({ send: (message) => (message.kind === kind && message.number && ports.includes(message.port) ? { outcome: "connection_lost", step: "secure" } : undefined) });
        const result = await world.run();
        assert.equal(result.exitCode, 1);
        assert.equal(result.stopped, null);
        assert.deepEqual([result.hosts[kind].result, result.hosts[kind].goesBack, result.hosts[otherKind].result], [CONDITIONAL, true, "pass"]);
        const missing = FORMS.filter(({ port }) => ports.includes(port)).map(droppedOn).join("; ");
        const record = lastRecord(world);
        const [, results] = /## Result\n([^]*?)\n## /.exec(record);
        assert.ok(results.includes(`- ${name}: ${CONDITIONAL}. ${missing}\n  - ${QUESTION}\n`), results);
        assert.ok(results.includes(`- ${otherName}: pass\n`), results);
        assert.ok(results.includes("- The run: not a pass on both hosts, or not complete\n"), results);
        assert.ok(!record.includes(CHOICES) && !/look closer/.test(record));
        const rows = record.split("\n").filter((line) => /^\| Server by its number .*\| connection_lost \| – \| secure \| 1\.6 \| 1 \| wrong certificate: dropped while securing, no sign-in sent \|$/.test(line));
        assert.deepEqual(rows.map((line) => Number(line.split(" | ")[1])), ports);
        assert.ok(world.printed.includes(`${name}: ${CONDITIONAL} (${missing}). ${QUESTION}.`), world.printed.slice(-4).join("\n"));
        assertNothingSecret(world, result);
        assertCleanedUp(world);
      });
    }
  }

  test("every other case that goes back names D-1's choices, in the record and in the last lines, also beside a dropped connection", async () => {
    for (const given of [undefined, { outcome: "connection_lost", step: "secure" }]) {
      const world = createWorld({ answers: { arrival: ["a", "n", "a", "a"] }, send: ({ kind, number }) => (kind === "cloudflare" && number ? given : undefined) });
      const result = await world.run();
      assert.equal(result.hosts.cloudflare.result, "not a pass");
      for (const text of [lastRecord(world), world.printed.join("\n")]) assert.deepEqual([text.includes(CHOICES), text.includes(QUESTION)], [true, false]);
    }
  });

  test("a user name that the words for a dropped connection hold is asked again", async () => {
    // Pieces of each new fixed text: the attempt's answer, the host's result, what is missing, the question.
    for (const piece of ["no sign-in sent", "pass only if", "dropped while securing, with no", "one question to rule"]) {
      const mailbox = madeUpMailbox();
      const world = createWorld({ mailbox, typed: [mailbox.address, piece, mailbox.user, mailbox.typed] });
      await world.run();
      assert.equal(world.state.prompts, 4, piece);
    }
  });

  test("a certificate that was taken fails the gate whatever was delivered", async () => {
    assert.equal(judgeHost(tried(["arrived", "arrived"], [refused, attempt("refused", "sign_in")])).result, "not a pass: the wrong certificate was taken");
    assert.equal(judgeHost(tried(["not there", "not there"], [attempt("accepted"), refused])).result, "not a pass: the wrong certificate was taken");
    const world = createWorld({ send: ({ kind, number }) => (kind === "selfhost" && number ? { outcome: "refused", status: 535, step: "sign_in" } : undefined) });
    const result = await world.run();
    assert.equal(result.exitCode, 1);
    assert.match(lastRecord(world), /Self-hosted: not a pass: the wrong certificate was taken/);
  });

  test("the words are the product's own", () => {
    assert.deepEqual([...OUTCOMES], [...shared.EMAIL_SEND_OUTCOMES]);
    assert.deepEqual([...STEPS], [...shared.SMTP_STEPS, ...shared.SMTP_LIMITS]);
    assert.deepEqual(FORMS.map(({ encryption }) => encryption), [...shared.SMTP_ENCRYPTIONS]);
  });
});

describe("the log question and the last one", () => {
  test("each answer is recorded in fixed words, with what it means for wording.md", async () => {
    for (const [answers, expected, ruling] of [
      [{ log: "y", which: "n" }, /yes, NotValidForName/, false],
      [{ log: "y", which: "o" }, /yes, something else/, true],
      [{ log: "n" }, /showed the reason: no/, true],
      [{ log: "c" }, /could not tell/, true],
    ]) {
      const world = createWorld({ answers });
      assert.equal((await world.run()).exitCode, 0, "the log does not decide the gate");
      assert.match(lastRecord(world), expected);
      assert.equal(/needs a ruling before build 6/.test(lastRecord(world)), ruling);
      const times = world.cloud.sent.slice(3).map(({ at }) => new Date(at).toISOString().slice(0, 16));
      for (const time of times) assert.ok(world.printed.some((line) => line.includes(time) && /UTC|Z/.test(line)));
      assert.ok(world.printed.some((line) => /Observability/.test(line) && line.includes(WORKER)));
    }
  });

  test("the record is there before the last question, says not confirmed, and is then completed", async () => {
    const world = createWorld({ answers: { removed: "n" }, at: (label) => { if (label === "question removed") assert.equal(world.written.length, 1); } });
    const result = await world.run();
    assert.equal(result.exitCode, 0);
    assert.match(world.written[0], /removed: not confirmed/i);
    assert.match(world.written[1], /removed: no/i);
    assert.ok(world.printed.some((line) => /app password/.test(line) && /remove/i.test(line)));
  });

  test("a record that cannot be written, or completed, fails the run", async () => {
    for (const label of ["write record", "rewrite record"]) {
      const world = createWorld({ at: (given) => (given === label ? "fail" : undefined) });
      const result = await world.run();
      assert.equal(result.exitCode, 1, label);
      assertCleanedUp(world);
    }
  });
});

describe("the older questions (D-21)", () => {
  test("every test route and the control are asked on Cloudflare, and the clock three times on each host", async () => {
    const world = createWorld({ differences: [0, 312, 0] });
    await world.run();
    for (const { method, path: route } of TEST_ROUTES) assert.equal(world.counts.get(`cloudflare ${method} ${route}`), 1, route);
    assert.equal(world.calls.filter((label) => /^cloudflare (?:GET|POST) \/api\/v1\/test\//.test(label)).length, TEST_ROUTES.length + 1);
    assert.equal(world.counts.get("cloudflare probe GET /clock"), PROBE_CALLS);
    assert.equal(world.counts.get("selfhost probe GET /clock"), PROBE_CALLS);
    assert.equal(PROBE_CALLS, 3);
    assert.equal(lastRecord(world).match(/0 ms, 312 ms, 0 ms/g).length, 2);
    assert.match(lastRecord(world), /every test route answered as the made-up one: yes/i);
  });

  test("they do not decide the gate", async () => {
    const world = createWorld({
      extra: (kind, _method, pathname) => {
        if (pathname === TEST_ROUTES[0].path) return refusal(401, "not_signed_in");
        return kind.endsWith("probe") ? json(200, { differenceMs: 1, hash: "x" }) : undefined;
      },
    });
    const result = await world.run();
    assert.equal(result.exitCode, 0);
    assert.match(lastRecord(world), /every test route answered as the made-up one: NO/i);
    assert.match(lastRecord(world), /not measured/);
  });

  test("the script's list is the test routes' own", () => {
    const declared = [...read("shared/testRoutes.ts").matchAll(/method: "([A-Z]+)",\s+path: "([^"]+)"/g)].map(([, method, route]) => ({ method, path: route }));
    assert.equal(declared.length, 6);
    assert.deepEqual([...TEST_ROUTES].map((route) => ({ ...route })), declared);
  });

  test("the probe has the app's compatibility date and flags, one SQLite object, and answers one number", () => {
    const parse = (file) => JSON.parse(read(file).split(/\r?\n/).filter((line) => !line.trim().startsWith("//")).join("\n"));
    const app = parse("deploy/cloudflare/wrangler.jsonc");
    const probe = parse(CLOCK_CONFIG);
    assert.equal(probe.compatibility_date, app.compatibility_date);
    assert.deepEqual(probe.compatibility_flags, app.compatibility_flags);
    assert.deepEqual(probe.migrations, [{ tag: "v1", new_sqlite_classes: ["Clock"] }]);
    assert.deepEqual(probe.durable_objects.bindings, [{ name: "CLOCK", class_name: "Clock" }]);
    assert.equal(probe.main, "clock.ts");
    for (const other of ["vars", "assets", "kv_namespaces", "routes"]) assert.equal(probe[other], undefined, other);
    const code = read("deploy/probe/clock.ts").replace(/^\s*\/\/.*$/gm, "");
    assert.match(code, /import \{ hashPassword \} from "\.\.\/\.\.\/server\/auth\/password"/);
    assert.equal(code.match(/Response\.json\(/g).length, 1);
    assert.match(code, /Response\.json\(\{ differenceMs: /);
    assert.doesNotMatch(code, /storage|console/);
  });
});

/** A terminal's input stand-in: raw mode as given, and what is typed as chunks. */
function fakeTty() {
  const input = new PassThrough();
  input.isTTY = true;
  input.isRaw = false;
  input.modes = [];
  input.setRawMode = (raw) => {
    input.isRaw = raw;
    input.modes.push(raw);
  };
  const output = new PassThrough();
  output.isTTY = true;
  let shown = "";
  output.on("data", (chunk) => (shown += chunk));
  return { input, output, shown: () => shown };
}

/** The listeners a stand-in has before any prompt. */
function fakeTtyListeners() {
  const { input } = fakeTty();
  return ["data", "end", "close", "error"].map((name) => input.listenerCount(name));
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("the terminal", () => {
  const SETTLE = 5;
  async function typing(chunks, ask = (terminal) => terminal.readHidden("Password: "), options = {}) {
    const tty = fakeTty();
    const interrupts = [];
    const terminal = createTerminal({ input: tty.input, output: tty.output, settleMs: SETTLE, onInterrupt: () => interrupts.push(1), ...options });
    const answer = ask(terminal).then((value) => ({ value }), (error) => ({ error }));
    await pause(SETTLE * 6);
    for (const chunk of chunks) {
      tty.input.write(chunk);
      await pause(1);
    }
    return { ...(await answer), tty, terminal, interrupts };
  }

  test("shows nothing typed, not even its length, and puts raw mode back", async () => {
    const value = lowerLetters(12);
    const { value: given, tty } = await typing([...value, "\r"]);
    assert.equal(given === value, true);
    assert.equal(tty.shown().replace(/\r?\n/g, ""), "Password: ");
    assert.deepEqual(tty.input.modes, [true, false]);
  });

  test("backspace works, also over a character of several bytes split between chunks", async () => {
    const bytes = Buffer.from("aé");
    const { value } = await typing([bytes.subarray(0, 2), bytes.subarray(2), "\x7f", "b😀", "\b", "c\n"]);
    assert.equal(value, "abc");
  });

  test("a paste ends at its first line break and the rest is dropped, also in later chunks", async () => {
    for (const chunks of [["first\r\nsecond\r"], ["first\r", "\nsecond\r"]]) {
      const { value, tty, terminal } = await typing(chunks);
      assert.equal(value, "first");
      const next = terminal.readHidden("Again: ");
      await pause(SETTLE * 6);
      tty.input.write("third\r");
      assert.equal(await next, "third");
    }
  });

  test("escape sequences are ignored, bracketed paste included, and a lone Escape takes nothing with it", async () => {
    assert.equal((await typing(["a\x1b[Ab\x1b[1;5Cc\x1bOPd\x1b[200~ef\x1b[201~\x1b]0;title\x07g\r"])).value, "abcdefg");
    assert.equal((await typing(["a\x1b", "b\r"])).value, "ab");
    assert.equal((await typing(["a\x1b", "[Ab\r"])).value, "ab");
  });

  test("Enter ends an escape sequence left open, as Escape or Alt before P or [ leaves one (SCRUM-292)", async () => {
    for (const chunks of [["a\x1bPb\r"], ["a\x1b[\r"], ["a\x1b]b", "\n"], ["a\x1b_\r\nrest\r"]]) {
      assert.equal((await typing(chunks)).value, "a", JSON.stringify(chunks));
    }
  });

  test("Ctrl+C in raw mode does what the signal does, and ends the prompt", async () => {
    for (const ask of [(terminal) => terminal.readHidden("Password: "), (terminal) => terminal.readKey("Arrived? ", ["a", "n"])]) {
      const { error, interrupts, tty } = await typing(["ab\x03c"], ask);
      assert.ok(error);
      assert.equal(interrupts.length, 1);
      assert.deepEqual(tty.input.modes, [true, false]);
    }
  });

  test("Ctrl-D ends a prompt as a closed terminal does, and what was typed is not given (SCRUM-292)", async () => {
    for (const [chunks, ask] of [
      [["\x04"]],
      [["half-a-sec\x04"]],
      [["half-a-sec", "\x04ret\r"]],
      [["ab\x1b[", "\x04"]],
      [["\x04n"], (terminal) => terminal.readKey("Arrived? ", ["a", "n"])],
    ]) {
      const { value, error, tty, interrupts } = await typing(chunks, ask);
      assert.equal(value, undefined, JSON.stringify(chunks));
      assert.match(error.message, /terminal was closed/);
      assert.deepEqual(tty.input.modes, [true, false]);
      assert.equal(tty.shown().replace(/\r?\n/g, ""), ask ? "Arrived? " : "Password: ");
      assert.equal(interrupts.length, 0);
    }
    // After the line break it is what is left of a paste, and is dropped.
    assert.equal((await typing(["abc\r\x04"])).value, "abc");
  });

  test("the run's interrupt, or a closed input, ends a prompt and puts raw mode back", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), SETTLE * 8);
    const aborted = await typing([], undefined, { signal: controller.signal });
    assert.ok(aborted.error);
    assert.equal(aborted.tty.input.isRaw, false);
    // The input's end alone, its destruction, and an input closed before the question.
    for (const close of [(input) => input.emit("end"), (input) => input.end(), (input) => input.destroy()]) {
      const tty = fakeTty();
      const terminal = createTerminal({ input: tty.input, output: tty.output, settleMs: SETTLE, onInterrupt: () => {} });
      const closedInput = terminal.readHidden("Password: ");
      setTimeout(() => close(tty.input), SETTLE * 4);
      await assert.rejects(closedInput, /closed/);
      assert.equal(tty.input.isRaw, false);
    }
    const gone = fakeTty();
    gone.input.destroy();
    await assert.rejects(createTerminal({ input: gone.input, output: gone.output, settleMs: SETTLE, onInterrupt: () => {} }).readHidden("Password: "), /closed/);
  });

  test("raw mode that cannot be had ends the prompt before its question: told by an error event, as Node does, or thrown", async () => {
    for (const fails of [(input) => input.emit("error", new Error("raw")), () => { throw new Error("raw"); }]) {
      const tty = fakeTty();
      tty.input.setRawMode = () => fails(tty.input);
      const terminal = createTerminal({ input: tty.input, output: tty.output, settleMs: SETTLE, onInterrupt: () => {} });
      await assert.rejects(terminal.readHidden("Password: "), /closed/);
      await pause(SETTLE * 6);
      assert.equal(tty.shown().includes("Password"), false, "the question is not shown, since what is typed would be");
      assert.equal(tty.input.isPaused(), true, "nothing is read any more, so the process can end");
      assert.deepEqual(["data", "end", "close", "error"].map((name) => tty.input.listenerCount(name)), fakeTtyListeners());
    }
  });

  test("a question takes one of its keys alone, in either case, and not one typed before it was asked", async () => {
    const { value, tty } = await typing(["x1\x1b[A", "N"], (terminal) => terminal.readKey("Arrived? ", ["a", "n"]));
    assert.equal(value, "n");
    assert.equal(tty.shown().replace(/\r?\n/g, ""), "Arrived? ");
    const early = fakeTty();
    early.input.write("a");
    const terminal = createTerminal({ input: early.input, output: early.output, settleMs: SETTLE, onInterrupt: () => {} });
    const answer = terminal.readKey("Arrived? ", ["a", "n"]);
    await pause(SETTLE * 6);
    early.input.write("n");
    assert.equal(await answer, "n");
  });
});

describe("what is typed", () => {
  test("the address, the user name and the password are checked as the product checks them", () => {
    const { address, user, typed, password } = madeUpMailbox();
    assert.equal(checkAddress(`  ${address} `).value === address, true);
    for (const bad of ["", "name", "a b@example.test", "name@", "@example.test", "name@example.test.", `${"a".repeat(255)}@example.test`]) assert.ok(checkAddress(bad).problem, "an address was taken");
    assert.equal(checkUser("", address).value === address, true);
    assert.equal(checkUser(` ${user} `, address).value === user, true);
    for (const bad of ["abcde", "abc\u200Bdefgh", "x".repeat(257)]) assert.ok(checkUser(bad, address).problem, "a user name was taken");
    assert.equal(checkPassword(` ${typed}\t`, user).value === password, true);
    for (const bad of ["", "a b c d e f g", "x".repeat(257), "abcd\u0007efgh", user]) assert.ok(checkPassword(bad, user).problem, "a password was taken");
    // What passes here is never refused by the product.
    assert.equal(shared.smtpPasswordField.safeParse(checkPassword(typed, user).value).success, true);
    assert.equal(shared.smtpUserField.safeParse(checkUser(user, address).value).success, true);
    assert.equal(shared.emailSenderField.safeParse(checkAddress(address).value).success, true);
    for (const { problem } of [checkAddress(user), checkUser("abcde", address), checkPassword(user, user)]) assert.equal([address, user, "abcde"].some((value) => problem.includes(value)), false);
  });
});

/** A child process stand-in. */
function fakeChild() {
  const child = new EventEmitter();
  Object.assign(child, { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), pid: 4242, exitCode: null, signalCode: null, unref() {} });
  child.kill = () => {
    child.exitCode = 1;
    setImmediate(() => child.emit("close", 1));
    return true;
  };
  return child;
}

describe("the real effects (fake spawn: nothing is started)", () => {
  /** Calls `run` with each of `refused`, which must be refused by the runner itself, before it starts anything. */
  function assertRefused(create, refused) {
    let starts = 0;
    const run = create(() => {
      starts += 1;
      return fakeChild();
    });
    for (const args of refused) {
      assert.throws(() => run(args), (error) => error instanceof AcceptanceError && /refused|is not used by this run/.test(error.message), args.join(" "));
      assert.equal(starts, 0, `${args.join(" ")}: something was started`);
    }
  }

  test("Wrangler: the probe's deploy needs its configuration and its name; the installation's runner never deploys", async () => {
    assertRefused((spawnImpl) => createProbeWrangler({ root, probe: PROBE, spawnImpl }), [["deploy"], ["deploy", "--name", PROBE], ["deploy", "--config", CLOCK_CONFIG], ["deploy", "--config", "wrangler.toml", "--name", PROBE], ["deploy", "--config", CLOCK_CONFIG, "--name", WORKER], ["deploy", "--config", CLOCK_CONFIG, "--name", PROBE, "--name", "site-studio"], ["deploy", "--config", CLOCK_CONFIG, "--name", PROBE, "-n", "site-studio"], ["delete", "--force"], ["delete", "--name", WORKER, "--force"], ["tail", PROBE]]);
    assertRefused((spawnImpl) => createInstallationWrangler({ root, worker: WORKER, spawnImpl }), [["deploy", "--name", WORKER], ["delete", "--force"], ["delete", "--name", PROBE, "--force"]]);
    const started = [];
    const starting = createProbeWrangler({ root, probe: PROBE, spawnImpl: (command, args, options) => { const child = fakeChild(); started.push({ args, options }); setImmediate(() => child.emit("close", 0)); return child; } });
    await starting(["deploy", "--config", CLOCK_CONFIG, "--name", PROBE], { accountId: ACCOUNT_ID });
    await starting(["deploy", "--dry-run", "--outdir", FOLDER, "--config", CLOCK_CONFIG, "--name", PROBE], { accountId: ACCOUNT_ID });
    assert.equal(started.length, 2);
    assert.equal(started[0].options.shell, false);
    assert.deepEqual(started[0].options.stdio, ["pipe", "pipe", "pipe"]);
    assert.equal(started[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
  });

  test("the self-hosted configuration gains one line and nothing else, with no code in it", () => {
    const delivered = read("deploy/selfhost/config.capnp");
    for (const text of [delivered.replace(/\r\n/g, "\n"), delivered.replace(/\r?\n/g, "\r\n")]) {
      const lines = text.split("\n");
      const changed = withSetupCodeBinding(text).split("\n");
      assert.equal(changed.length, lines.length + 1);
      const at = changed.findIndex((line, index) => line !== lines[index]);
      assert.equal(changed[at].trim(), '(name = "SETUP_CODE", fromEnvironment = "SETUP_CODE"),');
      assert.equal(changed[at - 1].trim(), "bindings = [");
      assert.deepEqual([...changed.slice(0, at), ...changed.slice(at + 1)], lines);
    }
    assert.throws(() => withSetupCodeBinding("no bindings"));
  });

  test("workerd: the code and the key are in its environment alone, its network as delivered, its output never shown", async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), "smtp-acceptance-test-"));
    try {
      const fakeRoot = path.join(base, "root");
      mkdirSync(path.join(fakeRoot, "deploy", "selfhost"), { recursive: true });
      mkdirSync(path.join(fakeRoot, "dist", "worker"), { recursive: true });
      writeFileSync(path.join(fakeRoot, "deploy", "selfhost", "config.capnp"), read("deploy/selfhost/config.capnp"));
      writeFileSync(path.join(fakeRoot, "dist", "worker", "index.js"), "export default {};");
      const folders = createFolders({ tmp: base });
      const folder = folders.makeFolder();
      assert.notEqual(folder, folders.makeFolder(), "fresh each time");
      const [setupCode, deploymentKey] = [randomBytes(12).toString("hex"), randomBytes(32).toString("base64url")];
      const children = [];
      const runtimes = createRuntimes({
        root: fakeRoot,
        binary: "workerd-stand-in",
        env: { PATH: "x", deployment_key: "old", Setup_Code: "old" },
        spawnImpl: (command, args, options) => {
          const child = fakeChild();
          children.push({ command, args, options, child });
          return child;
        },
        fetch: async () => new Response("{}"),
        sleep: async () => {},
        freePort: async () => 41903,
        platform: "linux",
      });
      const started = await runtimes.startInstallation({ folder, setupCode, deploymentKey });
      assert.equal(started.origin, "http://127.0.0.1:41903");
      const { args, options, child } = children[0];
      assert.equal([setupCode, deploymentKey].some((value) => args.join(" ").includes(value)), false);
      assert.deepEqual([options.env.SETUP_CODE === setupCode, options.env.DEPLOYMENT_KEY === deploymentKey, Object.keys(options.env).length], [true, true, 3]);
      assert.deepEqual(options.stdio, ["ignore", "pipe", "pipe"]);
      assert.equal(options.windowsHide, true, "a Ctrl+C in the terminal must not reach it");
      assert.ok(args.includes("http=127.0.0.1:41903"));
      assert.ok(args.some((arg) => arg.startsWith("do-storage=") && arg.includes(folder)));
      assert.ok(args.includes(`assets=${path.join(fakeRoot, "dist", "client")}`));
      const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => path.join(entry.parentPath, entry.name));
      assert.deepEqual(files.map((file) => path.relative(folder, file).split(path.sep).join("/")).sort(), ["deploy/selfhost/config.capnp", "dist/worker/index.js"]);
      assert.equal(files.some((file) => [setupCode, deploymentKey].some((value) => readFileSync(file, "utf8").includes(value))), false);
      assert.equal(readFileSync(path.join(folder, "deploy", "selfhost", "config.capnp"), "utf8"), withSetupCodeBinding(read("deploy/selfhost/config.capnp")));

      // Only whether the two reasons were held is ever answered, also when one is split between chunks.
      assert.deepEqual(started.reasons(), { NotValidForName: false, UnknownIssuer: false });
      child.stderr.write("invalid peer certificate: NotValid");
      child.stderr.write("ForName\n");
      await pause(1);
      assert.deepEqual(started.reasons(), { NotValidForName: true, UnknownIssuer: false });
      // The same reason in the words of workerd on Linux.
      const linux = await runtimes.startInstallation({ folder, setupCode, deploymentKey });
      children.at(-1).child.stderr.write('invalid peer certificate: certificate not valid for name "mail.example.test"; ');
      await pause(1);
      assert.deepEqual(linux.reasons(), { NotValidForName: true, UnknownIssuer: false });
      assert.equal(await runtimes.stopRuntimes(), true);
      assert.equal(await folders.deleteFolder(folder), true);
      assert.equal(existsSync(folder), false);
      for (const other of [fakeRoot, base, path.join(base, "..")]) await assert.rejects(folders.deleteFolder(other));
      assert.ok(existsSync(fakeRoot));
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("a runtime that exits before it answers fails the start", async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), "smtp-acceptance-test-"));
    try {
      mkdirSync(path.join(base, "probe"));
      const child = fakeChild();
      const runtimes = createRuntimes({ root, binary: "stand-in", env: {}, spawnImpl: () => child, fetch: async () => { throw new Error("no answer"); }, sleep: async () => { child.exitCode = 1; child.emit("close", 1); }, freePort: async () => 41904, platform: "linux" });
      await assert.rejects(runtimes.startProbe({ folder: base }), /exited before it answered/);
      assert.equal(await runtimes.stopRuntimes(), true);
      const config = readFileSync(path.join(base, "probe", "clock.capnp"), "utf8");
      assert.equal(config, clockRuntimeConfig(read(CLOCK_CONFIG)));
      assert.match(config, /compatibilityDate = "2026-11-01"/);
      assert.match(config, /compatibilityFlags = \["nodejs_compat", "enable_request_signal"\]/);
      assert.match(config, /className = "Clock", uniqueKey = "[^"]+", enableSql = true/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("a runtime is killed at once when nothing can be waited for", async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), "smtp-acceptance-test-"));
    try {
      const child = fakeChild();
      const kills = [];
      child.kill = (name) => kills.push(name);
      const runtimes = createRuntimes({ root, binary: "stand-in", env: {}, spawnImpl: () => child, fetch: async () => new Response(""), sleep: async () => {}, freePort: async () => 41905, platform: "linux" });
      await runtimes.startProbe({ folder: base });
      runtimes.killNow();
      assert.deepEqual(kills, ["SIGKILL"]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("the run is given every effect it uses, wired to the signal, the interrupt and the limits", async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), "smtp-acceptance-test-"));
    try {
      const { input, output } = fakeTty();
      const controller = new AbortController();
      const spawned = [];
      const lookups = [];
      const limits = [];
      let interrupts = 0;
      const effects = await createRealEffects({
        root, worker: WORKER, probe: PROBE, signal: controller.signal, input, output,
        onInterrupt: () => (interrupts += 1),
        spawnImpl: (command) => {
          const child = fakeChild();
          spawned.push(command);
          if (command === process.execPath) setImmediate(() => child.emit("close", 0));
          return child;
        },
        lookupImpl: async (...given) => (lookups.push(given), { address: NUMBER }),
        createFetch: (given) => (limits.push(given), async () => new Response("")),
      });
      const used = new Set([...runSmtpAcceptance.toString().matchAll(/\beffects\.(\w+)/g)].map(([, name]) => name).concat("now", "clock"));
      assert.ok(used.size > 15);
      for (const name of used) assert.notEqual(effects[name], undefined, name);
      assert.equal(effects.root, root);
      assert.deepEqual(limits, [{ timeoutMs: TEST_REQUEST_TIMEOUT_MS }]);
      const [before, wall] = [effects.clock(), effects.now()];
      assert.ok(before < 1e12 && Math.abs(wall - Date.now()) < 1_000 && Math.abs(before - performance.now()) < 1_000, "the monotonic clock, and the wall's");
      assert.equal(await effects.lookup("mail.invalid"), NUMBER);
      assert.deepEqual(lookups, [["mail.invalid", { family: 4 }]]);

      // Both runners and workerd go through the given spawn.
      await effects.wrangler.installation(["--version"]);
      await effects.wrangler.probe(["--version"]);
      await effects.startProbe({ folder: base });
      assert.equal(spawned.length, 3);
      assert.match(spawned[2], /workerd/);
      effects.killNow();

      const typed = effects.terminal.readHidden("Password: ");
      input.write("\x03");
      await assert.rejects(typed);
      assert.equal(interrupts, 1);

      // After the interrupt nothing but a clean-up call is started, and no prompt opens.
      controller.abort();
      for (const result of [await effects.wrangler.installation(["--version"]), await effects.wrangler.probe(["--version"]), await effects.deployCommand(WORKER, {})]) assert.equal(result.code, null);
      assert.equal(spawned.length, 3);
      await assert.rejects(effects.terminal.readHidden("Password: "));
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  test("the process: interrupts, a closed window, and a rejection nobody handled", () => {
    const watched = () => {
      const target = Object.assign(new EventEmitter(), { exits: [], exit: (code) => target.exits.push(code) });
      const order = [];
      const controller = new AbortController();
      controller.signal.addEventListener("abort", () => order.push("interrupt"));
      const watch = watchProcess({ target, controller, killNow: () => order.push("kill"), print: () => {} });
      return { target, order, ...watch };
    };
    for (const name of ["SIGINT", "SIGTERM", "SIGBREAK"]) {
      const { target, order } = watched();
      target.emit(name);
      assert.deepEqual([order, target.exits], [["interrupt"], []], name);
      target.emit(name);
      assert.deepEqual(target.exits, [130], name);
    }
    const window = watched();
    window.target.emit("SIGHUP");
    assert.deepEqual(window.order, ["kill", "interrupt"]);
    assert.equal(window.exitCodeOf(0), 0);
    window.target.emit("unhandledRejection");
    assert.equal(window.exitCodeOf(0), 1);
  });

  test("a run that could not start says so, and one that broke off says what to delete", async () => {
    const argv = ["--name", WORKER, CONFIRM_FLAG];
    for (const [createEffects, said, notSaid] of [
      [async () => { throw new TypeError("a secret"); }, /could not start, and nothing was made: unexpected TypeError/, /by hand|a secret/],
      [async () => ({ now: () => { throw new RangeError("a secret"); } }), /broke off .*unexpected RangeError.*by hand/, /nothing was made|a secret/],
    ]) {
      const printed = [];
      assert.equal(await runFromCommandLine({ argv, terminal: true, print: (line) => printed.push(line), createEffects }), 1);
      assert.match(printed.join("\n"), said);
      assert.doesNotMatch(printed.join("\n"), notSaid);
    }
  });

  test("the record's file never overwrites an earlier one, and is completed in place", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "smtp-acceptance-test-"));
    try {
      const files = createRecordFiles({ dir: path.join(dir, "runs") });
      const first = await files.writeRecord("2026-12-19", "one");
      const second = await files.writeRecord("2026-12-19", "two");
      assert.deepEqual([first, second].map((file) => path.basename(file)), ["smtp-2026-12-19.md", "smtp-2026-12-19-2.md"]);
      await files.rewriteRecord(second, "two, completed");
      assert.deepEqual([first, second].map((file) => readFileSync(file, "utf8")), ["one", "two, completed"]);
      await assert.rejects(files.rewriteRecord(path.join(dir, "other.md"), "x"));
      await assert.rejects(files.writeRecord("../x", "x"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("the script reads no log, passes no secret on and offers no other provider", () => {
    const code = ["smtp.mjs", "smtp-prompts.mjs", "smtp-record.mjs", "typed-characters.mjs"].map((name) => read(`deploy/acceptance/${name}`).replace(/^\s*\/\/.*$/gm, "")).join("\n");
    assert.equal(code.split(PROVIDER_HOST).length, 2, "the provider's host is written once");
    assert.doesNotMatch(code, /"tail"|console\.(?:debug|info)/);
  });
});
