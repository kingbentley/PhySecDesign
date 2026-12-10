// Story 1.14, spec 6 (D-17), matrix row "Fakes": the deployed 100,000-entry export run
// (deploy/acceptance/activity-export.mjs), tried against stand-ins only. Nothing here starts Wrangler,
// npm, a browser or a request to any address: every outside effect is a fake, and the spawn factories
// get a fake `spawnImpl`. Every value below is made up in the shape the real one has.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { register } from "node:module";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";
import {
  ADMIN,
  CONFIRM_FLAG,
  EXPORT_LIMIT_MS,
  MIN_ROWS,
  SEED_CALLS,
  SEED_COUNT,
  SEED_PATH,
  SEED_VARIABLE,
  WORKER,
  countCsvRecords,
  createDeployCommand,
  createPlaywrightBrowser,
  createRebuildCommand,
  createRecordWriter,
  parseRunnerArgs,
  runActivityExportAcceptance,
  runFromCommandLine,
} from "../deploy/acceptance/activity-export.mjs";
import { EXPORT_HEADER, buildRecordMarkdown, buildRunRecord, exitCodeFor } from "../deploy/acceptance/activity-export-record.mjs";

// The export's own header, for the check that the script expects it: src/admin/activityExport.js
// imports shared/activity.ts, which imports its siblings without an extension, as the bundler
// resolves them, so a relative import that is not found is retried with `.ts` (as
// tests/activity-export.test.mjs does), in this test file's process only.
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { ACTIVITY_CSV_HEADER } = await import("../src/admin/activityExport.js");

const ORIGIN = `https://${WORKER}.acceptance-sub.workers.dev`;
const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const ADMIN_ACCOUNT = "acct-0f1e2d3c4b5a69788796a5b4c3d2e1f0";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

let counter = 0;
const symbols = (n) => {
  let text = "";
  for (let index = 0; index < n; index += 1) text += ALPHABET[(counter * 7 + index * 13) % 32];
  counter += 1;
  return text;
};
const base64url43 = () => {
  counter += 1;
  return Buffer.alloc(32, counter).toString("base64url");
};

/**
 * A fake world: a clock, Wrangler, the deploy command, the rebuild, an installation that answers
 * set-up, sign-in, the session read, the seed and the activity read, and a browser that signs in,
 * opens Activity and exports. Options shape the replies.
 */
