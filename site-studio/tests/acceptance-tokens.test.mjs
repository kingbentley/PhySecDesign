// Story 1.19, spec 13: the deployed run on access tokens (deploy/acceptance/tokens.mjs), tried against stand-ins
// only. Nothing here starts Wrangler or npm, or reaches another machine: every outside effect is a fake, but for the
// lanes' connections, which go to a server on this machine. Every password, token, key, code and cookie is made up at
// run time, and every check that could show one compares booleans, so a failing check prints none.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import http from "node:http";
import { register } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ADMIN,
  BURST_LIMIT_MS,
  CONFIRM_FLAG,
  LANES,
  LOG_CHECK_PATH,
  QUESTION_LIMIT_MS,
  RETRY_WAIT_MS,
  SETTLE_MS,
  USAGE,
  WORKER,
  createAskKey,
  createBurst,
  createRealEffects,
  createRecordWriter,
  runFromCommandLine,
  runTokensAcceptance,
  watchProcess,
} from "../deploy/acceptance/tokens.mjs";
import { ACCEPTED, REFUSED, REQUESTS, judgeBurst, summariseBurst } from "../deploy/acceptance/tokens-record.mjs";
import { AcceptanceError } from "../deploy/acceptance/two-step.mjs";
import { TokenRates } from "../server/installation/tokenRates.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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
const { ROUTES } = await import("../shared/routes.ts");
const { REFUSALS } = await import("../shared/refusal.ts");
const { ACCESS_TOKEN_PATTERN, ACCESS_TOKEN_PREFIX } = await import("../shared/accessTokens.ts");

const ORIGIN = `https://${WORKER}.acceptance-sub.workers.dev`;
const ACCOUNT_ID = randomBytes(16).toString("hex");
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const madeUp = () => randomBytes(32).toString("base64url");
const madeUpToken = () => ACCESS_TOKEN_PREFIX + madeUp();
const madeUpCode = () => Array.from({ length: 24 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)]).join("");

/** The run's calls to the installation, in order, by the product's own routes. */
const ROUTE_STEPS = {
  setup: ROUTES.setup,
  signIn: ROUTES.signIn,
  session: ROUTES.session,
  settings: ROUTES.settings,
  settingsAgentAccess: ROUTES.settingsAgentAccess,
  accessTokenCreate: ROUTES.accessTokenCreate,
};
const iso = (time) => new Date(time).toISOString();
/** The settings' other groups, of which the run reads nothing. */
const SETTINGS = {
  installation: { version: 1, installationName: ADMIN.installationName, publicAddress: ORIGIN },
  signIn: { version: 1, sessionIdleMinutes: 480, invitationDays: 7, standardUsersCreate: false, requireTwoStep: false },
  maps: { version: 1, googleMapsKey: null },
  email: { version: 1, service: "off", sender: null, key: null, smtp: null, password: null, working: false, lastAcceptedAt: null, lastFailure: null },
  host: "cloudflare",
};
/** Where a failure or an interrupt can come, in order, once the deploy has started. */
const STEPS = ["deploy", ...Object.keys(ROUTE_STEPS), "sleep", "burst", "logCheck", "askKey"];

/**
 * A made-up account, Worker, installation and terminal. The wall clock and the monotonic one, which gives every
 * interval, go together from different origins. The burst is counted by the product's own `TokenRates`. `at` maps a step to what goes wrong there: a function called as the step starts, whose answer, when
 * it gives one, replaces the step's own.
 */
