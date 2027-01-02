import { z } from "zod";
import { accessTokenMaxDaysField } from "./accessTokens";
import { accountIdField } from "./accounts";
import {
  EMAIL_SEND_OUTCOMES,
  EMAIL_SERVICE_NAMES,
  EMAIL_SERVICE_WORDS_MAX,
  emailFailure,
  emailSenderField,
  emailSenderValue,
  emailServiceField,
  emailServiceKeyField,
  SMTP_ENCRYPTION_NAMES,
  SMTP_LIMITS,
  SMTP_STEPS,
  VISIBLE_ASCII,
  secretField,
  smtpDetailsValue,
  smtpEncryptionField,
  smtpHostField,
  smtpPasswordField,
  smtpPasswordIsUser,
  smtpPortField,
  smtpServerValue,
  smtpUserField,
  smtpUserValue,
  storedEmailServiceValue,
  type EmailSendOutcome,
  type HttpEmailService,
  type SmtpEncryption,
  type SmtpLimit,
  type SmtpServerDetails,
  type SmtpStep,
  type StoredEmailService,
} from "./email";
import { INVITATION_TTL_MS } from "./invitation";
import { characterCount, INSTALLATION_NAME_MAX, trimmedText } from "./setup";
import { IDLE_LIMIT_MS } from "./signin";

// The installation's settings (story 1.15), written once for the Settings page and the server
// (standing rule 6): the setting names, the defaults, the bounds, the unit conversion and its
// display, the public address's normalisation and its loose and strict rules (D-4), the read's reply
// schema (D-2, D-10) and the words for values (`wording.md`'s ‹duration›). The tables and their one
// writer are in `server/installation/settingsStore.ts`.
//
// - Defaults (D-1): with no saved row every value equals the constant it replaces, imported here so
//   the two never differ: the session period `IDLE_LIMIT_MS` (story 1.6's CA-18, 1 day), the
//   invitation life `INVITATION_TTL_MS` (CA-09, 7 days), and project creation by standard users off
//   (FR-68).
// - Bounds (D-5, D-6, D-9; CA-33): the session period 15 to 43,200 whole minutes (30 days), entered
//   as a whole number and a unit; the invitation life 1 to 30 whole days; a map key, trimmed, 20 to
//   200 visible ASCII characters with no spaces. The server's schemas take whole numbers only.
// - The public address (D-4): normalised to its origin; the route's loose rule is set-up's (an
//   `http:` or `https:` origin, at most 2,048 characters), so the stored address can always be sent
//   back; the strict rule (`https:`, or `http:` on a loopback host) applies to a changed address, in
//   the save's step (spec 2) and on the page (spec 6).

/** The settings an administrator changes, as the log's `setting_changed` names them (D-11; story 1.16's D-11 adds `require_two_step`, story 1.17's D-15 the email service and sender, story 1.18 the mail server's three, story 1.19 agent access and the longest token lifetime). */
export const SETTING_NAMES = [
  "installation_name",
  "public_address",
  "session_idle_minutes",
  "invitation_days",
  "standard_users_create",
  "require_two_step",
  "email_service",
  "email_sender",
  "email_smtp_server",
  "email_smtp_encryption",
  "email_smtp_user",
  "agent_access",
  "agent_access_max_days",
] as const;
export type SettingName = (typeof SETTING_NAMES)[number];

/**
 * The secrets saved in settings: the Google Maps key (D-9), the email service's key (story 1.17) and the mail
 * server's password (story 1.18). A story that adds a keyed provider adds its own.
 */
export const SECRET_SETTING_NAMES = ["google_maps_key", "email_service_key", "email_smtp_password"] as const;
export type SecretSettingName = (typeof SECRET_SETTING_NAMES)[number];
/** The secrets that are keys, whose last 4 characters are stored and shown. Nothing of a password is (story 1.18, D-7). */
export type KeySettingName = Exclude<SecretSettingName, "email_smtp_password">;

/** Each setting's name in the log's Detail (`wording.md`, Activity). */
export const SETTING_LABELS: Record<SettingName, string> = {
  installation_name: "Installation name",
  public_address: "Public address",
  session_idle_minutes: "Session period",
  invitation_days: "Invitation life",
  standard_users_create: "Project creation by standard users",
  require_two_step: "Two-step verification for everyone",
  email_service: "Email service",
  email_sender: "Sender address",
  email_smtp_server: "Mail server",
  email_smtp_encryption: "Mail server encryption",
  email_smtp_user: "Mail server user name",
  agent_access: "Agent access",
  agent_access_max_days: "Longest token lifetime",
};

