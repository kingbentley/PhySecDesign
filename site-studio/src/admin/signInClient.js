// The sign-in page's and the account menu's talk with the server (story 1.3, S-26). The one
// failure message is the server's own refusal (CAP-2); the wait is composed here from the
// refusal's seconds with `waitWording` (D-8, A-19), the same for every email. No message here ever
// repeats what was typed or says whether an email has an account (AD-22, FR-67).
//
// This module imports only files Node can load as they are, so `tests/signin-client.test.mjs` runs
// it under `node --test`; the app's header comes from shared/routes.ts when a request is sent
// (`postJson.js`, whose one deadline covers that load and the request).
import { REFUSALS } from '../../shared/refusal.ts';
import { SIGN_OUT_ANSWERED_EVENT, SIGN_OUT_SENT_EVENT } from '../account/pageAccount.js';
import { NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { readSession } from './setupState.js';
import { waitWording } from './waitWording.js';

const SIGN_IN_URL = '/api/v1/session/sign-in';
const SECOND_STEP_URL = '/api/v1/session/second-step';
const SIGN_OUT_URL = '/api/v1/session/sign-out';
const LEAVE_URL = '/api/v1/session/leave-sign-in';

/** The fields in page order: the order a refusal's focus follows. */
export const SIGN_IN_FIELDS = ['email', 'password'];

export const SIGN_IN_MESSAGES = {
  failed: REFUSALS.signin_failed.message,
  busy: 'Site Survey Design is busy. Try again in a moment.',
  origin_refused: "Sign-in must be sent from this installation's own page. Open the sign-in page from its address and try again.",
  updating: 'Site Survey Design is updating. Try again in a moment.',
  https_required: "Sign-in must be sent over HTTPS. Open this installation's https:// address and sign in from there.",
  data_newer_than_build:
    'This installation holds data from a newer release of Site Survey Design than the one running here. Install that release or a newer one, then open this page again.',
  update_not_completed:
    'An update of this installation was not completed, so sign-in cannot run. Complete the update, then open this page again.',
  not_found: "This server does not offer sign-in at this address. Check that you opened this installation's own address.",
  invalid_input: 'Some of the details were not accepted. Check each field and try again.',
  network: 'The server could not be reached. Check the connection and try again.',
  other: 'Sign-in could not be completed. Try again.',
  // Story 12.1 (E01-REQ-10): the server stopped before it could answer, whether the password was right or wrong.
  mayHaveBeenSaved: 'The server was updating. Sign in again.',
};

/** D-8's sentence, composed on the page from the refusal's seconds (A-19). */
export function waitMessage(seconds) {
  return `Too many attempts. Wait ${waitWording(seconds)} before trying again.`;
}

/** A wait's seconds: the refusal's own, else the `Retry-After` header, else unknown. */
function waitSeconds(error, retryAfter) {
  if (Number.isFinite(error.retryAfterSeconds)) return error.retryAfterSeconds;
  return retryAfter === null || retryAfter === undefined ? undefined : Number(retryAfter);
}

/** The refusal's own message, or `shared/refusal.ts`'s for its code when the reply has none. */
function refusalMessage(error, code) {
  return typeof error.message === 'string' && error.message ? error.message : REFUSALS[code].message;
}

/**
 * Whether a 2xx body is a completed sign-in: it has a name. `signedIn` takes only the fields it knows, so a
 * field a newer server adds does not break a page already open.
 */
function isSignedInBody(body) {
  return Boolean(body) && typeof body === 'object' && typeof body.name === 'string';
}

/**
 * The completed sign-in for a body `isSignedInBody` accepted: `{ kind: 'signedIn', name }`, with
 * `accountId` when the reply names it as a string (an older server does not),
 * `passwordReset: { by, at }` (who issued the reset link, by their name at issue, and when it was
 * used) when the reply carries a notice of that shape (D-6), and `offerTwoStep: true` when the reply
 * offers two-step set-up (story 1.11, spec 7; D-14). A notice of any other shape, or an offer other
 * than `true`, is dropped: the sign-in itself completed.
 */
function signedIn(body) {
  const result = { kind: 'signedIn', name: body.name };
  if (typeof body.accountId === 'string') result.accountId = body.accountId;
  const notice = body.passwordReset;
  if (notice && typeof notice === 'object' && typeof notice.by === 'string' && typeof notice.at === 'string' && !Number.isNaN(Date.parse(notice.at))) {
    result.passwordReset = { by: notice.by, at: notice.at };
  }
  if (body.offerTwoStep === true) result.offerTwoStep = true;
  return result;
}

/**
 * Maps a sign-in reply to what the page shows. `body` is the parsed JSON or `null`;
 * `retryAfter` is the `Retry-After` header or `null`. Returns one of
 * `{ kind: 'signedIn', name, accountId?, passwordReset?, offerTwoStep? }` (the notice, D-6; the offer, D-14), `{ kind: 'secondStep' }` (story 1.5, D-12: the account has two-step
 * verification on, and the page asks for a code), `{ kind: 'field', field }` (the page words the
 * field's message) or `{ kind: 'refused', message }`.
 */
export function signInOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    const keys = body && typeof body === 'object' ? Object.keys(body) : [];
    if (isSignedInBody(body)) return signedIn(body);
    if (keys.length === 1 && body.secondStep === true) return { kind: 'secondStep' };
    return { kind: 'refused', message: SIGN_IN_MESSAGES.other };
  }
  const error = body?.error ?? {};
  switch (error.code) {
    case 'signin_failed':
      // The server's own words: one message for every email, account and fault (CAP-2).
      return { kind: 'refused', message: typeof error.message === 'string' && error.message ? error.message : SIGN_IN_MESSAGES.failed };
    case 'signin_wait':
      return { kind: 'refused', message: waitMessage(waitSeconds(error, retryAfter)) };
    case 'signin_busy':
      return { kind: 'refused', message: SIGN_IN_MESSAGES.busy };
    case 'invalid_input':
      if (SIGN_IN_FIELDS.includes(error.field)) return { kind: 'field', field: error.field };
      return { kind: 'refused', message: SIGN_IN_MESSAGES.invalid_input };
    case 'origin_refused':
    case 'updating':
    case 'https_required':
    case 'data_newer_than_build':
    case 'update_not_completed':
    case 'not_found':
      return { kind: 'refused', message: SIGN_IN_MESSAGES[error.code] };
    case 'method_not_allowed':
    case 'not_available':
      return { kind: 'refused', message: SIGN_IN_MESSAGES.not_found };
    case 'may_have_been_saved':
      return { kind: 'refused', message: SIGN_IN_MESSAGES.mayHaveBeenSaved };
    default:
      return { kind: 'refused', message: SIGN_IN_MESSAGES.other };
  }
}

