// The host name and the public port, which both containers read (story 2.21, D-4). No side effects, and no
// import: the web server's image takes this file without the rest of the start.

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
export const lower = (text) => text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

/** The public HTTPS port from `HTTPS_PORT`: 443 when it is empty, null when it is not a port number. */
export function publicPort(value) {
  const text = value ?? "";
  if (text === "") return 443;
  return /^[0-9]{1,5}$/.test(text) && Number(text) >= 1 && Number(text) <= 65535 ? Number(text) : null;
}

/** The host name, and its port where that is not 443, as an https address and the Host header name it. */
export const publicAuthority = (host, port) => (port === 443 ? host : `${host}:${port}`);

export const PORT_PROBLEM = "it is not a port number from 1 to 65535";

/** `{ ok: true, host }` in small letters, or `{ ok: false, problem }`. */
export function siteHost(value) {
  const host = lower(value ?? "");
  if (host === "") return { ok: false, problem: "it is not set. Set it to the DNS name people will use, such as survey.example.com" };
  const problem = hostNameProblem(host);
  return problem ? { ok: false, problem } : { ok: true, host };
}
