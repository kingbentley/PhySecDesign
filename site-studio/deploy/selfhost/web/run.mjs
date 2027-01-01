// The web server's container from its start to its end (story 2.21, D-2): the settings, then one of the two ways
// to a certificate, which never turns into the other. With the operator's files: their checks, Caddy, and a look
// at the files every 30 seconds. With an authority: its root, what the volume holds, Caddy, and a look every 5
// seconds at the certificate shown (automatic-state.mjs). The places, Caddy and the clock come in as arguments, so
// that all of it is tested without Docker.
import { rmSync } from "node:fs";
import { atStart, watchAutomatic } from "./automatic-state.mjs";
import { issuerText, keptProblem, LETS_ENCRYPT, readAuthorityRoot } from "./automatic.mjs";
import { writeCandidate, writeIssuer, writeSource } from "./caddy.mjs";
import { checkPair, readPair } from "./certificate.mjs";
import { readKept, setAside, writtenFolders } from "./kept.mjs";
import { LINES } from "./lines.mjs";
import { servePair } from "./pair-server.mjs";
import { readWebSettings } from "./settings.mjs";
import { watchCertificate } from "./watch.mjs";

/** How often the files are looked at. A line about a pair that fails needs two looks: within a minute. */
export const LOOK_EVERY_MS = 30_000;
/** How often the certificate from an authority is looked at, which is only a greeting inside the container. */
export const SHOWN_LOOK_EVERY_MS = 5_000;
/** How long a look waits for the operator's files. */
export const READ_WITHIN_MS = 10_000;

/**
 * `read()` answering within `within` ms, or null. A read that hangs holds a thread of Node's few, so no second one
 * is begun while it does. `hung()` says whether one is still out.
 */
export function boundedRead(read, within) {
  let pending = null;
  const bounded = async () => {
    pending ??= read().finally(() => {
      pending = null;
    });
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(resolve, within, null);
    });
    try {
      return await Promise.race([pending, late]);
    } finally {
      clearTimeout(timer);
    }
  };
  bounded.hung = () => pending !== null;
  return bounded;
}

/**
 * Answers `{ stop, done }` as start/run.mjs does: `done` resolves to 0 after a stop that was asked for and to 1
 * for every refusal and failure. `program(settings)` is caddy.mjs's `caddy`.
 */
