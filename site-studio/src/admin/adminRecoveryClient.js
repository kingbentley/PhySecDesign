// The recovery page's talk with the server (story 1.13, spec 4; D-9, D-10, D-11; wording.md):
// reading an administrator recovery code and using it, each mapped to what the page shows. The
// code travels only in a JSON body, never in the address; no message here repeats the code, the
// password or anything typed (AD-22, standing rule 14). Texts are wording.md's, word for word.
//
// Like resetLinkClient.js, this module imports from shared/ only modules that `node --test` loads
// (refusal.ts, and setup.ts for the code's normalising), so `tests/admin-recovery-client.test.mjs`
// runs it; the app's header comes from shared/routes.ts when a request is sent (`postJson.js`).
import { REFUSALS } from '../../shared/refusal.ts';
import { normaliseSetupCode } from '../../shared/setup.ts';
import { NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { waitWording } from './waitWording.js';

const READ_URL = '/api/v1/admin-recovery/read';
const USE_URL = '/api/v1/admin-recovery/use';

/** How long each request may take before it counts as no answer. Using includes a slow hash. */
export const ADMIN_RECOVERY_READ_TIMEOUT_MS = 10000;
export const ADMIN_RECOVERY_USE_TIMEOUT_MS = 30000;

/** The recovery page's texts (wording.md, "The recovery page"). */
export const ADMIN_RECOVERY_MESSAGES = Object.freeze({
  title: 'Recover administrator access · Site Survey Design',
  heading: 'Recover administrator access',
  lead: 'Enter the administrator recovery code printed by the recovery command.',
  label: 'Administrator recovery code',
  hint: '24 letters and digits. Dashes and spaces do not matter.',
  empty: 'Enter the administrator recovery code.',
  shape: 'Enter all 24 letters and digits of the administrator recovery code.',
  continue: 'Continue',
  checking: 'Checking…',
  /**
   * Step two's lead: the account the code names, the installation and the code's expiry, `until` as
   * the page words it (`invitationRules.js` `expiryWording`: en-GB, the viewer's time zone; story
   * 1.10's wording file).
   */
  stepTwoLead: ({ name, email, installationName }, until) =>
    `This code resets the password and two-step verification of ${name} (${email}) on ${installationName}, and revokes the account's access tokens. It works until ${until}.`,
  back: 'Use a different code',
  doneHeading: 'Password changed',
  done: 'Your password was changed, two-step verification was turned off, every session of this account has ended and its access tokens were revoked. Sign in with your new password.',
  signIn: 'Sign in',
  noAnswerRead: 'The installation did not answer. Check your connection and try again.',
  noAnswerUse: 'The installation did not answer, so your password may or may not have been changed. Try signing in with the new password; if that fails, run the recovery command again for a new code.',
  mayHaveChanged: 'Your password may already have been changed with this code. Try signing in with the new password.',
  signedInElsewhere: (name) => `This browser is still signed in as ${name}. Sign out of that account first, then sign in with your new password.`,
  // Reused refusals, their text unchanged (wording.md).
  busy: REFUSALS.signin_busy.message,
  updating: REFUSALS.updating.message,
  /** `admin_recovery_wait` with ‹time›: the server's message carries no duration (spec 3), as `setup_wait`'s. */
  wait: (seconds) => `Too many attempts with an administrator recovery code. Wait ${waitWording(seconds)} before trying again, or run the recovery command again for a new code.`,
});

/** True when the field holds nothing once spaces and dashes are removed (the empty-field rule, D-9): no request is sent. */
export function isEmptyAdminRecoveryCode(value) {
  return normaliseSetupCode(String(value ?? '')) === '';
}

// The refusals about the code itself, shown on the code field with the server's own message
// (wording.md). `admin_recovery_wait` is composed here with its time.
const CODE_REFUSALS = new Set([
  'admin_recovery_not_issued',
  'admin_recovery_clock',
  'admin_recovery_replaced',
  'admin_recovery_code_wrong',
  'admin_recovery_used',
  'admin_recovery_expired',
  'admin_recovery_account_unusable',
]);

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function errorOf(body) {
  return isObject(body?.error) ? body.error : {};
}

/** The wait's seconds: the body's `retryAfterSeconds` when it has them, else the `Retry-After` header. */
function waitSeconds(error, retryAfter) {
  if (Number.isFinite(error.retryAfterSeconds)) return error.retryAfterSeconds;
  return retryAfter === null || retryAfter === undefined ? undefined : Number(retryAfter);
}

/**
 * A refusal shared by the read and the use: `{ kind: 'code', message }` (shown on the code field),
 * `{ kind: 'general', message }` (busy or updating: the step stays) or null for any other.
 */
function sharedRefusal(error, retryAfter) {
  if (error.code === 'admin_recovery_wait') return { kind: 'code', message: ADMIN_RECOVERY_MESSAGES.wait(waitSeconds(error, retryAfter)) };
  if (CODE_REFUSALS.has(error.code)) return { kind: 'code', message: REFUSALS[error.code].message };
  if (error.code === 'invalid_input' && error.field === 'code') return { kind: 'code', message: ADMIN_RECOVERY_MESSAGES.shape };
  if (error.code === 'signin_busy') return { kind: 'general', message: ADMIN_RECOVERY_MESSAGES.busy };
  if (error.code === 'updating') return { kind: 'general', message: ADMIN_RECOVERY_MESSAGES.updating };
  return null;
}

/** The use's refusals that, after a use with no answer, may mean that use changed the password. */
const AFTER_NO_ANSWER_REFUSALS = new Set(['admin_recovery_used', 'admin_recovery_not_issued', 'admin_recovery_replaced']);

/**
 * Maps a read's reply to what the page shows. Returns one of
 * `{ kind: 'account', account }` (`{ name, email, installationName, expiresAt }`: step two),
 * `{ kind: 'code', message }` (a refusal of the code, on the code field), `{ kind: 'general', message }`
 * (busy or updating) or `{ kind: 'noAnswer', message }` (no answer, or any other reply, as the reset
 * page treats one: `https_required`, `origin_refused` and `internal_error` included).
 */
export function adminRecoveryReadOutcome(status, body, { retryAfter = null } = {}) {
  if (status >= 200 && status < 300) {
    // The expiry must be a date the page can word; anything else is no answer, never a broken page.
    const { name, email, installationName, expiresAt } = isObject(body) ? body : {};
    const account = { name, email, installationName, expiresAt };
    if (Object.values(account).every((value) => typeof value === 'string') && Number.isFinite(Date.parse(expiresAt))) {
      return { kind: 'account', account };
    }
    return { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerRead };
  }
  return sharedRefusal(errorOf(body), retryAfter) ?? { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerRead };
}

/**
 * Maps a use's reply to what the page shows. Returns one of `{ kind: 'done' }`,
 * `{ kind: 'code', message }` (a refusal of the code: back to step one with the message),
 * `{ kind: 'mayHaveChanged', message }` (`admin_recovery_used`, `admin_recovery_not_issued` or
 * `admin_recovery_replaced` on a use after a use with no answer, `afterNoAnswer`: that use may have
 * changed the password, the server answers a used current code "not issued" (D-4), and a Worker copy
 * still holding an older code answers "replaced" whether or not it did; review E4, orchestrator
 * ruling of 2026-12-08, widened by the whole-story review's #6 on 2026-12-09, both Claude's,
 * accepted on Kevin's instruction),
 * `{ kind: 'field', field: 'password' }` (the server refused the password; with `tooCommon: true` for one too
 * easy to guess, story 12.2), `{ kind: 'general', message }`
 * (busy or updating: nothing was changed) or `{ kind: 'noAnswer', message }` (no answer, or any other
 * reply: the password may or may not have been changed).
 */
export function adminRecoveryUseOutcome(status, body, { retryAfter = null, afterNoAnswer = false } = {}) {
  if (status >= 200 && status < 300) {
    return isObject(body) && Object.keys(body).length === 0 ? { kind: 'done' } : { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerUse };
  }
  const error = errorOf(body);
  if (afterNoAnswer && AFTER_NO_ANSWER_REFUSALS.has(error.code)) {
    return { kind: 'mayHaveChanged', message: ADMIN_RECOVERY_MESSAGES.mayHaveChanged };
  }
  if (error.code === 'invalid_input' && error.field === 'password') return { kind: 'field', field: 'password' };
  // Story 12.2: the password is one of those too easy to guess; the code was not used.
  if (error.code === 'password_too_common') return { kind: 'field', field: 'password', tooCommon: true };
  return sharedRefusal(error, retryAfter) ?? { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerUse };
}

/** Reads the account an administrator recovery code names (the code as typed, in the body only); resolves as `adminRecoveryReadOutcome` does. */
export async function readAdminRecovery(code, fetcher = fetch, { timeoutMs = ADMIN_RECOVERY_READ_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, READ_URL, JSON.stringify({ code }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerRead };
  return adminRecoveryReadOutcome(reply.status, reply.body, { retryAfter: reply.retryAfter });
}

/**
 * Sends the use (`{ code, password }`, both as typed: the server normalises them); resolves as
 * `adminRecoveryUseOutcome` does. `afterNoAnswer` says an earlier use on this step got no answer and
 * nothing since has settled it (done or a refusal of the code).
 */
export async function submitAdminRecoveryUse({ code, password, afterNoAnswer = false }, fetcher = fetch, { timeoutMs = ADMIN_RECOVERY_USE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, USE_URL, JSON.stringify({ code, password }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { kind: 'noAnswer', message: ADMIN_RECOVERY_MESSAGES.noAnswerUse };
  return adminRecoveryUseOutcome(reply.status, reply.body, { retryAfter: reply.retryAfter, afterNoAnswer });
}
