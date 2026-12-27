#!/usr/bin/env node
// Story 1.13, spec 5: the deployed administrator recovery run on Cloudflare (D-14, criterion 14).
// Run from Kevin's workstation with Wrangler signed in to the "PhySec Site Studio" test account,
// only after Kevin's go-ahead for the run and his approval of the Worker's name, in site-studio/:
//
//   node deploy/acceptance/admin-recovery.mjs --name <throwaway test Worker> --confirm-cloudflare
//
// Without both options, or with a name that is not a throwaway test Worker (`site-studio-test-`
// and short lower-case words), it prints its usage line and starts nothing.
//
// What it does: checks the account (`wrangler whoami`) and that the Worker does not exist, and
// stops before deploying anything otherwise; deploys it with `npm run deploy:cloudflare -- --name
// <worker>`; completes set-up through the API with a generated throwaway administrator; then three
// times: runs `npm run recover:cloudflare -- --email <admin> --name <worker> --url <address>`, reads
// the code from its output in memory, notes the moment the command exits, and only then posts the
// use once a second with a fresh generated password until it answers `{}` or 60 seconds pass,
// noting every reply; then posts one more use of the same code, which must be refused. After a
// refusal from a copy still holding an older code, it posts that use again once a second, at most
// `SECOND_USE_FOLLOW_UPS` (10) more times, until a copy holding the current code refuses it. It
// signs in once with the newest password, then deletes the Worker in a `finally` (also after a
// failure or an interrupt) and checks it is gone. It writes the record to deploy/acceptance/runs/.
//
// Secrets: the deployment key and the set-up code the deploy prints, the recovery codes and every
// password stay in memory. Both commands run with their output piped and read in memory, never
// inherited or echoed (review A8). No secret is printed, written to a file or the record, or put on
// a command line. A line or a record that would hold one, or anything shaped like one (24 symbols of
// the code alphabet, or 43 base64url characters), is withheld.
//
// Clocks: every interval (the 60-second window from the command's exit, the once-a-second uses, the
// set-up retries) is measured on one monotonic clock (`clock`, `performance.now()`), so a change to
// the workstation's clock cannot shorten or lengthen it; wall time (`now`) gives only the record's
// UTC timestamps. The record names the commit the run was made from and whether the checkout had
// local changes (PR 25 review round 1).
//
// Every outside effect is passed in to `runAdminRecoveryAcceptance`, so the whole run can be tried
// against stand-ins (tests/admin-recovery-acceptance.test.mjs). `main` builds the real effects.
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { childEnvironment, wranglerSpawn } from "../../scripts/deploy-cloudflare.mjs";
import {
  ACCOUNT_NAME,
  AcceptanceError,
  checkAccount,
  createBrowser,
  createFreshConnectionFetch,
  createLineCollector,
  fixedMessage,
  isNotFound,
  killTree,
  readDeployLines,
} from "./two-step.mjs";
import { RUNS, SECOND_USE_FOLLOW_UPS, buildRecordMarkdown, buildRunRecord, holdsAny, repliesText, yesNo } from "./admin-recovery-record.mjs";

export { RUNS, SECOND_USE_FOLLOW_UPS };
export const ACCOUNT = ACCOUNT_NAME;
export const CONFIRM_FLAG = "--confirm-cloudflare";
export const USAGE = `Usage: node deploy/acceptance/admin-recovery.mjs --name ‹throwaway test Worker, site-studio-test-…› ${CONFIRM_FLAG}. Nothing was started.`;
export const ADMIN = Object.freeze({ installationName: "Acceptance 113", name: "Acceptance Administrator", email: "admin-113@example.test" });

/** A use counts when it succeeds within this time of the recovery command's exit (criterion 14). */
export const USE_WINDOW_MS = 60_000;
/** Uses are posted once a second. */
export const USE_INTERVAL_MS = 1_000;
export const USE_REQUEST_TIMEOUT_MS = 10_000;
export const DEPLOY_TIMEOUT_MS = 10 * 60_000;
export const RECOVER_TIMEOUT_MS = 3 * 60_000;
export const WRANGLER_TIMEOUT_MS = 3 * 60_000;
export const SETUP_RETRY_LIMIT_MS = 180_000;
export const RETRY_MS = 5_000;
export const CLEANUP_CONFIRM_TRIES = 3;
export const CLEANUP_CONFIRM_RETRY_MS = 10_000;
/** How long a killed child may take to close its pipes before the run goes on without it. */
export const KILL_GRACE_MS = 10_000;