/** Each secret's name in the log's Detail (`wording.md`, Activity). */
export const SECRET_SETTING_LABELS: Record<SecretSettingName, string> = {
  google_maps_key: "Google Maps key",
  email_service_key: "Email service key",
  email_smtp_password: "Mail server password",
};

/** The session period with no saved setting: `IDLE_LIMIT_MS` in minutes, 1,440 (D-1). */
export const DEFAULT_SESSION_IDLE_MINUTES = IDLE_LIMIT_MS / 60_000;
/** The invitation life with no saved setting: `INVITATION_TTL_MS` in days, 7 (D-1). */
export const DEFAULT_INVITATION_DAYS = INVITATION_TTL_MS / 86_400_000;
/** Whether standard users may create projects with no saved setting: no (FR-68). */
export const DEFAULT_STANDARD_USERS_CREATE = false;
/** Whether two-step verification is required for everyone with no saved setting: no (story 1.16, D-2). */
export const DEFAULT_REQUIRE_TWO_STEP = false;

/** The session period's bounds in minutes (D-5, CA-33): 15 minutes to 30 days. */
export const SESSION_IDLE_MINUTES_MIN = 15;
export const SESSION_IDLE_MINUTES_MAX = 43_200;
/** The invitation life's bounds in days (D-6, CA-33). */
export const INVITATION_DAYS_MIN = 1;
export const INVITATION_DAYS_MAX = 30;
/** A map key's length after trimming (D-9). */
export const MAPS_KEY_MIN = 20;
export const MAPS_KEY_MAX = 200;
/** The most characters a public address may have (set-up's rule, CA-57). */
export const PUBLIC_ADDRESS_MAX = 2048;
/** How many of a saved key's last characters are stored and shown (D-10, CA-35). */
export const SECRET_LAST_CHARACTERS = 4;

/** The units a period is entered in (D-5), smallest first, with their length in minutes. */
export const DURATION_UNITS = ["minutes", "hours", "days"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];
export const UNIT_MINUTES: Record<DurationUnit, number> = { minutes: 1, hours: 60, days: 1440 };

function isDurationUnit(value: unknown): value is DurationUnit {
  return typeof value === "string" && (DURATION_UNITS as readonly string[]).includes(value);
}

/**
 * Whole minutes for `n` of `unit` (D-5), or null unless `n` is a safe integer above 0, the unit is
 * known and the result is itself a safe integer. Bounds are the schema's, not this function's.
 */
export function toMinutes(n: unknown, unit: unknown): number | null {
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0 || !isDurationUnit(unit)) return null;
  const minutes = n * UNIT_MINUTES[unit];
  return Number.isSafeInteger(minutes) ? minutes : null;
}

/** A period in the largest unit that divides it exactly (D-5): 90 is 90 minutes, 1,440 is 1 day. */
export function largestUnit(minutes: number): { n: number; unit: DurationUnit } {
  for (const unit of [...DURATION_UNITS].reverse()) {
    const size = UNIT_MINUTES[unit];
    if (minutes % size === 0) return { n: minutes / size, unit };
  }
  return { n: minutes, unit: "minutes" };
}

const NUMBER_WORDS = new Intl.NumberFormat("en-GB");
const SINGULAR: Record<DurationUnit, string> = { minutes: "minute", hours: "hour", days: "day" };

function countWords(n: number, unit: DurationUnit): string {
  return n === 1 ? `1 ${SINGULAR[unit]}` : `${NUMBER_WORDS.format(n)} ${unit}`;
}

/** ‹duration› (`wording.md`): a period in its largest unit, "1 day", "8 hours", "90 minutes". */
export function durationWords(minutes: number): string {
  const { n, unit } = largestUnit(minutes);
  return countWords(n, unit);
}

/** An invitation life, or a token's longest lifetime, in days: "1 day", "7 days". */
export function invitationDaysWords(days: number): string {
  return countWords(days, "days");
}

