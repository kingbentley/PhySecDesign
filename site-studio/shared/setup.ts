import { z } from "zod";
// With its extension: the recovery command's tests load this file under Node, which needs it.
import { hasHiddenCharacter, isShowableName } from "./showableName.ts";

// The set-up input rules (story 1.2), written once for the browser and the server (standing
// rule 6). CA-03: a password has 12 to 128 characters and does not equal the account's email,
// with no other composition rule in these shared rules; the server also refuses a new password that is
// too easy to guess (story 12.2; server/auth/commonPassword.ts, which the browser never loads). CA-04: an installation's name has 1 to 80 characters. D-4: a
// person's name has 1 to 80 characters; the email passes a light format check, has at most 254
// characters and is stored lower-cased; "not equal to the email" ignores letter case, and spaces
// around the password (SCRUM-312, 2026-12-04).
//
// Lengths count characters as people see them in the simplest sense, Unicode code points, so an
// emoji counts once. Names and the email are trimmed of surrounding spaces before they are
// measured and stored; a password is otherwise taken exactly as typed.
//
// Unicode (D-9, Kevin 2026-11-20): before anything is measured, compared, hashed or stored, a
// password is normalised to NFKC and a name (the installation's or a person's) to NFC, so that the
// page and the server count the same characters and "é" typed as one code point or as "e" plus an
// accent gives the same password hash. Every later check of a password (sign-in, story 1.3; any
// password change) must hash `normalisePassword(password)` the same way.

export const INSTALLATION_NAME_MAX = 80;
export const PERSON_NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
/** An upper bound on the set-up code a request may carry, so no field is unbounded. */
export const SETUP_CODE_INPUT_MAX = 256;

/** The number of Unicode code points in a string. */
export function characterCount(value: string): number {
  let count = 0;
  for (const _ of value) count += 1;
  return count;
}

/** A name as measured and stored: trimmed, then NFC (D-9). */
export function normaliseName(value: string): string {
  return value.trim().normalize("NFC");
}

/** A password as measured, compared and hashed: NFKC, nothing else (D-9). */
export function normalisePassword(value: string): string {
  return value.normalize("NFKC");
}

/**
 * A set-up code as compared: surrounding and inner spaces and dashes removed, upper case. The
 * generated code uses only upper-case letters and digits, so someone who types it in lower case,
 * or in groups separated by spaces or dashes, still enters the same code.
 */
export function normaliseSetupCode(value: string): string {
  return value.replace(/[\s\-\u2010-\u2015\u2212]/gu, "").toUpperCase();
}

/**
 * A name field: trimmed and NFC (`normaliseName`), then 1 to `max` characters (`characterCount`).
 * Exported so another shared rule can reuse it unchanged (story 1.7's project name).
 */
export function trimmedText(max: number) {
  return z
    .string()
    .transform(normaliseName)
    .refine((value) => {
      const count = characterCount(value);
      return count >= 1 && count <= max;
    });
}

/**
 * A new name of a person or of the installation: `trimmedText`, with something visible and no hidden
 * character (SCRUM-287; shared/showableName.ts). Asked of what is entered only: a name already stored
 * is read as it is.
 */
function newName(max: number) {
  return trimmedText(max).refine((value) => isShowableName(value) && !hasHiddenCharacter(value));
}

/** An installation's new name: 1 to 80 characters after trimming (CA-04), none of them hidden. */
export const installationNameField = newName(INSTALLATION_NAME_MAX);

/** A person's new name: 1 to 80 characters after trimming (D-4), none of them hidden. */
export const personNameField = newName(PERSON_NAME_MAX);

// Light check: one "@" with something on each side, no spaces or control characters, and a domain
// that neither starts nor ends with a dot. A dot in the domain is not required, so an intranet
// address such as "admin@intranet" is accepted.
const LIGHT_EMAIL = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}.][^\s@\p{Cc}]*$/u;

export function normaliseEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isLightlyValidEmail(normalised: string): boolean {
  return characterCount(normalised) <= EMAIL_MAX && LIGHT_EMAIL.test(normalised) && !normalised.endsWith(".");
}

/** An email address: trimmed, lower-cased, at most 254 characters, light format check (D-4). */
export const emailField = z.string().transform(normaliseEmail).refine(isLightlyValidEmail);

/**
 * A password's own rule: 12 to 128 characters after NFKC, nothing else (CA-03, D-9). Whether a new password is
 * too easy to guess is the server's alone to say (server/auth/commonPassword.ts).
 */
export const passwordField = z
  .string()
  .transform(normalisePassword)
  .refine((value) => {
    const count = characterCount(value);
    return count >= PASSWORD_MIN && count <= PASSWORD_MAX;
  });

/**
 * True when the password equals the email, ignoring letter case (CA-03, D-4), after NFKC (D-9),
 * and ignoring spaces around either (SCRUM-312, ruling of 2026-12-04), so " name@example.com " is
 * refused like the bare email. Only this comparison trims: the password is still measured, stored
 * and checked exactly as typed.
 */
export function passwordEqualsEmail(password: string, email: string): boolean {
  return normalisePassword(password).trim().toLowerCase() === normaliseEmail(email);
}

/** The set-up code as sent: present and bounded. Its value is checked by the server, never here. */
export const setupCodeField = z.string().min(1).max(SETUP_CODE_INPUT_MAX);

/**
 * The set-up request's input. A refusal names the first field at fault: `code`, `installationName`,
 * `name`, `email` or `password` (a password equal to the email names `password`).
 */
export const setupInput = z
  .object({
    code: setupCodeField,
    installationName: installationNameField,
    name: personNameField,
    email: emailField,
    password: passwordField,
  })
  .strict()
  .superRefine((value, context) => {
    if (passwordEqualsEmail(value.password, value.email)) {
      context.addIssue({ code: "custom", path: ["password"], message: "The password must not equal the email." });
    }
  });

export type SetupInput = z.infer<typeof setupInput>;

/** Whether set-up is open: the only thing the public state route will reveal (CA-52). */
export const SETUP_STATES = ["open", "closed"] as const;
export type SetupState = (typeof SETUP_STATES)[number];
