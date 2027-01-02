// The projects list page's talk with the server (story 1.7, spec 3; D-2, D-9): the list read and the
// create, each reply mapped to what the page shows by a pure function, and the page's wording
// (`wording.md`, word for word; story 1.15's two lines for standard users who may create). No message
// repeats what was typed (AD-22): a refusal shows the reply's message, and only a project's stored
// name is shown back, as a name.
//
// The reply schemas are spec 1's, in shared/projects.ts, loaded only when a request is sent (as
// `postJson` loads the app's header), so `tests/` loads this module under `node --test`; the page
// itself imports the name rule from there.
import { REFUSALS } from '../../shared/refusal.ts';
import { NO_ANSWER, appHeaders } from '../admin/postJson.js';
import { readSession } from '../admin/setupState.js';
import { waitWording } from '../admin/waitWording.js';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { noteAnswered } from '../sync/connection.js';
import { dateTimeText } from '../dateTimeText.js';

export const PROJECTS_URL = '/api/v1/projects';

/** How long each request may take before it counts as no answer: a read as My account's, a write as a name change's. */
export const LIST_TIMEOUT_MS = 10000;
/** How long the body of a project's reading may take once its reply has begun: a floor may be 10 MB (version 6 story 2.6). */
export const FLOOR_BODY_LIMIT_MS = 60000;
export const CREATE_TIMEOUT_MS = 15000;

/** The page's wording (story 1.7's `wording.md`, Projects list and Create project form; story 1.8's, the role). */
export const PROJECTS_MESSAGES = {
  title: 'Projects · Site Survey Design',
  heading: 'Projects',
  noticeLabel: 'Testing only',
  notice: 'This build does not save drawings: import them again after you reload the page. If you leave the page while it says Saving, Unsaved or Conflict, those edits are lost. Do not use it for real project data.',
  create: 'Create project',
  standardEmpty: 'You have not been added to a project yet. Ask an administrator.',
  administratorEmpty: 'There are no projects yet.',
  // Story 1.15 (spec 4; its wording.md, Projects list; D-7): a standard user's empty list while creation
  // is allowed, and a standard user's create refused administrator_only (the setting turned off meanwhile).
  standardEmptyMayCreate: 'No projects yet. Create one, or ask an administrator to add you to a project.',
  creationOff: 'Not created: only an administrator can create projects on this installation now.',
  loading: 'Loading projects…',
  loadFailed: 'The projects could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  nameLabel: 'Project name',
  nameHint: '1 to 120 characters. Two projects can have the same name.',
  nameEmpty: 'Enter a project name.',
  nameTooLong: 'Use at most 120 characters.',
  // Story 2.1: the first work scope, asked for with the project, and what each row shows of it.
  scopeLabel: 'First work scope',
  scopeHint: '1 to 80 characters. You can add later scopes when this one is closed.',
  scopeDefault: 'Initial design',
  scopeEmpty: 'Enter a name for the first work scope.',
  scopeTooLong: 'Use 80 characters or fewer.',
  scopeStates: { in_progress: 'In progress' },
  capped: 'Only the first 2,000 projects, by name, are shown.',
  send: 'Create',
  sending: 'Creating…',
  cancel: 'Cancel',
  created: 'Project created.',
  noAnswer: 'The project may have been created. Check the list before trying again.',
  // The limit on creating projects, its wait worded.
  createWait: (wait) => `You have created many projects in a short time. Wait ${wait} before creating another. Nothing was created.`,
  // Story 1.8 (D-11): the role after each project's name, preceded by visually hidden text "Your role: ".
  // The page puts the space outside the hidden span, where layout cannot drop it (review of spec 7).
  rolePrefix: 'Your role:',
  roles: { editor: 'Editor', viewer: 'Viewer' },
};

/** The rules this client checks replies against, loaded when a request is sent. */
const loadProjectRules = () => import('../../shared/projects.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's. */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);
/**
 * The lost session's outcome, or null: `not_signed_in`, and `access_changed`, which the gate answers
 * every request of a session ended by deactivation (story 1.9's D-10), each with its message (shown
 * when the session read that follows cannot be checked). Only for the reads and the create, where a
 * live account is never refused `access_changed`.
 */
const signedOutOutcome = (error) => (
  error.code === 'not_signed_in' || error.code === 'access_changed' ? { kind: 'signedOut', message: refusalMessage(error) } : null
);

/** "Created ‹date›": the date in the local format story 1.4's expiry wording uses, without the time. `timeZone` is for tests. */
export function createdLine(createdAt, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone }).formatToParts(new Date(createdAt));
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `Created ${part('day')} ${part('month')} ${part('year')}`;
}

