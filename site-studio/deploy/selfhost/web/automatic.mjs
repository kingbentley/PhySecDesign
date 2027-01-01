// Certificates that the web server gets from an authority by itself (story 2.21, D-2, 5 to 8): which names a
// public authority can certify, the operator's root of a private one, the settings Caddy is given and whether the
// volume can be written. What is done and said is in automatic-state.mjs; obtaining, renewing and keeping are
// Caddy's own work.
import { X509Certificate } from "node:crypto";
import { lstatSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { closedFolder, readOne } from "./certificate.mjs";
import { AUTHORITY_FILE } from "./lines.mjs";

/** The one authority asked where the operator names none. */
export const LETS_ENCRYPT = "https://acme-v02.api.letsencrypt.org/directory";

/** Endings that no public authority certifies (D-2, 7). A name of one label is another. */
const PRIVATE_ENDINGS = [".local", ".internal", ".lan", ".home", ".corp", ".home.arpa", ".localhost", ".test", ".example", ".invalid"];

/** Whether no public authority can certify `host`, which is a DNS name in small letters. */
export const privateName = (host) => !host.includes(".") || PRIVATE_ENDINGS.some((ending) => host.endsWith(ending) || host === ending.slice(1));

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

/**
 * The root of a private authority in `folder`: `{ ok: true, file }`, with `file` null when there is none, or
 * `{ ok: false, fault }`. A closed folder is a fault of its own, as the root may or may not be there; it is never
 * taken for none, which would ask Let's Encrypt.
 */
export function readAuthorityRoot(folder, look = lstatSync) {
  const file = path.join(folder, AUTHORITY_FILE);
  try {
    look(file);
  } catch (error) {
    // Any other error is readOne's to name.
    if (closedFolder(error)) return { ok: false, fault: "closed_folder" };
  }
  const read = readOne(file);
  if (read.fault === "missing") return { ok: true, file: null };
  if (read.fault) return { ok: false, fault: read.fault, code: read.code };
  const text = read.bytes.toString("latin1");
  // A key here is an authority's own, which this server must never have.
  if (/PRIVATE KEY-----/.test(text)) return { ok: false, fault: "holds_key" };
  const blocks = text.match(CERTIFICATE_BLOCK);
  if (!blocks) return { ok: false, fault: "no_certificate" };
  let chain;
  try {
    chain = blocks.map((block) => new X509Certificate(block));
  } catch {
    return { ok: false, fault: "bad_certificate" };
  }
  if (!chain.every((certificate) => certificate.ca)) return { ok: false, fault: "not_an_authority" };
  return { ok: true, file };
}

/**
 * What the site imports: the one authority, named on the site itself. Named only globally, Caddy makes a
 * certificate of its own for a name such as survey.internal (D-2, 1).
 */
export function issuerText({ directory, email }, rootFile) {
  // `test_dir` is where Caddy rehearses a retry. Left unsaid, that is Let's Encrypt's staging directory for the
  // default, and a rehearsal that passes before a real try that fails ends the asking until a restart (D-2, 16).
  const lines = [`dir ${directory}`, `test_dir ${directory}`];
  if (email) lines.push(`email ${email}`);
  if (rootFile) lines.push(`trusted_roots ${rootFile}`);
  return `tls {\n\tissuer acme {\n${lines.map((line) => `\t\t${line}\n`).join("")}\t}\n}\n`;
}

/** What is written to try the volume. A certificate's files are a few thousand bytes; a volume nearly full takes
 *  one byte and loses each certificate that is then obtained. */
export const PROBE_BYTES = 1024 * 1024;

/**
 * Whether the volume that keeps certificates and keys can be written: null, or `{ code, where }`, with `where`
 * null for the volume itself and the folder's name otherwise. `folders()` answers those Caddy writes in besides
 * the top one (kept.mjs): a folder of another user, as a restore of a part leaves it, lets certificates be got
 * and not kept. 1 MiB tries the room, at the top; in a folder one byte tries the right.
 */
export function keptProblem(root, folders = () => [], write = writeFileSync) {
  const attempt = (folder, bytes) => {
    const probe = path.join(folder, ".probe");
    let code = null;
    try {
      write(probe, Buffer.alloc(bytes), { mode: 0o600 });
    } catch (error) {
      code = error.code ?? "unknown error";
    }
    try {
      // Also after a failure, which may leave a part of it.
      rmSync(probe, { force: true });
    } catch {
      // A folder that takes no change: the write has said so.
    }
    return code;
  };
  const top = attempt(root, PROBE_BYTES);
  if (top) return { code: top, where: null };
  for (const { folder, name } of folders()) {
    const full = path.join(root, folder);
    try {
      statSync(full);
    } catch (error) {
      // Not there yet: Caddy makes it in a folder that was tried before.
      if (error.code === "ENOENT") continue;
      return { code: error.code ?? "unknown error", where: name };
    }
    const code = attempt(full, 1);
    if (code) return { code, where: name };
  }
  return null;
}
