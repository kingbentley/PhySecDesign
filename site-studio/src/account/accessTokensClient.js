// My account's talk with the server about access tokens (story 1.19, build 10; D-2, D-5, D-16, D-20): the list's read,
// Create and Revoke, each reply mapped to what the page shows by a pure function, as accountClient.js does; and a
// token's state, the days typed, the Create panel's checks and the wording (`wording.md`). A new token is only passed
// from the reply to its caller, and the password only to the request: neither is kept, logged or put in a message.
//
// Imported only by the lazily loaded My account dialog. It imports shared/, so its test loads it through a hook.
import {
  ACCESS_TOKEN_DAYS_MIN,
  ACCESS_TOKEN_NAME_MAX,
  ACCESS_TOKEN_PROJECTS_MAX,
  accessTokenCreateReply,
  accessTokenNameField,
  accessTokenRevokeReply,
  accessTokensReply,
} from '../../shared/accessTokens.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, appHeaders, postJson } from '../admin/postJson.js';
import { expiryWording } from '../admin/invitationRules.js';
import { ACCOUNT_MESSAGES, changeRefusal, getJson } from './accountClient.js';

export const ACCESS_TOKENS_URL = '/api/v1/account/access-tokens';
export const ACCESS_TOKEN_REVOKE_URL = '/api/v1/account/access-tokens/revoke';

/** How long each request may take before it counts as no answer. Create checks the password, a slow hash. */
export const TOKENS_READ_TIMEOUT_MS = 10000;
export const CREATE_TIMEOUT_MS = 30000;
export const REVOKE_TIMEOUT_MS = 15000;

const DAY_MS = 24 * 60 * 60 * 1000;
/** A token with this long left, or less, expires soon. */
const EXPIRES_SOON_MS = 7 * DAY_MS;

/** The lines more than one part shows, or that a test compares (`wording.md`); the others stand where they are shown. */
export const TOKEN_MESSAGES = {
  loadFailed: 'Access tokens could not be loaded. Check the connection and try again.',
  lowered: 'The longest lifetime was lowered.',
  nameField: `Enter a name of 1 to ${ACCESS_TOKEN_NAME_MAX} characters, without double quotes or hidden characters.`,
  projectsNone: 'Choose at least one project.',
  projectsMany: `Choose at most ${ACCESS_TOKEN_PROJECTS_MAX} projects.`,
  createUnknown: 'Not known whether the token was created: there was no answer. Look in the list. If it is there, revoke it and create another.',
  revokeUnknown: 'Not known whether the token was revoked: there was no answer. The list was read again.',
};

/** Why a token was revoked, in Activity's words (shared/activity.ts keeps its own; a test compares the two). */
const REVOKED_LINES = {
  administrator: 'Revoked by an administrator.',
  deactivated: 'The account was deactivated.',
  reset_link: 'A password reset link was used.',
  recovery_code: 'An administrator recovery code was used.',
};

/** The line under Revoked, or null for a token its owner revoked. */
export function revokedReasonLine(reason) {
  return Object.hasOwn(REVOKED_LINES, reason) ? REVOKED_LINES[reason] : null;
}

/** A token's state now: `active`, `expiresSoon` (7 days left or less), `expired` (also when its time passed since the read) or `revoked`. */
export function tokenState({ state, expiresAt }, now = Date.now()) {
  if (state !== 'active') return state;
  const left = Date.parse(expiresAt) - now;
  if (left <= 0) return 'expired';
  return left <= EXPIRES_SOON_MS ? 'expiresSoon' : 'active';
}

/** How many tokens count towards the most allowed. */
export function activeCount(tokens, now = Date.now()) {
  return tokens.filter((token) => ['active', 'expiresSoon'].includes(tokenState(token, now))).length;
}

/** The days typed as a number, or null when they are not a whole number from 1 to `maxDays`. */
export function parseDays(text, maxDays) {
  const typed = text.trim();
  const days = /^\d+$/.test(typed) ? Number(typed) : 0;
  return days >= ACCESS_TOKEN_DAYS_MIN && days <= maxDays ? days : null;
}

export function daysMessage(maxDays) {
  return `Enter a whole number of days from ${ACCESS_TOKEN_DAYS_MIN} to ${maxDays}.`;
}

/** The hint under the days: the most allowed, and when a token made now would expire, while the days typed are valid. `timeZone` is for tests. */
export function daysHint(text, maxDays, now = Date.now(), timeZone) {
  const most = `At most ${maxDays} days.`;
  const days = parseDays(text, maxDays);
  if (days === null) return most;
  return `${most} It would expire on ${expiryWording(new Date(now + days * DAY_MS).toISOString(), timeZone)}.`;
}

/**
 * Checks the Create panel's fields (`{ name, kind, reach, chosen, days, password }`) against the projects offered and the
 * longest lifetime. Returns each field at fault with its message, and what to send. A chosen project that is no longer
 * offered does not count.
 */
export function checkTokenFields({ name, kind, reach, chosen, days, password }, offered, maxDays) {
  const errors = {};
  if (!accessTokenNameField.safeParse(name).success) errors.name = TOKEN_MESSAGES.nameField;
  const projects = reach === 'all' ? 'all' : offered.map((project) => project.id).filter((id) => chosen.includes(id));
  if (projects.length === 0) errors.projects = TOKEN_MESSAGES.projectsNone;
  else if (projects !== 'all' && projects.length > ACCESS_TOKEN_PROJECTS_MAX) errors.projects = TOKEN_MESSAGES.projectsMany;
  const expiresInDays = parseDays(days, maxDays);
  if (expiresInDays === null) errors.days = daysMessage(maxDays);
  if (password.length === 0) errors.password = ACCOUNT_MESSAGES.currentPasswordField;
  return { errors, input: { name, kind, projects, expiresInDays, currentPassword: password } };
}

