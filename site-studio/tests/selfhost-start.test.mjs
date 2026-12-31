// The rules of the self-hosted start (story 2.21, part 1), without Docker: the settings, whose records a
// volume holds, the table of states and events, and the start driven with a stand-in for the runtime. The
// image itself is checked by `npm run smoke:selfhost-image`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { ACCEPTANCE_PATH_PREFIX, bundleProblem } from "../deploy/bundle-check.mjs";
import { healthy } from "../deploy/selfhost/health.mjs";
import { askSetupState } from "../deploy/selfhost/start/ask.mjs";
import { LINES, MAKE_KEY_COMMAND } from "../deploy/selfhost/start/lines.mjs";
import { takeLock } from "../deploy/selfhost/start/lock.mjs";
import { INITIAL, step } from "../deploy/selfhost/start/machine.mjs";
import { prepare, Refused } from "../deploy/selfhost/start/prepare.mjs";
import { decideRecords, parseRecord, readVolume, writeVolume } from "../deploy/selfhost/start/records.mjs";
import { runtimeCommand } from "../deploy/selfhost/start/runtime.mjs";
import { hostNameProblem, readSettings } from "../deploy/selfhost/start/settings.mjs";
import { supervise } from "../deploy/selfhost/start/supervise.mjs";
import { generateSetupCode, SETUP_CODE_ALPHABET } from "../deploy/setup-code.mjs";
import { ACTIVITY_SEED_PATH_PREFIX } from "../scripts/deploy-cloudflare.mjs";

const noFlock = spawnSync("flock", ["--version"]).status !== 0 && "needs the flock program (Linux)";
const KEY = randomBytes(32).toString("base64url");

/** A folder for one test, removed after it. */
function folder(t) {
  const made = mkdtempSync(path.join(tmpdir(), "selfhost-start-"));
  t.after(() => rmSync(made, { recursive: true, force: true }));
  return made;
}

/** Every file and folder under `root` with its content's hash. */
function snapshot(root) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      return `${path.relative(root, file)} ${entry.isFile() ? createHash("sha256").update(readFileSync(file)).digest("hex") : "folder"}`;
    })
    .sort();
}

describe("settings", () => {
  test("the host name is required and made small, and is all that is required", () => {
    assert.deepEqual(readSettings({ SITE_HOST: "Survey.Example.COM" }), { ok: true, settings: { host: "survey.example.com", before: "", deploymentKey: null } });
    for (const host of ["a", "a.example.test", "xn--mnchen-3ya.example", "3com.example", "survey.internal"]) assert.equal(hostNameProblem(host), null, host);
    assert.equal(readSettings({}).setting, "SITE_HOST");
  });

  test("a name that is not a plain DNS name is refused with what is wrong", () => {
    const wrong = [
      "https://a.example", "a.example/x", "*.example", "a.example:443", "a.example.", "10.0.0.1", "127.1", "0x7f000001", "[::1]", "::1",
      "a b.example", " a.example", "a.example\n", "-a.example", "a-.example", "a..example", "a_b.example", "münchen.example", "\u212A.example",
      `${"a".repeat(64)}.example`, `${"a.".repeat(127)}a`,
    ];
    for (const host of wrong) {
      const read = readSettings({ SITE_HOST: host });
      assert.equal(read.ok, false, host);
      assert.equal(read.setting, "SITE_HOST");
      assert.ok(read.problem.length > 10);
    }
  });

  test("the earlier name is empty, a host name or the word unknown", () => {
    assert.equal(readSettings({ SITE_HOST: "a.example", SITE_HOST_BEFORE: "Old.Example" }).settings.before, "old.example");
    assert.equal(readSettings({ SITE_HOST: "a.example", SITE_HOST_BEFORE: "unknown" }).settings.before, "unknown");
    assert.equal(readSettings({ SITE_HOST: "a.example", SITE_HOST_BEFORE: "https://x" }).setting, "SITE_HOST_BEFORE");
  });

  test("a deployment key of a wrong form is refused, and nothing about it is answered", () => {
    assert.equal(readSettings({ SITE_HOST: "a.example", DEPLOYMENT_KEY: KEY }).settings.deploymentKey, KEY);
    assert.equal(readSettings({ SITE_HOST: "a.example", DEPLOYMENT_KEY: "" }).settings.deploymentKey, null);
    for (const bad of [KEY.slice(1), `${KEY}=`, ` ${KEY}`, `"${KEY}"`, "x".repeat(43).replace(/.$/, "+")]) {
      const read = readSettings({ SITE_HOST: "a.example", DEPLOYMENT_KEY: bad });
      assert.deepEqual(read, { ok: false, setting: "DEPLOYMENT_KEY", problem: "it is not a deployment key" });
    }
  });

  test("the command the lines give makes a key the server takes", { skip: spawnSync("sh", ["-c", "openssl version"]).status !== 0 && "needs sh and openssl" }, () => {
    const made = spawnSync("sh", ["-c", MAKE_KEY_COMMAND], { encoding: "utf8" }).stdout.trim();
    assert.equal(readSettings({ SITE_HOST: "a.example", DEPLOYMENT_KEY: made }).ok, true);
    assert.ok(LINES.noKey.includes(MAKE_KEY_COMMAND) && LINES.badKey.includes(MAKE_KEY_COMMAND));
  });
});

