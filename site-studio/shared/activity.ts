import { z } from "zod";
import { accountIdField, INSTALLATION_ROLES } from "./accounts";
import {
  ACCESS_TOKEN_KINDS,
  ACCESS_TOKEN_NAME_BOUND,
  ACCESS_TOKEN_PROJECT_NAME_BOUND,
  ACCESS_TOKEN_PROJECTS_MAX,
  ACCESS_TOKEN_REVOKED_REASONS,
  accessTokenMaxDaysField,
  type AccessTokenKind,
  type AccessTokenRevokedReason,
} from "./accessTokens";
import { MEMBERSHIP_ROLES } from "./projects";
import {
  agentAccessEnabledField,
  installationNameValue,
  invitationDaysField,
  publicAddressValue,
  requireTwoStepField,
  SECRET_CHANGES,
  SECRET_SETTING_LABELS,
  SECRET_SETTING_NAMES,
  sessionIdleMinutesField,
  SETTING_LABELS,
  settingValueWords,
  standardUsersCreateField,
  type SettingName,
  type SettingValues,
} from "./settings";
import { emailSenderValue, emailServiceField, smtpEncryptionField, smtpServerValue, smtpUserValue, storedEmailServiceValue } from "./email";

// The activity log's shared rules and words (story 1.14, spec 1; D-1, D-4, D-6, D-7, D-8, D-10),
// written once for the server, the Activity page and the CSV export (standing rule 6). The log
// itself, its tables and its one writer and reader are in `server/installation/activityLog.ts`.
//
// - ACTIVITY_KINDS: the 31 kinds of `wording.md`, story 1.15's two settings kinds (D-11) and story
//   1.17's emailed reset link, owner's notice not sent and message limit (D-15); each has a detail schema (`ACTIVITY_DETAILS`), strict and bounded as D-1 says, so a request's free
//   text cannot reach the log: only names, emails, roles, project names, counts, times, fixed
//   choices and flags, a setting's value as the save stored it (story 1.15's D-11), and an access token's id.
// - ACTIVITY_GROUPS: D-7's seven groups the Kind filter offers, each with its kinds, and story 1.15's
//   eighth, Settings (D-11); story 1.19's ninth, Access tokens (D-18), with its four kinds.
// - FAILURE_REASONS: the reasons a failure entry counts (D-3, D-12), by event.
// - `marksOf`: D-7's two marks. Failed by kind; Administrative change by the detail flag
//   `viaAdministration` (every entry made through an administrator-only route, and, since story
//   1.15's D-11, a project created by an administrator), set-up's completion and the administrator
//   recovery code's issue and use.
// - `activityEntry`: an entry as the read answers it, with a failure entry's account rows; an entry
//   whose kind or detail this version does not know is answered as kind `unknown` with no detail (D-8).
// - `activityVia`: the token an agent acted with (story 1.19, D-19): its id and name, in an entry's actor.
// - `activityReadInput` and `activityReadReply`: the read route's query string and reply (D-8).
// - `describeEntry`: an entry's Who, What and Detail cells in `wording.md`'s exact text (D-10).
//
// "Address" alone is an email address; a machine's address is always the network address.

/** The 31 kinds of `wording.md`, in its order, with story 1.17's beside the links, then story 1.15's two (its `wording.md`, D-11). */
export const ACTIVITY_KINDS = [
  "signed_in",
  "signed_out",
  "signed_out_elsewhere",
  "signed_out_everywhere",
  "signin_failed",
  "admin_recovery_failed",
  "password_changed",
  "password_reset",
  "recovery_codes_renewed",
  "two_step_on",
  "two_step_off",
  "two_step_reset",
  "two_step_required",
  "two_step_not_required",
  "invitation_issued",
  "invitation_accepted",
  "invitation_cancelled",
  "reset_link_issued",
  "reset_link_cancelled",
  // Story 1.17 (D-15): a reset link sent by email, an owner's notice that was not sent, and a message
  // limit reached, at most once an hour for each.
  "reset_link_emailed",
  "reset_notice_not_sent",
  "email_limit_reached",
  "setup_completed",
  "name_changed",
  "email_changed",
  "role_changed",
  "account_deactivated",
  "account_reactivated",
  "project_created",
  "member_added",
  "member_role_changed",
  "member_removed",
  "admin_recovery_issued",
  "admin_recovery_used",
  // Story 1.15 (D-11): one entry per changed setting, and a secret's save, replacement or removal.
  "setting_changed",
  "setting_secret_changed",
  // Story 1.19 (D-18): one entry for each token made, revoked, expired, or expiring sooner after a lower
  // longest lifetime, with no part of the token.
  "token_created",
  "token_revoked",
  "token_expired",
  "token_shortened",
] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** The kind an entry is answered as when this version does not know its kind or detail (D-8). */
export const UNKNOWN_KIND = "unknown";

/**
 * D-7's seven groups, in the Kind filter's order, each with its label (`wording.md`) and its kinds,
 * story 1.15's eighth, Settings (D-11), and story 1.19's ninth, Access tokens, the filter's last choice (D-18).
 */
