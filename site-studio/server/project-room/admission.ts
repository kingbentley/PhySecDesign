import { z } from "zod";
import { actorSchema } from "../../shared/actor";
import { memberRole, projectIdField, WORK_SCOPE_STATES } from "../../shared/projects";

// What the installation answers for an admitted request to one project, and what the entry passes to
// that project's room in the same request (story 2.1; AD-12, step 4). The access gate made the decision
// in the step that answered this; the room trusts it and asks nothing again. The room is found by this
// record's own `project.id` (`projectRoom` in server/api/handlers.ts), so a decision about one project
// cannot be used on another's room.
//
// It carries no session and no token, so neither reaches a room.

/** The project's first work scope as the installation holds it: what a room fills itself with. */
export const firstScope = z
  .object({
    id: projectIdField,
    name: z.string().min(1),
    state: z.enum(WORK_SCOPE_STATES),
    startedBy: z.string().min(1),
    startedByName: z.string(),
    /** UTC, milliseconds since the epoch. */
    startedAt: z.number().int(),
  })
  .strict();

export const projectAdmission = z
  .object({
    /** The project the gate decided on, with its name as the installation holds it. */
    project: z.object({ id: projectIdField, name: z.string() }).strict(),
    /** Who asked, from the gate, never from the request's body. */
    actor: actorSchema,
    /** The effective role the gate found: `editor` for an administrator's session (FR-68). */
    membership: memberRole,
    scope: firstScope,
  })
  .strict();

export type FirstScope = z.infer<typeof firstScope>;
export type ProjectAdmission = z.infer<typeof projectAdmission>;
