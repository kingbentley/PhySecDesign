#!/usr/bin/env node
// The administrator recovery command (story 1.13, CAP-1; D-1, D-2, D-3, D-15), run by
// `npm run recover:cloudflare -- --email <address> --name <worker> [--url <https address>]` on the
// machine of whoever controls the Cloudflare account (signed in to Wrangler for it). It gives a
// locked-out administrator of a Site Survey Design installation on Cloudflare a way back in.
//
// It is the only thing that issues an administrator recovery code: no page or request in the app
// does (D-12). No build is needed: only a Worker secret changes.
//
// In order, every run:
// 1. Says to run one recovery at a time for a Worker.
// 2. Reads its options. --email (the administrator's address, trimmed and checked as set-up checks
//    an email) and --name (the Worker) are required; --url is used only to print the page's
//    address and is never fetched. `--x=v` and `--x v` are both accepted; a repeated, empty or
//    unknown option prints the usage line and changes nothing.
// 3. Lists the Worker's secrets with `wrangler secret list`, and stops with nothing generated or
//    put unless the listing succeeds and holds DEPLOYMENT_KEY (so the Worker is a deployed
//    installation, not a misspelt or new one).
// 4. Makes a code of 24 symbols on this machine (one random byte each, `byte & 31` into the set-up
//    code's 32-symbol alphabet), takes the clock reading just before the put as the issue instant,
//    and supplies the Worker secret ADMIN_RECOVERY holding only
//    `{ "v": 1, "email", "codeHash", "expiresAt" }`: the SHA-256 of the code (hex), the account and
//    the issue instant plus one hour. The value goes to Wrangler only on its standard input.
// 5. Only when that put succeeds, prints the code (six groups of four), its expiry in local time
//    and UTC, where to use it (‹address›/recover), and that it is shown only this once. A failed
//    put prints no code: the secret may or may not have been stored, so the command is run again.
//
// The code is never written to a file, an argument, an environment variable or a log; it is
// printed once, on this command's own output. Running the command again replaces the secret, so
// the earlier code stops working. Copies of the Worker take up the new secret within about a
// minute. Using the code at /recover sets a new password for that administrator, turns their
// two-step verification off, ends every session of the account, revokes its access tokens and clears
// its sign-in wait. The used secret may stay (it holds only a used hash) or be removed with
// `wrangler secret delete ADMIN_RECOVERY --name <worker>`. Self-hosted installations get their own
// form of this command in story 2.23.
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createWranglerActions,
  DEPLOYMENT_KEY_SECRET,
  SETUP_CODE_ALPHABET,
  SETUP_CODE_LENGTH,
} from "./deploy-cloudflare.mjs";

/** The Worker secret that holds the code's hash, the account and the expiry (D-3). */
export const ADMIN_RECOVERY_SECRET = "ADMIN_RECOVERY";
/** A code works for one hour from the issue instant (CA-30). */
export const ADMIN_RECOVERY_LIFE_MS = 3_600_000;
/** The secret's format version (D-3). */
export const ADMIN_RECOVERY_VERSION = 1;

/**
 * The command's lines, word for word from story 1.13's `wording.md`, except `listingFailed`,
 * `unexpected` and the reworded `wait`, which come from the whole-story review's fix round of
 * 2026-12-09 (#9, #10, #4; recorded in the spec's `.memlog.md`).
 */
export const RECOVER_LINES = Object.freeze({
  oneAtATime: "Run one recovery at a time for a Worker.",
  usage: "Usage: npm run recover:cloudflare -- --email ‹address› --name ‹worker› [--url ‹address›]. Nothing was changed.",
  listingFailed: (worker) => `The secrets of the Worker ${worker} could not be listed, so no code was made. Nothing was changed. Check that Wrangler is signed in to the account that holds this Worker, and the --name you gave.`,
  notInstallation: (worker) => `The Worker ${worker} could not be checked, or has no deployment key, so it is not a Site Survey Design installation. Nothing was changed. Check the --name you gave.`,
  making: (email, worker) => `Making an administrator recovery code for ${email} on the Worker ${worker}.`,
  putFailed: "The administrator recovery code could not be given to the Worker, and it may or may not have been stored. No code is shown. Run the command again.",
  code: (email, grouped) => `Administrator recovery code for ${email}: ${grouped}`,
  expiry: (local, utc) => `It works once, until ${local} (${utc} UTC).`,
  open: (address) => (address === undefined
    ? "Open your installation's address followed by /recover and enter it there."
    : `Open ${address}/recover and enter it there.`),
  wait: "Wait about a minute before using it: until every copy of the Worker has the new code, the page may say no code is live, that the code is not correct, or that it is still taking up a new code.",
  once: "It is shown only this once. Running this command again replaces it.",
  unexpected: "The recovery command stopped on an unexpected error. If no code was shown, run it again.",
});

