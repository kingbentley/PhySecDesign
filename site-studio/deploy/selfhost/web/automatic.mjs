// Certificates that the web server gets from an authority by itself (story 2.21, D-2, 5 to 8): which names a
// public authority can certify, the operator's root of a private one, the settings Caddy is given, and what is
// said while it serves. Obtaining, renewing and keeping are Caddy's own work.
import { X509Certificate } from "node:crypto";
import { unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readOne } from "./certificate.mjs";
import { AUTHORITY_FILE, LINES } from "./lines.mjs";

/** The one authority asked where the operator names none. */
export const LETS_ENCRYPT = "https://acme-v02.api.letsencrypt.org/directory";

/** Endings that no public authority certifies (D-2, 7). A name of one label is another. */
const PRIVATE_ENDINGS = [".local", ".internal", ".lan", ".home.arpa", ".localhost", ".test", ".example", ".invalid"];

/** Whether no public authority can certify `host`, which is a DNS name in small letters. */
export const privateName = (host) => !host.includes(".") || PRIVATE_ENDINGS.some((ending) => host.endsWith(ending));

const CERTIFICATE_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;

/**
 * The root of a private authority in `folder`: `{ ok: true, file }`, with `file` null when there is none, or
 * `{ ok: false, fault }`.
 */
export function readAuthorityRoot(folder) {
  const file = path.join(folder, AUTHORITY_FILE);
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
  const lines = [`dir ${directory}`];
  if (email) lines.push(`email ${email}`);
  if (rootFile) lines.push(`trusted_roots ${rootFile}`);
  return `tls {\n\tissuer acme {\n${lines.map((line) => `\t\t${line}\n`).join("")}\t}\n}\n`;
}

/** Whether the volume that keeps certificates and keys can be written: null, or the error's code. */
export function keptProblem(folder) {
  const probe = path.join(folder, ".probe");
  try {
    writeFileSync(probe, "x", { mode: 0o600 });
    unlinkSync(probe);
    return null;
  } catch (error) {
    return error.code ?? "unknown error";
  }
}

const HOUR = 60 * 60 * 1000;
/** How long after the start a line says that there is no certificate yet. */
export const NONE_SAID_AFTER = 30_000;

// What a look finds at the web server's own port, and what is said. The clock and the output come in as
// arguments.
//
// | The certificate shown | What is said |
// | --- | --- |
// | None, for less than 30 seconds since the start | Nothing |
// | None, later | That there is none and what to check; again each hour |
// | One not seen before | Its serial and end |
// | The one seen, with more than a quarter of its lifetime left | Nothing |
// | The one seen, with a quarter or less left, or ended | That it has not been renewed; again each day |
// | None, after one was seen | Nothing: a greeting that failed once says nothing about the certificate |
export function watchAutomatic({ host, authority, say, now }) {
  const began = now();
  let seen = null;
  let noneSaid = null;
  let lateSaid = null;
  return {
    look(certificate) {
      if (!certificate) {
        if (seen || now() - began < NONE_SAID_AFTER) return;
        if (noneSaid !== null && now() - noneSaid < HOUR) return;
        noneSaid = now();
        say(LINES.noCertificate(host, authority));
        return;
      }
      if (certificate.fingerprint !== seen) {
        seen = certificate.fingerprint;
        lateSaid = null;
        say(LINES.obtained(host, certificate));
      }
      // Renewal begins with a third left, so a quarter left means that it has been failing for a while.
      if (certificate.notAfter - now() > (certificate.notAfter - certificate.notBefore) / 4) return;
      if (lateSaid !== null && now() - lateSaid < 24 * HOUR) return;
      lateSaid = now();
      say(LINES.notRenewed(host, authority, certificate.notAfter, now() >= certificate.notAfter));
    },
  };
}
