import type { EmailMessage } from "./sender";

// The messages this installation sends (story 1.17, spec 2; D-16, D-17): plain text only, in
// `wording.md`'s words, built from the values given. The caller reads every value from storage.
//
// - Every name (the installation's, a person's) has its control, formatting and line-separator
//   characters replaced by spaces wherever it appears, since a stored name may hold a line break.
// - The sender's name is the installation's, also without `< > " \`, always in double quotes.
// - An address is checked only lightly when it is saved, so it may hold a comma, a quote or an angle
//   bracket: `mailbox` writes it so that it can only be read as one address.

/** Control, formatting, unpaired surrogate, line-separator and paragraph-separator characters. */
const NOT_SHOWN = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu;

/** A text on one line: each character that is not shown becomes a space; none is left at either end. */
export function cleaned(text: string): string {
  return text.replace(NOT_SHOWN, " ").trim();
}

const PLAIN_LOCAL_PART = /^[\p{L}\p{M}\p{N}!#$%&'*+\-/=?^_`{|}~.]+$/u;
const QUOTED_LOCAL_PART = /^"(?:[^"\\]|\\.)*"$/u;
const NOT_IN_A_DOMAIN = /[^\p{L}\p{M}\p{N}.\-_[\]]/gu;

/** A character percent-encoded, also `! ' ( ) * ~`, which `encodeURIComponent` leaves as they are. */
const percentEncoded = (character: string) => encodeURIComponent(character).replace(/[!'()*~]/g, (kept) => `%${kept.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * An address as one mailbox. A part before the "@" with other characters is quoted, which names the same
 * mailbox. A domain cannot be quoted, so its other characters are percent-encoded: the service refuses
 * that address, and it can be read neither as two addresses nor as another domain's.
 */
function mailbox(address: string): string {
  const at = address.lastIndexOf("@");
  const local = address.slice(0, at);
  const domain = address.slice(at + 1).replace(/\p{Cs}/gu, "\uFFFD").replace(NOT_IN_A_DOMAIN, percentEncoded);
  const kept = PLAIN_LOCAL_PART.test(local) || QUOTED_LOCAL_PART.test(local);
  return `${kept ? local : `"${local.replace(/["\\]/g, "\\$&")}"`}@${domain}`;
}

/** What every message takes: the installation's name, the sender's address and the recipient's. */
export interface MessageParties {
  installation: string;
  sender: string;
  recipient: string;
}

/** A message from its subject and paragraphs, with the line that ends each one. `installation` is cleaned already. */
function message(parties: MessageParties, installation: string, subject: string, paragraphs: string[]): EmailMessage {
  const fromName = installation.replace(/[<>"\\]/g, "");
  const fromAddress = mailbox(parties.sender);
  return {
    from: `"${fromName}" <${fromAddress}>`,
    fromName,
    fromAddress,
    to: mailbox(parties.recipient),
    subject,
    text: [...paragraphs, `Sent by Site Survey Design for ${installation}.`].join("\n\n"),
  };
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });

/** A time as a message writes it: "7 December 2026, 09:05 UTC". */
function timeWords(at: number): string {
  const time = new Date(at);
  return `${time.getUTCDate()} ${MONTH.format(time)} ${time.getUTCFullYear()}, ${time.toISOString().slice(11, 16)} UTC`;
}

/** The test message an administrator sends to themself from Settings. */
export function testMessage(values: MessageParties & { administrator: string }): EmailMessage {
  const installation = cleaned(values.installation);
  return message(values, installation, `Test message from ${installation}`, [
    `This is a test message from Site Survey Design. If you can read it, email works for ${installation}.\n` +
      `${cleaned(values.administrator)} sent it from Settings.`,
  ]);
}

/** The reset link a person asked for on the sign-in page. */
export function resetMessage(values: MessageParties & { name: string; link: string }): EmailMessage {
  const installation = cleaned(values.installation);
  return message(values, installation, `Reset your password for ${installation}`, [
    `Hello ${cleaned(values.name)},`,
    `Someone asked to reset the password of your account on ${installation}. To set a new password, open this link:`,
    values.link,
    "It works once, for 1 hour. If you did not ask for this, ignore this message: your password has not changed.",
  ]);
}

/** An invitation's own link. `expiresAt` is in milliseconds. */
export function invitationMessage(values: MessageParties & { name: string; inviter: string; link: string; expiresAt: number }): EmailMessage {
  const installation = cleaned(values.installation);
  const inviter = cleaned(values.inviter);
  return message(values, installation, `${inviter} invited you to ${installation}`, [
    `Hello ${cleaned(values.name)},`,
    `${inviter} invited you to ${installation} on Site Survey Design. To set your password and sign in, open this link:`,
    values.link,
    `It works once, until ${timeWords(values.expiresAt)}. If you did not expect this, ignore this message.`,
  ]);
}

/** The notice that an administrator issued a reset link for the account. It never holds the link. */
export function resetNoticeMessage(values: MessageParties & { name: string; administrator: string }): EmailMessage {
  const installation = cleaned(values.installation);
  return message(values, installation, `A password reset was issued for your account on ${installation}`, [
    `Hello ${cleaned(values.name)},`,
    `${cleaned(values.administrator)} issued a link to reset the password of your account on ${installation}. ` +
      "Your current password works until that link is used.",
    "If you did not ask for this, speak to an administrator you know.",
  ]);
}
