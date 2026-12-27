#!/usr/bin/env node
// Makes server/auth/common-passwords.txt, the list of common passwords that the server refuses
// (story 12.2), from one public file that is downloaded by hand and never committed. Neither the build
// nor CI runs this or downloads anything.
//
//   node --experimental-strip-types scripts/make-common-passwords.mjs <file> [<fallback file>]
//
// It loads two TypeScript files, which the older Node 22 releases that package.json allows do only with that flag.
//
// Source: SecLists (MIT), release 2026.2, commit 145f1f45ba7bc5fd6b3966d3a79bf95654deb20e, folder
// Passwords/Common-Credentials: xato-net-10-million-passwords-1000000.txt, and, only if that gave
// fewer than MINIMUM entries, Pwdb_top-1000000.txt of the same folder. A file whose Git blob hash is not
// the pinned one is refused. The file is data: nothing of it is run or printed, only counted.
//
// The entries of the first file that qualify are taken, in the order of the file's lines, up to line
// LAST_LINE. The next line begins the source's last, least frequent group, cut off in the middle: nothing
// of it is read (Claude, accepted on the product owner's instruction: a password that rare adds little
// against guessing where attempts are limited, and many there look like private people's names). The
// line number is true of the pinned file only.
//
// An entry qualifies when it is valid UTF-8, has 12 to 128 characters as it is compared (NFKC and small
// letters), was not taken already, and is left out by none of these: "@", a web address, a payment card
// number, or two runs of letters joined by one "." or "_", which is the shape of a person's name or user
// name. These rules find shapes only, so an entry can still be personal. Fewer than MINIMUM in all is a
// failure, and nothing is written.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { comparedPassword } from "../server/auth/comparedPassword.ts";
import { PASSWORD_MAX, PASSWORD_MIN, characterCount } from "../shared/setup.ts";

export const PINNED_BLOBS = [
  "e5e73232c8f4f53edfe9c0fd699f415da8a336e3", // xato-net-10-million-passwords-1000000.txt
  "99665aeb16c221dfb9a258e39dd58fa37116cfdd", // Pwdb_top-1000000.txt, the fallback
];
/** The last line of the first file that is read; see above. */
export const LAST_LINE = 755_994;
export const MINIMUM = 10_000;
/** Refused since the app review of 2026-12-23: added should the source lack it. */
export const ALWAYS = "passwordpassword";

const OUTPUT = fileURLToPath(new URL("../server/auth/common-passwords.txt", import.meta.url));

/** The id Git gives a file's bytes (`git hash-object --no-filters`). */
export function blobId(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * An ending that makes a text read as a web address: ".com" anywhere, since an address is often joined to
 * more, and the other endings where no letter follows.
 */
const WEB_ENDING = /\.com|\.(net|org|edu|gov|info|biz|io|co|me|tv|cc|us|uk|de|fr|ru|nl|it|es|pl|br|au|ca|cn|jp|in|se|no|ch|be|at|dk|cz|eu)(?![a-z])/;

/** 13 to 19 digits, perhaps in groups, that pass the check of a payment card number (Luhn). */
function isCardNumber(text) {
  const digits = text.replace(/[ -]/g, "");
  if (!/^[0-9]{13,19}$/.test(digits)) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let value = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) value = value * 2 > 9 ? value * 2 - 9 : value * 2;
    sum += value;
  }
  return sum % 10 === 0;
}

const NAME_SHAPE = /^\p{L}+[._]\p{L}+$/u;

/** Why an entry, as it is compared, is left out, or null when it qualifies. In the order counted. */
export function leftOutFor(entry, taken) {
  const length = characterCount(entry);
  if (length < PASSWORD_MIN) return "tooShort";
  if (length > PASSWORD_MAX) return "tooLong";
  if (taken.has(entry)) return "alreadyTaken";
  if (entry.includes("@")) return "hasAt";
  if (entry.includes("http") || entry.includes("www.") || WEB_ENDING.test(entry)) return "webAddress";
  if (isCardNumber(entry)) return "cardNumber";
  if (NAME_SHAPE.test(entry)) return "nameShape";
  return null;
}

