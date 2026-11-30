#!/usr/bin/env node
// Story 1.6, spec 9: the deployed sessions run on Cloudflare (D-16; deferred-intake row 11). Run
// from Kevin's workstation with Wrangler signed in to the "PhySec Site Studio" test account, and
// only after Kevin's go-ahead for the run: `node deploy/acceptance/sessions.mjs` in site-studio/.
//
// What it does: checks the account (`wrangler whoami`) and that the Worker site-studio-test-16a
// does not exist, and stops before deploying anything otherwise; deploys it with the deploy
// command; completes set-up through the API; signs in twice (two cookie jars); reads
// `GET /api/v1/account` (checks 1 and 2); signs out everywhere else and reads the other jar's
// session (check 3); puts a secret under a name with spaces and lists the Worker's secrets (check
// 4, row 11); then deletes the Worker in a `finally`, also after a failure or an interrupt, and
// checks it is gone (check 5). There is no `wrangler tail`.
//
// Secrets: the set-up code (and the deployment key the first deploy prints) are read from the
// deploy command's output into memory only; the administrator's password and check 4's throwaway
// value are generated in memory; cookies stay in their jars. None is printed, written to a file,
// put in the record or passed on a command line. The record keeps outcomes only: of a session's
// place, the country code and whether a city and an address were present (sessions-record.mjs).
//
// Every outside effect is passed in to `runSessionsAcceptance`, so the run can be tried against
// fakes (tests/acceptance-sessions.test.mjs). `main` builds the real effects.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { childEnvironment, wranglerSpawn } from "../../scripts/deploy-cloudflare.mjs";
import {
  ACCOUNT_NAME,
  AcceptanceError,
  checkAccount,
  createCookieJar,
  createFreshConnectionFetch,
  createLineCollector,
  fixedMessage,
  isNotFound,
  killTree,
  listedNames,
  readDeployLines,
  refusalCode,
} from "./two-step.mjs";
import {
  INVALID_SECRET_NAME,
  buildRunRecord,
  check1Pass,
  check2Pass,
  check3Pass,
  check4Pass,
  check5Pass,
  holdsAny,
  yesNo,
} from "./sessions-record.mjs";

export { INVALID_SECRET_NAME };
export const ACCOUNT = ACCOUNT_NAME;
export const WORKER = "site-studio-test-16a";
export const ADMIN = Object.freeze({ installationName: "Acceptance 16a", name: "Acceptance Administrator", email: "admin-16a@example.test" });
/** Made-up browser headers, one per cookie jar, so each session gets a device label. */
export const USER_AGENTS = Object.freeze({
  a: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  b: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
});

export const DEPLOY_TIMEOUT_MS = 10 * 60_000;
export const WRANGLER_TIMEOUT_MS = 3 * 60_000;
export const REQUEST_TIMEOUT_MS = 15_000;
export const SETUP_RETRY_LIMIT_MS = 180_000;
export const RETRY_MS = 5_000;
export const CLEANUP_CONFIRM_TRIES = 3;
export const CLEANUP_CONFIRM_RETRY_MS = 10_000;

const APP_HEADER = "x-site-survey-design";
const iso = (ms) => new Date(ms).toISOString();

class Interrupted extends Error {}

/**
 * One "browser": its own cookie jar and `User-Agent`; every POST carries the app's origin, the
 * app's header and a JSON body; every request has a time limit. Answers `{ status, body, refusal }`
 * (status 0 when the request failed); never throws with a body's content.
 */
export function createBrowser({ fetchImpl, origin, userAgent, timeoutMs = REQUEST_TIMEOUT_MS, onCookies = () => {} }) {
  const jar = createCookieJar();
  async function send(method, route, body) {
    const headers = { accept: "application/json", "user-agent": userAgent };
    const cookie = jar.header();
    if (cookie) headers.cookie = cookie;
    const init = { method, headers, signal: AbortSignal.timeout(timeoutMs) };
    if (method === "POST") {
      headers.origin = origin;
      headers[APP_HEADER] = "1";
      headers["content-type"] = "application/json";
      init.body = JSON.stringify(body ?? {});
    }
    let response;
    try {
      response = await fetchImpl(origin + route, init);
    } catch {
      return { status: 0, body: null, refusal: null };
    }
    jar.store(response);
    // Every cookie header the jar has ever held, so a value replaced later is still never printed.
    const held = jar.header();
    if (held) onCookies(held);
    let parsed = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    return { status: response.status, body: parsed, refusal: refusalCode(parsed) };
  }
  return { jar, get: (route) => send("GET", route), post: (route, body) => send("POST", route, body) };
}

