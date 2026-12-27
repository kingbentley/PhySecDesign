#!/usr/bin/env node
// Story 1.19, spec 13: the deployed run on access tokens (criterion 54, D-12, D-24). Run by the product owner, in
// their own terminal, from site-studio/, once, only after their go-ahead for the run, with Wrangler signed in to the
// "PhySec Site Studio" test account:
//
//   node deploy/acceptance/tokens.mjs --confirm-cloudflare
//
// Without the flag, with anything else on the command line, or where input or output is not a terminal, it says so
// and starts nothing. The Worker is always site-studio-test-19a.
//
// What it does: checks the account and that the Worker does not exist, and stops before deploying anything otherwise;
// deploys it; sets it up with a made-up administrator, signs in, turns agent access on and makes one read-only token;
// waits until six minutes have passed since the deploy, since R11 saw a busy object change up to about five minutes after
// a deploy, and one that restarts on the new version starts its counts again; then
// - sends 360 reads of the project list with the token, over 12 connections, and judges the answers: exactly 300
//   accepted, and 60 refused with a `Retry-After`. A burst slower than a minute shows nothing and is tried once more;
// - sends one request with a made-up value, which only starts as a token does, in its address, and asks the product
//   owner whether Cloudflare's log hides it;
// - deletes the Worker, also after a failure or an interrupt, and checks that it is gone;
// - writes deploy/acceptance/runs/tokens-‹date›.md.
//
// Secrets: the deployment key and the set-up code the deploy prints, the password, the token, the made-up value, the
// cookies, the accounts' identifiers and the Worker's address stay in memory. None is printed, recorded or put on a
// command line: a line or a record that would hold one, or anything shaped like one, is withheld and fails the run.
//
// Every outside effect is passed in to `runTokensAcceptance`, so the whole run is tried against stand-ins
// (tests/acceptance-tokens.test.mjs). Intervals are measured on a monotonic clock; wall time gives UTC stamps only.
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { CONFIRM_FLAG, createDeployCommand, createSourceRevision, createWranglerRunner, monotonicNow, secretShaped, workerOrigin } from "./admin-recovery.mjs";
import { holdsAny, yesNo } from "./sessions-record.mjs";
import { createTerminal, isTerminal } from "./smtp-prompts.mjs";
import { LEFT_DEPLOYED, LOG_ANSWERS, NOT_ANSWERED, REQUESTS, buildRecordMarkdown, buildRunRecord, judgeBurst, summariseBurst } from "./tokens-record.mjs";
import { ACCOUNT_NAME, AcceptanceError, checkAccount, createBrowser, createFreshConnectionFetch, fixedMessage, isNotFound, iso, readDeployLines } from "./two-step.mjs";

export { CONFIRM_FLAG };
/** The one Worker this run may deploy, use and delete (D-24). */
export const WORKER = "site-studio-test-19a";
export const USAGE = `Usage: node deploy/acceptance/tokens.mjs ${CONFIRM_FLAG} (only with the product owner's go-ahead; deploys and deletes ${WORKER}). Nothing was started.`;
/** The clean-up by hand, printed at the start and whenever the Worker may still be there. */
export const MANUAL_DELETE = `npx wrangler delete --name ${WORKER} (in site-studio/, signed in to "${ACCOUNT_NAME}"), then check it is gone with npx wrangler secret list --name ${WORKER}`;
export const ADMIN = Object.freeze({ installationName: "Acceptance 119", name: "Acceptance Administrator", email: "admin-119@example.test" });
export const PROJECTS_PATH = "/api/v1/projects";
/** No route has this path, so the log holds one request for it, found without knowing the value. */
export const LOG_CHECK_PATH = "/api/v1/log-check";

/** Connections, each with one request at a time. */
export const LANES = 12;
/** From the deploy command's end to the first burst, at least: six minutes, since R11 saw a busy object change up to about five minutes after a deploy. */
export const SETTLE_MS = 6 * 60_000;
/** From the end of a burst that was too slow to the second try: the minute that counts, and a little for requests given up that the server counted later. */
export const RETRY_WAIT_MS = 70_000;
/** A burst is given up here: longer than the minute that counts, so that it shows nothing. */
export const BURST_LIMIT_MS = 75_000;
export const QUESTION_LIMIT_MS = 15 * 60_000;
const REQUEST_TIMEOUT_MS = 30_000;
const SETUP_RETRY_LIMIT_MS = 180_000;
const SETUP_RETRY_MS = 5_000;
const LOG_CHECK_RESENDS = 3;
const LOG_CHECK_RETRY_MS = 5_000;
const CLEANUP_TRIES = 3;
const CLEANUP_RETRY_MS = 10_000;

