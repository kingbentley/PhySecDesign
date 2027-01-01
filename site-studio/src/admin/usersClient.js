// The Users page's talk with the server (story 1.10, spec 4; D-2 to D-5, D-18, D-20): the Users read
// (`GET /api/v1/accounts`, spec 1's reply), its reply mapped to what the page shows by a pure
// function, and the page's wording (`wording.md`, word for word). No message repeats an entered value
// (AD-22); the table shows only what the server stored.
//
// The reply schema is spec 1's, in shared/accounts.ts, loaded only when a request is sent (as
// `projectsClient.js` loads its own), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER as POST_NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { dateText, dateTimeText } from '../dateTimeText.js';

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
  // SCRUM-308.
  loading: 'Loading users…',
  loadFailed: 'Users could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  caption: 'People on this installation',
  columns: ['Name', 'Email', 'Role', 'State', 'Two-step verification', 'Projects', 'Active tokens', 'Last sign-in'],
  roles: { administrator: 'Administrator', standard: 'Standard user' },
  active: 'Active',
  deactivated: 'Deactivated',
  // Story 1.11 (D-19): the third value, for an account required and not set up.
  twoStep: { on: 'On', off: 'Off', required: 'Required but not set up' },
  allProjects: 'All projects',
  noProjects: 'None',
  // Story 1.19, build 12: read, and not shown, for an Invited row's dash under Active tokens.
  noTokens: 'None',
  never: 'Never',
  accountsCapped: 'Only the first 2,000 people, by name, are shown.',
  invitationsCapped: 'Only the first 2,000 invitations, by email, are shown.',
};

/** The role chip's text (UX 17.5). */
export function roleText(role) {
  return USERS_MESSAGES.roles[role] ?? USERS_MESSAGES.roles.standard;
}

/**
 * The two-step chip's state (story 1.11, D-19): 'on' when two-step verification is on (required or
 * not: only the detail says it is required, limit 11), 'required' when required and not set up,
 * otherwise 'off'. Story 1.16 (D-3, D-13): "required" is the server's `twoStepRequiredEffective`
 * (the account's own flag or the installation's setting); an Invited row has no `twoStep`, so the
 * setting alone decides it.
 */
export function twoStepState(entry) {
  if (entry.twoStep) return 'on';
  return entry.twoStepRequiredEffective ? 'required' : 'off';
}

/** The two-step chip's label for a state of `twoStepState`. */
export function twoStepLabel(state) {
  return USERS_MESSAGES.twoStep[state] ?? USERS_MESSAGES.twoStep.off;
}

/** The Projects column (D-5): "All projects" for an administrator, an Invited one too; otherwise the count. */
export function projectsText(role, count) {
  if (role === 'administrator') return USERS_MESSAGES.allProjects;
  if (count === 0) return USERS_MESSAGES.noProjects;
  return count === 1 ? '1 project' : `${count.toLocaleString('en-GB')} projects`;
}

/** An Invited row's state chip: "Invited, expires ‹date›" (D-2). */
export function invitedText(expiresAt, timeZone) {
  return `Invited, expires ${dateText(expiresAt, timeZone)}`;
}

/**
 * The last sign-in (D-3): the date and a short time, as My account's session list shows them; "Never" when there is none.
 * No date is truly never: the column was made with the accounts table, every new session writes it, and on a table
 * without it every sign-in and the Users read fail.
 */
export function lastSignInText(lastSignedInAt, timeZone) {
  if (lastSignedInAt === null || lastSignedInAt === undefined) return USERS_MESSAGES.never;
  return dateTimeText(lastSignedInAt, timeZone);
}

/**
 * A reset link's expiry (story 1.11's wording.md): day, month name, year and 24-hour time in the
 * viewer's time zone, as the last sign-in is written.
 */
