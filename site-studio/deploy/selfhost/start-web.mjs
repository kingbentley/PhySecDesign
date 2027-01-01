// The web server's start (story 2.21): checks the settings, then either the operator's certificate files or an
// authority's root and what the volume certificates-kept holds, starts Caddy and looks on while it serves. Caddy
// asks this process for the operator's pair at each greeting. The rules are in web/.
//
// Exit code: 0 after a stop that was asked for, 1 for every refusal and failure. While a read of the operator's
// files hangs, the process is killed at its end instead (SIGKILL, so 137), whatever the end was.
import { caddy } from "./web/caddy.mjs";
import { WEB_PATHS } from "./web/paths.mjs";
import { runWeb } from "./web/run.mjs";

const say = (line) => process.stdout.write(`${line}\n`);

let started = null;
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => started?.stop());
// The copies of the key are this user's alone.
process.umask(0o077);
started = runWeb({ env: process.env, paths: WEB_PATHS, say, program: (settings) => caddy({ paths: WEB_PATHS, settings }) });

// The exit waits until the last line has left this process: writes to a pipe are not at once on Linux.
// With a read that hangs, `process.exit` waits for it for ever (libuv joins its threads), so the process is ended.
started.done.then((code) => process.stdout.write("", () => (started.hung() ? process.kill(process.pid, "SIGKILL") : process.exit(code))));
