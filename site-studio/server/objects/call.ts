import { RELEASE, RELEASE_HEADER } from "../../shared/release";
import { isRefusalCode, refusalBody, REFUSALS, type RefusalBody, type RefusalCode } from "../../shared/refusal";
import { operationKind } from "./operations";
import { isStopFor, isVersionStop } from "./versionGuard";

// The one way code calls an object, used by the entry and by objects calling other objects.
// It attaches this build's release and, when the object stops or gives no answer, sends the call again only where that
// is safe and answers what is then true (AD-20).
//
// What is known after a failed sending:
// - Never begun: the object answered `updating`, or stopped because of this very call. Both come before the operation
//   runs. The call is sent once more, whatever it is; twice so, and the answer is "updating, try again shortly".
// - Not known: any other stop, with or without a reason, and any other failure. A stop that another release's call
//   caused also ends the calls the object was already serving, and one of them may have saved its change.
//
// What follows then depends on what the operation is (operations.ts):
// - `read`, `identified`: sent once more after a stop, then "updating".
// - `step`: not sent again; "updating" after a stop, since the change it comes before was not made.
// - `change`: not sent again; answered `may_have_been_saved`.
// - `repeatable`: sent once more after a stop; `may_have_been_saved` unless that sending is answered.
// - `sending`: not sent again; the caller's `stopped` value after a stop. A stop this call caused counts too.
// The second sending follows a short wait, a tenth of a second with a little chance added, so that whatever stopped
// or refused the first has a moment to end and callers stopped together do not all come back at once (SCRUM-286).
// The wait is the caller's own: no object is held for it.
// A failure that is no stop reaches the caller of the first two kinds and of a sending, as an error.

/** `cause` is the text of the error behind `may_have_been_saved`, for the runtime log alone (the router writes it). */
export type ObjectCallResult<T> = { ok: true; value: T } | { ok: false; status: number; body: RefusalBody; cause?: string };

const OBJECT_ORIGIN = "https://object.internal/";

export interface CallOptions<T = unknown> {
  /** True when a change's operation only ends an attempt whose password was wrong: it is then a step. */
  wrongPassword?: boolean;
  /** For a sending: what to answer when the object stopped during the call. */
  stopped?: T;
  /** The wait before the second sending; a test replaces it. */
  pause?: () => Promise<void>;
}

const RETRY_WAIT_MS = 100;
const RETRY_WAIT_CHANCE_MS = 50;

function retryPause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS + Math.random() * RETRY_WAIT_CHANCE_MS));
}

function refused(code: RefusalCode): { ok: false; status: number; body: RefusalBody } {
  return { ok: false, status: REFUSALS[code].status, body: refusalBody(code) };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any object class; calls go through fetch.
type AnyNamespace = DurableObjectNamespace<any>;

export async function callObject<T = unknown>(
  namespace: AnyNamespace,
  id: DurableObjectId,
  operation: string,
  input: unknown = null,
  options: CallOptions<T> = {},
): Promise<ObjectCallResult<T>> {
  const declared = operationKind(operation);
  const kind = declared === "change" && options.wrongPassword ? "step" : declared;
  const changes = kind === "change" || kind === "repeatable";
  /** Whether an earlier sending may have made the change. */
  let mayBeSaved = false;
  let cause: string | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    // Only a second sending is reached here with `attempt` above zero.
    if (attempt > 0) await (options.pause ?? retryPause)();
    let response: Response;
    let body: { value?: T; error?: { code?: unknown } };
    try {
      // A stopped object breaks its stub, so every attempt takes a fresh one.
      const stub = (namespace as unknown as DurableObjectNamespace).get(id);
      response = await stub.fetch(OBJECT_ORIGIN + operation, {
        method: "POST",
        headers: { [RELEASE_HEADER]: RELEASE, "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      body = (await response.json()) as typeof body;
      if (!response.ok && !isRefusalCode(body.error?.code)) {
        throw new Error(`Object operation ${operation} answered ${response.status} without a refusal code.`);
      }
    } catch (error) {
      const stopped = isVersionStop(error);
      if (kind === "sending") {
        if (stopped && options.stopped !== undefined) return { ok: true, value: options.stopped };
        throw error;
      }
      if (isStopFor(error, RELEASE)) continue;
      if (changes) {
        mayBeSaved = true;
        cause = error instanceof Error ? error.message : "unknown";
        if (kind === "change" || !stopped) break;
        continue;
      }
      if (!stopped) throw error;
      if (kind === "step") break;
      continue;
    }
    if (response.ok) return { ok: true, value: body.value as T };
    const refusal = body as RefusalBody;
    if (refusal.error.code === "updating") continue;
    // A refusal for the state of the object, not of the change, says nothing of the first sending.
    if (mayBeSaved && response.status >= 500) break;
    return { ok: false, status: response.status, body: refusal };
  }
  return mayBeSaved ? { ...refused("may_have_been_saved"), cause } : refused("updating");
}