/** An active work scope as a row shows it (story 2.1): "Initial design · In progress". */
export function scopeText(scope) {
  return `${scope.name} · ${PROJECTS_MESSAGES.scopeStates[scope.state]}`;
}

/** "Last activity ‹date and time›" (story 2.1). `timeZone` is for tests. */
export function lastActivityLine(lastActivityAt, timeZone) {
  return `Last activity ${dateTimeText(lastActivityAt, timeZone)}`;
}

/**
 * Maps the list read's reply, checked against `schema` (`projectsReply`): `{ kind: 'list', canCreate,
 * projects, projectsTruncated }`, `{ kind: 'signedOut', message }` (`not_signed_in`, story 1.6's E1, or `access_changed`,
 * story 1.9's D-10) or `{ kind: 'failed' }`, with `setupRequired: true` when the refusal was
 * `two_step_setup_required` (story 1.11, D-16), so a landing can be made again once set-up is done.
 */
export function listOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: 'failed' };
    return { kind: 'list', canCreate: parsed.data.canCreate, projects: parsed.data.projects, projectsTruncated: parsed.data.projectsTruncated };
  }
  const error = errorOf(body);
  return signedOutOutcome(error) ?? (error.code === 'two_step_setup_required' ? { kind: 'failed', setupRequired: true } : { kind: 'failed' });
}

const NO_ANSWER_OUTCOME = Object.freeze({ kind: 'noAnswer', message: PROJECTS_MESSAGES.noAnswer });

/**
 * Maps the create's reply, checked against `schema` (`projectCreateReply`): `{ kind: 'created',
 * project }`; `{ kind: 'signedOut', message }` (as the list read's); `{ kind: 'accountChanged', message }`
 * (shown by the form, then the session is read, E11); `{ kind: 'adminOnly', message }`
 * (`administrator_only`, a demoted administrator's create: shown, then the session is read, story
 * 1.9's D-10; or a standard user's while the installation no longer allows it, story 1.15's D-7: the
 * session is read first, as CreateProjectForm.jsx says); `{ kind: 'field', field, message }` (`invalid_input` naming `name` or `scopeName`);
 * `{ kind: 'refused', message }` (any other refusal with a reason code); or `{ kind: 'noAnswer',
 * message }` for anything after which the project may have been made (D-9): a 5xx,
 * `internal_error`, a success that is not the declared reply, or a reply with no known code.
 */
export function createOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'created', project: parsed.data.project } : NO_ANSWER_OUTCOME;
  }
  const error = errorOf(body);
  if (status >= 500 && error.code !== 'updating') return NO_ANSWER_OUTCOME;
  if (!isKnownCode(error.code) || error.code === 'internal_error') return NO_ANSWER_OUTCOME;
  const signedOut = signedOutOutcome(error);
  if (signedOut) return signedOut;
  if (error.code === 'administrator_only') return { kind: 'adminOnly', message: refusalMessage(error) };
  if (error.code === 'account_changed') return { kind: 'accountChanged', message: refusalMessage(error) };
  if (error.code === 'invalid_input' && (error.field === 'name' || error.field === 'scopeName')) {
    return { kind: 'field', field: error.field, message: refusalMessage(error) };
  }
  if (error.code === 'project_create_wait') return { kind: 'refused', message: PROJECTS_MESSAGES.createWait(waitWording(error.retryAfterSeconds)) };
  return { kind: 'refused', message: refusalMessage(error) };
}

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
 * One GET of the list under one deadline; resolves as `listOutcome` does, `failed` on no answer. The
 * request is abandoned at the deadline, as it is once the read has ended.
 */
export async function readProjects({ fetcher = fetch, timeoutMs = LIST_TIMEOUT_MS, loadRules = loadProjectRules } = {}) {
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
      // Answered as soon as the request is, whether or not the rules are loaded by then.
      fetcher(PROJECTS_URL, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
        .then((reply) => { noteAnswered(); return reply; }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER;
    // Story 1.11, spec 7 (D-17): a session that must set up two-step verification first.
    noteTwoStepSetupRequired(body);
    return listOutcome(response.status, body, rules.projectsReply);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'failed' } : outcome;
  } finally {
    clearTimeout(timer);
    // A request still out (its rules could not be loaded first) is abandoned, so none is left
    // running without a deadline; a read that answered has read its body already (pull request 24,
    // review round 2).
    controller.abort();
  }
}