/** The session period as the server takes it: whole minutes, 15 to 43,200 (D-5). */
export const sessionIdleMinutesField = z.number().int().min(SESSION_IDLE_MINUTES_MIN).max(SESSION_IDLE_MINUTES_MAX);
/** The invitation life as the server takes it: whole days, 1 to 30 (D-6). */
export const invitationDaysField = z.number().int().min(INVITATION_DAYS_MIN).max(INVITATION_DAYS_MAX);
/** Whether standard users may create projects (D-7). */
export const standardUsersCreateField = z.boolean();
/** Whether two-step verification is required for everyone (story 1.16, D-2). */
export const requireTwoStepField = z.boolean();

/** A map key: trimmed, then 20 to 200 visible ASCII characters with no spaces (D-9), made by the one secret helper. */
export const mapsKeyField = secretField(MAPS_KEY_MIN, MAPS_KEY_MAX, VISIBLE_ASCII);

/** An installation's name as stored and logged: 1 to 80 characters (CA-04), not transformed. */
export const installationNameValue = z.string().refine((value) => {
  const count = characterCount(value);
  return count >= 1 && count <= INSTALLATION_NAME_MAX;
});

// An address with nothing after its host and port but at most one "/": no path, query, fragment or
// user, written with "//". The host part excludes "\", which a URL parser reads as "/".
const ORIGIN_TEXT = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#\\@\s]+\/?$/;

/** True for the origin of an `http:` or `https:` URL, as set-up records it (the loose rule, CA-57). */
export function isLoosePublicAddress(value: string): boolean {
  if (value.length > PUBLIC_ADDRESS_MAX) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value;
  } catch {
    return false;
  }
}

/**
 * The text's origin (D-4): trimmed, parsed, and taken as the URL's origin when the text has no path
 * other than one trailing "/", and no query, fragment, user or password. So upper-case letters, a
 * default port, one trailing "/" and an international host name (stored as punycode) are accepted.
 * Null for anything else, an origin that is not `http:` or `https:`, and one over 2,048 characters.
 */
export function normalisePublicAddress(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length > PUBLIC_ADDRESS_MAX || !ORIGIN_TEXT.test(trimmed)) return null;
  let origin: string;
  try {
    origin = new URL(trimmed).origin;
  } catch {
    return null;
  }
  return isLoosePublicAddress(origin) ? origin : null;
}

/** A loopback host (D-4): `localhost`, a name ending `.localhost`, `127.0.0.1` or `[::1]`. */
export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
}

/** The strict rule for a changed address (D-4): `https:`, or `http:` on a loopback host. */
export function isStrictPublicAddress(origin: string): boolean {
  if (!isLoosePublicAddress(origin)) return false;
  const url = new URL(origin);
  return url.protocol === "https:" || isLoopbackHost(url.hostname);
}

/** A public address as stored, answered and logged: set-up's loose rule, not transformed (D-4, D-11). */
export const publicAddressValue = z.string().max(PUBLIC_ADDRESS_MAX).refine(isLoosePublicAddress);

/**
 * A public address as a save's input takes it (D-4): normalised, then the loose rule, so the router
 * never refuses the stored address. The strict rule is the save's, for a changed address only.
 */
export const publicAddressInputField = z
  .string()
  .transform((text) => normalisePublicAddress(text) ?? "")
  .refine(isLoosePublicAddress);

/** A group's version (D-12): 1 with no saved row, raised by 1 by every save that changes the group. */
export const settingsVersionField = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

/** A saved password as the read answers it (story 1.18, D-7): who saved it and when, and no character of it. */
export const savedPasswordState = z.object({ savedAt: z.iso.datetime(), savedByName: z.string().max(200) }).strict();
export type SavedPasswordState = z.infer<typeof savedPasswordState>;

/** A saved key as the read answers it (D-10): only its last 4 characters, who saved it and when. */
export const savedSecretState = z
  .object({
    last4: z.string().refine((value) => characterCount(value) === SECRET_LAST_CHARACTERS),
    savedAt: z.iso.datetime(),
    savedByName: z.string().max(200),
  })
  .strict();
export type SavedSecretState = z.infer<typeof savedSecretState>;

/** The Installation group as stored (D-3): its version, the name and the public address. */
export const installationGroupReply = z
  .object({ version: settingsVersionField, installationName: installationNameValue, publicAddress: publicAddressValue })
  .strict();
export type InstallationGroup = z.infer<typeof installationGroupReply>;

/**
 * The Sign-in group as stored (D-5, D-6, D-7): its version, the session period, the invitation life
 * and project creation; and, from story 1.16 (D-2), whether two-step verification is required for
 * everyone.
 */
