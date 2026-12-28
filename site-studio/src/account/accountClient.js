// My account's talk with the server about the account itself (story 1.6, spec 6; CAP-1 to CAP-4;
// D-4, D-5, D-7, D-8, D-17, D-18): the account read that fills Profile and "Where you're signed in",
// the name change, the password change and "Sign out everywhere else", each reply mapped to what
// the dialog shows by a pure function, as twoStepClient.js does, and the session list's wording.
// Every change sends the `accountId` the dialog shows (D-8). No message here repeats what was typed
// (AD-22); passwords are only passed through to the request, never kept or logged. Its access tokens
// are accessTokensClient.js's (story 1.19), which uses the read, the refusals and a message from here.
//
// Imported only by the lazily loaded My account dialog. It imports shared/, so it is tested in
// server-tests/account-page-text.test.ts, not under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { normalisePassword, personNameField } from '../../shared/setup.ts';
import { nameMessage } from '../../shared/showableName.ts';
import { passwordRules } from '../../shared/invitation.ts';
import { NO_ANSWER, appHeaders, postJson } from '../admin/postJson.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { noteAnswered } from '../sync/connection.js';
import { SIGN_IN_MESSAGES, waitMessage } from '../admin/signInClient.js';
import { ACCEPT_FIELD_MESSAGES, expiryWording } from '../admin/invitationRules.js';

export const ACCOUNT_URL = '/api/v1/account';
const NAME_URL = '/api/v1/account/name';
const PASSWORD_URL = '/api/v1/account/password';
const SIGN_OUT_OTHERS_URL = '/api/v1/account/sessions/sign-out-others';

/** How long each request may take before it counts as no answer. The password change runs two slow hashes. */
export const ACCOUNT_READ_TIMEOUT_MS = 10000;
export const NAME_TIMEOUT_MS = 15000;
export const PASSWORD_CHANGE_TIMEOUT_MS = 30000;
export const SIGN_OUT_OTHERS_TIMEOUT_MS = 15000;

/** "Last used now" while the current session's last use is within this long (`wording.md`). */
export const LAST_USED_NOW_MS = 60000;

/** The dialog's wording (D-17, `wording.md`), the reused lines taken from their sources. */
export const ACCOUNT_MESSAGES = {
  loadFailed: 'My account could not be loaded. Check the connection and try again.',
  nameHint: '1 to 80 characters.',
  emailNote: 'Ask an administrator to change your email.',
  nameSaved: 'Name saved.',
  nameField: ACCEPT_FIELD_MESSAGES.name,
  passwordIntro: 'Changing your password signs you out everywhere else.',
  currentPasswordField: 'Enter your current password.',
  newPasswordField: ACCEPT_FIELD_MESSAGES.password,
  newPasswordIsEmail: ACCEPT_FIELD_MESSAGES.passwordIsEmail,
  newPasswordServer: ACCEPT_FIELD_MESSAGES.passwordServer,
  // Story 12.2: only the server holds the list of common passwords.
  newPasswordTooCommon: ACCEPT_FIELD_MESSAGES.passwordTooCommon,
  newPasswordAgain: ACCEPT_FIELD_MESSAGES.passwordAgain,
  passwordNoAnswer: 'The change may have been made. If your current password no longer works, sign in with the new one.',
  onlyThisDevice: 'You are signed in only on this device.',
  unknownDevice: 'Unknown device',
  addressNotKnown: 'Address not known',
  thisDevice: 'This device',
  // Story 1.19 (D-5): beside the password change and "Sign out everywhere else", neither of which ends a token.
  tokensKeepWorking: 'Your access tokens keep working. Revoke any you do not recognise under Access tokens.',
};

/** The line after a password change (`wording.md`). */
export function passwordChangedLine(count) {
  if (count === 0) return 'Password changed.';
  if (count === 1) return 'Password changed. You were signed out of 1 other session.';
  return `Password changed. You were signed out of ${count} other sessions.`;
}