const TOKEN_PREFIX = "ssat_";
const TOKEN = /^ssat_[A-Za-z0-9_-]{43}$/;

class Interrupted extends Error {}
/** The run cannot go on; its message is fixed text of this file. */
class Stopped extends Error {}

const madeUpPassword = () => randomBytes(32).toString("base64url");
/** Starts as a token, and is none. Cloudflare's log hides by itself only what holds two digits or more, so it has none. */
const madeUpValue = () => TOKEN_PREFIX + Array.from({ length: 24 }, () => String.fromCharCode(97 + randomInt(26))).join("");
const answerText = ({ status, refusal }) => (status === 0 ? "no answer" : `status ${status}${refusal ? `, ${refusal}` : ""}`);

/** What `work` resolves to, or null when it fails in any way. */
async function orNull(work) {
  try {
    return await work();
  } catch {
    return null;
  }
}

/**
 * The whole run, every outside effect injected:
 * - `wrangler(args, { accountId, cleanup })` resolves to `{ code, timedOut, stdout, stderr }`;
 * - `deployCommand(worker, { accountId })` resolves to `{ code, timedOut, lines }`, also after an interrupt;
 * - `fetch`; `burst` as `createBurst` makes it; `askKey(question, keys, { limitMs })` resolves to a key or null;
 * - `now` (wall time), `clock` (monotonic, the burst's too), `sleep`, `cleanupSleep`, `print(line)`,
 *   `writeRecord(date, text)` (resolves to the file's path), `sourceRevision()`, and optionally `generatePassword()`.
 * Resolves to the record, with `exitCode`.
 */
