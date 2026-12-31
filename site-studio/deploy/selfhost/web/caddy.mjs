// The web server's program, Caddy, and what it is given (story 2.21, D-2, 4). The pair it serves is a copy of
// its own in memory, named by one line in tls.caddy, which the Caddyfile imports: it never reads half a pair.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { connect } from "node:tls";
import { CERTIFICATE_FILE, KEY_FILE } from "./certificate.mjs";

/** The file the Caddyfile imports, in `work`. */
export const TLS_FILE = "tls.caddy";

/** A host name as a pattern that only it matches. */
const literal = (host) => host.replace(/\./g, "\\.");

/** What Caddy's environment holds: the settings the Caddyfile names, and where Caddy may write. */
export function caddyEnvironment({ settings, paths }) {
  return {
    SITE_HOST: settings.host,
    SITE_HOST_PATTERN: literal(settings.host),
    PUBLIC_AUTHORITY: settings.authority,
    UPSTREAM_SOCKET: paths.socket,
    TLS_FILE: path.join(paths.work, TLS_FILE),
    XDG_CONFIG_HOME: path.join(paths.work, "config"),
    XDG_DATA_HOME: path.join(paths.work, "data"),
    HOME: paths.work,
  };
}

/** Writes copy `number` of the pair and names it in tls.caddy. Answers the copy's folder. */
export function writePair(work, number, pair) {
  const folder = path.join(work, `pair-${number}`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const certificate = path.join(folder, CERTIFICATE_FILE);
  const key = path.join(folder, KEY_FILE);
  writeFileSync(certificate, pair.certificate.bytes, { mode: 0o600 });
  writeFileSync(key, pair.key.bytes, { mode: 0o600 });
  writeFileSync(path.join(work, TLS_FILE), `tls ${certificate} ${key}\n`, { mode: 0o600 });
  return folder;
}

/** The fingerprint of the certificate that `port` of this machine shows for `host`, or null. */
function shownFingerprint(port, host) {
  return new Promise((resolve) => {
    // Only to see which certificate our own server shows: nothing is sent over the connection, so whether it is
    // trusted is not asked.
    const socket = connect({ host: "127.0.0.1", port, servername: host, rejectUnauthorized: false });
    const end = (answer) => {
      socket.destroy();
      resolve(answer);
    };
    socket.setTimeout(2000, () => end(null));
    socket.once("error", () => end(null));
    socket.once("secureConnect", () => end(socket.getPeerX509Certificate()?.fingerprint256 ?? null));
  });
}

export function caddy({ paths, settings, port = 8443 }) {
  const env = caddyEnvironment({ settings, paths });
  const config = ["--config", paths.caddyfile, "--adapter", "caddyfile"];
  let child = null;
  return {
    /** Whether Caddy would take what tls.caddy names now. Its own words are not shown. */
    valid: () => spawnSync(paths.caddy, ["validate", ...config], { env, stdio: "ignore" }).status === 0,
    /** Starts it: `{ exited, stop, kill }`. */
    start() {
      child = spawn(paths.caddy, ["run", ...config], { env, stdio: ["ignore", "inherit", "inherit"] });
      const exited = new Promise((resolve) => {
        child.once("exit", () => resolve());
        child.once("error", () => resolve());
      });
      return { exited, stop: () => child.kill("SIGTERM"), kill: () => child.kill("SIGKILL") };
    },
    /** Caddy's signal to read its settings again, which works with the admin interface off. */
    reload: () => child?.kill("SIGUSR1"),
    shown: () => shownFingerprint(port, settings.host),
  };
}
