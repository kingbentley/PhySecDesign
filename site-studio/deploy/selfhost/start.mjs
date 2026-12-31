// The application container's start (story 2.21): checks the settings and the bundle, takes the lock, checks
// whose records the volume holds, learns from the runtime whether set-up is open, and only then makes and
// prints a set-up code (decisions D-1, D-5). The rules are in start/: prepare.mjs for what comes before the
// runtime, machine.mjs for what comes after.
//
// Exit code: 0 after a stop that was asked for, 1 for every refusal and failure.
//
// Secrets: the set-up code goes to the runtime in its environment and to this container's output, nowhere
// else; the deployment key goes to the runtime in its environment alone. No argument, file or error holds
// either.
import { rmSync, writeFileSync } from "node:fs";
import { generateSetupCode, SETUP_STATE_PATH } from "../setup-code.mjs";
import { askSetupState, getOverSocket } from "./start/ask.mjs";
import { LINES } from "./start/lines.mjs";
import { PATHS } from "./start/paths.mjs";
import { prepare, Refused } from "./start/prepare.mjs";
import { startRuntime } from "./start/runtime.mjs";
import { supervise } from "./start/supervise.mjs";

const say = (line) => process.stdout.write(`${line}\n`);

/** One line when the records were saved with another key; the start goes on (decisions D-8, 2). */
async function checkKey(settings) {
  if (!settings.deploymentKey) return;
  const reply = await getOverSocket(PATHS.socket, "/api/v1/deployment-key/state", settings.host);
  if (reply?.status === 200 && reply.body?.key === "mismatch") say(LINES.otherKey);
}

async function main() {
  // Before anything else, so that a stop during the checks is not lost.
  let stopRequested = false;
  let supervisor = null;
  for (const signal of ["SIGTERM", "SIGINT"]) {
    process.on(signal, () => {
      stopRequested = true;
      supervisor?.stop();
    });
  }
  rmSync(PATHS.decided, { force: true });
  // The files and the socket made from here on are this user's alone.
  process.umask(0o077);
  const { settings, lockFiles } = await prepare({ env: process.env, paths: PATHS, say });
  if (stopRequested) return 0;
  supervisor = supervise({
    startRuntime: (code) => startRuntime({ paths: PATHS, settings, lockFiles, code }),
    askState: () => askSetupState(PATHS.socket, SETUP_STATE_PATH, settings.host),
    makeCode: () => generateSetupCode(),
    printCode: (code) => say(LINES.code(code, settings.host, new Date().toISOString())),
    say: (name, detail) => say(name === "unexpected" ? LINES.unexpected(detail) : LINES[name]),
    decided() {
      writeFileSync(PATHS.decided, "");
      checkKey(settings).catch(() => {});
    },
    undecide: () => rmSync(PATHS.decided, { force: true }),
  });
  supervisor.begin();
  return supervisor.done;
}

// The exit waits until the last line has left this process: writes to a pipe are not at once on Linux.
const exit = (code) => process.stdout.write("", () => process.exit(code));

main().then(exit, (error) => {
  // Never the error's own text: only our lines and a code.
  say(error instanceof Refused ? error.message : LINES.unexpected(error?.code ?? error?.name ?? "unknown"));
  exit(1);
});
