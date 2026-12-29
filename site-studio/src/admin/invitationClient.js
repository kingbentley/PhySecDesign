// The invite panel's and the invitation page's talk with the server (story 1.4, S-27, S-30):
// invite, read and accept, each mapped to what the panel or page shows. No message here ever
// repeats what was typed or the secret (AD-22, standing rule 14); the secret travels only in a
// JSON body (D-1).
//
// This module imports nothing from shared/ except refusal.ts, as signInClient.js does, so
// `tests/invitation-client.test.mjs` runs it under `node --test` (review finding 8); the app's
// header comes from shared/routes.ts when a request is sent (`postJson.js`).
//
// Story 1.17, spec 9: "Email it" reads the settings through settingsClient.js, which keeps the same rule
// (only refusal.ts from shared/ at its start), and takes the one wait for a message that is sent from it.
// Story 1.18, spec 7: the list of outcomes a send can end as is shared/email.ts' own, loaded with a dynamic
// import beside the request, as settingsClient.js loads its rules; this module keeps no list of its own.
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { EMAIL_SEND_TIMEOUT_MS, readSettings } from './settingsClient.js';
import { waitWording } from './waitWording.js';

const INVITE_URL = '/api/v1/invitations';
const READ_URL = '/api/v1/invitations/read';
const ACCEPT_URL = '/api/v1/invitations/accept';
const EMAIL_URL = '/api/v1/invitations/email';

/** How long each request may take before it counts as no answer. Accepting includes a slow hash. */
export const INVITE_TIMEOUT_MS = 15000;
export const READ_TIMEOUT_MS = 10000;
export const ACCEPT_TIMEOUT_MS = 30000;

/** The invite panel's fields, in page order. */
export const INVITE_FIELDS = ['email', 'name', 'role'];
/** The invitation page's fields, in page order: the order a refusal's focus follows. */
export const ACCEPT_FIELDS = ['name', 'password', 'passwordAgain'];

/** Wording outside D-11, reused from the sign-in and set-up pages where it exists (spec 3). */
export const INVITATION_MESSAGES = {
  emailTaken: REFUSALS.invitation_email_taken.message,
  unusable: REFUSALS.invitation_unusable.message,
  // Story 1.11 (D-8; wording.md): a cancelled invitation, shown in the unusable view.
  cancelled: REFUSALS.invitation_cancelled.message,
  network: 'The server could not be reached. Check the connection and try again.',
  busy: 'Site Survey Design is busy. Try again in a moment.',
  updating: 'Site Survey Design is updating. Try again in a moment.',
  /** Too many looks at invitations from this address (SCRUM-291), worded as the reset page's. */
  wait: (seconds) => `Too many attempts. Wait ${waitWording(seconds)} before trying again.`,
  inviteOther: 'The invitation could not be created. Try again.',
  // Story 12.1 (E01-REQ-13): made, perhaps, and never shown.
  mayBeInvited: 'The invitation may have been made, but its link cannot be shown. Make a new one.',
  invalidInput: 'Some of the details were not accepted. Check each field and try again.',
  acceptFailed:
    'Your password may not have been set. Try again; if the link then no longer works, try signing in with your email and this password.',
  // Story 12.1 (E01-REQ-11): the server stopped before it could answer, or an earlier send may have used the link.
  mayExist: 'Your account may already exist. Try signing in with the password you chose.',
  signIn: 'Sign in',
  reopen: 'Open the invitation link again to continue.',
  // Story 1.10 (wording.md; D-6, D-17, D-18): the panel in Users. A refused send says "Not saved: "
  // and why, except the Email field's errors, which keep story 1.4's field-error form.
  accessChanged: 'Not saved: access changed.',
  projectGone: 'Not saved: one of the chosen projects is no longer on this installation. The list was read again.',
  invalidProjects: `Not saved: ${REFUSALS.invalid_input.message}`,
  projectsHeading: 'Projects (optional)',
  projectsHint: 'They are added to these projects when they accept the invitation.',
  noProjects: 'There are no projects yet.',
  projectsCapped: 'Only the first 2,000 projects, by name, and any already chosen are listed.',
  projectsNotLoaded: 'Projects could not be loaded. You can invite without them, or close and try again.',
  projectsPartial: 'This list of projects may not be complete. The ones chosen here will be added.',
  // Story 1.17, spec 9 (D-10; wording.md "Invite panel"): "Email it" beside Copy link and its own status
  // line. The accepted line names the invited email (`emailSentLine`). Limit, email off and either
  // deployment key refusal read "Not sent: ", their line and "Copy the link instead."; the key's line is the
  // panel's own (story 1.18, spec 7), whatever the service, in place of the refusals' text, which speaks of
  // two-step verification. A mail server's seven outcomes that sent nothing share `emailNotSent`.
  emailIt: 'Email it',
  emailAgain: 'Email it again',
  emailSending: 'Sending…',
  emailRefused: 'Not sent: the email service refused the message. Copy the link instead.',
  emailUnconfirmed: 'Not known whether it was sent: the email service did not confirm it. Copy the link to be sure.',
  emailNoAnswer: 'Not known whether it was sent: there was no answer. Copy the link to be sure.',
  emailUpdating: `Not sent: ${REFUSALS.updating.message}`,
  emailLimit: `Not sent: ${REFUSALS.email_limit.message} Copy the link instead.`,
  emailOff: `Not sent: ${REFUSALS.email_off.message} Copy the link instead.`,
  emailKey: "Not sent: this installation's deployment key is missing or does not match, so the email settings cannot be read. Ask the person who deployed it. Copy the link instead.",
  emailNotSent: 'Not sent: the mail server could not take the message. Copy the link instead. A test message in Settings shows why.',
  // The invite's two refusals that read the session again, which here are of a message, not a save (D-32).
  emailAccessChanged: 'Not sent: access changed.',
  emailAccountChanged: `Not sent: ${REFUSALS.account_changed.message}`,
};

