import { z } from "zod";
import { isShowableName, projectIdField } from "./projects";
import { normaliseName, trimmedText } from "./setup";
import { signInPasswordField } from "./signin";

// Personal access tokens' values and rules (story 1.19), written once for the pages and the server
// (standing rule 6). Each build adds what it uses: build 2 the bounds of a token's lifetime and the
// agent-access setting where nothing is saved; build 3 a token's form, what Create accepts (D-16), and
// what the list, Create and Revoke answer; build 8 the form and age of an operation identifier (D-13). It
// imports none of `accounts.ts`, `settings.ts` and `routes.ts`, which may import it.
//
// A reply is checked after its work is committed, so no bound in one refuses what the store can answer:
// a name by the activity log's wider bound, a list by none.

/** An account's identifier, as the session read answers it (story 1.6's `accountIdField`); `accounts.ts` imports this file. */
const tokenAccountField = z.string().min(1).max(100);

/** The shortest and longest lifetime an installation may allow a token, in whole days (D-17, CG-03). */
export const ACCESS_TOKEN_DAYS_MIN = 1;
export const ACCESS_TOKEN_DAYS_MAX = 365;

/** The longest lifetime of a token as an administrator sets it: whole days, 1 to 365 (D-17). */
export const accessTokenMaxDaysField = z.number().int().min(ACCESS_TOKEN_DAYS_MIN).max(ACCESS_TOKEN_DAYS_MAX);

/** The agent-access setting with no saved row: off, and the longest lifetime there is (D-15). */
export const DEFAULT_AGENT_ACCESS = { enabled: false, maxDays: ACCESS_TOKEN_DAYS_MAX } as const;

/** A token's form (CG-06): this prefix and 32 random bytes as base64url without padding, 43 characters. */
export const ACCESS_TOKEN_PREFIX = "ssat_";
export const ACCESS_TOKEN_PATTERN = /^ssat_[A-Za-z0-9_-]{43}$/;

/** The lifetime Create starts at, in days, where the installation's maximum allows it (CG-02, D-16). */
export const ACCESS_TOKEN_DAYS_DEFAULT = 90;
/** The most active tokens one person may have (CG-13). */
export const ACCESS_TOKENS_ACTIVE_MAX = 10;
/** The most projects one token may be limited to (D-16). */
export const ACCESS_TOKEN_PROJECTS_MAX = 200;
/** How long a token that has ended stays listed, in days (CG-07). */
export const ACCESS_TOKEN_LISTED_DAYS = 30;

/** What a token may do (CG-01): read, or also prepare changes. */
export const ACCESS_TOKEN_KINDS = ["read", "draft"] as const;
export type AccessTokenKind = (typeof ACCESS_TOKEN_KINDS)[number];

/** Where it may do it: every project of its owner, or the chosen ones. A chosen list that becomes empty means no project, never all (D-15). */
export const ACCESS_TOKEN_REACHES = ["all", "chosen"] as const;
export type AccessTokenReach = (typeof ACCESS_TOKEN_REACHES)[number];

export const ACCESS_TOKEN_STATES = ["active", "expired", "revoked"] as const;

/** Why a token was revoked: its owner, an administrator, or what ends all of an account's tokens (D-3). */
export const ACCESS_TOKEN_REVOKED_REASONS = ["owner", "administrator", "deactivated", "reset_link", "recovery_code"] as const;
export type AccessTokenRevokedReason = (typeof ACCESS_TOKEN_REVOKED_REASONS)[number];

export const ACCESS_TOKEN_NAME_MAX = 80;
/**
 * What a token's name may not hold (D-16, and the rulings on the first questions of builds 3, 4 and 4b, the last of
 * which closes the rule, but for a token's own prefix, refused below). A double quote,
 * straight or curly, or a mark drawn like one, with which a name could seem to end its own quotation in Activity.
 * Single quotes, apostrophes and guillemets are not among them; nor are combining marks, but for one on a space, below.
 */
