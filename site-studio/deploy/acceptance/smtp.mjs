#!/usr/bin/env node
// Story 1.18, spec 4: the real run of experiment R13, email by SMTP on both hosts (D-1, D-2, D-5, D-21).
// Run by the product owner, in their own terminal, from site-studio/, only after their go-ahead for the run,
// with Wrangler signed in to the "PhySec Site Studio" test account:
//
//   node deploy/acceptance/smtp.mjs --name <throwaway test Worker, ending in a> --confirm-cloudflare
//
// Without both options, or where input or output is not a terminal, it says so and starts nothing.
//
// What it does: checks the account and that neither Worker exists (the installation's, and the clock
// probe's: the same name with its last `a` as `b`); looks up the mail server's number; prints the names and
// the run's temporary folder; asks at hidden prompts for the mailbox's address, user name and password; then
// - Cloudflare: deploys the app, sets it up, and sends the mailbox a test message by each form of encryption;
//   then tries a wrong password once, and the server by its number, so that its certificate names another
//   host, once by each form; asks whether the messages arrived; asks every test route; runs the clock probe;
// - self-hosted: the same under workerd, with the same build and the delivered configuration;
// - asks whether Cloudflare's log showed the reason for the refused certificate;
// - cleans up, also after a failure or an interrupt: email off on each installation, both Workers deleted,
//   workerd stopped, the folder deleted, each checked;
// - writes deploy/acceptance/runs/smtp-‹date›.md, and adds whether the app password was removed.
//
// Secrets: what is typed, and every password, key and code made here, stays in this process's memory, but for
// what an installation is sent to store, and the self-hosted code and key, which workerd gets in its
// environment. None is put on a command line, in a file, in the output or in the record. Every printed line and
// every line of the record passes a guard that withholds one holding a secret, in any of its forms. The mail
// server's words are never read. Children run with their output piped and read in memory.
//
// Do not lock the mailbox: the typed password is not tried again on a host where the server refused it; the
// wrong password is tried once on each; the attempts by number use a made-up user name.
//
// Every outside effect is passed in to `runSmtpAcceptance`, so the whole run is tried against stand-ins
// (tests/smtp-acceptance.test.mjs). Intervals are measured on a monotonic clock; wall time gives UTC stamps only.
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { lookup } from "node:dns/promises";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer, isIPv4 } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { childEnvironment, generateDeploymentKey, generateSetupCode } from "../../scripts/deploy-cloudflare.mjs";
import { CONFIRM_FLAG, createDeployCommand, createSourceRevision, createWranglerRunner, monotonicNow, parseRunnerArgs, workerOrigin } from "./admin-recovery.mjs";
import { checkAddress, checkPassword, checkUser, createTerminal, isTerminal } from "./smtp-prompts.mjs";
import { FORMS, HOSTS, OUTCOMES, STEPS, buildRecordMarkdown, cleanupConfirmed, createSecretGuard, exitCodeFor, goesBackText, judgeHost, judgeNumber, mayHaveGone, outcomeText, remarksOn } from "./smtp-record.mjs";
import { ACCOUNT_NAME, AcceptanceError, checkAccount, createBrowser, createFreshConnectionFetch, deriveWorkerAddress, fixedMessage, isNotFound, iso, killTree, readDeployLines, refusalCode } from "./two-step.mjs";

export { CONFIRM_FLAG };

/** The mail server of the mailbox made for the run (D-2). No option changes it, so a typing mistake cannot send the password elsewhere. */
export const PROVIDER_HOST = "smtp.gmail.com";
export const USAGE = `Usage: node deploy/acceptance/smtp.mjs --name ‹throwaway test Worker, site-studio-test-…a› ${CONFIRM_FLAG}. Nothing was started.`;
export const ADMIN_NAME = "Acceptance Administrator";
/** The clock probe's configuration, from site-studio/. */
export const CLOCK_CONFIG = "deploy/probe/clock.wrangler.jsonc";
export const PROBE_CALLS = 3;

/** The test build's routes (shared/testRoutes.ts; a test compares them), none of which a deployed installation may have. */
export const TEST_ROUTES = Object.freeze([
  { method: "GET", path: "/api/v1/test/project-read" },
  { method: "POST", path: "/api/v1/test/project-change" },
  { method: "POST", path: "/api/v1/test/person-only" },
  { method: "GET", path: "/api/v1/test/reviewer-link" },
  { method: "POST", path: "/api/v1/test/update-secret" },
  { method: "POST", path: "/api/v1/test/unclassified" },
]);
/** A path nobody declares: what "not found" looks like. */
const CONTROL_ROUTE = { method: "GET", path: "/api/v1/test/no-such-route" };

const SETTINGS = "/api/v1/settings";
const SETTINGS_EMAIL = "/api/v1/settings/email";
const EMAIL_TEST = "/api/v1/settings/email/test";

/** A test message may take the product 50 seconds (D-10). */
export const TEST_REQUEST_TIMEOUT_MS = 75_000;
export const REQUEST_TIMEOUT_MS = 30_000;
const CLEANUP_REQUEST_TIMEOUT_MS = 15_000;
/** How long a request is repeated while a new version of a Worker, or its secret, spreads. */
export const SPREAD_LIMIT_MS = 180_000;
const RETRY_MS = 5_000;
const OFF_TRIES = 4;
const OFF_RETRY_MS = 3_000;
const CLEANUP_TRIES = 3;
const CLEANUP_RETRY_MS = 10_000;
const RUNTIME_START_TRIES = 200;

class Interrupted extends Error {}

/** The probe's Worker: the installation's name with its last `a` as `b` (D-1). */
const probeName = (worker) => `${worker.slice(0, -1)}b`;

/** `{ worker, probe }` for a good command line, else `{ error: true }`. */
export function parseSmtpArgs(argv) {
  const { worker } = parseRunnerArgs(argv);
  return worker?.endsWith("a") ? { worker, probe: probeName(worker) } : { error: true };
}

/** An installation's name for one message: the host and port to tell it by, and accents enough for several encoded words. */
export function installationNameFor(hostName, form, letters) {
  return `${hostName}, port ${form.port}, ${letters}: Prüfung, café, señor, Ångström, naïve`.normalize("NFC");
}

/** The test message's subject and first sentence, as server/email/messages.ts writes them (a test compares them). */
export const subjectFor = (name) => `Test message from ${name}`;
const sentenceFor = (name) => `This is a test message from Site Survey Design. If you can read it, email works for ${name}.`;

const madeUpPassword = () => randomBytes(24).toString("base64url");
const madeUpLetters = () => Array.from({ length: 6 }, () => String.fromCharCode(97 + randomInt(26))).join("");