export async function runTokensAcceptance(effects, { signal } = {}) {
  const fx = { generatePassword: madeUpPassword, ...effects };
  const { now, clock, print } = fx;
  const observed = { startedAt: iso(now()), worker: WORKER, bursts: [] };
  const secrets = new Set();
  const clients = [];
  let deployStarted = false;
  let withheld = false;

  const remember = (value) => {
    if (typeof value === "string" && value !== "") secrets.add(value);
  };
  const cookieValues = () => clients.flatMap(({ jar }) => (jar.header() ?? "").split("; ").map((pair) => pair.slice(pair.indexOf("=") + 1)));
  const unsafe = (text) => holdsAny(text, [...secrets, ...cookieValues()]) || secretShaped(text) || text.includes(TOKEN_PREFIX);
  function printSafe(line) {
    if (unsafe(line)) withheld = true;
    print(unsafe(line) ? "A line was withheld: it would have held a secret value." : line);
  }

  const interrupted = new Promise((resolve) => {
    if (signal?.aborted) resolve();
    else signal?.addEventListener("abort", resolve, { once: true });
  });
  const checkInterrupt = () => {
    if (signal?.aborted) throw new Interrupted();
  };
  /** Does one step, unless an interrupt came; one that comes meanwhile does not wait for the step's answer. */
  async function step(work) {
    checkInterrupt();
    const answer = await Promise.race([work(), interrupted]);
    checkInterrupt();
    return answer;
  }
  async function waitUntil(time) {
    for (let left = time - clock(); left > 0; left = time - clock()) await step(() => fx.sleep(left));
  }

  // The name comes first, so that the Worker can be found by hand whatever happens after. Fixed text, never withheld.
  print(`This run deploys the Worker ${WORKER} and deletes it. If it ends without saying that the Worker is gone, delete it by hand: ${MANUAL_DELETE}. Do not close this window while it runs; Ctrl+C once stops it and cleans up.`);
  try {
    await runAll();
  } catch (error) {
    if (error instanceof Stopped) observed.stopped = error.message;
    else if (error instanceof Interrupted || signal?.aborted) observed.stopped = "interrupted";
    else {
      observed.stopped = "unexpected error";
      observed.error = fixedMessage(error);
    }
    printSafe(`Stopped: ${observed.stopped}${observed.error ? ` (${observed.error})` : ""}.`);
  } finally {
    if (deployStarted) await cleanup();
  }
  return finish();

  async function runAll() {
    const { accountId } = await checkBefore();
    const { origin, setupCode, endedAt } = await deploy(accountId);
    const token = await makeToken(origin, setupCode);
    const left = Math.ceil((endedAt + SETTLE_MS - clock()) / 60_000);
    if (left > 0) printSafe(`Waiting ${left} minutes, so that the installation object has changed to the new version, and does not start its counts again during the burst.`);
    await waitUntil(endedAt + SETTLE_MS);
    await tryLimit(origin, token, endedAt);
    await checkLog(origin);
  }

  /** The account and the name, before anything is deployed. */
  async function checkBefore() {
    observed.source = await step(() => orNull(() => fx.sourceRevision()));
    const version = await step(() => orNull(() => fx.wrangler(["--version"], { accountId: null })));
    observed.wranglerVersion = /(?:^|\s)v?(\d{1,3}\.\d{1,3}\.\d{1,4})(?:\s|$)/.exec(version?.stdout ?? "")?.[1];
    const account = checkAccount(await step(() => orNull(() => fx.wrangler(["whoami", "--json"], { accountId: null }))));
    if (!account.ok) throw new Stopped(`the signed-in Wrangler account is not only "${ACCOUNT_NAME}", or it could not be checked. Nothing was deployed`);
    remember(account.id);
    const listing = await step(() => orNull(() => listSecrets(account.id)));
    if (!isNotFound(listing, WORKER)) throw new Stopped(`${WORKER} is already in use, or its listing failed. Nothing was deployed or deleted`);
    printSafe(`Checked at ${iso(now())}: the account is "${ACCOUNT_NAME}" and has no ${WORKER}. Deploying it, which may take up to 10 minutes.`);
    observed.accountId = account.id;
    return { accountId: account.id };
  }

  function listSecrets(accountId, options = {}) {
    return fx.wrangler(["secret", "list", "--name", WORKER, "--format", "json"], { ...options, accountId });
  }

  /** The deploy command; what it prints is read in memory. It ends by itself on an interrupt, so it is waited for. */
  async function deploy(accountId) {
    checkInterrupt();
    deployStarted = true;
    const { code, timedOut, lines } = await fx.deployCommand(WORKER, { accountId });
    const endedAt = clock();
    const { key, setupCode, address } = readDeployLines(lines ?? []);
    const origin = workerOrigin(address, WORKER);
    for (const value of [key, setupCode, address, origin]) remember(value);
    observed.deployExit = code;
    checkInterrupt();
    printSafe(`Deploy at ${iso(now())}: exit ${code}${timedOut ? ", timed out" : ""}.`);
    if (code !== 0 || timedOut || !setupCode || !origin) throw new Stopped("the deploy failed");
    return { origin, setupCode, endedAt };
  }

  function createClient(origin) {
    const client = createBrowser({ fetchImpl: fx.fetch, origin, timeoutMs: REQUEST_TIMEOUT_MS });
    clients.push(client);
    return client;
  }

  /** From set-up to the token, through the API as the pages do it. Only set-up is ever sent again. */
  async function makeToken(origin, setupCode) {
    const client = createClient(origin);
    const password = fx.generatePassword();
    remember(password);
    const expect200 = (what, answer) => {
      printSafe(`${what} at ${iso(now())}: ${answerText(answer)}.`);
      if (answer.status !== 200) throw new Stopped(`${what} failed (${answerText(answer)})`);
      return answer.body;
    };

    // Again while the new Worker and its set-up code (missing: a 503) reach every place, as the earlier runs do.
    const { installationName, name, email } = ADMIN;
    const giveUpAt = clock() + SETUP_RETRY_LIMIT_MS;
    let setup;
    let repeated = false;
    for (;; repeated = true) {
      setup = await step(() => client.post("/api/v1/setup", { code: setupCode, installationName, name, email, password }));
      const spreading = setup.status === 0 || setup.status === 404 || setup.status >= 500 || setup.refusal === "setup_code_replaced";
      if (setup.status === 200 || !spreading || clock() >= giveUpAt) break;
      await step(() => fx.sleep(SETUP_RETRY_MS));
    }
    // Closed after a repeat: an earlier one took effect and its reply was lost. The sign-in proves the password.
    if (repeated && setup.refusal === "setup_closed") printSafe("Set-up is closed after a repeat: going on to the sign-in.");
    else expect200("Set-up", setup);
    expect200("Sign-in", await step(() => client.post("/api/v1/session/sign-in", { email, password })));
    const session = expect200("Session read", await step(() => client.get("/api/v1/session")));
    const accountId = session?.accountId;
    remember(accountId);
    if (session?.signedIn !== true || typeof accountId !== "string") throw new Stopped("the sign-in made no session");

    const settings = expect200("Settings read", await step(() => client.get("/api/v1/settings")));
    const { version, maxDays } = settings?.agentAccess ?? {};
    const saved = expect200("Turning agent access on", await step(() => client.post("/api/v1/settings/agent-access", { accountId, version, enabled: true, maxDays })));
    if (saved?.agentAccess?.enabled !== true) throw new Stopped("agent access is still off");

    const asked = { accountId, name: "Acceptance run", kind: "read", projects: "all", expiresInDays: 1, currentPassword: password };
    const made = await step(() => client.post("/api/v1/account/access-tokens", asked));
    remember(made.body?.token);
    remember(made.body?.entry?.id);
    const token = expect200("Making the token", made)?.token;
    if (typeof token !== "string" || !TOKEN.test(token)) throw new Stopped("the token has another form than expected");
    return token;
  }

  /** The burst, and once more a little over a minute later when it was too slow to show anything. */
  async function tryLimit(origin, token, deployedAt) {
    for (let number = 1; number <= 2; number += 1) {
      const at = iso(now());
      printSafe(`Burst ${number} at ${at}: ${REQUESTS} requests over ${LANES} connections.`);
      const burst = { at, sinceDeployMs: clock() - deployedAt, facts: null };
      observed.bursts.push(burst);
      const facts = summariseBurst(await step(() => fx.burst({ origin, path: PROJECTS_PATH, token, total: REQUESTS, lanes: LANES, limitMs: BURST_LIMIT_MS, signal })));
      const answeredAt = clock();
      burst.facts = facts;
      const { result, reasons } = judgeBurst(facts);
      printSafe(`Burst ${number}: ${result}${reasons.length > 0 ? `: ${reasons.join("; ")}` : ""}.`);
      if (result !== "shows nothing" || number === 2) return;
      printSafe(`Waiting ${RETRY_WAIT_MS / 1000} seconds, then trying once more.`);
      await waitUntil(answeredAt + RETRY_WAIT_MS);
    }
  }

  /** One request with the made-up value in its address, and what the product owner sees of it in Cloudflare's log. */
  async function checkLog(origin) {
    const value = madeUpValue();
    remember(value);
    remember(value.slice(TOKEN_PREFIX.length));
    let at;
    let reply;
    for (let resends = 0; resends <= LOG_CHECK_RESENDS; resends += 1) {
      if (resends > 0) await step(() => fx.sleep(LOG_CHECK_RETRY_MS));
      at = iso(now());
      reply = await step(() => createClient(origin).get(`${LOG_CHECK_PATH}?q=${value}`));
      if (reply.status !== 0) break;
    }
    const { status, refusal } = reply;
    observed.logCheck = { at, status, refusal, answer: status === 0 ? "not asked" : NOT_ANSWERED };
    printSafe(`Request with a made-up value in its address at ${at}: ${answerText(reply)}.`);
    if (status === 0) return;
    printSafe(`Before the clean-up, look in Cloudflare's log: the dashboard, account "${ACCOUNT_NAME}", Workers & Pages, ${WORKER}, Observability.`);
    printSafe(`Find the request GET ${LOG_CHECK_PATH} of ${at}; the log may need a few minutes to show it. Open it and read its address wherever it stands.`);
    printSafe("  h  hidden: no value follows the path anywhere: nothing, or only a word in its place such as REDACTED");
    printSafe("  s  shown: ?q= and a run of small letters follows the path, anywhere");
    printSafe("  n  the request is not in the log yet: you are asked again");
    const endsAt = clock() + QUESTION_LIMIT_MS;
    let key = "n";
    for (let left = QUESTION_LIMIT_MS; key === "n" && left > 0; left = endsAt - clock()) {
      const question = `Press h, s or n, within ${Math.ceil(left / 60_000)} minutes: `;
      key = await step(() => orNull(() => fx.askKey(question, Object.keys(LOG_ANSWERS), { limitMs: left })));
      if (key) observed.logCheck.answer = LOG_ANSWERS[key];
    }
    printSafe(`Cloudflare's log: ${observed.logCheck.answer}.`);
  }

  /** Always once the deploy has started, and not ended by an interrupt. */
  async function cleanup() {
    let deleteExit = "unknown";
    let confirmedGone = false;
    for (let number = 1; number <= CLEANUP_TRIES && !confirmedGone; number += 1) {
      if (number > 1) await orNull(() => fx.cleanupSleep(CLEANUP_RETRY_MS));
      // The listing decides, so a delete that fails is not the end of it.
      const deleted = await orNull(() => fx.wrangler(["delete", "--name", WORKER, "--force"], { cleanup: true, accountId: observed.accountId }));
      if (deleteExit !== 0) deleteExit = deleted?.code ?? "unknown";
      confirmedGone = isNotFound(await orNull(() => listSecrets(observed.accountId, { cleanup: true })), WORKER);
    }
    observed.cleanup = { deleteExit, confirmedGone };
    printSafe(`Clean-up at ${iso(now())}: delete exit ${deleteExit}, Worker gone: ${yesNo(confirmedGone)}.`);
    // Fixed text, never withheld.
    if (!confirmedGone) print(`${LEFT_DEPLOYED}: ${WORKER}. Delete it by hand: ${MANUAL_DELETE}.`);
  }

  async function finish() {
    // One that came after the last step that looks for it, or during the clean-up.
    if (signal?.aborted) observed.stopped ??= "interrupted";
    if (withheld) observed.error ??= "a printed line would have held a secret value";
    observed.finishedAt = iso(now());
    let record = buildRunRecord(observed);
    let text = buildRecordMarkdown(observed);
    if (unsafe(JSON.stringify(record)) || unsafe(text)) {
      print("The record was withheld: it would have held a secret value.");
      const { startedAt, finishedAt } = record;
      const cleaned = record.cleanup && { confirmedGone: record.cleanup.confirmedGone };
      record = { startedAt, finishedAt, cleanup: cleaned, stopped: "the record was withheld", exitCode: 1, result: "fail" };
      const left = cleaned?.confirmedGone === "no" ? ` ${LEFT_DEPLOYED}: ${WORKER}. Delete it by hand.` : "";
      text = `# Access tokens on Cloudflare: run record\n\nThe record was withheld: it would have held a secret value. Result: FAIL.${left}\n`;
    }
    const file = await orNull(() => fx.writeRecord(observed.startedAt.slice(0, 10), text));
    // The name holds the date alone. Fixed text from here on, so that what is printed and the record agree.
    print(file ? `Record written: deploy/acceptance/runs/${path.basename(file)}.` : "The record could not be written.");
    const passed = record.exitCode === 0 && Boolean(file);
    print(`Result: ${passed ? "PASS" : "FAIL"}.`);
    return { ...record, exitCode: passed ? 0 : 1, result: passed ? "pass" : "fail" };
  }
}

