import { z } from "zod";

// Account administration (story 1.9, D-3, D-4), written once for the browser and the server
// (standing rule 6). An administrator reads every account, changes one's installation role, and
// deactivates or reactivates one; each change carries the version the page read (standing rule 1),
// which every change of the account's name, role or active state raises by one (D-3). The page's own account is `accountId` (the page
// binding, story 1.8's D-9); the person acted on is `userId`, so the two cannot be confused.

/** An account's identifier, as the session read answers it (story 1.6's field; `shared/routes.ts` re-exports it). */
export const accountIdField = z.string().min(1).max(100);

/** An installation role (FR-68): one per account. */
export const INSTALLATION_ROLES = ["administrator", "standard"] as const;
export type InstallationRole = (typeof INSTALLATION_ROLES)[number];

/** An installation role as a route takes and answers it: nothing else. */
export const installationRole = z.enum(INSTALLATION_ROLES);

/** An account's version (D-3): 1 for a new account, raised by one on every change of name, role or active state. */
export const accountVersionField = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

/** One account as the read and each change answer it (D-4). */
export const accountEntry = z
  .object({ id: accountIdField, name: z.string(), email: z.string(), role: installationRole, active: z.boolean(), version: accountVersionField })
  .strict();

/** The accounts read (D-4): every account, deactivated included, sorted by name (story 1.7's collator), then email. */
export const accountsReply = z.object({ accounts: z.array(accountEntry) }).strict();

/** A role change (D-4): the page's account, the person, the new role and the version the page read. */
export const accountRoleInput = z
  .object({ accountId: accountIdField, userId: accountIdField, role: installationRole, version: accountVersionField })
  .strict();

/**
 * A deactivation or reactivation (D-4): the page's account, the person and the version the page read.
 * Both routes take the same input.
 */
export const accountStateInput = z.object({ accountId: accountIdField, userId: accountIdField, version: accountVersionField }).strict();

export type AccountEntry = z.infer<typeof accountEntry>;
export type AccountsReply = z.infer<typeof accountsReply>;