/** No answer, or one from a copy of the Worker that is not ready. */
const notReady = ({ status }) => status === 0 || status === 404 || status >= 500;
const keyRefused = ({ refusal }) => refusal === "deployment_key_missing" || refusal === "deployment_key_mismatch";
const statusText = ({ status, refusal }) => refusal ?? (status === 0 ? "no answer" : `status ${status}`);

/** `observed` with every part filled in, for the words a record can hold. */
function sampleOf(observed) {
  const at = observed.startedAt;
  const attempts = [...OUTCOMES, "no answer", "not sent"].map((outcome) => ({ at, ms: 0, tries: 1, outcome, number: 250, step: "sign_in", refusal: null }));
  const tried = (attempt, more) => ({ attempt, notTried: null, ...more });
  const untried = { attempt: null, notTried: "the server had refused the sign-in with the typed password" };
  const hosts = attempts.map((attempt, index) => ({
    signedIn: index > 0,
    hostKind: [null, "unknown", "other"][index] ?? "selfhost",
    complete: true,
    messages: [tried(attempt, { answer: ["arrived", "in spam", "not there"][index], reading: ["both right", "subject wrong", "text wrong"][index] }), tried(attempt, { answer: "arrived", reading: "both wrong" })],
    wrong: index === 0 ? untried : tried(attempt),
    numbers: [tried(attempt), index === 0 ? untried : tried({ ...attempt, outcome: "timed_out", step: "reply" })],
  }));
  // A host whose attempts by number were both dropped while securing: that answer, its result and its question.
  const arrived = () => tried(attempts[0], { answer: "arrived", reading: "both right" });
  const dropped = () => tried({ ...attempts[0], outcome: "connection_lost", number: null, step: "secure" });
  hosts.push({ signedIn: true, hostKind: "selfhost", complete: true, messages: [arrived(), arrived()], wrong: tried(attempts[0]), numbers: [dropped(), dropped()] });
  const cleanup = ["Email turned off", `Worker ${observed.worker} deleted`, "workerd stopped", "The temporary folder deleted"].flatMap((what) => ["confirmed", "NOT CONFIRMED"].map((state) => ({ what, state })));
  const filled = (index) => ({ ...observed, hosts: { cloudflare: hosts[index], selfhost: hosts[(index + 1) % hosts.length] }, cleanup, withheld: true, selfHostedStarted: true, reasons: {}, log: { answer: "yes", reason: "something else" }, removed: index % 2 ? "yes" : "no", stopped: { why: "interrupted", where: "the start" }, later: [{ why: "interrupted", where: "the start" }], d21: { routes: { entries: TEST_ROUTES.map((route) => ({ ...route, answer: "not found" })) }, clock: {} } });
  return hosts.map((_, index) => buildRecordMarkdown(filled(index))).join("\n");
}

/**
 * The whole run. `effects`:
 * - `wrangler.installation` and `wrangler.probe`, a runner for each Worker; `deployCommand(worker, { accountId })`;
 * - `fetch`, `lookup(name)`, `terminal` (`readHidden(question)`, `readKey(question, keys)`);
 * - `makeFolder()`, `startInstallation({ folder, setupCode, deploymentKey })` (`{ origin, reasons() }`),
 *   `startProbe({ folder })` (`{ origin }`), `stopRuntimes()` and `deleteFolder(folder)`, which answer whether it is so;
 * - `writeRecord(date, text)` (the file's path), `rewriteRecord(file, text)`, `print(line)`;
 * - `root`, the repository's site-studio/, where the record goes;
 * - `now` (wall time), `clock` (monotonic), `sleep`, `cleanupSleep`, `sourceRevision()`, `versions()`.
 * Resolves to `{ exitCode, stopped, hosts, recordFile, finishedAt }`: nothing that could hold a secret.
 */