/** The line after "Sign out everywhere else" (`wording.md`). */
export function signedOutOthersLine(count) {
  if (count === 0) return 'No other session was signed in.';
  return count === 1 ? 'Signed out of 1 other session.' : `Signed out of ${count} other sessions.`;
}

/** A session's first line: the device label the server made ("‹browser› on ‹system›", D-4), or "Unknown device". */
export function deviceLine(device) {
  return typeof device === 'string' && device.length > 0 ? device : ACCOUNT_MESSAGES.unknownDevice;
}

/**
 * A session's second line: "Last used ‹local date and time›" in story 1.4's expiry format, or, for
 * the current session within the last minute (and not after this browser's clock), "Last used now". `timeZone` is for tests.
 * @param {string} lastUsedAt
 * @param {{ current?: boolean, now?: number, timeZone?: string }} [options]
 */
export function lastUsedLine(lastUsedAt, { current = false, now = Date.now(), timeZone } = {}) {
  const at = Date.parse(lastUsedAt);
  // Not for a time after this browser's clock (one behind the server's): pull request 14, review round 1.
  if (current && Number.isFinite(at) && now - at >= 0 && now - at < LAST_USED_NOW_MS) return 'Last used now';
  return `Last used ${expiryWording(lastUsedAt, timeZone)}`;
}

/**
 * A country's name in English from its two-letter code (D-4, finding 29): `Intl.DisplayNames`, its
 * `of()` wrapped, so a code it refuses or has no name for gives the code itself.
 */
export function countryName(code) {
  if (typeof code !== 'string' || code.length === 0) return '';
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }).of(code);
    return typeof name === 'string' && name.length > 0 ? name : code;
  } catch {
    return code;
  }
}

/** The place: "‹city›, ‹country name›", the country name alone, or nothing (a city without a country shows nothing). */
export function placeLine({ city, country }) {
  const name = countryName(country);
  if (!name) return '';
  return typeof city === 'string' && city.length > 0 ? `${city}, ${name}` : name;
}

/** A session's third line: "Address ‹address›" or "Address not known", then " · ‹place›" where known. */
export function addressLine({ address, city, country }) {
  const shown = typeof address === 'string' && address.length > 0 ? `Address ${address}` : ACCOUNT_MESSAGES.addressNotKnown;
  const place = placeLine({ city, country });
  return place ? `${shown} · ${place}` : shown;
}

/** The name field's check (story 1.2's rule, trimmed, 1 to 80 characters): the message, or ''. */
export function checkName(name) {
  return personNameField.safeParse(name).success ? '' : nameMessage(name, ACCOUNT_MESSAGES.nameField);
}

/**
 * Checks the password form (`{ currentPassword, newPassword, newPasswordAgain }`) against the
 * account's email: each field at fault mapped to its message. A new password that breaks a listed
 * rule cannot be sent.
 */