function createWorld(options = {}) {
  const {
    accounts = [{ name: "PhySec Site Studio", id: ACCOUNT_ID }],
    workerExists = false,
    deployCode = 0,
    deployThrows = false,
    setupStatus = 200,
    // The 1-based seed call that fails, and how: a status with a refusal, or "drop" (no answer).
    seedFailsAt = null,
    seedFailure = { status: 500, code: "internal_error" },
    // The seed call after which the run is interrupted (the controller aborts).
    interruptAfterSeedCall = null,
    interruptDuring = null,
    deleteCode = 0,
    deleteThrows = false,
    goneAfterDelete = true,
    rebuildCode = 0,
    // Whether the rebuilt bundle still holds the seed route.
    seedInDist = false,
    // Page-driver calls that never settle: "open", "export" or "close" ("export abort": never
    // settles, and the run is interrupted meanwhile).
    hang = null,
    // The generated password, for the withheld-output test.
    password = null,
    // The export: milliseconds it takes, the rows it holds (null: the log's size), whether a header came.
    exportMs = 6 * 60_000,
    exportRows = null,
    exportHeader = true,
    exportDownloaded = true,
    browserSignInOk = true,
    activityStuckCursor = false,
    // Entries already in the log before set-up (none on a new Worker).
    startingEntries = 0,
  } = options;
  let clock = Date.UTC(2026, 11, 10, 9, 0, 0);
  const now = () => clock;
  const sleep = async (ms) => {
    clock += Math.max(0, ms);
  };
  const controller = new AbortController();
  const deploymentKey = base64url43();
  const setupCode = symbols(24);
  const cookieValue = base64url43();
  const printed = [];
  const written = [];
  const events = [];
  const wranglerCalls = [];
  const seedCalls = [];
  const state = { deployed: false, deleted: false, password: null, log: startingEntries, browserOpened: 0, browserClosed: 0, browserSignIn: null, exportsAsked: 0, rebuilds: 0, activityReads: 0 };
  const wrangler = async (args, { accountId, cleanup } = {}) => {
    wranglerCalls.push({ args, accountId, cleanup: Boolean(cleanup) });
    if (args[0] === "--version") return { code: 0, timedOut: false, stdout: " ⛅️ wrangler 4.164.0\n", stderr: "" };
    if (args[0] === "whoami") return { code: 0, timedOut: false, stdout: JSON.stringify({ loggedIn: true, accounts }), stderr: "" };
    if (args[0] === "secret" && args[1] === "list") {
      events.push(cleanup ? "confirm" : "safety");
      const exists = workerExists || (state.deployed && !(state.deleted && goneAfterDelete));
      if (exists) return { code: 0, timedOut: false, stdout: JSON.stringify([{ name: "DEPLOYMENT_KEY", type: "secret_text" }]), stderr: "" };
      return { code: 1, timedOut: false, stdout: "", stderr: `✘ [ERROR] Worker "${args[3]}" not found.\n` };
    }
    if (args[0] === "delete") {
      events.push("delete");
      if (deleteThrows) throw new Error(`a failure holding ${setupCode}`);
      state.deleted = deleteCode === 0;
      return { code: deleteCode, timedOut: false, stdout: "", stderr: "" };
    }
    return { code: 1, timedOut: false, stdout: "", stderr: "unknown" };
  };
  const deployCommand = async (worker, { accountId } = {}) => {
    assert.equal(worker, WORKER);
    assert.equal(accountId, ACCOUNT_ID);
    events.push("deploy");
    if (deployThrows) throw new Error(`a failure holding ${deploymentKey}`);
    clock += 90_000;
    state.deployed = true;
    if (interruptDuring === "deploy") controller.abort();
    const at = clock;
    const lines = [
      { stream: "out", text: "Deploying.", at },
      { stream: "out", text: `  Deployment key: ${deploymentKey}`, at },
      { stream: "out", text: `Deployed to ${ORIGIN}. Set-up is open.`, at },
      { stream: "out", text: `  Set-up code: ${setupCode}`, at },
    ];
    return { code: deployCode, timedOut: false, lines: deployCode === 0 ? lines : lines.slice(0, 1) };
  };
  const rebuild = async () => {
    events.push("rebuild");
    state.rebuilds += 1;
    clock += 40_000;
    return { code: rebuildCode, timedOut: false, ...(rebuildCode === 0 ? { seedInDist } : {}) };
  };
  const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  const refusal = (status, code) => reply(status, { error: { code, message: "Refused." } });
  const fetchImpl = async (url, init = {}) => {
    clock += 120;
    const { pathname, origin, searchParams } = new URL(url);
    assert.equal(origin, ORIGIN);
    const body = init.body ? JSON.parse(init.body) : {};
    if (init.method === "POST") {
      assert.equal(init.headers.origin, ORIGIN);
      assert.equal(init.headers["x-site-survey-design"], "1");
    }
    const signedIn = init.headers.cookie === `__Host-session=${cookieValue}`;
    if (pathname === "/api/v1/setup") {
      assert.equal(body.code, setupCode);
      if (setupStatus !== 200) return refusal(setupStatus, "setup_code_wrong");
      state.password = body.password;
      state.log += 1;
      return reply(200, { name: ADMIN.name });
    }
    if (pathname === "/api/v1/session/sign-in") {
      if (body.email !== ADMIN.email || body.password !== state.password) return refusal(401, "signin_failed");
      state.log += 1;
      return reply(200, { name: ADMIN.name }, { "set-cookie": `__Host-session=${cookieValue}; Path=/; Secure; HttpOnly` });
    }
    if (pathname === "/api/v1/session") {
      return reply(200, signedIn ? { signedIn: true, name: ADMIN.name, accountId: ADMIN_ACCOUNT, installationName: ADMIN.installationName } : { signedIn: false });
    }
    if (pathname === SEED_PATH) {
      assert.equal(init.method, "POST");
      seedCalls.push({ ...body, at: clock });
      const number = seedCalls.length;
      if (interruptAfterSeedCall === number) controller.abort();
      if (!signedIn) return refusal(401, "not_signed_in");
      assert.equal(body.accountId, ADMIN_ACCOUNT);
      if (seedFailsAt === number) {
        if (seedFailure === "drop") throw new Error("no answer");
        return refusal(seedFailure.status, seedFailure.code);
      }
      clock += 800;
      state.log += body.count;
      return reply(200, { appended: body.count });
    }
    if (pathname === "/api/v1/activity") {
      assert.equal(init.method, "GET");
      state.activityReads += 1;
      if (!signedIn) return refusal(401, "not_signed_in");
      const limit = Number(searchParams.get("limit"));
      assert.equal(limit, 500);
      const offset = searchParams.has("before") ? Number(searchParams.get("before").slice(1)) : 0;
      const take = Math.max(0, Math.min(limit, state.log - offset));
      const entries = Array.from({ length: take }, (_, index) => ({ id: state.log - offset - index }));
      const more = offset + take < state.log;
      const next = more ? (activityStuckCursor ? "c0" : `c${offset + take}`) : null;
      return reply(200, { entries, next });
    }
    return refusal(404, "not_found");
  };
  const never = () => new Promise(() => {});
  const openBrowser = async () => {
    events.push("browser");
    state.browserOpened += 1;
    if (hang === "open") return never();
    return {
      async signIn({ origin, email, password }) {
        assert.equal(origin, ORIGIN);
        state.browserSignIn = { email, password };
        if (interruptDuring === "browser sign-in") controller.abort();
        if (!browserSignInOk || email !== ADMIN.email || password !== state.password) return { signedIn: false };
        state.log += 1;
        clock += 4_000;
        return { signedIn: true };
      },
      async openActivity({ origin }) {
        assert.equal(origin, ORIGIN);
        clock += 2_000;
        return { opened: true };
      },
      async exportCsv({ timeoutMs }) {
        events.push("export");
        state.exportsAsked += 1;
        assert.equal(timeoutMs, EXPORT_LIMIT_MS);
        if (interruptDuring === "export") controller.abort();
        if (hang === "export") return never();
        if (hang === "export abort") {
          controller.abort();
          return never();
        }
        clock += Math.min(exportMs, timeoutMs);
        if (exportMs > timeoutMs || !exportDownloaded) return { downloaded: false, timedOut: exportMs > timeoutMs, header: null, rows: null };
        return { downloaded: true, timedOut: false, header: exportHeader, rows: exportRows ?? state.log };
      },
      async close() {
        events.push("browser closed");
        state.browserClosed += 1;
        if (hang === "close") return never();
      },
    };
  };
  const writeRecord = async (date, text) => {
    written.push({ date, text });
    return `deploy/acceptance/runs/activity-export-${date}.md`;
  };
  const effects = {
    wrangler,
    deployCommand,
    rebuild,
    openBrowser,
    fetch: fetchImpl,
    now,
    clock: now,
    sleep,
    cleanupSleep: sleep,
    print: (line) => printed.push(line),
    writeRecord,
    sourceRevision: async () => ({ commit: "0123456789abcdef0123456789abcdef01234567", localChanges: "no" }),
    generatePassword: () => password ?? base64url43(),
    // A step's time limit passes only after every settled stand-in has answered (they answer in
    // microtasks); a stand-in that never settles therefore meets its limit.
    wait: () => new Promise((resolve) => setImmediate(resolve)),
  };
  return { effects, controller, state, printed, written, events, wranglerCalls, seedCalls, deploymentKey, setupCode, cookieValue };
}