/** "Email it" accepted (wording.md): "Sent to ‹email›. You can still copy the link.", the invited email as the server answered it. */
export const emailSentLine = (recipient) => `Sent to ${recipient}. You can still copy the link.`;

/**
 * What the panel says of each outcome of shared/email.ts' `EMAIL_SEND_OUTCOMES` (story 1.18, spec 7): a line, or for
 * `accepted` the function of the recipient that makes it. Every outcome of the list has one; a test fails for one
 * that has none, and for a line of none.
 */
export const INVITATION_EMAIL_LINES = {
  accepted: emailSentLine,
  unconfirmed: INVITATION_MESSAGES.emailUnconfirmed,
  refused: INVITATION_MESSAGES.emailRefused,
  not_reached: INVITATION_MESSAGES.emailNotSent,
  secure_failed: INVITATION_MESSAGES.emailNotSent,
  no_secure: INVITATION_MESSAGES.emailNotSent,
  sign_in_not_offered: INVITATION_MESSAGES.emailNotSent,
  not_smtp: INVITATION_MESSAGES.emailNotSent,
  connection_lost: INVITATION_MESSAGES.emailNotSent,
  timed_out: INVITATION_MESSAGES.emailNotSent,
};

/** Each project's choices in the panel, in order: its value and its label (D-6). Not added is the default. */
export const INVITATION_PROJECT_ROLES = [['none', 'Not added'], ['editor', 'Editor'], ['viewer', 'Viewer']];

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function refusalOf(body) {
  return isObject(body?.error) ? body.error : {};
}

/** A secret the input schema refuses (empty or over-long) is a link that does not work either. */
const isRefusedSecret = (error) => error.code === 'invalid_input' && error.field === 'secret';

/** A refusal's field naming the projects section: `projects` itself or a path inside it (`projects.3.role`). */
const isProjectsField = (field) => field === 'projects' || (typeof field === 'string' && field.startsWith('projects.'));

const mayBeInvited = () => ({ kind: 'noAnswer', message: INVITATION_MESSAGES.mayBeInvited });

