import { OPERATION_ID_FIELD, OPERATION_ID_KEPT_MS, operationIdAge, operationIdTime } from "../../shared/accessTokens";
import type { Actor } from "../../shared/actor";
import { sha256Hex } from "../auth/session";
import { OperationRefusal } from "./ObjectBase";

// What makes a repeated change one change (story 1.19, build 8; D-13, D-14; from story 2.1 a person's too). A request
// that changes a draft carries an operation identifier (shared/accessTokens.ts), held for its caller: an access token,
// or the account of a session, whichever session it is. The object that makes the change, of
// either kind, keeps the result beside it, and answers the same request with that result instead of making the change
// again. This class is the one writer and reader of `access_token_operations` in its object.
//
// An operation's one step, inside its `transactionSync`, with one reading `now` of its deciding clock:
// 1. `checkAge`: `operation_from_future` or `operation_expired`, before the gate decides, so before a project's refusal.
// 2. The gate decides this request. A stored result is never answered before it. For a project's store both are done
//    in the installation first, in the same request, and the age is judged again in the store's own step.
// 3. `run`: the stored result, `operation_reused`, or the change.
//
// - Only an applied change is kept: whatever refuses the step rolls it back whole, and the same request is then judged
//   afresh.
// - A row is kept until 24 hours after its identifier's time and deleted only later than that, so every identifier
//   still accepted finds its result. Rows go only at the next `run`, or at the tokens' job in the installation object:
//   an object with no such job (a project's store, from story 2.1) keeps its last results until its next change.
// - The server writes the caller's id, a hash of the request's route and input, the change's reply and a time, none of
//   them a token or made from one. The identifier is the caller's own text: its field
//   (`operationIdField`) refuses one that holds a token with its prefix. A token written without its prefix is not
//   recognised, and is stored here as part of the identifier.
// - The request's input and the result must be values JSON carries: a Date or a Map in the input would hash as an
//   empty object. A release that changes a route's input or reply schema may make a repeat across it fail: refused
//   as another request, never made twice.

export const ACCESS_TOKEN_OPERATIONS_TABLE = "access_token_operations";

/** Who an operation's identifier is held for: a token by its id, a person by their account, which no token's id can equal. */
export function operationCaller({ accountId, via }: Actor): string {
  return via === null ? `account:${accountId}` : via.tokenId;
}

/** A value with every object's keys in one order, at any depth; a list keeps its order. */
function inOrder(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(inOrder);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, inner]) => [key, inOrder(inner)]),
  );
}

/** The SHA-256, in hex, of a route's id and its checked input without the operation identifier: equal for the same request. */
export function operationRequestHash(routeId: string, input: object): Promise<string> {
  const rest = Object.fromEntries(Object.entries(input).filter(([key]) => key !== OPERATION_ID_FIELD));
  return sha256Hex(JSON.stringify([routeId, inOrder(rest)]));
}

export class TokenOperations {
  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS ${ACCESS_TOKEN_OPERATIONS_TABLE} (
         caller TEXT NOT NULL,
         operation_id TEXT NOT NULL,
         request_hash TEXT NOT NULL,
         result TEXT NOT NULL,
         until INTEGER NOT NULL,
         PRIMARY KEY (caller, operation_id)
       )`,
    );
    storage.sql.exec(`CREATE INDEX IF NOT EXISTS ${ACCESS_TOKEN_OPERATIONS_TABLE}_until ON ${ACCESS_TOKEN_OPERATIONS_TABLE} (until)`);
  }

  /** Refuses an identifier whose time is too far ahead of `now`, or too long before it. Call it first in the step. */
  checkAge(identifier: string, now: number): void {
    const age = operationIdAge(identifier, now);
    if (age !== "ok") throw new OperationRefusal(age);
  }

  /**
   * Answers the result stored for this caller's `identifier` (`operationCaller`), or does `work` and stores what it answers, which must be
   * a value JSON can carry. Call it inside the step's `transactionSync`, once `checkAge` and the gate have let the
   * request pass at the same `now`. `work` is not called for a stored result, nor for another request's identifier.
   */
  run<T>(caller: string, identifier: string, requestHash: string, now: number, work: () => T): T {
    const time = operationIdTime(identifier);
    if (time === null) throw new Error("An operation identifier reached the step in another form.");
    const [stored] = this.storage.sql
      .exec<{ request_hash: string; result: string }>(
        `SELECT request_hash, result FROM ${ACCESS_TOKEN_OPERATIONS_TABLE} WHERE caller = ? AND operation_id = ?`,
        caller,
        identifier,
      )
      .toArray();
    this.prune(now);
    if (stored) {
      if (stored.request_hash !== requestHash) throw new OperationRefusal("operation_reused");
      return JSON.parse(stored.result) as T;
    }
    // Serialised once, and the first answer read back from that text, so that a repeat cannot differ from it.
    const result = JSON.stringify(work());
    this.storage.sql.exec(
      `INSERT INTO ${ACCESS_TOKEN_OPERATIONS_TABLE} (caller, operation_id, request_hash, result, until) VALUES (?, ?, ?, ?, ?)`,
      caller,
      identifier,
      requestHash,
      result,
      time + OPERATION_ID_KEPT_MS,
    );
    return JSON.parse(result) as T;
  }

  /** Deletes the results kept until earlier than `now`, never one kept until `now` itself. */
  prune(now: number): void {
    this.storage.sql.exec(`DELETE FROM ${ACCESS_TOKEN_OPERATIONS_TABLE} WHERE until < ?`, now);
  }
}