export const signInGroupReply = z
  .object({
    version: settingsVersionField,
    sessionIdleMinutes: sessionIdleMinutesField,
    invitationDays: invitationDaysField,
    standardUsersCreate: standardUsersCreateField,
    requireTwoStep: requireTwoStepField,
  })
  .strict();
export type SignInGroup = z.infer<typeof signInGroupReply>;

/** The Maps group as stored (D-9, D-10): its version and the Google Maps key's state, never the key or its ciphertext. */
export const mapsGroupReply = z.object({ version: settingsVersionField, googleMapsKey: savedSecretState.nullable() }).strict();
export type MapsGroup = z.infer<typeof mapsGroupReply>;

/**
 * The Email group as stored (story 1.17; D-3, D-11): its version, the service or off, the sender, the
 * key's state, whether email is working (a test message accepted since the group last changed), when a
 * message was last accepted, and the last failure. Never the key, its ciphertext or the service's words.
 * Story 1.18 adds the mail server's details, null unless the service is `smtp` and they can be read; its
 * password's state; and the service `unknown`, for a stored one this version does not know (D-14).
 */
export const emailGroupReply = z
  .object({
    version: settingsVersionField,
    service: storedEmailServiceValue,
    sender: emailSenderValue,
    key: savedSecretState.nullable(),
    smtp: smtpDetailsValue.nullable(),
    password: savedPasswordState.nullable(),
    working: z.boolean(),
    lastAcceptedAt: z.iso.datetime().nullable(),
    lastFailure: z.object({ at: z.iso.datetime(), failure: emailFailure }).strict().nullable(),
  })
  .strict();
export type EmailGroup = z.infer<typeof emailGroupReply>;

/** An address the server answers, made from a stored public address: that address, so one the loose rule takes, and a path. */
const serverAddressValue = z.string().refine((value) => {
  if (!URL.canParse(value)) return false;
  const { origin } = new URL(value);
  return isLoosePublicAddress(origin) && value.startsWith(`${origin}/`);
});

/** Whether agents may connect (story 1.19, D-15). */
export const agentAccessEnabledField = z.boolean();

/**
 * The agent-access group as stored (story 1.19; D-15, D-17, D-20): its version, whether agents may connect
 * and the longest lifetime of a token in whole days; with the addresses to give to an agent, made from the
 * stored public address (`agentAddresses` in routes.ts). The MCP endpoint's is null until there is one.
 */
export const agentAccessGroupReply = z
  .object({
    version: settingsVersionField,
    enabled: agentAccessEnabledField,
    maxDays: accessTokenMaxDaysField,
    apiAddress: serverAddressValue,
    mcpAddress: serverAddressValue.nullable(),
  })
  .strict();
export type AgentAccessGroup = z.infer<typeof agentAccessGroupReply>;

/** The kinds of host an installation runs on (story 1.18, D-15), as each host's configuration names its own. */
export const HOST_KINDS = ["cloudflare", "selfhost"] as const;
export type HostKind = (typeof HOST_KINDS)[number];

/**
 * The settings read's reply (D-2, D-10): each group's values and version; each secret null or its
 * state, never the key or its ciphertext; and the host's kind, null when it is not known, on which only
 * the Email group's texts depend (story 1.18, D-15).
 */
export const settingsReadReply = z
  .object({
    installation: installationGroupReply,
    signIn: signInGroupReply,
    maps: mapsGroupReply,
    email: emailGroupReply,
    agentAccess: agentAccessGroupReply,
    host: z.enum(HOST_KINDS).nullable(),
  })
  .strict();
export type SettingsReadReply = z.infer<typeof settingsReadReply>;

/** The value types of each setting. */
export interface SettingValues {
  installation_name: string;
  public_address: string;
  session_idle_minutes: number;
  invitation_days: number;
  standard_users_create: boolean;
  require_two_step: boolean;
  /** `unknown` only as a change's earlier value (story 1.18, D-14). */
  email_service: StoredEmailService;
  email_sender: string | null;
  email_smtp_server: Pick<SmtpServerDetails, "host" | "port"> | null;
  email_smtp_encryption: SmtpEncryption | null;
  email_smtp_user: string | null;
  agent_access: boolean;
  agent_access_max_days: number;
}