export function linkExpiryText(expiresAt, timeZone) {
  return dateTimeText(expiresAt, timeZone);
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
 * read and D-18 rules: `{ kind: 'users', accounts, invitations, resetLinks, activeAdministrators,
 * accountsTruncated, invitationsTruncated, resetLinksTruncated }` (story 1.11, D-11, adds the reset
 * links and their cap); `{ kind: 'signedOut', message }` (`not_signed_in`, or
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
    const { accounts, invitations, resetLinks, activeAdministrators, accountsTruncated, invitationsTruncated, resetLinksTruncated } = parsed.data;
    return { kind: 'users', accounts, invitations, resetLinks, activeAdministrators, accountsTruncated, invitationsTruncated, resetLinksTruncated };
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
 * is then abandoned, as it is once the read has ended).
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
    // Story 1.11, spec 7 (D-17): a session that must set up two-step verification first.
    noteTwoStepSetupRequired(body);
    return map(response.status, body, rules);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'noAnswer' } : outcome;
  } finally {
    clearTimeout(timer);
    // A request still out (its rules could not be loaded first) is abandoned, so none is left
    // running without a deadline; a read that answered has read its body already (pull request 24,
    // review round 2).
    controller.abort();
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
const NOT_KNOWN = 'Not known whether this was saved: ';

/** A refused change's line: "Not saved: " and the reason (standing rule 11, D-18). */
export const notSaved = (reason) => `${NOT_SAVED}${reason}`;

/** How many kept projects the demotion step names before "and ‹n› more" (story 1.12, D-10). */
const KEPT_NAMED = 10;

/**
 * The demotion step's added paragraph (story 1.12, D-10, Kevin's; its wording.md): each membership
 * as "‹project› (‹role›)", the first ten, then "and ‹n› more"; or none.
 */
function keptText(projects, self) {
  if (projects.length === 0) return self ? 'You are not a member of any project, so you will see none until added.' : 'They are not a member of any project, so they will see none until added.';
  const named = projects.slice(0, KEPT_NAMED).map((project) => `${project.name} (${DETAIL_MESSAGES.memberRoles[project.role] ?? project.role})`).join(', ');
  const more = projects.length - KEPT_NAMED;
  const all = more > 0 ? `${named} and ${more.toLocaleString('en-GB')} more` : named;
  return self ? `You will keep: ${all}.` : `They will keep: ${all}.`;
}

/**
 * The detail's wording (story 1.10's `wording.md`, Page), word for word. A confirmation's text is
 * split only between its question, which is the step's heading, and the rest. `own…`, and a step asked
 * with `self`, are what is said on the administrator's own detail (SCRUM-296, SCRUM-308).
 */
export const DETAIL_MESSAGES = {
  // SCRUM-308: the person is being read; and, beside Change role and Deactivate, why they wait.
  loading: 'Loading this person…',
  checkingAdministrator: 'Checking whether this is the only active administrator…',
  administratorUnchecked: 'Whether this is the only active administrator could not be checked.',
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
  // An administrator's projects and memberships (story 1.12, D-10, Kevin's; its wording.md).
  allProjectsAdministrator: 'All projects, as an administrator.',
  memberOf: 'Member of:',
  memberOfNone: 'Member of: no project.',
  status: {
    rename: 'Name saved.',
    role: 'Role changed.',
    deactivate: 'Deactivated.',
    reactivate: 'Reactivated. They can sign in with their password.',
    email: 'Email changed. Their sessions have ended.',
    ownEmail: 'Email changed. Your sessions have ended.',
    emailDeactivated: 'Email changed.',
    signOut: 'Signed out everywhere.',
  },
  emailUnchanged: 'That is already their email. Nothing was sent.',
  ownEmailUnchanged: 'That is already your email. Nothing was sent.',
  /**
   * The role step for a change to `role` ('administrator' or 'standard'). A demotion given the
   * person's memberships as the detail read them (`projects`) adds `kept`, its own paragraph after
   * the detail (story 1.12, D-10, Kevin's): the projects they keep with their roles, at most ten
   * named, or that they are a member of none.
   */
  confirmRole: (name, role, projects, self = false) => (role === 'administrator'
    ? { question: `Make ${name} an administrator?`, detail: 'They will be able to open every project and manage every person.', confirm: 'Make administrator' }
    : {
      question: `Make ${name} a standard user?`,
      detail: self
        ? 'You keep only the projects you are a member of, and invitations you sent stop working.'
        : 'They keep only the projects they are a member of, and invitations they sent stop working.',
      confirm: 'Make standard user',
      ...(Array.isArray(projects) ? { kept: keptText(projects, self) } : {}),
    }),
  confirmDeactivate: (name, self = false) => ({
    question: `Deactivate ${name}?`,
    detail: self
      ? 'You can no longer sign in, every session you have ends now, your access tokens are revoked for good, and invitations you sent stop working. Your name stays on everything you did.'
      : 'They can no longer sign in, every session they have ends now, their access tokens are revoked for good, and invitations they sent stop working. Their name stays on everything they did. You can reactivate them later.',
    confirm: 'Deactivate',
  }),
  /** The email step; an account that is not active is told nothing about sessions (D-15), nor about tokens (story 1.19, build 12b). */
  confirmEmail: (name, active, self = false) => {
    let detail = 'When they are reactivated they sign in with the new email.';
    if (self) detail = 'Every session you have ends now, and from now on you sign in with the new email. Your access tokens keep working; revoke them under Access tokens.';
    else if (active) detail = 'Every session they have ends now, and from now on they sign in with the new email. Their access tokens keep working; revoke them under Access tokens.';
    return { question: `Change ${name}'s email?`, detail, confirm: 'Change email' };
  },
  confirmSignOut: (name, self = false) => ({
    question: `Sign ${name} out everywhere?`,
    detail: self
      ? 'Every session you have ends now. Your password and two-step verification are unchanged. Your access tokens keep working; revoke them under Access tokens.'
      : 'Every session they have ends now. Their password and two-step verification are unchanged. Their access tokens keep working; revoke them under Access tokens.',
    confirm: 'Sign out everywhere',
  }),
  selfDemotion: 'This is your account: you lose Administration as soon as you confirm.',
  selfSignedOut: 'This is your account: this browser is signed out too.',
  selfDeactivate: 'This is your account: you are signed out at once and cannot sign in until another administrator reactivates you.',
  lastAdministrator: 'This is the only active administrator. Make another person an administrator first.',
  accessChanged: `${NOT_SAVED}access changed.`,
  noAnswer: `${NOT_KNOWN}there was no answer from the server. Read this person again before trying once more.`,
  // A press after no answer read the person instead of sending (Claude's ruling, 2026-12-04;
  // whole-story review, ruling 1).
  readFirst: 'Not sent: this person was read again first. Check what is shown, then try once more.',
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
 * refusal's own message shown when the session read cannot be checked); `{ kind: 'noAnswer', message }`
 * (`may_have_been_saved`, story 12.1; `internal_error`, which the router also answers after the work is
 * done; and a 5xx with no known code, as something between the page and the server answers: as when no
 * answer came); `{ kind: 'refused', message }`
 * ("Not saved: " and the refusal's message: `last_administrator`, `account_not_found`, `updating`
 * and any other known code; `internal_error`'s for a reply that is not the declared
 * one or a 4xx that carries no known code). A refusal of the email (`account_email_taken`,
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
  if (!isKnownCode(code)) return status >= 500 ? { kind: 'noAnswer', message: DETAIL_MESSAGES.noAnswer } : failed;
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
    case 'may_have_been_saved':
    case 'internal_error':
      return { kind: 'noAnswer', message: DETAIL_MESSAGES.noAnswer };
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

// Story 1.11, spec 5 (D-2, D-3, D-10, D-13, D-15, D-19, D-20, D-28; wording.md "A user's detail"):
// the detail's Password and Two-step verification sections, and spec 6's Unused links; since story
// 1.19, build 12 (D-3, D-21), its Access tokens section too. Six changes,
// each sent once and never again, with story 1.10's outcomes (D-17, D-18): issuing a reset link
// (answers the link once, its expiry, its link id and whether an earlier link was replaced),
// cancelling a reset link by its link id (`link_gone` its own outcome, so the detail reads the person
// and Users again), resetting two-step verification, requiring it or removing the requirement (the
// only one with the version read, D-3), cancelling an invitation by its link id (spec 6), and
// revoking an access token by its id (`access_token_not_found` as `link_gone`). The two-step changes
// answer the detail entry, Revoke the token's. The link is never logged.

/**
 * Each change's route (shared/routes.ts: accountResetLink, accountResetLinkCancel,
 * accountTwoStepReset, accountTwoStepRequire, accountTokenRevoke; spec 6's Unused links adds invitationCancel).
 */
export const SECURITY_CHANGE_URLS = {
  resetLink: '/api/v1/accounts/reset-link',
  resetLinkCancel: '/api/v1/accounts/reset-link/cancel',
  twoStepReset: '/api/v1/accounts/two-step/reset',
  twoStepRequire: '/api/v1/accounts/two-step/require',
  invitationCancel: '/api/v1/invitations/cancel',
  tokenRevoke: '/api/v1/accounts/tokens/revoke',
};

/** Each change's reply schema, by name in shared/accounts.ts, shared/resetLink.ts and shared/accessTokens.ts. */
const SECURITY_REPLIES = {
  resetLink: 'accountResetLinkReply',
  resetLinkCancel: 'linkCancelReply',
  invitationCancel: 'linkCancelReply',
  twoStepReset: 'accountDetailReply',
  twoStepRequire: 'accountDetailReply',
  tokenRevoke: 'accessTokenRevokeReply',
};

/** The rules the six changes' replies are checked against, loaded when a request is sent. */
const loadSecurityRules = async () => {
  const [accounts, resetLink, accessTokens] = await Promise.all([
    import('../../shared/accounts.ts'), import('../../shared/resetLink.ts'), import('../../shared/accessTokens.ts'),
  ]);
  return { ...accounts, ...resetLink, ...accessTokens };
};

/**
 * What `change` sends of `input` (`{ accountId, userId, version, linkId, required, tokenId }`), each input
 * being strict: issuing and the two-step reset the page's account and the person; a cancel (of either
 * kind) the page's account and the link id, never an email (D-10); the requirement the person, the
 * value and the version read (D-3); Revoke the person and the token's id.
 */
export function securityChangeInput(change, input) {
  const { accountId, userId, version, linkId, required, tokenId } = input;
  if (change === 'resetLinkCancel' || change === 'invitationCancel') return { accountId, linkId };
  if (change === 'twoStepRequire') return { accountId, userId, required, version };
  if (change === 'tokenRevoke') return { accountId, userId, tokenId };
  return { accountId, userId };
}

/**
 * The Password and Two-step verification sections' wording (story 1.11's wording.md) and the Access tokens section's
 * (story 1.19's), word for word.
 */
export const SECURITY_MESSAGES = {
  sections: { password: 'Password', twoStep: 'Two-step verification', tokens: 'Access tokens' },
  // Revoke's question is written where it is drawn, since the token's name in it is set apart from the text around it.
  // `own…` is said on the administrator's own detail (build 12b); `list` names the list for assistive technology.
  tokens: {
    none: 'They have no access tokens.',
    ownNone: 'You have no access tokens.',
    list: 'Their access tokens',
    ownList: 'Your access tokens',
    off: 'Agent access is off, so none of these work now.',
    allProjects: 'All of their projects',
    ownAllProjects: 'All of your projects',
    revokeDetail: 'It stops working at once and cannot be turned on again. They are not told.',
    ownRevokeDetail: 'It stops working at once and cannot be turned on again.',
    revoke: 'Revoke token',
    keep: 'Keep it',
  },
  issue: 'Issue a reset link',
  issueHint: 'The current password keeps working until the link is used. The link works once, for 24 hours. Using it revokes their access tokens.',
  waiting: (date) => `A reset link is waiting, expires ${date}.`,
  cancelLink: 'Cancel',
  reactivateFirst: 'Reactivate this person to issue a reset link.',
  panelHeading: (name) => `Reset link for ${name}`,
  linkLabel: 'Reset link',
  copyLink: 'Copy link',
  copied: 'Copied',
  // Reused from the invite panel (wording.md, "Copy failed").
  copyFailed: 'Select the link and copy it.',
  // Story 12.1 (E01-REQ-13): made, perhaps, and never shown.
  mayBeIssued: 'The reset link may have been made, but it cannot be shown. Issue a new one.',
  // SCRUM-322: the read after a lost reply found a new link issued under this administrator's name, whose
  // address never came. Not said to be the one just asked for: another may bear the same name.
  madeNotReceived: 'A reset link is waiting under your name, and this page did not receive its address. Issue a new one, which stops that one.',
  expires: (date) => `Expires ${date}. Copy it now: it is not shown again.`,
  ownAccount: 'This is your account: change your password or two-step verification in My account.',
  required: 'Required by an administrator.',
  // Story 1.16 (D-10): shown while the installation's setting is on.
  requiredForEveryone: 'Required for everyone in Settings.',
  resetTwoStep: 'Reset two-step verification',
  requireTwoStep: 'Require two-step verification',
  removeRequirement: 'Remove the requirement',
  /** The reset step; for a required person, its required variant (D-13, review E8). */
  confirmTwoStepReset: (name, required) => ({
    question: `Reset ${name}'s two-step verification?`,
    detail: required
      ? 'Their authenticator app and recovery codes stop working. Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.'
      : 'Their authenticator app and recovery codes stop working. They sign in with their password alone and are offered set-up again. Their sessions stay signed in.',
    confirm: 'Reset two-step verification',
  }),
  // Added to the key's refusal of a reset (SCRUM-321): the way on, which needs no key.
  removeRequirementFirst: 'To reset it now, first remove the requirement: here, and in Settings if it is required for everyone.',
  confirmRequire: (name, self = false) => ({
    question: `Require two-step verification for ${name}?`,
    detail: self
      ? 'If you have not set it up, you must do so before anything else, from your next request.'
      : 'If they have not set it up, they must do so before anything else, from their next request.',
    confirm: 'Require',
  }),
  status: {
    issued: 'Reset link issued.',
    issuedReplaced: 'Reset link issued. The earlier link no longer works.',
    twoStepReset: 'Two-step verification reset.',
    required: 'Two-step verification required.',
    removed: 'Requirement removed.',
    cancelled: 'Cancelled. The link no longer works.',
  },
};

/**
 * The waiting line (SCRUM-322). `shown`: its link is on the page, in the link panel. Otherwise the line
 * says that its address cannot be shown, and, unless it is one's own account (`self`: no Issue there),
 * that a new one can be issued, which `advise` false leaves to a line beside it that says so already.
 * `emailed`: asked for with Forgot password (story 1.17).
 */
export function waitingText(date, { shown = false, self = false, emailed = false, advise = true } = {}) {
  const line = SECURITY_MESSAGES.waiting(date);
  if (shown) return line;
  const why = emailed ? 'It was asked for with Forgot password, so its address cannot be shown here.' : 'Its address cannot be shown again.';
  if (self || !advise) return `${line} ${why}`;
  const when = emailed ? 'If the email did not reach them' : 'If nobody has it';
  return `${line} ${why} ${when}, issue a new one, which stops this one.`;
}

/**
 * Maps a link or two-step change's reply, checked against `schema`, as `changeOutcome` maps a change
 * (D-17, D-18), without its Name and Email fields: `{ kind: 'issued', link, expiresAt, linkId,
 * replaced }` (resetLink); `{ kind: 'cancelled', cancelledAt }` (resetLinkCancel and invitationCancel); `{ kind:
 * 'changed', entry }` (the detail entry, for the two-step changes); `{ kind: 'tokenRevoked', entry }` (the token's
 * entry as it is now); `{ kind: 'gone', message }` (`link_gone` and `access_token_not_found`:
 * "Not saved: " and its message); otherwise `changeOutcome`'s refusals, its `noAnswer` for resetLink with
 * a message that the link cannot be shown (story 12.1).
 */
export function securityOutcome(change, status, body, schema) {
  const { code } = errorOf(body);
  if (!(status >= 200 && status < 300) && (code === 'link_gone' || code === 'access_token_not_found')) {
    return { kind: 'gone', message: `${NOT_SAVED}${REFUSALS[code].message}` };
  }
  const outcome = changeOutcome(status, body, schema);
  if (outcome.message && change === 'twoStepReset' && (code === 'deployment_key_missing' || code === 'deployment_key_mismatch')) {
    return { ...outcome, message: `${outcome.message} ${SECURITY_MESSAGES.removeRequirementFirst}` };
  }
  if (outcome.kind === 'noAnswer' && change === 'resetLink') return { kind: 'noAnswer', message: SECURITY_MESSAGES.mayBeIssued };
  if (outcome.kind === 'changed') {
    if (change === 'resetLink') {
      const { link, expiresAt, linkId, replaced } = outcome.entry;
      return { kind: 'issued', link, expiresAt, linkId, replaced };
    }
    if (change === 'resetLinkCancel' || change === 'invitationCancel') return { kind: 'cancelled', cancelledAt: outcome.entry.cancelledAt };
    if (change === 'tokenRevoke') return { kind: 'tokenRevoked', entry: outcome.entry.entry };
    return outcome;
  }
  if (outcome.field) {
    // None of these changes takes a name or an email: a refusal naming one marks no field.
    const { field: _field, ...rest } = outcome;
    return rest;
  }
  return outcome;
}

/**
 * Sends one link, two-step or token change (`change` a key of SECURITY_CHANGE_URLS) as JSON with the app's
 * header, under `postJson`'s one deadline; never sent again. Resolves as `securityOutcome` does, or
 * `{ kind: 'noAnswer', message }` as `sendAccountChange` does.
 */
export async function sendSecurityChange(change, input, {
  fetcher = fetch, timeoutMs = CHANGE_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadSecurityRules,
} = {}) {
  const noAnswer = { kind: 'noAnswer', message: DETAIL_MESSAGES.noAnswer };
  const rules = loadRules().catch(() => null);
  const reply = await postJson(fetcher, SECURITY_CHANGE_URLS[change], JSON.stringify(securityChangeInput(change, input)), { timeoutMs, loadHeaders });
  if (reply === POST_NO_ANSWER || reply.bodyUnreadable) return noAnswer;
  const loaded = await rules;
  if (!loaded) return noAnswer;
  return securityOutcome(change, reply.status, reply.body, loaded[SECURITY_REPLIES[change]]);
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

// Story 1.11, spec 6 (D-10 to D-12, D-20; wording.md "Users"): the Unused links section under the
// people table. Its rows come from the Users read's `invitations` and `resetLinks`, merged and sorted
// by expiry here, on the page; each is cancelled by its link id through `sendSecurityChange`
// (invitationCancel or resetLinkCancel), with spec 5's outcomes.

/** The section's wording (wording.md, "Users"), word for word; the two caps and the status reused. */
export const UNUSED_LINKS_MESSAGES = {
  heading: 'Unused links',
  caption: 'Invitations and reset links not yet used',
  columns: ['Link', 'For', 'Issued by', 'Expires'],
  /** The visually hidden header of the column of Cancel buttons. */
  actions: 'Actions',
  kinds: { invitation: 'Invitation', resetLink: 'Password reset' },
  forText: (name, email) => `${name} (${email})`,
  cancel: 'Cancel',
  none: 'No unused links.',
  resetLinksCapped: 'Only the first 2,000 reset links, by expiry, are shown.',
  invitationsCapped: USERS_MESSAGES.invitationsCapped,
  cancelled: SECURITY_MESSAGES.status.cancelled,
  // Not in wording.md: the orchestrator's ruling of 2026-12-05 ("Claude, accepted on Kevin's
  // instruction"), story 1.10's no-answer line without "this person".
  noAnswer: `${NOT_KNOWN}there was no answer from the server. Check the list before trying once more.`,
  // Story 1.17, spec 9 (wording.md, "Users"): Issued by for an emailed reset link, which has no issuer.
  forgotPassword: 'Forgot password',
};

/**
 * A Cancel button's accessible name (D-10): "Cancel the ‹link kind› for ‹name› (‹email›)", the kind
 * written as the Link column writes it, in lower case inside the sentence, and the person as the For
 * column does: two people can have one name (SCRUM-322).
 */
export function cancelLabel(row) {
  return `Cancel the ${UNUSED_LINKS_MESSAGES.kinds[row.kind].toLowerCase()} for ${UNUSED_LINKS_MESSAGES.forText(row.name, row.email)}`;
}

/**
 * The Cancel names of `rows`, in their order. Rows that would share a name (one account with an
 * administrator's link and an emailed one) also say who issued each and when it expires, and rows alike
 * in that too get a number (SCRUM-322). A row alone keeps `cancelLabel`'s name.
 */
export function cancelLabels(rows) {
  // Each label held by more than one row gains `more`, told the row's place among those that hold it.
  const distinct = (labels, more) => {
    const count = new Map();
    for (const label of labels) count.set(label, (count.get(label) ?? 0) + 1);
    const seen = new Map();
    return labels.map((label, index) => {
      if (count.get(label) === 1) return label;
      seen.set(label, (seen.get(label) ?? 0) + 1);
      return `${label}${more(index, seen.get(label))}`;
    });
  };
  const named = distinct(rows.map(cancelLabel), (index) => {
    const { issuedBy, expiresAt } = rows[index];
    const who = issuedBy === UNUSED_LINKS_MESSAGES.forgotPassword ? 'asked for with Forgot password' : `issued by ${issuedBy}`;
    return `, ${who}, expires ${linkExpiryText(expiresAt)}`;
  });
  return distinct(named, (index, number) => `, number ${number}`);
}

/** The change that cancels a row of `kind` ('invitation' or 'resetLink'). */
export function cancelChangeFor(kind) {
  return kind === 'invitation' ? 'invitationCancel' : 'resetLinkCancel';
}

const KIND_ORDER = { invitation: 0, resetLink: 1 };

/**
 * The section's rows: every invitation and reset link of the read, each as `{ kind, linkId, name,
 * email, issuedBy, expiresAt }` (nothing else: no link is ever shown, D-12; `issuedBy` "Forgot password"
 * for an emailed reset link, story 1.17), sorted by expiry, the
 * earliest first; at the same instant invitations first, then by link id, so the order is stable.
 */
export function unusedLinks(invitations, resetLinks) {
  const rows = [
    ...invitations.map(({ linkId, name, email, invitedBy, expiresAt }) => ({ kind: 'invitation', linkId, name, email, issuedBy: invitedBy, expiresAt })),
    // An emailed reset link has no issuer (story 1.17): "Forgot password" names how it was asked for.
    ...resetLinks.map(({ linkId, name, email, issuedBy, expiresAt }) => ({
      kind: 'resetLink', linkId, name, email, issuedBy: issuedBy ?? UNUSED_LINKS_MESSAGES.forgotPassword, expiresAt,
    })),
  ];
  return rows.sort((a, b) => (Date.parse(a.expiresAt) - Date.parse(b.expiresAt))
    || (KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
    || (a.linkId < b.linkId ? -1 : Number(a.linkId > b.linkId)));
}