function createWorld({
  accounts = [{ name: "PhySec Site Studio", id: ACCOUNT_ID }],
  workerExists = false,
  deployCode = 0,
  deleteCode = 0,
  goneAtCheck = 1,
  // What is pressed at the question, whose answer takes a minute; null when nothing is, up to the time limit.
  key = "h",
  // For each burst, by how much its times are stretched; and what is done to its answers.
  stretch = [],
  change = (answers) => answers,
  connections = LANES,
  at = {},
  writeFails = false,
  // Values in place of those made here.
  made = {},
  commit = () => COMMIT,
} = {}) {
  let time = Date.UTC(2026, 11, 22, 9, 0, 0);
  const startedAt = time;
  const clock = () => time - startedAt + 5_000;
  const controller = new AbortController();
  const secrets = {
    password: madeUp(),
    token: madeUpToken(),
    deploymentKey: madeUp(),
    setupCode: madeUpCode(),
    cookie: madeUp(),
    accountId: `account-${madeUp()}`,
    tokenId: `token-${madeUp()}`,
    origin: ORIGIN,
    madeUpValue: null,
    madeUpLetters: null,
    ...made,
  };
  const rates = new TokenRates();
  const seen = { printed: [], written: [], commands: [], requests: [], bursts: [], questions: [], sleeps: [], deployEndedAt: null, checks: 0 };
  const count = (kind) => seen.commands.filter((command) => command.startsWith(kind)).length;
  const step = async (name) => at[name]?.(world);

  const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  const refusal = (code) => reply(REFUSALS[code].status, { error: { code, message: REFUSALS[code].message } });
  const agentAccess = { version: 1, enabled: false, maxDays: 365, apiAddress: `${ORIGIN}/api/v1/`, mcpAddress: null };
  const bodies = {
    setup: ({ installationName, email }) => ({ installationName, email }),
    signIn: () => ({ name: ADMIN.name, accountId: secrets.accountId }),
    session: () => ({ signedIn: true, name: ADMIN.name, accountId: secrets.accountId, role: "administrator", installationName: ADMIN.installationName, twoStepSetupRequired: false }),
    settings: () => ({ ...SETTINGS, agentAccess: { ...agentAccess, version: 4 } }),
    settingsAgentAccess: ({ enabled, maxDays }) => ({
      agentAccess: { ...agentAccess, version: 5, enabled, maxDays },
      changes: [{ setting: "agent_access", from: false, to: true }],
      shortened: 0,
      expired: 0,
    }),
    accessTokenCreate: ({ name, kind }) => ({
      token: secrets.token,
      entry: { id: secrets.tokenId, name, kind, reach: "all", projects: [], createdAt: iso(time), expiresAt: iso(time + 86_400_000), expiryLowered: false, lastUsedAt: null, state: "active", reason: null },
    }),
  };
  const answer = (name, input) => {
    const body = bodies[name](input);
    assert.equal(ROUTE_STEPS[name].reply.safeParse(body).success, true, `${name}: a reply the product would not give`);
    return reply(200, body, name === "signIn" ? { "set-cookie": `__Host-ssd-abc=${secrets.cookie}; Path=/; Secure; HttpOnly` } : {});
  };

  const effects = {
    async wrangler(args, { accountId = null, cleanup = false } = {}) {
      seen.commands.push(args.join(" "));
      if (args[0] === "--version") return { code: 0, timedOut: false, stdout: "4.164.0\n", stderr: "" };
      if (args[0] === "whoami") return { code: 0, timedOut: false, stdout: JSON.stringify({ accounts }), stderr: "" };
      assert.equal(accountId === ACCOUNT_ID, true, "a call to the account without its id");
      assert.equal(args[args.indexOf("--name") + 1], WORKER);
      if (args[0] === "delete") {
        assert.equal(cleanup, true);
        return (await step("delete")) ?? { code: deleteCode, timedOut: false, stdout: "", stderr: "" };
      }
      const deleted = count("delete") > 0;
      assert.equal(cleanup, deleted, "only a listing of the clean-up may outlive an interrupt");
      // As the real runner answers.
      if (controller.signal.aborted && !cleanup) return { code: null, timedOut: false, stdout: "", stderr: "" };
      if (deleted) seen.checks += 1;
      if (deleted ? seen.checks < goneAtCheck : workerExists) return { code: 0, timedOut: false, stdout: "[]", stderr: "" };
      return { code: 1, timedOut: false, stdout: "", stderr: `Worker "${WORKER}" not found.` };
    },
    async deployCommand(worker, { accountId }) {
      seen.commands.push(`deploy ${worker}`);
      assert.equal(accountId === ACCOUNT_ID, true, "a deploy without the account's id");
      seen.printedAtDeploy = seen.printed.length;
      time += 90_000;
      seen.deployEndedAt = clock();
      const lines = [`  Deployment key: ${secrets.deploymentKey}`, `  Set-up code: ${secrets.setupCode}`, `Deployed to ${ORIGIN}. Open it.`];
      return (await step("deploy")) ?? { code: deployCode, timedOut: false, lines: lines.map((text) => ({ stream: "out", text, at: time })) };
    },
    async fetch(url, init) {
      const { origin, pathname, searchParams } = new URL(url);
      assert.equal(origin === ORIGIN, true, "a request to another address");
      time += 100;
      if (pathname === LOG_CHECK_PATH) {
        const query = [...searchParams];
        seen.requests.push({ name: "logCheck", at: time, method: init.method, headers: init.headers, query });
        secrets.madeUpValue = query[0]?.[1];
        secrets.madeUpLetters = secrets.madeUpValue?.slice(ACCESS_TOKEN_PREFIX.length);
        return (await step("logCheck")) ?? refusal("token_in_address");
      }
      const [name, route] = Object.entries(ROUTE_STEPS).find(([, known]) => known.method === init.method && known.path === pathname) ?? [];
      assert.ok(route, "a request to a route the run has no use for");
      const body = init.body ? JSON.parse(init.body) : {};
      assert.equal(route.input.safeParse(body).success, true, `${name}: an input the product would refuse`);
      const hasSession = init.headers.cookie?.includes(secrets.cookie) === true;
      assert.equal(["setup", "signIn"].includes(name) || hasSession, true, `${name}: no session`);
      seen.requests.push({ name, body });
      return (await step(name)) ?? answer(name, body);
    },
    async burst({ origin, path: route, token, total, lanes, limitMs, signal }) {
      assert.equal(origin === ORIGIN && token === secrets.token && signal === controller.signal, true, "a burst elsewhere");
      assert.equal(route, ROUTES.projects.path);
      const factor = stretch[seen.bursts.length] ?? 1;
      const burst = { total, lanes, limitMs, start: clock(), end: null };
      seen.bursts.push(burst);
      const other = await step("burst");
      if (other) return other;
      const given = Array.from({ length: total }, (_, index) => {
        const startedAt = burst.start + Math.floor(index / lanes) * 100 * factor;
        const wait = rates.admit("a token", "a person", startedAt);
        return { status: wait === null ? 200 : 429, retryAfter: wait === null ? null : String(wait), startedAt, endedAt: startedAt + 80 * factor };
      });
      burst.end = given.at(-1).endedAt;
      time += burst.end - burst.start;
      return { answers: change(given, seen.bursts.length), connections };
    },
    async askKey(question, keys, { limitMs }) {
      seen.questions.push({ question, keys, limitMs, deleted: count("delete") > 0 });
      assert.ok(limitMs > 0 && limitMs <= QUESTION_LIMIT_MS, "a question past its time");
      const other = await step("askKey");
      const pressed = other === undefined ? key : other;
      time += pressed === null ? limitMs : 60_000;
      return pressed;
    },
    now: () => time,
    clock,
    async sleep(ms) {
      seen.sleeps.push(ms);
      time += ms;
      await step("sleep");
    },
    async cleanupSleep(ms) {
      time += ms;
    },
    print: (line) => seen.printed.push(line),
    async writeRecord(date, text) {
      if (writeFails) throw new Error("no room");
      seen.written.push({ date, text });
      return path.join("runs", `tokens-${date}.md`);
    },
    // Read when the record is written, by when every value is known.
    sourceRevision: async () => ({
      get commit() {
        return commit(world);
      },
      localChanges: "no",
    }),
    generatePassword: () => secrets.password,
  };
  const advance = (ms) => {
    time += ms;
  };
  const world = { effects, controller, secrets, seen, count, reply, refusal, advance };
  return world;
}

/** No made value, whole or without its prefix, and nothing that starts as a token, in what left the run. */
function assertNothingSecret({ secrets, seen }, record) {
  const texts = [...seen.printed, ...seen.written.map(({ text }) => text), ...seen.commands, ...seen.questions.map(({ question }) => question), JSON.stringify(record)];
  const values = [...Object.values(secrets).filter(Boolean), secrets.token.slice(ACCESS_TOKEN_PREFIX.length), ACCOUNT_ID, ACCESS_TOKEN_PREFIX];
  assert.equal(texts.filter((text) => values.some((value) => text.includes(value))).length, 0, "a made value left the run");
}