/**
 * Creates a project with `{ accountId, name, scopeName }`; resolves as `createOutcome` does. Past `timeoutMs`
 * it resolves to the no-answer outcome but does not abandon the request (D-9): the project may still
 * be made, and should the reply then be a success, `onLateSuccess()` is called (the page reads the
 * list again). It is never resent. A failure to send, or a body that could not be read to its end,
 * is no answer too.
 */
export async function createProject(input, {
  fetcher = fetch, timeoutMs = CREATE_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadProjectRules, onLateSuccess,
} = {}) {
  const attempt = (async () => {
    const [headers, rules] = await Promise.all([loadHeaders(), loadRules()]);
    const response = await fetcher(PROJECTS_URL, {
      method: 'POST', headers, body: JSON.stringify(input), credentials: 'same-origin', cache: 'no-store',
    });
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER_OUTCOME;
    noteTwoStepSetupRequired(body);
    return createOutcome(response.status, body, rules.projectCreateReply);
  })().catch(() => NO_ANSWER_OUTCOME);
  let timer;
  let timedOut = false;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      timedOut = true;
      resolve(NO_ANSWER_OUTCOME);
    }, timeoutMs);
  });
  try {
    return await Promise.race([attempt, deadline]);
  } finally {
    clearTimeout(timer);
    if (timedOut) attempt.then((late) => { if (late.kind === 'created') onLateSuccess?.(late.project); });
  }
}

// The project page's read (story 1.7, spec 4; D-2, D-8): from story 2.1 the project's name, the reader's
// role, and the scope, buildings and floors its own store holds.

export const PROJECT_URL = '/api/v1/project';

/** The project page's wording (`wording.md`, Project page). */
export const PROJECT_MESSAGES = {
  opening: 'Opening the project…',
  title: (name) => `${name} · Site Survey Design`,
  notFoundHeading: 'Project not found',
  notFound: REFUSALS.project_not_found.message,
  toProjects: 'Go to projects',
  loadFailed: 'The project could not be loaded. Check the connection and try again.',
  claimBlocked: 'Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again.',
  claimFailed: 'Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data.',
  tryAgain: 'Try again',
};

/**
 * A session ended by deactivation, with the account that the server names in it: only for that account does the page's
 * dialog then offer the unsaved edits to be copied (version 6 story 2.3, E03-REQ-18; 2.4, E04-REQ-08). One that names
 * nobody is taken as a session that ended.
 */
const deactivatedOutcome = (signedOut, { accountId }) => (typeof accountId === 'string' ? { ...signedOut, deactivated: true, accountId } : signedOut);

/** The account that a "not found" names: the server names a session's on a project's reading and check (E04-REQ-08). */
const namedIn = ({ accountId }) => (typeof accountId === 'string' ? { accountId } : {});

/**
 * Whether a reply that was asked for the floor `floor`, or for none, holds what it has to (version 6 story 2.6,
 * E06-REQ-07): that floor's content and no item of another, or no content because the project has no such floor. Asked
 * for none, it holds the first floor's.
 */
function isOfFloor({ floors, projectItems, floor: content }, floor) {
  const named = floor ?? floors[0]?.id;
  if (projectItems.some((item) => item.floorId !== null)) return false;
  if (!content) return !floors.some((one) => one.id === named);
  return content.floorId === named && floors.some((one) => one.id === named) && content.items.every((item) => item.floorId === named);
}

/**
 * Maps the record read's reply, checked against `schema` (`projectReply`): `{ kind: 'found', project }`
 * (only when the reply names the project asked for, and the floor), `{ kind: 'notFound', message }`
 * (`project_not_found`: the reply's message, else the code's), `{ kind: 'signedOut', message }`
 * (`not_signed_in`, story 1.6's E1, or `access_changed`) or `{ kind: 'failed' }` for anything else, with
 * `setupRequired: true` when the refusal was `two_step_setup_required`. `readProject` adds `noAnswer: true` to `failed`
 * when there was no answer at all, and `isCutOff: true` when the reply began and its body did not come whole.
 *
 * A read answers a live account `project_not_found`, never `access_changed`, so here `access_changed`
 * can only mean a session ended by deactivation (story 1.9's D-10). A client of a project *change*
 * must not copy this mapping: there `access_changed` means a Viewer was refused (standing rule 11).
 */
export function recordOutcome(status, body, schema, id, floor) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success && parsed.data.id === id && isOfFloor(parsed.data, floor) ? { kind: 'found', project: parsed.data } : { kind: 'failed' };
  }
  const error = errorOf(body);
  if (error.code === 'project_not_found') return { kind: 'notFound', message: refusalMessage(error), ...namedIn(error) };
  const signedOut = signedOutOutcome(error);
  if (signedOut) return error.code === 'access_changed' ? deactivatedOutcome(signedOut, error) : signedOut;
  return error.code === 'two_step_setup_required' ? { kind: 'failed', setupRequired: true } : { kind: 'failed' };
}