/** A check's one printed line: never anything but its record fields. */
export function formatCheckLine(label, entry) {
  return `Check ${label} at ${entry.at}: ${entry.pass ? "pass" : "FAIL"} ${JSON.stringify(entry.record)}`;
}

/**
 * The whole run with every outside effect injected:
 * - `deployCommand(worker, { accountId })` resolves to `{ code, timedOut, lines: [{ stream, text, at }] }`;
 * - `wrangler(args, { input, accountId, cleanup })` resolves to `{ code, timedOut, stdout, stderr }`;
 * - `fetch`, `now`, `sleep`, `print(line)`, and optionally `cleanupSleep`, `generatePassword()`.
 * Resolves to the record (with `exitCode`).
 */
export async function runSessionsAcceptance(effects, { signal } = {}) {
  const fx = { generatePassword: () => randomBytes(24).toString("base64url"), ...effects };
  const { now, sleep, print } = fx;
  const startedAt = iso(now());
  const observed = { startedAt, account: null, safety: null, deploy: null, setup: null, stopped: null, error: null, checks: {} };
  // Values that must never appear in what is printed: filled as the run learns them.
  const secrets = [];
  const pages = [];
  const checkAbort = () => {
    if (signal?.aborted) throw new Interrupted("interrupted");
  };
  const note = (label, result) => {
    const entry = { pass: Boolean(result.pass), record: result.record, at: iso(now()) };
    observed.checks[label] = entry;
    printSafe(formatCheckLine(label, entry));
    return entry;
  };
  const attempt = async (label, run) => {
    checkAbort();
    try {
      const result = await run();
      checkAbort();
      return note(label, result);
    } catch (error) {
      if (error instanceof Interrupted || signal?.aborted) throw new Interrupted("interrupted");
      return note(label, { pass: false, record: { error: fixedMessage(error) } });
    }
  };
  const notRun = (label, reason) => note(label, { pass: false, record: { notRun: reason } });
  const knownSecrets = () => [...secrets, ...pages.map((page) => page.jar.header()).filter(Boolean)];
  const remember = (value) => {
    if (!secrets.includes(value)) secrets.push(value);
  };
  function printSafe(line) {
    if (holdsAny(line, knownSecrets())) {
      print("A line was withheld: it would have held a secret value.");
      observed.error = observed.error ?? "a printed line would have held a secret value";
      return;
    }
    print(line);
  }

  // Safety, before anything is deployed. Nothing is deleted when it stops here.
  const who = await fx.wrangler(["whoami", "--json"], { accountId: null });
  const account = checkAccount(who);
  observed.account = account.record;
  if (signal?.aborted) {
    observed.stopped = "interrupted: nothing deployed";
    printSafe("Interrupted before anything was deployed.");
    return finish();
  }
  printSafe(`Run started at ${startedAt}. Account check: ${account.ok ? "pass" : "FAIL"} ${JSON.stringify(account.record)}`);
  if (!account.ok) {
    observed.stopped = "wrong account: nothing deployed";
    printSafe(`Stopped: the signed-in Wrangler account is not only "${ACCOUNT}". Nothing was deployed.`);
    return finish();
  }
  const accountId = account.id;
  const wrangler = (args, options = {}) => fx.wrangler(args, { ...options, accountId });
  const listSecrets = (options = {}) => wrangler(["secret", "list", "--name", WORKER, "--format", "json"], options);
  const listing = await listSecrets();
  observed.safety = { worker: WORKER, notFound: yesNo(isNotFound(listing, WORKER)), exitCode: listing.code };
  if (signal?.aborted) {
    observed.stopped = "interrupted: nothing deployed";
    printSafe("Interrupted before anything was deployed.");
    return finish();
  }
  printSafe(`Safety listing at ${iso(now())}: ${observed.safety.notFound === "yes" ? "pass" : "FAIL"} ${JSON.stringify(observed.safety)}`);
  if (observed.safety.notFound !== "yes") {
    observed.stopped = "Worker name in use, or its listing failed: nothing deployed";
    printSafe(`Stopped: ${WORKER} is already in use, or its listing failed. Nothing was deployed or deleted.`);
    return finish();
  }

  const password = fx.generatePassword();
  secrets.push(password);
  try {
    await runChecks();
  } catch (error) {
    if (error instanceof Interrupted) {
      observed.stopped = observed.stopped ?? "interrupted";
      printSafe("Interrupted: cleaning up.");
    } else {
      observed.error = fixedMessage(error);
      observed.stopped = observed.stopped ?? "unexpected error";
      printSafe(`The run met an unexpected error (${observed.error}); cleaning up.`);
    }
  } finally {
    // A check the run did not reach says why, rather than being missing from the record.
    for (const label of ["1", "2", "3", "4"]) if (!observed.checks[label]) notRun(label, observed.stopped ?? "not reached");
    await cleanup();
  }
  return finish();

  function finish() {
    observed.finishedAt = iso(now());
    const record = buildRunRecord(observed);
    const line = `Record: ${JSON.stringify(record)}`;
    if (holdsAny(line, knownSecrets())) {
      print("The record was withheld: it would have held a secret value.");
      // Nothing that held the value is handed back either.
      return { startedAt: record.startedAt, finishedAt: record.finishedAt, stopped: record.stopped, withheld: "yes", checks: {}, exitCode: 1 };
    }
    print(line);
    return record;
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
    const entry = note(5, check5Pass({ deleteExit, confirmedGone }));
    if (!entry.pass) printSafe(`NOT CONFIRMED: check the account by hand for ${WORKER}.`);
  }

  async function runChecks() {
    // The deploy: `npm run deploy:cloudflare -- --name site-studio-test-16a`.
    checkAbort();
    const deployed = await fx.deployCommand(WORKER, { accountId });
    const out = readDeployLines(deployed.lines ?? []);
    if (out.key) secrets.push(out.key);
    if (out.setupCode) secrets.push(out.setupCode);
    // A deploy ended by an interrupt is recorded as interrupted, not as failed.
    checkAbort();
    observed.deploy = {
      exitCode: deployed.code,
      timedOut: yesNo(deployed.timedOut),
      setupCodeLines: out.setupCodeLines,
      deploymentKeyLines: out.keyLines,
      addressReported: yesNo(Boolean(out.address)),
    };
    printSafe(`Deploy at ${iso(now())}: ${JSON.stringify(observed.deploy)}`);
    if (deployed.code !== 0 || deployed.timedOut || out.setupCodeLines !== 1 || !out.setupCode || !out.address) {
      observed.stopped = "deploy failed";
      for (const label of ["1", "2", "3", "4"]) notRun(label, "the deploy failed");
      return;
    }
    const origin = out.address.replace(/\/+$/, "");
    const browser = (userAgent) => {
      const page = createBrowser({ fetchImpl: fx.fetch, origin, userAgent, onCookies: remember });
      pages.push(page);
      return page;
    };

    // Set-up through the API, retried only while the new code reaches every copy of the Worker.
    checkAbort();
    const setupPage = browser(USER_AGENTS.a);
    const setupStarted = now();
    let setup;
    let retries = 0;
    for (;;) {
      setup = await setupPage.post("/api/v1/setup", { code: out.setupCode, installationName: ADMIN.installationName, name: ADMIN.name, email: ADMIN.email, password });
      // A new workers.dev address can fail, or answer 404 or 5xx, for a while after the deploy, and
      // some copies run without the new code: retry those only, within the limit. Never a wrong code.
      const transient = setup.status === 0 || setup.status === 404 || setup.status >= 500;
      const retry = transient || setup.refusal === "setup_code_not_configured" || setup.refusal === "setup_code_replaced";
      if (setup.status === 200 || !retry || now() - setupStarted >= SETUP_RETRY_LIMIT_MS) break;
      retries += 1;
      await sleep(RETRY_MS);
      checkAbort();
    }
    observed.setup = { status: setup.status, refusal: setup.refusal, retries };
    printSafe(`Set-up at ${iso(now())}: ${JSON.stringify(observed.setup)}`);

    if (setup.status !== 200) {
      observed.stopped = "set-up failed";
      for (const label of ["1", "2", "3"]) notRun(label, "set-up failed");
    } else {
      await sessionChecks(browser);
    }

    // Check 4 (row 11): a put under a name with spaces, then the Worker's secret list.
    await attempt(4, async () => {
      const throwaway = randomBytes(16).toString("hex");
      secrets.push(throwaway);
      const put = await wrangler(["secret", "put", INVALID_SECRET_NAME, "--name", WORKER], { input: throwaway });
      checkAbort();
      const list = await listSecrets();
      return check4Pass({ put: { exitCode: put.code, timedOut: Boolean(put.timedOut) }, list: { exitCode: list.timedOut ? null : list.code, names: listedNames(list) }, name: INVALID_SECRET_NAME });
    });
  }

  async function sessionChecks(browser) {
    const signIn = async (page) => {
      const first = await page.post("/api/v1/session/sign-in", { email: ADMIN.email, password });
      if (first.status !== 200 || typeof first.body?.name !== "string") return { status: first.status, signedIn: false };
      const read = await page.get("/api/v1/session");
      return { status: first.status, signedIn: read.status === 200 && read.body?.signedIn === true };
    };
    const pageA = browser(USER_AGENTS.a);
    const pageB = browser(USER_AGENTS.b);
    checkAbort();
    const signIns = [await signIn(pageA), await signIn(pageB)];
    checkAbort();
    const read = await pageA.get("/api/v1/account");
    const accountRead = { status: read.status, sessions: Array.isArray(read.body?.sessions) ? read.body.sessions : null };
    const accountIdOfPage = typeof read.body?.accountId === "string" ? read.body.accountId : null;
    await attempt(1, async () => check1Pass({ signIns, accountRead }));
    await attempt(2, async () => check2Pass({ accountRead }));
    await attempt(3, async () => {
      if (!accountIdOfPage) return check3Pass({ signOutOthers: { status: null }, otherRead: null, currentRead: null, sessionsAfter: null });
      const ended = await pageA.post("/api/v1/account/sessions/sign-out-others", { accountId: accountIdOfPage });
      checkAbort();
      const other = await pageB.get("/api/v1/session");
      const current = await pageA.get("/api/v1/session");
      const after = await pageA.get("/api/v1/account");
      return check3Pass({
        signOutOthers: { status: ended.status, sessionsEnded: ended.body?.sessionsEnded },
        otherRead: { status: other.status, signedIn: typeof other.body?.signedIn === "boolean" ? other.body.signedIn : null },
        currentRead: { status: current.status, signedIn: typeof current.body?.signedIn === "boolean" ? current.body.signedIn : null },
        sessionsAfter: after.status === 200 && Array.isArray(after.body?.sessions) ? after.body.sessions.length : null,
      });
    });
  }
}