export async function runSmtpAcceptance(effects, { worker, signal } = {}) {
  const { probe } = parseSmtpArgs(["--name", String(worker), CONFIRM_FLAG]);
  if (!probe) throw new AcceptanceError("A Worker name that is not a throwaway test Worker ending in a was refused.");
  const { now, clock } = effects;
  const guard = createSecretGuard();
  const letters = madeUpLetters();
  const observed = { startedAt: iso(now()), worker, probe, provider: PROVIDER_HOST, versions: {}, hosts: {}, d21: { clock: {} }, cleanup: [], removed: null, stopped: null, later: [], withheld: false };
  /** What the clean-up has to undo. */
  const made = { accountId: null, folder: null, workers: [], runtimes: false, installations: [] };
  let mailbox = null;
  let where = "the start";
  let cleaning = false;

  // --- Lines, steps, interrupts.

  const said = [];
  function say(line) {
    said.push(line);
    if (guard.holds(line)) {
      observed.withheld = true;
      effects.print("A line was withheld: it would have held a secret value.");
    } else effects.print(line);
  }
  const checkInterrupt = () => {
    if (signal?.aborted) throw new Interrupted("interrupted");
  };
  /** Waits for `work`, but not past an interrupt. */
  function interruptible(work) {
    if (!signal) return work;
    return new Promise((resolve, reject) => {
      const stop = () => reject(new Interrupted("interrupted"));
      if (signal.aborted) stop();
      signal.addEventListener("abort", stop, { once: true });
      Promise.resolve(work).then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
    });
  }
  /** Runs `work` as the step `name`: where the record says the run stopped, if it stops there. */
  async function step(name, work) {
    checkInterrupt();
    where = name;
    const value = await work();
    checkInterrupt();
    return value;
  }
  const interrupted = (error) => error instanceof Interrupted || signal?.aborted === true;
  const noted = new Set();
  /** Notes why a part of the run stopped: the first reason is the run's, any other is listed after it. */
  function noteStop(error) {
    if (noted.has(error)) return;
    noted.add(error);
    const stop = { why: interrupted(error) ? "interrupted" : fixedMessage(error), where };
    if (observed.stopped) observed.later.push(stop);
    else observed.stopped = stop;
    say(`Stopped: ${stop.why}, at: ${where}.`);
  }
  const pause = (ms) => interruptible(effects.sleep(ms));

  // --- Requests.

  /** The run's `fetch`: a limit by route, ended at once by an interrupt, but not during the clean-up. */
  function guardedFetch(url, init) {
    const limit = cleaning ? CLEANUP_REQUEST_TIMEOUT_MS : url.endsWith(EMAIL_TEST) ? TEST_REQUEST_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
    const signals = [init.signal, AbortSignal.timeout(limit)];
    if (signal && !cleaning) signals.push(signal);
    const work = effects.fetch(url, { ...init, signal: AbortSignal.any(signals) });
    return cleaning ? work : interruptible(work);
  }
  /** A browser on an installation whose every cookie is known to the guard. `status` 0 is no answer. */
  function open(origin) {
    const page = createBrowser({ fetchImpl: guardedFetch, origin, timeoutMs: TEST_REQUEST_TIMEOUT_MS });
    const noted = async (work) => {
      const answer = await work;
      for (const pair of (page.jar.header() ?? "").split("; ")) {
        const value = pair.slice(pair.indexOf("=") + 1);
        if (value.length >= 8) guard.add(value);
      }
      if (!cleaning) checkInterrupt();
      return answer;
    };
    return { get: (route) => noted(page.get(route)), post: (route, body) => noted(page.post(route, body)) };
  }
  /** Asks until the answer is 200 or not worth repeating, at most `SPREAD_LIMIT_MS`. */
  async function persist(ask, again = notReady) {
    const started = clock();
    for (let tries = 1; ; tries += 1) {
      const answer = await ask();
      if (answer.status === 200 || !again(answer) || clock() - started >= SPREAD_LIMIT_MS) return { ...answer, tries };
      await pause(RETRY_MS);
    }
  }
  const need = (answer, what) => {
    if (answer.status !== 200) throw new AcceptanceError(`${what}: ${statusText(answer)}`);
    return answer;
  };

  // --- One installation.

  /** Signs in and reads the account the saves are bound to. */
  async function signIn(it) {
    it.page = open(it.origin);
    const ask = (work) => (cleaning ? work() : persist(work));
    const signedIn = need(await ask(() => it.page.post("/api/v1/session/sign-in", { email: mailbox.address, password: it.password })), "Sign-in failed");
    if (signedIn.body?.secondStep === true) throw new AcceptanceError("Sign-in asked for a second step");
    const session = need(await ask(() => it.page.get("/api/v1/session")), "The session could not be read");
    if (typeof session.body?.accountId !== "string") throw new AcceptanceError("The session named no account");
    it.accountId = session.body.accountId;
  }

  async function setUp(it, setupCode) {
    const body = { code: setupCode, installationName: "Acceptance 118", name: ADMIN_NAME, email: mailbox.address, password: it.password };
    const spreading = (answer) => notReady(answer) || answer.refusal === "setup_code_not_configured" || answer.refusal === "setup_code_replaced";
    const answer = await persist(() => it.page.post("/api/v1/setup", body), spreading);
    // Closed on a later try: an earlier one was taken and its answer lost. Signing in shows whether it was ours.
    if (!(answer.refusal === "setup_closed" && answer.tries > 1)) need(answer, "Set-up failed");
  }

  /** Saves a settings group on the version read just before it; a version that moved is read again. */
  async function save(it, route, group, bodyFrom) {
    const ask = async () => {
      const read = await it.page.get(SETTINGS);
      if (read.status !== 200) return read;
      const current = read.body?.[group];
      if (!Number.isInteger(current?.version)) throw new AcceptanceError("The settings could not be read");
      return it.page.post(route, { accountId: it.accountId, version: current.version, ...bodyFrom(current) });
    };
    const saved = need(await persist(ask, (answer) => notReady(answer) || keyRefused(answer) || answer.refusal === "settings_changed"), "A save failed");
    const version = saved.body?.[group]?.version;
    if (!Number.isInteger(version)) throw new AcceptanceError("A save answered no version");
    return version;
  }

  /**
   * Saves the mail server and sends one test message through it. It is sent again only after a refusal that
   * certainly sent nothing. The server's words are in the answer and are not read. `place.attempt` gets the
   * result before the request goes out, as "no answer", so that a run cut off meanwhile still records it.
   */
  async function attempt(place, it, form, server, { user, password }) {
    guard.addSignIn(user, password);
    it.saveStarted = true;
    const details = { service: "smtp", sender: mailbox.address, host: server, port: form.port, encryption: form.encryption, user, password };
    const version = await save(it, SETTINGS_EMAIL, "email", () => details);
    const result = { tries: 0 };
    const ask = async () => {
      Object.assign(result, { at: iso(now()), ms: null, tries: result.tries + 1, outcome: "no answer", number: null, step: null, refusal: null });
      place.attempt = result;
      const begun = clock();
      const answer = await it.page.post(EMAIL_TEST, { accountId: it.accountId, version });
      result.ms = clock() - begun;
      readInto(result, answer);
      return answer;
    };
    await persist(ask, (given) => keyRefused(given) || given.status === 404);
    return result;
  }
  function readInto(result, answer) {
    const { status, body, refusal } = answer;
    if (status === 200 && OUTCOMES.includes(body?.outcome)) {
      result.outcome = body.outcome;
      result.number = Number.isInteger(body.status) ? body.status : null;
      result.step = STEPS.includes(body.step) ? body.step : null;
    } else if (keyRefused(answer) || (status >= 300 && status < 500)) {
      // The installation refused before any send. A 5xx of another kind may have come after one.
      result.outcome = "not sent";
      result.refusal = refusal ?? `status ${status}`;
    }
  }

  /** Everything tried on one host (the notes' order), then the questions about its two messages. */
  async function tryHost(kind, it) {
    const name = HOSTS[kind];
    const notes = { signedIn: false, hostKind: null, messages: FORMS.map(() => ({ attempt: null, notTried: null, answer: null, reading: null })), wrong: { form: null, attempt: null, notTried: null }, numbers: FORMS.map(() => ({ attempt: null, notTried: null })), complete: false };
    observed.hosts[kind] = notes;
    const tell = (what, form, result) => say(`${name}, ${what}, port ${form.port}: ${outcomeText(result)}${result.number ? ` ${result.number}` : ""}${result.step ? ` at ${result.step}` : ""}, ${(result.ms / 1000).toFixed(1)} s.`);
    const subjects = [];

    async function tryAll() {
      await step(`${name}: set-up`, () => setUp(it, it.setupCode));
      await step(`${name}: sign-in`, () => signIn(it));
      notes.signedIn = true;
      const settings = await step(`${name}: reading the settings`, async () => need(await persist(() => it.page.get(SETTINGS)), "The settings could not be read"));
      notes.hostKind = settings.body?.host === null ? "unknown" : (Object.keys(HOSTS).find((known) => known === settings.body?.host) ?? "other");
      say(`${name}: set up and signed in; Settings names the host as ${notes.hostKind}.`);

      let passwordRefused = false;
      for (const [index, form] of FORMS.entries()) {
        if (passwordRefused) {
          notes.messages[index].notTried = "the server had refused the sign-in with the typed password";
          continue;
        }
        subjects[index] = installationNameFor(name, form, letters);
        await step(`${name}: the installation's name for port ${form.port}`, () =>
          save(it, `${SETTINGS}/installation`, "installation", ({ publicAddress }) => ({ installationName: subjects[index], publicAddress })),
        );
        const result = await step(`${name}: the message by port ${form.port}`, () => attempt(notes.messages[index], it, form, PROVIDER_HOST, mailbox));
        tell("message", form, result);
        passwordRefused = result.outcome === "refused" && result.step === "sign_in";
      }

      // A name of their own: should one of these deliver after all, it is not taken for a message asked about below.
      await step(`${name}: the installation's name for the attempts that should send nothing`, () =>
        save(it, `${SETTINGS}/installation`, "installation", ({ publicAddress }) => ({ installationName: `${name}, should not arrive, ${letters}`, publicAddress })),
      );
      if (passwordRefused) notes.wrong.notTried = "the server had refused the sign-in with the typed password";
      else {
        const form = FORMS[Math.max(0, notes.messages.findIndex((message) => message.attempt?.outcome === "accepted"))];
        notes.wrong.form = form;
        await step(`${name}: the wrong password`, () => attempt(notes.wrong, it, form, PROVIDER_HOST, { user: mailbox.user, password: madeUpPassword() }));
        tell("wrong password", form, notes.wrong.attempt);
      }

      for (const [index, form] of FORMS.entries()) {
        // A made-up user too: a certificate wrongly taken must not cost the mailbox a failed sign-in.
        const madeUp = { user: `nobody-${madeUpLetters()}@example.invalid`, password: madeUpPassword() };
        const result = await step(`${name}: the server by its number, port ${form.port}`, () => attempt(notes.numbers[index], it, form, observed.number, madeUp));
        tell(`server by its number (wrong certificate: ${judgeNumber(form, result)})`, form, result);
      }
    }

    async function askAll() {
      const asked = FORMS.map((form, index) => ({ form, message: notes.messages[index], subject: subjects[index] })).filter(({ message }) => mayHaveGone(message.attempt));
      if (asked.length === 0) return;
      say(`Look in the mailbox now, also in its spam folder. Wait a few minutes before you answer "not there".`);
      for (const { form, message, subject } of asked) {
        say(`${name}, port ${form.port}. Subject: ${subjectFor(subject)}`);
        say(`  It begins: ${sentenceFor(subject)}`);
        message.answer = await askKey(`${name}: the question about port ${form.port}`, "Did this message arrive?", { a: "arrived", s: "in spam", n: "not there" });
        if (message.answer !== "not there") message.reading = await askKey(`${name}: the question about the text on port ${form.port}`, "Do its subject and text read exactly as printed above?", { b: "both right", s: "subject wrong", t: "text wrong", w: "both wrong" });
      }
    }

    let failure = null;
    try {
      await tryAll();
      notes.complete = true;
    } catch (error) {
      failure = error;
      noteStop(error);
      if (interrupted(error)) throw error;
    }
    // Also after a failure: the messages that went are what the run is for.
    await askAll();
    if (failure) throw failure;
  }

  /** One question answered with one key; the chosen answer's words are shown and answered. */
  async function askKey(name, question, choices) {
    const offered = Object.entries(choices).map(([key, words]) => `${key} = ${words}`).join(", ");
    const key = await step(name, () => interruptible(effects.terminal.readKey(`${question} [${offered}] `, Object.keys(choices))));
    say(`  ${choices[key]}`);
    return choices[key];
  }

  // --- Before anything is deployed.

  async function check() {
    try {
      observed.source = await effects.sourceRevision();
      Object.assign(observed.versions, effects.versions());
    } catch {
      // Recorded as unknown.
    }
    try {
      const version = await effects.wrangler.installation(["--version"], {});
      observed.versions.wrangler = version.code === 0 ? /(?:^|\s)v?(\d{1,3}\.\d{1,3}\.\d{1,4})(?:\s|$)/m.exec(version.stdout)?.[1] : undefined;
    } catch {
      // Recorded as unknown.
    }
    const account = await step("the account check", async () => checkAccount(await effects.wrangler.installation(["whoami", "--json"], {}).catch(() => null)));
    observed.accountOk = account.ok;
    if (!account.ok) throw new AcceptanceError(`The signed-in Wrangler account is not only "${ACCOUNT_NAME}", or could not be checked. Nothing was deployed`);
    made.accountId = account.id;
    for (const [name, runner] of [[worker, effects.wrangler.installation], [probe, effects.wrangler.probe]]) {
      const free = await step("the check that the names are free", async () => isNotFound(await list(runner, name), name));
      if (!free) throw new AcceptanceError(`The Worker ${name} exists, or its listing failed. Nothing was deployed or deleted`);
    }
    observed.namesFree = true;
    const number = await step("looking up the mail server's number", () => interruptible(effects.lookup(PROVIDER_HOST)));
    if (!isIPv4(String(number))) throw new AcceptanceError("The mail server's IPv4 number could not be looked up. Nothing was deployed");
    observed.number = number;
  }
  const list = (runner, name, options = {}) => runner(["secret", "list", "--name", name, "--format", "json"], { accountId: made.accountId, ...options });

  async function askMailbox() {
    // A value that the run's own fixed text holds would have that text withheld, so it is asked again.
    // It is taken from the record filled in with a sample, the lines already printed, this function's own text
    // (every line it can print) and the paths.
    const ordinary = [buildRecordMarkdown({ ...observed, hosts: {} }), sampleOf(observed), ...said, runSmtpAcceptance.toString(), made.folder, effects.root, ...Object.values(HOSTS).flatMap((name) => FORMS.map((form) => sentenceFor(installationNameFor(name, form, letters)))), ADMIN_NAME, ...OUTCOMES, ...STEPS].join("\n");
    async function ask(name, question, checked) {
      for (;;) {
        const typed = await step(`the prompt for the ${name}`, () => interruptible(effects.terminal.readHidden(question)));
        const { value, problem } = checked(typed);
        const trial = createSecretGuard();
        trial.add(value);
        if (value !== undefined && !trial.holdsValue(ordinary)) {
          guard.add(typed);
          guard.add(value);
          return value;
        }
        say(problem ?? `That ${name} cannot be told from the run's ordinary text, so it could not be kept out of the output.`);
      }
    }
    say(`The mail server is ${PROVIDER_HOST}. Nothing you type next is shown, not even its length.`);
    const address = await ask("address", "The mailbox's address: ", checkAddress);
    const user = await ask("user name", "Its user name (Enter for the address): ", (text) => checkUser(text, address));
    const password = await ask("password", "Its app password: ", (text) => checkPassword(text, user));
    guard.addSignIn(user, password);
    mailbox = { address, user, password };
  }

  // --- The two hosts.

  function newInstallation(kind, origin, setupCode) {
    const it = { kind, origin, setupCode, password: madeUpPassword(), accountId: null, page: open(origin), saveStarted: false };
    guard.add(it.password);
    made.installations.push(it);
    return it;
  }

  function deployInstallation() {
    const { accountId } = made;
    return step("Cloudflare: the deploy", async () => {
      say(`Deploying ${worker}. This takes a minute or two.`);
      made.workers.push(worker);
      const deployed = await effects.deployCommand(worker, { accountId });
      const out = readDeployLines(deployed.lines ?? []);
      guard.add(out.key);
      guard.add(out.setupCode);
      const address = workerOrigin(out.address, worker);
      if (deployed.code !== 0 || deployed.timedOut || out.setupCodeLines !== 1 || !address) throw new AcceptanceError("The deploy failed");
      return { origin: address, setupCode: out.setupCode };
    });
  }

  async function cloudflare({ origin, setupCode }) {
    const { accountId } = made;
    await tryHost("cloudflare", newInstallation("cloudflare", origin, setupCode));
    await older("routes", () => step("Cloudflare: the test routes", () => askTestRoutes(made.installations[0])));
    await older("cloudflare", () =>
      step("Cloudflare: the clock probe", async () => {
        made.workers.push(probe);
        const deployed = await effects.wrangler.probe(["deploy", "--config", CLOCK_CONFIG, "--name", probe], { accountId });
        if (deployed.code !== 0 || deployed.timedOut) throw new AcceptanceError("its deploy failed");
        return readClock(deriveWorkerAddress(origin, probe));
      }),
    );
  }

  async function selfHosted() {
    const { folder } = made;
    const started = await step("Self-hosted: starting the installation", async () => {
      const [setupCode, deploymentKey] = [generateSetupCode(), generateDeploymentKey()];
      guard.add(setupCode);
      guard.add(deploymentKey);
      made.runtimes = true;
      return { ...(await effects.startInstallation({ folder, setupCode, deploymentKey })), setupCode };
    });
    observed.selfHostedStarted = true;
    try {
      await tryHost("selfhost", newInstallation("selfhost", started.origin, started.setupCode));
    } finally {
      observed.reasons = started.reasons();
    }
    await older("selfhost", () =>
      step("Self-hosted: the clock probe", async () => {
        const built = await effects.wrangler.probe(["deploy", "--dry-run", "--outdir", path.join(folder, "probe"), "--config", CLOCK_CONFIG, "--name", probe], { accountId: made.accountId });
        if (built.code !== 0 || built.timedOut) throw new AcceptanceError("it could not be built");
        const { origin } = await effects.startProbe({ folder });
        return readClock(origin);
      }),
    );
  }

  /** One of D-21's answers: a failure is recorded and the run goes on, since they do not decide the gate. */
  async function older(which, work) {
    let found;
    try {
      found = await work();
    } catch (error) {
      if (interrupted(error)) throw error;
      found = { notRun: fixedMessage(error) };
    }
    if (which === "routes") observed.d21.routes = found;
    else observed.d21.clock[which] = found;
    say(which === "routes" ? `Test routes on Cloudflare: ${found.notRun ?? (found.same ? "all not found" : "NOT all not found")}.` : `Clock probe, ${HOSTS[which]}: ${found.notRun ?? found.values.map((value) => `${value} ms`).join(", ")}.`);
  }

  async function askTestRoutes(it) {
    const entries = [];
    for (const route of [CONTROL_ROUTE, ...TEST_ROUTES]) {
      const { status, refusal } = await persist(() => (route.method === "GET" ? it.page.get(route.path) : it.page.post(route.path, {})), ({ status: given }) => given === 0 || given >= 500);
      entries.push({ ...route, answer: status === 404 && refusal === "not_found" ? "not found" : statusText({ status, refusal }) });
    }
    return { entries, same: entries.every(({ answer }) => answer === "not found") };
  }

  async function readClock(origin) {
    const page = open(origin);
    const values = [];
    while (values.length < PROBE_CALLS) {
      const { body } = need(await persist(() => page.get("/clock")), "it did not answer");
      if (Object.keys(body ?? {}).join() !== "differenceMs" || !Number.isFinite(body.differenceMs)) throw new AcceptanceError("it answered something else than one number");
      values.push(body.differenceMs);
    }
    return { values };
  }

  async function askLog() {
    const numbers = observed.hosts.cloudflare?.numbers.map(({ attempt: given }, index) => ({ form: FORMS[index], given })).filter(({ given }) => given) ?? [];
    if (numbers.length === 0) return;
    say(`Before the clean-up, look at Cloudflare's log: the dashboard, Workers & Pages, ${worker}, Observability.`);
    for (const { form, given } of numbers) say(`  The attempt by number on port ${form.port} started at ${given.at} (UTC) and took ${(given.ms / 1000).toFixed(1)} s.`);
    const answer = await askKey("the question about Cloudflare's log", "Does the log show the reason the certificate was refused?", { y: "yes", n: "no", c: "could not tell" });
    observed.log = { answer, reason: null };
    if (answer === "yes") observed.log.reason = await askKey("the question about Cloudflare's log", "Which one does it name?", { n: "NotValidForName", o: "something else" });
  }

  // --- The clean-up: each part on its own, whatever the others did, and whether or not the run was interrupted.

  async function cleanUp() {
    cleaning = true;
    const note = (what, confirmed, byHand) => {
      observed.cleanup.push({ what, state: confirmed ? "confirmed" : "NOT CONFIRMED" });
      if (!confirmed) say(`NOT CONFIRMED: ${what}. ${byHand}`);
    };
    /** Tries `work` until it answers true; an error counts as no. */
    async function until(work, tries, wait) {
      for (let left = tries; left > 0; left -= 1) {
        if (await Promise.resolve().then(work).catch(() => false)) return true;
        if (left > 1) await effects.cleanupSleep(wait);
      }
      return false;
    }
    for (const it of made.installations) {
      if (!it.saveStarted) continue;
      note(`Email turned off, ${HOSTS[it.kind]}`, await until(() => turnOff(it), OFF_TRIES, OFF_RETRY_MS), "Until that installation is gone it holds the mail server's details: make sure that it is deleted, and remove the app password at the provider.");
    }
    for (const name of made.workers) {
      const runner = name === worker ? effects.wrangler.installation : effects.wrangler.probe;
      const gone = await until(
        async () => {
          // The listing decides, so a delete that fails is not the end of it.
          await runner(["delete", "--name", name, "--force"], { accountId: made.accountId, cleanup: true }).catch(() => null);
          return isNotFound(await list(runner, name, { cleanup: true }), name);
        },
        CLEANUP_TRIES,
        CLEANUP_RETRY_MS,
      );
      note(`Worker ${name} deleted`, gone, `Delete ${name} by hand in the dashboard of "${ACCOUNT_NAME}" and check that it is gone.`);
    }
    if (made.runtimes) note("workerd stopped", await until(() => effects.stopRuntimes(), CLEANUP_TRIES, CLEANUP_RETRY_MS), "End the process workerd by hand, for example in Task Manager.");
    if (made.folder) note("The temporary folder deleted", await until(() => effects.deleteFolder(made.folder), CLEANUP_TRIES, CLEANUP_RETRY_MS), `Delete it by hand: ${made.folder}`);
  }

  async function turnOff(it) {
    let read = await it.page.get(SETTINGS);
    if (read.status === 401) {
      await signIn(it);
      read = await it.page.get(SETTINGS);
    }
    const current = read.body?.email;
    if (read.status !== 200 || !Number.isInteger(current?.version)) return false;
    if (current.service === "off") return true;
    const saved = await it.page.post(SETTINGS_EMAIL, { accountId: it.accountId, version: current.version, service: "off" });
    return saved.status === 200 && saved.body?.email?.service === "off";
  }

  // --- The record.

  /** The record's text, each line that would hold a secret withheld. */
  function recordText() {
    const text = () => buildRecordMarkdown(observed).split("\n");
    if (text().some((line) => guard.holds(line))) observed.withheld = true;
    return text().map((line) => (guard.holds(line) ? "(A line was withheld: it would have held a secret value.)" : line)).join("\n");
  }

  async function finish() {
    /** Notes an interrupt not noted yet, and answers whether there was one. */
    const cutOff = () => {
      if (!signal?.aborted || observed.stopped) return false;
      observed.stopped = { why: "interrupted", where };
      return true;
    };
    cutOff();
    where = "writing the record";
    observed.finishedAt = iso(now());
    let exitCode = 1;
    let recordFile = null;
    const write = async (work) => {
      try {
        const text = recordText();
        recordFile = (await work(text)) ?? recordFile;
        exitCode = exitCodeFor(observed);
      } catch {
        exitCode = 1;
        say("The record could not be written.");
      }
    };
    const complete = async () => {
      where = "writing the record";
      if (recordFile) await write((text) => effects.rewriteRecord(recordFile, text));
    };
    await write((text) => effects.writeRecord(observed.startedAt.slice(0, 10), text));
    if (cutOff()) await complete();
    if (recordFile) say(`Record written to ${recordFile}.`);
    if (mailbox) {
      say("Now remove the app password, or the whole mailbox, at the provider. That always works, whatever else went wrong.");
      // After an interrupt nothing is asked: the record says "not confirmed".
      if (!signal?.aborted) {
        try {
          observed.removed = await askKey("the question about the app password", "Has the app password or the mailbox been removed?", { y: "yes", n: "no" });
        } catch {
          say("Not answered: the record says that the removal is not confirmed.");
        }
        if (cutOff() || observed.removed !== null) await complete();
        // One that came while the record was completed.
        if (cutOff()) await complete();
      }
    }
    const hosts = Object.fromEntries(Object.keys(HOSTS).map((kind) => [kind, judgeHost(observed.hosts[kind])]));
    for (const [kind, judged] of Object.entries(hosts)) {
      const { result, missing, goesBack } = judged;
      for (const remark of remarksOn(kind, observed.hosts[kind])) say(`${HOSTS[kind]}: ${remark}.`);
      say(`${HOSTS[kind]}: ${result}${missing.length ? ` (${missing.join("; ")})` : ""}.${goesBack ? ` ${goesBackText(judged)}.` : ""}`);
    }
    say(`Clean-up: ${cleanupConfirmed(observed.cleanup) ? "confirmed" : "NOT CONFIRMED, see above"}. The gate is the product owner's to rule.`);
    return { exitCode, stopped: observed.stopped, hosts, recordFile, finishedAt: observed.finishedAt };
  }

  say(`Run started at ${observed.startedAt}. The mail server is ${PROVIDER_HOST}.`);
  say("Do not type or paste anything until you are asked: until then this window shows it.");
  try {
    await check();
    await step("making the temporary folder", () => (made.folder = effects.makeFolder()));
    say("If this window is closed or the script breaks off, delete these by hand:");
    say(`  the Workers ${worker} and ${probe}, in the account "${ACCOUNT_NAME}"`);
    say(`  the folder ${made.folder}, after ending any process workerd`);
    await askMailbox();
    const deployed = await deployInstallation();
    // A failure on one host does not cost the other its turn; an interrupt ends both.
    for (const half of [() => cloudflare(deployed), selfHosted]) {
      try {
        await half();
      } catch (error) {
        noteStop(error);
        if (interrupted(error)) throw error;
      }
    }
  } catch (error) {
    noteStop(error);
  }
  try {
    if (!signal?.aborted) await askLog();
  } catch (error) {
    noteStop(error);
  }
  where = "the clean-up";
  if (made.folder || made.workers.length) say("Cleaning up.");
  await cleanUp();
  return finish();
}

