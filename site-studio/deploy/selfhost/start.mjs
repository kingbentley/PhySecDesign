// The application container's start (story 2.21): checks the settings and the bundle, takes the lock, checks
// whose records the volume holds, learns from the runtime whether set-up is open, and only then makes and
// prints a set-up code (decisions D-1, D-5). The rules are in start/: prepare.mjs for what comes before the
// runtime, machine.mjs for what comes after, run.mjs for the two together.
//
// Exit code: 0 after a stop that was asked for, 1 for every refusal and failure. A stop in the first moments,
// before the handlers below, ends with 143 under an init process.
//
// Secrets: the set-up code goes to the runtime in its environment and to this container's output, nowhere
// else; the deployment key goes to the runtime in its environment alone. No argument, file or error holds
// either.
import { PATHS } from "./start/paths.mjs";
import { run } from "./start/run.mjs";

const say = (line) => process.stdout.write(`${line}\n`);

// The handlers come first, so that a stop during the checks is not lost. Before Node has run this far there
// is none: under an init process (docker run --init) the signal then ends Node, and the container with 143;
// without one the stop is lost.
let started = null;
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => started?.stop());
// The files and the socket made from here on are this user's alone.
process.umask(0o077);
started = run({ env: process.env, paths: PATHS, say });

// The exit waits until the last line has left this process: writes to a pipe are not at once on Linux.
started.done.then((code) => process.stdout.write("", () => process.exit(code)));