// ---------------------------------------------------------------------------------------------
// The real effects.

/**
 * The burst: `lanes` connections, each kept open and carrying one request at a time, share `total` GET requests with
 * the token in the `Authorization` header. Nothing is sent twice. Resolves to `{ answers, connections }`: an answer is
 * `{ status, retryAfter, startedAt, endedAt }` on `clock`, status 0 when none came, and the connections are those a
 * whole answer came over. At `limitMs`, or when `signal` aborts, what is open is given up and nothing more is sent.
 */
export function createBurst({ clock = monotonicNow } = {}) {
  return async ({ origin, path: route, token, total, lanes, limitMs, signal }) => {
    const url = new URL(route, origin);
    const transport = url.protocol === "https:" ? https : http;
    const headers = { accept: "application/json", authorization: `Bearer ${token}` };
    const sockets = new Set();
    const open = new Set();
    const answers = [];
    let left = total;
    const stop = () => {
      left = 0;
      for (const request of open) request.destroy();
    };
    const send = (agent) =>
      new Promise((resolve) => {
        const startedAt = clock();
        const request = transport.request(url, { agent, headers });
        // Only the first call counts: a request closes after its answer has ended.
        const end = (status, retryAfter = null) => {
          if (!open.delete(request)) return;
          answers.push({ status, retryAfter, startedAt, endedAt: clock() });
          resolve();
        };
        open.add(request);
        request.on("response", (response) => {
          const { socket } = response;
          response.on("error", () => end(0));
          response.on("end", () => {
            sockets.add(socket);
            end(response.statusCode, response.headers["retry-after"]);
          });
          response.resume();
        });
        request.on("error", () => end(0));
        request.on("close", () => end(0));
        request.end();
      });
    const lane = async () => {
      const agent = new transport.Agent({ keepAlive: true, maxSockets: 1 });
      while (left > 0) {
        left -= 1;
        await send(agent);
      }
      agent.destroy();
    };
    if (signal?.aborted) return { answers, connections: 0 };
    const timer = setTimeout(stop, limitMs);
    signal?.addEventListener("abort", stop, { once: true });
    await Promise.all(Array.from({ length: lanes }, lane));
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    return { answers, connections: sockets.size };
  };
}