describe("whose records", () => {
  const record = (host) => JSON.stringify({ host }) + "\n";
  const decide = (before, found) => decideRecords({ host: "b.example", before }, found);

  test("the same name keeps, another refuses with both names, unless the remembered one is confirmed", () => {
    assert.deepEqual(decide("", { record: record("b.example"), hasRecords: true }), { action: "keep" });
    assert.deepEqual(decide("old.example", { record: record("b.example"), hasRecords: true }), { action: "keep" });
    for (const before of ["", "x.example", "unknown"]) {
      assert.deepEqual(decide(before, { record: record("a.example"), hasRecords: false }), { action: "refuse", reason: "other_installation", remembered: "a.example" });
    }
    assert.deepEqual(decide("a.example", { record: record("a.example"), hasRecords: true }), { action: "rename", from: "a.example" });
    const line = LINES.records.other_installation("b.example", "a.example");
    assert.ok(line.includes("a.example") && line.includes("b.example") && line.includes("SITE_HOST_BEFORE=a.example"));
  });

  test("records without a name need the word unknown; an empty volume is a new installation", () => {
    assert.deepEqual(decide("", { record: null, hasRecords: false }), { action: "create" });
    assert.deepEqual(decide("", { record: null, hasRecords: true }), { action: "refuse", reason: "records_without_name" });
    assert.deepEqual(decide("a.example", { record: null, hasRecords: true }), { action: "refuse", reason: "records_without_name" });
    assert.deepEqual(decide("unknown", { record: null, hasRecords: true }), { action: "adopt" });
  });

  test("a record that is not one host name is refused, never taken for none", () => {
    for (const text of ["", "{", "null", "[]", '"a.example"', "{}", '{"host":""}', '{"host":7}', '{"host":"A.example"}', '{"host":"a.example","x":1}', '{"name":"a.example"}']) {
      assert.equal(parseRecord(text), null, text);
      assert.deepEqual(decide("unknown", { record: text, hasRecords: false }), { action: "refuse", reason: "record_unreadable" });
    }
  });

  test("a volume is new only when it holds nothing but what the start makes", (t) => {
    const volume = folder(t);
    for (const name of ["lock", "installation.json.new", "probe.tmp"]) writeFileSync(path.join(volume, name), "x");
    mkdirSync(path.join(volume, "lost+found"));
    mkdirSync(path.join(volume, "do"));
    assert.deepEqual(readVolume(volume), { record: null, hasRecords: false });
    mkdirSync(path.join(volume, "do", "site-studio-installation"));
    assert.equal(readVolume(volume).hasRecords, true);
    const other = folder(t);
    mkdirSync(path.join(other, "site-studio-installation"));
    assert.equal(readVolume(other).hasRecords, true, "records stored by hand, at the volume's root");
  });

  test("a record file that is no small plain file is not read", (t) => {
    const volume = folder(t);
    mkdirSync(path.join(volume, "installation.json"));
    assert.equal(readVolume(volume).record, "");
    const large = folder(t);
    writeFileSync(path.join(large, "installation.json"), "x".repeat(5000));
    assert.equal(readVolume(large).record, "");
  });

  test("the record is written whole, over a draft left half written, and the records folder is made", (t) => {
    const volume = folder(t);
    writeFileSync(path.join(volume, "installation.json.new"), '{"ho');
    writeVolume(volume, "a.example", { action: "create" });
    assert.equal(readFileSync(path.join(volume, "installation.json"), "utf8"), '{"host":"a.example"}\n');
    assert.deepEqual(readdirSync(volume).sort(), ["do", "installation.json"]);
  });

  test("a record that cannot be written leaves the earlier one", (t) => {
    const volume = folder(t);
    writeFileSync(path.join(volume, "installation.json"), record("a.example"));
    // A folder where the draft belongs stops the write.
    mkdirSync(path.join(volume, "installation.json.new"));
    assert.throws(() => writeVolume(volume, "b.example", { action: "rename", from: "a.example" }));
    assert.equal(readFileSync(path.join(volume, "installation.json"), "utf8"), record("a.example"));
  });
});

