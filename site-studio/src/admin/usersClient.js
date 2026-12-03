// The Users page's talk with the server (story 1.10, spec 4; D-2 to D-5, D-18, D-20): the Users read
// (`GET /api/v1/accounts`, spec 1's reply), its reply mapped to what the page shows by a pure
// function, and the page's wording (`wording.md`, word for word). No message repeats an entered value
// (AD-22); the table shows only what the server stored.
//
// The reply schema is spec 1's, in shared/accounts.ts, loaded only when a request is sent (as
// `projectsClient.js` loads its own), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';

export const USERS_URL = '/api/v1/accounts';

/** How long the read may take before it counts as no answer, as the projects list's read. */
export const USERS_TIMEOUT_MS = 10000;

/** The page's wording (story 1.10's `wording.md`, Page). */
export const USERS_MESSAGES = {
  menuItem: 'Administration',
  heading: 'Administration',
  usersItem: 'Users',
  usersHeading: 'Users',
  standardOnly: 'Only an administrator can open Administration.',
  toProjects: 'Go to Projects',
  loadFailed: 'Users could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  caption: 'People on this installation',
  columns: ['Name', 'Email', 'Role', 'State', 'Two-step verification', 'Projects', 'Last sign-in'],
  roles: { administrator: 'Administrator', standard: 'Standard user' },
  active: 'Active',
  deactivated: 'Deactivated',
  twoStep: { on: 'On', off: 'Off' },
  allProjects: 'All projects',
  noProjects: 'None',
  never: 'Never',
  accountsCapped: 'Only the first 2,000 people, by name, are shown.',
  invitationsCapped: 'Only the first 2,000 invitations, by email, are shown.',
};

/** The role chip's text (UX 17.5). */
export function roleText(role) {
  return USERS_MESSAGES.roles[role] ?? USERS_MESSAGES.roles.standard;
}

/** Two-step verification: On or Off (an Invited row: Off, D-20). */
export function twoStepText(on) {
  return on ? USERS_MESSAGES.twoStep.on : USERS_MESSAGES.twoStep.off;
}

/** The Projects column (D-5): "All projects" for an administrator, an Invited one too; otherwise the count. */
export function projectsText(role, count) {
  if (role === 'administrator') return USERS_MESSAGES.allProjects;
  if (count === 0) return USERS_MESSAGES.noProjects;
  return count === 1 ? '1 project' : `${count.toLocaleString('en-GB')} projects`;
}

/** The parts of `at` in the viewer's time zone (`timeZone` is for tests), in the format My account's session list uses. */
function dateParts(at, timeZone, withTime) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone,
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
  }).formatToParts(new Date(at));
  return (type) => parts.find((item) => item.type === type)?.value ?? '';
}

/** An Invited row's state chip: "Invited, expires ‹date›" (D-2). */
export function invitedText(expiresAt, timeZone) {
  const part = dateParts(expiresAt, timeZone, false);
  return `Invited, expires ${part('day')} ${part('month')} ${part('year')}`;
}

/** The last sign-in (D-3): the date and a short time, as My account's session list shows them; "Never" when there is none. */
export function lastSignInText(lastSignedInAt, timeZone) {
  if (lastSignedInAt === null || lastSignedInAt === undefined) return USERS_MESSAGES.never;
  const part = dateParts(lastSignedInAt, timeZone, true);
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')}`;
}

/** The rules this client checks replies against, loaded when a request is sent. */
const loadAccountRules = () => import('../../shared/accounts.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's. */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);

/**
 * Maps the Users read's reply, checked against `schema` (`accountsReply`), as story 1.9's D-10 maps a
 * read and D-18 rules: `{ kind: 'users', accounts, invitations, activeAdministrators,
 * accountsTruncated, invitationsTruncated }`; `{ kind: 'signedOut', message }` (`not_signed_in`, or
 * `access_changed`, which the gate answers every request of a session ended by deactivation);
 * `{ kind: 'adminOnly' }` (`administrator_only`: the standard user's text in place of the table, then
 * the session read); `{ kind: 'accountChanged' }` (the session read); `{ kind: 'refused', message }`
 * (any other known refusal); `{ kind: 'failed' }` for a reply that is not the declared one, a 5xx,
 * `internal_error`, `updating` or a reply with no known code.
 */
export function usersOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: 'failed' };
    const { accounts, invitations, activeAdministrators, accountsTruncated, invitationsTruncated } = parsed.data;
    return { kind: 'users', accounts, invitations, activeAdministrators, accountsTruncated, invitationsTruncated };
  }
  const error = errorOf(body);
  if (status >= 500 || !isKnownCode(error.code) || error.code === 'internal_error' || error.code === 'updating') return { kind: 'failed' };
  if (error.code === 'not_signed_in' || error.code === 'access_changed') return { kind: 'signedOut', message: refusalMessage(error) };
  if (error.code === 'administrator_only') return { kind: 'adminOnly' };
  if (error.code === 'account_changed') return { kind: 'accountChanged' };
  return { kind: 'refused', message: refusalMessage(error) };
}

const NO_ANSWER = Symbol('no answer');

/** Reads a reply's body as JSON: null when it is not JSON; `NO_ANSWER` when it could not be read to its end. */
async function readJson(response) {
  let text;
  try {
    text = await response.text();
  } catch {
    return NO_ANSWER;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * One GET of the Users read under one deadline, without the app's header (a read needs none);
 * resolves as `usersOutcome` does, or `{ kind: 'noAnswer' }` when it could not be sent, its body was
 * cut off, its rules could not be loaded, or the deadline passed (the request is then abandoned).
 */
export async function readUsers({ fetcher = fetch, timeoutMs = USERS_TIMEOUT_MS, loadRules = loadAccountRules } = {}) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(NO_ANSWER);
    }, timeoutMs);
  });
  const attempt = (async () => {
    const [rules, response] = await Promise.all([
      loadRules(),
      fetcher(USERS_URL, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER;
    return usersOutcome(response.status, body, rules.accountsReply);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'noAnswer' } : outcome;
  } finally {
    clearTimeout(timer);
  }
}
