// Story 1.6, spec 9: the record builder of the deployed sessions run, and a dry run of the script
// against fakes. Nothing here calls Wrangler or Cloudflare.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildRunRecord,
  check1Pass,
  check2Pass,
  check3Pass,
  check4Pass,
  check5Pass,
  countryCode,
  deviceWords,
  exitCodeFor,
  holdsAny,
  sessionFacts,
} from "../deploy/acceptance/sessions-record.mjs";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { ACCOUNT, INVALID_SECRET_NAME, WORKER, assertWranglerArgs, createBrowser, createDeployCommand, createWranglerRunner, runSessionsAcceptance } from "../deploy/acceptance/sessions.mjs";

// Values that must never reach a record or a printed line. They stand in for what Cloudflare and
// the run would hold; none is real.
const CITY = "Austin";
const ADDRESS = "203.0.113.7";
const COOKIE = "__Host-session=cookie-value-not-for-records";
const PASSWORD = "password-not-for-records-0123456789";

const session = (overrides = {}) => ({
  current: false,
  device: "Firefox on Linux",
  lastUsedAt: "2026-11-28T12:00:00.000Z",
  address: ADDRESS,
  city: CITY,
  country: "US",
  ...overrides,
});

const twoSessions = () => [session({ current: true, device: "Chrome on Windows" }), session()];

describe("record builder: the place", () => {
  test("a country code is kept; anything else that is not a two-character code is not", () => {
    assert.equal(countryCode("US"), "US");
    assert.equal(countryCode("T1"), "T1");
    assert.equal(countryCode("XX"), "XX");
    assert.equal(countryCode(CITY), null);
    assert.equal(countryCode("us"), null);
    assert.equal(countryCode(ADDRESS), null);
    assert.equal(countryCode(null), null);
    assert.equal(countryCode(42), null);
  });

  test("a device label is kept only when it is the app's own words", () => {
    assert.equal(deviceWords("Chrome on Windows"), "Chrome on Windows");
    assert.equal(deviceWords("Unknown browser on unknown system"), "Unknown browser on unknown system");
    assert.equal(deviceWords(`Chrome on ${CITY}`), "present (not the app's words)");
    assert.equal(deviceWords(null), null);
  });

  test("a session's facts hold the country code and present or absent for the city and address, never their values", () => {
    const facts = sessionFacts(session({ current: true }));
    assert.deepEqual(facts, {
      current: "yes",
      device: "Firefox on Linux",
      lastUsedAtPresent: "yes",
      addressPresent: "yes",
      cityPresent: "yes",
      countryPresent: "yes",
      country: "US",
    });
    const text = JSON.stringify(facts);
    assert.ok(!text.includes(CITY));
    assert.ok(!text.includes(ADDRESS));
  });

  test("a session with no place records each as absent", () => {
    const facts = sessionFacts(session({ address: null, city: null, country: null, device: null }));
    assert.equal(facts.addressPresent, "no");
    assert.equal(facts.cityPresent, "no");
    assert.equal(facts.countryPresent, "no");
    assert.equal(facts.country, null);
    assert.equal(facts.device, null);
  });
});