/** The folders and bundle of one start, and what it printed. */
function place(t, { bundle = "export default {};" } = {}) {
  const root = folder(t);
  const paths = { records: path.join(root, "records"), socketFolder: path.join(root, "run"), bundle: path.join(root, "index.js") };
  mkdirSync(paths.records);
  mkdirSync(paths.socketFolder);
  if (bundle !== null) writeFileSync(paths.bundle, bundle);
  const said = [];
  const start = (env) => prepare({ env, paths, say: (line) => said.push(line) });
  return { paths, said, start };
}

const refused = (line) => (error) => error instanceof Refused && error.message === line;

describe("before the runtime starts", { skip: noFlock }, () => {
  test("a new volume gets its name and says so; without a key it says how to make one", async (t) => {
    const { paths, said, start } = place(t);
    const { settings, lockFiles } = await start({ SITE_HOST: "a.example" });
    assert.equal(settings.host, "a.example");
    assert.equal(lockFiles.length, 2);
    assert.deepEqual(said, [LINES.newInstallation("a.example"), LINES.noKey]);
    assert.equal(parseRecord(readFileSync(path.join(paths.records, "installation.json"), "utf8")), "a.example");
  });

  test("a volume in use is refused before anything on it is read or written, and so is a socket folder in use", async (t) => {
    const { paths, said, start } = place(t);
    // A record nobody could take: the lock's refusal comes first.
    writeFileSync(path.join(paths.records, "installation.json"), "{");
    const other = takeLock(path.join(paths.records, "lock"));
    assert.equal(other.held, true);
    const before = snapshot(paths.records);
    await assert.rejects(start({ SITE_HOST: "a.example" }), refused(LINES.inUse));
    assert.deepEqual(snapshot(paths.records), before);
    assert.deepEqual(said, []);

    const second = place(t);
    takeLock(path.join(second.paths.socketFolder, "lock"));
    await assert.rejects(second.start({ SITE_HOST: "a.example" }), refused(LINES.socketInUse));
  });

  test("the lock is held while a child that was given the file lives, and goes with it", async (t) => {
    const { paths } = place(t);
    const script = `
      const { takeLock } = await import(${JSON.stringify(new URL("../deploy/selfhost/start/lock.mjs", import.meta.url).href)});
      const { spawn } = await import("node:child_process");
      const lock = takeLock(process.argv[1]);
      const child = spawn("sleep", ["30"], { stdio: ["ignore", "ignore", "ignore", lock.fd], detached: true });
      child.unref();
      console.log(child.pid);`;
    const parent = spawnSync(process.execPath, ["--input-type=module", "-e", script, path.join(paths.records, "lock")], { encoding: "utf8" });
    const pid = Number(parent.stdout.trim());
    assert.ok(pid > 0, parent.stderr);
    assert.equal(takeLock(path.join(paths.records, "lock")).held, false, "the parent has ended, the child holds it");
    process.kill(pid, "SIGKILL");
    for (let tries = 0; tries < 100 && !takeLock(path.join(paths.records, "lock")).held; tries += 1) await new Promise((next) => setTimeout(next, 20));
    assert.equal(takeLock(path.join(paths.socketFolder, "lock")).held, true);
  });

  test("another installation's volume is refused and every file of it stays as it was", async (t) => {
    const { paths, start } = place(t);
    writeFileSync(path.join(paths.records, "installation.json"), '{"host":"a.example"}\n');
    writeFileSync(path.join(paths.records, "lock"), "");
    mkdirSync(path.join(paths.records, "do", "x"), { recursive: true });
    writeFileSync(path.join(paths.records, "do", "x", "records.sqlite"), "the records");
    const before = snapshot(paths.records);
    await assert.rejects(start({ SITE_HOST: "b.example" }), refused(LINES.records.other_installation("b.example", "a.example")));
    await assert.rejects(start({ SITE_HOST: "b.example", SITE_HOST_BEFORE: "c.example" }), Refused);
    assert.deepEqual(snapshot(paths.records), before);
  });

  test("each fault ends the start with its line, and makes no record", async (t) => {
    const cases = [
      [{}, {}, /SITE_HOST: it is not set/],
      [{ SITE_HOST: "a.example", DEPLOYMENT_KEY: "short" }, {}, /DEPLOYMENT_KEY is not a deployment key/],
      [{ SITE_HOST: "a.example" }, { bundle: null }, /cannot be read/],
      [{ SITE_HOST: "a.example" }, { bundle: `x("${ACCEPTANCE_PATH_PREFIX}seed")` }, /acceptance tests/],
    ];
    for (const [env, options, line] of cases) {
      const { paths, start } = place(t, options);
      await assert.rejects(start(env), (error) => error instanceof Refused && line.test(error.message) && !error.message.includes("short"));
      assert.deepEqual(readdirSync(paths.records), []);
    }
  });

  test("a records volume that cannot be used is refused with the error's code alone", async (t) => {
    const { paths, start } = place(t);
    rmSync(paths.records, { recursive: true });
    writeFileSync(paths.records, "not a folder");
    await assert.rejects(start({ SITE_HOST: "a.example" }), refused(LINES.volume("records volume", "ENOTDIR")));
  });
});