export const ACTIVITY_GROUPS = [
  { id: "sign_ins", label: "Sign-ins and sign-outs", kinds: ["signed_in", "signed_out", "signed_out_elsewhere", "signed_out_everywhere"] },
  { id: "failed_sign_ins", label: "Failed sign-ins", kinds: ["signin_failed"] },
  {
    id: "credentials",
    label: "Passwords and two-step verification",
    kinds: [
      "password_changed",
      "password_reset",
      "recovery_codes_renewed",
      "two_step_on",
      "two_step_off",
      "two_step_reset",
      "two_step_required",
      "two_step_not_required",
    ],
  },
  {
    id: "links",
    label: "Invitations and reset links",
    kinds: [
      "invitation_issued",
      "invitation_accepted",
      "invitation_cancelled",
      "reset_link_issued",
      "reset_link_cancelled",
      "reset_link_emailed",
      "reset_notice_not_sent",
      "email_limit_reached",
    ],
  },
  {
    id: "accounts",
    label: "Accounts and roles",
    kinds: ["setup_completed", "name_changed", "email_changed", "role_changed", "account_deactivated", "account_reactivated"],
  },
  { id: "projects", label: "Projects and members", kinds: ["project_created", "member_added", "member_role_changed", "member_removed"] },
  { id: "admin_recovery", label: "Administrator recovery", kinds: ["admin_recovery_failed", "admin_recovery_issued", "admin_recovery_used"] },
  { id: "settings", label: "Settings", kinds: ["setting_changed", "setting_secret_changed"] },
  { id: "access_tokens", label: "Access tokens", kinds: ["token_created", "token_revoked", "token_expired", "token_shortened"] },
] as const satisfies readonly { id: string; label: string; kinds: readonly ActivityKind[] }[];

export type ActivityGroupId = (typeof ACTIVITY_GROUPS)[number]["id"];

export const ACTIVITY_GROUP_IDS = ACTIVITY_GROUPS.map((group) => group.id) as [ActivityGroupId, ...ActivityGroupId[]];

/** The group a kind belongs to (D-7): each kind is in exactly one. */
export function groupOf(kind: ActivityKind): ActivityGroupId {
  const group = ACTIVITY_GROUPS.find((candidate) => (candidate.kinds as readonly ActivityKind[]).includes(kind));
  if (!group) throw new Error("An activity kind has no group.");
  return group.id;
}

/** The two events a failure entry records (D-4): a failed sign-in and a failed administrator recovery. */
export const FAILURE_EVENTS = ["signin", "admin_recovery"] as const;
export type FailureEvent = (typeof FAILURE_EVENTS)[number];

/** `wording.md`'s failure reasons, by event, in the order a failure's Detail lists them. */
export const FAILURE_REASONS = [
  { event: "signin", reason: "wrong_password", label: "wrong password" },
  { event: "signin", reason: "unknown_address", label: "unknown address" },
  { event: "signin", reason: "deactivated", label: "deactivated account" },
  { event: "signin", reason: "wrong_code", label: "wrong two-step code" },
  { event: "signin", reason: "wrong_recovery_code", label: "wrong recovery code" },
  { event: "signin", reason: "wait", label: "refused while waiting" },
  // SCRUM-345: a correct password on an account with two-step verification whose second step never completed. No comma, since the Detail joins reasons with commas.
  { event: "signin", reason: "second_step_not_completed", label: "second step not completed after a correct password" },
  { event: "admin_recovery", reason: "wrong_code", label: "wrong administrator recovery code" },
  { event: "admin_recovery", reason: "wait", label: "refused while waiting" },
] as const satisfies readonly { event: FailureEvent; reason: string; label: string }[];

export type FailureReason<E extends FailureEvent = FailureEvent> = Extract<(typeof FAILURE_REASONS)[number], { event: E }>["reason"];

/** The kind of each event's failure entries. */
export const FAILURE_KIND_OF_EVENT = { signin: "signin_failed", admin_recovery: "admin_recovery_failed" } as const satisfies Record<FailureEvent, ActivityKind>;

/** The most accounts a failure entry names in its account rows (D-4); failures on accounts beyond them are counted, not named. */
export const FAILURE_ACCOUNTS_MAX = 20;

/** The most entries one read answers (D-8), and the number it answers when none is asked for. */
export const ACTIVITY_READ_MAX = 500;
export const ACTIVITY_READ_DEFAULT = 100;

// D-1's bounds on what a detail, and an entry's names, may hold: each at least as wide as the inputs
// that produce it already allow.
export const ACTIVITY_NAME_MAX = 200;
export const ACTIVITY_EMAIL_MAX = 320;
export const ACTIVITY_PROJECT_NAME_MAX = 120;
export const ACTIVITY_PROJECTS_MAX = 200;
/** A network address key (D-5): an IPv4 address, an IPv6 /64 prefix or `unknown`. */
export const ACTIVITY_NETWORK_ADDRESS_MAX = 64;

/** The network address key of a request with no readable client address (`server/api/clientAddress.ts`). */
export const UNKNOWN_NETWORK_ADDRESS = "unknown";

/** How the page and the export word that key (wording.md, Who and Export; D-5), written once here. */
export const NETWORK_ADDRESS_NOT_KNOWN = "Network address not known";

const nameText = z.string().max(ACTIVITY_NAME_MAX);
const emailText = z.string().max(ACTIVITY_EMAIL_MAX);
const projectNameText = z.string().max(ACTIVITY_PROJECT_NAME_MAX);
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const time = z.iso.datetime();
const installationRoleValue = z.enum(INSTALLATION_ROLES);
const memberRoleValue = z.enum(MEMBERSHIP_ROLES);
const tokenIdText = z.string().max(100);
/** D-7: set on an entry made through an administrator-only route. */
const viaAdministration = z.literal(true).optional();