/**
 * Maps a second-step reply (story 1.5, D-13) to what the page shows, as `signInOutcome` does.
 * Returns one of
 * - `{ kind: 'signedIn', name, accountId?, passwordReset?, offerTwoStep? }`: the code was right, a session is set
 *   (with the notice and the offer when the reply carries them, D-6, D-14);
 * - `{ kind: 'refused', message }`: a wrong or used code or recovery code, or any other failure;
 *   the page stays on the second step and keeps the field's value;
 * - `{ kind: 'restart', message }`: the pending sign-in has ended (`second_step_expired`, or a wait
 *   began, `signin_wait`) or may have been used up (`may_have_been_saved`, story 12.1); the page
 *   returns to the password form with the message;
 * - `{ kind: 'keyMismatch', message }`: codes cannot be checked on this installation; the page
 *   offers the recovery code (finding 26);
 * - `{ kind: 'field', field: 'code' }`: the server did not accept the field's form.
 * No message holds what was typed.
 */
export function secondStepOutcome(status, body, retryAfter = null) {
  if (status >= 200 && status < 300) {
    if (isSignedInBody(body)) return signedIn(body);
    return { kind: 'refused', message: SIGN_IN_MESSAGES.other };
  }
  const error = body?.error ?? {};
  switch (error.code) {
    case 'second_step_code_wrong':
    case 'second_step_recovery_code_wrong':
      return { kind: 'refused', message: refusalMessage(error, error.code) };
    case 'second_step_expired':
      return { kind: 'restart', message: refusalMessage(error, error.code) };
    case 'signin_wait':
      return { kind: 'restart', message: waitMessage(waitSeconds(error, retryAfter)) };
    case 'may_have_been_saved':
      return { kind: 'restart', message: SIGN_IN_MESSAGES.mayHaveBeenSaved };
    case 'deployment_key_mismatch':
      return { kind: 'keyMismatch', message: refusalMessage(error, error.code) };
    case 'invalid_input':
      if (error.field === 'code') return { kind: 'field', field: 'code' };
      return { kind: 'refused', message: SIGN_IN_MESSAGES.invalid_input };
    default:
      // Every other code and a reply of no known shape, worded as for the first step.
      return signInOutcome(status, body, retryAfter);
  }
}

