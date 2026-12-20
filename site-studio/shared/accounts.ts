import { z } from "zod";
import { accessTokenEntry, accessTokenIdField } from "./accessTokens";
import { memberRole, projectIdField } from "./projects";
import { emailField, personNameField } from "./setup";

// Account administration (story 1.9, D-3, D-4), written once for the browser and the server
// (standing rule 6). An administrator reads every account, changes one's installation role, and
// deactivates or reactivates one; each change carries the version the page read (standing rule 1),
// which every change of the account's name, role or active state raises by one (D-3). The page's own account is `accountId` (the page
// binding, story 1.8's D-9); the person acted on is `userId`, so the two cannot be confused.
//
// Story 1.10 (D-2, D-3, D-4): the accounts read becomes the Users read. Each of its entries is the
// bare entry with two-step, last sign-in and the number of projects; the reply adds the live
// invitations, the number of active administrators and, per list, whether more than
// USERS_READ_LIMIT exist. `accountDetail` answers one account's entry with its memberships. The
// changes keep answering the bare entry.
//
// Story 1.10 (D-10, D-11, D-12, D-16) adds three changes, each answering the bare entry: the
// administrator's rename and email change carry the version the page read (an email change raises
// it too, D-12); sign out everywhere carries none.
//
// Story 1.11 (D-10, D-11, D-19): each live invitation in the Users read carries its public link id;
// the read adds the unused password reset links (only those of active accounts), at most
// USERS_READ_LIMIT by expiry, with a truncation flag; the detail adds the account's own unused reset
// link, or null. A link id is never derived from a secret, and no secret or hash is ever answered.
//
// Story 1.11, spec 3 (D-3, D-13, D-15, D-19): each entry in the Users read and the detail adds
// `twoStepRequired`, whether an administrator requires two-step verification for the account. Two
// changes answer the detail entry: the two-step reset (the page's account and the person, no version)
// and the requirement (the person, the value and the version the page read, which it raises).
//
// Story 1.16 (D-3, D-13): each entry of the Users read and the detail adds `twoStepRequiredEffective`,
// required in effect by the account's flag or the installation's setting "require two-step
// verification for everyone"; each live invitation adds it (the setting's value); the Users read and
// the detail add `requireTwoStepForEveryone`. `twoStepRequired` keeps its meaning: the account's own flag.
//
// Story 1.19 (build 4b, D-18): each entry of the Users read and the detail adds `activeTokens`; the detail adds
// the person's access tokens, as their own list shows them, and whether agent access is on; and an administrator
// may end one of them. Never a token or its hash.

/** An account's identifier, as the session read answers it (story 1.6's field; `shared/routes.ts` re-exports it). */
export const accountIdField = z.string().min(1).max(100);

/** An installation role (FR-68): one per account. */
export const INSTALLATION_ROLES = ["administrator", "standard"] as const;
export type InstallationRole = (typeof INSTALLATION_ROLES)[number];

/** An installation role as a route takes and answers it: nothing else. */
export const installationRole = z.enum(INSTALLATION_ROLES);

/** An account's version (D-3): 1 for a new account, raised by one on every change of name, email (story 1.10, D-12), role or active state. */
export const accountVersionField = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

/** One account as the read and each change answer it (D-4). */
export const accountEntry = z
  .object({ id: accountIdField, name: z.string(), email: z.string(), role: installationRole, active: z.boolean(), version: accountVersionField })
  .strict();

/** The most accounts, live invitations and unused reset links one Users read answers (story 1.10, D-4; story 1.11, D-11). */
export const USERS_READ_LIMIT = 2000;

/**
 * One account as the Users read and the detail answer it (story 1.10, D-2): the bare entry, whether
 * two-step verification is on, whether an administrator requires it (story 1.11, D-19), the last
 * sign-in (UTC, ISO 8601; null before the first, D-3), the number of projects it is a member of
 * with a role, and the number of its active access tokens (story 1.19).
 */
export const usersReadEntry = accountEntry
  .extend({
    twoStep: z.boolean(),
    twoStepRequired: z.boolean(),
    // Story 1.16 (D-3): required in effect, by the account's own flag or the installation's setting.
    twoStepRequiredEffective: z.boolean(),
    lastSignedInAt: z.iso.datetime().nullable(),
    projectCount: z.number().int().min(0),
    // Story 1.19 (build 4b): its access tokens that are neither ended nor past their expiry, whether or not agent access is on.
    activeTokens: z.number().int().min(0),
  })
  .strict();

/**
 * One live invitation (not expired, not cancelled) as the Users read answers it (story 1.10, D-2):
 * `invitedBy` is the inviter's name stored when it was sent (story 1.8's D-8); `projectCount` the
 * projects it adds on acceptance; `linkId` its public link id, by which it is cancelled (story 1.11,
 * D-10, D-11). Never the secret or its hash.
 */
export const usersReadInvitation = z
  .object({
    linkId: z.string(),
    email: z.string(),
    name: z.string(),
    role: installationRole,
    expiresAt: z.iso.datetime(),
    invitedBy: z.string(),
    projectCount: z.number().int().min(0),
    // Story 1.16 (D-3, D-13): whether the account it makes will be required to use two-step verification (the setting).
    twoStepRequiredEffective: z.boolean(),
  })
  .strict();

/**
 * One unused password reset link as the Users read answers it (story 1.11, D-11): its public link id,
 * the account it is for (`userId`, with that account's current name and email), the issuer's name
 * stored at issue, or null for an emailed link (story 1.17, D-9), and its expiry. Never the secret or
 * its hash.
 */
