// The certificate that the volume certificates-kept holds for one authority and one name (story 2.21, D-2, 23),
// judged before the web server's program is started: it never replaces one that it cannot read or load, and
// serves nothing meanwhile. Where Caddy's library (certmagic 0.25.6) keeps it:
//   certificates/<the authority>/<the name>/<the name>.crt, .key and .json
// The authority's account (acme/) and other names' folders are never touched.
import { createPrivateKey, X509Certificate } from "node:crypto";
import { mkdirSync, readdirSync, renameSync } from "node:fs";
import path from "node:path";
import { readOne } from "./certificate.mjs";

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
const ENDINGS = ["crt", "key", "json"];

/** certmagic's `StorageKeys.Safe`. */
const safe = (text) =>
  text.toLowerCase().trim().replace(/ /g, "_").replace(/\+/g, "_plus_").replace(/\*/g, "wildcard_").replace(/:/g, "-").replace(/\.\./g, "").replace(/[^\w@.-]/g, "");

/** The folder of the authority at `directory`: its host, with the port as written, and its path with hyphens. */
export function authorityFolder(directory) {
  const [, host, rest = ""] = /^https:\/\/([^/]*)(\/.*)?$/.exec(directory);
  let decoded = rest;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    // Not decodable: kept as written.
  }
  const ending = decoded.replace(/[/\\]/g, "-").replace(/^-+|-+$/g, "");
  return safe(ending ? `${host}-${ending}` : host);
}

/** The three files, by their paths inside the volume. */
export const keptNames = (directory, host) => ENDINGS.map((ending) => path.posix.join("certificates", authorityFolder(directory), safe(host), `${safe(host)}.${ending}`));

/**
 * Whether the library can decode `about`, the certificate's .json, as Go's encoding/json does with `SANS []string`
 * (certmagic's `CertificateResource`): null, or an object whose `sans`, in any letter case, is null or a list of
 * strings and nulls. It takes any other field as it is.
 */
const decodes = (about) => about === null || (typeof about === "object" && !Array.isArray(about) && Object.entries(about).every(([field, sans]) => !/^sans$/iu.test(field) || sans === null || (Array.isArray(sans) && sans.every((name) => name === null || typeof name === "string"))));

/** Whether the three belong together and serve `host`: `{ notBefore, notAfter }` or null. */
function loaded([certificate, key, meta], host) {
  try {
    const chain = certificate.toString("latin1").match(CERTIFICATE_BLOCK).map((block) => new X509Certificate(block));
    const [leaf] = chain;
    if (!leaf.checkPrivateKey(createPrivateKey(key))) return null;
    if (leaf.checkHost(host, { subject: "never", partialWildcards: false }) === undefined) return null;
    if (!decodes(JSON.parse(meta.toString("utf8")))) return null;
    return { notBefore: leaf.validFromDate.getTime(), notAfter: leaf.validToDate.getTime() };
  } catch {
    return null;
  }
}

/**
 * `{ state: "none" }`, `{ state: "good" | "out_of_time", notAfter }`, `{ state: "damaged" }` (does not parse,
 * does not belong together, or a part is missing), or `{ state: "unreadable", file, fault, code }`.
 */
export function readKept(folder, directory, host, now) {
  const names = keptNames(directory, host);
  const files = names.map((name) => readOne(path.join(folder, name)));
  const closed = files.findIndex((file) => file.fault && file.fault !== "missing");
  if (closed !== -1) return { state: "unreadable", file: names[closed], fault: files[closed].fault, code: files[closed].code };
  if (files.every((file) => file.fault)) return { state: "none" };
  if (files.some((file) => file.fault)) return { state: "damaged" };
  const pair = loaded(files.map((file) => file.bytes), host);
  if (!pair) return { state: "damaged" };
  return { state: now >= pair.notBefore && now < pair.notAfter ? "good" : "out_of_time", notAfter: pair.notAfter };
}

/**
 * The folders of the volume that Caddy writes in for this authority and name, each after the one it is in:
 * `{ folder, name }`, where `name` is what a line may say. An account's folder is named after its e-mail address,
 * which no line says.
 */
export function writtenFolders(root, directory, host) {
  const authority = authorityFolder(directory);
  const certificates = `certificates/${authority}`;
  const account = `acme/${authority}`;
  const folders = ["locks", "certificates", certificates, `${certificates}/${safe(host)}`, "acme", account, `${account}/challenge_tokens`, `${account}/users`].map((folder) => ({ folder, name: `${folder}/` }));
  let users = [];
  try {
    // Folders alone, as the library reads them: a file left there, such as .DS_Store, is no account.
    users = readdirSync(path.join(root, account, "users"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    // None yet, or a folder that cannot be listed, which cannot be written either.
  }
  return [...folders, ...users.map((user) => ({ folder: `${account}/users/${user}`, name: `the account's folder in ${account}/users/` }))];
}

/** Moves what is there of the three into a folder of its own, where nothing deletes it. Answers that folder's name. */
export function setAside(folder, directory, host, now) {
  const aside = path.posix.join("set-aside", `${new Date(now).toISOString().replace(/[:.]/g, "-")}-${safe(host)}`);
  mkdirSync(path.join(folder, aside), { recursive: true, mode: 0o700 });
  for (const name of keptNames(directory, host)) {
    try {
      renameSync(path.join(folder, name), path.join(folder, aside, path.posix.basename(name)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  return aside;
}
