import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// Where a run of the browser tests puts its traces and screenshots (retrospective of story 2.1). Playwright empties its
// output folder as a run starts, so with one folder for every run the trace of a failure seen once was lost to the next
// run. On this computer each run has a folder of its own in test-results/, removed when it is a week old. CI starts with
// none and uploads the whole of test-results/, so it keeps the one folder.

export const OUTPUT_LIFE_MS = 7 * 24 * 60 * 60_000;
/** A run's folder: when the run started, in milliseconds, and its id. Nothing else in test-results/ is ever removed. */
const RUN_FOLDER = /^run-(\d{13})-[0-9a-f]{16}$/;

export function outputFolder(root, { ci, start, runId }) {
  return ci ? root : join(root, `run-${start}-${runId}`);
}

/** Removes the folders in `root` of runs that started more than a week before `now`. Best effort: one held open stays. */
export function removeOldOutput(root, now = Date.now(), rm = rmSync) {
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch {
    return; // No run yet.
  }
  for (const entry of entries) {
    const start = entry.isDirectory() ? RUN_FOLDER.exec(entry.name)?.[1] : undefined;
    if (start === undefined || now - Number(start) <= OUTPUT_LIFE_MS) continue;
    try {
      rm(join(root, entry.name), { recursive: true, force: true });
    } catch {
      // Held open by a trace viewer, for example; the next run tries again.
    }
  }
}