/** A setting's value in `wording.md`'s words: a name or address as it is, a ‹duration›, "‹n› days", Allowed or Not allowed, Required or Not required, a service's name or Off, "‹host›, port ‹port›", a form of encryption's name, None where there is none; agent access On or Off. */
export function settingValueWords<S extends SettingName>(setting: S, value: SettingValues[S]): string {
  switch (setting) {
    case "session_idle_minutes":
      return durationWords(value as number);
    case "invitation_days":
    case "agent_access_max_days":
      return invitationDaysWords(value as number);
    case "standard_users_create":
      return value ? "Allowed" : "Not allowed";
    case "require_two_step":
      return value ? "Required" : "Not required";
    case "agent_access":
      return value ? "On" : "Off";
    case "email_service":
      return EMAIL_SERVICE_NAMES[value as StoredEmailService];
    case "email_sender":
    case "email_smtp_user":
      return (value as string | null) ?? "None";
    case "email_smtp_server": {
      const server = value as SettingValues["email_smtp_server"];
      return server ? `${server.host}, port ${server.port}` : "None";
    }
    case "email_smtp_encryption":
      return value === null ? "None" : SMTP_ENCRYPTION_NAMES[value as SmtpEncryption];
    default:
      return value as string;
  }
}

/** One changed setting as a save answers it (D-2, D-14): the setting, its earlier value, by a rule of its own when one is given, and its new value. */
const settingChangeOf = <S extends SettingName>(setting: S, value: z.ZodType<SettingValues[S]>, earlier = value) =>
  z.object({ setting: z.literal(setting), from: earlier, to: value }).strict();

/** A save's change, typed by its setting (the page's status line names each, `wording.md`). */
export const settingChangeReply = z.discriminatedUnion("setting", [
  settingChangeOf("installation_name", installationNameValue),
  settingChangeOf("public_address", publicAddressValue),
  settingChangeOf("session_idle_minutes", sessionIdleMinutesField),
  settingChangeOf("invitation_days", invitationDaysField),
  settingChangeOf("standard_users_create", standardUsersCreateField),
  settingChangeOf("require_two_step", requireTwoStepField),
  settingChangeOf("email_service", emailServiceField, storedEmailServiceValue),
  settingChangeOf("email_sender", emailSenderValue),
  settingChangeOf("email_smtp_server", smtpServerValue.nullable()),
  settingChangeOf("email_smtp_encryption", smtpEncryptionField.nullable()),
  settingChangeOf("email_smtp_user", smtpUserValue.nullable()),
  settingChangeOf("agent_access", agentAccessEnabledField),
  settingChangeOf("agent_access_max_days", accessTokenMaxDaysField),
]);
export type SettingChange = z.infer<typeof settingChangeReply>;

/**
 * The installation's name as a save sends it: trimmed, NFC, 1 to 80 characters. The page always sends
 * the name with the address, so one stored before names refused hidden characters must pass; the save
 * asks `installationNameField` of a changed name only, as it does the address's strict rule.
 */
export const sentInstallationNameField = trimmedText(INSTALLATION_NAME_MAX);

/**
 * The Installation save's input (spec 2; D-2, D-3, D-4): the page's account, the version the page
 * read, the name (trimmed, NFC, 1 to 80 characters;
 * set-up's rule is the save's, for a changed name only) and the public address (normalised,
 * then the loose rule, so the stored address can always be sent back; the strict rule is the save's,
 * for a changed address only).
 */
export const settingsInstallationInput = z
  .object({ accountId: accountIdField, version: settingsVersionField, installationName: sentInstallationNameField, publicAddress: publicAddressInputField })
  .strict();

/** The Installation save's reply (D-2): the group as stored, with its version, and what changed, in field order. */
export const settingsInstallationReply = z
  .object({ installation: installationGroupReply, changes: z.array(settingChangeReply).max(2) })
  .strict();
export type SettingsInstallationReply = z.infer<typeof settingsInstallationReply>;

/**
 * The Sign-in save's input (spec 3; D-2, D-5, D-6, D-7): the page's account, the version the page
 * read, the session period in whole minutes (15 to 43,200), the invitation life in whole days (1 to
 * 30) and whether standard users may create projects; and, from story 1.16 (spec 2, D-2), whether
 * two-step verification is required for everyone. That one is optional: absent means unchanged, so a
 * page or a caller that does not know the setting cannot turn it off.
 */
