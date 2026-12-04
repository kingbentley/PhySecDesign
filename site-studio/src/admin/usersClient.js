// The Users page's talk with the server (story 1.10, spec 4; D-2 to D-5, D-18, D-20): the Users read
// (`GET /api/v1/accounts`, spec 1's reply), its reply mapped to what the page shows by a pure
// function, and the page's wording (`wording.md`, word for word). No message repeats an entered value
// (AD-22); the table shows only what the server stored.
//
// The reply schema is spec 1's, in shared/accounts.ts, loaded only when a request is sent (as
// `projectsClient.js` loads its own), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER as POST_NO_ANSWER, appHeaders, postJson } from './postJson.js';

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

/**
 * One formatter per option set (time zone, with or without the time), made on first use and reused,
 * so a table of many rows does not build one per value (pull request 21, round 1, finding 5). The
 * viewer's own zone (no `timeZone`) is the one the browser had at first use, for the page's life.
 */
const formatters = new Map();

function formatterFor(timeZone, withTime) {
  const key = `${timeZone ?? ''}|${withTime ? 'time' : 'date'}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone,
      ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** The parts of `at` in the viewer's time zone (`timeZone` is for tests), in the format My account's session list uses. */
function dateParts(at, timeZone, withTime) {
  const parts = formatterFor(timeZone, withTime).formatToParts(new Date(at));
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
 * One GET of `url` under one deadline, without the app's header (a read needs none); the reply is
 * mapped by `map(status, body, rules)`. Resolves to that, or `{ kind: 'noAnswer' }` when it could not
 * be sent, its body was cut off, its rules could not be loaded, or the deadline passed (the request
 * is then abandoned).
 */
async function getJson(url, map, { fetcher, timeoutMs, loadRules }) {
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
      fetcher(url, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER;
    return map(response.status, body, rules);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'noAnswer' } : outcome;
  } finally {
    clearTimeout(timer);
  }
}

/** One GET of the Users read; resolves as `usersOutcome` does, or `{ kind: 'noAnswer' }` (`getJson`). */
export function readUsers({ fetcher = fetch, timeoutMs = USERS_TIMEOUT_MS, loadRules = loadAccountRules } = {}) {
  return getJson(USERS_URL, (status, body, rules) => usersOutcome(status, body, rules.accountsReply), { fetcher, timeoutMs, loadRules });
}

// Spec 6: a user's detail (D-1, D-2, D-5, D-10, D-15, D-17 to D-20; wording.md). The detail read
// (`accountDetail`), and the four changes it sends with the version it read: rename, role,
// deactivate and reactivate. Each change answers the bare entry, which `mergeEntry` folds into the
// person as read. Spec 7 adds the email change (with the version, D-11, D-12) and sign out everywhere
// (without one, D-16).

export const DETAIL_URL = '/api/v1/accounts/detail';

/**
 * Each change's route (shared/routes.ts: accountRename, accountRole, accountDeactivate,
 * accountReactivate, accountEmail, accountSignOut).
 */
export const ACCOUNT_CHANGE_URLS = {
  rename: '/api/v1/accounts/name',
  role: '/api/v1/accounts/role',
  deactivate: '/api/v1/accounts/deactivate',
  reactivate: '/api/v1/accounts/reactivate',
  email: '/api/v1/accounts/email',
  signOut: '/api/v1/accounts/sign-out',
};

/**
 * What `change` sends of `input`: everything, but sign out everywhere takes no version (D-16; its
 * input is strict, so a version would be refused).
 */
export function accountChangeInput(change, input) {
  if (change !== 'signOut') return input;
  const { version: _version, ...rest } = input;
  return rest;
}

/**
 * Whether the email typed is the one stored, compared as `normaliseEmail` (shared/setup.ts, story
 * 1.3's D-15) compares them: trimmed and in lower case. The page then sends nothing (D-18).
 */
export function emailUnchanged(typed, stored) {
  return typed.trim().toLowerCase() === stored.trim().toLowerCase();
}

/** How long a change may take before it counts as no answer, as the invite's. */
export const CHANGE_TIMEOUT_MS = 15000;

const NOT_SAVED = 'Not saved: ';

/** A refused change's line: "Not saved: " and the reason (standing rule 11, D-18). */
export const notSaved = (reason) => `${NOT_SAVED}${reason}`;

/**
 * The detail's wording (story 1.10's `wording.md`, Page), word for word. A confirmation's text is
 * split only between its question, which is the step's heading, and the rest.
 */
export const DETAIL_MESSAGES = {
  backToUsers: 'Back to Users',
  loadFailed: "This person's details could not be loaded. Check the connection and try again.",
  tryAgain: 'Try again',
  sections: { name: 'Name', email: 'Email', role: 'Installation role', sessions: 'Sessions', account: 'Account' },
  saveName: 'Save name',
  changeEmail: 'Change email',
  changeRole: 'Change role',
  signOutEverywhere: 'Sign out everywhere',
  deactivate: 'Deactivate',
  reactivate: 'Reactivate',
  cancel: 'Cancel',
  projects: 'Projects:',
  memberRoles: { editor: 'Editor', viewer: 'Viewer' },
  status: {
    rename: 'Name saved.',
    role: 'Role changed.',
    deactivate: 'Deactivated.',
    reactivate: 'Reactivated. They can sign in with their password.',
    email: 'Email changed. Their sessions have ended.',
    emailDeactivated: 'Email changed.',
    signOut: 'Signed out everywhere.',
  },
  emailUnchanged: 'That is already their email. Nothing was sent.',
  /** The role step for a change to `role` ('administrator' or 'standard'). */
  confirmRole: (name, role) => (role === 'administrator'
    ? { question: `Make ${name} an administrator?`, detail: 'They will be able to open every project and manage every person.', confirm: 'Make administrator' }
    : {
      question: `Make ${name} a standard user?`,
      detail: 'They keep only the projects they are a member of, and invitations they sent stop working.',
      confirm: 'Make standard user',
    }),
  confirmDeactivate: (name) => ({
    question: `Deactivate ${name}?`,
    detail: 'They can no longer sign in, every session they have ends now, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later.',
    confirm: 'Deactivate',
  }),
  /** The email step; an account that is not active is told nothing about sessions (D-15). */
  confirmEmail: (name, active) => ({
    question: `Change ${name}'s email?`,
    detail: active
      ? 'Every session they have ends now, and from now on they sign in with the new email.'
      : 'When they are reactivated they sign in with the new email.',
    confirm: 'Change email',
  }),
  confirmSignOut: (name) => ({
    question: `Sign ${name} out everywhere?`,
    detail: 'Every session they have ends now. Their password and two-step verification are unchanged.',
    confirm: 'Sign out everywhere',
  }),
  selfDemotion: 'This is your account: you lose Administration as soon as you confirm.',
  selfSignedOut: 'This is your account: this browser is signed out too.',
  selfDeactivate: 'This is your account: you are signed out at once and cannot sign in until another administrator reactivates you.',
  lastAdministrator: 'This is the only active administrator. Make another person an administrator first.',
  accessChanged: `${NOT_SAVED}access changed.`,
  noAnswer: `${NOT_SAVED}there was no answer from the server. Read this person again before trying once more.`,
  // A press after no answer read the person instead of sending (Claude's ruling, 2026-12-04;
  // whole-story review, ruling 1).
  readFirst: `${NOT_SAVED}this person was read again first. Check what is shown, then try once more.`,
  readAgain: 'Read again',
};

