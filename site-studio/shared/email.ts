import { z } from "zod";
import { characterCount, emailField, isLightlyValidEmail } from "./setup";

// The Email group's own rules (story 1.17, spec 1; D-1, D-2, D-3; story 1.18, spec 2), written once for the
// Settings page and the server (standing rule 6): the services with their names, the sender's rule, the
// key's rule, the rules of an SMTP server's details and password, what a send can end as, and the failures
// Settings may show (story 1.18, spec 3). The group's input and replies, built from these, stand beside the
// other groups' in `shared/settings.ts`, which imports this file; this file imports nothing from there,
// so the two never load in a circle. The table and its one writer are in
// `server/installation/emailStore.ts`.

/** The services called over HTTP with a key (D-1). Each one's address is fixed in the code, never entered. */
export const HTTP_EMAIL_SERVICES = ["resend", "postmark"] as const;
export type HttpEmailService = (typeof HTTP_EMAIL_SERVICES)[number];

/** Every service email can be set up with: those, and a mail server the administrator names (story 1.18, D-3). */
export const EMAIL_SERVICES = [...HTTP_EMAIL_SERVICES, "smtp"] as const;
export type EmailService = (typeof EMAIL_SERVICES)[number];

/** What an administrator chooses: no email, or a service. */
export const EMAIL_SERVICE_CHOICES = ["off", ...EMAIL_SERVICES] as const;
export type EmailServiceChoice = (typeof EMAIL_SERVICE_CHOICES)[number];

/** A service as stored: a choice, or `unknown` for one this version does not know (story 1.18, D-14), which nobody can choose. */
export const STORED_EMAIL_SERVICES = [...EMAIL_SERVICE_CHOICES, "unknown"] as const;
export type StoredEmailService = (typeof STORED_EMAIL_SERVICES)[number];

/** Each one's name on the page and in the log (`wording.md`). */
export const EMAIL_SERVICE_NAMES: Record<StoredEmailService, string> = {
  off: "Off",
  resend: "Resend",
  postmark: "Postmark",
  smtp: "SMTP server",
  unknown: "Unknown service",
};

export const emailServiceField = z.enum(EMAIL_SERVICE_CHOICES);
/** The service as answered, and as a change's earlier value. */
export const storedEmailServiceValue = z.enum(STORED_EMAIL_SERVICES);

/** The address messages come from, as entered: set-up's email field (trimmed, lower-cased, checked lightly). */
export const emailSenderField = emailField;

/** The sender as stored, answered and logged: not transformed, null while email is off. */
export const emailSenderValue = z.string().refine(isLightlyValidEmail).nullable();

/**
 * A secret's field (story 1.18, spec 7): the one rule the two keys and the SMTP password share. Trimmed first,
 * then `min` to `max` characters (`characterCount`, so a character outside the basic plane counts once), every
 * one of them allowed by `pattern`. The pattern says which characters may be used and holds no length: the
 * limits are the helper's, written once for each field by the caller. It must be anchored at both ends, take
 * any length, and carry no `g` or `y` flag (a flag would make `test` remember where it stopped).
 */
export function secretField(min: number, max: number, pattern: RegExp) {
  return z
    .string()
    .transform((text) => text.trim())
    .refine((trimmed) => {
      const count = characterCount(trimmed);
      return count >= min && count <= max && pattern.test(trimmed);
    });
}

/** A service key's length after trimming (D-2). */
export const EMAIL_SERVICE_KEY_MIN = 20;
export const EMAIL_SERVICE_KEY_MAX = 200;

/** Visible ASCII characters only: no space, no control character, nothing outside ASCII. */
export const VISIBLE_ASCII = /^[\x21-\x7E]*$/;

/** A service's key: trimmed, then 20 to 200 visible ASCII characters, so it can never break a header (D-2). */
export const emailServiceKeyField = secretField(EMAIL_SERVICE_KEY_MIN, EMAIL_SERVICE_KEY_MAX, VISIBLE_ASCII);

// An SMTP server's details (story 1.18; D-3, D-4, D-6, D-7). Each `…Field` takes what was entered; each
// `…Value` is the same rule for what is stored, answered and logged, not transformed.

/** The most characters of a mail server's name. */
export const SMTP_HOST_MAX = 253;
export const SMTP_PORT_MIN = 1;
export const SMTP_PORT_MAX = 65_535;
/** The most characters of a user name, after trimming. */
export const SMTP_USER_MAX = 256;
/** A password's length after trimming: a shorter one could not be hidden reliably in a server's reply (D-7). */
export const SMTP_PASSWORD_MIN = 8;
export const SMTP_PASSWORD_MAX = 256;

/**
 * What a URL parser would take as another part of an address, decode or drop, refused before it sees the
 * text. The joiners (U+200C, U+200D) are left to it: some names need them, and it refuses them elsewhere.
 */
const NOT_IN_A_HOST = /[\s\p{Cc}:[\]%/?#@\\]|(?![\u200C\u200D])\p{Default_Ignorable_Code_Point}/u;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4 = /^\d+\.\d+\.\d+\.\d+$/;

/**
 * A mail server's name as stored: trimmed, lower-cased, an international one as punycode; or an IPv4 number
 * of four decimal parts. Null for anything else. An IPv6 number is refused: the runtime cannot check a
 * certificate against one.
 */
export function normaliseSmtpHost(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "" || NOT_IN_A_HOST.test(trimmed)) return null;
  let host: string;
  try {
    host = new URL(`https://${trimmed}/`).hostname;
  } catch {
    return null;
  }
  // The parser also reads 127.1, 0x7f000001 and 2130706433 as IPv4 numbers.
  if (IPV4.test(host)) return host === trimmed ? host : null;
  return host.length <= SMTP_HOST_MAX && host.split(".").every((label) => HOST_LABEL.test(label)) ? host : null;
}