export const settingsSignInInput = z
  .object({
    accountId: accountIdField,
    version: settingsVersionField,
    sessionIdleMinutes: sessionIdleMinutesField,
    invitationDays: invitationDaysField,
    standardUsersCreate: standardUsersCreateField,
    requireTwoStep: requireTwoStepField.optional(),
  })
  .strict();

/** The Sign-in save's reply (D-2): the group as stored, with its version, and what changed, in field order. */
export const settingsSignInReply = z.object({ signIn: signInGroupReply, changes: z.array(settingChangeReply).max(4) }).strict();
export type SettingsSignInReply = z.infer<typeof settingsSignInReply>;

/** What a save did to a secret (D-9, D-11): the page's status line and the log's detail name only this. */
export const SECRET_CHANGES = ["saved", "replaced", "removed"] as const;
export type SecretChange = (typeof SECRET_CHANGES)[number];

/** What a saved mail server password is tied to (story 1.18, D-8). */
type SmtpPasswordOwner = Pick<SmtpServerDetails, "host" | "port" | "user">;

/**
 * The associated data a saved secret is encrypted with (D-9): the setting's own name, so a ciphertext
 * cannot stand in for another value. The email key's also names its service (story 1.17, spec 1), so one
 * service's key never decrypts as the other's; it cannot be made without one. The service is the checked
 * input's when a key is saved and the stored group's when it is read. The mail server's password names its
 * host, port and user name in the same way (story 1.18, D-8), as JSON, so that no two different servers or
 * users give the same text.
 */
export function secretAssociatedData(name: "google_maps_key"): string;
export function secretAssociatedData(name: "email_service_key", service: HttpEmailService): string;
export function secretAssociatedData(name: "email_smtp_password", server: SmtpPasswordOwner): string;
export function secretAssociatedData(name: SecretSettingName, owner?: HttpEmailService | SmtpPasswordOwner): string {
  if (owner === undefined) return `settings:${name}`;
  return `settings:${name}:${typeof owner === "string" ? owner : JSON.stringify([owner.host, owner.port, owner.user])}`;
}

/** A secret's change as a save answers it (D-2, D-14): the secret and what was done, nothing of the key. */
export const secretChangeReply = z.object({ setting: z.enum(SECRET_SETTING_NAMES), change: z.enum(SECRET_CHANGES) }).strict();
export type SecretSettingChange = z.infer<typeof secretChangeReply>;

/**
 * The Maps save's input (spec 5; D-2, D-9): the page's account, the version the page read and the
 * Google Maps key, trimmed then 20 to 200 visible ASCII characters with no spaces, or null to remove
 * the saved key.
 */
export const settingsMapsInput = z
  .object({ accountId: accountIdField, version: settingsVersionField, googleMapsKey: mapsKeyField.nullable() })
  .strict();

/**
 * What `GET /api/v1/maps/google-key` answers a signed-in person (version 6 story 2.7, E07-REQ-01, 06): that no Google
 * Maps key is saved, the saved key, or that the saved one cannot be read. Nothing of who saved it, when, or why it
 * cannot be read. It is the one reply that holds a saved secret.
 */
export const mapsGoogleKeyReply = z.discriminatedUnion("state", [
  z.object({ state: z.literal("none") }).strict(),
  z.object({ state: z.literal("ready"), key: z.string().min(1) }).strict(),
  z.object({ state: z.literal("unreadable") }).strict(),
]);
export type MapsGoogleKeyReply = z.infer<typeof mapsGoogleKeyReply>;

/**
 * The Maps save's reply (D-2, D-10): the group as stored, with its version and the key's state only
 * (its last 4 characters, who saved it and when), and what changed: saved, replaced or removed.
 */
export const settingsMapsReply = z.object({ maps: mapsGroupReply, changes: z.array(secretChangeReply).max(1) }).strict();
export type SettingsMapsReply = z.infer<typeof settingsMapsReply>;

/**
 * The Email save's input (story 1.17, spec 1; D-1, D-2, D-13): the page's account, the version the page
 * read, and off alone, or a service with its sender and, unless the saved key is to be kept, its key. A
 * sender or a key sent with off is refused rather than dropped. For `smtp` (story 1.18): the sender, the
 * four details and, unless the saved password is to be kept, the password, which cannot be the user name. A
 * field of another choice is refused. One object, not a union, so the route's declaration sees the
 * `accountId` it binds.
 */