// A copy of `shared/setup.ts`'s email rules (`normaliseEmail`, `isLightlyValidEmail`), kept in
// plain JavaScript so the command needs no build; `tests/recover-administrator.test.mjs` pins the
// two equal on a table of inputs.
const EMAIL_MAX = 254;
const LIGHT_EMAIL = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}.][^\s@\p{Cc}]*$/u;

function characterCount(value) {
  let count = 0;
  for (const _ of value) count += 1;
  return count;
}

/** An email as stored: trimmed and lower-cased (a copy of `shared/setup.ts`). */
export function normaliseEmail(value) {
  return value.trim().toLowerCase();
}

/** The light email check on a normalised email (a copy of `shared/setup.ts`). */
export function isLightlyValidEmail(normalised) {
  return characterCount(normalised) <= EMAIL_MAX && LIGHT_EMAIL.test(normalised) && !normalised.endsWith(".");
}

const OPTIONS = new Set(["email", "name", "url"]);

/**
 * Reads the command's options: `{ email, name, url }` (the email normalised, the url an https
 * origin or undefined), or `{ error: true }` for a missing, repeated, empty or unknown option, a
 * value that is another option, an invalid email or a url that is not an https address.
 */
export function parseRecoverArgs(argv) {
  // The options read so far, by name; the tokens still to read, taken from the front.
  const given = new Map();
  const rest = [...argv];
  while (rest.length > 0) {
    const token = rest.shift();
    if (typeof token !== "string" || !token.startsWith("--")) return { error: true };
    const equals = token.indexOf("=");
    const key = token.slice(2, equals === -1 ? undefined : equals);
    if (!OPTIONS.has(key) || given.has(key)) return { error: true };
    let value;
    if (equals === -1) {
      value = rest.shift();
      if (value === undefined || value.startsWith("--")) return { error: true };
    } else {
      value = token.slice(equals + 1);
    }
    if (value.trim() === "") return { error: true };
    given.set(key, value);
  }
  const name = given.get("name");
  const givenEmail = given.get("email");
  const givenUrl = given.get("url");
  if (givenEmail === undefined || name === undefined) return { error: true };
  // A Worker name with spaces around it, or one Wrangler could read as a flag, is refused.
  if (name !== name.trim() || name.startsWith("-")) return { error: true };
  const email = normaliseEmail(givenEmail);
  if (!isLightlyValidEmail(email)) return { error: true };
  let url;
  if (givenUrl !== undefined) {
    let parsed;
    try {
      parsed = new URL(givenUrl);
    } catch {
      return { error: true };
    }
    if (parsed.protocol !== "https:") return { error: true };
    url = parsed.origin;
  }
  return { email, name, url };
}

/**
 * An administrator recovery code from a cryptographic random source: `SETUP_CODE_LENGTH` (24)
 * symbols, one random byte each into the 32-symbol alphabet (D-2). Only this script makes one.
 */
export function generateRecoveryCode(random = randomBytes) {
  const bytes = random(SETUP_CODE_LENGTH);
  let code = "";
  for (const byte of bytes) code += SETUP_CODE_ALPHABET[byte & 31];
  return code;
}

/** The code as printed: six groups of four joined by dashes. */
export function groupCode(code) {
  return code.match(/.{1,4}/g).join("-");
}