// ---------------------------------------------------------------------------------------------
// The real effects, for `main`.

function assertWorker(worker) {
  if (worker !== WORKER) throw new AcceptanceError(`A Worker name other than ${WORKER} was refused.`);
}

/** Every `--name` value in Wrangler arguments must be the test Worker. */
export function assertWranglerArgs(args) {
  for (let index = 0; index < args.length; index += 1) if (args[index] === "--name") assertWorker(args[index + 1]);
  if (args.includes("tail")) throw new AcceptanceError("wrangler tail is not used by this run.");
}

/**
 * The deploy command, `npm run deploy:cloudflare -- --name site-studio-test-16a`, one command
 * string with a shell (npm on Windows needs one). Standard input ignored; both outputs kept in
 * memory as lines. SITE_SURVEY_DEPLOYMENT_KEY is removed from its environment, so a new key is
 * generated; CLOUDFLARE_ACCOUNT_ID is set.
 */
export function createDeployCommand({ root, env = process.env, spawnImpl = spawn, now = Date.now, platform = process.platform, timeoutMs = DEPLOY_TIMEOUT_MS, signal } = {}) {
  return (worker, { accountId } = {}) => {
    assertWorker(worker);
    const childEnv = { ...childEnvironment(env) };
    if (accountId) childEnv.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (signal?.aborted) return Promise.resolve({ code: null, timedOut: false, lines: [] });
    return new Promise((resolve) => {
      const lines = [];
      const ownGroup = platform !== "win32";
      const child = spawnImpl(`npm run deploy:cloudflare -- --name ${worker}`, { cwd: root, shell: true, detached: ownGroup, env: childEnv, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
      const out = createLineCollector("out", lines, now);
      const err = createLineCollector("err", lines, now);
      child.stdout.on("data", (chunk) => out.push(chunk));
      child.stderr.on("data", (chunk) => err.push(chunk));
      let timedOut = false;
      let settled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        killTree(child, { spawnImpl, platform, group: ownGroup });
      }, timeoutMs);
      const onAbort = () => killTree(child, { spawnImpl, platform, group: ownGroup });
      signal?.addEventListener("abort", onAbort, { once: true });
      const done = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        out.end();
        err.end();
        resolve({ code, timedOut, lines });
      };
      child.once("error", () => done(null));
      child.once("close", (code) => done(code));
    });
  };
}

