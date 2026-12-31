// The checks before the runtime starts (story 2.21, INV-2), in the order that counts: settings, bundle, the
// records lock, whose records they are, that they can be written, the socket folder's lock. Nothing on the
// records volume is read or written before its lock is held, and nothing but the lock file is made there for
// a volume that is refused.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { bundleProblem } from "../../bundle-check.mjs";
import { LINES } from "./lines.mjs";
import { takeLock } from "./lock.mjs";
import { decideRecords, LOCK_FILE, readVolume, writeVolume } from "./records.mjs";
import { readSettings } from "./settings.mjs";

/** A refusal before the runtime starts: its message is the line to print. */
export class Refused extends Error {}

const refuse = (line) => {
  throw new Refused(line);
};

/** Runs `work`; a failure of the file system is a refusal that names `what` and the error's code only. */
function onVolume(what, work) {
  try {
    return work();
  } catch (error) {
    return refuse(LINES.volume(what, error?.code ?? "unknown error"));
  }
}

/**
 * Answers `{ settings, lockFiles }` when the runtime may start, else throws `Refused`. `say` prints a line.
 * `paths` is `{ records, socketFolder, bundle }` (start/paths.mjs in the image).
 */
export async function prepare({ env, paths, say }) {
  const read = readSettings(env);
  if (!read.ok) refuse(read.setting === "DEPLOYMENT_KEY" ? LINES.badKey : LINES.setting(read.setting, read.problem));
  const { settings } = read;

  const problem = await bundleProblem(() => readFile(paths.bundle, "utf8"));
  if (problem) refuse(LINES.bundle[problem]);

  const records = onVolume("records volume", () => takeLock(path.join(paths.records, LOCK_FILE)));
  if (!records.held) refuse(LINES.inUse);

  const found = onVolume("records volume", () => readVolume(paths.records));
  const decision = decideRecords(settings, found);
  if (decision.action === "refuse") refuse(LINES.records[decision.reason](settings.host, decision.remembered));
  onVolume("records volume", () => writeVolume(paths.records, settings.host, decision));
  if (decision.action === "create") say(LINES.newInstallation(settings.host));
  if (decision.action === "rename") say(LINES.renamed(decision.from, settings.host));
  if (decision.action === "adopt") say(LINES.adopted(settings.host));
  if (!settings.deploymentKey) say(LINES.noKey);

  // The socket's folder has a lock of its own, so that two installations given one by mistake never answer
  // for each other.
  const socket = onVolume("socket folder", () => takeLock(path.join(paths.socketFolder, LOCK_FILE)));
  if (!socket.held) refuse(LINES.socketInUse);

  return { settings, lockFiles: [records.fd, socket.fd] };
}
