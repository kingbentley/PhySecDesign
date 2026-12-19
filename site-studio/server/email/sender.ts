import { EMAIL_SERVICE_WORDS_MAX, type EmailSendOutcome, type HttpEmailService, type SmtpLimit, type SmtpStep } from "../../shared/email";
import { toBase64 } from "./mime";
import { cleaned } from "./messages";
import { postmarkRequest } from "./postmark";
import { resendRequest } from "./resend";
import { openSocket, sendBySmtp, type SmtpDetails } from "./smtp";

// Sending one message: through the chosen HTTP service (`send`; story 1.17, spec 2; D-1, D-2, D-3, D-18), or
// through a mail server (`sendThroughServer`; story 1.18, spec 3), whose conversation is in smtp.ts. Both answer
// a `SendResult`, which says what may have gone and what may be tried again, so no caller looks at a number.
//
// - This file holds the only `fetch` under `server/` on an outside address
//   (`tests/outgoing-requests.test.mjs`): the service's fixed one, or the same path on the deployment's
//   loopback stand-in. No redirect is followed, so the key never leaves for another address.
// - One 10-second limit covers connecting, the reply and reading at most 8 KB of it.
// - `send` never throws for anything the service does. It answers one of:
//   - `accepted`: a 200, unless it is Postmark's with an `ErrorCode` other than 0.
//   - `refused`: every 3xx and 4xx, 503, and that Postmark 200. Nothing was sent. `words` are the
//     service's own, uncleaned. `later` for 429 and 503 alone (D-4).
//   - `unconfirmed`: the message may have gone. No reply in time, a 200 not read to its end in time, any
//     other 2xx, and every 5xx but 503. Never sent again.
// - Each send that is not accepted writes one log line: the service, the outcome, the status and, for a mail
//   server, the step (where it refused, which limit ran out, or `secure` for a connection lost while
//   securing), never the words, a recipient, any text, the key, a user name or the mail server.
// - `cleanedWords` takes the saved secrets out of what a service said, for the one reply that shows it.

/** One limit over the whole send: connecting, the reply and its body (D-2). */
export const SEND_LIMIT_MS = 10_000;
/** The most of a reply's body that is read (D-2). */
export const REPLY_BYTES_MAX = 8 * 1024;
const USER_AGENT = "Site-Survey-Design";
/** The statuses by which a service says "later" (D-4). In SMTP the same numbers mean something else. */
const LATER_STATUSES: readonly number[] = [429, 503];
/** The shortest run of a secret's characters that is never shown (D-3). */
const SECRET_RUN = 8;

/**
 * A message ready for either service: one line each but the text (messages.ts). `fromName` and `fromAddress`
 * are the parts `from` is made of, for the mail writer (mime.ts); the HTTP services use `from` alone.
 */
export interface EmailMessage {
  from: string;
  fromName: string;
  fromAddress: string;
  to: string;
  subject: string;
  text: string;
}

/** What an adapter builds: the service's address, its key header and the body to send as JSON. */
export interface ServiceRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

const REQUESTS: Record<HttpEmailService, (key: string, message: EmailMessage) => ServiceRequest> = { resend: resendRequest, postmark: postmarkRequest };

/** What a send takes from the store that calls it, so a test can replace it. */
export interface Outside {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Opens a connection to a mail server (smtp.ts). */
  connect: (address: SocketAddress, options: SocketOptions) => Socket;
  clock: {
    now(): number;
    /** A signal that aborts after `ms`. */
    after(ms: number): AbortSignal;
    /** Calls `run` once after `ms`, unless the function it answers is called first. */
    timer(ms: number, run: () => void): () => void;
  };
  /** The deployment's stand-in (`emailStandIn`, server/env.ts), or null for the service's own address. */
  standIn: string | null;
}

/** The real `fetch`, socket and clock. */
export const REAL_OUTSIDE: Omit<Outside, "standIn"> = {
  fetch: (url, init) => fetch(url, init),
  connect: openSocket,
  clock: {
    now: () => Date.now(),
    after: (ms) => AbortSignal.timeout(ms),
    timer: (ms, run) => {
      const id = setTimeout(run, ms);
      return () => clearTimeout(id);
    },
  },
};

/**
 * What became of one send, for both senders (story 1.18, spec 3; D-9, D-11). `nothingSent` says whether the
 * message certainly did not go. `later`: nothing was sent and another try may pass, as its sender judges; the
 * number alone does not say, since 503 is "later" over HTTP and permanent in SMTP.
 */