/** The list with one entry as a reply gave it: in its row's place, or first when it is new. */
export function withEntry(list, entry) {
  const known = list.tokens.some((token) => token.id === entry.id);
  return { ...list, tokens: known ? list.tokens.map((token) => (token.id === entry.id ? entry : token)) : [entry, ...list.tokens] };
}

const succeeded = (status) => status >= 200 && status < 300;
const codeOf = (body) => (typeof body?.error?.code === 'string' ? body.error.code : null);

/** Maps the list's reply: `{ kind: 'tokens', data }`, `{ kind: 'signedOut', message }` or `{ kind: 'failed' }`. */
export function tokensOutcome(status, body) {
  if (succeeded(status)) {
    const read = accessTokensReply.safeParse(body);
    return read.success ? { kind: 'tokens', data: read.data } : { kind: 'failed' };
  }
  const refusal = changeRefusal(status, body);
  return refusal.kind === 'signedOut' ? refusal : { kind: 'failed' };
}

/**
 * Whether a reply that is not a success says nothing of what the server did: one that is no refusal, a failure of the
 * server (`internal_error`), or a 5xx with a code this page does not know.
 */
function saysNothing(status, body) {
  const code = codeOf(body);
  return code === null || code === 'internal_error' || (status >= 500 && !Object.hasOwn(REFUSALS, code));
}

// The Create panel's field for a field the server names; `projects` may name one of its items.
const CREATE_FIELDS = { name: 'name', projects: 'projects', expiresInDays: 'days', currentPassword: 'password' };
/** Refusals after which the list, the projects or the longest lifetime on the page are out of date. */
const READ_AGAIN = ['token_limit', 'agent_access_off', 'project_not_found', 'access_token_not_found'];

/** As accountClient.js's `changeRefusal`, with `readAgain` on the refusals above. */
function refusalOutcome(status, body, retryAfter) {
  const outcome = changeRefusal(status, body, retryAfter);
  return READ_AGAIN.includes(codeOf(body)) ? { ...outcome, readAgain: true } : outcome;
}

/**
 * Maps Create's reply: `{ kind: 'created', token, entry }`; `{ kind: 'noAnswer', message }`; `{ kind: 'field', field,
 * message? }` (without a message the page words it); or as `changeRefusal`. `readAgain` says to read the list again.
 */
export function createOutcome(status, body, retryAfter = null) {
  if (succeeded(status)) {
    const made = accessTokenCreateReply.safeParse(body);
    if (made.success) return { kind: 'created', token: made.data.token, entry: made.data.entry };
  }
  if (succeeded(status) || saysNothing(status, body)) return { kind: 'noAnswer', message: TOKEN_MESSAGES.createUnknown };
  const { code, field, message } = body.error;
  // Its own sentence, which names the longest lifetime as it is now.
  if (code === 'token_expiry') return { kind: 'field', field: 'days', message: typeof message === 'string' ? message : REFUSALS.token_expiry.message, readAgain: true };
  const named = String(field ?? '').split(/[.[]/)[0];
  if (code === 'invalid_input' && Object.hasOwn(CREATE_FIELDS, named)) return { kind: 'field', field: CREATE_FIELDS[named] };
  const outcome = refusalOutcome(status, body, retryAfter);
  return outcome.kind === 'field' ? { ...outcome, field: CREATE_FIELDS[outcome.field] } : outcome;
}

/** Maps Revoke's reply: `{ kind: 'revoked', entry }` (the entry as it is now), `{ kind: 'noAnswer', message }`, or as `changeRefusal`. */
export function revokeOutcome(status, body, retryAfter = null) {
  if (succeeded(status)) {
    const ended = accessTokenRevokeReply.safeParse(body);
    if (ended.success) return { kind: 'revoked', entry: ended.data.entry };
  }
  if (succeeded(status) || saysNothing(status, body)) return { kind: 'noAnswer', message: TOKEN_MESSAGES.revokeUnknown };
  return refusalOutcome(status, body, retryAfter);
}

/** One GET of the person's tokens; resolves as `tokensOutcome` does, `failed` on no answer. */
export async function readAccessTokens(fetcher = fetch, { timeoutMs = TOKENS_READ_TIMEOUT_MS } = {}) {
  const reply = await getJson(fetcher, ACCESS_TOKENS_URL, timeoutMs);
  return reply === NO_ANSWER ? { kind: 'failed' } : tokensOutcome(reply.status, reply.body);
}

/** Creates a token with `{ accountId, name, kind, projects, expiresInDays, currentPassword }`; sent once, resolves as `createOutcome` does. */
export async function createAccessToken(input, fetcher = fetch, { timeoutMs = CREATE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, ACCESS_TOKENS_URL, JSON.stringify(input), { timeoutMs, loadHeaders });
  return reply === NO_ANSWER ? { kind: 'noAnswer', message: TOKEN_MESSAGES.createUnknown } : createOutcome(reply.status, reply.body, reply.retryAfter);
}

/** Revokes a token with `{ accountId, tokenId }`; sent once, resolves as `revokeOutcome` does. */
export async function revokeAccessToken(input, fetcher = fetch, { timeoutMs = REVOKE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await postJson(fetcher, ACCESS_TOKEN_REVOKE_URL, JSON.stringify(input), { timeoutMs, loadHeaders });
  return reply === NO_ANSWER ? { kind: 'noAnswer', message: TOKEN_MESSAGES.revokeUnknown } : revokeOutcome(reply.status, reply.body, reply.retryAfter);
}
