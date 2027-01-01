// The operator's private mail server (story 2.21, D-8, 1): PRIVATE_MAIL_SERVER names one address, and
// authorities/mail-authority.pem, where it is there, the certificates of the authority of its certificate. The
// image's configuration is never edited, so a new image cannot lose the setting: each start writes a copy with
// config.capnp's block turned on into a folder in memory, from the address as parsed here and the certificates as
// read here. No text of the operator's goes into that copy.
import { X509Certificate } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { isIPv4, isIPv6 } from "node:net";
import path from "node:path";
import { replacedOnce, withAddress, withBlock, withCertificates, withoutCertificate } from "./network.mjs";

/** The file of the mail server's authority, in the folder authorities/. */
export const MAIL_AUTHORITY = "mail-authority.pem";

const ONE_ADDRESS = "give one IP address, such as 10.1.2.3 or fd00::25";
const no = (problem) => ({ ok: false, problem });

/**
 * `{ ok: true, address }` with the address written anew and the prefix that allows it alone (/32 or /128), or
 * `{ ok: false, problem }`. No problem quotes the value. Refused besides what is no address: addresses that are
 * not another machine's (this container's own, every machine's, a link's).
 */
export function mailAddress(value) {
  if (/[\s,;]/.test(value)) return no(`it holds a space or a comma. It takes one address alone: ${ONE_ADDRESS}`);
  if (value.includes("/")) return no(`it takes one address, not a range: leave out the / and what follows it`);
  if (value.includes("[") || value.includes("]")) return no("write the address without brackets");
  if (value.includes("%")) return no("an address with a % is tied to one network card, which the container does not have");
  if (isIPv4(value)) {
    const [first, second] = value.split(".").map(Number);
    if (first === 0) return no("this is not the address of a machine");
    if (first === 127) return no("this is the application's own container, not your server. Give the address of the mail server on your network");
    if (first === 169 && second === 254) return no("this is a link-local address, which is not allowed");
    if (first >= 224) return no("this is not the address of one machine");
    return { ok: true, address: `${value}/32` };
  }
  if (isIPv6(value)) {
    const written = new URL(`http://[${value}]/`).hostname.slice(1, -1);
    // The first 16 bits; an address that begins with :: has none set.
    const first = written.startsWith("::") ? 0 : Number.parseInt(written.split(":")[0], 16);
    if (/^::ffff:/.test(written)) return no("this is an IPv4 address written as IPv6. Give the IPv4 address itself");
    if (first === 0) return no("this is not the address of another machine");
    if (first >= 0xff00) return no("this is not the address of one machine");
    if (first >= 0xfe80 && first <= 0xfebf) return no("this is a link-local address, which is not allowed");
    return { ok: true, address: `${written}/128` };
  }
  return no(`it is not an IP address. Give the number that your mail server's name leads to, not the name: ${ONE_ADDRESS}`);
}

const PEM = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
const LIMIT = 1024 * 1024;

/**
 * The certificates of the file `file`, each written anew, as `{ ok: true, certificates }`: none when there is no
 * such file. `{ ok: false, fault, code }` for a file that is there and cannot be used.
 */
export function readMailAuthority(file) {
  const fault = (kind, code) => ({ ok: false, fault: kind, code });
  let text;
  try {
    try {
      lstatSync(file);
    } catch (error) {
      if (error.code === "ENOENT") return { ok: true, certificates: [] };
      // The folder itself is closed to this user, so whether the file is there is not known.
      if (error.code === "EACCES" || error.code === "EPERM") return fault("closed_folder");
      throw error;
    }
    let found;
    try {
      found = statSync(file);
    } catch (error) {
      // A link to a file that the container does not see is not "no file".
      if (error.code === "ENOENT") return fault("link_outside");
      throw error;
    }
    // Before it is read: a pipe would be waited on for ever.
    if (!found.isFile()) return fault("not_a_file");
    if (found.size > LIMIT) return fault("too_large");
    text = readFileSync(file, "utf8");
  } catch (error) {
    return error.code === "EACCES" || error.code === "EPERM" ? fault("not_readable") : fault("unreadable", error.code ?? "unknown error");
  }
  if (text.includes("PRIVATE KEY-----")) return fault("holds_key");
  const blocks = text.match(PEM) ?? [];
  if (blocks.length === 0) return fault("no_certificate");
  try {
    return { ok: true, certificates: blocks.map((block) => new X509Certificate(block).toString()) };
  } catch {
    return fault("bad_certificate");
  }
}

const BUNDLE = /embed "\.\.\/\.\.\/dist\/worker\/index\.js"/g;

/** The name of the `index`th certificate's file, as config.capnp's block names the first. */
const certificateFile = (index) => (index === 0 ? MAIL_AUTHORITY : MAIL_AUTHORITY.replace(".pem", `-${index + 1}.pem`));

/**
 * config.capnp for a private mail server at `address` (as `mailAddress` answers it) with `count` certificates of
 * its own authority: the block as delivered, turned on and filled in, and the bundle named from the import path,
 * as the copy is not where the bundle is.
 */
export function mailConfiguration(text, address, count) {
  const on = withAddress(withBlock(text), address);
  const files = Array.from({ length: count }, (_, index) => certificateFile(index));
  const filled = count === 0 ? withoutCertificate(on) : withCertificates(on, files);
  return replacedOnce(filled, BUNDLE, "the line of the Worker bundle", () => 'embed "/dist/worker/index.js"');
}

/**
 * Writes the configuration for this start into `folder`, made anew, from the image's files beside `config`
 * (image.capnp). Answers `{ config, importPath }` for the runtime's command. `bundle` is the Worker bundle.
 */
export function writeMailConfiguration({ folder, config, bundle, address, certificates }) {
  const source = path.dirname(config);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { mode: 0o700 });
  const write = (name, text) => writeFileSync(path.join(folder, name), text, { flag: "wx" });
  certificates.forEach((certificate, index) => write(certificateFile(index), certificate));
  write("config.capnp", mailConfiguration(readFileSync(path.join(source, "config.capnp"), "utf8"), address, certificates.length));
  write(path.basename(config), readFileSync(config, "utf8"));
  return { config: path.join(folder, path.basename(config)), importPath: path.resolve(bundle, "../../..") };
}