/**
 * The project's pinned Wrangler through `wranglerSpawn` (no shell, so the spaced name stays one
 * argument): standard input always piped and ended, outputs kept apart, a time limit, never
 * SITE_SURVEY_DEPLOYMENT_KEY in its environment. A call marked `cleanup` is not ended by an interrupt.
 */
export function createWranglerRunner({ root, env = process.env, spawnImpl = spawn, platform = process.platform, signal } = {}) {
  return (args, { input = "", timeoutMs = WRANGLER_TIMEOUT_MS, accountId = null, cleanup = false } = {}) => {
    assertWranglerArgs(args);
    const spec = wranglerSpawn(root, args);
    const childEnv = { ...childEnvironment(env) };
    if (accountId) childEnv.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (signal?.aborted && !cleanup) return Promise.resolve({ code: null, timedOut: false, stdout: "", stderr: "" });
    return new Promise((resolve) => {
      const child = spawnImpl(spec.command, spec.args, { ...spec.options, env: childEnv, stdio: ["pipe", "pipe", "pipe"] });
      const stdout = [];
      const stderr = [];
      child.stdout.on("data", (chunk) => stdout.push(Buffer.from(chunk)));
      child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
      let timedOut = false;
      let settled = false;
      const timer = setTimeout(() => {
        timedOut = true;
        killTree(child, { spawnImpl, platform });
      }, timeoutMs);
      const onAbort = () => killTree(child, { spawnImpl, platform });
      if (!cleanup) signal?.addEventListener("abort", onAbort, { once: true });
      const done = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        resolve({ code, timedOut, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") });
      };
      child.once("error", () => done(null));
      child.once("close", (code) => done(code));
      child.stdin.on("error", () => {});
      child.stdin.end(input);
    });
  };
}

/** The real effects `main` gives `runSessionsAcceptance`. */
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
    deployCommand: createDeployCommand({ root, env, spawnImpl, platform, signal }),
    wrangler: createWranglerRunner({ root, env, spawnImpl, platform, signal }),
    fetch: createFreshConnectionFetch({ timeoutMs: REQUEST_TIMEOUT_MS }),
    now: Date.now,
    sleep,
    cleanupSleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    print,
  };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const controller = new AbortController();
  let interrupts = 0;
  const onSignal = () => {
    interrupts += 1;
    if (interrupts === 1) {
      console.log(`Interrupt received: ending the current step, then deleting ${WORKER}.`);
      controller.abort();
      return;
    }
    console.log(`Interrupted again: cleanup did not finish. Delete ${WORKER} by hand and check it is gone.`);
    process.exit(130);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  process.on("unhandledRejection", () => {
    console.error("An unhandled rejection occurred in the acceptance run.");
    process.exitCode = 1;
  });
  try {
    const record = await runSessionsAcceptance(createRealEffects({ root, signal: controller.signal }), { signal: controller.signal });
    console.log(`Run finished at ${record.finishedAt}: exit code ${record.exitCode}${record.stopped ? ` (stopped: ${record.stopped})` : ""}.`);
    process.exitCode = record.exitCode;
  } catch {
    console.error(`The acceptance run failed before it could record its result. Check the account for ${WORKER} by hand.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
