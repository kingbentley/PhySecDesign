import { EMAIL_SERVICE_WORDS_MAX, type HttpEmailService } from "../../shared/email";
import { cleaned } from "./messages";
import { postmarkRequest } from "./postmark";
import { resendRequest } from "./resend";
import { openSocket } from "./smtp";

// Sending one message through the chosen HTTP service (story 1.17, spec 2; D-1, D-2, D-3, D-18).
//
// - This file holds the only `fetch` under `server/` on an outside address
//   (`tests/outgoing-requests.test.mjs`): the service's fixed one, or the same path on the deployment's
//   loopback stand-in. No redirect is followed, so the key never leaves for another address.
// - One 10-second limit covers connecting, the reply and reading at most 8 KB of it.
// - `send` never throws for anything the service does. It answers one of:
//   - `accepted`: a 200, unless it is Postmark's with an `ErrorCode` other than 0.
//   - `refused`: every 3xx and 4xx, 503, and that Postmark 200. Nothing was sent. `words` are the
//     service's own, uncleaned.
//   - `unconfirmed`: the message may have gone. No reply in time, a 200 not read to its end in time, any
//     other 2xx, and every 5xx but 503. Never sent again.
// - Each send that is not accepted writes one log line: the service, the outcome and the status, never the
//   words, a recipient, any text or the key.

/** One limit over the whole send: connecting, the reply and its body (D-2). */
export const SEND_LIMIT_MS = 10_000;
/** The most of a reply's body that is read (D-2). */
export const REPLY_BYTES_MAX = 8 * 1024;
const USER_AGENT = "Site-Survey-Design";
/** The shortest run of the key's characters that is never shown (D-3). */
const KEY_RUN = 8;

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

export type SendResult =
  | { outcome: "accepted"; status: number }
  /** `words` are the service's raw words: for the test message's reply alone, and only through `cleanedWords`. */
  | { outcome: "refused"; status: number; words: string }
  | { outcome: "unconfirmed"; status: number | null };

/** Sends `message` through `service` with its key, once. */
export async function send(service: HttpEmailService, key: string, message: EmailMessage, outside: Outside): Promise<SendResult> {
  const result = await sendOnce(service, key, message, outside);
  if (result.outcome !== "accepted") {
    console.log(JSON.stringify({ event: "email_not_accepted", object: "installation", service, outcome: result.outcome, status: result.status }));
  }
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
    return { outcome: "unconfirmed", status: null };
  }
  const { status } = response;
  const { text, complete } = await readReply(response);
  const otherSuccess = status > 200 && status < 300;
  if (otherSuccess || (status >= 500 && status !== 503)) return { outcome: "unconfirmed", status };
  if (status !== 200) return { outcome: "refused", status, words: wordsOf(text) };
  if (!complete) return { outcome: "unconfirmed", status };
  if (service === "postmark") {
    const reply = objectOf(text);
    if (reply && "ErrorCode" in reply && reply.ErrorCode !== 0) return { outcome: "refused", status, words: wordsOf(text) };
  }
  return { outcome: "accepted", status };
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

/**
 * The service's words as the test message's reply shows them (D-3): on one line, "[key]" in place of the
 * key and of every run of 8 or more of its characters, then at most 200 characters. Null when nothing is left.
 */
export function cleanedWords(words: string, key: string): string | null {
  const line = cleaned(words);
  // Every 8-character piece of the key is marked, so overlapping runs are hidden whole.
  const hidden = new Uint8Array(line.length);
  for (let at = 0; at + KEY_RUN <= line.length; at += 1) {
    if (key.includes(line.slice(at, at + KEY_RUN))) hidden.fill(1, at, at + KEY_RUN);
  }
  let shown = "";
  for (let at = 0; at < line.length; at += 1) {
    if (!hidden[at]) shown += line[at];
    else if (!hidden[at - 1]) shown += "[key]";
  }
  return [...shown].slice(0, EMAIL_SERVICE_WORDS_MAX).join("") || null;
}
