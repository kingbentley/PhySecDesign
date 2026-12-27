import { z } from "zod";
import { accountIdField } from "./accounts";
import { EMAIL_SEND_OUTCOMES } from "./email";
import { memberRole, projectIdField } from "./projects";
import { linkIdField } from "./resetLink";
import {
  characterCount,
  emailField,
  normalisePassword,
  PASSWORD_MAX,
  PASSWORD_MIN,
  passwordEqualsEmail,
  passwordField,
  personNameField,
} from "./setup";

// The invitation rules (story 1.4), written once for the browser and the server (standing rule 6).
//
// An invitation lasts the invitation life from its issue, stored as its expiry when it is issued: the
// stored setting (story 1.15, D-6), 7 days by default (CA-09). Its secret is 32 random bytes, base64url
// without padding: 43 characters (CA-55). The server keeps only the secret's SHA-256. The secret a
// request carries is accepted at any length from 1 to 256 characters; one that is not 43 base64url
// characters is answered "this link no longer works", like any other unusable link (D-3), so a
// truncated copy gets the page's message rather than "not valid".
//
// The invited email is compared as `normaliseEmail` gives it (trimmed, lower case, no Unicode
// normalisation; story 1.3's D-15), and the name passes `personNameField`. The password follows
// story 1.2's two rules, which `passwordRules` lists for the invitation page; the server also refuses
// one too easy to guess (story 12.2), which the page cannot know beforehand.
//
// Story 1.10 (D-6): the invite request names the page's account (`accountId`, the page binding of
// story 1.8's D-9) and may name projects, each once with Editor or Viewer, at most
// INVITE_PROJECTS_LIMIT; they are added to the account when the invitation is accepted. An empty
// list, or none, means no project.

/** The invitation life with no saved setting: 7 days (CA-09); the stored setting replaces it (story 1.15, D-6). */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The secret's length: 32 bytes as base64url without padding. */
export const INVITATION_SECRET_LENGTH = 43;
/** The most characters a request's secret may have before it is refused as not valid. */
export const INVITATION_SECRET_INPUT_MAX = 256;

export const INVITATION_ROLES = ["administrator", "standard"] as const;
export type InvitationRole = (typeof INVITATION_ROLES)[number];

const SECRET_PATTERN = new RegExp(`^[A-Za-z0-9_-]{${INVITATION_SECRET_LENGTH}}$`);

/** True when a secret has the shape of one the server issues. Says nothing of whether it is live. */
export function isWellFormedInvitationSecret(value: string): boolean {
  return SECRET_PATTERN.test(value);
}

/** The most projects one invitation may name (story 1.10, D-6). */
export const INVITE_PROJECTS_LIMIT = 200;

/** One project an invitation adds on acceptance, with the role there (story 1.10, D-6). */
export const invitedProject = z.object({ projectId: projectIdField, role: memberRole }).strict();
export type InvitedProject = z.infer<typeof invitedProject>;

/** At most INVITE_PROJECTS_LIMIT projects, each named once; a refusal names the field `projects`. */
export const invitedProjectsField = z
  .array(invitedProject)
  .max(INVITE_PROJECTS_LIMIT)
  .refine((projects) => new Set(projects.map((project) => project.projectId)).size === projects.length);

/**
 * The invite request's input: the page's account, email, name, role and optional projects. A
 * refusal names the field at fault.
 */
export const inviteInput = z
  .object({
    accountId: accountIdField,
    email: emailField,
    name: personNameField,
    role: z.enum(INVITATION_ROLES),
    projects: invitedProjectsField.optional(),
  })
  .strict();

export type InviteInput = z.infer<typeof inviteInput>;

/**
 * Cancelling one invitation (story 1.11, D-10): the page's account and the invitation's public link
 * id, which the Users read answers; never its email, secret or hash, so an invitation that replaced
 * the one the page showed is not cancelled unseen.
 */
export const invitationCancelInput = z.object({ accountId: accountIdField, linkId: linkIdField }).strict();

/** The secret as a request carries it: present and bounded; its shape is checked separately. */
export const invitationSecretField = z.string().min(1).max(INVITATION_SECRET_INPUT_MAX);

/**
 * "Email it" (story 1.17, spec 6; D-10): the page's account and the live invitation's secret, which the
 * panel holds, sent back in the body as accepting sends it. Never a recipient, a name or any text: the
 * message is made from the stored invitation.
 */
export const invitationEmailInput = z.object({ accountId: accountIdField, secret: invitationSecretField }).strict();

/**
 * What "Email it" answers (D-3, D-10; story 1.18, D-9): what became of the message, the service's status (null
 * when none was received) and the invited email it went to. Never the service's words, the step at which a
 * mail server refused, or the link. When the installation
 * object stopped during the send, only the outcome (`unconfirmed`) is known and the rest is null.
 */
export const invitationEmailReply = z
  .object({ outcome: z.enum(EMAIL_SEND_OUTCOMES), status: z.number().int().nullable(), recipient: z.string().nullable() })
  .strict();
export type InvitationEmailReply = z.infer<typeof invitationEmailReply>;

/**
 * The accept request's input. The password's equality with the invitation's email is checked once
 * the invitation is read, since the email is not part of the request. The server also refuses a
 * password too easy to guess (story 12.2).
 */
export const acceptInput = z
  .object({
    secret: invitationSecretField,
    name: personNameField,
    password: passwordField,
  })
  .strict();

export type AcceptInput = z.infer<typeof acceptInput>;

export type PasswordRuleId = "length" | "notEmail";

export interface PasswordRule {
  id: PasswordRuleId;
  /** The rule as the page lists it (D-11). */
  label: string;
  met: boolean;
}

/**
 * Story 1.2's two password rules for the given password and email, each with whether it is met,
 * for the invitation page's live list. With an empty password neither rule is met.
 */
export function passwordRules(password: string, email: string): PasswordRule[] {
  const count = characterCount(normalisePassword(password));
  const present = password.length > 0;
  return [
    { id: "length", label: `${PASSWORD_MIN} to ${PASSWORD_MAX} characters`, met: count >= PASSWORD_MIN && count <= PASSWORD_MAX },
    { id: "notEmail", label: "Not the same as your email", met: present && !passwordEqualsEmail(password, email) },
  ];
}
