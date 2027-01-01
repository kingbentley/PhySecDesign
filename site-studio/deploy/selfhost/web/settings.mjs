// The web server's settings, read from the environment (story 2.21, D-2, D-4, D-8). No side effects. No
// problem here quotes a value, which could hold a password.
import { PORT_PROBLEM, publicAuthority, publicPort, siteHost } from "../start/host.mjs";
import { privateName } from "./automatic.mjs";

const DIRECTORY = /^https:\/\/[A-Za-z0-9.\-[\]:]+(\/[A-Za-z0-9._~%\/-]*)?$/;
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
/** The bounds of RENEW_INTERVAL, which is for tests. The upper one is Caddy's own interval. */
const INTERVAL_SECONDS = { from: 5, to: 600 };

/** An https address without a user, a question mark or anything else that the Caddyfile could read. */
function isDirectory(value) {
  if (!DIRECTORY.test(value)) return false;
  try {
    return new URL(value).hostname !== "";
  } catch {
    return false;
  }
}

/** "90s" or "2m" within the bounds, or null. */
function interval(value) {
  const match = /^([0-9]{1,4})([sm])$/.exec(value);
  const seconds = match ? Number(match[1]) * (match[2] === "m" ? 60 : 1) : 0;
  return seconds >= INTERVAL_SECONDS.from && seconds <= INTERVAL_SECONDS.to ? value : null;
}

/**
 * `{ ok: true, settings: { host, port, authority, certificates, directory, email, renewInterval } }`, where
 * `directory`, `email` and `renewInterval` are null when not set, or `{ ok: false, setting, problem }`.
 */
export function readWebSettings(env) {
  const no = (setting, problem) => ({ ok: false, setting, problem });
  const named = siteHost(env.SITE_HOST);
  if (!named.ok) return no("SITE_HOST", named.problem);
  const { host } = named;
  const port = publicPort(env.HTTPS_PORT);
  if (port === null) return no("HTTPS_PORT", PORT_PROBLEM);
  const certificates = env.CERTIFICATES || "automatic";
  // Never a silent change from one way to the other (D-2, 1).
  if (certificates !== "automatic" && certificates !== "files") return no("CERTIFICATES", "it must be automatic or files");
  const directory = env.ACME_DIRECTORY || null;
  if (directory && !isDirectory(directory)) return no("ACME_DIRECTORY", "it must be the https:// address of an authority's ACME directory, without a user name, a question mark or a space");
  const email = env.ACME_EMAIL || null;
  if (email && !EMAIL.test(email)) return no("ACME_EMAIL", "it must be one e-mail address, such as admin@example.com");
  const renewInterval = env.RENEW_INTERVAL ? interval(env.RENEW_INTERVAL) : null;
  if (env.RENEW_INTERVAL && !renewInterval) return no("RENEW_INTERVAL", `it is for tests only. Leave it empty; it takes ${INTERVAL_SECONDS.from}s to ${INTERVAL_SECONDS.to / 60}m`);
  if (certificates === "automatic" && !directory && privateName(host)) {
    return no("SITE_HOST", `no public certificate authority can certify ${host}. Either set CERTIFICATES=files and put certificate.pem and private-key.pem in the folder certificates/, or name your own authority with ACME_DIRECTORY`);
  }
  return { ok: true, settings: { host, port, authority: publicAuthority(host, port), certificates, directory, email, renewInterval } };
}