// ---------------------------------------------------------------------------------------------
// The real effects, for `main`. Each factory takes what it would start or call, so that the tests see it.

/** Wrangler for the installation's Worker. Its deploy is `npm run deploy:cloudflare`'s, so one here is refused. */
export function createInstallationWrangler({ root, worker, ...options }) {
  const run = createWranglerRunner({ root, worker, ...options });
  return (args, given) => {
    if (args.includes("deploy")) throw new AcceptanceError("A Wrangler deploy of the installation was refused.");
    return run(args, given);
  };
}

/** Wrangler for the probe's Worker. A deploy must be one of the run's two, with its configuration and this name. */
export function createProbeWrangler({ root, probe, ...options }) {
  const run = createWranglerRunner({ root, worker: probe, ...options });
  return (args, given) => {
    if (args.includes("deploy")) {
      const rest = args[1] === "--dry-run" && args[2] === "--outdir" ? [args[0], ...args.slice(4)] : args;
      if (JSON.stringify(rest) !== JSON.stringify(["deploy", "--config", CLOCK_CONFIG, "--name", probe])) throw new AcceptanceError("A deploy without the probe's configuration and name was refused.");
    }
    return run(args, given);
  };
}

/** The delivered configuration with one line more: the set-up code's binding, read from the environment. */
export function withSetupCodeBinding(text) {
  const marker = /^([ \t]*)bindings = \[(\r?\n)/m;
  if (!marker.test(text)) throw new AcceptanceError("deploy/selfhost/config.capnp has no list of bindings.");
  return text.replace(marker, (line, indent, end) => `${line}${indent}  (name = "SETUP_CODE", fromEnvironment = "SETUP_CODE"),${end}`);
}

/** The probe's configuration under workerd, with the date and flags of its Wrangler configuration. */
export function clockRuntimeConfig(wranglerText) {
  const date = /"compatibility_date"\s*:\s*"([0-9-]+)"/.exec(wranglerText)?.[1];
  const flags = /"compatibility_flags"\s*:\s*(\[[^\]]*\])/.exec(wranglerText)?.[1];
  if (!date || !flags) throw new AcceptanceError("The clock probe's configuration has no compatibility date or flags.");
  return [
    'using Workerd = import "/workerd/workerd.capnp";',
    "const config :Workerd.Config = (",
    '  services = [(name = "main", worker = .clock), (name = "storage", disk = (path = "storage", writable = true))],',
    '  sockets = [(name = "http", address = "127.0.0.1:0", http = (), service = "main")],',
    ");",
    "const clock :Workerd.Worker = (",
    '  modules = [(name = "clock.js", esModule = embed "clock.js")],',
    `  compatibilityDate = "${date}",`,
    `  compatibilityFlags = ${flags},`,
    '  bindings = [(name = "CLOCK", durableObjectNamespace = "Clock")],',
    '  durableObjectNamespaces = [(className = "Clock", uniqueKey = "site-studio-clock-probe", enableSql = true)],',
    '  durableObjectStorage = (localDisk = "storage"),',
    ");",
    "",
  ].join("\n");
}

