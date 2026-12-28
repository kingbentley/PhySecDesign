// My account's and the invitation page's talk with the server about two-step verification
// (story 1.5, spec 7; CAP-1, CAP-2, CAP-7, CAP-8; D-1, D-10, D-11, D-12, D-21), each reply mapped
// to what the page shows by a pure function, and the page's own rules: the key in groups of four,
// the authenticator entry's name and the recovery-codes file. No message here ever repeats what was
// typed; the secret, the URI and the codes are only returned to the caller, which keeps them in
// component state (never in storage, the address bar or a log).
//
// Imported only by the lazily loaded My account dialog, the set-up view and the invitation page,
// so the prototype's bundle does not carry it. It imports shared/twoStep.ts, so it is tested in
// server-tests/two-step-page-text.test.ts, not under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { SIGNIN_PASSWORD_MAX_UNITS } from '../../shared/signin.ts';
import { RECOVERY_CODE_COUNT, formatRecoveryCode, normaliseRecoveryCode } from '../../shared/twoStep.ts';
import { NO_ANSWER, appHeaders, postJson } from '../admin/postJson.js';
import { noteAnswered } from '../sync/connection.js';
import { SIGN_IN_MESSAGES, waitMessage } from '../admin/signInClient.js';
import { expiryWording } from '../admin/invitationRules.js';

export const TWO_STEP_STATE_URL = '/api/v1/account/two-step';
const START_URL = '/api/v1/account/two-step/start';
const CONFIRM_URL = '/api/v1/account/two-step/confirm';
const TURN_OFF_URL = '/api/v1/account/two-step/turn-off';
const RECOVERY_CODES_URL = '/api/v1/account/two-step/recovery-codes';

/** How long each request may take before it counts as no answer. Password checks include a slow hash. */
export const STATE_TIMEOUT_MS = 10000;
export const PASSWORD_TIMEOUT_MS = 30000;
export const CONFIRM_TIMEOUT_MS = 15000;

/** The download's file name (D-21). */
export const RECOVERY_CODES_FILE_NAME = 'site-survey-design-recovery-codes.txt';

/**
 * The page's wording (D-21, `wording.md`). The field checks reuse existing text: the password's is
 * the sign-in page's, the code's is the second step's field check (S-26).
 */
export const TWO_STEP_MESSAGES = {
  noKey: REFUSALS.deployment_key_missing.message,
  mismatch: REFUSALS.deployment_key_mismatch.message,
  recoveryStillWorks: 'You can still sign in with a recovery code.',
  turnedOff: 'Two-step verification is off.',
  copyCodesFailed: 'The codes could not be copied. Select them and copy them, or download them.',
  copyKeyFailed: 'The key could not be copied. Select it and copy it.',
  passwordField: `Enter your password, of at most ${SIGNIN_PASSWORD_MAX_UNITS} characters.`,
  codeField: 'Enter the 6 digits from your authenticator app.',
  // Story 12.1 (E01-REQ-13): made, perhaps, and never shown.
  mayBeOn: 'Two-step verification may be on, but its recovery codes cannot be shown. Sign in with your authenticator app, then make new codes in My account.',
  mayHaveFreshCodes: 'New recovery codes may have been made, but they cannot be shown. The old ones may no longer work. Make new ones.',
  // SCRUM-294: shown codes that another tab may have replaced.
  codesEnded: 'These recovery codes no longer work. They were replaced, or two-step verification was turned off, in another tab.',
  codesMayHaveEnded: 'These recovery codes may no longer work. They may have been replaced, or two-step verification turned off, in another tab.',
};

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function refusalOf(body) {
  return isObject(body?.error) ? body.error : {};
}

/** The key as shown: groups of four separated by spaces (D-6). */
export function groupedKey(secret) {
  return (secret.match(/.{1,4}/gu) ?? []).join(' ');
}

