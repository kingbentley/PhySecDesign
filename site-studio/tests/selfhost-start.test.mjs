// The rules of the self-hosted start (story 2.21, part 1), without Docker: the settings, whose records a
// volume holds, the table of states and events, and the start driven with a stand-in for the runtime. The
// image itself is checked by `npm run smoke:selfhost-image`.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { closeSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { ACCEPTANCE_PATH_PREFIX, bundleProblem } from "../deploy/bundle-check.mjs";
import { healthy } from "../deploy/selfhost/health.mjs";
import { askSetupState } from "../deploy/selfhost/start/ask.mjs";
import { publicAuthority } from "../deploy/selfhost/start/host.mjs";
import { LINES, MAKE_KEY_COMMAND } from "../deploy/selfhost/start/lines.mjs";
import { takeFolderLock, takeLock } from "../deploy/selfhost/start/lock.mjs";
import { INITIAL, step } from "../deploy/selfhost/start/machine.mjs";
import { mountPoints } from "../deploy/selfhost/start/mounts.mjs";
import { prepare, Refused } from "../deploy/selfhost/start/prepare.mjs";
import { decideRecords, noteSetUp, parseRecord, readVolume, recordsAreEmpty, writeVolume } from "../deploy/selfhost/start/records.mjs";
import { run as runStart } from "../deploy/selfhost/start/run.mjs";
import { runtimeCommand } from "../deploy/selfhost/start/runtime.mjs";
import { hostNameProblem, readSettings } from "../deploy/selfhost/start/settings.mjs";
import { supervise } from "../deploy/selfhost/start/supervise.mjs";
import { generateSetupCode, SETUP_CODE_ALPHABET } from "../deploy/setup-code.mjs";
import { ACTIVITY_SEED_PATH_PREFIX } from "../scripts/deploy-cloudflare.mjs";

