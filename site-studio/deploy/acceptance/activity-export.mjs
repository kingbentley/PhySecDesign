#!/usr/bin/env node
// Story 1.14, spec 6: the deployed 100,000-entry export on Cloudflare (D-17, criterion 17). Run from
// Kevin's workstation with Wrangler signed in to the "PhySec Site Studio" test account, only after
// Kevin's go-ahead for the run, once, in site-studio/:
//
//   node deploy/acceptance/activity-export.mjs --confirm-cloudflare
//
// Without the flag, or with anything else on the command line, it prints its usage line and starts
// nothing. The Worker is always site-studio-test-114; no other name is accepted.
//
// What it does: checks the account (`wrangler whoami`) and that the Worker does not exist, and stops
// before deploying anything otherwise; deploys it with the deploy command, `npm run deploy:cloudflare
// -- --name site-studio-test-114`, whose own build runs with SITE_STUDIO_ACTIVITY_SEED=1, so the
// deployed Worker is an acceptance build with the seed route; completes set-up through the API with
// a generated throwaway administrator; signs in through the API; seeds 100 × 1,000 entries through
// the seed route, never retrying a call (a call that fails stops the run); then, in Playwright
// Chromium against the Worker's address: signs in on the sign-in page, opens Administration's
// Activity, reads the log's size through the `activity` route (paged, 500 a read) just before the
// export, presses Export CSV, waits for the download (up to 15 minutes) and checks its rows equal that
// size, which must be at least 100,000. In a `finally`, also after a failure or an interrupt: deletes
// the Worker and checks it is gone; if either fails, records "Worker left deployed", prints the
// manual delete step and exits non-zero; then rebuilds without SITE_STUDIO_ACTIVITY_SEED, so dist/
// holds no seed build. It writes the record to deploy/acceptance/runs/.
//
// Secrets: the deployment key and the set-up code the deploy prints, the administrator's password
// and the session cookies stay in memory. The deploy's output is piped and read in memory, never
// inherited or echoed. No secret, and not the Worker's address, is printed, written to a file or the
// record, or put on a command line; a line or a record that would hold one, or anything shaped like
// one, is withheld. The downloaded file is saved by Playwright in its own temporary downloads folder,
// read there, then deleted; the browser's profile is temporary too.
//
// Every outside effect is passed in to `runActivityExportAcceptance`, so the whole run can be tried
// against stand-ins (tests/acceptance-activity-export.test.mjs). `main` builds the real effects.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { childEnvironment } from "../../scripts/deploy-cloudflare.mjs";
import {
  KILL_GRACE_MS,
  createDeployCommand as createNamedDeployCommand,
  createSourceRevision,
  createWranglerRunner,
  monotonicNow,
  secretShaped,
  workerOrigin,
} from "./admin-recovery.mjs";
import {
  EXPORT_HEADER,
  EXPORT_LIMIT_MS,
  LEFT_DEPLOYED,
  MIN_ROWS,
  SEED_CALLS,
  SEED_COUNT,
  buildRecordMarkdown,
  buildRunRecord,
  holdsAny,
  yesNo,
} from "./activity-export-record.mjs";
import { ACCOUNT_NAME, AcceptanceError, checkAccount, createBrowser, createFreshConnectionFetch, fixedMessage, isNotFound, killTree, readDeployLines } from "./two-step.mjs";

export { EXPORT_LIMIT_MS, MIN_ROWS, SEED_CALLS, SEED_COUNT };
export const ACCOUNT = ACCOUNT_NAME;
/** The one Worker this run may deploy, use and delete (D-17). */
export const WORKER = "site-studio-test-114";
export const CONFIRM_FLAG = "--confirm-cloudflare";
export const USAGE = `Usage: node deploy/acceptance/activity-export.mjs ${CONFIRM_FLAG} (only with Kevin's go-ahead; deploys and deletes ${WORKER}). Nothing was started.`;
/** The build variable that puts the seed route in a build (vite.config.mjs). */
export const SEED_VARIABLE = "SITE_STUDIO_ACTIVITY_SEED";
export const SEED_PATH = "/api/v1/acceptance/activity-seed";
export const ACTIVITY_PATH = "/api/v1/activity";
export const ADMINISTRATION_ACTIVITY_PAGE = "/administration/activity";
export const ADMIN = Object.freeze({ installationName: "Acceptance 114", name: "Acceptance Administrator", email: "admin-114@example.test" });