/** Replies the matrix expects in the window before success: noted, not failures. */
export const WINDOW_REPLIES = Object.freeze(["admin_recovery_replaced", "admin_recovery_not_issued", "admin_recovery_code_wrong", "admin_recovery_wait"]);
/**
 * Replies in the window that are transport or load noise and say nothing about recovery: noted with
 * their counts as transient, not failures (ruling of 2026-12-09). The 60-second limit still holds,
 * so a use whose reply was lost fails by time. Never applied to the second use.
 */
export const TRANSIENT_REPLIES = Object.freeze(["no answer", "signin_busy"]);
/**
 * Replies that come from a Worker copy holding the current code and refuse the used code: the
 * installation's attempt answers `admin_recovery_not_issued` for the current code once used
 * (adminRecoveryStore.ts `attempt`), and the use answers `admin_recovery_used` only to the loser of
 * two uses at once. The spec's matrix names `admin_recovery_used`; either counts (ruled 2026-12-09).
 * `admin_recovery_not_issued` also comes from a copy holding no code at all (handlers.ts
 * `adminRecoveryMatched`), as copies can while the first code spreads (run 1).
 */
export const SECOND_USE_SETTLED = Object.freeze(["admin_recovery_used", "admin_recovery_not_issued"]);
/**
 * `admin_recovery_replaced`: the repeat use reached a Worker copy still holding an older code, whose
 * fingerprint the installation recorded as replaced when the current code was first presented (an
 * older code never presented, the installation records as replaced at that request, since a used
 * current code still outranks it: whole-story review #1). It is refused before the entered code is
 * compared. It shows the code was not accepted, not that a copy
 * holding the current code refused it (ruled 2026-12-09: it counts as refused). After it, the use is
 * posted again once a second, at most `SECOND_USE_FOLLOW_UPS` more times, until a settled reply.
 * The limit is short on purpose: a settled reply only strengthens the evidence (the pass does not
 * depend on it), and it keeps the gap before the next run's command small. In the first deployed
 * run the repeat use was posted about a second after a success that came 3.6 s after the command's
 * exit; old copies had answered for up to 6.5 s after the exit in the earlier runs.
 */
export const SECOND_USE_OLDER_COPY = "admin_recovery_replaced";
/** Every reply that counts as "refused, as expected" for the second use of a used code. */
export const SECOND_USE_REFUSALS = Object.freeze([...SECOND_USE_SETTLED, SECOND_USE_OLDER_COPY]);

const USE_ROUTE = "/api/v1/admin-recovery/use";
const iso = (ms) => new Date(ms).toISOString();

class Interrupted extends Error {}

// ---------------------------------------------------------------------------------------------
// The command line.

const WORKER_NAME = /^site-studio-test-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WORKER_NAME_MAX = 40;

/** A throwaway test Worker's name: `site-studio-test-` and short lower-case words, at most 40 characters. */
export function isThrowawayWorkerName(name) {
  return typeof name === "string" && name.length <= WORKER_NAME_MAX && WORKER_NAME.test(name);
}

/** `{ worker }` when the command line holds exactly `--name <throwaway Worker>` and the confirmation flag; else `{ error: true }`. */
export function parseRunnerArgs(argv) {
  let worker;
  let confirmed = false;
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === CONFIRM_FLAG) {
      if (confirmed) return { error: true };
      confirmed = true;
      continue;
    }
    let value;
    if (token === "--name") {
      value = argv[index + 1];
      index += 1;
    } else if (typeof token === "string" && token.startsWith("--name=")) {
      value = token.slice("--name=".length);
    } else {
      return { error: true };
    }
    if (worker !== undefined || !isThrowawayWorkerName(value)) return { error: true };
    worker = value;
  }
  if (!confirmed || worker === undefined) return { error: true };
  return { worker };
}

// ---------------------------------------------------------------------------------------------
// Reading output, and keeping secrets out of it.

const CODE_SYMBOL = "[A-HJ-NP-Z2-9]";
const CODE_GROUPED = `${CODE_SYMBOL}{4}(?:-${CODE_SYMBOL}{4}){5}`;
const SHAPES = [new RegExp(`${CODE_SYMBOL}{24}`), new RegExp(CODE_GROUPED), /[A-Za-z0-9_-]{43}/];