/**
 * One GET of the record of project `id`, with the content of the floor `floor`, or of the first without one; resolves as
 * `recordOutcome` does, `failed` on no answer. The reply has `timeoutMs` to begin and then its body `bodyTimeoutMs` to
 * arrive, as a check's has (newsChecks.js): a floor may be 10 MB. The request is abandoned at the deadline, as it is once
 * the read has ended.
 */
export async function readProject(id, { floor, signal, fetcher = fetch, timeoutMs = LIST_TIMEOUT_MS, bodyTimeoutMs = FLOOR_BODY_LIMIT_MS, loadRules = loadProjectRules } = {}) {
  const controller = new AbortController();
  let timer;
  let end;
  const deadline = new Promise((resolve) => { end = resolve; });
  const limit = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      isCutOff = answered;
      controller.abort();
      end(NO_ANSWER);
    }, ms);
  };
  limit(timeoutMs);
  // The caller gives the reading up: a floor chosen in its place, say.
  signal?.addEventListener('abort', () => { controller.abort(); end(NO_ANSWER); }, { once: true });
  let answered = false;
  // Whether the reply's body stalled past its time or broke off: told apart from one that came whole and cannot be used.
  let isCutOff = false;
  const attempt = (async () => {
    const [rules, response] = await Promise.all([
      loadRules(),
      // Answered as soon as the request is, whether or not the rules are loaded by then.
      fetcher(`${PROJECT_URL}?${new URLSearchParams(floor === undefined ? { id } : { id, floor })}`, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
        .then((reply) => { answered = true; noteAnswered(); if (!controller.signal.aborted) limit(bodyTimeoutMs); return reply; }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) {
      isCutOff = true;
      return NO_ANSWER;
    }
    noteTwoStepSetupRequired(body);
    return recordOutcome(response.status, body, rules.projectReply, id, floor);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    if (outcome !== NO_ANSWER) return outcome;
    if (!answered) return { kind: 'failed', noAnswer: true };
    return { kind: 'failed', ...(isCutOff ? { isCutOff: true } : {}) };
  } finally {
    clearTimeout(timer);
    // A request still out (its rules could not be loaded first) is abandoned, so none is left
    // running without a deadline; a read that answered has read its body already (pull request 24,
    // review round 2).
    controller.abort();
  }
}

/**
 * Reads the content of several floors of a project, one at a time (version 6 story 2.6, E06-REQ-06), and answers them as
 * one reading: `{ kind: 'found', project }`, the lists, the number of the change log and the items on no floor being
 * those of the first answer, the role and the server's time those of the last, `items` all that the answers hold and
 * `floorsRead` the floors whose content, or absence, is among them. An item of any other floor says nothing by not being
 * there. Anything but `found` from one of the readings is the outcome of all, and nothing of the others is handed on.
 *
 * `read(floor)` reads one floor, or the first for undefined. `floors` are the ones wanted, none for the lists and the
 * first floor, as a project is opened; without it every floor of the first answer, each of which has then to be there:
 * one that is gone meanwhile makes the whole `failed`, and is not in the lists of the next try. `isWanted()` is asked
 * before each further reading; false ends it as `failed`.
 *
 * The lists and the number are the first answer's because the checks ask from that number: what was added, renamed or
 * deleted since is told again by them, and what a later floor already holds of it is ignored by its version.
 *
 * @param {(floor?: string) => Promise<any>} read
 * @param {{ floors?: string[], isWanted?: () => boolean }} [options]
 * @returns {Promise<any>}
 */
export async function readFloors(read, { floors, isWanted = () => true } = {}) {
  const isEvery = floors === undefined;
  const first = await read(floors?.[0]);
  if (first.kind !== 'found') return first;
  const { floor: content, projectItems, ...project } = first.project;
  const wanted = floors ?? project.floors.map((floor) => floor.id);
  const floorsRead = new Set();
  const items = [...projectItems];
  /** Takes the content of one answer, which was asked for `floor`. */
  const take = (floor, answered) => {
    if (floor !== undefined) floorsRead.add(floor);
    if (answered) {
      floorsRead.add(answered.floorId);
      items.push(...answered.items);
    }
  };
  take(floors?.[0], content);
  if (isEvery && !content) return { kind: 'failed' };
  let last = first.project;
  for (const floor of wanted) {
    if (floorsRead.has(floor)) continue;
    if (!isWanted()) return { kind: 'failed' };
    const next = await read(floor);
    if (next.kind !== 'found') return next;
    if (isEvery && !next.project.floor) return { kind: 'failed' };
    take(floor, next.project.floor);
    last = next.project;
  }
  return { kind: 'found', project: { ...project, role: last.role, serverTime: last.serverTime, items, floorsRead } };
}

/**
 * Reads project `id` as `readProject` does, for the account `accountId` that the page shows. The reply names the account
 * that it is for, and so does a deactivated one's refusal: another's counts as none (E01-REQ-61; E04-REQ-08), `failed`
 * with `otherAccount: true`. So does "not found"; one that names nobody has the session read after it, and unless that
 * is the same account's the reading counts as none too, or is `signedOut`.
 */
export async function readProjectFor(id, accountId, { floor, signal, read = readProject, session = readSession } = {}) {
  const outcome = await (floor === undefined ? read(id) : read(id, signal ? { floor, signal } : { floor }));
  if (isAnothers(outcome, accountId)) return { kind: 'failed', otherAccount: true };
  if (outcome.kind !== 'notFound' || outcome.accountId !== undefined) return outcome;
  const whose = await whoseAnswer(accountId, session);
  return whose ?? outcome;
}

/** Whether a reading's outcome names an account that is not `accountId`. */
export function isAnothers(outcome, accountId) {
  if (outcome.kind === 'found') return outcome.project.accountId !== accountId;
  if (outcome.kind === 'notFound') return outcome.accountId !== undefined && outcome.accountId !== accountId;
  return Boolean(outcome.deactivated) && outcome.accountId !== accountId;
}

/** For an answer that names nobody: null when the session is `accountId`'s, else the outcome that takes the answer's place. */
async function whoseAnswer(accountId, session) {
  const now = await session();
  if (now.kind === 'signedOut') return { kind: 'signedOut', message: REFUSALS.not_signed_in.message };
  if (now.kind !== 'signedIn') return { kind: 'failed', ...(now.noAnswer ? { noAnswer: true } : {}) };
  return now.accountId === accountId ? null : { kind: 'failed', otherAccount: true };
}

// The page's check for changes (version 6 story 2.4): the outcomes are those that newsChecks.js takes.

export const NEWS_URL = '/api/v1/project/news';

/** The server cannot answer for a while, and a reload would show no more. */
const BRIEFLY = ['updating', 'data_newer_than_build', 'update_not_completed'];

/** Maps a check's reply, checked against `schema` (`projectNewsReply`). */
export function newsOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'news', ...parsed.data } : { kind: 'unusable' };
  }
  const error = errorOf(body);
  if (error.code === 'project_not_found') return { kind: 'notFound', ...namedIn(error) };
  const signedOut = signedOutOutcome(error);
  if (signedOut) {
    const outcome = error.code === 'access_changed' ? deactivatedOutcome(signedOut, error) : signedOut;
    return { ...outcome, kind: outcome.deactivated ? 'deactivated' : 'signedOut' };
  }
  if (error.code === 'two_step_setup_required') return { kind: 'setupOwed' };
  return { kind: 'unusable', ...(BRIEFLY.includes(error.code) ? { isBriefly: true } : {}) };
}

