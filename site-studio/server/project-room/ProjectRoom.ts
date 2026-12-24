import { z } from "zod";
import type { Env } from "../env";
import { ObjectBase, OperationRefusal, type ObjectOp } from "../objects/ObjectBase";
import { projectAdmission, type ProjectAdmission } from "./admission";
import { ProjectItems, type ProjectContents } from "./projectItems";

// The project room: one per project (AD-2), reached only for the project the access gate decided on.
// From story 2.1 it holds the project's own records: its work scope, its buildings and its floors
// (projectItems.ts). Every operation is registered through `admittedOp`: its input carries the gate's
// decision, passed in the same request (admission.ts), and the room fills itself before the operation
// runs when this is its first admitted request, whichever operation that is. No operation restores or
// replaces a work scope (standing rule 9).

/** `readProject`'s input: the gate's decision alone. */
export const readProjectInput = z.object({ admission: projectAdmission }).strict();

export class ProjectRoom extends ObjectBase<Env> {
  protected readonly objectKind = "project-room";
  private readonly items: ProjectItems;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.items = new ProjectItems(ctx.storage);

    // What opening the project shows. Its only write is the first filling, which happens once, so it may
    // be retried after a bare reset.
    this.ops.set("readProject", this.admittedOp(readProjectInput, (): ProjectContents => this.items.read()));
  }

  /** Whether this object is the one the entry finds for the project. */
  private isRoomOf(projectId: string): boolean {
    return this.ctx.id.equals(this.env.PROJECT_ROOM.idFromName(projectId));
  }

  /**
   * An operation on this project for an admitted request. An input without the gate's decision, or with a
   * decision about a project whose room this is not, is an internal error and writes nothing. The filling
   * and `run` are one synchronous step.
   */
  private admittedOp<T extends { admission: ProjectAdmission }>(schema: z.ZodType<T>, run: (input: T) => unknown): ObjectOp {
    return {
      run: (raw) => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) throw new OperationRefusal("internal_error");
        if (!this.isRoomOf(parsed.data.admission.project.id)) throw new OperationRefusal("internal_error");
        this.items.fillOnce(parsed.data.admission, Date.now());
        return run(parsed.data);
      },
    };
  }
}