/**
 * Maps an invite reply to what the panel shows. Returns one of
 * `{ kind: 'invited', link, expiresAt }`, `{ kind: 'field', field, message }` (a refusal naming a
 * panel field: `invitation_email_taken`, and `invitation_account_deactivated` by Email with its
 * message, story 1.10's D-9), `{ kind: 'projectGone', message }` (`project_not_found`: the projects
 * section shows the line and reads the list again, D-18), `{ kind: 'projects', message }`
 * (`invalid_input` naming `projects` or a path inside it: shown by the projects section),
 * `{ kind: 'signedOut', message }` (`not_signed_in` or `access_changed`: the session is read;
 * `message` is the refusal's own, shown when that read cannot be checked), `{ kind: 'adminOnly',
 * message }` (`administrator_only`: "Not saved: access changed." is shown, then the session is read,
 * D-17), `{ kind: 'accountChanged', message }` (`account_changed`: shown, then the session is read,
 * D-18), `{ kind: 'noAnswer', message }` (the invitation may have been made: `may_have_been_saved`, story
 * 12.1, or, SCRUM-306, a success without a usable link or a 5xx that does not say nothing was changed:
 * shown above the button, and Users is read again) or `{ kind: 'refused', message }` (shown there too).
 * Every refusal keeps what was entered (D-18).
 */
export function inviteOutcome(status, body) {
  if (status >= 200 && status < 300) {
    if (isObject(body) && typeof body.link === 'string' && /\/invite#[A-Za-z0-9_-]{43}$/.test(body.link)
      && typeof body.expiresAt === 'string' && !Number.isNaN(Date.parse(body.expiresAt))) {
      return { kind: 'invited', link: body.link, expiresAt: body.expiresAt };
    }
    return mayBeInvited();
  }
  const error = refusalOf(body);
  switch (error.code) {
    case 'invitation_email_taken':
      return { kind: 'field', field: 'email', message: INVITATION_MESSAGES.emailTaken };
    case 'invitation_account_deactivated':
      return { kind: 'field', field: 'email', message: REFUSALS.invitation_account_deactivated.message };
    case 'project_not_found':
      return { kind: 'projectGone', message: INVITATION_MESSAGES.projectGone };
    case 'invalid_input':
      if (INVITE_FIELDS.includes(error.field)) return { kind: 'field', field: error.field, message: null };
      if (isProjectsField(error.field)) return { kind: 'projects', message: INVITATION_MESSAGES.invalidProjects };
      return { kind: 'refused', message: INVITATION_MESSAGES.invalidInput };
    // A session ended by deactivation is refused `access_changed` (story 1.9's D-10): the page's
    // session read decides, as for `not_signed_in`; each keeps its own message for when that read
    // cannot be checked.
    case 'not_signed_in':
      return { kind: 'signedOut', message: REFUSALS.not_signed_in.message };
    case 'access_changed':
      return { kind: 'signedOut', message: REFUSALS.access_changed.message };
    // A demoted administrator's invite (story 1.9's D-10, review finding E11; story 1.10's D-17):
    // "Not saved: access changed.", then the session is read, so the page learns the new role at once.
    case 'administrator_only':
      return { kind: 'adminOnly', message: INVITATION_MESSAGES.accessChanged };
    // Another account signed in since the page was drawn (D-6's binding): "Not saved: " and its
    // message, as the detail shows it (whole-story review, ruling 2), then the session is read, which
    // reloads the page for a different account (D-18).
    case 'account_changed':
      return { kind: 'accountChanged', message: `Not saved: ${REFUSALS.account_changed.message}` };
    case 'updating':
      return { kind: 'refused', message: INVITATION_MESSAGES.updating };
    case 'may_have_been_saved':
      return mayBeInvited();
    default: {
      // A refusal that names no field shows its server message; anything else is a failure. A server
      // fault, or a 5xx no code explains, may have come after the invitation was made.
      const known = typeof error.code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, error.code);
      if (status >= 500 && (!known || error.code === 'internal_error')) return mayBeInvited();
      return { kind: 'refused', message: known ? REFUSALS[error.code].message : INVITATION_MESSAGES.inviteOther };
    }
  }
}

