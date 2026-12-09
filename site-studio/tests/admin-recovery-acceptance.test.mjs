// Story 1.13, spec 5: the deployed administrator recovery runner (D-14, criterion 14), tried
// against stand-ins only. Nothing here starts Wrangler, npm or a request to any address: every
// outside effect is a fake, and the spawn factories get a fake `spawnImpl`.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";
import {
  ADMIN,
  CONFIRM_FLAG,
  KILL_GRACE_MS,
  RUNS,
  SECOND_USE_FOLLOW_UPS,
  SECOND_USE_REFUSALS,
  USE_WINDOW_MS,
  createDeployCommand,
  createRecordWriter,
  createRecoverCommand,
  createSourceRevision,
  createWranglerRunner,
  isThrowawayWorkerName,
  parseRunnerArgs,
  readRecoverLines,
  runAdminRecoveryAcceptance,
  runFromCommandLine,
  secretShaped,
} from "../deploy/acceptance/admin-recovery.mjs";
import { buildRecordMarkdown, exitCodeFor } from "../deploy/acceptance/admin-recovery-record.mjs";

const WORKER = "site-studio-test-113a";
const ORIGIN = `https://${WORKER}.acceptance-sub.workers.dev`;
const ACCOUNT_ID = "0123456789abcdef0123456789abcdef";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Made-up values in the shapes the real ones have: a 43-character deployment key, a 24-symbol
// set-up code, 24-symbol recovery codes and 43-character passwords. None is real.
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
const group = (code) => code.match(/.{4}/g).join("-");

/**
 * A fake world: a clock, Wrangler, the deploy and recovery commands, and an installation that
 * answers set-up, recovery uses and sign-in. Options shape the replies.
 */
function createWorld(options = {}) {
  const {
    // Milliseconds the recovery command runs before it exits.
    commandMs = 8_000,
    // Milliseconds after the command's exit before a use succeeds, per run.
    acceptAfterMs = [3_500, 12_000, 1_000],
    // The reply each use gets before it succeeds.
    windowReply = "admin_recovery_not_issued",
    // Extra replies to give, in order, to run 1's first uses before the usual ones: `{ drop: true }`
    // (no answer, the use not made), `{ lost: true }` (the use made and its reply lost), or
    // `{ status, code }` (a reply with that status and refusal code, or none).
    windowExtras = [],
    // The reply to a second use of a used code: "admin_recovery_not_issued" as built (D-4). A
    // refusal code, 200, `{ drop: true }` (no answer), a list (the k-th second use of a run gets the
    // k-th entry, the last one repeated), or a function `(run, k) => reply`.
    secondUseReply = "admin_recovery_not_issued",
    accounts = [{ name: "PhySec Site Studio", id: ACCOUNT_ID }],
    workerExists = false,
    deployCode = 0,
    setupStatus = 200,
    deleteCode = 0,
    goneAfterDelete = true,
    recoverThrowsOnRun = null,
    recoverCode = 0,
    requestMs = 150,
  } = options;
  let clock = Date.UTC(2026, 11, 10, 9, 0, 0);
  const now = () => clock;
  const sleep = async (ms) => {
    clock += Math.max(0, ms);
  };
  const deploymentKey = base64url43();
  const setupCode = symbols(24);
  const printed = [];
  const written = [];
  const wranglerCalls = [];
  const useTimes = [];
  const state = { deployed: false, deleted: false, password: null, codes: [], current: null, used: false, exitAt: null, run: 0, extrasGiven: 0, passwords: [], successes: [], secondUses: 0, secondUsesThisRun: 0, secondUseTimes: [], signIns: [] };
  const wrangler = async (args, { accountId } = {}) => {
    wranglerCalls.push({ args, accountId });
    if (args[0] === "--version") return { code: 0, timedOut: false, stdout: " ⛅️ wrangler 4.165.0\n", stderr: "" };
    if (args[0] === "whoami") return { code: 0, timedOut: false, stdout: JSON.stringify({ loggedIn: true, accounts }), stderr: "" };
    if (args[0] === "secret" && args[1] === "list") {
      const exists = workerExists || (state.deployed && !(state.deleted && goneAfterDelete));
      if (exists) return { code: 0, timedOut: false, stdout: JSON.stringify([{ name: "DEPLOYMENT_KEY", type: "secret_text" }]), stderr: "" };
      return { code: 1, timedOut: false, stdout: "", stderr: `✘ [ERROR] Worker "${args[3]}" not found.\n` };
    }
    if (args[0] === "delete") {
      state.deleted = deleteCode === 0;
      return { code: deleteCode, timedOut: false, stdout: "", stderr: "" };
    }
    return { code: 1, timedOut: false, stdout: "", stderr: "unknown" };
  };
  const deployCommand = async (worker, { accountId } = {}) => {
    assert.equal(worker, WORKER);
    assert.equal(accountId, ACCOUNT_ID);
    clock += 90_000;
    state.deployed = true;
    const at = clock;
    return {
      code: deployCode,
      timedOut: false,
      lines: [
        { stream: "out", text: "Deploying.", at },
        { stream: "out", text: `  Deployment key: ${deploymentKey}`, at },
        { stream: "out", text: `Deployed to ${ORIGIN}. Set-up is open.`, at },
        { stream: "out", text: `  Set-up code: ${setupCode}`, at },
      ],
    };
  };
  const recoverCommand = async (worker, { email, url, accountId } = {}) => {
    assert.equal(worker, WORKER);
    assert.equal(email, ADMIN.email);
    assert.equal(url, ORIGIN);
    assert.equal(accountId, ACCOUNT_ID);
    state.run += 1;
    state.secondUsesThisRun = 0;
    if (recoverThrowsOnRun === state.run) throw new Error(`a failure holding ${setupCode}`);
    const startedAt = clock;
    clock += commandMs;
    const exitedAt = clock;
    clock += 5; // the pipes close just after the exit
    const code = symbols(24);
    state.codes.push(code);
    if (recoverCode === 0) {
      state.current = code;
      state.used = false;
      state.exitAt = exitedAt;
    }
    const lines = [
      { stream: "out", text: "Run one recovery at a time for a Worker.", at: startedAt },
      { stream: "out", text: `Making an administrator recovery code for ${email} on the Worker ${worker}.`, at: startedAt },
    ];
    if (recoverCode === 0) {
      lines.push(
        { stream: "out", text: "", at: exitedAt },
        { stream: "out", text: `Administrator recovery code for ${email}: ${group(code)}`, at: exitedAt },
        { stream: "out", text: "", at: exitedAt },
        { stream: "out", text: "It works once, until 2026-12-10 10:00 (2026-12-10 10:00 UTC).", at: exitedAt },
      );
    }
    return { code: recoverCode, timedOut: false, lines, startedAt, exitedAt };
  };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const refusal = (status, code) => reply(status, { error: { code } });
  const fetchImpl = async (url, init = {}) => {
    clock += requestMs;
    const { pathname, origin } = new URL(url);
    assert.equal(origin, ORIGIN);
    const body = init.body ? JSON.parse(init.body) : {};
    if (init.method === "POST") {
      assert.equal(init.headers.origin, ORIGIN);
      assert.equal(init.headers["x-site-survey-design"], "1");
    }
    if (pathname === "/api/v1/setup") {
      assert.equal(body.code, setupCode);
      if (setupStatus !== 200) return refusal(setupStatus, "setup_code_wrong");
      state.password = body.password;
      return reply(200, { name: ADMIN.name });
    }
    if (pathname === "/api/v1/admin-recovery/use") {
      useTimes.push({ at: clock, run: state.run });
      state.passwords.push(body.password);
      const normalised = String(body.code).replace(/-/g, "");
      if (state.used && normalised === state.current) {
        const k = state.secondUsesThisRun;
        state.secondUses += 1;
        state.secondUsesThisRun += 1;
        state.secondUseTimes.push({ at: clock, run: state.run });
        const given = typeof secondUseReply === "function" ? secondUseReply(state.run, k) : Array.isArray(secondUseReply) ? secondUseReply[Math.min(k, secondUseReply.length - 1)] : secondUseReply;
        if (given?.drop) throw new Error("no answer");
        if (given === 200) {
          state.password = body.password;
          return reply(200, {});
        }
        return refusal(409, given);
      }
      if (normalised !== state.current) return refusal(400, "admin_recovery_code_wrong");
      if (state.run === 1 && state.extrasGiven < windowExtras.length) {
        const extra = windowExtras[state.extrasGiven];
        state.extrasGiven += 1;
        if (extra.drop) throw new Error("no answer");
        if (extra.lost) {
          state.used = true;
          state.password = body.password;
          throw new Error("reply lost");
        }
        return extra.code ? refusal(extra.status, extra.code) : new Response("{}", { status: extra.status });
      }
      const acceptAt = state.exitAt + acceptAfterMs[state.run - 1];
      if (clock < acceptAt) return refusal(409, windowReply);
      state.used = true;
      state.password = body.password;
      state.successes.push({ run: state.run, sinceExit: clock - state.exitAt });
      return reply(200, {});
    }
    if (pathname === "/api/v1/session/sign-in") {
      state.signIns.push(body);
      if (body.email !== ADMIN.email || body.password !== state.password) return refusal(401, "signin_failed");
      return new Response(JSON.stringify({ name: ADMIN.name }), { status: 200, headers: { "content-type": "application/json", "set-cookie": `__Host-session=${base64url43()}; Path=/; Secure; HttpOnly` } });
    }
    return refusal(404, "not_found");
  };
  const writeRecord = async (date, text) => {
    written.push({ date, text });
    return `deploy/acceptance/runs/admin-recovery-${date}.md`;
  };
  const effects = {
    wrangler,
    deployCommand,
    recoverCommand,
    fetch: fetchImpl,
    now,
    clock: now,
    sleep,
    cleanupSleep: sleep,
    print: (line) => printed.push(line),
    writeRecord,
    generatePassword: () => base64url43(),
  };
  return { effects, state, printed, written, wranglerCalls, useTimes, deploymentKey, setupCode, now };
}

