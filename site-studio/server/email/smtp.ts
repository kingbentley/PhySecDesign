import { connect } from "cloudflare:sockets";
import type { SmtpEncryption, SmtpLimit, SmtpStep } from "../../shared/email";
import { mimeMessage, toBase64 } from "./mime";
import type { EmailMessage, Outside } from "./sender";

// One SMTP conversation: one message to one mail server, signed in, over the runtime's socket (story 1.18,
// build 1b; D-4, D-5, D-6, D-9, D-10, D-12). The only file that names the socket module
// (`tests/outgoing-requests.test.mjs`).
//
// - Both forms of encryption open the connection first and start encryption as a second step, so "not
//   reached" and "secure connection failed" can be told apart. The runtime checks the certificate against
//   the host connected to, and nothing here can skip that.
// - Before encryption only `EHLO client.invalid` and `STARTTLS` are ever written. What the server said
//   before it is forgotten, and a byte left over from then ends the attempt. A refused `STARTTLS` is
//   `no_secure`, as one not offered is, but a 4xx reply to it is tried again as any 4xx reply is (D-11).
// - The point of no return is the moment before the write that holds the message's closing dot. Until then
//   every failure means that nothing was sent. From then on only a whole reply counts: 250 is accepted, 400
//   to 599 refused, and everything else `unconfirmed`.
// - A connection lost once encryption was up, and before one whole reply was read over it, is
//   `connection_lost` with the step `secure`: no sign-in was sent, since `AUTH` is written only after the
//   reply to the `EHLO` sent over encryption. On Cloudflare, sends to a server whose certificate names another
//   host ended as a lost connection (build 4's run). It is not `secure_failed`: a server that hangs up for
//   another reason looks the same, so it is tried again, where a `secure_failed` is not.
// - `sendBySmtp` never throws for anything the server does; it throws, before it connects, on a command or
//   a header that would hold a line break or a NUL. The step that failed decides the answer: the runtime's
//   error text is not read, since it can name the address.
// - Nothing is logged here; the caller logs the outcome.

export interface SmtpDetails {
  host: string;
  port: number;
  encryption: SmtpEncryption;
  user: string;
  password: string;
}

/** `later` says that nothing was sent and that another try may pass (D-11). */
export type SmtpResult =
  | { outcome: "accepted"; status: number }
  /**
   * `words` are the server's raw words, one line each, or null for a reply that came before encryption. They
   * can echo the password or its base64: cleaned (D-9) before they are shown, and never logged.
   */
  | { outcome: "refused"; status: number; step: SmtpStep; words: string | null; later: boolean }
  | { outcome: "timed_out"; step: SmtpLimit; later: boolean }
  /** Lost while securing: no sign-in was sent. Any other lost connection has no `step`. */
  | { outcome: "connection_lost"; step: "secure"; later: true }
  | { outcome: "not_reached" | "connection_lost"; later: boolean }
  | { outcome: "unconfirmed"; later: false }
  /** STARTTLS not offered, or refused: only a 4xx reply to it is for later. */
  | { outcome: "no_secure"; later: boolean }
  | { outcome: "secure_failed" | "sign_in_not_offered" | "not_smtp"; later: false };

const CONNECT_LIMIT_MS = 10_000;
const SECURE_LIMIT_MS = 10_000;
/** One limit over writing a command and reading its whole reply. */
const REPLY_LIMIT_MS = 30_000;
const WHOLE_LIMIT_MS = 50_000;
const REPLY_BYTES_MAX = 8 * 1024;
/** The longest command line, with its line break (RFC 5321, section 4.5.3.1.4). */
const COMMAND_BYTES_MAX = 512;
/** The name given in `EHLO`: it says nothing about the installation (D-12). */
const HELLO = "EHLO client.invalid";

const ENCODER = new TextEncoder();
const FAULT = /[\r\n\0]/;
const NOT_ASCII = /[^\0-\x7F]/;

/** The runtime's own socket. */
export const openSocket: Outside["connect"] = (address, options) => connect(address, options);

/**
 * A host and port as the socket takes them: the runtime needs an IPv6 number in brackets. It cannot yet check
 * a certificate against such a number, so a send to one ends as `secure_failed`.
 */
export function socketAddress(host: string, port: number): SocketAddress {
  return { hostname: host.includes(":") && !host.startsWith("[") ? `[${host}]` : host, port };
}

/** Carries the answer out of the conversation from wherever it ends. */
class Ended {
  constructor(readonly result: SmtpResult) {}
}

interface Reply {
  status: number;
  /** The text of each line, without its number. */
  lines: string[];
}

/**
 * A reply at the start of `held`, with the bytes it takes; "more" while it is not whole, "bad" once it cannot be
 * one. A line may be its number alone, with no text, and is then the reply's last (RFC 5321, section 4.2).
 */