/** Each reason as workerd's log words it: on Linux it writes the first one out (seen with 1.20261117.1). */
const REASONS = { NotValidForName: ["NotValidForName", "certificate not valid for name"], UnknownIssuer: ["UnknownIssuer"] };

/** Notes whether a stream ever held one of the two reasons, keeping only its last few characters. */
function watchReasons(streams) {
  const held = Object.fromEntries(Object.keys(REASONS).map((reason) => [reason, false]));
  for (const stream of streams) {
    let tail = "";
    stream.setEncoding("utf8").on("data", (chunk) => {
      const text = tail + chunk;
      for (const [reason, words] of Object.entries(REASONS)) held[reason] ||= words.some((one) => text.includes(one));
      tail = text.slice(-40);
    });
  }
  return () => ({ ...held });
}

function freeLocalPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** workerd, for the installation and the probe, on loopback ports. Its output is only searched for the two reasons. */
export function createRuntimes({ root, binary, env = process.env, spawnImpl = spawn, fetch, sleep, freePort = freeLocalPort, platform = process.platform }) {
  const running = new Set();

  async function serve({ config, cwd, directories, extraEnv = {}, ready }) {
    const port = await freePort();
    const given = Object.keys(extraEnv);
    const childEnv = Object.fromEntries(Object.entries(childEnvironment(env)).filter(([name]) => !["DEPLOYMENT_KEY", "SETUP_CODE"].includes(name.toUpperCase())));
    for (const name of given) childEnv[name] = extraEnv[name];
    const args = ["serve", config, ...Object.entries(directories).flatMap(([name, directory]) => ["--directory-path", `${name}=${directory}`]), "--socket-addr", `http=127.0.0.1:${port}`];
    // Hidden (Windows) or in its own group (elsewhere): a Ctrl+C in the terminal must not end it before email is off.
    const child = spawnImpl(binary, args, { cwd, env: childEnv, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: platform !== "win32" });
    const one = { child, ended: false };
    one.closed = new Promise((resolve) => {
      const end = () => {
        one.ended = true;
        running.delete(one);
        resolve();
      };
      child.once("close", end);
      child.once("error", end);
    });
    running.add(one);
    const reasons = watchReasons([child.stdout, child.stderr]);
    const origin = `http://127.0.0.1:${port}`;
    for (let left = RUNTIME_START_TRIES; left > 0; left -= 1) {
      if (one.ended) throw new AcceptanceError("workerd exited before it answered");
      try {
        await (await fetch(origin + ready, { signal: AbortSignal.timeout(2_000) })).arrayBuffer();
        return { origin, reasons };
      } catch {
        await sleep(100);
      }
    }
    throw new AcceptanceError("workerd did not answer");
  }

  return {
    /** The run's folder takes the repository's shape: the configuration, the build the deploy just made, the storage. */
    async startInstallation({ folder, setupCode, deploymentKey }) {
      const bundle = path.join(root, "dist", "worker", "index.js");
      if (!existsSync(bundle)) throw new AcceptanceError("The build dist/worker/index.js is missing");
      const config = path.join(folder, "deploy", "selfhost", "config.capnp");
      const storage = path.join(folder, "data", "do");
      for (const directory of [path.dirname(config), path.join(folder, "dist", "worker"), storage]) mkdirSync(directory, { recursive: true });
      writeFileSync(config, withSetupCodeBinding(readFileSync(path.join(root, "deploy", "selfhost", "config.capnp"), "utf8")));
      copyFileSync(bundle, path.join(folder, "dist", "worker", "index.js"));
      return serve({ config, cwd: folder, directories: { "do-storage": storage, assets: path.join(root, "dist", "client") }, extraEnv: { SETUP_CODE: setupCode, DEPLOYMENT_KEY: deploymentKey }, ready: "/api/v1/status" });
    },
    /** `folder/probe` holds `clock.js`, built by Wrangler's dry run. */
    async startProbe({ folder }) {
      const directory = path.join(folder, "probe");
      const storage = path.join(directory, "storage");
      mkdirSync(storage, { recursive: true });
      const config = path.join(directory, "clock.capnp");
      writeFileSync(config, clockRuntimeConfig(readFileSync(path.join(root, CLOCK_CONFIG), "utf8")));
      const { origin } = await serve({ config, cwd: directory, directories: { storage }, ready: "/ready" });
      return { origin };
    },
    /** Ends every runtime started, and answers whether all have ended. */
    async stopRuntimes() {
      const all = [...running];
      for (const { child } of all) killTree(child, { spawnImpl, platform });
      let timer;
      const limit = new Promise((resolve) => (timer = setTimeout(resolve, 10_000)));
      await Promise.race([Promise.all(all.map(({ closed }) => closed)), limit]);
      clearTimeout(timer);
      return running.size === 0;
    },
    /** For a process about to exit: nothing can be waited for. */
    killNow() {
      for (const { child } of running) child.kill("SIGKILL");
    },
  };
}

