import { randomBytes, randomInt } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { ADMIN_RECOVERY_TEST_LIFE_MS, RUN_ID_PATTERN, removeQuietly, varsFile } from "./serve.mjs";
import { outputFolder, removeOldOutput } from "./run-output.mjs";
import { trustedAuthority } from "../server-tests/test-certificates.mjs";
import { generateRecoveryCode, recoveryCodeHash, recoverySecretValue } from "../scripts/recover-administrator.mjs";

// Browser tests (story 1.2, K24, standing rule 15): the built app served locally by Cloudflare's
// runtime, in desktop Chromium and in WebKit with an iPhone profile. Each server has its own empty
// state folder, set-up code and deployment key (story 1.5, finding 17: 32 random bytes in
// base64url, a test key for this run only, never a real one), generated here for each run and kept
// in this process's environment so that Playwright's worker processes, which load this file again
// and inherit the environment, see the same values. serve.mjs writes both only into the server's
// gitignored vars file for this run in browser-tests/.local/<server>/ and removes that file when the
// run ends. Nothing is written outside browser-tests/.local/.
//
// Each project has three servers (story 1.3, A-20, V-14): its own for setup.spec.mjs, and a pair
// for signin.spec.mjs, which uses the first for the sign-in tests and both for the test of two
// installations on one host with different ports. Every server is served over HTTPS (D-10): WebKit
// keeps a `Secure` cookie set over http://127.0.0.1 but never sends it back.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generatedCode() {
  let code = "";
  for (let index = 0; index < 24; index += 1) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// Chromium accepts the servers' self-signed certificate as it connects. With `ignoreHTTPSErrors` alone it
// refuses the certificate on each new connection and asks again, about 20 times for one page, and now and
// then one request runs out of tries (`net::ERR_TOO_MANY_RETRIES`): a stylesheet is missing and the page
// reads that it could not be loaded (story 1.17, pull request 34, round 2). For this test browser only.
const CHROMIUM_ARGS = ["--ignore-certificate-errors"];

// `emailStandInPort` (story 1.17, spec 7; D-18): the port of the stand-in email service that
// email.spec.mjs starts for the project's second sign-in server, the one server given its address. Fixed
// per project, and no server's port or inspector port (a server's port plus 1000).
const PROJECTS = [
  { name: "chromium", port: 8791, signInPorts: [8793, 8794], emailStandInPort: 8797, use: { ...devices["Desktop Chrome"], launchOptions: { args: CHROMIUM_ARGS } } },
  { name: "webkit-iphone", port: 8792, signInPorts: [8795, 8796], emailStandInPort: 8798, use: { ...devices["iPhone 15"] } },
];

/**
 * Every server: `id` names its state folder and its set-up code's variable. `recovery` names the
 * project whose administrator recovery secret the server gets, and `emailStandIn` the project whose
 * stand-in email service it sends to: the second sign-in server's only (D-13; story 1.17, D-18). The same
 * server trusts the authority of this run's test mail server (story 1.18, D-17).
 */
const SERVERS = PROJECTS.flatMap((project) => [
  { id: project.name, port: project.port },
  ...project.signInPorts.map((port, index) => ({
    id: `${project.name}-signin-${"ab"[index]}`, port, recovery: index === 1 ? project.name : null, emailStandIn: index === 1 ? project.name : null,
  })),
]);

/** The port of the stand-in email service email.spec.mjs starts for a project's second sign-in server (story 1.17, D-18). */
export function emailStandInPort(projectName) {
  const project = PROJECTS.find((candidate) => candidate.name === projectName);
  if (!project) throw new Error(`No project named ${projectName}.`);
  return project.emailStandInPort;
}

const origin = (port) => `https://127.0.0.1:${port}`;

/** site-studio/, where the web servers run. */
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
// This run's id, kept in the environment like the codes so that the workers see the same one; it
// names each server's vars file. It is not secret.
// A value inherited from elsewhere that is not a run id (it would go into the vars file's path and
// the exit hook's removal) is replaced, never used (review layer, pull request 13 round 1).
if (!RUN_ID_PATTERN.test(process.env.BROWSER_TESTS_RUN_ID ?? "")) process.env.BROWSER_TESTS_RUN_ID = randomBytes(8).toString("hex");
const RUN_ID = process.env.BROWSER_TESTS_RUN_ID;
/** Traces and screenshots: a folder for each run on this computer, so a later run keeps them (run-output.mjs). */
const RESULTS = join(ROOT, "test-results");

for (const server of SERVERS) {
  process.env[setupCodeVariable(server.id)] ??= generatedCode();
  // Every server gets a key, so two-step verification is available on each (story 1.5).
  process.env[deploymentKeyVariable(server.id)] ??= randomBytes(32).toString("base64url");
}