/** The authenticator entry's name as the app shows it (D-7): any ":" in either part becomes a space. */
export function entryName(installationName, email) {
  return `${installationName.replace(/:/gu, ' ')}:${email.replace(/:/gu, ' ')}`;
}

/** The set-up's sentence naming the entry (D-21). */
export function entryNameLine(installationName, email) {
  return `Choose a time-based key. The entry will be named ${entryName(installationName, email)}.`;
}

/** The QR image's accessible name (D-21). */
export function qrLabel(installationName) {
  return `QR code to add ${installationName} to your authenticator app`;
}

/**
 * The count line (D-21). With none left under a mismatched deployment key, where a fresh set cannot
 * be made, it says when one can (story 1.6, `wording.md`, deferred from story 1.5).
 */
export function recoveryCodesLeftLine(count, availability = 'available') {
  if (count !== 0) return `Recovery codes left: ${count} of ${RECOVERY_CODE_COUNT}`;
  return availability === 'key_mismatch'
    ? 'No recovery codes left. You can make a fresh set once the deployment key matches again.'
    : 'No recovery codes left. Make a fresh set so you can still sign in if you lose your phone.';
}

/** A recovery code as shown: four groups of four joined by hyphens (D-9). */
export function shownRecoveryCode(code) {
  const normalised = normaliseRecoveryCode(code);
  return normalised === null ? code : formatRecoveryCode(normalised);
}

/**
 * The recovery-codes file (D-21's "Download file"): LF line ends, `Made:` in local time as story
 * 1.4's expiry. `timeZone` is for tests; the page leaves it to the browser.
 */
export function recoveryCodesFile({ installationName, email, made, codes, timeZone }) {
  const lines = [
    'Site Survey Design recovery codes',
    `Installation: ${installationName}`,
    `Account: ${email}`,
    `Made: ${expiryWording(made, timeZone)}`,
    '',
    'Each code works once.',
    '',
    ...codes.map(shownRecoveryCode),
  ];
  return `${lines.join('\n')}\n`;
}

/** True when `body` is the state read's declared reply (`twoStepStateReply`). */
function isStateReply(body) {
  return isObject(body)
    && typeof body.enabled === 'boolean'
    && Number.isInteger(body.recoveryCodesRemaining)
    && body.recoveryCodesRemaining >= 0 && body.recoveryCodesRemaining <= RECOVERY_CODE_COUNT
    && ['available', 'no_key', 'key_mismatch'].includes(body.availability)
    && typeof body.email === 'string';
}

/**
 * Maps the state read's reply to what the dialog shows. Returns one of
 * `{ kind: 'state', state: { enabled, recoveryCodesRemaining, availability, email, required? } }`
 * (`required`, whether an administrator requires two-step verification for the account, story 1.11,
 * spec 7, D-18, when the reply carries it as a boolean),
 * `{ kind: 'signedOut', message }` (`not_signed_in`, or `access_changed` for a session ended by
 * deactivation, story 1.9's D-10; the refusal's own message, which the form shows when the session
 * read cannot be checked) or `{ kind: 'failed' }` ("could not be loaded").
 */
export function stateOutcome(status, body) {
  if (status >= 200 && status < 300) {
    if (!isStateReply(body)) return { kind: 'failed' };
    const { enabled, recoveryCodesRemaining, availability, email } = body;
    const state = { enabled, recoveryCodesRemaining, availability, email };
    if (typeof body.required === 'boolean') state.required = body.required;
    return { kind: 'state', state };
  }
  return signedOutOutcome(refusalOf(body).code) ?? { kind: 'failed' };
}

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

/** True when `codes` is a set of recovery codes as the server answers them. */
function isCodeSet(codes) {
  return Array.isArray(codes) && codes.length === RECOVERY_CODE_COUNT
    && codes.every((code) => typeof code === 'string' && normaliseRecoveryCode(code) !== null);
}