export const smtpHostField = z
  .string()
  .transform((text) => normaliseSmtpHost(text) ?? "")
  .refine((host) => host !== "");
export const smtpHostValue = z.string().refine((host) => normaliseSmtpHost(host) === host);

export const smtpPortField = z.number().int().min(SMTP_PORT_MIN).max(SMTP_PORT_MAX);

/** `tls`: from the start (usually port 465). `starttls`: asked for with STARTTLS (usually 587). There is no unencrypted form (D-4). */
export const SMTP_ENCRYPTIONS = ["tls", "starttls"] as const;
export type SmtpEncryption = (typeof SMTP_ENCRYPTIONS)[number];
/** Each form's name in the log (`wording.md`). */
export const SMTP_ENCRYPTION_NAMES: Record<SmtpEncryption, string> = { tls: "From the start", starttls: "STARTTLS" };
export const smtpEncryptionField = z.enum(SMTP_ENCRYPTIONS);

/**
 * Control, formatting and line-separating characters and unpaired surrogates: what the cleaning of a server's
 * reply changes (`cleaned`, server/email/messages.ts). A password holding one could slip past the search that
 * hides it (D-7); in a user name nobody would see it.
 */
const NOT_VISIBLE_CLASSES = String.raw`\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}`;
const NOT_VISIBLE = new RegExp(`[${NOT_VISIBLE_CLASSES}]`, "u");

const isSmtpUser = (user: string) => user !== "" && user === user.trim() && characterCount(user) <= SMTP_USER_MAX && !NOT_VISIBLE.test(user);
export const smtpUserField = z
  .string()
  .transform((text) => text.trim())
  .refine(isSmtpUser);
export const smtpUserValue = z.string().refine(isSmtpUser);

/** Anything but the characters of `NOT_VISIBLE`. */
const VISIBLE_TEXT = new RegExp(`^[^${NOT_VISIBLE_CLASSES}]*$`, "u");

export const smtpPasswordField = secretField(SMTP_PASSWORD_MIN, SMTP_PASSWORD_MAX, VISIBLE_TEXT);

/**
 * Whether a password is its own user name, which no save takes (the product owner, 2026-12-19): a user name
 * stands in clear in Settings, the backup and Activity.
 */
export const smtpPasswordIsUser = (password: string, user: string): boolean => password.trim() === user.trim();

/** The details as stored and answered: never the password. */
export const smtpDetailsValue = z.object({ host: smtpHostValue, port: smtpPortField, encryption: smtpEncryptionField, user: smtpUserValue }).strict();
export type SmtpServerDetails = z.infer<typeof smtpDetailsValue>;

/** The host and port as one value, for a change and the log. */
export const smtpServerValue = z.object({ host: smtpHostValue, port: smtpPortField }).strict();

/**
 * What became of a message (D-3; story 1.18, D-9), for the HTTP services and a mail server alike. `accepted`:
 * the service took it. `unconfirmed`: it may have gone. Every other: certainly nothing was sent. Those after
 * `refused` are a mail server's alone: the HTTP services answer only the first three.
 */
export const EMAIL_SEND_OUTCOMES = [
  "accepted",
  "unconfirmed",
  "refused",
  "not_reached",
  "secure_failed",
  "no_secure",
  "sign_in_not_offered",
  "not_smtp",
  "connection_lost",
  "timed_out",
] as const;
export type EmailSendOutcome = (typeof EMAIL_SEND_OUTCOMES)[number];

/** Where in the conversation a mail server refused: `data` is its answer to `DATA`, `message` to the message itself. */
export const SMTP_STEPS = ["greeting", "hello", "sign_in", "sender", "recipient", "data", "message"] as const;
export type SmtpStep = (typeof SMTP_STEPS)[number];

/**
 * Which limit of the conversation ran out (story 1.18, D-10). `secure` is also the step of a `connection_lost`
 * that came once encryption was up and before one whole reply over it, so that no sign-in was sent; any other
 * `connection_lost` has no step.
 */
export const SMTP_LIMITS = ["connect", "secure", "reply", "whole"] as const;
export type SmtpLimit = (typeof SMTP_LIMITS)[number];

/**
 * Why a message failed, as stored and shown (D-3; story 1.18, D-9): the service refused it, with its status
 * and, only where a mail server did so at the sign-in, `signIn`; a time limit ran out, with which one; the
 * connection was lost, with the step `secure` where its result has it (SMTP_LIMITS; a failure stored before
 * story 1.18's spec 6 never does); another of the outcomes, alone; or the message could not be prepared, the
 * saved key or password being unreadable (D-12). Never the service's words, a recipient or any text of a
 * message. A status of 500 or more with `signIn` is the refusal that stops email (story 1.18, D-25),
 * but one that comes late, after a newer accepted test, is stored too while email goes on working: a reader
 * must also see that email is not working before it says that email stopped.
 */
export const emailFailure = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("refused"), status: z.number().int().min(100).max(599), signIn: z.literal(true).optional() }).strict(),
  z.object({ outcome: z.literal("timed_out"), step: z.enum(SMTP_LIMITS) }).strict(),
  z.object({ outcome: z.literal("connection_lost"), step: z.literal("secure").optional() }).strict(),
  z
    .object({
      outcome: z.enum(["unconfirmed", "not_reached", "secure_failed", "no_secure", "sign_in_not_offered", "not_smtp", "not_prepared"]),
    })
    .strict(),
]);
export type EmailFailure = z.infer<typeof emailFailure>;

/** The most characters of the service's own words the test message's reply shows (D-3). */
export const EMAIL_SERVICE_WORDS_MAX = 200;