function run(world) {
  return runActivityExportAcceptance(world.effects, { signal: world.controller.signal });
}

/** Every value the world made that must never be printed, recorded or written. */
function secretsOf(world) {
  return [world.deploymentKey, world.setupCode, world.cookieValue, world.state.password, ORIGIN, `${WORKER}.acceptance-sub`].filter(Boolean);
}

function assertNothingSecret(world, record) {
  const texts = [...world.printed, ...world.written.map((entry) => entry.text), JSON.stringify(record), ...world.wranglerCalls.map((call) => JSON.stringify(call.args))];
  for (const text of texts) for (const value of secretsOf(world)) assert.ok(!text.includes(value), `a secret or the address reached the output or the record: ${text.slice(0, 80)}`);
}

const deletes = (world) => world.wranglerCalls.filter((call) => call.args[0] === "delete");

function assertCleanedUp(world) {
  assert.equal(deletes(world).length, 1, "the Worker is deleted once");
  assert.deepEqual(deletes(world)[0].args, ["delete", "--name", WORKER, "--force"]);
  assert.equal(deletes(world)[0].cleanup, true);
  assert.equal(world.state.rebuilds, 1, "the rebuild without the variable runs once");
  assert.ok(world.events.lastIndexOf("rebuild") > world.events.lastIndexOf("delete"), "the rebuild comes after the delete");
  assert.ok(world.events.indexOf("confirm") > world.events.indexOf("delete"), "the Worker's absence is checked after the delete");
}

describe("the command line", () => {
  test("refuses to start without the confirmation flag, or with anything else, and starts nothing", async () => {
    for (const argv of [[], ["--confirm"], [`${CONFIRM_FLAG}=yes`], [CONFIRM_FLAG, CONFIRM_FLAG], [CONFIRM_FLAG, "--name", "site-studio-test-other"], ["--name", WORKER]]) {
      const printed = [];
      let created = 0;
      const code = await runFromCommandLine({ argv, print: (line) => printed.push(line), createEffects: () => { created += 1; return {}; } });
      assert.equal(code, 2, JSON.stringify(argv));
      assert.equal(created, 0, JSON.stringify(argv));
      assert.ok(printed.some((line) => line.includes(CONFIRM_FLAG)), "the usage line names the flag");
    }
    assert.deepEqual(parseRunnerArgs([CONFIRM_FLAG]), { confirmed: true });
  });

  test("with the flag, the run starts on site-studio-test-114 and its exit code is the record's", async () => {
    const world = createWorld();
    const code = await runFromCommandLine({ argv: [CONFIRM_FLAG], print: () => {}, createEffects: () => world.effects, signal: world.controller.signal });
    assert.equal(code, 0);
    assert.equal(WORKER, "site-studio-test-114");
  });
});