/** The file's lines as bytes, without their line ends. */
function lines(bytes) {
  const found = [];
  for (let start = 0; start < bytes.length; ) {
    let end = bytes.indexOf(0x0a, start);
    if (end < 0) end = bytes.length;
    found.push(bytes.subarray(start, end > start && bytes[end - 1] === 0x0d ? end - 1 : end));
    start = end + 1;
  }
  return found;
}

/**
 * Adds to `taken` the entries of one file that qualify, reading no line after `lastLine` and stopping
 * once `taken` holds `enough`; answers its counts.
 */
function takeFrom(bytes, taken, { lastLine = Infinity, enough = Infinity }) {
  const utf8 = new TextDecoder("utf-8", { fatal: true });
  const counts = { read: 0, notUtf8: 0, tooShort: 0, tooLong: 0, alreadyTaken: 0, hasAt: 0, webAddress: 0, cardNumber: 0, nameShape: 0, taken: 0, lastLineTaken: 0 };
  for (const line of lines(bytes)) {
    if (counts.read >= lastLine || taken.size >= enough) break;
    counts.read += 1;
    let entry;
    try {
      entry = comparedPassword(utf8.decode(line));
    } catch {
      counts.notUtf8 += 1;
      continue;
    }
    const why = leftOutFor(entry, taken);
    if (why) {
      counts[why] += 1;
      continue;
    }
    taken.add(entry);
    counts.taken += 1;
    counts.lastLineTaken = counts.read;
  }
  return counts;
}

/**
 * The list from the files' bytes, the source first and the fallback second: `{ entries, files,
 * addedByHand }`. The fallback is read only when the source alone gives fewer than `minimum`, and only
 * until there are that many. Throws,
 * saying why, for a file that is not the pinned one and for a list of fewer than `minimum` entries.
 */
export function makeList(files, { pins = PINNED_BLOBS, lastLine = LAST_LINE, minimum = MINIMUM } = {}) {
  files.forEach((bytes, index) => {
    const id = blobId(bytes);
    if (id !== pins[index]) throw new Error(`File ${index + 1} is not the pinned file: its blob id is ${id}, not ${pins[index]}.`);
  });
  const taken = new Set();
  const counted = [takeFrom(files[0], taken, { lastLine })];
  if (taken.size < minimum && files.length > 1) counted.push(takeFrom(files[1], taken, { enough: minimum }));
  if (taken.size < minimum) {
    throw new Error(`Only ${taken.size} entries qualify, fewer than the ${minimum} needed.${files.length > 1 ? "" : " Give the fallback file as well."}`);
  }
  const addedByHand = !taken.has(ALWAYS);
  if (addedByHand) taken.add(ALWAYS);
  return { entries: [...taken], files: counted, addedByHand };
}

/** Reads the files named, makes the list and writes it to `output`. Nothing is written when it throws. */
export function run(paths, { output = OUTPUT, ...options } = {}) {
  if (paths.length < 1 || paths.length > 2) throw new Error("Usage: node --experimental-strip-types scripts/make-common-passwords.mjs <file> [<fallback file>]");
  const sources = paths.map((file) => readFileSync(file));
  const made = makeList(sources, options);
  writeFileSync(output, `${made.entries.join("\n")}\n`);
  return { ...made, sha256: sources.map((bytes) => createHash("sha256").update(bytes).digest("hex")) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { entries, files, addedByHand, sha256 } = run(process.argv.slice(2));
    files.forEach((counts, index) => console.log(`file ${index + 1} (SHA-256 ${sha256[index]}): ${JSON.stringify(counts)}`));
    console.log(`${entries.length} entries written; "${ALWAYS}" ${addedByHand ? "added by hand" : "came from the source"}.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
