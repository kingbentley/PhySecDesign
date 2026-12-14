// Searches a capture folder for anything that looks like a secret or a run-dependent address (story 1.21,
// spec 10). Run it on every capture before copying it anywhere. Node's own modules only.
//
//   node qa/style-equivalence/check-no-secrets.mjs <folder> [--capture-file <path>]
//
// It reads every file under the folder, recursively, and fails (exit 1) on any of eight kinds, printing
// `SECRET <relative file> | <kind>` once per file and kind (never the value), then a count:
//   otpauth          `otpauth:` in any case;
//   base32           16 or more of [A-Z2-7] in a row, or four or more groups of four separated by one space or hyphen;
//   app-address      `http://` or `https://` followed by 127.0.0.1, localhost or [::1];
//   link-fragment    `/invite` or `/reset`, an optional `/`, then `#` and one or more characters other than
//                    whitespace, a quote or `]`;
//   uuid             the 8-4-4-4-12 hex form, any case;
//   recovery-code    a two-step recovery code (shared/twoStep.ts, `RECOVERY_CODE_ALPHABET`, 16 symbols), plain or
//                    as shown (four groups of four joined by hyphens): lower case, the symbols 0-9 and a-z without
//                    i, l, o and u, with at least one letter, not part of a longer run of letters and digits;
//   admin-code       an administrator recovery code or set-up code (scripts/deploy-cloudflare.mjs `SETUP_CODE_ALPHABET`,
//                    24 symbols), plain or as printed (six groups of four joined by hyphens): upper case, the
//                    symbols A-Z without I and O, and 2-9, not part of a longer run of letters and digits;
//   made-up-secret   any string constant of the capture file whose name contains PASSWORD or is
//                    MADE_UP_RECOVERY_CODE.
// The constants are read from browser-tests/style-capture.spec.mjs (or `--capture-file`) with a regular
// expression; the file is never imported. If it holds fewer than five such constants the script exits 2.
//
// On a clean folder it prints one line, `NO SECRETS <files> files, <bytes> bytes, 8 kinds checked`, and exits 0.
// A missing, empty or unreadable folder, an unreadable capture file or a bad command line exits 2.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CAPTURE_FILE = resolve(HERE, "..", "..", "browser-tests", "style-capture.spec.mjs");
const MINIMUM_CONSTANTS = 5;

/** The patterns of the seven kinds that are found by shape. */
const KINDS = [
  ["otpauth", /otpauth:/i],
  ["base32", /[A-Z2-7]{16,}|[A-Z2-7]{4}(?:[ -][A-Z2-7]{4}){3,}/],
  ["app-address", /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])/i],
  ["link-fragment", /\/(?:invite|reset)\/?#[^\s"'`\]]+/],
  ["uuid", /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i],
  // A two-step recovery code: made by `newRecoveryCode` (server/installation/twoStepStore.ts: 16 symbols of
  // shared/twoStep.ts's lower-case Crockford alphabet `RECOVERY_CODE_ALPHABET`) and shown by
  // `formatRecoveryCode` (shared/twoStep.ts) as four groups of four joined by hyphens. The base32 kind misses it: upper case only.
  ["recovery-code", /(?<![0-9A-Za-z])(?=[0-9a-hjkmnp-tv-z]{0,15}[a-hjkmnp-tv-z])[0-9a-hjkmnp-tv-z]{16}(?![0-9A-Za-z])|(?<![0-9A-Za-z-])[0-9a-hjkmnp-tv-z]{4}(?:-[0-9a-hjkmnp-tv-z]{4}){3}(?![0-9A-Za-z-])/],
  // The administrator recovery code and the set-up code: both made from `SETUP_CODE_ALPHABET` (scripts/deploy-cloudflare.mjs `generateSetupCode`,
  // scripts/recover-administrator.mjs `generateRecoveryCode`), 24 symbols, printed by `groupCode` (scripts/recover-administrator.mjs) as six groups
  // of four joined by hyphens. The base32 kind misses a code holding 8 or 9, which are not base32 symbols.
  ["admin-code", /(?<![0-9A-Za-z])[A-HJ-NP-Z2-9]{24}(?![0-9A-Za-z])|(?<![0-9A-Za-z-])[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){5}(?![0-9A-Za-z-])/],
];