/**
 * Maps an invitation read's reply to what the page shows. Returns one of
 * `{ kind: 'invitation', invitation }` (`{ inviterName, installationName, email, name, role }`),
 * `{ kind: 'unusable' }` (D-3), `{ kind: 'unusable', message }` for a cancelled invitation (story
 * 1.11, D-8: the same view with `invitation_cancelled`'s message), `{ kind: 'updating' }` (the update
 * wording with Try again; the product owner, 2026-11-21), `{ kind: 'wait', message }` (too many attempts, SCRUM-291) or
 * `{ kind: 'unknown' }` ("The invitation cannot be checked").
 */
export function readOutcome(status, body) {
  if (status >= 200 && status < 300) {
    if (isObject(body)
      && ['inviterName', 'installationName', 'email', 'name'].every((key) => typeof body[key] === 'string')
      && (body.role === 'administrator' || body.role === 'standard')) {
      const { inviterName, installationName, email, name, role } = body;
      return { kind: 'invitation', invitation: { inviterName, installationName, email, name, role } };
    }
    return { kind: 'unknown' };
  }
  const error = refusalOf(body);
  if (error.code === 'invitation_unusable' || isRefusedSecret(error)) return { kind: 'unusable' };
  if (error.code === 'invitation_cancelled') return { kind: 'unusable', message: INVITATION_MESSAGES.cancelled };
  // During an update the page says so rather than "check the connection" (Kevin, 2026-11-21).
  if (error.code === 'updating') return { kind: 'updating' };
  if (error.code === 'signin_wait') return { kind: 'wait', message: INVITATION_MESSAGES.wait(error.retryAfterSeconds) };
  return { kind: 'unknown' };
}

/**
 * Maps an accept reply to what the page shows. Returns one of `{ kind: 'accepted', name, accountId }`,
 * `{ kind: 'unusable' }` (with `message` for a cancelled invitation, story 1.11's D-8),
 * `{ kind: 'busy' }`, `{ kind: 'updating' }` (nothing was saved: the form stays; story 12.1,
 * E01-REQ-23), `{ kind: 'wait', message }` (too many attempts: nothing was saved, the form stays;
 * SCRUM-291), `{ kind: 'field', field }` (`name` or `password`; with `tooCommon: true` for a password too
 * easy to guess, story 12.2), `{ kind: 'mayExist' }`
 * (`may_have_been_saved`: the account may have been made; E01-REQ-11) or `{ kind: 'failed' }` (no
 * answer, a timeout, `internal_error`, or any other refusal: the password may have been set; review
 * finding 7). With `afterNoAnswer` (an earlier accept of this link ended as one of the last two), a
 * link that no longer works is `mayExist`: that accept may be what used it up.
 */
export function acceptOutcome(status, body, { afterNoAnswer = false } = {}) {
  if (status >= 200 && status < 300) {
    // The offer's requests are bound to the account just made (SCRUM-298), so a reply without it is not the declared one.
    if (isObject(body) && typeof body.name === 'string' && typeof body.accountId === 'string') return { kind: 'accepted', name: body.name, accountId: body.accountId };
    return { kind: 'failed' };
  }
  const error = refusalOf(body);
  switch (error.code) {
    case 'invitation_unusable':
      return { kind: afterNoAnswer ? 'mayExist' : 'unusable' };
    case 'invitation_cancelled':
      return { kind: 'unusable', message: INVITATION_MESSAGES.cancelled };
    case 'may_have_been_saved':
      return { kind: 'mayExist' };
    case 'signin_busy':
      return { kind: 'busy' };
    case 'updating':
      return { kind: 'updating' };
    case 'signin_wait':
      return { kind: 'wait', message: INVITATION_MESSAGES.wait(error.retryAfterSeconds) };
    // Story 12.2: the password is one of those too easy to guess; nothing was saved.
    case 'password_too_common':
      return { kind: 'field', field: 'password', tooCommon: true };
    case 'invalid_input':
      if (isRefusedSecret(error)) return { kind: 'unusable' };
      if (error.field === 'password' || error.field === 'name') return { kind: 'field', field: error.field };
      return { kind: 'failed' };
    default:
      return { kind: 'failed' };
  }
}

