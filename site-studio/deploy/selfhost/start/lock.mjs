// An exclusive lock on a file (story 2.21, D-5, 6). Node has no `flock`, so the `flock` program takes it on a
// file this process has open. The lock belongs to the open file, not to that program: it is held while this
// process or a child that was given the file lives, and goes when they end, also by force.
import { spawnSync } from "node:child_process";
import { openSync, closeSync } from "node:fs";

const LOCKED_ELSEWHERE = 75;

/**
 * Takes the lock on `file`, made when it is not there. Answers `{ held: true, fd }` or `{ held: false }` when
 * another holds it. Throws when the lock cannot be tried at all.
 */
export function takeLock(file, spawn = spawnSync) {
  const fd = openSync(file, "a", 0o600);
  const result = spawn("flock", ["--exclusive", "--nonblock", "--conflict-exit-code", String(LOCKED_ELSEWHERE), "3"], { stdio: ["ignore", "ignore", "ignore", fd] });
  if (result.status === 0) return { held: true, fd };
  closeSync(fd);
  if (result.status === LOCKED_ELSEWHERE) return { held: false };
  throw Object.assign(new Error("flock failed"), { code: result.error?.code ?? "FLOCK" });
}
