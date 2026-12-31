// The checks before the runtime starts (story 2.21, INV-2), in the order that counts: settings, bundle, /tmp,
// that the records are a volume of their own, the records lock and the records folder's lock, whose records
// they are, the socket folder's lock, that they can be written. Nothing on the records volume is read or
// written before its locks are held, and nothing but the lock file is made there for a start that is refused
// before the records are written.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { bundleProblem } from "../../bundle-check.mjs";
import { LINES } from "./lines.mjs";
import { takeFolderLock, takeLock } from "./lock.mjs";
import { mountPoints } from "./mounts.mjs";
import { decideRecords, LOCK_FILE, readVolume, RECORDS_FOLDER, recordsAreEmpty, writeVolume } from "./records.mjs";
import { readSettings } from "./settings.mjs";

/** A refusal before the runtime starts: its message is the line to print. */
export class Refused extends Error {}

const refuse = (line) => {
  throw new Refused(line);
};

const NOT_PLAIN = new Set(["EISDIR", "ELOOP", "ENOTFILE", "ENXIO"]);

/** The lock on the lock file in `folder`. */
function lockIn(what, folder) {
  try {
    return takeLock(path.join(folder, LOCK_FILE));
  } catch (error) {
    if (NOT_PLAIN.has(error?.code)) return refuse(LINES.lockFile(what));
    return refuse(LINES.volume(what, error?.code ?? "unknown error"));
  }
}

/** The lock on the records folder, or null while there is no folder. */
function lockRecordsFolder(folder) {
  const lock = onVolume("records volume", () => {
    try {
      return takeFolderLock(folder);
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  });
  if (lock && !lock.held) refuse(LINES.inUse);
  return lock;
}

/** Throws unless a file can be made beside the start's mark, which is written only after the code is printed. */
function probeTemporary(decided) {
  const file = `${decided}.probe`;
  try {
    rmSync(file, { force: true });
    writeFileSync(file, "", { flag: "wx" });
    rmSync(file);
  } catch (error) {
    refuse(LINES.temporary(error?.code ?? "unknown error"));
  }
}

/** Runs `work`; a failure of the file system is a refusal that names `what` and the error's code only. */
function onVolume(what, work) {
  try {
    return work();
  } catch (error) {
    return refuse(LINES.volume(what, error?.code ?? "unknown error"));
  }
}

/**
 * Answers `{ settings, lockFiles, setUpCompleted }` when the runtime may start, else throws `Refused`. `say`
 * prints a line. `paths` is `{ records, socketFolder, bundle, decided, mountinfo }` (start/paths.mjs).
 */
export async function prepare({ env, paths, say }) {
  const read = readSettings(env);
  if (!read.ok) refuse(read.setting === "DEPLOYMENT_KEY" ? LINES.badKey : LINES.setting(read.setting, read.problem));
  const { settings } = read;

  const problem = await bundleProblem(() => readFile(paths.bundle, "utf8"));
  if (problem) refuse(LINES.bundle[problem]);
  probeTemporary(paths.decided);

  // Records that are no volume go with the container; a records folder mounted by itself could be another's,
  // with a lock file and a name of its own around it.
  const recordsFolder = path.join(paths.records, RECORDS_FOLDER);
  const mounts = onVolume("records volume", () => mountPoints(readFileSync(paths.mountinfo, "utf8")));
  if (!mounts.includes(paths.records)) refuse(LINES.noVolume(paths.records));
  if (mounts.some((point) => point === recordsFolder || point.startsWith(recordsFolder + path.sep))) refuse(LINES.folderMounted(recordsFolder));

  const records = lockIn("records volume", paths.records);
  if (!records.held) refuse(LINES.inUse);
  // The folder the runtime stores in has a lock of its own: the same storage can be reached from another volume.
  let folder = lockRecordsFolder(recordsFolder);

  const found = onVolume("records volume", () => readVolume(paths.records));
  const decision = decideRecords(settings, found);
  if (decision.action === "refuse") refuse(LINES.records[decision.reason](settings.host, decision.remembered));
  const empty = onVolume("records volume", () => recordsAreEmpty(paths.records));
  // Set up, and nothing left: refused before a runtime could make new, empty databases.
  if (decision.setUp && empty) refuse(LINES.records_missing);
  // The socket's folder has a lock of its own, so that two installations given one by mistake never answer
  // for each other. Taken before anything on the records volume changes.
  const socket = lockIn("socket folder", paths.socketFolder);
  if (!socket.held) refuse(LINES.socketInUse);
  onVolume("records volume", () => writeVolume(paths.records, settings.host, decision));
  folder ??= lockRecordsFolder(recordsFolder);
  if (decision.action === "create") say(LINES.newInstallation(settings.host));
  if (decision.action === "rename") say(LINES.renamed(decision.from, settings.host));
  if (decision.action === "adopt") say(LINES.adopted(settings.host));
  if (settings.before && (decision.action === "keep" || decision.action === "create")) say(LINES.beforeNotNeeded);
  if (empty && decision.action === "keep") say(LINES.emptyRecords(settings.host));
  if (!settings.deploymentKey) say(LINES.noKey);

  return { settings, lockFiles: [records.fd, folder.fd, socket.fd], setUpCompleted: decision.setUp === true };
}