/** The shared rules "Email it" needs, loaded when a request is sent (`EMAIL_SEND_OUTCOMES`). */
const loadEmailRules = () => import('../../shared/email.ts');

const isWholeNumberOrNull = (value) => value === null || Number.isInteger(value);

/**
 * Maps an "Email it" reply (story 1.17, spec 6's `invitationEmail`: `{ outcome, status, recipient }`) to
 * what the panel shows, `outcomes` being shared/email.ts' `EMAIL_SEND_OUTCOMES` (none given: none is known).
 * Returns one of
 * - `{ kind: 'sent', message }`: the service accepted it; the line names the invited email;
 * - `{ kind: 'line', message }`: any other answer, shown in the button's own status line: the service
 *   refused it or did not confirm it (the latter also when the object stopped and the recipient is null,
 *   worded without an address); a mail server could not take it (one line for its seven outcomes that sent
 *   nothing); the limit, email off, the deployment key, an update; the invitation
 *   cancelled or no longer usable (the refusal's text); anything else, a success that is not the declared
 *   reply included, is not known to have been sent;
 * - `{ kind: 'signedOut' | 'adminOnly' | 'accountChanged', message }`: the kinds `inviteOutcome` answers, so
 *   the panel behaves as the invite does; the last two read "Not sent: " (D-32).
 */
export function emailOutcome(status, body, outcomes = []) {
  if (status >= 200 && status < 300) {
    const known = isObject(body) && Array.from(outcomes).includes(body.outcome) && Object.prototype.hasOwnProperty.call(INVITATION_EMAIL_LINES, body.outcome);
    if (known && isWholeNumberOrNull(body.status) && (body.recipient === null || typeof body.recipient === 'string')) {
      const line = INVITATION_EMAIL_LINES[body.outcome];
      if (typeof line === 'string' && line.length > 0) return { kind: 'line', message: line };
      if (typeof line === 'function' && typeof body.recipient === 'string' && body.recipient.length > 0) return { kind: 'sent', message: line(body.recipient) };
    }
    return { kind: 'line', message: INVITATION_MESSAGES.emailNoAnswer };
  }
  const { code } = refusalOf(body);
  switch (code) {
    case 'not_signed_in':
    case 'access_changed':
      return inviteOutcome(status, body);
    case 'administrator_only':
      return { kind: 'adminOnly', message: INVITATION_MESSAGES.emailAccessChanged };
    case 'account_changed':
      return { kind: 'accountChanged', message: INVITATION_MESSAGES.emailAccountChanged };
    case 'email_limit':
      return { kind: 'line', message: INVITATION_MESSAGES.emailLimit };
    case 'email_off':
      return { kind: 'line', message: INVITATION_MESSAGES.emailOff };
    case 'deployment_key_missing':
    case 'deployment_key_mismatch':
      return { kind: 'line', message: INVITATION_MESSAGES.emailKey };
    case 'updating':
      return { kind: 'line', message: INVITATION_MESSAGES.emailUpdating };
    case 'invitation_cancelled':
    case 'invitation_unusable':
      return { kind: 'line', message: REFUSALS[code].message };
    default:
      return { kind: 'line', message: INVITATION_MESSAGES.emailNoAnswer };
  }
}

/** The secret of an invitation link: its fragment, which no server ever receives in an address (standing rule 14). */
export function invitationSecretOf(link) {
  return link.slice(link.lastIndexOf('#') + 1);
}

/**
 * Whether email is working (D-11), from the administrator's settings read, made when the panel shows a
 * link. Anything but a read that says so, a failed read included, is false: then no button.
 */