export type SendResult =
  | { outcome: "accepted"; status: number; later: false }
  /**
   * `step` is where a mail server refused, null for the HTTP services. `words` are the service's raw words, null
   * for a mail server's that came before encryption: for the test message's reply alone, and only through
   * `cleanedWords`.
   */
  | { outcome: "refused"; status: number; step: SmtpStep | null; words: string | null; later: boolean }
  | { outcome: "unconfirmed"; status: number | null; later: false }
  | { outcome: "timed_out"; step: SmtpLimit; later: boolean }
  /** Lost once encryption was up, before one whole reply over it: no sign-in was sent (smtp.ts). */
  | { outcome: "connection_lost"; step: "secure"; later: true }
  | { outcome: Exclude<EmailSendOutcome, "accepted" | "refused" | "unconfirmed" | "timed_out">; later: boolean };

/** Whether a message that ended so certainly was not sent. Every other may have arrived, and is never sent again. */
export const nothingSent = ({ outcome }: Pick<SendResult, "outcome">): boolean => outcome !== "accepted" && outcome !== "unconfirmed";

/** A result as replies and log lines name it: never the words. */
export function factsOf(result: SendResult): { outcome: EmailSendOutcome; status: number | null; step: SmtpStep | SmtpLimit | null } {
  return { outcome: result.outcome, status: "status" in result ? result.status : null, step: "step" in result ? result.step : null };
}

/** Sends `message` through `service` with its key, once. */
export async function send(service: HttpEmailService, key: string, message: EmailMessage, outside: Outside): Promise<SendResult> {
  const result = await sendOnce(service, key, message, outside);
  if (result.outcome !== "accepted") {
    const { outcome, status } = factsOf(result);
    console.log(JSON.stringify({ event: "email_not_accepted", object: "installation", service, outcome, status }));
  }
  return result;
}

/** Sends `message` through the mail server of `details`, once (smtp.ts). */
export async function sendThroughServer(details: SmtpDetails, message: EmailMessage, outside: Outside): Promise<SendResult> {
  const ended = await sendBySmtp(details, message, outside);
  if (ended.outcome === "accepted") return { ...ended, later: false };
  const result: SendResult = ended.outcome === "unconfirmed" ? { outcome: "unconfirmed", status: null, later: false } : ended;
  const { outcome, step, status } = factsOf(result);
  console.log(JSON.stringify({ event: "email_not_accepted", object: "installation", service: "smtp", outcome, step, status }));
  return result;
}

async function sendOnce(service: HttpEmailService, key: string, message: EmailMessage, outside: Outside): Promise<SendResult> {
  const request = REQUESTS[service](key, message);
  const url = outside.standIn === null ? request.url : outside.standIn + new URL(request.url).pathname;
  let response: Response;
  try {
    response = await outside.fetch(url, {
      method: "POST",
      headers: { ...request.headers, accept: "application/json", "content-type": "application/json", "user-agent": USER_AGENT },
      body: JSON.stringify(request.body),
      redirect: "manual",
      signal: outside.clock.after(SEND_LIMIT_MS),
    });
  } catch {
    // The error's text is not logged: it can name the address or the request.
    return { outcome: "unconfirmed", status: null, later: false };
  }
  const { status } = response;
  const { text, complete } = await readReply(response);
  const otherSuccess = status > 200 && status < 300;
  if (otherSuccess || (status >= 500 && status !== 503)) return { outcome: "unconfirmed", status, later: false };
  const refused = (): SendResult => ({ outcome: "refused", status, step: null, words: wordsOf(text), later: LATER_STATUSES.includes(status) });
  if (status !== 200) return refused();
  if (!complete) return { outcome: "unconfirmed", status, later: false };
  if (service === "postmark") {
    const reply = objectOf(text);
    if (reply && "ErrorCode" in reply && reply.ErrorCode !== 0) return refused();
  }
  return { outcome: "accepted", status, later: false };
}

/**
 * At most `REPLY_BYTES_MAX` of the body, as text (bytes that are not UTF-8 become U+FFFD). `complete` is
 * false when reading stopped before the body's end or that limit: the time ran out or the connection broke.
 */