/** Runs the world and checks what holds for every run: nothing secret, and a Worker deleted at least once if it was deployed, else never. */
async function run(world) {
  const record = await runTokensAcceptance(world.effects, { signal: world.controller.signal });
  assertNothingSecret(world, record);
  assert.equal(world.count("delete") > 0, world.count("deploy") > 0, "a Worker deployed is deleted, and nothing else is");
  assert.equal(record.exitCode === 0, world.seen.printed.includes("Result: PASS."));
  return record;
}

const saysReason = ({ seen }, reason) => seen.written[0].text.includes(reason) && seen.printed.some((line) => line.includes(reason));

describe("the command line", () => {
  async function start(argv, terminal = true, options = {}) {
    const printed = [];
    let made = 0;
    const world = createWorld(options);
    const code = await runFromCommandLine({
      argv,
      terminal,
      print: (line) => printed.push(line),
      signal: world.controller.signal,
      createEffects: () => {
        made += 1;
        return world.effects;
      },
    });
    return { code, printed, made };
  }

  test("starts nothing without exactly the confirmation flag", async () => {
    for (const argv of [[], ["--confirm"], [`${CONFIRM_FLAG}=yes`], [CONFIRM_FLAG, CONFIRM_FLAG], [CONFIRM_FLAG, "--name", "site-studio-test-other"]]) {
      assert.deepEqual(await start(argv), { code: 2, printed: [USAGE], made: 0 }, argv.join(" "));
    }
  });

  test("starts nothing where input or output is not a terminal", async () => {
    const { code, printed, made } = await start([CONFIRM_FLAG], false);
    assert.deepEqual([code, made, printed.length], [2, 0, 1]);
    assert.match(printed[0], /terminal.*Nothing was started/);
  });

  test("runs with the flag, and answers the run's exit code", async () => {
    const { code, made } = await start([CONFIRM_FLAG]);
    assert.deepEqual([code, made], [0, 1]);
    assert.equal((await start([CONFIRM_FLAG], true, { key: "s" })).code, 1);
  });

  test("the script itself, run without the flag, prints its usage and ends with 2", () => {
    const { status, stdout } = spawnSync(process.execPath, [path.join(root, "deploy", "acceptance", "tokens.mjs")], { cwd: root, encoding: "utf8" });
    assert.equal(status, 2);
    assert.equal(stdout.trim(), USAGE);
  });
});

describe("a run where all is well", () => {
  test("passes: 300 accepted, 60 refused, the value hidden, the Worker named at the start and deleted at the end", async () => {
    const world = createWorld();
    const record = await run(world);
    assert.equal(record.exitCode, 0, `${record.stopped} ${record.error}`);
    assert.equal(record.limit, "pass");
    assert.deepEqual(record.bursts[0].statuses, { 200: ACCEPTED, 429: REFUSED });
    assert.equal(record.logCheck.answer, "hidden");
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(WORKER, "site-studio-test-19a");
    assert.ok(world.seen.printed[0].includes(WORKER) && world.seen.printed[0].includes("npx wrangler delete"));
    assert.deepEqual(world.seen.requests.map(({ name }) => name), [...Object.keys(ROUTE_STEPS), "logCheck"]);
  });

  test("sends one burst of 360 over 12 lanes, six minutes after the deploy at the earliest", async () => {
    const world = createWorld();
    await run(world);
    assert.equal(world.seen.bursts.length, 1);
    const [{ total, lanes, limitMs, start }] = world.seen.bursts;
    assert.deepEqual([total, lanes, limitMs], [REQUESTS, 12, BURST_LIMIT_MS]);
    assert.equal(start - world.seen.deployEndedAt, SETTLE_MS);
    assert.equal(SETTLE_MS, 360_000);
  });

  test("says what it waits for before the deploy and before the burst, and to leave the window open", async () => {
    const world = createWorld();
    await run(world);
    const { printed, printedAtDeploy } = world.seen;
    assert.match(printed[printedAtDeploy - 1], /[Dd]eploy.* 10 minutes/);
    assert.ok(printed.some((line) => /^Waiting 6 minutes.*new version/.test(line)));
    assert.match(printed[0], /[Dd]o not close this window.*Ctrl\+C once/);
  });

  test("does not wait when set-up itself took six minutes", async () => {
    const world = createWorld({ at: { accessTokenCreate: ({ advance }) => advance(SETTLE_MS) } });
    assert.equal((await run(world)).exitCode, 0);
    assert.deepEqual(world.seen.sleeps, []);
  });

  test("turns agent access on with the settings as read, and makes a read-only token of one day for all projects", async () => {
    const world = createWorld();
    await run(world);
    const bodyOf = (name) => world.seen.requests.find((request) => request.name === name).body;
    const { version, enabled, maxDays, accountId } = bodyOf("settingsAgentAccess");
    assert.deepEqual({ version, enabled, maxDays }, { version: 4, enabled: true, maxDays: 365 });
    const { kind, projects, expiresInDays, ...asked } = bodyOf("accessTokenCreate");
    assert.deepEqual({ kind, projects, expiresInDays }, { kind: "read", projects: "all", expiresInDays: 1 });
    assert.equal(asked.currentPassword === world.secrets.password && accountId === world.secrets.accountId && asked.accountId === accountId, true);
  });

  test("the made-up value starts as a token, is not one, and has letters only; its path is no route; nothing of the session goes with it", async () => {
    const world = createWorld();
    const { logCheck } = await run(world);
    const { method, headers, query } = world.seen.requests.at(-1);
    assert.equal(query.length, 1);
    const [[name, value]] = query;
    const letters = value.slice(ACCESS_TOKEN_PREFIX.length);
    assert.equal(value.startsWith(ACCESS_TOKEN_PREFIX) && /^[a-z]{20,}$/.test(letters) && !ACCESS_TOKEN_PATTERN.test(value), true);
    assert.equal(/auth|key|secret|token|jwt/i.test(name), false, "a name Cloudflare might hide by itself");
    assert.equal(method, "GET");
    assert.equal("cookie" in headers || "authorization" in headers, false);
    assert.ok(LOG_CHECK_PATH.startsWith("/api/"));
    assert.equal(Object.values(ROUTES).some((route) => route.path === LOG_CHECK_PATH), false);
    assert.deepEqual([logCheck.status, logCheck.refusal], [REFUSALS.token_in_address.status, "token_in_address"]);
  });

  test("asks before the clean-up, by the path alone, with a time limit", async () => {
    const world = createWorld();
    await run(world);
    assert.equal(world.seen.questions.length, 1);
    assert.ok(world.seen.printed.some((line) => line.includes("?q=") && line.includes("small letters")) && world.seen.printed.some((line) => line.includes("REDACTED")));
    const [{ question, keys, limitMs, deleted }] = world.seen.questions;
    assert.deepEqual([keys, limitMs, deleted], [["h", "s", "n"], QUESTION_LIMIT_MS, false]);
    assert.equal(QUESTION_LIMIT_MS, 15 * 60_000);
    assert.ok([...world.seen.printed, question].some((text) => text.includes(`GET ${LOG_CHECK_PATH}`)));
  });

  test("the record holds the counts, the waits, the connections, the times and the versions", async () => {
    const world = createWorld();
    await run(world);
    const [{ date, text }] = world.seen.written;
    assert.equal(date, "2026-12-22");
    for (const part of [
      COMMIT,
      "Wrangler: 4.164.0",
      "Result: PASS",
      "Deploy command: exit 0",
      "Started 360.0 s after the deploy command ended",
      "300 × 200, 60 × 429, 0 without an answer",
      "least 58 s, median 58 s, most 58 s",
      "Connections: 12",
      "at 2.9 s",
      "at 3.0 s",
      "log: hidden",
      "status 400 (token_in_address)",
      "Worker deleted: yes",
    ]) {
      assert.ok(text.includes(part), part);
    }
  });
});