describe("record builder: the checks", () => {
  const signedIn = [
    { status: 200, signedIn: true },
    { status: 200, signedIn: true },
  ];

  test("check 1 passes with two sign-ins, two sessions, one current, device labels present", () => {
    const result = check1Pass({ signIns: signedIn, accountRead: { status: 200, sessions: twoSessions() } });
    assert.equal(result.pass, true);
    assert.equal(result.record.sessions, 2);
    assert.equal(result.record.current, 1);
    assert.equal(result.record.deviceLabelsPresent, "yes");
  });

  test("check 1 fails with one session, two current, a missing device label, a failed sign-in or a failed read", () => {
    assert.equal(check1Pass({ signIns: signedIn, accountRead: { status: 200, sessions: [session({ current: true })] } }).pass, false);
    assert.equal(check1Pass({ signIns: signedIn, accountRead: { status: 200, sessions: [session({ current: true }), session({ current: true })] } }).pass, false);
    assert.equal(check1Pass({ signIns: signedIn, accountRead: { status: 200, sessions: [session({ current: true }), session({ device: null })] } }).pass, false);
    assert.equal(check1Pass({ signIns: [signedIn[0], { status: 401, signedIn: false }], accountRead: { status: 200, sessions: twoSessions() } }).pass, false);
    assert.equal(check1Pass({ signIns: signedIn, accountRead: { status: 401, sessions: null } }).pass, false);
  });

  test("check 2 passes with a country on each session and records the country codes only", () => {
    const result = check2Pass({ accountRead: { status: 200, sessions: twoSessions() } });
    assert.equal(result.pass, true);
    assert.equal(result.record.outcome, "country on each session");
    assert.deepEqual(result.record.sessions.map((entry) => entry.country), ["US", "US"]);
    assert.ok(!JSON.stringify(result.record).includes(CITY));
    assert.ok(!JSON.stringify(result.record).includes(ADDRESS));
  });

  test("check 2: no country on either session is recorded as Cloudflare supplied none, not a failure", () => {
    const result = check2Pass({ accountRead: { status: 200, sessions: [session({ current: true, country: null, city: null }), session({ country: null, city: null })] } });
    assert.equal(result.pass, true);
    assert.equal(result.record.outcome, "Cloudflare supplied none");
  });

  test("check 2 fails when only one session has a country, or the read failed", () => {
    assert.equal(check2Pass({ accountRead: { status: 200, sessions: [session({ current: true }), session({ country: null })] } }).pass, false);
    assert.equal(check2Pass({ accountRead: { status: 0, sessions: null } }).pass, false);
  });

  test("check 3 passes when the other jar's next session read answers signed out and this one stays signed in", () => {
    const result = check3Pass({ signOutOthers: { status: 200, sessionsEnded: 1 }, otherRead: { status: 200, signedIn: false }, currentRead: { status: 200, signedIn: true }, sessionsAfter: 1 });
    assert.equal(result.pass, true);
    assert.equal(result.record.otherSignedOut, "yes");
  });

  test("check 3 fails when the other jar is still signed in, the action was refused, or this jar lost its session", () => {
    const base = { signOutOthers: { status: 200, sessionsEnded: 1 }, otherRead: { status: 200, signedIn: false }, currentRead: { status: 200, signedIn: true }, sessionsAfter: 1 };
    assert.equal(check3Pass({ ...base, otherRead: { status: 200, signedIn: true } }).pass, false);
    assert.equal(check3Pass({ ...base, otherRead: { status: 0, signedIn: null } }).pass, false);
    assert.equal(check3Pass({ ...base, signOutOthers: { status: 409, sessionsEnded: null } }).pass, false);
    assert.equal(check3Pass({ ...base, currentRead: { status: 200, signedIn: false } }).pass, false);
  });

  test("check 4 records a put that exited 0 and stored the spaced name as accepted", () => {
    const result = check4Pass({ put: { exitCode: 0, timedOut: false }, list: { exitCode: 0, names: ["DEPLOYMENT_KEY", INVALID_SECRET_NAME] } });
    assert.equal(result.pass, true);
    assert.equal(result.record.nameListed, "yes");
    assert.match(result.record.outcome, /^accepted/);
  });

  test("check 4 records a put that exited 0 and stored nothing as the case row 11 exists to catch", () => {
    const result = check4Pass({ put: { exitCode: 0, timedOut: false }, list: { exitCode: 0, names: ["DEPLOYMENT_KEY"] } });
    assert.equal(result.pass, true);
    assert.equal(result.record.nameListed, "no");
    assert.match(result.record.outcome, /^failed put exited 0/);
  });

  test("check 4 records a non-zero exit as a failed put shown", () => {
    const result = check4Pass({ put: { exitCode: 1, timedOut: false }, list: { exitCode: 0, names: ["DEPLOYMENT_KEY"] } });
    assert.equal(result.pass, true);
    assert.match(result.record.outcome, /^failed put exited non-zero/);
  });

  test("check 4 is not complete when the put timed out or the list could not be read", () => {
    assert.equal(check4Pass({ put: { exitCode: null, timedOut: true }, list: { exitCode: 0, names: [] } }).pass, false);
    const unread = check4Pass({ put: { exitCode: 0, timedOut: false }, list: { exitCode: 1, names: null } });
    assert.equal(unread.pass, false);
    assert.equal(unread.record.nameListed, "list not read");
  });

  test("check 5 passes only when the Worker is confirmed gone", () => {
    assert.equal(check5Pass({ deleteExit: 0, confirmedGone: true }).pass, true);
    assert.equal(check5Pass({ deleteExit: 0, confirmedGone: false }).pass, false);
  });
});

