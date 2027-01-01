// The web server's program, Caddy, and what it is given (story 2.21, D-2, 4). With the operator's files,
// tls.caddy, which the Caddyfile imports, has Caddy ask for the pair at each greeting (pair-server.mjs); a copy in
// memory is written only for Caddy to check a pair before it is served.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { connect } from "node:tls";
import { CERTIFICATE_FILE, KEY_FILE } from "./certificate.mjs";

/** The file the Caddyfile imports, in `work`. */
export const TLS_FILE = "tls.caddy";

/** A host name as a pattern that only it matches. */
const literal = (host) => host.replace(/\./g, "\\.");

/** The file that the site of every other name imports. */
export const OTHER_TLS_FILE = "tls-other.caddy";

/** What Caddy's environment holds: the settings the Caddyfile names, and where Caddy may write. */
export function caddyEnvironment({ settings, paths }) {
  const files = settings.certificates === "files";
  return {
    AUTO_HTTPS: files ? "off" : "disable_redirects",
    STORAGE: files ? path.join(paths.work, "storage") : paths.kept,
    RENEW_INTERVAL: settings.renewInterval ?? "10m",
    OTHER_TLS_FILE: path.join(paths.work, files ? TLS_FILE : OTHER_TLS_FILE),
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

/** Writes a copy of `pair` in `work`, and a settings file that names it, for `valid` alone. */
export function writeCandidate(work, pair) {
  const folder = path.join(work, "candidate");
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const certificate = path.join(folder, CERTIFICATE_FILE);
  const key = path.join(folder, KEY_FILE);
  writeFileSync(certificate, pair.certificate.bytes, { mode: 0o600 });
  writeFileSync(key, pair.key.bytes, { mode: 0o600 });
  const file = path.join(folder, TLS_FILE);
  writeFileSync(file, `tls ${certificate} ${key}\n`, { mode: 0o600 });
  return { folder, file };
}

/** What the sites import with the operator's files: where the pair is asked for. */
export function writeSource(work, url) {
  mkdirSync(work, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(work, TLS_FILE), `tls {\n\tget_certificate http ${url}\n}\n`, { mode: 0o600 });
}

/** Writes what an authority's certificate needs: the issuer for the site, and nothing for other names. */
export function writeIssuer(work, text) {
  mkdirSync(work, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(work, TLS_FILE), text, { mode: 0o600 });
  // Not empty: Caddy would warn about an empty file at each start.
  writeFileSync(path.join(work, OTHER_TLS_FILE), "# No certificate is asked for another name.\n", { mode: 0o600 });
}

/** `{ serial, fingerprint, notBefore, notAfter }` of the certificate that `port` shows for `host`, or null. */
function shownCertificate(port, host) {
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
    socket.once("secureConnect", () => {
      const leaf = socket.getPeerX509Certificate();
      end(leaf ? { serial: leaf.serialNumber, fingerprint: leaf.fingerprint256, notBefore: leaf.validFromDate.getTime(), notAfter: leaf.validToDate.getTime() } : null);
    });
  });
}

export function caddy({ paths, settings, port = 8443 }) {
  const env = caddyEnvironment({ settings, paths });
  const config = ["--config", paths.caddyfile, "--adapter", "caddyfile"];
  let child = null;
  return {
    /** Whether Caddy would take the settings, with `file` in place of tls.caddy where given. Its words are not shown. */
    valid: (file) => spawnSync(paths.caddy, ["validate", ...config], { env: file ? { ...env, TLS_FILE: file, OTHER_TLS_FILE: file } : env, stdio: "ignore" }).status === 0,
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
    certificate: () => shownCertificate(port, settings.host),
  };
}
