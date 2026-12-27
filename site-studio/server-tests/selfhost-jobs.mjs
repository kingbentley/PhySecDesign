#!/usr/bin/env node
// The check of background jobs self-hosted (story 12.1): `npm run smoke:selfhost-jobs`. It needs no build and
// takes a little over three minutes, which is the time the jobs themselves wait.
//
// It starts workerd with a test-only store built on the app's `ObjectBase` (selfhost-jobs-store.ts), with the
// compatibility date and flags of the delivered configuration, and schedules a job that always fails and one due
// half a second after it. What it shows:
// - the second job runs on time;
// - the first is tried again 1 minute after its first failure and 2 minutes after its second;
// - each run happens once, and the log has one line for each failure, without the error's text.
// Nothing calls the store while it waits, so the runtime may put it away and start it again by its own alarm; the
// output says how many starts there were.
//
// Nothing leaves this machine. The bundle, the configuration and the storage stand in a temporary folder that is
// deleted at the end, after a failure and after Ctrl+C.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import * as workerd from "workerd";

// The workerd package is CommonJS; its binary path is the `default` export of module.exports.
const workerdBinary = typeof workerd.default === "string" ? workerd.default : workerd.default.default;
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

const MINUTE = 60_000;
/** How late a run may be. An alarm never fires early. */
const LATE_MS = 5_000;

class CheckFailure extends Error {}
function fail(message) {
  throw new CheckFailure(message);
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const folder = mkdtempSync(path.join(tmpdir(), "site-studio-smoke-"));
let child = null;
let ended = null;
let output = "";
let errors = "";
process.once("exit", () => {
  child?.kill("SIGKILL");
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    console.error("A temporary folder could not be removed.");
    process.exitCode ||= 1;
  }
});
for (const name of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) process.on(name, () => process.exit(130));

try {
  await check();
  console.log("Self-hosted jobs check passed.");
} catch (error) {
  console.error(`Self-hosted jobs check failed: ${error instanceof CheckFailure ? error.message : error?.stack ?? error}`);
  process.exitCode = 1;
} finally {
  await stop();
}

async function check() {
  const { version } = JSON.parse(readFileSync(path.join(root, "node_modules", "workerd", "package.json"), "utf8"));
  console.log(`Self-hosted jobs check on ${process.platform} ${process.arch}, workerd ${version}.`);
  await bundle();
  const base = await start();

  const due = await (await fetch(`${base}/start`, { method: "POST" })).json();
  // Two runs of the job that fails, then the third, 1 and 2 minutes after them; nothing is asked meanwhile.
  await delay(2_000 + 3 * MINUTE);
  const deadline = Date.now() + 4 * LATE_MS;
  while (failureLines().length < 3 && Date.now() < deadline) {
    if (ended !== null) fail(`workerd ended (${ended}).`);
    await delay(250);
  }
  // Time for a run too many, were one set.
  await delay(1_000);
  const { runs, scheduled } = await (await fetch(`${base}/runs`)).json();

  const works = runs.filter(({ kind }) => kind === "works").map(({ at }) => at);
  const fails = runs.filter(({ kind }) => kind === "always_fails").map(({ at }) => at);
  const seconds = (ms) => `${(ms / 1000).toFixed(3)} s`;
  if (works.length !== 1) fail(`the job that works ran ${works.length} times, not once.`);
  if (fails.length !== 3) fail(`the job that always fails ran ${fails.length} times, not 3.`);
  for (const [what, took, expected] of [
    ["the job that always fails, after it was due", fails[0] - due.fails, 0],
    ["the job due 0.5 s later, after it was due", works[0] - due.works, 0],
    ["the first new try, after the first failure", fails[1] - fails[0], MINUTE],
    ["the second new try, after the second failure", fails[2] - fails[1], 2 * MINUTE],
  ]) {
    if (took < expected || took > expected + LATE_MS) fail(`${what}: ${seconds(took)}, not ${seconds(expected)} to ${seconds(expected + LATE_MS)}.`);
    console.log(`ok: ${what}: ${seconds(took)}`);
  }
  const [next, ...others] = scheduled;
  if (others.length > 0 || next?.kind !== "always_fails") fail("the schedule does not hold the job that fails alone.");
  const wait = next.dueAt - fails[2];
  if (wait < 4 * MINUTE || wait > 4 * MINUTE + LATE_MS) fail(`the next try is ${seconds(wait)} after the third failure, not 4 minutes.`);
  console.log(`ok: the next try is set ${seconds(wait)} after the third failure`);

  const lines = failureLines();
  if (JSON.stringify(lines.map(({ kind, failures }) => [kind, failures])) !== JSON.stringify([1, 2, 3].map((count) => ["always_fails", count]))) {
    fail(`the log has ${lines.length} lines for the failures, or they do not count 1, 2, 3.`);
  }
  if ((output + errors).includes("PLANTED-ERROR-TEXT")) fail("the log holds the error's text.");
  console.log("ok: one log line for each failure, counting 1, 2, 3, without the error's text");
  console.log(`the store was started ${new Set(runs.map((run) => run.start_id)).size} times for its ${runs.length} runs`);
}

