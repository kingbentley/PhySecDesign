import { z } from "zod";
import { operationIdField } from "../../shared/accessTokens";
import type { Env } from "../env";
import { projectIdField } from "../../shared/fields";
import { changeNumber, itemChanges, type ChangedItems, type ProjectNewsReply } from "../../shared/projectItems";
import { ObjectBase, OperationRefusal, type ObjectOp } from "../objects/ObjectBase";
import { operationCaller, TokenOperations } from "../objects/tokenOperations";
import { projectAdmission, type ProjectAdmission } from "./admission";
import { asTold } from "./asTold";
import { ChangeLog } from "./changeLog";
import { ProjectItems, type ProjectContents } from "./projectItems";

// The project room: one per project (AD-2), reached only for the project the access gate decided on.
// From story 2.1 it holds the project's own records: its work scope, its buildings and its floors
// (projectItems.ts), from story 2.2 every other kind of item and the identifiers of deleted ones
// (savedItems.ts), its change log (changeLog.ts), and the results of the operations of the last 24 hours
// (../objects/tokenOperations.ts). Every operation is registered through `admittedOp`: its input carries the gate's
// decision, passed in the same request (admission.ts), and the room fills itself before the operation
// runs when this is its first admitted request, whichever operation that is. What an operation answers, a refusal's
// items too, is told to its caller as asTold.ts has it (story 2.27). No operation restores or replaces a work scope
// (standing rule 9).

/** `readProject`'s input: the gate's decision, and the floor whose content is wanted where one is named. */
export const readProjectInput = z.object({ admission: projectAdmission, floor: projectIdField.optional() }).strict();

/** `readNews`'s input: the gate's decision and the change log's number to answer after. */
export const readNewsInput = z.object({ admission: projectAdmission, since: changeNumber }).strict();

/**
 * `changeItems`'s input: the gate's decision, the operation's identifier, the hash of the whole request
 * (`operationRequestHash`), and its changes as the route checked them.
 */
export const changeItemsInput = z
  .object({ admission: projectAdmission, operationId: operationIdField.unwrap(), requestHash: z.string().regex(/^[0-9a-f]{64}$/), changes: itemChanges })
  .strict();

/**
 * What opening a project reads from its room: what it holds, the change log's number that it was read at, and when it was
 * last changed, null when it never was.
 */
export type ProjectOpened = ProjectContents & { sequence: number; lastChangeAt: number | null };
/** What a check reads from the room (`projectNewsReply`): the number now reached and the operations up to it. */
export type NewsRead = Pick<ProjectNewsReply, "sequence" | "isMore" | "operations">;
/** What an operation answers the entry: its items, and when it was applied. */
export type ItemsChanged = ChangedItems & { at: number };

export class ProjectRoom extends ObjectBase<Env> {
  protected readonly objectKind = "project-room";
  private readonly items: ProjectItems;
  private readonly changeLog: ChangeLog;
  private readonly operations: TokenOperations;
  /** The clock of `changeItems`, which a test replaces. */
  clock: { now(): number } = { now: () => Date.now() };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.items = new ProjectItems(ctx.storage);
    this.changeLog = new ChangeLog(ctx.storage);
    this.operations = new TokenOperations(ctx.storage);

    // What opening the project shows, one floor's content of it (version 6 story 2.6): the lists, the floor and the
    // number are read in one synchronous step, so they are of one moment. Its only write is the first filling, which happens once, so it may
    // be retried after a bare reset.
    this.ops.set(
      "readProject",
      this.admittedOp(readProjectInput, ({ floor }): ProjectOpened => ({ ...this.items.read(floor), sequence: this.changeLog.latest(), lastChangeAt: this.changeLog.lastAt() })),
    );

    // What was changed after a number of the log (version 6 story 2.4), each item as it is now (story 2.27): the log and
    // the items are read in one synchronous step. The number reached is that of the last operation looked at, also of one
    // that nothing is left of. It writes nothing but that first filling.
    this.ops.set(
      "readNews",
      this.admittedOp(readNewsInput, ({ since }): NewsRead => {
        const { operations, isMore } = this.changeLog.after(since);
        return { sequence: operations.at(-1)?.sequence ?? this.changeLog.latest(), isMore, operations: this.items.news(operations) };
      }),
    );

    // One operation on the project's items (AD-5), in one transaction with one reading of the clock: the
    // identifier's age, the stored result of the same request before, or the changes, their one log entry and the
    // result kept beside them. Whatever refuses or fails leaves none of it. It may be sent again after a bare
    // reset: the identifier makes a second sending answer the first one's result.
    this.ops.set(
      "changeItems",
      this.admittedOp(changeItemsInput, ({ admission, operationId, requestHash, changes }): ItemsChanged => {
        // The gate refuses a change without an Editor's access, so another role here is a wiring fault.
        if (admission.membership !== "editor") throw new OperationRefusal("internal_error");
        const { actor, sessionRef } = admission;
        const at = this.clock.now();
        return ctx.storage.transactionSync(() => {
          this.operations.checkAge(operationId, at);
          return this.operations.run(operationCaller(actor), operationId, requestHash, at, () => {
            const made = this.items.apply(changes, actor);
            this.changeLog.append({ operationId, at, actor, sessionRef, changes: made });
            return { ...ProjectItems.changed(made), at };
          });
        });
      }),
    );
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
        const { admission } = parsed.data;
        this.items.fillOnce(admission, Date.now());
        try {
          return asTold(run(parsed.data), admission);
        } catch (error) {
          // `item_changed` answers the items as they are now, and `item_not_empty` names what stands in the way, their
          // texts as for a reading.
          if (!(error instanceof OperationRefusal) || (!error.current && !error.standing)) throw error;
          const told = new OperationRefusal(error.code, error.field, error.retryAfterSeconds, asTold(error.current, admission), error.wording);
          told.standing = asTold(error.standing, admission);
          throw told;
        }
      },
    };
  }
}