/**
 * Sends the second step `{ method: 'code' | 'recovery', code }` (the code already normalised by the
 * page); resolves as `secondStepOutcome` does, or refused with the network message when there is no
 * answer within the deadline.
 */
export async function submitSecondStep(input, fetcher = fetch, { timeoutMs = SIGN_IN_TIMEOUT_MS, loadHeaders = appHeaders, signal, onResponse } = {}) {
  const reply = await postJson(fetcher, SECOND_STEP_URL, JSON.stringify({ method: input.method, code: input.code }), { timeoutMs, loadHeaders, signal, onResponse });
  if (reply === NO_ANSWER) return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
  return secondStepOutcome(reply.status, reply.body, reply.retryAfter);
}

/** True only when the sign-out reply confirms the caller is no longer signed in (E-6). */
export function signOutConfirmed(status, body) {
  return status >= 200 && status < 300 && body?.signedIn === false;
}

/**
 * How long each request may take, loading the app's header included, before it counts as no
 * answer. Signing in includes a deliberately slow hash, as accepting an invitation does.
 */
export const SIGN_IN_TIMEOUT_MS = 30000;
export const SIGN_OUT_TIMEOUT_MS = 15000;

/**
 * Whether the reply to a sign-in, `reply`, leaves open that it made a session: it is neither a completed sign-in, nor
 * the asking for a second step, nor a refusal of the server's own. `onUnsure()` of `submitSignIn` hears of one, and
 * `onBegun()` of a success as soon as its headers are there.
 */
function mayHaveSignedIn(reply) {
  if (reply === NO_ANSWER) return true;
  const { status, body } = reply;
  if (status >= 200 && status < 300) return !isSignedInBody(body) && body?.secondStep !== true;
  const code = body?.error?.code;
  return code === 'may_have_been_saved' || code === 'internal_error' || !Object.hasOwn(REFUSALS, code ?? '');
}

/**
 * Sends the sign-in request; resolves as `signInOutcome` does, or refused with the network message
 * when there is no answer within the deadline (a stalled header load included).
 */
export async function submitSignIn(input, fetcher = fetch, { timeoutMs = SIGN_IN_TIMEOUT_MS, loadHeaders = appHeaders, onBegun, onUnsure } = {}) {
  // A reply that succeeds may have set its cookie before its body is read, and the body may not come.
  const reply = await postJson(fetcher, SIGN_IN_URL, JSON.stringify(input), { timeoutMs, loadHeaders, onResponse: ({ status }) => { if (status >= 200 && status < 300) onBegun?.(); } });
  if (mayHaveSignedIn(reply)) onUnsure?.();
  if (reply === NO_ANSWER) return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
  return signInOutcome(reply.status, reply.body, reply.retryAfter);
}