/**
 * Maps a refusal of one of the account actions to what the page shows. Returns one of
 * `{ kind: 'signedOut', message }` (as `stateOutcome`), `{ kind: 'field', field }` (`password` or `code`),
 * `{ kind: 'expired', message }` (`two_step_setup_expired`: back to the start),
 * `{ kind: 'accountChanged', message }` (`account_changed`, SCRUM-298: shown, then the host goes to the account
 * now signed in),
 * `{ kind: 'noAnswer', message }` (`may_have_been_saved`, story 12.1: the change may have been made) or
 * `{ kind: 'refused', message }` (shown in the alert; a code this page does not know is worded as a server fault).
 * @param {number} status
 * @param {unknown} body
 * @param {string | null} [retryAfter]
 */
export function refusalOutcome(status, body, retryAfter = null) {
  const error = refusalOf(body);
  switch (error.code) {
    case 'not_signed_in':
      return { kind: 'signedOut', message: REFUSALS.not_signed_in.message };
    case 'access_changed':
      return { kind: 'signedOut', message: REFUSALS.access_changed.message };
    case 'invalid_input':
      if (error.field === 'password' || error.field === 'code') return { kind: 'field', field: error.field };
      return { kind: 'refused', message: SIGN_IN_MESSAGES.invalid_input };
    case 'two_step_setup_expired':
      return { kind: 'expired', message: REFUSALS.two_step_setup_expired.message };
    // Another account signed in since the page was drawn: its binding was refused before anything was checked.
    case 'account_changed':
      return { kind: 'accountChanged', message: REFUSALS.account_changed.message };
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
      if (isRefusalCode(error.code)) return { kind: 'refused', message: REFUSALS[error.code].message };
      return { kind: 'refused', message: REFUSALS.internal_error.message };
  }
}

const isRefusalCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);

/** A change whose reply does not say what happened: it may have been made. */
const maybeSaved = () => ({ kind: 'noAnswer', message: REFUSALS.may_have_been_saved.message });

/** `refusalOutcome` for a change: a server fault of no known code leaves it unknown too. */
function changeRefusal(status, body, retryAfter) {
  if (status >= 500 && !isRefusalCode(refusalOf(body).code)) return maybeSaved();
  return refusalOutcome(status, body, retryAfter);
}

/**
 * Maps the start reply. Success is
 * `{ kind: 'started', setup: { setupId, secret, otpauthUri, installationName, email } }`;
 * otherwise as `refusalOutcome`.
 */
export function startOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && ['setupId', 'secret', 'otpauthUri', 'installationName', 'email'].every((key) => typeof body[key] === 'string')
      && /^[0-9a-f]{32}$/.test(body.setupId) && /^[A-Z2-7]+$/.test(body.secret) && body.otpauthUri.startsWith('otpauth://totp/')) {
      const { setupId, secret, otpauthUri, installationName, email } = body;
      return { kind: 'started', setup: { setupId, secret, otpauthUri, installationName, email } };
    }
    return { kind: 'refused', message: REFUSALS.internal_error.message };
  }
  return refusalOutcome(status, body, retryAfter);
}

/**
 * Maps a confirm or fresh-codes reply: `{ kind: 'codes', codes }` for confirm's `{ recoveryCodes }`,
 * and `{ kind: 'codes', codes, email }` for fresh codes' `{ recoveryCodes, email }` (story 1.6, D-9:
 * the email of the account whose password and code were checked); otherwise as `changeRefusal`, and a
 * success of another shape is `noAnswer`.
 */
export function codesOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && isCodeSet(body.recoveryCodes)) {
      const codes = body.recoveryCodes.map(shownRecoveryCode);
      if (!('email' in body)) return { kind: 'codes', codes };
      if (typeof body.email === 'string') return { kind: 'codes', codes, email: body.email };
    }
    return maybeSaved();
  }
  return changeRefusal(status, body, retryAfter);
}

/**
 * Maps the turn-off reply: `{ kind: 'off' }`, `noAnswer` for a success of another shape, or as `changeRefusal`.
 * @returns {{ kind: string, message?: string, field?: string }}
 */