describe("a wrong burst", () => {
  const swap = (index, fields) => (answers) => answers.map((answer, place) => (place === index ? { ...answer, ...fields } : answer));
  for (const [name, options, reasons] of [
    ["301 accepted", { change: swap(300, { status: 200, retryAfter: null }) }, ["301 answered 200, not 300", "59 answered 429, not 60"]],
    ["a 500 among them", { change: swap(5, { status: 500 }) }, ["299 answered 200, not 300", "1 answered 500"]],
    ["a 401 for one refused", { change: swap(359, { status: 401 }) }, ["59 answered 429, not 60", "1 answered 401"]],
    ["one without an answer", { change: swap(5, { status: 0 }) }, ["1 got no answer"]],
    ["a 429 without Retry-After", { change: swap(359, { retryAfter: null }) }, ["1 answered 429 without a Retry-After from 1 to 60"]],
    ["five connections", { connections: 5 }, ["over 5 connections, fewer than 6"]],
    ["one never sent", { change: (answers) => answers.slice(0, -1) }, ["359 requests were sent, not 360"]],
  ]) {
    test(`${name}: fails with the reason, is not tried again, and the log is still asked about`, async () => {
      const world = createWorld(options);
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.limit, world.seen.bursts.length], [1, "fail", 1]);
      for (const reason of reasons) assert.ok(saysReason(world, reason), reason);
      assert.equal(record.logCheck.result, "pass");
    });
  }

  test("a Retry-After counts only as a whole number from 1 to 60", () => {
    const bad = (retryAfter) => summariseBurst({ answers: [{ status: 429, retryAfter, startedAt: 0, endedAt: 1 }], connections: 6 }).badWaits;
    for (const value of ["1", "9", "10", "60"]) assert.equal(bad(value), 0, value);
    for (const value of [null, undefined, "", "0", "61", "100", "-1", "1.5", "1e1", " 5", "5, 5", "Tue, 22 Dec 2026 09:00:00 GMT"]) assert.equal(bad(value), 1, String(value));
  });

  test("the spread of the waits: the least, the median and the most by size, of an odd and of an even count", () => {
    const spread = (...waits) => summariseBurst({ answers: waits.map((retryAfter) => ({ status: 429, retryAfter, startedAt: 0, endedAt: 1 })), connections: 6 }).waits;
    assert.deepEqual(spread("30", "9", "10"), { least: 9, median: 10, most: 30 });
    assert.deepEqual(spread("40", "9", "31", "10"), { least: 9, median: 20.5, most: 40 });
  });

  test("the bounds: 20 seconds for the last start and 60 for the last answer still count, one millisecond more does not", () => {
    const facts = { sent: REQUESTS, statuses: { 200: ACCEPTED, 429: REFUSED }, waits: null, badWaits: 0, connections: 6, lastStartMs: 20_000, lastAnswerMs: 60_000 };
    assert.equal(judgeBurst(facts).result, "pass");
    assert.equal(judgeBurst({ ...facts, lastStartMs: 20_001 }).result, "shows nothing");
    assert.equal(judgeBurst({ ...facts, lastAnswerMs: 60_001 }).result, "shows nothing");
    // Decided first, whatever else is wrong.
    assert.equal(judgeBurst({ ...facts, lastAnswerMs: 60_001, statuses: { 200: 360 } }).result, "shows nothing");
  });
});

describe("a burst that did not end", () => {
  for (const [name, burst] of [
    ["failed", () => Promise.reject(new Error("broken"))],
    ["was interrupted", ({ controller }) => controller.abort()],
  ]) {
    test(`one that ${name} is recorded as not finished, with its start`, async () => {
      const world = createWorld({ at: { burst } });
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.limit, record.bursts.length, record.bursts[0].sinceDeployMs], [1, "not finished", 1, SETTLE_MS]);
      assert.ok(world.seen.written[0].text.includes(`### Try 1, at ${record.bursts[0].at}: not finished`));
    });
  }
});

describe("a burst slower than a minute", () => {
  test("once: tried again 70 seconds after the last answer, and that one counts", async () => {
    const world = createWorld({ stretch: [25] });
    const record = await run(world);
    assert.equal(record.exitCode, 0);
    assert.deepEqual(record.bursts.map(({ result }) => result), ["shows nothing", "pass"]);
    assert.equal(world.seen.bursts[1].start - world.seen.bursts[0].end, RETRY_WAIT_MS);
    assert.equal(RETRY_WAIT_MS, 70_000);
  });

  test("twice: it shows nothing, which is no pass, and is not tried a third time", async () => {
    const world = createWorld({ stretch: [25, 25] });
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.limit, world.seen.bursts.length], [1, "shows nothing", 2]);
    assert.ok(saysReason(world, "shows nothing"));
    assert.equal(record.logCheck.answer, "hidden");
  });

  test("a last start after 20 seconds is slow too", async () => {
    const world = createWorld({ stretch: [8] });
    assert.deepEqual((await run(world)).bursts.map(({ result }) => result), ["shows nothing", "pass"]);
  });

  test("then a wrong one: fails", async () => {
    const world = createWorld({ stretch: [25], change: (answers, number) => (number === 2 ? answers.map((answer) => ({ ...answer, status: 200 })) : answers) });
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.limit, world.seen.bursts.length], [1, "fail", 2]);
  });
});