describe("the whole run against stand-ins", () => {
  test("passes: deploys, sets up, seeds 100 × 1,000 numbered entries once each, exports through the page, deletes the Worker and rebuilds", async () => {
    const world = createWorld();
    const record = await run(world);
    assert.equal(record.exitCode, 0, JSON.stringify(record));
    assert.equal(record.result, "pass");
    // Seeding: 100 calls of 1,000, numbered 1, 1001, …, 99001; never a retry.
    assert.equal(SEED_CALLS, 100);
    assert.equal(SEED_COUNT, 1000);
    assert.equal(world.seedCalls.length, 100);
    assert.deepEqual(world.seedCalls.map((call) => call.start), Array.from({ length: 100 }, (_, index) => index * 1000 + 1));
    assert.ok(world.seedCalls.every((call) => call.count === 1000 && call.accountId === ADMIN_ACCOUNT));
    // The export's rows equal the log's size read just before it, at least 100,000.
    assert.equal(record.export.rows, record.export.logSize);
    assert.ok(record.export.logSize >= MIN_ROWS);
    assert.equal(record.export.logSize, 100_000 + 3, "set-up, the API sign-in and the page's sign-in, then the seed");
    assert.equal(record.export.sizeBeforeSeed, 2, "set-up and the API sign-in, read before the seed");
    assert.equal(record.rebuild.seedInDist, "no");
    assert.equal(record.export.seconds, 360);
    assert.ok(record.seed.seconds > 0);
    // The browser signed in as the run's administrator, with the run's password; it was closed.
    assert.deepEqual(world.state.browserSignIn, { email: ADMIN.email, password: world.state.password });
    assert.equal(world.state.browserClosed, 1);
    // Order: safety, deploy, seed, browser, export, delete, confirm, rebuild.
    assert.deepEqual(world.events.filter((event) => ["safety", "deploy", "browser", "export", "delete", "rebuild"].includes(event)), ["safety", "deploy", "browser", "export", "delete", "rebuild"]);
    assertCleanedUp(world);
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.rebuild.pass, true);
    assert.ok(world.printed.includes("Result: PASS."));
    assert.equal(world.written.length, 1);
    assertNothingSecret(world, record);
  });

  test("a failing deploy: nothing is seeded or exported; the Worker is deleted and the rebuild runs; exit 1", async () => {
    const world = createWorld({ deployCode: 1 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "deploy failed");
    assert.equal(world.seedCalls.length, 0);
    assert.equal(world.state.browserOpened, 0);
    assertCleanedUp(world);
    assertNothingSecret(world, record);
  });

  test("a deploy command that throws: the Worker is still deleted and the rebuild runs; the error is recorded by kind only", async () => {
    const world = createWorld({ deployThrows: true });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.error, "unexpected Error");
    assertCleanedUp(world);
    assertNothingSecret(world, record);
  });

  test("a failing set-up stops before seeding; the Worker is deleted and the rebuild runs", async () => {
    const world = createWorld({ setupStatus: 400 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "set-up failed");
    assert.equal(world.seedCalls.length, 0);
    assertCleanedUp(world);
  });

  for (const [label, failure] of [
    ["a refusal", { status: 500, code: "internal_error" }],
    ["a 409 busy", { status: 409, code: "updating" }],
    ["no answer", "drop"],
  ]) {
    test(`a failing seed call (${label}) stops the run: never retried, nothing exported, the Worker deleted, the rebuild run`, async () => {
      const world = createWorld({ seedFailsAt: 37, seedFailure: failure });
      const record = await run(world);
      assert.equal(record.exitCode, 1);
      assert.equal(record.stopped, "seed call failed");
      assert.equal(world.seedCalls.length, 37, "no call after the failed one, and the failed one is not sent again");
      assert.equal(new Set(world.seedCalls.map((call) => call.start)).size, 37, "no start is sent twice");
      assert.equal(record.seed.calls, 36);
      assert.equal(record.seed.failedCall, 37);
      assert.equal(world.state.browserOpened, 0);
      assertCleanedUp(world);
      assertNothingSecret(world, record);
    });
  }

  test("a seed answer that is not exactly the count asked stops the run as a failed call", async () => {
    const world = createWorld();
    const realFetch = world.effects.fetch;
    let calls = 0;
    world.effects.fetch = async (url, init) => {
      const response = await realFetch(url, init);
      if (new URL(url).pathname === SEED_PATH && ++calls === 5) return new Response(JSON.stringify({ appended: 999 }), { status: 200 });
      return response;
    };
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "seed call failed");
    assert.equal(world.seedCalls.length, 5);
    assertCleanedUp(world);
  });

  test("an export over 15 minutes fails; the browser is closed, the Worker deleted and the rebuild run", async () => {
    const world = createWorld({ exportMs: EXPORT_LIMIT_MS + 1 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.export.downloaded, "no");
    assert.equal(record.export.timedOut, "yes");
    assert.equal(world.state.browserClosed, 1);
    assertCleanedUp(world);
  });

  test("an export whose rows differ from the log's size fails", async () => {
    const world = createWorld({ exportRows: 99_999 + 3 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.export.pass, false);
    assertCleanedUp(world);
  });

  test("an export without the header fails", async () => {
    const world = createWorld({ exportHeader: false });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.export.pass, false);
  });

  test("a log under 100,000 entries fails, though the file matches it", () => {
    const passing = buildRunRecord({ ...observedPassing(), export: { downloaded: "yes", timedOut: "no", header: "yes", rows: 99_999, logSize: 99_999, sizeBeforeSeed: 0, seconds: 60, pass: true } });
    assert.equal(passing.export.pass, false);
    assert.equal(exitCodeFor(passing), 1);
    // A log of 100,000 that held more than nothing before the seed lacks some seeded entries.
    const short = buildRunRecord({ ...observedPassing(), export: { downloaded: "yes", timedOut: "no", header: "yes", rows: 100_000, logSize: 100_000, sizeBeforeSeed: 2, seconds: 60 } });
    assert.equal(short.export.pass, false);
    assert.equal(buildRunRecord(observedPassing()).exitCode, 0);
  });

  test("a page sign-in that fails stops before the export; the browser is closed and the Worker deleted", async () => {
    const world = createWorld({ browserSignInOk: false });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "the page's sign-in failed");
    assert.equal(world.state.exportsAsked, 0);
    assert.equal(world.state.browserClosed, 1);
    assertCleanedUp(world);
  });

  test("a size read whose cursor does not move stops the run before the export", async () => {
    const world = createWorld({ activityStuckCursor: true });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "the log's size could not be read");
    assert.equal(world.state.exportsAsked, 0);
    assertCleanedUp(world);
  });

  test("the wrong account, or the Worker name in use, stops before anything is deployed, deleted or built", async () => {
    for (const options of [{ accounts: [{ name: "Another account", id: ACCOUNT_ID }] }, { accounts: [{ name: "PhySec Site Studio", id: ACCOUNT_ID }, { name: "Other", id: "f".repeat(32) }] }, { workerExists: true }]) {
      const world = createWorld(options);
      const record = await run(world);
      assert.equal(record.exitCode, 1, JSON.stringify(options));
      assert.ok(!world.events.includes("deploy"));
      assert.equal(deletes(world).length, 0, "nothing deployed, so nothing deleted");
      assert.equal(world.state.rebuilds, 0, "nothing built with the variable, so no rebuild");
      assert.equal(world.written.length, 1, "the record is still written");
    }
  });
});

