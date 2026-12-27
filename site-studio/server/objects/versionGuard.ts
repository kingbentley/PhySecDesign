import { DATA_FORMAT_VERSION } from "../../shared/release";
import type { RefusalCode } from "../../shared/refusal";

// The two checks every object call passes before anything is written (AD-20).

/** An object stops itself at most once in this many milliseconds (CA-41). */
export const STOP_LIMIT_MS = 30_000;

/** Text placed in the abort reason so that callers can recognise a version stop. */
export const VERSION_STOP_REASON = "site-studio:version-stop";

/** The reason an object of release `own` gives when a call from release `caller` stops it. `isStopFor` reads it. */
export function versionStopReason(own: string, caller: string | null): string {
  return `${VERSION_STOP_REASON}: release ${own} called by ${caller}`;
}

const STOP_CALLER = new RegExp(`${VERSION_STOP_REASON}: release \\S+ called by (\\S+)`);

export type ReleaseDecision = "accept" | "stop" | "refuse";

/**
 * Decides what an object does with a call that carries `caller` as its release.
 * - Same release: accept.
 * - No release at all: refuse without stopping (only our own code calls objects).
 * - Another release: stop, unless the object stopped less than 30 s ago; then refuse.
 */
export function decideRelease(input: {
  own: string;
  caller: string | null;
  lastStopAt: number | null;
  now: number;
}): ReleaseDecision {
  if (input.caller === input.own) return "accept";
  if (!input.caller) return "refuse";
  if (input.lastStopAt !== null && Math.abs(input.now - input.lastStopAt) < STOP_LIMIT_MS) return "refuse";
  return "stop";
}

/** Returns the refusal for a recorded data-format version this build cannot serve, if any. */
export function formatRefusal(recorded: number, build: number = DATA_FORMAT_VERSION): RefusalCode | null {
  if (recorded > build) return "data_newer_than_build";
  if (recorded < build) return "update_not_completed";
  return null;
}

/**
 * True when an error thrown by an object call may mean the object stopped for a version change:
 * the error names the version-stop reason, or the runtime reports a reset of the object, which a
 * stop is one cause of among others.
 */
export function isVersionStop(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ((error as { durableObjectReset?: unknown }).durableObjectReset === true) return true;
  return error.message.includes(VERSION_STOP_REASON);
}

/**
 * True when the object stopped because of a call from `release`. An object never stops for its own release and
 * accepts no other, so a caller of that release that receives this stop was never accepted, and its call may be sent
 * again. Any other caller may have been served already. The releases are compared whole: 0.0.1 is not 0.0.10.
 */
export function isStopFor(error: unknown, release: string): boolean {
  return error instanceof Error && STOP_CALLER.exec(error.message)?.[1] === release;
}