describe("Cloudflare's log", () => {
  for (const [key, answer] of [["s", "shown"], ["n", "request not found"], [null, "not answered"]]) {
    test(`"${answer}" fails the run, and the record gives it apart from the burst that passed`, async () => {
      const world = createWorld({ key });
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.limit, record.logCheck.answer], [1, "pass", answer]);
      assert.ok(world.seen.written[0].text.includes(`log: ${answer}`));
    });
  }

  test("n asks again until 15 minutes from the first question have passed; what was pressed last counts", async () => {
    for (const [pressed, answer, limits] of [
      [["n", "n", "h"], "hidden", [15, 14, 13]],
      [["n", "s"], "shown", [15, 14]],
      [["n", null], "request not found", [15, 14]],
      [Array(20).fill("n"), "request not found", Array.from({ length: 15 }, (_, index) => 15 - index)],
    ]) {
      const left = [...pressed];
      const world = createWorld({ at: { askKey: () => left.shift() } });
      const record = await run(world);
      assert.deepEqual([record.logCheck.answer, record.exitCode], [answer, answer === "hidden" ? 0 : 1]);
      assert.deepEqual(world.seen.questions.map(({ limitMs }) => limitMs / 60_000), limits);
    }
  });

  test("Ctrl+C at the question: not answered", async () => {
    const record = await run(createWorld({ at: { askKey: ({ controller }) => controller.abort() } }));
    assert.deepEqual([record.stopped, record.logCheck.answer], ["interrupted", "not answered"]);
  });

  test("a request without an answer is sent again after 5 seconds, and the record keeps the last", async () => {
    let tries = 0;
    const logCheck = () => {
      tries += 1;
      if (tries < 3) throw new Error("no way there");
    };
    const world = createWorld({ at: { logCheck } });
    const record = await run(world);
    const sent = world.seen.requests.filter(({ name }) => name === "logCheck");
    assert.deepEqual([record.exitCode, sent.length, world.seen.sleeps.slice(1)], [0, 3, [5_000, 5_000]]);
    // The stand-in's clock goes on by 100 ms as a request arrives.
    assert.equal(record.logCheck.at, iso(sent.at(-1).at - 100));
  });

  test("another reply than the refusal fails the run, though the value is hidden", async () => {
    const world = createWorld({ at: { logCheck: ({ refusal }) => refusal("not_found") } });
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.logCheck.answer, record.logCheck.refusal], [1, "hidden", "not_found"]);
  });

  test("nothing is asked when the request got no answer", async () => {
    const world = createWorld({ at: { logCheck: () => Promise.reject(new Error("no way there")) } });
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.logCheck.answer, world.seen.questions.length], [1, "not asked", 0]);
    assert.equal(world.seen.requests.filter(({ name }) => name === "logCheck").length, 4, "sent, and sent again three times");
  });
});

describe("before anything is deployed", () => {
  for (const [name, options] of [
    ["another account", { accounts: [{ name: "Another account", id: ACCOUNT_ID }] }],
    ["a second account", { accounts: [{ name: "PhySec Site Studio", id: ACCOUNT_ID }, { name: "Another account", id: "f".repeat(32) }] }],
    ["the name in use", { workerExists: true }],
  ]) {
    test(`${name}: nothing is deployed and nothing deleted; the record says so`, async () => {
      const world = createWorld(options);
      const record = await run(world);
      assert.deepEqual([record.exitCode, world.count("deploy"), world.count("delete")], [1, 0, 0]);
      assert.ok(world.seen.written[0].text.includes("Nothing was deployed"));
    });
  }

  test("an interrupt: the same", async () => {
    const world = createWorld();
    world.controller.abort();
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.stopped, world.count("deploy"), world.count("delete")], [1, "interrupted", 0, 0]);
  });
});

