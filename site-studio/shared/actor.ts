import { z } from "zod";

// The actor of an action (story 1.8, D-8; FR-69): the signed-in account, its name as it was at the
// time, and how it acted. The access gate supplies it from the live session (server/installation/
// gate.ts); it is never read from a request body (architecture section 10). `via` is null for a
// signed-in person, and an access token's id and name for an agent (story 1.19): the account is then
// the token's owner.

export const actorSchema = z
  .object({
    accountId: z.string(),
    name: z.string(),
    via: z.object({ tokenId: z.string(), tokenName: z.string() }).strict().nullable(),
  })
  .strict();

export type Actor = z.infer<typeof actorSchema>;

/**
 * A recorded `via` as the stores write it (story 1.8, PR 19 review round 1): null for a signed-in
 * person, otherwise the JSON text of the token's id and name (story 1.19).
 */
export function viaText(via: Actor["via"]): string | null {
  return via === null ? null : JSON.stringify(via);
}