function replyIn(held: Uint8Array): { reply: Reply; length: number } | "more" | "bad" {
  const number = held.subarray(0, 3);
  const lines: string[] = [];
  for (let start = 0; ; ) {
    // Judged as soon as it is here, so a server that speaks something else is not waited for.
    const head = held.subarray(start, start + 4);
    const valid = head.every((byte, at) => {
      if (at === 3) return byte === 0x20 || byte === 0x2d || byte === 0x0d;
      return byte === number[at] && byte >= (at === 0 ? 0x32 : 0x30) && byte <= (at === 0 ? 0x35 : 0x39);
    });
    if (!valid) return "bad";
    const alone = head[3] === 0x0d;
    if (alone && held.length > start + 4 && held[start + 4] !== 0x0a) return "bad";
    const end = held.indexOf(0x0a, start);
    if ((end < 0 ? held.length : end + 1) > REPLY_BYTES_MAX) return "bad";
    if (end < 0) return "more";
    if (held[end - 1] !== 0x0d) return "bad";
    // A whole line is decoded at once, so no character is split.
    lines.push(alone ? "" : new TextDecoder().decode(held.subarray(start + 4, end - 1)));
    if (head[3] !== 0x2d) return { reply: { status: Number(String.fromCharCode(...number)), lines }, length: end + 1 };
    start = end + 1;
  }
}

/**
 * What an `EHLO` reply offers: each keyword with its words, in capitals, those of a repeated keyword joined.
 * The first line is the server's name.
 */
function offersIn(reply: Reply): Map<string, string[]> {
  const offers = new Map<string, string[]>();
  for (const line of reply.lines.slice(1)) {
    const [keyword = "", ...words] = line.trim().toUpperCase().split(/\s+/);
    offers.set(keyword, [...(offers.get(keyword) ?? []), ...words]);
  }
  return offers;
}

/** Leaves a promise that nobody may be waiting for any more without an unhandled rejection. */
function unwatched(promise: Promise<unknown>): void {
  promise.catch(() => {});
}