describe("a failure or an interrupt at each step once the deploy started", () => {
  const throws = ({ secrets }) => Promise.reject(new Error(`a failure that holds ${secrets.token} ${secrets.password} ${secrets.setupCode}`));
  for (const step of STEPS) {
    test(`${step} fails: the Worker is deleted, and the run does not pass`, async () => {
      const world = createWorld({ at: { [step]: throws } });
      const record = await run(world);
      assert.deepEqual([record.exitCode, world.count("deploy"), record.cleanup.confirmedGone], [1, 1, "yes"]);
    });

    test(`Ctrl+C during ${step}, which then answers: no further step, and the Worker is deleted`, async () => {
      const sofar = ({ seen }) => [seen.requests.length, seen.bursts.length, seen.questions.length];
      let before = null;
      const interrupt = (world) => {
        before = sofar(world);
        world.controller.abort();
      };
      const world = createWorld({ at: { [step]: interrupt } });
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.stopped, record.cleanup.confirmedGone], [1, "interrupted", "yes"]);
      assert.deepEqual(sofar(world), before);
    });

    // The deploy command ends by itself on an interrupt: its child is killed, within a time limit.
    if (step === "deploy") continue;
    test(`Ctrl+C during ${step}, which never answers: the Worker is deleted`, async () => {
      const hang = ({ controller }) => {
        controller.abort();
        return new Promise(() => {});
      };
      const record = await run(createWorld({ at: { [step]: hang } }));
      assert.deepEqual([record.exitCode, record.stopped, record.cleanup.confirmedGone], [1, "interrupted", "yes"]);
    });
  }

  test("a deploy that ends with an error, too late, or without its lines: the Worker is deleted, and nothing is set up", async () => {
    for (const options of [
      { deployCode: 1 },
      { at: { deploy: () => ({ code: 0, timedOut: false, lines: [] }) } },
      { at: { deploy: () => ({ code: null, timedOut: true, lines: [] }) } },
    ]) {
      const world = createWorld(options);
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.stopped, world.seen.requests.length], [1, "the deploy failed", 0]);
    }
  });

  for (const step of Object.keys(ROUTE_STEPS)) {
    test(`${step} refused: the run stops there, with the status and the code`, async () => {
      // Set-up is repeated after a passing fault, so it is refused for good here.
      const code = step === "setup" ? "setup_code_wrong" : "internal_error";
      const world = createWorld({ at: { [step]: ({ refusal }) => refusal(code) } });
      const record = await run(world);
      assert.deepEqual([record.exitCode, world.seen.bursts.length, world.seen.requests.length], [1, 0, Object.keys(ROUTE_STEPS).indexOf(step) + 1]);
      assert.ok(record.stopped.includes(`status ${REFUSALS[code].status}, ${code}`), record.stopped);
    });
  }

  for (const [name, fault] of [
    ["no answer", () => Promise.reject(new Error("no way there"))],
    ["a 404", ({ refusal }) => refusal("not_found")],
    ["a 500", ({ refusal }) => refusal("internal_error")],
    ["a code that is not there yet", ({ refusal }) => refusal("setup_code_not_configured")],
    ["an older code", ({ refusal }) => refusal("setup_code_replaced")],
  ]) {
    test(`set-up is repeated after ${name}, then the run goes on`, async () => {
      let tries = 0;
      const setup = (world) => {
        tries += 1;
        return tries < 3 ? fault(world) : undefined;
      };
      assert.deepEqual([(await run(createWorld({ at: { setup } }))).exitCode, tries], [0, 3]);
    });

    test(`set-up is given up after three minutes of ${name}`, async () => {
      const world = createWorld({ at: { setup: fault } });
      const record = await run(world);
      const waited = world.seen.sleeps.reduce((sum, ms) => sum + ms, 0);
      assert.deepEqual([record.exitCode, world.seen.requests.every((request) => request.name === "setup")], [1, true]);
      assert.ok(waited > 170_000 && waited <= 180_000, String(waited));
    });
  }

  test("a set-up found closed goes on to sign-in after a repeat, whose reply may have been lost, and stops the run otherwise", async () => {
    let tries = 0;
    const setup = ({ refusal }) => {
      tries += 1;
      if (tries === 1) throw new Error("the reply was lost");
      return refusal("setup_closed");
    };
    assert.deepEqual([(await run(createWorld({ at: { setup } }))).exitCode, tries], [0, 2]);
    const record = await run(createWorld({ at: { setup: ({ refusal }) => refusal("setup_closed") } }));
    assert.deepEqual([record.exitCode, record.stopped.includes("setup_closed")], [1, true]);
  });

  test("a token of another form, or agent access still off, stops the run", async () => {
    for (const at of [
      { accessTokenCreate: ({ reply }) => reply(200, { token: "short" }) },
      { settingsAgentAccess: ({ reply }) => reply(200, { agentAccess: { version: 5, enabled: false, maxDays: 365 } }) },
    ]) {
      const world = createWorld({ at });
      const record = await run(world);
      assert.deepEqual([record.exitCode, world.seen.bursts.length, Boolean(record.stopped)], [1, 0, true]);
    }
  });

  test("Ctrl+C during the clean-up of a run already stopped: the first reason stays", async () => {
    const record = await run(createWorld({ deployCode: 1, at: { delete: ({ controller }) => controller.abort() } }));
    assert.equal(record.stopped, "the deploy failed");
  });

  test("Ctrl+C during the clean-up: it goes on, and the run does not pass", async () => {
    const record = await run(createWorld({ at: { delete: ({ controller }) => controller.abort() } }));
    assert.deepEqual([record.exitCode, record.stopped, record.cleanup.confirmedGone], [1, "interrupted", "yes"]);
  });
});

describe("a Worker that may still be there", () => {
  for (const [name, options] of [
    ["the delete fails", { deleteCode: 1 }],
    ["the delete throws", { at: { delete: () => Promise.reject(new Error("broken")) } }],
    ["it is still listed after the delete", {}],
  ]) {
    test(`${name}: its name and the manual step are printed after three deletes and checks, and the run does not pass`, async () => {
      const world = createWorld({ ...options, goneAtCheck: Infinity });
      const record = await run(world);
      assert.deepEqual([record.exitCode, record.cleanup.confirmedGone, world.count("delete"), world.seen.checks], [1, "no", 3, 3]);
      assert.ok(world.seen.printed.some((line) => line.startsWith("Worker left deployed") && line.includes(`npx wrangler delete --name ${WORKER}`)));
      assert.ok(world.seen.written[0].text.includes(`Worker left deployed: ${WORKER}`));
    });
  }

  test("a delete that fails is tried again, and no more once the Worker is gone", async () => {
    let tries = 0;
    const fails = () => {
      tries += 1;
      if (tries < 3) throw new Error("broken");
    };
    const world = createWorld({ goneAtCheck: 3, at: { delete: fails } });
    const record = await run(world);
    assert.deepEqual([record.exitCode, record.cleanup.confirmedGone, world.count("delete")], [0, "yes", 3]);
    assert.ok(world.seen.written[0].text.includes("Worker deleted: yes (delete exit 0)"));
    const once = createWorld();
    await run(once);
    assert.equal(once.count("delete"), 1);
  });

  test("a delete that ended with 0 is recorded, though a later one found nothing to delete", async () => {
    let tries = 0;
    const world = createWorld({ goneAtCheck: 2, at: { delete: () => ({ code: tries++, timedOut: false, stdout: "", stderr: "" }) } });
    await run(world);
    assert.ok(world.seen.written[0].text.includes("Worker deleted: yes (delete exit 0)"));
  });

  test("gone although no delete ended with 0: the record claims no deletion", async () => {
    const world = createWorld({ deleteCode: 1 });
    const record = await run(world);
    const [{ text }] = world.seen.written;
    assert.deepEqual([record.exitCode, record.cleanup.confirmedGone], [0, "yes"]);
    assert.ok(text.includes("The Worker is not there, confirmed (delete exit 1)"));
    assert.equal(text.includes("Worker deleted"), false);
  });
});

