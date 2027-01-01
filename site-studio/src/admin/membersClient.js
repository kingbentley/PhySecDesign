// A project's members page's talk with the server (story 1.12, spec 3a; D-5 to D-9, D-11 to D-13;
// wording.md "A project's members"): the members read (`GET /api/v1/project/members`) and story 1.8's
// three changes (add, role, remove), used unchanged (D-11). Each reply is mapped to what the page
// shows by a pure function: the read as `usersClient.js` maps the Users read (story 1.10's D-18), a
// change as its `changeOutcome` maps one (story 1.10's D-17, D-18), with the membership refusals that
// show the page is stale (`member_exists`, `membership_changed`, `account_deactivated`,
// `account_not_found`) as `stale`, to be read again, and `project_not_found` as `projectGone`. Each
// change is sent once with the app's header through `postJson` and never again. No message repeats
// an entered value (AD-22): a refusal shows its code's own message, and names shown are stored names.
//
// The reply schemas are story 1.8's, in shared/projects.ts, loaded only when a request is sent (as
// `usersClient.js` loads its own), so `tests/` loads this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER as POST_NO_ANSWER, appHeaders, postJson } from './postJson.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { noteAnswered } from '../sync/connection.js';

/** The members read's address (shared/routes.ts `projectMembers`); the add posts to the same path. */
export const MEMBERS_URL = '/api/v1/project/members';

/** Each change's route (shared/routes.ts: projectMemberAdd, projectMemberRole, projectMemberRemove). */
export const MEMBER_CHANGE_URLS = {
  add: '/api/v1/project/members',
  role: '/api/v1/project/members/role',
  remove: '/api/v1/project/members/remove',
};

/** How long the read may take before it counts as no answer, as the Users read's. */
export const MEMBERS_TIMEOUT_MS = 10000;

/** How long a change may take before it counts as no answer, as a Users change's. */
export const MEMBER_CHANGE_TIMEOUT_MS = 15000;

const NOT_SAVED = 'Not saved: ';
const NOT_KNOWN = 'Not known whether this was saved: ';
const notSaved = (reason) => `${NOT_SAVED}${reason}`;

const ROLE_WORDS = { editor: 'Editor', viewer: 'Viewer' };
/** "an Editor" or "a Viewer", for the status lines. */
const withArticle = (role) => (role === 'editor' ? 'an Editor' : 'a Viewer');

/** The page's wording (story 1.12's `wording.md`, "A project's members"), word for word. */
export const MEMBERS_MESSAGES = {
  backToProjects: 'Back to Projects',
  loadingProject: 'Loading the project…',
  loadingMembers: 'Loading members…',
  loadingPeople: 'Loading people…',
  openProject: 'Open project',
  administratorsLine: 'Administrators open every project as an Editor, member or not. A role given to an administrator here decides what their access tokens may do in this project, and applies to them if they become a standard user.',
  projectFailed: 'This project could not be loaded. Check the connection and try again.',
  notFoundHeading: 'Project not found',
  notFound: REFUSALS.project_not_found.message,
  membersHeading: 'Members',
  // Pull request 24, review round 1: a deactivated member is listed but cannot open the project.
  caption: 'Project members',
  columns: ['Name', 'Email', 'Role', 'State', 'Added'],
  /** The visually hidden header of the column of row buttons. */
  actions: 'Actions',
  roles: ROLE_WORDS,
  // Story 1.10's state chips, reused.
  active: 'Active',
  deactivated: 'Deactivated',
  empty: 'No one is a member of this project yet. Administrators can still open it.',
  membersFailed: 'The members could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  makeViewer: 'Make Viewer',
  makeEditor: 'Make Editor',
  remove: 'Remove',
  /** A row button's accessible name (D-7): the visible label first, then the person by name and email. */
  rowLabel: (label, name, email) => `${label}: ${name} (${email})`,
  // Spec 3b's Remove step (D-8, D-9; criterion 4).
  removeQuestion: (name, project) => `Remove ${name} from ${project}?`,
  // When no project name has been read (whole-story review, finding 2: orchestrator ruling of
  // 2026-12-07, Claude, accepted on Kevin's instruction; wording.md has no such form).
  removeQuestionThisProject: (name) => `Remove ${name} from this project?`,
  removeDetail: 'They can no longer open this project. Everything they entered in it stays, with their name on it.',
  removeSelf: 'This is your account: you still open every project as an administrator.',
  removeOtherAdministrator: 'They are an administrator, so they can still open this project as an Editor.',
  cancel: 'Cancel',
  addHeading: 'Add a member',
  personLabel: 'Person',
  choosePerson: 'Choose a person',
  /** A person in the list (D-6, D-9): "‹name› (‹email›)", an administrator's with " — Administrator". */
  personOption: (name, email, administrator) => `${name} (${email})${administrator ? ' — Administrator' : ''}`,
  roleLegend: 'Role',
  add: 'Add',
  adding: 'Adding…',
  noPerson: 'Choose a person.',
  noneLeft: 'Everyone who can be added is already a member.',
  peopleCapped: 'Only the first 2,000 people, by name, can be chosen.',
  peopleFailed: 'People could not be loaded, so no one can be added now.',
  // SCRUM-328: what the page cannot say without the people.
  administratorsUnmarked: 'Administrators are not marked, because the people could not be loaded.',
  removeMayBeAdministrator: 'They may be an administrator, who could still open this project as an Editor.',
  status: {
    added: (name, role) => `${name} was added as ${withArticle(role)}.`,
    role: (name, role) => `${name} is now ${withArticle(role)}.`,
    removed: (name) => `${name} was removed from this project. Their earlier entries stay.`,
  },
  readAgain: 'Read again',
  // Story 1.10's, reused (D-17).
  accessChanged: `${NOT_SAVED}access changed.`,
  noAnswer: `${NOT_KNOWN}there was no answer from the server. The members were read again: check them before trying once more.`,
  noAnswerUnread: `${NOT_KNOWN}there was no answer from the server. Read the members again before trying once more.`,
};