export function turnOffOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && body.enabled === false) return { kind: 'off' };
    return maybeSaved();
  }
  return changeRefusal(status, body, retryAfter);
}

const NO_ANSWER_OUTCOME = { kind: 'refused', message: SIGN_IN_MESSAGES.network };

/** One GET of a JSON read under one deadline; resolves to `{ status, body }` or `NO_ANSWER`. */
async function getJson(fetcher, url, timeoutMs) {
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
    return { status: response.status, body };
  })().catch(() => NO_ANSWER);
  try {
    return await Promise.race([attempt, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the signed-in account's two-step state; resolves as `stateOutcome` does. */
export async function readTwoStepState(fetcher = fetch, { timeoutMs = STATE_TIMEOUT_MS } = {}) {
  const reply = await getJson(fetcher, TWO_STEP_STATE_URL, timeoutMs);
  if (reply === NO_ANSWER) return { kind: 'failed' };
  return stateOutcome(reply.status, reply.body);
}

async function post(fetcher, url, input, timeoutMs, loadHeaders, outcome) {
  const reply = await postJson(fetcher, url, JSON.stringify(input), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return NO_ANSWER_OUTCOME;
  return outcome(reply.status, reply.body, reply.retryAfter);
}

/**
 * A change's request: `noAnswer: true` is added when the outcome is not known (a reply that is lost, times out or
 * is `internal_error`, and one of kind `noAnswer`), so the change may have been made.
 */
async function change(fetcher, url, input, timeoutMs, loadHeaders, outcome) {
  const reply = await postJson(fetcher, url, JSON.stringify(input), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { ...NO_ANSWER_OUTCOME, noAnswer: true };
  const result = outcome(reply.status, reply.body, reply.retryAfter);
  return result.kind === 'noAnswer' || refusalOf(reply.body).code === 'internal_error' ? { ...result, noAnswer: true } : result;
}

/** Starts turning on with `{ accountId, password }`, `accountId` the account the page shows; resolves as `startOutcome` does. */
export function startTwoStep(input, fetcher = fetch, { timeoutMs = PASSWORD_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  return post(fetcher, START_URL, input, timeoutMs, loadHeaders, startOutcome);
}

/**
 * Confirms a set-up with `{ accountId, setupId, code }`; resolves as `codesOutcome` does, a reply of kind
 * `noAnswer` (`may_have_been_saved`, story 12.1; a success without the codes; a 5xx with no known refusal code)
 * saying that the codes cannot be shown. `noAnswer: true` (as `change` adds it) has the page read the session once
 * more: a set-up that was owed gives the session a new cookie (story 1.16, D-19). Any other known refusal (any
 * status, a busy or updating reply too) does not carry it.
 */
export async function confirmTwoStep(input, fetcher = fetch, { timeoutMs = CONFIRM_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const outcome = await change(fetcher, CONFIRM_URL, input, timeoutMs, loadHeaders, codesOutcome);
  return outcome.kind === 'noAnswer' ? { ...outcome, message: TWO_STEP_MESSAGES.mayBeOn } : outcome;
}

/** Turns off with `{ accountId, password }`; resolves as `turnOffOutcome` does, with `noAnswer: true` as `change` adds it. */
export function turnOffTwoStep(input, fetcher = fetch, { timeoutMs = PASSWORD_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  return change(fetcher, TURN_OFF_URL, input, timeoutMs, loadHeaders, turnOffOutcome);
}

/** Makes fresh recovery codes with `{ accountId, password, code }`; resolves as turning off does, `noAnswer: true` with its own message. */
export async function freshRecoveryCodes(input, fetcher = fetch, { timeoutMs = PASSWORD_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const outcome = await change(fetcher, RECOVERY_CODES_URL, input, timeoutMs, loadHeaders, codesOutcome);
  return outcome.noAnswer ? { ...outcome, message: TWO_STEP_MESSAGES.mayHaveFreshCodes } : outcome;
}
