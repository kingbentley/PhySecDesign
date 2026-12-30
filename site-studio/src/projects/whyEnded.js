// Why the session ended, as the session-ended dialog over an open project knows it (version 6 story 2.3, E03-REQ-18;
// story 2.4): it matters for one thing, to let a person who was deactivated, and so cannot sign in again, copy their
// unsaved edits. It belongs to that dialog alone: nothing heard before the dialog counts, a check's answer least.
//
// The dialog's page asks by reading the project, while it has unsaved edits and no other account may be there.
//
// | State       | asks    | a reading names this   | nobody is signed | reading failed, or  | another account in, | dialog  |
// |             |         | account as deactivated | in               | the project is read | and out again       | closes  |
// | ----------- | ------- | ---------------------- | ---------------- | ------------------- | ------------------- | ------- |
// | unknown     | asking  | (none is out)          | (none is out)    | (none is out)       | unknown             | unknown |
// | asking      | asking  | deactivated            | not              | unknown; asked      | asking; the answer  | unknown |
// |             |         |                        |                  | again after a while | does not count      |         |
// | deactivated | stays   | deactivated            | deactivated      | deactivated         | deactivated         | unknown |
// | not         | asking  | (none is out)          | (none is out)    | (none is out)       | not                 | unknown |
//
// What the person sees: "deactivated", that they cannot sign in again, and their unsaved edits to copy, but neither while
// another account may be there (AccessListHost's `isBarred`). Else the dialog asks them to sign in again.

export const WHY = Object.freeze({ UNKNOWN: 'unknown', ASKING: 'asking', DEACTIVATED: 'deactivated', NOT: 'not' });

/** `event`: `{ type: 'closed' }`, `{ type: 'asked' }` or `{ type: 'answered', outcome }`, a reading's for this account. */
export function whyStep(state, { type, outcome }) {
  if (type === 'closed') return WHY.UNKNOWN;
  if (state === WHY.DEACTIVATED) return state;
  if (type === 'asked') return WHY.ASKING;
  if (outcome?.deactivated && !outcome.otherAccount) return WHY.DEACTIVATED;
  return outcome?.kind === 'signedOut' ? WHY.NOT : WHY.UNKNOWN;
}