export const networkAddressField = z.string().min(1).max(ACTIVITY_NETWORK_ADDRESS_MAX);

const signinReasons = z
  .object({
    wrong_password: count.optional(),
    unknown_address: count.optional(),
    deactivated: count.optional(),
    wrong_code: count.optional(),
    wrong_recovery_code: count.optional(),
    wait: count.optional(),
    second_step_not_completed: count.optional(),
  })
  .strict();

const adminRecoveryReasons = z.object({ wrong_code: count.optional(), wait: count.optional() }).strict();

const none = z.object({}).strict();
const administrative = z.object({ viaAdministration }).strict();

/**
 * One changed setting (story 1.15, D-11): its earlier and new value, each typed by the setting. A
 * name is bounded as set-up's; an address takes set-up's loose rule, never the strict one, so
 * correcting a stored `http:` address can be logged; the period and the invitation life take their
 * bounds; creation and two-step for everyone (story 1.16, D-11) are flags; the email service is one of
 * its choices and the sender an email address or none (story 1.17, D-15); a mail server's host and port,
 * encryption and user name take their own rules, or none, and only an earlier service may be `unknown`
 * (story 1.18, D-14); agent access is a flag and the longest token lifetime takes its bounds (story 1.19). No secret is ever a `setting_changed`. Every settings entry is made through an administrator-only route, so
 * `viaAdministration` is required (the Administrative change mark).
 */
const settingChange = <S extends SettingName>(setting: S, value: z.ZodType<SettingValues[S]>, earlier = value) =>
  z.object({ setting: z.literal(setting), from: earlier, to: value, viaAdministration: z.literal(true) }).strict();

const settingChanged = z.discriminatedUnion("setting", [
  settingChange("installation_name", installationNameValue),
  settingChange("public_address", publicAddressValue),
  settingChange("session_idle_minutes", sessionIdleMinutesField),
  settingChange("invitation_days", invitationDaysField),
  settingChange("standard_users_create", standardUsersCreateField),
  settingChange("require_two_step", requireTwoStepField),
  settingChange("email_service", emailServiceField, storedEmailServiceValue),
  settingChange("email_sender", emailSenderValue),
  settingChange("email_smtp_server", smtpServerValue.nullable()),
  settingChange("email_smtp_encryption", smtpEncryptionField.nullable()),
  settingChange("email_smtp_user", smtpUserValue.nullable()),
  settingChange("agent_access", agentAccessEnabledField),
  settingChange("agent_access_max_days", accessTokenMaxDaysField),
]);

/** A secret's save, replacement or removal (story 1.15, D-11): nothing of the key or password, not a key's last 4 characters. */
const settingSecretChanged = z.object({ setting: z.enum(SECRET_SETTING_NAMES), change: z.enum(SECRET_CHANGES), viaAdministration: z.literal(true) }).strict();

/** The message limits (story 1.17, D-6, D-15), each with its Detail (`wording.md`). */
const EMAIL_LIMIT_WORDS = {
  address: '10 "Forgot password" requests an hour from this network address.',
  account: "3 reset messages an hour to this account.",
  installation: "100 messages an hour from this installation.",
  more_addresses: 'More network addresses reached the "Forgot password" limit.',
} as const;
export type EmailLimit = keyof typeof EMAIL_LIMIT_WORDS;
const EMAIL_LIMITS = Object.keys(EMAIL_LIMIT_WORDS) as [EmailLimit, ...EmailLimit[]];