describe("what is printed and recorded", () => {
  test("a record or a line that would hold a made value is withheld, and the run does not pass", async () => {
    // Passwords that are parts of the run's own words, so that the record, then a line, would hold them.
    const recorded = createWorld({ made: { password: "requests a minute" } });
    assert.equal((await run(recorded)).exitCode, 1);
    assert.ok(recorded.seen.written[0].text.includes("withheld"));
    const printed = createWorld({ made: { password: "Set-up at 2026" } });
    assert.equal((await run(printed)).exitCode, 1);
    assert.ok(printed.seen.printed.some((line) => line.includes("withheld")));
    assert.equal(printed.seen.written[0].text.includes("PASS"), false, "the record of a run that failed by a line");
  });

  // Words that have no secret's shape, so that each is withheld because the run knows it. A token always has the shape.
  const made = { deploymentKey: "a-made-deployment-key", setupCode: "a-made-set-up-code", password: "a made password", cookie: "a-made-cookie", accountId: "a-made-account", tokenId: "a-made-token-id" };
  const shaped = madeUp();
  for (const [name, value] of [
    ...[...Object.keys(made), "token", "origin", "madeUpValue", "madeUpLetters"].map((key) => [key, ({ secrets }) => secrets[key]]),
    ["the Cloudflare account's id", () => ACCOUNT_ID],
    ["something shaped like a secret", () => shaped],
    ["a text that holds a token's prefix", () => `x ${ACCESS_TOKEN_PREFIX}x`],
  ]) {
    test(`withheld, from a line and from the record: ${name}`, async () => {
      // The clean-up's line shows the exit of the delete, which comes when every value is known.
      const inLine = createWorld({ made, at: { delete: (world) => ({ code: value(world), timedOut: false, stdout: "", stderr: "" }) } });
      const inRecord = createWorld({ made, commit: value });
      for (const world of [inLine, inRecord]) {
        const record = await run(world);
        const texts = [...world.seen.printed, world.seen.written[0].text, JSON.stringify(record)];
        assert.equal(record.exitCode, 1);
        assert.equal(value(world).length > 0 && texts.some((text) => text.includes(value(world))), false);
        assert.ok(world.seen.written[0].text.includes("The record was withheld"));
      }
      assert.equal(inLine.seen.printed.some((line) => line.startsWith("A line was withheld")), true);
    });
  }

  test("a withheld record still says that the Worker was left deployed", async () => {
    const world = createWorld({ made: { password: "requests a minute" }, goneAtCheck: Infinity });
    assert.equal((await run(world)).cleanup.confirmedGone, "no");
    assert.ok(world.seen.written[0].text.includes(`Worker left deployed: ${WORKER}`));
  });

  test("a run whose record could not be written does not pass", async () => {
    assert.equal((await run(createWorld({ writeFails: true }))).exitCode, 1);
  });

  test("the record's file never replaces another", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "tokens-record-"));
    try {
      const write = createRecordWriter({ dir });
      for (const text of ["one", "two"]) await write("2026-12-22", text);
      assert.deepEqual((await readdir(dir)).sort(), ["tokens-2026-12-22-2.md", "tokens-2026-12-22.md"]);
      assert.equal(await readFile(path.join(dir, "tokens-2026-12-22.md"), "utf8"), "one");
      await assert.rejects(write("../elsewhere", "three"));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("the lanes, against a server on this machine", () => {
  /** Serves `answer(request, response, number)`, and counts the connections and the requests open on each. */
  async function withServer(answer, use) {
    const seen = { connections: 0, requests: 0, mostAtOnce: 0, headers: [] };
    const open = new Map();
    const server = http.createServer((request, response) => {
      const { socket } = request;
      seen.requests += 1;
      seen.headers.push({ url: request.url, method: request.method, ...request.headers });
      open.set(socket, (open.get(socket) ?? 0) + 1);
      seen.mostAtOnce = Math.max(seen.mostAtOnce, open.get(socket));
      response.on("close", () => open.set(socket, open.get(socket) - 1));
      answer(request, response, seen.requests);
    });
    server.on("connection", () => {
      seen.connections += 1;
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      return await use(`http://127.0.0.1:${server.address().port}`, seen);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  }
  const ask = (origin, more = {}) => createBurst()({ origin, path: ROUTES.projects.path, token: madeUpToken(), total: REQUESTS, lanes: LANES, limitMs: 30_000, ...more });

  test("360 requests go over 12 kept connections, one at a time on each, with the token and no cookie or origin", async () => {
    const rates = new TokenRates();
    const token = madeUpToken();
    const answer = (_request, response) => {
      const wait = rates.admit("a token", "a person", Date.now());
      response.writeHead(wait === null ? 200 : 429, wait === null ? {} : { "retry-after": String(wait) });
      response.end("{}");
    };
    await withServer(answer, async (origin, seen) => {
      const result = await ask(origin, { token });
      assert.deepEqual([seen.requests, seen.connections, seen.mostAtOnce, result.connections], [REQUESTS, 12, 1, 12]);
      assert.deepEqual(judgeBurst(summariseBurst(result)), { result: "pass", reasons: [] });
      const right = (sent) => sent.method === "GET" && sent.url === ROUTES.projects.path && sent.authorization === `Bearer ${token}` && !sent.cookie && !sent.origin;
      assert.equal(seen.headers.every(right), true);
    });
  });

  test("a request whose connection breaks gets no answer and is not sent again; the lane goes on", async () => {
    const answer = (request, response, number) => (number === 100 ? request.socket.destroy() : response.end("{}"));
    await withServer(answer, async (origin, seen) => {
      const { answers } = await ask(origin);
      assert.deepEqual([seen.requests, answers.length, answers.filter(({ status }) => status === 0).length], [REQUESTS, REQUESTS, 1]);
    });
  });

  test("a reply cut short is no answer", async () => {
    const answer = (request, response) => {
      response.writeHead(200, { "content-length": "100" });
      response.write("{", () => request.socket.destroy());
    };
    await withServer(answer, async (origin) => {
      const { answers, connections } = await ask(origin, { total: 2, lanes: 2 });
      assert.deepEqual([answers.map(({ status }) => status), connections], [[0, 0], 0]);
    });
  });

  test("a server asked by https that does not speak it: no answer, and no error", async () => {
    await withServer((_request, response) => response.end("{}"), async (origin, seen) => {
      const { answers, connections } = await ask(origin.replace("http:", "https:"), { total: 2, lanes: 2 });
      assert.deepEqual([answers.map(({ status }) => status), connections, seen.requests, seen.connections], [[0, 0], 0, 0, 2]);
    });
  });

  test("the real effects ask through these lanes and one connection a request, and write to the runs' folder", async () => {
    const folder = await mkdtemp(path.join(os.tmpdir(), "tokens-effects-"));
    try {
      const effects = createRealEffects({ root: folder, env: {}, signal: new AbortController().signal, input: new PassThrough(), output: new PassThrough(), onInterrupt() {} });
      await withServer((_request, response) => response.end("{}"), async (origin, seen) => {
        assert.equal((await effects.fetch(`${origin}/one`, { method: "GET", headers: {} })).status, 200);
        const { answers, connections } = await effects.burst({ origin, path: "/two", token: madeUpToken(), total: 6, lanes: 2, limitMs: 30_000 });
        assert.deepEqual([answers.map(({ status }) => status), connections, seen.connections], [Array(6).fill(200), 2, 3]);
      });
      assert.deepEqual([typeof effects.askKey, typeof effects.sourceRevision], ["function", "function"]);
      await effects.writeRecord("2026-12-22", "a record");
      assert.equal(await readFile(path.join(folder, "deploy", "acceptance", "runs", "tokens-2026-12-22.md"), "utf8"), "a record");
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  test("a server that never answers: given up at the time limit, or at an interrupt, and nothing more is sent", async () => {
    await withServer(() => {}, async (origin) => {
      const { answers, connections } = await ask(origin, { limitMs: 200 });
      assert.deepEqual([answers.length, answers.every(({ status }) => status === 0), connections], [12, true, 0]);
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 50);
      assert.equal((await ask(origin, { signal: controller.signal })).answers.length, 12);
    });
    // Longer than the time that counts, so a burst given up shows nothing.
    assert.ok(BURST_LIMIT_MS > 60_000);
  });
});

describe("the real effects, with nothing started", () => {
  const fakeSpawn = (calls) => (command, ...rest) => {
    const options = rest.at(-1);
    const args = rest.length === 2 ? rest[0] : [];
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), pid: 4242, exitCode: null, kill() {}, unref() {} });
    calls.push({ command: [command, ...args].join(" "), options });
    setImmediate(() => child.emit("close", 0));
    return child;
  };
  const realEffects = ({ calls = [], signal = new AbortController().signal, env = {} } = {}) =>
    createRealEffects({ root, env, signal, spawnImpl: fakeSpawn(calls), input: new PassThrough(), output: new PassThrough(), onInterrupt() {} });

  test("the deploy and Wrangler are given this Worker's name alone, and no key", async () => {
    const calls = [];
    const effects = realEffects({ calls, env: { PATH: "x", SITE_SURVEY_DEPLOYMENT_KEY: madeUp() } });
    await effects.deployCommand(WORKER, { accountId: ACCOUNT_ID });
    await effects.wrangler(["delete", "--name", WORKER, "--force"], { accountId: ACCOUNT_ID, cleanup: true });
    assert.equal(calls[0].command, `npm run deploy:cloudflare -- --name ${WORKER}`);
    assert.ok(calls[1].command.endsWith(`delete --name ${WORKER} --force`));
    for (const { options } of calls) {
      assert.equal("SITE_SURVEY_DEPLOYMENT_KEY" in options.env, false);
      assert.equal(options.env.CLOUDFLARE_ACCOUNT_ID === ACCOUNT_ID, true);
      assert.equal(options.stdio.includes("inherit"), false);
    }
    assert.throws(() => effects.deployCommand("site-studio-test-other", {}));
    assert.throws(() => effects.wrangler(["delete", "--name", "site-studio-test-other"], {}));
    assert.equal(calls.length, 2);
  });

  test("an interrupt ends the wait before the burst, but not the clean-up's", async () => {
    const controller = new AbortController();
    const effects = realEffects({ signal: controller.signal });
    const waiting = effects.sleep(60_000);
    controller.abort();
    await assert.rejects(waiting);
    await effects.cleanupSleep(1);
  });

  test("a question takes one of its keys; at its time limit, when the terminal closes and at Ctrl+C it has no answer", async () => {
    for (const [end, expected, interrupts, limitMs = 30_000] of [
      [(input) => input.write("xH"), "h", 0],
      [() => {}, null, 0, 300],
      [(input) => input.end(), null, 0],
      [(input) => input.write("\x03"), null, 1],
    ]) {
      const input = Object.assign(new PassThrough(), {
        isTTY: true,
        isRaw: false,
        setRawMode(raw) {
          this.isRaw = raw;
        },
      });
      const output = new PassThrough();
      let interrupted = 0;
      const onInterrupt = () => {
        interrupted += 1;
      };
      output.once("data", () => end(input));
      const answer = await createAskKey({ input, output, signal: new AbortController().signal, onInterrupt })("Which? ", ["h", "s"], { limitMs });
      assert.deepEqual([answer, interrupted, input.isRaw], [expected, interrupts, false]);
    }
  });
});

describe("what ends the process", () => {
  function watched() {
    const exits = [];
    const target = Object.assign(new EventEmitter(), { exitCode: undefined, exit: (code) => exits.push(code) });
    const controller = new AbortController();
    const printed = [];
    return { target, exits, controller, printed, ...watchProcess({ target, controller, print: (line) => printed.push(line) }) };
  }

  test("the first interrupt of any kind starts the clean-up; the second prints the Worker's name and ends", () => {
    for (const name of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
      const { target, exits, controller, printed } = watched();
      target.emit(name);
      assert.deepEqual([controller.signal.aborted, exits], [true, []], name);
      target.emit("SIGINT");
      assert.deepEqual(exits, [130]);
      assert.ok(printed.at(-1).includes(`npx wrangler delete --name ${WORKER}`));
    }
  });

  test("an error nothing caught prints the name without the error's words; a rejection fails the run", () => {
    const { target, exits, printed, exitCodeOf } = watched();
    assert.equal(exitCodeOf(0), 0);
    const secret = madeUp();
    target.emit("unhandledRejection", new Error(secret));
    assert.equal(exitCodeOf(0), 1);
    target.emit("uncaughtException", new Error(secret));
    assert.deepEqual(exits, [1]);
    assert.ok(printed.at(-1).includes(WORKER));
    assert.equal(printed.some((line) => line.includes(secret)), false);
  });
});

describe("the setting that keeps query strings out of Cloudflare's log (D-12)", () => {
  test("the installed Wrangler's own schema has it under observability, and the configuration sets it", () => {
    const { definitions } = JSON.parse(readFileSync(path.join(root, "node_modules", "wrangler", "config-schema.json"), "utf8"));
    assert.equal(definitions.RawConfig.properties.observability.$ref, "#/definitions/Observability");
    assert.equal(definitions.Observability.properties.redact_query_string.type, "boolean");
    const text = readFileSync(path.join(root, "deploy", "cloudflare", "wrangler.jsonc"), "utf8");
    const config = JSON.parse(text.split(/\r?\n/).filter((line) => !line.trim().startsWith("//")).join("\n"));
    assert.deepEqual(config.observability, { enabled: true, redact_query_string: true });
  });
});
