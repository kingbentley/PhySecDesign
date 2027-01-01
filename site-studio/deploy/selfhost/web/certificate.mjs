// The operator's certificate and key (story 2.21, D-2): read from the folder certificates/, and checked before
// the web server is given them. No answer and no line here holds any of a file's content.
import { createHash, createPrivateKey, X509Certificate } from "node:crypto";
import { lstatSync, readFileSync, statSync } from "node:fs";
import { lstat, readFile, stat } from "node:fs/promises";
import path from "node:path";

export const CERTIFICATE_FILE = "certificate.pem";
export const KEY_FILE = "private-key.pem";

/** No certificate chain or key is near this size; a larger file is neither. */
const FILE_MAX = 1024 * 1024;
const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
/** The first block that a TLS server takes for its key: "PRIVATE KEY", "RSA PRIVATE KEY", "EC PRIVATE KEY". */
const KEY_BLOCK = /-----BEGIN ((?:[A-Z0-9]+ )*PRIVATE KEY)-----[\s\S]*?-----END \1-----/;
const CURVES = new Set(["prime256v1", "secp384r1", "secp521r1"]);

const notAFile = (found) => (!found.isFile() ? { fault: "not_a_file" } : found.size > FILE_MAX ? { fault: "too_large" } : null);

/** What an error of reading says, where `isLink()` answers whether something by that name is a link. */
function faultOf(error, isLink) {
  if (error.code === "EACCES" || error.code === "EPERM") return { fault: "not_readable" };
  // A link that leads out of the folder leads nowhere inside the container.
  if (error.code === "ENOENT") return { fault: isLink ? "link_outside" : "missing" };
  return { fault: "unreadable", code: error.code ?? "unknown error" };
}

/** `{ bytes }`, or `{ fault, code }` when the file cannot be had. */
export function readOne(file) {
  try {
    return notAFile(statSync(file)) ?? { bytes: readFileSync(file) };
  } catch (error) {
    let isLink = false;
    try {
      isLink = lstatSync(file).isSymbolicLink();
    } catch {
      // There is nothing by that name.
    }
    return faultOf(error, isLink);
  }
}

/** Whether an error of looking a name up says that a folder on the way is closed to this user. */
export const closedFolder = (error) => error.code === "EACCES" || error.code === "EPERM";

const DISK = { stat, readFile, lstat };

/**
 * `readOne` off the process's own thread, for the operator's folder, which may hang (a dead network mount). It
 * tells a closed folder apart: whether the file is there is then not known, so no line may give a command for it.
 */
async function readOneApart(file, disk) {
  try {
    return notAFile(await disk.stat(file)) ?? { bytes: await disk.readFile(file) };
  } catch (error) {
    let found = null;
    try {
      found = await disk.lstat(file);
    } catch (refusal) {
      if (closedFolder(refusal)) return { fault: "closed_folder" };
    }
    return faultOf(error, Boolean(found?.isSymbolicLink()));
  }
}

/** Both files as they are now, and a digest that changes whenever either of them, or its fault, does. */
export async function readPair(folder, disk = DISK) {
  const certificate = await readOneApart(path.join(folder, CERTIFICATE_FILE), disk);
  const key = await readOneApart(path.join(folder, KEY_FILE), disk);
  const digest = createHash("sha256");
  for (const part of [certificate, key]) {
    digest.update(part.fault ? `fault:${part.fault}:${part.code ?? ""};` : `bytes:${part.bytes.length};`);
    if (part.bytes) digest.update(part.bytes);
  }
  return { certificate, key, digest: digest.digest("hex") };
}

const no = (file, fault, code) => ({ ok: false, file, fault, ...(code ? { code } : {}) });

/**
 * Whether the pair can serve `host`: `{ ok: true, leaf }` or `{ ok: false, file, fault }`. Time is no fault
 * here (D-2, 3): `leaf.notBefore` and `leaf.notAfter` say what it holds for.
 */
export function checkPair({ certificate, key }, host) {
  if (certificate.fault) return no(CERTIFICATE_FILE, certificate.fault, certificate.code);
  if (key.fault) return no(KEY_FILE, key.fault, key.code);

  const blocks = certificate.bytes.toString("latin1").match(CERTIFICATE_BLOCK);
  if (!blocks) return no(CERTIFICATE_FILE, "no_certificate");
  let chain;
  try {
    chain = blocks.map((block) => new X509Certificate(block));
  } catch {
    return no(CERTIFICATE_FILE, "bad_certificate");
  }

  const text = key.bytes.toString("latin1");
  const block = KEY_BLOCK.exec(text)?.[0];
  if (/-----BEGIN ENCRYPTED PRIVATE KEY-----|^Proc-Type: 4,ENCRYPTED/m.test(text)) return no(KEY_FILE, "encrypted");
  if (!block) return no(KEY_FILE, "no_key");
  let privateKey;
  try {
    privateKey = createPrivateKey(block);
  } catch {
    return no(KEY_FILE, "bad_key");
  }
  const type = privateKey.asymmetricKeyType;
  const curve = privateKey.asymmetricKeyDetails?.namedCurve;
  if (type !== "rsa" && !(type === "ec" && CURVES.has(curve))) return no(KEY_FILE, "unsupported_key");

  // The web server takes the first certificate of the file for its own.
  const [leaf] = chain;
  if (!leaf.checkPrivateKey(privateKey)) {
    return chain.some((other) => other.checkPrivateKey(privateKey)) ? no(CERTIFICATE_FILE, "wrong_order") : no(KEY_FILE, "another_key");
  }
  // By the subject alternative names alone, as browsers do; a wildcard stands for one whole label.
  if (leaf.checkHost(host, { subject: "never", partialWildcards: false }) === undefined) return no(CERTIFICATE_FILE, "another_name");

  return {
    ok: true,
    leaf: { serial: leaf.serialNumber, fingerprint: leaf.fingerprint256, notBefore: leaf.validFromDate.getTime(), notAfter: leaf.validToDate.getTime() },
  };
}