describe("the Worker left deployed", () => {
  for (const [label, options] of [
    ["the delete fails", { deleteCode: 1 }],
    ["the delete cannot be run", { deleteThrows: true }],
    ["the delete succeeds but the Worker is still listed", { goneAfterDelete: false }],
  ]) {
    test(`${label}: "Worker left deployed" is recorded and printed with the manual delete step; exit non-zero; the rebuild still runs`, async () => {
      const world = createWorld(options);
      const record = await run(world);
      assert.equal(record.exitCode, 1);
      assert.equal(record.cleanup.confirmedGone, "no");
      assert.equal(record.cleanup.leftDeployed, "Worker left deployed");
      assert.ok(world.printed.some((line) => line.includes("Worker left deployed")));
      assert.ok(world.printed.some((line) => line.includes(`npx wrangler delete --name ${WORKER}`)), "the manual delete step is printed");
      assert.ok(world.written[0].text.includes("Worker left deployed"));
      assert.equal(world.state.rebuilds, 1);
      // The Worker's absence was asked three times before giving up.
      assert.equal(world.wranglerCalls.filter((call) => call.args[0] === "secret" && call.cleanup).length, 3);
      assertNothingSecret(world, record);
    });
  }
});

describe("an interrupt", () => {
  test("during seeding: no further seed call; the Worker is deleted and the rebuild runs; exit 1", async () => {
    const world = createWorld({ interruptAfterSeedCall: 10 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "interrupted");
    assert.equal(world.seedCalls.length, 10);
    assert.equal(world.state.browserOpened, 0);
    assertCleanedUp(world);
  });

  test("during the deploy: the Worker is deleted and the rebuild runs", async () => {
    const world = createWorld({ interruptDuring: "deploy" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "interrupted");
    assert.equal(world.seedCalls.length, 0);
    assertCleanedUp(world);
  });

  test("during the page's sign-in or the export: the browser is closed, the Worker deleted and the rebuild run", async () => {
    for (const interruptDuring of ["browser sign-in", "export"]) {
      const world = createWorld({ interruptDuring });
      const record = await run(world);
      assert.equal(record.exitCode, 1, interruptDuring);
      assert.equal(record.stopped, "interrupted");
      assert.equal(world.state.browserClosed, 1);
      assertCleanedUp(world);
    }
  });

  test("before anything was deployed: nothing is deleted or built", async () => {
    const world = createWorld();
    world.controller.abort();
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.ok(!world.events.includes("deploy"));
    assert.equal(deletes(world).length, 0);
    assert.equal(world.state.rebuilds, 0);
  });
});

describe("a page-driver call that never settles", () => {
  test("an export that never answers meets the run's own limit: the Worker is deleted, the browser closed and the rebuild run; exit 1", async () => {
    const world = createWorld({ hang: "export" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.export.timedOut, "yes");
    assert.equal(world.state.browserClosed, 1);
    assertCleanedUp(world);
  });

  test("an export that never answers, then an interrupt: the run stops as interrupted and still cleans up", async () => {
    const world = createWorld({ hang: "export abort" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "interrupted");
    assertCleanedUp(world);
  });

  test("a browser that never opens stops the run; the Worker is deleted and the rebuild run", async () => {
    const world = createWorld({ hang: "open" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.stopped, "the browser did not open");
    assertCleanedUp(world);
  });

  test("a browser close that never answers holds up neither the delete nor the rebuild: the Worker is deleted before the browser is closed", async () => {
    const world = createWorld({ hang: "close" });
    const record = await run(world);
    assert.equal(record.exitCode, 0);
    assertCleanedUp(world);
    assert.ok(world.events.indexOf("delete") < world.events.indexOf("browser closed"));
  });
});

describe("the rebuild without the variable", () => {
  test("a rebuilt bundle that still holds the seed route fails the run", async () => {
    const world = createWorld({ seedInDist: true });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.rebuild.seedInDist, "yes");
    assert.equal(record.rebuild.pass, false);
  });

  test("a failed rebuild fails the run and says dist/ may still hold the seed build", async () => {
    const world = createWorld({ rebuildCode: 1 });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.equal(record.rebuild.pass, false);
    assert.ok(world.printed.some((line) => line.includes("dist/") && line.includes("npm run build")));
  });
});

describe("no secret in any output", () => {
  test("a passing run prints and records no set-up code, key, password, cookie or address, nor anything shaped like one", async () => {
    const world = createWorld();
    const record = await run(world);
    assert.equal(record.exitCode, 0);
    assertNothingSecret(world, record);
    for (const text of [...world.printed, world.written[0].text]) {
      assert.ok(!/[A-HJ-NP-Z2-9]{24}/.test(text), "no 24-symbol value is printed or written");
      assert.ok(!/[A-Za-z0-9_-]{43}/.test(text), "no 43-character value is printed or written");
    }
  });

  test("a line and a record that would hold a known secret are withheld: the run fails, and only fixed text is written", async () => {
    // A stand-in password that appears in the run's own lines and in the record's text.
    const world = createWorld({ password: "Rows exported" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.ok(world.printed.includes("The record was withheld: it would have held a secret value."));
    for (const text of [...world.printed, world.written[0].text, JSON.stringify(record)]) assert.ok(!text.includes("Rows exported"), text.slice(0, 80));
    assert.equal(world.written.length, 1);
    assert.match(world.written[0].text, /The record was withheld/);
  });

  test("a printed line that would hold a known secret is withheld and fails the run", async () => {
    const world = createWorld({ password: "Seeded 10 of" });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assert.ok(world.printed.includes("A line was withheld: it would have held a secret value."));
    for (const text of world.printed) assert.ok(!text.includes("Seeded 10 of"));
  });

  test("an effect's error that holds a secret reaches neither the output nor the record: only its kind is kept", async () => {
    const world = createWorld({ deleteThrows: true });
    const record = await run(world);
    assert.equal(record.exitCode, 1);
    assertNothingSecret(world, record);
  });

  test("the record and its markdown keep only their own fields: no address, cookie, password, key or code", () => {
    const observed = { ...observedPassing(), address: ORIGIN, password: "p", setupCode: symbols(24), cookie: "c", deploy: { exitCode: 0, timedOut: "no", setupCodeLines: 1, deploymentKeyLines: 1, addressReported: "yes", addressIsWorkers: "yes", address: ORIGIN } };
    const record = buildRunRecord(observed);
    const text = buildRecordMarkdown(observed);
    for (const value of [ORIGIN, observed.setupCode]) {
      assert.ok(!JSON.stringify(record).includes(value));
      assert.ok(!text.includes(value));
    }
    for (const word of ["Date:", "Commit:", "Rows exported:", "Seed time:", "Export time:", "Result: PASS"]) assert.ok(text.includes(word), word);
  });
});

describe("the spawn factories (fake spawn: nothing is started)", () => {
  test("the deploy command builds with the seed variable set to 1, outputs piped, the key removed and the account set", async () => {
    const calls = [];
    const child = fakeChild();
    const deploy = createDeployCommand({ root: "/root", env: { PATH: "x", SITE_SURVEY_DEPLOYMENT_KEY: "k" }, spawnImpl: (command, options) => { calls.push({ command, options }); return child; }, now: () => 1, platform: "win32" });
    assert.throws(() => deploy("site-studio-test-other", { accountId: ACCOUNT_ID }));
    const pending = deploy(WORKER, { accountId: ACCOUNT_ID });
    assert.equal(calls[0].command, `npm run deploy:cloudflare -- --name ${WORKER}`);
    assert.equal(calls[0].options.env[SEED_VARIABLE], "1");
    assert.equal(calls[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
    assert.equal(calls[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
    assert.deepEqual(calls[0].options.stdio, ["ignore", "pipe", "pipe"]);
    child.emit("close", 0);
    assert.equal((await pending).code, 0);
  });

  test("the rebuild is npm run build with the seed variable removed, whatever the parent's environment holds", async () => {
    const calls = [];
    const child = fakeChild();
    const rebuild = createRebuildCommand({ root: "/root", env: { PATH: "x", [SEED_VARIABLE]: "1", site_studio_activity_seed: "1" }, spawnImpl: (command, options) => { calls.push({ command, options }); return child; }, platform: "win32" });
    const pending = rebuild();
    assert.equal(calls[0].command, "npm run build");
    assert.equal(calls[0].options.cwd, "/root");
    for (const name of Object.keys(calls[0].options.env)) assert.notEqual(name.toUpperCase(), SEED_VARIABLE, name);
    assert.equal(calls[0].options.env.PATH, "x");
    child.emit("close", 0);
    assert.equal((await pending).code, 0);
  });

  test("after a rebuild that passed, the Worker's bundle is read for the seed route's path", async () => {
    for (const [bundle, expected] of [["export default {}", false], ['const p = "/api/v1/acceptance/activity-seed";', true]]) {
      const child = fakeChild();
      const read = [];
      const rebuild = createRebuildCommand({ root: "/root", env: { PATH: "x" }, spawnImpl: () => child, platform: "win32", readText: async (file) => { read.push(file); return bundle; } });
      const pending = rebuild();
      child.emit("close", 0);
      assert.deepEqual(await pending, { code: 0, timedOut: false, seedInDist: expected });
      assert.deepEqual(read, [path.join("/root", "dist", "worker", "index.js")]);
    }
    const failed = fakeChild();
    let reads = 0;
    const rebuild = createRebuildCommand({ root: "/root", env: {}, spawnImpl: () => failed, platform: "win32", readText: async () => { reads += 1; return ""; } });
    const pending = rebuild();
    failed.emit("close", 1);
    assert.deepEqual(await pending, { code: 1, timedOut: false });
    assert.equal(reads, 0);
  });
});

describe("the page driver (a fake Playwright: no browser is started)", () => {
  function fakePlaywright({ newContextThrows = false, clickThrows = false, downloadNever = false, pathNever = false, csv = null } = {}) {
    const seen = { launch: null, closed: 0, deleted: 0, filled: [] };
    const locator = (what) => ({
      fill: async (value) => seen.filled.push([what, value]),
      click: async () => {
        if (clickThrows) throw new Error("click failed");
      },
      waitFor: async () => {},
    });
    const page = {
      setDefaultTimeout: () => {},
      goto: async () => {},
      getByLabel: (label) => locator(label),
      getByRole: (_role, { name }) => locator(name),
      getByTestId: (id) => locator(id),
      waitForEvent: (_event, { timeout }) => {
        if (clickThrows || downloadNever) return new Promise((_, reject) => setImmediate(() => reject(Object.assign(new Error("Timeout"), { name: "TimeoutError", timeout }))));
        return Promise.resolve({
          path: () => (pathNever ? new Promise(() => {}) : Promise.resolve("/downloads/file")),
          delete: async () => {
            seen.deleted += 1;
          },
        });
      },
    };
    const instance = {
      newContext: async (options) => {
        assert.deepEqual(options, { acceptDownloads: true });
        if (newContextThrows) throw new Error("no context");
        return { newPage: async () => page };
      },
      close: async () => {
        seen.closed += 1;
      },
    };
    const loadPlaywright = async () => ({
      chromium: {
        launch: async (options) => {
          seen.launch = options;
          return instance;
        },
      },
    });
    const readText = async (file) => {
      assert.equal(file, "/downloads/file");
      return csv ?? `\u{FEFF}${EXPORT_HEADER.join(",")}\r\na,b\r\nc,d\r\n`;
    };
    return { seen, loadPlaywright, readText };
  }
  const immediate = () => new Promise((resolve) => setImmediate(resolve));

  test("launches Chromium with Playwright's own signal handling off, so an interrupt reaches the run's clean-up", async () => {
    const fake = fakePlaywright();
    const driver = await createPlaywrightBrowser({ loadPlaywright: fake.loadPlaywright, readText: fake.readText, wait: immediate })();
    assert.deepEqual(fake.seen.launch, { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
    assert.deepEqual(await driver.signIn({ origin: ORIGIN, email: ADMIN.email, password: "made-up" }), { signedIn: true });
    assert.deepEqual(await driver.openActivity({ origin: ORIGIN }), { opened: true });
    assert.deepEqual(await driver.exportCsv({ timeoutMs: EXPORT_LIMIT_MS }), { downloaded: true, timedOut: false, header: true, rows: 2 });
    assert.equal(fake.seen.deleted, 1, "the downloaded file is deleted");
    await driver.close();
    await driver.close();
    assert.equal(fake.seen.closed, 1);
  });

  test("closes the browser when its context cannot be made", async () => {
    const fake = fakePlaywright({ newContextThrows: true });
    await assert.rejects(() => createPlaywrightBrowser({ loadPlaywright: fake.loadPlaywright, wait: immediate })());
    assert.equal(fake.seen.closed, 1);
  });

  test("an interrupt closes the browser", async () => {
    const fake = fakePlaywright();
    const controller = new AbortController();
    await createPlaywrightBrowser({ signal: controller.signal, loadPlaywright: fake.loadPlaywright, wait: immediate })();
    controller.abort();
    await immediate();
    assert.equal(fake.seen.closed, 1);
  });

  test("a click that fails, or no download, answers not downloaded and leaves no rejection unhandled", async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      for (const options of [{ clickThrows: true }, { downloadNever: true }]) {
        const fake = fakePlaywright(options);
        const driver = await createPlaywrightBrowser({ loadPlaywright: fake.loadPlaywright, wait: immediate })();
        const answer = await driver.exportCsv({ timeoutMs: 1000 });
        assert.equal(answer.downloaded, false);
        await immediate();
        await immediate();
      }
      assert.deepEqual(unhandled, []);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  test("a download whose file is never saved meets what is left of the limit, and is deleted", async () => {
    const fake = fakePlaywright({ pathNever: true });
    const driver = await createPlaywrightBrowser({ loadPlaywright: fake.loadPlaywright, wait: immediate })();
    assert.deepEqual(await driver.exportCsv({ timeoutMs: EXPORT_LIMIT_MS }), { downloaded: false, timedOut: true, header: null, rows: null });
    assert.equal(fake.seen.deleted, 1);
  });
});

describe("reading the downloaded file", () => {
  test("counts records with RFC 4180 quoting: a quoted comma, quote and CRLF stay in one record; the byte-order mark is skipped", () => {
    const header = EXPORT_HEADER.join(",");
    const text = `\u{FEFF}${header}\r\n"a,b","say ""hi""","line one\r\nline two"\r\nplain,row\r\n`;
    assert.deepEqual(countCsvRecords(text), { header: true, rows: 2 });
    assert.deepEqual(countCsvRecords(`\u{FEFF}${header}\r\n`), { header: true, rows: 0 });
    assert.deepEqual(countCsvRecords("Time,Who\r\nx,y\r\n"), { header: false, rows: 1 });
    assert.deepEqual(countCsvRecords(""), { header: false, rows: 0 });
  });

  test("expects the export's own header", () => {
    assert.deepEqual(EXPORT_HEADER, ACTIVITY_CSV_HEADER);
  });
});

describe("the record writer", () => {
  test("writes activity-export-‹date›.md in the folder given, never overwriting an earlier one", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "activity-export-record-"));
    try {
      const write = createRecordWriter({ dir });
      const first = await write("2026-12-10", "one");
      const second = await write("2026-12-10", "two");
      assert.equal(path.basename(first), "activity-export-2026-12-10.md");
      assert.equal(path.basename(second), "activity-export-2026-12-10-2.md");
      assert.equal(await readFile(first, "utf8"), "one");
      assert.deepEqual((await readdir(dir)).sort(), ["activity-export-2026-12-10-2.md", "activity-export-2026-12-10.md"]);
      await assert.rejects(() => write("../x", "three"));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

/** An observed run that passes everywhere, for the record's own tests. */
function observedPassing() {
  return {
    startedAt: "2026-12-10T09:00:00.000Z",
    finishedAt: "2026-12-10T09:20:00.000Z",
    worker: WORKER,
    wranglerVersion: "4.164.0",
    source: { commit: "0123456789abcdef0123456789abcdef01234567", localChanges: "no" },
    account: { whoamiExit: 0, readable: "yes", accounts: 1, namedAccountPresent: "yes", name: "PhySec Site Studio" },
    safety: { notFound: "yes", exitCode: 1 },
    deploy: { exitCode: 0, timedOut: "no", setupCodeLines: 1, deploymentKeyLines: 1, addressReported: "yes", addressIsWorkers: "yes" },
    setup: { status: 200, refusal: null, retries: 0 },
    seed: { calls: 100, entries: 100_000, seconds: 120, failedCall: null, pass: true },
    export: { downloaded: "yes", timedOut: "no", header: "yes", rows: 100_003, logSize: 100_003, sizeBeforeSeed: 2, seconds: 360, pass: true },
    cleanup: { deleteExit: 0, confirmedGone: "yes", leftDeployed: null, pass: true },
    rebuild: { exitCode: 0, timedOut: "no", seedInDist: "no", pass: true },
    stopped: null,
    error: null,
  };
}

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = new PassThrough();
  child.pid = 4242;
  child.kill = () => true;
  child.unref = () => {};
  return child;
}