function usage(message) {
  if (message) console.error(`ERROR ${message}`);
  console.error("usage: node qa/style-equivalence/check-no-secrets.mjs <folder> [--capture-file <path>]");
  process.exit(2);
}

function parseArguments(argv) {
  let folder = null;
  let captureFile = DEFAULT_CAPTURE_FILE;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--capture-file") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) usage("--capture-file needs a value");
      captureFile = value;
      index += 1;
    } else if (argv[index].startsWith("--")) {
      usage(`unknown argument ${argv[index]}`);
    } else if (folder === null) {
      folder = argv[index];
    } else {
      usage(`unexpected argument ${argv[index]}`);
    }
  }
  if (folder === null) usage("a folder is required");
  return { folder, captureFile };
}

/**
 * The made-up secrets of the capture file: the string constants whose name contains PASSWORD, and
 * MADE_UP_RECOVERY_CODE. Found with a regular expression; the file is not imported.
 */
function readMadeUpSecrets(file) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    console.error(`ERROR the capture file ${file} cannot be read (${error.code ?? error.message})`);
    process.exit(2);
  }
  const found = new Map();
  const pattern = /^[ \t]*(?:export[ \t]+)?const[ \t]+([A-Z0-9_]*PASSWORD[A-Z0-9_]*|MADE_UP_RECOVERY_CODE)[ \t]*=[ \t]*(?:"((?:[^"\\\r\n]|\\.)*)"|'((?:[^'\\\r\n]|\\.)*)')[ \t]*;/gm;
  for (const match of text.matchAll(pattern)) {
    let value;
    try {
      value = match[2] !== undefined ? JSON.parse(`"${match[2]}"`) : match[3].replace(/\\(.)/g, "$1");
    } catch {
      value = match[2] ?? match[3];
    }
    if (value !== "") found.set(match[1], value);
  }
  if (found.size < MINIMUM_CONSTANTS) {
    console.error(`ERROR the capture file ${file} holds ${found.size} made-up secret constants, fewer than the ${MINIMUM_CONSTANTS} expected; the check cannot be trusted`);
    process.exit(2);
  }
  // A value can also appear escaped: JSON-escaped (a .json file) or with `'` doubled (a single-quoted YAML string).
  const forms = new Set();
  for (const value of found.values()) {
    forms.add(value);
    forms.add(JSON.stringify(value).slice(1, -1));
    forms.add(value.replace(/'/g, "''"));
  }
  return [...forms];
}

/** Every file under the folder, as absolute paths in a stable order. */
function listFiles(folder) {
  const files = [];
  const visit = (directory) => {
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch (error) {
      console.error(`ERROR ${directory} cannot be read (${error.code ?? error.message})`);
      process.exit(2);
    }
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else files.push(path);
    }
  };
  visit(folder);
  return files;
}

const { folder, captureFile } = parseArguments(process.argv.slice(2));
let stat;
try {
  stat = statSync(folder);
} catch (error) {
  usage(`${folder} cannot be read (${error.code ?? error.message})`);
}
if (!stat.isDirectory()) usage(`${folder} is not a folder`);

const madeUp = readMadeUpSecrets(captureFile);
const files = listFiles(folder);
if (files.length === 0) usage(`${folder} holds no files`);

let bytes = 0;
const findings = [];
const flagged = new Set();
for (const file of files) {
  let buffer;
  try {
    buffer = readFileSync(file);
  } catch (error) {
    console.error(`ERROR ${file} cannot be read (${error.code ?? error.message})`);
    process.exit(2);
  }
  bytes += buffer.length;
  const text = buffer.toString("utf8");
  const name = relative(folder, file).split("\\").join("/");
  for (const [kind, pattern] of KINDS) {
    if (pattern.test(text)) findings.push(`SECRET ${name} | ${kind}`);
  }
  if (madeUp.some((value) => text.includes(value))) findings.push(`SECRET ${name} | made-up-secret`);
  if (findings.some((line) => line.startsWith(`SECRET ${name} |`))) flagged.add(name);
}

if (findings.length > 0) {
  for (const line of findings) console.log(line);
  console.log(`FOUND ${findings.length} findings in ${flagged.size} of ${files.length} files`);
  process.exit(1);
}
console.log(`NO SECRETS ${files.length} files, ${bytes} bytes, 8 kinds checked`);
