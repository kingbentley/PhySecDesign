// The operator's settings, read from the environment (story 2.21, D-4, D-8). No side effects.
//
// `readSettings` answers `{ ok: true, settings }` or `{ ok: false, setting, problem }`. Neither ever holds the
// value of the deployment key.
import { isDeploymentKey } from "../../deployment-key.mjs";

/** The word that says the records' earlier host name is not known (D-5, 5). */
export const BEFORE_UNKNOWN = "unknown";

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/** What is wrong with a host name (already in small letters), or null. A single label is a name. */
export function hostNameProblem(host) {
  if (/\s/.test(host)) return "it must not hold a space";
  if (host.includes("://")) return "give the name alone, without http:// or https://";
  if (host.includes("/")) return "give the name alone, without a path";
  if (host.includes("*")) return "a wildcard is not a host name";
  if (host.includes(":")) return "give the name alone, without a port, and not an IPv6 address";
  if (host.endsWith(".")) return "leave out the dot at the end";
  if (host.length > 253) return "it is longer than 253 characters";
  const labels = host.split(".");
  // An address, in any of its spellings, ends in a number.
  if (/^([0-9]+|0x[0-9a-f]*)$/.test(labels.at(-1))) return "give a DNS name, not an IP address";
  if (!labels.every((label) => LABEL.test(label))) return "a DNS name holds letters, digits, hyphens and dots, and no label begins or ends with a hyphen";
  return null;
}

/** Small letters for A to Z only: no other letter may turn into one that a host name takes. */
const lower = (text) => text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

export function readSettings(env) {
  const host = lower(env.SITE_HOST ?? "");
  if (host === "") return { ok: false, setting: "SITE_HOST", problem: "it is not set. Set it to the DNS name people will use, such as survey.example.com" };
  const hostProblem = hostNameProblem(host);
  if (hostProblem) return { ok: false, setting: "SITE_HOST", problem: hostProblem };

  if (host === BEFORE_UNKNOWN) return { ok: false, setting: "SITE_HOST", problem: `the word ${BEFORE_UNKNOWN} is kept for SITE_HOST_BEFORE. Give the DNS name people will use` };

  const before = lower(env.SITE_HOST_BEFORE ?? "");
  if (before !== "" && before !== BEFORE_UNKNOWN && hostNameProblem(before)) {
    return { ok: false, setting: "SITE_HOST_BEFORE", problem: `it must be empty, the earlier host name, or the word ${BEFORE_UNKNOWN}` };
  }

  const key = env.DEPLOYMENT_KEY ?? "";
  if (key !== "" && !isDeploymentKey(key)) return { ok: false, setting: "DEPLOYMENT_KEY", problem: "it is not a deployment key" };

  return { ok: true, settings: { host, before, deploymentKey: key === "" ? null : key } };
}