export async function readEmailWorking({ read = readSettings } = {}) {
  try {
    const outcome = await read();
    return outcome?.kind === 'settings' && outcome.settings?.email?.working === true;
  } catch {
    return false;
  }
}

/**
 * Posts `input` as JSON under `postJson`'s one deadline, which covers loading the app's header as
 * well as the request (pull request 12, review round 1); resolves as `postJson` does.
 */
function post(fetcher, url, input, timeoutMs, loadHeaders) {
  return postJson(fetcher, url, JSON.stringify(input), { timeoutMs, loadHeaders });
}

/**
 * Sends the invite request (`{ accountId, email, name, role, projects }`: the account the page shows,
 * story 1.10's D-6, then the panel's fields and the chosen projects); resolves as `inviteOutcome` does.
 * No answer to a request that was sent may have made the invitation; one never sent (the app's header
 * could not be loaded in time) is refused with the network's line.
 */
export async function submitInvite(input, fetcher = fetch, { timeoutMs = INVITE_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  let sent = false;
  const send = (url, init) => {
    sent = true;
    return fetcher(url, init);
  };
  const reply = await post(send, INVITE_URL, input, timeoutMs, loadHeaders);
  if (reply === NO_ANSWER) return sent ? mayBeInvited() : { kind: 'refused', message: INVITATION_MESSAGES.network };
  return inviteOutcome(reply.status, reply.body);
}

/**
 * Sends "Email it" (`{ accountId, secret }`: the account the page shows and the shown link's secret, in
 * the JSON body only, D-10) under the one wait of every request that sends a message, longer than a mail
 * server's 50 seconds (D-10); never sent again, since the message may have gone. Resolves as `emailOutcome`
 * does; no answer, a body cut off, the deadline, or a success when the shared rules could not be loaded, or not
 * within the same wait, is not known to have been sent. A refusal does not wait for the rules.
 */
export async function sendInvitationEmail(input, fetcher = fetch, {
  timeoutMs = EMAIL_SEND_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadEmailRules,
} = {}) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const rules = loadRules().catch(() => null);
  try {
    const reply = await post(fetcher, EMAIL_URL, { accountId: input.accountId, secret: input.secret }, timeoutMs, loadHeaders);
    if (reply === NO_ANSWER || reply.bodyUnreadable) return { kind: 'line', message: INVITATION_MESSAGES.emailNoAnswer };
    // Only a 2xx is read by the rules. Without them it reads as no answer.
    const loaded = reply.status >= 200 && reply.status < 300 ? await Promise.race([rules, late]) : null;
    return emailOutcome(reply.status, reply.body, loaded?.EMAIL_SEND_OUTCOMES ?? []);
  } finally {
    clearTimeout(timer);
  }
}

/** Reads the invitation for `secret`; resolves as `readOutcome` does. */
export async function readInvitation(secret, fetcher = fetch, { timeoutMs = READ_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  const reply = await post(fetcher, READ_URL, { secret }, timeoutMs, loadHeaders);
  if (reply === NO_ANSWER) return { kind: 'unknown' };
  return readOutcome(reply.status, reply.body);
}

/**
 * Sends the accept request (`{ secret, name, password }`); resolves as `acceptOutcome` does.
 * `afterNoAnswer` says that an earlier accept of this link may have made the account. `failed` after a 2xx
 * carries `sessionMayBeSet: true`: the reply's cookie may be stored.
 */
export async function submitAccept({ afterNoAnswer = false, ...input }, fetcher = fetch, { timeoutMs = ACCEPT_TIMEOUT_MS, loadHeaders = appHeaders } = {}) {
  let succeeded = false;
  const onResponse = ({ status }) => { succeeded = status >= 200 && status < 300; };
  const reply = await postJson(fetcher, ACCEPT_URL, JSON.stringify(input), { timeoutMs, loadHeaders, onResponse });
  const outcome = reply === NO_ANSWER ? { kind: 'failed' } : acceptOutcome(reply.status, reply.body, { afterNoAnswer });
  return succeeded && outcome.kind === 'failed' ? { ...outcome, sessionMayBeSet: true } : outcome;
}