/** Every value the world made that must never be printed or recorded. */
function secretsOf(world) {
  return [world.deploymentKey, world.setupCode, ...world.state.codes, ...world.state.codes.map(group), ...world.state.passwords, world.state.password].filter(Boolean);
}

function assertNothingSecret(world, record) {
  const texts = [...world.printed, ...world.written.map((entry) => entry.text), JSON.stringify(record)];
  for (const text of texts) {
    assert.equal(secretShaped(text), false, "a 24-symbol or 43-character value reached the output or the record");
    for (const value of secretsOf(world)) assert.ok(!text.includes(value), "a known secret reached the output or the record");
  }
}

describe("the command line", () => {
  test("refuses to start without the Worker name and the confirmation flag, and starts nothing", async () => {
    const cases = [
      [],
      ["--name", WORKER],
      [CONFIRM_FLAG],
      ["--name", WORKER, "--confirm"],
      ["--name", "site-studio", CONFIRM_FLAG],
      ["--name", "site-studio-experiments", CONFIRM_FLAG],
      ["--name", "physec-production", CONFIRM_FLAG],
      ["--name", "site-studio-test-", CONFIRM_FLAG],
      ["--name", "Site-Studio-Test-1", CONFIRM_FLAG],
      ["--name", "site-studio-test-1;rm", CONFIRM_FLAG],
      ["--name", `site-studio-test-${"a".repeat(30)}`, CONFIRM_FLAG],
      ["--name", WORKER, "--name", WORKER, CONFIRM_FLAG],
      ["--name", WORKER, CONFIRM_FLAG, "--url", ORIGIN],
      ["--name", WORKER, `${CONFIRM_FLAG}=yes`],
    ];
    for (const argv of cases) {
      const printed = [];
      let created = 0;
      const code = await runFromCommandLine({ argv, print: (line) => printed.push(line), createEffects: () => { created += 1; return {}; } });
      assert.equal(code, 2, `refused: ${JSON.stringify(argv)}`);
      assert.equal(created, 0, `nothing started: ${JSON.stringify(argv)}`);
      assert.ok(printed.some((line) => line.includes(CONFIRM_FLAG)), "the usage line names the flag");
    }
  });

  test("accepts the name and the flag in either order and form", () => {
    assert.deepEqual(parseRunnerArgs(["--name", WORKER, CONFIRM_FLAG]), { worker: WORKER });
    assert.deepEqual(parseRunnerArgs([CONFIRM_FLAG, `--name=${WORKER}`]), { worker: WORKER });
  });

  test("a throwaway test Worker name is site-studio-test- and short lower-case words", () => {
    for (const name of ["site-studio-test-113a", "site-studio-test-1", "site-studio-test-113-run-2"]) assert.ok(isThrowawayWorkerName(name), name);
    for (const name of ["site-studio", "site-studio-test", "site-studio-test--1", "site-studio-test-1-", "site-studio-experiments", "x-site-studio-test-1", " site-studio-test-1", 42, undefined]) {
      assert.equal(isThrowawayWorkerName(name), false, String(name));
    }
  });

  test("with both, the run starts with the named Worker", async () => {
    const world = createWorld();
    let given = null;
    const code = await runFromCommandLine({
      argv: ["--name", WORKER, CONFIRM_FLAG],
      print: () => {},
      createEffects: ({ worker }) => {
        given = worker;
        return world.effects;
      },
    });
    assert.equal(given, WORKER);
    assert.equal(code, 0);
  });
});

describe("reading the recovery command's output", () => {
  test("takes the one printed code into memory and counts its lines", () => {
    const code = symbols(24);
    const lines = [
      { stream: "out", text: "Run one recovery at a time for a Worker.", at: 1 },
      { stream: "out", text: `Administrator recovery code for ${ADMIN.email}: ${group(code)}`, at: 2 },
    ];
    assert.deepEqual(readRecoverLines(lines, ADMIN.email), { code: group(code), codeLines: 1 });
    assert.deepEqual(readRecoverLines([...lines, lines[1]], ADMIN.email).codeLines, 2);
    assert.deepEqual(readRecoverLines([lines[0]], ADMIN.email), { code: null, codeLines: 0 });
    // Another email, the error stream or a malformed code is not the line.
    assert.equal(readRecoverLines([{ ...lines[1], stream: "err" }], ADMIN.email).code, null);
    assert.equal(readRecoverLines([{ ...lines[1], text: lines[1].text.replace(ADMIN.email, "other@example.test") }], ADMIN.email).code, null);
    assert.equal(readRecoverLines([{ ...lines[1], text: `Administrator recovery code for ${ADMIN.email}: ${group(code).slice(0, 20)}` }], ADMIN.email).code, null);
  });

  test("the secret-shape check finds a 24-symbol code (bare or grouped) and a 43-character value", () => {
    assert.equal(secretShaped(`x ${symbols(24)} y`), true);
    assert.equal(secretShaped(`x ${group(symbols(24))} y`), true);
    assert.equal(secretShaped(`x ${base64url43()} y`), true);
    assert.equal(secretShaped("admin_recovery_not_issued x3, ok {} after 4.2 s; site-studio-test-113a; 2026-12-10T09:00:00.000Z; 4.165.0"), false);
    assert.equal(secretShaped(ACCOUNT_ID), false);
  });
});