export const DEPLOY_TIMEOUT_MS = 10 * 60_000;
export const REBUILD_TIMEOUT_MS = 10 * 60_000;
export const REQUEST_TIMEOUT_MS = 30_000;
/** One seed call appends 1,000 entries in one step; it is given longer than an ordinary request. */
export const SEED_REQUEST_TIMEOUT_MS = 60_000;
/** Each page step before the export (sign-in, opening Activity) is given this long by the driver. */
export const PAGE_STEP_TIMEOUT_MS = 60_000;
/**
 * The run's own limits on each page-driver call, beyond the driver's: whatever the browser does, the
 * run goes on to the clean-up (review of spec 6). Opening the browser and each page step: 3 minutes;
 * the export: its 15 minutes and 2 more; closing the browser: 30 seconds.
 */
export const BROWSER_STEP_LIMIT_MS = 3 * 60_000;
export const EXPORT_STEP_LIMIT_MS = EXPORT_LIMIT_MS + 2 * 60_000;
export const BROWSER_CLOSE_LIMIT_MS = 30_000;
export const SETUP_RETRY_LIMIT_MS = 180_000;
export const RETRY_MS = 5_000;
export const CLEANUP_CONFIRM_TRIES = 3;
export const CLEANUP_CONFIRM_RETRY_MS = 10_000;
/** The size read pages 500 at a time: at most this many reads (500,000 entries). */
export const SIZE_READ_PAGES_MAX = 1000;
const READ_LIMIT = 500;

const iso = (ms) => new Date(ms).toISOString();

class Interrupted extends Error {}

/** What `bounded` answers when a step's time limit passed first. */
const LATE = Symbol("late");

/** A real wait of `ms`, that does not keep the process alive. */
function realWait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms).unref?.());
}

/** The manual delete step, printed when the Worker could not be confirmed gone. */
export const MANUAL_DELETE = `npx wrangler delete --name ${WORKER} (in site-studio/, signed in to "${ACCOUNT_NAME}"), then check it is gone with npx wrangler secret list --name ${WORKER}`;

// ---------------------------------------------------------------------------------------------
// The command line.

/** `{ confirmed: true }` when the command line is exactly the confirmation flag; else `{ error: true }`. */
export function parseRunnerArgs(argv) {
  return Array.isArray(argv) && argv.length === 1 && argv[0] === CONFIRM_FLAG ? { confirmed: true } : { error: true };
}

// ---------------------------------------------------------------------------------------------
// Reading the downloaded file.

/**
 * The records of a CSV file as the export writes it (RFC 4180: CRLF between records, a quoted field
 * may hold commas, doubled quotes and line breaks; a UTF-8 byte-order mark first): whether its first
 * record is the export's header, and how many records follow it. Keeps no record but the header.
 */