// Story 1.13 (D-13): one administrator recovery code per project and run, for recover.spec.mjs's one
// real recovery on the project's second sign-in server. Made as the recovery command makes one
// (its own generator, hash and secret value), with an expiry of the run's start plus 65 minutes,
// inside the server's 70-minute clock tolerance. The email, the code and the secret's JSON are kept
// in this process's environment, like the set-up codes (`??=`, so every load of this file and every
// worker agrees). Only the JSON goes to a server: the second sign-in server's ADMIN_RECOVERY_FOR_TESTS
// below, which serve.mjs writes to that server's vars file. The code itself is never written anywhere.
process.env.BROWSER_TESTS_RUN_START ??= String(Date.now());
for (const project of PROJECTS) {
  const suffix = project.name.replace(/-/g, "_").toUpperCase();
  const email = (process.env[`ADMIN_RECOVERY_EMAIL_FOR_TESTS_${suffix}`] ??= `recover-admin-${RUN_ID}-${project.name}@harbourside.example`);
  const code = (process.env[`ADMIN_RECOVERY_CODE_FOR_TESTS_${suffix}`] ??= generateRecoveryCode());
  process.env[`ADMIN_RECOVERY_JSON_FOR_TESTS_${suffix}`] ??= recoverySecretValue({
    email,
    codeHash: recoveryCodeHash(code),
    expiresAt: Number(process.env.BROWSER_TESTS_RUN_START) + ADMIN_RECOVERY_TEST_LIFE_MS,
  });
}

/**
 * This run's administrator recovery values for a project (D-13): `{ email, code, json, expiresAt }`.
 * The code exists only in this process's environment; a caller never prints it.
 */
export function adminRecoveryForTests(projectName) {
  const project = PROJECTS.find((candidate) => candidate.name === projectName);
  if (!project) throw new Error(`No project named ${projectName}.`);
  const suffix = project.name.replace(/-/g, "_").toUpperCase();
  const email = process.env[`ADMIN_RECOVERY_EMAIL_FOR_TESTS_${suffix}`];
  const code = process.env[`ADMIN_RECOVERY_CODE_FOR_TESTS_${suffix}`];
  const json = process.env[`ADMIN_RECOVERY_JSON_FOR_TESTS_${suffix}`];
  if (!email || !code || !json) throw new Error("No administrator recovery values for this project: run through playwright.config.mjs.");
  return { email, code, json, expiresAt: JSON.parse(json).expiresAt };
}

/** The environment variable holding a server's set-up code for this run (a project's own server has the project's name). */
export function setupCodeVariable(serverId) {
  return `SETUP_CODE_FOR_TESTS_${serverId.replace(/-/g, "_").toUpperCase()}`;
}

// The runner's own process (not a worker) removes this run's vars file of every server as the run
// ends: on Windows Playwright force-kills the web servers, so serve.mjs cannot remove its own
// (finding 17). Only this run's files: a process that loads this file without starting the servers
// (`playwright test --list`, an editor listing the tests) makes its own run id, so its exit cannot
// remove the file of a run in progress. Best effort: a file still held open (EPERM or EBUSY on
// Windows) must not throw at exit; the next run's serve.mjs removes the folder before it starts.
if (process.env.TEST_WORKER_INDEX === undefined) {
  if (!process.env.CI) removeOldOutput(RESULTS);
  process.on("exit", () => {
    for (const server of SERVERS) removeQuietly(varsFile(ROOT, server.id, RUN_ID));
  });
}

/** The environment variable holding a server's test deployment key for this run (story 1.5, finding 17). */
export function deploymentKeyVariable(serverId) {
  return `DEPLOYMENT_KEY_FOR_TESTS_${serverId.replace(/-/g, "_").toUpperCase()}`;
}

/** The two sign-in servers of a project: `{ origin, code }` each, the first used for most tests. */
export function signInServers(projectName) {
  const project = PROJECTS.find((candidate) => candidate.name === projectName);
  if (!project) throw new Error(`No project named ${projectName}.`);
  return project.signInPorts.map((port, index) => {
    const code = process.env[setupCodeVariable(`${project.name}-signin-${"ab"[index]}`)];
    if (!code) throw new Error("No set-up code for this server: run through playwright.config.mjs.");
    return { origin: origin(port), code };
  });
}

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  outputDir: outputFolder(RESULTS, { ci: Boolean(process.env.CI), start: process.env.BROWSER_TESTS_RUN_START, runId: RUN_ID }),
  // One installation per server, so tests run in order, one at a time; a retried test would meet a
  // changed installation, so there are no retries and a failure keeps its trace.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { outputFolder: "../playwright-report", open: "never" }]] : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: PROJECTS.map((project) => ({
    name: project.name,
    // Wrangler's local certificate is self-signed.
    use: { ...project.use, baseURL: origin(project.port), ignoreHTTPSErrors: true },
  })),
  webServer: SERVERS.map((server) => ({
    command: `node browser-tests/serve.mjs ${server.id} ${server.port} ${RUN_ID}`,
    cwd: "..",
    url: `${origin(server.port)}/api/v1/setup/state`,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      SETUP_CODE_FOR_TESTS: process.env[setupCodeVariable(server.id)],
      DEPLOYMENT_KEY_FOR_TESTS: process.env[deploymentKeyVariable(server.id)],
      // Empty for every other server, so a value inherited from elsewhere never reaches one (D-13).
      ADMIN_RECOVERY_FOR_TESTS: server.recovery ? adminRecoveryForTests(server.recovery).json : "",
      // Story 1.17 (D-18): empty for every other server, so none but this one can send a message.
      EMAIL_STAND_IN_FOR_TESTS: server.emailStandIn ? `http://127.0.0.1:${emailStandInPort(server.emailStandIn)}` : "",
      // Story 1.18 (D-17): the authority of this run's test certificates. A getter: Playwright reads it in its own
      // process as it starts that server, which makes the certificates, before any worker, which inherits their
      // folder's name. Reading this configuration for anything else makes none, and needs no openssl.
      get MAIL_AUTHORITY_FOR_TESTS() {
        return server.emailStandIn ? trustedAuthority() : "";
      },
    },
    stdout: "ignore",
    stderr: "pipe",
  })),
});