const noFlock = spawnSync("flock", ["--version"]).status !== 0 && "needs the flock program (Linux)";
const KEY = randomBytes(32).toString("base64url");
const noLinks = process.platform === "win32" && "needs links that any user can make";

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
    assert.deepEqual(readSettings({ SITE_HOST: "Survey.Example.COM" }), { ok: true, settings: { host: "survey.example.com", port: 443, before: "", deploymentKey: null, mailServer: null } });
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

  test("the public port is 443 unless HTTPS_PORT says another, and the code's lines name it then", () => {
    for (const [given, port] of [[undefined, 443], ["", 443], ["443", 443], ["9443", 9443], ["1", 1], ["65535", 65535]]) {
      assert.equal(readSettings({ SITE_HOST: "a.example", HTTPS_PORT: given }).settings.port, port, String(given));
    }
    for (const bad of ["0", "65536", "443a", " 443", "-1", "4e2", "0x1bb", "443.0", "443,444", "127.0.0.1:443"]) {
      assert.deepEqual(readSettings({ SITE_HOST: "a.example", HTTPS_PORT: bad }), { ok: false, setting: "HTTPS_PORT", problem: "it is not a port number from 1 to 65535" }, bad);
    }
    assert.equal(publicAuthority("a.example", 443), "a.example");
    assert.equal(publicAuthority("a.example", 9443), "a.example:9443");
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
    const made = spawnSync("sh", ["-c", MAKE_KEY_COMMAND], { encoding: "utf8" });
    assert.equal(made.status, 0, made.stderr);
    const key = made.stdout.trim();
    assert.notEqual(key, "");
    assert.equal(readSettings({ SITE_HOST: "a.example", DEPLOYMENT_KEY: key }).settings.deploymentKey, key);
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
    for (const before of ["a.example", "unknown"]) assert.deepEqual(decide(before, { record: null, hasRecords: false }), { action: "refuse", reason: "no_records_here", remembered: before });
    assert.deepEqual(decide("", { record: null, hasRecords: true, inFolder: true }), { action: "refuse", reason: "records_without_name" });
    assert.deepEqual(decide("a.example", { record: null, hasRecords: true, inFolder: true }), { action: "refuse", reason: "records_without_name" });
    assert.deepEqual(decide("unknown", { record: null, hasRecords: true, inFolder: true }), { action: "adopt" });
    for (const before of ["", "unknown"]) assert.deepEqual(decide(before, { record: null, hasRecords: true, inFolder: false }), { action: "refuse", reason: "records_outside_folder" });
  });

  test("a record that is not one host name is refused, never taken for none", () => {
    for (const text of ["", "{", "null", "[]", '"a.example"', "{}", '{"host":""}', '{"host":7}', '{"host":"A.example"}', '{"host":"a.example","x":1}', '{"name":"a.example"}']) {
      assert.equal(parseRecord(text), null, text);
      assert.deepEqual(decide("unknown", { record: text, hasRecords: false }), { action: "refuse", reason: "record_unreadable" });
    }
  });

  test("the line about a record that cannot be read keeps the note that set-up was completed, in the README's words too", () => {
    const line = LINES.records.record_unreadable();
    const advice = line.slice(line.indexOf("Restore the file"));
    assert.match(advice, /with "setUp":true when set-up was completed here/);
    const [, example] = /here: (\{.*\})\./.exec(advice);
    assert.deepEqual(parseRecord(example.replace("your host name", "a.example")), { host: "a.example", setUp: true });
    const readme = readFileSync(fileURLToPath(new URL("../README.md", import.meta.url)), "utf8");
    assert.ok(readme.replaceAll("`", "").includes(advice), "the README does not give the same words");
  });

  test("the note that set-up was completed is read, kept by a change of name, and only ever true", () => {
    const noted = JSON.stringify({ host: "a.example", setUp: true });
    assert.deepEqual(parseRecord(noted), { host: "a.example", setUp: true });
    assert.deepEqual(parseRecord(record("a.example")), { host: "a.example", setUp: false }, "a record without the note stays valid");
    for (const value of [false, "true", 1, null]) assert.equal(parseRecord(JSON.stringify({ host: "a.example", setUp: value })), null, String(value));
    assert.deepEqual(decideRecords({ host: "a.example", before: "" }, { record: noted, hasRecords: false }), { action: "keep", setUp: true });
    assert.deepEqual(decide("a.example", { record: noted, hasRecords: true }), { action: "rename", from: "a.example", setUp: true });
    assert.deepEqual(decide("", { record: noted, hasRecords: true }), { action: "refuse", reason: "other_installation", remembered: "a.example" });
  });

  test("the note is written whole, and a change of name keeps it", (t) => {
    const volume = folder(t);
    const read = () => readFileSync(path.join(volume, "installation.json"), "utf8");
    writeVolume(volume, "a.example", { action: "create" });
    noteSetUp(volume, "a.example");
    assert.equal(read(), '{"host":"a.example","setUp":true}\n');
    writeVolume(volume, "b.example", { action: "rename", from: "a.example", setUp: true });
    assert.equal(read(), '{"host":"b.example","setUp":true}\n');
    mkdirSync(path.join(volume, "installation.json.new"));
    assert.throws(() => noteSetUp(volume, "c.example"));
    assert.equal(read(), '{"host":"b.example","setUp":true}\n');
  });

  test("a records folder that cannot be written stops the start before the record is made or changed", (t) => {
    // A folder where the probe belongs fails the probe for any user, root too, as a folder of mode 0500 would.
    for (const [before, decision] of [[null, { action: "create" }], [record("b.example"), { action: "rename", from: "b.example" }]]) {
      const volume = folder(t);
      mkdirSync(path.join(volume, "do", "probe.tmp"), { recursive: true });
      if (before) writeFileSync(path.join(volume, "installation.json"), before);
      const all = snapshot(volume);
      assert.throws(() => writeVolume(volume, "a.example", decision));
      assert.deepEqual(snapshot(volume), all, decision.action);
    }
  });

  test("a first start cut off before its record locks nobody out", (t) => {
    const volume = folder(t);
    mkdirSync(path.join(volume, "do"));
    writeFileSync(path.join(volume, "do", "probe.tmp"), "x");
    assert.deepEqual(readVolume(volume), { record: null, hasRecords: false, inFolder: false });
    assert.equal(recordsAreEmpty(volume), true);
  });

  test("a link where the probe or the draft belongs is removed, and what it leads to stays", { skip: noLinks }, (t) => {
    for (const name of ["probe.tmp", "installation.json.new", path.join("do", "probe.tmp")]) {
      const volume = folder(t);
      mkdirSync(path.join(volume, "do"));
      writeFileSync(path.join(volume, "kept"), "a record that must stay");
      symlinkSync(path.join(volume, "kept"), path.join(volume, name));
      writeVolume(volume, "a.example", { action: "create" });
      assert.equal(readFileSync(path.join(volume, "kept"), "utf8"), "a record that must stay", name);
      assert.equal(readFileSync(path.join(volume, "installation.json"), "utf8"), record("a.example"), name);
      assert.equal(existsSync(path.join(volume, name)), false, name);
    }
  });

  test("a volume is new only when it holds nothing but what the start makes", (t) => {
    const volume = folder(t);
    for (const name of ["lock", "installation.json.new", "probe.tmp"]) writeFileSync(path.join(volume, name), "x");
    mkdirSync(path.join(volume, "lost+found"));
    mkdirSync(path.join(volume, "do"));
    assert.deepEqual(readVolume(volume), { record: null, hasRecords: false, inFolder: false });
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

/** Writes what /proc/self/mountinfo would say with `points` mounted. */
function mounted(paths, ...points) {
  const escaped = (point) => point.replace(/[ \t\n\\]/g, (letter) => `\\${letter.charCodeAt(0).toString(8).padStart(3, "0")}`);
  writeFileSync(paths.mountinfo, points.map((point, index) => `${index + 2} 1 0:${index} / ${escaped(point)} rw - ext4 /dev/x rw\n`).join(""));
}

/** The folders and bundle of one start, and what it printed. */
function place(t, { bundle = "export default {};" } = {}) {
  const root = folder(t);
  const paths = {
    records: path.join(root, "records"),
    socketFolder: path.join(root, "run"),
    socket: path.join(root, "run", "app.sock"),
    bundle: path.join(root, "index.js"),
    decided: path.join(root, "decided"),
    mountinfo: path.join(root, "mountinfo"),
    // No folder: no certificate of a mail server's authority.
    authorities: path.join(root, "authorities"),
  };
  mkdirSync(paths.records);
  mkdirSync(paths.socketFolder);
  if (bundle !== null) writeFileSync(paths.bundle, bundle);
  mounted(paths, paths.records);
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
    assert.equal(lockFiles.length, 3, "the records lock, the records folder and the socket folder");
    assert.deepEqual(said, [LINES.newInstallation("a.example"), LINES.noKey]);
    assert.equal(parseRecord(readFileSync(path.join(paths.records, "installation.json"), "utf8")).host, "a.example");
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
    let after = takeLock(path.join(paths.records, "lock"));
    for (let tries = 0; tries < 100 && !after.held; tries += 1) {
      await new Promise((next) => setTimeout(next, 20));
      after = takeLock(path.join(paths.records, "lock"));
    }
    assert.equal(after.held, true, "the child has ended, the records lock is free");
    closeSync(after.fd);
  });

  test("a change of name refused for a socket folder in use changes nothing on the volume", async (t) => {
    const { paths, said, start } = place(t);
    writeFileSync(path.join(paths.records, "installation.json"), '{"host":"a.example"}\n');
    writeFileSync(path.join(paths.records, "lock"), "");
    takeLock(path.join(paths.socketFolder, "lock"));
    const before = snapshot(paths.records);
    await assert.rejects(start({ SITE_HOST: "b.example", SITE_HOST_BEFORE: "a.example" }), refused(LINES.socketInUse));
    assert.deepEqual(snapshot(paths.records), before);
    assert.deepEqual(said, []);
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

  test("the records folder itself is locked, however its storage is reached", async (t) => {
    const first = place(t);
    const { lockFiles } = await first.start({ SITE_HOST: "a.example" });
    assert.equal(takeFolderLock(path.join(first.paths.records, "do")).held, false, "the lock is held on a new folder");
    assert.equal(lockFiles.length, 3);
    // The same storage under another volume, with a lock file and a socket folder of its own.
    const second = place(t);
    symlinkSync(path.join(first.paths.records, "do"), path.join(second.paths.records, "do"), "dir");
    writeFileSync(path.join(second.paths.records, "installation.json"), "{");
    await assert.rejects(second.start({ SITE_HOST: "a.example" }), refused(LINES.inUse));
  });

  test("records that are no volume are refused, and so is a records folder mounted by itself", async (t) => {
    const { paths, said, start } = place(t);
    const inner = path.join(paths.records, "do");
    for (const [points, line] of [
      [[paths.socketFolder], LINES.noVolume(paths.records)],
      [[], LINES.noVolume(paths.records)],
      [[paths.records, inner], LINES.folderMounted(inner)],
      [[paths.records, path.join(inner, "site-studio-installation")], LINES.folderMounted(inner)],
    ]) {
      mounted(paths, ...points);
      await assert.rejects(start({ SITE_HOST: "a.example" }), refused(line));
      assert.deepEqual(readdirSync(paths.records), []);
    }
    assert.ok(LINES.noVolume("/var/lib/site-studio").includes("--volume"));
    mounted(paths, paths.records, `${inner}-other`);
    await start({ SITE_HOST: "a.example" });
    assert.deepEqual(said.slice(0, 1), [LINES.newInstallation("a.example")]);
    assert.deepEqual(mountPoints("36 35 98:0 /x /mnt/a\\040b rw - ext4 /dev/r rw\n"), ["/mnt/a b"]);
  });

  test("a temporary folder that cannot be written is refused by name", async (t) => {
    const { paths, start } = place(t);
    paths.decided = path.join(paths.records, "absent", "decided");
    await assert.rejects(start({ SITE_HOST: "a.example" }), refused(LINES.temporary("ENOENT")));
    assert.ok(LINES.temporary("EROFS").includes("/tmp"));
    assert.deepEqual(readdirSync(paths.records), []);
  });

  test("a lock that is a pipe or a link is refused at once", { timeout: 60_000 }, async (t) => {
    for (const make of [(file) => assert.equal(spawnSync("mkfifo", [file]).status, 0), (file) => symlinkSync(`${file}.target`, file), (file) => mkdirSync(file)]) {
      for (const where of ["records", "socketFolder"]) {
        const { paths } = place(t);
        make(path.join(paths[where], "lock"));
        // In a process of its own: a start that waits for the pipe's other end would never return.
        const script = `
          const { prepare } = await import(${JSON.stringify(new URL("../deploy/selfhost/start/prepare.mjs", import.meta.url).href)});
          await prepare({ env: { SITE_HOST: "a.example" }, paths: ${JSON.stringify(paths)}, say: () => {} }).then(() => console.log("started"), (error) => console.log(error.message));`;
        const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 15_000 });
        assert.equal(result.stdout.trim(), LINES.lockFile(where === "records" ? "records volume" : "socket folder"), `${where}: ${result.error?.code ?? result.stderr}`);
        assert.equal(existsSync(path.join(paths[where], "lock.target")), false);
      }
    }
  });

  test("an earlier name that is not needed is said at each start, and one that is used says to remove it", async (t) => {
    const { paths, said, start } = place(t);
    const again = async (env) => {
      said.length = 0;
      const { lockFiles } = await start(env);
      for (const fd of lockFiles) closeSync(fd);
      return said.filter((line) => line.includes("SITE_HOST_BEFORE"));
    };
    assert.deepEqual(await again({ SITE_HOST: "a.example" }), []);
    assert.deepEqual(await again({ SITE_HOST: "a.example", SITE_HOST_BEFORE: "old.example" }), [LINES.beforeNotNeeded]);
    assert.deepEqual(await again({ SITE_HOST: "a.example", SITE_HOST_BEFORE: "unknown" }), [LINES.beforeNotNeeded]);
    assert.deepEqual(await again({ SITE_HOST: "a.example" }), []);
    assert.deepEqual(await again({ SITE_HOST: "b.example", SITE_HOST_BEFORE: "a.example" }), [LINES.renamed("a.example", "b.example")]);
    rmSync(path.join(paths.records, "installation.json"));
    writeFileSync(path.join(paths.records, "do", "x"), "");
    assert.deepEqual(await again({ SITE_HOST: "b.example", SITE_HOST_BEFORE: "unknown" }), [LINES.adopted("b.example")]);
    for (const line of [LINES.renamed("a", "b"), LINES.adopted("b")]) assert.ok(line.endsWith("Now remove SITE_HOST_BEFORE."), line);
    assert.equal(readSettings({ SITE_HOST: "Unknown" }).setting, "SITE_HOST");
  });

  test("an earlier name on a volume without records is refused, with nothing made but the lock", async (t) => {
    // Also what a first start cut off before its record leaves behind.
    for (const cutOff of [false, true]) {
      for (const before of ["old.example", "unknown"]) {
        const { paths, said, start } = place(t);
        if (cutOff) {
          mkdirSync(path.join(paths.records, "do"));
          writeFileSync(path.join(paths.records, "installation.json.new"), "{");
        }
        const held = readdirSync(paths.records);
        await assert.rejects(start({ SITE_HOST: "a.example", SITE_HOST_BEFORE: before }), refused(LINES.records.no_records_here("a.example", before)));
        assert.deepEqual(readdirSync(paths.records).sort(), [...new Set([...held, "lock"])].sort());
        assert.deepEqual(said, []);
      }
    }
    const line = LINES.records.no_records_here("a.example", "old.example");
    for (const words of ["No records of old.example are here", "nothing was changed", "docker compose down", "COMPOSE_PROJECT_NAME", "For a new installation, remove SITE_HOST_BEFORE"]) {
      assert.ok(line.includes(words), words);
    }
    // Without the earlier name, the same cut-off volume starts: nobody is locked out.
    const { paths, said, start } = place(t);
    mkdirSync(path.join(paths.records, "do"));
    const { lockFiles } = await start({ SITE_HOST: "a.example", DEPLOYMENT_KEY: KEY });
    for (const fd of lockFiles) closeSync(fd);
    assert.deepEqual(said, [LINES.newInstallation("a.example")]);
  });

  test("records that are empty are said to be, unless set-up was completed on them", async (t) => {
    const { paths, said, start } = place(t);
    writeFileSync(path.join(paths.records, "installation.json"), '{"host":"a.example"}\n');
    const again = async () => {
      said.length = 0;
      const answer = await start({ SITE_HOST: "a.example", DEPLOYMENT_KEY: KEY });
      for (const fd of answer.lockFiles) closeSync(fd);
      return answer;
    };
    assert.equal((await again()).setUpCompleted, false);
    assert.deepEqual(said, [LINES.emptyRecords("a.example")], "do/ is not there");
    await again();
    assert.deepEqual(said, [LINES.emptyRecords("a.example")], "do/ is empty");
    writeFileSync(path.join(paths.records, "do", "x"), "");
    await again();
    assert.deepEqual(said, []);
    noteSetUp(paths.records, "a.example");
    assert.equal((await again()).setUpCompleted, true);
    assert.deepEqual(said, []);
  });

  test("records that lie beside do/ are never adopted, and nothing on the volume changes", async (t) => {
    for (const [makeFolder, env] of [
      [false, { SITE_HOST: "a.example" }],
      [false, { SITE_HOST: "a.example", SITE_HOST_BEFORE: "unknown" }],
      [true, { SITE_HOST: "a.example", SITE_HOST_BEFORE: "unknown" }],
    ]) {
      // A start of its own each time: here a refused one keeps its lock until the test's process ends.
      const { paths, start } = place(t);
      mkdirSync(path.join(paths.records, "site-studio-installation"));
      writeFileSync(path.join(paths.records, "site-studio-installation", "records.sqlite"), "the records");
      writeFileSync(path.join(paths.records, "lock"), "");
      if (makeFolder) mkdirSync(path.join(paths.records, "do"));
      const before = snapshot(paths.records);
      await assert.rejects(start(env), refused(LINES.records.records_outside_folder()));
      assert.deepEqual(snapshot(paths.records), before);
    }
    assert.match(LINES.records.records_outside_folder(), /do\/.*move it into do\/ while no server runs.*new volume/);
  });

  test("set-up was completed and do/ is empty or gone: refused before the runtime, with nothing made", async (t) => {
    for (const [makeFolder, env] of [
      [false, { SITE_HOST: "a.example" }],
      [true, { SITE_HOST: "a.example" }],
      [false, { SITE_HOST: "b.example", SITE_HOST_BEFORE: "a.example" }],
    ]) {
      const { paths, said, start } = place(t);
      writeFileSync(path.join(paths.records, "installation.json"), '{"host":"a.example","setUp":true}\n');
      writeFileSync(path.join(paths.records, "lock"), "");
      if (makeFolder) mkdirSync(path.join(paths.records, "do"));
      const before = snapshot(paths.records);
      await assert.rejects(start(env), refused(LINES.records_missing));
      assert.deepEqual(snapshot(paths.records), before);
      assert.deepEqual(said, []);
    }
    assert.match(LINES.records_missing, /copy the volume as it is.*opening damaged records can change them/);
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
  const at = (name, run, code, completed = false, noteSaid = false) => ({ name, run, code: code ?? null, completed, noteSaid });
  const events = {
    "answer open": { type: "answer", open: true },
    "answer closed": { type: "answer", open: false },
    deadline: { type: "deadline" },
    "exited cleanly": { type: "exited", clean: true },
    "exited badly": { type: "exited", clean: false },
    stop: { type: "stop" },
    "stop-overdue": { type: "stop-overdue" },
    begin: { type: "begin" },
    noted: { type: "noted" },
    "note-failed": { type: "note-failed", code: "ENOSPC" },
    retry: { type: "retry" },
  };
  const states = {
    new: at("new", 0),
    asking: at("asking", 1),
    "asking, completed": at("asking", 1, null, true),
    restarting: at("restarting", 1),
    arming: at("arming", 2),
    waiting: at("waiting", 2),
    noting: at("noting", 2),
    "noting, said": at("noting", 2, null, false, true),
    serving: at("serving", 2, null, true),
    stopping: at("stopping", 2, 0),
    "stopping after a failure": at("stopping", 2, 1),
    ended: at("ended", 2, 0),
  };
  /** Events that are not of one runtime. */
  const unnumbered = ["stop", "begin", "noted", "note-failed", "retry"];
  const short = ({ state, actions }) =>
    `${state.name}${state.name === "stopping" || state.name === "ended" ? ` ${state.code}` : ""}${state.run ? ` run ${state.run}` : ""}: ${actions.map((a) => [a.do, a.line, a.detail, a.withCode === true ? "with-code" : undefined, a.do === "end" ? a.code : undefined].filter((v) => v !== undefined).join(" ")).join(", ")}`;

  // Every cell that does something. All others change nothing and do nothing.
  const asking = {
    deadline: "stopping 1 run 1: undecide, say no_answer, stop",
    "exited cleanly": "ended 1 run 1: undecide, say ended_before_answer, end 1",
    "exited badly": "ended 1 run 1: undecide, say ended_before_answer, end 1",
    stop: "stopping 0 run 1: undecide, stop",
  };
  const running = {
      "exited cleanly": "ended 1 run 2: undecide, say ended_by_itself, end 1",
      "exited badly": "ended 1 run 2: undecide, say ended_by_itself, end 1",
      stop: "stopping 0 run 2: undecide, stop",
    };
  const cells = {
    new: { begin: "asking run 1: start", stop: "ended 0: undecide, end 0" },
    asking: { ...asking, "answer open": "restarting run 1: stop", "answer closed": "noting run 1: say closed, note, decided" },
    "asking, completed": { ...asking, "answer open": "stopping 1 run 1: undecide, say records_missing, stop", "answer closed": "serving run 1: say closed, decided" },
    restarting: {
      "exited cleanly": "arming run 2: start with-code",
      "exited badly": "arming run 2: start with-code",
      stop: "stopping 0 run 1: ",
      "stop-overdue": "stopping 1 run 1: say would_not_stop, kill",
    },
    arming: {
      "answer open": "waiting run 2: print-code, watch, decided",
      "answer closed": "noting run 2: say closed, note, decided",
      deadline: "stopping 1 run 2: undecide, say no_answer, stop",
      "exited cleanly": "ended 1 run 2: undecide, say ended_before_answer, end 1",
      "exited badly": "ended 1 run 2: undecide, say ended_before_answer, end 1",
      stop: "stopping 0 run 2: undecide, stop",
    },
    waiting: { ...running, "answer closed": "noting run 2: note" },
    noting: { ...running, noted: "serving run 2: ", "note-failed": "noting run 2: say note_failed ENOSPC, retry", retry: "noting run 2: note" },
    "noting, said": { ...running, noted: "serving run 2: ", "note-failed": "noting run 2: retry", retry: "noting run 2: note" },
    serving: running,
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
        const run = unnumbered.includes(event.type) ? {} : { run: state.run };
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

  test("a note that was written is remembered, and one that failed is tried until it is", () => {
    const noted = step(states.noting, { type: "noted" }).state;
    assert.equal(noted.completed, true);
    const failed = step(states.noting, { type: "note-failed", code: "EIO" }).state;
    assert.equal(step(failed, { type: "retry" }).state.name, "noting");
  });

  test("every line the table says is one the start has", () => {
    const said = Object.values(states).flatMap((state) => Object.values(events).flatMap((event) => step(state, { ...event, run: unnumbered.includes(event.type) ? undefined : state.run }).actions));
    const names = said.filter((action) => action.do === "say").map((action) => action.line);
    assert.ok(names.length > 5);
    for (const name of names) assert.ok(["string", "function"].includes(typeof LINES[name]), name);
  });
});

/** A stand-in's state route on `socket`, answering as `answers()` says; null answers nothing. */
function stateRoute(socket, answers, asked = () => {}) {
  const server = createServer((request, response) => {
    const answer = answers();
    if (answer === null) return;
    asked();
    response.writeHead(answer.status ?? 200, { "content-type": "application/json" });
    response.end(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body));
  });
  server.listen(socket);
  return server;
}

/**
 * The start driven with a stand-in for the runtime: an HTTP server on a socket that answers the state route as
 * `answers(run)` says. `log` holds what happened, in order. The code itself is never put in it.
 */
function driven(t, answers, { timing, exitsOnStop = true, setUpCompleted = false, noteSetUp = () => {} } = {}) {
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
      const server = stateRoute(
        socket,
        () => answers(run),
        () => log.push(`asked ${run}`),
      );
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
    setUpCompleted,
    noteSetUp: () => {
      noteSetUp();
      log.push("noted");
    },
    decided: () => log.push("decided"),
    undecide: () => {},
    // Long, so that a busy machine ends no start early; a test about a limit sets a short one.
    timing: { answerMs: 3000, pollMs: 10, pollMaxMs: 100, watchMs: 20, stopMs: 10_000, ...timing },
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
    assert.deepEqual(order(run.log).slice(0, 8), ["start 1 without a code", "asked 1", "stop 1", "make code", "start 2 with a code", "asked 2", "print code", "decided"]);
    assert.deepEqual(run.printed, [run.runtimes[1].code]);
    run.supervisor.stop();
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
    assert.equal(run.log.filter((entry) => entry === "stop 2").length, 1, "a second stop does nothing");
  });

  test("set-up closed: one runtime, no code made or printed, and it goes on serving", async (t) => {
    const run = driven(t, () => CLOSED);
    await run.until("decided");
    await run.until("noted");
    assert.deepEqual(order(run.log), ["start 1 without a code", "asked 1", "say closed", "noted", "decided"]);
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

  test("set-up completed while serving: noted once, after some asks", async (t) => {
    let answer = OPEN;
    const run = driven(t, () => answer);
    await run.until("decided");
    const asks = () => run.log.filter((entry) => entry === "asked 2").length;
    for (let tries = 0; tries < 500 && asks() < 4; tries += 1) await new Promise((next) => setTimeout(next, 10));
    assert.ok(asks() >= 4, "it asks on while set-up is open");
    assert.ok(!run.log.includes("noted"));
    answer = CLOSED;
    await run.until("noted");
    const then = asks();
    await new Promise((next) => setTimeout(next, 150));
    assert.equal(asks(), then, "and no longer once it is noted");
    assert.equal(run.log.filter((entry) => entry === "noted").length, 1);
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
  });

  test("a note that cannot be written is said once and tried again, and the server goes on", async (t) => {
    let tries = 0;
    const run = driven(t, () => CLOSED, {
      noteSetUp: () => {
        tries += 1;
        if (tries < 4) throw Object.assign(new Error("full"), { code: "ENOSPC" });
      },
    });
    await run.until("noted");
    assert.equal(tries, 4);
    assert.deepEqual(run.log.filter((entry) => entry.startsWith("say")), ["say closed", "say note_failed ENOSPC"]);
    assert.ok(!run.log.some((entry) => entry.startsWith("stop")));
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
  });

  test("set-up was completed and the runtime says open: exit 1, no code", async (t) => {
    const run = driven(t, () => OPEN, { setUpCompleted: true });
    assert.equal(await run.ended(), 1);
    assert.ok(run.log.includes("say records_missing") && run.log.includes("stop 1"), run.log.join(", "));
    assert.ok(!run.log.includes("make code") && !run.log.includes("noted"));
    assert.deepEqual(run.printed, []);
  });

  test("a route that keeps failing is asked less and less often", async (t) => {
    const run = driven(t, () => ({ status: 500, body: {} }), { timing: { answerMs: 1500, pollMaxMs: 2000 } });
    assert.equal(await run.ended(), 1);
    const asks = run.log.filter((entry) => entry === "asked 1").length;
    assert.ok(asks >= 3 && asks <= 10, `asked ${asks} times`);
  });

  test("while set-up is open, only the word closed is noted", async (t) => {
    let answer = OPEN;
    let asks = 0;
    const run = driven(t, () => ((asks += 1), answer));
    await run.until("decided");
    for (const other of [null, { status: 500, body: { state: "closed" } }, { body: { state: "closed", more: true } }]) {
      answer = other;
      const from = asks;
      for (let tries = 0; tries < 500 && asks < from + 3; tries += 1) await new Promise((next) => setTimeout(next, 10));
      assert.ok(asks >= from + 3, "it asks on");
      assert.ok(!run.log.includes("noted"), JSON.stringify(other));
    }
    run.supervisor.stop();
    assert.equal(await run.ended(), 0);
  });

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

/** Runs `run.mjs` itself on folders of its own, with a stand-in for the runtime that answers as `answer()` says. */
function whole(t, at, answer, env = {}) {
  const said = [];
  const servers = new Set();
  let locks = [];
  const started = runStart({
    env: { SITE_HOST: "a.example", DEPLOYMENT_KEY: KEY, ...env },
    paths: at.paths,
    say: (line) => said.push(line),
    startRuntime: ({ lockFiles }) => {
      assert.equal(lockFiles.length, 3);
      locks = lockFiles;
      let end;
      const exited = new Promise((resolve) => (end = resolve));
      rmSync(at.paths.socket, { force: true });
      const server = stateRoute(at.paths.socket, answer);
      servers.add(server);
      const close = () => {
        if (!servers.delete(server)) return;
        server.closeAllConnections();
        server.close(() => end({ clean: true }));
      };
      return { exited, stop: close, kill: close };
    },
    timing: { pollMs: 10, watchMs: 20 },
  });
  t.after(() => started.stop());
  const until = async (what, reached) => {
    for (let tries = 0; tries < 500; tries += 1) {
      if (reached()) return;
      await new Promise((next) => setTimeout(next, 10));
    }
    assert.fail(`${what} did not happen: ${said.join(" | ")}`);
  };
  // A start in the image ends with its process, and the locks with it; here they are let go by hand.
  const ended = started.done.then((code) => {
    for (const fd of new Set(locks)) closeSync(fd);
    return code;
  });
  /** A start that does not end fails its test rather than hangs the run. */
  const exitCode = () => {
    let timer;
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`the start did not end: ${said.join(" | ")}`)), 15_000)));
    return Promise.race([ended, late]).finally(() => clearTimeout(timer));
  };
  return { stop: started.stop, exitCode, said, until };
}