describe("the whole run against stand-ins", () => {
  test("three runs pass, each within 60 s of the command's exit, with the window replies noted", async () => {
    const world = createWorld();
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.exitCode, 0);
    assert.equal(record.stopped, null);
    assert.equal(record.worker, WORKER);
    assert.equal(record.wranglerVersion, "4.165.0");
    assert.equal(record.runs.length, RUNS);
    const expected = [3.5, 12, 1];
    record.runs.forEach((run, index) => {
      assert.equal(run.pass, true, `run ${index + 1}`);
      assert.equal(run.succeeded, "yes");
      // Seconds from the command's exit to the success reply: a use goes out once a second, so
      // the success lands within a second (and one request) of the moment the code is taken up.
      assert.ok(run.seconds >= expected[index] && run.seconds <= expected[index] + 1.5, `run ${index + 1}: ${run.seconds}`);
      assert.equal(run.command.exitCode, 0);
      assert.equal(run.command.codeLines, 1);
      assert.deepEqual(run.unexpectedReplies, []);
      assert.equal(run.secondUse.reply, "admin_recovery_not_issued");
      assert.equal(run.secondUse.pass, true);
    });
    assert.deepEqual(record.runs[0].replies.at(-1), { reply: "ok", count: 1 });
    assert.equal(record.runs[0].replies[0].reply, "admin_recovery_not_issued");
    assert.ok(record.runs[0].replies[0].count >= 3);
    assert.deepEqual(record.runs[2].replies[0].reply, "admin_recovery_not_issued");
    assert.equal(record.signIn.pass, true);
    assert.equal(record.signIn.secondStep, "no");
    assert.equal(record.cleanup.pass, true);
    assert.equal(record.cleanup.deleteExit, 0);
    assert.equal(record.cleanup.confirmedGone, "yes");
    // The sign-in used the newest password: the one that succeeded in run 3.
    assert.equal(world.state.signIns.length, 1);
    assert.equal(world.state.signIns[0].password, world.state.password);
    assert.equal(world.written.length, 1);
    assert.match(world.written[0].text, /Result: PASS/);
    assertNothingSecret(world, record);
  });

  test("the 60-second timer starts only when the recovery command has exited", async () => {
    // The command runs 30 s; the use succeeds 45 s after its exit, 75 s after its start.
    const world = createWorld({ commandMs: 30_000, acceptAfterMs: [45_000, 45_000, 45_000] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    for (const run of record.runs) {
      assert.equal(run.pass, true);
      assert.ok(run.seconds >= 45 && run.seconds <= 46.5, String(run.seconds));
    }
    assert.equal(record.exitCode, 0);
  });

  test("a success that arrives just past 60 s fails, though its seconds round to 60.0", async () => {
    // Requests of 1000.5 ms: the 60th use starts 59.03 s after the exit and its success reply
    // arrives 60.03 s after it, which rounds to 60.0.
    const world = createWorld({ acceptAfterMs: [59_950, 1_000, 1_000], requestMs: 1_000.5 });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const first = record.runs[0];
    assert.equal(first.succeeded, "yes");
    assert.equal(first.seconds, 60);
    assert.ok(world.state.successes[0].sinceExit > 60_000, String(world.state.successes[0].sinceExit));
    assert.equal(first.pass, false);
    assert.equal(record.exitCode, 1);
  });

  test("a use not accepted within 60 s of the exit fails the run; uses go out once a second and stop at 60 s", async () => {
    const world = createWorld({ acceptAfterMs: [61_000, 2_000, 2_000] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const first = record.runs[0];
    assert.equal(first.pass, false);
    assert.equal(first.succeeded, "no");
    assert.equal(first.seconds, null);
    const run1 = world.useTimes.filter((entry) => entry.run === 1);
    // One use a second for 60 s: about 60 in the window, then the second use.
    assert.ok(run1.length >= 59 && run1.length <= 62, String(run1.length));
    for (let index = 1; index < run1.length - 1; index += 1) {
      const gap = run1[index].at - run1[index - 1].at;
      assert.ok(gap >= 1_000 && gap < 1_200, `gap ${gap}`);
    }
    // The run's second use is not tried when the first never succeeded.
    assert.equal(first.secondUse.reply, null);
    assert.equal(first.secondUse.pass, false);
    assert.equal(record.runs[1].pass, true);
    assert.equal(record.exitCode, 1);
    assert.match(world.written[0].text, /Result: FAIL/);
    // The record shows the untried second use as such, and counts only the tried ones.
    assert.match(world.written[0].text, /\| FAIL \| not tried \| – \| FAIL \|/);
    assert.match(world.written[0].text, /Second uses settled: 2 of 2 tried/);
    assertNothingSecret(world, record);
  });

  test("each window reply the matrix names is noted, not a failure", async () => {
    for (const windowReply of ["admin_recovery_replaced", "admin_recovery_not_issued", "admin_recovery_code_wrong", "admin_recovery_wait"]) {
      const world = createWorld({ windowReply });
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      assert.equal(record.exitCode, 0, windowReply);
      assert.equal(record.runs[1].replies[0].reply, windowReply);
      assert.deepEqual(record.runs[1].unexpectedReplies, []);
    }
  });

  test("no answer and signin_busy before a success are noted as transient, not failures", async () => {
    const world = createWorld({ windowExtras: [{ drop: true }, { status: 503, code: "signin_busy" }, { drop: true }] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const first = record.runs[0];
    assert.equal(first.succeeded, "yes");
    assert.equal(first.pass, true);
    assert.deepEqual(first.unexpectedReplies, []);
    assert.deepEqual(first.transientReplies, [{ reply: "no answer", count: 2 }, { reply: "signin_busy", count: 1 }]);
    assert.deepEqual(first.replies.slice(0, 3).map((entry) => entry.reply), ["no answer", "signin_busy", "no answer"]);
    assert.equal(record.exitCode, 0);
    assert.match(world.written[0].text, /\| no answer ×2, signin_busy \| none \| pass \|/);
    assertNothingSecret(world, record);
  });

  test("a 5xx before a success is unexpected and fails the run, though the use goes on", async () => {
    const world = createWorld({ windowExtras: [{ status: 502, code: null }] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const first = record.runs[0];
    assert.equal(first.succeeded, "yes");
    assert.equal(first.pass, false);
    assert.deepEqual(first.unexpectedReplies, ["status 502"]);
    assert.deepEqual(first.transientReplies, []);
    assert.equal(first.replies[0].reply, "status 502");
    assert.equal(record.exitCode, 1);
    assertNothingSecret(world, record);
  });

  test("any other refusal in the window, such as admin_recovery_expired, still fails the run", async () => {
    const world = createWorld({ windowExtras: [{ status: 409, code: "admin_recovery_expired" }] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.runs[0].pass, false);
    assert.deepEqual(record.runs[0].unexpectedReplies, ["admin_recovery_expired"]);
    assert.equal(record.exitCode, 1);
  });

  test("a use whose reply was lost, then only 'not issued' until 60 s: no success, the run fails by time", async () => {
    const world = createWorld({ windowExtras: [{ lost: true }] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const first = record.runs[0];
    assert.equal(first.succeeded, "no");
    assert.equal(first.pass, false);
    assert.equal(first.seconds, null);
    assert.deepEqual(first.transientReplies, [{ reply: "no answer", count: 1 }]);
    assert.deepEqual(first.unexpectedReplies, []);
    assert.equal(first.replies[0].reply, "no answer");
    assert.equal(first.replies[1].reply, "admin_recovery_not_issued");
    assert.ok(first.replies[1].count >= 58, String(first.replies[1].count));
    assert.equal(first.secondUse.reply, null);
    assert.equal(record.exitCode, 1);
    assertNothingSecret(world, record);
  });

  test("the second use treats no reply as transient: no answer fails it", async () => {
    const world = createWorld();
    const fetchImpl = world.effects.fetch;
    world.effects.fetch = async (url, init) => {
      if (world.state.used && new URL(url).pathname === "/api/v1/admin-recovery/use") throw new Error("no answer");
      return fetchImpl(url, init);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    for (const run of record.runs) {
      assert.equal(run.pass, true);
      assert.equal(run.secondUse.reply, "no answer");
      assert.equal(run.secondUse.pass, false);
    }
    assert.equal(record.exitCode, 1);
  });

  test("the second use of the same code: used or not issued is refused as expected; a success or anything else fails", async () => {
    for (const [secondUseReply, pass] of [["admin_recovery_used", true], ["admin_recovery_not_issued", true], [200, false], ["admin_recovery_code_wrong", false], ["admin_recovery_expired", false]]) {
      const world = createWorld({ secondUseReply });
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      for (const run of record.runs) {
        assert.equal(run.secondUse.reply, secondUseReply === 200 ? "ok" : secondUseReply, String(secondUseReply));
        assert.equal(run.secondUse.pass, pass, String(secondUseReply));
      }
      assert.equal(world.state.secondUses, RUNS);
      assert.equal(record.exitCode, pass ? 0 : 1, String(secondUseReply));
      // After a second use that succeeded, the newest password is that one, and it signs in.
      if (secondUseReply === 200) assert.equal(record.signIn.pass, true);
      assertNothingSecret(world, record);
    }
  });

  test("the second use's refusals: used, not issued, and replaced from a copy holding an older code", () => {
    assert.deepEqual([...SECOND_USE_REFUSALS].sort(), ["admin_recovery_not_issued", "admin_recovery_replaced", "admin_recovery_used"]);
    assert.equal(SECOND_USE_FOLLOW_UPS, 10);
  });

  test("the first deployed run's case: run 3's repeat use met a copy holding the older code, then the current one; all pass", async () => {
    // As on 2026-12-09: runs 1 and 2 answer `not_issued`; run 3's first repeat use reaches a copy
    // still holding run 2's code, which the installation refuses as replaced.
    const world = createWorld({ secondUseReply: (run, k) => (run === 3 && k === 0 ? "admin_recovery_replaced" : "admin_recovery_not_issued") });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.exitCode, 0);
    assert.deepEqual(record.runs.map((run) => run.secondUse.replies), [
      [{ reply: "admin_recovery_not_issued", count: 1 }],
      [{ reply: "admin_recovery_not_issued", count: 1 }],
      [{ reply: "admin_recovery_replaced", count: 1 }, { reply: "admin_recovery_not_issued", count: 1 }],
    ]);
    for (const run of record.runs) {
      assert.equal(run.secondUse.pass, true);
      assert.equal(run.secondUse.settled, "yes");
      assert.equal(run.secondUse.reply, "admin_recovery_not_issued");
    }
    assert.equal(world.state.secondUses, RUNS + 1);
    assert.match(world.written[0].text, /\| admin_recovery_replaced, admin_recovery_not_issued \| yes \| pass \|/);
    assertNothingSecret(world, record);
  });

  test("after an older copy's refusal the repeat use goes out once a second until a copy holding the current code refuses it", async () => {
    const world = createWorld({ secondUseReply: ["admin_recovery_replaced", "admin_recovery_replaced", "admin_recovery_used"] });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.exitCode, 0);
    for (const run of record.runs) {
      assert.deepEqual(run.secondUse.replies, [{ reply: "admin_recovery_replaced", count: 2 }, { reply: "admin_recovery_used", count: 1 }]);
      assert.equal(run.secondUse.settled, "yes");
      assert.equal(run.secondUse.pass, true);
    }
    assert.equal(world.state.secondUses, 3 * RUNS);
    for (let number = 1; number <= RUNS; number += 1) {
      const times = world.state.secondUseTimes.filter((entry) => entry.run === number).map((entry) => entry.at);
      assert.equal(times.length, 3);
      for (let index = 1; index < times.length; index += 1) {
        const gap = times[index] - times[index - 1];
        assert.ok(gap >= 1_000 && gap < 1_200, `run ${number} gap ${gap}`);
      }
    }
    assert.match(world.written[0].text, /\| admin_recovery_replaced ×2, admin_recovery_used \| yes \| pass \|/);
    assertNothingSecret(world, record);
  });

  test("only older copies' refusals until the follow-ups run out: refused, not settled, and every reply recorded", async () => {
    const world = createWorld({ secondUseReply: "admin_recovery_replaced" });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    for (const run of record.runs) {
      assert.deepEqual(run.secondUse.replies, [{ reply: "admin_recovery_replaced", count: SECOND_USE_FOLLOW_UPS + 1 }]);
      assert.equal(run.secondUse.reply, "admin_recovery_replaced");
      assert.equal(run.secondUse.settled, "no");
      assert.equal(run.secondUse.pass, true);
    }
    assert.equal(world.state.secondUses, (SECOND_USE_FOLLOW_UPS + 1) * RUNS);
    assert.equal(record.exitCode, 0);
    assert.match(world.written[0].text, new RegExp(`\\| admin_recovery_replaced ×${SECOND_USE_FOLLOW_UPS + 1} \\| no \\| pass \\|`));
    assert.match(world.written[0].text, /still holding an older code/);
    assert.match(world.written[0].text, /Second uses settled: 0 of 3 tried/);
    assert.match(world.written[0].text, new RegExp(`at most ${SECOND_USE_FOLLOW_UPS} more times`));
    assertNothingSecret(world, record);
  });

  test("a reply from a copy holding the current code on the last allowed follow-up settles the second use; one later is never posted", async () => {
    const olderCopies = Array(SECOND_USE_FOLLOW_UPS).fill("admin_recovery_replaced");
    for (const [sequence, settled] of [[[...olderCopies, "admin_recovery_not_issued"], "yes"], [[...olderCopies, "admin_recovery_replaced", "admin_recovery_not_issued"], "no"]]) {
      const world = createWorld({ secondUseReply: sequence });
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      for (const run of record.runs) {
        assert.equal(run.secondUse.settled, settled);
        assert.equal(run.secondUse.pass, true);
        assert.equal(run.secondUse.replies.reduce((total, entry) => total + entry.count, 0), SECOND_USE_FOLLOW_UPS + 1);
        assert.equal(run.secondUse.reply, settled === "yes" ? "admin_recovery_not_issued" : "admin_recovery_replaced");
      }
      assert.equal(world.state.secondUses, (SECOND_USE_FOLLOW_UPS + 1) * RUNS);
      assert.equal(record.exitCode, 0);
    }
  });

  test("after an older copy's refusal, a success, a wrong-code refusal or no answer fails the second use, and the follow-ups stop", async () => {
    for (const [next, label] of [[200, "ok"], ["admin_recovery_code_wrong", "admin_recovery_code_wrong"], [{ drop: true }, "no answer"], ["admin_recovery_expired", "admin_recovery_expired"]]) {
      const world = createWorld({ secondUseReply: ["admin_recovery_replaced", next, "admin_recovery_not_issued"] });
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      for (const run of record.runs) {
        assert.deepEqual(run.secondUse.replies, [{ reply: "admin_recovery_replaced", count: 1 }, { reply: label, count: 1 }], label);
        assert.equal(run.secondUse.reply, label);
        assert.equal(run.secondUse.settled, "no");
        assert.equal(run.secondUse.pass, false, label);
      }
      assert.equal(world.state.secondUses, 2 * RUNS, label);
      assert.equal(record.exitCode, 1, label);
      // After a repeat use that succeeded, the newest password is that one, and it signs in.
      if (next === 200) assert.equal(record.signIn.pass, true);
      assertNothingSecret(world, record);
    }
  });

  test("an interrupt during the second use's follow-ups stops the run and the Worker is still deleted", async () => {
    const world = createWorld({ secondUseReply: "admin_recovery_replaced" });
    const controller = new AbortController();
    const sleep = world.effects.sleep;
    world.effects.sleep = async (ms) => {
      if (world.state.secondUses >= 2) controller.abort();
      return sleep(ms);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER, signal: controller.signal });
    assert.equal(record.stopped, "interrupted");
    assert.equal(world.state.secondUses, 2);
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.exitCode, 1);
    assertNothingSecret(world, record);
  });

  test("a recovery command that fails prints no code; the run fails and the others still run", async () => {
    const world = createWorld({ recoverCode: 1 });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    for (const run of record.runs) {
      assert.equal(run.pass, false);
      assert.equal(run.command.exitCode, 1);
      assert.equal(run.command.codeLines, 0);
    }
    assert.equal(world.useTimes.length, 0);
    assert.equal(record.signIn.pass, false);
    assert.equal(record.signIn.notRun, "no use succeeded");
    assert.equal(record.cleanup.pass, true);
    assert.equal(record.exitCode, 1);
  });

  test("the Worker is deleted after an unexpected error, and the record says so; the error is recorded by kind only", async () => {
    const world = createWorld({ recoverThrowsOnRun: 2 });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "unexpected error");
    assert.equal(record.error, "unexpected Error");
    assert.ok(world.wranglerCalls.some((call) => call.args[0] === "delete" && call.args.includes(WORKER)));
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.runs[0].pass, true);
    assert.equal(record.runs.length, 1);
    assert.equal(record.exitCode, 1);
    assert.match(world.written[0].text, /Worker deleted: yes/);
    assertNothingSecret(world, record);
  });

  test("the Worker is deleted after a failed set-up", async () => {
    const world = createWorld({ setupStatus: 400 });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "set-up failed");
    assert.equal(record.runs.length, 0);
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.exitCode, 1);
  });

  test("the Worker is deleted after a failed deploy", async () => {
    const world = createWorld({ deployCode: 1 });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "deploy failed");
    assert.ok(world.wranglerCalls.some((call) => call.args[0] === "delete"));
    assert.equal(record.cleanup.confirmedGone, "yes");
  });

  test("a delete that fails is recorded as not confirmed and fails the run", async () => {
    const world = createWorld({ deleteCode: 1, goneAfterDelete: false });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.cleanup.deleteExit, 1);
    assert.equal(record.cleanup.confirmedGone, "no");
    assert.equal(record.cleanup.pass, false);
    assert.equal(record.exitCode, 1);
    assert.ok(world.printed.some((line) => line.includes(`NOT CONFIRMED`) && line.includes(WORKER)));
    assert.match(world.written[0].text, /Worker deleted: NO/);
  });

  test("the wrong account, or a Worker name in use, stops before anything is deployed or deleted", async () => {
    for (const options of [{ accounts: [{ name: "Another", id: ACCOUNT_ID }] }, { accounts: [{ name: "PhySec Site Studio", id: ACCOUNT_ID }, { name: "Another", id: ACCOUNT_ID.replace("0", "1") }] }, { workerExists: true }]) {
      const world = createWorld(options);
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      assert.equal(world.state.deployed, false);
      assert.ok(!world.wranglerCalls.some((call) => call.args[0] === "delete"));
      assert.equal(record.exitCode, 1);
      assert.ok(record.stopped);
      assert.equal(world.written.length, 1);
    }
  });

  test("a Worker name that is not a throwaway test Worker is refused before any effect", async () => {
    const world = createWorld();
    await assert.rejects(runAdminRecoveryAcceptance(world.effects, { worker: "site-studio" }));
    assert.equal(world.wranglerCalls.length, 0);
  });

  test("a deploy address that is not the Worker's workers.dev address stops the run", async () => {
    const world = createWorld();
    const deploy = world.effects.deployCommand;
    world.effects.deployCommand = async (...args) => {
      const result = await deploy(...args);
      return { ...result, lines: result.lines.map((line) => ({ ...line, text: line.text.replace(ORIGIN, "https://example.com") })) };
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "deploy failed");
    assert.equal(world.useTimes.length, 0);
    assert.equal(record.cleanup.confirmedGone, "yes");
  });

  test("a line or a record that would hold a secret is withheld", async () => {
    const world = createWorld();
    // A Wrangler version reply that holds the deployment key: the version is never recorded as such.
    const wrangler = world.effects.wrangler;
    world.effects.wrangler = async (args, options) => (args[0] === "--version" ? { code: 0, timedOut: false, stdout: `wrangler ${world.deploymentKey}`, stderr: "" } : wrangler(args, options));
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.wranglerVersion, "unknown");
    assertNothingSecret(world, record);
  });

  test("a line or a record that would hold a known secret is withheld: neither printed, written nor handed back", async () => {
    // A password generator that, against all sense, returns the window's reply code: the printed
    // run lines and the record's reply labels would then hold a "secret", so both are withheld.
    const STAND_IN = "zz_stand_in_secret";
    const world = createWorld({ windowReply: STAND_IN });
    world.effects.generatePassword = () => STAND_IN;
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "record withheld: it would have held a secret value");
    assert.equal(record.exitCode, 1);
    assert.deepEqual(record.runs, []);
    assert.ok(world.printed.includes("A line was withheld: it would have held a secret value."));
    assert.ok(world.printed.includes("The record was withheld: it would have held a secret value."));
    for (const line of world.printed) assert.ok(!line.includes(STAND_IN), line);
    assert.ok(!world.written[0].text.includes(STAND_IN));
    assert.ok(!JSON.stringify(record).includes(STAND_IN));
    assert.match(world.written[0].text, /Worker deleted: yes/);
  });

  test("an account check that throws stops the run with a record and deploys nothing", async () => {
    const world = createWorld();
    const wrangler = world.effects.wrangler;
    world.effects.wrangler = async (args, options) => {
      if (args[0] === "whoami") throw new Error("spawn failed");
      return wrangler(args, options);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.match(record.stopped, /account check failed/);
    assert.equal(world.state.deployed, false);
    assert.equal(world.written.length, 1);
  });

  test("set-up is retried while the new code reaches every copy, and the retries are recorded", async () => {
    const world = createWorld();
    const fetchImpl = world.effects.fetch;
    let setupTries = 0;
    world.effects.fetch = async (url, init) => {
      if (new URL(url).pathname === "/api/v1/setup") {
        setupTries += 1;
        if (setupTries === 1) throw new Error("no answer");
        if (setupTries === 2) return new Response("{}", { status: 404 });
        if (setupTries === 3) return new Response(JSON.stringify({ error: { code: "setup_code_not_configured" } }), { status: 409 });
      }
      return fetchImpl(url, init);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.setup.status, 200);
    assert.equal(record.setup.retries, 3);
    assert.equal(record.exitCode, 0);
  });

  test("set-up stops retrying after its limit", async () => {
    const world = createWorld();
    const fetchImpl = world.effects.fetch;
    world.effects.fetch = async (url, init) => (new URL(url).pathname === "/api/v1/setup" ? new Response("{}", { status: 503 }) : fetchImpl(url, init));
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.stopped, "set-up failed");
    assert.equal(record.setup.status, 503);
    assert.ok(record.setup.retries >= 30 && record.setup.retries <= 40, String(record.setup.retries));
    assert.equal(record.cleanup.confirmedGone, "yes");
  });
});

