// The reset page's talk with the server (story 1.11, spec 4; S-27, D-4, D-7, D-8): reading a
// password reset link and using it, each mapped to what the page shows. No message here repeats what
// was typed or the secret (AD-22, standing rule 14); the secret travels only in a JSON body (D-4).
// Texts are wording.md's.
//
// Like invitationClient.js, this module imports nothing from shared/ except refusal.ts, so
// `tests/reset-link-client.test.mjs` runs it under `node --test`; the app's header comes from
// shared/routes.ts when a request is sent (`postJson.js`).
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { waitWording } from './waitWording.js';

const READ_URL = '/api/v1/reset-links/read';
const USE_URL = '/api/v1/reset-links/use';

/** How long each request may take before it counts as no answer. Using includes a slow hash. */
export const RESET_READ_TIMEOUT_MS = 10000;
export const RESET_USE_TIMEOUT_MS = 30000;

/** The reset page's texts (wording.md, "Reset page"). */
export const RESET_MESSAGES = {
  unusable: REFUSALS.reset_link_unusable.message,
  cancelled: REFUSALS.reset_link_cancelled.message,
  busy: REFUSALS.signin_busy.message,
  noAnswer: 'The password may have been changed. Try signing in with the new one; if it does not work, ask an administrator for a new link.',
  /** Too many looks at links from this address (SCRUM-322), worded as sign-in's wait. */
  wait: (seconds) => `Too many attempts. Wait ${waitWording(seconds)} before trying again.`,
  reopen: 'Open the reset link again to continue.',
  reading: 'Checking the reset link…',
  goToSignIn: 'Go to sign in',
  cannotCheckHeading: 'Reset link',
  cannotCheck: 'We could not check this reset link. Check the connection and try again.',
  updating: 'Site Survey Design is updating. Try this reset link again in a moment.',
  // Under the form's introduction, before the link is used (story 1.19, build 14).
  revokesTokens: "Using it revokes the account's access tokens.",
  success: 'Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password.',
};

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function codeOf(body) {
  return isObject(body?.error) ? body.error : {};
}

/** A refusal that says the link itself does not work, with its message; null for any other. */
function linkRefusal(error) {
  // A secret the input schema refuses (empty or over-long) is a link that does not work either.
  if (error.code === 'reset_link_unusable' || (error.code === 'invalid_input' && error.field === 'secret')) {
    return { kind: 'refused', message: RESET_MESSAGES.unusable };
  }
  if (error.code === 'reset_link_cancelled') return { kind: 'refused', message: RESET_MESSAGES.cancelled };
  return null;
}

/**
 * Maps a reset link read's reply to what the page shows. Returns one of
 * `{ kind: 'link', link }` (`{ issuerName, installationName, email, name }`; a null `issuerName` is an
 * emailed link's, story 1.17, D-9),
 * `{ kind: 'refused', message }` (a used, expired, unknown, malformed or cancelled link, D-8: the
 * message's first sentence as the heading, the rest below), `{ kind: 'updating' }`, `{ kind: 'wait', message }` or
 * `{ kind: 'unknown' }` (the link could not be checked).
 */
export function resetReadOutcome(status, body) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && (body.issuerName === null || typeof body.issuerName === 'string')
      && ['installationName', 'email', 'name'].every((key) => typeof body[key] === 'string')) {
      const { issuerName, installationName, email, name } = body;
      return { kind: 'link', link: { issuerName, installationName, email, name } };
    }
    return { kind: 'unknown' };
  }
  const error = codeOf(body);
  const refused = linkRefusal(error);
  if (refused) return refused;
  if (error.code === 'updating') return { kind: 'updating' };
  if (error.code === 'signin_wait') return { kind: 'wait', message: RESET_MESSAGES.wait(error.retryAfterSeconds) };
  return { kind: 'unknown' };
}

/**
 * Maps a reset link use's reply to what the page shows. Returns one of `{ kind: 'done' }`,
 * `{ kind: 'refused', message }` (D-8), `{ kind: 'busy' }` (`signin_busy`: the form stays),
 * `{ kind: 'wait', message }` (too many attempts: nothing was changed, the form stays),
 * `{ kind: 'field', field: 'password' }` (the server refused the password; with `tooCommon: true` for one too
 * easy to guess, story 12.2), `{ kind: 'updating' }`
 * (nothing was changed: the form stays) or `{ kind: 'noAnswer' }` (no answer, or any other reply:
 * the password may have been changed, D-4). With `afterNoAnswer` (an earlier use of this link ended
 * so), a link that no longer works is `{ kind: 'mayHaveChanged' }`: that use may be what used it up
 * (story 12.1, E01-REQ-12). A cancelled link is still told as cancelled.
 */
export function resetUseOutcome(status, body, { afterNoAnswer = false } = {}) {
  if (status >= 200 && status < 300) {
    return isObject(body) && Object.keys(body).length === 0 ? { kind: 'done' } : { kind: 'noAnswer' };
  }
  const error = codeOf(body);
  if (afterNoAnswer && error.code === 'reset_link_unusable') return { kind: 'mayHaveChanged' };
  const refused = linkRefusal(error);
  if (refused) return refused;
  if (error.code === 'signin_busy') return { kind: 'busy' };
  if (error.code === 'signin_wait') return { kind: 'wait', message: RESET_MESSAGES.wait(error.retryAfterSeconds) };
  if (error.code === 'invalid_input' && error.field === 'password') return { kind: 'field', field: 'password' };
  // Story 12.2: the password is one of those too easy to guess; nothing was changed.
  if (error.code === 'password_too_common') return { kind: 'field', field: 'password', tooCommon: true };
  if (error.code === 'updating') return { kind: 'updating' };
  return { kind: 'noAnswer' };
}

/** Reads the reset link for `secret`; resolves as `resetReadOutcome` does. */
export async function readResetLink(secret, fetcher = fetch, { timeoutMs = RESET_READ_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, READ_URL, JSON.stringify({ secret }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { kind: 'unknown' };
  return resetReadOutcome(reply.status, reply.body);
}

/**
 * Sends the use (`{ secret, password }`, the password as typed); resolves as `resetUseOutcome` does.
 * `afterNoAnswer` says that an earlier use of this link may have changed the password.
 */
export async function submitResetUse(input, fetcher = fetch, { timeoutMs = RESET_USE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, USE_URL, JSON.stringify({ secret: input.secret, password: input.password }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { kind: 'noAnswer' };
  return resetUseOutcome(reply.status, reply.body, { afterNoAnswer: input.afterNoAnswer });
}