describe("record builder: the whole record", () => {
  const passing = () => ({
    startedAt: "2026-11-28T12:00:00.000Z",
    finishedAt: "2026-11-28T12:05:00.000Z",
    account: { name: "PhySec Site Studio", accounts: 1 },
    safety: { worker: WORKER, notFound: "yes" },
    deploy: { exitCode: 0, timedOut: "no", setupCodeLines: 1, addressReported: "yes" },
    setup: { status: 200, retries: 0 },
    stopped: null,
    checks: {
      1: check1Pass({ signIns: [{ status: 200, signedIn: true }, { status: 200, signedIn: true }], accountRead: { status: 200, sessions: twoSessions() } }),
      2: check2Pass({ accountRead: { status: 200, sessions: twoSessions() } }),
      3: check3Pass({ signOutOthers: { status: 200, sessionsEnded: 1 }, otherRead: { status: 200, signedIn: false }, currentRead: { status: 200, signedIn: true }, sessionsAfter: 1 }),
      4: check4Pass({ put: { exitCode: 0, timedOut: false }, list: { exitCode: 0, names: ["DEPLOYMENT_KEY", INVALID_SECRET_NAME] } }),
      5: check5Pass({ deleteExit: 0, confirmedGone: true }),
    },
  });

  test("a run where every check meets its pass column exits 0", () => {
    const record = buildRunRecord(passing());
    assert.equal(record.exitCode, 0);
    assert.deepEqual(Object.keys(record.checks), ["1", "2", "3", "4", "5"]);
  });

  test("a stopped run, a failed check or a missing check exits 1", () => {
    assert.equal(exitCodeFor(buildRunRecord({ ...passing(), stopped: "deploy failed" })), 1);
    const failed = passing();
    failed.checks[5] = check5Pass({ deleteExit: 0, confirmedGone: false });
    assert.equal(buildRunRecord(failed).exitCode, 1);
    const missing = passing();
    delete missing.checks[3];
    assert.equal(buildRunRecord(missing).exitCode, 1);
  });

  test("the record holds no city, address, cookie or password, even when they are handed in", () => {
    const observations = passing();
    // Values handed in where they do not belong are dropped: the builder keeps only its own fields.
    observations.cookie = COOKIE;
    observations.password = PASSWORD;
    observations.checks[1].record.extra = CITY;
    const record = buildRunRecord(observations);
    const text = JSON.stringify(record);
    for (const value of [CITY, ADDRESS, COOKIE, PASSWORD]) assert.ok(!text.includes(value), `record holds ${value}`);
    assert.ok(text.includes('"US"'));
  });

  test("holdsAny answers whether a text holds any of the values, ignoring empty ones", () => {
    assert.equal(holdsAny(`a ${PASSWORD} b`, [PASSWORD]), true);
    assert.equal(holdsAny("a b", [PASSWORD, "", null]), false);
  });
});

// ---------------------------------------------------------------------------------------------
// A dry run of the script against fakes: a fake Wrangler world, a fake deploy command and a fake
// installation that answers the routes the run drives.

const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const BASE = `https://${WORKER}.example-sub.workers.dev`;
const SETUP_CODE = "SETUPCODEFAKE23456789ABC";
const DEPLOY_KEY = "k".repeat(43);