async function readReply(response: Response): Promise<{ text: string; complete: boolean }> {
  const held = new Uint8Array(REPLY_BYTES_MAX);
  let length = 0;
  let complete = true;
  if (response.body) {
    try {
      const reader = response.body.getReader({ mode: "byob" });
      while (length < REPLY_BYTES_MAX) {
        // Never asks for more than what is left of the limit.
        const { done, value } = await reader.read(new Uint8Array(REPLY_BYTES_MAX - length));
        if (done) break;
        held.set(value, length);
        length += value.byteLength;
      }
      // Not waited for: the rest of the body is of no use.
      reader.cancel().catch(() => {});
    } catch {
      complete = false;
    }
  }
  return { text: new TextDecoder().decode(held.subarray(0, length)), complete };
}

function objectOf(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** What the service said: its JSON reply's message (`message` at Resend, `Message` at Postmark), else the whole text. */
function wordsOf(text: string): string {
  const reply = objectOf(text);
  const said = reply?.message ?? reply?.Message;
  return typeof said === "string" ? said : text;
}

/** What must not be read in a service's words, and how the words are searched for it. */
export interface Hidden {
  secrets: readonly string[];
  /** What is shown in their place. */
  word: string;
  /**
   * True for a mail server's words, which are lines: they are joined, and a secret is found whatever white space
   * and whatever enhanced status code at a line's start ("5.7.8 ") lies inside it.
   */
  wrapped: boolean;
}

/** An HTTP service's key (D-3). It holds no white space. */
export const hiddenKey = (key: string): Hidden => ({ secrets: [key], word: "[key]", wrapped: false });

/**
 * A mail server's password, and in base64 as they are sent: the password, the user name and password by `PLAIN`,
 * and the user name by `LOGIN` (story 1.18, D-9).
 */
export const hiddenPassword = ({ user, password }: Pick<SmtpDetails, "user" | "password">): Hidden => ({
  secrets: [password, ...[password, `\0${user}\0${password}`, user].map((text) => toBase64(new TextEncoder().encode(text)))],
  word: "[password]",
  wrapped: true,
});

const SPACE = /\s/u;
const STATUS_CODE = /^[245]\.\d{1,3}\.\d{1,3}(?=\s|$)/u;

/**
 * The service's words as the test message's reply shows them (D-3; story 1.18, D-9): on one line, `hide.word` in
 * place of each secret and of every run of 8 or more of its characters, then at most 200 characters. Null when
 * nothing is left. What lies between the first and the last character of a run goes with it, so a secret wrapped
 * over several lines leaves one word. A wrapped secret of fewer than 8 characters, its white space apart, is
 * looked for whole.
 */
export function cleanedWords(words: string, hide: Hidden): string | null {
  const lines = (hide.wrapped ? words.split("\n") : [words]).map(cleaned).filter((line) => line !== "");
  const line = [...lines.join(" ")];
  const hidden = new Uint8Array(line.length);
  /** Marks each secret's runs among the characters at the places `at`, in order. */
  const mark = (at: number[]) => {
    for (const secret of hide.secrets) {
      const sought = hide.wrapped ? secret.replace(/\s/gu, "") : secret;
      const run = hide.wrapped ? Math.min(SECRET_RUN, [...sought].length) : SECRET_RUN;
      // Every piece of that length is marked, so overlapping runs are hidden whole.
      for (let from = 0; run > 0 && from + run <= at.length; from += 1) {
        const piece = at.slice(from, from + run);
        if (sought.includes(piece.map((place) => line[place]).join(""))) hidden.fill(1, piece[0], piece[run - 1]! + 1);
      }
    }
  };
  const places = [...line.keys()];
  if (!hide.wrapped) {
    mark(places);
  } else {
    const codes = new Set<number>();
    let start = 0;
    for (const one of lines) {
      const code = STATUS_CODE.exec(one)?.[0] ?? "";
      for (let at = 0; at < code.length; at += 1) codes.add(start + at);
      start += [...one].length + 1;
    }
    const seen = places.filter((place) => !SPACE.test(line[place]!));
    // Both ways: the server may repeat its code on each line, and a secret may itself hold such text.
    mark(seen);
    mark(seen.filter((place) => !codes.has(place)));
  }
  let shown = "";
  line.forEach((character, at) => {
    if (!hidden[at]) shown += character;
    else if (!hidden[at - 1]) shown += hide.word;
  });
  return [...shown].slice(0, EMAIL_SERVICE_WORDS_MAX).join("") || null;
}
