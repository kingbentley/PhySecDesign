import type { ProjectAdmission } from "./admission";

// What a room's reply says of who made or entered something (version 6 story 2.27; E27-REQ-02 to 05, 07, 08; INV-1).
// An Editor, signed in, is told all of it. Anyone else is told no maker of an operation but their own, signed in, and no
// reference of who entered a text, their own neither. Every reply of a room goes through here (ProjectRoom.ts,
// `admittedOp`), so a new operation or a new place for a text needs nothing of its own. What is stored is not touched.

/** A copy of `reply` as `admission`'s caller is told it; `reply` itself for an Editor. */
export function asTold<T>(reply: T, { actor, membership }: ProjectAdmission): T {
  const isSignedIn = actor.via === null;
  if (reply === undefined || (isSignedIn && membership === "editor")) return reply;
  return JSON.parse(
    JSON.stringify(reply, function (this: object, key, value: unknown) {
      // An entered text (shared/enteredText.ts): its kind of source stays.
      if (key === "ref" && "source" in this) return null;
      // The maker of an operation in a check's answer.
      if (key === "by" && !(isSignedIn && (value as { accountId: string }).accountId === actor.accountId)) return null;
      return value;
    }),
  ) as T;
}