/** Whether `text` holds anything shaped like a secret: 24 code symbols (bare or in groups of four) or 43 base64url characters. */
export function secretShaped(text) {
  const haystack = String(text);
  return SHAPES.some((shape) => shape.test(haystack));
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The recovery command's code line for `email` on standard output: `{ code, codeLines }`, the code as printed. */
export function readRecoverLines(lines, email) {
  const pattern = new RegExp(`^Administrator recovery code for ${escapeRegExp(email)}: (${CODE_GROUPED})\\s*$`);
  let code = null;
  let codeLines = 0;
  for (const line of lines) {
    if (line.stream !== "out") continue;
    const match = pattern.exec(line.text);
    if (!match) continue;
    codeLines += 1;
    code = match[1];
  }
  return { code, codeLines };
}

/** A reply as the record names it: "ok" for a success, its refusal code, "no answer", or "status n". */
export function replyLabel(answer) {
  if (answer.status === 200) return "ok";
  if (answer.refusal) return answer.refusal;
  if (answer.status === 0) return "no answer";
  return `status ${answer.status}`;
}

const WORKERS_ADDRESS = (worker) => new RegExp(`^https://${escapeRegExp(worker)}\\.[a-z0-9-]+\\.workers\\.dev$`);

/** The deploy's reported address as an origin, when it is this Worker's workers.dev address; else null. */
export function workerOrigin(address, worker) {
  if (typeof address !== "string") return null;
  const origin = address.replace(/\/+$/, "");
  return WORKERS_ADDRESS(worker).test(origin) ? origin : null;
}

const WRANGLER_VERSION = /(?:^|\s)v?(\d{1,3}\.\d{1,3}\.\d{1,4})(?:\s|$)/m;

// ---------------------------------------------------------------------------------------------
// The run.

/**
 * The whole run with every outside effect injected:
 * - `wrangler(args, { accountId, cleanup })` resolves to `{ code, timedOut, stdout, stderr }`;
 * - `deployCommand(worker, { accountId })` resolves to `{ code, timedOut, lines: [{ stream, text, at }] }`;
 * - `recoverCommand(worker, { email, url, accountId })` resolves to `{ code, timedOut, lines, startedAt, exitedAt }`,
 *   `exitedAt` the monotonic `clock` reading when the command's process exited;
 * - `fetch`, `now` (wall time, for the record's UTC timestamps only), `sleep`, `print(line)`,
 *   `writeRecord(date, text)` (resolves to the file's path), and optionally `clock` (a monotonic
 *   clock in milliseconds for every interval, the one `recoverCommand`'s readings are on;
 *   `monotonicNow` when not given), `cleanupSleep`,
 *   `generatePassword()` and `sourceRevision()` (resolves to `{ commit, localChanges }`).
 * Resolves to the record (with `exitCode` and `recordFile`); `exitCode` is 1 when the record could
 * not be written.
 */
export async function runAdminRecoveryAcceptance(effects, { worker, signal } = {}) {
  if (!isThrowawayWorkerName(worker)) throw new AcceptanceError("A Worker name that is not a throwaway test Worker was refused.");
  const fx = { generatePassword: () => randomBytes(32).toString("base64url"), ...effects };
  const { now, sleep, print } = fx;
  const clock = fx.clock ?? monotonicNow;
  const startedAt = iso(now());
  const observed = { startedAt, worker, wranglerVersion: "unknown", source: null, account: null, safety: null, deploy: null, setup: null, runs: [], signIn: null, cleanup: null, stopped: null, error: null };
  const secrets = [];
  const pages = [];
  const remember = (value) => {
    if (typeof value === "string" && value.length > 0 && !secrets.includes(value)) secrets.push(value);
  };
  const knownSecrets = () => [...secrets, ...pages.map((page) => page.jar.header()).filter(Boolean)];
  const unsafe = (text) => holdsAny(text, knownSecrets()) || secretShaped(text);
  const checkAbort = () => {
    if (signal?.aborted) throw new Interrupted("interrupted");
  };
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

  // Wrangler's version, read locally from the pinned package.
  try {
    const version = await fx.wrangler(["--version"], { accountId: null });
    const match = version.code === 0 ? WRANGLER_VERSION.exec(String(version.stdout ?? "")) : null;
    if (match) observed.wranglerVersion = match[1];
  } catch {
    // Recorded as unknown.
  }

  // Safety, before anything is deployed. Nothing is deleted when it stops here.
  // A call that throws (Wrangler could not be started) counts as a failed check, so the run still
  // stops with a record.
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
  printSafe(`Run started at ${startedAt} on ${worker} (Wrangler ${observed.wranglerVersion}). Account check: ${account.ok ? "pass" : "FAIL"}.`);
  if (!account.ok) {
    observed.stopped = "wrong account, or the account check failed: nothing deployed";
    printSafe(`Stopped: the signed-in Wrangler account is not only "${ACCOUNT}", or it could not be checked. Nothing was deployed.`);
    return finish();
  }
  const accountId = account.id;
  const wrangler = (args, options = {}) => fx.wrangler(args, { ...options, accountId });
  const listSecrets = (options = {}) => wrangler(["secret", "list", "--name", worker, "--format", "json"], options);
  let listing;
  try {
    listing = await listSecrets();
  } catch {
    listing = { code: null, timedOut: false, stdout: "", stderr: "" };
  }
  observed.safety = { notFound: yesNo(isNotFound(listing, worker)), exitCode: listing.code };
  if (signal?.aborted) {
    observed.stopped = "interrupted: nothing deployed";
    printSafe("Interrupted before anything was deployed.");
    return finish();
  }
  printSafe(`Safety listing at ${iso(now())}: ${observed.safety.notFound === "yes" ? "pass" : "FAIL"} (exit ${listing.code}).`);
  if (observed.safety.notFound !== "yes") {
    observed.stopped = "Worker name in use, or its listing failed: nothing deployed";
    printSafe(`Stopped: ${worker} is already in use, or its listing failed. Nothing was deployed or deleted.`);
    return finish();
  }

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
    await cleanup();
  }
  return finish();

  async function finish() {
    // An interrupt that came after the last step checked for one (during the final sign-in or the
    // clean-up) still fails the run: no PASS and no exit code 0 after an interrupt. The clean-up
    // has already run, independent of the signal.
    if (signal?.aborted && !observed.stopped) {
      observed.stopped = "interrupted";
      printSafe("Interrupted: the run does not count.");
    }
    observed.finishedAt = iso(now());
    let record = buildRunRecord(observed);
    let text = buildRecordMarkdown(observed);
    if (unsafe(JSON.stringify(record)) || unsafe(text)) {
      print("The record was withheld: it would have held a secret value.");
      // Nothing that held the value is handed back or written either.
      record = buildRunRecord({ startedAt: observed.startedAt, finishedAt: observed.finishedAt, worker, wranglerVersion: "unknown", stopped: "record withheld: it would have held a secret value", cleanup: observed.cleanup });
      text = buildRecordMarkdown(record);
    }
    let recordFile = null;
    try {
      recordFile = await fx.writeRecord(record.startedAt.slice(0, 10), text);
      print(`Record written to ${recordFile}.`);
    } catch {
      print("The record could not be written.");
    }
    // A run whose record could not be written does not pass, whatever it found.
    const exitCode = recordFile ? record.exitCode : 1;
    print(`Result: ${exitCode === 0 ? "PASS" : "FAIL"}.`);
    return { ...record, exitCode, recordFile };
  }

  async function cleanup() {
    let deleteExit = null;
    let confirmedGone = false;
    try {
      const deleted = await wrangler(["delete", "--name", worker, "--force"], { cleanup: true });
      deleteExit = deleted.code;
    } catch {
      deleteExit = "failed to run";
    }
    for (let tryNumber = 1; tryNumber <= CLEANUP_CONFIRM_TRIES; tryNumber += 1) {
      try {
        if (isNotFound(await listSecrets({ cleanup: true }), worker)) {
          confirmedGone = true;
          break;
        }
      } catch {
        // Counted as not confirmed.
      }
      if (tryNumber < CLEANUP_CONFIRM_TRIES) await (fx.cleanupSleep ?? sleep)(CLEANUP_CONFIRM_RETRY_MS).catch(() => {});
    }
    observed.cleanup = { deleteExit, confirmedGone: yesNo(confirmedGone), pass: confirmedGone };
    printSafe(`Clean-up at ${iso(now())}: delete exit ${deleteExit}, Worker gone: ${yesNo(confirmedGone)}.`);
    if (!confirmedGone) printSafe(`NOT CONFIRMED: check the account by hand for ${worker} and delete it.`);
  }

  async function runAll() {
    // The deploy: `npm run deploy:cloudflare -- --name <worker>`, its output read in memory.
    checkAbort();
    const deployed = await fx.deployCommand(worker, { accountId });
    const out = readDeployLines(deployed.lines ?? []);
    remember(out.key);
    remember(out.setupCode);
    const origin = workerOrigin(out.address, worker);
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
    const browser = (timeoutMs) => {
      const page = createBrowser({ fetchImpl: fx.fetch, origin, timeoutMs });
      pages.push(page);
      return page;
    };

    // Set-up through the API with a throwaway administrator, retried only while the new code
    // reaches every copy of the Worker (as story 1.6's run does).
    const password = fx.generatePassword();
    remember(password);
    const setupPage = browser();
    const setupStarted = clock();
    let setup;
    let retries = 0;
    for (;;) {
      checkAbort();
      setup = await setupPage.post("/api/v1/setup", { code: out.setupCode, installationName: ADMIN.installationName, name: ADMIN.name, email: ADMIN.email, password });
      const transient = setup.status === 0 || setup.status === 404 || setup.status >= 500;
      const retry = transient || setup.refusal === "setup_code_not_configured" || setup.refusal === "setup_code_replaced";
      if (setup.status === 200 || !retry || clock() - setupStarted >= SETUP_RETRY_LIMIT_MS) break;
      retries += 1;
      await sleep(RETRY_MS);
    }
    observed.setup = { status: setup.status, refusal: setup.refusal, retries };
    printSafe(`Set-up at ${iso(now())}: status ${setup.status}${setup.refusal ? ` (${setup.refusal})` : ""}, retries ${retries}.`);
    if (setup.status !== 200) {
      observed.stopped = "set-up failed";
      return;
    }

    const usePage = browser(USE_REQUEST_TIMEOUT_MS);
    let newestPassword = null;
    for (let number = 1; number <= RUNS; number += 1) {
      checkAbort();
      const run = await oneRun(number, usePage, origin);
      if (run.newestPassword) newestPassword = run.newestPassword;
      observed.runs.push(run.record);
      const entry = run.record;
      printSafe(`Run ${number} at ${iso(now())}: ${entry.pass ? "pass" : "FAIL"}; command exit ${entry.command.exitCode}; seconds to success ${entry.seconds ?? "none"}; replies ${entry.replies.map((reply) => `${reply.reply}×${reply.count}`).join(", ") || "none"}; second use ${entry.secondUse.replies.length ? repliesText(entry.secondUse.replies) : "not tried"} (${entry.secondUse.pass ? "pass" : "FAIL"}${entry.secondUse.replies.length ? `, settled ${entry.secondUse.settled}` : ""}).`);
    }

    // Sign in once with the newest password.
    checkAbort();
    if (!newestPassword) {
      observed.signIn = { notRun: "no use succeeded", pass: false };
      return;
    }
    const signInPage = browser();
    const signedIn = await signInPage.post("/api/v1/session/sign-in", { email: ADMIN.email, password: newestPassword });
    const secondStep = signedIn.body?.secondStep === true;
    observed.signIn = { status: signedIn.status, secondStep: yesNo(secondStep), pass: signedIn.status === 200 && !secondStep && typeof signedIn.body?.name === "string" };
    printSafe(`Sign-in at ${iso(now())}: status ${signedIn.status}, second step asked ${yesNo(secondStep)}: ${observed.signIn.pass ? "pass" : "FAIL"}.`);
  }

  /** One timed run: the command, the uses in the window from its exit, the second use. */
  async function oneRun(number, page, origin) {
    const command = await fx.recoverCommand(worker, { email: ADMIN.email, url: origin, accountId });
    const { code, codeLines } = readRecoverLines(command.lines ?? [], ADMIN.email);
    if (code) {
      remember(code);
      remember(code.replace(/-/g, ""));
    }
    checkAbort();
    const record = {
      number,
      command: { exitCode: command.code, timedOut: yesNo(command.timedOut), codeLines },
      succeeded: "no",
      seconds: null,
      pass: false,
      replies: [],
      transientReplies: [],
      unexpectedReplies: [],
      secondUse: { reply: null, replies: [], settled: "no", pass: false },
    };
    if (command.code !== 0 || command.timedOut || codeLines !== 1 || !code || typeof command.exitedAt !== "number") return { record, newestPassword: null };

    // The window starts when the command's process exited, never before; `exitedAt` and every reading
    // below are on the monotonic clock.
    const exitAt = command.exitedAt;
    let newestPassword = null;
    let successMs = null;
    const note = (reply) => {
      const last = record.replies.at(-1);
      if (last && last.reply === reply) last.count += 1;
      else record.replies.push({ reply, count: 1 });
    };
    for (;;) {
      checkAbort();
      const attemptAt = clock();
      if (attemptAt - exitAt >= USE_WINDOW_MS) break;
      const candidate = fx.generatePassword();
      remember(candidate);
      const answer = await page.post(USE_ROUTE, { code, password: candidate });
      const arrivedAt = clock();
      const reply = replyLabel(answer);
      note(reply);
      if (reply === "ok") {
        newestPassword = candidate;
        record.succeeded = "yes";
        successMs = arrivedAt - exitAt;
        // Rounded for the record only; the pass test below uses the exact milliseconds.
        record.seconds = Math.round(successMs / 100) / 10;
        break;
      }
      if (TRANSIENT_REPLIES.includes(reply)) {
        const seen = record.transientReplies.find((entry) => entry.reply === reply);
        if (seen) seen.count += 1;
        else record.transientReplies.push({ reply, count: 1 });
      } else if (!WINDOW_REPLIES.includes(reply) && !record.unexpectedReplies.includes(reply)) {
        record.unexpectedReplies.push(reply);
      }
      const wait = attemptAt + USE_INTERVAL_MS - clock();
      if (wait > 0) await sleep(wait);
    }
    record.pass = record.succeeded === "yes" && successMs !== null && successMs <= USE_WINDOW_MS && record.unexpectedReplies.length === 0;

    // One more use of the same code: it must be refused. A refusal from a copy still holding an
    // older code (`admin_recovery_replaced`) is followed by more uses, once a second, until a copy
    // holding the current code refuses it or the follow-ups run out. Any success fails the run.
    if (record.succeeded === "yes") {
      const replies = [];
      let reply = null;
      for (let tryNumber = 0; tryNumber <= SECOND_USE_FOLLOW_UPS; tryNumber += 1) {
        checkAbort();
        const attemptAt = clock();
        const candidate = fx.generatePassword();
        remember(candidate);
        const again = await page.post(USE_ROUTE, { code, password: candidate });
        reply = replyLabel(again);
        const last = replies.at(-1);
        if (last && last.reply === reply) last.count += 1;
        else replies.push({ reply, count: 1 });
        if (reply === "ok") newestPassword = candidate;
        if (reply !== SECOND_USE_OLDER_COPY || tryNumber === SECOND_USE_FOLLOW_UPS) break;
        const wait = attemptAt + USE_INTERVAL_MS - clock();
        if (wait > 0) await sleep(wait);
      }
      record.secondUse = {
        reply,
        replies,
        settled: yesNo(SECOND_USE_SETTLED.includes(reply)),
        pass: replies.every((entry) => SECOND_USE_REFUSALS.includes(entry.reply)),
      };
    }
    return { record, newestPassword };
  }
}

