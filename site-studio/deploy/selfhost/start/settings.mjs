// The operator's settings, read from the environment (story 2.21, D-4, D-8). No side effects.
//
// `readSettings` answers `{ ok: true, settings }` or `{ ok: false, setting, problem }`. Neither ever holds the
// value of the deployment key.
import { isDeploymentKey } from "../../deployment-key.mjs";
import { hostNameProblem, lower, PORT_PROBLEM, publicPort, siteHost } from "./host.mjs";
import { mailAddress } from "./mail.mjs";

export { hostNameProblem };

/** The word that says the records' earlier host name is not known (D-5, 5). */
export const BEFORE_UNKNOWN = "unknown";

export function readSettings(env) {
  const named = siteHost(env.SITE_HOST);
  if (!named.ok) return { ok: false, setting: "SITE_HOST", problem: named.problem };
  const { host } = named;

  if (host === BEFORE_UNKNOWN) return { ok: false, setting: "SITE_HOST", problem: `the word ${BEFORE_UNKNOWN} is kept for SITE_HOST_BEFORE. Give the DNS name people will use` };

  const before = lower(env.SITE_HOST_BEFORE ?? "");
  if (before !== "" && before !== BEFORE_UNKNOWN && hostNameProblem(before)) {
    return { ok: false, setting: "SITE_HOST_BEFORE", problem: `it must be empty, the earlier host name, or the word ${BEFORE_UNKNOWN}` };
  }

  const key = env.DEPLOYMENT_KEY ?? "";
  if (key !== "" && !isDeploymentKey(key)) return { ok: false, setting: "DEPLOYMENT_KEY", problem: "it is not a deployment key" };

  const port = publicPort(env.HTTPS_PORT);
  if (port === null) return { ok: false, setting: "HTTPS_PORT", problem: PORT_PROBLEM };

  const server = env.PRIVATE_MAIL_SERVER ?? "";
  const mail = server === "" ? { ok: true, address: null } : mailAddress(server);
  if (!mail.ok) return { ok: false, setting: "PRIVATE_MAIL_SERVER", problem: mail.problem };

  return { ok: true, settings: { host, port, before, deploymentKey: key === "" ? null : key, mailServer: mail.address } };
}