export const settingsEmailInput = z
  .object({
    accountId: accountIdField,
    version: settingsVersionField,
    service: emailServiceField,
    sender: emailSenderField.optional(),
    key: emailServiceKeyField.optional(),
    host: smtpHostField.optional(),
    port: smtpPortField.optional(),
    encryption: smtpEncryptionField.optional(),
    user: smtpUserField.optional(),
    password: smtpPasswordField.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    const off = value.service === "off";
    const smtp = value.service === "smtp";
    const refuse = (field: string) => context.addIssue({ code: "custom", path: [field] });
    if (off !== (value.sender === undefined)) refuse("sender");
    for (const field of ["host", "port", "encryption", "user"] as const) if (smtp === (value[field] === undefined)) refuse(field);
    if ((off || smtp) && value.key !== undefined) refuse("key");
    if (value.password !== undefined && (!smtp || (value.user !== undefined && smtpPasswordIsUser(value.password, value.user)))) refuse("password");
  });

/** The most changes one Email save makes: the five values, and the group's two secrets. */
const EMAIL_CHANGES_MAX = 7;

/**
 * The Email save's reply (story 1.17, spec 1; story 1.18): the group as stored and what changed, in this
 * order: the service, the sender, the server, the encryption, the user name, a secret removed, the one
 * saved. The router checks it after the save is committed, so it must take every save's changes.
 */
export const settingsEmailReply = z
  .object({ email: emailGroupReply, changes: z.array(z.union([settingChangeReply, secretChangeReply])).max(EMAIL_CHANGES_MAX) })
  .strict();
export type SettingsEmailReply = z.infer<typeof settingsEmailReply>;

/** The test message's input (story 1.17, spec 2): the page's account and the version the page read. No recipient is ever taken. */
export const settingsEmailTestInput = z.object({ accountId: accountIdField, version: settingsVersionField }).strict();

/** The steps an outcome can be answered with, where it has any; for every other outcome the step is null. */
const TEST_REPLY_STEPS: Partial<Record<EmailSendOutcome, readonly (SmtpStep | SmtpLimit | null)[]>> = {
  refused: [...SMTP_STEPS, null],
  timed_out: SMTP_LIMITS,
  connection_lost: ["secure", null],
};

/**
 * The test message's reply (story 1.17, spec 2; D-3; story 1.18, D-9): the outcome; the service's status,
 * null when none was received; where a mail server refused, which time limit ran out, or `secure` for a
 * connection lost while securing (no sign-in was sent), null for every other outcome and for the HTTP
 * services; the service's own words, cleaned, for a refusal that had some, null for a mail server's that came
 * before encryption; the administrator's email it went to; and the group as stored after the outcome was
 * recorded. When the installation object stopped during the send, only the outcome (`unconfirmed`) is known
 * and the rest is null.
 */
export const settingsEmailTestReply = z
  .object({
    outcome: z.enum(EMAIL_SEND_OUTCOMES),
    status: z.number().int().nullable(),
    step: z.enum([...SMTP_STEPS, ...SMTP_LIMITS]).nullable(),
    words: z.string().refine((value) => characterCount(value) <= EMAIL_SERVICE_WORDS_MAX).nullable(),
    recipient: z.string().nullable(),
    email: emailGroupReply.nullable(),
  })
  .strict()
  .refine(({ outcome, step }) => (TEST_REPLY_STEPS[outcome] ?? [null]).includes(step), { path: ["step"] });
export type SettingsEmailTestReply = z.infer<typeof settingsEmailTestReply>;

/**
 * The agent-access save's input (story 1.19, build 2; D-15, D-17): the page's account, the version the
 * page read, whether agents may connect and the longest lifetime of a token in whole days (1 to 365).
 */
export const settingsAgentAccessInput = z
  .object({ accountId: accountIdField, version: settingsVersionField, enabled: agentAccessEnabledField, maxDays: accessTokenMaxDaysField })
  .strict();

/**
 * The agent-access save's reply: the group as stored; what changed, the switch first; and how many tokens a
 * lower lifetime made expire sooner and at once. The counts have no upper bound, since a reply is checked after
 * its work is committed.
 */
export const settingsAgentAccessReply = z
  .object({
    agentAccess: agentAccessGroupReply,
    changes: z.array(settingChangeReply).max(2),
    shortened: z.number().int().min(0),
    expired: z.number().int().min(0),
  })
  .strict();
export type SettingsAgentAccessReply = z.infer<typeof settingsAgentAccessReply>;
