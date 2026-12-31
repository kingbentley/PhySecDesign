// Whose records the volume holds, and that it can be written (story 2.21, D-5). Every function here is called
// with the records lock held.
//
// `installation.json` on the volume holds the host name of its installation: `{"host":"..."}`. It is written
// before the runtime first starts, and whole or not at all: a file beside it, flushed, then renamed.
import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeSync } from "node:fs";
import path from "node:path";
import { BEFORE_UNKNOWN, hostNameProblem } from "./settings.mjs";

export const RECORD_FILE = "installation.json";
export const RECORD_DRAFT = `${RECORD_FILE}.new`;
export const RECORDS_FOLDER = "do";
export const LOCK_FILE = "lock";
export const PROBE_FILE = "probe.tmp";
/** Written and taken away before the runtime starts: a volume without this much room is full. */
const PROBE_BYTES = 1024 * 1024;
const RECORD_MAX = 1024;
/** What a volume may hold beside its records and still be a new one. */
const OURS = new Set([LOCK_FILE, RECORD_FILE, RECORD_DRAFT, RECORDS_FOLDER, PROBE_FILE, "lost+found"]);

/** The remembered host name in the record's text, or null when the text is not a record. */
export function parseRecord(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value) || Object.keys(value).join() !== "host") return null;
  const { host } = value;
  return typeof host === "string" && host !== "" && hostNameProblem(host) === null ? host : null;
}

/**
 * What to do with the volume. `found` is `{ record, hasRecords }`: the record file's text or null when there is
 * no file, and whether the volume holds anything that could be records.
 */
export function decideRecords({ host, before }, { record, hasRecords }) {
  if (record !== null) {
    const remembered = parseRecord(record);
    if (remembered === null) return { action: "refuse", reason: "record_unreadable" };
    if (remembered === host) return { action: "keep" };
    if (before === remembered) return { action: "rename", from: remembered };
    return { action: "refuse", reason: "other_installation", remembered };
  }
  if (!hasRecords) return { action: "create" };
  if (before === BEFORE_UNKNOWN) return { action: "adopt" };
  return { action: "refuse", reason: "records_without_name" };
}

/** Reads the volume. Throws when it cannot be read. Changes nothing. */
export function readVolume(volume) {
  const names = readdirSync(volume);
  let record = null;
  if (names.includes(RECORD_FILE)) {
    const file = path.join(volume, RECORD_FILE);
    const stats = statSync(file);
    // Anything but a small plain file is no record; reading a pipe would never end.
    record = stats.isFile() && stats.size <= RECORD_MAX ? readFileSync(file, "utf8") : "";
  }
  let hasRecords = names.some((name) => !OURS.has(name));
  if (names.includes(RECORDS_FOLDER) && readdirSync(path.join(volume, RECORDS_FOLDER)).length > 0) hasRecords = true;
  return { record, hasRecords };
}

function writeAll(file, bytes) {
  const handle = openSync(file, "w", 0o600);
  try {
    let written = 0;
    while (written < bytes.length) written += writeSync(handle, bytes, written);
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

function flushFolder(folder) {
  // Windows, where only the unit tests run this, cannot flush a folder.
  if (process.platform === "win32") return;
  const handle = openSync(folder, "r");
  try {
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

/** Throws unless a megabyte can be written to `folder` and flushed. */
function probe(folder) {
  const file = path.join(folder, PROBE_FILE);
  try {
    writeAll(file, Buffer.alloc(PROBE_BYTES, 1));
  } finally {
    rmSync(file, { force: true });
  }
}

/**
 * Makes the volume ready for the runtime: the records folder, the record when it is new or changes, and a
 * proof that the volume can still be written. Throws on any failure; a record is then as it was, or new whole.
 */
export function writeVolume(volume, host, { action }) {
  const records = path.join(volume, RECORDS_FOLDER);
  // Before anything changes: a full or read-only volume ends the start here.
  probe(volume);
  if (action !== "keep") {
    const draft = path.join(volume, RECORD_DRAFT);
    writeAll(draft, Buffer.from(JSON.stringify({ host }) + "\n"));
    renameSync(draft, path.join(volume, RECORD_FILE));
    flushFolder(volume);
  }
  mkdirSync(records, { recursive: true, mode: 0o700 });
  probe(records);
}