const FOLDER_PREFIX = "site-studio-smtp-";

/** The run's folder, fresh under the system's temporary folder. Only a folder made so is ever deleted. */
export function createFolders({ tmp = tmpdir() } = {}) {
  return {
    makeFolder: () => mkdtempSync(path.join(tmp, FOLDER_PREFIX)),
    async deleteFolder(folder) {
      if (path.dirname(path.resolve(folder)) !== path.resolve(tmp) || !path.basename(folder).startsWith(FOLDER_PREFIX)) throw new AcceptanceError("A folder that is not the run's was not deleted.");
      // Windows may hold a file for a moment after its process ended.
      await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      return !existsSync(folder);
    },
  };
}

/** The record's file: `smtp-‹date›.md`, or `-2`, `-3`… when that exists; then completed in place. */
export function createRecordFiles({ dir }) {
  const written = new Set();
  return {
    async writeRecord(date, text) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AcceptanceError("A record date was refused.");
      await mkdir(dir, { recursive: true });
      for (let suffix = 1; suffix <= 99; suffix += 1) {
        const file = path.join(dir, `smtp-${date}${suffix === 1 ? "" : `-${suffix}`}.md`);
        try {
          await writeFile(file, text, { encoding: "utf8", flag: "wx" });
          written.add(file);
          return file;
        } catch (error) {
          if (error?.code !== "EEXIST") throw error;
        }
      }
      throw new AcceptanceError("No free record file name.");
    },
    async rewriteRecord(file, text) {
      if (!written.has(file)) throw new AcceptanceError("A file that is not this run's record was refused.");
      await writeFile(file, text, "utf8");
    },
  };
}