/**
 * One check of project `id` for what came after the change log's number `since`; the caller ends it with `signal`. Never
 * rejects. `onReply` is called as the reply begins. A "not found" that names nobody has the session read, and answers for
 * the account that it finds.
 */
export async function readNews(id, since, accountId, {
  fetcher = fetch, signal, onReply, loadRules = () => import('../../shared/projectItems.ts'), session = readSession,
} = {}) {
  let answered = false;
  try {
    const [rules, response] = await Promise.all([
      loadRules(),
      fetcher(`${NEWS_URL}?${new URLSearchParams({ id, since })}`, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal })
        .then((reply) => { answered = true; onReply?.(); return reply; }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return { kind: 'unusable' };
    noteTwoStepSetupRequired(body);
    const outcome = newsOutcome(response.status, body, rules.projectNewsReply);
    if (outcome.kind !== 'notFound' || outcome.accountId !== undefined) return outcome;
    const whose = await whoseAnswer(accountId, session);
    if (!whose) return outcome;
    // Another account's, or nobody's: the session is read, as for any such answer. One not read says nothing.
    if (whose.otherAccount) return { ...outcome, accountId: null };
    if (whose.kind === 'signedOut') return whose;
    return whose.noAnswer ? { kind: 'noAnswer' } : { kind: 'unusable' };
  } catch {
    return { kind: answered ? 'unusable' : 'noAnswer' };
  }
}