test("the bundle is refused for the acceptance routes and when it cannot be read; the deploy command takes the same text", async () => {
  assert.equal(await bundleProblem(async () => "export default {}"), null);
  assert.equal(await bundleProblem(async () => `"${ACCEPTANCE_PATH_PREFIX}"`), "acceptance");
  assert.equal(await bundleProblem(async () => { throw new Error("no"); }), "unread");
  assert.equal(await bundleProblem(async () => ""), "unread");
  assert.equal(ACTIVITY_SEED_PATH_PREFIX, ACCEPTANCE_PATH_PREFIX);
});

test("the runtime gets the key and the code in its environment alone, and nothing else of the container's", () => {
  const paths = { workerd: "/w", config: "/c", records: "/r", app: "/a", socket: "/s" };
  const code = generateSetupCode();
  const without = runtimeCommand({ paths, settings: { deploymentKey: null }, code: null });
  assert.deepEqual(without.env, {});
  const both = runtimeCommand({ paths, settings: { deploymentKey: KEY }, code });
  assert.deepEqual(both.env, { DEPLOYMENT_KEY: KEY, SETUP_CODE: code });
  assert.ok(![both.command, ...both.args].some((argument) => argument.includes(KEY) || argument.includes(code)));
  assert.ok(both.args.includes("http=unix:/s"), "no network address is opened");
  // A code given to the container from outside is in this process's environment only.
  const outside = process.env.SETUP_CODE;
  process.env.SETUP_CODE = "FROMOUTSIDE";
  try {
    assert.equal("SETUP_CODE" in runtimeCommand({ paths, settings: { deploymentKey: null }, code: null }).env, false);
  } finally {
    if (outside === undefined) delete process.env.SETUP_CODE;
    else process.env.SETUP_CODE = outside;
  }
});

test("a set-up code is 24 symbols of its alphabet", () => {
  assert.match(generateSetupCode(), new RegExp(`^[${SETUP_CODE_ALPHABET}]{24}$`));
});

test("healthy only once the start has decided, and while the installation answers", async () => {
  const status = { status: 200, body: { release: "1.0.0", installation: { createdAt: "x" } } };
  assert.equal(await healthy({ decided: () => true, ask: async () => status }), true);
  assert.equal(await healthy({ decided: () => false, ask: async () => status }), false);
  for (const reply of [null, { status: 500, body: null }, { status: 200, body: {} }, { status: 200, body: null }]) {
    assert.equal(await healthy({ decided: () => true, ask: async () => reply }), false);
  }
});