/** Asks for one of `keys`; null at the time limit, when the terminal closes, and at an interrupt, which it passes on. */
export function createAskKey({ input, output, onInterrupt, signal }) {
  return async (question, keys, { limitMs }) => {
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), limitMs);
    const terminal = createTerminal({ input, output, onInterrupt, signal: AbortSignal.any([signal, limit.signal]) });
    const key = await orNull(() => terminal.readKey(question, keys));
    clearTimeout(timer);
    return key;
  };
}

/** Writes the record to `dir/tokens-‹date›.md`, or `-2`, `-3`… when that exists; never overwrites. */
export function createRecordWriter({ dir }) {
  return async (date, text) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AcceptanceError("A record date was refused.");
    await mkdir(dir, { recursive: true });
    for (let suffix = 1; suffix <= 99; suffix += 1) {
      const file = path.join(dir, `tokens-${date}${suffix === 1 ? "" : `-${suffix}`}.md`);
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

/** What `main` gives the run. What would start or ask something is passed in, for the tests. */
export function createRealEffects({ root, signal, onInterrupt, env = process.env, spawnImpl = spawn, input = process.stdin, output = process.stdout }) {
  const started = { root, worker: WORKER, env: { ...env, WRANGLER_SEND_METRICS: "false" }, signal, spawnImpl };
  return {
    wrangler: createWranglerRunner(started),
    deployCommand: createDeployCommand(started),
    fetch: createFreshConnectionFetch({ timeoutMs: REQUEST_TIMEOUT_MS }),
    burst: createBurst(),
    askKey: createAskKey({ input, output, onInterrupt, signal }),
    now: Date.now,
    clock: monotonicNow,
    sleep: (ms) => delay(ms, undefined, { signal }),
    cleanupSleep: (ms) => delay(ms),
    print: (line) => console.log(line),
    writeRecord: createRecordWriter({ dir: path.join(root, "deploy", "acceptance", "runs") }),
    sourceRevision: createSourceRevision({ root }),
  };
}

/** Refuses (2), starting nothing, without exactly the flag or without a terminal; else runs and answers the run's exit code. */
export async function runFromCommandLine({ argv, terminal, print = (line) => console.log(line), createEffects, signal }) {
  if (argv.length !== 1 || argv[0] !== CONFIRM_FLAG) {
    print(USAGE);
    return 2;
  }
  if (!terminal) {
    print("This run asks a question, so it needs a terminal for its input and output. Nothing was started.");
    return 2;
  }
  const { exitCode } = await runTokensAcceptance(createEffects({ signal }), { signal });
  return exitCode;
}

/**
 * Watches `target` (the process) for what ends a run: the first interrupt of any kind aborts it, which starts the
 * clean-up; a second ends the process. `exitCodeOf(code)` is 1 once a rejection went unhandled.
 */
export function watchProcess({ target = process, controller, print = (line) => console.log(line) }) {
  let unhandled = false;
  const byHand = `The Worker ${WORKER} may still be there. Delete it by hand: ${MANUAL_DELETE}.`;
  const onInterrupt = () => {
    if (controller.signal.aborted) {
      print(`Interrupted again: the clean-up did not finish. ${byHand}`);
      target.exit(130);
      return;
    }
    print("Interrupt received: ending the current step, then cleaning up.");
    controller.abort();
  };
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) target.on(name, onInterrupt);
  target.on("unhandledRejection", () => {
    unhandled = true;
    print("An unhandled rejection occurred in the acceptance run.");
  });
  target.on("uncaughtException", () => {
    print(`The acceptance run met an uncaught error and ends. ${byHand}`);
    target.exit(1);
  });
  return { onInterrupt, exitCodeOf: (code) => (unhandled ? 1 : code) };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const controller = new AbortController();
  const { onInterrupt, exitCodeOf } = watchProcess({ controller });
  const code = await runFromCommandLine({
    argv: process.argv.slice(2),
    terminal: isTerminal(process.stdin, process.stdout),
    signal: controller.signal,
    createEffects: ({ signal }) => createRealEffects({ root, signal, onInterrupt }),
  });
  process.exitCode = exitCodeOf(code);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