/** Sends `message` through the mail server of `details`, once. */
export async function sendBySmtp(details: SmtpDetails, message: EmailMessage, outside: Outside): Promise<SmtpResult> {
  const { user, password } = details;
  const { fromAddress, to } = message;
  if ([details.host, user, password, fromAddress, to].some((value) => FAULT.test(value))) {
    throw new Error("A mail server detail or an address holds a line break or a NUL.");
  }
  // The message's lines never begin with a dot (mime.ts), so none needs another.
  const mail = ENCODER.encode(`${mimeMessage(message, { date: outside.clock.now(), random: crypto.randomUUID() })}.\r\n`);

  let socket: Socket | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  /** What was read and not yet taken as a reply. */
  let held = new Uint8Array(0);
  let encrypted = false;
  /** Encryption is up and no whole reply was read over it yet. */
  let securing = false;
  /** The sign-in was sent and is not answered yet: a lost connection may then be the server's way to refuse it (D-11). */
  let signingIn = false;
  /** The point of no return was passed. */
  let handedOver = false;

  const lost = () => new Ended(securing ? { outcome: "connection_lost", step: "secure", later: true } : { outcome: "connection_lost", later: !signingIn });
  const timedOut = (step: SmtpLimit) => new Ended({ outcome: "timed_out", step, later: !signingIn });

  let stopWhole = () => {};
  const whole = new Promise<never>((_, reject) => {
    stopWhole = outside.clock.timer(WHOLE_LIMIT_MS, () => reject(timedOut("whole")));
  });
  unwatched(whole);

  /** Waits for `work`, at most `ms` and at most until the whole limit. */
  async function within<T>(ms: number, step: SmtpLimit, work: Promise<T>): Promise<T> {
    let stop = () => {};
    const limit = new Promise<never>((_, reject) => {
      stop = outside.clock.timer(ms, () => reject(timedOut(step)));
    });
    try {
      return await Promise.race([work, limit, whole]);
    } finally {
      stop();
    }
  }

  function useStreams(of: Socket): void {
    reader = (of.readable as ReadableStream<Uint8Array>).getReader();
    writer = (of.writable as WritableStream<Uint8Array>).getWriter();
    held = new Uint8Array(0);
  }

  async function readReply(): Promise<Reply> {
    for (;;) {
      const found = replyIn(held);
      if (found === "bad") throw new Ended({ outcome: "not_smtp", later: false });
      if (found !== "more") {
        held = held.slice(found.length);
        securing = false;
        return found.reply;
      }
      const { done, value } = await reader!.read().catch(() => {
        throw lost();
      });
      if (done) throw lost();
      const joined = new Uint8Array(held.length + value.length);
      joined.set(held);
      joined.set(value, held.length);
      held = joined;
    }
  }

  /** Writes `bytes`, if any, and reads the reply, in one limit. Nothing may be left over from the reply before. */
  async function ask(bytes: Uint8Array | null): Promise<Reply> {
    if (bytes && held.length > 0) throw new Ended({ outcome: "not_smtp", later: false });
    return within(REPLY_LIMIT_MS, "reply", (async () => {
      if (bytes) {
        // Set before the write is started: from here on nobody can say that the message was not sent.
        if (bytes === mail) handedOver = true;
        await writer!.write(bytes).catch(() => {
          throw lost();
        });
      }
      return readReply();
    })());
  }

  /** Expects one of `wanted`; any other number from 400 to 599 is a refusal at `step`, and any other no SMTP. */
  async function expect(step: SmtpStep, command: string | Uint8Array | null, wanted: number[]): Promise<Reply> {
    const reply = await ask(typeof command === "string" ? ENCODER.encode(`${command}\r\n`) : command);
    if (wanted.includes(reply.status)) return reply;
    if (reply.status < 400) throw new Ended({ outcome: "not_smtp", later: false });
    throw new Ended({ outcome: "refused", status: reply.status, step, words: encrypted ? reply.lines.join("\n") : null, later: reply.status < 500 });
  }

  async function open(): Promise<Socket> {
    const failed = () => new Ended({ outcome: "not_reached", later: true });
    try {
      socket = outside.connect(socketAddress(details.host, details.port), { secureTransport: "starttls", allowHalfOpen: false });
    } catch {
      throw failed();
    }
    unwatched(socket.closed);
    await within(CONNECT_LIMIT_MS, "connect", socket.opened.catch(() => {
      throw failed();
    }));
    return socket;
  }

  /** Starts encryption on the plain socket, which is not touched again: a failed start makes its every use fail. */
  async function secure(plain: Socket): Promise<void> {
    const failed = () => new Ended({ outcome: "secure_failed", later: false });
    let started: Socket;
    try {
      reader?.releaseLock();
      writer?.releaseLock();
      started = plain.startTls();
    } catch {
      throw failed();
    }
    socket = started;
    unwatched(started.closed);
    await within(SECURE_LIMIT_MS, "secure", started.opened.catch(() => {
      throw failed();
    }));
    encrypted = true;
    securing = true;
    useStreams(started);
  }

  async function signIn(mechanisms: string[]): Promise<void> {
    const plain = mechanisms.includes("PLAIN");
    if (!plain && !mechanisms.includes("LOGIN")) throw new Ended({ outcome: "sign_in_not_offered", later: false });
    signingIn = true;
    if (plain) {
      const response = toBase64(ENCODER.encode(`\0${user}\0${password}`));
      const command = `AUTH PLAIN ${response}`;
      if (command.length + 2 <= COMMAND_BYTES_MAX) {
        await expect("sign_in", command, [235]);
      } else {
        // A command may not be longer: the answer then goes on a line of its own (RFC 4954, section 4).
        await expect("sign_in", "AUTH PLAIN", [334]);
        await expect("sign_in", response, [235]);
      }
    } else {
      await expect("sign_in", "AUTH LOGIN", [334]);
      await expect("sign_in", toBase64(ENCODER.encode(user)), [334]);
      await expect("sign_in", toBase64(ENCODER.encode(password)), [235]);
    }
    signingIn = false;
  }

  async function converse(): Promise<SmtpResult> {
    const plain = await open();
    if (details.encryption === "tls") {
      await secure(plain);
      await expect("greeting", null, [220]);
    } else {
      useStreams(plain);
      await expect("greeting", null, [220]);
      if (!offersIn(await expect("hello", HELLO, [250])).has("STARTTLS")) throw new Ended({ outcome: "no_secure", later: false });
      const { status } = await ask(ENCODER.encode("STARTTLS\r\n"));
      if (status >= 400) throw new Ended({ outcome: "no_secure", later: status < 500 });
      if (status !== 220) throw new Ended({ outcome: "not_smtp", later: false });
      // Someone on the way could have slipped it in (D-4).
      if (held.length > 0) throw new Ended({ outcome: "secure_failed", later: false });
      await secure(plain);
    }
    const offers = offersIn(await expect("hello", HELLO, [250]));
    await signIn(offers.get("AUTH") ?? []);
    const wide = offers.has("SMTPUTF8") && (NOT_ASCII.test(fromAddress) || NOT_ASCII.test(to));
    await expect("sender", `MAIL FROM:<${fromAddress}>${wide ? " SMTPUTF8" : ""}`, [250]);
    await expect("recipient", `RCPT TO:<${to}>`, [250, 251]);
    await expect("data", "DATA", [354]);
    const { status } = await expect("message", mail, [250]);
    return { outcome: "accepted", status };
  }

  let result: SmtpResult | null = null;
  try {
    result = await converse();
  } catch (reason) {
    if (!(reason instanceof Ended)) throw reason;
    result = handedOver && reason.result.outcome !== "refused" ? { outcome: "unconfirmed", later: false } : reason.result;
  } finally {
    stopWhole();
    goodbye(socket, encrypted && (result?.outcome === "accepted" || result?.outcome === "refused" || result?.outcome === "sign_in_not_offered") ? writer : null);
  }
  return result;
}

/** Says goodbye where the conversation ended in good order, and closes the connection. Neither is waited for. */
function goodbye(socket: Socket | null, writer: WritableStreamDefaultWriter<Uint8Array> | null): void {
  try {
    if (writer) unwatched(writer.write(ENCODER.encode("QUIT\r\n")));
    if (socket) unwatched(socket.close());
  } catch {
    // The connection is gone already.
  }
}