// The table of states and events (start/machine.mjs), every cell: the next state and what is done.
describe("the table of states and events", () => {
  const at = (name, run, code) => ({ name, run, code: code ?? null });
  const events = {
    "answer open": { type: "answer", open: true },
    "answer closed": { type: "answer", open: false },
    deadline: { type: "deadline" },
    "exited cleanly": { type: "exited", clean: true },
    "exited badly": { type: "exited", clean: false },
    stop: { type: "stop" },
    "stop-overdue": { type: "stop-overdue" },
    begin: { type: "begin" },
  };
  const states = { new: at("new", 0), asking: at("asking", 1), restarting: at("restarting", 1), arming: at("arming", 2), serving: at("serving", 2), stopping: at("stopping", 2, 0), "stopping after a failure": at("stopping", 2, 1), ended: at("ended", 2, 0) };
  const short = ({ state, actions }) =>
    `${state.name}${state.name === "stopping" || state.name === "ended" ? ` ${state.code}` : ""}${state.run ? ` run ${state.run}` : ""}: ${actions.map((a) => [a.do, a.line, a.withCode === true ? "with-code" : undefined, a.do === "end" ? a.code : undefined].filter((v) => v !== undefined).join(" ")).join(", ")}`;

  // Every cell that does something. All others change nothing and do nothing.
  const cells = {
    new: { begin: "asking run 1: start", stop: "ended 0: undecide, end 0" },
    asking: {
      "answer open": "restarting run 1: stop",
      "answer closed": "serving run 1: say closed, decided",
      deadline: "stopping 1 run 1: undecide, say no_answer, stop",
      "exited cleanly": "ended 1 run 1: undecide, say ended_before_answer, end 1",
      "exited badly": "ended 1 run 1: undecide, say ended_before_answer, end 1",
      stop: "stopping 0 run 1: undecide, stop",
    },
    restarting: {
      "exited cleanly": "arming run 2: start with-code",
      "exited badly": "arming run 2: start with-code",
      stop: "stopping 0 run 1: ",
      "stop-overdue": "stopping 1 run 1: say would_not_stop, kill",
    },
    arming: {
      "answer open": "serving run 2: print-code, decided",
      "answer closed": "serving run 2: say closed, decided",
      deadline: "stopping 1 run 2: undecide, say no_answer, stop",
      "exited cleanly": "ended 1 run 2: undecide, say ended_before_answer, end 1",
      "exited badly": "ended 1 run 2: undecide, say ended_before_answer, end 1",
      stop: "stopping 0 run 2: undecide, stop",
    },
    serving: {
      "exited cleanly": "ended 1 run 2: undecide, say ended_by_itself, end 1",
      "exited badly": "ended 1 run 2: undecide, say ended_by_itself, end 1",
      stop: "stopping 0 run 2: undecide, stop",
    },
    stopping: {
      "exited cleanly": "ended 0 run 2: undecide, end 0",
      "exited badly": "ended 1 run 2: undecide, end 1",
      "stop-overdue": "stopping 1 run 2: say would_not_stop, kill",
    },
    "stopping after a failure": {
      "exited cleanly": "ended 1 run 2: undecide, end 1",
      "exited badly": "ended 1 run 2: undecide, end 1",
      "stop-overdue": "stopping 1 run 2: say would_not_stop, kill",
    },
    ended: {},
  };

  for (const [stateName, state] of Object.entries(states)) {
    test(stateName, () => {
      for (const [eventName, event] of Object.entries(events)) {
        const run = event.type === "stop" || event.type === "begin" ? {} : { run: state.run };
        const next = step(state, { ...event, ...run });
        const expected = cells[stateName][eventName];
        if (expected === undefined) assert.deepEqual(next, { state, actions: [] }, eventName);
        else assert.equal(short(next), expected, eventName);
      }
    });
  }

  test("an event of an earlier runtime does nothing in any state", () => {
    for (const state of Object.values(states)) {
      for (const type of ["answer", "deadline", "exited", "stop-overdue"]) assert.deepEqual(step(state, { type, open: true, clean: true, run: state.run - 1 }).actions, [], `${state.name} ${type}`);
    }
  });

  test("starts with no runtime", () => assert.deepEqual(INITIAL, at("new", 0)));

  test("every line the table says is one the start has", () => {
    const said = Object.values(states).flatMap((state) => Object.values(events).flatMap((event) => step(state, { ...event, run: event.type === "stop" || event.type === "begin" ? undefined : state.run }).actions));
    const names = said.filter((action) => action.do === "say").map((action) => action.line);
    assert.ok(names.length > 5);
    for (const name of names) assert.equal(typeof LINES[name], "string", name);
  });
});