describe("an interrupt", () => {
  test("during a run's window: the run stops and the Worker is still deleted", async () => {
    const world = createWorld({ acceptAfterMs: [30_000, 1_000, 1_000] });
    const controller = new AbortController();
    const sleep = world.effects.sleep;
    world.effects.sleep = async (ms) => {
      if (world.state.run === 1 && world.useTimes.length >= 5) controller.abort();
      return sleep(ms);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER, signal: controller.signal });
    assert.equal(record.stopped, "interrupted");
    assert.ok(world.wranglerCalls.some((call) => call.args[0] === "delete" && call.args.includes(WORKER)));
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.exitCode, 1);
    assertNothingSecret(world, record);
  });

  test("during the final sign-in: the sign-in's success does not make a PASS, the exit code is 1, and the Worker is still deleted", async () => {
    const world = createWorld();
    const controller = new AbortController();
    const fetchImpl = world.effects.fetch;
    world.effects.fetch = async (url, init) => {
      const answer = await fetchImpl(url, init);
      if (new URL(url).pathname === "/api/v1/session/sign-in") controller.abort();
      return answer;
    };
    const printed = [];
    const code = await runFromCommandLine({ argv: ["--name", WORKER, CONFIRM_FLAG], print: (line) => printed.push(line), createEffects: () => ({ ...world.effects, print: (line) => printed.push(line) }), signal: controller.signal });
    assert.equal(code, 1);
    assert.ok(world.state.signIns.length === 1, "the sign-in was made");
    assert.ok(world.wranglerCalls.some((call) => call.args[0] === "delete" && call.args.includes(WORKER)));
    assert.match(world.written[0].text, /Result: FAIL/);
    assert.match(world.written[0].text, /Stopped: interrupted/);
    assert.match(world.written[0].text, /Worker deleted: yes/);
    assert.ok(printed.includes("Result: FAIL."));
    assert.ok(printed.at(-1).includes("exit code 1"));
  });

  test("during the clean-up: the clean-up finishes and the run fails", async () => {
    const world = createWorld();
    const controller = new AbortController();
    const wrangler = world.effects.wrangler;
    world.effects.wrangler = async (args, options) => {
      if (args[0] === "delete") controller.abort();
      return wrangler(args, options);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER, signal: controller.signal });
    assert.equal(record.stopped, "interrupted");
    assert.equal(record.cleanup.confirmedGone, "yes");
    assert.equal(record.exitCode, 1);
  });

  test("after the account check: nothing is deployed or deleted", async () => {
    const world = createWorld();
    const controller = new AbortController();
    const wrangler = world.effects.wrangler;
    world.effects.wrangler = async (args, options) => {
      const result = await wrangler(args, options);
      if (args[0] === "whoami") controller.abort();
      return result;
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER, signal: controller.signal });
    assert.equal(record.stopped, "interrupted: nothing deployed");
    assert.equal(world.state.deployed, false);
    assert.ok(!world.wranglerCalls.some((call) => call.args[0] === "delete"));
  });

  test("during the deploy: its facts are kept and the Worker is deleted", async () => {
    const world = createWorld();
    const controller = new AbortController();
    const deploy = world.effects.deployCommand;
    world.effects.deployCommand = async (...args) => {
      const result = await deploy(...args);
      controller.abort();
      return result;
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER, signal: controller.signal });
    assert.equal(record.stopped, "interrupted");
    assert.equal(record.deploy.exitCode, 0);
    assert.equal(record.cleanup.confirmedGone, "yes");
    assertNothingSecret(world, record);
  });
});

