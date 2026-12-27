import { z } from "zod";
import { accountIdField } from "./accounts";
import { passwordField } from "./setup";

// Password reset links (story 1.11), written once for the browser and the server (standing rule 6).
//
// An administrator issues a single-use reset link for another, active account (D-2). It lasts 24 hours
// from its issue (CA-24, D-24). Its secret follows standing rule 14 exactly as an invitation's does:
// 32 random bytes as base64url without padding, 43 characters; the server keeps only its SHA-256, and
// the secret is answered once, in the issuing reply, and never again (D-12). A secret that is not 43
// base64url characters is answered without asking the installation object, as an invitation's is.
//
// From story 1.17 a link can also be emailed to a person who forgot their password: it has no issuer and
// lasts 1 hour. It is read and used as an administrator's is.
//
// Every link, an invitation or a reset link, also has a public link id (D-10): 16 random bytes as
// base64url, 22 characters, never derived from the secret. The Users read lists links by it, and a
// link is cancelled by it, never by its secret or its hash.
//
// Spec 1 declares the issue and the two cancels; spec 2 adds the reset read and use (D-4): the
// secret only in a JSON body, never in a path or query.

/** An administrator's reset link lasts 24 hours from its issue (CA-24, D-24). */
export const RESET_LINK_TTL_MS = 24 * 60 * 60 * 1000;
/** An emailed reset link lasts 1 hour (CA-38), as its message says (`resetMessage`, server/email/messages.ts). */
export const EMAILED_RESET_LINK_TTL_MS = 60 * 60 * 1000;
/** The secret's length: 32 bytes as base64url without padding (standing rule 14). */
export const RESET_LINK_SECRET_LENGTH = 43;
/** A link id's length: 16 bytes as base64url without padding (D-10). */
export const LINK_ID_LENGTH = 22;

const SECRET_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${RESET_LINK_SECRET_LENGTH}}$`);
const LINK_ID_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${LINK_ID_LENGTH}}$`);

/** True when a secret has the shape of one the server issues. Says nothing of whether it is live. */
export function isWellFormedResetLinkSecret(value: string): boolean {
  return SECRET_PATTERN.test(value);
}

/** The most characters a request's secret may have before it is refused as not valid (as an invitation's). */
export const RESET_LINK_SECRET_INPUT_MAX = 256;

/** The secret as a request carries it: present and bounded; its shape is checked separately, without the object. */
export const resetLinkSecretField = z.string().min(1).max(RESET_LINK_SECRET_INPUT_MAX);

/** A link id as a request carries it: exactly 22 base64url characters, else `invalid_input` (field `linkId`). */
export const linkIdField = z.string().regex(LINK_ID_PATTERN);

/** Issuing a reset link (D-2): the page's account (the page binding) and the person; no version (D-3). */
export const accountResetLinkInput = z.object({ accountId: accountIdField, userId: accountIdField }).strict();

/**
 * What issuing answers, once (D-2, D-12): the link, built by the Worker on the installation's recorded
 * public address as `<address>/reset#<secret>`, its expiry (UTC, ISO 8601, 24 hours after the issue),
 * its link id, and whether an earlier live link of the account was cancelled by it. The only reply
 * that holds the secret.
 */
export const accountResetLinkReply = z
  .object({ link: z.string(), expiresAt: z.iso.datetime(), linkId: z.string(), replaced: z.boolean() })
  .strict();

/** Cancelling a reset link (D-10): the page's account and the link id. */
export const resetLinkCancelInput = z.object({ accountId: accountIdField, linkId: linkIdField }).strict();

/** What a cancel answers, for either kind of link (D-10): the time it was cancelled, UTC, ISO 8601. */
export const linkCancelReply = z.object({ cancelledAt: z.iso.datetime() }).strict();

/** The reset read's input (D-4): the secret, only in a JSON body. */
export const resetLinkReadInput = z.object({ secret: resetLinkSecretField }).strict();

/**
 * What the reset page shows (D-4, D-7): the issuer's name as stored at issue (FR-69), or null for an
 * emailed link (story 1.17, D-9), the installation's name, and the account's email and name. Never the
 * secret, its hash or a link id.
 */
export const resetLinkReadReply = z.object({ issuerName: z.string().nullable(), installationName: z.string(), email: z.string(), name: z.string() }).strict();

/**
 * The reset use's input (D-4): the secret and the new password (story 1.2's length rules, NFKC by its
 * schema). Its inequality with the account's email is checked once the link is read, since the email
 * is not part of the request. The server also refuses a password too easy to guess (story 12.2). The
 * page checks the repeated field itself.
 */
export const resetLinkUseInput = z.object({ secret: resetLinkSecretField, password: passwordField }).strict();

/** What a use confirms: nothing (D-4). It signs nobody in and sets no cookie; the page sends the person to sign in. */
export const resetLinkUseReply = z.object({}).strict();