export function checkPasswordFields(values, email) {
  const errors = {};
  if (values.currentPassword.length === 0) errors.currentPassword = ACCOUNT_MESSAGES.currentPasswordField;
  const [length, notEmail] = passwordRules(values.newPassword, email);
  if (!length.met) errors.newPassword = ACCOUNT_MESSAGES.newPasswordField;
  else if (!notEmail.met) errors.newPassword = ACCOUNT_MESSAGES.newPasswordIsEmail;
  // Checked whatever the new password's own fault, so one submit names both problems.
  if (normalisePassword(values.newPasswordAgain) !== normalisePassword(values.newPassword)) {
    errors.newPasswordAgain = ACCOUNT_MESSAGES.newPasswordAgain;
  }
  return errors;
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isNullableString = (value) => value === null || typeof value === 'string';

function isSession(value) {
  return isObject(value)
    && typeof value.current === 'boolean'
    && isNullableString(value.device)
    && typeof value.lastUsedAt === 'string' && Number.isFinite(Date.parse(value.lastUsedAt))
    && isNullableString(value.address)
    && isNullableString(value.city)
    && isNullableString(value.country);
}

/**
 * Maps the account read's reply (`accountReply`). Returns
 * `{ kind: 'account', account: { accountId, name, email, sessions } }`, `{ kind: 'signedOut', message }`
 * (`not_signed_in`, or `access_changed` for a session ended by deactivation, story 1.9's D-10; the
 * refusal's own message, which the form shows when the session read cannot be checked) or
 * `{ kind: 'failed' }` ("could not be loaded").
 */
export function accountOutcome(status, body) {
  if (status >= 200 && status < 300) {
    if (!isObject(body) || typeof body.accountId !== 'string' || typeof body.name !== 'string'
      || typeof body.email !== 'string' || !Array.isArray(body.sessions) || !body.sessions.every(isSession)) {
      return { kind: 'failed' };
    }
    const sessions = body.sessions.map(({ current, device, lastUsedAt, address, city, country }) => ({ current, device, lastUsedAt, address, city, country }));
    return { kind: 'account', account: { accountId: body.accountId, name: body.name, email: body.email, sessions } };
  }
  return signedOutOutcome(isObject(body?.error) ? body.error.code : null) ?? { kind: 'failed' };
}

const CHANGE_FIELDS = ['name', 'currentPassword', 'newPassword'];

/**
 * The lost session's outcome for a refusal code, or null: `not_signed_in`, and `access_changed`,
 * which the gate answers every request of a session ended by deactivation (story 1.9's D-10), each
 * with its own message.
 */
function signedOutOutcome(code) {
  if (code === 'not_signed_in') return { kind: 'signedOut', message: REFUSALS.not_signed_in.message };
  if (code === 'access_changed') return { kind: 'signedOut', message: REFUSALS.access_changed.message };
  return null;
}

/**
 * Maps a refusal of one of the account changes. Returns one of `{ kind: 'signedOut', message }`,
 * `{ kind: 'accountChanged', message }` (D-8: shown by the form), `{ kind: 'field', field, message? }`
 * (`account_password_wrong` by Current password and `password_too_common` by New password, each with its
 * message; `invalid_input` naming a field, which the page words), `{ kind: 'noAnswer', message }`
 * (`may_have_been_saved`, story 12.1: the page reads the account again) or `{ kind: 'refused', message }`.
 * @param {number} status
 * @param {unknown} body
 * @param {string | null} [retryAfter]
 */
export function changeRefusal(status, body, retryAfter = null) {
  const error = isObject(body?.error) ? body.error : {};
  switch (error.code) {
    case 'not_signed_in':
      return { kind: 'signedOut', message: REFUSALS.not_signed_in.message };
    case 'access_changed':
      return { kind: 'signedOut', message: REFUSALS.access_changed.message };
    case 'account_changed':
      return { kind: 'accountChanged', message: REFUSALS.account_changed.message };
    case 'account_password_wrong':
      return { kind: 'field', field: 'currentPassword', message: REFUSALS.account_password_wrong.message };
    case 'password_too_common':
      return { kind: 'field', field: 'newPassword', message: ACCOUNT_MESSAGES.newPasswordTooCommon };
    case 'invalid_input':
      if (CHANGE_FIELDS.includes(error.field)) return { kind: 'field', field: error.field };
      return { kind: 'refused', message: SIGN_IN_MESSAGES.invalid_input };
    case 'signin_wait': {
      const seconds = Number.isFinite(error.retryAfterSeconds)
        ? error.retryAfterSeconds
        : retryAfter === null || retryAfter === undefined ? undefined : Number(retryAfter);
      return { kind: 'refused', message: waitMessage(seconds) };
    }
    case 'signin_busy':
      return { kind: 'refused', message: SIGN_IN_MESSAGES.busy };
    case 'updating':
      return { kind: 'refused', message: SIGN_IN_MESSAGES.updating };
    case 'may_have_been_saved':
      return { kind: 'noAnswer', message: REFUSALS.may_have_been_saved.message };
    default:
      if (typeof error.code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, error.code)) {
        return { kind: 'refused', message: REFUSALS[error.code].message };
      }
      return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
  }
}

/**
 * Maps the name change's reply: `{ kind: 'saved', name }` (the name as stored), or as `changeRefusal`.
 * @param {number} status
 * @param {unknown} body
 * @param {string | null} [retryAfter]
 */
