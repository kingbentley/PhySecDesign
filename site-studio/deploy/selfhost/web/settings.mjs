// The web server's settings, read from the environment (story 2.21, D-2, D-4, D-8). No side effects.
import { PORT_PROBLEM, publicAuthority, publicPort, siteHost } from "../start/host.mjs";

/** `{ ok: true, settings: { host, port, authority } }` or `{ ok: false, setting, problem }`. */
export function readWebSettings(env) {
  const named = siteHost(env.SITE_HOST);
  if (!named.ok) return { ok: false, setting: "SITE_HOST", problem: named.problem };
  const { host } = named;
  const port = publicPort(env.HTTPS_PORT);
  if (port === null) return { ok: false, setting: "HTTPS_PORT", problem: PORT_PROBLEM };
  const certificates = env.CERTIFICATES || "automatic";
  // Never a silent change from one way to the other (D-2, 1).
  if (certificates === "automatic") {
    return { ok: false, setting: "CERTIFICATES", problem: "automatic certificates are not in this version yet. Set it to files, and put certificate.pem and private-key.pem in the folder certificates/" };
  }
  if (certificates !== "files") return { ok: false, setting: "CERTIFICATES", problem: "it must be files" };
  return { ok: true, settings: { host, port, authority: publicAuthority(host, port) } };
}