/** Each kind's detail (D-1): strict, bounded, and only what `describeEntry` words, but for an access token's id, which is shown nowhere. */
export const ACTIVITY_DETAILS = {
  signed_in: z.object({ method: z.enum(["password", "password_and_code", "password_and_recovery_code"]) }).strict(),
  signed_out: none,
  signed_out_elsewhere: z.object({ sessionsEnded: z.boolean() }).strict(),
  signed_out_everywhere: z.object({ sessionsEnded: z.boolean(), viaAdministration }).strict(),
  // `otherAccounts` counts failed attempts on accounts beyond the named ones, not accounts (D-4; the
  // whole-story review's #4): Detail words it "‹n› more failures on other accounts".
  signin_failed: z.object({ reasons: signinReasons, otherAccounts: count }).strict(),
  admin_recovery_failed: z.object({ reasons: adminRecoveryReasons }).strict(),
  password_changed: z.object({ sessionsEnded: z.boolean(), resetLinkCancelled: z.boolean() }).strict(),
  // Story 1.17 (D-9): an emailed link has no issuer.
  password_reset: z.union([z.object({ issuerName: nameText }).strict(), z.object({ emailed: z.literal(true) }).strict()]),
  recovery_codes_renewed: none,
  two_step_on: none,
  two_step_off: none,
  two_step_reset: administrative,
  two_step_required: administrative,
  two_step_not_required: administrative,
  invitation_issued: z
    .object({
      email: emailText,
      role: installationRoleValue,
      projects: z.array(z.object({ name: projectNameText, role: memberRoleValue }).strict()).max(ACTIVITY_PROJECTS_MAX),
      expiresAt: time,
      replaced: z.boolean(),
      viaAdministration,
    })
    .strict(),
  invitation_accepted: z.object({ role: installationRoleValue, inviterName: nameText, projectsAdded: count }).strict(),
  invitation_cancelled: z.object({ email: emailText, viaAdministration }).strict(),
  reset_link_issued: z.object({ expiresAt: time, viaAdministration }).strict(),
  reset_link_cancelled: administrative,
  // `confirmed` is false when the service did not say that it accepted the message, which may have arrived.
  // `issuedLinkCancelled` is present, true, only when its acceptance cancelled an administrator's unused link (D-33).
  reset_link_emailed: z.object({ expiresAt: time, confirmed: z.boolean(), issuedLinkCancelled: z.literal(true).optional() }).strict(),
  // Story 1.17 (D-8): nothing of the notice; the account is the subject and the issuing administrator the
  // actor, as for a notice's limit entry, so it is marked as made through Administration.
  reset_notice_not_sent: z.object({ viaAdministration: z.literal(true) }).strict(),
  email_limit_reached: z.object({ limit: z.enum(EMAIL_LIMITS), viaAdministration }).strict(),
  setup_completed: z.object({ installationName: nameText }).strict(),
  name_changed: z.object({ from: nameText, to: nameText, viaAdministration }).strict(),
  email_changed: z
    .object({ from: emailText, to: emailText, sessionsEnded: z.boolean(), resetLinkCancelled: z.boolean(), viaAdministration })
    .strict(),
  role_changed: z
    .object({
      from: installationRoleValue,
      to: installationRoleValue,
      sentLinksCancelled: z.boolean(),
      resetLinkCancelled: z.boolean(),
      viaAdministration,
    })
    .strict(),
  account_deactivated: z
    .object({ sessionsEnded: z.boolean(), resetLinkCancelled: z.boolean(), sentLinksCancelled: z.boolean(), viaAdministration })
    .strict(),
  account_reactivated: administrative,
  // Story 1.15 (spec 4; D-8, D-11): an administrator's creation is marked; a standard user's is not,
  // and says the creator became its Editor. Never both.
  project_created: z.union([administrative, z.object({ creatorMadeEditor: z.literal(true) }).strict()]),
  member_added: z.object({ role: memberRoleValue, viaAdministration }).strict(),
  member_role_changed: z.object({ from: memberRoleValue, to: memberRoleValue, viaAdministration }).strict(),
  member_removed: z.object({ role: memberRoleValue, viaAdministration }).strict(),
  admin_recovery_issued: z.object({ expiresAt: time, email: emailText.optional() }).strict(),
  // `resetLinkCancelled` is present, true, only when the use cancelled a live reset link (story 1.14's
  // whole-story review, #5); entries written before it have none and read as before.
  admin_recovery_used: z.object({ twoStepReset: z.boolean(), resetLinkCancelled: z.literal(true).optional() }).strict(),
  setting_changed: settingChanged,
  setting_secret_changed: settingSecretChanged,
  // Story 1.19 (D-18): the token by its id and name, never a part of it. The id tells apart two tokens of one name,
  // as `via` names an agent's; entries written before it was stored have none and read as before.
  // `projects` are the chosen ones' names.
  token_created: z
    .object({
      tokenId: tokenIdText.optional(),
      name: nameText,
      tokenKind: z.enum(ACCESS_TOKEN_KINDS),
      projects: z.union([z.literal("all"), z.array(z.string().max(ACCESS_TOKEN_PROJECT_NAME_BOUND)).min(1).max(ACCESS_TOKEN_PROJECTS_MAX)]),
      expiresAt: time,
    })
    .strict(),
  token_revoked: z.object({ tokenId: tokenIdText.optional(), name: nameText, reason: z.enum(ACCESS_TOKEN_REVOKED_REASONS), viaAdministration }).strict(),
  token_expired: z.object({ tokenId: tokenIdText.optional(), name: nameText, expiresAt: time, maximumLowered: z.literal(true).optional(), viaAdministration }).strict(),
  token_shortened: z.object({ tokenId: tokenIdText.optional(), name: nameText, from: time, to: time, viaAdministration }).strict(),
} as const satisfies Record<ActivityKind, z.ZodType>;

export type ActivityDetails = { [K in ActivityKind]: z.infer<(typeof ACTIVITY_DETAILS)[K]> };

/**
 * Who acted (D-6): an account, the host, the holder of a reset link or recovery code, a network address (D-4's
 * failures, and story 1.17's "Forgot password"), or the installation itself (story 1.19, D-18: a token's expiry).
 */