describe("a whole start", { skip: noFlock }, () => {
  test("set-up is noted while serving, and a later start that hears open gives no code", async (t) => {
    const at = place(t);
    const record = () => readFileSync(path.join(at.paths.records, "installation.json"), "utf8");
    let answer = OPEN;
    const first = whole(t, at, () => answer);
    await first.until("the mark", () => existsSync(at.paths.decided));
    assert.equal(first.said.filter((line) => line.startsWith("Set-up code: ")).length, 1);
    assert.equal(record(), '{"host":"a.example"}\n');
    answer = CLOSED;
    await first.until("the note", () => record() === '{"host":"a.example","setUp":true}\n');
    first.stop();
    assert.equal(await first.exitCode(), 0);
    assert.equal(existsSync(at.paths.decided), false, "the mark is removed at the stop");

    // Something is left in do/, so that only the runtime can tell.
    writeFileSync(path.join(at.paths.records, "do", "left"), "");
    const lost = whole(t, { paths: at.paths }, () => OPEN);
    assert.equal(await lost.exitCode(), 1);
    assert.deepEqual(lost.said, [LINES.records_missing]);
    assert.equal(record(), '{"host":"a.example","setUp":true}\n');
    assert.match(LINES.records_missing, /records are missing.*nothing was given out.*-wal.*new volume/);
  });

  test("the code's lines name the address with its port where that is not 443", async (t) => {
    const started = whole(t, place(t), () => OPEN, { HTTPS_PORT: "9443" });
    await started.until("the code", () => started.said.some((line) => line.startsWith("Set-up code: ")));
    assert.match(started.said.find((line) => line.startsWith("Set-up code: ")), /Open https:\/\/a\.example:9443 and enter/);
    started.stop();
    assert.equal(await started.exitCode(), 0);
  });

  test("a start that hears closed notes it", async (t) => {
    const at = place(t);
    const started = whole(t, at, () => CLOSED);
    await started.until("the note", () => {
      const record = path.join(at.paths.records, "installation.json");
      return existsSync(record) && readFileSync(record, "utf8").includes('"setUp":true');
    });
    started.stop();
    assert.equal(await started.exitCode(), 0);
  });

  test("a mark left by an earlier start is removed before anything else", async (t) => {
    const at = place(t);
    writeFileSync(at.paths.decided, "");
    const started = runStart({ env: {}, paths: at.paths, say: () => {} });
    assert.equal(await started.done, 1);
    assert.equal(existsSync(at.paths.decided), false);
  });
});