/**
 * The start driven with a stand-in for the runtime: an HTTP server on a socket that answers the state route as
 * `answers(run)` says. `log` holds what happened, in order. The code itself is never put in it.
 */
function driven(t, answers, { timing, exitsOnStop = true } = {}) {
  const root = folder(t);
  const socket = process.platform === "win32" ? `\\\\.\\pipe\\selfhost-start-${process.pid}-${randomBytes(6).toString("hex")}` : path.join(root, "app.sock");
  const log = [];
  const printed = [];
  const runtimes = [];
  const servers = new Set();
  t.after(() => servers.forEach((server) => (server.closeAllConnections(), server.close())));
  const deps = {
    startRuntime(code) {
      const run = runtimes.length + 1;
      log.push(`start ${run} ${code ? "with a code" : "without a code"}`);
      let end;
      const exited = new Promise((resolve) => (end = resolve));
      const server = createServer((request, response) => {
        const answer = answers(run);
        if (answer === null) return;
        log.push(`asked ${run}`);
        response.writeHead(answer.status ?? 200, { "content-type": "application/json" });
        response.end(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body));
      });
      server.listen(socket);
      servers.add(server);
      const close = (clean) => {
        if (!servers.delete(server)) return;
        server.closeAllConnections();
        server.close(() => end({ clean }));
      };
      const runtime = {
        code,
        exited,
        stop: () => {
          log.push(`stop ${run}`);
          if (exitsOnStop) close(true);
        },
        kill: () => {
          log.push(`kill ${run}`);
          close(false);
        },
        die: () => close(false),
      };
      runtimes.push(runtime);
      return runtime;
    },
    askState: () => askSetupState(socket, "/api/v1/setup/state", "a.example", 200),
    makeCode: () => {
      log.push("make code");
      return generateSetupCode();
    },
    printCode: (code) => {
      log.push("print code");
      printed.push(code);
    },
    say: (line, detail) => log.push(`say ${line}${detail ? ` ${detail}` : ""}`),
    decided: () => log.push("decided"),
    undecide: () => {},
    // Long, so that a busy machine ends no start early; a test about a limit sets a short one.
    timing: { answerMs: 3000, pollMs: 10, stopMs: 10_000, ...timing },
  };
  const supervisor = supervise(deps);
  // Whatever the test left running is ended, so that a failing test fails rather than hangs the run.
  t.after(async () => {
    supervisor.stop();
    for (let turn = 0; turn < 3; turn += 1) {
      runtimes.forEach((runtime) => runtime.die());
      await new Promise((next) => setTimeout(next, 10));
    }
  });
  supervisor.begin();
  const until = async (entry) => {
    for (let tries = 0; tries < 500; tries += 1) {
      if (log.includes(entry)) return;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail(`${entry} did not happen: ${log.join(", ")}`);
  };
  /** The exit code; a start that does not end fails its test here, and its runtimes are closed with the test. */
  const ended = () => {
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`the start did not end: ${log.join(", ")}`)), 15_000)));
    return Promise.race([supervisor.done, late]).finally(() => clearTimeout(timer));
  };
  return { supervisor, log, printed, runtimes, until, ended };
}

const OPEN = { body: { state: "open" } };
const CLOSED = { body: { state: "closed" } };
/** The log without the repeated asks. */
const order = (log) => log.filter((entry, index) => entry !== log[index - 1]);

