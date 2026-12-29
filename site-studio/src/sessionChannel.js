// Telling the other tabs of this browser (story 1.6, spec 7b; D-11; SPEC.md's "The session on the
// page", the posting rule and the confirming read). One `BroadcastChannel` per tab, made once here
// at module level, never per render: a channel object does not receive its own messages, so a
// message this tab posted is never acted on here.
//
// A tab posts only for its own change: `session-changed` after its own sign-in, its own token
// rotation (a password change, "Sign out everywhere else", or, story 1.16, a set-up's confirm that
// answered with the recovery codes, which may have rotated the session as owed set-up does, D-19) or
// its own first move into `ended` that no message started; `session-changed` too after accepting an
// invitation, also when the success could not be read, and after a sign-in or second step of its own that may have made a
// session though it was not told so (version 6 story 2.3); `signed-out` after its own confirmed
// deliberate sign-out. It posts `recovery-codes-ended` after its own fresh recovery codes or turning
// two-step verification off (SCRUM-294), and `recovery-codes-may-have-ended` when either has no known
// outcome. Only a view showing codes hears those two, and it reads the session for itself. A tab never
// posts in reaction to a message. A message carries its kind and nothing else, no account data. A browser
// without `BroadcastChannel` (or Node, which runs the unit tests) has no channel: posting and
// subscribing do nothing, the visibility check is the only way a tab learns of a session change, and
// nothing tells a codes view.

export const SESSION_CHANNEL_NAME = 'site-survey-design-session';
/** A read answered signed out is confirmed when a `session-changed` message came this recently (or while it ran). */
export const CONFIRM_WINDOW_MS = 2_000;
const SESSION_KINDS = new Set(['session-changed', 'signed-out']);
const CODES_KINDS = new Set(['recovery-codes-ended', 'recovery-codes-may-have-ended']);
const KINDS = new Set([...SESSION_KINDS, ...CODES_KINDS]);

function openChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel !== 'function') return null;
  try {
    return new BroadcastChannel(SESSION_CHANNEL_NAME);
  } catch {
    return null;
  }
}

const channel = openChannel();

/** A message's kind when it is exactly `{ kind }` with one of the known kinds; otherwise null. */
export function messageKind(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const keys = Object.keys(data);
  return keys.length === 1 && KINDS.has(data.kind) ? data.kind : null;
}

/** Posts `{ kind }` to the other tabs; nothing without a channel. Never throws. */
export function postSessionChange(kind) {
  if (!KINDS.has(kind)) return;
  try {
    channel?.postMessage({ kind });
  } catch {
    // A closed or failing channel: the other tabs still learn of it when they are shown again.
  }
}

function subscribe(wanted, listener) {
  if (!channel) return () => {};
  const handle = (event) => {
    const kind = messageKind(event.data);
    if (wanted.has(kind)) listener(kind);
  };
  channel.addEventListener('message', handle);
  return () => channel.removeEventListener('message', handle);
}

/** Calls `listener(kind)` for each well-formed session message from another tab; answers the unsubscribe. */
export const subscribeSessionChanges = (listener) => subscribe(SESSION_KINDS, listener);

/** Calls `listener(kind)` when another tab says recovery codes ended, or may have; answers the unsubscribe. */
export const subscribeRecoveryCodesEnded = (listener) => subscribe(CODES_KINDS, listener);

/**
 * Ruling 1's confirming read: a read answered signed out in a tab that did not make the change is
 * read once more before the page moves to `ended` when a `session-changed` message arrived while
 * the read was in flight (`messagesNow` past `messagesBefore`) or within the last 2 seconds, so a
 * token rotation in another tab does not open the session-ended dialog.
 */
export function needsConfirmingRead({ answer, messagesBefore, messagesNow, lastMessageAt, now }) {
  if (answer !== 'signedOut') return false;
  if (messagesNow !== messagesBefore) return true;
  return lastMessageAt !== null && lastMessageAt !== undefined && now - lastMessageAt < CONFIRM_WINDOW_MS;
}
