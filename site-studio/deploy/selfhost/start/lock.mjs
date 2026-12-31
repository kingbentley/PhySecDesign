// An exclusive lock on a file or a folder (story 2.21, D-5, 6). Node has no `flock`, so the `flock` program takes it on a
// file this process has open. The lock belongs to the open file, not to that program: it is held while this
// process or a child that was given the file lives, and goes when they end, also by force.
import { spawnSync } from "node:child_process";
import { closeSync, constants, fstatSync, openSync } from "node:fs";

const LOCKED_ELSEWHERE = 75;

// Windows, where only the unit tests run this, has none of these.
const { O_CREAT, O_RDONLY, O_RDWR, O_DIRECTORY = 0, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = constants;

/** Answers `{ held: true, fd }` or `{ held: false }` when another holds it. Throws when it cannot be tried. */
function lockOpen(fd, spawn) {
  const result = spawn("flock", ["--exclusive", "--nonblock", "--conflict-exit-code", String(LOCKED_ELSEWHERE), "3"], { stdio: ["ignore", "ignore", "ignore", fd] });
  if (result.status === 0) return { held: true, fd };
  closeSync(fd);
  if (result.status === LOCKED_ELSEWHERE) return { held: false };
  throw Object.assign(new Error("flock failed"), { code: result.error?.code ?? "FLOCK" });
}

/**
 * Takes the lock on `file`, made when it is not there. Only a plain file is taken: not a link, and not a pipe,
 * which is opened without waiting for its other end.
 */
export function takeLock(file, spawn = spawnSync) {
  const fd = openSync(file, O_RDWR | O_CREAT | O_NOFOLLOW | O_NONBLOCK, 0o600);
  if (!fstatSync(fd).isFile()) {
    closeSync(fd);
    throw Object.assign(new Error("not a plain file"), { code: "ENOTFILE" });
  }
  return lockOpen(fd, spawn);
}

/** Takes the lock on the folder itself, wherever and however often it is mounted. */
export function takeFolderLock(folder, spawn = spawnSync) {
  return lockOpen(openSync(folder, O_RDONLY | O_DIRECTORY | O_NONBLOCK), spawn);
}