/**
 * Maps the detail read's reply, checked against `schema` (`accountDetailReply`):
 * `{ kind: 'detail', person }`; `{ kind: 'notFound', message }` (`account_not_found`, or an id the
 * input refuses, which names no account either: `account_not_found`'s message, D-2);
 * `{ kind: 'signedOut', message }`, `{ kind: 'adminOnly' }` and `{ kind: 'accountChanged' }` as
 * `usersOutcome`; `{ kind: 'failed' }` for anything else (the detail's failure line, D-2).
 */
export function detailOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'detail', person: parsed.data } : { kind: 'failed' };
  }
  const error = errorOf(body);
  if (status < 500 && (error.code === 'account_not_found' || (error.code === 'invalid_input' && error.field === 'userId'))) {
    return { kind: 'notFound', message: REFUSALS.account_not_found.message };
  }
  const read = usersOutcome(status, body, schema);
  return read.kind === 'refused' ? { kind: 'failed' } : read;
}

/** One GET of the detail read for `userId`; resolves as `detailOutcome` does, or `{ kind: 'noAnswer' }` (`getJson`). */
export function readDetail(userId, { fetcher = fetch, timeoutMs = USERS_TIMEOUT_MS, loadRules = loadAccountRules } = {}) {
  const url = `${DETAIL_URL}?userId=${encodeURIComponent(userId)}`;
  return getJson(url, (status, body, rules) => detailOutcome(status, body, rules.accountDetailReply), { fetcher, timeoutMs, loadRules });
}