const DOUBLE_QUOTE_LIKE = /["\u201C-\u201F\u2033\u2034\u2036\u2037\u2057\u02BA\u02DD\u02EE\u02F5\u02F6\u05F4\u275D\u275E\u2760\u2E42\u3003\u301D-\u301F\uFF02\u{1F676}-\u{1F678}]/u;
/**
 * And a hidden or blank character, with which two names could look the same or a name disguise an entry: any of
 * Unicode's format characters (category Cf; those that change the direction of text are among them, and so is the
 * joiner inside some emoji); any other that Unicode says to ignore where it is not supported, but for U+FE0F, below;
 * the blank braille pattern, the null notehead and two blank hieroglyphs; and any white space but the space.
 */
const HIDDEN_OR_BLANK = /[\p{Cf}\u2800\u{1D159}\u{13441}\u{13442}]|(?!\uFE0F)\p{Default_Ignorable_Code_Point}|(?! )\p{White_Space}/u;
/** U+FE0F, which many emoji need and which shows nothing itself, anywhere but directly after an emoji or a keycap's character. */
const STRAY_EMOJI_SIGN = /(?<![\p{Extended_Pictographic}\p{Emoji_Presentation}0-9#*])\uFE0F/u;
/** A combining mark on a space, where it stands alone and may be drawn like a quote. */
const MARK_ON_SPACE = / \p{M}/u;
const REFUSED_IN_NAME = [DOUBLE_QUOTE_LIKE, HIDDEN_OR_BLANK, STRAY_EMOJI_SIGN, MARK_ON_SPACE];

/**
 * A token's name (D-16): 1 to 80 characters after trimming, by a project name's rules, without double quotes or
 * hidden characters, as above, and without a token's prefix anywhere: a token pasted here would be stored, and shown
 * to others (the ruling on build 9's first question). Spaces in a row, which a page shows as one, are made one after
 * the trimming and before the count. Asked when a token is made: a name already stored is not asked again.
 */
export const accessTokenNameField = z
  .string()
  .transform((name) => normaliseName(name).replace(/ {2,}/g, " "))
  .pipe(trimmedText(ACCESS_TOKEN_NAME_MAX))
  .refine((name) => isShowableName(name) && !name.includes(ACCESS_TOKEN_PREFIX) && !REFUSED_IN_NAME.some((refused) => refused.test(name)));

/** The greatest length of a token's name in a reply: the activity log's bound (`ACTIVITY_NAME_MAX`), so 80 characters of any kind fit however they are counted. */
export const ACCESS_TOKEN_NAME_BOUND = 200;
/** The greatest length of a project's name in a reply and in the log: 120 characters of any kind fit, also counted in UTF-16 units. */
export const ACCESS_TOKEN_PROJECT_NAME_BOUND = 240;

/** The projects Create takes (D-16): all of the person's, or 1 to 200 different ones. */
export const accessTokenProjectsField = z.union([
  z.literal("all"),
  z
    .array(projectIdField)
    .min(1)
    .max(ACCESS_TOKEN_PROJECTS_MAX)
    .refine((ids) => new Set(ids).size === ids.length),
]);

/** The days Create takes: any number, so that 0, 1.5 and too many reach the rule that answers with the maximum (`token_expiry`). */
export const accessTokenDaysField = z.number();

/** Creating a token (D-2, D-16): the page's account, the name, the kind, the projects, the days until it expires and the current password. */
export const accessTokenCreateInput = z
  .object({
    accountId: tokenAccountField,
    name: accessTokenNameField,
    kind: z.enum(ACCESS_TOKEN_KINDS),
    projects: accessTokenProjectsField,
    expiresInDays: accessTokenDaysField,
    currentPassword: signInPasswordField,
  })
  .strict();

/** A token's identifier as a request names it: any short text, since an unknown one is not found. */
export const accessTokenIdField = z.string().min(1).max(100);

/** Revoking one's own token: the page's account and the token's identifier. */
export const accessTokenRevokeInput = z.object({ accountId: tokenAccountField, tokenId: accessTokenIdField }).strict();

/** A project a token may be limited to, or is. */
export const accessTokenProject = z.object({ id: projectIdField, name: z.string().max(ACCESS_TOKEN_PROJECT_NAME_BOUND) }).strict();

/**
 * One token as a list shows it, never the token or its hash. `projects` are the chosen ones its owner is
 * still a member of, none for a token of every project; `expiryLowered` says that a lower maximum moved its
 * expiry; `reason` is null unless it was revoked. Times are UTC, ISO 8601.
 */
export const accessTokenEntry = z
  .object({
    id: accessTokenIdField,
    name: z.string().max(ACCESS_TOKEN_NAME_BOUND),
    kind: z.enum(ACCESS_TOKEN_KINDS),
    reach: z.enum(ACCESS_TOKEN_REACHES),
    projects: z.array(accessTokenProject),
    createdAt: z.iso.datetime(),
    expiresAt: z.iso.datetime(),
    expiryLowered: z.boolean(),
    lastUsedAt: z.iso.datetime().nullable(),
    state: z.enum(ACCESS_TOKEN_STATES),
    reason: z.enum(ACCESS_TOKEN_REVOKED_REASONS).nullable(),
  })
  .strict();

/**
 * The person's tokens, newest first, ended ones for 30 days, and whose they are, so that a page never shows them for
 * another account (the ruling of 2026-12-22); with what the Create panel needs: whether agent access is
 * on, the longest and the starting lifetime, the addresses to give to an agent (D-20) and the projects the person is
 * a member of.
 */
export const accessTokensReply = z
  .object({
    accountId: tokenAccountField,
    enabled: z.boolean(),
    maxDays: accessTokenMaxDaysField,
    defaultDays: accessTokenMaxDaysField,
    apiAddress: z.string(),
    mcpAddress: z.string().nullable(),
    projects: z.array(accessTokenProject),
    tokens: z.array(accessTokenEntry),
  })
  .strict();

/** What creating a token confirms: the token, in this reply alone, and its entry in the list. */
export const accessTokenCreateReply = z.object({ token: z.string().regex(ACCESS_TOKEN_PATTERN), entry: accessTokenEntry }).strict();

/** What revoking a token confirms: its entry as it is now. */
export const accessTokenRevokeReply = z.object({ entry: accessTokenEntry }).strict();

export type AccessTokenProject = z.infer<typeof accessTokenProject>;
export type AccessTokenEntry = z.infer<typeof accessTokenEntry>;
export type AccessTokensReply = z.infer<typeof accessTokensReply>;

// An operation identifier (build 8; D-13): with it, a change an agent asks for twice is made once. The agent makes a
// new one for each change and sends the same one again when it got no answer. It is the UTC time at which it was made,
// to the second, a dot, and 8 to 64 letters, digits, `-` or `_` of the agent's own: `2026-12-19T14:05:00Z.4fQ9c1xT`.
// It is stored, so the agent's own part may not hold `ssat_` anywhere: a token with its prefix is refused. One
// written without it is not recognised.

/** The field of every draft change's input that carries it. */
export const OPERATION_ID_FIELD = "operationId";
/** How far ahead of the server's clock its time may be. */
export const OPERATION_ID_AHEAD_MS = 5 * 60_000;
/** How old it may be, and how long after its time the change's result is kept. */
export const OPERATION_ID_KEPT_MS = 24 * 60 * 60_000;

const OPERATION_ID_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})Z\.[A-Za-z0-9_-]{8,64}$/;

/** The time an identifier names, in milliseconds, or null when it has another form or names no real date and time. */
export function operationIdTime(identifier: string): number | null {
  const written = OPERATION_ID_PATTERN.exec(identifier)?.[1];
  if (written === undefined) return null;
  const time = Date.parse(`${written}Z`);
  // 30 February would be read as a day in March, and hour 24 as the next day: neither is written back the same.
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(`${written}.`) ? time : null;
}

/**
 * The one schema of that field: a draft change declared without it, or with another, is refused when `routes.ts`
 * loads. Optional, because a signed-in person's request carries none: that a token's has it and a session's has not
 * is the router's check. An identifier that holds a token's prefix is refused here alone: the two functions beside it read
 * only its time.
 */
export const operationIdField = z
  .string()
  .refine((identifier) => operationIdTime(identifier) !== null && !identifier.includes(ACCESS_TOKEN_PREFIX))
  .optional();

export type OperationIdAge = "ok" | "operation_from_future" | "operation_expired";

/** An identifier's age at `now`, in milliseconds. Exactly 5 minutes ahead and exactly 24 hours old are accepted. */
export function operationIdAge(identifier: string, now: number): OperationIdAge {
  const time = operationIdTime(identifier);
  if (time === null) throw new Error("An operation identifier of another form has no age.");
  if (time - now > OPERATION_ID_AHEAD_MS) return "operation_from_future";
  return now - time > OPERATION_ID_KEPT_MS ? "operation_expired" : "ok";
}
