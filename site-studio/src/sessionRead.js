// The page's reading of its session under the generation rule (story 1.6): `generation.current` counts the reads and the
// changes of session, and a read that a newer one retired answers null.
import { needsConfirmingRead } from './sessionChannel.js';

/**
 * Ruling 1's confirming read: signed in, a read answered signed out while a `session-changed` message came within the
 * last 2 seconds or while it ran is read once more, so a token rotation in another tab (whose old cookie answers signed
 * out) does not end the page.
 *
 * `first()` makes the first read, and may join one already under way; every later one is `again()`, a read of its own,
 * as one sent before a message says nothing of after it. `messages()` answers `{ count, lastAt }` of those messages.
 */
export async function confirmedRead({ first, again, hold, generation, messages, isLive, isSignedIn, now: clock = Date.now }) {
  let read = first;
  let confirmed = false;
  for (;;) {
    // Story 1.16, spec 4 (ruling 3): not sent while a set-up's confirm is in flight, and an answer that crossed one is
    // read again, not counted as the confirming read. The crossing is checked before the generation: a confirm always
    // moves the generation, so a read it retired would otherwise return null and be dropped by its caller.
    while (hold.inFlight()) await hold.settled();
    const seen = messages().count;
    const startedAt = clock();
    const sent = hold.mark();
    const mine = ++generation.current;
    const next = await read();
    read = again;
    if (!isLive()) return null;
    if (hold.crossed(sent)) continue;
    if (mine !== generation.current) return null;
    const { count, lastAt } = messages();
    if (!confirmed && isSignedIn() && needsConfirmingRead({ answer: next.kind, messagesBefore: seen, messagesNow: count, lastMessageAt: lastAt, now: startedAt })) {
      confirmed = true;
      continue;
    }
    return next;
  }
}
