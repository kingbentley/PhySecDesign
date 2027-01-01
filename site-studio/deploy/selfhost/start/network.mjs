// The private mail server's block in deploy/selfhost/config.capnp (story 1.18, spec 5; D-16), as text: turned on
// as its comment says an administrator does, and filled in. Plain functions from text to text. The image's start
// uses them for PRIVATE_MAIL_SERVER (story 2.21, D-8; start/mail.mjs), and selfhost-email.mjs and
// host-config.test.ts for the way by hand, so that what is documented is what runs and what is checked.
//
// The block is two parts, each between a start and an end marker. Every line between them is configuration with
// "# " in front; what explains it stands outside them. Each function throws when what it looks for is missing
// or there twice, and keeps line endings as they are (LF or CR LF).

const marker = (end, part) => `# ${end} private mail server, part ${part} of 2`;

/** The block's lines once they are active. A comment never matches: each begins with the word itself. */
const ADDRESS = /^([ \t]*allow = \["public", ")([^"]*)("\],)/gm;
const CERTIFICATE = /^([ \t]*trustedCertificates = \[embed ")([^"]*)("\],)/gm;
const CERTIFICATE_LINE = /^[ \t]*trustedCertificates = \[embed "[^"]*"\],\r?\n/gm;
const USUAL_AUTHORITIES = /^[ \t]*trustBrowserCas = true,/gm;
const OUTBOUND = /^[ \t]*globalOutbound = "[^"]+",/gm;

/** `text` with the one place `pattern` finds replaced by what `by` answers. */
export function replacedOnce(text, pattern, what, by) {
  const found = text.match(pattern)?.length ?? 0;
  if (found !== 1) throw new Error(`config.capnp holds ${what} ${found} times, not once.`);
  return text.replace(pattern, by);
}

const same = (line) => line;

function checked(text) {
  replacedOnce(text, ADDRESS, "the line of allowed addresses", same);
  replacedOnce(text, CERTIFICATE, "the line of the certificate file", same);
  replacedOnce(text, USUAL_AUTHORITIES, "the line that trusts the usual authorities", same);
  replacedOnce(text, OUTBOUND, "the globalOutbound line", same);
  return text;
}

/** The configuration with both parts of the block active: "# " removed from each line between the markers. */
export function withBlock(text) {
  const lines = text.split(/(?<=\n)/);
  const place = (wanted) => {
    const at = lines.flatMap((line, index) => (line.trim() === wanted ? [index] : []));
    if (at.length !== 1) throw new Error(`config.capnp holds the marker "${wanted}" ${at.length} times, not once.`);
    return at[0];
  };
  for (const part of [1, 2]) {
    const start = place(marker(">>>", part));
    const end = place(marker("<<<", part));
    if (end <= start + 1) throw new Error(`Part ${part} of the private mail server's block in config.capnp has no lines between its markers.`);
    for (let at = start + 1; at < end; at += 1) {
      if (!/^[ \t]*# +\S/.test(lines[at])) throw new Error(`Part ${part} of the private mail server's block in config.capnp has a line without "# ".`);
      lines[at] = lines[at].replace(/^([ \t]*)# /, "$1");
    }
  }
  return checked(lines.join(""));
}

/** An active block with `address` (one block of addresses, such as 10.1.2.3/32) in place of the example. */
export const withAddress = (text, address) => replacedOnce(text, ADDRESS, "the line of allowed addresses", (_, before, _address, after) => before + address + after);

/** An active block with the certificate file `file`, its path from the configuration's folder. */
export const withCertificate = (text, file) => replacedOnce(text, CERTIFICATE, "the line of the certificate file", (_, before, _file, after) => before + file + after);

/** An active block without the line of the certificate file. */
export const withoutCertificate = (text) => replacedOnce(text, CERTIFICATE_LINE, "the line of the certificate file", () => "");

/** An active block that trusts each of `files`, one entry each: the runtime reads one certificate from an entry. */
export const withCertificates = (text, files) => withCertificate(text, files.join('", embed "'));
