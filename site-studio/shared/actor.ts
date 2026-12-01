import { z } from "zod";

// The actor of an action (story 1.8, D-8; FR-69): the signed-in account, its name as it was at the
// time, and how it acted. The access gate supplies it from the live session (server/installation/
// gate.ts); it is never read from a request body (architecture section 10). `via` is null for a
// signed-in person; story 1.19 widens it to a token's id and name.

export const actorSchema = z
  .object({
    accountId: z.string(),
    name: z.string(),
    via: z.null(),
  })
  .strict();

export type Actor = z.infer<typeof actorSchema>;