export function nameOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && typeof body.name === 'string') return { kind: 'saved', name: body.name };
    return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
  }
  return changeRefusal(status, body, retryAfter);
}

/**
 * Maps a password change's or a sign-out of others' reply: `{ kind: 'done', sessionsEnded }`, or as `changeRefusal`.
 * @param {number} status
 * @param {unknown} body
 * @param {string | null} [retryAfter]
 */
export function sessionsEndedOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && Number.isInteger(body.sessionsEnded) && body.sessionsEnded >= 0) {
      return { kind: 'done', sessionsEnded: body.sessionsEnded };
    }
    return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
  }
  return changeRefusal(status, body, retryAfter);
}

/**
 * One GET of JSON under one deadline, for the account read and the access tokens' (story 1.19): `{ status, body }`, the
 * body null when it is not JSON, or `NO_ANSWER`.
 */
export async function getJson(fetcher, url, timeoutMs) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(NO_ANSWER);
    }, timeoutMs);
  });
  const attempt = (async () => {
    const response = await fetcher(url, {
      headers: { accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    noteAnswered();
    let body = null;
    try { body = await response.json(); } catch { body = null; }
    // Story 1.11, spec 7 (D-17): a session that must set up two-step verification first.
    noteTwoStepSetupRequired(body);
    return { status: response.status, body };
  })().catch(() => NO_ANSWER);
  try {
    return await Promise.race([attempt, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** One GET of the account read under one deadline; resolves as `accountOutcome` does, `failed` on no answer. */
export async function readAccount(fetcher = fetch, { timeoutMs = ACCOUNT_READ_TIMEOUT_MS } = {}) {
  const reply = await getJson(fetcher, ACCOUNT_URL, timeoutMs);
  return reply === NO_ANSWER ? { kind: 'failed' } : accountOutcome(reply.status, reply.body);
}

const NETWORK = { kind: 'refused', message: SIGN_IN_MESSAGES.network };

/** Saves the name with `{ accountId, name }`; resolves as `nameOutcome` does. */
export async function saveName(input, fetcher = fetch, { timeoutMs = NAME_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, NAME_URL, JSON.stringify(input), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return NETWORK;
  return nameOutcome(reply.status, reply.body, reply.retryAfter);
}

/**
 * Changes the password with `{ accountId, currentPassword, newPassword }`; resolves as
 * `sessionsEndedOutcome` does. No answer within the time limit, a reply whose body could not be
 * read, or `may_have_been_saved` (story 12.1, E01-REQ-12) is `{ kind: 'noAnswer', message }`: the
 * change may have been made (finding 27), so the generic refusal is never shown for it. So are a
 * success that does not say what it did, and a 5xx with no code this page knows (story 12.2).
 */
export async function changePassword(input, fetcher = fetch, { timeoutMs = PASSWORD_CHANGE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, PASSWORD_URL, JSON.stringify(input), { timeoutMs, loadHeaders });
  const unanswered = { kind: 'noAnswer', message: ACCOUNT_MESSAGES.passwordNoAnswer };
  if (reply === NO_ANSWER || reply.bodyUnreadable) return unanswered;
  const code = reply.body?.error?.code;
  if (code === 'may_have_been_saved' || (reply.status >= 500 && !Object.hasOwn(REFUSALS, code))) return unanswered;
  const outcome = sessionsEndedOutcome(reply.status, reply.body, reply.retryAfter);
  return reply.status >= 200 && reply.status < 300 && outcome.kind !== 'done' ? unanswered : outcome;
}

/** "Sign out everywhere else" with `{ accountId }`; resolves as `sessionsEndedOutcome` does. */
export async function signOutOthers(input, fetcher = fetch, { timeoutMs = SIGN_OUT_OTHERS_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, SIGN_OUT_OTHERS_URL, JSON.stringify(input), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return NETWORK;
  return sessionsEndedOutcome(reply.status, reply.body, reply.retryAfter);
}