export function countCsvRecords(text) {
  let body = String(text ?? "");
  if (body.startsWith("\u{FEFF}")) body = body.slice(1);
  let header = null;
  let records = 0;
  let record = [];
  let field = "";
  let quoted = false;
  let started = false;
  const endRecord = () => {
    record.push(field);
    if (records === 0 && header === null) header = record;
    else records += 1;
    record = [];
    field = "";
    started = false;
  };
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (quoted) {
      if (char === '"') {
        if (body[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    started = true;
    if (char === '"') quoted = true;
    else if (char === ",") {
      record.push(field);
      field = "";
    } else if (char === "\r" && body[index + 1] === "\n") {
      index += 1;
      endRecord();
    } else {
      field += char;
    }
  }
  if (started || record.length > 0 || field !== "") endRecord();
  const isHeader = Array.isArray(header) && header.length === EXPORT_HEADER.length && header.every((cell, index) => cell === EXPORT_HEADER[index]);
  return { header: isHeader, rows: header === null ? 0 : records };
}

// ---------------------------------------------------------------------------------------------
// The run.

/**
 * The whole run with every outside effect injected:
 * - `wrangler(args, { accountId, cleanup })` resolves to `{ code, timedOut, stdout, stderr }`;
 * - `deployCommand(worker, { accountId })` resolves to `{ code, timedOut, lines: [{ stream, text, at }] }`;
 *   its build runs with SITE_STUDIO_ACTIVITY_SEED=1;
 * - `rebuild()` resolves to `{ code, timedOut }`: `npm run build` without SITE_STUDIO_ACTIVITY_SEED;
 * - `openBrowser()` resolves to a page driver: `signIn({ origin, email, password })` → `{ signedIn }`,
 *   `openActivity({ origin })` → `{ opened }`, `exportCsv({ timeoutMs })` → `{ downloaded, timedOut,
 *   header, rows }`, `close()`;
 * - `fetch`, `now` (wall time, for the record's UTC timestamps only), `clock` (monotonic, for every
 *   interval), `sleep`, `print(line)`, `writeRecord(date, text)` (resolves to the file's path), and
 *   optionally `cleanupSleep`, `generatePassword()` and `sourceRevision()`.
 * Resolves to the record (with `exitCode` and `recordFile`).
 */
export async function runActivityExportAcceptance(effects, { signal } = {}) {
  const fx = { generatePassword: () => randomBytes(32).toString("base64url"), wait: realWait, ...effects };
  const { now, sleep, print } = fx;
  const clock = fx.clock ?? monotonicNow;
  const startedAt = iso(now());
  const observed = { startedAt, worker: WORKER, wranglerVersion: "unknown", source: null, account: null, safety: null, deploy: null, setup: null, signIn: null, seed: null, export: null, cleanup: null, rebuild: null, stopped: null, error: null };
  const secrets = [];
  const clients = [];
  const remember = (value) => {
    if (typeof value === "string" && value.length > 0 && !secrets.includes(value)) secrets.push(value);
  };
  const knownSecrets = () => [...secrets, ...clients.map((client) => client.jar.header()).filter(Boolean)];
  const unsafe = (text) => holdsAny(text, knownSecrets()) || secretShaped(text);
  const checkAbort = () => {
    if (signal?.aborted) throw new Interrupted("interrupted");
  };
  // An interrupt, as a promise, so a page-driver call that never settles cannot hold up the clean-up.
  const aborted = new Promise((resolve) => {
    if (signal?.aborted) resolve();
    else signal?.addEventListener("abort", () => resolve(), { once: true });
  });
  /** The step's answer; `LATE` when `ms` passed first; throws `Interrupted` when an interrupt came first. */
  async function bounded(promise, ms) {
    const outcome = await Promise.race([
      Promise.resolve(promise).then((value) => ({ value })),
      aborted.then(() => ({ interrupted: true })),
      fx.wait(ms).then(() => ({ late: true })),
    ]);
    if (outcome.interrupted) throw new Interrupted("interrupted");
    return outcome.late ? LATE : outcome.value;
  }
  function printSafe(line) {
    if (unsafe(line)) {
      print("A line was withheld: it would have held a secret value.");
      observed.error = observed.error ?? "a printed line would have held a secret value";
      return;
    }
    print(line);
  }

  // The commit the run is made from and whether the checkout had local changes, read locally first.
  try {
    observed.source = fx.sourceRevision ? await fx.sourceRevision() : null;
  } catch {
    observed.source = null;
  }
  try {
    const version = await fx.wrangler(["--version"], { accountId: null });
    const match = version.code === 0 ? /(?:^|\s)v?(\d{1,3}\.\d{1,3}\.\d{1,4})(?:\s|$)/m.exec(String(version.stdout ?? "")) : null;
    if (match) observed.wranglerVersion = match[1];
  } catch {
    // Recorded as unknown.
  }

  // Safety, before anything is deployed. Nothing is deleted or built when it stops here.
  let who = null;
  try {
    who = await fx.wrangler(["whoami", "--json"], { accountId: null });
  } catch {
    who = null;
  }
  const account = checkAccount(who);
  observed.account = account.record;
  if (signal?.aborted) {
    observed.stopped = "interrupted: nothing deployed";
    printSafe("Interrupted before anything was deployed.");
    return finish();
  }
  printSafe(`Run started at ${startedAt} on ${WORKER} (Wrangler ${observed.wranglerVersion}). Account check: ${account.ok ? "pass" : "FAIL"}.`);
  if (!account.ok) {
    observed.stopped = "wrong account, or the account check failed: nothing deployed";
    printSafe(`Stopped: the signed-in Wrangler account is not only "${ACCOUNT}", or it could not be checked. Nothing was deployed.`);
    return finish();
  }
  const accountId = account.id;
  const wrangler = (args, options = {}) => fx.wrangler(args, { ...options, accountId });
  const listSecrets = (options = {}) => wrangler(["secret", "list", "--name", WORKER, "--format", "json"], options);
  let listing;
  try {
    listing = await listSecrets();
  } catch {
    listing = { code: null, timedOut: false, stdout: "", stderr: "" };
  }
  observed.safety = { notFound: yesNo(isNotFound(listing, WORKER)), exitCode: listing.code };
  if (signal?.aborted) {
    observed.stopped = "interrupted: nothing deployed";
    printSafe("Interrupted before anything was deployed.");
    return finish();
  }
  printSafe(`Safety listing at ${iso(now())}: ${observed.safety.notFound === "yes" ? "pass" : "FAIL"} (exit ${listing.code}).`);
  if (observed.safety.notFound !== "yes") {
    observed.stopped = "Worker name in use, or its listing failed: nothing deployed";
    printSafe(`Stopped: ${WORKER} is already in use, or its listing failed. Nothing was deployed, deleted or built.`);
    return finish();
  }

  // From here a seed build may exist (the deploy command builds first), so the rebuild always runs.
  let browser = null;
  try {
    await runAll();
  } catch (error) {
    if (error instanceof Interrupted || signal?.aborted) {
      observed.stopped = observed.stopped ?? "interrupted";
      printSafe("Interrupted: cleaning up.");
    } else {
      observed.error = fixedMessage(error);
      observed.stopped = observed.stopped ?? "unexpected error";
      printSafe(`The run met an unexpected error (${observed.error}); cleaning up.`);
    }
  } finally {
    // The Worker first: nothing the browser does can hold up its delete (review of spec 6).
    await cleanup();
    if (browser) {
      try {
        await Promise.race([Promise.resolve(browser.close()).catch(() => {}), fx.wait(BROWSER_CLOSE_LIMIT_MS)]);
      } catch {
        // The browser is gone either way.
      }
    }
    await rebuildWithoutSeed();
  }
  return finish();

  async function finish() {
    // An interrupt that came after the last step checked for one still fails the run.
    if (signal?.aborted && !observed.stopped) {
      observed.stopped = "interrupted";
      printSafe("Interrupted: the run does not count.");
    }
    observed.finishedAt = iso(now());
    let record = buildRunRecord(observed);
    let text = buildRecordMarkdown(observed);
    if (unsafe(JSON.stringify(record)) || unsafe(text)) {
      print("The record was withheld: it would have held a secret value.");
      record = buildRunRecord({ startedAt: observed.startedAt, finishedAt: observed.finishedAt, worker: WORKER, stopped: "record withheld: it would have held a secret value", cleanup: observed.cleanup, rebuild: observed.rebuild });
      text = buildRecordMarkdown(record);
      // Even the reduced record is checked: when it too would hold the value, a fixed text is written.
      if (unsafe(JSON.stringify(record)) || unsafe(text)) {
        const left = Boolean(record.cleanup && !record.cleanup.pass);
        record = { startedAt: observed.startedAt, finishedAt: observed.finishedAt, stopped: "record withheld: it would have held a secret value", cleanup: record.cleanup, exitCode: 1, result: "fail" };
        text = `# The activity export on Cloudflare: run record\n\nThe record was withheld: it would have held a secret value. Result: FAIL.${left ? ` ${LEFT_DEPLOYED}: delete it by hand.` : ""}\n`;
      }
    }
    let recordFile = null;
    try {
      recordFile = await fx.writeRecord(record.startedAt.slice(0, 10), text);
      print(`Record written to ${recordFile}.`);
    } catch {
      print("The record could not be written.");
    }
    const exitCode = recordFile ? record.exitCode : 1;
    print(`Result: ${exitCode === 0 ? "PASS" : "FAIL"}.`);
    return { ...record, exitCode, result: exitCode === 0 ? "pass" : "fail", recordFile };
  }

  async function cleanup() {
    let deleteExit = null;
    let confirmedGone = false;
    try {
      const deleted = await wrangler(["delete", "--name", WORKER, "--force"], { cleanup: true });
      deleteExit = deleted.code;
    } catch {
      deleteExit = "failed to run";
    }
    for (let tryNumber = 1; tryNumber <= CLEANUP_CONFIRM_TRIES; tryNumber += 1) {
      try {
        if (isNotFound(await listSecrets({ cleanup: true }), WORKER)) {
          confirmedGone = true;
          break;
        }
      } catch {
        // Counted as not confirmed.
      }
      if (tryNumber < CLEANUP_CONFIRM_TRIES) await (fx.cleanupSleep ?? sleep)(CLEANUP_CONFIRM_RETRY_MS).catch(() => {});
    }
    observed.cleanup = { deleteExit, confirmedGone: yesNo(confirmedGone) };
    printSafe(`Clean-up at ${iso(now())}: delete exit ${deleteExit}, Worker gone: ${yesNo(confirmedGone)}.`);
    if (!confirmedGone) {
      // Fixed text only, so it is printed as it is and never withheld (review of spec 6).
      print(`${LEFT_DEPLOYED}: ${WORKER} could not be confirmed deleted. Delete it by hand: ${MANUAL_DELETE}.`);
    }
  }

  async function rebuildWithoutSeed() {
    printSafe(`Rebuilding without ${SEED_VARIABLE}, so dist/ holds no seed build.`);
    let rebuilt;
    try {
      rebuilt = await fx.rebuild();
    } catch {
      rebuilt = { code: null, timedOut: false };
    }
    const seedInDist = rebuilt.seedInDist === false ? "no" : rebuilt.seedInDist === true ? "yes" : "unknown";
    observed.rebuild = { exitCode: rebuilt.code, timedOut: yesNo(rebuilt.timedOut), seedInDist };
    const pass = rebuilt.code === 0 && !rebuilt.timedOut && seedInDist === "no";
    printSafe(`Rebuild at ${iso(now())}: exit ${rebuilt.code}, timed out ${yesNo(rebuilt.timedOut)}, seed route in dist/worker/: ${seedInDist}.`);
    if (!pass) printSafe(`The rebuild failed: dist/ may still hold the seed build. Run npm run build in site-studio/ before anything else uses dist/.`);
  }

  async function runAll() {
    // The deploy: `npm run deploy:cloudflare -- --name site-studio-test-114`, built with the seed's
    // variable, its output read in memory.
    checkAbort();
    const deployed = await fx.deployCommand(WORKER, { accountId });
    const out = readDeployLines(deployed.lines ?? []);
    remember(out.key);
    remember(out.setupCode);
    const origin = workerOrigin(out.address, WORKER);
    remember(origin);
    remember(out.address);
    observed.deploy = {
      exitCode: deployed.code,
      timedOut: yesNo(deployed.timedOut),
      setupCodeLines: out.setupCodeLines,
      deploymentKeyLines: out.keyLines,
      addressReported: yesNo(Boolean(out.address)),
      addressIsWorkers: yesNo(Boolean(origin)),
    };
    // The deploy's facts are kept before an interrupt is acted on, so the record still has them.
    checkAbort();
    printSafe(`Deploy at ${iso(now())}: exit ${deployed.code}, timed out ${yesNo(deployed.timedOut)}, set-up code lines ${out.setupCodeLines}, workers.dev address ${yesNo(Boolean(origin))}.`);
    if (deployed.code !== 0 || deployed.timedOut || out.setupCodeLines !== 1 || !out.setupCode || !origin) {
      observed.stopped = "deploy failed";
      return;
    }
    const client = (timeoutMs = REQUEST_TIMEOUT_MS) => {
      const made = createBrowser({ fetchImpl: fx.fetch, origin, timeoutMs });
      clients.push(made);
      return made;
    };

    // Set-up through the API with a throwaway administrator, retried only while the new code reaches
    // every copy of the Worker (as the earlier runs do).
    const password = fx.generatePassword();
    remember(password);
    const setupClient = client();
    const setupStarted = clock();
    let setup;
    let retries = 0;
    for (;;) {
      checkAbort();
      setup = await setupClient.post("/api/v1/setup", { code: out.setupCode, installationName: ADMIN.installationName, name: ADMIN.name, email: ADMIN.email, password });
      const transient = setup.status === 0 || setup.status === 404 || setup.status >= 500;
      const retry = transient || setup.refusal === "setup_code_not_configured" || setup.refusal === "setup_code_replaced";
      if (setup.status === 200 || !retry || clock() - setupStarted >= SETUP_RETRY_LIMIT_MS) break;
      retries += 1;
      await sleep(RETRY_MS);
    }
    observed.setup = { status: setup.status, refusal: setup.refusal, retries };
    checkAbort();
    printSafe(`Set-up at ${iso(now())}: status ${setup.status}${setup.refusal ? ` (${setup.refusal})` : ""}, retries ${retries}.`);
    if (setup.status !== 200) {
      observed.stopped = "set-up failed";
      return;
    }

    // Sign-in through the API, for the seed and the size read; the session's account is the page binding.
    const api = client(SEED_REQUEST_TIMEOUT_MS);
    const signedIn = await api.post("/api/v1/session/sign-in", { email: ADMIN.email, password });
    checkAbort();
    const session = signedIn.status === 200 ? await api.get("/api/v1/session") : null;
    const adminAccount = session?.status === 200 && session.body?.signedIn === true && typeof session.body?.accountId === "string" ? session.body.accountId : null;
    observed.signIn = { status: signedIn.status, signedIn: yesNo(Boolean(adminAccount)) };
    checkAbort();
    printSafe(`Sign-in through the API at ${iso(now())}: status ${signedIn.status}, signed in ${yesNo(Boolean(adminAccount))}.`);
    if (!adminAccount) {
      observed.stopped = "sign-in failed";
      return;
    }

    // The log's size before the seed (D-17), so the record shows the seed's entries are all in the file.
    const sizeBeforeSeed = await readLogSize(api);
    checkAbort();
    if (sizeBeforeSeed === null) {
      observed.stopped = "the log's size could not be read";
      printSafe(`The log's size before the seed could not be read at ${iso(now())}.`);
      return;
    }

    // The seed: 100 calls of 1,000, numbered from 1. A call is never retried: one that fails stops the run.
    const seedStarted = clock();
    observed.seed = { calls: 0, entries: 0, seconds: 0, failedCall: null };
    for (let call = 1; call <= SEED_CALLS; call += 1) {
      checkAbort();
      const start = (call - 1) * SEED_COUNT + 1;
      const answer = await api.post(SEED_PATH, { accountId: adminAccount, count: SEED_COUNT, start });
      observed.seed.seconds = Math.round((clock() - seedStarted) / 100) / 10;
      if (answer.status !== 200 || answer.body?.appended !== SEED_COUNT) {
        Object.assign(observed.seed, { failedCall: call, failedStatus: answer.status, failedRefusal: answer.refusal });
        observed.stopped = "seed call failed";
        printSafe(`Seed call ${call} of ${SEED_CALLS} failed at ${iso(now())}: status ${answer.status}${answer.refusal ? ` (${answer.refusal})` : ""}. It is not retried; the run stops.`);
        return;
      }
      observed.seed.calls = call;
      observed.seed.entries = call * SEED_COUNT;
      if (call % 10 === 0) printSafe(`Seeded ${call} of ${SEED_CALLS} calls (${observed.seed.entries} entries) in ${observed.seed.seconds} s.`);
      checkAbort();
    }

    // The export through the real page, in Chromium.
    checkAbort();
    const opening = Promise.resolve(fx.openBrowser());
    // A browser that opens after the run gave up on it, or after an interrupt, is still closed.
    const closeLate = () => opening.then((late) => late?.close?.()).catch(() => {});
    let openedBrowser;
    try {
      openedBrowser = await bounded(opening, BROWSER_STEP_LIMIT_MS);
    } catch (error) {
      closeLate();
      throw error;
    }
    if (openedBrowser === LATE) {
      closeLate();
      observed.stopped = "the browser did not open";
      printSafe(`The browser did not open within its limit at ${iso(now())}.`);
      return;
    }
    browser = openedBrowser;
    checkAbort();
    const page = await bounded(browser.signIn({ origin, email: ADMIN.email, password }), BROWSER_STEP_LIMIT_MS);
    checkAbort();
    if (page === LATE || !page?.signedIn) {
      observed.stopped = "the page's sign-in failed";
      printSafe(`The page's sign-in failed at ${iso(now())}.`);
      return;
    }
    const opened = await bounded(browser.openActivity({ origin }), BROWSER_STEP_LIMIT_MS);
    checkAbort();
    if (opened === LATE || !opened?.opened) {
      observed.stopped = "Activity did not open";
      printSafe(`Administration's Activity did not open at ${iso(now())}.`);
      return;
    }
    // The log's size through the activity route, just before the export.
    const logSize = await readLogSize(api);
    checkAbort();
    printSafe(`The log's size at ${iso(now())}: ${logSize === null ? "could not be read" : logSize}.`);
    if (logSize === null) {
      observed.stopped = "the log's size could not be read";
      return;
    }
    const exportStarted = clock();
    const answered = await bounded(browser.exportCsv({ timeoutMs: EXPORT_LIMIT_MS }), EXPORT_STEP_LIMIT_MS);
    const exported = answered === LATE ? { downloaded: false, timedOut: true, header: null, rows: null } : answered;
    const seconds = Math.round((clock() - exportStarted) / 100) / 10;
    observed.export = {
      downloaded: yesNo(exported?.downloaded === true),
      timedOut: yesNo(exported?.timedOut === true),
      header: yesNo(exported?.header === true),
      rows: typeof exported?.rows === "number" ? exported.rows : null,
      logSize,
      sizeBeforeSeed,
      seconds,
    };
    checkAbort();
    printSafe(`Export at ${iso(now())}: downloaded ${observed.export.downloaded}, ${observed.export.rows ?? "no"} rows (log ${logSize}), ${seconds} s.`);
  }

  /** Pages through the activity route, 500 at a time, counting entries; null when a read fails or the cursor does not move. */
  async function readLogSize(api) {
    let count = 0;
    let cursor = null;
    for (let reads = 1; reads <= SIZE_READ_PAGES_MAX; reads += 1) {
      checkAbort();
      const query = `${ACTIVITY_PATH}?limit=${READ_LIMIT}${cursor === null ? "" : `&before=${encodeURIComponent(cursor)}`}`;
      const answer = await api.get(query);
      if (answer.status !== 200 || !Array.isArray(answer.body?.entries)) return null;
      count += answer.body.entries.length;
      const next = answer.body.next;
      if (next === null) return count;
      if (typeof next !== "string" || next === cursor || answer.body.entries.length === 0) return null;
      cursor = next;
    }
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The real effects, for `main`.

/**
 * The deploy command, `npm run deploy:cloudflare -- --name site-studio-test-114`, as the earlier runs
 * spawn it (outputs piped and kept in memory, the deployment-key variable removed, the account set),
 * with SITE_STUDIO_ACTIVITY_SEED=1 in its environment, so the build it runs first is the seed build.
 */
export function createDeployCommand({ env = process.env, ...options } = {}) {
  return createNamedDeployCommand({ ...options, worker: WORKER, env: { ...env, [SEED_VARIABLE]: "1" } });
}

/**
 * The rebuild, `npm run build` with a shell (npm on Windows needs one), with SITE_STUDIO_ACTIVITY_SEED
 * removed from its environment (in any letter case) and the deployment-key variable too, so dist/
 * holds a production build again. Not ended by an interrupt: it runs after the clean-up.
 */
export function createRebuildCommand({ root, env = process.env, spawnImpl = spawn, platform = process.platform, timeoutMs = REBUILD_TIMEOUT_MS, readText = (file) => readFile(file, "utf8") } = {}) {
  const spawned = () =>
    new Promise((resolve) => {
      const childEnv = {};
      for (const [name, value] of Object.entries(childEnvironment(env))) if (name.toUpperCase() !== SEED_VARIABLE) childEnv[name] = value;
      const ownGroup = platform !== "win32";
      let settled = false;
      let timedOut = false;
      let grace = null;
      const done = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (grace !== null) clearTimeout(grace);
        resolve({ code, timedOut });
      };
      const child = spawnImpl("npm run build", { cwd: root, shell: true, detached: ownGroup, env: childEnv, stdio: ["ignore", "ignore", "ignore"], windowsHide: true });
      const timer = setTimeout(() => {
        timedOut = true;
        killTree(child, { spawnImpl, platform, group: ownGroup });
        grace = setTimeout(() => {
          child.unref?.();
          done(null);
        }, KILL_GRACE_MS);
      }, timeoutMs);
      child.once("error", () => done(null));
      child.once("close", (code) => done(code));
    });
  // After a rebuild that passed, the Worker's bundle is read for the seed route's path: `seedInDist`
  // is false only when the bundle was read and holds no path under /api/v1/acceptance/.
  return async () => {
    const { code, timedOut } = await spawned();
    if (code !== 0 || timedOut) return { code, timedOut };
    try {
      const bundle = await readText(path.join(root, "dist", "worker", "index.js"));
      return { code, timedOut, seedInDist: bundle.includes("/api/v1/acceptance/") };
    } catch {
      return { code, timedOut };
    }
  };
}

/**
 * The page driver: Playwright Chromium, loaded only when a run opens it. Every page step has a time
 * limit; the export waits up to `timeoutMs` for the download. An interrupt closes the browser, which
 * ends any wait. The file is read in memory and deleted; the browser's profile is temporary.
 */
export function createPlaywrightBrowser({
  signal,
  loadPlaywright = () => import("@playwright/test"),
  clock = monotonicNow,
  wait = realWait,
  readText = (file) => readFile(file, "utf8"),
} = {}) {
  return async () => {
    const { chromium } = await loadPlaywright();
    // Playwright's own signal handlers are off: by default its first Ctrl+C closes the browser and
    // ends the process with code 130, before the run's clean-up could delete the Worker.
    const instance = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      await instance.close().catch(() => {});
    };
    signal?.addEventListener("abort", () => void close(), { once: true });
    let page;
    try {
      const context = await instance.newContext({ acceptDownloads: true });
      page = await context.newPage();
      page.setDefaultTimeout(PAGE_STEP_TIMEOUT_MS);
    } catch (error) {
      await close();
      throw error;
    }
    return {
      async signIn({ origin, email, password }) {
        try {
          await page.goto(`${origin}/`);
          await page.getByLabel("Email").fill(email);
          await page.getByLabel("Password").fill(password);
          await page.getByRole("button", { name: "Sign in" }).click();
          await page.getByTestId("account-name").waitFor();
          return { signedIn: true };
        } catch {
          return { signedIn: false };
        }
      },
      async openActivity({ origin }) {
        try {
          await page.goto(`${origin}${ADMINISTRATION_ACTIVITY_PAGE}`);
          await page.getByRole("button", { name: "Export CSV" }).waitFor();
          return { opened: true };
        } catch {
          return { opened: false };
        }
      },
      async exportCsv({ timeoutMs }) {
        const startedAt = clock();
        let download;
        const downloading = page.waitForEvent("download", { timeout: timeoutMs });
        // Handled here too, so a click that fails leaves no rejection unhandled.
        downloading.catch(() => {});
        try {
          await page.getByRole("button", { name: "Export CSV" }).click();
          download = await downloading;
        } catch (error) {
          return { downloaded: false, timedOut: error?.name === "TimeoutError", header: null, rows: null };
        }
        try {
          // The file must be saved within what is left of the limit; `path()` alone has none.
          const left = Math.max(0, timeoutMs - (clock() - startedAt));
          const saved = Promise.resolve(download.path()).then((file) => ({ file }));
          saved.catch(() => {});
          const outcome = await Promise.race([saved, wait(left).then(() => ({ late: true }))]);
          if (outcome.late) return { downloaded: false, timedOut: true, header: null, rows: null };
          const { header, rows } = countCsvRecords(await readText(outcome.file));
          return { downloaded: true, timedOut: false, header, rows };
        } catch {
          return { downloaded: false, timedOut: false, header: null, rows: null };
        } finally {
          await Promise.resolve(download.delete()).catch(() => {});
        }
      },
      close,
    };
  };
}

/** Writes the record to `dir/activity-export-‹date›.md`, or `-2`, `-3`… when that exists; never overwrites. */
export function createRecordWriter({ dir }) {
  return async (date, text) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AcceptanceError("A record date was refused.");
    await mkdir(dir, { recursive: true });
    for (let suffix = 1; suffix <= 99; suffix += 1) {
      const file = path.join(dir, `activity-export-${date}${suffix === 1 ? "" : `-${suffix}`}.md`);
      try {
        await writeFile(file, text, { encoding: "utf8", flag: "wx" });
        return file;
      } catch (error) {
        if (error?.code !== "EEXIST") throw error;
      }
    }
    throw new AcceptanceError("No free record file name.");
  };
}

/** The real effects `main` gives `runActivityExportAcceptance`. */
export function createRealEffects({ root, signal, env = process.env, spawnImpl = spawn, platform = process.platform, print = (line) => console.log(line) } = {}) {
  const sleep = (ms) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Interrupted("interrupted"));
        return;
      }
      const onAbort = () => {
        clearTimeout(timer);
        reject(new Interrupted("interrupted"));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  return {
    wrangler: createWranglerRunner({ root, worker: WORKER, env, spawnImpl, platform, signal }),
    deployCommand: createDeployCommand({ root, env, spawnImpl, platform, signal, timeoutMs: DEPLOY_TIMEOUT_MS }),
    rebuild: createRebuildCommand({ root, env, spawnImpl, platform }),
    openBrowser: createPlaywrightBrowser({ signal }),
    fetch: createFreshConnectionFetch({ timeoutMs: SEED_REQUEST_TIMEOUT_MS }),
    now: Date.now,
    clock: monotonicNow,
    sourceRevision: createSourceRevision({ root }),
    sleep,
    cleanupSleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    print,
    writeRecord: createRecordWriter({ dir: path.join(root, "deploy", "acceptance", "runs") }),
  };
}

/**
 * The command line: refuses, starting nothing, unless it is exactly the confirmation flag; otherwise
 * builds the effects and runs. Resolves to the exit code (2 for a refusal).
 */
export async function runFromCommandLine({ argv, print = (line) => console.log(line), createEffects, signal }) {
  if (parseRunnerArgs(argv).error) {
    print(USAGE);
    return 2;
  }
  const record = await runActivityExportAcceptance(createEffects({ signal }), { signal });
  print(`Run finished at ${record.finishedAt}: exit code ${record.exitCode}${record.stopped ? ` (stopped: ${record.stopped})` : ""}.`);
  return record.exitCode;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const controller = new AbortController();
  let interrupts = 0;
  const onSignal = () => {
    interrupts += 1;
    if (interrupts === 1) {
      console.log(`Interrupt received: ending the current step, then deleting ${WORKER} and rebuilding without ${SEED_VARIABLE}.`);
      controller.abort();
      return;
    }
    console.log(`Interrupted again: clean-up did not finish. ${LEFT_DEPLOYED}? Delete it by hand: ${MANUAL_DELETE}. Then run npm run build.`);
    process.exit(130);
  };
  // Ctrl+C, a kill, the console window closing (SIGHUP, which Windows gives a few seconds) and
  // Ctrl+Break all start the clean-up.
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(name, onSignal);
  process.on("unhandledRejection", () => {
    console.error("An unhandled rejection occurred in the acceptance run.");
    process.exitCode = 1;
  });
  process.on("uncaughtException", () => {
    console.error(`The acceptance run met an uncaught error and stops. ${LEFT_DEPLOYED}? Delete it by hand: ${MANUAL_DELETE}. Then run npm run build.`);
    process.exit(1);
  });
  try {
    const code = await runFromCommandLine({ argv: process.argv.slice(2), signal: controller.signal, createEffects: ({ signal }) => createRealEffects({ root, signal }) });
    // An unhandled rejection's 1 is kept: the run's code never lowers it.
    process.exitCode = Math.max(Number(process.exitCode ?? 0) || 0, code);
  } catch {
    console.error(`The acceptance run failed before it could record its result. ${LEFT_DEPLOYED}? Check the account for ${WORKER} by hand (${MANUAL_DELETE}), then run npm run build.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