export const ACTOR_KINDS = ["account", "host", "link_holder", "code_holder", "network", "installation"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

/** An actor kind a later version writes and this one does not know: its entry is answered as kind `unknown` (D-8). */
export const UNKNOWN_ACTOR_KIND = "unknown";

/**
 * The access token an agent's entry was made with (story 1.19, D-19): its id and its name at the time. The log
 * parses its stored text (`viaText` in actor.ts) with it, and answers null for a text it refuses.
 */
export const activityVia = z.object({ tokenId: tokenIdText, tokenName: z.string().max(ACCESS_TOKEN_NAME_BOUND) }).strict();

export const activityActor = z
  .object({
    kind: z.union([z.enum(ACTOR_KINDS), z.literal(UNKNOWN_ACTOR_KIND)]),
    id: z.string().max(100).nullable(),
    name: nameText.nullable(),
    email: emailText.nullable(),
    via: activityVia.nullable(),
  })
  .strict();

export const activityPerson = z.object({ id: z.string().max(100), name: nameText, email: emailText }).strict();
export const activityProject = z.object({ id: z.string().max(100), name: projectNameText }).strict();
/** One account a failure entry names (D-4): its name and email at the time and its failures. */
export const activityAccountTried = activityPerson.extend({ count: z.number().int().min(1) }).strict();

const entryBase = z
  .object({
    id: z.number().int().min(1),
    /** The entry's first time, UTC, ISO 8601. */
    at: time,
    /** The last time a failure entry was raised; equal to `at` on every other entry. */
    lastAt: time,
    kind: z.union([z.enum(ACTIVITY_KINDS), z.literal(UNKNOWN_KIND)]),
    actor: activityActor,
    subject: activityPerson.nullable(),
    project: activityProject.nullable(),
    networkAddress: networkAddressField.nullable(),
    count: z.number().int().min(1),
    detail: z.record(z.string(), z.unknown()).nullable(),
    accounts: z.array(activityAccountTried).max(FAILURE_ACCOUNTS_MAX),
  })
  .strict();

type EntryBase = Omit<z.infer<typeof entryBase>, "kind" | "detail">;
export type KnownActivityEntry = { [K in ActivityKind]: EntryBase & { kind: K; detail: ActivityDetails[K] } }[ActivityKind];
export type UnknownActivityEntry = EntryBase & { kind: typeof UNKNOWN_KIND; detail: null };
export type ActivityEntry = KnownActivityEntry | UnknownActivityEntry;

/** True for one of this version's kinds. */
export function isActivityKind(value: unknown): value is ActivityKind {
  return (ACTIVITY_KINDS as readonly unknown[]).includes(value);
}

/**
 * An entry as the read answers it (D-8): a known kind with its kind's detail, or kind `unknown` with
 * no detail.
 */
export const activityEntry = entryBase.superRefine((entry, context) => {
  if (entry.kind === UNKNOWN_KIND) {
    if (entry.detail !== null) context.addIssue({ code: "custom", path: ["detail"], message: "An unknown entry has no detail." });
    return;
  }
  if (!ACTIVITY_DETAILS[entry.kind].safeParse(entry.detail).success) {
    context.addIssue({ code: "custom", path: ["detail"], message: "The detail does not match its kind." });
  }
}) as unknown as z.ZodType<ActivityEntry>;

/** The read's cursor (D-8): `‹at›.‹id›` of the last entry answered; the next answer reads only older entries. */
export const ACTIVITY_CURSOR_PATTERN = /^(\d{1,16})\.(\d{1,16})$/;
export const activityCursorField = z
  .string()
  .regex(ACTIVITY_CURSOR_PATTERN)
  .refine((text) => parseActivityCursor(text) !== null);

/** The cursor's time and id, or null for text that is not one. */
export function parseActivityCursor(text: string): { at: number; id: number } | null {
  const match = ACTIVITY_CURSOR_PATTERN.exec(text);
  if (!match) return null;
  const at = Number(match[1]);
  const id = Number(match[2]);
  return Number.isSafeInteger(at) && Number.isSafeInteger(id) ? { at, id } : null;
}

/** The cursor after an entry. */
export function activityCursor(at: number, id: number): string {
  return `${at}.${id}`;
}

/** A filter's time: ISO 8601, not before 1970 (the log's times are milliseconds since then). */
const filterTime = time.refine((text) => Date.parse(text) >= 0);

const limitField = z
  .string()
  .regex(/^\d{1,4}$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(ACTIVITY_READ_MAX));

/**
 * The read's query string (D-8): the person (an account id: the actor, the subject or an account a
 * failure entry names), the group, agents' entries alone (`true`, or absent for all; story 1.19,
 * D-19), the first time's range (`from` inclusive, `to` exclusive, ISO 8601), the cursor and the
 * number of entries, 1 to 500 (100 when absent). `from` not before `to` is refused, naming `to`.
 */
export const activityReadInput = z
  .object({
    person: accountIdField.optional(),
    group: z.enum(ACTIVITY_GROUP_IDS).optional(),
    agents: z
      .literal("true")
      .transform(() => true as const)
      .optional(),
    from: filterTime.optional(),
    to: filterTime.optional(),
    before: activityCursorField.optional(),
    limit: limitField.optional().default(ACTIVITY_READ_DEFAULT),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.from !== undefined && input.to !== undefined && Date.parse(input.from) >= Date.parse(input.to)) {
      context.addIssue({ code: "custom", path: ["to"], message: "To must be after From." });
    }
  });

export type ActivityReadInput = z.infer<typeof activityReadInput>;

/** The read's reply (D-8): entries newest first by first time, then id, and the cursor for older ones, or null. */
export const activityReadReply = z
  .object({
    entries: z.array(activityEntry).max(ACTIVITY_READ_MAX),
    next: activityCursorField.nullable(),
  })
  .strict();

export type ActivityReadReply = z.infer<typeof activityReadReply>;

/** D-7's marks. */
export const ACTIVITY_MARKS = ["failed", "administrative"] as const;
export type ActivityMark = (typeof ACTIVITY_MARKS)[number];

/** The marks' labels (`wording.md`). */
export const ACTIVITY_MARK_LABELS: Record<ActivityMark, string> = { failed: "Failed", administrative: "Administrative change" };