export function runWeb({ env, paths, say, program, timing = {}, readFiles = readPair }) {
  const { every = LOOK_EVERY_MS, lookAt = SHOWN_LOOK_EVERY_MS, readWithin = READ_WITHIN_MS, now = Date.now } = timing;
  const look = boundedRead(() => readFiles(paths.certificates), readWithin);
  let stopRequested = false;
  let server = null;
  let timer = null;

  async function main() {
    const read = readWebSettings(env);
    if (!read.ok) {
      say(LINES.setting(read.setting, read.problem));
      return 1;
    }
    const { settings } = read;
    return settings.certificates === "automatic" ? automatic(settings) : files(settings);
  }

  /** Runs the program until it ends, and looks every `period` while it does. */
  async function serve(web, period, look, failedLine) {
    server = web.start();
    let ended = false;
    /** The kind of failure already said, so that one that lasts is said once. */
    let failed = null;
    const next = () => {
      timer = setTimeout(async () => {
        try {
          await look();
          failed = null;
        } catch (error) {
          // What is served goes on being served, and it is looked at again.
          const kind = error?.code ?? error?.name ?? "unknown";
          if (kind !== failed) say(failedLine(kind));
          failed = kind;
        }
        if (!ended && !stopRequested) next();
      }, period);
    };
    next();
    await server.exited;
    ended = true;
    clearTimeout(timer);
    if (stopRequested) return 0;
    say(LINES.ended);
    return 1;
  }

  /** A certificate from an authority. The operator's certificate files are never read here (D-2, 1). */
  async function automatic(settings) {
    const root = readAuthorityRoot(paths.authorities);
    if (!root.ok) {
      say(LINES.rootRefused(root));
      return 1;
    }
    // A forgotten ACME_DIRECTORY must not turn to Let's Encrypt.
    if (root.file && !settings.directory) {
      say(LINES.rootWithoutDirectory);
      return 1;
    }
    const directory = settings.directory ?? LETS_ENCRYPT;
    const kept = readKept(paths.kept, directory, settings.host, now());
    const probe = () => keptProblem(paths.kept, () => writtenFolders(paths.kept, directory, settings.host));
    const unwritable = probe();
    const start = atStart({ kept: kept.state, writable: !unwritable });
    if (start.refuse) {
      say(start.refuse === "unreadable" ? LINES.keptUnreadable(kept) : LINES.keptUnwritable(unwritable));
      return 1;
    }
    if (start.setAside) {
      try {
        say(LINES.setAside(settings.host, setAside(paths.kept, directory, settings.host, now())));
      } catch (error) {
        say(LINES.setAsideFailed(settings.host, error.code ?? "unknown error"));
        return 1;
      }
    }
    if (start.unwritableLine) say(LINES.servedUnwritable(settings.host, unwritable, kept.notAfter));
    rmSync(paths.work, { recursive: true, force: true });
    writeIssuer(paths.work, issuerText({ directory, email: settings.email }, root.file));
    const web = program(settings);
    if (!web.valid()) {
      say(LINES.authorityNotTaken);
      return 1;
    }
    if (stopRequested) return 0;
    const named = settings.directory ?? "Let's Encrypt";
    say(LINES.automatic(settings.host, named));
    const watch = watchAutomatic({
      host: settings.host,
      authority: named,
      named: settings.directory !== null,
      say,
      now,
      probe,
      // Caddy reads its settings again, whether or not they changed, and so begins its asking anew.
      askAnew: () => web.reload(),
    });
    return serve(web, lookAt, async () => watch.look(await web.certificate()), LINES.shownFailed);
  }

  /** The operator's certificate files. */
  async function files(settings) {
    const check = (pair) => checkPair(pair, settings.host);
    const pair = await look();
    if (pair === null) {
      say(LINES.notReadAtStart);
      return 1;
    }
    const first = check(pair);
    if (!first.ok) {
      say(LINES.refused(first, settings.host));
      return 1;
    }
    rmSync(paths.work, { recursive: true, force: true });
    const web = program(settings);
    let inUse = pair;
    /** Whether Caddy would serve this pair: asked with a copy in memory, which goes at once. */
    function taken(next) {
      const candidate = writeCandidate(paths.work, next);
      try {
        return web.valid(candidate.file);
      } finally {
        rmSync(candidate.folder, { recursive: true, force: true });
      }
    }
    const source = await servePair({ port: paths.pairPort, current: () => inUse });
    try {
      writeSource(paths.work, source.url);
      if (!taken(pair) || !web.valid()) {
        say(LINES.refused({ file: "certificate.pem", fault: "not_taken" }, settings.host));
        return 1;
      }
      if (stopRequested) return 0;

      const install = async (next) => {
        if (!taken(next)) return "refused";
        inUse = next;
        return "taken";
      };
      const watch = watchCertificate({ first: { digest: pair.digest, leaf: first.leaf }, read: look, check, install, say, now, host: settings.host });
      watch.start();
      return await serve(web, every, () => watch.look(), LINES.lookFailed);
    } finally {
      source.close();
    }
  }

  const done = main().catch((error) => {
    // Never the error's own text.
    say(LINES.unexpected(error?.code ?? error?.name ?? "unknown"));
    server?.kill();
    return 1;
  });
  return {
    /** Whether a read of the operator's files still hangs: the process then cannot end by itself. */
    hung: () => look.hung(),
    stop() {
      stopRequested = true;
      clearTimeout(timer);
      server?.stop();
    },
    done,
  };
}