/**
 * The code's hash as the Worker compares it: SHA-256, lower-case hex, of the code in its
 * normalised form (no spaces or dashes, upper case: what `normaliseSetupCode` gives).
 */
export function recoveryCodeHash(code) {
  const normalised = code.replace(/[\s\-‐-―−]/gu, "").toUpperCase();
  return createHash("sha256").update(normalised, "utf8").digest("hex");
}

/** The secret's whole value (D-3): exactly these four keys. */
export function recoverySecretValue({ email, codeHash, expiresAt }) {
  return JSON.stringify({ v: ADMIN_RECOVERY_VERSION, email, codeHash, expiresAt });
}

const pad = (value) => String(value).padStart(2, "0");

/** A time as `YYYY-MM-DD HH:MM`, in this machine's time zone or (with `utc`) in UTC. */
export function formatTime(ms, { utc = false } = {}) {
  const date = new Date(ms);
  const [year, month, day, hours, minutes] = utc
    ? [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes()]
    : [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()];
  return `${year}-${pad(month)}-${pad(day)} ${pad(hours)}:${pad(minutes)}`;
}

/**
 * The whole command, with every outside effect passed in so that it can be tested:
 * `listSecrets(worker)` resolves to the Worker's secret names (or throws); `putSecret(worker,
 * name, value)` supplies a secret (throws on failure); `random(n)` gives n random bytes; `now()`
 * reads the clock; `print` and `printError` write a line. Resolves to the exit code.
 */
export async function runRecover({ argv, listSecrets, putSecret, print, printError, random = randomBytes, now = Date.now }) {
  print(RECOVER_LINES.oneAtATime);
  const options = parseRecoverArgs(argv);
  if (options.error) {
    printError(RECOVER_LINES.usage);
    return 1;
  }
  const { email, name, url } = options;
  let names;
  try {
    names = await listSecrets(name);
  } catch {
    // Not signed in, another account, no such Worker, or no network: told apart from a Worker
    // listed without a deployment key (whole-story review #9).
    printError(RECOVER_LINES.listingFailed(name));
    return 1;
  }
  if (!Array.isArray(names) || !names.includes(DEPLOYMENT_KEY_SECRET)) {
    printError(RECOVER_LINES.notInstallation(name));
    return 1;
  }
  print(RECOVER_LINES.making(email, name));
  const code = generateRecoveryCode(random);
  const codeHash = recoveryCodeHash(code);
  // The issue instant: the clock reading just before the put, which the printed expiry repeats.
  const expiresAt = now() + ADMIN_RECOVERY_LIFE_MS;
  try {
    await putSecret(name, ADMIN_RECOVERY_SECRET, recoverySecretValue({ email, codeHash, expiresAt }));
  } catch {
    printError(RECOVER_LINES.putFailed);
    return 1;
  }
  print("");
  print(RECOVER_LINES.code(email, groupCode(code)));
  print("");
  print(RECOVER_LINES.expiry(formatTime(expiresAt), formatTime(expiresAt, { utc: true })));
  print(RECOVER_LINES.open(url));
  print(RECOVER_LINES.wait);
  print(RECOVER_LINES.once);
  return 0;
}

/**
 * The command's Wrangler steps, the deploy command's own (`createWranglerActions`, through
 * `runWrangler`: Wrangler's entry script under this Node with no shell, `childEnvironment` applied
 * to `env`):
 * `listSecrets(worker)` (the names, or throws) and `putSecret(worker, name, value)` (the value on
 * standard input only).
 */
export function createRecoverActions(root, { env = process.env, spawnImpl = spawn } = {}) {
  const { listSecrets, putSecret } = createWranglerActions(root, { env, spawnImpl });
  return { listSecrets, putSecret };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  // runRecover prints the listing-failed and put-failed lines itself. Anything else unexpected
  // prints one fixed line and exits 1, as the acceptance runner does: the error's own message is
  // not printed (whole-story review #10).
  try {
    process.exitCode = await runRecover({
      argv: process.argv.slice(2),
      ...createRecoverActions(root),
      print: (line) => console.log(line),
      printError: (line) => console.error(line),
    });
  } catch {
    console.error(RECOVER_LINES.unexpected);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