const FAILED_KINDS: readonly string[] = ["signin_failed", "admin_recovery_failed"];
const ALWAYS_ADMINISTRATIVE_KINDS: readonly string[] = ["setup_completed", "admin_recovery_issued", "admin_recovery_used"];

/**
 * An entry's marks (D-7): Failed for a failure entry; Administrative change for an entry made
 * through an administrator-only route (its detail's `viaAdministration`), set-up's completion and
 * the administrator recovery code's issue and use. An unknown entry has none.
 */
export function marksOf(entry: Pick<ActivityEntry, "kind" | "detail">): ActivityMark[] {
  const marks: ActivityMark[] = [];
  if (FAILED_KINDS.includes(entry.kind)) marks.push("failed");
  const flagged = entry.detail !== null && (entry.detail as { viaAdministration?: unknown }).viaAdministration === true;
  if (flagged || ALWAYS_ADMINISTRATIVE_KINDS.includes(entry.kind)) marks.push("administrative");
  return marks;
}

/** Each kind's What cell (`wording.md`). */
export const ACTIVITY_WHAT: Record<ActivityKind | typeof UNKNOWN_KIND, string> = {
  signed_in: "Signed in",
  signed_out: "Signed out",
  signed_out_elsewhere: "Signed out everywhere else",
  signed_out_everywhere: "Signed out everywhere",
  signin_failed: "Failed sign-in",
  admin_recovery_failed: "Failed administrator recovery",
  password_changed: "Password changed",
  password_reset: "Password reset with a reset link",
  recovery_codes_renewed: "Recovery codes renewed",
  two_step_on: "Two-step verification turned on",
  two_step_off: "Two-step verification turned off",
  two_step_reset: "Two-step verification reset",
  two_step_required: "Two-step verification required",
  two_step_not_required: "Two-step verification no longer required",
  invitation_issued: "Invitation issued",
  invitation_accepted: "Invitation accepted",
  invitation_cancelled: "Invitation cancelled",
  reset_link_issued: "Reset link issued",
  reset_link_cancelled: "Reset link cancelled",
  reset_link_emailed: "Reset link emailed",
  reset_notice_not_sent: "Reset notice not sent",
  email_limit_reached: "Message limit reached",
  setup_completed: "Set-up completed",
  name_changed: "Name changed",
  email_changed: "Email changed",
  role_changed: "Installation role changed",
  account_deactivated: "Account deactivated",
  account_reactivated: "Account reactivated",
  project_created: "Project created",
  member_added: "Member added",
  member_role_changed: "Project role changed",
  member_removed: "Member removed",
  admin_recovery_issued: "Administrator recovery code issued",
  admin_recovery_used: "Administrator access recovered",
  setting_changed: "Setting changed",
  setting_secret_changed: "Secret setting changed",
  token_created: "Access token created",
  token_revoked: "Access token revoked",
  token_expired: "Access token expired",
  token_shortened: "Access token expires sooner",
  unknown: "Unknown entry",
};

/** The role words stories 1.10 and 1.12 show. */
const ROLE_WORDS: Record<string, string> = { administrator: "Administrator", standard: "Standard user", editor: "Editor", viewer: "Viewer" };

function roleWord(role: string): string {
  return ROLE_WORDS[role] ?? role;
}

/** What a token may do, and why it was revoked (story 1.19, its wording.md); nothing is said of its owner's own doing. */
const TOKEN_KIND_WORDS: Record<AccessTokenKind, string> = { read: "Read only", draft: "Read and draft" };
const TOKEN_REVOKED_WORDS: Record<AccessTokenRevokedReason, string | null> = {
  owner: null,
  administrator: "Revoked by an administrator.",
  deactivated: "The account was deactivated.",
  reset_link: "A password reset link was used.",
  recovery_code: "An administrator recovery code was used.",
};

/** ‹account›: the subject as "‹name› (‹email›)", each at the time. */
function accountText(person: { name: string; email: string } | null): string {
  return person ? `${person.name} (${person.email})` : "";
}

/** ‹network›: where an entry came from, or nothing when it records no network address. */
function networkSentence(address: string | null): string[] {
  if (address === null) return [];
  return [address === UNKNOWN_NETWORK_ADDRESS ? "From a network address not known." : `From ${address}.`];
}

/** ‹attempts›: only when the count is above 1. */
function attemptsSentence(entry: Pick<ActivityEntry, "count" | "lastAt">, formatTime: (iso: string) => string): string[] {
  return entry.count > 1 ? [`${entry.count} attempts, the last at ${formatTime(entry.lastAt)}.`] : [];
}