test("the last line is not lost at the exit, though the output is full", { skip: process.platform !== "linux" && "pipes are written at once elsewhere" }, async () => {
  const fill = `data:text/javascript,process.stdout.write("x".repeat(${4 * 1024 * 1024}) + String.fromCharCode(10))`;
  const child = spawn(process.execPath, ["--import", fill, fileURLToPath(new URL("../deploy/selfhost/start.mjs", import.meta.url))], { env: {}, stdio: ["ignore", "pipe", "ignore"] });
  const status = new Promise((resolve) => child.once("exit", resolve));
  // Read late, so that the pipe is full when the start ends.
  await new Promise((next) => setTimeout(next, 500));
  let text = "";
  for await (const chunk of child.stdout) text += chunk;
  assert.equal(await status, 1);
  assert.ok(text.endsWith(`${LINES.setting("SITE_HOST", readSettings({}).problem)}\n`), `the last line is missing; ${text.length} characters came`);
});

/**
 * The start with the pauses of the image and a clock that the test moves. `answer()` and `note()` are called in
 * place; `times` holds the clock's time of each call.
 */
async function clocked(t, { answer, note = () => {} }, milliseconds) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let now = 0;
  const times = { asks: [], notes: [] };
  const supervisor = supervise({
    startRuntime: () => {
      let end;
      const exited = new Promise((resolve) => (end = resolve));
      return { exited, stop: () => end({ clean: true }), kill: () => end({ clean: false }) };
    },
    askState: async () => (times.asks.push(now), answer()),
    makeCode: () => "",
    printCode: () => {},
    say: () => {},
    decided: () => {},
    undecide: () => {},
    noteSetUp: () => (times.notes.push(now), note()),
  });
  supervisor.begin();
  const settle = () => new Promise((next) => setImmediate(next));
  await settle();
  // Every pause is a whole number of these steps.
  for (; now < milliseconds; await settle()) {
    now += 50;
    t.mock.timers.tick(50);
  }
  supervisor.stop();
  return times;
}

const gaps = (times) => times.slice(1).map((time, index) => time - times[index]);

describe("the pauses, on a clock of the test's own", () => {
  test("a route without an answer: the pause doubles from 50 ms and stays at 2 seconds", async (t) => {
    const { asks } = await clocked(t, { answer: () => null }, 12_000);
    assert.deepEqual(gaps(asks), [50, 100, 200, 400, 800, 1600, 2000, 2000, 2000, 2000]);
  });

  test("while set-up is open it asks every 5 seconds", async (t) => {
    const { asks, notes } = await clocked(t, { answer: () => "open" }, 26_000);
    // The first two are the two runtimes' first answers.
    assert.deepEqual(gaps(asks.slice(1)), [5000, 5000, 5000, 5000, 5000]);
    assert.deepEqual(notes, []);
  });

  test("a note that fails is tried again every 5 seconds", async (t) => {
    const full = () => {
      throw Object.assign(new Error("full"), { code: "ENOSPC" });
    };
    const { notes } = await clocked(t, { answer: () => "closed", note: full }, 26_000);
    assert.deepEqual(gaps(notes), [5000, 5000, 5000, 5000, 5000]);
  });
});