// ---------------------------------------------------------------------------------------------
// The real effects, for `main`. Each factory takes `spawnImpl`, so tests can check what would be
// started without starting anything.

function assertWorker(worker, given) {
  if (!isThrowawayWorkerName(worker) || given !== worker) throw new AcceptanceError(`A Worker name other than ${worker} was refused.`);
}

/**
 * Watches a child: lines kept in memory, a time limit, an interrupt, the moment its process exited
 * (on `now`, the caller's clock: the monotonic one for the recovery command).
 */
function watchChild(child, { now, timeoutMs, signal, kill, collectLines = true }) {
  return new Promise((resolve) => {
    const lines = [];
    const stdout = [];
    const stderr = [];
    const out = createLineCollector("out", lines, now);
    const err = createLineCollector("err", lines, now);
    const onOut = (chunk) => (collectLines ? out.push(chunk) : stdout.push(Buffer.from(chunk)));
    const onErr = (chunk) => (collectLines ? err.push(chunk) : stderr.push(Buffer.from(chunk)));
    child.stdout?.on("data", onOut);
    child.stderr?.on("data", onErr);
    let timedOut = false;
    let settled = false;
    let exitedAt = null;
    // After a kill, a child whose shell has exited may never close its pipes (on Windows a
    // grandchild can still hold them): settle anyway after a grace period, so the run reaches its
    // clean-up rather than hanging. Then the collectors are detached and this end of both pipes is
    // destroyed, so a descendant still holding a pipe cannot keep the runner's process alive. A
    // child that closes normally keeps the `close` path, which collects all its output.
    let graceTimer = null;
    const letGo = () => {
      child.stdout?.off("data", onOut);
      child.stderr?.off("data", onErr);
      child.stdout?.destroy();
      child.stderr?.destroy();
      // Nor does the child's own handle, if the kill did not end it.
      child.unref?.();
      done(null);
    };
    const stop = () => {
      kill();
      if (graceTimer === null) graceTimer = setTimeout(letGo, KILL_GRACE_MS);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    const onAbort = () => stop();
    signal?.addEventListener("abort", onAbort, { once: true });
    child.once("exit", () => {
      exitedAt = now();
    });
    function done(code) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (graceTimer !== null) clearTimeout(graceTimer);
      signal?.removeEventListener("abort", onAbort);
      out.end();
      err.end();
      if (exitedAt === null) exitedAt = now();
      resolve({ code, timedOut, lines, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8"), exitedAt });
    }
    child.once("error", () => done(null));
    child.once("close", (code) => done(code));
  });
}

/**
 * The deploy command, `npm run deploy:cloudflare -- --name <worker>`, one command string with a shell
 * (npm on Windows needs one). Standard input ignored; both outputs piped and kept in memory as lines,
 * never inherited. SITE_SURVEY_DEPLOYMENT_KEY is removed from its environment, so a new key is
 * generated; CLOUDFLARE_ACCOUNT_ID is set.
 */
export function createDeployCommand({ root, worker, env = process.env, spawnImpl = spawn, now = Date.now, platform = process.platform, timeoutMs = DEPLOY_TIMEOUT_MS, signal } = {}) {
  return (given, { accountId } = {}) => {
    assertWorker(worker, given);
    const childEnv = { ...childEnvironment(env) };
    if (accountId) childEnv.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (signal?.aborted) return Promise.resolve({ code: null, timedOut: false, lines: [] });
    const ownGroup = platform !== "win32";
    const child = spawnImpl(`npm run deploy:cloudflare -- --name ${worker}`, { cwd: root, shell: true, detached: ownGroup, env: childEnv, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    return watchChild(child, { now, timeoutMs, signal, kill: () => killTree(child, { spawnImpl, platform, group: ownGroup }) }).then(({ code, timedOut, lines }) => ({ code, timedOut, lines }));
  };
}

const SAFE_EMAIL = /^[a-z0-9.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

/**
 * The recovery command, `npm run recover:cloudflare -- --email <admin> --name <worker> --url
 * <address>`, one command string with a shell; every value in it is checked first (the run's
 * Worker, its own workers.dev address, a plain email). Standard input ignored; both outputs piped
 * and kept in memory as lines, never inherited. Resolves with `startedAt` and `exitedAt`, readings of
 * the monotonic `clock` (the runner's own) when it started and when its process exited.
 */
export function createRecoverCommand({ root, worker, env = process.env, spawnImpl = spawn, clock = monotonicNow, platform = process.platform, timeoutMs = RECOVER_TIMEOUT_MS, signal } = {}) {
  return (given, { email, url, accountId } = {}) => {
    assertWorker(worker, given);
    if (typeof email !== "string" || !SAFE_EMAIL.test(email)) throw new AcceptanceError("An email that is not a plain test address was refused.");
    if (workerOrigin(url, worker) !== url) throw new AcceptanceError("An address that is not the Worker's own workers.dev address was refused.");
    const childEnv = { ...childEnvironment(env) };
    if (accountId) childEnv.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (signal?.aborted) return Promise.resolve({ code: null, timedOut: false, lines: [], startedAt: clock(), exitedAt: null });
    const ownGroup = platform !== "win32";
    const startedAt = clock();
    const child = spawnImpl(`npm run recover:cloudflare -- --email ${email} --name ${worker} --url ${url}`, { cwd: root, shell: true, detached: ownGroup, env: childEnv, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    return watchChild(child, { now: clock, timeoutMs, signal, kill: () => killTree(child, { spawnImpl, platform, group: ownGroup }) }).then(({ code, timedOut, lines, exitedAt }) => ({ code, timedOut, lines, startedAt, exitedAt }));
  };
}

/**
 * The project's pinned Wrangler through `wranglerSpawn` (no shell): standard input piped and ended,
 * outputs kept in memory, a time limit, never SITE_SURVEY_DEPLOYMENT_KEY in its environment. Every
 * `--name` must be the run's Worker. A call marked `cleanup` is not ended by an interrupt.
 */
export function createWranglerRunner({ root, worker, env = process.env, spawnImpl = spawn, now = Date.now, platform = process.platform, signal } = {}) {
  if (!isThrowawayWorkerName(worker)) throw new AcceptanceError("A Worker name that is not a throwaway test Worker was refused.");
  return (args, { timeoutMs = WRANGLER_TIMEOUT_MS, accountId = null, cleanup = false } = {}) => {
    // Only the separate `--name <worker>` form is accepted, and a call that names a Worker
    // (`delete`, `secret`) must name this one: without `--name`, Wrangler would use the Worker in
    // wrangler.toml.
    let named = false;
    for (let index = 0; index < args.length; index += 1) {
      if (typeof args[index] === "string" && args[index].startsWith("--name=")) throw new AcceptanceError("A --name= argument was refused.");
      if (args[index] === "--name") {
        assertWorker(worker, args[index + 1]);
        named = true;
      }
    }
    if ((args[0] === "delete" || args[0] === "secret") && !named) throw new AcceptanceError("A Worker call without --name was refused.");
    if (args.includes("tail")) throw new AcceptanceError("wrangler tail is not used by this run.");
    const spec = wranglerSpawn(root, args);
    const childEnv = { ...childEnvironment(env) };
    if (accountId) childEnv.CLOUDFLARE_ACCOUNT_ID = accountId;
    if (signal?.aborted && !cleanup) return Promise.resolve({ code: null, timedOut: false, stdout: "", stderr: "" });
    const child = spawnImpl(spec.command, spec.args, { ...spec.options, env: childEnv, stdio: ["pipe", "pipe", "pipe"] });
    child.stdin?.on("error", () => {});
    child.stdin?.end("");
    return watchChild(child, { now, timeoutMs, signal: cleanup ? undefined : signal, kill: () => killTree(child, { spawnImpl, platform }), collectLines: false }).then(({ code, timedOut, stdout, stderr }) => ({ code, timedOut, stdout, stderr }));
  };
}

/** Writes the record to `dir/admin-recovery-‹date›.md`, or `-2`, `-3`… when that exists; never overwrites. */
export function createRecordWriter({ dir }) {
  return async (date, text) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AcceptanceError("A record date was refused.");
    await mkdir(dir, { recursive: true });
    for (let suffix = 1; suffix <= 99; suffix += 1) {
      const file = path.join(dir, `admin-recovery-${date}${suffix === 1 ? "" : `-${suffix}`}.md`);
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

/** Milliseconds on a monotonic clock: for intervals only, never a date. */
export function monotonicNow() {
  return performance.now();
}

const COMMIT = /^[0-9a-f]{40}$/;

/**
 * Reads the commit checked out at `root` (`git rev-parse HEAD`) and whether `root` (site-studio/,
 * what is deployed) has local changes, tracked or untracked, leaving out the run records folder,
 * which earlier runs write to (`git status --porcelain`), with no shell. Resolves to `{ commit,
 * localChanges }`: the full commit id or "unknown", and "yes", "no" or "unknown".
 */
export function createSourceRevision({ root, execFileImpl = execFile } = {}) {
  const git = (args) =>
    new Promise((resolve) => {
      try {
        execFileImpl("git", args, { cwd: root, windowsHide: true, timeout: 30_000 }, (error, stdout) => resolve(error ? null : String(stdout)));
      } catch {
        resolve(null);
      }
    });
  return async () => {
    const head = await git(["rev-parse", "HEAD"]);
    const status = await git(["status", "--porcelain", "--", ".", ":(exclude)deploy/acceptance/runs"]);
    const commit = head !== null && COMMIT.test(head.trim()) ? head.trim() : "unknown";
    const localChanges = status === null ? "unknown" : yesNo(status.trim().length > 0);
    return { commit, localChanges };
  };
}

/** The real effects `main` gives `runAdminRecoveryAcceptance`. */
export function createRealEffects({ root, worker, signal, env = process.env, spawnImpl = spawn, platform = process.platform, print = (line) => console.log(line) } = {}) {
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
    wrangler: createWranglerRunner({ root, worker, env, spawnImpl, platform, signal }),
    deployCommand: createDeployCommand({ root, worker, env, spawnImpl, platform, signal }),
    recoverCommand: createRecoverCommand({ root, worker, env, spawnImpl, platform, signal, clock: monotonicNow }),
    fetch: createFreshConnectionFetch({ timeoutMs: USE_REQUEST_TIMEOUT_MS }),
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
 * The command line: refuses, starting nothing, unless it holds `--name <throwaway Worker>` and the
 * confirmation flag; otherwise builds the effects and runs. Resolves to the exit code (2 for a
 * refusal).
 */
export async function runFromCommandLine({ argv, print = (line) => console.log(line), createEffects, signal }) {
  const options = parseRunnerArgs(argv);
  if (options.error) {
    print(USAGE);
    return 2;
  }
  const record = await runAdminRecoveryAcceptance(createEffects({ worker: options.worker, signal }), { worker: options.worker, signal });
  // One exit code, computed by the run's `finish` (1 when the record could not be written): the line
  // printed and the code returned are the same.
  print(`Run finished at ${record.finishedAt}: exit code ${record.exitCode}${record.stopped ? ` (stopped: ${record.stopped})` : ""}.`);
  return record.exitCode;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const argv = process.argv.slice(2);
  const worker = parseRunnerArgs(argv).worker ?? "the test Worker";
  const controller = new AbortController();
  let interrupts = 0;
  const onSignal = () => {
    interrupts += 1;
    if (interrupts === 1) {
      console.log(`Interrupt received: ending the current step, then deleting ${worker}.`);
      controller.abort();
      return;
    }
    console.log(`Interrupted again: clean-up did not finish. Delete ${worker} by hand and check it is gone.`);
    process.exit(130);
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  process.on("unhandledRejection", () => {
    console.error("An unhandled rejection occurred in the acceptance run.");
    process.exitCode = 1;
  });
  try {
    process.exitCode = await runFromCommandLine({ argv, signal: controller.signal, createEffects: ({ worker: name, signal }) => createRealEffects({ root, worker: name, signal }) });
  } catch {
    console.error(`The acceptance run failed before it could record its result. Check the account for ${worker} by hand.`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
