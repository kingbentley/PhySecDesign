// The page's use ping (story 1.6, spec 7b; D-1, criterion 11; SPEC.md's "The session on the page",
// the ping rule). `POST /api/v1/session/use` is the one request the page sends only to say the
// person is using it. It goes out when a page opens visible and signed in (a page loaded hidden:
// the first time it is shown, after that show's read answers signed in), after a same-account
// sign-in in place, and on deliberate in-app openings (My account, the invite panel, later a view,
// project or floor). The page-open and sign-in-in-place pings are always sent; a deliberate opening
// is skipped when a ping went out less than 60 seconds before. Never on a timer, another visibility
// change, a cross-tab message or an automatic read: `main.jsx` calls this module only from those
// three places.
//
// The time is read through an injected clock (the browser tests move the page's own with
// Playwright's `page.clock`). This module imports only files Node can load as they are, so
// `tests/session-use.test.mjs` runs it under `node --test`.
import { NO_ANSWER, postJson } from './admin/postJson.js';

/** A deliberate opening is skipped when a ping went out less than this long before. */
export const USE_WINDOW_MS = 60_000;
const USE_URL = '/api/v1/session/use';
const USE_TIMEOUT_MS = 15_000;

/** Whether a deliberate opening at `at` sends a ping, the last ping having gone out at `lastPingAt` (null: none yet). */
export function openingPingDue(lastPingAt, at) {
  return lastPingAt === null || at - lastPingAt >= USE_WINDOW_MS;
}

/**
 * Whether a visibility change is the first show of a page loaded hidden whose page-open ping has
 * not gone out: the only visibility change tied to a ping. The ping itself waits for that show's
 * session read to answer signed in.
 */
export function firstShowPingDue({ loadedHidden, pageOpenSent, visibilityState }) {
  return loadedHidden === true && pageOpenSent !== true && visibilityState === 'visible';
}

/**
 * The ping's reply: `'used'` (recorded, signed in), `'signedOut'` (refused `not_signed_in`, or
 * `access_changed`, which the gate answers a session ended by deactivation: story 1.9's D-10; the
 * page's session read then decides), or `'other'` (anything else, no answer included), which changes
 * nothing on the page.
 */
export function useOutcome(reply) {
  if (!reply || reply === NO_ANSWER || typeof reply !== 'object') return 'other';
  const { status, body } = reply;
  if (status === 200 && body && typeof body === 'object' && Object.keys(body).length === 1 && body.signedIn === true) return 'used';
  if (status === 401 && body?.error?.code === 'not_signed_in') return 'signedOut';
  if (status === 403 && body?.error?.code === 'access_changed') return 'signedOut';
  return 'other';
}

/** Sends one ping and resolves to its outcome (`useOutcome`); never rejects. */
export async function sendUse(fetcher = globalThis.fetch) {
  try {
    return useOutcome(await postJson(fetcher, USE_URL, '{}', { timeoutMs: USE_TIMEOUT_MS }));
  } catch {
    return 'other';
  }
}

/**
 * One page's pings. `pageOpened` and `signedInInPlace` always send and start the window;
 * `deliberateOpening` sends only outside it (and then starts it again) and otherwise resolves to
 * null. Each resolves to the ping's outcome.
 */
export function createUsePing({ clock = () => Date.now(), send = sendUse } = {}) {
  let lastPingAt = null;
  function ping() {
    lastPingAt = clock();
    return send();
  }
  return {
    pageOpened: () => ping(),
    signedInInPlace: () => ping(),
    deliberateOpening: () => (openingPingDue(lastPingAt, clock()) ? ping() : Promise.resolve(null)),
  };
}