/** What `main` gives the run. What would start, look up or ask something is passed in, for the tests. */
export async function createRealEffects({ root, worker, probe, signal, onInterrupt, spawnImpl = spawn, lookupImpl = lookup, createFetch = createFreshConnectionFetch, input = process.stdin, output = process.stdout }) {
  const { default: workerd } = await import("workerd").catch(() => {
    throw new AcceptanceError("workerd is not installed (npm ci installs it)");
  });
  const packageVersion = (name) => JSON.parse(readFileSync(path.join(root, "node_modules", name, "package.json"), "utf8")).version;
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  const plainSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fetch = createFetch({ timeoutMs: TEST_REQUEST_TIMEOUT_MS });
  const runtimes = createRuntimes({
    root,
    binary: typeof workerd === "string" ? workerd : workerd.default,
    spawnImpl,
    fetch,
    // An interrupt ends the wait for a start; the clean-up stops what was started.
    sleep: async (ms) => {
      if (signal.aborted) throw new Interrupted("interrupted");
      await plainSleep(ms);
    },
  });
  process.once("exit", () => runtimes.killNow());
  return {
    wrangler: { installation: createInstallationWrangler({ root, worker, env, signal, spawnImpl }), probe: createProbeWrangler({ root, probe, env, signal, spawnImpl }) },
    deployCommand: createDeployCommand({ root, worker, env, signal, spawnImpl }),
    fetch,
    lookup: async (name) => (await lookupImpl(name, { family: 4 })).address,
    terminal: createTerminal({ input, output, onInterrupt, signal }),
    root,
    ...runtimes,
    ...createFolders(),
    ...createRecordFiles({ dir: path.join(root, "deploy", "acceptance", "runs") }),
    now: Date.now,
    clock: monotonicNow,
    sleep: plainSleep,
    cleanupSleep: plainSleep,
    sourceRevision: createSourceRevision({ root }),
    versions: () => ({ node: process.versions.node, workerd: packageVersion("workerd") }),
    print: (line) => console.log(line),
  };
}