/** A member's role as the table writes it (D-5): text, not a chip (story 1.8's D-11). */
export function memberRoleText(role) {
  return ROLE_WORDS[role] ?? ROLE_WORDS.viewer;
}

/** The role the row's one button gives (D-7): Viewer for an Editor, Editor for a Viewer. */
export function otherRole(role) {
  return role === 'editor' ? 'viewer' : 'editor';
}

/** The Added cell (D-5): day, month name and year in the viewer's time zone (`timeZone` is for tests). */
export function addedDate(addedAt, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone }).formatToParts(new Date(addedAt));
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}`;
}

/**
 * The people the add form offers (D-6, D-13): the Users read's accounts that are active and not a
 * member of the project, in the read's order. `members` is the members read's list.
 */
export function offeredPeople(accounts, members) {
  const memberIds = new Set(members.map((member) => member.accountId));
  return accounts.filter((entry) => entry.active && !memberIds.has(entry.id));
}

/** The rules this client checks replies against, loaded when a request is sent. */
const loadMemberRules = () => import('../../shared/projects.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's (for the reads, as `usersOutcome`). */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);

/**
 * Maps the members read's reply, checked against `schema` (`projectMembersReply`), as the Users read
 * is mapped (story 1.10's D-18): `{ kind: 'members', members }`; `{ kind: 'projectGone', message }`
 * (`project_not_found`: the page shows "Project not found", D-5); `{ kind: 'signedOut', message }`
 * (`not_signed_in`, `access_changed`); `{ kind: 'adminOnly' }` (`administrator_only`: the standard
 * user's text in place of the page, then the session read, D-1); `{ kind: 'accountChanged' }` (the
 * session read); `{ kind: 'refused', message }` (any other known refusal); `{ kind: 'failed' }` for a
 * reply that is not the declared one, a 5xx, `internal_error`, `updating` or a reply with no known code.
 */
export function membersOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'members', members: parsed.data.members } : { kind: 'failed' };
  }
  const error = errorOf(body);
  if (status >= 500 || !isKnownCode(error.code) || error.code === 'internal_error' || error.code === 'updating') return { kind: 'failed' };
  if (error.code === 'project_not_found') return { kind: 'projectGone', message: REFUSALS.project_not_found.message };
  if (error.code === 'not_signed_in' || error.code === 'access_changed') return { kind: 'signedOut', message: refusalMessage(error) };
  if (error.code === 'administrator_only') return { kind: 'adminOnly' };
  if (error.code === 'account_changed') return { kind: 'accountChanged' };
  return { kind: 'refused', message: refusalMessage(error) };
}

/** The refusals that show the page is stale: "Not saved: ‹message›" with Read again (D-12). */
const STALE_CODES = new Set(['member_exists', 'membership_changed', 'account_deactivated', 'account_not_found']);

/**
 * Maps a change's reply, checked against `schema` (`projectMemberReply` for an add or a role change,
 * `projectMemberRemoveReply` for a removal), as story 1.10's `changeOutcome` maps one (D-17, D-18;
 * D-12). Every refusal keeps what was chosen and is never sent again:
 * `{ kind: 'changed', member }` (an add or a role change: the member as stored, used only for the
 * status line, D-11); `{ kind: 'removed' }`; `{ kind: 'stale', message }` (`member_exists`,
 * `membership_changed`, `account_deactivated`, `account_not_found`: "Not saved: " and the message,
 * with Read again); `{ kind: 'projectGone', message }` (`project_not_found`: Project not found);
 * `{ kind: 'adminOnly', message }` ("Not saved: access changed.", then the session read; the page
 * stays); `{ kind: 'accountChanged', message }` (shown, then the session read); `{ kind: 'signedOut',
 * message }` (`not_signed_in`, `access_changed`: the session read and story 1.6's dialog, the
 * refusal's own message shown if that read cannot be checked); `{ kind: 'noAnswer', message }`
 * (`may_have_been_saved`, story 12.1; `internal_error`, which the router also answers after the work is
 * done; and a 5xx with no known code, as something between the page and the server answers: as when no
 * answer came); `{ kind: 'refused', message }` ("Not
 * saved: " and the message: `two_step_setup_required`, `invalid_input`, `updating`
 * and any other known code; `internal_error`'s for a success that is not the declared reply or a
 * 4xx with no known code).
 */
export function memberChangeOutcome(change, status, body, schema) {
  const failed = { kind: 'refused', message: notSaved(REFUSALS.internal_error.message) };
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return failed;
    return change === 'remove' ? { kind: 'removed' } : { kind: 'changed', member: parsed.data.member };
  }
  const { code } = errorOf(body);
  if (!isKnownCode(code)) return status >= 500 ? { kind: 'noAnswer', message: MEMBERS_MESSAGES.noAnswer } : failed;
  if (STALE_CODES.has(code)) return { kind: 'stale', message: notSaved(REFUSALS[code].message) };
  switch (code) {
    case 'project_not_found':
      return { kind: 'projectGone', message: REFUSALS.project_not_found.message };
    case 'administrator_only':
      return { kind: 'adminOnly', message: MEMBERS_MESSAGES.accessChanged };
    case 'account_changed':
      return { kind: 'accountChanged', message: notSaved(REFUSALS.account_changed.message) };
    case 'not_signed_in':
    case 'access_changed':
      return { kind: 'signedOut', message: REFUSALS[code].message };
    case 'may_have_been_saved':
    case 'internal_error':
      return { kind: 'noAnswer', message: MEMBERS_MESSAGES.noAnswer };
    default:
      return { kind: 'refused', message: notSaved(REFUSALS[code].message) };
  }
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
 * One GET of `url` under one deadline, without the app's header (a read needs none), in the shape of
 * `usersClient.js`'s `getJson` (copied, not shared: that file is only imported here). The reply is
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
    noteAnswered();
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
    // review round 1).
    controller.abort();
  }
}

/** One GET of project `projectId`'s members; resolves as `membersOutcome` does, or `{ kind: 'noAnswer' }` (`getJson`). */
export function readMembers(projectId, { fetcher = fetch, timeoutMs = MEMBERS_TIMEOUT_MS, loadRules = loadMemberRules } = {}) {
  const url = `${MEMBERS_URL}?${new URLSearchParams({ projectId })}`;
  return getJson(url, (status, body, rules) => membersOutcome(status, body, rules.projectMembersReply), { fetcher, timeoutMs, loadRules });
}

/**
 * What `change` sends of `input` (`{ accountId, projectId, memberId, role, version }`), each route's
 * input being strict: an add the page's account, the project, the person and the role, with no
 * version (it creates or revives a row, story 1.8's D-1); a role change the same with the version the
 * page read; a removal the page's account, the project, the person and the version (standing rule 1).
 */
export function memberChangeInput(change, input) {
  const { accountId, projectId, memberId, role, version } = input;
  if (change === 'add') return { accountId, projectId, memberId, role };
  if (change === 'role') return { accountId, projectId, memberId, role, version };
  return { accountId, projectId, memberId, version };
}

/** Each change's reply schema, by name in shared/projects.ts. */
const CHANGE_REPLIES = { add: 'projectMemberReply', role: 'projectMemberReply', remove: 'projectMemberRemoveReply' };

/**
 * Sends one change (`change` a key of MEMBER_CHANGE_URLS) as JSON with the app's header, under
 * `postJson`'s one deadline; never sent again. Resolves as `memberChangeOutcome` does, or
 * `{ kind: 'noAnswer', message }` too when there was no reply, the body was cut off, or the reply's
 * rules could not be loaded (the change may have landed: the page reads the members again, D-12).
 * `postJson` raises the set-up-only event on every reply (`noteTwoStepSetupRequired`).
 */
export async function sendMemberChange(change, input, {
  fetcher = fetch, timeoutMs = MEMBER_CHANGE_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadMemberRules,
} = {}) {
  const noAnswer = { kind: 'noAnswer', message: MEMBERS_MESSAGES.noAnswer };
  const rules = loadRules().catch(() => null);
  const reply = await postJson(fetcher, MEMBER_CHANGE_URLS[change], JSON.stringify(memberChangeInput(change, input)), { timeoutMs, loadHeaders });
  if (reply === POST_NO_ANSWER || reply.bodyUnreadable) return noAnswer;
  const loaded = await rules;
  if (!loaded) return noAnswer;
  return memberChangeOutcome(change, reply.status, reply.body, loaded[CHANGE_REPLIES[change]]);
}