describe("the start with a stand-in for the runtime", () => {
  test("set-up open: asked without a code, then a code, and it is printed only after the runtime that has it answers", async (t) => {
    const run = driven(t, () => OPEN);
    await run.until("decided");
    assert.deepEqual(order(run.log), ["start 1 without a code", "asked 1", "stop 1", "make code", "start 2 with a code", "asked 2", "print code", "decided"]);
    assert.deepEqual(run.printed, [run.runtimes[1].code]);
    run.supervisor.stop();
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
    assert.equal(run.log.filter((entry) => entry === "stop 2").length, 1, "a second stop does nothing");
  });

  test("set-up closed: one runtime, no code made or printed, and it goes on serving", async (t) => {
    const run = driven(t, () => CLOSED);
    await run.until("decided");
    assert.deepEqual(order(run.log), ["start 1 without a code", "asked 1", "say closed", "decided"]);
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
  });

  for (const [what, answer] of [
    ["a 500", { status: 500, body: { state: "open" } }],
    ["another form", { body: { state: "open", more: true } }],
    ["another word", { body: { state: "updating" } }],
    ["no JSON", { body: "open" }],
    ["nothing at all", null],
  ]) {
    test(`the state route answers ${what} for the whole time: exit 1, no code`, async (t) => {
      const run = driven(t, () => answer, { timing: { answerMs: 600 } });
      assert.equal(await run.ended(), 1);
      assert.ok(run.log.includes("say no_answer"));
      assert.deepEqual(run.printed, []);
      assert.ok(!run.log.includes("make code"));
    });
  }

  test("the runtime with the code never answers: exit 1, nothing printed", async (t) => {
    const run = driven(t, (number) => (number === 1 ? OPEN : null));
    assert.equal(await run.ended(), 1);
    assert.deepEqual(run.printed, []);
  });

  test("the runtime ends at once, without or with the code: exit 1, nothing printed", async (t) => {
    for (const ending of [1, 2]) {
      const run = driven(t, (number) => (number === ending ? null : OPEN));
      await run.until(ending === 1 ? "start 1 without a code" : "start 2 with a code");
      run.runtimes[ending - 1].die();
      assert.equal(await run.ended(), 1);
      assert.ok(run.log.includes("say ended_before_answer"));
      assert.deepEqual(run.printed, []);
    }
  });

  test("the runtime ends just after it answered, while serving: the start ends with 1", async (t) => {
    const run = driven(t, () => CLOSED);
    await run.until("decided");
    run.runtimes[0].die();
    assert.equal(await run.ended(), 1);
    assert.ok(run.log.includes("say ended_by_itself"));
  });

  test("a stop while it asks, and a stop between the two runtimes: exit 0, no code", async (t) => {
    const asking = driven(t, () => null);
    await asking.until("start 1 without a code");
    asking.supervisor.stop();
    assert.equal(await asking.ended(), 0);
    assert.ok(!asking.log.includes("make code"));

    const between = driven(t, () => OPEN, { exitsOnStop: false });
    await between.until("stop 1");
    between.supervisor.stop();
    between.runtimes[0].die();
    await between.ended();
    assert.ok(!between.log.includes("make code"), between.log.join(", "));
    assert.deepEqual(between.printed, []);
  });

  test("a runtime that does not stop is ended by force, and the start ends with 1", async (t) => {
    const run = driven(t, () => OPEN, { exitsOnStop: false, timing: { stopMs: 300 } });
    assert.equal(await run.ended(), 1);
    assert.ok(run.log.includes("kill 1"));
    assert.ok(!run.log.includes("make code"));
  });

  test("a fault inside ends it with 1, ends the runtime and prints only the fault's code", async (t) => {
    const log = [];
    const supervisor = supervise({
      startRuntime: () => ({ exited: new Promise(() => {}), stop: () => {}, kill: () => log.push("kill") }),
      askState: async () => {
        throw Object.assign(new Error("a message that must not be printed"), { code: "EPERM" });
      },
      say: (line, detail) => log.push(`say ${line} ${detail}`),
      undecide: () => {},
    });
    supervisor.begin();
    assert.equal(await supervisor.done, 1);
    assert.deepEqual(log, ["say unexpected EPERM", "kill"]);
  });

  test("a runtime that cannot be started ends it with 1", async () => {
    const supervisor = supervise({
      startRuntime: () => {
        throw Object.assign(new Error("spawn"), { code: "ENOENT" });
      },
      say: () => {},
      undecide: () => {},
    });
    supervisor.begin();
    assert.equal(await supervisor.done, 1);
  });
});