/** Refuses (2), starting nothing, without the two options or a terminal; else runs and answers the run's exit code. */
export async function runFromCommandLine({ argv, terminal, print = (line) => console.log(line), createEffects, signal }) {
  const { worker, probe, error } = parseSmtpArgs(argv);
  if (error) {
    print(USAGE);
    return 2;
  }
  if (!terminal) {
    print("This run asks for a password at a hidden prompt, so it needs a terminal for its input and output. Nothing was started.");
    return 2;
  }
  let effects;
  try {
    effects = await createEffects({ worker, probe, signal });
  } catch (failure) {
    print(`The run could not start, and nothing was made: ${fixedMessage(failure)}.`);
    return 1;
  }
  try {
    const result = await runSmtpAcceptance(effects, { worker, signal });
    print(`Run finished at ${result.finishedAt}: exit code ${result.exitCode}.`);
    return result.exitCode;
  } catch (failure) {
    print(`The run broke off before it could record its result: ${fixedMessage(failure)}. Delete the Workers and the folder printed at the start by hand, and remove the app password at the provider.`);
    return 1;
  }
}

/**
 * Watches `target` (the process) for what ends a run. The first interrupt aborts it, a second exits. SIGBREAK is an
 * interrupt; so is a closed window (SIGHUP), after the runtimes are killed: Windows ends this process
 * some seconds later, and workerd must not outlive it with the mailbox's details. `exitCodeOf(code)` is 1 once
 * a rejection went unhandled.
 */
export function watchProcess({ target = process, controller, killNow, print = (line) => console.log(line) }) {
  let interrupts = 0;
  let unhandled = false;
  const onInterrupt = () => {
    interrupts += 1;
    if (interrupts === 1) {
      controller.abort();
      print("Interrupt received: ending the current step, then cleaning up.");
      return;
    }
    print("Interrupted again: the clean-up did not finish. Delete the Workers and the folder printed at the start by hand, and remove the app password at the provider.");
    target.exit(130);
  };
  for (const name of ["SIGINT", "SIGTERM", "SIGBREAK"]) target.on(name, onInterrupt);
  target.on("SIGHUP", () => {
    killNow();
    onInterrupt();
  });
  target.on("unhandledRejection", () => {
    unhandled = true;
    target.exitCode = 1;
    print("An unhandled rejection occurred in the acceptance run.");
  });
  return { onInterrupt, exitCodeOf: (code) => (unhandled ? 1 : code) };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const controller = new AbortController();
  let effects = null;
  const { onInterrupt, exitCodeOf } = watchProcess({ controller, killNow: () => effects?.killNow() });
  const code = await runFromCommandLine({
    argv: process.argv.slice(2),
    terminal: isTerminal(process.stdin, process.stdout),
    signal: controller.signal,
    createEffects: async ({ worker, probe, signal }) => (effects = await createRealEffects({ root, worker, probe, signal, onInterrupt })),
  });
  process.exitCode = exitCodeOf(code);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