/**
 * Maps a change's reply, checked against `schema` (`accountEntry`), as D-17 and D-18 rule. Every
 * refusal keeps what was entered and is never sent again:
 * `{ kind: 'changed', entry }` (the bare entry); `{ kind: 'adminOnly', message }` ("Not saved: access
 * changed.", then the session read); `{ kind: 'stale', message }` (`user_changed`: "Not saved: " and
 * its message, with Read again); `{ kind: 'accountChanged', message }` (shown, then the session read);
 * `{ kind: 'signedOut', message }` (`not_signed_in`, `access_changed`: story 1.9's D-10, the
 * refusal's own message shown when the session read cannot be checked); `{ kind: 'refused', message }`
 * ("Not saved: " and the refusal's message: `last_administrator`, `account_not_found`, `updating`,
 * `internal_error` and any other known code; `internal_error`'s for a reply that is not the declared
 * one or carries no known code). A refusal of the email (`account_email_taken`,
 * `account_email_invited`, or `invalid_input` naming the field `email`) adds `field: 'email'`, so the
 * page shows it on the Email field (D-18); `invalid_input` naming `name` adds `field: 'name'`, for the
 * Name field (whole-story review, ruling 9).
 */
export function changeOutcome(status, body, schema) {
  const failed = { kind: 'refused', message: `${NOT_SAVED}${REFUSALS.internal_error.message}` };
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'changed', entry: parsed.data } : failed;
  }
  const error = errorOf(body);
  const { code } = error;
  if (code === 'account_email_taken' || code === 'account_email_invited' || (code === 'invalid_input' && error.field === 'email')) {
    return { kind: 'refused', message: `${NOT_SAVED}${REFUSALS[code].message}`, field: 'email' };
  }
  if (code === 'invalid_input' && error.field === 'name') {
    return { kind: 'refused', message: `${NOT_SAVED}${REFUSALS.invalid_input.message}`, field: 'name' };
  }
  if (!isKnownCode(code)) return failed;
  switch (code) {
    case 'administrator_only':
      return { kind: 'adminOnly', message: DETAIL_MESSAGES.accessChanged };
    case 'user_changed':
      return { kind: 'stale', message: `${NOT_SAVED}${REFUSALS.user_changed.message}` };
    case 'account_changed':
      return { kind: 'accountChanged', message: `${NOT_SAVED}${REFUSALS.account_changed.message}` };
    case 'not_signed_in':
    case 'access_changed':
      return { kind: 'signedOut', message: REFUSALS[code].message };
    default:
      return { kind: 'refused', message: `${NOT_SAVED}${REFUSALS[code].message}` };
  }
}

/**
 * Sends one change (`change` a key of ACCOUNT_CHANGE_URLS) with `input` (the page's account, the
 * person, the version read, and the new name, role or email; `accountChangeInput` drops the version
 * for sign out everywhere) as JSON with the app's header, under
 * `postJson`'s one deadline; never sent again. Resolves as `changeOutcome` does, or
 * `{ kind: 'noAnswer', message }` when there was no answer, the body was cut off, or the reply's
 * rules could not be loaded (the change may have landed: the detail reads the person again).
 */
export async function sendAccountChange(change, input, {
  fetcher = fetch, timeoutMs = CHANGE_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadAccountRules,
} = {}) {
  const noAnswer = { kind: 'noAnswer', message: DETAIL_MESSAGES.noAnswer };
  const rules = loadRules().catch(() => null);
  const reply = await postJson(fetcher, ACCOUNT_CHANGE_URLS[change], JSON.stringify(accountChangeInput(change, input)), { timeoutMs, loadHeaders });
  if (reply === POST_NO_ANSWER || reply.bodyUnreadable) return noAnswer;
  const loaded = await rules;
  if (!loaded) return noAnswer;
  return changeOutcome(reply.status, reply.body, loaded.accountEntry);
}

/**
 * The person as read, with a change's bare entry (`{ id, name, email, role, active, version }`)
 * folded in: the read's other fields (two-step, last sign-in, project count, memberships) are kept.
 * An entry of another person changes nothing.
 */
export function mergeEntry(person, entry) {
  if (!person || !entry || person.id !== entry.id) return person;
  const { id, name, email, role, active, version } = entry;
  return { ...person, id, name, email, role, active, version };
}
