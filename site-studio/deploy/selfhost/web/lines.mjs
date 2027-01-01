// What the web server's start prints (story 2.21). Short, plain lines that name the file or the setting and say
// what to do. None holds any of a file's content.
import { CERTIFICATE_FILE, KEY_FILE } from "./certificate.mjs";

/** The user both containers run as (the Dockerfile). */
export const USER = 65532;

const named = (file) => `certificates/${file}`;
const time = (milliseconds) => new Date(milliseconds).toISOString();

/** How to let the web server read a file, without giving the key to everybody. */
const allow = (file) =>
  file === KEY_FILE
    ? `Give the file to that user, readable by it alone: sudo chown ${USER} ${named(file)} && sudo chmod 400 ${named(file)}. The folder must be open to it too: chmod 755 certificates`
    : `Let it read the file and open the folder: chmod 644 ${named(file)} && chmod 755 certificates`;

const FAULTS = {
  missing: () => "is missing. Put the file there",
  link_outside: () => "is a link to a file outside the folder certificates/, which the web server cannot follow. Copy the file itself there",
  not_a_file: () => "is not a file",
  too_large: () => "is larger than 1 MiB, so it is not what it should be",
  not_readable: (file) => `cannot be read by user ${USER}, which the web server runs as. ${allow(file)}`,
  unreadable: (file, code) => `cannot be read (${code})`,
  no_certificate: () => "holds no certificate in PEM form (-----BEGIN CERTIFICATE-----)",
  bad_certificate: () => "holds a certificate that cannot be read",
  wrong_order: () => `has the server's certificate after another one. Put the server's own first, then its chain`,
  encrypted: () => `is protected by a passphrase, which the web server cannot enter. Write it without one: openssl pkey -in ${named(KEY_FILE)} -out key-without-passphrase.pem, then put that file there`,
  no_key: () => "holds no private key in PEM form",
  bad_key: () => "holds a private key that cannot be read",
  unsupported_key: () => "holds a kind of key that the web server cannot use. Use RSA or ECDSA (P-256, P-384, P-521)",
  another_key: () => `is not the key of the certificate in ${named(CERTIFICATE_FILE)}`,
  another_name: (file, code, host) => `is not for ${host}: its subject alternative names do not hold that name`,
  not_taken: () => "was not taken by the web server's program",
};

/** `certificates/<file> <what is wrong>.` */
export const fault = ({ file, fault: kind, code }, host) => `${named(file)} ${FAULTS[kind](file, code, host)}.`;

/** The private authority's root, in the folder authorities/. */
export const AUTHORITY_FILE = "acme-authority.pem";

const ROOT_FAULTS = {
  link_outside: () => "is a link to a file outside the folder authorities/, which the web server cannot follow. Copy the file itself there",
  not_a_file: () => "is not a file",
  too_large: () => "is larger than 1 MiB, so it is not what it should be",
  not_readable: () => `cannot be read by user ${USER}, which the web server runs as. Let it read the file and open the folder: chmod 644 authorities/${AUTHORITY_FILE} && chmod 755 authorities`,
  unreadable: (code) => `cannot be read (${code})`,
  holds_key: () => "holds a private key. Put the authority's root certificate there, without any key",
  no_certificate: () => "holds no certificate in PEM form (-----BEGIN CERTIFICATE-----)",
  bad_certificate: () => "holds a certificate that cannot be read",
  not_an_authority: () => "holds a certificate that is not an authority's. Put the root certificate of the authority that ACME_DIRECTORY names",
};

const NOT_STARTED = "The web server did not start, and serves nothing.";
const CHECK = "Check that the name's DNS entry points to this server, that ports 80 and 443 reach it from the certificate authority, and that this server can reach the authority";

export const LINES = Object.freeze({
  rootRefused: ({ fault: kind, code }) => `${NOT_STARTED} authorities/${AUTHORITY_FILE} ${ROOT_FAULTS[kind](code)}.`,
  rootWithoutDirectory: `${NOT_STARTED} authorities/${AUTHORITY_FILE} is there and ACME_DIRECTORY is not set, so the web server would ask Let's Encrypt. Set ACME_DIRECTORY to your authority's address, or remove the file.`,
  keptUnwritable: (code) => `${NOT_STARTED} The volume certificates-kept cannot be written (${code}). Check that it is mounted, that user ${USER} can write it, and that the disk is not full.`,
  automatic: (host, authority) => `The certificate for ${host} comes from ${authority} and from nowhere else, and is renewed by itself.`,
  noCertificate: (host, authority) => `No certificate for ${host} yet, so browsers cannot open the site over HTTPS. ${CHECK} (${authority}). The lines above hold its answer. The web server tries again by itself.`,
  obtained: (host, leaf) => `A certificate for ${host} is in use: serial ${leaf.serial}, valid until ${time(leaf.notAfter)}.`,
  notRenewed: (host, authority, until, ended) => `The certificate for ${host} has not been renewed and ${ended ? "expired" : "expires"} at ${time(until)}. ${CHECK} (${authority}). The web server tries again by itself.`,
  setting: (setting, problem) => `The web server did not start. ${setting}: ${problem}.`,
  refused: (result, host) => `The web server did not start, and serves nothing. ${fault(result, host)}`,
  kept: (result, host) => `The certificate in use stays: the new files were not taken. ${fault(result, host)}`,
  keptNotYet: (from) => `The certificate in use stays: the new one in ${named(CERTIFICATE_FILE)} is not valid before ${time(from)}.`,
  keptExpired: (until) => `The certificate in use stays: the new one in ${named(CERTIFICATE_FILE)} expired at ${time(until)}.`,
  inUse: (leaf) => `The new certificate is in use: serial ${leaf.serial}, valid until ${time(leaf.notAfter)}.`,
  notConfirmed: (leaf) => `The new certificate (serial ${leaf.serial}) was given to the web server, which has not shown it yet. Restart the web server if browsers still see the earlier one.`,
  expired: (until) => `The certificate in ${named(CERTIFICATE_FILE)} expired at ${time(until)}: browsers refuse it. Replace both files.`,
  expiresSoon: (until) => `The certificate in ${named(CERTIFICATE_FILE)} expires at ${time(until)}. Replace both files before then.`,
  notYetValid: (from) => `The certificate in ${named(CERTIFICATE_FILE)} is not valid before ${time(from)}: browsers refuse it until then. Check the file and this server's clock.`,
  authorityNotTaken: `${NOT_STARTED} Its program did not take the settings of the authority. Check ACME_DIRECTORY, ACME_EMAIL and authorities/${AUTHORITY_FILE}.`,
  shownFailed: (code) => `Looking at the certificate in use failed (${code}). It is looked at again.`,
  ended: "The web server's program ended by itself. The container ends too.",
  unexpected: (code) => `The web server stops: an unexpected error (${code}).`,
  lookFailed: (code) => `The certificate in use stays: looking at the certificate files failed (${code}). They are looked at again.`,
});
