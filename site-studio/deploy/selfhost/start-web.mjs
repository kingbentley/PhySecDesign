// The web server's start (story 2.21): checks the settings and the operator's certificate files, gives Caddy its
// own copy of them and looks at the files again while it serves. The rules are in web/.
//
// Exit code: 0 after a stop that was asked for, 1 for every refusal and failure.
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