describe("the record", () => {
  test("the markdown holds the date, Wrangler's version, the Worker and each run's seconds and replies, and no secret", async () => {
    const world = createWorld();
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    const text = world.written[0].text;
    assert.equal(world.written[0].date, "2026-12-10");
    assert.match(text, /Date: 2026-12-10/);
    assert.match(text, /Wrangler: 4\.165\.0/);
    assert.match(text, new RegExp(`Worker: ${WORKER}`));
    for (const run of record.runs) assert.ok(text.includes(`| ${run.number} | 0 | ${run.seconds.toFixed(1)} |`), `run ${run.number}`);
    assert.match(text, /admin_recovery_not_issued ×\d+, ok/);
    assert.equal(secretShaped(text), false);
  });

  test("the record names the commit the run was made from and whether the checkout had local changes", async () => {
    const world = createWorld();
    world.effects.sourceRevision = async () => ({ commit: "0123456789abcdef0123456789abcdef01234567", localChanges: "no" });
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.deepEqual(record.source, { commit: "0123456789abcdef0123456789abcdef01234567", localChanges: "no" });
    assert.match(world.written[0].text, /- Source: commit 0123456789abcdef0123456789abcdef01234567, local changes in site-studio\/ \(run records aside\) no/);
    // A value of another shape is never copied into the record.
    const other = createWorld();
    other.effects.sourceRevision = async () => ({ commit: "HEAD; rm -rf", localChanges: "maybe" });
    assert.deepEqual((await runAdminRecoveryAcceptance(other.effects, { worker: WORKER })).source, { commit: "unknown", localChanges: "unknown" });
    // Without the effect (or when it throws) the record says so.
    const none = createWorld();
    await runAdminRecoveryAcceptance(none.effects, { worker: WORKER });
    assert.match(none.written[0].text, /- Source: not recorded/);
  });

  test("a record that cannot be written: the final line and the command's exit code are both 1, though every check passed", async () => {
    const world = createWorld();
    world.effects.writeRecord = async () => {
      throw new Error("disk full");
    };
    const printed = [];
    const code = await runFromCommandLine({ argv: ["--name", WORKER, CONFIRM_FLAG], print: (line) => printed.push(line), createEffects: () => ({ ...world.effects, print: (line) => printed.push(line) }) });
    assert.equal(code, 1);
    assert.ok(printed.includes("The record could not be written."));
    assert.ok(printed.includes("Result: FAIL."));
    assert.ok(printed.at(-1).includes("exit code 1"), printed.at(-1));
  });

  test("the window is measured on the monotonic clock: a wall clock moved back cannot make a 61-second use pass", async () => {
    // Run 1's use is accepted only 61 s after the command's exit; the wall clock is moved back 2 s
    // at each request. On the monotonic clock the window closes at 60 s, so run 1 fails.
    const world = createWorld({ acceptAfterMs: [61_000, 1_000, 1_000] });
    let skew = 0;
    const fetchImpl = world.effects.fetch;
    world.effects.clock = world.now;
    world.effects.now = () => world.now() - skew;
    world.effects.fetch = async (url, init) => {
      skew += 2_000;
      return fetchImpl(url, init);
    };
    const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
    assert.equal(record.runs[0].succeeded, "no");
    assert.equal(record.runs[0].pass, false);
    assert.equal(record.exitCode, 1);
    // Runs 2 and 3 still pass on the same clocks.
    assert.equal(record.runs[1].pass, true);
    assert.equal(record.runs[2].pass, true);
  });

  test("the record keeps only its own fields", () => {
    const text = buildRecordMarkdown({
      startedAt: "2026-12-10T09:00:00.000Z",
      finishedAt: "2026-12-10T09:10:00.000Z",
      worker: WORKER,
      wranglerVersion: "4.165.0",
      runs: [{ number: 1, code: "SECRET", password: "SECRET", command: { exitCode: 0, timedOut: "no", codeLines: 1, code: "SECRET" }, succeeded: "yes", seconds: 3.2, pass: true, replies: [{ reply: "ok", count: 1, code: "SECRET" }], unexpectedReplies: [], secondUse: { reply: "admin_recovery_used", replies: [{ reply: "admin_recovery_replaced", count: 1, code: "SECRET" }, { reply: "admin_recovery_used", count: 1, password: "SECRET" }], settled: "yes", pass: true, password: "SECRET" } }],
      signIn: { status: 200, secondStep: "no", pass: true, password: "SECRET" },
      cleanup: { deleteExit: 0, confirmedGone: "yes", pass: true },
      stopped: null,
      error: null,
      exitCode: 1,
    });
    assert.ok(!text.includes("SECRET"));
    assert.match(text, /\| admin_recovery_replaced, admin_recovery_used \| yes \| pass \|/);
  });

  test("exit code 0 needs three passing runs, three refused second uses, the sign-in and the clean-up", () => {
    const run = (number) => ({ number, pass: true, secondUse: { pass: true } });
    const good = { stopped: null, runs: [run(1), run(2), run(3)], signIn: { pass: true }, cleanup: { pass: true } };
    assert.equal(exitCodeFor(good), 0);
    assert.equal(exitCodeFor({ ...good, runs: good.runs.slice(0, 2) }), 1);
    assert.equal(exitCodeFor({ ...good, runs: [run(1), run(2), { ...run(3), secondUse: { pass: false } }] }), 1);
    assert.equal(exitCodeFor({ ...good, signIn: { pass: false } }), 1);
    assert.equal(exitCodeFor({ ...good, cleanup: { pass: false } }), 1);
    assert.equal(exitCodeFor({ ...good, stopped: "x" }), 1);
    // A withheld printed line sets the error: the run fails though every check passed.
    assert.equal(exitCodeFor({ ...good, error: "a printed line would have held a secret value" }), 1);
  });

  test("the record writer creates the runs folder and never overwrites an earlier record", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "admin-recovery-record-"));
    try {
      const write = createRecordWriter({ dir: path.join(dir, "runs") });
      const first = await write("2026-12-10", "one");
      const second = await write("2026-12-10", "two");
      const third = await write("2026-12-10", "three");
      assert.equal(path.basename(first), "admin-recovery-2026-12-10.md");
      assert.equal(path.basename(second), "admin-recovery-2026-12-10-2.md");
      assert.equal(path.basename(third), "admin-recovery-2026-12-10-3.md");
      assert.equal(await readFile(first, "utf8"), "one");
      assert.equal(await readFile(second, "utf8"), "two");
      assert.equal(await readFile(third, "utf8"), "three");
      assert.equal((await readdir(path.join(dir, "runs"))).length, 3);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("a rerun on the same date", () => {
  test("an earlier record of that date is never overwritten: the rerun's record takes the next free name", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "admin-recovery-rerun-"));
    try {
      const runs = path.join(dir, "runs");
      await mkdir(runs, { recursive: true });
      // The world's clock reads 2026-12-10; an earlier run's record of that date is already there.
      await writeFile(path.join(runs, "admin-recovery-2026-12-10.md"), "earlier run", "utf8");
      const world = createWorld();
      world.effects.writeRecord = createRecordWriter({ dir: runs });
      const record = await runAdminRecoveryAcceptance(world.effects, { worker: WORKER });
      assert.equal(record.exitCode, 0);
      assert.equal(path.basename(record.recordFile), "admin-recovery-2026-12-10-2.md");
      assert.equal(await readFile(path.join(runs, "admin-recovery-2026-12-10.md"), "utf8"), "earlier run");
      const text = await readFile(record.recordFile, "utf8");
      assert.match(text, /Result: PASS/);
      assert.equal(secretShaped(text), false);
      assert.deepEqual((await readdir(runs)).sort(), ["admin-recovery-2026-12-10-2.md", "admin-recovery-2026-12-10.md"]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

/** A child process stand-in: piped outputs, `exit` and `close` emitted by the test. */
function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = new PassThrough();
  child.pid = 4242;
  child.exitCode = null;
  child.signalCode = null;
  child.kill = () => {};
  child.unref = () => {
    child.unrefCalled = true;
  };
  return child;
}

describe("the spawn factories (fake spawn: nothing is started)", () => {
  test("the recovery command is spawned with outputs piped, never inherited, and timed from its exit", async () => {
    let clock = 1_000;
    const calls = [];
    const child = fakeChild();
    const spawnImpl = (command, options) => {
      calls.push({ command, options });
      return child;
    };
    const run = createRecoverCommand({ root: "/root", worker: WORKER, env: { PATH: "x", SITE_SURVEY_DEPLOYMENT_KEY: "k" }, spawnImpl, clock: () => clock, platform: "win32" });
    const pending = run(WORKER, { email: ADMIN.email, url: ORIGIN, accountId: ACCOUNT_ID });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command, `npm run recover:cloudflare -- --email ${ADMIN.email} --name ${WORKER} --url ${ORIGIN}`);
    assert.deepEqual(calls[0].options.stdio, ["ignore", "pipe", "pipe"]);
    assert.equal(calls[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
    assert.equal(calls[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
    assert.equal(calls[0].options.cwd, "/root");
    child.stdout.write("Administrator recovery code for x: y\n");
    clock = 5_000;
    child.exitCode = 0;
    child.emit("exit", 0);
    clock = 5_400;
    child.emit("close", 0);
    const result = await pending;
    assert.equal(result.code, 0);
    assert.equal(result.startedAt, 1_000);
    assert.equal(result.exitedAt, 5_000);
    assert.equal(result.lines[0].text, "Administrator recovery code for x: y");
  });

  test("the recovery command refuses another Worker, an address that is not the Worker's, and an odd email", () => {
    const spawnImpl = () => assert.fail("nothing may be started");
    const run = createRecoverCommand({ root: "/root", worker: WORKER, spawnImpl });
    assert.throws(() => run("site-studio-test-other", { email: ADMIN.email, url: ORIGIN }));
    assert.throws(() => run(WORKER, { email: ADMIN.email, url: "https://example.com" }));
    assert.throws(() => run(WORKER, { email: ADMIN.email, url: `${ORIGIN} & echo` }));
    assert.throws(() => run(WORKER, { email: "a@b.test & echo", url: ORIGIN }));
  });

  test("the deploy command is spawned with outputs piped and the key removed from its environment", async () => {
    const calls = [];
    const child = fakeChild();
    const run = createDeployCommand({ root: "/root", worker: WORKER, env: { SITE_SURVEY_DEPLOYMENT_KEY: "k", PATH: "x" }, spawnImpl: (command, options) => { calls.push({ command, options }); return child; }, now: () => 1, platform: "win32" });
    assert.throws(() => run("site-studio-test-other", { accountId: ACCOUNT_ID }));
    const pending = run(WORKER, { accountId: ACCOUNT_ID });
    assert.equal(calls[0].command, `npm run deploy:cloudflare -- --name ${WORKER}`);
    assert.deepEqual(calls[0].options.stdio, ["ignore", "pipe", "pipe"]);
    assert.equal(calls[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
    child.emit("close", 0);
    assert.equal((await pending).code, 0);
  });

  test("Wrangler is refused any --name but the run's Worker, a --name= form, a Worker call without --name, and tail", () => {
    const run = createWranglerRunner({ root: "/root", worker: WORKER, spawnImpl: () => assert.fail("nothing may be started") });
    assert.throws(() => run(["delete", "--name", "site-studio-test-other", "--force"]));
    assert.throws(() => run(["delete", "--name", "site-studio", "--force"]));
    assert.throws(() => run(["delete", `--name=${WORKER}`, "--force"]));
    assert.throws(() => run(["delete", "--force"]));
    assert.throws(() => run(["secret", "list", "--format", "json"]));
    assert.throws(() => run(["tail", "--name", WORKER]));
  });

  test("Wrangler runs with no shell, its input piped and ended, the key removed and the account set", async () => {
    const calls = [];
    const child = fakeChild();
    let input = null;
    child.stdin.on("data", (chunk) => { input = (input ?? "") + chunk; });
    child.stdin.on("finish", () => { input = input ?? ""; });
    const run = createWranglerRunner({ root: "/root", worker: WORKER, env: { SITE_SURVEY_DEPLOYMENT_KEY: "k", PATH: "x" }, spawnImpl: (command, args, options) => { calls.push({ command, args, options }); return child; }, now: () => 1, platform: "win32" });
    const pending = run(["secret", "list", "--name", WORKER, "--format", "json"], { accountId: ACCOUNT_ID });
    assert.equal(calls[0].options.shell, false);
    assert.deepEqual(calls[0].options.stdio, ["pipe", "pipe", "pipe"]);
    assert.equal(calls[0].options.env.SITE_SURVEY_DEPLOYMENT_KEY, undefined);
    assert.equal(calls[0].options.env.CLOUDFLARE_ACCOUNT_ID, ACCOUNT_ID);
    assert.deepEqual(calls[0].args.slice(1), ["secret", "list", "--name", WORKER, "--format", "json"]);
    child.stdout.write("[]");
    child.emit("close", 0);
    const result = await pending;
    assert.equal(result.stdout, "[]");
    assert.equal(child.stdin.writableEnded, true);
  });

  test("after an interrupt, Wrangler starts only a clean-up call", async () => {
    const controller = new AbortController();
    controller.abort();
    const started = [];
    const child = fakeChild();
    const run = createWranglerRunner({ root: "/root", worker: WORKER, signal: controller.signal, spawnImpl: (command, args) => { started.push(args); return child; }, now: () => 1, platform: "win32" });
    const skipped = await run(["secret", "list", "--name", WORKER, "--format", "json"]);
    assert.equal(skipped.code, null);
    assert.equal(started.length, 0);
    const pending = run(["delete", "--name", WORKER, "--force"], { cleanup: true });
    assert.equal(started.length, 1);
    child.emit("close", 0);
    assert.equal((await pending).code, 0);
  });

  test("a killed child that never closes its pipes is let go after the grace period", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const kills = [];
    const child = fakeChild();
    const run = createRecoverCommand({ root: "/root", worker: WORKER, spawnImpl: (command, args) => { if (command === "taskkill") { kills.push(args); return fakeChild(); } return child; }, clock: () => 1, platform: "win32", timeoutMs: 1_000 });
    const pending = run(WORKER, { email: ADMIN.email, url: ORIGIN });
    t.mock.timers.tick(1_000);
    assert.equal(kills.length, 1);
    child.stdout.write("before the grace period ends\n");
    t.mock.timers.tick(KILL_GRACE_MS);
    const result = await pending;
    assert.equal(result.timedOut, true);
    assert.equal(result.code, null);
    // The collectors are detached and this end of both pipes destroyed, so a descendant still
    // holding a pipe cannot keep the runner alive.
    assert.equal(child.stdout.destroyed, true);
    assert.equal(child.stderr.destroyed, true);
    assert.equal(child.stdout.listenerCount("data"), 0);
    assert.equal(child.stderr.listenerCount("data"), 0);
    assert.equal(child.unrefCalled, true);
    assert.deepEqual(result.lines.map((line) => line.text), ["before the grace period ends"]);
  });

  test("a child that closes normally keeps all its output and its pipes are not destroyed early", async () => {
    const child = fakeChild();
    const run = createRecoverCommand({ root: "/root", worker: WORKER, spawnImpl: () => child, clock: () => 1, platform: "win32" });
    const pending = run(WORKER, { email: ADMIN.email, url: ORIGIN });
    child.stdout.write("one\ntwo");
    child.stderr.write("three\n");
    child.exitCode = 0;
    child.emit("exit", 0);
    assert.equal(child.stdout.destroyed, false);
    child.emit("close", 0);
    const result = await pending;
    assert.deepEqual(result.lines.map((line) => `${line.stream}:${line.text}`).sort(), ["err:three", "out:one", "out:two"]);
  });

  test("the source revision is read with git, no shell, and only a full commit id and yes or no are kept", async () => {
    const calls = [];
    const answers = { "rev-parse": "0123456789abcdef0123456789abcdef01234567\n", status: " M site-studio/README.md\n" };
    const execFileImpl = (command, args, options, callback) => {
      calls.push({ command, args, options });
      callback(null, answers[args[0]]);
    };
    assert.deepEqual(await createSourceRevision({ root: "/root", execFileImpl })(), { commit: "0123456789abcdef0123456789abcdef01234567", localChanges: "yes" });
    assert.deepEqual(calls.map((call) => [call.command, ...call.args]), [["git", "rev-parse", "HEAD"], ["git", "status", "--porcelain", "--", ".", ":(exclude)deploy/acceptance/runs"]]);
    assert.equal(calls[0].options.cwd, "/root");
    assert.equal(calls[0].options.shell, undefined);
    answers.status = "";
    assert.equal((await createSourceRevision({ root: "/root", execFileImpl })()).localChanges, "no");
    const failing = (command, args, options, callback) => callback(new Error("no git"));
    assert.deepEqual(await createSourceRevision({ root: "/root", execFileImpl: failing })(), { commit: "unknown", localChanges: "unknown" });
    answers["rev-parse"] = "not a commit\n";
    assert.equal((await createSourceRevision({ root: "/root", execFileImpl })()).commit, "unknown");
  });
});

test("the window is 60 seconds and there are three runs", () => {
  assert.equal(USE_WINDOW_MS, 60_000);
  assert.equal(RUNS, 3);
});