/** The log's lines about a failed job, parsed. */
function failureLines() {
  return output.split(/\r?\n/).flatMap((line) => {
    try {
      const value = JSON.parse(line);
      return value?.event === "alarm_work_failed" ? [value] : [];
    } catch {
      return [];
    }
  });
}

/** Bundles the test-only store with the app's own base, outside the app's build. */
async function bundle() {
  const { version } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  await build({
    configFile: false,
    root,
    logLevel: "error",
    publicDir: false,
    define: { __SITE_STUDIO_RELEASE__: JSON.stringify(version) },
    build: {
      outDir: folder,
      emptyOutDir: false,
      target: "es2023",
      minify: false,
      lib: { entry: path.join(here, "selfhost-jobs-store.ts"), formats: ["es"], fileName: () => "index.js" },
      rollupOptions: { external: [/^cloudflare:/, /^node:/] },
    },
  });
}

/** Starts workerd on a free port and answers its address once it answers. */
async function start() {
  const delivered = readFileSync(path.join(root, "deploy", "selfhost", "config.capnp"), "utf8");
  const compatibility = [/^\s*compatibilityDate = ".*",$/m, /^\s*compatibilityFlags = \[.*\],$/m].map((line) => {
    const found = line.exec(delivered.replaceAll("\r\n", "\n"))?.[0];
    return found ?? fail("config.capnp does not give a compatibility date and flags.");
  });
  const port = await freePort();
  mkdirSync(path.join(folder, "do"));
  writeFileSync(
    path.join(folder, "jobs.capnp"),
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [(name = "main", worker = .jobs), (name = "do-storage", disk = (writable = true))],
  sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "main")],
);
const jobs :Workerd.Worker = (
  modules = [(name = "index.js", esModule = embed "index.js")],
${compatibility.join("\n")}
  bindings = [(name = "JOBS", durableObjectNamespace = "JobsStore")],
  durableObjectNamespaces = [(className = "JobsStore", uniqueKey = "jobs-check", enableSql = true)],
  durableObjectStorage = (localDisk = "do-storage"),
);
`,
  );
  child = spawn(workerdBinary, ["serve", path.join(folder, "jobs.capnp"), "--directory-path", `do-storage=${path.join(folder, "do")}`], {
    cwd: folder,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.setEncoding("utf8").on("data", (chunk) => (output += chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk) => (errors += chunk));
  child.once("close", (code, signal) => (ended = signal ?? `exit code ${code}`));
  child.once("error", (error) => (ended = `start error ${error?.code ?? "unknown"}`));

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (ended !== null) fail(`workerd ended before it answered (${ended}).\n${errors}`);
    try {
      await (await fetch(`${base}/ready`, { signal: AbortSignal.timeout(1_000) })).text();
      return base;
    } catch {
      await delay(100);
    }
  }
  return fail("workerd did not answer within 20 seconds.");
}

async function stop() {
  if (child === null || ended !== null) return;
  const closed = new Promise((resolve) => child.once("close", resolve));
  child.kill("SIGTERM");
  await Promise.race([closed, delay(5_000).then(() => child.kill("SIGKILL"))]);
  await closed;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}
