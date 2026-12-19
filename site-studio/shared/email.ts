import { z } from "zod";
import { emailField, isLightlyValidEmail } from "./setup";

// The Email group's own rules (story 1.17, spec 1; D-1, D-2, D-3), written once for the Settings page
// and the server (standing rule 6): the services with their names, the sender's rule, the key's rule
// and the failures Settings may show. The group's input and replies, built from these, stand beside the
// other groups' in `shared/settings.ts`, which imports this file; this file imports nothing from there,
// so the two never load in a circle. The table and its one writer are in
// `server/installation/emailStore.ts`.

/** The services email can be sent through (D-1). Each one's address is fixed in the code, never entered. */
export const EMAIL_SERVICES = ["resend", "postmark"] as const;
export type EmailService = (typeof EMAIL_SERVICES)[number];

/** What an administrator chooses: no email, or a service. */
export const EMAIL_SERVICE_CHOICES = ["off", ...EMAIL_SERVICES] as const;
export type EmailServiceChoice = (typeof EMAIL_SERVICE_CHOICES)[number];

/** Each choice's name on the page and in the log (`wording.md`). */
export const EMAIL_SERVICE_NAMES: Record<EmailServiceChoice, string> = { off: "Off", resend: "Resend", postmark: "Postmark" };

export const emailServiceField = z.enum(EMAIL_SERVICE_CHOICES);

/** The address messages come from, as entered: set-up's email field (trimmed, lower-cased, checked lightly). */
export const emailSenderField = emailField;

/** The sender as stored, answered and logged: not transformed, null while email is off. */
export const emailSenderValue = z.string().refine(isLightlyValidEmail).nullable();

/** A service key's length after trimming (D-2). */
export const EMAIL_SERVICE_KEY_MIN = 20;
export const EMAIL_SERVICE_KEY_MAX = 200;
const EMAIL_SERVICE_KEY_PATTERN = new RegExp(`^[\\x21-\\x7E]{${EMAIL_SERVICE_KEY_MIN},${EMAIL_SERVICE_KEY_MAX}}$`);

/** A service's key: trimmed, then 20 to 200 visible ASCII characters, so it can never break a header (D-2). */
export const emailServiceKeyField = z
  .string()
  .transform((text) => text.trim())
  .refine((trimmed) => EMAIL_SERVICE_KEY_PATTERN.test(trimmed));

/**
 * Why a message failed, as stored and shown (D-3): the service refused it, with its status; it did not
 * confirm it; or the message could not be prepared, the saved key being unreadable (D-12). Never the
 * service's words, a recipient or any text of a message.
 */
export const emailFailure = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("refused"), status: z.number().int().min(100).max(599) }).strict(),
  z.object({ outcome: z.literal("unconfirmed") }).strict(),
  z.object({ outcome: z.literal("not_prepared") }).strict(),
]);
export type EmailFailure = z.infer<typeof emailFailure>;

/** What became of a message handed to the service (D-3). */
export const EMAIL_SEND_OUTCOMES = ["accepted", "refused", "unconfirmed"] as const;

/** The most characters of the service's own words the test message's reply shows (D-3). */
export const EMAIL_SERVICE_WORDS_MAX = 200;
