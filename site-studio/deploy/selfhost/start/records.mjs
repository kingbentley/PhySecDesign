// Whose records the volume holds, and that it can be written (story 2.21, D-5). Every function here is called
// with the records lock held.
//
// `installation.json` on the volume holds the host name of its installation, `{"host":"..."}`, and once the
// runtime has said that an administrator exists, `"setUp":true` too: the note that set-up was completed. The
// note only ever refuses a start (machine.mjs). The file is written whole or not at all: a file beside it,
// flushed, then renamed.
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

/** `{ host, setUp }` from the record's text, or null when the text is not a record. */
export function parseRecord(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort().join();
  if (keys !== "host" && !(keys === "host,setUp" && value.setUp === true)) return null;
  const { host } = value;
  return typeof host === "string" && host !== "" && hostNameProblem(host) === null ? { host, setUp: keys !== "host" } : null;
}

/**
 * What to do with the volume. `found` is `{ record, hasRecords, inFolder }`: the record file's text or null when
 * there is no file, whether the volume holds anything that could be records, and whether the records folder
 * holds something.
 */
export function decideRecords({ host, before }, { record, hasRecords, inFolder }) {
  if (record !== null) {
    const remembered = parseRecord(record);
    if (remembered === null) return { action: "refuse", reason: "record_unreadable" };
    const note = remembered.setUp ? { setUp: true } : {};
    if (remembered.host === host) return { action: "keep", ...note };
    if (before === remembered.host) return { action: "rename", from: remembered.host, ...note };
    return { action: "refuse", reason: "other_installation", remembered: remembered.host };
  }
  // An earlier name says that records are expected. A new installation here would hide that they are elsewhere.
  if (!hasRecords) return before ? { action: "refuse", reason: "no_records_here", remembered: before } : { action: "create" };
  // Records that lie beside the folder are not the ones the runtime would open: adopting would make new ones.
  if (!inFolder) return { action: "refuse", reason: "records_outside_folder" };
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
  const hasRecords = names.some((name) => !OURS.has(name));
  const inFolder = names.includes(RECORDS_FOLDER) && !recordsAreEmpty(volume);
  return { record, hasRecords: hasRecords || inFolder, inFolder };
}

/** Writes a new file. What had the name before, a link too, is removed and never written through. */
function writeAll(file, bytes) {
  rmSync(file, { force: true });
  const handle = openSync(file, "wx", 0o600);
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

function writeRecord(volume, host, setUp) {
  const draft = path.join(volume, RECORD_DRAFT);
  writeAll(draft, Buffer.from(JSON.stringify(setUp ? { host, setUp: true } : { host }) + "\n"));
  renameSync(draft, path.join(volume, RECORD_FILE));
  flushFolder(volume);
}

/** Notes that set-up was completed. Throws on any failure; the record is then as it was. */
export function noteSetUp(volume, host) {
  writeRecord(volume, host, true);
}

/** Whether the records folder holds nothing, or is not there. A probe left by a start cut off is no record. */
export function recordsAreEmpty(volume) {
  try {
    return readdirSync(path.join(volume, RECORDS_FOLDER)).every((name) => name === PROBE_FILE);
  } catch (error) {
    if (error.code === "ENOENT") return true;
    throw error;
  }
}

/**
 * Makes the volume ready for the runtime: the records folder, a proof that the volume and the folder can still
 * be written, and only then the record when it is new or changes, before the folder gets any records. Throws on
 * any failure; a record is then as it was, or new whole.
 */
export function writeVolume(volume, host, { action, setUp }) {
  const records = path.join(volume, RECORDS_FOLDER);
  // Before the record changes: a full or read-only volume or folder ends the start here.
  probe(volume);
  mkdirSync(records, { recursive: true, mode: 0o700 });
  probe(records);
  if (action !== "keep") writeRecord(volume, host, setUp);
}