export const usersReadResetLink = z
  .object({
    linkId: z.string(),
    userId: accountIdField,
    name: z.string(),
    email: z.string(),
    issuedBy: z.string().nullable(),
    expiresAt: z.iso.datetime(),
  })
  .strict();

/**
 * An account's own unused reset link, as its detail answers it (story 1.11, D-19): its link id and expiry.
 * Story 1.17 (D-28): who issued it, by their name at issue, or null for an emailed link.
 */
export const accountResetLinkEntry = z.object({ linkId: z.string(), expiresAt: z.iso.datetime(), issuedBy: z.string().nullable() }).strict();

/**
 * The accounts read (story 1.9's D-4, extended by story 1.10's D-2 and D-4): at most
 * USERS_READ_LIMIT accounts, deactivated included, chosen as the first by name and then email in
 * SQLite's order (`COLLATE NOCASE`, which folds ASCII letters only, so beyond the cap an account
 * whose name starts with an accented letter may be cut before an ASCII one), then sorted by name
 * (story 1.7's collator), then email; at most USERS_READ_LIMIT live invitations, by email; how many
 * active administrators there are among all accounts; and, per list, whether more exist. Story 1.11
 * (D-11) adds at most USERS_READ_LIMIT unused reset links of active accounts, by expiry, and whether
 * more exist.
 */
export const accountsReply = z
  .object({
    accounts: z.array(usersReadEntry),
    invitations: z.array(usersReadInvitation),
    resetLinks: z.array(usersReadResetLink),
    activeAdministrators: z.number().int().min(0),
    // Story 1.16 (D-3): whether two-step verification is required for everyone (the installation's setting).
    requireTwoStepForEveryone: z.boolean(),
    accountsTruncated: z.boolean(),
    invitationsTruncated: z.boolean(),
    resetLinksTruncated: z.boolean(),
  })
  .strict();

/** The detail read (story 1.10, D-2): the person. */
export const accountDetailInput = z.object({ userId: accountIdField }).strict();

/** One membership as the detail answers it: the project and the account's role there. */
export const accountDetailProject = z.object({ id: projectIdField, name: z.string(), role: memberRole }).strict();

/**
 * The detail read's reply: the Users read's entry with each project the account is a member of, sorted
 * by name (story 1.7's collator), the account's unused reset link, or null (story 1.11, D-19), and its
 * access tokens (story 1.19).
 */
export const accountDetailReply = usersReadEntry
  .extend({
    projects: z.array(accountDetailProject),
    resetLink: accountResetLinkEntry.nullable(),
    // Story 1.16 (D-3, D-10): whether two-step verification is required for everyone, for the detail's Settings note.
    requireTwoStepForEveryone: z.boolean(),
    // Story 1.19 (build 4b): the person's tokens as their own list has them, newest first, ended ones for 30 days;
    // and whether agent access is on, since none of them works while it is off.
    accessTokens: z.array(accessTokenEntry),
    agentAccessEnabled: z.boolean(),
  })
  .strict();

/** A role change (D-4): the page's account, the person, the new role and the version the page read. */
export const accountRoleInput = z
  .object({ accountId: accountIdField, userId: accountIdField, role: installationRole, version: accountVersionField })
  .strict();

/**
 * A deactivation or reactivation (D-4): the page's account, the person and the version the page read.
 * Both routes take the same input.
 */
export const accountStateInput = z.object({ accountId: accountIdField, userId: accountIdField, version: accountVersionField }).strict();

/** The administrator's rename (story 1.10, D-10): the page's account, the person, the new name and the version the page read. */
export const accountRenameInput = z
  .object({ accountId: accountIdField, userId: accountIdField, name: personNameField, version: accountVersionField })
  .strict();

/**
 * The administrator's email change (story 1.10, D-11): the page's account, the person, the new email
 * (set-up's field: trimmed and lower-cased, story 1.3's D-15) and the version the page read.
 */
export const accountEmailInput = z
  .object({ accountId: accountIdField, userId: accountIdField, email: emailField, version: accountVersionField })
  .strict();

/** The administrator's sign out everywhere (story 1.10, D-16): the page's account and the person; no version. */
export const accountSignOutInput = z.object({ accountId: accountIdField, userId: accountIdField }).strict();

/** Resetting an account's two-step verification (story 1.11, D-13): the page's account and the person; no version (D-3). */
export const accountTwoStepResetInput = z.object({ accountId: accountIdField, userId: accountIdField }).strict();

/**
 * Requiring two-step verification for an account, or removing the requirement (story 1.11, D-15):
 * the page's account, the person, the value and the version the page read (D-3).
 */
export const accountTwoStepRequireInput = z
  .object({ accountId: accountIdField, userId: accountIdField, required: z.boolean(), version: accountVersionField })
  .strict();

/** Ending one of an account's access tokens (story 1.19, build 4b): the page's account, the person and the token's id; no version. */
export const accountTokenRevokeInput = z.object({ accountId: accountIdField, userId: accountIdField, tokenId: accessTokenIdField }).strict();

export type AccountEntry = z.infer<typeof accountEntry>;
export type AccountsReply = z.infer<typeof accountsReply>;
export type UsersReadEntry = z.infer<typeof usersReadEntry>;
export type UsersReadInvitation = z.infer<typeof usersReadInvitation>;
export type UsersReadResetLink = z.infer<typeof usersReadResetLink>;
export type AccountResetLinkEntry = z.infer<typeof accountResetLinkEntry>;
export type AccountDetailReply = z.infer<typeof accountDetailReply>;