/**
 * One second-step request that the page can abandon (pull request 13, review round 2; orchestrator
 * ruling of 2026-11-24): `send(input)` resolves to the outcomes `secondStepOutcome` gives, except
 * that a 200 whose body did not arrive is settled by a session read (see below), and a refusal from a
 * read that failed carries `endSession: true` (the page then ends the session this sign-in may have made,
 * as "Back to sign in" does; review round 4); `abandon()` aborts
 * it, so a reply whose headers have not arrived is dropped by the browser with its cookies, and
 * answers true only when a success's headers had already arrived (the browser then holds the
 * session the server set, which the page must end). A request that has already settled is not
 * abandoned (false).
 */
export function createSecondStepRun(fetcher = fetch, { timeoutMs = SIGN_IN_TIMEOUT_MS, loadHeaders = appHeaders, sessionReader = readSession, onBegun } = {}) {
  const controller = new AbortController();
  let status = null;
  let settled = false;
  let unanswered = false;
  async function send(input) {
    const reply = await postJson(fetcher, SECOND_STEP_URL, JSON.stringify({ method: input.method, code: input.code, run: input.run }), {
      timeoutMs,
      loadHeaders,
      signal: controller.signal,
      onResponse: (response) => {
        status = response.status;
        // A success may have set its cookie before its body is read (version 6 story 2.3, INV-1).
        if (status >= 200 && status < 300) onBegun?.();
      },
    });
    const bodyMissing = reply === NO_ANSWER ? status === 200 && !controller.signal.aborted : reply.status === 200 && reply.bodyUnreadable;
    // No answer to go by: the server may have done the step all the same.
    const code = reply === NO_ANSWER ? undefined : reply.body?.error?.code;
    unanswered = reply === NO_ANSWER || bodyMissing || code === 'may_have_been_saved' || code === 'internal_error'
      || (reply.status >= 500 && !Object.hasOwn(REFUSALS, code))
      // A success that is not the declared one may have made the session too.
      || (reply.status >= 200 && reply.status < 300 && !isSignedInBody(reply.body));
    if (reply !== NO_ANSWER && !bodyMissing) return secondStepOutcome(reply.status, reply.body, reply.retryAfter);
    if (!bodyMissing) return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
    // A 200 whose body did not arrive (the time limit passed, or it was cut off): its headers may
    // have set the session, or may be an intermediary's. The session read tells: signed in is a
    // sign-in (the name and account from the session); signed out, or a read that fails, is the existing
    // refusal. A complete body of the wrong shape stays a refusal (pull request 13, review round 3;
    // orchestrator ruling of 2026-11-25). A read that fails (or throws) cannot rule out that the
    // browser holds the session, so its refusal asks the page to end it (`endSession`; review round
    // 4, orchestrator ruling of 2026-11-25); signed out needs no `endSession`, and the step, being unanswered, is
    // left when the person leaves it. The read runs inside this
    // run but takes no signal (it has its own deadline): leaving the second step meanwhile discards
    // its result, and the page leaves it as on any abandon.
    let session;
    try {
      session = await sessionReader(fetcher);
    } catch {
      session = { kind: 'unknown' };
    }
    if (controller.signal.aborted) return { kind: 'refused', message: SIGN_IN_MESSAGES.network };
    if (session.kind === 'signedIn') return { kind: 'signedIn', name: session.name, accountId: session.accountId };
    if (session.kind === 'signedOut') return { kind: 'refused', message: SIGN_IN_MESSAGES.other };
    return { kind: 'refused', message: SIGN_IN_MESSAGES.other, endSession: true };
  }
  return {
    send: (input) => send(input).finally(() => { settled = true; }),
    /** After `send`: whether the server may have done the step without the page learning it. */
    get unanswered() { return unanswered; },
    abandon() {
      if (settled) return false;
      controller.abort();
      return status === 200;
    },
  };
}

const FORGOT_URL = '/api/v1/password/forgot';