function fakeWorld({ accounts = [{ name: ACCOUNT, id: ACCOUNT_ID }], exists = false, deployExit = 0, invalidPutExit = 0, invalidPutStores = true, deleteRemoves = true, country = "US", city = CITY, settleRefusals = 0, settleReplies = [], setupRefusal = null, signal = null } = {}) {
  const world = { workers: new Map(), calls: [], printed: [], deploys: 0 };
  if (exists) world.workers.set(WORKER, new Set(["DEPLOYMENT_KEY"]));
  const wrangler = async (args, { input = "", accountId, cleanup = false } = {}) => {
    world.calls.push({ args, accountId, cleanup, inputLength: input.length });
    // As the real runner: after an interrupt only cleanup calls start.
    if (signal?.aborted && !cleanup) return { code: null, timedOut: false, stdout: "", stderr: "" };
    const [command, sub] = args;
    if (command === "whoami") return { code: 0, timedOut: false, stdout: JSON.stringify({ loggedIn: true, email: "someone@example.test", accounts }), stderr: "" };
    const name = args[args.indexOf("--name") + 1];
    if (command === "secret" && sub === "list") {
      const secrets = world.workers.get(name);
      if (!secrets) return { code: 1, timedOut: false, stdout: "", stderr: `Worker "${name}" not found.` };
      return { code: 0, timedOut: false, stdout: JSON.stringify([...secrets].map((secret) => ({ name: secret, type: "secret_text" }))), stderr: "" };
    }
    if (command === "secret" && sub === "put") {
      if (args[2] === INVALID_SECRET_NAME && invalidPutStores) world.workers.get(name)?.add(args[2]);
      return { code: args[2] === INVALID_SECRET_NAME ? invalidPutExit : 0, timedOut: false, stdout: "", stderr: "" };
    }
    if (command === "delete") {
      if (deleteRemoves) world.workers.delete(name);
      return { code: 0, timedOut: false, stdout: "", stderr: "" };
    }
    return { code: 1, timedOut: false, stdout: "", stderr: "unknown" };
  };
  const deployCommand = async (worker) => {
    world.deploys += 1;
    if (deployExit !== 0) return { code: deployExit, timedOut: false, lines: [{ stream: "err", text: "failed", at: 0 }] };
    world.workers.set(worker, new Set(["DEPLOYMENT_KEY", "SETUP_CODE"]));
    return {
      code: 0,
      timedOut: false,
      lines: [
        { stream: "out", text: `Deployed to ${BASE}. Set-up:`, at: 0 },
        { stream: "out", text: `  Set-up code: ${SETUP_CODE}`, at: 0 },
        { stream: "out", text: `  Deployment key: ${DEPLOY_KEY}`, at: 0 },
      ],
    };
  };
  // The installation: one account, sessions keyed by cookie value.
  const sessions = new Map();
  let password = null;
  let refusalsLeft = settleRefusals;
  const transientReplies = [...settleReplies];
  let next = 0;
  const reply = (status, body, cookie) => {
    const headers = new Headers({ "content-type": "application/json" });
    if (cookie) headers.append("set-cookie", `__Host-session=${cookie}; Path=/; HttpOnly; Secure`);
    return new Response(JSON.stringify(body), { status, headers });
  };
  const fetchImpl = async (url, init = {}) => {
    const route = new URL(url).pathname;
    const cookie = /__Host-session=([^;]+)/.exec(init.headers?.cookie ?? "")?.[1] ?? null;
    const body = init.body ? JSON.parse(init.body) : {};
    if (init.method === "POST" && (init.headers?.origin !== BASE || init.headers?.["x-site-survey-design"] !== "1")) return reply(403, { error: { code: "origin_refused" } });
    if (route === "/api/v1/setup") {
      if (transientReplies.length > 0) {
        const answer = transientReplies.shift();
        return typeof answer === "number" ? reply(answer, {}) : reply(409, { error: { code: answer } });
      }
      if (setupRefusal) return reply(401, { error: { code: setupRefusal } });
      if (refusalsLeft > 0) {
        refusalsLeft -= 1;
        return reply(409, { error: { code: "setup_code_not_configured" } });
      }
      if (body.code !== SETUP_CODE) return reply(401, { error: { code: "setup_code_wrong" } });
      password = body.password;
      return reply(200, { installationName: body.installationName, email: body.email });
    }
    if (route === "/api/v1/session/sign-in") {
      if (body.password !== password || body.email !== "admin-16a@example.test") return reply(401, { error: { code: "signin_wrong" } });
      next += 1;
      const token = `token-${next}`;
      const ua = init.headers?.["user-agent"] ?? "";
      sessions.set(token, { device: /Firefox/.test(ua) ? "Firefox on Linux" : /Chrome/.test(ua) ? "Chrome on Windows" : null });
      return reply(200, { name: "Acceptance Administrator" }, token);
    }
    if (route === "/api/v1/session") {
      if (cookie && sessions.has(cookie)) return reply(200, { signedIn: true, name: "Acceptance Administrator", accountId: "acct-1", role: "administrator", installationName: "Acceptance 16a" });
      return reply(200, { signedIn: false, installationName: "Acceptance 16a" });
    }
    if (route === "/api/v1/account") {
      if (!cookie || !sessions.has(cookie)) return reply(401, { error: { code: "not_signed_in" } });
      const list = [...sessions].map(([token, entry]) => ({ current: token === cookie, device: entry.device, lastUsedAt: "2026-11-28T12:00:00.000Z", address: ADDRESS, city, country }));
      list.sort((a, b) => Number(b.current) - Number(a.current));
      return reply(200, { accountId: "acct-1", name: "Acceptance Administrator", email: "admin-16a@example.test", sessions: list });
    }
    if (route === "/api/v1/account/sessions/sign-out-others") {
      if (!cookie || !sessions.has(cookie)) return reply(401, { error: { code: "not_signed_in" } });
      if (body.accountId !== "acct-1") return reply(409, { error: { code: "account_changed" } });
      const ended = sessions.size - 1;
      const kept = sessions.get(cookie);
      sessions.clear();
      next += 1;
      const token = `token-${next}`;
      sessions.set(token, kept);
      return reply(200, { sessionsEnded: ended }, token);
    }
    return reply(404, { error: { code: "not_found" } });
  };
  let clock = Date.parse("2026-11-28T12:00:00.000Z");
  const effects = {
    wrangler,
    deployCommand,
    fetch: fetchImpl,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    print: (line) => world.printed.push(line),
    generatePassword: () => PASSWORD,
  };
  return { world, effects };
}

