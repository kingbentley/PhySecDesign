import type { EmailMessage } from "./sender";

// A message written as mail text (story 1.18, build 1a; D-12): `From`, `To`, `Subject`, `Date`, `Message-ID`,
// `MIME-Version`, `Auto-Submitted`, and the plain text in base64. Nothing here reads the clock or a random
// source: the date and the random part of `Message-ID` are given, so the same input writes the same bytes.
//
// - `messages.ts` makes the addresses (`mailbox`) and this trusts them; the caller encodes the returned text as UTF-8.
// - A header line is folded at 76 characters, between words. A word that cannot fit, a value that is not
//   plain printable ASCII, or that holds "=?" or extra spaces, or a name with a quote or a backslash, is
//   written as encoded words (`=?UTF-8?B?...?=`, at most 75 characters each, never splitting a character).
// - An address is written as it is, also when it holds other than ASCII characters: the SMTP conversation
//   says `SMTPUTF8` for it where the server offers it.
// - The text is base64 in lines of 76 characters, so no line of it begins with a dot or is too long.
// - A header value holding a line break or a NUL is a fault, thrown, and nothing is returned.

/** What the writer is given instead of reading it. */
export interface MimeGiven {
  /** The time of the `Date` header, in milliseconds. */
  date: number;
  /** The random part of `Message-ID`: letters, digits, `_`, `-`. */
  random: string;
}

const LINE_MAX = 76;
const WORD_BYTES_MAX = 45; // 60 base64 characters, so a word of 72; 48 would make one of 76, over the limit of 75.
const ENCODER = new TextEncoder();
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HEADER_FAULT = /[\r\n\0]/;
const SAFE_RANDOM = /^[A-Za-z0-9_-]+$/;
/** Words of printable ASCII with one space between them (the length of a word is checked apart). */
const PLAIN = /^[\x21-\x7E]+(?: [\x21-\x7E]+)*$/;

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

/** `value` as encoded words, each holding whole characters. */
function encodedWords(value: string): string[] {
  const words: string[] = [];
  let held: number[] = [];
  const flush = () => {
    if (held.length > 0) words.push(`=?UTF-8?B?${toBase64(Uint8Array.from(held))}?=`);
    held = [];
  };
  for (const character of value.replace(/\p{Cs}/gu, "\uFFFD")) {
    const bytes = ENCODER.encode(character);
    if (held.length + bytes.length > WORD_BYTES_MAX) flush();
    held.push(...bytes);
  }
  flush();
  return words;
}

/** The words of a text value: itself split at its spaces when it is plain and fits, else encoded words. */
function wordsOf(value: string): { words: string[]; encoded: boolean } {
  const plain = PLAIN.test(value) && !value.includes("=?") && value.split(" ").every((word) => word.length <= LINE_MAX - 4);
  return plain ? { words: value.split(" "), encoded: false } : { words: encodedWords(value), encoded: true };
}

/** A header, its words folded so that no line is over `LINE_MAX`. A word alone on a line may be longer. */
function folded(name: string, words: string[]): string {
  const lines: string[] = [];
  let line = `${name}:`;
  for (const word of words) {
    // A word that does not fit goes to a new line, also straight after the name: it is never cut.
    if (line.length + 1 + word.length > LINE_MAX) {
      lines.push(line);
      line = ` ${word}`;
    } else {
      line += ` ${word}`;
    }
  }
  lines.push(line);
  return lines.join("\r\n");
}

/** A `From` or `To` display name: quoted when plain, else encoded words, which are not quoted. */
function nameWords(name: string): string[] {
  if (name === "") return [];
  const { words, encoded } = wordsOf(name);
  if (encoded || name.includes('"') || name.includes("\\")) return encodedWords(name);
  return [`"${words[0]}`, ...words.slice(1)].map((word, at, all) => (at === all.length - 1 ? `${word}"` : word));
}

function dateText(at: number): string {
  const time = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    `${DAYS[time.getUTCDay()]}, ${two(time.getUTCDate())} ${MONTHS[time.getUTCMonth()]} ${time.getUTCFullYear()} ` +
    `${two(time.getUTCHours())}:${two(time.getUTCMinutes())}:${two(time.getUTCSeconds())} +0000`
  );
}

/** The domain a `Message-ID` is made at: the sender's, with only characters a domain can hold. */
function domainOf(address: string): string {
  const domain = address.slice(address.lastIndexOf("@") + 1).replace(/[^\p{L}\p{M}\p{N}.\-_]/gu, "");
  return domain === "" ? "client.invalid" : domain;
}

/** `text` as base64 in lines of 76 characters, each ended by CRLF. */
function bodyOf(text: string): string {
  // Every CRLF, lone CR and lone LF becomes CRLF (RFC 2045, section 6.8).
  const encoded = toBase64(ENCODER.encode(text.replace(/\r\n|\r|\n/g, "\r\n")));
  const lines: string[] = [];
  for (let at = 0; at < encoded.length; at += LINE_MAX) lines.push(encoded.slice(at, at + LINE_MAX));
  return lines.map((line) => `${line}\r\n`).join("");
}

/** The message as mail text: header lines, an empty line, the base64 body, every line ended by CRLF. */
export function mimeMessage(message: EmailMessage, given: MimeGiven): string {
  for (const value of [message.fromName, message.fromAddress, message.to, message.subject]) {
    if (HEADER_FAULT.test(value)) throw new Error("A header value holds a line break or a NUL.");
  }
  if (!SAFE_RANDOM.test(given.random)) throw new Error("The random part of the message's identifier is not safe.");
  if (Number.isNaN(new Date(given.date).getTime())) throw new Error("The date is not a time.");
  const headers = [
    folded("From", [...nameWords(message.fromName), `<${message.fromAddress}>`]),
    folded("To", [message.to]),
    folded("Subject", message.subject === "" ? [] : wordsOf(message.subject).words),
    `Date: ${dateText(given.date)}`,
    `Message-ID: <${given.random}@${domainOf(message.fromAddress)}>`,
    "MIME-Version: 1.0",
    "Auto-Submitted: auto-generated",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
  ];
  return `${headers.join("\r\n")}\r\n\r\n${bodyOf(message.text)}`;
}
