// One start of the application's container, from its checks to its end (story 2.21): prepare.mjs, then the
// table of machine.mjs carried out by supervise.mjs with the real files. The places (`paths`), the runtime and
// the pauses come in as arguments, so that all of it is tested without Docker.
import { rmSync, writeFileSync } from "node:fs";
import { generateSetupCode, SETUP_STATE_PATH } from "../../setup-code.mjs";
import { askSetupState, getOverSocket } from "./ask.mjs";
import { publicAuthority } from "./host.mjs";
import { LINES } from "./lines.mjs";
import { prepare, Refused } from "./prepare.mjs";
import { noteSetUp } from "./records.mjs";
import { startRuntime as startWorkerd } from "./runtime.mjs";
import { supervise } from "./supervise.mjs";

/**
 * Answers `{ stop, done }`: `stop()` asks for a clean end, also during the checks; `done` resolves to the exit
 * code, 0 after a stop that was asked for and 1 for every refusal and failure. It never rejects.
 */
export function run({ env, paths, say, startRuntime = startWorkerd, timing }) {
  let stopRequested = false;
  let supervisor = null;

  /** One line when the records were saved with another key; the start goes on (decisions D-8, 2). */
  async function checkKey(settings) {
    if (!settings.deploymentKey) return;
    const reply = await getOverSocket(paths.socket, "/api/v1/deployment-key/state", settings.host);
    if (reply?.status === 200 && reply.body?.key === "mismatch") say(LINES.otherKey);
  }

  async function main() {
    rmSync(paths.decided, { force: true });
    const { settings, lockFiles, setUpCompleted, configuration } = await prepare({ env, paths, say });
    if (stopRequested) return 0;
    supervisor = supervise({
      startRuntime: (code) => startRuntime({ paths, settings, lockFiles, code, configuration }),
      askState: () => askSetupState(paths.socket, SETUP_STATE_PATH, settings.host),
      makeCode: () => generateSetupCode(),
      printCode: (code) => say(LINES.code(code, publicAuthority(settings.host, settings.port), new Date().toISOString())),
      say(name, detail) {
        const line = LINES[name];
        say(typeof line === "function" ? line(detail) : line);
      },
      decided() {
        writeFileSync(paths.decided, "");
        checkKey(settings).catch(() => {});
      },
      undecide: () => rmSync(paths.decided, { force: true }),
      setUpCompleted,
      noteSetUp: () => noteSetUp(paths.records, settings.host),
      timing,
    });
    supervisor.begin();
    return supervisor.done;
  }

  const done = main().catch((error) => {
    // Never the error's own text: only our lines and a code.
    say(error instanceof Refused ? error.message : LINES.unexpected(error?.code ?? error?.name ?? "unknown"));
    return 1;
  });
  return {
    stop() {
      stopRequested = true;
      supervisor?.stop();
    },
    done,
  };
}