const secretsIn = (world, record) => [JSON.stringify(record), ...world.printed].join("\n");
const forbidden = [PASSWORD, SETUP_CODE, DEPLOY_KEY, "token-", CITY, ADDRESS];

describe("dry run against fakes", () => {
  test("a full run: checks 1 to 5 pass, the record holds the country code only, nothing secret printed", async () => {
    const { world, effects } = fakeWorld();
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.exitCode, 0, JSON.stringify(record));
    for (const number of ["1", "2", "3", "4", "5"]) assert.equal(record.checks[number].pass, true, `check ${number}`);
    assert.equal(record.checks[2].record.outcome, "country on each session");
    assert.equal(record.checks[4].record.nameListed, "yes");
    const text = secretsIn(world, record);
    for (const value of forbidden) assert.ok(!text.includes(value), `output holds ${value}`);
    assert.ok(!text.includes("someone@example.test"), "the Wrangler login's email is never recorded");
    // Every Wrangler call after the account check names the account; none is a tail.
    for (const call of world.calls.slice(1)) assert.equal(call.accountId, ACCOUNT_ID);
    assert.ok(!world.calls.some((call) => call.args[0] === "tail"));
    // The invalid-name put is followed by a list of the same Worker.
    const putIndex = world.calls.findIndex((call) => call.args[2] === INVALID_SECRET_NAME);
    assert.ok(putIndex > 0);
    assert.deepEqual(world.calls[putIndex + 1].args.slice(0, 2), ["secret", "list"]);
    assert.ok(world.calls[putIndex].inputLength > 0, "the throwaway value goes on standard input");
    assert.ok(!world.calls[putIndex].args.some((arg) => arg.length >= 32 && arg !== INVALID_SECRET_NAME));
    assert.equal(world.workers.has(WORKER), false);
  });

  test("set-up retried while the new code reaches every copy", async () => {
    const { effects } = fakeWorld({ settleRefusals: 2 });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.exitCode, 0);
    assert.equal(record.setup.retries, 2);
  });

  test("Cloudflare supplied no place: check 2 recorded as supplied none, not a failure", async () => {
    const { effects } = fakeWorld({ country: null, city: null });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.checks[2].pass, true);
    assert.equal(record.checks[2].record.outcome, "Cloudflare supplied none");
    assert.equal(record.exitCode, 0);
  });

  test("a put that exits 0 and stores nothing is recorded as row 11's case", async () => {
    const { effects } = fakeWorld({ invalidPutStores: false });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.checks[4].record.nameListed, "no");
    assert.match(record.checks[4].record.outcome, /^failed put exited 0/);
  });

  test("wrong account: nothing deployed, nothing deleted", async () => {
    const { world, effects } = fakeWorld({ accounts: [{ name: "Someone Else", id: ACCOUNT_ID }] });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.exitCode, 1);
    assert.match(record.stopped, /wrong account/);
    assert.equal(world.deploys, 0);
    assert.ok(!world.calls.some((call) => call.args[0] === "delete"));
  });

  test("two accounts visible to the login: nothing deployed", async () => {
    const { world, effects } = fakeWorld({ accounts: [{ name: ACCOUNT, id: ACCOUNT_ID }, { name: "Other", id: "f".repeat(32) }] });
    const record = await runSessionsAcceptance(effects);
    assert.match(record.stopped, /wrong account/);
    assert.equal(world.deploys, 0);
  });

  test("the Worker name already in use: nothing deployed, nothing deleted", async () => {
    const { world, effects } = fakeWorld({ exists: true });
    const record = await runSessionsAcceptance(effects);
    assert.match(record.stopped, /in use/);
    assert.equal(world.deploys, 0);
    assert.ok(!world.calls.some((call) => call.args[0] === "delete"));
    assert.equal(world.workers.has(WORKER), true);
  });

  test("a failed deploy stops the run and the Worker is still deleted and confirmed gone", async () => {
    const { world, effects } = fakeWorld({ deployExit: 1 });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.exitCode, 1);
    assert.match(record.stopped, /deploy/);
    assert.ok(world.calls.some((call) => call.args[0] === "delete"));
    assert.equal(record.checks[5].pass, true);
    assert.ok(!record.checks[1].pass);
  });

  test("a delete that removes nothing fails check 5", async () => {
    const { effects } = fakeWorld({ deleteRemoves: false });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.checks[5].pass, false);
    assert.equal(record.exitCode, 1);
  });

  test("a request that fails mid-run (status 0) still reaches the cleanup, with fixed text only", async () => {
    const { world, effects } = fakeWorld();
    const realFetch = effects.fetch;
    effects.fetch = async (url, init) => {
      if (new URL(url).pathname === "/api/v1/account") throw new Error(`boom ${PASSWORD}`);
      return realFetch(url, init);
    };
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.checks[5].pass, true);
    assert.ok(!secretsIn(world, record).includes(PASSWORD));
  });
});