/** "‹n› failed: ‹reason› ×‹count›, …." in the reasons table's order, only those above 0. */
function failedSentence(event: FailureEvent, total: number, reasons: Record<string, number | undefined>): string {
  const parts = FAILURE_REASONS.filter((row) => row.event === event)
    .map((row) => [row.label, reasons[row.reason] ?? 0] as const)
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${label} ×${n}`);
  return `${total} failed: ${parts.join(", ")}.`;
}

/** Who acted (D-6, D-12, D-4), without the agent. */
function actorWords(entry: ActivityEntry): string {
  switch (entry.actor.kind) {
    case "account":
      return entry.actor.name ?? "";
    case "host":
      return "The host (administrator recovery command)";
    case "link_holder":
      return "Holder of a reset link";
    case "code_holder":
      return "Holder of an administrator recovery code";
    case "installation":
      return "This installation";
    case "network":
      if (entry.networkAddress === null) return "Many network addresses";
      return entry.networkAddress === UNKNOWN_NETWORK_ADDRESS ? NETWORK_ADDRESS_NOT_KNOWN : entry.networkAddress;
    case UNKNOWN_ACTOR_KIND:
      return entry.actor.name ?? "";
  }
}

/** The Detail cell's sentences for a known entry (`wording.md`). */
function detailSentences(entry: KnownActivityEntry, formatTime: (iso: string) => string): string[] {
  const account = accountText(entry.subject);
  const project = entry.project?.name ?? "";
  switch (entry.kind) {
    case "signed_in": {
      const how = {
        password: "With a password.",
        password_and_code: "With a password and a two-step code.",
        password_and_recovery_code: "With a password and a recovery code.",
      }[entry.detail.method];
      return [how, ...networkSentence(entry.networkAddress)];
    }
    case "signed_out":
      return ["This browser's session ended."];
    case "signed_out_elsewhere":
      return [entry.detail.sessionsEnded ? "Every other session of this account ended." : "No other session was live."];
    case "signed_out_everywhere":
      return [`Account: ${account}.`, entry.detail.sessionsEnded ? "Every session ended." : "No session was live."];
    case "signin_failed": {
      const named = entry.accounts.map((tried) => `${tried.name} (${tried.email}) ×${tried.count}`);
      const others = entry.detail.otherAccounts;
      // A count of failed attempts on accounts beyond the named ones, not of accounts (D-4): wording.md's
      // amendment of 2026-12-10 (the whole-story review's #4, Kevin's), which also gives the singular.
      const othersText = others === 1 ? "and 1 more failure on another account" : `and ${others} more failures on other accounts`;
      let tried: string;
      if (named.length === 0 && others === 0) tried = "Accounts tried: none.";
      else tried = `Accounts tried: ${[named.join(", "), others > 0 ? othersText : ""].filter(Boolean).join("; ")}.`;
      return [failedSentence("signin", entry.count, entry.detail.reasons), tried, ...attemptsSentence(entry, formatTime)];
    }
    case "admin_recovery_failed":
      return [failedSentence("admin_recovery", entry.count, entry.detail.reasons), ...attemptsSentence(entry, formatTime)];
    case "password_changed":
      return [
        entry.detail.sessionsEnded ? "Other sessions ended." : "No other session was live.",
        ...(entry.detail.resetLinkCancelled ? ["The unused reset link was cancelled."] : []),
      ];
    case "password_reset":
      return [
        `Account: ${account}.`,
        "emailed" in entry.detail ? "Used an emailed reset link." : `Link issued by ${entry.detail.issuerName}.`,
        "Every session ended.",
        ...networkSentence(entry.networkAddress),
      ];
    case "recovery_codes_renewed":
      return ["The earlier recovery codes no longer work."];
    case "two_step_on":
    case "two_step_off":
      return [];
    case "two_step_reset":
      return [`Account: ${account}.`, "Set-up is offered at their next sign-in."];
    case "two_step_required":
    case "two_step_not_required":
    case "reset_link_cancelled":
    case "account_reactivated":
      return [`Account: ${account}.`];
    case "invitation_issued": {
      const projects = entry.detail.projects.map((invited) => `${invited.name} (${roleWord(invited.role)})`);
      return [
        `To ${entry.detail.email} as ${roleWord(entry.detail.role)}.`,
        projects.length > 0 ? `Projects: ${projects.join(", ")}.` : "Projects: none.",
        `Expires ${formatTime(entry.detail.expiresAt)}.`,
        ...(entry.detail.replaced ? ["It replaces the earlier invitation to this email."] : []),
      ];
    }
    case "invitation_accepted": {
      const added = entry.detail.projectsAdded;
      return [
        `Account created as ${roleWord(entry.detail.role)}, invited by ${entry.detail.inviterName}.`,
        added === 0 ? "Added to no project." : added === 1 ? "Added to 1 project." : `Added to ${added} projects.`,
        "Signed in.",
        ...networkSentence(entry.networkAddress),
      ];
    }
    case "invitation_cancelled":
      return [`To ${entry.detail.email}.`];
    case "reset_link_issued":
      return [`Account: ${account}.`, `Expires ${formatTime(entry.detail.expiresAt)}.`];
    case "reset_link_emailed":
      return [
        `Account: ${account}.`,
        "Asked for on the sign-in page.",
        `Expires ${formatTime(entry.detail.expiresAt)}.`,
        ...(entry.detail.issuedLinkCancelled ? ["The earlier unused reset link was cancelled."] : []),
        ...(entry.detail.confirmed ? [] : ["The email service did not confirm the message."]),
      ];
    case "reset_notice_not_sent":
      return [`Account: ${account}.`, "The email telling the account's owner that an administrator issued a reset link was not sent or not confirmed."];
    case "email_limit_reached":
      return [...(entry.detail.limit === "account" ? [`Account: ${account}.`] : []), EMAIL_LIMIT_WORDS[entry.detail.limit]];
    case "setup_completed":
      return [
        `Installation ${entry.detail.installationName} created.`,
        `First administrator: ${entry.actor.name ?? ""} (${entry.actor.email ?? ""}).`,
        ...networkSentence(entry.networkAddress),
      ];
    case "name_changed":
      return [...(entry.detail.viaAdministration ? [`Account: ${account}.`] : []), `From ${entry.detail.from} to ${entry.detail.to}.`];
    case "email_changed":
      return [
        `Account: ${entry.subject?.name ?? ""}.`,
        `From ${entry.detail.from} to ${entry.detail.to}.`,
        ...(entry.detail.sessionsEnded ? ["Every session ended."] : []),
        ...(entry.detail.resetLinkCancelled ? ["Their unused reset link was cancelled."] : []),
      ];
    case "role_changed":
      return [
        `Account: ${account}.`,
        `From ${roleWord(entry.detail.from)} to ${roleWord(entry.detail.to)}.`,
        ...(entry.detail.sentLinksCancelled ? ["Invitations and reset links they sent were cancelled."] : []),
        ...(entry.detail.resetLinkCancelled ? ["Their unused reset link was cancelled."] : []),
      ];
    case "account_deactivated":
      return [
        `Account: ${account}.`,
        ...(entry.detail.sessionsEnded ? ["Every session ended."] : []),
        ...(entry.detail.resetLinkCancelled ? ["Their unused reset link was cancelled."] : []),
        ...(entry.detail.sentLinksCancelled ? ["Invitations and reset links they sent were cancelled."] : []),
      ];
    case "project_created":
      // Story 1.15 (its wording.md, Activity): a standard user's creation names the Editor it made.
      return [`Project: ${project}.`, ...("creatorMadeEditor" in entry.detail ? ["The creator became its Editor."] : [])];
    case "member_added":
      return [`Project: ${project}.`, `Account: ${account}, as ${roleWord(entry.detail.role)}.`];
    case "member_role_changed":
      return [`Project: ${project}.`, `Account: ${account}.`, `From ${roleWord(entry.detail.from)} to ${roleWord(entry.detail.to)}.`];
    case "member_removed":
      return [`Project: ${project}.`, `Account: ${account}, who was ${roleWord(entry.detail.role)}.`];
    case "admin_recovery_issued": {
      const forWhom = entry.subject ? `For ${account}.` : `For ${entry.detail.email ?? ""}, which is not an active administrator.`;
      return [forWhom, `Expires ${formatTime(entry.detail.expiresAt)}.`, "Recorded when the installation first saw the code."];
    }
    case "admin_recovery_used":
      return [
        `Account: ${account}.`,
        "Password set.",
        ...(entry.detail.twoStepReset ? ["Two-step verification reset."] : []),
        "Every session ended.",
        ...(entry.detail.resetLinkCancelled ? ["Their unused reset link was cancelled."] : []),
        ...networkSentence(entry.networkAddress),
      ];
    // Story 1.15 (D-11; its wording.md, Activity).
    case "setting_changed": {
      const { setting, from, to } = entry.detail;
      const words = (value: SettingValues[typeof setting]) => settingValueWords(setting, value);
      return [`${SETTING_LABELS[setting]}: from ${words(from)} to ${words(to)}.`];
    }
    case "setting_secret_changed":
      return [`${SECRET_SETTING_LABELS[entry.detail.setting]} ${entry.detail.change}.`];
    // Story 1.19 (D-18; its wording.md, Activity).
    case "token_created": {
      const { name, tokenKind, projects, expiresAt } = entry.detail;
      return [
        `"${name}", ${TOKEN_KIND_WORDS[tokenKind]}.`,
        `Projects: ${projects === "all" ? "all of their projects" : projects.join(", ")}.`,
        `Expires ${formatTime(expiresAt)}.`,
      ];
    }
    case "token_revoked": {
      const why = TOKEN_REVOKED_WORDS[entry.detail.reason];
      return [`Account: ${account}.`, `"${entry.detail.name}".`, ...(why === null ? [] : [why])];
    }
    case "token_expired":
      return [
        `Account: ${account}.`,
        `"${entry.detail.name}".`,
        `It expired on ${formatTime(entry.detail.expiresAt)}.`,
        ...(entry.detail.maximumLowered ? ["The longest lifetime was lowered."] : []),
      ];
    case "token_shortened": {
      const { name, from, to } = entry.detail;
      return [`Account: ${account}.`, `"${name}".`, `From ${formatTime(from)} to ${formatTime(to)}.`, "The longest lifetime was lowered."];
    }
  }
}

/** The Who cell: who acted, and the name of the access token when an agent did (story 1.19, D-19). */
function whoOf(entry: ActivityEntry): string {
  const { via } = entry.actor;
  return via === null ? actorWords(entry) : `${actorWords(entry)} via agent ${via.tokenName}`;
}

/**
 * An entry's Who, What and Detail cells (D-10), in `wording.md`'s exact text, used by the page and
 * the export alike. Times inside the detail are formatted by the caller's `formatTime` (D-19: the
 * page's local time, the export's UTC), given an ISO 8601 instant.
 */
export function describeEntry(entry: ActivityEntry, formatTime: (iso: string) => string): { who: string; what: string; detail: string } {
  const who = whoOf(entry);
  if (entry.kind === UNKNOWN_KIND) return { who, what: ACTIVITY_WHAT.unknown, detail: "Recorded by a later version of the software." };
  return { who, what: ACTIVITY_WHAT[entry.kind], detail: detailSentences(entry, formatTime).join(" ") };
}
