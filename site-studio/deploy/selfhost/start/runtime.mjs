// The runtime's command and the runtime itself (story 2.21, D-1, 3).
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { RECORDS_FOLDER } from "./records.mjs";

/**
 * How the runtime is started. Its environment holds the deployment key and the set-up code and nothing else of
 * this process's, so that a SETUP_CODE given to the container from outside is never passed on. Neither value is
 * an argument.
 */
export function runtimeCommand({ paths, settings, code, configuration = null }) {
  const env = {};
  if (settings.deploymentKey) env.DEPLOYMENT_KEY = settings.deploymentKey;
  if (code) env.SETUP_CODE = code;
  const args = [
    "serve",
    // With a private mail server, the copy that has its block turned on, which names the bundle from there.
    ...(configuration ? [configuration.config, "--import-path", configuration.importPath] : [paths.config]),
    "--directory-path",
    `do-storage=${path.join(paths.records, RECORDS_FOLDER)}`,
    "--directory-path",
    `assets=${paths.app}`,
    "--socket-addr",
    `http=unix:${paths.socket}`,
  ];
  return { command: paths.workerd, args, env };
}

/** A runtime as supervise.mjs wants it: `{ exited, stop, kill }`. */
export function startRuntime({ paths, settings, lockFiles, code, configuration }) {
  // A socket file left behind, by force or by the runtime before this one, stops the runtime ("address already
  // in use"). Under the socket folder's lock nobody else listens on it.
  rmSync(paths.socket, { force: true });
  const { command, args, env } = runtimeCommand({ paths, settings, code, configuration });
  // The lock files are handed on: a lock lasts as long as either process lives.
  const child = spawn(command, args, { env, stdio: ["ignore", "inherit", "inherit", ...lockFiles] });
  const exited = new Promise((resolve) => {
    child.once("exit", (status, signal) => resolve({ clean: status === 0 || signal === "SIGTERM" }));
    // It could not be started at all.
    child.once("error", () => resolve({ clean: false }));
  });
  return { exited, stop: () => child.kill("SIGTERM"), kill: () => child.kill("SIGKILL") };
}