describe("real effects with a fake spawn", () => {
  const fakeChild = (code = 0) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.exitCode = null;
    child.signalCode = null;
    child.kill = () => {};
    child.stdinText = "";
    child.stdin.on("data", (chunk) => {
      child.stdinText += chunk;
    });
    child.stdin.on("finish", () => setImmediate(() => child.emit("close", code)));
    return child;
  };

  test("Wrangler arguments naming another Worker, or a tail, are refused", () => {
    assert.throws(() => assertWranglerArgs(["secret", "list", "--name", "site-studio-test-15a"]));
    assert.throws(() => assertWranglerArgs(["tail", WORKER]));
    assert.doesNotThrow(() => assertWranglerArgs(["secret", "list", "--name", WORKER, "--format", "json"]));
  });

  test("a Wrangler call gets its input on standard input, the account id in its environment, never the deployment key", async () => {
    const started = [];
    const spawnImpl = (command, args, options) => {
      const child = fakeChild(0);
      started.push({ command, args, options, child });
      return child;
    };
    const run = createWranglerRunner({ root: "/root", env: { PATH: "x", SITE_SURVEY_DEPLOYMENT_KEY: DEPLOY_KEY }, spawnImpl });
    const result = await run(["secret", "put", INVALID_SECRET_NAME, "--name", WORKER], { input: "throwaway-value", accountId: ACCOUNT_ID });
    assert.equal(result.code, 0);
    assert.equal(started.length, 1);
    assert.equal(started[0].child.stdinText, "throwaway-value");
    assert.ok(!started[0].args.includes("throwaway-value"));
    assert.ok(started[0].args.includes(INVALID_SECRET_NAME), "the spaced name stays one argument");
    assert.equal(started[0].options.shell, false);
    assert.equal(started[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
    assert.equal(started[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
  });

  test("the deploy command is started for the test Worker only, with no deployment key in its environment", async () => {
    const started = [];
    const spawnImpl = (command, options) => {
      const child = fakeChild(0);
      started.push({ command, options });
      setImmediate(() => {
        child.stdout.end("line one\n");
        child.stderr.end();
        child.emit("close", 0);
      });
      return child;
    };
    const deploy = createDeployCommand({ root: "/root", env: { PATH: "x", SITE_SURVEY_DEPLOYMENT_KEY: DEPLOY_KEY }, spawnImpl, platform: "win32" });
    assert.throws(() => deploy("site-studio-test-15a", { accountId: ACCOUNT_ID }));
    const result = await deploy(WORKER, { accountId: ACCOUNT_ID });
    assert.equal(result.code, 0);
    assert.equal(started[0].command, `npm run deploy:cloudflare -- --name ${WORKER}`);
    assert.equal(started[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
    assert.equal(started[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
    assert.deepEqual(result.lines.map((line) => line.text), ["line one"]);
  });
});

describe("review round 1: the paths the first tests did not reach", () => {
  test("check 2 fails when there are not two sessions, and a country that is not a code counts as absent", () => {
    const one = check2Pass({ accountRead: { status: 200, sessions: [session({ current: true, country: null, city: null })] } });
    assert.equal(one.pass, false);
    assert.equal(one.record.outcome, "not two sessions");
    const notCode = check2Pass({ accountRead: { status: 200, sessions: [session({ current: true }), session({ country: "United States" })] } });
    assert.equal(notCode.pass, false);
    assert.equal(notCode.record.outcome, "country on some sessions only");
  });

  test("check 3 fails when the account still lists two sessions afterwards", () => {
    const result = check3Pass({ signOutOthers: { status: 200, sessionsEnded: 1 }, otherRead: { status: 200, signedIn: false }, currentRead: { status: 200, signedIn: true }, sessionsAfter: 2 });
    assert.equal(result.pass, false);
  });

  test("an effect that throws mid-run: recorded as an unexpected error with fixed text, checks 1 to 4 not run, cleanup still runs", async () => {
    const { world, effects } = fakeWorld();
    effects.deployCommand = async () => {
      throw new Error(`boom ${PASSWORD}`);
    };
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.stopped, "unexpected error");
    assert.equal(record.error, "unexpected Error");
    for (const number of ["1", "2", "3", "4"]) assert.ok(record.checks[number].record.notRun, `check ${number} not run`);
    assert.ok(world.calls.some((call) => call.args[0] === "delete"));
    assert.equal(record.checks[5].pass, true);
    assert.ok(!secretsIn(world, record).includes(PASSWORD));
    assert.equal(record.exitCode, 1);
  });

  test("an interrupt mid-run: recorded as interrupted, the remaining checks not run, the Worker still deleted with cleanup calls", async () => {
    const controller = new AbortController();
    const { world, effects } = fakeWorld({ signal: controller.signal });
    const realFetch = effects.fetch;
    effects.fetch = async (url, init) => {
      if (new URL(url).pathname === "/api/v1/account/sessions/sign-out-others") controller.abort();
      return realFetch(url, init);
    };
    const record = await runSessionsAcceptance(effects, { signal: controller.signal });
    assert.equal(record.stopped, "interrupted");
    assert.equal(record.checks[1].pass, true);
    assert.equal(record.checks[3].record.notRun, "interrupted");
    assert.equal(record.checks[4].record.notRun, "interrupted");
    const deletes = world.calls.filter((call) => call.args[0] === "delete");
    assert.equal(deletes.length, 1);
    assert.equal(deletes[0].cleanup, true);
    assert.ok(!world.calls.some((call) => call.args[2] === INVALID_SECRET_NAME), "no put after the interrupt");
    assert.equal(record.checks[5].pass, true);
    assert.equal(world.workers.has(WORKER), false);
  });

  test("an interrupt during the account check: nothing deployed and nothing deleted, recorded as interrupted", async () => {
    const controller = new AbortController();
    const { world, effects } = fakeWorld({ signal: controller.signal });
    const realWrangler = effects.wrangler;
    effects.wrangler = async (args, options) => {
      if (args[0] === "whoami") controller.abort();
      return realWrangler(args, options);
    };
    const record = await runSessionsAcceptance(effects, { signal: controller.signal });
    assert.equal(record.stopped, "interrupted: nothing deployed");
    assert.equal(world.deploys, 0);
    assert.ok(!world.calls.some((call) => call.args[0] === "delete"));
  });

  test("a failed set-up (a wrong code is never retried): checks 1 to 3 not run, check 4 still recorded, cleanup runs", async () => {
    const { world, effects } = fakeWorld({ setupRefusal: "setup_code_wrong" });
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.stopped, "set-up failed");
    assert.equal(record.setup.retries, 0);
    for (const number of ["1", "2", "3"]) assert.equal(record.checks[number].record.notRun, "set-up failed");
    assert.equal(record.checks[4].pass, true);
    assert.equal(record.checks[4].record.nameListed, "yes");
    assert.equal(record.checks[5].pass, true);
    assert.ok(world.calls.some((call) => call.args[0] === "delete"));
  });

  test("set-up retried on setup_code_replaced, a failed request, a 404 and a 503", async () => {
    const { effects } = fakeWorld({ settleReplies: ["setup_code_replaced", 404, 503] });
    const realFetch = effects.fetch;
    let failed = false;
    effects.fetch = async (url, init) => {
      if (!failed && new URL(url).pathname === "/api/v1/setup") {
        failed = true;
        throw new Error("network");
      }
      return realFetch(url, init);
    };
    const record = await runSessionsAcceptance(effects);
    assert.equal(record.setup.retries, 4);
    assert.equal(record.exitCode, 0);
  });

  test("a line that would hold a secret is withheld with fixed text", async () => {
    // A password that looks like a refusal code reaches the set-up line, which must not be printed.
    const looksLikeCode = "password_shaped_like_a_refusal_code";
    const { world, effects } = fakeWorld({ setupRefusal: looksLikeCode });
    effects.generatePassword = () => looksLikeCode;
    const record = await runSessionsAcceptance(effects);
    assert.ok(world.printed.includes("A line was withheld: it would have held a secret value."));
    assert.ok(!secretsIn(world, record).includes(looksLikeCode));
    assert.equal(record.exitCode, 1);
  });

  test("a cookie the jar held earlier stays on the withheld list after it is replaced", async () => {
    const cookies = [];
    const fetchImpl = async () => {
      const headers = new Headers();
      headers.append("set-cookie", `__Host-session=value-${cookies.length + 1}; Path=/`);
      return new Response("{}", { status: 200, headers });
    };
    const page = createBrowser({ fetchImpl, origin: BASE, userAgent: "x", onCookies: (value) => cookies.push(value) });
    await page.get("/a");
    await page.get("/b");
    assert.deepEqual(cookies, ["__Host-session=value-1", "__Host-session=value-2"]);
  });

  test("after an interrupt a cleanup Wrangler call still starts and any other does not", async () => {
    const controller = new AbortController();
    controller.abort();
    const started = [];
    const spawnImpl = (command, args) => {
      const child = new EventEmitter();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new PassThrough();
      child.exitCode = null;
      child.signalCode = null;
      child.kill = () => {};
      child.stdin.on("finish", () => setImmediate(() => child.emit("close", 0)));
      started.push(args);
      return child;
    };
    const run = createWranglerRunner({ root: "/root", env: {}, spawnImpl, signal: controller.signal });
    const plain = await run(["secret", "list", "--name", WORKER]);
    assert.equal(plain.code, null);
    assert.equal(started.length, 0);
    const cleanup = await run(["delete", "--name", WORKER, "--force"], { cleanup: true });
    assert.equal(cleanup.code, 0);
    assert.equal(started.length, 1);
  });
});