/** "Forgot password" (story 1.17, spec 8; S-26): every line the page shows, from wording.md word for word. */
export const FORGOT_MESSAGES = {
  control: 'Forgot password',
  withoutEmail: REFUSALS.password_reset_email_off.message,
  heading: 'Reset your password',
  lead: 'Enter your email. If it has an account here, we will send a link to set a new password.',
  field: 'Email',
  send: 'Send reset link',
  sending: 'Sending…',
  reply: 'If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.',
  failed: 'We could not send that request. Check the connection and try again.',
  // Story 12.1 (E01-REQ-22): the same for every email, as `reply` is.
  mayBeReceived: 'Your request may have been received. If no message arrives in a few minutes, try again.',
  back: 'Back to sign in',
};

/** The refusals with a status of 500 or more that are answered before a request is received. */
const FORGOT_NOT_RECEIVED = new Set(['updating', 'data_newer_than_build', 'update_not_completed']);

/**
 * Maps the "Forgot password" reply to what the page shows (D-5, D-16): `{ kind: 'sent' }` for the one
 * reply `{}`, whatever the email; `{ kind: 'off' }` when email is not working
 * (`password_reset_email_off`); `{ kind: 'field', field: 'email' }` when the email was not accepted;
 * `{ kind: 'failed' }` for any other refusal that says the request was not received; and
 * `{ kind: 'mayBeReceived' }` for a reply that leaves it unknown (story 12.1, E01-REQ-22):
 * `may_have_been_saved`, a fault, or a reply of no known shape. None of them depends on the email.
 */
export function passwordForgotOutcome(status, body) {
  if (status >= 200 && status < 300) {
    const isEmpty = body && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0;
    return isEmpty ? { kind: 'sent' } : { kind: 'mayBeReceived' };
  }
  const error = body?.error ?? {};
  if (error.code === 'password_reset_email_off') return { kind: 'off' };
  if (error.code === 'invalid_input' && error.field === 'email') return { kind: 'field', field: 'email' };
  if (status >= 500 && !FORGOT_NOT_RECEIVED.has(error.code)) return { kind: 'mayBeReceived' };
  return { kind: 'failed' };
}

/**
 * Sends the "Forgot password" request `{ email }`; resolves as `passwordForgotOutcome` does, or to
 * `{ kind: 'mayBeReceived' }` when there is no answer within the deadline: the request may have
 * arrived. It changes no session, so the page does not count it as a sign-in in flight.
 */
export async function requestPasswordReset(input, fetcher = fetch, { timeoutMs = SIGN_IN_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, FORGOT_URL, JSON.stringify({ email: input.email }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER) return { kind: 'mayBeReceived' };
  return passwordForgotOutcome(reply.status, reply.body);
}

/**
 * Sends the sign-out request; resolves to true only when the server confirmed it, and to false
 * for any other reply and when there is no answer within the deadline (the page then says that the
 * person may still be signed in).
 */
export async function requestSignOut(fetcher = fetch, { timeoutMs = SIGN_OUT_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  // Told here, for every one that sends it (account/pageAccount.js): the server may end the session whatever is heard.
  const request = {};
  globalThis.window?.dispatchEvent(new CustomEvent(SIGN_OUT_SENT_EVENT, { detail: request }));
  const reply = await postJson(fetcher, SIGN_OUT_URL, '{}', { timeoutMs, loadHeaders });
  const isConfirmed = reply !== NO_ANSWER && signOutConfirmed(reply.status, reply.body);
  globalThis.window?.dispatchEvent(new CustomEvent(SIGN_OUT_ANSWERED_EVENT, { detail: { request, isConfirmed } }));
  return isConfirmed;
}

/** A name for one password submit (SCRUM-293): 16 random bytes as hex, kept in memory only. */
export function newSignInRun() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Ends only what the password submit named `run` made (SCRUM-293). Resolves to whether that sign-in had
 * made a session, or to null when the server did not confirm.
 */
export async function requestLeaveSignIn(run, fetcher = fetch, { timeoutMs = SIGN_OUT_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, LEAVE_URL, JSON.stringify({ run }), { timeoutMs, loadHeaders });
  if (reply === NO_ANSWER || reply.status < 200 || reply.status >= 300) return null;
  return typeof reply.body?.sessionEnded === 'boolean' ? reply.body.sessionEnded : null;
}
